export type NoteColor = 'amber' | 'sky' | 'emerald' | 'rose' | 'slate';

export interface StickyNote {
  id: string;
  staffId: string;
  title: string;
  body: string;
  color: NoteColor;
  pinned: boolean;
  completed: boolean;
  reminderAt?: string; // ISO datetime string or local 'YYYY-MM-DDTHH:mm'
  notifiedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type BusinessTxDirection = 'in' | 'out';
export type BusinessTxGroup = 'property' | 'payroll' | 'external';
export type PaymentMode = 'Cash' | 'UPI' | 'Bank' | 'Card';
export type PropertyDealBasis = 'commission' | 'own_property';
export type PropertyDealKind =
  | 'Sale'
  | 'Lease'
  | 'Rent'
  | 'Token'
  | 'Brokerage'
  | 'Expense'
  | 'Other';
export type CommissionCalcType = 'percent' | 'fixed';
export type CommissionStatus = 'pending' | 'partial' | 'received';

export interface BusinessTransaction {
  id: string;
  direction: BusinessTxDirection;
  group: BusinessTxGroup;
  category: string;
  title: string;
  amount: number;
  date: string; // YYYY-MM-DD
  propertyId?: string;
  propertyTitle?: string;
  dealBasis?: PropertyDealBasis;
  dealKind?: PropertyDealKind;
  givenBy?: string;
  givenByPhone?: string;
  takenBy?: string;
  takenByPhone?: string;
  dealValue?: number;
  commissionType?: CommissionCalcType;
  commissionRate?: number;
  commissionAmount?: number;
  commissionStatus?: CommissionStatus;
  staffId?: string;
  vendor?: string;
  paymentMode: PaymentMode;
  notes?: string;
  createdAt: string;
}

export type LendingKind = 'property_lend' | 'money_taken' | 'money_outtake';
export type LendingStoredStatus = 'active' | 'settled' | 'returned' | 'closed';
export type LendingDerivedStatus = LendingStoredStatus | 'partial' | 'overdue';
export type InterestType = 'none' | 'flat' | 'annual';
export type LendingRepaymentType =
  | 'repayment'
  | 'collection'
  | 'rent'
  | 'deposit_received'
  | 'deposit_refund';

export interface LendingRepayment {
  id: string;
  kind?: LendingRepaymentType;
  amount: number;
  date: string; // YYYY-MM-DD
  paymentMode: PaymentMode;
  note?: string;
  linkedTxId?: string;
}

export interface LendingRecord {
  id: string;
  kind: LendingKind;
  partyName: string;
  partyPhone?: string;
  givenBy?: string;
  propertyId?: string;
  propertyTitle?: string;
  purpose?: string;
  principalAmount: number;
  periodicAmount?: number;
  interestType: InterestType;
  interestRatePercent?: number;
  startDate: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD
  paymentMode: PaymentMode;
  status: LendingStoredStatus;
  repayments: LendingRepayment[];
  initialTxId?: string;
  notes?: string;
  createdBy?: string;
  createdAt: string;
}

export type AttendanceStatus = 'present' | 'absent' | 'half_day' | 'leave';

export interface StaffAttendanceRecord {
  staffId: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  note?: string;
}

export interface StaffPayrollProfile {
  staffId: string;
  monthlySalary: number;
  payCycleDay: number; // 1-28
}
