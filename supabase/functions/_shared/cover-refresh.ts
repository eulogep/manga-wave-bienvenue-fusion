/**
 * AsuraScans renames a cover file when it replaces the picture. The regular sync only sees the
 * first page of the site, so a series that left it keeps pointing at a file that is gone.
 *
 * The old address is not probed: depending on the region, Cloudflare still serves a copy of it.
 * The source is asked for the current address instead, a few series at a time.
 */
export type CoverRow = { mappingId: number; mangaId: number; sourceMangaId: string; title: string; cover: string };
type Found = { id: string; coverUrl: string | null };
type Access = { search: (title: string) => Promise<Found[]>; loads: (url: string) => Promise<boolean> };

const BATCH = 5;
const PERIOD = 15 * 60_000;

/** One slice per sync, chosen by the clock: the whole list is seen in turn, with nothing to remember. */
export function batchAt<T>(rows: readonly T[], now: number, size = BATCH, period = PERIOD): T[] {
  if (rows.length === 0) return [];
  const start = (Math.floor(now / period) % Math.ceil(rows.length / size)) * size;
  return rows.slice(start, start + size);
}

/** Covers whose address changed at the source. Only the very same series counts, and only a picture that loads. */
export async function findNewCovers(rows: readonly CoverRow[], { search, loads }: Access): Promise<{ row: CoverRow; cover: string }[]> {
  const changed: { row: CoverRow; cover: string }[] = [];
  // One search after another: the source should not see a burst.
  for (const row of rows) {
    try {
      const cover = (await search(row.title)).find(({ id }) => id === row.sourceMangaId)?.coverUrl;
      if (cover && cover !== row.cover && await loads(cover)) changed.push({ row, cover });
    } catch {
      // Asked again on a later round.
    }
  }
  return changed;
}
