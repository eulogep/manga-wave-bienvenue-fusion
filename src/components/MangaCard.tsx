import { BellRing, BookOpen, Check, Clock, Heart, Lock, Plus, Star } from 'lucide-react';
import MangaCover from '@/components/MangaCover';
import AdultGatedLink from '@/components/AdultGatedLink';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useFavorites } from '@/hooks/useManga';
import { useToast } from '@/hooks/use-toast';
import { isAdultContentRating, useAdultConfirmation } from '@/hooks/useAdultConfirmation';
import { genreLabel } from '@/domain/genres';
import { formatRelativeFrenchDate } from '@/domain/relativeTime';

interface MangaCardProps {
  id: string | number;
  title: string;
  author: string;
  rating?: number | null;
  views?: string | null;
  status: 'ongoing' | 'completed' | 'hiatus' | 'cancelled';
  genre: string[];
  imageUrl: string | null;
  lastUpdate: string;
  isFavorite?: boolean;
  favoriteId?: number;
  externalUrl?: string;
  detailUrl?: string;
  newChapterCount?: number;
  isFollowing?: boolean;
  contentRating?: string | null;
}

const STATUS_CONFIG: Record<string, { label: string; cls: string }> = {
  ongoing: { label: 'En cours', cls: 'badge-status-ongoing' },
  completed: { label: 'Terminé', cls: 'badge-status-completed' },
  hiatus: { label: 'Pause', cls: 'badge-status-hiatus' },
  cancelled: { label: 'Annulé', cls: 'badge-status-cancelled' },
};

