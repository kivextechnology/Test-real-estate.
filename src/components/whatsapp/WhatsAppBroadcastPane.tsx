import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AlignLeft,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Megaphone,
  MessageSquare,
  Pause,
  Play,
  ShieldAlert,
  Square,
  Trash2,
  Upload,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  BroadcastCampaign,
  BroadcastRecipientStatus,
  WhatsAppConversation,
  WhatsAppSessionInfo,
} from '../../types/crm';
import { useAuth } from '../../context/AuthContext';
import { useCRM } from '../../context/CRMContext';
import { useToast } from '../../context/ToastContext';
import {
  type ParsedBroadcastRecipient,
  controlWaBroadcast,
  formatReadablePhone,
  parseBroadcastNumbers,
  startWaBroadcast,
} from '../../services/whatsappBridge';
import {
  type ParsedCsvResult,
  SAMPLE_BROADCAST_CSV,
  parseBroadcastCsv,
} from '../../utils/broadcastCsv';
import { formatINR } from '../../utils/formatters';

interface WhatsAppBroadcastPaneProps {
  activeStaffId: string;
  activeStaffName: string;
  activeSession?: WhatsAppSessionInfo;
  conversations: WhatsAppConversation[];
  campaigns: BroadcastCampaign[];
  onCampaignUpdate: (campaign: BroadcastCampaign) => void;
  onOpenConnectTab: () => void;
}

type RecipientSource = 'leads' | 'paste' | 'csv' | 'chats';

function statusBadgeClasses(status: BroadcastRecipientStatus): string {
  switch (status) {
    case 'sent':
      return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300';
    case 'checking':
    case 'sending':
      return 'bg-royal-50 text-royal-700 dark:bg-royal-900/30 dark:text-royal-300';
    case 'skipped':
      return 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300';
    case 'failed':
      return 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300';
    default:
      return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400';
  }
}

