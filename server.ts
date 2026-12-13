import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, isDatabaseConfigured } from './src/db/index.ts';
import {
  aiProposals,
  auditLogs,
  branches,
  businesses,
  customers,
  employees,
  inventoryBalances,
  invoices,
  memberships,
  notifications,
  orderItems,
  orders,
  products,
  profiles,
  stockMovements,
  subscriptionInquiries,
  subscriptionPlans,
  subscriptions,
  suppliers,
  transactions,
  voiceSessions,
} from './src/db/schema.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  bootstrapBusinessForProfile,
  getBusinessSnapshot,
  getOrCreateProfile,
  postAtomicFinancialTransaction,
  reverseTransaction,
  seedDefaultSubscriptionPlans,
  verifyBusinessMembership,
} from './src/services/business-service.ts';
import { toMinorUnits } from './src/services/financial-engine.ts';
import {
  GeminiNotConfiguredError,
  interpretIndividualWithGemini,
  processAudioWithGemini,
  processReceiptImageWithGemini,
  processVoiceTextWithGemini,
} from './src/services/ai-voice-engine.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.set('trust proxy', 1);
app.use(express.json({ limit: '12mb' }));

// Security headers (preserving iframe embedding compatibility for AI Studio preview)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
  res.setHeader('X-DNS-Prefetch-Control', 'on');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// CORS allowlist for Cloudflare Pages (*.pages.dev), custom domains, and APP_URL
const ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
);
if (process.env.APP_URL) {
  ALLOWED_ORIGINS.add(process.env.APP_URL.trim().replace(/\/+$/, ''));
}

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    const cleanOrigin = origin.replace(/\/+$/, '');
    const isLocalDev =
      process.env.NODE_ENV !== 'production' &&
      /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleanOrigin);
    if (ALLOWED_ORIGINS.has(cleanOrigin) || isLocalDev) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type');
    }
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

// Dynamic origin resolver for canonical SEO / AEO / GEO URLs
function resolvePublicBaseUrl(req: express.Request): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  const host = (req.get('host') || 'localhost:3000').replace(/[^a-zA-Z0-9.:-]/g, '');
  const proto = req.protocol === 'https' ? 'https' : 'http';
  return `${proto}://${host}`;
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Dynamic robots.txt with absolute sitemap URL
app.get('/robots.txt', (req, res) => {
  const baseUrl = resolvePublicBaseUrl(req);
  res.type('text/plain').send(
    [
      'User-agent: *',
      'Allow: /',
      'Disallow: /api/',
      'Disallow: /admin',
      '',
      'User-agent: GPTBot',
      'Allow: /',
      'Disallow: /api/',
      '',
      'User-agent: OAI-SearchBot',
      'Allow: /',
      'Disallow: /api/',
      '',
      'User-agent: Google-Extended',
      'Allow: /',
      'Disallow: /api/',
      '',
      'User-agent: PerplexityBot',
      'Allow: /',
      'Disallow: /api/',
      '',
      'User-agent: ClaudeBot',
      'Allow: /',
      'Disallow: /api/',
      '',
      'User-agent: Applebot-Extended',
      'Allow: /',
      'Disallow: /api/',
      '',
      `Sitemap: ${baseUrl}/sitemap.xml`,
      '',
    ].join('\n'),
  );
});

// Dynamic sitemap.xml with absolute URLs & hreflang alternates
app.get('/sitemap.xml', (req, res) => {
  const baseUrl = resolvePublicBaseUrl(req);
  const safeBase = escapeAttr(baseUrl);
  const entries = [
    { path: '/', changefreq: 'weekly', priority: '1.0', multilingual: true },
    { path: '/features', changefreq: 'monthly', priority: '0.9', multilingual: false },
    { path: '/pricing', changefreq: 'weekly', priority: '0.9', multilingual: false },
    { path: '/compare', changefreq: 'monthly', priority: '0.8', multilingual: false },
    { path: '/guides', changefreq: 'weekly', priority: '0.8', multilingual: false },
    { path: '/about', changefreq: 'monthly', priority: '0.7', multilingual: false },
    { path: '/llms.txt', changefreq: 'monthly', priority: '0.7', multilingual: false },
  ];
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...entries.map((entry) => {
      const loc = `${safeBase}${entry.path}`;
      const alternates = entry.multilingual
        ? [
            `    <xhtml:link rel="alternate" hreflang="en" href="${loc}" />`,
            `    <xhtml:link rel="alternate" hreflang="ne" href="${loc}?lang=ne" />`,
            `    <xhtml:link rel="alternate" hreflang="x-default" href="${loc}" />`,
          ].join('\n')
        : '';
      return [
        '  <url>',
        `    <loc>${loc}</loc>`,
        ...(alternates ? [alternates] : []),
        `    <changefreq>${entry.changefreq}</changefreq>`,
        `    <priority>${entry.priority}</priority>`,
        '  </url>',
      ].join('\n');
    }),
    '</urlset>',
  ].join('\n');
  res.type('application/xml').send(xml);
});

// Serve SEO / AEO / GEO static files (/llms.txt, logo, verification HTML)
app.use(express.static(path.resolve(__dirname, 'public')));

const ADMIN_EMAILS = new Set(
  (process.env.ADMIN_EMAIL || 'riyazchalise2@gmail.com')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
);

function isAdminUser(email?: string | null): boolean {
  return Boolean(email && ADMIN_EMAILS.has(email.trim().toLowerCase()));
}

const requireAdmin = (
  req: AuthRequest,
  res: express.Response,
  next: express.NextFunction,
): void => {
  if (!req.user || !isAdminUser(req.user.email)) {
    res.status(403).json({ error: 'Forbidden: Founder admin privileges required.' });
    return;
  }
  next();
};

// Simple sliding-window rate limiter per user/IP with bounded map pruning
const rateBucket = new Map<string, { count: number; resetAt: number }>();
const MAX_RATE_BUCKET_KEYS = 5000;
function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  if (rateBucket.size > MAX_RATE_BUCKET_KEYS) {
    for (const [k, v] of rateBucket) {
      if (v.resetAt <= now) rateBucket.delete(k);
    }
  }
  const entry = rateBucket.get(key);
  if (!entry || entry.resetAt <= now) {
    rateBucket.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

const ALLOWED_AUDIO_MIME_PREFIXES = ['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/aac', 'audio/x-m4a'];
const ALLOWED_IMAGE_MIME_PREFIXES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

function isAllowedMime(mime: string | undefined, prefixes: string[]): boolean {
  if (!mime) return true;
  const clean = mime.toLowerCase().split(';')[0].trim();
  return prefixes.includes(clean);
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'bolkhata-api',
    databaseConfigured: isDatabaseConfigured,
    aiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
  });
});

// Stateless Individual Finance & Friends Udharo AI (works even before SQL DB is connected)
const IndividualAiRequestSchema = z.object({
  mode: z.enum(['text', 'audio', 'image']).default('text'),
  text: z.string().max(2000).optional(),
  base64Data: z.string().max(8_000_000).optional(),
  mimeType: z.string().max(80).optional(),
  context: z.object({
    currency: z.string().min(3).max(6).default('NPR'),
    persona: z.enum(['chill_dai', 'smart_munim']).optional().default('chill_dai'),
    streakCount: z.number().int().nonnegative().max(10000).optional().default(0),
    dailySafeMinor: z.number().finite().optional().default(0),
    friends: z
      .array(z.object({ name: z.string().max(120), netMinor: z.number().finite() }))
      .max(60)
      .default([]),
    monthlyIncomeMinor: z.number().finite().default(0),
    monthlyExpenseMinor: z.number().finite().default(0),
    totalLeniMinor: z.number().finite().default(0),
    totalDeniMinor: z.number().finite().default(0),
  }),
});

const FREE_DAILY_AI_LIMIT = 5;
const dailyFreeAiMap = new Map<string, { date: string; count: number }>();

function getDailyQuotaStatus(key: string): { date: string; used: number; remaining: number; limit: number } {
  const today = new Date().toISOString().slice(0, 10);
  const rec = dailyFreeAiMap.get(key);
  const used = rec && rec.date === today ? rec.count : 0;
  return {
    date: today,
    used,
    remaining: Math.max(0, FREE_DAILY_AI_LIMIT - used),
    limit: FREE_DAILY_AI_LIMIT,
  };
}

function consumeDailyFreeQuota(key: string): { allowed: boolean; date: string; used: number; remaining: number; limit: number } {
  const today = new Date().toISOString().slice(0, 10);
  if (dailyFreeAiMap.size > 5000) {
    for (const [k, v] of dailyFreeAiMap.entries()) {
      if (v.date !== today) dailyFreeAiMap.delete(k);
    }
  }
  const existing = dailyFreeAiMap.get(key);
  const currentCount = existing && existing.date === today ? existing.count : 0;
  if (currentCount >= FREE_DAILY_AI_LIMIT) {
    return { allowed: false, date: today, used: currentCount, remaining: 0, limit: FREE_DAILY_AI_LIMIT };
  }
  const nextCount = currentCount + 1;
  dailyFreeAiMap.set(key, { date: today, count: nextCount });
  return {
    allowed: true,
    date: today,
    used: nextCount,
    remaining: Math.max(0, FREE_DAILY_AI_LIMIT - nextCount),
    limit: FREE_DAILY_AI_LIMIT,
  };
}

app.get('/api/ai/individual/quota', requireAuth, (req: AuthRequest, res) => {
  res.json({ dailyQuota: getDailyQuotaStatus(`free:${req.user!.uid}`) });
});

