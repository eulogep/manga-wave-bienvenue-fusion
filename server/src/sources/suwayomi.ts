/**
 * Suwayomi-Server (Tachidesk / Mihon extensions) Adapter
 * Connects Manga Wave to a self-hosted Suwayomi-Server instance via its official
 * GraphQL endpoint (`/api/graphql`) and proxies thumbnails/pages server-side so
 * credentials stay private and any FR community extension works seamlessly.
 *
 * Security: SUWAYOMI_AUTH_TOKEN / SUWAYOMI_USERNAME / SUWAYOMI_PASSWORD never
 * leave the server. Only numeric IDs and relative `/api/v1/*` asset paths are proxied.
 */
import { extractorCache } from '../lib/extractor-cache.js';
import type { Chapter, MangaDetail, SearchResult, SourceExtractor } from '../lib/extractor-types.js';

export type SuwayomiConfig = {
  baseUrl: string;
  authHeader: string | null;
  langs: string[];
  maxSources: number;
};

export type SuwayomiSourceNode = {
  id: string;
  name: string;
  lang: string;
  isNsfw?: boolean;
  supportsLatest?: boolean;
  iconUrl?: string | null;
  iconProxyUrl?: string | null;
};

export type SuwayomiMangaNode = {
  id: number | string;
  title: string;
  author?: string | null;
  artist?: string | null;
  description?: string | null;
  genre?: string[] | null;
  status?: string | null;
  realUrl?: string | null;
  thumbnailUrl?: string | null;
  source?: {
    id?: string;
    name?: string;
    lang?: string;
  } | null;
};

export type SuwayomiChapterNode = {
  id: number | string;
  name?: string | null;
  chapterNumber?: number | string | null;
  uploadDate?: string | number | null;
  scanlator?: string | null;
  realUrl?: string | null;
  sourceOrder?: number | null;
};

const NUMERIC_ID_PATTERN = /^\d{1,12}$/;
const SOURCE_ID_PATTERN = /^\d{1,24}$/;

export function resolveSuwayomiConfig(
  env: Record<string, string | undefined> = process.env,
): SuwayomiConfig | null {
  const rawUrl = env.SUWAYOMI_API_URL?.trim();
  if (!rawUrl) return null;
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('SUWAYOMI_API_URL doit utiliser http ou https.');
  }

  const token = env.SUWAYOMI_AUTH_TOKEN?.trim();
  const username = env.SUWAYOMI_USERNAME?.trim();
  const password = env.SUWAYOMI_PASSWORD ?? '';
  let authHeader: string | null = null;
  if (token) {
    authHeader = `Bearer ${token}`;
  } else if (username) {
    const encoded = Buffer.from(`${username}:${password}`, 'utf8').toString('base64');
    authHeader = `Basic ${encoded}`;
  }

  const rawLangs = (env.SUWAYOMI_LANGS || 'fr')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  const langs = rawLangs.length > 0 ? Array.from(new Set(rawLangs)) : ['fr'];

  const parsedMax = Number.parseInt(env.SUWAYOMI_MAX_SOURCES || '6', 10);
  const maxSources = Number.isFinite(parsedMax) ? Math.max(1, Math.min(15, parsedMax)) : 6;

  return {
    baseUrl: parsed.origin + parsed.pathname.replace(/\/+$/, ''),
    authHeader,
    langs,
    maxSources,
  };
}

export function assertSafeSuwayomiId(value: string | number): string {
  const clean = decodeURIComponent(String(value)).trim();
  if (!NUMERIC_ID_PATTERN.test(clean)) {
    throw new Error('Identifiant Suwayomi invalide.');
  }
  return clean;
}

export function assertSafeSuwayomiSourceId(value: string | number): string {
  const clean = decodeURIComponent(String(value)).trim();
  if (!SOURCE_ID_PATTERN.test(clean)) {
    throw new Error('Identifiant de source Suwayomi invalide.');
  }
  return clean;
}

