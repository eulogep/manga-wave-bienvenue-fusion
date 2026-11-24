import type { Chapter, MangaDetail, SearchResult } from '../lib/extractor-types.js';

export type ScantradImportFailure = {
  id: string;
  error: string;
};

export type ScantradPreviewItem = {
  sourceId: string;
  title: string;
  normalizedTitle: string;
  coverUrl: string | null;
  author: string | null;
  status: string;
  genres: string[];
  synopsis: string | null;
  url: string;
  chapters: Chapter[];
};

export type ScantradImportArtifacts = {
  preview: {
    generatedAt: string;
    items: ScantradPreviewItem[];
  };
  report: {
    generatedAt: string;
    duplicateTitleGroups: string[][];
    failures: ScantradImportFailure[];
    totals: {
      discovered: number;
      detailed: number;
      failed: number;
      withCover: number;
      withSynopsis: number;
      withChapters: number;
      chapters: number;
    };
  };
};

export function normalizeCatalogTitle(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function buildScantradImportArtifacts(input: {
  listings: SearchResult[];
  details: Map<string, MangaDetail>;
  failures: ScantradImportFailure[];
  generatedAt?: string;
}): ScantradImportArtifacts {
  const generatedAt = input.generatedAt || new Date().toISOString();
  const titleGroups = new Map<string, string[]>();

  const items: ScantradPreviewItem[] = input.listings.map((entry) => {
    const detail = input.details.get(entry.id);
    const title = detail?.title || entry.title;
    const normalizedTitle = normalizeCatalogTitle(title);
    const group = titleGroups.get(normalizedTitle) || [];
    if (!group.includes(entry.id)) {
      group.push(entry.id);
      titleGroups.set(normalizedTitle, group);
    }

    return {
      sourceId: entry.id,
      title,
      normalizedTitle,
      coverUrl: detail?.coverUrl ?? entry.coverUrl ?? null,
      author: detail?.author ?? entry.author ?? null,
      status: detail?.status ?? entry.status ?? 'ongoing',
      genres: detail?.genres?.length ? detail.genres : entry.genres,
      synopsis: detail?.synopsis ?? null,
      url: entry.url,
      chapters: detail?.chapters ?? [],
    };
  });

  const duplicateTitleGroups = [...titleGroups.values()].filter((group) => group.length > 1);
  const withCover = items.filter((item) => Boolean(item.coverUrl)).length;
  const withSynopsis = items.filter((item) => Boolean(item.synopsis?.trim())).length;
  const withChapters = items.filter((item) => item.chapters.length > 0).length;
  const chapters = items.reduce((sum, item) => sum + item.chapters.length, 0);

  return {
    preview: {
      generatedAt,
      items,
    },
    report: {
      generatedAt,
      duplicateTitleGroups,
      failures: input.failures,
      totals: {
        discovered: input.listings.length,
        detailed: input.details.size,
        failed: input.failures.length,
        withCover,
        withSynopsis,
        withChapters,
        chapters,
      },
    },
  };
}
