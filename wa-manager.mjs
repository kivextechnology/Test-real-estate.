import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AUTH_DATA_PATH = path.join(__dirname, '.wwebjs_auth');
const RULES_FILE = path.join(__dirname, '.wa_automations.json');
const NOTIFICATIONS_FILE = path.join(__dirname, '.wa_notifications.json');
const SAFETY_FILE = path.join(__dirname, '.wa_safety.json');
const BROADCASTS_FILE = path.join(__dirname, '.wa_broadcasts.json');

// Lazy-loaded optional dependencies (whatsapp-web.js + qrcode)
let wwjsModule = null;
let qrcodeModule = null;
let availabilityChecked = false;
let availabilityError = null;

function findSystemChromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, 'Google\\Chrome\\Application\\chrome.exe')
      : null,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || undefined;
}

async function ensureWwjsLoaded() {
  if (availabilityChecked) {
    return { available: Boolean(wwjsModule && qrcodeModule), error: availabilityError };
  }
  availabilityChecked = true;
  try {
    const wwjs = await import('whatsapp-web.js');
    const qr = await import('qrcode');
    wwjsModule = wwjs.default ?? wwjs;
    qrcodeModule = qr.default ?? qr;
    availabilityError = null;
    return { available: true, error: null };
  } catch (err) {
    availabilityError =
      'whatsapp-web.js / qrcode not installed yet. Run: npm install whatsapp-web.js qrcode';
    if (err instanceof Error && err.message) {
      availabilityError = `${availabilityError} (${err.message})`;
    }
    return { available: false, error: availabilityError };
  }
}

