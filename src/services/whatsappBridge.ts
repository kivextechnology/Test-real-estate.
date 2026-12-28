import type {
  BroadcastCampaign,
  QuickReplyItem,
  WhatsAppAIAgentConfig,
  WhatsAppAutomationRule,
  WhatsAppCloudCredential,
  WhatsAppConversation,
  WhatsAppFlow,
  WhatsAppMessageItem,
  WhatsAppNotificationItem,
  WhatsAppProviderSettings,
  WhatsAppSafetyConfig,
  WhatsAppSessionInfo,
} from '../types/crm';

export const WA_AUTOMATIONS_KEY_PREFIX = 'kivex_wa_automations_v2_';
export const WA_NOTIFICATIONS_KEY = 'kivex_wa_notifications_v2';

export const DEFAULT_SAFETY_CONFIG: WhatsAppSafetyConfig = {
  minDelayMs: 2500,
  maxDelayMs: 6000,
  maxAutoRepliesPerHour: 12,
  maxTotalSendsPerHour: 30,
  replyOnlyMode: true,
};

export function createDefaultAutomationRules(staffId: string): WhatsAppAutomationRule[] {
  const now = new Date().toISOString();
  return [
    {
      id: `rule-price-${staffId}`,
      staffId,
      name: 'Price Inquiry Auto-Reply',
      trigger: 'price',
      matchType: 'contains',
      replyText:
        'Thank you for messaging! Our listings start from ₹65K/mo (lease) and ₹1.25 Cr (sale). Please share your preferred city & BHK so I can send matching options.',
      active: true,
      cooldownMinutes: 60,
      includeShowcaseLink: true,
      hits: 0,
      createdAt: now,
    },
    {
      id: `rule-brochure-${staffId}`,
      staffId,
      name: 'Brochure & Showcase Link',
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
    {
      id: `rule-hi-${staffId}`,
      staffId,
      name: 'Welcome Greeting',
      trigger: 'hi',
      matchType: 'exact',
      replyText:
        'Hello! Welcome. Reply with your preferred area (e.g. Ahmedabad, Surat), "price", or "brochure" and I will share matching properties.',
      active: true,
      cooldownMinutes: 120,
      includeShowcaseLink: false,
      hits: 0,
      createdAt: now,
    },
  ];
}

export interface WaHealthStatus {
  ok: boolean;
  wwebjsAvailable: boolean;
  error?: string | null;
  activeSessions: number;
  savedSessionCount?: number;
  safety?: WhatsAppSafetyConfig;
}

export interface FetchListResult<T> {
  items: T[];
  error: string | null;
}

export function formatReadablePhone(raw: string | undefined | null): string {
  if (!raw) return '';
  const cleaned = raw.replace(/@.+$/, '').trim();
  const digits = cleaned.replace(/\D/g, '');
  if (!digits) return cleaned;
  // Indian 12-digit number starting with 91
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return `+${digits}`;
}

export async function fetchWaHealth(): Promise<WaHealthStatus> {
  try {
    const res = await fetch('/api/wa/health');
    if (!res.ok) throw new Error('Health check failed');
    return (await res.json()) as WaHealthStatus;
  } catch {
    return {
      ok: false,
      wwebjsAvailable: false,
      error: 'Backend server not reachable at /api/wa/health.',
      activeSessions: 0,
    };
  }
}

export async function fetchWaSessions(
  viewerStaffId: string,
  canViewAllWhatsApp: boolean
): Promise<WhatsAppSessionInfo[]> {
  try {
    const qs = new URLSearchParams({
      viewerStaffId,
      canViewAllWhatsApp: String(canViewAllWhatsApp),
    });
    const res = await fetch(`/api/wa/sessions?${qs}`);
    if (!res.ok) return [];
    const data = (await res.json()) as { sessions?: WhatsAppSessionInfo[] };
    return data.sessions ?? [];
  } catch {
    return [];
  }
}

export async function connectWaSession(
  staffId: string,
  staffName: string
): Promise<WhatsAppSessionInfo | null> {
  const res = await fetch('/api/wa/sessions/connect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ staffId, staffName }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { session?: WhatsAppSessionInfo };
  return data.session ?? null;
}

export async function disconnectWaSession(staffId: string): Promise<WhatsAppSessionInfo | null> {
  const res = await fetch('/api/wa/sessions/disconnect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ staffId }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { session?: WhatsAppSessionInfo };
  return data.session ?? null;
}

export async function fetchWaChats(
  staffId: string,
  viewerStaffId: string,
  canViewAllWhatsApp: boolean
): Promise<FetchListResult<WhatsAppConversation>> {
  try {
    const qs = new URLSearchParams({
      staffId,
      viewerStaffId,
      canViewAllWhatsApp: String(canViewAllWhatsApp),
    });
    const res = await fetch(`/api/wa/chats?${qs}`);
    const data = (await res.json().catch(() => ({}))) as {
      chats?: WhatsAppConversation[];
      error?: string;
    };
    if (!res.ok) {
      return { items: [], error: data.error || `Failed to load chats (HTTP ${res.status})` };
    }
    return { items: data.chats ?? [], error: null };
  } catch (err) {
    return {
      items: [],
      error: err instanceof Error ? err.message : 'Network error while fetching chats',
    };
  }
}

export async function fetchWaMessages(
  staffId: string,
  chatId: string,
  viewerStaffId: string,
  canViewAllWhatsApp: boolean
): Promise<FetchListResult<WhatsAppMessageItem>> {
  try {
    const qs = new URLSearchParams({
      staffId,
      chatId,
      viewerStaffId,
      canViewAllWhatsApp: String(canViewAllWhatsApp),
    });
    const res = await fetch(`/api/wa/messages?${qs}`);
    const data = (await res.json().catch(() => ({}))) as {
      messages?: WhatsAppMessageItem[];
      error?: string;
    };
    if (!res.ok) {
      return { items: [], error: data.error || `Failed to load messages (HTTP ${res.status})` };
    }
    return { items: data.messages ?? [], error: null };
  } catch (err) {
    return {
      items: [],
      error: err instanceof Error ? err.message : 'Network error while fetching messages',
    };
  }
}

export async function sendWaMessage(
  staffId: string,
  to: string,
  text: string
): Promise<WhatsAppMessageItem> {
  const res = await fetch('/api/wa/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ staffId, to, text }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to send WhatsApp message');
  }
  const data = (await res.json()) as { message: WhatsAppMessageItem };
  return data.message;
}

export function loadLocalAutomations(staffId: string): WhatsAppAutomationRule[] {
  const key = `${WA_AUTOMATIONS_KEY_PREFIX}${staffId}`;
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as WhatsAppAutomationRule[];
      if (Array.isArray(parsed)) {
        return parsed.map((r) => ({ ...r, staffId: r.staffId || staffId }));
      }
    }
  } catch {
    // ignore
  }
  return createDefaultAutomationRules(staffId);
}

