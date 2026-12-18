-- Manga Wave V4.5 — Semantic search readiness & anonymous Jev telemetry (V4-501, V4-503)

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS public.manga_embeddings (
  manga_id INTEGER PRIMARY KEY,
  model TEXT NOT NULL DEFAULT 'text-embedding-004',
  embedding vector(768),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.source_resolution_telemetry (
  id BIGSERIAL PRIMARY KEY,
  source_id TEXT NOT NULL,
  operation TEXT NOT NULL CHECK (operation IN ('search', 'detail', 'chapters', 'pages', 'fallback')),
  language TEXT NOT NULL DEFAULT 'fr',
  succeeded BOOLEAN NOT NULL,
  fallback_from TEXT,
  latency_ms INTEGER CHECK (latency_ms IS NULL OR latency_ms >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_source_telemetry_source_created
  ON public.source_resolution_telemetry (source_id, created_at DESC);

ALTER TABLE public.manga_embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.source_resolution_telemetry ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read manga embeddings" ON public.manga_embeddings;
CREATE POLICY "Public read manga embeddings"
  ON public.manga_embeddings FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Authenticated users record anonymous source telemetry" ON public.source_resolution_telemetry;
CREATE POLICY "Authenticated users record anonymous source telemetry"
  ON public.source_resolution_telemetry FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Authenticated users read aggregate source telemetry" ON public.source_resolution_telemetry;
CREATE POLICY "Authenticated users read aggregate source telemetry"
  ON public.source_resolution_telemetry FOR SELECT
  USING (auth.uid() IS NOT NULL);
