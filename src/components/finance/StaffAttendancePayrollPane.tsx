import { useMemo, useState } from 'react';
import {
  Banknote,
  CalendarCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCcw,
  Trash2,
  Users,
} from 'lucide-react';
import type { StaffMember } from '../../types/crm';
import type {
  AttendanceStatus,
  BusinessTransaction,
  PaymentMode,
  StaffAttendanceRecord,
  StaffPayrollProfile,
} from '../../types/workspace';
import {
  BUSINESS_PAYROLL_CATEGORIES,
  exportRowsToCsv,
  getDaysInMonth,
} from '../../services/workspaceExtrasStore';
import { formatINR, getTodayISO } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';
import { DialogShell } from '../ui/DialogShell';

interface StaffAttendancePayrollPaneProps {
  staff: StaffMember[];
  selectedMonth: string;
  attendance: StaffAttendanceRecord[];
  payrollProfiles: StaffPayrollProfile[];
  transactions: BusinessTransaction[];
  canExport?: boolean;
  canDelete?: boolean;
  onSaveAttendance: (next: StaffAttendanceRecord[]) => void;
  onSavePayrollProfiles: (next: StaffPayrollProfile[]) => void;
  onRecordPayout: (tx: BusinessTransaction) => void;
  onDeletePayout: (txId: string) => void;
}

const STATUS_META: Record<
  AttendanceStatus,
  { short: string; label: string; active: string }
> = {
  present: { short: 'P', label: 'Present', active: 'bg-emerald-600 text-white border-emerald-600' },
  absent: { short: 'A', label: 'Absent', active: 'bg-rose-600 text-white border-rose-600' },
  half_day: { short: 'H', label: 'Half-Day', active: 'bg-amber-500 text-slate-950 border-amber-500' },
  leave: { short: 'L', label: 'Paid Leave', active: 'bg-sky-600 text-white border-sky-600' },
};

