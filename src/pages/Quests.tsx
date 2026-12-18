import { Link } from 'react-router-dom';
import { Trophy } from 'lucide-react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { ReadingQuestsCard } from '@/components/stats/ReadingQuestsCard';
import { useAuth } from '@/hooks/useAuth';
import { useReadingStats } from '@/hooks/useReadingStats';
import { useManga } from '@/hooks/useManga';
import { useChapterBookmarks } from '@/hooks/useChapterBookmarks';
import { useDocumentMetadata } from '@/hooks/useDocumentMetadata';
import { formatDocumentTitle } from '@/domain/documentMetadata';

const Quests = () => {
  useDocumentMetadata(formatDocumentTitle('Quêtes & défis'));
  const { user } = useAuth();
  const { stats } = useReadingStats();
  const { favorites } = useManga();
  const { allBookmarks } = useChapterBookmarks();

  return (
    <div className="min-h-screen flex flex-col bg-[#080c14] text-white">
      <Header />
      <main className="flex-1 section-padding py-10 md:py-14">
        <div className="container mx-auto space-y-8">
          <section>
            <p className="text-manga-electric font-semibold tracking-widest text-xs mb-2">PROGRESSION LECTEUR</p>
            <h1 className="font-editorial text-3xl md:text-5xl uppercase">
              Quêtes & <span className="text-[var(--mw-accent-coral)]">défis</span>
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-white/60">
              Des objectifs hebdomadaires et jalons de lecture calculés uniquement sur ton activité réelle.
            </p>
          </section>

          {!user ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-10 text-center">
              <Trophy className="mx-auto mb-3 h-10 w-10 text-[var(--mw-accent-coral)]" />
              <h2 className="text-xl font-bold">Débloque tes quêtes de lecture</h2>
              <p className="mt-2 text-sm text-white/60">Connecte-toi pour suivre tes séries de jours, chapitres hebdomadaires et rangs.</p>
              <Button asChild className="btn-gradient mt-5 rounded-full px-6">
                <Link to="/auth?redirect=/quests">Se connecter</Link>
              </Button>
            </div>
          ) : (
            <ReadingQuestsCard
              progress={{
                chaptersThisWeek: stats?.chaptersThisWeek ?? 0,
                currentStreak: stats?.currentStreak ?? 0,
                seriesCount: stats?.seriesCount ?? 0,
                finishedChapters: stats?.finishedChapters ?? 0,
                favoritesCount: favorites.length,
                bookmarksCount: allBookmarks.length,
              }}
            />
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Quests;
