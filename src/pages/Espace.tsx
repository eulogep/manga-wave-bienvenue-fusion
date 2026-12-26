import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  BookMarked,
  Flame,
  Gamepad2,
  Heart,
  History as HistoryIcon,
  Play,
  Sparkles,
  Trophy,
  User,
} from 'lucide-react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import MangaCover from '@/components/MangaCover';
import InkBackdrop from '@/components/InkBackdrop';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ReadingQuestsCard } from '@/components/stats/ReadingQuestsCard';
import { useAuth } from '@/hooks/useAuth';
import { useLibraryItems } from '@/hooks/useLibraryItems';
import { useContinueReading } from '@/hooks/useReadingProgress';
import { useReadingStats } from '@/hooks/useReadingStats';
import { useManga } from '@/hooks/useManga';
import { useChapterBookmarks } from '@/hooks/useChapterBookmarks';
import { useDocumentMetadata } from '@/hooks/useDocumentMetadata';
import { formatDocumentTitle, formatChapterLabel } from '@/domain/documentMetadata';
import { buildReaderLocation } from '@/domain/readerNavigation';
import { formatRelativeFrenchDate } from '@/domain/relativeTime';
import { genreLabel } from '@/domain/genres';
import { computeDailyStreak, utcDayKey } from '@/domain/dailyGames';

const GAMES_STORAGE_KEY = 'mw.daily_games.v1';

function readGameStreakSummary(): { streak: number; playedToday: boolean } {
  try {
    const raw = window.localStorage.getItem(GAMES_STORAGE_KEY);
    if (!raw) return { streak: 0, playedToday: false };
    const parsed = JSON.parse(raw) as {
      wonDays?: string[];
      coverByDay?: Record<string, { finished?: boolean }>;
      quizByDay?: Record<string, { finished?: boolean }>;
    };
    const today = utcDayKey();
    const playedToday = Boolean(
      parsed.coverByDay?.[today]?.finished || parsed.quizByDay?.[today]?.finished,
    );
    const streak = computeDailyStreak(parsed.wonDays || [], today);
    return { streak, playedToday };
  } catch {
    return { streak: 0, playedToday: false };
  }
}

