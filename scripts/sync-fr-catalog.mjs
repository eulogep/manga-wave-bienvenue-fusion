#!/usr/bin/env node
/**
 * Syncs French-translated MangaDex titles into Supabase `mangas` and
 * `manga_source_mappings` so every imported FR work is immediately readable.
 *
 * Defaults to DRY-RUN (prints stats without writing). Pass `--apply` with
 * VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to persist changes.
 */
import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const MANGADEX_API = 'https://api.mangadex.org/manga';
const PROXY_COVER_BASE = 'https://ilmsomiaqthhfyvgqnsp.supabase.co/functions/v1/mangadex-proxy/cover';
const USER_AGENT = 'MangaWaveCatalogSync/1.0 (+https://github.com/eulogep/manga-wave-bienvenue-fusion)';
const PAGE_DELAY_MS = 350;
const PAGE_SIZE = 100;

function parseArgs(argv) {
  let pages = 10;
  let apply = false;
  let startPage = 0;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--apply') apply = true;
    else if (arg === '--pages') pages = Number.parseInt(argv[++i] || '10', 10);
    else if (arg === '--start-page') startPage = Number.parseInt(argv[++i] || '0', 10);
  }
  return {
    pages: Number.isFinite(pages) ? Math.max(1, Math.min(40, pages)) : 10,
    startPage: Number.isFinite(startPage) ? Math.max(0, startPage) : 0,
    apply,
  };
}

function loadDotEnvIfNeeded() {
  if (!fs.existsSync('.env')) return;
  const lines = fs.readFileSync('.env', 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const eq = trimmed.indexOf('=');
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[key]) process.env[key] = val;
  }
}

