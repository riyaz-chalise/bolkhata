import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  PhoneCall,
  RefreshCw,
  Search,
  Shield,
  Users,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';

interface AdminOverviewData {
  stats: {
    totalRegisteredUsers: number;
    activeUsersWithBusiness: number;
    totalBusinesses: number;
    proSubscribers: number;
    businessSubscribers: number;
    pendingInquiries: number;
    totalTransactions: number;
    totalVoiceSessions: number;
  };
  users: Array<{
    id: string;
    email: string;
    fullName: string;
    phone: string;
    preferredLanguage: string;
    businessCount: number;
    createdAt: string;
  }>;
  businesses: Array<{
    id: string;
    name: string;
    ownerEmail: string;
    ownerName: string;
    businessType: string;
    currency: string;
    subscriptionTier: string;
    aiVoiceUsedMonth: number;
    createdAt: string;
  }>;
  inquiries: Array<{
    id: string;
    businessId: string;
    fullName: string;
    phoneNumber: string;
    planCode: string;
    businessName: string;
    message: string;
    status: string;
    createdAt: string;
  }>;
  plans: Array<{
    id: string;
    code: string;
    name: string;
    priceNprMonthly: number;
    voiceMonthlyLimit: number;
    branchLimit: number;
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    createdAt: string;
  }>;
}

