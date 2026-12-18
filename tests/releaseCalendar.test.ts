import assert from 'node:assert/strict';
import test from 'node:test';
import { buildReleaseCalendar, calendarDayLabel, localDayKey } from '../src/domain/releaseCalendar.ts';

// Local times, so the test does not depend on the machine's time zone.
const now = new Date(2026, 11, 17, 21, 30);
const at = (daysAgo: number, hour: number) => new Date(2026, 11, 17 - daysAgo, hour, 0).toISOString();
const entry = (id: number, updatedAt: string, title = `Titre ${id}`) => ({ id, title, updatedAt });

test('the calendar has seven local days, today first', () => {
  const calendar = buildReleaseCalendar([], now);
  assert.equal(calendar.length, 7);
  assert.equal(calendar[0].key, '2026-12-17');
  assert.equal(calendar[6].key, '2026-12-11');
  assert.deepEqual(calendar.map((day) => day.offset), [0, 1, 2, 3, 4, 5, 6]);
});

test('entries land on the local day of their update, newest first', () => {
  const calendar = buildReleaseCalendar([entry(1, at(0, 8)), entry(2, at(0, 20)), entry(3, at(2, 12))], now);
  assert.deepEqual(calendar[0].entries.map((e) => e.id), [2, 1]);
  assert.deepEqual(calendar[2].entries.map((e) => e.id), [3]);
  assert.equal(calendar[1].entries.length, 0);
});

test('older entries are left out and future ones count as today', () => {
  const future = new Date(now.getTime() + 3_600_000 * 5).toISOString();
  const calendar = buildReleaseCalendar([entry(1, at(9, 12)), entry(2, future), entry(3, 'not a date')], now);
  assert.deepEqual(calendar[0].entries.map((e) => e.id), [2]);
  assert.equal(calendar.flatMap((day) => day.entries).length, 1);
});

test('a series appears once, on its latest update', () => {
  const calendar = buildReleaseCalendar([entry(1, at(3, 10)), entry(1, at(1, 10))], now);
  assert.deepEqual(calendar[1].entries.map((e) => e.id), [1]);
  assert.equal(calendar[3].entries.length, 0);
});

test('labels read Aujourd’hui, Hier, then the weekday', () => {
  const calendar = buildReleaseCalendar([], now);
  assert.equal(calendarDayLabel(calendar[0]), 'Aujourd’hui');
  assert.equal(calendarDayLabel(calendar[1]), 'Hier');
  assert.equal(calendarDayLabel(calendar[2]), 'Mardi');
  assert.equal(localDayKey(new Date(2026, 0, 5)), '2026-01-05');
});

test('a release counts as new for 24 hours, and only for real dates', async () => {
  const { isRecentRelease } = await import('../src/domain/releaseCalendar.ts');
  const ref = new Date('2026-12-17T20:00:00Z');
  assert.equal(isRecentRelease('2026-12-17T08:00:00Z', ref), true);
  assert.equal(isRecentRelease('2026-12-16T19:59:00Z', ref), false);
  assert.equal(isRecentRelease('2026-12-17T20:05:00Z', ref), true);
  assert.equal(isRecentRelease('2026-12-18T20:00:00Z', ref), false);
  assert.equal(isRecentRelease('Chapitres VF', ref), false);
  assert.equal(isRecentRelease(null, ref), false);
});
