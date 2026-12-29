import test from 'node:test';
import assert from 'node:assert/strict';
import { addPoint, cleanWords, emptyPanel, isBlank, penWeight, readPanel, savePanel } from '../src/domain/firstPanel.ts';

test('a panel survives being saved and read again', () => {
  const panel = { ...emptyPanel(), paper: 'bleu' as const, words: 'Lire dehors', strokes: [{ ink: 'encre' as const, width: 8, points: [1, 2, 50, 30, 40, 60] }] };
  assert.deepEqual(readPanel(savePanel(panel)), panel);
});

test('damaged storage never breaks the page', () => {
  for (const raw of [null, '', '{', '[]', 'null', '{"v":2,"strokes":[]}', '{"v":1}']) assert.equal(readPanel(raw), null);
  const read = readPanel('{"v":1,"paper":"noir","words":5,"strokes":[null,{"ink":"or","width":3,"points":[1,2,3]},{"ink":"encre","width":900,"points":[1,2,3]},{"ink":"encre","width":3,"points":[1,2]},{"ink":"blanc","width":3,"points":[1,2,3]}]}');
  assert.equal(read?.paper, 'rose'); assert.equal(read?.words, ''); assert.equal(read?.strokes.length, 1);
});

test('the pen stays on the panel, skips tiny moves and eases its weight', () => {
  const points: number[] = [];
  assert.equal(addPoint(points, 10, 10, 100), true);
  assert.equal(addPoint(points, 11, 10, 0), false);
  addPoint(points, -50, 5000, 0);
  assert.deepEqual(points, [10, 10, 100, 0, 1000, 70]);
  assert.ok(penWeight(null, 200, 10) < penWeight(null, 5, 10));
  assert.equal(penWeight(1, 0, 1), 100);
});

test('a panel is blank until something is inked or written', () => {
  assert.equal(isBlank(emptyPanel()), true);
  assert.equal(isBlank({ ...emptyPanel(), words: '  ' }), true);
  assert.equal(isBlank({ ...emptyPanel(), auto: true }), false);
  assert.equal(cleanWords('a  b\n' + '🐑'.repeat(60)).length <= 80, true);
});
