import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bot,
  Compass,
  Info,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  SquarePen,
  UserPlus,
  Users,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import type {
  Lead,
  QuickReplyItem,
  WhatsAppConversation,
  WhatsAppMessageItem,
  WhatsAppSessionInfo,
} from '../../types/crm';
import { useAuth } from '../../context/AuthContext';
import { useCRM } from '../../context/CRMContext';
import { useToast } from '../../context/ToastContext';
import { formatINR, getTodayISO } from '../../utils/formatters';
import { QuickRepliesModal } from './QuickRepliesModal';

interface WhatsAppInboxPaneProps {
  activeSession?: WhatsAppSessionInfo;
  conversations: WhatsAppConversation[];
  chatsLoading: boolean;
  chatsError: string | null;
  onRefreshChats: () => void;
  messages: WhatsAppMessageItem[];
  messagesLoading: boolean;
  messagesError: string | null;
  onRetryMessages: () => void;
  selectedChatId: string | null;
  onSelectChatId: (chatId: string | null) => void;
  onSendMessage: (to: string, text: string) => Promise<void>;
  onOpenConnectTab: () => void;
  onSimulateIncoming?: () => void;
  onAssignChatStaff?: (chatId: string, staffId: string | null) => void;
  quickReplies?: QuickReplyItem[];
  onSaveQuickReplies?: (next: QuickReplyItem[]) => void;
  wwebjsAvailable: boolean;
  initialFilter?: InboxFilter | null;
}

const DOODLE_BG_STYLE = {
  backgroundImage:
    'radial-gradient(circle at 20px 20px, rgba(100, 116, 139, 0.14) 1.5px, transparent 0), radial-gradient(circle at 60px 60px, rgba(100, 116, 139, 0.09) 1.5px, transparent 0)',
  backgroundSize: '80px 80px',
};

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

type InboxFilter = 'all' | 'unread' | 'direct' | 'groups' | 'api' | 'auto_replied';

