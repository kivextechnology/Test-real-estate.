import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  GitBranch,
  Inbox,
  Lock,
  Megaphone,
  MessageCircle,
  MessageSquareText,
  QrCode,
  ShieldCheck,
  Sparkles,
  Workflow,
  Zap,
} from 'lucide-react';
import type {
  BroadcastCampaign,
  NavTab,
  QuickReplyItem,
  WhatsAppAutomationRule,
  WhatsAppConversation,
  WhatsAppMessageItem,
  WhatsAppNotificationItem,
  WhatsAppProviderSettings,
  WhatsAppSafetyConfig,
  WhatsAppSessionInfo,
} from '../../types/crm';
import { useAuth } from '../../context/AuthContext';
import { useCRM } from '../../context/CRMContext';
import { useToast } from '../../context/ToastContext';
import {
  DEFAULT_PROVIDER_SETTINGS,
  DEFAULT_SAFETY_CONFIG,
  assignWaCloudChat,
  connectWaSession,
  disconnectWaSession,
  fetchWaAutomations,
  fetchWaBroadcasts,
  fetchWaChats,
  fetchWaCloudChats,
  fetchWaCloudConfig,
  fetchWaCloudMessages,
  fetchWaHealth,
  fetchWaMessages,
  fetchWaSessions,
  loadLocalAutomations,
  loadQuickReplies,
  matchAutomationRule,
  saveLocalAutomations,
  saveQuickReplies,
  saveWaSafetyConfig,
  sendWaCloudMessage,
  sendWaMessage,
} from '../../services/whatsappBridge';
import { TemplatesView } from '../templates/TemplatesView';
import { WhatsAppInboxPane } from './WhatsAppInboxPane';
import { WhatsAppBroadcastPane } from './WhatsAppBroadcastPane';
import { WhatsAppAutomationPane } from './WhatsAppAutomationPane';
import { WhatsAppWorkflowAutomationsPane } from './WhatsAppWorkflowAutomationsPane';
import { WhatsAppFlowsPane } from './WhatsAppFlowsPane';
import { WhatsAppAIAgentsPane } from './WhatsAppAIAgentsPane';
import { WhatsAppConnectPane } from './WhatsAppConnectPane';

type HubTab =
  | 'inbox'
  | 'broadcast'
  | 'triggers'
  | 'automations'
  | 'flows'
  | 'ai_agents'
  | 'templates'
  | 'connect';

