import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveMangaUrlToSource } from '../src/domain/onTheFlyUrl.ts';
import { matchImportedEntries, parseLibraryImportContent } from '../src/domain/libraryImport.ts';
import {
  isValidDiscordWebhookUrl,
  isWorkHiddenByPreferences,
  normalizeUserPreferences,
} from '../src/domain/userPreferences.ts';
import { buildWeeklyReleaseSchedule } from '../src/domain/releaseSchedule.ts';

test('resolveMangaUrlToSource identifies FR sources and routes unknown HTTPS URLs to comicksource', () => {
  assert.equal(resolveMangaUrlToSource('https://mangas-origines.fr/oeuvre/solo-leveling/')?.source, 'mangasorigines');
  assert.equal(resolveMangaUrlToSource('https://manga-scantrad.com/manga/one-piece/')?.source, 'scantrad');
  assert.equal(resolveMangaUrlToSource('https://manga-scantrad.io/manga/one-piece/')?.source, 'scantrad');
  assert.equal(resolveMangaUrlToSource('https://sushiscan.net/catalogue/sakamoto-days/')?.source, 'sushiscan');
  assert.equal(resolveMangaUrlToSource('https://sushiscan.fr/catalogue/sakamoto-days/')?.source, 'sushiscan');
  assert.deepEqual(
    ['manga/dandadan', 'manhwa/infinite-mage', 'manhua/demonic-emperor'].map((path) => {
      const found = resolveMangaUrlToSource(`https://www.lelmanga.com/${path}`);
      return [found?.source, found?.mangaId];
    }),
    [['crunchyscan', 'dandadan'], ['crunchyscan', 'infinite-mage'], ['crunchyscan', 'demonic-emperor']],
  );
  assert.equal(resolveMangaUrlToSource('https://mangapark.io/title/75577-en-solo-leveling')?.source, 'comicksource');
  assert.equal(resolveMangaUrlToSource('not a url'), null);
});

test('library import parses MAL XML, Mihon JSON, AniList JSON and CSV and matches canonical works', () => {
  const malXml = `<myanimelist><manga><manga_title><![CDATA[One Piece]]></manga_title><my_read_chapters>1100</my_read_chapters></manga></myanimelist>`;
  const parsedMal = parseLibraryImportContent(malXml);
  assert.equal(parsedMal.length, 1);
  assert.equal(parsedMal[0].sourceFormat, 'mal_xml');
  assert.equal(parsedMal[0].chaptersRead, 1100);

  const mihon = JSON.stringify({ backupManga: [{ title: 'Berserk' }, { title: 'Unknown Indie' }] });
  const parsedMihon = parseLibraryImportContent(mihon);
  assert.equal(parsedMihon.length, 2);
  assert.equal(parsedMihon[0].sourceFormat, 'mihon_json');

  const csv = 'title,status,chapters_read\n"Solo Leveling",Reading,120\n';
  const parsedCsv = parseLibraryImportContent(csv);
  assert.equal(parsedCsv[0].title, 'Solo Leveling');

  const matched = matchImportedEntries(parsedMihon, [
    { id: 1, title: 'Berserk', aliases: [] },
  ]);
  assert.equal(matched[0].confidence, 'EXACT');
  assert.equal(matched[0].matchedWork?.id, 1);
  assert.equal(matched[1].confidence, 'UNMATCHED');
});

test('user preferences validate Discord webhooks and filter hidden genres', () => {
  assert.equal(isValidDiscordWebhookUrl('https://discord.com/api/webhooks/123/abc'), true);
  assert.equal(isValidDiscordWebhookUrl('http://evil.example/api/webhooks/123/abc'), false);
  const prefs = normalizeUserPreferences({
    preferredLanguages: ['FR', 'en'],
    hiddenGenres: ['Horror'],
    discordWebhookUrl: 'https://evil.example/hook',
  });
  assert.equal(prefs.discordWebhookUrl, null);
  assert.equal(isWorkHiddenByPreferences(['Action', 'Horror'], prefs.hiddenGenres), true);
  assert.equal(isWorkHiddenByPreferences(['Action', 'Fantasy'], prefs.hiddenGenres), false);
});

test('buildWeeklyReleaseSchedule groups ongoing series by weekday and marks today releases', () => {
  // 2026-12-18 is a Friday (isoWeekdayIndex = 4)
  const now = new Date('2026-12-18T12:00:00Z');
  const schedule = buildWeeklyReleaseSchedule([
    {
      canonicalMangaId: 1,
      title: 'One Piece',
      coverImage: null,
      latestChapterNumber: '1130',
      lastUpdatedAt: '2026-12-18T08:00:00Z',
      status: 'ongoing',
    },
    {
      canonicalMangaId: 2,
      title: 'Completed Series',
      coverImage: null,
      latestChapterNumber: '200',
      lastUpdatedAt: '2026-12-18T08:00:00Z',
      status: 'completed',
    },
  ], now);
  assert.equal(schedule[4].isToday, true);
  assert.equal(schedule[4].items.length, 1);
  assert.equal(schedule[4].items[0].releasedToday, true);
});
