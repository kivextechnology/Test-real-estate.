import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Bot,
  Check,
  CheckCheck,
  Copy,
  MessageCircle,
  Phone,
  QrCode,
  RefreshCw,
  Trash2,
  User,
} from 'lucide-react';
import type { WhatsAppNotificationItem } from '../../types/crm';
import { useAuth } from '../../context/AuthContext';
import { useCRM } from '../../context/CRMContext';
import { useToast } from '../../context/ToastContext';
import { formatReadablePhone } from '../../services/whatsappBridge';

type NotifFilter = 'important' | 'unread' | 'automation' | 'connection' | 'all';

interface WhatsAppNotificationsViewProps {
  items: WhatsAppNotificationItem[];
  onMarkAllRead: () => void;
  onMarkRead: (id: string) => void;
  onClearSystemAlerts?: () => void;
  onClearAll: () => void;
  onOpenChat: (chatId?: string, staffId?: string) => void;
  onRefresh?: () => void;
}

function getDateBucket(iso: string): 'Today' | 'Yesterday' | 'Earlier' {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Earlier';
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = todayStart - 24 * 60 * 60 * 1000;
  const ts = date.getTime();
  if (ts >= todayStart) return 'Today';
  if (ts >= yesterdayStart) return 'Yesterday';
  return 'Earlier';
}

