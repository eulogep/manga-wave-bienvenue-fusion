import { isRetiredSource } from './retiredSources.ts';
import { SUWAYOMI_EXTENSION_SITES } from './suwayomiExtensions.ts';

export type SourceHealthStatus = 'healthy' | 'degraded' | 'blocked' | 'idle';

export type RawSourceHealth = {
  sourceId: string;
  circuit: 'closed' | 'open' | 'half-open';
  score: number;
  requestCount: number;
  successCount: number;
  failureCount: number;
  consecutiveFailures: number;
  averageLatencyMs: number;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastError: string | null;
  retryAt: string | null;
};

export type PresentedSourceHealth = RawSourceHealth & {
  displayName: string;
  languageBadge: 'FR' | 'MULTI' | 'EN';
  status: SourceHealthStatus;
  statusLabel: string;
  successRatePercent: number | null;
};

const SOURCE_META: Record<string, { displayName: string; languageBadge: 'FR' | 'MULTI' | 'EN' }> = {
  mangasorigines: { displayName: 'Mangas Origines', languageBadge: 'FR' },
  scantrad: { displayName: 'Manga Scantrad', languageBadge: 'FR' },
  stripstream: { displayName: 'Stripstream Librarian (CBZ/CBR)', languageBadge: 'FR' },
  suwayomi: { displayName: 'Suwayomi (Extensions FR)', languageBadge: 'FR' },
  scanvf: { displayName: 'Scan-VF', languageBadge: 'FR' },
  sushiscan: { displayName: 'Sushi-Scan', languageBadge: 'FR' },
  originmanga: { displayName: 'OriginManga', languageBadge: 'FR' },
  crunchyscan: { displayName: 'LelManga', languageBadge: 'FR' },
  mangadex: { displayName: 'MangaDex', languageBadge: 'MULTI' },
  comick: { displayName: 'Comick', languageBadge: 'MULTI' },
  comicksource: { displayName: 'Comick Source API (70+)', languageBadge: 'MULTI' },
  mangafire: { displayName: 'MangaFire', languageBadge: 'MULTI' },
  asurascans: { displayName: 'AsuraScans', languageBadge: 'EN' },
  mangapill: { displayName: 'MangaPill', languageBadge: 'EN' },
  mangakatana: { displayName: 'MangaKatana', languageBadge: 'EN' },
  mangaread: { displayName: 'MangaRead', languageBadge: 'EN' },
  ...Object.fromEntries(SUWAYOMI_EXTENSION_SITES.map(({ id, name }) => [id, { displayName: name, languageBadge: 'FR' as const }])),
};

const LANGUAGE_ORDER: Record<'FR' | 'MULTI' | 'EN', number> = {
  FR: 0,
  MULTI: 1,
  EN: 2,
};

export function classifySourceHealth(snapshot: RawSourceHealth): {
  status: SourceHealthStatus;
  statusLabel: string;
} {
  if (snapshot.circuit === 'open') {
    return { status: 'blocked', statusLabel: 'Temporairement bloquée' };
  }
  if (snapshot.circuit === 'half-open' || snapshot.consecutiveFailures > 0 || snapshot.score < 60) {
    return { status: 'degraded', statusLabel: 'Dégradée' };
  }
  if (snapshot.requestCount === 0) {
    return { status: 'idle', statusLabel: 'Prête' };
  }
  return { status: 'healthy', statusLabel: 'Opérationnelle' };
}

export function presentSourceHealthList(snapshots: RawSourceHealth[]): PresentedSourceHealth[] {
  return snapshots
    .filter((snapshot) => !isRetiredSource(snapshot.sourceId))
    .map((snapshot) => {
      const meta = SOURCE_META[snapshot.sourceId] || {
        displayName: snapshot.sourceId,
        languageBadge: 'MULTI' as const,
      };
      const { status, statusLabel } = classifySourceHealth(snapshot);
      const successRatePercent = snapshot.requestCount > 0
        ? Math.round((snapshot.successCount / snapshot.requestCount) * 100)
        : null;
      return {
        ...snapshot,
        displayName: meta.displayName,
        languageBadge: meta.languageBadge,
        status,
        statusLabel,
        successRatePercent,
      };
    })
    .sort((left, right) => {
      const langDiff = LANGUAGE_ORDER[left.languageBadge] - LANGUAGE_ORDER[right.languageBadge];
      if (langDiff !== 0) return langDiff;
      if (right.score !== left.score) return right.score - left.score;
      return left.displayName.localeCompare(right.displayName, 'fr');
    });
}
