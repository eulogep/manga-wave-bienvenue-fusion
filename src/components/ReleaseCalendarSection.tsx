import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Reveal from '@/components/motion/Reveal';
import { CalendarDays, ArrowRight } from 'lucide-react';
import MangaCover from '@/components/MangaCover';
import { useManga } from '@/hooks/useManga';
import { buildReleaseCalendar, calendarDayDate, calendarDayLabel } from '@/domain/releaseCalendar';
import { formatRelativeFrenchDate } from '@/domain/relativeTime';

const MAX_PER_DAY = 12;

const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

/**
 * "Calendrier" rail: what the catalogue received on each of the last seven
 * days, one tab per day. Built from the home catalogue rows already loaded by
 * useManga, so it adds no request.
 */
const ReleaseCalendarSection = () => {
  const { mangas, isLoading, isError } = useManga();
  const now = useMemo(() => new Date(), []);
  const calendar = useMemo(
    () => buildReleaseCalendar(
      mangas
        .filter((manga) => manga.source_updated_at)
        .map((manga) => ({ ...manga, updatedAt: manga.source_updated_at as string })),
      now,
    ),
    [mangas, now],
  );
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  if (isLoading || isError) return null;
  if (calendar.every((day) => day.entries.length === 0)) return null;

  const selected = calendar.find((day) => day.key === selectedKey) ?? calendar.find((day) => day.entries.length > 0) ?? calendar[0];
  const visible = selected.entries.slice(0, MAX_PER_DAY);

  return (
    <section className="bg-[#131216]/75 backdrop-blur-[2px] py-12 section-padding" aria-labelledby="release-calendar-title">
      <Reveal className="container mx-auto">
        <div className="mb-6 border-b border-[var(--mw-border)] pb-5 md:flex md:items-end md:justify-between md:gap-8">
          <div>
            <p className="mb-2 flex items-center gap-2 text-xs font-bold text-[var(--mw-accent-blue)]">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" /> {selected.offset === 0 ? 'En direct aujourd’hui' : 'Cette semaine'}
            </p>
            <h2 id="release-calendar-title" className="font-editorial text-3xl text-white md:text-4xl">
              {selected.offset === 0 ? 'Les sorties du jour' : 'Calendrier des sorties'}
            </h2>
          </div>
          <div className="mt-3 flex flex-col gap-2 md:mt-0 md:items-end md:text-right">
            <p className="max-w-xl text-sm leading-6 text-[var(--mw-text-secondary)]">Les séries mises à jour jour par jour, des plus récentes aux plus anciennes.</p>
            <Link to="/calendar" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--mw-accent-coral)] hover:underline">
              Voir le calendrier complet <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div role="tablist" aria-label="Jour de sortie" className="mb-6 flex gap-2 overflow-x-auto hide-scrollbar">
          {calendar.map((day) => {
            const active = day.key === selected.key;
            return (
              <button
                key={day.key}
                id={`release-tab-${day.key}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls="release-calendar-panel"
                onClick={() => setSelectedKey(day.key)}
                className={`flex min-h-11 shrink-0 flex-col items-start border px-4 py-2 text-left ${active ? 'border-[var(--mw-accent-coral)] text-white' : 'border-[var(--mw-border)] text-[var(--mw-text-secondary)] hover:text-white'}`}
              >
                <span className="text-xs font-semibold">{calendarDayLabel(day)}</span>
                <span className="text-xs">{day.entries.length} série{day.entries.length > 1 ? 's' : ''}</span>
              </button>
            );
          })}
        </div>

        <div id="release-calendar-panel" role="tabpanel" aria-labelledby={`release-tab-${selected.key}`}>
          <p className="mb-4 text-sm text-[var(--mw-text-secondary)]">{calendarDayDate(selected.date)}</p>
          {visible.length === 0 ? (
            <p className="border border-[var(--mw-border)] bg-[var(--mw-surface)] p-6 text-sm text-[var(--mw-text-secondary)]">Aucune mise à jour ce jour-là.</p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {visible.map((manga) => (
                <li key={manga.id} className="min-w-0">
                  <Link to={`/manga/${manga.id}`} className="flex min-w-0 items-center gap-3 border border-[var(--mw-border)] bg-[var(--mw-surface)] p-2 transition-colors hover:bg-[var(--mw-elevated)]">
                    <span className="h-16 w-12 shrink-0 overflow-hidden">
                      <MangaCover src={manga.cover_image} alt="" className="h-full w-full object-cover" deferProxy />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-white">{manga.title}</span>
                      <span className="block text-xs text-[var(--mw-text-secondary)]">
                        {timeLabel(manga.updatedAt)}
                        {formatRelativeFrenchDate(manga.updatedAt, now) ? ` · ${formatRelativeFrenchDate(manga.updatedAt, now)}` : ''}
                        {manga.manga_type ? ` · ${manga.manga_type}` : ''}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {selected.entries.length > MAX_PER_DAY && (
            <p className="mt-4 text-right">
              <Link to="/search?browse=1&sort=recent" className="text-xs font-semibold text-manga-cyan hover:underline">
                {selected.entries.length - MAX_PER_DAY} autres mises à jour · parcourir le catalogue →
              </Link>
            </p>
          )}
        </div>
      </Reveal>
    </section>
  );
};

export default ReleaseCalendarSection;
