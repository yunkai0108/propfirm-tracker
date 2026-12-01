import React, { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { fmtUSD, todayLocalISO } from '../../lib/format';
import type { Account } from '../../types';

interface ResetAccountModalProps {
  account: Account | null;
  onClose: () => void;
  onConfirmReset: (
    account: Account,
    payload: { fee: number; date: string; notes: string }
  ) => Promise<boolean>;
}

export const ResetAccountModal: React.FC<ResetAccountModalProps> = ({
  account,
  onClose,
  onConfirmReset,
}) => {
  const [fee, setFee] = useState('');
  const [date, setDate] = useState(todayLocalISO());
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!account) return;
    setFee('');
    setDate(todayLocalISO());
    setNotes('');
    setError(null);
    setSaving(false);
  }, [account]);

  if (!account) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);

    const parsedFee = fee.trim() === '' ? 0 : parseFloat(fee);
    if (!Number.isFinite(parsedFee) || parsedFee < 0) {
      setError('Reset fee must be $0 or greater.');
      return;
    }

    setSaving(true);
    try {
      const ok = await onConfirmReset(account, {
        fee: parsedFee,
        date: date || todayLocalISO(),
        notes: notes.trim(),
      });
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(account)}
      onClose={saving ? () => {} : onClose}
      title="Reset Account"
      subtitle={`${account.firm} · ${account.id}`}
      maxWidthClass="max-w-md"
    >
      <div className="mb-4 flex items-start gap-3 rounded-lg border border-amber-500/20 bg-amber-500/8 p-3 text-xs leading-relaxed text-amber-200/90">
        <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <div>
          Resets stage to <strong>Phase 1</strong>, sets status to <strong>Active</strong>, restores balance &amp;
          high-water mark to <strong className="font-numeric">{fmtUSD(account.size)}</strong>, and increments reset
          count to <strong>#{account.resets + 1}</strong>.
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="reset-fee" className="mb-1.5 block text-xs font-medium text-zinc-400">
              Reset Fee ($)
            </label>
            <input
              id="reset-fee"
              type="number"
              min="0"
              step="0.01"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
              placeholder="0.00 (blank = free retry)"
              className="input-base font-numeric"
            />
          </div>

          <div>
            <label htmlFor="reset-date" className="mb-1.5 block text-xs font-medium text-zinc-400">
              Reset Date
            </label>
            <input
              id="reset-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="input-base font-numeric"
            />
          </div>
        </div>

        <div>
          <label htmlFor="reset-notes" className="mb-1.5 block text-xs font-medium text-zinc-400">
            Notes (optional)
          </label>
          <input
            id="reset-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Violated daily drawdown on NQ"
            className="input-base"
          />
        </div>

        {error && (
          <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg border border-white/10 px-3.5 py-2 text-xs font-medium text-zinc-300 hover:bg-white/[0.05] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            id="confirm-reset-btn"
            disabled={saving}
            className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-400 disabled:opacity-50"
          >
            {saving
              ? 'Resetting...'
              : parseFloat(fee) > 0
                ? 'Confirm Reset & Log Fee'
                : 'Confirm Free Reset'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
