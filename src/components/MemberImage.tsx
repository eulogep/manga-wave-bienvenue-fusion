import { useEffect, useState, type ImgHTMLAttributes } from 'react';
import { fetchMemberImage, isMemberImage } from '@/integrations/common/memberImages';

/** An <img> that also loads private library images, using the member's session. */
const MemberImage = ({ src, ...props }: ImgHTMLAttributes<HTMLImageElement>) => {
  const [loaded, setLoaded] = useState<{ src: string; shown: string } | null>(null);
  const isPrivate = isMemberImage(src);

  useEffect(() => {
    if (!src || !isMemberImage(src)) return undefined;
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
  }, [src]);

  return <img {...props} src={isPrivate ? (loaded?.src === src ? loaded.shown : undefined) : src} />;
};

export default MemberImage;
