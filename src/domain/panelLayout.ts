export type Point = readonly [x: number, y: number];
/** Corners in order: top left, top right, bottom right, bottom left. */
export type Quad = readonly [Point, Point, Point, Point];
export type PlateShape = 'wide' | 'tall' | 'strip';

/* Fractions of the plate. Neighbours share their edges; the gutter is cut out of both. */
const WIDE: Record<number, Quad[]> = {
  1: [[[0, 0], [1, 0], [1, 1], [0, 1]]],
  2: [[[0, 0], [0.55, 0], [0.45, 1], [0, 1]], [[0.55, 0], [1, 0], [1, 1], [0.45, 1]]],
  3: [
    [[0, 0], [0.62, 0], [0.54, 1], [0, 1]],
    [[0.62, 0], [1, 0], [1, 0.54], [0.5816, 0.48]],
    [[0.5816, 0.48], [1, 0.54], [1, 1], [0.54, 1]],
  ],
  4: [
    [[0, 0], [0.66, 0], [0.6096, 0.63], [0, 0.57]],
    [[0.66, 0], [1, 0], [1, 1], [0.58, 1]],
    [[0, 0.57], [0.33, 0.6025], [0.295, 1], [0, 1]],
    [[0.33, 0.6025], [0.6096, 0.63], [0.58, 1], [0.295, 1]],
  ],
};
const TALL: Record<number, Quad[]> = {
  1: WIDE[1],
  2: [[[0, 0], [1, 0], [1, 0.46], [0, 0.54]], [[0, 0.54], [1, 0.46], [1, 1], [0, 1]]],
  3: [
    [[0, 0], [1, 0], [1, 0.5], [0, 0.56]],
    [[0, 0.56], [0.55, 0.527], [0.45, 1], [0, 1]],
    [[0.55, 0.527], [1, 0.5], [1, 1], [0.45, 1]],
  ],
  4: [
    [[0, 0], [1, 0], [1, 0.4], [0, 0.45]],
    [[0, 0.45], [0.55, 0.4225], [0.46, 0.7446], [0, 0.735]],
    [[0.55, 0.4225], [1, 0.4], [1, 0.756], [0.46, 0.7446]],
    [[0, 0.735], [1, 0.756], [1, 1], [0, 1]],
  ],
};

const strip = (count: number): Quad[] => Array.from({ length: count }, (_, index) => {
  const [from, to, lean] = [index / count, (index + 1) / count, 0.075 / count];
  const [first, last] = [index === 0, index === count - 1];
  return [[first ? 0 : from + lean, 0], [last ? 1 : to + lean, 0], [last ? 1 : to - lean, 1], [first ? 0 : from - lean, 1]];
});

/** Moves each side inwards by `by` pixels, so gutters keep one width on slanted cuts. */
function inset(quad: Quad, by: number): Quad {
  const sides = quad.map((from, index) => {
    const to = quad[(index + 1) % 4];
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dy) || 1;
    return { x: from[0] - (dy / length) * by, y: from[1] + (dx / length) * by, dx, dy };
  });
  return quad.map((_, index) => {
    const [a, b] = [sides[(index + 3) % 4], sides[index]];
    const t = ((b.x - a.x) * b.dy - (b.y - a.y) * b.dx) / (a.dx * b.dy - a.dy * b.dx);
    return [a.x + a.dx * t, a.y + a.dy * t] as Point;
  }) as unknown as Quad;
}

export function layoutPanels(count: number, shape: PlateShape, width: number, height: number, gutter: number): Quad[] {
  const quads = shape === 'strip' ? strip(count) : (shape === 'wide' ? WIDE : TALL)[count] || [];
  return quads.map((quad) => inset(quad.map(([x, y]) => [x * width, y * height]) as unknown as Quad, gutter / 2));
}

export const mixQuads = (from: Quad, to: Quad, t: number) => from.map(([x, y], index) => [
  x + (to[index][0] - x) * t, y + (to[index][1] - y) * t,
] as Point) as unknown as Quad;

/** Where lettering sits, and how much room it has. */
export function quadBox(quad: Quad) {
  const [xs, ys] = [quad.map(([x]) => x), quad.map(([, y]) => y)];
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  return {
    x: left, y: top, w: Math.max(...xs) - left, h: Math.max(...ys) - top,
    cx: xs.reduce((sum, x) => sum + x, 0) / 4, cy: ys.reduce((sum, y) => sum + y, 0) / 4,
  };
}
