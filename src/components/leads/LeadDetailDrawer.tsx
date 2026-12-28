import React, { useMemo, useState } from 'react';
import {
  X,
  Phone,
  MessageCircle,
  MessageSquareText,
  Building2,
  Clock,
  Send,
  UserPlus,
  Check,
  Copy,
  Trash2,
} from 'lucide-react';
import { type Lead, LEAD_STAGES, type LeadStage } from '../../types/crm';
import { useCRM } from '../../context/CRMContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  buildWhatsAppUrl,
  computeSmartMatch,
  formatINR,
  formatPropertyWhatsAppCard,
} from '../../utils/formatters';
import { fillWhatsAppTemplate } from '../../services/whatsappTemplates';

interface LeadDetailDrawerProps {
  lead: Lead | null;
  onClose: () => void;
}

export function LeadDetailDrawer({ lead, onClose }: LeadDetailDrawerProps) {
  const {
    properties,
    staff,
    templates,
    moveLeadStage,
    addLeadActivity,
    claimUnassignedLead,
    updateLead,
    deleteLead,
    sendWhatsAppAndLog,
  } = useCRM();
  const { currentUser, canViewAllLeads, canDeleteProperties } = useAuth();
  const { showToast, celebrateDone } = useToast();

  const [tab, setTab] = useState<'overview' | 'matches' | 'timeline'>('matches');
  const [noteText, setNoteText] = useState('');
  const [noteType, setNoteType] = useState<'call' | 'note' | 'whatsapp'>('note');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const matches = useMemo(() => {
    if (!lead) return [];
    return computeSmartMatch(lead, properties);
  }, [lead, properties]);

  if (!lead) return null;

  const assignedStaff = staff.find((s) => s.id === lead.assignedStaffId);

  const handleAddActivity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    addLeadActivity(lead.id, {
      type: noteType,
      summary: noteText.trim(),
      authorName: currentUser?.name ?? 'Agent',
    });
    setNoteText('');
    showToast('Activity Logged', 'success');
  };

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-950/45 backdrop-blur-sm">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col animate-slide-in-right">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white truncate">
                {lead.fullName}
              </h2>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  lead.priority === 'Hot'
                    ? 'bg-gold-100 text-gold-700 border border-gold-300'
                    : lead.priority === 'Warm'
                      ? 'bg-royal-50 text-royal-700'
                      : 'bg-slate-100 text-slate-600'
                }`}
              >
                {lead.priority} Lead
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              {lead.phone} • {lead.lookingFor} ({lead.bhkRequirement}) • Budget{' '}
              {formatINR(lead.budgetMin)} – {formatINR(lead.budgetMax)}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {canDeleteProperties && (
              <button
                type="button"
                onClick={() => {
                  deleteLead(lead.id);
                  onClose();
                  celebrateDone('Lead Deleted', lead.fullName);
                }}
                className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                title="Delete Lead (Admin)"
                aria-label="Delete lead"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"
              aria-label="Close drawer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Quick Action Bar */}
        <div className="px-5 py-3 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
          <a
            href={`tel:${lead.phone}`}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-royal-500 transition"
          >
            <Phone className="h-3.5 w-3.5 text-royal-600" />
            Call Client
          </a>
          <a
            href={buildWhatsAppUrl(
              lead.phone,
              `Hello ${lead.fullName}, this is ${currentUser?.name ?? 'Kivex Realty'}. Reaching out regarding your ${lead.bhkRequirement} requirement.`
            )}
            target="_blank"
            rel="noreferrer"
            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            WhatsApp Chat
          </a>

          {lead.assignedStaffId === null && currentUser && (
            <button
              onClick={() => claimUnassignedLead(lead.id, currentUser.id, currentUser.name)}
              className="px-3 py-1.5 rounded-xl bg-gold-500 hover:bg-gold-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Claim Lead
            </button>
          )}

          <select
            value={lead.stage}
            onChange={(e) =>
              moveLeadStage(lead.id, e.target.value as LeadStage, currentUser?.name ?? 'Agent')
            }
            className="ml-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold outline-none"
          >
            {LEAD_STAGES.map((st) => (
              <option key={st} value={st}>
                Stage: {st}
              </option>
            ))}
          </select>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 border-b border-slate-200 dark:border-slate-800 flex gap-5">
          {[
            { id: 'matches' as const, label: `Matched Properties (${matches.length})` },
            { id: 'timeline' as const, label: `Activity Timeline (${lead.activities.length})` },
            { id: 'overview' as const, label: 'Smart WhatsApp Templates' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`pb-3 text-xs sm:text-sm font-semibold border-b-2 transition ${
                tab === t.id
                  ? 'border-royal-600 text-royal-600 dark:text-royal-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {tab === 'matches' && (
            <div className="space-y-3">
              {matches.map(({ property, score, reasons }) => (
                <div
                  key={property.id}
                  className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col sm:flex-row gap-4"
                >
                  <img
                    src={property.photoUrls[0]}
                    alt={property.title}
                    className="h-24 w-full sm:w-32 rounded-xl object-cover shrink-0 bg-slate-200"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                          {property.title}
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {property.projectName} • {property.locality}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-royal-600 text-white shrink-0 tabular-nums">
                        {score}% Match
                      </span>
                    </div>

                    <p className="text-sm font-extrabold text-royal-600 dark:text-royal-400 mt-1.5 tabular-nums">
                      {formatINR(property.price)} • {property.superBuiltUpArea.toLocaleString('en-IN')} sq.ft
                    </p>

                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {reasons.map((r) => (
                        <span
                          key={r}
                          className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                        >
                          ✓ {r}
                        </span>
                      ))}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <a
                        href={buildWhatsAppUrl(lead.phone, formatPropertyWhatsAppCard(property))}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Share Property Card on WhatsApp
                      </a>
                    </div>
                  </div>
                </div>
              ))}
              {matches.length === 0 && (
                <div className="text-center py-10 text-slate-400">
                  <Building2 className="h-8 w-8 mx-auto mb-2 opacity-60" />
                  <p className="text-sm">No exact ±15% inventory matches found right now.</p>
                </div>
              )}
            </div>
          )}

          {tab === 'timeline' && (
            <div className="space-y-4">
              <form onSubmit={handleAddActivity} className="space-y-2.5">
                <div className="flex gap-2">
                  {(['note', 'call', 'whatsapp'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setNoteType(t)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize border ${
                        noteType === t
                          ? 'bg-royal-600 text-white border-royal-600'
                          : 'border-slate-200 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Log call outcome, client feedback, or follow-up note..."
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm outline-none focus:border-royal-600"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Log
                  </button>
                </div>
              </form>

              <div className="space-y-3 pt-2">
                {lead.activities.map((act) => (
                  <div
                    key={act.id}
                    className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className="font-semibold uppercase tracking-wider text-royal-600 dark:text-royal-400">
                        {act.type.replace('_', ' ')} • {act.authorName}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="h-3 w-3" />
                        {new Date(act.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-sm text-slate-800 dark:text-slate-200 mt-1">{act.summary}</p>
                  </div>
                ))}
                {lead.activities.length === 0 && (
                  <p className="text-sm text-slate-400 text-center py-6">No activity logged yet.</p>
                )}
              </div>
            </div>
          )}

          {tab === 'overview' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                  <p className="text-xs text-slate-400">Preferred Locations</p>
                  <p className="font-semibold mt-0.5">
                    {lead.preferredLocations.join(', ') || 'Any'}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                  <p className="text-xs text-slate-400">Assigned Advisor</p>
                  {canViewAllLeads ? (
                    <select
                      value={lead.assignedStaffId ?? ''}
                      onChange={(e) =>
                        updateLead(lead.id, { assignedStaffId: e.target.value || null })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-semibold"
                    >
                      <option value="">Unassigned Pool</option>
                      {staff.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="font-semibold mt-0.5">
                      {assignedStaff ? assignedStaff.name : 'Unassigned Pool'}
                    </p>
                  )}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                <p className="text-xs text-slate-400">Client Notes</p>
                <p className="text-sm mt-1">{lead.notes || 'No notes recorded.'}</p>
              </div>

              {/* Smart WhatsApp Templates */}
              <div className="p-4 rounded-2xl border border-royal-200 dark:border-royal-800 bg-royal-50/50 dark:bg-royal-950/30 space-y-3">
                <div>
                  <h4 className="font-display font-bold text-sm flex items-center gap-1.5">
                    <MessageSquareText className="h-4 w-4 text-royal-600" />
                    Smart WhatsApp Templates
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Auto-filled with {lead.fullName}&apos;s details &amp; top matched property.
                  </p>
                </div>

                <div className="space-y-2.5">
                  {templates.map((tpl) => {
                    const filled = fillWhatsAppTemplate(tpl.body, {
                      lead,
                      property: matches[0]?.property ?? properties[0],
                      visitDate: lead.nextFollowUpDate,
                      agentName: currentUser?.name,
                      agentWhatsApp: currentUser?.phone,
                    });
                    return (
                      <div
                        key={tpl.id}
                        className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-royal-600 dark:text-royal-400">
                            {tpl.name}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => copyText(tpl.id, filled)}
                              className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 inline-flex items-center gap-1"
                            >
                              {copiedKey === tpl.id ? (
                                <Check className="h-3 w-3 text-emerald-500" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              {copiedKey === tpl.id ? 'Copied' : 'Copy'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                sendWhatsAppAndLog({
                                  leadId: lead.id,
                                  phone: lead.phone,
                                  message: filled,
                                  agentName: currentUser?.name ?? 'Advisor',
                                  agentWhatsApp: currentUser?.phone ?? '+91',
                                  templateName: tpl.name,
                                })
                              }
                              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1"
                            >
                              <MessageCircle className="h-3 w-3" />
                              Send via WhatsApp
                            </button>
                          </div>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line">
                          {filled}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
