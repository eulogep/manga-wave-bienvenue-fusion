/**
 * Main Express Server — Manga Wave Scraper Worker
 * Runs locally or inside the persistent Docker worker container.
 * Exposes a REST API proxied by Vite (dev) or Vercel `api/extract.ts` (prod).
 */
import express from 'express';
import cors from 'cors';
import { closeBrowser } from './lib/browser-pool.js';
import { allowedImageUrl, resolveImageReferer } from './lib/image-allowlist.js';
import { sourceManager, SourceCircuitOpenError } from './lib/source-manager.js';
import {
  createMemoryRateLimiter,
  parseAllowedOrigins,
  verifyWorkerSecret,
} from './lib/worker-auth.js';
import { extractors, getExtractor } from './sources/index.js';
import { getComickApiHealth, listComickApiSources } from './sources/comick-source-api.js';
import { fetchStripstreamBinaryAsset } from './sources/stripstream-librarian.js';
import {
  browseSuwayomiSource,
  fetchSuwayomiBinaryAsset,
  fetchSuwayomiIconAsset,
  listSuwayomiSources,
} from './sources/suwayomi.js';

const app = express();
const PORT = process.env.PORT || process.argv[2] || 3001;
const RATE_LIMIT_MAX = Number.parseInt(process.env.WORKER_RATE_LIMIT_PER_MIN || '180', 10);
const rateLimiter = createMemoryRateLimiter({
  windowMs: 60_000,
  maxRequests: Number.isFinite(RATE_LIMIT_MAX) && RATE_LIMIT_MAX > 0 ? RATE_LIMIT_MAX : 180,
});

sourceManager.register(Object.keys(extractors));

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function extractionErrorStatus(error: unknown): number {
  return error instanceof SourceCircuitOpenError ? 503 : 500;
}

function clientKey(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const firstForwarded = Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0];
  return (firstForwarded || req.ip || 'unknown').trim();
}

app.set('trust proxy', 1);
app.use(cors({ origin: parseAllowedOrigins() }));
app.use(express.json());

// ─── Liveness probe (Docker HEALTHCHECK safe) ────────────────────────
app.get('/health', (req, res) => {
  const auth = verifyWorkerSecret(req.headers.authorization);
  if (!auth.authorized) {
    return res.json({ status: 'ok', protected: true });
  }
  return res.json({ status: 'ok', mode: auth.mode, sources: sourceManager.snapshots() });
});

// ─── Auth + rate-limit middleware for /api/extract/* ─────────────────
app.use('/api/extract', (req, res, next) => {
  const auth = verifyWorkerSecret(req.headers.authorization);
  if (!auth.authorized) {
    return res.status(401).json({ error: 'Authentification worker requise.' });
  }
  const limit = rateLimiter.check(clientKey(req));
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    return res.status(429).json({ error: 'Trop de requêtes sur le worker. Réessayez dans quelques secondes.' });
  }
  return next();
});

// ─── Health check (authenticated) ────────────────────────────────────
app.get('/api/extract/health', (_req, res) => {
  res.json({ status: 'ok', sources: sourceManager.snapshots() });
});

// ─── Comick Source API metadata proxies (GooglyBlox/comick-source-api) ─
app.get('/api/extract/comick-api/sources', async (_req, res) => {
  try {
    const data = await listComickApiSources();
    return res.json(data);
  } catch (err: unknown) {
    return res.status(502).json({ error: errorMessage(err) });
  }
});

app.get('/api/extract/comick-api/health', async (_req, res) => {
  try {
    const data = await getComickApiHealth();
    return res.json(data);
  } catch (err: unknown) {
    return res.status(502).json({ error: errorMessage(err) });
  }
});

