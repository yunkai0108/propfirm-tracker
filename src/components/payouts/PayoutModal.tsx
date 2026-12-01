import React, { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { PAYOUT_STATUSES } from '../../lib/constants';
import { fmtCompactUSD, todayLocalISO } from '../../lib/format';
import type { Account, Payout, PayoutInput, PayoutStatus } from '../../types';

interface PayoutModalProps {
  open: boolean;
  editingPayout: Payout | null;
  accounts: Account[];
  onClose: () => void;
  onSave: (input: PayoutInput, editingId?: string) => Promise<boolean>;
  onNavigateAccounts: () => void;
}

export const PayoutModal: React.FC<PayoutModalProps> = ({
  open,
  editingPayout,
  accounts,
  onClose,
  onSave,
  onNavigateAccounts,
}) => {
  const isEditing = Boolean(editingPayout);

  const [date, setDate] = useState(todayLocalISO());
  const [selectedAcctId, setSelectedAcctId] = useState('');
  const [gross, setGross] = useState('');
  const [split, setSplit] = useState('80');
  const [manualNet, setManualNet] = useState(false);
  const [net, setNet] = useState('');
  const [status, setStatus] = useState<PayoutStatus>('Received');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);

    if (editingPayout) {
      setDate(editingPayout.date || todayLocalISO());
      // Try matching by UUID or alias
      const match =
        accounts.find((a) => a._id === editingPayout.acctId) ||
        accounts.find((a) => a.id === editingPayout.acct && a.firm === editingPayout.firm);
      setSelectedAcctId(match?._id || '');
      setGross(String(editingPayout.gross));
      setSplit(String(editingPayout.split));
      const expectedNet = parseFloat(((editingPayout.gross * editingPayout.split) / 100).toFixed(2));
      const isCustomNet = Math.abs(expectedNet - editingPayout.net) > 0.01;
      setManualNet(isCustomNet);
      setNet(String(editingPayout.net));
      setStatus(editingPayout.status);
      setNotes(editingPayout.notes || '');
    } else {
      setDate(todayLocalISO());
      const defaultFunded = accounts.find((a) => a.phase === 'Funded' && a.status === 'Active');
      const initialAcc = defaultFunded || accounts.find((a) => a.status === 'Active');
      setSelectedAcctId(initialAcc?._id || '');
      setSplit(String(initialAcc?.split ?? 80));
      setGross('');
      setManualNet(false);
      setNet('');
      setStatus('Received');
      setNotes('');
    }
  }, [open, editingPayout, accounts]);

  const selectedAccount = accounts.find((a) => a._id === selectedAcctId) || null;

  const recalcNet = (grossStr: string, splitStr: string) => {
    const g = parseFloat(grossStr);
    const s = parseFloat(splitStr);
    if (Number.isFinite(g) && g > 0 && Number.isFinite(s) && s >= 0) {
      setNet(((g * s) / 100).toFixed(2));
    } else {
      setNet('');
    }
  };

  const handleAccountChange = (nextId: string) => {
    setSelectedAcctId(nextId);
    const acc = accounts.find((a) => a._id === nextId);
    if (acc) {
      const nextSplit = String(acc.split || 80);
      setSplit(nextSplit);
      if (!manualNet) recalcNet(gross, nextSplit);
    }
  };

  const handleGrossChange = (val: string) => {
    setGross(val);
    if (!manualNet) recalcNet(val, split);
  };

  const handleSplitChange = (val: string) => {
    setSplit(val);
    if (!manualNet) recalcNet(gross, val);
  };

  const fundedActive = accounts.filter((a) => a.phase === 'Funded' && a.status === 'Active');
  const otherAccounts = accounts.filter((a) => !(a.phase === 'Funded' && a.status === 'Active'));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);

    const parsedGross = parseFloat(gross);
    const parsedSplit = parseFloat(split);
    const parsedNet = parseFloat(net);

    if (!selectedAccount && !editingPayout) {
      return setError('Please select an account.');
    }
    if (!Number.isFinite(parsedGross) || parsedGross <= 0) {
      return setError('Gross profit must be greater than $0.00.');
    }
    if (!Number.isFinite(parsedSplit) || parsedSplit < 0 || parsedSplit > 100) {
      return setError('Profit split must be between 0% and 100%.');
    }
    if (!Number.isFinite(parsedNet) || parsedNet <= 0) {
      return setError('Net received must be greater than $0.00.');
    }

    const input: PayoutInput = {
      date: date || todayLocalISO(),
      firm: selectedAccount ? selectedAccount.firm : editingPayout!.firm,
      acct: selectedAccount ? selectedAccount.id : editingPayout!.acct,
      acctId: selectedAccount ? selectedAccount._id : editingPayout!.acctId,
      gross: parseFloat(parsedGross.toFixed(2)),
      split: parsedSplit,
      net: parseFloat(parsedNet.toFixed(2)),
      status,
      notes: notes.trim(),
    };

    setSaving(true);
    try {
      const ok = await onSave(input, editingPayout?._id);
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={saving ? () => {} : onClose}
      title={isEditing ? 'Edit Payout' : 'Record Payout'}
      subtitle="All payouts are tracked in USD. Override Net if Rise/wire fees apply."
      maxWidthClass="max-w-lg"
    >
      {accounts.length === 0 && !isEditing ? (
        <div className="space-y-4 py-4 text-center">
          <p className="text-sm text-zinc-300">You need at least one account before recording a payout.</p>
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigateAccounts();
            }}
            className="rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-white"
          >
            Go to Accounts
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {selectedAccount && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-lg border border-white/[0.07] bg-white/[0.025] px-3.5 py-2.5 text-xs text-zinc-400">
              <span>
                Firm: <strong className="text-zinc-100">{selectedAccount.firm}</strong>
              </span>
              <span>
                Size: <strong className="font-numeric text-zinc-100">{fmtCompactUSD(selectedAccount.size)}</strong>
              </span>
              <span>
                Default Split:{' '}
                <strong className="font-numeric text-emerald-400">{selectedAccount.split}%</strong>
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pay-date" className="mb-1.5 block text-xs font-medium text-zinc-400">
                Date
              </label>
              <input
                id="pay-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="input-base font-numeric"
              />
            </div>

            <div>
              <label htmlFor="pay-acct" className="mb-1.5 block text-xs font-medium text-zinc-400">
                Account *
              </label>
              <select
                id="pay-acct"
                value={selectedAcctId}
                onChange={(e) => handleAccountChange(e.target.value)}
                className="input-base"
              >
                <option value="">— Select Account —</option>
                {fundedActive.length > 0 && (
                  <optgroup label="Funded (Active)">
                    {fundedActive.map((a) => (
                      <option key={a._id} value={a._id}>
                        {a.firm} — {a.id} ({a.split}%)
                      </option>
                    ))}
                  </optgroup>
                )}
                {otherAccounts.length > 0 && (
                  <optgroup label="Other Accounts">
                    {otherAccounts.map((a) => (
                      <option key={a._id} value={a._id}>
                        {a.firm} — {a.id} [{a.phase} · {a.status}]
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="pay-gross" className="mb-1.5 block text-xs font-medium text-zinc-400">
                Gross Profit ($) *
              </label>
              <input
                id="pay-gross"
                type="number"
                min="0.01"
                step="0.01"
                value={gross}
                onChange={(e) => handleGrossChange(e.target.value)}
                placeholder="0.00"
                className="input-base font-numeric"
              />
            </div>

            <div>
              <label htmlFor="pay-split" className="mb-1.5 block text-xs font-medium text-zinc-400">
                Split (%)
              </label>
              <input
                id="pay-split"
                type="number"
                min="0"
                max="100"
                step="1"
                value={split}
                onChange={(e) => handleSplitChange(e.target.value)}
                className="input-base font-numeric"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="pay-net" className="block text-xs font-medium text-zinc-400">
                  Net Received ($)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const nextManual = !manualNet;
                    setManualNet(nextManual);
                    if (!nextManual) recalcNet(gross, split);
                  }}
                  className="text-[10px] font-medium text-zinc-400 underline decoration-zinc-600 underline-offset-2 hover:text-zinc-200"
                >
                  {manualNet ? 'Auto' : 'Override'}
                </button>
              </div>
              <input
                id="pay-net"
                type="number"
                min="0.01"
                step="0.01"
                value={net}
                readOnly={!manualNet}
                onChange={(e) => setNet(e.target.value)}
                placeholder="0.00"
                className={`input-base font-numeric ${!manualNet ? 'cursor-not-allowed opacity-75' : ''}`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="pay-status" className="mb-1.5 block text-xs font-medium text-zinc-400">
              Status
            </label>
            <select
              id="pay-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as PayoutStatus)}
              className="input-base"
            >
              {PAYOUT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="pay-notes" className="mb-1.5 block text-xs font-medium text-zinc-400">
              Notes
            </label>
            <textarea
              id="pay-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Rise / crypto / bank wire reference..."
              className="input-base resize-none"
            />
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
              className="rounded-lg border border-white/10 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-white/[0.05] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              id="save-payout-btn"
              disabled={saving}
              className="rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white disabled:opacity-50"
            >
              {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Save Payout'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
};
