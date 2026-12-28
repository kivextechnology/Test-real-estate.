import type {
  AgencyWorkspace,
  Lead,
  OfflineSyncItem,
  Property,
  SiteVisit,
  StaffMember,
  StaffNotification,
  WhatsAppTemplate,
} from '../types/crm';

const DB_NAME = 'kivex_realty_crm_db';
const DB_VERSION = 2;
const STORE_NAME = 'kv_store';
const WORKSPACES_KEY = 'kivex_workspaces_registry';

export function getApiBase(): string {
  const envUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  if (envUrl) return envUrl.replace(/\/$/, '');
  return 'https://kivexrealestateapp.onrender.com';
}

export interface PersistedCRMState {
  agency: AgencyWorkspace | null;
  leads: Lead[];
  properties: Property[];
  visits: SiteVisit[];
  staff: StaffMember[];
  notifications?: StaffNotification[];
  templates?: WhatsAppTemplate[];
  deletedIds?: string[];
  offlineQueue: OfflineSyncItem[];
  lastSyncedAt: string;
}

function mergeById<T extends { id: string }>(
  primary: T[],
  secondary: T[],
  deletedSet: Set<string>
): T[] {
  const map = new Map<string, T>();
  for (const item of secondary) {
    if (!deletedSet.has(item.id)) map.set(item.id, item);
  }
  for (const item of primary) {
    if (!deletedSet.has(item.id)) map.set(item.id, item);
  }
  return Array.from(map.values());
}

