import type { SearchWork } from '@/domain/canonicalSearch';
import { composeIssue, currentIssueNumber } from '@/domain/kiosque';

/** Works for a first wall: the reader's own favourites, completed by the latest issues of the weekly. */
export function starterWorks(catalog: SearchWork[], favorites: number[]): SearchWork[] {
  const byId = new Map(catalog.map((work) => [work.id, work]));
  const current = currentIssueNumber();
  const printed = [current, current - 1].flatMap((number) => {
    const issue = number > 0 ? composeIssue(catalog, number) : null;
    return issue ? [issue.cover, ...issue.stories].map((story) => story.work) : [];
  });
  const mine = favorites.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
  return [...new Map([...mine, ...printed].map((work) => [work.id, work])).values()];
}