app.post('/api/ai/individual', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!checkRateLimit(`ind-ai:${req.user!.uid}`, 30, 60_000)) {
      res.status(429).json({ error: 'Too many AI requests. Please wait a moment.' });
      return;
    }
    const parsed = IndividualAiRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid AI request payload.' });
      return;
    }
    if (parsed.data.mode === 'text' && !parsed.data.text?.trim()) {
      res.status(400).json({ error: 'Please type a message.' });
      return;
    }
    if (parsed.data.mode === 'audio') {
      if (!parsed.data.base64Data) {
        res.status(400).json({ error: 'Audio recording data is required.' });
        return;
      }
      if (!isAllowedMime(parsed.data.mimeType, ALLOWED_AUDIO_MIME_PREFIXES)) {
        res.status(400).json({ error: 'Unsupported audio format.' });
        return;
      }
    }
    if (parsed.data.mode === 'image') {
      if (!parsed.data.base64Data) {
        res.status(400).json({ error: 'Screenshot or receipt image is required.' });
        return;
      }
      if (!isAllowedMime(parsed.data.mimeType, ALLOWED_IMAGE_MIME_PREFIXES)) {
        res.status(400).json({ error: 'Unsupported image format. Upload PNG, JPEG, or WebP.' });
        return;
      }
    }

    const quotaKey = `free:${req.user!.uid}`;
    const quotaCheck = getDailyQuotaStatus(quotaKey);
    if (quotaCheck.remaining <= 0) {
      res.status(429).json({
        error: `Daily Free AI quota (${FREE_DAILY_AI_LIMIT}/${FREE_DAILY_AI_LIMIT}) reached for today. Come back tomorrow, use offline quick parsing, or upgrade to Pro Khata (NPR 199/mo).`,
        code: 'DAILY_QUOTA_REACHED',
        dailyQuota: quotaCheck,
      });
      return;
    }

    const result = await interpretIndividualWithGemini(
      {
        mode: parsed.data.mode,
        text: parsed.data.text?.trim(),
        base64Data: parsed.data.base64Data,
        mimeType: parsed.data.mimeType,
      },
      parsed.data.context,
    );
    const updatedQuota = consumeDailyFreeQuota(quotaKey);
    res.json({
      result,
      dailyQuota: {
        date: updatedQuota.date,
        used: updatedQuota.used,
        remaining: updatedQuota.remaining,
        limit: updatedQuota.limit,
      },
    });
  } catch (error) {
    if (error instanceof GeminiNotConfiguredError) {
      res.status(503).json({
        error: error.message,
        code: 'AI_NOT_CONFIGURED',
      });
      return;
    }
    console.error('Error in POST /api/ai/individual:', error);
    res.status(500).json({
      error: 'Could not reach AI right now. You can continue using quick local parsing offline.',
      code: 'AI_UPSTREAM_ERROR',
    });
  }
});

// ============================================================================
// PUBLIC "NO-APP-NEEDED" GROUP SPLIT LINKS & ROAST TEMPLATES
// ============================================================================
interface PublicSplitRecord {
  slug: string;
  creatorUid: string;
  title: string;
  currency: string;
  totalMinor: number;
  paidByName: string;
  paymentHandle: string;
  qrImageDataUrl: string;
  date: string;
  note: string;
  referralCode: string;
  participants: Array<{ id: string; name: string; shareMinor: number; paid: boolean }>;
  createdAt: string;
}

const publicSplitsMap = new Map<string, PublicSplitRecord>();
const MAX_PUBLIC_SPLITS = 2000;

function makeShortSlug(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let slug = '';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < 8; i++) {
    slug += chars[bytes[i] % chars.length];
  }
  return slug;
}

function isSafeQrDataUrl(url?: string): boolean {
  if (!url) return true;
  if (url.length > 1_200_000) return false;
  return /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(url);
}

const CreatePublicSplitSchema = z.object({
  title: z.string().min(1).max(120),
  currency: z.string().min(3).max(6).default('NPR'),
  totalMinor: z.number().int().positive().max(1_000_000_000),
  paidByName: z.string().min(1).max(80),
  paymentHandle: z.string().max(80).optional().default(''),
  qrImageDataUrl: z.string().max(1_200_000).optional().default(''),
  date: z.string().max(20).optional().default(''),
  note: z.string().max(300).optional().default(''),
  referralCode: z.string().max(32).optional().default(''),
  participants: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        name: z.string().min(1).max(80),
        shareMinor: z.number().int().nonnegative().max(1_000_000_000),
        paid: z.boolean().optional().default(false),
      }),
    )
    .min(1)
    .max(40),
});

app.post('/api/splits', requireAuth, (req: AuthRequest, res) => {
  if (!checkRateLimit(`split-create:${req.user!.uid}`, 20, 60_000)) {
    res.status(429).json({ error: 'Too many split links created. Please wait a minute.' });
    return;
  }
  const parsed = CreatePublicSplitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid split details.' });
    return;
  }
  if (!isSafeQrDataUrl(parsed.data.qrImageDataUrl)) {
    res.status(400).json({ error: 'QR image must be a valid PNG, JPEG, or WebP under 1MB.' });
    return;
  }
  if (publicSplitsMap.size >= MAX_PUBLIC_SPLITS) {
    const oldestKey = publicSplitsMap.keys().next().value;
    if (oldestKey) publicSplitsMap.delete(oldestKey);
  }
  let slug = makeShortSlug();
  while (publicSplitsMap.has(slug)) slug = makeShortSlug();

  const record: PublicSplitRecord = {
    slug,
    creatorUid: req.user!.uid,
    title: parsed.data.title.trim(),
    currency: parsed.data.currency,
    totalMinor: parsed.data.totalMinor,
    paidByName: parsed.data.paidByName.trim(),
    paymentHandle: parsed.data.paymentHandle.trim(),
    qrImageDataUrl: parsed.data.qrImageDataUrl,
    date: parsed.data.date || new Date().toISOString().slice(0, 10),
    note: parsed.data.note.trim(),
    referralCode: parsed.data.referralCode.trim(),
    participants: parsed.data.participants.map((p) => ({
      id: p.id,
      name: p.name.trim(),
      shareMinor: p.shareMinor,
      paid: Boolean(p.paid || p.id === 'me'),
    })),
    createdAt: new Date().toISOString(),
  };
  publicSplitsMap.set(slug, record);
  const { creatorUid: _ignore, ...publicView } = record;
  res.status(201).json({ slug, split: publicView });
});

app.get('/api/splits/:slug', (req, res) => {
  const slug = String(req.params.slug || '').trim().toLowerCase();
  if (!/^[a-z0-9]{4,16}$/.test(slug)) {
    res.status(400).json({ error: 'Invalid split link.' });
    return;
  }
  const record = publicSplitsMap.get(slug);
  if (!record) {
    res.status(404).json({ error: 'This split link was not found or has expired.' });
    return;
  }
  const { creatorUid: _ignore, ...publicView } = record;
  res.json({ split: publicView });
});

app.post('/api/splits/:slug/mark-paid', (req, res) => {
  const ip = req.ip || 'anon';
  if (!checkRateLimit(`split-pay:${ip}`, 30, 60_000)) {
    res.status(429).json({ error: 'Too many updates. Please wait a moment.' });
    return;
  }
  const slug = String(req.params.slug || '').trim().toLowerCase();
  const record = publicSplitsMap.get(slug);
  if (!record) {
    res.status(404).json({ error: 'Split link not found.' });
    return;
  }
  const parsed = z
    .object({ participantId: z.string().min(1).max(64), paid: z.boolean().default(true) })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid participant update.' });
    return;
  }
  const target = record.participants.find((p) => p.id === parsed.data.participantId);
  if (!target) {
    res.status(404).json({ error: 'Participant not found on this split.' });
    return;
  }
  target.paid = parsed.data.paid;
  const { creatorUid: _ignore, ...publicView } = record;
  res.json({ split: publicView });
});

// Editable Roast Card Templates (CMS-ready for Founder Admin)
const activeRoastTemplates = [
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
    isActive: true,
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
    isActive: true,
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
    isActive: true,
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
    isActive: true,
  },
];

app.get('/api/roast-templates', (_req, res) => {
  res.json({ templates: activeRoastTemplates.filter((tpl) => tpl.isActive) });
});

app.patch('/api/admin/roast-templates/:id', requireAuth, requireAdmin, (req, res) => {
  const target = activeRoastTemplates.find((tpl) => tpl.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Template not found.' });
    return;
  }
  const parsed = z
    .object({
      title: z.string().min(2).max(60).optional(),
      nepaliCopy: z.string().min(5).max(300).optional(),
      englishCopy: z.string().min(5).max(300).optional(),
      badgeText: z.string().min(2).max(40).optional(),
      isActive: z.boolean().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid template update.' });
    return;
  }
  Object.assign(target, parsed.data);
  res.json({ template: target });
});

app.use('/api', (req, res, next) => {
  if (!isDatabaseConfigured) {
    res.status(503).json({
      error:
        'Database is not connected yet. Provision AI Studio Cloud SQL from the integrations menu to enable accounts and saved records.',
      code: 'DATABASE_NOT_CONFIGURED',
    });
    return;
  }
  next();
});

// Current authenticated user, businesses, and DB-driven plans
app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    await seedDefaultSubscriptionPlans();
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const name = req.user!.name as string | undefined;
    const profile = await getOrCreateProfile(uid, email, name);

    const userBusinesses = await db
      .select({
        business: businesses,
        role: memberships.role,
        branchId: memberships.branchId,
      })
      .from(memberships)
      .innerJoin(businesses, eq(memberships.businessId, businesses.id))
      .where(eq(memberships.profileId, profile.id));

    const plans = await db
      .select()
      .from(subscriptionPlans)
      .orderBy(subscriptionPlans.priceNprMonthly);

    res.json({
      profile,
      businesses: userBusinesses,
      plans,
      isAdmin: isAdminUser(email),
    });
  } catch (error) {
    console.error('Error in GET /api/me:', error);
    res.status(500).json({ error: 'Unable to load your account profile right now.' });
  }
});

// Create Business (Animated Onboarding completion)
const CreateBusinessSchema = z.object({
  businessName: z.string().min(2).max(120),
  businessType: z.string().min(2).max(40).default('retail'),
  currency: z.string().min(3).max(6).default('NPR'),
  country: z.string().min(2).max(4).default('NP'),
  timezone: z.string().min(2).max(60).default('Asia/Kathmandu'),
  preferredLanguage: z.enum(['en', 'ne']).default('en'),
  openingCashMajor: z.number().nonnegative().max(100_000_000).optional(),
});

