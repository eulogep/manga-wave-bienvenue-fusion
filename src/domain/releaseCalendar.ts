/**
 * Weekly release calendar for the home page: the catalogue's recently updated
 * series, grouped by the local day of their last source update.
 *
 * Pure so it can be tested without React or Supabase: the caller passes the
 * rows it already has and "now".
 */

export type CalendarEntry = {
  id: number;
  title: string;
  updatedAt: string;
};

export type CalendarDay<T extends CalendarEntry> = {
  /** Local date as YYYY-MM-DD, stable across renders. */
  key: string;
  /** 0 is today, 1 is yesterday, and so on. */
  offset: number;
  date: Date;
  entries: T[];
};

export const RELEASE_CALENDAR_DAYS = 7;

const pad = (value: number) => String(value).padStart(2, '0');

export const localDayKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const startOfLocalDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

/**
 * Groups entries into the last `days` local days, today first. Entries updated
 * in the future (clock skew between sources) count as today; entries older
 * than the window are left out. Within a day the most recent update comes
 * first, and a series appears once, on the day of its latest update.
 */
export const buildReleaseCalendar = <T extends CalendarEntry>(
  entries: T[],
  now: Date,
  days: number = RELEASE_CALENDAR_DAYS,
): CalendarDay<T>[] => {
  const today = startOfLocalDay(now);
  const calendar: CalendarDay<T>[] = Array.from({ length: days }, (_, offset) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    return { key: localDayKey(date), offset, date, entries: [] };
  });
  const byKey = new Map(calendar.map((day) => [day.key, day]));

  const latest = new Map<number, { entry: T; time: number }>();
  for (const entry of entries) {
    const time = Date.parse(entry.updatedAt);
    if (Number.isNaN(time)) continue;
    const previous = latest.get(entry.id);
    if (!previous || time > previous.time) latest.set(entry.id, { entry, time });
  }

  const sorted = [...latest.values()].sort((a, b) => b.time - a.time || a.entry.title.localeCompare(b.entry.title));
  for (const { entry, time } of sorted) {
    const key = time > now.getTime() ? calendar[0].key : localDayKey(new Date(time));
    byKey.get(key)?.entries.push(entry);
  }
  return calendar;
};

const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

/** Tab label: "Aujourd’hui", "Hier", then the weekday ("Lundi"). */
export const calendarDayLabel = (day: Pick<CalendarDay<CalendarEntry>, 'offset' | 'date'>) => {
  if (day.offset === 0) return 'Aujourd’hui';
  if (day.offset === 1) return 'Hier';
  return capitalize(day.date.toLocaleDateString('fr-FR', { weekday: 'long' }));
};

/** Secondary line: "jeudi 17 décembre". */
export const calendarDayDate = (date: Date) => date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

export const RECENT_RELEASE_HOURS = 24;

/**
 * True when `updatedAt` is a real date within the last `hours` (a few minutes
 * in the future still count, for clock skew between sources). Text such as
 * "Chapitres VF" is not a date and never counts.
 */
export const isRecentRelease = (updatedAt: string | null | undefined, now: Date, hours: number = RECENT_RELEASE_HOURS) => {
  if (!updatedAt) return false;
  const time = Date.parse(updatedAt);
  if (Number.isNaN(time)) return false;
  const age = now.getTime() - time;
  return age >= -10 * 60_000 && age <= hours * 3_600_000;
};
