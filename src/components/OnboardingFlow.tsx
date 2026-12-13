import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  BookCheck,
  BookOpen,
  Briefcase,
  Building2,
  Check,
  ChevronDown,
  ChevronLeft,
  Factory,
  Globe2,
  Home,
  Mic,
  Minus,
  PackageCheck,
  Phone,
  Receipt,
  ShieldCheck,
  Store,
  Utensils,
  Users,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import { BolKhataLogo } from './BolKhataLogo';
import { PWAInstallButton } from './PWAInstallButton';
import type { AppMode } from '../types/individual';

const DEMO_SCENARIOS = [
  {
    id: 'romanized',
    label: 'Romanized',
    utterance: '"Ram le 500 ko saman lagyo, 200 tiryo."',
    language: 'Romanized Nepali',
    intent: 'Credit Sale (Partial)',
    customer: 'Ram Bahadur',
    lines: [
      { account: 'Cash in Hand (Asset)', debit: 'NPR 200.00', credit: '—' },
      { account: 'Accounts Receivable · Ram', debit: 'NPR 300.00', credit: '—' },
      { account: 'Sales Revenue', debit: '—', credit: 'NPR 500.00' },
    ],
  },
  {
    id: 'nepali',
    label: 'नेपाली',
    utterance: '"बिजुली बिल १५०० नगद तिर्यो।"',
    language: 'Nepali (Devanagari)',
    intent: 'Operating Expense',
    customer: 'Utilities · Cash',
    lines: [
      { account: 'Operating Expenses · Utilities', debit: 'NPR 1,500.00', credit: '—' },
      { account: 'Cash in Hand (Asset)', debit: '—', credit: 'NPR 1,500.00' },
    ],
  },
  {
    id: 'english',
    label: 'English',
    utterance: '"Create a bill for Sita 2 Rice at 250 with VAT."',
    language: 'English',
    intent: 'VAT Invoice & Sale',
    customer: 'Sita Sharma',
    lines: [
      { account: 'Cash / Receivable · Sita', debit: 'NPR 565.00', credit: '—' },
      { account: 'Sales Revenue', debit: '—', credit: 'NPR 500.00' },
      { account: 'VAT Payable (13%)', debit: '—', credit: 'NPR 65.00' },
    ],
  },
];

const CAPABILITIES = [
  {
    num: '01',
    title: 'Multilingual Voice-to-Ledger',
    desc: 'Speak in Nepali, English, or Romanized Nepali. AI drafts a structured preview with entity matching and awaits your confirmation.',
    icon: Mic,
  },
  {
    num: '02',
    title: 'Balanced Double-Entry Core',
    desc: 'Every sale, credit entry, expense, and payment posts in integer minor units where total debits always equal total credits.',
    icon: BookCheck,
  },
  {
    num: '03',
    title: 'Offline IndexedDB Queue',
    desc: 'Record transactions during power or network outages and reconcile safely with unique idempotency keys once reconnected.',
    icon: WifiOff,
  },
  {
    num: '04',
    title: 'VAT Billing, Stock & Khata',
    desc: 'Issue printable VAT bills, track low-stock thresholds, manage suppliers, and send payment reminders from one workspace.',
    icon: Receipt,
  },
];

const PLAN_MATRIX = [
  {
    feature: 'Monthly Price',
    free: 'NPR 0 / month',
    pro: 'NPR 199 / month',
    scale: 'NPR 499 / month',
  },
  {
    feature: 'AI Voice & Receipt OCR',
    free: '5 entries / month',
    pro: '500 entries / month',
    scale: '2,500 entries / month',
  },
  {
    feature: 'Manual Double-Entry Ledger & Khata',
    free: 'Unlimited',
    pro: 'Unlimited',
    scale: 'Unlimited',
  },
  {
    feature: 'Customers, Suppliers & VAT Billing',
    free: 'Unlimited',
    pro: 'Unlimited',
    scale: 'Unlimited',
  },
  {
    feature: 'Branches & Team Staff',
    free: '1 branch',
    pro: 'Up to 3 branches',
    scale: 'Up to 15 branches',
  },
  {
    feature: 'Offline Sync & JSON/CSV Export',
    free: 'Included',
    pro: 'Included',
    scale: 'Included + Priority Desk',
  },
];

const HOW_TO_STEPS = [
  {
    step: '01',
    title: 'Speak, type, or scan a receipt',
    body: 'Say a command like "Ram le 500 ko saman lagyo, 200 tiryo" or "Create a bill for Sita 2 Rice at 250 with VAT", or capture a paper receipt photo.',
  },
  {
    step: '02',
    title: 'Review the double-entry preview and entity match',
    body: 'BolaKhata detects the language, matches your existing customer, supplier, or product, and displays exact balanced debits and credits (Cash Dr 200, Receivable Dr 300, Sales Revenue Cr 500).',
  },
  {
    step: '03',
    title: 'Confirm to post to the immutable ledger',
    body: 'Nothing changes silently. Once the owner approves, BolaKhata posts the balanced journal entry, updates khata balances, adjusts inventory, and writes an audit trail record.',
  },
];

type ComparisonSupport = 'yes' | 'partial' | 'no' | string;

