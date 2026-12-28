/**
 * New Year 2027, told as a manga page. Every unit of time left owns a panel; when a unit
 * runs out its panel goes, until one is left. All times are absolute, so the page turns at
 * midnight in Paris wherever the reader is. Change these three dates to reuse the season.
 */
export const NEW_YEAR = {
  opens: Date.parse('2026-12-28T00:00:00+01:00'),
  turns: Date.parse('2027-01-01T00:00:00+01:00'),
  closes: Date.parse('2027-01-08T00:00:00+01:00'),
} as const;

export type SeasonPhase = 'before' | 'last-panel' | 'first-panel' | 'over';
export type PlateUnit = 'days' | 'hours' | 'minutes' | 'seconds' | 'strikes';
/** `drawn` is how much of the panel's drawing is inked, 0 to 1. */
export type PlatePanel = { unit: PlateUnit; value: number; drawn: number };

/** Temple bells ring out the year with 108 strikes, the last one at midnight. */
export const STRIKES = 108;

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function phaseAt(now: number): SeasonPhase {
  if (now < NEW_YEAR.opens) return 'before';
  if (now < NEW_YEAR.turns) return 'last-panel';
  return now < NEW_YEAR.closes ? 'first-panel' : 'over';
}

/** Whole seconds left, rounded up: "1" stays on screen until midnight itself. */
export function countdownAt(now: number) {
  const total = Math.max(0, Math.ceil((NEW_YEAR.turns - now) / SECOND));
  return { total, days: Math.floor(total / 86_400), hours: Math.floor(total / 3600) % 24, minutes: Math.floor(total / 60) % 60, seconds: total % 60 };
}

export function plateAt(now: number): PlatePanel[] {
  const left = NEW_YEAR.turns - now;
  if (left <= 0) return [];
  const { total, days, hours, minutes, seconds } = countdownAt(now);
  const drawn = (span: number) => Math.min(1, Math.max(0, 1 - (left % span) / span));
  if (total <= STRIKES) return [{ unit: 'strikes', value: total, drawn: Math.min(1, Math.max(0, 1 - left / (STRIKES * SECOND))) }];
  const panels: PlatePanel[] = [
    { unit: 'minutes', value: minutes, drawn: drawn(HOUR) },
    { unit: 'seconds', value: seconds, drawn: drawn(MINUTE) },
  ];
  if (total >= 3600) panels.unshift({ unit: 'hours', value: hours, drawn: drawn(DAY) });
  if (days > 0) panels.unshift({ unit: 'days', value: days, drawn: Math.min(1, Math.max(0, 1 - left / (NEW_YEAR.turns - NEW_YEAR.opens))) });
  return panels;
}

/** Milliseconds until the next whole `step` before the turn, so that ticks land on time. */
export function nextTick(now: number, step: number): number {
  const rest = (((NEW_YEAR.turns - now) % step) + step) % step;
  return rest || step;
}

/** `?apercu=2026-12-31T23:59:30`, on Paris time unless a zone is given. Only 2026 and 2027. */
export function parsePreview(value: string | null | undefined): number | null {
  if (!value || !/^202[67]-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})?$/.test(value)) return null;
  const time = Date.parse(/(Z|[+-]\d{2}:\d{2})$/.test(value) ? value : `${value}+01:00`);
  return Number.isFinite(time) ? time : null;
}

/** An event for the reader's own calendar: no permission asked, nothing stored on our side. */
export function calendarReminder(url: string, now: number): string {
  const stamp = (time: number) => new Date(time).toISOString().replace(/[-:]|\.\d{3}/g, '');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Manga Wave//2027//FR',
    'BEGIN:VEVENT', 'UID:nouvel-an-2027@manga-wave', `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(NEW_YEAR.turns - 5 * MINUTE)}`, `DTEND:${stamp(NEW_YEAR.turns + 10 * MINUTE)}`,
    'SUMMARY:La dernière case de 2026', `URL:${url}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:La page se tourne à minuit', 'TRIGGER:PT0S', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}
