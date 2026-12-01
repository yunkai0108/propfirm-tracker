import { supabase } from '../lib/supabase';
import { defaultProfitTargetForStage } from '../lib/constants';
import type {
  Account,
  AccountInput,
  AccountStage,
  AccountStatus,
  DrawdownType,
  Expense,
  ExpenseInput,
  ExpenseType,
  Payout,
  PayoutInput,
  PayoutStatus,
} from '../types';

export interface LoadResult {
  accounts: Account[];
  expenses: Expense[];
  payouts: Payout[];
}

export interface DbMutationResult<T> {
  data: T | null;
  error: string | null;
}

const META_MARKER = '__PF_META__:';

interface StoredRiskMeta {
  cb?: number;
  pb?: number;
  dp?: number;
  pt?: number | null;
  md?: number;
  dd?: number;
  dt?: DrawdownType;
  bu?: string | null;
}

function parseNotesAndMeta(rawNotes?: string | null): { cleanNotes: string; meta: StoredRiskMeta } {
  const raw = String(rawNotes || '');
  const idx = raw.lastIndexOf(META_MARKER);
  if (idx === -1) {
    return { cleanNotes: raw, meta: {} };
  }
  const cleanNotes = raw.slice(0, idx).trimEnd();
  const jsonPart = raw.slice(idx + META_MARKER.length).trim();
  try {
    const parsed = JSON.parse(jsonPart) as StoredRiskMeta;
    return { cleanNotes, meta: parsed && typeof parsed === 'object' ? parsed : {} };
  } catch {
    return { cleanNotes: raw, meta: {} };
  }
}

function serializeNotesAndMeta(cleanNotes: string, meta: StoredRiskMeta): string {
  const safeNotes = cleanNotes.split(META_MARKER)[0].trim();
  const serialized = `${META_MARKER}${JSON.stringify(meta)}`;
  return safeNotes ? `${safeNotes}\n${serialized}` : serialized;
}

function normalizeStage(rawPhase?: string | null, rawStatus?: string | null): AccountStage {
  if (rawPhase === 'Funded' || rawStatus === 'Funded') return 'Funded';
  if (rawPhase === 'Challenge Phase 2' || rawPhase === 'Phase 2') return 'Phase 2';
  return 'Phase 1';
}

function normalizeStatus(
  rawStatus?: string | null,
  rawPhase?: string | null,
  rawActive?: boolean | null
): AccountStatus {
  if (rawStatus === 'Breached' || rawPhase === 'Breached') return 'Breached';
  if (rawStatus === 'Archived' || rawStatus === 'Withdrawn' || rawActive === false) return 'Archived';
  if (rawStatus === 'Passed' || rawPhase === 'Passed') return 'Passed';
  return 'Active';
}

function normalizeDdType(raw?: string | null): DrawdownType {
  return raw === 'trailing' ? 'trailing' : 'static';
}

function normalizeExpenseType(raw?: string | null): ExpenseType {
  if (raw === 'Challenge Fee' || raw === 'Reset Fee' || raw === 'Subscription' || raw === 'Other Fee') {
    return raw;
  }
  return 'Other Fee';
}

