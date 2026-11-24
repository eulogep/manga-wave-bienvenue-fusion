import { Keyboard, Pin, RotateCcw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ReaderMode, ReaderPreferences, ReadingDirection } from '@/hooks/useReaderPreferences';
import type { ChapterSourceAlternative } from '@/hooks/useMangaReader';
import type { EffectiveReaderResolution } from '@/domain/readerFormatPolicy';

type Props = {
  preferences: ReaderPreferences;
  effectiveMode: ReaderMode;
  effectiveDirection: ReadingDirection;
  modeOrigin: EffectiveReaderResolution['origin'];
  onChange: (changes: Partial<ReaderPreferences>) => void;
  onSelectMode: (mode: ReaderMode, direction: ReadingDirection) => void;
  onSaveSeriesOverride?: () => void;
  onClearSeriesOverride?: () => void;
  onOpenShortcuts?: () => void;
  onReset: () => void;
  onClose: () => void;
  currentSource: string;
  currentSourceLanguage: string;
  sourceAlternatives: ChapterSourceAlternative[];
  sourceAlternativesLoading: boolean;
  onSelectSource: (alternative: ChapterSourceAlternative) => void;
};

const MODES: Array<{ value: ReaderPreferences['mode']; label: string; description: string }> = [
  { value: 'vertical', label: 'Vertical', description: 'Défilement avec espaces' },
  { value: 'webtoon', label: 'Webtoon', description: 'Ruban continu' },
  { value: 'single_page', label: 'Page simple', description: 'Une page centrée' },
  { value: 'double_page', label: 'Double page', description: 'Deux pages + spreads auto' },
  { value: 'manga_rtl', label: 'Manga RTL', description: 'Lecture droite vers gauche' },
  { value: 'comic_ltr', label: 'Comic LTR', description: 'Lecture gauche vers droite' },
];

const BACKGROUNDS: Array<{ value: ReaderPreferences['background']; label: string; color: string }> = [
  { value: 'ink', label: 'Encre', color: '#061622' },
  { value: 'night', label: 'Nuit', color: '#141c28' },
  { value: 'paper', label: 'Papier', color: '#d9d4c8' },
];

const ORIGIN_LABEL: Record<EffectiveReaderResolution['origin'], string> = {
  series_override: 'Mémorisé pour cette série',
  auto_format: 'Choisi auto selon le format',
  global: 'Réglage global',
};

const formatLastSuccess = (value: string | null) => {
  if (!value) return 'Pas encore mesuré';
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
};

