/**
 * The emotion a title promises, expressed the way manga does it: a tinted paper,
 * an animated effect, and a sound word. Readers recognise the katakana;
 * newcomers get the gloss.
 */
export type MoodKey = 'choc' | 'coeur' | 'frisson' | 'merveille' | 'rire' | 'calme';
export type MangaMood = { key: MoodKey; kana: string; romaji: string; gloss: string; paper: string };

export const MOODS: Record<MoodKey, MangaMood> = {
  choc: { key: 'choc', kana: 'ドドド', romaji: 'do-do-do', gloss: 'ça charge, ça tremble', paper: '#ffd95c' },
  coeur: { key: 'coeur', kana: 'ドキドキ', romaji: 'doki-doki', gloss: 'le cœur qui s’emballe', paper: '#ffb7c5' },
  frisson: { key: 'frisson', kana: 'ゾクゾク', romaji: 'zoku-zoku', gloss: 'le frisson dans le dos', paper: '#c9b8ee' },
  merveille: { key: 'merveille', kana: 'キラキラ', romaji: 'kira-kira', gloss: 'tout se met à scintiller', paper: '#a5d3f2' },
  rire: { key: 'rire', kana: 'ワハハ', romaji: 'wa-ha-ha', gloss: 'le fou rire', paper: '#f7f5f2' },
  calme: { key: 'calme', kana: 'ポカポカ', romaji: 'poka-poka', gloss: 'une douce chaleur', paper: '#a9dfb8' },
};

const GENRE_MOOD: Record<string, MoodKey> = {
  Action: 'choc', Sports: 'choc', Superhero: 'choc', Mecha: 'choc', Wuxia: 'choc', Adventure: 'choc',
  Romance: 'coeur', "Girls' Love": 'coeur', "Boys' Love": 'coeur', Drama: 'coeur', Harem: 'coeur',
  Horror: 'frisson', Thriller: 'frisson', Mystery: 'frisson', Psychological: 'frisson', Crime: 'frisson', Tragedy: 'frisson',
  Fantasy: 'merveille', Isekai: 'merveille', 'Sci-Fi': 'merveille', 'Magical Girls': 'merveille',
  Comedy: 'rire',
  'Slice of Life': 'calme', 'School Life': 'calme', Historical: 'calme', Medical: 'calme',
};

/** Horror is never played for laughs: it wins wherever it is listed. Otherwise the first known genre leads. */
export function moodForGenres(genres: readonly string[] | null | undefined): MangaMood {
  const list = genres || [];
  if (list.includes('Horror')) return MOODS.frisson;
  const first = list.find((genre) => GENRE_MOOD[genre]);
  return first ? MOODS[GENRE_MOOD[first]] : MOODS.merveille;
}

/** Keep the lead item, then prefer the mood shown least so far. Ties keep the incoming order. */
export function pickVariedMoods<T extends { work: { genre: string[] } }>(items: readonly T[], limit: number): T[] {
  const pool = items.map((item) => ({ item, mood: moodForGenres(item.work.genre).key }));
  const used = new Map<MoodKey, number>();
  const picked: T[] = [];
  let previous: MoodKey | null = null;
  while (picked.length < limit && pool.length) {
    let best = 0;
    const cost = (mood: MoodKey) => (used.get(mood) || 0) + (mood === previous ? 0.5 : 0);
    for (let i = 1; picked.length > 0 && i < pool.length; i += 1) {
      if (cost(pool[i].mood) < cost(pool[best].mood)) best = i;
    }
    const [next] = pool.splice(best, 1);
    used.set(next.mood, (used.get(next.mood) || 0) + 1);
    previous = next.mood;
    picked.push(next.item);
  }
  return picked;
}

const TYPE_GLOSS: Record<string, string> = { manga: 'Manga (BD japonaise)', manhwa: 'Manhwa (BD coréenne)', manhua: 'Manhua (BD chinoise)' };
export const typeGloss = (type: string | null | undefined) => (type ? TYPE_GLOSS[type] || type : null);

/** The opening of the synopsis, stopped early enough to leave the question open. */
export function synopsisHook(description: string | null | undefined, max = 170): { text: string; lang: 'fr' | 'en' | null } | null {
  const clean = (description || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\((?:Source|Fuente)\s*:[^)]*\)/gi, ' ')
    .replace(/[*_]{1,3}|-{3,}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length < 20) return null;
  const count = (pattern: RegExp) => (clean.toLowerCase().match(pattern) || []).length;
  const fr = count(/(?<![\p{L}])(le|la|les|des|une|est|dans|qui|pour|avec|son|sa|du)(?![\p{L}])/gu);
  const en = count(/(?<![\p{L}])(the|and|of|is|in|who|with|his|her|that|to|was)(?![\p{L}])/gu);
  const lang = fr === en ? null : fr > en ? 'fr' : 'en';
  if (clean.length <= max) return { text: clean, lang };
  const cut = clean.slice(0, max);
  return { text: `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 1)).replace(/[\s.,;:!?…–-]+$/, '')}…`, lang };
}
