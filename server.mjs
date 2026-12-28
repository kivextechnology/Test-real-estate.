import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { neon } from '@neondatabase/serverless';
import * as waManager from './wa-manager.mjs';
import * as backupManager from './backup-manager.mjs';
import * as waCloud from './wa-cloud.mjs';
import * as r2Storage from './r2-storage.mjs';
import * as redisCache from './redis-cache.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');
const PORT = Number(process.env.PORT || 3000);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function sendJson(res, status, data) {
  setCorsHeaders(res);
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function handleApiWorkspace(req, res, urlObj) {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    return sendJson(res, 500, { error: 'DATABASE_URL not configured' });
  }

  const sql = neon(databaseUrl);

  if (req.method === 'GET') {
    const workspaceId = urlObj.searchParams.get('workspaceId') || '';
    const inviteCode = (urlObj.searchParams.get('inviteCode') || '').trim().toUpperCase();
    const email = (urlObj.searchParams.get('email') || '').trim().toLowerCase();

    if (workspaceId) {
      const cacheKey = `ws:${workspaceId}`;
      const cached = await redisCache.cacheGet(cacheKey);
      if (cached !== null) {
        return sendJson(res, 200, { state: cached, cached: true });
      }
      const rows = await sql`
        SELECT payload FROM workspace_snapshots WHERE workspace_id = ${workspaceId} LIMIT 1
      `;
      const payload = rows[0]?.payload ?? null;
      if (payload) await redisCache.cacheSet(cacheKey, payload, 60);
      return sendJson(res, 200, { state: payload, cached: false });
    }

    if (inviteCode) {
      const wsRows = await sql`
        SELECT id, name, invite_code, owner_email, created_at
        FROM workspaces
        WHERE UPPER(invite_code) = ${inviteCode}
        LIMIT 1
      `;
      if (!wsRows[0]) return sendJson(res, 404, { error: 'Invite code not found' });
      const snap = await sql`
        SELECT payload FROM workspace_snapshots WHERE workspace_id = ${wsRows[0].id} LIMIT 1
      `;
      return sendJson(res, 200, {
        workspace: {
          id: wsRows[0].id,
          name: wsRows[0].name,
          inviteCode: wsRows[0].invite_code,
          ownerEmail: wsRows[0].owner_email,
          createdAt: wsRows[0].created_at,
        },
        state: snap[0]?.payload ?? null,
      });
    }

    if (email) {
      const snaps = await sql`SELECT payload FROM workspace_snapshots`;
      for (const row of snaps) {
        const payload = row.payload;
        const matchedStaff = payload?.staff?.find(
          (s) => s.email?.toLowerCase() === email && s.active
        );
        if (matchedStaff && payload?.agency) {
          return sendJson(res, 200, {
            workspace: payload.agency,
            staffMember: matchedStaff,
            state: payload,
          });
        }
      }
      return sendJson(res, 200, { workspace: null, staffMember: null });
    }

    return sendJson(res, 400, { error: 'Provide workspaceId, inviteCode, or email' });
  }

  if (req.method === 'POST') {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const rawBody = Buffer.concat(chunks).toString('utf8');
    const body = rawBody ? JSON.parse(rawBody) : {};

    const { workspaceId, state } = body;
    if (!workspaceId || !state) {
      return sendJson(res, 400, { error: 'workspaceId and state are required' });
    }

    if (state.agency) {
      await sql`
        INSERT INTO workspaces (id, name, invite_code, owner_email, created_at)
        VALUES (${state.agency.id}, ${state.agency.name}, ${state.agency.inviteCode}, ${state.agency.ownerEmail}, ${state.agency.createdAt})
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          invite_code = EXCLUDED.invite_code,
          owner_email = EXCLUDED.owner_email
      `;
    }

    await sql`
      INSERT INTO workspace_snapshots (workspace_id, payload, updated_at)
      VALUES (${workspaceId}, ${JSON.stringify(state)}::jsonb, NOW())
      ON CONFLICT (workspace_id) DO UPDATE SET
        payload = EXCLUDED.payload,
        updated_at = NOW()
    `;

    await redisCache.cacheDel(`ws:${workspaceId}`);
    return sendJson(res, 200, { ok: true });
  }

  return sendJson(res, 405, { error: 'Method not allowed' });
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const rawBody = Buffer.concat(chunks).toString('utf8');
  return rawBody ? JSON.parse(rawBody) : {};
}

