/**
 * Stripstream Librarian Client API Adapter
 * Connects Manga Wave to a self-hosted https://github.com/julienfroidefond/stripstream-librarian
 * instance (Rust API serving CBZ/CBR/PDF/EPUB collections via scope `read` Bearer token).
 *
 * Security: STRIPSTREAM_API_TOKEN stays strictly server-side; thumbnails and pages are
 * served through authenticated Manga Wave proxy endpoints (/api/extract/stripstream/*).
 */
import { extractorCache } from '../lib/extractor-cache.js';
import type { Chapter, MangaDetail, SearchResult, SourceExtractor } from '../lib/extractor-types.js';

export type StripstreamConfig = {
  baseUrl: string;
  token: string;
};

const UUID_OR_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,127}$/i;

export function resolveStripstreamConfig(
  env: Record<string, string | undefined> = process.env,
): StripstreamConfig | null {
  const rawUrl = env.STRIPSTREAM_API_URL?.trim();
  const token = env.STRIPSTREAM_API_TOKEN?.trim() || '';
  if (!rawUrl) return null;
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('STRIPSTREAM_API_URL doit utiliser http ou https.');
  }
  return {
    baseUrl: parsed.origin + parsed.pathname.replace(/\/+$/, ''),
    token,
  };
}

export function assertSafeStripstreamId(value: string): string {
  const clean = decodeURIComponent(value).trim();
  if (!clean || !UUID_OR_ID_PATTERN.test(clean)) {
    throw new Error('Identifiant Stripstream Librarian invalide.');
  }
  return clean;
}

export function buildStripstreamThumbnailProxyUrl(bookId: string | null | undefined): string | null {
  if (!bookId || !UUID_OR_ID_PATTERN.test(bookId.trim())) return null;
  return `/api/extract/stripstream/thumbnail/${encodeURIComponent(bookId.trim())}`;
}

export function buildStripstreamPageProxyUrls(bookId: string, pageCount: number): string[] {
  const safeBookId = assertSafeStripstreamId(bookId);
  const count = Math.max(0, Math.min(2_000, Math.floor(pageCount)));
  return Array.from(
    { length: count },
    (_, idx) => `/api/extract/stripstream/page/${encodeURIComponent(safeBookId)}/${idx + 1}`,
  );
}

type RawSeriesHit = {
  series_id?: string;
  id?: string;
  name?: string;
  title?: string;
  first_book_id?: string | null;
  cover_book_id?: string | null;
  status?: string | null;
  genres?: string[];
  author?: string | null;
};

