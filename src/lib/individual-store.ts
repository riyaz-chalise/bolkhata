import type {
  AppMode,
  FriendContact,
  IndividualWorkspaceData,
  ParsedPersonalCommand,
  PaymentMethod,
  UdharoEntry,
  UdharoType,
  WalletAccount,
} from '../types/individual';

export const EXPENSE_CATEGORIES = [
  'Food & Dining',
  'Groceries',
  'Rent & Housing',
  'Transport & Fuel',
  'Utilities & Internet',
  'Shopping',
  'Health & Medical',
  'Education',
  'Entertainment',
  'Travel',
  'Bills & Subscriptions',
  'Family & Gifts',
  'Other',
];

export const INCOME_CATEGORIES = [
  'Salary',
  'Freelance & Side Income',
  'Business Profit',
  'Allowance / Family',
  'Cashback & Refund',
  'Gift',
  'Investment / Interest',
  'Other',
];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash Wallet',
  bank: 'Bank Account',
  esewa: 'eSewa',
  khalti: 'Khalti',
  fonepay: 'Fonepay',
  card: 'Card',
};

const DEFAULT_WALLETS: WalletAccount[] = [
  { id: 'cash', name: 'Cash Wallet', openingMinor: 0 },
  { id: 'bank', name: 'Bank Account', openingMinor: 0 },
  { id: 'esewa', name: 'eSewa', openingMinor: 0 },
  { id: 'khalti', name: 'Khalti', openingMinor: 0 },
  { id: 'fonepay', name: 'Fonepay', openingMinor: 0 },
  { id: 'card', name: 'Card', openingMinor: 0 },
];

const MODE_KEY_PREFIX = 'bolkhata_mode_v1:';
const PENDING_MODE_KEY = 'bolkhata_pending_mode_v1';
const DATA_KEY_PREFIX = 'bolkhata_individual_v1:';

export function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function toMinor(major: number): number {
  if (!Number.isFinite(major)) return 0;
  return Math.round(major * 100);
}

export function getPendingAppMode(): AppMode | null {
  try {
    const val = localStorage.getItem(PENDING_MODE_KEY);
    return val === 'business' || val === 'individual' ? val : null;
  } catch {
    return null;
  }
}

