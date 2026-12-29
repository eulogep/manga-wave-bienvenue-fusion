import { type FormEvent, type MouseEvent, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Globe2, History, LayoutGrid, Link2, List, LoaderCircle, Search as SearchIcon, Sparkles, X } from 'lucide-react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import MemberImage from '@/components/MemberImage';
import { CatalogueHero, CatalogueDiscovery, MoodRail } from '@/components/CatalogueDiscovery';
import EditorialMangaCard from '@/components/EditorialMangaCard';
import { AddOnTheFlyDialog } from '@/components/AddOnTheFlyDialog';
import { useTrendingRanking } from '@/hooks/useTrending';
import { selectFeaturedWorks } from '@/domain/featuredManga';
import '@/components/Catalogue.css';
import { isAdultContentRating, useAdultConfirmation } from '@/hooks/useAdultConfirmation';
import { useCanonicalSearch } from '@/hooks/useCanonicalSearch';
import { normalizeQuery, parseSearchState, searchCanonicalWorks, serializeSearchState, SEARCH_PAGE_SIZE, type SearchState } from '@/domain/canonicalSearch';
import { useDocumentMetadata } from '@/hooks/useDocumentMetadata';
import { formatDocumentTitle } from '@/domain/documentMetadata';
import { useRecentSearches } from '@/hooks/useRecentSearches';
import { useUserPreferences } from '@/hooks/useUserPreferences';
import { isWorkHiddenByPreferences } from '@/domain/userPreferences';
import { rankWorksByMood } from '@/domain/moodSearch';
import { buildGenreFacets, buildTopMicroGenreFacets, buildTypeFacets } from '@/domain/catalogueFacets';
import { genreLabel } from '@/domain/genres';
import { LIVE_ALL_SOURCES, LIVE_FR_SOURCES, mergeLiveSearchResults } from '@/domain/liveCatalogSearch';
import { getSource, searchAllSources } from '@/integrations/sources';

