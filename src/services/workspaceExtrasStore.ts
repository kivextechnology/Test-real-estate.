import type {
  BusinessTransaction,
  CommissionCalcType,
  LendingDerivedStatus,
  LendingRecord,
  PropertyDealBasis,
  StaffAttendanceRecord,
  StaffPayrollProfile,
  StickyNote,
} from '../types/workspace';

const NOTES_KEY_PREFIX = 'kivex_notes_v1_';
const BIZ_TX_KEY = 'kivex_biz_finance_v1';
const BIZ_LENDING_KEY = 'kivex_biz_lending_v1';
const BIZ_CUSTOM_CATS_KEY = 'kivex_biz_custom_cats_v1';
const ATTENDANCE_KEY = 'kivex_staff_attendance_v1';
const PAYROLL_KEY = 'kivex_staff_payroll_v1';

export const BUSINESS_PROPERTY_IN_CATEGORIES = [
  'Brokerage / Commission',
  'Booking Token Received',
  'Lease / Rental Brokerage',
  'Builder Payout',
  'Consulting / Advisory Fee',
  'Referral Bonus Received',
  'Other Income',
];

export const BUSINESS_PROPERTY_OUT_CATEGORIES = [
  'Property Marketing / Shoot',
  'Renovation / Staging',
  'Co-Broker / Partner Split',
  'Legal / Documentation',
  'Site Maintenance / Cleaning',
  'Stamp Duty / Registration',
  'Client Conveyance',
  'Other Property Expense',
];

export const BUSINESS_EXTERNAL_OUT_CATEGORIES = [
  'Office Rent',
  'Electricity & Utilities',
  'Internet & Phone',
  'Meta / Google Ads',
  'Portal Subscriptions (99acres/MB)',
  'Travel & Fuel',
  'Tea, Snacks & Hospitality',
  'Office Supplies & Printing',
  'Software & CRM Tools',
  'Repairs & Maintenance',
  'Accounting / CA / Legal',
  'Taxes / GST',
  'Bank Charges',
  'Staff Bonus / Advance',
  'Gifts & Client Relations',
  'Miscellaneous / Other Expense',
];

export const BUSINESS_EXTERNAL_IN_CATEGORIES = [
  'Refund / Reversal',
  'Interest / Cashback',
  'Loan / Borrowing Taken',
  'Loan / Outtake Recovery',
  'Other Business Income',
];

export const BUSINESS_PAYROLL_CATEGORIES = [
  'Monthly Salary',
  'Advance',
  'Bonus / Incentive',
  'Commission Split',
];

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

// --- Sticky Notes (per user) ---
export function loadNotes(staffId: string): StickyNote[] {
  if (!staffId) return [];
  const data = safeRead<StickyNote[]>(`${NOTES_KEY_PREFIX}${staffId}`, []);
  return Array.isArray(data) ? data : [];
}

export function saveNotes(staffId: string, notes: StickyNote[]): void {
  if (!staffId) return;
  safeWrite(`${NOTES_KEY_PREFIX}${staffId}`, notes);
}

// --- Business Finance (agency-wide) ---
export function loadBusinessTransactions(): BusinessTransaction[] {
  const data = safeRead<BusinessTransaction[]>(BIZ_TX_KEY, []);
  return Array.isArray(data) ? data : [];
}

export function saveBusinessTransactions(items: BusinessTransaction[]): void {
  safeWrite(BIZ_TX_KEY, items);
}

export function loadBusinessCustomCategories(): string[] {
  const data = safeRead<string[]>(BIZ_CUSTOM_CATS_KEY, []);
  return Array.isArray(data) ? data : [];
}

export function saveBusinessCustomCategories(cats: string[]): void {
  const seen = new Set<string>();
  const deduped: string[] = [];
  for (const raw of cats) {
    const clean = raw.trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    deduped.push(clean);
  }
  safeWrite(BIZ_CUSTOM_CATS_KEY, deduped);
}

// --- Business Lending (Property Lend / Money Taken / Money Outtake) ---
export function loadLendingRecords(): LendingRecord[] {
  const data = safeRead<LendingRecord[]>(BIZ_LENDING_KEY, []);
  if (!Array.isArray(data)) return [];
  return data.map((r) => ({
    ...r,
    interestType: r.interestType || 'none',
    repayments: Array.isArray(r.repayments) ? r.repayments : [],
  }));
}

export function saveLendingRecords(items: LendingRecord[]): void {
  safeWrite(BIZ_LENDING_KEY, items);
}

export function computePropertyDealCommission(params: {
  dealBasis?: PropertyDealBasis;
  dealValue?: number;
  commissionType?: CommissionCalcType;
  commissionRate?: number;
}): number {
  if (params.dealBasis !== 'commission') return 0;
  const rate = Number(params.commissionRate) || 0;
  if (rate <= 0) return 0;
  if (params.commissionType === 'fixed') {
    return Math.round(rate * 100) / 100;
  }
  const value = Number(params.dealValue) || 0;
  if (value <= 0) return 0;
  return Math.round(((value * rate) / 100) * 100) / 100;
}

