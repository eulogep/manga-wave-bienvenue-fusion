import { normalizeMangaTitle } from './canonicalManga.ts';

const MAX_PAGE_ATTEMPTS = 2;

/**
 * Same rule as `manga_title_key` in the database: spacing is ignored once a title
 * is long enough to be unmistakable. Sites also append "Scan VF" to their titles.
 */
export function sourceTitleKey(title: string): string {
  const normalized = normalizeMangaTitle(title).replace(/(?:\s+(?:scans?|vf))+$/, '');
  const compact = normalized.replace(/ /g, '');
  return compact.length >= 8 ? compact : normalized;
}

/** At most two different titles to look for: each one costs a request per source. */
export function titlesToSearch(titles: Array<string | null | undefined>, limit = 2): string[] {
  const byKey = new Map<string, string>();
  for (const title of titles) {
    const trimmed = title?.trim();
    if (!trimmed || !/[a-z]/i.test(trimmed)) continue;
    const key = sourceTitleKey(trimmed);
    if (key && !byKey.has(key)) byKey.set(key, trimmed);
  }
  return [...byKey.values()].slice(0, limit);
}

/**
 * A refusal, a timeout or a paused source gives the same answer seconds later:
 * retrying only delays the switch to a source that works.
 */
export function shouldRetryPages(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_PAGE_ATTEMPTS - 1) return false;
  const { status, message = '' } = (error ?? {}) as { status?: number; message?: string };
  if (status === 404 || status === 503) return false;
  return !/SOURCE_|a dépassé|a répondu 4\d\d|temporairement désactivée|aucune page/i.test(message);
}

/**
 * Collects answers until all are in, `limitMs` is reached, or an answer is good
 * enough: `graceFor` then says how long the slower sources still have.
 * Failed tasks are ignored.
 */
export function collectAnswers<T>(
  tasks: Array<Promise<T | null>>,
  limitMs: number,
  graceFor: (answer: T) => number | null,
): Promise<T[]> {
  return new Promise((resolve) => {
    const answers: Array<{ index: number; answer: T }> = [];
    let pending = tasks.length;
    let deadline = Infinity;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      clearTimeout(timer);
      resolve([...answers].sort((left, right) => left.index - right.index).map(({ answer }) => answer));
    };
    const finishWithin = (milliseconds: number) => {
      if (Date.now() + milliseconds >= deadline) return;
      deadline = Date.now() + milliseconds;
      clearTimeout(timer);
      timer = setTimeout(finish, milliseconds);
    };
    finishWithin(limitMs);
    tasks.forEach((task, index) => {
      task.then((answer) => {
        if (answer === null) return;
        answers.push({ index, answer });
        const grace = graceFor(answer);
        if (grace !== null) finishWithin(grace);
      }).catch(() => undefined).finally(() => {
        pending -= 1;
        if (pending === 0) finish();
      });
    });
    if (pending === 0) finish();
  });
}

/** Chapter number written in the address itself, for when the chapter list is not loaded yet. */
export function chapterNumberFromId(chapterId: string): string | null {
  return chapterId.match(/(?:^|[/-])(?:chapitre|chapter)[-/](\d+(?:[.-]\d+)?)\/?$/i)?.[1].replace('-', '.') ?? null;
}

export type ReaderFailureInput = {
  sourceName: string;
  chapterLabel: string | null;
  searching: boolean;
  fallbackName: string | null;
  alternativeCount: number;
};

export function describeReaderFailure(input: ReaderFailureInput): { title: string; body: string } {
  const title = `${input.sourceName} ne répond pas pour ce chapitre.`;
  if (input.fallbackName) return { title, body: `Nous passons automatiquement à ${input.fallbackName}…` };
  if (input.searching) return { title, body: 'Nous cherchons le même chapitre sur les autres sources…' };
  if (input.alternativeCount > 0) return { title, body: 'Une autre source l’a peut-être : choisissez-la ci-dessous, ou réessayez.' };
  const chapter = input.chapterLabel ? `Le ${input.chapterLabel.toLocaleLowerCase('fr')}` : 'Ce chapitre';
  return {
    title,
    body: `${chapter} n’existe sur aucune autre source pour le moment. Le problème vient du site d’origine : réessayez plus tard.`,
  };
}
