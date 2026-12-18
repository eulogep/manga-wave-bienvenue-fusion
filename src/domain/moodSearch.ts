export type ParsedMoodIntent = {
  genres: string[];
  status: 'completed' | 'ongoing' | null;
  type: 'manga' | 'manhwa' | 'manhua' | null;
  keywords: string[];
  isNaturalLanguage: boolean;
};

const GENRE_KEYWORDS: Array<{ pattern: RegExp; genre: string }> = [
  { pattern: /\b(sombre|dark|noir|psychologique|psycho|seinen|anti[- ]?h[ée]ros)\b/i, genre: 'Psychological' },
  { pattern: /\b(horreur|horror|effrayant|gore|thriller)\b/i, genre: 'Horror' },
  { pattern: /\b(action|combat|baston|shonen|sh[ōo]nen)\b/i, genre: 'Action' },
  { pattern: /\b(romance|amour|romantique|shojo|sh[ōo]jo)\b/i, genre: 'Romance' },
  { pattern: /\b(fantaisie|fantasy|magie|dragon|m[ée]di[ée]val)\b/i, genre: 'Fantasy' },
  { pattern: /\b(isekai|r[ée]incarn|autre monde|portail)\b/i, genre: 'Isekai' },
  { pattern: /\b(com[ée]die|dr[ôo]le|humour|fun|comedy)\b/i, genre: 'Comedy' },
  { pattern: /\b(drame|drama|[ée]mouvant|triste|tragique)\b/i, genre: 'Drama' },
  { pattern: /\b(tranche de vie|slice of life|calme|cosy|cozy|chill)\b/i, genre: 'Slice of Life' },
  { pattern: /\b(sci[- ]?fi|science[- ]?fiction|cyberpunk|futur|espace)\b/i, genre: 'Sci-Fi' },
  { pattern: /\b(aventure|adventure|voyage|qu[êe]te)\b/i, genre: 'Adventure' },
  { pattern: /\b(sport|sports|foot|basket|volley|boxe)\b/i, genre: 'Sports' },
  { pattern: /\b(myst[èe]re|mystery|enqu[êe]te|detective)\b/i, genre: 'Mystery' },
];

export function parseMoodQuery(rawQuery: string): ParsedMoodIntent {
  const query = rawQuery
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  const genres = new Set<string>();
  for (const rule of GENRE_KEYWORDS) {
    if (rule.pattern.test(query)) genres.add(rule.genre);
  }

  let status: ParsedMoodIntent['status'] = null;
  if (/\b(termines?|finis?|complets?|completed)\b/i.test(query)) {
    status = 'completed';
  } else if (/\b(en cours|ongoing|actuel)\b/i.test(query)) {
    status = 'ongoing';
  }

  let type: ParsedMoodIntent['type'] = null;
  if (/\b(manhwa|webtoon|coreen)\b/i.test(query)) type = 'manhwa';
  else if (/\b(manhua|chinois)\b/i.test(query)) type = 'manhua';
  else if (/\b(manga|japonais)\b/i.test(query)) type = 'manga';

  const stopWords = new Set(['un', 'une', 'des', 'le', 'la', 'les', 'de', 'du', 'avec', 'sans', 'pour', 'qui', 'que', 'et', 'ou', 'en', 'sur', 'dans']);
  const keywords = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3 && !stopWords.has(token));

  const isNaturalLanguage = query.split(/\s+/).length >= 3 && (genres.size > 0 || status !== null || type !== null);

  return {
    genres: [...genres],
    status,
    type,
    keywords,
    isNaturalLanguage,
  };
}

export function rankWorksByMood<T extends {
  title: string;
  description?: string | null;
  genre?: string[] | null;
  status?: string | null;
  manga_type?: string | null;
}>(works: T[], rawQuery: string, limit = 12): Array<{ work: T; score: number; matchedGenres: string[] }> {
  const intent = parseMoodQuery(rawQuery);
  if (!intent.isNaturalLanguage) return [];

  const scored: Array<{ work: T; score: number; matchedGenres: string[] }> = [];
  for (const work of works) {
    let score = 0;
    const workGenres = (work.genre || []).map((g) => g.toLowerCase());
    const matchedGenres: string[] = [];

    for (const targetGenre of intent.genres) {
      if (workGenres.includes(targetGenre.toLowerCase())) {
        score += 30;
        matchedGenres.push(targetGenre);
      }
    }
    if (intent.status && work.status?.toLowerCase() === intent.status) score += 20;
    if (intent.type && work.manga_type?.toLowerCase() === intent.type) score += 15;

    const haystack = `${work.title} ${work.description || ''}`
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    for (const kw of intent.keywords) {
      if (haystack.includes(kw)) score += 6;
    }

    if (score >= 20) {
      scored.push({ work, score, matchedGenres });
    }
  }

  return scored
    .sort((left, right) => right.score - left.score)
    .slice(0, limit);
}
