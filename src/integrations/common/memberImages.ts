import { resolveAuthHeader } from './extractorClient';

const MEMBER_IMAGE_PATHS = ['/api/extract/stripstream/', '/api/extract/suwayomi/'];

/** Private library images: the server wants the member's session, which an <img> cannot send. */
export function isMemberImage(url: string | null | undefined): boolean {
  return Boolean(url && MEMBER_IMAGE_PATHS.some((prefix) => url.startsWith(prefix)));
}

export async function fetchMemberImage(url: string, signal?: AbortSignal): Promise<Response> {
  const authorization = await resolveAuthHeader();
  return fetch(url, { headers: authorization ? { Authorization: authorization } : {}, signal });
}
