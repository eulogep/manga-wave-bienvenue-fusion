import { useLocation } from 'react-router-dom';
import { useAmbientMotion } from '@/hooks/useAmbientMotion';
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

/**
 * Global GPU-accelerated decorative backdrop matching the "papier pulp" palette.
 * Disabled on reader routes (/read/...) and honors the global ambient motion toggle
 * as well as prefers-reduced-motion.
 */
export default function AmbientBackground() {
  const { pathname } = useLocation();
  const { moving } = useAmbientMotion();

  if (pathname.startsWith('/read/')) return null;

  return (
    <div
      className="mw-ambient-bg"
      aria-hidden="true"
      data-moving={moving ? 'true' : 'false'}
    >
      <div className="mw-ambient-orb mw-ambient-orb-1" />
      <div className="mw-ambient-orb mw-ambient-orb-2" />
      <div className="mw-ambient-orb mw-ambient-orb-3" />
      <div className="mw-ambient-halftone" />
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
    </div>
  );
}
