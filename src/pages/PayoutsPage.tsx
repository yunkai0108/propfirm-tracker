import React, { useMemo, useState } from 'react';
import { CheckCircle2, Pencil, Plus, Search, Trash2, Wallet } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { PAYOUT_STATUSES } from '../lib/constants';
import { fmtDate, fmtUSD } from '../lib/format';
import type { Payout, PayoutStatus } from '../types';

interface PayoutsPageProps {
  payouts: Payout[];
  onOpenAdd: () => void;
  onEdit: (payout: Payout) => void;
  onMarkReceived: (payout: Payout) => Promise<void>;
  onDelete: (payout: Payout) => void;
}

export const PayoutsPage: React.FC<PayoutsPageProps> = ({
  payouts,
  onOpenAdd,
  onEdit,
  onMarkReceived,
  onDelete,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<PayoutStatus | ''>('');
  const [firmFilter, setFirmFilter] = useState('');
  const [markingId, setMarkingId] = useState<string | null>(null);

  const firms = useMemo(
    () => Array.from(new Set(payouts.map((p) => p.firm).filter(Boolean))).sort(),
    [payouts]
  );

  const stats = useMemo(() => {
    const received = payouts.filter((p) => p.status === 'Received');
    const pending = payouts.filter((p) => p.status === 'Pending' || p.status === 'Processing');
    const totalReceived = received.reduce((s, p) => s + p.net, 0);
    const totalPending = pending.reduce((s, p) => s + p.net, 0);
    // Largest payout only considers Received withdrawals (excludes Failed/Pending)
    const largestReceived = received.length > 0 ? Math.max(...received.map((p) => p.net)) : 0;

    return {
      totalReceived,
      totalPending,
      pendingCount: pending.length,
      largestReceived,
      receivedCount: received.length,
      totalCount: payouts.length,
    };
  }, [payouts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payouts
      .filter((p) => {
        if (statusFilter && p.status !== statusFilter) return false;
        if (firmFilter && p.firm !== firmFilter) return false;
        if (q) {
          const hay = `${p.firm} ${p.acct} ${p.status} ${p.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [payouts, statusFilter, firmFilter, search]);

  const handleQuickReceive = async (payout: Payout) => {
    if (markingId) return;
    setMarkingId(payout._id);
    try {
      await onMarkReceived(payout);
    } finally {
      setMarkingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">Payouts</h1>
          <p className="mt-0.5 text-xs text-zinc-400">
            Withdrawals, profit splits, and settlement status (USD)
          </p>
        </div>
        <button
          type="button"
          id="btn-add-payout"
          onClick={onOpenAdd}
          className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white"
        >
          <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
          Add Payout
        </button>
      </div>

      {/* 4 KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="surface-card rounded-xl p-5">
          <div className="text-xs font-medium text-zinc-400">Total Received</div>
          <div id="pay-total" className="font-numeric mt-2 text-2xl font-semibold text-emerald-400">
            {fmtUSD(stats.totalReceived)}
          </div>
          <div className="mt-1 text-xs text-zinc-500">Settled net withdrawals</div>
        </div>

        <div className="surface-card rounded-xl p-5">
          <div className="text-xs font-medium text-zinc-400">Pending / Processing</div>
          <div id="pay-pending" className="font-numeric mt-2 text-2xl font-semibold text-amber-400">
            {fmtUSD(stats.totalPending)}
          </div>
          <div className="mt-1 text-xs text-zinc-500">
            {stats.pendingCount} awaiting settlement
          </div>
        </div>

        <div className="surface-card rounded-xl p-5">
          <div className="text-xs font-medium text-zinc-400">Largest Payout</div>
          <div id="pay-max" className="font-numeric mt-2 text-2xl font-semibold text-zinc-100">
            {fmtUSD(stats.largestReceived)}
          </div>
          <div className="mt-1 text-xs text-zinc-500">Single received withdrawal</div>
        </div>

        <div className="surface-card rounded-xl p-5">
          <div className="text-xs font-medium text-zinc-400">Received Count</div>
          <div id="pay-count" className="font-numeric mt-2 text-2xl font-semibold text-sky-400">
            {stats.receivedCount}
          </div>
          <div className="mt-1 text-xs text-zinc-500">
            {stats.totalCount} total payout record{stats.totalCount === 1 ? '' : 's'}
          </div>
        </div>
      </section>

      {/* Table Card */}
      <section className="surface-card overflow-hidden rounded-xl">
        <div className="flex flex-col gap-3 border-b border-white/[0.07] px-5 py-3.5 lg:flex-row lg:items-center lg:justify-between">
          <h2 className="text-sm font-semibold text-zinc-100">All Payouts</h2>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search firm, account, notes..."
                aria-label="Search payouts"
                className="input-base w-full py-1.5 pl-8 text-xs sm:w-52"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as PayoutStatus | '')}
              aria-label="Filter by payout status"
              className="input-base py-1.5 text-xs sm:w-36"
            >
              <option value="">All Statuses</option>
              {PAYOUT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            {firms.length > 0 && (
              <select
                value={firmFilter}
                onChange={(e) => setFirmFilter(e.target.value)}
                aria-label="Filter payouts by firm"
                className="input-base py-1.5 text-xs sm:w-40"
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

        {payouts.length === 0 ? (
          <EmptyState
            icon={<Wallet className="h-5 w-5" />}
            title="No payouts recorded"
            description="Record funded account withdrawals to track net income and ROI."
            action={
              <button
                type="button"
                onClick={onOpenAdd}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Add First Payout
              </button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Search className="h-5 w-5" />}
            title="No matching payouts"
            description="Adjust your search or status filter."
            action={
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('');
                  setFirmFilter('');
                }}
                className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/[0.05]"
              >
                Reset Filters
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left">
              <thead>
                <tr className="border-b border-white/[0.07] bg-white/[0.015] text-[11px] font-medium text-zinc-500">
                  <th className="px-5 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Firm</th>
                  <th className="px-4 py-2.5">Account</th>
                  <th className="px-4 py-2.5 text-right">Gross</th>
                  <th className="px-4 py-2.5 text-right">Split</th>
                  <th className="px-4 py-2.5 text-right">Net Received</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] text-xs">
                {filtered.map((p) => {
                  const isPending = p.status === 'Pending' || p.status === 'Processing';
                  return (
                    <tr key={p._id} className="transition-colors hover:bg-white/[0.02]">
                      <td className="font-numeric px-5 py-3 whitespace-nowrap text-zinc-400">
                        {fmtDate(p.date)}
                      </td>
                      <td className="px-4 py-3 font-medium text-zinc-200">{p.firm}</td>
                      <td className="font-numeric px-4 py-3 text-zinc-400">{p.acct || '—'}</td>
                      <td className="font-numeric px-4 py-3 text-right text-zinc-400">
                        {fmtUSD(p.gross)}
                      </td>
                      <td className="font-numeric px-4 py-3 text-right text-zinc-300">{p.split}%</td>
                      <td
                        className={`font-numeric px-4 py-3 text-right font-medium ${
                          p.status === 'Failed' ? 'text-zinc-500 line-through' : 'text-emerald-400'
                        }`}
                      >
                        +{fmtUSD(p.net)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge label={p.status} dot />
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {isPending && (
                            <button
                              type="button"
                              disabled={markingId === p._id}
                              onClick={() => handleQuickReceive(p)}
                              title="Mark as Received"
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-400 transition-colors hover:bg-emerald-500/20 disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              {markingId === p._id ? '...' : 'Received'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEdit(p)}
                            title="Edit payout"
                            aria-label={`Edit payout ${p.firm}`}
                            className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(p)}
                            title="Delete payout"
                            aria-label={`Delete payout ${p.firm}`}
                            className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-rose-500/12 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
