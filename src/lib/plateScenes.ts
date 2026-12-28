import type { Point } from '@/domain/panelLayout';
import { CREAM, ellipse, INK, Sheet, through, WET } from '@/lib/inkSheet';

/* Every scene is computed for the panel it fills, so it is composed for any screen. */
export const PAPERS = { rose: '#ffb7c5', jaune: '#ffd95c', bleu: '#a5d3f2', vert: '#a9dfb8', violet: '#c9b8ee', blanc: CREAM } as const;
type Scene = (width: number, height: number) => Sheet;

const rect = (x: number, y: number, w: number, h: number): Point[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const pen = (w: number, h: number) => Math.max(1.4, Math.min(3.6, Math.sqrt(w * h) / 200, Math.min(w, h) / 135));

function house(sheet: Sheet, x: number, base: number, w: number, h: number, look: { dark?: boolean; lit?: boolean; p: number }) {
  const { p } = look;
  const eaves = base - h;
  const rise = Math.min(h * 0.62, w * 0.3);
  sheet.shape(rect(x, eaves, w, h + 4), { w: p });
  sheet.shape([[x + w * 0.76, eaves], [x + w, eaves], [x + w, base + 4], [x + w * 0.76, base + 4]], { w: 0, mask: false, tone: p * 0.62 });
  // Hipped roof with lifted eaves.
  const slope = (side: 0 | 1): Point[] => [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const drop = t * t * 0.45 + t * 0.55;
    const reach = 0.2 - 0.36 * t - 0.02 * Math.sin(t * Math.PI);
    return [side ? x + w * (1 - reach) : x + w * reach, eaves - rise * (1 - drop * 0.92)] as Point;
  });
  sheet.shape([...slope(0).reverse(), ...slope(1), [x + w * 1.13, eaves + p * 2.4], [x - w * 0.13, eaves + p * 2.4]], { w: p * 1.2, ...(look.dark ? { fill: INK } : {}) });
  if (!look.dark) for (let tile = 1; tile < 8; tile += 1) {
    const t = tile / 8;
    sheet.line([[x + w * (0.2 + 0.6 * t), eaves - rise], [x + w * (0.02 + 0.96 * t), eaves - rise * 0.4], [x + w * (-0.13 + 1.26 * t), eaves]], p * 0.6);
  }
  sheet.shape(rect(x + w * 0.16, eaves - rise - p * 1.6, w * 0.68, p * 3.4), { w: p * 0.8, fill: INK });
  const [ww, wh] = [w * 0.3, h * 0.44];
  const [wx, wy] = [x + w * 0.2, eaves + h * 0.28];
  sheet.shape(rect(wx, wy, ww, wh), { w: p, fill: look.lit ? PAPERS.jaune : INK });
  if (look.lit) { sheet.line([[wx + ww / 2, wy], [wx + ww / 2, wy + wh]], p * 0.7); sheet.line([[wx, wy + wh * 0.5], [wx + ww, wy + wh * 0.5]], p * 0.6); }
}

function pole(sheet: Sheet, x: number, base: number, h: number, p: number) {
  const top = base - h;
  const post: Point[] = [[x - p * 1.8, top], [x + p * 1.8, top], [x + p * 2.6, base], [x - p * 2.6, base]];
  sheet.shape(post, { w: p });
  sheet.shape([[x + p * 0.4, top], [x + p * 1.8, top], [x + p * 2.6, base], [x + p * 0.6, base]], { w: 0, mask: false, fill: INK });
  for (const [drop, span] of [[0.05, 0.13], [0.13, 0.1]]) {
    sheet.shape(rect(x - h * span, top + h * drop, h * span * 2, p * 3), { w: p * 0.9 });
    for (const side of [-0.85, -0.4, 0.4, 0.85]) sheet.shape(rect(x + h * span * side - p * 1.2, top + h * drop - p * 3.6, p * 2.4, p * 3.6), { w: p * 0.7, mask: CREAM });
  }
  sheet.shape(rect(x + p * 2.4, top + h * 0.2, h * 0.055, h * 0.11), { w: p, tone: p * 0.55 });
}

