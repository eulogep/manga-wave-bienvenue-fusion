import "jsr:@supabase/functions-js/edge-runtime.d.ts";

/**
 * Proxy vers comick-source-api (https://github.com/GooglyBlox/comick-source-api, MIT),
 * limité à la source officielle WEBTOON.
 *
 * comick-source-api sait aussi scraper une centaine de sites de scans non autorisés :
 * ce proxy force `source: "webtoon"` et refuse toute URL qui n'est pas sur webtoons.com,
 * pour que Manga Wave ne renvoie que vers une lecture légale.
 *
 * L'API n'envoie pas d'en-têtes CORS sur /api/search et /api/chapters, d'où ce proxy.
 * COMICK_SOURCE_API_URL permet de pointer vers une instance auto-hébergée.
 */

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const API_BASE = (Deno.env.get("COMICK_SOURCE_API_URL") || "https://comick-source-api.notaspider.dev")
  .replace(/\/+$/, "");
const SOURCE = "webtoon";
const WEBTOON_HOSTS = new Set(["www.webtoons.com", "webtoons.com", "m.webtoons.com"]);

function json(status: number, data: unknown, cacheSeconds = 0) {
  const headers: Record<string, string> = { ...CORS_HEADERS, "Content-Type": "application/json" };
  if (cacheSeconds > 0) headers["Cache-Control"] = `public, max-age=${cacheSeconds}, s-maxage=${cacheSeconds}`;
  return new Response(JSON.stringify(data), { status, headers });
}

function isWebtoonUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && WEBTOON_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

async function forward(path: string, body: Record<string, unknown>) {
  const upstream = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ ...body, source: SOURCE }),
    signal: AbortSignal.timeout(20_000),
  });
  const data = await upstream.json().catch(() => null);
  if (!upstream.ok || !data) {
    return json(502, { error: "comick-source-api indisponible.", status: upstream.status });
  }
  return { data };
}

export default {
  async fetch(request: Request) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });
    if (request.method !== "POST") return json(405, { error: "Méthode non autorisée." });

    let payload: Record<string, unknown>;
    try {
      payload = await request.json();
    } catch {
      return json(400, { error: "Corps JSON invalide." });
    }

    try {
      if (payload.action === "search") {
        const query = typeof payload.query === "string" ? payload.query.trim().slice(0, 200) : "";
        if (!query) return json(400, { error: "Paramètre 'query' manquant." });
        const result = await forward("/api/search", { query });
        if (result instanceof Response) return result;
        const raw = (result.data as { results?: unknown }).results;
        const results = (Array.isArray(raw) ? raw : []).filter((item) =>
          isWebtoonUrl((item as { url?: unknown })?.url)
        );
        return json(200, { results }, 3600);
      }

      if (payload.action === "chapters") {
        if (!isWebtoonUrl(payload.url)) return json(403, { error: "Seules les URL webtoons.com sont acceptées." });
        const result = await forward("/api/chapters", { url: payload.url });
        if (result instanceof Response) return result;
        const raw = (result.data as { chapters?: unknown }).chapters;
        const chapters = (Array.isArray(raw) ? raw : []).filter((item) =>
          isWebtoonUrl((item as { url?: unknown })?.url)
        );
        return json(200, { chapters }, 1800);
      }

      return json(400, { error: "Action inconnue (attendu : search ou chapters)." });
    } catch (error) {
      return json(502, { error: error instanceof Error ? error.message : "Erreur inconnue." });
    }
  },
};
