import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Coins,
  HandCoins,
  Landmark,
  Lock,
  Receipt,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  BusinessTransaction,
  LendingRecord,
  StaffAttendanceRecord,
  StaffPayrollProfile,
} from '../../types/workspace';
import { useAuth } from '../../context/AuthContext';
import { useCRM } from '../../context/CRMContext';
import {
  computeLendingSummary,
  computePendingCommission,
  formatMonthLabel,
  getCurrentMonthISO,
  loadAttendance,
  loadBusinessCustomCategories,
  loadBusinessTransactions,
  loadLendingRecords,
  loadPayrollProfiles,
  saveAttendance,
  saveBusinessCustomCategories,
  saveBusinessTransactions,
  saveLendingRecords,
  savePayrollProfiles,
} from '../../services/workspaceExtrasStore';
import { formatINR, getTodayISO } from '../../utils/formatters';
import { FinanceLedgerPane } from './FinanceLedgerPane';
import { LendingPane } from './LendingPane';
import { StaffAttendancePayrollPane } from './StaffAttendancePayrollPane';

type FinanceTab = 'property' | 'lending' | 'staff' | 'external';

export function FinanceView() {
  const { currentUser, canAccessFinanceTab, canBulkExport, canDeleteProperties } = useAuth();
  const { properties, leads, staff } = useCRM();
  const [todayISO] = useState(() => getTodayISO());

  const canProperty = canAccessFinanceTab('property');
  const canPropertyLending = canAccessFinanceTab('property_lending');
  const canMoneyLending = canAccessFinanceTab('money_lending');
  const canLending = canPropertyLending || canMoneyLending;
  const canStaff = canAccessFinanceTab('staff');
  const canExternal = canAccessFinanceTab('external');

  const allowedTabs = useMemo(() => {
    const list: Array<{ id: FinanceTab; label: string; icon: React.ReactNode }> = [];
    if (canProperty) {
      list.push({
        id: 'property',
        label: 'Property In / Out',
        icon: <Building2 className="h-4 w-4" />,
      });
    }
    if (canLending) {
      list.push({
        id: 'lending',
        label: 'Lending',
        icon: <HandCoins className="h-4 w-4" />,
      });
    }
    if (canStaff) {
      list.push({
        id: 'staff',
        label: 'Staff Payroll & Attendance',
        icon: <Users className="h-4 w-4" />,
      });
    }
    if (canExternal) {
      list.push({
        id: 'external',
        label: 'External & Other Expenses',
        icon: <Receipt className="h-4 w-4" />,
      });
    }
    return list;
  }, [canProperty, canLending, canStaff, canExternal]);

  const [tab, setTab] = useState<FinanceTab>(
    canProperty ? 'property' : canLending ? 'lending' : canStaff ? 'staff' : 'external'
  );
  const activeFinanceTab: FinanceTab | null = allowedTabs.some((t) => t.id === tab)
    ? tab
    : allowedTabs[0]?.id ?? null;
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthISO());
  const [allTime, setAllTime] = useState(false);
  const [transactions, setTransactions] = useState<BusinessTransaction[]>(() =>
    loadBusinessTransactions()
  );
  const [lendingRecords, setLendingRecords] = useState<LendingRecord[]>(() =>
    loadLendingRecords()
  );
  const [customCategories, setCustomCategories] = useState<string[]>(() =>
    loadBusinessCustomCategories()
  );
  const [attendance, setAttendance] = useState<StaffAttendanceRecord[]>(() => loadAttendance());
  const [payrollProfiles, setPayrollProfiles] = useState<StaffPayrollProfile[]>(() =>
    loadPayrollProfiles()
  );

  const persistTx = (next: BusinessTransaction[]) => {
    setTransactions(next);
    saveBusinessTransactions(next);
  };

  const handleSaveTx = (tx: BusinessTransaction, isEdit: boolean) => {
    persistTx(isEdit ? transactions.map((t) => (t.id === tx.id ? tx : t)) : [tx, ...transactions]);
  };

  const handleDeleteTx = (id: string) => {
    persistTx(transactions.filter((t) => t.id !== id));
  };

  const handleDeleteLedgerTxs = (ids: string[]) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    persistTx(transactions.filter((t) => !idSet.has(t.id)));
  };

  const handleSaveLending = (next: LendingRecord[]) => {
    setLendingRecords(next);
    saveLendingRecords(next);
  };

  const handleAddCustomCategory = (cat: string) => {
    const clean = cat.trim();
    if (!clean) return;
    if (customCategories.some((c) => c.toLowerCase() === clean.toLowerCase())) return;
    const next = [...customCategories, clean];
    setCustomCategories(next);
    saveBusinessCustomCategories(next);
  };

  const handleSaveAttendance = (next: StaffAttendanceRecord[]) => {
    setAttendance(next);
    saveAttendance(next);
  };

  const handleSavePayroll = (next: StaffPayrollProfile[]) => {
    setPayrollProfiles(next);
    savePayrollProfiles(next);
  };

  const kpis = useMemo(() => {
    const scopedTxs = transactions.filter((t) => {
      if (!allTime && !t.date.startsWith(selectedMonth)) return false;
      if (t.group === 'property') return canProperty;
      if (t.group === 'payroll') return canStaff;
      return canExternal;
    });
    let totalIn = 0;
    let totalOut = 0;
    let payrollOut = 0;
    let commissionEarned = 0;
    let pendingCommission = 0;
    for (const t of scopedTxs) {
      if (t.direction === 'in') totalIn += t.amount;
      else {
        totalOut += t.amount;
        if (t.group === 'payroll') payrollOut += t.amount;
      }
      if (t.group === 'property' && t.dealBasis === 'commission') {
        commissionEarned += Number(t.commissionAmount) || 0;
        pendingCommission += computePendingCommission(t);
      }
    }
    const activeStaff = staff.filter((s) => s.active);
    const presentToday = activeStaff.filter((m) =>
      attendance.some(
        (r) =>
          r.staffId === m.id &&
          r.date === todayISO &&
          (r.status === 'present' || r.status === 'half_day')
      )
    ).length;

    let lendingNet = 0;
    let activeLends = 0;
    for (const r of lendingRecords) {
      if (r.kind === 'property_lend' && !canPropertyLending) continue;
      if (r.kind !== 'property_lend' && !canMoneyLending) continue;
      const summary = computeLendingSummary(r, todayISO);
      if (r.kind === 'property_lend') {
        if (summary.derivedStatus === 'active' || summary.derivedStatus === 'overdue') {
          activeLends += 1;
        }
      } else if (r.kind === 'money_taken') {
        lendingNet -= summary.remaining;
      } else {
        lendingNet += summary.remaining;
      }
    }

    return {
      totalIn,
      totalOut,
      net: totalIn - totalOut,
      commissionEarned,
      pendingCommission,
      payrollOut,
      presentToday,
      staffTotal: activeStaff.length,
      lendingNet,
      activeLends,
    };
  }, [
    transactions,
    allTime,
    selectedMonth,
    canProperty,
    canStaff,
    canExternal,
    staff,
    attendance,
    todayISO,
    lendingRecords,
    canPropertyLending,
    canMoneyLending,
  ]);

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-royal-50 dark:bg-royal-900/40 text-royal-600 flex items-center justify-center shrink-0">
            <Landmark className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight leading-tight">
              Business Finance
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Property deals &amp; commissions, lending, staff payroll, and operating expenses ·{' '}
              <strong>{allTime ? 'All Time' : formatMonthLabel(selectedMonth)}</strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setAllTime(false)}
              className={`px-2.5 py-1.5 rounded-lg transition ${
                !allTime ? 'bg-royal-600 text-white shadow-sm' : 'text-slate-500'
              }`}
            >
              Month
            </button>
            <button
              type="button"
              onClick={() => setAllTime(true)}
              className={`px-2.5 py-1.5 rounded-lg transition ${
                allTime ? 'bg-royal-600 text-white shadow-sm' : 'text-slate-500'
              }`}
            >
              All Time
            </button>
          </div>
          {!allTime && (
            <input
              type="month"
              aria-label="Filter month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value || getCurrentMonthISO())}
              className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-bold tabular-nums"
            />
          )}
        </div>
      </div>

      {/* KPI Strip (scoped strictly to permitted sub-sections) */}
      {allowedTabs.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          {(canProperty || canExternal) && (
            <>
              <div className="card-luxury p-4 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
                  <span>Total In</span>
                  <ArrowDownLeft className="h-4 w-4 text-emerald-500" />
                </div>
                <p className="font-display text-lg sm:text-xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {formatINR(kpis.totalIn)}
                </p>
              </div>

              <div className="card-luxury p-4 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
                  <span>Total Out</span>
                  <ArrowUpRight className="h-4 w-4 text-rose-500" />
                </div>
                <p className="font-display text-lg sm:text-xl font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                  {formatINR(kpis.totalOut)}
                </p>
              </div>

              <div className="card-luxury p-4 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
                  <span>Net Profit</span>
                  <TrendingUp className="h-4 w-4 text-royal-600" />
                </div>
                <p
                  className={`font-display text-lg sm:text-xl font-extrabold tabular-nums ${
                    kpis.net >= 0 ? 'text-royal-600 dark:text-royal-400' : 'text-rose-600'
                  }`}
                >
                  {kpis.net >= 0 ? '' : '-'}
                  {formatINR(Math.abs(kpis.net))}
                </p>
              </div>
            </>
          )}

          {canProperty && (
            <div className="card-luxury p-4 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
                <span>Commission</span>
                <Coins className="h-4 w-4 text-gold-500" />
              </div>
              <p className="font-display text-lg sm:text-xl font-extrabold text-gold-600 dark:text-gold-400 tabular-nums">
                {formatINR(kpis.commissionEarned)}
              </p>
              <p className="text-[11px] text-slate-400 tabular-nums">
                {kpis.pendingCommission > 0
                  ? `Pending: ${formatINR(kpis.pendingCommission)}`
                  : allTime
                    ? 'All time earned'
                    : 'Earned this month'}
              </p>
            </div>
          )}

          {canLending && (
            <div className="card-luxury p-4 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
                <span>{canMoneyLending ? 'Lending Net' : 'Property Lends'}</span>
                <Wallet className="h-4 w-4 text-violet-500" />
              </div>
              <p
                className={`font-display text-lg sm:text-xl font-extrabold tabular-nums ${
                  canMoneyLending
                    ? kpis.lendingNet >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {canMoneyLending
                  ? `${kpis.lendingNet >= 0 ? '' : '-'}${formatINR(Math.abs(kpis.lendingNet))}`
                  : `${kpis.activeLends} active`}
              </p>
              <p className="text-[11px] text-slate-400">
                {canPropertyLending ? `${kpis.activeLends} prop active` : 'Recv − Payable'}
              </p>
            </div>
          )}

          {canStaff && (
            <div className="card-luxury p-4 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
                <span>Present Today</span>
                <Users className="h-4 w-4 text-sky-500" />
              </div>
              <p className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                {kpis.presentToday} / {kpis.staffTotal}
              </p>
              <p className="text-[11px] text-slate-400 tabular-nums">
                Payroll paid: {formatINR(kpis.payrollOut)}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Sub-Tabs */}
      {allowedTabs.length === 0 ? (
        <div role="status" className="card-luxury p-10 text-center space-y-2">
          <Lock className="h-8 w-8 mx-auto text-amber-500" />
          <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
            No Business Finance sub-sections enabled
          </p>
          <p className="text-xs text-slate-500">
            Ask your Admin to enable Property In &amp; Out, Lending, Staff Payroll, or External Expenses in Team &amp; Staff RBAC.
          </p>
        </div>
      ) : (
        <>
          <div className="flex overflow-x-auto no-scrollbar rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-1 gap-1 shadow-sm w-full sm:w-auto sm:inline-flex">
            {allowedTabs.map((item) => {
              const active = activeFinanceTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`shrink-0 whitespace-nowrap min-h-[36px] px-3.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition ${
                    active
                      ? 'bg-royal-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Active Sub-Tab */}
          {activeFinanceTab === 'property' && (
            <FinanceLedgerPane
              mode="property"
              selectedMonth={selectedMonth}
              allTime={allTime}
              transactions={transactions}
              properties={properties}
              leads={leads}
              staff={staff}
              customCategories={customCategories}
              canProperty={canProperty}
              canStaff={canStaff}
              canExternal={canExternal}
              canExport={canBulkExport}
              canDelete={canDeleteProperties}
              onAddCustomCategory={handleAddCustomCategory}
              onSaveTransaction={handleSaveTx}
              onDeleteTransaction={handleDeleteTx}
            />
          )}

          {activeFinanceTab === 'lending' && (
            <LendingPane
              canPropertyLending={canPropertyLending}
              canMoneyLending={canMoneyLending}
              canExport={canBulkExport}
              canDelete={canDeleteProperties}
              properties={properties}
              staffName={currentUser?.name || 'Agency'}
              records={lendingRecords}
              onSaveRecords={handleSaveLending}
              onPostLedgerTx={(tx) => handleSaveTx(tx, false)}
              onDeleteLedgerTxs={handleDeleteLedgerTxs}
            />
          )}

          {activeFinanceTab === 'staff' && (
            <StaffAttendancePayrollPane
              staff={staff}
              selectedMonth={selectedMonth}
              attendance={attendance}
              payrollProfiles={payrollProfiles}
              transactions={transactions}
              canExport={canBulkExport}
              canDelete={canDeleteProperties}
              onSaveAttendance={handleSaveAttendance}
              onSavePayrollProfiles={handleSavePayroll}
              onRecordPayout={(tx) => handleSaveTx(tx, false)}
              onDeletePayout={handleDeleteTx}
            />
          )}

          {activeFinanceTab === 'external' && (
            <FinanceLedgerPane
              mode="external"
              selectedMonth={selectedMonth}
              allTime={allTime}
              transactions={transactions}
              properties={properties}
              leads={leads}
              staff={staff}
              customCategories={customCategories}
              canProperty={canProperty}
              canStaff={canStaff}
              canExternal={canExternal}
              canExport={canBulkExport}
              canDelete={canDeleteProperties}
              onAddCustomCategory={handleAddCustomCategory}
              onSaveTransaction={handleSaveTx}
              onDeleteTransaction={handleDeleteTx}
            />
          )}
        </>
      )}
    </div>
  );
}