type RawBookHit = {
  id?: string;
  book_id?: string;
  series_id?: string | null;
  series_name?: string | null;
  title?: string;
  number?: string | number | null;
  volume?: string | number | null;
  page_count?: number;
  pages_count?: number;
  language?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

export function normalizeStripstreamSearchPayload(payload: unknown, baseUrl: string): SearchResult[] {
  if (!payload || typeof payload !== 'object') return [];
  const rec = payload as { series_hits?: RawSeriesHit[]; hits?: RawBookHit[]; items?: RawSeriesHit[]; data?: RawSeriesHit[] };
  const seriesList: RawSeriesHit[] = Array.isArray(rec.series_hits)
    ? rec.series_hits
    : Array.isArray(rec.items)
      ? rec.items
      : Array.isArray(rec.data)
        ? rec.data
        : [];

  const seen = new Set<string>();
  const results: SearchResult[] = [];

  for (const series of seriesList) {
    const id = String(series.series_id || series.id || '').trim();
    const title = String(series.name || series.title || '').trim();
    if (!id || !title || seen.has(id)) continue;
    seen.add(id);

    const coverBookId = series.first_book_id || series.cover_book_id || null;
    results.push({
      id,
      title,
      coverUrl: buildStripstreamThumbnailProxyUrl(coverBookId),
      status: (series.status || 'ongoing').toLowerCase(),
      rating: null,
      genres: Array.isArray(series.genres) ? series.genres : [],
      author: series.author || null,
      url: `${baseUrl}/series/${encodeURIComponent(id)}/details`,
    });
  }

  // Fallback to individual book hits if no series_hits matched
  if (results.length === 0 && Array.isArray(rec.hits)) {
    for (const book of rec.hits) {
      const seriesId = String(book.series_id || book.id || book.book_id || '').trim();
      const title = String(book.series_name || book.title || '').trim();
      if (!seriesId || !title || seen.has(seriesId)) continue;
      seen.add(seriesId);
      const bookId = String(book.id || book.book_id || '');
      results.push({
        id: seriesId,
        title,
        coverUrl: buildStripstreamThumbnailProxyUrl(bookId),
        status: 'ongoing',
        rating: null,
        genres: [],
        author: null,
        url: `${baseUrl}/series/${encodeURIComponent(seriesId)}/details`,
      });
    }
  }

  return results;
}

export function normalizeStripstreamSeriesDetail(
  seriesId: string,
  payload: unknown,
  baseUrl: string,
): MangaDetail {
  const rec = (payload && typeof payload === 'object' ? payload : {}) as {
    id?: string;
    name?: string;
    title?: string;
    summary?: string | null;
    description?: string | null;
    status?: string | null;
    authors?: Array<string | { name?: string }>;
    author?: string | null;
    genres?: Array<string | { name?: string }>;
    books?: RawBookHit[];
    first_book_id?: string | null;
  };

  const books = Array.isArray(rec.books) ? rec.books : [];
  const chapters: Chapter[] = books
    .filter((book) => Boolean(book.id || book.book_id))
    .map((book, idx) => {
      const bookId = String(book.id || book.book_id);
      const rawNum = book.volume ?? book.number;
      const chapterNumber = rawNum !== undefined && rawNum !== null && String(rawNum).trim() !== ''
        ? String(rawNum).trim()
        : String(idx + 1);
      return {
        id: bookId,
        chapterNumber,
        title: book.title?.trim() || null,
        date: book.updated_at || book.created_at || '',
        language: (book.language || 'fr').toLowerCase(),
        url: `${baseUrl}/books/${encodeURIComponent(bookId)}`,
      };
    })
    .reverse();

  const firstBookId = rec.first_book_id || books[0]?.id || books[0]?.book_id || null;
  const authorFromList = Array.isArray(rec.authors) && rec.authors.length > 0
    ? (typeof rec.authors[0] === 'string' ? rec.authors[0] : rec.authors[0]?.name || null)
    : null;
  const genres = Array.isArray(rec.genres)
    ? rec.genres
      .map((entry) => (typeof entry === 'string' ? entry : entry?.name || ''))
      .filter(Boolean)
    : [];

  return {
    id: seriesId,
    title: String(rec.name || rec.title || seriesId),
    coverUrl: buildStripstreamThumbnailProxyUrl(firstBookId),
    author: rec.author || authorFromList,
    status: (rec.status || 'ongoing').toLowerCase(),
    genres,
    synopsis: rec.summary || rec.description || null,
    chapters,
  };
}

async function stripstreamFetch(path: string, accept = 'application/json'): Promise<Response> {
  const config = resolveStripstreamConfig();
  if (!config) {
    throw new Error('STRIPSTREAM_API_URL non configuré sur le serveur.');
  }
  const headers: Record<string, string> = {
    Accept: accept,
    'User-Agent': 'MangaWave/4.5 (+https://github.com/eulogep/manga-wave-bienvenue-fusion)',
  };
  if (config.token) {
    headers.Authorization = `Bearer ${config.token}`;
  }
  return fetch(`${config.baseUrl}${path}`, {
    headers,
    signal: AbortSignal.timeout(20_000),
  });
}

async function stripstreamJson<T>(path: string): Promise<T> {
  const response = await stripstreamFetch(path, 'application/json');
  if (!response.ok) {
    throw new Error(`Stripstream Librarian HTTP ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export async function fetchStripstreamBinaryAsset(
  kind: 'thumbnail' | 'page',
  bookId: string,
  pageNumber?: number,
): Promise<{ contentType: string; buffer: Buffer; status: number }> {
  const safeBookId = assertSafeStripstreamId(bookId);
  const path = kind === 'thumbnail'
    ? `/books/${encodeURIComponent(safeBookId)}/thumbnail`
    : `/books/${encodeURIComponent(safeBookId)}/pages/${Math.max(1, Math.floor(pageNumber || 1))}?format=webp&quality=85&width=1600`;

  const response = await stripstreamFetch(path, 'image/webp,image/jpeg,image/png,image/*,*/*;q=0.8');
  if (!response.ok) {
    return {
      contentType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ error: `Stripstream asset HTTP ${response.status}` })),
      status: response.status,
    };
  }
  return {
    contentType: response.headers.get('content-type') || 'image/webp',
    buffer: Buffer.from(await response.arrayBuffer()),
    status: 200,
  };
}

export const stripstreamLibrarianExtractor: SourceExtractor = {
  id: 'stripstream',
  name: 'Stripstream Librarian',

  async search(query: string): Promise<SearchResult[]> {
    const config = resolveStripstreamConfig();
    if (!config) return [];
    const clean = query.trim();
    if (!clean) return [];
    const cacheKey = `stripstream|search|${clean.toLowerCase()}`;
    const cached = extractorCache.get<SearchResult[]>(cacheKey);
    if (cached) return cached;

    const payload = await stripstreamJson<unknown>(`/search?q=${encodeURIComponent(clean)}&limit=24`);
    const results = normalizeStripstreamSearchPayload(payload, config.baseUrl);
    extractorCache.set(cacheKey, results);
    return results;
  },

  async getPopular(page = 1): Promise<SearchResult[]> {
    const config = resolveStripstreamConfig();
    if (!config) return [];
    const cacheKey = `stripstream|popular|${page}`;
    const cached = extractorCache.get<SearchResult[]>(cacheKey);
    if (cached) return cached;

    const payload = await stripstreamJson<unknown>(`/series?page=${Math.max(1, page)}&limit=24`);
    const results = normalizeStripstreamSearchPayload(payload, config.baseUrl);
    extractorCache.set(cacheKey, results);
    return results;
  },

  async getDetail(seriesId: string): Promise<MangaDetail> {
    const config = resolveStripstreamConfig();
    if (!config) throw new Error('STRIPSTREAM_API_URL non configuré.');
    const safeId = assertSafeStripstreamId(seriesId);
    const cacheKey = `stripstream|detail|${safeId}`;
    const cached = extractorCache.get<MangaDetail>(cacheKey);
    if (cached) return cached;

    const payload = await stripstreamJson<unknown>(`/series/${encodeURIComponent(safeId)}/details`);
    const detail = normalizeStripstreamSeriesDetail(safeId, payload, config.baseUrl);
    extractorCache.set(cacheKey, detail);
    return detail;
  },

  async getPages(bookId: string): Promise<string[]> {
    const safeBookId = assertSafeStripstreamId(bookId);
    const cacheKey = `stripstream|pages|${safeBookId}`;
    const cached = extractorCache.get<string[]>(cacheKey);
    if (cached) return cached;

    const book = await stripstreamJson<{ page_count?: number; pages_count?: number; pages?: number }>(
      `/books/${encodeURIComponent(safeBookId)}`,
    );
    const count = Number(book.page_count ?? book.pages_count ?? book.pages ?? 0);
    if (!Number.isFinite(count) || count <= 0) {
      throw new Error('Nombre de pages introuvable pour ce tome Stripstream Librarian.');
    }
    const urls = buildStripstreamPageProxyUrls(safeBookId, count);
    extractorCache.set(cacheKey, urls);
    return urls;
  },
};
