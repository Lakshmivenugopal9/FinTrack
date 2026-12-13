import { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { LandingPage } from './components/landing/LandingPage.tsx';
import { AuthView } from './components/auth/AuthView.tsx';
import { OnboardingView } from './components/auth/OnboardingView.tsx';
import { AppShell } from './components/layout/AppShell.tsx';
import { QuickTransactionModal } from './components/modals/QuickTransactionModal.tsx';
import { DashboardView } from './components/views/DashboardView.tsx';
import { AccountsView } from './components/views/AccountsView.tsx';
import { TransactionsView } from './components/views/TransactionsView.tsx';
import { TransfersView } from './components/views/TransfersView.tsx';
import { PlannedPaymentsView } from './components/views/PlannedPaymentsView.tsx';
import { BudgetsView } from './components/views/BudgetsView.tsx';
import { SavingsGoalsView } from './components/views/SavingsGoalsView.tsx';
import { AnalyticsView } from './components/views/AnalyticsView.tsx';
import { LiteracyView } from './components/views/LiteracyView.tsx';
import { NotificationsView } from './components/views/NotificationsView.tsx';
import { SettingsView } from './components/views/SettingsView.tsx';
import { authFetch } from './lib/firebase.ts';
import type { AppRoute, NotificationItem, TransactionItem } from './types/finance.ts';
import { FinTrackLogo } from './components/brand/FinTrackLogo.tsx';
import { PageTransition } from './components/ui/MotionPrimitives.tsx';

function WorkspaceRouter() {
  const { user, loading } = useAuth();
  const [authScreen, setAuthScreen] = useState<{
    open: boolean;
    mode: 'login' | 'register' | 'reset' | 'verify';
    token?: string;
  }>(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      const vt = p.get('verifyToken');
      const rt = p.get('resetToken');
      const fbMode = p.get('mode');
      const oobCode = p.get('oobCode');
      if (fbMode === 'verifyEmail' && oobCode) return { open: true, mode: 'verify', token: oobCode };
      if (fbMode === 'resetPassword' && oobCode) return { open: true, mode: 'reset', token: oobCode };
      if (vt) return { open: true, mode: 'verify', token: vt };
      if (rt) return { open: true, mode: 'reset', token: rt };
    }
    return { open: false, mode: 'register' };
  });

  const [activeRoute, setActiveRoute] = useState<AppRoute>('dashboard');
  const [refreshKey, setRefreshKey] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txModalType, setTxModalType] = useState<'income' | 'expense'>('expense');
  const [editingTx, setEditingTx] = useState<TransactionItem | null>(null);

  const triggerRefresh = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    if (!user || !user.onboardingCompleted) return;
    let active = true;
    const loadUnread = async () => {
      try {
        const resp = await authFetch('/api/notifications');
        const isJson = (resp.headers.get('content-type') || '')
          .toLowerCase()
          .includes('application/json');
        if (resp.ok && isJson && active) {
          const d = await resp.json();
          const list: NotificationItem[] = d.notifications || [];
          setUnreadCount(list.filter((n) => !n.isRead).length);
        }
      } catch {
        // Ignore transient badge load error
      }
    };
    loadUnread();
    return () => {
      active = false;
    };
  }, [user, refreshKey]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="text-center space-y-3">
          <FinTrackLogo size="md" />
          <div className="w-6 h-6 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-medium text-slate-500">Preparing your FinTrack workspace...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    if (authScreen.open) {
      return (
        <AuthView
          initialMode={authScreen.mode}
          initialToken={authScreen.token}
          onBackToLanding={() => setAuthScreen({ open: false, mode: 'login' })}
        />
      );
    }
    return (
      <LandingPage
        onStart={() => setAuthScreen({ open: true, mode: 'register' })}
        onSignIn={() => setAuthScreen({ open: true, mode: 'login' })}
      />
    );
  }

  if (!user.onboardingCompleted) {
    return <OnboardingView />;
  }

  const openQuickAdd = (defaultType: 'income' | 'expense' = 'expense') => {
    setEditingTx(null);
    setTxModalType(defaultType);
    setTxModalOpen(true);
  };

  const openEditTx = (tx: TransactionItem) => {
    setEditingTx(tx);
    setTxModalType(tx.type === 'income' ? 'income' : 'expense');
    setTxModalOpen(true);
  };

  return (
    <AppShell
      activeRoute={activeRoute}
      unreadNotifications={unreadCount}
      onNavigate={setActiveRoute}
      onQuickAdd={() => openQuickAdd(activeRoute === 'income' ? 'income' : 'expense')}
    >
      <PageTransition routeKey={activeRoute}>
        {activeRoute === 'dashboard' && (
          <DashboardView
            refreshKey={refreshKey}
            onNavigate={setActiveRoute}
            onQuickAdd={openQuickAdd}
          />
        )}
        {activeRoute === 'accounts' && (
          <AccountsView refreshKey={refreshKey} onChanged={triggerRefresh} />
        )}
        {activeRoute === 'income' && (
          <TransactionsView
            mode="income"
            refreshKey={refreshKey}
            onAddNew={openQuickAdd}
            onEdit={openEditTx}
            onChanged={triggerRefresh}
          />
        )}
        {activeRoute === 'expenses' && (
          <TransactionsView
            mode="expense"
            refreshKey={refreshKey}
            onAddNew={openQuickAdd}
            onEdit={openEditTx}
            onChanged={triggerRefresh}
          />
        )}
        {activeRoute === 'transfers' && (
          <TransfersView refreshKey={refreshKey} onChanged={triggerRefresh} />
        )}
        {activeRoute === 'planned' && (
          <PlannedPaymentsView refreshKey={refreshKey} onChanged={triggerRefresh} />
        )}
        {activeRoute === 'budgets' && (
          <BudgetsView refreshKey={refreshKey} onChanged={triggerRefresh} />
        )}
        {activeRoute === 'goals' && (
          <SavingsGoalsView refreshKey={refreshKey} onChanged={triggerRefresh} />
        )}
        {activeRoute === 'analytics' && <AnalyticsView refreshKey={refreshKey} />}
        {activeRoute === 'literacy' && <LiteracyView />}
        {activeRoute === 'notifications' && (
          <NotificationsView refreshKey={refreshKey} onChanged={triggerRefresh} />
        )}
        {activeRoute === 'settings' && <SettingsView />}
      </PageTransition>

      <QuickTransactionModal
        open={txModalOpen}
        defaultType={txModalType}
        editingTransaction={editingTx}
        onClose={() => {
          setTxModalOpen(false);
          setEditingTx(null);
        }}
        onSaved={triggerRefresh}
      />
    </AppShell>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <WorkspaceRouter />
    </AuthProvider>
  );
}