const COMPARISON_ROWS: Array<{
  feature: string;
  bolkhata: ComparisonSupport;
  khataApps: ComparisonSupport;
  tally: ComparisonSupport;
  xero: ComparisonSupport;
}> = [
  {
    feature: 'Nepali & Romanized Voice Entry',
    bolkhata: 'yes',
    khataApps: 'no',
    tally: 'no',
    xero: 'no',
  },
  {
    feature: 'Balanced Double-Entry Ledger',
    bolkhata: 'yes',
    khataApps: 'no',
    tally: 'yes',
    xero: 'yes',
  },
  {
    feature: '13% Nepal VAT Billing & Printable Bills',
    bolkhata: 'yes',
    khataApps: 'partial',
    tally: 'yes',
    xero: 'partial',
  },
  {
    feature: 'Works Offline (IndexedDB Queue)',
    bolkhata: 'yes',
    khataApps: 'partial',
    tally: 'yes',
    xero: 'no',
  },
  {
    feature: 'Owner Approval Before AI Posting',
    bolkhata: 'yes',
    khataApps: 'no',
    tally: 'no',
    xero: 'partial',
  },
  {
    feature: 'Browser & Mobile Ready (No Install)',
    bolkhata: 'yes',
    khataApps: 'yes',
    tally: 'no',
    xero: 'yes',
  },
  {
    feature: 'Starting Price (Nepal)',
    bolkhata: 'NPR 0 / mo',
    khataApps: 'NPR 0 / mo',
    tally: 'Paid License',
    xero: 'USD Plans',
  },
];

const GUIDES = [
  {
    id: 'guide-accounting-nepal',
    kicker: 'Guide · Best Accounting Software Nepal',
    title: 'Choosing Accounting Software for Kirana & SMEs in Nepal',
    summary:
      'Small shops outgrow paper notebooks once credit sales, supplier payables, and VAT invoices mix together. Look for three fundamentals: double-entry accuracy, offline reliability during outages, and fast entry that staff actually use daily.',
    points: [
      'Avoid single-entry apps if you need Profit & Loss or Trial Balance reports.',
      'Check offline behavior: IndexedDB queues with idempotency keys prevent duplicate bills.',
      'Prioritize bilingual workflows (English + Nepali) so cashiers record sales without errors.',
    ],
  },
  {
    id: 'guide-vat-billing',
    kicker: 'Guide · VAT Billing Software Nepal',
    title: 'Issuing 13% VAT Invoices & Tracking Partial Payments',
    summary:
      'BolaKhata defaults to Nepal’s configurable 13% VAT rate and separates subtotal, discount, tax, total, and paid amounts on every invoice. Unpaid balances automatically move into the customer’s credit khata.',
    points: [
      'Create itemized VAT bills manually or via voice commands like "2 Rice at 250 with VAT".',
      'Print clean receipts directly from the browser for counter handoffs.',
      'Every issued invoice posts straight to the double-entry journal — no duplicate typing.',
    ],
  },
  {
    id: 'guide-khata-app',
    kicker: 'Guide · Digital Khata Book App',
    title: 'Moving Paper Udharo Khata to a Voice-Powered Digital Ledger',
    summary:
      'Traditional udharo notebooks get misplaced and make follow-ups awkward. With BolaKhata, say who took goods and how much they paid now — remaining credit updates instantly with reminder logs.',
    points: [
      'Track both customer receivables (leni) and supplier payables (deni) separately.',
      'Use natural Romanized Nepali commands without switching keyboards.',
      'Export full business records in JSON or CSV anytime for accountants or audits.',
    ],
  },
];

const FAQS = [
  {
    q: 'How does BolaKhata record credit khata transactions by voice?',
    a: "When a business owner speaks or types a phrase such as 'Ram le 500 ko saman lagyo, 200 tiryo', BolaKhata transcribes the speech, detects the language, matches the customer, generates a balanced double-entry preview (NPR 200 Cash debit, NPR 300 Receivable debit, NPR 500 Sales Revenue credit), and posts only after explicit owner confirmation.",
  },
  {
    q: 'How much does BolaKhata cost in Nepal?',
    a: 'BolaKhata offers a Free Khata plan at NPR 0/month for unlimited manual accounting, credit khata, VAT billing, and offline sync with 5 AI voice entries per day. Pro Khata with 500 AI Voice entries/month, receipt scanning, and inventory costs NPR 199/month. Business Scale costs NPR 499/month. Upgrade inside Settings or contact team 9803800080 (Founder: Riyaz Chalise).',
  },
  {
    q: 'Does BolaKhata AI ever modify financial records without permission?',
    a: "No. BolaKhata's AI engine is strictly separated from the double-entry financial engine. Every AI interpretation creates a pending proposal that displays debits, credits, and customer matches for explicit user confirmation before posting.",
  },
  {
    q: 'Does BolaKhata work offline when internet drops?',
    a: 'Yes. BolaKhata saves offline manual transactions locally in IndexedDB with unique idempotency operation IDs and synchronizes them safely once internet connectivity resumes.',
  },
  {
    q: 'What makes BolaKhata different from Tally, Lekhapal, Xero, or basic khata apps?',
    a: 'Unlike basic single-entry khata apps, BolaKhata uses a balanced double-entry ledger with audit logs and VAT invoices. Unlike desktop-heavy tools like Tally or expensive global suites like Xero, BolaKhata runs in the browser, works offline, starts free in Nepal, and accepts natural Nepali, English, and Romanized voice commands.',
  },
  {
    q: 'Can BolaKhata generate 13% VAT bills and printable receipts?',
    a: 'Yes. You can configure tax rates (13% VAT default in Nepal), create itemized bills with discounts and paid amounts, print receipts directly from the browser, and automatically post each invoice to the double-entry ledger.',
  },
  {
    q: 'Which types of businesses can use BolaKhata?',
    a: 'Kirana and grocery shops, retail counters, restaurants and cafes, wholesalers and distributors, home businesses, freelancers, service providers, and small manufacturers across Nepal and globally.',
  },
];