app.post('/api/businesses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = CreateBusinessSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid business setup details.' });
      return;
    }
    const profile = await getOrCreateProfile(req.user!.uid, req.user!.email ?? '');
    const created = await bootstrapBusinessForProfile({
      profileId: profile.id,
      businessName: parsed.data.businessName,
      businessType: parsed.data.businessType,
      currency: parsed.data.currency,
      country: parsed.data.country,
      timezone: parsed.data.timezone,
      preferredLanguage: parsed.data.preferredLanguage,
      openingCashMinor: parsed.data.openingCashMajor
        ? toMinorUnits(parsed.data.openingCashMajor)
        : 0,
    });
    res.status(201).json(created);
  } catch (error) {
    console.error('Error creating business:', error);
    res.status(500).json({ error: 'Failed to create business workspace.' });
  }
});

// Middleware helper to enforce membership on :businessId
async function requireBusinessAccess(req: AuthRequest, res: express.Response) {
  const businessId = req.params.businessId;
  if (!businessId || !z.string().uuid().safeParse(businessId).success) {
    res.status(400).json({ error: 'Invalid business ID.' });
    return null;
  }
  const profile = await getOrCreateProfile(req.user!.uid, req.user!.email ?? '');
  const access = await verifyBusinessMembership(profile.id, businessId);
  if (!access) {
    res.status(403).json({ error: 'Access denied for this business.' });
    return null;
  }
  return { profile, access };
}

// Snapshot for active business
app.get('/api/businesses/:businessId/snapshot', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await requireBusinessAccess(req, res);
    if (!ctx) return;
    const snapshot = await getBusinessSnapshot(ctx.access.business.id);
    res.json(snapshot);
  } catch (error) {
    console.error('Error loading business snapshot:', error);
    res.status(500).json({ error: 'Failed to load business records.' });
  }
});

// Update business settings
const UpdateSettingsSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  currency: z.string().min(3).max(6).optional(),
  timezone: z.string().min(2).max(60).optional(),
  dateFormat: z.string().min(4).max(20).optional(),
  taxRateBps: z.number().int().min(0).max(5000).optional(),
  preferredLanguage: z.enum(['en', 'ne']).optional(),
});

app.patch('/api/businesses/:businessId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await requireBusinessAccess(req, res);
    if (!ctx) return;
    const parsed = UpdateSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid settings input.' });
      return;
    }
    const { preferredLanguage, ...bizUpdates } = parsed.data;
    if (Object.keys(bizUpdates).length > 0) {
      await db
        .update(businesses)
        .set({ ...bizUpdates, updatedAt: new Date() })
        .where(eq(businesses.id, ctx.access.business.id));
    }
    if (preferredLanguage) {
      await db
        .update(profiles)
        .set({ preferredLanguage, updatedAt: new Date() })
        .where(eq(profiles.id, ctx.profile.id));
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Error updating settings:', error);
    res.status(500).json({ error: 'Failed to update settings.' });
  }
});

// Customers CRUD
const CustomerSchema = z.object({
  name: z.string().min(1).max(120),
  phone: z.string().max(40).default(''),
  email: z.string().max(120).default(''),
  address: z.string().max(240).default(''),
  openingBalanceMajor: z.number().default(0),
  notes: z.string().max(500).default(''),
});

app.post('/api/businesses/:businessId/customers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await requireBusinessAccess(req, res);
    if (!ctx) return;
    const parsed = CustomerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid customer data.' });
      return;
    }
    const openingMinor = Math.round(parsed.data.openingBalanceMajor * 100);
    const [created] = await db
      .insert(customers)
      .values({
        businessId: ctx.access.business.id,
        name: parsed.data.name.trim(),
        phone: parsed.data.phone.trim(),
        email: parsed.data.email.trim(),
        address: parsed.data.address.trim(),
        openingBalanceMinor: openingMinor,
        currentBalanceMinor: openingMinor,
        notes: parsed.data.notes.trim(),
      })
      .returning();

    await db.insert(auditLogs).values({
      businessId: ctx.access.business.id,
      actorProfileId: ctx.profile.id,
      action: 'customer.created',
      entityType: 'customer',
      entityId: created.id,
      details: { name: created.name },
    });

    res.status(201).json({ customer: created });
  } catch (error) {
    console.error('Error creating customer:', error);
    res.status(500).json({ error: 'Failed to create customer.' });
  }
});

app.post(
  '/api/businesses/:businessId/customers/:customerId/remind',
  requireAuth,
  async (req: AuthRequest, res) => {
    try {
      const ctx = await requireBusinessAccess(req, res);
      if (!ctx) return;
      if (!z.string().uuid().safeParse(req.params.customerId).success) {
        res.status(400).json({ error: 'Invalid customer ID.' });
        return;
      }
      const [cust] = await db
        .select()
        .from(customers)
        .where(
          and(
            eq(customers.id, req.params.customerId),
            eq(customers.businessId, ctx.access.business.id),
          ),
        )
        .limit(1);
      if (!cust) {
        res.status(404).json({ error: 'Customer not found.' });
        return;
      }

      await db
        .update(customers)
        .set({ lastReminderAt: new Date(), updatedAt: new Date() })
        .where(eq(customers.id, cust.id));

      await db.insert(notifications).values({
        businessId: ctx.access.business.id,
        title: 'Khata Reminder Logged',
        message: `Payment reminder logged for ${cust.name} (${ctx.access.business.currency} ${(cust.currentBalanceMinor / 100).toFixed(2)}).`,
        severity: 'info',
      });

      res.json({ ok: true });
    } catch (error) {
      console.error('Error sending reminder:', error);
      res.status(500).json({ error: 'Failed to log reminder.' });
    }
  },
);

// Suppliers
const SupplierSchema = z.object({
  name: z.string().min(1).max(120),
  phone: z.string().max(40).default(''),
  email: z.string().max(120).default(''),
  address: z.string().max(240).default(''),
  openingPayableMajor: z.number().nonnegative().default(0),
  notes: z.string().max(500).default(''),
});

app.post('/api/businesses/:businessId/suppliers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await requireBusinessAccess(req, res);
    if (!ctx) return;
    const parsed = SupplierSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid supplier details.' });
      return;
    }
    const openingMinor = toMinorUnits(parsed.data.openingPayableMajor);
    const [created] = await db
      .insert(suppliers)
      .values({
        businessId: ctx.access.business.id,
        name: parsed.data.name.trim(),
        phone: parsed.data.phone.trim(),
        email: parsed.data.email.trim(),
        address: parsed.data.address.trim(),
        openingPayableMinor: openingMinor,
        currentPayableMinor: openingMinor,
        notes: parsed.data.notes.trim(),
      })
      .returning();

    res.status(201).json({ supplier: created });
  } catch (error) {
    console.error('Error creating supplier:', error);
    res.status(500).json({ error: 'Failed to create supplier.' });
  }
});

// Products & Inventory
const ProductSchema = z.object({
  name: z.string().min(1).max(120),
  sku: z.string().max(60).default(''),
  barcode: z.string().max(60).default(''),
  unit: z.string().max(20).default('pcs'),
  purchasePriceMajor: z.number().nonnegative().default(0),
  sellingPriceMajor: z.number().nonnegative(),
  lowStockThreshold: z.number().int().nonnegative().default(5),
  initialStock: z.number().int().nonnegative().default(0),
});

app.post('/api/businesses/:businessId/products', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await requireBusinessAccess(req, res);
    if (!ctx) return;
    const parsed = ProductSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid product details.' });
      return;
    }

    const result = await db.transaction(async (tx) => {
      const [prod] = await tx
        .insert(products)
        .values({
          businessId: ctx.access.business.id,
          name: parsed.data.name.trim(),
          sku: parsed.data.sku.trim(),
          barcode: parsed.data.barcode.trim(),
          unit: parsed.data.unit.trim(),
          purchasePriceMinor: toMinorUnits(parsed.data.purchasePriceMajor),
          sellingPriceMinor: toMinorUnits(parsed.data.sellingPriceMajor),
          lowStockThreshold: parsed.data.lowStockThreshold,
        })
        .returning();

      const [primaryBranch] = await tx
        .select()
        .from(branches)
        .where(eq(branches.businessId, ctx.access.business.id))
        .limit(1);

      if (primaryBranch) {
        await tx.insert(inventoryBalances).values({
          businessId: ctx.access.business.id,
          branchId: primaryBranch.id,
          productId: prod.id,
          quantityOnHand: parsed.data.initialStock,
        });
        if (parsed.data.initialStock > 0) {
          await tx.insert(stockMovements).values({
            businessId: ctx.access.business.id,
            branchId: primaryBranch.id,
            productId: prod.id,
            movementType: 'in',
            quantityDelta: parsed.data.initialStock,
            referenceType: 'opening_stock',
            note: 'Initial stock balance',
          });
        }
      }
      return prod;
    });

    res.status(201).json({ product: result });
  } catch (error) {
    console.error('Error creating product:', error);
    res.status(500).json({ error: 'Failed to create product.' });
  }
});

const AdjustStockSchema = z.object({
  delta: z.number().int().refine((n) => n !== 0),
  note: z.string().max(200).default('Manual stock adjustment'),
});

app.post(
  '/api/businesses/:businessId/products/:productId/adjust-stock',
  requireAuth,
  async (req: AuthRequest, res) => {
    try {
      const ctx = await requireBusinessAccess(req, res);
      if (!ctx) return;
      if (!z.string().uuid().safeParse(req.params.productId).success) {
        res.status(400).json({ error: 'Invalid product ID.' });
        return;
      }
      const parsed = AdjustStockSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid stock adjustment.' });
        return;
      }

      const [primaryBranch] = await db
        .select()
        .from(branches)
        .where(eq(branches.businessId, ctx.access.business.id))
        .limit(1);
      if (!primaryBranch) {
        res.status(400).json({ error: 'No branch configured.' });
        return;
      }

      await db.transaction(async (tx) => {
        const [bal] = await tx
          .select()
          .from(inventoryBalances)
          .where(
            and(
              eq(inventoryBalances.businessId, ctx.access.business.id),
              eq(inventoryBalances.branchId, primaryBranch.id),
              eq(inventoryBalances.productId, req.params.productId),
            ),
          )
          .limit(1);

        const nextQty = Math.max(0, (bal?.quantityOnHand ?? 0) + parsed.data.delta);
        if (bal) {
          await tx
            .update(inventoryBalances)
            .set({ quantityOnHand: nextQty, updatedAt: new Date() })
            .where(eq(inventoryBalances.id, bal.id));
        } else {
          await tx.insert(inventoryBalances).values({
            businessId: ctx.access.business.id,
            branchId: primaryBranch.id,
            productId: req.params.productId,
            quantityOnHand: nextQty,
          });
        }

        await tx.insert(stockMovements).values({
          businessId: ctx.access.business.id,
          branchId: primaryBranch.id,
          productId: req.params.productId,
          movementType: 'adjustment',
          quantityDelta: parsed.data.delta,
          referenceType: 'manual_adjustment',
          note: parsed.data.note,
        });
      });

      res.json({ ok: true });
    } catch (error) {
      console.error('Error adjusting stock:', error);
      res.status(500).json({ error: 'Failed to adjust stock.' });
    }
  },
);