function canAccessStaffSession(urlObj, targetStaffId) {
  const viewerStaffId = urlObj.searchParams.get('viewerStaffId') || '';
  const canViewAll = urlObj.searchParams.get('canViewAllWhatsApp') === 'true';
  if (canViewAll) return true;
  if (!viewerStaffId) return false;
  return viewerStaffId === targetStaffId;
}

async function handleApiWhatsApp(req, res, urlObj) {
  const p = urlObj.pathname;

  if (p === '/api/wa/health' && req.method === 'GET') {
    const info = await waManager.getHealth();
    return sendJson(res, 200, info);
  }

  if (p === '/api/wa/events' && req.method === 'GET') {
    const cleanup = waManager.registerSseClient(res);
    req.on('close', cleanup);
    return;
  }

  if (p === '/api/wa/sessions' && req.method === 'GET') {
    const viewerStaffId = urlObj.searchParams.get('viewerStaffId') || '';
    const canViewAll = urlObj.searchParams.get('canViewAllWhatsApp') === 'true';
    return sendJson(res, 200, { sessions: waManager.listSessions(viewerStaffId, canViewAll) });
  }

  if (p === '/api/wa/sessions/connect' && req.method === 'POST') {
    const { staffId, staffName } = await readJsonBody(req);
    if (!staffId) return sendJson(res, 400, { error: 'staffId is required' });
    const session = await waManager.startSession(staffId, staffName || '');
    return sendJson(res, 200, { session });
  }

  if (p === '/api/wa/sessions/disconnect' && req.method === 'POST') {
    const { staffId } = await readJsonBody(req);
    if (!staffId) return sendJson(res, 400, { error: 'staffId is required' });
    const session = await waManager.disconnectSession(staffId);
    return sendJson(res, 200, { session });
  }

  if (p === '/api/wa/chats' && req.method === 'GET') {
    const staffId = urlObj.searchParams.get('staffId') || '';
    if (!staffId) return sendJson(res, 400, { error: 'staffId is required' });
    if (!canAccessStaffSession(urlObj, staffId)) {
      return sendJson(res, 403, { error: 'Forbidden: cannot view another employee WhatsApp inbox' });
    }
    const chats = await waManager.getChatsForSession(staffId);
    return sendJson(res, 200, { chats });
  }

  if (p === '/api/wa/messages' && req.method === 'GET') {
    const staffId = urlObj.searchParams.get('staffId') || '';
    const chatId = urlObj.searchParams.get('chatId') || '';
    if (!staffId || !chatId) return sendJson(res, 400, { error: 'staffId and chatId are required' });
    if (!canAccessStaffSession(urlObj, staffId)) {
      return sendJson(res, 403, { error: 'Forbidden: cannot view another employee WhatsApp messages' });
    }
    const messages = await waManager.getMessagesForChat(staffId, chatId);
    return sendJson(res, 200, { messages });
  }

  if (p === '/api/wa/send' && req.method === 'POST') {
    const rl = await redisCache.checkRateLimit('wa:send', 30, 60);
    if (!rl.allowed) return sendJson(res, 429, { error: 'Rate limit exceeded. Slow down for WhatsApp safety.' });
    const { staffId, to, text } = await readJsonBody(req);
    if (!staffId || !to || !text) {
      return sendJson(res, 400, { error: 'staffId, to, and text are required' });
    }
    const message = await waManager.sendMessageViaSession(staffId, to, text);
    return sendJson(res, 200, { message });
  }

  if (p === '/api/wa/automations' && req.method === 'GET') {
    const staffId = urlObj.searchParams.get('staffId') || 'staff-admin-1';
    if (!canAccessStaffSession(urlObj, staffId)) {
      return sendJson(res, 403, { error: 'Forbidden: cannot view another employee automations' });
    }
    return sendJson(res, 200, { automations: waManager.getAutomationsForStaff(staffId) });
  }

  if (p === '/api/wa/automations' && req.method === 'POST') {
    const { staffId = 'staff-admin-1', viewerStaffId = '', canViewAllWhatsApp = false, automations } =
      await readJsonBody(req);
    if (!canViewAllWhatsApp && viewerStaffId && viewerStaffId !== staffId) {
      return sendJson(res, 403, { error: 'Forbidden: cannot edit another employee automations' });
    }
    const saved = waManager.setAutomationsForStaff(staffId, automations);
    return sendJson(res, 200, { automations: saved });
  }

  if (p === '/api/wa/safety' && req.method === 'GET') {
    return sendJson(res, 200, { safety: waManager.getSafetyConfig() });
  }

  if (p === '/api/wa/safety' && req.method === 'POST') {
    const { safety } = await readJsonBody(req);
    return sendJson(res, 200, { safety: waManager.updateSafetyConfig(safety || {}) });
  }

  if (p === '/api/wa/broadcasts' && req.method === 'GET') {
    const targetStaffId = urlObj.searchParams.get('staffId') || '';
    const viewerStaffId = urlObj.searchParams.get('viewerStaffId') || '';
    const canViewAll = urlObj.searchParams.get('canViewAllWhatsApp') === 'true';
    if (targetStaffId && !canAccessStaffSession(urlObj, targetStaffId)) {
      return sendJson(res, 403, { error: 'Forbidden: cannot view another employee broadcasts' });
    }
    return sendJson(res, 200, {
      broadcasts: waManager.listBroadcasts(viewerStaffId, canViewAll, targetStaffId),
    });
  }

  if (p === '/api/wa/broadcasts/start' && req.method === 'POST') {
    const rl = await redisCache.checkRateLimit('wa:broadcast', 10, 3600);
    if (!rl.allowed) return sendJson(res, 429, { error: 'Hourly broadcast start limit reached.' });
    const body = await readJsonBody(req);
    const {
      staffId,
      viewerStaffId = '',
      canViewAllWhatsApp = false,
      staffName = '',
      name,
      messageTemplate,
      recipients,
      minDelaySec,
      maxDelaySec,
      showcaseUrl = '',
    } = body;
    if (!staffId || !messageTemplate) {
      return sendJson(res, 400, { error: 'staffId and messageTemplate are required' });
    }
    if (!canViewAllWhatsApp && viewerStaffId && viewerStaffId !== staffId) {
      return sendJson(res, 403, { error: 'Forbidden: cannot broadcast from another employee account' });
    }
    const campaign = waManager.startBroadcastCampaign({
      staffId,
      staffName,
      name,
      messageTemplate,
      recipients,
      minDelaySec,
      maxDelaySec,
      showcaseUrl,
    });
    return sendJson(res, 200, { campaign });
  }

  if (p.startsWith('/api/wa/broadcasts/') && req.method === 'POST') {
    const action = p.slice('/api/wa/broadcasts/'.length).trim();
    if (['pause', 'resume', 'cancel'].includes(action)) {
      const { campaignId, viewerStaffId = '', canViewAllWhatsApp = false, showcaseUrl = '' } =
        await readJsonBody(req);
      if (!campaignId) return sendJson(res, 400, { error: 'campaignId is required' });
      const result = waManager.controlBroadcastCampaign(
        campaignId,
        action,
        viewerStaffId,
        Boolean(canViewAllWhatsApp),
        showcaseUrl
      );
      if (result.error) return sendJson(res, result.status || 400, { error: result.error });
      return sendJson(res, 200, { campaign: result.campaign });
    }
  }

  if (p === '/api/wa/notifications' && req.method === 'GET') {
    const viewerStaffId = urlObj.searchParams.get('viewerStaffId') || '';
    const canViewAll = urlObj.searchParams.get('canViewAllWhatsApp') === 'true';
    return sendJson(res, 200, {
      notifications: waManager.getNotifications(viewerStaffId, canViewAll),
    });
  }

  return sendJson(res, 404, { error: 'WhatsApp endpoint not found' });
}

