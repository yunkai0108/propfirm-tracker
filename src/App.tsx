import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { defaultProfitTargetForStage } from './lib/constants';
import { fmtUSD, todayLocalISO } from './lib/format';
import { createId, loadLocalStore, parseBackupJson, saveLocalStore } from './services/storage';
import {
  clearGistConfig,
  createSecretSyncGist,
  findExistingSyncGist,
  loadGistConfig,
  pullFromGist,
  pushToGist,
  saveGistConfig,
  verifyGitHubToken,
  type GistConfig,
  type SyncStatus,
} from './services/gistSync';
import { Sidebar } from './components/layout/Sidebar';
import { ToastContainer } from './components/ui/ToastContainer';
import { ConfirmModal } from './components/ui/ConfirmModal';
import { CloudSyncModal } from './components/sync/CloudSyncModal';
import { AccountModal } from './components/accounts/AccountModal';
import { ResetAccountModal } from './components/accounts/ResetAccountModal';
import { AdvanceStageModal } from './components/accounts/AdvanceStageModal';
import { ExpenseModal } from './components/expenses/ExpenseModal';
import { PayoutModal } from './components/payouts/PayoutModal';
import { DashboardPage } from './pages/DashboardPage';
import { AccountsPage } from './pages/AccountsPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { PayoutsPage } from './pages/PayoutsPage';
import type {
  Account,
  AccountInput,
  AccountStage,
  AccountStatus,
  ConfirmState,
  Expense,
  ExpenseInput,
  PageId,
  Payout,
  PayoutInput,
  ToastItem,
  ToastVariant,
} from './types';

