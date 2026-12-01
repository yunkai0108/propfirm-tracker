import React, { useMemo, useState } from 'react';
import { Briefcase, Plus, Search } from 'lucide-react';
import { AccountCard } from '../components/accounts/AccountCard';
import { EmptyState } from '../components/ui/EmptyState';
import { computeAccountRisk, fmtCompactUSD } from '../lib/format';
import type { Account, AccountStatus, Expense, Payout } from '../types';

type FilterTab = 'all' | 'active' | 'funded' | 'challenges' | 'passed' | 'breached' | 'archived';

interface AccountsPageProps {
  accounts: Account[];
  expenses: Expense[];
  payouts: Payout[];
  onOpenAdd: () => void;
  onEdit: (account: Account) => void;
  onReset: (account: Account) => void;
  onAdvance: (account: Account) => void;
  onDelete: (account: Account) => void;
  onQuickBalanceSave: (
    account: Account,
    update: { currentBalance: number; peakBalance: number; dailyPnl: number; status?: AccountStatus }
  ) => Promise<boolean>;
}

const FILTER_TABS: { id: FilterTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'funded', label: 'Funded' },
  { id: 'challenges', label: 'Challenges' },
  { id: 'passed', label: 'Passed' },
  { id: 'breached', label: 'Breached' },
  { id: 'archived', label: 'Archived' },
];