const wire = (from: Point, to: Point, sag: number): Point[] => Array.from({ length: 24 }, (_, index) => {
  const t = index / 23;
  return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t + 4 * sag * t * (1 - t)] as Point;
});

/** The sheep of 2027. `awake` lifts its head and opens its eye. */
function sheep(sheet: Sheet, cx: number, cy: number, size: number, awake: boolean, p: number) {
  const s = size;
  if (awake) for (const x of [-0.42, -0.2, 0.2, 0.4]) sheet.shape(rect(cx + s * x - s * 0.045, cy + s * 0.25, s * 0.09, s * 0.36), { w: p, fill: INK });
  // Outline of eleven overlapping tufts, seen from the middle of the body.
  const tufts = Array.from({ length: 11 }, (_, index) => { const angle = (index / 11) * Math.PI * 2 - 2.6; return [Math.cos(angle) * 0.52, Math.sin(angle) * 0.33] as const; });
  const [rx, ry] = [0.185, 0.165];
  const wool = Array.from({ length: 132 }, (_, index): Point => {
    const [dx, dy] = [Math.cos((index / 132) * Math.PI * 2), Math.sin((index / 132) * Math.PI * 2)];
    const far = Math.max(...tufts.map(([tx, ty]) => {
      const a = (dx / rx) ** 2 + (dy / ry) ** 2;
      const b = (dx * tx) / rx ** 2 + (dy * ty) / ry ** 2;
      const root = b * b - a * ((tx / rx) ** 2 + (ty / ry) ** 2 - 1);
      return root < 0 ? 0 : (b + Math.sqrt(root)) / a;
    }));
    return [cx + dx * far * s, cy + dy * far * s];
  });
  sheet.shape(wool, { w: p * 1.5, mask: CREAM });
  for (const [x, y, r] of [[-0.24, -0.1, 0.11], [0.08, -0.16, 0.1], [-0.08, 0.1, 0.12], [0.22, 0.08, 0.09]]) sheet.line(ellipse(cx + s * x, cy + s * y, s * r, s * r * 0.9, 0.3, 4.1, 14), p * 0.9);
  const [hx, hy] = [cx + s * 0.6, cy + (awake ? -s * 0.24 : s * 0.14)];
  sheet.shape(through([[hx - s * 0.12, hy - s * 0.1], [hx - s * 0.31, hy - s * 0.05], [hx - s * 0.29, hy + s * 0.04], [hx - s * 0.1, hy + s * 0.02]], true, 6), { w: p, fill: INK, mask: CREAM });
  sheet.shape(ellipse(hx, hy, s * 0.17, s * 0.215, 0, Math.PI * 2, 26), { w: p * 1.3, fill: INK, mask: CREAM });
  sheet.shape(ellipse(hx - s * 0.03, hy - s * 0.19, s * 0.14, s * 0.09, 0, Math.PI * 2, 18), { w: p, mask: CREAM });
  if (awake) {
    sheet.shape(ellipse(hx + s * 0.05, hy - s * 0.01, s * 0.05, s * 0.06, 0, Math.PI * 2, 16), { w: 0, mask: CREAM });
    sheet.shape(ellipse(hx + s * 0.063, hy - s * 0.01, s * 0.024, s * 0.032, 0, Math.PI * 2, 12), { w: 0, mask: INK });
  } else sheet.shape([...ellipse(hx + s * 0.05, hy - s * 0.02, s * 0.085, s * 0.075, 0.2, 2.9, 10), ...ellipse(hx + s * 0.05, hy - s * 0.045, s * 0.085, s * 0.07, 2.9, 0.2, 10)], { w: 0, mask: CREAM });
}

