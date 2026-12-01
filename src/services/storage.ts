import { defaultProfitTargetForStage } from '../lib/constants';
import type {
  Account,
  AccountStage,
  AccountStatus,
  DrawdownType,
  Expense,
  ExpenseType,
  Payout,
  PayoutStatus,
} from '../types';

export const STORAGE_KEY = 'propfirm_tracker_v2';

export interface LocalStoreData {
  version: 2;
  updatedAt: string;
  accounts: Account[];
  expenses: Expense[];
  payouts: Payout[];
}

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function normalizeStage(raw?: unknown): AccountStage {
  if (raw === 'Funded') return 'Funded';
  if (raw === 'Phase 2' || raw === 'Challenge Phase 2') return 'Phase 2';
  return 'Phase 1';
}

function normalizeStatus(raw?: unknown): AccountStatus {
  if (raw === 'Passed' || raw === 'Breached' || raw === 'Archived') return raw;
  return 'Active';
}

function normalizeDdType(raw?: unknown): DrawdownType {
  return raw === 'trailing' ? 'trailing' : 'static';
}

function normalizeRuleUnit(raw?: unknown): 'pct' | 'usd' {
  return raw === 'usd' ? 'usd' : 'pct';
}

function normalizeExpenseType(raw?: unknown): ExpenseType {
  if (raw === 'Challenge Fee' || raw === 'Reset Fee' || raw === 'Subscription' || raw === 'Other Fee') {
    return raw;
  }
  return 'Other Fee';
}

function normalizePayoutStatus(raw?: unknown): PayoutStatus {
  if (raw === 'Received' || raw === 'Pending' || raw === 'Processing' || raw === 'Failed') {
    return raw;
  }
  return 'Pending';
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function sanitizeAccount(r: any): Account {
  const size = Math.max(0, Number(r?.size) || 0);
  const phase = normalizeStage(r?.phase);
  const status = normalizeStatus(r?.status);
  const currentBalance =
    r?.currentBalance !== undefined && Number.isFinite(Number(r.currentBalance))
      ? Number(r.currentBalance)
      : size;
  const rawPeak =
    r?.peakBalance !== undefined && Number.isFinite(Number(r.peakBalance))
      ? Number(r.peakBalance)
      : currentBalance;

  return {
    _id: String(r?._id || r?.id || createId()),
    firm: String(r?.firm || '').trim(),
    id: String(r?.id || '').trim(),
    size,
    phase,
    status,
    split: Number.isFinite(Number(r?.split)) ? Number(r.split) : 80,
    date: String(r?.date || ''),
    fee: Math.max(0, Number(r?.fee) || 0),
    resets: Math.max(0, Math.floor(Number(r?.resets) || 0)),
    notes: String(r?.notes || ''),
    currentBalance,
    peakBalance: Math.max(size, rawPeak, currentBalance),
    dailyPnl: Number.isFinite(Number(r?.dailyPnl)) ? Number(r.dailyPnl) : 0,
    ruleUnit: normalizeRuleUnit(r?.ruleUnit),
    profitTargetPct:
      r?.profitTargetPct === null
        ? null
        : r?.profitTargetPct !== undefined && Number.isFinite(Number(r.profitTargetPct))
          ? Number(r.profitTargetPct)
          : defaultProfitTargetForStage(phase),
    maxDdPct: Number.isFinite(Number(r?.maxDdPct)) ? Math.max(0, Number(r.maxDdPct)) : 10,
    dailyDdPct: Number.isFinite(Number(r?.dailyDdPct)) ? Math.max(0, Number(r.dailyDdPct)) : 5,
    profitTargetUsd:
      r?.profitTargetUsd != null && Number.isFinite(Number(r.profitTargetUsd))
        ? Math.max(0, Number(r.profitTargetUsd))
        : null,
    maxDdUsd:
      r?.maxDdUsd != null && Number.isFinite(Number(r.maxDdUsd))
        ? Math.max(0, Number(r.maxDdUsd))
        : null,
    dailyDdUsd:
      r?.dailyDdUsd != null && Number.isFinite(Number(r.dailyDdUsd))
        ? Math.max(0, Number(r.dailyDdUsd))
        : null,
    ddType: normalizeDdType(r?.ddType),
    balanceUpdatedAt: typeof r?.balanceUpdatedAt === 'string' ? r.balanceUpdatedAt : null,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function sanitizeExpense(r: any): Expense {
  return {
    _id: String(r?._id || createId()),
    date: String(r?.date || ''),
    firm: String(r?.firm || '').trim(),
    type: normalizeExpenseType(r?.type),
    desc: String(r?.desc || ''),
    amount: Math.max(0, Number(r?.amount) || 0),
    ref: String(r?.ref || ''),
    notes: String(r?.notes || ''),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function sanitizePayout(r: any): Payout {
  return {
    _id: String(r?._id || createId()),
    date: String(r?.date || ''),
    firm: String(r?.firm || '').trim(),
    acct: String(r?.acct || ''),
    acctId: r?.acctId ? String(r.acctId) : null,
    gross: Math.max(0, Number(r?.gross) || 0),
    split: Number.isFinite(Number(r?.split)) ? Number(r.split) : 80,
    net: Math.max(0, Number(r?.net) || 0),
    status: normalizePayoutStatus(r?.status),
    notes: String(r?.notes || ''),
  };
}

export function loadLocalStore(): {
  accounts: Account[];
  expenses: Expense[];
  payouts: Payout[];
  updatedAt: string | null;
} {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { accounts: [], expenses: [], payouts: [], updatedAt: null };
    const parsed = JSON.parse(raw);
    return {
      accounts: Array.isArray(parsed?.accounts) ? parsed.accounts.map(sanitizeAccount) : [],
      expenses: Array.isArray(parsed?.expenses) ? parsed.expenses.map(sanitizeExpense) : [],
      payouts: Array.isArray(parsed?.payouts) ? parsed.payouts.map(sanitizePayout) : [],
      updatedAt: typeof parsed?.updatedAt === 'string' ? parsed.updatedAt : null,
    };
  } catch {
    return { accounts: [], expenses: [], payouts: [], updatedAt: null };
  }
}

export function saveLocalStore(
  data: {
    accounts: Account[];
    expenses: Expense[];
    payouts: Payout[];
  },
  updatedAt?: string
): boolean {
  try {
    const payload: LocalStoreData = {
      version: 2,
      updatedAt: updatedAt || new Date().toISOString(),
      accounts: data.accounts,
      expenses: data.expenses,
      payouts: data.payouts,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function parseBackupJson(rawText: string): {
  data: { accounts: Account[]; expenses: Expense[]; payouts: Payout[]; updatedAt: string | null } | null;
  error: string | null;
} {
  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object') {
      return { data: null, error: 'Invalid backup file format.' };
    }
    if (
      !Array.isArray(parsed.accounts) &&
      !Array.isArray(parsed.expenses) &&
      !Array.isArray(parsed.payouts)
    ) {
      return { data: null, error: 'Backup file does not contain accounts, expenses, or payouts.' };
    }
    return {
      error: null,
      data: {
        accounts: Array.isArray(parsed.accounts) ? parsed.accounts.map(sanitizeAccount) : [],
        expenses: Array.isArray(parsed.expenses) ? parsed.expenses.map(sanitizeExpense) : [],
        payouts: Array.isArray(parsed.payouts) ? parsed.payouts.map(sanitizePayout) : [],
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
      },
    };
  } catch {
    return { data: null, error: 'Could not parse JSON file.' };
  }
}