const ReaderSettingsPanel = ({
  preferences,
  effectiveMode,
  effectiveDirection,
  modeOrigin,
  onChange,
  onSelectMode,
  onSaveSeriesOverride,
  onClearSeriesOverride,
  onOpenShortcuts,
  onReset,
  onClose,
  currentSource,
  currentSourceLanguage,
  sourceAlternatives,
  sourceAlternativesLoading,
  onSelectSource,
}: Props) => (
  <aside
    className="fixed inset-y-0 right-0 z-[60] w-full max-w-[100vw] overflow-y-auto overscroll-contain border-l border-[var(--mw-border)] bg-[var(--mw-surface)] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[var(--mw-text-primary)] shadow-2xl sm:max-w-sm"
    aria-label="Réglages du lecteur"
    role="dialog"
    aria-modal="true"
  >
    <div className="sticky top-0 z-10 -mx-5 -mt-5 mb-6 flex items-center justify-between gap-4 border-b border-[var(--mw-border)] bg-[var(--mw-surface)] px-5 pb-4 pt-5">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--mw-brand-secondary)]">Lecteur</p>
        <h2 className="font-editorial text-xl font-semibold">Préférences</h2>
      </div>
      <Button variant="ghost" size="icon" className="h-11 w-11" onClick={onClose} aria-label="Fermer les réglages">
        <X className="h-5 w-5" />
      </Button>
    </div>

    <fieldset className="mb-7 space-y-3 border-b border-[var(--mw-border)] pb-6">
      <legend className="mb-3 text-sm font-semibold">Sources</legend>
      <div className="flex min-h-14 items-center justify-between gap-3 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-2">
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold capitalize">{currentSource}</span>
          <span className="block text-[11px] text-[var(--mw-text-secondary)]">{currentSourceLanguage.toUpperCase()} · Source active</span>
        </span>
        <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-300">Active</span>
      </div>

      {sourceAlternativesLoading && (
        <p className="text-xs text-[var(--mw-text-secondary)]">Recherche des autres sources…</p>
      )}

      {sourceAlternatives.map((alternative, index) => (
        <button
          key={`${alternative.source}-${alternative.mangaId}`}
          type="button"
          disabled={!alternative.available}
          onClick={() => onSelectSource(alternative)}
          className="flex min-h-14 w-full items-center justify-between gap-3 rounded-lg border border-[var(--mw-border)] bg-black/10 px-3 py-2 text-left transition-colors hover:border-white/30 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{alternative.sourceName}</span>
            <span className="block text-[11px] text-[var(--mw-text-secondary)]">
              {alternative.language.toUpperCase()} · {alternative.available ? 'Chapitre disponible' : 'Chapitre absent'}
            </span>
            <span className="block text-[10px] text-white/50">
              {index === 0 && alternative.available ? 'Recommandée · ' : ''}
              Disponibilité {Math.round(alternative.scoreBreakdown.availability)} · Langue {Math.round(alternative.scoreBreakdown.language)} · Couverture {Math.round(alternative.scoreBreakdown.chapterCoverage)}
            </span>
            <span className="block text-[10px] text-white/40">Dernier succès : {formatLastSuccess(alternative.lastSuccessfulRequest)}</span>
          </span>
          <span className="shrink-0 text-xs font-semibold text-[var(--mw-accent-blue)]">{Math.round(alternative.sourceScore)}/100</span>
        </button>
      ))}
    </fieldset>

    <fieldset className="space-y-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <legend className="text-sm font-semibold">Mode de lecture</legend>
        <span className="text-[10px] uppercase tracking-wider text-[var(--mw-accent-blue)]">
          {ORIGIN_LABEL[modeOrigin]}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {MODES.map((mode) => (
          <button
            key={mode.value}
            type="button"
            aria-pressed={effectiveMode === mode.value}
            onClick={() => {
              const nextDirection: ReadingDirection = mode.value === 'comic_ltr'
                ? 'ltr'
                : mode.value === 'manga_rtl'
                  ? 'rtl'
                  : effectiveDirection;
              onSelectMode(mode.value, nextDirection);
            }}
            className={`min-h-16 rounded-lg border p-3 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mw-brand-secondary)] ${
              effectiveMode === mode.value
                ? 'border-[var(--mw-brand-primary)] bg-[#ff4d5a]/10'
                : 'border-[var(--mw-border)] bg-black/10 hover:border-white/30'
            }`}
          >
            <span className="block text-sm font-semibold">{mode.label}</span>
            <span className="mt-1 block text-[11px] text-[var(--mw-text-secondary)]">{mode.description}</span>
          </button>
        ))}
      </div>

      {(onSaveSeriesOverride || onClearSeriesOverride) && (
        <div className="flex items-center gap-2 pt-1">
          {onSaveSeriesOverride && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 flex-1 border-white/15 bg-white/5 text-xs text-white/85 hover:bg-white/10"
              onClick={onSaveSeriesOverride}
            >
              <Pin className="mr-1.5 h-3.5 w-3.5 text-[var(--mw-accent-coral)]" />
              Mémoriser pour cette série
            </Button>
          )}
          {modeOrigin === 'series_override' && onClearSeriesOverride && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-9 text-xs text-white/60 hover:text-white"
              onClick={onClearSeriesOverride}
            >
              Global
            </Button>
          )}
        </div>
      )}

      <div className="space-y-2 pt-2">
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/15 px-3 py-2.5 text-xs">
          <span>Mode auto par format (Manhwa → Webtoon)</span>
          <input
            type="checkbox"
            checked={preferences.autoFormatMode}
            onChange={(event) => onChange({ autoFormatMode: event.target.checked })}
            className="h-4 w-4 accent-[#ff4d5a]"
          />
        </label>
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/15 px-3 py-2.5 text-xs">
          <span>Enchaîner le chapitre suivant (continu)</span>
          <input
            type="checkbox"
            checked={preferences.seamlessNextChapter}
            onChange={(event) => onChange({ seamlessNextChapter: event.target.checked })}
            className="h-4 w-4 accent-[#ff4d5a]"
          />
        </label>
      </div>
    </fieldset>

    <div className="mt-7 space-y-5 border-t border-[var(--mw-border)] pt-6">
      <label className="block text-sm font-medium">
        Ajustement
        <select
          value={preferences.fitMode}
          onChange={(event) => onChange({ fitMode: event.target.value as ReaderPreferences['fitMode'] })}
          className="mt-2 h-11 w-full rounded-lg border border-[var(--mw-border)] bg-[var(--mw-surface-elevated)] px-3 text-sm"
        >
          <option value="width">Largeur</option>
          <option value="height">Hauteur</option>
          <option value="original">Taille originale</option>
        </select>
      </label>

      <label className="block text-sm font-medium">
        Zoom <span className="float-right text-[var(--mw-text-secondary)]">{Math.round(preferences.zoom * 100)}%</span>
        <input
          type="range"
          min="0.5"
          max="2"
          step="0.05"
          value={preferences.zoom}
          onChange={(event) => onChange({ zoom: Number(event.target.value) })}
          className="mt-1 h-11 w-full accent-[#1ea7ff]"
        />
      </label>

      <label className="block text-sm font-medium">
        Espace entre pages <span className="float-right text-[var(--mw-text-secondary)]">{preferences.pageGap}px</span>
        <input
          type="range"
          min="0"
          max="48"
          step="4"
          value={preferences.pageGap}
          onChange={(event) => onChange({ pageGap: Number(event.target.value) })}
          className="mt-1 h-11 w-full accent-[#1ea7ff]"
        />
      </label>

      <label className="block text-sm font-medium">
        Luminosité <span className="float-right text-[var(--mw-text-secondary)]">{Math.round(preferences.brightness * 100)}%</span>
        <input
          type="range"
          min="0.5"
          max="1.25"
          step="0.05"
          value={preferences.brightness}
          onChange={(event) => onChange({ brightness: Number(event.target.value) })}
          className="mt-1 h-11 w-full accent-[#1ea7ff]"
        />
      </label>

      <label className="block text-sm font-medium">
        Filtre chaud / sépia <span className="float-right text-[var(--mw-text-secondary)]">{Math.round(preferences.warmth * 100)}%</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={preferences.warmth}
          onChange={(event) => onChange({ warmth: Number(event.target.value) })}
          className="mt-1 h-11 w-full accent-[#f5a623]"
        />
      </label>

      <label className="block text-sm font-medium">
        Vitesse d’auto-scroll <span className="float-right text-[var(--mw-text-secondary)]">{preferences.autoScrollSpeed} px/s</span>
        <input
          type="range"
          min="15"
          max="200"
          step="5"
          value={preferences.autoScrollSpeed}
          onChange={(event) => onChange({ autoScrollSpeed: Number(event.target.value) })}
          className="mt-1 h-11 w-full accent-[#1ea7ff]"
        />
      </label>

      <label className="block text-sm font-medium">
        Pages préchargées <span className="float-right text-[var(--mw-text-secondary)]">{preferences.preloadCount}</span>
        <input
          type="range"
          min="1"
          max="8"
          step="1"
          value={preferences.preloadCount}
          onChange={(event) => onChange({ preloadCount: Number(event.target.value) })}
          className="mt-1 h-11 w-full accent-[#1ea7ff]"
        />
      </label>

      <div>
        <p className="mb-2 text-sm font-medium">Fond</p>
        <div className="grid grid-cols-3 gap-2">
          {BACKGROUNDS.map((background) => (
            <button
              key={background.value}
              type="button"
              aria-pressed={preferences.background === background.value}
              onClick={() => onChange({ background: background.value })}
              className={`h-11 rounded-lg border text-xs font-semibold ${
                preferences.background === background.value ? 'border-[var(--mw-brand-primary)]' : 'border-[var(--mw-border)]'
              }`}
              style={{ backgroundColor: background.color, color: background.value === 'paper' ? '#182431' : '#edeff2' }}
            >
              {background.label}
            </button>
          ))}
        </div>
      </div>

      <label className="block text-sm font-medium">
        Sens de lecture
        <select
          value={effectiveDirection}
          onChange={(event) => onChange({ readingDirection: event.target.value as ReaderPreferences['readingDirection'] })}
          className="mt-2 h-11 w-full rounded-lg border border-[var(--mw-border)] bg-[var(--mw-surface-elevated)] px-3 text-sm"
        >
          <option value="rtl">Droite vers gauche</option>
          <option value="ltr">Gauche vers droite</option>
        </select>
      </label>
    </div>

    <div className="mt-7 space-y-2.5">
      {onOpenShortcuts && (
        <Button variant="outline" className="h-11 w-full border-[var(--mw-border)]" onClick={onOpenShortcuts}>
          <Keyboard className="mr-2 h-4 w-4" /> Raccourcis clavier & gestes (?)
        </Button>
      )}
      <Button variant="outline" className="h-11 w-full border-[var(--mw-border)]" onClick={onReset}>
        <RotateCcw className="mr-2 h-4 w-4" /> Réinitialiser
      </Button>
    </div>
  </aside>
);

export default ReaderSettingsPanel;
