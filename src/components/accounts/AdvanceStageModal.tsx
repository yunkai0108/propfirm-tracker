import React, { useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { defaultProfitTargetForStage } from '../../lib/constants';
import { fmtUSD } from '../../lib/format';
import type { Account, AccountStage } from '../../types';

interface AdvanceStageModalProps {
  account: Account | null;
  onClose: () => void;
  onConfirmAdvance: (
    account: Account,
    payload: {
      nextStage: AccountStage;
      newAccountId: string;
      profitTargetPct: number | null;
      profitTargetUsd: number | null;
      activationFee: number;
    }
  ) => Promise<boolean>;
}

export const AdvanceStageModal: React.FC<AdvanceStageModalProps> = ({
  account,
  onClose,
  onConfirmAdvance,
}) => {
  const [nextStage, setNextStage] = useState<AccountStage>('Phase 2');
  const [newAccountId, setNewAccountId] = useState('');
  const [targetVal, setTargetVal] = useState('5');
  const [activationFee, setActivationFee] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isUsd = account?.ruleUnit === 'usd';

  const formatDefaultTarget = (stage: AccountStage, acc: Account) => {
    const defPct = defaultProfitTargetForStage(stage);
    if (defPct == null) return '';
    if (acc.ruleUnit === 'usd' && acc.size > 0) {
      return String(parseFloat(((acc.size * defPct) / 100).toFixed(2)));
    }
    return String(defPct);
  };

  useEffect(() => {
    if (!account) return;
    const defaultNext: AccountStage = account.phase === 'Phase 1' ? 'Phase 2' : 'Funded';
    setNextStage(defaultNext);
    setNewAccountId(account.id);
    setTargetVal(formatDefaultTarget(defaultNext, account));
    setActivationFee('');
    setError(null);
    setSaving(false);
  }, [account]);

  if (!account) return null;

  const availableStages: AccountStage[] =
    account.phase === 'Phase 1' ? ['Phase 2', 'Funded'] : ['Funded'];

  const handleStageSelect = (stage: AccountStage) => {
    setNextStage(stage);
    setTargetVal(formatDefaultTarget(stage, account));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);

    const trimmedId = newAccountId.trim();
    if (!trimmedId) return setError('Account ID cannot be empty.');
    const parsedTarget = targetVal.trim() === '' ? null : parseFloat(targetVal);
    if (parsedTarget !== null && (!Number.isFinite(parsedTarget) || parsedTarget < 0)) {
      return setError(`Profit target (${isUsd ? '$' : '%'}) must be a valid number or blank.`);
    }
    const parsedActFee = activationFee.trim() === '' ? 0 : parseFloat(activationFee);
    if (!Number.isFinite(parsedActFee) || parsedActFee < 0) {
      return setError('Activation fee cannot be negative.');
    }

    const profitTargetPct =
      parsedTarget && parsedTarget > 0
        ? isUsd && account.size > 0
          ? parseFloat(((parsedTarget / account.size) * 100).toFixed(2))
          : parsedTarget
        : null;
    const profitTargetUsd = isUsd && parsedTarget && parsedTarget > 0 ? parsedTarget : null;

    setSaving(true);
    try {
      const ok = await onConfirmAdvance(account, {
        nextStage,
        newAccountId: trimmedId,
        profitTargetPct,
        profitTargetUsd,
        activationFee: parsedActFee,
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
      title="Advance Account Stage"
      subtitle={`${account.firm} · ${account.phase} → ${nextStage}`}
      maxWidthClass="max-w-md"
    >
      <div className="mb-4 flex items-start gap-3 rounded-lg border border-emerald-500/20 bg-emerald-500/8 p-3 text-xs leading-relaxed text-emerald-200/90">
        <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
        <div>
          Promotes this account to <strong>{nextStage}</strong>, sets status to <strong>Active</strong>, and resets
          current &amp; peak balance to <strong className="font-numeric">{fmtUSD(account.size)}</strong> for the new
          stage.
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-400">Next Stage</label>
          <div className="grid grid-cols-2 gap-2">
            {availableStages.map((stage) => (
              <button
                key={stage}
                type="button"
                onClick={() => handleStageSelect(stage)}
                className={`rounded-lg border py-2 text-xs font-semibold transition-colors ${
                  nextStage === stage
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-white/[0.08] bg-white/[0.02] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {stage}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="adv-id" className="mb-1.5 block text-xs font-medium text-zinc-400">
            Account ID (update if firm issued a new login)
          </label>
          <input
            id="adv-id"
            type="text"
            value={newAccountId}
            onChange={(e) => setNewAccountId(e.target.value)}
            className="input-base font-numeric"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="adv-target" className="mb-1.5 block text-xs font-medium text-zinc-400">
              New Profit Target ({isUsd ? '$' : '%'})
            </label>
            <input
              id="adv-target"
              type="number"
              min="0"
              step={isUsd ? '0.01' : '0.1'}
              value={targetVal}
              onChange={(e) => setTargetVal(e.target.value)}
              placeholder="None (Funded)"
              className="input-base font-numeric"
            />
          </div>

          {nextStage === 'Funded' && (
            <div>
              <label htmlFor="adv-fee" className="mb-1.5 block text-xs font-medium text-zinc-400">
                Activation Fee ($) <span className="text-zinc-500">(optional)</span>
              </label>
              <input
                id="adv-fee"
                type="number"
                min="0"
                step="0.01"
                value={activationFee}
                onChange={(e) => setActivationFee(e.target.value)}
                placeholder="0.00"
                className="input-base font-numeric"
              />
            </div>
          )}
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
            id="confirm-advance-btn"
            disabled={saving}
            className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
          >
            {saving ? 'Advancing...' : `Advance to ${nextStage}`}
          </button>
        </div>
      </form>
    </Modal>
  );
};