export function computePendingCommission(tx: {
  dealBasis?: PropertyDealBasis;
  direction: 'in' | 'out';
  amount: number;
  commissionAmount?: number;
  commissionStatus?: 'pending' | 'partial' | 'received';
}): number {
  if (tx.dealBasis !== 'commission') return 0;
  const agreed = Math.max(0, Number(tx.commissionAmount) || 0);
  if (agreed <= 0) return 0;
  if (tx.commissionStatus === 'received') return 0;
  if (tx.commissionStatus === 'pending') return agreed;
  if (tx.direction === 'in') {
    return Math.max(0, Math.round((agreed - Math.max(0, Number(tx.amount) || 0)) * 100) / 100);
  }
  return agreed;
}

export interface LendingSummary {
  principal: number;
  interestAmount: number;
  totalDue: number;
  totalSettled: number;
  remaining: number;
  rentCollected: number;
  depositReceived: number;
  depositRefunded: number;
  overpaidAmount: number;
  derivedStatus: LendingDerivedStatus;
}

function daysBetweenISO(startISO: string, endISO: string): number {
  const s = Date.parse(`${startISO}T00:00:00Z`);
  const e = Date.parse(`${endISO}T00:00:00Z`);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return 0;
  return Math.floor((e - s) / 86_400_000);
}

export function computeLendingSummary(record: LendingRecord, todayISO: string): LendingSummary {
  const principal = Math.max(0, Number(record.principalAmount) || 0);
  const repayments = record.repayments || [];

  if (record.kind === 'property_lend') {
    let rentCollected = 0;
    let depositReceived = 0;
    let depositRefunded = 0;

    for (const r of repayments) {
      const amt = Math.max(0, Number(r.amount) || 0);
      if (r.kind === 'deposit_received') depositReceived += amt;
      else if (r.kind === 'deposit_refund') depositRefunded += amt;
      else rentCollected += amt; // 'rent' or legacy untyped payments count as rent/charges, NOT deposit deduction
    }

    const netDepositHeld = Math.max(
      0,
      Math.round((principal + depositReceived - depositRefunded) * 100) / 100
    );
    const isEnded = record.status === 'returned' || record.status === 'closed';
    let derivedStatus: LendingDerivedStatus = 'active';
    if (record.status === 'returned') derivedStatus = 'returned';
    else if (record.status === 'closed') derivedStatus = 'closed';
    else if (record.dueDate && record.dueDate < todayISO) derivedStatus = 'overdue';

    return {
      principal,
      interestAmount: 0,
      totalDue: principal + depositReceived,
      totalSettled: Math.round(rentCollected * 100) / 100,
      remaining: isEnded ? 0 : netDepositHeld,
      rentCollected: Math.round(rentCollected * 100) / 100,
      depositReceived: Math.round(depositReceived * 100) / 100,
      depositRefunded: Math.round(depositRefunded * 100) / 100,
      overpaidAmount: 0,
      derivedStatus,
    };
  }

  const totalSettled =
    Math.round(
      repayments.reduce((acc, r) => acc + Math.max(0, Number(r.amount) || 0), 0) * 100
    ) / 100;

  const rate = Math.max(0, Number(record.interestRatePercent) || 0);
  let interestAmount = 0;
  if (rate > 0 && principal > 0) {
    if (record.interestType === 'flat') {
      interestAmount = Math.round(((principal * rate) / 100) * 100) / 100;
    } else if (record.interestType === 'annual') {
      const endDate = record.dueDate || todayISO;
      const days = daysBetweenISO(record.startDate, endDate);
      interestAmount = Math.round(((principal * rate * days) / (100 * 365)) * 100) / 100;
    }
  }

  const totalDue = Math.round((principal + interestAmount) * 100) / 100;
  const remaining = Math.max(0, Math.round((totalDue - totalSettled) * 100) / 100);
  const overpaidAmount = Math.max(0, Math.round((totalSettled - totalDue) * 100) / 100);

  let derivedStatus: LendingDerivedStatus = 'active';
  if (record.status === 'closed') derivedStatus = 'closed';
  else if (record.status === 'settled' || (totalDue > 0 && remaining <= 0)) {
    derivedStatus = 'settled';
  } else if (record.dueDate && record.dueDate < todayISO) derivedStatus = 'overdue';
  else if (totalSettled > 0) derivedStatus = 'partial';

  return {
    principal,
    interestAmount,
    totalDue,
    totalSettled,
    remaining,
    rentCollected: 0,
    depositReceived: 0,
    depositRefunded: 0,
    overpaidAmount,
    derivedStatus,
  };
}

