import type { MoodKey } from '@/domain/mangaMood';

/**
 * Canvas engine behind the animated manga backgrounds. One flat fill per layer,
 * no filters or blending, capped near 30 fps, and nothing ever flashes:
 * every motion is a slow drift or swell.
 */
export type InkScene = { mood: MoodKey; paper: string; ink: string };
type Point = { x: number; y: number };
type Seed = { a: number; b: number; c: number; d: number };

const FRAME_MS = 32;
const WIPE_MS = 620;
const TAU = Math.PI * 2;

export class InkField {
  private ctx: CanvasRenderingContext2D;
  private w = 0; private h = 0;
  private previous: InkScene | null = null;
  private wipeFrom: Point = { x: 0.5, y: 0.5 };
  private wipeStart = -1;
  private pointer: Point | null = null;
  private heat = 0;
  private clock = 0; private last = 0; private raf = 0;
  private running = false;
  private seeds: Seed[];

  constructor(private canvas: HTMLCanvasElement, private scene: InkScene, private focus: Point) {
    this.ctx = canvas.getContext('2d')!;
    // Deterministic scatter: the same page always has the same drawing.
    let n = 7;
    const next = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
    this.seeds = Array.from({ length: 110 }, () => ({ a: next(), b: next(), c: next(), d: next() }));
  }

  resize(width: number, height: number, focus: Point) {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    this.w = width; this.h = height; this.focus = focus;
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.draw();
  }

  setScene(scene: InkScene, from: Point) {
    if (scene.mood === this.scene.mood && scene.paper === this.scene.paper) return;
    this.previous = this.scene; this.scene = scene; this.wipeFrom = from;
    this.wipeStart = this.running ? this.clock : -1;
    if (!this.running) { this.previous = null; this.draw(); }
  }

  setPointer(point: Point | null) { this.pointer = point || this.pointer; this.heatTarget = point ? 1 : 0; }
  private heatTarget = 0;

  /** Areas holding text, in pixels: the drawing fades to plain paper behind them. */
  setQuiet(areas: Array<{ x: number; y: number; w: number; h: number }>) { this.quiet = areas; if (!this.running) this.draw(); }
  private quiet: Array<{ x: number; y: number; w: number; h: number }> = [];

  private hush(appear: number) {
    const { ctx } = this;
    for (const area of this.quiet) {
      ctx.save();
      ctx.translate(area.x + area.w / 2, area.y + area.h / 2); ctx.scale(area.w * 0.78, area.h * 0.78);
      const veil = ctx.createRadialGradient(0, 0, 0.45, 0, 0, 1);
      veil.addColorStop(0, `${this.scene.paper}e6`); veil.addColorStop(1, `${this.scene.paper}00`);
      ctx.globalAlpha = appear; ctx.fillStyle = veil; ctx.fillRect(-1, -1, 2, 2); ctx.restore();
    }
  }

  start() {
    if (this.running) return;
    this.running = true; this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      const delta = now - this.last;
      if (delta < FRAME_MS) return;
      this.last = now;
      this.clock += Math.min(delta, 100);
      this.heat += (this.heatTarget - this.heat) * 0.12;
      this.draw();
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false; cancelAnimationFrame(this.raf);
    if (this.previous) { this.previous = null; this.wipeStart = -1; this.draw(); }
  }

  private draw() {
    const { ctx, w, h } = this;
    if (!w || !h) return;
    const progress = this.wipeStart < 0 ? 1 : Math.min(1, (this.clock - this.wipeStart) / WIPE_MS);
    if (progress >= 1) { this.previous = null; this.wipeStart = -1; }
    ctx.globalAlpha = 1;
    if (this.previous) {
      ctx.fillStyle = this.previous.paper; ctx.fillRect(0, 0, w, h);
      this.wipe(progress);
    } else {
      ctx.fillStyle = this.scene.paper; ctx.fillRect(0, 0, w, h);
    }
    ctx.fillStyle = this.scene.ink; ctx.strokeStyle = this.scene.ink;
    const appear = this.previous ? Math.max(0, (progress - 0.35) / 0.65) : 1;
    this[this.scene.mood](this.clock / 1000, appear);
    this.tone(this.clock / 1000, appear);
    this.hush(appear);
    ctx.globalAlpha = 1;
  }

