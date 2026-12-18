import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { HardDrive, LogOut, Search as SearchIcon, ShieldCheck } from 'lucide-react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { StripstreamCover } from '@/components/stripstream/StripstreamCover';
import { useDocumentMetadata } from '@/hooks/useDocumentMetadata';
import { formatDocumentTitle } from '@/domain/documentMetadata';
import {
  isBlockedMixedContent,
  isStripstreamToken,
  normalizeStripstreamUrl,
  type StripstreamConfig,
} from '@/domain/stripstream';
import { saveStripstreamConfig, testStripstreamConnection } from '@/integrations/stripstream/client';
import { useStripstreamConfig, useStripstreamSeriesList } from '@/hooks/useStripstream';

const GUIDE_URL = 'https://github.com/julienfroidefond/stripstream-librarian#d%C3%A9marrage-rapide';

const ConnectForm = () => {
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const baseUrl = normalizeStripstreamUrl(url);
    if (!baseUrl) return setError("Cette adresse n'est pas valide. Exemple : https://biblio.mondomaine.fr");
    if (isBlockedMixedContent(baseUrl, window.location.protocol)) {
      return setError('Ton serveur doit être servi en https pour être lu depuis Manga Wave (sauf sur localhost).');
    }
    if (!isStripstreamToken(token)) return setError('Le token doit commencer par « stl_ ». Crée un token de lecture dans le backoffice Stripstream.');
    const config: StripstreamConfig = { baseUrl, token: token.trim() };
    setChecking(true);
    try {
      await testStripstreamConnection(config);
      saveStripstreamConfig(config);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setChecking(false);
    }
  };

  return (
    <section className="mx-auto max-w-2xl rounded-3xl border border-manga-purple/30 bg-gradient-to-br from-manga-purple/15 to-manga-cyan/5 p-6 md:p-10">
      <HardDrive className="mb-4 h-10 w-10 text-manga-cyan" />
      <h2 className="mb-2 font-outfit text-2xl font-bold">Connecte ton serveur Stripstream</h2>
      <p className="mb-6 text-sm leading-relaxed text-white/60">
        <a href="https://github.com/julienfroidefond/stripstream-librarian" target="_blank" rel="noreferrer" className="text-cyan-300 underline-offset-2 hover:underline">Stripstream Librarian</a>{' '}
        est un serveur que tu héberges chez toi pour ranger tes propres fichiers CBZ, CBR, PDF et EPUB. Une fois connecté, tu lis ta collection ici, avec ta progression synchronisée.
      </p>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Adresse du serveur (API)</span>
          <Input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://biblio.mondomaine.fr" inputMode="url" autoComplete="url" required />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Token de lecture</span>
          <Input value={token} onChange={(event) => setToken(event.target.value)} placeholder="stl_xxxx_…" type="password" autoComplete="off" required />
        </label>
        {error && <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-red-200">{error}</p>}
        <Button type="submit" className="btn-gradient w-full rounded-full sm:w-auto sm:px-8" disabled={checking}>
          {checking ? 'Vérification…' : 'Connecter mon serveur'}
        </Button>
      </form>
      <div className="mt-6 flex gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-xs leading-relaxed text-white/55">
        <ShieldCheck className="mt-0.5 h-4 w-4 flex-none text-manga-cyan" />
        <p>
          L'adresse et le token restent dans ce navigateur : ton navigateur parle directement à ton serveur, sans passer par Manga Wave.
          Utilise un token de scope <code>read</code>, jamais <code>admin</code>. Ton serveur doit autoriser ce site (CORS) :
          voir le <a href={GUIDE_URL} target="_blank" rel="noreferrer" className="text-cyan-300 hover:underline">guide d'installation</a> et la note dans <code>docs/STRIPSTREAM.md</code>.
        </p>
      </div>
    </section>
  );
};

