import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Check,
  Copy,
  Link2,
  Plus,
  QrCode,
  Search,
  Split,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatMoney } from '../lib/i18n';
import {
  buildUdharoReminderMessage,
  computeFriendSummaries,
  createId,
  FRIEND_EMOJI_OPTIONS,
  getTodayIso,
  PAYMENT_METHOD_LABELS,
  ROOMMATE_SPLIT_PRESETS,
  toMinor,
} from '../lib/individual-store';
import type {
  BillSplitParticipant,
  FriendContact,
  FriendRelation,
  IndividualWorkspaceData,
  PaymentMethod,
  UdharoEntry,
  UdharoType,
} from '../types/individual';

interface FriendsUdharoPanelProps {
  data: IndividualWorkspaceData;
  onChange: (next: IndividualWorkspaceData) => void;
  onToast: (msg: string) => void;
  onOpenRoastCard?: (friendId: string) => void;
}

const RELATION_LABELS: Record<FriendRelation, string> = {
  friend: 'Friend',
  roommate: 'Roommate',
  family: 'Family',
  colleague: 'Colleague',
  other: 'Other',
};

const UDHARO_TYPE_META: Record<
  UdharoType,
  { label: string; short: string; colorClass: string }
> = {
  lent: { label: 'You Gave (Lent)', short: 'Gave', colorClass: 'text-[#10B981]' },
  borrowed: { label: 'You Borrowed', short: 'Borrowed', colorClass: 'text-red-600' },
  returned_in: { label: 'They Returned', short: 'Received', colorClass: 'text-[#14243A]' },
  returned_out: { label: 'You Repaid', short: 'Repaid', colorClass: 'text-[#10B981]' },
};

