import { useMemo } from 'react';
import { useCanonicalSearch } from '@/hooks/useCanonicalSearch';
import { useTrendingRanking } from '@/hooks/useTrending';
import { selectFeaturedWorks } from '@/domain/featuredManga';
import { pickVariedMoods } from '@/domain/mangaMood';
import FeaturedMangaCarousel from '@/components/FeaturedMangaCarousel';

export default function HeroSection() {
  const catalog = useCanonicalSearch(true);
  const trending = useTrendingRanking();
  // The shop window stays suitable for anyone. A wide pool, then one mood after another: seven slides, seven different pages.
  const items = useMemo(() => pickVariedMoods(selectFeaturedWorks((catalog.data || []).filter((work) => work.content_rating !== 'suggestive'),
    trending.confidence.confident ? trending.items.map((item) => item.work.id) : [], 40), 7),
  [catalog.data, trending.items, trending.confidence.confident]);
  return <FeaturedMangaCarousel items={items} loading={catalog.isLoading}
    failed={catalog.isError} onRetry={() => void catalog.refetch()} />;
}
