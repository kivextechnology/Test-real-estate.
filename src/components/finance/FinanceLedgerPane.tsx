import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Calculator,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { Lead, Property, StaffMember } from '../../types/crm';
import type {
  BusinessTransaction,
  BusinessTxDirection,
  BusinessTxGroup,
  CommissionCalcType,
  CommissionStatus,
  PaymentMode,
  PropertyDealBasis,
  PropertyDealKind,
} from '../../types/workspace';
import {
  BUSINESS_EXTERNAL_IN_CATEGORIES,
  BUSINESS_EXTERNAL_OUT_CATEGORIES,
  BUSINESS_PAYROLL_CATEGORIES,
  BUSINESS_PROPERTY_IN_CATEGORIES,
  BUSINESS_PROPERTY_OUT_CATEGORIES,
  computePendingCommission,
  computePropertyDealCommission,
  exportRowsToCsv,
} from '../../services/workspaceExtrasStore';
import { formatINR, getTodayISO } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';
import { DialogShell } from '../ui/DialogShell';

interface FinanceLedgerPaneProps {
  mode: 'property' | 'external';
  selectedMonth: string;
  allTime: boolean;
  transactions: BusinessTransaction[];
  properties: Property[];
  leads: Lead[];
  staff: StaffMember[];
  customCategories: string[];
  canProperty: boolean;
  canStaff: boolean;
  canExternal: boolean;
  canExport?: boolean;
  canDelete?: boolean;
  onAddCustomCategory: (cat: string) => void;
  onSaveTransaction: (tx: BusinessTransaction, isEdit: boolean) => void;
  onDeleteTransaction: (id: string) => void;
}

const PAYMENT_MODES: PaymentMode[] = ['UPI', 'Bank', 'Cash', 'Card'];
const DEAL_KINDS: PropertyDealKind[] = [
  'Sale',
  'Lease',
  'Rent',
  'Token',
  'Brokerage',
  'Expense',
  'Other',
];
const CUSTOM_OPTION_VALUE = '__custom__';
const MANUAL_PROP_VALUE = '__manual__';

function baseCategoriesFor(group: BusinessTxGroup, direction: BusinessTxDirection): string[] {
  if (group === 'property') {
    return direction === 'in'
      ? BUSINESS_PROPERTY_IN_CATEGORIES
      : BUSINESS_PROPERTY_OUT_CATEGORIES;
  }
  if (group === 'payroll') {
    return BUSINESS_PAYROLL_CATEGORIES;
  }
  return direction === 'in' ? BUSINESS_EXTERNAL_IN_CATEGORIES : BUSINESS_EXTERNAL_OUT_CATEGORIES;
}