/** Ridge and rows of round tiles, running off both sides. */
function tiledRoof(sheet: Sheet, w: number, h: number, top: number, p: number, fill?: string) {
  sheet.shape([[-9, top], [w + 9, top], [w + 9, h + 9], [-9, h + 9]], { w: 0 });
  const row = Math.max(20, Math.min(w, h) * 0.13);
  for (let y = top + row * 0.9, line = 0; y < h + row; y += row * 0.8, line += 1) {
    for (let x = -row + (line % 2) * row * 0.5; x < w + row; x += row) sheet.line(ellipse(x + row / 2, y - row * 0.32, row / 2, row * 0.42, Math.PI, 0, 9), p * 0.75);
  }
  sheet.shape(rect(-9, top - row * 0.28, w + 18, row * 0.5), { w: p * 1.5, fill });
}

/** Days: the town under a sky that goes black as the year ends. Lit windows are people reading. */
const town: Scene = (w, h) => {
  const sheet = new Sheet(w, h, PAPERS.bleu, 11);
  const p = pen(w, h);
  const horizon = h * 0.5;
  sheet.shape(rect(-9, -9, w + 18, horizon + 9), { w: 0, mask: false, fill: INK });
  const moon = Math.min(w, h) * 0.105;
  for (let star = 0; star < Math.round((w * h) / 9000); star += 1) {
    const [x, y, r] = [sheet.random() * w, sheet.random() * horizon * 0.9, p * (0.5 + sheet.random() * 0.8)];
    sheet.shape([[x, y - r * 2], [x + r * 0.6, y], [x, y + r * 2], [x - r * 0.6, y]], { w: 0, mask: CREAM });
  }
  sheet.shape(ellipse(w * 0.6, h * 0.17, moon, moon), { w: p, mask: CREAM });
  sheet.shape(rect(-9, horizon, w + 18, h), { w: 0 });
  sheet.line([[0, horizon], [w, horizon]], p);
  for (let dash = 0; dash < w / 26; dash += 1) {
    const [x, y] = [sheet.random() * w, horizon + h * (0.02 + sheet.random() * 0.09)];
    sheet.line([[x, y], [x + 14 + sheet.random() * 40, y]], p * 0.7);
  }
  const unit = Math.min(w * 0.19, h * 0.25);
  let turn = 0;
  for (let x = -unit * 0.4; x < w; x += unit * 1.12, turn += 1) house(sheet, x, h * 0.74 + (turn % 3) * h * 0.012, unit * 0.78, unit * (0.34 + (turn % 2) * 0.12), { p: p * 0.85, dark: turn % 3 === 0, lit: turn % 4 !== 1 });
  turn = 0;
  for (let x = -unit * 0.7; x < w; x += unit * 1.7, turn += 1) house(sheet, x, h * 1.03, unit * 1.25, unit * (0.62 + (turn % 2) * 0.16), { p, dark: turn % 2 === 1, lit: turn % 3 !== 2 });
  const [near, far] = [{ x: w * 0.84, base: h * 1.02, h: h * 0.9 }, { x: w * 0.33, base: h * 0.86, h: h * 0.52 }];
  const arm = (at: typeof near, side: number): Point => [at.x + at.h * 0.13 * side, at.base - at.h * 0.965];
  for (const side of [-0.85, 0.4]) {
    sheet.gouacheLine(wire(arm(far, side), arm(near, side), h * 0.05), p * 0.7);
    sheet.gouacheLine(wire(arm(near, side), [w * 1.05, h * (0.02 + 0.03 * side)], h * 0.03), p * 0.7);
    sheet.gouacheLine(wire([-9, h * 0.3 + side * 6], arm(far, side), h * 0.035), p * 0.7);
  }
  pole(sheet, far.x, far.base, far.h, p * 0.8);
  pole(sheet, near.x, near.base, near.h, p * 1.25);
  return sheet.finish();
};