export function WhatsAppInboxPane({
  activeSession,
  conversations,
  chatsLoading,
  chatsError,
  onRefreshChats,
  messages,
  messagesLoading,
  messagesError,
  onRetryMessages,
  selectedChatId,
  onSelectChatId,
  onSendMessage,
  onOpenConnectTab,
  onSimulateIncoming,
  onAssignChatStaff,
  quickReplies = [],
  onSaveQuickReplies,
  wwebjsAvailable,
  initialFilter = null,
}: WhatsAppInboxPaneProps) {
  const { currentUser, canViewAllWhatsApp } = useAuth();
  const { leads, staff, addLead } = useCRM();
  const { showToast, celebrateDone } = useToast();

  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<InboxFilter>(initialFilter ?? 'all');
  const [composer, setComposer] = useState('');
  const [sending, setSending] = useState(false);
  const [showInfoDrawer, setShowInfoDrawer] = useState(false);
  const [showQuickRepliesModal, setShowQuickRepliesModal] = useState(false);
  const [quickReplySeed, setQuickReplySeed] = useState('');

  const isConnected = activeSession?.status === 'ready';

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((c) => {
      const isGrp = Boolean(c.isGroup || c.id.endsWith('@g.us'));
      if (filterMode === 'unread' && c.unreadCount <= 0) return false;
      if (filterMode === 'direct' && isGrp) return false;
      if (filterMode === 'groups' && !isGrp) return false;
      if (filterMode === 'api' && c.channel !== 'api') return false;
      if (filterMode === 'auto_replied' && !c.autoReplied) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.lastMessage.toLowerCase().includes(q)
      );
    });
  }, [conversations, search, filterMode]);

  const activeChat = conversations.find((c) => c.id === selectedChatId) ?? null;

  const matchedLead: Lead | undefined = useMemo(() => {
    if (!activeChat) return undefined;
    const chatDigits = activeChat.phone.replace(/\D/g, '').slice(-10);
    if (chatDigits.length < 7) return undefined;
    return leads.find((l) => l.phone.replace(/\D/g, '').slice(-10) === chatDigits);
  }, [activeChat, leads]);

  const matchedQuickReplies = useMemo(() => {
    if (!composer.startsWith('/')) return [];
    const term = composer.slice(1).toLowerCase().trim();
    return quickReplies.filter(
      (q) =>
        !term ||
        q.shortcut.toLowerCase().includes(term) ||
        q.title.toLowerCase().includes(term)
    );
  }, [composer, quickReplies]);

  const handleSaveAsLead = () => {
    if (!activeChat) return;
    addLead({
      fullName: activeChat.name,
      phone: activeChat.phone,
      source: 'Walk-in',
      lookingFor: 'Buy',
      budgetMin: 10000000,
      budgetMax: 20000000,
      preferredLocations: ['Ahmedabad'],
      bhkRequirement: '3BHK',
      assignedStaffId: activeChat.assignedStaffId ?? currentUser?.id ?? null,
      priority: 'Warm',
      stage: 'New Inquiry',
      nextFollowUpDate: getTodayISO(),
      nextFollowUpTime: '11:00',
      notes: `Added from WhatsApp (${activeChat.channel === 'api' ? 'Cloud API' : 'Personal QR'}) inbox.`,
      createdBy: currentUser?.name,
    });
    celebrateDone('Saved as CRM Lead!', activeChat.name);
  };

  const handleSend = async () => {
    if (!activeChat || !composer.trim() || sending) return;
    setSending(true);
    try {
      await onSendMessage(activeChat.id, composer.trim());
      setComposer('');
    } finally {
      setSending(false);
    }
  };

  const unreadTotal = conversations.filter((c) => c.unreadCount > 0).length;

  return (
    <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-950 overflow-hidden shadow-luxury flex flex-col h-[calc(100vh-15.5rem)] min-h-[540px] max-h-[820px]">
      {/* Compact Disconnected Notice */}
      {!isConnected && (
        <div className="px-4 py-2 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200/80 dark:border-amber-800/60 flex flex-wrap items-center justify-center gap-2 text-xs font-medium text-amber-800 dark:text-amber-200 shrink-0">
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span>
            {activeSession?.status === 'initializing'
              ? 'Restoring saved WhatsApp session...'
              : wwebjsAvailable
                ? 'This WhatsApp account is disconnected.'
                : 'Install whatsapp-web.js or test with Simulator.'}
          </span>
          <button
            type="button"
            onClick={onOpenConnectTab}
            className="font-bold underline hover:text-amber-900 dark:hover:text-white"
          >
            Connect QR
          </button>
          {onSimulateIncoming && (
            <button
              type="button"
              onClick={onSimulateIncoming}
              className="px-2 py-0.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 font-bold text-[11px]"
            >
              Simulate Message
            </button>
          )}
        </div>
      )}

      {/* Split Workspace: Native Mobile Toggle + Collapsible Info Drawer */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Left Pane: Conversation List (hidden on < lg when a chat is active) */}
        <aside
          className={`${
            activeChat ? 'hidden lg:flex' : 'flex'
          } w-full lg:w-[320px] xl:w-[340px] shrink-0 border-r border-slate-200/80 dark:border-slate-800 flex-col min-h-0 bg-white dark:bg-slate-950`}
        >
          {/* Search & Actions */}
          <div className="p-3 border-b border-slate-100 dark:border-slate-800 space-y-2.5 shrink-0">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search chats..."
                  className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-8 pr-3 text-xs outline-none focus:border-royal-600 focus:ring-2 focus:ring-royal-600/15"
                />
              </div>
              {isConnected && (
                <button
                  type="button"
                  onClick={onRefreshChats}
                  disabled={chatsLoading}
                  aria-label="Refresh chats"
                  title="Sync chats"
                  className="h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:border-royal-500 transition shrink-0 disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${chatsLoading ? 'animate-spin' : ''}`} />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setQuickReplySeed('');
                  setShowQuickRepliesModal(true);
                }}
                aria-label="Manage quick replies"
                title="Quick Replies (/shortcut)"
                className="h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-gold-600 hover:border-royal-500 transition shrink-0"
              >
                <Zap className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onOpenConnectTab}
                aria-label="Connection settings"
                title="Connect / Safety"
                className="h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:border-royal-500 transition shrink-0"
              >
                <SquarePen className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Pill Filter Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  ['all', `All (${conversations.length})`],
                  ['unread', unreadTotal > 0 ? `Unread (${unreadTotal})` : 'Unread'],
                  ['direct', 'Direct'],
                  ['groups', 'Groups'],
                  ['api', 'API'],
                  ['auto_replied', 'Auto'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilterMode(id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border transition shrink-0 ${
                    filterMode === id
                      ? 'bg-royal-600 border-royal-600 text-white'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Scrollable List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
            {chatsLoading ? (
              <div className="p-8 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-5 w-5 animate-spin text-royal-600" />
                <span>Syncing chats...</span>
              </div>
            ) : chatsError ? (
              <div className="p-6 text-center space-y-2.5">
                <AlertCircle className="h-5 w-5 mx-auto text-rose-500" />
                <p className="text-xs text-rose-600 dark:text-rose-400">{chatsError}</p>
                <button
                  type="button"
                  onClick={onRefreshChats}
                  className="px-3.5 py-1.5 rounded-lg bg-royal-600 text-white text-xs font-bold"
                >
                  Retry
                </button>
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="h-full min-h-[200px] flex flex-col items-center justify-center gap-2 p-6 text-center text-xs text-slate-500">
                <MessageSquare className="h-8 w-8 text-slate-300 dark:text-slate-700" />
                <span>No conversations match</span>
                {isConnected && (
                  <button
                    type="button"
                    onClick={onRefreshChats}
                    className="text-royal-600 font-bold hover:underline"
                  >
                    Refresh Chats
                  </button>
                )}
              </div>
            ) : (
              filteredConversations.map((chat) => {
                const active = chat.id === selectedChatId;
                const isGrp = Boolean(chat.isGroup || chat.id.endsWith('@g.us'));
                return (
                  <button
                    key={chat.id}
                    type="button"
                    onClick={() => onSelectChatId(chat.id)}
                    className={`w-full px-3.5 py-3 text-left transition flex items-center gap-3 ${
                      active
                        ? 'bg-royal-50/90 dark:bg-royal-900/25 border-l-2 border-l-royal-600'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-900/70'
                    }`}
                  >
                    <div
                      className={`h-10 w-10 rounded-full text-white text-xs font-bold flex items-center justify-center shrink-0 ${
                        isGrp ? 'bg-slate-600 dark:bg-slate-700' : 'bg-royal-600'
                      }`}
                    >
                      {isGrp ? <Users className="h-4 w-4" /> : getInitials(chat.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                          <span className="truncate">{chat.name}</span>
                          {chat.channel === 'api' && (
                            <span className="px-1.5 py-0.2 rounded bg-royal-50 dark:bg-royal-900/40 text-royal-700 dark:text-royal-300 text-[9px] font-extrabold uppercase shrink-0">
                              API
                            </span>
                          )}
                        </p>
                        <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                          {new Date(chat.lastMessageAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {chat.lastMessage || chat.phone}
                        </p>
                        <div className="flex items-center gap-1 shrink-0">
                          {chat.autoReplied && (
                            <span title="Auto-replied">
                              <Bot className="h-3.5 w-3.5 text-royal-600" />
                            </span>
                          )}
                          {chat.unreadCount > 0 && (
                            <span className="h-4 min-w-[16px] px-1 rounded-full bg-emerald-500 text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                              {chat.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Center Pane: Message Thread (full-width on < lg when activeChat is selected) */}
        <section
          className={`${
            activeChat ? 'flex' : 'hidden lg:flex'
          } flex-1 flex-col min-w-0 min-h-0 bg-slate-100/70 dark:bg-[#0d1117]`}
          style={DOODLE_BG_STYLE}
        >
          {!activeChat ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="h-14 w-14 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm flex items-center justify-center mb-3">
                <MessageSquare className="h-6 w-6 text-royal-600" />
              </div>
              <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                Select a conversation
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
                Pick a contact from the left to read messages, reply, or share your Property Showcase link.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="px-3.5 py-2.5 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectChatId(null)}
                    aria-label="Back to conversations"
                    className="lg:hidden h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className="h-9 w-9 rounded-full bg-royal-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {activeChat.isGroup ? <Users className="h-4 w-4" /> : getInitials(activeChat.name)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate leading-tight">
                      {activeChat.name}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums truncate">
                      {activeChat.phone}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const url = `${window.location.origin}${window.location.pathname}?page=catalog`;
                      setComposer(`Here is our Property Showcase: ${url}`);
                    }}
                    className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-royal-200 dark:border-royal-800 bg-royal-50 dark:bg-royal-900/25 text-[11px] font-bold text-royal-700 dark:text-royal-300 hover:bg-royal-100/80 transition"
                  >
                    <Compass className="h-3.5 w-3.5" />
                    Insert Showcase
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowInfoDrawer((v) => !v)}
                    aria-label="Toggle contact info"
                    title="Contact & Lead Info"
                    className={`h-9 w-9 rounded-xl border flex items-center justify-center transition ${
                      showInfoDrawer
                        ? 'bg-royal-600 border-royal-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-royal-500'
                    }`}
                  >
                    <Info className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Messages Stream */}
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {messagesLoading ? (
                  <div className="h-full flex items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin text-royal-600" />
                    Loading messages...
                  </div>
                ) : messagesError ? (
                  <div className="h-full flex flex-col items-center justify-center gap-2 text-center">
                    <AlertCircle className="h-5 w-5 text-rose-500" />
                    <p className="text-xs text-rose-600 dark:text-rose-400">{messagesError}</p>
                    <button
                      type="button"
                      onClick={onRetryMessages}
                      className="px-3.5 py-1.5 rounded-lg bg-royal-600 text-white text-xs font-bold"
                    >
                      Retry
                    </button>
                  </div>
                ) : messages.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500">
                    No messages in this conversation yet.
                  </div>
                ) : (
                  messages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex ${m.fromMe ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[82%] sm:max-w-[75%] rounded-2xl px-3.5 py-2 text-xs sm:text-sm shadow-sm ${
                          m.fromMe
                            ? 'bg-emerald-600 text-white rounded-br-sm'
                            : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-bl-sm border border-slate-200/80 dark:border-slate-700'
                        }`}
                      >
                        {m.autoReplied && (
                          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-100 mb-0.5 flex items-center gap-1">
                            <Bot className="h-3 w-3" />
                            Auto-Reply{m.ruleName ? `: ${m.ruleName}` : ''}
                          </p>
                        )}
                        <p className="whitespace-pre-wrap leading-relaxed break-words">{m.body}</p>
                        <p
                          className={`text-[10px] mt-1 text-right tabular-nums ${
                            m.fromMe ? 'text-emerald-100/90' : 'text-slate-400'
                          }`}
                        >
                          {new Date(m.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Message Composer with /Quick Reply Autocomplete & Popup Trigger */}
              <div className="relative shrink-0">
                {composer.startsWith('/') && (
                  <div className="absolute bottom-full inset-x-3 mb-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-luxury-lg max-h-56 overflow-y-auto z-30 divide-y divide-slate-100 dark:divide-slate-800">
                    {matchedQuickReplies.map((qr) => (
                      <button
                        key={qr.id}
                        type="button"
                        onClick={() => setComposer(qr.body)}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-royal-50 dark:hover:bg-royal-900/20 flex items-start gap-2 text-xs"
                      >
                        <Zap className="h-3.5 w-3.5 text-gold-500 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="font-bold">
                            /{qr.shortcut}{' '}
                            <span className="text-slate-400 font-medium">· {qr.title}</span>
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">{qr.body}</p>
                        </div>
                      </button>
                    ))}
                    {onSaveQuickReplies && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuickReplySeed(composer.slice(1).trim());
                          setShowQuickRepliesModal(true);
                        }}
                        className="w-full px-3.5 py-2.5 text-left text-xs font-bold text-royal-600 dark:text-royal-300 hover:bg-royal-50 dark:hover:bg-royal-900/25 inline-flex items-center gap-1.5"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {matchedQuickReplies.length === 0
                          ? `Add Quick Reply "${composer.trim()}"`
                          : 'Add / Manage Quick Replies'}
                      </button>
                    )}
                  </div>
                )}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSend();
                  }}
                  className="p-3 bg-white dark:bg-slate-900 border-t border-slate-200/80 dark:border-slate-800 flex items-center gap-2"
                >
                  {onSaveQuickReplies && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuickReplySeed('');
                        setShowQuickRepliesModal(true);
                      }}
                      aria-label="Quick Replies"
                      title="Quick Replies (/shortcut)"
                      className="min-h-[42px] min-w-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-gold-600 hover:border-royal-500 flex items-center justify-center shrink-0 transition"
                    >
                      <Zap className="h-4 w-4" />
                    </button>
                  )}
                  <input
                    type="text"
                    value={composer}
                    onChange={(e) => setComposer(e.target.value)}
                    placeholder="Type a message or / for Quick Replies..."
                    className="flex-1 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 text-sm outline-none focus:border-royal-600 focus:ring-2 focus:ring-royal-600/15"
                  />
                  <button
                    type="submit"
                    disabled={!composer.trim() || sending}
                    aria-label="Send message"
                    className="magnetic-btn min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Send className="h-4 w-4" />
                    <span className="hidden sm:inline">Send</span>
                  </button>
                </form>
              </div>
            </>
          )}
        </section>

        {/* Collapsible Contact Info Drawer (Desktop side panel + Mobile overlay) */}
        {activeChat && showInfoDrawer && (
          <aside className="absolute inset-y-0 right-0 z-20 w-72 max-w-[85%] xl:static xl:z-auto border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 shadow-luxury-lg xl:shadow-none flex flex-col overflow-y-auto">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Contact Info
              </span>
              <button
                type="button"
                onClick={() => setShowInfoDrawer(false)}
                aria-label="Close contact info"
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="text-center space-y-1.5 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="h-14 w-14 mx-auto rounded-full bg-royal-600 text-white font-display font-bold text-lg flex items-center justify-center">
                  {activeChat.isGroup ? <Users className="h-6 w-6" /> : getInitials(activeChat.name)}
                </div>
                <p className="font-display font-bold text-sm text-slate-900 dark:text-white">
                  {activeChat.name}
                </p>
                <p className="text-xs text-slate-500 tabular-nums">{activeChat.phone}</p>
              </div>

              {matchedLead ? (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-500 uppercase text-[10px]">
                      CRM Lead
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-royal-50 dark:bg-royal-900/30 text-royal-700 dark:text-royal-300 font-bold text-[10px]">
                      {matchedLead.stage}
                    </span>
                  </div>
                  <p className="font-bold text-slate-900 dark:text-white">{matchedLead.fullName}</p>
                  <p className="text-slate-500 tabular-nums">
                    Budget: {formatINR(matchedLead.budgetMin)} – {formatINR(matchedLead.budgetMax)}
                  </p>
                  <p className="text-slate-500">
                    {matchedLead.bhkRequirement} · {matchedLead.preferredLocations.join(', ')}
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs text-slate-400">
                    No matching CRM lead found for this number yet.
                  </p>
                  <button
                    type="button"
                    onClick={handleSaveAsLead}
                    className="w-full min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Save as CRM Lead
                  </button>
                </div>
              )}

              {canViewAllWhatsApp && onAssignChatStaff && (
                <div className="space-y-1.5 text-xs">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Assign Handler (Staff)
                  </label>
                  <select
                    value={activeChat.assignedStaffId ?? ''}
                    onChange={(e) => {
                      const nextId = e.target.value || null;
                      onAssignChatStaff(activeChat.id, nextId);
                      const target = staff.find((s) => s.id === nextId);
                      showToast('Chat Assigned', 'success', target?.name || 'Unassigned');
                    }}
                    className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs font-bold"
                  >
                    <option value="">Unassigned</option>
                    {staff
                      .filter((s) => s.active)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  const url = `${window.location.origin}${window.location.pathname}?page=catalog`;
                  setComposer(`Here is our Property Showcase: ${url}`);
                  setShowInfoDrawer(false);
                }}
                className="w-full min-h-[40px] rounded-xl border border-royal-200 dark:border-royal-800 bg-royal-50 dark:bg-royal-900/20 text-royal-700 dark:text-royal-300 text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Compass className="h-3.5 w-3.5" />
                Insert Showcase Link
              </button>
            </div>
          </aside>
        )}
      </div>

      {showQuickRepliesModal && onSaveQuickReplies && (
        <QuickRepliesModal
          items={quickReplies}
          onSaveItems={onSaveQuickReplies}
          onInsert={activeChat ? (body) => setComposer(body) : undefined}
          onClose={() => setShowQuickRepliesModal(false)}
          initialShortcut={quickReplySeed}
        />
      )}
    </div>
  );
}
