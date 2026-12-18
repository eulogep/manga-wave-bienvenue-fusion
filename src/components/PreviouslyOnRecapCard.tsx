import { useState } from 'react';
import { History, LoaderCircle, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import {
  buildAntiSpoilerRecapPrompt,
  buildDeterministicRecap,
} from '@/domain/antiSpoilerRecap';
import type { ChapterBookmark } from '@/domain/chapterBookmarks';

type Props = {
  mangaTitle: string;
  synopsis?: string | null;
  lastReadChapter: number;
  lastReadAt?: string | null;
  bookmarks: ChapterBookmark[];
};

export function PreviouslyOnRecapCard({
  mangaTitle,
  synopsis,
  lastReadChapter,
  lastReadAt,
  bookmarks,
}: Props) {
  const [aiRecap, setAiRecap] = useState<string | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiUnavailable, setAiUnavailable] = useState(false);

  if (lastReadChapter <= 0) return null;

  const recap = buildDeterministicRecap({
    mangaTitle,
    synopsis,
    lastReadChapter,
    lastReadAt,
    bookmarks,
  });

  const handleGenerateAiRecap = async () => {
    setLoadingAi(true);
    setAiUnavailable(false);
    try {
      const prompt = buildAntiSpoilerRecapPrompt({
        mangaTitle,
        synopsis,
        lastReadChapter,
        lastReadAt,
        bookmarks,
      });
      const { data, error } = await supabase.functions.invoke('chapter-recap', {
        body: { prompt },
      });
      if (error || !data?.recap) {
        setAiUnavailable(true);
      } else {
        setAiRecap(String(data.recap));
      }
    } catch {
      setAiUnavailable(true);
    } finally {
      setLoadingAi(false);
    }
  };

  return (
    <section className="mt-8 rounded-2xl border border-[var(--mw-accent-blue)]/30 bg-[var(--mw-accent-blue)]/[0.06] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-[var(--mw-accent-blue)]" aria-hidden="true" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-white">
            Précédemment dans {mangaTitle}
          </h2>
        </div>
        <span className="text-xs font-medium text-[var(--mw-accent-blue)]">{recap.headline}</span>
      </div>

      {aiRecap ? (
        <p className="mt-3 text-sm leading-relaxed text-white/85 whitespace-pre-line">{aiRecap}</p>
      ) : (
        <div className="mt-3 space-y-2.5 text-sm text-white/75">
          {recap.synopsisExcerpt && <p>{recap.synopsisExcerpt}</p>}
          {recap.safeBookmarks.length > 0 && (
            <ul className="space-y-1 text-xs text-white/65">
              {recap.safeBookmarks.map((b) => (
                <li key={b.id}>
                  • Ch. {b.chapterNumber} (p.{b.pageIndex + 1}) : {b.note || 'Planche marquée'}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {!aiRecap && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-9 border-[var(--mw-accent-blue)]/40 bg-black/20 text-xs text-white hover:bg-[var(--mw-accent-blue)]/15"
            onClick={() => void handleGenerateAiRecap()}
            disabled={loadingAi}
          >
            {loadingAi ? <LoaderCircle className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Sparkles className="mr-1.5 h-3.5 w-3.5 text-[var(--mw-accent-blue)]" />}
            Rappel IA sans spoiler (≤ ch. {lastReadChapter})
          </Button>
          {aiUnavailable && (
            <span className="text-[11px] text-white/50">
              Clé IA non configurée côté Supabase — rappel local affiché.
            </span>
          )}
        </div>
      )}
    </section>
  );
}
