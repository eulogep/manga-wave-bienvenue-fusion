import { useEffect, useState } from 'react';
import { Bookmark, BookmarkCheck, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  MAX_BOOKMARK_NOTE_LENGTH,
  type ChapterBookmark,
} from '@/domain/chapterBookmarks';

type Props = {
  chapterNumber: string;
  currentPage: number;
  existingForCurrentPage: ChapterBookmark | null;
  bookmarks: ChapterBookmark[];
  onSave: (note: string) => void;
  onDelete: (bookmark: ChapterBookmark) => void;
  onJumpTo: (bookmark: ChapterBookmark) => void;
  onClose: () => void;
};

export function ChapterBookmarkDrawer({
  chapterNumber,
  currentPage,
  existingForCurrentPage,
  bookmarks,
  onSave,
  onDelete,
  onJumpTo,
  onClose,
}: Props) {
  const [note, setNote] = useState(existingForCurrentPage?.note || '');

  useEffect(() => {
    setNote(existingForCurrentPage?.note || '');
  }, [existingForCurrentPage?.id, existingForCurrentPage?.note, currentPage]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    onSave(note);
  };

  return (
    <aside
      className="fixed inset-y-0 right-0 z-[60] w-full max-w-[100vw] overflow-y-auto overscroll-contain border-l border-[var(--mw-border)] bg-[var(--mw-surface)] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[var(--mw-text-primary)] shadow-2xl sm:max-w-sm"
      aria-label="Signets et notes du chapitre"
      role="dialog"
      aria-modal="true"
    >
      <div className="sticky top-0 z-10 -mx-5 -mt-5 mb-5 flex items-center justify-between gap-4 border-b border-[var(--mw-border)] bg-[var(--mw-surface)] px-5 pb-4 pt-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--mw-accent-coral)]">Signets & Notes</p>
          <h2 className="font-editorial text-xl font-semibold">
            Ch. {chapterNumber || '—'} · Page {currentPage + 1}
          </h2>
        </div>
        <Button variant="ghost" size="icon" className="h-11 w-11" onClick={onClose} aria-label="Fermer les signets">
          <X className="h-5 w-5" />
        </Button>
      </div>

      <form onSubmit={handleSubmit} className="mb-6 space-y-3 rounded-xl border border-white/10 bg-black/20 p-4">
        <label className="block text-xs font-medium text-white/75" htmlFor="reader-bookmark-note">
          Note privée pour cette planche (optionnel)
        </label>
        <Textarea
          id="reader-bookmark-note"
          value={note}
          maxLength={MAX_BOOKMARK_NOTE_LENGTH}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Ex. Superbe double page, détail clé pour la suite…"
          rows={3}
          className="resize-none border-white/15 bg-white/5 text-sm text-white placeholder:text-white/35"
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-white/40">
            {note.length}/{MAX_BOOKMARK_NOTE_LENGTH}
          </span>
          <Button type="submit" size="sm" className="btn-gradient">
            {existingForCurrentPage ? (
              <>
                <BookmarkCheck className="mr-1.5 h-4 w-4" /> Mettre à jour
              </>
            ) : (
              <>
                <Bookmark className="mr-1.5 h-4 w-4" /> Enregistrer le signet
              </>
            )}
          </Button>
        </div>
      </form>

      <div>
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-white/60">
          Signets sur cette série ({bookmarks.length})
        </h3>
        {bookmarks.length === 0 ? (
          <p className="rounded-lg border border-dashed border-white/15 py-6 text-center text-xs text-white/45">
            Aucun signet enregistré pour cette série.
          </p>
        ) : (
          <div className="space-y-2">
            {bookmarks.map((bookmark) => (
              <div
                key={bookmark.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-white/10 bg-black/15 p-3"
              >
                <button
                  type="button"
                  onClick={() => onJumpTo(bookmark)}
                  className="min-w-0 flex-1 text-left transition-colors hover:text-[var(--mw-accent-coral-soft)]"
                >
                  <p className="text-xs font-semibold text-white">
                    Chapitre {bookmark.chapterNumber || '—'} · Page {bookmark.pageIndex + 1}
                  </p>
                  {bookmark.note ? (
                    <p className="mt-1 line-clamp-2 text-xs text-white/65">{bookmark.note}</p>
                  ) : (
                    <p className="mt-0.5 text-[11px] text-white/40">Planche marquée</p>
                  )}
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 shrink-0 text-white/45 hover:text-rose-400"
                  onClick={() => onDelete(bookmark)}
                  aria-label={`Supprimer le signet page ${bookmark.pageIndex + 1}`}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