  /** New paper arrives as screentone: dots swell outwards until they fuse. */
  private wipe(progress: number) {
    const { ctx, w, h } = this; const cell = 26;
    const ox = this.wipeFrom.x * w; const oy = this.wipeFrom.y * h;
    const reach = Math.hypot(Math.max(ox, w - ox), Math.max(oy, h - oy));
    ctx.fillStyle = this.scene.paper; ctx.beginPath();
    for (let y = 0, row = 0; y < h + cell; y += cell, row += 1) {
      for (let x = row % 2 ? cell / 2 : 0; x < w + cell; x += cell) {
        const r = Math.min(1, Math.max(0, progress * 1.9 - (Math.hypot(x - ox, y - oy) / reach) * 0.9)) * cell * 0.8;
        if (r > 0.4) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); }
      }
    }
    ctx.fill();
  }

  /** The signature: a wave travels through the screentone, and dots swell under the pointer. */
  private tone(t: number, appear: number) {
    const { ctx, w, h } = this; const cell = w < 700 ? 11 : 13;
    const px = (this.pointer?.x ?? 0) * w; const py = (this.pointer?.y ?? 0) * h;
    ctx.globalAlpha = 0.4 * appear; ctx.fillStyle = this.scene.ink; ctx.beginPath();
    for (let y = h, row = 0; y > h * 0.3; y -= cell, row += 1) {
      const depth = (y / h - 0.3) / 0.7;
      for (let x = row % 2 ? cell / 2 : 0; x < w + cell; x += cell) {
        const crest = Math.sin(x * 0.0085 - t * 0.75 + Math.sin(x * 0.004 + t * 0.3) * 1.4) * 0.17;
        let r = Math.max(0, depth + crest - 0.28) * cell * 0.5;
        if (this.heat > 0.02) {
          const d = Math.hypot(x - px, y - py);
          if (d < 130) r += (1 - d / 130) * cell * 0.28 * this.heat;
        }
        if (r > 0.45) { r = Math.min(r, cell * 0.46); ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); }
      }
    }
    ctx.fill();
  }

  /** Focus lines (集中線): the eye is dragged to the hero. */
  private choc(t: number, appear: number) {
    const { ctx, w, h } = this; const fx = this.focus.x * w; const fy = this.focus.y * h;
    const far = Math.hypot(w, h);
    ctx.globalAlpha = 0.5; ctx.beginPath();
    this.seeds.forEach((s, i) => {
      const angle = ((i + s.a * 0.8) / this.seeds.length) * TAU;
      const inner = Math.min(w, h) * (0.56 + s.b * 0.3 + Math.sin(t * (0.8 + s.c) + s.d * TAU) * 0.07) / Math.max(appear, 0.2);
      const half = 0.002 + s.c * 0.009;
      const stretch = w > h ? 1.25 : 0.9;
      ctx.moveTo(fx + Math.cos(angle) * inner * stretch, fy + Math.sin(angle) * inner);
      ctx.lineTo(fx + Math.cos(angle - half) * far, fy + Math.sin(angle - half) * far);
      ctx.lineTo(fx + Math.cos(angle + half) * far, fy + Math.sin(angle + half) * far);
    });
    ctx.fill();
  }

  /** Shojo petals drifting across the page. */
  private coeur(t: number, appear: number) {
    const { ctx, w, h } = this; const count = w < 700 ? 18 : 34;
    ctx.lineWidth = 1.8;
    for (let i = 0; i < count; i += 1) {
      const s = this.seeds[i]; const size = 9 + s.c * 17;
      const y = ((s.b + t * (0.018 + s.d * 0.022)) % 1.15) * h - size * 2;
      const x = ((s.a + t * 0.012 + Math.sin(t * 0.5 + s.d * TAU) * 0.025) % 1.1) * w - size;
      ctx.save(); ctx.translate(x, y); ctx.rotate(s.d * TAU + t * (0.25 + s.a * 0.4));
      ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.sin(t * 0.6 + s.a * TAU)));
      ctx.beginPath(); ctx.moveTo(0, size);
      ctx.bezierCurveTo(-size, size * 0.2, -size * 0.75, -size * 0.9, -size * 0.2, -size);
      ctx.lineTo(0, -size * 0.7); ctx.lineTo(size * 0.2, -size);
      ctx.bezierCurveTo(size * 0.75, -size * 0.9, size, size * 0.2, 0, size); ctx.closePath();
      ctx.globalAlpha = 0.85 * appear; ctx.fillStyle = '#f7f5f2'; ctx.fill();
      ctx.globalAlpha = 0.6 * appear; ctx.stroke(); ctx.restore();
    }
  }

  /** Four-point sparkles opening and closing. */
  private merveille(t: number, appear: number) {
    const { ctx, w, h } = this; const count = w < 700 ? 22 : 42;
    for (let i = 0; i < count; i += 1) {
      const s = this.seeds[i]; const beat = Math.max(0, Math.sin(t * (0.45 + s.c * 0.5) + s.d * TAU));
      const r = (7 + s.b * s.b * 44) * beat * appear; if (r < 1) continue;
      const x = s.a * w; const y = ((s.b * 7.3 + s.c) % 1) * h * 0.85;
      const waist = r * 0.13;
      ctx.beginPath(); ctx.moveTo(x, y - r);
      ctx.quadraticCurveTo(x + waist, y - waist, x + r * 0.72, y); ctx.quadraticCurveTo(x + waist, y + waist, x, y + r);
      ctx.quadraticCurveTo(x - waist, y + waist, x - r * 0.72, y); ctx.quadraticCurveTo(x - waist, y - waist, x, y - r);
      ctx.globalAlpha = i % 3 ? 0.9 : 0.6; ctx.fillStyle = i % 3 ? '#f7f5f2' : this.scene.ink; ctx.fill();
    }
  }

  /** Ink creeping down from the top edge, with trembling contour lines. */
  private frisson(t: number, appear: number) {
    const { ctx, w, h } = this;
    ctx.globalAlpha = 0.34; ctx.lineWidth = 1.4;
    for (let i = 0; i < 15; i += 1) {
      const s = this.seeds[i]; const base = (i / 14) * h; ctx.beginPath();
      for (let x = 0; x <= w; x += 16) {
        const y = base + Math.sin(x * 0.011 + t * (0.5 + s.a * 0.4) + s.b * TAU) * (7 + s.c * 15) + Math.sin(x * 0.037 - t * 0.7) * 3.5;
        if (x) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.beginPath(); ctx.moveTo(0, 0);
    const drips = Math.max(9, Math.round(w / 62)); const step = w / drips;
    for (let i = 0; i < drips; i += 1) {
      const s = this.seeds[i]; const x = i * step;
      const len = (14 + s.a * s.a * h * 0.2) * (0.75 + Math.sin(t * (0.25 + s.b * 0.3) + s.c * TAU) * 0.25) * appear;
      ctx.lineTo(x, 8);
      ctx.bezierCurveTo(x + step * 0.36, 10, x + step * 0.3, len, x + step * 0.5, len);
      ctx.bezierCurveTo(x + step * 0.7, len, x + step * 0.64, 10, x + step, 8);
    }
    ctx.lineTo(w, 0); ctx.fill();
  }

  /** The gag-panel sunburst, turning slowly. */
  private rire(t: number, appear: number) {
    const { ctx, w, h } = this; const fx = this.focus.x * w; const fy = this.focus.y * h;
    const far = Math.hypot(w, h); const rays = 22;
    ctx.globalAlpha = 0.13 * appear; ctx.beginPath();
    for (let i = 0; i < rays; i += 1) {
      const a = (i / rays) * TAU + t * 0.045; const half = TAU / rays / 4;
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + Math.cos(a - half) * far, fy + Math.sin(a - half) * far);
      ctx.lineTo(fx + Math.cos(a + half) * far, fy + Math.sin(a + half) * far);
    }
    ctx.fill();
  }

  /** Long, quiet swells, like warm air over a garden. */
  private calme(t: number, appear: number) {
    const { ctx, w, h } = this; ctx.lineWidth = 2; ctx.globalAlpha = 0.3 * appear;
    for (let i = 0; i < 9; i += 1) {
      const base = h * (0.08 + i * 0.105); ctx.beginPath();
      for (let x = -20; x <= w + 20; x += 18) {
        const y = base + Math.sin(x * 0.0048 + t * 0.28 + i * 0.75) * 24;
        if (x > -20) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
  }
}
