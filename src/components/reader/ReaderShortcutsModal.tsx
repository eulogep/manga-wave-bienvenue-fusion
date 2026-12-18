import { Keyboard, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

type Props = {
  onClose: () => void;
};

const SHORTCUTS = [
  { keys: '← / →', description: 'Page précédente / suivante (adapté RTL/LTR)' },
  { keys: 'Espace', description: 'Page suivante en mode paginé' },
  { keys: 'A', description: 'Démarrer / mettre en pause l’auto-scroll (mode continu)' },
  { keys: 'B', description: 'Ouvrir les signets & notes de la planche' },
  { keys: 'S', description: 'Ouvrir / fermer les réglages du lecteur' },
  { keys: 'F', description: 'Basculer en plein écran' },
  { keys: '?', description: 'Afficher / masquer cette aide' },
  { keys: 'Échap', description: 'Fermer le panneau ouvert' },
  { keys: 'Double-tap / Pinch', description: 'Zoom tactile mobile (réinitialisable en 1 tap)' },
];

export function ReaderShortcutsModal({ onClose }: Props) {
  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Raccourcis clavier et gestes"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[var(--mw-border)] bg-[var(--mw-surface)] p-5 text-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Keyboard className="h-5 w-5 text-[var(--mw-accent-coral)]" />
            <h2 className="font-editorial text-lg font-semibold">Raccourcis & Gestes</h2>
          </div>
          <Button variant="ghost" size="icon" className="h-9 w-9" onClick={onClose} aria-label="Fermer l’aide">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <ul className="divide-y divide-white/10 text-sm">
          {SHORTCUTS.map((item) => (
            <li key={item.keys} className="flex items-center justify-between gap-4 py-2.5">
              <span className="text-xs text-white/70">{item.description}</span>
              <kbd className="shrink-0 rounded border border-white/15 bg-black/30 px-2 py-0.5 font-mono text-[11px] text-white">
                {item.keys}
              </kbd>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