export function buildSuwayomiIconProxyUrl(sourceId: string | null | undefined): string | null {
  if (!sourceId) return null;
  const clean = String(sourceId).trim();
  if (!SOURCE_ID_PATTERN.test(clean)) return null;
  return `/api/extract/suwayomi/icon/${clean}`;
}

export function buildSuwayomiThumbnailProxyUrl(mangaId: number | string | null | undefined): string | null {
  if (mangaId === null || mangaId === undefined) return null;
  const clean = String(mangaId).trim();
  if (!NUMERIC_ID_PATTERN.test(clean)) return null;
  return `/api/extract/suwayomi/thumbnail/${clean}`;
}

export function buildSuwayomiPageProxyUrl(chapterId: number | string, pageIndex: number): string {
  const safeChapterId = assertSafeSuwayomiId(chapterId);
  const safeIndex = Math.max(0, Math.min(2_000, Math.floor(pageIndex)));
  return `/api/extract/suwayomi/page/${safeChapterId}/${safeIndex}`;
}

export function assertSafeSuwayomiAssetPath(rawPath: string): string {
  const clean = rawPath.trim();
  if (!clean.startsWith('/api/v1/') || clean.includes('..') || clean.includes('://')) {
    throw new Error('Chemin d’image Suwayomi non autorisé.');
  }
  return clean;
}

function normalizeSuwayomiStatus(raw: string | null | undefined): string {
  const value = (raw || '').trim().toUpperCase();
  if (value === 'COMPLETED' || value === 'PUBLISHING_FINISHED') return 'completed';
  if (value === 'ON_HIATUS') return 'hiatus';
  if (value === 'CANCELLED') return 'cancelled';
  return 'ongoing';
}

function extractChapterNumber(chapter: SuwayomiChapterNode, fallbackIndex: number): string {
  const numeric = Number(chapter.chapterNumber);
  if (Number.isFinite(numeric) && numeric >= 0) {
    return Number.isInteger(numeric) ? String(numeric) : String(numeric);
  }
  const match = (chapter.name || '').match(/(?:ch(?:apitre|\.)?|ep(?:isode|\.)?)\s*(\d+(?:[.,]\d+)?)/i)
    || (chapter.name || '').match(/\b(\d+(?:[.,]\d+)?)\b/);
  if (match) return match[1].replace(',', '.');
  return String(fallbackIndex + 1);
}

function formatUploadDate(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined || raw === '') return '';
  const numeric = Number(raw);
  if (Number.isFinite(numeric) && numeric > 0) {
    // Suwayomi GraphQL may return epoch seconds or milliseconds depending on version.
    const ms = numeric > 10_000_000_000 ? numeric : numeric * 1000;
    return new Date(ms).toISOString();
  }
  const parsed = Date.parse(String(raw));
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : '';
}

export function filterSuwayomiSourcesByLang(
  sources: ReadonlyArray<SuwayomiSourceNode>,
  allowedLangs: ReadonlyArray<string>,
  maxSources = 6,
): SuwayomiSourceNode[] {
  const langOrder = new Map(allowedLangs.map((lang, idx) => [lang.toLowerCase(), idx]));
  const limit = Math.max(1, Math.min(50, Math.floor(maxSources)));
  return sources
    .filter((source) => {
      if (!source || !source.id || !source.name) return false;
      if (source.isNsfw) return false;
      return langOrder.has((source.lang || '').toLowerCase());
    })
    .sort((left, right) => {
      const lRank = langOrder.get((left.lang || '').toLowerCase()) ?? 99;
      const rRank = langOrder.get((right.lang || '').toLowerCase()) ?? 99;
      if (lRank !== rRank) return lRank - rRank;
      return left.name.localeCompare(right.name, 'fr');
    })
    .slice(0, limit);
}