// --- Staff Attendance & Payroll ---
export function loadAttendance(): StaffAttendanceRecord[] {
  const data = safeRead<StaffAttendanceRecord[]>(ATTENDANCE_KEY, []);
  return Array.isArray(data) ? data : [];
}

export function saveAttendance(records: StaffAttendanceRecord[]): void {
  safeWrite(ATTENDANCE_KEY, records);
}

export function loadPayrollProfiles(): StaffPayrollProfile[] {
  const data = safeRead<StaffPayrollProfile[]>(PAYROLL_KEY, []);
  return Array.isArray(data) ? data : [];
}

export function savePayrollProfiles(profiles: StaffPayrollProfile[]): void {
  safeWrite(PAYROLL_KEY, profiles);
}

// --- CSV Export ---
export function exportRowsToCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | undefined>>
): void {
  const escapeCell = (val: string | number | undefined) => {
    const str = val === undefined ? '' : String(val);
    if (/[",\n]/.test(str)) return `"${str.replaceAll('"', '""')}"`;
    return str;
  };
  const csv = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// --- Safe Arithmetic Expression Evaluator (Shunting-Yard, no eval) ---
const OP_PRECEDENCE: Record<string, number> = {
  '+': 1,
  '-': 1,
  '*': 2,
  '/': 2,
};

export function evaluateSafeExpression(rawExpr: string): number | null {
  const normalized = rawExpr
    .replaceAll('×', '*')
    .replaceAll('÷', '/')
    .replaceAll('−', '-')
    .replaceAll(',', '')
    .replace(/\s+/g, '');
  if (!normalized) return null;
  if (!/^[0-9+\-*/.%()]+$/.test(normalized)) return null;

  // Tokenize numbers (with unary minus handling) and operators
  const tokens: string[] = [];
  let i = 0;
  while (i < normalized.length) {
    const ch = normalized[i];
    const prev = tokens[tokens.length - 1];
    const isUnaryMinus =
      ch === '-' && (tokens.length === 0 || prev === '(' || prev in OP_PRECEDENCE);

    if (/[0-9.]/.test(ch) || isUnaryMinus) {
      let numStr = ch;
      i++;
      while (i < normalized.length && /[0-9.]/.test(normalized[i])) {
        numStr += normalized[i];
        i++;
      }
      if (numStr === '-' || numStr === '.' || (numStr.match(/\./g)?.length ?? 0) > 1) {
        return null;
      }
      // Handle trailing % as /100
      let value = Number(numStr);
      if (i < normalized.length && normalized[i] === '%') {
        value = value / 100;
        i++;
      }
      if (!Number.isFinite(value)) return null;
      tokens.push(String(value));
      continue;
    }

    if (ch in OP_PRECEDENCE || ch === '(' || ch === ')') {
      tokens.push(ch);
      i++;
      continue;
    }

    if (ch === '%') {
      if (tokens.length === 0 || Number.isNaN(Number(prev))) return null;
      tokens[tokens.length - 1] = String(Number(prev) / 100);
      i++;
      continue;
    }

    return null;
  }

  // Convert infix -> RPN via shunting-yard
  const output: string[] = [];
  const ops: string[] = [];
  for (const tok of tokens) {
    if (tok in OP_PRECEDENCE) {
      while (
        ops.length > 0 &&
        ops[ops.length - 1] in OP_PRECEDENCE &&
        OP_PRECEDENCE[ops[ops.length - 1]] >= OP_PRECEDENCE[tok]
      ) {
        output.push(ops.pop()!);
      }
      ops.push(tok);
    } else if (tok === '(') {
      ops.push(tok);
    } else if (tok === ')') {
      while (ops.length > 0 && ops[ops.length - 1] !== '(') {
        output.push(ops.pop()!);
      }
      if (ops.pop() !== '(') return null;
    } else {
      output.push(tok);
    }
  }
  while (ops.length > 0) {
    const op = ops.pop()!;
    if (op === '(' || op === ')') return null;
    output.push(op);
  }

  // Evaluate RPN
  const stack: number[] = [];
  for (const tok of output) {
    if (tok in OP_PRECEDENCE) {
      const b = stack.pop();
      const a = stack.pop();
      if (a === undefined || b === undefined) return null;
      if (tok === '+') stack.push(a + b);
      else if (tok === '-') stack.push(a - b);
      else if (tok === '*') stack.push(a * b);
      else if (tok === '/') {
        if (b === 0) return null;
        stack.push(a / b);
      }
    } else {
      const n = Number(tok);
      if (!Number.isFinite(n)) return null;
      stack.push(n);
    }
  }

  if (stack.length !== 1 || !Number.isFinite(stack[0])) return null;
  return Math.round(stack[0] * 1e10) / 1e10;
}

export function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
}

export function getDaysInMonth(ym: string): number {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return 30;
  return new Date(y, m, 0).getDate();
}

export function getCurrentMonthISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}
