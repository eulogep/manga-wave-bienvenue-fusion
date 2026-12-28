import type { Point } from '@/domain/panelLayout';

/**
 * A drawing that can be shown at any stage of its making, the way a manga page is made:
 * blue pencil first, then pen lines, solid blacks and dot tone. Shapes hide what is behind
 * them from the start, so the order of inking never disturbs the picture.
 */
export const INK = '#131216';
export const CREAM = '#f7f5f2';
export const WET = '#ff4b33';
const PENCIL = '#4f9fe0';

type Timed = { from: number; to: number };
type Mark =
  | { kind: 'mask'; path: Path2D; color: string }
  | ({ kind: 'line'; points: Point[]; width: number; length: number; path: Path2D; pencil: Path2D } & Timed)
  | ({ kind: 'fill'; path: Path2D; color: string; box: [number, number, number, number] } & Timed)
  | ({ kind: 'tone'; path: Path2D; size: number; box: [number, number, number, number] } & Timed);

type ShapeStyle = { w?: number; mask?: string | false; fill?: string; tone?: number; open?: boolean };

const polygon = (points: readonly Point[]) => {
  const path = new Path2D();
  points.forEach(([x, y], index) => (index ? path.lineTo(x, y) : path.moveTo(x, y)));
  path.closePath();
  return path;
};

const boxOf = (points: readonly Point[]): [number, number, number, number] => {
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return [x, y, Math.max(...xs) - x, Math.max(...ys) - y];
};

/** Even steps along a path, so a pen moving through them keeps a steady hand. */
function resample(points: readonly Point[], step: number): { points: Point[]; length: number } {
  const out: Point[] = [points[0]];
  let length = 0; let carry = 0;
  for (let index = 1; index < points.length; index += 1) {
    const [a, b] = [points[index - 1], points[index]];
    const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let at = step - carry; at <= span; at += step) out.push([a[0] + ((b[0] - a[0]) * at) / span, a[1] + ((b[1] - a[1]) * at) / span]);
    carry = (carry + span) % step;
    length += span;
  }
  const last = points[points.length - 1];
  const tail = out[out.length - 1];
  if (Math.hypot(last[0] - tail[0], last[1] - tail[1]) > step * 0.3 || out.length === 1) out.push(last);
  return { points: out, length };
}

/** Pen outline: thin where the nib lands and lifts, full in between. */
export function penStroke(points: readonly Point[], width: number, ends: [number, number] = [0.35, 0.12], weight?: (index: number) => number): Path2D {
  const count = points.length;
  const left: Point[] = []; const right: Point[] = [];
  for (let index = 0; index < count; index += 1) {
    const [a, b] = [points[Math.max(0, index - 1)], points[Math.min(count - 1, index + 1)]];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const norm = Math.hypot(dx, dy) || 1;
    const t = count > 1 ? index / (count - 1) : 0;
    const ease = Math.min(1, ends[0] + t * 7, ends[1] + (1 - t) * 5);
    const half = (width / 2) * ease * (weight ? weight(index) : 1 + 0.16 * Math.sin(index * 0.7 + points[0][0]));
    left.push([points[index][0] - (dy / norm) * half, points[index][1] + (dx / norm) * half]);
    right.push([points[index][0] + (dy / norm) * half, points[index][1] - (dx / norm) * half]);
  }
  return polygon([...left, ...right.reverse()]);
}

/** Smooth curve through every point (Catmull-Rom). */
export function through(points: readonly Point[], closed = false, detail = 10): Point[] {
  const at = (index: number) => (closed ? points[(index + points.length) % points.length] : points[Math.min(points.length - 1, Math.max(0, index))]);
  const out: Point[] = [];
  const spans = closed ? points.length : points.length - 1;
  for (let index = 0; index < spans; index += 1) {
    const [p0, p1, p2, p3] = [at(index - 1), at(index), at(index + 1), at(index + 2)];
    for (let step = 0; step < detail; step += 1) {
      const t = step / detail;
      const mix = (k: 0 | 1) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t);
      out.push([mix(0), mix(1)]);
    }
  }
  out.push(closed ? out[0] : points[points.length - 1]);
  return out;
}

export const ellipse = (cx: number, cy: number, rx: number, ry: number, from = 0, to = Math.PI * 2, steps = 36): Point[] =>
  Array.from({ length: steps + 1 }, (_, index) => {
    const angle = from + ((to - from) * index) / steps;
    return [cx + Math.cos(angle) * rx, cy + Math.sin(angle) * ry] as Point;
  });

/** Solid blacks go in with a brush: overlapping passes, each stopping where the hand did. */
function brushClip(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, done: number) {
  const pass = Math.max(7, Math.min(46, h / 7));
  ctx.beginPath();
  for (let row = 0, top = y - pass / 2; top < y + h; row += 1, top += pass * 0.86) {
    const reach = done * (w + w * 0.34 + pass * 2) - w * 0.34 * (0.5 + 0.5 * Math.sin(row * 2.4 + w)) - pass;
    if (reach > 0) { ctx.rect(x - pass, top, reach + pass / 2, pass); ctx.moveTo(x + reach, top + pass / 2); ctx.arc(x + reach - pass / 2, top + pass / 2, pass / 2, 0, 6.3); }
  }
  ctx.clip();
}

