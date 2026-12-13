import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  BookCheck,
  Briefcase,
  Building2,
  Check,
  ChevronLeft,
  Factory,
  Globe2,
  Home,
  Mic,
  PackageCheck,
  Receipt,
  ShieldCheck,
  Store,
  Utensils,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { BolKhataLogo } from './BolKhataLogo';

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

const FAQS = [
  {
    q: 'Can AI modify my financial ledger without asking?',
    a: 'No. BolKhata strictly separates AI parsing from posting. Every voice command, receipt scan, or bill draft opens a confirmation preview displaying debits, credits, and customer matches before saving.',
  },
  {
    q: 'How do I upgrade to Pro Khata (NPR 199/mo)?',
    a: 'Start on the free NPR 0 workspace and submit your name and phone number inside Settings -> Subscription, or call/WhatsApp team 9803800080 (Founder: Riyaz Chalise) for immediate activation.',
  },
  {
    q: 'Does it work when store internet drops?',
    a: 'Yes. Manual sales, expenses, and customer payments save locally into IndexedDB with idempotency keys and sync automatically to PostgreSQL when connectivity resumes.',
  },
  {
    q: 'Which business types are supported?',
    a: 'Kirana & grocery stores, retail counters, restaurants & cafes, wholesalers, home businesses, freelancers, service firms, and small manufacturers across Nepal and globally.',
  },
];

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
}

export const AuthLandingScreen: React.FC<AuthScreenProps> = ({
  onSignIn,
  signingIn,
  authError,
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
              Capabilities
            </a>
            <a
              href="#accounting"
              className="hover:text-[#14243A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Double-Entry
            </a>
            <a
              href="#pricing"
              className="hover:text-[#14243A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <a
              href="#faq"
              className="hover:text-[#14243A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Support
            </a>
          </nav>
          <button
            type="button"
            onClick={onSignIn}
            disabled={signingIn}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#14243A] rounded-lg hover:bg-[#1E3352] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {signingIn ? 'Connecting...' : 'Sign In'}
          </button>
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

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={signingIn}
                  className="inline-flex items-center gap-2.5 px-6 py-3 bg-[#10B981] hover:bg-[#0EA572] text-white font-semibold text-sm rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                >
                  <span>{signingIn ? 'Signing in with Google...' : 'Start Free with Google'}</span>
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
                matching and owner confirmation before writing immutable PostgreSQL ledger rows.
              </p>
            </div>

            <div className="lg:col-span-7">
              <svg
                viewBox="0 0 680 130"
                className="w-full h-auto"
                role="img"
                aria-label="BolKhata animated voice to double-entry pipeline diagram"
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

        {/* FAQ & Support Desk */}
        <section id="faq" className="border-t border-[#E2E8F0] bg-white py-14 px-6">
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-4 space-y-3">
              <h2 className="font-display text-2xl font-bold text-[#14243A]">
                Frequently Asked Questions
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Have questions on onboarding, VAT billing, or Pro Khata activation? Reach our Nepal
                support desk directly.
              </p>
              <div className="pt-2 text-xs text-slate-600 space-y-1">
                <div>
                  Founder: <strong className="text-[#14243A]">Riyaz Chalise</strong>
                </div>
                <div>
                  Contact Team:{' '}
                  <a
                    href="tel:9803800080"
                    className="font-mono-tabular font-semibold text-[#10B981] hover:underline"
                  >
                    9803800080
                  </a>
                </div>
              </div>
            </div>

            <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-5">
              {FAQS.map((item) => (
                <div
                  key={item.q}
                  className="border border-[#E2E8F0] rounded-xl p-5 bg-[#F8FAFC]/50 space-y-2"
                >
                  <h3 className="font-display text-sm font-bold text-[#14243A]">{item.q}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.a}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E2E8F0] bg-[#F8FAFC] py-6 px-6">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>BolKhata · AI Business Operating System · Double-Entry Accounting</span>
          <span>
            Founder: Riyaz Chalise · Team Support:{' '}
            <strong className="font-mono-tabular text-[#14243A]">9803800080</strong>
          </span>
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
                    Welcome to BolKhata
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
                    BolKhata adapts categories, inventory units, and khata workflows to your trade.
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
                    <span>{submitting ? 'Creating Ledger...' : 'Launch BolKhata Workspace'}</span>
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
