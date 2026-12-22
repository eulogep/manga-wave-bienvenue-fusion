import { useMemo, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import MagazineCover from '@/components/universe/MagazineCover';
import WallBoard from '@/components/universe/WallBoard';
import { composeIssue, currentIssueNumber } from '@/domain/kiosque';
import { starterWall } from '@/domain/wall';
import { useCanonicalSearch } from '@/hooks/useCanonicalSearch';
import { useManga } from '@/hooks/useManga';
import { readSavedWall } from '@/hooks/useWall';
import { starterWorks } from '@/lib/starterWorks';
import './UniverseSection.css';

/** The two doors out of the catalogue: this week's magazine and the reader's own wall. */
export default function UniverseSection() {
  const catalog = useCanonicalSearch(true);
  const { favorites } = useManga();
  const issue = useMemo(() => composeIssue(catalog.data || [], currentIssueNumber()), [catalog.data]);
  const works = useMemo(() => new Map((catalog.data || []).filter((work) => work.content_rating !== 'erotica').map((work) => [work.id, work])), [catalog.data]);
  const saved = useMemo(() => readSavedWall(), []);
  const mine = Boolean(saved?.items.length);
  const wall = useMemo(() => (mine && saved ? saved : starterWall(starterWorks(catalog.data || [], favorites), 'paysage')), [mine, saved, catalog.data, favorites]);

  return (
    <section className="mw-doors section-padding" aria-label="L’univers Manga Wave">
      <div className="container mx-auto mw-doors-grid">
        <Link to="/kiosque" className="mw-door mw-door-kiosk" style={{ '--pulp': issue?.mood.paper || 'var(--pulp-jaune)' } as CSSProperties}>
          <span className="mw-door-text">
            <strong>Le Kiosque</strong>
            <span>Wave Hebdo nº {currentIssueNumber()} est sorti : six histoires, une par émotion.</span>
            <b>Ouvrir le numéro <ArrowRight size={18} aria-hidden="true" /></b>
          </span>
          <span className="mw-door-mag">{issue && <MagazineCover issue={issue} />}</span>
        </Link>
        <Link to="/mur" className="mw-door mw-door-wall">
          <span className="mw-door-board"><WallBoard wall={wall} works={works} mode="still" /></span>
          <span className="mw-door-text">
            <strong>Mon mur</strong>
            <span>{mine ? 'Ton mur t’attend, comme tu l’as laissé.' : 'Colle tes couvertures préférées et montre-les à tes amis.'}</span>
            <b>{mine ? 'Continuer mon mur' : 'Décorer mon mur'} <ArrowRight size={18} aria-hidden="true" /></b>
          </span>
        </Link>
      </div>
    </section>
  );
}
