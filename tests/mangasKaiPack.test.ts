import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildGenreFacets,
  buildTopMicroGenreFacets,
  buildTypeFacets,
} from '../src/domain/catalogueFacets.ts';
import {
  buildDailySynopsisQuiz,
  buildGameShareText,
  computeCoverBlurScore,
  computeDailyStreak,
  evaluateCoverGuess,
  getCoverBlurPx,
  redactTitleFromSynopsis,
  selectDailyCoverWork,
  utcDayKey,
} from '../src/domain/dailyGames.ts';
import { sortFeatureIdeas, validateIdeaInput, type FeatureIdea } from '../src/domain/featureIdeas.ts';

const read = (relativePath: string) => fs.readFileSync(new URL(`../${relativePath}`, import.meta.url), 'utf8');

test('catalogueFacets counts genres, micro-genres and types deterministically without double counting', () => {
  const works = [
    { manga_type: 'manhwa', genre: ['Action', 'Action', 'Murim', 'Fantasy'] },
    { manga_type: 'manhwa', genre: ['Action', 'Isekai'] },
    { manga_type: 'manga', genre: ['Romance', 'Fantasy'] },
    { manga_type: 'manhua', genre: ['Murim', 'Comedy'] },
  ];

  const genres = buildGenreFacets(works);
  assert.equal(genres[0].genre, 'Action');
  assert.equal(genres[0].count, 2);
  assert.equal(genres.find((g) => g.genre === 'Murim')?.count, 2);

  const micro = buildTopMicroGenreFacets(works, 4);
  assert.deepEqual(
    micro.map((m) => m.genre),
    ['Action', 'Fantasy', 'Isekai', 'Romance'],
  );

  const types = buildTypeFacets(works);
  assert.deepEqual(types, [
    { type: 'manga', label: 'Manga', count: 1 },
    { type: 'manhwa', label: 'Manhwa', count: 2 },
    { type: 'manhua', label: 'Manhua', count: 1 },
  ]);
});

test('dailyGames selects deterministic safe daily cover, scores attempts and computes streaks', () => {
  const works = [
    { id: 1, title: 'Solo Leveling', aliases: ['Na Honjaman Level Up'], cover_image: 'https://example.com/1.jpg', description: 'Dans un monde envahi par les portails, Solo Leveling suit un chasseur très faible.', content_rating: 'safe', genre: ['Action'] },
    { id: 2, title: 'Adult Only', cover_image: 'https://example.com/2.jpg', content_rating: 'erotica', description: 'Contenu adulte qui doit rester filtré dans les mini-jeux.' },
    { id: 3, title: 'Tower of God', cover_image: 'https://example.com/3.jpg', content_rating: 'safe', description: 'Grimper la tour mystérieuse pour retrouver Rachel au sommet de Tower of God.', genre: ['Fantasy'] },
    { id: 4, title: 'Berserk', cover_image: 'https://example.com/4.jpg', content_rating: 'safe', description: 'Un mercenaire solitaire affronte des démons et son destin tragique dans un univers sombre.', genre: ['Action'] },
    { id: 5, title: 'Vinland Saga', cover_image: 'https://example.com/5.jpg', content_rating: 'safe', description: 'Le jeune Thorfinn grandit parmi les Vikings en quête de vengeance puis de paix.', genre: ['Historical'] },
  ];

  const day = utcDayKey(new Date('2026-12-26T10:00:00Z'));
  assert.equal(day, '2026-12-26');
  const firstPick = selectDailyCoverWork(works, day);
  const secondPick = selectDailyCoverWork([...works].reverse(), day);
  assert.ok(firstPick);
  assert.equal(firstPick?.id, secondPick?.id);
  assert.notEqual(firstPick?.id, 2);

  assert.equal(getCoverBlurPx(0, false), 26);
  assert.equal(getCoverBlurPx(4, false), 0);
  assert.equal(getCoverBlurPx(1, true), 0);

  assert.equal(evaluateCoverGuess('na honjaman level up!', works[0]), true);
  assert.equal(evaluateCoverGuess('Wrong Title', works[0]), false);
  assert.equal(computeCoverBlurScore(true, 1), 500);
  assert.equal(computeCoverBlurScore(true, 3), 320);
  assert.equal(computeCoverBlurScore(false, 5), 0);

  const redacted = redactTitleFromSynopsis(works[0].description || '', works[0].title, works[0].aliases);
  assert.doesNotMatch(redacted, /Solo Leveling/i);
  assert.match(redacted, /███/);

  const quiz = buildDailySynopsisQuiz(works, day, 4);
  assert.equal(quiz.length, 4);
  for (const question of quiz) {
    assert.equal(question.options.length, 4);
    assert.ok(question.options.some((opt) => opt.id === question.correctOptionId));
    assert.ok(!question.options.some((opt) => opt.id === 2));
  }

  assert.equal(computeDailyStreak(['2026-12-24', '2026-12-25', '2026-12-26'], '2026-12-26'), 3);
  assert.equal(computeDailyStreak(['2026-12-24', '2026-12-25'], '2026-12-26'), 2);
  assert.equal(computeDailyStreak(['2026-12-20'], '2026-12-26'), 0);

  const share = buildGameShareText({
    dayKey: day,
    mode: 'cover_blur',
    won: true,
    attempts: 2,
    maxAttempts: 5,
    score: 410,
  });
  assert.match(share, /2\/5/);
  assert.match(share, /410 pts/);
  assert.match(share, /🟥🟩/);
});

