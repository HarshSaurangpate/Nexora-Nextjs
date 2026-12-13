'use client';

import React, { useId } from 'react';

interface NexoraLogoProps {
  size?: 'sm' | 'md' | 'lg';
  iconOnly?: boolean;
  subtitle?: string;
  showTagline?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: { box: 'w-9 h-9 rounded-xl', svg: 20, title: 'text-base', sub: 'text-[10px]' },
  md: { box: 'w-11 h-11 rounded-2xl', svg: 24, title: 'text-xl', sub: 'text-[11px]' },
  lg: { box: 'w-13 h-13 rounded-2xl', svg: 28, title: 'text-2xl', sub: 'text-xs' },
};

export default function NexoraLogo({
  size = 'sm',
  iconOnly = false,
  subtitle,
  showTagline = false,
  className = '',
}: NexoraLogoProps) {
  const uid = useId().replace(/:/g, '');
  const gradId = `nx-grad-${uid}`;
  const dims = SIZE_MAP[size];

  return (
    <div className={`inline-flex items-center gap-2.5 min-w-0 ${className}`}>
      <div
        className={`${dims.box} bg-[#0B1020] border border-[#26324A] flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(139,92,246,0.22)]`}
        aria-hidden="true"
      >
        <svg
          width={dims.svg}
          height={dims.svg}
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient
              id={gradId}
              x1="4"
              y1="4"
              x2="28"
              y2="28"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#8B5CF6" />
              <stop offset="100%" stopColor="#22D3EE" />
            </linearGradient>
          </defs>
          {/* Left geometric pillar */}
          <path
            d="M6.5 25V7H10.5L21.5 21.5V7H25.5V25H21.5L10.5 10.5V25H6.5Z"
            fill={`url(#${gradId})`}
          />
          {/* Subtle AI orbital spark accent */}
          <circle cx="25.5" cy="5.5" r="2" fill="#22D3EE" />
        </svg>
      </div>

      {!iconOnly && (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 leading-none">
            <span
              className={`${dims.title} font-bold tracking-wider uppercase text-[var(--nx-text-primary)] truncate`}
            >
              NEXORA
            </span>
          </div>
          {subtitle ? (
            <span
              className={`${dims.sub} font-medium text-[var(--nx-text-secondary)] uppercase tracking-wider block mt-0.5 truncate`}
            >
              {subtitle}
            </span>
          ) : showTagline ? (
            <span
              className={`${dims.sub} font-medium text-[#22D3EE] block mt-0.5 truncate`}
            >
              Learn Beyond Boundaries.
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
}