/** Hours, then the last 108 seconds: the temple bell. */
const bell = (paper: string): Scene => (w, h) => {
  const sheet = new Sheet(w, h, paper, 5);
  const p = pen(w, h) * 1.1;
  const s = Math.min(w * 0.72, h * 0.62);
  const [cx, top] = [w * 0.54, h * 0.17];
  const [bh, bw] = [s * 1.02, s * 0.36];
  sheet.shape(rect(-9, -9, w + 18, h + 18), { w: 0, mask: false, fill: INK });
  // Beams of the bell tower.
  for (const x of [w * 0.07, w * 0.95]) sheet.shape(rect(x - s * 0.05, -9, s * 0.1, h + 18), { w: p, tone: p * 0.6 });
  sheet.shape(rect(-9, h * 0.03, w + 18, s * 0.13), { w: p * 1.2 });
  for (let grain = 0; grain < 4; grain += 1) sheet.line([[w * (0.05 + grain * 0.23), h * 0.03 + s * (0.035 + (grain % 2) * 0.05)], [w * (0.2 + grain * 0.24), h * 0.03 + s * (0.04 + (grain % 2) * 0.05)]], p * 0.6);
  // Rope, then the dragon loop the bell hangs from.
  sheet.shape(rect(cx - s * 0.018, h * 0.03 + s * 0.13, s * 0.036, Math.max(2, top - h * 0.03 - s * 0.19)), { w: p * 0.9 });
  sheet.shape([...ellipse(cx, top + s * 0.03, s * 0.12, s * 0.11, Math.PI, Math.PI * 2, 18), ...ellipse(cx, top + s * 0.03, s * 0.06, s * 0.055, Math.PI * 2, Math.PI, 14)], { w: p });
  const side = (dir: number): Point[] => through([[cx + dir * bw * 0.3, top + bh * 0.05], [cx + dir * bw * 0.78, top + bh * 0.13], [cx + dir * bw * 0.93, top + bh * 0.3], [cx + dir * bw * 0.98, top + bh * 0.62], [cx + dir * bw * 1.04, top + bh * 0.88], [cx + dir * bw * 1.12, top + bh]]);
  const body = [...side(1), ...ellipse(cx, top + bh, bw * 1.12, s * 0.055, 0, Math.PI, 24), ...side(-1).reverse()];
  sheet.shape(body, { w: p * 1.8 });
  sheet.shape([...side(1).slice(6), ...side(1).slice(6).reverse().map(([x, y]) => [cx + (x - cx) * 0.5, y] as Point)], { w: 0, mask: false, tone: p * 0.72 });
  const width = (t: number) => bw * (t < 0.3 ? 0.93 : 0.93 + (t - 0.3) * 0.16);
  for (const t of [0.17, 0.2, 0.47, 0.5, 0.78, 0.81]) sheet.line(ellipse(cx, top + bh * t, width(t) * (t < 0.25 ? 0.93 : 1), s * 0.035, 0, Math.PI, 24), p * 0.85);
  for (const x of [-0.36, -0.28, 0.28, 0.36]) sheet.line([[cx + bw * x, top + bh * 0.2 + s * 0.034], [cx + bw * x, top + bh * 0.47 + s * 0.034]], p * 0.7);
  // Rows of bosses, above the striking point.
  for (let row = 0; row < 3; row += 1) for (const col of [-0.76, -0.62, -0.48, 0.48, 0.62, 0.76]) sheet.shape(ellipse(cx + bw * col, top + bh * (0.265 + row * 0.062) + s * 0.018 * (1 - Math.abs(col)), s * 0.0165, s * 0.0165, 0, 6.3, 10), { w: p * 0.7 });
  const hit = ellipse(cx, top + bh * 0.655, s * 0.075, s * 0.075);
  sheet.shape(hit, { w: p });
  for (let petal = 0; petal < 8; petal += 1) { const a = (petal / 8) * 6.283; sheet.line([[cx + Math.cos(a) * s * 0.025, top + bh * 0.655 + Math.sin(a) * s * 0.025], [cx + Math.cos(a) * s * 0.066, top + bh * 0.655 + Math.sin(a) * s * 0.066]], p * 0.7); }
  sheet.line(ellipse(cx, top + bh, bw * 1.12, s * 0.055, Math.PI, 0, 24), p * 0.8);
  return sheet.finish();
};

