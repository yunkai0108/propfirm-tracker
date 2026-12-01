export type PageId = 'dashboard' | 'accounts' | 'expenses' | 'payouts';

export type AccountStage = 'Phase 1' | 'Phase 2' | 'Funded';

export type AccountStatus = 'Active' | 'Passed' | 'Breached' | 'Archived';

export type DrawdownType = 'static' | 'trailing';

export type RuleUnit = 'pct' | 'usd';

export type ExpenseType = 'Challenge Fee' | 'Reset Fee' | 'Subscription' | 'Other Fee';

export type PayoutStatus = 'Received' | 'Pending' | 'Processing' | 'Failed';

export type TimeRange = 'all' | 'year' | 'month' | '30d';

export interface Account {
  _id: string;
  firm: string;
  id: string; // User-facing alias / account number e.g. FTMO-001
  size: number;
  phase: AccountStage;
  status: AccountStatus;
  split: number;
  date: string;
  fee: number;
  resets: number;
  notes: string;
  // Drawdown & profit target tracking fields
  currentBalance: number;
  peakBalance: number;
  dailyPnl: number;
  ruleUnit: RuleUnit;
  profitTargetPct: number | null;
  maxDdPct: number;
  dailyDdPct: number;
  profitTargetUsd: number | null;
  maxDdUsd: number | null;
  dailyDdUsd: number | null;
  ddType: DrawdownType;
  balanceUpdatedAt: string | null;
}

export type AccountInput = Omit<Account, '_id' | 'balanceUpdatedAt'> & {
  balanceUpdatedAt?: string | null;
};

export interface Expense {
  _id: string;
  date: string;
  firm: string;
  type: ExpenseType;
  desc: string;
  amount: number;
  ref: string;
  notes: string;
}

export type ExpenseInput = Omit<Expense, '_id'>;

export interface Payout {
  _id: string;
  date: string;
  firm: string;
  acct: string; // Account alias e.g. FTMO-001
  acctId: string | null; // Account UUID reference
  gross: number;
  split: number;
  net: number;
  status: PayoutStatus;
  notes: string;
}

export type PayoutInput = Omit<Payout, '_id'>;

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
}

export interface ConfirmState {
  title: string;
  message: string;
  detail?: string;
  confirmLabel: string;
  variant?: 'danger' | 'warn' | 'primary';
  onConfirm: () => Promise<void> | void;
}
