import type { Account, TimeRange } from '../types';

/**
 * Formats a USD amount, preserving the minus sign for negative numbers.
 */
export function fmtUSD(value: number | null | undefined, options?: { showPlus?: boolean; decimals?: number }): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '$0.00';
  const decimals = options?.decimals ?? 2;
  const absFormatted = Math.abs(num).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  if (num < 0) return `-$${absFormatted}`;
  if (num > 0 && options?.showPlus) return `+$${absFormatted}`;
  return `$${absFormatted}`;
}

/**
 * Formats compact dollar amounts like $100k, $25k, $1.5M for account sizes & chart axes.
 */
export function fmtCompactUSD(value: number | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '$0';
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  if (abs >= 1_000_000) {
    return `${sign}$${(abs / 1_000_000).toFixed(abs % 1_000_000 === 0 ? 0 : 1)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}$${(abs / 1_000).toFixed(abs % 1_000 === 0 ? 0 : 1)}k`;
  }
  return `${sign}$${abs.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

/**
 * Returns today's date in the user's LOCAL timezone as YYYY-MM-DD (fixes UTC off-by-one bug).
 */
export function todayLocalISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formats a YYYY-MM-DD string for display safely without timezone drift.
 */
export function fmtDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Formats an ISO timestamp into a concise relative string ("just now", "2h ago", "3d ago").
 */
export function fmtRelativeTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/**
 * Checks whether a YYYY-MM-DD record date falls inside the selected Dashboard time range.
 */
export function isInTimeRange(dateStr: string | null | undefined, range: TimeRange): boolean {
  if (range === 'all') return true;
  if (!dateStr) return false;
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return false;

  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (range === 'year') {
    return d.getFullYear() === today.getFullYear();
  }
  if (range === 'month') {
    return d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth();
  }
  if (range === '30d') {
    const cutoff = new Date(today);
    cutoff.setDate(cutoff.getDate() - 29);
    return d >= cutoff && d <= today;
  }
  return true;
}

export interface AccountRiskMetrics {
  totalPnl: number;
  totalPnlPct: number;
  // Profit Target
  hasTarget: boolean;
  targetDollars: number;
  targetBalance: number;
  targetRemaining: number;
  targetProgressPct: number;
  targetHit: boolean;
  // Max Drawdown
  hasMaxDd: boolean;
  maxDdLimitDollars: number;
  maxDdReference: number;
  maxDdFloor: number;
  maxDdUsedDollars: number;
  maxDdRemainingDollars: number;
  maxDdUsedPct: number;
  maxDdBreached: boolean;
  // Daily Drawdown
  hasDailyDd: boolean;
  dailyDdLimitDollars: number;
  dailyLossUsed: number;
  dailyDdRemainingDollars: number;
  dailyDdUsedPct: number;
  dailyDdBreached: boolean;
  // Overall health severity for quick visual scan
  severity: 'healthy' | 'warning' | 'danger';
}

export function computeAccountRisk(acc: Account): AccountRiskMetrics {
  const size = Math.max(0, Number(acc.size) || 0);
  const currentBalance = Number.isFinite(acc.currentBalance) ? acc.currentBalance : size;
  const peakBalance = Math.max(size, Number.isFinite(acc.peakBalance) ? acc.peakBalance : size, currentBalance);
  const dailyPnl = Number.isFinite(acc.dailyPnl) ? acc.dailyPnl : 0;

  const totalPnl = currentBalance - size;
  const totalPnlPct = size > 0 ? (totalPnl / size) * 100 : 0;

  const isUsd = acc.ruleUnit === 'usd';

  // Profit target
  const targetDollars = isUsd
    ? Math.max(0, Number(acc.profitTargetUsd) || 0)
    : size > 0 && acc.profitTargetPct != null && acc.profitTargetPct > 0
      ? size * (acc.profitTargetPct / 100)
      : 0;
  const hasTarget = targetDollars > 0;
  const targetBalance = size + targetDollars;
  const targetRemaining = hasTarget ? Math.max(0, targetBalance - currentBalance) : 0;
  const targetProgressPct = hasTarget
    ? Math.max(0, Math.min(100, (totalPnl / targetDollars) * 100))
    : 0;
  const targetHit = hasTarget && totalPnl >= targetDollars - 0.005;

  // Max Drawdown (Static from initial size vs Trailing from high-water mark)
  const maxDdLimitDollars = isUsd
    ? Math.max(0, Number(acc.maxDdUsd) || 0)
    : size > 0 && acc.maxDdPct > 0
      ? size * (acc.maxDdPct / 100)
      : 0;
  const hasMaxDd = maxDdLimitDollars > 0;
  const maxDdReference = acc.ddType === 'trailing' ? peakBalance : size;
  const maxDdFloor = maxDdReference - maxDdLimitDollars;
  const maxDdUsedDollars = hasMaxDd ? Math.max(0, maxDdReference - currentBalance) : 0;
  const maxDdRemainingDollars = hasMaxDd ? currentBalance - maxDdFloor : 0;
  const maxDdUsedPct = hasMaxDd
    ? Math.max(0, Math.min(100, (maxDdUsedDollars / maxDdLimitDollars) * 100))
    : 0;
  const maxDdBreached = hasMaxDd && currentBalance <= maxDdFloor + 0.005;

  // Daily Drawdown
  const dailyDdLimitDollars = isUsd
    ? Math.max(0, Number(acc.dailyDdUsd) || 0)
    : size > 0 && acc.dailyDdPct > 0
      ? size * (acc.dailyDdPct / 100)
      : 0;
  const hasDailyDd = dailyDdLimitDollars > 0;
  const dailyLossUsed = dailyPnl < 0 ? Math.abs(dailyPnl) : 0;
  const dailyDdRemainingDollars = hasDailyDd ? dailyDdLimitDollars - dailyLossUsed : 0;
  const dailyDdUsedPct = hasDailyDd
    ? Math.max(0, Math.min(100, (dailyLossUsed / dailyDdLimitDollars) * 100))
    : 0;
  const dailyDdBreached = hasDailyDd && dailyLossUsed >= dailyDdLimitDollars - 0.005;

  const peakRisk = Math.max(maxDdUsedPct, dailyDdUsedPct);
  let severity: 'healthy' | 'warning' | 'danger' = 'healthy';
  if (maxDdBreached || dailyDdBreached || peakRisk >= 80) {
    severity = 'danger';
  } else if (peakRisk >= 55) {
    severity = 'warning';
  }

  return {
    totalPnl,
    totalPnlPct,
    hasTarget,
    targetDollars,
    targetBalance,
    targetRemaining,
    targetProgressPct,
    targetHit,
    hasMaxDd,
    maxDdLimitDollars,
    maxDdReference,
    maxDdFloor,
    maxDdUsedDollars,
    maxDdRemainingDollars,
    maxDdUsedPct,
    maxDdBreached,
    hasDailyDd,
    dailyDdLimitDollars,
    dailyLossUsed,
    dailyDdRemainingDollars,
    dailyDdUsedPct,
    dailyDdBreached,
    severity,
  };
}
