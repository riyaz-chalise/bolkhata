export type SystemAccountKey =
  | 'cash'
  | 'bank'
  | 'accounts_receivable'
  | 'accounts_payable'
  | 'sales_revenue'
  | 'operating_expenses'
  | 'purchases_cogs'
  | 'inventory_asset'
  | 'owner_equity';

export type LedgerTxType =
  | 'sale'
  | 'credit_sale'
  | 'payment_in'
  | 'expense'
  | 'purchase'
  | 'payment_out'
  | 'refund'
  | 'adjustment';

export interface ProposedJournalLine {
  accountKey: SystemAccountKey;
  debitMinor: number;
  creditMinor: number;
  customerId?: string | null;
  supplierId?: string | null;
  memo: string;
}

export interface TransactionPostingInput {
  txType: LedgerTxType;
  totalMinor: number;
  paidMinor: number;
  paymentMethod: string;
  customerId?: string | null;
  supplierId?: string | null;
  description: string;
}

export interface ComputedPosting {
  lines: ProposedJournalLine[];
  dueMinor: number;
  customerBalanceDeltaMinor: number;
  supplierPayableDeltaMinor: number;
}

export const DEFAULT_CHART_OF_ACCOUNTS: Array<{
  code: string;
  name: string;
  accountType: 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
  systemKey: SystemAccountKey;
}> = [
  { code: '1010', name: 'Cash in Hand', accountType: 'asset', systemKey: 'cash' },
  { code: '1020', name: 'Bank & Digital Wallets', accountType: 'asset', systemKey: 'bank' },
  { code: '1100', name: 'Accounts Receivable (Khata Due)', accountType: 'asset', systemKey: 'accounts_receivable' },
  { code: '1200', name: 'Inventory Asset', accountType: 'asset', systemKey: 'inventory_asset' },
  { code: '2010', name: 'Accounts Payable (Suppliers)', accountType: 'liability', systemKey: 'accounts_payable' },
  { code: '3010', name: 'Owner Capital & Equity', accountType: 'equity', systemKey: 'owner_equity' },
  { code: '4010', name: 'Sales Revenue', accountType: 'revenue', systemKey: 'sales_revenue' },
  { code: '5010', name: 'Purchases & Cost of Goods', accountType: 'expense', systemKey: 'purchases_cogs' },
  { code: '5020', name: 'Operating Expenses', accountType: 'expense', systemKey: 'operating_expenses' },
];

export function toMinorUnits(majorAmount: number): number {
  if (!Number.isFinite(majorAmount) || majorAmount < 0) {
    throw new Error('Amount must be a non-negative finite number.');
  }
  return Math.round(majorAmount * 100);
}

export function fromMinorUnits(minorAmount: number): number {
  return minorAmount / 100;
}

export function resolveLiquidAccountKey(paymentMethod: string): SystemAccountKey {
  const m = (paymentMethod || 'cash').toLowerCase();
  if (m === 'bank' || m === 'esewa' || m === 'khalti' || m === 'fonepay' || m === 'card') {
    return 'bank';
  }
  return 'cash';
}

export function validateBalancedLines(lines: ProposedJournalLine[]): void {
  if (lines.length < 2) {
    throw new Error('Double-entry journal entry requires at least two lines.');
  }
  let totalDebits = 0;
  let totalCredits = 0;

  for (const line of lines) {
    if (!Number.isInteger(line.debitMinor) || !Number.isInteger(line.creditMinor)) {
      throw new Error('Journal line amounts must be integer minor units.');
    }
    if (line.debitMinor < 0 || line.creditMinor < 0) {
      throw new Error('Journal line amounts cannot be negative.');
    }
    if (line.debitMinor > 0 && line.creditMinor > 0) {
      throw new Error('A single journal line cannot carry both debit and credit.');
    }
    totalDebits += line.debitMinor;
    totalCredits += line.creditMinor;
  }

  if (totalDebits <= 0) {
    throw new Error('Journal entry total must be greater than zero.');
  }
  if (totalDebits !== totalCredits) {
    throw new Error(
      `Double-entry imbalance: debits (${totalDebits}) !== credits (${totalCredits}).`,
    );
  }
}

