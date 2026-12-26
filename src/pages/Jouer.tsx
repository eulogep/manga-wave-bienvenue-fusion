import { readerAlias } from '@/domain/readerAlias';
import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  Copy,
  Flame,
  Gamepad2,
  HelpCircle,
  RefreshCw,
  Share2,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import MangaCover from '@/components/MangaCover';
import InkBackdrop from '@/components/InkBackdrop';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { useDocumentMetadata } from '@/hooks/useDocumentMetadata';
import { formatDocumentTitle } from '@/domain/documentMetadata';
import { normalizeMangaTitle } from '@/domain/canonicalManga';
import { genreLabel, normalizeWorkMetadata } from '@/domain/genres';
import {
  buildDailySynopsisQuiz,
  buildGameShareText,
  computeCoverBlurScore,
  computeDailyStreak,
  COVER_MAX_ATTEMPTS,
  evaluateCoverGuess,
  getCoverBlurPx,
  selectDailyCoverWork,
  utcDayKey,
  type GameMode,
  type GameWorkCandidate,
} from '@/domain/dailyGames';

const STORAGE_KEY = 'mw.daily_games.v1';

type SavedCoverState = {
  targetId: number;
  guesses: string[];
  won: boolean;
  finished: boolean;
  score: number;
};

type SavedQuizState = {
  answers: Array<{ questionId: string; chosenId: number; correct: boolean }>;
  finished: boolean;
  score: number;
};

type LocalGamesStore = {
  wonDays: string[];
  coverByDay: Record<string, SavedCoverState>;
  quizByDay: Record<string, SavedQuizState>;
};

type LeaderboardRow = {
  id: string;
  user_id: string;
  display_name: string;
  game_mode: GameMode;
  day_key: string;
  won: boolean;
  attempts: number;
  score: number;
  streak: number;
};

const dbUntyped = supabase as unknown as {
  from: (table: string) => {
    select: (cols: string) => {
      eq: (col: string, val: string) => {
        eq: (col2: string, val2: string) => {
          order: (col3: string, opts: { ascending: boolean }) => {
            limit: (n: number) => Promise<{ data: LeaderboardRow[] | null; error: { code?: string; message?: string } | null }>;
          };
        };
      };
    };
    upsert: (
      row: Record<string, unknown>,
      opts?: { onConflict?: string },
    ) => Promise<{ error: { code?: string; message?: string } | null }>;
  };
};

function readStore(): LocalGamesStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { wonDays: [], coverByDay: {}, quizByDay: {} };
    const parsed = JSON.parse(raw) as Partial<LocalGamesStore>;
    return {
      wonDays: Array.isArray(parsed.wonDays) ? parsed.wonDays : [],
      coverByDay: parsed.coverByDay || {},
      quizByDay: parsed.quizByDay || {},
    };
  } catch {
    return { wonDays: [], coverByDay: {}, quizByDay: {} };
  }
}

function writeStore(store: LocalGamesStore) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Storage unavailable; session state still works.
  }
}

function useGameCatalogue() {
  return useQuery({
    queryKey: ['daily-games-catalogue'],
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<GameWorkCandidate[]> => {
      const { data, error } = await supabase
        .from('mangas')
        .select('id,title,aliases,author,genre,manga_type,status,cover_image,description,content_rating')
        .not('cover_image', 'is', null)
        .order('id', { ascending: true })
        .limit(400);
      if (error) throw error;
      return (data || []).map((row) => {
        const normalized = normalizeWorkMetadata({
          ...row,
          aliases: row.aliases || [],
          genre: row.genre || [],
          views: 0,
          created_at: '',
        });
        return {
          id: normalized.id,
          title: normalized.title,
          aliases: normalized.aliases,
          author: normalized.author,
          genre: normalized.genre,
          manga_type: normalized.manga_type,
          status: normalized.status,
          cover_image: normalized.cover_image,
          description: row.description,
          content_rating: normalized.content_rating,
        };
      });
    },
  });
}

const statusLabel: Record<string, string> = {
  ongoing: 'En cours',
  completed: 'Terminé',
  hiatus: 'En pause',
  cancelled: 'Annulé',
};

