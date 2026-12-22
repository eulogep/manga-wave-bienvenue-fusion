import { resolveAuthHeader } from './extractorClient';

const MEMBER_IMAGE_PATH = '/api/extract/stripstream/';

/** Private library images: the server wants the member's session, which an <img> cannot send. */
export function isMemberImage(url: string | null | undefined): boolean {
  return Boolean(url?.startsWith(MEMBER_IMAGE_PATH));
}

export async function fetchMemberImage(url: string, signal?: AbortSignal): Promise<Response> {
  const authorization = await resolveAuthHeader();
  return fetch(url, { headers: authorization ? { Authorization: authorization } : {}, signal });
}
