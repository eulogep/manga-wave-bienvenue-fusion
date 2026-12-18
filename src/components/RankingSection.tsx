import { Award, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import MangaCover from '@/components/MangaCover';
import { useRankingList } from '@/hooks/useRanking';
import type { RankingWindow } from '@/domain/ranking';
import { discoveryStatusLabel, discoveryTypeBadgeClass } from '@/domain/discoveryPresentation';

const WINDOW_LABELS: Record<RankingWindow, string> = {
  '24h': '24 h',
  '7d': '7 jours',
  '30d': '30 jours',
  all: 'Tout',
};

export type RankingSectionProps = {
  window: RankingWindow;
  onWindowChange?: (window: RankingWindow) => void;
  limit?: number;
  showWindowTabs?: boolean;
  title?: string;
};

const EMPTY_COPY = 'Pas encore assez d’activité pour établir un classement.';
const LOW_CONFIDENCE_COPY = 'Classement basé sur une activité récente encore limitée — à prendre comme une indication, pas une valeur définitive.';

const RankingSection = ({
  window,
  onWindowChange,
  limit,
  showWindowTabs = false,
  title = 'Classement',
}: RankingSectionProps) => {
  const { items, confidence, isLoading, isError, refetch, isFetching } = useRankingList(window);
  const visible = limit ? items.slice(0, limit) : items;

  return (
    <section aria-labelledby="ranking-heading">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
        <h2 id="ranking-heading" className="flex items-center gap-2 text-xl md:text-2xl font-bold font-outfit text-white">
          <Trophy className="h-5 w-5 text-manga-gold" aria-hidden="true" />
          {title}
        </h2>
        {showWindowTabs && onWindowChange && (
          <div role="tablist" aria-label="Période du classement" className="flex items-center gap-1 p-1 rounded-lg bg-white/[0.05] border border-white/[0.08] self-start">
            {(Object.keys(WINDOW_LABELS) as RankingWindow[]).map((option) => (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={window === option}
                onClick={() => onWindowChange(option)}
                className={`min-h-9 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  window === option ? 'bg-manga-coral text-[var(--mw-ink-on-coral)]' : 'text-white/60 hover:text-white'
                }`}
              >
                {WINDOW_LABELS[option]}
              </button>
            ))}
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4" aria-busy="true" aria-live="polite">
          {Array.from({ length: limit ?? 6 }, (_, index) => (
            <div key={index} className="aspect-[3/4] rounded-2xl bg-white/[0.05] animate-pulse" />
          ))}
        </div>
      ) : isError ? (
        <div className="rounded-2xl border border-destructive/40 bg-destructive/10 p-6 text-center">
          <p className="text-sm text-white/60 mb-4">Impossible de charger le classement pour le moment.</p>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="btn-gradient rounded-full px-5 py-2 text-xs font-semibold"
          >
            Réessayer
          </button>
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] py-10 px-6 text-center">
          <Award className="h-8 w-8 text-white/60 mx-auto mb-3" aria-hidden="true" />
          <p className="text-sm text-white/60 max-w-sm mx-auto">{EMPTY_COPY}</p>
        </div>
      ) : (
        <>
          {!confidence.confident && (
            <p className="mb-4 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-white/60" role="note">
              {LOW_CONFIDENCE_COPY}
            </p>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {visible.map((item) => (
              <Link
                key={item.canonicalMangaId}
                to={`/manga/${item.canonicalMangaId}`}
                className="group relative flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#1d1b21]/80 shadow-card transition-all duration-300 hover:border-manga-coral/40 hover:shadow-card-hover"
                aria-label={`#${item.rank} ${item.work.title}, ${item.label}`}
              >
                <div className="relative aspect-[3/4] overflow-hidden bg-black/40">
                  <MangaCover
                    src={item.work.cover_image}
                    alt={`Couverture de ${item.work.title}`}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/10" />
                  <span className="absolute left-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-xs font-bold text-white">
                    #{item.rank}
                  </span>
                  {item.work.manga_type && (
                    <span className={`absolute right-2 top-2 rounded px-1.5 py-0.5 text-[11px] font-bold first-letter:uppercase ${discoveryTypeBadgeClass(item.work.manga_type)}`}>
                      {item.work.manga_type}
                    </span>
                  )}
                </div>
                <div className="p-3">
                  <p className="line-clamp-2 min-h-10 font-outfit text-sm font-semibold text-white">{item.work.title}</p>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className={`text-xs font-bold first-letter:uppercase ${item.legacyFallback ? 'text-white/60' : 'text-manga-gold'}`}>
                      {item.label}
                    </span>
                    {item.work.status && (
                      <span className="text-xs text-white/70">{discoveryStatusLabel(item.work.status)}</span>
                    )}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </section>
  );
};

export default RankingSection;
