export type IdeaCategory = 'series' | 'feature' | 'source' | 'design';
export type IdeaStatus = 'proposed' | 'planned' | 'shipped';

export type FeatureIdea = {
  id: string;
  userId: string;
  authorLabel: string;
  category: IdeaCategory;
  title: string;
  description: string | null;
  referenceUrl: string | null;
  status: IdeaStatus;
  votesCount: number;
  hasVoted: boolean;
  createdAt: string;
};

export const IDEA_CATEGORY_LABELS: Record<IdeaCategory, string> = {
  series: 'Série à ajouter',
  feature: 'Fonctionnalité',
  source: 'Source / Bug',
  design: 'Design & UX',
};

export const IDEA_STATUS_LABELS: Record<IdeaStatus, string> = {
  proposed: 'Proposée',
  planned: 'Prévue',
  shipped: 'Livrée',
};

export type IdeaInput = {
  category: IdeaCategory;
  title: string;
  description?: string | null;
  referenceUrl?: string | null;
};

export type IdeaValidationResult =
  | {
      valid: true;
      value: {
        category: IdeaCategory;
        title: string;
        description: string | null;
        referenceUrl: string | null;
      };
    }
  | { valid: false; error: string };

const ALLOWED_CATEGORIES = new Set<IdeaCategory>(['series', 'feature', 'source', 'design']);

export function validateIdeaInput(input: IdeaInput): IdeaValidationResult {
  if (!ALLOWED_CATEGORIES.has(input.category)) {
    return { valid: false, error: 'Catégorie d’idée invalide.' };
  }
  const title = (input.title || '').trim();
  if (title.length < 3) {
    return { valid: false, error: 'Le titre doit contenir au moins 3 caractères.' };
  }
  if (title.length > 140) {
    return { valid: false, error: 'Le titre ne peut pas dépasser 140 caractères.' };
  }

  const descriptionRaw = (input.description || '').trim();
  if (descriptionRaw.length > 600) {
    return { valid: false, error: 'La description ne peut pas dépasser 600 caractères.' };
  }

  const urlRaw = (input.referenceUrl || '').trim();
  let referenceUrl: string | null = null;
  if (urlRaw) {
    try {
      const parsed = new URL(urlRaw);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return { valid: false, error: 'Le lien de référence doit commencer par http:// ou https://.' };
      }
      referenceUrl = parsed.toString();
    } catch {
      return { valid: false, error: 'Le lien de référence n’est pas une URL valide.' };
    }
  }

  return {
    valid: true,
    value: {
      category: input.category,
      title,
      description: descriptionRaw || null,
      referenceUrl,
    },
  };
}

export function sortFeatureIdeas(
  ideas: ReadonlyArray<FeatureIdea>,
  sort: 'votes' | 'recent' | 'shipped',
  category: IdeaCategory | 'all' = 'all',
): FeatureIdea[] {
  const filtered = ideas.filter((idea) => {
    if (category !== 'all' && idea.category !== category) return false;
    if (sort === 'shipped' && idea.status !== 'shipped') return false;
    return true;
  });

  return [...filtered].sort((left, right) => {
    if (sort === 'recent') {
      return Date.parse(right.createdAt) - Date.parse(left.createdAt);
    }
    if (right.votesCount !== left.votesCount) return right.votesCount - left.votesCount;
    return Date.parse(right.createdAt) - Date.parse(left.createdAt);
  });
}