// Atomic Financial Transactions (Manual & Offline Sync Queue)
const CreateTransactionSchema = z.object({
  txType: z.enum([
    'sale',
    'credit_sale',
    'payment_in',
    'expense',
    'purchase',
    'payment_out',
    'refund',
    'adjustment',
  ]),
  customerId: z.string().uuid().nullable().optional(),
  customerName: z.string().max(120).nullable().optional(),
  supplierId: z.string().uuid().nullable().optional(),
  supplierName: z.string().max(120).nullable().optional(),
  totalMajor: z.number().positive(),
  paidMajor: z.number().nonnegative(),
  discountMajor: z.number().nonnegative().default(0),
  taxMajor: z.number().nonnegative().default(0),
  paymentMethod: z.string().default('cash'),
  notes: z.string().max(500).default(''),
  txDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  idempotencyKey: z.string().min(8).max(120),
  source: z.enum(['manual', 'voice', 'receipt', 'offline_sync']).default('manual'),
  expenseCategory: z.string().max(80).optional(),
  isRecurringExpense: z.boolean().optional(),
  items: z
    .array(
      z.object({
        productId: z.string().uuid().nullable().optional(),
        description: z.string().min(1),
        quantity: z.number().int().positive(),
        unitPriceMajor: z.number().nonnegative(),
        totalMajor: z.number().nonnegative(),
      }),
    )
    .optional(),
});

app.post('/api/businesses/:businessId/transactions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await requireBusinessAccess(req, res);
    if (!ctx) return;
    const parsed = CreateTransactionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid transaction payload.' });
      return;
    }

    const totalMinor = toMinorUnits(parsed.data.totalMajor);
    const paidMinor = toMinorUnits(parsed.data.paidMajor);
    if (paidMinor > totalMinor) {
      res.status(400).json({ error: 'Paid amount cannot exceed total amount.' });
      return;
    }

    const result = await postAtomicFinancialTransaction({
      businessId: ctx.access.business.id,
      branchId: ctx.access.membership.branchId,
      profileId: ctx.profile.id,
      txType: parsed.data.txType,
      customerId: parsed.data.customerId,
      customerName: parsed.data.customerName,
      supplierId: parsed.data.supplierId,
      supplierName: parsed.data.supplierName,
      totalMinor,
      paidMinor,
      discountMinor: toMinorUnits(parsed.data.discountMajor),
      taxMinor: toMinorUnits(parsed.data.taxMajor),
      paymentMethod: parsed.data.paymentMethod,
      notes: parsed.data.notes,
      txDate: parsed.data.txDate,
      idempotencyKey: parsed.data.idempotencyKey,
      source: parsed.data.source,
      expenseCategory: parsed.data.expenseCategory,
      isRecurringExpense: parsed.data.isRecurringExpense,
      items: parsed.data.items?.map((it) => ({
        productId: it.productId,
        description: it.description,
        quantity: it.quantity,
        unitPriceMinor: toMinorUnits(it.unitPriceMajor),
        totalMinor: toMinorUnits(it.totalMajor),
      })),
    });

    res.status(result.deduplicated ? 200 : 201).json(result);
  } catch (error) {
    console.error('Error posting transaction:', error);
    const msg = error instanceof Error ? error.message : 'Failed to post transaction.';
    res.status(400).json({ error: msg });
  }
});

// Reverse Transaction (Immutable accounting correction)
app.post(
  '/api/businesses/:businessId/transactions/:txId/reverse',
  requireAuth,
  async (req: AuthRequest, res) => {
    try {
      const ctx = await requireBusinessAccess(req, res);
      if (!ctx) return;
      if (!z.string().uuid().safeParse(req.params.txId).success) {
        res.status(400).json({ error: 'Invalid transaction ID.' });
        return;
      }
      const reason = typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim()
        : 'Owner requested correction';

      const result = await reverseTransaction({
        businessId: ctx.access.business.id,
        transactionId: req.params.txId,
        profileId: ctx.profile.id,
        reason,
      });
      res.json(result);
    } catch (error) {
      console.error('Error reversing transaction:', error);
      const msg = error instanceof Error ? error.message : 'Failed to reverse transaction.';
      res.status(400).json({ error: msg });
    }
  },
);

// Orders
const CreateOrderSchema = z.object({
  customerId: z.string().uuid().nullable().optional(),
  customerName: z.string().min(1).max(120),
  notes: z.string().max(400).default(''),
  items: z
    .array(
      z.object({
        productId: z.string().uuid().nullable().optional(),
        itemName: z.string().min(1),
        quantity: z.number().int().positive(),
        unitPriceMajor: z.number().nonnegative(),
      }),
    )
    .min(1),
});

app.post('/api/businesses/:businessId/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await requireBusinessAccess(req, res);
    if (!ctx) return;
    const parsed = CreateOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid order details.' });
      return;
    }

    const totalMinor = parsed.data.items.reduce(
      (sum, it) => sum + toMinorUnits(it.unitPriceMajor) * it.quantity,
      0,
    );

    const created = await db.transaction(async (tx) => {
      const [ord] = await tx
        .insert(orders)
        .values({
          businessId: ctx.access.business.id,
          branchId: ctx.access.membership.branchId,
          orderNumber: `ORD-${Date.now().toString().slice(-6)}`,
          customerId: parsed.data.customerId ?? null,
          customerName: parsed.data.customerName.trim(),
          totalMinor,
          paidMinor: 0,
          paymentStatus: 'unpaid',
          processingStatus: 'pending',
          deliveryStatus: 'pending',
          notes: parsed.data.notes,
          orderDate: new Date().toISOString().slice(0, 10),
        })
        .returning();

      await tx.insert(orderItems).values(
        parsed.data.items.map((it) => ({
          businessId: ctx.access.business.id,
          orderId: ord.id,
          productId: it.productId ?? null,
          itemName: it.itemName,
          quantity: it.quantity,
          unitPriceMinor: toMinorUnits(it.unitPriceMajor),
          lineTotalMinor: toMinorUnits(it.unitPriceMajor) * it.quantity,
        })),
      );
      return ord;
    });

    res.status(201).json({ order: created });
  } catch (error) {
    console.error('Error creating order:', error);
    res.status(500).json({ error: 'Failed to create order.' });
  }
});

app.patch(
  '/api/businesses/:businessId/orders/:orderId/status',
  requireAuth,
  async (req: AuthRequest, res) => {
    try {
      const ctx = await requireBusinessAccess(req, res);
      if (!ctx) return;
      if (!z.string().uuid().safeParse(req.params.orderId).success) {
        res.status(400).json({ error: 'Invalid order ID.' });
        return;
      }
      const schema = z.object({
        processingStatus: z.enum(['pending', 'confirmed', 'packed', 'completed', 'cancelled']).optional(),
        deliveryStatus: z.enum(['pending', 'dispatched', 'delivered']).optional(),
        paymentStatus: z.enum(['unpaid', 'partial', 'paid']).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid status update.' });
        return;
      }

      await db
        .update(orders)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(
          and(eq(orders.id, req.params.orderId), eq(orders.businessId, ctx.access.business.id)),
        );
      res.json({ ok: true });
    } catch (error) {
      console.error('Error updating order status:', error);
      res.status(500).json({ error: 'Failed to update order.' });
    }
  },
);

// Invoices
const CreateInvoiceSchema = z.object({
  customerId: z.string().uuid().nullable().optional(),
  customerName: z.string().min(1).max(120),
  discountMajor: z.number().nonnegative().default(0),
  applyTax: z.boolean().default(false),
  paidMajor: z.number().nonnegative().default(0),
  dueDate: z.string().max(20).default(''),
  notes: z.string().max(400).default(''),
  items: z
    .array(
      z.object({
        name: z.string().min(1),
        quantity: z.number().int().positive(),
        unitPriceMajor: z.number().nonnegative(),
      }),
    )
    .min(1),
});

app.post('/api/businesses/:businessId/invoices', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await requireBusinessAccess(req, res);
    if (!ctx) return;
    const parsed = CreateInvoiceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid invoice payload.' });
      return;
    }

    const itemsMinor = parsed.data.items.map((it) => {
      const unitPriceMinor = toMinorUnits(it.unitPriceMajor);
      return {
        name: it.name,
        quantity: it.quantity,
        unitPriceMinor,
        totalMinor: unitPriceMinor * it.quantity,
      };
    });

    const subtotalMinor = itemsMinor.reduce((s, it) => s + it.totalMinor, 0);
    const discountMinor = Math.min(subtotalMinor, toMinorUnits(parsed.data.discountMajor));
    const taxableMinor = subtotalMinor - discountMinor;
    const taxMinor = parsed.data.applyTax
      ? Math.round((taxableMinor * ctx.access.business.taxRateBps) / 10000)
      : 0;
    const totalMinor = taxableMinor + taxMinor;
    const paidMinor = Math.min(totalMinor, toMinorUnits(parsed.data.paidMajor));
    const status = paidMinor === 0 ? 'issued' : paidMinor >= totalMinor ? 'paid' : 'partial';

    const invNumber = `INV-${Date.now().toString().slice(-6)}`;
    const today = new Date().toISOString().slice(0, 10);

    const [invoice] = await db
      .insert(invoices)
      .values({
        businessId: ctx.access.business.id,
        customerId: parsed.data.customerId ?? null,
        customerName: parsed.data.customerName.trim(),
        invoiceNumber: invNumber,
        subtotalMinor,
        discountMinor,
        taxMinor,
        totalMinor,
        paidMinor,
        status,
        issueDate: today,
        dueDate: parsed.data.dueDate,
        itemsJson: itemsMinor,
        notes: parsed.data.notes,
      })
      .returning();

    // Also post to double-entry ledger
    if (totalMinor > 0) {
      await postAtomicFinancialTransaction({
        businessId: ctx.access.business.id,
        branchId: ctx.access.membership.branchId,
        profileId: ctx.profile.id,
        txType: paidMinor < totalMinor ? 'credit_sale' : 'sale',
        customerId: parsed.data.customerId,
        customerName: parsed.data.customerName,
        totalMinor,
        paidMinor,
        discountMinor,
        taxMinor,
        paymentMethod: 'cash',
        notes: `Invoice ${invNumber}`,
        txDate: today,
        idempotencyKey: `invoice-${invoice.id}`,
        source: 'manual',
      });
    }

    res.status(201).json({ invoice });
  } catch (error) {
    console.error('Error creating invoice:', error);
    res.status(500).json({ error: 'Failed to issue invoice.' });
  }
});

