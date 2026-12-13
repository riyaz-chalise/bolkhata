import React, { useEffect } from 'react';
import { Mic, X } from 'lucide-react';
import type { BusinessSnapshot, NavSection } from '../types/bolkhata';
import { AiVoiceAssistant } from './AiVoiceAssistant';

interface GlobalAiDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  snapshot: BusinessSnapshot;
  onRefresh: () => Promise<void>;
  onNavigate: (sec: NavSection) => void;
}

export const GlobalAiDrawer: React.FC<GlobalAiDrawerProps> = ({
  open,
  onOpenChange,
  snapshot,
  onRefresh,
  onNavigate,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === 'Escape' && open) {
        onOpenChange(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  return (
    <>
      {/* Accessible Global Floating Trigger */}
      <button
        type="button"
        onClick={() => onOpenChange(true)}
        aria-label="Open Global BolKhata AI Assistant (Ctrl+K)"
        className="no-print fixed bottom-4 right-4 z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#14243A] hover:bg-[#1E3352] text-white text-xs font-semibold shadow-lg border border-white/10 transition-transform active:scale-95 cursor-pointer"
      >
        <Mic className="w-4 h-4 text-[#10B981]" />
        <span>Ask BolKhata AI</span>
        <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] bg-white/10 rounded">
          Ctrl+K
        </kbd>
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Global BolKhata AI Command Center"
          className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/50"
        >
          <div className="w-full max-w-3xl bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-3.5 bg-[#14243A] text-white flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-display font-bold">
                <Mic className="w-4 h-4 text-[#10B981]" />
                <span>BolKhata Global AI · {snapshot.business.name}</span>
              </div>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Close AI Command Center"
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 sm:p-5 overflow-y-auto">
              <AiVoiceAssistant
                snapshot={snapshot}
                compact
                onSuccessRefresh={onRefresh}
                onQuotaBlocked={() => {
                  onOpenChange(false);
                  onNavigate('settings');
                }}
                onNavigate={(sec) => {
                  onNavigate(sec);
                  onOpenChange(false);
                }}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};