function normalizeTitle(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function pickLocalized(map) {
  if (!map || typeof map !== 'object') return '';
  return map.fr || map.en || map['ja-ro'] || map.ja || Object.values(map).find((v) => typeof v === 'string' && v.trim()) || '';
}

function deriveType(originalLanguage) {
  if (originalLanguage === 'ko') return 'manhwa';
  if (originalLanguage === 'zh' || originalLanguage === 'zh-hk') return 'manhua';
  if (originalLanguage === 'ja') return 'manga';
  return null;
}

function mapMangaDexRow(item, syncedAt) {
  const attr = item?.attributes;
  if (!item?.id || !attr) return null;
  const title = pickLocalized(attr.title).trim();
  if (!title) return null;

  const rels = Array.isArray(item.relationships) ? item.relationships : [];
  const coverFile = rels.find((r) => r.type === 'cover_art')?.attributes?.fileName;
  const author = rels.find((r) => r.type === 'author')?.attributes?.name || null;
  const artist = rels.find((r) => r.type === 'artist')?.attributes?.name || null;
  const genres = Array.isArray(attr.tags)
    ? attr.tags
      .filter((t) => t?.attributes?.group === 'genre')
      .map((t) => t.attributes?.name?.en || t.attributes?.name?.fr)
      .filter(Boolean)
    : [];
  const aliases = Array.from(new Set(
    (Array.isArray(attr.altTitles) ? attr.altTitles : [])
      .flatMap((entry) => [entry?.fr, entry?.en, entry?.['ja-ro']])
      .map((value) => (typeof value === 'string' ? value.trim() : ''))
      .filter((value) => value && value.toLowerCase() !== title.toLowerCase()),
  )).slice(0, 12);

  const normalized = normalizeTitle(title);
  if (!normalized) return null;

  return {
    mangadex_id: item.id,
    title,
    normalized_title: normalized,
    aliases,
    author,
    artist,
    description: pickLocalized(attr.description).trim() || null,
    status: attr.status || 'ongoing',
    manga_type: deriveType(attr.originalLanguage),
    genre: genres,
    cover_image: coverFile ? `${PROXY_COVER_BASE}/${encodeURIComponent(item.id)}/${encodeURIComponent(coverFile)}.256.jpg` : null,
    content_rating: attr.contentRating || 'safe',
    country_of_origin: attr.originalLanguage === 'ko' ? 'KR' : attr.originalLanguage === 'zh' || attr.originalLanguage === 'zh-hk' ? 'CN' : attr.originalLanguage === 'ja' ? 'JP' : null,
    metadata_source: 'mangadex',
    source_updated_at: attr.updatedAt || syncedAt,
    updated_at: syncedAt,
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  loadDotEnvIfNeeded();
  const args = parseArgs(process.argv.slice(2));
  const syncedAt = new Date().toISOString();
  const collected = [];
  const seen = new Set();

  console.log(`[catalog:sync:fr] Mode: ${args.apply ? 'APPLY' : 'DRY-RUN'} | pages: ${args.pages} (start=${args.startPage})`);

  for (let p = args.startPage; p < args.startPage + args.pages; p += 1) {
    if (p > args.startPage) await sleep(PAGE_DELAY_MS);
    const params = new URLSearchParams({
      limit: String(PAGE_SIZE),
      offset: String(p * PAGE_SIZE),
      'order[followedCount]': 'desc',
    });
    params.append('availableTranslatedLanguage[]', 'fr');
    params.append('includes[]', 'cover_art');
    params.append('includes[]', 'author');
    params.append('includes[]', 'artist');
    params.append('contentRating[]', 'safe');
    params.append('contentRating[]', 'suggestive');

    const response = await fetch(`${MANGADEX_API}?${params}`, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) {
      throw new Error(`MangaDex HTTP ${response.status} sur la page ${p + 1}`);
    }
    const payload = await response.json();
    const list = Array.isArray(payload.data) ? payload.data : [];
    for (const item of list) {
      const row = mapMangaDexRow(item, syncedAt);
      if (row && !seen.has(row.mangadex_id)) {
        seen.add(row.mangadex_id);
        collected.push(row);
      }
    }
    console.log(`  page ${p + 1}: +${list.length} bruts (total unique FR: ${collected.length} / ${payload.total ?? '?'})`);
    if (list.length < PAGE_SIZE) break;
  }

  const withCover = collected.filter((row) => Boolean(row.cover_image)).length;
  const withDesc = collected.filter((row) => Boolean(row.description)).length;
  console.log(`[catalog:sync:fr] Résumé: ${collected.length} titres FR | ${withCover} couvertures | ${withDesc} synopsis`);

  if (!args.apply) {
    console.log('[catalog:sync:fr] DRY-RUN terminé. Ajoute --apply avec SUPABASE_SERVICE_ROLE_KEY pour écrire en base.');
    return;
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.API_KEY_SERVICE_SUPABASE;
  if (!supabaseUrl || !serviceKey) {
    throw new Error('VITE_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY (ou API_KEY_SERVICE_SUPABASE) sont requis avec --apply.');
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  let upserted = 0;
  let mappingsLinked = 0;
  const batchSize = 50;
  for (let i = 0; i < collected.length; i += batchSize) {
    const batch = collected.slice(i, i + batchSize);
    const { data: rows, error } = await supabase
      .from('mangas')
      .upsert(batch, { onConflict: 'mangadex_id' })
      .select('id, mangadex_id, title');
    if (error) throw new Error(`Upsert mangas échoué: ${error.message}`);
    upserted += (rows || []).length;

    const mappings = (rows || []).map((row) => ({
      manga_id: row.id,
      source_id: 'mangadex',
      source_manga_id: row.mangadex_id,
      source_title: row.title,
      normalized_source_title: normalizeTitle(row.title) || row.mangadex_id,
      source_url: `https://mangadex.org/title/${row.mangadex_id}`,
      language: 'fr',
      available: true,
      match_confidence: 1,
      last_synced_at: syncedAt,
      updated_at: syncedAt,
    }));
    if (mappings.length > 0) {
      const { error: mapError } = await supabase
        .from('manga_source_mappings')
        .upsert(mappings, { onConflict: 'source_id,source_manga_id' });
      if (mapError) {
        console.warn(`[catalog:sync:fr] Avertissement mapping lot ${i}: ${mapError.message}`);
      } else {
        mappingsLinked += mappings.length;
      }
    }
  }

  console.log(`[catalog:sync:fr] Terminé ! ${upserted} fiches upsertées, ${mappingsLinked} mappings FR liés.`);
}

main().catch((err) => {
  console.error('[catalog:sync:fr] Erreur:', err.message);
  process.exit(1);
});
