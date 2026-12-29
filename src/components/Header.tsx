import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Search, Menu, User, BookMarked, BarChart3, LogOut, X, Compass, Dices, Home, Layers, Library, Sparkles, TrendingUp, Activity, Ticket, CalendarDays, Users, SlidersHorizontal, Trophy, Newspaper, Images, Medal, ChevronDown, Gamepad2, Lightbulb, Blocks } from 'lucide-react';
import { BrandMark, BrandName } from '@/components/BrandMark';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useCommandSearch } from '@/hooks/useCommandSearch';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { NotificationCenter } from '@/components/NotificationCenter';
import { SourceHealthDialog } from '@/components/SourceHealthDialog';
import { InviteAdminDialog } from '@/components/InviteAdminDialog';
import Obi from '@/components/season/Obi';
import { PaperGarland } from '@/components/motion/ChristmasPaper';
import { UserPreferencesDialog } from '@/components/UserPreferencesDialog';

const navLinks = [
  { label: 'Accueil', to: '/', icon: Home },
  { label: 'Kiosque', to: '/kiosque', icon: Newspaper },
  { label: 'Mon mur', to: '/mur', icon: Images },
  { label: 'Mangas', to: '/search', icon: Compass },
  { label: 'Jouer', to: '/jouer', icon: Gamepad2, badge: 'Nouv.' },
  { label: 'Clubs', to: '/clubs', icon: Users },
];
/** Other ways into the catalogue: behind "Explorer" on wide screens, listed in full in the mobile menu. */
const exploreLinks = [
  { label: 'Pour toi', to: '/pour-toi', icon: Sparkles },
  { label: 'Calendrier', to: '/calendar', icon: CalendarDays },
  { label: 'Collections', to: '/collections', icon: Layers },
  { label: 'Extensions FR', to: '/sources', icon: Blocks },
  { label: 'Boîte à idées', to: '/idees', icon: Lightbulb },
  { label: 'Tendances', to: '/trending', icon: TrendingUp },
  { label: 'Classement', to: '/ranking', icon: Medal },
  { label: 'Page surprise', to: '/random', icon: Dices },
];

