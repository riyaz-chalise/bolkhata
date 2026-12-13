import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';

export class GeminiNotConfiguredError extends Error {
  constructor() {
    super('Gemini AI is not configured on this server yet. Please set GEMINI_API_KEY in Settings > Secrets.');
    this.name = 'GeminiNotConfiguredError';
  }
}

let cachedAi: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new GeminiNotConfiguredError();
  }
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAi;
}

export const VoiceIntentEnum = z.enum([
  'record_sale',
  'record_credit',
  'record_payment',
  'record_expense',
  'record_purchase',
  'update_inventory',
  'create_order',
  'create_invoice',
  'add_customer',
  'add_supplier',
  'add_product',
  'navigate_to',
  'find_customer_balance',
  'find_sales_summary',
  'find_expense_summary',
  'generate_report',
  'clarification_needed',
]);

export const AiProposalPayloadSchema = z.object({
  detectedLanguage: z.enum(['nepali', 'english', 'romanized_nepali', 'mixed']),
  transcript: z.string().min(1),
  intent: VoiceIntentEnum,
  confidence: z.number().min(0).max(100),
  customerName: z.string().nullable().optional(),
  customerPhone: z.string().nullable().optional(),
  customerAddress: z.string().nullable().optional(),
  supplierName: z.string().nullable().optional(),
  totalAmountMajor: z.number().nonnegative().nullable().optional(),
  paidAmountMajor: z.number().nonnegative().nullable().optional(),
  applyTax: z.boolean().optional().default(false),
  targetSection: z
    .enum([
      'dashboard',
      'ai_assistant',
      'khata',
      'customers',
      'suppliers',
      'sales',
      'expenses',
      'inventory',
      'orders',
      'billing',
      'reports',
      'employees',
      'settings',
    ])
    .nullable()
    .optional(),
  paymentMethod: z
    .enum(['cash', 'bank', 'esewa', 'khalti', 'fonepay', 'credit', 'card'])
    .default('cash'),
  items: z
    .array(
      z.object({
        name: z.string(),
        quantity: z.number().positive().default(1),
        unit: z.string().optional().default('pcs'),
        unitPriceMajor: z.number().nonnegative().optional(),
        totalMajor: z.number().nonnegative().optional(),
      }),
    )
    .default([]),
  expenseCategory: z.string().nullable().optional(),
  notes: z.string().default(''),
  summaryText: z.string(),
  clarificationQuestion: z.string().nullable().optional(),
  ambiguityReasons: z.array(z.string()).default([]),
});

export type AiProposalPayload = z.infer<typeof AiProposalPayloadSchema>;

export interface VoiceBusinessContext {
  businessName: string;
  currency: string;
  customers: Array<{ id: string; name: string; currentBalanceMinor: number }>;
  suppliers: Array<{ id: string; name: string; currentPayableMinor: number }>;
  products: Array<{ id: string; name: string; sellingPriceMinor: number; unit: string }>;
}

export interface VoiceProcessingResult {
  payload: AiProposalPayload;
  matchedCustomers: Array<{ id: string; name: string; currentBalanceMinor: number }>;
  matchedSuppliers: Array<{ id: string; name: string; currentPayableMinor: number }>;
  matchedProducts: Array<{ id: string; name: string; sellingPriceMinor: number }>;
}

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    detectedLanguage: {
      type: Type.STRING,
      description: 'nepali | english | romanized_nepali | mixed',
    },
    transcript: {
      type: Type.STRING,
      description: 'Normalized clean transcript of what the user said or uploaded',
    },
    intent: {
      type: Type.STRING,
      description:
        'record_sale | record_credit | record_payment | record_expense | record_purchase | update_inventory | create_order | create_invoice | add_customer | add_supplier | add_product | navigate_to | find_customer_balance | find_sales_summary | find_expense_summary | generate_report | clarification_needed',
    },
    confidence: {
      type: Type.INTEGER,
      description: 'Confidence score 0-100',
    },
    customerName: { type: Type.STRING, nullable: true },
    customerPhone: { type: Type.STRING, nullable: true },
    customerAddress: { type: Type.STRING, nullable: true },
    supplierName: { type: Type.STRING, nullable: true },
    totalAmountMajor: {
      type: Type.NUMBER,
      nullable: true,
      description: 'Total amount in major currency units (e.g. 500)',
    },
    paidAmountMajor: {
      type: Type.NUMBER,
      nullable: true,
      description: 'Amount paid immediately in major units (e.g. 200)',
    },
    applyTax: { type: Type.BOOLEAN, nullable: true },
    targetSection: {
      type: Type.STRING,
      nullable: true,
      description:
        'dashboard | ai_assistant | khata | customers | suppliers | sales | expenses | inventory | orders | billing | reports | employees | settings',
    },
    paymentMethod: {
      type: Type.STRING,
      description: 'cash | bank | esewa | khalti | fonepay | credit | card',
    },
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          quantity: { type: Type.NUMBER },
          unit: { type: Type.STRING },
          unitPriceMajor: { type: Type.NUMBER },
          totalMajor: { type: Type.NUMBER },
        },
      },
    },
    expenseCategory: { type: Type.STRING, nullable: true },
    notes: { type: Type.STRING },
    summaryText: {
      type: Type.STRING,
      description: 'Clear 1-sentence human confirmation summary for the business owner',
    },
    clarificationQuestion: {
      type: Type.STRING,
      nullable: true,
    },
    ambiguityReasons: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: ['detectedLanguage', 'transcript', 'intent', 'confidence', 'summaryText'],
};

