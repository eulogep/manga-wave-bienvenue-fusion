import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { isChristmasSeason, preferenceFor, resolveAmbientTheme } from '../src/domain/seasonalTheme.ts';

const read = (relativePath: string) => fs.readFileSync(new URL(`../${relativePath}`, import.meta.url), 'utf8');

test('AmbientBackground mounts globally in App, skips reader routes, and honors reduced motion', () => {
  const app = read('src/App.tsx');
  assert.match(app, /import AmbientBackground from ['"]@\/components\/motion\/AmbientBackground['"]/);
  assert.match(app, /<AmbientBackground \/>/);

  const component = read('src/components/motion/AmbientBackground.tsx');
  assert.match(component, /pathname\.startsWith\('\/read\/'\)/);
  assert.match(component, /useAmbientMotion\(\)/);
  assert.match(component, /useAmbientTheme\(\)/);
  assert.match(component, /data-theme=\{theme\}/);
  assert.match(component, /mw-snow-flake/);
  assert.match(component, /aria-hidden="true"/);

  const css = read('src/components/motion/AmbientBackground.css');
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /\[data-moving='false'\]/);
  assert.match(css, /\.mw-snow-flake/);
  assert.match(css, /animation-play-state: paused !important/);
});

test('seasonalTheme activates Christmas ambience from December 1 through January 6', () => {
  assert.equal(isChristmasSeason(new Date('2026-12-01T12:00:00Z')), true);
  assert.equal(isChristmasSeason(new Date('2026-12-25T12:00:00Z')), true);
  assert.equal(isChristmasSeason(new Date('2026-12-26T12:00:00Z')), true);
  assert.equal(isChristmasSeason(new Date('2027-01-06T12:00:00Z')), true);

  assert.equal(isChristmasSeason(new Date('2027-01-07T12:00:00Z')), false);
  assert.equal(isChristmasSeason(new Date('2026-07-14T12:00:00Z')), false);
  assert.equal(isChristmasSeason(new Date('2026-11-30T12:00:00Z')), false);

  assert.equal(resolveAmbientTheme('auto', new Date('2026-12-26T12:00:00Z')), 'christmas');
  assert.equal(resolveAmbientTheme('auto', new Date('2026-07-14T12:00:00Z')), 'default');
  assert.equal(resolveAmbientTheme('christmas', new Date('2026-07-14T12:00:00Z')), 'christmas');
  assert.equal(resolveAmbientTheme('default', new Date('2026-12-26T12:00:00Z')), 'default');
});

test('turning Christmas off then on again in December does not keep it all year', () => {
  const december = new Date('2026-12-26T12:00:00Z');
  const july = new Date('2027-07-14T12:00:00Z');
  assert.equal(preferenceFor('default', december), 'default');
  assert.equal(resolveAmbientTheme(preferenceFor('christmas', december), july), 'default');
  assert.equal(preferenceFor('christmas', july), 'christmas');
});
