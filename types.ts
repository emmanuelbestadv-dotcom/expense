export type ApprovalStatus = 'Pending' | 'Approved' | 'Declined' | 'Recorded – Pending Review';
export type PaymentStatus = 'Not Paid' | 'Paid';

export interface Expense {
  id: string;
  expenseId: string; // Auto-generated string e.g. EXP-2026-0001
  date: string; // YYYY-MM-DD
  time?: string; // HH:MM AM/PM
  category: string;
  person: string;
  reason: string;
  amount: number;
  remarks?: string;
  approvalStatus: ApprovalStatus;
  declineReason?: string;
  paymentStatus: PaymentStatus;
  createdAt: string;
  updatedAt: string;
  isCompletedEntry?: boolean;
  entryType?: 'request' | 'completed';
  paidBy?: 'Company Funds' | 'Personal Funds (Reimbursement)';
  lateReason?: string;
  reimbursementId?: string;
}

export interface Reimbursement {
  id: string;
  expenseId: string;
  expenseRecordId: string;
  date: string;
  time?: string;
  person: string;
  reason: string;
  amount: number;
  status: 'Awaiting Reimbursement' | 'Reimbursed';
  reimbursedAt?: string;
  createdAt: string;
}

export interface FundsReceived {
  id: string;
  date: string; // YYYY-MM-DD
  time?: string;
  source: string;
  reference: string;
  amount: number;
  notes?: string;
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  description?: string;
}

export interface NotificationItem {
  id: string;
  date: string;
  title: string;
  message: string;
  type: 'approval' | 'decline' | 'payment' | 'funds' | 'system';
  read: boolean;
  expenseId?: string;
}

export interface CompanySettings {
  companyName: string;
  companyLogo: string;
  managingDirectorName: string;
  webAppUrl: string;
  currencySymbol: string;
  autoSyncSeconds: number;
  initialOpeningBalance?: number;
}

export interface User {
  username: string;
  name: string;
  role: 'Admin' | 'Managing Director' | 'Accountant';
  lastLogin?: string;
}

export type WhatsAppMessageType = 
  | 'Approval Request'
  | 'Approval Decision'
  | 'Payment Notification'
  | 'Reimbursement'
  | 'Other';

export interface WhatsAppLog {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm:ss
  recipient: string;
  messageType: WhatsAppMessageType;
  expenseId?: string;
  message: string;
  status: 'Generated';
  createdAt: string;
}

export interface SavedStatementItem {
  id: string;
  date: string;
  time?: string;
  reference: string;
  description: string;
  inflow: number;
  outflow: number;
  runningBalance: number;
}

export interface SavedStatement {
  id: string;
  savedAt: string;
  savedBy: string;
  periodLabel: string;
  dateRange: { start: string; end: string };
  openingBalance: number;
  balanceBroughtForward?: number; // legacy alias
  totalInflow: number;
  totalOutflow: number;
  closingBalance: number;
  items: SavedStatementItem[];
}