interface WhatsAppHubViewProps {
  onNavigate: (tab: NavTab) => void;
  onPushWaNotification: (
    item: Omit<WhatsAppNotificationItem, 'id' | 'timestamp' | 'read'> & {
      id?: string;
      timestamp?: string;
      read?: boolean;
    }
  ) => void;
  initialChatId?: string | null;
  initialStaffId?: string | null;
  initialHubTab?: HubTab | null;
  initialConnectMode?: 'qr' | 'api' | null;
  initialInboxFilter?: 'all' | 'unread' | 'direct' | 'groups' | 'api' | 'auto_replied' | null;
  onTargetConsumed?: () => void;
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function WhatsAppHubView({
  onNavigate,
  onPushWaNotification,
  initialChatId = null,
  initialStaffId = null,
  initialHubTab = null,
  initialConnectMode = null,
  initialInboxFilter = null,
  onTargetConsumed,
}: WhatsAppHubViewProps) {
  const { currentUser, canViewAllWhatsApp, isAdmin } = useAuth();
  const { staff } = useCRM();
  const { showToast } = useToast();

  const currentUserId = currentUser?.id ?? '';

  const [hubTab, setHubTab] = useState<HubTab>(initialHubTab ?? 'inbox');
  const [connectModeTarget, setConnectModeTarget] = useState<'qr' | 'api' | null>(
    initialConnectMode
  );
  const [inboxFilterTarget, setInboxFilterTarget] = useState<
    'all' | 'unread' | 'direct' | 'groups' | 'api' | 'auto_replied' | null
  >(initialInboxFilter);

  useEffect(() => {
    if (initialHubTab || initialConnectMode || initialInboxFilter) {
      onTargetConsumed?.();
    }
  }, [initialHubTab, initialConnectMode, initialInboxFilter, onTargetConsumed]);
  const [wwebjsAvailable, setWwebjsAvailable] = useState(false);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [safetyConfig, setSafetyConfig] = useState<WhatsAppSafetyConfig>(DEFAULT_SAFETY_CONFIG);
  const [providerSettings, setProviderSettings] =
    useState<WhatsAppProviderSettings>(DEFAULT_PROVIDER_SETTINGS);
  const [quickReplies, setQuickReplies] = useState<QuickReplyItem[]>(() => loadQuickReplies());

  const handleSaveQuickReplies = (next: QuickReplyItem[]) => {
    setQuickReplies(next);
    saveQuickReplies(next);
  };
  const [sessions, setSessions] = useState<WhatsAppSessionInfo[]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState<string>(
    initialStaffId && canViewAllWhatsApp ? initialStaffId : currentUserId
  );

  const activeStaffId = selectedStaffId || currentUserId;
  const activeStaffName =
    staff.find((s) => s.id === activeStaffId)?.name || currentUser?.name || 'Advisor';
  const activeSession = sessions.find((s) => s.staffId === activeStaffId);
  const activeSessionStatus = activeSession?.status;

  const visibleStaffOptions = useMemo(() => {
    if (canViewAllWhatsApp) return staff.filter((s) => s.active);
    return currentUser ? [currentUser] : [];
  }, [canViewAllWhatsApp, staff, currentUser]);

  // Scoped state
  const [automationsByStaff, setAutomationsByStaff] = useState<
    Record<string, WhatsAppAutomationRule[]>
  >({});
  const [campaigns, setCampaigns] = useState<BroadcastCampaign[]>([]);
  const [conversations, setConversations] = useState<WhatsAppConversation[]>([]);
  const [chatsLoading, setChatsLoading] = useState(false);
  const [chatsError, setChatsError] = useState<string | null>(null);

  const [messagesByChat, setMessagesByChat] = useState<Record<string, WhatsAppMessageItem[]>>({});
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(initialChatId);

  const loadChatsNow = useCallback(async () => {
    if (!currentUserId || !activeStaffId) return;
    setChatsLoading(true);
    setChatsError(null);
    const res = await fetchWaChats(activeStaffId, currentUserId, canViewAllWhatsApp);
    setChatsLoading(false);
    if (res.error) {
      setChatsError(res.error);
      return;
    }
    setConversations(res.items);
  }, [activeStaffId, currentUserId, canViewAllWhatsApp]);

  const loadMessagesNow = useCallback(
    async (chatId: string) => {
      if (!currentUserId || !activeStaffId || !chatId) return;
      setMessagesLoading(true);
      setMessagesError(null);
      const res = await fetchWaMessages(activeStaffId, chatId, currentUserId, canViewAllWhatsApp);
      setMessagesLoading(false);
      if (res.error) {
        setMessagesError(res.error);
        return;
      }
      setMessagesByChat((prev) => ({ ...prev, [chatId]: res.items }));
    },
    [activeStaffId, currentUserId, canViewAllWhatsApp]
  );

  // Health, safety, sessions, and live SSE subscription
  useEffect(() => {
    let mounted = true;
    void fetchWaHealth().then((health) => {
      if (!mounted) return;
      setWwebjsAvailable(health.wwebjsAvailable);
      setHealthError(health.error ?? null);
      if (health.safety) setSafetyConfig(health.safety);
    });

    if (currentUserId) {
      void fetchWaSessions(currentUserId, canViewAllWhatsApp).then((list) => {
        if (mounted) setSessions(list);
      });
      void fetchWaCloudConfig(currentUserId, canViewAllWhatsApp).then((cfg) => {
        if (mounted) setProviderSettings(cfg.providerSettings);
      });
    }

    const source = new EventSource('/api/wa/events');
    source.addEventListener('session', (ev) => {
      try {
        const next = JSON.parse((ev as MessageEvent).data) as WhatsAppSessionInfo;
        setSessions((prev) => [next, ...prev.filter((s) => s.staffId !== next.staffId)]);
      } catch {
        // ignore
      }
    });
    source.addEventListener('message', (ev) => {
      try {
        const msg = JSON.parse((ev as MessageEvent).data) as WhatsAppMessageItem & {
          staffId?: string;
        };
        if (msg.staffId && msg.staffId !== activeStaffId) return;
        setMessagesByChat((prev) => {
          const existing = prev[msg.chatId] ?? [];
          if (existing.some((e) => e.id === msg.id)) return prev;
          return { ...prev, [msg.chatId]: [...existing, msg] };
        });
        setConversations((prev) =>
          prev.map((c) =>
            c.id === msg.chatId
              ? {
                  ...c,
                  lastMessage: msg.body,
                  lastMessageAt: msg.timestamp,
                  unreadCount: msg.fromMe ? c.unreadCount : c.unreadCount + 1,
                  autoReplied: msg.autoReplied ? true : c.autoReplied,
                }
              : c
          )
        );
      } catch {
        // ignore
      }
    });
    source.addEventListener('broadcast', (ev) => {
      try {
        const camp = JSON.parse((ev as MessageEvent).data) as BroadcastCampaign;
        if (camp.staffId !== activeStaffId && !canViewAllWhatsApp) return;
        setCampaigns((prev) => {
          const exists = prev.some((c) => c.id === camp.id);
          return exists ? prev.map((c) => (c.id === camp.id ? camp : c)) : [camp, ...prev];
        });
      } catch {
        // ignore
      }
    });
    source.addEventListener('notification', (ev) => {
      try {
        const n = JSON.parse((ev as MessageEvent).data) as WhatsAppNotificationItem;
        if (canViewAllWhatsApp || n.staffId === currentUserId) {
          onPushWaNotification({
            id: n.id,
            timestamp: n.timestamp,
            read: n.read,
            staffId: n.staffId,
            receivingStaffName: n.receivingStaffName,
            type: n.type,
            title: n.title,
            body: n.body,
            senderName: n.senderName,
            senderPhone: n.senderPhone,
            messagePreview: n.messagePreview,
            ruleName: n.ruleName,
            chatId: n.chatId,
          });
        }
      } catch {
        // ignore
      }
    });

    return () => {
      mounted = false;
      source.close();
    };
  }, [currentUserId, canViewAllWhatsApp, activeStaffId, onPushWaNotification]);

  // Fetch per-user automations & broadcasts when active staff changes
  useEffect(() => {
    if (!currentUserId || !activeStaffId) return;
    let mounted = true;
    void fetchWaAutomations(activeStaffId, currentUserId, canViewAllWhatsApp).then((rules) => {
      if (mounted) setAutomationsByStaff((prev) => ({ ...prev, [activeStaffId]: rules }));
    });
    void fetchWaBroadcasts(activeStaffId, currentUserId, canViewAllWhatsApp).then((list) => {
      if (mounted) setCampaigns(list);
    });
    return () => {
      mounted = false;
    };
  }, [activeStaffId, currentUserId, canViewAllWhatsApp]);

  // Sync chats (Personal QR + Official Cloud API merged cleanly)
  useEffect(() => {
    if (!currentUserId || !activeStaffId) return;
    let mounted = true;
    void (async () => {
      const merged: WhatsAppConversation[] = [];
      if (providerSettings.personalQrEnabled && activeSessionStatus === 'ready') {
        const res = await fetchWaChats(activeStaffId, currentUserId, canViewAllWhatsApp);
        if (!mounted) return;
        if (res.error) setChatsError(res.error);
        else merged.push(...res.items.map((c) => ({ ...c, channel: 'qr' as const })));
      }
      if (providerSettings.cloudApiEnabled) {
        const apiChats = await fetchWaCloudChats(currentUserId, canViewAllWhatsApp);
        if (!mounted) return;
        merged.push(...apiChats.map((c) => ({ ...c, channel: 'api' as const })));
      }
      if (merged.length > 0 && mounted) {
        setConversations(
          merged.sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt))
        );
      }
    })();
    return () => {
      mounted = false;
    };
  }, [
    activeStaffId,
    activeSessionStatus,
    currentUserId,
    canViewAllWhatsApp,
    providerSettings.personalQrEnabled,
    providerSettings.cloudApiEnabled,
  ]);

  // Sync messages when chat is selected (routes to API vs QR automatically)
  useEffect(() => {
    if (!selectedChatId || !currentUserId || !activeStaffId) return;
    let mounted = true;
    if (selectedChatId.startsWith('api:')) {
      void fetchWaCloudMessages(selectedChatId).then((msgs) => {
        if (mounted) setMessagesByChat((prev) => ({ ...prev, [selectedChatId]: msgs }));
      });
      return () => {
        mounted = false;
      };
    }
    if (activeSessionStatus !== 'ready') return;
    void fetchWaMessages(activeStaffId, selectedChatId, currentUserId, canViewAllWhatsApp).then(
      (res) => {
        if (!mounted) return;
        if (res.error) setMessagesError(res.error);
        else setMessagesByChat((prev) => ({ ...prev, [selectedChatId]: res.items }));
      }
    );
    return () => {
      mounted = false;
    };
  }, [selectedChatId, activeSessionStatus, activeStaffId, currentUserId, canViewAllWhatsApp]);

  const activeAutomations =
    automationsByStaff[activeStaffId] ?? loadLocalAutomations(activeStaffId);

  const handleSaveAutomations = (next: WhatsAppAutomationRule[]) => {
    const scoped = next.map((r) => ({ ...r, staffId: activeStaffId }));
    setAutomationsByStaff((prev) => ({ ...prev, [activeStaffId]: scoped }));
    saveLocalAutomations(activeStaffId, scoped, currentUserId, canViewAllWhatsApp);
  };

  const handleSaveSafety = async (next: WhatsAppSafetyConfig) => {
    const saved = await saveWaSafetyConfig(next);
    setSafetyConfig(saved ?? next);
  };

  const handleConnect = async (staffId: string, staffName: string) => {
    const sess = await connectWaSession(staffId, staffName);
    if (sess) {
      setSessions((prev) => [sess, ...prev.filter((s) => s.staffId !== sess.staffId)]);
      showToast('Session Starting', 'info', 'Restoring saved session or generating QR...');
    } else {
      showToast('Backend Offline', 'warning', 'Start server.mjs on port 3001 first.');
    }
  };

  const handleDisconnect = async (staffId: string) => {
    const sess = await disconnectWaSession(staffId);
    if (sess) {
      setSessions((prev) => [sess, ...prev.filter((s) => s.staffId !== sess.staffId)]);
      if (staffId === activeStaffId) {
        setConversations([]);
        setSelectedChatId(null);
      }
      showToast('WhatsApp Disconnected', 'info');
    }
  };

  const handleSendMessage = async (to: string, text: string) => {
    if (to.startsWith('api:')) {
      try {
        const sent = await sendWaCloudMessage(
          providerSettings.cloudKeyMode === 'per_staff' ? activeStaffId : 'shared',
          to.replace(/^api:/, ''),
          text
        );
        setMessagesByChat((prev) => ({ ...prev, [to]: [...(prev[to] ?? []), sent] }));
      } catch (err) {
        showToast(
          'Cloud Send Failed',
          'error',
          err instanceof Error ? err.message : 'Check API key in Settings'
        );
        return;
      }
    } else if (activeSessionStatus === 'ready') {
      try {
        const sent = await sendWaMessage(activeStaffId, to, text);
        setMessagesByChat((prev) => ({ ...prev, [to]: [...(prev[to] ?? []), sent] }));
      } catch (err) {
        showToast(
          'Send Blocked',
          'error',
          err instanceof Error ? err.message : 'Could not send message'
        );
        return;
      }
    } else {
      const sent: WhatsAppMessageItem = {
        id: `sim-out-${Date.now()}`,
        chatId: to,
        from: currentUser?.phone || 'me',
        to,
        body: text,
        fromMe: true,
        timestamp: new Date().toISOString(),
      };
      setMessagesByChat((prev) => ({ ...prev, [to]: [...(prev[to] ?? []), sent] }));
    }
    setConversations((prev) =>
      prev.map((c) =>
        c.id === to
          ? { ...c, lastMessage: text, lastMessageAt: new Date().toISOString(), unreadCount: 0 }
          : c
      )
    );
  };

  const handleCampaignUpdate = (camp: BroadcastCampaign) => {
    setCampaigns((prev) => {
      const exists = prev.some((c) => c.id === camp.id);
      return exists ? prev.map((c) => (c.id === camp.id ? camp : c)) : [camp, ...prev];
    });
  };

  const handleSimulateIncoming = () => {
    if (!currentUser) return;
    const chatId = '919825031450@c.us';
    const senderName = 'Rajeshbhai Patel';
    const senderPhone = '+91 98250 31450';
    const sampleText = 'Hi, what is the price for 3BHK in Ahmedabad?';
    const incoming: WhatsAppMessageItem = {
      id: `sim-in-${Date.now()}`,
      chatId,
      from: chatId,
      to: currentUser.phone || 'me',
      body: sampleText,
      fromMe: false,
      timestamp: new Date().toISOString(),
    };
    const matched = matchAutomationRule(sampleText, activeAutomations);
    const msgs: WhatsAppMessageItem[] = [incoming];

    if (matched) {
      const showcaseUrl = `${window.location.origin}${window.location.pathname}?page=catalog`;
      const autoReply = matched.includeShowcaseLink
        ? `${matched.replyText} ${showcaseUrl}`
        : matched.replyText;
      msgs.push({
        id: `sim-auto-${Date.now() + 1}`,
        chatId,
        from: currentUser.phone || 'me',
        to: chatId,
        body: autoReply,
        fromMe: true,
        autoReplied: true,
        ruleName: matched.name,
        timestamp: new Date().toISOString(),
      });
      handleSaveAutomations(
        activeAutomations.map((r) => (r.id === matched.id ? { ...r, hits: (r.hits || 0) + 1 } : r))
      );
      onPushWaNotification({
        staffId: activeStaffId,
        receivingStaffName: activeStaffName,
        type: 'automation',
        title: `Auto-Reply → ${senderName}`,
        body: autoReply,
        senderName,
        senderPhone,
        messagePreview: autoReply,
        ruleName: matched.name,
        chatId,
      });
    } else {
      onPushWaNotification({
        staffId: activeStaffId,
        receivingStaffName: activeStaffName,
        type: 'message',
        title: senderName,
        body: sampleText,
        senderName,
        senderPhone,
        messagePreview: sampleText,
        chatId,
      });
    }

    setConversations((prev) => {
      const exists = prev.some((c) => c.id === chatId);
      const updated: WhatsAppConversation = {
        id: chatId,
        staffId: activeStaffId,
        name: senderName,
        phone: senderPhone,
        lastMessage: msgs[msgs.length - 1].body,
        lastMessageAt: new Date().toISOString(),
        unreadCount: matched ? 0 : 1,
        autoReplied: Boolean(matched),
      };
      return exists ? prev.map((c) => (c.id === chatId ? updated : c)) : [updated, ...prev];
    });
    setMessagesByChat((prev) => ({
      ...prev,
      [chatId]: [...(prev[chatId] ?? []), ...msgs],
    }));
    setSelectedChatId(chatId);
    showToast(
      matched ? `Simulated + Auto-Replied (${matched.name})` : 'Simulated Incoming Message',
      'success'
    );
  };

  const apiOnlyTabs: HubTab[] = ['automations', 'flows', 'ai_agents'];
  const effectiveHubTab: HubTab =
    !providerSettings.cloudApiEnabled && apiOnlyTabs.includes(hubTab) ? 'inbox' : hubTab;

  const tabs: Array<{ id: HubTab; label: string; badge?: string; icon: React.ReactNode }> = [
    { id: 'inbox', label: 'Inbox', icon: <Inbox className="h-4 w-4" /> },
    { id: 'broadcast', label: 'Broadcasts', icon: <Megaphone className="h-4 w-4" /> },
    { id: 'triggers', label: 'Triggers', icon: <Zap className="h-4 w-4" /> },
    ...(providerSettings.cloudApiEnabled
      ? [
          {
            id: 'automations' as HubTab,
            label: 'Automations',
            icon: <Workflow className="h-4 w-4" />,
          },
          {
            id: 'flows' as HubTab,
            label: 'Flows',
            badge: 'BETA',
            icon: <GitBranch className="h-4 w-4" />,
          },
          {
            id: 'ai_agents' as HubTab,
            label: 'AI Agents',
            icon: <Sparkles className="h-4 w-4" />,
          },
        ]
      : []),
    { id: 'templates', label: 'Templates', icon: <MessageSquareText className="h-4 w-4" /> },
    { id: 'connect', label: 'Connect', icon: <QrCode className="h-4 w-4" /> },
  ];

  return (
    <div className="space-y-3.5">
      {/* Single Unified Hub Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-9 w-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <MessageCircle className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight leading-tight">
              WhatsApp Hub
            </h1>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
              {providerSettings.cloudApiEnabled
                ? 'Personal QR + Business API: triggers, workflow automations, flows & AI agents'
                : 'Personal QR mode: inbox, broadcasts, keyword triggers & templates'}
            </p>
          </div>
        </div>

        <nav
          aria-label="WhatsApp sections"
          className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-1 overflow-x-auto no-scrollbar max-w-full shadow-sm"
        >
          {tabs.map((tab) => {
            const active = effectiveHubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setHubTab(tab.id)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition shrink-0 ${
                  active
                    ? 'bg-royal-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {tab.icon}
                {tab.label}
                {tab.badge && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold tracking-wider ${
                      active
                        ? 'bg-gold-400 text-slate-950'
                        : 'bg-gold-100 text-gold-700 border border-gold-300'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Persistent Compact Account Switcher Strip (drives all 5 tabs) */}
      <div className="card-luxury px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar min-w-0">
          <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400 shrink-0 pr-1">
            Accounts
          </span>
          {visibleStaffOptions.map((member) => {
            const sess = sessions.find((s) => s.staffId === member.id);
            const status = sess?.status ?? 'disconnected';
            const selected = member.id === activeStaffId;
            return (
              <button
                key={member.id}
                type="button"
                onClick={() => {
                  setSelectedStaffId(member.id);
                  setSelectedChatId(null);
                  setConversations([]);
                }}
                className={`flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full border transition shrink-0 ${
                  selected
                    ? 'bg-royal-50 dark:bg-royal-900/25 border-royal-600 ring-1 ring-royal-600/25'
                    : 'bg-slate-50/70 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                }`}
              >
                <div className="relative shrink-0">
                  <div
                    className="h-7 w-7 rounded-full flex items-center justify-center text-white text-[10px] font-extrabold"
                    style={{ backgroundColor: member.avatarColor || '#1E56C9' }}
                  >
                    {getInitials(member.name)}
                  </div>
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white dark:border-slate-900 ${
                      status === 'ready'
                        ? 'bg-emerald-500'
                        : status === 'initializing' || status === 'qr'
                          ? 'bg-amber-400'
                          : 'bg-slate-300 dark:bg-slate-600'
                    }`}
                  />
                </div>
                <span className="text-xs font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                  {member.id === currentUserId ? `${member.name} (You)` : member.name}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canViewAllWhatsApp ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-royal-50 dark:bg-royal-900/30 border border-royal-200/80 dark:border-royal-800 text-[10px] font-bold text-royal-700 dark:text-royal-300">
              <ShieldCheck className="h-3 w-3" />
              {isAdmin ? 'Owner Access' : 'Team Access'}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800 text-[10px] font-bold text-amber-700 dark:text-amber-300">
              <Lock className="h-3 w-3" />
              Private
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
              activeSessionStatus === 'ready'
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                activeSessionStatus === 'ready' ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />
            {activeSessionStatus === 'ready'
              ? activeSession?.phoneNumber || 'Connected'
              : activeSessionStatus === 'initializing'
                ? 'Syncing...'
                : 'Offline'}
          </span>
        </div>
      </div>

      {/* Active Tab View */}
      {effectiveHubTab === 'inbox' && (
        <WhatsAppInboxPane
          key={inboxFilterTarget || 'default'}
          activeSession={activeSession}
          conversations={conversations}
          chatsLoading={chatsLoading}
          chatsError={chatsError}
          onRefreshChats={() => void loadChatsNow()}
          messages={selectedChatId ? messagesByChat[selectedChatId] ?? [] : []}
          messagesLoading={messagesLoading}
          messagesError={messagesError}
          onRetryMessages={() => selectedChatId && void loadMessagesNow(selectedChatId)}
          selectedChatId={selectedChatId}
          onSelectChatId={setSelectedChatId}
          onSendMessage={handleSendMessage}
          onOpenConnectTab={() => {
            setConnectModeTarget('qr');
            setHubTab('connect');
          }}
          onSimulateIncoming={handleSimulateIncoming}
          onAssignChatStaff={(chatId, staffId) => {
            setConversations((prev) =>
              prev.map((c) => (c.id === chatId ? { ...c, assignedStaffId: staffId } : c))
            );
            if (chatId.startsWith('api:')) void assignWaCloudChat(chatId, staffId);
          }}
          quickReplies={quickReplies}
          onSaveQuickReplies={handleSaveQuickReplies}
          wwebjsAvailable={wwebjsAvailable}
          initialFilter={inboxFilterTarget}
        />
      )}

      {effectiveHubTab === 'automations' && providerSettings.cloudApiEnabled && (
        <WhatsAppWorkflowAutomationsPane
          key={activeStaffId}
          activeStaffId={activeStaffId}
          activeStaffName={activeStaffName}
        />
      )}

      {effectiveHubTab === 'flows' && providerSettings.cloudApiEnabled && (
        <WhatsAppFlowsPane
          key={activeStaffId}
          activeStaffId={activeStaffId}
          activeStaffName={activeStaffName}
        />
      )}

      {effectiveHubTab === 'ai_agents' && providerSettings.cloudApiEnabled && (
        <WhatsAppAIAgentsPane
          key={activeStaffId}
          activeStaffId={activeStaffId}
          activeStaffName={activeStaffName}
        />
      )}

      {effectiveHubTab === 'broadcast' && (
        <WhatsAppBroadcastPane
          activeStaffId={activeStaffId}
          activeStaffName={activeStaffName}
          activeSession={activeSession}
          conversations={conversations}
          campaigns={campaigns}
          onCampaignUpdate={handleCampaignUpdate}
          onOpenConnectTab={() => {
            setConnectModeTarget('qr');
            setHubTab('connect');
          }}
        />
      )}

      {effectiveHubTab === 'triggers' && (
        <WhatsAppAutomationPane
          activeStaffId={activeStaffId}
          activeStaffName={activeStaffName}
          rules={activeAutomations}
          onSaveRules={handleSaveAutomations}
          onRuleTested={(rule, sampleInput, reply) => {
            onPushWaNotification({
              staffId: activeStaffId,
              receivingStaffName: activeStaffName,
              type: 'automation',
              title: `Trigger Tested: ${rule.name}`,
              body: reply,
              senderName: 'Test Sandbox',
              senderPhone: '+91 00000 00000',
              messagePreview: `Input: "${sampleInput}"\nReply: ${reply}`,
              ruleName: rule.name,
            });
          }}
        />
      )}

      {effectiveHubTab === 'templates' && (
        <TemplatesView
          onNavigate={onNavigate}
          activeStaffId={activeStaffId}
          activeStaffName={activeStaffName}
          embedded={true}
        />
      )}

      {effectiveHubTab === 'connect' && (
        <WhatsAppConnectPane
          key={connectModeTarget || 'default'}
          sessions={sessions}
          wwebjsAvailable={wwebjsAvailable}
          healthError={healthError}
          safetyConfig={safetyConfig}
          onSaveSafety={handleSaveSafety}
          onConnect={handleConnect}
          onDisconnect={handleDisconnect}
          initialConnectMode={connectModeTarget}
          providerSettings={providerSettings}
          onProviderSettingsChange={setProviderSettings}
          onOpenBusinessInbox={() => {
            setInboxFilterTarget('api');
            setHubTab('inbox');
          }}
        />
      )}
    </div>
  );
}
