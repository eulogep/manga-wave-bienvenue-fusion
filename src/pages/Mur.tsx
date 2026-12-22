import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Download, Eraser, Layers, Lightbulb, Minus, Plus, RotateCcw, RotateCw, Search, Share2, Trash2, Undo2 } from 'lucide-react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import MangaCover from '@/components/MangaCover';
import WallBoard, { type WallEdits } from '@/components/universe/WallBoard';
import { normalizeQuery, type SearchWork } from '@/domain/canonicalSearch';
import { formatDocumentTitle } from '@/domain/documentMetadata';
import { composeIssue, currentIssueNumber, isPublicCover, latestCopies } from '@/domain/kiosque';
import { MOODS, type MoodKey } from '@/domain/mangaMood';
import { SOUND_WORDS } from '@/domain/soundWords';
import { decodeWall, encodeWall, nextKey, NIGHT, settle, starterWall, WALL_LIMIT, type WallFormat, type WallItem, type WallPaper } from '@/domain/wall';
import { useCanonicalSearch } from '@/hooks/useCanonicalSearch';
import { useDocumentMetadata } from '@/hooks/useDocumentMetadata';
import { useManga } from '@/hooks/useManga';
import { useToast } from '@/hooks/use-toast';
import { useWall } from '@/hooks/useWall';
import { shareLink } from '@/lib/share';
import { starterWorks } from '@/lib/starterWorks';
import './Mur.css';

const PICKER_LIMIT = 18;
const PAPER_NAMES: [WallPaper, string][] = [['nuit', 'Nuit'], ['choc', 'Jaune'], ['coeur', 'Rose'], ['frisson', 'Violet'], ['merveille', 'Bleu'], ['rire', 'Blanc'], ['calme', 'Vert']];

