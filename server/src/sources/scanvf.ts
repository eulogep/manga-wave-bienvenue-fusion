import type { MangaDetail, SearchResult, SourceExtractor } from '../lib/extractor-types.js';
import { htmlText } from '../lib/html-text.js';
import { ProviderHttpError, providerHttp } from '../lib/provider-http.js';

// Scan-VF: small French catalogue in plain HTML, no challenge. Its robots.txt
// refuses every address with a query string, so neither its search nor the next
// pages of its list are used: a title is looked up in the public list, then by
// the address it would have.
const BASE = 'https://www.scan-vf.net';

const getHtml = (path: string) => providerHttp.getText(`${BASE}${path}`, { minIntervalMs: 500 });
const pathOf = (value: string) => value.replace(/^https?:\/\/[^/]+/, '').replace(/^\/|\/$/g, '');
const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const key = (value: string) => plain(value).replace(/[^a-z0-9]+/g, '');

async function loadList(): Promise<SearchResult[]> {
  const html = await getHtml('/manga-list');
  return html.split(/<div class="media"/).slice(1).flatMap((block) => {
    const heading = block.match(/<a href="https:\/\/www\.scan-vf\.net\/([^"/]+)" class="chart-title">([\s\S]*?)<\/a>/i);
    if (!heading) return [];
    return [{
      id: heading[1],
      title: htmlText(heading[2]),
      coverUrl: block.match(/<img[^>]+src=['"]\s*([^'"]+?)\s*['"]/i)?.[1] || null,
      status: 'ongoing', rating: null, genres: [], author: null,
      url: `${BASE}/${heading[1]}`,
    }];
  });
}

async function getDetail(mangaId: string): Promise<MangaDetail> {
  const id = pathOf(mangaId);
  const html = await getHtml(`/${encodeURIComponent(id)}`);
  const title = htmlText(html.match(/<h2 class="widget-title"[^>]*>([\s\S]*?)<\/h2>/i)?.[1]);
  const field = (name: string) => htmlText(html.match(new RegExp(`<dt>\\s*${name}\\s*</dt>\\s*<dd>([\\s\\S]*?)</dd>`, 'i'))?.[1]);
  if (!title || !/<ul class="chapters">/.test(html)) throw new Error('SOURCE_LAYOUT_ERROR: fiche Scan-VF non reconnue.');
  const status = field('Statut');
  const seen = new Set<string>();
  const chapters = html.split(/<h5 class="chapter-title-rtl">/).slice(1).flatMap((block) => {
    const [, url, slug] = block.match(/<a href="(https:\/\/www\.scan-vf\.net\/[^"/]+\/(chapitre-[^"/]+))"/i) || [];
    const number = slug?.match(/^chapitre-(\d+(?:[.-]\d+)?)$/i)?.[1].replace('-', '.');
    if (!url || !number || seen.has(url)) return [];
    seen.add(url);
    return [{
      id: pathOf(url),
      chapterNumber: number,
      title: htmlText(block.match(/<em>([\s\S]*?)<\/em>/i)?.[1]) || null,
      date: htmlText(block.match(/class="date-chapter-title-rtl"[^>]*>([\s\S]*?)<\/div>/i)?.[1]),
      language: 'fr',
      url,
    }];
  });
  return {
    id,
    title,
    coverUrl: `${BASE}/uploads/manga/${encodeURIComponent(id)}/cover/cover_250x350.jpg`,
    author: field('Auteur\\(s\\)') || null,
    status: /termin/i.test(status) ? 'completed' : 'ongoing',
    genres: [...(html.match(/<dt>\s*Cat[ée]gories\s*<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/i)?.[1] || '').matchAll(/<a[^>]*>([\s\S]*?)<\/a>/gi)]
      .map((match) => htmlText(match[1])).filter(Boolean),
    synopsis: htmlText(html.match(/<strong>\s*Résumé\s*<\/strong>\s*<\/h5>\s*<p>([\s\S]*?)<\/p>/i)?.[1]) || null,
    chapters,
  };
}

export const scanVfExtractor: SourceExtractor = {
  id: 'scanvf',
  name: 'Scan-VF',

  async search(query: string, page = 1): Promise<SearchResult[]> {
    const wanted = key(query);
    if (page > 1 || wanted.length < 2) return [];
    const listed = (await loadList()).filter((item) => key(item.title).includes(wanted));
    if (listed.length > 0) return listed;
    const slug = plain(query).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    try {
      const found = await getDetail(slug);
      return [{
        id: found.id, title: found.title, coverUrl: found.coverUrl, status: found.status,
        rating: null, genres: found.genres, author: found.author, url: `${BASE}/${found.id}`,
      }];
    } catch (error: unknown) {
      if (error instanceof ProviderHttpError && error.status === 404) return [];
      throw error;
    }
  },

  async getPopular(): Promise<SearchResult[]> {
    return (await loadList()).slice(0, 24);
  },

  getDetail,

  async getPages(chapterId: string): Promise<string[]> {
    const html = await getHtml(`/${pathOf(chapterId).split('/').map(encodeURIComponent).join('/')}`);
    const images = [...html.matchAll(/data-src=['"]\s*(https:\/\/www\.scan-vf\.net\/uploads\/manga\/[^'"]+?)\s*['"]/gi)].map((match) => match[1]);
    return [...new Set(images)];
  },
};
