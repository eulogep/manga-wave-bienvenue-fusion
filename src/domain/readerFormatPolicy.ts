import type { ReaderMode, ReadingDirection } from '@/hooks/useReaderPreferences';

export type SeriesReaderOverride = {
  seriesKey: string;
  mode: ReaderMode;
  readingDirection: ReadingDirection;
  updatedAt: string;
};

export type EffectiveReaderResolution = {
  mode: ReaderMode;
  readingDirection: ReadingDirection;
  origin: 'series_override' | 'auto_format' | 'global';
};

export function inferFormatReaderDefaults(
  mangaType: string | null | undefined,
): { mode: ReaderMode; readingDirection: ReadingDirection } | null {
  const normalized = (mangaType || '').trim().toLowerCase();
  if (!normalized) return null;
  if (normalized.includes('manhwa') || normalized.includes('manhua') || normalized.includes('webtoon')) {
    return { mode: 'webtoon', readingDirection: 'ltr' };
  }
  if (normalized.includes('comic') || normalized.includes('bd')) {
    return { mode: 'comic_ltr', readingDirection: 'ltr' };
  }
  if (normalized.includes('manga')) {
    return { mode: 'manga_rtl', readingDirection: 'rtl' };
  }
  return null;
}

export function resolveEffectiveReaderMode(input: {
  globalMode: ReaderMode;
  globalDirection: ReadingDirection;
  autoFormatEnabled: boolean;
  mangaType?: string | null;
  seriesOverride?: Pick<SeriesReaderOverride, 'mode' | 'readingDirection'> | null;
}): EffectiveReaderResolution {
  if (input.seriesOverride) {
    return {
      mode: input.seriesOverride.mode,
      readingDirection: input.seriesOverride.readingDirection,
      origin: 'series_override',
    };
  }
  if (input.autoFormatEnabled) {
    const inferred = inferFormatReaderDefaults(input.mangaType);
    if (inferred) {
      return {
        mode: inferred.mode,
        readingDirection: inferred.readingDirection,
        origin: 'auto_format',
      };
    }
  }
  return {
    mode: input.globalMode,
    readingDirection: input.globalDirection,
    origin: 'global',
  };
}

export function buildSeriesReaderKey(
  source: string | null | undefined,
  mangaId: string | null | undefined,
  mangaTitle?: string | null,
): string {
  const cleanTitle = (mangaTitle || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (cleanTitle) return `title:${cleanTitle}`;
  return `${(source || 'unknown').trim().toLowerCase()}:${(mangaId || '').trim()}`;
}