/** Minutes: 2027 is still asleep on a roof. */
const nap: Scene = (w, h) => {
  const sheet = new Sheet(w, h, PAPERS.rose, 23);
  const p = pen(w, h) * 1.15;
  const s = Math.min(w * 0.5, h * 0.62);
  const top = h * 0.6;
  sheet.shape(rect(-9, -9, w + 18, top + 9), { w: 0, mask: false, tone: p * 0.5 });
  const moon = s * 0.2;
  sheet.shape(ellipse(w * 0.24, h * 0.2, moon, moon), { w: p, mask: CREAM });
  tiledRoof(sheet, w, h, top, p, INK);
  sheep(sheet, w * 0.56, top - s * 0.33, s, false, p);
  return sheet.finish();
};

/** Seconds: one wave a minute, drawn by the pen that follows it. */
const wave: Scene = (w, h) => {
  const sheet = new Sheet(w, h, CREAM, 3);
  const p = pen(w, h) * 1.25;
  const s = Math.min(w, h * 1.25);
  const [ox, oy] = [w * 0.5, h * 0.52];
  const at = (x: number, y: number): Point => [ox + x * s, oy + y * s];
  const back = through([at(-0.9, 0.3), at(-0.55, 0.16), at(-0.3, -0.1), at(-0.02, -0.33), at(0.24, -0.36), at(0.4, -0.23), at(0.43, -0.07)]);
  const curl = through([at(0.43, -0.07), at(0.34, -0.17), at(0.2, -0.2), at(0.07, -0.12), at(0.01, 0.03), at(0.08, 0.17), at(0.26, 0.25), at(0.55, 0.25), at(0.95, 0.17)]);
  sheet.shape([...back, ...curl, at(0.95, 0.9), at(-0.9, 0.9)], { w: 0 });
  sheet.line(back, p * 2);
  sheet.line(curl, p * 1.8);
  // Water running up the face, following the curl.
  for (let rib = 1; rib <= 5; rib += 1) {
    const t = rib / 6;
    sheet.line(through([at(-0.82 + t * 0.62, 0.42 - t * 0.02), at(-0.46 + t * 0.3, 0.2 - t * 0.02), at(-0.22 + t * 0.14, -0.04 + t * 0.03), at(0.0 + t * 0.06, -0.24 + t * 0.08), at(0.2, -0.315 + t * 0.1), at(0.345 - t * 0.03, -0.235 + t * 0.07)]), p * (1.3 - t * 0.5));
  }
  sheet.shape([...curl.slice(8, 62), ...through([at(0.4, 0.2), at(0.2, 0.13), at(0.13, 0.02), at(0.16, -0.08), at(0.27, -0.12)])], { w: 0, mask: false, fill: INK });
  // Foam: claws at the lip, drops thrown ahead.
  for (const [x, y, r] of [[0.45, -0.03, 0.05], [0.38, -0.1, 0.042], [0.48, -0.13, 0.036], [0.29, -0.15, 0.034], [0.42, -0.24, 0.036]]) sheet.shape(ellipse(ox + x * s, oy + y * s, r * s, r * s, 0.4, 6.68, 20), { w: p });
  for (const [x, y, r] of [[0.55, -0.02, 0.014], [0.58, -0.1, 0.02], [0.52, 0.06, 0.018], [0.61, 0.03, 0.01], [0.54, -0.21, 0.012]]) sheet.shape(ellipse(ox + x * s, oy + y * s, r * s, r * s, 0, 6.3, 12), { w: p * 0.8 });
  for (let row = 0; row < 5; row += 1) {
    const y = 0.33 + row * 0.085;
    sheet.line(through(Array.from({ length: 9 }, (_, index) => at(-1 + index * 0.25, y + Math.sin(index * 1.5 + row * 2.1) * 0.022))), p * (0.9 + row * 0.12));
  }
  sheet.shape([at(-1, 0.42), at(1, 0.36), at(1, 1), at(-1, 1)], { w: 0, mask: false, tone: p * 0.62 });
  return sheet.finish();
};

/**
 * 2027: first sunrise over the same roofs, the sheep awake. A plain disc and flat bands of
 * cloud: a red sun with rays is the Rising Sun flag, which hurts many manhwa readers.
 */
