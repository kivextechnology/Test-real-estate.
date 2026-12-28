import { useMemo, useState } from 'react';
import {
  MessageSquareText,
  MessageCircle,
  Copy,
  Check,
  Plus,
  Pencil,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useCRM } from '../../context/CRMContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type { NavTab, WhatsAppTemplate } from '../../types/crm';
import { computeSmartMatch, formatINR, getTodayISO } from '../../utils/formatters';
import { fillWhatsAppTemplate } from '../../services/whatsappTemplates';

const PLACEHOLDERS = [
  '{Client_Name}',
  '{Property_Title}',
  '{Location}',
  '{Price}',
  '{BHK}',
  '{Visit_Date}',
  '{Agent_Name}',
  '{Agent_WhatsApp}',
];

interface TemplatesViewProps {
  onNavigate?: (tab: NavTab) => void;
  activeStaffId?: string;
  activeStaffName?: string;
  embedded?: boolean;
}

export function TemplatesView({
  activeStaffId,
  activeStaffName,
  embedded = false,
}: TemplatesViewProps) {
  const {
    leads,
    properties,
    templates,
    addTemplate,
    updateTemplate,
    deleteTemplate,
    sendWhatsAppAndLog,
  } = useCRM();
  const { currentUser, isAdmin, canViewAllLeads } = useAuth();
  const { showToast, celebrateDone } = useToast();

  const ownerScopeId = activeStaffId || currentUser?.id || '';
  const ownerScopeName = activeStaffName || currentUser?.name || 'You';

  const scopedTemplates = useMemo(
    () => templates.filter((t) => !t.ownerStaffId || t.ownerStaffId === ownerScopeId),
    [templates, ownerScopeId]
  );

  // Unified Create / Edit state
  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplCategory, setTplCategory] = useState<WhatsAppTemplate['category']>('Custom');
  const [tplScope, setTplScope] = useState<'personal' | 'shared'>('personal');
  const [tplBody, setTplBody] = useState('');

  const scopedLeads = useMemo(
    () =>
      canViewAllLeads
        ? leads
        : leads.filter((l) => l.assignedStaffId === currentUser?.id || l.assignedStaffId === null),
    [leads, canViewAllLeads, currentUser]
  );

  const [selectedLeadId, setSelectedLeadId] = useState(scopedLeads[0]?.id ?? '');
  const [selectedPropId, setSelectedPropId] = useState('');
  const [visitDate, setVisitDate] = useState(getTodayISO());
  const [selectedTemplateId, setSelectedTemplateId] = useState(scopedTemplates[0]?.id ?? '');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [customDraft, setCustomDraft] = useState<string | null>(null);

  const activeLead =
    scopedLeads.find((l) => l.id === (selectedLeadId || scopedLeads[0]?.id)) ?? null;

  const autoMatchedProperty = useMemo(() => {
    if (selectedPropId) return properties.find((p) => p.id === selectedPropId) ?? null;
    if (activeLead) {
      const top = computeSmartMatch(activeLead, properties)[0]?.property;
      if (top) return top;
    }
    return properties[0] ?? null;
  }, [selectedPropId, activeLead, properties]);

  const activeTemplate =
    scopedTemplates.find((t) => t.id === (selectedTemplateId || scopedTemplates[0]?.id)) ??
    scopedTemplates[0];

  const filledMessage = useMemo(() => {
    if (!activeTemplate) return '';
    return fillWhatsAppTemplate(activeTemplate.body, {
      lead: activeLead,
      property: autoMatchedProperty,
      visitDate,
      agentName: currentUser?.name,
      agentWhatsApp: currentUser?.phone,
    });
  }, [activeTemplate, activeLead, autoMatchedProperty, visitDate, currentUser]);

  const messageToSend = customDraft ?? filledMessage;

  const openCreate = () => {
    setEditingId(null);
    setTplName('');
    setTplCategory('Custom');
    setTplScope('personal');
    setTplBody(
      'Hi {Client_Name}, sharing {Property_Title} in {Location} ({Price}). Call me at {Agent_WhatsApp}. – {Agent_Name}'
    );
    setShowEditor(true);
  };

  const openEdit = (tpl: WhatsAppTemplate) => {
    setEditingId(tpl.id);
    setTplName(tpl.name);
    setTplCategory(tpl.category);
    setTplScope(tpl.ownerStaffId ? 'personal' : 'shared');
    setTplBody(tpl.body);
    setShowEditor(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim() || !tplBody.trim()) return;
    const ownerStaffId = tplScope === 'shared' && isAdmin ? undefined : ownerScopeId;
    if (editingId) {
      updateTemplate(editingId, {
        name: tplName.trim(),
        category: tplCategory,
        body: tplBody.trim(),
        ownerStaffId,
      });
      celebrateDone('Template Updated!', tplName.trim());
    } else {
      addTemplate({
        name: tplName.trim(),
        category: tplCategory,
        body: tplBody.trim(),
        isCustom: true,
        ownerStaffId,
      });
      celebrateDone(
        tplScope === 'shared' && isAdmin ? 'Shared Template Added!' : 'Personal Template Added!',
        tplName.trim()
      );
    }
    setShowEditor(false);
    setEditingId(null);
    setTplName('');
    setTplBody('');
    setCustomDraft(null);
  };

  const handleCopy = (id: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
    showToast('Copied to Clipboard', 'success');
  };

  const handleSend = () => {
    if (!activeLead) {
      showToast('Select a Lead first', 'warning');
      return;
    }
    sendWhatsAppAndLog({
      leadId: activeLead.id,
      phone: activeLead.phone,
      message: messageToSend,
      agentName: currentUser?.name ?? 'Advisor',
      agentWhatsApp: currentUser?.phone ?? '+91',
      templateName: activeTemplate?.name,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {embedded ? (
          <p className="text-xs font-semibold text-royal-700 dark:text-royal-300 bg-royal-50/70 dark:bg-royal-900/20 border border-royal-200/70 dark:border-royal-800/60 px-3.5 py-2 rounded-xl">
            Manage <strong>Personal ({ownerScopeName})</strong> &amp; <strong>Shared Agency</strong> templates in one place ({scopedTemplates.length} total).
          </p>
        ) : (
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2.5">
              <MessageSquareText className="h-7 w-7 text-royal-600" />
              WhatsApp Templates
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Create, edit, and send Personal &amp; Shared Agency templates with dynamic CRM placeholders
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={openCreate}
          className="magnetic-btn min-h-[38px] px-4 py-2 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm shrink-0 self-start"
        >
          <Plus className="h-4 w-4" />
          New Template
        </button>
      </div>

      {/* Unified Create / Edit Form */}
      {showEditor && (
        <form
          onSubmit={handleSave}
          className="card-luxury p-5 space-y-3.5 border-royal-300/80 dark:border-royal-800"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-bold text-sm">
              {editingId ? 'Edit WhatsApp Template' : 'Create WhatsApp Template'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowEditor(false);
                setEditingId(null);
              }}
              aria-label="Close editor"
              className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              required
              value={tplName}
              onChange={(e) => setTplName(e.target.value)}
              placeholder="Template name (e.g. Site Visit Reminder)"
              className="sm:col-span-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm font-medium"
            />
            <select
              value={tplCategory}
              onChange={(e) => setTplCategory(e.target.value as WhatsAppTemplate['category'])}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm font-medium"
            >
              <option value="Inquiry">Inquiry</option>
              <option value="Site Visit">Site Visit</option>
              <option value="Follow-Up">Follow-Up</option>
              <option value="Brochure">Brochure</option>
              <option value="Custom">Custom</option>
            </select>

            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => setTplScope('personal')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
                  tplScope === 'personal'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                Personal
              </button>
              <button
                type="button"
                disabled={!isAdmin}
                onClick={() => isAdmin && setTplScope('shared')}
                title={!isAdmin ? 'Admin access required for Shared Agency templates' : undefined}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition disabled:opacity-40 ${
                  tplScope === 'shared'
                    ? 'bg-royal-600 text-white shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                Shared Agency
              </button>
            </div>
          </div>

          {/* Interactive Placeholder Chips */}
          <div className="flex flex-wrap gap-1.5">
            {PLACEHOLDERS.map((ph) => (
              <button
                key={ph}
                type="button"
                onClick={() => setTplBody((b) => `${b} ${ph}`.trim())}
                className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-royal-600 dark:text-royal-300 hover:border-royal-500 transition"
              >
                + {ph}
              </button>
            ))}
          </div>

          <textarea
            required
            rows={4}
            value={tplBody}
            onChange={(e) => setTplBody(e.target.value)}
            placeholder="Hi {Client_Name}, sharing {Property_Title} in {Location} ({Price})..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-slate-500">
              {tplScope === 'shared' && isAdmin
                ? 'Visible to every team member in Propex.'
                : `Saved privately for ${ownerScopeName}.`}
            </p>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Check className="h-3.5 w-3.5" />
              {editingId ? 'Save Changes' : 'Save Template'}
            </button>
          </div>
        </form>
      )}

      {/* Context Selectors */}
      <div className="card-luxury p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="text-xs font-bold text-slate-500">1. Select Lead</label>
          <select
            value={selectedLeadId || scopedLeads[0]?.id || ''}
            onChange={(e) => {
              setSelectedLeadId(e.target.value);
              setCustomDraft(null);
            }}
            className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm font-medium"
          >
            {scopedLeads.map((l) => (
              <option key={l.id} value={l.id}>
                {l.fullName} ({l.bhkRequirement} • {formatINR(l.budgetMax)})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-xs font-bold text-slate-500">
            2. Property (Auto-Matched or Custom)
          </label>
          <select
            value={selectedPropId}
            onChange={(e) => {
              setSelectedPropId(e.target.value);
              setCustomDraft(null);
            }}
            className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm font-medium"
          >
            <option value="">
              Auto-Match ({autoMatchedProperty?.title ?? 'Top Match'})
            </option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({formatINR(p.price)})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-xs font-bold text-slate-500">3. Visit / Follow-Up Date</label>
          <input
            type="date"
            value={visitDate}
            onChange={(e) => {
              setVisitDate(e.target.value);
              setCustomDraft(null);
            }}
            className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm font-medium"
          />
        </div>
      </div>

      {/* Template Picker & Live Composer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-2.5">
          {scopedTemplates.map((tpl) => {
            const active = activeTemplate?.id === tpl.id;
            const isPersonal = Boolean(tpl.ownerStaffId);
            const canModify = isPersonal || isAdmin;
            return (
              <div
                key={tpl.id}
                role="button"
                tabIndex={0}
                onClick={() => {
                  setSelectedTemplateId(tpl.id);
                  setCustomDraft(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedTemplateId(tpl.id);
                    setCustomDraft(null);
                  }
                }}
                className={`w-full text-left p-4 rounded-2xl border cursor-pointer transition ${
                  active
                    ? 'bg-royal-600 text-white border-royal-600 shadow-royal-glow'
                    : 'card-luxury hover:border-royal-400'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-sm truncate">{tpl.name}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        active
                          ? 'bg-white/20 text-gold-200'
                          : isPersonal
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      {isPersonal ? 'Personal' : `Shared · ${tpl.category}`}
                    </span>
                    {canModify && (
                      <>
                        <button
                          type="button"
                          aria-label={`Edit ${tpl.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            openEdit(tpl);
                          }}
                          className={`p-1 rounded-lg ${
                            active
                              ? 'text-white/85 hover:bg-white/20'
                              : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${tpl.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteTemplate(tpl.id);
                          }}
                          className={`p-1 rounded-lg ${
                            active
                              ? 'text-white/85 hover:bg-white/20'
                              : 'text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                          }`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <p
                  className={`text-xs mt-1.5 line-clamp-2 ${
                    active ? 'text-royal-100' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {tpl.body}
                </p>
              </div>
            );
          })}
        </div>

        <div className="lg:col-span-7 card-luxury p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display font-bold text-base">
                Live Preview — {activeTemplate?.name || 'Select template'}
              </h3>
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                Sending as {currentUser?.name} ({currentUser?.phone})
              </span>
            </div>

            <textarea
              rows={8}
              value={messageToSend}
              onChange={(e) => setCustomDraft(e.target.value)}
              className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-4 text-sm leading-relaxed outline-none focus:border-royal-600"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => handleCopy(activeTemplate?.id ?? 'tpl', messageToSend)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {copiedId ? (
                <Check className="h-4 w-4 text-emerald-500" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              Copy Message
            </button>

            <button
              type="button"
              onClick={handleSend}
              className="magnetic-btn px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm"
            >
              <MessageCircle className="h-4 w-4" />
              Send via WhatsApp &amp; Log
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
