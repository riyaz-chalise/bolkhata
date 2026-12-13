import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  Building2,
  Check,
  LogOut,
  Users,
} from 'lucide-react';
import { BolKhataLogo } from './BolKhataLogo';
import { PWAInstallButton } from './PWAInstallButton';
import type { AppMode } from '../types/individual';

interface WorkspaceModeSelectorProps {
  userEmail: string;
  userName?: string | null;
  onSelect: (mode: AppMode) => void;
  onSignOut: () => void;
}

export const WorkspaceModeSelector: React.FC<WorkspaceModeSelectorProps> = ({
  userEmail,
  userName,
  onSelect,
  onSignOut,
}) => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <header className="w-full bg-white border-b border-[#E2E8F0] px-6 py-3.5">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <BolKhataLogo />
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="hidden sm:inline text-xs text-slate-500 truncate max-w-[240px]">
              {userName || userEmail}
            </span>
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 border border-[#E2E8F0] rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-4xl space-y-8"
        >
          <div className="text-center space-y-2.5">
            <div className="text-xs font-semibold text-[#10B981]">
              Choose Your Workspace
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#14243A] tracking-tight">
              How will you use BolaKhata today?
            </h1>
            <p className="text-sm sm:text-base text-slate-600 max-w-xl mx-auto leading-relaxed">
              Separate dashboards and tools tailored for shop &amp; SME accounting or personal money
              and friends udharo. You can switch modes anytime.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Business Finance Card */}
            <button
              type="button"
              onClick={() => onSelect('business')}
              className="group text-left bg-white border border-[#E2E8F0] hover:border-[#14243A] rounded-2xl p-7 flex flex-col justify-between space-y-6 transition-all cursor-pointer"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-[#14243A] text-white flex items-center justify-center">
                    <Building2 className="w-5 h-5 text-[#10B981]" />
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500">
                    Shops · SMEs · Teams
                  </span>
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-[#14243A]">
                    Business Finance
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                    Kirana, retail, restaurant, wholesale, or freelance business ledger with
                    double-entry accounting and VAT billing.
                  </p>
                </div>
                <ul className="space-y-2 text-xs text-slate-700">
                  {[
                    'Double-entry journal, Profit & Loss & Trial Balance',
                    '13% VAT invoices & printable customer bills',
                    'Customer khata, suppliers & inventory stock alerts',
                    'AI voice call studio, receipt scan & staff roles',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="pt-4 border-t border-[#E2E8F0] flex items-center justify-between text-xs font-semibold text-[#14243A]">
                <span>Open Business Workspace</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </div>
            </button>

            {/* Individual Finance Card */}
            <button
              type="button"
              onClick={() => onSelect('individual')}
              className="group text-left bg-white border-2 border-[#10B981]/50 hover:border-[#10B981] rounded-2xl p-7 flex flex-col justify-between space-y-6 transition-all cursor-pointer"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-[#10B981]/15 text-[#10B981] flex items-center justify-center">
                    <Users className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-semibold text-[#10B981]">
                    Personal · Ready Offline
                  </span>
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-[#14243A]">
                    Individual Finance
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                    Your personal money hub with complete A-to-Z friends udharo, group bill splits,
                    budgets, wallets, and goals.
                  </p>
                </div>
                <ul className="space-y-2 text-xs text-slate-700">
                  {[
                    'Friends Udharo (Leni / Deni), due dates & 1-click settle',
                    'Nepali & English payment reminders for WhatsApp/SMS',
                    'Group Bill Split (dinner, trips, room rent) auto-synced',
                    'Daily income/expenses, wallets, budgets, goals & EMI',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="pt-4 border-t border-[#E2E8F0] flex items-center justify-between text-xs font-semibold text-[#10B981]">
                <span>Open Individual Workspace</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </div>
            </button>
          </div>
        </motion.div>
      </main>
    </div>
  );
};
