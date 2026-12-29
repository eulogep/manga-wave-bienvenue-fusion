import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Download, Eraser, Feather, Share2, Undo2 } from 'lucide-react';
import { addPoint, cleanWords, emptyPanel, INKS, isBlank, isFull, PANEL, PANEL_PAPERS, penWeight, readPanel, savePanel, WORDS_LIMIT, type FirstPanel as Panel, type InkName, type PanelPaper, type Stroke } from '@/domain/firstPanel';
import { useAmbientMotion } from '@/hooks/useAmbientMotion';
import { useToast } from '@/hooks/use-toast';
import { CREAM, INK, penStroke, type Sheet, WET } from '@/lib/inkSheet';
import { dawnScene, PAPERS } from '@/lib/plateScenes';
import { saveFile } from '@/lib/share';
import './FirstPanel.css';

const KEY = 'mw-premiere-case-2027';
const COLORS: Record<InkName, string> = { encre: INK, vermillon: WET, blanc: CREAM };
const INK_NAMES: Record<InkName, string> = { encre: 'Encre', vermillon: 'Vermillon', blanc: 'Gouache blanche' };
const PAPER_NAMES: Record<PanelPaper, string> = { rose: 'Rose', jaune: 'Jaune', bleu: 'Bleu', vert: 'Vert', violet: 'Violet', blanc: 'Blanc' };
const PENS = [[7, 'Plume'], [18, 'Pinceau'], [46, 'Brosse']] as const;
const UNDO_STEPS = 60;

const load = (): Panel => { try { return readPanel(window.localStorage.getItem(KEY)) || emptyPanel(); } catch { return emptyPanel(); } };

function inkStroke(ctx: CanvasRenderingContext2D, { ink, width, points }: Stroke) {
  ctx.fillStyle = COLORS[ink];
  if (points.length < 6) { ctx.beginPath(); ctx.arc(points[0], points[1], width / 2, 0, 6.3); ctx.fill(); return; }
  const path = Array.from({ length: points.length / 3 }, (_, index) => [points[index * 3], points[index * 3 + 1]] as const);
  ctx.fill(penStroke(path, width, [0.4, 0.3], (index) => points[index * 3 + 2] / 100));
}

function drawWords(ctx: CanvasRenderingContext2D, words: string) {
  if (!words.trim()) return;
  ctx.font = "700 34px 'Zen Kaku Gothic New',sans-serif";
  const lines: string[] = [''];
  for (const word of words.trim().split(' ')) {
    const longer = `${lines[lines.length - 1]} ${word}`.trim();
    if (ctx.measureText(longer).width > 560 && lines[lines.length - 1]) lines.push(word); else lines[lines.length - 1] = longer;
  }
  const width = Math.min(PANEL.w - 64, Math.max(...lines.map((line) => ctx.measureText(line).width)) + 48);
  ctx.fillStyle = CREAM; ctx.strokeStyle = INK; ctx.lineWidth = 6;
  ctx.fillRect(32, 32, width, lines.length * 44 + 30); ctx.strokeRect(32, 32, width, lines.length * 44 + 30);
  ctx.fillStyle = INK; ctx.textBaseline = 'middle';
  lines.forEach((line, index) => ctx.fillText(line, 56, 70 + index * 44, width - 48));
}

const frame = (ctx: CanvasRenderingContext2D) => { ctx.strokeStyle = INK; ctx.lineWidth = 16; ctx.lineJoin = 'miter'; ctx.strokeRect(0, 0, PANEL.w, PANEL.h); };

/** What goes to print: blue pencil never does. */
async function printPanel(panel: Panel): Promise<Blob> {
  const canvas = document.createElement('canvas');
  const [scale, margin, foot] = [1.25, 40, 90];
  canvas.width = PANEL.w * scale + margin * 2; canvas.height = PANEL.h * scale + margin * 2 + foot;
  const ctx = canvas.getContext('2d')!;
  await Promise.all([document.fonts.load("700 34px 'Zen Kaku Gothic New'", panel.words || 'a'), document.fonts.load("40px 'Dela Gothic One'", 'Manga Wave 2027')]).catch(() => []);
  ctx.fillStyle = CREAM; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save(); ctx.translate(margin, margin); ctx.scale(scale, scale); ctx.beginPath(); ctx.rect(0, 0, PANEL.w, PANEL.h); ctx.clip();
  dawnScene(PANEL.w, PANEL.h, PAPERS[panel.paper]).paint(ctx, panel.auto ? 1 : 0, { pencil: false });
  panel.strokes.forEach((stroke) => inkStroke(ctx, stroke));
  drawWords(ctx, panel.words); frame(ctx); ctx.restore();
  ctx.fillStyle = INK; ctx.font = "40px 'Dela Gothic One',sans-serif"; ctx.textBaseline = 'middle';
  ctx.fillText('2027', margin, canvas.height - 62);
  ctx.textAlign = 'right'; ctx.font = "26px 'Dela Gothic One',sans-serif"; ctx.fillText('Manga Wave', canvas.width - margin, canvas.height - 62);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Image impossible à créer'))), 'image/png'));
}

