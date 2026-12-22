import { useMemo, useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, Share2 } from 'lucide-react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import InkBackdrop from '@/components/InkBackdrop';
import MangaCover from '@/components/MangaCover';
import MagazineCover from '@/components/universe/MagazineCover';
import { formatDocumentTitle } from '@/domain/documentMetadata';
import { genreLabel } from '@/domain/genres';
import { composeIssue, currentIssueNumber, issueDateLabel, parseIssueNumber, type Issue, type IssueStory } from '@/domain/kiosque';
import { MOODS, synopsisHook, typeGloss, type MoodKey } from '@/domain/mangaMood';
import { SOUND_WORDS } from '@/domain/soundWords';
import { useCanonicalSearch } from '@/hooks/useCanonicalSearch';
import { useDocumentMetadata } from '@/hooks/useDocumentMetadata';
import { useSynopses } from '@/hooks/useSynopses';
import { useToast } from '@/hooks/use-toast';
import { shareLink } from '@/lib/share';
import './Kiosque.css';

const BACK_ISSUES = 8;
const MOOD_GENRE: Record<MoodKey, string> = { choc: 'Action', coeur: 'Romance', frisson: 'Horror', merveille: 'Fantasy', rire: 'Comedy', calme: 'Slice of Life' };

const Story = ({ story, description }: { story: IssueStory; description?: string | null }) => {
  const { work, mood } = story;
  const hook = synopsisHook(description, 150);
  return (
    <li className="mw-story" style={{ '--pulp': mood.paper } as CSSProperties}>
      <Link to={`/manga/${work.id}`}>
        <span className="mw-story-sound" lang="ja" aria-hidden="true">{mood.kana}</span>
        <span className="mw-story-cover"><MangaCover src={work.cover_image} alt="" deferProxy /></span>
        <span className="mw-story-text">
          <span className="mw-story-mood">{mood.romaji} : {mood.gloss}</span>
          <strong>{work.title}</strong>
          <span className="mw-story-meta">{[typeGloss(work.manga_type), ...work.genre.slice(0, 2).map(genreLabel)].filter(Boolean).join(' · ')}</span>
          {hook && <span className="mw-story-hook" lang={hook.lang || undefined}>{hook.text}</span>}
        </span>
      </Link>
    </li>
  );
};

const Lexicon = () => {
  const [key, setKey] = useState(SOUND_WORDS[0].key);
  const word = SOUND_WORDS.find((item) => item.key === key) || SOUND_WORDS[0];
  const genre = MOOD_GENRE[word.mood];
  return (
    <section className="mw-lexicon" style={{ '--pulp': MOODS[word.mood].paper } as CSSProperties} aria-labelledby="lexicon-title">
      <InkBackdrop mood={word.mood} focus={{ x: 0.7, y: 0.45 }} />
      <div className="mw-kiosk-inner">
        <h2 id="lexicon-title" className="font-editorial" data-quiet>Le petit lexique des bruits</h2>
        <p className="mw-lexicon-intro" data-quiet>Dans un manga, les bruits se dessinent. Touche un mot pour l’entendre avec les yeux.</p>
        <div className="mw-lexicon-body">
          <ul className="mw-lexicon-words" data-quiet>
            {SOUND_WORDS.map((item) => <li key={item.key}><button type="button" aria-pressed={item.key === key} aria-label={`${item.romaji} : ${item.gloss}`} onClick={() => setKey(item.key)}><span lang="ja">{item.kana}</span></button></li>)}
          </ul>
          <div className="mw-lexicon-card" aria-live="polite">
            <p key={word.key} className="mw-lexicon-kana" lang="ja" aria-hidden="true">{word.kana}</p>
            <p className="mw-lexicon-gloss"><b>{word.romaji}</b> : {word.gloss}</p>
            <Link to={`/search?genre=${encodeURIComponent(genre)}`}>Voir les titres : {genreLabel(genre)}</Link>
          </div>
        </div>
      </div>
    </section>
  );
};

