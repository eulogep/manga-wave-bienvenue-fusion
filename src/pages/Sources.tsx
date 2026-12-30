import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Blocks,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  LoaderCircle,
  RefreshCw,
  Search,
} from 'lucide-react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import MemberImage from '@/components/MemberImage';
import InkBackdrop from '@/components/InkBackdrop';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useDocumentMetadata } from '@/hooks/useDocumentMetadata';
import { formatDocumentTitle } from '@/domain/documentMetadata';
import {
  browseSuwayomiSource,
  getSuwayomiSourcesStatus,
} from '@/integrations/suwayomi/client';

const Sources = () => {
  useDocumentMetadata(formatDocumentTitle('Extensions FR (Suwayomi)'));
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedExt = searchParams.get('ext') || '';

  const [browseType, setBrowseType] = useState<'popular' | 'latest' | 'search'>('popular');
  const [page, setPage] = useState(1);
  const [draftQuery, setDraftQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');

  const statusQuery = useQuery({
    queryKey: ['suwayomi', 'sources'],
    queryFn: () => getSuwayomiSourcesStatus(false),
    staleTime: 60_000,
  });

  const installedSources = useMemo(
    () => statusQuery.data?.sources || [],
    [statusQuery.data?.sources],
  );

  const activeSource = useMemo(
    () => installedSources.find((src) => src.id === requestedExt) || installedSources[0] || null,
    [installedSources, requestedExt],
  );

  useEffect(() => {
    setPage(1);
    if (browseType === 'search' && !submittedQuery) {
      setBrowseType('popular');
    }
  }, [activeSource?.id, browseType, submittedQuery]);

  const browseQuery = useQuery({
    queryKey: ['suwayomi', 'browse', activeSource?.id, browseType, page, submittedQuery],
    enabled: Boolean(activeSource?.id && (browseType !== 'search' || submittedQuery.length >= 2)),
    staleTime: 2 * 60_000,
    queryFn: () => browseSuwayomiSource(activeSource!.id, {
      type: browseType,
      page,
      query: browseType === 'search' ? submittedQuery : undefined,
    }),
  });

  const selectExtension = (id: string) => {
    setSearchParams({ ext: id }, { replace: true });
    setPage(1);
    setBrowseType('popular');
    setDraftQuery('');
    setSubmittedQuery('');
  };

  const handleRefresh = async () => {
    const refreshed = await getSuwayomiSourcesStatus(true);
    if (refreshed.sources.length > 0 && !activeSource) {
      setSearchParams({ ext: refreshed.sources[0].id }, { replace: true });
    }
    void statusQuery.refetch();
  };

  const handleSearchSubmit = (event: FormEvent) => {
    event.preventDefault();
    const clean = draftQuery.trim();
    if (clean.length < 2) return;
    setSubmittedQuery(clean);
    setBrowseType('search');
    setPage(1);
  };

  return (
    <div className="min-h-screen flex flex-col bg-transparent text-white">
      <Header />
      <main className="flex-1 section-padding py-10 md:py-14">
        <div className="container mx-auto space-y-8">
          <section className="relative overflow-hidden rounded-sm border border-[var(--mw-border)] p-6 md:p-8 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <InkBackdrop mood="merveille" tone="night" focus={{ x: 0.84, y: 0.45 }} />
            <div className="relative z-10" data-quiet>
              <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--mw-accent-blue)]">
                <Blocks className="h-3.5 w-3.5" aria-hidden="true" /> Pont Suwayomi / Tachiyomi
              </p>
              <h1 className="font-editorial text-3xl uppercase md:text-5xl">
                Mes extensions <span className="text-[var(--mw-accent-coral)]">FR</span>
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-[var(--mw-text-secondary)]">
                Parcours directement les catalogues de tes extensions installées sur Suwayomi et ouvre n’importe quel chapitre dans le lecteur Manga Wave.
              </p>
            </div>
            <div className="relative z-10 flex flex-wrap items-center gap-3">
              {installedSources.length > 0 && (
                <Badge className="bg-[var(--mw-accent-coral)] px-3 py-1.5 text-xs font-bold text-[#131216]">
                  {installedSources.length} extension{installedSources.length > 1 ? 's' : ''} FR active{installedSources.length > 1 ? 's' : ''}
                </Badge>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border-white/20 bg-black/30"
                onClick={() => void handleRefresh()}
                disabled={statusQuery.isFetching}
              >
                <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${statusQuery.isFetching ? 'animate-spin' : ''}`} />
                Actualiser
              </Button>
            </div>
          </section>

          {statusQuery.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-[var(--mw-text-secondary)]">
              <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
              Détection des extensions installées sur Suwayomi…
            </div>
          ) : !statusQuery.data?.configured ? (
            <section className="rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-8 text-center space-y-3">
              <Blocks className="mx-auto h-10 w-10 text-[var(--mw-accent-coral)]" aria-hidden="true" />
              <h2 className="font-editorial text-2xl uppercase">Suwayomi n’est pas encore connecté</h2>
              <p className="mx-auto max-w-xl text-sm text-[var(--mw-text-secondary)]">
                Démarre le conteneur avec <code className="rounded bg-black/40 px-2 py-0.5 text-white">SUWAYOMI_API_URL=http://suwayomi:4567 docker compose --profile suwayomi up -d</code> puis installe tes extensions FR depuis <code className="rounded bg-black/40 px-2 py-0.5 text-white">http://localhost:4567</code>.
              </p>
            </section>
          ) : installedSources.length === 0 ? (
            <section className="rounded-sm border border-dashed border-white/20 bg-[var(--mw-surface)] p-8 text-center space-y-2">
              <h2 className="text-lg font-bold">Aucune extension FR installée</h2>
              <p className="text-sm text-[var(--mw-text-secondary)]">
                Ajoute tes sources françaises dans Suwayomi (<code className="text-white">http://localhost:4567</code>), puis clique sur « Actualiser ».
              </p>
            </section>
          ) : (
            <div className="space-y-6">
              {/* Installed extensions grid */}
              <section aria-label="Extensions installées" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
                {installedSources.map((ext) => {
                  const selected = activeSource?.id === ext.id;
                  return (
                    <button
                      key={ext.id}
                      type="button"
                      onClick={() => selectExtension(ext.id)}
                      aria-pressed={selected}
                      data-testid={`suwayomi-ext-${ext.id}`}
                      className={`flex items-center gap-2.5 rounded-sm border p-2.5 text-left transition-colors ${
                        selected
                          ? 'border-[var(--mw-accent-coral)] bg-[var(--mw-accent-coral)]/15 text-white'
                          : 'border-[var(--mw-border)] bg-[var(--mw-surface)] text-white/80 hover:border-white/30 hover:text-white'
                      }`}
                    >
                      <span className="h-9 w-9 shrink-0 overflow-hidden rounded-sm bg-[#131216] border border-white/10 flex items-center justify-center">
                        {ext.iconProxyUrl ? (
                          <MemberImage src={ext.iconProxyUrl} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <Blocks className="h-4 w-4 text-white/40" aria-hidden="true" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-bold">{ext.name}</span>
                        <span className="block text-[10px] uppercase tracking-wider text-emerald-300">
                          {ext.lang}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </section>

              {/* Active extension controls */}
              {activeSource && (
                <section className="space-y-5 rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)]/90 p-5 md:p-6">
                  <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                    <div className="flex items-center gap-3">
                      <span className="h-11 w-11 shrink-0 overflow-hidden rounded-sm border border-white/15 bg-[#131216] flex items-center justify-center">
                        {activeSource.iconProxyUrl ? (
                          <MemberImage src={activeSource.iconProxyUrl} alt={activeSource.name} className="h-full w-full object-cover" />
                        ) : (
                          <Blocks className="h-5 w-5 text-white/40" aria-hidden="true" />
                        )}
                      </span>
                      <div>
                        <h2 className="font-editorial text-2xl">{activeSource.name}</h2>
                        <p className="text-xs text-[var(--mw-text-secondary)]">
                          Catalogue en direct · {browseType === 'popular' ? 'Populaires' : browseType === 'latest' ? 'Dernières sorties' : `Recherche « ${submittedQuery} »`}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex rounded-sm border border-[var(--mw-border)] bg-[#131216] p-1 text-xs">
                        <button
                          type="button"
                          onClick={() => { setBrowseType('popular'); setPage(1); }}
                          className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 font-bold ${browseType === 'popular' ? 'bg-[var(--mw-accent-coral)] text-[#131216]' : 'text-white/70 hover:text-white'}`}
                        >
                          <Flame className="h-3.5 w-3.5" aria-hidden="true" /> Populaires
                        </button>
                        {activeSource.supportsLatest !== false && (
                          <button
                            type="button"
                            onClick={() => { setBrowseType('latest'); setPage(1); }}
                            className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 font-bold ${browseType === 'latest' ? 'bg-[var(--mw-accent-coral)] text-[#131216]' : 'text-white/70 hover:text-white'}`}
                          >
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" /> Récentes
                          </button>
                        )}
                      </div>

                      <form onSubmit={handleSearchSubmit} className="flex gap-1.5">
                        <Input
                          value={draftQuery}
                          onChange={(event) => setDraftQuery(event.target.value)}
                          placeholder={`Chercher sur ${activeSource.name}…`}
                          className="h-9 w-48 sm:w-56 border-white/15 bg-[#131216] text-xs"
                        />
                        <Button type="submit" size="sm" className="btn-gradient h-9 rounded-sm px-3">
                          <Search className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </form>
                    </div>
                  </div>

                  {browseQuery.isFetching ? (
                    <div className="flex items-center justify-center gap-2 py-16 text-sm text-[var(--mw-text-secondary)]">
                      <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
                      Chargement du catalogue de {activeSource.name}…
                    </div>
                  ) : browseQuery.isError ? (
                    <div className="rounded-sm border border-amber-400/30 bg-amber-500/10 p-6 text-center text-sm text-amber-100">
                      <p>Cette extension n’a pas répondu pour le moment (site protégé ou hors ligne).</p>
                      <Button variant="outline" size="sm" className="mt-3 border-amber-300/40" onClick={() => void browseQuery.refetch()}>
                        Réessayer
                      </Button>
                    </div>
                  ) : (browseQuery.data?.results || []).length === 0 ? (
                    <p className="py-12 text-center text-sm text-[var(--mw-text-secondary)]">
                      Aucun titre renvoyé par {activeSource.name} pour cette requête.
                    </p>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                        {(browseQuery.data?.results || []).map((item) => (
                          <Link
                            key={item.id}
                            to={`/manga/${encodeURIComponent(item.id)}?source=${encodeURIComponent(item.sourceId || 'suwayomi')}`}
                            data-testid="suwayomi-manga-card"
                            className="group overflow-hidden rounded-sm border border-[var(--mw-border)] bg-[#131216] transition-colors hover:border-[var(--mw-accent-coral)]"
                          >
                            <div className="aspect-[2/3] w-full overflow-hidden bg-[#1d1b21]">
                              {item.coverUrl ? (
                                <MemberImage
                                  src={item.coverUrl}
                                  alt={item.title}
                                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                                />
                              ) : null}
                            </div>
                            <div className="p-2.5">
                              <p className="line-clamp-2 text-xs font-bold text-white group-hover:text-[var(--mw-accent-coral)]">
                                {item.title}
                              </p>
                            </div>
                          </Link>
                        ))}
                      </div>

                      <div className="flex items-center justify-center gap-3 pt-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={page <= 1}
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                          className="border-white/20"
                        >
                          <ChevronLeft className="mr-1 h-4 w-4" /> Précédent
                        </Button>
                        <span className="text-xs font-semibold text-[var(--mw-text-secondary)]">Page {page}</span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={!browseQuery.data?.hasNextPage}
                          onClick={() => setPage((p) => p + 1)}
                          className="border-white/20"
                        >
                          Suivant <ChevronRight className="ml-1 h-4 w-4" />
                        </Button>
                      </div>
                    </>
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Sources;