export function normalizeSuwayomiSearchNodes(
  nodes: ReadonlyArray<SuwayomiMangaNode>,
  baseUrl: string,
): SearchResult[] {
  const seen = new Set<string>();
  const results: SearchResult[] = [];
  for (const node of nodes) {
    const id = node?.id !== undefined && node?.id !== null ? String(node.id).trim() : '';
    const title = (node?.title || '').trim();
    if (!NUMERIC_ID_PATTERN.test(id) || !title || seen.has(id)) continue;
    seen.add(id);
    results.push({
      id,
      title,
      coverUrl: buildSuwayomiThumbnailProxyUrl(id),
      status: normalizeSuwayomiStatus(node.status),
      rating: null,
      genres: Array.isArray(node.genre) ? node.genre.filter(Boolean) : [],
      author: node.author?.trim() || null,
      url: node.realUrl || `${baseUrl}/manga/${id}`,
    });
  }
  return results;
}

export function normalizeSuwayomiDetail(
  manga: SuwayomiMangaNode,
  rawChapters: ReadonlyArray<SuwayomiChapterNode>,
  baseUrl: string,
): MangaDetail {
  const id = assertSafeSuwayomiId(manga.id);
  const lang = (manga.source?.lang || 'fr').toLowerCase();

  const chapters: Chapter[] = rawChapters
    .filter((ch) => ch && NUMERIC_ID_PATTERN.test(String(ch.id)))
    .map((ch, idx) => ({
      id: String(ch.id),
      chapterNumber: extractChapterNumber(ch, idx),
      title: ch.name?.trim() || null,
      date: formatUploadDate(ch.uploadDate),
      language: lang,
      url: ch.realUrl || `${baseUrl}/manga/${id}/chapter/${ch.id}`,
      _order: Number(ch.sourceOrder ?? idx),
    }))
    .sort((left, right) => {
      const lNum = Number.parseFloat(left.chapterNumber);
      const rNum = Number.parseFloat(right.chapterNumber);
      if (Number.isFinite(lNum) && Number.isFinite(rNum) && lNum !== rNum) {
        return rNum - lNum;
      }
      return right._order - left._order;
    })
    .map(({ _order: _, ...chapter }) => chapter);

  return {
    id,
    title: (manga.title || id).trim(),
    coverUrl: buildSuwayomiThumbnailProxyUrl(id),
    author: manga.author?.trim() || manga.artist?.trim() || null,
    status: normalizeSuwayomiStatus(manga.status),
    genres: Array.isArray(manga.genre) ? manga.genre.filter(Boolean) : [],
    synopsis: manga.description?.trim() || null,
    chapters,
  };
}

async function suwayomiGraphql<T>(
  query: string,
  variables: Record<string, unknown> = {},
): Promise<T> {
  const config = resolveSuwayomiConfig();
  if (!config) throw new Error('SUWAYOMI_API_URL non configuré sur le serveur.');

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'User-Agent': 'MangaWave/4.9 (+https://github.com/eulogep/manga-wave-bienvenue-fusion)',
  };
  if (config.authHeader) {
    headers.Authorization = config.authHeader;
  }

  const response = await fetch(`${config.baseUrl}/api/graphql`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!response.ok) {
    throw new Error(`Suwayomi GraphQL HTTP ${response.status}`);
  }
  const json = (await response.json()) as { data?: T; errors?: Array<{ message?: string }> };
  if (json.errors?.length) {
    throw new Error(`Suwayomi GraphQL error: ${json.errors[0].message || 'unknown'}`);
  }
  if (!json.data) {
    throw new Error('Suwayomi GraphQL: réponse vide.');
  }
  return json.data;
}

const SOURCES_QUERY = `
  query MangaWaveSources {
    sources {
      nodes {
        id
        name
        lang
        isNsfw
        supportsLatest
        iconUrl
      }
    }
  }
`;

const FETCH_SOURCE_MANGA_MUTATION = `
  mutation MangaWaveFetchSourceManga($input: FetchSourceMangaInput!) {
    fetchSourceManga(input: $input) {
      hasNextPage
      mangas {
        id
        title
        author
        genre
        status
        realUrl
        thumbnailUrl
        source {
          id
          name
          lang
        }
      }
    }
  }
`;

