import React, { useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Pencil,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import { Badge } from '../ui/Badge';
import { computeAccountRisk, fmtCompactUSD, fmtDate, fmtRelativeTime, fmtUSD } from '../../lib/format';
import type { Account, AccountStatus } from '../../types';

interface AccountCardProps {
  account: Account;
  totalSpent: number;
  totalPayouts: number;
  onEdit: (account: Account) => void;
  onReset: (account: Account) => void;
  onAdvance: (account: Account) => void;
  onDelete: (account: Account) => void;
  onQuickBalanceSave: (
    account: Account,
    update: { currentBalance: number; peakBalance: number; dailyPnl: number; status?: AccountStatus }
  ) => Promise<boolean>;
}

function barColorClass(usedPct: number, breached: boolean): string {
  if (breached || usedPct >= 80) return 'bg-rose-500';
  if (usedPct >= 55) return 'bg-amber-400';
  return 'bg-emerald-500';
}

export const AccountCard: React.FC<AccountCardProps> = ({
  account,
  totalSpent,
  totalPayouts,
  onEdit,
  onReset,
  onAdvance,
  onDelete,
  onQuickBalanceSave,
}) => {
  const [editingBal, setEditingBal] = useState(false);
  const [balInput, setBalInput] = useState(String(account.currentBalance));
  const [dailyInput, setDailyInput] = useState(String(account.dailyPnl));
  const [markBreached, setMarkBreached] = useState(false);
  const [balError, setBalError] = useState<string | null>(null);
  const [savingBal, setSavingBal] = useState(false);

  const risk = computeAccountRisk(account);
  const accountNet = totalPayouts - totalSpent;
  const isMuted = account.status === 'Archived' || account.status === 'Breached';
  const canAdvance = account.phase !== 'Funded' && (account.status === 'Active' || account.status === 'Passed');
  const canReset = account.status !== 'Archived';

  const openBalanceEditor = () => {
    setBalInput(String(account.currentBalance));
    setDailyInput(String(account.dailyPnl));
    setMarkBreached(false);
    setBalError(null);
    setEditingBal(true);
  };

  // Live preview of breach detection inside the quick balance updater
  const previewBal = parseFloat(balInput);
  const previewDaily = parseFloat(dailyInput);
  const previewRisk =
    editingBal && Number.isFinite(previewBal) && Number.isFinite(previewDaily)
      ? computeAccountRisk({
          ...account,
          currentBalance: previewBal,
          peakBalance: Math.max(account.peakBalance, previewBal),
          dailyPnl: previewDaily,
        })
      : null;

  const handleSaveBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingBal) return;
    setBalError(null);

    const parsedBal = parseFloat(balInput);
    const parsedDaily = dailyInput.trim() === '' ? 0 : parseFloat(dailyInput);
    if (!Number.isFinite(parsedBal) || parsedBal < 0) {
      setBalError('Enter a valid non-negative balance.');
      return;
    }
    if (!Number.isFinite(parsedDaily)) {
      setBalError("Enter a valid number for today's P&L.");
      return;
    }

    const nextPeak = Math.max(account.size, account.peakBalance, parsedBal);
    const nextStatus = markBreached ? 'Breached' : undefined;

    setSavingBal(true);
    try {
      const ok = await onQuickBalanceSave(account, {
        currentBalance: parsedBal,
        peakBalance: nextPeak,
        dailyPnl: parsedDaily,
        status: nextStatus,
      });
      if (ok) setEditingBal(false);
    } finally {
      setSavingBal(false);
    }
  };

  return (
    <article
      className={`surface-card flex flex-col justify-between rounded-xl p-5 transition-colors hover:border-white/[0.14] ${
        isMuted ? 'opacity-70' : ''
      }`}
    >
      <div>
        {/* Top Row: Firm, ID, Badges, Quick Icon Actions */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-xs font-medium text-zinc-400">{account.firm}</span>
              <span className="text-zinc-700">·</span>
              <span className="font-numeric text-xs text-zinc-400">{fmtCompactUSD(account.size)}</span>
            </div>
            <h3 className="font-numeric mt-0.5 truncate text-base font-semibold tracking-tight text-zinc-100">
              {account.id}
            </h3>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onEdit(account)}
              title="Edit account"
              aria-label={`Edit ${account.id}`}
              className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-100"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(account)}
              title="Delete account"
              aria-label={`Delete ${account.id}`}
              className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-rose-500/12 hover:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Stage & Status Badges */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <Badge label={account.phase} />
          <Badge label={account.status} dot />
          <Badge label={account.ddType === 'trailing' ? 'Trailing DD' : 'Static DD'} tone="zinc" />
          {account.resets > 0 && (
            <Badge label={`${account.resets} reset${account.resets > 1 ? 's' : ''}`} tone="amber" />
          )}
        </div>

        {/* Balance & P&L Section */}
        <div className="mt-4 border-t border-white/[0.06] pt-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-zinc-500">Current Balance</div>
              <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
                <span className="font-numeric text-xl font-semibold tracking-tight text-zinc-100">
                  {fmtUSD(account.currentBalance)}
                </span>
                <span
                  className={`font-numeric text-xs font-medium ${
                    risk.totalPnl > 0
                      ? 'text-emerald-400'
                      : risk.totalPnl < 0
                        ? 'text-rose-400'
                        : 'text-zinc-500'
                  }`}
                >
                  {fmtUSD(risk.totalPnl, { showPlus: true })} ({risk.totalPnlPct >= 0 ? '+' : ''}
                  {risk.totalPnlPct.toFixed(2)}%)
                </span>
              </div>
            </div>

            {!editingBal && account.status !== 'Archived' && (
              <button
                type="button"
                onClick={openBalanceEditor}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/[0.09] bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition-colors hover:border-white/20 hover:bg-white/[0.07] hover:text-white"
              >
                <SlidersHorizontal className="h-3 w-3" />
                Update
              </button>
            )}
          </div>

          {account.balanceUpdatedAt && !editingBal && (
            <div className="mt-1 text-[10px] text-zinc-500">
              Updated {fmtRelativeTime(account.balanceUpdatedAt)}
              {account.ddType === 'trailing' && (
                <span className="font-numeric ml-2 text-zinc-400">
                  · HWM {fmtUSD(account.peakBalance, { decimals: 0 })}
                </span>
              )}
            </div>
          )}

          {/* Quick Inline Balance Update Popover */}
          {editingBal && (
            <form
              onSubmit={handleSaveBalance}
              className="mt-3 rounded-lg border border-white/[0.1] bg-[#0c0d11] p-3"
            >
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[10px] font-medium text-zinc-400">
                    Current Balance ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={balInput}
                    onChange={(e) => setBalInput(e.target.value)}
                    autoFocus
                    className="input-base font-numeric py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-medium text-zinc-400">
                    Today&apos;s P&amp;L ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={dailyInput}
                    onChange={(e) => setDailyInput(e.target.value)}
                    placeholder="e.g. -450 or 1200"
                    className="input-base font-numeric py-1.5 text-xs"
                  />
                </div>
              </div>

              {previewRisk && (previewRisk.maxDdBreached || previewRisk.dailyDdBreached) && (
                <label className="mt-2.5 flex cursor-pointer items-center gap-2 rounded-md border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300">
                  <input
                    type="checkbox"
                    checked={markBreached}
                    onChange={(e) => setMarkBreached(e.target.checked)}
                    className="h-3.5 w-3.5 accent-rose-500"
                  />
                  <span>
                    Drawdown limit exceeded — mark account as <strong>Breached</strong>
                  </span>
                </label>
              )}

              {balError && <p className="mt-2 text-[11px] text-rose-400">{balError}</p>}

              <div className="mt-2.5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingBal(false)}
                  disabled={savingBal}
                  className="rounded-md px-2.5 py-1 text-[11px] font-medium text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingBal}
                  className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-white disabled:opacity-50"
                >
                  <Check className="h-3 w-3" />
                  {savingBal ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Live Risk & Target Progress Meters */}
        <div className="mt-4 space-y-3">
          {/* Profit Target Bar (only if configured) */}
          {risk.hasTarget && (
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="font-medium text-zinc-400">
                  Profit Target (
                  {account.ruleUnit === 'usd'
                    ? fmtUSD(risk.targetDollars, { decimals: 0 })
                    : `${account.profitTargetPct}%`}
                  )
                </span>
                {risk.targetHit ? (
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
                    <Sparkles className="h-3 w-3" />
                    Target Hit
                  </span>
                ) : (
                  <span className="font-numeric text-zinc-300">
                    {risk.targetProgressPct.toFixed(0)}%{' '}
                    <span className="text-zinc-500">({fmtUSD(risk.targetRemaining, { decimals: 0 })} left)</span>
                  </span>
                )}
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    risk.targetHit ? 'bg-emerald-400' : 'bg-sky-400'
                  }`}
                  style={{ width: `${Math.max(0, Math.min(100, risk.targetProgressPct))}%` }}
                />
              </div>
            </div>
          )}

          {/* Max Drawdown Meter */}
          {risk.hasMaxDd && (
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="font-medium text-zinc-400">
                  Max DD (
                  {account.ruleUnit === 'usd'
                    ? fmtUSD(risk.maxDdLimitDollars, { decimals: 0 })
                    : `${account.maxDdPct}%`}
                  )
                </span>
                <span
                  className={`font-numeric ${
                    risk.maxDdBreached
                      ? 'font-semibold text-rose-400'
                      : risk.maxDdUsedPct >= 80
                        ? 'text-rose-400'
                        : risk.maxDdUsedPct >= 55
                          ? 'text-amber-400'
                          : 'text-zinc-300'
                  }`}
                >
                  {risk.maxDdBreached ? (
                    <span className="inline-flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3" /> Breached
                    </span>
                  ) : (
                    <>
                      {fmtUSD(risk.maxDdRemainingDollars, { decimals: 0 })} buffer{' '}
                      <span className="text-zinc-500">(floor {fmtUSD(risk.maxDdFloor, { decimals: 0 })})</span>
                    </>
                  )}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${barColorClass(
                    risk.maxDdUsedPct,
                    risk.maxDdBreached
                  )}`}
                  style={{ width: `${Math.max(risk.maxDdUsedPct > 0 ? 3 : 0, Math.min(100, risk.maxDdUsedPct))}%` }}
                />
              </div>
            </div>
          )}

          {/* Daily Drawdown Meter */}
          {risk.hasDailyDd && (
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="font-medium text-zinc-400">
                  Daily DD (
                  {account.ruleUnit === 'usd'
                    ? fmtUSD(risk.dailyDdLimitDollars, { decimals: 0 })
                    : `${account.dailyDdPct}%`}
                  )
                </span>
                <span
                  className={`font-numeric ${
                    risk.dailyDdBreached
                      ? 'font-semibold text-rose-400'
                      : risk.dailyDdUsedPct >= 80
                        ? 'text-rose-400'
                        : risk.dailyDdUsedPct >= 55
                          ? 'text-amber-400'
                          : account.dailyPnl > 0
                            ? 'text-emerald-400'
                            : 'text-zinc-300'
                  }`}
                >
                  {risk.dailyDdBreached ? (
                    'Daily limit hit'
                  ) : account.dailyPnl > 0 ? (
                    `${fmtUSD(account.dailyPnl, { showPlus: true, decimals: 0 })} today`
                  ) : (
                    <>
                      {fmtUSD(risk.dailyDdRemainingDollars, { decimals: 0 })} left{' '}
                      {account.dailyPnl < 0 && (
                        <span className="text-zinc-500">({fmtUSD(account.dailyPnl, { decimals: 0 })})</span>
                      )}
                    </>
                  )}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${barColorClass(
                    risk.dailyDdUsedPct,
                    risk.dailyDdBreached
                  )}`}
                  style={{
                    width: `${Math.max(risk.dailyDdUsedPct > 0 ? 3 : 0, Math.min(100, risk.dailyDdUsedPct))}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Compact Account Metadata & Cashflow */}
        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-3.5 text-[11px]">
          <div>
            <div className="text-zinc-500">Split</div>
            <div className="font-numeric mt-0.5 font-medium text-zinc-200">{account.split}%</div>
          </div>
          <div>
            <div className="text-zinc-500">Spent</div>
            <div className="font-numeric mt-0.5 font-medium text-rose-400">
              {totalSpent > 0 ? fmtUSD(totalSpent, { decimals: 0 }) : '$0'}
            </div>
          </div>
          <div>
            <div className="text-zinc-500">Net Cash</div>
            <div
              className={`font-numeric mt-0.5 font-medium ${
                accountNet > 0 ? 'text-emerald-400' : accountNet < 0 ? 'text-rose-400' : 'text-zinc-400'
              }`}
            >
              {fmtUSD(accountNet, { showPlus: true, decimals: 0 })}
            </div>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-500">
          <span>Started {fmtDate(account.date)}</span>
          {totalPayouts > 0 && (
            <span className="font-numeric text-emerald-400/90">Payouts {fmtUSD(totalPayouts, { decimals: 0 })}</span>
          )}
        </div>

        {account.notes && (
          <p className="mt-2.5 line-clamp-2 border-t border-white/[0.05] pt-2 text-[11px] leading-relaxed text-zinc-400">
            {account.notes}
          </p>
        )}
      </div>

      {/* Bottom Action Row */}
      <div className="mt-4 flex items-center gap-2 border-t border-white/[0.06] pt-3.5">
        {canAdvance && (
          <button
            type="button"
            onClick={() => onAdvance(account)}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              risk.targetHit
                ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                : 'border border-white/10 bg-white/[0.04] text-zinc-200 hover:bg-white/[0.08]'
            }`}
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
            Advance Stage
          </button>
        )}
        {canReset && (
          <button
            type="button"
            onClick={() => onReset(account)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/20 bg-amber-500/8 px-3 py-1.5 text-xs font-medium text-amber-400 transition-colors hover:bg-amber-500/15 ${
              !canAdvance ? 'flex-1' : ''
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        )}
      </div>
    </article>
  );
};
