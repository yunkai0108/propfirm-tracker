import React, { useEffect, useState } from 'react';
import {
  Cloud,
  CloudDownload,
  CloudUpload,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  Unlink,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { fmtRelativeTime } from '../../lib/format';
import type { GistConfig, SyncStatus } from '../../services/gistSync';

const GITHUB_NEW_TOKEN_URL =
  'https://github.com/settings/tokens/new?scopes=gist&description=PropFirm+Tracker+Cloud+Sync';

interface CloudSyncModalProps {
  open: boolean;
  config: GistConfig | null;
  status: SyncStatus;
  lastSyncedAt: string | null;
  lastError: string | null;
  onClose: () => void;
  onConnect: (token: string) => Promise<{ ok: boolean; error?: string }>;
  onPullNow: () => Promise<void>;
  onPushNow: () => Promise<void>;
  onDisconnect: () => void;
}

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({
  open,
  config,
  status,
  lastSyncedAt,
  lastError,
  onClose,
  onConnect,
  onPullNow,
  onPushNow,
  onDisconnect,
}) => {
  const [token, setToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setToken('');
    setShowToken(false);
    setError(null);
    setBusy(false);
  }, [open]);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);

    const trimmed = token.trim();
    if (!trimmed) {
      setError('Paste your GitHub Personal Access Token (gist scope).');
      return;
    }

    setBusy(true);
    try {
      const res = await onConnect(trimmed);
      if (!res.ok) {
        setError(res.error || 'Could not connect to GitHub Gist.');
      } else {
        setToken('');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onClose}
      title="Private GitHub Gist Sync"
      subtitle="Free, encrypted in transit, never pauses — syncs across all devices."
      maxWidthClass="max-w-lg"
    >
      {!config ? (
        <div className="space-y-5">
          {/* Quick 2-step guide */}
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4 text-xs leading-relaxed text-zinc-300">
            <div className="mb-2 font-semibold text-zinc-100">2-Step Setup (works on any computer or phone)</div>
            <ol className="list-decimal space-y-1.5 pl-4 text-zinc-400">
              <li>
                Generate a classic GitHub token with <strong className="text-zinc-200">only the <code>gist</code></strong>{' '}
                permission checked:{' '}
                <a
                  href={GITHUB_NEW_TOKEN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-emerald-400 underline decoration-emerald-500/40 underline-offset-2 hover:text-emerald-300"
                >
                  Open GitHub Token Page
                  <ExternalLink className="h-3 w-3" />
                </a>
              </li>
              <li>
                Paste that token below. On your first device, we create a <strong className="text-zinc-200">Secret Gist</strong>.
                On any new computer or phone, paste the same token and your data loads automatically.
              </li>
            </ol>
          </div>

          <form onSubmit={handleConnect} className="space-y-4">
            <div>
              <label htmlFor="gist-token-input" className="mb-1.5 block text-xs font-medium text-zinc-400">
                GitHub Personal Access Token (<code>gist</code> scope)
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  id="gist-token-input"
                  type={showToken ? 'text' : 'password'}
                  autoComplete="off"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                  className="input-base font-numeric pr-10 pl-9"
                />
                <button
                  type="button"
                  onClick={() => setShowToken((v) => !v)}
                  aria-label={showToken ? 'Hide token' : 'Show token'}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-zinc-500 hover:text-zinc-200"
                >
                  {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-zinc-500">
                Stored only in this browser&apos;s localStorage and sent directly to <code>api.github.com</code>.
              </p>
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
                disabled={busy}
                className="rounded-lg border border-white/10 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-white/[0.05] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                id="btn-connect-gist"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white disabled:opacity-50"
              >
                <Cloud className="h-3.5 w-3.5" />
                {busy ? 'Connecting...' : 'Connect & Sync'}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Connected Status Card */}
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-400 ring-1 ring-emerald-500/20">
                  <Cloud className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-zinc-100">
                    Connected as <span className="font-numeric text-emerald-400">@{config.username || 'GitHub'}</span>
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    {status === 'syncing'
                      ? 'Syncing with Secret Gist...'
                      : lastSyncedAt
                        ? `Last synced ${fmtRelativeTime(lastSyncedAt)}`
                        : 'Auto-sync active on every change'}
                  </div>
                </div>
              </div>

              <a
                href={config.htmlUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-white/[0.09] px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:bg-white/[0.06] hover:text-white"
              >
                View Gist
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            {lastError && (
              <div className="mt-3 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {lastError}
              </div>
            )}
          </div>

          {/* Manual Sync Controls */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              id="btn-gist-pull"
              disabled={status === 'syncing'}
              onClick={onPullNow}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.07] disabled:opacity-50"
            >
              {status === 'syncing' ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CloudDownload className="h-3.5 w-3.5 text-sky-400" />
              )}
              Pull from Cloud
            </button>

            <button
              type="button"
              id="btn-gist-push"
              disabled={status === 'syncing'}
              onClick={onPushNow}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.07] disabled:opacity-50"
            >
              {status === 'syncing' ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CloudUpload className="h-3.5 w-3.5 text-emerald-400" />
              )}
              Push Local to Cloud
            </button>
          </div>

          <div className="flex items-center justify-between border-t border-white/[0.07] pt-4">
            <button
              type="button"
              id="btn-disconnect-gist"
              onClick={() => {
                onDisconnect();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/20 bg-rose-500/8 px-3 py-1.5 text-xs font-medium text-rose-400 transition-colors hover:bg-rose-500/15"
            >
              <Unlink className="h-3.5 w-3.5" />
              Disconnect
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-zinc-100 px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
};
