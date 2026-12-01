import React, { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { EXPENSE_TYPES, PROP_FIRMS } from '../../lib/constants';
import { todayLocalISO } from '../../lib/format';
import type { Account, Expense, ExpenseInput, ExpenseType } from '../../types';

interface ExpenseModalProps {
  open: boolean;
  editingExpense: Expense | null;
  accounts: Account[];
  existingFirms: string[];
  onClose: () => void;
  onSave: (input: ExpenseInput, editingId?: string) => Promise<boolean>;
}

export const ExpenseModal: React.FC<ExpenseModalProps> = ({
  open,
  editingExpense,
  accounts,
  existingFirms,
  onClose,
  onSave,
}) => {
  const isEditing = Boolean(editingExpense);

  const [date, setDate] = useState(todayLocalISO());
  const [firm, setFirm] = useState('');
  const [type, setType] = useState<ExpenseType>('Challenge Fee');
  const [amount, setAmount] = useState('');
  const [ref, setRef] = useState('');
  const [desc, setDesc] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);

    if (editingExpense) {
      setDate(editingExpense.date || todayLocalISO());
      setFirm(editingExpense.firm);
      setType(editingExpense.type);
      setAmount(String(editingExpense.amount));
      setRef(editingExpense.ref || '');
      setDesc(editingExpense.desc || '');
      setNotes(editingExpense.notes || '');
    } else {
      setDate(todayLocalISO());
      setFirm('');
      setType('Challenge Fee');
      setAmount('');
      setRef('');
      setDesc('');
      setNotes('');
    }
  }, [open, editingExpense]);

  const firmOptions = Array.from(new Set([...PROP_FIRMS, ...existingFirms.filter(Boolean)])).sort();

  const handleRefChange = (value: string) => {
    setRef(value);
    const matched = accounts.find((a) => a.id === value);
    if (matched && !firm.trim()) {
      setFirm(matched.firm);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);

    const trimmedFirm = firm.trim();
    const parsedAmount = parseFloat(amount);

    if (!trimmedFirm) return setError('Prop firm name is required.');
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return setError('Amount must be greater than $0.00.');
    }

    const input: ExpenseInput = {
      date: date || todayLocalISO(),
      firm: trimmedFirm,
      type,
      amount: parseFloat(parsedAmount.toFixed(2)),
      ref: ref.trim(),
      desc: desc.trim(),
      notes: notes.trim(),
    };

    setSaving(true);
    try {
      const ok = await onSave(input, editingExpense?._id);
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={saving ? () => {} : onClose}
      title={isEditing ? 'Edit Expense' : 'Record Expense'}
      subtitle="All expenses are tracked in USD."
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="exp-date" className="mb-1.5 block text-xs font-medium text-zinc-400">
              Date
            </label>
            <input
              id="exp-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="input-base font-numeric"
            />
          </div>

          <div>
            <label htmlFor="exp-firm" className="mb-1.5 block text-xs font-medium text-zinc-400">
              Prop Firm *
            </label>
            <input
              id="exp-firm"
              type="text"
              list="exp-firm-datalist"
              autoComplete="off"
              value={firm}
              onChange={(e) => setFirm(e.target.value)}
              placeholder="e.g. FTMO, Topstep"
              className="input-base"
            />
            <datalist id="exp-firm-datalist">
              {firmOptions.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </div>

          <div>
            <label htmlFor="exp-type" className="mb-1.5 block text-xs font-medium text-zinc-400">
              Category
            </label>
            <select
              id="exp-type"
              value={type}
              onChange={(e) => setType(e.target.value as ExpenseType)}
              className="input-base"
            >
              {EXPENSE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="exp-amount" className="mb-1.5 block text-xs font-medium text-zinc-400">
              Amount (USD) *
            </label>
            <input
              id="exp-amount"
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="input-base font-numeric"
            />
          </div>
        </div>

        <div>
          <label htmlFor="exp-ref" className="mb-1.5 block text-xs font-medium text-zinc-400">
            Linked Account (optional)
          </label>
          <input
            id="exp-ref"
            type="text"
            list="exp-acct-datalist"
            value={ref}
            onChange={(e) => handleRefChange(e.target.value)}
            placeholder="Pick an account ID or type a reference"
            className="input-base font-numeric"
          />
          <datalist id="exp-acct-datalist">
            {accounts.map((a) => (
              <option key={a._id} value={a.id}>
                {a.firm} — {a.id} ({a.phase})
              </option>
            ))}
          </datalist>
        </div>

        <div>
          <label htmlFor="exp-desc" className="mb-1.5 block text-xs font-medium text-zinc-400">
            Description
          </label>
          <input
            id="exp-desc"
            type="text"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="e.g. 100K 2-Step Challenge Fee"
            className="input-base"
          />
        </div>

        <div>
          <label htmlFor="exp-notes" className="mb-1.5 block text-xs font-medium text-zinc-400">
            Notes
          </label>
          <textarea
            id="exp-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional notes, promo code used..."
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
            id="save-expense-btn"
            disabled={saving}
            className="rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white disabled:opacity-50"
          >
            {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Save Expense'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
