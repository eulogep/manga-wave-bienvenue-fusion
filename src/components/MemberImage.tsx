import { useEffect, useRef, useState, type ImgHTMLAttributes } from 'react';
import { fetchMemberImage, isMemberImage } from '@/integrations/common/memberImages';

// scrollMargin is what widens the zone inside a scrolling container such as the reader.
const NEARBY = { rootMargin: '1200px 0px', scrollMargin: '1200px 0px' };

/** An <img> that also loads private library images, using the member's session. */
const MemberImage = ({ src, loading, style, ...props }: ImgHTMLAttributes<HTMLImageElement>) => {
  const [loaded, setLoaded] = useState<{ src: string; shown: string } | null>(null);
  const isPrivate = isMemberImage(src);
  const imageRef = useRef<HTMLImageElement>(null);
  const [near, setNear] = useState(false);
  const shouldFetch = isPrivate && (loading !== 'lazy' || near);
  const shown = isPrivate ? (loaded?.src === src ? loaded.shown : undefined) : src;

  // The browser's own lazy loading does not apply to our fetch, so wait here instead.
  useEffect(() => {
    if (!isPrivate || shouldFetch || !imageRef.current) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setNear(true);
    }, NEARBY);
    observer.observe(imageRef.current);
    return () => observer.disconnect();
  }, [isPrivate, shouldFetch]);

  useEffect(() => {
    if (!src || !shouldFetch) return undefined;
    const controller = new AbortController();
    let objectUrl: string | null = null;
    fetchMemberImage(src, controller.signal)
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setLoaded({ src, shown: objectUrl });
      })
      // Falling back to the plain address lets the caller's own onError run.
      .catch(() => { if (!controller.signal.aborted) setLoaded({ src, shown: src }); });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src, shouldFetch]);

  return (
    <img
      {...props}
      ref={imageRef}
      src={shown}
      loading={isPrivate ? 'eager' : loading}
      // Empty images have no height: without this, every waiting page would count as visible.
      style={isPrivate && loading === 'lazy' && !shown ? { ...style, minHeight: '100vh' } : style}
    />
  );
};

export default MemberImage;
