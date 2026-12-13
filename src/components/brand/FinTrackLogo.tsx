import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

interface FinTrackLogoProps {
  size?: 'sm' | 'md' | 'lg';
  tone?: 'dark' | 'light';
  subtitle?: string;
}

export const FinTrackLogo: React.FC<FinTrackLogoProps> = ({
  size = 'md',
  tone = 'dark',
  subtitle,
}) => {
  const prefersReduced = useReducedMotion();

  const iconSizes = {
    sm: 'w-7 h-7',
    md: 'w-9 h-9',
    lg: 'w-11 h-11',
  };

  const textSizes = {
    sm: 'text-base',
    md: 'text-lg',
    lg: 'text-2xl',
  };

  const primaryText = tone === 'light' ? 'text-white' : 'text-[#0F172A]';
  const accentText = tone === 'light' ? 'text-emerald-400' : 'text-[#10B981]';
  const subText = tone === 'light' ? 'text-slate-300' : 'text-slate-500';

  return (
    <div className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none group">
      <motion.div
        whileHover={prefersReduced ? undefined : { rotateY: 14, rotateX: -10, scale: 1.05 }}
        transition={{ type: 'spring', stiffness: 360, damping: 22 }}
        style={{ transformStyle: 'preserve-3d' }}
        className={`${iconSizes[size]} relative shrink-0`}
      >
        <svg viewBox="0 0 40 40" className="w-full h-full drop-shadow-sm" aria-hidden="true">
          <defs>
            <linearGradient id="ftBaseGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0F172A" />
              <stop offset="100%" stopColor="#1E293B" />
            </linearGradient>
            <linearGradient id="ftPrismGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#4F46E5" />
              <stop offset="100%" stopColor="#10B981" />
            </linearGradient>
          </defs>
          {/* Architectural rounded obsidian vault plate */}
          <rect
            x="2"
            y="2"
            width="36"
            height="36"
            rx="10"
            fill={tone === 'light' ? '#1E293B' : 'url(#ftBaseGrad)'}
          />
          <rect
            x="2.5"
            y="2.5"
            width="35"
            height="35"
            rx="9.5"
            fill="none"
            stroke="rgba(255,255,255,0.14)"
            strokeWidth="1"
          />
          {/* Isometric ascending FinTrack trajectory bars */}
          <rect x="9.5" y="22" width="4.5" height="9" rx="1.6" fill="#94A3B8" opacity="0.85" />
          <rect x="16.5" y="16" width="4.5" height="15" rx="1.6" fill="#4F46E5" />
          <rect x="23.5" y="10" width="4.5" height="21" rx="1.6" fill="url(#ftPrismGrad)" />
          {/* Precision kinetic ring arc */}
          <path
            d="M 8 15 C 14 9, 25 9, 31.5 14.5"
            fill="none"
            stroke="#10B981"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle cx="31.5" cy="14.5" r="2.1" fill="#34D399" />
        </svg>
      </motion.div>

      <div className="flex flex-col leading-none">
        <span className={`font-display font-extrabold tracking-tight ${textSizes[size]} ${primaryText}`}>
          Fin<span className={accentText}>Track</span>
        </span>
        {subtitle && (
          <span className={`text-[10px] font-medium tracking-wide mt-0.5 ${subText}`}>
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
};
