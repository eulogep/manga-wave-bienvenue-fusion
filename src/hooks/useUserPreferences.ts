import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import {
  DEFAULT_USER_PREFERENCES,
  normalizeUserPreferences,
  type UserPreferences,
} from '@/domain/userPreferences';

const STORAGE_KEY = 'manga_wave_user_preferences_v4';

function readLocal(): UserPreferences {
  try {
    return normalizeUserPreferences(JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'));
  } catch {
    return DEFAULT_USER_PREFERENCES;
  }
}

function writeLocal(prefs: UserPreferences) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore private browsing errors.
  }
}

const prefsTable = () => (supabase as unknown as {
  from: (table: string) => {
    select: (cols: string) => {
      eq: (col: string, val: string) => {
        maybeSingle: () => Promise<{
          data: {
            preferred_languages?: string[];
            hidden_genres?: string[];
            adult_content_enabled?: boolean;
            discord_webhook_url?: string | null;
          } | null;
          error: unknown;
        }>;
      };
    };
    upsert: (row: Record<string, unknown>) => Promise<{ error: unknown }>;
  };
}).from('user_preferences');

export function useUserPreferences() {
  const { user } = useAuth();
  const [preferences, setPreferences] = useState<UserPreferences>(readLocal);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    prefsTable()
      .select('preferred_languages, hidden_genres, adult_content_enabled, discord_webhook_url')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled || error || !data) return;
        const remote = normalizeUserPreferences({
          preferredLanguages: data.preferred_languages,
          hiddenGenres: data.hidden_genres,
          adultContentEnabled: data.adult_content_enabled,
          discordWebhookUrl: data.discord_webhook_url,
        });
        writeLocal(remote);
        setPreferences(remote);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [user]);

  const updatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setPreferences((current) => {
      const next = normalizeUserPreferences({ ...current, ...patch });
      writeLocal(next);
      if (user) {
        void prefsTable()
          .upsert({
            user_id: user.id,
            preferred_languages: next.preferredLanguages,
            hidden_genres: next.hiddenGenres,
            adult_content_enabled: next.adultContentEnabled,
            discord_webhook_url: next.discordWebhookUrl,
            updated_at: new Date().toISOString(),
          })
          .then(undefined, () => undefined);
      }
      return next;
    });
  }, [user]);

  return { preferences, updatePreferences };
}
