import { BookImage } from 'lucide-react';
import type { StripstreamConfig } from '@/domain/stripstream';
import { useStripstreamImage } from '@/hooks/useStripstream';

interface Props {
  config: StripstreamConfig;
  /** A cover URL from the series metadata (often an external https image). */
  coverUrl?: string | null;
  /** A book whose thumbnail stands in when there is no external cover. */
  bookId?: string | null;
  alt: string;
  className?: string;
}

/**
 * A cover from the reader's own server. External covers load as plain
 * images; thumbnails served by the instance need the token, so they are
 * fetched and shown as object URLs.
 */
export const StripstreamCover = ({ config, coverUrl, bookId, alt, className = '' }: Props) => {
  const external = coverUrl && /^https:\/\//i.test(coverUrl) ? coverUrl : null;
  const authedPath = external
    ? null
    : coverUrl && coverUrl.startsWith('/')
      ? coverUrl
      : bookId
        ? `/books/${encodeURIComponent(bookId)}/thumbnail`
        : null;
  const { src, failed } = useStripstreamImage(config, authedPath);
  const shown = external ?? src;

  return (
    <div className={`relative aspect-[2/3] overflow-hidden rounded-xl bg-white/5 ${className}`}>
      {shown ? (
        <img src={shown} alt={alt} loading="lazy" decoding="async" className="h-full w-full object-cover" />
      ) : (
        <div className={`flex h-full w-full items-center justify-center ${failed || !authedPath ? '' : 'animate-pulse'}`} aria-hidden="true">
          <BookImage className="h-8 w-8 text-white/20" />
        </div>
      )}
    </div>
  );
};
