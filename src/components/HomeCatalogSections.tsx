import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import MangaCard from '@/components/MangaCard';
import { useManga, type Manga } from '@/hooks/useManga';
import { useFollows } from '@/hooks/useFollows';
import { buildAnonymousHomeCatalog, buildPersonalizedHomeCatalog } from '@/domain/homePersonalization';
import FollowedUpdatesSection from '@/components/FollowedUpdatesSection';
import TrendingSection from '@/components/TrendingSection';
import RankingSection from '@/components/RankingSection';
import { useTrendingRanking } from '@/hooks/useTrending';
import { useRankingList } from '@/hooks/useRanking';
import { genreLabel } from '@/domain/genres';
import HorizontalRail from '@/components/HorizontalRail';
import Reveal from '@/components/motion/Reveal';

// Rails scroll sideways, so they can hold two screens of titles on desktop.
const RAIL_LIMIT = 12;

type Props = {
  mode: 'anonymous' | 'personalized';
};

type RailProps = {
  eyebrow: string;
  title: string;
  description: string;
  mangas: Manga[];
  favorites: number[];
  surface?: 'base' | 'raised';
};

const HomeMangaCard = ({ manga, favorites }: { manga: Manga; favorites: number[] }) => (
  <MangaCard
    id={manga.id}
    title={manga.title}
    author={manga.author || 'Auteur inconnu'}
    rating={manga.rating}
    status={manga.status}
    genre={manga.genre}
    imageUrl={manga.cover_image}
    lastUpdate={manga.source_updated_at || manga.created_at}
    releasedAt={manga.source_updated_at}
    isFavorite={favorites.includes(manga.id)}
    favoriteId={manga.id}
    externalUrl={manga.mangadex_id ? `https://mangadex.org/title/${manga.mangadex_id}` : undefined}
    detailUrl={`/manga/${manga.id}`}
    contentRating={manga.content_rating}
  />
);

const MangaRail = ({ eyebrow, title, description, mangas, favorites, surface = 'base' }: RailProps) => {
  if (mangas.length === 0) return null;
  return (
    <section className={`${surface === 'raised' ? 'bg-[#08131d]' : 'bg-[#06101a]'} py-12 section-padding`} aria-labelledby={`home-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>
      <Reveal className="container mx-auto">
        <div className="mb-7 border-b border-[var(--mw-border)] pb-5 md:flex md:items-end md:justify-between md:gap-8">
          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--mw-accent-blue)]">{eyebrow}</p>
            <h2 id={`home-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} className="font-editorial text-3xl uppercase text-white md:text-4xl">{title}</h2>
          </div>
          <p className="mt-3 max-w-xl text-sm leading-6 text-[var(--mw-text-secondary)] md:mt-0 md:text-right">{description}</p>
        </div>
        <HorizontalRail label={title}>
          {mangas.map((manga) => <HomeMangaCard key={manga.id} manga={manga} favorites={favorites} />)}
        </HorizontalRail>
      </Reveal>
    </section>
  );
};

