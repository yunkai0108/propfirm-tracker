import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { RefreshCw } from 'lucide-react';
import { supabase } from './lib/supabase';
import { defaultProfitTargetForStage } from './lib/constants';
import { fmtUSD, todayLocalISO } from './lib/format';
import {
  deleteAccountById,
  deleteExpenseById,
  deletePayoutById,
  insertAccount,
  insertExpense,
  insertPayout,
  loadAllData,
  updateAccount,
  updateAccountBalance,
  updateExpense,
  updatePayout,
  updatePayoutStatus,
} from './services/db';
import { AuthScreen } from './components/auth/AuthScreen';
import { Sidebar } from './components/layout/Sidebar';
import { ToastContainer } from './components/ui/ToastContainer';
import { ConfirmModal } from './components/ui/ConfirmModal';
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
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);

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

  const loadedUserIdRef = useRef<string | null>(null);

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

  const hydrateUserData = useCallback(
    async (userId: string) => {
      setLoadingData(true);
      setLoadError(null);
      const res = await loadAllData(userId);
      setLoadingData(false);

      if (res.error || !res.data) {
        setLoadError(res.error || 'Could not load your records.');
        addToast(res.error || 'Failed to load data', 'error');
        return;
      }

      loadedUserIdRef.current = userId;
      setAccounts(res.data.accounts);
      setExpenses(res.data.expenses);
      setPayouts(res.data.payouts);
    },
    [addToast]
  );

  // Single unified Supabase auth listener
  useEffect(() => {
    let mounted = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser) {
        if (loadedUserIdRef.current !== nextUser.id) {
          void hydrateUserData(nextUser.id);
        }
      } else if (event === 'SIGNED_OUT' || event === 'INITIAL_SESSION') {
        loadedUserIdRef.current = null;
        setAccounts([]);
        setExpenses([]);
        setPayouts([]);
        setActivePage('dashboard');
      }
    });

    const handleVisibility = async () => {
      if (document.visibilityState !== 'visible' || !loadedUserIdRef.current) return;
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session && mounted) {
        loadedUserIdRef.current = null;
        setUser(null);
        setAccounts([]);
        setExpenses([]);
        setPayouts([]);
        addToast('Session expired — please sign in again.', 'warning');
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      mounted = false;
      subscription.unsubscribe();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [hydrateUserData, addToast]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    loadedUserIdRef.current = null;
    setUser(null);
    setAccounts([]);
    setExpenses([]);
    setPayouts([]);
    setActivePage('dashboard');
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
  // ACCOUNT HANDLERS
  // ============================================================
  const handleSaveAccount = async (
    input: AccountInput,
    options: { editingId?: string; autoLogFee: boolean }
  ): Promise<boolean> => {
    if (!user) return false;

    if (options.editingId) {
      const res = await updateAccount(options.editingId, input);
      if (res.error || !res.data) {
        addToast(res.error || 'Failed to update account', 'error');
        return false;
      }
      setAccounts((prev) => prev.map((a) => (a._id === options.editingId ? res.data! : a)));
      addToast(`Updated ${res.data.firm} · ${res.data.id}`);
      return true;
    }

    const res = await insertAccount(user.id, input);
    if (res.error || !res.data) {
      addToast(res.error || 'Failed to add account', 'error');
      return false;
    }

    setAccounts((prev) => [res.data!, ...prev]);

    if (options.autoLogFee && input.fee > 0) {
      const expRes = await insertExpense(user.id, {
        date: input.date || todayLocalISO(),
        firm: input.firm,
        type: 'Challenge Fee',
        desc: `Challenge fee — ${input.id}`,
        amount: input.fee,
        ref: input.id,
        notes: 'Auto-logged from account creation',
      });
      if (expRes.data) {
        setExpenses((prev) => [expRes.data!, ...prev]);
        addToast(`Account added + ${fmtUSD(input.fee)} challenge fee logged`);
      } else {
        addToast(`Account added, but failed to log expense: ${expRes.error}`, 'warning');
      }
    } else {
      addToast(`Account added — ${res.data.firm} ${res.data.id}`);
    }

    return true;
  };

  const handleQuickBalanceSave = async (
    account: Account,
    update: { currentBalance: number; peakBalance: number; dailyPnl: number; status?: AccountStatus }
  ): Promise<boolean> => {
    const res = await updateAccountBalance(account, update);
    if (res.error || !res.data) {
      addToast(res.error || 'Failed to update balance', 'error');
      return false;
    }
    setAccounts((prev) => prev.map((a) => (a._id === account._id ? res.data! : a)));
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
    if (!user) return false;
    const nextResets = account.resets + 1;
    const updatedInput: AccountInput = {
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

    const accRes = await updateAccount(account._id, updatedInput);
    if (accRes.error || !accRes.data) {
      addToast(accRes.error || 'Failed to reset account', 'error');
      return false;
    }

    setAccounts((prev) => prev.map((a) => (a._id === account._id ? accRes.data! : a)));

    if (payload.fee > 0) {
      const expRes = await insertExpense(user.id, {
        date: payload.date,
        firm: account.firm,
        type: 'Reset Fee',
        desc: `Account reset #${nextResets} — ${account.id}`,
        amount: payload.fee,
        ref: account.id,
        notes: payload.notes || 'Auto-logged from account reset',
      });
      if (expRes.data) {
        setExpenses((prev) => [expRes.data!, ...prev]);
        addToast(`Account reset + ${fmtUSD(payload.fee)} expense logged`);
      } else {
        addToast(`Account reset, but fee failed to log: ${expRes.error}`, 'warning');
      }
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
      activationFee: number;
    }
  ): Promise<boolean> => {
    if (!user) return false;

    const updatedInput: AccountInput = {
      ...account,
      id: payload.newAccountId,
      phase: payload.nextStage,
      status: 'Active',
      currentBalance: account.size,
      peakBalance: account.size,
      dailyPnl: 0,
      profitTargetPct: payload.profitTargetPct,
      balanceUpdatedAt: new Date().toISOString(),
    };

    const accRes = await updateAccount(account._id, updatedInput);
    if (accRes.error || !accRes.data) {
      addToast(accRes.error || 'Failed to advance stage', 'error');
      return false;
    }

    setAccounts((prev) => prev.map((a) => (a._id === account._id ? accRes.data! : a)));

    if (payload.activationFee > 0) {
      const expRes = await insertExpense(user.id, {
        date: todayLocalISO(),
        firm: account.firm,
        type: 'Other Fee',
        desc: `Funded activation fee — ${payload.newAccountId}`,
        amount: payload.activationFee,
        ref: payload.newAccountId,
        notes: 'Auto-logged when advancing to Funded',
      });
      if (expRes.data) {
        setExpenses((prev) => [expRes.data!, ...prev]);
        addToast(`Advanced to ${payload.nextStage} + ${fmtUSD(payload.activationFee)} fee logged`);
        return true;
      }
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
      onConfirm: async () => {
        const res = await deleteAccountById(account._id);
        if (res.error) {
          addToast(`Could not delete account: ${res.error}`, 'error');
          return;
        }
        setAccounts((prev) => prev.filter((a) => a._id !== account._id));
        addToast(`Removed ${account.id}`);
      },
    });
  };

  // ============================================================
  // EXPENSE HANDLERS
  // ============================================================
  const handleSaveExpense = async (input: ExpenseInput, editingId?: string): Promise<boolean> => {
    if (!user) return false;

    if (editingId) {
      const res = await updateExpense(editingId, input);
      if (res.error || !res.data) {
        addToast(res.error || 'Failed to update expense', 'error');
        return false;
      }
      setExpenses((prev) => prev.map((e) => (e._id === editingId ? res.data! : e)));
      addToast(`Expense updated — ${fmtUSD(res.data.amount)}`);
      return true;
    }

    const res = await insertExpense(user.id, input);
    if (res.error || !res.data) {
      addToast(res.error || 'Failed to save expense', 'error');
      return false;
    }
    setExpenses((prev) => [res.data!, ...prev]);
    addToast(`Expense recorded — ${fmtUSD(res.data.amount)}`);
    return true;
  };

  const requestDeleteExpense = (expense: Expense) => {
    setConfirmState({
      title: 'Delete Expense?',
      message: `Remove the ${fmtUSD(expense.amount)} ${expense.type} for ${expense.firm}?`,
      confirmLabel: 'Delete Expense',
      variant: 'danger',
      onConfirm: async () => {
        const res = await deleteExpenseById(expense._id);
        if (res.error) {
          addToast(`Could not delete expense: ${res.error}`, 'error');
          return;
        }
        setExpenses((prev) => prev.filter((e) => e._id !== expense._id));
        addToast('Expense deleted');
      },
    });
  };

  // ============================================================
  // PAYOUT HANDLERS
  // ============================================================
  const handleSavePayout = async (input: PayoutInput, editingId?: string): Promise<boolean> => {
    if (!user) return false;

    if (editingId) {
      const res = await updatePayout(editingId, input);
      if (res.error || !res.data) {
        addToast(res.error || 'Failed to update payout', 'error');
        return false;
      }
      setPayouts((prev) => prev.map((p) => (p._id === editingId ? res.data! : p)));
      addToast(`Payout updated — ${fmtUSD(res.data.net)} net`);
      return true;
    }

    const res = await insertPayout(user.id, input);
    if (res.error || !res.data) {
      addToast(res.error || 'Failed to save payout', 'error');
      return false;
    }
    setPayouts((prev) => [res.data!, ...prev]);
    addToast(`Payout saved — ${fmtUSD(res.data.net)} net (${res.data.split}% split)`);
    return true;
  };

  const handleMarkPayoutReceived = async (payout: Payout) => {
    const res = await updatePayoutStatus(payout._id, 'Received');
    if (res.error || !res.data) {
      addToast(res.error || 'Failed to update payout status', 'error');
      return;
    }
    setPayouts((prev) => prev.map((p) => (p._id === payout._id ? res.data! : p)));
    addToast(`Marked ${fmtUSD(payout.net)} payout from ${payout.firm} as Received`);
  };

  const requestDeletePayout = (payout: Payout) => {
    setConfirmState({
      title: 'Delete Payout?',
      message: `Remove the ${fmtUSD(payout.net)} payout from ${payout.firm} (${payout.acct})?`,
      confirmLabel: 'Delete Payout',
      variant: 'danger',
      onConfirm: async () => {
        const res = await deletePayoutById(payout._id);
        if (res.error) {
          addToast(`Could not delete payout: ${res.error}`, 'error');
          return;
        }
        setPayouts((prev) => prev.filter((p) => p._id !== payout._id));
        addToast('Payout deleted');
      },
    });
  };

  // ============================================================
  // RENDER
  // ============================================================
  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#09090b]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/15 border-t-zinc-100" />
          <span className="font-numeric text-xs text-zinc-500">Connecting...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthScreen />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        userEmail={user.email || ''}
        onSignOut={handleSignOut}
        mobileOpen={mobileMenuOpen}
        onMobileOpenChange={setMobileMenuOpen}
        counts={navCounts}
      />

      <main className="lg:pl-[236px]">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {/* Load Error Banner with Retry */}
          {loadError && (
            <div className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-xs text-rose-200">
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => hydrateUserData(user.id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/30 px-3 py-1.5 font-medium text-rose-200 hover:bg-rose-500/20"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
            </div>
          )}

          {loadingData ? (
            <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/15 border-t-zinc-100" />
              <span className="font-numeric text-xs text-zinc-500">Syncing portfolio...</span>
            </div>
          ) : (
            <>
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
            </>
          )}
        </div>
      </main>

      {/* Modals */}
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