const MangaCard = ({
  id,
  title,
  author,
  rating,
  status,
  genre,
  imageUrl,
  lastUpdate,
  isFavorite,
  favoriteId,
  externalUrl,
  detailUrl,
  newChapterCount = 0,
  isFollowing = false,
  contentRating = null,
}: MangaCardProps) => {
  const { user } = useAuth();
  const { toggleFavorite } = useFavorites();
  const { toast } = useToast();
  const { confirmed: adultConfirmed } = useAdultConfirmation();
  const persistedFavoriteId = favoriteId ?? (typeof id === 'number' ? id : undefined);
  const statusConfig = STATUS_CONFIG[status] ?? STATUS_CONFIG.ongoing;
  const isGated = isAdultContentRating(contentRating) && !adultConfirmed;
  const relativeUpdated = formatRelativeFrenchDate(lastUpdate);
  const quickReadUrl = detailUrl ? `${detailUrl}${detailUrl.includes('?') ? '&' : '?'}read=1` : undefined;

  const handleFavoriteClick = async (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (!user) {
      toast({ variant: 'destructive', title: 'Connexion requise', description: 'Connectez-vous pour ajouter des favoris.' });
      return;
    }
    if (persistedFavoriteId === undefined) {
      toast({ title: 'Favoris', description: 'Ce titre ne peut pas encore être ajouté aux favoris.' });
      return;
    }
    try {
      await toggleFavorite.mutateAsync(persistedFavoriteId);
      toast({ title: isFavorite ? 'Retiré des favoris' : 'Ajouté à ta liste', description: title });
    } catch {
      toast({ variant: 'destructive', title: 'Erreur', description: 'Impossible de modifier les favoris.' });
    }
  };

  const handleReadClick = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (externalUrl) window.open(externalUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <article className="manga-card group relative flex h-full flex-col">
      {detailUrl && (
        <AdultGatedLink
          to={detailUrl}
          contentRating={contentRating}
          className="absolute inset-0 z-10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mw-accent-coral)]"
          aria-label={`Ouvrir la fiche de ${title}`}
        />
      )}
      <div className="relative aspect-[3/4] overflow-hidden bg-wave-card">
        <MangaCover src={imageUrl} alt={isGated ? 'Couverture masquée : contenu réservé aux adultes' : `Couverture de ${title}`} className={`h-full w-full object-cover transition-transform duration-500 ${isGated ? 'scale-110 blur-2xl' : 'group-hover:scale-[1.035]'}`} />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#06101a]/90 via-transparent to-black/15" />
        {isGated && (
          <div className="pointer-events-none absolute inset-0 z-[5] flex flex-col items-center justify-center gap-1.5 bg-black/60 text-center">
            <Lock className="h-5 w-5 text-white" />
            <span className="text-[9px] font-bold uppercase tracking-wider text-white">Contenu 18+</span>
          </div>
        )}
        <span className={`absolute left-2 top-2 px-2 py-1 text-[9px] font-bold uppercase tracking-[0.12em] ${statusConfig.cls}`}>{statusConfig.label}</span>
        {newChapterCount > 0 && (
          <span className="absolute left-2 top-10 bg-[var(--mw-accent-coral)] px-2 py-1 text-[9px] font-bold uppercase tracking-[0.12em] text-white">
            {newChapterCount} nouveau{newChapterCount > 1 ? 'x' : ''}
          </span>
        )}
        <button aria-label={`${isFavorite ? 'Retirer' : 'Ajouter'} ${title} ${isFavorite ? 'des' : 'aux'} favoris`} className="absolute right-2 top-2 z-20 flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-black/70 opacity-90 transition-all group-hover:opacity-100 hover:border-[var(--mw-accent-coral)]" onClick={handleFavoriteClick}>
          <Heart className={`h-4 w-4 ${isFavorite ? 'fill-[var(--mw-accent-coral)] text-[var(--mw-accent-coral)]' : 'text-white/85'}`} />
        </button>

        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-2.5">
          {rating != null && rating > 0 ? (
            <span className="inline-flex items-center gap-1 rounded bg-black/60 px-1.5 py-0.5 text-[11px] font-semibold text-white/95 backdrop-blur-sm">
              <Star className="h-3 w-3 fill-manga-gold text-manga-gold" />{rating.toFixed(1)}
            </span>
          ) : <span />}
          {relativeUpdated && (
            <span className="inline-flex items-center gap-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white/75 backdrop-blur-sm">
              <Clock className="h-2.5 w-2.5 text-[var(--mw-accent-blue)]" aria-hidden="true" />
              {relativeUpdated}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col border-t border-[var(--mw-border)] px-3 py-3">
        <h3 className="line-clamp-2 min-h-10 font-editorial text-sm font-semibold uppercase leading-5 text-[var(--mw-text-primary)]">{title}</h3>
        <p className="mt-1 truncate text-[11px] text-[var(--mw-text-secondary)]">{author}</p>
        {isFollowing && (
          <p className="mt-1.5 inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-[var(--mw-accent-coral)]">
            <BellRing className="h-3 w-3" /> Suivi
          </p>
        )}
        {genre.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-x-2 gap-y-1">
            {genre.slice(0, 2).map((item) => <span key={item} className="text-[9px] font-semibold uppercase tracking-wider text-[var(--mw-text-secondary)]">{genreLabel(item)}</span>)}
          </div>
        )}

        {/* Quick action bar: 1-click read + 1-click + Ma liste */}
        <div className="relative z-20 mt-auto flex items-center gap-1.5 pt-3">
          {quickReadUrl ? (
            <AdultGatedLink
              to={quickReadUrl}
              contentRating={contentRating}
              onClick={(event) => event.stopPropagation()}
              className="flex h-8 flex-1 items-center justify-center gap-1 rounded-md bg-[var(--mw-accent-coral)] px-2 text-[11px] font-bold uppercase tracking-wide text-white transition-colors hover:bg-[#ff6671]"
              aria-label={`Lire ${title} maintenant`}
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" /> Lire
            </AdultGatedLink>
          ) : externalUrl ? (
            <Button size="sm" className="h-8 flex-1 bg-[var(--mw-accent-coral)] px-2 text-[11px] font-bold uppercase text-white" onClick={handleReadClick}>
              <BookOpen className="mr-1 h-3.5 w-3.5" /> Lire
            </Button>
          ) : null}

          {persistedFavoriteId !== undefined && (
            <button
              type="button"
              onClick={handleFavoriteClick}
              aria-pressed={Boolean(isFavorite)}
              aria-label={`${isFavorite ? 'Retirer' : 'Ajouter'} ${title} ${isFavorite ? 'de ma liste' : 'à ma liste'}`}
              className={`flex h-8 items-center justify-center gap-1 rounded-md border px-2 text-[10px] font-semibold transition-colors ${
                isFavorite
                  ? 'border-[var(--mw-accent-coral)]/60 bg-[var(--mw-accent-coral)]/15 text-white'
                  : 'border-white/15 bg-white/[0.04] text-white/75 hover:border-white/35 hover:text-white'
              }`}
            >
              {isFavorite ? <Check className="h-3 w-3 text-[var(--mw-accent-coral)]" /> : <Plus className="h-3 w-3" />}
              <span className="hidden sm:inline">{isFavorite ? 'Liste' : 'Liste'}</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
};

export default MangaCard;
