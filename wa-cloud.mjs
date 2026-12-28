import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_FILE = path.join(__dirname, '.wa_cloud_config.json');
const CHATS_FILE = path.join(__dirname, '.wa_cloud_chats.json');

function defaultConfig() {
  return {
    providerSettings: {
      personalQrEnabled: true,
      cloudApiEnabled: false,
      cloudKeyMode: 'shared', // 'shared' | 'per_staff'
    },
    credentials: {
      shared: {
        staffId: 'shared',
        phoneNumberId: '',
        wabaId: '',
        accessToken: '',
        verifyToken: 'kivex-wa-verify',
        displayPhone: '',
        verifiedName: '',
        status: 'unverified',
        lastError: '',
      },
    },
  };
}

let cloudConfig = loadConfig();
let cloudChats = loadChats(); // array of { id, staffId, assignedStaffId, name, phone, lastMessage, lastMessageAt, unreadCount, channel: 'api', messages: [] }

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
      return {
        providerSettings: { ...defaultConfig().providerSettings, ...(parsed.providerSettings || {}) },
        credentials: { ...defaultConfig().credentials, ...(parsed.credentials || {}) },
      };
    }
  } catch {
    // ignore corrupt config
  }
  return defaultConfig();
}

function saveConfig() {
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(cloudConfig, null, 2), 'utf8');
  } catch {
    // ignore write failures
  }
}

function loadChats() {
  try {
    if (fs.existsSync(CHATS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CHATS_FILE, 'utf8'));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore corrupt chats
  }
  return [];
}

function saveChats() {
  try {
    fs.writeFileSync(CHATS_FILE, JSON.stringify(cloudChats.slice(0, 200), null, 2), 'utf8');
  } catch {
    // ignore write failures
  }
}

function maskSecret(token) {
  const s = String(token || '').trim();
  if (!s) return '';
  if (s.length <= 6) return '••••••';
  return `••••••••${s.slice(-4)}`;
}

function resolveCredential(staffId = 'shared') {
  if (cloudConfig.providerSettings.cloudKeyMode === 'per_staff' && cloudConfig.credentials[staffId]) {
    return cloudConfig.credentials[staffId];
  }
  return cloudConfig.credentials.shared ?? defaultConfig().credentials.shared;
}

export function getPublicCloudConfig(viewerStaffId = '', canViewAll = false) {
  const credentials = {};
  for (const [key, cred] of Object.entries(cloudConfig.credentials)) {
    if (!canViewAll && key !== 'shared' && viewerStaffId && key !== viewerStaffId) continue;
    credentials[key] = {
      ...cred,
      hasAccessToken: Boolean(cred.accessToken),
      accessToken: maskSecret(cred.accessToken),
    };
  }
  return {
    providerSettings: cloudConfig.providerSettings,
    credentials,
  };
}

export function saveCloudConfig(patch = {}) {
  if (patch.providerSettings && typeof patch.providerSettings === 'object') {
    cloudConfig.providerSettings = {
      personalQrEnabled:
        patch.providerSettings.personalQrEnabled !== undefined
          ? Boolean(patch.providerSettings.personalQrEnabled)
          : cloudConfig.providerSettings.personalQrEnabled,
      cloudApiEnabled:
        patch.providerSettings.cloudApiEnabled !== undefined
          ? Boolean(patch.providerSettings.cloudApiEnabled)
          : cloudConfig.providerSettings.cloudApiEnabled,
      cloudKeyMode:
        patch.providerSettings.cloudKeyMode === 'per_staff' ? 'per_staff' : 'shared',
    };
  }

  if (patch.credential && typeof patch.credential === 'object') {
    const c = patch.credential;
    const key = String(c.staffId || 'shared').trim() || 'shared';
    const existing = cloudConfig.credentials[key] ?? {
      staffId: key,
      phoneNumberId: '',
      wabaId: '',
      accessToken: '',
      verifyToken: 'kivex-wa-verify',
      status: 'unverified',
    };
    // Preserve existing token if caller sends empty or masked placeholder
    const incomingToken = String(c.accessToken ?? '').trim();
    const keepExistingToken = !incomingToken || incomingToken.includes('••••');
    cloudConfig.credentials[key] = {
      ...existing,
      staffId: key,
      phoneNumberId: String(c.phoneNumberId ?? existing.phoneNumberId).trim(),
      wabaId: String(c.wabaId ?? existing.wabaId).trim(),
      accessToken: keepExistingToken ? existing.accessToken : incomingToken,
      verifyToken: String(c.verifyToken ?? existing.verifyToken ?? 'kivex-wa-verify').trim(),
      status: keepExistingToken && existing.status === 'connected' ? 'connected' : 'unverified',
      lastError: '',
    };
  }

  saveConfig();
  return getPublicCloudConfig('', true);
}

