import { NEW_YEAR, plateAt, type PlatePanel } from '@/domain/newYear';
import { layoutPanels, mixQuads, quadBox, type PlateShape, type Point, type Quad } from '@/domain/panelLayout';
import { CREAM, INK, type Sheet, WET } from '@/lib/inkSheet';
import { bellCentre, dawnScene, PAPERS, SCENES } from '@/lib/plateScenes';

const FRAME = 40;
const REFLOW = 700;
const TURN = 1500;
const DAWN = 6500;
const ease = (t: number) => 1 - (1 - t) ** 3;
const slow = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

type Shown = PlatePanel & { quad: Quad };

/** Draws the plate on one canvas: up to four panels before midnight, the first sunrise after. */
export class PlateEngine {
  private ctx: CanvasRenderingContext2D;
  private w = 0; private h = 0; private ratio = 1; private gutter = 14;
  private sheets = new Map<string, Sheet>();
  private painted = new Map<string, number>();
  private shown: Shown[] = [];
  private from: Shown[] = [];
  private reflowAt = -Infinity;
  private night: HTMLCanvasElement | null = null;
  private turnAt = -Infinity;
  private dawnAt = -Infinity;
  private open = false;
  private raf = 0; private last = 0;
  private moving = false;

  constructor(private canvas: HTMLCanvasElement, private clock: () => number, private shape: PlateShape) { this.ctx = canvas.getContext('2d')!; }

