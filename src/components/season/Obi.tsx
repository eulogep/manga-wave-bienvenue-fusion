import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { X } from 'lucide-react';
import { countdownAt, STRIKES } from '@/domain/newYear';
import { useAmbientTheme } from '@/hooks/useAmbientMotion';
import { everyMinute, isPreview, useSeasonNow } from '@/lib/seasonClock';
import './Obi.css';

const KEY = 'mw-obi-2027';
const plural = (value: number, word: string) => `${value} ${word}${value > 1 ? 's' : ''}`;

function timeLeft(now: number): string {
  const { total, days, hours, minutes } = countdownAt(now);
  if (total <= STRIKES) return plural(total, 'seconde');
  if (days) return `${plural(days, 'jour')} et ${plural(hours, 'heure')}`;
  return hours ? `${plural(hours, 'heure')} et ${plural(minutes, 'minute')}` : plural(minutes, 'minute');
}

/**
 * The paper band wrapped around a Japanese book, across the top of every page but the Reader.
 * It scrolls away with the page and can be put aside; it comes back once, when 2027 opens.
 */
export default function Obi() {
  const { theme, phase } = useAmbientTheme();
  const { pathname } = useLocation();
  const now = useSeasonNow(everyMinute);
  const [put, setPut] = useState(() => { try { return window.localStorage.getItem(KEY); } catch { return null; } });
  if (theme !== 'new-year' || (phase !== 'last-panel' && phase !== 'first-panel') || put === phase || pathname === '/2027') return null;

  const hide = () => { setPut(phase); try { window.localStorage.setItem(KEY, phase); } catch { /* this visit only */ } };
  return (
    <aside className="mw-obi" data-phase={phase} aria-label="Nouvel An 2027" data-testid="season-obi">
      <Link to="/2027">
        {isPreview && <em>Aperçu</em>}
        {phase === 'last-panel'
          ? <><span>2026 se termine dans <strong>{timeLeft(now)}</strong></span><b>Voir la dernière case</b></>
          : <><span>La page est tournée, 2027 est à toi</span><b>Encrer la première case</b></>}
      </Link>
      <button type="button" onClick={hide} aria-label="Ranger le bandeau du Nouvel An"><X size={18} aria-hidden="true" /></button>
    </aside>
  );
}
