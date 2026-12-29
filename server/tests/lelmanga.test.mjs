import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCards, parseStatus } from '../dist/sources/crunchyscan.js';

const card = (kind, slug, title) => `<div class="bsx"><a href="https://www.lelmanga.com/${kind}/${slug}" title="${title}"><img src="https://i0.wp.com/${slug}.webp"></a></div>`;

test('LelManga search keeps manga, manhwa and manhua, each under its own slug', () => {
  const html = card('manga', 'dandadan', 'Dandadan') + card('manhwa', 'infinite-mage', 'Infinite Mage')
    + card('manhua', 'demonic-emperor', 'Demonic Emperor') + card('genres', 'action', 'Action');
  assert.deepEqual(parseCards(html).map((item) => item.id), ['dandadan', 'infinite-mage', 'demonic-emperor']);
});

test('LelManga status is read in French', () => {
  const status = (label) => parseStatus(`<div class="imptdt"> Statut <i>${label}</i> </div>`);
  assert.equal(status('Terminé'), 'completed');
  assert.equal(status('En cours'), 'ongoing');
  assert.equal(status('En pause'), 'hiatus');
  assert.equal(parseStatus('<p>Status Completed</p>'), 'ongoing');
});
