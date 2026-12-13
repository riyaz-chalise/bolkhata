import React, { useState } from 'react';
import { Check, Download, PhoneCall, MessageSquare, Building, Trash2 } from 'lucide-react';
import { authFetch, logOut } from '../lib/firebase';
import type { AppLanguage } from '../lib/i18n';
import type { BusinessSnapshot } from '../types/bolkhata';
import brandLogoImg from '../assets/images/bolkhata_brand_logo_1797151824532.jpg';
import aiAvatarImg from '../assets/images/bolkhata_ai_avatar_1797151697405.jpg';
import { BolKhataLogo } from './BolKhataLogo';
import { BolKhataAiAvatar } from './BolKhataAiAvatar';

interface Props {
  snapshot: BusinessSnapshot;
  language: AppLanguage;
  onLanguageChange: (lang: AppLanguage) => void;
  onRefresh: () => Promise<void>;
}

export const SubscriptionAndSettingsModule: React.FC<Props> = ({
  snapshot,
  language,
  onLanguageChange,
  onRefresh,
}) => {
  const [bizName, setBizName] = useState(snapshot.business.name);
  const [currency, setCurrency] = useState(snapshot.business.currency);
  const [taxPercent, setTaxPercent] = useState(String(snapshot.business.taxRateBps / 100));
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);

  // Branch state
  const [branchName, setBranchName] = useState('');
  const [branchAddress, setBranchAddress] = useState('');

  // Subscription Order Inquiry state (Team 9803800080 · Founder: Riyaz Chalise)
  const [inqName, setInqName] = useState('');
  const [inqPhone, setInqPhone] = useState('');
  const [inqPlan, setInqPlan] = useState<'pro_khata' | 'business'>('pro_khata');
  const [inqMessage, setInqMessage] = useState('');
  const [submittingInq, setSubmittingInq] = useState(false);
  const [inqSuccess, setInqSuccess] = useState<string | null>(null);
  const [inqError, setInqError] = useState<string | null>(null);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsMsg(null);
    await authFetch(`/api/businesses/${snapshot.business.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        name: bizName,
        currency,
        taxRateBps: Math.round((Number(taxPercent) || 0) * 100),
        preferredLanguage: language,
      }),
    });
    setSavingSettings(false);
    setSettingsMsg('Business settings saved.');
    await onRefresh();
  };

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchName.trim()) return;
    await authFetch(`/api/businesses/${snapshot.business.id}/branches`, {
      method: 'POST',
      body: JSON.stringify({ name: branchName, address: branchAddress }),
    });
    setBranchName('');
    setBranchAddress('');
    await onRefresh();
  };

  const handleSubmitInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inqName.trim() || !inqPhone.trim()) return;
    setSubmittingInq(true);
    setInqError(null);
    setInqSuccess(null);
    try {
      const res = await authFetch(`/api/businesses/${snapshot.business.id}/subscriptions/inquire`, {
        method: 'POST',
        body: JSON.stringify({
          fullName: inqName,
          phoneNumber: inqPhone,
          planCode: inqPlan,
          message: inqMessage,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to submit inquiry.');
      setInqSuccess(
        `Inquiry received! Contact Team 9803800080 (Founder: Riyaz Chalise) has logged your ${
          inqPlan === 'pro_khata' ? 'Pro Khata (NPR 199/mo)' : 'Business Scale'
        } order.`,
      );
      setInqName('');
      setInqPhone('');
      setInqMessage('');
      await onRefresh();
    } catch (err) {
      setInqError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmittingInq(false);
    }
  };

  const handleDeleteAccount = async () => {
    await authFetch('/api/me/account', { method: 'DELETE' });
    await logOut();
  };

  const whatsappText = encodeURIComponent(
    `Namaste Riyaz ji, I want to activate BolaKhata ${
      inqPlan === 'pro_khata' ? 'Pro Khata (NPR 199/mo)' : 'Business Scale'
    } for ${snapshot.business.name}. Name: ${inqName || 'Owner'}, Phone: ${inqPhone || 'N/A'}.`,
  );

  return (
    <div className="space-y-8">
      {/* Subscription Plans + Direct Order Form */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#14243A]">
              BolaKhata Plans & Subscription Order
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Start free at NPR 0 · Upgrade to Pro Khata with full Voice AI & Billing at NPR 199/month
            </p>
          </div>
          <div className="text-xs font-medium text-[#14243A]">
            Team Support: <strong className="font-mono-tabular">9803800080</strong> · Founder: Riyaz Chalise
          </div>
        </div>

        {/* Plans Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {snapshot.subscriptionPlans.map((plan) => {
            const isCurrent = snapshot.business.subscriptionTier === plan.code;
            const isPro = plan.code === 'pro_khata';
            return (
              <div
                key={plan.id}
                className={`rounded-xl border p-5 flex flex-col justify-between space-y-4 ${
                  isPro
                    ? 'border-[#10B981] bg-[#10B981]/5'
                    : 'border-[#E2E8F0] bg-[#F8FAFC]/60'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-base font-bold text-[#14243A]">
                      {plan.name}
                    </span>
                    {isCurrent && (
                      <span className="text-xs font-semibold text-[#10B981]">Current Plan</span>
                    )}
                  </div>
                  <div className="font-mono-tabular text-2xl font-extrabold text-[#14243A]">
                    NPR {plan.priceNprMonthly}
                    <span className="text-xs font-normal text-slate-500">/month</span>
                  </div>
                  <p className="text-xs text-slate-600">{plan.tagline}</p>
                  <ul className="space-y-1.5 pt-2 text-xs text-slate-700">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {plan.code !== 'free' && (
                  <button
                    type="button"
                    onClick={() => setInqPlan(plan.code as 'pro_khata' | 'business')}
                    className={`w-full py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      inqPlan === plan.code
                        ? 'bg-[#10B981] text-white'
                        : 'bg-[#14243A] text-white hover:bg-[#1E3352]'
                    }`}
                  >
                    {inqPlan === plan.code ? 'Selected for Order Below' : `Order ${plan.name}`}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Order Subscription Form -> Contact Team 9803800080 (Founder: Riyaz Chalise) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4 border-t border-[#E2E8F0]">
          <form onSubmit={handleSubmitInquiry} className="lg:col-span-7 space-y-3">
            <h3 className="font-display text-base font-bold text-[#14243A]">
              Order Subscription & Send Inquiry
            </h3>
            <p className="text-xs text-slate-500">
              Fill in your name and phone number to activate Pro Khata (NPR 199/mo) or Business
              Scale with our team.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={inqName}
                onChange={(e) => setInqName(e.target.value)}
                placeholder="Your Full Name"
                className="px-3.5 py-2.5 text-sm border border-[#E2E8F0] rounded-lg"
              />
              <input
                type="tel"
                required
                value={inqPhone}
                onChange={(e) => setInqPhone(e.target.value)}
                placeholder="Phone Number (e.g. 98...)"
                className="px-3.5 py-2.5 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={inqPlan}
                onChange={(e) => setInqPlan(e.target.value as 'pro_khata' | 'business')}
                className="px-3.5 py-2.5 text-sm border border-[#E2E8F0] rounded-lg bg-white"
              >
                <option value="pro_khata">Pro Khata — NPR 199 / month (Voice + All)</option>
                <option value="business">Business Scale — NPR 499 / month</option>
              </select>
              <input
                type="text"
                value={inqMessage}
                onChange={(e) => setInqMessage(e.target.value)}
                placeholder="Optional note (e.g. number of branches)"
                className="px-3.5 py-2.5 text-sm border border-[#E2E8F0] rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={submittingInq}
              className="px-5 py-2.5 bg-[#10B981] hover:bg-[#0EA572] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              {submittingInq ? 'Sending Inquiry...' : 'Send Subscription Order Inquiry'}
            </button>
            {inqSuccess && <p className="text-xs text-[#10B981] font-medium">{inqSuccess}</p>}
            {inqError && <p className="text-xs text-red-600">{inqError}</p>}
          </form>

          <div className="lg:col-span-5 bg-[#14243A] text-white rounded-xl p-5 flex flex-col justify-between space-y-4">
            <div>
              <div className="text-xs text-slate-300">Direct Activation Desk</div>
              <h4 className="font-display text-lg font-bold mt-1">
                Contact Team · 9803800080
              </h4>
              <p className="text-xs text-slate-300 mt-1">
                Founder: <strong>Riyaz Chalise</strong> · Fast activation via eSewa, Khalti, Fonepay,
                or Bank Transfer.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <a
                href="tel:9803800080"
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#10B981] hover:bg-[#0EA572] text-white text-xs font-semibold rounded-lg"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>Call 9803800080</span>
              </a>
              <a
                href={`https://wa.me/9779803800080?text=${whatsappText}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-lg"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>WhatsApp Team</span>
              </a>
            </div>
            {snapshot.subscriptionInquiries.length > 0 && (
              <div className="text-xs text-slate-300 border-t border-white/10 pt-3">
                Last inquiry: {snapshot.subscriptionInquiries[0].fullName} (
                {snapshot.subscriptionInquiries[0].phoneNumber}) —{' '}
                {snapshot.subscriptionInquiries[0].status}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Business Settings & Branches */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveSettings}
          className="lg:col-span-6 bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4"
        >
          <h3 className="font-display text-base font-bold text-[#14243A]">
            Regional & Business Settings
          </h3>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Business Name</label>
            <input
              type="text"
              value={bizName}
              onChange={(e) => setBizName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Language</label>
              <select
                value={language}
                onChange={(e) => onLanguageChange(e.target.value as AppLanguage)}
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
              >
                <option value="en">English</option>
                <option value="ne">नेपाली (Nepali)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
              >
                <option value="NPR">NPR</option>
                <option value="INR">INR</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">VAT / Tax (%)</label>
              <input
                type="number"
                min="0"
                max="50"
                step="0.1"
                value={taxPercent}
                onChange={(e) => setTaxPercent(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={savingSettings}
            className="px-5 py-2.5 bg-[#14243A] text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            {savingSettings ? 'Saving...' : 'Save Settings'}
          </button>
          {settingsMsg && <p className="text-xs text-[#10B981] font-medium">{settingsMsg}</p>}
        </form>

        {/* Branches & Security Export */}
        <div className="lg:col-span-6 bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5">
          <div>
            <h3 className="font-display text-base font-bold text-[#14243A] flex items-center gap-2">
              <Building className="w-4 h-4" />
              <span>Branches ({snapshot.branches.length})</span>
            </h3>
            <div className="mt-3 space-y-2">
              {snapshot.branches.map((b) => (
                <div
                  key={b.id}
                  className="px-3.5 py-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between text-xs"
                >
                  <span className="font-semibold text-[#14243A]">{b.name}</span>
                  <span className="text-slate-500">{b.isPrimary ? 'Primary' : b.address || 'Branch'}</span>
                </div>
              ))}
            </div>
            <form onSubmit={handleAddBranch} className="mt-3 flex gap-2">
              <input
                type="text"
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                placeholder="New branch name"
                className="flex-1 px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg"
              />
              <input
                type="text"
                value={branchAddress}
                onChange={(e) => setBranchAddress(e.target.value)}
                placeholder="Address"
                className="flex-1 px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg"
              />
              <button
                type="submit"
                className="px-3.5 py-2 bg-[#14243A] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Add
              </button>
            </form>
          </div>

          <div className="pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <a
              href={`/api/businesses/${snapshot.business.id}/export`}
              onClick={async (e) => {
                e.preventDefault();
                const res = await authFetch(`/api/businesses/${snapshot.business.id}/export`);
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `bolkhata-backup-${snapshot.business.id.slice(0, 8)}.json`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#E2E8F0] rounded-lg text-xs font-semibold text-[#14243A] hover:bg-[#F8FAFC]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Full JSON Backup</span>
            </a>

            <button
              type="button"
              onClick={handleDeleteAccount}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-red-200 text-red-700 hover:bg-red-50 rounded-lg text-xs font-semibold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Account</span>
            </button>
          </div>
        </div>
      </div>

      {/* Unified Brand Logo & Separate AI Avatar Kit */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-[#14243A]">
            Brand Identity &amp; AI Avatar Assets
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            One unified BolaKhata brand logo used everywhere across web, favicon, and VAT invoices,
            paired with a dedicated AI assistant avatar.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <BolKhataLogo />
              <div className="text-xs text-slate-500">Official BolaKhata Brand Logo</div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={brandLogoImg}
                download="bolkhata-logo.jpg"
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#14243A] hover:bg-[#1E3352] text-white text-xs font-semibold rounded-lg"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Image</span>
              </a>
              <a
                href="/bolkhata-logo.svg"
                download="bolkhata-logo.svg"
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#E2E8F0] bg-white hover:border-[#14243A] text-[#14243A] text-xs font-semibold rounded-lg"
              >
                <span>SVG</span>
              </a>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <BolKhataAiAvatar size="md" />
              <div>
                <div className="text-xs font-display font-bold text-[#14243A]">
                  BolaKhata AI Avatar
                </div>
                <div className="text-xs text-slate-500">Used in AI Chat &amp; Voice Call</div>
              </div>
            </div>
            <a
              href={aiAvatarImg}
              download="bolkhata-ai-avatar.jpg"
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#E2E8F0] bg-white hover:border-[#14243A] text-[#14243A] text-xs font-semibold rounded-lg shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Avatar</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
