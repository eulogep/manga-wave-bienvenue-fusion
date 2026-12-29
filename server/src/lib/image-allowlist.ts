/**
 * Single source of truth for allowed upstream image hosts across both
 * Vercel (`api/extract.ts`) and the dedicated Docker / Express worker
 * (`server/src/index.ts`). Prevents SSRF while covering all active FR/EN sources.
 */

export const IMAGE_HOST_SUFFIXES = [
  'asuracomic.net',
  'asurascans.com',
  'comick.pictures',
  // Comick Source: the sites it searches (see READABLE_SITES).
  'athreascans.com',
  'luacomic.org',
  'onepiecechapters.com',
  'qimanga.com',
  'vortexscans.org',
  'crunchyscan.fr',
  'crunchyscan.org',
  'crunchyscan.st',
  'flamecomics.xyz',
  'lelmanga.com',
  'manga-scantrad.com',
  'manga-scantrad.io',
  'mangadex.network',
  'mangadex.org',
  'mangafire.to',
  'mangakatana.com',
  'mangaread.org',
  'mangaskai.com',
  'mangas-origines.fr',
  'mgeko.cc',
  'originmanga.com',
  // MangaPill's page CDN (enforces Referer-based hotlink protection).
  'readdetectiveconan.com',
  'scan-vf.net',
  // Sushi-Scan self-hosted & CDN mirror.
  'sushiscan.fr',
  'sushiscan.net',
  'wp.com',
  'yaoiscan.fr',
] as const;

export function parseExtraImageHosts(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((entry) => entry.trim().toLowerCase().replace(/^\.+/, ''))
    .filter((entry) => Boolean(entry) && /^[a-z0-9.-]+$/.test(entry) && entry.includes('.'));
}

export function allowedImageUrl(
  rawUrl: string,
  extraSuffixes: readonly string[] = parseExtraImageHosts(process.env.EXTRA_IMAGE_HOST_SUFFIXES),
): URL | null {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;
    const hostname = url.hostname.toLowerCase();
    const suffixes: readonly string[] = extraSuffixes.length > 0
      ? [...IMAGE_HOST_SUFFIXES, ...extraSuffixes]
      : IMAGE_HOST_SUFFIXES;
    const allowed = suffixes.some(
      (suffix) => hostname === suffix || hostname.endsWith(`.${suffix}`),
    );
    return allowed ? url : null;
  } catch {
    return null;
  }
}

export function resolveImageReferer(target: URL, explicitReferer?: string): string {
  const trimmed = explicitReferer?.trim();
  if (trimmed) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) {
        return parsed.toString();
      }
    } catch {
      // Fall back to the target origin if explicit referer is invalid.
    }
  }
  return `${target.protocol}//${target.host}/`;
}