const Mur = () => {
  useDocumentMetadata(formatDocumentTitle('Mon mur'), 'Colle tes couvertures préférées et des bruits de manga sur ton mur, puis partage-le. Sans compte.');
  const { hash } = useLocation();
  const navigate = useNavigate();
  const { toast } = useToast();
  const catalog = useCanonicalSearch(true);
  const { favorites } = useManga();
  const { wall, canUndo, propose, change, undo } = useWall();
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [drawing, setDrawing] = useState(false);

  // Explicit works never go on a wall, not even through someone else's link.
  const works = useMemo(() => new Map((catalog.data || []).filter((work) => work.content_rating !== 'erotica').map((work) => [work.id, work])), [catalog.data]);
  const visited = useMemo(() => (hash.startsWith('#mur=') ? decodeWall(hash.slice(5)) : null), [hash]);

  useEffect(() => {
    if (!wall && catalog.data?.length) propose(starterWall(starterWorks(catalog.data, favorites), window.innerWidth < 768 ? 'portrait' : 'paysage'));
  }, [wall, catalog.data, favorites, propose]);

  const choices = useMemo(() => {
    const key = normalizeQuery(query);
    const all = latestCopies([...works.values()].filter((work) => work.cover_image));
    if (key) {
      return all.filter((work) => [work.title, ...work.aliases].some((name) => normalizeQuery(name).includes(key)))
        .sort((left, right) => Number(normalizeQuery(right.title).startsWith(key)) - Number(normalizeQuery(left.title).startsWith(key)) || left.title.length - right.title.length)
        .slice(0, PICKER_LIMIT);
    }
    const mine = favorites.flatMap((id) => (works.has(id) ? [works.get(id)!] : []));
    const issue = composeIssue(catalog.data || [], currentIssueNumber());
    const others = [...(issue ? [issue.cover, ...issue.stories].map((story) => story.work) : []), ...all.filter(isPublicCover).sort((a, b) => b.views - a.views || a.id - b.id)];
    return [...new Map([...mine, ...others].map((work) => [work.id, work])).values()].slice(0, PICKER_LIMIT);
  }, [query, works, favorites, catalog.data]);

  const current = wall?.items.find((item) => item.key === selected) || null;
  const full = (wall?.items.length || 0) >= WALL_LIMIT;

  const patch = (key: string, update: (item: WallItem) => WallItem, undoable = true) => change((now) => ({
    ...now, items: now.items.map((item) => (item.key === key ? settle(update(item)) : item)),
  }), undoable);
  const remove = (key: string) => {
    change((now) => ({ ...now, items: now.items.filter((item) => item.key !== key) }));
    setSelected(null);
    setStatus('Élément retiré du mur.');
  };
  const edits: WallEdits = {
    selected, onSelect: setSelected, onRemove: remove,
    onPlace: (key, place, first) => patch(key, (item) => ({ ...item, ...place }), first),
  };
  const add = (piece: { kind: 'cover'; id: number } | { kind: 'sound'; word: string }, name: string) => {
    if (!wall || full) return;
    const key = nextKey();
    const portrait = wall.format === 'portrait';
    const base = piece.kind === 'cover' ? (portrait ? 27 : 18) : (portrait ? 34 : 24);
    const near = (range: number) => (Math.random() - 0.5) * range;
    change((now) => ({ ...now, items: [...now.items, settle({ ...piece, key, x: 50 + near(44), y: 52 + near(36), size: base, tilt: near(16) })] }));
    setSelected(key);
    setStatus(`${name} : ajouté au mur.`);
  };
  const setFormat = (format: WallFormat) => {
    if (!wall || wall.format === format) return;
    const scale = format === 'portrait' ? 1.35 : 1 / 1.35;
    change((now) => ({ ...now, format, items: now.items.map((item) => settle({ ...item, size: item.size * scale })) }));
  };

  const share = async () => {
    if (!wall) return;
    const result = await shareLink('Mon mur Manga Wave', `${window.location.origin}/mur#mur=${encodeWall(wall)}`);
    if (result === 'copied') toast({ title: 'Lien copié', description: 'Ton mur entier tient dans ce lien. Colle-le où tu veux.' });
    if (result === 'failed') toast({ variant: 'destructive', title: 'Copie impossible', description: 'Ton navigateur bloque la copie. Télécharge plutôt l’image.' });
  };
  const download = async () => {
    if (!wall || drawing) return;
    setDrawing(true);
    try {
      const { wallPicture } = await import('@/lib/wallPicture');
      const { blob, missing } = await wallPicture(wall, works);
      const url = URL.createObjectURL(blob);
      const link = Object.assign(document.createElement('a'), { href: url, download: 'mon-mur-manga-wave.png' });
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      toast({ title: 'Image téléchargée', description: missing ? `${missing} couverture${missing > 1 ? 's n’ont' : ' n’a'} pas pu être chargée${missing > 1 ? 's' : ''} : le titre la remplace.` : 'Prête en fond d’écran ou à partager.' });
    } catch {
      toast({ variant: 'destructive', title: 'Image impossible à créer', description: 'Réessaie dans un instant.' });
    } finally { setDrawing(false); }
  };

  if (visited) {
    const adopt = () => {
      change(() => ({ ...visited, items: visited.items.map((item) => ({ ...item, key: nextKey() })) }));
      navigate('/mur', { replace: true });
      toast({ title: 'C’est ton mur maintenant', description: 'Change ce que tu veux. « Annuler » ramène l’ancien.' });
    };
    return (
      <div className="min-h-screen bg-[var(--mw-background)] text-white">
        <Header />
        <main className="mw-mur">
          <header className="mw-mur-head"><div><h1 className="font-editorial">Un mur de fan</h1><p>Quelqu’un t’a ouvert sa chambre. Touche une couverture pour découvrir l’histoire.</p></div></header>
          <WallBoard wall={visited} works={works} mode="visit" />
          <div className="mw-mur-actions mw-mur-visit">
            <Link to="/mur" className="is-main">Voir mon mur</Link>
            <button type="button" onClick={adopt} disabled={!wall}>Partir de celui-ci</button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--mw-background)] text-white">
      <Header />
      <main className="mw-mur">
        <header className="mw-mur-head">
          <div><h1 className="font-editorial">Mon mur</h1><p>Colle tes couvertures, ajoute du bruit, montre-le. Il reste sur cet appareil, sans compte.</p></div>
          <div className="mw-mur-actions">
            <button type="button" className="is-main" onClick={() => void share()} disabled={!wall?.items.length}><Share2 size={18} aria-hidden="true" /> Partager</button>
            <button type="button" onClick={() => void download()} disabled={!wall?.items.length || drawing}><Download size={18} aria-hidden="true" /> {drawing ? 'Création…' : 'Télécharger l’image'}</button>
          </div>
        </header>

        <div className="mw-mur-room">
          <div className="mw-mur-stage">
            <div>
              {wall ? <WallBoard wall={wall} works={works} mode="edit" edits={edits} />
                : <div className="mw-mur-wait" role="status">{catalog.isError ? <button type="button" onClick={() => void catalog.refetch()}>Le catalogue n’a pas répondu. Réessayer</button> : 'On prépare le mur…'}</div>}
            </div>
            <p id="wall-help" className="sr-only">Flèches pour déplacer, plus et moins pour la taille, crochets pour tourner, Suppr pour retirer.</p>
            <p className="sr-only" role="status">{status}</p>
            <div className="mw-mur-tools" role="toolbar" aria-label="Élément sélectionné">
              {current ? <>
                <button type="button" aria-label="Tourner à gauche" onClick={() => patch(current.key, (item) => ({ ...item, tilt: item.tilt - 4 }))}><RotateCcw /></button>
                <button type="button" aria-label="Tourner à droite" onClick={() => patch(current.key, (item) => ({ ...item, tilt: item.tilt + 4 }))}><RotateCw /></button>
                <button type="button" aria-label="Réduire" onClick={() => patch(current.key, (item) => ({ ...item, size: item.size / 1.15 }))}><Minus /></button>
                <button type="button" aria-label="Agrandir" onClick={() => patch(current.key, (item) => ({ ...item, size: item.size * 1.15 }))}><Plus /></button>
                <button type="button" aria-label="Mettre devant" onClick={() => change((now) => ({ ...now, items: [...now.items.filter((item) => item.key !== current.key), current] }))}><Layers /></button>
                <button type="button" aria-label="Retirer du mur" onClick={() => remove(current.key)}><Trash2 /></button>
                {current.kind === 'cover' && works.has(current.id) && <Link to={`/manga/${current.id}`}>Voir la fiche</Link>}
              </> : <p>Touche une image pour la déplacer, la tourner ou l’agrandir.</p>}
              <span className="mw-mur-tools-end">
                <button type="button" aria-label="Annuler" onClick={() => { undo(); setSelected(null); }} disabled={!canUndo}><Undo2 /></button>
                <button type="button" aria-label="Vider le mur" onClick={() => { change((now) => ({ ...now, items: [] })); setSelected(null); setStatus('Mur vidé. Annuler le ramène.'); }} disabled={!wall?.items.length}><Eraser /></button>
              </span>
            </div>
          </div>

          <aside className="mw-mur-box" aria-label="Boîte à images">
            <section aria-labelledby="box-covers">
              <h2 id="box-covers">Couvertures</h2>
              <label className="mw-mur-search"><Search size={18} aria-hidden="true" /><span className="sr-only">Chercher une couverture</span>
                <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Chercher un titre" /></label>
              {full && <p className="mw-mur-note" role="status">Ton mur est plein : {WALL_LIMIT} éléments. Retires-en un pour continuer.</p>}
              {choices.length ? <ul className="mw-mur-covers" tabIndex={0} aria-label="Couvertures à ajouter">
                {choices.map((work: SearchWork) => <li key={work.id}><button type="button" disabled={full || !wall} aria-label={`Ajouter ${work.title}`} title={work.title} onClick={() => add({ kind: 'cover', id: work.id }, work.title)}><MangaCover src={work.cover_image} alt="" deferProxy /></button></li>)}
              </ul> : !catalog.isPending && <p className="mw-mur-note">Aucun titre ne correspond à « {query} ».</p>}
            </section>
            <section aria-labelledby="box-sounds">
              <h2 id="box-sounds">Bruits</h2>
              <ul className="mw-mur-sounds">
                {SOUND_WORDS.map((word) => <li key={word.key}><button type="button" disabled={full || !wall} aria-label={`Ajouter ${word.romaji} : ${word.gloss}`} title={`${word.romaji} : ${word.gloss}`} onClick={() => add({ kind: 'sound', word: word.key }, word.romaji)}><span lang="ja">{word.kana}</span></button></li>)}
              </ul>
            </section>
            <section aria-labelledby="box-room">
              <h2 id="box-room">Décor</h2>
              <div className="mw-mur-papers" role="group" aria-label="Couleur du mur">
                {PAPER_NAMES.map(([paper, name]) => <button key={paper} type="button" aria-label={name} title={name} aria-pressed={wall?.paper === paper} style={{ background: paper === 'nuit' ? NIGHT : MOODS[paper as MoodKey].paper }} onClick={() => change((now) => ({ ...now, paper }))} />)}
              </div>
              <div className="mw-mur-options">
                <button type="button" aria-pressed={Boolean(wall?.lights)} onClick={() => change((now) => ({ ...now, lights: !now.lights }))}><Lightbulb size={18} aria-hidden="true" /> Guirlande</button>
                <button type="button" aria-pressed={wall?.format === 'paysage'} onClick={() => setFormat('paysage')}>Large</button>
                <button type="button" aria-pressed={wall?.format === 'portrait'} onClick={() => setFormat('portrait')}>Haut</button>
              </div>
            </section>
          </aside>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Mur;
