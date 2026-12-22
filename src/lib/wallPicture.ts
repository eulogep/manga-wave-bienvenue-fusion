import type { SearchWork } from '@/domain/canonicalSearch';
import { findSoundWord } from '@/domain/soundWords';
import { wallColor, WALL_RATIO, type Wall } from '@/domain/wall';
import { isMangaDexProxyCover, MANGADEX_PROXY_PUBLISHABLE_KEY } from '@/integrations/mangadex/client';
import { fetchMemberImage, isMemberImage } from '@/integrations/common/memberImages';
import { lightString, TAPES } from '@/lib/wallGeometry';

const WIDTH = 1800;
const INK = '#131216';
const CREAM = '#f7f5f2';

/** Covers go through our own proxy: a canvas that touched another site's image cannot be saved. */
async function loadCover(src: string | null): Promise<ImageBitmap | null> {
  if (!src) return null;
  try {
    const signal = AbortSignal.timeout(15_000);
    const response = isMemberImage(src) ? await fetchMemberImage(src, signal) : isMangaDexProxyCover(src)
      ? await fetch(src, { headers: { apikey: MANGADEX_PROXY_PUBLISHABLE_KEY }, signal })
      : await fetch(src.startsWith('/') ? src : `/api/extract/image-proxy?url=${encodeURIComponent(src)}`, { signal });
    return response.ok ? await createImageBitmap(await response.blob()) : null;
  } catch {
    return null;
  }
}

function wrap(context: CanvasRenderingContext2D, text: string, width: number, limit: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const longer = line ? `${line} ${word}` : word;
    if (line && context.measureText(longer).width > width) { lines.push(line); line = word; } else line = longer;
  }
  return [...lines, line].slice(0, limit);
}

/** Draws the wall as a PNG. `missing` counts covers whose site refused to send the image. */
export async function wallPicture(wall: Wall, works: Map<number, SearchWork>): Promise<{ blob: Blob; missing: number }> {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = Math.round(WIDTH / WALL_RATIO[wall.format]);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas indisponible');
  const night = wall.paper === 'nuit';
  const unit = WIDTH / 100;
  const covers = wall.items.flatMap((item) => (item.kind === 'cover' && works.has(item.id) ? [works.get(item.id)!] : []));
  const sources = [...new Set(covers.map((work) => work.cover_image))];
  const [images] = await Promise.all([
    Promise.all(sources.map(async (src) => [src, await loadCover(src)] as const)).then((entries) => new Map(entries)),
    document.fonts.load("80px 'Dela Gothic One'", 'ドキゴバン').catch(() => []),
  ]);

  context.fillStyle = wallColor(wall.paper);
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = night ? 'rgba(255,255,255,.07)' : 'rgba(19,18,22,.16)';
  for (let y = 9; y < canvas.height; y += 18) for (let x = 9; x < WIDTH; x += 18) { context.beginPath(); context.arc(x, y, 2, 0, 7); context.fill(); }

  let missing = 0;
  for (const item of wall.items) {
    const width = item.size * unit;
    context.save();
    context.translate(item.x * unit, (item.y / 100) * canvas.height);
    context.rotate((item.tilt * Math.PI) / 180);
    if (item.kind === 'sound') {
      const kana = findSoundWord(item.word)?.kana || '';
      const size = width / kana.length;
      context.font = `${size}px 'Dela Gothic One', sans-serif`;
      context.textAlign = 'center'; context.textBaseline = 'middle'; context.lineJoin = 'round';
      context.lineWidth = size * 0.16; context.strokeStyle = INK; context.strokeText(kana, 0, 0);
      context.fillStyle = night ? '#ff4b33' : CREAM; context.fillText(kana, 0, 0);
    } else if (works.has(item.id)) {
      const work = works.get(item.id)!;
      const height = width * 1.5;
      const edge = 0.55 * unit;
      context.fillStyle = 'rgba(19,18,22,.55)';
      context.fillRect(-width / 2 + 0.35 * unit, -height / 2 + edge, width, height);
      context.fillStyle = CREAM;
      context.fillRect(-width / 2, -height / 2, width, height);
      const image = images.get(work.cover_image);
      const [w, h] = [width - edge * 2, height - edge * 2];
      if (image) {
        const scale = Math.max(w / image.width, h / image.height);
        const [sw, sh] = [w / scale, h / scale];
        context.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, -w / 2, -h / 2, w, h);
      } else {
        missing += 1;
        context.fillStyle = INK; context.font = `900 ${width / 9}px 'Zen Kaku Gothic New', sans-serif`; context.textAlign = 'center';
        wrap(context, work.title, w * 0.88, 6).forEach((line, index, lines) => context.fillText(line, 0, (index - (lines.length - 1) / 2) * (width / 7.5)));
      }
      context.globalAlpha = 0.88; context.fillStyle = TAPES[item.id % TAPES.length];
      context.translate(0, -height / 2 + 0.1 * unit); context.rotate(-0.052);
      context.fillRect(-width * 0.17, -1.2 * unit, width * 0.34, 2.4 * unit);
    }
    context.restore();
  }

  if (wall.lights) {
    const lights = lightString(wall.format);
    context.save();
    context.scale(WIDTH / lights.width, WIDTH / lights.width);
    context.lineWidth = 0.7; context.strokeStyle = night ? '#6d6775' : INK; context.stroke(new Path2D(lights.path));
    for (const { x, y } of lights.bulbs) {
      context.beginPath(); context.arc(x, y, 2.1, 0, 7);
      context.lineWidth = night ? 3.4 : 0.7; context.strokeStyle = night ? 'rgba(255,217,92,.28)' : INK; context.stroke();
      context.fillStyle = night ? '#ffd95c' : '#fff'; context.fill();
    }
    context.restore();
  }
  images.forEach((image) => image?.close());
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Image impossible à créer');
  return { blob, missing };
}