const SYSTEM_INSTRUCTION = `You are BolaKhata's global full-app multilingual business assistant.
Your job is to convert spoken or typed commands in Nepali (Devanagari), English, Romanized Nepali, or mixed Nepali-English into strict structured JSON actions across the entire BolaKhata workspace.

Supported Intents & Rules:
1. NEVER fabricate names, phone numbers, amounts, dates, or products.
2. Transaction intents:
   - "Ram le 500 ko saman lagyo, 200 tiryo" => intent='record_credit', customerName='Ram', totalAmountMajor=500, paidAmountMajor=200.
   - "Ram bata 300 aayo" => intent='record_payment', customerName='Ram', totalAmountMajor=300, paidAmountMajor=300.
   - "Bijuli bill 1500 tiryo" => intent='record_expense', totalAmountMajor=1500, paidAmountMajor=1500, expenseCategory='Rent & Utilities'.
   - "Sita Traders bata 4000 ko tel kinyo, 2000 diyo" => intent='record_purchase', supplierName='Sita Traders', totalAmountMajor=4000, paidAmountMajor=2000.
3. Full-App Operational intents:
   - Creating a Bill / Invoice: "Create a bill for Ram 2 Rice at 250 with VAT" / "Sita ko lagi 1200 ko bill banau" => intent='create_invoice', customerName, items (each with name, quantity, unitPriceMajor, totalMajor), applyTax (true if VAT/tax mentioned), totalAmountMajor, paidAmountMajor.
   - Adding a Customer: "Add customer Hari phone 9841000000 opening balance 500" / "Naya customer Gita 9801234567 add gara" => intent='add_customer', customerName, customerPhone, customerAddress, totalAmountMajor (opening balance if stated, else 0).
   - Adding a Supplier: "Add supplier Everest Wholesale 9851000000" => intent='add_supplier', supplierName, customerPhone.
   - Adding a Product: "Add product Basmati Rice 5kg price 1100 stock 20" => intent='add_product', items=[{name, quantity: 20, unitPriceMajor: 1100, unit: 'kg'}].
   - Creating an Order: "Create order for Mina 3 Oil at 300" => intent='create_order', customerName='Mina', items=[...], totalAmountMajor=900.
   - Navigation: "Open billing" / "Khata khola" / "Go to reports" => intent='navigate_to', targetSection.
4. Query intents:
   - "Ram ko kati baki cha?" => intent='find_customer_balance', customerName='Ram'.
   - "Aaja ko bikri kati bhayo?" => intent='find_sales_summary'.
   - "Total kharcha kati?" => intent='find_expense_summary'.
5. If a bill, sale, expense, or payment lacks a numeric amount, set intent='clarification_needed' and provide a helpful clarificationQuestion.
6. Always output valid JSON matching the schema.`;

