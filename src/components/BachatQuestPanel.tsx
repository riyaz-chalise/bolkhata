import React, { useState } from 'react';
import {
  BatteryCharging,
  Check,
  Copy,
  Flame,
  Gift,
  Share2,
  Trophy,
  Zap,
} from 'lucide-react';
import { formatMoney } from '../lib/i18n';
import {
  computeSafeToSpendBattery,
  computeXpLevel,
} from '../lib/individual-store';
import type { IndividualWorkspaceData } from '../types/individual';

interface SafeToSpendBatteryCardProps {
  data: IndividualWorkspaceData;
  onUpdateMonthlyBudget: (minor: number) => void;
}

export const SafeToSpendBatteryCard: React.FC<SafeToSpendBatteryCardProps> = ({
  data,
  onUpdateMonthlyBudget,
}) => {
  const currency = data.settings.currency || 'NPR';
  const metrics = computeSafeToSpendBattery(data);
  const xpInfo = computeXpLevel(data.settings.xpPoints || 0);
  const streak = data.settings.streakCount || 0;

  const [editing, setEditing] = useState(false);
  const [draftBudget, setDraftBudget] = useState(String(Math.round(metrics.monthlyLimitMinor / 100)));

  const barColor =
    metrics.tone === 'critical'
      ? 'bg-rose-500'
      : metrics.tone === 'caution'
        ? 'bg-amber-400'
        : 'bg-[#10B981]';
  const textTone =
    metrics.tone === 'critical'
      ? 'text-rose-500 dark:text-rose-400'
      : metrics.tone === 'caution'
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-[#10B981]';

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(draftBudget);
    if (Number.isFinite(num) && num > 0) {
      onUpdateMonthlyBudget(Math.round(num * 100));
    }
    setEditing(false);
  };

  return (
    <div className="bg-white dark:bg-[#131020] border border-slate-200 dark:border-white/10 rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
            <BatteryCharging className={`w-4 h-4 ${textTone}`} />
            <span>Daily Safe-to-Spend · {metrics.statusLabel}</span>
          </div>
          <div className="flex items-baseline gap-3">
            <span className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white font-mono-tabular">
              {formatMoney(metrics.dailySafeMinor, currency)}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              left per day · {metrics.daysLeftInMonth} days remaining
            </span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 pt-1">
            {metrics.coachLine}
          </p>
        </div>

        {/* Streak & XP */}
        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="inline-flex items-center gap-1.5 text-sm font-bold text-amber-500">
              <Flame className="w-4 h-4" />
              <span className="font-mono-tabular">{streak} day{streak === 1 ? '' : 's'}</span>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Log streak</div>
          </div>
          <div className="h-8 w-px bg-slate-200 dark:bg-white/10" />
          <div className="text-right">
            <div className="inline-flex items-center gap-1.5 text-sm font-bold text-indigo-500 dark:text-indigo-400">
              <Trophy className="w-4 h-4" />
              <span>Lv.{xpInfo.level} {xpInfo.title}</span>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
              {xpInfo.currentXp} XP
            </div>
          </div>
        </div>
      </div>

      {/* Visual Battery Bar */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <div className="flex-1 h-5 rounded-lg bg-slate-100 dark:bg-white/10 p-1 overflow-hidden">
            <div
              className={`h-full rounded-md transition-all duration-300 ${barColor}`}
              style={{ width: `${metrics.batteryPct}%` }}
            />
          </div>
          <div className="w-1.5 h-3 rounded-r bg-slate-300 dark:bg-white/25" />
          <span className={`font-mono-tabular text-sm font-bold min-w-[44px] text-right ${textTone}`}>
            {metrics.batteryPct}%
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-mono-tabular">
            Spent today: {formatMoney(metrics.todaySpentMinor, currency)} · Month: {formatMoney(metrics.monthSpentMinor, currency)} / {formatMoney(metrics.monthlyLimitMinor, currency)}
          </span>
          {editing ? (
            <form onSubmit={handleSave} className="inline-flex items-center gap-2">
              <input
                type="number"
                min="100"
                value={draftBudget}
                onChange={(e) => setDraftBudget(e.target.value)}
                className="w-24 px-2 py-1 text-xs font-mono-tabular rounded-lg border border-slate-300 dark:border-white/20 bg-white dark:bg-[#0B0914] text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="px-2.5 py-1 text-xs font-semibold bg-[#10B981] text-white dark:text-[#0B0914] rounded-lg cursor-pointer"
              >
                Save
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setDraftBudget(String(Math.round(metrics.monthlyLimitMinor / 100)));
                setEditing(true);
              }}
              className="text-xs font-semibold text-slate-700 dark:text-slate-200 hover:underline cursor-pointer"
            >
              Adjust monthly limit
            </button>
          )}
        </div>
      </div>

      {/* XP Mini Progress */}
      <div className="flex items-center gap-3 pt-1">
        <Zap className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400 shrink-0" />
        <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
          <div
            className="h-full bg-indigo-500 rounded-full transition-all duration-300"
            style={{ width: `${xpInfo.progressPct}%` }}
          />
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular whitespace-nowrap">
          {xpInfo.currentXp}/{xpInfo.nextLevelXp} XP
        </span>
      </div>
    </div>
  );
};

