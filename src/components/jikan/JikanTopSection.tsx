import { useMemo, useState } from 'react';
import { Globe2 } from 'lucide-react';
import JikanWorkCard from '@/components/jikan/JikanWorkCard';
import { useJikanTopManga } from '@/hooks/useJikan';
import { useCanonicalSearch } from '@/hooks/useCanonicalSearch';
import {
  findCatalogWorkForJikan,
  formatCompactCount,
  jikanStatusLabels,
  jikanTopFilterLabels,
  jikanTopFilters,
  type JikanTopFilter,
} from '@/domain/jikan';

/** MyAnimeList's top manga, via Jikan, next to Manga Wave's own ranking. */
const JikanTopSection = ({ limit = 24 }: { limit?: number }) => {
  const [filter, setFilter] = useState<JikanTopFilter>('bypopularity');
  const top = useJikanTopManga(filter, limit);
  const catalog = useCanonicalSearch(true);
  const items = useMemo(() => (top.data?.items || []).map((entry) => ({
    entry,
    work: findCatalogWorkForJikan(entry.allTitles, catalog.data || []),
  })), [top.data, catalog.data]);

  return (
    <section aria-labelledby="jikan-top-heading" className="mt-14">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="jikan-top-heading" className="flex items-center gap-2 text-xl md:text-2xl font-bold font-outfit text-white">
            <Globe2 className="h-5 w-5 text-manga-cyan" aria-hidden="true" />
            Top MyAnimeList
          </h2>
          <p className="mt-1 text-xs text-white/50">Classement mondial de MyAnimeList, fourni par l’API Jikan.</p>
        </div>
        <div role="tablist" aria-label="Classement MyAnimeList" className="flex flex-wrap items-center gap-1 self-start rounded-lg border border-white/[0.08] bg-white/[0.05] p-1">
          {jikanTopFilters.map((option) => (
            <button
              key={option}
              type="button"
              role="tab"
              aria-selected={filter === option}
              onClick={() => setFilter(option)}
              className={`min-h-9 rounded-md px-3 py-1.5 text-xs font-semibold transition-all ${filter === option ? 'bg-manga-purple text-[#061622]' : 'text-white/60 hover:text-white'}`}
            >
              {jikanTopFilterLabels[option]}
            </button>
          ))}
        </div>
      </div>

      {top.isLoading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6" aria-busy="true">
          {Array.from({ length: 12 }, (_, index) => <div key={index} className="aspect-[3/4] animate-pulse rounded-2xl bg-white/[0.05]" />)}
        </div>
      ) : top.isError ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-center">
          <p className="mb-4 text-sm text-white/60">MyAnimeList ne répond pas pour le moment.</p>
          <button
            type="button"
            onClick={() => top.refetch()}
            disabled={top.isFetching}
            className="rounded-lg bg-manga-purple px-4 py-2 text-sm font-semibold text-[#061622] disabled:opacity-50"
          >
            Réessayer
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {items.map(({ entry, work }, index) => (
            <JikanWorkCard
              key={entry.malId}
              title={work?.title || entry.title}
              coverUrl={work?.cover_image || entry.coverUrl}
              catalogId={work?.id ?? null}
              rank={filter === 'upcoming' ? undefined : index + 1}
              score={filter === 'upcoming' ? null : entry.score}
              caption={[
                entry.type,
                jikanStatusLabels[entry.status],
                entry.members ? `${formatCompactCount(entry.members)} membres` : null,
              ].filter(Boolean).join(' · ')}
            />
          ))}
        </div>
      )}
    </section>
  );
};

export default JikanTopSection;
