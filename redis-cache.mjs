// Unified Redis / Upstash REST cache + sliding-window rate limiter with
// zero-crash in-memory fallback when Redis credentials are not configured.

const UPSTASH_URL = (process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
const UPSTASH_TOKEN = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
const REDIS_URL = (process.env.REDIS_URL || '').trim();

let mode = 'memory'; // 'upstash' | 'redis' | 'memory'
let redisClient = null;
let redisConnectAttempted = false;

const memoryCache = new Map(); // key -> { value: string, expiresAt: number }
const memoryCounters = new Map(); // key -> { count: number, expiresAt: number }

async function ensureBackend() {
  if (UPSTASH_URL && UPSTASH_TOKEN) {
    mode = 'upstash';
    return 'upstash';
  }
  if (REDIS_URL && !redisConnectAttempted) {
    redisConnectAttempted = true;
    try {
      const mod = await import('ioredis');
      const Redis = mod.default ?? mod;
      const client = new Redis(REDIS_URL, {
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        lazyConnect: true,
      });
      await client.connect();
      client.on('error', () => {
        mode = 'memory';
      });
      redisClient = client;
      mode = 'redis';
      return 'redis';
    } catch {
      redisClient = null;
      mode = 'memory';
      return 'memory';
    }
  }
  return redisClient ? 'redis' : 'memory';
}

async function upstashCmd(parts) {
  const res = await fetch(`${UPSTASH_URL}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${UPSTASH_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify([parts]),
  });
  if (!res.ok) throw new Error(`Upstash HTTP ${res.status}`);
  const data = await res.json();
  return data?.[0]?.result ?? null;
}

function pruneMemory() {
  const now = Date.now();
  if (memoryCache.size > 500) {
    for (const [k, v] of memoryCache.entries()) {
      if (v.expiresAt <= now) memoryCache.delete(k);
    }
  }
  if (memoryCounters.size > 1000) {
    for (const [k, v] of memoryCounters.entries()) {
      if (v.expiresAt <= now) memoryCounters.delete(k);
    }
  }
}

export async function getCacheStatus() {
  const active = await ensureBackend();
  return {
    mode: active,
    configured: active !== 'memory',
    provider:
      active === 'upstash'
        ? 'Upstash Redis REST'
        : active === 'redis'
          ? 'Redis TCP (ioredis)'
          : 'In-Memory TTL Fallback',
    keys: active === 'memory' ? memoryCache.size : undefined,
  };
}

export async function cacheGet(key) {
  const active = await ensureBackend();
  if (active === 'upstash') {
    try {
      const raw = await upstashCmd(['GET', key]);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
  if (active === 'redis' && redisClient) {
    try {
      const raw = await redisClient.get(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    memoryCache.delete(key);
    return null;
  }
  return JSON.parse(entry.value);
}

export async function cacheSet(key, value, ttlSec = 60) {
  const serialized = JSON.stringify(value);
  const ttl = Math.max(1, Math.floor(ttlSec));
  const active = await ensureBackend();
  if (active === 'upstash') {
    try {
      await upstashCmd(['SET', key, serialized, 'EX', ttl]);
      return true;
    } catch {
      return false;
    }
  }
  if (active === 'redis' && redisClient) {
    try {
      await redisClient.set(key, serialized, 'EX', ttl);
      return true;
    } catch {
      return false;
    }
  }
  pruneMemory();
  memoryCache.set(key, { value: serialized, expiresAt: Date.now() + ttl * 1000 });
  return true;
}

export async function cacheDel(key) {
  const active = await ensureBackend();
  if (active === 'upstash') {
    try {
      await upstashCmd(['DEL', key]);
    } catch {
      // ignore
    }
  } else if (active === 'redis' && redisClient) {
    try {
      await redisClient.del(key);
    } catch {
      // ignore
    }
  }
  memoryCache.delete(key);
}

export async function incrementCounter(key, windowSec = 60) {
  const win = Math.max(1, Math.floor(windowSec));
  const active = await ensureBackend();
  if (active === 'upstash') {
    try {
      const res = await fetch(`${UPSTASH_URL}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${UPSTASH_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', key],
          ['EXPIRE', key, win, 'NX'],
        ]),
      });
      if (res.ok) {
        const json = await res.json();
        return Number(json?.[0]?.result ?? 1);
      }
    } catch {
      // fall through to memory
    }
  }
  if (active === 'redis' && redisClient) {
    try {
      const count = await redisClient.incr(key);
      if (count === 1) await redisClient.expire(key, win);
      return count;
    } catch {
      // fall through to memory
    }
  }
  pruneMemory();
  const now = Date.now();
  const existing = memoryCounters.get(key);
  if (!existing || existing.expiresAt <= now) {
    memoryCounters.set(key, { count: 1, expiresAt: now + win * 1000 });
    return 1;
  }
  existing.count += 1;
  return existing.count;
}

export async function checkRateLimit(bucketKey, limit, windowSec = 60) {
  const count = await incrementCounter(`rl:${bucketKey}`, windowSec);
  return {
    allowed: count <= limit,
    count,
    limit,
    remaining: Math.max(0, limit - count),
  };
}
