import { useEffect, useRef, useState, type ReactNode } from 'react';

type Props = { children: ReactNode; className?: string };

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Fades and lifts its content in the first time it scrolls into view.
 * Content above the fold, browsers without IntersectionObserver and visitors
 * who ask for reduced motion see it straight away. Only opacity, transform and
 * filter change, so the layout never moves (no CLS).
 */
const Reveal = ({ children, className = '' }: Props) => {
  const ref = useRef<HTMLDivElement>(null);
  const [revealed, setRevealed] = useState(() => typeof IntersectionObserver === 'undefined' || prefersReducedMotion());

  useEffect(() => {
    const node = ref.current;
    if (revealed || !node) return;
    if (node.getBoundingClientRect().top < window.innerHeight) { setRevealed(true); return; }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) { setRevealed(true); observer.disconnect(); }
    }, { rootMargin: '0px 0px -8% 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [revealed]);

  return <div ref={ref} className={`mw-reveal ${className}`} data-revealed={revealed ? 'true' : 'false'}>{children}</div>;
};

export default Reveal;