function normalizePayoutStatus(raw?: string | null): PayoutStatus {
  if (raw === 'Received' || raw === 'Pending' || raw === 'Processing' || raw === 'Failed') {
    return raw;
  }
  return 'Pending';
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapAccountRow(r: any): Account {
  const { cleanNotes, meta } = parseNotesAndMeta(r.notes);
  const size = Number(r.size) || 0;
  const stage = normalizeStage(r.phase, r.status);
  const status = normalizeStatus(r.status, r.phase, r.active);

  const currentBalance =
    meta.cb !== undefined
      ? Number(meta.cb)
      : r.current_balance != null
        ? Number(r.current_balance)
        : size;

  const rawPeak =
    meta.pb !== undefined
      ? Number(meta.pb)
      : r.peak_balance != null
        ? Number(r.peak_balance)
        : currentBalance;
  const peakBalance = Math.max(size, Number.isFinite(rawPeak) ? rawPeak : size, currentBalance);

  const profitTargetPct =
    meta.pt !== undefined
      ? meta.pt === null
        ? null
        : Number(meta.pt)
      : r.profit_target_pct === null
        ? null
        : r.profit_target_pct !== undefined
          ? Number(r.profit_target_pct)
          : defaultProfitTargetForStage(stage);

  return {
    _id: String(r.id),
    firm: String(r.firm || ''),
    id: String(r.account_id || ''),
    size,
    phase: stage,
    status,
    split: Number(r.split) || 80,
    date: r.date || '',
    fee: Number(r.fee) || 0,
    resets: Number(r.resets) || 0,
    notes: cleanNotes,
    currentBalance: Number.isFinite(currentBalance) ? currentBalance : size,
    peakBalance,
    dailyPnl:
      meta.dp !== undefined
        ? Number(meta.dp) || 0
        : r.daily_pnl != null
          ? Number(r.daily_pnl) || 0
          : 0,
    profitTargetPct,
    maxDdPct:
      meta.md !== undefined
        ? Number(meta.md)
        : r.max_dd_pct != null
          ? Number(r.max_dd_pct)
          : 10,
    dailyDdPct:
      meta.dd !== undefined
        ? Number(meta.dd)
        : r.daily_dd_pct != null
          ? Number(r.daily_dd_pct)
          : 5,
    ddType: normalizeDdType(meta.dt ?? r.dd_type),
    balanceUpdatedAt: meta.bu ?? r.balance_updated_at ?? null,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapExpenseRow(r: any): Expense {
  return {
    _id: String(r.id),
    date: r.date || '',
    firm: String(r.firm || ''),
    type: normalizeExpenseType(r.type),
    desc: String(r.description || ''),
    amount: Number(r.amount) || 0,
    ref: String(r.ref || ''),
    notes: String(r.notes || ''),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapPayoutRow(r: any): Payout {
  return {
    _id: String(r.id),
    date: r.date || '',
    firm: String(r.firm || ''),
    acct: String(r.account_id || ''),
    acctId: r.account_ref_id ? String(r.account_ref_id) : null,
    gross: Number(r.gross) || 0,
    split: Number(r.split) || 80,
    net: Number(r.net) || 0,
    status: normalizePayoutStatus(r.status),
    notes: String(r.notes || ''),
  };
}

export async function loadAllData(userId: string): Promise<{ data: LoadResult | null; error: string | null }> {
  const [accRes, expRes, payRes] = await Promise.all([
    supabase.from('accounts').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    supabase.from('expenses').select('*').eq('user_id', userId).order('date', { ascending: false }),
    supabase.from('payouts').select('*').eq('user_id', userId).order('date', { ascending: false }),
  ]);

  const firstError = accRes.error || expRes.error || payRes.error;
  if (firstError) {
    return { data: null, error: firstError.message || 'Failed to load data from Supabase' };
  }

  return {
    error: null,
    data: {
      accounts: (accRes.data || []).map(mapAccountRow),
      expenses: (expRes.data || []).map(mapExpenseRow),
      payouts: (payRes.data || []).map(mapPayoutRow),
    },
  };
}

function buildAccountPayload(acc: AccountInput) {
  const meta: StoredRiskMeta = {
    cb: acc.currentBalance,
    pb: acc.peakBalance,
    dp: acc.dailyPnl,
    pt: acc.profitTargetPct,
    md: acc.maxDdPct,
    dd: acc.dailyDdPct,
    dt: acc.ddType,
    bu: acc.balanceUpdatedAt ?? new Date().toISOString(),
  };

  return {
    firm: acc.firm,
    account_id: acc.id,
    size: acc.size,
    phase: acc.phase,
    status: acc.status,
    split: acc.split,
    date: acc.date || null,
    fee: acc.fee,
    resets: acc.resets,
    active: acc.status === 'Active',
    notes: serializeNotesAndMeta(acc.notes, meta),
  };
}

export async function insertAccount(userId: string, acc: AccountInput): Promise<DbMutationResult<Account>> {
  const { data, error } = await supabase
    .from('accounts')
    .insert({ user_id: userId, ...buildAccountPayload(acc) })
    .select()
    .single();

  if (error) {
    return { data: null, error: error.message };
  }
  return { data: mapAccountRow(data), error: null };
}

export async function updateAccount(id: string, acc: AccountInput): Promise<DbMutationResult<Account>> {
  const { data, error } = await supabase
    .from('accounts')
    .update(buildAccountPayload(acc))
    .eq('id', id)
    .select()
    .single();

  if (error) {
    return { data: null, error: error.message };
  }
  return { data: mapAccountRow(data), error: null };
}

export async function updateAccountBalance(
  account: Account,
  fields: { currentBalance: number; peakBalance: number; dailyPnl: number; status?: AccountStatus }
): Promise<DbMutationResult<Account>> {
  const nextStatus = fields.status ?? account.status;
  const meta: StoredRiskMeta = {
    cb: fields.currentBalance,
    pb: fields.peakBalance,
    dp: fields.dailyPnl,
    pt: account.profitTargetPct,
    md: account.maxDdPct,
    dd: account.dailyDdPct,
    dt: account.ddType,
    bu: new Date().toISOString(),
  };

  const payload: Record<string, unknown> = {
    notes: serializeNotesAndMeta(account.notes, meta),
  };
  if (fields.status) {
    payload.status = nextStatus;
    payload.active = nextStatus === 'Active';
  }

  const { data, error } = await supabase
    .from('accounts')
    .update(payload)
    .eq('id', account._id)
    .select()
    .single();

  if (error) {
    return { data: null, error: error.message };
  }
  return { data: mapAccountRow(data), error: null };
}

export async function deleteAccountById(id: string): Promise<DbMutationResult<true>> {
  const { error } = await supabase.from('accounts').delete().eq('id', id);
  if (error) return { data: null, error: error.message };
  return { data: true, error: null };
}

export async function insertExpense(userId: string, exp: ExpenseInput): Promise<DbMutationResult<Expense>> {
  const { data, error } = await supabase
    .from('expenses')
    .insert({
      user_id: userId,
      date: exp.date || null,
      firm: exp.firm,
      type: exp.type,
      description: exp.desc,
      amount: exp.amount,
      currency: 'USD',
      ref: exp.ref,
      notes: exp.notes,
    })
    .select()
    .single();
  if (error) return { data: null, error: error.message };
  return { data: mapExpenseRow(data), error: null };
}

export async function updateExpense(id: string, exp: ExpenseInput): Promise<DbMutationResult<Expense>> {
  const { data, error } = await supabase
    .from('expenses')
    .update({
      date: exp.date || null,
      firm: exp.firm,
      type: exp.type,
      description: exp.desc,
      amount: exp.amount,
      currency: 'USD',
      ref: exp.ref,
      notes: exp.notes,
    })
    .eq('id', id)
    .select()
    .single();
  if (error) return { data: null, error: error.message };
  return { data: mapExpenseRow(data), error: null };
}

export async function deleteExpenseById(id: string): Promise<DbMutationResult<true>> {
  const { error } = await supabase.from('expenses').delete().eq('id', id);
  if (error) return { data: null, error: error.message };
  return { data: true, error: null };
}

export async function insertPayout(userId: string, pay: PayoutInput): Promise<DbMutationResult<Payout>> {
  const { data, error } = await supabase
    .from('payouts')
    .insert({
      user_id: userId,
      date: pay.date || null,
      firm: pay.firm,
      account_id: pay.acct,
      account_ref_id: pay.acctId,
      gross: pay.gross,
      split: pay.split,
      net: pay.net,
      status: pay.status,
      currency: 'USD',
      notes: pay.notes,
    })
    .select()
    .single();
  if (error) return { data: null, error: error.message };
  return { data: mapPayoutRow(data), error: null };
}

export async function updatePayout(id: string, pay: PayoutInput): Promise<DbMutationResult<Payout>> {
  const { data, error } = await supabase
    .from('payouts')
    .update({
      date: pay.date || null,
      firm: pay.firm,
      account_id: pay.acct,
      account_ref_id: pay.acctId,
      gross: pay.gross,
      split: pay.split,
      net: pay.net,
      status: pay.status,
      currency: 'USD',
      notes: pay.notes,
    })
    .eq('id', id)
    .select()
    .single();
  if (error) return { data: null, error: error.message };
  return { data: mapPayoutRow(data), error: null };
}

export async function updatePayoutStatus(id: string, status: PayoutStatus): Promise<DbMutationResult<Payout>> {
  const { data, error } = await supabase
    .from('payouts')
    .update({ status })
    .eq('id', id)
    .select()
    .single();
  if (error) return { data: null, error: error.message };
  return { data: mapPayoutRow(data), error: null };
}

export async function deletePayoutById(id: string): Promise<DbMutationResult<true>> {
  const { error } = await supabase.from('payouts').delete().eq('id', id);
  if (error) return { data: null, error: error.message };
  return { data: true, error: null };
}
