import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { formatMoney, formatShortDate } from '../../lib/format.ts';

export const BalanceAreaChart: React.FC<{
  data: Array<{ date: string; balance: number }>;
  currency: string;
  height?: number;
  accentColor?: string;
}> = ({ data, currency, height = 200, accentColor = '#4F46E5' }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const prefersReduced = useReducedMotion();

  if (!data || data.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-slate-400">
        No balance history available yet.
      </div>
    );
  }

  const width = 620;
  const padX = 12;
  const padY = 18;
  const values = data.map((d) => d.balance);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = maxVal - minVal || Math.max(Math.abs(maxVal) * 0.1, 1);

  const pts = data.map((d, i) => {
    const x = padX + (i / Math.max(1, data.length - 1)) * (width - padX * 2);
    const y = height - padY - ((d.balance - minVal) / span) * (height - padY * 2);
    return { x, y, ...d };
  });

  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${height - padY} L ${pts[0].x.toFixed(1)} ${height - padY} Z`;

  const active = hoverIdx !== null ? pts[hoverIdx] : pts[pts.length - 1];
  const gradId = `balGrad-${accentColor.replace('#', '')}`;

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between text-xs text-slate-500">
        <span>{active ? formatShortDate(active.date) : ''}</span>
        <span className="font-mono-num font-semibold text-sm text-[#0F172A]">
          {active ? formatMoney(active.balance, currency) : ''}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accentColor} stopOpacity="0.18" />
            <stop offset="100%" stopColor={accentColor} stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <line x1={padX} y1={padY} x2={width - padX} y2={padY} stroke="#E2E8F0" strokeDasharray="3 3" />
        <line
          x1={padX}
          y1={height / 2}
          x2={width - padX}
          y2={height / 2}
          stroke="#E2E8F0"
          strokeDasharray="3 3"
        />
        <line x1={padX} y1={height - padY} x2={width - padX} y2={height - padY} stroke="#E2E8F0" />

        <motion.path
          d={areaPath}
          fill={`url(#${gradId})`}
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.45 }}
        />
        <motion.path
          d={linePath}
          fill="none"
          stroke={accentColor}
          strokeWidth="2.4"
          strokeLinejoin="round"
          strokeLinecap="round"
          initial={prefersReduced ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        />

        {active && (
          <>
            <line
              x1={active.x}
              y1={padY}
              x2={active.x}
              y2={height - padY}
              stroke="#94A3B8"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
            <circle cx={active.x} cy={active.y} r="6.5" fill={accentColor} fillOpacity="0.14" />
            <circle cx={active.x} cy={active.y} r="4.2" fill="#FFFFFF" stroke={accentColor} strokeWidth="2.2" />
          </>
        )}

        {pts.map((p, idx) => (
          <rect
            key={p.date}
            x={p.x - (width / pts.length) / 2}
            y={0}
            width={width / pts.length}
            height={height}
            fill="transparent"
            onMouseEnter={() => setHoverIdx(idx)}
          />
        ))}
      </svg>
    </div>
  );
};

