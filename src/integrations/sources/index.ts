import { mangaDexSource } from './mangadex';
import { originMangaSource } from './originmanga';
import { crunchyScanSource } from './crunchyscan';
import { comickSource } from './comick';
import { mangaFireSource } from './mangafire';
import { asuraScansSource } from './asurascans';
import { mangaPillSource } from './mangapill';
import { sushiScanSource } from './sushiscan';
import { mangaKatanaSource } from './mangakatana';
import { mangaReadSource, scanVfSource } from './extractorSource';
import { mangasOriginesSource } from '../mangasorigines/source';
import { scantradSource } from '../scantrad/source';
import { comickSourceApiSource } from '../comicksource/source';
import { stripstreamLibrarianSource } from '../stripstream/source';
import { suwayomiSource } from '../suwayomi/source';
import { isRetiredSource } from '@/domain/retiredSources';
import type { MangaSource, SourceSearchResult, SourceType } from './types';

export * from './types';
export { originMangaSource } from './originmanga';
export { mangaDexSource } from './mangadex';
export { crunchyScanSource } from './crunchyscan';
export { comickSource } from './comick';
export { comickSourceApiSource } from '../comicksource/source';
export { stripstreamLibrarianSource } from '../stripstream/source';
export { suwayomiSource } from '../suwayomi/source';
export { mangaFireSource } from './mangafire';
export { asuraScansSource } from './asurascans';
export { mangaPillSource } from './mangapill';
export { sushiScanSource } from './sushiscan';
export { mangaKatanaSource } from './mangakatana';
export { mangaReadSource, scanVfSource } from './extractorSource';
export { mangasOriginesSource } from '../mangasorigines/source';
export { scantradSource } from '../scantrad/source';

export const sources: Record<string, MangaSource> = {
  mangadex: mangaDexSource,
  originmanga: originMangaSource,
  crunchyscan: crunchyScanSource,
  comick: comickSource,
  comicksource: comickSourceApiSource,
  stripstream: stripstreamLibrarianSource,
  suwayomi: suwayomiSource,
  mangafire: mangaFireSource,
  asurascans: asuraScansSource,
  mangapill: mangaPillSource,
  sushiscan: sushiScanSource,
  mangakatana: mangaKatanaSource,
  mangaread: mangaReadSource,
  scanvf: scanVfSource,
  mangasorigines: mangasOriginesSource,
  scantrad: scantradSource,
};

export const sourceList: MangaSource[] = [
  mangaDexSource,
  originMangaSource,
  comickSource,
  comickSourceApiSource,
  stripstreamLibrarianSource,
  suwayomiSource,
  crunchyScanSource,
  mangaFireSource,
  asuraScansSource,
  mangaPillSource,
  sushiScanSource,
  mangaKatanaSource,
  mangaReadSource,
  scanVfSource,
  mangasOriginesSource,
  scantradSource,
].filter((source) => !isRetiredSource(source.id));

export function getSource(sourceId: SourceType | string): MangaSource | undefined {
  return sources[sourceId];
}

/** A source we know and still ask for works. */
export function isActiveSource(sourceId: string): sourceId is SourceType {
  return sourceId in sources && !isRetiredSource(sourceId);
}

export async function searchAllSources(
  query: string,
  page = 1,
  selectedSources?: SourceType[],
): Promise<SourceSearchResult[]> {
  const activeSources = selectedSources?.length
    ? sourceList.filter((s) => selectedSources.includes(s.id))
    : sourceList;

  const results = await Promise.allSettled(
    activeSources.map((source) => source.search(query, page)),
  );

  return results.flatMap((res) => (res.status === 'fulfilled' ? res.value : []));
}
