/**
 * Vercel hands over the route as path segments, which turns the "https://" of an
 * identifier that is a full address into "https:/". Left as is, `new URL(id, base)`
 * reads it as a path of the site and asks for a page that doesn't exist.
 */
export function resourceIdFromSegments(segments: string[]): string {
  return decodeURIComponent(segments.join('/')).replace(/^(https?):\/+/i, '$1://');
}

/**
 * Path to ask the worker for, under /api/extract/. Its routes expect a chapter or a work in
 * a single segment, so an identifier such as "berserk/chapter-1" has to travel encoded whole.
 */
export function workerPath(parts: string[]): string {
  const [action, sourceId, ...id] = parts;
  const segments = (action === 'pages' || action === 'detail') && id.length > 0
    ? [action, sourceId, resourceIdFromSegments(id)]
    : parts;
  return segments.map((segment) => encodeURIComponent(segment)).join('/');
}