const SECTION_PATH_MAP: Record<string, string> = {
  '/features': 'capabilities',
  '/pricing': 'pricing',
  '/compare': 'compare',
  '/guides': 'guides',
  '/about': 'about',
};

function renderComparisonCell(value: ComparisonSupport, emphasized = false) {
  if (value === 'yes') {
    return (
      <span className="inline-flex items-center justify-center gap-1 font-semibold text-[#10B981]">
        <Check className="w-4 h-4" aria-hidden="true" />
        <span className="sr-only">Supported</span>
      </span>
    );
  }
  if (value === 'partial') {
    return (
      <span className="inline-flex items-center justify-center gap-1 text-slate-500 text-xs font-medium">
        <Minus className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Partial</span>
      </span>
    );
  }
  if (value === 'no') {
    return (
      <span className="inline-flex items-center justify-center text-slate-300">
        <X className="w-4 h-4" aria-hidden="true" />
        <span className="sr-only">Not included</span>
      </span>
    );
  }
  return (
    <span
      className={`font-mono-tabular text-xs ${
        emphasized ? 'font-bold text-[#14243A]' : 'text-slate-600'
      }`}
    >
      {value}
    </span>
  );
}

const BUSINESS_TYPES = [
  { id: 'kirana', label: 'Kirana & Grocery', icon: Store },
  { id: 'retail', label: 'Retail Shop', icon: PackageCheck },
  { id: 'restaurant', label: 'Restaurant & Cafe', icon: Utensils },
  { id: 'wholesale', label: 'Wholesale & Distributor', icon: Building2 },
  { id: 'home_business', label: 'Home Business', icon: Home },
  { id: 'freelancer', label: 'Freelancer', icon: Briefcase },
  { id: 'service', label: 'Service Provider', icon: Wrench },
  { id: 'manufacturing', label: 'Small Manufacturing', icon: Factory },
];

interface AuthScreenProps {
  onSignIn: () => Promise<void>;
  signingIn: boolean;
  authError: string | null;
  selectedMode?: AppMode | null;
  onSelectMode?: (mode: AppMode) => void;
}

