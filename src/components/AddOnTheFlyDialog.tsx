import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Globe, Link2, LoaderCircle, Search, Sparkles } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import MemberImage from '@/components/MemberImage';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { resolveMangaUrlToSource } from '@/domain/onTheFlyUrl';
import { searchAllSources, type SourceSearchResult, type SourceType } from '@/integrations/sources';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const LIVE_SOURCES: SourceType[] = [
  'suwayomi',
  'stripstream',
  'mangasorigines',
  'scantrad',
  'sushiscan',
  'scanvf',
  'originmanga',
  'mangadex',
  'mangaread',
  'comicksource',
];

export function AddOnTheFlyDialog({ open, onOpenChange }: Props) {
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<SourceSearchResult[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const detectedUrl = resolveMangaUrlToSource(input);

  const handleOpenDetectedUrl = () => {
    if (!detectedUrl) return;
    onOpenChange(false);
    navigate(`/manga/${encodeURIComponent(detectedUrl.mangaId)}?source=${encodeURIComponent(detectedUrl.source)}`);
  };

  const handleLiveSearch = async (event: React.FormEvent) => {
    event.preventDefault();
    if (detectedUrl) {
      handleOpenDetectedUrl();
      return;
    }
    const query = input.trim();
    if (query.length < 2) return;
    setSearching(true);
    setErrorMessage(null);
    try {
      const found = await searchAllSources(query, 1, LIVE_SOURCES);
      setResults(found.slice(0, 24));
      if (found.length === 0) {
        setErrorMessage('Aucun titre trouvé en direct sur les sources FR et Comick Source API.');
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Recherche en direct indisponible.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl border-[var(--mw-border)] bg-[var(--mw-surface)] text-white">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-editorial text-xl">
            <Sparkles className="h-5 w-5 text-[var(--mw-accent-coral)]" />
            Lire un manga à la volée
          </DialogTitle>
          <DialogDescription className="text-[var(--mw-text-secondary)]">
            Colle une URL (Mangas Origines, Scantrad, Sushi-Scan, MangaDex ou n’importe quelle source Comick Source API) ou lance une recherche en direct.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleLiveSearch} className="space-y-3">
          <div className="flex gap-2">
            <Input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="https://mangaskai.com/manga/... ou titre du manga"
              className="h-11 border-white/15 bg-black/25 text-sm"
            />
            <Button type="submit" className="btn-gradient h-11 shrink-0" disabled={searching || input.trim().length < 2}>
              {searching ? <LoaderCircle className="h-4 w-4 animate-spin" /> : detectedUrl ? <Link2 className="h-4 w-4" /> : <Search className="h-4 w-4" />}
              <span className="ml-1.5 hidden sm:inline">{detectedUrl ? 'Ouvrir' : 'Chercher'}</span>
            </Button>
          </div>

          {detectedUrl && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-emerald-200">URL détectée : {detectedUrl.label}</p>
                <p className="truncate text-white/60">{detectedUrl.mangaId}</p>
              </div>
              <Button type="button" size="sm" className="btn-gradient shrink-0" onClick={handleOpenDetectedUrl}>
                Ouvrir la fiche
              </Button>
            </div>
          )}
        </form>

        {errorMessage && (
          <p className="rounded-lg border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            {errorMessage}
          </p>
        )}

        {results.length > 0 && (
          <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {results.map((item) => (
              <button
                key={`${item.source}-${item.id}`}
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  navigate(`/manga/${encodeURIComponent(item.id)}?source=${encodeURIComponent(item.source)}`);
                }}
                className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-black/20 p-2.5 text-left transition-colors hover:border-[var(--mw-accent-coral)]/50 hover:bg-white/5"
              >
                {item.coverUrl ? (
                  <MemberImage
                    src={item.coverUrl}
                    alt=""
                    className="h-14 w-10 shrink-0 rounded object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="flex h-14 w-10 shrink-0 items-center justify-center rounded bg-white/10">
                    <Globe className="h-4 w-4 text-white/60" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{item.title}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <Badge variant="outline" className="border-white/15 text-xs first-letter:uppercase">
                      {item.source}
                    </Badge>
                    {item.status && <span className="text-[11px] text-white/60 capitalize">{item.status}</span>}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