const FETCH_MANGA_DETAIL_QUERY = `
  query MangaWaveMangaDetail($id: Int!) {
    manga(id: $id) {
      id
      title
      author
      artist
      description
      genre
      status
      realUrl
      thumbnailUrl
      source {
        id
        name
        lang
      }
    }
  }
`;

const FETCH_CHAPTERS_MUTATION = `
  mutation MangaWaveFetchChapters($input: FetchChaptersInput!) {
    fetchChapters(input: $input) {
      chapters {
        id
        name
        chapterNumber
        uploadDate
        scanlator
        realUrl
        sourceOrder
      }
    }
  }
`;

const FETCH_CHAPTER_PAGES_MUTATION = `
  mutation MangaWaveFetchChapterPages($input: FetchChapterPagesInput!) {
    fetchChapterPages(input: $input) {
      pages
    }
  }
`;

export async function listSuwayomiSources(options?: {
  refresh?: boolean;
  limit?: number;
}): Promise<{
  configured: boolean;
  langs: string[];
  sources: SuwayomiSourceNode[];
}> {
  const config = resolveSuwayomiConfig();
  if (!config) {
    return { configured: false, langs: [], sources: [] };
  }
  const effectiveLimit = options?.limit ?? 25;
  const cacheKey = `suwayomi|sources|${config.langs.join(',')}|${effectiveLimit}`;
  if (!options?.refresh) {
    const cached = extractorCache.get<SuwayomiSourceNode[]>(cacheKey);
    if (cached) {
      return { configured: true, langs: config.langs, sources: cached };
    }
  }

  const data = await suwayomiGraphql<{ sources?: { nodes?: SuwayomiSourceNode[] } }>(SOURCES_QUERY);
  const filtered = filterSuwayomiSourcesByLang(
    data.sources?.nodes || [],
    config.langs,
    effectiveLimit,
  ).map((source) => ({
    ...source,
    iconProxyUrl: source.iconUrl ? buildSuwayomiIconProxyUrl(source.id) : null,
  }));
  extractorCache.set(cacheKey, filtered);
  return { configured: true, langs: config.langs, sources: filtered };
}

export async function fetchSuwayomiIconAsset(
  sourceId: string,
): Promise<{ contentType: string; buffer: Buffer; status: number }> {
  const config = resolveSuwayomiConfig();
  if (!config) {
    return {
      contentType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ error: 'SUWAYOMI_API_URL non configuré.' })),
      status: 503,
    };
  }
  const safeSourceId = assertSafeSuwayomiSourceId(sourceId);
  const { sources } = await listSuwayomiSources({ limit: 50 });
  const target = sources.find((entry) => entry.id === safeSourceId);
  if (!target?.iconUrl) {
    return {
      contentType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ error: 'Icône de source introuvable.' })),
      status: 404,
    };
  }
  const safePath = assertSafeSuwayomiAssetPath(target.iconUrl);
  const headers: Record<string, string> = {
    Accept: 'image/png,image/webp,image/*,*/*;q=0.8',
    'User-Agent': 'MangaWave/4.9 (+https://github.com/eulogep/manga-wave-bienvenue-fusion)',
  };
  if (config.authHeader) {
    headers.Authorization = config.authHeader;
  }
  const response = await fetch(`${config.baseUrl}${safePath}`, {
    headers,
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    return {
      contentType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ error: `Suwayomi icon HTTP ${response.status}` })),
      status: response.status,
    };
  }
  return {
    contentType: response.headers.get('content-type') || 'image/png',
    buffer: Buffer.from(await response.arrayBuffer()),
    status: 200,
  };
}

