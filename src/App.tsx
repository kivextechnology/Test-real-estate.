import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { ClerkProvider, useClerk, useUser } from '@clerk/react';
import { Loader2 } from 'lucide-react';
import { ToastProvider, useToast } from './context/ToastContext';
import { ThemeProvider } from './context/ThemeContext';
import { LanguageProvider } from './context/LanguageContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CRMProvider, useCRM } from './context/CRMContext';
import { LoginScreen } from './components/auth/LoginScreen';
import { AppShell } from './components/layout/AppShell';
import { DashboardView } from './components/dashboard/DashboardView';
import { LeadsView } from './components/leads/LeadsView';
import { PropertiesView } from './components/properties/PropertiesView';
import { VisitsView } from './components/visits/VisitsView';
import { FloatingCalculator } from './components/common/FloatingCalculator';

// Route-level code splitting for leaner initial mobile bundle
const PropertyCatalogPage = lazy(() =>
  import('./components/catalog/PropertyCatalogPage').then((m) => ({
    default: m.PropertyCatalogPage,
  }))
);
const NotesView = lazy(() =>
  import('./components/notes/NotesView').then((m) => ({ default: m.NotesView }))
);
const FinanceView = lazy(() =>
  import('./components/finance/FinanceView').then((m) => ({ default: m.FinanceView }))
);
const WhatsAppHubView = lazy(() =>
  import('./components/whatsapp/WhatsAppHubView').then((m) => ({ default: m.WhatsAppHubView }))
);
const WhatsAppNotificationsView = lazy(() =>
  import('./components/whatsapp/WhatsAppNotificationsView').then((m) => ({
    default: m.WhatsAppNotificationsView,
  }))
);
const StaffView = lazy(() =>
  import('./components/staff/StaffView').then((m) => ({ default: m.StaffView }))
);
const SettingsView = lazy(() =>
  import('./components/settings/SettingsView').then((m) => ({ default: m.SettingsView }))
);

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-[260px] flex items-center justify-center gap-2.5 text-sm font-semibold text-slate-500"
    >
      <Loader2 className="h-5 w-5 animate-spin text-royal-600" />
      <span>Loading view...</span>
    </div>
  );
}
import { sendSystemNotification } from './services/notifications';
import { loadNotes, saveNotes } from './services/workspaceExtrasStore';
import {
  fetchWaNotifications,
  loadLocalWaNotifications,
  saveLocalWaNotifications,
} from './services/whatsappBridge';
import type { NavTab, WhatsAppNotificationItem } from './types/crm';
import type { StickyNote } from './types/workspace';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const CLERK_PUBLISHABLE_KEY =
  (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined)?.trim() ?? '';
const CLERK_ENABLED = CLERK_PUBLISHABLE_KEY.startsWith('pk_');

function ClerkUserSyncBridge() {
  const { isLoaded, isSignedIn, user } = useUser();
  const { switchWorkspace } = useCRM();
  const { clerkIdentity, onboardingState, syncClerkSession, logout } = useAuth();

  useEffect(() => {
    if (!isLoaded) return;
    if (isSignedIn && user) {
      const email = user.primaryEmailAddress?.emailAddress ?? '';
      if (email && clerkIdentity?.email.toLowerCase() !== email.toLowerCase()) {
        void syncClerkSession(
          {
            id: user.id,
            fullName: user.fullName,
            email,
          },
          switchWorkspace
        );
      }
    } else if (!isSignedIn && clerkIdentity && onboardingState !== 'pin_locked') {
      logout();
    }
  }, [
    isLoaded,
    isSignedIn,
    user,
    clerkIdentity,
    onboardingState,
    syncClerkSession,
    switchWorkspace,
    logout,
  ]);

  return null;
}

function ClerkWorkspaceWrapper() {
  const { signOut } = useClerk();
  const { logout } = useAuth();

  const handleSignOut = async () => {
    await signOut();
    logout();
  };

  return <CRMWorkspace clerkEnabled={true} onSignOut={handleSignOut} />;
}

