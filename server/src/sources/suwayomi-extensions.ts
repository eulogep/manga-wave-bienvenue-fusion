/**
 * Suwayomi extensions the site knows by name. Each one is a source of its own: a work can be
 * linked to several of them, and one that breaks is paused without stopping the others.
 *
 * `extensionId` is derived from the extension's name and language: it is the same on every server.
 */
export type SuwayomiExtension = { id: string; name: string; extensionId: string };

export const SUWAYOMI_EXTENSIONS: readonly SuwayomiExtension[] = [
  { id: 'rimuscans', name: 'Rimu Scans', extensionId: '203984087587807085' },
  { id: 'animesama', name: 'AnimeSama', extensionId: '5104384223103778991' },
  { id: 'lelscanvf', name: 'Lelscan-VF', extensionId: '4874205281198767614' },
  { id: 'manganova', name: 'MangaNova', extensionId: '514127183927359583' },
  { id: 'furyosquad', name: 'FuryoSquad', extensionId: '267710359229814456' },
  { id: 'japscan', name: 'Japscan', extensionId: '11' },
  { id: 'blossomscans', name: 'Blossom Scans', extensionId: '5819845963401393451' },
  { id: 'phenixscans', name: 'Phenix Scans', extensionId: '3854605086026361521' },
  { id: 'frmanga', name: 'FR Manga', extensionId: '6246540622722483868' },
];

/** Same site as our own "mangasorigines" source, which reads it without Suwayomi. */
const MANGAS_KAI_EXTENSION_ID = '4803238581797687746';

/**
 * Suwayomi numbers works and chapters as it meets them, so its numbers mean something else on
 * another server or after a reinstallation. We keep the address used by the extension instead.
 */
export const encodeKey = (address: string): string => Buffer.from(address, 'utf8').toString('base64url');

export function decodeKey(key: string): string {
  const address = /^[A-Za-z0-9_-]+$/.test(key) ? Buffer.from(key, 'base64url').toString('utf8') : '';
  if (!address || encodeKey(address) !== key) throw new Error('Identifiant d’extension invalide.');
  return address;
}

/** Where a work found by an extension opens on the site, or null for an extension without a name here. */
export function namedWork(extensionId: string, address: string | null | undefined): { sourceId: string; id: string } | null {
  if (!address) return null;
  if (extensionId === MANGAS_KAI_EXTENSION_ID) {
    const slug = address.split('/').filter(Boolean).at(-1);
    return slug ? { sourceId: 'mangasorigines', id: slug } : null;
  }
  const extension = SUWAYOMI_EXTENSIONS.find((entry) => entry.extensionId === extensionId);
  return extension ? { sourceId: extension.id, id: encodeKey(address) } : null;
}

/** Words to look a work up again on its site when this server has never met it. */
export function wordsFromAddress(address: string): string {
  const last = address.split(/[?#]/)[0].split('/').filter(Boolean).at(-1) || '';
  let plain = last;
  try { plain = decodeURIComponent(last); } catch { /* A stray "%" is part of the title. */ }
  return plain.replace(/[-_]+/g, ' ').trim();
}
