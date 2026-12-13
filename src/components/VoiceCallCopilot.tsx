import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  MessageSquareText,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import type { BusinessSnapshot, NavSection } from '../types/bolkhata';
import { BolKhataAiAvatar } from './BolKhataAiAvatar';
import { ProposalConfirmationCard, type AiProposalData } from './ProposalConfirmationCard';

interface VoiceCallTurn {
  id: string;
  spoken: string;
  reply: string;
  navigateTo?: NavSection;
}

interface VoiceCallCopilotProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeSection: NavSection;
  activeSectionLabel: string;
  snapshot: BusinessSnapshot;
  onRefresh: () => Promise<void>;
  onNavigate: (sec: NavSection) => void;
}

export const VoiceCallCopilot: React.FC<VoiceCallCopilotProps> = ({
  open,
  onOpenChange,
  activeSection,
  activeSectionLabel,
  snapshot,
  onRefresh,
  onNavigate,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [callSeconds, setCallSeconds] = useState(0);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [processing, setProcessing] = useState(false);
  const [voiceReadback, setVoiceReadback] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeProposal, setActiveProposal] = useState<AiProposalData | null>(null);
  const [turns, setTurns] = useState<VoiceCallTurn[]>([]);
  const [levels, setLevels] = useState<number[]>([18, 28, 22, 34, 24, 30, 20]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const discardOnStopRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const speakAloud = useCallback(
    (text: string) => {
      if (!voiceReadback || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.02;
        window.speechSynthesis.speak(utterance);
      } catch {
        // Ignore TTS unsupported browsers
      }
    },
    [voiceReadback],
  );

  const cleanupAudioGraph = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((tr) => tr.stop());
      audioStreamRef.current = null;
    }
    setLevels([18, 28, 22, 34, 24, 30, 20]);
  }, []);

  const endCall = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      discardOnStopRef.current = true;
      mediaRecorderRef.current.stop();
    }
    cleanupAudioGraph();
    setRecording(false);
    setProcessing(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    onOpenChange(false);
  }, [cleanupAudioGraph, onOpenChange]);

  // Global keyboard shortcuts: Alt+V or Ctrl+K toggles Voice Call, Escape ends/minimizes
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.altKey && e.key.toLowerCase() === 'v') ||
        ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')
      ) {
        e.preventDefault();
        if (open) {
          endCall();
        } else {
          onOpenChange(true);
        }
      } else if (e.key === 'Escape' && open) {
        endCall();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, endCall, onOpenChange]);

  // Live call duration counter
  useEffect(() => {
    if (!open) {
      setCallSeconds(0);
      return;
    }
    const timer = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [open]);

  // Active utterance timer
  useEffect(() => {
    if (!recording) {
      setRecordSeconds(0);
      return;
    }
    const timer = setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [recording]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanupAudioGraph();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [cleanupAudioGraph]);

  const sendVoiceAudio = async (base64Data: string, mimeType: string) => {
    setProcessing(true);
    setError(null);
    try {
      const res = await authFetch(`/api/businesses/${snapshot.business.id}/ai/interpret`, {
        method: 'POST',
        body: JSON.stringify({
          mode: 'audio',
          base64Data,
          mimeType,
        }),
      });
      const json = (await res.json()) as AiProposalData & { error?: string; code?: string };
      if (!res.ok) {
        if (json.code === 'QUOTA_EXCEEDED') {
          onNavigate('settings');
          onOpenChange(false);
        }
        throw new Error(json.error || 'Could not process voice clip.');
      }
      setActiveProposal(json);
      const summary = json.proposal.summaryText;
      if (summary) {
        speakAloud(`${summary}. Please confirm to apply.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Voice processing failed.');
    } finally {
      setProcessing(false);
    }
  };

  const startSpeaking = async () => {
    if (processing || recording) return;
    setError(null);
    discardOnStopRef.current = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;

      // Real microphone waveform sampling for call UI
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 32;
        src.connect(analyser);
        audioCtxRef.current = ctx;

        const data = new Uint8Array(analyser.frequencyBinCount);
        const sample = () => {
          analyser.getByteFrequencyData(data);
          const nextBars = [0, 1, 2, 3, 4, 5, 6].map((idx) => {
            const val = data[idx] ?? 0;
            return Math.max(16, Math.min(100, Math.round((val / 255) * 100)));
          });
          setLevels(nextBars);
          rafRef.current = requestAnimationFrame(sample);
        };
        rafRef.current = requestAnimationFrame(sample);
      } catch {
        // Fallback if Web Audio API analyser is blocked
      }

      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const wasDiscarded = discardOnStopRef.current;
        cleanupAudioGraph();
        if (wasDiscarded) return;

        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = async () => {
          const result = String(reader.result || '');
          const base64 = result.split(',')[1];
          if (base64) {
            await sendVoiceAudio(base64, blob.type || 'audio/webm');
          }
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      cleanupAudioGraph();
      setError('Microphone permission is required for Voice Call. You can use AI Chat to type.');
    }
  };

  const stopAndSendSpeaking = () => {
    if (mediaRecorderRef.current && recording) {
      discardOnStopRef.current = false;
      mediaRecorderRef.current.stop();
      setRecording(false);
    }
  };

  const cancelSpeaking = () => {
    if (mediaRecorderRef.current && recording) {
      discardOnStopRef.current = true;
      mediaRecorderRef.current.stop();
      setRecording(false);
    }
  };

  const formatTimer = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  const plan = snapshot.subscriptionPlans.find((p) => p.code === snapshot.business.subscriptionTier);
  const voiceLimit = plan?.voiceMonthlyLimit ?? 5;
  const voiceUsed = snapshot.business.aiVoiceUsedMonth;

  return (
    <AnimatePresence mode="wait">
      {/* Persistent Every-Page Accessibility Dock (when call overlay is minimized) */}
      {!open ? (
        <motion.div
          key="voice-dock"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, y: 8, scale: 0.96 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          role="region"
          aria-label="BolaKhata Accessibility Voice and Chat Dock"
          className="no-print fixed bottom-4 right-4 z-40 flex items-center bg-[#14243A] text-white rounded-xl shadow-lg border border-white/15 overflow-hidden"
        >
          <button
            type="button"
            onClick={() => onOpenChange(true)}
            aria-label="Start live AI Voice Call on this page (Alt+V)"
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold hover:bg-[#1E3352] transition-colors cursor-pointer min-h-[44px]"
          >
            <BolKhataAiAvatar size="xs" />
            <PhoneCall className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Voice Call</span>
            <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] bg-white/10 rounded">
              Alt+V
            </kbd>
          </button>

          {activeSection !== 'ai_assistant' && (
            <button
              type="button"
              onClick={() => onNavigate('ai_assistant')}
              aria-label="Open dedicated AI Text Chat page"
              className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium text-slate-200 hover:text-white hover:bg-[#1E3352] border-l border-white/15 transition-colors cursor-pointer min-h-[44px]"
            >
              <MessageSquareText className="w-4 h-4 text-slate-300" />
              <span className="hidden sm:inline">AI Chat</span>
            </button>
          )}
        </motion.div>
      ) : (
        <motion.div
          key="voice-dialog"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 16, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, y: 12, scale: 0.96 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          role="dialog"
          aria-label="BolaKhata Live Voice Call Copilot"
          className="no-print fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] sm:w-[410px] max-h-[82vh] bg-white border border-[#E2E8F0] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Active Call Header */}
          <div className="bg-[#14243A] text-white px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <BolKhataAiAvatar size="sm" active={recording} thinking={processing} />
              <div className="min-w-0">
                <div className="text-xs font-display font-bold truncate">BolaKhata AI Voice Call</div>
                <div className="text-[11px] text-slate-300 font-mono-tabular truncate">
                  {formatTimer(callSeconds)} · Page: {activeSectionLabel}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const next = !voiceReadback;
                  setVoiceReadback(next);
                  if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                    window.speechSynthesis.cancel();
                  }
                }}
                title={voiceReadback ? 'Mute spoken readback' : 'Enable spoken readback'}
                aria-label={voiceReadback ? 'Mute spoken readback' : 'Enable spoken readback'}
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                {voiceReadback ? (
                  <Volume2 className="w-4 h-4 text-[#10B981]" />
                ) : (
                  <VolumeX className="w-4 h-4" />
                )}
              </button>

              {activeSection !== 'ai_assistant' && (
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('ai_assistant');
                    endCall();
                  }}
                  title="Switch to dedicated AI Text Chat page"
                  aria-label="Switch to dedicated AI Text Chat page"
                  className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <MessageSquareText className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={endCall}
                aria-label="End Voice Call"
                className="ml-1 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                <span>End</span>
              </button>
            </div>
          </div>

          <div className="px-4 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <BolKhataAiAvatar size="md" active={recording} thinking={processing} />
              <div className="text-xs text-slate-600 min-w-0">
                {recording ? (
                  <span className="font-semibold text-red-700 font-mono-tabular">
                    Listening · {formatTimer(recordSeconds)}
                  </span>
                ) : processing ? (
                  <span className="font-semibold text-[#14243A]">Understanding voice...</span>
                ) : (
                  <span>Tap Speak in Nepali, English, or Romanized Nepali</span>
                )}
              </div>
            </div>

            <div className="flex items-end gap-1 h-7 shrink-0" aria-hidden="true">
              {levels.map((lvl, idx) => (
                <div
                  key={idx}
                  className={`w-1 rounded-sm transition-all duration-100 ${
                    recording ? 'bg-[#10B981]' : 'bg-slate-300'
                  }`}
                  style={{ height: `${recording ? lvl : 22}%` }}
                />
              ))}
            </div>
          </div>

          {/* Scrollable Voice Transcripts + Confirmation Card */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {turns.length === 0 && !activeProposal && (
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3.5 text-xs text-slate-600 space-y-1.5">
                <div className="font-semibold text-[#14243A]">Hands-free examples you can say:</div>
                <div>• &ldquo;Ram le 500 ko saman lagyo, 200 tiryo&rdquo;</div>
                <div>• &ldquo;Create a bill for Sita 2 Rice at 250 with VAT&rdquo;</div>
                <div>• &ldquo;Open inventory&rdquo; or &ldquo;Add customer Hari 9841223344&rdquo;</div>
              </div>
            )}

            {turns.map((turn) => (
              <div key={turn.id} className="space-y-1.5 text-xs">
                <div className="flex justify-end">
                  <div className="bg-[#14243A] text-white px-3 py-1.5 rounded-xl rounded-tr-sm max-w-[88%]">
                    {turn.spoken}
                  </div>
                </div>
                <div className="bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 rounded-xl rounded-tl-sm flex items-center justify-between gap-2">
                  <span className="text-[#172033] font-medium">{turn.reply}</span>
                  {turn.navigateTo && (
                    <button
                      type="button"
                      onClick={() => onNavigate(turn.navigateTo!)}
                      className="inline-flex items-center gap-0.5 text-[#10B981] font-semibold shrink-0 cursor-pointer"
                    >
                      <span>Open</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            ))}

            {error && (
              <div
                role="alert"
                className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {activeProposal && (
              <ProposalConfirmationCard
                businessId={snapshot.business.id}
                currency={snapshot.business.currency}
                businessName={snapshot.business.name}
                activeProposal={activeProposal}
                compact
                onConfirmed={async ({
                  proposalId,
                  promptUsed,
                  replyMessage,
                  navigateTo,
                  shouldNavigate,
                }) => {
                  setTurns((prev) => [
                    ...prev.slice(-4),
                    {
                      id: proposalId,
                      spoken: promptUsed,
                      reply: replyMessage,
                      navigateTo,
                    },
                  ]);
                  setActiveProposal(null);
                  speakAloud(replyMessage);
                  await onRefresh();
                  if (shouldNavigate && navigateTo) {
                    onNavigate(navigateTo);
                  }
                }}
                onDiscarded={() => setActiveProposal(null)}
                onError={(msg) => setError(msg)}
              />
            )}
          </div>

          {/* Ergonomic Accessible Call Footer */}
          <div className="p-3.5 bg-white border-t border-[#E2E8F0] space-y-2">
            <div className="flex items-center gap-2">
              {recording ? (
                <>
                  <button
                    type="button"
                    onClick={cancelSpeaking}
                    aria-label="Cancel current recording"
                    className="px-3 py-3 rounded-xl border border-[#E2E8F0] text-slate-600 hover:text-red-600 text-xs font-semibold cursor-pointer min-h-[48px]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={stopAndSendSpeaking}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors cursor-pointer min-h-[48px]"
                  >
                    <MicOff className="w-4 h-4" />
                    <span>Stop &amp; Send ({formatTimer(recordSeconds)})</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={startSpeaking}
                  disabled={processing}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#10B981] hover:bg-[#0EA572] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 min-h-[48px]"
                >
                  <Mic className="w-4 h-4" />
                  <span>{processing ? 'Interpreting Audio...' : 'Tap to Speak'}</span>
                </button>
              )}
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
              <span className="font-mono-tabular">
                Voice Quota: <strong className="text-[#14243A]">{voiceUsed}</strong>/{voiceLimit}
              </span>
              {activeSection !== 'ai_assistant' && (
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('ai_assistant');
                    endCall();
                  }}
                  className="text-[#14243A] font-semibold hover:underline cursor-pointer"
                >
                  Need to type or scan receipt? Open AI Chat
                </button>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
