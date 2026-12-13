export type AppLanguage = 'en' | 'ne';

export const CURRENCY_META: Record<string, { symbol: string; name: string }> = {
  NPR: { symbol: 'NPR', name: 'Nepalese Rupee' },
  USD: { symbol: '$', name: 'US Dollar' },
  INR: { symbol: '₹', name: 'Indian Rupee' },
  EUR: { symbol: '€', name: 'Euro' },
  GBP: { symbol: '£', name: 'British Pound' },
};

export function formatMoney(minorAmount: number, currency = 'NPR'): string {
  const major = (minorAmount || 0) / 100;
  const meta = CURRENCY_META[currency] || { symbol: currency, name: currency };
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(major));
  return `${major < 0 ? '-' : ''}${meta.symbol} ${formatted}`;
}

export const TRANSLATIONS: Record<AppLanguage, Record<string, string>> = {
  en: {
    brand: 'BolaKhata',
    tagline: 'Your Business. Your Voice.',
    dashboard: 'Dashboard',
    aiAssistant: 'AI Chat',
    khata: 'Khata',
    customers: 'Customers',
    suppliers: 'Suppliers',
    sales: 'Sales',
    expenses: 'Expenses',
    inventory: 'Inventory',
    orders: 'Orders',
    billing: 'Billing',
    reports: 'Reports',
    employees: 'Employees',
    settings: 'Settings',
    adminPanel: 'Admin Panel',
    speakNow: 'Voice Call',
    voicePromptPlaceholder: 'Say or type: "Ram le 500 ko saman lagyo, 200 tiryo"',
    cashInHand: 'Cash & Bank Balance',
    receivables: 'Customer Khata Due',
    payables: 'Supplier Payables',
    salesRevenue: 'Total Sales Revenue',
    operatingExpenses: 'Operating Expenses',
    netProfit: 'Net Profit',
    pendingOffline: 'Pending Offline Sync',
    syncNow: 'Sync Queue Now',
    upgradePlan: 'Upgrade to Pro Khata (NPR 199/mo)',
    signOut: 'Sign Out',
    businessMode: 'Business Finance',
    individualMode: 'Individual Finance',
    switchMode: 'Switch Mode',
    personalOverview: 'Overview',
    friendsUdharo: 'Friends Udharo',
    billSplit: 'Bill Split',
    incomeExpense: 'Income & Expense',
    wallets: 'Wallets',
    budgets: 'Budgets',
    savingsGoals: 'Savings Goals',
    billsEmi: 'Bills & EMI',
  },
  ne: {
    brand: 'बोलाखाता',
    tagline: 'तपाईंको व्यापार। तपाईंको आवाज।',
    dashboard: 'ड्यासबोर्ड',
    aiAssistant: 'एआई च्याट',
    khata: 'खाता',
    customers: 'ग्राहकहरू',
    suppliers: 'आपूर्तिकर्ता',
    sales: 'बिक्री',
    expenses: 'खर्च',
    inventory: 'स्टक / सामान',
    orders: 'अर्डरहरू',
    billing: 'बिलिङ / इनभ्वाइस',
    reports: 'रिपोर्ट',
    employees: 'कर्मचारी',
    settings: 'सेटिङ्स',
    adminPanel: 'एडमिन प्यानल',
    speakNow: 'भ्वाइस कल',
    voicePromptPlaceholder: 'बोल्नुहोस् वा लेख्नुहोस्: "रामले ५०० को सामान लग्यो, २०० तिर्यो"',
    cashInHand: 'नगद र बैंक मौज्दात',
    receivables: 'उधारो उठाउन बाँकी',
    payables: 'आपूर्तिकर्ता तिर्न बाँकी',
    salesRevenue: 'कुल बिक्री आम्दानी',
    operatingExpenses: 'कुल खर्च',
    netProfit: 'खुद नाफा',
    pendingOffline: 'अफलाइन सिंक बाँकी',
    syncNow: 'अहिले सिंक गर्नुहोस्',
    upgradePlan: 'प्रो खाता लिनुहोस् (रु. १९९/महिना)',
    signOut: 'साइन आउट',
    businessMode: 'व्यापार वित्त',
    individualMode: 'व्यक्तिगत वित्त',
    switchMode: 'मोड बदल्नुहोस्',
    personalOverview: 'सारांश',
    friendsUdharo: 'साथीभाइ उधारो',
    billSplit: 'बिल बाँडफाँड',
    incomeExpense: 'आम्दानी र खर्च',
    wallets: 'वालेटहरू',
    budgets: 'बजेट',
    savingsGoals: 'बचत लक्ष्य',
    billsEmi: 'बिल र EMI',
  },
};

export function t(lang: AppLanguage, key: string): string {
  return TRANSLATIONS[lang]?.[key] ?? TRANSLATIONS.en[key] ?? key;
}