export const App: React.FC = () => {
  const [initialData] = useState(() => loadLocalStore());

  const [accounts, setAccounts] = useState<Account[]>(initialData.accounts);
  const [expenses, setExpenses] = useState<Expense[]>(initialData.expenses);
  const [payouts, setPayouts] = useState<Payout[]>(initialData.payouts);

  const [syncConfig, setSyncConfig] = useState<GistConfig | null>(() => loadGistConfig());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    loadGistConfig() ? 'synced' : 'disconnected'
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const [syncModalOpen, setSyncModalOpen] = useState(false);

  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Modal states
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [resettingAccount, setResettingAccount] = useState<Account | null>(null);
  const [advancingAccount, setAdvancingAccount] = useState<Account | null>(null);

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  const [payoutModalOpen, setPayoutModalOpen] = useState(false);
  const [editingPayout, setEditingPayout] = useState<Payout | null>(null);

  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Refs to coordinate local persistence vs. remote sync cleanly
  const isFirstRenderRef = useRef(true);
  const skipNextPushRef = useRef(false);
  const localUpdatedAtRef = useRef<string | null>(initialData.updatedAt);
  const pushTimerRef = useRef<number | null>(null);

  const addToast = useCallback((message: string, variant: ToastVariant = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, variant }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Persist to localStorage & auto-push to Private GitHub Gist when user mutates data
  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }

    const stamp = localUpdatedAtRef.current && skipNextPushRef.current
      ? localUpdatedAtRef.current
      : new Date().toISOString();
    localUpdatedAtRef.current = stamp;

    const ok = saveLocalStore({ accounts, expenses, payouts }, stamp);
    if (!ok) {
      addToast('Browser storage quota exceeded — export a JSON backup.', 'error');
    }

    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      return;
    }

    if (!syncConfig) return;

    if (pushTimerRef.current) {
      window.clearTimeout(pushTimerRef.current);
    }

    setSyncStatus('syncing');
    pushTimerRef.current = window.setTimeout(async () => {
      const res = await pushToGist(syncConfig.token, syncConfig.gistId, {
        accounts,
        expenses,
        payouts,
        updatedAt: stamp,
      });
      if (res.error) {
        setSyncStatus('error');
        setLastSyncError(res.error);
        addToast(`Cloud sync failed: ${res.error}`, 'error');
      } else {
        setSyncStatus('synced');
        setLastSyncError(null);
        setLastSyncedAt(new Date().toISOString());
      }
    }, 750);

    return () => {
      if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current);
    };
  }, [accounts, expenses, payouts, syncConfig, addToast]);

  // Smart two-way sync helper used on startup and Quick Sync button
  const runSmartSync = useCallback(
    async (cfg: GistConfig, silentIfUpToDate = true) => {
      setSyncStatus('syncing');
      setLastSyncError(null);

      const pulled = await pullFromGist(cfg.token, cfg.gistId);
      if (pulled.error || !pulled.data) {
        setSyncStatus('error');
        setLastSyncError(pulled.error || 'Sync failed');
        if (!silentIfUpToDate) addToast(pulled.error || 'Cloud sync failed', 'error');
        return;
      }

      const remote = pulled.data;
      const remoteTs = new Date(remote.updatedAt).getTime() || 0;
      const localTs = localUpdatedAtRef.current ? new Date(localUpdatedAtRef.current).getTime() || 0 : 0;

      const localHasRecords = accounts.length > 0 || expenses.length > 0 || payouts.length > 0;
      const remoteHasRecords =
        remote.accounts.length > 0 || remote.expenses.length > 0 || remote.payouts.length > 0;

      if ((remoteHasRecords && !localHasRecords) || remoteTs > localTs + 1000) {
        skipNextPushRef.current = true;
        localUpdatedAtRef.current = remote.updatedAt;
        setAccounts(remote.accounts);
        setExpenses(remote.expenses);
        setPayouts(remote.payouts);
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
        addToast('Synced latest records from GitHub Gist', 'info');
      } else if (localTs > remoteTs + 1000) {
        const pushRes = await pushToGist(cfg.token, cfg.gistId, {
          accounts,
          expenses,
          payouts,
          updatedAt: localUpdatedAtRef.current || new Date().toISOString(),
        });
        if (pushRes.error) {
          setSyncStatus('error');
          setLastSyncError(pushRes.error);
          if (!silentIfUpToDate) addToast(pushRes.error, 'error');
          return;
        }
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
        if (!silentIfUpToDate) addToast('Pushed local updates to GitHub Gist');
      } else {
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
        if (!silentIfUpToDate) addToast('Already up to date', 'info');
      }
    },
    [accounts, expenses, payouts, addToast]
  );

  // Pull latest from Gist on startup if already connected
  const startupSyncedRef = useRef(false);
  useEffect(() => {
    if (startupSyncedRef.current || !syncConfig) return;
    startupSyncedRef.current = true;
    void runSmartSync(syncConfig, true);
  }, [syncConfig, runSmartSync]);

  // Connect a new GitHub PAT: auto-finds existing secret Gist or creates one
  const handleConnectGist = async (token: string): Promise<{ ok: boolean; error?: string }> => {
    const userRes = await verifyGitHubToken(token);
    if (userRes.error || !userRes.username) {
      return { ok: false, error: userRes.error || 'Could not verify token.' };
    }

    const existing = await findExistingSyncGist(token);
    if (existing.error) {
      return { ok: false, error: existing.error };
    }

    const localHasData = accounts.length > 0 || expenses.length > 0 || payouts.length > 0;

    if (existing.gistId && existing.htmlUrl) {
      // Found existing secret Gist from another device!
      const cfg: GistConfig = {
        token,
        gistId: existing.gistId,
        username: userRes.username,
        htmlUrl: existing.htmlUrl,
      };
      const pulled = await pullFromGist(token, existing.gistId);
      if (pulled.error || !pulled.data) {
        return { ok: false, error: pulled.error || 'Failed to read existing Gist.' };
      }

      saveGistConfig(cfg);
      setSyncConfig(cfg);
      setLastSyncError(null);

      const remoteHasData =
        pulled.data.accounts.length > 0 ||
        pulled.data.expenses.length > 0 ||
        pulled.data.payouts.length > 0;

      if (remoteHasData) {
        skipNextPushRef.current = true;
        localUpdatedAtRef.current = pulled.data.updatedAt;
        setAccounts(pulled.data.accounts);
        setExpenses(pulled.data.expenses);
        setPayouts(pulled.data.payouts);
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
        addToast(`Connected @${userRes.username} — loaded ${pulled.data.accounts.length} account(s) from Gist`);
      } else if (localHasData) {
        const stamp = new Date().toISOString();
        localUpdatedAtRef.current = stamp;
        await pushToGist(token, existing.gistId, { accounts, expenses, payouts, updatedAt: stamp });
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
        addToast(`Connected @${userRes.username} — uploaded local data to Gist`);
      } else {
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
        addToast(`Connected @${userRes.username} to existing Secret Gist`);
      }
      return { ok: true };
    }

    // No existing Gist found — create a new Private Secret Gist
    const stamp = localUpdatedAtRef.current || new Date().toISOString();
    const created = await createSecretSyncGist(token, {
      accounts,
      expenses,
      payouts,
      updatedAt: stamp,
    });
    if (created.error || !created.gistId || !created.htmlUrl) {
      return { ok: false, error: created.error || 'Failed to create Secret Gist.' };
    }

    const cfg: GistConfig = {
      token,
      gistId: created.gistId,
      username: userRes.username,
      htmlUrl: created.htmlUrl,
    };
    saveGistConfig(cfg);
    setSyncConfig(cfg);
    setSyncStatus('synced');
    setLastSyncError(null);
    setLastSyncedAt(new Date().toISOString());
    addToast(`Secret Gist created for @${userRes.username} — auto-sync active!`);
    return { ok: true };
  };

  const handleManualPull = async () => {
    if (!syncConfig) return;
    setSyncStatus('syncing');
    setLastSyncError(null);
    const pulled = await pullFromGist(syncConfig.token, syncConfig.gistId);
    if (pulled.error || !pulled.data) {
      setSyncStatus('error');
      setLastSyncError(pulled.error || 'Pull failed');
      addToast(pulled.error || 'Failed to pull from GitHub Gist', 'error');
      return;
    }
    skipNextPushRef.current = true;
    localUpdatedAtRef.current = pulled.data.updatedAt;
    setAccounts(pulled.data.accounts);
    setExpenses(pulled.data.expenses);
    setPayouts(pulled.data.payouts);
    setSyncStatus('synced');
    setLastSyncedAt(new Date().toISOString());
    addToast('Pulled latest records from GitHub Gist');
  };

  const handleManualPush = async () => {
    if (!syncConfig) return;
    setSyncStatus('syncing');
    setLastSyncError(null);
    const stamp = new Date().toISOString();
    localUpdatedAtRef.current = stamp;
    saveLocalStore({ accounts, expenses, payouts }, stamp);
    const res = await pushToGist(syncConfig.token, syncConfig.gistId, {
      accounts,
      expenses,
      payouts,
      updatedAt: stamp,
    });
    if (res.error) {
      setSyncStatus('error');
      setLastSyncError(res.error);
      addToast(res.error, 'error');
      return;
    }
    setSyncStatus('synced');
    setLastSyncedAt(new Date().toISOString());
    addToast('Pushed local records to GitHub Gist');
  };

  const handleDisconnectGist = () => {
    clearGistConfig();
    setSyncConfig(null);
    setSyncStatus('disconnected');
    setLastSyncError(null);
    setLastSyncedAt(null);
    addToast('Disconnected from GitHub Gist (local data kept)', 'info');
  };

  const existingFirms = useMemo(() => {
    return Array.from(
      new Set(
        [
          ...accounts.map((a) => a.firm),
          ...expenses.map((e) => e.firm),
          ...payouts.map((p) => p.firm),
        ].filter(Boolean)
      )
    );
  }, [accounts, expenses, payouts]);

  const navCounts = useMemo(
    () => ({
      activeAccounts: accounts.filter((a) => a.status === 'Active').length,
      pendingPayouts: payouts.filter((p) => p.status === 'Pending' || p.status === 'Processing').length,
    }),
    [accounts, payouts]
  );

  // ============================================================
  // BACKUP EXPORT / IMPORT
  // ============================================================
  const handleExportBackup = () => {
    const payload = {
      version: 2,
      updatedAt: localUpdatedAtRef.current || new Date().toISOString(),
      accounts,
      expenses,
      payouts,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `propfirm-tracker-backup-${todayLocalISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    addToast('Backup JSON exported');
  };

  const handleImportBackupFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseBackupJson(text);
      if (parsed.error || !parsed.data) {
        addToast(parsed.error || 'Invalid backup file', 'error');
        return;
      }
      const next = parsed.data;
      setConfirmState({
        title: 'Restore Backup?',
        message: `Import ${next.accounts.length} account(s), ${next.expenses.length} expense(s), and ${next.payouts.length} payout(s)?`,
        detail: 'This will replace the records currently saved here (and sync to Cloud if connected).',
        confirmLabel: 'Restore Backup',
        variant: 'warn',
        onConfirm: () => {
          setAccounts(next.accounts);
          setExpenses(next.expenses);
          setPayouts(next.payouts);
          addToast('Backup restored successfully');
        },
      });
    };
    reader.onerror = () => {
      addToast('Failed to read backup file', 'error');
    };
    reader.readAsText(file);
  };

  // ============================================================
  // ACCOUNT HANDLERS
  // ============================================================
  const handleSaveAccount = async (
    input: AccountInput,
    options: { editingId?: string; autoLogFee: boolean }
  ): Promise<boolean> => {
    if (options.editingId) {
      const updated: Account = {
        ...input,
        _id: options.editingId,
        balanceUpdatedAt: input.balanceUpdatedAt ?? new Date().toISOString(),
      };
      setAccounts((prev) => prev.map((a) => (a._id === options.editingId ? updated : a)));
      addToast(`Updated ${updated.firm} · ${updated.id}`);
      return true;
    }

    const created: Account = {
      ...input,
      _id: createId(),
      balanceUpdatedAt: new Date().toISOString(),
    };
    setAccounts((prev) => [created, ...prev]);

    if (options.autoLogFee && input.fee > 0) {
      const exp: Expense = {
        _id: createId(),
        date: input.date || todayLocalISO(),
        firm: input.firm,
        type: 'Challenge Fee',
        desc: `Challenge fee — ${input.id}`,
        amount: input.fee,
        ref: input.id,
        notes: 'Auto-logged from account creation',
      };
      setExpenses((prev) => [exp, ...prev]);
      addToast(`Account added + ${fmtUSD(input.fee)} challenge fee logged`);
    } else {
      addToast(`Account added — ${created.firm} ${created.id}`);
    }

    return true;
  };

  const handleQuickBalanceSave = async (
    account: Account,
    update: { currentBalance: number; peakBalance: number; dailyPnl: number; status?: AccountStatus }
  ): Promise<boolean> => {
    const updated: Account = {
      ...account,
      currentBalance: update.currentBalance,
      peakBalance: update.peakBalance,
      dailyPnl: update.dailyPnl,
      status: update.status ?? account.status,
      balanceUpdatedAt: new Date().toISOString(),
    };
    setAccounts((prev) => prev.map((a) => (a._id === account._id ? updated : a)));
    addToast(
      update.status === 'Breached'
        ? `${account.id} marked Breached (${fmtUSD(update.currentBalance)})`
        : `${account.id} balance updated to ${fmtUSD(update.currentBalance)}`,
      update.status === 'Breached' ? 'warning' : 'success'
    );
    return true;
  };

  const handleConfirmReset = async (
    account: Account,
    payload: { fee: number; date: string; notes: string }
  ): Promise<boolean> => {
    const nextResets = account.resets + 1;
    const updated: Account = {
      ...account,
      phase: 'Phase 1',
      status: 'Active',
      resets: nextResets,
      currentBalance: account.size,
      peakBalance: account.size,
      dailyPnl: 0,
      profitTargetPct: account.profitTargetPct ?? defaultProfitTargetForStage('Phase 1'),
      balanceUpdatedAt: new Date().toISOString(),
    };

    setAccounts((prev) => prev.map((a) => (a._id === account._id ? updated : a)));

    if (payload.fee > 0) {
      const exp: Expense = {
        _id: createId(),
        date: payload.date,
        firm: account.firm,
        type: 'Reset Fee',
        desc: `Account reset #${nextResets} — ${account.id}`,
        amount: payload.fee,
        ref: account.id,
        notes: payload.notes || 'Auto-logged from account reset',
      };
      setExpenses((prev) => [exp, ...prev]);
      addToast(`Account reset + ${fmtUSD(payload.fee)} expense logged`);
    } else {
      addToast(`${account.id} reset to Phase 1 (Active)`);
    }

    return true;
  };

  const handleConfirmAdvance = async (
    account: Account,
    payload: {
      nextStage: AccountStage;
      newAccountId: string;
      profitTargetPct: number | null;
      profitTargetUsd: number | null;
      activationFee: number;
    }
  ): Promise<boolean> => {
    const updated: Account = {
      ...account,
      id: payload.newAccountId,
      phase: payload.nextStage,
      status: 'Active',
      currentBalance: account.size,
      peakBalance: account.size,
      dailyPnl: 0,
      profitTargetPct: payload.profitTargetPct,
      profitTargetUsd: payload.profitTargetUsd,
      balanceUpdatedAt: new Date().toISOString(),
    };

    setAccounts((prev) => prev.map((a) => (a._id === account._id ? updated : a)));

    if (payload.activationFee > 0) {
      const exp: Expense = {
        _id: createId(),
        date: todayLocalISO(),
        firm: account.firm,
        type: 'Other Fee',
        desc: `Funded activation fee — ${payload.newAccountId}`,
        amount: payload.activationFee,
        ref: payload.newAccountId,
        notes: 'Auto-logged when advancing to Funded',
      };
      setExpenses((prev) => [exp, ...prev]);
      addToast(`Advanced to ${payload.nextStage} + ${fmtUSD(payload.activationFee)} fee logged`);
      return true;
    }

    addToast(`${payload.newAccountId} advanced to ${payload.nextStage}!`);
    return true;
  };

  const requestDeleteAccount = (account: Account) => {
    setConfirmState({
      title: `Delete ${account.id}?`,
      message: `Remove ${account.firm} — ${account.id} from your accounts list?`,
      detail:
        'Your historical expenses (challenge/reset fees) and payouts linked to this account will remain intact so your lifetime Net P&L stays accurate.',
      confirmLabel: 'Delete Account',
      variant: 'danger',
      onConfirm: () => {
        setAccounts((prev) => prev.filter((a) => a._id !== account._id));
        addToast(`Removed ${account.id}`);
      },
    });
  };

  // ============================================================
  // EXPENSE HANDLERS
  // ============================================================
  const handleSaveExpense = async (input: ExpenseInput, editingId?: string): Promise<boolean> => {
    if (editingId) {
      const updated: Expense = { ...input, _id: editingId };
      setExpenses((prev) => prev.map((e) => (e._id === editingId ? updated : e)));
      addToast(`Expense updated — ${fmtUSD(updated.amount)}`);
      return true;
    }

    const created: Expense = { ...input, _id: createId() };
    setExpenses((prev) => [created, ...prev]);
    addToast(`Expense recorded — ${fmtUSD(created.amount)}`);
    return true;
  };

  const requestDeleteExpense = (expense: Expense) => {
    setConfirmState({
      title: 'Delete Expense?',
      message: `Remove the ${fmtUSD(expense.amount)} ${expense.type} for ${expense.firm}?`,
      confirmLabel: 'Delete Expense',
      variant: 'danger',
      onConfirm: () => {
        setExpenses((prev) => prev.filter((e) => e._id !== expense._id));
        addToast('Expense deleted');
      },
    });
  };

  // ============================================================
  // PAYOUT HANDLERS
  // ============================================================
  const handleSavePayout = async (input: PayoutInput, editingId?: string): Promise<boolean> => {
    if (editingId) {
      const updated: Payout = { ...input, _id: editingId };
      setPayouts((prev) => prev.map((p) => (p._id === editingId ? updated : p)));
      addToast(`Payout updated — ${fmtUSD(updated.net)} net`);
      return true;
    }

    const created: Payout = { ...input, _id: createId() };
    setPayouts((prev) => [created, ...prev]);
    addToast(`Payout saved — ${fmtUSD(created.net)} net (${created.split}% split)`);
    return true;
  };

  const handleMarkPayoutReceived = async (payout: Payout) => {
    setPayouts((prev) =>
      prev.map((p) => (p._id === payout._id ? { ...p, status: 'Received' } : p))
    );
    addToast(`Marked ${fmtUSD(payout.net)} payout from ${payout.firm} as Received`);
  };

  const requestDeletePayout = (payout: Payout) => {
    setConfirmState({
      title: 'Delete Payout?',
      message: `Remove the ${fmtUSD(payout.net)} payout from ${payout.firm} (${payout.acct})?`,
      confirmLabel: 'Delete Payout',
      variant: 'danger',
      onConfirm: () => {
        setPayouts((prev) => prev.filter((p) => p._id !== payout._id));
        addToast('Payout deleted');
      },
    });
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        onExportBackup={handleExportBackup}
        onImportBackupFile={handleImportBackupFile}
        syncConfig={syncConfig}
        syncStatus={syncStatus}
        onOpenSyncModal={() => setSyncModalOpen(true)}
        onQuickSync={() => {
          if (syncConfig) void runSmartSync(syncConfig, false);
        }}
        mobileOpen={mobileMenuOpen}
        onMobileOpenChange={setMobileMenuOpen}
        counts={navCounts}
      />

      <main className="lg:pl-[236px]">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {activePage === 'dashboard' && (
            <DashboardPage
              accounts={accounts}
              expenses={expenses}
              payouts={payouts}
              onNavigate={setActivePage}
            />
          )}

          {activePage === 'accounts' && (
            <AccountsPage
              accounts={accounts}
              expenses={expenses}
              payouts={payouts}
              onOpenAdd={() => {
                setEditingAccount(null);
                setAccountModalOpen(true);
              }}
              onEdit={(acc) => {
                setEditingAccount(acc);
                setAccountModalOpen(true);
              }}
              onReset={(acc) => setResettingAccount(acc)}
              onAdvance={(acc) => setAdvancingAccount(acc)}
              onDelete={requestDeleteAccount}
              onQuickBalanceSave={handleQuickBalanceSave}
            />
          )}

          {activePage === 'expenses' && (
            <ExpensesPage
              expenses={expenses}
              onOpenAdd={() => {
                setEditingExpense(null);
                setExpenseModalOpen(true);
              }}
              onEdit={(exp) => {
                setEditingExpense(exp);
                setExpenseModalOpen(true);
              }}
              onDelete={requestDeleteExpense}
            />
          )}

          {activePage === 'payouts' && (
            <PayoutsPage
              payouts={payouts}
              onOpenAdd={() => {
                setEditingPayout(null);
                setPayoutModalOpen(true);
              }}
              onEdit={(pay) => {
                setEditingPayout(pay);
                setPayoutModalOpen(true);
              }}
              onMarkReceived={handleMarkPayoutReceived}
              onDelete={requestDeletePayout}
            />
          )}
        </div>
      </main>

      {/* Modals */}
      <CloudSyncModal
        open={syncModalOpen}
        config={syncConfig}
        status={syncStatus}
        lastSyncedAt={lastSyncedAt}
        lastError={lastSyncError}
        onClose={() => setSyncModalOpen(false)}
        onConnect={handleConnectGist}
        onPullNow={handleManualPull}
        onPushNow={handleManualPush}
        onDisconnect={handleDisconnectGist}
      />

      <AccountModal
        open={accountModalOpen}
        editingAccount={editingAccount}
        existingFirms={existingFirms}
        onClose={() => {
          setAccountModalOpen(false);
          setEditingAccount(null);
        }}
        onSave={handleSaveAccount}
      />

      <ResetAccountModal
        account={resettingAccount}
        onClose={() => setResettingAccount(null)}
        onConfirmReset={handleConfirmReset}
      />

      <AdvanceStageModal
        account={advancingAccount}
        onClose={() => setAdvancingAccount(null)}
        onConfirmAdvance={handleConfirmAdvance}
      />

      <ExpenseModal
        open={expenseModalOpen}
        editingExpense={editingExpense}
        accounts={accounts}
        existingFirms={existingFirms}
        onClose={() => {
          setExpenseModalOpen(false);
          setEditingExpense(null);
        }}
        onSave={handleSaveExpense}
      />

      <PayoutModal
        open={payoutModalOpen}
        editingPayout={editingPayout}
        accounts={accounts}
        onClose={() => {
          setPayoutModalOpen(false);
          setEditingPayout(null);
        }}
        onSave={handleSavePayout}
        onNavigateAccounts={() => setActivePage('accounts')}
      />

      <ConfirmModal state={confirmState} onClose={() => setConfirmState(null)} />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};

export default App;
