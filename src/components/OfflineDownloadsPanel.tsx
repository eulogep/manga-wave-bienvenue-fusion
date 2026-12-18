import { Link } from 'react-router-dom';
import { HardDrive, Play, Trash2, WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatOfflineBytes } from '@/domain/offlineChapters';
import { useOfflineChapters } from '@/hooks/useOfflineChapters';
import { formatChapterLabel } from '@/domain/documentMetadata';

export function OfflineDownloadsPanel() {
  const {
    chapters,
    totalBytes,
    quotaBytes,
    autoDeleteAfterRead,
    setAutoDeleteAfterRead,
    removeChapter,
    clearAll,
  } = useOfflineChapters();

  return (
    <section className="space-y-6" aria-label="Chapitres téléchargés hors-ligne">
      <div className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#1d1b21]/80 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <HardDrive className="h-4 w-4 text-[var(--mw-accent-blue)]" aria-hidden="true" />
            Stockage local PWA : {formatOfflineBytes(totalBytes)}
            {quotaBytes ? (
              <span className="text-xs font-normal text-white/60">
                / {formatOfflineBytes(quotaBytes)} dispo
              </span>
            ) : null}
          </div>
          <p className="text-xs text-white/55">
            {chapters.length} chapitre{chapters.length > 1 ? 's' : ''} lisible{chapters.length > 1 ? 's' : ''} en mode avion sur cet appareil.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-xs text-white/80">
            <input
              type="checkbox"
              checked={autoDeleteAfterRead}
              onChange={(event) => setAutoDeleteAfterRead(event.target.checked)}
              className="h-4 w-4 accent-[#ff4b33]"
            />
            Supprimer auto après lecture
          </label>
          {chapters.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 border-rose-500/30 text-xs text-rose-300 hover:bg-rose-500/10"
              onClick={() => void clearAll()}
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
              Tout vider
            </Button>
          )}
        </div>
      </div>

      {chapters.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-14 text-center">
          <WifiOff className="mx-auto mb-3 h-10 w-10 text-white/60" aria-hidden="true" />
          <h3 className="text-lg font-bold text-white">Aucun chapitre hors-ligne</h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-white/55">
            Ouvrez la fiche d’un manga et cliquez sur l’icône de téléchargement ou « Hors-ligne (5 chap.) » pour emporter vos lectures sans connexion.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-[#1d1b21]/80">
          {chapters.map((chapter) => {
            const readerUrl = `/read/${encodeURIComponent(chapter.source)}/${encodeURIComponent(chapter.mangaId)}/${encodeURIComponent(chapter.chapterId)}?lang=${encodeURIComponent(chapter.language)}&title=${encodeURIComponent(chapter.mangaTitle)}`;
            return (
              <article
                key={chapter.key}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-sm font-bold text-white">{chapter.mangaTitle}</h3>
                    <Badge variant="outline" className="border-white/15 text-xs first-letter:uppercase">
                      {chapter.source}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-white/60">
                    {formatChapterLabel(chapter.chapterNumber) || 'Chapitre spécial'}
                    {chapter.chapterTitle ? ` — ${chapter.chapterTitle}` : ''} · {chapter.pageCount} pages · {formatOfflineBytes(chapter.sizeBytes)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button asChild size="sm" className="btn-gradient h-10 text-xs">
                    <Link to={readerUrl}>
                      <Play className="mr-1.5 h-3.5 w-3.5 fill-white" />
                      Lire hors-ligne
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-10 w-10 text-white/60 hover:text-rose-400"
                    onClick={() => void removeChapter(chapter.source, chapter.chapterId)}
                    aria-label={`Supprimer ${chapter.mangaTitle} chapitre ${chapter.chapterNumber}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