export function WhatsAppNotificationsView({
  items,
  onMarkAllRead,
  onMarkRead,
  onClearSystemAlerts,
  onClearAll,
  onOpenChat,
  onRefresh,
}: WhatsAppNotificationsViewProps) {
  const { currentUser, canViewAllWhatsApp } = useAuth();
  const { leads, staff } = useCRM();
  const { showToast } = useToast();
  const [filter, setFilter] = useState<NotifFilter>('important');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const allowedItems = useMemo(
    () =>
      canViewAllWhatsApp
        ? items
        : items.filter((n) => n.staffId === currentUser?.id),
    [items, canViewAllWhatsApp, currentUser?.id]
  );

  const counts = useMemo(() => {
    let important = 0;
    let unread = 0;
    let automation = 0;
    let connection = 0;
    for (const n of allowedItems) {
      if (n.type === 'message' || n.type === 'automation') important++;
      if (!n.read) unread++;
      if (n.type === 'automation') automation++;
      if (n.type === 'connection') connection++;
    }
    return {
      important,
      unread,
      automation,
      connection,
      all: allowedItems.length,
    };
  }, [allowedItems]);

  const filtered = useMemo(
    () =>
      allowedItems.filter((n) => {
        if (filter === 'important') return n.type === 'message' || n.type === 'automation';
        if (filter === 'unread') return !n.read;
        if (filter === 'automation' || filter === 'connection') return n.type === filter;
        return true;
      }),
    [allowedItems, filter]
  );

  const grouped = useMemo(() => {
    const order: Array<'Today' | 'Yesterday' | 'Earlier'> = ['Today', 'Yesterday', 'Earlier'];
    const map: Record<'Today' | 'Yesterday' | 'Earlier', WhatsAppNotificationItem[]> = {
      Today: [],
      Yesterday: [],
      Earlier: [],
    };
    for (const item of filtered) {
      map[getDateBucket(item.timestamp)].push(item);
    }
    return order
      .map((label) => ({ label, entries: map[label] }))
      .filter((group) => group.entries.length > 0);
  }, [filtered]);

  const findLeadByPhone = (phone?: string) => {
    if (!phone) return undefined;
    const digits = phone.replace(/\D/g, '').slice(-10);
    if (digits.length < 7) return undefined;
    return leads.find((l) => l.phone.replace(/\D/g, '').slice(-10) === digits);
  };

  const handleCopyPhone = (e: React.MouseEvent, id: string, phone: string) => {
    e.stopPropagation();
    void navigator.clipboard?.writeText(phone);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
    showToast('Phone Copied', 'success', phone);
  };

  const tabs: Array<{ id: NotifFilter; label: string; count: number }> = [
    { id: 'important', label: 'Messages & Triggers', count: counts.important },
    { id: 'unread', label: 'Unread', count: counts.unread },
    { id: 'automation', label: 'Triggers', count: counts.automation },
    { id: 'connection', label: 'Connections', count: counts.connection },
    { id: 'all', label: 'All', count: counts.all },
  ];

  return (
    <div className="space-y-4 max-w-4xl">
      {/* Compact Header & Action Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-royal-50 dark:bg-royal-900/40 text-royal-600 flex items-center justify-center shrink-0">
            <Bell className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight leading-tight">
                WA Notifications
              </h1>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                  counts.unread > 0
                    ? 'bg-emerald-500 text-white'
                    : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {counts.unread} unread
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Incoming messages, trigger replies &amp; session alerts in one clean feed
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-royal-500 transition"
            >
              <RefreshCw className="h-3.5 w-3.5 text-royal-600" />
              Refresh
            </button>
          )}
          <button
            type="button"
            disabled={counts.unread === 0}
            onClick={onMarkAllRead}
            className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-emerald-500 disabled:opacity-45 transition"
          >
            <CheckCheck className="h-3.5 w-3.5 text-emerald-600" />
            Mark all read
          </button>
          {onClearSystemAlerts && counts.connection > 0 && (
            <button
              type="button"
              onClick={onClearSystemAlerts}
              className="h-9 px-3 rounded-xl border border-amber-300/80 dark:border-amber-800 text-amber-700 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-amber-100/70 transition"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear system ({counts.connection})
            </button>
          )}
          <button
            type="button"
            disabled={allowedItems.length === 0}
            onClick={onClearAll}
            className="h-9 px-3 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-45 transition"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear all
          </button>
        </div>
      </div>

      {/* Single-Bar Segmented Filter Strip with Live Counts */}
      <div className="inline-flex flex-wrap rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-1 gap-1 shadow-sm max-w-full">
        {tabs.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition ${
                active
                  ? 'bg-royal-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums leading-none ${
                  active
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Grouped Single-Surface Notification Feed */}
      {grouped.length === 0 ? (
        <div className="card-luxury p-12 text-center space-y-3">
          <div className="h-12 w-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
            <Bell className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
              {filter === 'unread'
                ? 'All caught up — no unread notifications'
                : filter === 'important'
                  ? 'No message or trigger alerts yet'
                  : filter === 'automation'
                    ? 'No trigger auto-replies logged yet'
                    : filter === 'connection'
                      ? 'No connection alerts'
                      : 'No WhatsApp notifications yet'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              {filter === 'important' && counts.connection > 0
                ? `${counts.connection} system connection alert${counts.connection === 1 ? ' is' : 's are'} tucked in Connections.`
                : 'New incoming messages, keyword trigger replies, and session events appear here automatically.'}
            </p>
          </div>
          {filter === 'important' && counts.connection > 0 && (
            <button
              type="button"
              onClick={() => setFilter('connection')}
              className="px-3.5 py-2 rounded-xl border border-royal-300 dark:border-royal-700 bg-royal-50 dark:bg-royal-900/30 text-royal-700 dark:text-royal-300 text-xs font-bold inline-flex items-center gap-1.5"
            >
              View Connections ({counts.connection})
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map((group) => (
            <section key={group.label} className="space-y-1.5">
              <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 px-1">
                {group.label}
              </h2>

              <div className="card-luxury overflow-hidden divide-y divide-slate-100 dark:divide-slate-800/80">
                {group.entries.map((item) => {
                  const readablePhone = item.senderPhone
                    ? formatReadablePhone(item.senderPhone)
                    : item.chatId && !item.chatId.endsWith('@g.us')
                      ? formatReadablePhone(item.chatId)
                      : '';
                  const matchedLead = findLeadByPhone(readablePhone);
                  const receivingStaff =
                    item.receivingStaffName ||
                    staff.find((s) => s.id === item.staffId)?.name ||
                    item.staffId;
                  const messageText = item.messagePreview || item.body;
                  const isTrigger = item.type === 'automation';
                  const isConnection = item.type === 'connection';
                  const hasChat = Boolean(item.chatId);

                  const accentBorder = !item.read
                    ? isTrigger
                      ? 'border-l-[3px] border-l-royal-600'
                      : isConnection
                        ? 'border-l-[3px] border-l-amber-500'
                        : 'border-l-[3px] border-l-emerald-500'
                    : 'border-l-[3px] border-l-transparent';

                  const quoteBorder = isTrigger
                    ? 'border-l-royal-500/70'
                    : isConnection
                      ? 'border-l-amber-500/70'
                      : 'border-l-emerald-500/70';

                  return (
                    <article
                      key={item.id}
                      className={`p-4 flex items-start gap-3.5 transition ${accentBorder} ${
                        !item.read
                          ? 'bg-royal-50/35 dark:bg-royal-900/15'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/35'
                      }`}
                    >
                      {/* Semantic Icon */}
                      <div
                        className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                          isTrigger
                            ? 'bg-royal-50 text-royal-600 dark:bg-royal-900/40 dark:text-royal-300'
                            : isConnection
                              ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-300'
                              : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300'
                        }`}
                      >
                        {isTrigger ? (
                          <Bot className="h-4 w-4" />
                        ) : isConnection ? (
                          <QrCode className="h-4 w-4" />
                        ) : (
                          <MessageCircle className="h-4 w-4" />
                        )}
                      </div>

                      {/* Content */}
                      <div className="min-w-0 flex-1 space-y-1.5">
                        {/* Top line: Title + Badges + Timestamp */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <p className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                              {item.senderName || item.title}
                            </p>
                            <span
                              className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide ${
                                isTrigger
                                  ? 'bg-royal-50 dark:bg-royal-900/40 text-royal-700 dark:text-royal-300'
                                  : isConnection
                                    ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                                    : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {isTrigger
                                ? item.ruleName
                                  ? `Trigger · ${item.ruleName}`
                                  : 'Trigger'
                                : isConnection
                                  ? 'System'
                                  : 'Message'}
                            </span>
                            {matchedLead && (
                              <span className="px-1.5 py-0.5 rounded-md bg-gold-50 text-gold-700 border border-gold-200/80 text-[10px] font-bold">
                                Lead: {matchedLead.stage}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-medium text-slate-400 shrink-0 tabular-nums">
                            {new Date(item.timestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>

                        {/* Metadata line: Phone + Receiving Account */}
                        {(readablePhone || canViewAllWhatsApp) && (
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            {readablePhone && (
                              <button
                                type="button"
                                onClick={(e) => handleCopyPhone(e, item.id, readablePhone)}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 -ml-1.5 rounded-md font-semibold tabular-nums hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition"
                                title="Click to copy number"
                              >
                                <Phone className="h-3 w-3 text-emerald-600" />
                                {readablePhone}
                                {copiedId === item.id ? (
                                  <Check className="h-3 w-3 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3 w-3 opacity-55" />
                                )}
                              </button>
                            )}
                            {readablePhone && canViewAllWhatsApp && (
                              <span className="text-slate-300 dark:text-slate-700">•</span>
                            )}
                            {canViewAllWhatsApp && (
                              <span className="inline-flex items-center gap-1 font-medium">
                                <User className="h-3 w-3 text-royal-600" />
                                Inbox: <strong className="text-slate-700 dark:text-slate-200">{receivingStaff}</strong>
                              </span>
                            )}
                          </div>
                        )}

                        {/* Quoted Excerpt */}
                        <p
                          className={`pl-2.5 border-l-2 ${quoteBorder} text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap break-words line-clamp-3`}
                        >
                          {messageText}
                        </p>

                        {/* Inline Actions Row */}
                        {(hasChat || !item.read) && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {hasChat && (
                              <button
                                type="button"
                                onClick={() => {
                                  onMarkRead(item.id);
                                  onOpenChat(item.chatId, item.staffId);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-royal-600 hover:bg-royal-700 text-white text-[11px] font-bold inline-flex items-center gap-1 transition"
                              >
                                Open Chat
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            )}
                            {!item.read && (
                              <button
                                type="button"
                                onClick={() => onMarkRead(item.id)}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:border-emerald-500 hover:text-emerald-600 inline-flex items-center gap-1 transition"
                              >
                                <Check className="h-3 w-3" />
                                Mark read
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
