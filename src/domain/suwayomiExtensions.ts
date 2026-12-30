/**
 * Suwayomi extensions offered under their own name. Their settings are in
 * server/src/sources/suwayomi-extensions.ts: a test keeps both lists alike.
 */
export const SUWAYOMI_EXTENSION_SITES = [
  { id: 'rimuscans', name: 'Rimu Scans', baseUrl: 'https://rimucomics.com' },
  { id: 'animesama', name: 'AnimeSama', baseUrl: 'https://anime-sama.tv' },
  { id: 'lelscanvf', name: 'Lelscan-VF', baseUrl: 'https://www.lelscanfr.com' },
  { id: 'manganova', name: 'MangaNova', baseUrl: 'https://www.manga-nova.com' },
  { id: 'furyosquad', name: 'FuryoSquad', baseUrl: 'https://www.furyosociety.com' },
  { id: 'japscan', name: 'Japscan', baseUrl: '' },
  { id: 'blossomscans', name: 'Blossom Scans', baseUrl: '' },
  { id: 'phenixscans', name: 'Phenix Scans', baseUrl: '' },
  { id: 'frmanga', name: 'FR Manga', baseUrl: '' },
] as const;

export type SuwayomiExtensionId = (typeof SUWAYOMI_EXTENSION_SITES)[number]['id'];

export const SUWAYOMI_EXTENSION_IDS: readonly SuwayomiExtensionId[] = SUWAYOMI_EXTENSION_SITES.map(({ id }) => id);
