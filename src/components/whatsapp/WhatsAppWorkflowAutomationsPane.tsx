import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Cloud,
  Play,
  Plus,
  Power,
  Trash2,
  Workflow,
  Zap,
} from 'lucide-react';
import { LEAD_STAGES } from '../../types/crm';
import type { LeadPriority, LeadStage, LookingForType } from '../../types/crm';
import { useCRM } from '../../context/CRMContext';
import { useToast } from '../../context/ToastContext';

type WorkflowEvent =
  | 'new_lead'
  | 'stage_changed'
  | 'visit_scheduled'
  | 'visit_completed'
  | 'inbound_api_message';

type WorkflowActionType =
  | 'send_template'
  | 'assign_staff'
  | 'move_stage'
  | 'add_followup_note'
  | 'notify_owner';

interface WorkflowAutomationRule {
  id: string;
  staffId: string;
  name: string;
  event: WorkflowEvent;
  priorityFilter: 'Any' | LeadPriority;
  lookingForFilter: 'Any' | LookingForType;
  locationContains: string;
  actionType: WorkflowActionType;
  actionTarget: string; // template name, staff id, lead stage, note text, or owner note
  active: boolean;
  runs: number;
  lastRunAt?: string;
  createdAt: string;
}

interface WorkflowExecutionLog {
  id: string;
  ruleName: string;
  eventLabel: string;
  result: string;
  timestamp: string;
}

const STORAGE_KEY = 'kivex_wa_workflows_v1';
const LOG_STORAGE_KEY = 'kivex_wa_workflow_logs_v1';

const EVENT_OPTIONS: Array<{ value: WorkflowEvent; label: string }> = [
  { value: 'new_lead', label: 'New Lead Created' },
  { value: 'stage_changed', label: 'Lead Stage Changed' },
  { value: 'visit_scheduled', label: 'Site Visit Scheduled' },
  { value: 'visit_completed', label: 'Site Visit Completed' },
  { value: 'inbound_api_message', label: 'Inbound API Message' },
];

const ACTION_OPTIONS: Array<{ value: WorkflowActionType; label: string }> = [
  { value: 'send_template', label: 'Send Approved Template' },
  { value: 'assign_staff', label: 'Assign Staff Advisor' },
  { value: 'move_stage', label: 'Move Lead Stage' },
  { value: 'add_followup_note', label: 'Add Follow-Up Note' },
  { value: 'notify_owner', label: 'Notify Owner' },
];

function starterWorkflows(staffId: string): WorkflowAutomationRule[] {
  return [
    {
      id: `wf-hot-lead-${staffId}`,
      staffId,
      name: 'Hot Lead Welcome Sequence',
      event: 'new_lead',
      priorityFilter: 'Hot',
      lookingForFilter: 'Buy',
      locationContains: '',
      actionType: 'send_template',
      actionTarget: 'Initial Inquiry Welcome',
      active: true,
      runs: 0,
      createdAt: new Date().toISOString(),
    },
    {
      id: `wf-visit-confirm-${staffId}`,
      staffId,
      name: 'Site Visit Confirmation Alert',
      event: 'visit_scheduled',
      priorityFilter: 'Any',
      lookingForFilter: 'Any',
      locationContains: '',
      actionType: 'notify_owner',
      actionTarget: 'Send confirmation reminder & alert agency owner',
      active: true,
      runs: 0,
      createdAt: new Date().toISOString(),
    },
  ];
}

function loadWorkflows(staffId: string): WorkflowAutomationRule[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkflowAutomationRule[];
      if (Array.isArray(parsed)) {
        return parsed.filter((w) => w.staffId === staffId);
      }
    }
  } catch {
    // ignore corrupt storage
  }
  return starterWorkflows(staffId);
}

function saveWorkflows(staffId: string, staffRules: WorkflowAutomationRule[]) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const all = raw ? (JSON.parse(raw) as WorkflowAutomationRule[]) : [];
    const others = Array.isArray(all) ? all.filter((w) => w.staffId !== staffId) : [];
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...staffRules, ...others]));
  } catch {
    // ignore write failures
  }
}

function loadLogs(): WorkflowExecutionLog[] {
  try {
    const raw = localStorage.getItem(LOG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkflowExecutionLog[];
      if (Array.isArray(parsed)) return parsed.slice(0, 20);
    }
  } catch {
    // ignore
  }
  return [];
}

function saveLogs(logs: WorkflowExecutionLog[]) {
  try {
    localStorage.setItem(LOG_STORAGE_KEY, JSON.stringify(logs.slice(0, 20)));
  } catch {
    // ignore
  }
}

interface WhatsAppWorkflowAutomationsPaneProps {
  activeStaffId: string;
  activeStaffName: string;
}