export async function testCloudCredential(staffId = 'shared', overrides = null) {
  const saved = resolveCredential(staffId);
  const phoneNumberId = String(overrides?.phoneNumberId || saved.phoneNumberId || '').trim();
  const rawToken = String(overrides?.accessToken || '').trim();
  const accessToken =
    rawToken && !rawToken.includes('••••') ? rawToken : saved.accessToken;

  if (!phoneNumberId || !accessToken) {
    return {
      ok: false,
      error: 'Phone Number ID and Access Token are required.',
    };
  }

  try {
    const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}?fields=display_phone_number,verified_name`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data?.error?.message || `Meta API HTTP ${res.status}`;
      const targetKey = cloudConfig.providerSettings.cloudKeyMode === 'per_staff' ? staffId : 'shared';
      if (cloudConfig.credentials[targetKey]) {
        cloudConfig.credentials[targetKey].status = 'error';
        cloudConfig.credentials[targetKey].lastError = msg;
        saveConfig();
      }
      return { ok: false, error: msg };
    }

    const targetKey = cloudConfig.providerSettings.cloudKeyMode === 'per_staff' ? staffId : 'shared';
    cloudConfig.credentials[targetKey] = {
      ...(cloudConfig.credentials[targetKey] || { staffId: targetKey }),
      phoneNumberId,
      accessToken,
      displayPhone: data.display_phone_number || '',
      verifiedName: data.verified_name || '',
      status: 'connected',
      lastError: '',
    };
    saveConfig();
    return {
      ok: true,
      displayPhone: data.display_phone_number || '',
      verifiedName: data.verified_name || '',
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function sendCloudMessage({ staffId = 'shared', to, text }) {
  if (!cloudConfig.providerSettings.cloudApiEnabled) {
    throw new Error('Official WhatsApp Cloud API is disabled in Settings.');
  }
  const cred = resolveCredential(staffId);
  if (!cred.phoneNumberId || !cred.accessToken) {
    throw new Error('WhatsApp Cloud API Phone Number ID or Access Token is missing.');
  }
  const digits = String(to || '').replace(/\D/g, '');
  const toPhone = digits.length === 10 ? `91${digits}` : digits;
  if (toPhone.length < 10) throw new Error('Invalid recipient phone number.');

  const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(cred.phoneNumberId)}/messages`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cred.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: toPhone,
      type: 'text',
      text: { body: String(text || '') },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `Meta API HTTP ${res.status}`);
  }

  const chatId = `api:${toPhone}`;
  const msg = {
    id: data?.messages?.[0]?.id || `api-out-${Date.now()}`,
    chatId,
    from: cred.displayPhone || 'API',
    to: `+${toPhone}`,
    body: String(text || ''),
    fromMe: true,
    timestamp: new Date().toISOString(),
  };

  let chat = cloudChats.find((c) => c.id === chatId);
  if (!chat) {
    chat = {
      id: chatId,
      staffId,
      assignedStaffId: staffId === 'shared' ? null : staffId,
      name: `+${toPhone}`,
      phone: `+${toPhone}`,
      lastMessage: msg.body,
      lastMessageAt: msg.timestamp,
      unreadCount: 0,
      channel: 'api',
      messages: [],
    };
    cloudChats.unshift(chat);
  }
  chat.lastMessage = msg.body;
  chat.lastMessageAt = msg.timestamp;
  chat.messages.push(msg);
  saveChats();
  return msg;
}

export function listCloudChats(viewerStaffId = '', canViewAll = false) {
  const mapped = cloudChats.map(({ messages: _m, ...rest }) => rest);
  if (canViewAll) return mapped;
  return mapped.filter((c) => !c.assignedStaffId || c.assignedStaffId === viewerStaffId);
}

export function getCloudMessages(chatId) {
  const chat = cloudChats.find((c) => c.id === chatId);
  return chat?.messages ?? [];
}

export function assignCloudChat(chatId, staffId) {
  const chat = cloudChats.find((c) => c.id === chatId);
  if (!chat) return null;
  chat.assignedStaffId = staffId || null;
  saveChats();
  return { ...chat, messages: undefined };
}

export function verifyWebhookChallenge(urlObj) {
  const mode = urlObj.searchParams.get('hub.mode');
  const token = urlObj.searchParams.get('hub.verify_token');
  const challenge = urlObj.searchParams.get('hub.challenge');
  const expectedTokens = Object.values(cloudConfig.credentials)
    .map((c) => c.verifyToken)
    .filter(Boolean);
  if (mode === 'subscribe' && challenge && (expectedTokens.length === 0 || expectedTokens.includes(token))) {
    return { ok: true, challenge };
  }
  return { ok: false };
}

export function ingestWebhookEvent(body, onIncoming) {
  const entries = body?.entry ?? [];
  let ingested = 0;
  for (const entry of entries) {
    for (const change of entry?.changes ?? []) {
      const val = change?.value;
      const contacts = val?.contacts ?? [];
      for (const m of val?.messages ?? []) {
        const fromDigits = String(m.from || '').replace(/\D/g, '');
        if (!fromDigits) continue;
        const contactName =
          contacts.find((c) => c.wa_id === m.from)?.profile?.name || `+${fromDigits}`;
        const textBody = m?.text?.body || `[${m.type || 'Media'} message]`;
        const chatId = `api:${fromDigits}`;
        const ts = m.timestamp
          ? new Date(Number(m.timestamp) * 1000).toISOString()
          : new Date().toISOString();

        const msg = {
          id: m.id || `api-in-${Date.now()}-${ingested}`,
          chatId,
          from: `+${fromDigits}`,
          to: val?.metadata?.display_phone_number || 'Cloud API',
          body: textBody,
          fromMe: false,
          timestamp: ts,
        };

        let chat = cloudChats.find((c) => c.id === chatId);
        if (!chat) {
          chat = {
            id: chatId,
            staffId: 'shared',
            assignedStaffId: null,
            name: contactName,
            phone: `+${fromDigits}`,
            lastMessage: textBody,
            lastMessageAt: ts,
            unreadCount: 1,
            channel: 'api',
            messages: [],
          };
          cloudChats.unshift(chat);
        } else {
          chat.name = contactName || chat.name;
          chat.lastMessage = textBody;
          chat.lastMessageAt = ts;
          chat.unreadCount = (chat.unreadCount || 0) + 1;
        }
        chat.messages.push(msg);
        ingested += 1;
        if (onIncoming) onIncoming({ chat, message: msg });
      }
    }
  }
  if (ingested > 0) saveChats();
  return { ingested };
}
