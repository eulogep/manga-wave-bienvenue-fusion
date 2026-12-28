/**
 * Sources whose site is gone. Their code and links stay, in case the site returns, but nothing
 * asks them for works any more. To bring one back, take it off this list and put it back in
 * SOURCE_IDS (supabase/functions/source-sync), then queue its sync job again.
 *
 * originmanga: since December 2026 the domain only shows its hosting company's default page.
 */
const RETIRED = new Set(['originmanga']);

export const isRetiredSource = (sourceId: string): boolean => RETIRED.has(sourceId);
