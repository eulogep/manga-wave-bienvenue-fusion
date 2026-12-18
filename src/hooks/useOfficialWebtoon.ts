import { useQuery } from '@tanstack/react-query';
import { latestWebtoonEpisodes, pickOfficialWebtoonMatch } from '@/domain/officialWebtoon';
import {
  getOfficialWebtoonEpisodes,
  isOfficialWebtoonLookupEnabled,
  searchOfficialWebtoon,
} from '@/integrations/webtoon/client';

const HOUR = 60 * 60 * 1_000;

/** Cherche la série sur WEBTOON (titre exact ou alias) puis ses derniers épisodes. */
export function useOfficialWebtoon(title: string | undefined, aliases: readonly string[] = []) {
  const titles = [title, ...aliases].filter((value): value is string => Boolean(value?.trim()));

  const match = useQuery({
    queryKey: ['official-webtoon', 'match', ...titles],
    enabled: isOfficialWebtoonLookupEnabled && Boolean(title?.trim()),
    queryFn: async () => pickOfficialWebtoonMatch(titles, await searchOfficialWebtoon(title as string)),
    staleTime: 12 * HOUR,
    gcTime: 24 * HOUR,
    retry: 1,
  });

  const seriesUrl = match.data?.url;
  const episodes = useQuery({
    queryKey: ['official-webtoon', 'episodes', seriesUrl],
    enabled: Boolean(seriesUrl),
    queryFn: async () => latestWebtoonEpisodes(await getOfficialWebtoonEpisodes(seriesUrl as string)),
    staleTime: HOUR,
    gcTime: 6 * HOUR,
    retry: 1,
  });

  return { match, episodes };
}
