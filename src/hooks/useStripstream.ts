import { useEffect, useState, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { StripstreamConfig } from '@/domain/stripstream';
import {
  fetchStripstreamImage,
  getStripstreamBook,
  getStripstreamSeries,
  listStripstreamBooks,
  listStripstreamSeries,
  readStripstreamConfig,
  subscribeStripstreamConfig,
} from '@/integrations/stripstream/client';

let cachedRaw: string | null | undefined;
let cachedConfig: StripstreamConfig | null = null;

function snapshot(): StripstreamConfig | null {
  // useSyncExternalStore needs a stable value between calls.
  const config = readStripstreamConfig();
  const raw = config ? `${config.baseUrl}\n${config.token}` : null;
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedConfig = config;
  }
  return cachedConfig;
}

export function useStripstreamConfig(): StripstreamConfig | null {
  return useSyncExternalStore(subscribeStripstreamConfig, snapshot, () => null);
}

const key = (config: StripstreamConfig | null) => config?.baseUrl ?? 'none';

export function useStripstreamSeriesList(config: StripstreamConfig | null, q: string, page: number) {
  return useQuery({
    queryKey: ['stripstream', key(config), 'series', q, page],
    queryFn: ({ signal }) => listStripstreamSeries(config!, { q: q || undefined, page }, signal),
    enabled: Boolean(config),
    placeholderData: (previous) => previous,
    retry: false,
  });
}

export function useStripstreamSeries(config: StripstreamConfig | null, seriesId: string | undefined) {
  return useQuery({
    queryKey: ['stripstream', key(config), 'series-details', seriesId],
    queryFn: ({ signal }) => getStripstreamSeries(config!, seriesId!, signal),
    enabled: Boolean(config && seriesId),
    retry: false,
  });
}

export function useStripstreamBooks(config: StripstreamConfig | null, seriesId: string | undefined) {
  return useQuery({
    queryKey: ['stripstream', key(config), 'books', seriesId],
    queryFn: ({ signal }) => listStripstreamBooks(config!, seriesId!, signal),
    enabled: Boolean(config && seriesId),
    retry: false,
  });
}

export function useStripstreamBook(config: StripstreamConfig | null, bookId: string | undefined) {
  return useQuery({
    queryKey: ['stripstream', key(config), 'book', bookId],
    queryFn: ({ signal }) => getStripstreamBook(config!, bookId!, signal),
    enabled: Boolean(config && bookId),
    retry: false,
  });
}

/**
 * Loads an image that needs the token, and frees it when the component goes
 * away. `path` null means there is nothing to show.
 */
export function useStripstreamImage(
  config: StripstreamConfig | null,
  path: string | null,
  query?: Record<string, string | number | undefined>,
) {
  const [state, setState] = useState<{ src: string | null; failed: boolean }>({ src: null, failed: false });
  const queryKey = JSON.stringify(query ?? {});
  useEffect(() => {
    if (!config || !path) {
      setState({ src: null, failed: false });
      return;
    }
    const controller = new AbortController();
    let objectUrl: string | null = null;
    setState({ src: null, failed: false });
    fetchStripstreamImage(config, path, JSON.parse(queryKey), controller.signal)
      .then((url) => {
        objectUrl = url;
        if (controller.signal.aborted) URL.revokeObjectURL(url);
        else setState({ src: url, failed: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ src: null, failed: true });
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [config, path, queryKey]);
  return state;
}
