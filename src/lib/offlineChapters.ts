import {
  offlineChapterKey,
  type OfflineChapterMetadata,
} from '@/domain/offlineChapters';
import { fetchMemberImage, isMemberImage } from '@/integrations/common/memberImages';

const DB_NAME = 'manga_wave_offline_v1';
const DB_VERSION = 1;
const STORE_CHAPTERS = 'chapters';
const STORE_PAGES = 'pages';
const AUTO_DELETE_KEY = 'manga_wave_offline_auto_delete_v1';

type StoredOfflinePage = {
  id: string;
  chapterKey: string;
  pageIndex: number;
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
};

const activeBlobUrlCache = new Map<string, string[]>();

function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error('Le stockage hors-ligne (IndexedDB) n’est pas disponible sur ce navigateur.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_CHAPTERS)) {
        db.createObjectStore(STORE_CHAPTERS, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_PAGES)) {
        const pageStore = db.createObjectStore(STORE_PAGES, { keyPath: 'id' });
        pageStore.createIndex('by_chapter', 'chapterKey', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Ouverture IndexedDB impossible.'));
  });
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Transaction IndexedDB échouée.'));
    tx.onabort = () => reject(tx.error || new Error('Transaction IndexedDB annulée.'));
  });
}

export async function requestPersistentOfflineStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // Best effort on browsers that restrict storage persistence.
  }
  return false;
}

