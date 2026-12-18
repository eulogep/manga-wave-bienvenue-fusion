import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Compass, Dices, Home, Library, Play, Sparkles, X } from 'lucide-react';
import MangaCover from '@/components/MangaCover';
import { useAuth } from '@/hooks/useAuth';
import { useContinueReading } from '@/hooks/useReadingProgress';
import { pagesLeftLabel, resumeLocation } from '@/domain/readingMomentum';
import './ReadingDock.css';
import { formatChapterLabel } from '@/domain/documentMetadata';

/**
 * Keeps the current story one tap away on every page: a bookmark on desktop,
 * the centre of a thumb bar on mobile. Never shown inside the Reader.
 */
export default function ReadingDock() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { data: items = [] } = useContinueReading();
  const [dismissed, setDismissed] = useState(false);
  if (pathname.startsWith('/read/') || pathname.startsWith('/auth')) return null;

  const item = items[0];
  const left = item ? pagesLeftLabel(item) : null;
  const tab = (to: string) => (to === '/' ? pathname === '/' : pathname.startsWith(to)) ? 'page' as const : undefined;

  return <>
    {item && !dismissed && pathname !== '/' && (
      <aside className="mw-bookmark" aria-label="Lecture en cours">
        <Link to={resumeLocation(item)} className="mw-bookmark-link">
          <MangaCover src={item.coverImage || null} alt="" />
          <span>
            <strong>{item.mangaTitle}</strong>
            <small>{formatChapterLabel(item.chapterNumber)?.replace('Chapitre', 'Ch.')}{left ? ` · ${left}` : ''}</small>
          </span>
          <Play size={20} fill="currentColor" aria-hidden="true" />
        </Link>
        <button type="button" onClick={() => setDismissed(true)} aria-label="Masquer la lecture en cours"><X size={16} /></button>
      </aside>
    )}
    <div className="mw-tabs-space" aria-hidden="true" />
    <nav className="mw-tabs" aria-label="Navigation rapide">
      <Link to="/" aria-current={tab('/')}><Home size={21} aria-hidden="true" />Accueil</Link>
      <Link to="/search" aria-current={tab('/search')}><Compass size={21} aria-hidden="true" />Explorer</Link>
      {item
        ? <Link to={resumeLocation(item)} className="mw-tabs-main" aria-label={`Reprendre ${item.mangaTitle}, chapitre ${item.chapterNumber}`}><Play size={22} fill="currentColor" aria-hidden="true" />Reprendre</Link>
        : <Link to="/random" className="mw-tabs-main"><Dices size={22} aria-hidden="true" />Au hasard</Link>}
      <Link to="/pour-toi" aria-current={tab('/pour-toi')}><Sparkles size={21} aria-hidden="true" />Pour toi</Link>
      <Link to={user ? '/library' : '/auth'} aria-current={tab('/library')}><Library size={21} aria-hidden="true" />Mes séries</Link>
    </nav>
  </>;
}
