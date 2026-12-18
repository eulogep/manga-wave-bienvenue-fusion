import { Link, Navigate, useParams } from 'react-router-dom';
import { BookOpen, Check } from 'lucide-react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { StripstreamCover } from '@/components/stripstream/StripstreamCover';
import { useDocumentMetadata } from '@/hooks/useDocumentMetadata';
import { formatDocumentTitle } from '@/domain/documentMetadata';
import { nextStripstreamBook, sortStripstreamBooks, stripstreamVolumeLabel } from '@/domain/stripstream';
import { useStripstreamBooks, useStripstreamConfig, useStripstreamSeries } from '@/hooks/useStripstream';

const StripstreamSeries = () => {
  const { seriesId } = useParams<{ seriesId: string }>();
  const config = useStripstreamConfig();
  const series = useStripstreamSeries(config, seriesId);
  const books = useStripstreamBooks(config, seriesId);
  useDocumentMetadata(formatDocumentTitle(series.data?.name ?? 'Ma collection perso'));

  if (!config) return <Navigate to="/stripstream" replace />;

  const ordered = books.data ? sortStripstreamBooks(books.data) : [];
  const next = books.data ? nextStripstreamBook(books.data) : null;
  const error = series.error ?? books.error;

  return (
    <div className="flex min-h-screen flex-col bg-[#080c14] text-white">
      <Header />
      <main className="section-padding flex-1 py-10 md:py-14">
        <div className="container mx-auto">
          <Link to="/stripstream" className="mb-4 inline-flex min-h-11 items-center text-cyan-300">← Ma collection perso</Link>
          {error ? (
            <section role="alert" className="mx-auto max-w-xl rounded-2xl border border-destructive/40 bg-destructive/10 p-8 text-center">
              <h1 className="mb-2 text-xl font-bold">Série indisponible</h1>
              <p className="mb-6 text-sm text-white/60">{error.message}</p>
              <Button className="btn-gradient" onClick={() => { void series.refetch(); void books.refetch(); }}>Réessayer</Button>
            </section>
          ) : (
            <>
              <section className="mb-10 grid gap-6 md:grid-cols-[200px_1fr]">
                {series.data ? (
                  <StripstreamCover config={config} coverUrl={series.data.cover_url} bookId={series.data.first_book_id} alt={`Couverture de ${series.data.name}`} className="w-40 md:w-full" />
                ) : (
                  <div className="aspect-[2/3] w-40 animate-pulse rounded-xl bg-white/5 md:w-full" />
                )}
                <div>
                  <h1 className="mb-2 font-outfit text-3xl font-bold md:text-4xl">{series.data?.name ?? '…'}</h1>
                  {series.data && (
                    <p className="mb-4 text-sm text-white/55">
                      {[series.data.authors.join(', '), series.data.start_year, series.data.series_status === 'ended' ? 'Terminée' : series.data.series_status === 'ongoing' ? 'En cours' : null]
                        .filter(Boolean).join(' · ')}
                    </p>
                  )}
                  {series.data?.genres.length ? (
                    <ul className="mb-4 flex flex-wrap gap-2">
                      {series.data.genres.slice(0, 8).map((genre) => <li key={genre} className="rounded-full bg-white/5 px-3 py-1 text-xs text-white/70">{genre}</li>)}
                    </ul>
                  ) : null}
                  {series.data?.description && <p className="mb-6 max-w-3xl whitespace-pre-line text-sm leading-relaxed text-white/70">{series.data.description}</p>}
                  {next && (
                    <Button className="btn-gradient rounded-full px-6" asChild>
                      <Link to={`/stripstream/read/${next.id}`}>
                        <BookOpen className="mr-2 h-4 w-4" />
                        {next.reading_status === 'reading' ? `Reprendre ${stripstreamVolumeLabel(next)}` : `Lire ${stripstreamVolumeLabel(next)}`}
                      </Link>
                    </Button>
                  )}
                </div>
              </section>

              <h2 className="mb-4 text-xl font-bold">Volumes{books.data ? ` (${books.data.length})` : ''}</h2>
              {books.isPending ? (
                <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8" aria-busy="true">
                  {Array.from({ length: 8 }, (_, index) => <div key={index} className="aspect-[2/3] animate-pulse rounded-xl bg-white/5" />)}
                </div>
              ) : (
                <ul className="grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
                  {ordered.map((book) => {
                    const progress = book.reading_status === 'read'
                      ? 100
                      : book.reading_status === 'reading' && book.page_count && book.reading_current_page
                        ? Math.round((book.reading_current_page / book.page_count) * 100)
                        : 0;
                    return (
                      <li key={book.id}>
                        <Link to={`/stripstream/read/${book.id}`} className="group block rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-manga-cyan">
                          <div className="relative">
                            <StripstreamCover config={config} bookId={book.thumbnail_url ? book.id : null} alt="" className="transition-transform duration-300 group-hover:-translate-y-1" />
                            {book.reading_status === 'read' && (
                              <span className="absolute right-1.5 top-1.5 rounded-full bg-emerald-500/90 p-1" aria-label="Lu"><Check className="h-3 w-3" /></span>
                            )}
                            {progress > 0 && progress < 100 && (
                              <span className="absolute inset-x-0 bottom-0 h-1 bg-black/50"><span className="block h-full bg-manga-cyan" style={{ width: `${progress}%` }} /></span>
                            )}
                          </div>
                          <p className="mt-2 line-clamp-2 text-xs font-medium">{stripstreamVolumeLabel(book)}</p>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default StripstreamSeries;
