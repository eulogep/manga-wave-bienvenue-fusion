import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { fetchMemberImage, isMemberImage } from '@/integrations/common/memberImages';
import { getSource } from '@/integrations/sources';

type Options = {
  pages: string[] | undefined;
  currentPage: number;
  preloadCount: number;
  sourceId: string;
  nextChapterId?: string;
};

export function getPreloadIndices(total: number, current: number, ahead: number): number[] {
  if (total <= 0) return [];
  const start = Math.max(0, current - 1);
  const end = Math.min(total - 1, current + Math.max(1, ahead));
  return Array.from({ length: end - start + 1 }, (_, offset) => start + offset);
}

/** Reading the whole body is what puts the page in the browser cache. */
function preloadMemberImage(url: string, signal?: AbortSignal) {
  fetchMemberImage(url, signal).then((response) => response.blob()).catch(() => undefined);
}

export function useReaderPreloading({ pages, currentPage, preloadCount, sourceId, nextChapterId }: Options) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!pages?.length) return;
    const controller = new AbortController();
    const indices = getPreloadIndices(pages.length, currentPage, preloadCount);
    indices.filter((index) => isMemberImage(pages[index])).forEach((index) => preloadMemberImage(pages[index], controller.signal));
    const images = indices.filter((index) => !isMemberImage(pages[index])).map((index) => {
      const image = new Image();
      image.decoding = 'async';
      image.src = pages[index];
      return image;
    });
    return () => {
      controller.abort();
      images.forEach((image) => {
        image.src = '';
      });
    };
  }, [currentPage, pages, preloadCount]);

  useEffect(() => {
    if (!pages?.length || !nextChapterId) return;
    const threshold = Math.max(2, preloadCount);
    if (currentPage < pages.length - threshold) return;
    const source = getSource(sourceId);
    if (!source) return;
    let cancelled = false;

    queryClient.ensureQueryData({
      queryKey: ['reader', 'pages', sourceId, nextChapterId],
      queryFn: () => source.getPageUrls(nextChapterId),
      staleTime: 60 * 60 * 1000,
    }).then((nextPages) => {
      if (cancelled || nextPages.length === 0) return;
      if (isMemberImage(nextPages[0])) {
        preloadMemberImage(nextPages[0]);
        return;
      }
      const firstPage = new Image();
      firstPage.decoding = 'async';
      firstPage.src = nextPages[0];
    }).catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [currentPage, nextChapterId, pages, preloadCount, queryClient, sourceId]);
}
