import { useLocation } from 'react-router-dom';
import { useAmbientMotion, useAmbientTheme } from '@/hooks/useAmbientMotion';
import './AmbientBackground.css';

type ParticleSpec = {
  left: string;
  size: number;
  duration: string;
  delay: string;
  driftX: string;
  color: string;
  shape: 'dot' | 'diamond' | 'petal';
  opacity: number;
};

type SnowflakeSpec = {
  left: string;
  size: number;
  duration: string;
  delay: string;
  driftX: string;
  opacity: number;
  glyph: boolean;
};

type StarSpec = {
  left: string;
  top: string;
  size: number;
  delay: string;
  duration: string;
  color: string;
};

// Deterministic specs so renders are pure and stable across SSR/hydration.
const PARTICLES: readonly ParticleSpec[] = [
  { left: '4%', size: 6, duration: '24s', delay: '-2s', driftX: '34px', color: '#ffb7c5', shape: 'petal', opacity: 0.35 },
  { left: '11%', size: 4, duration: '31s', delay: '-14s', driftX: '-22px', color: '#ff4b33', shape: 'diamond', opacity: 0.3 },
  { left: '18%', size: 3, duration: '21s', delay: '-7s', driftX: '18px', color: '#f7f5f2', shape: 'dot', opacity: 0.28 },
  { left: '26%', size: 7, duration: '29s', delay: '-19s', driftX: '-36px', color: '#a5d3f2', shape: 'petal', opacity: 0.26 },
  { left: '34%', size: 4, duration: '26s', delay: '-4s', driftX: '28px', color: '#c9b8ee', shape: 'diamond', opacity: 0.3 },
  { left: '42%', size: 3, duration: '33s', delay: '-22s', driftX: '-16px', color: '#ffb7c5', shape: 'dot', opacity: 0.24 },
  { left: '49%', size: 6, duration: '27s', delay: '-11s', driftX: '40px', color: '#ff4b33', shape: 'petal', opacity: 0.26 },
  { left: '57%', size: 4, duration: '23s', delay: '-16s', driftX: '-28px', color: '#f7f5f2', shape: 'diamond', opacity: 0.25 },
  { left: '64%', size: 7, duration: '30s', delay: '-6s', driftX: '24px', color: '#ffb7c5', shape: 'petal', opacity: 0.32 },
  { left: '72%', size: 3, duration: '25s', delay: '-18s', driftX: '-32px', color: '#a5d3f2', shape: 'dot', opacity: 0.3 },
  { left: '79%', size: 5, duration: '34s', delay: '-9s', driftX: '20px', color: '#c9b8ee', shape: 'diamond', opacity: 0.28 },
  { left: '85%', size: 6, duration: '22s', delay: '-13s', driftX: '-24px', color: '#ff4b33', shape: 'petal', opacity: 0.28 },
  { left: '91%', size: 4, duration: '28s', delay: '-3s', driftX: '-18px', color: '#ffb7c5', shape: 'dot', opacity: 0.3 },
  { left: '96%', size: 5, duration: '32s', delay: '-25s', driftX: '-30px', color: '#f7f5f2', shape: 'diamond', opacity: 0.22 },
];

const SNOWFLAKES: readonly SnowflakeSpec[] = [
  { left: '2%', size: 3, duration: '18s', delay: '-2s', driftX: '22px', opacity: 0.55, glyph: false },
  { left: '6%', size: 12, duration: '24s', delay: '-11s', driftX: '-28px', opacity: 0.38, glyph: true },
  { left: '10%', size: 4, duration: '15s', delay: '-5s', driftX: '18px', opacity: 0.5, glyph: false },
  { left: '14%', size: 2, duration: '22s', delay: '-16s', driftX: '-16px', opacity: 0.42, glyph: false },
  { left: '18%', size: 5, duration: '14s', delay: '-9s', driftX: '26px', opacity: 0.6, glyph: false },
  { left: '22%', size: 11, duration: '26s', delay: '-3s', driftX: '-22px', opacity: 0.32, glyph: true },
  { left: '27%', size: 3, duration: '19s', delay: '-14s', driftX: '20px', opacity: 0.5, glyph: false },
  { left: '31%', size: 4, duration: '16s', delay: '-7s', driftX: '-24px', opacity: 0.58, glyph: false },
  { left: '35%', size: 2, duration: '25s', delay: '-19s', driftX: '14px', opacity: 0.4, glyph: false },
  { left: '39%', size: 13, duration: '23s', delay: '-12s', driftX: '30px', opacity: 0.36, glyph: true },
  { left: '43%', size: 3, duration: '17s', delay: '-1s', driftX: '-18px', opacity: 0.52, glyph: false },
  { left: '47%', size: 5, duration: '13s', delay: '-8s', driftX: '24px', opacity: 0.62, glyph: false },
  { left: '51%', size: 3, duration: '21s', delay: '-15s', driftX: '-20px', opacity: 0.46, glyph: false },
  { left: '55%', size: 10, duration: '25s', delay: '-6s', driftX: '20px', opacity: 0.34, glyph: true },
  { left: '59%', size: 4, duration: '16s', delay: '-17s', driftX: '-26px', opacity: 0.55, glyph: false },
  { left: '63%', size: 2, duration: '24s', delay: '-4s', driftX: '16px', opacity: 0.4, glyph: false },
  { left: '67%', size: 5, duration: '12s', delay: '-10s', driftX: '-22px', opacity: 0.6, glyph: false },
  { left: '71%', size: 14, duration: '26s', delay: '-20s', driftX: '28px', opacity: 0.38, glyph: true },
  { left: '75%', size: 3, duration: '18s', delay: '-13s', driftX: '-14px', opacity: 0.48, glyph: false },
  { left: '79%', size: 4, duration: '15s', delay: '-2s', driftX: '22px', opacity: 0.56, glyph: false },
  { left: '83%', size: 3, duration: '20s', delay: '-18s', driftX: '-24px', opacity: 0.45, glyph: false },
  { left: '87%', size: 11, duration: '23s', delay: '-7s', driftX: '-18px', opacity: 0.35, glyph: true },
  { left: '91%', size: 5, duration: '14s', delay: '-12s', driftX: '18px', opacity: 0.58, glyph: false },
  { left: '94%', size: 2, duration: '22s', delay: '-5s', driftX: '-16px', opacity: 0.44, glyph: false },
  { left: '97%', size: 4, duration: '17s', delay: '-14s', driftX: '-20px', opacity: 0.52, glyph: false },
  { left: '53%', size: 4, duration: '19s', delay: '-22s', driftX: '15px', opacity: 0.48, glyph: false },
];

