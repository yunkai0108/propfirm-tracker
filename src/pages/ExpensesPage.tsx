import React, { useMemo, useState } from 'react';
import { CreditCard, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { EXPENSE_TYPES } from '../lib/constants';
import { fmtDate, fmtUSD } from '../lib/format';
import type { Expense, ExpenseType } from '../types';

interface ExpensesPageProps {
  expenses: Expense[];
  onOpenAdd: () => void;
  onEdit: (expense: Expense) => void;
  onDelete: (expense: Expense) => void;
}

export const ExpensesPage: React.FC<ExpensesPageProps> = ({
  expenses,
  onOpenAdd,
  onEdit,
  onDelete,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<ExpenseType | ''>('');
  const [firmFilter, setFirmFilter] = useState('');

  const firms = useMemo(
    () => Array.from(new Set(expenses.map((e) => e.firm).filter(Boolean))).sort(),
    [expenses]
  );

  const stats = useMemo(() => {
    const total = expenses.reduce((s, e) => s + e.amount, 0);
    const challenges = expenses.filter((e) => e.type === 'Challenge Fee');
    const resets = expenses.filter((e) => e.type === 'Reset Fee');
    const subs = expenses.filter((e) => e.type === 'Subscription');
    return {
      total,
      challengeSum: challenges.reduce((s, e) => s + e.amount, 0),
      challengeCount: challenges.length,
      resetSum: resets.reduce((s, e) => s + e.amount, 0),
      resetCount: resets.length,
      subSum: subs.reduce((s, e) => s + e.amount, 0),
      subCount: subs.length,
    };
  }, [expenses]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses
      .filter((e) => {
        if (typeFilter && e.type !== typeFilter) return false;
        if (firmFilter && e.firm !== firmFilter) return false;
        if (q) {
          const hay = `${e.firm} ${e.type} ${e.desc} ${e.ref} ${e.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [expenses, typeFilter, firmFilter, search]);

  const filteredSum = useMemo(() => filtered.reduce((s, e) => s + e.amount, 0), [filtered]);
  const isFiltered = Boolean(search.trim() || typeFilter || firmFilter);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">Expenses</h1>
          <p className="mt-0.5 text-xs text-zinc-400">
            Challenge fees, account resets, subscriptions &amp; activation costs (USD)
          </p>
        </div>
        <button
          type="button"
          id="btn-add-expense"
          onClick={onOpenAdd}
          className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white"
        >
          <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
          Add Expense
        </button>
      </div>

      {/* 4 KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="surface-card rounded-xl p-5">
          <div className="text-xs font-medium text-zinc-400">Total Spent</div>
          <div id="exp-total" className="font-numeric mt-2 text-2xl font-semibold text-rose-400">
            {fmtUSD(stats.total)}
          </div>
          <div className="mt-1 text-xs text-zinc-500">
            {expenses.length} total record{expenses.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="surface-card rounded-xl p-5">
          <div className="text-xs font-medium text-zinc-400">Challenge Fees</div>
          <div id="exp-challenge" className="font-numeric mt-2 text-2xl font-semibold text-zinc-100">
            {fmtUSD(stats.challengeSum)}
          </div>
          <div className="mt-1 text-xs text-zinc-500">
            {stats.challengeCount} challenge{stats.challengeCount === 1 ? '' : 's'}
          </div>
        </div>

        <div className="surface-card rounded-xl p-5">
          <div className="text-xs font-medium text-zinc-400">Reset Fees</div>
          <div id="exp-resets" className="font-numeric mt-2 text-2xl font-semibold text-amber-400">
            {fmtUSD(stats.resetSum)}
          </div>
          <div className="mt-1 text-xs text-zinc-500">
            {stats.resetCount} reset{stats.resetCount === 1 ? '' : 's'}
          </div>
        </div>

        <div className="surface-card rounded-xl p-5">
          <div className="text-xs font-medium text-zinc-400">Subscriptions</div>
          <div id="exp-sub" className="font-numeric mt-2 text-2xl font-semibold text-sky-400">
            {fmtUSD(stats.subSum)}
          </div>
          <div className="mt-1 text-xs text-zinc-500">
            {stats.subCount} recurring charge{stats.subCount === 1 ? '' : 's'}
          </div>
        </div>
      </section>

      {/* Table Card */}
      <section className="surface-card overflow-hidden rounded-xl">
        <div className="flex flex-col gap-3 border-b border-white/[0.07] px-5 py-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-semibold text-zinc-100">All Expenses</h2>
            {isFiltered && (
              <span className="font-numeric rounded-md bg-white/[0.05] px-2 py-0.5 text-[11px] text-zinc-300">
                {filtered.length} shown · {fmtUSD(filteredSum)}
              </span>
            )}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search firm, account, desc..."
                aria-label="Search expenses"
                className="input-base w-full py-1.5 pl-8 text-xs sm:w-52"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as ExpenseType | '')}
              aria-label="Filter by expense category"
              className="input-base py-1.5 text-xs sm:w-40"
            >
              <option value="">All Categories</option>
              {EXPENSE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            {firms.length > 0 && (
              <select
                value={firmFilter}
                onChange={(e) => setFirmFilter(e.target.value)}
                aria-label="Filter expenses by firm"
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

        {expenses.length === 0 ? (
          <EmptyState
            icon={<CreditCard className="h-5 w-5" />}
            title="No expenses recorded"
            description="Log challenge fees, resets, or subscriptions to track your true ROI."
            action={
              <button
                type="button"
                onClick={onOpenAdd}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Add First Expense
              </button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Search className="h-5 w-5" />}
            title="No matching expenses"
            description="Adjust your search or category filter."
            action={
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setTypeFilter('');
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
            <table className="w-full min-w-[740px] border-collapse text-left">
              <thead>
                <tr className="border-b border-white/[0.07] bg-white/[0.015] text-[11px] font-medium text-zinc-500">
                  <th className="px-5 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Firm</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Description</th>
                  <th className="px-4 py-2.5">Account Ref</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                  <th className="px-5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] text-xs">
                {filtered.map((e) => (
                  <tr key={e._id} className="transition-colors hover:bg-white/[0.02]">
                    <td className="font-numeric px-5 py-3 whitespace-nowrap text-zinc-400">
                      {fmtDate(e.date)}
                    </td>
                    <td className="px-4 py-3 font-medium text-zinc-200">{e.firm}</td>
                    <td className="px-4 py-3">
                      <Badge label={e.type} />
                    </td>
                    <td className="max-w-[220px] truncate px-4 py-3 text-zinc-400" title={e.desc || e.notes}>
                      {e.desc || '—'}
                    </td>
                    <td className="font-numeric px-4 py-3 text-zinc-400">{e.ref || '—'}</td>
                    <td className="font-numeric px-4 py-3 text-right font-medium text-rose-400">
                      -{fmtUSD(e.amount)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onEdit(e)}
                          title="Edit expense"
                          aria-label={`Edit expense ${e.firm}`}
                          className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(e)}
                          title="Delete expense"
                          aria-label={`Delete expense ${e.firm}`}
                          className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-rose-500/12 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
