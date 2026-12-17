import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

type Props = { label: string; children: ReactNode[] };

/**
 * Swipeable row of cards with snap points and previous/next buttons, as on
 * most streaming home pages. Native scrolling keeps it smooth on touch and
 * trackpads; the buttons scroll by one visible page and hide when there is
 * nothing more to see on that side.
 */
const HorizontalRail = ({ label, children }: Props) => {
  const scroller = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  const update = useCallback(() => {
    const node = scroller.current;
    if (!node) return;
    setEdges({ start: node.scrollLeft <= 4, end: node.scrollLeft + node.clientWidth >= node.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    update();
    node.addEventListener('scroll', update, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(node);
    return () => { node.removeEventListener('scroll', update); observer?.disconnect(); };
  }, [update, children.length]);

  const page = (direction: 1 | -1) => {
    const node = scroller.current;
    if (!node) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    node.scrollBy({ left: direction * node.clientWidth * 0.9, behavior: reduce ? 'auto' : 'smooth' });
  };

  const button = 'mw-rail-arrow absolute top-[38%] z-20 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-[#0b1722]/90 text-white shadow-lg backdrop-blur md:flex';

  return (
    <div className="group/rail relative">
      <ul ref={scroller} aria-label={label} className="mw-rail hide-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain scroll-px-1 px-1 pb-2">
        {children.map((child, index) => (
          <li key={index} className="w-[44%] shrink-0 snap-start sm:w-[30%] md:w-[23%] lg:w-[calc((100%-5rem)/6)]">{child}</li>
        ))}
      </ul>
      {!edges.start && <button type="button" aria-label="Défiler vers la gauche" onClick={() => page(-1)} className={`${button} -left-3`}><ChevronLeft className="h-5 w-5" /></button>}
      {!edges.end && <button type="button" aria-label="Défiler vers la droite" onClick={() => page(1)} className={`${button} -right-3`}><ChevronRight className="h-5 w-5" /></button>}
    </div>
  );
};

export default HorizontalRail;
