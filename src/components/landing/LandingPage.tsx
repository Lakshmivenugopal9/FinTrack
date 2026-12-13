import React, { useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  Lock,
  PieChart,
  ShieldCheck,
  Sliders,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { FinancialVaultCanvas } from './FinancialVaultCanvas.tsx';
import { FinTrackLogo } from '../brand/FinTrackLogo.tsx';
import { AnimatedCurrency, TiltCard } from '../ui/MotionPrimitives.tsx';

interface LandingPageProps {
  onStart: () => void;
  onSignIn: () => void;
}

const STAGES = [
  {
    id: 0,
    code: '01. Capture',
    label: 'Cash & Accounts',
    summary: 'Physical cash wallets and multiple bank accounts synchronized in one honest ledger.',
  },
  {
    id: 1,
    code: '02. Route',
    label: 'Atomic Transfers',
    summary: 'Move funds across accounts and settle planned bills without ever inflating expenses.',
  },
  {
    id: 2,
    code: '03. Protect',
    label: 'Budget Guardrails',
    summary: 'Weekly, monthly, and custom date-range budgets with real-time threshold alerts.',
  },
  {
    id: 3,
    code: '04. Compound',
    label: 'Goal Momentum',
    summary: 'Dedicated savings milestones and 30-day liquidity curves built from verified cash flow.',
  },
];

const STORY_STEPS = [
  {
    index: '01. Understand',
    title: 'Every rupee and bank balance in one honest ledger.',
    body: 'Track physical cash wallets alongside multiple bank accounts in INR or global currencies. Reconcile balances transparently—never with silent overrides.',
    metric: '30-Day History',
    detail: 'Exact daily balance curves reconstructed from signed transaction deltas.',
  },
  {
    index: '02. Organize',
    title: 'Income, expenses, transfers, and scheduled bills without double counting.',
    body: 'Record recurring salaries, daily cash expenses, and wallet-to-bank transfers atomically. Marking a planned payment as paid logs the expense once and updates your balance.',
    metric: 'Atomic Ledger',
    detail: 'Transfers and savings contributions remain distinct from spending.',
  },
  {
    index: '03. Plan & Grow',
    title: 'Budgets and savings goals anchored to real cash flow.',
    body: 'Set weekly, monthly, or custom date-range budgets across multiple categories with threshold alerts. Fund savings goals directly from specific accounts.',
    metric: 'Milestone Alerts',
    detail: '25%, 50%, 75%, and 100% progress notifications grounded in real deposits.',
  },
  {
    index: '04. Learn',
    title: 'Financial literacy woven directly into daily decisions.',
    body: 'Master the 50/30/20 framework, emergency funds, debt avalanche vs. snowball methods, and compounding through concise lessons and practical checks.',
    metric: 'Self-Paced Curriculum',
    detail: 'Educational clarity separated cleanly from personalized financial advice.',
  },
];

function formatInrCompact(val: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(val));
}

