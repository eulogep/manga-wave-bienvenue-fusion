import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Check, ChevronLeft, ChevronRight, Dices, Plus, Star } from 'lucide-react';
import MangaCover from '@/components/MangaCover';
import type { FeaturedWork } from '@/domain/featuredManga';
import { discoveryStatusLabel } from '@/domain/discoveryPresentation';
import { useAuth } from '@/hooks/useAuth';
import { useFavorites, useManga } from '@/hooks/useManga';
import { useToast } from '@/hooks/use-toast';
import './FeaturedMangaCarousel.css';
import { genreLabel } from '@/domain/genres';
import { PaperSnow, SnowBank } from '@/components/motion/ChristmasPaper';
import InkBackdrop from '@/components/InkBackdrop';
import { MOODS, moodForGenres, synopsisHook, typeGloss } from '@/domain/mangaMood';
import { useSynopses } from '@/hooks/useSynopses';
import { useAmbientMotion } from '@/hooks/useAmbientMotion';

const VISIBLE_PANELS = 5;
const HERO_FOCUS = { x: 0.6, y: 0.48 };

type Props = { items: FeaturedWork[]; loading?: boolean; failed?: boolean; onRetry?: () => void };
export default function FeaturedMangaCarousel({ items, loading, failed, onRetry }: Props) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [origin, setOrigin] = useState({ x: 0.6, y: 0.5 });
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const lastSwipe = useRef(-Infinity);
  const { user } = useAuth();
  const { favorites } = useManga();
  const { toggleFavorite } = useFavorites();
  const { toast } = useToast();
  const activeIndex = Math.max(0, items.findIndex(({ work }) => work.id === selectedId));
  const active = items[activeIndex];
  const activeInList = active ? favorites.includes(active.work.id) : false;

  const mood = active ? moodForGenres(active.work.genre) : MOODS.coeur;
  const synopses = useSynopses(items.map(({ work }) => work.id));
  const hook = active ? synopsisHook(synopses.data?.get(active.work.id)) : null;

  /** The next paper spreads from the panel that was touched, or from the side the page turns to. */
  const select = (id: number, target?: Element | null) => {
    const box = section.current?.getBoundingClientRect();
    const from = target?.getBoundingClientRect();
    setOrigin(box && from
      ? { x: (from.left + from.width / 2 - box.left) / box.width, y: (from.top + from.height / 2 - box.top) / box.height }
      : { x: 0.6, y: 0.5 });
    setSelectedId(id);
  };
  const move = (step: number) => {
    if (!items.length) return;
    select(items[(activeIndex + step + items.length) % items.length].work.id,
      stage.current?.querySelector(step > 0 ? '[data-offset="1"]' : '[data-offset="0"]'));
  };
  const drag = (distance: number | null) => {
    stage.current?.toggleAttribute('data-dragging', distance !== null);
    stage.current?.style.setProperty('--drag', `${distance ? Math.max(-90, Math.min(90, distance * 0.5)) : 0}px`);
  };
  const tilt = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === 'touch') return;
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--px', ((event.clientX - box.left) / box.width - 0.5).toFixed(3));
    event.currentTarget.style.setProperty('--py', ((event.clientY - box.top) / box.height - 0.5).toFixed(3));
  };

  // Autoplay: the active mark fills, then the page turns. It waits while the
  // visitor points at, focuses or leaves the carousel, and stops with the
  // backdrop's own pause button or the system's reduced-motion setting.
  const { moving } = useAmbientMotion();
  const [held, setHeld] = useState({ hover: false, focus: false, away: false, hidden: document.hidden });
  useEffect(() => {
    const onVisibility = () => setHeld((value) => ({ ...value, hidden: document.hidden }));
    document.addEventListener('visibilitychange', onVisibility);
    const observer = typeof IntersectionObserver === 'undefined' ? null
      : new IntersectionObserver(([entry]) => setHeld((value) => ({ ...value, away: !entry.isIntersecting })), { threshold: 0.25 });
    if (section.current) observer?.observe(section.current);
    return () => { document.removeEventListener('visibilitychange', onVisibility); observer?.disconnect(); };
  }, []);
  const autoplay = items.length > 1 && moving;
  const paused = held.hover || held.focus || held.away || held.hidden;

  const handleToggleQuickList = async () => {
    if (!active) return;
    if (!user) {
      toast({ title: 'Connexion requise', description: 'Connecte-toi pour enregistrer ce titre dans ta liste.' });
      return;
    }
    try {
      await toggleFavorite.mutateAsync(active.work.id);
      toast({
        title: activeInList ? 'Retiré de ta liste' : 'Ajouté à ta liste',
        description: active.work.title,
      });
    } catch {
      toast({ variant: 'destructive', title: 'Erreur', description: 'Impossible de mettre à jour ta liste.' });
    }
  };

  return <section ref={section} className="mw-spotlight" data-mood={mood.key} style={{ '--pulp': mood.paper } as CSSProperties} onPointerMove={tilt}
    data-autoplay={autoplay} data-paused={paused}
    onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHeld((value) => ({ ...value, hover: true })); }}
    onPointerLeave={(event) => { if (event.pointerType === 'mouse') setHeld((value) => ({ ...value, hover: false })); }}
    onFocus={(event) => { if (event.target.matches(':focus-visible')) setHeld((value) => ({ ...value, focus: true })); }}
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setHeld((value) => ({ ...value, focus: false })); }}
    onAnimationEnd={(event) => { if (autoplay && event.animationName === 'mw-dot-fill') move(1); }}
    aria-labelledby="spotlight-heading" aria-roledescription="carrousel"
    onKeyDown={(event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault(); move(event.key === 'ArrowRight' ? 1 : -1);
      }
    }}>
    <InkBackdrop mood={mood.key} focus={HERO_FOCUS} origin={origin} layoutKey={active ? 'ready' : 'empty'} />
    <SnowBank />
    <div className="mw-spotlight-inner">
      <header className="mw-spotlight-heading">
        <h1 id="spotlight-heading">À l’affiche</h1>
        <Link to="/random" className="mw-spotlight-explore"><Dices size={18} aria-hidden="true" /> Page surprise</Link>
      </header>
      {!active ? <div className="mw-spotlight-empty" role="status" aria-busy={loading}>
        <p>{loading ? 'Préparation de la sélection…' : failed ? 'La sélection est momentanément indisponible.' : 'De nouvelles découvertes arrivent bientôt.'}</p>
        {failed && <button onClick={onRetry}>Réessayer</button>}
      </div> : <>
        <div ref={stage} className="mw-spotlight-stage" data-testid="spotlight-stage"
          onTouchStart={(event) => { const touch = event.touches[0]; start.current = { x: touch.clientX, y: touch.clientY }; }}
          onTouchMove={(event) => {
            if (!start.current) return;
            const touch = event.touches[0]; const dx = touch.clientX - start.current.x;
            if (Math.abs(dx) > Math.abs(touch.clientY - start.current.y)) drag(dx);
          }}
          onTouchEnd={(event) => {
            drag(null);
            if (!start.current) return;
            const touch = event.changedTouches[0];
            const dx = touch.clientX - start.current.x; const dy = touch.clientY - start.current.y;
            if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) { move(dx < 0 ? 1 : -1); lastSwipe.current = performance.now(); }
            start.current = null;
          }} onTouchCancel={() => { drag(null); start.current = null; }}
          onClickCapture={(event) => { if (performance.now() - lastSwipe.current < 350) { event.preventDefault(); event.stopPropagation(); } }}>
          {items.map(({ work, badge }, index) => {
            const rank = (index - activeIndex + items.length) % items.length;
            if (rank >= VISIBLE_PANELS) return null;
            const current = rank === 0;
            const style = { '--rank': rank, zIndex: VISIBLE_PANELS - rank } as CSSProperties;
            return <div key={work.id} className="mw-spotlight-card" data-offset={rank} style={style}>
              <Link to={`/manga/${work.id}`} tabIndex={current ? 0 : -1}
                aria-label={current ? `Voir la fiche de ${work.title}` : `Afficher ${work.title}`} aria-current={current ? 'true' : undefined}
                onClick={(event) => { if (!current) { event.preventDefault(); select(work.id, event.currentTarget); } }}>
                <MangaCover src={work.cover_image} alt={current ? `Couverture de ${work.title}` : ''} loading={rank <= 2 ? 'eager' : 'lazy'} priority={current} deferProxy className="mw-spotlight-cover" />
                {current && <span className="mw-spotlight-badge">{badge}</span>}
              </Link>
            </div>;
          })}
          <PaperSnow />
          <p key={active.work.id} className="mw-spotlight-sound">
            <span lang="ja" aria-hidden="true">{[...mood.kana].map((kana, index) => <b key={index} style={{ '--i': index } as CSSProperties}>{kana}</b>)}</span>
            <small><i>{mood.romaji}</i> : {mood.gloss}</small>
          </p>
        </div>
        <div className="mw-spotlight-details" data-quiet>
          <div className="mw-spotlight-description" aria-live={autoplay && !paused ? 'off' : 'polite'} aria-atomic="true">
            <h2 data-long={active.work.title.length > 30}>{active.work.title}</h2>
            <p className="mw-spotlight-meta">{[typeGloss(active.work.manga_type), ...active.work.genre.slice(0, 2).map(genreLabel), discoveryStatusLabel(active.work.status)].filter(Boolean).join(' · ')}
              {active.work.rating !== null && active.work.rating > 0 && <span className="mw-spotlight-rating"><Star size={16} aria-hidden="true" /> <span aria-label={`Note : ${active.work.rating}`}>{active.work.rating.toFixed(1)}</span></span>}
            </p>
            {hook && <p className="mw-spotlight-hook" lang={hook.lang || undefined}>{hook.text}{hook.lang === 'en' && <span lang="fr"> (synopsis en anglais)</span>}</p>}
          </div>
          <div className="mw-spotlight-actions">
            <Link className="mw-spotlight-read" to={`/manga/${active.work.id}?read=1`}><BookOpen size={18} /> Lire maintenant</Link>
            <Link className="mw-spotlight-detail" to={`/manga/${active.work.id}`}>Voir la fiche</Link>
            <button
              type="button"
              className={`mw-spotlight-list ${activeInList ? 'is-saved' : ''}`}
              aria-pressed={activeInList}
              onClick={() => void handleToggleQuickList()}
            >
              {activeInList ? <Check size={17} /> : <Plus size={17} />}
              {activeInList ? 'Dans ma liste' : 'Ma liste'}
            </button>
          </div>
          {items.length > 1 && <div className="mw-spotlight-nav">
            <button type="button" className="mw-spotlight-arrow mw-spotlight-prev" aria-label="Œuvre précédente" onClick={() => move(-1)}><ChevronLeft /></button>
            <div className="mw-spotlight-dots" aria-label="Choisir une œuvre">
            {items.map(({ work }, index) => <button key={work.id} aria-label={`Afficher ${work.title}`} aria-current={index === activeIndex ? 'true' : undefined} onClick={(event) => select(work.id, event.currentTarget)}><span /></button>)}
            </div>
            <button type="button" className="mw-spotlight-arrow mw-spotlight-next" aria-label="Œuvre suivante" onClick={() => move(1)}><ChevronRight /></button>
          </div>}
        </div>
      </>}
    </div>
  </section>;
}
