import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  HandCoins,
  KeyRound,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type { Property } from '../../types/crm';
import type {
  BusinessTransaction,
  InterestType,
  LendingDerivedStatus,
  LendingKind,
  LendingRecord,
  LendingRepayment,
  LendingRepaymentType,
  LendingStoredStatus,
  PaymentMode,
} from '../../types/workspace';
import { computeLendingSummary, exportRowsToCsv } from '../../services/workspaceExtrasStore';
import { formatINR, getTodayISO } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';
import { DialogShell } from '../ui/DialogShell';

interface LendingPaneProps {
  canPropertyLending: boolean;
  canMoneyLending: boolean;
  canExport: boolean;
  canDelete: boolean;
  properties: Property[];
  staffName: string;
  records: LendingRecord[];
  onSaveRecords: (next: LendingRecord[]) => void;
  onPostLedgerTx: (tx: BusinessTransaction) => void;
  onDeleteLedgerTxs: (ids: string[]) => void;
}

const PAYMENT_MODES: PaymentMode[] = ['UPI', 'Bank', 'Cash', 'Card'];
const MANUAL_PROP = '__manual__';

const STATUS_BADGE: Record<LendingDerivedStatus, string> = {
  active: 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300',
  partial: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
  overdue: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300',
  settled: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  returned: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  closed: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};

const KIND_LABELS: Record<LendingKind, string> = {
  property_lend: 'Property Lending',
  money_taken: 'Money Taken (Borrowed)',
  money_outtake: 'Money Outtake (Given)',
};

const REPAYMENT_KIND_LABELS: Record<LendingRepaymentType, string> = {
  repayment: 'Repayment',
  collection: 'Collection',
  rent: 'Rent / Charge',
  deposit_received: 'Deposit Received',
  deposit_refund: 'Deposit Refund',
};

