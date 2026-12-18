import {
  JIKAN_API_BASE,
  jikanRequestDelay,
  normalizeJikanManga,
  normalizeJikanRecommendations,
  type JikanManga,
  type JikanMangaRaw,
  type JikanRecommendation,
  type JikanRecommendationRaw,
  type JikanTopFilter,
} from '@/domain/jikan';

/**
 * Client for the Jikan v4 REST API (MyAnimeList metadata, no key needed).
 * Every call goes through one queue that keeps the browser under Jikan's
 * 3 requests/second and 60/minute limits, retries a 429 once after the
 * delay Jikan asks for, and caches answers in memory (Jikan itself caches
 * for 24 h, so a short local cache loses nothing).
 */

const REQUEST_TIMEOUT_MS = 12_000;
const CACHE_TTL_MS = 30 * 60_000;
const MAX_CACHE_ENTRIES = 200;

const history: number[] = [];
let queue: Promise<unknown> = Promise.resolve();
const cache = new Map<string, { expires: number; value: Promise<unknown> }>();

const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  if (ms <= 0) return resolve();
  const timer = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => {
    clearTimeout(timer);
    reject(new DOMException('Aborted', 'AbortError'));
  }, { once: true });
});

export class JikanError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'JikanError';
  }
}

/** Waits for a free slot in the shared queue, then records the request. */
function takeSlot(signal?: AbortSignal): Promise<void> {
  const slot = queue.then(async () => {
    await sleep(jikanRequestDelay(history, Date.now()), signal);
    history.push(Date.now());
    while (history.length > 60) history.shift();
  });
  // A cancelled caller must not block the ones behind it.
  queue = slot.catch(() => undefined);
  return slot;
}

async function request<T>(path: string, signal?: AbortSignal, attempt = 0): Promise<T> {
  await takeSlot(signal);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  try {
    const response = await fetch(`${JIKAN_API_BASE}${path}`, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (response.status === 429 && attempt === 0) {
      const retryAfter = Number(response.headers.get('Retry-After'));
      await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 2_000, signal);
      return request<T>(path, signal, attempt + 1);
    }
    if (response.status === 404) throw new JikanError('Œuvre introuvable sur MyAnimeList', 404);
    if (!response.ok) throw new JikanError(`MyAnimeList (Jikan) indisponible (${response.status})`, response.status);
    return await response.json() as T;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}

/** Cached GET. Failed requests are not cached. */
function cachedRequest<T>(path: string): Promise<T> {
  const now = Date.now();
  const hit = cache.get(path);
  if (hit && hit.expires > now) return hit.value as Promise<T>;
  const value = request<T>(path).catch((error) => {
    cache.delete(path);
    throw error;
  });
  cache.set(path, { expires: now + CACHE_TTL_MS, value });
  if (cache.size > MAX_CACHE_ENTRIES) cache.delete(cache.keys().next().value as string);
  return value;
}

type JikanList<T> = { data?: T[]; pagination?: { has_next_page?: boolean; last_visible_page?: number } };
type JikanOne<T> = { data?: T };

export type JikanPage<T> = { items: T[]; hasNextPage: boolean };

export async function searchJikanManga(query: string, options: { limit?: number; page?: number } = {}): Promise<JikanPage<JikanManga>> {
  const params = new URLSearchParams({
    q: query.trim(),
    limit: String(Math.min(Math.max(options.limit ?? 10, 1), 25)),
    page: String(options.page ?? 1),
    sfw: 'true',
  });
  const payload = await cachedRequest<JikanList<JikanMangaRaw>>(`/manga?${params}`);
  return { items: (payload.data || []).map(normalizeJikanManga), hasNextPage: Boolean(payload.pagination?.has_next_page) };
}

export async function getJikanManga(malId: number): Promise<JikanManga> {
  const payload = await cachedRequest<JikanOne<JikanMangaRaw>>(`/manga/${malId}/full`);
  if (!payload.data) throw new JikanError('Œuvre introuvable sur MyAnimeList', 404);
  return normalizeJikanManga(payload.data);
}

export async function getJikanTopManga(filter: JikanTopFilter, options: { limit?: number; page?: number } = {}): Promise<JikanPage<JikanManga>> {
  const params = new URLSearchParams({
    filter,
    limit: String(Math.min(Math.max(options.limit ?? 24, 1), 25)),
    page: String(options.page ?? 1),
    sfw: 'true',
  });
  const payload = await cachedRequest<JikanList<JikanMangaRaw>>(`/top/manga?${params}`);
  return { items: (payload.data || []).map(normalizeJikanManga), hasNextPage: Boolean(payload.pagination?.has_next_page) };
}

export async function getJikanMangaRecommendations(malId: number, limit = 12): Promise<JikanRecommendation[]> {
  const payload = await cachedRequest<JikanList<JikanRecommendationRaw>>(`/manga/${malId}/recommendations`);
  return normalizeJikanRecommendations(payload.data || [], limit);
}