// ─── Stripstream Librarian authenticated binary proxies ──────────────
app.get('/api/extract/stripstream/thumbnail/:bookId', async (req, res) => {
  try {
    const asset = await fetchStripstreamBinaryAsset('thumbnail', req.params.bookId);
    res.setHeader('Content-Type', asset.contentType);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    return res.status(asset.status).send(asset.buffer);
  } catch (err: unknown) {
    return res.status(502).json({ error: errorMessage(err) });
  }
});

app.get('/api/extract/stripstream/page/:bookId/:pageNumber', async (req, res) => {
  try {
    const pageNum = Number.parseInt(req.params.pageNumber, 10) || 1;
    const asset = await fetchStripstreamBinaryAsset('page', req.params.bookId, pageNum);
    res.setHeader('Content-Type', asset.contentType);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    return res.status(asset.status).send(asset.buffer);
  } catch (err: unknown) {
    return res.status(502).json({ error: errorMessage(err) });
  }
});

// ─── Suwayomi-Server (Mihon / Tachidesk FR extensions) proxies ───────
app.get('/api/extract/suwayomi/sources', async (req, res) => {
  try {
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const data = await listSuwayomiSources({ refresh, limit: 25 });
    return res.json(data);
  } catch (err: unknown) {
    return res.status(502).json({ error: errorMessage(err) });
  }
});

app.get('/api/extract/suwayomi/icon/:sourceId', async (req, res) => {
  try {
    const asset = await fetchSuwayomiIconAsset(req.params.sourceId);
    res.setHeader('Content-Type', asset.contentType);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    return res.status(asset.status).send(asset.buffer);
  } catch (err: unknown) {
    return res.status(502).json({ error: errorMessage(err) });
  }
});

app.get('/api/extract/suwayomi/source/:sourceId/browse', async (req, res) => {
  try {
    const rawType = String(req.query.type || 'popular').toLowerCase();
    const type = rawType === 'latest' || rawType === 'search' ? rawType : 'popular';
    const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
    const query = String(req.query.q || '').trim();
    const data = await browseSuwayomiSource(req.params.sourceId, { type, page, query });
    return res.json(data);
  } catch (err: unknown) {
    return res.status(502).json({ error: errorMessage(err) });
  }
});

app.get('/api/extract/suwayomi/thumbnail/:mangaId', async (req, res) => {
  try {
    const asset = await fetchSuwayomiBinaryAsset('thumbnail', req.params.mangaId);
    res.setHeader('Content-Type', asset.contentType);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    return res.status(asset.status).send(asset.buffer);
  } catch (err: unknown) {
    return res.status(502).json({ error: errorMessage(err) });
  }
});

app.get('/api/extract/suwayomi/page/:chapterId/:pageIndex', async (req, res) => {
  try {
    const pageIndex = Number.parseInt(req.params.pageIndex, 10) || 0;
    const asset = await fetchSuwayomiBinaryAsset('page', req.params.chapterId, pageIndex);
    res.setHeader('Content-Type', asset.contentType);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    return res.status(asset.status).send(asset.buffer);
  } catch (err: unknown) {
    return res.status(502).json({ error: errorMessage(err) });
  }
});

// ─── Search ──────────────────────────────────────────────────────────
app.get('/api/extract/search/:source', async (req, res) => {
  const { source } = req.params;
  const query = String(req.query.q || '').trim();
  const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);

  const extractor = getExtractor(source);
  if (!extractor) return res.status(404).json({ error: `Source inconnue : ${source}` });
  if (!query) return res.status(400).json({ error: 'Paramètre q requis' });

  try {
    console.log(`[${source}] search: "${query}" page ${page}`);
    const results = await sourceManager.execute(source, 'search', () => extractor.search(query, page));
    return res.json({ results });
  } catch (err: unknown) {
    const message = errorMessage(err);
    console.error(`[${source}] search error:`, message);
    return res.status(extractionErrorStatus(err)).json({ error: message || 'Erreur lors de la recherche' });
  }
});

