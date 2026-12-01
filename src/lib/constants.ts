import type { AccountStage, AccountStatus, ExpenseType, PayoutStatus, TimeRange } from '../types';

export const PROP_FIRMS: string[] = [
  'FTMO',
  'FundedNext',
  'The5ers',
  'Funding Pips',
  'Apex Trader Funding',
  'Topstep',
  'Alpha Capital',
  'E8 Markets',
  'Blue Guardian',
  'Maven Trading',
  'Hola Prime',
  'Goat Funded Trader',
  'Take Profit Trader',
  'Tradeify',
  'MyFundedFutures',
  'Audacity Capital',
];

export const ACCOUNT_SIZE_PRESETS: number[] = [
  5000,
  10000,
  25000,
  50000,
  100000,
  150000,
  200000,
];

export const ACCOUNT_STAGES: AccountStage[] = ['Phase 1', 'Phase 2', 'Funded'];

export const ACCOUNT_STATUSES: AccountStatus[] = ['Active', 'Passed', 'Breached', 'Archived'];

export const PROFIT_SPLITS: number[] = [70, 75, 80, 85, 90, 95, 100];

export const EXPENSE_TYPES: ExpenseType[] = [
  'Challenge Fee',
  'Reset Fee',
  'Subscription',
  'Other Fee',
];

export const PAYOUT_STATUSES: PayoutStatus[] = ['Received', 'Pending', 'Processing', 'Failed'];

export const TIME_RANGES: { id: TimeRange; label: string }[] = [
  { id: 'all', label: 'All Time' },
  { id: 'year', label: 'This Year' },
  { id: 'month', label: 'This Month' },
  { id: '30d', label: 'Last 30D' },
];

export function defaultProfitTargetForStage(stage: AccountStage): number | null {
  if (stage === 'Phase 1') return 8;
  if (stage === 'Phase 2') return 5;
  return null;
}