// Employees & Branches
app.post('/api/businesses/:businessId/employees', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await requireBusinessAccess(req, res);
    if (!ctx) return;
    const schema = z.object({
      fullName: z.string().min(2).max(120),
      phone: z.string().max(40).default(''),
      email: z.string().max(120).default(''),
      role: z.enum(['manager', 'cashier', 'accountant', 'delivery']).default('cashier'),
      salaryMajor: z.number().nonnegative().default(0),
      branchId: z.string().uuid().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid employee details.' });
      return;
    }

    let branchIdToUse = ctx.access.membership.branchId ?? null;
    if (parsed.data.branchId) {
      const [validBranch] = await db
        .select({ id: branches.id })
        .from(branches)
        .where(
          and(
            eq(branches.id, parsed.data.branchId),
            eq(branches.businessId, ctx.access.business.id),
          ),
        )
        .limit(1);
      if (!validBranch) {
        res.status(400).json({ error: 'Selected branch does not belong to this business.' });
        return;
      }
      branchIdToUse = validBranch.id;
    }

    const [employee] = await db
      .insert(employees)
      .values({
        businessId: ctx.access.business.id,
        branchId: branchIdToUse,
        fullName: parsed.data.fullName.trim(),
        phone: parsed.data.phone.trim(),
        email: parsed.data.email.trim(),
        role: parsed.data.role,
        salaryMinor: toMinorUnits(parsed.data.salaryMajor),
      })
      .returning();

    res.status(201).json({ employee });
  } catch (error) {
    console.error('Error adding employee:', error);
    res.status(500).json({ error: 'Failed to add employee.' });
  }
});

app.post('/api/businesses/:businessId/branches', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await requireBusinessAccess(req, res);
    if (!ctx) return;
    const schema = z.object({
      name: z.string().min(2).max(120),
      address: z.string().max(240).default(''),
      phone: z.string().max(40).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid branch details.' });
      return;
    }
    const [branch] = await db
      .insert(branches)
      .values({
        businessId: ctx.access.business.id,
        name: parsed.data.name.trim(),
        address: parsed.data.address.trim(),
        phone: parsed.data.phone.trim(),
        isPrimary: false,
      })
      .returning();
    res.status(201).json({ branch });
  } catch (error) {
    console.error('Error adding branch:', error);
    res.status(500).json({ error: 'Failed to add branch.' });
  }
});

// AI Voice & Receipt Engine (Always produces an AI Proposal awaiting confirmation!)
const AiInterpretSchema = z.object({
  mode: z.enum(['text', 'audio', 'receipt']),
  text: z.string().max(2000).optional(),
  base64Data: z.string().max(10_000_000).optional(),
  mimeType: z.string().max(80).optional(),
});

app.post('/api/businesses/:businessId/ai/interpret', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await requireBusinessAccess(req, res);
    if (!ctx) return;

    if (!checkRateLimit(`ai:${ctx.profile.id}`, 30, 60_000)) {
      res.status(429).json({ error: 'Too many AI requests. Please wait a moment.' });
      return;
    }

    const parsed = AiInterpretSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid AI input payload.' });
      return;
    }

    // Check DB-backed plan quota
    const [plan] = await db
      .select()
      .from(subscriptionPlans)
      .where(eq(subscriptionPlans.code, ctx.access.business.subscriptionTier))
      .limit(1);

    if (ctx.access.business.subscriptionTier === 'free') {
      const bizDaily = consumeDailyFreeQuota(`biz-free:${ctx.access.business.id}`);
      if (!bizDaily.allowed) {
        res.status(402).json({
          error: `Daily Free AI quota (${FREE_DAILY_AI_LIMIT}/${FREE_DAILY_AI_LIMIT}) reached for today. Come back tomorrow or upgrade to Pro Khata (NPR 199/mo) for 500 monthly AI entries.`,
          code: 'QUOTA_EXCEEDED',
          dailyQuota: bizDaily,
        });
        return;
      }
    } else {
      const limit = plan?.voiceMonthlyLimit ?? 500;
      if (ctx.access.business.aiVoiceUsedMonth >= limit) {
        res.status(402).json({
          error: `Monthly AI Voice quota (${limit} entries) reached on ${plan?.name ?? 'Pro'} plan. Upgrade to Business Scale (NPR 499/mo) for 2,500 monthly entries.`,
          code: 'QUOTA_EXCEEDED',
        });
        return;
      }
    }

    const [bizCustomers, bizSuppliers, bizProducts] = await Promise.all([
      db
        .select({
          id: customers.id,
          name: customers.name,
          currentBalanceMinor: customers.currentBalanceMinor,
        })
        .from(customers)
        .where(eq(customers.businessId, ctx.access.business.id)),
      db
        .select({
          id: suppliers.id,
          name: suppliers.name,
          currentPayableMinor: suppliers.currentPayableMinor,
        })
        .from(suppliers)
        .where(eq(suppliers.businessId, ctx.access.business.id)),
      db
        .select({
          id: products.id,
          name: products.name,
          sellingPriceMinor: products.sellingPriceMinor,
          unit: products.unit,
        })
        .from(products)
        .where(eq(products.businessId, ctx.access.business.id)),
    ]);

    const voiceContext = {
      businessName: ctx.access.business.name,
      currency: ctx.access.business.currency,
      customers: bizCustomers,
      suppliers: bizSuppliers,
      products: bizProducts,
    };

    let result;
    if (parsed.data.mode === 'text' && parsed.data.text) {
      result = await processVoiceTextWithGemini(parsed.data.text, voiceContext);
    } else if (parsed.data.mode === 'audio' && parsed.data.base64Data) {
      if (!isAllowedMime(parsed.data.mimeType, ALLOWED_AUDIO_MIME_PREFIXES)) {
        res.status(400).json({ error: 'Unsupported audio format.' });
        return;
      }
      result = await processAudioWithGemini(
        parsed.data.base64Data,
        parsed.data.mimeType || 'audio/webm',
        voiceContext,
      );
    } else if (parsed.data.mode === 'receipt' && parsed.data.base64Data) {
      if (!isAllowedMime(parsed.data.mimeType, ALLOWED_IMAGE_MIME_PREFIXES)) {
        res.status(400).json({ error: 'Unsupported image format. Use JPEG, PNG, or WebP.' });
        return;
      }
      result = await processReceiptImageWithGemini(
        parsed.data.base64Data,
        parsed.data.mimeType || 'image/jpeg',
        voiceContext,
      );
    } else {
      res.status(400).json({ error: 'Provide text, audio, or receipt image.' });
      return;
    }

    // Save Voice Session + AI Proposal (never modifies financial records)
    const [session] = await db
      .insert(voiceSessions)
      .values({
        businessId: ctx.access.business.id,
        profileId: ctx.profile.id,
        rawTranscript: result.payload.transcript,
        detectedLanguage: result.payload.detectedLanguage,
        provider: 'gemini-4-hydrogen',
        status: 'proposed',
      })
      .returning();

    const [proposal] = await db
      .insert(aiProposals)
      .values({
        businessId: ctx.access.business.id,
        voiceSessionId: session.id,
        intent: result.payload.intent,
        confidence: Math.round(result.payload.confidence),
        structuredPayload: result.payload as unknown as Record<string, unknown>,
        summaryText: result.payload.summaryText,
        clarificationQuestion: result.payload.clarificationQuestion ?? null,
        status: 'pending_confirmation',
      })
      .returning();

    await db
      .update(businesses)
      .set({ aiVoiceUsedMonth: sql`${businesses.aiVoiceUsedMonth} + 1` })
      .where(eq(businesses.id, ctx.access.business.id));

    res.status(201).json({
      session,
      proposal,
      matchedCustomers: result.matchedCustomers,
      matchedSuppliers: result.matchedSuppliers,
      matchedProducts: result.matchedProducts,
    });
  } catch (error) {
    if (error instanceof GeminiNotConfiguredError) {
      res.status(503).json({
        error: error.message,
        code: 'AI_NOT_CONFIGURED',
      });
      return;
    }
    console.error('Error in AI interpret:', error);
    res.status(500).json({
      error: 'AI voice engine could not process this request right now. Please try typing or manual entry.',
    });
  }
});

