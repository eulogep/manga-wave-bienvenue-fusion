import { ExternalLink } from 'lucide-react';
import { useOfficialWebtoon } from '@/hooks/useOfficialWebtoon';

export type OfficialWebtoonSectionProps = {
  title: string | undefined;
  aliases?: readonly string[];
};

/**
 * Lien vers la lecture officielle sur WEBTOON, trouvé via comick-source-api
 * (source « webtoon » uniquement). Les épisodes s'ouvrent sur webtoons.com :
 * Manga Wave n'affiche ni ne copie aucune page. N'affiche rien sans
 * correspondance exacte du titre.
 */
const OfficialWebtoonSection = ({ title, aliases = [] }: OfficialWebtoonSectionProps) => {
  const { match, episodes } = useOfficialWebtoon(title, aliases);
  const series = match.data;
  if (!series) return null;

  const latest = episodes.data ?? [];

  return (
    <section aria-labelledby="official-webtoon-heading" className="mt-10 rounded-2xl border border-white/[0.08] bg-[#0f1520]/80 p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {series.coverImage && (
            <img
              src={series.coverImage}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              className="h-20 w-16 rounded-lg object-cover"
            />
          )}
          <div>
            <h2 id="official-webtoon-heading" className="font-outfit text-xl font-bold text-white">
              Lecture officielle sur WEBTOON
            </h2>
            <p className="mt-1 text-sm text-white/60">
              « {series.title} » est publié légalement sur WEBTOON
              {series.latestChapter ? `, ${series.latestChapter} épisodes` : ''}.
            </p>
          </div>
        </div>
        <a
          href={series.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-full bg-[#00dc64] px-4 py-2 text-sm font-semibold text-black transition hover:brightness-110"
        >
          Lire sur WEBTOON
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </a>
      </div>

      {latest.length > 0 && (
        <ul className="mt-5 grid gap-2 sm:grid-cols-2" aria-label="Derniers épisodes sur WEBTOON">
          {latest.map((episode) => (
            <li key={episode.id}>
              <a
                href={episode.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.06] px-3 py-2 text-sm text-white/80 transition hover:border-[#00dc64]/50 hover:text-white"
              >
                <span className="line-clamp-1">
                  <span className="font-semibold">Ép. {episode.number}</span>
                  {episode.title && episode.title !== `Episode ${episode.number}` ? ` · ${episode.title}` : ''}
                </span>
                {episode.lastUpdated && <span className="shrink-0 text-xs text-white/45">{episode.lastUpdated}</span>}
              </a>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-4 text-[11px] text-white/40">
        Recherche via comick-source-api. Les épisodes se lisent sur webtoons.com.
      </p>
    </section>
  );
};

export default OfficialWebtoonSection;
