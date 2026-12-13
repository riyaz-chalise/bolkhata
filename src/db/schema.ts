import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

// 1. User Profiles (linked to Firebase Auth UID)
export const profiles = pgTable('profiles', {
  id: uuid('id').defaultRandom().primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull().default(''),
  phone: text('phone').notNull().default(''),
  preferredLanguage: text('preferred_language').notNull().default('en'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 2. Businesses
export const businesses = pgTable('businesses', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerProfileId: uuid('owner_profile_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  businessType: text('business_type').notNull().default('retail'), // kirana, retail, restaurant, wholesale, home_business, freelancer, service, manufacturing
  currency: text('currency').notNull().default('NPR'),
  country: text('country').notNull().default('NP'),
  timezone: text('timezone').notNull().default('Asia/Kathmandu'),
  dateFormat: text('date_format').notNull().default('YYYY-MM-DD'),
  taxRateBps: integer('tax_rate_bps').notNull().default(1300), // 13.00% VAT default configurable
  subscriptionTier: text('subscription_tier').notNull().default('free'), // free | pro_khata | business
  aiVoiceUsedMonth: integer('ai_voice_used_month').notNull().default(0),
  onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 3. Branches
export const branches = pgTable(
  'branches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    address: text('address').notNull().default(''),
    phone: text('phone').notNull().default(''),
    isPrimary: boolean('is_primary').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('branches_business_idx').on(t.businessId)],
);

// 4. Memberships (Multi-role RBAC & business isolation)
export const memberships = pgTable(
  'memberships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    profileId: uuid('profile_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    role: text('role').notNull().default('owner'), // owner | manager | cashier | accountant
    permissions: jsonb('permissions').$type<string[]>().notNull().default(['all']),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('memberships_biz_profile_uidx').on(t.businessId, t.profileId),
    index('memberships_profile_idx').on(t.profileId),
  ],
);

// 5. Customers
export const customers = pgTable(
  'customers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    phone: text('phone').notNull().default(''),
    email: text('email').notNull().default(''),
    address: text('address').notNull().default(''),
    openingBalanceMinor: bigint('opening_balance_minor', { mode: 'number' }).notNull().default(0),
    currentBalanceMinor: bigint('current_balance_minor', { mode: 'number' }).notNull().default(0), // positive = customer owes business (receivable)
    notes: text('notes').notNull().default(''),
    lastReminderAt: timestamp('last_reminder_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('customers_business_idx').on(t.businessId),
    index('customers_name_idx').on(t.businessId, t.name),
  ],
);

// 6. Suppliers
export const suppliers = pgTable(
  'suppliers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    phone: text('phone').notNull().default(''),
    email: text('email').notNull().default(''),
    address: text('address').notNull().default(''),
    openingPayableMinor: bigint('opening_payable_minor', { mode: 'number' }).notNull().default(0),
    currentPayableMinor: bigint('current_payable_minor', { mode: 'number' }).notNull().default(0), // positive = business owes supplier
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('suppliers_business_idx').on(t.businessId)],
);

// 7. Categories
export const categories = pgTable(
  'categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    type: text('type').notNull().default('product'), // product | expense
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('categories_business_idx').on(t.businessId)],
);

// 8. Products
export const products = pgTable(
  'products',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    sku: text('sku').notNull().default(''),
    barcode: text('barcode').notNull().default(''),
    unit: text('unit').notNull().default('pcs'),
    purchasePriceMinor: bigint('purchase_price_minor', { mode: 'number' }).notNull().default(0),
    sellingPriceMinor: bigint('selling_price_minor', { mode: 'number' }).notNull().default(0),
    lowStockThreshold: integer('low_stock_threshold').notNull().default(5),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('products_business_idx').on(t.businessId)],
);

// 9. Inventory Balances
export const inventoryBalances = pgTable(
  'inventory_balances',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id')
      .references(() => branches.id, { onDelete: 'cascade' })
      .notNull(),
    productId: uuid('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    quantityOnHand: integer('quantity_on_hand').notNull().default(0),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('inv_bal_biz_branch_prod_uidx').on(t.businessId, t.branchId, t.productId),
  ],
);