export const AuthLandingScreen: React.FC<AuthScreenProps> = ({
  onSignIn,
  signingIn,
  authError,
  selectedMode,
  onSelectMode,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [stage, setStage] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    const stageTimer = setInterval(() => {
      setStage((prev) => ((prev + 1) % 3) as 0 | 1 | 2);
    }, 2200);
    return () => clearInterval(stageTimer);
  }, []);

  useEffect(() => {
    const scenarioTimer = setInterval(() => {
      setScenarioIdx((prev) => (prev + 1) % DEMO_SCENARIOS.length);
    }, 6600);
    return () => clearInterval(scenarioTimer);
  }, []);

  // Sync canonical URL, og:url, and deep-link scroll for SEO section routes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const cleanUrl = `${window.location.origin}${window.location.pathname}`;
    const canonical = document.getElementById('canonical-link');
    if (canonical) canonical.setAttribute('href', cleanUrl);
    const ogUrl = document.getElementById('og-url');
    if (ogUrl) ogUrl.setAttribute('content', cleanUrl);

    const sectionId = SECTION_PATH_MAP[window.location.pathname.toLowerCase()];
    if (sectionId) {
      const target = document.getElementById(sectionId);
      if (target) {
        requestAnimationFrame(() => target.scrollIntoView({ behavior: 'smooth' }));
      }
    }
  }, []);

  const current = DEMO_SCENARIOS[scenarioIdx];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#172033] flex flex-col">
      {/* Top Bar Contract: Brand — 4 concise links — 1 primary CTA */}
      <header className="w-full border-b border-[#E2E8F0] bg-white sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          <BolKhataLogo />
          <nav
            aria-label="Landing navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#capabilities"
              className="hover:text-[#14243A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#compare"
              className="hover:text-[#14243A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Compare
            </a>
            <a
              href="#pricing"
              className="hover:text-[#14243A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <a
              href="#guides"
              className="hover:text-[#14243A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Guides
            </a>
          </nav>
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#14243A] rounded-lg hover:bg-[#1E3352] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {signingIn ? 'Connecting...' : 'Sign In'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Split Section */}
        <section className="max-w-7xl w-full mx-auto px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 flex flex-col justify-between space-y-6"
          >
            <div className="space-y-5">
              <div className="text-xs font-medium text-slate-500 flex items-center gap-2">
                <span>AI Business Operating System</span>
                <span aria-hidden="true">·</span>
                <span>Nepal & Global Enterprises</span>
              </div>

              <h1
                className="font-display text-4xl sm:text-5xl font-extrabold text-[#14243A] leading-[1.08] tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                Your Business. Your Voice.
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                Speak naturally in Nepali, English, or Romanized Nepali to issue VAT bills, update
                credit khata, add customers, and log expenses. Every AI action presents a balanced
                double-entry preview for your confirmation before posting.
              </p>

              {authError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700"
                >
                  {authError}
                </div>
              )}

              {onSelectMode && (
                <div className="space-y-2 pt-1 max-w-md">
                  <div className="text-xs font-semibold text-[#14243A]">
                    What are you managing?
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="Choose finance mode"
                    className="grid grid-cols-2 gap-2.5"
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={selectedMode === 'business'}
                      onClick={() => onSelectMode('business')}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                        selectedMode === 'business'
                          ? 'border-[#14243A] bg-[#14243A] text-white'
                          : 'border-[#E2E8F0] bg-white text-[#14243A] hover:border-slate-300'
                      }`}
                    >
                      <Building2
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          selectedMode === 'business' ? 'text-[#10B981]' : 'text-slate-500'
                        }`}
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-bold leading-tight">Business</span>
                        <span
                          className={`block text-[11px] mt-0.5 leading-tight ${
                            selectedMode === 'business' ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          Shop, VAT &amp; Khata
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={selectedMode === 'individual'}
                      onClick={() => onSelectMode('individual')}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                        selectedMode === 'individual'
                          ? 'border-[#10B981] bg-[#10B981] text-white'
                          : 'border-[#E2E8F0] bg-white text-[#14243A] hover:border-[#10B981]/60'
                      }`}
                    >
                      <Users
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          selectedMode === 'individual' ? 'text-white' : 'text-[#10B981]'
                        }`}
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-bold leading-tight">Individual</span>
                        <span
                          className={`block text-[11px] mt-0.5 leading-tight ${
                            selectedMode === 'individual' ? 'text-emerald-50' : 'text-slate-500'
                          }`}
                        >
                          Personal &amp; Udharo
                        </span>
                      </span>
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={signingIn}
                  className="inline-flex items-center gap-2.5 px-6 py-3 bg-[#10B981] hover:bg-[#0EA572] text-white font-semibold text-sm rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                >
                  <span>
                    {signingIn
                      ? 'Signing in with Google...'
                      : selectedMode === 'individual'
                        ? 'Start Individual Free with Google'
                        : selectedMode === 'business'
                          ? 'Start Business Free with Google'
                          : 'Start Free with Google'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="#pricing"
                  className="px-4 py-3 text-sm font-semibold text-[#14243A] border border-[#E2E8F0] bg-white hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  Compare Plans
                </a>
              </div>
            </div>

            <div className="pt-6 border-t border-[#E2E8F0] grid grid-cols-3 gap-6">
              <div>
                <div className="font-mono-tabular text-xl font-bold text-[#14243A]">NPR 0</div>
                <div className="text-xs text-slate-500 mt-0.5">Free manual khata forever</div>
              </div>
              <div>
                <div className="font-mono-tabular text-xl font-bold text-[#10B981]">NPR 199/mo</div>
                <div className="text-xs text-slate-500 mt-0.5">Pro Khata AI Voice & Billing</div>
              </div>
              <div>
                <div className="font-mono-tabular text-xl font-bold text-[#14243A]">9803800080</div>
                <div className="text-xs text-slate-500 mt-0.5">Activation · Riyaz Chalise</div>
              </div>
            </div>
          </motion.div>

          {/* Right Interactive Animated Pipeline Preview */}
          <motion.div
            id="voice-engine"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-col justify-between space-y-5"
          >
            <div className="flex items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
              <div>
                <div className="text-xs font-medium text-slate-500">Live Voice-to-Ledger Engine</div>
                <div className="font-display text-base font-bold text-[#14243A] mt-0.5">
                  Interactive Accounting Preview
                </div>
              </div>
              <div className="flex items-center gap-1 p-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg relative">
                {DEMO_SCENARIOS.map((sc, idx) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      setScenarioIdx(idx);
                      setStage(0);
                    }}
                    className={`relative z-10 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      scenarioIdx === idx
                        ? 'text-white'
                        : 'text-slate-600 hover:text-[#14243A]'
                    }`}
                  >
                    {scenarioIdx === idx && (
                      <motion.span
                        layoutId="hero-scenario-tab"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 bg-[#14243A] rounded-md -z-10"
                      />
                    )}
                    {sc.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[#14243A] text-white rounded-lg p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#10B981]/20 border border-[#10B981]/40 flex items-center justify-center">
                    <Mic className="w-4 h-4 text-[#10B981]" />
                  </div>
                  <span className="text-xs text-slate-300 font-medium">{current.language}</span>
                </div>
                <div className="flex items-end gap-1 h-5" aria-hidden="true">
                  {[0.5, 1, 0.7, 0.9, 0.4, 0.85, 0.6].map((h, i) => (
                    <motion.span
                      key={i}
                      className="w-1 bg-[#10B981] rounded-full"
                      animate={
                        prefersReducedMotion
                          ? { height: `${Math.round(h * 16)}px` }
                          : {
                              height: [
                                `${Math.round(h * 8)}px`,
                                `${Math.round(h * 18)}px`,
                                `${Math.round(h * 8)}px`,
                              ],
                            }
                      }
                      transition={{
                        repeat: Infinity,
                        duration: 1.1,
                        delay: i * 0.1,
                        ease: 'easeInOut',
                      }}
                    />
                  ))}
                </div>
              </div>

              <AnimatePresence mode="wait">
                <motion.p
                  key={current.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="font-display text-lg font-semibold text-white"
                >
                  {current.utterance}
                </motion.p>
              </AnimatePresence>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs">
              {[
                { step: '01. Speech & Intent', val: current.intent },
                { step: '02. Entity Match', val: current.customer },
                { step: '03. Owner Approval', val: 'Balanced Double-Entry' },
              ].map((item, idx) => {
                const active = stage === idx;
                const completed = stage > idx;
                return (
                  <motion.div
                    key={item.step}
                    animate={
                      prefersReducedMotion
                        ? undefined
                        : { y: active ? -2 : 0, opacity: stage >= idx ? 1 : 0.72 }
                    }
                    transition={{ duration: 0.2 }}
                    className={`p-3 rounded-lg border transition-colors ${
                      active || completed
                        ? 'border-[#10B981]/70 bg-[#10B981]/5'
                        : 'border-[#E2E8F0] bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="font-medium text-slate-500 flex items-center justify-between gap-1">
                      <span>{item.step}</span>
                      {completed && <Check className="w-3 h-3 text-[#10B981] shrink-0" />}
                    </div>
                    <div className="font-semibold text-[#14243A] mt-1 truncate">{item.val}</div>
                  </motion.div>
                );
              })}
            </div>

            <div id="accounting" className="border border-[#E2E8F0] rounded-lg overflow-hidden">
              <div className="bg-[#F8FAFC] px-4 py-2.5 border-b border-[#E2E8F0] flex items-center justify-between text-xs font-medium text-slate-600">
                <span>Proposed Journal Entry</span>
                <span className="text-[#10B981] font-semibold flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Debits = Credits Verified
                </span>
              </div>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-slate-500">
                    <th className="text-left font-medium px-4 py-2">Account</th>
                    <th className="text-right font-medium px-4 py-2">Debit</th>
                    <th className="text-right font-medium px-4 py-2">Credit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {current.lines.map((line, lineIdx) => (
                    <motion.tr
                      key={`${current.id}-${line.account}`}
                      initial={prefersReducedMotion ? false : { opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.22, delay: lineIdx * 0.05 }}
                      className="bg-white"
                    >
                      <td className="px-4 py-2.5 font-medium text-[#172033]">{line.account}</td>
                      <td className="px-4 py-2.5 text-right font-mono-tabular text-[#172033]">
                        {line.debit}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-tabular text-[#172033]">
                        {line.credit}
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
          </motion.div>
        </section>

        {/* Animated Architecture Flow Graphic */}
        <section className="border-t border-[#E2E8F0] bg-[#14243A] text-white py-10 px-6 overflow-hidden">
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5 space-y-2">
              <div className="text-xs font-medium text-[#10B981]">
                Zero-Silent-Edit Pipeline
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white text-balance">
                From Spoken Voice to Balanced Double-Entry Ledger
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Every voice call, chat prompt, or receipt photo passes through strict entity
                matching and owner confirmation before writing immutable double-entry ledger rows.
              </p>
            </div>

            <div className="lg:col-span-7">
              <svg
                viewBox="0 0 680 130"
                className="w-full h-auto"
                role="img"
                aria-label="BolaKhata animated voice to double-entry pipeline diagram"
              >
                <defs>
                  <linearGradient id="bkLineGrad" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#10B981" stopOpacity="0.35" />
                    <stop offset="50%" stopColor="#10B981" stopOpacity="1" />
                    <stop offset="100%" stopColor="#10B981" stopOpacity="0.35" />
                  </linearGradient>
                </defs>

                {/* Base Connector Track */}
                <line
                  x1="75"
                  y1="52"
                  x2="605"
                  y2="52"
                  stroke="#334155"
                  strokeWidth="2.5"
                  strokeDasharray="6 6"
                />

                {/* Animated Signal Line */}
                {!prefersReducedMotion && (
                  <motion.line
                    x1="75"
                    y1="52"
                    x2="605"
                    y2="52"
                    stroke="url(#bkLineGrad)"
                    strokeWidth="3"
                    strokeDasharray="48 480"
                    animate={{ strokeDashoffset: [0, -528] }}
                    transition={{ repeat: Infinity, duration: 2.8, ease: 'linear' }}
                  />
                )}

                {[
                  { x: 75, num: '01', title: 'Voice / Chat', sub: 'Nepali & English', active: stage === 0 },
                  { x: 250, num: '02', title: 'Entity Match', sub: 'Customer & Item', active: stage === 1 },
                  { x: 425, num: '03', title: 'Owner Review', sub: 'Confirm Preview', active: stage === 2 },
                  { x: 605, num: '04', title: 'Double-Entry', sub: 'Audit Balanced', active: stage === 2 },
                ].map((node) => (
                  <g key={node.num} transform={`translate(${node.x}, 52)`}>
                    <rect
                      x="-58"
                      y="-30"
                      width="116"
                      height="60"
                      rx="12"
                      fill={node.active ? '#1E3352' : '#0F1C2E'}
                      stroke={node.active ? '#10B981' : '#334155'}
                      strokeWidth={node.active ? '2' : '1.2'}
                    />
                    <text
                      x="0"
                      y="-8"
                      textAnchor="middle"
                      fill="#10B981"
                      fontSize="10"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {node.num}
                    </text>
                    <text
                      x="0"
                      y="9"
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="12"
                      fontWeight="700"
                      fontFamily="Plus Jakarta Sans, sans-serif"
                    >
                      {node.title}
                    </text>
                    <text
                      x="0"
                      y="23"
                      textAnchor="middle"
                      fill="#94A3B8"
                      fontSize="9.5"
                      fontFamily="DM Sans, sans-serif"
                    >
                      {node.sub}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
          </div>
        </section>

        {/* 4-Column Capability Strip */}
        <section id="capabilities" className="border-t border-[#E2E8F0] bg-white py-14 px-6">
          <div className="max-w-7xl mx-auto space-y-8">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#14243A]">
                Engineered for Daily Storefront Speed & Audit Accuracy
              </h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Built as a modular business operating system combining natural voice workflows with
                immutable double-entry accounting.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {CAPABILITIES.map((cap, idx) => {
                const Icon = cap.icon;
                return (
                  <motion.div
                    key={cap.num}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, delay: idx * 0.05 }}
                    whileHover={prefersReducedMotion ? undefined : { y: -3 }}
                    className="border border-[#E2E8F0] rounded-xl p-5 bg-[#F8FAFC]/60 hover:bg-white hover:border-slate-300 transition-colors space-y-3"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500 font-mono-tabular">
                      <span>{cap.num}</span>
                      <div className="w-8 h-8 rounded-lg bg-[#14243A] text-white flex items-center justify-center">
                        <Icon className="w-4 h-4 text-[#10B981]" />
                      </div>
                    </div>
                    <h3 className="font-display text-base font-bold text-[#14243A]">{cap.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{cap.desc}</p>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>

        {/* How-To Section (AEO Featured Snippet Structure) */}
        <section id="how-it-works" className="border-t border-[#E2E8F0] bg-[#F8FAFC] py-14 px-6">
          <div className="max-w-7xl mx-auto space-y-8">
            <div className="max-w-2xl">
              <div className="text-xs font-semibold text-[#10B981]">How It Works</div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#14243A] mt-1">
                How do I record a sale or VAT bill by voice in BolaKhata?
              </h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Three verified steps keep storefront entry fast while protecting accounting accuracy.
              </p>
            </div>

            <ol className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {HOW_TO_STEPS.map((item) => (
                <li
                  key={item.step}
                  className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-2.5"
                >
                  <div className="font-mono-tabular text-xs font-bold text-[#10B981]">
                    Step {item.step}
                  </div>
                  <h3 className="font-display text-base font-bold text-[#14243A]">{item.title}</h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{item.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Factual Competitor Comparison (GEO & Positioning) */}
        <section id="compare" className="border-t border-[#E2E8F0] bg-white py-14 px-6">
          <div className="max-w-7xl mx-auto space-y-6">
            <div className="max-w-3xl">
              <div className="text-xs font-semibold text-[#10B981]">Software Comparison</div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#14243A] mt-1">
                How does BolaKhata compare to Tally, Lekhapal, Xero &amp; basic Khata apps?
              </h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Built specifically for Nepali and small-business workflows that need voice speed,
                13% VAT billing, offline reliability, and real double-entry books without high
                licensing costs.
              </p>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#14243A]">
                    <th className="text-left font-semibold px-5 py-4">Capability</th>
                    <th className="text-center font-bold px-5 py-4 bg-[#10B981]/10 text-[#14243A]">
                      BolaKhata
                    </th>
                    <th className="text-center font-semibold px-5 py-4 text-slate-600">
                      Basic Khata Apps
                    </th>
                    <th className="text-center font-semibold px-5 py-4 text-slate-600">
                      Desktop (e.g. Tally)
                    </th>
                    <th className="text-center font-semibold px-5 py-4 text-slate-600">
                      Global Cloud (e.g. Xero)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.feature}>
                      <td className="px-5 py-3.5 font-medium text-[#172033]">{row.feature}</td>
                      <td className="px-5 py-3.5 text-center bg-[#10B981]/5">
                        {renderComparisonCell(row.bolkhata, true)}
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        {renderComparisonCell(row.khataApps)}
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        {renderComparisonCell(row.tally)}
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        {renderComparisonCell(row.xero)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-slate-500">
              Comparison reflects standard entry tiers and general platform capabilities as of
              2026; third-party trademarks belong to their respective owners.
            </p>
          </div>
        </section>

        {/* Structured Pricing Comparison Matrix */}
        <section id="pricing" className="border-t border-[#E2E8F0] bg-[#F8FAFC] py-14 px-6">
          <div className="max-w-7xl mx-auto space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#14243A]">
                  Transparent Plans for Every Stage
                </h2>
                <p className="text-sm text-slate-600 mt-1.5">
                  Start free at NPR 0. Upgrade to Pro Khata at NPR 199/month via team 9803800080.
                </p>
              </div>
              <button
                type="button"
                onClick={onSignIn}
                disabled={signingIn}
                className="px-5 py-2.5 bg-[#14243A] hover:bg-[#1E3352] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Create Free Workspace
              </button>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#14243A]">
                    <th className="text-left font-semibold px-6 py-4">Capability / Limit</th>
                    <th className="text-left font-semibold px-6 py-4">
                      Free Khata
                      <div className="text-xs font-normal text-slate-500 mt-0.5">
                        For solo counters
                      </div>
                    </th>
                    <th className="text-left font-semibold px-6 py-4 bg-[#10B981]/5">
                      Pro Khata
                      <div className="text-xs font-normal text-[#10B981] mt-0.5">
                        Full Voice AI & Billing
                      </div>
                    </th>
                    <th className="text-left font-semibold px-6 py-4">
                      Business Scale
                      <div className="text-xs font-normal text-slate-500 mt-0.5">
                        For multi-branch teams
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {PLAN_MATRIX.map((row) => (
                    <tr key={row.feature}>
                      <td className="px-6 py-3.5 font-medium text-[#172033]">{row.feature}</td>
                      <td className="px-6 py-3.5 font-mono-tabular text-slate-600">{row.free}</td>
                      <td className="px-6 py-3.5 font-mono-tabular font-semibold text-[#14243A] bg-[#10B981]/5">
                        {row.pro}
                      </td>
                      <td className="px-6 py-3.5 font-mono-tabular text-slate-700">{row.scale}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Practical Guides (Organic SEO Content Blocks) */}
        <section id="guides" className="border-t border-[#E2E8F0] bg-[#F8FAFC] py-14 px-6">
          <div className="max-w-7xl mx-auto space-y-8">
            <div className="max-w-2xl">
              <div className="text-xs font-semibold text-[#10B981] flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Practical Guides</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#14243A] mt-1">
                Accounting, Khata &amp; VAT Billing Guides for Small Businesses
              </h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Straightforward checklists for Nepali kirana stores, restaurants, wholesalers, and
                growing service teams.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {GUIDES.map((guide) => (
                <article
                  key={guide.id}
                  id={guide.id}
                  className="bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-2.5">
                    <div className="text-[11px] font-semibold text-[#10B981]">{guide.kicker}</div>
                    <h3 className="font-display text-base font-bold text-[#14243A]">
                      {guide.title}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{guide.summary}</p>
                  </div>
                  <ul className="space-y-1.5 pt-3 border-t border-[#E2E8F0] text-xs text-slate-600">
                    {guide.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ (People Also Ask) & About / E-E-A-T Support Desk */}
        <section id="faq" className="border-t border-[#E2E8F0] bg-white py-14 px-6">
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div id="about" className="lg:col-span-4 space-y-4">
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#10B981]">People Also Ask</div>
                <h2 className="font-display text-2xl font-bold text-[#14243A]">
                  Frequently Asked Questions
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Clear answers about voice khata, 13% VAT billing, offline sync, and Pro Khata
                  activation in Nepal.
                </p>
              </div>

              <div className="border border-[#E2E8F0] bg-[#F8FAFC] rounded-xl p-5 space-y-3">
                <div className="font-display text-sm font-bold text-[#14243A]">
                  About BolaKhata &amp; Support
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Founded by <strong className="text-[#14243A]">Riyaz Chalise</strong> to bring
                  verified double-entry accounting and Nepali voice workflows to everyday businesses.
                </p>
                <div className="flex items-center gap-2 text-xs">
                  <Phone className="w-3.5 h-3.5 text-[#10B981]" aria-hidden="true" />
                  <a
                    href="tel:+9779803800080"
                    className="font-mono-tabular font-semibold text-[#14243A] hover:text-[#10B981] hover:underline"
                  >
                    +977-9803800080
                  </a>
                </div>
                <div className="text-[11px] text-slate-500">
                  Languages: English, नेपाली (Devanagari), Romanized Nepali
                </div>
              </div>
            </div>

            <div className="lg:col-span-8 space-y-3">
              {FAQS.map((item, idx) => (
                <details
                  key={item.q}
                  open={idx < 2}
                  className="group border border-[#E2E8F0] rounded-xl bg-[#F8FAFC]/50 open:bg-white transition-colors"
                >
                  <summary className="list-none flex items-center justify-between gap-4 px-5 py-4 cursor-pointer">
                    <h3 className="font-display text-sm font-bold text-[#14243A]">{item.q}</h3>
                    <ChevronDown
                      className="w-4 h-4 text-slate-400 shrink-0 transition-transform group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="px-5 pb-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {item.a}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E2E8F0] bg-[#F8FAFC] py-8 px-6">
        <div className="max-w-7xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="space-y-1">
              <div className="font-display text-sm font-bold text-[#14243A]">
                BolaKhata · Your Business. Your Voice.
              </div>
              <p className="text-xs text-slate-500">
                Multilingual AI Voice Accounting, Credit Khata &amp; 13% VAT Billing for Nepal &amp;
                Global SMEs.
              </p>
            </div>
            <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-slate-600">
              <a href="#capabilities" className="hover:text-[#14243A] hover:underline">Features</a>
              <a href="#how-it-works" className="hover:text-[#14243A] hover:underline">How It Works</a>
              <a href="#compare" className="hover:text-[#14243A] hover:underline">Compare</a>
              <a href="#pricing" className="hover:text-[#14243A] hover:underline">Pricing</a>
              <a href="#guides" className="hover:text-[#14243A] hover:underline">Guides</a>
              <a href="#faq" className="hover:text-[#14243A] hover:underline">FAQ</a>
              <a href="#about" className="hover:text-[#14243A] hover:underline">About</a>
              <a href="/llms.txt" className="hover:text-[#14243A] hover:underline">llms.txt</a>
            </nav>
          </div>
          <div className="pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
            <span>BolaKhata · Double-Entry Accounting &amp; Offline IndexedDB Queue</span>
            <span>
              Founder: Riyaz Chalise · Team Support:{' '}
              <a href="tel:+9779803800080" className="font-mono-tabular font-semibold text-[#14243A] hover:underline">
                9803800080
              </a>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};

interface WizardProps {
  userEmail: string;
  onComplete: (payload: {
    businessName: string;
    businessType: string;
    currency: string;
    country: string;
    timezone: string;
    preferredLanguage: 'en' | 'ne';
    openingCashMajor: number;
  }) => Promise<void>;
  submitting: boolean;
  error: string | null;
}

export const AnimatedOnboardingWizard: React.FC<WizardProps> = ({
  userEmail,
  onComplete,
  submitting,
  error,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [businessName, setBusinessName] = useState('');
  const [businessType, setBusinessType] = useState('kirana');
  const [preferredLanguage, setPreferredLanguage] = useState<'en' | 'ne'>('en');
  const [country, setCountry] = useState('NP');
  const [currency, setCurrency] = useState('NPR');
  const [timezone, setTimezone] = useState('Asia/Kathmandu');
  const [openingCash, setOpeningCash] = useState('0');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessName.trim()) return;
    await onComplete({
      businessName: businessName.trim(),
      businessType,
      currency,
      country,
      timezone,
      preferredLanguage,
      openingCashMajor: Math.max(0, Number(openingCash) || 0),
    });
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-2xl bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
        <div className="px-8 py-6 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
          <BolKhataLogo />
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <span>Step {step} of 3</span>
            <span aria-hidden="true">·</span>
            <span className="truncate max-w-[180px]">{userEmail}</span>
          </div>
        </div>

        <div className="h-1 bg-[#E2E8F0] w-full">
          <motion.div
            className="h-full bg-[#10B981]"
            initial={false}
            animate={{ width: `${(step / 3) * 100}%` }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          />
        </div>

        <form onSubmit={handleSubmit} className="p-8">
          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div
                key="step1"
                initial={prefersReducedMotion ? false : { opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#14243A]">
                    Welcome to BolaKhata
                  </h2>
                  <p className="text-sm text-slate-600 mt-1.5">
                    Set up your business workspace in under 30 seconds. Choose your preferred
                    interface language.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    {
                      code: 'en' as const,
                      title: 'English Workspace',
                      desc: 'Speak Nepali or English; navigate menus in English.',
                    },
                    {
                      code: 'ne' as const,
                      title: 'नेपाली कार्यक्षेत्र',
                      desc: 'Nepali menus with Nepali & Romanized voice support.',
                    },
                  ].map((opt) => (
                    <button
                      type="button"
                      key={opt.code}
                      onClick={() => setPreferredLanguage(opt.code)}
                      className={`p-5 rounded-xl border text-left transition-all cursor-pointer ${
                        preferredLanguage === opt.code
                          ? 'border-[#10B981] bg-[#10B981]/5 ring-1 ring-[#10B981]'
                          : 'border-[#E2E8F0] hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display font-bold text-[#14243A]">{opt.title}</span>
                        {preferredLanguage === opt.code && (
                          <Check className="w-4 h-4 text-[#10B981]" />
                        )}
                      </div>
                      <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{opt.desc}</p>
                    </button>
                  ))}
                </div>

                <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-[#10B981] shrink-0 mt-0.5" />
                  <div className="text-xs text-slate-600 leading-relaxed">
                    <strong className="text-[#14243A]">Safety Guarantee:</strong> AI voice entries
                    always display a preview with double-entry debits & credits before posting. No
                    financial record is ever changed silently.
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#14243A] hover:bg-[#1E3352] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    <span>Continue</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="step2"
                initial={prefersReducedMotion ? false : { opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#14243A]">
                    Tell us about your business
                  </h2>
                  <p className="text-sm text-slate-600 mt-1">
                    BolaKhata adapts categories, inventory units, and khata workflows to your trade.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#172033] mb-1.5">
                    Business Name
                  </label>
                  <input
                    type="text"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g. Chalise Kirana Store, Himalayan Cafe"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E2E8F0] rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#172033] mb-2">
                    Business Category
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {BUSINESS_TYPES.map((bt) => {
                      const Icon = bt.icon;
                      const active = businessType === bt.id;
                      return (
                        <button
                          type="button"
                          key={bt.id}
                          onClick={() => setBusinessType(bt.id)}
                          className={`p-3 rounded-lg border text-left transition-all cursor-pointer flex flex-col gap-2 ${
                            active
                              ? 'border-[#14243A] bg-[#14243A] text-white'
                              : 'border-[#E2E8F0] bg-white text-[#172033] hover:border-slate-300'
                          }`}
                        >
                          <Icon className={`w-4 h-4 ${active ? 'text-[#10B981]' : 'text-slate-500'}`} />
                          <span className="text-xs font-medium leading-tight">{bt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-600 hover:text-[#14243A] cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Back</span>
                  </button>
                  <button
                    type="button"
                    disabled={!businessName.trim()}
                    onClick={() => setStep(3)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#14243A] hover:bg-[#1E3352] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <span>Next: Financial Setup</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="step3"
                initial={prefersReducedMotion ? false : { opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#14243A]">
                    Regional & Accounting Defaults
                  </h2>
                  <p className="text-sm text-slate-600 mt-1">
                    Configure currency, timezone, and optional opening cash balance.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#172033] mb-1.5">
                      Primary Region
                    </label>
                    <select
                      value={country}
                      onChange={(e) => {
                        const c = e.target.value;
                        setCountry(c);
                        if (c === 'NP') {
                          setCurrency('NPR');
                          setTimezone('Asia/Kathmandu');
                        } else if (c === 'IN') {
                          setCurrency('INR');
                          setTimezone('Asia/Kolkata');
                        } else {
                          setCurrency('USD');
                          setTimezone('UTC');
                        }
                      }}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E2E8F0] rounded-lg bg-white"
                    >
                      <option value="NP">Nepal (NPR · Asia/Kathmandu)</option>
                      <option value="IN">India (INR · Asia/Kolkata)</option>
                      <option value="US">Global / International (USD · UTC)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#172033] mb-1.5">
                      Currency
                    </label>
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E2E8F0] rounded-lg bg-white"
                    >
                      <option value="NPR">NPR — Nepalese Rupee</option>
                      <option value="INR">INR — Indian Rupee</option>
                      <option value="USD">USD — US Dollar</option>
                      <option value="EUR">EUR — Euro</option>
                      <option value="GBP">GBP — British Pound</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#172033] mb-1.5">
                    Opening Cash in Hand ({currency}, optional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={openingCash}
                    onChange={(e) => setOpeningCash(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono-tabular border border-[#E2E8F0] rounded-lg"
                    placeholder="0.00"
                  />
                </div>

                <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-slate-600">
                    <Globe2 className="w-4 h-4 text-[#14243A]" />
                    <span>Timezone: {timezone}</span>
                  </div>
                  <span className="font-semibold text-[#10B981]">Free Plan Active (NPR 0)</span>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700"
                  >
                    {error}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-600 hover:text-[#14243A] cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Back</span>
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || !businessName.trim()}
                    className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#10B981] hover:bg-[#0EA572] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <span>{submitting ? 'Creating Ledger...' : 'Launch BolaKhata Workspace'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </form>
      </div>
    </div>
  );
};
