import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, Info } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';

interface Lesson {
  slug: string;
  category: string;
  title: string;
  readTime: string;
  summary: string;
  explanation: string[];
  example: string;
  tips: string[];
  quiz: {
    question: string;
    options: string[];
    correctIndex: number;
  };
}

const CURRICULUM: Lesson[] = [
  {
    slug: 'fundamentals',
    category: '01. Fundamentals',
    title: 'Cash Flow, Net Worth, and Financial Clarity',
    readTime: '4 min',
    summary: 'Understand the difference between gross income, net cash flow, and net worth.',
    explanation: [
      'Personal finance rests on a simple equation: Cash Flow = Income minus Expenses. Positive cash flow creates the surplus needed to fund emergencies, repay debt, and build long-term assets.',
      'Tracking physical cash wallets separately from bank accounts ensures small daily leaks do not go unnoticed.',
    ],
    example:
      'If your monthly take-home pay is ₹60,000 and total living expenses are ₹45,000, your monthly surplus is ₹15,000 (a 25% savings rate).',
    tips: [
      'Separate internal transfers from expenses so savings never look like spending.',
      'Reconcile physical wallet cash weekly using transparent adjustment entries.',
    ],
    quiz: {
      question: 'Why should transferring money from a bank account to a savings goal NOT be counted as an expense?',
      options: [
        'Because you still own the money; it moved rather than being spent.',
        'Because bank transfers are always tax-free.',
        'Because cash wallets do not support transfers.',
      ],
      correctIndex: 0,
    },
  },
  {
    slug: 'budgeting-methods',
    category: '02. Budgeting Methods',
    title: '50/30/20 vs. Zero-Based Budgeting',
    readTime: '5 min',
    summary: 'Compare proportional guidelines with rupee-by-rupee intentional allocation.',
    explanation: [
      'The 50/30/20 framework allocates roughly 50% of after-tax income to essential needs, 30% to discretionary wants, and 20% to savings and extra debt payoff.',
      'Zero-based budgeting assigns every unit of monthly income to a category, bill, or goal until remaining unallocated cash equals zero.',
    ],
    example:
      'On ₹50,000 net income under 50/30/20: ₹25,000 covers rent, groceries, and utilities; ₹15,000 covers dining and leisure; ₹10,000 funds emergency reserves.',
    tips: [
      'Adjust percentages if housing costs in metro cities exceed 35% of income.',
      'Start with weekly budgets for volatile categories like groceries or dining.',
    ],
    quiz: {
      question: 'In the 50/30/20 budgeting framework, what does the 20% bucket represent?',
      options: [
        'Entertainment and dining out',
        'Savings, emergency reserves, and extra debt reduction',
        'Fixed utility bills only',
      ],
      correctIndex: 1,
    },
  },
  {
    slug: 'saving-strategies',
    category: '03. Saving Strategies',
    title: 'Pay Yourself First & Automated Milestones',
    readTime: '4 min',
    summary: 'Shift saving from what is left over at month-end to the first transfer on payday.',
    explanation: [
      'When people save only whatever remains before the next paycheck, lifestyle spending naturally expands to consume the balance.',
      'Moving a fixed contribution into a dedicated goal on salary day treats saving like a non-negotiable bill.',
    ],
    example:
      'Setting a recurring goal contribution of ₹5,000 on the 2nd of every month builds ₹60,000 in one year automatically.',
    tips: [
      'Name goals specifically (e.g., "Medical Buffer") rather than generic "Savings".',
      'Celebrate 25%, 50%, and 75% milestones to reinforce consistency.',
    ],
    quiz: {
      question: 'What does "Pay Yourself First" mean in practice?',
      options: [
        'Buying discretionary items before paying rent',
        'Moving savings to a goal immediately when income arrives',
        'Using credit cards for everyday rewards',
      ],
      correctIndex: 1,
    },
  },
  {
    slug: 'emergency-funds',
    category: '04. Emergency Funds',
    title: 'Sizing and Protecting Your Safety Net',
    readTime: '5 min',
    summary: 'Calculate how many months of essential expenses your household needs in liquid reserves.',
    explanation: [
      'An emergency fund shields you from high-interest borrowing during job transitions, medical surprises, or urgent home/vehicle repairs.',
      'A common target is 3 to 6 months of essential living expenses (rent, food, utilities, insurance, minimum EMIs)—not necessarily full discretionary lifestyle spending.',
    ],
    example:
      'If essential monthly expenses total ₹32,000, an initial 3-month reserve target is ₹96,000.',
    tips: [
      'Keep emergency reserves liquid and accessible rather than locked in volatile assets.',
      'Replenish the fund steadily whenever you draw from it for a true emergency.',
    ],
    quiz: {
      question: 'Which expenses should you multiply by 3–6 months to size a baseline emergency fund?',
      options: [
        'Essential monthly needs like housing, food, utilities, and minimum debt obligations',
        'Annual vacation and luxury shopping budgets',
        'Gross pre-tax salary',
      ],
      correctIndex: 0,
    },
  },
  {
    slug: 'debt-management',
    category: '05. Debt Management',
    title: 'Avalanche vs. Snowball Repayment Strategies',
    readTime: '5 min',
    summary: 'Choose a structured method to eliminate high-interest balances efficiently.',
    explanation: [
      'The Debt Avalanche directs all extra payments toward the debt with the highest interest rate (APR) while paying minimums on others—minimizing total interest paid.',
      'The Debt Snowball directs extra payments toward the smallest balance first—delivering quick psychological wins that help sustain momentum.',
    ],
    example:
      'If a credit card charges 36% APR and an education loan charges 9% APR, paying extra toward the 36% card first saves substantially more money.',
    tips: [
      'Never miss minimum due dates—schedule planned payments ahead of deadlines.',
      'Avoid taking new short-term consumer loans to fund depreciating purchases.',
    ],
    quiz: {
      question: 'Which debt repayment method minimizes total interest cost mathematically?',
      options: [
        'Debt Snowball (smallest balance first)',
        'Debt Avalanche (highest interest rate first)',
        'Splitting extra cash equally regardless of interest rate',
      ],
      correctIndex: 1,
    },
  },
  {
    slug: 'smart-spending',
    category: '06. Smart Spending',
    title: 'Opportunity Cost & Subscription Hygiene',
    readTime: '4 min',
    summary: 'Evaluate recurring commitments and impulse purchases against long-term priorities.',
    explanation: [
      'Small recurring expenses—unused memberships, frequent delivery fees, impulse add-ons—quietly compound over 12 months.',
      'Applying a 48-hour cooling-off rule on non-essential purchases helps distinguish genuine utility from temporary impulse.',
    ],
    example:
      'Cancelling two ₹499 unused subscriptions frees ₹11,976 annually—enough to cover an annual insurance premium.',
    tips: [
      'Review recurring expense schedules quarterly.',
      'Track merchant-level spending to spot convenience fee creep.',
    ],
    quiz: {
      question: 'What is the purpose of a 48-hour waiting rule for non-essential purchases?',
      options: [
        'To reduce impulse buying and verify whether the item truly fits your budget',
        'To guarantee store discounts',
        'To delay credit card billing cycles',
      ],
      correctIndex: 0,
    },
  },
  {
    slug: 'financial-planning',
    category: '07. Financial Planning',
    title: 'Aligning Short, Medium, and Long-Term Horizons',
    readTime: '5 min',
    summary: 'Map upcoming bills, annual irregular costs, and multi-year milestones.',
    explanation: [
      'Many budgets fail not because of daily groceries, but because of predictable irregular expenses—annual insurance, vehicle servicing, school fees, or festival travel.',
      'Breaking annual costs into monthly planned accruals removes financial shocks.',
    ],
    example:
      'A ₹24,000 annual insurance premium becomes a manageable ₹2,000 monthly allocation.',
    tips: [
      'Use Planned Payments for upcoming fixed bills with 3–7 day reminders.',
      'Review yearly income vs. expense summaries every quarter.',
    ],
    quiz: {
      question: 'How should predictable annual expenses like insurance renewals be handled in a monthly budget?',
      options: [
        'Ignore them until the bill arrives',
        'Set aside 1/12th of the annual cost each month in advance',
        'Pay them using emergency reserves every year',
      ],
      correctIndex: 1,
    },
  },
  {
    slug: 'investment-awareness',
    category: '08. Investment Awareness',
    title: 'Inflation, Compounding, and Risk Diversification',
    readTime: '5 min',
    summary: 'Understand why idle cash loses purchasing power over long horizons and how risk differs from return.',
    explanation: [
      'Inflation gradually erodes what a fixed amount of money can buy. Over 10–20 years, understanding real return (nominal return minus inflation) becomes essential.',
      'Higher potential returns generally involve higher short-term volatility. Diversifying across asset classes and matching time horizon to risk tolerance are foundational concepts—always consult licensed professionals before choosing specific regulated securities.',
    ],
    example:
      'At 6% annual inflation, an item costing ₹10,000 today will cost roughly ₹17,908 in 10 years.',
    tips: [
      'Build an emergency fund and clear high-interest debt before taking market risk.',
      'Verify fees, lock-in periods, and risk profiles independently before investing.',
    ],
    quiz: {
      question: 'What is "real return"?',
      options: [
        'Return before deducting inflation',
        'Nominal return adjusted for inflation over time',
        'Guaranteed short-term interest',
      ],
      correctIndex: 1,
    },
  },
  {
    slug: 'financial-discipline',
    category: '09. Financial Discipline',
    title: 'Sustainable Habits and Weekly Money Reviews',
    readTime: '4 min',
    summary: 'Replace perfectionism with a calm 15-minute weekly check-in.',
    explanation: [
      'Lasting financial health comes from consistent visibility rather than extreme restriction. A brief weekly review catches missed entries, upcoming due dates, and budget drift early.',
      'Small steps today compound into resilient finances tomorrow.',
    ],
    example:
      'Spend 10 minutes every Sunday evening checking your 30-day balance graph and upcoming bills for the week ahead.',
    tips: [
      'Pair your weekly review with an existing routine like Sunday coffee.',
      'Focus on improving your savings rate by 1–2% per quarter.',
    ],
    quiz: {
      question: 'Which habit most reliably sustains long-term budgeting discipline?',
      options: [
        'Checking accounts only once a year',
        'A brief weekly review of balances, budgets, and upcoming bills',
        'Cutting all discretionary spending to zero indefinitely',
      ],
      correctIndex: 1,
    },
  },
];

