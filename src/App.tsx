import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  BarChart3,
  BookOpen,
  Boxes,
  ClipboardList,
  CreditCard,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  PhoneCall,
  Receipt,
  Settings,
  Shield,
  ShoppingBag,
  Truck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase';
import { t, type AppLanguage } from './lib/i18n';
import {
  getPendingAppMode,
  getUserAppMode,
  setPendingAppMode,
  setPendingReferralCode,
  setUserAppMode,
} from './lib/individual-store';
import {
  listOfflineOperations,
  removeOfflineOperation,
  updateOfflineOperation,
  type OfflineQueueItem,
} from './lib/offline-queue';
import type { BusinessSnapshot, NavSection } from './types/bolkhata';
import type { AppMode } from './types/individual';
import { BolKhataLogo } from './components/BolKhataLogo';
import { AnimatedOnboardingWizard, AuthLandingScreen } from './components/OnboardingFlow';
import { PublicSplitView } from './components/PublicSplitView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { VoiceCallCopilot } from './components/VoiceCallCopilot';
import { WorkspaceModeSelector } from './components/WorkspaceModeSelector';

const IndividualWorkspace = lazy(() =>
  import('./components/IndividualWorkspace').then((m) => ({ default: m.IndividualWorkspace })),
);

const DashboardModule = lazy(() =>
  import('./components/DashboardModule').then((m) => ({ default: m.DashboardModule })),
);
const AiTextChatStudio = lazy(() =>
  import('./components/AiTextChatStudio').then((m) => ({ default: m.AiTextChatStudio })),
);
const LedgerAndContactsModule = lazy(() =>
  import('./components/LedgerAndContactsModule').then((m) => ({
    default: m.LedgerAndContactsModule,
  })),
);
const OperationsModule = lazy(() =>
  import('./components/OperationsModule').then((m) => ({ default: m.OperationsModule })),
);
const SubscriptionAndSettingsModule = lazy(() =>
  import('./components/SubscriptionAndSettingsModule').then((m) => ({
    default: m.SubscriptionAndSettingsModule,
  })),
);
const AdminPanelModule = lazy(() =>
  import('./components/AdminPanelModule').then((m) => ({ default: m.AdminPanelModule })),
);

const queryClient = new QueryClient();

interface MeResponse {
  profile: {
    id: string;
    uid: string;
    email: string;
    fullName: string;
    preferredLanguage: 'en' | 'ne';
  };
  businesses: Array<{
    business: { id: string; name: string; subscriptionTier: string };
    role: string;
  }>;
  isAdmin?: boolean;
}

