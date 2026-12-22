import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  AlertCircle,
  SlidersHorizontal,
  Shuffle,
  ZoomOut,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  useChapterSourceAlternatives,
  useUniversalChapterPages,
  type ChapterSourceAlternative,
} from '@/hooks/useMangaReader';
import { useRecordReading } from '@/hooks/useReadingProgress';
import { useReaderPreferences, type ReaderMode, type ReadingDirection } from '@/hooks/useReaderPreferences';
import { useReaderPreloading } from '@/hooks/useReaderPreloading';
import { useSeriesReaderOverride } from '@/hooks/useSeriesReaderOverride';
import { useChapterBookmarks } from '@/hooks/useChapterBookmarks';
import ReaderSettingsPanel from '@/components/reader/ReaderSettingsPanel';
import { ChapterBookmarkDrawer } from '@/components/reader/ChapterBookmarkDrawer';
import { ReaderShortcutsModal } from '@/components/reader/ReaderShortcutsModal';
import { shouldFallbackHeightToWidth, type PageFitMeasurement } from '@/components/reader/pageFit';
import { isSameChapterId } from '@/domain/chapterMatching';
import { selectAutomaticFallback } from '@/domain/automaticFallback';
import { chapterNumberFromId, describeReaderFailure } from '@/domain/sourceFallback';
import { createReaderPageTransition, shouldHydrateReaderPage } from '@/domain/readerNavigation';
import { nextReaderSettingsState, shouldMountReaderSettings } from '@/domain/readerUiState';
import { buildSeriesReaderKey, resolveEffectiveReaderMode } from '@/domain/readerFormatPolicy';
import {
  buildImageFilterCss,
  computeDoublePageTarget,
  getVisibleDoublePages,
  isLandscapeSpread,
} from '@/domain/readerSpreadDetection';
import { deleteOfflineChapter, getAutoDeleteOfflineSetting } from '@/lib/offlineChapters';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import MemberImage from '@/components/MemberImage';
import InkBackdrop from '@/components/InkBackdrop';
import SeriesEndRecommendations from '@/components/reader/SeriesEndRecommendations';
import { getSource, type SourceChapter, type SourceType } from '@/integrations/sources';
import { formatChapterLabel } from '@/domain/documentMetadata';

type Props = {
  source: SourceType | string;
  chapterId: string;
  chapterTitle?: string;
  mangaId?: string;
  mangaTitle?: string;
  mangaAuthor?: string | null;
  mangaType?: string | null;
  coverImage?: string | null;
  chapters?: SourceChapter[];
  initialPage?: number;
  language?: string;
  onSelectChapter?: (chapterId: string) => void;
  triedSources?: string[];
  autoFallbackApplied?: boolean;
  onAutomaticSourceFallback?: (alternative: ChapterSourceAlternative, pageIndex: number) => void;
  onManualSourceSelection?: (alternative: ChapterSourceAlternative, pageIndex: number) => void;
  onPageChange?: (pageIndex: number) => void;
  fallbackNotice?: string | null;
  onClose?: () => void;
};

const MODE_LABELS: Record<ReaderMode, string> = {
  vertical: 'Vertical',
  webtoon: 'Webtoon',
  single_page: 'Page simple',
  double_page: 'Double page',
  manga_rtl: 'Manga RTL',
  comic_ltr: 'Comic LTR',
};

const BACKGROUND_COLORS = {
  ink: '#131216',
  night: '#1d1b21',
  paper: '#d9d4c8',
} as const;

const isEditableElement = (target: EventTarget | null) => {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
};

