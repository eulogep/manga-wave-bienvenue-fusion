import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useAmbientTheme } from '@/hooks/useAmbientMotion';

const SeasonStrip = lazy(() => import('@/components/season/SeasonStrip'));
const space = <div className="mw-season-space" />;

/** Home slot for the season. Nothing loads outside its dates, nor before the reader gets close to it. */
export default function Season() {
  const { theme } = useAmbientTheme();
  const slot = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const open = theme === 'new-year';
  useEffect(() => {
    if (!open || near || !slot.current) return;
    // While the hero loads it is shorter, and this slot passes through the screen: only a stay counts.
    let timer = 0;
    const view = new IntersectionObserver(([entry]) => {
      window.clearTimeout(timer);
      if (entry.isIntersecting) timer = window.setTimeout(() => setNear(true), 700);
    }, { rootMargin: '60px' });
    view.observe(slot.current);
    return () => { window.clearTimeout(timer); view.disconnect(); };
  }, [open, near]);
  if (!open) return null;
  return <div ref={slot}>{near ? <Suspense fallback={space}><SeasonStrip /></Suspense> : space}</div>;
}