export function mergeWorkspaceStates(
  local: PersistedCRMState,
  remote: PersistedCRMState,
  preferRemote = true
): PersistedCRMState {
  const deletedSet = new Set<string>([
    ...(local.deletedIds ?? []),
    ...(remote.deletedIds ?? []),
  ]);

  const primary = preferRemote ? remote : local;
  const secondary = preferRemote ? local : remote;

  return {
    agency: primary.agency ?? secondary.agency,
    leads: mergeById(primary.leads ?? [], secondary.leads ?? [], deletedSet),
    properties: mergeById(primary.properties ?? [], secondary.properties ?? [], deletedSet),
    visits: mergeById(primary.visits ?? [], secondary.visits ?? [], deletedSet),
    staff: mergeById(primary.staff ?? [], secondary.staff ?? [], deletedSet),
    notifications: mergeById(
      primary.notifications ?? [],
      secondary.notifications ?? [],
      deletedSet
    ),
    templates: mergeById(primary.templates ?? [], secondary.templates ?? [], deletedSet),
    deletedIds: Array.from(deletedSet),
    offlineQueue: local.offlineQueue ?? [],
    lastSyncedAt: new Date().toISOString(),
  };
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function getWorkspaceRegistry(): AgencyWorkspace[] {
  try {
    const raw = localStorage.getItem(WORKSPACES_KEY);
    return raw ? (JSON.parse(raw) as AgencyWorkspace[]) : [];
  } catch {
    return [];
  }
}

export function registerWorkspaceInRegistry(ws: AgencyWorkspace): void {
  const list = getWorkspaceRegistry();
  const exists = list.some((w) => w.id === ws.id);
  const next = exists ? list.map((w) => (w.id === ws.id ? ws : w)) : [...list, ws];
  try {
    localStorage.setItem(WORKSPACES_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
}

export function findWorkspaceByInviteCode(code: string): AgencyWorkspace | null {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return null;
  return getWorkspaceRegistry().find((w) => w.inviteCode.toUpperCase() === normalized) ?? null;
}

export function loadWorkspaceStateSync(workspaceId: string): PersistedCRMState | null {
  try {
    const raw = localStorage.getItem(`kivex_ws_${workspaceId}`);
    return raw ? (JSON.parse(raw) as PersistedCRMState) : null;
  } catch {
    return null;
  }
}

export function findInvitedStaffAcrossWorkspaces(
  email: string
): { workspace: AgencyWorkspace; staffMember: StaffMember } | null {
  const emailLower = email.trim().toLowerCase();
  if (!emailLower) return null;
  const workspaces = getWorkspaceRegistry();

  for (const ws of workspaces) {
    const state = loadWorkspaceStateSync(ws.id);
    if (!state) continue;
    const match = state.staff.find(
      (s) => s.email.toLowerCase() === emailLower && s.active
    );
    if (match) {
      return { workspace: ws, staffMember: match };
    }
  }
  return null;
}

export async function findInvitedStaffAcrossWorkspacesRemote(
  email: string
): Promise<{ workspace: AgencyWorkspace; staffMember: StaffMember; state?: PersistedCRMState } | null> {
  const localMatch = findInvitedStaffAcrossWorkspaces(email);
  if (localMatch) return localMatch;

  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(
      `${getApiBase()}/api/workspace?email=${encodeURIComponent(email.trim().toLowerCase())}`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      workspace?: AgencyWorkspace | null;
      staffMember?: StaffMember | null;
      state?: PersistedCRMState | null;
    };
    if (data.workspace && data.staffMember) {
      registerWorkspaceInRegistry(data.workspace);
      if (data.state) {
        try {
          localStorage.setItem(`kivex_ws_${data.workspace.id}`, JSON.stringify(data.state));
        } catch {
          // Ignore
        }
      }
      return {
        workspace: data.workspace,
        staffMember: data.staffMember,
        state: data.state ?? undefined,
      };
    }
  } catch {
    // Offline or server unavailable
  }
  return null;
}

export async function findWorkspaceByInviteCodeRemote(
  code: string
): Promise<{ workspace: AgencyWorkspace; state?: PersistedCRMState } | null> {
  const localWs = findWorkspaceByInviteCode(code);
  if (localWs) {
    return { workspace: localWs, state: loadWorkspaceStateSync(localWs.id) ?? undefined };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(
      `${getApiBase()}/api/workspace?inviteCode=${encodeURIComponent(code.trim().toUpperCase())}`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      workspace?: AgencyWorkspace | null;
      state?: PersistedCRMState | null;
    };
    if (data.workspace) {
      registerWorkspaceInRegistry(data.workspace);
      if (data.state) {
        try {
          localStorage.setItem(`kivex_ws_${data.workspace.id}`, JSON.stringify(data.state));
        } catch {
          // Ignore
        }
      }
      return { workspace: data.workspace, state: data.state ?? undefined };
    }
  } catch {
    // Offline or server unavailable
  }
  return null;
}

export async function saveWorkspaceState(
  workspaceId: string,
  state: PersistedCRMState
): Promise<void> {
  const storageKey = `kivex_ws_${workspaceId}`;
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // Ignore storage quota warnings
  }

  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(state, storageKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback already written to localStorage
  }

  // Sync to Neon PostgreSQL via Render/Vercel /api/workspace when online (non-blocking)
  if (typeof navigator !== 'undefined' && navigator.onLine && state.agency && workspaceId !== 'default') {
    fetch(`${getApiBase()}/api/workspace`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspaceId, state }),
    }).catch(() => {
      // Offline or unavailable
    });
  }
}

export async function fetchRemoteWorkspaceState(
  workspaceId: string
): Promise<PersistedCRMState | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  if (!workspaceId || workspaceId === 'default') return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(
      `${getApiBase()}/api/workspace?workspaceId=${encodeURIComponent(workspaceId)}&t=${Date.now()}`,
      { signal: controller.signal, cache: 'no-store' }
    );
    clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as { state?: PersistedCRMState | null };
      if (data.state) {
        try {
          localStorage.setItem(`kivex_ws_${workspaceId}`, JSON.stringify(data.state));
        } catch {
          // Ignore
        }
        return data.state;
      }
    }
  } catch {
    // Fallback to IndexedDB / LocalStorage
  }
  return null;
}

export async function loadWorkspaceState(
  workspaceId: string
): Promise<PersistedCRMState | null> {
  const storageKey = `kivex_ws_${workspaceId}`;

  const remote = await fetchRemoteWorkspaceState(workspaceId);
  if (remote) return remote;

  try {
    const db = await openDB();
    const fromIDB = await new Promise<PersistedCRMState | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(storageKey);
      req.onsuccess = () => resolve((req.result as PersistedCRMState) ?? null);
      req.onerror = () => reject(req.error);
    });
    if (fromIDB) return fromIDB;
  } catch {
    // Fallback to localStorage
  }

  return loadWorkspaceStateSync(workspaceId);
}
