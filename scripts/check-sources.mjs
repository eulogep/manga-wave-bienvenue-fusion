/**
 * Checks that readers can still open a chapter from each source, through the public site:
 * search a title, open a result, list the pages of a chapter. Light on purpose: a few requests per source.
 * Exits 1 when a source listed in WORKING no longer answers.
 */
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const SITE = process.env.SITE_URL || 'https://manga-wave-bienvenue-fusion.vercel.app';

/** Sources readers rely on, with a title each one carries. */
export const WORKING = {
  asurascans: 'solo', crunchyscan: 'black clover', mangadex: 'frieren', mangakatana: 'one piece',
  mangapill: 'one piece', mangaread: 'one piece', mangasorigines: 'kagurabachi',
  comicksource: 'one piece', scantrad: 'black clover', scanvf: 'one piece', sushiscan: 'one piece',
  rimuscans: 'solo leveling', animesama: 'solo leveling', lelscanvf: 'solo', manganova: 'akane', furyosquad: 'a-bout',
};
/** Down or refusing the site on 29 December 2026: reported, never an alert. Move one up when it is back. */
export const KNOWN_DOWN = {
  comick: 'one piece', mangafire: 'one piece', originmanga: 'one piece',
  japscan: 'solo leveling', blossomscans: 'solo leveling', phenixscans: 'solo leveling', frmanga: 'solo leveling',
};

async function getJson(path) {
  const response = await fetch(`${SITE}/api/extract/${path}`, { signal: AbortSignal.timeout(45_000) });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `le site a répondu ${response.status}`);
  return body;
}

/** Resolves to a short description of the chapter that opened, or throws with the reason. */
export async function checkSource(id, query, get = getJson) {
  const { results = [] } = await get(`search/${id}?q=${encodeURIComponent(query)}`);
  if (results.length === 0) throw new Error(`aucun résultat pour « ${query} »`);
  let reason;
  // The first result may be licensed or empty: a few are enough to tell a source is alive.
  for (const { id: series, title } of results.slice(0, 4)) {
    try {
      const { manga } = await get(`detail/${id}/${encodeURIComponent(series)}`);
      const chapter = manga?.chapters?.[0];
      if (!chapter) throw new Error(`aucun chapitre pour « ${title} »`);
      const { images = [] } = await get(`pages/${id}/${encodeURIComponent(chapter.id)}`);
      if (images.length === 0) throw new Error(`aucune page pour « ${title} »`);
      return `${title}, chapitre ${chapter.chapterNumber} : ${images.length} pages`;
    } catch (error) {
      reason = error;
    }
  }
  throw reason;
}

/** One retry, so that a passing network failure does not raise an alert. */
export async function checkTwice(id, query, get = getJson, pause = 15_000) {
  try {
    return { id, ok: true, detail: await checkSource(id, query, get) };
  } catch {
    await new Promise((resolve) => setTimeout(resolve, pause));
    try {
      return { id, ok: true, detail: await checkSource(id, query, get) };
    } catch (error) {
      return { id, ok: false, detail: error instanceof Error ? error.message : String(error) };
    }
  }
}

export function report(working, knownDown) {
  const cell = (text) => text.replace(/\s+/g, ' ').replaceAll('|', '/').slice(0, 160);
  const row = ({ id, detail }, state) => `| ${id} | ${state} | ${cell(detail)} |`;
  return [
    '| Source | État | Détail |', '| --- | --- | --- |',
    ...working.map((entry) => row(entry, entry.ok ? 'OK' : '**EN PANNE**')),
    ...knownDown.map((entry) => row(entry, entry.ok ? '**de retour**' : 'panne déjà connue')),
  ].join('\n');
}

async function main() {
  const [working, knownDown] = await Promise.all([
    Promise.all(Object.entries(WORKING).map(([id, query]) => checkTwice(id, query))),
    Promise.all(Object.entries(KNOWN_DOWN).map(([id, query]) =>
      checkSource(id, query).then((detail) => ({ id, ok: true, detail }), (error) => ({ id, ok: false, detail: String(error?.message || error) })))),
  ]);
  const table = report(working, knownDown);
  console.log(table);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Sources de Manga Wave\n\n${table}\n`);
  const lost = working.filter((entry) => !entry.ok).map((entry) => entry.id);
  if (lost.length > 0) {
    console.error(`::error::Sources en panne : ${lost.join(', ')}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