const STARS: readonly StarSpec[] = [
  { left: '7%', top: '14%', size: 10, delay: '0s', duration: '4.2s', color: '#fde68a' },
  { left: '16%', top: '26%', size: 8, delay: '-1.5s', duration: '3.6s', color: '#f7f5f2' },
  { left: '29%', top: '12%', size: 9, delay: '-2.8s', duration: '5.1s', color: '#fbbf24' },
  { left: '41%', top: '22%', size: 7, delay: '-0.9s', duration: '3.9s', color: '#bae6fd' },
  { left: '54%', top: '11%', size: 11, delay: '-3.4s', duration: '4.6s', color: '#fde68a' },
  { left: '66%', top: '24%', size: 8, delay: '-1.2s', duration: '4.0s', color: '#f7f5f2' },
  { left: '74%', top: '13%', size: 10, delay: '-2.1s', duration: '4.8s', color: '#fbbf24' },
  { left: '84%', top: '28%', size: 7, delay: '-0.4s', duration: '3.5s', color: '#fde68a' },
  { left: '91%', top: '15%', size: 9, delay: '-3.0s', duration: '4.4s', color: '#bae6fd' },
  { left: '36%', top: '42%', size: 8, delay: '-1.8s', duration: '5.2s', color: '#fbbf24' },
];

const GARLAND_BULBS: readonly string[] = [
  '#fbbf24', '#ef4444', '#10b981', '#bae6fd',
  '#fbbf24', '#ef4444', '#10b981', '#bae6fd',
  '#fbbf24', '#ef4444', '#10b981', '#bae6fd',
];

/**
 * Global GPU-accelerated decorative backdrop matching the "papier pulp" palette,
 * switching automatically to a subtle Christmas snow/garland/stars ambience from
 * Dec 1 to Jan 6. Disabled on reader routes (/read/...) and honors reduced motion.
 */
export default function AmbientBackground() {
  const { pathname } = useLocation();
  const { moving } = useAmbientMotion();
  const { theme } = useAmbientTheme();

  if (pathname.startsWith('/read/')) return null;

  return (
    <div
      className="mw-ambient-bg"
      aria-hidden="true"
      data-moving={moving ? 'true' : 'false'}
      data-theme={theme}
    >
      <div className="mw-ambient-orb mw-ambient-orb-1" />
      <div className="mw-ambient-orb mw-ambient-orb-2" />
      <div className="mw-ambient-orb mw-ambient-orb-3" />
      <div className="mw-ambient-halftone" />

      {theme === 'christmas' ? (
        <>
          <div className="mw-christmas-garland">
            {GARLAND_BULBS.map((color, index) => (
              <span
                key={index}
                className="mw-garland-bulb"
                style={{
                  backgroundColor: color,
                  boxShadow: `0 0 18px 4px ${color}`,
                  animationDelay: `${-(index * 0.45)}s`,
                  top: `${index % 2 === 0 ? 4 : 16}px`,
                }}
              />
            ))}
          </div>
          <div className="mw-christmas-stars">
            {STARS.map((star, index) => (
              <span
                key={index}
                className="mw-christmas-star"
                style={{
                  left: star.left,
                  top: star.top,
                  fontSize: `${star.size}px`,
                  color: star.color,
                  animationDelay: star.delay,
                  animationDuration: star.duration,
                }}
              >
                ✦
              </span>
            ))}
          </div>
          <div className="mw-snow-layer">
            {SNOWFLAKES.map((flake, index) => (
              <span
                key={index}
                className={`mw-snow-flake ${flake.glyph ? 'mw-snow-flake-glyph' : 'mw-snow-flake-dot'}`}
                style={{
                  left: flake.left,
                  width: flake.glyph ? undefined : `${flake.size}px`,
                  height: flake.glyph ? undefined : `${flake.size}px`,
                  fontSize: flake.glyph ? `${flake.size}px` : undefined,
                  opacity: flake.opacity,
                  animationDuration: flake.duration,
                  animationDelay: flake.delay,
                  ['--mw-snow-drift' as string]: flake.driftX,
                }}
              >
                {flake.glyph ? '❄' : null}
              </span>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="mw-ambient-lines" />
          <div className="mw-ambient-particles">
            {PARTICLES.map((p, index) => (
              <span
                key={index}
                className={`mw-ambient-particle mw-ambient-particle-${p.shape}`}
                style={{
                  left: p.left,
                  width: `${p.size}px`,
                  height: p.shape === 'petal' ? `${Math.round(p.size * 1.45)}px` : `${p.size}px`,
                  animationDuration: p.duration,
                  animationDelay: p.delay,
                  backgroundColor: p.color,
                  opacity: p.opacity,
                  ['--mw-drift-x' as string]: p.driftX,
                }}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
