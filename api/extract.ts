import { getExtractor, extractors } from '../server/src/sources/index.js';
import { fetchStripstreamBinaryAsset } from '../server/src/sources/stripstream-librarian.js';
import {
  browseSuwayomiSource,
  fetchSuwayomiBinaryAsset,
  fetchSuwayomiIconAsset,
  listSuwayomiSources,
} from '../server/src/sources/suwayomi.js';
import { allowedImageUrl, resolveImageReferer } from '../server/src/lib/image-allowlist.js';
import { checkMemberAccess, type MemberAccess } from '../server/src/lib/member-access.js';
import { resourceIdFromSegments } from '../server/src/lib/resource-id.js';
import { sourceManager, SourceCircuitOpenError } from '../server/src/lib/source-manager.js';

type QueryValue = string | string[] | undefined;
type ApiRequest = {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  query: Record<string, QueryValue>;
  url?: string;
};
type ApiResponse = {
  setHeader(name: string, value: string): void;
  status(code: number): ApiResponse;
  json(body: unknown): unknown;
  send(body: unknown): unknown;
};

const stringParam = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value || '';

sourceManager.register(Object.keys(extractors));

function routeParts(request: ApiRequest): string[] {
  const rewrittenPath = stringParam(request.query.path);
  if (rewrittenPath) return rewrittenPath.split('/').filter(Boolean);
  return request.url?.split('?')[0].replace(/^\/api\/extract\/?/, '').split('/').filter(Boolean) || [];
}

function getHeader(request: ApiRequest, name: string): string {
  const raw = request.headers?.[name.toLowerCase()] ?? request.headers?.[name];
  return Array.isArray(raw) ? raw[0] || '' : raw || '';
}

const ACCESS_ERRORS: Record<Exclude<MemberAccess, 'granted'>, [status: number, message: string]> = {
  unauthenticated: [401, 'Connexion requise pour accéder aux sources d’extraction.'],
  'not-member': [403, 'Ce compte n’est pas un membre actif du cercle.'],
  unavailable: [503, 'Vérification de l’accès impossible pour le moment.'],
};

async function memberAccess(request: ApiRequest): Promise<MemberAccess> {
  if (process.env.REQUIRE_AUTH_FOR_EXTRACTOR?.toLowerCase() !== 'true') return 'granted';
  return checkMemberAccess(getHeader(request, 'authorization'), {
    supabaseUrl: process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL,
    publishableKey: process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY,
  });
}

async function relayToWorker(
  workerBaseUrl: string,
  parts: string[],
  request: ApiRequest,
  response: ApiResponse,
) {
  const action = parts[0] || 'health';
  const query = new URLSearchParams();
  Object.entries(request.query || {}).forEach(([key, value]) => {
    if (key === 'path' || value === undefined) return;
    if (Array.isArray(value)) {
      value.forEach((entry) => query.append(key, entry));
    } else {
      query.set(key, value);
    }
  });
  const encodedPath = parts.map((part) => encodeURIComponent(part)).join('/');
  const qs = query.toString();
  const targetUrl = `${workerBaseUrl.replace(/\/+$/, '')}/api/extract/${encodedPath}${qs ? `?${qs}` : ''}`;

  const headers: Record<string, string> = {
    Accept: action === 'image-proxy' ? 'image/*,*/*;q=0.8' : 'application/json',
  };
  const sharedSecret = process.env.WORKER_SHARED_SECRET?.trim();
  if (sharedSecret) {
    headers.Authorization = `Bearer ${sharedSecret}`;
  }

  try {
    const upstream = await fetch(targetUrl, {
      headers,
      signal: AbortSignal.timeout(action === 'image-proxy' ? 20_000 : 60_000),
    });
    const contentType = upstream.headers.get('content-type') || 'application/json';
    const cacheControl = upstream.headers.get('cache-control');
    response.setHeader('Content-Type', contentType);
    if (cacheControl) {
      response.setHeader('Cache-Control', cacheControl);
    } else if (upstream.ok && action === 'search') {
      response.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300');
    } else if (upstream.ok && action === 'popular') {
      response.setHeader('Cache-Control', 'public, max-age=300, s-maxage=900');
    }
    const payload = Buffer.from(await upstream.arrayBuffer());
    return response.status(upstream.status).send(payload);
  } catch (error: unknown) {
    return response.status(502).json({
      error: error instanceof Error ? error.message : 'Worker d’extraction injoignable.',
      workerRelay: true,
    });
  }
}

