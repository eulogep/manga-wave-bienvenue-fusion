import { WALL_RATIO, type WallFormat } from '@/domain/wall';

/** Shapes shared by the on-screen wall and its exported picture. */
export const TAPES = ['#ffd95c', '#ffb7c5', '#a5d3f2', '#a9dfb8', '#c9b8ee'] as const;

const SWAGS = 3;
const BULBS = 6;

export function lightString(format: WallFormat) {
  const width = 300;
  const height = width / WALL_RATIO[format];
  const span = width / SWAGS;
  const [top, sag] = [3, 26];
  let path = `M0 ${top}`;
  const bulbs: { x: number; y: number }[] = [];
  for (let swag = 0; swag < SWAGS; swag += 1) {
    const from = swag * span;
    path += `Q${from + span / 2} ${top + sag} ${from + span} ${top}`;
    for (let bulb = 0; bulb < BULBS; bulb += 1) {
      const t = (bulb + 0.5) / BULBS;
      bulbs.push({ x: from + span * t, y: top + 2 * t * (1 - t) * sag + 2.4 });
    }
  }
  return { width, height, path, bulbs };
}
