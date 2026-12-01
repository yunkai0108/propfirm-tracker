import React, { useState } from 'react';
import { AlertTriangle, Info, Trash2 } from 'lucide-react';
import { Modal } from './Modal';
import type { ConfirmState } from '../../types';

interface ConfirmModalProps {
  state: ConfirmState | null;
  onClose: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({ state, onClose }) => {
  const [busy, setBusy] = useState(false);

  if (!state) return null;

  const variant = state.variant ?? 'danger';

  const handleConfirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await state.onConfirm();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const icon =
    variant === 'danger' ? (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-500/12 text-rose-400 ring-1 ring-rose-500/20">
        <Trash2 className="h-4 w-4" />
      </div>
    ) : variant === 'warn' ? (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/12 text-amber-400 ring-1 ring-amber-500/20">
        <AlertTriangle className="h-4 w-4" />
      </div>
    ) : (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/12 text-sky-400 ring-1 ring-sky-500/20">
        <Info className="h-4 w-4" />
      </div>
    );

  const confirmBtnClass =
    variant === 'danger'
      ? 'bg-rose-500 text-white hover:bg-rose-400'
      : variant === 'warn'
        ? 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
        : 'bg-zinc-100 text-zinc-950 hover:bg-white';

  return (
    <Modal open={Boolean(state)} onClose={busy ? () => {} : onClose} title={state.title} maxWidthClass="max-w-md">
      <div className="flex items-start gap-3.5">
        {icon}
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-sm leading-relaxed text-zinc-200">{state.message}</p>
          {state.detail && (
            <div className="rounded-lg border border-white/[0.07] bg-white/[0.025] px-3 py-2 text-xs leading-relaxed text-zinc-400">
              {state.detail}
            </div>
          )}
        </div>
      </div>

      <div className="mt-6 flex items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="rounded-lg border border-white/10 bg-transparent px-3.5 py-2 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.05] hover:text-white disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={busy}
          className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${confirmBtnClass}`}
        >
          {busy ? 'Working...' : state.confirmLabel}
        </button>
      </div>
    </Modal>
  );
};
