export type QuestCategory = 'weekly' | 'milestone';

export type ReadingQuestProgressInput = {
  chaptersThisWeek: number;
  currentStreak: number;
  seriesCount: number;
  finishedChapters: number;
  favoritesCount: number;
  bookmarksCount: number;
};

export type EvaluatedQuest = {
  id: string;
  title: string;
  description: string;
  category: QuestCategory;
  current: number;
  target: number;
  progressPercent: number;
  completed: boolean;
  xp: number;
  ctaPath: string;
  ctaLabel: string;
};

export type ReaderRankSummary = {
  totalXp: number;
  level: number;
  rankTitle: string;
  nextLevelXp: number;
  levelProgressPercent: number;
  completedCount: number;
  totalCount: number;
};

const QUEST_DEFINITIONS: Array<{
  id: string;
  title: string;
  description: string;
  category: QuestCategory;
  target: number;
  xp: number;
  ctaPath: string;
  ctaLabel: string;
  measure: (input: ReadingQuestProgressInput) => number;
}> = [
  {
    id: 'weekly-5-chapters',
    title: 'Rythme de la semaine',
    description: 'Lire au moins 5 chapitres sur les 7 derniers jours.',
    category: 'weekly',
    target: 5,
    xp: 50,
    ctaPath: '/library',
    ctaLabel: 'Reprendre une lecture',
    measure: (i) => i.chaptersThisWeek,
  },
  {
    id: 'weekly-3-day-streak',
    title: 'Série de feu',
    description: 'Lire au moins un chapitre 3 jours consécutifs.',
    category: 'weekly',
    target: 3,
    xp: 40,
    ctaPath: '/pour-toi',
    ctaLabel: 'Ouvrir Pour toi',
    measure: (i) => i.currentStreak,
  },
  {
    id: 'milestone-explorer',
    title: 'Explorateur du catalogue',
    description: 'Lire au moins 3 séries différentes.',
    category: 'milestone',
    target: 3,
    xp: 60,
    ctaPath: '/search',
    ctaLabel: 'Explorer le catalogue',
    measure: (i) => i.seriesCount,
  },
  {
    id: 'milestone-collector',
    title: 'Collectionneur',
    description: 'Ajouter 3 œuvres dans ta bibliothèque de favoris.',
    category: 'milestone',
    target: 3,
    xp: 30,
    ctaPath: '/search',
    ctaLabel: 'Trouver des favoris',
    measure: (i) => i.favoritesCount,
  },
  {
    id: 'milestone-annotator',
    title: 'Archiviste des planches',
    description: 'Enregistrer un signet ou une note sur une planche dans le Reader.',
    category: 'milestone',
    target: 1,
    xp: 25,
    ctaPath: '/library',
    ctaLabel: 'Ouvrir le Reader',
    measure: (i) => i.bookmarksCount,
  },
  {
    id: 'milestone-marathon',
    title: 'Marathonien',
    description: 'Terminer 25 chapitres cumulés (lus à 90 % ou plus).',
    category: 'milestone',
    target: 25,
    xp: 100,
    ctaPath: '/library',
    ctaLabel: 'Continuer la lecture',
    measure: (i) => i.finishedChapters,
  },
];

const RANKS: Array<{ minXp: number; title: string }> = [
  { minXp: 0, title: 'Lecteur Novice' },
  { minXp: 60, title: 'Explorateur' },
  { minXp: 140, title: 'Voyageur des Vagues' },
  { minXp: 220, title: 'Maître des Planches' },
  { minXp: 300, title: 'Légende Manga Wave' },
];

export function evaluateReadingQuests(input: ReadingQuestProgressInput): {
  quests: EvaluatedQuest[];
  rank: ReaderRankSummary;
} {
  const quests: EvaluatedQuest[] = QUEST_DEFINITIONS.map((def) => {
    const raw = Math.max(0, Math.floor(def.measure(input) || 0));
    const current = Math.min(def.target, raw);
    const completed = raw >= def.target;
    const progressPercent = Math.min(100, Math.round((current / def.target) * 100));
    return {
      id: def.id,
      title: def.title,
      description: def.description,
      category: def.category,
      current,
      target: def.target,
      progressPercent,
      completed,
      xp: def.xp,
      ctaPath: def.ctaPath,
      ctaLabel: def.ctaLabel,
    };
  });

  const totalXp = quests.reduce((sum, quest) => sum + (quest.completed ? quest.xp : 0), 0);
  let levelIndex = 0;
  for (let i = 0; i < RANKS.length; i += 1) {
    if (totalXp >= RANKS[i].minXp) levelIndex = i;
  }
  const currentFloor = RANKS[levelIndex].minXp;
  const nextRank = RANKS[levelIndex + 1];
  const nextLevelXp = nextRank ? nextRank.minXp : RANKS[RANKS.length - 1].minXp;
  const levelProgressPercent = nextRank
    ? Math.min(100, Math.round(((totalXp - currentFloor) / Math.max(1, nextLevelXp - currentFloor)) * 100))
    : 100;

  return {
    quests,
    rank: {
      totalXp,
      level: levelIndex + 1,
      rankTitle: RANKS[levelIndex].title,
      nextLevelXp,
      levelProgressPercent,
      completedCount: quests.filter((q) => q.completed).length,
      totalCount: quests.length,
    },
  };
}