test('featureIdeas validates safe URLs and sorts by votes, recency and shipped status', () => {
  assert.equal(validateIdeaInput({ category: 'feature', title: 'ok' }).valid, false);
  assert.equal(
    validateIdeaInput({ category: 'source', title: 'Mauvais lien', referenceUrl: 'javascript:alert(1)' }).valid,
    false,
  );
  const valid = validateIdeaInput({
    category: 'series',
    title: 'Ajouter Kagurabachi VF',
    description: 'Très demandé par le cercle.',
    referenceUrl: 'https://mangadex.org/title/test',
  });
  assert.equal(valid.valid, true);

  const ideas: FeatureIdea[] = [
    { id: '1', userId: 'u1', authorLabel: 'a', category: 'feature', title: 'Idée A', description: null, referenceUrl: null, status: 'proposed', votesCount: 2, hasVoted: false, createdAt: '2026-12-20T10:00:00Z' },
    { id: '2', userId: 'u2', authorLabel: 'b', category: 'series', title: 'Idée B', description: null, referenceUrl: null, status: 'shipped', votesCount: 5, hasVoted: true, createdAt: '2026-12-19T10:00:00Z' },
    { id: '3', userId: 'u3', authorLabel: 'c', category: 'feature', title: 'Idée C', description: null, referenceUrl: null, status: 'planned', votesCount: 1, hasVoted: false, createdAt: '2026-12-25T10:00:00Z' },
  ];

  assert.deepEqual(sortFeatureIdeas(ideas, 'votes').map((i) => i.id), ['2', '1', '3']);
  assert.deepEqual(sortFeatureIdeas(ideas, 'recent').map((i) => i.id), ['3', '1', '2']);
  assert.deepEqual(sortFeatureIdeas(ideas, 'shipped').map((i) => i.id), ['2']);
  assert.deepEqual(sortFeatureIdeas(ideas, 'votes', 'feature').map((i) => i.id), ['1', '3']);
});

test('App and Header wire /espace, /jouer and /idees while preserving existing contracts', () => {
  const app = read('src/App.tsx');
  assert.match(app, /path="\/espace" element=\{<Espace \/>\}/);
  assert.match(app, /path="\/jouer" element=\{<Jouer \/>\}/);
  assert.match(app, /path="\/idees" element=\{<Idees \/>\}/);

  const header = read('src/components/Header.tsx');
  assert.match(header, /to: '\/jouer'/);
  assert.match(header, /to: '\/idees'/);
  assert.match(header, /to="\/espace"/);
  assert.match(header, /\{ label: 'Collections', to: '\/collections'/);
});
