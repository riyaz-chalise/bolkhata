import { and, desc, eq, ilike, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  accounts,
  auditLogs,
  branches,
  businesses,
  categories,
  customers,
  employees,
  expenses,
  inventoryBalances,
  invoices,
  journalEntries,
  journalLines,
  memberships,
  notifications,
  orderItems,
  orders,
  payments,
  products,
  profiles,
  stockMovements,
  subscriptionInquiries,
  subscriptionPlans,
  subscriptions,
  suppliers,
  transactionEntries,
  transactions,
} from '../db/schema.ts';
import {
  computeTransactionPosting,
  DEFAULT_CHART_OF_ACCOUNTS,
  type LedgerTxType,
  type SystemAccountKey,
  validateBalancedLines,
} from './financial-engine.ts';

export async function seedDefaultSubscriptionPlans(): Promise<void> {
  const existing = await db.select().from(subscriptionPlans);
  if (existing.length > 0) return;

  await db
    .insert(subscriptionPlans)
    .values([
      {
        code: 'free',
        name: 'Free Khata',
        tagline: 'Essential manual ledger & business records',
        priceNprMonthly: 0,
        voiceMonthlyLimit: 5,
        branchLimit: 1,
        features: [
          'Unlimited manual sales, expenses & khata entries',
          'Customer & supplier credit tracking',
          '5 complimentary AI voice trial entries / month',
          'Basic Profit & Loss and CSV export',
          'Offline transaction queue (IndexedDB)',
        ],
        isActive: true,
      },
      {
        code: 'pro_khata',
        name: 'Pro Khata',
        tagline: 'AI Voice Khata + Receipt Scan + Full Inventory',
        priceNprMonthly: 199,
        voiceMonthlyLimit: 500,
        branchLimit: 2,
        features: [
          'Multilingual AI Voice Ledger (Nepali, English, Romanized)',
          'AI Receipt & Bill Camera Scanning',
          'Full Inventory, Low-Stock Alerts & Stock Movements',
          'Orders, VAT Invoices & Printable Receipts',
          'Advanced Analytics, Cash Flow & Audit Trail',
        ],
        isActive: true,
      },
      {
        code: 'business',
        name: 'Business Scale',
        tagline: 'Multi-branch operations & team permissions',
        priceNprMonthly: 499,
        voiceMonthlyLimit: 2500,
        branchLimit: 10,
        features: [
          'Everything in Pro Khata',
          'Up to 10 branches with branch-level P&L',
          'Staff accounts, roles & granular permissions',
          'Priority support from Riyaz Chalise & team',
        ],
        isActive: true,
      },
    ])
    .onConflictDoNothing();
}

export async function getOrCreateProfile(uid: string, email: string, fullName?: string) {
  const result = await db
    .insert(profiles)
    .values({
      uid,
      email,
      fullName: fullName || email.split('@')[0] || 'Business Owner',
    })
    .onConflictDoUpdate({
      target: profiles.uid,
      set: {
        email,
        updatedAt: new Date(),
      },
    })
    .returning();
  return result[0];
}

export async function verifyBusinessMembership(profileId: string, businessId: string) {
  const rows = await db
    .select({
      membership: memberships,
      business: businesses,
    })
    .from(memberships)
    .innerJoin(businesses, eq(memberships.businessId, businesses.id))
    .where(and(eq(memberships.profileId, profileId), eq(memberships.businessId, businessId)))
    .limit(1);

  return rows[0] ?? null;
}

export async function getUserPrimaryBusiness(profileId: string) {
  const rows = await db
    .select({
      membership: memberships,
      business: businesses,
    })
    .from(memberships)
    .innerJoin(businesses, eq(memberships.businessId, businesses.id))
    .where(eq(memberships.profileId, profileId))
    .orderBy(businesses.createdAt)
    .limit(1);

  return rows[0] ?? null;
}

