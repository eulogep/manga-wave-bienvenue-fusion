export type FriendReview = {
  id: string;
  userId: string;
  authorLabel: string;
  canonicalMangaId: number;
  rating: number;
  body: string;
  hasSpoilers: boolean;
  upToChapter: number;
  updatedAt: string;
};

export type ReadingClub = {
  id: string;
  name: string;
  joinCode: string;
  canonicalMangaId: number | null;
  mangaTitle: string;
  createdBy: string;
  createdAt: string;
};

export type ReadingClubMember = {
  clubId: string;
  userId: string;
  displayName: string;
  currentChapter: number;
  updatedAt: string;
};

export type ReadingClubNote = {
  id: string;
  clubId: string;
  userId: string;
  authorLabel: string;
  chapterNumber: number;
  body: string;
  createdAt: string;
};

export const MAX_REVIEW_LENGTH = 800;

export function normalizeReviewBody(raw: string | null | undefined): string {
  return (raw || '').trim().slice(0, MAX_REVIEW_LENGTH);
}

/**
 * Strict anti-spoiler check: hides a review body when it contains spoilers
 * beyond the reader's current reached chapter.
 */
export function isReviewSpoilerLocked(
  review: Pick<FriendReview, 'hasSpoilers' | 'upToChapter'>,
  readerMaxChapter: number,
): boolean {
  if (!review.hasSpoilers) return false;
  if (review.upToChapter <= 0) return true;
  return readerMaxChapter < review.upToChapter;
}

/**
 * Club discussions are strictly locked to chapters the reader has already reached.
 */
export function isClubNoteVisible(
  note: Pick<ReadingClubNote, 'chapterNumber'>,
  readerMaxChapter: number,
): boolean {
  return note.chapterNumber <= Math.max(0, readerMaxChapter);
}

export function generateClubJoinCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return `CLUB-${Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('')}`;
}
