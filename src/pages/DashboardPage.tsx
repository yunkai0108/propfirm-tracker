import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Briefcase,
  CreditCard,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { TIME_RANGES } from '../lib/constants';
import {
  computeAccountRisk,
  fmtCompactUSD,
  fmtDate,
  fmtUSD,
  isInTimeRange,
} from '../lib/format';
import type { Account, Expense, PageId, Payout, TimeRange } from '../types';

interface DashboardPageProps {
  accounts: Account[];
  expenses: Expense[];
  payouts: Payout[];
  onNavigate: (page: PageId) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  accounts,
  expenses,
  payouts,
  onNavigate,
}) => {
  const [range, setRange] = useState<TimeRange>('all');

  const filteredExpenses = useMemo(
    () => expenses.filter((e) => isInTimeRange(e.date, range)),
    [expenses, range]
  );

  const filteredPayouts = useMemo(
    () => payouts.filter((p) => isInTimeRange(p.date, range)),
    [payouts, range]
  );

  const metrics = useMemo(() => {
    const totalExpenses = filteredExpenses.reduce((s, e) => s + e.amount, 0);
    const receivedPayouts = filteredPayouts.filter((p) => p.status === 'Received');
    const pendingPayouts = filteredPayouts.filter(
      (p) => p.status === 'Pending' || p.status === 'Processing'
    );
    const totalReceived = receivedPayouts.reduce((s, p) => s + p.net, 0);
    const totalPending = pendingPayouts.reduce((s, p) => s + p.net, 0);
    const netPnL = totalReceived - totalExpenses;
    const hasRoi = totalExpenses > 0;
    const netRoi = hasRoi ? ((totalReceived - totalExpenses) / totalExpenses) * 100 : null;

    const fundedActive = accounts.filter((a) => a.phase === 'Funded' && a.status === 'Active');
    const fundedCapital = fundedActive.reduce((s, a) => s + a.size, 0);
    const activeChallenges = accounts.filter(
      (a) => a.phase !== 'Funded' && a.status === 'Active'
    );
    const challengeCapital = activeChallenges.reduce((s, a) => s + a.size, 0);

    return {
      totalExpenses,
      totalReceived,
      totalPending,
      netPnL,
      netRoi,
      fundedActiveCount: fundedActive.length,
      fundedCapital,
      activeChallengesCount: activeChallenges.length,
      challengeCapital,
    };
  }, [accounts, filteredExpenses, filteredPayouts]);

  // Build monthly cashflow series (last 6-12 months that have activity, or last 6 months)
  const monthlyChartData = useMemo(() => {
    const map = new Map<string, { key: string; label: string; payouts: number; expenses: number }>();

    const addEntry = (dateStr: string, field: 'payouts' | 'expenses', amount: number) => {
      if (!dateStr || dateStr.length < 7) return;
      const key = dateStr.slice(0, 7); // YYYY-MM
      const [y, m] = key.split('-').map(Number);
      if (Number.isNaN(y) || Number.isNaN(m)) return;
      const existing = map.get(key) || {
        key,
        label: new Date(y, m - 1, 1).toLocaleDateString('en-US', {
          month: 'short',
          year: '2-digit',
        }),
        payouts: 0,
        expenses: 0,
      };
      existing[field] = parseFloat((existing[field] + amount).toFixed(2));
      map.set(key, existing);
    };

    filteredExpenses.forEach((e) => addEntry(e.date, 'expenses', e.amount));
    filteredPayouts
      .filter((p) => p.status === 'Received')
      .forEach((p) => addEntry(p.date, 'payouts', p.net));

    return Array.from(map.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(-12);
  }, [filteredExpenses, filteredPayouts]);

  const recentExpenses = useMemo(
    () =>
      filteredExpenses
        .slice()
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
        .slice(0, 5),
    [filteredExpenses]
  );

  const recentPayouts = useMemo(
    () =>
      filteredPayouts
        .slice()
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
        .slice(0, 5),
    [filteredPayouts]
  );

  const activeWatchlist = useMemo(() => {
    return accounts
      .filter((a) => a.status === 'Active')
      .sort((a, b) => {
        if (a.phase === 'Funded' && b.phase !== 'Funded') return -1;
        if (b.phase === 'Funded' && a.phase !== 'Funded') return 1;
        return b.size - a.size;
      });
  }, [accounts]);

  const rangeLabel = TIME_RANGES.find((r) => r.id === range)?.label ?? 'All Time';

  return (
    <div className="space-y-6">
      {/* Header + Time Range Filter */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">Dashboard</h1>
          <p className="mt-0.5 text-xs text-zinc-400">
            Cashflow performance &amp; active account risk · {rangeLabel}
          </p>
        </div>

        <div
          className="inline-flex w-fit items-center rounded-lg border border-white/[0.08] bg-[#111216] p-1"
          role="group"
          aria-label="Time range filter"
        >
          {TIME_RANGES.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                range === opt.id
                  ? 'bg-zinc-100 text-zinc-950 shadow-xs'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Hero Net P&L Banner */}
      <section className="surface-card rounded-xl p-5 sm:p-6">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3 md:items-center md:divide-x md:divide-white/[0.07]">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium text-zinc-400">
              <span>Net Cash P&amp;L</span>
              {metrics.netPnL >= 0 ? (
                <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5 text-rose-400" />
              )}
            </div>
            <div
              id="dash-net"
              className={`font-numeric mt-1.5 text-3xl font-semibold tracking-tight sm:text-4xl ${
                metrics.netPnL > 0
                  ? 'text-emerald-400'
                  : metrics.netPnL < 0
                    ? 'text-rose-400'
                    : 'text-zinc-100'
              }`}
            >
              {fmtUSD(metrics.netPnL, { showPlus: metrics.netPnL !== 0 })}
            </div>
            <div className="mt-1 text-xs text-zinc-500">Received payouts minus expenses</div>
          </div>

          <div className="min-w-0 md:pl-6">
            <div className="text-xs font-medium text-zinc-400">Total Invested</div>
            <div
              id="dash-invested"
              className="font-numeric mt-1.5 text-2xl font-semibold tracking-tight text-zinc-100"
            >
              {fmtUSD(metrics.totalExpenses)}
            </div>
            <div className="mt-1 text-xs text-zinc-500">
              {filteredExpenses.length} expense record{filteredExpenses.length === 1 ? '' : 's'}
            </div>
          </div>

          <div className="min-w-0 md:pl-6">
            <div className="text-xs font-medium text-zinc-400">Payouts Received</div>
            <div
              id="dash-payouts"
              className="font-numeric mt-1.5 text-2xl font-semibold tracking-tight text-emerald-400"
            >
              {fmtUSD(metrics.totalReceived)}
            </div>
            <div className="mt-1 text-xs text-zinc-500">
              {metrics.totalPending > 0 ? (
                <span className="font-numeric text-amber-400">
                  +{fmtUSD(metrics.totalPending)} pending
                </span>
              ) : (
                'All payouts settled'
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 4 KPI Stat Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="surface-card rounded-xl p-5">
          <div className="text-xs font-medium text-zinc-400">Funded Accounts</div>
          <div id="dash-funded" className="font-numeric mt-2 text-2xl font-semibold text-emerald-400">
            {metrics.fundedActiveCount}
          </div>
          <div className="font-numeric mt-1 text-xs text-zinc-500">
            {metrics.fundedCapital > 0
              ? `${fmtCompactUSD(metrics.fundedCapital)} active capital`
              : 'No active funded accounts'}
          </div>
        </div>

        <div className="surface-card rounded-xl p-5">
          <div className="text-xs font-medium text-zinc-400">Active Challenges</div>
          <div id="dash-challenges" className="font-numeric mt-2 text-2xl font-semibold text-sky-400">
            {metrics.activeChallengesCount}
          </div>
          <div className="font-numeric mt-1 text-xs text-zinc-500">
            {accounts.length} total account{accounts.length === 1 ? '' : 's'} all-time
          </div>
        </div>

        <div className="surface-card rounded-xl p-5">
          <div className="text-xs font-medium text-zinc-400">Total Expenses</div>
          <div id="dash-expenses" className="font-numeric mt-2 text-2xl font-semibold text-rose-400">
            {fmtUSD(metrics.totalExpenses)}
          </div>
          <div className="mt-1 text-xs text-zinc-500">Challenges, resets &amp; fees</div>
        </div>

        <div className="surface-card rounded-xl p-5">
          <div className="text-xs font-medium text-zinc-400">Net ROI</div>
          <div
            id="dash-roi"
            className={`font-numeric mt-2 text-2xl font-semibold ${
              metrics.netRoi === null
                ? 'text-zinc-400'
                : metrics.netRoi >= 0
                  ? 'text-emerald-400'
                  : 'text-rose-400'
            }`}
          >
            {metrics.netRoi === null
              ? '—'
              : `${metrics.netRoi > 0 ? '+' : ''}${metrics.netRoi.toFixed(1)}%`}
          </div>
          <div className="mt-1 text-xs text-zinc-500">(payouts − expenses) / expenses</div>
        </div>
      </section>

      {/* Monthly Cashflow Chart */}
      <section className="surface-card rounded-xl p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">Monthly Cashflow</h2>
            <p className="text-xs text-zinc-500">Received payouts vs. expenses by month (USD)</p>
          </div>
          <div className="flex items-center gap-4 text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs bg-emerald-400" />
              Payouts
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs bg-rose-400" />
              Expenses
            </span>
          </div>
        </div>

        {monthlyChartData.length === 0 ? (
          <div className="flex h-52 items-center justify-center rounded-lg border border-dashed border-white/[0.07] text-xs text-zinc-500">
            Record expenses or payouts to visualize monthly cashflow.
          </div>
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#71717a', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => fmtCompactUSD(v)}
                  tick={{ fill: '#71717a', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                  contentStyle={{
                    backgroundColor: '#16181e',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '0.5rem',
                    fontSize: '12px',
                    fontFamily: 'JetBrains Mono',
                  }}
                  labelStyle={{ color: '#e4e4e7', marginBottom: '4px', fontFamily: 'Inter' }}
                  formatter={(value: number, name: string) => [
                    fmtUSD(value),
                    name === 'payouts' ? 'Payouts' : 'Expenses',
                  ]}
                />
                <Bar
                  dataKey="payouts"
                  fill="#10b981"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="expenses"
                  fill="#f43f5e"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Active Accounts Risk Watchlist */}
      <section className="surface-card overflow-hidden rounded-xl">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">Active Accounts Watchlist</h2>
            <p className="text-xs text-zinc-500">Live balance, target progress, and drawdown buffer</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('accounts')}
            className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.05] hover:text-white"
          >
            Manage
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {activeWatchlist.length === 0 ? (
          <EmptyState
            icon={<Briefcase className="h-4 w-4" />}
            title="No active accounts"
            description="Add a prop firm challenge or funded account to monitor drawdown buffers and targets."
            action={
              <button
                type="button"
                onClick={() => onNavigate('accounts')}
                className="rounded-lg bg-zinc-100 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white"
              >
                Open Accounts
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr className="border-b border-white/[0.07] bg-white/[0.015] text-[11px] font-medium text-zinc-500">
                  <th className="px-5 py-2.5">Account</th>
                  <th className="px-4 py-2.5">Stage</th>
                  <th className="px-4 py-2.5">Balance &amp; P&amp;L</th>
                  <th className="px-4 py-2.5">Max DD Buffer</th>
                  <th className="px-4 py-2.5">Target</th>
                  <th className="px-5 py-2.5 text-right">Split</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] text-xs">
                {activeWatchlist.map((acc) => {
                  const risk = computeAccountRisk(acc);
                  return (
                    <tr
                      key={acc._id}
                      onClick={() => onNavigate('accounts')}
                      className="cursor-pointer transition-colors hover:bg-white/[0.025]"
                    >
                      <td className="px-5 py-3">
                        <div className="font-medium text-zinc-100">{acc.firm}</div>
                        <div className="font-numeric text-[11px] text-zinc-500">
                          {acc.id} · {fmtCompactUSD(acc.size)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge label={acc.phase} />
                      </td>
                      <td className="font-numeric px-4 py-3">
                        <div className="text-zinc-100">{fmtUSD(acc.currentBalance)}</div>
                        <div
                          className={`text-[11px] ${
                            risk.totalPnl > 0
                              ? 'text-emerald-400'
                              : risk.totalPnl < 0
                                ? 'text-rose-400'
                                : 'text-zinc-500'
                          }`}
                        >
                          {fmtUSD(risk.totalPnl, { showPlus: true })} ({risk.totalPnlPct >= 0 ? '+' : ''}
                          {risk.totalPnlPct.toFixed(1)}%)
                        </div>
                      </td>
                      <td className="font-numeric px-4 py-3">
                        {risk.hasMaxDd ? (
                          <div className="w-32">
                            <div className="flex justify-between text-[11px]">
                              <span
                                className={
                                  risk.maxDdBreached || risk.maxDdUsedPct >= 80
                                    ? 'text-rose-400'
                                    : risk.maxDdUsedPct >= 55
                                      ? 'text-amber-400'
                                      : 'text-zinc-300'
                                }
                              >
                                {risk.maxDdBreached
                                  ? 'Breached'
                                  : fmtUSD(risk.maxDdRemainingDollars, { decimals: 0 })}
                              </span>
                              <span className="text-zinc-500">{risk.maxDdUsedPct.toFixed(0)}%</span>
                            </div>
                            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                              <div
                                className={`h-full rounded-full ${
                                  risk.maxDdBreached || risk.maxDdUsedPct >= 80
                                    ? 'bg-rose-500'
                                    : risk.maxDdUsedPct >= 55
                                      ? 'bg-amber-400'
                                      : 'bg-emerald-500'
                                }`}
                                style={{ width: `${Math.max(risk.maxDdUsedPct > 0 ? 4 : 0, risk.maxDdUsedPct)}%` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <span className="text-zinc-500">—</span>
                        )}
                      </td>
                      <td className="font-numeric px-4 py-3">
                        {risk.hasTarget ? (
                          risk.targetHit ? (
                            <Badge label="Target Hit" tone="emerald" />
                          ) : (
                            <span className="text-zinc-300">{risk.targetProgressPct.toFixed(0)}%</span>
                          )
                        ) : (
                          <span className="text-zinc-500">Funded</span>
                        )}
                      </td>
                      <td className="font-numeric px-5 py-3 text-right text-emerald-400">
                        {acc.split}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recent Expenses & Recent Payouts */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="surface-card overflow-hidden rounded-xl">
          <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-zinc-100">Recent Expenses</h2>
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] px-2.5 py-1 text-xs font-medium text-zinc-300 hover:bg-white/[0.05] hover:text-white"
            >
              View All
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          {recentExpenses.length === 0 ? (
            <EmptyState
              icon={<CreditCard className="h-4 w-4" />}
              title="No expenses in range"
              description="Challenge fees, resets, and subscriptions will show up here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-white/[0.07] bg-white/[0.015] text-[11px] font-medium text-zinc-500">
                    <th className="px-5 py-2.5">Date</th>
                    <th className="px-4 py-2.5">Firm</th>
                    <th className="px-4 py-2.5">Category</th>
                    <th className="px-5 py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] text-xs">
                  {recentExpenses.map((e) => (
                    <tr key={e._id} className="hover:bg-white/[0.02]">
                      <td className="font-numeric px-5 py-3 whitespace-nowrap text-zinc-400">
                        {fmtDate(e.date)}
                      </td>
                      <td className="px-4 py-3 font-medium text-zinc-200">{e.firm}</td>
                      <td className="px-4 py-3">
                        <Badge label={e.type} />
                      </td>
                      <td className="font-numeric px-5 py-3 text-right whitespace-nowrap text-rose-400">
                        -{fmtUSD(e.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="surface-card overflow-hidden rounded-xl">
          <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-zinc-100">Recent Payouts</h2>
            <button
              type="button"
              onClick={() => onNavigate('payouts')}
              className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] px-2.5 py-1 text-xs font-medium text-zinc-300 hover:bg-white/[0.05] hover:text-white"
            >
              View All
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          {recentPayouts.length === 0 ? (
            <EmptyState
              icon={<Wallet className="h-4 w-4" />}
              title="No payouts in range"
              description="Log withdrawals from your funded accounts to track net cashflow."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-white/[0.07] bg-white/[0.015] text-[11px] font-medium text-zinc-500">
                    <th className="px-5 py-2.5">Date</th>
                    <th className="px-4 py-2.5">Firm</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-5 py-2.5 text-right">Net</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] text-xs">
                  {recentPayouts.map((p) => (
                    <tr key={p._id} className="hover:bg-white/[0.02]">
                      <td className="font-numeric px-5 py-3 whitespace-nowrap text-zinc-400">
                        {fmtDate(p.date)}
                      </td>
                      <td className="px-4 py-3 font-medium text-zinc-200">{p.firm}</td>
                      <td className="px-4 py-3">
                        <Badge label={p.status} dot />
                      </td>
                      <td
                        className={`font-numeric px-5 py-3 text-right whitespace-nowrap ${
                          p.status === 'Failed' ? 'text-zinc-500 line-through' : 'text-emerald-400'
                        }`}
                      >
                        +{fmtUSD(p.net)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
