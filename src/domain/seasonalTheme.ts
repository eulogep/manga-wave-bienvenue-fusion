export type AmbientTheme = 'default' | 'christmas';
export type AmbientThemePreference = 'auto' | AmbientTheme;

/**
 * Returns true during the Christmas / winter holiday window
 * (December 1st through January 6th inclusive).
 */
export function isChristmasSeason(date = new Date()): boolean {
  const month = date.getMonth();
  const day = date.getDate();
  return month === 11 || (month === 0 && day <= 6);
}

export function resolveAmbientTheme(
  preference: AmbientThemePreference,
  date = new Date(),
): AmbientTheme {
  if (preference === 'christmas') return 'christmas';
  if (preference === 'default') return 'default';
  return isChristmasSeason(date) ? 'christmas' : 'default';
}

/** What to remember for a chosen theme: matching the season stays automatic, so Christmas still ends in January. */
export function preferenceFor(theme: AmbientTheme, date = new Date()): AmbientThemePreference {
  return resolveAmbientTheme('auto', date) === theme ? 'auto' : theme;
}