async function handleApiBackup(req, res, urlObj) {
  const p = urlObj.pathname;

  if (p === '/api/backup/list' && req.method === 'GET') {
    return sendJson(res, 200, { backups: backupManager.listBackups() });
  }

  if (p === '/api/backup/data' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const saved = backupManager.saveDataBackup(body.snapshot ?? body);
    return sendJson(res, 200, { backup: saved });
  }

  if (p.startsWith('/api/backup/data/') && req.method === 'GET') {
    const id = p.slice('/api/backup/data/'.length);
    const data = backupManager.readDataBackupById(id);
    return sendJson(res, 200, data);
  }

  if (p === '/api/backup/verify' && req.method === 'POST') {
    const { id } = await readJsonBody(req);
    const result = backupManager.verifyBackupById(id);
    return sendJson(res, result.valid ? 200 : 400, result);
  }

  if (p === '/api/backup/schedule' && req.method === 'GET') {
    return sendJson(res, 200, { schedule: backupManager.getBackupSchedule() });
  }

  if (p === '/api/backup/schedule' && req.method === 'POST') {
    const body = await readJsonBody(req);
    return sendJson(res, 200, { schedule: backupManager.updateBackupSchedule(body.schedule ?? body) });
  }

  if (p === '/api/backup/run-now' && req.method === 'POST') {
    const body = await readJsonBody(req);
    if (body.snapshot) backupManager.saveLatestSnapshotCache(body.snapshot);
    const resRun = await backupManager.runScheduledBackupIfDue(true);
    return sendJson(res, resRun?.ok ? 200 : 400, resRun ?? { ok: false, error: 'Nothing ran' });
  }

  if (p === '/api/backup/drive/push' && req.method === 'POST') {
    const { id, driveFolderPath = '' } = await readJsonBody(req);
    if (!id) return sendJson(res, 400, { error: 'id is required' });
    const result = backupManager.syncBackupToDriveFolder(id, driveFolderPath);
    return sendJson(res, result.ok ? 200 : 400, result);
  }

  if (p === '/api/backup/properties' && req.method === 'POST') {
    const { properties = [] } = await readJsonBody(req);
    const saved = await backupManager.savePropertiesFolderBackup(properties);
    return sendJson(res, 200, { backup: saved });
  }

  if (p.startsWith('/api/backup/properties/zip/') && req.method === 'GET') {
    const id = p.slice('/api/backup/properties/zip/'.length);
    const buf = await backupManager.buildPropertiesZipBuffer(id);
    setCorsHeaders(res);
    res.writeHead(200, {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${id.replace(/[^a-zA-Z0-9._-]/g, '')}.zip"`,
      'Content-Length': buf.length,
    });
    res.end(buf);
    return;
  }

  return sendJson(res, 404, { error: 'Backup endpoint not found' });
}

