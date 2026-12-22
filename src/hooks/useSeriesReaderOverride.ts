import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import type { ReaderMode, ReadingDirection } from '@/hooks/useReaderPreferences';
import type { SeriesReaderOverride } from '@/domain/readerFormatPolicy';

const STORAGE_KEY = 'manga_wave_series_reader_overrides_v4';

type OverrideMap = Record<string, SeriesReaderOverride>;

function readLocalOverrides(): OverrideMap {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as OverrideMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalOverrides(map: OverrideMap) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore private-mode storage errors.
  }
}

const overridesTable = () => (supabase as unknown as {
  from: (table: string) => {
    select: (cols: string) => {
      eq: (col: string, val: string) => {
        eq: (col2: string, val2: string) => {
          maybeSingle: () => Promise<{
            data: { reading_mode: ReaderMode; reading_direction: ReadingDirection; updated_at: string } | null;
            error: unknown;
          }>;
        };
      };
    };
    upsert: (row: Record<string, unknown>) => Promise<{ error: unknown }>;
    delete: () => {
      eq: (col: string, val: string) => {
        eq: (col2: string, val2: string) => Promise<{ error: unknown }>;
      };
    };
  };
}).from('series_reader_overrides');

export function useSeriesReaderOverride(seriesKey: string | undefined) {
  const { user } = useAuth();
  const [override, setOverride] = useState<SeriesReaderOverride | null>(() => {
    if (!seriesKey) return null;
    return readLocalOverrides()[seriesKey] || null;
  });

  useEffect(() => {
    if (!seriesKey) {
      setOverride(null);
      return;
    }
    const local = readLocalOverrides()[seriesKey] || null;
    setOverride(local);

    if (!user) return;
    let cancelled = false;
    overridesTable()
      .select('reading_mode, reading_direction, updated_at')
      .eq('user_id', user.id)
      .eq('series_key', seriesKey)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled || error || !data) return;
        const remote: SeriesReaderOverride = {
          seriesKey,
          mode: data.reading_mode,
          readingDirection: data.reading_direction,
          updatedAt: data.updated_at,
        };
        const current = readLocalOverrides();
        current[seriesKey] = remote;
        writeLocalOverrides(current);
        setOverride(remote);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [seriesKey, user]);

  const saveSeriesOverride = useCallback((mode: ReaderMode, readingDirection: ReadingDirection) => {
    if (!seriesKey) return;
    const next: SeriesReaderOverride = {
      seriesKey,
      mode,
      readingDirection,
      updatedAt: new Date().toISOString(),
    };
    const current = readLocalOverrides();
    current[seriesKey] = next;
    writeLocalOverrides(current);
    setOverride(next);

    if (user) {
      void overridesTable()
        .upsert({
          user_id: user.id,
          series_key: seriesKey,
          reading_mode: mode,
          reading_direction: readingDirection,
          updated_at: next.updatedAt,
        })
        .then(undefined, () => undefined);
    }
  }, [seriesKey, user]);

  const clearSeriesOverride = useCallback(() => {
    if (!seriesKey) return;
    const current = readLocalOverrides();
    delete current[seriesKey];
    writeLocalOverrides(current);
    setOverride(null);

    if (user) {
      void overridesTable()
        .delete()
        .eq('user_id', user.id)
        .eq('series_key', seriesKey)
        .then(undefined, () => undefined);
    }
  }, [seriesKey, user]);

  return {
    override,
    saveSeriesOverride,
    clearSeriesOverride,
  };
}