const UniversalReader = ({
  source,
  chapterId,
  chapterTitle,
  mangaId,
  mangaTitle,
  mangaAuthor,
  mangaType,
  coverImage,
  chapters = [],
  initialPage = 0,
  language = 'fr',
  onSelectChapter,
  triedSources = [],
  autoFallbackApplied = false,
  onAutomaticSourceFallback,
  onManualSourceSelection,
  onPageChange,
  fallbackNotice,
  onClose,
}: Props) => {
  const { data: pages, isLoading, isError, error, refetch } = useUniversalChapterPages(source, chapterId);
  const [currentPage, setCurrentPage] = useState(initialPage);
  // Pages whose image has arrived, so a slow page shows a spinner instead of an empty frame.
  const [loadedPageKeys, setLoadedPageKeys] = useState<Set<string>>(() => new Set());
  const markPageLoaded = useCallback((key: string) => {
    setLoadedPageKeys((current) => (current.has(key) ? current : new Set(current).add(key)));
  }, []);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [autoScrolling, setAutoScrolling] = useState(false);
  const [touchZoom, setTouchZoom] = useState(1);
  const [seamlessPending, setSeamlessPending] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [continuousPageCount, setContinuousPageCount] = useState(0);
  const [fallbackTargetSource, setFallbackTargetSource] = useState<string | null>(null);
  const [showFallbackSuccess, setShowFallbackSuccess] = useState(autoFallbackApplied);
  const [pageMeasurements, setPageMeasurements] = useState<Record<number, PageFitMeasurement>>({});
  const [viewport, setViewport] = useState(() => ({
    width: typeof window === 'undefined' ? 1024 : window.innerWidth,
    height: typeof window === 'undefined' ? 768 : window.innerHeight,
  }));

  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const continuousSentinelRef = useRef<HTMLDivElement>(null);
  const nextChapterSentinelRef = useRef<HTMLDivElement>(null);
  const resumedChapterRef = useRef<string>();
  const controlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seamlessTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const readerIdentityRef = useRef(`${source}:${chapterId}`);
  const pinchStartDistanceRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef(1);
  const lastTapAtRef = useRef(0);

  const { recordReading } = useRecordReading();
  const { preferences, updatePreferences, resetPreferences } = useReaderPreferences();

  const seriesKey = useMemo(
    () => buildSeriesReaderKey(String(source), mangaId, mangaTitle),
    [mangaId, mangaTitle, source],
  );
  const { override: seriesOverride, saveSeriesOverride, clearSeriesOverride } = useSeriesReaderOverride(seriesKey);
  const { bookmarks, saveBookmark, deleteBookmark } = useChapterBookmarks(seriesKey);

  const effectiveResolution = useMemo(
    () => resolveEffectiveReaderMode({
      globalMode: preferences.mode,
      globalDirection: preferences.readingDirection,
      autoFormatEnabled: preferences.autoFormatMode,
      mangaType,
      seriesOverride,
    }),
    [mangaType, preferences.autoFormatMode, preferences.mode, preferences.readingDirection, seriesOverride],
  );

  const effectiveMode = effectiveResolution.mode;
  const isContinuous = effectiveMode === 'vertical' || effectiveMode === 'webtoon';
  const isDoublePage = effectiveMode === 'double_page';
  const isDoublePageLayout = isDoublePage && viewport.width >= 640;
  const readingDirection: ReadingDirection = effectiveMode === 'manga_rtl'
    ? 'rtl'
    : effectiveMode === 'comic_ltr'
      ? 'ltr'
      : effectiveResolution.readingDirection;

  const pageStep = isDoublePageLayout ? 2 : 1;
  const showControls = controlsVisible || settingsOpen || bookmarksOpen || shortcutsOpen;
  const settingsVisible = shouldMountReaderSettings(settingsOpen);
  const imageFilter = useMemo(
    () => buildImageFilterCss({ brightness: preferences.brightness, warmth: preferences.warmth }),
    [preferences.brightness, preferences.warmth],
  );
  const effectiveZoom = Math.min(3, Math.max(0.5, preferences.zoom * touchZoom));

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
    controlsTimerRef.current = setTimeout(() => setControlsVisible(false), 2_400);
  }, []);

  useEffect(() => {
    revealControls();
    return () => {
      if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
    };
  }, [revealControls]);

  useEffect(() => {
    const updateViewport = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', updateViewport);
    window.visualViewport?.addEventListener('resize', updateViewport);
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.visualViewport?.removeEventListener('resize', updateViewport);
    };
  }, []);

  useEffect(() => {
    setPageMeasurements({});
    setTouchZoom(1);
    setAutoScrolling(false);
    setSeamlessPending(false);
    if (seamlessTimerRef.current) {
      clearTimeout(seamlessTimerRef.current);
      seamlessTimerRef.current = null;
    }
  }, [chapterId]);

  // Find index of current chapter in list
  const currentChapterIndex = chapters.findIndex((c) => isSameChapterId(c.id, chapterId));
  const hasNextChapter = currentChapterIndex > 0; // usually descending order
  const hasPrevChapter = currentChapterIndex >= 0 && currentChapterIndex < chapters.length - 1;
  const nextChapterId = hasNextChapter ? chapters[currentChapterIndex - 1].id : undefined;
  // Last chapter of a known chapter list: nothing comes next, so suggest other works.
  const isLastKnownChapter = chapters.length > 0 && currentChapterIndex === 0;

  useReaderPreloading({
    pages,
    currentPage,
    preloadCount: preferences.preloadCount,
    sourceId: String(source),
    nextChapterId,
  });

  useEffect(() => {
    const total = pages?.length || 0;
    const initialCount = Math.min(total, Math.max(initialPage + preferences.preloadCount + 1, preferences.preloadCount + 2));
    setContinuousPageCount(initialCount);
  }, [chapterId, initialPage, pages?.length, preferences.preloadCount]);

  useEffect(() => {
    if (!isContinuous || !continuousSentinelRef.current || !pages?.length) return;
    const sentinel = continuousSentinelRef.current;
    const observer = new IntersectionObserver((entries) => {
      if (!entries[0]?.isIntersecting) return;
      setContinuousPageCount((count) => Math.min(pages.length, count + Math.max(3, preferences.preloadCount)));
    }, { root: contentRef.current, rootMargin: '600px 0px', threshold: 0.01 });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [isContinuous, pages, preferences.preloadCount]);

  useEffect(() => {
    const root = contentRef.current;
    if (!isContinuous || !root) return;
    const pageElements = root.querySelectorAll<HTMLElement>('[data-reader-page]');
    if (pageElements.length === 0) return;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      const index = Number((visible?.target as HTMLElement | undefined)?.dataset.readerPage);
      if (Number.isInteger(index)) setCurrentPage(index);
    }, { root, threshold: [0.35, 0.6, 0.85] });
    pageElements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [continuousPageCount, isContinuous]);

  // Continuous auto-scroll loop (pauses cleanly at chapter end or on manual user gesture)
  useEffect(() => {
    if (!autoScrolling || !isContinuous) return;
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const container = contentRef.current;
      if (container) {
        const dt = Math.min(0.1, (now - lastTs) / 1000);
        lastTs = now;
        const maxScroll = container.scrollHeight - container.clientHeight;
        if (container.scrollTop >= maxScroll - 2) {
          setAutoScrolling(false);
          return;
        }
        container.scrollTop += preferences.autoScrollSpeed * dt;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [autoScrolling, isContinuous, preferences.autoScrollSpeed]);

  const currentChapterObj = chapters.find((c) => isSameChapterId(c.id, chapterId));
  const chapterNumber = currentChapterObj?.chapterNumber || '';
  const displayTitle = chapterTitle || currentChapterObj?.title || formatChapterLabel(chapterNumber) || 'Chapitre';
  const currentPageBookmark = useMemo(
    () => bookmarks.find((item) => isSameChapterId(item.chapterId, chapterId) && item.pageIndex === currentPage) || null,
    [bookmarks, chapterId, currentPage],
  );

  const alternativesQuery = useChapterSourceAlternatives(
    mangaTitle,
    chapterNumber || chapterNumberFromId(chapterId) || undefined,
    source,
    language,
    isError || settingsOpen,
    mangaId,
    triedSources,
  );
  const failure = describeReaderFailure({
    sourceName: getSource(source)?.displayName || String(source),
    chapterLabel: formatChapterLabel(chapterNumber || chapterNumberFromId(chapterId)),
    searching: alternativesQuery.isLoading,
    fallbackName: fallbackTargetSource,
    alternativeCount: alternativesQuery.data?.filter((alternative) => alternative.chapter).length ?? 0,
  });

  useEffect(() => {
    setFallbackTargetSource(null);
  }, [chapterId, source]);

  useEffect(() => {
    if (!autoFallbackApplied) return;
    setShowFallbackSuccess(true);
    const timer = window.setTimeout(() => setShowFallbackSuccess(false), 3_500);
    return () => window.clearTimeout(timer);
  }, [autoFallbackApplied, chapterId, source]);

  useEffect(() => {
    if (!isError || !onAutomaticSourceFallback || !alternativesQuery.data) return;
    const target = selectAutomaticFallback(alternativesQuery.data, String(source), triedSources, undefined, language);
    if (!target) return;

    // Anything finishing to load during this delay runs the effect again: it must reschedule, not give up.
    setFallbackTargetSource(target.sourceName);
    const timer = window.setTimeout(() => onAutomaticSourceFallback(target, currentPage), 700);
    return () => window.clearTimeout(timer);
  }, [alternativesQuery.data, currentPage, isError, language, onAutomaticSourceFallback, source, triedSources]);

  useEffect(() => {
    const readerIdentity = `${source}:${chapterId}`;
    if (!shouldHydrateReaderPage(readerIdentityRef.current, readerIdentity)) return;
    readerIdentityRef.current = readerIdentity;
    setCurrentPage(initialPage);
    resumedChapterRef.current = undefined;
  }, [chapterId, initialPage, source]);

  useEffect(() => {
    const resumeKey = `${chapterId}:${isContinuous}`;
    if (resumedChapterRef.current === resumeKey) return;
    const isModeSwitch = resumedChapterRef.current?.startsWith(`${chapterId}:`);
    const targetPage = isModeSwitch ? currentPage : initialPage;
    const frame = requestAnimationFrame(() => {
      if (isContinuous && targetPage > 0) {
        const page = contentRef.current?.querySelector<HTMLElement>(`[data-reader-page="${targetPage}"]`);
        if (!page) {
          setContinuousPageCount((count) => Math.min(
            pages?.length || count,
            Math.max(count, targetPage + preferences.preloadCount + 1),
          ));
          return;
        }
        page.scrollIntoView({ block: 'start' });
      } else if (contentRef.current) {
        contentRef.current.scrollTop = 0;
      }
      resumedChapterRef.current = resumeKey;
    });
    return () => cancelAnimationFrame(frame);
  }, [chapterId, continuousPageCount, currentPage, initialPage, isContinuous, pages?.length, preferences.preloadCount]);

  useEffect(() => {
    if (pages?.length && currentPage >= pages.length) {
      const clampedPage = pages.length - 1;
      setCurrentPage(clampedPage);
      onPageChange?.(clampedPage);
    }
  }, [currentPage, onPageChange, pages]);

  // Record progress when page or chapter changes + optional offline auto-delete on chapter finish
  useEffect(() => {
    if (pages && pages.length > 0 && mangaTitle && mangaId && chapterNumber) {
      recordReading.mutate({
        source: String(source),
        mangaId,
        mangaTitle,
        mangaAuthor,
        coverImage,
        chapterId,
        chapterNumber: chapterNumber || '',
        language,
        chapterTitle: displayTitle,
        pageIndex: currentPage,
        totalPages: pages.length,
      });
    }
  }, [chapterId, chapterNumber, coverImage, currentPage, displayTitle, language, mangaAuthor, mangaId, mangaTitle, pages, recordReading, source]);

  const cleanupOfflineIfFinished = useCallback(() => {
    if (pages && pages.length > 0 && currentPage >= pages.length - 1 && getAutoDeleteOfflineSetting()) {
      void deleteOfflineChapter(String(source), chapterId);
    }
  }, [chapterId, currentPage, pages, source]);

  const handleNextChapter = useCallback(() => {
    if (hasNextChapter && onSelectChapter) {
      cleanupOfflineIfFinished();
      onSelectChapter(chapters[currentChapterIndex - 1].id);
    }
  }, [cleanupOfflineIfFinished, hasNextChapter, onSelectChapter, chapters, currentChapterIndex]);

  const handlePrevChapter = useCallback(() => {
    if (hasPrevChapter && onSelectChapter) {
      onSelectChapter(chapters[currentChapterIndex + 1].id);
    }
  }, [hasPrevChapter, onSelectChapter, chapters, currentChapterIndex]);

  // V4-203: Seamless inter-chapter auto-advance in continuous vertical/webtoon modes
  useEffect(() => {
    if (
      !isContinuous
      || !preferences.seamlessNextChapter
      || !hasNextChapter
      || !pages?.length
      || continuousPageCount < pages.length
      || !nextChapterSentinelRef.current
    ) {
      return;
    }
    const sentinel = nextChapterSentinelRef.current;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) {
        setSeamlessPending(true);
        if (seamlessTimerRef.current) clearTimeout(seamlessTimerRef.current);
        seamlessTimerRef.current = setTimeout(() => {
          setSeamlessPending(false);
          handleNextChapter();
        }, 1_100);
      } else {
        setSeamlessPending(false);
        if (seamlessTimerRef.current) {
          clearTimeout(seamlessTimerRef.current);
          seamlessTimerRef.current = null;
        }
      }
    }, { root: contentRef.current, threshold: 0.8 });
    observer.observe(sentinel);
    return () => {
      observer.disconnect();
      if (seamlessTimerRef.current) {
        clearTimeout(seamlessTimerRef.current);
        seamlessTimerRef.current = null;
      }
    };
  }, [continuousPageCount, handleNextChapter, hasNextChapter, isContinuous, pages?.length, preferences.seamlessNextChapter]);

  const commitPage = useCallback((direction: 'previous' | 'next') => {
    const total = pages?.length || 0;
    const targetPage = isDoublePageLayout
      ? computeDoublePageTarget(currentPage, total, direction, pageMeasurements)
      : createReaderPageTransition(currentPage, total, direction, pageStep).pageIndex;
    if (targetPage === currentPage) return;
    setCurrentPage(targetPage);
    onPageChange?.(targetPage);
  }, [currentPage, isDoublePageLayout, onPageChange, pageMeasurements, pageStep, pages?.length]);

  const handlePrevPage = useCallback(() => {
    if (currentPage > 0) {
      commitPage('previous');
    } else if (hasPrevChapter) {
      handlePrevChapter();
    }
  }, [commitPage, currentPage, hasPrevChapter, handlePrevChapter]);

  const handleNextPage = useCallback(() => {
    const visibleCount = isDoublePageLayout && pages
      ? getVisibleDoublePages(currentPage, pages.length, pageMeasurements).length
      : 1;
    if (pages && currentPage + visibleCount < pages.length) {
      commitPage('next');
    } else if (hasNextChapter) {
      handleNextChapter();
    }
  }, [commitPage, currentPage, hasNextChapter, handleNextChapter, isDoublePageLayout, pageMeasurements, pages]);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  }, []);

  // Keyboard navigation & V4-204 shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditableElement(e.target)) return;

      if (e.key === 'Escape') {
        setShortcutsOpen(false);
        setBookmarksOpen(false);
        setSettingsOpen(false);
        return;
      }
      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((open) => !open);
        return;
      }
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
        return;
      }
      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setBookmarksOpen(false);
        setSettingsOpen((current) => nextReaderSettingsState(current, current ? 'close' : 'open'));
        return;
      }
      if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        setSettingsOpen(false);
        setBookmarksOpen((open) => !open);
        return;
      }
      if ((e.key === 'a' || e.key === 'A') && isContinuous) {
        e.preventDefault();
        setAutoScrolling((active) => !active);
        return;
      }

      revealControls();
      if (!isContinuous && !settingsOpen && !bookmarksOpen && !shortcutsOpen) {
        const nextKey = readingDirection === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
        const previousKey = readingDirection === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
        if (e.key === previousKey) {
          handlePrevPage();
        } else if (e.key === nextKey || e.key === ' ') {
          if (e.key === ' ') e.preventDefault();
          handleNextPage();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [bookmarksOpen, handleNextPage, handlePrevPage, isContinuous, readingDirection, revealControls, settingsOpen, shortcutsOpen, toggleFullscreen]);

  useEffect(() => {
    const handleFullscreenChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  // Touch pinch-to-zoom & double-tap zoom handlers (mobile-first V4-204)
  const handleTouchStartZoom = (event: React.TouchEvent) => {
    revealControls();
    if (autoScrolling) setAutoScrolling(false);
    if (event.touches.length === 2) {
      const dx = event.touches[0].clientX - event.touches[1].clientX;
      const dy = event.touches[0].clientY - event.touches[1].clientY;
      pinchStartDistanceRef.current = Math.hypot(dx, dy);
      pinchStartZoomRef.current = touchZoom;
    } else if (event.touches.length === 1) {
      const now = Date.now();
      if (now - lastTapAtRef.current < 280) {
        setTouchZoom((current) => (current > 1.05 ? 1 : 1.8));
        lastTapAtRef.current = 0;
      } else {
        lastTapAtRef.current = now;
      }
    }
  };

  const handleTouchMoveZoom = (event: React.TouchEvent) => {
    if (event.touches.length === 2 && pinchStartDistanceRef.current) {
      const dx = event.touches[0].clientX - event.touches[1].clientX;
      const dy = event.touches[0].clientY - event.touches[1].clientY;
      const distance = Math.hypot(dx, dy);
      const ratio = distance / pinchStartDistanceRef.current;
      const nextZoom = Math.min(2.6, Math.max(1, pinchStartZoomRef.current * ratio));
      setTouchZoom(Number(nextZoom.toFixed(2)));
    }
  };

  const handleTouchEndZoom = () => {
    pinchStartDistanceRef.current = null;
  };

  const progressPercent = pages && pages.length > 0 ? Math.round(((currentPage + 1) / pages.length) * 100) : 0;
  const visiblePageIndices = useMemo(() => {
    if (!pages || pages.length === 0) return [];
    if (isDoublePageLayout) {
      return getVisibleDoublePages(currentPage, pages.length, pageMeasurements);
    }
    return [currentPage];
  }, [currentPage, isDoublePageLayout, pageMeasurements, pages]);

  const showingSpreadSolo = isDoublePageLayout
    && visiblePageIndices.length === 1
    && isLandscapeSpread(pageMeasurements[visiblePageIndices[0]]);

  const usesWidthFit = (pageIndex: number) => {
    if (preferences.fitMode === 'width') return true;
    if (preferences.fitMode !== 'height') return false;
    const measurement = pageMeasurements[pageIndex];
    return measurement ? shouldFallbackHeightToWidth({ ...measurement, viewportWidth: viewport.width, viewportHeight: viewport.height }) : false;
  };

  const imageFitClass = (pageIndex: number) => usesWidthFit(pageIndex)
    ? 'h-auto w-full max-w-full flex-none object-contain'
    : preferences.fitMode === 'original'
      ? 'h-auto w-auto max-w-full flex-none object-contain'
      : 'h-auto w-auto max-w-full flex-none object-contain max-h-[calc(100dvh-8rem)]';

  const handleModeSelection = (mode: ReaderMode, direction: ReadingDirection) => {
    updatePreferences({ mode, readingDirection: direction });
    if (seriesOverride) {
      saveSeriesOverride(mode, direction);
    }
  };

  const handleSaveBookmark = (note: string) => {
    saveBookmark({
      seriesKey,
      source: String(source),
      mangaId: mangaId || '',
      mangaTitle: mangaTitle || displayTitle,
      chapterId,
      chapterNumber,
      language,
      pageIndex: currentPage,
      note,
    });
  };

  const handleJumpToBookmark = (bookmark: { chapterId: string; pageIndex: number }) => {
    setBookmarksOpen(false);
    if (isSameChapterId(bookmark.chapterId, chapterId)) {
      setCurrentPage(bookmark.pageIndex);
      onPageChange?.(bookmark.pageIndex);
      if (isContinuous) {
        const element = contentRef.current?.querySelector<HTMLElement>(`[data-reader-page="${bookmark.pageIndex}"]`);
        element?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }
      return;
    }
    if (onSelectChapter) {
      onSelectChapter(bookmark.chapterId);
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative h-[100dvh] w-full overflow-hidden bg-[var(--mw-background)] text-[var(--mw-text-primary)]"
      onPointerMove={revealControls}
      onPointerDown={revealControls}
      onTouchStart={handleTouchStartZoom}
      onTouchMove={handleTouchMoveZoom}
      onTouchEnd={handleTouchEndZoom}
      onWheel={() => {
        if (autoScrolling) setAutoScrolling(false);
      }}
      style={{ backgroundColor: BACKGROUND_COLORS[preferences.background] }}
    >
      {/* Reading Progress Line */}
      {pages && pages.length > 0 && (
        <div className="absolute top-0 left-0 right-0 h-1 bg-white/10 z-40">
          <div
            className="h-full bg-[var(--mw-brand-primary)] transition-all duration-200"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      )}

      {showFallbackSuccess && (
        <div role="status" aria-live="polite" className="fixed left-1/2 top-20 z-40 -translate-x-1/2 border border-emerald-400/30 bg-emerald-950/95 px-4 py-2 text-xs font-medium text-emerald-200 shadow-xl backdrop-blur-md">
          {fallbackNotice || 'Source alternative chargée.'}
        </div>
      )}

      {touchZoom > 1.05 && (
        <button
          type="button"
          onClick={() => setTouchZoom(1)}
          className="fixed bottom-24 right-4 z-40 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/80 px-3 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-md"
          aria-label="Réinitialiser le zoom tactile"
        >
          <ZoomOut className="h-3.5 w-3.5" />
          {Math.round(touchZoom * 100)}%
        </button>
      )}

      {/* Top Navigation Bar */}
      <div
        data-reader-chrome="top"
        data-visible={showControls}
        className="reader-top-toolbar absolute inset-x-0 top-0 z-30 flex min-h-16 items-center justify-between gap-3 border-b border-white/10 bg-[#131216]/95 px-3 py-2 backdrop-blur-md md:px-5"
      >
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          {onClose && (
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-11 shrink-0 text-white/70 hover:bg-white/10 hover:text-white"
              onClick={onClose}
              aria-label="Retour à la fiche manga"
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>
          )}
          <Badge className="hidden shrink-0 border border-[#ffb7c5]/35 bg-[#ffb7c5]/15 text-[#ffb7c5] capitalize min-[430px]:inline-flex">
            {source}
          </Badge>
          <div className="min-w-0">
            {mangaTitle && <p className="text-xs text-muted-foreground truncate">{mangaTitle}</p>}
            <h3 className="font-bold text-sm md:text-base truncate">{displayTitle}</h3>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {/* Chapter Selector Dropdown if chapters list is available */}
          {chapters.length > 0 && onSelectChapter && (
            <div className="hidden sm:block">
              <Select value={currentChapterObj?.id || chapterId} onValueChange={onSelectChapter}>
                <SelectTrigger className="h-8 text-xs bg-white/10 border-white/20 w-44">
                  <SelectValue placeholder="Choisir un chapitre" />
                </SelectTrigger>
                <SelectContent className="bg-manga-dark border-white/20 max-h-60">
                  {chapters.map((ch) => (
                    <SelectItem key={ch.id} value={ch.id} className="text-xs">
                      {formatChapterLabel(ch.chapterNumber)?.replace('Chapitre', 'Ch.') || 'Ch.'} {ch.title ? `— ${ch.title}` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {isContinuous && (
            <Button
              variant="ghost"
              size="icon"
              className={`h-11 w-11 ${autoScrolling ? 'text-[var(--mw-accent-coral)] bg-[var(--mw-accent-coral)]/15' : 'text-muted-foreground hover:text-white'}`}
              onClick={() => setAutoScrolling((active) => !active)}
              aria-label={autoScrolling ? 'Mettre en pause l’auto-scroll' : 'Lancer l’auto-scroll'}
              title="Auto-scroll (A)"
            >
              {autoScrolling ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </Button>
          )}

          <Button
            variant="ghost"
            size="icon"
            className={`h-11 w-11 ${currentPageBookmark ? 'text-[var(--mw-accent-coral)]' : 'text-muted-foreground hover:text-white'}`}
            onClick={() => {
              setSettingsOpen(false);
              setBookmarksOpen((open) => !open);
            }}
            aria-label="Signets et notes de la planche"
            title="Signets & notes (B)"
          >
            {currentPageBookmark ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="h-11 gap-2 px-3 text-[var(--mw-text-secondary)] hover:bg-white/10 hover:text-white"
            onClick={() => {
              setBookmarksOpen(false);
              setSettingsOpen((current) => nextReaderSettingsState(current, 'open'));
            }}
            aria-expanded={settingsOpen}
            aria-label="Ouvrir les réglages du lecteur"
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span className="hidden lg:inline">{MODE_LABELS[effectiveMode]}</span>
          </Button>

          {/* Fullscreen Button */}
          <Button
            variant="ghost"
            size="icon"
            className="h-11 w-11 text-muted-foreground hover:text-white"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Quitter le plein écran' : 'Passer en plein écran'}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
        </div>
      </div>

      {/* Main Content Area */}
      <div
        ref={contentRef}
        className="flex h-full flex-col items-center justify-start overflow-y-auto overscroll-contain px-0 pb-32 pt-16 sm:pb-16 md:px-4"
      >
        {isLoading && (
          <div className="py-24 text-center">
            <LoaderCircle className="h-10 w-10 animate-spin text-manga-electric mx-auto mb-4" />
            <p className="text-lg font-semibold">Chargement des pages…</p>
            <p className="text-sm text-muted-foreground mt-1">Source : {source}</p>
          </div>
        )}

        {isError && (
          <div className="max-w-md px-6 py-16 text-center" aria-live="polite">
            <AlertCircle className="h-12 w-12 text-destructive mx-auto mb-3" />
            <h4 className="mb-2 text-lg font-bold">
              {failure.title}
            </h4>
            <p className="mb-6 text-sm text-muted-foreground">
              {failure.body}
            </p>
            {!alternativesQuery.isLoading && !fallbackTargetSource && error?.message && (
              <details className="mb-5 text-left text-xs text-white/60">
                <summary className="cursor-pointer">Détail technique</summary>
                <p className="mt-2 break-words">{error.message}</p>
              </details>
            )}
            <Button className="btn-gradient" onClick={() => refetch()}>
              <RefreshCw className="h-4 w-4 mr-2" /> Réessayer
            </Button>
            {mangaTitle && (
              <div className="mt-8 pt-6 border-t border-white/10 text-left">
                <div className="flex items-center gap-2 mb-3">
                  <Shuffle className="h-4 w-4 text-manga-electric" />
                  <h5 className="font-semibold text-sm">Changer de source</h5>
                </div>
                {alternativesQuery.isLoading ? (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                    Recherche du chapitre sur les autres sources…
                  </div>
                ) : alternativesQuery.data?.length ? (
                  <div className="space-y-2">
                    {alternativesQuery.data.map((alternative, alternativeIndex) => {
                      const target = alternative.chapter
                        ? `/read/${encodeURIComponent(alternative.source)}/${encodeURIComponent(alternative.mangaId)}/${encodeURIComponent(alternative.chapter.id)}`
                        : `/manga/${encodeURIComponent(alternative.mangaId)}?source=${encodeURIComponent(alternative.source)}`;
                      return (
                        <Button
                          key={`${alternative.source}-${alternative.mangaId}`}
                          variant="outline"
                          size="sm"
                          className="w-full justify-between border-white/20 text-xs"
                          asChild
                        >
                          <Link to={target}>
                            <span className="flex min-w-0 flex-col items-start">
                              <span className="truncate">{alternative.sourceName}</span>
                              <span className="text-xs font-normal text-white/60">
                                {alternativeIndex === 0 && alternative.chapter ? 'Recommandée · ' : ''}Score {Math.round(alternative.sourceScore)}/100
                              </span>
                            </span>
                            <span className={alternative.chapter ? 'text-emerald-400' : 'text-amber-400'}>
                              {alternative.chapter
                                ? `Chapitre ${alternative.chapter.chapterNumber} disponible`
                                : 'Voir les chapitres'}
                            </span>
                          </Link>
                        </Button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-muted-foreground">
                      Ce chapitre exact n’a pas été retrouvé automatiquement sur une autre source.
                    </p>
                    <Button variant="outline" size="sm" className="w-full border-white/20 text-xs" asChild>
                      <Link to={`/search?q=${encodeURIComponent(mangaTitle)}`}>
                        Rechercher sur toutes les sources
                      </Link>
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {!isLoading && !isError && (!pages || pages.length === 0) && (
          <div className="py-16 text-center text-muted-foreground">
            <p className="text-base">Aucune page trouvée pour ce chapitre.</p>
          </div>
        )}

        {/* PAGED MODES */}
        {!isLoading && !isError && pages && pages.length > 0 && !isContinuous && (
          <div className="flex min-h-full w-full flex-col items-center justify-center gap-6">
            <div
              className={`group relative flex w-full cursor-pointer select-none items-start justify-center ${
                isDoublePageLayout ? 'max-w-[min(96vw,1500px)]' : 'max-w-5xl'
              } ${readingDirection === 'rtl' ? 'flex-row-reverse' : 'flex-row'}`}
              style={{ gap: `${preferences.pageGap}px` }}
              onClick={(e) => {
                if (touchZoom > 1.05) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const clickX = e.clientX - rect.left;
                const clickedLeft = clickX < rect.width / 2;
                const goNext = readingDirection === 'rtl' ? clickedLeft : !clickedLeft;
                if (goNext) handleNextPage();
                else handlePrevPage();
              }}
            >
              {visiblePageIndices.map((pageIndex) => (
                <MemberImage
                  key={`${chapterId}-${pageIndex}`}
                  src={pages[pageIndex]}
                  alt={`Page ${pageIndex + 1}`}
                  referrerPolicy="no-referrer"
                  className={`border border-white/10 shadow-2xl ${imageFitClass(pageIndex)}`}
                  data-fit-mode={usesWidthFit(pageIndex) ? 'width' : preferences.fitMode}
                  data-fit-fallback={preferences.fitMode === 'height' && usesWidthFit(pageIndex) ? 'width' : undefined}
                  data-spread-solo={showingSpreadSolo ? 'true' : undefined}
                  style={{
                    filter: imageFilter,
                    maxWidth: isDoublePageLayout && !showingSpreadSolo && visiblePageIndices.length === 2
                      ? 'calc(50% - 4px)'
                      : undefined,
                    transform: `scale(${effectiveZoom})`,
                    transformOrigin: 'center top',
                  }}
                  loading="eager"
                  onLoad={(event) => {
                    markPageLoaded(`${chapterId}-${pageIndex}`);
                    const image = event.currentTarget;
                    const rect = image.getBoundingClientRect();
                    const measurement = {
                      naturalWidth: image.naturalWidth,
                      naturalHeight: image.naturalHeight,
                      renderedWidth: rect.width,
                      renderedHeight: rect.height,
                    };
                    setPageMeasurements((current) => {
                      const previous = current[pageIndex];
                      if (previous
                        && previous.naturalWidth === measurement.naturalWidth
                        && previous.naturalHeight === measurement.naturalHeight
                        && Math.abs(previous.renderedWidth - measurement.renderedWidth) < 1
                        && Math.abs(previous.renderedHeight - measurement.renderedHeight) < 1) return current;
                      return { ...current, [pageIndex]: measurement };
                    });
                  }}
                  onError={(event) => {
                    const target = event.currentTarget;
                    const currentSrc = target.src;
                    if (!currentSrc.startsWith('blob:') && !currentSrc.includes('/api/extract/image-proxy') && pages[pageIndex]) {
                      target.src = `/api/extract/image-proxy?url=${encodeURIComponent(pages[pageIndex])}`;
                    }
                  }}
                />
              ))}

              {visiblePageIndices.some((pageIndex) => !loadedPageKeys.has(`${chapterId}-${pageIndex}`)) && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center" role="status" aria-live="polite">
                  <span className="flex items-center gap-2 rounded-full bg-black/60 px-4 py-2 text-xs text-white/80 backdrop-blur-sm">
                    <LoaderCircle className="h-4 w-4 animate-spin text-[var(--mw-accent-blue)]" aria-hidden="true" /> Chargement de la page…
                  </span>
                </div>
              )}
              {/* Hover Navigation Indicators */}
              <div className="absolute inset-y-0 left-0 w-1/4 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-start pl-4 pointer-events-none">
                <span className="p-2 rounded-full bg-black/70 text-white backdrop-blur-sm shadow">
                  <ChevronLeft className="h-6 w-6" />
                </span>
              </div>
              <div className="absolute inset-y-0 right-0 w-1/4 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-end pr-4 pointer-events-none">
                <span className="p-2 rounded-full bg-black/70 text-white backdrop-blur-sm shadow">
                  <ChevronRight className="h-6 w-6" />
                </span>
              </div>
            </div>

            {isLastKnownChapter && currentPage + pageStep >= pages.length && <SeriesEndRecommendations mangaTitle={mangaTitle} />}

            {/* Bottom Controls */}
            <div
              data-reader-chrome="bottom"
              data-visible={showControls}
              className="reader-bottom-controls fixed inset-x-0 bottom-0 z-30 flex min-h-16 flex-col items-center justify-center gap-2 border-t border-white/10 bg-[#131216]/95 px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:flex-row sm:flex-wrap"
            >
              {hasPrevChapter && (
                <Button
                  variant="outline"
                  size="sm"
                  className="hidden h-11 border-white/20 text-xs sm:inline-flex"
                  onClick={handlePrevChapter}
                >
                  Chapitre précédent
                </Button>
              )}

              <div className="flex w-full items-center justify-center gap-2 sm:contents">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-11 min-w-11 border-white/20 px-3 text-xs"
                  disabled={currentPage === 0 && !hasPrevChapter}
                  onClick={handlePrevPage}
                  aria-label="Page précédente"
                >
                  <ChevronLeft className="h-4 w-4 min-[430px]:mr-1" />
                  <span className="hidden min-[430px]:inline">Précédente</span>
                </Button>

                <span className="whitespace-nowrap rounded-md bg-white/10 px-2 py-2 text-[11px] font-medium sm:px-3 sm:text-xs">
                  Page {currentPage + 1} / {pages.length} ({progressPercent}%)
                </span>

                <Button
                  variant="outline"
                  size="sm"
                  className="h-11 min-w-11 border-white/20 px-3 text-xs"
                  disabled={currentPage >= pages.length - 1 && !hasNextChapter}
                  onClick={handleNextPage}
                  aria-label="Page suivante"
                >
                  <span className="hidden min-[430px]:inline">Suivante</span>
                  <ChevronRight className="h-4 w-4 min-[430px]:ml-1" />
                </Button>
              </div>

              {(hasPrevChapter || hasNextChapter) && (
                <div className="flex w-full items-center justify-center gap-2 sm:hidden">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-11 flex-1 border-white/20 text-xs"
                    disabled={!hasPrevChapter}
                    onClick={handlePrevChapter}
                  >
                    <ChevronLeft className="mr-1 h-4 w-4" /> Chap. précédent
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-11 flex-1 border-white/20 text-xs"
                    disabled={!hasNextChapter}
                    onClick={handleNextChapter}
                  >
                    Chap. suivant <ChevronRight className="ml-1 h-4 w-4" />
                  </Button>
                </div>
              )}

              {hasNextChapter && (
                <Button
                  variant="outline"
                  size="sm"
                  className="hidden h-11 border-white/20 text-xs sm:inline-flex"
                  onClick={handleNextChapter}
                >
                  Chapitre suivant
                </Button>
              )}
            </div>
          </div>
        )}

        {/* CONTINUOUS MODES */}
        {!isLoading && !isError && pages && pages.length > 0 && isContinuous && (
          <div
            className="flex w-full max-w-3xl flex-col items-center"
            style={{ gap: effectiveMode === 'webtoon' ? 0 : `${preferences.pageGap}px` }}
          >
            {pages.slice(0, continuousPageCount).map((url, idx) => (
              <div key={`${chapterId}-${idx}`} data-reader-page={idx} className="relative w-full flex justify-center">
                <MemberImage
                  src={url}
                  alt={`Page ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className={`h-auto w-full object-contain shadow-lg ${effectiveMode === 'webtoon' ? '' : 'rounded-lg border border-white/5'}`}
                  style={{ filter: imageFilter, transform: `scale(${effectiveZoom})`, transformOrigin: 'center top' }}
                  loading="lazy"
                  onError={(e) => {
                    const target = e.currentTarget;
                    const currentSrc = target.src;
                    if (!currentSrc.startsWith('blob:') && !currentSrc.includes('/api/extract/image-proxy')) {
                      target.src = `/api/extract/image-proxy?url=${encodeURIComponent(url)}`;
                    }
                  }}
                />
                <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/60 backdrop-blur-sm text-xs text-white/70">
                  {idx + 1}/{pages.length}
                </span>
              </div>
            ))}

            {continuousPageCount < pages.length && (
              <div
                ref={continuousSentinelRef}
                className="flex h-24 w-full items-center justify-center gap-2 text-sm text-[var(--mw-text-secondary)]"
              >
                <LoaderCircle className="h-4 w-4 animate-spin text-[var(--mw-accent-blue)]" />
                Chargement de la suite…
              </div>
            )}

            {/* End of chapter buttons + Seamless Next Chapter sentinel */}
            <div
              ref={nextChapterSentinelRef}
              className="relative isolate mt-6 flex min-h-[320px] w-full flex-col items-center justify-center gap-5 overflow-hidden bg-[#131216] px-3 py-14"
            >
              <InkBackdrop mood="choc" tone="night" layoutKey="end" />
              {seamlessPending && hasNextChapter && (
                <div className="flex items-center gap-3 rounded-full border border-[var(--mw-accent-coral)]/40 bg-[var(--mw-accent-coral)]/10 px-4 py-2 text-xs text-white">
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin text-[var(--mw-accent-coral)]" />
                  <span>Passage au chapitre suivant…</span>
                  <button
                    type="button"
                    className="underline text-white/75 hover:text-white"
                    onClick={() => {
                      setSeamlessPending(false);
                      if (seamlessTimerRef.current) {
                        clearTimeout(seamlessTimerRef.current);
                        seamlessTimerRef.current = null;
                      }
                    }}
                  >
                    Annuler
                  </button>
                </div>
              )}
              <div className="text-center text-white" data-quiet>
                <p className="text-sm text-white/75">Fin du {formatChapterLabel(chapters[currentChapterIndex]?.chapterNumber)?.toLowerCase() || 'chapitre'}. Ta page est enregistrée.</p>
                {currentChapterIndex >= 0 && <p className="mt-3 font-editorial text-3xl md:text-4xl">
                  {hasNextChapter ? `La suite : ${formatChapterLabel(chapters[currentChapterIndex - 1].chapterNumber)?.toLowerCase() || 'chapitre suivant'}` : 'Tu es à jour !'}
                </p>}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {hasPrevChapter && (
                  <Button variant="outline" className="border-white/20" onClick={handlePrevChapter}>
                    Chapitre précédent
                  </Button>
                )}
                {hasNextChapter && (
                  <Button className="btn-gradient" onClick={handleNextChapter}>
                    Chapitre suivant
                  </Button>
                )}
              </div>
            </div>
            {isLastKnownChapter && continuousPageCount >= pages.length && <SeriesEndRecommendations mangaTitle={mangaTitle} />}
          </div>
        )}
      </div>

      {settingsVisible && typeof document !== 'undefined' && createPortal(
        <div data-reader-settings-state="open">
          <button
            type="button"
            className="fixed inset-0 z-50 bg-black/55"
            onClick={() => setSettingsOpen((current) => nextReaderSettingsState(current, 'close'))}
            aria-label="Fermer les réglages"
          />
          <ReaderSettingsPanel
            preferences={preferences}
            effectiveMode={effectiveMode}
            effectiveDirection={readingDirection}
            modeOrigin={effectiveResolution.origin}
            onChange={updatePreferences}
            onSelectMode={handleModeSelection}
            onSaveSeriesOverride={() => saveSeriesOverride(effectiveMode, readingDirection)}
            onClearSeriesOverride={clearSeriesOverride}
            onOpenShortcuts={() => {
              setSettingsOpen(false);
              setShortcutsOpen(true);
            }}
            onReset={resetPreferences}
            onClose={() => setSettingsOpen((current) => nextReaderSettingsState(current, 'close'))}
            currentSource={String(source)}
            currentSourceLanguage={language || getSource(source)?.lang || 'und'}
            sourceAlternatives={alternativesQuery.data || []}
            sourceAlternativesLoading={alternativesQuery.isLoading}
            onSelectSource={(alternative) => {
              setSettingsOpen((current) => nextReaderSettingsState(current, 'close'));
              onManualSourceSelection?.(alternative, currentPage);
            }}
          />
        </div>,
        document.fullscreenElement || document.body,
      )}

      {bookmarksOpen && typeof document !== 'undefined' && createPortal(
        <div>
          <button
            type="button"
            className="fixed inset-0 z-50 bg-black/55"
            onClick={() => setBookmarksOpen(false)}
            aria-label="Fermer les signets"
          />
          <ChapterBookmarkDrawer
            chapterNumber={chapterNumber}
            currentPage={currentPage}
            existingForCurrentPage={currentPageBookmark}
            bookmarks={bookmarks}
            onSave={handleSaveBookmark}
            onDelete={deleteBookmark}
            onJumpTo={handleJumpToBookmark}
            onClose={() => setBookmarksOpen(false)}
          />
        </div>,
        document.fullscreenElement || document.body,
      )}

      {shortcutsOpen && typeof document !== 'undefined' && createPortal(
        <ReaderShortcutsModal onClose={() => setShortcutsOpen(false)} />,
        document.fullscreenElement || document.body,
      )}
    </div>
  );
};

export default UniversalReader;