export function matchEntitiesAgainstBusiness(
  payload: AiProposalPayload,
  context: VoiceBusinessContext,
): VoiceProcessingResult {
  const matchedCustomers = payload.customerName
    ? context.customers.filter((c) =>
        c.name.toLowerCase().includes(payload.customerName!.toLowerCase().trim()),
      )
    : [];

  const matchedSuppliers = payload.supplierName
    ? context.suppliers.filter((s) =>
        s.name.toLowerCase().includes(payload.supplierName!.toLowerCase().trim()),
      )
    : [];

  const matchedProducts = payload.items
    .flatMap((it) =>
      context.products.filter((p) => p.name.toLowerCase().includes(it.name.toLowerCase().trim())),
    )
    .slice(0, 10);

  const isAddingNewParty = payload.intent === 'add_customer' || payload.intent === 'add_supplier';

  if (!isAddingNewParty && matchedCustomers.length > 1 && !payload.clarificationQuestion) {
    payload.ambiguityReasons.push('multiple_customer_matches');
    payload.clarificationQuestion = `Multiple customers match "${payload.customerName}": ${matchedCustomers
      .map((c) => c.name)
      .join(', ')}. Please pick the exact customer below before posting.`;
  }

  if (
    typeof payload.totalAmountMajor === 'number' &&
    typeof payload.paidAmountMajor === 'number' &&
    payload.paidAmountMajor > payload.totalAmountMajor
  ) {
    payload.ambiguityReasons.push('paid_exceeds_total');
    payload.clarificationQuestion = `Paid amount (${payload.paidAmountMajor}) exceeds total (${payload.totalAmountMajor}). Please verify the numbers before confirming.`;
  }

  return {
    payload,
    matchedCustomers,
    matchedSuppliers,
    matchedProducts,
  };
}

export async function processVoiceTextWithGemini(
  inputText: string,
  context: VoiceBusinessContext,
): Promise<VoiceProcessingResult> {
  const contextPrompt = `Business: ${context.businessName} (Currency: ${context.currency})
Known Customers: ${context.customers.slice(0, 30).map((c) => c.name).join(', ') || 'None yet'}
Known Suppliers: ${context.suppliers.slice(0, 20).map((s) => s.name).join(', ') || 'None yet'}
Known Products: ${context.products.slice(0, 30).map((p) => `${p.name} (${p.sellingPriceMinor / 100} ${context.currency})`).join(', ') || 'None yet'}

User Command: "${inputText}"`;

  const response = await getGeminiClient().models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: contextPrompt,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
    },
  });

  const rawJson = (response.text ?? '{}').trim();
  const parsed = AiProposalPayloadSchema.parse(JSON.parse(rawJson));
  return matchEntitiesAgainstBusiness(parsed, context);
}

export async function processAudioWithGemini(
  audioBase64: string,
  mimeType: string,
  context: VoiceBusinessContext,
): Promise<VoiceProcessingResult> {
  const contextText = `Listen to this business owner voice command (Nepali, English, Romanized Nepali, or mixed). Transcribe accurately and extract the business action or query.
Business: ${context.businessName} (Currency: ${context.currency})
Known Customers: ${context.customers.slice(0, 30).map((c) => c.name).join(', ') || 'None yet'}
Known Suppliers: ${context.suppliers.slice(0, 20).map((s) => s.name).join(', ') || 'None yet'}`;

  const response = await getGeminiClient().models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: mimeType || 'audio/webm',
            data: audioBase64,
          },
        },
        { text: contextText },
      ],
    },
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
    },
  });

  const rawJson = (response.text ?? '{}').trim();
  const parsed = AiProposalPayloadSchema.parse(JSON.parse(rawJson));
  return matchEntitiesAgainstBusiness(parsed, context);
}

export async function processReceiptImageWithGemini(
  imageBase64: string,
  mimeType: string,
  context: VoiceBusinessContext,
): Promise<VoiceProcessingResult> {
  const prompt = `Scan this receipt or bill image for ${context.businessName} (Currency: ${context.currency}).
Extract merchant/supplier or customer name, line items, total amount, and whether it looks like an expense/purchase bill or a sales invoice. Never fabricate unreadable numbers—ask for clarification if blurry.`;

  const response = await getGeminiClient().models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: mimeType || 'image/jpeg',
            data: imageBase64,
          },
        },
        { text: prompt },
      ],
    },
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
    },
  });

  const rawJson = (response.text ?? '{}').trim();
  const parsed = AiProposalPayloadSchema.parse(JSON.parse(rawJson));
  return matchEntitiesAgainstBusiness(parsed, context);
}