const Kiosque = () => {
  const [params] = useSearchParams();
  const { toast } = useToast();
  const catalog = useCanonicalSearch(true);
  const current = currentIssueNumber();
  const number = parseIssueNumber(params.get('n'), current);
  const issue = useMemo(() => composeIssue(catalog.data || [], number), [catalog.data, number]);
  const backIssues = useMemo(() => {
    const list: Issue[] = [];
    for (let past = current; past >= 1 && list.length < BACK_ISSUES; past -= 1) {
      const other = past === number ? null : composeIssue(catalog.data || [], past);
      if (other) list.push(other);
    }
    return list;
  }, [catalog.data, current, number]);
  const synopses = useSynopses(issue ? [issue.cover, ...issue.stories].map(({ work }) => work.id) : []);
  const lead = issue ? synopsisHook(synopses.data?.get(issue.cover.work.id), 260) : null;
  useDocumentMetadata(
    formatDocumentTitle(`Le Kiosque, nº ${number}`),
    'Wave Hebdo : chaque lundi, un nouveau numéro et six histoires à ouvrir, une par émotion.',
  );

  const share = async () => {
    const result = await shareLink(`Wave Hebdo nº ${number}`, `${window.location.origin}/kiosque?n=${number}`);
    if (result === 'copied') toast({ title: 'Lien copié', description: `Le numéro ${number} est prêt à être partagé.` });
    if (result === 'failed') toast({ variant: 'destructive', title: 'Copie impossible', description: 'Copie l’adresse de cette page depuis ton navigateur.' });
  };

  return (
    <div className="min-h-screen bg-[var(--mw-background)] text-white">
      <Header />
      <main className="mw-kiosk">
        {!issue ? (
          <section className="mw-kiosk-empty" role="status" aria-busy={catalog.isPending}>
            <h1 className="font-editorial">Le Kiosque</h1>
            <p>{catalog.isPending ? 'Le numéro sort de l’imprimerie…' : catalog.isError ? 'Le kiosque n’a pas pu ouvrir.' : 'Ce numéro n’a pas encore d’histoires.'}</p>
            {catalog.isError && <button type="button" onClick={() => void catalog.refetch()}>Réessayer</button>}
          </section>
        ) : <>
          <section className="mw-kiosk-front" style={{ '--pulp': issue.mood.paper } as CSSProperties} aria-labelledby="kiosk-title">
            <InkBackdrop mood={issue.mood.key} focus={{ x: 0.72, y: 0.5 }} layoutKey={issue.number} />
            <div className="mw-kiosk-inner mw-kiosk-spread">
              <div className="mw-kiosk-edito" data-quiet>
                <p className="mw-kiosk-tag">{number === current ? 'En kiosque maintenant' : 'Ancien numéro'}</p>
                <h1 id="kiosk-title" className="font-editorial">Wave Hebdo n° {issue.number}</h1>
                <p className="mw-kiosk-date">{issueDateLabel(issue.start)} · nouveau numéro chaque lundi</p>
                <h2><span>À la une</span>{issue.cover.work.title}</h2>
                {lead && <p className="mw-kiosk-lead" lang={lead.lang || undefined}>{lead.text}{lead.lang === 'en' && <span lang="fr"> (synopsis en anglais)</span>}</p>}
                <div className="mw-kiosk-actions">
                  <Link to={`/manga/${issue.cover.work.id}?read=1`} className="mw-kiosk-read"><BookOpen size={18} aria-hidden="true" /> Lire la une</Link>
                  <button type="button" onClick={() => void share()}><Share2 size={18} aria-hidden="true" /> Partager ce numéro</button>
                </div>
              </div>
              <Link to={`/manga/${issue.cover.work.id}`} className="mw-kiosk-cover" aria-label={`Voir la fiche de ${issue.cover.work.title}`}>
                <MagazineCover key={issue.number} issue={issue} priority />
              </Link>
            </div>
          </section>

          <section className="mw-kiosk-inner mw-kiosk-stories" aria-labelledby="stories-title">
            <h2 id="stories-title" className="font-editorial">Au sommaire</h2>
            <ul className="mw-stories">
              {issue.stories.map((story) => <Story key={story.work.id} story={story} description={synopses.data?.get(story.work.id)} />)}
            </ul>
          </section>

          <Lexicon />

          {backIssues.length > 0 && <section className="mw-kiosk-inner mw-kiosk-back" aria-labelledby="back-title">
            <h2 id="back-title" className="font-editorial">{number === current ? 'Anciens numéros' : 'Les autres numéros'}</h2>
            <ul className="mw-rack">
              {backIssues.map((other) => <li key={other.number}>
                <Link to={other.number === current ? '/kiosque' : `/kiosque?n=${other.number}`} onClick={() => window.scrollTo({ top: 0 })}>
                  <MagazineCover issue={other} />
                  <span>Nº {other.number}{other.number === current ? ', cette semaine' : ''}</span>
                </Link>
              </li>)}
            </ul>
          </section>}
        </>}
      </main>
      <Footer />
    </div>
  );
};

export default Kiosque;