export function getAutoDeleteOfflineSetting(): boolean {
  try {
    return localStorage.getItem(AUTO_DELETE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setAutoDeleteOfflineSetting(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_DELETE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage write errors in private browsing.
  }
}

async function fetchImageBlob(rawUrl: string): Promise<Blob> {
  if (isMemberImage(rawUrl)) {
    const response = await fetchMemberImage(rawUrl, AbortSignal.timeout(25_000));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.blob();
  }
  const candidates = rawUrl.startsWith('/api/extract/image-proxy')
    ? [rawUrl]
    : [rawUrl, `/api/extract/image-proxy?url=${encodeURIComponent(rawUrl)}`];

  let lastError: unknown;
  for (const candidate of candidates) {
    try {
      const response = await fetch(candidate, {
        credentials: 'omit',
        signal: AbortSignal.timeout(25_000),
      });
      if (!response.ok) {
        lastError = new Error(`HTTP ${response.status}`);
        continue;
      }
      const blob = await response.blob();
      if (blob.size > 0) return blob;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Impossible de télécharger la planche.');
}

export async function downloadChapterOffline(input: {
  source: string;
  mangaId: string;
  mangaTitle: string;
  coverImage?: string | null;
  chapterId: string;
  chapterNumber: string;
  chapterTitle?: string | null;
  language?: string;
  pageUrls: string[];
  onProgress?: (loaded: number, total: number) => void;
}): Promise<OfflineChapterMetadata> {
  if (input.pageUrls.length === 0) {
    throw new Error('Aucune page à enregistrer pour ce chapitre.');
  }
  await requestPersistentOfflineStorage();

  const key = offlineChapterKey(input.source, input.chapterId);
  const pages: StoredOfflinePage[] = [];
  let totalBytes = 0;

  for (let index = 0; index < input.pageUrls.length; index += 1) {
    const blob = await fetchImageBlob(input.pageUrls[index]);
    totalBytes += blob.size;
    pages.push({
      id: `${key}::${index}`,
      chapterKey: key,
      pageIndex: index,
      blob,
      mimeType: blob.type || 'image/jpeg',
      sizeBytes: blob.size,
    });
    input.onProgress?.(index + 1, input.pageUrls.length);
  }

  const metadata: OfflineChapterMetadata = {
    key,
    source: input.source,
    mangaId: input.mangaId,
    mangaTitle: input.mangaTitle,
    coverImage: input.coverImage ?? null,
    chapterId: input.chapterId,
    chapterNumber: input.chapterNumber,
    chapterTitle: input.chapterTitle ?? null,
    language: input.language || 'fr',
    pageCount: pages.length,
    sizeBytes: totalBytes,
    downloadedAt: new Date().toISOString(),
  };

  const db = await openOfflineDb();
  try {
    const tx = db.transaction([STORE_CHAPTERS, STORE_PAGES], 'readwrite');
    tx.objectStore(STORE_CHAPTERS).put(metadata);
    const pageStore = tx.objectStore(STORE_PAGES);
    pages.forEach((page) => pageStore.put(page));
    await transactionDone(tx);
  } finally {
    db.close();
  }

  revokeCachedUrlsForChapter(key);
  return metadata;
}

function revokeCachedUrlsForChapter(key: string): void {
  const previous = activeBlobUrlCache.get(key);
  if (!previous) return;
  previous.forEach((url) => URL.revokeObjectURL(url));
  activeBlobUrlCache.delete(key);
}

export async function loadOfflineChapterUrls(
  source: string,
  chapterId: string,
): Promise<string[] | null> {
  if (!isIndexedDbAvailable()) return null;
  const key = offlineChapterKey(source, chapterId);
  const cached = activeBlobUrlCache.get(key);
  if (cached && cached.length > 0) return cached;

  try {
    const db = await openOfflineDb();
    try {
      const tx = db.transaction([STORE_PAGES], 'readonly');
      const index = tx.objectStore(STORE_PAGES).index('by_chapter');
      const storedPages = await requestToPromise<StoredOfflinePage[]>(index.getAll(key));
      if (!storedPages || storedPages.length === 0) return null;
      storedPages.sort((left, right) => left.pageIndex - right.pageIndex);
      const urls = storedPages.map((page) => URL.createObjectURL(page.blob));
      activeBlobUrlCache.set(key, urls);
      return urls;
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function listOfflineChapters(): Promise<OfflineChapterMetadata[]> {
  if (!isIndexedDbAvailable()) return [];
  try {
    const db = await openOfflineDb();
    try {
      const tx = db.transaction([STORE_CHAPTERS], 'readonly');
      const items = await requestToPromise<OfflineChapterMetadata[]>(tx.objectStore(STORE_CHAPTERS).getAll());
      return (items || []).sort(
        (left, right) => Date.parse(right.downloadedAt) - Date.parse(left.downloadedAt),
      );
    } finally {
      db.close();
    }
  } catch {
    return [];
  }
}

export async function deleteOfflineChapter(source: string, chapterId: string): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const key = offlineChapterKey(source, chapterId);
  revokeCachedUrlsForChapter(key);

  const db = await openOfflineDb();
  try {
    const tx = db.transaction([STORE_CHAPTERS, STORE_PAGES], 'readwrite');
    tx.objectStore(STORE_CHAPTERS).delete(key);
    const pageStore = tx.objectStore(STORE_PAGES);
    const index = pageStore.index('by_chapter');
    const keys = await requestToPromise<IDBValidKey[]>(index.getAllKeys(key));
    keys.forEach((pageKey) => pageStore.delete(pageKey));
    await transactionDone(tx);
  } finally {
    db.close();
  }
}

export async function clearAllOfflineChapters(): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  for (const key of [...activeBlobUrlCache.keys()]) {
    revokeCachedUrlsForChapter(key);
  }
  const db = await openOfflineDb();
  try {
    const tx = db.transaction([STORE_CHAPTERS, STORE_PAGES], 'readwrite');
    tx.objectStore(STORE_CHAPTERS).clear();
    tx.objectStore(STORE_PAGES).clear();
    await transactionDone(tx);
  } finally {
    db.close();
  }
}

export async function getOfflineStorageSummary(): Promise<{
  chapterCount: number;
  totalBytes: number;
  quotaBytes: number | null;
}> {
  const chapters = await listOfflineChapters();
  const totalBytes = chapters.reduce((sum, item) => sum + item.sizeBytes, 0);
  let quotaBytes: number | null = null;
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      const estimate = await navigator.storage.estimate();
      quotaBytes = typeof estimate.quota === 'number' ? estimate.quota : null;
    }
  } catch {
    quotaBytes = null;
  }
  return {
    chapterCount: chapters.length,
    totalBytes,
    quotaBytes,
  };
}
