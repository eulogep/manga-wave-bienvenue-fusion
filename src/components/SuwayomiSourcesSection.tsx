import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Blocks, LoaderCircle } from 'lucide-react';
import MemberImage from '@/components/MemberImage';
import Reveal from '@/components/motion/Reveal';
import {
  browseSuwayomiSource,
  getSuwayomiSourcesStatus,
} from '@/integrations/suwayomi/client';

/**
 * Displays all FR extensions installed in Suwayomi directly on the homepage,
 * with a live 6-card preview of the selected extension. Hidden cleanly when
 * Suwayomi is not configured or has no installed FR sources.
 */
const SuwayomiSourcesSection = () => {
  const statusQuery = useQuery({
    queryKey: ['suwayomi', 'sources'],
    queryFn: () => getSuwayomiSourcesStatus(false),
    staleTime: 60_000,
  });

  const sources = statusQuery.data?.sources || [];
  const [selectedId, setSelectedId] = useState<string>('');
  const active = sources.find((src) => src.id === selectedId) || sources[0] || null;

  const previewQuery = useQuery({
    queryKey: ['suwayomi', 'browse', active?.id, 'popular', 1, ''],
    enabled: Boolean(active?.id),
    staleTime: 5 * 60_000,
    queryFn: () => browseSuwayomiSource(active!.id, { type: 'popular', page: 1 }),
  });

  if (!statusQuery.data?.configured || sources.length === 0) return null;

  return (
    <section
      className="bg-[#131216]/75 backdrop-blur-[2px] py-12 section-padding border-t border-[var(--mw-border)]"
      aria-labelledby="suwayomi-sources-heading"
    >
      <Reveal className="container mx-auto space-y-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="mb-2 flex items-center gap-2 text-xs font-bold text-[var(--mw-accent-blue)]">
              <Blocks className="h-3.5 w-3.5" aria-hidden="true" /> Connecté à Suwayomi / Tachiyomi
            </p>
            <h2 id="suwayomi-sources-heading" className="font-editorial text-3xl text-white md:text-4xl">
              Tes extensions FR ({sources.length})
            </h2>
          </div>
          <Link
            to={active ? `/sources?ext=${encodeURIComponent(active.id)}` : '/sources'}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--mw-accent-coral)] hover:underline"
          >
            Ouvrir toutes mes extensions <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {/* Row of installed extensions */}
        <div className="flex gap-2 overflow-x-auto pb-2 hide-scrollbar">
          {sources.map((ext) => {
            const isActive = active?.id === ext.id;
            return (
              <button
                key={ext.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setSelectedId(ext.id)}
                className={`flex shrink-0 items-center gap-2 rounded-sm border px-3 py-2 text-xs font-bold transition-colors ${
                  isActive
                    ? 'border-[var(--mw-accent-coral)] bg-[var(--mw-accent-coral)]/15 text-white'
                    : 'border-[var(--mw-border)] bg-[var(--mw-surface)] text-white/75 hover:border-white/30 hover:text-white'
                }`}
              >
                <span className="h-6 w-6 shrink-0 overflow-hidden rounded-sm bg-[#131216] border border-white/10">
                  {ext.iconProxyUrl ? (
                    <MemberImage src={ext.iconProxyUrl} alt="" className="h-full w-full object-cover" />
                  ) : null}
                </span>
                <span className="whitespace-nowrap">{ext.name}</span>
              </button>
            );
          })}
        </div>

        {/* Quick 6-card preview */}
        {previewQuery.isFetching ? (
          <p className="flex items-center gap-2 py-8 text-xs text-[var(--mw-text-secondary)]">
            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
            Chargement de {active?.name}…
          </p>
        ) : (previewQuery.data?.results || []).length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
            {(previewQuery.data?.results || []).slice(0, 6).map((item) => (
              <Link
                key={item.id}
                to={`/manga/${encodeURIComponent(item.id)}?source=${encodeURIComponent(item.sourceId || 'suwayomi')}`}
                className="group overflow-hidden rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] transition-colors hover:border-[var(--mw-accent-coral)]"
              >
                <div className="aspect-[2/3] w-full overflow-hidden bg-[#131216]">
                  {item.coverUrl ? (
                    <MemberImage
                      src={item.coverUrl}
                      alt={item.title}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : null}
                </div>
                <p className="line-clamp-2 p-2 text-xs font-bold text-white group-hover:text-[var(--mw-accent-coral)]">
                  {item.title}
                </p>
              </Link>
            ))}
          </div>
        ) : null}
      </Reveal>
    </section>
  );
};

export default SuwayomiSourcesSection;
