import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useDocumentMetadata } from '@/hooks/useDocumentMetadata';
import { formatDocumentTitle } from '@/domain/documentMetadata';
import {
  stripstreamProgressFor,
  stripstreamStartPage,
  stripstreamVolumeLabel,
  type StripstreamConfig,
} from '@/domain/stripstream';
import { fetchStripstreamImage, stripstreamPagePath, updateStripstreamProgress } from '@/integrations/stripstream/client';
import { useStripstreamBook, useStripstreamConfig } from '@/hooks/useStripstream';

const PRELOAD_AHEAD = 3;

/**
 * Keeps object URLs for the pages around the current one, so turning a page
 * shows an image that is already loaded. Pages far behind are freed.
 */
function usePageImages(config: StripstreamConfig | null, bookId: string | undefined, page: number, pageCount: number) {
  const cache = useRef(new Map<number, string>());
  const inflight = useRef(new Map<number, AbortController>());
  const [loaded, setLoaded] = useState<Record<number, string>>({});
  const [failed, setFailed] = useState<Set<number>>(new Set());
  const [nonce, setNonce] = useState(0);

  useEffect(() => () => {
    cache.current.forEach((url) => URL.revokeObjectURL(url));
    cache.current.clear();
    setLoaded({});
    inflight.current.forEach((controller) => controller.abort());
    inflight.current.clear();
  }, [bookId]);

  useEffect(() => {
    if (!config || !bookId || pageCount <= 0 || page < 1) return;
    const wanted = new Set<number>();
    for (let n = page - 1; n <= Math.min(pageCount, page + PRELOAD_AHEAD); n += 1) if (n >= 1) wanted.add(n);
    for (const [n, url] of cache.current) {
      if (n < page - 2 || n > page + PRELOAD_AHEAD + 2) { URL.revokeObjectURL(url); cache.current.delete(n); }
    }
    setLoaded(Object.fromEntries(cache.current));
    for (const [n, controller] of inflight.current) {
      if (!wanted.has(n)) { controller.abort(); inflight.current.delete(n); }
    }
    // Current page first, then the next ones.
    const order = [page, ...[...wanted].filter((n) => n !== page).sort((a, b) => a - b)];
    for (const n of order) {
      if (cache.current.has(n) || inflight.current.has(n)) continue;
      const controller = new AbortController();
      inflight.current.set(n, controller);
      fetchStripstreamImage(config, stripstreamPagePath(bookId, n), undefined, controller.signal)
        .then((url) => {
          if (controller.signal.aborted) { URL.revokeObjectURL(url); return; }
          cache.current.set(n, url);
          setLoaded(Object.fromEntries(cache.current));
        })
        .catch(() => {
          if (!controller.signal.aborted) setFailed((previous) => new Set(previous).add(n));
        })
        .finally(() => { if (inflight.current.get(n) === controller) inflight.current.delete(n); });
    }
  }, [config, bookId, page, pageCount, nonce]);

  const retry = useCallback((n: number) => {
    setFailed((previous) => { const next = new Set(previous); next.delete(n); return next; });
    setNonce((value) => value + 1);
  }, []);
  return { src: loaded[page] ?? null, failed: failed.has(page), retry };
}

