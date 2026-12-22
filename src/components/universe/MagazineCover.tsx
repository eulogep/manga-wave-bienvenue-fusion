import type { CSSProperties } from 'react';
import MangaCover from '@/components/MangaCover';
import { issueDateLabel, type Issue } from '@/domain/kiosque';
import './MagazineCover.css';

type Props = { issue: Issue; priority?: boolean };

/** Front page of the weekly, sized by its container. Decorative: the page around it carries the same text. */
export default function MagazineCover({ issue, priority = false }: Props) {
  const { cover, mood, stories } = issue;
  return (
    <div className="mw-mag" style={{ '--pulp': mood.paper } as CSSProperties} aria-hidden="true">
      <div className="mw-mag-page">
        <span className="mw-mag-rays" />
        <span className="mw-mag-mast" lang="ja">ウェーブ</span>
        <span className="mw-mag-number">Nº {issue.number}</span>
        <span className="mw-mag-art"><MangaCover src={cover.work.cover_image} alt="" loading={priority ? 'eager' : 'lazy'} priority={priority} deferProxy /></span>
        <span className="mw-mag-sound" lang="ja">{mood.kana}</span>
        {stories.slice(0, 2).map(({ work, mood: tint }, index) => (
          <span key={work.id} className="mw-mag-line" data-slot={index} style={{ '--tint': tint.paper } as CSSProperties}>{work.title}</span>
        ))}
        <span className="mw-mag-burst"><b>{stories.length + 1}</b> histoires</span>
        <span className="mw-mag-lead"><span>{cover.work.title}</span></span>
        <span className="mw-mag-foot"><b>Wave Hebdo</b><span>{issueDateLabel(issue.start)}</span></span>
      </div>
    </div>
  );
}
