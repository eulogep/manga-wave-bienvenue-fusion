/** A reader's first panel of 2027. It stays on the device: nothing here is ever sent. */
export const PANEL = { w: 800, h: 1000 } as const;
export const INKS = ['encre', 'vermillon', 'blanc'] as const;
export const PANEL_PAPERS = ['rose', 'jaune', 'bleu', 'vert', 'violet', 'blanc'] as const;
export const WORDS_LIMIT = 40;
const STROKE_LIMIT = 400;
const NUMBER_LIMIT = 36_000;

export type InkName = (typeof INKS)[number];
export type PanelPaper = (typeof PANEL_PAPERS)[number];
/** `points` is flat: x, y, weight (0 to 100), on the 800 × 1000 panel. */
export type Stroke = { ink: InkName; width: number; points: number[] };
export type FirstPanel = { paper: PanelPaper; words: string; auto: boolean; strokes: Stroke[] };

export const emptyPanel = (): FirstPanel => ({ paper: 'rose', words: '', auto: false, strokes: [] });
export const isBlank = (panel: FirstPanel) => !panel.auto && panel.strokes.length === 0 && !panel.words.trim();
export const isFull = (panel: FirstPanel) => panel.strokes.length >= STROKE_LIMIT || panel.strokes.reduce((sum, stroke) => sum + stroke.points.length, 0) >= NUMBER_LIMIT;
export const cleanWords = (value: string) => [...value.replace(/\s+/g, ' ')].slice(0, WORDS_LIMIT).join('');

const clamp = (value: number, max: number) => Math.min(max, Math.max(0, Math.round(value)));

/** Fast strokes run thin and slow ones thick, like a dip pen; a stylus gives its own pressure. */
export function penWeight(pressure: number | null, distance: number, elapsed: number): number {
  if (pressure !== null) return clamp(25 + pressure * 75, 100);
  return clamp(100 - Math.min(62, (distance / Math.max(1, elapsed)) * 26), 100);
}

export function addPoint(points: number[], x: number, y: number, weight: number): boolean {
  const last = points.length - 3;
  if (last >= 0 && Math.hypot(points[last] - x, points[last + 1] - y) < 3) return false;
  // Weight follows with a delay, so the line never jumps from thin to thick.
  points.push(clamp(x, PANEL.w), clamp(y, PANEL.h), last >= 0 ? clamp(points[last + 2] * 0.7 + weight * 0.3, 100) : clamp(weight, 100));
  return true;
}

export const savePanel = (panel: FirstPanel) => JSON.stringify({ v: 1, ...panel });

/** Storage can hold anything: what does not fit is dropped. */
export function readPanel(raw: string | null): FirstPanel | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<FirstPanel> & { v?: number };
    if (data?.v !== 1 || !Array.isArray(data.strokes)) return null;
    return {
      paper: PANEL_PAPERS.includes(data.paper as PanelPaper) ? data.paper as PanelPaper : 'rose',
      words: typeof data.words === 'string' ? cleanWords(data.words) : '',
      auto: data.auto === true,
      strokes: data.strokes.slice(0, STROKE_LIMIT).filter((stroke): stroke is Stroke => Boolean(stroke)
        && INKS.includes(stroke.ink) && stroke.width > 0 && stroke.width <= 60 && Array.isArray(stroke.points)
        && stroke.points.length >= 3 && stroke.points.length % 3 === 0 && stroke.points.every((value) => Number.isFinite(value))),
    };
  } catch { return null; }
}
