import { ArrowRight, BookOpen, Play, Trash2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import MangaCover from '@/components/MangaCover';
import { useContinueReading, useReadingHistoryActions } from '@/hooks/useReadingProgress';
import InkBackdrop from '@/components/InkBackdrop';
import WeekStrip from '@/components/WeekStrip';
import { useAuth } from '@/hooks/useAuth';
import { pagesLeftLabel, resumeLocation } from '@/domain/readingMomentum';
import './ContinueReading.css';
import { formatChapterLabel } from '@/domain/documentMetadata';

const LEAD_FOCUS = { x: 0.42, y: 0.5 };

const relativeDate = (value: string) => {
  const delta = Date.now() - new Date(value).getTime();
  const minutes = Math.max(1, Math.round(delta / 60_000));
  if (minutes < 60) return `Il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Il y a ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 30) return `Il y a ${days} j`;
  return new Date(value).toLocaleDateString('fr-FR');
};

const ContinueReadingSection = ({ hideWhenEmpty = false }: { hideWhenEmpty?: boolean }) => {
  const { user } = useAuth();
  const { data: items = [], isLoading } = useContinueReading();
  const historyActions = useReadingHistoryActions();

  const handleRemove = (event: React.MouseEvent, canonicalKey: string) => {
    event.preventDefault();
    event.stopPropagation();
    void historyActions.remove(canonicalKey);
  };

  if (hideWhenEmpty && items.length === 0) return null;

  return (
    <section className="mw-continue section-padding" aria-labelledby="continue-reading-title">
      <div className="container mx-auto">
        <div className="mw-continue-head">
          <h2 id="continue-reading-title" className="font-editorial text-2xl text-white md:text-3xl">Continuer la lecture</h2>
          {user && <WeekStrip />}

          <div className="flex items-center gap-3">
            {items.length > 0 && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <button className="inline-flex min-h-11 items-center gap-1.5 px-2 text-xs text-[var(--mw-text-secondary)] transition-colors hover:text-[var(--mw-accent-coral)]">
                    <Trash2 className="h-3.5 w-3.5" />
                    Effacer
                  </button>
                </AlertDialogTrigger>
                <AlertDialogContent className="border-[var(--mw-border)] bg-[var(--mw-elevated)] text-[var(--mw-text-primary)]">
                  <AlertDialogHeader>
                    <AlertDialogTitle>Effacer l’historique récent ?</AlertDialogTitle>
                    <AlertDialogDescription className="text-[var(--mw-text-secondary)]">
                      Les positions enregistrées sur cet appareil seront supprimées. Cette action est irréversible.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Annuler</AlertDialogCancel>
                    <AlertDialogAction onClick={() => void historyActions.clear()} className="bg-[var(--mw-accent-coral)] text-[#131216] hover:bg-[var(--mw-accent-coral)]/90">
                      Tout effacer
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
            <Button variant="outline" size="sm" className="min-h-11 border-[var(--mw-border)] bg-transparent text-xs text-[var(--mw-text-primary)] hover:border-[var(--mw-accent-blue)]" asChild>
              <Link to="/library">
                Ma bibliothèque <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>

        {!isLoading && items.length === 0 ? (
          <div className="flex min-h-40 flex-col items-center justify-center border border-dashed border-[var(--mw-border)] bg-[var(--mw-background)] px-6 text-center">
            <BookOpen className="mb-3 h-6 w-6 text-[var(--mw-accent-blue)]" />
            <p className="font-medium text-[var(--mw-text-primary)]">Aucune lecture récente</p>
            <p className="mt-1 text-sm text-[var(--mw-text-secondary)]">Commencez un chapitre : il apparaîtra ici automatiquement.</p>
            <Button className="mt-4 bg-[var(--mw-accent-coral)] text-[#131216] hover:bg-[var(--mw-accent-coral)]/90" asChild>
              <Link to="/search">Découvrir le catalogue</Link>
            </Button>
          </div>
        ) : (
          <div className="mw-continue-grid" aria-busy={isLoading}>
            {items.slice(0, 4).map((item, index) => {
              const canonicalKey = item.canonicalKey || `title:${item.mangaTitle.toLowerCase()}`;
              const left = pagesLeftLabel(item);
              return (
                <article key={canonicalKey} className="mw-continue-item" data-lead={index === 0}>
                  {index === 0 && <InkBackdrop mood="choc" focus={LEAD_FOCUS} control={false} />}
                  <div className="mw-continue-cover">
                    <MangaCover src={item.coverImage || null} alt={`Couverture de ${item.mangaTitle}`} />
                  </div>
                  <div className="mw-continue-copy" data-quiet={index === 0 ? true : undefined}>
                    <h3>
                      <Link to={`/manga/${item.mangaId}?source=${item.source}`} title={item.mangaTitle}>{item.mangaTitle}</Link>
                    </h3>
                    <p>
                      {formatChapterLabel(item.chapterNumber)}{left && <> · <span className="mw-continue-left">{left}</span></>}
                      {index === 0 && <span className="hidden sm:inline"> · {relativeDate(item.readAt).toLowerCase()}</span>}
                    </p>
                    <Link to={resumeLocation(item)} className="mw-continue-go"><Play size={16} fill="currentColor" aria-hidden="true" />Reprendre</Link>
                  </div>
                  <button type="button" onClick={(event) => handleRemove(event, canonicalKey)} className="mw-continue-remove" aria-label={`Retirer ${item.mangaTitle} de l’historique`}><X size={16} /></button>
                  <div className="mw-continue-bar" aria-hidden="true"><span style={{ width: `${Math.max(3, item.progressPercent || 0)}%` }} /></div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};

export default ContinueReadingSection;
