import Header from '@/components/Header';
import HeroSection from '@/components/HeroSection';
import ContinueReadingSection from '@/components/ContinueReadingSection';
import OriginMangaSection from '@/components/OriginMangaSection';
import FeaturedSection from '@/components/FeaturedSection';
import CategoriesSection from '@/components/CategoriesSection';
import Footer from '@/components/Footer';
import HomeCatalogSections from '@/components/HomeCatalogSections';
import HomeCollectionsSection from '@/components/HomeCollectionsSection';
import ReleaseCalendarSection from '@/components/ReleaseCalendarSection';
import { useAuth } from '@/hooks/useAuth';

const Index = () => {
  const { user, loading } = useAuth();

  return (
    <div className="min-h-screen bg-[var(--mw-background)] text-white">
      <Header />
      <main>
        {loading ? (
          // Full viewport height: a shorter placeholder put the footer on screen, then the real
          // sections pushed it away (0.36 CLS on slow connections).
          <section className="flex min-h-[100dvh] items-center justify-center bg-[#06101a] text-sm text-[var(--mw-text-secondary)]" aria-live="polite">
            Préparation de Manga Wave…
          </section>
        ) : user ? (
          <>
            <ContinueReadingSection />
            <HeroSection />
            <HomeCatalogSections mode="personalized" />
            <ReleaseCalendarSection />
            <HomeCollectionsSection />
          </>
        ) : (
          <>
            <HeroSection />
            <OriginMangaSection />
            <HomeCatalogSections mode="anonymous" />
            <ReleaseCalendarSection />
            <FeaturedSection />
            <HomeCollectionsSection />
            <CategoriesSection />
          </>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default Index;
