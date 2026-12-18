import type { ChapterBookmark } from '@/domain/chapterBookmarks';

export type RecapInput = {
  mangaTitle: string;
  synopsis?: string | null;
  lastReadChapter: number;
  lastReadAt?: string | null;
  bookmarks: ChapterBookmark[];
};

export type DeterministicRecap = {
  headline: string;
  synopsisExcerpt: string | null;
  safeBookmarks: ChapterBookmark[];
  daysSinceLastRead: number | null;
};

/**
 * Filters bookmarks strictly up to `lastReadChapter` so recaps never leak spoilers.
 */
export function filterSpoilerSafeBookmarks(
  bookmarks: ChapterBookmark[],
  lastReadChapter: number,
): ChapterBookmark[] {
  return bookmarks.filter((item) => {
    const chNum = Number.parseFloat(item.chapterNumber);
    if (!Number.isFinite(chNum)) return true;
    return chNum <= lastReadChapter;
  });
}

export function buildDeterministicRecap(input: RecapInput, now = new Date()): DeterministicRecap {
  const safeBookmarks = filterSpoilerSafeBookmarks(input.bookmarks, input.lastReadChapter).slice(0, 5);
  const lastTs = input.lastReadAt ? Date.parse(input.lastReadAt) : NaN;
  const daysSinceLastRead = Number.isFinite(lastTs)
    ? Math.max(0, Math.floor((now.getTime() - lastTs) / 86_400_000))
    : null;

  const cleanSynopsis = input.synopsis?.replace(/\s+/g, ' ').trim() || null;
  const synopsisExcerpt = cleanSynopsis
    ? cleanSynopsis.length > 260
      ? `${cleanSynopsis.slice(0, 257).trim()}…`
      : cleanSynopsis
    : null;

  const headline = daysSinceLastRead !== null && daysSinceLastRead >= 14
    ? `Pause de ${daysSinceLastRead} jours — arrêté au chapitre ${input.lastReadChapter}`
    : `Arrêté au chapitre ${input.lastReadChapter}`;

  return {
    headline,
    synopsisExcerpt,
    safeBookmarks,
    daysSinceLastRead,
  };
}

export function buildAntiSpoilerRecapPrompt(input: RecapInput): string {
  const safeBookmarks = filterSpoilerSafeBookmarks(input.bookmarks, input.lastReadChapter).slice(0, 8);
  const notesBlock = safeBookmarks.length > 0
    ? safeBookmarks.map((b) => `- Ch. ${b.chapterNumber} p.${b.pageIndex + 1}: ${b.note || 'Planche marquée'}`).join('\n')
    : '(Aucune note personnelle)';

  return [
    `Tu es un assistant de lecture pour Manga Wave.`,
    `Rédige un rappel bref en français (4-6 lignes max) pour "${input.mangaTitle}".`,
    `RÈGLE ABSOLUE : ne révèle AUCUN événement au-delà du chapitre ${input.lastReadChapter}.`,
    `Contexte sûr (synopsis) : ${input.synopsis || 'Non renseigné.'}`,
    `Notes personnelles du lecteur jusqu'au chapitre ${input.lastReadChapter} :\n${notesBlock}`,
  ].join('\n\n');
}
