import type { SourceType } from '@/integrations/sources/types';

export type ResolvedSourceUrl = {
  source: SourceType;
  mangaId: string;
  label: string;
  originalUrl: string;
};

/**
 * Parses a pasted manga URL from any supported Manga Wave source (including
 * Comick Source API's 70+ upstream sites as a catch-all HTTPS fallback).
 */
export function resolveMangaUrlToSource(rawUrl: string): ResolvedSourceUrl | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname.replace(/\/+$/, '');

  if (host.includes('mangaskai.com')) {
    const match = path.match(/^\/manga\/([^/]+)/i);
    if (match) return { source: 'mangasorigines', mangaId: match[1], label: 'Mangas Kaï / Origines (FR)', originalUrl: trimmed };
  }
  if (host.includes('mangas-origines.fr')) {
    const match = path.match(/^\/oeuvre\/([^/]+)/i);
    if (match) return { source: 'mangasorigines', mangaId: match[1], label: 'Mangas Origines (FR)', originalUrl: trimmed };
  }
  if (host.includes('manga-scantrad.com') || host.includes('manga-scantrad.io')) {
    const match = path.match(/^\/manga\/([^/]+)/i);
    if (match) return { source: 'scantrad', mangaId: match[1], label: 'Manga Scantrad (FR)', originalUrl: trimmed };
  }
  if (host.includes('sushiscan.net') || host.includes('sushiscan.fr')) {
    const match = path.match(/^\/catalogue\/([^/]+)/i);
    if (match) return { source: 'sushiscan', mangaId: match[1], label: 'Sushi-Scan (FR)', originalUrl: trimmed };
  }
  if (host === 'lelmanga.com' || host === 'www.lelmanga.com') {
    const match = path.match(/^\/(?:manga|manhwa|manhua)\/([^/]+)/i);
    if (match) return { source: 'crunchyscan', mangaId: match[1], label: 'LelManga (FR)', originalUrl: trimmed };
  }
  if (host.includes('mangadex.org')) {
    const match = path.match(/^\/title\/([0-9a-f-]+)/i);
    if (match) return { source: 'mangadex', mangaId: match[1], label: 'MangaDex', originalUrl: trimmed };
  }
  if (host.includes('originmanga.com')) {
    const id = parsed.searchParams.get('id');
    if (id) return { source: 'originmanga', mangaId: id, label: 'OriginManga (FR)', originalUrl: trimmed };
  }
  if (host.includes('mangakatana.com')) {
    const match = path.match(/^\/manga\/([^/]+)/i);
    if (match) return { source: 'mangakatana', mangaId: match[1], label: 'MangaKatana (EN)', originalUrl: trimmed };
  }
  if (host === 'mangaread.org' || host === 'www.mangaread.org') {
    const match = path.match(/^\/manga\/([^/]+)/i);
    if (match) return { source: 'mangaread', mangaId: match[1], label: 'MangaRead (EN)', originalUrl: trimmed };
  }
  if (host === 'scan-vf.net' || host === 'www.scan-vf.net') {
    const match = path.match(/^\/(?!manga-list|latest-release)([^/]+)/i);
    if (match) return { source: 'scanvf', mangaId: match[1], label: 'Scan-VF (FR)', originalUrl: trimmed };
  }
  if (host.includes('comick.io') || host.includes('comick.fun')) {
    const match = path.match(/^\/comic\/([^/]+)/i);
    if (match) return { source: 'comick', mangaId: match[1], label: 'Comick', originalUrl: trimmed };
  }

  // Fallback: route any other HTTPS manga URL through GooglyBlox/comick-source-api
  if (parsed.protocol === 'https:') {
    return {
      source: 'comicksource',
      mangaId: trimmed,
      label: 'Comick Source API (70+ sources)',
      originalUrl: trimmed,
    };
  }
  return null;
}
