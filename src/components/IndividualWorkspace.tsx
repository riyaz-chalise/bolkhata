import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Building2,
  CalendarClock,
  Check,
  Download,
  FileText,
  Gift,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Mic,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PhoneCall,
  PieChart as PieChartIcon,
  Plus,
  QrCode,
  Receipt,
  Settings,
  Split,
  Sun,
  Target,
  Trash2,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SafeToSpendBatteryCard, SquadRewardsPanel } from './BachatQuestPanel';
import { BolKhataLogo } from './BolKhataLogo';
import { IndividualAiChatStudio, IndividualVoiceCallCopilot } from './IndividualAiStudio';
import { BillSplitPanel, FriendsUdharoPanel } from './IndividualUdharoPanel';
import { PWAInstallButton } from './PWAInstallButton';
import { RoastCardBuilder } from './RoastCardBuilder';
import { formatMoney, t } from '../lib/i18n';
import {
  bumpStreakAndXp,
  computeFriendSummaries,
  computeSafeToSpendBattery,
  computeWalletBalances,
  createEmptyIndividualData,
  createId,
  EXPENSE_CATEGORIES,
  exportCsvFile,
  exportJsonFile,
  getTodayIso,
  GOAL_PRESETS,
  INCOME_CATEGORIES,
  loadIndividualData,
  parseMultiBreathPersonalCommand,
  PAYMENT_METHOD_LABELS,
  saveIndividualData,
  toMinor,
} from '../lib/individual-store';
import type {
  BillSplitParticipant,
  BolaPersona,
  CategoryBudget,
  FriendContact,
  IndividualNavSection,
  IndividualWorkspaceData,
  ParsedPersonalCommand,
  PaymentMethod,
  PersonalTransaction,
  PersonalTxType,
  RecurringBill,
  SavingsGoal,
  UdharoEntry,
} from '../types/individual';

interface IndividualWorkspaceProps {
  uid: string;
  userEmail: string;
  userName?: string | null;
  onSwitchToBusiness: () => void;
  onSignOut: () => void;
}

const CHART_COLORS = ['#10B981', '#14243A', '#3B82F6', '#F59E0B', '#64748B', '#0EA5E9'];

interface IndNavItem {
  id: IndividualNavSection;
  labelKey: string;
  fallback: string;
  group: 'overview' | 'udharo' | 'money' | 'plan';
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: IndNavItem[] = [
  { id: 'overview', labelKey: 'personalOverview', fallback: 'Overview', group: 'overview', icon: LayoutDashboard },
  { id: 'ai_assistant', labelKey: 'aiAssistant', fallback: 'Bola AI Buddy', group: 'overview', icon: MessageSquareText },
  { id: 'udharo', labelKey: 'friendsUdharo', fallback: 'Friends Udharo', group: 'udharo', icon: Users },
  { id: 'splits', labelKey: 'billSplit', fallback: 'Bill Split', group: 'udharo', icon: Split },
  { id: 'roast_cards', labelKey: 'roastCards', fallback: 'Roast & QR Cards', group: 'udharo', icon: QrCode },
  { id: 'transactions', labelKey: 'incomeExpense', fallback: 'Income & Expense', group: 'money', icon: Receipt },
  { id: 'wallets', labelKey: 'wallets', fallback: 'Wallets', group: 'money', icon: Wallet },
  { id: 'budgets', labelKey: 'budgets', fallback: 'Budgets', group: 'money', icon: PieChartIcon },
  { id: 'goals', labelKey: 'savingsGoals', fallback: 'Bachat Goals', group: 'plan', icon: Target },
  { id: 'bills', labelKey: 'billsEmi', fallback: 'Bills & EMI', group: 'plan', icon: CalendarClock },
  { id: 'rewards', labelKey: 'squadRewards', fallback: 'Squad Rewards', group: 'plan', icon: Gift },
  { id: 'reports', labelKey: 'reports', fallback: 'Reports', group: 'plan', icon: BarChart3 },
  { id: 'settings', labelKey: 'settings', fallback: 'Settings', group: 'plan', icon: Settings },
];

const GROUP_LABELS: Record<'overview' | 'udharo' | 'money' | 'plan', string> = {
  overview: 'Squad Hub',
  udharo: 'Split & Roast',
  money: 'Daily Money',
  plan: 'Bachat & Rewards',
};

function advanceDueDate(isoDate: string, frequency: 'monthly' | 'yearly' | 'one_time'): string {
  if (frequency === 'one_time') return isoDate;
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return getTodayIso();
  if (frequency === 'monthly') d.setMonth(d.getMonth() + 1);
  if (frequency === 'yearly') d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

export const IndividualWorkspace: React.FC<IndividualWorkspaceProps> = ({
  uid,
  userEmail,
  userName,
  onSwitchToBusiness,
  onSignOut,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [data, setData] = useState<IndividualWorkspaceData>(() =>
    loadIndividualData(uid, userName || userEmail.split('@')[0] || 'Personal Wallet'),
  );
  const [activeSection, setActiveSection] = useState<IndividualNavSection>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [voiceCallOpen, setVoiceCallOpen] = useState(false);
  const [roastFriendId, setRoastFriendId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const isDark = (data.settings.theme ?? 'dark') === 'dark';
  const persona: BolaPersona = data.settings.persona === 'smart_munim' ? 'smart_munim' : 'chill_dai';

  const toggleTheme = () => {
    setData((prev) => ({
      ...prev,
      settings: { ...prev.settings, theme: (prev.settings.theme ?? 'dark') === 'dark' ? 'light' : 'dark' },
    }));
  };

  const handleChangePersona = (nextPersona: BolaPersona) => {
    setData((prev) => ({
      ...prev,
      settings: { ...prev.settings, persona: nextPersona },
    }));
    showToast(nextPersona === 'chill_dai' ? 'Switched to Chill Dai / Didi!' : 'Switched to Smart Munim.');
  };

  // Quick command bar state (voice/text -> preview -> confirm)
  const [commandText, setCommandText] = useState('');
  const [commandPreviews, setCommandPreviews] = useState<ParsedPersonalCommand[]>([]);
  const [commandError, setCommandError] = useState<string | null>(null);

  // Transactions form & filters
  const [txType, setTxType] = useState<PersonalTxType>('expense');
  const [txCategory, setTxCategory] = useState('Food & Dining');
  const [txAmount, setTxAmount] = useState('');
  const [txMethod, setTxMethod] = useState<PaymentMethod>('cash');
  const [txDate, setTxDate] = useState(getTodayIso());
  const [txNote, setTxNote] = useState('');
  const [txRecurring, setTxRecurring] = useState(false);
  const [txSearch, setTxSearch] = useState('');
  const [txFilterType, setTxFilterType] = useState<'all' | 'income' | 'expense'>('all');

  // Budgets form
  const [budgetCat, setBudgetCat] = useState('Food & Dining');
  const [budgetLimit, setBudgetLimit] = useState('');

  // Goals form
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalDate, setGoalDate] = useState('');
  const [goalAddAmounts, setGoalAddAmounts] = useState<Record<string, string>>({});

  // Bills form
  const [billTitle, setBillTitle] = useState('');
  const [billCategory, setBillCategory] = useState('Utilities & Internet');
  const [billAmount, setBillAmount] = useState('');
  const [billMethod, setBillMethod] = useState<PaymentMethod>('esewa');
  const [billFreq, setBillFreq] = useState<'monthly' | 'yearly' | 'one_time'>('monthly');
  const [billDue, setBillDue] = useState(getTodayIso());

  // Settings confirm clear
  const [confirmClear, setConfirmClear] = useState(false);
  const fileImportRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    saveIndividualData(uid, data);
  }, [uid, data]);

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  const lang = data.settings.language;
  const currency = data.settings.currency;
  const today = getTodayIso();
  const currentMonth = today.slice(0, 7);

  const friendSummaries = useMemo(() => computeFriendSummaries(data), [data]);
  const walletBalances = useMemo(() => computeWalletBalances(data), [data]);

  const totalWalletMinor = Object.values(walletBalances).reduce((a, b) => a + b, 0);
  const totalLeniMinor = friendSummaries
    .filter((s) => s.balanceMinor > 0)
    .reduce((a, s) => a + s.balanceMinor, 0);
  const totalDeniMinor = friendSummaries
    .filter((s) => s.balanceMinor < 0)
    .reduce((a, s) => a + Math.abs(s.balanceMinor), 0);

  const monthIncomeMinor = data.transactions
    .filter((tx) => tx.type === 'income' && tx.date.startsWith(currentMonth))
    .reduce((a, tx) => a + tx.amountMinor, 0);
  const monthExpenseMinor = data.transactions
    .filter((tx) => tx.type === 'expense' && tx.date.startsWith(currentMonth))
    .reduce((a, tx) => a + tx.amountMinor, 0);

  const monthlySeries = useMemo(() => {
    const map = new Map<string, { month: string; income: number; expense: number }>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const key = d.toISOString().slice(0, 7);
      const label = d.toLocaleString('en-US', { month: 'short' });
      map.set(key, { month: label, income: 0, expense: 0 });
    }
    for (const tx of data.transactions) {
      const key = tx.date.slice(0, 7);
      const bucket = map.get(key);
      if (!bucket) continue;
      if (tx.type === 'income') bucket.income += tx.amountMinor / 100;
      else bucket.expense += tx.amountMinor / 100;
    }
    return Array.from(map.values());
  }, [data.transactions]);

