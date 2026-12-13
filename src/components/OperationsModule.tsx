import React, { useState } from 'react';
import { Download, Minus, Plus, Printer, Search, Users } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatMoney } from '../lib/i18n';
import type { BusinessSnapshot } from '../types/bolkhata';
import { BolKhataLogo } from './BolKhataLogo';

interface Props {
  section: 'inventory' | 'orders' | 'billing' | 'reports' | 'employees';
  snapshot: BusinessSnapshot;
  onRefresh: () => Promise<void>;
}

export const OperationsModule: React.FC<Props> = ({ section, snapshot, onRefresh }) => {
  const cur = snapshot.business.currency;
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Inventory state
  const [prodName, setProdName] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodUnit, setProdUnit] = useState('pcs');
  const [prodCost, setProdCost] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodStock, setProdStock] = useState('10');

  // Order / Invoice state
  const [partyName, setPartyName] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemQty, setItemQty] = useState('1');
  const [itemPrice, setItemPrice] = useState('');
  const [applyTax, setApplyTax] = useState(false);
  const [paidMajor, setPaidMajor] = useState('0');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);

  // Employee state
  const [empName, setEmpName] = useState('');
  const [empPhone, setEmpPhone] = useState('');
  const [empRole, setEmpRole] = useState<'cashier' | 'manager' | 'accountant' | 'delivery'>('cashier');
  const [empSalary, setEmpSalary] = useState('');

  if (section === 'inventory') {
    const balMap = new Map(snapshot.inventoryBalances.map((b) => [b.productId, b.quantityOnHand]));

    const handleAddProduct = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!prodName.trim()) return;
      setSubmitting(true);
      await authFetch(`/api/businesses/${snapshot.business.id}/products`, {
        method: 'POST',
        body: JSON.stringify({
          name: prodName,
          sku: prodSku,
          unit: prodUnit,
          purchasePriceMajor: Number(prodCost) || 0,
          sellingPriceMajor: Number(prodPrice) || 0,
          initialStock: Number(prodStock) || 0,
        }),
      });
      setProdName('');
      setProdSku('');
      setProdCost('');
      setProdPrice('');
      setFeedback('Product added to inventory.');
      setSubmitting(false);
      await onRefresh();
    };

    const adjustStock = async (productId: string, delta: number) => {
      await authFetch(`/api/businesses/${snapshot.business.id}/products/${productId}/adjust-stock`, {
        method: 'POST',
        body: JSON.stringify({ delta, note: 'Quick shelf adjustment' }),
      });
      await onRefresh();
    };

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
          <h3 className="font-display text-base font-bold text-[#14243A]">Add Product / SKU</h3>
          <form onSubmit={handleAddProduct} className="space-y-3">
            <input
              type="text"
              required
              value={prodName}
              onChange={(e) => setProdName(e.target.value)}
              placeholder="Product name (e.g. Basmati Rice 5kg)"
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={prodSku}
                onChange={(e) => setProdSku(e.target.value)}
                placeholder="SKU / Barcode"
                className="px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
              />
              <input
                type="text"
                value={prodUnit}
                onChange={(e) => setProdUnit(e.target.value)}
                placeholder="Unit (pcs/kg/ltr)"
                className="px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="0"
                step="0.01"
                value={prodCost}
                onChange={(e) => setProdCost(e.target.value)}
                placeholder={`Cost (${cur})`}
                className="px-3 py-2 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
              />
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={prodPrice}
                onChange={(e) => setProdPrice(e.target.value)}
                placeholder={`Selling (${cur})`}
                className="px-3 py-2 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
              />
            </div>
            <input
              type="number"
              min="0"
              value={prodStock}
              onChange={(e) => setProdStock(e.target.value)}
              placeholder="Opening Stock Quantity"
              className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 bg-[#14243A] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              Add Product
            </button>
          </form>
          {feedback && <p className="text-xs text-[#10B981]">{feedback}</p>}
        </div>

        <div className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-base font-bold text-[#14243A]">Inventory Balances</h3>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search SKU or item..."
                className="pl-8 pr-3 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
              />
            </div>
          </div>
          {snapshot.products.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">No products in catalog.</div>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-slate-500">
                  <th className="text-left font-medium px-6 py-3">Product</th>
                  <th className="text-right font-medium px-6 py-3">Selling Price</th>
                  <th className="text-right font-medium px-6 py-3">Stock</th>
                  <th className="text-right font-medium px-6 py-3">Adjust</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {snapshot.products
                  .filter(
                    (p) =>
                      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                      p.sku.toLowerCase().includes(searchQuery.toLowerCase()),
                  )
                  .map((p) => {
                  const qty = balMap.get(p.id) ?? 0;
                  const low = qty <= p.lowStockThreshold;
                  return (
                    <tr key={p.id}>
                      <td className="px-6 py-3">
                        <div className="font-semibold text-[#14243A]">{p.name}</div>
                        <div className="text-slate-500">{p.sku || p.unit}</div>
                      </td>
                      <td className="px-6 py-3 text-right font-mono-tabular">
                        {formatMoney(p.sellingPriceMinor, cur)}
                      </td>
                      <td
                        className={`px-6 py-3 text-right font-mono-tabular font-bold ${
                          low ? 'text-amber-700' : 'text-[#10B981]'
                        }`}
                      >
                        {qty} {p.unit} {low ? '(Low)' : ''}
                      </td>
                      <td className="px-6 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => adjustStock(p.id, -1)}
                            className="p-1 border border-[#E2E8F0] rounded hover:bg-slate-100 cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => adjustStock(p.id, 1)}
                            className="p-1 border border-[#E2E8F0] rounded hover:bg-slate-100 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    );
  }

  if (section === 'orders') {
    const handleCreateOrder = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!partyName.trim() || !itemName.trim()) return;
      setSubmitting(true);
      await authFetch(`/api/businesses/${snapshot.business.id}/orders`, {
        method: 'POST',
        body: JSON.stringify({
          customerName: partyName,
          items: [
            {
              itemName,
              quantity: Math.max(1, Number(itemQty) || 1),
              unitPriceMajor: Number(itemPrice) || 0,
            },
          ],
        }),
      });
      setPartyName('');
      setItemName('');
      setItemPrice('');
      setSubmitting(false);
      await onRefresh();
    };

    const updateOrderStatus = async (orderId: string, processingStatus: string) => {
      await authFetch(`/api/businesses/${snapshot.business.id}/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ processingStatus }),
      });
      await onRefresh();
    };

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
          <h3 className="font-display text-base font-bold text-[#14243A]">Create Order</h3>
          <form onSubmit={handleCreateOrder} className="space-y-3">
            <input
              type="text"
              required
              value={partyName}
              onChange={(e) => setPartyName(e.target.value)}
              placeholder="Customer name"
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
            />
            <input
              type="text"
              required
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="Item / Order description"
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="1"
                value={itemQty}
                onChange={(e) => setItemQty(e.target.value)}
                placeholder="Qty"
                className="px-3 py-2 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
              />
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={itemPrice}
                onChange={(e) => setItemPrice(e.target.value)}
                placeholder={`Unit Price (${cur})`}
                className="px-3 py-2 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 bg-[#14243A] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              Create Order
            </button>
          </form>
        </div>

        <div className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E8F0]">
            <h3 className="font-display text-base font-bold text-[#14243A]">Orders Pipeline</h3>
          </div>
          {snapshot.orders.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">No active orders yet.</div>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-slate-500">
                  <th className="text-left font-medium px-6 py-3">Order #</th>
                  <th className="text-left font-medium px-6 py-3">Customer</th>
                  <th className="text-right font-medium px-6 py-3">Total</th>
                  <th className="text-right font-medium px-6 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {snapshot.orders.map((ord) => (
                  <tr key={ord.id}>
                    <td className="px-6 py-3 font-mono-tabular font-semibold text-[#14243A]">
                      {ord.orderNumber}
                    </td>
                    <td className="px-6 py-3">{ord.customerName}</td>
                    <td className="px-6 py-3 text-right font-mono-tabular">
                      {formatMoney(ord.totalMinor, cur)}
                    </td>
                    <td className="px-6 py-3 text-right">
                      <select
                        value={ord.processingStatus}
                        onChange={(e) => updateOrderStatus(ord.id, e.target.value)}
                        className="px-2 py-1 text-xs border border-[#E2E8F0] rounded bg-white"
                      >
                        <option value="pending">Pending</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="packed">Packed</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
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

  if (section === 'billing') {
    const selectedInvoice = snapshot.invoices.find((i) => i.id === selectedInvoiceId);

    const handleCreateInvoice = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!partyName.trim() || !itemName.trim()) return;
      setSubmitting(true);
      setError(null);
      setFeedback(null);
      try {
        const res = await authFetch(`/api/businesses/${snapshot.business.id}/invoices`, {
          method: 'POST',
          body: JSON.stringify({
            customerName: partyName,
            applyTax,
            paidMajor: Number(paidMajor) || 0,
            items: [
              {
                name: itemName,
                quantity: Math.max(1, Number(itemQty) || 1),
                unitPriceMajor: Number(itemPrice) || 0,
              },
            ],
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Failed to issue invoice.');
        setPartyName('');
        setItemName('');
        setItemPrice('');
        setPaidMajor('0');
        setFeedback(`Invoice ${json.invoice?.invoiceNumber ?? ''} issued and posted to ledger.`);
        await onRefresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Invoice creation failed.');
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 no-print">
          <div className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[#14243A]">Issue New Invoice</h3>
            <form onSubmit={handleCreateInvoice} className="space-y-3">
              <input
                type="text"
                required
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                placeholder="Bill to (Customer name)"
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
              />
              <input
                type="text"
                required
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="Item / Service description"
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min="1"
                  value={itemQty}
                  onChange={(e) => setItemQty(e.target.value)}
                  placeholder="Qty"
                  className="px-3 py-2 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={itemPrice}
                  onChange={(e) => setItemPrice(e.target.value)}
                  placeholder={`Rate (${cur})`}
                  className="px-3 py-2 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
                />
              </div>
              <input
                type="number"
                min="0"
                step="0.01"
                value={paidMajor}
                onChange={(e) => setPaidMajor(e.target.value)}
                placeholder={`Paid Amount (${cur})`}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
              />
              <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyTax}
                  onChange={(e) => setApplyTax(e.target.checked)}
                />
                <span>Apply VAT ({(snapshot.business.taxRateBps / 100).toFixed(1)}%)</span>
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 bg-[#10B981] text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                {submitting ? 'Generating...' : 'Generate Invoice & Post Ledger'}
              </button>
            </form>
            {feedback && <p className="text-xs text-[#10B981] font-medium">{feedback}</p>}
            {error && <p className="text-xs text-red-600">{error}</p>}
          </div>

          <div className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-base font-bold text-[#14243A]">Invoices</h3>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search invoice # or customer..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                />
              </div>
            </div>
            {snapshot.invoices.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">No invoices issued yet.</div>
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-slate-500">
                    <th className="text-left font-medium px-6 py-3">Invoice #</th>
                    <th className="text-left font-medium px-6 py-3">Customer</th>
                    <th className="text-right font-medium px-6 py-3">Total</th>
                    <th className="text-right font-medium px-6 py-3">Status</th>
                    <th className="text-right font-medium px-6 py-3">Print / PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {snapshot.invoices
                    .filter(
                      (inv) =>
                        inv.invoiceNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        inv.customerName.toLowerCase().includes(searchQuery.toLowerCase()),
                    )
                    .map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-6 py-3 font-mono-tabular font-semibold text-[#14243A]">
                        {inv.invoiceNumber}
                      </td>
                      <td className="px-6 py-3">{inv.customerName}</td>
                      <td className="px-6 py-3 text-right font-mono-tabular font-semibold">
                        {formatMoney(inv.totalMinor, cur)}
                      </td>
                      <td className="px-6 py-3 text-right capitalize">{inv.status}</td>
                      <td className="px-6 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedInvoiceId(inv.id)}
                          className="inline-flex items-center gap-1 text-[#14243A] hover:underline cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Preview / Print</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Printable Invoice Preview */}
        {selectedInvoice && (
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 max-w-2xl mx-auto">
            <div className="flex items-start justify-between border-b border-[#E2E8F0] pb-6">
              <div className="space-y-2">
                <BolKhataLogo />
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#14243A]">
                    {snapshot.business.name}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Invoice {selectedInvoice.invoiceNumber} · Date {selectedInvoice.issueDate}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="no-print inline-flex items-center gap-1.5 px-4 py-2 bg-[#14243A] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / Save PDF</span>
              </button>
            </div>
            <div className="py-4 text-sm">
              <strong>Billed To:</strong> {selectedInvoice.customerName}
            </div>
            <table className="w-full text-xs border-t border-b border-[#E2E8F0] my-4">
              <thead>
                <tr className="text-slate-500 border-b border-[#E2E8F0]">
                  <th className="text-left py-2">Item</th>
                  <th className="text-right py-2">Qty</th>
                  <th className="text-right py-2">Rate</th>
                  <th className="text-right py-2">Total</th>
                </tr>
              </thead>
              <tbody>
                {selectedInvoice.itemsJson.map((it, idx) => (
                  <tr key={idx} className="border-b border-[#E2E8F0]/60">
                    <td className="py-2.5">{it.name}</td>
                    <td className="py-2.5 text-right font-mono-tabular">{it.quantity}</td>
                    <td className="py-2.5 text-right font-mono-tabular">
                      {formatMoney(it.unitPriceMinor, cur)}
                    </td>
                    <td className="py-2.5 text-right font-mono-tabular font-semibold">
                      {formatMoney(it.totalMinor, cur)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="space-y-1 text-xs text-right font-mono-tabular">
              <div>Subtotal: {formatMoney(selectedInvoice.subtotalMinor, cur)}</div>
              <div>Tax: {formatMoney(selectedInvoice.taxMinor, cur)}</div>
              <div className="text-base font-bold text-[#14243A] pt-1">
                Total: {formatMoney(selectedInvoice.totalMinor, cur)}
              </div>
              <div className="text-[#10B981]">Paid: {formatMoney(selectedInvoice.paidMinor, cur)}</div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (section === 'reports') {
    const downloadCsv = () => {
      const rows = [
        ['Date', 'Type', 'PaymentMethod', 'Notes', 'Total', 'Paid', 'Due', 'Status'],
        ...snapshot.transactions.map((tx) => [
          tx.txDate,
          tx.txType,
          tx.paymentMethod,
          `"${(tx.notes || '').replace(/"/g, '""')}"`,
          (tx.totalMinor / 100).toFixed(2),
          (tx.paidMinor / 100).toFixed(2),
          (tx.dueMinor / 100).toFixed(2),
          tx.status,
        ]),
      ];
      const csv = rows.map((r) => r.join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${snapshot.business.name.toLowerCase().replace(/\s+/g, '-')}-ledger.csv`;
      a.click();
      URL.revokeObjectURL(url);
    };

    return (
      <div className="space-y-6">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-lg font-bold text-[#14243A]">
              Chart of Accounts & Trial Balance
            </h3>
            <p className="text-xs text-slate-500">
              Verified directly from immutable double-entry journal lines
            </p>
          </div>
          <button
            type="button"
            onClick={downloadCsv}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#14243A] text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export Ledger CSV</span>
          </button>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-slate-500">
                <th className="text-left font-medium px-6 py-3">Code</th>
                <th className="text-left font-medium px-6 py-3">Account Name</th>
                <th className="text-left font-medium px-6 py-3">Type</th>
                <th className="text-right font-medium px-6 py-3">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {snapshot.accounts.map((acc) => (
                <tr key={acc.id}>
                  <td className="px-6 py-3 font-mono-tabular text-slate-500">{acc.code}</td>
                  <td className="px-6 py-3 font-semibold text-[#14243A]">{acc.name}</td>
                  <td className="px-6 py-3 capitalize text-slate-600">{acc.accountType}</td>
                  <td className="px-6 py-3 text-right font-mono-tabular font-bold text-[#14243A]">
                    {formatMoney(snapshot.accountBalances[acc.systemKey] ?? 0, cur)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E8F0]">
            <h3 className="font-display text-base font-bold text-[#14243A]">Audit Log</h3>
          </div>
          <div className="divide-y divide-[#E2E8F0] max-h-80 overflow-y-auto">
            {snapshot.auditLogs.map((log) => (
              <div key={log.id} className="px-6 py-3 flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold text-[#14243A]">{log.action}</span>
                  <span className="text-slate-400 mx-2">·</span>
                  <span className="text-slate-600">{log.entityType}</span>
                </div>
                <span className="font-mono-tabular text-slate-500">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Employees section
  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empName.trim()) return;
    setSubmitting(true);
    await authFetch(`/api/businesses/${snapshot.business.id}/employees`, {
      method: 'POST',
      body: JSON.stringify({
        fullName: empName,
        phone: empPhone,
        role: empRole,
        salaryMajor: Number(empSalary) || 0,
      }),
    });
    setEmpName('');
    setEmpPhone('');
    setEmpSalary('');
    setSubmitting(false);
    await onRefresh();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
        <h3 className="font-display text-base font-bold text-[#14243A]">Add Team Member</h3>
        <form onSubmit={handleAddEmployee} className="space-y-3">
          <input
            type="text"
            required
            value={empName}
            onChange={(e) => setEmpName(e.target.value)}
            placeholder="Staff full name"
            className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
          />
          <input
            type="text"
            value={empPhone}
            onChange={(e) => setEmpPhone(e.target.value)}
            placeholder="Phone number"
            className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
          />
          <select
            value={empRole}
            onChange={(e) =>
              setEmpRole(e.target.value as 'cashier' | 'manager' | 'accountant' | 'delivery')
            }
            className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
          >
            <option value="cashier">Cashier</option>
            <option value="manager">Branch Manager</option>
            <option value="accountant">Accountant</option>
            <option value="delivery">Delivery Staff</option>
          </select>
          <input
            type="number"
            min="0"
            value={empSalary}
            onChange={(e) => setEmpSalary(e.target.value)}
            placeholder={`Monthly Salary (${cur})`}
            className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
          />
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 bg-[#14243A] text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            Add Staff Member
          </button>
        </form>
      </div>

      <div className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center gap-2">
          <Users className="w-4 h-4 text-[#14243A]" />
          <h3 className="font-display text-base font-bold text-[#14243A]">Employees & Roles</h3>
        </div>
        {snapshot.employees.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No employees added yet.</div>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-slate-500">
                <th className="text-left font-medium px-6 py-3">Name</th>
                <th className="text-left font-medium px-6 py-3">Role</th>
                <th className="text-left font-medium px-6 py-3">Phone</th>
                <th className="text-right font-medium px-6 py-3">Salary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {snapshot.employees.map((emp) => (
                <tr key={emp.id}>
                  <td className="px-6 py-3 font-semibold text-[#14243A]">{emp.fullName}</td>
                  <td className="px-6 py-3 capitalize">{emp.role}</td>
                  <td className="px-6 py-3 font-mono-tabular text-slate-600">{emp.phone || '—'}</td>
                  <td className="px-6 py-3 text-right font-mono-tabular">
                    {formatMoney(emp.salaryMinor, cur)}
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