const dawn = (paper: string): Scene => (w, h) => {
  const sheet = new Sheet(w, h, paper, 31);
  const p = pen(w, h) * 1.15;
  const small = Math.min(w, h);
  const horizon = h * 0.56;
  const sun = small * 0.27;
  const sx = w > h ? w * 0.62 : w * 0.6;
  sheet.shape(ellipse(sx, horizon - sun * 0.32, sun, sun, 0, Math.PI * 2, 60), { w: p * 1.5, fill: WET });
  for (const [x, y, len] of [[0.02, 0.17, 0.34], [0.5, 0.1, 0.3], [0.68, 0.27, 0.4], [0.1, 0.36, 0.26], [0.42, 0.44, 0.24]]) {
    const [cx, cy, cw, ch] = [w * x, h * y, w * len, small * 0.042];
    sheet.shape([...ellipse(cx + cw, cy, ch, ch / 2, -1.57, 1.57, 8), ...ellipse(cx, cy, ch, ch / 2, 1.57, 4.71, 8)], { w: p, mask: CREAM });
    sheet.shape([...ellipse(cx + cw * 0.7, cy + ch, ch, ch / 2, -1.57, 1.57, 8), ...ellipse(cx + cw * 0.2, cy + ch, ch, ch / 2, 1.57, 4.71, 8)], { w: p, mask: CREAM });
  }
  sheet.shape(rect(-9, horizon, w + 18, h), { w: 0 });
  sheet.line([[0, horizon], [w, horizon]], p * 1.3);
  for (let row = 0; row < 7; row += 1) {
    const y = horizon + small * (0.018 + row * 0.024);
    const half = sun * (1.05 - row * 0.1) * (row % 2 ? 0.8 : 1);
    sheet.line([[sx - half, y], [sx + half, y]], p * 1.5);
    for (let dash = 0; dash < w / 170; dash += 1) { const x = sheet.random() * w; if (Math.abs(x - sx) > sun * 1.5) sheet.line([[x, y], [x + small * (0.04 + sheet.random() * 0.09), y]], p * 0.75); }
  }
  // A long strip gets fewer, larger houses, or they shrink to mushrooms.
  const unit = small * (w > h * 3 ? 0.56 : 0.24);
  let turn = 0;
  for (let x = -unit * 0.3; x < w; x += unit * 1.12, turn += 1) house(sheet, x, h * 0.84 + (turn % 3) * h * 0.012, unit * 0.78, unit * (0.34 + (turn % 2) * 0.12), { p: p * 0.85, dark: turn % 3 === 0, lit: false });
  const at = { x: w > h ? w * 0.86 : w * 0.88, base: h * 1.02, h: h * 0.84 };
  for (const side of [-0.85, 0.4]) {
    sheet.line(wire([-9, h * (0.27 + side * 0.012)], [at.x + at.h * 0.13 * side, at.base - at.h * 0.965], h * 0.07), p * 0.7);
    sheet.line(wire([at.x + at.h * 0.13 * side, at.base - at.h * 0.965], [w * 1.05, h * 0.12], h * 0.02), p * 0.7);
  }
  pole(sheet, at.x, at.base, at.h, p * 1.15);
  const roof = h * 0.86;
  tiledRoof(sheet, w, h, roof, p, INK);
  const s = small * 0.34;
  sheep(sheet, w > h ? w * 0.3 : w * 0.34, roof - s * 0.6, s, true, p * 1.1);
  return sheet.finish();
};

export const SCENES = { days: town, hours: bell(PAPERS.violet), minutes: nap, seconds: wave, strikes: bell(PAPERS.violet) } as const;
export const dawnScene = (w: number, h: number, paper: string = PAPERS.rose) => dawn(paper)(w, h);
/** Centre of the bell in its panel: where the rings start. */
export const bellCentre = (w: number, h: number): Point => { const s = Math.min(w * 0.72, h * 0.62); return [w * 0.54, h * 0.17 + s * 0.67]; };
