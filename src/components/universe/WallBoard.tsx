import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import MangaCover from '@/components/MangaCover';
import type { SearchWork } from '@/domain/canonicalSearch';
import { findSoundWord } from '@/domain/soundWords';
import { wallColor, WALL_RATIO, type Wall, type WallItem } from '@/domain/wall';
import { lightString, TAPES } from '@/lib/wallGeometry';
import { useAmbientMotion } from '@/hooks/useAmbientMotion';
import './WallBoard.css';

export type WallEdits = {
  selected: string | null;
  onSelect: (key: string | null) => void;
  /** `first` marks the start of a gesture, so one drag is one undo step. */
  onPlace: (key: string, patch: Partial<Pick<WallItem, 'x' | 'y' | 'size' | 'tilt'>>, first: boolean) => void;
  onRemove: (key: string) => void;
};
type Props = {
  wall: Wall;
  works: Map<number, SearchWork>;
  /** edit: pieces can be moved. visit: covers open their page. still: a picture. */
  mode: 'edit' | 'visit' | 'still';
  edits?: WallEdits;
};

const Piece = ({ item, work }: { item: WallItem; work?: SearchWork }) => {
  if (item.kind === 'sound') {
    const kana = findSoundWord(item.word)?.kana || '';
    return <span className="mw-wall-sound" lang="ja" style={{ fontSize: `${(item.size / kana.length).toFixed(2)}cqw` }}>{kana}</span>;
  }
  return <span className="mw-wall-cover" style={{ '--tape': TAPES[item.id % TAPES.length] } as CSSProperties}>
    {work ? <MangaCover src={work.cover_image} alt="" deferProxy /> : null}
  </span>;
};

export default function WallBoard({ wall, works, mode, edits }: Props) {
  const board = useRef<HTMLDivElement>(null);
  const drag = useRef<{ key: string; dx: number; dy: number; startX: number; startY: number; moved: boolean } | null>(null);
  const { moving } = useAmbientMotion();
  const lights = lightString(wall.format);

  const point = (event: PointerEvent) => {
    const box = board.current!.getBoundingClientRect();
    return { x: ((event.clientX - box.left) / box.width) * 100, y: ((event.clientY - box.top) / box.height) * 100 };
  };
  const grab = (event: PointerEvent<HTMLButtonElement>, item: WallItem) => {
    if (event.button !== 0) return;
    const at = point(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { key: item.key, dx: item.x - at.x, dy: item.y - at.y, startX: event.clientX, startY: event.clientY, moved: false };
    edits?.onSelect(item.key);
  };
  const pull = (event: PointerEvent) => {
    const held = drag.current;
    if (!held) return;
    // A tap that trembles is still a tap.
    if (!held.moved && Math.hypot(event.clientX - held.startX, event.clientY - held.startY) < 4) return;
    const at = point(event);
    edits?.onPlace(held.key, { x: at.x + held.dx, y: at.y + held.dy }, !held.moved);
    held.moved = true;
  };
  const release = () => { drag.current = null; };

  const steer = (event: KeyboardEvent, item: WallItem) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const step = event.shiftKey ? 5 : 1;
    const moves: Record<string, Parameters<WallEdits['onPlace']>[1]> = {
      ArrowLeft: { x: item.x - step }, ArrowRight: { x: item.x + step }, ArrowUp: { y: item.y - step }, ArrowDown: { y: item.y + step },
      '+': { size: item.size + 2 }, '=': { size: item.size + 2 }, '-': { size: item.size - 2 },
      '[': { tilt: item.tilt - 3 }, ']': { tilt: item.tilt + 3 },
    };
    if (moves[event.key]) { event.preventDefault(); edits?.onPlace(item.key, moves[event.key], !event.repeat); }
    else if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); edits?.onRemove(item.key); }
    else if (event.key === 'Escape') edits?.onSelect(null);
  };

  return (
    <div ref={board} className="mw-wall" data-paper={wall.paper === 'nuit' ? 'night' : 'pulp'} data-format={wall.format} data-moving={moving}
      style={{ aspectRatio: WALL_RATIO[wall.format], '--wall': wallColor(wall.paper) } as CSSProperties}
      aria-hidden={mode === 'still' || undefined}
      onPointerDown={(event) => { if (event.target === event.currentTarget) edits?.onSelect(null); }}>
      {wall.items.map((item) => {
        const work = item.kind === 'cover' ? works.get(item.id) : undefined;
        const word = item.kind === 'sound' ? findSoundWord(item.word) : null;
        const style = { left: `${item.x}%`, top: `${item.y}%`, width: `${item.size}%`, '--tilt': `${item.tilt}deg` } as CSSProperties;
        if (mode === 'edit') {
          const name = word ? `Bruit ${word.romaji}` : `Couverture de ${work?.title || 'cette œuvre'}`;
          return <button key={item.key} type="button" className="mw-wall-item" data-kind={item.kind} data-key={item.key} style={style}
            aria-label={name} aria-pressed={edits?.selected === item.key} aria-describedby="wall-help"
            onPointerDown={(event) => grab(event, item)} onPointerMove={pull} onPointerUp={release} onPointerCancel={release}
            onClick={() => edits?.onSelect(item.key)} onKeyDown={(event) => steer(event, item)}>
            <Piece item={item} work={work} />
          </button>;
        }
        if (mode === 'visit' && item.kind === 'cover' && work) {
          return <Link key={item.key} to={`/manga/${work.id}`} className="mw-wall-item" data-kind="cover" style={style} aria-label={work.title}><Piece item={item} work={work} /></Link>;
        }
        return <span key={item.key} className="mw-wall-item" data-kind={item.kind} style={style}><Piece item={item} work={work} /></span>;
      })}
      {wall.lights && <svg className="mw-wall-lights" viewBox={`0 0 ${lights.width} ${lights.height}`} aria-hidden="true">
        <path d={lights.path} />
        {lights.bulbs.map(({ x, y }, index) => <circle key={index} cx={x} cy={y} r="2.1" style={{ animationDelay: `${(index % 5) * -0.7}s` }} />)}
      </svg>}
    </div>
  );
}
