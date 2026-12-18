/**
 * Shared, provider-neutral display helpers for canonical discovery surfaces
 * (Command Search, Trending, Ranking, Search). Extracted so the same
 * status/type badge convention isn't copy-pasted a third and fourth time.
 */

export const DISCOVERY_STATUS_LABELS: Record<string, string> = {
  ongoing: 'En cours',
  completed: 'Terminé',
  hiatus: 'En pause',
  cancelled: 'Annulé',
};

export function discoveryStatusLabel(status: string | null | undefined): string | null {
  if (!status) return null;
  return DISCOVERY_STATUS_LABELS[status] || status;
}

/** manga (rose) / manhwa (bleu) / manhua (vert) pulp papers, ink text: readable over any cover. */
export function discoveryTypeBadgeClass(type: string | null | undefined): string {
  if (type === 'manhwa') return 'bg-[#a5d3f2] text-[#131216]';
  if (type === 'manhua') return 'bg-[#a9dfb8] text-[#131216]';
  return 'bg-[#ffb7c5] text-[#131216]';
}