export default async function handler(request: ApiRequest, response: ApiResponse) {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    return response.status(405).json({ error: 'Méthode non autorisée.' });
  }

  const parts = routeParts(request);
  const action = parts[0] || 'health';

  // Require an active member when private-circle mode is active (except image-proxy
  // which validates against strict HTTPS provider allowlist, and health).
  if (action !== 'image-proxy' && action !== 'health') {
    const access = await memberAccess(request);
    if (access !== 'granted') {
      const [status, error] = ACCESS_ERRORS[access];
      return response.status(status).json({ error });
    }
  }

  // Forward to the dedicated Docker Playwright worker when configured.
  const workerBaseUrl = process.env.EXTRACTOR_WORKER_URL?.trim();
  if (workerBaseUrl) {
    if (action === 'image-proxy') {
      const target = allowedImageUrl(stringParam(request.query.url));
      if (!target) return response.status(400).json({ error: 'URL d’image non autorisée.' });
    }
    return relayToWorker(workerBaseUrl, parts, request, response);
  }

  if (action === 'health') {
    return response.status(200).json({ status: 'ok', sources: sourceManager.snapshots() });
  }

  if (action === 'stripstream') {
    const kind = parts[1];
    const bookId = parts[2] || '';
    if ((kind === 'thumbnail' || kind === 'page') && bookId) {
      try {
        const pageNum = kind === 'page' ? Number.parseInt(parts[3] || '1', 10) || 1 : undefined;
        const asset = await fetchStripstreamBinaryAsset(kind, bookId, pageNum);
        response.setHeader('Content-Type', asset.contentType);
        response.setHeader('Cache-Control', 'private, max-age=3600');
        return response.status(asset.status).send(asset.buffer);
      } catch (error: unknown) {
        return response.status(502).json({
          error: error instanceof Error ? error.message : 'Stripstream Librarian injoignable.',
        });
      }
    }
    return response.status(400).json({ error: 'Route Stripstream invalide.' });
  }

  if (action === 'suwayomi') {
    const kind = parts[1];
    if (kind === 'sources') {
      try {
        const refresh = stringParam(request.query.refresh) === '1' || stringParam(request.query.refresh) === 'true';
        const data = await listSuwayomiSources({ refresh, limit: 25 });
        return response.status(200).json(data);
      } catch (error: unknown) {
        return response.status(502).json({
          error: error instanceof Error ? error.message : 'Suwayomi-Server injoignable.',
        });
      }
    }
    if (kind === 'icon' && parts[2]) {
      try {
        const asset = await fetchSuwayomiIconAsset(parts[2]);
        response.setHeader('Content-Type', asset.contentType);
        response.setHeader('Cache-Control', 'private, max-age=86400');
        return response.status(asset.status).send(asset.buffer);
      } catch (error: unknown) {
        return response.status(502).json({
          error: error instanceof Error ? error.message : 'Icône Suwayomi indisponible.',
        });
      }
    }
    if (kind === 'source' && parts[2] && parts[3] === 'browse') {
      try {
        const rawType = stringParam(request.query.type || 'popular').toLowerCase();
        const type = rawType === 'latest' || rawType === 'search' ? rawType : 'popular';
        const page = Math.max(1, Number.parseInt(stringParam(request.query.page) || '1', 10) || 1);
        const query = stringParam(request.query.q).trim();
        const data = await browseSuwayomiSource(parts[2], { type, page, query });
        return response.status(200).json(data);
      } catch (error: unknown) {
        return response.status(502).json({
          error: error instanceof Error ? error.message : 'Catalogue Suwayomi indisponible.',
        });
      }
    }
    const resourceId = parts[2] || '';
    if ((kind === 'thumbnail' || kind === 'page') && resourceId) {
      try {
        const pageIndex = kind === 'page' ? Number.parseInt(parts[3] || '0', 10) || 0 : 0;
        const asset = await fetchSuwayomiBinaryAsset(kind, resourceId, pageIndex);
        response.setHeader('Content-Type', asset.contentType);
        response.setHeader('Cache-Control', 'private, max-age=3600');
        return response.status(asset.status).send(asset.buffer);
      } catch (error: unknown) {
        return response.status(502).json({
          error: error instanceof Error ? error.message : 'Suwayomi-Server injoignable.',
        });
      }
    }
    return response.status(400).json({ error: 'Route Suwayomi invalide.' });
  }

  if (action === 'image-proxy') {
    const target = allowedImageUrl(stringParam(request.query.url));
    if (!target) return response.status(400).json({ error: 'URL d’image non autorisée.' });
    const referer = resolveImageReferer(target, stringParam(request.query.referer));
    try {
      const upstream = await fetch(target, {
        headers: {
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
          Referer: referer,
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36',
        },
        signal: AbortSignal.timeout(15_000),
      });
      if (!upstream.ok) return response.status(upstream.status).json({ error: 'Image indisponible.' });
      response.setHeader('Content-Type', upstream.headers.get('content-type') || 'image/jpeg');
      response.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
      return response.status(200).send(Buffer.from(await upstream.arrayBuffer()));
    } catch (error: unknown) {
      return response.status(502).json({
        error: error instanceof Error ? error.message : 'Impossible de charger l’image.',
      });
    }
  }

  const sourceId = parts[1] || '';
  const extractor = getExtractor(sourceId);
  if (!extractor) return response.status(404).json({ error: `Source inconnue : ${sourceId}` });

  try {
    if (action === 'search') {
      const query = stringParam(request.query.q).trim();
      if (query.length < 2) return response.status(400).json({ error: 'Recherche trop courte.' });
      const page = Math.max(Number.parseInt(stringParam(request.query.page) || '1', 10), 1);
      const results = await sourceManager.execute(sourceId, 'search', () => extractor.search(query, page));
      response.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300');
      return response.status(200).json({ results });
    }

    if (action === 'popular') {
      const page = Math.max(Number.parseInt(stringParam(request.query.page) || '1', 10), 1);
      const results = await sourceManager.execute(sourceId, 'popular', () => extractor.getPopular(page));
      response.setHeader('Cache-Control', 'public, max-age=300, s-maxage=900');
      return response.status(200).json({ results });
    }

    const resourceId = resourceIdFromSegments(parts.slice(2));
    if (!resourceId) return response.status(400).json({ error: 'Identifiant requis.' });

    if (action === 'detail') {
      const manga = await sourceManager.execute(sourceId, 'detail', () => extractor.getDetail(resourceId));
      response.setHeader('Cache-Control', 'public, max-age=120, s-maxage=600');
      return response.status(200).json({ manga });
    }

    if (action === 'pages') {
      const images = await sourceManager.execute(sourceId, 'pages', () => extractor.getPages(resourceId));
      if (images.length === 0) {
        return response.status(404).json({ error: `Aucune page trouvée sur ${extractor.name}.` });
      }
      response.setHeader('Cache-Control', 'public, max-age=300, s-maxage=900');
      return response.status(200).json({ images, count: images.length });
    }

    return response.status(404).json({ error: `Action inconnue : ${action}` });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur d’extraction.';
    console.error(`[extract:${sourceId}:${action}]`, message);
    const status = error instanceof SourceCircuitOpenError ? 503 : 502;
    return response.status(status).json({
      error: message,
      source: sourceId,
      operation: action,
      retryAt: error instanceof SourceCircuitOpenError ? error.retryAt : null,
    });
  }
}