export async function bootstrapBusinessForProfile(params: {
  profileId: string;
  businessName: string;
  businessType: string;
  currency: string;
  country: string;
  timezone: string;
  preferredLanguage: string;
  openingCashMinor?: number;
}) {
  await seedDefaultSubscriptionPlans();

  return await db.transaction(async (tx) => {
    const [biz] = await tx
      .insert(businesses)
      .values({
        ownerProfileId: params.profileId,
        name: params.businessName.trim(),
        businessType: params.businessType,
        currency: params.currency,
        country: params.country,
        timezone: params.timezone,
        subscriptionTier: 'free',
        onboardingCompleted: true,
      })
      .returning();

    await tx
      .update(profiles)
      .set({ preferredLanguage: params.preferredLanguage, updatedAt: new Date() })
      .where(eq(profiles.id, params.profileId));

    const [mainBranch] = await tx
      .insert(branches)
      .values({
        businessId: biz.id,
        name: 'Main Branch',
        isPrimary: true,
      })
      .returning();

    await tx.insert(memberships).values({
      businessId: biz.id,
      profileId: params.profileId,
      branchId: mainBranch.id,
      role: 'owner',
      permissions: ['all'],
    });

    await tx.insert(subscriptions).values({
      businessId: biz.id,
      planCode: 'free',
      status: 'active',
    });

    const insertedAccounts = await tx
      .insert(accounts)
      .values(
        DEFAULT_CHART_OF_ACCOUNTS.map((acc) => ({
          businessId: biz.id,
          code: acc.code,
          name: acc.name,
          accountType: acc.accountType,
          systemKey: acc.systemKey,
          isSystem: true,
        })),
      )
      .returning();

    await tx.insert(categories).values([
      { businessId: biz.id, name: 'Groceries & Staples', type: 'product' },
      { businessId: biz.id, name: 'Beverages & Snacks', type: 'product' },
      { businessId: biz.id, name: 'General Retail', type: 'product' },
      { businessId: biz.id, name: 'Rent & Utilities', type: 'expense' },
      { businessId: biz.id, name: 'Staff & Wages', type: 'expense' },
      { businessId: biz.id, name: 'Transport & Delivery', type: 'expense' },
      { businessId: biz.id, name: 'Supplies & Packaging', type: 'expense' },
    ]);

    if (params.openingCashMinor && params.openingCashMinor > 0) {
      const cashAcc = insertedAccounts.find((a) => a.systemKey === 'cash');
      const equityAcc = insertedAccounts.find((a) => a.systemKey === 'owner_equity');
      if (cashAcc && equityAcc) {
        const [je] = await tx
          .insert(journalEntries)
          .values({
            businessId: biz.id,
            branchId: mainBranch.id,
            entryNumber: `JE-INIT-${Date.now().toString().slice(-5)}`,
            entryDate: new Date().toISOString().slice(0, 10),
            description: 'Opening Cash Capital',
            referenceType: 'opening_balance',
            idempotencyKey: `opening-${biz.id}`,
            status: 'posted',
            createdByProfileId: params.profileId,
          })
          .returning();

        await tx.insert(journalLines).values([
          {
            businessId: biz.id,
            journalEntryId: je.id,
            accountId: cashAcc.id,
            debitMinor: params.openingCashMinor,
            creditMinor: 0,
            memo: 'Opening Cash Balance',
          },
          {
            businessId: biz.id,
            journalEntryId: je.id,
            accountId: equityAcc.id,
            debitMinor: 0,
            creditMinor: params.openingCashMinor,
            memo: 'Owner Capital',
          },
        ]);
      }
    }

    await tx.insert(auditLogs).values({
      businessId: biz.id,
      actorProfileId: params.profileId,
      action: 'business.created',
      entityType: 'business',
      entityId: biz.id,
      details: { name: biz.name, currency: biz.currency, type: biz.businessType },
    });

    await tx.insert(notifications).values({
      businessId: biz.id,
      title: 'Welcome to BolaKhata',
      message: `${biz.name} is ready with double-entry accounting and AI Voice Khata.`,
      severity: 'success',
    });

    return { business: biz, branch: mainBranch };
  });
}

