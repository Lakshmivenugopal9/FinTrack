import React, { useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { ArrowRight, Lock, ShieldCheck } from 'lucide-react';
import { FinancialVaultCanvas } from './FinancialVaultCanvas.tsx';
import { FinTrackLogo } from '../brand/FinTrackLogo.tsx';
import { AnimatedCurrency, TiltCard } from '../ui/MotionPrimitives.tsx';

interface LandingPageProps {
  onStart: () => void;
  onSignIn: () => void;
}

const CAMERA_TABS = [
  { id: 0, label: '01. Studio View' },
  { id: 1, label: '02. Smart Card' },
  { id: 2, label: '03. Orbital Balance' },
];

const WORKSPACE_CHAPTERS = [
  {
    id: 'accounts',
    index: '01',
    title: 'Unified Cash & Bank Ledger',
    body: 'Track physical wallet cash alongside multiple bank accounts in INR or global currencies. Reconcile balances transparently with full adjustment history—never silent overwrites.',
    metricLabel: 'Net Liquid Balance',
    metricValue: '₹2,84,650',
    deltaText: '+11.4% over last 30 days',
    rows: [
      { label: 'HDFC Primary Savings', sub: 'Bank Account · INR', amount: '₹2,18,400' },
      { label: 'Physical Cash Wallet', sub: 'Cash Ledger · INR', amount: '₹14,250' },
      { label: 'Reserve Treasury', sub: 'Custom Vault · INR', amount: '₹52,000' },
    ],
    curvePoints: [42, 46, 44, 52, 58, 56, 65, 72, 70, 81, 88, 94],
  },
  {
    id: 'flow',
    index: '02',
    title: 'Zero-Duplicate Transfers & Bills',
    body: 'Move money between wallet and bank atomically without distorting monthly expense totals. Settle upcoming scheduled bills in a single action with clean ledger traceability.',
    metricLabel: 'Scheduled & Cleared',
    metricValue: '₹42,800',
    deltaText: '3 bills reconciled cleanly',
    rows: [
      { label: 'Wallet Top-up Transfer', sub: 'HDFC Bank → Cash Wallet', amount: '₹8,000' },
      { label: 'Monthly Apartment Rent', sub: 'Planned Bill · Paid Once', amount: '₹28,500' },
      { label: 'Fiber & Utilities', sub: 'Auto-Categorized Expense', amount: '₹6,300' },
    ],
    curvePoints: [58, 54, 62, 60, 68, 72, 69, 77, 82, 80, 86, 91],
  },
  {
    id: 'budgets',
    index: '03',
    title: 'Guardrailed Multi-Category Budgets',
    body: 'Create weekly, monthly, or custom date-range spending limits across multiple categories. Real progress bars compute directly from your verified expenses with early threshold warnings.',
    metricLabel: 'Monthly Budget Pacing',
    metricValue: '64% used',
    deltaText: '11 days left in cycle',
    rows: [
      { label: 'Household & Groceries', sub: '₹12,400 of ₹18,000 limit', amount: '68%' },
      { label: 'Dining & Coffee', sub: '₹4,150 of ₹8,000 limit', amount: '52%' },
      { label: 'Commute & Fuel', sub: '₹3,900 of ₹5,500 limit', amount: '71%' },
    ],
    curvePoints: [30, 36, 42, 48, 51, 56, 61, 64, 64, 64, 64, 64],
  },
  {
    id: 'goals',
    index: '04',
    title: 'Dedicated Savings Milestones',
    body: 'Fund emergency reserves and long-term milestones directly from chosen accounts. Contributions reduce source cash transparently without inflating expense reports.',
    metricLabel: 'Emergency Reserve Target',
    metricValue: '78% funded',
    deltaText: '₹3,90,000 saved of ₹5,00,000',
    rows: [
      { label: '6-Month Emergency Fund', sub: 'Target Dec 2026 · Active', amount: '₹3,90,000' },
      { label: 'Annual Travel Reserve', sub: 'Target Oct 2026 · On Track', amount: '₹68,000' },
      { label: 'Equipment Upgrade', sub: 'Completed Milestone', amount: '100%' },
    ],
    curvePoints: [24, 31, 38, 45, 51, 56, 62, 66, 70, 73, 76, 78],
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
  const [cameraStage, setCameraStage] = useState(0);
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const [monthlyIncome, setMonthlyIncome] = useState(90000);
  const [savingsPct, setSavingsPct] = useState(22);
  const [legalDoc, setLegalDoc] = useState<'terms' | 'privacy' | null>(null);

  React.useEffect(() => {
    const unsub = scrollYProgress.on('change', (v) => setScrollVal(v));
    return () => unsub();
  }, [scrollYProgress]);

  const heroParallax = useTransform(smoothProgress, [0, 0.22], [0, prefersReduced ? 0 : -24]);

  const activeChapter = WORKSPACE_CHAPTERS[activeChapterIdx] || WORKSPACE_CHAPTERS[0];

  const allocation = useMemo(() => {
    const savings = Math.round((monthlyIncome * savingsPct) / 100);
    const remainingPct = 100 - savingsPct;
    const needsPct = Math.round(remainingPct * 0.625);
    const wantsPct = remainingPct - needsPct;
    const needs = Math.round((monthlyIncome * needsPct) / 100);
    const wants = Math.max(0, monthlyIncome - savings - needs);
    const months = Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      // Modest monthly compounding illustration (6.5% annualized reserve yield)
      const rate = 0.065 / 12;
      const value = savings * ((Math.pow(1 + rate, m) - 1) / rate);
      return { month: m, value: Math.round(value) };
    });
    return {
      needs,
      wants,
      savings,
      needsPct,
      wantsPct,
      savingsPct,
      months,
      yearlyTotal: months[11]?.value || savings * 12,
    };
  }, [monthlyIncome, savingsPct]);

  // SVG path builders for preview & simulator curves
  const previewPath = useMemo(() => {
    const pts = activeChapter.curvePoints;
    const w = 360;
    const h = 92;
    return pts
      .map((val, i) => {
        const x = (i / (pts.length - 1)) * w;
        const y = h - (val / 100) * (h - 14) - 6;
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  }, [activeChapter]);

  const simChart = useMemo(() => {
    const pts = allocation.months;
    const maxVal = Math.max(pts[pts.length - 1]?.value || 1, 1);
    const w = 480;
    const h = 136;
    const coords = pts.map((pt, i) => {
      const x = 12 + (i / 11) * (w - 24);
      const y = h - 14 - (pt.value / maxVal) * (h - 28);
      return { x, y, ...pt };
    });
    const line = coords
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const area = `${line} L ${coords[coords.length - 1].x.toFixed(1)} ${h - 14} L ${coords[0].x.toFixed(1)} ${h - 14} Z`;
    return { line, area, coords, w, h };
  }, [allocation.months]);

  return (
    <div ref={containerRef} className="min-h-screen bg-[#FAFAFA] text-[#0F172A] relative">
      {/* Subtle Top Scroll Progress Line */}
      <motion.div
        aria-hidden="true"
        style={{ scaleX: smoothProgress, transformOrigin: '0% 50%' }}
        className="fixed top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-[#4F46E5] via-[#10B981] to-[#0F172A] z-50"
      />

      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-[#FAFAFA]/95 border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a href="#top" aria-label="FinTrack Home">
            <FinTrackLogo size="md" />
          </a>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600">
            <a
              href="#top"
              className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </a>
            <a
              href="#workspace"
              className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0"
            >
              Workspace
            </a>
            <a
              href="#simulator"
              className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0"
            >
              Simulator
            </a>
            <a
              href="#security"
              className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0"
            >
              Security
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={onStart}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#0B1120] rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Start
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Viewport — Seamless Architectural Studio */}
        <section className="max-w-7xl mx-auto px-6 pt-10 pb-16 lg:pt-16 lg:pb-24">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <motion.div
              style={{ y: heroParallax }}
              initial={prefersReduced ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6 space-y-6"
            >
              <p className="text-sm font-semibold text-[#10B981]">
                Small steps today. Stronger finances tomorrow.
              </p>

              <h1
                className="font-display font-extrabold tracking-tight text-[#0B1120] text-balance leading-[1.05]"
                style={{ fontSize: 'clamp(2.45rem, 4.5vw, 4rem)' }}
              >
                Calm precision for everything you earn, route, and save.
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                FinTrack unifies physical cash wallets, bank accounts, budgets, upcoming bills, and
                financial literacy in one honest ledger built around everyday discipline.
              </p>

              <div className="flex flex-wrap items-center gap-6 pt-2">
                <motion.button
                  whileHover={prefersReduced ? undefined : { y: -2 }}
                  whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                  onClick={onStart}
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 text-sm font-semibold text-white bg-[#0B1120] rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Open free workspace</span>
                  <ArrowRight className="w-4 h-4" />
                </motion.button>

                <button
                  onClick={onSignIn}
                  className="text-sm font-semibold text-slate-700 hover:text-[#0B1120] underline underline-offset-4 decoration-slate-300 hover:decoration-[#0B1120] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Sign in to existing account
                </button>
              </div>

              {/* Clean unboxed typographic index */}
              <div className="pt-8 border-t border-slate-200 grid grid-cols-3 gap-6 max-w-lg">
                <div>
                  <p className="font-mono-num text-lg font-bold text-[#0B1120]">9 Currencies</p>
                  <p className="text-xs text-slate-500 mt-0.5">INR default &amp; FX</p>
                </div>
                <div>
                  <p className="font-mono-num text-lg font-bold text-[#4F46E5]">Atomic Ledger</p>
                  <p className="text-xs text-slate-500 mt-0.5">Zero double-counting</p>
                </div>
                <div>
                  <p className="font-mono-num text-lg font-bold text-[#10B981]">Private</p>
                  <p className="text-xs text-slate-500 mt-0.5">User-isolated records</p>
                </div>
              </div>
            </motion.div>

            {/* Right Column: Borderless 3D Monolith Sculpture + Quiet Camera Presets */}
            <motion.div
              initial={prefersReduced ? false : { opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6"
            >
              <FinancialVaultCanvas scrollProgress={scrollVal} activeStage={cameraStage} />

              <div className="flex items-center justify-center gap-6 pt-2 border-t border-slate-200/70">
                {CAMERA_TABS.map((tab) => {
                  const active = cameraStage === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCameraStage(tab.id)}
                      className={`relative py-2 font-mono-num text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active ? 'text-[#0B1120]' : 'text-slate-400 hover:text-slate-700'
                      }`}
                    >
                      <span>{tab.label}</span>
                      {active && (
                        <motion.span
                          layoutId="heroCameraUnderline"
                          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                          className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#10B981]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </div>
        </section>

        {/* Section 2: Interactive Deep Obsidian Showcase (Replaces repetitive 2x2 card soup) */}
        <section id="workspace" className="bg-[#0B1120] text-white py-20 lg:py-28">
          <div className="max-w-7xl mx-auto px-6">
            <div className="max-w-2xl mb-14">
              <p className="text-sm font-semibold text-emerald-400">Inside FinTrack</p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight mt-2 text-balance">
                Every movement accounted for, without spreadsheets or visual clutter.
              </h2>
            </div>

            <div className="grid lg:grid-cols-12 gap-12 items-start">
              {/* Left: Clean Hairline Chapter List */}
              <div className="lg:col-span-5 divide-y divide-white/10 border-y border-white/10">
                {WORKSPACE_CHAPTERS.map((chap, idx) => {
                  const active = activeChapterIdx === idx;
                  return (
                    <button
                      key={chap.id}
                      type="button"
                      onClick={() => setActiveChapterIdx(idx)}
                      className="w-full text-left py-5 px-2 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-baseline justify-between gap-4">
                        <div className="flex items-baseline gap-3">
                          <span
                            className={`font-mono-num text-xs font-semibold ${
                              active ? 'text-emerald-400' : 'text-slate-500'
                            }`}
                          >
                            {chap.index}.
                          </span>
                          <span
                            className={`font-display text-lg font-semibold transition-colors ${
                              active ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
                            }`}
                          >
                            {chap.title}
                          </span>
                        </div>
                        <ArrowRight
                          className={`w-4 h-4 shrink-0 transition-transform ${
                            active
                              ? 'text-emerald-400 translate-x-0.5'
                              : 'text-slate-600 group-hover:text-slate-400'
                          }`}
                        />
                      </div>

                      {active && (
                        <motion.p
                          initial={prefersReduced ? false : { opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.2 }}
                          className="text-sm text-slate-300 leading-relaxed mt-3 pl-7"
                        >
                          {chap.body}
                        </motion.p>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Right: Live 3D-Tilting FinTrack Workspace Preview Frame */}
              <div className="lg:col-span-7">
                <TiltCard
                  maxTilt={3.2}
                  sheenOpacity={0.1}
                  className="bg-[#111A2E] border border-white/10 rounded-2xl p-6 sm:p-8"
                >
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeChapter.id}
                      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
                      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                      className="space-y-6"
                    >
                      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-white/10">
                        <div>
                          <p className="text-xs font-medium text-slate-400">
                            {activeChapter.metricLabel}
                          </p>
                          <p className="font-mono-num text-3xl sm:text-4xl font-bold text-white mt-1">
                            {activeChapter.metricValue}
                          </p>
                        </div>
                        <p className="font-mono-num text-xs font-medium text-emerald-400">
                          {activeChapter.deltaText}
                        </p>
                      </div>

                      {/* Animated Trajectory Curve */}
                      <div className="pt-1">
                        <svg viewBox="0 0 360 92" className="w-full h-24 overflow-visible">
                          <defs>
                            <linearGradient id="darkPreviewGrad" x1="0" y1="0" x2="1" y2="0">
                              <stop offset="0%" stopColor="#4F46E5" />
                              <stop offset="100%" stopColor="#10B981" />
                            </linearGradient>
                          </defs>
                          <line
                            x1="0"
                            y1="86"
                            x2="360"
                            y2="86"
                            stroke="rgba(255,255,255,0.08)"
                          />
                          <motion.path
                            d={previewPath}
                            fill="none"
                            stroke="url(#darkPreviewGrad)"
                            strokeWidth="2.6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            initial={prefersReduced ? false : { pathLength: 0 }}
                            animate={{ pathLength: 1 }}
                            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                          />
                        </svg>
                      </div>

                      {/* Clean Hairline Ledger Rows (Zero nested boxes) */}
                      <div className="divide-y divide-white/10 border-t border-white/10">
                        {activeChapter.rows.map((row) => (
                          <div
                            key={row.label}
                            className="py-3.5 flex items-center justify-between gap-4"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-white truncate">{row.label}</p>
                              <p className="text-xs text-slate-400 truncate mt-0.5">{row.sub}</p>
                            </div>
                            <span className="font-mono-num text-sm font-semibold text-emerald-300 shrink-0">
                              {row.amount}
                            </span>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </TiltCard>
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Open Architectural 50/30/20 Wealth Simulator (No box soup) */}
        <section id="simulator" className="bg-white border-b border-slate-200 py-20 lg:py-28">
          <div className="max-w-7xl mx-auto px-6">
            <div className="max-w-2xl mb-12">
              <p className="text-sm font-semibold text-[#4F46E5]">Interactive Cash-Flow Model</p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0B1120] mt-2 text-balance">
                See how small monthly adjustments compound over 12 months.
              </h2>
            </div>

            <div className="grid lg:grid-cols-12 gap-10 lg:gap-0 lg:divide-x lg:divide-slate-200 items-center">
              {/* Sliders Column */}
              <div className="lg:col-span-5 lg:pr-12 space-y-8">
                <div>
                  <div className="flex items-baseline justify-between mb-3">
                    <label
                      htmlFor="sim-income"
                      className="text-sm font-medium text-slate-700"
                    >
                      Monthly Take-Home Income
                    </label>
                    <span className="font-mono-num text-lg font-bold text-[#0B1120]">
                      {formatInrCompact(monthlyIncome)}
                    </span>
                  </div>
                  <input
                    id="sim-income"
                    type="range"
                    min={20000}
                    max={300000}
                    step={5000}
                    value={monthlyIncome}
                    onChange={(e) => setMonthlyIncome(Number(e.target.value))}
                    className="w-full accent-[#0B1120] cursor-pointer"
                  />
                  <div className="flex justify-between text-[11px] font-mono-num text-slate-400 mt-1.5">
                    <span>₹20,000</span>
                    <span>₹3,00,000</span>
                  </div>
                </div>

                <div>
                  <div className="flex items-baseline justify-between mb-3">
                    <label
                      htmlFor="sim-savings"
                      className="text-sm font-medium text-slate-700"
                    >
                      Dedicated Savings Rate
                    </label>
                    <span className="font-mono-num text-lg font-bold text-[#10B981]">
                      {savingsPct}%
                    </span>
                  </div>
                  <input
                    id="sim-savings"
                    type="range"
                    min={5}
                    max={50}
                    step={1}
                    value={savingsPct}
                    onChange={(e) => setSavingsPct(Number(e.target.value))}
                    className="w-full accent-[#10B981] cursor-pointer"
                  />
                  <div className="flex justify-between text-[11px] font-mono-num text-slate-400 mt-1.5">
                    <span>5% starter</span>
                    <span>50% accelerated</span>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
                  <span className="text-xs text-slate-500">12-Month Projected Reserve</span>
                  <AnimatedCurrency
                    value={allocation.yearlyTotal}
                    formatter={formatInrCompact}
                    className="font-mono-num text-2xl font-bold text-[#0B1120]"
                  />
                </div>
              </div>

              {/* Allocation + Compounding Curve Column */}
              <div className="lg:col-span-7 lg:pl-12 space-y-8">
                <div className="grid grid-cols-3 gap-6">
                  <div>
                    <p className="text-xs text-slate-500">Essentials ({allocation.needsPct}%)</p>
                    <AnimatedCurrency
                      value={allocation.needs}
                      formatter={formatInrCompact}
                      className="block font-mono-num text-xl sm:text-2xl font-bold text-[#0B1120] mt-1"
                    />
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Flexible ({allocation.wantsPct}%)</p>
                    <AnimatedCurrency
                      value={allocation.wants}
                      formatter={formatInrCompact}
                      className="block font-mono-num text-xl sm:text-2xl font-bold text-[#4F46E5] mt-1"
                    />
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Savings ({allocation.savingsPct}%)</p>
                    <AnimatedCurrency
                      value={allocation.savings}
                      formatter={formatInrCompact}
                      className="block font-mono-num text-xl sm:text-2xl font-bold text-[#10B981] mt-1"
                    />
                  </div>
                </div>

                {/* Single clean allocation bar */}
                <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden flex">
                  <motion.div
                    animate={{ width: `${allocation.needsPct}%` }}
                    transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                    className="h-full bg-[#0B1120]"
                  />
                  <motion.div
                    animate={{ width: `${allocation.wantsPct}%` }}
                    transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                    className="h-full bg-[#4F46E5]"
                  />
                  <motion.div
                    animate={{ width: `${allocation.savingsPct}%` }}
                    transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                    className="h-full bg-[#10B981]"
                  />
                </div>

                {/* Dynamic 12-Month Reserve Curve */}
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                    <span>Month 1 to Month 12 Reserve Growth</span>
                    <span className="font-mono-num">6.5% p.a. illustrative yield</span>
                  </div>
                  <svg viewBox={`0 0 ${simChart.w} ${simChart.h}`} className="w-full overflow-visible">
                    <defs>
                      <linearGradient id="simAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#10B981" stopOpacity="0.18" />
                        <stop offset="100%" stopColor="#10B981" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>
                    <line
                      x1="12"
                      y1={simChart.h - 14}
                      x2={simChart.w - 12}
                      y2={simChart.h - 14}
                      stroke="#E2E8F0"
                    />
                    <path d={simChart.area} fill="url(#simAreaGrad)" />
                    <path
                      d={simChart.line}
                      fill="none"
                      stroke="#10B981"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {simChart.coords.map((pt) => (
                      <circle
                        key={pt.month}
                        cx={pt.x}
                        cy={pt.y}
                        r={pt.month === 12 ? 4.5 : 2.5}
                        fill={pt.month === 12 ? '#0B1120' : '#10B981'}
                      />
                    ))}
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 4: Editorial Craft & Literacy Gallery */}
        <section className="max-w-7xl mx-auto px-6 py-20 lg:py-28">
          <div className="grid lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 grid grid-cols-12 gap-5 items-stretch">
              <div className="col-span-7 rounded-2xl overflow-hidden bg-slate-200 min-h-[280px]">
                <img
                  src="/src/assets/images/editorial_wealth_architecture_1797131196871.jpg"
                  alt="Minimalist architectural banking desk with brushed navy aluminum and emerald glass prism"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="col-span-5 rounded-2xl overflow-hidden bg-slate-200 min-h-[280px] mt-8">
                <img
                  src="/src/assets/images/literacy_library_study_1797131197782.jpg"
                  alt="Open linen-bound financial ledger notebook and brass pen on pale oak table"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            <div className="lg:col-span-6 space-y-6">
              <p className="text-sm font-semibold text-[#10B981]">Financial Literacy Centre</p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0B1120] text-balance">
                Built around financial education as much as daily tracking.
              </h2>

              <div className="divide-y divide-slate-200 border-y border-slate-200">
                <div className="py-4">
                  <h3 className="font-display text-base font-semibold text-[#0B1120]">
                    9 Structured Curriculum Modules
                  </h3>
                  <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                    Learn emergency fund sizing, 50/30/20 allocation, debt avalanche vs. snowball,
                    and inflation awareness directly inside FinTrack.
                  </p>
                </div>
                <div className="py-4">
                  <h3 className="font-display text-base font-semibold text-[#0B1120]">
                    Transparent Account Reconciliation
                  </h3>
                  <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                    Account balances change only via verified transactions, transfers, or explicit
                    audit-logged adjustment entries.
                  </p>
                </div>
                <div className="py-4">
                  <h3 className="font-display text-base font-semibold text-[#0B1120]">
                    Practical Calculators &amp; Factual Insights
                  </h3>
                  <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                    Surface real savings rates, category trends, and budget threshold warnings based
                    strictly on your ledger.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 5: Security & Closing CTA */}
        <section id="security" className="border-t border-slate-200 bg-white py-20 lg:py-24">
          <div className="max-w-4xl mx-auto px-6 text-center space-y-6">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#10B981]">
              <ShieldCheck className="w-4 h-4" />
              <span>Cryptographic Isolation &amp; Passkeys</span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0B1120] text-balance">
              Your financial ledger belongs strictly to you.
            </h2>
            <p className="text-base text-slate-600 leading-relaxed max-w-2xl mx-auto">
              Passwords use salted scrypt hashing, Google sign-in verifies server-side, relational
              queries isolate every row to your account, and optional WebAuthn passkeys never leave
              your device.
            </p>
            <div className="pt-2">
              <motion.button
                whileHover={prefersReduced ? undefined : { y: -2 }}
                whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                onClick={onStart}
                className="inline-flex items-center gap-2.5 px-7 py-3.5 text-sm font-semibold text-white bg-[#0B1120] rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                <span>Create free FinTrack account</span>
              </motion.button>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Minimal Footer */}
      <footer className="border-t border-slate-200 bg-[#FAFAFA]">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <FinTrackLogo size="sm" />
            <span>· Small steps today. Stronger finances tomorrow.</span>
          </div>
          <div className="flex items-center gap-6">
            <button
              onClick={() => setLegalDoc('terms')}
              className="hover:text-[#0B1120] transition-colors cursor-pointer"
            >
              Terms of Service
            </button>
            <button
              onClick={() => setLegalDoc('privacy')}
              className="hover:text-[#0B1120] transition-colors cursor-pointer"
            >
              Privacy Policy
            </button>
          </div>
        </div>
      </footer>

      {legalDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#0B1120]">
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
                className="px-4 py-2 text-sm font-semibold text-white bg-[#0B1120] rounded-lg hover:bg-slate-800 cursor-pointer"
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