export const FriendsUdharoPanel: React.FC<FriendsUdharoPanelProps> = ({
  data,
  onChange,
  onToast,
  onOpenRoastCard,
}) => {
  const currency = data.settings.currency;
  const lang = data.settings.language;

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'leni' | 'deni' | 'settled' | 'overdue'>('all');
  const [showAddFriend, setShowAddFriend] = useState(false);
  const [selectedFriendId, setSelectedFriendId] = useState<string | null>(null);
  const [entryModalFriendId, setEntryModalFriendId] = useState<string | null>(null);

  // Add friend form
  const [fName, setFName] = useState('');
  const [fPhone, setFPhone] = useState('');
  const [fRelation, setFRelation] = useState<FriendRelation>('friend');
  const [fEmoji, setFEmoji] = useState(FRIEND_EMOJI_OPTIONS[0]);
  const [fNote, setFNote] = useState('');

  // Udharo entry form
  const [uType, setUType] = useState<UdharoType>('lent');
  const [uAmount, setUAmount] = useState('');
  const [uMethod, setUMethod] = useState<PaymentMethod>('cash');
  const [uDate, setUDate] = useState(getTodayIso());
  const [uDueDate, setUDueDate] = useState('');
  const [uNote, setUNote] = useState('');

  const summaries = useMemo(() => computeFriendSummaries(data), [data]);

  const totalLeniMinor = summaries
    .filter((s) => s.balanceMinor > 0)
    .reduce((acc, s) => acc + s.balanceMinor, 0);
  const totalDeniMinor = summaries
    .filter((s) => s.balanceMinor < 0)
    .reduce((acc, s) => acc + Math.abs(s.balanceMinor), 0);
  const netMinor = totalLeniMinor - totalDeniMinor;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summaries.filter((s) => {
      if (q && !s.friend.name.toLowerCase().includes(q) && !s.friend.phone.toLowerCase().includes(q)) {
        return false;
      }
      if (filter === 'leni') return s.balanceMinor > 0;
      if (filter === 'deni') return s.balanceMinor < 0;
      if (filter === 'settled') return s.balanceMinor === 0;
      if (filter === 'overdue') return Boolean(s.overdueDueDate);
      return true;
    });
  }, [summaries, search, filter]);

  const selectedSummary = summaries.find((s) => s.friend.id === selectedFriendId) ?? null;

  const handleAddFriend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fName.trim()) return;
    const friend: FriendContact = {
      id: createId('fr'),
      name: fName.trim(),
      phone: fPhone.trim(),
      relation: fRelation,
      emojiAvatar: fEmoji,
      note: fNote.trim(),
      lastReminderAt: null,
      createdAt: new Date().toISOString(),
    };
    onChange({ ...data, friends: [friend, ...data.friends] });
    setFName('');
    setFPhone('');
    setFRelation('friend');
    setFEmoji(FRIEND_EMOJI_OPTIONS[0]);
    setFNote('');
    setShowAddFriend(false);
    onToast(`Added ${friend.name} to Friends Udharo.`);
  };

  const openEntryModal = (friendId: string, presetType: UdharoType = 'lent', presetMajor?: number) => {
    setEntryModalFriendId(friendId);
    setUType(presetType);
    setUAmount(presetMajor && presetMajor > 0 ? String(presetMajor.toFixed(2)) : '');
    setUMethod('cash');
    setUDate(getTodayIso());
    setUDueDate('');
    setUNote('');
  };

  const handleSaveEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!entryModalFriendId) return;
    const minor = toMinor(parseFloat(uAmount));
    if (minor <= 0) return;

    const entry: UdharoEntry = {
      id: createId('udh'),
      friendId: entryModalFriendId,
      type: uType,
      amountMinor: minor,
      method: uMethod,
      date: uDate || getTodayIso(),
      dueDate: uDueDate,
      note: uNote.trim(),
      splitId: null,
      createdAt: new Date().toISOString(),
    };
    onChange({ ...data, udharoEntries: [entry, ...data.udharoEntries] });
    setEntryModalFriendId(null);
    onToast(`${UDHARO_TYPE_META[uType].short} ${formatMoney(minor, currency)} recorded.`);
  };

  const handleSettleUp = (friendId: string, balanceMinor: number) => {
    if (balanceMinor === 0) return;
    const settleType: UdharoType = balanceMinor > 0 ? 'returned_in' : 'returned_out';
    const entry: UdharoEntry = {
      id: createId('udh'),
      friendId,
      type: settleType,
      amountMinor: Math.abs(balanceMinor),
      method: 'cash',
      date: getTodayIso(),
      dueDate: '',
      note: 'Full settlement',
      splitId: null,
      createdAt: new Date().toISOString(),
    };
    onChange({ ...data, udharoEntries: [entry, ...data.udharoEntries] });
    onToast(`Settled ${formatMoney(Math.abs(balanceMinor), currency)}.`);
  };

  const handleDeleteEntry = (entryId: string) => {
    onChange({
      ...data,
      udharoEntries: data.udharoEntries.filter((e) => e.id !== entryId),
    });
    onToast('Udharo entry removed.');
  };

  const handleDeleteFriend = (friendId: string) => {
    const target = data.friends.find((f) => f.id === friendId);
    onChange({
      ...data,
      friends: data.friends.filter((f) => f.id !== friendId),
      udharoEntries: data.udharoEntries.filter((e) => e.friendId !== friendId),
    });
    if (selectedFriendId === friendId) setSelectedFriendId(null);
    onToast(`Removed ${target?.name ?? 'friend'} and their udharo history.`);
  };

  const handleCopyReminder = async (friend: FriendContact, balanceMinor: number, modeLang: 'en' | 'ne') => {
    const msg = buildUdharoReminderMessage(friend, balanceMinor, currency, modeLang);
    try {
      await navigator.clipboard.writeText(msg);
      onChange({
        ...data,
        friends: data.friends.map((f) =>
          f.id === friend.id ? { ...f, lastReminderAt: new Date().toISOString() } : f,
        ),
      });
      onToast(`${modeLang === 'ne' ? 'Nepali' : 'English'} reminder copied for ${friend.name}.`);
    } catch {
      onToast('Could not access clipboard. Select and copy manually.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#14243A]">
            {lang === 'ne' ? 'साथीभाइ उधारो (लेनी / देनी)' : 'Friends Udharo (Leni / Deni)'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Track money lent, borrowed, returned, due dates, full statements &amp; polite reminders.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddFriend((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#14243A] hover:bg-[#1E3352] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
        >
          <UserPlus className="w-3.5 h-3.5 text-[#10B981]" />
          <span>Add Friend</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-1">
          <div className="text-xs font-medium text-slate-500">Friends Owe You (Leni)</div>
          <div className="font-mono-tabular text-xl font-bold text-[#10B981]">
            {formatMoney(totalLeniMinor, currency)}
          </div>
          <div className="text-[11px] text-slate-400">
            {summaries.filter((s) => s.balanceMinor > 0).length} friend(s) pending
          </div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-1">
          <div className="text-xs font-medium text-slate-500">You Owe Friends (Deni)</div>
          <div className="font-mono-tabular text-xl font-bold text-red-600">
            {formatMoney(totalDeniMinor, currency)}
          </div>
          <div className="text-[11px] text-slate-400">
            {summaries.filter((s) => s.balanceMinor < 0).length} friend(s) to repay
          </div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-1">
          <div className="text-xs font-medium text-slate-500">Net Udharo Position</div>
          <div
            className={`font-mono-tabular text-xl font-bold ${
              netMinor >= 0 ? 'text-[#14243A]' : 'text-red-600'
            }`}
          >
            {netMinor >= 0 ? '+' : ''}
            {formatMoney(netMinor, currency)}
          </div>
          <div className="text-[11px] text-slate-400">
            {summaries.length} total contacts tracked
          </div>
        </div>
      </div>

      {/* Inline Add Friend Form */}
      {showAddFriend && (
        <form
          onSubmit={handleAddFriend}
          className="bg-white border border-[#10B981]/50 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
        >
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Friend Name *
            </label>
            <input
              type="text"
              required
              value={fName}
              onChange={(e) => setFName(e.target.value)}
              placeholder="e.g. Ram, Sita, Aarav"
              className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Phone (optional)
            </label>
            <input
              type="tel"
              value={fPhone}
              onChange={(e) => setFPhone(e.target.value)}
              placeholder="98XXXXXXXX"
              className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Relation</label>
            <select
              value={fRelation}
              onChange={(e) => setFRelation(e.target.value as FriendRelation)}
              className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg bg-white"
            >
              {Object.entries(RELATION_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Note</label>
            <input
              type="text"
              value={fNote}
              onChange={(e) => setFNote(e.target.value)}
              placeholder="e.g. Hostel roommate"
              className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-5 flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] font-semibold text-slate-500 mr-1">Avatar:</span>
            {FRIEND_EMOJI_OPTIONS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setFEmoji(em)}
                className={`w-8 h-8 rounded-lg text-sm flex items-center justify-center cursor-pointer border transition-colors ${
                  fEmoji === em
                    ? 'border-[#10B981] bg-[#10B981]/15'
                    : 'border-[#E2E8F0] hover:bg-slate-50'
                }`}
              >
                {em}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 px-4 py-2 bg-[#10B981] hover:bg-[#0EA572] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setShowAddFriend(false)}
              className="px-3 py-2 border border-[#E2E8F0] text-slate-600 text-xs rounded-lg cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search friend name or phone..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#E2E8F0] rounded-lg"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-[#E2E8F0] rounded-lg">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'leni', label: 'They Owe' },
              { id: 'deni', label: 'You Owe' },
              { id: 'overdue', label: 'Overdue' },
              { id: 'settled', label: 'Settled' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'bg-[#14243A] text-white'
                  : 'text-slate-600 hover:bg-[#F8FAFC]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Friends List */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center space-y-3">
          <p className="text-sm font-medium text-[#14243A]">
            {data.friends.length === 0
              ? 'No friends added yet.'
              : 'No matching friends for this filter.'}
          </p>
          <p className="text-xs text-slate-500">
            Add friends, roommates, or family to record udharo, track due dates, and send reminders.
          </p>
          {data.friends.length === 0 && (
            <button
              type="button"
              onClick={() => setShowAddFriend(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#10B981] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add First Friend</span>
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0] overflow-hidden">
          {filtered.map((s) => (
            <div
              key={s.friend.id}
              className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#F8FAFC]/70 transition-colors"
            >
              <button
                type="button"
                onClick={() => setSelectedFriendId(s.friend.id)}
                className="text-left flex items-center gap-3.5 min-w-0 flex-1 cursor-pointer"
              >
                <div className="w-10 h-10 rounded-lg bg-[#14243A] text-white font-display font-bold text-base flex items-center justify-center shrink-0">
                  {s.friend.emojiAvatar || s.friend.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm font-bold text-[#14243A] truncate">
                      {s.friend.name}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {RELATION_LABELS[s.friend.relation]}
                    </span>
                    {s.overdueDueDate && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600">
                        <AlertCircle className="w-3 h-3" />
                        Due {s.overdueDueDate}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-3">
                    {s.friend.phone && <span className="font-mono-tabular">{s.friend.phone}</span>}
                    <span>{s.entries.length} entries</span>
                    <span>Last: {s.lastActivityDate}</span>
                  </div>
                </div>
              </button>

              <div className="flex flex-wrap items-center gap-2.5 lg:justify-end">
                <div className="text-right min-w-[130px] mr-1">
                  <div
                    className={`font-mono-tabular text-sm font-bold ${
                      s.balanceMinor > 0
                        ? 'text-[#10B981]'
                        : s.balanceMinor < 0
                          ? 'text-red-600'
                          : 'text-slate-400'
                    }`}
                  >
                    {s.balanceMinor === 0
                      ? 'Settled'
                      : formatMoney(Math.abs(s.balanceMinor), currency)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {s.balanceMinor > 0
                      ? 'They owe you'
                      : s.balanceMinor < 0
                        ? 'You owe them'
                        : 'All clear'}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openEntryModal(s.friend.id, 'lent')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold border border-[#E2E8F0] rounded-lg hover:border-[#10B981] text-[#14243A] cursor-pointer"
                >
                  <ArrowUpRight className="w-3 h-3 text-[#10B981]" />
                  Gave
                </button>
                <button
                  type="button"
                  onClick={() => openEntryModal(s.friend.id, 'borrowed')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold border border-[#E2E8F0] rounded-lg hover:border-red-400 text-[#14243A] cursor-pointer"
                >
                  <ArrowDownLeft className="w-3 h-3 text-red-600" />
                  Took
                </button>
                {s.balanceMinor !== 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSettleUp(s.friend.id, s.balanceMinor)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-[#10B981] text-white rounded-lg hover:bg-[#0EA572] cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      Settle
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyReminder(s.friend, s.balanceMinor, lang)}
                      title="Copy WhatsApp/SMS reminder"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold border border-[#E2E8F0] rounded-lg hover:bg-[#F8FAFC] text-slate-600 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      Remind
                    </button>
                    {s.balanceMinor > 0 && onOpenRoastCard && (
                      <button
                        type="button"
                        onClick={() => onOpenRoastCard(s.friend.id)}
                        title="Generate funny QR reminder card"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-[#14243A] text-white rounded-lg hover:bg-[#1E3352] cursor-pointer"
                      >
                        <QrCode className="w-3 h-3 text-[#10B981]" />
                        Roast Card
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Entry Modal */}
      {entryModalFriendId && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEntry}
            className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#14243A]">
                Record Udharo ·{' '}
                {data.friends.find((f) => f.id === entryModalFriendId)?.name ?? 'Friend'}
              </h2>
              <button
                type="button"
                onClick={() => setEntryModalFriendId(null)}
                className="p-1 text-slate-400 hover:text-[#14243A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(['lent', 'borrowed', 'returned_in', 'returned_out'] as UdharoType[]).map((tKey) => (
                <button
                  type="button"
                  key={tKey}
                  onClick={() => setUType(tKey)}
                  className={`px-3 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                    uType === tKey
                      ? 'bg-[#14243A] text-white border-[#14243A]'
                      : 'bg-white text-slate-600 border-[#E2E8F0]'
                  }`}
                >
                  {UDHARO_TYPE_META[tKey].label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Amount ({currency}) *
                </label>
                <input
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  value={uAmount}
                  onChange={(e) => setUAmount(e.target.value)}
                  placeholder="500.00"
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Wallet / Method
                </label>
                <select
                  value={uMethod}
                  onChange={(e) => setUMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg bg-white"
                >
                  {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Date</label>
                <input
                  type="date"
                  value={uDate}
                  onChange={(e) => setUDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Due Date (optional)
                </label>
                <input
                  type="date"
                  value={uDueDate}
                  onChange={(e) => setUDueDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Note</label>
              <input
                type="text"
                value={uNote}
                onChange={(e) => setUNote(e.target.value)}
                placeholder="e.g. Lunch money, urgent loan"
                className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEntryModalFriendId(null)}
                className="px-4 py-2 text-xs font-medium border border-[#E2E8F0] rounded-lg text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold bg-[#10B981] hover:bg-[#0EA572] text-white rounded-lg cursor-pointer"
              >
                Save Entry
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Friend Statement Modal */}
      {selectedSummary && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-xl max-h-[85vh] bg-white border border-[#E2E8F0] rounded-2xl flex flex-col overflow-hidden">
            <div className="p-5 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#14243A]">
                  {selectedSummary.friend.name} — Udharo Statement
                </h2>
                <div className="text-xs text-slate-500 mt-0.5">
                  {RELATION_LABELS[selectedSummary.friend.relation]}
                  {selectedSummary.friend.phone ? ` · ${selectedSummary.friend.phone}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFriendId(null)}
                className="p-1.5 text-slate-400 hover:text-[#14243A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-[11px] text-slate-500">Current Net Balance</div>
                <div
                  className={`font-mono-tabular text-lg font-bold ${
                    selectedSummary.balanceMinor > 0
                      ? 'text-[#10B981]'
                      : selectedSummary.balanceMinor < 0
                        ? 'text-red-600'
                        : 'text-[#14243A]'
                  }`}
                >
                  {selectedSummary.balanceMinor === 0
                    ? 'Settled (0.00)'
                    : `${formatMoney(Math.abs(selectedSummary.balanceMinor), currency)} ${
                        selectedSummary.balanceMinor > 0 ? '(They owe you)' : '(You owe them)'
                      }`}
                </div>
              </div>
              {selectedSummary.balanceMinor !== 0 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyReminder(
                        selectedSummary.friend,
                        selectedSummary.balanceMinor,
                        'en',
                      )
                    }
                    className="px-2.5 py-1.5 text-[11px] font-semibold bg-white border border-[#E2E8F0] rounded-lg text-[#14243A] cursor-pointer"
                  >
                    Copy EN
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyReminder(
                        selectedSummary.friend,
                        selectedSummary.balanceMinor,
                        'ne',
                      )
                    }
                    className="px-2.5 py-1.5 text-[11px] font-semibold bg-white border border-[#E2E8F0] rounded-lg text-[#14243A] cursor-pointer"
                  >
                    Copy नेपाली
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#E2E8F0]">
              {selectedSummary.entries.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No udharo entries yet for {selectedSummary.friend.name}.
                </div>
              ) : (
                selectedSummary.entries.map((entry) => (
                  <div key={entry.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#14243A]">
                        <span className={UDHARO_TYPE_META[entry.type].colorClass}>
                          {UDHARO_TYPE_META[entry.type].label}
                        </span>
                        <span className="text-slate-400 font-normal">
                          · {PAYMENT_METHOD_LABELS[entry.method]}
                        </span>
                        {entry.splitId && (
                          <span className="text-[11px] text-slate-400 font-normal">
                            · Bill Split
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                        <span className="font-mono-tabular">{entry.date}</span>
                        {entry.dueDate && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-amber-700">
                            <Calendar className="w-3 h-3" />
                            Due {entry.dueDate}
                          </span>
                        )}
                        {entry.note && <span className="truncate max-w-[240px]">{entry.note}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`font-mono-tabular text-xs font-bold ${
                          UDHARO_TYPE_META[entry.type].colorClass
                        }`}
                      >
                        {formatMoney(entry.amountMinor, currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteEntry(entry.id)}
                        title="Delete entry"
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="p-4 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleDeleteFriend(selectedSummary.friend.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Friend
              </button>
              <button
                type="button"
                onClick={() => openEntryModal(selectedSummary.friend.id, 'lent')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#14243A] text-white rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Entry
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface BillSplitPanelProps {
  data: IndividualWorkspaceData;
  onChange: (next: IndividualWorkspaceData) => void;
  onToast: (msg: string) => void;
}

export const BillSplitPanel: React.FC<BillSplitPanelProps> = ({ data, onChange, onToast }) => {
  const currency = data.settings.currency;
  const [title, setTitle] = useState('');
  const [total, setTotal] = useState('');
  const [paidById, setPaidById] = useState('me');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [date, setDate] = useState(getTodayIso());
  const [note, setNote] = useState('');
  const [sharingId, setSharingId] = useState<string | null>(null);

  const handleShareSplitLink = async (splitId: string) => {
    const s = data.splits.find((item) => item.id === splitId);
    if (!s) return;
    if (s.publicSlug) {
      const url = `${window.location.origin}/split/${s.publicSlug}`;
      try {
        await navigator.clipboard.writeText(url);
        onToast('Public split link copied! No app needed for friends.');
      } catch {
        onToast(`Share link: ${url}`);
      }
      return;
    }
    setSharingId(splitId);
    try {
      const paidByName =
        s.paidById === 'me'
          ? data.settings.displayName || 'Me'
          : data.friends.find((f) => f.id === s.paidById)?.name ?? 'Friend';
      const res = await authFetch('/api/splits', {
        method: 'POST',
        body: JSON.stringify({
          title: s.title,
          currency,
          totalMinor: s.totalMinor,
          paidByName,
          paymentHandle: data.settings.paymentHandle || '',
          qrImageDataUrl: data.settings.qrImageDataUrl || '',
          date: s.date,
          note: s.note,
          referralCode: data.settings.referralCode || '',
          participants: s.participants.map((p) => ({
            id: p.id,
            name: p.name,
            shareMinor: p.shareMinor,
            paid: p.id === s.paidById,
          })),
        }),
      });
      const body = await res.json();
      if (!res.ok || !body?.slug) {
        throw new Error(body?.error || 'Could not create public split link.');
      }
      const slug = String(body.slug);
      onChange({
        ...data,
        splits: data.splits.map((item) => (item.id === splitId ? { ...item, publicSlug: slug } : item)),
      });
      const url = `${window.location.origin}/split/${slug}`;
      try {
        await navigator.clipboard.writeText(url);
        onToast('Public link created & copied! Share it on WhatsApp/Viber.');
      } catch {
        onToast(`Public link ready: ${url}`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Sign in required to create public links.');
    } finally {
      setSharingId(null);
    }
  };

  const toggleFriend = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleCreateSplit = (e: React.FormEvent) => {
    e.preventDefault();
    const totalMinor = toMinor(parseFloat(total));
    if (!title.trim() || totalMinor <= 0 || selectedIds.length === 0) return;

    const allParticipantIds = ['me', ...selectedIds];
    const count = allParticipantIds.length;
    const baseShare = Math.floor(totalMinor / count);
    const remainder = totalMinor - baseShare * count;

    const participants: BillSplitParticipant[] = allParticipantIds.map((pid, idx) => ({
      id: pid,
      name: pid === 'me' ? 'You' : data.friends.find((f) => f.id === pid)?.name ?? 'Friend',
      shareMinor: baseShare + (idx === 0 ? remainder : 0),
    }));

    const splitId = createId('spl');
    const newEntries: UdharoEntry[] = [];

    if (paidById === 'me') {
      for (const p of participants) {
        if (p.id === 'me') continue;
        newEntries.push({
          id: createId('udh'),
          friendId: p.id,
          type: 'lent',
          amountMinor: p.shareMinor,
          method: 'cash',
          date,
          dueDate: '',
          note: `Split: ${title.trim()}`,
          splitId,
          createdAt: new Date().toISOString(),
        });
      }
    } else {
      const myShare = participants.find((p) => p.id === 'me')?.shareMinor ?? 0;
      if (myShare > 0) {
        newEntries.push({
          id: createId('udh'),
          friendId: paidById,
          type: 'borrowed',
          amountMinor: myShare,
          method: 'cash',
          date,
          dueDate: '',
          note: `Split: ${title.trim()}`,
          splitId,
          createdAt: new Date().toISOString(),
        });
      }
    }

    onChange({
      ...data,
      splits: [
        {
          id: splitId,
          title: title.trim(),
          totalMinor,
          paidById,
          splitType: 'equal',
          participants,
          date,
          note: note.trim(),
          createdAt: new Date().toISOString(),
        },
        ...data.splits,
      ],
      udharoEntries: [...newEntries, ...data.udharoEntries],
    });
    setTitle('');
    setTotal('');
    setPaidById('me');
    setSelectedIds([]);
    setNote('');
    onToast('Bill split saved & Friends Udharo updated.');
  };

  const handleDeleteSplit = (splitId: string) => {
    onChange({
      ...data,
      splits: data.splits.filter((s) => s.id !== splitId),
      udharoEntries: data.udharoEntries.filter((e) => e.splitId !== splitId),
    });
    onToast('Split removed along with its udharo entries.');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#14243A]">Bill Split</h1>
        <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
          Split dinner, trips, room rent, or groceries equally with friends — auto-syncs to Udharo.
        </p>
      </div>

      <div className="space-y-3">
        <div className="text-xs font-semibold text-slate-600">
          Quick Roommate &amp; Squad Presets
        </div>
        <div className="flex flex-wrap gap-2">
          {ROOMMATE_SPLIT_PRESETS.map((preset) => (
            <button
              key={preset.title}
              type="button"
              onClick={() => {
                setTitle(preset.title);
                setTotal(String(preset.suggestedMajor));
              }}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-[#E2E8F0] hover:border-[#10B981] text-[#14243A] cursor-pointer transition-colors"
            >
              {preset.emoji} {preset.title} · {preset.suggestedMajor}
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={handleCreateSplit}
        className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Expense Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Dinner at Thamel"
              className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Total Amount ({currency}) *
            </label>
            <input
              type="number"
              required
              min="0.01"
              step="0.01"
              value={total}
              onChange={(e) => setTotal(e.target.value)}
              placeholder="1500.00"
              className="w-full px-3 py-2 text-xs font-mono-tabular border border-[#E2E8F0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Paid By</label>
            <select
              value={paidById}
              onChange={(e) => setPaidById(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg bg-white"
            >
              <option value="me">You paid</option>
              {data.friends.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} paid
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-[11px] font-semibold text-slate-600">
            Select Friends to Split With (includes You automatically)
          </label>
          {data.friends.length === 0 ? (
            <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
              Add at least one friend inside <strong>Friends Udharo</strong> first to split a bill.
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {data.friends.map((f) => {
                const active = selectedIds.includes(f.id);
                return (
                  <button
                    type="button"
                    key={f.id}
                    onClick={() => toggleFriend(f.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                      active
                        ? 'bg-[#14243A] text-white border-[#14243A]'
                        : 'bg-white text-slate-600 border-[#E2E8F0] hover:border-slate-300'
                    }`}
                  >
                    {f.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {selectedIds.length > 0 && parseFloat(total) > 0 && (
          <div className="text-xs text-slate-600 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-4 py-2.5">
            Each person’s equal share ({selectedIds.length + 1} people):{' '}
            <strong className="font-mono-tabular text-[#14243A]">
              {formatMoney(Math.floor(toMinor(parseFloat(total)) / (selectedIds.length + 1)), currency)}
            </strong>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note (location, receipt info...)"
            className="flex-1 min-w-[200px] px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg"
          />
          <button
            type="submit"
            disabled={selectedIds.length === 0 || !title.trim() || !(parseFloat(total) > 0)}
            className="inline-flex items-center gap-2 px-5 py-2 bg-[#10B981] hover:bg-[#0EA572] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
          >
            <Split className="w-3.5 h-3.5" />
            <span>Split &amp; Sync Udharo</span>
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {data.splits.length === 0 ? (
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 text-center text-xs text-slate-500">
            No bill splits recorded yet.
          </div>
        ) : (
          data.splits.map((s) => (
            <div
              key={s.id}
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="font-display text-sm font-bold text-[#14243A]">{s.title}</div>
                <div className="text-xs text-slate-500">
                  {s.date} · Paid by{' '}
                  <strong className="text-[#14243A]">
                    {s.paidById === 'me'
                      ? 'You'
                      : data.friends.find((f) => f.id === s.paidById)?.name ?? 'Friend'}
                  </strong>{' '}
                  · {s.participants.length} people
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600">
                  {s.participants.map((p) => (
                    <span key={p.id} className="font-mono-tabular">
                      {p.name}: {formatMoney(p.shareMinor, currency)}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono-tabular text-sm font-bold text-[#14243A]">
                  {formatMoney(s.totalMinor, currency)}
                </span>
                <button
                  type="button"
                  disabled={sharingId === s.id}
                  onClick={() => void handleShareSplitLink(s.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold bg-[#10B981] hover:bg-[#0EA572] text-white rounded-lg cursor-pointer disabled:opacity-50"
                  title="Generate a no-app-needed share link"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>
                    {sharingId === s.id
                      ? 'Creating…'
                      : s.publicSlug
                        ? 'Copy Link'
                        : 'Share Link'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSplit(s.id)}
                  className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                  title="Delete split"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
