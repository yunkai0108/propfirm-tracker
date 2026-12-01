import React, { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import {
  ACCOUNT_SIZE_PRESETS,
  ACCOUNT_STAGES,
  ACCOUNT_STATUSES,
  PROP_FIRMS,
  defaultProfitTargetForStage,
} from '../../lib/constants';
import { fmtCompactUSD, fmtUSD, todayLocalISO } from '../../lib/format';
import type {
  Account,
  AccountInput,
  AccountStage,
  AccountStatus,
  DrawdownType,
  RuleUnit,
} from '../../types';

interface AccountModalProps {
  open: boolean;
  editingAccount: Account | null;
  existingFirms: string[];
  onClose: () => void;
  onSave: (input: AccountInput, options: { editingId?: string; autoLogFee: boolean }) => Promise<boolean>;
}

function formatCleanNum(n: number): string {
  if (!Number.isFinite(n)) return '';
  return String(parseFloat(n.toFixed(2)));
}

export const AccountModal: React.FC<AccountModalProps> = ({
  open,
  editingAccount,
  existingFirms,
  onClose,
  onSave,
}) => {
  const isEditing = Boolean(editingAccount);

  const [firm, setFirm] = useState('');
  const [accountId, setAccountId] = useState('');
  const [size, setSize] = useState('100000');
  const [phase, setPhase] = useState<AccountStage>('Phase 1');
  const [status, setStatus] = useState<AccountStatus>('Active');
  const [split, setSplit] = useState('80');
  const [date, setDate] = useState(todayLocalISO());
  const [fee, setFee] = useState('');
  const [autoLogFee, setAutoLogFee] = useState(true);
  const [notes, setNotes] = useState('');

  // Drawdown & Target rules (supports both '%' and '$' modes)
  const [ddType, setDdType] = useState<DrawdownType>('static');
  const [ruleUnit, setRuleUnit] = useState<RuleUnit>('pct');
  const [maxDdVal, setMaxDdVal] = useState('10');
  const [dailyDdVal, setDailyDdVal] = useState('5');
  const [profitTargetVal, setProfitTargetVal] = useState('8');
  const [targetTouched, setTargetTouched] = useState(false);

  // Balance fields when editing
  const [currentBalance, setCurrentBalance] = useState('');
  const [peakBalance, setPeakBalance] = useState('');
  const [dailyPnl, setDailyPnl] = useState('0');

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);

    if (editingAccount) {
      setFirm(editingAccount.firm);
      setAccountId(editingAccount.id);
      setSize(String(editingAccount.size || ''));
      setPhase(editingAccount.phase);
      setStatus(editingAccount.status);
      setSplit(String(editingAccount.split || 80));
      setDate(editingAccount.date || todayLocalISO());
      setFee(editingAccount.fee ? String(editingAccount.fee) : '');
      setAutoLogFee(false);
      setNotes(editingAccount.notes || '');
      setDdType(editingAccount.ddType);
      const unit: RuleUnit = editingAccount.ruleUnit === 'usd' ? 'usd' : 'pct';
      setRuleUnit(unit);

      if (unit === 'usd') {
        setMaxDdVal(editingAccount.maxDdUsd != null ? String(editingAccount.maxDdUsd) : '');
        setDailyDdVal(editingAccount.dailyDdUsd != null ? String(editingAccount.dailyDdUsd) : '');
        setProfitTargetVal(
          editingAccount.profitTargetUsd != null ? String(editingAccount.profitTargetUsd) : ''
        );
      } else {
        setMaxDdVal(String(editingAccount.maxDdPct));
        setDailyDdVal(String(editingAccount.dailyDdPct));
        setProfitTargetVal(
          editingAccount.profitTargetPct != null ? String(editingAccount.profitTargetPct) : ''
        );
      }

      setTargetTouched(true);
      setCurrentBalance(String(editingAccount.currentBalance));
      setPeakBalance(String(editingAccount.peakBalance));
      setDailyPnl(String(editingAccount.dailyPnl));
    } else {
      setFirm('');
      setAccountId('');
      setSize('100000');
      setPhase('Phase 1');
      setStatus('Active');
      setSplit('80');
      setDate(todayLocalISO());
      setFee('');
      setAutoLogFee(true);
      setNotes('');
      setDdType('static');
      setRuleUnit('pct');
      setMaxDdVal('10');
      setDailyDdVal('5');
      setProfitTargetVal('8');
      setTargetTouched(false);
      setCurrentBalance('');
      setPeakBalance('');
      setDailyPnl('0');
    }
  }, [open, editingAccount]);

  const parsedSizeNum = parseFloat(size);
  const validSize = Number.isFinite(parsedSizeNum) && parsedSizeNum > 0 ? parsedSizeNum : 0;

  const handleUnitSwitch = (nextUnit: RuleUnit) => {
    if (nextUnit === ruleUnit) return;
    if (validSize > 0) {
      const convert = (raw: string) => {
        const n = parseFloat(raw);
        if (!Number.isFinite(n) || raw.trim() === '') return raw;
        return nextUnit === 'usd'
          ? formatCleanNum((validSize * n) / 100)
          : formatCleanNum((n / validSize) * 100);
      };
      setProfitTargetVal((v) => convert(v));
      setMaxDdVal((v) => convert(v));
      setDailyDdVal((v) => convert(v));
    }
    setRuleUnit(nextUnit);
  };

  const handleStageChange = (nextStage: AccountStage) => {
    setPhase(nextStage);
    if (!isEditing && !targetTouched) {
      const defPct = defaultProfitTargetForStage(nextStage);
      if (defPct == null) {
        setProfitTargetVal('');
      } else if (ruleUnit === 'usd' && validSize > 0) {
        setProfitTargetVal(formatCleanNum((validSize * defPct) / 100));
      } else {
        setProfitTargetVal(String(defPct));
      }
    }
  };

  const renderEquivalentHint = (raw: string) => {
    const n = parseFloat(raw);
    if (!validSize || !Number.isFinite(n) || n <= 0) return null;
    if (ruleUnit === 'pct') {
      return (
        <div className="font-numeric mt-1 text-[10px] text-zinc-500">
          = {fmtUSD((validSize * n) / 100, { decimals: 0 })}
        </div>
      );
    }
    return (
      <div className="font-numeric mt-1 text-[10px] text-zinc-500">
        = {((n / validSize) * 100).toFixed(2).replace(/\.?0+$/, '')}%
      </div>
    );
  };

  const firmOptions = Array.from(new Set([...PROP_FIRMS, ...existingFirms.filter(Boolean)])).sort();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);

    const trimmedFirm = firm.trim();
    const trimmedId = accountId.trim();
    const parsedSize = parseFloat(size);
    const parsedSplit = parseFloat(split);
    const parsedFee = fee.trim() === '' ? 0 : parseFloat(fee);
    const parsedMaxDd = maxDdVal.trim() === '' ? 0 : parseFloat(maxDdVal);
    const parsedDailyDd = dailyDdVal.trim() === '' ? 0 : parseFloat(dailyDdVal);
    const parsedTarget = profitTargetVal.trim() === '' ? null : parseFloat(profitTargetVal);

    if (!trimmedFirm) return setError('Prop firm name is required.');
    if (!trimmedId) return setError('Account ID or alias is required.');
    if (!Number.isFinite(parsedSize) || parsedSize <= 0) {
      return setError('Account size must be greater than $0.');
    }
    if (!Number.isFinite(parsedSplit) || parsedSplit < 0 || parsedSplit > 100) {
      return setError('Profit split must be between 0% and 100%.');
    }
    if (!Number.isFinite(parsedFee) || parsedFee < 0) return setError('Challenge fee cannot be negative.');

    if (ruleUnit === 'pct') {
      if (!Number.isFinite(parsedMaxDd) || parsedMaxDd < 0 || parsedMaxDd > 100) {
        return setError('Max drawdown % must be between 0 and 100.');
      }
      if (!Number.isFinite(parsedDailyDd) || parsedDailyDd < 0 || parsedDailyDd > 100) {
        return setError('Daily drawdown % must be between 0 and 100.');
      }
      if (parsedTarget !== null && (!Number.isFinite(parsedTarget) || parsedTarget < 0 || parsedTarget > 500)) {
        return setError('Profit target % must be a valid positive number (or leave blank).');
      }
    } else {
      if (!Number.isFinite(parsedMaxDd) || parsedMaxDd < 0 || parsedMaxDd > parsedSize) {
        return setError('Max drawdown ($) must be between $0 and the account size.');
      }
      if (!Number.isFinite(parsedDailyDd) || parsedDailyDd < 0 || parsedDailyDd > parsedSize) {
        return setError('Daily drawdown ($) must be between $0 and the account size.');
      }
      if (parsedTarget !== null && (!Number.isFinite(parsedTarget) || parsedTarget < 0)) {
        return setError('Profit target ($) must be a valid positive amount (or leave blank).');
      }
    }

    const parsedBal = isEditing && currentBalance.trim() !== '' ? parseFloat(currentBalance) : parsedSize;
    if (!Number.isFinite(parsedBal) || parsedBal < 0) {
      return setError('Current balance must be a valid non-negative number.');
    }
    const parsedPeakRaw =
      isEditing && peakBalance.trim() !== '' ? parseFloat(peakBalance) : Math.max(parsedSize, parsedBal);
    const parsedPeak = Number.isFinite(parsedPeakRaw)
      ? Math.max(parsedSize, parsedBal, parsedPeakRaw)
      : Math.max(parsedSize, parsedBal);
    const parsedDaily = isEditing && dailyPnl.trim() !== '' ? parseFloat(dailyPnl) : 0;
    if (!Number.isFinite(parsedDaily)) {
      return setError("Today's P&L must be a valid number.");
    }

    const profitTargetPct =
      ruleUnit === 'pct'
        ? parsedTarget && parsedTarget > 0
          ? parsedTarget
          : null
        : parsedTarget && parsedTarget > 0
          ? parseFloat(((parsedTarget / parsedSize) * 100).toFixed(2))
          : null;

    const maxDdPct =
      ruleUnit === 'pct' ? parsedMaxDd : parseFloat(((parsedMaxDd / parsedSize) * 100).toFixed(2));
    const dailyDdPct =
      ruleUnit === 'pct' ? parsedDailyDd : parseFloat(((parsedDailyDd / parsedSize) * 100).toFixed(2));

    const input: AccountInput = {
      firm: trimmedFirm,
      id: trimmedId,
      size: parsedSize,
      phase,
      status,
      split: parsedSplit,
      date: date || todayLocalISO(),
      fee: parsedFee,
      resets: editingAccount?.resets ?? 0,
      notes: notes.trim(),
      currentBalance: parsedBal,
      peakBalance: parsedPeak,
      dailyPnl: parsedDaily,
      ruleUnit,
      profitTargetPct,
      maxDdPct,
      dailyDdPct,
      profitTargetUsd: ruleUnit === 'usd' && parsedTarget && parsedTarget > 0 ? parsedTarget : null,
      maxDdUsd: ruleUnit === 'usd' && parsedMaxDd > 0 ? parsedMaxDd : null,
      dailyDdUsd: ruleUnit === 'usd' && parsedDailyDd > 0 ? parsedDailyDd : null,
      ddType,
      balanceUpdatedAt: editingAccount?.balanceUpdatedAt ?? new Date().toISOString(),
    };

    setSaving(true);
    try {
      const ok = await onSave(input, {
        editingId: editingAccount?._id,
        autoLogFee: !isEditing && autoLogFee && parsedFee > 0,
      });
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  };

  const unitLabel = ruleUnit === 'usd' ? '$' : '%';

  return (
    <Modal
      open={open}
      onClose={saving ? () => {} : onClose}
      title={isEditing ? `Edit Account — ${editingAccount?.id}` : 'Add Prop Firm Account'}
      subtitle={
        isEditing
          ? 'Update stage, status, drawdown rules, or balance.'
          : 'Configure your account size, stage, and risk limits.'
      }
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Core Identity */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="acc-firm" className="mb-1.5 block text-xs font-medium text-zinc-400">
              Prop Firm *
            </label>
            <input
              id="acc-firm"
              type="text"
              list="prop-firm-datalist"
              autoComplete="off"
              value={firm}
              onChange={(e) => setFirm(e.target.value)}
              placeholder="e.g. FTMO, FundedNext, Topstep"
              className="input-base"
            />
            <datalist id="prop-firm-datalist">
              {firmOptions.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </div>

          <div>
            <label htmlFor="acc-id" className="mb-1.5 block text-xs font-medium text-zinc-400">
              Account ID / Alias *
            </label>
            <input
              id="acc-id"
              type="text"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              placeholder="e.g. FTMO-100K-01"
              className="input-base font-numeric"
            />
          </div>
        </div>

        {/* Account Size Presets + Custom Input */}
        <div>
          <label htmlFor="acc-size" className="mb-1.5 block text-xs font-medium text-zinc-400">
            Account Size (USD) *
          </label>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {ACCOUNT_SIZE_PRESETS.map((preset) => {
              const selected = Number(size) === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSize(String(preset))}
                  className={`font-numeric rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    selected
                      ? 'border-zinc-200 bg-zinc-100 text-zinc-950'
                      : 'border-white/[0.08] bg-white/[0.02] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                  }`}
                >
                  {fmtCompactUSD(preset)}
                </button>
              );
            })}
          </div>
          <input
            id="acc-size"
            type="number"
            min="1"
            step="any"
            value={size}
            onChange={(e) => setSize(e.target.value)}
            placeholder="Custom account size e.g. 100000"
            className="input-base font-numeric"
          />
        </div>

        {/* Stage, Status, Split, Date */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="acc-phase" className="mb-1.5 block text-xs font-medium text-zinc-400">
              Stage
            </label>
            <select
              id="acc-phase"
              value={phase}
              onChange={(e) => handleStageChange(e.target.value as AccountStage)}
              className="input-base"
            >
              {ACCOUNT_STAGES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="acc-status" className="mb-1.5 block text-xs font-medium text-zinc-400">
              Status
            </label>
            <select
              id="acc-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as AccountStatus)}
              className="input-base"
            >
              {ACCOUNT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="acc-split" className="mb-1.5 block text-xs font-medium text-zinc-400">
              Profit Split (%)
            </label>
            <input
              id="acc-split"
              type="number"
              min="0"
              max="100"
              step="1"
              value={split}
              onChange={(e) => setSplit(e.target.value)}
              className="input-base font-numeric"
            />
          </div>

          <div>
            <label htmlFor="acc-date" className="mb-1.5 block text-xs font-medium text-zinc-400">
              Start Date
            </label>
            <input
              id="acc-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="input-base font-numeric"
            />
          </div>
        </div>

        {/* Drawdown & Profit Target Rules */}
        <div className="rounded-xl border border-white/[0.07] bg-white/[0.015] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-zinc-200">Drawdown &amp; Target Rules</div>
              <div className="text-[11px] text-zinc-500">
                Powers live risk buffers &amp; target progress bars
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Unit Toggle: % vs $ */}
              <div
                className="inline-flex rounded-lg border border-white/[0.08] bg-[#0a0b0e] p-0.5"
                role="group"
                aria-label="Rule unit"
              >
                <button
                  type="button"
                  id="rule-unit-pct"
                  onClick={() => handleUnitSwitch('pct')}
                  className={`font-numeric rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    ruleUnit === 'pct' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  %
                </button>
                <button
                  type="button"
                  id="rule-unit-usd"
                  onClick={() => handleUnitSwitch('usd')}
                  className={`font-numeric rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    ruleUnit === 'usd' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  $
                </button>
              </div>

              {/* Drawdown Type Toggle: Static vs Trailing */}
              <div
                className="inline-flex rounded-lg border border-white/[0.08] bg-[#0a0b0e] p-0.5"
                role="group"
                aria-label="Drawdown type"
              >
                {(['static', 'trailing'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setDdType(t)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                      ddType === t ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {t === 'trailing' ? 'Trailing (HWM)' : 'Static'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="acc-target-pct" className="mb-1.5 block text-xs font-medium text-zinc-400">
                Profit Target ({unitLabel})
              </label>
              <input
                id="acc-target-pct"
                type="number"
                min="0"
                max={ruleUnit === 'pct' ? '500' : undefined}
                step={ruleUnit === 'usd' ? '0.01' : '0.1'}
                value={profitTargetVal}
                onChange={(e) => {
                  setTargetTouched(true);
                  setProfitTargetVal(e.target.value);
                }}
                placeholder="None (Funded)"
                className="input-base font-numeric"
              />
              {renderEquivalentHint(profitTargetVal)}
            </div>

            <div>
              <label htmlFor="acc-max-dd" className="mb-1.5 block text-xs font-medium text-zinc-400">
                Max Drawdown ({unitLabel})
              </label>
              <input
                id="acc-max-dd"
                type="number"
                min="0"
                max={ruleUnit === 'pct' ? '100' : undefined}
                step={ruleUnit === 'usd' ? '0.01' : '0.1'}
                value={maxDdVal}
                onChange={(e) => setMaxDdVal(e.target.value)}
                placeholder={ruleUnit === 'usd' ? '2500' : '10'}
                className="input-base font-numeric"
              />
              {renderEquivalentHint(maxDdVal)}
            </div>

            <div>
              <label htmlFor="acc-daily-dd" className="mb-1.5 block text-xs font-medium text-zinc-400">
                Daily Drawdown ({unitLabel})
              </label>
              <input
                id="acc-daily-dd"
                type="number"
                min="0"
                max={ruleUnit === 'pct' ? '100' : undefined}
                step={ruleUnit === 'usd' ? '0.01' : '0.1'}
                value={dailyDdVal}
                onChange={(e) => setDailyDdVal(e.target.value)}
                placeholder={ruleUnit === 'usd' ? '1000' : '5'}
                className="input-base font-numeric"
              />
              {renderEquivalentHint(dailyDdVal)}
            </div>
          </div>

          {isEditing && (
            <div className="mt-3 grid grid-cols-1 gap-3 border-t border-white/[0.06] pt-3 sm:grid-cols-3">
              <div>
                <label htmlFor="acc-cur-bal" className="mb-1.5 block text-xs font-medium text-zinc-400">
                  Current Balance ($)
                </label>
                <input
                  id="acc-cur-bal"
                  type="number"
                  min="0"
                  step="0.01"
                  value={currentBalance}
                  onChange={(e) => setCurrentBalance(e.target.value)}
                  className="input-base font-numeric"
                />
              </div>
              <div>
                <label htmlFor="acc-peak-bal" className="mb-1.5 block text-xs font-medium text-zinc-400">
                  High-Water Mark ($)
                </label>
                <input
                  id="acc-peak-bal"
                  type="number"
                  min="0"
                  step="0.01"
                  value={peakBalance}
                  onChange={(e) => setPeakBalance(e.target.value)}
                  className="input-base font-numeric"
                />
              </div>
              <div>
                <label htmlFor="acc-daily-pnl" className="mb-1.5 block text-xs font-medium text-zinc-400">
                  Today&apos;s P&amp;L ($)
                </label>
                <input
                  id="acc-daily-pnl"
                  type="number"
                  step="0.01"
                  value={dailyPnl}
                  onChange={(e) => setDailyPnl(e.target.value)}
                  className="input-base font-numeric"
                />
              </div>
            </div>
          )}
        </div>

        {/* Fee & Notes */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="acc-fee" className="mb-1.5 block text-xs font-medium text-zinc-400">
              Challenge / Activation Fee ($)
            </label>
            <input
              id="acc-fee"
              type="number"
              min="0"
              step="0.01"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
              placeholder="0.00"
              className="input-base font-numeric"
            />
            {!isEditing && (
              <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-zinc-400 select-none">
                <input
                  type="checkbox"
                  checked={autoLogFee}
                  onChange={(e) => setAutoLogFee(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-white/20 bg-zinc-900 accent-emerald-500"
                />
                Auto-log as Challenge Fee expense
              </label>
            )}
          </div>

          <div>
            <label htmlFor="acc-notes" className="mb-1.5 block text-xs font-medium text-zinc-400">
              Notes
            </label>
            <textarea
              id="acc-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Rules, consistency cap, payout schedule..."
              className="input-base resize-none"
            />
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 border-t border-white/[0.07] pt-4">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg border border-white/10 px-4 py-2 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.05] hover:text-white disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            id="save-account-btn"
            disabled={saving}
            className="rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white disabled:opacity-50"
          >
            {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Add Account'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
