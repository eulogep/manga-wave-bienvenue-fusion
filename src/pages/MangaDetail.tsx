import { useEffect, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BellRing,
  BookOpen,
  CalendarDays,
  ExternalLink,
  Globe2,
  Heart,
  Languages,
  LoaderCircle,
  Star,
  Play,
  Share2,
  Shuffle,
} from 'lucide-react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import InkBackdrop from '@/components/InkBackdrop';
import { moodForGenres } from '@/domain/mangaMood';
import MangaCover from '@/components/MangaCover';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useMangaDexChapters, useMangaDexDetail } from '@/hooks/useMangaDex';
import { useOriginMangaDetail } from '@/hooks/useOriginManga';
import {
  useChapterSourceAlternatives,
  useUniversalMangaDetail,
  useUniversalMangaChapters,
} from '@/hooks/useMangaReader';
import { useCanonicalMangaEntry } from '@/hooks/useCanonicalMangaEntry';
import SimilarWorksSection from '@/components/SimilarWorksSection';
import { cleanSynopsis, contentRatingLabel, readableAliases } from '@/domain/detailPresentation';
import JikanDetailSection from '@/components/jikan/JikanDetailSection';
import type { MangaDexChapter } from '@/integrations/mangadex/client';
import type { OriginMangaChapter } from '@/integrations/originmanga/client';
import { getSource, type SourceChapter, type SourceType } from '@/integrations/sources';
import { useAuth } from '@/hooks/useAuth';
import { useCanonicalFollow, useCanonicalMangaId } from '@/hooks/useFollows';
import { useFavorites, useManga } from '@/hooks/useManga';
import { useToast } from '@/hooks/use-toast';
import { useChapterBookmarks } from '@/hooks/useChapterBookmarks';
import { buildSeriesReaderKey } from '@/domain/readerFormatPolicy';
import { buildBookmarkReaderUrl } from '@/domain/chapterBookmarks';
import { FriendsReviewsSection } from '@/components/FriendsReviewsSection';
import { PreviouslyOnRecapCard } from '@/components/PreviouslyOnRecapCard';
import {
  canonicalAliases,
  canonicalMetadataSourceLabel,
  canonicalOriginLabel,
  canonicalTypeLabel,
} from '@/domain/canonicalDetailPresentation';
import { discoveryTypeBadgeClass } from '@/domain/discoveryPresentation';
import ChapterListV2 from '@/components/ChapterListV2';
import { firstReadableChapter as findFirstReadableChapter } from '@/domain/chapterList';
import { isAdultContentRating, useAdultConfirmation } from '@/hooks/useAdultConfirmation';
import { useDocumentMetadata } from '@/hooks/useDocumentMetadata';
import { AddToListMenu } from '@/components/lists/AddToListMenu';
import { buildCanonicalMangaUrl, formatDocumentTitle } from '@/domain/documentMetadata';
import { useContinueReading } from '@/hooks/useReadingProgress';
import { buildReaderLocation } from '@/domain/readerNavigation';
import { findMangaResumeProgress } from '@/domain/mangaResume';
import { genreLabel, normalizeGenres } from '@/domain/genres';
import { formatChapterLabel } from '@/domain/documentMetadata';

const languageOptions = [
  { code: 'fr', label: 'Français' },
  { code: 'en', label: 'English' },
  { code: 'ja', label: '日本語' },
  { code: 'es-la', label: 'Español (Latinoamérica)' },
];

const statusLabels: Record<string, string> = {
  ongoing: 'En cours',
  completed: 'Terminé',
  hiatus: 'En pause',
  cancelled: 'Annulé',
  unknown: 'Inconnu',
};

const DETAIL_FOCUS = { x: 0.15, y: 0.4 };

