import { useCallback, useEffect, useMemo } from 'react';
import { Dices, RefreshCw, Search } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import Footer from '@/components/Footer';
import Header from '@/components/Header';
import type { CSSProperties } from 'react';
import InkBackdrop from '@/components/InkBackdrop';
import { moodForGenres } from '@/domain/mangaMood';
import MangaCover from '@/components/MangaCover';
import { Button } from '@/components/ui/button';
import { discoveryStatusLabel } from '@/domain/discoveryPresentation';
import {
  browserRandom,
  eligibleRandomWorks,
  parseRandomFilters,
  randomStatuses,
  randomTypes,
  selectRandomWork,
  type RandomFilters,
} from '@/domain/randomDiscovery';
import { useCanonicalSearch } from '@/hooks/useCanonicalSearch';
import { useDocumentMetadata } from '@/hooks/useDocumentMetadata';
import { formatDocumentTitle } from '@/domain/documentMetadata';
import { genreLabel } from '@/domain/genres';

const TYPE_LABELS: Record<string, string> = { manga: 'Manga', manhwa: 'Manhwa', manhua: 'Manhua' };
const STATUS_LABELS: Record<string, string> = {
  ongoing: 'En cours', completed: 'Terminé', hiatus: 'En pause', cancelled: 'Annulé',
};

const RESULT_FOCUS = { x: 0.2, y: 0.45 };