interface NavItemDef {
  id: NavSection;
  labelKey: string;
  group: 'core' | 'commerce' | 'organization';
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItemDef[] = [
  { id: 'dashboard', labelKey: 'dashboard', group: 'core', icon: LayoutDashboard },
  { id: 'ai_assistant', labelKey: 'aiAssistant', group: 'core', icon: MessageSquareText },
  { id: 'khata', labelKey: 'khata', group: 'core', icon: BookOpen },
  { id: 'customers', labelKey: 'customers', group: 'commerce', icon: Users },
  { id: 'suppliers', labelKey: 'suppliers', group: 'commerce', icon: Truck },
  { id: 'sales', labelKey: 'sales', group: 'commerce', icon: ShoppingBag },
  { id: 'expenses', labelKey: 'expenses', group: 'commerce', icon: CreditCard },
  { id: 'inventory', labelKey: 'inventory', group: 'commerce', icon: Boxes },
  { id: 'orders', labelKey: 'orders', group: 'commerce', icon: ClipboardList },
  { id: 'billing', labelKey: 'billing', group: 'commerce', icon: Receipt },
  { id: 'reports', labelKey: 'reports', group: 'organization', icon: BarChart3 },
  { id: 'employees', labelKey: 'employees', group: 'organization', icon: UserCheck },
  { id: 'settings', labelKey: 'settings', group: 'organization', icon: Settings },
];

const GROUP_LABELS: Record<'core' | 'commerce' | 'organization', string> = {
  core: 'Overview & AI',
  commerce: 'Ledger & Commerce',
  organization: 'Reports & Organization',
};

function WorkspaceSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading workspace records">
      <div className="h-28 bg-white border border-[#E2E8F0] rounded-2xl p-6 flex flex-col justify-center gap-3">
        <div className="h-4 w-48 bg-slate-200 rounded animate-pulse" />
        <div className="h-9 w-full bg-slate-100 rounded animate-pulse" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <div key={n} className="h-28 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
            <div className="h-3 w-24 bg-slate-200 rounded animate-pulse" />
            <div className="h-7 w-36 bg-slate-200 rounded animate-pulse" />
            <div className="h-3 w-32 bg-slate-100 rounded animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}

function BolKhataWorkspace() {
  const prefersReducedMotion = useReducedMotion();
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [pendingMode, setPendingMode] = useState<AppMode | null>(() => getPendingAppMode());
  const [appMode, setAppMode] = useState<AppMode | null>(null);

  const [activeBusinessId, setActiveBusinessId] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [language, setLanguage] = useState<AppLanguage>('en');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [voiceCallOpen, setVoiceCallOpen] = useState(false);
  const [pendingChatPrompt, setPendingChatPrompt] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueItem[]>([]);

  const [creatingBusiness, setCreatingBusiness] = useState(false);
  const [createBizError, setCreateBizError] = useState<string | null>(null);
  const [publicSplitSlug, setPublicSplitSlug] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const m = window.location.pathname.match(/^\/split\/([a-z0-9]{4,16})\/?$/i);
    return m ? m[1].toLowerCase() : null;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const refMatch = window.location.pathname.match(/^\/r\/([A-Za-z0-9_-]{3,24})\/?$/);
    if (refMatch) {
      setPendingReferralCode(refMatch[1]);
      setPendingAppMode('individual');
      setPendingMode('individual');
      window.history.replaceState({}, '', '/');
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (u) {
        const saved = getUserAppMode(u.uid);
        if (saved) {
          setAppMode(saved);
        } else {
          const pending = getPendingAppMode();
          if (pending) {
            setUserAppMode(u.uid, pending);
            setPendingAppMode(null);
            setPendingMode(null);
            setAppMode(pending);
          } else {
            setAppMode(null);
          }
        }
      } else {
        setAppMode(null);
        setActiveBusinessId(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const handleSelectLandingMode = useCallback((mode: AppMode) => {
    setPendingMode(mode);
    setPendingAppMode(mode);
  }, []);

  const handleSwitchMode = useCallback(
    (mode: AppMode) => {
      if (user) {
        setUserAppMode(user.uid, mode);
      }
      setPendingAppMode(null);
      setPendingMode(null);
      setMobileMenuOpen(false);
      setAppMode(mode);
    },
    [user],
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const meQuery = useQuery<MeResponse>({
    queryKey: ['me', user?.uid],
    enabled: Boolean(user && appMode === 'business'),
    retry: false,
    queryFn: async () => {
      const res = await authFetch('/api/me');
      if (!res.ok) {
        const body: unknown = await res.json().catch(() => null);
        const message =
          typeof body === 'object' &&
          body !== null &&
          'error' in body &&
          typeof body.error === 'string'
            ? body.error
            : `Profile request failed (HTTP ${res.status}).`;
        throw new Error(message);
      }
      return res.json();
    },
  });

  useEffect(() => {
    if (meQuery.data) {
      if (meQuery.data.profile.preferredLanguage === 'ne') {
        setLanguage('ne');
      }
      if (!activeBusinessId && meQuery.data.businesses.length > 0) {
        setActiveBusinessId(meQuery.data.businesses[0].business.id);
      }
    }
  }, [meQuery.data, activeBusinessId]);

  const snapshotQuery = useQuery<BusinessSnapshot>({
    queryKey: ['snapshot', activeBusinessId],
    enabled: Boolean(user && appMode === 'business' && activeBusinessId),
    queryFn: async () => {
      const res = await authFetch(`/api/businesses/${activeBusinessId}/snapshot`);
      if (!res.ok) throw new Error('Failed to load business snapshot.');
      return res.json();
    },
  });

  const refreshOfflineQueue = useCallback(async () => {
    if (!activeBusinessId) return;
    const list = await listOfflineOperations(activeBusinessId);
    setOfflineQueue(list);
  }, [activeBusinessId]);

  useEffect(() => {
    refreshOfflineQueue();
  }, [refreshOfflineQueue]);

  const syncOfflineQueue = useCallback(async () => {
    if (!activeBusinessId || !navigator.onLine) return;
    const items = await listOfflineOperations(activeBusinessId);
    for (const item of items) {
      try {
        await updateOfflineOperation({ ...item, status: 'syncing' });
        const res = await authFetch(`/api/businesses/${activeBusinessId}/transactions`, {
          method: 'POST',
          body: JSON.stringify({
            ...item.payload,
            idempotencyKey: item.operationId,
            source: 'offline_sync',
          }),
        });
        if (res.ok) {
          await removeOfflineOperation(item.operationId);
        } else {
          const errJson = await res.json().catch(() => ({}));
          await updateOfflineOperation({
            ...item,
            status: res.status === 400 ? 'conflict' : 'failed',
            attempts: item.attempts + 1,
            errorMessage: errJson.error || 'Sync error',
          });
        }
      } catch {
        await updateOfflineOperation({
          ...item,
          status: 'failed',
          attempts: item.attempts + 1,
        });
      }
    }
    await refreshOfflineQueue();
    await snapshotQuery.refetch();
  }, [activeBusinessId, refreshOfflineQueue, snapshotQuery]);

  useEffect(() => {
    if (isOnline && offlineQueue.length > 0) {
      syncOfflineQueue();
    }
  }, [isOnline, offlineQueue.length, syncOfflineQueue]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleCreateBusiness = async (payload: {
    businessName: string;
    businessType: string;
    currency: string;
    country: string;
    timezone: string;
    preferredLanguage: 'en' | 'ne';
    openingCashMajor: number;
  }) => {
    setCreatingBusiness(true);
    setCreateBizError(null);
    try {
      const res = await authFetch('/api/businesses', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to create business.');
      setLanguage(payload.preferredLanguage);
      await meQuery.refetch();
      setActiveBusinessId(json.business.id);
    } catch (err) {
      setCreateBizError(err instanceof Error ? err.message : 'Setup failed.');
    } finally {
      setCreatingBusiness(false);
    }
  };

  if (publicSplitSlug) {
    return (
      <PublicSplitView
        slug={publicSplitSlug}
        onJoinApp={() => {
          setPublicSplitSlug(null);
          if (typeof window !== 'undefined') window.history.pushState({}, '', '/');
          setPendingMode('individual');
          setPendingAppMode('individual');
        }}
      />
    );
  }

  if (!authReady || (user && appMode === 'business' && meQuery.isLoading)) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] p-6 max-w-6xl mx-auto">
        <div className="mb-6">
          <BolKhataLogo />
        </div>
        <WorkspaceSkeleton />
      </div>
    );
  }

  if (!user) {
    return (
      <AuthLandingScreen
        onSignIn={handleSignIn}
        signingIn={signingIn}
        authError={authError}
        selectedMode={pendingMode}
        onSelectMode={handleSelectLandingMode}
      />
    );
  }

  if (!appMode) {
    return (
      <WorkspaceModeSelector
        userEmail={user.email ?? ''}
        userName={user.displayName}
        onSelect={handleSwitchMode}
        onSignOut={() => logOut()}
      />
    );
  }

  if (appMode === 'individual') {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#F8FAFC] p-6 max-w-6xl mx-auto">
            <div className="mb-6">
              <BolKhataLogo />
            </div>
            <WorkspaceSkeleton />
          </div>
        }
      >
        <IndividualWorkspace
          uid={user.uid}
          userEmail={user.email ?? ''}
          userName={user.displayName}
          onSwitchToBusiness={() => handleSwitchMode('business')}
          onSignOut={() => logOut()}
        />
      </Suspense>
    );
  }

  if (meQuery.isError) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] p-6">
        <div className="max-w-xl mx-auto space-y-6">
          <BolKhataLogo />
          <div
            role="alert"
            className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4"
          >
            <div className="space-y-1.5">
              <h1 className="font-display text-lg font-bold text-[#14243A]">
                Business workspace database is not connected yet
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                {meQuery.error instanceof Error
                  ? meQuery.error.message
                  : 'The Business profile request failed.'}{' '}
                You can switch to <strong className="text-[#14243A]">Individual Finance</strong> right now for personal income, expenses, and friends udharo — it works immediately offline.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => handleSwitchMode('individual')}
                className="px-4 py-2 bg-[#10B981] hover:bg-[#0EA572] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Switch to Individual Finance
              </button>
              <button
                type="button"
                onClick={() => meQuery.refetch()}
                className="px-4 py-2 bg-[#14243A] hover:bg-[#1E3352] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Retry Business
              </button>
              <button
                type="button"
                onClick={() => logOut()}
                className="px-4 py-2 border border-[#E2E8F0] text-[#14243A] text-xs font-semibold rounded-lg cursor-pointer"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (meQuery.data && meQuery.data.businesses.length === 0) {
    return (
      <AnimatedOnboardingWizard
        userEmail={user.email ?? ''}
        onComplete={handleCreateBusiness}
        submitting={creatingBusiness}
        error={createBizError}
      />
    );
  }

