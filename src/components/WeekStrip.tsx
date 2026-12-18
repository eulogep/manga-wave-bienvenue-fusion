import { Link } from 'react-router-dom';
import { useReadingStats } from '@/hooks/useReadingStats';
import { localDayKey } from '@/domain/readingStats';

const DAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

/** The week as a seven-panel page: each day read gets inked. Days off stay blank, nothing is lost. */
export default function WeekStrip() {
  const { stats } = useReadingStats();
  const week = stats?.calendar[stats.calendar.length - 1];
  if (!stats || !week) return null;
  const read = week.filter((day) => day.count > 0).length;
  const today = localDayKey(new Date());
  const readToday = week.some((day) => day.day === today && day.count > 0);

  return (
    <Link to="/quests" className="mw-week">
      <span className="mw-week-panels" aria-hidden="true">
        {week.map((day, index) => (
          <span key={day.day} data-read={day.count > 0} data-today={day.day === today}>{DAYS[index][0].toUpperCase()}</span>
        ))}
      </span>
      <span className="mw-week-copy">
        <strong>{read === 0 ? 'Ta page de la semaine est vierge' : read === 7 ? 'Page complète !' : `${read} case${read > 1 ? 's' : ''} encrée${read > 1 ? 's' : ''} cette semaine`}</strong>
        <span>{stats.currentStreak > 1 ? `${stats.currentStreak} jours de suite` : readToday ? 'Case du jour encrée' : 'Un chapitre encre la case du jour'}</span>
      </span>
    </Link>
  );
}