export const IncomeExpenseBarChart: React.FC<{
  data: Array<{ label: string; income: number; expense: number }>;
  currency: string;
}> = ({ data, currency }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const prefersReduced = useReducedMotion();

  if (!data || data.length === 0) {
    return (
      <div className="h-52 flex items-center justify-center text-xs text-slate-400">
        Record income or expenses to view cash-flow comparisons.
      </div>
    );
  }

  const maxVal = Math.max(...data.flatMap((d) => [d.income, d.expense]), 1);
  const active = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs min-h-[20px]">
        <div className="flex items-center gap-4 text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#10B981] inline-block" />
            <span>Income</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#0F172A] inline-block" />
            <span>Expenses</span>
          </span>
        </div>
        {active && (
          <div className="font-mono-num text-xs text-[#0F172A] flex items-center gap-3">
            <span className="text-slate-500">{active.label}</span>
            <span className="text-[#10B981]">+{formatMoney(active.income, currency, true)}</span>
            <span>-{formatMoney(active.expense, currency, true)}</span>
          </div>
        )}
      </div>

      <div className="h-44 flex items-end gap-2 pt-4 pb-1 border-b border-slate-200">
        {data.map((item, idx) => {
          const incH = Math.max(2, (item.income / maxVal) * 140);
          const expH = Math.max(2, (item.expense / maxVal) * 140);
          return (
            <div
              key={item.label}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="flex-1 flex flex-col items-center gap-1.5 min-w-0 group cursor-default"
            >
              <div className="w-full flex items-end justify-center gap-1 h-[144px]">
                <motion.div
                  initial={prefersReduced ? false : { height: 0 }}
                  animate={{ height: `${item.income > 0 ? incH : 2}px` }}
                  transition={{ duration: 0.45, delay: idx * 0.03, ease: [0.22, 1, 0.36, 1] }}
                  className="w-2.5 sm:w-3.5 rounded-t bg-[#10B981] transition-opacity group-hover:opacity-85"
                />
                <motion.div
                  initial={prefersReduced ? false : { height: 0 }}
                  animate={{ height: `${item.expense > 0 ? expH : 2}px` }}
                  transition={{ duration: 0.45, delay: idx * 0.03 + 0.04, ease: [0.22, 1, 0.36, 1] }}
                  className="w-2.5 sm:w-3.5 rounded-t bg-[#0F172A] transition-opacity group-hover:opacity-85"
                />
              </div>
              <span className="text-[11px] text-slate-500 truncate max-w-full">{item.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const CategoryDonutChart: React.FC<{
  data: Array<{ name: string; amount: number; color: string }>;
  currency: string;
}> = ({ data, currency }) => {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const total = data.reduce((s, d) => s + d.amount, 0);

  if (!data || data.length === 0 || total <= 0) {
    return (
      <div className="h-48 flex items-center justify-center text-xs text-slate-400">
        No expense categories recorded in this period.
      </div>
    );
  }

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="grid sm:grid-cols-12 gap-5 items-center">
      <div className="sm:col-span-5 flex justify-center">
        <div className="relative w-40 h-40">
          <svg viewBox="0 0 150 150" className="w-full h-full -rotate-90">
            {data.slice(0, 7).map((item, idx) => {
              const frac = item.amount / total;
              const dash = frac * circumference;
              const currentOffset = offset;
              offset += dash;
              return (
                <circle
                  key={item.name}
                  cx="75"
                  cy="75"
                  r={radius}
                  fill="none"
                  stroke={item.color || '#0F172A'}
                  strokeWidth={activeIdx === idx ? 19 : 14}
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeDashoffset={-currentOffset}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onMouseLeave={() => setActiveIdx(null)}
                  className="transition-all duration-200 cursor-pointer"
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-3">
            <span className="text-[11px] text-slate-500 truncate max-w-full">
              {activeIdx !== null && data[activeIdx] ? data[activeIdx].name : 'Total Spent'}
            </span>
            <span className="font-mono-num text-sm font-semibold text-[#0F172A]">
              {formatMoney(
                activeIdx !== null && data[activeIdx] ? data[activeIdx].amount : total,
                currency,
                true,
              )}
            </span>
          </div>
        </div>
      </div>

      <div className="sm:col-span-7 space-y-2.5 max-h-48 overflow-y-auto pr-1">
        {data.slice(0, 7).map((item, idx) => {
          const pct = Math.round((item.amount / total) * 1000) / 10;
          return (
            <div
              key={item.name}
              onMouseEnter={() => setActiveIdx(idx)}
              onMouseLeave={() => setActiveIdx(null)}
              className={`flex items-center justify-between text-xs py-1.5 px-2 rounded-lg transition-colors cursor-default ${
                activeIdx === idx ? 'bg-slate-50' : ''
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: item.color || '#0F172A' }}
                />
                <span className="text-slate-700 truncate">{item.name}</span>
              </div>
              <div className="flex items-center gap-2 font-mono-num shrink-0 ml-2">
                <span className="text-slate-400">{pct}%</span>
                <span className="font-semibold text-[#0F172A]">
                  {formatMoney(item.amount, currency)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
