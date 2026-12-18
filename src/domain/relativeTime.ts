/**
 * Compact French relative timestamp formatter for manga update badges
 * (e.g. "il y a 3 h", "il y a 4 j", "il y a 2 sem.").
 */
export function formatRelativeFrenchDate(
  isoDate: string | null | undefined,
  now = new Date(),
): string | null {
  if (!isoDate) return null;
  const timestamp = Date.parse(isoDate);
  if (!Number.isFinite(timestamp)) return null;
  const diffMs = now.getTime() - timestamp;
  if (diffMs < 0) return 'récent';

  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 5) return 'à l’instant';
  if (minutes < 60) return `il y a ${minutes} min`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;

  const days = Math.floor(hours / 24);
  if (days < 14) return `il y a ${days} j`;

  const weeks = Math.floor(days / 7);
  if (weeks < 8) return `il y a ${weeks} sem.`;

  const months = Math.floor(days / 30);
  if (months < 12) return `il y a ${months} mois`;

  const years = Math.floor(days / 365);
  return `il y a ${years} an${years > 1 ? 's' : ''}`;
}