export async function browseSuwayomiSource(
  sourceId: string,
  options: { type?: 'popular' | 'latest' | 'search'; page?: number; query?: string } = {},
): Promise<{
  sourceId: string;
  type: 'popular' | 'latest' | 'search';
  page: number;
  hasNextPage: boolean;
  results: SearchResult[];
}> {
  const config = resolveSuwayomiConfig();
  if (!config) {
    throw new Error('SUWAYOMI_API_URL non configuré sur le serveur.');
  }
  const safeSourceId = assertSafeSuwayomiSourceId(sourceId);
  const type = options.type === 'latest' || options.type === 'search' ? options.type : 'popular';
  const page = Math.max(1, Math.floor(options.page || 1));
  const query = (options.query || '').trim();
  const cacheKey = `suwayomi|browse|${safeSourceId}|${type}|${page}|${query.toLowerCase()}`;
  const cached = extractorCache.get<{ hasNextPage: boolean; results: SearchResult[] }>(cacheKey);
  if (cached) {
    return { sourceId: safeSourceId, type, page, ...cached };
  }

  const gqlType = type === 'latest' ? 'LATEST' : type === 'search' ? 'SEARCH' : 'POPULAR';
  const data = await suwayomiGraphql<{
    fetchSourceManga?: { hasNextPage?: boolean; mangas?: SuwayomiMangaNode[] };
  }>(FETCH_SOURCE_MANGA_MUTATION, {
    input: {
      source: safeSourceId,
      type: gqlType,
      page,
      ...(type === 'search' && query ? { query } : {}),
    },
  });
  const payload = {
    hasNextPage: Boolean(data.fetchSourceManga?.hasNextPage),
    results: normalizeSuwayomiSearchNodes(data.fetchSourceManga?.mangas || [], config.baseUrl),
  };
  extractorCache.set(cacheKey, payload);
  return { sourceId: safeSourceId, type, page, ...payload };
}

async function resolveSuwayomiChapterAssetPaths(chapterId: string): Promise<string[]> {
  const safeChapterId = assertSafeSuwayomiId(chapterId);
  const cacheKey = `suwayomi|raw-pages|${safeChapterId}`;
  const cached = extractorCache.get<string[]>(cacheKey);
  if (cached) return cached;

  const data = await suwayomiGraphql<{
    fetchChapterPages?: { pages?: string[] };
  }>(FETCH_CHAPTER_PAGES_MUTATION, {
    input: { chapterId: Number(safeChapterId) },
  });
  const rawPages = Array.isArray(data.fetchChapterPages?.pages)
    ? data.fetchChapterPages.pages
    : [];
  const safePaths = rawPages.map(assertSafeSuwayomiAssetPath);
  if (safePaths.length > 0) {
    extractorCache.set(cacheKey, safePaths);
  }
  return safePaths;
}

export async function fetchSuwayomiBinaryAsset(
  kind: 'thumbnail' | 'page',
  id: string,
  pageIndex = 0,
): Promise<{ contentType: string; buffer: Buffer; status: number }> {
  const config = resolveSuwayomiConfig();
  if (!config) {
    return {
      contentType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ error: 'SUWAYOMI_API_URL non configuré.' })),
      status: 503,
    };
  }
  const safeId = assertSafeSuwayomiId(id);
  let targetPath: string;
  if (kind === 'thumbnail') {
    targetPath = `/api/v1/manga/${safeId}/thumbnail`;
  } else {
    const pages = await resolveSuwayomiChapterAssetPaths(safeId);
    const idx = Math.max(0, Math.floor(pageIndex));
    if (idx >= pages.length) {
      return {
        contentType: 'application/json',
        buffer: Buffer.from(JSON.stringify({ error: 'Page introuvable sur Suwayomi.' })),
        status: 404,
      };
    }
    targetPath = pages[idx];
  }

  const headers: Record<string, string> = {
    Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.8',
    'User-Agent': 'MangaWave/4.9 (+https://github.com/eulogep/manga-wave-bienvenue-fusion)',
  };
  if (config.authHeader) {
    headers.Authorization = config.authHeader;
  }

  const response = await fetch(`${config.baseUrl}${targetPath}`, {
    headers,
    signal: AbortSignal.timeout(25_000),
  });
  if (!response.ok) {
    return {
      contentType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ error: `Suwayomi asset HTTP ${response.status}` })),
      status: response.status,
    };
  }
  return {
    contentType: response.headers.get('content-type') || 'image/jpeg',
    buffer: Buffer.from(await response.arrayBuffer()),
    status: 200,
  };
}