export async function fetchWaAutomations(
  staffId: string,
  viewerStaffId: string,
  canViewAllWhatsApp: boolean
): Promise<WhatsAppAutomationRule[]> {
  try {
    const qs = new URLSearchParams({
      staffId,
      viewerStaffId,
      canViewAllWhatsApp: String(canViewAllWhatsApp),
    });
    const res = await fetch(`/api/wa/automations?${qs}`);
    if (!res.ok) return loadLocalAutomations(staffId);
    const data = (await res.json()) as { automations?: WhatsAppAutomationRule[] };
    if (Array.isArray(data.automations) && data.automations.length > 0) {
      try {
        localStorage.setItem(
          `${WA_AUTOMATIONS_KEY_PREFIX}${staffId}`,
          JSON.stringify(data.automations)
        );
      } catch {
        // ignore
      }
      return data.automations;
    }
  } catch {
    // fallback to local
  }
  return loadLocalAutomations(staffId);
}

export function saveLocalAutomations(
  staffId: string,
  rules: WhatsAppAutomationRule[],
  viewerStaffId?: string,
  canViewAllWhatsApp = false
): void {
  const scoped = rules.map((r) => ({ ...r, staffId }));
  try {
    localStorage.setItem(`${WA_AUTOMATIONS_KEY_PREFIX}${staffId}`, JSON.stringify(scoped));
  } catch {
    // ignore
  }
  void fetch('/api/wa/automations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      staffId,
      viewerStaffId: viewerStaffId || staffId,
      canViewAllWhatsApp,
      automations: scoped,
    }),
  }).catch(() => {
    // backend optional in pure-frontend mode
  });
}

