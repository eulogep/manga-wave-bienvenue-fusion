/**
 * Vercel hands over the route as path segments, which turns the "https://" of an
 * identifier that is a full address into "https:/". Left as is, `new URL(id, base)`
 * reads it as a path of the site and asks for a page that doesn't exist.
 */
export function resourceIdFromSegments(segments: string[]): string {
  return decodeURIComponent(segments.join('/')).replace(/^(https?):\/+/i, '$1://');
}
