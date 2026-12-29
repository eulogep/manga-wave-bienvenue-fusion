import { lazy, Suspense, useEffect, useRef } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { AppErrorBoundary } from "@/components/AppErrorBoundary";
import { AuthProvider } from "@/hooks/useAuth";
import { CommandSearchProvider, useCommandSearch } from "@/hooks/useCommandSearch";
import Index from "./pages/Index";
import ReadingDock from "@/components/ReadingDock";
import AmbientBackground from "@/components/motion/AmbientBackground";

const CommandSearchDialog = lazy(() => import("@/components/CommandSearchDialog").then((module) => ({ default: module.CommandSearchDialog })));
const Auth = lazy(() => import("./pages/Auth"));
const Search = lazy(() => import("./pages/Search"));
const MangaDetail = lazy(() => import("./pages/MangaDetail"));
const History = lazy(() => import("./pages/History"));
const Library = lazy(() => import("./pages/Library"));
const Trending = lazy(() => import("./pages/Trending"));
const Ranking = lazy(() => import("./pages/Ranking"));
const Random = lazy(() => import("./pages/Random"));
const Collections = lazy(() => import("./pages/Collections"));
const Collection = lazy(() => import("./pages/Collection"));
const Stats = lazy(() => import("./pages/Stats"));
const ForYou = lazy(() => import("./pages/ForYou"));
const Calendar = lazy(() => import("./pages/Calendar"));
const Clubs = lazy(() => import("./pages/Clubs"));
const Quests = lazy(() => import("./pages/Quests"));
const Espace = lazy(() => import("./pages/Espace"));
const Jouer = lazy(() => import("./pages/Jouer"));
const Idees = lazy(() => import("./pages/Idees"));
const Sources = lazy(() => import("./pages/Sources"));
const Kiosque = lazy(() => import("./pages/Kiosque"));
const Mur = lazy(() => import("./pages/Mur"));
const NouvelAn = lazy(() => import("./pages/NouvelAn"));
const Reader = lazy(() => import("./pages/Reader"));
const NotFound = lazy(() => import("./pages/NotFound"));

const queryClient = new QueryClient();


const RouteLoading = () => (
  <main className="flex min-h-[60vh] items-center justify-center bg-[var(--mw-background)] px-6 text-[var(--mw-text-primary)]">
    <p role="status" className="text-sm text-[var(--mw-text-secondary)]">Chargement de Manga Wave…</p>
  </main>
);

// Fades each page in on navigation. The wrapper is never re-keyed, so pages
// keep their state (the reader stays mounted between chapters); the fade is
// played with the Web Animations API, skipped between two reader pages, on
// the first load and for visitors who ask for reduced motion.
const RouteFade = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation();
  const ref = useRef<HTMLDivElement>(null);
  const previous = useRef(pathname);
  useEffect(() => {
    const from = previous.current;
    previous.current = pathname;
    if (from === pathname) return;
    if (from.startsWith("/read/") && pathname.startsWith("/read/")) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    ref.current?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: "ease-out" });
  }, [pathname]);
  return <div ref={ref} className="relative z-10">{children}</div>;
};

const DeferredCommandSearchDialog = () => {
  const { isOpen } = useCommandSearch();
  if (!isOpen) return null;
  return <Suspense fallback={null}><CommandSearchDialog /></Suspense>;
};

const App = () => (
  <AppErrorBoundary>
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <AmbientBackground />
          <CommandSearchProvider>
            <DeferredCommandSearchDialog />
            <Suspense fallback={<RouteLoading />}>
              <RouteFade>
              <Routes>
                <Route path="/" element={<Index />} />
                <Route path="/auth" element={<Auth />} />
                <Route path="/search" element={<Search />} />
                <Route path="/manga/:id" element={<MangaDetail />} />
                <Route path="/read/:source/:mangaId/:chapterId" element={<Reader />} />
                <Route path="/history" element={<History />} />
                <Route path="/stats" element={<Stats />} />
                <Route path="/pour-toi" element={<ForYou />} />
                <Route path="/calendar" element={<Calendar />} />
                <Route path="/clubs" element={<Clubs />} />
                <Route path="/quests" element={<Quests />} />
                <Route path="/espace" element={<Espace />} />
                <Route path="/jouer" element={<Jouer />} />
                <Route path="/idees" element={<Idees />} />
                <Route path="/sources" element={<Sources />} />
                <Route path="/kiosque" element={<Kiosque />} />
                <Route path="/mur" element={<Mur />} />
                <Route path="/2027" element={<NouvelAn />} />
                <Route path="/library" element={<Library />} />
                <Route path="/trending" element={<Trending />} />
                <Route path="/ranking" element={<Ranking />} />
                <Route path="/random" element={<Random />} />
                <Route path="/collections" element={<Collections />} />
                <Route path="/collections/:slug" element={<Collection />} />
                {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                <Route path="*" element={<NotFound />} />
              </Routes>
              </RouteFade>
            </Suspense>
            <ReadingDock />
          </CommandSearchProvider>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
  </AppErrorBoundary>
);

export default App;