const Random = () => {
  useDocumentMetadata(formatDocumentTitle('Manga surprise'));
  const [params, setParams] = useSearchParams();
  const catalog = useCanonicalSearch(true);
  const filters = useMemo(() => parseRandomFilters(params), [params]);
  const selectedId = Number(params.get('id'));
  const eligible = useMemo(
    () => eligibleRandomWorks(catalog.data || [], filters),
    [catalog.data, filters],
  );
  const selected = Number.isSafeInteger(selectedId)
    ? eligible.find((work) => work.id === selectedId) || null
    : null;

  const choose = useCallback((nextFilters: RandomFilters, replace = false) => {
    if (!catalog.data) return;
    const next = selectRandomWork(catalog.data, nextFilters, selected?.id, browserRandom);
    const nextParams = new URLSearchParams();
    if (nextFilters.type) nextParams.set('type', nextFilters.type);
    if (nextFilters.status) nextParams.set('status', nextFilters.status);
    if (next) nextParams.set('id', String(next.id));
    setParams(nextParams, { replace });
  }, [catalog.data, selected?.id, setParams]);

  useEffect(() => {
    if (catalog.data && !selected && eligible.length) choose(filters, true);
  }, [catalog.data, choose, eligible.length, filters, selected]);

  const changeFilter = (key: keyof RandomFilters, value: string) => {
    choose({ ...filters, [key]: value } as RandomFilters);
  };

  const mood = moodForGenres(selected?.genre);

  return (
    <div className="min-h-screen flex flex-col bg-[#131216] text-white">
      <Header />
      <main className="flex-1 section-padding py-10 md:py-14" data-testid="random-page">
        <div className="container mx-auto max-w-5xl">
          <header className="mb-8 max-w-2xl">
            <p className="text-manga-electric font-semibold text-sm mb-2">Découverte</p>
            <h1 className="font-editorial text-3xl text-white md:text-5xl">
              <span className="glow-text">Surprends-moi</span>
            </h1>
            <p className="text-white/55 text-sm md:text-base">
              Une œuvre tirée au hasard dans le catalogue canonique. Ajustez le format ou le statut,
              puis laissez la vague choisir.
            </p>
          </header>

          <section aria-label="Filtres de découverte aléatoire" className="mb-8 grid gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <label className="grid gap-2 text-xs font-semibold first-letter:uppercase text-white/55">
              Format
              <select
                value={filters.type}
                onChange={(event) => changeFilter('type', event.target.value)}
                disabled={catalog.isPending}
                className="min-h-11 rounded-lg border border-white/10 bg-[#1d1b21] px-3 text-sm normal-case tracking-normal text-white focus:outline-none focus:ring-2 focus:ring-[var(--mw-accent-coral)]"
                aria-label="Filtrer le tirage par format"
              >
                {randomTypes.map((type) => <option key={type || 'all'} value={type}>{type ? TYPE_LABELS[type] : 'Tous les formats'}</option>)}
              </select>
            </label>
            <label className="grid gap-2 text-xs font-semibold first-letter:uppercase text-white/55">
              Statut
              <select
                value={filters.status}
                onChange={(event) => changeFilter('status', event.target.value)}
                disabled={catalog.isPending}
                className="min-h-11 rounded-lg border border-white/10 bg-[#1d1b21] px-3 text-sm normal-case tracking-normal text-white focus:outline-none focus:ring-2 focus:ring-[var(--mw-accent-coral)]"
                aria-label="Filtrer le tirage par statut"
              >
                {randomStatuses.map((status) => <option key={status || 'all'} value={status}>{status ? STATUS_LABELS[status] : 'Tous les statuts'}</option>)}
              </select>
            </label>
            <Button
              type="button"
              onClick={() => choose(filters)}
              disabled={catalog.isPending || eligible.length < 2}
              className="min-h-11 gap-2 bg-[var(--mw-accent-coral)] text-[#131216] hover:bg-[#ff6b55]"
              data-testid="random-reroll"
            >
              <Dices className="h-4 w-4" aria-hidden="true" /> Une autre
            </Button>
          </section>

          {catalog.isPending ? (
            <div className="py-20 text-center text-white/55" role="status">
              <RefreshCw className="mx-auto mb-3 h-7 w-7 animate-spin" aria-hidden="true" />
              La vague parcourt le catalogue…
            </div>
          ) : catalog.isError ? (
            <div className="rounded-2xl border border-red-400/20 bg-red-400/[0.06] p-8 text-center" role="alert">
              <p className="mb-4 text-white/75">Impossible de charger le catalogue canonique.</p>
              <Button onClick={() => catalog.refetch()} disabled={catalog.isFetching}>Réessayer</Button>
            </div>
          ) : selected ? (
            <article className="relative isolate grid overflow-hidden text-[#131216] md:grid-cols-[minmax(260px,0.72fr)_1.28fr]" style={{ '--pulp': mood.paper } as CSSProperties} data-testid={`random-result-${selected.id}`}>
              <InkBackdrop mood={mood.key} focus={RESULT_FOCUS} layoutKey="result" />
              <div className="relative min-h-[420px] border-[5px] border-[#131216] bg-[#131216]">
                <MangaCover src={selected.cover_image} alt={`Couverture de ${selected.title}`} className="absolute inset-0 h-full w-full object-cover" />
              </div>
              <div className="flex flex-col justify-center p-6 pb-16 md:p-12" data-quiet>
                <div className="mb-5 flex flex-wrap gap-2">
                  {selected.manga_type && TYPE_LABELS[selected.manga_type] ? <span className="bg-[#131216] px-3 py-1 text-sm font-bold text-[#f7f5f2]">{TYPE_LABELS[selected.manga_type]}</span> : null}
                  <span className="border-2 border-[#131216] px-3 py-0.5 text-sm font-bold">{discoveryStatusLabel(selected.status)}</span>
                </div>
                <h2 className={`font-editorial ${selected.title.length > 30 ? 'text-2xl md:text-3xl' : 'text-3xl md:text-5xl'}`}>{selected.title}</h2>
                <p className="mt-3 text-base">{selected.author || 'Auteur non renseigné'}</p>
                {selected.genre?.length ? <p className="mt-5 text-base font-medium leading-7">{selected.genre.slice(0, 6).map(genreLabel).join(' · ')}</p> : null}
                <p className="mt-5 text-base font-bold"><span lang="ja" aria-hidden="true">{mood.kana}</span> {mood.romaji} : {mood.gloss}</p>
                <p className="mt-6 text-sm">1 œuvre parmi {eligible.length}</p>
                <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                  <Button asChild className="min-h-11 bg-[#131216] font-bold text-[#f7f5f2] hover:bg-[#ff4b33] hover:text-[#131216]">
                    <Link to={`/manga/${selected.id}`}>Découvrir cette œuvre</Link>
                  </Button>
                  <Button variant="outline" onClick={() => choose(filters)} disabled={eligible.length < 2} className="min-h-11 gap-2 border-[3px] border-[#131216] bg-[var(--pulp)] font-bold text-[#131216] hover:bg-[#131216] hover:text-[#f7f5f2]">
                    <Dices className="h-4 w-4" aria-hidden="true" /> Relancer la vague
                  </Button>
                </div>
              </div>
            </article>
          ) : (
            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-10 text-center">
              <Search className="mx-auto mb-3 h-8 w-8 text-white/60" aria-hidden="true" />
              <h2 className="text-xl font-bold">Aucune œuvre pour ces filtres</h2>
              <p className="mt-2 text-sm text-white/60">Élargissez le format ou le statut pour reprendre le tirage.</p>
              <Button variant="outline" onClick={() => choose({ type: '', status: '' })} className="mt-5 min-h-11 border-white/15 bg-transparent text-white hover:bg-white/[0.06] hover:text-white">Réinitialiser les filtres</Button>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Random;