const Espace = () => {
  useDocumentMetadata(formatDocumentTitle('Mon espace'));
  const { user } = useAuth();
  const { data: libraryItems = [], isLoading: libraryLoading } = useLibraryItems();
  const { data: historyEntries = [] } = useContinueReading();
  const { stats } = useReadingStats();
  const { favorites } = useManga();
  const { allBookmarks } = useChapterBookmarks();
  const [activeTab, setActiveTab] = useState('lectures');

  const gameSummary = useMemo(() => readGameStreakSummary(), []);

  const inProgressItems = useMemo(
    () => libraryItems.filter((item) => item.hasProgress),
    [libraryItems],
  );
  const favoriteItems = useMemo(
    () => libraryItems.filter((item) => item.favorite),
    [libraryItems],
  );
  const followedItems = useMemo(
    () => libraryItems.filter((item) => item.following),
    [libraryItems],
  );
  const unreadItems = useMemo(
    () => libraryItems.filter((item) => Boolean(item.unreadUpdate)),
    [libraryItems],
  );

  return (
    <div className="min-h-screen flex flex-col bg-transparent text-white">
      <Header />
      <main className="flex-1 section-padding py-10 md:py-14">
        <div className="container mx-auto space-y-8">
          {/* Header */}
          <section className="relative overflow-hidden rounded-sm border border-[var(--mw-border)] p-6 md:p-8 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <InkBackdrop mood="calme" tone="night" focus={{ x: 0.82, y: 0.45 }} />
            <div className="relative z-10" data-quiet>
              <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--mw-accent-blue)]">
                <User className="h-3.5 w-3.5" aria-hidden="true" /> Hub personnel
              </p>
              <h1 className="font-editorial text-3xl uppercase md:text-5xl">
                Mon <span className="text-[var(--mw-accent-coral)]">espace</span>
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-[var(--mw-text-secondary)]">
                Retrouve en un seul endroit tes lectures en cours, ton historique, tes statistiques, tes quêtes et tes défis du jour.
              </p>
            </div>
            <div className="relative z-10 flex flex-wrap gap-2">
              <Button asChild variant="outline" className="border-white/15 bg-white/[0.03]">
                <Link to="/jouer">
                  <Gamepad2 className="mr-2 h-4 w-4 text-[var(--mw-accent-coral)]" aria-hidden="true" />
                  Défis du jour
                </Link>
              </Button>
              <Button asChild variant="outline" className="border-white/15 bg-white/[0.03]">
                <Link to="/idees">
                  <Sparkles className="mr-2 h-4 w-4 text-[var(--mw-accent-blue)]" aria-hidden="true" />
                  Boîte à idées
                </Link>
              </Button>
            </div>
          </section>

          {!user ? (
            <section className="rounded-xl border border-[var(--mw-border)] bg-[var(--mw-surface)] p-8 text-center md:p-12">
              <User className="mx-auto mb-4 h-11 w-11 text-[var(--mw-accent-coral)]" aria-hidden="true" />
              <h2 className="font-editorial text-2xl uppercase">Connecte-toi pour ouvrir ton espace</h2>
              <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-[var(--mw-text-secondary)]">
                Synchronise tes lectures en cours, tes favoris, ton historique et tes quêtes entre tous tes appareils.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Button asChild className="btn-gradient rounded-sm px-6">
                  <Link to="/auth?redirect=/espace">Se connecter</Link>
                </Button>
                <Button asChild variant="outline" className="border-white/20">
                  <Link to="/jouer">Jouer quand même</Link>
                </Button>
              </div>
            </section>
          ) : (
            <>
              {/* Quick KPIs */}
              <section className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6" aria-label="Résumé de ton activité">
                <div className="rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-4">
                  <p className="flex items-center gap-1.5 text-xs text-[var(--mw-text-secondary)]">
                    <BookMarked className="h-3.5 w-3.5 text-[var(--mw-accent-blue)]" /> En cours
                  </p>
                  <p className="mt-2 text-2xl font-bold">{inProgressItems.length}</p>
                </div>
                <div className="rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-4">
                  <p className="flex items-center gap-1.5 text-xs text-[var(--mw-text-secondary)]">
                    <Heart className="h-3.5 w-3.5 text-rose-400" /> Favoris
                  </p>
                  <p className="mt-2 text-2xl font-bold">{favorites.length}</p>
                </div>
                <div className="rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-4">
                  <p className="flex items-center gap-1.5 text-xs text-[var(--mw-text-secondary)]">
                    <Sparkles className="h-3.5 w-3.5 text-amber-400" /> Suivis
                  </p>
                  <p className="mt-2 text-2xl font-bold">{followedItems.length}</p>
                </div>
                <div className="rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-4">
                  <p className="flex items-center gap-1.5 text-xs text-[var(--mw-text-secondary)]">
                    <BarChart3 className="h-3.5 w-3.5 text-emerald-400" /> Chapitres lus
                  </p>
                  <p className="mt-2 text-2xl font-bold">{stats?.finishedChapters ?? 0}</p>
                </div>
                <div className="rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-4">
                  <p className="flex items-center gap-1.5 text-xs text-[var(--mw-text-secondary)]">
                    <Flame className="h-3.5 w-3.5 text-[var(--mw-accent-coral)]" /> Série lecture
                  </p>
                  <p className="mt-2 text-2xl font-bold">{stats?.currentStreak ?? 0} j</p>
                </div>
                <div className="rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-4">
                  <p className="flex items-center gap-1.5 text-xs text-[var(--mw-text-secondary)]">
                    <Gamepad2 className="h-3.5 w-3.5 text-purple-400" /> Série jeux
                  </p>
                  <p className="mt-2 text-2xl font-bold">{gameSummary.streak} j</p>
                </div>
              </section>

              {/* Unified Tabs */}
              <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
                <TabsList className="flex w-full flex-wrap justify-start gap-2 rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-1.5 h-auto">
                  <TabsTrigger value="lectures" className="gap-2 rounded-sm px-4 py-2 text-xs font-bold uppercase data-[state=active]:bg-[var(--mw-accent-coral)] data-[state=active]:text-[#131216]">
                    <BookMarked className="h-3.5 w-3.5" /> Mes lectures ({libraryItems.length})
                  </TabsTrigger>
                  <TabsTrigger value="historique" className="gap-2 rounded-sm px-4 py-2 text-xs font-bold uppercase data-[state=active]:bg-[var(--mw-accent-coral)] data-[state=active]:text-[#131216]">
                    <HistoryIcon className="h-3.5 w-3.5" /> Historique ({historyEntries.length})
                  </TabsTrigger>
                  <TabsTrigger value="stats" className="gap-2 rounded-sm px-4 py-2 text-xs font-bold uppercase data-[state=active]:bg-[var(--mw-accent-coral)] data-[state=active]:text-[#131216]">
                    <BarChart3 className="h-3.5 w-3.5" /> Statistiques
                  </TabsTrigger>
                  <TabsTrigger value="quetes" className="gap-2 rounded-sm px-4 py-2 text-xs font-bold uppercase data-[state=active]:bg-[var(--mw-accent-coral)] data-[state=active]:text-[#131216]">
                    <Trophy className="h-3.5 w-3.5" /> Quêtes & Jeux
                  </TabsTrigger>
                </TabsList>

                {/* Tab 1: Mes lectures */}
                <TabsContent value="lectures" className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-2">
                      <Badge variant="outline" className="border-white/15">{inProgressItems.length} en cours</Badge>
                      <Badge variant="outline" className="border-white/15">{favoriteItems.length} favoris</Badge>
                      {unreadItems.length > 0 && (
                        <Badge className="bg-[var(--mw-accent-coral)] text-[#131216]">
                          {unreadItems.length} nouveauté{unreadItems.length > 1 ? 's' : ''}
                        </Badge>
                      )}
                    </div>
                    <Link to="/library" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--mw-accent-blue)] hover:underline">
                      Ouvrir la bibliothèque complète <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>

                  {libraryLoading ? (
                    <p className="py-10 text-center text-sm text-[var(--mw-text-secondary)]">Chargement de ta bibliothèque…</p>
                  ) : libraryItems.length === 0 ? (
                    <div className="rounded-sm border border-dashed border-white/15 p-10 text-center">
                      <p className="text-sm text-[var(--mw-text-secondary)]">Ta bibliothèque est encore vide.</p>
                      <Button asChild className="btn-gradient mt-4 rounded-sm">
                        <Link to="/search?browse=1">Explorer le catalogue</Link>
                      </Button>
                    </div>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {libraryItems.slice(0, 12).map((item) => {
                        const resumeLink = item.resume
                          ? buildReaderLocation({
                              source: item.resume.source,
                              mangaId: item.resume.providerMangaId,
                              chapterId: item.resume.chapterId,
                              language: item.resume.language,
                              pageIndex: item.resume.pageIndex,
                              mangaTitle: item.title,
                              mangaAuthor: item.author,
                            })
                          : null;
                        const detailLink = item.canonicalMangaId ? `/manga/${item.canonicalMangaId}` : '/library';
                        return (
                          <article key={item.canonicalKey} className="flex gap-3 rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-3 transition-colors hover:border-white/25">
                            <Link to={detailLink} className="h-24 w-16 shrink-0 overflow-hidden rounded-sm">
                              <MangaCover src={item.cover} alt={item.title} className="h-full w-full object-cover" deferProxy />
                            </Link>
                            <div className="flex min-w-0 flex-1 flex-col justify-between">
                              <div>
                                <Link to={detailLink} className="line-clamp-2 text-sm font-bold text-white hover:text-[var(--mw-accent-coral)]">
                                  {item.title}
                                </Link>
                                <p className="mt-1 text-xs text-[var(--mw-text-secondary)]">
                                  {item.currentChapterNumber
                                    ? formatChapterLabel(item.currentChapterNumber)
                                    : item.favorite
                                      ? 'En favoris'
                                      : 'Suivi'}
                                  {item.lastReadAt ? ` · ${formatRelativeFrenchDate(item.lastReadAt) || ''}` : ''}
                                </p>
                              </div>
                              <div className="mt-2 flex items-center gap-2">
                                {resumeLink && (
                                  <Button asChild size="sm" className="h-7 rounded-sm bg-[var(--mw-accent-coral)] px-2.5 text-[11px] font-bold text-[#131216] hover:bg-[var(--mw-accent-coral)]/90">
                                    <Link to={resumeLink}>
                                      <Play className="mr-1 h-3 w-3" /> Reprendre
                                    </Link>
                                  </Button>
                                )}
                                {item.unreadUpdate && (
                                  <Badge variant="outline" className="border-amber-400/40 text-[10px] text-amber-200">
                                    Ch. {item.unreadUpdate.chapterNumber} dispo
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </TabsContent>

                {/* Tab 2: Historique */}
                <TabsContent value="historique" className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold">Dernières lectures</h2>
                    <Link to="/history" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--mw-accent-blue)] hover:underline">
                      Tout l’historique <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                  {historyEntries.length === 0 ? (
                    <p className="rounded-sm border border-dashed border-white/15 p-8 text-center text-sm text-[var(--mw-text-secondary)]">
                      Aucune lecture récente pour le moment.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[var(--mw-border)] rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)]">
                      {historyEntries.slice(0, 12).map((entry) => {
                        const resumeUrl = buildReaderLocation({
                          source: entry.source,
                          mangaId: entry.mangaId,
                          chapterId: entry.chapterId,
                          language: entry.language || 'fr',
                          pageIndex: entry.pageIndex,
                          mangaTitle: entry.mangaTitle,
                          mangaAuthor: entry.mangaAuthor,
                        });
                        return (
                          <li key={`${entry.source}:${entry.mangaId}:${entry.chapterId}`} className="flex items-center gap-3 p-3">
                            <div className="h-14 w-10 shrink-0 overflow-hidden rounded-sm">
                              <MangaCover src={entry.coverImage} alt="" className="h-full w-full object-cover" deferProxy />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-white">{entry.mangaTitle}</p>
                              <p className="text-xs text-[var(--mw-text-secondary)]">
                                {formatChapterLabel(entry.chapterNumber)} · Page {entry.pageIndex + 1}/{entry.totalPages}
                                {entry.readAt ? ` · ${formatRelativeFrenchDate(entry.readAt) || ''}` : ''}
                              </p>
                            </div>
                            <Button asChild size="sm" variant="outline" className="h-8 shrink-0 border-white/15 text-xs">
                              <Link to={resumeUrl}>Reprendre</Link>
                            </Button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </TabsContent>

                {/* Tab 3: Statistiques */}
                <TabsContent value="stats" className="space-y-6">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold">Ton bilan sur 12 mois</h2>
                    <Link to="/stats" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--mw-accent-blue)] hover:underline">
                      Voir les graphiques complets <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-5">
                      <p className="text-xs text-[var(--mw-text-secondary)]">Séries lues</p>
                      <p className="mt-2 font-editorial text-3xl">{stats?.seriesCount ?? 0}</p>
                    </div>
                    <div className="rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-5">
                      <p className="text-xs text-[var(--mw-text-secondary)]">Chapitres cette semaine</p>
                      <p className="mt-2 font-editorial text-3xl">{stats?.chaptersThisWeek ?? 0}</p>
                    </div>
                    <div className="rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-5">
                      <p className="text-xs text-[var(--mw-text-secondary)]">Jours actifs</p>
                      <p className="mt-2 font-editorial text-3xl">{stats?.activeDays ?? 0}</p>
                    </div>
                    <div className="rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-5">
                      <p className="text-xs text-[var(--mw-text-secondary)]">Meilleure série</p>
                      <p className="mt-2 font-editorial text-3xl">{stats?.longestStreak ?? 0} j</p>
                    </div>
                  </div>
                  {stats && stats.topGenres.length > 0 && (
                    <div className="rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-5">
                      <h3 className="mb-3 text-sm font-bold">Tes genres favoris</h3>
                      <div className="flex flex-wrap gap-2">
                        {stats.topGenres.map((item) => (
                          <Link
                            key={item.genre}
                            to={`/search?genre=${encodeURIComponent(item.genre)}`}
                            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/25 px-3 py-1.5 text-xs hover:border-[var(--mw-accent-coral)]"
                          >
                            <span>{genreLabel(item.genre)}</span>
                            <span className="text-white/50">{item.series}</span>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </TabsContent>

                {/* Tab 4: Quêtes & Jeux */}
                <TabsContent value="quetes" className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-sm border border-[var(--mw-accent-coral)]/40 bg-[var(--mw-accent-coral)]/10 p-5">
                    <div>
                      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--mw-accent-coral)]">
                        <Gamepad2 className="h-4 w-4" /> Mini-jeux quotidiens
                      </p>
                      <h3 className="mt-1 text-lg font-bold">
                        {gameSummary.playedToday
                          ? `Défi du jour terminé · Série de ${gameSummary.streak} j`
                          : 'Ton défi Couverture floutée & Quiz Synopsis est prêt !'}
                      </h3>
                    </div>
                    <Button asChild className="btn-gradient rounded-sm">
                      <Link to="/jouer">
                        {gameSummary.playedToday ? 'Revoir mes scores' : 'Jouer maintenant'}
                      </Link>
                    </Button>
                  </div>

                  <ReadingQuestsCard
                    progress={{
                      chaptersThisWeek: stats?.chaptersThisWeek ?? 0,
                      currentStreak: stats?.currentStreak ?? 0,
                      seriesCount: stats?.seriesCount ?? 0,
                      finishedChapters: stats?.finishedChapters ?? 0,
                      favoritesCount: favorites.length,
                      bookmarksCount: allBookmarks.length,
                    }}
                  />
                </TabsContent>
              </Tabs>
            </>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Espace;
