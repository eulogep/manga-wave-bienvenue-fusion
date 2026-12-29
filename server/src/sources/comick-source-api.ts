/**
 * GooglyBlox/comick-source-api Adapter
 * Connects Manga Wave to https://github.com/GooglyBlox/comick-source-api
 * (default live endpoint: https://comick-source-api.notaspider.dev, or self-hosted via COMICK_SOURCE_API_URL).
 */
import { createBrowserContext } from '../lib/browser-pool.js';
import { extractorCache } from '../lib/extractor-cache.js';
import type { Chapter, MangaDetail, SearchResult, SourceExtractor } from '../lib/extractor-types.js';

const DEFAULT_API_BASE = 'https://comick-source-api.notaspider.dev';

export function resolveComickSourceApiBase(env: Record<string, string | undefined> = process.env): string {
  const raw = env.COMICK_SOURCE_API_URL?.trim();
  if (!raw) return DEFAULT_API_BASE;
  const parsed = new URL(raw);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('COMICK_SOURCE_API_URL doit utiliser http ou https.');
  }
  return parsed.origin + parsed.pathname.replace(/\/+$/, '');
}

/**
 * Sites the API knows whose chapters open in full in our reader, checked on 29 December 2026.
 * Asking for "all" is not an option: the API then waits for its 90 or so sites, 21 s before the
 * first line, and most of them give our reader a few icons or nothing.
 */
export const READABLE_SITES = ['vortex-scans', 'qi-scans', 'flamecomics', 'lua-comic', 'athrea-scans', 'tcb-scans'] as const;
const SITE_TIME_LIMIT_MS = 9_000;

type EncodedItemPayload = {
  url: string;
  source?: string;
  title?: string;
  coverUrl?: string | null;
};

export function encodeComickApiId(payload: EncodedItemPayload): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeComickApiId(id: string): EncodedItemPayload {
  const trimmed = decodeURIComponent(id).trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return { url: trimmed };
  }
  try {
    const parsed = JSON.parse(Buffer.from(trimmed, 'base64url').toString('utf8')) as Partial<EncodedItemPayload>;
    if (parsed && typeof parsed.url === 'string' && /^https?:\/\//i.test(parsed.url)) {
      return {
        url: parsed.url,
        source: typeof parsed.source === 'string' ? parsed.source : undefined,
        title: typeof parsed.title === 'string' ? parsed.title : undefined,
        coverUrl: typeof parsed.coverUrl === 'string' ? parsed.coverUrl : null,
      };
    }
  } catch {
    // Fall through to validation error.
  }
  throw new Error('Identifiant Comick Source API invalide.');
}

type RawSearchItem = {
  title?: string;
  name?: string;
  url?: string;
  link?: string;
  href?: string;
  cover?: string;
  coverUrl?: string;
  coverImage?: string;
  image?: string;
  thumbnail?: string;
  poster?: string;
  source?: string;
  sourceId?: string;
  status?: string;
  rating?: number | string | null;
  genres?: string[];
  author?: string | null;
};

export function normalizeComickApiSearchPayload(payload: unknown): SearchResult[] {
  const bucket: Array<{ item: RawSearchItem; fallbackSource?: string }> = [];

  const pushArray = (items: unknown, fallbackSource?: string) => {
    if (!Array.isArray(items)) return;
    for (const entry of items) {
      if (entry && typeof entry === 'object') {
        bucket.push({ item: entry as RawSearchItem, fallbackSource });
      }
    }
  };

  if (Array.isArray(payload)) {
    pushArray(payload);
  } else if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    pushArray(record.results);
    pushArray(record.items);
    pushArray(record.data);
    pushArray(record.manga);
    pushArray(record.comics);
    if (record.results && typeof record.results === 'object' && !Array.isArray(record.results)) {
      for (const [sourceKey, sourceEntries] of Object.entries(record.results as Record<string, unknown>)) {
        if (Array.isArray(sourceEntries)) {
          pushArray(sourceEntries, sourceKey);
        } else if (sourceEntries && typeof sourceEntries === 'object') {
          const nested = sourceEntries as Record<string, unknown>;
          pushArray(nested.results || nested.items || nested.data, sourceKey);
        }
      }
    }
  }

  const seen = new Set<string>();
  const results: SearchResult[] = [];
  for (const { item, fallbackSource } of bucket) {
    const url = (item.url || item.link || item.href || '').trim();
    const title = (item.title || item.name || '').trim();
    if (!url || !title || !/^https?:\/\//i.test(url)) continue;
    if (seen.has(url)) continue;
    seen.add(url);

    const coverUrl = item.coverUrl || item.coverImage || item.cover || item.image || item.thumbnail || item.poster || null;
    const upstreamSource = item.sourceId || item.source || fallbackSource;
    const numericRating = typeof item.rating === 'number'
      ? item.rating
      : typeof item.rating === 'string' && Number.isFinite(Number.parseFloat(item.rating))
        ? Number.parseFloat(item.rating)
        : null;

    results.push({
      id: encodeComickApiId({ url, source: upstreamSource, title, coverUrl }),
      title,
      coverUrl,
      status: (item.status || 'ongoing').toLowerCase(),
      rating: numericRating,
      genres: Array.isArray(item.genres) ? item.genres.filter((g): g is string => typeof g === 'string') : [],
      author: typeof item.author === 'string' ? item.author : null,
      url,
    });
  }

  return results;
}

