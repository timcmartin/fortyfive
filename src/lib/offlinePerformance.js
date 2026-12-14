const DATABASE_NAME = "fortyfive-offline";
const DATABASE_VERSION = 1;
const STORE_NAME = "performance-sets";

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore(mode, callback) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode);
    const request = callback(transaction.objectStore(STORE_NAME));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    transaction.oncomplete = () => database.close();
    transaction.onerror = () => {
      database.close();
      reject(transaction.error);
    };
  });
}

export function getOfflinePerformanceSets() {
  return withStore("readonly", (store) => store.getAll());
}

export function saveOfflinePerformanceSet(set) {
  return withStore("readwrite", (store) =>
    store.put({ ...set, savedAt: new Date().toISOString() }),
  );
}

export function removeOfflinePerformanceSet(id) {
  return withStore("readwrite", (store) => store.delete(id));
}

export async function getOfflineLyricSheet(songId) {
  const sets = (await getOfflinePerformanceSets()).sort(
    (first, second) => Date.parse(second.savedAt) - Date.parse(first.savedAt),
  );
  for (const set of sets) {
    if (Object.hasOwn(set.lyricSheets ?? {}, songId)) {
      return { found: true, sheet: set.lyricSheets[songId] };
    }
    if (set.noLyricSheetSongIds?.includes(songId)) {
      return { found: true, sheet: null };
    }
  }
  return { found: false, sheet: null };
}