export class Sheet {
  private marks: Mark[] = [];
  private seed: number;

  constructor(readonly width: number, readonly height: number, readonly paper: string, seed = 7) { this.seed = seed; }

  /** Same page, same drawing: the scatter is fixed. */
  random = () => { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; };

  line(points: readonly Point[], w = 2.4) {
    if (points.length < 2) return this;
    const { points: even, length } = resample(points, Math.max(3, w * 1.4));
    const pencil = new Path2D();
    const wobble = 0.7 + this.random() * 0.9;
    even.forEach(([x, y], index) => (index ? pencil.lineTo(x + wobble, y - wobble) : pencil.moveTo(x + wobble, y - wobble)));
    this.marks.push({ kind: 'line', points: even, width: w, length, path: penStroke(even, w), pencil, from: 0, to: 1 });
    return this;
  }

  /** A line over solid black: white gouache on both sides of the pen, added once the blacks are in. */
  gouacheLine(points: readonly Point[], w = 2.4) {
    const { points: even } = resample(points, Math.max(3, w * 1.4));
    this.marks.push({ kind: 'fill', path: penStroke(even, w * 2.6, [1, 1]), color: CREAM, box: boxOf(even), from: 0, to: 1 });
    return this.line(points, w);
  }

  /** Closed shape. It covers what is behind it unless `mask` is false. */
  shape(points: readonly Point[], { w = 2.4, mask = this.paper, fill, tone, open }: ShapeStyle = {}) {
    const path = polygon(points);
    if (mask) this.marks.push({ kind: 'mask', path, color: mask });
    if (fill) this.marks.push({ kind: 'fill', path, color: fill, box: boxOf(points), from: 0, to: 1 });
    if (tone) this.marks.push({ kind: 'tone', path, size: tone, box: boxOf(points), from: 0, to: 1 });
    if (w > 0) this.line(open ? points : [...points, points[0]], w);
    return this;
  }

  /** Shares the making out: lines take most of the time, longest strokes the longest, then blacks, then tone. */
  finish() {
    const share = (kind: 'line' | 'fill' | 'tone', from: number, to: number, weight: (mark: Mark) => number) => {
      const marks = this.marks.filter((mark): mark is Extract<Mark, Timed> => mark.kind === kind);
      const total = marks.reduce((sum, mark) => sum + weight(mark), 0) || 1;
      let done = 0;
      for (const mark of marks) {
        mark.from = from + ((to - from) * done) / total;
        done += weight(mark);
        mark.to = from + ((to - from) * done) / total;
      }
    };
    const area = (mark: Mark) => (mark.kind === 'fill' || mark.kind === 'tone' ? Math.sqrt(mark.box[2] * mark.box[3]) : 1);
    share('line', 0, 0.72, (mark) => (mark.kind === 'line' ? mark.length + 30 : 1));
    share('fill', 0.72, 0.9, area);
    share('tone', 0.86, 0.99, area);
    return this;
  }

  /** Paints the drawing at `progress` and returns where the nib is, if it is on the paper. */
  paint(ctx: CanvasRenderingContext2D, progress: number, { pencil = true, ink = INK } = {}): Point | null {
    let nib: Point | null = null;
    ctx.fillStyle = this.paper;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const mark of this.marks) {
      if (mark.kind === 'mask') { ctx.fillStyle = mark.color; ctx.fill(mark.path); continue; }
      const done = Math.min(1, Math.max(0, (progress - mark.from) / (mark.to - mark.from || 1)));
      if (mark.kind === 'line') {
        if (done < 1 && pencil) { ctx.strokeStyle = PENCIL; ctx.globalAlpha = 0.62; ctx.lineWidth = 1.1; ctx.stroke(mark.pencil); ctx.globalAlpha = 1; }
        if (done <= 0) continue;
        ctx.fillStyle = ink;
        if (done >= 1) { ctx.fill(mark.path); continue; }
        const count = Math.max(2, Math.ceil(done * mark.points.length));
        const drawn = mark.points.slice(0, count);
        ctx.fill(penStroke(drawn, mark.width, [0.35, 0.8]));
        ctx.fillStyle = WET;
        ctx.fill(penStroke(drawn.slice(-Math.max(2, Math.ceil(26 / Math.max(3, mark.width * 1.4)))), mark.width * 1.15, [0.6, 0.9]));
        nib = drawn[drawn.length - 1];
      } else if (done > 0) {
        const [x, y, w, h] = mark.box;
        ctx.save();
if (done < 1) { brushClip(ctx, x, y, w, h, done); }
        if (mark.kind === 'fill') { ctx.fillStyle = mark.color === INK ? ink : mark.color; ctx.fill(mark.path); } else {
          ctx.clip(mark.path);
          ctx.fillStyle = ink;
          const step = mark.size * 2.7;
          ctx.beginPath();
          for (let row = 0, py = y; py < y + h + step; row += 1, py += step / 2) {
            for (let px = x + (row % 2 ? step / 2 : 0); px < x + w + step; px += step) { ctx.moveTo(px + mark.size, py); ctx.arc(px, py, mark.size, 0, 6.3); }
          }
          ctx.fill();
        }
        ctx.restore();
      }
    }
    return nib;
  }
}