export const LiteracyView: React.FC = () => {
  const [selectedSlug, setSelectedSlug] = useState(CURRICULUM[0].slug);
  const [completedSlugs, setCompletedSlugs] = useState<Record<string, number | null>>({});
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [quizFeedback, setQuizFeedback] = useState('');

  const loadProgress = useCallback(async () => {
    const resp = await authFetch('/api/literacy');
    if (resp.ok) {
      const d = await resp.json();
      const map: Record<string, number | null> = {};
      for (const row of d.progress || []) {
        if (row.completed) map[row.lessonSlug] = row.quizScore ?? null;
      }
      setCompletedSlugs(map);
    }
  }, []);

  useEffect(() => {
    loadProgress();
  }, [loadProgress]);

  const activeLesson = CURRICULUM.find((l) => l.slug === selectedSlug) || CURRICULUM[0];
  const completedCount = Object.keys(completedSlugs).length;
  const pct = Math.round((completedCount / CURRICULUM.length) * 100);

  const handleSelectLesson = (slug: string) => {
    setSelectedSlug(slug);
    setSelectedOption(null);
    setQuizFeedback('');
  };

  const handleCompleteLesson = async () => {
    const score =
      selectedOption === activeLesson.quiz.correctIndex
        ? 100
        : selectedOption !== null
          ? 50
          : null;
    if (selectedOption !== null) {
      setQuizFeedback(
        selectedOption === activeLesson.quiz.correctIndex
          ? 'Correct answer! Lesson marked complete.'
          : 'Review the explanation above — the correct option is highlighted.',
      );
    }
    const resp = await authFetch(`/api/literacy/${activeLesson.slug}/complete`, {
      method: 'POST',
      body: JSON.stringify({ quizScore: score }),
    });
    if (resp.ok) {
      await loadProgress();
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Disclaimer */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0F172A]">
            Financial Literacy Centre
          </h2>
          <p className="text-sm text-slate-500">
            Structured, beginner-friendly modules to build lasting money confidence.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex items-center gap-4">
          <div>
            <p className="text-[11px] text-slate-500">Curriculum Progress</p>
            <p className="font-mono-num text-sm font-bold text-[#0F172A]">
              {completedCount} / {CURRICULUM.length} Modules ({pct}%)
            </p>
          </div>
          <div className="w-24 h-2 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-[#16A34A] rounded-full" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      {/* Educational Notice */}
      <div className="bg-slate-100 border border-slate-200 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-slate-700">
        <Info className="w-4 h-4 text-[#0F172A] shrink-0 mt-0.5" />
        <p>
          <strong>Educational Information Only:</strong> Content in this section teaches general
          financial principles and budgeting frameworks. It does not constitute personalized
          investment, tax, legal, or regulated financial advice.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Curriculum Sidebar */}
        <div className="lg:col-span-4 space-y-2">
          {CURRICULUM.map((lesson) => {
            const active = lesson.slug === activeLesson.slug;
            const done = completedSlugs[lesson.slug] !== undefined;
            return (
              <button
                key={lesson.slug}
                type="button"
                onClick={() => handleSelectLesson(lesson.slug)}
                className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0F172A] text-white border-[#0F172A]'
                    : 'bg-white text-[#0F172A] border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className={active ? 'text-emerald-300 font-medium' : 'text-[#15803D] font-medium'}>
                    {lesson.category}
                  </span>
                  {done && (
                    <CheckCircle2
                      className={`w-4 h-4 ${active ? 'text-emerald-300' : 'text-[#16A34A]'}`}
                    />
                  )}
                </div>
                <p className="font-display text-sm font-semibold mt-1">{lesson.title}</p>
                <p className={`text-xs mt-1 ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                  {lesson.readTime} read
                </p>
              </button>
            );
          })}
        </div>

        {/* Active Lesson Body */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="aspect-[21/9] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
            <img
              src="/src/assets/images/literacy_library_study_1797131197782.jpg"
              alt="Financial literacy study notebook"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-[#15803D] font-medium">
              <BookOpen className="w-4 h-4" />
              <span>{activeLesson.category}</span>
              <span aria-hidden="true">·</span>
              <span>{activeLesson.readTime} read</span>
            </div>
            <h3 className="font-display text-2xl font-bold text-[#0F172A]">
              {activeLesson.title}
            </h3>
            <p className="text-sm text-slate-600">{activeLesson.summary}</p>
          </div>

          <div className="space-y-3 text-sm text-slate-700 leading-relaxed">
            {activeLesson.explanation.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>

          <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-5 space-y-1.5">
            <p className="text-xs font-semibold text-[#0F172A]">Worked Example</p>
            <p className="text-sm text-slate-700">{activeLesson.example}</p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#0F172A]">Practical Tips</p>
            <ul className="space-y-1.5 text-sm text-slate-600 list-disc pl-5">
              {activeLesson.tips.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          </div>

          {/* Interactive Knowledge Check */}
          <div className="pt-5 border-t border-slate-200 space-y-4">
            <p className="text-xs font-semibold text-[#15803D]">Knowledge Check</p>
            <p className="text-sm font-medium text-[#0F172A]">{activeLesson.quiz.question}</p>
            <div className="space-y-2">
              {activeLesson.quiz.options.map((opt, idx) => {
                const isSelected = selectedOption === idx;
                const showCorrect =
                  quizFeedback !== '' && idx === activeLesson.quiz.correctIndex;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedOption(idx)}
                    className={`w-full text-left px-4 py-3 text-xs sm:text-sm rounded-lg border transition-colors cursor-pointer ${
                      showCorrect
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-medium'
                        : isSelected
                          ? 'bg-[#0F172A] text-white border-[#0F172A]'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>

            {quizFeedback && (
              <p className="text-xs font-medium text-[#15803D]">{quizFeedback}</p>
            )}

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-slate-500">
                {completedSlugs[activeLesson.slug] !== undefined
                  ? 'Completed and saved to your profile'
                  : 'Complete this check to track progress'}
              </span>
              <button
                type="button"
                onClick={handleCompleteLesson}
                className="px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#16A34A] rounded-lg hover:bg-emerald-700 cursor-pointer"
              >
                {completedSlugs[activeLesson.slug] !== undefined
                  ? 'Re-verify Completion'
                  : 'Mark Lesson Complete'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
