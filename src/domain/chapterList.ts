import { normalizeLogicalChapterNumber } from './chapterMatching.ts';

export type ChapterListItem = {
  id: string;
  chapterNumber: string;
  title?: string | null;
  date?: string | null;
  scanlationGroup?: string | null;
  scanlationGroups?: string[];
};

export type ChapterSort = 'desc' | 'asc';

const normalizeText = (value: string): string => value.normalize('NFKD')
  .replace(/\p{M}/gu, '')
  .toLocaleLowerCase('fr')
  .replace(/[^\p{L}\p{N}.]+/gu, ' ')
  .trim();

export function filterChapters<T extends ChapterListItem>(chapters: T[], query: string): T[] {
  const wanted = normalizeText(query);
  if (!wanted) return chapters;
  return chapters.filter((chapter) => normalizeText([
    chapter.chapterNumber,
    chapter.title,
    chapter.scanlationGroup,
    ...(chapter.scanlationGroups || []),
  ].filter(Boolean).join(' ')).includes(wanted));
}

const volumeNumber = (value: string): number | null => {
  const match = value.match(/^(?:volume|tome|vol\.?)\s*(\d+(?:[.,]\d+)?)/i);
  return match ? Number(match[1].replace(',', '.')) : null;
};

export function sortChapters<T extends ChapterListItem>(chapters: T[], direction: ChapterSort): T[] {
  return [...chapters].sort((left, right) => {
    // Collected volumes tell the story before the loose chapters that follow.
    const leftVolume = volumeNumber(left.chapterNumber);
    const rightVolume = volumeNumber(right.chapterNumber);
    if (leftVolume !== null || rightVolume !== null) {
      const difference = leftVolume !== null && rightVolume !== null
        ? leftVolume - rightVolume
        : leftVolume !== null ? -1 : 1;
      if (difference) return direction === 'asc' ? difference : -difference;
    }

    const leftNumber = normalizeLogicalChapterNumber(left.chapterNumber);
    const rightNumber = normalizeLogicalChapterNumber(right.chapterNumber);
    if (leftNumber && rightNumber) {
      const difference = Number(leftNumber) - Number(rightNumber);
      if (difference) return direction === 'asc' ? difference : -difference;
    } else if (leftNumber) return -1;
    else if (rightNumber) return 1;

    const dateDifference = (Date.parse(right.date || '') || 0) - (Date.parse(left.date || '') || 0);
    if (dateDifference) return direction === 'desc' ? dateDifference : -dateDifference;
    return left.id.localeCompare(right.id);
  });
}

export function firstReadableChapter<T extends ChapterListItem>(chapters: T[]): T | null {
  return sortChapters(chapters, 'asc')[0] || null;
}