// 10. Stock Movements
export const stockMovements = pgTable(
  'stock_movements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id')
      .references(() => branches.id, { onDelete: 'cascade' })
      .notNull(),
    productId: uuid('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    movementType: text('movement_type').notNull(), // in | out | adjustment
    quantityDelta: integer('quantity_delta').notNull(),
    referenceType: text('reference_type').notNull().default('manual'),
    referenceId: uuid('reference_id'),
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('stock_movements_business_idx').on(t.businessId)],
);

// 11. Chart of Accounts
export const accounts = pgTable(
  'accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    accountType: text('account_type').notNull(), // asset | liability | equity | revenue | expense
    systemKey: text('system_key').notNull(), // cash | bank | accounts_receivable | accounts_payable | sales_revenue | operating_expenses | inventory_asset | owner_equity | purchases_cogs
    isSystem: boolean('is_system').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('accounts_biz_code_uidx').on(t.businessId, t.code),
    uniqueIndex('accounts_biz_syskey_uidx').on(t.businessId, t.systemKey),
  ],
);

// 12. Journal Entries (Immutable once posted; corrections create reversals)
export const journalEntries = pgTable(
  'journal_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    entryNumber: text('entry_number').notNull(),
    entryDate: text('entry_date').notNull(), // YYYY-MM-DD
    description: text('description').notNull(),
    referenceType: text('reference_type').notNull().default('transaction'),
    referenceId: uuid('reference_id'),
    idempotencyKey: text('idempotency_key').notNull(),
    status: text('status').notNull().default('posted'), // posted | reversed
    reversedEntryId: uuid('reversed_entry_id'),
    createdByProfileId: uuid('created_by_profile_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('journal_biz_idemp_uidx').on(t.businessId, t.idempotencyKey),
    index('journal_biz_date_idx').on(t.businessId, t.entryDate),
  ],
);

// 13. Journal Lines (Sum of debits === Sum of credits enforced in engine)
export const journalLines = pgTable(
  'journal_lines',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    journalEntryId: uuid('journal_entry_id')
      .references(() => journalEntries.id, { onDelete: 'cascade' })
      .notNull(),
    accountId: uuid('account_id')
      .references(() => accounts.id, { onDelete: 'restrict' })
      .notNull(),
    debitMinor: bigint('debit_minor', { mode: 'number' }).notNull().default(0),
    creditMinor: bigint('credit_minor', { mode: 'number' }).notNull().default(0),
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    supplierId: uuid('supplier_id').references(() => suppliers.id, { onDelete: 'set null' }),
    memo: text('memo').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('journal_lines_entry_idx').on(t.journalEntryId),
    index('journal_lines_business_idx').on(t.businessId),
  ],
);

// 14. Business Transactions
export const transactions = pgTable(
  'transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    txType: text('tx_type').notNull(), // sale | credit_sale | payment_in | expense | purchase | payment_out | refund | adjustment | daily_closing
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    supplierId: uuid('supplier_id').references(() => suppliers.id, { onDelete: 'set null' }),
    totalMinor: bigint('total_minor', { mode: 'number' }).notNull().default(0),
    paidMinor: bigint('paid_minor', { mode: 'number' }).notNull().default(0),
    dueMinor: bigint('due_minor', { mode: 'number' }).notNull().default(0),
    discountMinor: bigint('discount_minor', { mode: 'number' }).notNull().default(0),
    taxMinor: bigint('tax_minor', { mode: 'number' }).notNull().default(0),
    paymentMethod: text('payment_method').notNull().default('cash'), // cash | bank | esewa | khalti | fonepay | credit | card
    notes: text('notes').notNull().default(''),
    txDate: text('tx_date').notNull(), // YYYY-MM-DD
    idempotencyKey: text('idempotency_key').notNull(),
    status: text('status').notNull().default('posted'), // posted | reversed
    source: text('source').notNull().default('manual'), // manual | voice | receipt | offline_sync
    journalEntryId: uuid('journal_entry_id').references(() => journalEntries.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('tx_biz_idemp_uidx').on(t.businessId, t.idempotencyKey),
    index('tx_biz_date_idx').on(t.businessId, t.txDate),
  ],
);

