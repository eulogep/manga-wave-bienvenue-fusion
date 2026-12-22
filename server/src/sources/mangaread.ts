import type { MangaDetail, SearchResult, SourceExtractor } from '../lib/extractor-types.js';
import { htmlText, proxiedImage } from '../lib/html-text.js';
import { providerHttp } from '../lib/provider-http.js';

// MangaRead: English catalogue in plain server-rendered HTML. Checked before
// writing this adapter: robots.txt allows the pages used here and the site
// answers without any challenge. Its images are replaced by a notice when they
// are embedded from another site, hence the image proxy.
const BASE = 'https://www.mangaread.org';

const getHtml = (path: string) => providerHttp.getText(`${BASE}${path}`, { minIntervalMs: 500 });
const slugOf = (value: string) => value.replace(/^https?:\/\/[^/]+/, '').replace(/^\/?manga\//, '').replace(/^\/|\/$/g, '');

function parseCards(html: string, blockStart: RegExp, limit: number): SearchResult[] {
  const items = new Map<string, SearchResult>();
  for (const block of html.split(blockStart).slice(1)) {
    const heading = block.match(/<h3[^>]*>[\s\S]*?<a href="https:\/\/www\.mangaread\.org\/manga\/([^"/]+)\/"[^>]*>([\s\S]*?)<\/a>/i);
    if (!heading || items.has(heading[1])) continue;
    items.set(heading[1], {
      id: heading[1],
      title: htmlText(heading[2]),
      coverUrl: block.match(/<img[^>]+?\ssrc="\s*([^"]+?)\s*"/i)?.[1] || null,
      status: 'ongoing', rating: null, genres: [], author: null,
      url: `${BASE}/manga/${heading[1]}/`,
    });
    if (items.size >= limit) break;
  }
  return [...items.values()];
}

function normalizeStatus(raw: string): string {
  if (/complet/i.test(raw)) return 'completed';
  if (/hold|hiatus/i.test(raw)) return 'hiatus';
  if (/cancel|drop/i.test(raw)) return 'cancelled';
  return 'ongoing';
}

export const mangaReadExtractor: SourceExtractor = {
  id: 'mangaread',
  name: 'MangaRead',

  async search(query: string, page = 1): Promise<SearchResult[]> {
    if (page > 1) return [];
    const html = await getHtml(`/?s=${encodeURIComponent(query)}&post_type=wp-manga`);
    return parseCards(html, /<div class="row c-tabs-item__content">/, 40);
  },

  async getPopular(): Promise<SearchResult[]> {
    return parseCards(await getHtml('/manga/?m_orderby=views'), /<div class="page-item-detail/, 24);
  },

  async getDetail(mangaId: string): Promise<MangaDetail> {
    const id = slugOf(mangaId);
    const html = await getHtml(`/manga/${encodeURIComponent(id)}/`);
    const title = htmlText(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]);
    if (!title) throw new Error('SOURCE_LAYOUT_ERROR: titre MangaRead introuvable.');
    const links = (name: string) => [
      ...(html.match(new RegExp(`<div class="${name}">([\\s\\S]*?)</div>`, 'i'))?.[1] || '').matchAll(/<a[^>]*>([\s\S]*?)<\/a>/gi),
    ].map((match) => htmlText(match[1])).filter(Boolean);
    const seen = new Set<string>();
    const chapters = [...html.matchAll(/<li class="wp-manga-chapter[^"]*">\s*<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>([\s\S]*?)<\/li>/gi)]
      .flatMap(([, url, label, rest]) => {
        const chapterId = slugOf(url);
        const [, number, name] = htmlText(label).match(/^chapter\s+(\d+(?:\.\d+)?)\s*(?:[-–:]\s*(.+))?/i) || [];
        if (!number || seen.has(chapterId)) return [];
        seen.add(chapterId);
        return [{ id: chapterId, chapterNumber: number, title: name || null, date: htmlText(rest), language: 'en', url }];
      });
    return {
      id,
      title,
      coverUrl: html.match(/<meta property="og:image" content="([^"]+)"/i)?.[1] || null,
      author: links('author-content').join(', ') || null,
      status: normalizeStatus(htmlText(html.match(/<h5>\s*Status\s*<\/h5>\s*<\/div>\s*<div class="summary-content">([\s\S]*?)<\/div>/i)?.[1])),
      genres: links('genres-content'),
      synopsis: htmlText(html.match(/<div class="summary__content[^"]*">([\s\S]*?)<\/div>/i)?.[1]) || null,
      chapters,
    };
  },

  async getPages(chapterId: string): Promise<string[]> {
    const html = await getHtml(`/manga/${slugOf(chapterId).split('/').map(encodeURIComponent).join('/')}/`);
    const images = [...html.matchAll(/<img[^>]*class="[^"]*wp-manga-chapter-img[^"]*"[^>]*>/gi)]
      .flatMap(([tag]) => tag.match(/\s(?:data-src|src)="\s*(https:\/\/[^"]+?)\s*"/i)?.[1] || []);
    return [...new Set(images)].map((url) => proxiedImage(url, `${BASE}/`));
  },
};
