import { phaseAt } from './newYear.ts';

export type AmbientTheme = 'default' | 'christmas' | 'new-year';
/** New Year is never a stored choice: it only follows its dates, so it cannot come back after them. */
export type AmbientThemePreference = 'auto' | 'default' | 'christmas';

/** Returns true during the Christmas window (December 1st through January 6th inclusive). */
export function isChristmasSeason(date = new Date()): boolean {
  const month = date.getMonth();
  const day = date.getDate();
  return month === 11 || (month === 0 && day <= 6);
}

/** What the calendar asks for. New Year 2027 takes over from Christmas between its own dates. */
export function seasonalTheme(date = new Date()): AmbientTheme {
  const phase = phaseAt(date.getTime());
  if (phase === 'last-panel' || phase === 'first-panel') return 'new-year';
  return isChristmasSeason(date) ? 'christmas' : 'default';
}

export function resolveAmbientTheme(
  preference: AmbientThemePreference,
  date = new Date(),
): AmbientTheme {
  return preference === 'auto' ? seasonalTheme(date) : preference;
}

/** What to remember for a chosen theme: matching the season stays automatic, so it still ends on its own. */
export function preferenceFor(theme: AmbientTheme, date = new Date()): AmbientThemePreference {
  return theme === 'new-year' || resolveAmbientTheme('auto', date) === theme ? 'auto' : theme;
}