type RawChapterItem = {
  id?: string;
  url?: string;
  link?: string;
  chapter?: string | number;
  chapterNumber?: string | number;
  number?: string | number;
  title?: string | null;
  name?: string | null;
  date?: string;
  updatedAt?: string;
  publishedAt?: string;
  language?: string;
  lang?: string;
};

export function normalizeComickApiChaptersPayload(payload: unknown): Chapter[] {
  const rawList: RawChapterItem[] = Array.isArray(payload)
    ? (payload as RawChapterItem[])
    : payload && typeof payload === 'object'
      ? (
        (payload as { chapters?: RawChapterItem[]; data?: RawChapterItem[]; results?: RawChapterItem[] }).chapters
        || (payload as { data?: RawChapterItem[] }).data
        || (payload as { results?: RawChapterItem[] }).results
        || []
      )
      : [];

  const seen = new Set<string>();
  const chapters: Chapter[] = [];

  for (const entry of rawList) {
    const url = (entry.url || entry.link || '').trim();
    if (!url || !/^https?:\/\//i.test(url) || seen.has(url)) continue;
    seen.add(url);

    const rawTitle = (entry.title || entry.name || '').trim();
    const rawNum = entry.chapterNumber ?? entry.chapter ?? entry.number;
    const chapterNumber = rawNum !== undefined && rawNum !== null && String(rawNum).trim() !== ''
      ? String(rawNum).trim()
      : rawTitle.match(/(?:ch(?:apter|apitre)?\.?\s*)([\d.]+)/i)?.[1] || '0';

    chapters.push({
      id: url,
      chapterNumber,
      title: rawTitle || null,
      date: entry.date || entry.publishedAt || entry.updatedAt || '',
      language: (entry.language || entry.lang || 'en').toLowerCase(),
      url,
    });
  }

  return chapters;
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const base = resolveComickSourceApiBase();
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'User-Agent': 'MangaWave/4.3 (+https://github.com/eulogep/manga-wave-bienvenue-fusion)',
      ...(init?.headers || {}),
    },
    signal: init?.signal ?? AbortSignal.timeout(25_000),
  });
  if (!response.ok) {
    throw new Error(`Comick Source API HTTP ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export async function listComickApiSources(): Promise<unknown> {
  const cacheKey = 'comicksource|sources';
  const cached = extractorCache.get<unknown>(cacheKey);
  if (cached) return cached;
  const data = await fetchJson<unknown>('/api/sources', { method: 'GET' });
  extractorCache.set(cacheKey, data);
  return data;
}

export async function getComickApiHealth(): Promise<unknown> {
  return fetchJson<unknown>('/api/health', { method: 'GET' });
}

export const comickSourceApiExtractor: SourceExtractor = {
  id: 'comicksource',
  name: 'Comick Source API',

  async search(query: string, page = 1): Promise<SearchResult[]> {
    const clean = query.trim();
    if (!clean) return [];
    const wanted = process.env.COMICK_SOURCE_API_DEFAULT_SOURCE?.trim();
    // "all" was the worker's default and always outlasts our time limit: see READABLE_SITES.
    const configured = wanted === 'all' ? undefined : wanted;
    const sites: readonly string[] = configured ? [configured] : READABLE_SITES;
    const cacheKey = `comicksource|search|${sites.join(',')}|${clean.toLowerCase()}|${page}`;
    const cached = extractorCache.get<SearchResult[]>(cacheKey);
    if (cached) return cached;

    const answers = await Promise.allSettled(sites.map(async (site) => {
      const payload = await fetchJson<{ results?: unknown }>('/api/search', {
        method: 'POST',
        body: JSON.stringify({ query: clean, source: site }),
        signal: AbortSignal.timeout(configured ? 25_000 : SITE_TIME_LIMIT_MS),
      });
      // Keyed by the id the API expects back, not by the display name it answers with.
      return normalizeComickApiSearchPayload({ results: { [site]: payload.results } });
    }));
    // One slow site must not hide the others, but a full outage has to be reported as one.
    const failure = answers.find((answer) => answer.status === 'rejected');
    if (failure && answers.every((answer) => answer.status === 'rejected')) throw failure.reason;
    const all = answers.flatMap((answer) => (answer.status === 'fulfilled' ? answer.value : []));
    const offset = Math.max(0, page - 1) * 24;
    const sliced = all.slice(offset, offset + 24);
    extractorCache.set(cacheKey, sliced);
    return sliced;
  },

  async getPopular(page = 1): Promise<SearchResult[]> {
    const cacheKey = `comicksource|popular|${page}`;
    const cached = extractorCache.get<SearchResult[]>(cacheKey);
    if (cached) return cached;

    try {
      const payload = await fetchJson<unknown>('/api/frontpage', {
        method: 'POST',
        body: JSON.stringify({
          source: 'comix',
          section: 'trending',
          page,
          limit: 24,
          days: 7,
        }),
      });
      const results = normalizeComickApiSearchPayload(payload);
      if (results.length > 0) {
        extractorCache.set(cacheKey, results);
        return results;
      }
    } catch {
      // Comix frontpage is periodically unstable upstream; fall back to active search queries.
    }

    const seedQueries = ['solo leveling', 'one piece', 'berserk', 'jujutsu kaisen'];
    const query = seedQueries[(Math.max(1, page) - 1) % seedQueries.length];
    const fallbackPayload = await fetchJson<unknown>('/api/search', {
      method: 'POST',
      body: JSON.stringify({ query, source: 'mangadex' }),
    });
    const fallbackResults = normalizeComickApiSearchPayload(fallbackPayload).slice(0, 24);
    extractorCache.set(cacheKey, fallbackResults);
    return fallbackResults;
  },

  async getDetail(id: string): Promise<MangaDetail> {
    const decoded = decodeComickApiId(id);
    const cacheKey = `comicksource|detail|${decoded.url}`;
    const cached = extractorCache.get<MangaDetail>(cacheKey);
    if (cached) return cached;

    const payload = await fetchJson<Record<string, unknown>>('/api/chapters', {
      method: 'POST',
      body: JSON.stringify({
        url: decoded.url,
        ...(decoded.source ? { source: decoded.source } : {}),
      }),
    });

    // The API lists chapters from the first one; the site expects the latest first, as elsewhere.
    const chapters = normalizeComickApiChaptersPayload(payload)
      .sort((left, right) => Number(right.chapterNumber) - Number(left.chapterNumber));
    const meta = (payload.manga || payload.metadata || payload) as Record<string, unknown>;
    const detail: MangaDetail = {
      id,
      title: String(meta.title || decoded.title || 'Sans titre'),
      coverUrl: (typeof meta.cover === 'string' ? meta.cover : typeof meta.coverUrl === 'string' ? meta.coverUrl : decoded.coverUrl) || null,
      author: typeof meta.author === 'string' ? meta.author : null,
      status: typeof meta.status === 'string' ? meta.status.toLowerCase() : 'ongoing',
      genres: Array.isArray(meta.genres) ? meta.genres.filter((g): g is string => typeof g === 'string') : [],
      synopsis: typeof meta.description === 'string'
        ? meta.description
        : typeof meta.synopsis === 'string'
          ? meta.synopsis
          : null,
      chapters,
    };

    extractorCache.set(cacheKey, detail);
    return detail;
  },

  async getPages(chapterId: string): Promise<string[]> {
    const url = decodeURIComponent(chapterId).trim();
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('URL de chapitre Comick Source API invalide.');
    }
    const cacheKey = `comicksource|pages|${url}`;
    const cached = extractorCache.get<string[]>(cacheKey);
    if (cached) return cached;

    const context = await createBrowserContext();
    const page = await context.newPage();
    try {
      await page.route('**/{ads,analytics,tracking,doubleclick,googletag}**', (route) => route.abort());
      await page.route('**/*.{woff,woff2,ttf,otf}', (route) => route.abort());
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
      for (let step = 0; step < 4; step += 1) {
        await page.evaluate(() => window.scrollBy(0, Math.max(window.innerHeight * 2, 1400)));
        await page.waitForTimeout(200);
      }
      const images = await page.evaluate(() => {
        const selectors = [
          '.reading-content img',
          '[data-reader-page] img',
          '#readerarea img',
          '.chapter-reader img',
          'main img',
          'img',
        ];
        for (const selector of selectors) {
          const seen = new Set<string>();
          const found = Array.from(document.querySelectorAll<HTMLImageElement>(selector))
            .filter((img) => {
              // Not loaded yet: only the space kept for it is known, narrower than the page itself.
              if (!img.naturalWidth) return img.width === 0 || img.width >= 200;
              return img.naturalWidth >= 300;
            })
            .map((img) => img.dataset.src || img.dataset.lazySrc || img.getAttribute('data-original') || img.currentSrc || img.src)
            .filter((src): src is string => Boolean(src) && /^https?:\/\//i.test(src))
            .filter((src) => !/(logo|avatar|banner|advert|favicon|icon|emoji|discord|patreon)/i.test(src))
            .filter((src) => !seen.has(src) && Boolean(seen.add(src)));
          if (found.length >= 2) return found;
        }
        return [];
      });
      if (images.length === 0) {
        throw new Error('Aucune planche détectée sur la page cible de Comick Source API.');
      }
      extractorCache.set(cacheKey, images);
      return images;
    } finally {
      await page.close().catch(() => undefined);
      await context.close().catch(() => undefined);
    }
  },
};