async function handleApiWaCloud(req, res, urlObj) {
  const p = urlObj.pathname;

  if (p === '/api/wa-cloud/config' && req.method === 'GET') {
    const viewerStaffId = urlObj.searchParams.get('viewerStaffId') || '';
    const canViewAll = urlObj.searchParams.get('canViewAllWhatsApp') === 'true';
    return sendJson(res, 200, waCloud.getPublicCloudConfig(viewerStaffId, canViewAll));
  }

  if (p === '/api/wa-cloud/config' && req.method === 'POST') {
    const body = await readJsonBody(req);
    return sendJson(res, 200, waCloud.saveCloudConfig(body));
  }

  if (p === '/api/wa-cloud/test' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const result = await waCloud.testCloudCredential(body.staffId || 'shared', body.credential || null);
    return sendJson(res, result.ok ? 200 : 400, result);
  }

  if (p === '/api/wa-cloud/send' && req.method === 'POST') {
    const rl = await redisCache.checkRateLimit('wa-cloud:send', 60, 60);
    if (!rl.allowed) return sendJson(res, 429, { error: 'Rate limit exceeded.' });
    const { staffId = 'shared', to, text } = await readJsonBody(req);
    const msg = await waCloud.sendCloudMessage({ staffId, to, text });
    return sendJson(res, 200, { message: msg });
  }

  if (p === '/api/wa-cloud/chats' && req.method === 'GET') {
    const viewerStaffId = urlObj.searchParams.get('viewerStaffId') || '';
    const canViewAll = urlObj.searchParams.get('canViewAllWhatsApp') === 'true';
    return sendJson(res, 200, { chats: waCloud.listCloudChats(viewerStaffId, canViewAll) });
  }

  if (p === '/api/wa-cloud/messages' && req.method === 'GET') {
    const chatId = urlObj.searchParams.get('chatId') || '';
    return sendJson(res, 200, { messages: waCloud.getCloudMessages(chatId) });
  }

  if (p === '/api/wa-cloud/assign' && req.method === 'POST') {
    const { chatId, staffId } = await readJsonBody(req);
    const updated = waCloud.assignCloudChat(chatId, staffId);
    if (!updated) return sendJson(res, 404, { error: 'Chat not found' });
    return sendJson(res, 200, { chat: updated });
  }

  if (p === '/api/wa-cloud/webhook' && req.method === 'GET') {
    const resVerify = waCloud.verifyWebhookChallenge(urlObj);
    if (resVerify.ok) {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end(resVerify.challenge);
      return;
    }
    res.writeHead(403);
    res.end('Verification failed');
    return;
  }

  if (p === '/api/wa-cloud/webhook' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const out = waCloud.ingestWebhookEvent(body);
    return sendJson(res, 200, { ok: true, ...out });
  }

  return sendJson(res, 404, { error: 'Cloud WhatsApp endpoint not found' });
}

