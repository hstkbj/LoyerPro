import React from 'react';
import { cn } from '../../lib/utils';

interface LogoProps {
  className?: string;
  /** Version blanche, pour fond sombre ou coloré. */
  light?: boolean;
  showText?: boolean;
}

/** Affiche le symbole original de Daheemo, conservé dans son rapport exact. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 566 452" className={className} role="img" aria-label="Daheemo" xmlns="http://www.w3.org/2000/svg">
      <image href="/logo-artwork.png" width="566" height="452" preserveAspectRatio="xMidYMid meet" />
    </svg>
  );
}

export function Logo({ className, light = false, showText = true }: LogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <LogoMark className="h-9 w-auto shrink-0" />
      {showText && (
        <span className={cn('font-display text-[1.45rem] font-bold leading-none tracking-tight', light ? 'text-white' : 'text-ink')}>
          Daheemo
        </span>
      )}
    </span>
  );
}
