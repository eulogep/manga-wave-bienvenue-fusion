import { readerAlias } from '@/domain/readerAlias';
import { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, MessageSquareHeart, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import {
  isReviewSpoilerLocked,
  MAX_REVIEW_LENGTH,
  normalizeReviewBody,
  type FriendReview,
} from '@/domain/friendsCircle';

type Props = {
  canonicalMangaId: number | null | undefined;
  readerMaxChapter?: number;
};

type ReviewRow = {
  id: string;
  user_id: string;
  author_label: string;
  canonical_manga_id: number;
  rating: number;
  body: string;
  has_spoilers: boolean;
  up_to_chapter: number;
  updated_at: string;
};

const reviewsTable = () => (supabase as unknown as {
  from: (name: string) => {
    select: (cols: string) => {
      eq: (col: string, val: number) => {
        order: (col2: string, opts: { ascending: boolean }) => Promise<{ data: ReviewRow[] | null; error: unknown }>;
      };
    };
    upsert: (row: Record<string, unknown>, opts?: { onConflict?: string }) => Promise<{ error: { message?: string } | null }>;
  };
}).from('friend_reviews');

export function FriendsReviewsSection({ canonicalMangaId, readerMaxChapter = 0 }: Props) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [reviews, setReviews] = useState<FriendReview[]>([]);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState('');
  const [hasSpoilers, setHasSpoilers] = useState(false);
  const [upToChapter, setUpToChapter] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadReviews = useCallback(async () => {
    if (!canonicalMangaId || !user) return;
    try {
      const { data, error } = await reviewsTable()
        .select('id, user_id, author_label, canonical_manga_id, rating, body, has_spoilers, up_to_chapter, updated_at')
        .eq('canonical_manga_id', canonicalMangaId)
        .order('updated_at', { ascending: false });
      if (error || !data) return;
      const mapped: FriendReview[] = data.map((row) => ({
        id: row.id,
        userId: row.user_id,
        authorLabel: row.author_label,
        canonicalMangaId: row.canonical_manga_id,
        rating: row.rating,
        body: row.body,
        hasSpoilers: row.has_spoilers,
        upToChapter: Number(row.up_to_chapter) || 0,
        updatedAt: row.updated_at,
      }));
      setReviews(mapped);
    } catch {
      // Migration V4.4 may not be applied yet.
    }
  }, [canonicalMangaId, user]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  if (!canonicalMangaId || !user) return null;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      const { error } = await reviewsTable().upsert({
        user_id: user.id,
        author_label: readerAlias(user.id),
        canonical_manga_id: canonicalMangaId,
        rating,
        body: normalizeReviewBody(body),
        has_spoilers: hasSpoilers,
        up_to_chapter: Number.parseFloat(upToChapter) || 0,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id,canonical_manga_id' });
      if (error) throw new Error(error.message || 'Publication impossible');
      toast({ title: 'Avis partagé avec le cercle !' });
      setBody('');
      await loadReviews();
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Avis non enregistré',
        description: error instanceof Error ? error.message : 'Vérifiez la migration V4.4.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mt-10 border-t border-white/10 pt-10" aria-labelledby="friends-reviews-heading">
      <div className="mb-5 flex items-center gap-2">
        <MessageSquareHeart className="h-5 w-5 text-[var(--mw-accent-coral)]" aria-hidden="true" />
        <h2 id="friends-reviews-heading" className="font-editorial text-2xl">
          Avis du cercle ({reviews.length})
        </h2>
      </div>

      <form onSubmit={handleSubmit} className="mb-6 space-y-3 rounded-xl border border-[var(--mw-border)] bg-[var(--mw-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1" role="group" aria-label="Note sur 5">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setRating(value)}
                className="p-1"
                aria-label={`${value} étoile${value > 1 ? 's' : ''}`}
              >
                <Star className={`h-5 w-5 ${value <= rating ? 'fill-amber-400 text-amber-400' : 'text-white/25'}`} />
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-white/75">
              <input
                type="checkbox"
                checked={hasSpoilers}
                onChange={(event) => setHasSpoilers(event.target.checked)}
                className="h-4 w-4 accent-[#ff4b33]"
              />
              Contient des spoilers
            </label>
            {hasSpoilers && (
              <Input
                type="number"
                min="0"
                step="1"
                value={upToChapter}
                onChange={(event) => setUpToChapter(event.target.value)}
                placeholder="Jusqu’au ch."
                className="h-8 w-28 border-white/15 bg-black/25 text-xs"
              />
            )}
          </div>
        </div>

        <Textarea
          value={body}
          maxLength={MAX_REVIEW_LENGTH}
          onChange={(event) => setBody(event.target.value)}
          placeholder="Partage ton avis avec tes amis…"
          rows={2}
          className="border-white/15 bg-black/25 text-sm text-white"
        />

        <div className="flex justify-end">
          <Button type="submit" size="sm" className="btn-gradient" disabled={submitting}>
            Publier mon avis
          </Button>
        </div>
      </form>

      {reviews.length > 0 && (
        <div className="space-y-3">
          {reviews.map((review) => {
            const locked = isReviewSpoilerLocked(review, readerMaxChapter) && !revealedIds.has(review.id);
            return (
              <article key={review.id} className="rounded-xl border border-white/10 bg-black/20 p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white">{review.authorLabel}{review.userId === user.id && ' (toi)'}</span>
                  <span className="flex items-center gap-0.5 text-amber-400 text-xs font-semibold">
                    {'★'.repeat(review.rating)}
                  </span>
                </div>
                {locked ? (
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-200">
                    <span className="inline-flex items-center gap-1.5">
                      <EyeOff className="h-3.5 w-3.5" />
                      Avis masqué (spoilers jusqu’au chapitre {review.upToChapter || '?'})
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs text-amber-100 hover:text-white"
                      onClick={() => setRevealedIds((prev) => new Set(prev).add(review.id))}
                    >
                      <Eye className="mr-1 h-3.5 w-3.5" /> Révéler
                    </Button>
                  </div>
                ) : (
                  <p className="text-sm text-white/80 whitespace-pre-line">{review.body || 'Note sans commentaire.'}</p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
