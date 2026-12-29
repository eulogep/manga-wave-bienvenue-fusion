import { useState } from 'react';
import { Activity, ArrowRight, Pause, Snowflake, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandMark, BrandName } from '@/components/BrandMark';
import { SourceHealthDialog } from '@/components/SourceHealthDialog';
import { useAmbientMotion, useAmbientTheme } from '@/hooks/useAmbientMotion';

const columns = [
  {
    title: 'Découvrir',
    links: [
      { label: 'Le Kiosque', to: '/kiosque' },
      { label: 'Catalogue', to: '/search' },
      { label: 'Extensions FR', to: '/sources' },
      { label: 'Collections', to: '/collections' },
      { label: 'Jouer', to: '/jouer' },
      { label: 'Nouveautés', to: '/search?sort=latest' },
    ],
  },
  {
    title: 'Genres',
    links: [
      { label: 'Action', to: '/search?genre=Action' },
      { label: 'Romance', to: '/search?genre=Romance' },
      { label: 'Fantasy', to: '/search?genre=Fantasy' },
    ],
  },
  {
    title: 'Votre espace',
    links: [
      { label: 'Mon espace', to: '/espace' },
      { label: 'Ma bibliothèque', to: '/library' },
      { label: 'Mon mur', to: '/mur' },
      { label: 'Boîte à idées', to: '/idees' },
      { label: 'Connexion', to: '/auth' },
    ],
  },
];

const AMBIENCE = { christmas: 'Ambiance : Noël', 'new-year': 'Ambiance : Nouvel An', default: 'Ambiance : Classique' } as const;

const Footer = () => {
  const [healthOpen, setHealthOpen] = useState(false);
  const { moving, reduced, toggle } = useAmbientMotion();
  const { theme, snowing, toggleTheme } = useAmbientTheme();

  return (
    <footer className="border-t border-[var(--mw-border)] bg-[#0c0b0e]">
      <div className="container mx-auto section-padding">
        <div className="grid gap-10 py-14 md:grid-cols-[1.35fr_2fr] lg:gap-20">
          <div>
            <Link to="/" className="inline-flex items-center gap-3" aria-label="Manga Wave, accueil">
              <BrandMark size={44} />
              <BrandName />
            </Link>
            <p className="mt-5 max-w-md text-sm leading-7 text-[var(--mw-text-secondary)]">Mangas, manhwas et manhuas réunis au même endroit. Ta page est gardée, même quand la source change.</p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setHealthOpen(true)}
                className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-white/60 transition-colors hover:border-[var(--mw-accent-coral)]/40 hover:text-white"
              >
                <Activity className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                État des sources FR/EN
              </button>
              {!reduced ? (
                <button
                  type="button"
                  onClick={toggle}
                  aria-pressed={moving}
                  data-testid="ambient-motion-toggle"
                  className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-white/60 transition-colors hover:border-[var(--mw-accent-coral)]/40 hover:text-white"
                >
                  {moving ? (
                    <Sparkles className="h-3.5 w-3.5 text-[var(--mw-accent-coral)]" aria-hidden="true" />
                  ) : (
                    <Pause className="h-3.5 w-3.5 text-white/50" aria-hidden="true" />
                  )}
                  {moving ? 'Fond animé : Activé' : 'Fond animé : Pause'}
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.02] px-3 py-1.5 text-xs text-white/50">
                  Animations réduites (système)
                </span>
              )}
              <button
                type="button"
                onClick={toggleTheme}
                aria-pressed={theme !== 'default'}
                data-testid="ambient-theme-toggle"
                className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-white/60 transition-colors hover:border-sky-300/40 hover:text-white"
              >
                {snowing ? (
                  <Snowflake className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-white/50" aria-hidden="true" />
                )}
                {AMBIENCE[theme]}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {columns.map((column) => (
              <div key={column.title}>
                <p className="mb-4 text-xs font-bold text-[var(--mw-accent-coral)]">{column.title}</p>
                <ul className="space-y-3">
                  {column.links.map((link) => <li key={link.label}><Link to={link.to} className="group inline-flex items-center gap-1.5 text-sm text-[var(--mw-text-secondary)] transition-colors hover:text-white"><ArrowRight className="h-3 w-3 -translate-x-1 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />{link.label}</Link></li>)}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-[var(--mw-border)] py-6 text-sm text-white/60 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Manga Wave</p>
          <p>Les contenus appartiennent à leurs ayants droit.</p>
        </div>
      </div>

      <SourceHealthDialog open={healthOpen} onOpenChange={setHealthOpen} />
    </footer>
  );
};

export default Footer;
