import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Copy, QrCode, Users } from 'lucide-react';
import { formatMoney } from '../lib/i18n';
import { setPendingAppMode, setPendingReferralCode } from '../lib/individual-store';
import { BolKhataLogo } from './BolKhataLogo';

interface PublicSplitParticipant {
  id: string;
  name: string;
  shareMinor: number;
  paid: boolean;
}

interface PublicSplitPayload {
  slug: string;
  title: string;
  currency: string;
  totalMinor: number;
  paidByName: string;
  paymentHandle: string;
  qrImageDataUrl: string;
  date: string;
  note: string;
  referralCode: string;
  participants: PublicSplitParticipant[];
}

interface PublicSplitViewProps {
  slug: string;
  onJoinApp: () => void;
}

export const PublicSplitView: React.FC<PublicSplitViewProps> = ({ slug, onJoinApp }) => {
  const [split, setSplit] = useState<PublicSplitPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/splits/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error || 'Could not load split.');
        return body.split as PublicSplitPayload;
      })
      .then((data) => {
        if (!active) return;
        setSplit(data);
        if (data.referralCode) {
          setPendingReferralCode(data.referralCode);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Split link unavailable.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const handleTogglePaid = async (participant: PublicSplitParticipant) => {
    if (!split) return;
    setUpdatingId(participant.id);
    try {
      const res = await fetch(`/api/splits/${encodeURIComponent(slug)}/mark-paid`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ participantId: participant.id, paid: !participant.paid }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error || 'Failed to update.');
      setSplit(body.split as PublicSplitPayload);
    } catch {
      // ignore briefly
    } finally {
      setUpdatingId(null);
    }
  };

  const handleStartSquad = () => {
    if (split?.referralCode) {
      setPendingReferralCode(split.referralCode);
    }
    setPendingAppMode('individual');
    onJoinApp();
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0914] text-slate-100 px-4 py-8 sm:py-12">
      <div className="max-w-xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <BolKhataLogo />
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-white/10 text-slate-200 hover:bg-white/5 cursor-pointer"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-[#10B981]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
          </button>
        </div>

        {loading ? (
          <div className="bg-[#131020] border border-white/10 rounded-2xl p-10 text-center text-sm text-slate-400">
            Loading split breakdown…
          </div>
        ) : error || !split ? (
          <div className="bg-[#131020] border border-white/10 rounded-2xl p-8 text-center space-y-4">
            <h1 className="font-display text-xl font-bold text-white">Split link unavailable</h1>
            <p className="text-sm text-slate-400">{error || 'This link may have expired.'}</p>
            <button
              type="button"
              onClick={handleStartSquad}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#10B981] text-[#0B0914] text-sm font-bold rounded-xl cursor-pointer"
            >
              <span>Open BolaKhata</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <>
            <div className="bg-[#131020] border border-white/10 rounded-2xl p-6 space-y-5">
              <div className="space-y-1">
                <div className="text-xs text-[#10B981] font-medium">
                  Shared bill split · {split.date}
                </div>
                <h1 className="font-display text-2xl font-bold text-white">{split.title}</h1>
                <p className="text-sm text-slate-400">
                  Paid by <strong className="text-white">{split.paidByName}</strong> · Total{' '}
                  <span className="font-mono-tabular text-white font-semibold">
                    {formatMoney(split.totalMinor, split.currency)}
                  </span>
                </p>
              </div>

              {split.note && (
                <p className="text-xs text-slate-300 bg-white/5 rounded-xl px-4 py-2.5">
                  {split.note}
                </p>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400 pb-1">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    {split.participants.length} people
                  </span>
                  <span>
                    {split.participants.filter((p) => p.paid).length}/{split.participants.length} paid
                  </span>
                </div>
                {split.participants.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white/[0.04] border border-white/10"
                  >
                    <div>
                      <div className="text-sm font-semibold text-white">{p.name}</div>
                      <div className="text-xs font-mono-tabular text-slate-400">
                        {formatMoney(p.shareMinor, split.currency)}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={updatingId === p.id}
                      onClick={() => handleTogglePaid(p)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl cursor-pointer transition-colors disabled:opacity-50 ${
                        p.paid
                          ? 'bg-[#10B981]/20 text-[#10B981] border border-[#10B981]/30'
                          : 'bg-white/10 text-white hover:bg-[#10B981] hover:text-[#0B0914]'
                      }`}
                    >
                      {p.paid && <Check className="w-3.5 h-3.5" />}
                      <span>{p.paid ? 'Paid' : 'Mark Paid'}</span>
                    </button>
                  </div>
                ))}
              </div>

              {(split.qrImageDataUrl || split.paymentHandle) && (
                <div className="pt-4 border-t border-white/10 flex flex-col items-center gap-3 text-center">
                  <div className="inline-flex items-center gap-1.5 text-xs text-slate-300 font-medium">
                    <QrCode className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>Pay {split.paidByName}</span>
                  </div>
                  {split.qrImageDataUrl && (
                    <div className="bg-white p-3 rounded-2xl">
                      <img
                        src={split.qrImageDataUrl}
                        alt={`Payment QR for ${split.paidByName}`}
                        referrerPolicy="no-referrer"
                        className="w-44 h-44 object-contain"
                      />
                    </div>
                  )}
                  {split.paymentHandle && (
                    <div className="text-xs font-mono-tabular text-slate-300">
                      {split.paymentHandle}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Viral Acquisition CTA */}
            <div className="bg-[#131020] border border-[#10B981]/30 rounded-2xl p-6 text-center space-y-3">
              <h2 className="font-display text-lg font-bold text-white">
                Split bills with your voice on BolaKhata
              </h2>
              <p className="text-xs text-slate-400">
                No spreadsheet stress. Start free for hostel, momo, futsal, and trip splits — plus unlock +50 Bonus AI Voice Credits after 3 voice logs.
              </p>
              <button
                type="button"
                onClick={handleStartSquad}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#10B981] hover:bg-[#0EA572] text-[#0B0914] text-sm font-bold rounded-xl cursor-pointer transition-colors"
              >
                <span>Start Free Squad Wallet</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