// ============================================================================
// INDIVIDUAL FINANCE & FRIENDS UDHARO AI (Stateless — works without SQL DB)
// ============================================================================

export const IndividualActionItemSchema = z.object({
  kind: z.enum(['udharo', 'tx', 'split']),
  targetMode: z.enum(['personal', 'business_note']).optional().default('personal'),
  friendName: z.string().nullable().optional(),
  udharoType: z.enum(['lent', 'borrowed', 'returned_in', 'returned_out']).nullable().optional(),
  txType: z.enum(['income', 'expense']).nullable().optional(),
  category: z.string().nullable().optional(),
  amountMajor: z.number().positive(),
  method: z.enum(['cash', 'bank', 'esewa', 'khalti', 'fonepay', 'card']).default('cash'),
  splitTitle: z.string().nullable().optional(),
  participantNames: z.array(z.string()).nullable().optional(),
  summary: z.string().nullable().optional(),
});

export const IndividualAiResponseSchema = z.object({
  kind: z.enum(['udharo', 'tx', 'split', 'multi', 'advice']),
  replyText: z.string(),
  detectedLanguage: z.enum(['nepali', 'english', 'romanized_nepali', 'mixed']).default('english'),
  friendName: z.string().nullable().optional(),
  udharoType: z.enum(['lent', 'borrowed', 'returned_in', 'returned_out']).nullable().optional(),
  txType: z.enum(['income', 'expense']).nullable().optional(),
  category: z.string().nullable().optional(),
  amountMajor: z.number().nonnegative().nullable().optional(),
  method: z.enum(['cash', 'bank', 'esewa', 'khalti', 'fonepay', 'card']).default('cash'),
  summary: z.string().nullable().optional(),
  actions: z.array(IndividualActionItemSchema).nullable().optional(),
});

export type IndividualAiResponse = z.infer<typeof IndividualAiResponseSchema>;

const INDIVIDUAL_ACTION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    kind: { type: Type.STRING, description: 'udharo | tx | split' },
    targetMode: { type: Type.STRING, description: 'personal | business_note' },
    friendName: { type: Type.STRING, nullable: true },
    udharoType: { type: Type.STRING, nullable: true, description: 'lent | borrowed | returned_in | returned_out' },
    txType: { type: Type.STRING, nullable: true, description: 'income | expense' },
    category: { type: Type.STRING, nullable: true },
    amountMajor: { type: Type.NUMBER },
    method: { type: Type.STRING, description: 'cash | bank | esewa | khalti | fonepay | card' },
    splitTitle: { type: Type.STRING, nullable: true },
    participantNames: { type: Type.ARRAY, items: { type: Type.STRING }, nullable: true },
    summary: { type: Type.STRING, nullable: true },
  },
  required: ['kind', 'amountMajor'],
};

const INDIVIDUAL_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    kind: { type: Type.STRING, description: 'udharo | tx | split | multi | advice' },
    replyText: {
      type: Type.STRING,
      description: 'Crisp, lively assistant reply matching the active persona and user language.',
    },
    detectedLanguage: { type: Type.STRING, description: 'nepali | english | romanized_nepali | mixed' },
    friendName: { type: Type.STRING, nullable: true },
    udharoType: { type: Type.STRING, nullable: true, description: 'lent | borrowed | returned_in | returned_out' },
    txType: { type: Type.STRING, nullable: true, description: 'income | expense' },
    category: { type: Type.STRING, nullable: true },
    amountMajor: { type: Type.NUMBER, nullable: true },
    method: { type: Type.STRING, description: 'cash | bank | esewa | khalti | fonepay | card' },
    summary: { type: Type.STRING, nullable: true },
    actions: { type: Type.ARRAY, items: INDIVIDUAL_ACTION_SCHEMA, nullable: true },
  },
  required: ['kind', 'replyText', 'detectedLanguage'],
};

export interface IndividualAiContext {
  currency: string;
  persona?: 'chill_dai' | 'smart_munim';
  streakCount?: number;
  dailySafeMinor?: number;
  friends: Array<{ name: string; netMinor: number }>;
  monthlyIncomeMinor: number;
  monthlyExpenseMinor: number;
  totalLeniMinor: number;
  totalDeniMinor: number;
}

