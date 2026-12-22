import { useEffect, useRef, useState } from 'react';
import {
  isMangaDexProxyCover,
  MANGADEX_PROXY_PUBLISHABLE_KEY,
} from '@/integrations/mangadex/client';
import { fetchMemberImage, isMemberImage } from '@/integrations/common/memberImages';

const FALLBACK_COVER = '/cover-fallback.svg';

type MangaCoverProps = {
  src: string | null;
  alt: string;
  className?: string;
  loading?: 'eager' | 'lazy';
  deferProxy?: boolean;
  /** Fetch ahead of other images (the hero's active cover is the homepage LCP). */
  priority?: boolean;
};

const MangaCover = ({ src, alt, className, loading = 'lazy', deferProxy = false, priority = false }: MangaCoverProps) => {
  const imageRef = useRef<HTMLImageElement>(null);
  const [visible, setVisible] = useState(false);
  const shouldLoad = !deferProxy || loading === 'eager' || visible;
  useEffect(() => {
    if (shouldLoad || !imageRef.current) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setVisible(true); observer.disconnect(); }
    });
    observer.observe(imageRef.current);
    return () => observer.disconnect();
  }, [shouldLoad]);
  const requiresHeader = isMangaDexProxyCover(src) || isMemberImage(src);
  const [resolvedSource, setResolvedSource] = useState<string | null>(
    requiresHeader ? null : src,
  );

  useEffect(() => {
    if (!shouldLoad) return undefined;
    if (!src || !requiresHeader) {
      setResolvedSource(src);
      return undefined;
    }

    const controller = new AbortController();
    let objectUrl: string | null = null;

    const loadCover = async () => {
      try {
        const response = isMemberImage(src) ? await fetchMemberImage(src, controller.signal) : await fetch(src, {
          headers: { apikey: MANGADEX_PROXY_PUBLISHABLE_KEY },
          signal: controller.signal,
          // Fetch Priority API; not yet in TypeScript's RequestInit.
          ...(priority ? { priority: 'high' } : {}),
        } as RequestInit);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const blob = await response.blob();
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setResolvedSource(objectUrl);
      } catch {
        if (!controller.signal.aborted) setResolvedSource(null);
      }
    };

    setResolvedSource(null);
    void loadCover();

    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src, shouldLoad, priority, requiresHeader]);

  return (
    <img
      ref={imageRef}
      src={resolvedSource || FALLBACK_COVER}
      alt={alt}
      loading={loading}
      fetchPriority={priority ? 'high' : undefined}
      className={className}
      referrerPolicy="no-referrer"
      onError={() => {
        // Some covers' CDNs refuse hotlinks: try once through our image proxy before the placeholder.
        if (resolvedSource && /^https?:/.test(resolvedSource) && !resolvedSource.includes('/api/extract/image-proxy')) {
          setResolvedSource(`/api/extract/image-proxy?url=${encodeURIComponent(resolvedSource)}`);
        } else {
          setResolvedSource(null);
        }
      }}
    />
  );
};

export default MangaCover;