export async function postAtomicFinancialTransaction(params: {
  businessId: string;
  branchId?: string | null;
  profileId: string;
  txType: LedgerTxType;
  customerId?: string | null;
  customerName?: string | null;
  supplierId?: string | null;
  supplierName?: string | null;
  totalMinor: number;
  paidMinor: number;
  discountMinor?: number;
  taxMinor?: number;
  paymentMethod: string;
  notes: string;
  txDate: string;
  idempotencyKey: string;
  source: 'manual' | 'voice' | 'receipt' | 'offline_sync';
  items?: Array<{
    productId?: string | null;
    description: string;
    quantity: number;
    unitPriceMinor: number;
    totalMinor: number;
  }>;
  expenseCategory?: string;
  isRecurringExpense?: boolean;
}) {
  return await db.transaction(async (tx) => {
    // 1. Idempotency check
    const existing = await tx
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.businessId, params.businessId),
          eq(transactions.idempotencyKey, params.idempotencyKey),
        ),
      )
      .limit(1);

    if (existing[0]) {
      return { transaction: existing[0], deduplicated: true };
    }

    // 2. Resolve or create customer/supplier if name provided
    let resolvedCustomerId = params.customerId ?? null;
    if (!resolvedCustomerId && params.customerName && params.customerName.trim()) {
      const cleanName = params.customerName.trim();
      const matched = await tx
        .select()
        .from(customers)
        .where(and(eq(customers.businessId, params.businessId), ilike(customers.name, cleanName)))
        .limit(1);

      if (matched[0]) {
        resolvedCustomerId = matched[0].id;
      } else {
        const [created] = await tx
          .insert(customers)
          .values({
            businessId: params.businessId,
            name: cleanName,
          })
          .returning();
        resolvedCustomerId = created.id;
      }
    }

    let resolvedSupplierId = params.supplierId ?? null;
    if (!resolvedSupplierId && params.supplierName && params.supplierName.trim()) {
      const cleanName = params.supplierName.trim();
      const matched = await tx
        .select()
        .from(suppliers)
        .where(and(eq(suppliers.businessId, params.businessId), ilike(suppliers.name, cleanName)))
        .limit(1);

      if (matched[0]) {
        resolvedSupplierId = matched[0].id;
      } else {
        const [created] = await tx
          .insert(suppliers)
          .values({
            businessId: params.businessId,
            name: cleanName,
          })
          .returning();
        resolvedSupplierId = created.id;
      }
    }

    // 3. Compute & validate double-entry posting
    const posting = computeTransactionPosting({
      txType: params.txType,
      totalMinor: params.totalMinor,
      paidMinor: params.paidMinor,
      paymentMethod: params.paymentMethod,
      customerId: resolvedCustomerId,
      supplierId: resolvedSupplierId,
      description: params.notes || `${params.txType} entry`,
    });

    // 4. Load business Chart of Accounts
    const bizAccounts = await tx
      .select()
      .from(accounts)
      .where(eq(accounts.businessId, params.businessId));

    const accountMap = new Map<SystemAccountKey, string>();
    for (const acc of bizAccounts) {
      accountMap.set(acc.systemKey as SystemAccountKey, acc.id);
    }

    // 5. Create immutable Journal Entry
    const entryNumber = `JE-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`;
    const [je] = await tx
      .insert(journalEntries)
      .values({
        businessId: params.businessId,
        branchId: params.branchId ?? null,
        entryNumber,
        entryDate: params.txDate,
        description: params.notes || `${params.txType.toUpperCase()} transaction`,
        referenceType: params.txType,
        idempotencyKey: params.idempotencyKey,
        status: 'posted',
        createdByProfileId: params.profileId,
      })
      .returning();

    const lineValues = posting.lines.map((line) => {
      const accountId = accountMap.get(line.accountKey);
      if (!accountId) {
        throw new Error(`Missing system account for key: ${line.accountKey}`);
      }
      return {
        businessId: params.businessId,
        journalEntryId: je.id,
        accountId,
        debitMinor: line.debitMinor,
        creditMinor: line.creditMinor,
        customerId: line.customerId ?? null,
        supplierId: line.supplierId ?? null,
        memo: line.memo,
      };
    });

    await tx.insert(journalLines).values(lineValues);

    // 6. Create Transaction record
    const [createdTx] = await tx
      .insert(transactions)
      .values({
        businessId: params.businessId,
        branchId: params.branchId ?? null,
        txType: params.txType,
        customerId: resolvedCustomerId,
        supplierId: resolvedSupplierId,
        totalMinor: params.totalMinor,
        paidMinor: params.paidMinor,
        dueMinor: posting.dueMinor,
        discountMinor: params.discountMinor ?? 0,
        taxMinor: params.taxMinor ?? 0,
        paymentMethod: params.paymentMethod,
        notes: params.notes,
        txDate: params.txDate,
        idempotencyKey: params.idempotencyKey,
        status: 'posted',
        source: params.source,
        journalEntryId: je.id,
      })
      .returning();

    await tx
      .update(journalEntries)
      .set({ referenceId: createdTx.id })
      .where(eq(journalEntries.id, je.id));

    // 7. Line items & Stock movements
    if (params.items && params.items.length > 0) {
      await tx.insert(transactionEntries).values(
        params.items.map((it) => ({
          businessId: params.businessId,
          transactionId: createdTx.id,
          productId: it.productId ?? null,
          description: it.description,
          quantity: it.quantity,
          unitPriceMinor: it.unitPriceMinor,
          totalMinor: it.totalMinor,
        })),
      );

      // Update inventory balances when productId is linked
      let branchIdForStock = params.branchId;
      if (!branchIdForStock) {
        const [primaryBranch] = await tx
          .select()
          .from(branches)
          .where(eq(branches.businessId, params.businessId))
          .limit(1);
        branchIdForStock = primaryBranch?.id ?? null;
      }

      if (branchIdForStock) {
        for (const it of params.items) {
          if (!it.productId) continue;
          const delta =
            params.txType === 'sale' || params.txType === 'credit_sale'
              ? -Math.abs(it.quantity)
              : params.txType === 'purchase' || params.txType === 'refund'
                ? Math.abs(it.quantity)
                : 0;

          if (delta !== 0) {
            await tx.insert(stockMovements).values({
              businessId: params.businessId,
              branchId: branchIdForStock,
              productId: it.productId,
              movementType: delta > 0 ? 'in' : 'out',
              quantityDelta: delta,
              referenceType: params.txType,
              referenceId: createdTx.id,
              note: params.notes,
            });

            const existingBal = await tx
              .select()
              .from(inventoryBalances)
              .where(
                and(
                  eq(inventoryBalances.businessId, params.businessId),
                  eq(inventoryBalances.branchId, branchIdForStock),
                  eq(inventoryBalances.productId, it.productId),
                ),
              )
              .limit(1);

            if (existingBal[0]) {
              await tx
                .update(inventoryBalances)
                .set({
                  quantityOnHand: existingBal[0].quantityOnHand + delta,
                  updatedAt: new Date(),
                })
                .where(eq(inventoryBalances.id, existingBal[0].id));
            } else {
              await tx.insert(inventoryBalances).values({
                businessId: params.businessId,
                branchId: branchIdForStock,
                productId: it.productId,
                quantityOnHand: Math.max(0, delta),
              });
            }
          }
        }
      }
    }

    // 8. Record payment or expense sub-records
    if (
      (params.txType === 'payment_in' ||
        ((params.txType === 'sale' || params.txType === 'credit_sale') && params.paidMinor > 0)) &&
      params.paidMinor > 0
    ) {
      await tx.insert(payments).values({
        businessId: params.businessId,
        transactionId: createdTx.id,
        customerId: resolvedCustomerId,
        direction: 'in',
        amountMinor: params.paidMinor,
        method: params.paymentMethod,
        referenceNote: params.notes,
        paidDate: params.txDate,
        journalEntryId: je.id,
      });
    }

    if (
      (params.txType === 'payment_out' ||
        (params.txType === 'purchase' && params.paidMinor > 0)) &&
      params.paidMinor > 0
    ) {
      await tx.insert(payments).values({
        businessId: params.businessId,
        transactionId: createdTx.id,
        supplierId: resolvedSupplierId,
        direction: 'out',
        amountMinor: params.paidMinor,
        method: params.paymentMethod,
        referenceNote: params.notes,
        paidDate: params.txDate,
        journalEntryId: je.id,
      });
    }

    if (params.txType === 'expense') {
      await tx.insert(expenses).values({
        businessId: params.businessId,
        branchId: params.branchId ?? null,
        categoryName: params.expenseCategory || 'General',
        title: params.notes || 'Business Expense',
        amountMinor: params.totalMinor,
        paymentMethod: params.paymentMethod,
        isRecurring: params.isRecurringExpense ?? false,
        recurringInterval: params.isRecurringExpense ? 'monthly' : 'none',
        expenseDate: params.txDate,
        journalEntryId: je.id,
      });
    }

    // 9. Update Customer Khata Balance or Supplier Payable Balance
    if (resolvedCustomerId && posting.customerBalanceDeltaMinor !== 0) {
      await tx
        .update(customers)
        .set({
          currentBalanceMinor: sql`${customers.currentBalanceMinor} + ${posting.customerBalanceDeltaMinor}`,
          updatedAt: new Date(),
        })
        .where(
          and(eq(customers.id, resolvedCustomerId), eq(customers.businessId, params.businessId)),
        );
    }

    if (resolvedSupplierId && posting.supplierPayableDeltaMinor !== 0) {
      await tx
        .update(suppliers)
        .set({
          currentPayableMinor: sql`${suppliers.currentPayableMinor} + ${posting.supplierPayableDeltaMinor}`,
          updatedAt: new Date(),
        })
        .where(
          and(eq(suppliers.id, resolvedSupplierId), eq(suppliers.businessId, params.businessId)),
        );
    }

    // 10. Immutable Audit Log
    await tx.insert(auditLogs).values({
      businessId: params.businessId,
      actorProfileId: params.profileId,
      action: `transaction.${params.txType}.posted`,
      entityType: 'transaction',
      entityId: createdTx.id,
      details: {
        totalMinor: params.totalMinor,
        paidMinor: params.paidMinor,
        dueMinor: posting.dueMinor,
        source: params.source,
        journalEntryNumber: entryNumber,
      },
    });

    return { transaction: createdTx, journalEntry: je, deduplicated: false };
  });
}

