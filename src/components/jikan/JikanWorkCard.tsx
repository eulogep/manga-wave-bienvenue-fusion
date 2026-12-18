import { Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import MangaCover from '@/components/MangaCover';

export type JikanWorkCardProps = {
  title: string;
  coverUrl: string | null;
  /** Manga Wave id when the work is in the catalogue. */
  catalogId: number | null;
  rank?: number;
  score?: number | null;
  caption?: string | null;
};

/**
 * A MyAnimeList entry shown as a card. It opens the Manga Wave page when the
 * work is in the catalogue, and a catalogue search for its title otherwise,
 * so a MAL list never sends the reader off the site.
 */
const JikanWorkCard = ({ title, coverUrl, catalogId, rank, score, caption }: JikanWorkCardProps) => {
  const to = catalogId ? `/manga/${catalogId}` : `/search?q=${encodeURIComponent(title)}`;
  return (
    <Link
      to={to}
      className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0f1520]/80 shadow-card transition-all duration-300 hover:border-manga-purple/40 hover:shadow-card-hover"
      aria-label={`${catalogId ? 'Lire' : 'Chercher'} ${title}${rank ? `, n°${rank} sur MyAnimeList` : ''}`}
    >
      <div className="relative aspect-[3/4] overflow-hidden bg-black/40">
        <MangaCover src={coverUrl} alt={`Couverture de ${title}`} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/10" />
        {rank !== undefined && (
          <span className="absolute left-2 top-2 rounded-md bg-black/75 px-2 py-0.5 text-xs font-bold text-white">#{rank}</span>
        )}
        {typeof score === 'number' && (
          <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] font-semibold text-manga-gold">
            <Star className="h-3 w-3 fill-current" aria-hidden="true" />
            {score.toFixed(2)}
          </span>
        )}
        <span className={`absolute bottom-2 left-2 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${catalogId ? 'bg-manga-cyan text-[#061622]' : 'bg-white/15 text-white/80'}`}>
          {catalogId ? 'Sur Manga Wave' : 'Chercher'}
        </span>
      </div>
      <div className="p-3">
        <p className="line-clamp-2 min-h-10 font-outfit text-sm font-semibold text-white">{title}</p>
        {caption && <p className="mt-1 line-clamp-1 text-[11px] text-white/55">{caption}</p>}
      </div>
    </Link>
  );
};

export default JikanWorkCard;
