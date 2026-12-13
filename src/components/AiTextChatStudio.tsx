import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  ArrowUp,
  Camera,
  Check,
  Copy,
  Mic,
  MicOff,
  PhoneCall,
  Plus,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import type { BusinessSnapshot, NavSection } from '../types/bolkhata';
import { BolKhataAiAvatar } from './BolKhataAiAvatar';
import { ProposalConfirmationCard, type AiProposalData } from './ProposalConfirmationCard';

interface ChatTurn {
  id: string;
  prompt: string;
  response: string;
  navigateTo?: NavSection;
  timestamp: string;
}

interface AiTextChatStudioProps {
  snapshot: BusinessSnapshot;
  initialPrompt?: string | null;
  onInitialPromptConsumed?: () => void;
  onSuccessRefresh: () => Promise<void>;
  onQuotaBlocked: () => void;
  onNavigate?: (section: NavSection) => void;
  onStartVoiceCall?: () => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const PROMPT_GROUPS = [
  {
    title: 'Sales & Credit Khata',
    prompts: [
      'Ram le 500 ko saman lagyo, 200 tiryo',
      'Sita paid 1500 via eSewa for credit balance',
    ],
  },
  {
    title: 'Bills, Contacts & Stock',
    prompts: [
      'Create a bill for Sita 2 Rice at 250 with VAT',
      'Add customer Hari phone 9841223344',
    ],
  },
  {
    title: 'Ledger Queries & Expenses',
    prompts: [
      'Bijuli bill 850 cash tiryo',
      'Show total sales summary and pending customer due',
    ],
  },
];

export const AiTextChatStudio: React.FC<AiTextChatStudioProps> = ({
  snapshot,
  initialPrompt,
  onInitialPromptConsumed,
  onSuccessRefresh,
  onQuotaBlocked,
  onNavigate,
  onStartVoiceCall,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [textInput, setTextInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeProposal, setActiveProposal] = useState<AiProposalData | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const lastSubmittedPromptRef = useRef<string>('');

  const interpretPayload = async (body: Record<string, unknown>, fallbackPrompt?: string) => {
    setLoading(true);
    setError(null);
    if (fallbackPrompt) {
      lastSubmittedPromptRef.current = fallbackPrompt;
    }
    try {
      const res = await authFetch(`/api/businesses/${snapshot.business.id}/ai/interpret`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.code === 'QUOTA_EXCEEDED') {
          onQuotaBlocked();
        }
        throw new Error(json.error || 'Could not interpret message.');
      }
      setActiveProposal(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI processing failed.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim()) {
      const clean = initialPrompt.trim();
      setTextInput(clean);
      onInitialPromptConsumed?.();
      void interpretPayload({ mode: 'text', text: clean }, clean);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [turns, activeProposal, loading]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(160, textareaRef.current.scrollHeight)}px`;
    }
  }, [textInput]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const submitCommand = async (overrideText?: string) => {
    const clean = (overrideText ?? textInput).trim();
    if (!clean || loading) return;
    await interpretPayload({ mode: 'text', text: clean }, clean);
  };

  const handleTextSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitCommand();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitCommand();
    }
  };

  const toggleDictation = () => {
    if (dictating && recognitionRef.current) {
      recognitionRef.current.stop();
      setDictating(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      setError('Browser dictation is not available here. Use Voice Call or type below.');
      return;
    }
    setError(null);
    const rec = new SR();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const spoken = ev.results?.[0]?.[0]?.transcript || '';
      if (spoken) {
        setTextInput((prev) => (prev ? `${prev} ${spoken}` : spoken));
      }
    };
    rec.onerror = () => setDictating(false);
    rec.onend = () => setDictating(false);
    recognitionRef.current = rec;
    setDictating(true);
    rec.start();
  };

  const copyReply = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleReceiptUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = async () => {
      const result = String(reader.result || '');
      const base64 = result.split(',')[1];
      if (base64) {
        await interpretPayload(
          {
            mode: 'receipt',
            base64Data: base64,
            mimeType: file.type || 'image/jpeg',
          },
          `Scanned receipt: ${file.name}`,
        );
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const plan = snapshot.subscriptionPlans.find((p) => p.code === snapshot.business.subscriptionTier);
  const voiceLimit = plan?.voiceMonthlyLimit ?? 5;
  const voiceUsed = snapshot.business.aiVoiceUsedMonth;

  return (
    <div
      className="bg-white border border-[#E2E8F0] rounded-2xl flex flex-col min-h-[calc(100vh-11rem)]"
      role="region"
      aria-label="BolaKhata Dedicated AI Text Chat"
    >
      {/* Top Studio Header */}
      <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <BolKhataAiAvatar size="md" thinking={loading} />
          <div>
            <h1 className="font-display text-base sm:text-lg font-bold text-[#14243A]">
              BolaKhata AI Chat
            </h1>
            <p className="text-xs text-slate-500">
              Multilingual assistant &amp; receipt scanner · Double-entry preview before posting
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-mono-tabular text-slate-500 mr-1">
            Quota: <strong className="text-[#14243A]">{voiceUsed}</strong> / {voiceLimit}
          </span>
          {(turns.length > 0 || activeProposal) && (
            <button
              type="button"
              onClick={() => {
                setTurns([]);
                setActiveProposal(null);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#14243A] border border-[#E2E8F0] hover:bg-[#F8FAFC] rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Chat</span>
            </button>
          )}
          {onStartVoiceCall && (
            <button
              type="button"
              onClick={onStartVoiceCall}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#10B981] hover:bg-[#0EA572] text-white text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Live Voice Call</span>
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Thread / Welcome Canvas */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
        {turns.length === 0 && !activeProposal && !loading ? (
          <div className="max-w-3xl mx-auto py-8 space-y-7">
            <div className="text-center space-y-3">
              <div className="flex justify-center">
                <BolKhataAiAvatar size="lg" thinking={loading} />
              </div>
              <h2 className="font-display text-2xl font-bold text-[#14243A] text-balance">
                How can I help with {snapshot.business.name}?
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 max-w-lg mx-auto leading-relaxed">
                Speak or type in English, Nepali, or Romanized Nepali — or scan a receipt photo. Every
                action shows a verified preview before posting to your double-entry ledger.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {PROMPT_GROUPS.map((group, gIdx) => (
                <motion.div
                  key={group.title}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: gIdx * 0.05 }}
                  className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4 space-y-2.5"
                >
                  <div className="text-xs font-semibold text-[#14243A]">{group.title}</div>
                  <div className="space-y-2">
                    {group.prompts.map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => {
                          setTextInput(sample);
                          void submitCommand(sample);
                        }}
                        className="w-full text-left text-xs px-3 py-2.5 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#10B981] hover:bg-emerald-50/30 text-slate-700 transition-colors cursor-pointer"
                      >
                        {sample}
                      </button>
                    ))}
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-5">
            {turns.map((turn) => (
              <motion.div
                key={turn.id}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="space-y-3"
              >
                <div className="flex justify-end">
                  <div className="bg-[#14243A] text-white text-sm px-4 py-2.5 rounded-3xl rounded-br-md max-w-[82%] leading-relaxed">
                    {turn.prompt}
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <BolKhataAiAvatar size="sm" className="mt-0.5" />
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="text-sm text-[#172033] leading-relaxed">{turn.response}</div>
                    <div className="flex items-center gap-3 text-[11px] text-slate-400">
                      <span className="font-mono-tabular">{turn.timestamp}</span>
                      <button
                        type="button"
                        onClick={() => void copyReply(turn.id, turn.response)}
                        className="inline-flex items-center gap-1 hover:text-[#14243A] cursor-pointer"
                      >
                        {copiedId === turn.id ? (
                          <>
                            <Check className="w-3 h-3 text-[#10B981]" />
                            <span className="text-[#10B981]">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                      {turn.navigateTo && onNavigate && (
                        <button
                          type="button"
                          onClick={() => onNavigate(turn.navigateTo!)}
                          className="inline-flex items-center gap-1 font-semibold text-[#10B981] hover:underline cursor-pointer"
                        >
                          <span>Open {turn.navigateTo}</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}

            {loading && (
              <div className="flex items-center gap-3 px-1">
                <BolKhataAiAvatar size="sm" thinking />
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <div className="flex items-end gap-1 h-4" aria-hidden="true">
                    {[0, 1, 2].map((bar) => (
                      <motion.span
                        key={bar}
                        className="w-1 bg-[#10B981] rounded-full"
                        animate={
                          prefersReducedMotion
                            ? { height: '10px' }
                            : { height: ['5px', '14px', '5px'] }
                        }
                        transition={{
                          repeat: Infinity,
                          duration: 0.75,
                          delay: bar * 0.14,
                          ease: 'easeInOut',
                        }}
                      />
                    ))}
                  </div>
                  <span>Thinking &amp; preparing double-entry preview...</span>
                </div>
              </div>
            )}

            {activeProposal && (
              <ProposalConfirmationCard
                businessId={snapshot.business.id}
                currency={snapshot.business.currency}
                businessName={snapshot.business.name}
                activeProposal={activeProposal}
                promptFallback={lastSubmittedPromptRef.current || textInput.trim()}
                onConfirmed={async ({
                  proposalId,
                  promptUsed,
                  replyMessage,
                  navigateTo,
                  shouldNavigate,
                }) => {
                  setTurns((prev) => [
                    ...prev,
                    {
                      id: proposalId,
                      prompt: promptUsed,
                      response: replyMessage,
                      navigateTo,
                      timestamp: new Date().toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      }),
                    },
                  ]);
                  setActiveProposal(null);
                  setTextInput('');
                  await onSuccessRefresh();
                  if (shouldNavigate && navigateTo && onNavigate) {
                    onNavigate(navigateTo);
                  }
                }}
                onDiscarded={() => setActiveProposal(null)}
                onError={(msg) => setError(msg)}
              />
            )}
          </div>
        )}
      </div>

      {/* ChatGPT-Style Floating Rounded Composer */}
      <div className="px-6 py-4 bg-white border-t border-[#E2E8F0] rounded-b-2xl">
        <div className="max-w-3xl mx-auto space-y-2.5">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form
            onSubmit={handleTextSubmit}
            className="rounded-3xl border border-[#E2E8F0] bg-[#F8FAFC] focus-within:bg-white focus-within:border-[#14243A] shadow-sm transition-all px-3.5 py-2.5 space-y-2"
          >
            <textarea
              ref={textareaRef}
              rows={1}
              aria-label="Message BolaKhata AI Chat"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder='Message BolaKhata AI: "Ram le 500 ko saman lagyo, 200 tiryo"'
              className="w-full bg-transparent text-sm text-[#172033] placeholder:text-slate-400 resize-none focus:outline-none px-1.5 pt-1 leading-relaxed"
            />

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={handleReceiptUpload}
            />

            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={loading}
                  aria-label="Upload or scan receipt image"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium text-slate-600 hover:bg-slate-200/70 hover:text-[#14243A] transition-colors cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span className="hidden sm:inline">Receipt</span>
                </button>
                <button
                  type="button"
                  onClick={toggleDictation}
                  disabled={loading}
                  aria-label={dictating ? 'Stop voice dictation' : 'Dictate message'}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                    dictating
                      ? 'bg-red-100 text-red-700'
                      : 'text-slate-600 hover:bg-slate-200/70 hover:text-[#14243A]'
                  }`}
                >
                  {dictating ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  <span className="hidden sm:inline">{dictating ? 'Listening...' : 'Dictate'}</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                {onStartVoiceCall && !textInput.trim() ? (
                  <button
                    type="button"
                    onClick={onStartVoiceCall}
                    aria-label="Start live Voice Call"
                    className="w-9 h-9 rounded-full bg-[#10B981] hover:bg-[#0EA572] text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <PhoneCall className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={loading || !textInput.trim()}
                    aria-label="Send message to BolaKhata AI"
                    className="w-9 h-9 rounded-full bg-[#14243A] hover:bg-[#1E3352] text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-35"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
