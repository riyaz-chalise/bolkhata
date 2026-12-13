import { describe, expect, it } from 'vitest';
import {
  computeTransactionPosting,
  toMinorUnits,
  validateBalancedLines,
} from '../financial-engine.ts';
import { matchEntitiesAgainstBusiness, AiProposalPayloadSchema } from '../ai-voice-engine.ts';

describe('BolKhata Double-Entry Financial Engine', () => {
  it('posts Ram le 500 ko saman lagyo, 200 tiryo as balanced double-entry lines', () => {
    const posting = computeTransactionPosting({
      txType: 'credit_sale',
      totalMinor: toMinorUnits(500),
      paidMinor: toMinorUnits(200),
      paymentMethod: 'cash',
      customerId: 'cust-ram',
      description: 'Ram le 500 ko saman lagyo, 200 tiryo',
    });

    expect(posting.dueMinor).toBe(30000);
    expect(posting.customerBalanceDeltaMinor).toBe(30000);

    const totalDebits = posting.lines.reduce((s, l) => s + l.debitMinor, 0);
    const totalCredits = posting.lines.reduce((s, l) => s + l.creditMinor, 0);
    expect(totalDebits).toBe(50000);
    expect(totalCredits).toBe(50000);
    expect(() => validateBalancedLines(posting.lines)).not.toThrow();
  });

  it('reduces customer balance on payment_in and balances cash & AR', () => {
    const posting = computeTransactionPosting({
      txType: 'payment_in',
      totalMinor: toMinorUnits(300),
      paidMinor: toMinorUnits(300),
      paymentMethod: 'esewa',
      customerId: 'cust-ram',
      description: 'Ram paid remaining due',
    });

    expect(posting.customerBalanceDeltaMinor).toBe(-30000);
    expect(posting.lines[0].accountKey).toBe('bank');
    expect(posting.lines[1].accountKey).toBe('accounts_receivable');
  });

  it('rejects imbalanced journal lines', () => {
    expect(() =>
      validateBalancedLines([
        { accountKey: 'cash', debitMinor: 5000, creditMinor: 0, memo: 'Debit' },
        { accountKey: 'sales_revenue', debitMinor: 0, creditMinor: 4000, memo: 'Credit' },
      ]),
    ).toThrow(/imbalance/i);
  });

  it('rejects paidMinor greater than totalMinor', () => {
    expect(() =>
      computeTransactionPosting({
        txType: 'sale',
        totalMinor: 10000,
        paidMinor: 15000,
        paymentMethod: 'cash',
        description: 'Invalid overpayment',
      }),
    ).toThrow();
  });
});

describe('AI Voice Entity Matching & Ambiguity Guard', () => {
  it('flags ambiguous customer names when multiple customers match', () => {
    const payload = AiProposalPayloadSchema.parse({
      detectedLanguage: 'romanized_nepali',
      transcript: 'Ram le 500 ko saman lagyo, 200 tiryo',
      intent: 'record_credit',
      confidence: 95,
      customerName: 'Ram',
      totalAmountMajor: 500,
      paidAmountMajor: 200,
      paymentMethod: 'cash',
      summaryText: 'Credit sale to Ram for 500, paid 200',
    });

    const matched = matchEntitiesAgainstBusiness(payload, {
      businessName: 'Chalise Kirana',
      currency: 'NPR',
      customers: [
        { id: '1', name: 'Ram Bahadur', currentBalanceMinor: 0 },
        { id: '2', name: 'Ram Prasad', currentBalanceMinor: 10000 },
      ],
      suppliers: [],
      products: [],
    });

    expect(matched.matchedCustomers).toHaveLength(2);
    expect(matched.payload.ambiguityReasons).toContain('multiple_customer_matches');
    expect(matched.payload.clarificationQuestion).toContain('Ram Bahadur');
  });

  it('does not block add_customer when existing customers share a partial name', () => {
    const payload = AiProposalPayloadSchema.parse({
      detectedLanguage: 'english',
      transcript: 'Add customer Ram phone 9801112233 opening balance 250',
      intent: 'add_customer',
      confidence: 96,
      customerName: 'Ram',
      customerPhone: '9801112233',
      totalAmountMajor: 250,
      summaryText: 'Add new customer Ram with phone 9801112233',
    });

    const matched = matchEntitiesAgainstBusiness(payload, {
      businessName: 'Chalise Kirana',
      currency: 'NPR',
      customers: [
        { id: '1', name: 'Ram Bahadur', currentBalanceMinor: 0 },
        { id: '2', name: 'Ram Prasad', currentBalanceMinor: 10000 },
      ],
      suppliers: [],
      products: [],
    });

    expect(matched.payload.ambiguityReasons).toHaveLength(0);
    expect(matched.payload.clarificationQuestion).toBeUndefined();
  });

  it('parses create_invoice AI payload with line items and tax flag', () => {
    const payload = AiProposalPayloadSchema.parse({
      detectedLanguage: 'mixed',
      transcript: 'Sita ko lagi 2 Rice 250 ko dar le VAT sahit bill banau',
      intent: 'create_invoice',
      confidence: 94,
      customerName: 'Sita',
      applyTax: true,
      totalAmountMajor: 500,
      paidAmountMajor: 500,
      items: [{ name: 'Rice', quantity: 2, unit: 'kg', unitPriceMajor: 250, totalMajor: 500 }],
      summaryText: 'Create VAT invoice for Sita for 2 Rice (NPR 500)',
    });

    expect(payload.intent).toBe('create_invoice');
    expect(payload.applyTax).toBe(true);
    expect(payload.items[0].quantity).toBe(2);
  });
});

