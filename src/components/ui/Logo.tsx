import React from 'react';
import { cn } from '../../lib/utils';

interface LogoProps {
  className?: string;
  /** Version blanche, pour fond sombre ou coloré. */
  light?: boolean;
  showText?: boolean;
}

/** Pictogramme Daheemo : épingle de localisation contenant un cœur en ruban. */
export function LogoMark({ className, light = false }: { className?: string; light?: boolean }) {
  const c1 = light ? '#ffffff' : '#EA5D6E';
  const c2 = light ? '#ffffff' : '#1F2937';
  return (
    <svg viewBox="0 0 64 76" className={className} role="img" aria-label="Daheemo" xmlns="http://www.w3.org/2000/svg">
      <g transform="translate(0 4)">
        <path d="M32 68 C32 68 8 44 8 28 A24 24 0 0 1 56 28 C56 44 32 68 32 68 Z" fill="none" stroke={c1} strokeWidth="7" strokeLinejoin="round" />
        <path d="M32 45 C22 40 12 30 18 22 C23 16 30 21 32 30 C34 21 41 16 46 22 C52 30 42 40 32 45 Z" fill="none" stroke={c2} strokeWidth="5.5" strokeLinejoin="round" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export function Logo({ className, light = false, showText = true }: LogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <LogoMark light={light} className="h-9 w-auto shrink-0" />
      {showText && (
        <span className={cn('font-display text-[1.45rem] font-bold leading-none tracking-tight', light ? 'text-white' : 'text-ink')}>
          Daheemo
        </span>
      )}
    </span>
  );
}
