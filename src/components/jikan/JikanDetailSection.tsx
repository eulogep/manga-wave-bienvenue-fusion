import { useMemo } from 'react';
import { ExternalLink, Star, ThumbsUp } from 'lucide-react';
import JikanWorkCard from '@/components/jikan/JikanWorkCard';
import { useJikanMatch, useJikanRecommendations } from '@/hooks/useJikan';
import { useCanonicalSearch } from '@/hooks/useCanonicalSearch';
import { findCatalogWorkForJikan, formatCompactCount, jikanStatusLabels } from '@/domain/jikan';

export type JikanDetailSectionProps = {
  title: string;
  aliases: string[];
};

/**
 * MyAnimeList facts and reader recommendations for the work on the detail
 * page, from Jikan. Renders nothing until an exact-title match is found, so
 * a wrong MAL entry is never shown for a work.
 */
const JikanDetailSection = ({ title, aliases }: JikanDetailSectionProps) => {
  const match = useJikanMatch(title, aliases);
  const entry = match.data || null;
  const recommendations = useJikanRecommendations(entry?.malId, 12);
  const catalog = useCanonicalSearch(Boolean(recommendations.data?.length));
  const recommended = useMemo(() => (recommendations.data || []).map((item) => ({
    item,
    work: findCatalogWorkForJikan([item.title], catalog.data || []),
  })), [recommendations.data, catalog.data]);

  if (!entry) return null;

  const stats = [
    entry.score !== null && { label: 'Note MAL', value: entry.score.toFixed(2), hint: entry.scoredBy ? `${formatCompactCount(entry.scoredBy)} votes` : null },
    entry.rank !== null && { label: 'Classement', value: `#${entry.rank}`, hint: null },
    entry.popularity !== null && { label: 'Popularité', value: `#${entry.popularity}`, hint: null },
    entry.members !== null && { label: 'Membres', value: formatCompactCount(entry.members), hint: null },
    entry.favorites !== null && { label: 'Favoris', value: formatCompactCount(entry.favorites), hint: null },
  ].filter(Boolean) as Array<{ label: string; value: string | null; hint: string | null }>;

  const facts = [
    { label: 'Type', value: entry.type },
    { label: 'Statut', value: jikanStatusLabels[entry.status] },
    { label: 'Publication', value: entry.publishedLabel },
    { label: 'Chapitres', value: entry.chapters ? String(entry.chapters) : null },
    { label: 'Volumes', value: entry.volumes ? String(entry.volumes) : null },
    { label: 'Auteurs', value: entry.authors.join(', ') || null },
    { label: 'Prépublication', value: entry.serializations.join(', ') || null },
    { label: 'Démographie', value: entry.demographics.join(', ') || null },
  ].filter((fact): fact is { label: string; value: string } => Boolean(fact.value));

  return (
    <section aria-labelledby="jikan-heading" className="mt-10 border-t border-white/10 pt-10">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-2 text-xs font-medium tracking-widest text-manga-cyan">MYANIMELIST</p>
          <h2 id="jikan-heading" className="flex items-center gap-2 text-xl font-bold font-outfit text-white">
            <Star className="h-5 w-5 text-manga-gold" aria-hidden="true" />
            Sur MyAnimeList
          </h2>
        </div>
        <a
          href={entry.url}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex items-center gap-1.5 text-sm text-manga-cyan underline-offset-2 hover:text-white hover:underline"
        >
          Voir la fiche MAL <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>

      {stats.length > 0 && (
        <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {stats.map((stat) => (
            <div key={stat.label} className="rounded-xl border border-white/[0.08] bg-white/[0.04] p-4">
              <dt className="text-[11px] uppercase tracking-wider text-white/50">{stat.label}</dt>
              <dd className="mt-1 text-2xl font-bold text-white">{stat.value}</dd>
              {stat.hint && <dd className="text-[11px] text-white/45">{stat.hint}</dd>}
            </div>
          ))}
        </dl>
      )}

      {facts.length > 0 && (
        <dl className="grid grid-cols-1 gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
          {facts.map((fact) => (
            <div key={fact.label} className="flex gap-3 border-b border-white/[0.06] py-1.5">
              <dt className="w-32 shrink-0 text-white/50">{fact.label}</dt>
              <dd className="text-white/85">{fact.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {recommended.length > 0 && (
        <div className="mt-8">
          <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold text-white">
            <ThumbsUp className="h-4 w-4 text-manga-cyan" aria-hidden="true" />
            Recommandé par les lecteurs MAL
          </h3>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {recommended.map(({ item, work }) => (
              <JikanWorkCard
                key={item.malId}
                title={work?.title || item.title}
                coverUrl={work?.cover_image || item.coverUrl}
                catalogId={work?.id ?? null}
                caption={`${item.votes} recommandation${item.votes > 1 ? 's' : ''}`}
              />
            ))}
          </div>
        </div>
      )}

      <p className="mt-4 text-[11px] text-white/40">Données MyAnimeList via l’API Jikan (jikan.moe).</p>
    </section>
  );
};

export default JikanDetailSection;
