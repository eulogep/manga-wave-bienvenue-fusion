import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { InkField } from '@/lib/inkField';
import { MOODS, type MoodKey } from '@/domain/mangaMood';
import { useAmbientMotion } from '@/hooks/useAmbientMotion';
import './InkBackdrop.css';

type Props = {
  mood: MoodKey;
  /** 'paper': ink drawn on the mood's tint. 'night': the tint drawn on ink, for pages with light text. */
  tone?: 'paper' | 'night';
  /** Where the drawing converges, 0..1. */
  focus?: { x: number; y: number };
  /** Where the next paper spreads from, 0..1. */
  origin?: { x: number; y: number };
  control?: boolean;
  /** Changes when the parent swaps in new text blocks to keep clear. */
  layoutKey?: string | number;
};

/** Decorative animated manga page. Its parent must be positioned; it fills it and follows its pointer. */
/* `data-quiet` on any text block inside the parent keeps the drawing away from it. */
export default function InkBackdrop({ mood, tone = 'paper', focus = { x: 0.5, y: 0.5 }, origin = { x: 0.6, y: 0.5 }, control = true, layoutKey }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engine = useRef<InkField | null>(null);
  const { moving, reduced, toggle } = useAmbientMotion();
  const [onScreen, setOnScreen] = useState(false);
  const { x: fx, y: fy } = focus;
  const { x: ox, y: oy } = origin;
  const paper = tone === 'paper' ? MOODS[mood].paper : '#131216';
  const ink = tone === 'paper' ? '#131216' : MOODS[mood].paper;
  const first = useRef({ mood, paper, ink });

  useEffect(() => {
    const canvas = canvasRef.current; const host = canvas?.parentElement;
    if (!canvas || !host || !canvas.getContext('2d')) return;
    const field = new InkField(canvas, first.current, { x: fx, y: fy });
    engine.current = field;
    const quiet = [...host.querySelectorAll('[data-quiet]')];
    const measure = () => {
      const box = host.getBoundingClientRect();
      field.setQuiet(quiet.map((element) => {
        const area = element.getBoundingClientRect();
        return { x: area.left - box.left, y: area.top - box.top, w: area.width, h: area.height };
      }));
    };
    const size = new ResizeObserver(() => { field.resize(host.clientWidth, host.clientHeight, { x: fx, y: fy }); measure(); });
    quiet.forEach((element) => size.observe(element));
    const view = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
    size.observe(host); view.observe(canvas);
    const follow = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const box = host.getBoundingClientRect();
      field.setPointer({ x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height });
    };
    const leave = () => field.setPointer(null);
    host.addEventListener('pointermove', follow, { passive: true }); host.addEventListener('pointerleave', leave);
    return () => {
      field.stop(); size.disconnect(); view.disconnect(); engine.current = null;
      host.removeEventListener('pointermove', follow); host.removeEventListener('pointerleave', leave);
    };
  }, [fx, fy, layoutKey]);

  useEffect(() => {
    first.current = { mood, paper, ink };
    engine.current?.setScene(first.current, { x: ox, y: oy });
  }, [mood, paper, ink, ox, oy, fx, fy, layoutKey]);

  useEffect(() => {
    const field = engine.current;
    if (!field) return;
    const sync = () => { if (moving && onScreen && !document.hidden) field.start(); else field.stop(); };
    sync(); document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [moving, onScreen, fx, fy, layoutKey]);

  return <>
    <canvas ref={canvasRef} className="mw-ink" aria-hidden="true" />
    {control && !reduced && (
      <button type="button" className="mw-ink-toggle" data-tone={tone} onClick={toggle} aria-label={moving ? 'Figer le décor animé' : 'Animer le décor'}>
        {moving ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
      </button>
    )}
  </>;
}
