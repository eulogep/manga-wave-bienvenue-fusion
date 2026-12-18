// Stripstream Librarian (github.com/julienfroidefond/stripstream-librarian)
// is a self-hosted server that indexes the reader's own CBZ/CBR/PDF/EPUB
// files. Manga Wave talks to its read-only "Client API" straight from the
// browser, with a `read` token the reader creates in their own backoffice.
// Nothing goes through Manga Wave's servers: the URL and the token stay in
// this browser's localStorage.

export interface StripstreamConfig {
  baseUrl: string;
  token: string;
}

export interface StripstreamSeries {
  name: string;
  series_id: string;
  library_id: string;
  book_count: number;
  books_read_count: number;
  first_book_id: string | null;
  cover_url: string | null;
  series_status: string | null;
  start_year: number | null;
  genres: string[];
  authors: string[];
  description: string | null;
  last_read_at: string | null;
}

export interface StripstreamBook {
  id: string;
  library_id: string;
  title: string;
  series: string | null;
  series_id: string | null;
  volume: number | null;
  volume_type: string;
  page_count: number | null;
  thumbnail_url: string | null;
  reading_status: 'unread' | 'reading' | 'read' | string;
  reading_current_page: number | null;
  format: string | null;
}

export interface StripstreamPage<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export const STRIPSTREAM_STORAGE_KEY = 'mw:stripstream:config';

/** Keeps scheme + host + path, drops a trailing slash, query and hash. */
export function normalizeStripstreamUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  // Another scheme (ftp://, javascript:…) is refused rather than prefixed.
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) && !/^https?:\/\//i.test(value) && !/^[^/:]+:\d+/.test(value)) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password) return null;
  const path = url.pathname.replace(/\/+$/, '');
  return `${url.protocol}//${url.host}${path}`;
}

/** Tokens look like `stl_{prefix}_{secret}`. */
export function isStripstreamToken(raw: string): boolean {
  return /^stl_[A-Za-z0-9]+_[A-Za-z0-9_-]+$/.test(raw.trim());
}

/**
 * A page served over plain http cannot be fetched from Manga Wave, which is
 * served over https (mixed content), except on the reader's own machine.
 */
export function isBlockedMixedContent(baseUrl: string, pageProtocol: string): boolean {
  if (pageProtocol !== 'https:') return false;
  const url = new URL(baseUrl);
  if (url.protocol !== 'http:') return false;
  return !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
}

export function parseStripstreamConfig(raw: string | null): StripstreamConfig | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<StripstreamConfig>;
    const baseUrl = typeof value.baseUrl === 'string' ? normalizeStripstreamUrl(value.baseUrl) : null;
    if (!baseUrl || typeof value.token !== 'string' || !isStripstreamToken(value.token)) return null;
    return { baseUrl, token: value.token.trim() };
  } catch {
    return null;
  }
}

/** Joins an API path (absolute like `/books/x/thumbnail`, or a full URL) to the instance. */
export function stripstreamUrl(baseUrl: string, path: string, query?: Record<string, string | number | undefined>): string {
  const url = /^https?:\/\//i.test(path) ? new URL(path) : new URL(`${baseUrl}${path.startsWith('/') ? path : `/${path}`}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== '') url.searchParams.set(key, String(value));
  }
  return url.toString();
}

const volumeTypeRank: Record<string, number> = { regular: 0, integral: 1, hs: 2, oneshot: 3 };

/** Volumes in reading order: numbered volumes first, then specials, then by title. */
export function sortStripstreamBooks(books: StripstreamBook[]): StripstreamBook[] {
  return [...books].sort((a, b) => {
    const rank = (volumeTypeRank[a.volume_type] ?? 9) - (volumeTypeRank[b.volume_type] ?? 9);
    if (rank !== 0) return rank;
    if (a.volume !== null && b.volume !== null && a.volume !== b.volume) return a.volume - b.volume;
    if (a.volume === null && b.volume !== null) return 1;
    if (a.volume !== null && b.volume === null) return -1;
    return a.title.localeCompare(b.title, 'fr', { numeric: true, sensitivity: 'base' });
  });
}

/** The page to open a book at: the saved page while reading, else page 1. */
export function stripstreamStartPage(book: Pick<StripstreamBook, 'reading_status' | 'reading_current_page' | 'page_count'>): number {
  if (book.reading_status !== 'reading' || !book.reading_current_page) return 1;
  const max = book.page_count ?? book.reading_current_page;
  return Math.min(Math.max(1, book.reading_current_page), Math.max(1, max));
}

/** The body for `PATCH /books/{id}/progress` once page `page` (1-based) is shown. */
export function stripstreamProgressFor(page: number, pageCount: number): { status: 'reading' | 'read'; current_page?: number } {
  if (pageCount > 0 && page >= pageCount) return { status: 'read' };
  return { status: 'reading', current_page: Math.max(1, page) };
}

/** The book to continue a series with: the first one not finished, in reading order. */
export function nextStripstreamBook(books: StripstreamBook[]): StripstreamBook | null {
  const ordered = sortStripstreamBooks(books);
  return ordered.find((book) => book.reading_status === 'reading')
    ?? ordered.find((book) => book.reading_status !== 'read')
    ?? null;
}

export function stripstreamVolumeLabel(book: Pick<StripstreamBook, 'volume' | 'volume_type' | 'title'>): string {
  if (book.volume_type === 'oneshot') return 'One-shot';
  if (book.volume_type === 'hs') return book.volume !== null ? `Hors-série ${book.volume}` : 'Hors-série';
  if (book.volume_type === 'integral') return book.volume !== null ? `Intégrale ${book.volume}` : 'Intégrale';
  return book.volume !== null ? `Tome ${book.volume}` : book.title;
}

/** Turns a failed request into a sentence the reader can act on. */
export function describeStripstreamError(status: number | null): string {
  if (status === null) {
    return "Impossible de joindre ton serveur. Vérifie l'adresse, que le serveur est allumé et qu'il autorise ce site (CORS, voir le guide).";
  }
  if (status === 401) return 'Le token est refusé. Crée un token de lecture dans le backoffice Stripstream et colle-le ici.';
  if (status === 403) return "Ce token n'a pas accès à cette ressource.";
  if (status === 404) return 'Introuvable sur ton serveur (élément supprimé ou mauvaise adresse).';
  if (status === 429) return 'Ton serveur limite les requêtes. Réessaie dans un instant.';
  return `Ton serveur a répondu avec une erreur (${status}).`;
}
