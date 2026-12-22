export type MemberAccess = 'granted' | 'unauthenticated' | 'not-member' | 'unavailable';

type AccessConfig = { supabaseUrl?: string; publishableKey?: string };

const TIMEOUT_MS = 8_000;

/** Being signed in is not enough: the account needs an active row in member_access. */
export async function checkMemberAccess(
  authorization: string,
  { supabaseUrl, publishableKey }: AccessConfig,
  request: typeof fetch = fetch,
): Promise<MemberAccess> {
  if (!/^Bearer\s+\S+$/i.test(authorization)) return 'unauthenticated';
  if (!supabaseUrl || !publishableKey) return 'unavailable';

  const base = supabaseUrl.replace(/\/+$/, '');
  const headers = { Authorization: authorization, apikey: publishableKey };
  try {
    const userResponse = await request(`${base}/auth/v1/user`, {
      headers,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (userResponse.status >= 500) return 'unavailable';
    if (!userResponse.ok) return 'unauthenticated';
    const user = await userResponse.json() as { id?: unknown };
    if (typeof user.id !== 'string' || !user.id) return 'unauthenticated';

    // Admins can read every row, so the filter on the caller's own id matters.
    const query = new URLSearchParams({
      select: 'user_id',
      user_id: `eq.${user.id}`,
      status: 'eq.active',
      limit: '1',
    });
    const accessResponse = await request(`${base}/rest/v1/member_access?${query}`, {
      headers,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!accessResponse.ok) return 'unavailable';
    const rows = await accessResponse.json() as unknown;
    return Array.isArray(rows) && rows.length > 0 ? 'granted' : 'not-member';
  } catch {
    return 'unavailable';
  }
}
