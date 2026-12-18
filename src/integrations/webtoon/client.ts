import type { WebtoonEpisode, WebtoonSearchHit } from '@/domain/officialWebtoon';

/**
 * Client de comick-source-api limité à WEBTOON, via la fonction Supabase
 * comick-source-proxy (l'API n'envoie pas d'en-têtes CORS).
 */
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
const PROXY_URL =
  import.meta.env.VITE_COMICK_SOURCE_PROXY_URL ||
  (SUPABASE_URL ? `${SUPABASE_URL}/functions/v1/comick-source-proxy` : '');
const PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';
const REQUEST_TIMEOUT_MS = 25_000;

/**
 * Actif par défaut en local (vite dev), éteint en production tant que
 * VITE_COMICK_SOURCE_ENABLED n'est pas mis à « true » sur Vercel.
 */
const FLAG = import.meta.env.VITE_COMICK_SOURCE_ENABLED;
export const isComickSourceEnabled = FLAG ? FLAG === 'true' : Boolean(import.meta.env.DEV);

export const isOfficialWebtoonLookupEnabled = isComickSourceEnabled && Boolean(PROXY_URL);

async function callProxy<T>(body: Record<string, unknown>): Promise<T> {
  if (!PROXY_URL) throw new Error('Proxy comick-source-api non configuré.');
  const response = await fetch(PROXY_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(PUBLISHABLE_KEY ? { apikey: PUBLISHABLE_KEY } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`comick-source-api : HTTP ${response.status}`);
  return response.json() as Promise<T>;
}

export async function searchOfficialWebtoon(query: string): Promise<WebtoonSearchHit[]> {
  const data = await callProxy<{ results?: WebtoonSearchHit[] }>({ action: 'search', query });
  return Array.isArray(data.results) ? data.results : [];
}

export async function getOfficialWebtoonEpisodes(url: string): Promise<WebtoonEpisode[]> {
  const data = await callProxy<{ chapters?: WebtoonEpisode[] }>({ action: 'chapters', url });
  return Array.isArray(data.chapters) ? data.chapters : [];
}
