import { asuraScansExtractor } from './asurascans.js';
import { comickExtractor } from './comick.js';
import { crunchyScanExtractor } from './crunchyscan.js';
import { mangaDexExtractor } from './mangadex.js';
import { mangaFireExtractor } from './mangafire.js';
import { mangaKatanaExtractor } from './mangakatana.js';
import { mangaPillExtractor } from './mangapill.js';
import { mangaReadExtractor } from './mangaread.js';
import { originMangaExtractor } from './originmanga.js';
import { scanVfExtractor } from './scanvf.js';
import { sushiScanExtractor } from './sushiscan.js';
import type { SourceExtractor } from '../lib/extractor-types.js';
import { mangasoriginesExtractor } from './mangasorigines-extractor.js';
import { scantradExtractor } from './scantrad-extractor.js';
import { comickSourceApiExtractor } from './comick-source-api.js';
import { stripstreamLibrarianExtractor } from './stripstream-librarian.js';
import { suwayomiExtensionExtractors, suwayomiExtractor } from './suwayomi.js';

export const extractors: Record<string, SourceExtractor> = {
  mangadex: mangaDexExtractor,
  comick: comickExtractor,
  comicksource: comickSourceApiExtractor,
  stripstream: stripstreamLibrarianExtractor,
  suwayomi: suwayomiExtractor,
  ...suwayomiExtensionExtractors,
  originmanga: originMangaExtractor,
  crunchyscan: crunchyScanExtractor,
  mangafire: mangaFireExtractor,
  asurascans: asuraScansExtractor,
  mangapill: mangaPillExtractor,
  sushiscan: sushiScanExtractor,
  mangakatana: mangaKatanaExtractor,
  mangaread: mangaReadExtractor,
  scanvf: scanVfExtractor,
  mangasorigines: mangasoriginesExtractor,
  scantrad: scantradExtractor,
};

export function getExtractor(sourceId: string): SourceExtractor | null {
  return extractors[sourceId] || null;
}