const Header = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [sourceHealthOpen, setSourceHealthOpen] = useState(false);
  const [inviteAdminOpen, setInviteAdminOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const { user, memberRole, signOut } = useAuth();
  const { openWithQuery, shortcutLabel, isOpen } = useCommandSearch();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close mobile menu on route change
  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [location.pathname]);

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const handleOpenSearch = () => {
    openWithQuery();
  };

  const isActive = (to: string) => {
    if (to === '/') return location.pathname === '/';
    return location.pathname.startsWith(to.split('?')[0]);
  };

  return (
    <>
      {/* ── HEADER ── */}
      <header
        className={`sticky top-0 z-50 transition-all duration-300 ${
          isScrolled
            ? 'border-b border-[var(--mw-border)] bg-[#131216]'
            : 'border-b border-[var(--mw-border)]/70 bg-[#131216]'
        }`}
      >
        <div className="container mx-auto section-padding">
          <div className="flex h-[72px] items-center justify-between gap-2 sm:gap-4">

            {/* ── Logo ── */}
            <button
              className="flex items-center gap-2.5 cursor-pointer group shrink-0"
              onClick={() => navigate('/')}
              aria-label="Manga Wave — Retour à l'accueil"
            >
              <BrandMark />
              <BrandName />
            </button>

            {/* ── Desktop Nav ── */}
            <nav className="hidden xl:flex items-center gap-1" aria-label="Navigation principale">
              {navLinks.map(({ label, to, icon: Icon, badge }) => (
                <Link
                  key={to}
                  to={to}
                  className={`nav-link relative flex min-h-11 items-center gap-1.5 whitespace-nowrap px-2 py-2 text-[15px] font-bold transition-colors min-[1700px]:px-4 ${
                    isActive(to)
                      ? 'text-white after:absolute after:inset-x-2 min-[1700px]:after:inset-x-4 after:bottom-0 after:h-[3px] after:bg-[var(--mw-accent-coral)]'
                      : 'text-[var(--mw-text-secondary)] hover:text-white'
                  }`}
                >
                  <Icon className="hidden h-3.5 w-3.5 opacity-70 min-[1700px]:block" aria-hidden="true" />
                  {label}
                  {badge && (
                    <span className="rounded-sm bg-[var(--mw-accent-coral)] px-1.5 py-0.5 text-[9px] font-extrabold uppercase leading-none text-[#131216]">
                      {badge}
                    </span>
                  )}
                </Link>
              ))}
              <DropdownMenu>
                <DropdownMenuTrigger className={`nav-link relative flex min-h-11 items-center gap-1 whitespace-nowrap px-2 py-2 text-[15px] font-bold transition-colors min-[1700px]:px-4 ${
                  exploreLinks.some(({ to }) => isActive(to))
                    ? 'text-white after:absolute after:inset-x-2 min-[1700px]:after:inset-x-4 after:bottom-0 after:h-[3px] after:bg-[var(--mw-accent-coral)]'
                    : 'text-[var(--mw-text-secondary)] hover:text-white'
                }`}>
                  Explorer <ChevronDown className="h-4 w-4" aria-hidden="true" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-52 rounded-sm border-[var(--mw-border)] bg-[var(--mw-surface)] p-1">
                  {exploreLinks.map(({ label, to, icon: Icon }) => (
                    <DropdownMenuItem key={to} asChild>
                      <Link to={to} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-sm px-3 text-[15px] font-bold text-white/80 focus:bg-white/[0.08] focus:text-white">
                        <Icon className="h-4 w-4" aria-hidden="true" /> {label}
                      </Link>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              {user && (
                <Link
                  to="/espace"
                  className={`nav-link relative flex min-h-11 items-center gap-1.5 whitespace-nowrap px-2 py-2 text-[15px] font-bold transition-colors min-[1700px]:px-4 ${
                    isActive('/espace')
                      ? 'text-white after:absolute after:inset-x-2 min-[1700px]:after:inset-x-4 after:bottom-0 after:h-[3px] after:bg-[var(--mw-accent-coral)]'
                      : 'text-[var(--mw-text-secondary)] hover:text-white'
                  }`}
                >
                  <User className="hidden h-3.5 w-3.5 opacity-70 min-[1700px]:block" aria-hidden="true" />
                  Mon espace
                </Link>
              )}
            </nav>

            {/* ── Right Actions ── */}
            <div className="flex items-center gap-1 sm:gap-2">

              {/* Command Search Trigger */}
              <button
                type="button"
                onClick={handleOpenSearch}
                className="group flex h-9 items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.05] px-2.5 text-xs text-white/60 transition-all hover:border-[var(--mw-accent-coral)]/50 hover:bg-white/[0.08] hover:text-white sm:w-48 lg:w-56"
                aria-label={`Recherche rapide (${shortcutLabel})`}
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                data-testid="header-command-search-button"
              >
                <Search className="h-4 w-4 shrink-0 opacity-70 transition-opacity group-hover:opacity-100" />
                <span className="hidden sm:inline-block flex-1 text-left truncate text-white/60 group-hover:text-white/70">
                  Rechercher un manga...
                </span>
                <kbd className="hidden sm:inline-flex items-center rounded bg-white/[0.08] border border-white/[0.12] px-1.5 py-0.5 text-xs font-mono tracking-tight text-white/60 group-hover:text-white">
                  {shortcutLabel}
                </kbd>
              </button>

              {user && (
                <Link
                  to="/quests"
                  aria-label="Quêtes et défis de lecture"
                  title="Quêtes & défis"
                  className={`flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
                    isActive('/quests')
                      ? 'border-[var(--mw-accent-coral)] bg-[var(--mw-accent-coral)]/20 text-white'
                      : 'border-white/[0.12] bg-white/[0.04] text-white/70 hover:border-[var(--mw-accent-coral)]/50 hover:text-white'
                  }`}
                >
                  <Trophy className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}

              {user && <NotificationCenter />}

              {/* User */}
              {user ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      className="flex h-10 w-10 items-center justify-center border border-[var(--mw-accent-coral)] bg-[var(--mw-accent-coral)]/10 text-sm font-bold text-white transition-colors hover:bg-[var(--mw-accent-coral)]/20"
                      aria-label="Mon compte"
                    >
                      {user.email?.charAt(0).toUpperCase() ?? <User className="h-4 w-4" />}
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    className="w-52 bg-[#1d1b21] border-white/[0.08] shadow-[0_16px_48px_-8px_rgba(0,0,0,0.6)] rounded-xl p-1"
                  >
                    <div className="px-3 py-2 mb-1">
                      <p className="text-xs text-white/60 truncate">{user.email}</p>
                    </div>
                    <DropdownMenuSeparator className="bg-white/[0.06]" />
                    <DropdownMenuItem
                      onClick={() => navigate('/espace')}
                      className="flex items-center gap-2 text-white/80 hover:text-white hover:bg-white/[0.06] rounded-lg px-3 py-2 cursor-pointer transition-colors"
                    >
                      <User className="h-4 w-4" />
                      Mon espace
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => navigate('/library')}
                      className="flex items-center gap-2 text-white/80 hover:text-white hover:bg-white/[0.06] rounded-lg px-3 py-2 cursor-pointer transition-colors"
                    >
                      <BookMarked className="h-4 w-4" />
                      Ma bibliothèque
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => navigate('/stats')}
                      className="flex items-center gap-2 text-white/80 hover:text-white hover:bg-white/[0.06] rounded-lg px-3 py-2 cursor-pointer transition-colors"
                    >
                      <BarChart3 className="h-4 w-4" />
                      Mes statistiques
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => navigate('/calendar')}
                      className="flex items-center gap-2 text-white/80 hover:text-white hover:bg-white/[0.06] rounded-lg px-3 py-2 cursor-pointer transition-colors"
                    >
                      <CalendarDays className="h-4 w-4" />
                      Calendrier sorties
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => navigate('/clubs')}
                      className="flex items-center gap-2 text-white/80 hover:text-white hover:bg-white/[0.06] rounded-lg px-3 py-2 cursor-pointer transition-colors"
                    >
                      <Users className="h-4 w-4" />
                      Clubs de lecture
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => setPrefsOpen(true)}
                      className="flex items-center gap-2 text-white/80 hover:text-white hover:bg-white/[0.06] rounded-lg px-3 py-2 cursor-pointer transition-colors"
                    >
                      <SlidersHorizontal className="h-4 w-4" />
                      Mes préférences
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => setSourceHealthOpen(true)}
                      className="flex items-center gap-2 text-white/80 hover:text-white hover:bg-white/[0.06] rounded-lg px-3 py-2 cursor-pointer transition-colors"
                    >
                      <Activity className="h-4 w-4" />
                      État des sources
                    </DropdownMenuItem>
                    {memberRole === 'admin' && (
                      <DropdownMenuItem
                        onClick={() => setInviteAdminOpen(true)}
                        className="flex items-center gap-2 text-white/80 hover:text-white hover:bg-white/[0.06] rounded-lg px-3 py-2 cursor-pointer transition-colors"
                      >
                        <Ticket className="h-4 w-4" />
                        Invitations amis
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator className="bg-white/[0.06]" />
                    <DropdownMenuItem
                      onClick={handleSignOut}
                      className="flex items-center gap-2 text-manga-pink/80 hover:text-manga-pink hover:bg-manga-pink/[0.06] rounded-lg px-3 py-2 cursor-pointer transition-colors"
                    >
                      <LogOut className="h-4 w-4" />
                      Se déconnecter
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate('/auth')}
                  className="h-10 border border-[var(--mw-border)] px-2 sm:px-4 text-sm font-bold text-white hover:border-[var(--mw-accent-coral)] hover:bg-transparent hover:text-white"
                  aria-label="Se connecter"
                >
                  Connexion
                </Button>
              )}

              {/* Mobile Menu Trigger */}
              <Button
                variant="ghost"
                size="icon"
                className="xl:hidden h-9 w-9 rounded-full text-white/60 hover:text-white hover:bg-white/[0.06] transition-all"
                onClick={() => setIsMobileMenuOpen(true)}
                aria-label="Ouvrir le menu"
              >
                <Menu className="h-4.5 w-4.5" />
              </Button>
            </div>
          </div>
        </div>
        {!isScrolled && <PaperGarland />}
      </header>
      <Obi />

      {/* ── Mobile Drawer ── */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-[60] xl:hidden">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setIsMobileMenuOpen(false)}
          />
          {/* Drawer */}
          <nav
            className="absolute bottom-0 right-0 top-0 flex w-72 animate-slide-in-right flex-col gap-6 overflow-y-auto border-l border-[var(--mw-border)] bg-[var(--mw-surface)] p-6 shadow-2xl"
            aria-label="Menu mobile"
          >
            <div className="flex items-center justify-between">
              <span className="font-outfit font-bold text-lg text-white">Menu</span>
              <button
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-1.5 rounded-full text-white/60 hover:text-white hover:bg-white/[0.06] transition-colors"
                aria-label="Fermer le menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  openWithQuery();
                }}
                className="flex items-center justify-between px-4 py-3 rounded-xl font-medium text-white/80 bg-white/[0.05] border border-white/[0.08] hover:bg-white/[0.08] transition-all mb-1 text-left"
                aria-label="Ouvrir la recherche rapide"
              >
                <span className="flex items-center gap-3">
                  <Search className="h-4.5 w-4.5 text-[var(--mw-accent-coral)]" />
                  <span>Recherche rapide</span>
                </span>
                <kbd className="font-mono text-[11px] bg-white/[0.08] px-2 py-0.5 rounded text-white/60">
                  {shortcutLabel}
                </kbd>
              </button>
              {[...navLinks, ...exploreLinks].map(({ label, to, icon: Icon }) => (
                <Link
                  key={to}
                  to={to}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl font-medium transition-all duration-200 ${
                    isActive(to)
                      ? 'bg-manga-coral/15 text-white border border-manga-coral/25'
                      : 'text-white/60 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  <Icon className="h-4.5 w-4.5" />
                  {label}
                </Link>
              ))}
              {user && (
                <>
                  <Link
                    to="/espace"
                    className="flex items-center gap-3 px-4 py-3 rounded-xl font-medium text-white/60 hover:text-white hover:bg-white/[0.05] transition-all"
                  >
                    <User className="h-4.5 w-4.5" />
                    Mon espace
                  </Link>
                  <Link
                    to="/library"
                    className="flex items-center gap-3 px-4 py-3 rounded-xl font-medium text-white/60 hover:text-white hover:bg-white/[0.05] transition-all"
                  >
                    <Library className="h-4.5 w-4.5" />
                    Bibliothèque
                  </Link>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  setSourceHealthOpen(true);
                }}
                className="flex items-center gap-3 px-4 py-3 rounded-xl font-medium text-white/60 hover:text-white hover:bg-white/[0.05] transition-all text-left"
              >
                <Activity className="h-4.5 w-4.5" />
                État des sources
              </button>
              {memberRole === 'admin' && (
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    setInviteAdminOpen(true);
                  }}
                  className="flex items-center gap-3 px-4 py-3 rounded-xl font-medium text-white/60 hover:text-white hover:bg-white/[0.05] transition-all text-left"
                >
                  <Ticket className="h-4.5 w-4.5" />
                  Invitations amis
                </button>
              )}
            </div>

            <div className="mt-auto pt-6 border-t border-white/[0.06]">
              {user ? (
                <button
                  onClick={handleSignOut}
                  className="flex items-center gap-3 w-full px-4 py-3 rounded-xl text-manga-pink/80 hover:text-manga-pink hover:bg-manga-pink/[0.06] font-medium transition-all"
                >
                  <LogOut className="h-4.5 w-4.5" />
                  Se déconnecter
                </button>
              ) : (
                <Button
                  className="w-full btn-gradient rounded-xl font-semibold"
                  onClick={() => { setIsMobileMenuOpen(false); navigate('/auth'); }}
                >
                  Se connecter
                </Button>
              )}
            </div>
          </nav>
        </div>
      )}

      <SourceHealthDialog open={sourceHealthOpen} onOpenChange={setSourceHealthOpen} />
      <UserPreferencesDialog open={prefsOpen} onOpenChange={setPrefsOpen} />
      {memberRole === 'admin' && (
        <InviteAdminDialog open={inviteAdminOpen} onOpenChange={setInviteAdminOpen} />
      )}
    </>
  );
};

export default Header;