async function handleApiMedia(req, res, urlObj) {
  const p = urlObj.pathname;

  if (p === '/api/media/status' && req.method === 'GET') {
    return sendJson(res, 200, r2Storage.getR2Status());
  }

  if (p === '/api/media/config' && req.method === 'POST') {
    const body = await readJsonBody(req);
    return sendJson(res, 200, r2Storage.saveR2Config(body));
  }

  if (p === '/api/media/test' && req.method === 'POST') {
    const result = await r2Storage.testR2Connection();
    return sendJson(res, result.ok ? 200 : 400, result);
  }

  if (p === '/api/media/presign' && req.method === 'POST') {
    const rl = await redisCache.checkRateLimit('media:presign', 40, 60);
    if (!rl.allowed) return sendJson(res, 429, { error: 'Too many upload requests. Wait a minute.' });
    const body = await readJsonBody(req);
    try {
      const out = await r2Storage.createPresignedUpload(body);
      return sendJson(res, 200, out);
    } catch (err) {
      return sendJson(res, 400, { error: err instanceof Error ? err.message : 'Invalid upload request' });
    }
  }

  if (p === '/api/media/delete' && req.method === 'POST') {
    const { keyOrUrl } = await readJsonBody(req);
    const out = await r2Storage.deleteR2Object(keyOrUrl);
    return sendJson(res, out.ok ? 200 : 400, out);
  }

  return sendJson(res, 404, { error: 'Media endpoint not found' });
}

const server = http.createServer(async (req, res) => {
  try {
    setCorsHeaders(res);
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

    if (urlObj.pathname === '/api/workspace') {
      await handleApiWorkspace(req, res, urlObj);
      return;
    }

    if (urlObj.pathname.startsWith('/api/wa-cloud/')) {
      await handleApiWaCloud(req, res, urlObj);
      return;
    }

    if (urlObj.pathname.startsWith('/api/wa/')) {
      await handleApiWhatsApp(req, res, urlObj);
      return;
    }

    if (urlObj.pathname.startsWith('/api/backup/')) {
      await handleApiBackup(req, res, urlObj);
      return;
    }

    if (urlObj.pathname.startsWith('/api/media/')) {
      await handleApiMedia(req, res, urlObj);
      return;
    }

    if (urlObj.pathname === '/api/system/status' && req.method === 'GET') {
      const [cache, wa, backups] = await Promise.all([
        redisCache.getCacheStatus(),
        waManager.getHealth(),
        Promise.resolve(backupManager.listBackups()),
      ]);
      const cloudCfg = waCloud.getPublicCloudConfig('', true);
      return sendJson(res, 200, {
        ok: true,
        timestamp: new Date().toISOString(),
        postgres: { configured: Boolean(process.env.DATABASE_URL) },
        redis: cache,
        r2: r2Storage.getR2Status(),
        whatsappQr: {
          available: wa.wwebjsAvailable,
          activeSessions: wa.activeSessions,
          savedSessionCount: wa.savedSessionCount,
        },
        waCloud: {
          enabled: Boolean(cloudCfg.providerSettings?.cloudApiEnabled),
          configuredKeys: Object.values(cloudCfg.credentials || {}).filter((c) => c?.hasAccessToken).length,
        },
        backups: {
          count: backups.length,
          schedule: backupManager.getBackupSchedule(),
        },
      });
    }

    if (urlObj.pathname === '/api/health') {
      await redisCache.cacheDel(`ws:${workspaceId}`);
    return sendJson(res, 200, { ok: true });
    }

    // Serve static files from dist/
    let filePath = path.join(DIST_DIR, urlObj.pathname === '/' ? 'index.html' : urlObj.pathname);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(DIST_DIR, 'index.html');
    }

    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Server error' });
  }
});

server.listen(PORT, () => {
  console.log(`Kivex Real Estate CRM server running on port ${PORT}`);
  void waManager.restoreSavedSessions();
  // Check scheduled backups every 60 seconds
  setInterval(() => {
    void backupManager.runScheduledBackupIfDue(false);
  }, 60 * 1000);
});