  resize(width: number, height: number, shape: PlateShape) {
    // Four million pixels at most: sharp on a phone, affordable on a 4K screen.
    this.ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4_000_000 / Math.max(1, width * height)));
    this.w = width; this.h = height; this.shape = shape; this.gutter = PlateEngine.gutter(width);
    this.canvas.width = Math.round(width * this.ratio); this.canvas.height = Math.round(height * this.ratio);
    this.sheets.clear(); this.shown = []; this.reflowAt = -Infinity; this.turnAt = -Infinity; this.night = null;
    this.redraw();
  }

  static gutter = (width: number) => (width < 700 ? 9 : 14);

  setMoving(moving: boolean) { if (this.moving === moving) return; this.moving = moving; this.redraw(); }

  /** Called on every tick, and by the loop in between. */
  redraw() { this.painted.clear(); this.draw(); }

  private sheet(key: string, w: number, h: number, make: (w: number, h: number) => Sheet) {
    const id = `${key}:${Math.round(w)}x${Math.round(h)}`;
    if (!this.sheets.has(id)) { if (this.sheets.size > 12) this.sheets.clear(); this.sheets.set(id, make(Math.ceil(w), Math.ceil(h))); }
    return this.sheets.get(id)!;
  }

  private trace(quad: Quad) { this.ctx.beginPath(); quad.forEach(([x, y], index) => (index ? this.ctx.lineTo(x, y) : this.ctx.moveTo(x, y))); this.ctx.closePath(); }

  draw() {
    if (!this.w || !this.h) return;
    const now = this.clock();
    const time = performance.now();
    this.ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    if (now >= NEW_YEAR.turns) this.drawMorning(now, time); else this.drawNight(now, time);
    this.schedule(now, time);
  }

  private drawNight(now: number, time: number) {
    const { ctx } = this;
    if (this.open) { this.open = false; this.shown = []; this.painted.clear(); }
    const panels = plateAt(now);
    if (panels.map((panel) => panel.unit).join() !== this.shown.map((panel) => panel.unit).join()) {
      if (this.shown.length && this.moving) { this.from = this.shown; this.reflowAt = time; }
      const quads = layoutPanels(panels.length, this.shape, this.w, this.h, this.gutter);
      this.shown = panels.map((panel, index) => ({ ...panel, quad: quads[index] }));
      this.painted.clear();
    } else panels.forEach((panel, index) => Object.assign(this.shown[index], panel));

    const flow = Math.min(1, (time - this.reflowAt) / REFLOW);
    if (flow < 1) this.painted.clear();
    if (!this.painted.size) {
      ctx.fillStyle = CREAM; ctx.fillRect(0, 0, this.w, this.h);
      // The panel whose time is up stays underneath while the others close over it.
      if (flow < 1) for (const panel of this.from) if (!this.shown.some(({ unit }) => unit === panel.unit)) this.drawPanel(panel, panel.quad, panel.quad, time, now);
    }
    for (const panel of this.shown) {
      const live = panel.unit === 'seconds' || panel.unit === 'strikes';
      const before = this.painted.get(panel.unit);
      if (before !== undefined && !live && Math.abs(before - panel.drawn) < 0.0004) continue;
      this.painted.set(panel.unit, panel.drawn);
      const start = flow < 1 ? this.from.find(({ unit }) => unit === panel.unit)?.quad ?? this.from[this.from.length - 1]?.quad : null;
      this.drawPanel(panel, start ? mixQuads(start, panel.quad, ease(flow)) : panel.quad, panel.quad, time, now);
    }
  }

  private drawPanel(panel: PlatePanel, quad: Quad, target: Quad, _time: number, now: number) {
    const { ctx } = this;
    const [box, goal] = [quadBox(quad), quadBox(target)];
    // Without motion the fast panels show their finished drawing instead of racing through it.
    const still = !this.moving && panel.unit === 'seconds';
    ctx.save();
    this.trace(quad); ctx.save(); ctx.clip();
    ctx.translate(box.x, box.y);
    const scale = Math.max(box.w / goal.w, box.h / goal.h);
    ctx.scale(scale, scale);
    const nib = this.sheet(panel.unit, goal.w, goal.h, SCENES[panel.unit]).paint(ctx, still ? 1 : panel.drawn);
    if (panel.unit === 'strikes' && this.moving) this.rings(goal.w, goal.h, now);
    if (panel.unit === 'seconds' && nib && this.moving) this.nib(nib, Math.min(goal.w, goal.h));
    ctx.restore();
    this.trace(quad); ctx.clip(); ctx.lineJoin = 'miter'; ctx.lineWidth = this.w < 700 ? 7 : 10; ctx.strokeStyle = INK; ctx.stroke();
    ctx.restore();
  }

  /** One ring per strike, spreading from the bell. A slow swell, never a flash. */
  private rings(w: number, h: number, now: number) {
    const { ctx } = this;
    const [x, y] = bellCentre(w, h);
    const age = 1 - (((NEW_YEAR.turns - now) % 1000) / 1000 || 1);
    ctx.strokeStyle = WET;
    for (const step of [0, 1, 2]) {
      const life = (age + step) / 3;
      ctx.lineWidth = Math.max(0.1, 9 * (1 - life)); ctx.beginPath();
      ctx.arc(x, y, Math.min(w, h) * 0.38 + ease(life) * Math.max(w, h) * 0.62, 0, 6.3); ctx.stroke();
    }
  }

  /** The dip pen, resting on the stroke being drawn. */
  private nib([x, y]: Point, size: number) {
    const { ctx } = this;
    const u = Math.max(0.7, size / 330);
    ctx.save(); ctx.translate(x, y); ctx.rotate(0.62); ctx.scale(u, u);
    ctx.lineWidth = 2.6; ctx.strokeStyle = INK; ctx.lineJoin = 'round';
    const part = (color: string, points: number[]) => { ctx.beginPath(); for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]); ctx.closePath(); ctx.fillStyle = color; ctx.fill(); ctx.stroke(); };
    part(PAPERS.jaune, [-9, -74, 9, -74, 7, -330, -7, -330]);
    part(INK, [-10, -52, 10, -52, 10, -78, -10, -78]);
    part('#d9d5cf', [0, 0, 7, -20, 9, -54, -9, -54, -7, -20]);
    ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(0, -30); ctx.stroke(); ctx.beginPath(); ctx.arc(0, -33, 2.6, 0, 6.3); ctx.stroke();
    ctx.restore();
  }

  private drawMorning(now: number, time: number) {
    const { ctx } = this;
    if (!this.open) {
      this.open = true;
      // Only someone who was watching sees the page turn; anyone later finds it already open.
      if (this.shown.length && this.moving && now - NEW_YEAR.turns < 3000) {
        this.night = document.createElement('canvas');
        this.night.width = this.canvas.width; this.night.height = this.canvas.height;
        this.night.getContext('2d')!.drawImage(this.canvas, 0, 0);
        this.turnAt = time; this.dawnAt = time + TURN * 0.55;
      }
    }
    const [quad] = layoutPanels(1, this.shape, this.w, this.h, this.gutter);
    const box = quadBox(quad);
    const drawn = this.moving ? Math.min(1, Math.max(0, (time - this.dawnAt) / DAWN)) : 1;
    ctx.fillStyle = CREAM; ctx.fillRect(0, 0, this.w, this.h);
    ctx.save(); this.trace(quad); ctx.clip(); ctx.translate(box.x, box.y);
    this.sheet('dawn', box.w, box.h, (w, h) => dawnScene(w, h)).paint(ctx, drawn);
    ctx.restore();
    ctx.save(); this.trace(quad); ctx.clip(); ctx.lineWidth = this.w < 700 ? 7 : 10; ctx.strokeStyle = INK; ctx.stroke(); ctx.restore();

    const turn = (time - this.turnAt) / TURN;
    if (this.night && turn < 1 && this.moving) {
      // Right-to-left binding: the old page lifts from the left and folds over to the right.
      const lean = this.h * 0.14;
      const fold = -lean + slow(Math.max(0, turn)) * (this.w + lean * 2);
      const flap = Math.min(this.w * 0.24, (this.w + lean - fold) * 0.6);
      ctx.save(); ctx.beginPath(); ctx.moveTo(fold + lean, 0); ctx.lineTo(this.w + 9, 0); ctx.lineTo(this.w + 9, this.h); ctx.lineTo(fold - lean, this.h); ctx.closePath(); ctx.clip();
      ctx.drawImage(this.night, 0, 0, this.w, this.h); ctx.restore();
      ctx.beginPath(); ctx.moveTo(fold + lean, 0); ctx.lineTo(fold + lean + flap, 0); ctx.lineTo(fold - lean + flap * 0.8, this.h); ctx.lineTo(fold - lean, this.h); ctx.closePath();
      ctx.fillStyle = '#e9e5df'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.stroke();
    } else this.night = null;
  }

  private schedule(now: number, time: number) {
    cancelAnimationFrame(this.raf);
    const live = now < NEW_YEAR.turns || time - this.turnAt < TURN || time - this.dawnAt < DAWN + 60;
    if (!this.moving || !live) return;
    const loop = (at: number) => {
      if (at - this.last < FRAME) { this.raf = requestAnimationFrame(loop); return; }
      this.last = at; this.draw();
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() { cancelAnimationFrame(this.raf); }
}