interface SquadRewardsPanelProps {
  data: IndividualWorkspaceData;
  onToast: (msg: string) => void;
}

export const SquadRewardsPanel: React.FC<SquadRewardsPanelProps> = ({ data, onToast }) => {
  const [copied, setCopied] = useState(false);
  const referralCode = data.settings.referralCode || 'BOLASQUAD';
  const voiceLogs = data.settings.voiceLogsCount || 0;
  const xpInfo = computeXpLevel(data.settings.xpPoints || 0);
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://bolakhata.app';
  const inviteUrl = `${origin}/r/${referralCode}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      onToast('Invite link copied! Share it with your squad.');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onToast('Copy failed.');
    }
  };

  const handleShare = async () => {
    const text = `Join my squad on BolaKhata for voice momo/futsal splits & funny QR reminders! Use my invite link to earn +50 Bonus AI Voice Credits after 3 voice logs:\n${inviteUrl}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Join my BolaKhata Squad', text, url: inviteUrl });
        return;
      } catch {
        // fallback to copy
      }
    }
    handleCopy();
  };

  const missionProgress = Math.min(3, voiceLogs);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          Squad Rewards &amp; Bachat Quest
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Invite friends, log your streak, and earn +50 Bonus AI Voice Credits plus exclusive roast themes.
        </p>
      </div>

      {/* Referral Invite Card */}
      <div className="bg-white dark:bg-[#131020] border border-slate-200 dark:border-white/10 rounded-2xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#10B981]">
              <Gift className="w-4 h-4" />
              <span>Dual-Sided Reward</span>
            </div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Give +50 Voice Credits, Get +50 Voice Credits
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl">
              When a friend joins through your invite link, Split Link, or Roast Card and logs 3 voice entries, you both earn +50 bonus AI voice credits.
            </p>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-500 dark:text-slate-400">Your Bonus Credits</div>
            <div className="font-display text-3xl font-bold font-mono-tabular text-[#10B981]">
              +{data.settings.bonusAiCredits || 0}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[220px] px-4 py-3 rounded-xl bg-slate-100 dark:bg-[#0B0914] border border-slate-200 dark:border-white/10 font-mono-tabular text-xs sm:text-sm text-slate-800 dark:text-slate-200 truncate">
            {inviteUrl}
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-2 px-4 py-3 bg-slate-900 dark:bg-white/10 text-white text-xs font-semibold rounded-xl cursor-pointer hover:opacity-90"
          >
            {copied ? <Check className="w-4 h-4 text-[#10B981]" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Copied' : 'Copy Link'}</span>
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-2 px-5 py-3 bg-[#10B981] text-white dark:text-[#0B0914] text-xs font-bold rounded-xl cursor-pointer hover:bg-[#0EA572]"
          >
            <Share2 className="w-4 h-4" />
            <span>Invite Squad</span>
          </button>
        </div>

        {data.settings.referredBy && (
          <div className="text-xs text-indigo-600 dark:text-indigo-400">
            Joined via invite code <strong className="font-mono-tabular">{data.settings.referredBy}</strong> — complete 3 voice logs ({missionProgress}/3) to qualify your reward.
          </div>
        )}
      </div>

      {/* Quests Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#131020] border border-slate-200 dark:border-white/10 rounded-2xl p-5 space-y-2">
          <div className="text-xs text-slate-500 dark:text-slate-400">Current Rank</div>
          <div className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Lv.{xpInfo.level} · {xpInfo.title}
          </div>
          <div className="h-2 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
            <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${xpInfo.progressPct}%` }} />
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            {xpInfo.currentXp} / {xpInfo.nextLevelXp} XP to next rank
          </div>
        </div>

        <div className="bg-white dark:bg-[#131020] border border-slate-200 dark:border-white/10 rounded-2xl p-5 space-y-2">
          <div className="text-xs text-slate-500 dark:text-slate-400">Voice Starter Quest</div>
          <div className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Log 3 Voice Entries
          </div>
          <div className="h-2 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full bg-[#10B981] rounded-full"
              style={{ width: `${Math.round((missionProgress / 3) * 100)}%` }}
            />
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            {missionProgress} / 3 voice logs completed
          </div>
        </div>

        <div className="bg-white dark:bg-[#131020] border border-slate-200 dark:border-white/10 rounded-2xl p-5 space-y-2">
          <div className="text-xs text-slate-500 dark:text-slate-400">Logging Streak</div>
          <div className="font-display text-lg font-bold text-amber-500 flex items-center gap-2">
            <Flame className="w-5 h-5" />
            <span className="font-mono-tabular">{data.settings.streakCount || 0} days</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Log one expense, split, or udharo each day to earn +15 XP and keep your streak alive.
          </p>
        </div>
      </div>

      {/* Campus / Shop Ambassador Info */}
      <div className="bg-white dark:bg-[#131020] border border-slate-200 dark:border-white/10 rounded-2xl p-6 space-y-2">
        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
          Unlockable Themes &amp; Ambassador Perks
        </h3>
        <ul className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
          <li>· Share a QR Roast Card or Group Split Link to credit invites automatically.</li>
          <li>· Refer 5 active friends in your college hostel or market to unlock a free month of Pro Khata (NPR 199 value).</li>
          <li>· Keep logging to climb from Chiya Rookie to Crorepati Boss.</li>
        </ul>
      </div>
    </div>
  );
};
