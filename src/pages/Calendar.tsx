import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Sparkles } from 'lucide-react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import MangaCover from '@/components/MangaCover';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useLibraryItems } from '@/hooks/useLibraryItems';
import { useDocumentMetadata } from '@/hooks/useDocumentMetadata';
import { formatDocumentTitle } from '@/domain/documentMetadata';
import { buildWeeklyReleaseSchedule } from '@/domain/releaseSchedule';

const Calendar = () => {
  useDocumentMetadata(formatDocumentTitle('Calendrier des sorties'));
  const { user } = useAuth();
  const { data: items = [], isLoading } = useLibraryItems();

  const buckets = useMemo(() => {
    const followed = items.filter((item) => item.following || item.favorite);
    return buildWeeklyReleaseSchedule(
      followed
        .filter((item) => item.canonicalMangaId !== null)
        .map((item) => ({
          canonicalMangaId: item.canonicalMangaId as number,
          title: item.title,
          coverImage: item.coverUrl,
          latestChapterNumber: item.unreadUpdate?.latestChapterNumber || item.currentChapterNumber || null,
          lastUpdatedAt: item.lastActivityAt,
          status: item.canonicalStatus,
        })),
    );
  }, [items]);

  const totalScheduled = buckets.reduce((sum, bucket) => sum + bucket.items.length, 0);

  return (
    <div className="min-h-screen flex flex-col bg-[#080c14] text-white">
      <Header />
      <main className="flex-1 section-padding py-10 md:py-14">
        <div className="container mx-auto">
          <section className="mb-8">
            <p className="text-manga-electric font-semibold tracking-widest text-xs mb-2">SUIVI HEBDOMADAIRE</p>
            <h1 className="font-editorial text-3xl md:text-5xl uppercase">
              Calendrier des <span className="text-[var(--mw-accent-coral)]">sorties</span>
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-white/60">
              Estimation des jours habituels de parution de tes séries en cours suivies ou en favoris.
            </p>
          </section>

          {!user ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-10 text-center">
              <CalendarDays className="mx-auto mb-3 h-10 w-10 text-[var(--mw-accent-coral)]" />
              <h2 className="text-xl font-bold">Connecte-toi pour voir ton calendrier</h2>
              <p className="mt-2 text-sm text-white/60">Le calendrier se construit automatiquement à partir de tes séries suivies.</p>
              <Button asChild className="btn-gradient mt-5 rounded-full px-6">
                <Link to="/auth?redirect=/calendar">Se connecter</Link>
              </Button>
            </div>
          ) : isLoading ? (
            <p className="py-12 text-center text-sm text-white/50">Construction du calendrier…</p>
          ) : totalScheduled === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-10 text-center">
              <Sparkles className="mx-auto mb-3 h-10 w-10 text-white/30" />
              <h2 className="text-lg font-bold">Aucune série en cours planifiée</h2>
              <p className="mt-2 text-sm text-white/55">Suis quelques mangas en cours pour voir leurs jours de sortie apparaître ici.</p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {buckets.map((bucket) => (
                <section
                  key={bucket.label}
                  className={`rounded-2xl border p-4 ${
                    bucket.isToday
                      ? 'border-[var(--mw-accent-coral)]/60 bg-[var(--mw-accent-coral)]/10'
                      : 'border-white/10 bg-[#0f1520]/80'
                  }`}
                >
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="font-outfit text-base font-bold">{bucket.label}</h2>
                    {bucket.isToday && (
                      <Badge className="bg-[var(--mw-accent-coral)] text-white text-[10px]">Aujourd’hui</Badge>
                    )}
                  </div>
                  {bucket.items.length === 0 ? (
                    <p className="py-4 text-xs text-white/35">Rien d’attendu ce jour</p>
                  ) : (
                    <div className="space-y-2.5">
                      {bucket.items.map((item) => (
                        <Link
                          key={item.canonicalMangaId}
                          to={`/manga/${item.canonicalMangaId}`}
                          className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/25 p-2 transition-colors hover:border-[var(--mw-accent-coral)]/50"
                        >
                          <div className="h-14 w-10 shrink-0 overflow-hidden rounded">
                            <MangaCover src={item.coverImage} alt={item.title} className="h-full w-full object-cover" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-white">{item.title}</p>
                            <p className="mt-0.5 text-[11px] text-white/55">
                              {item.latestChapterNumber ? `Ch. ${item.latestChapterNumber}` : 'En cours'}
                            </p>
                            {item.releasedToday && (
                              <span className="mt-1 inline-block text-[10px] font-semibold text-emerald-300">
                                Sorti aujourd’hui
                              </span>
                            )}
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </section>
              ))}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Calendar;