const Jouer = () => {
  useDocumentMetadata(formatDocumentTitle('Jouer — Défis manga du jour'));
  const { user } = useAuth();
  const { toast } = useToast();
  const { data: works = [], isLoading } = useGameCatalogue();

  const [mode, setMode] = useState<GameMode>('cover_blur');
  const [practiceSeed, setPracticeSeed] = useState<string | null>(null);
  const [store, setStore] = useState<LocalGamesStore>(() => readStore());
  const [guessInput, setGuessInput] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [leaderboardRemoteAvailable, setLeaderboardRemoteAvailable] = useState(true);

  const todayKey = useMemo(() => utcDayKey(), []);
  const activeKey = practiceSeed || todayKey;
  const isPractice = Boolean(practiceSeed);

  const coverTarget = useMemo(() => selectDailyCoverWork(works, activeKey), [works, activeKey]);
  const quizQuestions = useMemo(() => buildDailySynopsisQuiz(works, activeKey, 5), [works, activeKey]);

  const savedCover = !isPractice ? store.coverByDay[todayKey] : undefined;
  const [practiceCover, setPracticeCover] = useState<SavedCoverState | null>(null);
  const coverState: SavedCoverState = isPractice
    ? practiceCover || { targetId: coverTarget?.id || 0, guesses: [], won: false, finished: false, score: 0 }
    : savedCover && savedCover.targetId === coverTarget?.id
      ? savedCover
      : { targetId: coverTarget?.id || 0, guesses: [], won: false, finished: false, score: 0 };

  const savedQuiz = !isPractice ? store.quizByDay[todayKey] : undefined;
  const [practiceQuiz, setPracticeQuiz] = useState<SavedQuizState | null>(null);
  const quizState: SavedQuizState = isPractice
    ? practiceQuiz || { answers: [], finished: false, score: 0 }
    : savedQuiz || { answers: [], finished: false, score: 0 };

  const streak = useMemo(() => computeDailyStreak(store.wonDays, todayKey), [store.wonDays, todayKey]);

  const loadLeaderboard = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await dbUntyped
        .from('daily_game_scores')
        .select('id,user_id,display_name,game_mode,day_key,won,attempts,score,streak')
        .eq('game_mode', mode)
        .eq('day_key', todayKey)
        .order('score', { ascending: false })
        .limit(15);
      if (error) {
        if (error.code === '42P01' || /does not exist|not found/i.test(error.message || '')) {
          setLeaderboardRemoteAvailable(false);
        }
        return;
      }
      setLeaderboardRemoteAvailable(true);
      setLeaderboard(data || []);
    } catch {
      setLeaderboardRemoteAvailable(false);
    }
  }, [mode, todayKey, user]);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  const persistRemoteScore = useCallback(
    async (gameMode: GameMode, won: boolean, attempts: number, score: number, nextStreak: number) => {
      if (!user || isPractice) return;
      const displayName = readerAlias(user.id);
      try {
        const { error } = await dbUntyped.from('daily_game_scores').upsert(
          {
            user_id: user.id,
            display_name: displayName,
            game_mode: gameMode,
            day_key: todayKey,
            won,
            attempts,
            score,
            streak: nextStreak,
          },
          { onConflict: 'user_id,game_mode,day_key' },
        );
        if (!error) void loadLeaderboard();
      } catch {
        // Silent fallback to local score when remote table is not migrated yet.
      }
    },
    [isPractice, loadLeaderboard, todayKey, user],
  );

  const suggestions = useMemo(() => {
    const query = normalizeMangaTitle(guessInput);
    if (!query || query.length < 2) return [];
    const seen = new Set<number>();
    const matches: GameWorkCandidate[] = [];
    for (const work of works) {
      if (seen.has(work.id)) continue;
      const haystack = [work.title, ...(work.aliases || [])].map(normalizeMangaTitle);
      if (haystack.some((title) => title.includes(query))) {
        seen.add(work.id);
        matches.push(work);
      }
      if (matches.length >= 6) break;
    }
    return matches;
  }, [guessInput, works]);

  const submitCoverGuess = (rawGuess: string) => {
    if (!coverTarget || coverState.finished) return;
    const guess = rawGuess.trim();
    if (!guess) return;

    const won = evaluateCoverGuess(guess, coverTarget);
    const guesses = [...coverState.guesses, guess];
    const finished = won || guesses.length >= COVER_MAX_ATTEMPTS;
    const score = computeCoverBlurScore(won, guesses.length);
    const nextState: SavedCoverState = {
      targetId: coverTarget.id,
      guesses,
      won,
      finished,
      score,
    };

    setGuessInput('');
    setShowSuggestions(false);

    if (isPractice) {
      setPracticeCover(nextState);
      return;
    }

    const wonDays = won && !store.wonDays.includes(todayKey)
      ? [...store.wonDays, todayKey]
      : store.wonDays;
    const nextStore: LocalGamesStore = {
      ...store,
      wonDays,
      coverByDay: { ...store.coverByDay, [todayKey]: nextState },
    };
    setStore(nextStore);
    writeStore(nextStore);

    if (finished) {
      const nextStreak = computeDailyStreak(wonDays, todayKey);
      void persistRemoteScore('cover_blur', won, guesses.length, score, nextStreak);
    }
  };

  const handleCoverFormSubmit = (event: FormEvent) => {
    event.preventDefault();
    submitCoverGuess(guessInput);
  };

  const currentQuestionIndex = quizState.answers.length;
  const currentQuestion = quizQuestions[currentQuestionIndex];

  const handleQuizAnswer = (chosenId: number) => {
    if (!currentQuestion || quizState.finished) return;
    const correct = chosenId === currentQuestion.correctOptionId;
    const answers = [...quizState.answers, { questionId: currentQuestion.id, chosenId, correct }];
    const finished = answers.length >= quizQuestions.length;
    const correctCount = answers.filter((item) => item.correct).length;
    const score = correctCount * 100;
    const nextQuiz: SavedQuizState = { answers, finished, score };

    if (isPractice) {
      setPracticeQuiz(nextQuiz);
      return;
    }

    const wonQuiz = correctCount >= 3;
    const wonDays = wonQuiz && !store.wonDays.includes(todayKey)
      ? [...store.wonDays, todayKey]
      : store.wonDays;
    const nextStore: LocalGamesStore = {
      ...store,
      wonDays,
      quizByDay: { ...store.quizByDay, [todayKey]: nextQuiz },
    };
    setStore(nextStore);
    writeStore(nextStore);

    if (finished) {
      const nextStreak = computeDailyStreak(wonDays, todayKey);
      void persistRemoteScore('synopsis_quiz', wonQuiz, correctCount, score, nextStreak);
    }
  };

  const handleCopyShare = async (gameMode: GameMode) => {
    const text = gameMode === 'cover_blur'
      ? buildGameShareText({
          dayKey: todayKey,
          mode: 'cover_blur',
          won: coverState.won,
          attempts: coverState.guesses.length,
          maxAttempts: COVER_MAX_ATTEMPTS,
          score: coverState.score,
        })
      : buildGameShareText({
          dayKey: todayKey,
          mode: 'synopsis_quiz',
          won: quizState.answers.filter((a) => a.correct).length >= 3,
          attempts: quizState.answers.filter((a) => a.correct).length,
          maxAttempts: Math.max(1, quizQuestions.length),
          score: quizState.score,
        });
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: 'Score copié !', description: 'Tu peux le coller sur Discord ou à tes amis.' });
    } catch {
      toast({ title: 'Partage prêt', description: text });
    }
  };

  const startPracticeRound = () => {
    setPracticeSeed(`free-${Date.now()}`);
    setPracticeCover(null);
    setPracticeQuiz(null);
    setGuessInput('');
  };

  const backToDaily = () => {
    setPracticeSeed(null);
    setPracticeCover(null);
    setPracticeQuiz(null);
    setGuessInput('');
  };

  const failedAttempts = coverState.won ? coverState.guesses.length - 1 : coverState.guesses.length;
  const blurPx = getCoverBlurPx(failedAttempts, coverState.finished);

  return (
    <div className="min-h-screen flex flex-col bg-transparent text-white">
      <Header />
      <main className="flex-1 section-padding py-10 md:py-14">
        <div className="container mx-auto space-y-8">
          <section className="relative overflow-hidden rounded-sm border border-[var(--mw-border)] p-6 md:p-8 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <InkBackdrop mood="choc" tone="night" focus={{ x: 0.82, y: 0.45 }} />
            <div className="relative z-10" data-quiet>
              <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--mw-accent-coral)]">
                <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" /> Mini-jeux quotidiens
              </p>
              <h1 className="font-editorial text-3xl uppercase md:text-5xl">
                Jouer & <span className="text-[var(--mw-accent-coral)]">deviner</span>
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-[var(--mw-text-secondary)]">
                Un défi quotidien tiré directement du catalogue Manga Wave : défloute la couverture ou reconnais la série d’après son synopsis.
              </p>
            </div>
            <div className="relative z-10 flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-2 rounded-sm border border-amber-400/30 bg-amber-500/10 px-3.5 py-2 text-xs font-bold text-amber-200">
                <Flame className="h-4 w-4 text-amber-400" aria-hidden="true" />
                Série : {streak} jour{streak > 1 ? 's' : ''}
              </div>
              {isPractice ? (
                <Button variant="outline" size="sm" className="border-white/20" onClick={backToDaily}>
                  Retour au défi du jour
                </Button>
              ) : (
                <Button variant="outline" size="sm" className="border-white/20" onClick={startPracticeRound}>
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Mode libre
                </Button>
              )}
              {isPractice && (
                <Button variant="ghost" size="sm" onClick={startPracticeRound}>
                  Nouvelle série
                </Button>
              )}
            </div>
          </section>

          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
            <Tabs value={mode} onValueChange={(value) => setMode(value as GameMode)} className="space-y-6">
              <TabsList className="flex w-full justify-start gap-2 rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-1.5 h-auto">
                <TabsTrigger value="cover_blur" className="gap-2 rounded-sm px-4 py-2 text-xs font-bold uppercase data-[state=active]:bg-[var(--mw-accent-coral)] data-[state=active]:text-[#131216]">
                  <Sparkles className="h-3.5 w-3.5" /> Couverture floutée
                </TabsTrigger>
                <TabsTrigger value="synopsis_quiz" className="gap-2 rounded-sm px-4 py-2 text-xs font-bold uppercase data-[state=active]:bg-[var(--mw-accent-coral)] data-[state=active]:text-[#131216]">
                  <HelpCircle className="h-3.5 w-3.5" /> Quiz Synopsis
                </TabsTrigger>
              </TabsList>

              {/* COVER BLUR */}
              <TabsContent value="cover_blur">
                {isLoading || !coverTarget ? (
                  <div className="rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-12 text-center text-sm text-[var(--mw-text-secondary)]">
                    Préparation du défi du jour…
                  </div>
                ) : (
                  <div className="grid gap-6 rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-5 md:grid-cols-[260px_minmax(0,1fr)] md:p-7">
                    <div className="relative mx-auto w-full max-w-[260px] overflow-hidden rounded-sm border border-white/15 bg-black aspect-[2/3]">
                      <div
                        className="h-full w-full transition-[filter,transform] duration-500"
                        style={{ filter: `blur(${blurPx}px)`, transform: blurPx > 0 ? 'scale(1.14)' : 'scale(1)' }}
                      >
                        <MangaCover
                          src={coverTarget.cover_image}
                          alt={coverState.finished ? coverTarget.title : 'Couverture à deviner'}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      {!coverState.finished && (
                        <span className="absolute right-2 top-2 rounded-sm bg-black/75 px-2 py-1 text-[11px] font-bold text-white">
                          Essai {coverState.guesses.length + 1}/{COVER_MAX_ATTEMPTS}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col justify-between gap-5">
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge className="bg-[var(--mw-accent-blue)]/20 text-[var(--mw-accent-blue)] border border-[var(--mw-accent-blue)]/30">
                            {isPractice ? 'Mode libre' : `Défi du ${todayKey}`}
                          </Badge>
                          <span className="text-xs text-[var(--mw-text-secondary)]">
                            Flou actuel : {blurPx}px
                          </span>
                        </div>

                        {/* Progressive clues */}
                        <div className="space-y-2 rounded-sm border border-white/10 bg-black/25 p-4 text-xs">
                          <p className="font-bold uppercase tracking-wider text-white/60">Indices débloqués</p>
                          <p>
                            <span className="text-white/50">Format & statut :</span>{' '}
                            {coverTarget.manga_type || 'Manga'} · {statusLabel[coverTarget.status || ''] || coverTarget.status || 'Inconnu'}
                          </p>
                          {coverState.guesses.length >= 1 || coverState.finished ? (
                            <p>
                              <span className="text-white/50">Genres :</span>{' '}
                              {(coverTarget.genre || []).slice(0, 4).map(genreLabel).join(', ') || 'Non renseignés'}
                            </p>
                          ) : (
                            <p className="text-white/35">Indice 2 : débloqué après 1 essai</p>
                          )}
                          {coverState.guesses.length >= 2 || coverState.finished ? (
                            <p>
                              <span className="text-white/50">Auteur :</span>{' '}
                              {coverTarget.author || 'Non renseigné'}
                            </p>
                          ) : (
                            <p className="text-white/35">Indice 3 : débloqué après 2 essais</p>
                          )}
                          {coverState.guesses.length >= 3 || coverState.finished ? (
                            <p>
                              <span className="text-white/50">Titre :</span>{' '}
                              Commence par « {coverTarget.title.charAt(0).toUpperCase()} » ({coverTarget.title.length} caractères)
                            </p>
                          ) : (
                            <p className="text-white/35">Indice 4 : débloqué après 3 essais</p>
                          )}
                        </div>

                        {/* Previous guesses */}
                        {coverState.guesses.length > 0 && (
                          <ul className="space-y-1.5">
                            {coverState.guesses.map((guess, idx) => {
                              const isCorrect = evaluateCoverGuess(guess, coverTarget);
                              return (
                                <li
                                  key={`${guess}-${idx}`}
                                  className={`flex items-center gap-2 rounded-sm border px-3 py-2 text-xs font-medium ${
                                    isCorrect
                                      ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-100'
                                      : 'border-rose-400/35 bg-rose-500/10 text-rose-100'
                                  }`}
                                >
                                  {isCorrect ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <XCircle className="h-4 w-4 shrink-0" />}
                                  <span className="truncate">{guess}</span>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>

                      {!coverState.finished ? (
                        <form onSubmit={handleCoverFormSubmit} className="relative space-y-2">
                          <div className="flex gap-2">
                            <Input
                              value={guessInput}
                              onChange={(event) => {
                                setGuessInput(event.target.value);
                                setShowSuggestions(true);
                              }}
                              onFocus={() => setShowSuggestions(true)}
                              placeholder="Tape le titre du manga…"
                              aria-label="Deviner le titre du manga"
                              className="bg-black/30 border-white/20"
                              autoComplete="off"
                            />
                            <Button type="submit" className="btn-gradient rounded-sm px-5">
                              Valider
                            </Button>
                          </div>
                          {showSuggestions && suggestions.length > 0 && (
                            <ul className="absolute left-0 right-0 z-20 mt-1 max-h-56 overflow-y-auto rounded-sm border border-white/20 bg-[#1d1b21] shadow-xl">
                              {suggestions.map((work) => (
                                <li key={work.id}>
                                  <button
                                    type="button"
                                    onClick={() => submitCoverGuess(work.title)}
                                    className="flex w-full items-center gap-3 px-3 py-2 text-left text-xs hover:bg-white/10"
                                  >
                                    <span className="h-9 w-6 shrink-0 overflow-hidden rounded-sm">
                                      <MangaCover src={work.cover_image} alt="" className="h-full w-full object-cover" />
                                    </span>
                                    <span className="min-w-0 flex-1">
                                      <span className="block truncate font-semibold text-white">{work.title}</span>
                                      <span className="block truncate text-[11px] text-white/50">{work.author || work.manga_type || 'Manga'}</span>
                                    </span>
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="text-xs text-white/55 hover:text-white"
                            onClick={() => submitCoverGuess('(Indice demandé)')}
                          >
                            Passer et déflouter un peu plus →
                          </Button>
                        </form>
                      ) : (
                        <div className={`space-y-3 rounded-sm border p-4 ${coverState.won ? 'border-emerald-400/40 bg-emerald-500/10' : 'border-rose-400/40 bg-rose-500/10'}`}>
                          <p className="text-sm font-bold">
                            {coverState.won
                              ? `Bravo ! Trouvé en ${coverState.guesses.length}/${COVER_MAX_ATTEMPTS} · ${coverState.score} pts`
                              : `Raté ! C’était « ${coverTarget.title} »`}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <Button asChild size="sm" className="btn-gradient rounded-sm">
                              <Link to={`/manga/${coverTarget.id}`}>Voir la fiche manga</Link>
                            </Button>
                            {!isPractice && (
                              <Button type="button" size="sm" variant="outline" className="border-white/20" onClick={() => void handleCopyShare('cover_blur')}>
                                <Copy className="mr-1.5 h-3.5 w-3.5" /> Copier mon score
                              </Button>
                            )}
                            <Button type="button" size="sm" variant="outline" className="border-white/20" onClick={startPracticeRound}>
                              Rejouer en libre
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </TabsContent>

              {/* SYNOPSIS QUIZ */}
              <TabsContent value="synopsis_quiz">
                {isLoading || quizQuestions.length === 0 ? (
                  <div className="rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-12 text-center text-sm text-[var(--mw-text-secondary)]">
                    Préparation du quiz…
                  </div>
                ) : quizState.finished ? (
                  <div className="space-y-5 rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-6 md:p-8">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-[var(--mw-accent-blue)]">Quiz terminé</p>
                        <h2 className="mt-1 font-editorial text-3xl">
                          {quizState.answers.filter((a) => a.correct).length} / {quizQuestions.length} · {quizState.score} pts
                        </h2>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {!isPractice && (
                          <Button type="button" variant="outline" className="border-white/20" onClick={() => void handleCopyShare('synopsis_quiz')}>
                            <Share2 className="mr-1.5 h-4 w-4" /> Partager
                          </Button>
                        )}
                        <Button type="button" className="btn-gradient rounded-sm" onClick={startPracticeRound}>
                          Nouvelle série de questions
                        </Button>
                      </div>
                    </div>
                    <ul className="divide-y divide-[var(--mw-border)] border-t border-[var(--mw-border)]">
                      {quizQuestions.map((question, idx) => {
                        const answer = quizState.answers[idx];
                        return (
                          <li key={question.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                            <div className="flex min-w-0 items-center gap-2.5">
                              {answer?.correct
                                ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                                : <XCircle className="h-4 w-4 shrink-0 text-rose-400" />}
                              <Link to={`/manga/${question.target.id}`} className="truncate font-semibold hover:text-[var(--mw-accent-coral)]">
                                {question.target.title}
                              </Link>
                            </div>
                            <span className="shrink-0 text-xs text-white/50">{answer?.correct ? '+100 pts' : '0 pt'}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : currentQuestion ? (
                  <div className="space-y-6 rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-6 md:p-8">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="border-[var(--mw-accent-blue)]/40 text-[var(--mw-accent-blue)]">
                        Question {currentQuestionIndex + 1} / {quizQuestions.length}
                      </Badge>
                      <span className="text-xs text-[var(--mw-text-secondary)]">
                        Score actuel : {quizState.answers.filter((a) => a.correct).length * 100} pts
                      </span>
                    </div>

                    <div className="rounded-sm border border-white/10 bg-black/25 p-5">
                      <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-white/50">
                        {currentQuestion.isFallbackClue ? 'Indice du catalogue' : 'Quel manga correspond à ce synopsis ?'}
                      </p>
                      <p className="text-sm leading-7 text-white/90">{currentQuestion.prompt}</p>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      {currentQuestion.options.map((option) => (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => handleQuizAnswer(option.id)}
                          className="min-h-14 rounded-sm border border-white/15 bg-black/20 px-4 py-3 text-left text-sm font-semibold text-white transition-colors hover:border-[var(--mw-accent-coral)] hover:bg-[var(--mw-accent-coral)]/10"
                        >
                          {option.title}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </TabsContent>
            </Tabs>

            {/* Leaderboard sidebar */}
            <aside className="rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-5 h-fit space-y-4">
              <div className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-amber-400" aria-hidden="true" />
                <h2 className="font-bold">Classement du jour</h2>
              </div>
              {!user ? (
                <div className="space-y-3 text-xs text-[var(--mw-text-secondary)]">
                  <p>Connecte-toi pour enregistrer ton score et affronter tes amis chaque jour.</p>
                  <Button asChild size="sm" variant="outline" className="w-full border-white/20">
                    <Link to="/auth?redirect=/jouer">Se connecter</Link>
                  </Button>
                </div>
              ) : !leaderboardRemoteAvailable ? (
                <p className="text-xs leading-5 text-[var(--mw-text-secondary)]">
                  Mode local actif : tes scores et ta série ({streak} j) sont sauvegardés sur cet appareil. Applique la migration SQL <code className="text-white/80">v4_7</code> pour activer le classement partagé.
                </p>
              ) : leaderboard.length === 0 ? (
                <p className="text-xs text-[var(--mw-text-secondary)]">
                  Aucun score enregistré aujourd’hui sur ce mode. Sois le premier !
                </p>
              ) : (
                <ol className="space-y-2">
                  {leaderboard.map((entry, idx) => (
                    <li
                      key={entry.id}
                      className={`flex items-center justify-between gap-2 rounded-sm border px-3 py-2 text-xs ${
                        entry.user_id === user.id
                          ? 'border-[var(--mw-accent-coral)]/50 bg-[var(--mw-accent-coral)]/10'
                          : 'border-white/10 bg-black/20'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="w-5 font-bold text-white/50">#{idx + 1}</span>
                        <span className="truncate font-semibold">{entry.display_name}</span>
                      </span>
                      <span className="shrink-0 font-bold text-amber-200">{entry.score} pts</span>
                    </li>
                  ))}
                </ol>
              )}
            </aside>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Jouer;