export function computeTransactionPosting(input: TransactionPostingInput): ComputedPosting {
  const total = Math.round(input.totalMinor);
  const paid = Math.round(input.paidMinor);

  if (!Number.isInteger(total) || total <= 0) {
    throw new Error('Transaction total must be greater than 0.');
  }
  if (!Number.isInteger(paid) || paid < 0 || paid > total) {
    throw new Error('Paid amount must be between 0 and total amount.');
  }

  const due = total - paid;
  const liquidKey = resolveLiquidAccountKey(input.paymentMethod);
  const lines: ProposedJournalLine[] = [];
  let customerBalanceDeltaMinor = 0;
  let supplierPayableDeltaMinor = 0;

  switch (input.txType) {
    case 'sale':
    case 'credit_sale': {
      if (paid > 0) {
        lines.push({
          accountKey: liquidKey,
          debitMinor: paid,
          creditMinor: 0,
          customerId: input.customerId ?? null,
          memo: `Cash/Wallet received: ${input.description}`,
        });
      }
      if (due > 0) {
        lines.push({
          accountKey: 'accounts_receivable',
          debitMinor: due,
          creditMinor: 0,
          customerId: input.customerId ?? null,
          memo: `Customer credit due: ${input.description}`,
        });
        customerBalanceDeltaMinor = due;
      }
      lines.push({
        accountKey: 'sales_revenue',
        debitMinor: 0,
        creditMinor: total,
        customerId: input.customerId ?? null,
        memo: `Sales revenue: ${input.description}`,
      });
      break;
    }

    case 'payment_in': {
      lines.push({
        accountKey: liquidKey,
        debitMinor: total,
        creditMinor: 0,
        customerId: input.customerId ?? null,
        memo: `Payment received: ${input.description}`,
      });
      lines.push({
        accountKey: 'accounts_receivable',
        debitMinor: 0,
        creditMinor: total,
        customerId: input.customerId ?? null,
        memo: `Khata credit settled: ${input.description}`,
      });
      customerBalanceDeltaMinor = -total;
      break;
    }

    case 'expense': {
      lines.push({
        accountKey: 'operating_expenses',
        debitMinor: total,
        creditMinor: 0,
        memo: `Expense: ${input.description}`,
      });
      if (paid > 0) {
        lines.push({
          accountKey: liquidKey,
          debitMinor: 0,
          creditMinor: paid,
          memo: `Expense paid: ${input.description}`,
        });
      }
      if (due > 0) {
        lines.push({
          accountKey: 'accounts_payable',
          debitMinor: 0,
          creditMinor: due,
          supplierId: input.supplierId ?? null,
          memo: `Unpaid expense payable: ${input.description}`,
        });
        supplierPayableDeltaMinor = due;
      }
      break;
    }

    case 'purchase': {
      lines.push({
        accountKey: 'purchases_cogs',
        debitMinor: total,
        creditMinor: 0,
        supplierId: input.supplierId ?? null,
        memo: `Purchase: ${input.description}`,
      });
      if (paid > 0) {
        lines.push({
          accountKey: liquidKey,
          debitMinor: 0,
          creditMinor: paid,
          supplierId: input.supplierId ?? null,
          memo: `Purchase paid: ${input.description}`,
        });
      }
      if (due > 0) {
        lines.push({
          accountKey: 'accounts_payable',
          debitMinor: 0,
          creditMinor: due,
          supplierId: input.supplierId ?? null,
          memo: `Supplier credit due: ${input.description}`,
        });
        supplierPayableDeltaMinor = due;
      }
      break;
    }

    case 'payment_out': {
      lines.push({
        accountKey: 'accounts_payable',
        debitMinor: total,
        creditMinor: 0,
        supplierId: input.supplierId ?? null,
        memo: `Supplier payable settled: ${input.description}`,
      });
      lines.push({
        accountKey: liquidKey,
        debitMinor: 0,
        creditMinor: total,
        supplierId: input.supplierId ?? null,
        memo: `Cash/Bank paid to supplier: ${input.description}`,
      });
      supplierPayableDeltaMinor = -total;
      break;
    }

    case 'refund': {
      lines.push({
        accountKey: 'sales_revenue',
        debitMinor: total,
        creditMinor: 0,
        customerId: input.customerId ?? null,
        memo: `Sales refund: ${input.description}`,
      });
      if (paid > 0) {
        lines.push({
          accountKey: liquidKey,
          debitMinor: 0,
          creditMinor: paid,
          customerId: input.customerId ?? null,
          memo: `Cash/Bank refunded: ${input.description}`,
        });
      }
      if (due > 0) {
        lines.push({
          accountKey: 'accounts_receivable',
          debitMinor: 0,
          creditMinor: due,
          customerId: input.customerId ?? null,
          memo: `Customer credit reduced by refund: ${input.description}`,
        });
        customerBalanceDeltaMinor = -due;
      }
      break;
    }

    case 'adjustment': {
      lines.push({
        accountKey: 'accounts_receivable',
        debitMinor: total,
        creditMinor: 0,
        customerId: input.customerId ?? null,
        memo: `Ledger adjustment: ${input.description}`,
      });
      lines.push({
        accountKey: 'owner_equity',
        debitMinor: 0,
        creditMinor: total,
        memo: `Equity offset for adjustment: ${input.description}`,
      });
      if (input.customerId) {
        customerBalanceDeltaMinor = total;
      }
      break;
    }
  }

  validateBalancedLines(lines);

  return {
    lines,
    dueMinor: due,
    customerBalanceDeltaMinor,
    supplierPayableDeltaMinor,
  };
}
