import React, { useEffect, useState } from 'react';
import { Check, ShieldCheck, X } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatMoney } from '../lib/i18n';
import type { NavSection } from '../types/bolkhata';
import { BolKhataAiAvatar } from './BolKhataAiAvatar';

export interface AiProposalData {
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

interface ProposalConfirmationCardProps {
  businessId: string;
  currency: string;
  businessName: string;
  activeProposal: AiProposalData;
  promptFallback?: string;
  compact?: boolean;
  onConfirmed: (info: {
    proposalId: string;
    promptUsed: string;
    replyMessage: string;
    navigateTo?: NavSection;
    shouldNavigate: boolean;
  }) => Promise<void>;
  onDiscarded: () => void;
  onError: (msg: string) => void;
}

export const ProposalConfirmationCard: React.FC<ProposalConfirmationCardProps> = ({
  businessId,
  currency,
  businessName,
  activeProposal,
  promptFallback = '',
  compact = false,
  onConfirmed,
  onDiscarded,
  onError,
}) => {
  const [editTotal, setEditTotal] = useState<string>('0');
  const [editPaid, setEditPaid] = useState<string>('0');
  const [editCustomerId, setEditCustomerId] = useState<string>('');
  const [editCustomerName, setEditCustomerName] = useState<string>('');
  const [editPaymentMethod, setEditPaymentMethod] = useState<string>('cash');
  const [editNotes, setEditNotes] = useState<string>('');
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    const p = activeProposal.proposal.structuredPayload;
    const itemTotal = Array.isArray(p.items)
      ? p.items.reduce(
          (sum, it) => sum + (it.totalMajor ?? (it.unitPriceMajor ?? 0) * (it.quantity || 1)),
          0,
        )
      : 0;
    const total = typeof p.totalAmountMajor === 'number' ? p.totalAmountMajor : itemTotal;
    const paid = typeof p.paidAmountMajor === 'number' ? p.paidAmountMajor : total;
    setEditTotal(String(total));
    setEditPaid(String(paid));
    setEditCustomerId(
      activeProposal.matchedCustomers.length === 1 ? activeProposal.matchedCustomers[0].id : '',
    );
    setEditCustomerName(p.customerName || p.supplierName || '');
    setEditPaymentMethod(p.paymentMethod || 'cash');
    setEditNotes(activeProposal.proposal.summaryText || p.notes || '');
  }, [activeProposal]);

  const intent = activeProposal.proposal.intent;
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

  const handleConfirm = async () => {
    setConfirming(true);
    const promptUsed =
      activeProposal.proposal.structuredPayload.transcript ||
      promptFallback ||
      activeProposal.proposal.summaryText;

    try {
      const totalNum = Number(editTotal) || 0;
      const paidNum = Number(editPaid) || 0;
      const res = await authFetch(
        `/api/businesses/${businessId}/ai/proposals/${activeProposal.proposal.id}/confirm`,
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

      const replyMessage =
        json.queryAnswer ||
        json.actionSummary ||
        (json.navigateTo ? `Opened ${json.navigateTo} workspace.` : null) ||
        'Entry confirmed and posted to double-entry ledger.';

      await onConfirmed({
        proposalId: activeProposal.proposal.id,
        promptUsed,
        replyMessage,
        navigateTo: json.navigateTo,
        shouldNavigate: Boolean(json.navigateTo && intent === 'navigate_to'),
      });
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to confirm entry.');
    } finally {
      setConfirming(false);
    }
  };

  const handleDiscard = async () => {
    await authFetch(
      `/api/businesses/${businessId}/ai/proposals/${activeProposal.proposal.id}/reject`,
      { method: 'POST' },
    ).catch(() => {});
    onDiscarded();
  };

  return (
    <div
      className={`bg-white border border-[#10B981] rounded-2xl ${
        compact ? 'p-3.5 space-y-3' : 'p-5 space-y-4'
      }`}
    >
      <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <BolKhataAiAvatar size="sm" className="mt-0.5" />
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500">
              {activeProposal.proposal.structuredPayload.detectedLanguage} ·{' '}
              <span className="font-mono-tabular">{activeProposal.proposal.confidence}%</span> ·{' '}
              <strong className="text-[#14243A]">{intent.replace(/_/g, ' ')}</strong>
            </div>
            <h3
              className={`font-display font-bold text-[#14243A] ${
                compact ? 'text-sm' : 'text-base'
              }`}
            >
              {activeProposal.proposal.summaryText}
            </h3>
          </div>
        </div>
        <button
          type="button"
          onClick={handleDiscard}
          className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
          aria-label="Discard proposal"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {activeProposal.proposal.clarificationQuestion && (
        <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
          <strong>Clarification Needed:</strong> {activeProposal.proposal.clarificationQuestion}
        </div>
      )}

      {isQueryOrNavIntent ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-slate-600">
            {intent === 'navigate_to'
              ? `Open ${activeProposal.proposal.structuredPayload.targetSection} section?`
              : 'Confirm to fetch verified ledger summary.'}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDiscard}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 border border-[#E2E8F0] rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={confirming}
              className="px-3.5 py-1.5 bg-[#14243A] text-white text-xs font-semibold rounded-lg hover:bg-[#1E3352] cursor-pointer"
            >
              {confirming ? 'Working...' : intent === 'navigate_to' ? 'Go Now' : 'Get Answer'}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div
            className={`grid gap-2.5 ${
              compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
            }`}
          >
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {intent === 'add_product' ? 'Product / Party' : 'Customer / Supplier'}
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
                  className="w-full px-2.5 py-1.5 text-xs sm:text-sm border border-[#E2E8F0] rounded-lg bg-white"
                >
                  <option value="">-- Select customer --</option>
                  {activeProposal.matchedCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({formatMoney(c.currentBalanceMinor, currency)})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={editCustomerName}
                  onChange={(e) => setEditCustomerName(e.target.value)}
                  placeholder="Name"
                  className="w-full px-2.5 py-1.5 text-xs sm:text-sm border border-[#E2E8F0] rounded-lg"
                />
              )}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {intent === 'add_customer'
                  ? `Opening Balance (${currency})`
                  : `Total / Price (${currency})`}
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={editTotal}
                onChange={(e) => setEditTotal(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs sm:text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
              />
            </div>

            {!isEntityCreateIntent && (
              <>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Paid Now ({currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={editPaid}
                    onChange={(e) => setEditPaid(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs sm:text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={editPaymentMethod}
                    onChange={(e) => setEditPaymentMethod(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs sm:text-sm border border-[#E2E8F0] rounded-lg bg-white"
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
              <div className="text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2.5">
                <strong className="text-[#14243A]">Items:</strong>{' '}
                {activeProposal.proposal.structuredPayload.items
                  .map((it) => `${it.name} × ${it.quantity}`)
                  .join(' · ')}
              </div>
            )}

          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-slate-700">
              <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />
              {isEntityCreateIntent ? (
                <span>
                  Create record in <strong className="text-[#14243A]">{businessName}</strong>
                </span>
              ) : (
                <span>
                  Total{' '}
                  <strong className="font-mono-tabular">
                    {currency} {previewTotal.toFixed(2)}
                  </strong>{' '}
                  · Paid{' '}
                  <strong className="font-mono-tabular">
                    {currency} {previewPaid.toFixed(2)}
                  </strong>{' '}
                  · Due{' '}
                  <strong className="font-mono-tabular text-amber-700">
                    {currency} {previewDue.toFixed(2)}
                  </strong>
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDiscard}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-[#14243A] border border-[#E2E8F0] bg-white rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={confirming || (needsPositiveAmount && previewTotal <= 0)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#10B981] hover:bg-[#0EA572] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{confirming ? 'Posting...' : 'Confirm & Execute'}</span>
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
