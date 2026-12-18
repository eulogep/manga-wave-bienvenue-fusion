import { Link } from 'react-router-dom';
import Reveal from '@/components/motion/Reveal';
import { MOODS, type MoodKey } from '@/domain/mangaMood';
import './Categories.css';

// Genres chosen from the real, live distribution across the canonical
// catalogue (verified against production: Action, Comedy, Romance, Fantasy,
// Drama, Adventure, Slice of Life and Isekai are the best-represented
// non-format tags — format/language tags like "VF", "EN", "Manhwa" are
// mixed into the same genre column by some sources but aren't genres, so
// they're deliberately excluded here). Each link's genre string must match
// a tag exactly as stored (matching is case/accent-insensitive but not
// fuzzy — see filterSearchResults in canonicalSearch.ts), so a category
// added here with a genre nobody uses would silently show zero results.
const CATEGORIES = [
  { name: 'Action', mood: 'choc' as MoodKey, description: 'Combats, rivalités et quêtes épiques', link: '/search?genre=Action' },
  { name: 'Comédie', mood: 'rire' as MoodKey, description: 'Situations loufoques et répliques qui détendent', link: '/search?genre=Comedy' },
  { name: 'Romance', mood: 'coeur' as MoodKey, description: 'Rencontres, drames et liens intimes', link: '/search?genre=Romance' },
  { name: 'Fantasy', mood: 'merveille' as MoodKey, description: 'Mondes inconnus et légendes anciennes', link: '/search?genre=Fantasy' },
  { name: 'Drame', mood: 'coeur' as MoodKey, description: 'Histoires fortes, tensions et émotions brutes', link: '/search?genre=Drama' },
  { name: 'Aventure', mood: 'choc' as MoodKey, description: 'Voyages, expéditions et terres inconnues', link: '/search?genre=Adventure' },
  { name: 'Tranche de vie', mood: 'calme' as MoodKey, description: 'Récits sensibles du quotidien', link: '/search?genre=Slice+of+Life' },
  { name: 'Isekai', mood: 'merveille' as MoodKey, description: 'Transportés dans un autre monde', link: '/search?genre=Isekai' },
  { name: 'Les incontournables', mood: 'frisson' as MoodKey, description: 'Les œuvres plébiscitées par les lecteurs', link: '/search?browse=1&sort=popularity' },
];

const CategoriesSection = () => (
  <section className="bg-[#131216] py-14 section-padding" aria-labelledby="genres-title">
    <Reveal className="container mx-auto">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <h2 id="genres-title" className="font-editorial text-2xl text-white md:text-3xl">Choisis ton ambiance</h2>
        <Link to="/search" className="inline-flex min-h-11 items-center text-sm font-bold text-white underline underline-offset-4">Tous les genres</Link>
      </div>
      <div className="grid grid-cols-2 gap-2 md:gap-3 lg:grid-cols-3">
        {CATEGORIES.map((category, index) => (
          <Link
            key={category.name}
            to={category.link}
            className={`group relative isolate flex min-h-40 flex-col justify-end overflow-hidden p-4 text-[#131216] transition-transform duration-200 hover:-translate-y-1 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-white md:p-5 ${index === CATEGORIES.length - 1 ? 'col-span-2 lg:col-span-1' : ''}`}
            style={{ backgroundColor: MOODS[category.mood].paper }}
            aria-label={`Explorer ${category.name}`}
          >
            <span aria-hidden="true" className="mw-genre-tone" />
            <span aria-hidden="true" lang="ja" className="mw-genre-kana">{MOODS[category.mood].kana}</span>
            <h3 className="font-editorial text-lg md:text-2xl">{category.name}</h3>
            <p className="mt-1 text-sm font-medium leading-5">{category.description}</p>
          </Link>
        ))}
      </div>
    </Reveal>
  </section>
);

export default CategoriesSection;
