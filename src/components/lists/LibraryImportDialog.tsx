import { useMemo, useState } from 'react';
import { Check, FileUp, LoaderCircle, Upload } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { useCanonicalSearch } from '@/hooks/useCanonicalSearch';
import { useFavorites, useManga } from '@/hooks/useManga';
import { useToast } from '@/hooks/use-toast';
import {
  matchImportedEntries,
  parseLibraryImportContent,
} from '@/domain/libraryImport';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function LibraryImportDialog({ open, onOpenChange }: Props) {
  const [rawContent, setRawContent] = useState('');
  const [importing, setImporting] = useState(false);
  const catalog = useCanonicalSearch(open);
  const { favorites } = useManga();
  const { toggleFavorite } = useFavorites();
  const { toast } = useToast();

  const matchedRows = useMemo(() => {
    const entries = parseLibraryImportContent(rawContent);
    if (entries.length === 0) return [];
    const candidates = (catalog.data || []).map((work) => ({
      id: work.id,
      title: work.title,
      aliases: work.aliases || [],
    }));
    return matchImportedEntries(entries, candidates);
  }, [catalog.data, rawContent]);

  const exactMatches = matchedRows.filter((row) => row.confidence === 'EXACT' && row.matchedWork);
  const reviewMatches = matchedRows.filter((row) => row.confidence === 'REVIEW' && row.matchedWork);
  const unmatchedCount = matchedRows.filter((row) => row.confidence === 'UNMATCHED').length;

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawContent(text);
  };

  const handleCommitImport = async () => {
    // Two imported titles can match one work (title and alias): toggling it twice would remove it.
    const toImport = [...new Map([...exactMatches, ...reviewMatches]
      .flatMap((row) => (row.matchedWork ? [[row.matchedWork.id, row.matchedWork] as const] : []))).values()];
    if (toImport.length === 0) return;

    setImporting(true);
    let added = 0;
    try {
      for (const work of toImport) {
        if (!favorites.includes(work.id)) {
          await toggleFavorite.mutateAsync(work.id);
          added += 1;
        }
      }
      toast({
        title: 'Import terminé',
        description: `${added} nouveau${added > 1 ? 'x' : ''} manga${added > 1 ? 's' : ''} ajouté${added > 1 ? 's' : ''} à ta bibliothèque.`,
      });
      setRawContent('');
      onOpenChange(false);
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Import interrompu',
        description: error instanceof Error ? error.message : 'Certains titres n’ont pas pu être ajoutés.',
      });
    } finally {
      setImporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl border-[var(--mw-border)] bg-[var(--mw-surface)] text-white">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-editorial text-xl">
            <FileUp className="h-5 w-5 text-[var(--mw-accent-coral)]" />
            Importer une bibliothèque
          </DialogTitle>
          <DialogDescription className="text-[var(--mw-text-secondary)]">
            Supporte MyAnimeList (XML), AniList (JSON), Mihon/Tachiyomi (JSON), Manga Wave (JSON) et CSV.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-black/20 px-4 py-5 text-sm text-white/75 transition-colors hover:border-[var(--mw-accent-coral)]/50 hover:text-white">
            <Upload className="h-4 w-4 text-[var(--mw-accent-blue)]" />
            <span>Choisir un fichier (.xml, .json, .csv)</span>
            <input type="file" accept=".xml,.json,.csv,.txt" onChange={handleFileChange} className="hidden" />
          </label>

          <Textarea
            value={rawContent}
            onChange={(event) => setRawContent(event.target.value)}
            placeholder="Ou colle directement le contenu JSON / XML / CSV ici…"
            rows={4}
            className="border-white/15 bg-black/25 font-mono text-xs text-white"
          />

          {matchedRows.length > 0 && (
            <div className="space-y-3 rounded-xl border border-white/10 bg-black/20 p-3.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-400/30">
                  {exactMatches.length} exact{exactMatches.length > 1 ? 's' : ''}
                </Badge>
                <Badge className="bg-amber-500/20 text-amber-200 border-amber-400/30">
                  {reviewMatches.length} rapproché{reviewMatches.length > 1 ? 's' : ''}
                </Badge>
                <Badge variant="outline" className="border-white/15 text-white/55">
                  {unmatchedCount} hors catalogue
                </Badge>
              </div>

              <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1 text-xs">
                {matchedRows.slice(0, 40).map((row, idx) => (
                  <div key={`${row.entry.title}-${idx}`} className="flex items-center justify-between gap-2 rounded bg-white/[0.03] px-2.5 py-1.5">
                    <span className="truncate text-white/85">{row.entry.title}</span>
                    <span className={row.confidence === 'EXACT' ? 'text-emerald-300' : row.confidence === 'REVIEW' ? 'text-amber-300' : 'text-white/60'}>
                      {row.matchedWork ? `→ ${row.matchedWork.title}` : 'Non trouvé'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Annuler
            </Button>
            <Button
              type="button"
              className="btn-gradient"
              disabled={importing || exactMatches.length + reviewMatches.length === 0}
              onClick={() => void handleCommitImport()}
            >
              {importing ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
              Importer {exactMatches.length + reviewMatches.length} titre(s)
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