const StripstreamReader = () => {
  const { bookId } = useParams<{ bookId: string }>();
  const config = useStripstreamConfig();
  const book = useStripstreamBook(config, bookId);
  const [page, setPage] = useState<number | null>(null);
  const pageCount = book.data?.page_count ?? 0;
  useDocumentMetadata(formatDocumentTitle(book.data ? `${book.data.series ?? book.data.title} · ${stripstreamVolumeLabel(book.data)}` : 'Lecture'));

  useEffect(() => {
    if (book.data && page === null) setPage(stripstreamStartPage(book.data));
  }, [book.data, page]);

  const current = page ?? 1;
  const images = usePageImages(config, bookId, page === null ? 0 : current, pageCount);

  // Saves progress shortly after the reader settles on a page.
  useEffect(() => {
    if (!config || !bookId || page === null || pageCount <= 0) return;
    const timer = window.setTimeout(() => {
      void updateStripstreamProgress(config, bookId, stripstreamProgressFor(page, pageCount)).catch(() => undefined);
    }, 800);
    return () => window.clearTimeout(timer);
  }, [config, bookId, page, pageCount]);

  const go = useCallback((delta: number) => {
    setPage((value) => {
      const from = value ?? 1;
      const to = Math.min(Math.max(1, from + delta), Math.max(1, pageCount));
      return to;
    });
  }, [pageCount]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement) return;
      if (event.key === 'ArrowRight' || event.key === ' ' || event.key === 'PageDown') { event.preventDefault(); go(1); }
      if (event.key === 'ArrowLeft' || event.key === 'PageUp') { event.preventDefault(); go(-1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  useEffect(() => { window.scrollTo({ top: 0 }); }, [current]);

  if (!config) return <Navigate to="/stripstream" replace />;

  const back = book.data?.series_id ? `/stripstream/series/${book.data.series_id}` : '/stripstream';

  return (
    <div className="flex min-h-screen flex-col bg-black text-white">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-white/10 bg-black/80 px-3 py-2 backdrop-blur">
        <Button variant="ghost" size="icon" asChild aria-label="Retour à la série">
          <Link to={back}><ArrowLeft className="h-5 w-5" /></Link>
        </Button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{book.data?.series ?? book.data?.title ?? '…'}</p>
          {book.data && <p className="truncate text-xs text-white/50">{stripstreamVolumeLabel(book.data)}</p>}
        </div>
        {pageCount > 0 && <span className="text-xs tabular-nums text-white/60" aria-live="polite">{current} / {pageCount}</span>}
      </header>

      {book.isError ? (
        <section role="alert" className="mx-auto my-16 max-w-xl rounded-2xl border border-destructive/40 bg-destructive/10 p-8 text-center">
          <h1 className="mb-2 text-xl font-bold">Volume indisponible</h1>
          <p className="mb-6 text-sm text-white/60">{book.error.message}</p>
          <Button className="btn-gradient" onClick={() => void book.refetch()}>Réessayer</Button>
        </section>
      ) : (
        <main className="relative flex flex-1 items-start justify-center">
          <button type="button" onClick={() => go(-1)} disabled={current <= 1} aria-label="Page précédente" className="absolute inset-y-0 left-0 z-10 w-1/3 cursor-w-resize disabled:cursor-default" />
          <button type="button" onClick={() => go(1)} disabled={current >= pageCount} aria-label="Page suivante" className="absolute inset-y-0 right-0 z-10 w-2/3 cursor-e-resize disabled:cursor-default" />
          {images.src ? (
            <img key={current} src={images.src} alt={`Page ${current}`} className="max-h-[calc(100dvh-7rem)] w-auto max-w-full select-none object-contain" draggable={false} />
          ) : images.failed ? (
            <div role="alert" className="relative z-20 my-24 text-center">
              <p className="mb-4 text-sm text-white/70">Cette page n'a pas pu être chargée.</p>
              <Button variant="outline" onClick={() => images.retry(current)}>Réessayer</Button>
            </div>
          ) : (
            <div className="my-6 aspect-[2/3] w-full max-w-xl animate-pulse rounded-lg bg-white/5" aria-busy="true" />
          )}
        </main>
      )}

      {pageCount > 0 && (
        <footer className="sticky bottom-0 z-20 flex items-center gap-3 border-t border-white/10 bg-black/80 px-3 py-2 backdrop-blur">
          <Button variant="ghost" size="icon" onClick={() => go(-1)} disabled={current <= 1} aria-label="Page précédente"><ChevronLeft className="h-5 w-5" /></Button>
          <input
            type="range"
            min={1}
            max={pageCount}
            value={current}
            onChange={(event) => setPage(Number(event.target.value))}
            className="flex-1 accent-cyan-400"
            aria-label="Aller à la page"
          />
          <Button variant="ghost" size="icon" onClick={() => go(1)} disabled={current >= pageCount} aria-label="Page suivante"><ChevronRight className="h-5 w-5" /></Button>
        </footer>
      )}
    </div>
  );
};

export default StripstreamReader;
