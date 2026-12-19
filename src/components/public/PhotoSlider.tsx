import React, { useEffect, useRef, useState } from 'react';

interface PhotoSliderProps {
  photos: string[];
  alt: string;
  /** Délai entre deux photos (ms). */
  interval?: number;
  /** Mode contrôlé (page détail : les miniatures pilotent le carrousel). */
  index?: number;
  onIndexChange?: (i: number) => void;
  max?: number;
  dots?: boolean;
  width?: number;
  height?: number;
  className?: string;
}

/** Carrousel lent à fondu enchaîné : les photos défilent seules, sans bouton. */
export function PhotoSlider({ photos, alt, interval = 4500, index, onIndexChange, max = 8, dots = true, width, height, className = '' }: PhotoSliderProps) {
  const list = photos.slice(0, max);
  const controlled = typeof index === 'number';
  const [inner, setInner] = useState(0);
  const current = controlled ? Math.min(index as number, Math.max(list.length - 1, 0)) : inner;
  const [paused, setPaused] = useState(false);
  const cur = useRef(current);
  cur.current = current;
  const cb = useRef(onIndexChange);
  cb.current = onIndexChange;

  useEffect(() => {
    if (list.length < 2 || paused) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    // départ décalé pour que les cartes d'une même liste ne défilent pas toutes en même temps
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(() => {
      timer = setInterval(() => {
        const next = (cur.current + 1) % list.length;
        if (controlled) cb.current?.(next); else setInner(next);
      }, interval);
    }, controlled ? 0 : Math.random() * 1500);
    return () => { clearTimeout(start); if (timer) clearInterval(timer); };
  }, [list.length, paused, interval, controlled, current]);

  if (!list.length) return null;
  return (
    <div className={`absolute inset-0 ${className}`} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      {list.map((url, i) => (
        <img
          key={url + i}
          src={url}
          alt={i === current ? alt : ''}
          aria-hidden={i !== current}
          loading={i === 0 ? 'lazy' : 'lazy'}
          decoding="async"
          width={width}
          height={height}
          referrerPolicy="no-referrer"
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ease-in-out ${i === current ? 'opacity-100' : 'opacity-0'}`}
        />
      ))}
      {dots && list.length > 1 && (
        <div className="pointer-events-none absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1">
          {list.map((_, i) => (
            <span key={i} className={`h-1.5 rounded-full bg-white shadow transition-all duration-500 ${i === current ? 'w-4 opacity-100' : 'w-1.5 opacity-60'}`} />
          ))}
        </div>
      )}
    </div>
  );
}