export function loadLocalWaNotifications(): WhatsAppNotificationItem[] {
  try {
    const raw = localStorage.getItem(WA_NOTIFICATIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WhatsAppNotificationItem[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export async function fetchWaNotifications(
  viewerStaffId: string,
  canViewAllWhatsApp: boolean
): Promise<WhatsAppNotificationItem[]> {
  try {
    const qs = new URLSearchParams({
      viewerStaffId,
      canViewAllWhatsApp: String(canViewAllWhatsApp),
    });
    const res = await fetch(`/api/wa/notifications?${qs}`);
    if (!res.ok) return loadLocalWaNotifications();
    const data = (await res.json()) as { notifications?: WhatsAppNotificationItem[] };
    return Array.isArray(data.notifications) ? data.notifications : [];
  } catch {
    return loadLocalWaNotifications();
  }
}

export function saveLocalWaNotifications(items: WhatsAppNotificationItem[]): void {
  try {
    localStorage.setItem(WA_NOTIFICATIONS_KEY, JSON.stringify(items.slice(0, 200)));
  } catch {
    // ignore
  }
}

export async function saveWaSafetyConfig(
  config: WhatsAppSafetyConfig
): Promise<WhatsAppSafetyConfig | null> {
  try {
    const res = await fetch('/api/wa/safety', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ safety: config }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { safety?: WhatsAppSafetyConfig };
    return data.safety ?? null;
  } catch {
    return null;
  }
}

export interface ParsedBroadcastRecipient {
  name: string;
  phone: string;
}

/**
 * Parses pasted lines like:
 *  "Rajeshbhai Patel, +91 98250 31450"
 *  "98790 44556"
 */
export function parseBroadcastNumbers(raw: string): ParsedBroadcastRecipient[] {
  const lines = raw
    .split(/\r?\n|;/)
    .map((l) => l.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const result: ParsedBroadcastRecipient[] = [];

  for (const line of lines) {
    const parts = line.split(',').map((p) => p.trim()).filter(Boolean);
    let name = '';
    let phone = '';
    if (parts.length >= 2) {
      const p0Digits = parts[0].replace(/\D/g, '');
      const p1Digits = parts[1].replace(/\D/g, '');
      if (p1Digits.length >= 8) {
        name = parts[0];
        phone = parts[1];
      } else if (p0Digits.length >= 8) {
        phone = parts[0];
        name = parts[1];
      }
    } else {
      phone = line;
    }
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10) continue;
    const key = digits.slice(-10);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      name: name || formatReadablePhone(digits),
      phone: formatReadablePhone(digits),
    });
  }
  return result;
}

export async function fetchWaBroadcasts(
  staffId: string,
  viewerStaffId: string,
  canViewAllWhatsApp: boolean
): Promise<BroadcastCampaign[]> {
  try {
    const qs = new URLSearchParams({
      staffId,
      viewerStaffId,
      canViewAllWhatsApp: String(canViewAllWhatsApp),
    });
    const res = await fetch(`/api/wa/broadcasts?${qs}`);
    if (!res.ok) return [];
    const data = (await res.json()) as { broadcasts?: BroadcastCampaign[] };
    return Array.isArray(data.broadcasts) ? data.broadcasts : [];
  } catch {
    return [];
  }
}

export async function startWaBroadcast(payload: {
  staffId: string;
  staffName: string;
  viewerStaffId: string;
  canViewAllWhatsApp: boolean;
  name: string;
  messageTemplate: string;
  recipients: ParsedBroadcastRecipient[];
  minDelaySec: number;
  maxDelaySec: number;
  showcaseUrl: string;
}): Promise<BroadcastCampaign> {
  const res = await fetch('/api/wa/broadcasts/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    campaign?: BroadcastCampaign;
    error?: string;
  };
  if (!res.ok || !data.campaign) {
    throw new Error(data.error || 'Could not start broadcast');
  }
  return data.campaign;
}

export async function controlWaBroadcast(
  campaignId: string,
  action: 'pause' | 'resume' | 'cancel',
  viewerStaffId: string,
  canViewAllWhatsApp: boolean,
  showcaseUrl = ''
): Promise<BroadcastCampaign> {
  const res = await fetch(`/api/wa/broadcasts/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ campaignId, viewerStaffId, canViewAllWhatsApp, showcaseUrl }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    campaign?: BroadcastCampaign;
    error?: string;
  };
  if (!res.ok || !data.campaign) {
    throw new Error(data.error || `Failed to ${action} broadcast`);
  }
  return data.campaign;
}

export const QUICK_REPLIES_KEY = 'kivex_wa_quick_replies_v1';
export const WA_FLOWS_KEY_PREFIX = 'kivex_wa_flows_v1_';
export const WA_AI_AGENT_KEY_PREFIX = 'kivex_wa_ai_agent_v1_';

export const DEFAULT_PROVIDER_SETTINGS: WhatsAppProviderSettings = {
  personalQrEnabled: true,
  cloudApiEnabled: false,
  cloudKeyMode: 'shared',
};

export const DEFAULT_QUICK_REPLIES: QuickReplyItem[] = [
  {
    id: 'qr-price',
    shortcut: 'price',
    title: 'Price Starting Range',
    body: 'Our curated properties start from ₹65K/mo for lease and ₹1.25 Cr for sale. Which city & BHK are you exploring?',
  },
  {
    id: 'qr-visit',
    shortcut: 'visit',
    title: 'Schedule Site Visit',
    body: 'We would love to arrange a private site visit for you! Are you free tomorrow at 11:00 AM or 5:00 PM?',
  },
  {
    id: 'qr-showcase',
    shortcut: 'showcase',
    title: 'Send Showcase Link',
    body: 'Browse all photos, carpet areas, and floor plans here: ',
  },
  {
    id: 'qr-loc',
    shortcut: 'location',
    title: 'Office & Location',
    body: 'Please share your preferred locality (e.g., Ahmedabad, Surat, GIFT City) so I can send the closest matches.',
  },
];

export function loadQuickReplies(): QuickReplyItem[] {
  try {
    const raw = localStorage.getItem(QUICK_REPLIES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as QuickReplyItem[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return DEFAULT_QUICK_REPLIES;
}

export function saveQuickReplies(items: QuickReplyItem[]): void {
  try {
    localStorage.setItem(QUICK_REPLIES_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function createDefaultFlow(staffId: string): WhatsAppFlow[] {
  return [
    {
      id: `flow-qualify-${staffId}`,
      staffId,
      name: 'Buyer Qualification Flow',
      trigger: 'hi',
      active: true,
      updatedAt: new Date().toISOString(),
      nodes: [
        {
          id: 'n1',
          type: 'greeting',
          title: 'Welcome Greeting',
          message: 'Hi! Welcome to our property desk. I can help you find the right match in 30 seconds.',
        },
        {
          id: 'n2',
          type: 'question',
          title: 'Ask City & BHK',
          message: 'Which city/area (Ahmedabad, Surat, GIFT City) and BHK are you looking for?',
          nextHint: 'Replies trigger matching property suggestions',
        },
        {
          id: 'n3',
          type: 'showcase',
          title: 'Share Showcase Link',
          message: 'Here is our live Property Showcase with photos & floor plans: {Showcase_Link}',
        },
        {
          id: 'n4',
          type: 'assign_agent',
          title: 'Assign Advisor',
          message: 'Connecting you with our senior property advisor for a private site visit!',
        },
      ],
    },
  ];
}

export function loadFlowsForStaff(staffId: string): WhatsAppFlow[] {
  try {
    const raw = localStorage.getItem(`${WA_FLOWS_KEY_PREFIX}${staffId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as WhatsAppFlow[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return createDefaultFlow(staffId);
}

export function saveFlowsForStaff(staffId: string, flows: WhatsAppFlow[]): void {
  try {
    localStorage.setItem(`${WA_FLOWS_KEY_PREFIX}${staffId}`, JSON.stringify(flows));
  } catch {
    // ignore
  }
}

export function loadAIAgentForStaff(staffId: string): WhatsAppAIAgentConfig {
  try {
    const raw = localStorage.getItem(`${WA_AI_AGENT_KEY_PREFIX}${staffId}`);
    if (raw) return JSON.parse(raw) as WhatsAppAIAgentConfig;
  } catch {
    // ignore
  }
  return {
    staffId,
    enabled: true,
    name: 'Property Concierge AI',
    tone: 'Friendly',
    usePropertyInventory: true,
    autoDraftOnly: true,
    provider: 'local_rag',
    systemPrompt:
      'Answer buyer inquiries clearly using available CRM properties, prices, and areas. Never share owner phone numbers or margins.',
  };
}

export function saveAIAgentForStaff(staffId: string, cfg: WhatsAppAIAgentConfig): void {
  try {
    localStorage.setItem(`${WA_AI_AGENT_KEY_PREFIX}${staffId}`, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export async function fetchWaCloudConfig(
  viewerStaffId: string,
  canViewAllWhatsApp: boolean
): Promise<{
  providerSettings: WhatsAppProviderSettings;
  credentials: Record<string, WhatsAppCloudCredential>;
}> {
  try {
    const qs = new URLSearchParams({
      viewerStaffId,
      canViewAllWhatsApp: String(canViewAllWhatsApp),
    });
    const res = await fetch(`/api/wa-cloud/config?${qs}`);
    if (!res.ok) throw new Error('Failed');
    return (await res.json()) as {
      providerSettings: WhatsAppProviderSettings;
      credentials: Record<string, WhatsAppCloudCredential>;
    };
  } catch {
    return { providerSettings: DEFAULT_PROVIDER_SETTINGS, credentials: {} };
  }
}

export async function saveWaCloudConfig(payload: {
  providerSettings?: Partial<WhatsAppProviderSettings>;
  credential?: Partial<WhatsAppCloudCredential>;
}): Promise<{
  providerSettings: WhatsAppProviderSettings;
  credentials: Record<string, WhatsAppCloudCredential>;
} | null> {
  const res = await fetch('/api/wa-cloud/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) return null;
  return (await res.json()) as {
    providerSettings: WhatsAppProviderSettings;
    credentials: Record<string, WhatsAppCloudCredential>;
  };
}

export async function testWaCloudConnection(
  staffId: string,
  credential?: { phoneNumberId: string; accessToken: string }
): Promise<{ ok: boolean; displayPhone?: string; verifiedName?: string; error?: string }> {
  const res = await fetch('/api/wa-cloud/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ staffId, credential }),
  });
  return (await res.json()) as {
    ok: boolean;
    displayPhone?: string;
    verifiedName?: string;
    error?: string;
  };
}

export async function fetchWaCloudChats(
  viewerStaffId: string,
  canViewAllWhatsApp: boolean
): Promise<WhatsAppConversation[]> {
  try {
    const qs = new URLSearchParams({
      viewerStaffId,
      canViewAllWhatsApp: String(canViewAllWhatsApp),
    });
    const res = await fetch(`/api/wa-cloud/chats?${qs}`);
    if (!res.ok) return [];
    const data = (await res.json()) as { chats?: WhatsAppConversation[] };
    return data.chats ?? [];
  } catch {
    return [];
  }
}

export async function fetchWaCloudMessages(chatId: string): Promise<WhatsAppMessageItem[]> {
  try {
    const res = await fetch(`/api/wa-cloud/messages?chatId=${encodeURIComponent(chatId)}`);
    if (!res.ok) return [];
    const data = (await res.json()) as { messages?: WhatsAppMessageItem[] };
    return data.messages ?? [];
  } catch {
    return [];
  }
}

export async function sendWaCloudMessage(
  staffId: string,
  to: string,
  text: string
): Promise<WhatsAppMessageItem> {
  const res = await fetch('/api/wa-cloud/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ staffId, to, text }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    message?: WhatsAppMessageItem;
    error?: string;
  };
  if (!res.ok || !data.message) throw new Error(data.error || 'Cloud send failed');
  return data.message;
}

export async function assignWaCloudChat(chatId: string, staffId: string | null): Promise<boolean> {
  const res = await fetch('/api/wa-cloud/assign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chatId, staffId }),
  });
  return res.ok;
}

export function matchAutomationRule(
  text: string,
  rules: WhatsAppAutomationRule[]
): WhatsAppAutomationRule | null {
  const clean = text.trim().toLowerCase();
  if (!clean) return null;
  for (const rule of rules) {
    if (!rule.active) continue;
    const trigger = rule.trigger.trim().toLowerCase();
    if (!trigger) continue;
    if (rule.matchType === 'exact' && clean === trigger) return rule;
    if (rule.matchType === 'starts_with' && clean.startsWith(trigger)) return rule;
    if (rule.matchType === 'contains' && clean.includes(trigger)) return rule;
  }
  return null;
}
