import type {
  AppMode,
  FriendContact,
  IndividualWorkspaceData,
  ParsedPersonalCommand,
  PaymentMethod,
  RoastTemplate,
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
  'Pathao / inDrive Ride',
  'Content Payout',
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
const REFERRAL_KEY = 'bolkhata_pending_ref_v1';

export function getPendingReferralCode(): string | null {
  try {
    const val = localStorage.getItem(REFERRAL_KEY);
    return val && /^[A-Z0-9_-]{3,24}$/i.test(val) ? val.toUpperCase() : null;
  } catch {
    return null;
  }
}

export function setPendingReferralCode(code: string | null): void {
  try {
    if (code && /^[A-Z0-9_-]{3,24}$/i.test(code.trim())) {
      localStorage.setItem(REFERRAL_KEY, code.trim().toUpperCase());
    } else {
      localStorage.removeItem(REFERRAL_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function generateReferralCode(seed: string): string {
  const clean = seed
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 6) || 'SQUAD';
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 9999;
  }
  return `${clean}${String(hash).padStart(4, '0')}`;
}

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
    version: 2,
    settings: {
      displayName,
      currency: 'NPR',
      language,
      theme: 'dark',
      persona: 'chill_dai',
      qrImageDataUrl: '',
      paymentHandle: '',
      monthlySafeBudgetMinor: 1500000, // NPR 15,000 default editable
      streakCount: 0,
      lastLogDate: '',
      xpPoints: 0,
      referralCode: generateReferralCode(displayName),
      referredBy: getPendingReferralCode() ?? '',
      bonusAiCredits: 0,
      voiceLogsCount: 0,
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
    if (!raw) {
      const fresh = createEmptyIndividualData(displayName);
      fresh.settings.referralCode = generateReferralCode(`${displayName}_${uid.slice(0, 6)}`);
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<IndividualWorkspaceData>;
    const empty = createEmptyIndividualData(displayName);
    return {
      version: 2,
      settings: {
        displayName: parsed.settings?.displayName || displayName,
        currency: parsed.settings?.currency || 'NPR',
        language: parsed.settings?.language === 'ne' ? 'ne' : 'en',
        theme: parsed.settings?.theme === 'light' ? 'light' : 'dark',
        persona: parsed.settings?.persona === 'smart_munim' ? 'smart_munim' : 'chill_dai',
        qrImageDataUrl: typeof parsed.settings?.qrImageDataUrl === 'string' ? parsed.settings.qrImageDataUrl : '',
        paymentHandle: typeof parsed.settings?.paymentHandle === 'string' ? parsed.settings.paymentHandle : '',
        monthlySafeBudgetMinor:
          typeof parsed.settings?.monthlySafeBudgetMinor === 'number' && parsed.settings.monthlySafeBudgetMinor > 0
            ? parsed.settings.monthlySafeBudgetMinor
            : 1500000,
        streakCount: typeof parsed.settings?.streakCount === 'number' ? parsed.settings.streakCount : 0,
        lastLogDate: typeof parsed.settings?.lastLogDate === 'string' ? parsed.settings.lastLogDate : '',
        xpPoints: typeof parsed.settings?.xpPoints === 'number' ? parsed.settings.xpPoints : 0,
        referralCode:
          parsed.settings?.referralCode || generateReferralCode(`${displayName}_${uid.slice(0, 6)}`),
        referredBy: parsed.settings?.referredBy || getPendingReferralCode() || '',
        bonusAiCredits: typeof parsed.settings?.bonusAiCredits === 'number' ? parsed.settings.bonusAiCredits : 0,
        voiceLogsCount: typeof parsed.settings?.voiceLogsCount === 'number' ? parsed.settings.voiceLogsCount : 0,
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
          const raw = String(cell ?? '');
          const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
          return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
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

// ============================================================================
// NEO-NEPAL SOCIAL, ROAST CARDS & GAMIFICATION HELPERS
// ============================================================================

export const FRIEND_EMOJI_OPTIONS = ['😎', '🤓', '🧑‍🍳', '🛵', '⚽', '🎧', '☕', '🍜', '🎮', '📚', '🏠', '🫶'];

export const GOAL_PRESETS = [
  { name: 'Mustang Trip', emoji: '🏔️', targetMajor: 25000 },
  { name: 'New Phone', emoji: '📱', targetMajor: 45000 },
  { name: 'Gaming Gear', emoji: '🎮', targetMajor: 18000 },
  { name: 'Concert Ticket', emoji: '🎤', targetMajor: 4000 },
];

export const ROOMMATE_SPLIT_PRESETS = [
  { title: 'Wi-Fi Bill', emoji: '📶', suggestedMajor: 1500 },
  { title: 'Water Jar (Jars)', emoji: '💧', suggestedMajor: 300 },
  { title: 'Electricity (Bijuli)', emoji: '⚡', suggestedMajor: 1200 },
  { title: 'Groceries / Tarkari', emoji: '🛒', suggestedMajor: 2000 },
  { title: 'Chiya & Momo', emoji: '🥟', suggestedMajor: 600 },
  { title: 'Futsal Court', emoji: '⚽', suggestedMajor: 1500 },
];

export const DEFAULT_ROAST_TEMPLATES: RoastTemplate[] = [
  {
    id: 'polite_shopkeeper',
    tone: 'polite_shopkeeper',
    title: 'Polite Reminder',
    nepaliCopy: 'Namaste {NAME} ji, {AMOUNT} ko hisab baki cha hai. Samaya milera eSewa/Khalti gardinu hola, dhanyabad!',
    englishCopy: 'Hey {NAME}, just a friendly reminder for {AMOUNT}. Whenever you are free, feel free to settle via QR. Thanks!',
    bgStart: '#0F172A',
    bgEnd: '#1E293B',
    accent: '#10B981',
    badgeText: 'Polite Reminder',
  },
  {
    id: 'funny_bro',
    tone: 'funny_bro',
    title: 'Funny Bro',
    nepaliCopy: 'Bhai {NAME}, tyo asti ko {AMOUNT} birsiyau ki kya ho? Momo khada ta sabai bhanda chado thiyau ta!',
    englishCopy: 'Bro {NAME}, forgot about that {AMOUNT}? Funny how you moved fast when the momo plate arrived!',
    bgStart: '#181028',
    bgEnd: '#2A1845',
    accent: '#F59E0B',
    badgeText: 'Bro Tax Due',
  },
  {
    id: 'savage_genz',
    tone: 'savage_genz',
    title: 'Savage Gen Z Roast',
    nepaliCopy: 'RIP mero patience! {NAME}, {AMOUNT} ajhai pending cha. Reel pathauna bhanda agadi eSewa pathau hai bestie.',
    englishCopy: 'POV: {NAME} still owes {AMOUNT} while posting café stories. Send the QR before sending another reel!',
    bgStart: '#1A0A16',
    bgEnd: '#3B0F26',
    accent: '#F43F5E',
    badgeText: 'Udharo Alert',
  },
  {
    id: 'gen_alpha_gaming',
    tone: 'gen_alpha_gaming',
    title: 'Gaming & Brainrot',
    nepaliCopy: '-999 Aura {NAME}! {AMOUNT} ko udharo clear gara ani +500 Squad XP kamaau. No cap, scan QR now.',
    englishCopy: '-999 Aura detected for {NAME}. Clear your {AMOUNT} quest right now to restore squad respect. Scan QR below.',
    bgStart: '#0B0914',
    bgEnd: '#161B3A',
    accent: '#6366F1',
    badgeText: 'Side Quest: Pay Up',
  },
];

export interface XpLevelInfo {
  level: number;
  title: string;
  currentXp: number;
  nextLevelXp: number;
  progressPct: number;
}

const XP_LEVELS = [
  { min: 0, title: 'Chiya Rookie' },
  { min: 100, title: 'Momo Saver' },
  { min: 250, title: 'Khata Ninja' },
  { min: 500, title: 'Hostel Legend' },
  { min: 900, title: 'Campus Boss' },
  { min: 1500, title: 'Bachat Champion' },
  { min: 2500, title: 'Crorepati Boss' },
];

export function computeXpLevel(xp: number): XpLevelInfo {
  const safeXp = Math.max(0, Math.floor(xp || 0));
  let idx = 0;
  for (let i = 0; i < XP_LEVELS.length; i++) {
    if (safeXp >= XP_LEVELS[i].min) idx = i;
  }
  const current = XP_LEVELS[idx];
  const next = XP_LEVELS[idx + 1];
  if (!next) {
    return {
      level: idx + 1,
      title: current.title,
      currentXp: safeXp,
      nextLevelXp: current.min,
      progressPct: 100,
    };
  }
  const span = Math.max(1, next.min - current.min);
  const progressPct = Math.min(100, Math.max(0, Math.round(((safeXp - current.min) / span) * 100)));
  return {
    level: idx + 1,
    title: current.title,
    currentXp: safeXp,
    nextLevelXp: next.min,
    progressPct,
  };
}

export function bumpStreakAndXp(
  data: IndividualWorkspaceData,
  xpGain = 15,
  isVoiceLog = false,
): IndividualWorkspaceData {
  const today = getTodayIso();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = yesterdayDate.toISOString().slice(0, 10);

  const prevLast = data.settings.lastLogDate || '';
  const prevStreak = data.settings.streakCount || 0;
  let nextStreak = prevStreak;

  if (prevLast === today) {
    nextStreak = Math.max(1, prevStreak);
  } else if (prevLast === yesterday) {
    nextStreak = prevStreak + 1;
  } else {
    nextStreak = 1;
  }

  return {
    ...data,
    settings: {
      ...data.settings,
      streakCount: nextStreak,
      lastLogDate: today,
      xpPoints: (data.settings.xpPoints || 0) + xpGain,
      voiceLogsCount: (data.settings.voiceLogsCount || 0) + (isVoiceLog ? 1 : 0),
    },
  };
}

export interface SafeBatteryMetrics {
  monthlyLimitMinor: number;
  monthSpentMinor: number;
  todaySpentMinor: number;
  remainingMonthMinor: number;
  daysLeftInMonth: number;
  dailySafeMinor: number;
  batteryPct: number;
  statusLabel: string;
  coachLine: string;
  tone: 'healthy' | 'caution' | 'critical';
}

export function computeSafeToSpendBattery(data: IndividualWorkspaceData): SafeBatteryMetrics {
  const now = new Date();
  const monthKey = now.toISOString().slice(0, 7);
  const today = now.toISOString().slice(0, 10);
  const totalDaysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeftInMonth = Math.max(1, totalDaysInMonth - now.getDate() + 1);

  const monthIncomeMinor = data.transactions
    .filter((t) => t.type === 'income' && t.date.startsWith(monthKey))
    .reduce((s, t) => s + t.amountMinor, 0);
  const monthSpentMinor = data.transactions
    .filter((t) => t.type === 'expense' && t.date.startsWith(monthKey))
    .reduce((s, t) => s + t.amountMinor, 0);
  const todaySpentMinor = data.transactions
    .filter((t) => t.type === 'expense' && t.date === today)
    .reduce((s, t) => s + t.amountMinor, 0);

  const budgetSumMinor = data.budgets.reduce((s, b) => s + b.monthlyLimitMinor, 0);
  const monthlyLimitMinor =
    budgetSumMinor > 0
      ? budgetSumMinor
      : monthIncomeMinor > 0
        ? monthIncomeMinor
        : data.settings.monthlySafeBudgetMinor || 1500000;

  const remainingMonthMinor = monthlyLimitMinor - monthSpentMinor;
  const dailySafeMinor = Math.max(0, Math.floor(remainingMonthMinor / daysLeftInMonth));
  const rawPct = monthlyLimitMinor > 0 ? Math.round((remainingMonthMinor / monthlyLimitMinor) * 100) : 0;
  const batteryPct = Math.max(0, Math.min(100, rawPct));
  const safeMajor = Math.round(dailySafeMinor / 100);
  const currency = data.settings.currency || 'NPR';

  if (batteryPct <= 15 || remainingMonthMinor <= 0) {
    return {
      monthlyLimitMinor,
      monthSpentMinor,
      todaySpentMinor,
      remainingMonthMinor,
      daysLeftInMonth,
      dailySafeMinor,
      batteryPct,
      statusLabel: 'Low Battery',
      coachLine: `Red zone! Yo mahina tight cha — aaj extra kharcha rokera rakhau.`,
      tone: 'critical',
    };
  }
  if (batteryPct <= 45) {
    return {
      monthlyLimitMinor,
      monthSpentMinor,
      todaySpentMinor,
      remainingMonthMinor,
      daysLeftInMonth,
      dailySafeMinor,
      batteryPct,
      statusLabel: 'Careful Mode',
      coachLine: `Aaja ${currency} ${safeMajor.toLocaleString()} matra kharcha gara, natra mahina ko end ma dry huncha!`,
      tone: 'caution',
    };
  }
  return {
    monthlyLimitMinor,
    monthSpentMinor,
    todaySpentMinor,
    remainingMonthMinor,
    daysLeftInMonth,
    dailySafeMinor,
    batteryPct,
    statusLabel: 'Chill Zone',
    coachLine: `Safe to spend ${currency} ${safeMajor.toLocaleString()} today across ${daysLeftInMonth} days left.`,
    tone: 'healthy',
  };
}

/**
 * Offline One-Breath Multi-Router: splits compound sentences like
 * "Mero chiya 100, lunch 350, ani Roshan le 500 udharo lagyo"
 * and detects quick voice group splits like
 * "Aaja futsal ko 1500 maile tire, Roshan, Sita ra ma thiyau"
 */
export function parseMultiBreathPersonalCommand(
  rawInput: string,
  friends: FriendContact[],
): ParsedPersonalCommand[] {
  const raw = rawInput.trim();
  if (!raw) return [];
  const lower = raw.toLowerCase();

  // Detect group bill split intent
  const splitTrigger = /(split|bhag|jana|thiyau|khako|bata|divide|futsal|trip|dinner|momo|chiya)/i.test(lower);
  const amountMatch = raw.match(/(\d+(?:,\d{3})*(?:\.\d{1,2})?)/);
  const mentionsMultiple =
    /(,| ra | and |\/)/i.test(raw) && /(maile|ma|i paid|tire|khako|thiyau|split|bhag)/i.test(lower);

  if (splitTrigger && amountMatch && mentionsMultiple) {
    const totalMajor = parseFloat(amountMatch[1].replace(/,/g, ''));
    if (totalMajor > 0) {
      const matchedFriends = friends.filter((f) => lower.includes(f.name.toLowerCase())).map((f) => f.name);
      // Also pick capitalized names like Roshan, Sita, Aarav not already matched
      const stopwords = new Set(['Aaja', 'Mero', 'Maile', 'Rs', 'NPR', 'Chiya', 'Momo', 'Futsal', 'Split', 'And', 'The', 'For', 'Paid', 'Via', 'Cash', 'Bank', 'Esewa', 'Khalti', 'Fonepay', 'Card', 'Hami', 'Trip', 'Dinner', 'Lunch', 'Wifi', 'Rent', 'Water', 'Room']);
      const capMatches = raw.match(/\b[A-Z][a-z]{2,}\b/g) || [];
      for (const word of capMatches) {
        if (!stopwords.has(word) && !matchedFriends.some((n) => n.toLowerCase() === word.toLowerCase())) {
          matchedFriends.push(word);
        }
      }
      if (matchedFriends.length >= 1) {
        let title = 'Group Split';
        if (/futsal/i.test(lower)) title = 'Futsal';
        else if (/momo/i.test(lower) && /chiya|tea/i.test(lower)) title = 'Chiya & Momo';
        else if (/momo/i.test(lower)) title = 'Momo';
        else if (/chiya|tea|coffee/i.test(lower)) title = 'Chiya';
        else if (/dinner/i.test(lower)) title = 'Dinner';
        else if (/lunch/i.test(lower)) title = 'Lunch';
        else if (/wifi|internet/i.test(lower)) title = 'Wi-Fi Bill';
        else if (/trip/i.test(lower)) title = 'Trip';
        else if (/rent|room/i.test(lower)) title = 'Room Rent';

        let method: PaymentMethod = 'cash';
        if (lower.includes('esewa')) method = 'esewa';
        else if (lower.includes('khalti')) method = 'khalti';
        else if (lower.includes('fonepay')) method = 'fonepay';
        else if (lower.includes('bank')) method = 'bank';

        const includesMe = /(maile|ma |me |i paid|thiyau)/i.test(lower) || true;
        const headcount = matchedFriends.length + (includesMe ? 1 : 0);
        return [
          {
            kind: 'split',
            rawText: raw,
            splitTitle: title,
            amountMinor: toMinor(totalMajor),
            participantNames: matchedFriends,
            includesMe,
            method,
            date: getTodayIso(),
            note: raw,
            summary: `Split "${title}" · ${totalMajor.toFixed(0)} across ${headcount} people (You + ${matchedFriends.join(', ')})`,
          },
        ];
      }
    }
  }

  // Otherwise split compound sentence into clauses on ", ", " ani ", " and ", " ra " when multiple numbers exist
  const numberCount = (raw.match(/\d+(?:,\d{3})*(?:\.\d{1,2})?/g) || []).length;
  if (numberCount >= 2) {
    const parts = raw
      .split(/\s*(?:,|;|\bani\b|\band\b|\bplus\b)\s*/i)
      .map((p) => p.trim())
      .filter((p) => p.length > 0 && /\d/.test(p));
    const parsedParts: ParsedPersonalCommand[] = [];
    for (const part of parts) {
      const cmd = parsePersonalCommand(part, friends);
      if (cmd) {
        if (/\b(pasal|shop|store|stock|wholesale|inventory|dudh|sugar|rice|supplier)\b/i.test(part)) {
          cmd.targetMode = 'business_note';
          cmd.summary = `[Shop Note] ${cmd.summary}`;
        } else {
          cmd.targetMode = 'personal';
        }
        parsedParts.push(cmd);
      }
    }
    if (parsedParts.length > 0) return parsedParts;
  }

  const single = parsePersonalCommand(raw, friends);
  return single ? [single] : [];
}