  const snapshot = snapshotQuery.data;

  const visibleNavItems: NavItemDef[] = meQuery.data?.isAdmin
    ? [
        ...NAV_ITEMS,
        {
          id: 'admin_panel' as NavSection,
          labelKey: 'adminPanel',
          group: 'organization',
          icon: Shield,
        },
      ]
    : NAV_ITEMS;

  const renderNavGroups = (
    compactMode: boolean,
    scope: 'desktop' | 'mobile',
    onPick?: () => void,
  ) => {
    const groups: Array<'core' | 'commerce' | 'organization'> = [
      'core',
      'commerce',
      'organization',
    ];
    return groups.map((group) => {
      const items = visibleNavItems.filter((i) => i.group === group);
      return (
        <div key={group} className="space-y-0.5 pt-3 first:pt-0">
          {!compactMode && (
            <div className="px-3 pb-1 text-[11px] font-semibold text-slate-400">
              {GROUP_LABELS[group]}
            </div>
          )}
          {items.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            const label = t(language, item.labelKey);
            return (
              <button
                key={item.id}
                type="button"
                title={compactMode ? label : undefined}
                aria-label={label}
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  setActiveSection(item.id);
                  if (onPick) onPick();
                }}
                className={`relative w-full flex items-center ${
                  compactMode ? 'justify-center px-2' : 'gap-3 px-3'
                } py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-white'
                    : 'text-slate-600 hover:bg-[#F8FAFC] hover:text-[#14243A]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={`nav-pill-${scope}-${compactMode ? 'compact' : 'full'}`}
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 bg-[#14243A] rounded-lg"
                  />
                )}
                <Icon
                  className={`relative z-10 w-4 h-4 shrink-0 ${
                    active ? 'text-[#10B981]' : 'text-slate-400'
                  }`}
                />
                {!compactMode && <span className="relative z-10 truncate">{label}</span>}
              </button>
            );
          })}
        </div>
      );
    });
  };

  const renderSection = () => {
    if (!snapshot) {
      if (snapshotQuery.isError) {
        return (
          <div className="bg-red-50 border border-red-200 rounded-xl p-8 text-center space-y-3">
            <p className="text-sm font-medium text-red-700">Failed to load business records.</p>
            <button
              type="button"
              onClick={() => snapshotQuery.refetch()}
              className="px-4 py-2 bg-[#14243A] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              Retry
            </button>
          </div>
        );
      }
      return <WorkspaceSkeleton />;
    }

    const content = (() => {
      switch (activeSection) {
        case 'dashboard':
          return (
            <DashboardModule
              snapshot={snapshot}
              language={language}
              offlineQueue={offlineQueue}
              onSyncOffline={syncOfflineQueue}
              onRefresh={async () => {
                await snapshotQuery.refetch();
              }}
              onNavigate={setActiveSection}
              onOpenUpgrade={() => setActiveSection('settings')}
              onOpenVoiceCall={() => setVoiceCallOpen(true)}
              onLaunchAiChat={(prompt) => {
                if (prompt) setPendingChatPrompt(prompt);
                setActiveSection('ai_assistant');
              }}
            />
          );
        case 'ai_assistant':
          return (
            <AiTextChatStudio
              snapshot={snapshot}
              initialPrompt={pendingChatPrompt}
              onInitialPromptConsumed={() => setPendingChatPrompt(null)}
              onSuccessRefresh={async () => {
                await snapshotQuery.refetch();
              }}
              onQuotaBlocked={() => setActiveSection('settings')}
              onNavigate={setActiveSection}
              onStartVoiceCall={() => setVoiceCallOpen(true)}
            />
          );
        case 'khata':
        case 'customers':
        case 'suppliers':
        case 'sales':
        case 'expenses':
          return (
            <LedgerAndContactsModule
              section={activeSection}
              snapshot={snapshot}
              isOnline={isOnline}
              onRefresh={async () => {
                await snapshotQuery.refetch();
              }}
              onOfflineQueued={refreshOfflineQueue}
            />
          );
        case 'inventory':
        case 'orders':
        case 'billing':
        case 'reports':
        case 'employees':
          return (
            <OperationsModule
              section={activeSection}
              snapshot={snapshot}
              onRefresh={async () => {
                await snapshotQuery.refetch();
              }}
            />
          );
        case 'settings':
          return (
            <SubscriptionAndSettingsModule
              snapshot={snapshot}
              language={language}
              onLanguageChange={setLanguage}
              onRefresh={async () => {
                await snapshotQuery.refetch();
              }}
            />
          );
        case 'admin_panel':
          return <AdminPanelModule />;
      }
    })();

    return (
      <Suspense fallback={<WorkspaceSkeleton />}>
        <AnimatePresence mode="wait">
          <motion.div
            key={activeSection}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {content}
          </motion.div>
        </AnimatePresence>
      </Suspense>
    );
  };

  const userInitial = (user.displayName || user.email || 'B')[0].toUpperCase();

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#172033] flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:top-2 focus:left-2 px-3 py-2 bg-[#14243A] text-white text-xs rounded-lg"
      >
        Skip to main content
      </a>

      {/* Collapsible Desktop Sidebar (ChatGPT / Google AI Studio rail) */}
      <aside
        className={`no-print hidden lg:flex lg:flex-col bg-white border-r border-[#E2E8F0] shrink-0 transition-[width] duration-200 ${
          sidebarCollapsed ? 'lg:w-[68px]' : 'lg:w-64'
        }`}
      >
        <div
          className={`px-4 py-3.5 border-b border-[#E2E8F0] flex items-center ${
            sidebarCollapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          <BolKhataLogo compact={sidebarCollapsed} />
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label="Collapse sidebar"
              className="p-1.5 text-slate-400 hover:text-[#14243A] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {sidebarCollapsed && (
          <div className="px-2 pt-3 flex justify-center">
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              aria-label="Expand sidebar"
              className="p-2 text-slate-500 hover:text-[#14243A] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        )}

        <nav aria-label="Main navigation" className="flex-1 px-2.5 py-4 space-y-2 overflow-y-auto">
          {renderNavGroups(sidebarCollapsed, 'desktop')}
        </nav>

        <div className="p-3 border-t border-[#E2E8F0] space-y-3">
          {!sidebarCollapsed &&
            (meQuery.data && meQuery.data.businesses.length > 1 ? (
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Active Workspace</label>
                <select
                  value={activeBusinessId ?? ''}
                  onChange={(e) => setActiveBusinessId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-semibold text-[#14243A] border border-[#E2E8F0] rounded-lg bg-white"
                >
                  {meQuery.data.businesses.map((b) => (
                    <option key={b.business.id} value={b.business.id}>
                      {b.business.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              snapshot && (
                <div className="px-1 text-xs">
                  <div className="font-semibold text-[#14243A] truncate">
                    {snapshot.business.name}
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    {snapshot.business.subscriptionTier === 'pro_khata'
                      ? 'Pro Khata (NPR 199/mo)'
                      : snapshot.business.subscriptionTier === 'business'
                        ? 'Business Scale (NPR 499/mo)'
                        : 'Free Plan · Team 9803800080'}
                  </div>
                </div>
              )
            ))}
          <PWAInstallButton variant="sidebar" compact={sidebarCollapsed} />
          <button
            type="button"
            onClick={() => handleSwitchMode('individual')}
            title={sidebarCollapsed ? 'Switch to Individual' : undefined}
            aria-label="Switch to Individual Finance"
            className={`w-full flex items-center ${
              sidebarCollapsed ? 'justify-center px-2' : 'gap-2 px-3'
            } py-2 text-xs font-semibold text-[#10B981] hover:bg-[#10B981]/10 rounded-lg transition-colors cursor-pointer`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            {!sidebarCollapsed && <span>Switch to Individual</span>}
          </button>
          <button
            type="button"
            onClick={() => logOut()}
            title={sidebarCollapsed ? t(language, 'signOut') : undefined}
            aria-label={t(language, 'signOut')}
            className={`w-full flex items-center ${
              sidebarCollapsed ? 'justify-center px-2' : 'gap-2 px-3'
            } py-2 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer`}
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {!sidebarCollapsed && <span>{t(language, 'signOut')}</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-64 bg-white h-full flex flex-col border-r border-[#E2E8F0] z-10">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <BolKhataLogo />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-1 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav aria-label="Mobile navigation" className="flex-1 px-3 py-4 overflow-y-auto">
              {renderNavGroups(false, 'mobile', () => setMobileMenuOpen(false))}
            </nav>
            <div className="p-3 border-t border-[#E2E8F0] space-y-1.5">
              <PWAInstallButton variant="sidebar" />
              <button
                type="button"
                onClick={() => handleSwitchMode('individual')}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-[#10B981] hover:bg-[#10B981]/10 rounded-lg cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span>Switch to Individual</span>
              </button>
              <button
                type="button"
                onClick={() => logOut()}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span>{t(language, 'signOut')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print bg-white border-b border-[#E2E8F0] px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border border-[#E2E8F0] text-[#14243A]"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-display font-bold text-[#14243A] truncate">
                {snapshot?.business.name ?? 'BolaKhata'}
              </span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="text-slate-600 font-medium whitespace-nowrap">
                {t(
                  language,
                  visibleNavItems.find((n) => n.id === activeSection)?.labelKey ?? 'dashboard',
                )}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'ne' : 'en')}
              aria-label="Switch interface language"
              className="px-3 py-1.5 text-xs font-semibold border border-[#E2E8F0] rounded-lg text-[#14243A] hover:bg-[#F8FAFC] whitespace-nowrap cursor-pointer"
            >
              {language === 'en' ? 'नेपाली' : 'English'}
            </button>
            <button
              type="button"
              onClick={() => setVoiceCallOpen(true)}
              aria-label="Start live AI Voice Call"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#10B981] hover:bg-[#0EA572] text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>{t(language, 'speakNow')}</span>
            </button>
            <div
              title={user.email ?? 'Signed in user'}
              aria-label={`Signed in as ${user.email ?? 'user'}`}
              className="hidden sm:flex w-8 h-8 rounded-lg bg-[#14243A] text-white text-xs font-bold items-center justify-center shrink-0"
            >
              {userInitial}
            </div>
          </div>
        </header>

        <main id="main-content" className="flex-1 p-6 max-w-6xl w-full mx-auto">
          {renderSection()}
        </main>

        <footer className="no-print border-t border-[#E2E8F0] bg-white px-6 py-3 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <FileText className="w-3.5 h-3.5" />
            <span>BolaKhata · Double-Entry Accounting Engine</span>
          </div>
          <div>
            Subscription Team:{' '}
            <strong className="text-[#14243A] font-mono-tabular">9803800080</strong> · Founder:
            Riyaz Chalise
          </div>
        </footer>
      </div>

      {snapshot && (
        <VoiceCallCopilot
          open={voiceCallOpen}
          onOpenChange={setVoiceCallOpen}
          activeSection={activeSection}
          activeSectionLabel={t(
            language,
            visibleNavItems.find((n) => n.id === activeSection)?.labelKey ?? 'dashboard',
          )}
          snapshot={snapshot}
          onRefresh={async () => {
            await snapshotQuery.refetch();
          }}
          onNavigate={setActiveSection}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BolKhataWorkspace />
      <OfflineIndicator />
    </QueryClientProvider>
  );
}