// ─── Popular ─────────────────────────────────────────────────────────
app.get('/api/extract/popular/:source', async (req, res) => {
  const { source } = req.params;
  const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);

  const extractor = getExtractor(source);
  if (!extractor) return res.status(404).json({ error: `Source inconnue : ${source}` });

  try {
    console.log(`[${source}] popular page ${page}`);
    const results = await sourceManager.execute(source, 'popular', () => extractor.getPopular(page));
    return res.json({ results });
  } catch (err: unknown) {
    const message = errorMessage(err);
    console.error(`[${source}] popular error:`, message);
    return res.status(extractionErrorStatus(err)).json({ error: message || 'Erreur lors du chargement populaire' });
  }
});

// ─── Manga Detail + Chapters ──────────────────────────────────────────
app.get('/api/extract/detail/:source/:mangaId', async (req, res) => {
  const { source, mangaId } = req.params;

  const extractor = getExtractor(source);
  if (!extractor) return res.status(404).json({ error: `Source inconnue : ${source}` });

  try {
    console.log(`[${source}] detail: ${mangaId}`);
    const detail = await sourceManager.execute(source, 'detail', () => extractor.getDetail(mangaId));
    return res.json({ manga: detail });
  } catch (err: unknown) {
    const message = errorMessage(err);
    console.error(`[${source}] detail error:`, message);
    return res.status(extractionErrorStatus(err)).json({ error: message || 'Erreur lors du chargement du manga' });
  }
});

// ─── Chapter Pages (THE KEY ENDPOINT) ────────────────────────────────
app.get('/api/extract/pages/:source/:chapterId', async (req, res) => {
  const { source, chapterId } = req.params;

  const extractor = getExtractor(source);
  if (!extractor) return res.status(404).json({ error: `Source inconnue : ${source}` });

  try {
    console.log(`[${source}] pages: chapter ${chapterId}`);
    const images = await sourceManager.execute(source, 'pages', () => extractor.getPages(chapterId));
    if (images.length === 0) {
      return res.status(404).json({
        error: `Aucune page trouvée pour ce chapitre sur ${extractor.name}. Le site a peut-être changé de structure.`,
      });
    }
    return res.json({ images, count: images.length });
  } catch (err: unknown) {
    const message = errorMessage(err);
    console.error(`[${source}] pages error:`, message);
    return res.status(extractionErrorStatus(err)).json({ error: message || 'Impossible de charger les pages du chapitre' });
  }
});

// ─── Image Proxy (Allowlisted HTTPS hosts only) ──────────────────────
app.get('/api/extract/image-proxy', async (req, res) => {
  const target = allowedImageUrl(String(req.query.url || '').trim());
  if (!target) {
    return res.status(400).json({ error: 'URL d’image non autorisée (HTTPS + domaine fournisseur requis).' });
  }

  try {
    const headers: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
      'Referer': resolveImageReferer(target, String(req.query.referer || '')),
    };

    const response = await fetch(target, {
      headers,
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      return res.status(response.status).send(`Failed to fetch image: ${response.statusText}`);
    }

    const contentType = response.headers.get('content-type') || 'image/jpeg';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');

    const arrayBuffer = await response.arrayBuffer();
    return res.send(Buffer.from(arrayBuffer));
  } catch (err: unknown) {
    const message = errorMessage(err);
    console.error('[ImageProxy] Error:', message);
    return res.status(502).send(`Image proxy error: ${message}`);
  }
});

process.on('SIGINT', async () => {
  console.log('\n[Server] Shutting down...');
  await closeBrowser();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await closeBrowser();
  process.exit(0);
});

app.listen(PORT, () => {
  const authMode = process.env.WORKER_SHARED_SECRET?.trim() ? 'secret-protected' : 'local-open';
  console.log(`\n🚀 Manga Wave Scraper Worker running on http://localhost:${PORT} (${authMode})`);
  console.log(`   Sources: ${Object.keys(extractors).join(', ')}`);
  console.log(`   Health: http://localhost:${PORT}/health\n`);
});

export default app;
