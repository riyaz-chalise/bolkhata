import React, { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownLeft,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  CreditCard,
  PhoneCall,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  Users,
  WifiOff,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatMoney, t, type AppLanguage } from '../lib/i18n';
import type { OfflineQueueItem } from '../lib/offline-queue';
import type { BusinessSnapshot, NavSection } from '../types/bolkhata';
import { BolKhataAiAvatar } from './BolKhataAiAvatar';

interface DashboardModuleProps {
  snapshot: BusinessSnapshot;
  language: AppLanguage;
  offlineQueue: OfflineQueueItem[];
  onSyncOffline: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onNavigate: (sec: NavSection) => void;
  onOpenUpgrade: () => void;
  onOpenVoiceCall: () => void;
  onLaunchAiChat: (prompt?: string) => void;
}

export const DashboardModule: React.FC<DashboardModuleProps> = ({
  snapshot,
  language,
  offlineQueue,
  onSyncOffline,
  onRefresh,
  onNavigate,
  onOpenUpgrade,
  onOpenVoiceCall,
  onLaunchAiChat,
}) => {
  const cur = snapshot.business.currency;
  const bal = snapshot.accountBalances;
  const prefersReducedMotion = useReducedMotion();

  const [quickPrompt, setQuickPrompt] = useState('');
  const [txSearch, setTxSearch] = useState('');
  const [txFilter, setTxFilter] = useState<'all' | 'sales' | 'expenses' | 'payments'>('all');
  const [reversingId, setReversingId] = useState<string | null>(null);
  const [reverseMsg, setReverseMsg] = useState<string | null>(null);

  const cashAndBankMinor = (bal.cash ?? 0) + (bal.bank ?? 0);
  const receivablesMinor = bal.accounts_receivable ?? 0;
  const payablesMinor = bal.accounts_payable ?? 0;
  const salesRevenueMinor = bal.sales_revenue ?? 0;
  const expensesMinor = (bal.operating_expenses ?? 0) + (bal.purchases_cogs ?? 0);
  const netProfitMinor = salesRevenueMinor - expensesMinor;
  const totalVolumeMinor = Math.max(1, salesRevenueMinor + expensesMinor);
  const revenueSharePct = Math.round((salesRevenueMinor / totalVolumeMinor) * 100);

  const chartData = useMemo(() => {
    const byDate = new Map<string, { date: string; sales: number; expenses: number }>();
    for (const tx of snapshot.transactions) {
      if (tx.status === 'reversed') continue;
      const existing = byDate.get(tx.txDate) ?? { date: tx.txDate, sales: 0, expenses: 0 };
      if (tx.txType === 'sale' || tx.txType === 'credit_sale') {
        existing.sales += tx.totalMinor / 100;
      } else if (tx.txType === 'expense' || tx.txType === 'purchase') {
        existing.expenses += tx.totalMinor / 100;
      }
      byDate.set(tx.txDate, existing);
    }
    return Array.from(byDate.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-10);
  }, [snapshot.transactions]);

  const lowStockItems = useMemo(() => {
    const balMap = new Map(snapshot.inventoryBalances.map((b) => [b.productId, b.quantityOnHand]));
    return snapshot.products.filter((p) => (balMap.get(p.id) ?? 0) <= p.lowStockThreshold);
  }, [snapshot.products, snapshot.inventoryBalances]);

  const filteredTransactions = useMemo(() => {
    return snapshot.transactions
      .filter((tx) => {
        if (txFilter === 'sales') return tx.txType === 'sale' || tx.txType === 'credit_sale';
        if (txFilter === 'expenses') return tx.txType === 'expense' || tx.txType === 'purchase';
        if (txFilter === 'payments')
          return tx.txType === 'payment_in' || tx.txType === 'payment_out';
        return true;
      })
      .filter((tx) => {
        if (!txSearch.trim()) return true;
        const q = txSearch.toLowerCase();
        return (
          (tx.notes || '').toLowerCase().includes(q) ||
          tx.txType.toLowerCase().includes(q) ||
          tx.txDate.includes(q)
        );
      });
  }, [snapshot.transactions, txFilter, txSearch]);

  const handleReverseTx = async (txId: string) => {
    setReversingId(txId);
    setReverseMsg(null);
    const res = await authFetch(`/api/businesses/${snapshot.business.id}/transactions/${txId}/reverse`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Reversed from dashboard' }),
    });
    setReversingId(null);
    if (res.ok) {
      setReverseMsg('Traceable reversal entry posted to double-entry ledger.');
      await onRefresh();
    }
  };

  return (
    <div className="space-y-6">
      {/* Offline Pending Banner */}
      {offlineQueue.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-xs text-amber-900">
            <WifiOff className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>{offlineQueue.length} local offline transaction(s)</strong> saved in IndexedDB
              awaiting server confirmation.
            </span>
          </div>
          <button
            type="button"
            onClick={onSyncOffline}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#14243A] text-white text-xs font-semibold rounded-lg hover:bg-[#1E3352] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{t(language, 'syncNow')}</span>
          </button>
        </div>
      )}

      {/* Clean 1-Row AI Workspace Launcher (Separates AI Chat & Live Voice Call) */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onLaunchAiChat(quickPrompt.trim() || undefined);
          setQuickPrompt('');
        }}
        className="bg-white border border-[#E2E8F0] rounded-2xl p-4 flex flex-col md:flex-row md:items-center gap-3"
      >
        <div className="flex-1 flex items-center gap-2.5 bg-[#F8FAFC] border border-[#E2E8F0] focus-within:border-[#14243A] rounded-xl px-3 py-1.5">
          <BolKhataAiAvatar size="xs" />
          <input
            type="text"
            value={quickPrompt}
            onChange={(e) => setQuickPrompt(e.target.value)}
            aria-label="Quick command for AI Chat"
            placeholder='Ask AI Chat: "Ram le 500 ko saman lagyo, 200 tiryo" or "Create VAT bill for Sita"'
            className="w-full bg-transparent text-xs sm:text-sm text-[#172033] placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#14243A] hover:bg-[#1E3352] text-white text-xs font-semibold rounded-lg shrink-0 cursor-pointer whitespace-nowrap"
          >
            <span>AI Chat</span>
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenVoiceCall}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#10B981] hover:bg-[#0EA572] text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <PhoneCall className="w-4 h-4" />
          <span>Start Voice Call</span>
        </button>
      </form>

      {/* Quick Action Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="text-xs font-medium text-slate-500 mr-1">Quick Actions:</span>
        {[
          { label: 'Record Sale', sec: 'sales' as NavSection, icon: ShoppingBag },
          { label: 'Collect Khata', sec: 'khata' as NavSection, icon: BookOpen },
          { label: 'Issue VAT Bill', sec: 'billing' as NavSection, icon: Receipt },
          { label: 'Log Expense', sec: 'expenses' as NavSection, icon: CreditCard },
          { label: 'Add Customer', sec: 'customers' as NavSection, icon: Users },
        ].map((act) => {
          const Icon = act.icon;
          return (
            <button
              key={act.label}
              type="button"
              onClick={() => onNavigate(act.sec)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#E2E8F0] hover:border-[#14243A] text-xs font-semibold text-[#14243A] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3 h-3 text-[#10B981]" />
              <Icon className="w-3.5 h-3.5 text-slate-500" />
              <span>{act.label}</span>
            </button>
          );
        })}
      </div>

      {/* KPI Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[
          {
            label: t(language, 'cashInHand'),
            value: formatMoney(cashAndBankMinor, cur),
            sub: 'Liquid Cash + eSewa/Khalti/Bank',
            accent: 'text-[#14243A]',
            onClick: () => onNavigate('reports'),
          },
          {
            label: t(language, 'receivables'),
            value: formatMoney(receivablesMinor, cur),
            sub: `${snapshot.customers.filter((c) => c.currentBalanceMinor > 0).length} customers owe credit`,
            accent: 'text-amber-700',
            onClick: () => onNavigate('khata'),
          },
          {
            label: t(language, 'payables'),
            value: formatMoney(payablesMinor, cur),
            sub: `${snapshot.suppliers.filter((s) => s.currentPayableMinor > 0).length} suppliers due`,
            accent: 'text-[#14243A]',
            onClick: () => onNavigate('suppliers'),
          },
          {
            label: t(language, 'salesRevenue'),
            value: formatMoney(salesRevenueMinor, cur),
            sub: 'Verified double-entry revenue',
            accent: 'text-[#10B981]',
            onClick: () => onNavigate('sales'),
          },
          {
            label: t(language, 'operatingExpenses'),
            value: formatMoney(expensesMinor, cur),
            sub: 'Expenses & Cost of Purchases',
            accent: 'text-slate-700',
            onClick: () => onNavigate('expenses'),
          },
          {
            label: t(language, 'netProfit'),
            value: formatMoney(netProfitMinor, cur),
            sub: netProfitMinor >= 0 ? 'Positive operating margin' : 'Net operating loss',
            accent: netProfitMinor >= 0 ? 'text-[#10B981]' : 'text-red-600',
            onClick: () => onNavigate('reports'),
          },
        ].map((kpi, idx) => (
          <motion.button
            key={kpi.label}
            type="button"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, delay: idx * 0.035, ease: [0.16, 1, 0.3, 1] }}
            whileHover={prefersReducedMotion ? undefined : { y: -2 }}
            onClick={kpi.onClick}
            className="bg-white border border-[#E2E8F0] hover:border-slate-300 rounded-xl p-5 text-left transition-colors cursor-pointer"
          >
            <div className="text-xs font-medium text-slate-500">{kpi.label}</div>
            <div className={`font-mono-tabular text-2xl font-bold mt-2 ${kpi.accent}`}>
              {kpi.value}
            </div>
            <div className="text-xs text-slate-500 mt-1.5">{kpi.sub}</div>
          </motion.button>
        ))}
      </div>

      {/* Analytics + Low Stock Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#14243A]">
                Sales vs Expenses Cash Flow
              </h3>
              <p className="text-xs text-slate-500">Daily verified ledger activity ({cur})</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-semibold text-[#14243A] hover:underline cursor-pointer"
            >
              Full P&L Report
            </button>
          </div>

          {chartData.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center border border-dashed border-[#E2E8F0] rounded-lg p-6 space-y-3">
              <p className="text-sm font-medium text-[#14243A]">No transactions posted yet</p>
              <p className="text-xs text-slate-500 max-w-sm">
                Speak a command above or log your first counter sale to populate live cash-flow
                analytics.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('sales')}
                className="px-4 py-2 bg-[#14243A] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Log First Sale
              </button>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip
                    formatter={(val) => `${cur} ${Number(val ?? 0).toFixed(2)}`}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="sales"
                    name="Sales"
                    fill="#10B981"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={!prefersReducedMotion}
                    animationDuration={550}
                  />
                  <Bar
                    dataKey="expenses"
                    name="Expenses"
                    fill="#14243A"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={!prefersReducedMotion}
                    animationDuration={550}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div>
            <h3 className="font-display text-base font-bold text-[#14243A]">
              Operational Watchlist
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Revenue-to-expense ratio, stock &amp; credit due
            </p>

            {/* Graphical Revenue vs Expense Health Meter */}
            <div className="mt-4 p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-600">Sales vs Expense Ratio</span>
                <span className="font-mono-tabular font-semibold text-[#14243A]">
                  {revenueSharePct}% / {100 - revenueSharePct}%
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-[#14243A]/15 overflow-hidden flex">
                <motion.div
                  className="h-full bg-[#10B981]"
                  initial={{ width: 0 }}
                  animate={{ width: `${revenueSharePct}%` }}
                  transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                />
                <motion.div
                  className="h-full bg-[#14243A]"
                  initial={{ width: 0 }}
                  animate={{ width: `${100 - revenueSharePct}%` }}
                  transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span className="text-[#10B981] font-medium">Revenue</span>
                <span className="text-[#14243A] font-medium">Outflow</span>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {lowStockItems.length > 0 ? (
                lowStockItems.slice(0, 3).map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 flex items-center justify-between text-xs"
                  >
                    <span className="font-medium text-amber-950 truncate">{item.name}</span>
                    <span className="font-semibold text-amber-800 shrink-0">Low Stock</span>
                  </div>
                ))
              ) : (
                <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-slate-600">
                  All inventory stock levels are above minimum thresholds.
                </div>
              )}

              {snapshot.customers
                .filter((c) => c.currentBalanceMinor > 0)
                .slice(0, 3)
                .map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between text-xs"
                  >
                    <span className="font-medium text-[#172033] truncate">{c.name}</span>
                    <span className="font-mono-tabular font-semibold text-[#14243A]">
                      {formatMoney(c.currentBalanceMinor, cur)}
                    </span>
                  </div>
                ))}
            </div>
          </div>

          <div className="pt-4 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={onOpenUpgrade}
              className="w-full py-2.5 px-4 bg-[#14243A] hover:bg-[#1E3352] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            >
              {t(language, 'upgradePlan')}
            </button>
          </div>
        </div>
      </div>

      {/* Recent Verified Transactions with Search & Filter */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-bold text-[#14243A]">
              Recent Verified Ledger Entries
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {filteredTransactions.length} matching entries
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg relative">
              {(['all', 'sales', 'expenses', 'payments'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setTxFilter(f)}
                  className={`relative z-10 px-2.5 py-1 text-xs font-medium rounded-md capitalize cursor-pointer transition-colors ${
                    txFilter === f ? 'text-white' : 'text-slate-600 hover:text-[#14243A]'
                  }`}
                >
                  {txFilter === f && (
                    <motion.span
                      layoutId="dashboard-tx-tab"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 bg-[#14243A] rounded-md -z-10"
                    />
                  )}
                  {f}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                placeholder="Filter entries..."
                className="pl-8 pr-3 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
              />
            </div>
          </div>
        </div>

        {reverseMsg && (
          <div className="px-6 py-2.5 bg-[#10B981]/10 border-b border-[#E2E8F0] text-xs font-medium text-[#14243A]">
            {reverseMsg}
          </div>
        )}

        {filteredTransactions.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No matching ledger entries found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-slate-500">
                  <th className="text-left font-medium px-6 py-3">Date</th>
                  <th className="text-left font-medium px-6 py-3">Type & Source</th>
                  <th className="text-left font-medium px-6 py-3">Description</th>
                  <th className="text-right font-medium px-6 py-3">Total</th>
                  <th className="text-right font-medium px-6 py-3">Paid</th>
                  <th className="text-right font-medium px-6 py-3">Due</th>
                  <th className="text-right font-medium px-6 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredTransactions.slice(0, 20).map((tx) => {
                  const isInflow =
                    tx.txType === 'sale' ||
                    tx.txType === 'credit_sale' ||
                    tx.txType === 'payment_in';
                  return (
                    <tr key={tx.id} className="hover:bg-[#F8FAFC]/70">
                      <td className="px-6 py-3 font-mono-tabular text-slate-600 whitespace-nowrap">
                        {tx.txDate}
                      </td>
                      <td className="px-6 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#14243A]">
                          {isInflow ? (
                            <ArrowDownLeft className="w-3.5 h-3.5 text-[#10B981]" />
                          ) : (
                            <ArrowUpRight className="w-3.5 h-3.5 text-slate-500" />
                          )}
                          <span>{tx.txType.replace('_', ' ')}</span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-500">{tx.source}</span>
                        </span>
                      </td>
                      <td className="px-6 py-3 text-[#172033] max-w-xs truncate">
                        {tx.notes || tx.paymentMethod}
                      </td>
                      <td className="px-6 py-3 text-right font-mono-tabular font-semibold text-[#172033]">
                        {formatMoney(tx.totalMinor, cur)}
                      </td>
                      <td className="px-6 py-3 text-right font-mono-tabular text-[#10B981]">
                        {formatMoney(tx.paidMinor, cur)}
                      </td>
                      <td className="px-6 py-3 text-right font-mono-tabular text-amber-700">
                        {formatMoney(tx.dueMinor, cur)}
                      </td>
                      <td className="px-6 py-3 text-right whitespace-nowrap">
                        {tx.status === 'reversed' ? (
                          <span className="text-slate-400">Reversed</span>
                        ) : (
                          <button
                            type="button"
                            disabled={reversingId === tx.id}
                            onClick={() => handleReverseTx(tx.id)}
                            className="inline-flex items-center gap-1 text-slate-500 hover:text-red-600 cursor-pointer disabled:opacity-50"
                            title="Create immutable reversal journal entry"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>{reversingId === tx.id ? 'Reversing...' : 'Reverse'}</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
