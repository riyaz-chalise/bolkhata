import React, { useRef, useState } from 'react';
import {
  Camera,
  Check,
  Mic,
  MicOff,
  Send,
  ShieldCheck,
  X,
  AlertCircle,
  Volume2,
  ArrowRight,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatMoney } from '../lib/i18n';
import type { BusinessSnapshot, NavSection } from '../types/bolkhata';

interface ProposalState {
  proposal: {
    id: string;
    intent: string;
    confidence: number;
    summaryText: string;
    clarificationQuestion: string | null;
    structuredPayload: {
      detectedLanguage?: string;
      transcript?: string;
      customerName?: string | null;
      customerPhone?: string | null;
      customerAddress?: string | null;
      supplierName?: string | null;
      totalAmountMajor?: number | null;
      paidAmountMajor?: number | null;
      applyTax?: boolean;
      targetSection?: NavSection | null;
      paymentMethod?: string;
      notes?: string;
      items?: Array<{
        name: string;
        quantity: number;
        unit?: string;
        unitPriceMajor?: number;
        totalMajor?: number;
      }>;
    };
  };
  matchedCustomers: Array<{ id: string; name: string; currentBalanceMinor: number }>;
  matchedSuppliers: Array<{ id: string; name: string; currentPayableMinor: number }>;
}

interface AiVoiceAssistantProps {
  snapshot: BusinessSnapshot;
  onSuccessRefresh: () => Promise<void>;
  onQuotaBlocked: () => void;
  onNavigate?: (section: NavSection) => void;
  compact?: boolean;
}

const SAMPLE_PROMPTS = [
  'Ram le 500 ko saman lagyo, 200 tiryo',
  'Create a bill for Sita 2 Rice at 250 with VAT',
  'Add customer Hari phone 9841223344',
  'Add product Sugar 1kg price 110 stock 40',
  'Bijuli bill 850 cash tiryo',
];

