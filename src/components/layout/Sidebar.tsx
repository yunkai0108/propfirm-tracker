import React, { useEffect } from 'react';
import {
  Activity,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  Wallet,
  X,
  Briefcase,
} from 'lucide-react';
import type { PageId } from '../../types';

interface SidebarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  userEmail: string;
  onSignOut: () => void;
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
  counts: {
    activeAccounts: number;
    pendingPayouts: number;
  };
}

const NAV_ITEMS: { id: PageId; label: string; group: 'Overview' | 'Records'; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', group: 'Overview', icon: LayoutDashboard },
  { id: 'accounts', label: 'Accounts', group: 'Records', icon: Briefcase },
  { id: 'expenses', label: 'Expenses', group: 'Records', icon: CreditCard },
  { id: 'payouts', label: 'Payouts', group: 'Records', icon: Wallet },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onNavigate,
  userEmail,
  onSignOut,
  mobileOpen,
  onMobileOpenChange,
  counts,
}) => {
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

      {/* Account Footer */}
      <div className="border-t border-white/[0.07] p-3">
        <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
          <div className="text-[10px] font-medium tracking-wider text-zinc-500 uppercase">Signed in</div>
          <div className="font-numeric mt-0.5 truncate text-xs text-zinc-300" title={userEmail}>
            {userEmail}
          </div>
          <button
            type="button"
            id={`${prefix}btn-signout`}
            onClick={onSignOut}
            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-transparent px-2.5 py-1.5 text-xs font-medium text-zinc-400 transition-colors hover:border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-400"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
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
        <span className="font-numeric text-xs capitalize text-zinc-400">{activePage}</span>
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