export async function reverseTransaction(params: {
  businessId: string;
  transactionId: string;
  profileId: string;
  reason: string;
}) {
  return await db.transaction(async (tx) => {
    const [origTx] = await tx
      .select()
      .from(transactions)
      .where(
        and(eq(transactions.id, params.transactionId), eq(transactions.businessId, params.businessId)),
      )
      .limit(1);

    if (!origTx) throw new Error('Transaction not found.');
    if (origTx.status === 'reversed') throw new Error('Transaction is already reversed.');
    if (!origTx.journalEntryId) throw new Error('Transaction has no journal entry to reverse.');

    const [origJe] = await tx
      .select()
      .from(journalEntries)
      .where(eq(journalEntries.id, origTx.journalEntryId))
      .limit(1);

    const origLines = await tx
      .select()
      .from(journalLines)
      .where(eq(journalLines.journalEntryId, origTx.journalEntryId));

    const revNumber = `REV-${Date.now().toString().slice(-6)}`;
    const [revJe] = await tx
      .insert(journalEntries)
      .values({
        businessId: params.businessId,
        branchId: origTx.branchId,
        entryNumber: revNumber,
        entryDate: new Date().toISOString().slice(0, 10),
        description: `Reversal of ${origJe?.entryNumber ?? origTx.id}: ${params.reason}`,
        referenceType: 'reversal',
        referenceId: origTx.id,
        idempotencyKey: `rev-${origTx.id}`,
        status: 'posted',
        reversedEntryId: origTx.journalEntryId,
        createdByProfileId: params.profileId,
      })
      .returning();

    const revLines = origLines.map((l) => ({
      businessId: params.businessId,
      journalEntryId: revJe.id,
      accountId: l.accountId,
      debitMinor: l.creditMinor,
      creditMinor: l.debitMinor,
      customerId: l.customerId,
      supplierId: l.supplierId,
      memo: `Reversal: ${l.memo}`,
    }));

    // Validate swapped lines balance
    validateBalancedLines(
      revLines.map((rl) => ({
        accountKey: 'cash', // key unused in validateBalancedLines
        debitMinor: rl.debitMinor,
        creditMinor: rl.creditMinor,
        memo: rl.memo,
      })),
    );

    await tx.insert(journalLines).values(revLines);

    await tx
      .update(journalEntries)
      .set({ status: 'reversed' })
      .where(eq(journalEntries.id, origTx.journalEntryId));

    await tx
      .update(transactions)
      .set({ status: 'reversed', updatedAt: new Date() })
      .where(eq(transactions.id, origTx.id));

    // Revert customer / supplier balances if applicable
    if (origTx.customerId) {
      if (origTx.txType === 'sale' || origTx.txType === 'credit_sale') {
        await tx
          .update(customers)
          .set({
            currentBalanceMinor: sql`${customers.currentBalanceMinor} - ${origTx.dueMinor}`,
            updatedAt: new Date(),
          })
          .where(eq(customers.id, origTx.customerId));
      } else if (origTx.txType === 'payment_in') {
        await tx
          .update(customers)
          .set({
            currentBalanceMinor: sql`${customers.currentBalanceMinor} + ${origTx.totalMinor}`,
            updatedAt: new Date(),
          })
          .where(eq(customers.id, origTx.customerId));
      }
    }

    if (origTx.supplierId) {
      if (origTx.txType === 'purchase') {
        await tx
          .update(suppliers)
          .set({
            currentPayableMinor: sql`${suppliers.currentPayableMinor} - ${origTx.dueMinor}`,
            updatedAt: new Date(),
          })
          .where(eq(suppliers.id, origTx.supplierId));
      } else if (origTx.txType === 'payment_out') {
        await tx
          .update(suppliers)
          .set({
            currentPayableMinor: sql`${suppliers.currentPayableMinor} + ${origTx.totalMinor}`,
            updatedAt: new Date(),
          })
          .where(eq(suppliers.id, origTx.supplierId));
      }
    }

    await tx.insert(auditLogs).values({
      businessId: params.businessId,
      actorProfileId: params.profileId,
      action: 'transaction.reversed',
      entityType: 'transaction',
      entityId: origTx.id,
      details: { reason: params.reason, reversalJournalNumber: revNumber },
    });

    return { reversedTransactionId: origTx.id, reversalJournalEntry: revJe };
  });
}