async function queryMultipleSources(
  type: 'SEARCH' | 'POPULAR',
  page: number,
  query?: string,
): Promise<SearchResult[]> {
  const config = resolveSuwayomiConfig();
  if (!config) return [];
  const { sources } = await listSuwayomiSources({ limit: config.maxSources });
  if (sources.length === 0) return [];

  const settled = await Promise.allSettled(
    sources.map((source) =>
      suwayomiGraphql<{ fetchSourceManga?: { mangas?: SuwayomiMangaNode[] } }>(
        FETCH_SOURCE_MANGA_MUTATION,
        {
          input: {
            source: source.id,
            type,
            page: Math.max(1, page),
            ...(type === 'SEARCH' && query ? { query } : {}),
          },
        },
      ),
    ),
  );

  const nodes: SuwayomiMangaNode[] = [];
  for (const outcome of settled) {
    if (outcome.status === 'fulfilled') {
      const list = outcome.value.fetchSourceManga?.mangas;
      if (Array.isArray(list)) nodes.push(...list);
    }
  }
  return normalizeSuwayomiSearchNodes(nodes, config.baseUrl);
}

export const suwayomiExtractor: SourceExtractor = {
  id: 'suwayomi',
  name: 'Suwayomi (Extensions FR)',

  async search(query: string, page = 1): Promise<SearchResult[]> {
    const clean = query.trim();
    if (!clean) return [];
    const config = resolveSuwayomiConfig();
    if (!config) return [];
    const cacheKey = `suwayomi|search|${clean.toLowerCase()}|${page}`;
    const cached = extractorCache.get<SearchResult[]>(cacheKey);
    if (cached) return cached;

    const results = await queryMultipleSources('SEARCH', page, clean);
    extractorCache.set(cacheKey, results);
    return results;
  },

  async getPopular(page = 1): Promise<SearchResult[]> {
    const config = resolveSuwayomiConfig();
    if (!config) return [];
    const cacheKey = `suwayomi|popular|${page}`;
    const cached = extractorCache.get<SearchResult[]>(cacheKey);
    if (cached) return cached;

    const results = await queryMultipleSources('POPULAR', page);
    extractorCache.set(cacheKey, results);
    return results;
  },

  async getDetail(mangaId: string): Promise<MangaDetail> {
    const config = resolveSuwayomiConfig();
    if (!config) throw new Error('SUWAYOMI_API_URL non configuré sur le serveur.');
    const safeId = assertSafeSuwayomiId(mangaId);
    const cacheKey = `suwayomi|detail|${safeId}`;
    const cached = extractorCache.get<MangaDetail>(cacheKey);
    if (cached) return cached;

    const numericId = Number(safeId);
    const [detailData, chaptersData] = await Promise.all([
      suwayomiGraphql<{ manga?: SuwayomiMangaNode }>(FETCH_MANGA_DETAIL_QUERY, { id: numericId }),
      suwayomiGraphql<{ fetchChapters?: { chapters?: SuwayomiChapterNode[] } }>(
        FETCH_CHAPTERS_MUTATION,
        { input: { mangaId: numericId } },
      ),
    ]);
    if (!detailData.manga) {
      throw new Error(`Manga Suwayomi ${safeId} introuvable.`);
    }
    const detail = normalizeSuwayomiDetail(
      detailData.manga,
      chaptersData.fetchChapters?.chapters || [],
      config.baseUrl,
    );
    extractorCache.set(cacheKey, detail);
    return detail;
  },

  async getPages(chapterId: string): Promise<string[]> {
    const safeChapterId = assertSafeSuwayomiId(chapterId);
    const paths = await resolveSuwayomiChapterAssetPaths(safeChapterId);
    return paths.map((_, idx) => buildSuwayomiPageProxyUrl(safeChapterId, idx));
  },
};