// Explicit User Confirmation of AI Proposal -> Posts to Double-Entry Ledger
const ConfirmProposalSchema = z.object({
  customerId: z.string().uuid().nullable().optional(),
  customerName: z.string().max(120).nullable().optional(),
  supplierId: z.string().uuid().nullable().optional(),
  supplierName: z.string().max(120).nullable().optional(),
  totalMajor: z.number().nonnegative().optional(),
  paidMajor: z.number().nonnegative().optional(),
  paymentMethod: z.string().default('cash'),
  notes: z.string().max(500).optional(),
  txDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

app.post(
  '/api/businesses/:businessId/ai/proposals/:proposalId/confirm',
  requireAuth,
  async (req: AuthRequest, res) => {
    let claimedProposalId: string | null = null;
    try {
      const ctx = await requireBusinessAccess(req, res);
      if (!ctx) return;
      if (!z.string().uuid().safeParse(req.params.proposalId).success) {
        res.status(400).json({ error: 'Invalid proposal ID.' });
        return;
      }

      // Atomically claim the proposal so double-clicks cannot create duplicate customers/orders/bills
      const [proposal] = await db
        .update(aiProposals)
        .set({ status: 'confirmed', updatedAt: new Date() })
        .where(
          and(
            eq(aiProposals.id, req.params.proposalId),
            eq(aiProposals.businessId, ctx.access.business.id),
            eq(aiProposals.status, 'pending_confirmation'),
          ),
        )
        .returning();

      if (!proposal) {
        res.status(409).json({ error: 'Proposal not found or has already been processed.' });
        return;
      }
      claimedProposalId = proposal.id;

      const parsed = ConfirmProposalSchema.safeParse(req.body);
      if (!parsed.success) {
        await db
          .update(aiProposals)
          .set({ status: 'pending_confirmation', updatedAt: new Date() })
          .where(eq(aiProposals.id, proposal.id));
        res.status(400).json({ error: 'Invalid confirmation parameters.' });
        return;
      }

      const payload = proposal.structuredPayload as Record<string, unknown>;
      const intent = proposal.intent;

      // 1. Navigation intent
      if (intent === 'navigate_to') {
        await db
          .update(aiProposals)
          .set({ status: 'confirmed', updatedAt: new Date() })
          .where(eq(aiProposals.id, proposal.id));
        res.json({
          navigateTo: (payload.targetSection as string) || 'dashboard',
          proposalId: proposal.id,
        });
        return;
      }

      // 2. Add Customer intent
      if (intent === 'add_customer') {
        const custName = (parsed.data.customerName || (payload.customerName as string) || '').trim();
        if (!custName) {
          res.status(400).json({ error: 'Customer name is required.' });
          return;
        }
        const openingMinor = toMinorUnits(
          parsed.data.totalMajor ??
            (typeof payload.totalAmountMajor === 'number' ? payload.totalAmountMajor : 0),
        );
        const [createdCustomer] = await db
          .insert(customers)
          .values({
            businessId: ctx.access.business.id,
            name: custName,
            phone: String(payload.customerPhone || ''),
            address: String(payload.customerAddress || ''),
            openingBalanceMinor: openingMinor,
            currentBalanceMinor: openingMinor,
            notes: parsed.data.notes || 'Added via BolaKhata AI',
          })
          .returning();

        await db.insert(auditLogs).values({
          businessId: ctx.access.business.id,
          actorProfileId: ctx.profile.id,
          action: 'customer.created_by_ai',
          entityType: 'customer',
          entityId: createdCustomer.id,
          details: { name: createdCustomer.name },
        });
        await db
          .update(aiProposals)
          .set({ status: 'confirmed', updatedAt: new Date() })
          .where(eq(aiProposals.id, proposal.id));

        res.json({
          createdCustomer,
          actionSummary: `Customer "${createdCustomer.name}" added.`,
          navigateTo: 'customers',
          proposalId: proposal.id,
        });
        return;
      }

      // 3. Add Supplier intent
      if (intent === 'add_supplier') {
        const supName = (
          parsed.data.supplierName ||
          parsed.data.customerName ||
          (payload.supplierName as string) ||
          (payload.customerName as string) ||
          ''
        ).trim();
        if (!supName) {
          res.status(400).json({ error: 'Supplier name is required.' });
          return;
        }
        const openingMinor = toMinorUnits(
          parsed.data.totalMajor ??
            (typeof payload.totalAmountMajor === 'number' ? payload.totalAmountMajor : 0),
        );
        const [createdSupplier] = await db
          .insert(suppliers)
          .values({
            businessId: ctx.access.business.id,
            name: supName,
            phone: String(payload.customerPhone || ''),
            openingPayableMinor: openingMinor,
            currentPayableMinor: openingMinor,
            notes: parsed.data.notes || 'Added via BolaKhata AI',
          })
          .returning();

        await db
          .update(aiProposals)
          .set({ status: 'confirmed', updatedAt: new Date() })
          .where(eq(aiProposals.id, proposal.id));

        res.json({
          createdSupplier,
          actionSummary: `Supplier "${createdSupplier.name}" added.`,
          navigateTo: 'suppliers',
          proposalId: proposal.id,
        });
        return;
      }

      // 4. Add Product intent
      if (intent === 'add_product') {
        const rawItems = Array.isArray(payload.items)
          ? (payload.items as Array<{
              name: string;
              quantity?: number;
              unit?: string;
              unitPriceMajor?: number;
            }>)
          : [];
        const first = rawItems[0];
        if (!first || !first.name) {
          res.status(400).json({ error: 'Product name is required.' });
          return;
        }
        const priceMajor =
          first.unitPriceMajor ??
          parsed.data.totalMajor ??
          (typeof payload.totalAmountMajor === 'number' ? payload.totalAmountMajor : 0);
        const initialStock = Math.max(0, Math.round(first.quantity ?? 0));

        const createdProduct = await db.transaction(async (tx) => {
          const [prod] = await tx
            .insert(products)
            .values({
              businessId: ctx.access.business.id,
              name: first.name.trim(),
              unit: first.unit || 'pcs',
              sellingPriceMinor: toMinorUnits(priceMajor),
            })
            .returning();

          const [primaryBranch] = await tx
            .select()
            .from(branches)
            .where(eq(branches.businessId, ctx.access.business.id))
            .limit(1);

          if (primaryBranch) {
            await tx.insert(inventoryBalances).values({
              businessId: ctx.access.business.id,
              branchId: primaryBranch.id,
              productId: prod.id,
              quantityOnHand: initialStock,
            });
            if (initialStock > 0) {
              await tx.insert(stockMovements).values({
                businessId: ctx.access.business.id,
                branchId: primaryBranch.id,
                productId: prod.id,
                movementType: 'in',
                quantityDelta: initialStock,
                referenceType: 'ai_add_product',
                note: 'Added via BolaKhata AI',
              });
            }
          }
          return prod;
        });

        await db
          .update(aiProposals)
          .set({ status: 'confirmed', updatedAt: new Date() })
          .where(eq(aiProposals.id, proposal.id));

        res.json({
          createdProduct,
          actionSummary: `Product "${createdProduct.name}" added to inventory.`,
          navigateTo: 'inventory',
          proposalId: proposal.id,
        });
        return;
      }

      // 5. Create Bill / VAT Invoice intent
      if (intent === 'create_invoice') {
        const custName =
          (parsed.data.customerName || (payload.customerName as string) || 'Walk-in Customer').trim();
        const rawItems = Array.isArray(payload.items)
          ? (payload.items as Array<{
              name: string;
              quantity?: number;
              unitPriceMajor?: number;
              totalMajor?: number;
            }>)
          : [];
        const totalOverride =
          parsed.data.totalMajor ??
          (typeof payload.totalAmountMajor === 'number' ? payload.totalAmountMajor : 0);

        const itemsMinor =
          rawItems.length > 0
            ? rawItems.map((it) => {
                const qty = Math.max(1, Math.round(it.quantity ?? 1));
                const unitPriceMajor =
                  it.unitPriceMajor ??
                  (it.totalMajor ? it.totalMajor / qty : totalOverride / Math.max(1, rawItems.length));
                const unitPriceMinor = toMinorUnits(unitPriceMajor);
                return {
                  name: it.name,
                  quantity: qty,
                  unitPriceMinor,
                  totalMinor: unitPriceMinor * qty,
                };
              })
            : [
                {
                  name: parsed.data.notes || 'Goods / Services',
                  quantity: 1,
                  unitPriceMinor: toMinorUnits(totalOverride),
                  totalMinor: toMinorUnits(totalOverride),
                },
              ];

        const subtotalMinor = itemsMinor.reduce((s, it) => s + it.totalMinor, 0);
        if (subtotalMinor <= 0) {
          res.status(400).json({ error: 'Invoice total must be greater than zero.' });
          return;
        }
        const applyTax = Boolean(payload.applyTax);
        const taxMinor = applyTax
          ? Math.round((subtotalMinor * ctx.access.business.taxRateBps) / 10000)
          : 0;
        const totalMinor = subtotalMinor + taxMinor;
        const paidMinor = Math.min(
          totalMinor,
          toMinorUnits(
            parsed.data.paidMajor ??
              (typeof payload.paidAmountMajor === 'number' ? payload.paidAmountMajor : 0),
          ),
        );
        const status = paidMinor === 0 ? 'issued' : paidMinor >= totalMinor ? 'paid' : 'partial';
        const invNumber = `INV-${Date.now().toString().slice(-6)}`;
        const today = parsed.data.txDate || new Date().toISOString().slice(0, 10);

        const [invoice] = await db
          .insert(invoices)
          .values({
            businessId: ctx.access.business.id,
            customerId: parsed.data.customerId ?? null,
            customerName: custName,
            invoiceNumber: invNumber,
            subtotalMinor,
            discountMinor: 0,
            taxMinor,
            totalMinor,
            paidMinor,
            status,
            issueDate: today,
            dueDate: '',
            itemsJson: itemsMinor,
            notes: parsed.data.notes || 'Created via BolaKhata AI',
          })
          .returning();

        const posted = await postAtomicFinancialTransaction({
          businessId: ctx.access.business.id,
          branchId: ctx.access.membership.branchId,
          profileId: ctx.profile.id,
          txType: paidMinor < totalMinor ? 'credit_sale' : 'sale',
          customerId: parsed.data.customerId ?? null,
          customerName: custName,
          totalMinor,
          paidMinor,
          taxMinor,
          paymentMethod: parsed.data.paymentMethod || (payload.paymentMethod as string) || 'cash',
          notes: `Invoice ${invNumber}`,
          txDate: today,
          idempotencyKey: `ai-inv-${proposal.id}`,
          source: 'voice',
        });

        await db
          .update(aiProposals)
          .set({
            status: 'confirmed',
            confirmedTransactionId: posted.transaction.id,
            updatedAt: new Date(),
          })
          .where(eq(aiProposals.id, proposal.id));

        res.json({
          createdInvoice: invoice,
          actionSummary: `Bill ${invNumber} created for ${custName} (${ctx.access.business.currency} ${(totalMinor / 100).toFixed(2)}).`,
          navigateTo: 'billing',
          proposalId: proposal.id,
        });
        return;
      }

      // 6. Create Order intent
      if (intent === 'create_order') {
        const custName =
          (parsed.data.customerName || (payload.customerName as string) || 'Customer').trim();
        const rawItems = Array.isArray(payload.items)
          ? (payload.items as Array<{ name: string; quantity?: number; unitPriceMajor?: number }>)
          : [];
        const fallbackPrice =
          parsed.data.totalMajor ??
          (typeof payload.totalAmountMajor === 'number' ? payload.totalAmountMajor : 0);

        const normItems =
          rawItems.length > 0
            ? rawItems.map((it) => ({
                itemName: it.name,
                quantity: Math.max(1, Math.round(it.quantity ?? 1)),
                unitPriceMinor: toMinorUnits(it.unitPriceMajor ?? fallbackPrice),
              }))
            : [{ itemName: parsed.data.notes || 'Order Item', quantity: 1, unitPriceMinor: toMinorUnits(fallbackPrice) }];

        const totalMinor = normItems.reduce((s, it) => s + it.unitPriceMinor * it.quantity, 0);

        const createdOrder = await db.transaction(async (tx) => {
          const [ord] = await tx
            .insert(orders)
            .values({
              businessId: ctx.access.business.id,
              branchId: ctx.access.membership.branchId,
              orderNumber: `ORD-${Date.now().toString().slice(-6)}`,
              customerId: parsed.data.customerId ?? null,
              customerName: custName,
              totalMinor,
              paidMinor: 0,
              paymentStatus: 'unpaid',
              processingStatus: 'pending',
              deliveryStatus: 'pending',
              notes: parsed.data.notes || 'Created via BolaKhata AI',
              orderDate: new Date().toISOString().slice(0, 10),
            })
            .returning();

          await tx.insert(orderItems).values(
            normItems.map((it) => ({
              businessId: ctx.access.business.id,
              orderId: ord.id,
              itemName: it.itemName,
              quantity: it.quantity,
              unitPriceMinor: it.unitPriceMinor,
              lineTotalMinor: it.unitPriceMinor * it.quantity,
            })),
          );
          return ord;
        });

        await db
          .update(aiProposals)
          .set({ status: 'confirmed', updatedAt: new Date() })
          .where(eq(aiProposals.id, proposal.id));

        res.json({
          createdOrder,
          actionSummary: `Order ${createdOrder.orderNumber} created for ${custName}.`,
          navigateTo: 'orders',
          proposalId: proposal.id,
        });
        return;
      }

      // 7. Read-only AI inquiry intents (no financial posting)
      if (
        intent === 'find_customer_balance' ||
        intent === 'find_sales_summary' ||
        intent === 'find_expense_summary' ||
        intent === 'generate_report'
      ) {
        const snapshot = await getBusinessSnapshot(ctx.access.business.id);
        let answer = '';
        if (intent === 'find_customer_balance') {
          const targetName = (parsed.data.customerName || (payload.customerName as string) || '').toLowerCase();
          const matched = snapshot.customers.filter((c) => c.name.toLowerCase().includes(targetName));
          answer =
            matched.length > 0
              ? matched
                  .map(
                    (c) =>
                      `${c.name}: ${ctx.access.business.currency} ${(c.currentBalanceMinor / 100).toFixed(2)} due`,
                  )
                  .join(' · ')
              : 'No matching customer balance found.';
        } else if (intent === 'find_sales_summary') {
          const rev = (snapshot.accountBalances.sales_revenue ?? 0) / 100;
          answer = `Verified Sales Revenue: ${ctx.access.business.currency} ${rev.toFixed(2)} across ${snapshot.transactions.filter((t) => t.txType === 'sale' || t.txType === 'credit_sale').length} sales.`;
        } else {
          const exp = (snapshot.accountBalances.operating_expenses ?? 0) / 100;
          answer = `Verified Operating Expenses: ${ctx.access.business.currency} ${exp.toFixed(2)} across ${snapshot.expenses.length} expense entries.`;
        }

        await db
          .update(aiProposals)
          .set({ status: 'confirmed', updatedAt: new Date() })
          .where(eq(aiProposals.id, proposal.id));

        res.json({ queryAnswer: answer, proposalId: proposal.id });
        return;
      }

      // 8. Financial Ledger Intents (Sale, Credit, Payment, Expense, Purchase)
      const intentToTxType: Record<string, 'sale' | 'credit_sale' | 'payment_in' | 'expense' | 'purchase'> = {
        record_sale: 'sale',
        record_credit: 'credit_sale',
        record_payment: 'payment_in',
        record_expense: 'expense',
        record_purchase: 'purchase',
      };

      const mappedType = intentToTxType[intent] ?? 'sale';
      const totalMajor =
        parsed.data.totalMajor ??
        (typeof payload.totalAmountMajor === 'number' ? payload.totalAmountMajor : 0);
      const paidMajor =
        parsed.data.paidMajor ??
        (typeof payload.paidAmountMajor === 'number' ? payload.paidAmountMajor : totalMajor);

      if (totalMajor <= 0) {
        res.status(400).json({ error: 'Transaction amount must be greater than zero before posting.' });
        return;
      }

      const finalTxType =
        mappedType === 'sale' && paidMajor < totalMajor ? 'credit_sale' : mappedType;

      const posted = await postAtomicFinancialTransaction({
        businessId: ctx.access.business.id,
        branchId: ctx.access.membership.branchId,
        profileId: ctx.profile.id,
        txType: finalTxType,
        customerId: parsed.data.customerId ?? null,
        customerName: parsed.data.customerName ?? (payload.customerName as string | null) ?? null,
        supplierId: parsed.data.supplierId ?? null,
        supplierName: parsed.data.supplierName ?? (payload.supplierName as string | null) ?? null,
        totalMinor: toMinorUnits(totalMajor),
        paidMinor: toMinorUnits(Math.min(paidMajor, totalMajor)),
        paymentMethod: parsed.data.paymentMethod || (payload.paymentMethod as string) || 'cash',
        notes: parsed.data.notes || proposal.summaryText,
        txDate: parsed.data.txDate || new Date().toISOString().slice(0, 10),
        idempotencyKey: `ai-prop-${proposal.id}`,
        source: 'voice',
        expenseCategory: (payload.expenseCategory as string | null) ?? undefined,
      });

      await db
        .update(aiProposals)
        .set({
          status: 'confirmed',
          confirmedTransactionId: posted.transaction.id,
          updatedAt: new Date(),
        })
        .where(eq(aiProposals.id, proposal.id));

      claimedProposalId = null;
      res.json({ posted, proposalId: proposal.id });
    } catch (error) {
      if (claimedProposalId) {
        await db
          .update(aiProposals)
          .set({ status: 'pending_confirmation', updatedAt: new Date() })
          .where(eq(aiProposals.id, claimedProposalId))
          .catch(() => {});
      }
      console.error('Error confirming proposal:', error);
      const isValidationErr =
        error instanceof Error && error.message.startsWith('Amount must');
      res.status(isValidationErr ? 400 : 500).json({
        error: isValidationErr ? error.message : 'Failed to confirm and post AI proposal.',
      });
    }
  },
);

app.post(
  '/api/businesses/:businessId/ai/proposals/:proposalId/reject',
  requireAuth,
  async (req: AuthRequest, res) => {
    try {
      const ctx = await requireBusinessAccess(req, res);
      if (!ctx) return;
      if (!z.string().uuid().safeParse(req.params.proposalId).success) {
        res.status(400).json({ error: 'Invalid proposal ID.' });
        return;
      }
      await db
        .update(aiProposals)
        .set({ status: 'rejected', updatedAt: new Date() })
        .where(
          and(
            eq(aiProposals.id, req.params.proposalId),
            eq(aiProposals.businessId, ctx.access.business.id),
          ),
        );
      res.json({ ok: true });
    } catch (error) {
      console.error('Error rejecting proposal:', error);
      res.status(500).json({ error: 'Failed to discard proposal.' });
    }
  },
);

// Subscription Order / Inquiry to Team 9803800080 (Founder: Riyaz Chalise)
const SubscriptionInquirySchema = z.object({
  fullName: z.string().min(2).max(120),
  phoneNumber: z.string().min(7).max(30),
  planCode: z.enum(['pro_khata', 'business']).default('pro_khata'),
  message: z.string().max(500).default(''),
});

app.post(
  '/api/businesses/:businessId/subscriptions/inquire',
  requireAuth,
  async (req: AuthRequest, res) => {
    try {
      const ctx = await requireBusinessAccess(req, res);
      if (!ctx) return;
      const parsed = SubscriptionInquirySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Please provide your valid name and phone number.' });
        return;
      }

      const [inquiry] = await db
        .insert(subscriptionInquiries)
        .values({
          businessId: ctx.access.business.id,
          profileId: ctx.profile.id,
          fullName: parsed.data.fullName.trim(),
          phoneNumber: parsed.data.phoneNumber.trim(),
          planCode: parsed.data.planCode,
          businessName: ctx.access.business.name,
          message: parsed.data.message.trim(),
          contactTeamNumber: '9803800080',
          founderName: 'Riyaz Chalise',
          status: 'pending',
        })
        .returning();

      await db.insert(notifications).values({
        businessId: ctx.access.business.id,
        title: 'Subscription Upgrade Inquiry Submitted',
        message: `Order request for ${parsed.data.planCode === 'pro_khata' ? 'Pro Khata (NPR 199/mo)' : 'Business Scale'} sent to BolaKhata Team (9803800080 · Founder: Riyaz Chalise).`,
        severity: 'success',
      });

      await db.insert(auditLogs).values({
        businessId: ctx.access.business.id,
        actorProfileId: ctx.profile.id,
        action: 'subscription.inquiry_created',
        entityType: 'subscription_inquiry',
        entityId: inquiry.id,
        details: {
          planCode: parsed.data.planCode,
          phoneNumber: parsed.data.phoneNumber,
          teamContact: '9803800080',
        },
      });

      res.status(201).json({ inquiry });
    } catch (error) {
      console.error('Error submitting subscription inquiry:', error);
      res.status(500).json({ error: 'Failed to submit subscription inquiry.' });
    }
  },
);

// Business Data Export
app.get('/api/businesses/:businessId/export', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await requireBusinessAccess(req, res);
    if (!ctx) return;
    const snapshot = await getBusinessSnapshot(ctx.access.business.id);
    res.setHeader('Content-Disposition', `attachment; filename="bolkhata-${ctx.access.business.id.slice(0, 8)}.json"`);
    res.json({ exportedAt: new Date().toISOString(), ...snapshot });
  } catch (error) {
    console.error('Error exporting data:', error);
    res.status(500).json({ error: 'Failed to export business records.' });
  }
});