export const LandingPage: React.FC<LandingPageProps> = ({ onStart, onSignIn }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: containerRef });
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 160, damping: 28, mass: 0.35 });

  const [scrollVal, setScrollVal] = useState(0);
  const [activeStage, setActiveStage] = useState(0);
  const [monthlyIncome, setMonthlyIncome] = useState(85000);
  const [savingsPct, setSavingsPct] = useState(20);
  const [legalDoc, setLegalDoc] = useState<'terms' | 'privacy' | null>(null);

  React.useEffect(() => {
    const unsub = scrollYProgress.on('change', (v) => setScrollVal(v));
    return () => unsub();
  }, [scrollYProgress]);

  const heroParallax = useTransform(smoothProgress, [0, 0.25], [0, prefersReduced ? 0 : -26]);

  const allocation = useMemo(() => {
    const savings = Math.round((monthlyIncome * savingsPct) / 100);
    const remainingPct = 100 - savingsPct;
    const needsPct = Math.round(remainingPct * 0.625);
    const wantsPct = remainingPct - needsPct;
    const needs = Math.round((monthlyIncome * needsPct) / 100);
    const wants = Math.max(0, monthlyIncome - savings - needs);
    return {
      needs,
      wants,
      savings,
      needsPct,
      wantsPct,
      savingsPct,
      yearlyReserve: savings * 12,
    };
  }, [monthlyIncome, savingsPct]);

  return (
    <div ref={containerRef} className="min-h-screen bg-[#F8FAFC] text-[#0F172A] relative">
      {/* Smooth Spring Scroll Progress Indicator */}
      <motion.div
        aria-hidden="true"
        style={{ scaleX: smoothProgress, transformOrigin: '0% 50%' }}
        className="fixed top-0 left-0 right-0 h-[2.5px] bg-gradient-to-r from-[#4F46E5] via-[#10B981] to-[#0F172A] z-50"
      />

      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-[#F8FAFC]/95 border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a href="#top" aria-label="FinTrack Home">
            <FinTrackLogo size="md" />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#stage"
              className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0"
            >
              3D Stage
            </a>
            <a
              href="#workflow"
              className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0"
            >
              Workflow
            </a>
            <a
              href="#literacy"
              className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0"
            >
              Literacy
            </a>
            <a
              href="#security"
              className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0"
            >
              Security
            </a>
          </nav>

          <div className="flex items-center gap-4 shrink-0">
            <button
              onClick={onStart}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-sm hover:shadow"
            >
              Start
            </button>
          </div>
        </div>
      </header>

      {/* Hero + Interactive 3D Stage Showcase */}
      <main id="top">
        <section id="stage" className="max-w-7xl mx-auto px-6 pt-10 pb-16 lg:pt-16 lg:pb-24">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <motion.div
              style={{ y: heroParallax }}
              initial={prefersReduced ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6 space-y-6"
            >
              <p className="text-sm font-semibold text-[#10B981] tracking-tight">
                FinTrack · Small steps today. Stronger finances tomorrow.
              </p>

              <h1
                className="font-display font-extrabold tracking-tight text-[#0F172A] text-balance leading-[1.06]"
                style={{ fontSize: 'clamp(2.35rem, 4.4vw, 3.85rem)' }}
              >
                Spatial clarity for every rupee you earn, route, and save.
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                FinTrack unifies physical cash wallets, bank accounts, multi-category budgets,
                upcoming bills, and financial literacy inside an interactive, honest ledger built for
                everyday discipline.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <motion.button
                  whileHover={prefersReduced ? undefined : { y: -2 }}
                  whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                  onClick={onStart}
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 text-sm font-semibold text-white bg-[#0F172A] rounded-xl hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
                >
                  <span>Start with FinTrack</span>
                  <ArrowRight className="w-4 h-4" />
                </motion.button>
                <motion.button
                  whileHover={prefersReduced ? undefined : { y: -2 }}
                  whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                  onClick={onSignIn}
                  className="px-6 py-3.5 text-sm font-semibold text-[#0F172A] bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Sign in to workspace
                </motion.button>
              </div>

              <div className="pt-6 border-t border-slate-200 grid grid-cols-3 gap-6 max-w-lg">
                <div>
                  <p className="font-mono-num text-xl font-bold text-[#0F172A]">9 Currencies</p>
                  <p className="text-xs text-slate-500 mt-0.5">INR default &amp; FX rates</p>
                </div>
                <div>
                  <p className="font-mono-num text-xl font-bold text-[#4F46E5]">100% Atomic</p>
                  <p className="text-xs text-slate-500 mt-0.5">Ledger-verified balances</p>
                </div>
                <div>
                  <p className="font-mono-num text-xl font-bold text-[#10B981]">Zero Ads</p>
                  <p className="text-xs text-slate-500 mt-0.5">Private financial space</p>
                </div>
              </div>
            </motion.div>

            {/* Right Column: Live Interactive 3D Three.js Stage + Morph Switcher Below Canvas */}
            <motion.div
              initial={prefersReduced ? false : { opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6 space-y-4"
            >
              <div className="rounded-2xl border border-slate-200/90 bg-[#F8FAFC] overflow-hidden shadow-[0_18px_48px_-20px_rgba(15,23,42,0.16)]">
                <FinancialVaultCanvas scrollProgress={scrollVal} activeStage={activeStage} />
              </div>

              {/* Stage Selector cleanly placed below the WebGL canvas (zero backdrop-blur over WebGL) */}
              <div className="bg-white border border-slate-200 rounded-xl p-2 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {STAGES.map((st) => {
                  const isActive = activeStage === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setActiveStage(st.id)}
                      className={`relative text-left px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                        isActive ? 'text-white' : 'text-slate-600 hover:text-[#0F172A] hover:bg-slate-50'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="landingStagePill"
                          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                          className="absolute inset-0 bg-[#0F172A] rounded-lg"
                        />
                      )}
                      <span className="relative z-10 block font-mono-num text-[11px] font-semibold">
                        {st.code}
                      </span>
                      <span className="relative z-10 block text-xs font-medium truncate">
                        {st.label}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-slate-500 px-1">
                {STAGES[activeStage]?.summary} Move pointer over the 3D pillars to inspect depth.
              </p>
            </motion.div>
          </div>
        </section>

        {/* Scroll-Driven 3D Tilt Storytelling */}
        <section id="workflow" className="bg-white border-y border-slate-200 py-20 lg:py-28">
          <div className="max-w-7xl mx-auto px-6">
            <div className="max-w-2xl mb-14">
              <p className="text-sm font-semibold text-[#4F46E5]">How FinTrack works</p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A] mt-2 text-balance">
                A structured progression from daily cash tracking to long-term resilience.
              </h2>
            </div>

            <div className="grid md:grid-cols-2 gap-8 lg:gap-10">
              {STORY_STEPS.map((step, idx) => (
                <motion.div
                  key={step.index}
                  initial={prefersReduced ? false : { opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.45, delay: idx * 0.06 }}
                >
                  <TiltCard
                    maxTilt={4.5}
                    className="h-full bg-[#F8FAFC] border border-slate-200 rounded-2xl p-8 flex flex-col justify-between gap-6"
                  >
                    <div>
                      <p className="font-mono-num text-xs font-semibold text-[#10B981]">
                        {step.index}
                      </p>
                      <h3 className="font-display text-xl font-bold text-[#0F172A] mt-2">
                        {step.title}
                      </h3>
                      <p className="text-sm text-slate-600 leading-relaxed mt-3">{step.body}</p>
                    </div>
                    <div className="pt-4 border-t border-slate-200/80 flex items-baseline justify-between gap-4">
                      <span className="font-mono-num text-xs font-semibold text-[#4F46E5]">
                        {step.metric}
                      </span>
                      <span className="text-xs text-slate-500 text-right">{step.detail}</span>
                    </div>
                  </TiltCard>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Interactive 3D Cash-Flow Allocation Simulator */}
        <section className="max-w-7xl mx-auto px-6 pt-20 pb-8 lg:pt-24">
          <TiltCard
            maxTilt={2.5}
            sheenOpacity={0.05}
            className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 shadow-sm"
          >
            <div className="grid lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-5 space-y-5">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#4F46E5]">
                  <Sliders className="w-4 h-4" />
                  <span>Interactive Cash-Flow Simulator</span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] text-balance">
                  Preview how small monthly habits compound over 12 months.
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Adjust monthly take-home income and your target savings allocation to model your
                  50/30/20 structure before entering FinTrack.
                </p>

                <div className="space-y-4 pt-2">
                  <div>
                    <div className="flex justify-between text-xs font-medium text-slate-700 mb-1.5">
                      <span>Monthly Take-Home Income</span>
                      <span className="font-mono-num font-bold text-[#0F172A]">
                        {formatInrCompact(monthlyIncome)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={15000}
                      max={300000}
                      step={5000}
                      value={monthlyIncome}
                      onChange={(e) => setMonthlyIncome(Number(e.target.value))}
                      className="w-full accent-[#0F172A] cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-medium text-slate-700 mb-1.5">
                      <span>Target Savings Allocation</span>
                      <span className="font-mono-num font-bold text-[#10B981]">{savingsPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={50}
                      step={1}
                      value={savingsPct}
                      onChange={(e) => setSavingsPct(Number(e.target.value))}
                      className="w-full accent-[#10B981] cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 space-y-5">
                <div className="grid sm:grid-cols-3 gap-4">
                  <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4">
                    <p className="text-xs text-slate-500">Needs ({allocation.needsPct}%)</p>
                    <AnimatedCurrency
                      value={allocation.needs}
                      formatter={formatInrCompact}
                      className="block font-mono-num text-xl font-bold text-[#0F172A] mt-1"
                    />
                  </div>
                  <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4">
                    <p className="text-xs text-slate-500">Flexible ({allocation.wantsPct}%)</p>
                    <AnimatedCurrency
                      value={allocation.wants}
                      formatter={formatInrCompact}
                      className="block font-mono-num text-xl font-bold text-[#4F46E5] mt-1"
                    />
                  </div>
                  <div className="bg-[#F8FAFC] border border-emerald-200 rounded-xl p-4">
                    <p className="text-xs text-slate-500">Savings ({allocation.savingsPct}%)</p>
                    <AnimatedCurrency
                      value={allocation.savings}
                      formatter={formatInrCompact}
                      className="block font-mono-num text-xl font-bold text-[#10B981] mt-1"
                    />
                  </div>
                </div>

                {/* Animated Proportional Bar */}
                <div className="space-y-2">
                  <div className="h-3.5 rounded-full bg-slate-100 overflow-hidden flex">
                    <motion.div
                      animate={{ width: `${allocation.needsPct}%` }}
                      transition={{ type: 'spring', stiffness: 240, damping: 28 }}
                      className="h-full bg-[#0F172A]"
                    />
                    <motion.div
                      animate={{ width: `${allocation.wantsPct}%` }}
                      transition={{ type: 'spring', stiffness: 240, damping: 28 }}
                      className="h-full bg-[#4F46E5]"
                    />
                    <motion.div
                      animate={{ width: `${allocation.savingsPct}%` }}
                      transition={{ type: 'spring', stiffness: 240, damping: 28 }}
                      className="h-full bg-[#10B981]"
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Projected 12-Month Dedicated Savings Reserve</span>
                    <AnimatedCurrency
                      value={allocation.yearlyReserve}
                      formatter={formatInrCompact}
                      className="font-mono-num font-bold text-[#0F172A]"
                    />
                  </div>
                </div>
              </div>
            </div>
          </TiltCard>
        </section>

        {/* Asymmetric Capabilities + Editorial Photography */}
        <section id="capabilities" className="max-w-7xl mx-auto px-6 py-16 lg:py-24">
          <div className="grid lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-between gap-8">
              <div>
                <p className="text-sm font-semibold text-[#10B981]">Core architecture</p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A] mt-2 text-balance">
                  Built on real accounting discipline, not estimates.
                </h2>
                <p className="text-base text-slate-600 leading-relaxed mt-4 max-w-xl">
                  Every account balance changes only through verified income, expense, transfer,
                  savings contribution, or transparent reconciliation entries.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-6">
                <TiltCard className="bg-white border border-slate-200 rounded-2xl p-6">
                  <Wallet className="w-5 h-5 text-[#0F172A]" />
                  <h3 className="font-display text-base font-semibold text-[#0F172A] mt-3">
                    Multi-Account &amp; Cash Wallets
                  </h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    Separate physical wallet cash from bank accounts and track 30-day movement
                    curves.
                  </p>
                </TiltCard>

                <TiltCard className="bg-white border border-slate-200 rounded-2xl p-6">
                  <PieChart className="w-5 h-5 text-[#10B981]" />
                  <h3 className="font-display text-base font-semibold text-[#0F172A] mt-3">
                    Multi-Category Budgets
                  </h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    Weekly, monthly, or custom date ranges calculated directly from actual
                    expenses.
                  </p>
                </TiltCard>

                <TiltCard className="bg-white border border-slate-200 rounded-2xl p-6">
                  <TrendingUp className="w-5 h-5 text-[#4F46E5]" />
                  <h3 className="font-display text-base font-semibold text-[#0F172A] mt-3">
                    Factual Cash-Flow Insights
                  </h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    Surface savings rate, highest spending categories, and unusual expense spikes.
                  </p>
                </TiltCard>

                <TiltCard className="bg-white border border-slate-200 rounded-2xl p-6">
                  <BookOpen className="w-5 h-5 text-[#10B981]" />
                  <h3 className="font-display text-base font-semibold text-[#0F172A] mt-3">
                    Planned Bills &amp; Goals
                  </h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    Settle upcoming bills in one click without duplicates and fund milestone goals.
                  </p>
                </TiltCard>
              </div>
            </div>

            <div className="lg:col-span-5">
              <TiltCard maxTilt={3.5} className="h-full min-h-[340px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
                <img
                  src="/src/assets/images/editorial_wealth_architecture_1797131196871.jpg"
                  alt="Minimalist architectural banking desk with brushed navy aluminum and emerald glass prism"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </TiltCard>
            </div>
          </div>
        </section>

        {/* Financial Literacy Spotlight */}
        <section id="literacy" className="bg-[#0F172A] text-white py-20 lg:py-28">
          <div className="max-w-7xl mx-auto px-6 grid lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6">
              <TiltCard
                maxTilt={3.5}
                sheenOpacity={0.1}
                className="aspect-video rounded-2xl overflow-hidden border border-slate-800 bg-slate-900"
              >
                <img
                  src="/src/assets/images/literacy_library_study_1797131197782.jpg"
                  alt="Open linen-bound financial ledger notebook and brass pen on pale oak table"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </TiltCard>
            </div>

            <div className="lg:col-span-6 space-y-6">
              <p className="text-sm font-semibold text-emerald-400">FinTrack Literacy Centre</p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance">
                Practical financial education built alongside your daily budget.
              </h2>
              <p className="text-slate-300 leading-relaxed">
                Explore structured modules covering emergency fund sizing, zero-based &amp; 50/30/20
                budgeting, debt reduction strategies, inflation awareness, and disciplined saving
                habits—with interactive checkpoints and progress saved to your profile.
              </p>
              <div className="flex flex-wrap gap-6 text-xs text-slate-300 pt-2">
                <span>9 Core Modules</span>
                <span aria-hidden="true">·</span>
                <span>Practical Calculators &amp; Checklists</span>
                <span aria-hidden="true">·</span>
                <span>Educational Only</span>
              </div>
              <div className="pt-2">
                <motion.button
                  whileHover={prefersReduced ? undefined : { y: -2 }}
                  whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                  onClick={onStart}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-[#0F172A] bg-white rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <span>Explore FinTrack workspace</span>
                  <ArrowRight className="w-4 h-4" />
                </motion.button>
              </div>
            </div>
          </div>
        </section>

        {/* Security Section */}
        <section id="security" className="max-w-7xl mx-auto px-6 py-20 lg:py-24">
          <TiltCard
            maxTilt={2.5}
            className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-12 grid md:grid-cols-12 gap-8 items-center"
          >
            <div className="md:col-span-8 space-y-3">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#10B981]">
                <ShieldCheck className="w-4 h-4" />
                <span>Security &amp; Data Isolation</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
                Private records, cryptographically isolated per user.
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Passwords are salted and hashed with scrypt, Google OAuth tokens are verified
                server-side, relational queries strictly enforce user ownership, and optional
                WebAuthn passkeys store only public-key metadata—never raw biometrics.
              </p>
            </div>
            <div className="md:col-span-4 flex md:justify-end">
              <motion.button
                whileHover={prefersReduced ? undefined : { y: -2 }}
                whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                onClick={onStart}
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-[#0F172A] rounded-xl hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Lock className="w-4 h-4" />
                <span>Create free account</span>
              </motion.button>
            </div>
          </TiltCard>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <FinTrackLogo size="sm" />
            <span>· Smart Financial Literacy and Budget Planner</span>
          </div>
          <div className="flex items-center gap-6">
            <button
              onClick={() => setLegalDoc('terms')}
              className="hover:text-[#0F172A] transition-colors cursor-pointer"
            >
              Terms of Service
            </button>
            <button
              onClick={() => setLegalDoc('privacy')}
              className="hover:text-[#0F172A] transition-colors cursor-pointer"
            >
              Privacy Policy
            </button>
          </div>
        </div>
      </footer>

      {legalDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#0F172A]">
              {legalDoc === 'terms' ? 'Terms of Service' : 'Privacy Policy'}
            </h3>
            <div className="text-sm text-slate-600 space-y-2 leading-relaxed max-h-72 overflow-y-auto">
              {legalDoc === 'terms' ? (
                <>
                  <p>
                    FinTrack (Smart Financial Literacy and Budget Planner) provides personal
                    financial tracking, budgeting tools, and general educational materials.
                  </p>
                  <p>
                    Educational content in the Financial Literacy Centre is for informational
                    purposes only and does not constitute regulated investment, tax, or legal
                    advice.
                  </p>
                  <p>
                    You retain full ownership of your recorded financial entries and may delete your
                    accounts or records at any time.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    We collect only the account details and financial entries you explicitly provide
                    in order to power your personal ledger, budgets, and analytics.
                  </p>
                  <p>
                    Passwords are hashed using scrypt and never stored in plain text. Biometric
                    passkeys use WebAuthn public-key cryptography; raw biometric data never leaves
                    your device.
                  </p>
                  <p>
                    Your financial records are strictly isolated to your authenticated user profile
                    and are never sold or shared with third-party advertisers.
                  </p>
                </>
              )}
            </div>
            <div className="flex justify-end pt-2">
              <button
                onClick={() => setLegalDoc(null)}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