export function FinanceLedgerPane({
  mode,
  selectedMonth,
  allTime,
  transactions,
  properties,
  leads,
  staff,
  customCategories,
  canProperty,
  canStaff,
  canExternal,
  canExport = true,
  canDelete = true,
  onAddCustomCategory,
  onSaveTransaction,
  onDeleteTransaction,
}: FinanceLedgerPaneProps) {
  const { showToast } = useToast();
  const [todayISO] = useState(() => getTodayISO());

  const [directionFilter, setDirectionFilter] = useState<'all' | BusinessTxDirection>('all');
  const [groupFilter, setGroupFilter] = useState<'all' | 'external' | 'payroll'>('all');
  const [basisFilter, setBasisFilter] = useState<'all' | PropertyDealBasis>('all');
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<BusinessTransaction | null>(null);
  const [autoFillSourceId, setAutoFillSourceId] = useState<string | null>(null);

  // Modal state
  const [direction, setDirection] = useState<BusinessTxDirection>(
    mode === 'property' ? 'in' : 'out'
  );
  const [group, setGroup] = useState<BusinessTxGroup>(mode);
  const [category, setCategory] = useState('');
  const [customCategoryInput, setCustomCategoryInput] = useState('');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO);
  const [propertyId, setPropertyId] = useState('');
  const [manualPropertyTitle, setManualPropertyTitle] = useState('');
  const [dealBasis, setDealBasis] = useState<PropertyDealBasis>('commission');
  const [dealKind, setDealKind] = useState<PropertyDealKind>('Brokerage');
  const [givenBy, setGivenBy] = useState('');
  const [givenByPhone, setGivenByPhone] = useState('');
  const [takenBy, setTakenBy] = useState('');
  const [takenByPhone, setTakenByPhone] = useState('');
  const [dealValue, setDealValue] = useState('');
  const [commissionType, setCommissionType] = useState<CommissionCalcType>('percent');
  const [commissionRate, setCommissionRate] = useState('2');
  const [commissionStatus, setCommissionStatus] = useState<CommissionStatus>('received');
  const [vendor, setVendor] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('UPI');
  const [notes, setNotes] = useState('');

  const availableCategories = useMemo(
    () => Array.from(new Set([...baseCategoriesFor(group, direction), ...customCategories])),
    [group, direction, customCategories]
  );

  const permittedGroupOptions = useMemo(() => {
    const opts: Array<{ id: BusinessTxGroup; label: string }> = [];
    if (canProperty) opts.push({ id: 'property', label: 'Property In / Out' });
    if (canExternal) opts.push({ id: 'external', label: 'External / Other Expense' });
    if (canStaff) opts.push({ id: 'payroll', label: 'Staff Payroll' });
    return opts;
  }, [canProperty, canExternal, canStaff]);

  const computedCommission = useMemo(
    () =>
      computePropertyDealCommission({
        dealBasis: group === 'property' ? dealBasis : undefined,
        dealValue: Number(dealValue),
        commissionType,
        commissionRate: Number(commissionRate),
      }),
    [group, dealBasis, dealValue, commissionType, commissionRate]
  );

  // Scoped cleanly by month/all-time AND RBAC permissions
  const scoped = useMemo(
    () =>
      transactions
        .filter((t) => allTime || t.date.startsWith(selectedMonth))
        .filter((t) => {
          if (mode === 'property') return t.group === 'property';
          if (t.group === 'property') return false;
          if (t.group === 'payroll' && !canStaff) return false;
          if (t.group === 'external' && !canExternal) return false;
          return true;
        }),
    [transactions, allTime, selectedMonth, mode, canStaff, canExternal]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scoped
      .filter((t) => directionFilter === 'all' || t.direction === directionFilter)
      .filter((t) => {
        if (mode === 'external' && groupFilter !== 'all') return t.group === groupFilter;
        return true;
      })
      .filter((t) => {
        if (mode === 'property' && basisFilter !== 'all') return t.dealBasis === basisFilter;
        return true;
      })
      .filter((t) => {
        if (!q) return true;
        const propName =
          properties.find((p) => p.id === t.propertyId)?.title ?? t.propertyTitle ?? '';
        const staffName = staff.find((s) => s.id === t.staffId)?.name ?? '';
        return (
          t.title.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          (t.vendor ?? '').toLowerCase().includes(q) ||
          (t.givenBy ?? '').toLowerCase().includes(q) ||
          (t.takenBy ?? '').toLowerCase().includes(q) ||
          (t.dealKind ?? '').toLowerCase().includes(q) ||
          (t.notes ?? '').toLowerCase().includes(q) ||
          propName.toLowerCase().includes(q) ||
          staffName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [scoped, directionFilter, mode, groupFilter, basisFilter, search, properties, staff]);

  // Property Rollup Cards (respecting search & basis filter so numbers always match table!)
  const propertyRollups = useMemo(() => {
    if (mode !== 'property') return [];
    const map = new Map<
      string,
      {
        id: string;
        title: string;
        inAmt: number;
        outAmt: number;
        commissionAmt: number;
        pendingCommAmt: number;
        basis?: PropertyDealBasis;
        partiesLabel?: string;
      }
    >();
    for (const tx of filtered) {
      const key = tx.propertyId || tx.propertyTitle || '__general__';
      const label =
        properties.find((p) => p.id === tx.propertyId)?.title ||
        tx.propertyTitle ||
        'Unlinked Property Entry';
      const prev = map.get(key) ?? {
        id: key,
        title: label,
        inAmt: 0,
        outAmt: 0,
        commissionAmt: 0,
        pendingCommAmt: 0,
        basis: tx.dealBasis,
      };
      if (tx.direction === 'in') prev.inAmt += tx.amount;
      else prev.outAmt += tx.amount;
      prev.commissionAmt += Number(tx.commissionAmount) || 0;
      prev.pendingCommAmt += computePendingCommission(tx);
      if (!prev.basis && tx.dealBasis) prev.basis = tx.dealBasis;
      if (!prev.partiesLabel && (tx.givenBy || tx.takenBy)) {
        prev.partiesLabel = `${tx.givenBy || '—'} → ${tx.takenBy || '—'}`;
      }
      map.set(key, prev);
    }
    return Array.from(map.values()).sort(
      (a, b) => b.inAmt + b.commissionAmt - (a.inAmt + a.commissionAmt)
    );
  }, [mode, filtered, properties]);

  // Category breakdown pills (External mode, respecting current filter)
  const categoryBreakdown = useMemo(() => {
    if (mode !== 'external') return [];
    const map = new Map<string, number>();
    for (const tx of filtered) {
      if (tx.direction !== 'out') continue;
      map.set(tx.category, (map.get(tx.category) ?? 0) + tx.amount);
    }
    return Array.from(map.entries())
      .map(([cat, total]) => ({ cat, total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);
  }, [mode, filtered]);

  const syncCategoryForContext = (nextGroup: BusinessTxGroup, nextDir: BusinessTxDirection) => {
    const valid = [...baseCategoriesFor(nextGroup, nextDir), ...customCategories];
    if (!valid.includes(category) && category !== CUSTOM_OPTION_VALUE) {
      setCategory(valid[0] || '');
    }
  };

  const handleDirectionChange = (nextDir: BusinessTxDirection) => {
    setDirection(nextDir);
    if (group === 'property') {
      setDealKind(nextDir === 'in' ? 'Brokerage' : 'Expense');
    }
    syncCategoryForContext(group, nextDir);
  };

  const handleGroupChange = (nextGroup: BusinessTxGroup) => {
    setGroup(nextGroup);
    const nextDir: BusinessTxDirection = nextGroup === 'payroll' ? 'out' : direction;
    if (nextGroup === 'payroll') setDirection('out');
    syncCategoryForContext(nextGroup, nextDir);
  };

  const openAdd = (defaultDir: BusinessTxDirection) => {
    setEditing(null);
    setDirection(defaultDir);
    setGroup(mode);
    const defaultCats = baseCategoriesFor(mode, defaultDir);
    setCategory(defaultCats[0]);
    setCustomCategoryInput('');
    setTitle('');
    setAmount('');
    setDate(todayISO.startsWith(selectedMonth) ? todayISO : `${selectedMonth}-01`);
    const firstProp = mode === 'property' ? properties[0] : undefined;
    setPropertyId(firstProp?.id ?? (mode === 'property' ? MANUAL_PROP_VALUE : ''));
    setAutoFillSourceId(firstProp?.id ?? null);
    setManualPropertyTitle('');
    setDealBasis('commission');
    setDealKind(defaultDir === 'in' ? 'Brokerage' : 'Expense');
    setGivenBy(firstProp?.ownerName ?? '');
    setGivenByPhone(firstProp?.ownerPhone ?? '');
    setTakenBy('');
    setTakenByPhone('');
    setDealValue(firstProp?.price ? String(firstProp.price) : '');
    setCommissionType('percent');
    setCommissionRate('2');
    setCommissionStatus('received');
    setVendor('');
    setPaymentMode('UPI');
    setNotes('');
    setShowModal(true);
  };

  const openEdit = (tx: BusinessTransaction) => {
    setEditing(tx);
    setDirection(tx.direction);
    setGroup(tx.group);
    setCategory(tx.category);
    setCustomCategoryInput('');
    setTitle(tx.title);
    setAmount(String(tx.amount));
    setDate(tx.date);
    if (tx.propertyId) {
      setPropertyId(tx.propertyId);
      setAutoFillSourceId(null); // preserve existing saved values on edit
      setManualPropertyTitle('');
    } else if (tx.propertyTitle) {
      setPropertyId(MANUAL_PROP_VALUE);
      setAutoFillSourceId(null);
      setManualPropertyTitle(tx.propertyTitle);
    } else {
      setPropertyId('');
      setAutoFillSourceId(null);
      setManualPropertyTitle('');
    }
    setDealBasis(tx.dealBasis ?? 'commission');
    setDealKind(tx.dealKind ?? (tx.direction === 'in' ? 'Brokerage' : 'Expense'));
    setGivenBy(tx.givenBy ?? '');
    setGivenByPhone(tx.givenByPhone ?? '');
    setTakenBy(tx.takenBy ?? '');
    setTakenByPhone(tx.takenByPhone ?? '');
    setDealValue(tx.dealValue ? String(tx.dealValue) : '');
    setCommissionType(tx.commissionType ?? 'percent');
    setCommissionRate(tx.commissionRate !== undefined ? String(tx.commissionRate) : '');
    setCommissionStatus(tx.commissionStatus ?? 'received');
    setVendor(tx.vendor ?? '');
    setPaymentMode(tx.paymentMode);
    setNotes(tx.notes ?? '');
    setShowModal(true);
  };

  const handlePropertyPick = (nextId: string) => {
    const prevAuto = autoFillSourceId
      ? properties.find((p) => p.id === autoFillSourceId)
      : undefined;
    setPropertyId(nextId);

    if (!nextId || nextId === MANUAL_PROP_VALUE) {
      setAutoFillSourceId(null);
      return;
    }
    const found = properties.find((p) => p.id === nextId);
    if (!found) return;

    // Update fields only if blank OR still holding the previous auto-filled property's value
    if (!givenBy.trim() || (prevAuto && givenBy === prevAuto.ownerName)) {
      setGivenBy(found.ownerName || '');
    }
    if (!givenByPhone.trim() || (prevAuto && givenByPhone === prevAuto.ownerPhone)) {
      setGivenByPhone(found.ownerPhone || '');
    }
    if (!dealValue || (prevAuto && Number(dealValue) === prevAuto.price)) {
      setDealValue(found.price ? String(found.price) : '');
    }
    setAutoFillSourceId(found.id);
  };

  const handleTakenByChange = (val: string) => {
    setTakenBy(val);
    const matchedLead = leads.find((l) => l.fullName.toLowerCase() === val.trim().toLowerCase());
    if (matchedLead && !takenByPhone.trim()) {
      setTakenByPhone(matchedLead.phone || '');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const isPendingCommissionDeal =
      group === 'property' &&
      dealBasis === 'commission' &&
      computedCommission > 0 &&
      commissionStatus === 'pending';

    const numeric = amount.trim() === '' && isPendingCommissionDeal ? 0 : Number(amount);
    if (!Number.isFinite(numeric) || numeric < 0 || (!isPendingCommissionDeal && numeric <= 0)) {
      showToast(
        'Enter a valid amount',
        'error',
        'Use > ₹0, or mark commission status as Pending to track receivable commission.'
      );
      return;
    }

    const finalCategory =
      category === CUSTOM_OPTION_VALUE ? customCategoryInput.trim() : category.trim();
    if (!finalCategory) {
      showToast('Select or enter a category type', 'error');
      return;
    }
    if (category === CUSTOM_OPTION_VALUE) {
      onAddCustomCategory(finalCategory);
    }

    const linkedProp =
      group === 'property' && propertyId && propertyId !== MANUAL_PROP_VALUE
        ? properties.find((p) => p.id === propertyId)
        : undefined;
    const resolvedPropTitle =
      group === 'property'
        ? propertyId === MANUAL_PROP_VALUE
          ? manualPropertyTitle.trim() || undefined
          : linkedProp?.title
        : undefined;

    const tx: BusinessTransaction = {
      id: editing?.id || `btx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      direction,
      group,
      category: finalCategory,
      title: title.trim() || resolvedPropTitle || finalCategory,
      amount: numeric,
      date,
      propertyId: linkedProp?.id,
      propertyTitle: resolvedPropTitle,
      dealBasis: group === 'property' ? dealBasis : undefined,
      dealKind: group === 'property' ? dealKind : undefined,
      givenBy: group === 'property' ? givenBy.trim() || undefined : undefined,
      givenByPhone: group === 'property' ? givenByPhone.trim() || undefined : undefined,
      takenBy: group === 'property' ? takenBy.trim() || undefined : undefined,
      takenByPhone: group === 'property' ? takenByPhone.trim() || undefined : undefined,
      dealValue: group === 'property' && Number(dealValue) > 0 ? Number(dealValue) : undefined,
      commissionType:
        group === 'property' && dealBasis === 'commission' ? commissionType : undefined,
      commissionRate:
        group === 'property' && dealBasis === 'commission' && Number(commissionRate) > 0
          ? Number(commissionRate)
          : undefined,
      commissionAmount:
        group === 'property' && dealBasis === 'commission' ? computedCommission : undefined,
      commissionStatus:
        group === 'property' && dealBasis === 'commission' && computedCommission > 0
          ? commissionStatus
          : undefined,
      staffId: editing?.staffId,
      vendor: vendor.trim() || undefined,
      paymentMode,
      notes: notes.trim() || undefined,
      createdAt: editing?.createdAt || new Date().toISOString(),
    };
    onSaveTransaction(tx, Boolean(editing));
    setShowModal(false);

    const movedTab =
      (mode === 'property' && tx.group !== 'property') ||
      (mode === 'external' && tx.group === 'property');
    if (movedTab) {
      showToast(
        'Entry Moved',
        'info',
        `Saved in ${tx.group === 'property' ? 'Property In / Out' : 'External & Other Expenses'} tab.`
      );
    } else if (!allTime && !tx.date.startsWith(selectedMonth)) {
      showToast(
        editing ? 'Entry Updated' : 'Entry Recorded',
        'info',
        `Saved under ${tx.date.slice(0, 7)} — switch month or All Time to view it.`
      );
    } else {
      showToast(
        editing ? 'Entry Updated' : 'Entry Recorded',
        'success',
        `${tx.title} · ${numeric > 0 ? formatINR(numeric) : `Comm. ${formatINR(computedCommission)} (Pending)`}`
      );
    }
  };

  const handleExport = () => {
    const scopeLabel = allTime ? 'all-time' : selectedMonth;
    exportRowsToCsv(
      `protex-business-${mode}-${scopeLabel}.csv`,
      [
        'Date',
        'Direction',
        'Group',
        'Category',
        'Title',
        'Amount (INR)',
        'Payment',
        'Linked Property',
        'Basis',
        'Deal Kind',
        'Given By',
        'Given By Phone',
        'Taken By',
        'Taken By Phone',
        'Deal Value (INR)',
        'Commission Type',
        'Commission Rate',
        'Commission Earned (INR)',
        'Commission Status',
        'Pending Commission (INR)',
        'Party/Vendor',
        'Notes',
      ],
      filtered.map((t) => [
        t.date,
        t.direction.toUpperCase(),
        t.group,
        t.category,
        t.title,
        t.amount,
        t.paymentMode,
        properties.find((p) => p.id === t.propertyId)?.title ?? t.propertyTitle ?? '',
        t.dealBasis === 'own_property'
          ? 'Own Property'
          : t.dealBasis === 'commission'
            ? 'Commission-Based'
            : '',
        t.dealKind ?? '',
        t.givenBy ?? '',
        t.givenByPhone ?? '',
        t.takenBy ?? '',
        t.takenByPhone ?? '',
        t.dealValue ?? '',
        t.commissionType ?? '',
        t.commissionRate ?? '',
        t.commissionAmount ?? '',
        t.commissionStatus ?? '',
        computePendingCommission(t),
        t.vendor ?? '',
        t.notes ?? '',
      ])
    );
    showToast('CSV Exported', 'success', `${filtered.length} rows`);
  };

  return (
    <div className="space-y-4">
      {/* Property Rollups OR External Category Pills */}
      {mode === 'property' && propertyRollups.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {propertyRollups.slice(0, 6).map((item) => {
            const net = item.inAmt - item.outAmt;
            return (
              <div key={item.id} className="card-luxury p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <Building2 className="h-4 w-4 text-royal-600 shrink-0" />
                    <p className="font-display font-bold text-xs sm:text-sm truncate">{item.title}</p>
                  </div>
                  {item.basis && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase shrink-0 ${
                        item.basis === 'own_property'
                          ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300'
                          : 'bg-gold-50 text-gold-700 dark:bg-gold-950/40 dark:text-gold-300'
                      }`}
                    >
                      {item.basis === 'own_property' ? 'Own' : 'Commission'}
                    </span>
                  )}
                </div>
                {item.partiesLabel && (
                  <p className="text-[11px] text-slate-500 truncate">{item.partiesLabel}</p>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] tabular-nums">
                  <div>
                    <span className="text-slate-400 block font-semibold">IN</span>
                    <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                      {formatINR(item.inAmt)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-semibold">OUT</span>
                    <span className="font-extrabold text-rose-600 dark:text-rose-400">
                      {formatINR(item.outAmt)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-semibold">COMM.</span>
                    <span className="font-extrabold text-gold-600 dark:text-gold-400">
                      {formatINR(item.commissionAmt)}
                    </span>
                    {item.pendingCommAmt > 0 && (
                      <span className="block text-[9px] font-bold text-amber-600">
                        Pend: {formatINR(item.pendingCommAmt)}
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="text-slate-400 block font-semibold">NET</span>
                    <span
                      className={`font-extrabold ${
                        net >= 0 ? 'text-royal-600 dark:text-royal-400' : 'text-rose-600'
                      }`}
                    >
                      {net >= 0 ? '' : '-'}
                      {formatINR(Math.abs(net))}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {mode === 'external' && categoryBreakdown.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {categoryBreakdown.map(({ cat, total }) => (
            <span
              key={cat}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] font-bold inline-flex items-center gap-1.5 tabular-nums shadow-sm"
            >
              <span className="text-slate-600 dark:text-slate-300">{cat}</span>
              <span className="text-rose-600 dark:text-rose-400">{formatINR(total)}</span>
            </span>
          ))}
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1">
            {(
              [
                ['all', 'All'],
                ['in', 'In'],
                ['out', 'Out'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setDirectionFilter(id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  directionFilter === id
                    ? 'bg-royal-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {mode === 'property' && (
            <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1">
              {(
                [
                  ['all', 'All Basis'],
                  ['commission', 'Commission'],
                  ['own_property', 'Own'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setBasisFilter(id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition ${
                    basisFilter === id
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'text-slate-500'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {mode === 'external' && canStaff && (
            <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1">
              {(
                [
                  ['all', 'All'],
                  ['external', 'Expenses'],
                  ['payroll', 'Payroll'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setGroupFilter(id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition ${
                    groupFilter === id
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'text-slate-500'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <div className="relative flex-1 min-w-[180px] sm:flex-initial sm:w-56">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="Search ledger"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                mode === 'property'
                  ? 'Search property, given/taken...'
                  : 'Search title, category, vendor...'
              }
              className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 text-xs outline-none focus:border-royal-600"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canExport && (
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={handleExport}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5 text-royal-600" />
              Export CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => openAdd('in')}
            className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            {mode === 'property' ? 'Property In' : 'Other In'}
          </button>
          <button
            type="button"
            onClick={() => openAdd('out')}
            className="h-9 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            {mode === 'property' ? 'Property Out' : 'Add Expense'}
          </button>
        </div>
      </div>

      {/* Ledger List / Table */}
      {filtered.length === 0 ? (
        <div role="status" className="card-luxury p-10 text-center space-y-2">
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
            No {mode === 'property' ? 'property' : 'external / payroll'} entries{' '}
            {allTime ? 'yet' : `for ${selectedMonth}`}
          </p>
          <p className="text-xs text-slate-500">
            {mode === 'property'
              ? 'Record property deals, Given By / Taken By parties, Own vs Commission basis, and pending commissions.'
              : 'Record office rent, ads, portals, utilities, loan movements, or any custom expense type.'}
          </p>
        </div>
      ) : (
        <div className="card-luxury overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">
                    {mode === 'property' ? 'Property / Deal' : 'Entry'}
                  </th>
                  <th className="px-4 py-3 hidden sm:table-cell">
                    {mode === 'property' ? 'Basis / Kind' : 'Category'}
                  </th>
                  <th className="px-4 py-3 hidden lg:table-cell">
                    {mode === 'property' ? 'Given By → Taken By' : 'Party / Staff'}
                  </th>
                  {mode === 'property' && (
                    <th className="px-4 py-3 hidden md:table-cell text-right">Commission</th>
                  )}
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filtered.map((tx) => {
                  const propTitle =
                    properties.find((p) => p.id === tx.propertyId)?.title ?? tx.propertyTitle;
                  const staffName = staff.find((s) => s.id === tx.staffId)?.name;
                  const parties =
                    tx.givenBy || tx.takenBy ? `${tx.givenBy || '—'} → ${tx.takenBy || '—'}` : '—';
                  const pendingComm = computePendingCommission(tx);
                  return (
                    <tr
                      key={tx.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition"
                    >
                      <td className="px-4 py-3 font-semibold text-slate-500 tabular-nums whitespace-nowrap">
                        {new Date(`${tx.date}T00:00:00`).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          ...(allTime ? { year: '2-digit' } : {}),
                        })}
                      </td>
                      <td className="px-4 py-3 min-w-[160px]">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-6 w-6 rounded-lg flex items-center justify-center shrink-0 ${
                              tx.direction === 'in'
                                ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50'
                                : 'bg-rose-50 text-rose-600 dark:bg-rose-950/50'
                            }`}
                          >
                            {tx.direction === 'in' ? (
                              <ArrowDownLeft className="h-3.5 w-3.5" />
                            ) : (
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 dark:text-white truncate">
                              {mode === 'property' && propTitle ? propTitle : tx.title}
                            </p>
                            <p className="text-[11px] text-slate-400 truncate">
                              {mode === 'property' ? (
                                <>
                                  {tx.title}
                                  {tx.givenBy || tx.takenBy ? ` · ${parties}` : ''}
                                  <span className="md:hidden">
                                    {tx.dealBasis === 'commission' && (tx.commissionAmount ?? 0) > 0
                                      ? ` · Comm: ${formatINR(tx.commissionAmount ?? 0)}`
                                      : tx.dealBasis === 'own_property'
                                        ? ' · Own'
                                        : ''}
                                  </span>
                                </>
                              ) : (
                                <>
                                  {tx.category} · {tx.paymentMode}
                                  {tx.group === 'payroll' ? ' · Payroll' : ''}
                                </>
                              )}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 hidden sm:table-cell">
                        {mode === 'property' ? (
                          <div className="flex flex-wrap items-center gap-1">
                            {tx.dealBasis ? (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase whitespace-nowrap ${
                                  tx.dealBasis === 'own_property'
                                    ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300'
                                    : 'bg-gold-50 text-gold-700 dark:bg-gold-950/40 dark:text-gold-300'
                                }`}
                              >
                                {tx.dealBasis === 'own_property' ? 'Own Property' : 'Commission'}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold text-slate-600 dark:text-slate-300">
                                {tx.category}
                              </span>
                            )}
                            {tx.dealKind && (
                              <span className="text-[10px] font-semibold text-slate-400">
                                {tx.dealKind}
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                              {tx.category}
                            </span>
                            {tx.group === 'payroll' && (
                              <span className="px-1.5 py-0.5 rounded bg-royal-50 text-royal-700 dark:bg-royal-900/40 dark:text-royal-300 text-[9px] font-extrabold uppercase">
                                Payroll
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 hidden lg:table-cell text-slate-500 truncate max-w-[200px]">
                        {mode === 'property' ? parties : staffName || tx.vendor || tx.paymentMode}
                      </td>
                      {mode === 'property' && (
                        <td className="px-4 py-3 hidden md:table-cell text-right tabular-nums whitespace-nowrap">
                          {tx.dealBasis === 'commission' && (tx.commissionAmount ?? 0) > 0 ? (
                            <div>
                              <span className="font-bold text-gold-600 dark:text-gold-400">
                                {formatINR(tx.commissionAmount ?? 0)}
                              </span>
                              {pendingComm > 0 ? (
                                <span className="block text-[10px] font-bold text-amber-600">
                                  Pend: {formatINR(pendingComm)}
                                </span>
                              ) : (
                                <span className="block text-[10px] font-semibold text-emerald-600">
                                  Received
                                </span>
                              )}
                            </div>
                          ) : tx.dealBasis === 'own_property' ? (
                            <span className="font-semibold text-sky-600 dark:text-sky-400">Own</span>
                          ) : (
                            '—'
                          )}
                        </td>
                      )}
                      <td
                        className={`px-4 py-3 text-right font-extrabold tabular-nums whitespace-nowrap ${
                          tx.amount === 0
                            ? 'text-amber-600 dark:text-amber-400'
                            : tx.direction === 'in'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {tx.amount === 0
                          ? 'Pending'
                          : `${tx.direction === 'in' ? '+' : '-'}${formatINR(tx.amount)}`}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(tx)}
                          aria-label={`Edit ${tx.title}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => onDeleteTransaction(tx.id)}
                            aria-label={`Delete ${tx.title}`}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Transaction Modal (Portal bottom-sheet / centered dialog) */}
      <DialogShell
        open={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? 'Edit Business Entry' : 'Record Business Entry'}
        subtitle={
          group === 'property'
            ? 'Track property movement, Given By / Taken By, own vs commission basis'
            : 'Record company expenses, inflows, or payroll entries'
        }
        icon={<Building2 className="h-4 w-4" />}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="biz-ledger-form"
              className="magnetic-btn min-h-[40px] px-5 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-bold"
            >
              {editing ? 'Save Changes' : 'Save Entry'}
            </button>
          </div>
        }
      >
        <form id="biz-ledger-form" onSubmit={handleSubmit} className="space-y-4">
          <datalist id="crm-leads-datalist">
            {leads.map((l) => (
              <option key={l.id} value={l.fullName} />
            ))}
          </datalist>

          {/* Direction & Group Toggle */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => handleDirectionChange('in')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold ${
                  direction === 'in' ? 'bg-emerald-600 text-white' : 'text-slate-500'
                }`}
              >
                Money In
              </button>
              <button
                type="button"
                onClick={() => handleDirectionChange('out')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold ${
                  direction === 'out' ? 'bg-rose-600 text-white' : 'text-slate-500'
                }`}
              >
                Money Out
              </button>
            </div>
            <select
              value={group}
              onChange={(e) => handleGroupChange(e.target.value as BusinessTxGroup)}
              aria-label="Entry group"
              disabled={permittedGroupOptions.length <= 1}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-bold disabled:opacity-70"
            >
              {permittedGroupOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {group === 'property' && (
            <div className="rounded-2xl border border-royal-200/80 dark:border-royal-800/60 bg-royal-50/35 dark:bg-royal-900/15 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-royal-700 dark:text-royal-300">
                  Property Deal Details
                </span>
                <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setDealBasis('commission')}
                    className={`px-3 py-1 rounded-lg transition ${
                      dealBasis === 'commission'
                        ? 'bg-gold-500 text-slate-950 shadow-sm'
                        : 'text-slate-500'
                    }`}
                  >
                    Commission-Based
                  </button>
                  <button
                    type="button"
                    onClick={() => setDealBasis('own_property')}
                    className={`px-3 py-1 rounded-lg transition ${
                      dealBasis === 'own_property'
                        ? 'bg-sky-600 text-white shadow-sm'
                        : 'text-slate-500'
                    }`}
                  >
                    Own Property
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    Property (Kaunsi Property)
                  </label>
                  <select
                    value={propertyId}
                    onChange={(e) => handlePropertyPick(e.target.value)}
                    className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold"
                  >
                    <option value="">General / Unlinked</option>
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                    <option value={MANUAL_PROP_VALUE}>+ Manual / Unlisted Property</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    Deal Kind
                  </label>
                  <select
                    value={dealKind}
                    onChange={(e) => setDealKind(e.target.value as PropertyDealKind)}
                    className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold"
                  >
                    {DEAL_KINDS.map((dk) => (
                      <option key={dk} value={dk}>
                        {dk}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {propertyId === MANUAL_PROP_VALUE && (
                <div>
                  <label className="block text-[11px] font-bold text-royal-600 mb-1">
                    Manual Property Name
                  </label>
                  <input
                    value={manualPropertyTitle}
                    onChange={(e) => setManualPropertyTitle(e.target.value)}
                    placeholder="e.g. Shop 4, Sindhu Bhavan Road"
                    className="w-full min-h-[38px] rounded-xl border border-royal-400 bg-white dark:bg-slate-900 px-3 text-xs font-semibold"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    Given By (Kisne Di — Owner/Seller)
                  </label>
                  <input
                    value={givenBy}
                    onChange={(e) => setGivenBy(e.target.value)}
                    placeholder="Owner / Seller / Landlord"
                    className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
                  />
                  <input
                    type="tel"
                    value={givenByPhone}
                    onChange={(e) => setGivenByPhone(e.target.value)}
                    placeholder="Phone (optional)"
                    className="mt-1.5 w-full min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-[11px] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    Taken By (Kisne Li — Buyer/Tenant)
                  </label>
                  <input
                    list="crm-leads-datalist"
                    value={takenBy}
                    onChange={(e) => handleTakenByChange(e.target.value)}
                    placeholder="Pick lead or type name"
                    className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
                  />
                  <input
                    type="tel"
                    value={takenByPhone}
                    onChange={(e) => setTakenByPhone(e.target.value)}
                    placeholder="Phone (optional)"
                    className="mt-1.5 w-full min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-[11px] tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  Total Deal Value (₹ INR — optional)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={dealValue}
                  onChange={(e) => setDealValue(e.target.value)}
                  placeholder="e.g. 10000000 (₹1 Cr)"
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-bold tabular-nums"
                />
              </div>

              {dealBasis === 'commission' && (
                <div className="rounded-xl bg-white dark:bg-slate-900 border border-gold-300/70 dark:border-gold-800/60 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-gold-700 dark:text-gold-400">
                      <Calculator className="h-3.5 w-3.5" />
                      Commission Calculator
                    </span>
                    <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => setCommissionType('percent')}
                        className={`px-2 py-1 rounded-md ${
                          commissionType === 'percent'
                            ? 'bg-royal-600 text-white'
                            : 'text-slate-500'
                        }`}
                      >
                        % of Deal
                      </button>
                      <button
                        type="button"
                        onClick={() => setCommissionType('fixed')}
                        className={`px-2 py-1 rounded-md ${
                          commissionType === 'fixed' ? 'bg-royal-600 text-white' : 'text-slate-500'
                        }`}
                      >
                        Fixed ₹
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={commissionRate}
                      onChange={(e) => setCommissionRate(e.target.value)}
                      placeholder={commissionType === 'percent' ? 'e.g. 2' : 'e.g. 150000'}
                      className="flex-1 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-bold tabular-nums"
                    />
                    <div className="text-xs font-extrabold text-gold-700 dark:text-gold-300 tabular-nums shrink-0">
                      My Commission: {formatINR(computedCommission)}
                    </div>
                    {computedCommission > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAmount(String(computedCommission));
                          setCommissionStatus('received');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-gold-500 hover:bg-gold-400 text-slate-950 text-[10px] font-extrabold shrink-0"
                      >
                        Use as Amount
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10px] font-bold">
                    <span className="text-slate-500 mr-1">Commission Status:</span>
                    {(
                      [
                        ['received', 'Received'],
                        ['partial', 'Partial'],
                        ['pending', 'Pending (₹0 now)'],
                      ] as const
                    ).map(([st, lbl]) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          setCommissionStatus(st);
                          if (st === 'pending' && !amount) setAmount('0');
                        }}
                        className={`px-2 py-1 rounded-md border transition ${
                          commissionStatus === st
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Category / Expense Type *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-semibold"
              >
                {availableCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                <option value={CUSTOM_OPTION_VALUE}>+ Other / Custom Type...</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Cash Amount (₹ INR){' '}
                {group === 'property' && dealBasis === 'commission' && commissionStatus === 'pending'
                  ? '(₹0 ok if Pending)'
                  : '*'}
              </label>
              <input
                required={
                  !(
                    group === 'property' &&
                    dealBasis === 'commission' &&
                    commissionStatus === 'pending'
                  )
                }
                type="number"
                min={0}
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 25000"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm font-extrabold tabular-nums"
              />
            </div>
          </div>

          {category === CUSTOM_OPTION_VALUE && (
            <div>
              <label className="block text-[11px] font-bold text-royal-600 mb-1">
                Custom Category Name * (saved for future use)
              </label>
              <input
                required
                autoFocus
                value={customCategoryInput}
                onChange={(e) => setCustomCategoryInput(e.target.value)}
                placeholder="e.g. Drone Video Shoot, Newspaper Ad, Water Cooler..."
                className="w-full min-h-[40px] rounded-xl border border-royal-400 bg-royal-50/40 dark:bg-royal-900/20 px-3 text-xs font-bold"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Title / Description *
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Skyview 4BHK brokerage"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">Date *</label>
              <input
                required
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-semibold tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {group !== 'property' && (
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  Vendor / Paid To (optional)
                </label>
                <input
                  value={vendor}
                  onChange={(e) => setVendor(e.target.value)}
                  placeholder="e.g. Meta India, Office Landlord"
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs"
                />
              </div>
            )}

            <div className={group === 'property' ? 'sm:col-span-2' : ''}>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Payment Mode
              </label>
              <div className="grid grid-cols-4 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                {PAYMENT_MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMode(m)}
                    className={`py-1.5 rounded-lg text-[11px] font-bold ${
                      paymentMode === m ? 'bg-royal-600 text-white' : 'text-slate-500'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              Notes / Invoice Ref (optional)
            </label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Receipt #, GST info, split details..."
              className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs"
            />
          </div>
        </form>
      </DialogShell>
    </div>
  );
}