// Account deletion
app.delete('/api/me/account', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    await db.delete(profiles).where(eq(profiles.uid, uid));
    res.json({ ok: true });
  } catch (error) {
    console.error('Error deleting account:', error);
    res.status(500).json({ error: 'Failed to delete account.' });
  }
});

// ============================================================================
// FOUNDER ADMIN PANEL ROUTES (Server-side email verified via requireAdmin)
// ============================================================================

app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req, res) => {
  try {
    await seedDefaultSubscriptionPlans();
    const [
      allProfiles,
      allBusinesses,
      allInquiries,
      allPlans,
      allAuditLogs,
      txCountRows,
      voiceCountRows,
    ] = await Promise.all([
      db.select().from(profiles).orderBy(desc(profiles.createdAt)).limit(200),
      db.select().from(businesses).orderBy(desc(businesses.createdAt)).limit(200),
      db.select().from(subscriptionInquiries).orderBy(desc(subscriptionInquiries.createdAt)).limit(200),
      db.select().from(subscriptionPlans).orderBy(subscriptionPlans.priceNprMonthly),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(100),
      db.select({ count: sql<number>`count(*)::int` }).from(transactions),
      db.select({ count: sql<number>`count(*)::int` }).from(voiceSessions),
    ]);

    const profileMap = new Map(allProfiles.map((p) => [p.id, p]));
    const enrichedBusinesses = allBusinesses.map((b) => ({
      ...b,
      ownerEmail: profileMap.get(b.ownerProfileId)?.email ?? 'Unknown',
      ownerName: profileMap.get(b.ownerProfileId)?.fullName ?? '',
    }));

    const activeBusinessOwnerIds = new Set(allBusinesses.map((b) => b.ownerProfileId));

    res.json({
      stats: {
        totalRegisteredUsers: allProfiles.length,
        activeUsersWithBusiness: activeBusinessOwnerIds.size,
        totalBusinesses: allBusinesses.length,
        proSubscribers: allBusinesses.filter((b) => b.subscriptionTier === 'pro_khata').length,
        businessSubscribers: allBusinesses.filter((b) => b.subscriptionTier === 'business').length,
        pendingInquiries: allInquiries.filter((i) => i.status === 'pending').length,
        totalTransactions: txCountRows[0]?.count ?? 0,
        totalVoiceSessions: voiceCountRows[0]?.count ?? 0,
      },
      users: allProfiles.map((p) => ({
        ...p,
        businessCount: allBusinesses.filter((b) => b.ownerProfileId === p.id).length,
      })),
      businesses: enrichedBusinesses,
      inquiries: allInquiries,
      plans: allPlans,
      auditLogs: allAuditLogs,
    });
  } catch (error) {
    console.error('Error loading admin overview:', error);
    res.status(500).json({ error: 'Failed to load admin overview.' });
  }
});

