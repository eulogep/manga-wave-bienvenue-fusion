import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Pause, Play } from 'lucide-react';
import { countdownAt, NEW_YEAR, plateAt, type PlatePanel, type PlateUnit } from '@/domain/newYear';
import { layoutPanels, quadBox, type PlateShape, type Quad } from '@/domain/panelLayout';
import { useAmbientMotion } from '@/hooks/useAmbientMotion';
import { PlateEngine } from '@/lib/plateEngine';
import { everySecond, seasonNow, useSeasonNow } from '@/lib/seasonClock';
import './Plate.css';

const NAMES: Record<PlateUnit, [one: string, many: string]> = {
  days: ['jour', 'jours'], hours: ['heure', 'heures'], minutes: ['minute', 'minutes'], seconds: ['seconde', 'secondes'], strikes: ['coup de cloche', 'coups de cloche'],
};
const name = (unit: PlateUnit, value: number) => NAMES[unit][value > 1 ? 1 : 0];

/** Spoken version, by the minute: a screen reader is never interrupted every second. */
function spoken(now: number): string {
  const { total, days, hours, minutes } = countdownAt(now);
  if (total === 0) return 'Nous sommes en 2027.';
  if (total < 60) return 'Il reste moins d’une minute avant 2027.';
  const parts = [[days, 'days'], [hours, 'hours'], [minutes, 'minutes']].filter(([value]) => value) as [number, PlateUnit][];
  const words = parts.map(([value, unit]) => `${value} ${name(unit, value)}`);
  return `Il reste ${words.length > 1 ? `${words.slice(0, -1).join(', ')} et ${words[words.length - 1]}` : words[0]} avant 2027, heure de Paris.`;
}

/** Lettering goes to the foot of the panel, clear of its slanted left side. */
function lettering(panel: PlatePanel, quad: Quad, shape: PlateShape): CSSProperties {
  const box = quadBox(quad);
  const digits = String(panel.value).length;
  const room = Math.min(quad[1][0], quad[2][0]) - Math.max(quad[0][0], quad[3][0]);
  const size = panel.unit === 'strikes' && shape !== 'strip'
    ? Math.min(box.h * 0.27, (box.w * 0.55) / 2.3)
    : Math.min(box.h * (shape === 'strip' ? 0.38 : 0.31), (room * (shape === 'strip' ? 0.8 : 0.52)) / (Math.max(2, digits) * 0.8), 230);
  const foot = Math.min(quad[2][1], quad[3][1]);
  const lift = (quad[0][0] - quad[3][0]) * Math.min(1, (size * 1.5) / box.h);
  return { '--size': `${size}px`, transform: `translate(${Math.max(quad[3][0], quad[3][0] + lift) + size * 0.14 + 8}px, ${foot - 14}px) translateY(-100%)` } as CSSProperties;
}

type Props = { shape: 'page' | 'strip'; clock?: () => number; children?: ReactNode; control?: boolean };

/** The countdown itself: a manga page whose panels run out one by one. */
export default function Plate({ shape, clock = seasonNow, children, control = true }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<PlateEngine | null>(null);
  const { moving, reduced, toggle } = useAmbientMotion();
  const now = useSeasonNow(everySecond, clock);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [seen, setSeen] = useState(false);
  const plate: PlateShape = shape === 'strip' ? 'strip' : size && size.h > size.w ? 'tall' : 'wide';
  const panels = plateAt(now);
  const quads = size ? layoutPanels(panels.length, plate, size.w, size.h, PlateEngine.gutter(size.w)) : [];

  useEffect(() => {
    const box = host.current;
    if (!box || !canvas.current?.getContext('2d')) return;
    const drawing = new PlateEngine(canvas.current, clock, 'wide');
    engine.current = drawing;
    const measure = () => {
      const [w, h] = [box.clientWidth, box.clientHeight];
      setSize({ w, h });
      drawing.resize(w, h, shape === 'strip' ? 'strip' : h > w ? 'tall' : 'wide');
    };
    const resize = new ResizeObserver(measure);
    const view = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting));
    resize.observe(box); view.observe(box);
    return () => { drawing.stop(); resize.disconnect(); view.disconnect(); engine.current = null; };
  }, [clock, shape]);

  useEffect(() => {
    const sync = () => engine.current?.setMoving(moving && seen && !document.hidden);
    sync(); document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [moving, seen, clock, shape]);

  // The loop only runs while the drawing moves; otherwise each tick asks for the new state.
  useEffect(() => { if (seen) engine.current?.draw(); }, [now, seen]);

  return (
    <div ref={host} className="mw-plate" data-shape={plate} data-open={now >= NEW_YEAR.turns} data-testid="season-plate">
      <canvas ref={canvas} aria-hidden="true" />
      <p className="sr-only" role="timer">{spoken(now)}</p>
      <div className="mw-plate-numbers" aria-hidden="true">
        {size && panels.map((panel, index) => (
          <span key={panel.unit} className="mw-plate-number" data-unit={panel.unit} style={lettering(panel, quads[index], plate)}>
            <b key={panel.unit === 'strikes' ? panel.value : undefined}>{panel.unit === 'days' || panel.unit === 'strikes' ? panel.value : String(panel.value).padStart(2, '0')}</b>
            <small>{name(panel.unit, panel.value)}</small>
          </span>
        ))}
      </div>
      {children}
      {control && !reduced && (
        <button type="button" className="mw-plate-toggle" onClick={toggle} aria-label={moving ? 'Figer le dessin' : 'Animer le dessin'}>
          {moving ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
        </button>
      )}
    </div>
  );
}
