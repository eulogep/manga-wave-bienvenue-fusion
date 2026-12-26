import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (relativePath: string) => fs.readFileSync(new URL(`../${relativePath}`, import.meta.url), 'utf8');

test('AmbientBackground mounts globally in App, skips reader routes, and honors reduced motion', () => {
  const app = read('src/App.tsx');
  assert.match(app, /import AmbientBackground from ['"]@\/components\/motion\/AmbientBackground['"]/);
  assert.match(app, /<AmbientBackground \/>/);

  const component = read('src/components/motion/AmbientBackground.tsx');
  assert.match(component, /pathname\.startsWith\('\/read\/'\)/);
  assert.match(component, /useAmbientMotion\(\)/);
  assert.match(component, /aria-hidden="true"/);

  const css = read('src/components/motion/AmbientBackground.css');
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /\[data-moving='false'\]/);
  assert.match(css, /animation-play-state: paused !important/);
});