export async function getBusinessSnapshot(businessId: string) {
  const [biz] = await db.select().from(businesses).where(eq(businesses.id, businessId)).limit(1);
  if (!biz) throw new Error('Business not found.');

  const [
    bizBranches,
    bizCustomers,
    bizSuppliers,
    bizProducts,
    bizBalances,
    bizTransactions,
    bizExpenses,
    bizOrders,
    bizInvoices,
    bizEmployees,
    bizAccounts,
    bizJournalEntries,
    bizJournalLines,
    bizAuditLogs,
    bizNotifications,
    plans,
    subInquiries,
  ] = await Promise.all([
    db.select().from(branches).where(eq(branches.businessId, businessId)),
    db
      .select()
      .from(customers)
      .where(eq(customers.businessId, businessId))
      .orderBy(desc(customers.currentBalanceMinor)),
    db
      .select()
      .from(suppliers)
      .where(eq(suppliers.businessId, businessId))
      .orderBy(desc(suppliers.currentPayableMinor)),
    db.select().from(products).where(eq(products.businessId, businessId)).orderBy(products.name),
    db.select().from(inventoryBalances).where(eq(inventoryBalances.businessId, businessId)),
    db
      .select()
      .from(transactions)
      .where(eq(transactions.businessId, businessId))
      .orderBy(desc(transactions.createdAt))
      .limit(200),
    db
      .select()
      .from(expenses)
      .where(eq(expenses.businessId, businessId))
      .orderBy(desc(expenses.createdAt))
      .limit(100),
    db
      .select()
      .from(orders)
      .where(eq(orders.businessId, businessId))
      .orderBy(desc(orders.createdAt))
      .limit(100),
    db
      .select()
      .from(invoices)
      .where(eq(invoices.businessId, businessId))
      .orderBy(desc(invoices.createdAt))
      .limit(100),
    db.select().from(employees).where(eq(employees.businessId, businessId)),
    db.select().from(accounts).where(eq(accounts.businessId, businessId)),
    db
      .select()
      .from(journalEntries)
      .where(eq(journalEntries.businessId, businessId))
      .orderBy(desc(journalEntries.createdAt))
      .limit(100),
    db.select().from(journalLines).where(eq(journalLines.businessId, businessId)),
    db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.businessId, businessId))
      .orderBy(desc(auditLogs.createdAt))
      .limit(100),
    db
      .select()
      .from(notifications)
      .where(eq(notifications.businessId, businessId))
      .orderBy(desc(notifications.createdAt))
      .limit(50),
    db.select().from(subscriptionPlans).orderBy(subscriptionPlans.priceNprMonthly),
    db
      .select()
      .from(subscriptionInquiries)
      .where(eq(subscriptionInquiries.businessId, businessId))
      .orderBy(desc(subscriptionInquiries.createdAt)),
  ]);

  // Compute Trial Balance / Financial Summaries directly from immutable journal lines
  const accountBalances: Record<string, number> = {};
  for (const acc of bizAccounts) {
    accountBalances[acc.systemKey] = 0;
  }
  const accIdToKey = new Map(bizAccounts.map((a) => [a.id, a.systemKey]));

  for (const jl of bizJournalLines) {
    const key = accIdToKey.get(jl.accountId);
    if (!key) continue;
    // Assets & Expenses have debit-normal balances; Liabilities, Equity, Revenue have credit-normal
    const acc = bizAccounts.find((a) => a.id === jl.accountId);
    if (acc?.accountType === 'asset' || acc?.accountType === 'expense') {
      accountBalances[key] = (accountBalances[key] ?? 0) + jl.debitMinor - jl.creditMinor;
    } else {
      accountBalances[key] = (accountBalances[key] ?? 0) + jl.creditMinor - jl.debitMinor;
    }
  }

  return {
    business: biz,
    branches: bizBranches,
    customers: bizCustomers,
    suppliers: bizSuppliers,
    products: bizProducts,
    inventoryBalances: bizBalances,
    transactions: bizTransactions,
    expenses: bizExpenses,
    orders: bizOrders,
    invoices: bizInvoices,
    employees: bizEmployees,
    accounts: bizAccounts,
    accountBalances,
    journalEntries: bizJournalEntries,
    auditLogs: bizAuditLogs,
    notifications: bizNotifications,
    subscriptionPlans: plans,
    subscriptionInquiries: subInquiries,
  };
}