function formatReadablePhone(raw) {
  if (!raw) return '';
  const cleaned = String(raw).replace(/@.+$/, '').trim();
  const digits = cleaned.replace(/\D/g, '');
  if (!digits) return cleaned;
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return `+${digits}`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomBetween(minMs, maxMs) {
  const lo = Math.max(0, Number(minMs) || 0);
  const hi = Math.max(lo, Number(maxMs) || lo);
  return Math.floor(lo + Math.random() * (hi - lo + 1));
}

// In-memory multi-session store keyed by staffId
const clients = new Map(); // staffId -> Client
const sessionMeta = new Map(); // staffId -> WhatsAppSessionInfo
const reconnectTimers = new Map(); // staffId -> Timeout
const manualDisconnects = new Set(); // staffId explicitly logged out
const sseClients = new Set(); // HTTP response objects for SSE
const cooldownMap = new Map(); // `${staffId}:${from}:${ruleId}` -> timestampMs
const autoSendTimestamps = new Map(); // staffId -> number[]
const totalSendTimestamps = new Map(); // staffId -> number[]
const lastConnectionNotifState = new Map(); // staffId -> 'ready' | 'logged_out'
const silentRestoreSessions = new Set(); // staffId auto-restored on server boot

let safetyConfig = loadSafetyFromDisk();
let automationsByStaff = loadRulesFromDisk();
let notificationsLog = loadNotificationsFromDisk();
let broadcastCampaigns = loadBroadcastsFromDisk();
const activeBroadcastRunners = new Set(); // campaignId currently executing

function loadBroadcastsFromDisk() {
  try {
    if (fs.existsSync(BROADCASTS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(BROADCASTS_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        // Any campaign stuck in 'running' across a restart becomes 'paused' safely
        return parsed.map((c) =>
          c.status === 'running' ? { ...c, status: 'paused' } : c
        );
      }
    }
  } catch {
    // ignore corrupt file
  }
  return [];
}

function saveBroadcastsToDisk() {
  try {
    fs.writeFileSync(
      BROADCASTS_FILE,
      JSON.stringify(broadcastCampaigns.slice(0, 50), null, 2),
      'utf8'
    );
  } catch {
    // ignore write failures
  }
}

function defaultSafetyConfig() {
  return {
    minDelayMs: 2500,
    maxDelayMs: 6000,
    maxAutoRepliesPerHour: 12,
    maxTotalSendsPerHour: 30,
    replyOnlyMode: true,
  };
}

function loadSafetyFromDisk() {
  try {
    if (fs.existsSync(SAFETY_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SAFETY_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        return { ...defaultSafetyConfig(), ...parsed };
      }
    }
  } catch {
    // ignore corrupt file
  }
  return defaultSafetyConfig();
}

function saveSafetyToDisk() {
  try {
    fs.writeFileSync(SAFETY_FILE, JSON.stringify(safetyConfig, null, 2), 'utf8');
  } catch {
    // ignore write failures
  }
}

function defaultRulesForStaff(staffId) {
  const now = new Date().toISOString();
  return [
    {
      id: `rule-price-${staffId}`,
      staffId,
      name: 'Price Inquiry Auto-Reply',
      trigger: 'price',
      matchType: 'contains',
      replyText:
        'Thank you for reaching out! Our properties start from ₹65K/mo (lease) and ₹1.25 Cr (sale). Please share your preferred city & BHK so an advisor can assist you.',
      active: true,
      cooldownMinutes: 60,
      includeShowcaseLink: true,
      hits: 0,
      createdAt: now,
    },
    {
      id: `rule-brochure-${staffId}`,
      staffId,
      name: 'Brochure & Showcase Reply',
      trigger: 'brochure',
      matchType: 'contains',
      replyText:
        'Here is our live Property Showcase where you can browse photos, areas, and floor plans:',
      active: true,
      cooldownMinutes: 60,
      includeShowcaseLink: true,
      hits: 0,
      createdAt: now,
    },
  ];
}

function loadRulesFromDisk() {
  try {
    if (fs.existsSync(RULES_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(RULES_FILE, 'utf8'));
      // Migrate legacy global array -> keyed under staff-admin-1
      if (Array.isArray(parsed)) {
        return {
          'staff-admin-1': parsed.map((r) => ({ ...r, staffId: r.staffId || 'staff-admin-1' })),
        };
      }
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    }
  } catch {
    // ignore corrupt file
  }
  return { 'staff-admin-1': defaultRulesForStaff('staff-admin-1') };
}

function saveRulesToDisk() {
  try {
    fs.writeFileSync(RULES_FILE, JSON.stringify(automationsByStaff, null, 2), 'utf8');
  } catch {
    // ignore write failures
  }
}

function dedupeNotifications(items) {
  const seenIds = new Set();
  const seenConnectionStaff = new Set();
  const sorted = [...items].sort((a, b) =>
    String(b.timestamp || '').localeCompare(String(a.timestamp || ''))
  );
  const out = [];
  for (const item of sorted) {
    if (!item || !item.id || seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    if (item.type === 'connection') {
      if (seenConnectionStaff.has(item.staffId)) continue;
      seenConnectionStaff.add(item.staffId);
    }
    out.push(item);
    if (out.length >= 200) break;
  }
  return out;
}

function loadNotificationsFromDisk() {
  try {
    if (fs.existsSync(NOTIFICATIONS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(NOTIFICATIONS_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        const cleaned = dedupeNotifications(parsed);
        if (cleaned.length !== parsed.length) {
          try {
            fs.writeFileSync(NOTIFICATIONS_FILE, JSON.stringify(cleaned, null, 2), 'utf8');
          } catch {
            // ignore write failures
          }
        }
        return cleaned;
      }
    }
  } catch {
    // ignore corrupt file
  }
  return [];
}

function saveNotificationsToDisk() {
  try {
    fs.writeFileSync(
      NOTIFICATIONS_FILE,
      JSON.stringify(notificationsLog.slice(0, 200), null, 2),
      'utf8'
    );
  } catch {
    // ignore write failures
  }
}

function pruneHourly(map, staffId) {
  const cutoff = Date.now() - 60 * 60 * 1000;
  const list = (map.get(staffId) ?? []).filter((ts) => ts > cutoff);
  map.set(staffId, list);
  return list;
}

function getRateUsage(staffId) {
  return {
    autoRepliesLastHour: pruneHourly(autoSendTimestamps, staffId).length,
    totalSendsLastHour: pruneHourly(totalSendTimestamps, staffId).length,
  };
}

function recordOutboundSend(staffId, isAuto) {
  const now = Date.now();
  const totalList = pruneHourly(totalSendTimestamps, staffId);
  totalList.push(now);
  totalSendTimestamps.set(staffId, totalList);
  if (isAuto) {
    const autoList = pruneHourly(autoSendTimestamps, staffId);
    autoList.push(now);
    autoSendTimestamps.set(staffId, autoList);
  }
  const usage = getRateUsage(staffId);
  updateMeta(staffId, usage);
}

function emitEvent(type, payload) {
  const frame = `event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(frame);
    } catch {
      sseClients.delete(res);
    }
  }
}

function pushNotification(staffId, type, title, body, extra = {}) {
  const meta = sessionMeta.get(staffId);
  const item = {
    id: `wa-n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    staffId,
    receivingStaffName: extra.receivingStaffName || meta?.staffName || meta?.pushName || staffId,
    type,
    title,
    body,
    senderName: extra.senderName,
    senderPhone: extra.senderPhone,
    messagePreview: extra.messagePreview,
    ruleName: extra.ruleName,
    chatId: extra.chatId,
    timestamp: new Date().toISOString(),
    read: false,
  };
  if (type === 'connection') {
    notificationsLog = notificationsLog.filter(
      (existing) => !(existing.type === 'connection' && existing.staffId === staffId)
    );
  }
  notificationsLog.unshift(item);
  if (notificationsLog.length > 200) notificationsLog.length = 200;
  saveNotificationsToDisk();
  emitEvent('notification', item);
  return item;
}

function updateMeta(staffId, patch) {
  const existing = sessionMeta.get(staffId) ?? {
    staffId,
    staffName: '',
    status: 'disconnected',
    qrDataUrl: null,
    phoneNumber: null,
    pushName: null,
    lastError: null,
    reconnectAttempts: 0,
    autoRepliesLastHour: 0,
    totalSendsLastHour: 0,
    rateLimitedUntil: null,
    updatedAt: new Date().toISOString(),
  };
  const next = { ...existing, ...patch, updatedAt: new Date().toISOString() };
  sessionMeta.set(staffId, next);
  emitEvent('session', next);
  return next;
}

function clearReconnectTimer(staffId) {
  const existing = reconnectTimers.get(staffId);
  if (existing) {
    clearTimeout(existing);
    reconnectTimers.delete(staffId);
  }
}

function scheduleReconnect(staffId, staffName) {
  if (manualDisconnects.has(staffId)) return;
  clearReconnectTimer(staffId);
  const prevAttempts = sessionMeta.get(staffId)?.reconnectAttempts ?? 0;
  const attempts = prevAttempts + 1;
  const delayMs = Math.min(60000, 10000 * Math.pow(2, Math.min(prevAttempts, 3)));
  updateMeta(staffId, {
    reconnectAttempts: attempts,
    lastError: `Connection dropped. Auto-reconnecting in ${Math.round(delayMs / 1000)}s (attempt ${attempts})...`,
  });
  const timer = setTimeout(() => {
    reconnectTimers.delete(staffId);
    if (!manualDisconnects.has(staffId) && !clients.has(staffId)) {
      console.log(`[WA ${staffId}] Auto-reconnecting (attempt ${attempts})...`);
      void startSession(staffId, staffName);
    }
  }, delayMs);
  reconnectTimers.set(staffId, timer);
}

export function listSavedSessionIds() {
  try {
    if (!fs.existsSync(AUTH_DATA_PATH)) return [];
    return fs
      .readdirSync(AUTH_DATA_PATH, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name.startsWith('session-'))
      .map((d) => d.name.slice('session-'.length))
      .filter(Boolean);
  } catch {
    return [];
  }
}

export async function restoreSavedSessions() {
  const saved = listSavedSessionIds();
  if (saved.length === 0) return;
  const { available } = await ensureWwjsLoaded();
  if (!available) return;
  console.log(`[WA] Auto-restoring ${saved.length} saved session(s): ${saved.join(', ')}`);
  for (let i = 0; i < saved.length; i++) {
    const staffId = saved[i];
    if (clients.has(staffId)) continue;
    setTimeout(() => {
      if (!clients.has(staffId) && !manualDisconnects.has(staffId)) {
        silentRestoreSessions.add(staffId);
        void startSession(staffId, sessionMeta.get(staffId)?.staffName || '');
      }
    }, i * 3000);
  }
}

export function matchesRule(body, rule) {
  if (!rule.active) return false;
  const text = String(body || '').trim().toLowerCase();
  const trigger = String(rule.trigger || '').trim().toLowerCase();
  if (!text || !trigger) return false;
  if (rule.matchType === 'exact') return text === trigger;
  if (rule.matchType === 'starts_with') return text.startsWith(trigger);
  return text.includes(trigger);
}

export function evaluateAutomationRules(staffId, fromJid, body, showcaseUrl = '') {
  const staffRules = automationsByStaff[staffId] ?? [];
  const now = Date.now();
  for (const rule of staffRules) {
    if (!matchesRule(body, rule)) continue;
    const key = `${staffId}:${fromJid}:${rule.id}`;
    const cooldownMs = Math.max(0, Number(rule.cooldownMinutes || 0)) * 60 * 1000;
    const last = cooldownMap.get(key) ?? 0;
    if (cooldownMs > 0 && now - last < cooldownMs) continue;

    cooldownMap.set(key, now);
    rule.hits = (rule.hits || 0) + 1;
    saveRulesToDisk();
    const reply =
      rule.includeShowcaseLink && showcaseUrl
        ? `${rule.replyText.trim()} ${showcaseUrl}`
        : rule.replyText;
    return { rule, reply };
  }
  return null;
}

export async function getHealth() {
  const status = await ensureWwjsLoaded();
  return {
    ok: true,
    wwebjsAvailable: status.available,
    error: status.error,
    activeSessions: Array.from(sessionMeta.values()).filter((s) => s.status === 'ready').length,
    savedSessionCount: listSavedSessionIds().length,
    safety: safetyConfig,
  };
}

export function getSafetyConfig() {
  return safetyConfig;
}

export function updateSafetyConfig(patch) {
  const minDelayMs = Math.max(500, Math.min(30000, Number(patch.minDelayMs ?? safetyConfig.minDelayMs)));
  const maxDelayMs = Math.max(minDelayMs, Math.min(45000, Number(patch.maxDelayMs ?? safetyConfig.maxDelayMs)));
  safetyConfig = {
    minDelayMs,
    maxDelayMs,
    maxAutoRepliesPerHour: Math.max(1, Math.min(120, Number(patch.maxAutoRepliesPerHour ?? safetyConfig.maxAutoRepliesPerHour))),
    maxTotalSendsPerHour: Math.max(1, Math.min(200, Number(patch.maxTotalSendsPerHour ?? safetyConfig.maxTotalSendsPerHour))),
    replyOnlyMode: patch.replyOnlyMode !== undefined ? Boolean(patch.replyOnlyMode) : safetyConfig.replyOnlyMode,
  };
  saveSafetyToDisk();
  return safetyConfig;
}

export function listSessions(viewerStaffId, canViewAll) {
  const all = Array.from(sessionMeta.values()).map((s) => ({
    ...s,
    ...getRateUsage(s.staffId),
  }));
  if (canViewAll) return all;
  return all.filter((s) => s.staffId === viewerStaffId);
}

export async function startSession(staffId, staffName = '') {
  manualDisconnects.delete(staffId);
  clearReconnectTimer(staffId);

  const { available, error } = await ensureWwjsLoaded();
  if (!available) {
    return updateMeta(staffId, {
      staffName,
      status: 'error',
      lastError: error,
      qrDataUrl: null,
    });
  }

  if (clients.has(staffId)) {
    return sessionMeta.get(staffId) ?? updateMeta(staffId, { staffName, status: 'initializing' });
  }

  updateMeta(staffId, {
    staffName: staffName || sessionMeta.get(staffId)?.staffName || '',
    status: 'initializing',
    lastError: null,
    qrDataUrl: null,
  });

  const { Client, LocalAuth } = wwjsModule;
  const executablePath = findSystemChromePath();
  const client = new Client({
    authStrategy: new LocalAuth({
      clientId: staffId,
      dataPath: AUTH_DATA_PATH,
    }),
    puppeteer: {
      headless: true,
      ...(executablePath ? { executablePath } : {}),
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--no-first-run',
        '--disable-gpu',
      ],
    },
  });

  client.on('qr', async (qr) => {
    try {
      const qrDataUrl = await qrcodeModule.toDataURL(qr, { width: 260, margin: 1 });
      updateMeta(staffId, { status: 'qr', qrDataUrl, lastError: null, reconnectAttempts: 0 });
    } catch {
      updateMeta(staffId, { status: 'qr', qrDataUrl: null, lastError: 'QR encoding failed' });
    }
  });

  client.on('authenticated', () => {
    updateMeta(staffId, { status: 'authenticated', qrDataUrl: null, lastError: null });
  });

  client.on('auth_failure', (msg) => {
    updateMeta(staffId, {
      status: 'error',
      qrDataUrl: null,
      lastError: `Authentication failed: ${String(msg || 'Invalid session')}`,
    });
  });

  client.on('change_state', (state) => {
    if (state === 'CONNECTED') {
      updateMeta(staffId, { status: 'ready', lastError: null, reconnectAttempts: 0 });
    }
  });

  client.on('ready', () => {
    const info = client.info ?? {};
    const formattedOwnPhone = info.wid?.user ? formatReadablePhone(info.wid.user) : null;
    updateMeta(staffId, {
      status: 'ready',
      qrDataUrl: null,
      phoneNumber: formattedOwnPhone,
      pushName: info.pushname || staffName || null,
      lastError: null,
      reconnectAttempts: 0,
      ...getRateUsage(staffId),
    });
    const wasSilentRestore = silentRestoreSessions.has(staffId);
    silentRestoreSessions.delete(staffId);
    if (!wasSilentRestore && lastConnectionNotifState.get(staffId) !== 'ready') {
      lastConnectionNotifState.set(staffId, 'ready');
      pushNotification(
        staffId,
        'connection',
        'WhatsApp Connected',
        `${staffName || info.pushname || staffId} is live${formattedOwnPhone ? ` (${formattedOwnPhone})` : ''}.`,
        {
          senderName: info.pushname || staffName || staffId,
          senderPhone: formattedOwnPhone || undefined,
          receivingStaffName: staffName || info.pushname || staffId,
        }
      );
    } else {
      lastConnectionNotifState.set(staffId, 'ready');
    }
  });

  client.on('message', async (msg) => {
    try {
      if (msg.fromMe) return;
      const from = msg.from || '';
      const isGroup = from.endsWith('@g.us');

      // Resolve readable sender name & phone number safely (handles @lid and @c.us)
      let senderPhone = formatReadablePhone(from);
      let senderName = senderPhone;
      try {
        const contact = await msg.getContact();
        if (contact?.number) {
          senderPhone = formatReadablePhone(contact.number);
        }
        senderName =
          contact?.name ||
          contact?.pushname ||
          contact?.shortName ||
          senderPhone ||
          'Unknown Sender';
      } catch {
        // fallback to formatted JID
      }

      const rawBody = String(msg.body || '').trim();
      const bodyPreview =
        rawBody || (msg.hasMedia ? `[${msg.type || 'Media'} attachment]` : '(empty message)');

      const payload = {
        id: msg.id?._serialized || `m-${Date.now()}`,
        chatId: from,
        staffId,
        from,
        to: msg.to || '',
        body: bodyPreview,
        fromMe: false,
        timestamp: new Date((msg.timestamp || Date.now() / 1000) * 1000).toISOString(),
      };
      emitEvent('message', payload);

      pushNotification(
        staffId,
        'message',
        senderName !== senderPhone ? `${senderName} (${senderPhone})` : senderPhone,
        bodyPreview.slice(0, 300),
        {
          senderName,
          senderPhone,
          messagePreview: bodyPreview.slice(0, 400),
          chatId: from,
          receivingStaffName: staffName || sessionMeta.get(staffId)?.staffName || staffId,
        }
      );

      // Anti-ban: reply-only to direct non-group messages
      if (isGroup && safetyConfig.replyOnlyMode) return;

      const match = evaluateAutomationRules(staffId, from, rawBody);
      if (!match) return;

      const usage = getRateUsage(staffId);
      if (
        usage.autoRepliesLastHour >= safetyConfig.maxAutoRepliesPerHour ||
        usage.totalSendsLastHour >= safetyConfig.maxTotalSendsPerHour
      ) {
        const until = new Date(Date.now() + 15 * 60 * 1000).toISOString();
        updateMeta(staffId, { rateLimitedUntil: until, ...usage });
        pushNotification(
          staffId,
          'connection',
          'Anti-Ban Rate Guard Paused Auto-Reply',
          `Hourly limit (${safetyConfig.maxAutoRepliesPerHour} auto-replies/hr) reached for safety. Skipped auto-reply to ${senderPhone}.`,
          { senderName, senderPhone, chatId: from }
        );
        return;
      }

      // Anti-ban: simulate human typing indicator + random delay before replying
      try {
        const chat = await msg.getChat();
        if (chat?.sendStateTyping) await chat.sendStateTyping();
      } catch {
        // ignore typing state failure
      }
      await sleep(randomBetween(safetyConfig.minDelayMs, safetyConfig.maxDelayMs));

      await msg.reply(match.reply);
      recordOutboundSend(staffId, true);

      emitEvent('message', {
        id: `auto-${Date.now()}`,
        chatId: from,
        staffId,
        from: msg.to || '',
        to: from,
        body: match.reply,
        fromMe: true,
        autoReplied: true,
        ruleName: match.rule.name,
        timestamp: new Date().toISOString(),
      });

      pushNotification(
        staffId,
        'automation',
        `Auto-Reply → ${senderName !== senderPhone ? `${senderName} (${senderPhone})` : senderPhone}`,
        match.reply.slice(0, 300),
        {
          senderName,
          senderPhone,
          messagePreview: match.reply.slice(0, 400),
          ruleName: match.rule.name,
          chatId: from,
          receivingStaffName: staffName || sessionMeta.get(staffId)?.staffName || staffId,
        }
      );
    } catch (err) {
      console.error(`[WA ${staffId}] message handler error:`, err);
    }
  });

  client.on('disconnected', async (reason) => {
    clients.delete(staffId);
    const reasonStr = String(reason || 'UNKNOWN');
    const isLogout = reasonStr.toUpperCase() === 'LOGOUT' || manualDisconnects.has(staffId);

    try {
      await client.destroy();
    } catch {
      // ignore destroy errors
    }

    updateMeta(staffId, {
      status: 'disconnected',
      qrDataUrl: null,
      lastError: isLogout ? 'Logged out from phone or CRM. Scan QR to reconnect.' : `Disconnected: ${reasonStr}`,
    });

    silentRestoreSessions.delete(staffId);
    if (isLogout) {
      lastConnectionNotifState.set(staffId, 'logged_out');
      pushNotification(
        staffId,
        'connection',
        'WhatsApp Disconnected',
        `${staffName || staffId} logged out (${reasonStr}). Scan QR to reconnect.`
      );
    } else {
      scheduleReconnect(staffId, staffName);
    }
  });

  clients.set(staffId, client);
  client.initialize().catch(async (err) => {
    clients.delete(staffId);
    const errMsg = err instanceof Error ? err.message : 'Failed to initialize WhatsApp client';
    updateMeta(staffId, { status: 'error', lastError: errMsg });
    if (!manualDisconnects.has(staffId)) {
      scheduleReconnect(staffId, staffName);
    }
  });

  return sessionMeta.get(staffId);
}

export async function disconnectSession(staffId) {
  manualDisconnects.add(staffId);
  clearReconnectTimer(staffId);
  const client = clients.get(staffId);
  clients.delete(staffId);
  if (client) {
    try {
      await client.logout();
    } catch {
      // ignore logout errors
    }
    try {
      await client.destroy();
    } catch {
      // ignore destroy errors
    }
  }
  return updateMeta(staffId, {
    status: 'disconnected',
    qrDataUrl: null,
    phoneNumber: null,
    pushName: null,
    lastError: null,
    reconnectAttempts: 0,
  });
}

export async function getChatsForSession(staffId) {
  const client = clients.get(staffId);
  const meta = sessionMeta.get(staffId);
  if (!client || meta?.status !== 'ready') {
    return [];
  }
  const chats = await client.getChats();
  return chats.slice(0, 60).map((c) => {
    const jid = c.id?._serialized || '';
    const isGroup = Boolean(c.isGroup || jid.endsWith('@g.us'));
    const readablePhone = isGroup ? 'Group Chat' : formatReadablePhone(c.id?.user || jid);
    const rawLast = c.lastMessage?.body || '';
    return {
      id: jid,
      staffId,
      name: c.name || readablePhone || 'Unknown Contact',
      phone: readablePhone,
      lastMessage:
        rawLast || (c.lastMessage?.hasMedia ? `[${c.lastMessage.type || 'Media'}]` : ''),
      lastMessageAt: c.timestamp
        ? new Date(c.timestamp * 1000).toISOString()
        : new Date().toISOString(),
      unreadCount: c.unreadCount || 0,
      isGroup,
    };
  });
}

export async function getMessagesForChat(staffId, chatId) {
  const client = clients.get(staffId);
  const meta = sessionMeta.get(staffId);
  if (!client || meta?.status !== 'ready') {
    return [];
  }
  const chat = await client.getChatById(chatId);
  const messages = await chat.fetchMessages({ limit: 50 });
  return messages.map((m) => {
    const rawBody = String(m.body || '').trim();
    return {
      id: m.id?._serialized || `m-${m.timestamp || Date.now()}`,
      chatId,
      from: m.from || '',
      to: m.to || '',
      body: rawBody || (m.hasMedia ? `[${m.type || 'Media'} attachment]` : ''),
      fromMe: Boolean(m.fromMe),
      timestamp: m.timestamp
        ? new Date(m.timestamp * 1000).toISOString()
        : new Date().toISOString(),
    };
  });
}

export async function sendMessageViaSession(staffId, to, text) {
  const client = clients.get(staffId);
  const meta = sessionMeta.get(staffId);
  if (!client || meta?.status !== 'ready') {
    throw new Error('WhatsApp session is not connected for this staff member.');
  }

  const usage = getRateUsage(staffId);
  if (usage.totalSendsLastHour >= safetyConfig.maxTotalSendsPerHour) {
    throw new Error(
      `Anti-Ban Safety Limit reached (${safetyConfig.maxTotalSendsPerHour} messages/hr). Wait briefly before sending more.`
    );
  }

  const jid = to.includes('@') ? to : `${to.replace(/\D/g, '')}@c.us`;
  const sent = await client.sendMessage(jid, text);
  recordOutboundSend(staffId, false);
  return {
    id: sent?.id?._serialized || `m-${Date.now()}`,
    chatId: jid,
    from: sent?.from || '',
    to: jid,
    body: text,
    fromMe: true,
    timestamp: new Date().toISOString(),
  };
}

export function getAutomationsForStaff(staffId) {
  if (!automationsByStaff[staffId]) {
    return defaultRulesForStaff(staffId);
  }
  return automationsByStaff[staffId];
}

export function setAutomationsForStaff(staffId, rules) {
  if (!Array.isArray(rules)) throw new Error('automations must be an array');
  const scoped = rules.map((r) => ({ ...r, staffId }));
  automationsByStaff[staffId] = scoped;
  saveRulesToDisk();
  return scoped;
}

export function getNotifications(viewerStaffId, canViewAll) {
  if (canViewAll) return notificationsLog;
  return notificationsLog.filter((n) => n.staffId === viewerStaffId);
}

export function listBroadcasts(viewerStaffId, canViewAll, targetStaffId = '') {
  if (targetStaffId) {
    if (!canViewAll && viewerStaffId !== targetStaffId) return [];
    return broadcastCampaigns.filter((c) => c.staffId === targetStaffId);
  }
  if (canViewAll) return broadcastCampaigns;
  return broadcastCampaigns.filter((c) => c.staffId === viewerStaffId);
}

function emitBroadcastUpdate(campaign) {
  campaign.updatedAt = new Date().toISOString();
  campaign.sent = campaign.recipients.filter((r) => r.status === 'sent').length;
  campaign.skipped = campaign.recipients.filter((r) => r.status === 'skipped').length;
  campaign.failed = campaign.recipients.filter((r) => r.status === 'failed').length;
  saveBroadcastsToDisk();
  emitEvent('broadcast', campaign);
}

function renderBroadcastText(template, recipient, showcaseUrl) {
  return String(template || '')
    .replaceAll('{Name}', recipient.name || 'there')
    .replaceAll('{Client_Name}', recipient.name || 'there')
    .replaceAll('{Phone}', formatReadablePhone(recipient.phone))
    .replaceAll('{Showcase_Link}', showcaseUrl || '');
}

async function runBroadcastQueue(campaignId, showcaseUrl = '') {
  if (activeBroadcastRunners.has(campaignId)) return;
  activeBroadcastRunners.add(campaignId);

  try {
    const campaign = broadcastCampaigns.find((c) => c.id === campaignId);
    if (!campaign) return;

    const client = clients.get(campaign.staffId);
    const meta = sessionMeta.get(campaign.staffId);
    if (!client || meta?.status !== 'ready') {
      campaign.status = 'paused';
      emitBroadcastUpdate(campaign);
      pushNotification(
        campaign.staffId,
        'connection',
        `Broadcast Paused: ${campaign.name}`,
        'WhatsApp session is not connected. Reconnect and click Resume.'
      );
      return;
    }

    for (let i = 0; i < campaign.recipients.length; i++) {
      if (campaign.status !== 'running') break;
      const recipient = campaign.recipients[i];
      if (recipient.status !== 'pending') continue;

      const usage = getRateUsage(campaign.staffId);
      if (usage.totalSendsLastHour >= safetyConfig.maxTotalSendsPerHour) {
        campaign.status = 'paused';
        recipient.error = `Hourly safety limit (${safetyConfig.maxTotalSendsPerHour}/hr) reached`;
        emitBroadcastUpdate(campaign);
        pushNotification(
          campaign.staffId,
          'connection',
          `Broadcast Auto-Paused: ${campaign.name}`,
          `Anti-Ban limit (${safetyConfig.maxTotalSendsPerHour} sends/hr) reached. Resume after cooldown.`
        );
        break;
      }

      const digits = String(recipient.phone || '').replace(/\D/g, '');
      const normalized = digits.length === 10 ? `91${digits}` : digits;

      recipient.status = 'checking';
      recipient.error = undefined;
      emitBroadcastUpdate(campaign);

      if (normalized.length < 10) {
        recipient.status = 'skipped';
        recipient.error = 'Invalid phone number';
        emitBroadcastUpdate(campaign);
        continue;
      }

      try {
        // wwebjs best practice: check registration + resolve official serialized ID
        const isRegistered = await client.isRegisteredUser(`${normalized}@c.us`);
        if (!isRegistered) {
          recipient.status = 'skipped';
          recipient.error = 'Not registered on WhatsApp';
          emitBroadcastUpdate(campaign);
          continue;
        }
        const numberId = await client.getNumberId(normalized);
        if (!numberId?._serialized) {
          recipient.status = 'skipped';
          recipient.error = 'Could not resolve WhatsApp ID';
          emitBroadcastUpdate(campaign);
          continue;
        }

        if (campaign.status !== 'running') {
          recipient.status = 'pending';
          emitBroadcastUpdate(campaign);
          break;
        }

        recipient.status = 'sending';
        emitBroadcastUpdate(campaign);

        // Human-like typing cue before sending
        try {
          const chat = await client.getChatById(numberId._serialized);
          if (chat?.sendStateTyping) await chat.sendStateTyping();
        } catch {
          // ignore if chat doesn't exist yet
        }
        await sleep(randomBetween(1200, 2600));

        const text = renderBroadcastText(campaign.messageTemplate, recipient, showcaseUrl);
        await client.sendMessage(numberId._serialized, text);
        recordOutboundSend(campaign.staffId, false);

        recipient.status = 'sent';
        recipient.sentAt = new Date().toISOString();
        emitBroadcastUpdate(campaign);
      } catch (err) {
        recipient.status = 'failed';
        recipient.error = err instanceof Error ? err.message : 'Send failed';
        emitBroadcastUpdate(campaign);
      }

      // Randomized anti-ban queue jitter before next recipient
      const hasMorePending = campaign.recipients.slice(i + 1).some((r) => r.status === 'pending');
      if (hasMorePending && campaign.status === 'running') {
        const minMs = Math.max(3000, Number(campaign.minDelaySec || 8) * 1000);
        const maxMs = Math.max(minMs, Number(campaign.maxDelaySec || 15) * 1000);
        const waitMs = randomBetween(minMs, maxMs);
        await sleep(waitMs);
      }
    }

    const remaining = campaign.recipients.some((r) => r.status === 'pending');
    if (!remaining && campaign.status === 'running') {
      campaign.status = 'completed';
      emitBroadcastUpdate(campaign);
      pushNotification(
        campaign.staffId,
        'automation',
        `Broadcast Completed: ${campaign.name}`,
        `Sent: ${campaign.sent} · Skipped: ${campaign.skipped} · Failed: ${campaign.failed}`,
        { receivingStaffName: campaign.staffName }
      );
    }
  } finally {
    activeBroadcastRunners.delete(campaignId);
  }
}

export function startBroadcastCampaign({
  staffId,
  staffName = '',
  name,
  messageTemplate,
  recipients = [],
  minDelaySec = 8,
  maxDelaySec = 15,
  showcaseUrl = '',
}) {
  const client = clients.get(staffId);
  const meta = sessionMeta.get(staffId);
  if (!client || meta?.status !== 'ready') {
    throw new Error('Connect WhatsApp via QR before starting a live broadcast.');
  }

  // Deduplicate recipients by phone digits
  const seen = new Set();
  const deduped = [];
  for (const r of recipients) {
    const digits = String(r.phone || '').replace(/\D/g, '');
    const key = digits.length >= 10 ? digits.slice(-10) : digits;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    deduped.push({
      id: `br-${Date.now()}-${deduped.length}`,
      name: String(r.name || '').trim() || formatReadablePhone(r.phone),
      phone: formatReadablePhone(r.phone),
      status: 'pending',
    });
  }

  if (deduped.length === 0) {
    throw new Error('Provide at least one valid recipient phone number.');
  }

  const safeMin = Math.max(4, Math.min(60, Number(minDelaySec) || 8));
  const safeMax = Math.max(safeMin, Math.min(90, Number(maxDelaySec) || 15));

  const campaign = {
    id: `bc-${Date.now()}`,
    staffId,
    staffName: staffName || meta?.staffName || meta?.pushName || staffId,
    name: String(name || '').trim() || `Broadcast ${new Date().toLocaleTimeString()}`,
    messageTemplate: String(messageTemplate || '').trim(),
    status: 'running',
    minDelaySec: safeMin,
    maxDelaySec: safeMax,
    total: deduped.length,
    sent: 0,
    skipped: 0,
    failed: 0,
    recipients: deduped,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  broadcastCampaigns.unshift(campaign);
  if (broadcastCampaigns.length > 50) broadcastCampaigns.length = 50;
  emitBroadcastUpdate(campaign);

  // Fire-and-forget sequential queue
  void runBroadcastQueue(campaign.id, showcaseUrl);
  return campaign;
}

export function controlBroadcastCampaign(campaignId, action, viewerStaffId, canViewAll, showcaseUrl = '') {
  const campaign = broadcastCampaigns.find((c) => c.id === campaignId);
  if (!campaign) return { error: 'Campaign not found', status: 404 };
  if (!canViewAll && viewerStaffId && campaign.staffId !== viewerStaffId) {
    return { error: 'Forbidden', status: 403 };
  }

  if (action === 'pause') {
    campaign.status = 'paused';
    emitBroadcastUpdate(campaign);
    return { campaign, status: 200 };
  }

  if (action === 'cancel') {
    campaign.status = 'cancelled';
    emitBroadcastUpdate(campaign);
    return { campaign, status: 200 };
  }

  if (action === 'resume') {
    if (campaign.status === 'completed' || campaign.status === 'cancelled') {
      return { error: `Cannot resume a ${campaign.status} campaign`, status: 400 };
    }
    campaign.status = 'running';
    emitBroadcastUpdate(campaign);
    void runBroadcastQueue(campaign.id, showcaseUrl);
    return { campaign, status: 200 };
  }

  return { error: 'Invalid broadcast action', status: 400 };
}

export function registerSseClient(res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'Access-Control-Allow-Origin': '*',
  });
  res.write(': connected\n\n');
  sseClients.add(res);
  return () => sseClients.delete(res);
}
