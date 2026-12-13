import React, { useState } from 'react';
import { Check, Copy, Download, MoreVertical, Share, Smartphone, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar' | 'hero';
  compact?: boolean;
  label?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  compact = false,
  label = 'Install App',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        return;
      }
      return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const buttonClasses = (() => {
    if (variant === 'sidebar') {
      return `w-full flex items-center ${
        compact ? 'justify-center px-2' : 'gap-2 px-3'
      } py-2 text-xs font-semibold text-[#14243A] dark:text-[#0B0914] bg-[#10B981]/15 dark:bg-[#10B981] hover:bg-[#10B981]/25 dark:hover:bg-[#0EA572] border border-[#10B981]/30 dark:border-transparent rounded-lg transition-colors cursor-pointer whitespace-nowrap`;
    }
    if (variant === 'hero') {
      return 'inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-[#14243A] bg-white hover:bg-slate-50 border border-[#E2E8F0] rounded-xl transition-colors cursor-pointer whitespace-nowrap';
    }
    return 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#14243A] dark:text-slate-100 bg-white dark:bg-white/5 hover:bg-[#F8FAFC] dark:hover:bg-white/10 border border-[#E2E8F0] dark:border-white/15 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0';
  })();

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title={compact ? label : 'Install BolaKhata on your phone or computer'}
        aria-label={label}
        className={buttonClasses}
      >
        <Download
          className={`w-3.5 h-3.5 shrink-0 ${
            variant === 'sidebar' ? 'text-[#059669] dark:text-[#0B0914]' : 'text-[#10B981]'
          }`}
        />
        {!compact && <span className={variant === 'header' ? 'hidden sm:inline' : ''}>{label}</span>}
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#131020] border border-[#E2E8F0] dark:border-white/10 p-6 shadow-2xl space-y-4 text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#10B981]/15 text-[#10B981] flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div>
                  <h3
                    id="pwa-install-guide-title"
                    className="font-display text-base font-bold text-[#14243A] dark:text-white"
                  >
                    Install BolaKhata
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Works offline like a native app
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#10B981]/15 text-[#10B981] font-bold flex items-center justify-center shrink-0 text-[11px]">
                    1
                  </span>
                  <span>
                    Tap the{' '}
                    <span className="inline-flex items-center gap-0.5 font-semibold text-[#14243A] dark:text-white">
                      <Share className="w-3 h-3" /> Share
                    </span>{' '}
                    button in Safari&apos;s toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#10B981]/15 text-[#10B981] font-bold flex items-center justify-center shrink-0 text-[11px]">
                    2
                  </span>
                  <span>
                    Scroll down and tap{' '}
                    <strong className="text-[#14243A] dark:text-white">Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#10B981]/15 text-[#10B981] font-bold flex items-center justify-center shrink-0 text-[11px]">
                    3
                  </span>
                  <span>
                    Tap <strong className="text-[#14243A] dark:text-white">Add</strong> to launch
                    BolaKhata right from your home screen.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                {isInIframe && (
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#10B981]/15 text-[#10B981] font-bold flex items-center justify-center shrink-0 text-[11px]">
                      1
                    </span>
                    <span>
                      Copy the link below and open it directly in{' '}
                      <strong className="text-[#14243A] dark:text-white">Chrome</strong> or{' '}
                      <strong className="text-[#14243A] dark:text-white">Edge</strong>.
                    </span>
                  </li>
                )}
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#10B981]/15 text-[#10B981] font-bold flex items-center justify-center shrink-0 text-[11px]">
                    {isInIframe ? 2 : 1}
                  </span>
                  <span>
                    Tap the browser{' '}
                    <span className="inline-flex items-center gap-0.5 font-semibold text-[#14243A] dark:text-white">
                      <MoreVertical className="w-3 h-3" /> Menu
                    </span>{' '}
                    (or the install icon in the address bar).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#10B981]/15 text-[#10B981] font-bold flex items-center justify-center shrink-0 text-[11px]">
                    {isInIframe ? 3 : 2}
                  </span>
                  <span>
                    Choose{' '}
                    <strong className="text-[#14243A] dark:text-white">Install app</strong> or{' '}
                    <strong className="text-[#14243A] dark:text-white">Add to Home screen</strong>.
                  </span>
                </li>
              </ol>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleCopyUrl}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#E2E8F0] dark:border-white/15 text-[#14243A] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>Link Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy App Link</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="flex-1 px-3 py-2 text-xs font-semibold rounded-lg bg-[#14243A] dark:bg-[#10B981] text-white dark:text-[#0B0914] hover:bg-[#1E3352] dark:hover:bg-[#0EA572] cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="no-print fixed bottom-20 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white shadow-lg"
    >
      <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
      <span>Offline Mode — Saved data works locally.</span>
    </div>
  );
};