app.patch('/api/admin/inquiries/:inquiryId', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    if (!z.string().uuid().safeParse(req.params.inquiryId).success) {
      res.status(400).json({ error: 'Invalid inquiry ID.' });
      return;
    }
    const schema = z.object({
      status: z.enum(['pending', 'contacted', 'activated']),
      activatePlan: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid inquiry status update.' });
      return;
    }

    const [inquiry] = await db
      .select()
      .from(subscriptionInquiries)
      .where(eq(subscriptionInquiries.id, req.params.inquiryId))
      .limit(1);

    if (!inquiry) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }

    await db.transaction(async (tx) => {
      await tx
        .update(subscriptionInquiries)
        .set({ status: parsed.data.status })
        .where(eq(subscriptionInquiries.id, inquiry.id));

      if (parsed.data.status === 'activated' || parsed.data.activatePlan) {
        const tier = inquiry.planCode === 'business' ? 'business' : 'pro_khata';
        await tx
          .update(businesses)
          .set({ subscriptionTier: tier, updatedAt: new Date() })
          .where(eq(businesses.id, inquiry.businessId));

        await tx
          .insert(subscriptions)
          .values({
            businessId: inquiry.businessId,
            planCode: tier,
            status: 'active',
          })
          .onConflictDoUpdate({
            target: subscriptions.businessId,
            set: { planCode: tier, status: 'active', updatedAt: new Date() },
          });

        await tx.insert(notifications).values({
          businessId: inquiry.businessId,
          title: 'Subscription Activated!',
          message: `Your ${tier === 'pro_khata' ? 'Pro Khata (NPR 199/mo)' : 'Business Scale'} plan is now active.`,
          severity: 'success',
        });
      }

      await tx.insert(auditLogs).values({
        businessId: inquiry.businessId,
        action: `admin.inquiry.${parsed.data.status}`,
        entityType: 'subscription_inquiry',
        entityId: inquiry.id,
        details: { adminEmail: req.user!.email, planCode: inquiry.planCode },
      });
    });

    res.json({ ok: true });
  } catch (error) {
    console.error('Error updating inquiry:', error);
    res.status(500).json({ error: 'Failed to update inquiry.' });
  }
});

app.patch(
  '/api/admin/businesses/:businessId/subscription',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    try {
      if (!z.string().uuid().safeParse(req.params.businessId).success) {
        res.status(400).json({ error: 'Invalid business ID.' });
        return;
      }
      const schema = z.object({
        subscriptionTier: z.enum(['free', 'pro_khata', 'business']),
        resetVoiceQuota: z.boolean().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid subscription update.' });
        return;
      }

      const [existingBiz] = await db
        .select({ id: businesses.id })
        .from(businesses)
        .where(eq(businesses.id, req.params.businessId))
        .limit(1);
      if (!existingBiz) {
        res.status(404).json({ error: 'Business not found.' });
        return;
      }

      await db.transaction(async (tx) => {
        await tx
          .update(businesses)
          .set({
            subscriptionTier: parsed.data.subscriptionTier,
            ...(parsed.data.resetVoiceQuota ? { aiVoiceUsedMonth: 0 } : {}),
            updatedAt: new Date(),
          })
          .where(eq(businesses.id, req.params.businessId));

        await tx
          .insert(subscriptions)
          .values({
            businessId: req.params.businessId,
            planCode: parsed.data.subscriptionTier,
            status: 'active',
          })
          .onConflictDoUpdate({
            target: subscriptions.businessId,
            set: {
              planCode: parsed.data.subscriptionTier,
              status: 'active',
              updatedAt: new Date(),
            },
          });

        await tx.insert(auditLogs).values({
          businessId: req.params.businessId,
          action: 'admin.subscription.updated',
          entityType: 'business',
          entityId: req.params.businessId,
          details: {
            adminEmail: req.user!.email,
            tier: parsed.data.subscriptionTier,
            resetVoiceQuota: Boolean(parsed.data.resetVoiceQuota),
          },
        });
      });

      res.json({ ok: true });
    } catch (error) {
      console.error('Error updating business subscription:', error);
      res.status(500).json({ error: 'Failed to update subscription tier.' });
    }
  },
);

app.patch('/api/admin/plans/:planId', requireAuth, requireAdmin, async (req, res) => {
  try {
    if (!z.string().uuid().safeParse(req.params.planId).success) {
      res.status(400).json({ error: 'Invalid plan ID.' });
      return;
    }
    const schema = z.object({
      priceNprMonthly: z.number().int().min(0).max(100000),
      voiceMonthlyLimit: z.number().int().min(0).max(1000000),
      branchLimit: z.number().int().min(1).max(500),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid plan parameters.' });
      return;
    }

    const updated = await db
      .update(subscriptionPlans)
      .set(parsed.data)
      .where(eq(subscriptionPlans.id, req.params.planId))
      .returning({ id: subscriptionPlans.id });

    if (updated.length === 0) {
      res.status(404).json({ error: 'Subscription plan not found.' });
      return;
    }

    res.json({ ok: true });
  } catch (error) {
    console.error('Error updating plan:', error);
    res.status(500).json({ error: 'Failed to update subscription plan.' });
  }
});

async function startServer() {
  const PORT = 3000;
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.join(distPath, 'index.html');
    const rawIndexHtml = fs.existsSync(indexHtmlPath)
      ? fs.readFileSync(indexHtmlPath, 'utf-8')
      : '';
    app.use(express.static(distPath, { index: false }));
    app.get('*', (req, res) => {
      if (!rawIndexHtml) {
        res.sendFile(indexHtmlPath);
        return;
      }
      const baseUrl = resolvePublicBaseUrl(req);
      const safePath = req.path.startsWith('/') ? req.path : '/';
      const canonical = escapeAttr(`${baseUrl}${safePath}`);
      const ogImage = escapeAttr(`${baseUrl}/bolkhata-logo.svg`);
      const canonicalTags = [
        `<link id="canonical-link" rel="canonical" href="${canonical}" />`,
        `<link id="hreflang-en" rel="alternate" hreflang="en" href="${canonical}" />`,
        `<link id="hreflang-ne" rel="alternate" hreflang="ne" href="${canonical}?lang=ne" />`,
        `<link id="hreflang-default" rel="alternate" hreflang="x-default" href="${canonical}" />`,
      ].join('\n    ');
      const hydrated = rawIndexHtml
        .replace('<!--SEO_CANONICAL_LINKS-->', canonicalTags)
        .replace('<!--SEO_OG_URL-->', `<meta id="og-url" property="og:url" content="${canonical}" />`)
        .replaceAll(
          'content="/src/assets/images/bolkhata_brand_logo_1797151824532.jpg"',
          `content="${ogImage}"`,
        );
      res.type('text/html').send(hydrated);
    });
  }

  // Safe JSON parse / unexpected error handler (no stack trace leaks)
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    if (res.headersSent) {
      next(err);
      return;
    }
    console.error('Unhandled server error:', err);
    res.status(500).json({ error: 'Unexpected server error.' });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BolaKhata full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