/** The first panel of 2027: a blue pencil sketch, and the reader holds the pen. */
export default function FirstPanel() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLCanvasElement | null>(null);
  const sheet = useRef<{ paper: PanelPaper; art: Sheet } | null>(null);
  const active = useRef<{ id: number; stroke: Stroke; time: number; x: number; y: number } | null>(null);
  const [panel, setPanel] = useState<Panel>(load);
  const [past, setPast] = useState<Panel[]>([]);
  const [ink, setInk] = useState<InkName>('encre');
  const [pen, setPen] = useState<number>(PENS[0][0]);
  const inking = useRef(0);
  const { moving } = useAmbientMotion();
  const { toast } = useToast();
  const canShare = typeof navigator !== 'undefined' && Boolean(navigator.canShare?.({ files: [new File([], 'case.png', { type: 'image/png' })] }));

  const change = useCallback((update: (panel: Panel) => Panel, undoable = true) => {
    const next = update(panel);
    if (undoable) setPast((steps) => [...steps, panel].slice(-UNDO_STEPS));
    setPanel(next);
    try { window.localStorage.setItem(KEY, savePanel(next)); } catch { /* full or private: the drawing lasts for this visit */ }
  }, [panel]);

  /** Everything but the stroke in progress, kept aside so drawing stays light. */
  const compose = useCallback((progress: number) => {
    const target = canvas.current;
    if (!target) return;
    if (!layer.current) { layer.current = document.createElement('canvas'); layer.current.width = target.width; layer.current.height = target.height; }
    if (sheet.current?.paper !== panel.paper) sheet.current = { paper: panel.paper, art: dawnScene(PANEL.w, PANEL.h, PAPERS[panel.paper]) };
    const ctx = layer.current.getContext('2d')!;
    ctx.setTransform(target.width / PANEL.w, 0, 0, target.height / PANEL.h, 0, 0);
    sheet.current.art.paint(ctx, progress);
    panel.strokes.forEach((stroke) => inkStroke(ctx, stroke));
    drawWords(ctx, panel.words); frame(ctx);
    target.getContext('2d')!.drawImage(layer.current, 0, 0);
  }, [panel]);

  useEffect(() => {
    let raf = 0;
    const goal = panel.auto ? 1 : 0;
    if (!moving || goal === 0 || inking.current >= 1) { inking.current = goal; compose(goal); return; }
    const start = performance.now() - inking.current * 5000;
    const loop = (time: number) => {
      inking.current = Math.min(1, Math.max(0, (time - start) / 5000));
      compose(inking.current);
      if (inking.current < 1) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [compose, moving, panel.auto]);

  const place = (event: { clientX: number; clientY: number }) => {
    const box = canvas.current!.getBoundingClientRect();
    return [((event.clientX - box.left) / box.width) * PANEL.w, ((event.clientY - box.top) / box.height) * PANEL.h] as const;
  };
  const down = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0 || active.current) return;
    if (isFull(panel)) { toast({ title: 'La case est pleine', description: 'Annule un trait ou recommence pour continuer.' }); return; }
    event.currentTarget.setPointerCapture(event.pointerId);
    const [x, y] = place(event);
    const stroke: Stroke = { ink, width: pen, points: [] };
    addPoint(stroke.points, x, y, event.pointerType === 'pen' ? penWeight(event.pressure, 0, 1) : 60);
    active.current = { id: event.pointerId, stroke, time: event.timeStamp, x, y };
    preview();
  };
  const preview = () => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx || !layer.current || !active.current) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(layer.current, 0, 0);
    ctx.setTransform(canvas.current!.width / PANEL.w, 0, 0, canvas.current!.height / PANEL.h, 0, 0);
    inkStroke(ctx, active.current.stroke);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  };
  const move = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const now = active.current;
    if (!now || now.id !== event.pointerId) return;
    const steps = event.nativeEvent.getCoalescedEvents?.() || [];
    for (const step of steps.length ? steps : [event.nativeEvent]) {
      const [x, y] = place(step);
      const weight = penWeight(event.pointerType === 'pen' ? step.pressure : null, Math.hypot(x - now.x, y - now.y), step.timeStamp - now.time);
      if (addPoint(now.stroke.points, x, y, weight)) Object.assign(now, { x, y, time: step.timeStamp });
    }
    preview();
  };
  const up = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const now = active.current;
    if (!now || now.id !== event.pointerId) return;
    active.current = null;
    change((before) => ({ ...before, strokes: [...before.strokes, now.stroke] }));
  };

  const undo = () => { const before = past[past.length - 1]; if (!before) return; setPast(past.slice(0, -1)); setPanel(before); try { window.localStorage.setItem(KEY, savePanel(before)); } catch { /* this visit only */ } };
  const print = async (deliver: (blob: Blob) => Promise<void> | void) => {
    try { await deliver(await printPanel(panel)); } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) toast({ title: 'L’image n’a pas pu être créée', variant: 'destructive' });
    }
  };
  const blank = isBlank(panel);

  return (
    <section id="premiere-case" className="mw-first" aria-labelledby="first-panel-title">
      <div className="mw-first-copy">
        <h2 id="first-panel-title">Le crayonné est posé, l’encre est à toi</h2>
        <p>Repasse les traits, change le décor, dessine autre chose. Le crayon bleu ne s’imprime pas : sur l’image finale, il ne reste que ton encre.</p>

        <fieldset><legend>Couleur</legend><div>
          {INKS.map((value) => <label key={value} className="mw-first-choice"><input type="radio" name="ink" checked={ink === value} onChange={() => setInk(value)} /><i style={{ background: COLORS[value] }} aria-hidden="true" />{INK_NAMES[value]}</label>)}
        </div></fieldset>
        <fieldset><legend>Outil</legend><div>
          {PENS.map(([value, label]) => <label key={value} className="mw-first-choice"><input type="radio" name="pen" checked={pen === value} onChange={() => setPen(value)} />{label}</label>)}
        </div></fieldset>
        <fieldset><legend>Papier</legend><div>
          {PANEL_PAPERS.map((value) => <label key={value} className="mw-first-paper" title={PAPER_NAMES[value]}><input type="radio" name="paper" aria-label={PAPER_NAMES[value]} checked={panel.paper === value} onChange={() => change((before) => ({ ...before, paper: value }))} /><i style={{ background: PAPERS[value] }} aria-hidden="true" /></label>)}
        </div></fieldset>
        <label className="mw-first-words">Ton mot pour 2027
          <input type="text" value={panel.words} maxLength={WORDS_LIMIT} placeholder="Finir Vinland Saga" autoComplete="off" onChange={(event) => change((before) => ({ ...before, words: cleanWords(event.target.value) }), false)} />
        </label>
      </div>

      <div className="mw-first-board">
        <canvas ref={canvas} width={PANEL.w * 1.5} height={PANEL.h * 1.5} role="img" data-testid="first-panel-canvas"
          aria-label={`Ta première case : un lever de soleil sur la mer${panel.auto ? ', encré' : ', au crayon bleu'}, ${panel.strokes.length} trait${panel.strokes.length > 1 ? 's' : ''} de ta main${panel.words ? `, avec les mots « ${panel.words} »` : ''}`}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        <div className="mw-first-tools">
          <button type="button" onClick={undo} disabled={!past.length}><Undo2 size={18} aria-hidden="true" />Annuler</button>
          <button type="button" onClick={() => change((before) => ({ ...emptyPanel(), paper: before.paper }))} disabled={blank}><Eraser size={18} aria-hidden="true" />Recommencer</button>
          <button type="button" aria-pressed={panel.auto} onClick={() => { if (!panel.auto) inking.current = 0; change((before) => ({ ...before, auto: !before.auto })); }}><Feather size={18} aria-hidden="true" />{panel.auto ? 'Revenir au crayonné' : 'Encrer à ma place'}</button>
        </div>
        <div className="mw-first-send">
          <button type="button" data-main="true" disabled={blank} onClick={() => void print((blob) => saveFile(blob, 'ma-premiere-case-2027.png'))}><Download size={18} aria-hidden="true" />Télécharger ma case</button>
          {canShare && <button type="button" disabled={blank} onClick={() => void print((blob) => navigator.share({ files: [new File([blob], 'ma-premiere-case-2027.png', { type: 'image/png' })] }))}><Share2 size={18} aria-hidden="true" />Partager</button>}
        </div>
        <p>{blank ? 'Pose un trait ou un mot pour pouvoir la garder.' : 'Enregistrée sur cet appareil uniquement.'}</p>
      </div>
    </section>
  );
}