export function LendingPane({
  canPropertyLending,
  canMoneyLending,
  canExport,
  canDelete,
  properties,
  staffName,
  records,
  onSaveRecords,
  onPostLedgerTx,
  onDeleteLedgerTxs,
}: LendingPaneProps) {
  const { showToast } = useToast();
  const [todayISO] = useState(() => getTodayISO());

  const allowedKinds = useMemo<LendingKind[]>(() => {
    const list: LendingKind[] = [];
    if (canPropertyLending) list.push('property_lend');
    if (canMoneyLending) {
      list.push('money_taken');
      list.push('money_outtake');
    }
    return list;
  }, [canPropertyLending, canMoneyLending]);

  const [selectedKind, setSelectedKind] = useState<LendingKind>(
    canPropertyLending ? 'property_lend' : 'money_taken'
  );
  const activeKind: LendingKind = allowedKinds.includes(selectedKind)
    ? selectedKind
    : allowedKinds[0] ?? 'property_lend';

  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'overdue' | 'completed'>('all');
  const [search, setSearch] = useState('');
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<string[]>([]);

  // Add/Edit Lending Record Modal
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<LendingRecord | null>(null);
  const [kind, setKind] = useState<LendingKind>(activeKind);
  const [partyName, setPartyName] = useState('');
  const [partyPhone, setPartyPhone] = useState('');
  const [givenBy, setGivenBy] = useState('');
  const [propertyId, setPropertyId] = useState('');
  const [autoOwnerPropId, setAutoOwnerPropId] = useState<string | null>(null);
  const [manualPropertyTitle, setManualPropertyTitle] = useState('');
  const [purpose, setPurpose] = useState('');
  const [principalAmount, setPrincipalAmount] = useState('');
  const [periodicAmount, setPeriodicAmount] = useState('');
  const [interestType, setInterestType] = useState<InterestType>('none');
  const [interestRatePercent, setInterestRatePercent] = useState('');
  const [startDate, setStartDate] = useState(todayISO);
  const [dueDate, setDueDate] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('Bank');
  const [status, setStatus] = useState<LendingStoredStatus>('active');
  const [postInitialLedger, setPostInitialLedger] = useState(true);
  const [notes, setNotes] = useState('');

  // Repayment / Collection / Rent / Deposit Modal
  const [repayTarget, setRepayTarget] = useState<LendingRecord | null>(null);
  const [repayKind, setRepayKind] = useState<LendingRepaymentType>('repayment');
  const [repayAmount, setRepayAmount] = useState('');
  const [repayDate, setRepayDate] = useState(todayISO);
  const [repayMode, setRepayMode] = useState<PaymentMode>('UPI');
  const [repayNote, setRepayNote] = useState('');
  const [alsoPostLedger, setAlsoPostLedger] = useState(true);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<LendingRecord | null>(null);
  const [alsoDeleteLinkedTxs, setAlsoDeleteLinkedTxs] = useState(true);

  const kpis = useMemo(() => {
    let activePropertyCount = 0;
    let propertyDepositHeld = 0;
    let totalRentCollected = 0;
    let takenPayable = 0;
    let outtakeReceivable = 0;
    let overdueCount = 0;

    for (const r of records) {
      if (r.kind === 'property_lend' && !canPropertyLending) continue;
      if (r.kind !== 'property_lend' && !canMoneyLending) continue;
      const summary = computeLendingSummary(r, todayISO);
      if (summary.derivedStatus === 'overdue') overdueCount += 1;

      if (r.kind === 'property_lend') {
        totalRentCollected += summary.rentCollected;
        if (summary.derivedStatus === 'active' || summary.derivedStatus === 'overdue') {
          activePropertyCount += 1;
          propertyDepositHeld += summary.remaining;
        }
      } else if (r.kind === 'money_taken') {
        takenPayable += summary.remaining;
      } else if (r.kind === 'money_outtake') {
        outtakeReceivable += summary.remaining;
      }
    }
    return {
      activePropertyCount,
      propertyDepositHeld,
      totalRentCollected,
      takenPayable,
      outtakeReceivable,
      netMoney: outtakeReceivable - takenPayable,
      overdueCount,
    };
  }, [records, canPropertyLending, canMoneyLending, todayISO]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records
      .filter((r) => r.kind === activeKind)
      .map((r) => ({ record: r, summary: computeLendingSummary(r, todayISO) }))
      .filter(({ summary }) => {
        if (statusFilter === 'all') return true;
        if (statusFilter === 'active') {
          return summary.derivedStatus === 'active' || summary.derivedStatus === 'partial';
        }
        if (statusFilter === 'overdue') return summary.derivedStatus === 'overdue';
        return (
          summary.derivedStatus === 'settled' ||
          summary.derivedStatus === 'returned' ||
          summary.derivedStatus === 'closed'
        );
      })
      .filter(({ record }) => {
        if (!q) return true;
        const propName =
          properties.find((p) => p.id === record.propertyId)?.title ?? record.propertyTitle ?? '';
        return (
          record.partyName.toLowerCase().includes(q) ||
          (record.partyPhone ?? '').toLowerCase().includes(q) ||
          (record.givenBy ?? '').toLowerCase().includes(q) ||
          (record.purpose ?? '').toLowerCase().includes(q) ||
          propName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.record.startDate.localeCompare(a.record.startDate));
  }, [records, activeKind, statusFilter, search, properties, todayISO]);

  const openAdd = (targetKind: LendingKind) => {
    setEditing(null);
    setKind(targetKind);
    setPartyName('');
    setPartyPhone('');
    const firstProp = targetKind === 'property_lend' ? properties[0] : undefined;
    setGivenBy(firstProp?.ownerName || (targetKind === 'property_lend' ? staffName : ''));
    setPropertyId(firstProp?.id ?? (targetKind === 'property_lend' ? MANUAL_PROP : ''));
    setAutoOwnerPropId(firstProp?.id ?? null);
    setManualPropertyTitle('');
    setPurpose(
      targetKind === 'property_lend'
        ? 'Lease / Temporary Possession'
        : targetKind === 'money_taken'
          ? 'Working Capital / Hand Loan'
          : 'Client / Partner Advance'
    );
    setPrincipalAmount('');
    setPeriodicAmount('');
    setInterestType('none');
    setInterestRatePercent('');
    setStartDate(todayISO);
    setDueDate('');
    setPaymentMode('Bank');
    setStatus('active');
    setPostInitialLedger(targetKind !== 'property_lend');
    setNotes('');
    setShowModal(true);
  };

  const openEdit = (rec: LendingRecord) => {
    setEditing(rec);
    setKind(rec.kind);
    setPartyName(rec.partyName);
    setPartyPhone(rec.partyPhone ?? '');
    setGivenBy(rec.givenBy ?? '');
    setAutoOwnerPropId(null);
    if (rec.propertyId) {
      setPropertyId(rec.propertyId);
      setManualPropertyTitle('');
    } else if (rec.propertyTitle) {
      setPropertyId(MANUAL_PROP);
      setManualPropertyTitle(rec.propertyTitle);
    } else {
      setPropertyId('');
      setManualPropertyTitle('');
    }
    setPurpose(rec.purpose ?? '');
    setPrincipalAmount(String(rec.principalAmount || ''));
    setPeriodicAmount(rec.periodicAmount ? String(rec.periodicAmount) : '');
    setInterestType(rec.interestType || 'none');
    setInterestRatePercent(rec.interestRatePercent ? String(rec.interestRatePercent) : '');
    setStartDate(rec.startDate);
    setDueDate(rec.dueDate ?? '');
    setPaymentMode(rec.paymentMode);
    setStatus(rec.status);
    setPostInitialLedger(false);
    setNotes(rec.notes ?? '');
    setShowModal(true);
  };

  const handlePropertySelect = (nextId: string) => {
    const prevProp = autoOwnerPropId ? properties.find((p) => p.id === autoOwnerPropId) : undefined;
    setPropertyId(nextId);
    if (!nextId || nextId === MANUAL_PROP) {
      setAutoOwnerPropId(null);
      return;
    }
    const found = properties.find((p) => p.id === nextId);
    if (found && kind === 'property_lend') {
      if (!givenBy.trim() || (prevProp && givenBy === prevProp.ownerName)) {
        setGivenBy(found.ownerName || staffName);
      }
      setAutoOwnerPropId(found.id);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!partyName.trim()) {
      showToast('Party name is required', 'error');
      return;
    }
    if (dueDate && dueDate < startDate) {
      showToast('Invalid dates', 'error', 'Return / Due date cannot be earlier than Start date.');
      return;
    }

    const linkedProp =
      propertyId && propertyId !== MANUAL_PROP
        ? properties.find((p) => p.id === propertyId)
        : undefined;
    const resolvedTitle =
      propertyId === MANUAL_PROP ? manualPropertyTitle.trim() : linkedProp?.title;

    if (kind === 'property_lend' && !resolvedTitle) {
      showToast('Select a property', 'error', 'Choose a CRM property or enter a manual property name.');
      return;
    }

    const principal = Number(principalAmount || 0);
    if (kind !== 'property_lend' && (!Number.isFinite(principal) || principal <= 0)) {
      showToast('Enter a valid principal amount', 'error');
      return;
    }

    let initialTxId = editing?.initialTxId;
    const recId = editing?.id || `lend-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    if (!editing && postInitialLedger && principal > 0) {
      initialTxId = `btx-lend-init-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      if (kind === 'property_lend') {
        onPostLedgerTx({
          id: initialTxId,
          direction: 'in',
          group: 'property',
          category: 'Booking Token Received',
          title: `Security Deposit · ${resolvedTitle || partyName.trim()}`,
          amount: principal,
          date: startDate,
          propertyId: linkedProp?.id,
          propertyTitle: resolvedTitle || undefined,
          dealBasis: 'own_property',
          dealKind: 'Lease',
          givenBy: givenBy.trim() || undefined,
          takenBy: partyName.trim(),
          takenByPhone: partyPhone.trim() || undefined,
          paymentMode,
          notes: notes.trim() || `Initial deposit from Property Lending (${recId})`,
          createdAt: new Date().toISOString(),
        });
      } else if (kind === 'money_taken') {
        onPostLedgerTx({
          id: initialTxId,
          direction: 'in',
          group: 'external',
          category: 'Loan / Borrowing Taken',
          title: `Money Taken from ${partyName.trim()}`,
          amount: principal,
          date: startDate,
          vendor: partyName.trim(),
          paymentMode,
          notes: notes.trim() || `Principal borrowed (${recId})`,
          createdAt: new Date().toISOString(),
        });
      } else {
        onPostLedgerTx({
          id: initialTxId,
          direction: 'out',
          group: 'external',
          category: 'Loan / Outtake Given',
          title: `Money Outtake to ${partyName.trim()}`,
          amount: principal,
          date: startDate,
          vendor: partyName.trim(),
          paymentMode,
          notes: notes.trim() || `Principal lent out (${recId})`,
          createdAt: new Date().toISOString(),
        });
      }
    }

    const record: LendingRecord = {
      id: recId,
      kind,
      partyName: partyName.trim(),
      partyPhone: partyPhone.trim() || undefined,
      givenBy: kind === 'property_lend' ? givenBy.trim() || undefined : undefined,
      propertyId: linkedProp?.id,
      propertyTitle: resolvedTitle || undefined,
      purpose: purpose.trim() || undefined,
      principalAmount: Math.max(0, Number.isFinite(principal) ? principal : 0),
      periodicAmount:
        kind === 'property_lend' && Number(periodicAmount) > 0
          ? Number(periodicAmount)
          : undefined,
      interestType: kind === 'property_lend' ? 'none' : interestType,
      interestRatePercent:
        kind !== 'property_lend' && interestType !== 'none' && Number(interestRatePercent) > 0
          ? Number(interestRatePercent)
          : undefined,
      startDate,
      dueDate: dueDate || undefined,
      paymentMode,
      status,
      repayments: editing?.repayments ?? [],
      initialTxId,
      notes: notes.trim() || undefined,
      createdBy: editing?.createdBy || staffName,
      createdAt: editing?.createdAt || new Date().toISOString(),
    };

    const next = editing
      ? records.map((r) => (r.id === record.id ? record : r))
      : [record, ...records];
    onSaveRecords(next);
    setShowModal(false);
    setSelectedKind(kind);
    showToast(
      editing ? 'Lending Record Updated' : 'Lending Record Added',
      'success',
      `${record.partyName}${!editing && initialTxId ? ' (posted to ledger)' : ''}`
    );
  };

  const handleMarkReturned = (rec: LendingRecord) => {
    const nextStatus: LendingStoredStatus = rec.kind === 'property_lend' ? 'returned' : 'settled';
    onSaveRecords(records.map((r) => (r.id === rec.id ? { ...r, status: nextStatus } : r)));
    showToast(
      rec.kind === 'property_lend' ? 'Marked Returned' : 'Marked Settled',
      'success',
      rec.partyName
    );
  };

  const confirmDeleteRecord = () => {
    if (!deleteTarget) return;
    if (alsoDeleteLinkedTxs) {
      const txIds = [
        ...(deleteTarget.initialTxId ? [deleteTarget.initialTxId] : []),
        ...deleteTarget.repayments.flatMap((rep) => (rep.linkedTxId ? [rep.linkedTxId] : [])),
      ];
      if (txIds.length > 0) onDeleteLedgerTxs(txIds);
    }
    onSaveRecords(records.filter((r) => r.id !== deleteTarget.id));
    showToast('Record Deleted', 'info', deleteTarget.partyName);
    setDeleteTarget(null);
  };

  const handleDeleteRepayment = (rec: LendingRecord, rep: LendingRepayment) => {
    if (rep.linkedTxId) onDeleteLedgerTxs([rep.linkedTxId]);
    const next = records.map((r) => {
      if (r.id !== rec.id) return r;
      const updated: LendingRecord = {
        ...r,
        repayments: r.repayments.filter((x) => x.id !== rep.id),
      };
      if (updated.kind !== 'property_lend' && updated.status === 'settled') {
        const s = computeLendingSummary(updated, todayISO);
        if (s.remaining > 0) updated.status = 'active';
      }
      return updated;
    });
    onSaveRecords(next);
    showToast('Payment Removed', 'info', formatINR(rep.amount));
  };

  const openRepayModal = (rec: LendingRecord) => {
    const summary = computeLendingSummary(rec, todayISO);
    setRepayTarget(rec);
    if (rec.kind === 'property_lend') {
      setRepayKind('rent');
      setRepayAmount(rec.periodicAmount ? String(rec.periodicAmount) : '');
    } else if (rec.kind === 'money_taken') {
      setRepayKind('repayment');
      setRepayAmount(summary.remaining > 0 ? String(summary.remaining) : '');
    } else {
      setRepayKind('collection');
      setRepayAmount(summary.remaining > 0 ? String(summary.remaining) : '');
    }
    setRepayDate(todayISO);
    setRepayMode(rec.paymentMode);
    setRepayNote('');
    setAlsoPostLedger(true);
  };

  const repayTargetSummary = repayTarget ? computeLendingSummary(repayTarget, todayISO) : null;
  const repayNumeric = Number(repayAmount) || 0;
  const isOverpaying =
    repayTarget !== null &&
    repayTarget.kind !== 'property_lend' &&
    repayTargetSummary !== null &&
    repayNumeric > repayTargetSummary.remaining &&
    repayTargetSummary.remaining > 0;

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!repayTarget) return;
    const amt = Number(repayAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      showToast('Enter a valid amount', 'error');
      return;
    }

    let linkedTxId: string | undefined;
    if (alsoPostLedger) {
      linkedTxId = `btx-lend-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      if (repayTarget.kind === 'property_lend') {
        const isRefund = repayKind === 'deposit_refund';
        onPostLedgerTx({
          id: linkedTxId,
          direction: isRefund ? 'out' : 'in',
          group: 'property',
          category:
            repayKind === 'deposit_refund'
              ? 'Other Property Expense'
              : repayKind === 'deposit_received'
                ? 'Booking Token Received'
                : 'Lease / Rental Brokerage',
          title: `${REPAYMENT_KIND_LABELS[repayKind]} · ${repayTarget.propertyTitle || repayTarget.partyName}`,
          amount: amt,
          date: repayDate,
          propertyId: repayTarget.propertyId,
          propertyTitle: repayTarget.propertyTitle,
          dealBasis: 'own_property',
          dealKind: repayKind === 'rent' ? 'Rent' : 'Lease',
          givenBy: repayTarget.givenBy,
          takenBy: repayTarget.partyName,
          takenByPhone: repayTarget.partyPhone,
          paymentMode: repayMode,
          notes: repayNote.trim() || `Logged from Property Lending (${repayTarget.id})`,
          createdAt: new Date().toISOString(),
        });
      } else if (repayTarget.kind === 'money_taken') {
        onPostLedgerTx({
          id: linkedTxId,
          direction: 'out',
          group: 'external',
          category: 'Loan / Borrowing Repayment',
          title: `Repayment to ${repayTarget.partyName}`,
          amount: amt,
          date: repayDate,
          vendor: repayTarget.partyName,
          paymentMode: repayMode,
          notes: repayNote.trim() || 'Logged from Lending (Money Taken)',
          createdAt: new Date().toISOString(),
        });
      } else {
        onPostLedgerTx({
          id: linkedTxId,
          direction: 'in',
          group: 'external',
          category: 'Loan / Outtake Recovery',
          title: `Collection from ${repayTarget.partyName}`,
          amount: amt,
          date: repayDate,
          vendor: repayTarget.partyName,
          paymentMode: repayMode,
          notes: repayNote.trim() || 'Logged from Lending (Money Outtake)',
          createdAt: new Date().toISOString(),
        });
      }
    }

    const repayment: LendingRepayment = {
      id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      kind: repayKind,
      amount: amt,
      date: repayDate,
      paymentMode: repayMode,
      note: repayNote.trim() || undefined,
      linkedTxId,
    };

    const next = records.map((r) => {
      if (r.id !== repayTarget.id) return r;
      const updated: LendingRecord = { ...r, repayments: [repayment, ...r.repayments] };
      if (r.kind !== 'property_lend') {
        const s = computeLendingSummary(updated, todayISO);
        if (s.totalDue > 0 && s.remaining <= 0) updated.status = 'settled';
      }
      return updated;
    });
    onSaveRecords(next);
    setRepayTarget(null);
    showToast(
      `${REPAYMENT_KIND_LABELS[repayKind]} Saved`,
      'success',
      `${repayTarget.partyName} · ${formatINR(amt)}${alsoPostLedger ? ' (posted to ledger)' : ''}`
    );
  };

  const handleExport = () => {
    exportRowsToCsv(
      `protex-lending-${activeKind}-${todayISO}.csv`,
      [
        'Kind',
        'Party',
        'Phone',
        'Given By',
        'Property',
        'Purpose',
        'Principal / Deposit (INR)',
        'Rent Collected (INR)',
        'Deposit Refunded (INR)',
        'Interest Type',
        'Interest Rate (%)',
        'Total Due (INR)',
        'Settled / Collected (INR)',
        'Remaining (INR)',
        'Start Date',
        'Due / Return Date',
        'Status',
        'Notes',
      ],
      filtered.map(({ record: r, summary: s }) => [
        KIND_LABELS[r.kind],
        r.partyName,
        r.partyPhone ?? '',
        r.givenBy ?? '',
        properties.find((p) => p.id === r.propertyId)?.title ?? r.propertyTitle ?? '',
        r.purpose ?? '',
        s.principal,
        s.rentCollected,
        s.depositRefunded,
        r.interestType,
        r.interestRatePercent ?? 0,
        s.totalDue,
        s.totalSettled,
        s.remaining,
        r.startDate,
        r.dueDate ?? '',
        s.derivedStatus,
        r.notes ?? '',
      ])
    );
    showToast('CSV Exported', 'success', `${filtered.length} lending record(s)`);
  };

  const linkedCountForDelete = deleteTarget
    ? (deleteTarget.initialTxId ? 1 : 0) +
      deleteTarget.repayments.filter((x) => Boolean(x.linkedTxId)).length
    : 0;

  return (
    <div className="space-y-4">
      {/* KPI Cards scoped to permitted lending types */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {canPropertyLending && (
          <div className="card-luxury p-4 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
              <span>Active Property Lends</span>
              <KeyRound className="h-4 w-4 text-sky-600" />
            </div>
            <p className="font-display text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {kpis.activePropertyCount}
            </p>
            <p className="text-[11px] text-slate-400 tabular-nums">
              Deposits: {formatINR(kpis.propertyDepositHeld)} · Rent: {formatINR(kpis.totalRentCollected)}
            </p>
          </div>
        )}

        {canMoneyLending && (
          <>
            <div className="card-luxury p-4 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
                <span>Taken (Payable)</span>
                <ArrowDownLeft className="h-4 w-4 text-rose-500" />
              </div>
              <p className="font-display text-xl font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                {formatINR(kpis.takenPayable)}
              </p>
              <p className="text-[11px] text-slate-400">Kis se paise liye</p>
            </div>

            <div className="card-luxury p-4 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
                <span>Outtake (Receivable)</span>
                <ArrowUpRight className="h-4 w-4 text-emerald-500" />
              </div>
              <p className="font-display text-xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {formatINR(kpis.outtakeReceivable)}
              </p>
              <p className="text-[11px] text-slate-400">Kisko bahar diye</p>
            </div>

            <div className="card-luxury p-4 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
                <span>Net Position</span>
                <Wallet className="h-4 w-4 text-royal-600" />
              </div>
              <p
                className={`font-display text-xl font-extrabold tabular-nums ${
                  kpis.netMoney >= 0 ? 'text-royal-600 dark:text-royal-400' : 'text-rose-600'
                }`}
              >
                {kpis.netMoney >= 0 ? '' : '-'}
                {formatINR(Math.abs(kpis.netMoney))}
              </p>
              {kpis.overdueCount > 0 ? (
                <p className="text-[11px] font-semibold text-rose-500 inline-flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" />
                  {kpis.overdueCount} overdue
                </p>
              ) : (
                <p className="text-[11px] text-slate-400">Receivable − Payable</p>
              )}
            </div>
          </>
        )}
      </div>

      {/* Sub-view Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        <div className="flex overflow-x-auto no-scrollbar rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 gap-1 w-full md:w-auto">
          {allowedKinds.map((k) => {
            const active = activeKind === k;
            return (
              <button
                key={k}
                type="button"
                onClick={() => setSelectedKind(k)}
                className={`shrink-0 whitespace-nowrap min-h-[36px] px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition ${
                  active
                    ? 'bg-royal-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {k === 'property_lend' ? (
                  <KeyRound className="h-3.5 w-3.5" />
                ) : (
                  <HandCoins className="h-3.5 w-3.5" />
                )}
                <span>{KIND_LABELS[k]}</span>
              </button>
            );
          })}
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
            onClick={() => openAdd(activeKind)}
            className="h-9 px-3.5 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="h-3.5 w-3.5" />
            {activeKind === 'property_lend'
              ? 'Lend Property'
              : activeKind === 'money_taken'
                ? 'Add Money Taken'
                : 'Add Money Outtake'}
          </button>
        </div>
      </div>

      {/* Filter & Search Row */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1">
          {(
            [
              ['all', 'All'],
              ['active', 'Active'],
              ['overdue', 'Overdue'],
              ['completed', activeKind === 'property_lend' ? 'Returned' : 'Settled'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStatusFilter(id)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                statusFilter === id
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'text-slate-500'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Search lending records"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search party, property, purpose..."
            className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 text-xs outline-none focus:border-royal-600"
          />
        </div>
      </div>

      {/* Records List */}
      {filtered.length === 0 ? (
        <div role="status" className="card-luxury p-10 text-center space-y-2">
          <HandCoins className="h-8 w-8 mx-auto text-slate-400" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
            No {KIND_LABELS[activeKind].toLowerCase()} records yet
          </p>
          <p className="text-xs text-slate-500">
            {activeKind === 'property_lend'
              ? 'Track which property you handed over, to whom, deposit, monthly rent & return date.'
              : activeKind === 'money_taken'
                ? 'Track money borrowed (kis se paise liye), interest terms & partial repayments.'
                : 'Track money lent out (kisko bahar diye), due dates & collections.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {filtered.map(({ record: r, summary: s }) => {
            const propLabel =
              properties.find((p) => p.id === r.propertyId)?.title ?? r.propertyTitle;
            const isCompleted =
              s.derivedStatus === 'returned' ||
              s.derivedStatus === 'settled' ||
              s.derivedStatus === 'closed';
            const pct =
              s.totalDue > 0 ? Math.min(100, Math.round((s.totalSettled / s.totalDue) * 100)) : 0;
            const expanded = expandedHistoryIds.includes(r.id);
            const shownPayments = expanded ? r.repayments : r.repayments.slice(0, 2);

            return (
              <div key={r.id} className="card-luxury p-4 space-y-3 flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="font-display font-extrabold text-sm text-slate-900 dark:text-white truncate">
                        {r.kind === 'property_lend' ? propLabel || r.partyName : r.partyName}
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${STATUS_BADGE[s.derivedStatus]}`}
                      >
                        {s.derivedStatus}
                      </span>
                      {r.status === 'settled' && s.remaining > 0 && (
                        <span className="text-[10px] font-semibold text-amber-600">
                          (closed early)
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {r.kind === 'property_lend' ? (
                        <>
                          {r.givenBy ? <strong>{r.givenBy}</strong> : 'Agency'} →{' '}
                          <strong>{r.partyName}</strong>
                          {r.partyPhone ? ` (${r.partyPhone})` : ''}
                        </>
                      ) : (
                        <>
                          {r.partyPhone || 'No phone'}
                          {propLabel ? ` · ${propLabel}` : ''}
                        </>
                      )}
                    </p>
                    {r.purpose && (
                      <p className="text-[11px] text-slate-400 mt-0.5">{r.purpose}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(r)}
                      aria-label={`Edit ${r.partyName}`}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => {
                          setAlsoDeleteLinkedTxs(true);
                          setDeleteTarget(r);
                        }}
                        aria-label={`Delete ${r.partyName}`}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Amounts Row */}
                {r.kind === 'property_lend' ? (
                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-xs tabular-nums">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Deposit Held
                      </span>
                      <span className="font-extrabold text-slate-900 dark:text-white">
                        {formatINR(s.remaining)}
                      </span>
                      {s.depositRefunded > 0 && (
                        <span className="block text-[10px] text-slate-400">
                          Ref: {formatINR(s.depositRefunded)}
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Monthly Rent
                      </span>
                      <span className="font-extrabold text-sky-600 dark:text-sky-400">
                        {r.periodicAmount ? formatINR(r.periodicAmount) : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Rent Collected
                      </span>
                      <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                        {formatINR(s.rentCollected)}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-xs tabular-nums">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Principal
                      </span>
                      <span className="font-extrabold text-slate-900 dark:text-white">
                        {formatINR(s.principal)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        {r.interestType !== 'none' ? 'Total Due' : 'Settled'}
                      </span>
                      <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                        {r.interestType !== 'none'
                          ? formatINR(s.totalDue)
                          : formatINR(s.totalSettled)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Remaining
                      </span>
                      <span
                        className={`font-extrabold ${
                          s.remaining > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600'
                        }`}
                      >
                        {formatINR(s.remaining)}
                      </span>
                      {s.overpaidAmount > 0 && (
                        <span className="block text-[10px] font-bold text-amber-600">
                          Overpaid: {formatINR(s.overpaidAmount)}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Progress bar for money lending */}
                {r.kind !== 'property_lend' && s.totalDue > 0 && (
                  <div className="space-y-1">
                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[10px] font-semibold text-slate-400 tabular-nums">
                      <span>
                        {r.interestType === 'none'
                          ? 'Interest-free'
                          : `${r.interestRatePercent ?? 0}% ${r.interestType === 'annual' ? 'p.a.' : 'flat'} (+${formatINR(s.interestAmount)})`}
                      </span>
                      <span>
                        Paid {formatINR(s.totalSettled)} ({pct}%)
                      </span>
                    </div>
                  </div>
                )}

                {/* Dates */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 tabular-nums">
                  <span>Start: {r.startDate}</span>
                  <span>
                    {r.dueDate
                      ? `${r.kind === 'property_lend' ? 'Return' : 'Due'}: ${r.dueDate}`
                      : 'No due date'}
                  </span>
                </div>

                {/* Expandable Payment History */}
                {r.repayments.length > 0 && (
                  <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 text-[11px]">
                      {shownPayments.map((rep) => (
                        <div
                          key={rep.id}
                          className="px-2.5 py-1.5 flex items-center justify-between gap-2"
                        >
                          <span className="text-slate-500 truncate">
                            {rep.date} ·{' '}
                            <strong className="text-slate-700 dark:text-slate-200">
                              {REPAYMENT_KIND_LABELS[rep.kind || (r.kind === 'property_lend' ? 'rent' : r.kind === 'money_taken' ? 'repayment' : 'collection')]}
                            </strong>{' '}
                            · {rep.paymentMode}
                            {rep.note ? ` · ${rep.note}` : ''}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`font-bold tabular-nums ${
                                rep.kind === 'deposit_refund'
                                  ? 'text-rose-600'
                                  : 'text-emerald-600'
                              }`}
                            >
                              {rep.kind === 'deposit_refund' ? '-' : '+'}
                              {formatINR(rep.amount)}
                            </span>
                            {canDelete && (
                              <button
                                type="button"
                                aria-label="Remove payment entry"
                                onClick={() => handleDeleteRepayment(r, rep)}
                                className="p-0.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                    {r.repayments.length > 2 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedHistoryIds((prev) =>
                            prev.includes(r.id) ? prev.filter((x) => x !== r.id) : [...prev, r.id]
                          )
                        }
                        className="w-full py-1.5 bg-slate-50 dark:bg-slate-800/60 text-[10px] font-bold text-royal-600 inline-flex items-center justify-center gap-1"
                      >
                        {expanded ? (
                          <>
                            Show Less <ChevronUp className="h-3 w-3" />
                          </>
                        ) : (
                          <>
                            Show All {r.repayments.length} Payments <ChevronDown className="h-3 w-3" />
                          </>
                        )}
                      </button>
                    )}
                  </div>
                )}

                {r.notes && (
                  <p className="text-[11px] text-slate-500 border-l-2 border-slate-300 dark:border-slate-700 pl-2">
                    {r.notes}
                  </p>
                )}

                {/* Action Footer */}
                <div className="mt-auto pt-2 flex flex-wrap gap-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => openRepayModal(r)}
                    className="flex-1 min-h-[36px] px-3 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {r.kind === 'property_lend'
                      ? 'Log Rent / Deposit'
                      : r.kind === 'money_taken'
                        ? 'Record Repayment'
                        : 'Record Collection'}
                  </button>
                  {!isCompleted && (
                    <button
                      type="button"
                      onClick={() => handleMarkReturned(r)}
                      className="min-h-[36px] px-3 rounded-xl border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {r.kind === 'property_lend' ? 'Mark Returned' : 'Mark Settled'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Lending Modal */}
      <DialogShell
        open={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? `Edit ${KIND_LABELS[kind]}` : `New ${KIND_LABELS[kind]}`}
        subtitle={
          kind === 'property_lend'
            ? 'Record property handover, deposit, optional rent & return date'
            : kind === 'money_taken'
              ? 'Record borrowed funds (kis se paise liye) & repayment schedule'
              : 'Record funds given out (kisko bahar diye) & due date'
        }
        icon={
          kind === 'property_lend' ? (
            <KeyRound className="h-4 w-4" />
          ) : (
            <HandCoins className="h-4 w-4" />
          )
        }
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="lending-record-form"
              className="magnetic-btn min-h-[40px] px-5 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-bold"
            >
              {editing ? 'Save Changes' : 'Save Record'}
            </button>
          </div>
        }
      >
        <form id="lending-record-form" onSubmit={handleSave} className="space-y-4 text-xs">
          {/* Kind Switcher */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            {allowedKinds.map((k) => (
              <button
                key={k}
                type="button"
                disabled={Boolean(editing)}
                onClick={() => setKind(k)}
                className={`py-2 px-2 rounded-lg font-bold transition disabled:opacity-60 ${
                  kind === k
                    ? 'bg-white dark:bg-slate-900 text-royal-600 dark:text-royal-300 shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                {k === 'property_lend'
                  ? 'Property Lend'
                  : k === 'money_taken'
                    ? 'Money Taken'
                    : 'Money Outtake'}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                {kind === 'property_lend'
                  ? 'Lent To (Party / Tenant Name) *'
                  : kind === 'money_taken'
                    ? 'Lender Name (Kis se liya) *'
                    : 'Borrower Name (Kisko diya) *'}
              </label>
              <input
                required
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                placeholder="Full name or firm"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Phone Number (Optional)
              </label>
              <input
                type="tel"
                value={partyPhone}
                onChange={(e) => setPartyPhone(e.target.value)}
                placeholder="+91 98250 XXXXX"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 tabular-nums"
              />
            </div>
          </div>

          {kind === 'property_lend' && (
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Given By (Owner / Agency)
              </label>
              <input
                value={givenBy}
                onChange={(e) => setGivenBy(e.target.value)}
                placeholder="e.g. Agency / Owner name"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                {kind === 'property_lend' ? 'Property *' : 'Linked Property (Optional)'}
              </label>
              <select
                value={propertyId}
                onChange={(e) => handlePropertySelect(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-semibold"
              >
                <option value="">None / General</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
                <option value={MANUAL_PROP}>+ Manual / Unlisted Property</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Purpose / Terms
              </label>
              <input
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="Lease, Temporary Use, Hand Loan..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3"
              />
            </div>
          </div>

          {propertyId === MANUAL_PROP && (
            <div>
              <label className="block text-[11px] font-bold text-royal-600 mb-1">
                Property Name *
              </label>
              <input
                required
                value={manualPropertyTitle}
                onChange={(e) => setManualPropertyTitle(e.target.value)}
                placeholder="e.g. Plot 14, Satellite Road"
                className="w-full min-h-[40px] rounded-xl border border-royal-400 bg-royal-50/40 dark:bg-royal-900/20 px-3 font-semibold"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                {kind === 'property_lend' ? 'Security Deposit (₹ INR)' : 'Principal Amount (₹ INR) *'}
              </label>
              <input
                required={kind !== 'property_lend'}
                type="number"
                min={0}
                step="any"
                value={principalAmount}
                onChange={(e) => setPrincipalAmount(e.target.value)}
                placeholder="e.g. 200000"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm font-extrabold tabular-nums"
              />
            </div>
            {kind === 'property_lend' ? (
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  Monthly Rent / Charge (Optional)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={periodicAmount}
                  onChange={(e) => setPeriodicAmount(e.target.value)}
                  placeholder="e.g. 35000"
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 tabular-nums"
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    Interest Type
                  </label>
                  <select
                    value={interestType}
                    onChange={(e) => setInterestType(e.target.value as InterestType)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 font-semibold"
                  >
                    <option value="none">None (0%)</option>
                    <option value="flat">Flat %</option>
                    <option value="annual">Annual % p.a.</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    Rate (%)
                  </label>
                  <input
                    disabled={interestType === 'none'}
                    type="number"
                    min={0}
                    step="0.1"
                    value={interestRatePercent}
                    onChange={(e) => setInterestRatePercent(e.target.value)}
                    placeholder="0"
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 tabular-nums disabled:opacity-45"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Start Date *
              </label>
              <input
                required
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                {kind === 'property_lend' ? 'Return Date' : 'Due Date'}
              </label>
              <input
                type="date"
                value={dueDate}
                min={startDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as LendingStoredStatus)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-semibold"
              >
                <option value="active">Active</option>
                {kind === 'property_lend' ? (
                  <option value="returned">Returned</option>
                ) : (
                  <option value="settled">Settled</option>
                )}
                <option value="closed">Closed</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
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
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">Notes</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Agreement ref, cheque #, terms..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3"
              />
            </div>
          </div>

          {!editing && (
            <label className="flex items-start gap-2.5 cursor-pointer pt-1 text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={postInitialLedger}
                onChange={(e) => setPostInitialLedger(e.target.checked)}
                className="h-4 w-4 mt-0.5 accent-emerald-600 rounded shrink-0"
              />
              <span>
                Also post initial{' '}
                <strong>
                  {kind === 'property_lend'
                    ? 'Security Deposit (Property In)'
                    : kind === 'money_taken'
                      ? 'Borrowed Cash (Money In)'
                      : 'Outtake Cash (Money Out)'}
                </strong>{' '}
                to Business Finance ledger (if amount &gt; ₹0)
              </span>
            </label>
          )}
        </form>
      </DialogShell>

      {/* Repayment / Collection / Rent / Deposit Log Modal */}
      <DialogShell
        open={Boolean(repayTarget)}
        onClose={() => setRepayTarget(null)}
        maxWidthClass="max-w-md"
        title={
          repayTarget?.kind === 'property_lend'
            ? 'Log Property Lend Payment'
            : repayTarget?.kind === 'money_taken'
              ? 'Record Repayment (Out)'
              : 'Record Collection (In)'
        }
        subtitle={
          repayTarget
            ? `Party: ${repayTarget.partyName}${
                repayTarget.kind !== 'property_lend' && repayTargetSummary
                  ? ` · Remaining: ${formatINR(repayTargetSummary.remaining)}`
                  : ''
              }`
            : undefined
        }
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRepayTarget(null)}
              className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="lending-repay-form"
              className="magnetic-btn min-h-[40px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
            >
              Save Payment
            </button>
          </div>
        }
      >
        <form id="lending-repay-form" onSubmit={handleRecordPayment} className="space-y-3.5 text-xs">
          {repayTarget?.kind === 'property_lend' && (
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Payment Type
              </label>
              <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-[11px] font-bold">
                {(
                  [
                    ['rent', 'Rent / Charge'],
                    ['deposit_received', 'Extra Deposit'],
                    ['deposit_refund', 'Deposit Refund'],
                  ] as const
                ).map(([id, lbl]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setRepayKind(id)}
                    className={`py-1.5 rounded-lg transition ${
                      repayKind === id
                        ? 'bg-royal-600 text-white shadow-sm'
                        : 'text-slate-500'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                Rent is tracked separately and never reduces the Security Deposit balance.
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Amount (₹ INR) *
              </label>
              <input
                required
                type="number"
                min={1}
                step="any"
                value={repayAmount}
                onChange={(e) => setRepayAmount(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm font-extrabold tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">Date *</label>
              <input
                required
                type="date"
                value={repayDate}
                onChange={(e) => setRepayDate(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 tabular-nums"
              />
            </div>
          </div>

          {isOverpaying && (
            <p className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-3 py-2 text-[11px] font-medium text-amber-800 dark:text-amber-300">
              Entered amount exceeds remaining balance by{' '}
              <strong>{formatINR(repayNumeric - (repayTargetSummary?.remaining ?? 0))}</strong>{' '}
              (will be recorded as overpaid / penalty).
            </p>
          )}

          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">Payment Mode</label>
            <div className="grid grid-cols-4 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              {PAYMENT_MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setRepayMode(m)}
                  className={`py-1.5 rounded-lg text-[11px] font-bold ${
                    repayMode === m ? 'bg-royal-600 text-white' : 'text-slate-500'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">Note (Optional)</label>
            <input
              value={repayNote}
              onChange={(e) => setRepayNote(e.target.value)}
              placeholder="UTR / Cheque / Month..."
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3"
            />
          </div>

          <label className="flex items-start gap-2.5 cursor-pointer pt-1 text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={alsoPostLedger}
              onChange={(e) => setAlsoPostLedger(e.target.checked)}
              className="h-4 w-4 mt-0.5 accent-emerald-600 rounded shrink-0"
            />
            <span>
              Also post this entry to Business Finance ledger (
              {repayTarget?.kind === 'money_taken' || repayKind === 'deposit_refund'
                ? 'Money Out'
                : 'Money In'}
              )
            </span>
          </label>
        </form>
      </DialogShell>

      {/* Delete Confirmation Modal */}
      <DialogShell
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        maxWidthClass="max-w-sm"
        title="Delete Lending Record?"
        subtitle={deleteTarget?.partyName}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="min-h-[38px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirmDeleteRecord}
              className="min-h-[38px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
            >
              Delete
            </button>
          </div>
        }
      >
        <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
          <p>
            This permanently removes the lending record and its {deleteTarget?.repayments.length ?? 0}{' '}
            payment log entries.
          </p>
          {linkedCountForDelete > 0 && (
            <label className="flex items-start gap-2.5 cursor-pointer rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3">
              <input
                type="checkbox"
                checked={alsoDeleteLinkedTxs}
                onChange={(e) => setAlsoDeleteLinkedTxs(e.target.checked)}
                className="h-4 w-4 mt-0.5 accent-rose-600 rounded shrink-0"
              />
              <span>
                Also remove <strong>{linkedCountForDelete}</strong> linked ledger transaction(s) from Business Finance
              </span>
            </label>
          )}
        </div>
      </DialogShell>
    </div>
  );
}