const SeriesGrid = ({ config }: { config: StripstreamConfig }) => {
  const [input, setInput] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => {
    const timer = window.setTimeout(() => { setQ(input.trim()); setPage(1); }, 300);
    return () => window.clearTimeout(timer);
  }, [input]);
  const { data, isPending, isError, error, refetch, isFetching } = useStripstreamSeriesList(config, q, page);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
          <Input value={input} onChange={(event) => setInput(event.target.value)} placeholder="Chercher dans ma collection" className="pl-9" aria-label="Chercher dans ma collection" />
        </div>
        <span className="text-xs text-white/45">{new URL(config.baseUrl).host}</span>
        <Button variant="outline" size="sm" className="rounded-full" onClick={() => saveStripstreamConfig(null)}>
          <LogOut className="mr-2 h-4 w-4" /> Déconnecter
        </Button>
      </div>

      {isError ? (
        <section role="alert" className="mx-auto max-w-xl rounded-2xl border border-destructive/40 bg-destructive/10 p-8 text-center">
          <h2 className="mb-2 text-xl font-bold">Collection indisponible</h2>
          <p className="mb-6 text-sm text-white/60">{error?.message}</p>
          <Button className="btn-gradient" onClick={() => void refetch()} disabled={isFetching}>Réessayer</Button>
        </section>
      ) : isPending ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6" aria-busy="true">
          {Array.from({ length: 12 }, (_, index) => <div key={index} className="aspect-[2/3] animate-pulse rounded-xl bg-white/5" />)}
        </div>
      ) : data.items.length === 0 ? (
        <section className="rounded-3xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-16 text-center">
          <h2 className="mb-2 text-xl font-bold">{q ? 'Aucune série ne correspond' : 'Ta collection est vide'}</h2>
          <p className="mx-auto max-w-md text-sm text-white/50">{q ? 'Essaie un autre titre.' : 'Ajoute des fichiers dans une bibliothèque de ton serveur, puis lance une analyse depuis son backoffice.'}</p>
        </section>
      ) : (
        <>
          <p className="mb-4 text-sm text-white/50">{data.total} série{data.total > 1 ? 's' : ''}</p>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {data.items.map((series) => (
              <li key={series.series_id}>
                <Link to={`/stripstream/series/${series.series_id}`} className="group block rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-manga-cyan">
                  <StripstreamCover config={config} coverUrl={series.cover_url} bookId={series.first_book_id} alt="" className="transition-transform duration-300 group-hover:-translate-y-1" />
                  <h3 className="mt-2 line-clamp-2 text-sm font-semibold">{series.name}</h3>
                  <p className="text-xs text-white/45">
                    {series.books_read_count}/{series.book_count} lu{series.books_read_count > 1 ? 's' : ''}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <nav className="mt-8 flex items-center justify-center gap-3" aria-label="Pages de la collection">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Précédent</Button>
              <span className="text-sm text-white/60">Page {page} / {pages}</span>
              <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>Suivant</Button>
            </nav>
          )}
        </>
      )}
    </>
  );
};

const Stripstream = () => {
  useDocumentMetadata(formatDocumentTitle('Mes fichiers (Stripstream)'));
  const config = useStripstreamConfig();

  return (
    <div className="flex min-h-screen flex-col bg-[#080c14] text-white">
      <Header />
      <main className="section-padding flex-1 py-10 md:py-14">
        <div className="container mx-auto">
          <section className="mb-8">
            <Link to="/library" className="inline-flex min-h-11 items-center text-cyan-300">← Ma bibliothèque</Link>
            <p className="mb-2 text-xs font-semibold tracking-widest text-manga-cyan">MES FICHIERS</p>
            <h1 className="mb-2 font-japanese text-4xl font-bold md:text-5xl">
              Ma <span className="glow-text">collection perso</span>
            </h1>
            <p className="text-sm text-white/50 md:text-base">Tes propres BD, mangas et ebooks, servis par ton serveur Stripstream Librarian.</p>
          </section>
          {config ? <SeriesGrid config={config} /> : <ConnectForm />}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Stripstream;