export function WhatsAppBroadcastPane({
  activeStaffId,
  activeStaffName,
  activeSession,
  conversations,
  campaigns,
  onCampaignUpdate,
  onOpenConnectTab,
}: WhatsAppBroadcastPaneProps) {
  const { currentUser, canViewAllWhatsApp, canViewAllLeads } = useAuth();
  const { leads, templates } = useCRM();
  const { showToast, celebrateDone } = useToast();

  const isConnected = activeSession?.status === 'ready';

  const [source, setSource] = useState<RecipientSource>('leads');
  const [stageFilter, setStageFilter] = useState<string>('All');
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [selectedChatIds, setSelectedChatIds] = useState<string[]>([]);
  const [pastedText, setPastedText] = useState('');
  const [csvFileName, setCsvFileName] = useState('');
  const [csvParsed, setCsvParsed] = useState<ParsedCsvResult | null>(null);
  const [csvExcludedKeys, setCsvExcludedKeys] = useState<string[]>([]);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [csvDragging, setCsvDragging] = useState(false);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const [campaignName, setCampaignName] = useState('');
  const [messageTemplate, setMessageTemplate] = useState(
    'Hi {Name}, sharing our latest curated properties with photos & floor plans: {Showcase_Link}\n\nReply with your preferred area or BHK for availability.'
  );
  const [minDelaySec, setMinDelaySec] = useState(8);
  const [maxDelaySec, setMaxDelaySec] = useState(15);
  const [optInConfirmed, setOptInConfirmed] = useState(false);
  const [starting, setStarting] = useState(false);
  const [activeCampaignId, setActiveCampaignId] = useState<string | null>(null);

  const showcaseUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?page=catalog`
      : '';

  const scopedLeads = useMemo(
    () =>
      leads.filter((l) => {
        if (!canViewAllLeads && l.assignedStaffId !== currentUser?.id && l.assignedStaffId !== null) {
          return false;
        }
        if (stageFilter !== 'All' && l.stage !== stageFilter) return false;
        return Boolean(l.phone?.trim());
      }),
    [leads, canViewAllLeads, currentUser?.id, stageFilter]
  );

  const directChats = useMemo(
    () => conversations.filter((c) => !c.isGroup && c.id && !c.id.endsWith('@g.us')),
    [conversations]
  );

  const parsedPasted = useMemo(() => parseBroadcastNumbers(pastedText), [pastedText]);

  const resolvedRecipients: ParsedBroadcastRecipient[] = useMemo(() => {
    const out: ParsedBroadcastRecipient[] = [];
    const seen = new Set<string>();
    const add = (name: string, phone: string) => {
      const digits = phone.replace(/\D/g, '');
      const key = digits.length >= 10 ? digits.slice(-10) : digits;
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push({ name: name || formatReadablePhone(phone), phone: formatReadablePhone(phone) });
    };

    if (source === 'leads') {
      for (const l of scopedLeads) {
        if (selectedLeadIds.includes(l.id)) add(l.fullName, l.phone);
      }
    } else if (source === 'paste') {
      for (const p of parsedPasted) add(p.name, p.phone);
    } else if (source === 'csv') {
      for (const r of csvParsed?.recipients ?? []) {
        const digits = r.phone.replace(/\D/g, '');
        const key = digits.length >= 10 ? digits.slice(-10) : digits;
        if (!csvExcludedKeys.includes(key)) add(r.name, r.phone);
      }
    } else {
      for (const c of directChats) {
        if (selectedChatIds.includes(c.id)) add(c.name, c.phone || c.id);
      }
    }
    return out;
  }, [source, scopedLeads, selectedLeadIds, parsedPasted, csvParsed, csvExcludedKeys, directChats, selectedChatIds]);

  const previewRecipient = resolvedRecipients[0] ?? {
    name: 'Rajeshbhai Patel',
    phone: '+91 98250 31450',
  };
  const previewName = previewRecipient.name;
  const previewPhone = previewRecipient.phone;

  const previewMessage = useMemo(
    () =>
      messageTemplate
        .replaceAll('{Name}', previewName)
        .replaceAll('{Client_Name}', previewName)
        .replaceAll('{Phone}', previewPhone)
        .replaceAll('{Showcase_Link}', showcaseUrl),
    [messageTemplate, previewName, previewPhone, showcaseUrl]
  );

  const focusedCampaign =
    campaigns.find((c) => c.id === activeCampaignId) ?? campaigns[0] ?? null;

  const isOverRecommended = resolvedRecipients.length > 25;

  const handleToggleAllLeads = () => {
    if (selectedLeadIds.length === scopedLeads.length && scopedLeads.length > 0) {
      setSelectedLeadIds([]);
    } else {
      setSelectedLeadIds(scopedLeads.map((l) => l.id));
    }
  };

  const handleToggleAllChats = () => {
    if (selectedChatIds.length === directChats.length && directChats.length > 0) {
      setSelectedChatIds([]);
    } else {
      setSelectedChatIds(directChats.map((c) => c.id));
    }
  };

  const handleCsvFile = async (file: File | undefined) => {
    if (!file) return;
    const isCsvLike =
      /\.(csv|txt)$/i.test(file.name) ||
      file.type === 'text/csv' ||
      file.type === 'text/plain' ||
      file.type === 'application/vnd.ms-excel';
    if (!isCsvLike) {
      setCsvError('Upload a valid .csv file with name and phone columns.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setCsvError('CSV file must be 5 MB or smaller.');
      return;
    }
    try {
      const content = await file.text();
      const parsed = parseBroadcastCsv(content);
      setCsvFileName(file.name);
      setCsvParsed(parsed);
      setCsvExcludedKeys([]);
      if (parsed.recipients.length === 0) {
        setCsvError('No valid 10–15 digit phone numbers found in this CSV.');
      } else {
        setCsvError(null);
        showToast(
          'CSV Imported',
          'success',
          `${parsed.recipients.length} valid contact(s) ready from ${file.name}.`
        );
      }
    } catch {
      setCsvError('Could not read this CSV file.');
    }
  };

  const handleClearCsv = () => {
    setCsvFileName('');
    setCsvParsed(null);
    setCsvExcludedKeys([]);
    setCsvError(null);
    if (csvInputRef.current) csvInputRef.current.value = '';
  };

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_BROADCAST_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'broadcast-sample.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleToggleAllCsv = () => {
    const list = csvParsed?.recipients ?? [];
    if (list.length === 0) return;
    if (csvExcludedKeys.length === 0) {
      setCsvExcludedKeys(
        list.map((r) => {
          const digits = r.phone.replace(/\D/g, '');
          return digits.length >= 10 ? digits.slice(-10) : digits;
        })
      );
    } else {
      setCsvExcludedKeys([]);
    }
  };

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser?.id) return;
    if (!isConnected) {
      showToast('WhatsApp Disconnected', 'warning', 'Connect WhatsApp via QR first.');
      onOpenConnectTab();
      return;
    }
    if (resolvedRecipients.length === 0) {
      showToast('No Recipients', 'error', 'Select, paste, or upload a CSV with at least one valid phone number.');
      return;
    }
    if (!optInConfirmed) {
      showToast('Confirm Opt-In', 'warning', 'Tick the opt-in confirmation checkbox before sending.');
      return;
    }
    setStarting(true);
    try {
      const created = await startWaBroadcast({
        staffId: activeStaffId,
        staffName: activeStaffName,
        viewerStaffId: currentUser.id,
        canViewAllWhatsApp,
        name: campaignName.trim() || `Broadcast (${resolvedRecipients.length})`,
        messageTemplate: messageTemplate.trim(),
        recipients: resolvedRecipients,
        minDelaySec,
        maxDelaySec,
        showcaseUrl,
      });
      onCampaignUpdate(created);
      setActiveCampaignId(created.id);
      setCampaignName('');
      celebrateDone('Broadcast Started!', `Queued ${created.total} contact(s) safely.`);
    } catch (err) {
      showToast(
        'Broadcast Failed',
        'error',
        err instanceof Error ? err.message : 'Unable to start campaign'
      );
    } finally {
      setStarting(false);
    }
  };

  const handleControl = async (campaignId: string, action: 'pause' | 'resume' | 'cancel') => {
    if (!currentUser?.id) return;
    try {
      const updated = await controlWaBroadcast(
        campaignId,
        action,
        currentUser.id,
        canViewAllWhatsApp,
        showcaseUrl
      );
      onCampaignUpdate(updated);
      showToast(`Broadcast ${action}d`, 'info');
    } catch (err) {
      showToast('Action Failed', 'error', err instanceof Error ? err.message : 'Try again');
    }
  };

  const stages = ['All', 'New Inquiry', 'Contacted / Qualified', 'Site Visit Scheduled', 'Site Visit Done', 'Negotiation / Token'];
  const personalTemplates = templates.filter((t) => !t.ownerStaffId || t.ownerStaffId === activeStaffId);

  return (
    <div className="space-y-4">
      {/* Safety Warning Banner */}
      <div className="rounded-2xl border border-amber-300/70 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/25 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex items-start gap-2.5 text-amber-900 dark:text-amber-200">
          <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>Safe Queue (`wwebjs` Pattern):</strong> Pre-checks every number with{' '}
            <code className="text-[11px]">isRegisteredUser</code> +{' '}
            <code className="text-[11px]">getNumberId</code>, adds random typing delay, and paces sends sequentially. Send only to opted-in contacts.
          </p>
        </div>
        {!isConnected && (
          <button
            type="button"
            onClick={onOpenConnectTab}
            className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold text-[11px] hover:bg-amber-700 transition"
          >
            Connect QR
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Column: Audience + Composer */}
        <form onSubmit={(e) => void handleStart(e)} className="xl:col-span-7 space-y-4">
          {/* Step 1: Audience Card */}
          <div className="card-luxury p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-xl bg-royal-50 dark:bg-royal-900/30 text-royal-600 flex items-center justify-center">
                  <Users className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-sm sm:text-base">
                    1. Select Recipients
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Sending from <strong>{activeStaffName}</strong>
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-royal-50 dark:bg-royal-900/30 text-royal-700 dark:text-royal-300 text-xs font-bold tabular-nums">
                {resolvedRecipients.length} selected
              </span>
            </div>

            {/* Source Tabs */}
            <div className="flex overflow-x-auto no-scrollbar rounded-xl bg-slate-100 dark:bg-slate-800 p-1 w-full sm:w-auto sm:inline-flex gap-1">
              {(
                [
                  ['leads', 'CRM Leads', Users],
                  ['csv', 'CSV Upload', FileSpreadsheet],
                  ['paste', 'Paste Numbers', AlignLeft],
                  ['chats', 'Inbox Chats', MessageSquare],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSource(id)}
                  className={`flex-1 sm:flex-none shrink-0 whitespace-nowrap min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition ${
                    source === id
                      ? 'bg-white dark:bg-slate-900 text-royal-600 dark:text-royal-300 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>

            {source === 'leads' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {stages.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStageFilter(st)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap transition ${
                          stageFilter === st
                            ? 'bg-royal-600 border-royal-600 text-white'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleAllLeads}
                    className="text-xs font-bold text-royal-600 hover:underline shrink-0"
                  >
                    {selectedLeadIds.length === scopedLeads.length && scopedLeads.length > 0
                      ? 'Clear All'
                      : `Select All (${scopedLeads.length})`}
                  </button>
                </div>

                <div className="max-h-52 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80">
                  {scopedLeads.length === 0 ? (
                    <p className="p-5 text-center text-xs text-slate-400">
                      No leads match this stage filter.
                    </p>
                  ) : (
                    scopedLeads.map((lead) => {
                      const checked = selectedLeadIds.includes(lead.id);
                      return (
                        <label
                          key={lead.id}
                          className="flex items-center gap-3 px-3 py-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedLeadIds((prev) =>
                                prev.includes(lead.id)
                                  ? prev.filter((id) => id !== lead.id)
                                  : [...prev, lead.id]
                              )
                            }
                            className="h-4 w-4 accent-royal-600 rounded shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-slate-900 dark:text-white truncate">
                              {lead.fullName}
                            </p>
                            <p className="text-[11px] text-slate-500 tabular-nums truncate">
                              {formatReadablePhone(lead.phone)} · {lead.bhkRequirement} ·{' '}
                              {formatINR(lead.budgetMax)}
                            </p>
                          </div>
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-500 shrink-0">
                            {lead.stage}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {source === 'csv' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500">
                    Upload a <code className="text-[11px]">.csv</code> with{' '}
                    <strong>name, phone</strong> columns (auto-detected)
                  </span>
                  <button
                    type="button"
                    onClick={handleDownloadSampleCsv}
                    className="inline-flex items-center gap-1 font-bold text-royal-600 dark:text-royal-400 hover:underline shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Sample CSV
                  </button>
                </div>

                <input
                  ref={csvInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => {
                    void handleCsvFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />

                <button
                  type="button"
                  onClick={() => csvInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setCsvDragging(true);
                  }}
                  onDragLeave={() => setCsvDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setCsvDragging(false);
                    void handleCsvFile(e.dataTransfer.files?.[0]);
                  }}
                  className={`w-full rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${
                    csvDragging
                      ? 'border-royal-500 bg-royal-50/70 dark:bg-royal-900/20'
                      : 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 hover:border-royal-400'
                  }`}
                >
                  <Upload className="h-6 w-6 mx-auto mb-2 text-royal-600 dark:text-royal-400" />
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    {csvFileName ? `Replace CSV (${csvFileName})` : 'Click to upload CSV or drag & drop'}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Supports UTF-8, quoted names, phone-only rows, and duplicate removal (max 5 MB)
                  </p>
                </button>

                {csvError && (
                  <p className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                    {csvError}
                  </p>
                )}

                {csvParsed && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 px-3 py-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                        <span className="font-bold text-emerald-700 dark:text-emerald-300">
                          {csvParsed.recipients.length} valid
                        </span>
                        {csvParsed.duplicates > 0 && (
                          <span className="text-amber-700 dark:text-amber-300">
                            {csvParsed.duplicates} duplicate(s) removed
                          </span>
                        )}
                        {csvParsed.skippedInvalid > 0 && (
                          <span className="text-rose-600 dark:text-rose-400">
                            {csvParsed.skippedInvalid} invalid skipped
                          </span>
                        )}
                        <span className="text-slate-500">
                          Columns: {csvParsed.detectedColumns}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        {csvParsed.recipients.length > 0 && (
                          <button
                            type="button"
                            onClick={handleToggleAllCsv}
                            className="font-bold text-royal-600 dark:text-royal-400 hover:underline"
                          >
                            {csvExcludedKeys.length === 0 ? 'Uncheck All' : 'Select All'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleClearCsv}
                          className="inline-flex items-center gap-1 font-bold text-rose-600 dark:text-rose-400 hover:underline"
                        >
                          <Trash2 className="h-3 w-3" />
                          Clear
                        </button>
                      </div>
                    </div>

                    {csvParsed.recipients.length > 0 && (
                      <div className="max-h-52 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80">
                        {csvParsed.recipients.map((r) => {
                          const digits = r.phone.replace(/\D/g, '');
                          const key = digits.length >= 10 ? digits.slice(-10) : digits;
                          const checked = !csvExcludedKeys.includes(key);
                          return (
                            <label
                              key={key}
                              className="flex items-center gap-3 px-3 py-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setCsvExcludedKeys((prev) =>
                                    prev.includes(key)
                                      ? prev.filter((k) => k !== key)
                                      : [...prev, key]
                                  )
                                }
                                className="h-4 w-4 accent-royal-600 rounded shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="font-bold text-slate-900 dark:text-white truncate">
                                  {r.name}
                                </p>
                                <p className="text-[11px] text-slate-500 tabular-nums truncate">
                                  {r.phone}
                                </p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {source === 'paste' && (
              <div className="space-y-2">
                <textarea
                  rows={5}
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder={'One per line — "Name, Phone" or just Phone:\nRajeshbhai Patel, +91 98250 31450\n9879044556'}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-3 text-xs font-mono leading-relaxed outline-none focus:border-royal-600"
                />
                <p className="text-[11px] text-slate-500 tabular-nums">
                  Parsed <strong>{parsedPasted.length}</strong> unique valid phone number(s).
                </p>
              </div>
            )}

            {source === 'chats' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Direct non-group chats from connected inbox</span>
                  <button
                    type="button"
                    onClick={handleToggleAllChats}
                    className="font-bold text-royal-600 hover:underline"
                  >
                    {selectedChatIds.length === directChats.length && directChats.length > 0
                      ? 'Clear All'
                      : `Select All (${directChats.length})`}
                  </button>
                </div>
                <div className="max-h-52 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80">
                  {directChats.length === 0 ? (
                    <p className="p-5 text-center text-xs text-slate-400">
                      No direct inbox chats loaded yet. Sync Inbox first.
                    </p>
                  ) : (
                    directChats.map((chat) => {
                      const checked = selectedChatIds.includes(chat.id);
                      return (
                        <label
                          key={chat.id}
                          className="flex items-center gap-3 px-3 py-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedChatIds((prev) =>
                                prev.includes(chat.id)
                                  ? prev.filter((id) => id !== chat.id)
                                  : [...prev, chat.id]
                              )
                            }
                            className="h-4 w-4 accent-royal-600 rounded shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-bold truncate">{chat.name}</p>
                            <p className="text-[11px] text-slate-500 tabular-nums truncate">
                              {chat.phone}
                            </p>
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {isOverRecommended && (
              <div className="flex items-center gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  More than <strong>25</strong> contacts increases ban risk on unofficial WhatsApp Web. Consider splitting batches or using Meta Cloud API.
                </span>
              </div>
            )}
          </div>

          {/* Step 2: Composer & Queue Controls */}
          <div className="card-luxury p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center">
                  <FileText className="h-4 w-4" />
                </div>
                <h2 className="font-display font-bold text-sm sm:text-base">
                  2. Compose Message
                </h2>
              </div>

              <select
                aria-label="Insert template"
                value=""
                onChange={(e) => {
                  const found = personalTemplates.find((t) => t.id === e.target.value);
                  if (found) setMessageTemplate(found.body);
                }}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold"
              >
                <option value="">Insert Template...</option>
                {personalTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <input
              type="text"
              value={campaignName}
              onChange={(e) => setCampaignName(e.target.value)}
              placeholder="Campaign label (e.g. Weekend Ahmedabad 3BHK Launch)"
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm outline-none focus:border-royal-600"
            />

            <div className="flex flex-wrap gap-1.5">
              {['{Name}', '{Phone}', '{Showcase_Link}'].map((token) => (
                <button
                  key={token}
                  type="button"
                  onClick={() => setMessageTemplate((prev) => `${prev}${prev.endsWith(' ') || !prev ? '' : ' '}${token}`)}
                  className="px-2.5 py-1 rounded-lg bg-royal-50 dark:bg-royal-900/30 border border-royal-200/80 dark:border-royal-800 text-[11px] font-bold text-royal-700 dark:text-royal-300 hover:bg-royal-100/80 transition"
                >
                  + {token}
                </button>
              ))}
            </div>

            <textarea
              required
              rows={4}
              value={messageTemplate}
              onChange={(e) => setMessageTemplate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-sm leading-relaxed outline-none focus:border-royal-600"
            />

            {/* Live WhatsApp Bubble Preview */}
            <div className="rounded-xl bg-[#e5ddd5]/60 dark:bg-[#0d1117] border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Preview for {previewRecipient.name}
              </p>
              <div className="inline-block max-w-[92%] rounded-2xl rounded-tr-sm bg-emerald-600 text-white px-3.5 py-2 text-xs whitespace-pre-wrap break-words shadow-sm">
                {previewMessage}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label htmlFor="bc-min-delay" className="font-semibold text-slate-500">
                  Min Delay (seconds)
                </label>
                <input
                  id="bc-min-delay"
                  type="number"
                  min={4}
                  max={60}
                  value={minDelaySec}
                  onChange={(e) => setMinDelaySec(Number(e.target.value))}
                  className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="bc-max-delay" className="font-semibold text-slate-500">
                  Max Delay (seconds)
                </label>
                <input
                  id="bc-max-delay"
                  type="number"
                  min={minDelaySec}
                  max={90}
                  value={maxDelaySec}
                  onChange={(e) => setMaxDelaySec(Number(e.target.value))}
                  className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 tabular-nums"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={optInConfirmed}
                onChange={(e) => setOptInConfirmed(e.target.checked)}
                className="h-4 w-4 mt-0.5 accent-emerald-600 rounded shrink-0"
              />
              <span>
                I confirm these recipients opted in to receive updates from our agency (anti-ban safe practice).
              </span>
            </label>

            <button
              type="submit"
              disabled={starting || resolvedRecipients.length === 0 || !optInConfirmed}
              className="magnetic-btn w-full min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm"
            >
              {starting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Megaphone className="h-4 w-4" />
              )}
              {starting
                ? 'Starting Queue...'
                : `Start Safe Broadcast (${resolvedRecipients.length})`}
            </button>
          </div>
        </form>

        {/* Right Column: Live Progress + Campaign History */}
        <div className="xl:col-span-5 space-y-4">
          {focusedCampaign ? (
            <div className="card-luxury p-4 sm:p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    Live Queue Monitor
                  </p>
                  <h3 className="font-display font-bold text-base truncate">
                    {focusedCampaign.name}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {focusedCampaign.staffName} · {focusedCampaign.minDelaySec}–{focusedCampaign.maxDelaySec}s delay
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold capitalize shrink-0 ${
                    focusedCampaign.status === 'running'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : focusedCampaign.status === 'paused'
                        ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                        : focusedCampaign.status === 'completed'
                          ? 'bg-royal-50 text-royal-700 dark:bg-royal-900/30 dark:text-royal-300'
                          : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                  }`}
                >
                  {focusedCampaign.status}
                </span>
              </div>

              {/* Progress bar */}
              {(() => {
                const done =
                  focusedCampaign.sent + focusedCampaign.skipped + focusedCampaign.failed;
                const pct =
                  focusedCampaign.total > 0
                    ? Math.round((done / focusedCampaign.total) * 100)
                    : 0;
                return (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-semibold tabular-nums">
                      <span>
                        {done} / {focusedCampaign.total} processed
                      </span>
                      <span>{pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })()}

              {/* KPI Strip */}
              <div className="grid grid-cols-4 gap-2 text-center">
                {[
                  ['Sent', focusedCampaign.sent, 'text-emerald-600'],
                  ['Skipped', focusedCampaign.skipped, 'text-amber-600'],
                  ['Failed', focusedCampaign.failed, 'text-rose-600'],
                  [
                    'Left',
                    Math.max(
                      0,
                      focusedCampaign.total -
                        (focusedCampaign.sent +
                          focusedCampaign.skipped +
                          focusedCampaign.failed)
                    ),
                    'text-slate-600 dark:text-slate-300',
                  ],
                ].map(([label, val, cls]) => (
                  <div
                    key={label as string}
                    className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60"
                  >
                    <p className={`font-display text-lg font-extrabold tabular-nums ${cls}`}>
                      {val}
                    </p>
                    <p className="text-[10px] font-semibold text-slate-400">{label}</p>
                  </div>
                ))}
              </div>

              {/* Queue Controls */}
              {(focusedCampaign.status === 'running' ||
                focusedCampaign.status === 'paused') && (
                <div className="flex items-center gap-2">
                  {focusedCampaign.status === 'running' ? (
                    <button
                      type="button"
                      onClick={() => void handleControl(focusedCampaign.id, 'pause')}
                      className="flex-1 min-h-[40px] rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <Pause className="h-3.5 w-3.5" />
                      Pause
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleControl(focusedCampaign.id, 'resume')}
                      className="flex-1 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Resume
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleControl(focusedCampaign.id, 'cancel')}
                    className="flex-1 min-h-[40px] rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    <Square className="h-3.5 w-3.5" />
                    Cancel
                  </button>
                </div>
              )}

              {/* Recipient Log */}
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                {focusedCampaign.recipients.map((r) => (
                  <div key={r.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{r.name}</p>
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {r.phone}
                        {r.error ? ` · ${r.error}` : ''}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize inline-flex items-center gap-1 shrink-0 ${statusBadgeClasses(
                        r.status
                      )}`}
                    >
                      {r.status === 'sent' && <CheckCircle2 className="h-3 w-3" />}
                      {r.status === 'failed' && <XCircle className="h-3 w-3" />}
                      {(r.status === 'checking' || r.status === 'sending') && (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      )}
                      {r.status === 'pending' && <Clock className="h-3 w-3" />}
                      {r.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="card-luxury p-10 text-center text-slate-400 space-y-2">
              <Megaphone className="h-10 w-10 mx-auto opacity-50" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                No broadcast campaigns yet
              </p>
              <p className="text-xs">
                Select opted-in contacts, preview your message, and start a safe rate-limited queue.
              </p>
            </div>
          )}

          {/* Campaign History */}
          {campaigns.length > 1 && (
            <div className="card-luxury p-4 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Recent Campaigns
              </p>
              <div className="space-y-1.5">
                {campaigns.map((c) => {
                  const selected = c.id === focusedCampaign?.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setActiveCampaignId(c.id)}
                      className={`w-full px-3 py-2 rounded-xl border text-left text-xs flex items-center justify-between gap-2 transition ${
                        selected
                          ? 'bg-royal-50 dark:bg-royal-900/25 border-royal-500'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-bold truncate">{c.name}</p>
                        <p className="text-[10px] text-slate-400 tabular-nums">
                          {c.sent}/{c.total} sent · {new Date(c.createdAt).toLocaleDateString('en-IN')}
                        </p>
                      </div>
                      <span className="text-[10px] font-bold capitalize text-slate-500 shrink-0">
                        {c.status}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
