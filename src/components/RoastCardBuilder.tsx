import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ImagePlus,
  Share2,
  Trash2,
} from 'lucide-react';
import { formatMoney } from '../lib/i18n';
import {
  computeFriendSummaries,
  DEFAULT_ROAST_TEMPLATES,
} from '../lib/individual-store';
import type {
  IndividualWorkspaceData,
  RoastTemplate,
  RoastTone,
} from '../types/individual';

interface RoastCardBuilderProps {
  data: IndividualWorkspaceData;
  onChange: (next: IndividualWorkspaceData) => void;
  onToast: (msg: string) => void;
  preselectedFriendId?: string | null;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export const RoastCardBuilder: React.FC<RoastCardBuilderProps> = ({
  data,
  onChange,
  onToast,
  preselectedFriendId,
}) => {
  const currency = data.settings.currency || 'NPR';
  const summaries = useMemo(() => computeFriendSummaries(data), [data]);
  const owingFriends = useMemo(() => summaries.filter((s) => s.balanceMinor > 0), [summaries]);

  const [templates, setTemplates] = useState<RoastTemplate[]>(DEFAULT_ROAST_TEMPLATES);
  const [selectedTone, setSelectedTone] = useState<RoastTone>('funny_bro');
  const [copyLang, setCopyLang] = useState<'nepali' | 'english'>('nepali');
  const [selectedFriendId, setSelectedFriendId] = useState<string>(
    preselectedFriendId || owingFriends[0]?.friend.id || 'custom',
  );
  const [customName, setCustomName] = useState('Roshan');
  const [customAmount, setCustomAmount] = useState('500');
  const [reasonNote, setReasonNote] = useState('Chiya ra Momo');
  const [customLine, setCustomLine] = useState('');
  const [copiedCaption, setCopiedCaption] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const qrInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (preselectedFriendId) {
      setSelectedFriendId(preselectedFriendId);
    }
  }, [preselectedFriendId]);

  useEffect(() => {
    let active = true;
    fetch('/api/roast-templates')
      .then((r) => (r.ok ? r.json() : null))
      .then((payload) => {
        if (active && Array.isArray(payload?.templates) && payload.templates.length > 0) {
          setTemplates(payload.templates as RoastTemplate[]);
        }
      })
      .catch(() => {
        // fallback to DEFAULT_ROAST_TEMPLATES
      });
    return () => {
      active = false;
    };
  }, []);

  const activeTemplate =
    templates.find((tpl) => tpl.tone === selectedTone) || templates[0] || DEFAULT_ROAST_TEMPLATES[0];

  const selectedSummary = owingFriends.find((s) => s.friend.id === selectedFriendId);
  const targetName = selectedSummary ? selectedSummary.friend.name : customName.trim() || 'Friend';
  const amountMajor = selectedSummary
    ? selectedSummary.balanceMinor / 100
    : Math.max(0, parseFloat(customAmount) || 0);
  const amountLabel = formatMoney(Math.round(amountMajor * 100), currency);

  const resolvedMessage = useMemo(() => {
    const raw =
      customLine.trim() ||
      (copyLang === 'nepali' ? activeTemplate.nepaliCopy : activeTemplate.englishCopy);
    return raw.replace(/\{NAME\}/g, targetName).replace(/\{AMOUNT\}/g, amountLabel);
  }, [activeTemplate, copyLang, customLine, targetName, amountLabel]);

  const qrDataUrl = data.settings.qrImageDataUrl || '';
  const paymentHandle = data.settings.paymentHandle || '';
  const senderName = data.settings.displayName || 'Your Friend';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 720;
    const H = 1280;
    canvas.width = W;
    canvas.height = H;

    const render = (qrImg: HTMLImageElement | null) => {
      // Background gradient
      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, activeTemplate.bgStart);
      bg.addColorStop(1, activeTemplate.bgEnd);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Subtle geometric corner accents
      ctx.save();
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = activeTemplate.accent;
      ctx.beginPath();
      ctx.arc(W - 80, 120, 220, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(90, H - 150, 200, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Top brand lockup
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 34px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('BolaKhata', 64, 96);
      ctx.fillStyle = activeTemplate.accent;
      ctx.font = '600 22px "DM Sans", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(activeTemplate.badgeText, W - 64, 94);

      // Divider
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(64, 132);
      ctx.lineTo(W - 64, 132);
      ctx.stroke();

      // Main Card Panel
      drawRoundedRect(ctx, 56, 178, W - 112, 920, 36);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Amount hero
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.font = '600 24px "DM Sans", sans-serif';
      ctx.fillText(`${targetName} owes ${senderName}`, W / 2, 260);

      ctx.fillStyle = activeTemplate.accent;
      ctx.font = '800 68px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(amountLabel, W / 2, 346);

      if (reasonNote.trim()) {
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.font = '500 22px "DM Sans", sans-serif';
        ctx.fillText(`For: ${reasonNote.trim().slice(0, 40)}`, W / 2, 396);
      }

      // Roast message block
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 32px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif';
      const lines = wrapCanvasText(ctx, `"${resolvedMessage}"`, W - 180).slice(0, 5);
      let msgY = 480;
      for (const line of lines) {
        ctx.fillText(line, W / 2, msgY);
        msgY += 46;
      }

      // QR block
      const qrBoxSize = 280;
      const qrX = (W - qrBoxSize) / 2;
      const qrY = Math.max(msgY + 46, 680);
      drawRoundedRect(ctx, qrX - 18, qrY - 18, qrBoxSize + 36, qrBoxSize + 36, 28);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      if (qrImg) {
        ctx.drawImage(qrImg, qrX, qrY, qrBoxSize, qrBoxSize);
      } else {
        ctx.fillStyle = '#0F172A';
        ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('eSewa / Khalti', W / 2, qrY + qrBoxSize / 2 - 14);
        ctx.fillStyle = '#64748B';
        ctx.font = '500 18px "DM Sans", sans-serif';
        ctx.fillText('Upload your QR', W / 2, qrY + qrBoxSize / 2 + 18);
        ctx.fillText('to embed it here', W / 2, qrY + qrBoxSize / 2 + 44);
      }

      if (paymentHandle.trim()) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.font = '600 22px "JetBrains Mono", monospace';
        ctx.fillText(paymentHandle.trim().slice(0, 32), W / 2, qrY + qrBoxSize + 64);
      }

      // Footer attribution
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.font = '500 21px "DM Sans", sans-serif';
      ctx.fillText('Tracked via BolaKhata · Your Business. Your Voice.', W / 2, 1180);
      if (data.settings.referralCode) {
        ctx.fillStyle = activeTemplate.accent;
        ctx.font = '600 20px "JetBrains Mono", monospace';
        ctx.fillText(`Invite code: ${data.settings.referralCode}`, W / 2, 1218);
      }
    };

    if (qrDataUrl) {
      const img = new Image();
      img.onload = () => render(img);
      img.onerror = () => render(null);
      img.src = qrDataUrl;
    } else {
      render(null);
    }
  }, [activeTemplate, targetName, senderName, amountLabel, reasonNote, resolvedMessage, qrDataUrl, paymentHandle, data.settings.referralCode]);

  const handleUploadQr = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      onToast('Please upload a PNG, JPEG, or WebP QR image.');
      return;
    }
    if (file.size > 850_000) {
      onToast('QR image must be under 850 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChange({
          ...data,
          settings: { ...data.settings, qrImageDataUrl: reader.result },
        });
        onToast('Payment QR saved! It now embeds on Roast Cards & Split Links.');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    const safeName = targetName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.download = `bolakhata-roast-${safeName}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    onToast('Downloaded 9:16 card — ready for WhatsApp, Viber, or Stories!');
  };

  const handleShareCard = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const shareText = `${resolvedMessage}\n\nAmount: ${amountLabel}${reasonNote ? ` (${reasonNote})` : ''}\nTracked via BolaKhata`;
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (blob && navigator.canShare) {
        const file = new File([blob], 'bolakhata-reminder.png', { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], text: shareText, title: 'BolaKhata Reminder' });
          return;
        }
      }
    } catch {
      // fall back to download + clipboard
    }
    handleDownloadPng();
    try {
      await navigator.clipboard.writeText(shareText);
      onToast('Card downloaded & caption copied for WhatsApp/Instagram!');
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyCaption = async () => {
    const shareText = `${resolvedMessage}\nAmount: ${amountLabel}${paymentHandle ? ` · Pay to: ${paymentHandle}` : ''}\n— Tracked via BolaKhata`;
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedCaption(true);
      onToast('Roast caption copied!');
      setTimeout(() => setCopiedCaption(false), 1800);
    } catch {
      onToast('Could not copy automatically.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          Roast &amp; QR Reminder Cards
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Turn awkward udharo follow-ups into shareable WhatsApp, Viber, and Instagram Story cards with your eSewa/Khalti/Fonepay QR embedded.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Controls */}
        <div className="lg:col-span-7 bg-white dark:bg-[#131020] border border-slate-200 dark:border-white/10 rounded-2xl p-6 space-y-5">
          {/* Tone Selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Card Tone
              </label>
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-white/5">
                {(['nepali', 'english'] as const).map((lng) => (
                  <button
                    key={lng}
                    type="button"
                    onClick={() => setCopyLang(lng)}
                    className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                      copyLang === lng
                        ? 'bg-white dark:bg-white/15 text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {lng === 'nepali' ? 'Nepali' : 'English'}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {templates.map((tpl) => {
                const active = tpl.tone === selectedTone;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setSelectedTone(tpl.tone);
                      setCustomLine('');
                    }}
                    className={`px-3 py-2.5 text-xs font-semibold rounded-xl border text-left cursor-pointer transition-colors ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-[#10B981] dark:text-[#0B0914] dark:border-[#10B981]'
                        : 'bg-transparent text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5'
                    }`}
                  >
                    {tpl.title}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Friend or custom */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Who owes you?
              </label>
              <select
                value={selectedFriendId}
                onChange={(e) => setSelectedFriendId(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B0914] text-slate-900 dark:text-slate-100"
              >
                {owingFriends.map((s) => (
                  <option key={s.friend.id} value={s.friend.id}>
                    {s.friend.emojiAvatar ? `${s.friend.emojiAvatar} ` : ''}
                    {s.friend.name} ({formatMoney(s.balanceMinor, currency)})
                  </option>
                ))}
                <option value="custom">Custom friend / amount</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                For what?
              </label>
              <input
                type="text"
                value={reasonNote}
                onChange={(e) => setReasonNote(e.target.value)}
                placeholder="e.g. Momo, Futsal, Wi-Fi"
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B0914] text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {!selectedSummary && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Friend Name
                </label>
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B0914] text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Amount ({currency})
                </label>
                <input
                  type="number"
                  min="1"
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm font-mono-tabular rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B0914] text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          )}

          {/* Custom message */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Custom Roast Message (optional)
            </label>
            <textarea
              rows={2}
              value={customLine}
              onChange={(e) => setCustomLine(e.target.value)}
              placeholder={resolvedMessage}
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B0914] text-slate-900 dark:text-slate-100"
            />
          </div>

          {/* Payment QR Upload & Handle */}
          <div className="pt-2 border-t border-slate-200 dark:border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                eSewa / Khalti / Phone Handle
              </label>
              <input
                type="text"
                value={paymentHandle}
                onChange={(e) =>
                  onChange({
                    ...data,
                    settings: { ...data.settings, paymentHandle: e.target.value },
                  })
                }
                placeholder="e.g. 98XXXXXXXX · eSewa"
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B0914] text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={qrInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleUploadQr}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => qrInputRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-white/15 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
              >
                <ImagePlus className="w-4 h-4" />
                <span>{qrDataUrl ? 'Replace QR' : 'Upload Payment QR'}</span>
              </button>
              {qrDataUrl && (
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...data,
                      settings: { ...data.settings, qrImageDataUrl: '' },
                    })
                  }
                  className="p-2.5 rounded-xl border border-slate-200 dark:border-white/15 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  aria-label="Remove QR image"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={handleShareCard}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#10B981] hover:bg-[#0EA572] text-white dark:text-[#0B0914] text-xs font-bold rounded-xl cursor-pointer transition-colors"
            >
              <Share2 className="w-4 h-4" />
              <span>Share Story / WhatsApp</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 dark:bg-white/10 hover:bg-slate-800 dark:hover:bg-white/15 text-white text-xs font-semibold rounded-xl cursor-pointer transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Download PNG</span>
            </button>
            <button
              type="button"
              onClick={handleCopyCaption}
              className="inline-flex items-center gap-2 px-4 py-2.5 border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-semibold rounded-xl cursor-pointer transition-colors"
            >
              {copiedCaption ? <Check className="w-4 h-4 text-[#10B981]" /> : <Copy className="w-4 h-4" />}
              <span>{copiedCaption ? 'Copied' : 'Copy Caption'}</span>
            </button>
          </div>
        </div>

        {/* Live 9:16 Card Preview */}
        <div className="lg:col-span-5 flex flex-col items-center">
          <div className="w-full max-w-[330px] rounded-3xl overflow-hidden shadow-2xl border border-slate-200 dark:border-white/10 bg-[#0B0914]">
            <canvas
              ref={canvasRef}
              className="w-full h-auto block"
              aria-label="Live preview of BolaKhata QR reminder card"
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-3 text-center">
            9:16 vertical export · Sized for Instagram Stories, WhatsApp, and Viber
          </p>
        </div>
      </div>
    </div>
  );
};