const HomeCatalogSections = ({ mode }: Props) => {
  const { mangas, favorites, isLoading, isError } = useManga();
  const { data: follows = [] } = useFollows();
  const followedIds = useMemo(() => follows.map((follow) => follow.canonicalMangaId), [follows]);
  const [selectedFormat, setSelectedFormat] = useState<string>('all');
  // Same cached queries as the sections themselves. On the home page an empty
  // ranking is hidden instead of showing "not enough activity" to visitors.
  const trending = useTrendingRanking();
  const ranking = useRankingList('30d');
  const showTrending = trending.isLoading || trending.isError || (trending.confidence.confident && trending.items.length > 0);
  const showRanking = ranking.isLoading || ranking.isError || ranking.items.length > 0;
  const seed = useMemo(() => Number(new Date().toISOString().slice(0, 10).replace(/-/g, '')), []);
  const anonymous = useMemo(() => buildAnonymousHomeCatalog(mangas, seed, RAIL_LIMIT), [mangas, seed]);
  const personalized = useMemo(
    () => buildPersonalizedHomeCatalog(mangas, favorites, RAIL_LIMIT, followedIds),
    [favorites, mangas, followedIds],
  );
  const formatMangas = useMemo(
    () => (selectedFormat === 'all' ? mangas : mangas.filter((manga) => manga.manga_type === selectedFormat)).slice(0, RAIL_LIMIT),
    [mangas, selectedFormat],
  );

  if (isLoading) {
    return <section className="bg-[#08131d] py-16 text-center text-sm text-[var(--mw-text-secondary)]" aria-live="polite">Préparation de votre accueil…</section>;
  }
  if (isError || mangas.length === 0) return null;

  if (mode === 'personalized') {
    return (
      <>
        <FollowedUpdatesSection />
        <MangaRail eyebrow="Sélection personnelle" title="Pour vous" description={personalized.favoriteGenres.length ? `Inspiré par ${personalized.favoriteGenres.slice(0, 3).join(', ')}.` : 'Une sélection populaire pendant que vos goûts se précisent.'} mangas={personalized.forYou} favorites={favorites} />
        {showTrending && (
        <section className="bg-[#08131d] py-12 section-padding" aria-labelledby="trending-heading">
          <div className="container mx-auto">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--mw-accent-blue)]">Activité récente</p>
              <Link to="/trending" className="text-xs font-semibold text-manga-cyan hover:underline">Voir tout</Link>
            </div>
            <TrendingSection limit={6} />
          </div>
        </section>
        )}
        <MangaRail eyebrow="Catalogue" title="Récemment mis à jour" description="Les dernières fiches synchronisées, toutes séries confondues." mangas={personalized.recentlyUpdated} favorites={favorites} />
        {personalized.favoriteGenres.length > 0 && (
          <section className="bg-[#08131d] py-10 section-padding" aria-labelledby="favorite-genres-title">
            <div className="container mx-auto border-y border-[var(--mw-border)] py-7">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--mw-accent-coral)]">Votre univers</p>
              <h2 id="favorite-genres-title" className="font-editorial text-3xl uppercase text-white">Genres favoris</h2>
              <div className="mt-5 flex flex-wrap gap-2">{personalized.favoriteGenres.map((genre) => <span key={genre} className="border border-[var(--mw-border)] bg-[var(--mw-surface)] px-4 py-2 text-xs font-semibold uppercase tracking-wide text-white">{genreLabel(genre)}</span>)}</div>
            </div>
          </section>
        )}
        <MangaRail eyebrow="À découvrir sans attendre" title="Séries terminées" description="Des histoires complètes pour lire jusqu’au dernier chapitre." mangas={personalized.completed} favorites={favorites} surface="raised" />
      </>
    );
  }

  return (
    <>
      <MangaRail eyebrow="Nouveautés" title="Dernières sorties" description="Les titres récemment actualisés dans le catalogue Manga Wave." mangas={anonymous.latest} favorites={favorites} />
      {showTrending && (
      <section className="bg-[#08131d] py-12 section-padding" aria-labelledby="trending-heading">
        <div className="container mx-auto">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--mw-accent-blue)]">Activité récente</p>
            <Link to="/trending" className="text-xs font-semibold text-manga-cyan hover:underline">Voir tout</Link>
          </div>
          <TrendingSection limit={6} />
        </div>
      </section>
      )}
      {showRanking && (
      <section className="bg-[#08131d] py-12 section-padding" aria-labelledby="ranking-heading">
        <div className="container mx-auto">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--mw-accent-coral)]">Popularité durable</p>
            <Link to="/ranking" className="text-xs font-semibold text-manga-cyan hover:underline">Voir tout</Link>
          </div>
          <RankingSection window="30d" limit={6} title="Populaires" />
        </div>
      </section>
      )}
      <section className="bg-[#06101a] py-10 section-padding" aria-labelledby="formats-title">
        <div className="container mx-auto">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--mw-accent-coral)]">Origines et formats</p>
          <h2 id="formats-title" className="font-editorial text-3xl uppercase text-white">Manga · Manhwa · Manhua</h2>
          <div className="my-6 flex gap-2 overflow-x-auto hide-scrollbar">
            <button type="button" onClick={() => setSelectedFormat('all')} aria-pressed={selectedFormat === 'all'} className={`min-h-11 shrink-0 border px-4 text-xs font-semibold uppercase ${selectedFormat === 'all' ? 'border-[var(--mw-accent-coral)] text-white' : 'border-[var(--mw-border)] text-[var(--mw-text-secondary)]'}`}>Tous</button>
            {anonymous.formats.map((format) => <button key={format} type="button" onClick={() => setSelectedFormat(format)} aria-pressed={selectedFormat === format} className={`min-h-11 shrink-0 border px-4 text-xs font-semibold uppercase ${selectedFormat === format ? 'border-[var(--mw-accent-coral)] text-white' : 'border-[var(--mw-border)] text-[var(--mw-text-secondary)]'}`}>{format}</button>)}
          </div>
          <HorizontalRail label="Manga, manhwa et manhua">{formatMangas.map((manga) => <HomeMangaCard key={manga.id} manga={manga} favorites={favorites} />)}</HorizontalRail>
        </div>
      </section>
      <MangaRail eyebrow="Laissez faire la vague" title="Découverte aléatoire" description="Une sélection renouvelée chaque jour pour sortir des habitudes." mangas={anonymous.randomDiscovery} favorites={favorites} surface="raised" />
    </>
  );
};

export default HomeCatalogSections;
