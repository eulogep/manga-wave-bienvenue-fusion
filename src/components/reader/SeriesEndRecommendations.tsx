import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import MangaCover from '@/components/MangaCover';
import { useCanonicalSearch } from '@/hooks/useCanonicalSearch';
import { useDismissedRecommendations } from '@/hooks/useDismissedRecommendations';
import { explainSimilarity, findSimilarWorks, findWorkByTitle } from '@/domain/recommendations';
import { genreLabel } from '@/domain/genres';

type Props = { mangaTitle?: string };

/**
 * Shown under the last page of the last chapter: three works to read next,
 * from the same content-based similarity as the detail page. Renders nothing
 * when the series is not in the catalogue or nothing genuinely overlaps.
 */
const SeriesEndRecommendations = ({ mangaTitle }: Props) => {
  const { data: catalog } = useCanonicalSearch(Boolean(mangaTitle));
  const { dismissed } = useDismissedRecommendations();
  const target = catalog ? findWorkByTitle(catalog, mangaTitle) : undefined;
  const similar = target && catalog ? findSimilarWorks(target, catalog, 3, { excludeIds: dismissed }) : [];
  if (!target || similar.length === 0) return null;
  const byId = new Map(catalog!.map((work) => [work.id, work]));

  return (
    <section
      aria-labelledby="series-end-title"
      className="mw-series-end w-full max-w-3xl border-t border-white/10 px-4 pb-28 pt-8 text-left"
      onClick={(event) => event.stopPropagation()}
    >
      <p className="mb-1 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--mw-accent-coral)]">
        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Série terminée
      </p>
      <h2 id="series-end-title" className="font-editorial text-2xl uppercase text-white">À lire ensuite</h2>
      <p className="mt-1 text-sm text-[var(--mw-text-secondary)]">Vous avez lu le dernier chapitre disponible de {target.title}. Ces œuvres lui ressemblent.</p>
      <ul className="mt-5 grid grid-cols-3 gap-3 sm:gap-4">
        {similar.map((result, index) => {
          const work = byId.get(result.canonicalMangaId);
          if (!work) return null;
          const reason = explainSimilarity(result, genreLabel);
          return (
            <li key={work.id} className="mw-series-end-item" style={{ animationDelay: `${index * 80}ms` }}>
              <Link to={`/manga/${work.id}`} className="group block" aria-label={`Voir ${work.title}${reason ? `. Suggéré pour : ${reason}` : ''}`}>
                <span className="block aspect-[3/4] overflow-hidden rounded-xl border border-white/10 bg-[#141c28]">
                  <MangaCover src={work.cover_image} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
                </span>
                <span className="mt-2 line-clamp-2 block text-sm font-semibold text-white">{work.title}</span>
                {reason && <span className="mt-0.5 line-clamp-2 block text-[11px] leading-4 text-white/55">{reason}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

export default SeriesEndRecommendations;
