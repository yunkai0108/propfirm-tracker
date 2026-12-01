import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastItem } from '../../types';

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-full max-w-sm flex-col gap-2"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const styles =
          toast.variant === 'error'
            ? {
                border: 'border-rose-500/30',
                icon: <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />,
              }
            : toast.variant === 'warning'
              ? {
                  border: 'border-amber-500/30',
                  icon: <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />,
                }
              : toast.variant === 'info'
                ? {
                    border: 'border-sky-500/30',
                    icon: <Info className="h-4 w-4 shrink-0 text-sky-400" />,
                  }
                : {
                    border: 'border-emerald-500/25',
                    icon: <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />,
                  };

        return (
          <div
            key={toast.id}
            className={`surface-elevated animate-toast pointer-events-auto flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs text-zinc-100 ${styles.border}`}
          >
            {styles.icon}
            <span className="flex-1 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
