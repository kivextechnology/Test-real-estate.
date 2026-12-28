import {
  ALL_NAV_SECTIONS,
  type FinanceSubPermissions,
  type NavTab,
  type StaffPermissions,
} from '../../types/crm';
import {
  Building2,
  Eye,
  HandCoins,
  KeyRound,
  Landmark,
  Receipt,
  RotateCcw,
  ShieldCheck,
  Users,
} from 'lucide-react';

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}

function ToggleSwitch({ checked, onChange, label, disabled = false }: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-royal-600 disabled:opacity-45 ${
        checked
          ? 'bg-emerald-500 border-emerald-500'
          : 'bg-slate-300 border-slate-300 dark:bg-slate-700 dark:border-slate-600'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

const SECTION_DESCRIPTIONS: Record<NavTab, string> = {
  dashboard: 'Agency KPIs & daily overview',
  catalog: 'Public shareable property showcase',
  leads: 'Lead pipeline & follow-ups',
  properties: 'Inventory, pricing & brochures',
  visits: 'Site visit scheduling & feedback',
  notes: 'Personal sticky notes & reminders',
  finance: 'Company ledger, lending, payroll & expenses',
  templates: 'WhatsApp Hub, inbox & triggers',
  wa_notifications: 'Incoming WhatsApp alerts feed',
  staff: 'Invite team & RBAC settings',
  settings: 'Brand theme, language & backups',
};

const DATA_PERMISSIONS: Array<{
  key: Exclude<keyof StaffPermissions, 'allowedSections' | 'financeSections'>;
  title: string;
  desc: string;
}> = [
  {
    key: 'canViewOwnerPhone',
    title: 'Owner Direct Phone Numbers',
    desc: 'Unmask property owner phone numbers in inventory',
  },
  {
    key: 'canViewAllLeads',
    title: 'All Agency Leads & Pipelines',
    desc: 'Switch across every advisor’s lead pipeline',
  },
  {
    key: 'canViewAllWhatsApp',
    title: 'All Staff WhatsApp Inboxes',
    desc: 'Inspect messages across connected team sessions',
  },
  {
    key: 'canEditProperties',
    title: 'Add & Edit Properties',
    desc: 'Create listings, update prices & availability',
  },
  {
    key: 'canDeleteOrExport',
    title: 'Delete Records & Export Data',
    desc: 'Remove listings/records and run CSV exports',
  },
];

const FINANCE_SUB_ITEMS: Array<{
  key: keyof FinanceSubPermissions;
  title: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  {
    key: 'propertyInOut',
    title: 'Property In & Out',
    desc: 'Deals, given/taken parties, own vs commission basis',
    icon: <Building2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />,
  },
  {
    key: 'propertyLending',
    title: 'Property Lending',
    desc: 'Track properties handed out, deposits & return dates',
    icon: <KeyRound className="h-4 w-4 text-sky-600 dark:text-sky-400" />,
  },
  {
    key: 'moneyLending',
    title: 'Money Lending (Taken / Outtake)',
    desc: 'Borrowed funds payable & money given out receivable',
    icon: <HandCoins className="h-4 w-4 text-violet-600 dark:text-violet-400" />,
  },
  {
    key: 'staffPayroll',
    title: 'Staff Payroll & Attendance',
    desc: 'Daily P/A/H/L marking, salaries & payout records',
    icon: <Users className="h-4 w-4 text-royal-600 dark:text-royal-400" />,
  },
  {
    key: 'externalExpenses',
    title: 'External & Other Expenses',
    desc: 'Office rent, ads, portals, utilities & custom expenses',
    icon: <Receipt className="h-4 w-4 text-amber-600 dark:text-amber-400" />,
  },
];

interface PermissionsEditorProps {
  value: StaffPermissions;
  onChange: (next: StaffPermissions) => void;
  onResetDefault?: () => void;
  fallbackFinanceDefault?: boolean;
}

export function PermissionsEditor({
  value,
  onChange,
  onResetDefault,
  fallbackFinanceDefault = false,
}: PermissionsEditorProps) {
  const currentSections: NavTab[] =
    value.allowedSections ?? ALL_NAV_SECTIONS.map((s) => s.id);
  const financeEnabled = currentSections.includes('finance');
  const financeSubs: FinanceSubPermissions = {
    propertyInOut: value.financeSections?.propertyInOut ?? fallbackFinanceDefault,
    staffPayroll: value.financeSections?.staffPayroll ?? fallbackFinanceDefault,
    externalExpenses: value.financeSections?.externalExpenses ?? fallbackFinanceDefault,
    propertyLending: value.financeSections?.propertyLending ?? fallbackFinanceDefault,
    moneyLending: value.financeSections?.moneyLending ?? false,
  };

  const toggleSection = (secId: NavTab, checked: boolean) => {
    const nextSections = checked
      ? Array.from(new Set([...currentSections, secId]))
      : currentSections.filter((s) => s !== secId);
    const nextFinanceSubs =
      secId === 'finance' && checked && !value.financeSections
        ? {
            propertyInOut: true,
            staffPayroll: true,
            externalExpenses: true,
            propertyLending: true,
            moneyLending: false,
          }
        : financeSubs;
    onChange({
      ...value,
      allowedSections: nextSections,
      ...(secId === 'finance' ? { financeSections: nextFinanceSubs } : {}),
    });
  };

  const toggleFinanceSub = (key: keyof FinanceSubPermissions, checked: boolean) => {
    const nextSubs: FinanceSubPermissions = { ...financeSubs, [key]: checked };
    const anyOn = Boolean(
      nextSubs.propertyInOut ||
        nextSubs.staffPayroll ||
        nextSubs.externalExpenses ||
        nextSubs.propertyLending ||
        nextSubs.moneyLending
    );
    const nextSections = anyOn
      ? Array.from(new Set([...currentSections, 'finance' as NavTab]))
      : currentSections.filter((s) => s !== 'finance');
    onChange({
      ...value,
      allowedSections: nextSections,
      financeSections: nextSubs,
    });
  };

  const grantAll = () => {
    onChange({
      canViewOwnerPhone: true,
      canViewAllLeads: true,
      canViewAllWhatsApp: true,
      canEditProperties: true,
      canDeleteOrExport: true,
      allowedSections: ALL_NAV_SECTIONS.map((s) => s.id),
      financeSections: {
        propertyInOut: true,
        staffPayroll: true,
        externalExpenses: true,
        propertyLending: true,
        moneyLending: true,
      },
    });
  };

  return (
    <div className="space-y-5">
      {/* Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
          <ShieldCheck className="h-4 w-4 text-royal-600" />
          <span>Role-Based Access Control (ON / OFF)</span>
        </div>
        <div className="flex items-center gap-2">
          {onResetDefault && (
            <button
              type="button"
              onClick={onResetDefault}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
            >
              <RotateCcw className="h-3 w-3" />
              Role Default
            </button>
          )}
          <button
            type="button"
            onClick={grantAll}
            className="px-3 py-1.5 rounded-lg bg-royal-600 hover:bg-royal-700 text-white text-xs font-bold shadow-sm transition"
          >
            Grant All Access
          </button>
        </div>
      </div>

      {/* Group 1: Data & Visibility */}
      <section className="space-y-2.5">
        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
          <Eye className="h-3.5 w-3.5 text-royal-600" />
          Data &amp; Visibility Controls
        </h4>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 divide-y divide-slate-200/70 dark:divide-slate-800 overflow-hidden">
          {DATA_PERMISSIONS.map((item) => {
            const on = Boolean(value[item.key]);
            return (
              <div
                key={item.key}
                className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-white/70 dark:hover:bg-slate-800/40 transition"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                    {item.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {item.desc}
                  </p>
                </div>
                <ToggleSwitch
                  checked={on}
                  label={item.title}
                  onChange={(checked) => onChange({ ...value, [item.key]: checked })}
                />
              </div>
            );
          })}
        </div>
      </section>

      {/* Group 2: CRM Sections */}
      <section className="space-y-2.5">
        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
          CRM Section Access
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {ALL_NAV_SECTIONS.map((sec) => {
            const on = currentSections.includes(sec.id);
            return (
              <div
                key={sec.id}
                className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 transition ${
                  on
                    ? 'bg-white dark:bg-slate-900 border-emerald-300/80 dark:border-emerald-800/70 shadow-sm'
                    : 'bg-slate-50/60 dark:bg-slate-900/30 border-slate-200/80 dark:border-slate-800 opacity-75'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {sec.label}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {SECTION_DESCRIPTIONS[sec.id]}
                  </p>
                </div>
                <ToggleSwitch
                  checked={on}
                  label={`Access ${sec.label}`}
                  onChange={(checked) => toggleSection(sec.id, checked)}
                />
              </div>
            );
          })}
        </div>
      </section>

      {/* Group 3: Business Finance Sub-Permissions */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-royal-600 dark:text-royal-400 flex items-center gap-1.5">
            <Landmark className="h-3.5 w-3.5" />
            Business Finance Sub-Permissions
          </h4>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
              financeEnabled
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            {financeEnabled ? 'Active' : 'Disabled'}
          </span>
        </div>

        <div className="rounded-2xl border border-royal-200/80 dark:border-royal-800/70 bg-royal-50/40 dark:bg-royal-900/15 divide-y divide-royal-200/50 dark:divide-royal-800/50 overflow-hidden">
          {FINANCE_SUB_ITEMS.map((item) => {
            const on = financeEnabled && Boolean(financeSubs[item.key]);
            return (
              <div
                key={item.key}
                className="px-4 py-3 flex items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="h-8 w-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                    {item.icon}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {item.desc}
                    </p>
                  </div>
                </div>
                <ToggleSwitch
                  checked={on}
                  label={item.title}
                  onChange={(checked) => toggleFinanceSub(item.key, checked)}
                />
              </div>
            );
          })}
        </div>
        {!financeEnabled && (
          <p className="text-[11px] font-medium text-slate-500">
            Turning ON any Business Finance sub-permission automatically enables the Business Finance tab for this staff member.
          </p>
        )}
      </section>
    </div>
  );
}
