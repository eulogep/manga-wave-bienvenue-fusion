export type ReleaseScheduleItem = {
  canonicalMangaId: number;
  title: string;
  coverImage: string | null;
  latestChapterNumber: string | null;
  lastUpdatedAt: string;
  weekdayIndex: number; // 0 = Lundi ... 6 = Dimanche
  releasedToday: boolean;
};

export type WeekdayReleaseBucket = {
  weekdayIndex: number;
  label: string;
  isToday: boolean;
  items: ReleaseScheduleItem[];
};

const WEEKDAY_LABELS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'] as const;

export function isoWeekdayIndex(date: Date): number {
  const jsDay = date.getDay(); // 0 = Sun ... 6 = Sat
  return jsDay === 0 ? 6 : jsDay - 1;
}

export function buildWeeklyReleaseSchedule(
  series: Array<{
    canonicalMangaId: number;
    title: string;
    coverImage: string | null;
    latestChapterNumber: string | null;
    lastUpdatedAt: string | null;
    status?: string | null;
  }>,
  now = new Date(),
): WeekdayReleaseBucket[] {
  const todayIdx = isoWeekdayIndex(now);
  const todayIsoDate = now.toISOString().slice(0, 10);

  const buckets: WeekdayReleaseBucket[] = WEEKDAY_LABELS.map((label, weekdayIndex) => ({
    weekdayIndex,
    label,
    isToday: weekdayIndex === todayIdx,
    items: [],
  }));

  for (const item of series) {
    if (!item.lastUpdatedAt) continue;
    if (item.status && ['completed', 'cancelled'].includes(item.status.toLowerCase())) continue;
    const timestamp = Date.parse(item.lastUpdatedAt);
    if (!Number.isFinite(timestamp)) continue;

    const updatedDate = new Date(timestamp);
    const weekdayIndex = isoWeekdayIndex(updatedDate);
    const releasedToday = updatedDate.toISOString().slice(0, 10) === todayIsoDate;

    buckets[weekdayIndex].items.push({
      canonicalMangaId: item.canonicalMangaId,
      title: item.title,
      coverImage: item.coverImage,
      latestChapterNumber: item.latestChapterNumber,
      lastUpdatedAt: item.lastUpdatedAt,
      weekdayIndex,
      releasedToday,
    });
  }

  buckets.forEach((bucket) => {
    bucket.items.sort((left, right) => Date.parse(right.lastUpdatedAt) - Date.parse(left.lastUpdatedAt));
  });

  return buckets;
}