export function setPendingAppMode(mode: AppMode | null): void {
  try {
    if (mode) {
      localStorage.setItem(PENDING_MODE_KEY, mode);
    } else {
      localStorage.removeItem(PENDING_MODE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getUserAppMode(uid: string): AppMode | null {
  try {
    const val = localStorage.getItem(`${MODE_KEY_PREFIX}${uid}`);
    return val === 'business' || val === 'individual' ? val : null;
  } catch {
    return null;
  }
}

export function setUserAppMode(uid: string, mode: AppMode | null): void {
  try {
    if (mode) {
      localStorage.setItem(`${MODE_KEY_PREFIX}${uid}`, mode);
    } else {
      localStorage.removeItem(`${MODE_KEY_PREFIX}${uid}`);
    }
  } catch {
    // ignore storage errors
  }
}

export function createEmptyIndividualData(
  displayName = 'Personal Wallet',
  language: 'en' | 'ne' = 'en',
): IndividualWorkspaceData {
  return {
    version: 1,
    settings: {
      displayName,
      currency: 'NPR',
      language,
    },
    wallets: DEFAULT_WALLETS.map((w) => ({ ...w })),
    friends: [],
    udharoEntries: [],
    splits: [],
    transactions: [],
    budgets: [],
    goals: [],
    bills: [],
  };
}

export function loadIndividualData(
  uid: string,
  displayName = 'Personal Wallet',
): IndividualWorkspaceData {
  try {
    const raw = localStorage.getItem(`${DATA_KEY_PREFIX}${uid}`);
    if (!raw) return createEmptyIndividualData(displayName);
    const parsed = JSON.parse(raw) as Partial<IndividualWorkspaceData>;
    const empty = createEmptyIndividualData(displayName);
    return {
      version: 1,
      settings: {
        displayName: parsed.settings?.displayName || displayName,
        currency: parsed.settings?.currency || 'NPR',
        language: parsed.settings?.language === 'ne' ? 'ne' : 'en',
      },
      wallets:
        Array.isArray(parsed.wallets) && parsed.wallets.length > 0
          ? parsed.wallets
          : empty.wallets,
      friends: Array.isArray(parsed.friends) ? parsed.friends : [],
      udharoEntries: Array.isArray(parsed.udharoEntries) ? parsed.udharoEntries : [],
      splits: Array.isArray(parsed.splits) ? parsed.splits : [],
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
      goals: Array.isArray(parsed.goals) ? parsed.goals : [],
      bills: Array.isArray(parsed.bills) ? parsed.bills : [],
    };
  } catch {
    return createEmptyIndividualData(displayName);
  }
}

export function saveIndividualData(uid: string, data: IndividualWorkspaceData): void {
  try {
    localStorage.setItem(`${DATA_KEY_PREFIX}${uid}`, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
}

/**
 * Signed balance from user's perspective:
 * +positive => friend owes you (Leni)
 * -negative => you owe friend (Deni)
 */
export function udharoDeltaMinor(entry: Pick<UdharoEntry, 'type' | 'amountMinor'>): number {
  switch (entry.type) {
    case 'lent':
    case 'returned_out':
      return entry.amountMinor;
    case 'borrowed':
    case 'returned_in':
      return -entry.amountMinor;
  }
}

/**
 * Cash movement impact on user's wallet for an udharo entry:
 * lent / returned_out => cash leaves your wallet (-)
 * borrowed / returned_in => cash enters your wallet (+)
 * Note: bill-split auto entries without real cash exchange pass splitId !== null,
 * so wallet balance only reflects actual cash movements (entries where splitId is null).
 */
export function computeFriendBalanceMinor(friendId: string, entries: UdharoEntry[]): number {
  let sum = 0;
  for (const e of entries) {
    if (e.friendId === friendId) sum += udharoDeltaMinor(e);
  }
  return sum;
}

export function computeFriendSummaries(data: IndividualWorkspaceData) {
  const today = getTodayIso();
  return data.friends
    .map((friend) => {
      const friendEntries = data.udharoEntries
        .filter((e) => e.friendId === friend.id)
        .sort((a, b) => (b.date === a.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)));
      const balanceMinor = friendEntries.reduce((s, e) => s + udharoDeltaMinor(e), 0);
      const totalLentMinor = friendEntries
        .filter((e) => e.type === 'lent')
        .reduce((s, e) => s + e.amountMinor, 0);
      const totalBorrowedMinor = friendEntries
        .filter((e) => e.type === 'borrowed')
        .reduce((s, e) => s + e.amountMinor, 0);
      const overdueDueDate =
        balanceMinor !== 0
          ? friendEntries
              .filter((e) => e.dueDate && e.dueDate < today && (e.type === 'lent' || e.type === 'borrowed'))
              .map((e) => e.dueDate)
              .sort()[0] ?? null
          : null;
      return {
        friend,
        entries: friendEntries,
        balanceMinor,
        totalLentMinor,
        totalBorrowedMinor,
        overdueDueDate,
        lastActivityDate: friendEntries[0]?.date ?? friend.createdAt.slice(0, 10),
      };
    })
    .sort((a, b) => Math.abs(b.balanceMinor) - Math.abs(a.balanceMinor));
}

export function computeWalletBalances(data: IndividualWorkspaceData): Record<PaymentMethod, number> {
  const balances: Record<PaymentMethod, number> = {
    cash: 0,
    bank: 0,
    esewa: 0,
    khalti: 0,
    fonepay: 0,
    card: 0,
  };
  for (const w of data.wallets) {
    balances[w.id] = (balances[w.id] ?? 0) + (w.openingMinor || 0);
  }
  for (const tx of data.transactions) {
    balances[tx.method] =
      (balances[tx.method] ?? 0) + (tx.type === 'income' ? tx.amountMinor : -tx.amountMinor);
  }
  for (const u of data.udharoEntries) {
    // Split adjustments don't move wallet balance directly (the payer logs/adjusts separately or keeps wallet clean)
    if (u.splitId) continue;
    const cashDelta = u.type === 'borrowed' || u.type === 'returned_in' ? u.amountMinor : -u.amountMinor;
    balances[u.method] = (balances[u.method] ?? 0) + cashDelta;
  }
  return balances;
}

export function buildUdharoReminderMessage(
  friend: FriendContact,
  balanceMinor: number,
  currency: string,
  language: 'en' | 'ne',
): string {
  const absMajor = (Math.abs(balanceMinor) / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (balanceMinor > 0) {
    return language === 'ne'
      ? `नमस्ते ${friend.name}, साथी तपाईंको ${currency} ${absMajor} उधारो फिर्ता गर्न बाँकी छ। फुर्सदमा पठाइदिनुहोला है। धन्यवाद!`
      : `Hi ${friend.name}, just a friendly reminder that ${currency} ${absMajor} is pending from our udharo ledger. Please settle whenever convenient. Thanks!`;
  }
  return language === 'ne'
    ? `नमस्ते ${friend.name}, मेरो तर्फबाट तिर्न बाँकी ${currency} ${absMajor} छिट्टै पठाइदिनेछु। धन्यवाद!`
    : `Hi ${friend.name}, I noted that I owe you ${currency} ${absMajor}. I'll settle this soon. Thanks!`;
}

/**
 * Local deterministic command parser for Romanized Nepali, English & mixed phrases.
 * Always returns a preview object — never writes to storage without explicit confirmation.
 */
export function parsePersonalCommand(
  input: string,
  existingFriends: FriendContact[],
): ParsedPersonalCommand | null {
  const raw = input.trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();

  // Extract first positive number
  const numMatch = raw.replace(/,/g, '').match(/(\d+(?:\.\d{1,2})?)/);
  if (!numMatch) return null;
  const amountMajor = parseFloat(numMatch[1]);
  if (!Number.isFinite(amountMajor) || amountMajor <= 0) return null;
  const amountMinor = toMinor(amountMajor);

  // Detect payment method
  let method: PaymentMethod = 'cash';
  if (lower.includes('esewa')) method = 'esewa';
  else if (lower.includes('khalti')) method = 'khalti';
  else if (lower.includes('fonepay')) method = 'fonepay';
  else if (lower.includes('bank') || lower.includes('transfer')) method = 'bank';
  else if (lower.includes('card')) method = 'card';

  const date = getTodayIso();

  // 1. Check Udharo patterns (friends lending/borrowing/returning)
  const lentMatch =
    raw.match(/^([A-Za-z][A-Za-z\s]{0,30}?)\s+(?:lai|to)\s+/i) ||
    raw.match(/(?:lent|gave|diyo|diye|udharo\s+diyo)\s+(?:to\s+|lai\s+)?([A-Za-z][A-Za-z\s]{0,30})/i);
  const returnedInMatch = raw.match(/^([A-Za-z][A-Za-z\s]{0,30}?)\s+(?:bata|le)\s+.*?(?:aayo|firta|diyo|tiryo|paid\s+back|returned)/i);
  const borrowedMatch =
    raw.match(/^([A-Za-z][A-Za-z\s]{0,30}?)\s+(?:sanga|from)\s+.*?(?:liyo|liye|borrowed|took)/i) ||
    raw.match(/(?:borrowed|took|liyo|liye)\s+(?:from\s+|sanga\s+)?([A-Za-z][A-Za-z\s]{0,30})/i);
  const returnedOutMatch = raw.match(/^([A-Za-z][A-Za-z\s]{0,30}?)\s+(?:lai)\s+.*?(?:tiryo|tire|firta|repaid|returned)/i);

  const pickFriendName = (candidate: string | undefined): string => {
    const cleaned = (candidate || '').replace(/\b(ko|lai|bata|sanga|le|to|from|paid|back)\b/gi, '').trim();
    if (!cleaned) return '';
    const existing = existingFriends.find((f) => f.name.toLowerCase() === cleaned.toLowerCase());
    return existing ? existing.name : cleaned.replace(/\b\w/g, (c) => c.toUpperCase());
  };

  if (returnedOutMatch) {
    const friendName = pickFriendName(returnedOutMatch[1]);
    if (friendName) {
      return {
        kind: 'udharo',
        rawText: raw,
        friendName,
        udharoType: 'returned_out',
        amountMinor,
        method,
        date,
        note: raw,
        summary: `Repay ${friendName} (${amountMajor.toFixed(2)}) via ${PAYMENT_METHOD_LABELS[method]}`,
      };
    }
  }

  if (returnedInMatch) {
    const friendName = pickFriendName(returnedInMatch[1]);
    if (friendName) {
      const type: UdharoType = lower.includes('udharo') || lower.includes('firta') || lower.includes('return') || lower.includes('paid back') || lower.includes('aayo') || lower.includes('tiryo')
        ? 'returned_in'
        : 'lent';
      return {
        kind: 'udharo',
        rawText: raw,
        friendName,
        udharoType: type,
        amountMinor,
        method,
        date,
        note: raw,
        summary: `${friendName} returned ${amountMajor.toFixed(2)} via ${PAYMENT_METHOD_LABELS[method]}`,
      };
    }
  }

  if (borrowedMatch) {
    const friendName = pickFriendName(borrowedMatch[1]);
    if (friendName) {
      return {
        kind: 'udharo',
        rawText: raw,
        friendName,
        udharoType: 'borrowed',
        amountMinor,
        method,
        date,
        note: raw,
        summary: `Borrowed ${amountMajor.toFixed(2)} from ${friendName} via ${PAYMENT_METHOD_LABELS[method]}`,
      };
    }
  }

  if (lentMatch && (lower.includes('diyo') || lower.includes('diye') || lower.includes('lent') || lower.includes('gave') || lower.includes('udharo'))) {
    const friendName = pickFriendName(lentMatch[1]);
    if (friendName) {
      return {
        kind: 'udharo',
        rawText: raw,
        friendName,
        udharoType: 'lent',
        amountMinor,
        method,
        date,
        note: raw,
        summary: `Gave / Lent ${amountMajor.toFixed(2)} to ${friendName} via ${PAYMENT_METHOD_LABELS[method]}`,
      };
    }
  }

  // Also check if command mentions an existing friend name explicitly
  const matchedExisting = existingFriends.find((f) =>
    lower.includes(f.name.toLowerCase()),
  );
  if (matchedExisting) {
    const isReturnIn = lower.includes('aayo') || lower.includes('firta') || lower.includes('return') || lower.includes('bata');
    const isBorrow = lower.includes('borrow') || lower.includes('sanga') || lower.includes('liyo') || lower.includes('liye');
    const isRepay = lower.includes('tiryo') || lower.includes('repay');
    const type: UdharoType = isRepay
      ? 'returned_out'
      : isBorrow
        ? 'borrowed'
        : isReturnIn
          ? 'returned_in'
          : 'lent';
    return {
      kind: 'udharo',
      rawText: raw,
      friendName: matchedExisting.name,
      udharoType: type,
      amountMinor,
      method,
      date,
      note: raw,
      summary: `${type === 'lent' ? 'Lent to' : type === 'borrowed' ? 'Borrowed from' : type === 'returned_in' ? 'Received from' : 'Repaid to'} ${matchedExisting.name}: ${amountMajor.toFixed(2)}`,
    };
  }

  // 2. Otherwise Income vs Expense
  const isIncome =
    lower.includes('salary') ||
    lower.includes('income') ||
    lower.includes('kamai') ||
    lower.includes('freelance') ||
    lower.includes('bonus') ||
    lower.includes('allowance') ||
    lower.includes('refund') ||
    lower.includes('cashback');

  if (isIncome) {
    let category = 'Other';
    if (lower.includes('salary')) category = 'Salary';
    else if (lower.includes('freelance')) category = 'Freelance & Side Income';
    else if (lower.includes('allowance')) category = 'Allowance / Family';
    else if (lower.includes('refund') || lower.includes('cashback')) category = 'Cashback & Refund';
    return {
      kind: 'tx',
      rawText: raw,
      txType: 'income',
      category,
      amountMinor,
      method,
      date,
      note: raw,
      summary: `Income · ${category}: ${amountMajor.toFixed(2)} via ${PAYMENT_METHOD_LABELS[method]}`,
    };
  }

  let category = 'Other';
  if (/(food|khana|lunch|dinner|breakfast|coffee|tea|chiya|momo|cafe|snack|hotel)/i.test(lower)) category = 'Food & Dining';
  else if (/(grocery|kirana|sabji|tarkari|milk|dudh|rice|chamal)/i.test(lower)) category = 'Groceries';
  else if (/(rent|bhada|room|flat|hostel)/i.test(lower)) category = 'Rent & Housing';
  else if (/(bus|taxi|uber|pathao|indrive|petrol|fuel|bike|travel|ticket)/i.test(lower)) category = 'Transport & Fuel';
  else if (/(bijuli|electricity|water|pani|wifi|internet|recharge|ntc|ncell|bill)/i.test(lower)) category = 'Utilities & Internet';
  else if (/(shop|cloth|shoe|amazon|daraz|bag|gift)/i.test(lower)) category = 'Shopping';
  else if (/(medicine|doctor|hospital|ausadhi|clinic)/i.test(lower)) category = 'Health & Medical';
  else if (/(fee|book|course|college|school|tuition)/i.test(lower)) category = 'Education';
  else if (/(movie|cinema|game|netflix|spotify)/i.test(lower)) category = 'Entertainment';

  return {
    kind: 'tx',
    rawText: raw,
    txType: 'expense',
    category,
    amountMinor,
    method,
    date,
    note: raw,
    summary: `Expense · ${category}: ${amountMajor.toFixed(2)} via ${PAYMENT_METHOD_LABELS[method]}`,
  };
}

export function exportCsvFile(filename: string, rows: Array<Array<string | number>>): void {
  const csv = rows
    .map((row) =>
      row
        .map((cell) => {
          const str = String(cell ?? '');
          return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
        })
        .join(','),
    )
    .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportJsonFile(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
