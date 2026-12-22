import assert from 'node:assert/strict';
import test from 'node:test';

// The shared HTTP client keeps the fetch it finds when it is loaded: replace it first.
let site = { pages: {}, requested: [] };
globalThis.fetch = async (url) => {
  site.requested.push(String(url));
  const body = site.pages[String(url)];
  return body === undefined ? new Response('', { status: 404 }) : new Response(body);
};
const { allowedImageUrl } = await import('../dist/lib/image-allowlist.js');
const { htmlText } = await import('../dist/lib/html-text.js');
const { mangaReadExtractor } = await import('../dist/sources/mangaread.js');
const { mangasoriginesExtractor, normalizeMangasOriginesStatus } = await import('../dist/sources/mangasorigines-extractor.js');
const { scanVfExtractor } = await import('../dist/sources/scanvf.js');

async function withSite(pages, run) {
  site = { pages, requested: [] };
  await run(site.requested);
}

const MR = 'https://www.mangaread.org';
const SV = 'https://www.scan-vf.net';

test('MangaRead: search, chapters and pages', () => withSite({
  [`${MR}/?s=big%20tree&post_type=wp-manga`]: `<div class="row c-tabs-item__content"><img width="1" src="${MR}/c.jpg"><h3 class="h4"><a href="${MR}/manga/big-tree/">Big &#8220;Tree&#8221;</a></h3></div>`,
  [`${MR}/manga/big-tree/`]: `<h1> Big Tree </h1><div class="author-content"><a href="#">Crimson</a></div>
    <li class="wp-manga-chapter "><a href="${MR}/manga/big-tree/chapter-2-5/"> Chapter 2.5 - Roots </a><span><i>12.12.2026</i></span></li>
    <li class="wp-manga-chapter "><a href="${MR}/manga/big-tree/chapter-1/"> Chapter 1 </a></li>`,
  [`${MR}/manga/big-tree/chapter-1/`]: `<img id="image-0" src=" ${MR}/p/1.jpeg" class="wp-manga-chapter-img"><img src="${MR}/logo.png"><img src=" ${MR}/p/2.jpeg" class="wp-manga-chapter-img">`,
}, async () => {
  const [found] = await mangaReadExtractor.search('big tree');
  assert.deepEqual([found.id, found.title, found.coverUrl], ['big-tree', 'Big “Tree”', `${MR}/c.jpg`]);
  const detail = await mangaReadExtractor.getDetail(found.id);
  assert.deepEqual(detail.chapters.map(({ id, chapterNumber, title }) => [id, chapterNumber, title]), [['big-tree/chapter-2-5', '2.5', 'Roots'], ['big-tree/chapter-1', '1', null]]);
  assert.equal(detail.author, 'Crimson');
  const pages = await mangaReadExtractor.getPages('big-tree/chapter-1');
  assert.equal(pages.length, 2);
  assert.ok(allowedImageUrl(new URL(pages[0], 'https://site.test').searchParams.get('url')));
}));

test('Scan-VF: never uses the addresses its robots.txt refuses', () => withSite({
  [`${SV}/manga-list`]: `<div class="media"><img src='${SV}/k.jpg'><a href="${SV}/kingdom" class="chart-title"><strong>Kingdom</strong></a></div>`,
  [`${SV}/naruto`]: `<h2 class="widget-title" style="">Naruto</h2><ul class="chapters"><h5 class="chapter-title-rtl"><a href="${SV}/naruto/chapitre-700">Naruto 700</a> : <em>Fin</em></h5></ul>`,
  [`${SV}/naruto/chapitre-700`]: `<img data-src=' ${SV}/uploads/manga/naruto/chapters/chapitre-700/01.webp '>`,
}, async (requested) => {
  assert.deepEqual((await scanVfExtractor.search('kingdom')).map(({ id }) => id), ['kingdom']);
  assert.deepEqual((await scanVfExtractor.search('Naruto')).map(({ id }) => id), ['naruto']);
  assert.deepEqual(await scanVfExtractor.search('Inconnu au bataillon'), []);
  const [chapter] = (await scanVfExtractor.getDetail('naruto')).chapters;
  assert.deepEqual([chapter.id, chapter.chapterNumber, chapter.title, chapter.language], ['naruto/chapitre-700', '700', 'Fin', 'fr']);
  assert.deepEqual(await scanVfExtractor.getPages(chapter.id), [`${SV}/uploads/manga/naruto/chapters/chapitre-700/01.webp`]);
  assert.ok(requested.every((url) => !url.includes('?')));
}));

test('Mangas Kaï: every page of the chapter is returned, not only the ones drawn', () => {
  const url = 'https://mangaskai.com/manga/solo/chapitre-1/';
  const data = JSON.stringify([{ serie: 1, chapitre: 3, pages: 5 }, { slug: 2 }, 'solo', { slug: 4 }, 'chapitre-1', [6, 8], { u: 7 }, '/p/1.webp', { u: 9 }, '/p/2.webp']);
  return withSite({ [url]: `<img src="/p/1.webp" alt="Planche 1"><script id="__NUXT_DATA__">${data}</script>` }, async () => {
    const pages = await mangasoriginesExtractor.getPages(url);
    assert.deepEqual(pages.map((page) => new URL(page, 'https://site.test').searchParams.get('url')), ['https://mangaskai.com/p/1.webp', 'https://mangaskai.com/p/2.webp']);
  });
});

test('entities are decoded once', () => {
  assert.equal(htmlText('<b>A</b> &amp;lt; &#039;b&#039; &#x2019; &inconnue;'), "A &lt; 'b' ’ &inconnue;");
});

test('Mangas Kaï: a series is read from its page, without a browser', () => {
  const url = 'https://mangaskai.com/manga/solo/';
  const data = JSON.stringify([
    { t: 1, slug: 2, couv: 3, statut: 4, synopsis: 5, genres: 6, auteurs: 8, chapitres: 11 },
    'Solo', 'solo', '/i/c.webp', 'on-going', 'Un résumé.', [7], 'Action', [9], { nom: 10 }, 'Chugong',
    [12, 16], { slug: 13, ext: 14, date: 15 }, 'chapitre-1', '', 1797395047, { slug: 17, ext: 14, date: 15 }, 'chapitre-2',
  ]);
  return withSite({ [url]: `<h1>Solo</h1><script id="__NUXT_DATA__">${data}</script>` }, async () => {
    const detail = await mangasoriginesExtractor.getDetail('solo');
    assert.deepEqual(
      [detail.title, detail.coverUrl, detail.status, detail.synopsis, detail.genres, detail.author],
      ['Solo', 'https://mangaskai.com/i/c.webp', 'ongoing', 'Un résumé.', ['Action'], 'Chugong'],
    );
    assert.deepEqual(detail.chapters.map(({ id, chapterNumber }) => [id, chapterNumber]), [[`${url}chapitre-2/`, '2'], [`${url}chapitre-1/`, '1']]);
  });
});

test('Mangas Kaï: statuses written in English are understood', () => {
  assert.deepEqual(['on-going', 'completed', 'end', 'on-hold', 'canceled', 'dropped'].map(normalizeMangasOriginesStatus),
    ['ongoing', 'completed', 'completed', 'hiatus', 'cancelled', 'cancelled']);
});
