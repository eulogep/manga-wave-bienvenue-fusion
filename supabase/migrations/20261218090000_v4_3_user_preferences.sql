-- Manga Wave V4.3 — Synced user preferences (V4-304)

CREATE TABLE IF NOT EXISTS public.user_preferences (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  preferred_languages TEXT[] NOT NULL DEFAULT ARRAY['fr', 'en'],
  hidden_genres TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  adult_content_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  discord_webhook_url TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own preferences" ON public.user_preferences;
CREATE POLICY "Users manage own preferences"
  ON public.user_preferences
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
