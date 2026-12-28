import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { BellOff, BellRing, CalendarPlus, RotateCcw, Share2 } from 'lucide-react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import Plate from '@/components/season/Plate';
import { formatDocumentTitle } from '@/domain/documentMetadata';
import { calendarReminder, countdownAt, NEW_YEAR, STRIKES } from '@/domain/newYear';
import { useAmbientMotion } from '@/hooks/useAmbientMotion';
import { useDocumentMetadata } from '@/hooks/useDocumentMetadata';
import { useToast } from '@/hooks/use-toast';
import { BellSound } from '@/lib/bellSound';
import { everySecond, isPreview, seasonNow, syncSeasonClock, useSeasonNow } from '@/lib/seasonClock';
import { saveFile, shareLink } from '@/lib/share';
import './NouvelAn.css';

const FirstPanel = lazy(() => import('@/components/season/FirstPanel'));
const REPLAY = 12_000;

/** What happens next, in the reader's own terms. Times are Paris times. */
const STEPS: { at: number; time: string; text: string }[] = [
  { at: NEW_YEAR.turns - 86_400_000, time: '31 décembre, 0 h', text: 'La case des jours disparaît.' },
  { at: NEW_YEAR.turns - 3_600_000, time: '23 h', text: 'Celle des heures disparaît aussi.' },
  { at: NEW_YEAR.turns - STRIKES * 1000, time: '23 h 58 min 12 s', text: 'Il n’en reste qu’une. Elle compte les 108 coups de cloche qui ferment l’année dans les temples japonais.' },
  { at: NEW_YEAR.turns, time: 'Minuit', text: 'La page se tourne. Sur la suivante, c’est toi qui tiens la plume.' },
];

/** Midnight in Paris on the reader's own clock, when that is another hour. */
function localMidnight(): string | null {
  const show = (timeZone?: string) => new Intl.DateTimeFormat('fr-FR', { weekday: 'long', hour: 'numeric', minute: '2-digit', timeZone }).format(NEW_YEAR.turns);
  return show() === show('Europe/Paris') ? null : show();
}

const NouvelAn = () => {
  const { toast } = useToast();
  const { moving } = useAmbientMotion();
  // Watching midnight again runs the same page on a clock of its own.
  const [replay, setReplay] = useState<number | null>(null);
  const clock = useCallback(() => (replay === null ? seasonNow() : NEW_YEAR.turns - REPLAY + Date.now() - replay), [replay]);
  const now = useSeasonNow(everySecond, clock);
  const open = now >= NEW_YEAR.turns;
  const { total } = countdownAt(now);
  const [bell, setBell] = useState<BellSound | null>(null);
  const heard = useRef(total);
  const local = localMidnight();

  useDocumentMetadata(
    formatDocumentTitle(open ? 'La première case de 2027' : 'La dernière case de 2026'),
    'Un compte à rebours en planche de manga : chaque unité de temps a sa case, et la perd quand elle s’épuise. À minuit, la page se tourne.',
  );

  useEffect(() => { void syncSeasonClock(); }, []);
  useEffect(() => () => bell?.close(), [bell]);

  // 107 strikes before midnight, the last one on it.
  useEffect(() => {
    const before = heard.current;
    heard.current = total;
    if (bell && total === before - 1 && total < STRIKES) bell.strike(total === 0);
  }, [total, bell]);

  const share = async () => {
    const result = await shareLink(open ? 'La première case de 2027' : 'La dernière case de 2026', `${window.location.origin}/2027`);
    if (result === 'copied') toast({ title: 'Lien copié' });
    if (result === 'failed') toast({ title: 'Impossible de copier le lien', variant: 'destructive' });
  };
  const remind = () => saveFile(new Blob([calendarReminder(`${window.location.origin}/2027`, Date.now())], { type: 'text/calendar' }), 'derniere-case-2026.ics');
  const watchAgain = () => { heard.current = Infinity; setReplay(Date.now()); window.scrollTo({ top: 0, behavior: moving ? 'smooth' : 'auto' }); };

  return (
    <div className="min-h-screen bg-transparent text-white">
      <Header />
      <main>
        <div className="mw-year-plate">
          <Plate shape="page" clock={clock}>
            <div className="mw-year-card" data-last={!open && total <= STRIKES}>
              {isPreview && <em>Aperçu</em>}
              <h1>{open ? 'La première case' : 'La dernière case'}</h1>
              <p>{open ? 'La page est tournée. Bonne année 2027.' : '2026 se ferme jeudi soir à minuit, heure de Paris.'}</p>
            </div>
            {open && <a className="mw-year-cta" href="#premiere-case">Prendre la plume</a>}
          </Plate>
          <p className="sr-only" role="status">{open ? 'La page est tournée. Bonne année 2027.' : ''}</p>
        </div>

        {open ? (
          <Suspense fallback={<div className="min-h-[800px]" />}><FirstPanel /></Suspense>
        ) : (
          <section className="mw-year-story" aria-labelledby="season-story">
            <div>
              <h2 id="season-story">Chaque case se dessine à son rythme</h2>
              <p>Une vague par minute, un mouton par heure, une cloche par jour. Quand une unité est épuisée, elle perd sa case.</p>
              {local && <p>Chez toi, il sera {local}.</p>}
            </div>
            <ol>
              {STEPS.map((step) => <li key={step.time} data-done={now >= step.at}><strong>{step.time}</strong><span>{step.text}</span></li>)}
            </ol>
          </section>
        )}

        <div className="mw-year-actions">
          {!open && <button type="button" onClick={remind}><CalendarPlus size={18} aria-hidden="true" />Ajouter à mon agenda</button>}
          {!open && (
            <button type="button" aria-pressed={bell !== null} onClick={() => { if (bell) setBell(null); else { const sound = new BellSound(); sound.strike(); setBell(sound); } }}>
              {bell ? <BellRing size={18} aria-hidden="true" /> : <BellOff size={18} aria-hidden="true" />}{bell ? 'Cloche activée' : 'Activer la cloche'}
            </button>
          )}
          {open && <button type="button" onClick={watchAgain}><RotateCcw size={18} aria-hidden="true" />Revoir minuit</button>}
          <button type="button" onClick={() => void share()}><Share2 size={18} aria-hidden="true" />Partager la page</button>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default NouvelAn;
