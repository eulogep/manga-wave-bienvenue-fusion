import {
  STRIPSTREAM_STORAGE_KEY,
  describeStripstreamError,
  parseStripstreamConfig,
  stripstreamUrl,
  type StripstreamBook,
  type StripstreamConfig,
  type StripstreamPage,
  type StripstreamSeries,
} from '@/domain/stripstream';

export class StripstreamError extends Error {
  constructor(public readonly status: number | null) {
    super(describeStripstreamError(status));
    this.name = 'StripstreamError';
  }
}

const listeners = new Set<() => void>();

export function readStripstreamConfig(): StripstreamConfig | null {
  try {
    return parseStripstreamConfig(window.localStorage.getItem(STRIPSTREAM_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function saveStripstreamConfig(config: StripstreamConfig | null): void {
  if (config) window.localStorage.setItem(STRIPSTREAM_STORAGE_KEY, JSON.stringify(config));
  else window.localStorage.removeItem(STRIPSTREAM_STORAGE_KEY);
  listeners.forEach((listener) => listener());
}

export function subscribeStripstreamConfig(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STRIPSTREAM_STORAGE_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

async function request(config: StripstreamConfig, path: string, init: RequestInit & { query?: Record<string, string | number | undefined> } = {}): Promise<Response> {
  const { query, headers, ...rest } = init;
  let response: Response;
  try {
    response = await fetch(stripstreamUrl(config.baseUrl, path, query), {
      ...rest,
      // The token never leaves for another host: thumbnails and pages are
      // always built from the instance's own base URL.
      credentials: 'omit',
      headers: { Authorization: `Bearer ${config.token}`, ...headers },
    });
  } catch {
    throw new StripstreamError(null);
  }
  if (!response.ok) throw new StripstreamError(response.status);
  return response;
}

async function getJson<T>(config: StripstreamConfig, path: string, query?: Record<string, string | number | undefined>, signal?: AbortSignal): Promise<T> {
  const response = await request(config, path, { query, signal });
  return (await response.json()) as T;
}

/** Checks the URL and token with one cheap authenticated call. */
export async function testStripstreamConnection(config: StripstreamConfig): Promise<number> {
  const page = await getJson<StripstreamPage<StripstreamSeries>>(config, '/series', { limit: 1, has_books: 'true' });
  return page.total;
}

export function listStripstreamSeries(
  config: StripstreamConfig,
  options: { q?: string; page?: number; sort?: 'title' | 'latest' } = {},
  signal?: AbortSignal,
) {
  return getJson<StripstreamPage<StripstreamSeries>>(config, '/series', {
    q: options.q,
    page: options.page ?? 1,
    limit: 48,
    sort: options.sort ?? 'title',
    has_books: 'true',
  }, signal);
}

export function getStripstreamSeries(config: StripstreamConfig, seriesId: string, signal?: AbortSignal) {
  return getJson<StripstreamSeries>(config, `/series/${encodeURIComponent(seriesId)}/details`, undefined, signal);
}

export async function listStripstreamBooks(config: StripstreamConfig, seriesId: string, signal?: AbortSignal): Promise<StripstreamBook[]> {
  const books: StripstreamBook[] = [];
  for (let page = 1; page <= 20; page += 1) {
    const result = await getJson<StripstreamPage<StripstreamBook>>(config, '/books', { series: seriesId, page, limit: 200 }, signal);
    books.push(...result.items);
    if (books.length >= result.total || result.items.length === 0) break;
  }
  return books;
}

export function getStripstreamBook(config: StripstreamConfig, bookId: string, signal?: AbortSignal) {
  return getJson<StripstreamBook>(config, `/books/${encodeURIComponent(bookId)}`, undefined, signal);
}

export async function updateStripstreamProgress(
  config: StripstreamConfig,
  bookId: string,
  body: { status: 'unread' | 'reading' | 'read'; current_page?: number },
): Promise<void> {
  await request(config, `/books/${encodeURIComponent(bookId)}/progress`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

/** Fetches an image that needs the token (pages, thumbnails) as an object URL. */
export async function fetchStripstreamImage(
  config: StripstreamConfig,
  path: string,
  query?: Record<string, string | number | undefined>,
  signal?: AbortSignal,
): Promise<string> {
  const response = await request(config, path, { query, signal });
  return URL.createObjectURL(await response.blob());
}

export function stripstreamPagePath(bookId: string, page: number): string {
  return `/books/${encodeURIComponent(bookId)}/pages/${page}`;
}