  const categorySpendMap = useMemo(() => {
    const m: Record<string, number> = {};
    for (const tx of data.transactions) {
      if (tx.type === 'expense' && tx.date.startsWith(currentMonth)) {
        m[tx.category] = (m[tx.category] ?? 0) + tx.amountMinor;
      }
    }
    return m;
  }, [data.transactions, currentMonth]);

  const topCategoriesData = useMemo(
    () =>
      Object.entries(categorySpendMap)
        .map(([name, minor]) => ({ name, amount: minor / 100 }))
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 6),
    [categorySpendMap],
  );

  // Quick Command preview & confirm (supports multi-breath & voice splits!)
  const handleParseCommand = (e: React.FormEvent) => {
    e.preventDefault();
    setCommandError(null);
    const parsedList = parseMultiBreathPersonalCommand(commandText, data.friends);
    if (parsedList.length === 0) {
      setCommandError(
        'Include an amount, e.g. "Mero chiya 100, Roshan lai 500 diye" or "Futsal ko 1500 maile tire, Roshan, Sita ra ma thiyau".',
      );
      return;
    }
    setCommandPreviews(parsedList);
  };

  const applyParsedCommand = (cmd: ParsedPersonalCommand, isVoiceLog = false) => {
    if (cmd.kind === 'split' && cmd.participantNames && cmd.participantNames.length > 0) {
      const names = cmd.participantNames;
      const title = cmd.splitTitle || 'Group Split';
      setData((prev) => {
        const nextFriends = [...prev.friends];
        const resolvedParticipants: BillSplitParticipant[] = [{ id: 'me', name: 'You', shareMinor: 0, paid: true }];
        for (const rawName of names) {
          let f = nextFriends.find((x) => x.name.toLowerCase() === rawName.toLowerCase());
          if (!f) {
            f = {
              id: createId('fr'),
              name: rawName,
              phone: '',
              relation: 'friend',
              emojiAvatar: '😎',
              note: 'Added via Voice Split',
              lastReminderAt: null,
              createdAt: new Date().toISOString(),
            };
            nextFriends.unshift(f);
          }
          resolvedParticipants.push({ id: f.id, name: f.name, shareMinor: 0, paid: false });
        }
        const count = resolvedParticipants.length;
        const base = Math.floor(cmd.amountMinor / count);
        const rem = cmd.amountMinor - base * count;
        resolvedParticipants.forEach((p, idx) => {
          p.shareMinor = base + (idx === 0 ? rem : 0);
        });
        const splitId = createId('spl');
        const newEntries: UdharoEntry[] = resolvedParticipants
          .filter((p) => p.id !== 'me')
          .map((p) => ({
            id: createId('udh'),
            friendId: p.id,
            type: 'lent',
            amountMinor: p.shareMinor,
            method: cmd.method,
            date: cmd.date,
            dueDate: '',
            note: `Split: ${title}`,
            splitId,
            createdAt: new Date().toISOString(),
          }));
        const bumped = bumpStreakAndXp(prev, 20, isVoiceLog);
        return {
          ...bumped,
          friends: nextFriends,
          splits: [
            {
              id: splitId,
              title,
              totalMinor: cmd.amountMinor,
              paidById: 'me',
              splitType: 'equal',
              participants: resolvedParticipants,
              date: cmd.date,
              note: cmd.note,
              createdAt: new Date().toISOString(),
            },
            ...prev.splits,
          ],
          udharoEntries: [...newEntries, ...prev.udharoEntries],
        };
      });
      showToast(`Split "${title}" saved & Friends Udharo synced (+20 XP)!`);
      return;
    }

    if (cmd.kind === 'udharo' && cmd.friendName && cmd.udharoType) {
      let friendNameSaved = cmd.friendName;
      setData((prev) => {
        let friend = prev.friends.find(
          (f) => f.name.toLowerCase() === cmd.friendName!.toLowerCase(),
        );
        let nextFriends = prev.friends;
        if (!friend) {
          friend = {
            id: createId('fr'),
            name: cmd.friendName!,
            phone: '',
            relation: 'friend',
            emojiAvatar: '😎',
            note: 'Added via AI / Quick Command',
            lastReminderAt: null,
            createdAt: new Date().toISOString(),
          };
          nextFriends = [friend, ...prev.friends];
        }
        friendNameSaved = friend.name;
        const entry: UdharoEntry = {
          id: createId('udh'),
          friendId: friend.id,
          type: cmd.udharoType!,
          amountMinor: cmd.amountMinor,
          method: cmd.method,
          date: cmd.date,
          dueDate: '',
          note: cmd.note,
          splitId: null,
          createdAt: new Date().toISOString(),
        };
        const bumped = bumpStreakAndXp(prev, 15, isVoiceLog);
        return {
          ...bumped,
          friends: nextFriends,
          udharoEntries: [entry, ...prev.udharoEntries],
        };
      });
      showToast(`Saved udharo entry for ${friendNameSaved} (+15 XP).`);
    } else if (cmd.kind === 'tx' && cmd.txType) {
      const tx: PersonalTransaction = {
        id: createId('ptx'),
        type: cmd.txType,
        category: cmd.category || 'Other',
        amountMinor: cmd.amountMinor,
        method: cmd.method,
        date: cmd.date,
        note: cmd.note,
        isRecurring: false,
        createdAt: new Date().toISOString(),
      };
      setData((prev) => ({
        ...bumpStreakAndXp(prev, 15, isVoiceLog),
        transactions: [tx, ...prev.transactions],
      }));
      showToast(`Saved ${tx.type} (${tx.category}) · +15 XP.`);
    }
  };

  const handleConfirmCommand = () => {
    if (commandPreviews.length === 0) return;
    for (const cmd of commandPreviews) {
      applyParsedCommand(cmd, true);
    }
    setCommandPreviews([]);
    setCommandText('');
  };

  // Add personal transaction
  const handleAddTx = (e: React.FormEvent) => {
    e.preventDefault();
    const minor = toMinor(parseFloat(txAmount));
    if (minor <= 0) return;
    const tx: PersonalTransaction = {
      id: createId('ptx'),
      type: txType,
      category: txCategory,
      amountMinor: minor,
      method: txMethod,
      date: txDate || getTodayIso(),
      note: txNote.trim(),
      isRecurring: txRecurring,
      createdAt: new Date().toISOString(),
    };
    setData({ ...data, transactions: [tx, ...data.transactions] });
    setTxAmount('');
    setTxNote('');
    setTxRecurring(false);
    showToast(`Recorded ${txType} of ${formatMoney(minor, currency)}.`);
  };

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const limitMinor = toMinor(parseFloat(budgetLimit));
    if (limitMinor <= 0) return;
    const existing = data.budgets.find((b) => b.category === budgetCat);
    const nextBudgets: CategoryBudget[] = existing
      ? data.budgets.map((b) => (b.category === budgetCat ? { ...b, monthlyLimitMinor: limitMinor } : b))
      : [...data.budgets, { id: createId('bdg'), category: budgetCat, monthlyLimitMinor: limitMinor }];
    setData({ ...data, budgets: nextBudgets });
    setBudgetLimit('');
    showToast(`Budget updated for ${budgetCat}.`);
  };

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const targetMinor = toMinor(parseFloat(goalTarget));
    if (!goalName.trim() || targetMinor <= 0) return;
    const goal: SavingsGoal = {
      id: createId('gol'),
      name: goalName.trim(),
      targetMinor,
      savedMinor: 0,
      targetDate: goalDate,
      note: '',
      createdAt: new Date().toISOString(),
    };
    setData({ ...data, goals: [goal, ...data.goals] });
    setGoalName('');
    setGoalTarget('');
    setGoalDate('');
    showToast(`Created savings goal "${goal.name}".`);
  };

  const handleAddGoalContribution = (goalId: string) => {
    const minor = toMinor(parseFloat(goalAddAmounts[goalId] || '0'));
    if (minor <= 0) return;
    setData({
      ...data,
      goals: data.goals.map((g) => (g.id === goalId ? { ...g, savedMinor: g.savedMinor + minor } : g)),
    });
    setGoalAddAmounts((prev) => ({ ...prev, [goalId]: '' }));
    showToast(`Added ${formatMoney(minor, currency)} to goal.`);
  };

  const handleAddBill = (e: React.FormEvent) => {
    e.preventDefault();
    const minor = toMinor(parseFloat(billAmount));
    if (!billTitle.trim() || minor <= 0) return;
    const bill: RecurringBill = {
      id: createId('bil'),
      title: billTitle.trim(),
      category: billCategory,
      amountMinor: minor,
      method: billMethod,
      frequency: billFreq,
      dueDate: billDue || getTodayIso(),
      lastPaidDate: null,
      note: '',
    };
    setData({ ...data, bills: [...data.bills, bill] });
    setBillTitle('');
    setBillAmount('');
    showToast(`Added reminder for ${bill.title}.`);
  };

  const handleMarkBillPaid = (bill: RecurringBill) => {
    const tx: PersonalTransaction = {
      id: createId('ptx'),
      type: 'expense',
      category: bill.category,
      amountMinor: bill.amountMinor,
      method: bill.method,
      date: getTodayIso(),
      note: `Bill paid: ${bill.title}`,
      isRecurring: bill.frequency !== 'one_time',
      createdAt: new Date().toISOString(),
    };
    const nextBills =
      bill.frequency === 'one_time'
        ? data.bills.map((b) => (b.id === bill.id ? { ...b, lastPaidDate: getTodayIso() } : b))
        : data.bills.map((b) =>
            b.id === bill.id
              ? {
                  ...b,
                  lastPaidDate: getTodayIso(),
                  dueDate: advanceDueDate(b.dueDate, b.frequency),
                }
              : b,
          );
    setData({ ...data, transactions: [tx, ...data.transactions], bills: nextBills });
    showToast(`Marked ${bill.title} paid & logged expense.`);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<IndividualWorkspaceData>;
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.transactions)) {
        throw new Error('Invalid backup format.');
      }
      const empty = createEmptyIndividualData(userName || userEmail);
      setData({
        version: 1,
        settings: parsed.settings ?? empty.settings,
        wallets: Array.isArray(parsed.wallets) && parsed.wallets.length > 0 ? parsed.wallets : empty.wallets,
        friends: Array.isArray(parsed.friends) ? parsed.friends : [],
        udharoEntries: Array.isArray(parsed.udharoEntries) ? parsed.udharoEntries : [],
        splits: Array.isArray(parsed.splits) ? parsed.splits : [],
        transactions: parsed.transactions,
        budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
        goals: Array.isArray(parsed.goals) ? parsed.goals : [],
        bills: Array.isArray(parsed.bills) ? parsed.bills : [],
      });
      showToast('Backup imported successfully.');
    } catch {
      showToast('Could not import backup file.');
    }
    e.target.value = '';
  };

  const renderNavGroups = (compact: boolean, onPick?: () => void) =>
    (['overview', 'udharo', 'money', 'plan'] as const).map((group) => {
      const items = NAV_ITEMS.filter((i) => i.group === group);
      return (
        <div key={group} className="space-y-0.5 pt-3 first:pt-0">
          {!compact && (
            <div className="px-3 pb-1 text-[11px] font-semibold text-slate-400">
              {GROUP_LABELS[group]}
            </div>
          )}
          {items.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            const label = t(lang, item.labelKey) || item.fallback;
            return (
              <button
                key={item.id}
                type="button"
                title={compact ? label : undefined}
                onClick={() => {
                  setActiveSection(item.id);
                  if (onPick) onPick();
                }}
                className={`relative w-full flex items-center ${
                  compact ? 'justify-center px-2' : 'gap-3 px-3'
                } py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-white bg-[#14243A] dark:bg-[#10B981] dark:text-[#0B0914] dark:font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-[#F8FAFC] dark:hover:bg-white/5 hover:text-[#14243A] dark:hover:text-white'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-[#10B981] dark:text-[#0B0914]' : 'text-slate-400 dark:text-slate-400'
                  }`}
                />
                {!compact && <span className="truncate">{label}</span>}
              </button>
            );
          })}
        </div>
      );
    });

  const batteryMetrics = useMemo(() => computeSafeToSpendBattery(data), [data]);

  const aiContext = {
    currency,
    persona,
    streakCount: data.settings.streakCount || 0,
    dailySafeMinor: batteryMetrics.dailySafeMinor,
    friends: friendSummaries.map((s) => ({ name: s.friend.name, netMinor: s.balanceMinor })),
    monthlyIncomeMinor: monthIncomeMinor,
    monthlyExpenseMinor: monthExpenseMinor,
    totalLeniMinor,
    totalDeniMinor,
  };

  const renderContent = () => {
    switch (activeSection) {
      case 'ai_assistant':
        return (
          <IndividualAiChatStudio
            currency={currency}
            persona={persona}
            onChangePersona={handleChangePersona}
            friends={data.friends}
            context={aiContext}
            onApplyCommand={applyParsedCommand}
            onNavigate={setActiveSection}
            onStartVoiceCall={() => setVoiceCallOpen(true)}
          />
        );
      case 'overview': {
        const upcomingBills = data.bills
          .filter((b) => !(b.frequency === 'one_time' && b.lastPaidDate))
          .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
          .slice(0, 4);

        return (
          <div className="space-y-6">
            {/* Safe-to-Spend Daily Battery & Streak/XP Hero */}
            <SafeToSpendBatteryCard
              data={data}
              onUpdateMonthlyBudget={(minor) => {
                setData((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, monthlySafeBudgetMinor: minor },
                }));
                showToast('Monthly safe-to-spend target updated.');
              }}
            />

            {/* Quick Command Bar */}
            <div className="bg-[#14243A] dark:bg-[#131020] border border-transparent dark:border-white/10 text-white rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[#10B981]">
                    Squad &amp; Personal · Quick Voice Entry
                  </div>
                  <h1 className="font-display text-xl sm:text-2xl font-bold mt-0.5">
                    Welcome, {data.settings.displayName}
                  </h1>
                </div>
                <span className="text-[11px] text-slate-300">
                  Saved privately on this device (offline-ready)
                </span>
              </div>

              <form onSubmit={handleParseCommand} className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Mic className="w-4 h-4 text-[#10B981] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={commandText}
                    onChange={(e) => {
                      setCommandText(e.target.value);
                      setCommandError(null);
                    }}
                    placeholder='Try: "Ram lai 500 diyo", "Sita bata 300 aayo", "Khana 250 esewa", "Salary 45000"'
                    className="w-full pl-10 pr-4 py-2.5 bg-white/10 border border-white/15 rounded-xl text-xs sm:text-sm text-white placeholder:text-slate-400"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#10B981] hover:bg-[#0EA572] text-white text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                >
                  Preview Entry
                </button>
              </form>

              {commandError && <p className="text-xs text-amber-300">{commandError}</p>}

              {commandPreviews.length > 0 && (
                <div className="bg-white dark:bg-[#0B0914] text-[#14243A] dark:text-slate-100 border border-transparent dark:border-[#10B981]/30 rounded-xl p-4 space-y-3">
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-[#10B981]">
                      Confirm before saving ({commandPreviews.length}{' '}
                      {commandPreviews.length === 1 ? 'item' : 'items'})
                    </div>
                    {commandPreviews.map((p, idx) => (
                      <div key={`qp_${idx}`} className="text-xs sm:text-sm font-semibold">
                        {p.summary}
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setCommandPreviews([])}
                      className="px-3 py-1.5 text-xs border border-[#E2E8F0] dark:border-white/15 rounded-lg text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmCommand}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold bg-[#10B981] text-white dark:text-[#0B0914] rounded-lg cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {commandPreviews.length > 1
                        ? `Approve All (${commandPreviews.length})`
                        : 'Confirm & Save'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white dark:bg-[#131020] border border-[#E2E8F0] dark:border-white/10 rounded-xl p-5 space-y-1">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Wallet Balance</div>
                <div className="font-mono-tabular text-xl font-bold text-[#14243A] dark:text-white">
                  {formatMoney(totalWalletMinor, currency)}
                </div>
                <div className="text-[11px] text-slate-400">Cash, Bank, eSewa, Khalti &amp; Card</div>
              </div>
              <button
                type="button"
                onClick={() => setActiveSection('udharo')}
                className="text-left bg-white dark:bg-[#131020] border border-[#E2E8F0] dark:border-white/10 hover:border-[#10B981] rounded-xl p-5 space-y-1 cursor-pointer transition-colors"
              >
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Friends Owe You (Leni)</div>
                <div className="font-mono-tabular text-xl font-bold text-[#10B981]">
                  {formatMoney(totalLeniMinor, currency)}
                </div>
                <div className="text-[11px] text-slate-400">
                  {friendSummaries.filter((s) => s.balanceMinor > 0).length} friend(s) pending
                </div>
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('udharo')}
                className="text-left bg-white dark:bg-[#131020] border border-[#E2E8F0] dark:border-white/10 hover:border-rose-400 rounded-xl p-5 space-y-1 cursor-pointer transition-colors"
              >
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">You Owe Friends (Deni)</div>
                <div className="font-mono-tabular text-xl font-bold text-rose-500">
                  {formatMoney(totalDeniMinor, currency)}
                </div>
                <div className="text-[11px] text-slate-400">
                  {friendSummaries.filter((s) => s.balanceMinor < 0).length} friend(s) to repay
                </div>
              </button>
              <div className="bg-white dark:bg-[#131020] border border-[#E2E8F0] dark:border-white/10 rounded-xl p-5 space-y-1">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">This Month Net Cashflow</div>
                <div
                  className={`font-mono-tabular text-xl font-bold ${
                    monthIncomeMinor - monthExpenseMinor >= 0 ? 'text-[#14243A] dark:text-white' : 'text-rose-500'
                  }`}
                >
                  {formatMoney(monthIncomeMinor - monthExpenseMinor, currency)}
                </div>
                <div className="text-[11px] text-slate-400 font-mono-tabular">
                  In {formatMoney(monthIncomeMinor, currency)} · Out {formatMoney(monthExpenseMinor, currency)}
                </div>
              </div>
            </div>

            {/* Quick Action Tiles */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Record Friend Udharo', icon: Users, go: 'udharo' as const },
                { label: 'Split Group Bill', icon: Split, go: 'splits' as const },
                { label: 'Log Expense / Income', icon: Plus, go: 'transactions' as const },
                { label: 'Set Monthly Budget', icon: PieChartIcon, go: 'budgets' as const },
              ].map((qa) => {
                const Icon = qa.icon;
                return (
                  <button
                    key={qa.label}
                    type="button"
                    onClick={() => setActiveSection(qa.go)}
                    className="bg-white border border-[#E2E8F0] hover:border-[#14243A] rounded-xl p-4 flex items-center gap-3 text-left transition-colors cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-lg bg-[#F8FAFC] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4 text-[#10B981]" />
                    </div>
                    <span className="text-xs font-semibold text-[#14243A]">{qa.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Charts & Pending Summary */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
                <h2 className="font-display text-sm font-bold text-[#14243A]">
                  6-Month Income vs Expenses
                </h2>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                      <Tooltip />
                      <Bar dataKey="income" name="Income" fill="#10B981" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="expense" name="Expense" fill="#14243A" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold text-[#14243A]">
                    Upcoming Bills &amp; EMIs
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveSection('bills')}
                    className="text-xs font-semibold text-[#10B981] hover:underline cursor-pointer"
                  >
                    Manage
                  </button>
                </div>
                {upcomingBills.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">
                    No upcoming bills added yet. Add rent, WiFi, or subscriptions under Bills &amp; EMI.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E2E8F0]">
                    {upcomingBills.map((b) => (
                      <div key={b.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-[#14243A]">{b.title}</div>
                          <div
                            className={`text-[11px] font-mono-tabular ${
                              b.dueDate < today ? 'text-red-600 font-semibold' : 'text-slate-500'
                            }`}
                          >
                            Due {b.dueDate}
                          </div>
                        </div>
                        <span className="font-mono-tabular text-xs font-bold text-[#14243A]">
                          {formatMoney(b.amountMinor, currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-3 border-t border-[#E2E8F0] space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-xs font-bold text-[#14243A]">
                      Top Friends Udharo
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveSection('udharo')}
                      className="text-xs font-semibold text-[#10B981] hover:underline cursor-pointer"
                    >
                      View all
                    </button>
                  </div>
                  {friendSummaries.filter((s) => s.balanceMinor !== 0).slice(0, 3).map((s) => (
                    <div key={s.friend.id} className="flex items-center justify-between text-xs">
                      <span className="text-slate-700 truncate">{s.friend.name}</span>
                      <span
                        className={`font-mono-tabular font-semibold ${
                          s.balanceMinor > 0 ? 'text-[#10B981]' : 'text-red-600'
                        }`}
                      >
                        {s.balanceMinor > 0 ? '+' : '-'}
                        {formatMoney(Math.abs(s.balanceMinor), currency)}
                      </span>
                    </div>
                  ))}
                  {friendSummaries.filter((s) => s.balanceMinor !== 0).length === 0 && (
                    <p className="text-[11px] text-slate-400">All friends udharo settled.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      }

      case 'udharo':
        return (
          <FriendsUdharoPanel
            data={data}
            onChange={setData}
            onToast={showToast}
            onOpenRoastCard={(friendId) => {
              setRoastFriendId(friendId);
              setActiveSection('roast_cards');
            }}
          />
        );

      case 'splits':
        return <BillSplitPanel data={data} onChange={setData} onToast={showToast} />;

      case 'roast_cards':
        return (
          <RoastCardBuilder
            data={data}
            onChange={setData}
            onToast={showToast}
            preselectedFriendId={roastFriendId}
          />
        );

      case 'rewards':
        return <SquadRewardsPanel data={data} onToast={showToast} />;

      case 'transactions': {
        const filteredTx = data.transactions.filter((tx) => {
          if (txFilterType !== 'all' && tx.type !== txFilterType) return false;
          const q = txSearch.trim().toLowerCase();
          if (q && !tx.category.toLowerCase().includes(q) && !tx.note.toLowerCase().includes(q)) {
            return false;
          }
          return true;
        });

        return (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#14243A]">
                Income &amp; Expenses
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                Log every daily spend and earning across Cash, Bank, eSewa, Khalti, and Fonepay.
              </p>
            </div>

            <form
              onSubmit={handleAddTx}
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4"
            >
              <div className="flex gap-2">
                {(['expense', 'income'] as PersonalTxType[]).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => {
                      setTxType(kind);
                      setTxCategory(kind === 'expense' ? EXPENSE_CATEGORIES[0] : INCOME_CATEGORIES[0]);
                    }}
                    className={`px-4 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                      txType === kind
                        ? 'bg-[#14243A] text-white border-[#14243A]'
                        : 'bg-white text-slate-600 border-[#E2E8F0]'
                    }`}
                  >
                    {kind === 'expense' ? 'Expense (Out)' : 'Income (In)'}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Category
                  </label>
                  <select
                    value={txCategory}
                    onChange={(e) => setTxCategory(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg bg-white"
                  >
                    {(txType === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Amount ({currency}) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    placeholder="250.00"
                    className="w-full px-3 py-2 text-xs font-mono-tabular border border-[#E2E8F0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Wallet
                  </label>
                  <select
                    value={txMethod}
                    onChange={(e) => setTxMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg bg-white"
                  >
                    {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Date</label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#10B981] hover:bg-[#0EA572] text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Save {txType === 'expense' ? 'Expense' : 'Income'}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <input
                  type="text"
                  value={txNote}
                  onChange={(e) => setTxNote(e.target.value)}
                  placeholder="Optional note (e.g. Momo lunch, office salary)"
                  className="flex-1 min-w-[200px] px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg"
                />
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={txRecurring}
                    onChange={(e) => setTxRecurring(e.target.checked)}
                  />
                  Recurring monthly
                </label>
              </div>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <input
                type="text"
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                placeholder="Search category or note..."
                className="flex-1 min-w-[200px] max-w-sm px-3 py-2 text-xs bg-white border border-[#E2E8F0] rounded-lg"
              />
              <div className="flex gap-1 p-1 bg-white border border-[#E2E8F0] rounded-lg">
                {(['all', 'income', 'expense'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setTxFilterType(f)}
                    className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                      txFilterType === f ? 'bg-[#14243A] text-white' : 'text-slate-600'
                    }`}
                  >
                    {f === 'all' ? 'All' : f === 'income' ? 'Income' : 'Expense'}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0]">
              {filteredTx.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No personal transactions yet.
                </div>
              ) : (
                filteredTx.map((tx) => (
                  <div key={tx.id} className="p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          tx.type === 'income' ? 'bg-[#10B981]/10 text-[#10B981]' : 'bg-red-50 text-red-600'
                        }`}
                      >
                        {tx.type === 'income' ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#14243A] truncate">
                          {tx.category}
                          {tx.isRecurring && (
                            <span className="ml-2 text-[10px] font-normal text-slate-400">
                              Recurring
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {tx.date} · {PAYMENT_METHOD_LABELS[tx.method]}
                          {tx.note ? ` · ${tx.note}` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`font-mono-tabular text-xs font-bold ${
                          tx.type === 'income' ? 'text-[#10B981]' : 'text-red-600'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {formatMoney(tx.amountMinor, currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setData({
                            ...data,
                            transactions: data.transactions.filter((item) => item.id !== tx.id),
                          })
                        }
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        );
      }

      case 'wallets':
        return (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#14243A]">
                Wallets &amp; Accounts
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                Set opening balances once — live totals adjust automatically with income, expenses,
                and cash udharo.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {data.wallets.map((w) => (
                <div
                  key={w.id}
                  className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-sm font-bold text-[#14243A]">{w.name}</span>
                    <Wallet className="w-4 h-4 text-[#10B981]" />
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Current Balance</div>
                    <div
                      className={`font-mono-tabular text-xl font-bold ${
                        (walletBalances[w.id] ?? 0) >= 0 ? 'text-[#14243A]' : 'text-red-600'
                      }`}
                    >
                      {formatMoney(walletBalances[w.id] ?? 0, currency)}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Opening Balance ({currency})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={(w.openingMinor / 100).toString()}
                      onChange={(e) => {
                        const nextOpening = toMinor(parseFloat(e.target.value) || 0);
                        setData({
                          ...data,
                          wallets: data.wallets.map((item) =>
                            item.id === w.id ? { ...item, openingMinor: nextOpening } : item,
                          ),
                        });
                      }}
                      className="w-full px-3 py-1.5 text-xs font-mono-tabular border border-[#E2E8F0] rounded-lg"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

      case 'budgets':
        return (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#14243A]">
                Monthly Budgets ({currentMonth})
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                Set spending limits by category and spot overspending before month-end.
              </p>
            </div>

            <form
              onSubmit={handleSaveBudget}
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-wrap items-end gap-3"
            >
              <div className="flex-1 min-w-[180px]">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Category
                </label>
                <select
                  value={budgetCat}
                  onChange={(e) => setBudgetCat(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg bg-white"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex-1 min-w-[150px]">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Monthly Limit ({currency})
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  value={budgetLimit}
                  onChange={(e) => setBudgetLimit(e.target.value)}
                  placeholder="8000"
                  className="w-full px-3 py-2 text-xs font-mono-tabular border border-[#E2E8F0] rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2 bg-[#14243A] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Save Budget
              </button>
            </form>

            {data.budgets.length === 0 ? (
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 text-center text-xs text-slate-500">
                No budgets set yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {data.budgets.map((b) => {
                  const spentMinor = categorySpendMap[b.category] ?? 0;
                  const pct = Math.min(100, Math.round((spentMinor / Math.max(1, b.monthlyLimitMinor)) * 100));
                  const over = spentMinor > b.monthlyLimitMinor;
                  return (
                    <div
                      key={b.id}
                      className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-sm font-bold text-[#14243A]">
                          {b.category}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setData({ ...data, budgets: data.budgets.filter((x) => x.id !== b.id) })
                          }
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="h-2 bg-[#F1F5F9] rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all ${over ? 'bg-red-600' : 'bg-[#10B981]'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs font-mono-tabular">
                        <span className={over ? 'text-red-600 font-semibold' : 'text-slate-600'}>
                          Spent {formatMoney(spentMinor, currency)} ({pct}%)
                        </span>
                        <span className="text-slate-500">
                          Limit {formatMoney(b.monthlyLimitMinor, currency)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );

      case 'goals':
        return (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#14243A] dark:text-white">
                Bachat Goals
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                Save toward a Mustang trip, new phone, gaming gear, concert tickets, or emergency fund.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {GOAL_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => {
                    setGoalName(`${preset.emoji} ${preset.name}`);
                    setGoalTarget(String(preset.targetMajor));
                  }}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-[#131020] border border-[#E2E8F0] dark:border-white/10 text-[#14243A] dark:text-slate-200 hover:border-[#10B981] cursor-pointer"
                >
                  {preset.emoji} {preset.name} · {currency} {preset.targetMajor.toLocaleString()}
                </button>
              ))}
            </div>

            <form
              onSubmit={handleAddGoal}
              className="bg-white dark:bg-[#131020] border border-[#E2E8F0] dark:border-white/10 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
            >
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Goal Name *
                </label>
                <input
                  type="text"
                  required
                  value={goalName}
                  onChange={(e) => setGoalName(e.target.value)}
                  placeholder="e.g. Emergency Fund"
                  className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Target ({currency}) *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  placeholder="50000"
                  className="w-full px-3 py-2 text-xs font-mono-tabular border border-[#E2E8F0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Target Date
                </label>
                <input
                  type="date"
                  value={goalDate}
                  onChange={(e) => setGoalDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-[#10B981] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Create Goal
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.goals.map((g) => {
                const pct = Math.min(100, Math.round((g.savedMinor / Math.max(1, g.targetMinor)) * 100));
                return (
                  <div
                    key={g.id}
                    className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-display text-sm font-bold text-[#14243A]">{g.name}</div>
                        {g.targetDate && (
                          <div className="text-[11px] text-slate-500">Target: {g.targetDate}</div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setData({ ...data, goals: data.goals.filter((x) => x.id !== g.id) })
                        }
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="h-2 bg-[#F1F5F9] rounded-full overflow-hidden">
                      <div className="h-full bg-[#10B981]" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex justify-between text-xs font-mono-tabular">
                      <span className="font-semibold text-[#10B981]">
                        {formatMoney(g.savedMinor, currency)} ({pct}%)
                      </span>
                      <span className="text-slate-500">
                        Goal {formatMoney(g.targetMinor, currency)}
                      </span>
                    </div>
                    <div className="flex gap-2 pt-1">
                      <input
                        type="number"
                        min="1"
                        step="0.01"
                        value={goalAddAmounts[g.id] || ''}
                        onChange={(e) =>
                          setGoalAddAmounts((prev) => ({ ...prev, [g.id]: e.target.value }))
                        }
                        placeholder="Add amount..."
                        className="flex-1 px-3 py-1.5 text-xs font-mono-tabular border border-[#E2E8F0] rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddGoalContribution(g.id)}
                        className="px-3 py-1.5 text-xs font-semibold bg-[#14243A] text-white rounded-lg cursor-pointer"
                      >
                        + Add
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );

      case 'bills':
        return (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#14243A]">
                Bills, Subscriptions &amp; EMIs
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                Track rent, internet, electricity, subscriptions, and EMIs — Mark Paid auto-records
                the expense.
              </p>
            </div>

            <form
              onSubmit={handleAddBill}
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
            >
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Bill Title *
                </label>
                <input
                  type="text"
                  required
                  value={billTitle}
                  onChange={(e) => setBillTitle(e.target.value)}
                  placeholder="WiFi / Rent / EMI"
                  className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Amount ({currency}) *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  value={billAmount}
                  onChange={(e) => setBillAmount(e.target.value)}
                  placeholder="1500"
                  className="w-full px-3 py-2 text-xs font-mono-tabular border border-[#E2E8F0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Wallet
                </label>
                <select
                  value={billMethod}
                  onChange={(e) => setBillMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg bg-white"
                >
                  {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Frequency
                </label>
                <select
                  value={billFreq}
                  onChange={(e) =>
                    setBillFreq(e.target.value as 'monthly' | 'yearly' | 'one_time')
                  }
                  className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg bg-white"
                >
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                  <option value="one_time">One-time</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Due Date
                </label>
                <input
                  type="date"
                  value={billDue}
                  onChange={(e) => setBillDue(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-[#14243A] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Add Bill
              </button>
            </form>

            <div className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0]">
              {data.bills.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">No bills added yet.</div>
              ) : (
                data.bills.map((b) => {
                  const isPaidOneTime = b.frequency === 'one_time' && Boolean(b.lastPaidDate);
                  const isOverdue = !isPaidOneTime && b.dueDate < today;
                  return (
                    <div key={b.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-[#14243A]">{b.title}</div>
                        <div className="text-[11px] text-slate-500">
                          {b.frequency} · {PAYMENT_METHOD_LABELS[b.method]} ·{' '}
                          <span className={isOverdue ? 'text-red-600 font-semibold' : ''}>
                            {isPaidOneTime ? `Paid ${b.lastPaidDate}` : `Due ${b.dueDate}`}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono-tabular text-xs font-bold text-[#14243A]">
                          {formatMoney(b.amountMinor, currency)}
                        </span>
                        {!isPaidOneTime && (
                          <button
                            type="button"
                            onClick={() => handleMarkBillPaid(b)}
                            className="px-3 py-1.5 bg-[#10B981] text-white text-[11px] font-semibold rounded-lg cursor-pointer"
                          >
                            Mark Paid
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setData({ ...data, bills: data.bills.filter((x) => x.id !== b.id) })
                          }
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );

      case 'reports':
        return (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#14243A]">
                  Reports &amp; Exports
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  Review spending categories, udharo balances, and export CSV or JSON backups.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    exportCsvFile(`bolakhata-udharo-${today}.csv`, [
                      ['Friend', 'Phone', 'Relation', 'Balance (' + currency + ')', 'Status'],
                      ...friendSummaries.map((s) => [
                        s.friend.name,
                        s.friend.phone,
                        s.friend.relation,
                        (s.balanceMinor / 100).toFixed(2),
                        s.balanceMinor > 0 ? 'They owe you' : s.balanceMinor < 0 ? 'You owe them' : 'Settled',
                      ]),
                    ])
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-[#E2E8F0] rounded-lg text-[#14243A] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Udharo CSV
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportCsvFile(`bolakhata-personal-tx-${today}.csv`, [
                      ['Date', 'Type', 'Category', 'Method', 'Amount (' + currency + ')', 'Note'],
                      ...data.transactions.map((tx) => [
                        tx.date,
                        tx.type,
                        tx.category,
                        tx.method,
                        (tx.amountMinor / 100).toFixed(2),
                        tx.note,
                      ]),
                    ])
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-[#E2E8F0] rounded-lg text-[#14243A] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Transactions CSV
                </button>
                <button
                  type="button"
                  onClick={() => exportJsonFile(`bolakhata-personal-backup-${today}.json`, data)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#14243A] text-white rounded-lg cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Full JSON Backup
                </button>
                <button
                  type="button"
                  onClick={() => fileImportRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#E2E8F0] bg-white text-[#14243A] rounded-lg cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Import Backup
                </button>
                <input
                  ref={fileImportRef}
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={handleImportJson}
                />
              </div>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
              <h2 className="font-display text-sm font-bold text-[#14243A]">
                Top Spending Categories ({currentMonth})
              </h2>
              {topCategoriesData.length === 0 ? (
                <p className="text-xs text-slate-500">Log expenses this month to view category analytics.</p>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topCategoriesData} layout="vertical" margin={{ left: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={130}
                        tick={{ fontSize: 11, fill: '#14243A' }}
                      />
                      <Tooltip />
                      <Bar dataKey="amount" name={`Amount (${currency})`} radius={[0, 4, 4, 0]}>
                        {topCategoriesData.map((entry, idx) => (
                          <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        );

      case 'settings':
        return (
          <div className="max-w-2xl space-y-6">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#14243A]">
                Individual Settings
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                Manage currency, language, workspace mode, and local backup safety.
              </p>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#14243A] mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  value={data.settings.displayName}
                  onChange={(e) =>
                    setData({ ...data, settings: { ...data.settings, displayName: e.target.value } })
                  }
                  className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#14243A] mb-1">
                    Currency
                  </label>
                  <select
                    value={currency}
                    onChange={(e) =>
                      setData({ ...data, settings: { ...data.settings, currency: e.target.value } })
                    }
                    className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg bg-white"
                  >
                    <option value="NPR">NPR — Nepalese Rupee</option>
                    <option value="INR">INR — Indian Rupee</option>
                    <option value="USD">USD — US Dollar</option>
                    <option value="EUR">EUR — Euro</option>
                    <option value="GBP">GBP — British Pound</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#14243A] mb-1">
                    Interface Language
                  </label>
                  <select
                    value={lang}
                    onChange={(e) =>
                      setData({
                        ...data,
                        settings: { ...data.settings, language: e.target.value as 'en' | 'ne' },
                      })
                    }
                    className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg bg-white"
                  >
                    <option value="en">English</option>
                    <option value="ne">नेपाली</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="font-display text-sm font-bold text-[#14243A]">
                  Switch to Business Finance
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Need VAT billing, inventory, suppliers, and double-entry shop accounting?
                </p>
              </div>
              <button
                type="button"
                onClick={onSwitchToBusiness}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#14243A] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                <Building2 className="w-3.5 h-3.5 text-[#10B981]" />
                <span>Open Business Mode</span>
              </button>
            </div>

            <div className="bg-white border border-red-200 rounded-xl p-6 space-y-3">
              <div className="font-display text-sm font-bold text-red-700">
                Reset Individual Workspace Data
              </div>
              <p className="text-xs text-slate-600">
                Clears all friends udharo, splits, transactions, budgets, goals, and bills saved on
                this device. Export a JSON backup first.
              </p>
              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="px-4 py-2 border border-red-300 text-red-700 text-xs font-semibold rounded-lg hover:bg-red-50 cursor-pointer"
                >
                  Clear Local Data
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setData(createEmptyIndividualData(userName || userEmail.split('@')[0], lang));
                      setConfirmClear(false);
                      showToast('Individual workspace reset.');
                    }}
                    className="px-4 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Yes, Reset Everything
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="px-4 py-2 border border-[#E2E8F0] text-slate-600 text-xs rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        );
    }
  };

  const userInitial = (userName || userEmail || 'B')[0].toUpperCase();

  return (
    <div className={`${isDark ? 'dark' : ''} min-h-screen flex`}>
    <div className="min-h-screen w-full bg-[#F8FAFC] dark:bg-[#0B0914] text-[#172033] dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside
        className={`no-print hidden lg:flex lg:flex-col bg-white dark:bg-[#100D1B] border-r border-[#E2E8F0] dark:border-white/10 shrink-0 transition-[width] duration-200 ${
          sidebarCollapsed ? 'lg:w-[68px]' : 'lg:w-64'
        }`}
      >
        <div
          className={`px-4 py-3.5 border-b border-[#E2E8F0] dark:border-white/10 flex items-center ${
            sidebarCollapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          <BolKhataLogo compact={sidebarCollapsed} />
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label="Collapse sidebar"
              className="p-1.5 text-slate-400 hover:text-[#14243A] dark:hover:text-white rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-white/5 cursor-pointer"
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
              className="p-2 text-slate-500 dark:text-slate-400 hover:text-[#14243A] dark:hover:text-white rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-white/5 cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        )}
        <nav className="flex-1 px-2.5 py-4 space-y-2 overflow-y-auto">
          {renderNavGroups(sidebarCollapsed)}
        </nav>
        <div className="p-3 border-t border-[#E2E8F0] dark:border-white/10 space-y-2">
          <PWAInstallButton variant="sidebar" compact={sidebarCollapsed} />
          <button
            type="button"
            onClick={onSwitchToBusiness}
            title={sidebarCollapsed ? 'Switch to Business' : undefined}
            className={`w-full flex items-center ${
              sidebarCollapsed ? 'justify-center px-2' : 'gap-2 px-3'
            } py-2 text-xs font-semibold text-[#14243A] dark:text-slate-100 bg-[#F8FAFC] dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 border border-[#E2E8F0] dark:border-white/10 rounded-lg cursor-pointer`}
          >
            <Building2 className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
            {!sidebarCollapsed && <span className="truncate">Switch to Business</span>}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            title={sidebarCollapsed ? t(lang, 'signOut') : undefined}
            className={`w-full flex items-center ${
              sidebarCollapsed ? 'justify-center px-2' : 'gap-2 px-3'
            } py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-red-700 dark:hover:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-500/10 rounded-lg cursor-pointer`}
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {!sidebarCollapsed && <span>{t(lang, 'signOut')}</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-64 bg-white dark:bg-[#100D1B] h-full flex flex-col border-r border-[#E2E8F0] dark:border-white/10 z-10">
            <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-white/10 flex items-center justify-between">
              <BolKhataLogo />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-slate-500 dark:text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 overflow-y-auto">
              {renderNavGroups(false, () => setMobileMenuOpen(false))}
            </nav>
            <div className="p-3 border-t border-[#E2E8F0] dark:border-white/10 space-y-2">
              <PWAInstallButton variant="sidebar" />
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onSwitchToBusiness();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-[#14243A] dark:text-slate-100 bg-[#F8FAFC] dark:bg-white/5 border border-[#E2E8F0] dark:border-white/10 rounded-lg cursor-pointer"
              >
                <Building2 className="w-3.5 h-3.5 text-[#10B981]" />
                <span>Switch to Business</span>
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-red-700 dark:hover:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-500/10 rounded-lg cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span>{t(lang, 'signOut')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print bg-white dark:bg-[#100D1B] border-b border-[#E2E8F0] dark:border-white/10 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border border-[#E2E8F0] dark:border-white/15 text-[#14243A] dark:text-white"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="hidden sm:flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200/70 dark:border-white/10">
              <span className="px-3 py-1 text-xs font-semibold rounded-lg bg-[#14243A] dark:bg-[#10B981] text-white dark:text-[#0B0914] whitespace-nowrap">
                Squad &amp; Personal
              </span>
              <button
                type="button"
                onClick={onSwitchToBusiness}
                className="px-3 py-1 text-xs font-semibold rounded-lg text-slate-600 dark:text-slate-300 hover:text-[#14243A] dark:hover:text-white cursor-pointer whitespace-nowrap"
              >
                Business OS
              </button>
            </div>
            <span className="sm:hidden font-display font-bold text-sm text-[#14243A] dark:text-white truncate">
              Squad &amp; Personal
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Light mode' : 'Obsidian dark mode'}
              className="p-2 rounded-lg border border-[#E2E8F0] dark:border-white/15 text-[#14243A] dark:text-slate-200 hover:bg-[#F8FAFC] dark:hover:bg-white/10 cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() =>
                setData({
                  ...data,
                  settings: { ...data.settings, language: lang === 'en' ? 'ne' : 'en' },
                })
              }
              className="px-3 py-1.5 text-xs font-semibold border border-[#E2E8F0] dark:border-white/15 rounded-lg text-[#14243A] dark:text-slate-200 hover:bg-[#F8FAFC] dark:hover:bg-white/10 cursor-pointer"
            >
              {lang === 'en' ? 'नेपाली' : 'English'}
            </button>
            <button
              type="button"
              onClick={() => setVoiceCallOpen(true)}
              aria-label="Start Personal AI Voice Call"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#10B981] hover:bg-[#0EA572] text-white dark:text-[#0B0914] text-xs font-bold rounded-full transition-colors whitespace-nowrap cursor-pointer"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Voice Call</span>
            </button>
            <div
              title={userEmail}
              className="hidden sm:flex w-8 h-8 rounded-lg bg-[#14243A] dark:bg-indigo-600 text-white text-xs font-bold items-center justify-center shrink-0"
            >
              {userInitial}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-8 max-w-6xl w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeSection}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {renderContent()}
            </motion.div>
          </AnimatePresence>
        </main>

        <footer className="no-print hidden lg:flex border-t border-[#E2E8F0] dark:border-white/10 bg-white dark:bg-[#100D1B] px-6 py-3 flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <FileText className="w-3.5 h-3.5" />
            <span>BolaKhata · Squad &amp; Personal Mode</span>
          </div>
          <div>
            Support Team:{' '}
            <strong className="text-[#14243A] dark:text-white font-mono-tabular">9803800080</strong> · Founder:
            Riyaz Chalise
          </div>
        </footer>
      </div>

      {/* Signature Floating 3-Item Mobile Bottom Dock with Center Voice Orb */}
      <nav
        aria-label="Mobile quick dock"
        className="no-print lg:hidden fixed bottom-3 left-1/2 -translate-x-1/2 z-40 bg-white/95 dark:bg-[#131020]/95 backdrop-blur-md border border-slate-200 dark:border-white/15 rounded-full shadow-xl px-4 h-14 flex items-center gap-6"
      >
        <button
          type="button"
          onClick={() => setActiveSection('overview')}
          className={`flex flex-col items-center justify-center min-w-[48px] text-[10px] font-semibold cursor-pointer ${
            activeSection === 'overview'
              ? 'text-[#10B981]'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => setVoiceCallOpen(true)}
          aria-label="Tap to talk with Bola AI"
          className="relative -mt-6 w-14 h-14 rounded-full bg-gradient-to-br from-[#10B981] to-indigo-500 text-white shadow-lg shadow-[#10B981]/30 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
        >
          <Mic className="w-6 h-6" />
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('roast_cards')}
          className={`flex flex-col items-center justify-center min-w-[48px] text-[10px] font-semibold cursor-pointer ${
            activeSection === 'roast_cards'
              ? 'text-[#10B981]'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <QrCode className="w-5 h-5" />
          <span>Roast QR</span>
        </button>
      </nav>

      <IndividualVoiceCallCopilot
        open={voiceCallOpen}
        onOpenChange={setVoiceCallOpen}
        activeSection={activeSection}
        currency={currency}
        persona={persona}
        onChangePersona={handleChangePersona}
        friends={data.friends}
        context={aiContext}
        onApplyCommand={applyParsedCommand}
        onNavigate={setActiveSection}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-20 right-5 z-50 px-4 py-2.5 bg-[#14243A] dark:bg-[#10B981] text-white dark:text-[#0B0914] text-xs font-semibold rounded-xl shadow-lg flex items-center gap-2"
        >
          <Check className="w-3.5 h-3.5 text-[#10B981] dark:text-[#0B0914]" />
          <span>{toast}</span>
        </div>
      )}
    </div>
    </div>
  );
};