// 15. Transaction Line Items
export const transactionEntries = pgTable(
  'transaction_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    transactionId: uuid('transaction_id')
      .references(() => transactions.id, { onDelete: 'cascade' })
      .notNull(),
    productId: uuid('product_id').references(() => products.id, { onDelete: 'set null' }),
    description: text('description').notNull(),
    quantity: integer('quantity').notNull().default(1),
    unitPriceMinor: bigint('unit_price_minor', { mode: 'number' }).notNull().default(0),
    totalMinor: bigint('total_minor', { mode: 'number' }).notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('tx_entries_tx_idx').on(t.transactionId)],
);

// 16. Payments
export const payments = pgTable(
  'payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    transactionId: uuid('transaction_id').references(() => transactions.id, { onDelete: 'set null' }),
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    supplierId: uuid('supplier_id').references(() => suppliers.id, { onDelete: 'set null' }),
    direction: text('direction').notNull(), // in | out
    amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),
    method: text('method').notNull().default('cash'),
    referenceNote: text('reference_note').notNull().default(''),
    paidDate: text('paid_date').notNull(),
    journalEntryId: uuid('journal_entry_id').references(() => journalEntries.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('payments_business_idx').on(t.businessId)],
);

// 17. Expenses
export const expenses = pgTable(
  'expenses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'set null' }),
    categoryName: text('category_name').notNull().default('General'),
    title: text('title').notNull(),
    amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),
    paymentMethod: text('payment_method').notNull().default('cash'),
    isRecurring: boolean('is_recurring').notNull().default(false),
    recurringInterval: text('recurring_interval').notNull().default('none'), // none | weekly | monthly
    receiptSummary: text('receipt_summary').notNull().default(''),
    expenseDate: text('expense_date').notNull(),
    journalEntryId: uuid('journal_entry_id').references(() => journalEntries.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('expenses_business_idx').on(t.businessId)],
);

// 18. Orders
export const orders = pgTable(
  'orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    orderNumber: text('order_number').notNull(),
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    customerName: text('customer_name').notNull(),
    totalMinor: bigint('total_minor', { mode: 'number' }).notNull().default(0),
    paidMinor: bigint('paid_minor', { mode: 'number' }).notNull().default(0),
    paymentStatus: text('payment_status').notNull().default('unpaid'), // unpaid | partial | paid
    processingStatus: text('processing_status').notNull().default('pending'), // pending | confirmed | packed | completed | cancelled
    deliveryStatus: text('delivery_status').notNull().default('pending'), // pending | dispatched | delivered
    notes: text('notes').notNull().default(''),
    orderDate: text('order_date').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('orders_business_idx').on(t.businessId)],
);

// 19. Order Items
export const orderItems = pgTable(
  'order_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    orderId: uuid('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    productId: uuid('product_id').references(() => products.id, { onDelete: 'set null' }),
    itemName: text('item_name').notNull(),
    quantity: integer('quantity').notNull().default(1),
    unitPriceMinor: bigint('unit_price_minor', { mode: 'number' }).notNull().default(0),
    lineTotalMinor: bigint('line_total_minor', { mode: 'number' }).notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('order_items_order_idx').on(t.orderId)],
);

// 20. Invoices
export const invoices = pgTable(
  'invoices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),
    transactionId: uuid('transaction_id').references(() => transactions.id, { onDelete: 'set null' }),
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    customerName: text('customer_name').notNull(),
    invoiceNumber: text('invoice_number').notNull(),
    subtotalMinor: bigint('subtotal_minor', { mode: 'number' }).notNull().default(0),
    discountMinor: bigint('discount_minor', { mode: 'number' }).notNull().default(0),
    taxMinor: bigint('tax_minor', { mode: 'number' }).notNull().default(0),
    totalMinor: bigint('total_minor', { mode: 'number' }).notNull().default(0),
    paidMinor: bigint('paid_minor', { mode: 'number' }).notNull().default(0),
    status: text('status').notNull().default('issued'), // draft | issued | partial | paid | void
    issueDate: text('issue_date').notNull(),
    dueDate: text('due_date').notNull().default(''),
    itemsJson: jsonb('items_json')
      .$type<Array<{ name: string; quantity: number; unitPriceMinor: number; totalMinor: number }>>()
      .notNull()
      .default([]),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('invoices_biz_num_uidx').on(t.businessId, t.invoiceNumber),
    index('invoices_business_idx').on(t.businessId),
  ],
);

