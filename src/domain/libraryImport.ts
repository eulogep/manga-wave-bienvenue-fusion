export type ImportedLibraryEntry = {
  title: string;
  status?: string;
  chaptersRead?: number | null;
  rating?: number | null;
  sourceFormat: 'mal_xml' | 'anilist_json' | 'mihon_json' | 'mangawave_json' | 'csv';
};

export type CanonicalMatchCandidate = {
  id: number;
  title: string;
  aliases?: string[] | null;
};

export type MatchedImportRow = {
  entry: ImportedLibraryEntry;
  confidence: 'EXACT' | 'REVIEW' | 'UNMATCHED';
  matchedWork: CanonicalMatchCandidate | null;
};

export function normalizeImportTitle(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseLibraryImportContent(raw: string): ImportedLibraryEntry[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  // 1. MyAnimeList XML export
  if (trimmed.startsWith('<')) {
    const entries: ImportedLibraryEntry[] = [];
    const blocks = trimmed.match(/<manga>[\s\S]*?<\/manga>/gi) || [];
    for (const block of blocks) {
      const titleMatch = block.match(/<manga_title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/manga_title>/i);
      const statusMatch = block.match(/<my_status>([^<]*)<\/my_status>/i);
      const readMatch = block.match(/<my_read_chapters>(\d+)<\/my_read_chapters>/i);
      const scoreMatch = block.match(/<my_score>(\d+)<\/my_score>/i);
      const title = titleMatch?.[1]?.trim();
      if (!title) continue;
      entries.push({
        title,
        status: statusMatch?.[1]?.trim(),
        chaptersRead: readMatch ? Number.parseInt(readMatch[1], 10) : null,
        rating: scoreMatch ? Number.parseInt(scoreMatch[1], 10) : null,
        sourceFormat: 'mal_xml',
      });
    }
    return entries;
  }

  // 2. JSON (Mihon/Tachiyomi, AniList, or Manga Wave export)
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const entries: ImportedLibraryEntry[] = [];

      // Mihon / Tachiyomi backup JSON
      if (parsed && typeof parsed === 'object' && 'backupManga' in parsed && Array.isArray((parsed as { backupManga: unknown[] }).backupManga)) {
        for (const item of (parsed as { backupManga: Array<{ title?: string; status?: number }> }).backupManga) {
          if (item.title?.trim()) {
            entries.push({ title: item.title.trim(), sourceFormat: 'mihon_json' });
          }
        }
        return entries;
      }

      // AniList MediaListCollection JSON
      if (parsed && typeof parsed === 'object' && 'lists' in parsed && Array.isArray((parsed as { lists: unknown[] }).lists)) {
        const lists = (parsed as { lists: Array<{ entries?: Array<{ media?: { title?: { romaji?: string; english?: string; userPreferred?: string } }; progress?: number; score?: number; status?: string }> }> }).lists;
        for (const list of lists) {
          for (const row of list.entries || []) {
            const title = row.media?.title?.userPreferred || row.media?.title?.english || row.media?.title?.romaji;
            if (title?.trim()) {
              entries.push({
                title: title.trim(),
                status: row.status,
                chaptersRead: typeof row.progress === 'number' ? row.progress : null,
                rating: typeof row.score === 'number' ? row.score : null,
                sourceFormat: 'anilist_json',
              });
            }
          }
        }
        return entries;
      }

      // Manga Wave JSON export or generic array of objects
      const arrayCandidate = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown[] }).items)
          ? (parsed as { items: unknown[] }).items
          : [];
      for (const item of arrayCandidate) {
        if (typeof item === 'string' && item.trim()) {
          entries.push({ title: item.trim(), sourceFormat: 'mangawave_json' });
        } else if (item && typeof item === 'object') {
          const rec = item as Record<string, unknown>;
          const title = String(rec.title || rec.manga_title || rec.name || '').trim();
          if (!title) continue;
          entries.push({
            title,
            status: typeof rec.status === 'string' ? rec.status : undefined,
            chaptersRead: typeof rec.chaptersRead === 'number' ? rec.chaptersRead : null,
            sourceFormat: 'mangawave_json',
          });
        }
      }
      return entries;
    } catch {
      return [];
    }
  }

  // 3. CSV
  const lines = trimmed.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) return [];
  const header = parseCsvLine(lines[0]).map((col) => col.toLowerCase());
  const titleIdx = header.findIndex((col) => /title|titre|nom|name|manga/.test(col));
  const statusIdx = header.findIndex((col) => /status|statut/.test(col));
  const chapterIdx = header.findIndex((col) => /chap|progress/.test(col));
  const startRow = titleIdx >= 0 ? 1 : 0;
  const colIndex = titleIdx >= 0 ? titleIdx : 0;

  const entries: ImportedLibraryEntry[] = [];
  for (let i = startRow; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i]);
    const title = cols[colIndex]?.trim();
    if (!title) continue;
    const rawChapter = chapterIdx >= 0 ? Number.parseInt(cols[chapterIdx] || '', 10) : NaN;
    entries.push({
      title,
      status: statusIdx >= 0 ? cols[statusIdx]?.trim() : undefined,
      chaptersRead: Number.isFinite(rawChapter) ? rawChapter : null,
      sourceFormat: 'csv',
    });
  }
  return entries;
}

export function matchImportedEntries(
  entries: ImportedLibraryEntry[],
  catalog: CanonicalMatchCandidate[],
): MatchedImportRow[] {
  const exactMap = new Map<string, CanonicalMatchCandidate>();
  for (const work of catalog) {
    const normTitle = normalizeImportTitle(work.title);
    if (normTitle && !exactMap.has(normTitle)) exactMap.set(normTitle, work);
    for (const alias of work.aliases || []) {
      const normAlias = normalizeImportTitle(alias);
      if (normAlias && !exactMap.has(normAlias)) exactMap.set(normAlias, work);
    }
  }

  const seenNormalized = new Set<string>();
  const rows: MatchedImportRow[] = [];

  for (const entry of entries) {
    const norm = normalizeImportTitle(entry.title);
    if (!norm || seenNormalized.has(norm)) continue;
    seenNormalized.add(norm);

    const exact = exactMap.get(norm);
    if (exact) {
      rows.push({ entry, confidence: 'EXACT', matchedWork: exact });
      continue;
    }

    const partial = catalog.find((work) => {
      const candidate = normalizeImportTitle(work.title);
      return candidate.length >= 4 && (candidate.includes(norm) || norm.includes(candidate));
    });
    if (partial) {
      rows.push({ entry, confidence: 'REVIEW', matchedWork: partial });
    } else {
      rows.push({ entry, confidence: 'UNMATCHED', matchedWork: null });
    }
  }

  return rows;
}
