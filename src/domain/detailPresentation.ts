/**
 * Clean-ups for text that sources hand us as-is, so the detail page reads
 * like an edited page rather than a raw import.
 */

/**
 * Turns a source synopsis into plain reading text: keeps link labels without
 * their addresses, drops Markdown markers, and cuts the scanlation notes that
 * sources append after a "---" separator.
 */
export const cleanSynopsis = (value: string | null | undefined): string => {
  if (!value) return '';
  const [main] = value.split(/\n\s*-{3,}\s*(?:\n|$)/);
  return main
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\((?:https?:\/\/|\/)[^)]*\)/g, '$1')
    .replace(/\*\*|__/g, '')
    .replace(/(^|\s)[*_](\S[^*_]*\S|\S)[*_](?=\s|[.,;:!?]|$)/g, '$1$2')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};

// Latin (with accents), Japanese and Korean, which French readers can use to
// recognise a title; other scripts are left out of the short alias line.
const READABLE_ALIAS = /^[\p{Script=Latin}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}\p{Script=Hangul}\p{Script=Common}\p{Script=Inherited}]+$/u;

export const readableAliases = (aliases: string[], max = 4): string[] => {
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const alias of aliases) {
    const value = alias.trim();
    const key = value.toLocaleLowerCase('fr');
    if (!value || seen.has(key) || !READABLE_ALIAS.test(value)) continue;
    seen.add(key);
    kept.push(value);
    if (kept.length >= max) break;
  }
  return kept;
};

const CONTENT_RATING_LABELS: Record<string, string> = {
  safe: 'Tout public',
  suggestive: 'Suggestif',
  erotica: 'Érotique',
  pornographic: 'Adulte',
};

export const contentRatingLabel = (value: string | null | undefined): string | null => {
  if (!value) return null;
  return CONTENT_RATING_LABELS[value.toLowerCase()] ?? value;
};

const FRENCH_MONTHS: Record<string, number> = {
  janvier: 0, fevrier: 1, mars: 2, avril: 3, mai: 4, juin: 5, juillet: 6,
  aout: 7, septembre: 8, octobre: 9, novembre: 10, decembre: 11,
};

const stripAccents = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/**
 * Parses the dates sources print: ISO strings, and French month names in
 * either order ("17 décembre 2026" or "décembre 17, 2026"). Null otherwise.
 */
export const parseSourceDate = (value: string | null | undefined): Date | null => {
  if (!value) return null;
  const text = stripAccents(value.trim().toLowerCase());
  const monthFirst = text.match(/^([a-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/);
  const dayFirst = text.match(/^(\d{1,2})\s+([a-z]+)\.?\s+(\d{4})$/);
  const parts = monthFirst ? { month: monthFirst[1], day: monthFirst[2], year: monthFirst[3] }
    : dayFirst ? { month: dayFirst[2], day: dayFirst[1], year: dayFirst[3] } : null;
  if (parts && parts.month in FRENCH_MONTHS) {
    return new Date(Number(parts.year), FRENCH_MONTHS[parts.month], Number(parts.day));
  }
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time);
};