export async function interpretIndividualWithGemini(
  input: { mode: 'text' | 'audio' | 'image'; text?: string; base64Data?: string; mimeType?: string },
  context: IndividualAiContext,
): Promise<IndividualAiResponse> {
  const personaStyle =
    context.persona === 'smart_munim'
      ? `Persona: "Smart Munim" — calm, sharp, respectful Nepali/English money advisor. Give concise numeric summaries and practical discipline.`
      : `Persona: "Chill Dai / Didi" — friendly, witty Gen Z/student Nepali-English buddy ("bro", "bestie", light Romanized Nepali banter when natural). Celebrate logging streaks and playfully tease momo/chiya overspending without being mean.`;

  const systemInstruction = `You are Bola AI inside BolaKhata (Nepal's voice-first AI finance & social money companion).
${personaStyle}
Reply naturally in the user's language (English, Nepali Devanagari, or Romanized Nepali).
HUMAN-IN-THE-LOOP: Never claim you already saved anything; say you drafted a confirmation card for them to approve.

Classify the input:
1. "udharo": lending/borrowing/repayment with one friend ("Sita lai 1500 diye", "Ram bata 500 aayo").
2. "tx": single personal income or expense ("Lunch 350 eSewa", "Freelance payout 8000 bank", "Pathao ride 150").
3. "split": group bill split ("Futsal ko 1500 maile tire, Roshan, Sita ra ma thiyau"). Include participantNames (other friends, excluding "me") and splitTitle.
4. "multi": One-Breath Multi-Router! When the user mentions 2+ distinct transactions/udharo/splits in one sentence (e.g. "Mero chiya 100, pasal ko dudh 1200, ani Roshan le 500 udharo lagyo"), set kind="multi" and return all items in "actions". Mark shop/inventory items as targetMode="business_note" and personal items as targetMode="personal".
5. "advice": summary, roast wording, savings tip, or balance question using ONLY provided context.

For images (eSewa/Khalti/Fonepay payment screenshot or restaurant receipt), extract the exact paid amount, recipient/category, and payment wallet.
Always ensure amountMajor is positive for udharo/tx/split/action items. Never invent friend names or amounts.`;

  const summaryContext = `Currency: ${context.currency}
Logging Streak: ${context.streakCount ?? 0} days
Daily Safe-to-Spend: ${((context.dailySafeMinor ?? 0) / 100).toFixed(0)} ${context.currency}
This Month Income: ${(context.monthlyIncomeMinor / 100).toFixed(2)} ${context.currency}
This Month Expense: ${(context.monthlyExpenseMinor / 100).toFixed(2)} ${context.currency}
Total Friends Owe Me (Leni): ${(context.totalLeniMinor / 100).toFixed(2)} ${context.currency}
Total I Owe Friends (Deni): ${(context.totalDeniMinor / 100).toFixed(2)} ${context.currency}
Friends Balances: ${
    context.friends
      .slice(0, 30)
      .map((f) => `${f.name} (${f.netMinor >= 0 ? 'owes me' : 'I owe'} ${(Math.abs(f.netMinor) / 100).toFixed(2)})`)
      .join(', ') || 'None yet'
  }`;

  const contents =
    (input.mode === 'audio' || input.mode === 'image') && input.base64Data
      ? {
          parts: [
            {
              inlineData: {
                mimeType: input.mimeType || (input.mode === 'image' ? 'image/jpeg' : 'audio/webm'),
                data: input.base64Data,
              },
            },
            {
              text:
                input.mode === 'image'
                  ? `Read this payment screenshot or receipt (eSewa, Khalti, Fonepay, bank, or bill) and propose the exact transaction or split.\n${summaryContext}`
                  : `Listen to this personal finance / split / udharo message.\n${summaryContext}`,
            },
          ],
        }
      : `${summaryContext}\n\nUser message: "${input.text || ''}"`;

  const response = await getGeminiClient().models.generateContent({
    model: 'gemini-4-hydrogen',
    contents,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: INDIVIDUAL_RESPONSE_SCHEMA,
    },
  });

  const rawJson = (response.text ?? '{}').trim();
  return IndividualAiResponseSchema.parse(JSON.parse(rawJson));
}
