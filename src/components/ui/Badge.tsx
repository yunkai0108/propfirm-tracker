import React from 'react';

export type BadgeTone = 'emerald' | 'blue' | 'amber' | 'rose' | 'zinc';

const TONE_CLASSES: Record<BadgeTone, string> = {
  emerald: 'bg-emerald-500/12 text-emerald-400 ring-1 ring-inset ring-emerald-500/20',
  blue: 'bg-sky-500/12 text-sky-400 ring-1 ring-inset ring-sky-500/20',
  amber: 'bg-amber-500/12 text-amber-400 ring-1 ring-inset ring-amber-500/20',
  rose: 'bg-rose-500/12 text-rose-400 ring-1 ring-inset ring-rose-500/20',
  zinc: 'bg-zinc-500/12 text-zinc-300 ring-1 ring-inset ring-zinc-500/20',
};

const LABEL_TONE_MAP: Record<string, BadgeTone> = {
  // Stages
  'Phase 1': 'amber',
  'Phase 2': 'blue',
  Funded: 'emerald',
  // Account Statuses
  Active: 'blue',
  Passed: 'emerald',
  Breached: 'rose',
  Archived: 'zinc',
  // Payout Statuses
  Received: 'emerald',
  Pending: 'amber',
  Processing: 'blue',
  Failed: 'rose',
  // Expense Types
  'Challenge Fee': 'rose',
  'Reset Fee': 'amber',
  Subscription: 'blue',
  'Other Fee': 'zinc',
  // Drawdown types
  static: 'zinc',
  trailing: 'amber',
};

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({ label, tone, dot = false, className = '' }) => {
  const resolvedTone = tone ?? LABEL_TONE_MAP[label] ?? 'zinc';
  const dotColor =
    resolvedTone === 'emerald'
      ? 'bg-emerald-400'
      : resolvedTone === 'blue'
        ? 'bg-sky-400'
        : resolvedTone === 'amber'
          ? 'bg-amber-400'
          : resolvedTone === 'rose'
            ? 'bg-rose-400'
            : 'bg-zinc-400';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium tracking-tight whitespace-nowrap ${TONE_CLASSES[resolvedTone]} ${className}`}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />}
      {label}
    </span>
  );
};