export function StaffAttendancePayrollPane({
  staff,
  selectedMonth,
  attendance,
  payrollProfiles,
  transactions,
  canExport = true,
  canDelete = true,
  onSaveAttendance,
  onSavePayrollProfiles,
  onRecordPayout,
  onDeletePayout,
}: StaffAttendancePayrollPaneProps) {
  const { showToast, celebrateDone } = useToast();
  const [todayISO] = useState(() => getTodayISO());
  const daysInMonth = getDaysInMonth(selectedMonth);

  // Derived date ALWAYS locked to selectedMonth (no useEffect cascade!)
  const [manualDate, setManualDate] = useState<string | null>(null);
  const selectedDate = useMemo(() => {
    if (manualDate && manualDate.startsWith(selectedMonth)) return manualDate;
    return todayISO.startsWith(selectedMonth) ? todayISO : `${selectedMonth}-01`;
  }, [manualDate, selectedMonth, todayISO]);

  const [payoutTarget, setPayoutTarget] = useState<{
    member: StaffMember;
    prorated: number;
    full: number;
    balance: number;
  } | null>(null);
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutCategory, setPayoutCategory] = useState(BUSINESS_PAYROLL_CATEGORIES[0]);
  const [payoutDate, setPayoutDate] = useState(todayISO);
  const [payoutMode, setPayoutMode] = useState<PaymentMode>('Bank');
  const [payoutNote, setPayoutNote] = useState('');

  const activeStaff = useMemo(() => staff.filter((s) => s.active), [staff]);

  const stepDay = (delta: number) => {
    const dayNum = Number(selectedDate.slice(8, 10)) || 1;
    const nextDay = Math.min(daysInMonth, Math.max(1, dayNum + delta));
    setManualDate(`${selectedMonth}-${String(nextDay).padStart(2, '0')}`);
  };

  const setSalary = (staffId: string, salary: number) => {
    const clean = Math.max(0, Number.isFinite(salary) ? salary : 0);
    const exists = payrollProfiles.some((p) => p.staffId === staffId);
    const next = exists
      ? payrollProfiles.map((p) => (p.staffId === staffId ? { ...p, monthlySalary: clean } : p))
      : [...payrollProfiles, { staffId, monthlySalary: clean, payCycleDay: 5 }];
    onSavePayrollProfiles(next);
  };

  const getAttendanceStatus = (staffId: string, date: string): AttendanceStatus | undefined =>
    attendance.find((r) => r.staffId === staffId && r.date === date)?.status;

  const markStatus = (staffId: string, status: AttendanceStatus) => {
    const filtered = attendance.filter(
      (r) => !(r.staffId === staffId && r.date === selectedDate)
    );
    onSaveAttendance([...filtered, { staffId, date: selectedDate, status }]);
  };

  const clearStatus = (staffId: string) => {
    onSaveAttendance(
      attendance.filter((r) => !(r.staffId === staffId && r.date === selectedDate))
    );
  };

  const markAllPresent = () => {
    const filtered = attendance.filter((r) => r.date !== selectedDate);
    const added: StaffAttendanceRecord[] = activeStaff.map((m) => ({
      staffId: m.id,
      date: selectedDate,
      status: 'present',
    }));
    onSaveAttendance([...filtered, ...added]);
    showToast('All Staff Marked Present', 'success', selectedDate);
  };

  const dayCounts = useMemo(() => {
    let p = 0;
    let a = 0;
    let h = 0;
    let l = 0;
    for (const m of activeStaff) {
      const st = attendance.find((r) => r.staffId === m.id && r.date === selectedDate)?.status;
      if (st === 'present') p += 1;
      else if (st === 'absent') a += 1;
      else if (st === 'half_day') h += 1;
      else if (st === 'leave') l += 1;
    }
    const unmarked = Math.max(0, activeStaff.length - (p + a + h + l));
    return { p, a, h, l, unmarked };
  }, [activeStaff, attendance, selectedDate]);

  const monthPayouts = useMemo(
    () =>
      transactions
        .filter(
          (t) =>
            t.group === 'payroll' &&
            t.direction === 'out' &&
            t.date.startsWith(selectedMonth)
        )
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [transactions, selectedMonth]
  );

  const summaryRows = useMemo(
    () =>
      activeStaff.map((member) => {
        const monthRecs = attendance.filter(
          (r) => r.staffId === member.id && r.date.startsWith(selectedMonth)
        );
        let present = 0;
        let absent = 0;
        let halfDay = 0;
        let leave = 0;
        for (const r of monthRecs) {
          if (r.status === 'present') present += 1;
          else if (r.status === 'absent') absent += 1;
          else if (r.status === 'half_day') halfDay += 1;
          else if (r.status === 'leave') leave += 1;
        }
        const markedDays = present + absent + halfDay + leave;
        const salary = payrollProfiles.find((p) => p.staffId === member.id)?.monthlySalary ?? 0;
        const payableDays = present + leave + halfDay * 0.5;
        const proratedEarned =
          salary > 0 ? Math.round((salary / daysInMonth) * payableDays) : 0;
        // Clear formula: if at least 1 day is marked, use exact proratedEarned (even if ₹0 due to absences!).
        // If 0 days are marked yet, estimate from full monthly salary so Balance stays useful.
        const effectiveEarned = markedDays > 0 ? proratedEarned : salary;
        const paidThisMonth = monthPayouts
          .filter((t) => t.staffId === member.id)
          .reduce((sum, t) => sum + t.amount, 0);
        const balance = Math.max(0, effectiveEarned - paidThisMonth);
        return {
          member,
          salary,
          markedDays,
          present,
          absent,
          halfDay,
          leave,
          proratedEarned,
          effectiveEarned,
          paidThisMonth,
          balance,
        };
      }),
    [activeStaff, attendance, selectedMonth, payrollProfiles, monthPayouts, daysInMonth]
  );

  const openPayout = (row: (typeof summaryRows)[number]) => {
    setPayoutTarget({
      member: row.member,
      prorated: row.proratedEarned,
      full: row.salary,
      balance: row.balance,
    });
    setPayoutAmount(row.balance > 0 ? String(row.balance) : '');
    setPayoutCategory(BUSINESS_PAYROLL_CATEGORIES[0]);
    setPayoutDate(
      todayISO.startsWith(selectedMonth)
        ? todayISO
        : `${selectedMonth}-${String(daysInMonth).padStart(2, '0')}`
    );
    setPayoutMode('Bank');
    setPayoutNote(`Salary for ${selectedMonth}`);
  };

  const submitPayout = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutTarget) return;
    const numeric = Number(payoutAmount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      showToast('Enter a valid payout amount', 'error');
      return;
    }
    const tx: BusinessTransaction = {
      id: `btx-pay-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      direction: 'out',
      group: 'payroll',
      category: payoutCategory,
      title: `${payoutCategory} — ${payoutTarget.member.name}`,
      amount: numeric,
      date: payoutDate,
      staffId: payoutTarget.member.id,
      vendor: payoutTarget.member.name,
      paymentMode: payoutMode,
      notes: payoutNote.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    onRecordPayout(tx);
    celebrateDone(
      'Payout Recorded!',
      `${payoutTarget.member.name} · ${formatINR(numeric)}${
        payoutDate.startsWith(selectedMonth) ? '' : ` (under ${payoutDate.slice(0, 7)})`
      }`
    );
    setPayoutTarget(null);
  };

  const handleExport = () => {
    exportRowsToCsv(
      `protex-payroll-${selectedMonth}.csv`,
      [
        'Staff',
        'Role',
        'Monthly Salary (INR)',
        'Marked Days',
        'Present',
        'Absent',
        'Half-Day',
        'Paid Leave',
        'Earned (INR)',
        'Paid This Month (INR)',
        'Balance (INR)',
      ],
      summaryRows.map((r) => [
        r.member.name,
        r.member.role,
        r.salary,
        r.markedDays,
        r.present,
        r.absent,
        r.halfDay,
        r.leave,
        r.effectiveEarned,
        r.paidThisMonth,
        r.balance,
      ])
    );
    showToast('Payroll CSV Exported', 'success', `${summaryRows.length} staff`);
  };

  if (activeStaff.length === 0) {
    return (
      <div role="status" className="card-luxury p-10 text-center space-y-2">
        <Users className="h-8 w-8 mx-auto text-slate-400" />
        <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
          No active staff members found
        </p>
        <p className="text-xs text-slate-500">
          Add or activate staff in Team &amp; Staff to track attendance and payroll.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Daily Attendance Panel */}
      <div className="card-luxury p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center shrink-0">
              <CalendarCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display font-bold text-base">Daily Staff Attendance</h3>
              <p className="text-[11px] text-slate-500">
                Locked to <strong>{selectedMonth}</strong> · P (1.0) · H (0.5) · L (1.0) · A (0)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
              <button
                type="button"
                aria-label="Previous day"
                onClick={() => stepDay(-1)}
                className="p-2 text-slate-500 hover:text-royal-600"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <input
                type="date"
                aria-label="Attendance date"
                min={`${selectedMonth}-01`}
                max={`${selectedMonth}-${String(daysInMonth).padStart(2, '0')}`}
                value={selectedDate}
                onChange={(e) => setManualDate(e.target.value)}
                className="h-9 bg-transparent px-1 text-xs font-bold tabular-nums outline-none"
              />
              <button
                type="button"
                aria-label="Next day"
                onClick={() => stepDay(1)}
                className="p-2 text-slate-500 hover:text-royal-600"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={markAllPresent}
              className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              All Present
            </button>
          </div>
        </div>

        {/* Live day status summary */}
        <div className="flex flex-wrap gap-2 text-[11px] font-bold tabular-nums">
          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
            P: {dayCounts.p}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
            A: {dayCounts.a}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
            H: {dayCounts.h}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300">
            L: {dayCounts.l}
          </span>
          {dayCounts.unmarked > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              Unmarked: {dayCounts.unmarked}
            </span>
          )}
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {activeStaff.map((member) => {
            const current = getAttendanceStatus(member.id, selectedDate);
            return (
              <div
                key={member.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="h-8 w-8 rounded-full flex items-center justify-center text-white text-[11px] font-bold shrink-0"
                    style={{ backgroundColor: member.avatarColor || '#1E56C9' }}
                  >
                    {member.name
                      .split(/\s+/)
                      .map((n) => n[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {member.name}
                    </p>
                    <p className="text-[11px] text-slate-500 capitalize">
                      {member.role.replace('_', ' ')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {(['present', 'absent', 'half_day', 'leave'] as AttendanceStatus[]).map((st) => {
                    const meta = STATUS_META[st];
                    const active = current === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        aria-label={`Mark ${member.name} ${meta.label}`}
                        title={meta.label}
                        onClick={() => markStatus(member.id, st)}
                        className={`min-h-[34px] min-w-[42px] px-2.5 rounded-lg border text-xs font-extrabold transition ${
                          active
                            ? meta.active
                            : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                        }`}
                      >
                        {meta.short}
                      </button>
                    );
                  })}
                  {current && (
                    <button
                      type="button"
                      title="Clear mark"
                      aria-label={`Clear mark for ${member.name}`}
                      onClick={() => clearStatus(member.id)}
                      className="min-h-[34px] px-2 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Monthly Payroll Summary */}
      <div className="card-luxury overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-royal-50 dark:bg-royal-900/40 text-royal-600 flex items-center justify-center shrink-0">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display font-bold text-base">Monthly Staff Payroll</h3>
              <p className="text-[11px] text-slate-500">
                Prorated automatically once attendance days are marked ({daysInMonth}-day month)
              </p>
            </div>
          </div>

          {canExport && (
            <button
              type="button"
              onClick={handleExport}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold inline-flex items-center gap-1.5 self-start sm:self-auto"
            >
              <Download className="h-3.5 w-3.5 text-royal-600" />
              Export CSV
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Staff</th>
                <th className="px-4 py-3">Monthly Salary (₹)</th>
                <th className="px-4 py-3">P / A / H / L</th>
                <th className="px-4 py-3 text-right">Earned</th>
                <th className="px-4 py-3 text-right">Paid</th>
                <th className="px-4 py-3 text-right">Balance</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {summaryRows.map((row) => (
                <tr key={row.member.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
                  <td className="px-4 py-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                    {row.member.name}
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="number"
                      min={0}
                      step={500}
                      aria-label={`Monthly salary for ${row.member.name}`}
                      value={row.salary || ''}
                      onChange={(e) => setSalary(row.member.id, Number(e.target.value))}
                      placeholder="Set ₹"
                      className="w-28 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs font-bold tabular-nums"
                    />
                  </td>
                  <td className="px-4 py-3 tabular-nums whitespace-nowrap font-semibold">
                    <span className="text-emerald-600">{row.present}</span> /{' '}
                    <span className="text-rose-600">{row.absent}</span> /{' '}
                    <span className="text-amber-600">{row.halfDay}</span> /{' '}
                    <span className="text-sky-600">{row.leave}</span>
                    <span className="block text-[10px] font-normal text-slate-400">
                      {row.markedDays}/{daysInMonth} marked
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums whitespace-nowrap">
                    {formatINR(row.effectiveEarned)}
                    {row.markedDays === 0 && row.salary > 0 && (
                      <span className="block text-[10px] font-normal text-slate-400">full est.</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                    {formatINR(row.paidThisMonth)}
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-extrabold tabular-nums whitespace-nowrap ${
                      row.balance > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600'
                    }`}
                  >
                    {formatINR(row.balance)}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openPayout(row)}
                      className="px-3 py-1.5 rounded-lg bg-royal-600 hover:bg-royal-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      <Banknote className="h-3.5 w-3.5" />
                      Record Payout
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payout History for Selected Month */}
      {monthPayouts.length > 0 && (
        <div className="card-luxury overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Recorded Payouts ({selectedMonth})
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
            {monthPayouts.map((tx) => (
              <div
                key={tx.id}
                className="px-5 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 dark:text-white truncate">{tx.title}</p>
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    {tx.date} · {tx.paymentMode}
                    {tx.notes ? ` · ${tx.notes}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-extrabold text-rose-600 tabular-nums">
                    -{formatINR(tx.amount)}
                  </span>
                  {canDelete && (
                    <button
                      type="button"
                      aria-label={`Delete payout ${tx.title}`}
                      onClick={() => {
                        onDeletePayout(tx.id);
                        showToast('Payout Deleted', 'info', tx.title);
                      }}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Record Payout Modal (Portal bottom-sheet / centered dialog) */}
      <DialogShell
        open={Boolean(payoutTarget)}
        onClose={() => setPayoutTarget(null)}
        maxWidthClass="max-w-sm"
        title={payoutTarget ? `Pay ${payoutTarget.member.name}` : 'Record Payout'}
        subtitle={`Month: ${selectedMonth}`}
        icon={<Banknote className="h-4 w-4" />}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPayoutTarget(null)}
              className="min-h-[38px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="staff-payout-form"
              className="magnetic-btn min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
            >
              Confirm Payout
            </button>
          </div>
        }
      >
        <form id="staff-payout-form" onSubmit={submitPayout} className="space-y-3.5 text-xs">
          {payoutTarget && (payoutTarget.prorated > 0 || payoutTarget.full > 0) && (
            <div className="flex flex-wrap gap-1.5">
              {payoutTarget.balance > 0 && (
                <button
                  type="button"
                  onClick={() => setPayoutAmount(String(payoutTarget.balance))}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 font-bold tabular-nums"
                >
                  Balance: {formatINR(payoutTarget.balance)}
                </button>
              )}
              {payoutTarget.prorated > 0 && (
                <button
                  type="button"
                  onClick={() => setPayoutAmount(String(payoutTarget.prorated))}
                  className="px-2.5 py-1 rounded-lg bg-royal-50 text-royal-700 dark:bg-royal-900/40 dark:text-royal-300 font-bold tabular-nums"
                >
                  Prorated: {formatINR(payoutTarget.prorated)}
                </button>
              )}
              {payoutTarget.full > 0 && (
                <button
                  type="button"
                  onClick={() => setPayoutAmount(String(payoutTarget.full))}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200 font-bold tabular-nums"
                >
                  Full: {formatINR(payoutTarget.full)}
                </button>
              )}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              Payout Type
            </label>
            <select
              value={payoutCategory}
              onChange={(e) => setPayoutCategory(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-semibold"
            >
              {BUSINESS_PAYROLL_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Amount (₹ INR) *
              </label>
              <input
                required
                autoFocus
                type="number"
                min={1}
                step="any"
                value={payoutAmount}
                onChange={(e) => setPayoutAmount(e.target.value)}
                placeholder="e.g. 25000"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm font-extrabold tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Payout Date *
              </label>
              <input
                required
                type="date"
                value={payoutDate}
                onChange={(e) => setPayoutDate(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">Payment Mode</label>
            <div className="grid grid-cols-4 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              {(['Bank', 'UPI', 'Cash', 'Card'] as PaymentMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPayoutMode(m)}
                  className={`py-1.5 rounded-lg text-[11px] font-bold ${
                    payoutMode === m ? 'bg-royal-600 text-white' : 'text-slate-500'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">Note</label>
            <input
              value={payoutNote}
              onChange={(e) => setPayoutNote(e.target.value)}
              className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs"
            />
          </div>
        </form>
      </DialogShell>
    </div>
  );
}
