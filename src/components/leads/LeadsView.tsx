import React, { useMemo, useState } from 'react';
import {
  Plus,
  LayoutGrid,
  List,
  Phone,
  MessageCircle,
  Download,
  UserPlus,
  X,
  Lock,
  Trash2,
} from 'lucide-react';
import {
  LEAD_STAGES,
  type LeadPriority,
  type LeadSource,
  type LeadStage,
  type LookingForType,
} from '../../types/crm';
import { useCRM } from '../../context/CRMContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';
import {
  buildWhatsAppUrl,
  exportLeadsCSV,
  formatINR,
  getTodayISO,
} from '../../utils/formatters';
import { LeadDetailDrawer } from './LeadDetailDrawer';

interface LeadsViewProps {
  globalSearch: string;
}

export function LeadsView({ globalSearch }: LeadsViewProps) {
  const { leads, staff, addLead, updateLead, moveLeadStage, claimUnassignedLead, deleteLead } = useCRM();
  const { currentUser, isAdmin, canViewAllLeads, canBulkExport, canDeleteProperties } = useAuth();
  const { t } = useLanguage();
  const canDeleteLead = isAdmin || canDeleteProperties;
  const { showToast, celebrateDone } = useToast();

  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [priorityFilter, setPriorityFilter] = useState<'All' | LeadPriority>('All');
  const [pipelineOwner, setPipelineOwner] = useState<string>('all');
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [draggedLeadId, setDraggedLeadId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  // New Lead Form State
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [source, setSource] = useState<LeadSource>('Walk-in');
  const [lookingFor, setLookingFor] = useState<LookingForType>('Buy');
  const [budgetMin, setBudgetMin] = useState('10000000');
  const [budgetMax, setBudgetMax] = useState('15000000');
  const [locations, setLocations] = useState('Sindhu Bhavan Road, GIFT City');
  const [bhkRequirement, setBhkRequirement] = useState('3BHK');
  const [priority, setPriority] = useState<LeadPriority>('Hot');
  const [assignedTo, setAssignedTo] = useState<string>('');
  const [nextFollowUpDate, setNextFollowUpDate] = useState(getTodayISO());
  const [nextFollowUpTime, setNextFollowUpTime] = useState('11:00');
  const [notes, setNotes] = useState('');

  // RBAC Privacy Guard: Field agents see only assigned leads + Unassigned Pool
  const baseScopedLeads = useMemo(
    () =>
      canViewAllLeads
        ? leads
        : leads.filter((l) => l.assignedStaffId === currentUser?.id || l.assignedStaffId === null),
    [leads, canViewAllLeads, currentUser]
  );

  const scopedLeads = useMemo(() => {
    return baseScopedLeads.filter((l) => {
      if (canViewAllLeads) {
        if (pipelineOwner === 'unassigned' && l.assignedStaffId !== null) return false;
        if (pipelineOwner !== 'all' && pipelineOwner !== 'unassigned' && l.assignedStaffId !== pipelineOwner) {
          return false;
        }
      }
      if (priorityFilter !== 'All' && l.priority !== priorityFilter) return false;
      if (!globalSearch.trim()) return true;
      const q = globalSearch.toLowerCase();
      return (
        l.fullName.toLowerCase().includes(q) ||
        l.phone.toLowerCase().includes(q) ||
        l.preferredLocations.some((loc) => loc.toLowerCase().includes(q)) ||
        l.bhkRequirement.toLowerCase().includes(q)
      );
    });
  }, [baseScopedLeads, canViewAllLeads, pipelineOwner, priorityFilter, globalSearch]);

  const selectedLead = useMemo(
    () => leads.find((l) => l.id === selectedLeadId) ?? null,
    [leads, selectedLeadId]
  );

  const handleCreateLead = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || phone.replace(/\D/g, '').length < 10) {
      showToast('Validation Error', 'error', 'Enter a valid client name and 10+ digit phone.');
      return;
    }
    const min = Number(budgetMin) || 0;
    const max = Number(budgetMax) || min;
    addLead({
      fullName: fullName.trim(),
      phone: phone.trim(),
      source,
      lookingFor,
      budgetMin: min,
      budgetMax: Math.max(min, max),
      preferredLocations: locations
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      bhkRequirement: bhkRequirement.trim() || '3BHK',
      assignedStaffId: canViewAllLeads
        ? assignedTo || null
        : currentUser?.id ?? null,
      priority,
      stage: 'New Inquiry',
      nextFollowUpDate,
      nextFollowUpTime,
      notes: notes.trim(),
      createdBy: currentUser?.name,
    });
    setShowAddModal(false);
    celebrateDone('Lead Added!', `${fullName.trim()} saved to pipeline`);
    setFullName('');
    setPhone('');
    setNotes('');
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
            {t('leads.title')}
          </h1>
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            {scopedLeads.length} leads visible
            {!canViewAllLeads && (
              <span className="ml-2 inline-flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400">
                <Lock className="h-3 w-3" />
                Personal Pipeline (+ Unassigned Pool)
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Priority Pills */}
          <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1">
            {(['All', 'Hot', 'Warm', 'Cold'] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPriorityFilter(p)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                  priorityFilter === p
                    ? 'bg-royal-600 text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          {/* View Switcher */}
          <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1">
            <button
              onClick={() => setViewMode('kanban')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                viewMode === 'kanban'
                  ? 'bg-royal-600 text-white'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Kanban
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                viewMode === 'list'
                  ? 'bg-royal-600 text-white'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
          </div>

          {canBulkExport && (
            <button
              onClick={() => {
                exportLeadsCSV(scopedLeads);
                showToast('CSV Exported', 'success', `${scopedLeads.length} leads downloaded.`);
              }}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-royal-500 transition"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          )}

          <button
            onClick={() => setShowAddModal(true)}
            className="magnetic-btn px-4 py-2 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs sm:text-sm font-bold shadow-royal-glow inline-flex items-center gap-1.5"
          >
            <Plus className="h-4 w-4" />
            {t('leads.addLead')}
          </button>
        </div>
      </div>

      {/* Per-Person Lead Pipeline Switcher (Admin / Full-Access RBAC) */}
      {canViewAllLeads && (
        <div className="card-luxury px-3.5 py-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
          <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400 shrink-0 pr-1">
            Pipelines
          </span>
          <button
            type="button"
            onClick={() => setPipelineOwner('all')}
            className={`min-h-[36px] px-3 rounded-full border text-xs font-bold whitespace-nowrap transition shrink-0 ${
              pipelineOwner === 'all'
                ? 'bg-royal-600 border-royal-600 text-white shadow-sm'
                : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            {t('leads.allTeam')} ({baseScopedLeads.length})
          </button>
          <button
            type="button"
            onClick={() => setPipelineOwner('unassigned')}
            className={`min-h-[36px] px-3 rounded-full border text-xs font-bold whitespace-nowrap transition shrink-0 ${
              pipelineOwner === 'unassigned'
                ? 'bg-gold-500 border-gold-500 text-slate-950 shadow-sm'
                : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            {t('leads.unassigned')} ({baseScopedLeads.filter((l) => l.assignedStaffId === null).length})
          </button>
          {staff
            .filter((s) => s.active)
            .map((member) => {
              const count = baseScopedLeads.filter((l) => l.assignedStaffId === member.id).length;
              const selected = pipelineOwner === member.id;
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => setPipelineOwner(member.id)}
                  className={`flex items-center gap-2 pl-1 pr-3 py-1 rounded-full border transition shrink-0 ${
                    selected
                      ? 'bg-royal-50 dark:bg-royal-900/25 border-royal-600 ring-1 ring-royal-600/25'
                      : 'bg-white dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                  }`}
                >
                  <div
                    className="h-6 w-6 rounded-full flex items-center justify-center text-white text-[10px] font-extrabold shrink-0"
                    style={{ backgroundColor: member.avatarColor || '#1E56C9' }}
                  >
                    {member.name
                      .split(/\s+/)
                      .map((n) => n[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                    {member.name}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-900 text-[10px] font-extrabold text-slate-600 dark:text-slate-300 tabular-nums">
                    {count}
                  </span>
                </button>
              );
            })}
        </div>
      )}

      {/* Kanban Board */}
      {viewMode === 'kanban' ? (
        <div className="flex gap-4 overflow-x-auto pb-4 snap-x snap-mandatory">
          {LEAD_STAGES.map((stage) => {
            const stageLeads = scopedLeads.filter((l) => l.stage === stage);
            const isWon = stage === 'Closed Won';
            return (
              <div
                key={stage}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (draggedLeadId) {
                    moveLeadStage(draggedLeadId, stage, currentUser?.name ?? 'Agent');
                    setDraggedLeadId(null);
                  }
                }}
                className={`w-[85vw] sm:w-80 snap-start shrink-0 rounded-2xl border p-3.5 flex flex-col max-h-[72vh] ${
                  isWon
                    ? 'bg-gold-50/70 dark:bg-gold-950/20 border-gold-300 dark:border-gold-700/50'
                    : 'bg-slate-100/70 dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between mb-3 px-1">
                  <h3
                    className={`font-display text-xs font-extrabold uppercase tracking-wider ${
                      isWon ? 'text-gold-700 dark:text-gold-400' : 'text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {stage}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
                    {stageLeads.length}
                  </span>
                </div>

                <div className="space-y-2.5 overflow-y-auto pr-0.5 flex-1">
                  {stageLeads.map((lead) => {
                    const advisor = staff.find((s) => s.id === lead.assignedStaffId);
                    return (
                      <div
                        key={lead.id}
                        draggable
                        onDragStart={() => setDraggedLeadId(lead.id)}
                        onClick={() => setSelectedLeadId(lead.id)}
                        className={`cursor-pointer rounded-xl bg-white dark:bg-slate-900 p-3.5 border shadow-sm hover:shadow-luxury hover:-translate-y-0.5 transition-all ${
                          isWon
                            ? 'border-gold-300 dark:border-gold-700/60'
                            : 'border-slate-200/90 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                            {lead.fullName}
                          </p>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                              lead.priority === 'Hot'
                                ? 'bg-gold-100 text-gold-700 border border-gold-300'
                                : lead.priority === 'Warm'
                                  ? 'bg-royal-50 text-royal-700'
                                  : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {lead.priority}
                          </span>
                        </div>

                        <p className="text-xs font-bold text-royal-600 dark:text-royal-400 mt-1 tabular-nums">
                          {formatINR(lead.budgetMin)} – {formatINR(lead.budgetMax)}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {lead.lookingFor} • {lead.bhkRequirement} •{' '}
                          {lead.preferredLocations.join(', ')}
                        </p>

                        <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                          {lead.assignedStaffId === null && currentUser ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                claimUnassignedLead(lead.id, currentUser.id, currentUser.name);
                              }}
                              className="px-2 py-1 rounded-lg bg-gold-500 text-slate-950 text-[11px] font-bold inline-flex items-center gap-1"
                            >
                              <UserPlus className="h-3 w-3" />
                              Claim Pool Lead
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300 truncate min-w-0">
                              <span
                                className="h-5 w-5 rounded-full text-white text-[9px] font-extrabold inline-flex items-center justify-center shrink-0"
                                style={{ backgroundColor: advisor?.avatarColor || '#64748B' }}
                              >
                                {(advisor?.name || '?')
                                  .split(/\s+/)
                                  .map((n) => n[0])
                                  .join('')
                                  .slice(0, 2)
                                  .toUpperCase()}
                              </span>
                              <span className="truncate">
                                {advisor?.name ?? t('leads.unassigned')}
                              </span>
                            </span>
                          )}

                          <div
                            className="flex items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <a
                              href={`tel:${lead.phone}`}
                              className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 text-royal-600 hover:bg-royal-50"
                              title="Call"
                            >
                              <Phone className="h-3.5 w-3.5" />
                            </a>
                            <a
                              href={buildWhatsAppUrl(
                                lead.phone,
                                `Hi ${lead.fullName}, connecting from Kivex Realty regarding your ${lead.bhkRequirement} search.`
                              )}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 hover:bg-emerald-100"
                              title="WhatsApp"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </a>
                            {canDeleteLead && (
                              <button
                                type="button"
                                onClick={() => {
                                  deleteLead(lead.id);
                                  celebrateDone('Lead Deleted', lead.fullName);
                                }}
                                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                title="Delete Lead (Admin)"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* High-Density List View */
        <div className="card-luxury overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-4">Client</th>
                  <th className="py-3.5 px-4">Budget</th>
                  <th className="py-3.5 px-4">Requirement</th>
                  <th className="py-3.5 px-4">{t('leads.handledBy')}</th>
                  <th className="py-3.5 px-4">Stage</th>
                  <th className="py-3.5 px-4">Priority</th>
                  <th className="py-3.5 px-4">Follow-Up</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {scopedLeads.map((lead) => (
                  <tr
                    key={lead.id}
                    onClick={() => setSelectedLeadId(lead.id)}
                    className="cursor-pointer hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition"
                  >
                    <td className="py-3 px-4">
                      <p className="font-bold text-slate-900 dark:text-white">{lead.fullName}</p>
                      <p className="text-xs text-slate-500 tabular-nums">{lead.phone}</p>
                    </td>
                    <td className="py-3 px-4 font-semibold text-royal-600 dark:text-royal-400 tabular-nums">
                      {formatINR(lead.budgetMin)} – {formatINR(lead.budgetMax)}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <p className="font-semibold">
                        {lead.lookingFor} • {lead.bhkRequirement}
                      </p>
                      <p className="text-slate-400">{lead.preferredLocations.join(', ')}</p>
                    </td>
                    <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                      {canViewAllLeads ? (
                        <select
                          aria-label="Assign lead handler"
                          value={lead.assignedStaffId ?? ''}
                          onChange={(e) => {
                            const nextId = e.target.value || null;
                            updateLead(lead.id, { assignedStaffId: nextId });
                            const target = staff.find((s) => s.id === nextId);
                            showToast(
                              'Handler Updated',
                              'success',
                              `${lead.fullName} → ${target?.name || t('leads.unassigned')}`
                            );
                          }}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-bold"
                        >
                          <option value="">{t('leads.unassigned')}</option>
                          {staff
                            .filter((s) => s.active)
                            .map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                        </select>
                      ) : (
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                          {staff.find((s) => s.id === lead.assignedStaffId)?.name ??
                            t('leads.unassigned')}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={lead.stage}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          moveLeadStage(
                            lead.id,
                            e.target.value as LeadStage,
                            currentUser?.name ?? 'Agent'
                          )
                        }
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-semibold"
                      >
                        {LEAD_STAGES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          lead.priority === 'Hot'
                            ? 'bg-gold-100 text-gold-700'
                            : lead.priority === 'Warm'
                              ? 'bg-royal-50 text-royal-700'
                              : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {lead.priority}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs tabular-nums text-slate-500">
                      {lead.nextFollowUpDate} {lead.nextFollowUpTime}
                    </td>
                    <td
                      className="py-3 px-4 text-right space-x-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <a
                        href={`tel:${lead.phone}`}
                        className="inline-flex p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-royal-600"
                      >
                        <Phone className="h-3.5 w-3.5" />
                      </a>
                      <a
                        href={buildWhatsAppUrl(lead.phone, `Hi ${lead.fullName},`)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex p-1.5 rounded-lg bg-emerald-600 text-white"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                      </a>
                      {canDeleteLead && (
                        <button
                          type="button"
                          onClick={() => {
                            deleteLead(lead.id);
                            celebrateDone('Lead Deleted', lead.fullName);
                          }}
                          className="inline-flex p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          title="Delete Lead (Admin)"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Lead Detail Drawer */}
      <LeadDetailDrawer lead={selectedLead} onClose={() => setSelectedLeadId(null)} />

      {/* Add Lead Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4">
          <div className="card-luxury w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-bold">Add New Lead</h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateLead} className="space-y-3.5 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-500">Full Name *</label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                    placeholder="e.g. Aarav Desai"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500">Phone *</label>
                  <input
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                    placeholder="+91 98250 12345"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-500">Looking For</label>
                  <select
                    value={lookingFor}
                    onChange={(e) => setLookingFor(e.target.value as LookingForType)}
                    className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2"
                  >
                    <option value="Buy">Buy</option>
                    <option value="Rent">Rent</option>
                    <option value="Commercial">Commercial</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500">Source</label>
                  <select
                    value={source}
                    onChange={(e) => setSource(e.target.value as LeadSource)}
                    className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2"
                  >
                    <option>Walk-in</option>
                    <option>Reference</option>
                    <option>Instagram/Meta Ads</option>
                    <option>Portal</option>
                    <option>Cold Call</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as LeadPriority)}
                    className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2"
                  >
                    <option>Hot</option>
                    <option>Warm</option>
                    <option>Cold</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-500">Budget Min (₹)</label>
                  <input
                    type="number"
                    value={budgetMin}
                    onChange={(e) => setBudgetMin(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500">Budget Max (₹)</label>
                  <input
                    type="number"
                    value={budgetMax}
                    onChange={(e) => setBudgetMax(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-500">Preferred Locations</label>
                  <input
                    value={locations}
                    onChange={(e) => setLocations(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500">BHK / Size</label>
                  <input
                    value={bhkRequirement}
                    onChange={(e) => setBhkRequirement(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-500">Follow-Up Date</label>
                  <input
                    type="date"
                    value={nextFollowUpDate}
                    onChange={(e) => setNextFollowUpDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500">Follow-Up Time</label>
                  <input
                    type="time"
                    value={nextFollowUpTime}
                    onChange={(e) => setNextFollowUpTime(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-500">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  placeholder="Initial client preferences..."
                />
              </div>

              {canViewAllLeads && (
                <div>
                  <label className="text-xs font-semibold text-slate-500">
                    Assign Lead To (Visible to Staff)
                  </label>
                  <select
                    value={assignedTo}
                    onChange={(e) => setAssignedTo(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 font-semibold"
                  >
                    <option value="">Unassigned / Open Pool (Visible to all Staff)</option>
                    {staff
                      .filter((s) => s.active)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.role.replace('_', ' ')})
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="magnetic-btn px-5 py-2 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-semibold shadow-royal-glow"
                >
                  Create Lead
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
