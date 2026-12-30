import { supabase } from '@/integrations/supabase/client';

export type ExtractedSearchResult = {
  id: string;
  title: string;
  coverUrl: string | null;
  status: string;
  rating: number | null;
  genres: string[];
  author: string | null;
  url: string;
  /** Set when the result opens on another source than the one asked. */
  sourceId?: string;
};

export type ExtractedChapter = {
  id: string;
  chapterNumber: string;
  title: string | null;
  date: string;
  language: string;
  url: string;
};

export type ExtractedManga = {
  id: string;
  title: string;
  coverUrl: string | null;
  author: string | null;
  status: string;
  genres: string[];
  synopsis: string | null;
  chapters: ExtractedChapter[];
};

export type ExtractorSourceHealth = {
  sourceId: string;
  circuit: 'closed' | 'open' | 'half-open';
  score: number;
  requestCount: number;
  successCount: number;
  failureCount: number;
  consecutiveFailures: number;
  averageLatencyMs: number;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastError: string | null;
  retryAt: string | null;
};

export class ExtractorError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'ExtractorError';
  }
}

export async function resolveAuthHeader(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    return token ? `Bearer ${token}` : null;
  } catch {
    return null;
  }
}

export async function extractorFetch<T>(path: string): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const authorization = await resolveAuthHeader();
  if (authorization) {
    headers.Authorization = authorization;
  }
  const response = await fetch(`/api/extract${path}`, {
    headers,
    signal: AbortSignal.timeout(65_000),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: string } | null;
    throw new ExtractorError(body?.error || `Extracteur indisponible (${response.status}).`, response.status);
  }
  return response.json() as Promise<T>;
}

export async function getExtractorHealth(): Promise<ExtractorSourceHealth[]> {
  const data = await extractorFetch<{ status: string; sources: ExtractorSourceHealth[] }>('/health');
  return data.sources;
}
