export type KaiChapter = { slug: string; number: string; title: string | null; date: string };
export type KaiWork = {
  title: string | null;
  cover: string | null;
  status: string;
  synopsis: string | null;
  chapters: KaiChapter[];
  genres: string[];
  author: string | null;
};

type Row = Record<string, unknown>;
const isRow = (value: unknown): value is Row => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/**
 * Mangas Kaï shows only the latest chapters in its HTML, behind a "Voir N
 * chapitres de plus" button, but ships the whole work in its Nuxt payload: a
 * flat array where every object field and list entry is an index into it.
 */
export function parseMangasKaiPayload(raw: string | null | undefined, slug: string): KaiWork | null {
  if (!raw) return null;
  let table: unknown[];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    table = parsed;
  } catch {
    return null;
  }
  const at = (index: unknown): unknown => (typeof index === 'number' && index >= 0 ? table[index] : undefined);
  const listAt = (index: unknown): unknown[] => {
    const value = at(index);
    return Array.isArray(value) ? value.map(at) : [];
  };
  const names = (index: unknown): string[] => [...new Set(listAt(index).flatMap((entry) => {
    const name = isRow(entry) ? at(entry.nom) ?? at(entry.t) : entry;
    return typeof name === 'string' && name.trim() ? [name.trim()] : [];
  }))];

  const work = table.find((entry): entry is Row => isRow(entry) && 'chapitres' in entry && at(entry.slug) === slug);
  if (!work) return null;

  const chapters = listAt(work.chapitres).flatMap((entry): KaiChapter[] => {
    if (!isRow(entry)) return [];
    const chapterSlug = at(entry.slug);
    const number = typeof chapterSlug === 'string' ? chapterSlug.match(/^chapitre-(\d+(?:[.-]\d+)?)$/i)?.[1] : null;
    if (typeof chapterSlug !== 'string' || !number) return [];
    const title = at(entry.ext);
    const seconds = at(entry.date);
    return [{
      slug: chapterSlug,
      number: number.replace('-', '.'),
      title: typeof title === 'string' && title.trim() ? title.trim() : null,
      date: typeof seconds === 'number' && seconds > 0 ? new Date(seconds * 1000).toISOString() : '',
    }];
  });
  const text = (index: unknown): string | null => {
    const value = at(index);
    return typeof value === 'string' && value.trim() ? value.trim() : null;
  };
  return {
    title: text(work.t),
    cover: text(work.couv),
    status: text(work.statut) || '',
    synopsis: text(work.synopsis),
    chapters,
    genres: names(work.genres),
    author: names(work.auteurs).join(', ') || null,
  };
}

/**
 * The reader only draws the page being read (two at most), but its Nuxt payload
 * lists them all. Returns null when the page isn't the requested chapter.
 */
export function parseMangasKaiPages(html: string, workSlug: string, chapterSlug: string): string[] | null {
  const raw = html.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  if (!raw) return null;
  let table: unknown;
  try {
    table = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(table)) return null;
  const at = (index: unknown): unknown => (typeof index === 'number' && index >= 0 ? (table as unknown[])[index] : undefined);
  const slugOf = (index: unknown): unknown => {
    const entry = at(index);
    return isRow(entry) ? at(entry.slug) : undefined;
  };
  const reader = table.find((entry): entry is Row => (
    isRow(entry) && 'pages' in entry && slugOf(entry.serie) === workSlug && slugOf(entry.chapitre) === chapterSlug
  ));
  const pages = at(reader?.pages);
  if (!Array.isArray(pages)) return null;
  return pages.flatMap((index) => {
    const page = at(index);
    const url = isRow(page) ? at(page.u) : null;
    return typeof url === 'string' && url ? [url] : [];
  });
}
