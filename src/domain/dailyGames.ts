import { normalizeMangaTitle } from './canonicalManga.ts';

export type GameMode = 'cover_blur' | 'synopsis_quiz';

export type GameWorkCandidate = {
  id: number;
  title: string;
  aliases?: string[] | null;
  author?: string | null;
  genre?: string[] | null;
  manga_type?: string | null;
  status?: string | null;
  cover_image?: string | null;
  description?: string | null;
  content_rating?: string | null;
};

export type SynopsisQuizQuestion = {
  id: string;
  target: GameWorkCandidate;
  prompt: string;
  isFallbackClue: boolean;
  options: Array<{ id: number; title: string }>;
  correctOptionId: number;
};

export const COVER_BLUR_LEVELS = [26, 17, 10, 4, 0] as const;
export const COVER_MAX_ATTEMPTS = COVER_BLUR_LEVELS.length;

const ADULT_RATINGS = new Set(['erotica', 'pornographic', 'explicit', 'nsfw']);

export function utcDayKey(date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function hashSeed(input: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function seededPickIndex(seed: string, length: number): number {
  if (length <= 0) return -1;
  return hashSeed(seed) % length;
}

function isSafeCoverWork(work: GameWorkCandidate): boolean {
  const title = work.title?.trim();
  const cover = work.cover_image?.trim();
  if (!title || !cover) return false;
  const rating = (work.content_rating || '').trim().toLowerCase();
  if (rating && ADULT_RATINGS.has(rating)) return false;
  return true;
}

export function selectDailyCoverWork(
  works: ReadonlyArray<GameWorkCandidate>,
  dayKey: string,
): GameWorkCandidate | null {
  const eligible = works.filter(isSafeCoverWork).sort((left, right) => left.id - right.id);
  if (eligible.length === 0) return null;
  const index = seededPickIndex(`cover_blur:${dayKey}`, eligible.length);
  return eligible[index] || null;
}

export function getCoverBlurPx(failedAttempts: number, finished: boolean): number {
  if (finished) return 0;
  const clamped = Math.max(0, Math.min(COVER_BLUR_LEVELS.length - 1, failedAttempts));
  return COVER_BLUR_LEVELS[clamped];
}

export function evaluateCoverGuess(
  guessTitle: string,
  target: Pick<GameWorkCandidate, 'title' | 'aliases'>,
): boolean {
  const normalizedGuess = normalizeMangaTitle(guessTitle || '');
  if (!normalizedGuess) return false;
  const accepted = [target.title, ...(target.aliases || [])]
    .map((candidate) => normalizeMangaTitle(candidate || ''))
    .filter(Boolean);
  return accepted.includes(normalizedGuess);
}

export function computeCoverBlurScore(won: boolean, attempts: number): number {
  if (!won) return 0;
  const safeAttempts = Math.max(1, Math.min(COVER_MAX_ATTEMPTS, attempts));
  return Math.max(100, 500 - (safeAttempts - 1) * 90);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function redactTitleFromSynopsis(
  synopsis: string,
  title: string,
  aliases: ReadonlyArray<string> = [],
): string {
  let result = synopsis.trim();
  const terms = [title, ...aliases]
    .map((term) => term?.trim() || '')
    .filter((term) => term.length >= 4)
    .sort((left, right) => right.length - left.length);

  for (const term of terms) {
    const pattern = new RegExp(escapeRegExp(term), 'gi');
    result = result.replace(pattern, '███');
  }
  return result;
}

function seededShuffle<T>(items: ReadonlyArray<T>, seed: string): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = seededPickIndex(`${seed}:${i}`, i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function buildFallbackClue(work: GameWorkCandidate): string {
  const parts: string[] = [];
  if (work.manga_type) parts.push(`Format : ${work.manga_type}`);
  if (work.genre?.length) parts.push(`Genres : ${work.genre.slice(0, 4).join(', ')}`);
  if (work.author) parts.push(`Auteur : ${work.author}`);
  if (work.status) parts.push(`Statut : ${work.status}`);
  return parts.length > 0
    ? parts.join(' · ')
    : 'Œuvre présente dans le catalogue Manga Wave.';
}

export function buildDailySynopsisQuiz(
  works: ReadonlyArray<GameWorkCandidate>,
  dayKey: string,
  count = 5,
): SynopsisQuizQuestion[] {
  const safePool = works
    .filter((work) => {
      const rating = (work.content_rating || '').trim().toLowerCase();
      return Boolean(work.title?.trim()) && (!rating || !ADULT_RATINGS.has(rating));
    })
    .sort((left, right) => left.id - right.id);

  if (safePool.length < 4 || count <= 0) return [];

  const withSynopsis = safePool.filter((work) => (work.description || '').trim().length >= 50);
  const preferredPool = withSynopsis.length >= count ? withSynopsis : safePool;
  const shuffledTargets = seededShuffle(preferredPool, `quiz_targets:${dayKey}`);
  const selectedTargets = shuffledTargets.slice(0, Math.min(count, shuffledTargets.length));

  return selectedTargets.map((target, questionIndex) => {
    const rawDescription = (target.description || '').trim();
    const hasSynopsis = rawDescription.length >= 50;
    const redacted = hasSynopsis
      ? redactTitleFromSynopsis(rawDescription, target.title, target.aliases || [])
      : buildFallbackClue(target);
    const prompt = redacted.length > 360 ? `${redacted.slice(0, 357).trimEnd()}…` : redacted;

    const distractorCandidates = safePool.filter((candidate) => candidate.id !== target.id);
    const distractors = seededShuffle(
      distractorCandidates,
      `quiz_distractors:${dayKey}:${questionIndex}:${target.id}`,
    ).slice(0, 3);

    const options = seededShuffle(
      [target, ...distractors].map((item) => ({ id: item.id, title: item.title })),
      `quiz_options:${dayKey}:${questionIndex}`,
    );

    return {
      id: `${dayKey}-${questionIndex}-${target.id}`,
      target,
      prompt,
      isFallbackClue: !hasSynopsis,
      options,
      correctOptionId: target.id,
    };
  });
}

function shiftDayKey(dayKey: string, deltaDays: number): string {
  const [year, month, day] = dayKey.split('-').map(Number);
  const date = new Date(Date.UTC(year, (month || 1) - 1, (day || 1) + deltaDays));
  return utcDayKey(date);
}

export function computeDailyStreak(wonDayKeys: ReadonlyArray<string>, todayKey: string): number {
  const wonSet = new Set(wonDayKeys.filter(Boolean));
  if (wonSet.size === 0) return 0;
  let cursor = wonSet.has(todayKey) ? todayKey : shiftDayKey(todayKey, -1);
  if (!wonSet.has(cursor)) return 0;
  let streak = 0;
  while (wonSet.has(cursor)) {
    streak += 1;
    cursor = shiftDayKey(cursor, -1);
  }
  return streak;
}

export function buildGameShareText(params: {
  dayKey: string;
  mode: GameMode;
  won: boolean;
  attempts: number;
  maxAttempts: number;
  score: number;
}): string {
  const modeLabel = params.mode === 'cover_blur' ? 'Flou du jour' : 'Quiz Synopsis';
  if (params.mode === 'cover_blur') {
    const squares = params.won
      ? `${'🟥'.repeat(Math.max(0, params.attempts - 1))}🟩`
      : '🟥'.repeat(params.maxAttempts);
    const ratio = params.won ? `${params.attempts}/${params.maxAttempts}` : `X/${params.maxAttempts}`;
    return `🌊 Manga Wave · ${modeLabel} (${params.dayKey}) · ${ratio} · ${params.score} pts ${squares}`;
  }
  return `🌊 Manga Wave · ${modeLabel} (${params.dayKey}) · ${params.attempts}/${params.maxAttempts} · ${params.score} pts`;
}