export function WhatsAppWorkflowAutomationsPane({
  activeStaffId,
  activeStaffName,
}: WhatsAppWorkflowAutomationsPaneProps) {
  const { templates, staff } = useCRM();
  const { showToast, celebrateDone } = useToast();

  const [rules, setRules] = useState<WorkflowAutomationRule[]>(() => loadWorkflows(activeStaffId));
  const [logs, setLogs] = useState<WorkflowExecutionLog[]>(() => loadLogs());

  const [name, setName] = useState('');
  const [event, setEvent] = useState<WorkflowEvent>('new_lead');
  const [priorityFilter, setPriorityFilter] = useState<'Any' | LeadPriority>('Any');
  const [lookingForFilter, setLookingForFilter] = useState<'Any' | LookingForType>('Any');
  const [locationContains, setLocationContains] = useState('');
  const [actionType, setActionType] = useState<WorkflowActionType>('send_template');
  const [actionTarget, setActionTarget] = useState(
    templates[0]?.name || 'Initial Inquiry Welcome'
  );

  const persist = (next: WorkflowAutomationRule[]) => {
    setRules(next);
    saveWorkflows(activeStaffId, next);
  };

  const handleActionTypeChange = (nextType: WorkflowActionType) => {
    setActionType(nextType);
    if (nextType === 'send_template') {
      setActionTarget(templates[0]?.name || 'Initial Inquiry Welcome');
    } else if (nextType === 'assign_staff') {
      setActionTarget(staff.find((s) => s.active)?.id || activeStaffId);
    } else if (nextType === 'move_stage') {
      setActionTarget(LEAD_STAGES[1] || 'Contacted / Qualified');
    } else if (nextType === 'add_followup_note') {
      setActionTarget('Follow up within 2 hours via Business API.');
    } else {
      setActionTarget('Notify owner about matching lead activity.');
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !actionTarget.trim()) {
      showToast('Complete Fields', 'error', 'Workflow name and action target are required.');
      return;
    }
    const created: WorkflowAutomationRule = {
      id: `wf-${Date.now()}`,
      staffId: activeStaffId,
      name: name.trim(),
      event,
      priorityFilter,
      lookingForFilter,
      locationContains: locationContains.trim(),
      actionType,
      actionTarget: actionTarget.trim(),
      active: true,
      runs: 0,
      createdAt: new Date().toISOString(),
    };
    persist([created, ...rules]);
    setName('');
    setLocationContains('');
    celebrateDone('Workflow Created!', created.name);
  };

  const handleToggle = (id: string) => {
    persist(rules.map((r) => (r.id === id ? { ...r, active: !r.active } : r)));
  };

  const handleDelete = (id: string) => {
    persist(rules.filter((r) => r.id !== id));
    showToast('Workflow Deleted', 'info');
  };

  const describeTarget = (rule: WorkflowAutomationRule) => {
    if (rule.actionType === 'assign_staff') {
      return staff.find((s) => s.id === rule.actionTarget)?.name || rule.actionTarget;
    }
    return rule.actionTarget;
  };

  const handleSimulate = (rule: WorkflowAutomationRule) => {
    const eventLabel = EVENT_OPTIONS.find((o) => o.value === rule.event)?.label || rule.event;
    const actionLabel =
      ACTION_OPTIONS.find((o) => o.value === rule.actionType)?.label || rule.actionType;
    const nowIso = new Date().toISOString();

    const updatedRules = rules.map((r) =>
      r.id === rule.id ? { ...r, runs: r.runs + 1, lastRunAt: nowIso } : r
    );
    persist(updatedRules);

    const entry: WorkflowExecutionLog = {
      id: `wfl-${Date.now()}`,
      ruleName: rule.name,
      eventLabel,
      result: `${actionLabel} → ${describeTarget(rule)}`,
      timestamp: nowIso,
    };
    const nextLogs = [entry, ...logs].slice(0, 20);
    setLogs(nextLogs);
    saveLogs(nextLogs);
    showToast('Workflow Simulated', 'success', entry.result);
  };

  return (
    <div className="space-y-4">
      <div className="px-4 py-2.5 rounded-xl bg-royal-50/80 dark:bg-royal-900/25 border border-royal-200/80 dark:border-royal-800/70 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-royal-800 dark:text-royal-200 inline-flex items-center gap-1.5">
          <Cloud className="h-4 w-4 shrink-0" />
          Business API Automations (Event → Condition → Action) · {activeStaffName}
        </span>
        <span className="text-royal-700/90 dark:text-royal-300/90">
          Exclusive to Official WhatsApp API Key — separate from keyword Triggers.
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Workflow Builder */}
        <form onSubmit={handleCreate} className="lg:col-span-5 card-luxury p-5 space-y-3.5 h-fit">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-royal-50 dark:bg-royal-900/40 text-royal-600 flex items-center justify-center">
              <Plus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-base">New Workflow Automation</h2>
              <p className="text-[11px] text-slate-500">
                Runs on CRM events using Official Business API
              </p>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-500">Workflow Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Ahmedabad Hot Lead Follow-up"
              className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-500">1. WHEN Event Happens</label>
            <select
              value={event}
              onChange={(e) => setEvent(e.target.value as WorkflowEvent)}
              className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-medium"
            >
              {EVENT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-xs font-bold text-slate-500">2. IF Priority</label>
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value as 'Any' | LeadPriority)}
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-sm"
              >
                <option value="Any">Any Priority</option>
                <option value="Hot">Hot</option>
                <option value="Warm">Warm</option>
                <option value="Cold">Cold</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-500">IF Looking For</label>
              <select
                value={lookingForFilter}
                onChange={(e) => setLookingForFilter(e.target.value as 'Any' | LookingForType)}
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-sm"
              >
                <option value="Any">Any Type</option>
                <option value="Buy">Buy</option>
                <option value="Rent">Rent</option>
                <option value="Commercial">Commercial</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-500">
              AND City / Locality Contains (optional)
            </label>
            <input
              value={locationContains}
              onChange={(e) => setLocationContains(e.target.value)}
              placeholder="e.g. Ahmedabad, Surat, Sindhu Bhavan"
              className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-500">3. THEN Execute Action</label>
            <select
              value={actionType}
              onChange={(e) => handleActionTypeChange(e.target.value as WorkflowActionType)}
              className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-medium"
            >
              {ACTION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-500">Action Target / Value</label>
            {actionType === 'send_template' ? (
              <select
                value={actionTarget}
                onChange={(e) => setActionTarget(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.name}>
                    {t.name}
                  </option>
                ))}
              </select>
            ) : actionType === 'assign_staff' ? (
              <select
                value={actionTarget}
                onChange={(e) => setActionTarget(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              >
                {staff
                  .filter((s) => s.active)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
            ) : actionType === 'move_stage' ? (
              <select
                value={actionTarget}
                onChange={(e) => setActionTarget(e.target.value as LeadStage)}
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              >
                {LEAD_STAGES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            ) : (
              <input
                required
                value={actionTarget}
                onChange={(e) => setActionTarget(e.target.value)}
                placeholder="Note or owner notification message..."
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              />
            )}
          </div>

          <button
            type="submit"
            className="magnetic-btn w-full min-h-[42px] rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-bold shadow-royal-glow"
          >
            Save Workflow Automation
          </button>
        </form>

        {/* Right: Active Workflows + Execution History */}
        <div className="lg:col-span-7 space-y-4">
          <div className="space-y-3">
            {rules.length === 0 ? (
              <div className="card-luxury p-10 text-center text-slate-400 text-xs">
                No workflow automations configured yet. Create one on the left.
              </div>
            ) : (
              rules.map((rule) => {
                const eventLabel =
                  EVENT_OPTIONS.find((o) => o.value === rule.event)?.label || rule.event;
                const actionLabel =
                  ACTION_OPTIONS.find((o) => o.value === rule.actionType)?.label ||
                  rule.actionType;
                return (
                  <div
                    key={rule.id}
                    className={`card-luxury p-4 space-y-2.5 transition ${
                      rule.active ? '' : 'opacity-60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <Workflow className="h-4 w-4 text-royal-600 shrink-0" />
                        <p className="font-display font-bold text-sm truncate">{rule.name}</p>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold tabular-nums shrink-0">
                          {rule.runs} runs
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleSimulate(rule)}
                          title="Simulate Workflow Run"
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1 hover:bg-emerald-100/80"
                        >
                          <Play className="h-3 w-3" />
                          Run Test
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggle(rule.id)}
                          title={rule.active ? 'Disable workflow' : 'Enable workflow'}
                          className={`p-1.5 rounded-lg transition ${
                            rule.active
                              ? 'text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                              : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Power className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(rule.id)}
                          title="Delete workflow"
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* Visual Event -> Condition -> Action Chain */}
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                      <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100">
                        WHEN: {eventLabel}
                      </span>
                      <ArrowRight className="h-3 w-3 text-slate-400 shrink-0" />
                      <span className="px-2.5 py-1 rounded-lg bg-gold-50 dark:bg-gold-950/30 text-gold-700 dark:text-gold-300 border border-gold-200/70 dark:border-gold-800/50">
                        IF: {rule.priorityFilter} · {rule.lookingForFilter}
                        {rule.locationContains ? ` · "${rule.locationContains}"` : ''}
                      </span>
                      <ArrowRight className="h-3 w-3 text-slate-400 shrink-0" />
                      <span className="px-2.5 py-1 rounded-lg bg-royal-50 dark:bg-royal-900/35 text-royal-700 dark:text-royal-300">
                        THEN: {actionLabel} ({describeTarget(rule)})
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Execution Log */}
          <div className="card-luxury p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-bold text-sm flex items-center gap-2">
                <Zap className="h-4 w-4 text-gold-500" />
                Execution Log
              </h3>
              {logs.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setLogs([]);
                    saveLogs([]);
                  }}
                  className="text-[11px] font-semibold text-slate-400 hover:text-rose-500"
                >
                  Clear Log
                </button>
              )}
            </div>
            {logs.length === 0 ? (
              <p className="text-xs text-slate-400">
                Click &ldquo;Run Test&rdquo; on any workflow to simulate and log its execution chain.
              </p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {logs.map((entry) => (
                  <div
                    key={entry.id}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 flex items-start justify-between gap-2 text-xs"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="font-bold text-slate-800 dark:text-slate-100 truncate">
                          {entry.ruleName} · <span className="font-medium text-slate-500">{entry.eventLabel}</span>
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                          {entry.result}
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
                      {new Date(entry.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
