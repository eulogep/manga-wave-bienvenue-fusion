import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import Plate from '@/components/season/Plate';
import { useAmbientTheme } from '@/hooks/useAmbientMotion';
import { syncSeasonClock } from '@/lib/seasonClock';
import './SeasonStrip.css';

/** The plate laid out in one row, on the home page. */
export default function SeasonStrip() {
  const { phase } = useAmbientTheme();
  useEffect(() => { void syncSeasonClock(); }, []);
  const open = phase === 'first-panel';
  return (
    <section className="mw-season-strip" aria-labelledby="season-strip-title">
      <Plate shape="strip" control={false}>
        <Link to="/2027" className="mw-season-link">
          <span className="mw-season-card">
            <h2 id="season-strip-title">{open ? 'La première case' : 'La dernière case'}</h2>
            <span>{open ? 'Prends la plume' : 'Voir la planche entière'}</span>
          </span>
        </Link>
      </Plate>
    </section>
  );
}