// 21. Employees
export const employees = pgTable(
  'employees',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    fullName: text('full_name').notNull(),
    phone: text('phone').notNull().default(''),
    email: text('email').notNull().default(''),
    role: text('role').notNull().default('cashier'), // manager | cashier | accountant | delivery
    salaryMinor: bigint('salary_minor', { mode: 'number' }).notNull().default(0),
    status: text('status').notNull().default('active'), // active | inactive
    permissions: jsonb('permissions').$type<string[]>().notNull().default(['sales', 'khata']),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('employees_business_idx').on(t.businessId)],
);

// 22. Business Tasks
export const businessTasks = pgTable(
  'business_tasks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    dueDate: text('due_date').notNull().default(''),
    status: text('status').notNull().default('open'), // open | done
    priority: text('priority').notNull().default('medium'),
    linkedCustomerId: uuid('linked_customer_id').references(() => customers.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('tasks_business_idx').on(t.businessId)],
);

// 23. Voice Sessions
export const voiceSessions = pgTable(
  'voice_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    profileId: uuid('profile_id').references(() => profiles.id, { onDelete: 'set null' }),
    rawTranscript: text('raw_transcript').notNull(),
    detectedLanguage: text('detected_language').notNull().default('mixed'),
    provider: text('provider').notNull().default('gemini-4-hydrogen'),
    status: text('status').notNull().default('processed'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('voice_sessions_business_idx').on(t.businessId)],
);

// 24. AI Proposals (AI never silently modifies ledger; always awaits explicit confirmation)
export const aiProposals = pgTable(
  'ai_proposals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    voiceSessionId: uuid('voice_session_id').references(() => voiceSessions.id, {
      onDelete: 'set null',
    }),
    intent: text('intent').notNull(),
    confidence: integer('confidence').notNull().default(90), // 0-100
    structuredPayload: jsonb('structured_payload').$type<Record<string, unknown>>().notNull(),
    summaryText: text('summary_text').notNull(),
    clarificationQuestion: text('clarification_question'),
    status: text('status').notNull().default('pending_confirmation'), // pending_confirmation | confirmed | rejected
    confirmedTransactionId: uuid('confirmed_transaction_id').references(() => transactions.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('ai_proposals_business_idx').on(t.businessId)],
);

// 25. Audit Logs
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    actorProfileId: uuid('actor_profile_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('audit_logs_business_idx').on(t.businessId)],
);

// 26. Notifications
export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    severity: text('severity').notNull().default('info'), // info | warning | success
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('notifications_business_idx').on(t.businessId)],
);

// 27. Subscription Plans (DB-driven pricing & limits)
export const subscriptionPlans = pgTable('subscription_plans', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: text('code').notNull().unique(), // free | pro_khata | business
  name: text('name').notNull(),
  tagline: text('tagline').notNull(),
  priceNprMonthly: integer('price_npr_monthly').notNull().default(0),
  voiceMonthlyLimit: integer('voice_monthly_limit').notNull().default(5),
  branchLimit: integer('branch_limit').notNull().default(1),
  features: jsonb('features').$type<string[]>().notNull().default([]),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 28. Subscriptions
export const subscriptions = pgTable(
  'subscriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    planCode: text('plan_code').notNull().default('free'),
    status: text('status').notNull().default('active'),
    startedAt: timestamp('started_at').defaultNow().notNull(),
    renewsAt: timestamp('renews_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('subscriptions_business_uidx').on(t.businessId)],
);

// 29. Subscription Inquiries (Order Pro Khata 199/mo & send inquiry to team 9803800080 - Founder Riyaz Chalise)
export const subscriptionInquiries = pgTable(
  'subscription_inquiries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    profileId: uuid('profile_id').references(() => profiles.id, { onDelete: 'set null' }),
    fullName: text('full_name').notNull(),
    phoneNumber: text('phone_number').notNull(),
    planCode: text('plan_code').notNull().default('pro_khata'),
    businessName: text('business_name').notNull().default(''),
    message: text('message').notNull().default(''),
    contactTeamNumber: text('contact_team_number').notNull().default('9803800080'),
    founderName: text('founder_name').notNull().default('Riyaz Chalise'),
    status: text('status').notNull().default('pending'), // pending | contacted | activated
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('sub_inquiries_business_idx').on(t.businessId)],
);