export const AiVoiceAssistant: React.FC<AiVoiceAssistantProps> = ({
  snapshot,
  onSuccessRefresh,
  onQuotaBlocked,
  onNavigate,
  compact = false,
}) => {
  const [textInput, setTextInput] = useState('');
  const [recording, setRecording] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeProposal, setActiveProposal] = useState<ProposalState | null>(null);
  const [actionResult, setActionResult] = useState<{
    message: string;
    navigateTo?: NavSection;
  } | null>(null);

  // Editable confirmation fields (Owner always reviews before posting!)
  const [editTotal, setEditTotal] = useState<string>('0');
  const [editPaid, setEditPaid] = useState<string>('0');
  const [editCustomerId, setEditCustomerId] = useState<string>('');
  const [editCustomerName, setEditCustomerName] = useState<string>('');
  const [editPaymentMethod, setEditPaymentMethod] = useState<string>('cash');
  const [editNotes, setEditNotes] = useState<string>('');
  const [confirming, setConfirming] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const hydrateEditableProposal = (data: ProposalState) => {
    setActiveProposal(data);
    setActionResult(null);
    const p = data.proposal.structuredPayload;
    const itemTotal = Array.isArray(p.items)
      ? p.items.reduce(
          (sum, it) =>
            sum + (it.totalMajor ?? (it.unitPriceMajor ?? 0) * (it.quantity || 1)),
          0,
        )
      : 0;
    const total = typeof p.totalAmountMajor === 'number' ? p.totalAmountMajor : itemTotal;
    const paid = typeof p.paidAmountMajor === 'number' ? p.paidAmountMajor : total;
    setEditTotal(String(total));
    setEditPaid(String(paid));
    setEditCustomerId(data.matchedCustomers.length === 1 ? data.matchedCustomers[0].id : '');
    setEditCustomerName(p.customerName || p.supplierName || '');
    setEditPaymentMethod(p.paymentMethod || 'cash');
    setEditNotes(data.proposal.summaryText || p.notes || '');
  };

  const interpretPayload = async (body: Record<string, unknown>) => {
    setLoading(true);
    setError(null);
    setActionResult(null);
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
        throw new Error(json.error || 'Could not interpret input.');
      }
      hydrateEditableProposal(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI processing failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleTextSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    await interpretPayload({ mode: 'text', text: textInput.trim() });
  };

  const startRecording = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = async () => {
          const result = String(reader.result || '');
          const base64 = result.split(',')[1];
          if (base64) {
            await interpretPayload({
              mode: 'audio',
              base64Data: base64,
              mimeType: blob.type || 'audio/webm',
            });
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError('Microphone permission is unavailable. You can type your command below.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
      setRecording(false);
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
        await interpretPayload({
          mode: 'receipt',
          base64Data: base64,
          mimeType: file.type || 'image/jpeg',
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleConfirmProposal = async () => {
    if (!activeProposal) return;
    setConfirming(true);
    setError(null);
    try {
      const totalNum = Number(editTotal) || 0;
      const paidNum = Number(editPaid) || 0;
      const res = await authFetch(
        `/api/businesses/${snapshot.business.id}/ai/proposals/${activeProposal.proposal.id}/confirm`,
        {
          method: 'POST',
          body: JSON.stringify({
            customerId: editCustomerId || null,
            customerName: editCustomerName || null,
            totalMajor: totalNum,
            paidMajor: paidNum,
            paymentMethod: editPaymentMethod,
            notes: editNotes,
            txDate: new Date().toISOString().slice(0, 10),
          }),
        },
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Confirmation failed.');

      if (json.queryAnswer) {
        setActionResult({ message: json.queryAnswer });
      } else if (json.actionSummary) {
        setActionResult({ message: json.actionSummary, navigateTo: json.navigateTo });
        setActiveProposal(null);
        setTextInput('');
      } else if (json.navigateTo && onNavigate) {
        onNavigate(json.navigateTo);
        setActiveProposal(null);
        setTextInput('');
      } else {
        setActionResult({ message: 'Entry confirmed and posted to double-entry ledger.' });
        setActiveProposal(null);
        setTextInput('');
      }
      await onSuccessRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to confirm entry.');
    } finally {
      setConfirming(false);
    }
  };

  const handleDiscardProposal = async () => {
    if (!activeProposal) return;
    await authFetch(
      `/api/businesses/${snapshot.business.id}/ai/proposals/${activeProposal.proposal.id}/reject`,
      { method: 'POST' },
    );
    setActiveProposal(null);
    setActionResult(null);
  };

  const plan = snapshot.subscriptionPlans.find((p) => p.code === snapshot.business.subscriptionTier);
  const voiceLimit = plan?.voiceMonthlyLimit ?? 5;
  const voiceUsed = snapshot.business.aiVoiceUsedMonth;

  const intent = activeProposal?.proposal.intent ?? '';
  const isQueryOrNavIntent = [
    'find_customer_balance',
    'find_sales_summary',
    'find_expense_summary',
    'generate_report',
    'navigate_to',
  ].includes(intent);
  const isEntityCreateIntent = ['add_customer', 'add_supplier', 'add_product'].includes(intent);
  const needsPositiveAmount = !isQueryOrNavIntent && !isEntityCreateIntent;

  const previewTotal = Math.max(0, Number(editTotal) || 0);
  const previewPaid = Math.min(previewTotal, Math.max(0, Number(editPaid) || 0));
  const previewDue = Math.max(0, previewTotal - previewPaid);

  return (
    <div className="space-y-4" role="region" aria-label="BolKhata AI Command Assistant">
      <div className={`bg-white border border-[#E2E8F0] rounded-xl ${compact ? 'p-4' : 'p-6'} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-[#14243A]">
              BolKhata AI · Full-App Voice & Action Assistant
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Create bills, add customers/products, record sales & expenses, or query reports in Nepali or English
            </p>
          </div>
          <div className="text-xs font-mono-tabular text-slate-600">
            Quota: <strong className="text-[#14243A]">{voiceUsed}</strong> / {voiceLimit}
          </div>
        </div>

        <form onSubmit={handleTextSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={recording ? stopRecording : startRecording}
            aria-label={recording ? 'Stop voice recording' : 'Start voice recording'}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer shrink-0 ${
              recording
                ? 'bg-red-600 hover:bg-red-700 text-white'
                : 'bg-[#10B981] hover:bg-[#0EA572] text-white'
            }`}
          >
            {recording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>{recording ? 'Stop' : 'Speak'}</span>
          </button>

          <input
            type="text"
            aria-label="Type or dictate any business command"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder='Try: "Create a bill for Ram 500", "Add customer Hari 9841...", or Nepali voice'
            className="flex-1 px-4 py-2.5 text-sm border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#14243A]"
          />

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleReceiptUpload}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={loading}
            aria-label="Scan receipt or bill image"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#14243A] text-sm font-medium rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <Camera className="w-4 h-4" />
            <span>Scan</span>
          </button>

          <button
            type="submit"
            disabled={loading || !textInput.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#14243A] hover:bg-[#1E3352] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>{loading ? 'Analyzing...' : 'Preview'}</span>
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">Try command:</span>
          {SAMPLE_PROMPTS.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => setTextInput(sample)}
              className="text-xs px-2.5 py-1 rounded-md bg-[#F8FAFC] hover:bg-slate-100 border border-[#E2E8F0] text-slate-700 transition-colors cursor-pointer"
            >
              {sample}
            </button>
          ))}
        </div>

        {error && (
          <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {actionResult && (
          <div
            role="status"
            className="p-3.5 rounded-lg bg-[#10B981]/10 border border-[#10B981]/40 text-xs font-medium text-[#14243A] flex flex-wrap items-center justify-between gap-3"
          >
            <span>{actionResult.message}</span>
            {actionResult.navigateTo && onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate(actionResult.navigateTo!)}
                className="inline-flex items-center gap-1 font-semibold text-[#14243A] hover:underline cursor-pointer"
              >
                <span>Open {actionResult.navigateTo}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Confirmation Preview Card */}
      {activeProposal && (
        <div className="bg-white border border-[#10B981] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2.5">
              <Volume2 className="w-5 h-5 text-[#10B981]" />
              <div>
                <div className="text-xs text-slate-500">
                  {activeProposal.proposal.structuredPayload.detectedLanguage} ·{' '}
                  {activeProposal.proposal.confidence}% confidence · Action:{' '}
                  <strong className="text-[#14243A]">{intent.replace('_', ' ')}</strong>
                </div>
                <h3 className="font-display text-base font-bold text-[#14243A]">
                  {activeProposal.proposal.summaryText}
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDiscardProposal}
              className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              aria-label="Discard proposal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {activeProposal.proposal.clarificationQuestion && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
              <strong>Clarification Needed:</strong> {activeProposal.proposal.clarificationQuestion}
            </div>
          )}

          {isQueryOrNavIntent ? (
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-600">
                {intent === 'navigate_to'
                  ? `Navigate directly to ${activeProposal.proposal.structuredPayload.targetSection}?`
                  : 'Confirm to query live verified ledger records.'}
              </p>
              <button
                type="button"
                onClick={handleConfirmProposal}
                disabled={confirming}
                className="px-4 py-2 bg-[#14243A] text-white text-xs font-semibold rounded-lg hover:bg-[#1E3352] cursor-pointer"
              >
                {confirming ? 'Working...' : intent === 'navigate_to' ? 'Go Now' : 'Fetch Verified Answer'}
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {intent === 'add_product' ? 'Product / Party' : 'Customer / Supplier Name'}
                  </label>
                  {activeProposal.matchedCustomers.length > 0 && intent !== 'add_customer' ? (
                    <select
                      value={editCustomerId}
                      onChange={(e) => {
                        setEditCustomerId(e.target.value);
                        const found = activeProposal.matchedCustomers.find(
                          (c) => c.id === e.target.value,
                        );
                        if (found) setEditCustomerName(found.name);
                      }}
                      className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
                    >
                      <option value="">-- Select matched customer --</option>
                      {activeProposal.matchedCustomers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({formatMoney(c.currentBalanceMinor, snapshot.business.currency)})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={editCustomerName}
                      onChange={(e) => setEditCustomerName(e.target.value)}
                      placeholder="Name"
                      className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {intent === 'add_customer'
                      ? `Opening Balance (${snapshot.business.currency})`
                      : `Total / Price (${snapshot.business.currency})`}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={editTotal}
                    onChange={(e) => setEditTotal(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
                  />
                </div>

                {!isEntityCreateIntent && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Paid Now ({snapshot.business.currency})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={editPaid}
                        onChange={(e) => setEditPaid(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Payment Method
                      </label>
                      <select
                        value={editPaymentMethod}
                        onChange={(e) => setEditPaymentMethod(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
                      >
                        <option value="cash">Cash</option>
                        <option value="esewa">eSewa</option>
                        <option value="khalti">Khalti</option>
                        <option value="fonepay">Fonepay</option>
                        <option value="bank">Bank Transfer</option>
                        <option value="credit">Full Credit</option>
                      </select>
                    </div>
                  </>
                )}
              </div>

              {Array.isArray(activeProposal.proposal.structuredPayload.items) &&
                activeProposal.proposal.structuredPayload.items.length > 0 && (
                  <div className="text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3">
                    <strong className="text-[#14243A]">Extracted Line Items:</strong>{' '}
                    {activeProposal.proposal.structuredPayload.items
                      .map((it) => `${it.name} × ${it.quantity}`)
                      .join(' · ')}
                  </div>
                )}

              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-4 text-xs">
                <div className="flex items-center gap-2 text-slate-700">
                  <ShieldCheck className="w-4 h-4 text-[#10B981]" />
                  {isEntityCreateIntent ? (
                    <span>
                      Ready to create record in{' '}
                      <strong className="text-[#14243A]">{snapshot.business.name}</strong>
                    </span>
                  ) : (
                    <span>
                      Preview: Total{' '}
                      <strong className="font-mono-tabular">
                        {snapshot.business.currency} {previewTotal.toFixed(2)}
                      </strong>{' '}
                      · Paid{' '}
                      <strong className="font-mono-tabular">
                        {snapshot.business.currency} {previewPaid.toFixed(2)}
                      </strong>{' '}
                      · Due{' '}
                      <strong className="font-mono-tabular text-amber-700">
                        {snapshot.business.currency} {previewDue.toFixed(2)}
                      </strong>
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleDiscardProposal}
                    className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-[#14243A] border border-[#E2E8F0] bg-white rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmProposal}
                    disabled={confirming || (needsPositiveAmount && previewTotal <= 0)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#10B981] hover:bg-[#0EA572] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{confirming ? 'Applying...' : 'Confirm & Execute'}</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
