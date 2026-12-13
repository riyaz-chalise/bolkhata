export type AppMode = 'business' | 'individual';

export type IndividualTheme = 'light' | 'dark';

export type BolaPersona = 'chill_dai' | 'smart_munim';

export type RoastTone =
  | 'polite_shopkeeper'
  | 'funny_bro'
  | 'savage_genz'
  | 'gen_alpha_gaming';

export type IndividualNavSection =
  | 'overview'
  | 'ai_assistant'
  | 'udharo'
  | 'splits'
  | 'roast_cards'
  | 'transactions'
  | 'wallets'
  | 'budgets'
  | 'goals'
  | 'bills'
  | 'rewards'
  | 'reports'
  | 'settings';

export type PaymentMethod = 'cash' | 'bank' | 'esewa' | 'khalti' | 'fonepay' | 'card';

export type FriendRelation = 'friend' | 'roommate' | 'family' | 'colleague' | 'other';

export interface FriendContact {
  id: string;
  name: string;
  phone: string;
  relation: FriendRelation;
  emojiAvatar?: string;
  note: string;
  lastReminderAt: string | null;
  createdAt: string;
}

/**
 * Udharo movement types from the signed-in user's perspective:
 * - lent: You gave money to friend (+friend owes you)
 * - borrowed: You borrowed money from friend (-you owe friend)
 * - returned_in: Friend returned money to you (-friend owes you)
 * - returned_out: You repaid money to friend (+you owe friend, reducing debt toward 0)
 */
export type UdharoType = 'lent' | 'borrowed' | 'returned_in' | 'returned_out';

export interface UdharoEntry {
  id: string;
  friendId: string;
  type: UdharoType;
  amountMinor: number;
  method: PaymentMethod;
  date: string; // YYYY-MM-DD
  dueDate: string; // optional YYYY-MM-DD or ''
  note: string;
  splitId: string | null;
  createdAt: string;
}

export interface BillSplitParticipant {
  id: string; // 'me' or friendId
  name: string;
  shareMinor: number;
  paid?: boolean;
}

export interface BillSplitRecord {
  id: string;
  title: string;
  totalMinor: number;
  paidById: string; // 'me' or friendId
  splitType: 'equal' | 'custom';
  participants: BillSplitParticipant[];
  date: string;
  note: string;
  publicSlug?: string | null;
  createdAt: string;
}

export type PersonalTxType = 'income' | 'expense';

export type IncomeStreamTag = 'pocket_money' | 'side_hustle' | 'salary' | 'general';

export interface PersonalTransaction {
  id: string;
  type: PersonalTxType;
  category: string;
  amountMinor: number;
  method: PaymentMethod;
  date: string; // YYYY-MM-DD
  note: string;
  isRecurring: boolean;
  stream?: IncomeStreamTag;
  createdAt: string;
}

export interface WalletAccount {
  id: PaymentMethod;
  name: string;
  openingMinor: number;
}

export interface CategoryBudget {
  id: string;
  category: string;
  monthlyLimitMinor: number;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetMinor: number;
  savedMinor: number;
  targetDate: string; // YYYY-MM-DD or ''
  emoji?: string;
  note: string;
  createdAt: string;
}

export interface RecurringBill {
  id: string;
  title: string;
  category: string;
  amountMinor: number;
  method: PaymentMethod;
  frequency: 'monthly' | 'yearly' | 'one_time';
  dueDate: string; // YYYY-MM-DD
  lastPaidDate: string | null;
  note: string;
}

export interface IndividualSettings {
  displayName: string;
  currency: string;
  language: 'en' | 'ne';
  theme?: IndividualTheme;
  persona?: BolaPersona;
  qrImageDataUrl?: string;
  paymentHandle?: string; // e.g., eSewa ID / Fonepay hint
  monthlySafeBudgetMinor?: number;
  streakCount?: number;
  lastLogDate?: string;
  xpPoints?: number;
  referralCode?: string;
  referredBy?: string;
  bonusAiCredits?: number;
  voiceLogsCount?: number;
}

export interface IndividualWorkspaceData {
  version: number;
  settings: IndividualSettings;
  wallets: WalletAccount[];
  friends: FriendContact[];
  udharoEntries: UdharoEntry[];
  splits: BillSplitRecord[];
  transactions: PersonalTransaction[];
  budgets: CategoryBudget[];
  goals: SavingsGoal[];
  bills: RecurringBill[];
}

export interface RoastTemplate {
  id: string;
  tone: RoastTone;
  title: string;
  nepaliCopy: string;
  englishCopy: string;
  bgStart: string;
  bgEnd: string;
  accent: string;
  badgeText: string;
}

export interface ParsedPersonalCommand {
  kind: 'udharo' | 'tx' | 'split';
  rawText: string;
  summary: string;
  amountMinor: number;
  date: string;
  method: PaymentMethod;
  note: string;
  targetMode?: 'personal' | 'business_note';
  // For udharo:
  friendName?: string;
  udharoType?: UdharoType;
  // For personal income/expense:
  txType?: PersonalTxType;
  category?: string;
  // For voice bill split:
  splitTitle?: string;
  participantNames?: string[];
  includesMe?: boolean;
}
