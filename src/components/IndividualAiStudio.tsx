import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ImagePlus,
  MessageSquareText,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Plus,
  ShieldCheck,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatMoney } from '../lib/i18n';
import {
  parseMultiBreathPersonalCommand,
  PAYMENT_METHOD_LABELS,
  toMinor,
} from '../lib/individual-store';
import type {
  BolaPersona,
  FriendContact,
  IndividualNavSection,
  ParsedPersonalCommand,
  PaymentMethod,
} from '../types/individual';
import { BolKhataAiAvatar } from './BolKhataAiAvatar';

interface IndividualAiContextPayload {
  currency: string;
  persona?: BolaPersona;
  streakCount?: number;
  dailySafeMinor?: number;
  friends: Array<{ name: string; netMinor: number }>;
  monthlyIncomeMinor: number;
  monthlyExpenseMinor: number;
  totalLeniMinor: number;
  totalDeniMinor: number;
}

interface IndividualChatTurn {
  id: string;
  prompt: string;
  reply: string;
  timestamp: string;
  source: 'gemini' | 'offline';
  actions: ParsedPersonalCommand[];
  applied?: boolean;
}

interface IndividualAiSharedProps {
  currency: string;
  persona?: BolaPersona;
  onChangePersona?: (next: BolaPersona) => void;
  friends: FriendContact[];
  context: IndividualAiContextPayload;
  onApplyCommand: (cmd: ParsedPersonalCommand, isVoiceLog?: boolean) => void;
  onNavigate?: (sec: IndividualNavSection) => void;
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

const STARTER_GROUPS = [
  {
    title: 'Split & Roast (Voice Bills)',
    prompts: [
      'Aaja chiya ra momo ko 600 maile tire, Roshan, Sita ra ma thiyau',
      'Futsal ko 1500 maile tire, Aarav, Sita ra ma thiyau',
    ],
  },
  {
    title: 'One-Breath Multi-Router',
    prompts: [
      'Mero chiya 100, pasal ko dudh 1200, ani Roshan le 500 udharo lagyo',
      'Pathao ride 150 cash, Freelance payout 8000 bank',
    ],
  },
  {
    title: 'Chill Dai / Didi Tips',
    prompts: ['How much do my friends owe me right now?', 'Roast my spending this month gently'],
  },
];

interface ServerAiResult {
  kind: 'udharo' | 'tx' | 'split' | 'multi' | 'advice';
  replyText: string;
  friendName?: string | null;
  udharoType?: 'lent' | 'borrowed' | 'returned_in' | 'returned_out' | null;
  txType?: 'income' | 'expense' | null;
  category?: string | null;
  amountMajor?: number | null;
  method?: PaymentMethod;
  summary?: string | null;
  targetMode?: 'personal' | 'business_note';
  splitTitle?: string | null;
  participantNames?: string[] | null;
  actions?: Array<{
    kind: 'udharo' | 'tx' | 'split';
    targetMode?: 'personal' | 'business_note';
    friendName?: string | null;
    udharoType?: 'lent' | 'borrowed' | 'returned_in' | 'returned_out' | null;
    txType?: 'income' | 'expense' | null;
    category?: string | null;
    amountMajor: number;
    method?: PaymentMethod;
    splitTitle?: string | null;
    participantNames?: string[] | null;
    summary?: string | null;
  }> | null;
}

function mapActionItem(rawText: string, item: NonNullable<ServerAiResult['actions']>[number]): ParsedPersonalCommand | null {
  const amount = typeof item.amountMajor === 'number' && item.amountMajor > 0 ? item.amountMajor : 0;
  if (amount <= 0) return null;
  const method: PaymentMethod = item.method || 'cash';
  const date = new Date().toISOString().slice(0, 10);

  if (item.kind === 'split' && Array.isArray(item.participantNames) && item.participantNames.length > 0) {
    const names = item.participantNames.map((n) => n.trim()).filter(Boolean);
    const title = (item.splitTitle || 'Group Split').trim();
    return {
      kind: 'split',
      rawText,
      splitTitle: title,
      participantNames: names,
      includesMe: true,
      amountMinor: toMinor(amount),
      method,
      date,
      note: rawText,
      targetMode: item.targetMode || 'personal',
      summary: item.summary || `Split "${title}" (${amount.toFixed(0)}) across You + ${names.join(', ')}`,
    };
  }
  if (item.kind === 'udharo' && item.friendName?.trim()) {
    const type = item.udharoType || 'lent';
    return {
      kind: 'udharo',
      rawText,
      friendName: item.friendName.trim(),
      udharoType: type,
      amountMinor: toMinor(amount),
      method,
      date,
      note: rawText,
      targetMode: item.targetMode || 'personal',
      summary:
        item.summary ||
        `${type === 'lent' ? 'Lent to' : type === 'borrowed' ? 'Borrowed from' : type === 'returned_in' ? 'Received from' : 'Repaid to'} ${item.friendName.trim()} (${amount.toFixed(0)})`,
    };
  }
  if (item.kind === 'tx') {
    const txType = item.txType || 'expense';
    const category = item.category || 'Other';
    return {
      kind: 'tx',
      rawText,
      txType,
      category,
      amountMinor: toMinor(amount),
      method,
      date,
      note: rawText,
      targetMode: item.targetMode || 'personal',
      summary:
        item.summary ||
        `${item.targetMode === 'business_note' ? '[Shop Note] ' : ''}${txType === 'income' ? 'Income' : 'Expense'} · ${category} (${amount.toFixed(0)})`,
    };
  }
  return null;
}

function mapServerResultToCommands(rawText: string, res: ServerAiResult): ParsedPersonalCommand[] {
  if (res.kind === 'advice') return [];
  if (res.kind === 'multi' && Array.isArray(res.actions) && res.actions.length > 0) {
    return res.actions
      .map((a) => mapActionItem(rawText, a))
      .filter((x): x is ParsedPersonalCommand => Boolean(x));
  }
  if (res.kind === 'split' && res.amountMajor && res.amountMajor > 0) {
    const cmd = mapActionItem(rawText, {
      kind: 'split',
      amountMajor: res.amountMajor,
      method: res.method,
      splitTitle: res.splitTitle,
      participantNames: res.participantNames,
      summary: res.summary,
    });
    return cmd ? [cmd] : [];
  }
  if ((res.kind === 'udharo' || res.kind === 'tx') && res.amountMajor && res.amountMajor > 0) {
    const cmd = mapActionItem(rawText, {
      kind: res.kind,
      friendName: res.friendName,
      udharoType: res.udharoType,
      txType: res.txType,
      category: res.category,
      amountMajor: res.amountMajor,
      method: res.method,
      summary: res.summary,
    });
    return cmd ? [cmd] : [];
  }
  return [];
}

async function runIndividualAssistant(
  input: { mode: 'text' | 'audio' | 'image'; text?: string; base64Data?: string; mimeType?: string },
  friends: FriendContact[],
  context: IndividualAiContextPayload,
): Promise<{
  reply: string;
  source: 'gemini' | 'offline';
  actions: ParsedPersonalCommand[];
  action: ParsedPersonalCommand | null;
  notice?: string;
}> {
  try {
    const res = await authFetch('/api/ai/individual', {
      method: 'POST',
      body: JSON.stringify({ ...input, context }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      result?: ServerAiResult;
      code?: string;
      error?: string;
    };
    if (res.ok && json.result) {
      const promptText =
        input.text || (input.mode === 'image' ? 'Payment screenshot / receipt' : 'Voice message');
      const actions = mapServerResultToCommands(promptText, json.result);
      return {
        reply: json.result.replyText,
        source: 'gemini',
        actions,
        action: actions[0] ?? null,
      };
    }
    if (input.mode === 'text' && input.text) {
      const locals = parseMultiBreathPersonalCommand(input.text, friends);
      if (locals.length > 0) {
        const personaIntro =
          context.persona === 'smart_munim'
            ? `Drafted ${locals.length} entry${locals.length > 1 ? ' items' : ''} offline — please review and confirm:`
            : `Got it bro! Drafted ${locals.length} item${locals.length > 1 ? 's' : ''} offline — tap Confirm & Save below:`;
        return {
          reply: personaIntro,
          source: 'offline',
          actions: locals,
          action: locals[0],
          notice: json.error,
        };
      }
      return {
        reply:
          json.error ||
          `Online AI is unavailable right now. Live summary — Leni: ${formatMoney(context.totalLeniMinor, context.currency)}, Deni: ${formatMoney(context.totalDeniMinor, context.currency)}, Daily Safe-to-Spend: ${formatMoney(context.dailySafeMinor ?? 0, context.currency)}.`,
        source: 'offline',
        actions: [],
        action: null,
        notice: json.error,
      };
    }
    throw new Error(
      json.error ||
        (input.mode === 'image'
          ? 'Receipt/QR screenshot parsing requires GEMINI_API_KEY.'
          : 'Voice AI requires online Gemini access (GEMINI_API_KEY).'),
    );
  } catch (err) {
    if (input.mode === 'text' && input.text) {
      const locals = parseMultiBreathPersonalCommand(input.text, friends);
      if (locals.length > 0) {
        return {
          reply: `Drafted ${locals.length} item${locals.length > 1 ? 's' : ''} offline — tap Confirm & Save below:`,
          source: 'offline',
          actions: locals,
          action: locals[0],
        };
      }
    }
    throw err instanceof Error ? err : new Error('Could not reach assistant.');
  }
}

export const IndividualAiChatStudio: React.FC<
  IndividualAiSharedProps & { onStartVoiceCall?: () => void }
> = ({ currency, persona = 'chill_dai', onChangePersona, friends, context, onApplyCommand, onStartVoiceCall }) => {
  const prefersReducedMotion = useReducedMotion();
  const [textInput, setTextInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [turns, setTurns] = useState<IndividualChatTurn[]>([]);
  const [dailyQuota, setDailyQuota] = useState<{ used: number; remaining: number; limit: number }>({
    used: 0,
    remaining: 5,
    limit: 5,
  });
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    let active = true;
    authFetch('/api/ai/individual/quota')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active && json?.dailyQuota) {
          setDailyQuota({
            used: Number(json.dailyQuota.used ?? 0),
            remaining: Number(json.dailyQuota.remaining ?? 5),
            limit: Number(json.dailyQuota.limit ?? 5),
          });
        }
      })
      .catch(() => {
        // ignore quota fetch errors offline
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [turns, loading]);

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

  const submitPrompt = async (overrideText?: string) => {
    const clean = (overrideText ?? textInput).trim();
    if (!clean || loading) return;
    setLoading(true);
    setError(null);
    setTextInput('');
    try {
      const outcome = await runIndividualAssistant(
        { mode: 'text', text: clean },
        friends,
        { ...context, persona },
      );
      if (outcome.source === 'gemini') {
        setDailyQuota((q) => ({
          ...q,
          used: Math.min(q.limit, q.used + 1),
          remaining: Math.max(0, q.remaining - 1),
        }));
      }
      setTurns((prev) => [
        ...prev,
        {
          id: `t_${Date.now()}`,
          prompt: clean,
          reply: outcome.reply,
          source: outcome.source,
          actions: outcome.actions,
          applied: false,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assistant error.');
    } finally {
      setLoading(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || loading) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Upload a PNG, JPEG, or WebP screenshot or receipt.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read image.'));
        reader.readAsDataURL(file);
      });
      const base64Data = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      const outcome = await runIndividualAssistant(
        { mode: 'image', base64Data, mimeType: file.type },
        friends,
        { ...context, persona },
      );
      setTurns((prev) => [
        ...prev,
        {
          id: `t_${Date.now()}`,
          prompt: `Screenshot scan: ${file.name}`,
          reply: outcome.reply,
          source: outcome.source,
          actions: outcome.actions,
          applied: false,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not scan screenshot.');
    } finally {
      setLoading(false);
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
      setError('Browser dictation is unavailable here. Use Voice Call or type below.');
      return;
    }
    setError(null);
    const rec = new SR();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const spoken = ev.results?.[0]?.[0]?.transcript || '';
      if (spoken) setTextInput((prev) => (prev ? `${prev} ${spoken}` : spoken));
    };
    rec.onerror = () => setDictating(false);
    rec.onend = () => setDictating(false);
    recognitionRef.current = rec;
    setDictating(true);
    rec.start();
  };

  const handleConfirmAll = (turnId: string, actions: ParsedPersonalCommand[]) => {
    for (const act of actions) {
      onApplyCommand(act, true);
    }
    setTurns((prev) => prev.map((t) => (t.id === turnId ? { ...t, applied: true } : t)));
  };

  const copyReply = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl flex flex-col min-h-[calc(100vh-11rem)]">
      <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BolKhataAiAvatar size="md" thinking={loading} />
          <div>
            <h1 className="font-display text-base sm:text-lg font-bold text-[#14243A]">
              BolaKhata Personal AI
            </h1>
            <p className="text-xs text-slate-500">
              Free plan: <strong className="text-[#14243A] font-mono-tabular">{dailyQuota.remaining}/{dailyQuota.limit}</strong> AI replies left today · resets daily
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onChangePersona && (
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100">
              <button
                type="button"
                onClick={() => onChangePersona('chill_dai')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                  persona === 'chill_dai' ? 'bg-[#14243A] text-white' : 'text-slate-600 hover:text-[#14243A]'
                }`}
              >
                Chill Dai/Didi
              </button>
              <button
                type="button"
                onClick={() => onChangePersona('smart_munim')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                  persona === 'smart_munim' ? 'bg-[#14243A] text-white' : 'text-slate-600 hover:text-[#14243A]'
                }`}
              >
                Smart Munim
              </button>
            </div>
          )}
          {turns.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setTurns([]);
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
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#10B981] hover:bg-[#0EA572] text-white text-xs font-semibold rounded-full cursor-pointer"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Live Voice Call</span>
            </button>
          )}
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
        {turns.length === 0 && !loading ? (
          <div className="max-w-3xl mx-auto py-8 space-y-7">
            <div className="text-center space-y-3">
              <div className="flex justify-center">
                <BolKhataAiAvatar size="lg" />
              </div>
              <h2 className="font-display text-2xl font-bold text-[#14243A]">
                What should we track or check today?
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 max-w-lg mx-auto">
                Chat naturally about personal expenses, salary, or friends udharo — works with live
                Gemini AI online and quick local parsing offline.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {STARTER_GROUPS.map((g, idx) => (
                <motion.div
                  key={g.title}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: idx * 0.05 }}
                  className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4 space-y-2.5"
                >
                  <div className="text-xs font-semibold text-[#14243A]">{g.title}</div>
                  <div className="space-y-2">
                    {g.prompts.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => void submitPrompt(p)}
                        className="w-full text-left text-xs px-3 py-2.5 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#10B981] text-slate-700 transition-colors cursor-pointer"
                      >
                        {p}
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
                className="space-y-3"
              >
                <div className="flex justify-end">
                  <div className="bg-[#14243A] text-white text-sm px-4 py-2.5 rounded-3xl rounded-br-md max-w-[82%]">
                    {turn.prompt}
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <BolKhataAiAvatar size="sm" className="mt-0.5" />
                  <div className="flex-1 min-w-0 space-y-2.5">
                    <div className="text-sm text-[#172033] leading-relaxed">{turn.reply}</div>

                    {turn.actions.length > 0 && (
                      <div className="bg-[#F8FAFC] border border-[#10B981]/50 rounded-2xl p-3.5 space-y-2.5">
                        <div className="space-y-2">
                          {turn.actions.map((act, idx) => (
                            <div
                              key={`${turn.id}_a_${idx}`}
                              className="flex items-start gap-2.5 min-w-0 text-xs"
                            >
                              <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                              <div className="min-w-0">
                                <div className="font-semibold text-[#14243A]">{act.summary}</div>
                                <div className="text-slate-500 mt-0.5 font-mono-tabular">
                                  {formatMoney(act.amountMinor, currency)} ·{' '}
                                  {PAYMENT_METHOD_LABELS[act.method]}
                                  {act.targetMode === 'business_note' ? ' · Shop Note' : ''}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="flex items-center justify-end pt-1 border-t border-slate-200/70">
                          {turn.applied ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#10B981]">
                              <Check className="w-3.5 h-3.5" /> Saved (+15 XP)
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleConfirmAll(turn.id, turn.actions)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#10B981] hover:bg-[#0EA572] text-white text-xs font-semibold rounded-lg cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>
                                {turn.actions.length > 1
                                  ? `Approve All (${turn.actions.length})`
                                  : 'Confirm & Save'}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center gap-3 text-[11px] text-slate-400">
                      <span className="font-mono-tabular">{turn.timestamp}</span>
                      <span>{turn.source === 'gemini' ? 'Gemini AI' : 'Offline Parse'}</span>
                      <button
                        type="button"
                        onClick={() => void copyReply(turn.id, turn.reply)}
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
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}

            {loading && (
              <div className="flex items-center gap-3 px-1">
                <BolKhataAiAvatar size="sm" thinking />
                <span className="text-xs text-slate-500">Thinking...</span>
              </div>
            )}
          </div>
        )}
      </div>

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
            onSubmit={(e) => {
              e.preventDefault();
              void submitPrompt();
            }}
            className="rounded-3xl border border-[#E2E8F0] bg-[#F8FAFC] focus-within:bg-white focus-within:border-[#14243A] shadow-sm transition-all px-3.5 py-2.5 space-y-2"
          >
            <textarea
              ref={textareaRef}
              rows={1}
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void submitPrompt();
                }
              }}
              placeholder='Message Personal AI: "Sita lai 1500 udharo diye" or "Lunch 350 eSewa"'
              className="w-full bg-transparent text-sm text-[#172033] placeholder:text-slate-400 resize-none focus:outline-none px-1.5 pt-1"
            />
            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1.5">
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleImageUpload(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium text-slate-600 hover:bg-slate-200/70 hover:text-[#14243A] cursor-pointer"
                  title="Scan eSewa, Khalti, Fonepay screenshot or receipt"
                >
                  <ImagePlus className="w-4 h-4" />
                  <span>Scan Screenshot</span>
                </button>
                <button
                  type="button"
                  onClick={toggleDictation}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium cursor-pointer ${
                    dictating
                      ? 'bg-red-100 text-red-700'
                      : 'text-slate-600 hover:bg-slate-200/70 hover:text-[#14243A]'
                  }`}
                >
                  {dictating ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  <span>{dictating ? 'Listening...' : 'Dictate'}</span>
                </button>
              </div>

              {onStartVoiceCall && !textInput.trim() ? (
                <button
                  type="button"
                  onClick={onStartVoiceCall}
                  aria-label="Start live Voice Call"
                  className="w-9 h-9 rounded-full bg-[#10B981] hover:bg-[#0EA572] text-white flex items-center justify-center cursor-pointer"
                >
                  <PhoneCall className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={loading || !textInput.trim()}
                  aria-label="Send message"
                  className="w-9 h-9 rounded-full bg-[#14243A] hover:bg-[#1E3352] text-white flex items-center justify-center cursor-pointer disabled:opacity-35"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export const IndividualVoiceCallCopilot: React.FC<
  IndividualAiSharedProps & {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    activeSection: IndividualNavSection;
  }
> = ({ open, onOpenChange, activeSection, currency, friends, context, onApplyCommand, onNavigate }) => {
  const prefersReducedMotion = useReducedMotion();
  const [callSeconds, setCallSeconds] = useState(0);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [processing, setProcessing] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceReadback, setVoiceReadback] = useState(true);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [audioEnergy, setAudioEnergy] = useState(0);
  const [levels, setLevels] = useState<number[]>([22, 34, 28, 42, 30, 36, 24]);
  const [error, setError] = useState<string | null>(null);
  const [turns, setTurns] = useState<IndividualChatTurn[]>([]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const discardOnStopRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const speechRecRef = useRef<SpeechRecognitionInstance | null>(null);
  const spokenTranscriptRef = useRef('');

  const orbState = recording ? 'listening' : processing ? 'thinking' : speaking ? 'speaking' : 'idle';

  const speakAloud = useCallback(
    (text: string) => {
      if (!voiceReadback || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.rate = 1.02;
        u.onstart = () => setSpeaking(true);
        u.onend = () => setSpeaking(false);
        u.onerror = () => setSpeaking(false);
        window.speechSynthesis.speak(u);
      } catch {
        setSpeaking(false);
      }
    },
    [voiceReadback],
  );

  const cleanupAudio = useCallback(() => {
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
    try {
      speechRecRef.current?.stop();
    } catch {
      // ignore
    }
    speechRecRef.current = null;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      discardOnStopRef.current = true;
      mediaRecorderRef.current.stop();
    }
    cleanupAudio();
    setRecording(false);
    setProcessing(false);
    setSpeaking(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    onOpenChange(false);
  }, [cleanupAudio, onOpenChange]);

  useEffect(() => {
    if (!open) {
      setCallSeconds(0);
      return;
    }
    const t = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [open]);

  useEffect(() => {
    if (!recording) {
      setRecordSeconds(0);
      return;
    }
    const t = setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [recording]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        if (open) endCall();
        else onOpenChange(true);
      } else if (e.key === 'Escape' && open) {
        endCall();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, endCall, onOpenChange]);

  const sendAudio = async (base64Data: string, mimeType: string) => {
    setProcessing(true);
    setError(null);
    const liveTranscript = spokenTranscriptRef.current.trim();
    try {
      const outcome = await runIndividualAssistant(
        { mode: 'audio', base64Data, mimeType },
        friends,
        context,
      );
      setTurns((prev) => [
        ...prev.slice(-6),
        {
          id: `v_${Date.now()}`,
          prompt: liveTranscript || 'Voice message',
          reply: outcome.reply,
          source: outcome.source,
          actions: outcome.actions,
          applied: false,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      if (outcome.actions.length > 0) setTranscriptOpen(true);
      speakAloud(outcome.reply);
    } catch (err) {
      // Seamless local fallback via browser Web Speech transcript when GEMINI_API_KEY isn't set yet
      if (liveTranscript) {
        const locals = parseMultiBreathPersonalCommand(liveTranscript, friends);
        const reply =
          locals.length > 0
            ? `Heard "${liveTranscript}". Drafted ${locals.length} item${locals.length > 1 ? 's' : ''} — tap Save to confirm.`
            : `Heard "${liveTranscript}". Mention an amount (like "Momo 350" or "Roshan lai 500 diye") to draft a quick entry.`;
        setTurns((prev) => [
          ...prev.slice(-6),
          {
            id: `v_${Date.now()}`,
            prompt: liveTranscript,
            reply,
            source: 'offline',
            actions: locals,
            applied: false,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
        setTranscriptOpen(true);
        speakAloud(reply);
      } else {
        setError(
          err instanceof Error
            ? `${err.message} Tip: Chrome/Edge also supports free live voice transcription automatically.`
            : 'Voice call failed.',
        );
        setTranscriptOpen(true);
      }
    } finally {
      setProcessing(false);
    }
  };

  const startSpeaking = async () => {
    if (processing || recording) return;
    setError(null);
    discardOnStopRef.current = false;
    spokenTranscriptRef.current = '';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;

      // Start free browser SpeechRecognition in parallel so voice works even without GEMINI_API_KEY
      try {
        const win = window as unknown as {
          SpeechRecognition?: new () => SpeechRecognitionInstance;
          webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
        };
        const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
        if (SR) {
          const rec = new SR();
          rec.lang = 'en-US';
          rec.interimResults = true;
          rec.onresult = (ev) => {
            const parts: string[] = [];
            for (let i = 0; i < ev.results.length; i += 1) {
              const txt = ev.results[i]?.[0]?.transcript || '';
              if (txt) parts.push(txt);
            }
            spokenTranscriptRef.current = parts.join(' ').trim();
          };
          rec.onerror = () => {};
          rec.onend = () => {};
          speechRecRef.current = rec;
          rec.start();
        }
      } catch {
        // ignore if unsupported
      }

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
          setAudioEnergy(Math.min(1, sum / Math.max(1, data.length) / 110));
          setLevels(
            [0, 1, 2, 3, 4, 5, 6].map((idx) =>
              Math.max(18, Math.min(100, Math.round(((data[idx * 2] ?? 0) / 255) * 100))),
            ),
          );
          rafRef.current = requestAnimationFrame(sample);
        };
        rafRef.current = requestAnimationFrame(sample);
      } catch {
        // ignore analyser errors
      }
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        try {
          speechRecRef.current?.stop();
        } catch {
          // ignore
        }
        speechRecRef.current = null;
        const discarded = discardOnStopRef.current;
        cleanupAudio();
        if (discarded) return;
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = async () => {
          const base64 = String(reader.result || '').split(',')[1];
          if (base64) await sendAudio(base64, blob.type || 'audio/webm');
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      cleanupAudio();
      setError('Microphone access is required for Voice Call. You can also type in AI Chat.');
      setTranscriptOpen(true);
    }
  };

  const stopAndSend = () => {
    try {
      speechRecRef.current?.stop();
    } catch {
      // ignore
    }
    if (mediaRecorderRef.current && recording) {
      discardOnStopRef.current = false;
      mediaRecorderRef.current.stop();
      setRecording(false);
    }
  };

  const fmt = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  const orbScale = prefersReducedMotion
    ? 1
    : orbState === 'listening'
      ? 1 + audioEnergy * 0.28
      : orbState === 'speaking'
        ? 1.07
        : 1;

  const latest = turns[turns.length - 1];

  return (
    <AnimatePresence mode="wait">
      {!open ? (
        <motion.div
          key="ind-voice-dock"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, y: 8, scale: 0.96 }}
          className="no-print fixed bottom-4 right-4 z-40 flex items-center bg-[#0F1B2D] text-white rounded-full shadow-xl border border-white/15 p-1 gap-0.5"
        >
          <button
            type="button"
            onClick={() => onOpenChange(true)}
            aria-label="Start Personal AI Voice Call (Alt+V)"
            className="inline-flex items-center gap-2 pl-2.5 pr-3.5 py-2 text-xs font-semibold rounded-full bg-[#10B981] hover:bg-[#0EA572] text-white cursor-pointer min-h-[40px]"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>Voice Call</span>
          </button>
          {activeSection !== 'ai_assistant' && onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('ai_assistant')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 rounded-full cursor-pointer min-h-[40px]"
            >
              <MessageSquareText className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">AI Chat</span>
            </button>
          )}
        </motion.div>
      ) : (
        <motion.div
          key="ind-voice-modal"
          initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 12 }}
          role="dialog"
          aria-label="BolaKhata Personal Voice Call"
          className="no-print fixed inset-0 sm:inset-auto sm:bottom-5 sm:right-5 z-50 sm:w-[400px] sm:h-[620px] max-h-screen sm:max-h-[88vh] bg-[#0B1526] text-white sm:rounded-[28px] shadow-2xl border border-white/10 flex flex-col overflow-hidden"
        >
          <div className="px-5 py-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <BolKhataAiAvatar size="sm" active={recording || speaking} thinking={processing} />
              <div>
                <div className="text-xs font-display font-bold">Personal Voice AI</div>
                <div className="text-[11px] text-slate-400 font-mono-tabular">{fmt(callSeconds)}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={endCall}
              className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              aria-label="Close voice call"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 flex flex-col items-center justify-center px-6">
            <motion.button
              type="button"
              onClick={recording ? stopAndSend : startSpeaking}
              disabled={processing}
              animate={{ scale: orbScale }}
              transition={{ duration: 0.14 }}
              className="w-36 h-36 rounded-full flex items-center justify-center shadow-2xl cursor-pointer disabled:opacity-60"
              style={{
                background:
                  orbState === 'listening'
                    ? 'radial-gradient(circle at 32% 30%, #6EE7B7 0%, #10B981 42%, #064E3B 100%)'
                    : orbState === 'thinking'
                      ? 'radial-gradient(circle at 32% 30%, #BAE6FD 0%, #0EA5E9 45%, #1E293B 100%)'
                      : 'radial-gradient(circle at 32% 30%, #34D399 0%, #0F766E 42%, #14243A 100%)',
              }}
            >
              <div className="flex items-end gap-1 h-9">
                {levels.map((lvl, idx) => (
                  <span
                    key={idx}
                    className="w-1.5 rounded-full bg-white/90 transition-all duration-100"
                    style={{ height: `${recording ? Math.max(20, lvl) : 26}%` }}
                  />
                ))}
              </div>
            </motion.button>
            <div className="mt-7 text-center space-y-1.5 max-w-xs">
              <div className="font-display text-base font-bold">
                {recording ? `Listening · ${fmt(recordSeconds)}` : processing ? 'Thinking...' : speaking ? 'Speaking...' : 'Tap the orb to speak'}
              </div>
              <p className="text-xs text-slate-400">
                {latest ? latest.reply : 'Say “Sita lai 500 udharo diye” or “How much do I owe?”'}
              </p>
            </div>
            {error && (
              <div className="mt-3 p-2.5 rounded-xl bg-red-950/70 border border-red-400/30 text-xs text-red-200 flex items-center gap-2 max-w-xs">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}
            {turns.length > 0 && (
              <button
                type="button"
                onClick={() => setTranscriptOpen((v) => !v)}
                className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 text-[11px] text-slate-200 cursor-pointer"
              >
                <span>{transcriptOpen ? 'Hide' : 'Show'} Actions &amp; Transcript</span>
                {transcriptOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>

          {transcriptOpen && turns.length > 0 && (
            <div className="max-h-[48%] overflow-y-auto bg-white text-[#172033] rounded-t-3xl p-4 space-y-2.5">
              {turns
                .slice()
                .reverse()
                .map((t) => (
                  <div key={t.id} className="space-y-1.5 text-xs">
                    <div className="text-[#14243A] font-medium">{t.reply}</div>
                    {t.actions.length > 0 && (
                      <div className="space-y-2 bg-[#F8FAFC] border border-[#10B981]/40 rounded-xl p-2.5">
                        {t.actions.map((act, idx) => (
                          <div key={`${t.id}_${idx}`} className="text-[11px] font-semibold text-[#14243A] truncate">
                            {act.summary}
                          </div>
                        ))}
                        {t.applied ? (
                          <span className="text-[#10B981] font-semibold">Saved (+15 XP)</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              for (const act of t.actions) onApplyCommand(act, true);
                              setTurns((prev) =>
                                prev.map((x) => (x.id === t.id ? { ...x, applied: true } : x)),
                              );
                            }}
                            className="px-3 py-1 bg-[#10B981] text-white font-semibold rounded-lg cursor-pointer"
                          >
                            {t.actions.length > 1 ? `Approve All (${t.actions.length})` : 'Save'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
            </div>
          )}

          <div className="px-6 py-5 bg-[#08101E] border-t border-white/10 flex items-center justify-around">
            <button
              type="button"
              onClick={() => setVoiceReadback((v) => !v)}
              aria-label="Toggle spoken replies"
              className={`w-12 h-12 rounded-full bg-white/10 flex items-center justify-center cursor-pointer ${
                voiceReadback ? 'text-[#10B981]' : 'text-slate-400'
              }`}
            >
              {voiceReadback ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={recording ? stopAndSend : startSpeaking}
              disabled={processing}
              aria-label={recording ? 'Stop and send' : 'Start speaking'}
              className={`w-14 h-14 rounded-full flex items-center justify-center text-white cursor-pointer disabled:opacity-50 ${
                recording ? 'bg-amber-500' : 'bg-[#10B981] hover:bg-[#0EA572]'
              }`}
            >
              {recording ? <Square className="w-5 h-5 fill-current" /> : <Mic className="w-6 h-6" />}
            </button>
            <button
              type="button"
              onClick={endCall}
              aria-label="End voice call"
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
