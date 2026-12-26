import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readerAlias } from '../src/domain/readerAlias.ts';

test('a member keeps one neutral alias', () => {
  const id = '3f2b8c1e-0000-4000-8000-000000000001';
  assert.match(readerAlias(id), /^Lecteur \d{4}$/);
  // Same value as reader_alias() in the V4.8 script.
  assert.equal(readerAlias(id), 'Lecteur 3519');
  assert.notEqual(readerAlias(id), readerAlias('3f2b8c1e-0000-4000-8000-000000000002'));
});

test('shared pages never publish part of an e-mail', () => {
  for (const page of ['pages/Jouer', 'pages/Idees', 'pages/Clubs', 'components/FriendsReviewsSection']) {
    const source = fs.readFileSync(new URL(`../src/${page}.tsx`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /\.email/);
    assert.match(source, /readerAlias\(user\.id\)/);
  }
});