const MangaDetail = () => {
  const { id: routeId = '' } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  const continueReading = useContinueReading();
  const { confirmed: adultConfirmed, confirm: confirmAdult } = useAdultConfirmation();
  const requestedSource = searchParams.get('source') as SourceType | null;

  const [language, setLanguage] = useState('fr');
  const [chapterOffset, setChapterOffset] = useState(0);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const canonicalEntry = useCanonicalMangaEntry(requestedSource ? undefined : routeId, language);
  const canonicalResolution = canonicalEntry.resolutionQuery.data;
  const source = (requestedSource || canonicalResolution?.source || '') as SourceType;
  const id = requestedSource ? routeId : canonicalResolution?.mangaId || '';
  const loadDirectProvider = Boolean(requestedSource && id);
  const canonicalFollowIdentity = useCanonicalMangaId(
    canonicalEntry.numericId,
    source || undefined,
    id || undefined,
  );
  const follow = useCanonicalFollow(canonicalFollowIdentity.data);
  const { favorites } = useManga();
  const { toggleFavorite } = useFavorites();
  const isFavorited = Boolean(
    canonicalFollowIdentity.data && favorites.includes(canonicalFollowIdentity.data),
  );

  // MangaDex Queries
  const isMangaDex = source === 'mangadex';
  const {
    data: mangaDexData,
    isLoading: isMangaDexLoading,
    isError: isMangaDexError,
    error: mangaDexError,
    refetch: refetchMangaDex,
  } = useMangaDexDetail(loadDirectProvider && isMangaDex ? id : undefined);

  const {
    data: mangaDexChaptersData,
    isLoading: isMangaDexChaptersLoading,
    isError: isMangaDexChaptersError,
    error: mangaDexChaptersError,
    refetch: refetchMangaDexChapters,
  } = useMangaDexChapters(loadDirectProvider && isMangaDex ? id : undefined, {
    translatedLanguage: language,
    offset: chapterOffset,
    limit: 100,
  });

  // OriginManga Queries
  const isOriginManga = source === 'originmanga';
  const {
    data: originMangaData,
    isLoading: isOriginLoading,
    isError: isOriginError,
    error: originError,
    refetch: refetchOrigin,
  } = useOriginMangaDetail(loadDirectProvider && isOriginManga ? id : undefined);

  // Universal Source Queries (Comick, CrunchyScan, etc.)
  const isUniversal = !isMangaDex && !isOriginManga;
  const {
    data: universalData,
    isLoading: isUniversalLoading,
    isError: isUniversalError,
    error: universalError,
    refetch: refetchUniversal,
  } = useUniversalMangaDetail(loadDirectProvider && isUniversal ? source : '', loadDirectProvider && isUniversal ? id : undefined);

  const {
    data: universalChaptersData,
    isLoading: isUniversalChaptersLoading,
    isError: isUniversalChaptersError,
    error: universalChaptersError,
    refetch: refetchUniversalChapters,
  } = useUniversalMangaChapters(loadDirectProvider && isUniversal ? source : '', loadDirectProvider && isUniversal ? id : undefined);

  // Normalized manga object
  const canonicalCatalog = canonicalEntry.catalogQuery.data;
  const resolvedCanonicalManga = canonicalResolution?.manga;
  const manga = !requestedSource && canonicalCatalog
    ? {
        id: String(canonicalCatalog.canonical_id),
        title: canonicalCatalog.title || resolvedCanonicalManga?.title || 'Manga',
        aliases: canonicalAliases(canonicalCatalog.title, canonicalCatalog.alternative_titles),
        description: canonicalCatalog.description || resolvedCanonicalManga?.synopsis || '',
        coverImageUrl: canonicalCatalog.cover || resolvedCanonicalManga?.coverUrl || null,
        author: canonicalCatalog.author || resolvedCanonicalManga?.author || 'Auteur non renseigné',
        artist: canonicalCatalog.artist || resolvedCanonicalManga?.artist || null,
        type: canonicalCatalog.type,
        countryOfOrigin: canonicalCatalog.country_of_origin,
        status: canonicalCatalog.status || resolvedCanonicalManga?.status || 'unknown',
        genres: canonicalCatalog.genres || resolvedCanonicalManga?.genres || [],
        themes: resolvedCanonicalManga?.themes || [],
        year: resolvedCanonicalManga?.year || null,
        rating: canonicalCatalog.rating,
        contentRating: canonicalCatalog.content_rating || resolvedCanonicalManga?.contentRating || null,
        lastChapter: resolvedCanonicalManga?.lastChapter || canonicalResolution?.chapters[0]?.chapterNumber || null,
        updatedAt: canonicalCatalog.metadata_updated_at || canonicalCatalog.source_updated_at || resolvedCanonicalManga?.updatedAt || null,
        metadataSource: canonicalMetadataSourceLabel(canonicalCatalog.metadata_source),
        metadataConfidence: canonicalCatalog.metadata_confidence,
        sourceCount: canonicalCatalog.source_count,
        externalUrl: resolvedCanonicalManga?.externalUrl || undefined,
        sourceName: getSource(source)?.displayName || 'Source automatique',
      }
    : isOriginManga
    ? originMangaData
      ? {
          id: originMangaData.id,
          title: originMangaData.title,
          aliases: [] as string[],
          description: originMangaData.synopsis || '',
          coverImageUrl: originMangaData.coverUrl,
          author: originMangaData.author || 'Auteur non renseigné',
          artist: originMangaData.artist,
          type: null,
          countryOfOrigin: null,
          status: originMangaData.status.toLowerCase() || 'ongoing',
          genres: originMangaData.genres,
          themes: [] as string[],
          year: null,
          rating: null,
          contentRating: null,
          lastChapter: originMangaData.chapters[0]?.chapterNumber || null,
          updatedAt: null,
          metadataSource: null,
          metadataConfidence: null,
          sourceCount: 1,
          externalUrl: `https://www.originmanga.com/manga.php?id=${id}`,
          sourceName: 'OriginManga (FR)',
        }
      : null
    : isUniversal
    ? universalData
      ? {
          id: universalData.id,
          title: universalData.title,
          aliases: [] as string[],
          description: universalData.synopsis || '',
          coverImageUrl: universalData.coverUrl,
          author: universalData.author || 'Auteur non renseigné',
          artist: universalData.artist,
          type: null,
          countryOfOrigin: null,
          status: universalData.status.toLowerCase() || 'ongoing',
          genres: universalData.genres,
          themes: [] as string[],
          year: universalData.year || null,
          rating: null,
          contentRating: universalData.contentRating || null,
          lastChapter: universalData.lastChapter || null,
          updatedAt: null,
          metadataSource: null,
          metadataConfidence: null,
          sourceCount: 1,
          externalUrl: universalData.externalUrl || undefined,
          sourceName: source.toUpperCase(),
        }
      : null
    : mangaDexData
    ? {
        ...mangaDexData,
        aliases: [] as string[],
        type: null,
        countryOfOrigin: null,
        rating: null,
        metadataSource: null,
        metadataConfidence: null,
        sourceCount: 1,
        sourceName: 'MangaDex',
      }
    : null;

  const isLoading = !requestedSource
    ? canonicalEntry.catalogQuery.isLoading
    : isOriginManga ? isOriginLoading : isUniversal ? isUniversalLoading : isMangaDexLoading;
  const isError = !requestedSource
    ? canonicalEntry.catalogQuery.isError || (!canonicalEntry.catalogQuery.isLoading && !canonicalCatalog)
    : isOriginManga ? isOriginError : isUniversal ? isUniversalError : isMangaDexError;
  const error = !requestedSource
    ? canonicalEntry.catalogQuery.error as Error | null
    : isOriginManga ? originError : isUniversal ? (universalError as Error) : mangaDexError;

  const retry = () => {
    if (!requestedSource) {
      void canonicalEntry.catalogQuery.refetch();
      void canonicalEntry.rankingQuery.refetch();
      void canonicalEntry.resolutionQuery.refetch();
    } else if (isOriginManga) {
      void refetchOrigin();
    } else if (isUniversal) {
      void refetchUniversal();
      void refetchUniversalChapters();
    } else {
      void refetchMangaDex();
      void refetchMangaDexChapters();
    }
  };

  const handleStartReadingChapter = (chapter: { id: string; language?: string }) => {
    if (!source || !id || !manga) return;
    const readerLanguage = chapter.language || (isOriginManga ? 'fr' : language);
    const readerParams = new URLSearchParams({ lang: readerLanguage, page: '0', title: manga.title });
    if (manga.author) readerParams.set('author', manga.author);
    if (manga.type) readerParams.set('type', manga.type);
    navigate(`/read/${encodeURIComponent(source)}/${encodeURIComponent(id)}/${encodeURIComponent(chapter.id)}?${readerParams}`);
  };

  const seriesReaderKey = buildSeriesReaderKey(source, id, manga?.title);
  const { bookmarks: seriesBookmarks, deleteBookmark: deleteSeriesBookmark } = useChapterBookmarks(seriesReaderKey);

  const handleToggleFavorite = async () => {
    if (!user) {
      const redirect = encodeURIComponent(`${location.pathname}${location.search}`);
      navigate(`/auth?redirect=${redirect}`);
      return;
    }
    if (!canonicalFollowIdentity.data) return;
    try {
      await toggleFavorite.mutateAsync(canonicalFollowIdentity.data);
      toast({
        title: isFavorited ? 'Retiré des favoris' : 'Ajouté aux favoris',
        description: isFavorited
          ? `${manga?.title || 'Cette œuvre'} a été retirée de tes favoris.`
          : `${manga?.title || 'Cette œuvre'} est maintenant dans tes favoris.`,
      });
    } catch {
      toast({
        variant: 'destructive',
        title: 'Impossible de modifier les favoris',
        description: 'Réessaie dans un instant.',
      });
    }
  };

  const handleFollow = async () => {
    if (!user) {
      const redirect = encodeURIComponent(`${location.pathname}${location.search}`);
      navigate(`/auth?redirect=${redirect}`);
      return;
    }
    if (!canonicalFollowIdentity.data) {
      toast({ variant: 'destructive', title: 'Suivi indisponible', description: 'Ce manga ne possède pas encore d’identité canonique.' });
      return;
    }
    const nextFollowing = !follow.isFollowing;
    try {
      await follow.setFollowing(nextFollowing);
      toast({
        title: nextFollowing ? 'Manga suivi' : 'Suivi arrêté',
        description: nextFollowing
          ? 'Manga Wave surveillera les prochains chapitres.'
          : 'Les prochaines sorties ne seront plus surveillées.',
      });
    } catch {
      toast({
        variant: 'destructive',
        title: 'Impossible de modifier le suivi',
        description: 'Votre état précédent a été restauré.',
      });
    }
  };

  // Convert OriginManga chapters to universal list if needed
  const originChaptersList: SourceChapter[] = (!requestedSource && isOriginManga
    ? canonicalResolution?.chapters || []
    : originMangaData?.chapters || []).map((ch: OriginMangaChapter | SourceChapter) => ({
    id: ch.id,
    source: 'originmanga' as const,
    mangaId: id,
    chapterNumber: ch.chapterNumber,
    title: ch.title,
    date: ch.date,
    externalUrl: 'url' in ch ? ch.url : ch.externalUrl,
    language: 'language' in ch ? ch.language : 'fr',
  }));

  const universalChaptersList: SourceChapter[] = !requestedSource && isUniversal
    ? canonicalResolution?.chapters || []
    : universalChaptersData || [];

  const mangaDexChaptersList: SourceChapter[] = !requestedSource && isMangaDex
    ? canonicalResolution?.chapters || []
    : (mangaDexChaptersData?.chapters || []).map((ch: MangaDexChapter) => ({
    id: ch.id,
    source: 'mangadex' as const,
    mangaId: id,
    chapterNumber: ch.chapter || '',
    volume: ch.volume,
    title: ch.title,
    date: ch.readableAt,
    scanlationGroup: ch.scanlationGroups.join(', ') || null,
    scanlationGroups: ch.scanlationGroups,
    pageCount: ch.pageCount,
    language: ch.translatedLanguage,
    externalUrl: ch.externalUrl || ch.mangaDexUrl,
      }));

  const readableChapters = isOriginManga
    ? originChaptersList
    : isUniversal
      ? universalChaptersList
      : mangaDexChaptersList;
  const firstReadableChapter = findFirstReadableChapter(readableChapters);
  const resumeProgress = manga ? findMangaResumeProgress(continueReading.data || [], {
    canonicalMangaId: canonicalFollowIdentity.data || canonicalEntry.numericId,
    title: manga.title,
  }) : null;
  const resumeUrl = resumeProgress ? buildReaderLocation({
    source: resumeProgress.source,
    mangaId: resumeProgress.mangaId,
    chapterId: resumeProgress.chapterId,
    language: resumeProgress.language || language,
    pageIndex: resumeProgress.pageIndex,
    mangaTitle: resumeProgress.mangaTitle,
    mangaAuthor: resumeProgress.mangaAuthor,
  }) : null;
  // Homepage sends an intent; P1 resolution and the adult gate remain authoritative.
  const requestedRead = searchParams.get('read') === '1' && !requestedSource;
  const firstChapterId = firstReadableChapter?.id;
  const firstChapterLanguage = firstReadableChapter?.language || language;
  const readingAllowed = Boolean(manga && (!isAdultContentRating(manga.contentRating) || adultConfirmed));
  useEffect(() => {
    if (!requestedRead || !readingAllowed || !canonicalResolution || !firstChapterId) return;
    const params = new URLSearchParams({ lang: firstChapterLanguage, page: '0', title: canonicalResolution.manga.title });
    if (canonicalResolution.manga.author) params.set('author', canonicalResolution.manga.author);
    navigate(`/read/${encodeURIComponent(canonicalResolution.source)}/${encodeURIComponent(canonicalResolution.mangaId)}/${encodeURIComponent(firstChapterId)}?${params}`, { replace: true });
  }, [requestedRead, readingAllowed, canonicalResolution, firstChapterId, firstChapterLanguage, navigate]);
  const sourceOptionsQuery = useChapterSourceAlternatives(
    manga?.title,
    firstReadableChapter?.chapterNumber || manga?.lastChapter || undefined,
    source,
    language,
    sourcesOpen && Boolean(manga?.title && source),
    // Lets the list use the editions our catalogue already knows, whatever their title.
    id || undefined,
  );

  const isAdultGated = Boolean(manga && isAdultContentRating(manga.contentRating) && !adultConfirmed);
  const shareCanonicalId = canonicalFollowIdentity.data || canonicalEntry.numericId;
  const canonicalShareUrl = buildCanonicalMangaUrl(
    window.location.origin,
    shareCanonicalId || routeId,
  ) || window.location.href;
  useDocumentMetadata(
    isLoading ? null : formatDocumentTitle(
      isError || !manga ? 'Fiche manga indisponible' : isAdultGated ? 'Contenu réservé aux adultes' : manga.title,
    ),
    manga && !isAdultGated ? manga.description : null,
    {
      canonicalUrl: canonicalShareUrl,
      imageUrl: manga && !isAdultGated ? manga.coverImageUrl : null,
      type: manga && !isAdultGated ? 'article' : 'website',
    },
  );

  const copyShareLink = async () => {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(canonicalShareUrl);
        return;
      } catch {
        // Older browsers and denied clipboard permissions use the local fallback below.
      }
    }
    const input = document.createElement('textarea');
    input.value = canonicalShareUrl;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.append(input);
    input.select();
    const copied = document.execCommand('copy');
    input.remove();
    if (!copied) throw new Error('copy failed');
  };

  const handleShare = async () => {
    if (!manga || isAdultGated) return;
    const shareData = {
      title: manga.title,
      text: `Découvrez ${manga.title} sur Manga Wave.`,
      url: canonicalShareUrl,
    };
    if (navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    try {
      await copyShareLink();
      toast({ title: 'Lien copié', description: `La fiche de ${manga.title} est prête à être partagée.` });
    } catch {
      toast({ variant: 'destructive', title: 'Partage indisponible', description: 'Impossible de copier le lien pour le moment.' });
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 section-padding py-12" aria-busy="true">
          <div className="container mx-auto animate-pulse space-y-6">
            <div className="h-5 bg-white/10 rounded w-40" />
            <div className="grid md:grid-cols-[260px_1fr] gap-10">
              <div className="aspect-[3/4] bg-white/10 rounded-2xl" />
              <div className="space-y-5">
                <div className="h-12 bg-white/10 rounded w-3/4" />
                <div className="h-5 bg-white/10 rounded w-1/3" />
                <div className="h-28 bg-white/10 rounded" />
              </div>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (isError || !manga) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 section-padding py-12">
          <div className="container mx-auto max-w-2xl rounded-2xl border border-destructive/40 bg-destructive/10 p-8 text-center">
            <h1 className="font-editorial text-2xl  mb-3">Fiche manga indisponible</h1>
            <p className="text-muted-foreground mb-6">{error?.message || 'Ce titre ne peut pas être chargé.'}</p>
            <div className="flex justify-center gap-4">
              <Button className="btn-gradient" onClick={retry}>Réessayer</Button>
              <Button variant="outline" className="border-white/30" asChild>
                <Link to="/search">Revenir à la recherche</Link>
              </Button>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (isAdultGated) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 section-padding py-12" data-testid="manga-detail-adult-gate">
          <div className="container mx-auto max-w-xl rounded-2xl border border-[var(--mw-border)] bg-[var(--mw-surface)] p-8 text-center">
            <h1 className="font-editorial text-2xl  mb-3">Contenu réservé aux adultes</h1>
            <p className="text-muted-foreground mb-6">
              « {manga.title} » est classé contenu explicite (érotique). Confirmez que vous avez 18 ans ou plus pour afficher sa fiche.
            </p>
            <div className="flex flex-wrap justify-center gap-4">
              <Button variant="outline" className="border-white/30" onClick={() => navigate(-1)}>Retour</Button>
              <Button className="btn-gradient" onClick={confirmAdult}>J’ai 18 ans ou plus</Button>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const formattedUpdatedAt = manga.updatedAt
    ? new Intl.DateTimeFormat('fr-FR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date(manga.updatedAt))
    : null;
  const typeLabel = canonicalTypeLabel(manga.type);
  const originLabel = canonicalOriginLabel(manga.countryOfOrigin);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--mw-background)]">
      <Header />
      <main className="flex-1 section-padding py-10 md:py-14" data-testid="manga-detail-v2">
        <div className="container mx-auto space-y-10">
          <Link
            to="/search"
            className="inline-flex items-center text-sm text-muted-foreground hover:text-white transition-colors"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Retour à la recherche
          </Link>

          {/* MANGA OVERVIEW SECTION */}
          <section className="relative isolate grid grid-cols-1 gap-8 overflow-hidden border-2 border-[var(--mw-text-primary)] p-5 pb-14 md:grid-cols-[260px_1fr] md:p-8 lg:grid-cols-[300px_1fr] lg:gap-12" aria-labelledby="manga-title">
            <InkBackdrop mood={moodForGenres(normalizeGenres(manga.genres)).key} tone="night" focus={DETAIL_FOCUS} />
            <div className="mx-auto md:mx-0 w-full max-w-[300px]">
              <MangaCover
                src={manga.coverImageUrl}
                alt={`Couverture de ${manga.title}`}
                className="aspect-[3/4] w-full border-[3px] border-[var(--mw-text-primary)] object-cover shadow-[10px_10px_0_var(--mw-accent-coral)]"
              />
            </div>

            <div data-quiet>
              <div className="flex flex-wrap gap-2 mb-4">
                {typeLabel && (
                  <Badge className={`border-0 ${discoveryTypeBadgeClass(manga.type)}`}>{typeLabel}</Badge>
                )}
                <Badge variant="secondary" className="bg-white/10 text-white border-0">
                  {statusLabels[manga.status] || manga.status}
                </Badge>
                {originLabel && (
                  <Badge variant="outline" className="border-white/15 text-white/75">
                    <Globe2 className="mr-1 h-3 w-3" aria-hidden="true" /> {originLabel}
                  </Badge>
                )}
                {manga.contentRating && (
                  <Badge variant="secondary" className="bg-white/10 text-white border-0">
                    {contentRatingLabel(manga.contentRating)}
                  </Badge>
                )}
              </div>

              <h1 id="manga-title" className="mb-4 break-words font-editorial text-4xl font-semibold leading-tight md:text-5xl">{manga.title}</h1>
              <p className="text-lg text-muted-foreground mb-6">
                Par <span className="text-white font-medium">{manga.author}</span>
                {manga.artist && manga.artist !== manga.author && (
                  <> · Illustrations : <span className="text-white font-medium">{manga.artist}</span></>
                )}
              </p>

              {readableAliases(manga.aliases).length > 0 && (
                <p className="mb-6 text-sm leading-6 text-white/60" data-testid="canonical-aliases">
                  <span className="font-semibold text-white/65">Aussi connu sous :</span> {readableAliases(manga.aliases).join(' · ')}
                </p>
              )}

              <div className="flex flex-wrap gap-2 mb-7">
                {normalizeGenres(manga.genres).map((genre) => (
                  <Badge key={genre} variant="secondary" className="bg-white/10 text-white/90 border-0">
                    {genreLabel(genre)}
                  </Badge>
                ))}
                {manga.themes?.map((theme) => (
                  <Badge key={theme} variant="outline" className="border-manga-electric/50 text-manga-electric">
                    {theme}
                  </Badge>
                ))}
              </div>

              <p className="text-muted-foreground leading-7 whitespace-pre-line max-w-4xl mb-8">
                {cleanSynopsis(manga.description) || 'Aucun synopsis disponible pour ce titre.'}
              </p>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
                <div className="border border-[var(--mw-border)] bg-black/15 p-4">
                  <Star className="h-5 w-5 text-manga-gold mb-2" />
                  <p className="text-xs text-muted-foreground">Note</p>
                  <p className="font-semibold">{manga.rating == null ? 'Non renseignée' : `${manga.rating.toFixed(1)} / 10`}</p>
                </div>
                <div className="border border-[var(--mw-border)] bg-[var(--mw-surface)] p-4">
                  <CalendarDays className="h-5 w-5 text-manga-pink mb-2" />
                  <p className="text-xs text-muted-foreground">Année</p>
                  <p className="font-semibold">{manga.year || 'Non renseignée'}</p>
                </div>
                <div className="border border-[var(--mw-border)] bg-black/15 p-4">
                  <Shuffle className="h-5 w-5 text-manga-coral mb-2" />
                  <p className="text-xs text-muted-foreground">Éditions disponibles</p>
                  <p className="font-semibold" data-testid="canonical-source-count">{manga.sourceCount || 'Aucune confirmée'}</p>
                </div>
                <div className="border border-[var(--mw-border)] bg-[var(--mw-surface)] p-4">
                  <BookOpen className="h-5 w-5 text-manga-electric mb-2" />
                  <p className="text-xs text-muted-foreground">Dernier chapitre</p>
                  <p className="font-semibold">
                    {formatChapterLabel(manga.lastChapter) || 'Non renseigné'}
                  </p>
                </div>
                {formattedUpdatedAt && (
                  <div className="border border-[var(--mw-border)] bg-[var(--mw-surface)] p-4">
                    <CalendarDays className="h-5 w-5 text-manga-gold mb-2" />
                    <p className="text-xs text-muted-foreground">Mis à jour</p>
                    <p className="font-semibold text-sm">{formattedUpdatedAt}</p>
                  </div>
                )}
              </div>

              {manga.metadataSource && (
                <p className="mb-6 text-xs text-white/60" data-testid="canonical-provenance">
                  Fiche vérifiée via {manga.metadataSource}
                  {formattedUpdatedAt ? ` · ${formattedUpdatedAt}` : ''}
                </p>
              )}

              {resumeProgress && resumeUrl && (
                <div className="mb-6 max-w-2xl border border-[var(--mw-accent-blue)]/35 bg-[var(--mw-accent-blue)]/10 p-4" data-testid="manga-resume-state">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold first-letter:uppercase text-[var(--mw-accent-blue)]">Lecture en cours</p>
                      <p className="mt-1 font-semibold text-white">
                        {formatChapterLabel(resumeProgress.chapterNumber)} · page {resumeProgress.pageIndex + 1}/{resumeProgress.totalPages}
                      </p>
                    </div>
                    <span className="text-sm font-bold text-white">{resumeProgress.progressPercent}%</span>
                  </div>
                  <div className="mt-3 h-1.5 overflow-hidden bg-white/10" aria-hidden="true">
                    <div
                      className="h-full bg-[var(--mw-accent-coral)]"
                      style={{ width: `${Math.min(100, Math.max(0, resumeProgress.progressPercent))}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-3">
                {resumeProgress && resumeUrl ? (
                  <Button className="btn-gradient" asChild>
                    <Link to={resumeUrl} aria-label={`Reprendre ${manga.title}, chapitre ${resumeProgress.chapterNumber}, page ${resumeProgress.pageIndex + 1}`}>
                      <Play className="h-4 w-4 mr-2" />
                      {resumeProgress.chapterNumber ? `Reprendre · Ch. ${resumeProgress.chapterNumber}` : 'Reprendre la lecture'}
                    </Link>
                  </Button>
                ) : firstReadableChapter ? (
                  <Button
                    className="btn-gradient"
                    aria-label="Commencer la lecture"
                    onClick={() => {
                      handleStartReadingChapter({
                        id: firstReadableChapter.id,
                        language: firstReadableChapter.language,
                      });
                    }}
                  >
                    <Play className="h-4 w-4 mr-2" />
                    {firstReadableChapter.chapterNumber ? `Commencer · Ch. ${firstReadableChapter.chapterNumber}` : 'Commencer la lecture'}
                  </Button>
                ) : null}

                {resumeProgress && firstReadableChapter && (
                  <Button
                    variant="outline"
                    className="border-white/20"
                    onClick={() => handleStartReadingChapter({
                      id: firstReadableChapter.id,
                      language: firstReadableChapter.language,
                    })}
                  >
                    Depuis le début
                  </Button>
                )}

                {canonicalFollowIdentity.data && (
                  <Button
                    type="button"
                    variant={isFavorited ? 'secondary' : 'outline'}
                    className={isFavorited
                      ? 'border border-rose-400/70 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30'
                      : 'border-white/20'}
                    onClick={() => void handleToggleFavorite()}
                    disabled={toggleFavorite.isPending}
                    aria-pressed={isFavorited}
                    aria-label={isFavorited ? `Retirer ${manga.title} des favoris` : `Ajouter ${manga.title} aux favoris`}
                  >
                    <Heart className={`mr-2 h-4 w-4 ${isFavorited ? 'fill-current' : ''}`} aria-hidden="true" />
                    Favori
                  </Button>
                )}

                {canonicalFollowIdentity.data && (
                  <Button
                    type="button"
                    variant={follow.isFollowing ? 'secondary' : 'outline'}
                    className={follow.isFollowing
                      ? 'border border-[var(--mw-accent-coral)] bg-[var(--mw-accent-coral)]/15 text-white hover:bg-[var(--mw-accent-coral)]/25'
                      : 'border-white/20'}
                    onClick={() => void handleFollow()}
                    disabled={follow.isUpdating}
                    aria-pressed={follow.isFollowing}
                    aria-label={follow.isFollowing ? `Ne plus suivre ${manga.title}` : `Suivre ${manga.title}`}
                  >
                    <BellRing className="mr-2 h-4 w-4" />
                    {follow.isFollowing ? 'Suivi' : 'Suivre'}
                  </Button>
                )}

                {canonicalFollowIdentity.data && (
                  <AddToListMenu canonicalMangaId={canonicalFollowIdentity.data} title={manga.title} />
                )}

                <Button
                  type="button"
                  variant="outline"
                  className="border-white/20"
                  onClick={() => void handleShare()}
                  aria-label={`Partager ${manga.title}`}
                >
                  <Share2 className="mr-2 h-4 w-4" aria-hidden="true" />
                  Partager
                </Button>

                {manga.externalUrl && (
                  <Button variant="outline" className="border-white/20" asChild>
                    <a href={manga.externalUrl} target="_blank" rel="noreferrer">
                      Voir la source officielle
                      <ExternalLink className="h-4 w-4 ml-2" />
                    </a>
                  </Button>
                )}

                <Button
                  variant="outline"
                  className="border-white/20"
                  onClick={() => setSourcesOpen((open) => !open)}
                  aria-expanded={sourcesOpen}
                  aria-controls="manga-source-options"
                >
                  <Shuffle className="mr-2 h-4 w-4" />
                  Changer de source
                </Button>
              </div>

              {!requestedSource && canonicalEntry.resolutionQuery.isLoading && (
                <p className="mt-4 flex items-center gap-2 text-xs text-white/55" aria-live="polite">
                  <LoaderCircle className="h-4 w-4 animate-spin" /> Recherche de la meilleure édition disponible…
                </p>
              )}
              {!requestedSource && canonicalEntry.resolutionQuery.isError && (
                <div className="mt-4 flex flex-wrap items-center gap-3 border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-100" role="status">
                  <span>Les informations du manga restent disponibles, mais aucun chapitre ne peut être chargé pour le moment.</span>
                  <button type="button" className="font-bold underline underline-offset-2" onClick={() => void canonicalEntry.resolutionQuery.refetch()}>
                    Réessayer
                  </button>
                </div>
              )}

              {sourcesOpen && (
                <div id="manga-source-options" className="mt-4 max-w-2xl border border-[var(--mw-border)] bg-[var(--mw-surface)] p-3" aria-live="polite">
                  <div className="mb-2 flex min-h-14 items-center justify-between gap-3 border border-emerald-400/25 bg-emerald-500/10 px-3 py-2">
                    <span>
                      <span className="block text-sm font-semibold">{manga.sourceName}</span>
                      <span className="block text-[11px] text-white/60">Source actuellement affichée</span>
                    </span>
                    <span className="text-xs font-bold first-letter:uppercase text-emerald-300">Active</span>
                  </div>

                  {sourceOptionsQuery.isLoading && (
                    <p className="flex items-center gap-2 px-2 py-4 text-xs text-white/55">
                      <LoaderCircle className="h-4 w-4 animate-spin" /> Recherche des sources disponibles…
                    </p>
                  )}

                  <div className="space-y-2">
                    {(sourceOptionsQuery.data || []).map((alternative, index) => (
                      <Link
                        key={`${alternative.source}-${alternative.mangaId}`}
                        to={`/manga/${encodeURIComponent(alternative.mangaId)}?source=${encodeURIComponent(alternative.source)}`}
                        className="flex min-h-14 items-center justify-between gap-3 border border-[var(--mw-border)] bg-black/10 px-3 py-2 transition-colors hover:border-white/30"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold">{alternative.sourceName}</span>
                          <span className="block text-[11px] text-white/60">
                            {alternative.language.toUpperCase()} · {alternative.available ? 'Chapitre disponible' : 'Autres chapitres à consulter'}
                          </span>
                          <span className="block text-xs text-white/60">
                            Dernier succès : {alternative.lastSuccessfulRequest
                              ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(alternative.lastSuccessfulRequest))
                              : 'pas encore mesuré'}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs font-bold first-letter:uppercase text-[var(--mw-accent-blue)]">
                          {index === 0 && alternative.available ? 'Recommandée' : 'Disponible'}
                        </span>
                      </Link>
                    ))}
                  </div>

                  {!sourceOptionsQuery.isLoading && sourceOptionsQuery.data?.length === 0 && (
                    <p className="px-2 py-4 text-xs text-white/60">Aucune autre source correspondante n’a été trouvée.</p>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* CHAPTERS LIST SECTION */}
          <section className="pt-10 border-t border-white/10">
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-5 mb-7">
              <div>
                <p className="text-manga-electric font-medium mb-2">Lecture en ligne</p>
                <h2 id="chapter-list-heading" className="font-editorial text-3xl">Chapitres disponibles</h2>
                <p className="text-muted-foreground mt-2">
                  Choisissez un chapitre et Manga Wave ouvrira automatiquement l’édition disponible.
                </p>
              </div>

              {isMangaDex && (
                <div className="w-full md:w-64 space-y-2">
                  <label
                    htmlFor="chapter-language"
                    className="text-sm text-muted-foreground inline-flex items-center gap-2"
                  >
                    <Languages className="h-4 w-4" /> Langue de lecture
                  </label>
                  <Select
                    value={language}
                    onValueChange={(nextLanguage) => {
                      setLanguage(nextLanguage);
                      setChapterOffset(0);
                    }}
                  >
                    <SelectTrigger id="chapter-language" className="bg-white/10 border-white/20">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-manga-dark border-white/20">
                      {languageOptions.map((option) => (
                        <SelectItem key={option.code} value={option.code}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <ChapterListV2
              chapters={readableChapters}
              isLoading={!requestedSource
                ? canonicalEntry.resolutionQuery.isLoading
                : isOriginManga
                  ? isOriginLoading
                  : isUniversal
                    ? isUniversalChaptersLoading
                    : isMangaDexChaptersLoading}
              errorMessage={!requestedSource
                ? canonicalEntry.resolutionQuery.isError
                  ? canonicalEntry.resolutionQuery.error.message
                  : null
                : isUniversal && isUniversalChaptersError
                  ? (universalChaptersError as Error).message
                  : isMangaDex && isMangaDexChaptersError
                    ? mangaDexChaptersError.message
                    : null}
              emptyMessage={isMangaDex
                ? 'Essayez une autre langue dans le sélecteur ci-dessus.'
                : 'Aucun chapitre lisible n’a été trouvé pour ce titre.'}
              onRetry={retry}
              onRead={handleStartReadingChapter}
              mangaTitle={manga.title}
              coverImage={manga.coverImageUrl}
              total={loadDirectProvider && isMangaDex ? mangaDexChaptersData?.total : readableChapters.length}
              offset={loadDirectProvider && isMangaDex ? chapterOffset : 0}
              remotePageSize={100}
              onPreviousPage={loadDirectProvider && isMangaDex ? () => {
                setChapterOffset((offset) => Math.max(0, offset - 100));
                document.getElementById('chapter-list-heading')?.scrollIntoView({ behavior: 'smooth' });
              } : undefined}
              onNextPage={loadDirectProvider && isMangaDex ? () => {
                setChapterOffset((offset) => offset + 100);
                document.getElementById('chapter-list-heading')?.scrollIntoView({ behavior: 'smooth' });
              } : undefined}
            />

          </section>

          {seriesBookmarks.length > 0 && (
            <section className="mt-10 border-t border-white/10 pt-10" aria-labelledby="series-bookmarks-heading">
              <p className="text-manga-electric font-medium mb-1 text-xs">Notes & planches</p>
              <h2 id="series-bookmarks-heading" className="font-editorial text-2xl mb-5">
                Mes signets ({seriesBookmarks.length})
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {seriesBookmarks.map((bookmark) => (
                  <div
                    key={bookmark.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-[var(--mw-border)] bg-[var(--mw-surface)] p-4"
                  >
                    <Link
                      to={buildBookmarkReaderUrl(bookmark)}
                      className="min-w-0 flex-1 transition-colors hover:text-[var(--mw-accent-coral-soft)]"
                    >
                      <p className="text-sm font-semibold text-white">
                        {formatChapterLabel(bookmark.chapterNumber) || 'Chapitre —'} · Page {bookmark.pageIndex + 1}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                        {bookmark.note || 'Reprendre directement sur cette planche'}
                      </p>
                    </Link>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-9 text-xs text-white/60 hover:text-rose-400"
                      onClick={() => deleteSeriesBookmark(bookmark)}
                    >
                      Retirer
                    </Button>
                  </div>
                ))}
              </div>
            </section>
          )}

          <PreviouslyOnRecapCard
            mangaTitle={manga.title}
            synopsis={manga.description}
            lastReadChapter={Number.parseFloat(resumeProgress?.chapterNumber || '0') || 0}
            lastReadAt={resumeProgress?.readAt}
            bookmarks={seriesBookmarks}
          />

          <FriendsReviewsSection
            canonicalMangaId={canonicalFollowIdentity.data}
            readerMaxChapter={Number.parseFloat(resumeProgress?.chapterNumber || '0') || 0}
          />

          <SimilarWorksSection canonicalMangaId={canonicalFollowIdentity.data} />

          <JikanDetailSection title={manga.title} aliases={manga.aliases} />

          <p className="text-xs text-muted-foreground text-center mt-12">
            Métadonnées, chapitres et scans fournis par {manga.sourceName}.
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default MangaDetail;
