/**
 * Choix du titre WEBTOON officiel qui correspond à une fiche Manga Wave.
 * Pur et sans dépendance, pour être testé avec node --test.
 */

export type WebtoonSearchHit = {
  id: string;
  title: string;
  url: string;
  coverImage?: string;
  latestChapter?: number;
  lastUpdated?: string;
};

export type WebtoonEpisode = {
  id: string;
  number: number;
  title?: string;
  url: string;
  lastUpdated?: string;
};

const WEBTOON_HOSTS = new Set(['www.webtoons.com', 'webtoons.com', 'm.webtoons.com']);

export function isOfficialWebtoonUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && WEBTOON_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

export function normalizeWebtoonTitle(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Renvoie le résultat dont le titre est exactement l'un des titres de la fiche
 * (titre principal ou alias), après normalisation. Aucun rapprochement flou :
 * mieux vaut ne rien afficher que renvoyer vers une autre œuvre.
 */
export function pickOfficialWebtoonMatch(
  titles: readonly string[],
  hits: readonly WebtoonSearchHit[],
): WebtoonSearchHit | null {
  const wanted = new Set(titles.map(normalizeWebtoonTitle).filter(Boolean));
  if (wanted.size === 0) return null;
  return hits.find((hit) => isOfficialWebtoonUrl(hit.url) && wanted.has(normalizeWebtoonTitle(hit.title))) ?? null;
}

/** Épisodes du plus récent au plus ancien, limités aux liens webtoons.com. */
export function latestWebtoonEpisodes(episodes: readonly WebtoonEpisode[], limit = 10): WebtoonEpisode[] {
  return episodes
    .filter((episode) => isOfficialWebtoonUrl(episode.url) && Number.isFinite(episode.number))
    .sort((a, b) => b.number - a.number)
    .slice(0, limit);
}