const control = 'min-h-11 w-full min-w-0 rounded-md border border-slate-500 bg-[#101e2c] px-3 py-2 text-base text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300';
const statusLabels: Record<string, string> = { ongoing: 'En cours', completed: 'Terminé', hiatus: 'En pause', cancelled: 'Annulé' };
const Search = () => {
  const { confirmed: adultConfirmed } = useAdultConfirmation();
  const [params, setParams] = useSearchParams();
  const urlState = params.toString();
  const state = useMemo(() => parseSearchState(new URLSearchParams(urlState)), [urlState]);
  useDocumentMetadata(formatDocumentTitle(state.q ? `Recherche « ${state.q} »` : 'Catalogue'));
  const [draft, setDraft] = useState(state.q);
  const [onTheFlyOpen, setOnTheFlyOpen] = useState(false);
  const { recentSearches, recordSearch, removeSearch, clearSearches } = useRecentSearches();
  const { preferences: userPrefs } = useUserPreferences();
  useEffect(() => { setDraft(state.q); }, [state.q]);
  useEffect(() => {
    if (draft.trim() === state.q) return;
    const timer = setTimeout(() => setParams(serializeSearchState({ ...state, q: draft.trim(), page: 1 }), { replace: true }), 250);
    return () => clearTimeout(timer);
  }, [draft, state, setParams]);
  const active = Boolean(normalizeQuery(state.q) || state.type || state.status || state.genre || state.browse);
  // The catalogue is public metadata (no per-user data), so loading it
  // eagerly lets genre categories render for browsing immediately, without
  // waiting for a first search or filter.
  const catalog = useCanonicalSearch(true);
  const filteredCatalog = useMemo(
    () => (catalog.data || []).filter((work) => !isWorkHiddenByPreferences(work.genre, userPrefs.hiddenGenres)),
    [catalog.data, userPrefs.hiddenGenres],
  );
  const moodMatches = useMemo(
    () => (state.q ? rankWorksByMood(filteredCatalog, state.q, 8) : []),
    [filteredCatalog, state.q],
  );
  const results = useMemo(() => searchCanonicalWorks(filteredCatalog, active ? state : { ...state, browse: true }), [filteredCatalog, state, active]);
  const trending = useTrendingRanking();
  const discoveries = useMemo(() => selectFeaturedWorks(catalog.data || [], trending.confidence.confident ? trending.items.map(item => item.work.id) : []), [catalog.data, trending.items, trending.confidence.confident]);
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [showAllGenreChips, setShowAllGenreChips] = useState(false);
  const [liveEnabled, setLiveEnabled] = useState(false);
  const [liveScope, setLiveScope] = useState<'fr' | 'all'>('fr');
  const trimmedLiveQuery = state.q.trim();
  useEffect(() => {
    setLiveEnabled(false);
  }, [trimmedLiveQuery]);
  const liveQuery = useQuery({
    queryKey: ['live-multi-source-search', trimmedLiveQuery, liveScope],
    enabled: liveEnabled && trimmedLiveQuery.length >= 2,
    staleTime: 5 * 60_000,
    queryFn: () => searchAllSources(
      trimmedLiveQuery,
      1,
      liveScope === 'fr' ? [...LIVE_FR_SOURCES] : [...LIVE_ALL_SOURCES],
    ),
  });
  const liveResults = useMemo(
    () => (liveQuery.data ? mergeLiveSearchResults(liveQuery.data, catalog.data || []) : []),
    [liveQuery.data, catalog.data],
  );
  const triggerLiveSearch = (scope: 'fr' | 'all' = 'fr') => {
    setLiveScope(scope);
    setLiveEnabled(true);
  };
  const genreCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const work of filteredCatalog) for (const genre of work.genre || []) counts.set(genre, (counts.get(genre) || 0) + 1);
    return counts;
  }, [filteredCatalog]);
  const allGenreFacets = useMemo(() => buildGenreFacets(filteredCatalog), [filteredCatalog]);
  const microGenreFacets = useMemo(
    () => (showAllGenreChips ? allGenreFacets : buildTopMicroGenreFacets(filteredCatalog, 16)),
    [allGenreFacets, filteredCatalog, showAllGenreChips],
  );
  const typeFacets = useMemo(() => buildTypeFacets(filteredCatalog), [filteredCatalog]);
  const genres = useMemo(() => [...genreCounts.keys()].sort((a, b) => a.localeCompare(b, 'fr')), [genreCounts]);
  const pages = Math.max(1, Math.ceil(results.length / SEARCH_PAGE_SIZE));
  const page = Math.min(state.page, pages);
  const change = (patch: Partial<SearchState>) => setParams(serializeSearchState({ ...state, q: draft.trim(), page: 1, ...patch }));
  const submit = (event: FormEvent) => { event.preventDefault(); recordSearch(draft); change({ q: draft.trim() }); };
  const applyRecent = (query: string) => { setDraft(query); recordSearch(query); change({ q: query }); };
  // Opening a result commits the current query to the local history.
  const recordOnResultClick = (event: MouseEvent) => {
    if (state.q && (event.target as HTMLElement).closest('a')) recordSearch(state.q);
  };
  const hasFilters = Boolean(state.type || state.status || state.genre);
  const browseAll = () => change({ browse: true, sort: 'recent' });
  return <div className="catalogue-page">
    <Header />
    <main data-testid="search-v2">
      <CatalogueHero featured={discoveries[0]} />
      <div className="catalogue-width">
        <form onSubmit={submit} className="catalogue-search-panel" aria-label="Recherche et filtres">
          <div className="catalogue-search-row">
            <label htmlFor="manga-search" className="catalogue-input-wrap">
              <SearchIcon size={22} aria-hidden="true" /><span className="sr-only">Rechercher un manga</span>
              <input id="manga-search" type="search" maxLength={160} placeholder="Tape n’importe quoi : titre, auteur, genre ou ambiance (« murim sombre terminé »)…" value={draft} onChange={event => setDraft(event.target.value)} />
            </label>
            <button type="submit" className="catalogue-primary">Rechercher <ArrowRight size={18} /></button>
            <button
              type="button"
              onClick={() => setOnTheFlyOpen(true)}
              className="inline-flex min-h-11 items-center gap-2 rounded-md border border-white/20 bg-white/5 px-3.5 text-xs font-semibold text-white/85 transition-colors hover:border-[var(--mw-accent-coral)]/50 hover:text-white"
            >
              <Link2 size={15} aria-hidden="true" /> URL / Live
            </button>
          </div>
          {moodMatches.length > 0 && (
            <div className="mt-3 rounded-xl border border-[var(--mw-accent-blue)]/30 bg-[var(--mw-accent-blue)]/10 p-3">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--mw-accent-blue)]">
                <Sparkles size={14} aria-hidden="true" /> Suggestions par ambiance ({moodMatches.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {moodMatches.map(({ work }) => (
                  <Link
                    key={work.id}
                    to={`/manga/${work.id}`}
                    className="rounded-full border border-white/15 bg-black/30 px-3 py-1 text-xs text-white hover:border-[var(--mw-accent-coral)]/60"
                  >
                    {work.title}
                  </Link>
                ))}
              </div>
            </div>
          )}
          {!draft.trim() && recentSearches.length > 0 && <div className="catalogue-recent" role="group" aria-label="Recherches récentes">
            <span className="catalogue-recent-label"><History size={14} aria-hidden="true" /> Récentes</span>
            {recentSearches.map(query => <span key={query} className="catalogue-recent-chip">
              <button type="button" onClick={() => applyRecent(query)}>{query}</button>
              <button type="button" aria-label={`Retirer « ${query} » des recherches récentes`} onClick={() => removeSearch(query)}><X size={12} /></button>
            </span>)}
            <button type="button" className="catalogue-recent-clear" onClick={clearSearches}>Tout effacer</button>
          </div>}
          <div className="catalogue-filter-row">
            <label><span className="sr-only">Type</span><select value={state.type} onChange={event => change({ type: event.target.value as SearchState['type'] })}>
              <option value="">Tous les types ({filteredCatalog.length})</option>
              {typeFacets.map(facet => <option key={facet.type} value={facet.type}>{facet.label} ({facet.count})</option>)}
            </select></label>
            <label><span className="sr-only">Statut</span><select value={state.status} onChange={event => change({ status: event.target.value as SearchState['status'] })}>
              <option value="">Tous les statuts</option>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
            <label><span className="sr-only">Genre</span><select id="catalogue-genre" value={state.genre} onChange={event => change({ genre: event.target.value })}>
              <option value="">Tous les genres</option>{[...new Set([...genres, ...(state.genre ? [state.genre] : [])])].sort((a, b) => genreLabel(a).localeCompare(genreLabel(b), 'fr')).map(genre => <option key={genre} value={genre}>{genreLabel(genre)} ({genreCounts.get(genre) || 0})</option>)}
            </select></label>
            <label><span className="sr-only">Trier par</span><select value={state.sort} onChange={event => change({ sort: event.target.value as SearchState['sort'] })}>
              <option value="relevance">Pertinence</option><option value="popularity">Popularité</option><option value="rating">Note</option><option value="recent">Ajouts récents</option><option value="az">A–Z</option>
            </select></label>
          </div>
          {microGenreFacets.length > 0 && (
            <div className="catalogue-chips" role="group" aria-label="Genres et micro-genres populaires">
              {microGenreFacets.map((facet) => (
                <button
                  key={facet.genre}
                  type="button"
                  className="catalogue-chip"
                  aria-pressed={state.genre === facet.genre}
                  onClick={() => change({ genre: state.genre === facet.genre ? '' : facet.genre })}
                >
                  <span>{facet.label}</span>
                  <span className="catalogue-chip-count">{facet.count}</span>
                </button>
              ))}
              {allGenreFacets.length > 16 && (
                <button
                  type="button"
                  className="catalogue-chip-toggle"
                  onClick={() => setShowAllGenreChips((open) => !open)}
                >
                  {showAllGenreChips ? 'Réduire' : `+ ${allGenreFacets.length - 16} autres genres`}
                </button>
              )}
            </div>
          )}
        </form>
        <div className="catalogue-layout">
          <MoodRail genres={genres} selected={state.genre} onChange={genre => change({ genre })} genreCounts={genreCounts} />
          <div className="catalogue-body">
            {!state.q && <CatalogueDiscovery items={discoveries} loading={catalog.isPending} />}
            <section aria-labelledby="canonical-results-title" aria-busy={catalog.isFetching} className="catalogue-results" onClickCapture={recordOnResultClick}>
              <div className="catalogue-results-header">
                <div><p role="status">{catalog.isPending ? 'Chargement du catalogue…' : `${results.length} résultat${results.length > 1 ? 's' : ''}${state.q ? ` pour « ${state.q} »` : ''}`}</p>
                  <h2 id="canonical-results-title">Résultats Manga Wave</h2></div>
                <div className="catalogue-result-actions">
                  {hasFilters && <div className="catalogue-active-filters" aria-label="Filtres actifs">
                    {state.type && <button onClick={() => change({ type: '' })} aria-label={`Retirer le type ${state.type}`}>{state.type}<X size={14} /></button>}
                    {state.status && <button onClick={() => change({ status: '' })} aria-label={`Retirer le statut ${statusLabels[state.status]}`}>{statusLabels[state.status]}<X size={14} /></button>}
                    {state.genre && <button onClick={() => change({ genre: '' })} aria-label={`Retirer le genre ${genreLabel(state.genre)}`}>{genreLabel(state.genre)}<X size={14} /></button>}
                    <button aria-label="Effacer les filtres" onClick={() => change({ type: '', status: '', genre: '' })}>Effacer tout</button>
                  </div>}
                  <div className="catalogue-view-switch" aria-label="Présentation des résultats">
                    <button aria-label="Vue grille" aria-pressed={view === 'grid'} onClick={() => setView('grid')}><LayoutGrid size={19} /></button>
                    <button aria-label="Vue liste" aria-pressed={view === 'list'} onClick={() => setView('list')}><List size={20} /></button>
                  </div>
                </div>
              </div>
              {trimmedLiveQuery.length >= 2 && !liveEnabled && (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] px-4 py-2.5 text-xs">
                  <span className="text-[var(--mw-text-secondary)]">
                    Tu ne trouves pas la bonne édition ? Interroge en direct les sources FR et extensions connectées.
                  </span>
                  <button
                    type="button"
                    data-testid="live-search-trigger"
                    onClick={() => triggerLiveSearch('fr')}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-sm bg-[var(--mw-accent-coral)] px-3 py-1.5 font-bold text-[#131216] transition-opacity hover:opacity-90"
                  >
                    <Globe2 size={14} aria-hidden="true" /> Recherche en direct (FR)
                  </button>
                </div>
              )}
              {!active && <div className="catalogue-browse-hint"><p>Saisissez un titre, un auteur ou un genre pour affiner cette sélection.</p><button onClick={browseAll}>Explorer tout le catalogue <ArrowRight size={14} /></button></div>}
              {catalog.isPending ? <div className="catalogue-grid catalogue-skeleton" aria-label="Chargement des œuvres">{Array.from({ length: 6 }, (_, i) => <div key={i} />)}</div>
                : catalog.isError ? <div role="alert" className="catalogue-empty"><p>La recherche est indisponible pour le moment.</p><button className={control} onClick={() => void catalog.refetch()}>Réessayer</button></div>
                : results.length === 0 ? <div className="catalogue-empty"><h3>Aucune œuvre ne correspond à ces critères.</h3><p>Essayez un autre titre, retirez un filtre ou lancez la recherche en direct sur les sources FR.</p><div>
                  {trimmedLiveQuery.length >= 2 && (
                    <button type="button" data-testid="live-search-empty-trigger" onClick={() => triggerLiveSearch('all')} className="catalogue-primary">
                      <Globe2 size={16} aria-hidden="true" /> Rechercher en direct (FR + EN)
                    </button>
                  )}
                  <button onClick={() => { setDraft(''); change({ q: '', type: '', status: '', genre: '', browse: true }); }}>Réinitialiser la recherche</button>
                  <Link to="/random">Surprise-moi <ArrowRight size={16} /></Link></div></div>
                : <div className={`catalogue-grid ${view === 'list' ? 'catalogue-list' : ''}`}>
                  {results.slice((page - 1) * SEARCH_PAGE_SIZE, page * SEARCH_PAGE_SIZE).map((work, index) =>
                    <EditorialMangaCard key={work.id} work={work} gated={isAdultContentRating(work.content_rating) && !adultConfirmed} priority={index < 2} />)}
                </div>}
              {pages > 1 && <nav aria-label="Pages de résultats" className="catalogue-pagination">
                <button disabled={page <= 1} onClick={() => change({ page: page - 1 })}>Précédent</button><span>Page {page} / {pages}</span>
                <button disabled={page >= pages} onClick={() => change({ page: page + 1 })}>Suivant</button>
              </nav>}
            </section>
            {liveEnabled && trimmedLiveQuery.length >= 2 && (
              <section
                aria-labelledby="live-results-heading"
                data-testid="live-search-section"
                className="mt-10 rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-5"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--mw-accent-blue)]">
                      <Globe2 size={14} aria-hidden="true" /> Catalogue étendu en direct
                    </p>
                    <h2 id="live-results-heading" className="font-editorial text-xl text-white">
                      Résultats multi-sources pour « {trimmedLiveQuery} »
                    </h2>
                  </div>
                  <div className="flex items-center gap-1 rounded-sm border border-[var(--mw-border)] bg-[#131216] p-1 text-xs">
                    <button
                      type="button"
                      aria-pressed={liveScope === 'fr'}
                      onClick={() => triggerLiveSearch('fr')}
                      className={`rounded-sm px-3 py-1.5 font-bold ${liveScope === 'fr' ? 'bg-[var(--mw-accent-coral)] text-[#131216]' : 'text-white/70 hover:text-white'}`}
                    >
                      FR uniquement
                    </button>
                    <button
                      type="button"
                      aria-pressed={liveScope === 'all'}
                      onClick={() => triggerLiveSearch('all')}
                      className={`rounded-sm px-3 py-1.5 font-bold ${liveScope === 'all' ? 'bg-[var(--mw-accent-coral)] text-[#131216]' : 'text-white/70 hover:text-white'}`}
                    >
                      FR + EN
                    </button>
                  </div>
                </div>
                {liveQuery.isFetching ? (
                  <p className="flex items-center gap-2 py-8 text-sm text-[var(--mw-text-secondary)]">
                    <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
                    Interrogation en parallèle des sources {liveScope === 'fr' ? 'françaises' : 'FR + EN'}…
                  </p>
                ) : liveQuery.isError ? (
                  <p className="py-6 text-sm text-amber-200">
                    La recherche en direct est momentanément indisponible. Réessaie dans quelques secondes.
                  </p>
                ) : liveResults.length === 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 py-6 text-sm text-[var(--mw-text-secondary)]">
                    <span>Aucun résultat trouvé en direct {liveScope === 'fr' ? 'en français' : 'sur les sources connectées'}.</span>
                    {liveScope === 'fr' && (
                      <button type="button" onClick={() => triggerLiveSearch('all')} className="font-bold text-[var(--mw-accent-coral)] underline">
                        Élargir aussi aux sources EN
                      </button>
                    )}
                  </div>
                ) : (
                  <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {liveResults.slice(0, 24).map((group) => (
                      <li key={group.key} className="flex gap-3 rounded-sm border border-[var(--mw-border)] bg-[#131216] p-3">
                        <Link
                          to={`/manga/${encodeURIComponent(group.primaryMangaId)}?source=${encodeURIComponent(group.primarySource)}`}
                          className="h-24 w-16 shrink-0 overflow-hidden rounded-sm bg-[#1d1b21]"
                        >
                          {group.coverUrl ? (
                            <MemberImage src={group.coverUrl} alt={group.title} className="h-full w-full object-cover" />
                          ) : null}
                        </Link>
                        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                          <div>
                            <Link
                              to={`/manga/${encodeURIComponent(group.primaryMangaId)}?source=${encodeURIComponent(group.primarySource)}`}
                              className="line-clamp-2 text-sm font-bold text-white hover:text-[var(--mw-accent-coral)]"
                            >
                              {group.title}
                            </Link>
                            <p className="mt-0.5 truncate text-xs text-[var(--mw-text-secondary)]">
                              {group.author || (group.isFrenchPrimary ? 'Source FR' : 'Source EN')}
                              {group.canonicalId ? ' · Déjà au catalogue' : ''}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {group.sources.slice(0, 4).map((offer) => (
                              <Link
                                key={`${offer.source}:${offer.mangaId}`}
                                to={`/manga/${encodeURIComponent(offer.mangaId)}?source=${encodeURIComponent(offer.source)}`}
                                className={`rounded-sm border px-1.5 py-0.5 text-[11px] font-bold transition-colors ${
                                  offer.isFrench
                                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:border-emerald-300'
                                    : 'border-white/15 bg-white/5 text-white/70 hover:border-white/40'
                                }`}
                              >
                                {getSource(offer.source)?.name || offer.source}
                              </Link>
                            ))}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </div>
        </div>
      </div>
    </main>
    <Footer />
    <AddOnTheFlyDialog open={onTheFlyOpen} onOpenChange={setOnTheFlyOpen} />
  </div>;
};
export default Search;
