export type NavSection =
  | 'dashboard'
  | 'ai_assistant'
  | 'khata'
  | 'customers'
  | 'suppliers'
  | 'sales'
  | 'expenses'
  | 'inventory'
  | 'orders'
  | 'billing'
  | 'reports'
  | 'employees'
  | 'settings'
  | 'admin_panel';

export interface BusinessRecord {
  id: string;
  name: string;
  businessType: string;
  currency: string;
  country: string;
  timezone: string;
  dateFormat: string;
  taxRateBps: number;
  subscriptionTier: string;
  aiVoiceUsedMonth: number;
  onboardingCompleted: boolean;
}

export interface CustomerRecord {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  openingBalanceMinor: number;
  currentBalanceMinor: number;
  notes: string;
  lastReminderAt: string | null;
}

export interface SupplierRecord {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  openingPayableMinor: number;
  currentPayableMinor: number;
  notes: string;
}

export interface ProductRecord {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  unit: string;
  purchasePriceMinor: number;
  sellingPriceMinor: number;
  lowStockThreshold: number;
}

export interface TransactionRecord {
  id: string;
  txType: string;
  customerId: string | null;
  supplierId: string | null;
  totalMinor: number;
  paidMinor: number;
  dueMinor: number;
  paymentMethod: string;
  notes: string;
  txDate: string;
  status: string;
  source: string;
  journalEntryId: string | null;
  createdAt: string;
}

export interface SubscriptionPlanRecord {
  id: string;
  code: string;
  name: string;
  tagline: string;
  priceNprMonthly: number;
  voiceMonthlyLimit: number;
  branchLimit: number;
  features: string[];
}

export interface SubscriptionInquiryRecord {
  id: string;
  fullName: string;
  phoneNumber: string;
  planCode: string;
  message: string;
  contactTeamNumber: string;
  founderName: string;
  status: string;
  createdAt: string;
}

export interface BusinessSnapshot {
  business: BusinessRecord;
  branches: Array<{ id: string; name: string; address: string; phone: string; isPrimary: boolean }>;
  customers: CustomerRecord[];
  suppliers: SupplierRecord[];
  products: ProductRecord[];
  inventoryBalances: Array<{ id: string; branchId: string; productId: string; quantityOnHand: number }>;
  transactions: TransactionRecord[];
  expenses: Array<{
    id: string;
    categoryName: string;
    title: string;
    amountMinor: number;
    paymentMethod: string;
    isRecurring: boolean;
    expenseDate: string;
  }>;
  orders: Array<{
    id: string;
    orderNumber: string;
    customerName: string;
    totalMinor: number;
    paidMinor: number;
    paymentStatus: string;
    processingStatus: string;
    deliveryStatus: string;
    orderDate: string;
  }>;
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    customerName: string;
    subtotalMinor: number;
    discountMinor: number;
    taxMinor: number;
    totalMinor: number;
    paidMinor: number;
    status: string;
    issueDate: string;
    dueDate: string;
    itemsJson: Array<{ name: string; quantity: number; unitPriceMinor: number; totalMinor: number }>;
    notes: string;
  }>;
  employees: Array<{
    id: string;
    fullName: string;
    phone: string;
    email: string;
    role: string;
    salaryMinor: number;
    status: string;
  }>;
  accounts: Array<{ id: string; code: string; name: string; accountType: string; systemKey: string }>;
  accountBalances: Record<string, number>;
  journalEntries: Array<{
    id: string;
    entryNumber: string;
    entryDate: string;
    description: string;
    referenceType: string;
    status: string;
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    details: Record<string, unknown>;
    createdAt: string;
  }>;
  notifications: Array<{
    id: string;
    title: string;
    message: string;
    severity: string;
    isRead: boolean;
    createdAt: string;
  }>;
  subscriptionPlans: SubscriptionPlanRecord[];
  subscriptionInquiries: SubscriptionInquiryRecord[];
}
