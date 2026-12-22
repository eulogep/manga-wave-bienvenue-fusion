import { MOODS, type MoodKey } from './mangaMood.ts';

/** The sound words manga readers know by sight, with a plain meaning for everyone else. */
export type SoundWord = { key: string; kana: string; romaji: string; gloss: string; mood: MoodKey };

export const SOUND_WORDS: readonly SoundWord[] = [
  ...Object.values(MOODS).map(({ key, kana, romaji, gloss }) => ({ key, kana, romaji, gloss, mood: key })),
  { key: 'menace', kana: 'ゴゴゴ', romaji: 'go-go-go', gloss: 'une menace qui gronde', mood: 'choc' },
  { key: 'impact', kana: 'バン', romaji: 'ban', gloss: 'un coup, une entrée fracassante', mood: 'choc' },
  { key: 'silence', kana: 'シーン', romaji: 'shiin', gloss: 'le silence, quand plus personne ne parle', mood: 'calme' },
  { key: 'rumeur', kana: 'ザワザワ', romaji: 'zawa-zawa', gloss: 'la foule murmure, le malaise monte', mood: 'frisson' },
  { key: 'stupeur', kana: 'ガーン', romaji: 'gaan', gloss: 'la mauvaise nouvelle qui assomme', mood: 'frisson' },
  { key: 'sourire', kana: 'ニヤニヤ', romaji: 'niya-niya', gloss: 'le petit sourire en coin', mood: 'rire' },
];

export const findSoundWord = (key: string) => SOUND_WORDS.find((word) => word.key === key) || null;
