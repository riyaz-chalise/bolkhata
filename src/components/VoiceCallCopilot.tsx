import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  MessageSquareText,
  Mic,
  PhoneCall,
  PhoneOff,
  Square,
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

type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking';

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
  const [speaking, setSpeaking] = useState(false);
  const [voiceReadback, setVoiceReadback] = useState(true);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeProposal, setActiveProposal] = useState<AiProposalData | null>(null);
  const [turns, setTurns] = useState<VoiceCallTurn[]>([]);
  const [audioEnergy, setAudioEnergy] = useState(0);
  const [levels, setLevels] = useState<number[]>([22, 34, 28, 42, 30, 36, 24]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const discardOnStopRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const orbState: OrbState = recording
    ? 'listening'
    : processing
      ? 'thinking'
      : speaking
        ? 'speaking'
        : 'idle';

  const speakAloud = useCallback(
    (text: string) => {
      if (!voiceReadback || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.02;
        utterance.onstart = () => setSpeaking(true);
        utterance.onend = () => setSpeaking(false);
        utterance.onerror = () => setSpeaking(false);
        window.speechSynthesis.speak(utterance);
      } catch {
        setSpeaking(false);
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
    setAudioEnergy(0);
    setLevels([22, 34, 28, 42, 30, 36, 24]);
  }, []);

  const endCall = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      discardOnStopRef.current = true;
      mediaRecorderRef.current.stop();
    }
    cleanupAudioGraph();
    setRecording(false);
    setProcessing(false);
    setSpeaking(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    onOpenChange(false);
  }, [cleanupAudioGraph, onOpenChange]);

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

  useEffect(() => {
    if (!open) {
      setCallSeconds(0);
      return;
    }
    const timer = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [open]);

  useEffect(() => {
    if (!recording) {
      setRecordSeconds(0);
      return;
    }
    const timer = setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [recording]);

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
      setTranscriptOpen(true);
      const summary = json.proposal.summaryText;
      if (summary) {
        speakAloud(`${summary}. Please confirm to apply.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Voice processing failed.');
      setTranscriptOpen(true);
    } finally {
      setProcessing(false);
    }
  };

  const startSpeaking = async () => {
    if (processing || recording) return;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
    }
    setError(null);
    discardOnStopRef.current = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        src.connect(analyser);
        audioCtxRef.current = ctx;

        const data = new Uint8Array(analyser.frequencyBinCount);
        const sample = () => {
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i += 1) sum += data[i] ?? 0;
          const avg = sum / Math.max(1, data.length);
          setAudioEnergy(Math.min(1, avg / 110));
          const nextBars = [0, 1, 2, 3, 4, 5, 6].map((idx) => {
            const val = data[idx * 2] ?? 0;
            return Math.max(18, Math.min(100, Math.round((val / 255) * 100)));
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
      setTranscriptOpen(true);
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

  const orbScale = prefersReducedMotion
    ? 1
    : orbState === 'listening'
      ? 1 + audioEnergy * 0.28
      : orbState === 'thinking'
        ? 1.04
        : orbState === 'speaking'
          ? 1.08
          : 1;

  const statusHeadline =
    orbState === 'listening'
      ? `Listening · ${formatTimer(recordSeconds)}`
      : orbState === 'thinking'
        ? 'Thinking...'
        : orbState === 'speaking'
          ? 'Speaking...'
          : 'Tap the orb to speak';

  const lastTurn = turns[turns.length - 1];

  return (
    <AnimatePresence mode="wait">
      {!open ? (
        <motion.div
          key="voice-dock"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, y: 8, scale: 0.96 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          role="region"
          aria-label="BolaKhata Voice Call and AI Chat Dock"
          className="no-print fixed bottom-4 right-4 z-40 flex items-center bg-[#0F1B2D] text-white rounded-full shadow-xl border border-white/15 overflow-hidden p-1 gap-0.5"
        >
          <button
            type="button"
            onClick={() => onOpenChange(true)}
            aria-label="Start live AI Voice Call on this page (Alt+V)"
            className="inline-flex items-center gap-2 pl-2 pr-3.5 py-2 text-xs font-semibold rounded-full bg-[#10B981] hover:bg-[#0EA572] text-white transition-colors cursor-pointer min-h-[40px]"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>Voice Call</span>
            <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] bg-black/20 rounded-full font-mono-tabular">
              Alt+V
            </kbd>
          </button>

          {activeSection !== 'ai_assistant' && (
            <button
              type="button"
              onClick={() => onNavigate('ai_assistant')}
              aria-label="Open dedicated AI Text Chat page"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 rounded-full transition-colors cursor-pointer min-h-[40px]"
            >
              <MessageSquareText className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">AI Chat</span>
            </button>
          )}
        </motion.div>
      ) : (
        <motion.div
          key="voice-dialog"
          initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          role="dialog"
          aria-label="BolaKhata Live Voice Call"
          className="no-print fixed inset-0 sm:inset-auto sm:bottom-5 sm:right-5 z-50 sm:w-[400px] sm:h-[640px] max-h-screen sm:max-h-[88vh] bg-[#0B1526] text-white sm:rounded-[28px] shadow-2xl border border-white/10 flex flex-col overflow-hidden"
        >
          {/* Minimal Call Top Bar */}
          <div className="px-5 py-4 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <BolKhataAiAvatar size="sm" active={recording || speaking} thinking={processing} />
              <div className="min-w-0">
                <div className="text-xs font-display font-bold tracking-tight truncate">
                  BolaKhata Voice
                </div>
                <div className="text-[11px] text-slate-400 font-mono-tabular truncate">
                  {formatTimer(callSeconds)} · {activeSectionLabel}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-mono-tabular text-slate-400 px-2 py-1 rounded-full bg-white/5 border border-white/10">
                {voiceUsed}/{voiceLimit}
              </span>
              <button
                type="button"
                onClick={endCall}
                aria-label="Minimize call"
                className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Immersive Orb Stage */}
          <div className="flex-1 flex flex-col items-center justify-center px-6 relative min-h-0">
            <div className="relative flex items-center justify-center">
              {/* Outer Ambient Rings */}
              {!prefersReducedMotion && (
                <>
                  <motion.div
                    className={`absolute rounded-full border ${
                      orbState === 'listening'
                        ? 'border-[#10B981]/50'
                        : orbState === 'thinking'
                          ? 'border-sky-400/40'
                          : orbState === 'speaking'
                            ? 'border-emerald-300/50'
                            : 'border-white/10'
                    }`}
                    style={{ width: 210, height: 210 }}
                    animate={
                      orbState === 'idle'
                        ? { scale: [1, 1.05, 1], opacity: [0.35, 0.6, 0.35] }
                        : orbState === 'thinking'
                          ? { rotate: 360, scale: [1, 1.08, 1], opacity: [0.4, 0.75, 0.4] }
                          : { scale: [1, 1.16 + audioEnergy * 0.14, 1], opacity: [0.45, 0.9, 0.45] }
                    }
                    transition={{
                      repeat: Infinity,
                      duration: orbState === 'thinking' ? 2.4 : orbState === 'listening' ? 1.1 : 3.2,
                      ease: 'easeInOut',
                    }}
                  />
                  <motion.div
                    className="absolute rounded-full blur-2xl opacity-50"
                    style={{
                      width: 170,
                      height: 170,
                      background:
                        orbState === 'listening'
                          ? 'radial-gradient(circle, #10B981 0%, #059669 45%, transparent 72%)'
                          : orbState === 'thinking'
                            ? 'radial-gradient(circle, #38BDF8 0%, #10B981 55%, transparent 75%)'
                            : orbState === 'speaking'
                              ? 'radial-gradient(circle, #34D399 0%, #3B82F6 60%, transparent 78%)'
                              : 'radial-gradient(circle, #10B981 0%, #1E3352 55%, transparent 75%)',
                    }}
                    animate={{ scale: orbScale }}
                    transition={{ duration: 0.14, ease: 'easeOut' }}
                  />
                </>
              )}

              {/* Primary Interactive Voice Orb */}
              <motion.button
                type="button"
                onClick={recording ? stopAndSendSpeaking : startSpeaking}
                disabled={processing}
                aria-label={recording ? 'Stop and send voice' : 'Start speaking'}
                animate={{ scale: orbScale }}
                transition={{ duration: 0.14, ease: 'easeOut' }}
                className="relative w-36 h-36 rounded-full flex items-center justify-center shadow-2xl cursor-pointer disabled:opacity-70 focus:outline-none focus:ring-2 focus:ring-[#10B981]"
                style={{
                  background:
                    orbState === 'listening'
                      ? 'radial-gradient(circle at 32% 30%, #6EE7B7 0%, #10B981 42%, #064E3B 100%)'
                      : orbState === 'thinking'
                        ? 'radial-gradient(circle at 32% 30%, #BAE6FD 0%, #0EA5E9 45%, #1E293B 100%)'
                        : orbState === 'speaking'
                          ? 'radial-gradient(circle at 32% 30%, #A7F3D0 0%, #10B981 50%, #1D4ED8 100%)'
                          : 'radial-gradient(circle at 32% 30%, #34D399 0%, #0F766E 42%, #14243A 100%)',
                }}
              >
                <div className="flex items-end gap-1 h-9">
                  {levels.map((lvl, idx) => (
                    <span
                      key={idx}
                      className="w-1.5 rounded-full bg-white/90 transition-all duration-100"
                      style={{
                        height: `${
                          orbState === 'listening'
                            ? Math.max(20, lvl)
                            : orbState === 'thinking'
                              ? idx % 2 === 0
                                ? 55
                                : 32
                              : orbState === 'speaking'
                                ? 30 + ((idx * 17) % 55)
                                : 26
                        }%`,
                      }}
                    />
                  ))}
                </div>
              </motion.button>
            </div>

            {/* Crisp Live Status Caption */}
            <div className="mt-8 text-center space-y-1.5 max-w-xs">
              <div className="font-display text-base font-bold text-white tracking-tight">
                {statusHeadline}
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                {orbState === 'listening'
                  ? 'Tap orb or stop when finished. Nepali, English & Romanized supported.'
                  : orbState === 'thinking'
                    ? 'Matching entities and preparing verified double-entry preview...'
                    : lastTurn
                      ? lastTurn.reply
                      : 'Try: “Ram le 500 ko saman lagyo, 200 tiryo” or “Open reports”'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 w-full max-w-xs p-2.5 rounded-xl bg-red-950/70 border border-red-400/30 text-xs text-red-200 flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            {/* Transcript / Proposal Expand Pill */}
            {(turns.length > 0 || activeProposal) && (
              <button
                type="button"
                onClick={() => setTranscriptOpen((v) => !v)}
                className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-medium text-slate-200 cursor-pointer"
              >
                <span>
                  {activeProposal
                    ? 'Review Confirmation Card'
                    : transcriptOpen
                      ? 'Hide Transcript'
                      : `Show Transcript (${turns.length})`}
                </span>
                {transcriptOpen ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>

          {/* Slide-Up Transcript & Proposal Drawer */}
          <AnimatePresence>
            {transcriptOpen && (turns.length > 0 || activeProposal) && (
              <motion.div
                initial={{ y: 24, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 24, opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="max-h-[55%] overflow-y-auto bg-white text-[#172033] rounded-t-3xl p-4 space-y-3 border-t border-white/20"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-display font-bold text-[#14243A]">
                    Call Transcript
                  </span>
                  <button
                    type="button"
                    onClick={() => setTranscriptOpen(false)}
                    className="text-xs text-slate-500 hover:text-[#14243A] cursor-pointer"
                  >
                    Hide
                  </button>
                </div>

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
                        ...prev.slice(-6),
                        { id: proposalId, spoken: promptUsed, reply: replyMessage, navigateTo },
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

                {turns
                  .slice()
                  .reverse()
                  .map((turn) => (
                    <div key={turn.id} className="space-y-1.5 text-xs">
                      <div className="flex justify-end">
                        <div className="bg-[#14243A] text-white px-3 py-1.5 rounded-2xl rounded-tr-sm max-w-[88%]">
                          {turn.spoken}
                        </div>
                      </div>
                      <div className="bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 rounded-2xl rounded-tl-sm flex items-center justify-between gap-2">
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
              </motion.div>
            )}
          </AnimatePresence>

          {/* Circular ChatGPT-Style Call Action Dock */}
          <div className="px-6 py-5 bg-[#08101E] border-t border-white/10 flex items-center justify-around gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                const next = !voiceReadback;
                setVoiceReadback(next);
                if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                  window.speechSynthesis.cancel();
                  setSpeaking(false);
                }
              }}
              title={voiceReadback ? 'Mute voice reply' : 'Enable voice reply'}
              aria-label={voiceReadback ? 'Mute voice reply' : 'Enable voice reply'}
              className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                voiceReadback
                  ? 'bg-white/10 hover:bg-white/20 text-[#10B981]'
                  : 'bg-white/10 hover:bg-white/20 text-slate-400'
              }`}
            >
              {voiceReadback ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            </button>

            {recording ? (
              <button
                type="button"
                onClick={cancelSpeaking}
                aria-label="Cancel utterance"
                className="w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            ) : (
              activeSection !== 'ai_assistant' && (
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('ai_assistant');
                    endCall();
                  }}
                  title="Switch to AI Chat"
                  aria-label="Switch to AI Text Chat"
                  className="w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center cursor-pointer"
                >
                  <MessageSquareText className="w-5 h-5" />
                </button>
              )
            )}

            <button
              type="button"
              onClick={recording ? stopAndSendSpeaking : startSpeaking}
              disabled={processing}
              aria-label={recording ? 'Stop and send recording' : 'Tap to speak'}
              className={`w-14 h-14 rounded-full flex items-center justify-center text-white shadow-lg transition-transform active:scale-95 cursor-pointer disabled:opacity-50 ${
                recording ? 'bg-amber-500 hover:bg-amber-600' : 'bg-[#10B981] hover:bg-[#0EA572]'
              }`}
            >
              {recording ? (
                <Square className="w-5 h-5 fill-current" />
              ) : (
                <Mic className="w-6 h-6" />
              )}
            </button>

            <button
              type="button"
              onClick={endCall}
              aria-label="End Voice Call"
              className="w-12 h-12 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center cursor-pointer"
            >
              <PhoneOff className="w-5 h-5" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