function CRMWorkspace({
  clerkEnabled,
  onSignOut,
}: {
  clerkEnabled: boolean;
  onSignOut?: () => Promise<void> | void;
}) {
  const { currentUser, onboardingState, canViewAllWhatsApp, canAccessSection, logout } = useAuth();
  const { agency, notifications, markStaffNotificationsRead } = useCRM();
  const { showToast } = useToast();

  // Deliver unread staff notifications (e.g. Site Visits assigned by Admin) when staff opens CRM
  useEffect(() => {
    if (onboardingState !== 'ready' || !currentUser) return;
    const unread = notifications.filter((n) => n.staffId === currentUser.id && !n.read);
    if (unread.length > 0) {
      unread.forEach((n) => {
        showToast(n.title, 'info', n.message);
        void sendSystemNotification(n.title, n.message, 'visits');
      });
      markStaffNotificationsRead(currentUser.id);
    }
  }, [onboardingState, currentUser, notifications, markStaffNotificationsRead, showToast]);

  const [isStandaloneCatalog, setIsStandaloneCatalog] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('page') === 'catalog';
  });

  const [waNotifications, setWaNotifications] = useState<WhatsAppNotificationItem[]>(() =>
    loadLocalWaNotifications()
  );
  const [waFocusChatId, setWaFocusChatId] = useState<string | null>(null);
  const [waFocusStaffId, setWaFocusStaffId] = useState<string | null>(null);
  const [waTargetHubTab, setWaTargetHubTab] = useState<
    'inbox' | 'broadcast' | 'triggers' | 'automations' | 'flows' | 'ai_agents' | 'templates' | 'connect' | null
  >(null);
  const [waTargetConnectMode, setWaTargetConnectMode] = useState<'qr' | 'api' | null>(null);
  const [waTargetInboxFilter, setWaTargetInboxFilter] = useState<
    'all' | 'unread' | 'direct' | 'groups' | 'api' | 'auto_replied' | null
  >(null);

  const dedupeWaNotifications = useCallback((items: WhatsAppNotificationItem[]) => {
    const mergedMap = new Map<string, WhatsAppNotificationItem>();
    const seenConnStaff = new Set<string>();
    const sorted = [...items].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    for (const item of sorted) {
      const existing = mergedMap.get(item.id);
      if (existing) {
        if (!existing.read && item.read) {
          mergedMap.set(item.id, { ...existing, read: true });
        }
        continue;
      }
      if (item.type === 'connection') {
        if (seenConnStaff.has(item.staffId)) continue;
        seenConnStaff.add(item.staffId);
      }
      mergedMap.set(item.id, item);
      if (mergedMap.size >= 200) break;
    }
    return Array.from(mergedMap.values());
  }, []);

  const syncWaNotifications = useCallback(async () => {
    if (!currentUser?.id) return;
    const remote = await fetchWaNotifications(currentUser.id, canViewAllWhatsApp);
    setWaNotifications((prev) => {
      const next = dedupeWaNotifications([...remote, ...prev]);
      saveLocalWaNotifications(next);
      return next;
    });
  }, [currentUser?.id, canViewAllWhatsApp, dedupeWaNotifications]);

  useEffect(() => {
    if (onboardingState !== 'ready' || !currentUser?.id) return;
    void syncWaNotifications();
  }, [onboardingState, currentUser?.id, syncWaNotifications]);

  const handlePushWaNotification = useCallback(
    (
      item: Omit<WhatsAppNotificationItem, 'id' | 'timestamp' | 'read'> & {
        id?: string;
        timestamp?: string;
        read?: boolean;
      }
    ) => {
      setWaNotifications((prev) => {
        const id = item.id || `wa-n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const incoming: WhatsAppNotificationItem = {
          ...item,
          id,
          timestamp: item.timestamp || new Date().toISOString(),
          read: Boolean(item.read),
        };
        const next = dedupeWaNotifications([incoming, ...prev]);
        saveLocalWaNotifications(next);
        return next;
      });
    },
    [dedupeWaNotifications]
  );

  const [notesByStaff, setNotesByStaff] = useState<Record<string, StickyNote[]>>({});
  const [clockTs, setClockTs] = useState(() => Date.now());

  const currentUserId = currentUser?.id ?? '';
  const activeUserNotes: StickyNote[] = useMemo(() => {
    if (!currentUserId) return [];
    return notesByStaff[currentUserId] ?? loadNotes(currentUserId);
  }, [currentUserId, notesByStaff]);

  const handleSaveNotes = useCallback(
    (next: StickyNote[]) => {
      if (!currentUserId) return;
      saveNotes(currentUserId, next);
      setNotesByStaff((prev) => ({ ...prev, [currentUserId]: next }));
    },
    [currentUserId]
  );

  const dueNotesCount = useMemo(() => {
    return activeUserNotes.filter(
      (n) => !n.completed && n.reminderAt && new Date(n.reminderAt).getTime() <= clockTs
    ).length;
  }, [activeUserNotes, clockTs]);

  // Sticky-note reminder watcher (fires toast + OS alert once per due reminder)
  useEffect(() => {
    if (onboardingState !== 'ready' || !currentUserId) return;
    const checkDue = () => {
      const stored = loadNotes(currentUserId);
      const now = Date.now();
      setClockTs(now);
      let changed = false;
      const updated = stored.map((n) => {
        if (!n.completed && n.reminderAt && !n.notifiedAt) {
          const dueTs = new Date(n.reminderAt).getTime();
          if (Number.isFinite(dueTs) && dueTs <= now) {
            changed = true;
            showToast(`Reminder: ${n.title}`, 'info', n.body || 'Scheduled sticky note is due');
            void sendSystemNotification(`Note Reminder: ${n.title}`, n.body || 'Due now', 'dashboard');
            return { ...n, notifiedAt: new Date().toISOString() };
          }
        }
        return n;
      });
      if (changed) {
        saveNotes(currentUserId, updated);
        setNotesByStaff((prev) => ({ ...prev, [currentUserId]: updated }));
      }
    };
    const timer = window.setInterval(checkDue, 30000);
    return () => window.clearInterval(timer);
  }, [onboardingState, currentUserId, showToast]);

  const [activeTab, setActiveTab] = useState<NavTab>(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get('tab') as NavTab | null;
    return t &&
      [
        'dashboard',
        'leads',
        'properties',
        'catalog',
        'visits',
        'notes',
        'finance',
        'templates',
        'wa_notifications',
        'staff',
        'settings',
      ].includes(t)
      ? t
      : 'dashboard';
  });

  const handleOpenWhatsApp = useCallback(
    (opts?: {
      hubTab?:
        | 'inbox'
        | 'broadcast'
        | 'triggers'
        | 'automations'
        | 'flows'
        | 'ai_agents'
        | 'templates'
        | 'connect';
      connectMode?: 'qr' | 'api';
      inboxFilter?: 'all' | 'unread' | 'direct' | 'groups' | 'api' | 'auto_replied';
      chatId?: string | null;
      staffId?: string | null;
    }) => {
      setWaTargetHubTab(opts?.hubTab ?? null);
      setWaTargetConnectMode(opts?.connectMode ?? null);
      setWaTargetInboxFilter(opts?.inboxFilter ?? null);
      if (opts?.chatId !== undefined) setWaFocusChatId(opts.chatId);
      if (opts?.staffId !== undefined) setWaFocusStaffId(opts.staffId);
      setActiveTab('templates');
    },
    []
  );

  const waUnreadCount = useMemo(
    () =>
      waNotifications.filter(
        (n) => !n.read && (canViewAllWhatsApp || n.staffId === currentUser?.id)
      ).length,
    [waNotifications, canViewAllWhatsApp, currentUser?.id]
  );

  const [globalSearch, setGlobalSearch] = useState('');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('kivex_dark_mode') === 'true';
    } catch {
      return false;
    }
  });

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(display-mode: standalone)').matches
      : false
  );

  // Strict White-Label Document Title inside logged-in dashboard or showcase
  useEffect(() => {
    if (isStandaloneCatalog || activeTab === 'catalog') {
      document.title = `${agency?.name || 'Propex'} — Property Showcase`;
    } else if (onboardingState === 'ready' && currentUser) {
      document.title = `${agency?.name || 'Propex'} — by Kivex Technology`;
    } else {
      document.title = 'Propex — by Kivex Technology';
    }
  }, [isStandaloneCatalog, activeTab, onboardingState, currentUser, agency]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('kivex_dark_mode', String(darkMode));
    } catch {
      // Ignore
    }
  }, [darkMode]);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsStandalone(true);
      setInstallPrompt(null);
      showToast('Protex Installed!', 'success', 'Protex is now available on your home screen.');
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [showToast]);

  const handleTriggerInstall = async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstallPrompt(null);
      }
    } else {
      showToast(
        'Install Protex',
        'info',
        'In Chrome/Edge, click the Install icon in the address bar or Menu → Install Protex (iOS Safari: Share → Add to Home Screen).'
      );
    }
  };

  const handleExitStandaloneCatalog = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('page');
    window.history.replaceState({}, '', url.toString());
    setIsStandaloneCatalog(false);
  };

  if (isStandaloneCatalog) {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <PropertyCatalogPage
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          isStandaloneView={true}
          onBackToCRM={onboardingState === 'ready' && currentUser ? handleExitStandaloneCatalog : undefined}
          agentPhone={currentUser?.phone}
        />
      </Suspense>
    );
  }

  if (onboardingState !== 'ready' || !currentUser) {
    return <LoginScreen clerkEnabled={clerkEnabled} onSignOut={onSignOut ?? logout} />;
  }

  if (activeTab === 'catalog') {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <PropertyCatalogPage
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          isStandaloneView={true}
          onBackToCRM={() => setActiveTab('properties')}
          agentPhone={currentUser?.phone}
        />
      </Suspense>
    );
  }

  const allowedActiveTab: NavTab = canAccessSection(activeTab)
    ? activeTab
    : (['dashboard', 'leads', 'properties', 'visits', 'notes', 'finance', 'templates', 'wa_notifications', 'catalog', 'settings', 'staff'] as NavTab[]).find((t) => canAccessSection(t)) ?? 'dashboard';

  return (
    <AppShell
      activeTab={allowedActiveTab}
      onTabChange={setActiveTab}
      globalSearch={globalSearch}
      onGlobalSearchChange={setGlobalSearch}
      darkMode={darkMode}
      onToggleDarkMode={() => setDarkMode((d) => !d)}
      installPrompt={installPrompt}
      onTriggerInstall={handleTriggerInstall}
      isStandalone={isStandalone}
      clerkEnabled={clerkEnabled}
      onSignOut={onSignOut ?? logout}
      waUnreadCount={waUnreadCount}
      dueNotesCount={dueNotesCount}
    >
      {allowedActiveTab === 'dashboard' && <DashboardView onNavigate={setActiveTab} />}
      {allowedActiveTab === 'leads' && <LeadsView globalSearch={globalSearch} />}
      {allowedActiveTab === 'properties' && <PropertiesView globalSearch={globalSearch} />}
      {allowedActiveTab === 'visits' && <VisitsView />}
      <Suspense fallback={<RouteLoadingFallback />}>
        {allowedActiveTab === 'notes' && (
          <NotesView
            key={currentUserId}
            notes={activeUserNotes}
            staffId={currentUserId}
            staffName={currentUser.name}
            onSaveNotes={handleSaveNotes}
          />
        )}
        {allowedActiveTab === 'finance' && <FinanceView />}
        {allowedActiveTab === 'templates' && (
          <WhatsAppHubView
            onNavigate={setActiveTab}
            onPushWaNotification={handlePushWaNotification}
            initialChatId={waFocusChatId}
            initialStaffId={waFocusStaffId}
            initialHubTab={waTargetHubTab}
            initialConnectMode={waTargetConnectMode}
            initialInboxFilter={waTargetInboxFilter}
            onTargetConsumed={() => {
              setWaTargetHubTab(null);
              setWaTargetConnectMode(null);
              setWaTargetInboxFilter(null);
            }}
          />
        )}
        {allowedActiveTab === 'wa_notifications' && (
          <WhatsAppNotificationsView
            items={waNotifications}
            onRefresh={() => void syncWaNotifications()}
            onMarkAllRead={() => {
              setWaNotifications((prev) => {
                const next = prev.map((n) =>
                  canViewAllWhatsApp || n.staffId === currentUser?.id ? { ...n, read: true } : n
                );
                saveLocalWaNotifications(next);
                return next;
              });
            }}
            onMarkRead={(id) => {
              setWaNotifications((prev) => {
                const next = prev.map((n) => (n.id === id ? { ...n, read: true } : n));
                saveLocalWaNotifications(next);
                return next;
              });
            }}
            onClearSystemAlerts={() => {
              setWaNotifications((prev) => {
                const next = prev.filter(
                  (n) =>
                    !(
                      n.type === 'connection' &&
                      (canViewAllWhatsApp || n.staffId === currentUser?.id)
                    )
                );
                saveLocalWaNotifications(next);
                return next;
              });
            }}
            onClearAll={() => {
              setWaNotifications((prev) => {
                const next = canViewAllWhatsApp
                  ? []
                  : prev.filter((n) => n.staffId !== currentUser?.id);
                saveLocalWaNotifications(next);
                return next;
              });
            }}
            onOpenChat={(chatId, staffId) => {
              handleOpenWhatsApp({ hubTab: 'inbox', chatId: chatId ?? null, staffId: staffId ?? null });
            }}
          />
        )}
        {allowedActiveTab === 'staff' && <StaffView />}
        {allowedActiveTab === 'settings' && (
          <SettingsView
            onTriggerInstall={handleTriggerInstall}
            isStandalone={isStandalone}
            onNavigate={setActiveTab}
            onOpenWhatsApp={handleOpenWhatsApp}
          />
        )}
      </Suspense>
      <FloatingCalculator />
    </AppShell>
  );
}

export default function App() {
  if (CLERK_ENABLED) {
    return (
      <ClerkProvider
        publishableKey={CLERK_PUBLISHABLE_KEY}
        afterSignOutUrl="/"
        appearance={{
          variables: {
            colorPrimary: '#1E56C9',
            colorForeground: '#0F172A',
            borderRadius: '0.875rem',
          },
        }}
      >
        <ThemeProvider>
          <LanguageProvider>
            <ToastProvider>
              <CRMProvider>
                <AuthProvider>
                  <ClerkUserSyncBridge />
                  <ClerkWorkspaceWrapper />
                </AuthProvider>
              </CRMProvider>
            </ToastProvider>
          </LanguageProvider>
        </ThemeProvider>
      </ClerkProvider>
    );
  }

  return (
    <ThemeProvider>
      <LanguageProvider>
        <ToastProvider>
          <CRMProvider>
            <AuthProvider>
              <CRMWorkspace clerkEnabled={false} />
            </AuthProvider>
          </CRMProvider>
        </ToastProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
