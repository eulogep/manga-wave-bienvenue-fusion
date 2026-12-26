import type { CSSProperties } from 'react';
import { useAmbientMotion, useAmbientTheme } from '@/hooks/useAmbientMotion';
import './ChristmasPaper.css';

const ARMS = 'M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9.5 3.8 12 6.3l2.5-2.5M9.5 20.2l2.5-2.5 2.5 2.5M3.6 10.2 7 9.3l-.9-3.4M20.4 13.8l-3.4.9.9 3.4M20.4 10.2 17 9.3l.9-3.4M3.6 13.8l3.4.9-.9 3.4';

/** Flat snowflake cut from white paper, outlined in ink so it reads on any cover. */
export const PaperFlake = () => (
  <svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={ARMS} stroke="#131216" strokeWidth="4.4" />
    <path d={ARMS} stroke="#f7f5f2" strokeWidth="2" />
  </svg>
);

// left %, size px, fall s, head start s, sideways drift px
const FLAKES = [
  [3, 26, 15, 2, 18], [13, 16, 19, 11, -14], [22, 34, 13, 7, 22], [33, 18, 21, 16, -18],
  [42, 24, 16, 4, 16], [52, 14, 22, 9, -12], [60, 30, 14, 12, -22], [70, 18, 18, 1, 14],
  [79, 26, 15, 9, 20], [87, 16, 20, 15, -16], [94, 32, 14, 5, -20],
] as const;

/** Snow for a positioned parent holding pictures only: it passes in front, so keep it off text. */
export function PaperSnow() {
  const { moving } = useAmbientMotion();
  const { theme } = useAmbientTheme();
  if (theme !== 'christmas') return null;
  return (
    <div className="mw-paper-snow" data-moving={moving} aria-hidden="true">
      {FLAKES.map(([left, size, fall, start, drift]) => (
        <span key={left} style={{ left: `${left}%`, width: size, height: size, animationDuration: `${fall}s`, animationDelay: `-${start}s`, '--drift': `${drift}px` } as CSSProperties}>
          <PaperFlake />
        </span>
      ))}
    </div>
  );
}

/** Paper pennants hanging from the header. */
export function PaperGarland() {
  const { theme } = useAmbientTheme();
  return theme === 'christmas' ? <div className="mw-paper-garland" aria-hidden="true" /> : null;
}

/** Snow settled along the slanted cut of the home spotlight. */
export function SnowBank() {
  const { theme } = useAmbientTheme();
  if (theme !== 'christmas') return null;
  return (
    <svg className="mw-snow-bank" viewBox="0 0 1000 80" preserveAspectRatio="none" aria-hidden="true">
      <path d="M-5 60C60 40 130 42 200 50S330 30 410 38S540 20 620 28S740 12 820 17S940 4 1005 10V85H-5Z" fill="#f7f5f2" stroke="#131216" strokeWidth="3" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