export const AdminPanelModule: React.FC = () => {
  const [tab, setTab] = useState<'inquiries' | 'businesses' | 'users' | 'plans' | 'audit'>(
    'inquiries',
  );
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [planEdits, setPlanEdits] = useState<
    Record<string, { priceNprMonthly: number; voiceMonthlyLimit: number; branchLimit: number }>
  >({});

  const adminQuery = useQuery<AdminOverviewData>({
    queryKey: ['admin-overview'],
    queryFn: async () => {
      const res = await authFetch('/api/admin/overview');
      if (!res.ok) throw new Error('Failed to load admin console.');
      return res.json();
    },
  });

  const handleInquiryUpdate = async (
    inquiryId: string,
    status: 'pending' | 'contacted' | 'activated',
  ) => {
    setBusyId(inquiryId);
    setFeedback(null);
    const res = await authFetch(`/api/admin/inquiries/${inquiryId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, activatePlan: status === 'activated' }),
    });
    setBusyId(null);
    setFeedback(
      res.ok
        ? status === 'activated'
          ? 'Subscription plan activated and customer notified.'
          : 'Inquiry marked as contacted.'
        : 'Failed to update inquiry.',
    );
    await adminQuery.refetch();
  };

  const handleBusinessTierChange = async (
    businessId: string,
    subscriptionTier: 'free' | 'pro_khata' | 'business',
    resetVoiceQuota = false,
  ) => {
    setBusyId(businessId);
    setFeedback(null);
    const res = await authFetch(`/api/admin/businesses/${businessId}/subscription`, {
      method: 'PATCH',
      body: JSON.stringify({ subscriptionTier, resetVoiceQuota }),
    });
    setBusyId(null);
    setFeedback(res.ok ? 'Business subscription updated.' : 'Failed to update subscription.');
    await adminQuery.refetch();
  };

  const handleSavePlan = async (planId: string) => {
    const edit = planEdits[planId];
    if (!edit) return;
    setBusyId(planId);
    setFeedback(null);
    const res = await authFetch(`/api/admin/plans/${planId}`, {
      method: 'PATCH',
      body: JSON.stringify(edit),
    });
    setBusyId(null);
    setFeedback(res.ok ? 'Plan pricing & quota limits saved.' : 'Failed to update plan.');
    await adminQuery.refetch();
  };

  const exportInquiriesCsv = () => {
    if (!adminQuery.data) return;
    const rows = [
      ['Name', 'Phone', 'Business', 'Plan', 'Status', 'Message', 'CreatedAt'],
      ...adminQuery.data.inquiries.map((i) => [
        `"${i.fullName.replace(/"/g, '""')}"`,
        i.phoneNumber,
        `"${i.businessName.replace(/"/g, '""')}"`,
        i.planCode,
        i.status,
        `"${(i.message || '').replace(/"/g, '""')}"`,
        i.createdAt,
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bolkhata-inquiries-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (adminQuery.isLoading) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center text-sm text-slate-500">
        Loading Founder Admin Control Center...
      </div>
    );
  }

  if (adminQuery.isError || !adminQuery.data) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-sm text-red-700">
        Unable to load Founder Admin Console. Verify admin permissions.
      </div>
    );
  }

  const data = adminQuery.data;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#14243A] text-white rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Shield className="w-6 h-6 text-[#10B981]" />
          <div>
            <h2 className="font-display text-xl font-bold">
              Founder Admin Control Panel · Riyaz Chalise
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Live oversight of registered users, active businesses, subscription orders, and audit logs
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={exportInquiriesCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white/10 hover:bg-white/20 text-xs font-semibold rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Inquiries CSV</span>
          </button>
          <button
            type="button"
            onClick={() => adminQuery.refetch()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#10B981] hover:bg-[#0EA572] text-xs font-semibold rounded-lg cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Live Stats</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="px-4 py-3 rounded-xl bg-[#10B981]/10 border border-[#10B981]/40 text-xs font-medium text-[#14243A]"
        >
          {feedback}
        </div>
      )}

      {/* Platform KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Registered Users', val: data.stats.totalRegisteredUsers, icon: Users },
          {
            label: 'Active Business Owners',
            val: data.stats.activeUsersWithBusiness,
            icon: Building2,
          },
          { label: 'Pro Khata (199/mo)', val: data.stats.proSubscribers, icon: CreditCard },
          { label: 'Pending Inquiries', val: data.stats.pendingInquiries, icon: PhoneCall },
        ].map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="bg-white border border-[#E2E8F0] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>{k.label}</span>
                <Icon className="w-4 h-4 text-[#14243A]" />
              </div>
              <div className="font-mono-tabular text-2xl font-bold text-[#14243A] mt-2">
                {k.val}
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
        <div className="bg-white border border-[#E2E8F0] rounded-lg px-4 py-3 flex justify-between">
          <span className="text-slate-500">Total Businesses</span>
          <strong className="font-mono-tabular text-[#14243A]">{data.stats.totalBusinesses}</strong>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-lg px-4 py-3 flex justify-between">
          <span className="text-slate-500">Business Scale Subs</span>
          <strong className="font-mono-tabular text-[#14243A]">
            {data.stats.businessSubscribers}
          </strong>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-lg px-4 py-3 flex justify-between">
          <span className="text-slate-500">Ledger Transactions</span>
          <strong className="font-mono-tabular text-[#10B981]">
            {data.stats.totalTransactions}
          </strong>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-lg px-4 py-3 flex justify-between">
          <span className="text-slate-500">AI Voice Sessions</span>
          <strong className="font-mono-tabular text-[#14243A]">
            {data.stats.totalVoiceSessions}
          </strong>
        </div>
      </div>

      {/* Tab Navigation + Search */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
            {(
              [
                { id: 'inquiries', label: `Inquiries (${data.inquiries.length})` },
                { id: 'businesses', label: `Businesses (${data.businesses.length})` },
                { id: 'users', label: `Users (${data.users.length})` },
                { id: 'plans', label: 'Plans & Quotas' },
                { id: 'audit', label: `Audit Trail (${data.auditLogs.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  tab === t.id
                    ? 'bg-[#14243A] text-white'
                    : 'text-slate-600 hover:text-[#14243A]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter name, phone, email..."
              className="pl-8 pr-3 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
            />
          </div>
        </div>

        {/* Inquiries Tab */}
        {tab === 'inquiries' && (
          <div className="overflow-x-auto">
            {data.inquiries.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No subscription inquiries submitted yet.
              </div>
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-slate-500">
                    <th className="text-left font-medium px-6 py-3">Applicant & Phone</th>
                    <th className="text-left font-medium px-6 py-3">Business & Plan</th>
                    <th className="text-left font-medium px-6 py-3">Note</th>
                    <th className="text-left font-medium px-6 py-3">Status</th>
                    <th className="text-right font-medium px-6 py-3">Admin Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {data.inquiries
                    .filter(
                      (i) =>
                        i.fullName.toLowerCase().includes(search.toLowerCase()) ||
                        i.phoneNumber.includes(search) ||
                        i.businessName.toLowerCase().includes(search.toLowerCase()),
                    )
                    .map((inq) => (
                      <tr key={inq.id}>
                        <td className="px-6 py-3">
                          <div className="font-semibold text-[#14243A]">{inq.fullName}</div>
                          <a
                            href={`tel:${inq.phoneNumber}`}
                            className="font-mono-tabular text-[#10B981] hover:underline"
                          >
                            {inq.phoneNumber}
                          </a>
                        </td>
                        <td className="px-6 py-3">
                          <div className="font-medium">{inq.businessName}</div>
                          <div className="text-slate-500">
                            {inq.planCode === 'pro_khata'
                              ? 'Pro Khata (NPR 199/mo)'
                              : 'Business Scale (NPR 499/mo)'}
                          </div>
                        </td>
                        <td className="px-6 py-3 text-slate-600 max-w-xs truncate">
                          {inq.message || '—'}
                        </td>
                        <td className="px-6 py-3 capitalize font-semibold">{inq.status}</td>
                        <td className="px-6 py-3 text-right space-x-2 whitespace-nowrap">
                          {inq.status === 'pending' && (
                            <button
                              type="button"
                              disabled={busyId === inq.id}
                              onClick={() => handleInquiryUpdate(inq.id, 'contacted')}
                              className="px-2.5 py-1 border border-[#E2E8F0] rounded hover:bg-[#F8FAFC] cursor-pointer"
                            >
                              Mark Contacted
                            </button>
                          )}
                          {inq.status !== 'activated' && (
                            <button
                              type="button"
                              disabled={busyId === inq.id}
                              onClick={() => handleInquiryUpdate(inq.id, 'activated')}
                              className="inline-flex items-center gap-1 px-3 py-1 bg-[#10B981] text-white font-semibold rounded hover:bg-[#0EA572] cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Activate Plan</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Businesses Tab */}
        {tab === 'businesses' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-slate-500">
                  <th className="text-left font-medium px-6 py-3">Business</th>
                  <th className="text-left font-medium px-6 py-3">Owner</th>
                  <th className="text-right font-medium px-6 py-3">Voice Used</th>
                  <th className="text-right font-medium px-6 py-3">Subscription Tier</th>
                  <th className="text-right font-medium px-6 py-3">Quota Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {data.businesses
                  .filter(
                    (b) =>
                      b.name.toLowerCase().includes(search.toLowerCase()) ||
                      b.ownerEmail.toLowerCase().includes(search.toLowerCase()),
                  )
                  .map((b) => (
                    <tr key={b.id}>
                      <td className="px-6 py-3">
                        <div className="font-semibold text-[#14243A]">{b.name}</div>
                        <div className="text-slate-500 capitalize">
                          {b.businessType} · {b.currency}
                        </div>
                      </td>
                      <td className="px-6 py-3 text-slate-600">{b.ownerEmail}</td>
                      <td className="px-6 py-3 text-right font-mono-tabular">
                        {b.aiVoiceUsedMonth}
                      </td>
                      <td className="px-6 py-3 text-right">
                        <select
                          disabled={busyId === b.id}
                          value={b.subscriptionTier}
                          onChange={(e) =>
                            handleBusinessTierChange(
                              b.id,
                              e.target.value as 'free' | 'pro_khata' | 'business',
                            )
                          }
                          className="px-2.5 py-1 border border-[#E2E8F0] rounded bg-white font-medium"
                        >
                          <option value="free">Free (NPR 0)</option>
                          <option value="pro_khata">Pro Khata (NPR 199)</option>
                          <option value="business">Business Scale (NPR 499)</option>
                        </select>
                      </td>
                      <td className="px-6 py-3 text-right">
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() =>
                            handleBusinessTierChange(
                              b.id,
                              b.subscriptionTier as 'free' | 'pro_khata' | 'business',
                              true,
                            )
                          }
                          className="px-2.5 py-1 border border-[#E2E8F0] rounded hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          Reset Voice Quota
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Registered Users Tab */}
        {tab === 'users' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-slate-500">
                  <th className="text-left font-medium px-6 py-3">User</th>
                  <th className="text-left font-medium px-6 py-3">Email</th>
                  <th className="text-center font-medium px-6 py-3">Status</th>
                  <th className="text-right font-medium px-6 py-3">Businesses</th>
                  <th className="text-right font-medium px-6 py-3">Registered</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {data.users
                  .filter(
                    (u) =>
                      u.email.toLowerCase().includes(search.toLowerCase()) ||
                      u.fullName.toLowerCase().includes(search.toLowerCase()),
                  )
                  .map((u) => (
                    <tr key={u.id}>
                      <td className="px-6 py-3 font-semibold text-[#14243A]">
                        {u.fullName || 'User'}
                      </td>
                      <td className="px-6 py-3 text-slate-600">{u.email}</td>
                      <td className="px-6 py-3 text-center">
                        {u.businessCount > 0 ? (
                          <span className="text-[#10B981] font-semibold">Active</span>
                        ) : (
                          <span className="text-slate-400">Onboarding</span>
                        )}
                      </td>
                      <td className="px-6 py-3 text-right font-mono-tabular">{u.businessCount}</td>
                      <td className="px-6 py-3 text-right font-mono-tabular text-slate-500">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Plans & Quotas Editor Tab */}
        {tab === 'plans' && (
          <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
            {data.plans.map((p) => {
              const current = planEdits[p.id] ?? {
                priceNprMonthly: p.priceNprMonthly,
                voiceMonthlyLimit: p.voiceMonthlyLimit,
                branchLimit: p.branchLimit,
              };
              return (
                <div key={p.id} className="border border-[#E2E8F0] rounded-xl p-4 space-y-3">
                  <div className="font-display font-bold text-[#14243A]">{p.name}</div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Price (NPR/mo)</label>
                    <input
                      type="number"
                      value={current.priceNprMonthly}
                      onChange={(e) =>
                        setPlanEdits({
                          ...planEdits,
                          [p.id]: { ...current, priceNprMonthly: Number(e.target.value) || 0 },
                        })
                      }
                      className="w-full px-3 py-1.5 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">AI Voice Limit / mo</label>
                    <input
                      type="number"
                      value={current.voiceMonthlyLimit}
                      onChange={(e) =>
                        setPlanEdits({
                          ...planEdits,
                          [p.id]: { ...current, voiceMonthlyLimit: Number(e.target.value) || 0 },
                        })
                      }
                      className="w-full px-3 py-1.5 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Branch Limit</label>
                    <input
                      type="number"
                      value={current.branchLimit}
                      onChange={(e) =>
                        setPlanEdits({
                          ...planEdits,
                          [p.id]: { ...current, branchLimit: Number(e.target.value) || 1 },
                        })
                      }
                      className="w-full px-3 py-1.5 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busyId === p.id}
                    onClick={() => handleSavePlan(p.id)}
                    className="w-full py-2 bg-[#14243A] text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Save Plan Config
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Audit Trail Tab */}
        {tab === 'audit' && (
          <div className="overflow-x-auto">
            {data.auditLogs.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">No audit events logged yet.</div>
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-slate-500">
                    <th className="text-left font-medium px-6 py-3">Action</th>
                    <th className="text-left font-medium px-6 py-3">Entity Type</th>
                    <th className="text-left font-medium px-6 py-3">Entity ID</th>
                    <th className="text-right font-medium px-6 py-3">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {data.auditLogs
                    .filter(
                      (l) =>
                        l.action.toLowerCase().includes(search.toLowerCase()) ||
                        l.entityType.toLowerCase().includes(search.toLowerCase()),
                    )
                    .map((log) => (
                      <tr key={log.id}>
                        <td className="px-6 py-3 font-semibold text-[#14243A]">{log.action}</td>
                        <td className="px-6 py-3 text-slate-600">{log.entityType}</td>
                        <td className="px-6 py-3 font-mono-tabular text-slate-500">
                          {log.entityId.slice(0, 12)}
                        </td>
                        <td className="px-6 py-3 text-right font-mono-tabular text-slate-500">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
