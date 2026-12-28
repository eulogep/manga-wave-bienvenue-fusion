import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarReminder, countdownAt, NEW_YEAR, nextTick, parsePreview, phaseAt, plateAt } from '../src/domain/newYear.ts';
import { layoutPanels, type PlateShape } from '../src/domain/panelLayout.ts';
import { preferenceFor, resolveAmbientTheme } from '../src/domain/seasonalTheme.ts';

const at = (iso: string) => Date.parse(iso);

test('the target is midnight in Paris', () => {
  assert.equal(NEW_YEAR.turns, at('2026-12-31T23:00:00Z'));
  assert.equal(NEW_YEAR.turns, at('2027-01-01T00:00:00+01:00'));
});

test('phases open, turn and close on Paris time, whatever the device zone', () => {
  assert.equal(phaseAt(at('2026-12-27T23:59:59+01:00')), 'before');
  assert.equal(phaseAt(at('2026-12-28T00:00:00+01:00')), 'last-panel');
  assert.equal(phaseAt(NEW_YEAR.turns - 1), 'last-panel');
  assert.equal(phaseAt(NEW_YEAR.turns), 'first-panel');
  assert.equal(phaseAt(at('2027-01-07T23:59:59+01:00')), 'first-panel');
  assert.equal(phaseAt(at('2027-01-08T00:00:00+01:00')), 'over');
  assert.equal(phaseAt(at('2031-12-30T12:00:00Z')), 'over');
});

test('the countdown splits time, never goes negative and hits zero exactly at midnight', () => {
  assert.deepEqual(countdownAt(NEW_YEAR.turns - (2 * 86_400 + 3 * 3600 + 4 * 60 + 5) * 1000), { total: 183_845, days: 2, hours: 3, minutes: 4, seconds: 5 });
  assert.equal(countdownAt(NEW_YEAR.turns - 1).total, 1);
  for (const late of [0, 1, 5_000, 9e9]) assert.deepEqual(countdownAt(NEW_YEAR.turns + late), { total: 0, days: 0, hours: 0, minutes: 0, seconds: 0 });
});

test('a unit that runs out loses its panel, down to the last one', () => {
  const units = (left: number) => plateAt(NEW_YEAR.turns - left * 1000).map((panel) => panel.unit);
  assert.deepEqual(units(86_400), ['days', 'hours', 'minutes', 'seconds']);
  assert.deepEqual(units(86_399), ['hours', 'minutes', 'seconds']);
  assert.deepEqual(units(3_600), ['hours', 'minutes', 'seconds']);
  assert.deepEqual(units(3_599), ['minutes', 'seconds']);
  assert.deepEqual(units(109), ['minutes', 'seconds']);
  assert.deepEqual(units(108), ['strikes']);
  assert.deepEqual(units(1), ['strikes']);
  assert.deepEqual(plateAt(NEW_YEAR.turns), []);
});

test('the last panel counts the 108 strikes, the last one falling on midnight', () => {
  assert.equal(plateAt(NEW_YEAR.turns - 107_500)[0].value, 108);
  assert.equal(plateAt(NEW_YEAR.turns - 500)[0].value, 1);
});

test('each panel is drawn over the span of its own unit', () => {
  const drawn = (left: number) => Object.fromEntries(plateAt(NEW_YEAR.turns - left * 1000).map((panel) => [panel.unit, panel.drawn]));
  assert.equal(drawn(2 * 86_400).days, 0.5);
  assert.equal(drawn(2 * 86_400 + 6 * 3600).hours, 0.75);
  assert.equal(drawn(5 * 3600 + 15 * 60).minutes, 0.75);
  assert.equal(drawn(5 * 3600 + 15).seconds, 0.75);
  for (let left = 0.05; left < 4 * 86_400; left = left * 1.7) {
    for (const value of Object.values(drawn(left))) assert.ok(value >= 0 && value <= 1, `${left}: ${value}`);
  }
});

test('ticks land on the target second and are recomputed from the clock', () => {
  assert.equal(nextTick(NEW_YEAR.turns - 5_300, 1000), 300);
  assert.equal(nextTick(NEW_YEAR.turns - 5_000, 1000), 1000);
  assert.equal(nextTick(NEW_YEAR.turns - 90_500, 60_000), 30_500);
  assert.ok(nextTick(NEW_YEAR.turns + 10, 1000) > 0);
});

test('a preview date is read on Paris time and refuses anything else', () => {
  assert.equal(parsePreview('2026-12-31T23:59:30'), NEW_YEAR.turns - 30_000);
  assert.equal(parsePreview('2026-12-31T22:59:30Z'), NEW_YEAR.turns - 30_000);
  for (const bad of [null, '', 'demain', '<script>', '2026-13-45T99:99:99', '1999-01-01T00:00:00']) assert.equal(parsePreview(bad), null);
});

test('panels never overlap the plate edge and keep their gutters in every shape', () => {
  for (const shape of ['wide', 'tall', 'strip'] as PlateShape[]) for (const count of [1, 2, 3, 4]) {
    const panels = layoutPanels(count, shape, 1000, 700, 12);
    assert.equal(panels.length, count);
    for (const quad of panels) {
      assert.equal(quad.length, 4);
      for (const [x, y] of quad) assert.ok(x >= 5.9 && x <= 994.1 && y >= 5.9 && y <= 694.1, `${shape} ${count} ${x},${y}`);
    }
  }
});

test('the ambience follows the season: Christmas, New Year, then back to normal', () => {
  const auto = (iso: string) => resolveAmbientTheme('auto', new Date(iso));
  assert.equal(auto('2026-12-26T12:00:00Z'), 'christmas');
  assert.equal(auto('2026-12-28T12:00:00Z'), 'new-year');
  assert.equal(auto('2027-01-07T12:00:00Z'), 'new-year');
  assert.equal(auto('2027-01-08T12:00:00Z'), 'default');
  assert.equal(auto('2027-12-30T12:00:00Z'), 'christmas');
  assert.equal(resolveAmbientTheme('default', new Date('2026-12-30T12:00:00Z')), 'default');
  assert.equal(preferenceFor('new-year', new Date('2026-12-30T12:00:00Z')), 'auto');
});

test('the calendar reminder is a valid event five minutes before midnight', () => {
  const file = calendarReminder('https://exemple.test/2027', NEW_YEAR.opens);
  assert.match(file, /^BEGIN:VCALENDAR\r\n/);
  assert.match(file, /DTSTART:20261231T225500Z\r\n/);
  assert.match(file, /BEGIN:VALARM\r\n/);
  assert.match(file, /URL:https:\/\/exemple\.test\/2027\r\n/);
  assert.ok(file.split('\r\n').every((line) => new TextEncoder().encode(line).length <= 75));
});
