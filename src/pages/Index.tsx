import { lazy, Suspense } from 'react';
import Header from '@/components/Header';
import HeroSection from '@/components/HeroSection';
import ContinueReadingSection from '@/components/ContinueReadingSection';
import OriginMangaSection from '@/components/OriginMangaSection';
import FeaturedSection from '@/components/FeaturedSection';
import CategoriesSection from '@/components/CategoriesSection';
import Season from '@/components/season/Season';
import Footer from '@/components/Footer';
import HomeCatalogSections from '@/components/HomeCatalogSections';
import HomeCollectionsSection from '@/components/HomeCollectionsSection';
import ReleaseCalendarSection from '@/components/ReleaseCalendarSection';
import SuwayomiSourcesSection from '@/components/SuwayomiSourcesSection';
import { useAuth } from '@/hooks/useAuth';

// Below the hero: loaded apart so the first screen stays as light as before.
const UniverseSection = lazy(() => import('@/components/universe/UniverseSection'));
const Universe = () => <Suspense fallback={<div className="min-h-[444px]" />}><UniverseSection /></Suspense>;

const Index = () => {
  const { user, loading } = useAuth();

  return (
    <div className="min-h-screen bg-transparent text-white">
      <Header />
      <main>
        {loading ? (
          <section className="flex min-h-[100dvh] items-center justify-center bg-[#131216] text-sm text-[var(--mw-text-secondary)]" aria-live="polite">
            Préparation de Manga Wave…
          </section>
        ) : user ? (
          <>
            <ContinueReadingSection />
            <HeroSection />
            <Season />
            <ReleaseCalendarSection />
            <SuwayomiSourcesSection />
            <Universe />
            <HomeCatalogSections mode="personalized" />
            <HomeCollectionsSection />
          </>
        ) : (
          <>
            <ContinueReadingSection hideWhenEmpty />
            <HeroSection />
            <Season />
            <ReleaseCalendarSection />
            <SuwayomiSourcesSection />
            <Universe />
            <OriginMangaSection />
            <HomeCatalogSections mode="anonymous" />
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
