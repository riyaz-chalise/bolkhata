import React, { useState } from 'react';
import { Bell, Check, Plus, Search, WifiOff } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatMoney } from '../lib/i18n';
import { enqueueOfflineOperation, type OfflineTransactionPayload } from '../lib/offline-queue';
import type { BusinessSnapshot } from '../types/bolkhata';

interface Props {
  section: 'khata' | 'customers' | 'suppliers' | 'sales' | 'expenses';
  snapshot: BusinessSnapshot;
  isOnline: boolean;
  onRefresh: () => Promise<void>;
  onOfflineQueued: () => Promise<void>;
}

export const LedgerAndContactsModule: React.FC<Props> = ({
  section,
  snapshot,
  isOnline,
  onRefresh,
  onOfflineQueued,
}) => {
  const cur = snapshot.business.currency;
  const [search, setSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Customer / Supplier form state
  const [partyName, setPartyName] = useState('');
  const [partyPhone, setPartyPhone] = useState('');
  const [partyAddress, setPartyAddress] = useState('');
  const [partyOpening, setPartyOpening] = useState('0');

  // Sale / Expense / Payment form state
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [amountTotal, setAmountTotal] = useState('');
  const [amountPaid, setAmountPaid] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [expenseCategory, setExpenseCategory] = useState('Rent & Utilities');
  const [isRecurring, setIsRecurring] = useState(false);
  const [notes, setNotes] = useState('');

  const postTransactionOrQueue = async (payload: OfflineTransactionPayload) => {
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      if (!isOnline || !navigator.onLine) {
        await enqueueOfflineOperation(snapshot.business.id, payload);
        await onOfflineQueued();
        setFeedback('Saved offline to IndexedDB queue. It will sync when online.');
        return;
      }

      const res = await authFetch(`/api/businesses/${snapshot.business.id}/transactions`, {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          idempotencyKey: `web-${crypto.randomUUID()}`,
          source: 'manual',
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save transaction.');
      setFeedback('Transaction posted to verified double-entry ledger.');
      setAmountTotal('');
      setAmountPaid('');
      setNotes('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partyName.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await authFetch(`/api/businesses/${snapshot.business.id}/customers`, {
        method: 'POST',
        body: JSON.stringify({
          name: partyName,
          phone: partyPhone,
          address: partyAddress,
          openingBalanceMajor: Number(partyOpening) || 0,
        }),
      });
      if (!res.ok) throw new Error('Could not save customer.');
      setPartyName('');
      setPartyPhone('');
      setPartyAddress('');
      setPartyOpening('0');
      setFeedback('Customer profile added.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add customer.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partyName.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await authFetch(`/api/businesses/${snapshot.business.id}/suppliers`, {
        method: 'POST',
        body: JSON.stringify({
          name: partyName,
          phone: partyPhone,
          address: partyAddress,
          openingPayableMajor: Number(partyOpening) || 0,
        }),
      });
      if (!res.ok) throw new Error('Could not save supplier.');
      setPartyName('');
      setPartyPhone('');
      setPartyAddress('');
      setPartyOpening('0');
      setFeedback('Supplier profile added.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add supplier.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemindCustomer = async (customerId: string) => {
    await authFetch(`/api/businesses/${snapshot.business.id}/customers/${customerId}/remind`, {
      method: 'POST',
    });
    setFeedback('Khata payment reminder logged.');
    await onRefresh();
  };

  if (section === 'khata' || section === 'customers') {
    const filtered = snapshot.customers.filter((c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.phone.includes(search),
    );

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Quick Add Customer or Quick Settle Khata Payment */}
          <div className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[#14243A]">
              {section === 'khata' ? 'Record Customer Payment' : 'Add New Customer'}
            </h3>
            {section === 'khata' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const amt = Number(amountTotal) || 0;
                  if (!selectedCustomerId || amt <= 0) return;
                  postTransactionOrQueue({
                    txType: 'payment_in',
                    customerId: selectedCustomerId,
                    totalMajor: amt,
                    paidMajor: amt,
                    paymentMethod,
                    notes: notes || 'Khata payment received',
                    txDate: new Date().toISOString().slice(0, 10),
                  });
                }}
                className="space-y-3"
              >
                <select
                  required
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
                >
                  <option value="">Select customer...</option>
                  {snapshot.customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({formatMoney(c.currentBalanceMinor, cur)})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={amountTotal}
                  onChange={(e) => setAmountTotal(e.target.value)}
                  placeholder={`Amount received (${cur})`}
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
                />
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
                >
                  <option value="cash">Cash</option>
                  <option value="esewa">eSewa</option>
                  <option value="khalti">Khalti</option>
                  <option value="fonepay">Fonepay</option>
                  <option value="bank">Bank Transfer</option>
                </select>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Note (optional)"
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 bg-[#10B981] hover:bg-[#0EA572] text-white text-sm font-semibold rounded-lg cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Receive Payment'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleAddCustomer} className="space-y-3">
                <input
                  type="text"
                  required
                  value={partyName}
                  onChange={(e) => setPartyName(e.target.value)}
                  placeholder="Customer full name"
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
                />
                <input
                  type="text"
                  value={partyPhone}
                  onChange={(e) => setPartyPhone(e.target.value)}
                  placeholder="Phone number (e.g. 98...)"
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
                />
                <input
                  type="text"
                  value={partyAddress}
                  onChange={(e) => setPartyAddress(e.target.value)}
                  placeholder="Address"
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
                />
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    Opening Credit Due ({cur})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={partyOpening}
                    onChange={(e) => setPartyOpening(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 bg-[#14243A] hover:bg-[#1E3352] text-white text-sm font-semibold rounded-lg cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Customer</span>
                </button>
              </form>
            )}
            {feedback && <p className="text-xs text-[#10B981] font-medium">{feedback}</p>}
            {error && <p className="text-xs text-red-600">{error}</p>}
          </div>

          {/* Customer / Khata Ledger List */}
          <div className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#14243A]">
                  {section === 'khata' ? 'Credit Khata Ledger' : 'Customer Directory'}
                </h3>
                <p className="text-xs text-slate-500">
                  {filtered.length} customer accounts
                </p>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name or phone..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#14243A]"
                />
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No customers found. Add a customer or speak a sale to create one automatically.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-slate-500">
                      <th className="text-left font-medium px-6 py-3">Customer</th>
                      <th className="text-left font-medium px-6 py-3">Phone</th>
                      <th className="text-right font-medium px-6 py-3">Balance Due</th>
                      <th className="text-right font-medium px-6 py-3">Reminder</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filtered.map((c) => (
                      <tr key={c.id} className="hover:bg-[#F8FAFC]">
                        <td className="px-6 py-3 font-semibold text-[#14243A]">{c.name}</td>
                        <td className="px-6 py-3 text-slate-600 font-mono-tabular">
                          {c.phone || '—'}
                        </td>
                        <td
                          className={`px-6 py-3 text-right font-mono-tabular font-bold ${
                            c.currentBalanceMinor > 0 ? 'text-amber-700' : 'text-[#10B981]'
                          }`}
                        >
                          {formatMoney(c.currentBalanceMinor, cur)}
                        </td>
                        <td className="px-6 py-3 text-right">
                          {c.currentBalanceMinor > 0 && (
                            <button
                              type="button"
                              onClick={() => handleRemindCustomer(c.id)}
                              className="inline-flex items-center gap-1 text-slate-600 hover:text-[#14243A] cursor-pointer"
                            >
                              <Bell className="w-3.5 h-3.5" />
                              <span>Remind</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (section === 'suppliers') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5">
          <h3 className="font-display text-base font-bold text-[#14243A]">Add Supplier</h3>
          <form onSubmit={handleAddSupplier} className="space-y-3">
            <input
              type="text"
              required
              value={partyName}
              onChange={(e) => setPartyName(e.target.value)}
              placeholder="Supplier / Wholesaler name"
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
            />
            <input
              type="text"
              value={partyPhone}
              onChange={(e) => setPartyPhone(e.target.value)}
              placeholder="Phone number"
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
            />
            <input
              type="number"
              min="0"
              step="0.01"
              value={partyOpening}
              onChange={(e) => setPartyOpening(e.target.value)}
              placeholder={`Opening Payable (${cur})`}
              className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 bg-[#14243A] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              Add Supplier
            </button>
          </form>

          <div className="pt-4 border-t border-[#E2E8F0] space-y-3">
            <h4 className="font-display text-sm font-bold text-[#14243A]">
              Record Purchase or Pay Supplier
            </h4>
            <select
              value={selectedSupplierId}
              onChange={(e) => setSelectedSupplierId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
            >
              <option value="">Select supplier...</option>
              {snapshot.suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (Payable: {formatMoney(s.currentPayableMinor, cur)})
                </option>
              ))}
            </select>
            <input
              type="number"
              min="1"
              step="0.01"
              value={amountTotal}
              onChange={(e) => setAmountTotal(e.target.value)}
              placeholder={`Amount (${cur})`}
              className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={submitting || !selectedSupplierId || !amountTotal}
                onClick={() =>
                  postTransactionOrQueue({
                    txType: 'purchase',
                    supplierId: selectedSupplierId,
                    totalMajor: Number(amountTotal),
                    paidMajor: 0,
                    paymentMethod: 'credit',
                    notes: notes || 'Credit purchase from supplier',
                    txDate: new Date().toISOString().slice(0, 10),
                  })
                }
                className="py-2 px-3 border border-[#E2E8F0] text-xs font-semibold text-[#14243A] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
              >
                Log Credit Purchase
              </button>
              <button
                type="button"
                disabled={submitting || !selectedSupplierId || !amountTotal}
                onClick={() =>
                  postTransactionOrQueue({
                    txType: 'payment_out',
                    supplierId: selectedSupplierId,
                    totalMajor: Number(amountTotal),
                    paidMajor: Number(amountTotal),
                    paymentMethod: 'cash',
                    notes: notes || 'Supplier payment settled',
                    txDate: new Date().toISOString().slice(0, 10),
                  })
                }
                className="py-2 px-3 bg-[#10B981] text-white text-xs font-semibold rounded-lg hover:bg-[#0EA572] cursor-pointer"
              >
                Pay Supplier
              </button>
            </div>
            {feedback && <p className="text-xs text-[#10B981]">{feedback}</p>}
          </div>
        </div>

        <div className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E8F0]">
            <h3 className="font-display text-base font-bold text-[#14243A]">Suppliers & Payables</h3>
          </div>
          {snapshot.suppliers.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No suppliers added yet.
            </div>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-slate-500">
                  <th className="text-left font-medium px-6 py-3">Supplier</th>
                  <th className="text-left font-medium px-6 py-3">Phone</th>
                  <th className="text-right font-medium px-6 py-3">Payable Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {snapshot.suppliers.map((s) => (
                  <tr key={s.id}>
                    <td className="px-6 py-3 font-semibold text-[#14243A]">{s.name}</td>
                    <td className="px-6 py-3 font-mono-tabular text-slate-600">{s.phone || '—'}</td>
                    <td className="px-6 py-3 text-right font-mono-tabular font-bold text-[#14243A]">
                      {formatMoney(s.currentPayableMinor, cur)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    );
  }

  if (section === 'sales') {
    const salesTxs = snapshot.transactions.filter(
      (t) => t.txType === 'sale' || t.txType === 'credit_sale',
    );
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#14243A]">Quick Sale</h3>
            {!isOnline && (
              <span className="inline-flex items-center gap-1 text-xs text-amber-700 font-medium">
                <WifiOff className="w-3.5 h-3.5" /> Offline Mode
              </span>
            )}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const total = Number(amountTotal) || 0;
              const paid = amountPaid === '' ? total : Number(amountPaid) || 0;
              if (total <= 0) return;
              postTransactionOrQueue({
                txType: paid < total ? 'credit_sale' : 'sale',
                customerId: selectedCustomerId || null,
                customerName: partyName || null,
                totalMajor: total,
                paidMajor: Math.min(paid, total),
                paymentMethod,
                notes: notes || 'Quick counter sale',
                txDate: new Date().toISOString().slice(0, 10),
              });
            }}
            className="space-y-3"
          >
            <select
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
            >
              <option value="">Walk-in Customer (or pick existing)</option>
              {snapshot.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {!selectedCustomerId && (
              <input
                type="text"
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                placeholder="Or type new customer name (for credit)"
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
              />
            )}
            <input
              type="number"
              min="1"
              step="0.01"
              required
              value={amountTotal}
              onChange={(e) => setAmountTotal(e.target.value)}
              placeholder={`Total Sale Amount (${cur})`}
              className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
            />
            <input
              type="number"
              min="0"
              step="0.01"
              value={amountPaid}
              onChange={(e) => setAmountPaid(e.target.value)}
              placeholder={`Paid Now (${cur}) — leave blank if full paid`}
              className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
            />
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
            >
              <option value="cash">Cash</option>
              <option value="esewa">eSewa</option>
              <option value="khalti">Khalti</option>
              <option value="fonepay">Fonepay</option>
              <option value="bank">Bank / QR</option>
              <option value="card">Card</option>
            </select>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Items / description"
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 bg-[#10B981] hover:bg-[#0EA572] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{submitting ? 'Posting...' : 'Record Sale'}</span>
            </button>
          </form>
          {feedback && <p className="text-xs text-[#10B981] font-medium">{feedback}</p>}
          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>

        <div className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E8F0]">
            <h3 className="font-display text-base font-bold text-[#14243A]">Sales Register</h3>
          </div>
          {salesTxs.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">No sales recorded yet.</div>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-slate-500">
                  <th className="text-left font-medium px-6 py-3">Date</th>
                  <th className="text-left font-medium px-6 py-3">Details</th>
                  <th className="text-left font-medium px-6 py-3">Method</th>
                  <th className="text-right font-medium px-6 py-3">Total</th>
                  <th className="text-right font-medium px-6 py-3">Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {salesTxs.map((tx) => (
                  <tr key={tx.id}>
                    <td className="px-6 py-3 font-mono-tabular text-slate-600">{tx.txDate}</td>
                    <td className="px-6 py-3 text-[#172033]">{tx.notes || tx.txType}</td>
                    <td className="px-6 py-3 text-slate-600 capitalize">{tx.paymentMethod}</td>
                    <td className="px-6 py-3 text-right font-mono-tabular font-semibold text-[#14243A]">
                      {formatMoney(tx.totalMinor, cur)}
                    </td>
                    <td className="px-6 py-3 text-right font-mono-tabular text-amber-700">
                      {formatMoney(tx.dueMinor, cur)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    );
  }

  // Expenses section
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
        <h3 className="font-display text-base font-bold text-[#14243A]">Record Expense</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const total = Number(amountTotal) || 0;
            if (total <= 0) return;
            postTransactionOrQueue({
              txType: 'expense',
              totalMajor: total,
              paidMajor: total,
              paymentMethod,
              expenseCategory,
              notes: notes || expenseCategory,
              txDate: new Date().toISOString().slice(0, 10),
            });
          }}
          className="space-y-3"
        >
          <select
            value={expenseCategory}
            onChange={(e) => setExpenseCategory(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
          >
            <option value="Rent & Utilities">Rent & Utilities</option>
            <option value="Staff & Wages">Staff & Wages</option>
            <option value="Transport & Delivery">Transport & Delivery</option>
            <option value="Supplies & Packaging">Supplies & Packaging</option>
            <option value="Tea & Refreshments">Tea & Refreshments</option>
            <option value="Marketing">Marketing</option>
          </select>
          <input
            type="number"
            min="1"
            step="0.01"
            required
            value={amountTotal}
            onChange={(e) => setAmountTotal(e.target.value)}
            placeholder={`Expense Amount (${cur})`}
            className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
          />
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
          >
            <option value="cash">Cash</option>
            <option value="esewa">eSewa</option>
            <option value="bank">Bank Transfer</option>
          </select>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Expense title / receipt note"
            className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
          />
          <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={isRecurring}
              onChange={(e) => setIsRecurring(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Mark as recurring monthly expense</span>
          </label>
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 bg-[#14243A] hover:bg-[#1E3352] text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            {submitting ? 'Saving...' : 'Log Expense'}
          </button>
        </form>
        {feedback && <p className="text-xs text-[#10B981] font-medium">{feedback}</p>}
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>

      <div className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0]">
          <h3 className="font-display text-base font-bold text-[#14243A]">Expense Ledger</h3>
        </div>
        {snapshot.expenses.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No expenses logged yet.</div>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-slate-500">
                <th className="text-left font-medium px-6 py-3">Date</th>
                <th className="text-left font-medium px-6 py-3">Category</th>
                <th className="text-left font-medium px-6 py-3">Title</th>
                <th className="text-right font-medium px-6 py-3">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {snapshot.expenses.map((ex) => (
                <tr key={ex.id}>
                  <td className="px-6 py-3 font-mono-tabular text-slate-600">{ex.expenseDate}</td>
                  <td className="px-6 py-3 text-slate-700">{ex.categoryName}</td>
                  <td className="px-6 py-3 font-medium text-[#14243A]">{ex.title}</td>
                  <td className="px-6 py-3 text-right font-mono-tabular font-semibold text-[#14243A]">
                    {formatMoney(ex.amountMinor, cur)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
