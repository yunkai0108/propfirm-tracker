import React, { useEffect, useRef } from 'react';
import {
  Activity,
  Briefcase,
  Cloud,
  CloudOff,
  CreditCard,
  Download,
  LayoutDashboard,
  Menu,
  RefreshCw,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import type { PageId } from '../../types';
import type { GistConfig, SyncStatus } from '../../services/gistSync';

interface SidebarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  onExportBackup: () => void;
  onImportBackupFile: (file: File) => void;
  syncConfig: GistConfig | null;
  syncStatus: SyncStatus;
  onOpenSyncModal: () => void;
  onQuickSync: () => void;
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
  counts: {
    activeAccounts: number;
    pendingPayouts: number;
  };
}

const NAV_ITEMS: {
  id: PageId;
  label: string;
  group: 'Overview' | 'Records';
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard', group: 'Overview', icon: LayoutDashboard },
  { id: 'accounts', label: 'Accounts', group: 'Records', icon: Briefcase },
  { id: 'expenses', label: 'Expenses', group: 'Records', icon: CreditCard },
  { id: 'payouts', label: 'Payouts', group: 'Records', icon: Wallet },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onNavigate,
  onExportBackup,
  onImportBackupFile,
  syncConfig,
  syncStatus,
  onOpenSyncModal,
  onQuickSync,
  mobileOpen,
  onMobileOpenChange,
  counts,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onMobileOpenChange(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mobileOpen, onMobileOpenChange]);

  const handleSelect = (page: PageId) => {
    onNavigate(page);
    onMobileOpenChange(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportBackupFile(file);
    }
    e.target.value = '';
  };

  const renderNavContent = (prefix: '' | 'mobile-') => (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-100 text-zinc-950">
            <Activity className="h-4 w-4 stroke-[2.4]" />
          </div>
          <div>
            <div className="text-[13px] font-semibold tracking-tight text-zinc-100">PropFirm</div>
            <div className="font-numeric text-[10px] tracking-wider text-zinc-500 uppercase">Tracker</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onMobileOpenChange(false)}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Primary navigation">
        {(['Overview', 'Records'] as const).map((group) => (
          <div key={group}>
            <div className="px-2.5 pb-1.5 text-[10px] font-medium tracking-wider text-zinc-500 uppercase">
              {group}
            </div>
            <div className="space-y-0.5">
              {NAV_ITEMS.filter((i) => i.group === group).map((item) => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                const badgeCount =
                  item.id === 'accounts'
                    ? counts.activeAccounts
                    : item.id === 'payouts'
                      ? counts.pendingPayouts
                      : 0;

                return (
                  <button
                    key={item.id}
                    type="button"
                    id={`${prefix}nav-${item.id}`}
                    onClick={() => handleSelect(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors ${
                      isActive
                        ? 'bg-white/[0.08] text-zinc-100'
                        : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className={`h-4 w-4 ${isActive ? 'text-zinc-100' : 'text-zinc-500'}`} />
                      {item.label}
                    </span>
                    {badgeCount > 0 && (
                      <span
                        className={`font-numeric rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                          item.id === 'payouts'
                            ? 'bg-amber-500/15 text-amber-400'
                            : 'bg-white/[0.06] text-zinc-400'
                        }`}
                      >
                        {badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Cloud Sync & Local Backup Footer */}
      <div className="border-t border-white/[0.07] p-3">
        <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
          {syncConfig ? (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                id={`${prefix}btn-cloud-sync`}
                onClick={() => {
                  onOpenSyncModal();
                  onMobileOpenChange(false);
                }}
                className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[11px] font-medium text-zinc-200 hover:text-white"
              >
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    syncStatus === 'error'
                      ? 'bg-rose-400'
                      : syncStatus === 'syncing'
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                  }`}
                />
                <span className="truncate">
                  {syncStatus === 'syncing'
                    ? 'Syncing...'
                    : syncStatus === 'error'
                      ? 'Sync error'
                      : `Gist · @${syncConfig.username}`}
                </span>
              </button>
              <button
                type="button"
                onClick={onQuickSync}
                disabled={syncStatus === 'syncing'}
                title="Sync now"
                aria-label="Sync now"
                className="rounded p-1 text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-zinc-100 disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              id={`${prefix}btn-cloud-sync`}
              onClick={() => {
                onOpenSyncModal();
                onMobileOpenChange(false);
              }}
              className="flex w-full items-center justify-between rounded-md border border-white/[0.09] bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 transition-colors hover:bg-white/[0.08] hover:text-white"
            >
              <span className="inline-flex items-center gap-1.5">
                <Cloud className="h-3.5 w-3.5 text-emerald-400" />
                Cloud Sync
              </span>
              <span className="text-[10px] text-zinc-500">Setup</span>
            </button>
          )}

          {!syncConfig && (
            <div className="mt-2 flex items-center gap-1.5 text-[10px] text-zinc-500">
              <CloudOff className="h-3 w-3 shrink-0" />
              <span>Local browser only</span>
            </div>
          )}

          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              id={`${prefix}btn-export`}
              onClick={onExportBackup}
              className="inline-flex items-center justify-center gap-1 rounded-md border border-white/[0.08] bg-transparent px-2 py-1.5 text-[11px] font-medium text-zinc-300 transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              <Download className="h-3 w-3" />
              Export
            </button>
            <button
              type="button"
              id={`${prefix}btn-import`}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1 rounded-md border border-white/[0.08] bg-transparent px-2 py-1.5 text-[11px] font-medium text-zinc-300 transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              <Upload className="h-3 w-3" />
              Import
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        onChange={handleFileChange}
        className="hidden"
        aria-hidden="true"
      />

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/[0.07] bg-[#09090b]/90 px-4 backdrop-blur-md lg:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            id="btn-mobile-menu"
            onClick={() => onMobileOpenChange(true)}
            aria-label="Open navigation menu"
            className="rounded-lg border border-white/[0.08] bg-white/[0.03] p-1.5 text-zinc-300 hover:bg-white/[0.07]"
          >
            <Menu className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-md bg-zinc-100 text-zinc-950">
              <Activity className="h-3.5 w-3.5 stroke-[2.4]" />
            </div>
            <span className="text-sm font-semibold tracking-tight text-zinc-100">PropFirm Tracker</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenSyncModal}
            aria-label="Cloud sync settings"
            className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[11px] text-zinc-300"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                !syncConfig
                  ? 'bg-zinc-500'
                  : syncStatus === 'error'
                    ? 'bg-rose-400'
                    : syncStatus === 'syncing'
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
              }`}
            />
            {syncConfig ? 'Synced' : 'Sync'}
          </button>
          <span className="font-numeric text-xs capitalize text-zinc-400">{activePage}</span>
        </div>
      </header>

      {/* Desktop Fixed Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[236px] border-r border-white/[0.07] bg-[#0d0e12] lg:block">
        {renderNavContent('')}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs lg:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onMobileOpenChange(false);
          }}
        >
          <aside className="fixed inset-y-0 left-0 z-50 w-[264px] border-r border-white/[0.08] bg-[#0d0e12] shadow-2xl">
            {renderNavContent('mobile-')}
          </aside>
        </div>
      )}
    </>
  );
};