export const AccountsPage: React.FC<AccountsPageProps> = ({
  accounts,
  expenses,
  payouts,
  onOpenAdd,
  onEdit,
  onReset,
  onAdvance,
  onDelete,
  onQuickBalanceSave,
}) => {
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<FilterTab>('all');
  const [firmFilter, setFirmFilter] = useState('');

  const firms = useMemo(
    () => Array.from(new Set(accounts.map((a) => a.firm).filter(Boolean))).sort(),
    [accounts]
  );

  // Per-account spend & payout totals without double-counting challenge fee
  const cashflowByAccount = useMemo(() => {
    const map = new Map<string, { spent: number; payouts: number }>();
    accounts.forEach((acc) => {
      const refLower = acc.id.trim().toLowerCase();
      const firmLower = acc.firm.trim().toLowerCase();

      const linkedExps = expenses.filter(
        (e) =>
          e.ref.trim().toLowerCase() === refLower &&
          e.firm.trim().toLowerCase() === firmLower
      );
      const linkedExpSum = linkedExps.reduce((s, e) => s + e.amount, 0);
      const hasChallengeFeeRow = linkedExps.some((e) => e.type === 'Challenge Fee');
      const spent = linkedExpSum + (hasChallengeFeeRow ? 0 : acc.fee);

      const linkedPays = payouts.filter(
        (p) =>
          p.status === 'Received' &&
          (p.acctId === acc._id ||
            (p.acct.trim().toLowerCase() === refLower &&
              p.firm.trim().toLowerCase() === firmLower))
      );
      const paySum = linkedPays.reduce((s, p) => s + p.net, 0);
      map.set(acc._id, { spent, payouts: paySum });
    });
    return map;
  }, [accounts, expenses, payouts]);

  const summary = useMemo(() => {
    const activeAccounts = accounts.filter((a) => a.status === 'Active');
    const fundedActive = activeAccounts.filter((a) => a.phase === 'Funded');
    const fundedCapital = fundedActive.reduce((s, a) => s + a.size, 0);
    const activeChallenges = activeAccounts.filter((a) => a.phase !== 'Funded');
    const atRiskCount = activeAccounts.filter((a) => computeAccountRisk(a).severity !== 'healthy').length;
    return {
      total: accounts.length,
      fundedCount: fundedActive.length,
      fundedCapital,
      challengesCount: activeChallenges.length,
      atRiskCount,
    };
  }, [accounts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((a) => {
      if (tab === 'active' && a.status !== 'Active') return false;
      if (tab === 'funded' && a.phase !== 'Funded') return false;
      if (tab === 'challenges' && a.phase === 'Funded') return false;
      if (tab === 'passed' && a.status !== 'Passed') return false;
      if (tab === 'breached' && a.status !== 'Breached') return false;
      if (tab === 'archived' && a.status !== 'Archived') return false;
      if (firmFilter && a.firm !== firmFilter) return false;
      if (q) {
        const hay = `${a.firm} ${a.id} ${a.phase} ${a.status} ${a.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [accounts, tab, firmFilter, search]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">Accounts</h1>
          <p className="mt-0.5 text-xs text-zinc-400">
            Track live balances, static &amp; trailing drawdown buffers, and stage progression
          </p>
        </div>

        <button
          type="button"
          id="btn-add-account"
          onClick={onOpenAdd}
          className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white"
        >
          <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
          Add Account
        </button>
      </div>

      {/* Compact Summary Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="surface-card rounded-xl p-4">
          <div className="text-[11px] font-medium text-zinc-400">Funded Capital</div>
          <div className="font-numeric mt-1 text-xl font-semibold text-emerald-400">
            {fmtCompactUSD(summary.fundedCapital)}
          </div>
          <div className="mt-0.5 text-[11px] text-zinc-500">
            {summary.fundedCount} active funded
          </div>
        </div>

        <div className="surface-card rounded-xl p-4">
          <div className="text-[11px] font-medium text-zinc-400">Active Challenges</div>
          <div className="font-numeric mt-1 text-xl font-semibold text-sky-400">
            {summary.challengesCount}
          </div>
          <div className="mt-0.5 text-[11px] text-zinc-500">Phase 1 &amp; Phase 2</div>
        </div>

        <div className="surface-card rounded-xl p-4">
          <div className="text-[11px] font-medium text-zinc-400">Total Accounts</div>
          <div className="font-numeric mt-1 text-xl font-semibold text-zinc-100">{summary.total}</div>
          <div className="mt-0.5 text-[11px] text-zinc-500">All-time portfolio</div>
        </div>

        <div className="surface-card rounded-xl p-4">
          <div className="text-[11px] font-medium text-zinc-400">Drawdown Alerts</div>
          <div
            className={`font-numeric mt-1 text-xl font-semibold ${
              summary.atRiskCount > 0 ? 'text-amber-400' : 'text-emerald-400'
            }`}
          >
            {summary.atRiskCount}
          </div>
          <div className="mt-0.5 text-[11px] text-zinc-500">
            {summary.atRiskCount > 0 ? 'Active accounts ≥55% DD' : 'All active buffers healthy'}
          </div>
        </div>
      </section>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/[0.08] bg-[#111216] p-1">
          {FILTER_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                tab === t.id
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search firm, ID, notes..."
              aria-label="Search accounts"
              className="input-base w-full py-1.5 pl-8 text-xs sm:w-52"
            />
          </div>

          {firms.length > 0 && (
            <select
              value={firmFilter}
              onChange={(e) => setFirmFilter(e.target.value)}
              aria-label="Filter by prop firm"
              className="input-base py-1.5 text-xs sm:w-44"
            >
              <option value="">All Firms</option>
              {firms.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Cards Grid */}
      {accounts.length === 0 ? (
        <div className="surface-card rounded-xl">
          <EmptyState
            icon={<Briefcase className="h-5 w-5" />}
            title="No prop firm accounts yet"
            description="Add your first challenge or funded account to track balances, drawdown buffers, and targets."
            action={
              <button
                type="button"
                onClick={onOpenAdd}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Your First Account
              </button>
            }
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="surface-card rounded-xl">
          <EmptyState
            icon={<Search className="h-5 w-5" />}
            title="No matching accounts"
            description="Try clearing your search or switching the stage/status filter."
            action={
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setTab('all');
                  setFirmFilter('');
                }}
                className="rounded-lg border border-white/10 px-3.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/[0.05]"
              >
                Reset Filters
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((acc) => {
            const cf = cashflowByAccount.get(acc._id) ?? { spent: acc.fee, payouts: 0 };
            return (
              <AccountCard
                key={acc._id}
                account={acc}
                totalSpent={cf.spent}
                totalPayouts={cf.payouts}
                onEdit={onEdit}
                onReset={onReset}
                onAdvance={onAdvance}
                onDelete={onDelete}
                onQuickBalanceSave={onQuickBalanceSave}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};
