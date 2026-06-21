import { openDB, IDBPDatabase } from "idb";
import { Bench, Trash, CityCache } from "../types";

const DB_NAME = "PoopCheckDB";
const DB_VERSION = 2;

export async function getDB(): Promise<IDBPDatabase> {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db, oldVersion, newVersion, transaction) {
      if (oldVersion < 1) {
        // Benches store
        const benchStore = db.createObjectStore("benches", { keyPath: "id" });
        benchStore.createIndex("by-city", "city");

        // Trash store
        const trashStore = db.createObjectStore("trash", { keyPath: "id" });
        trashStore.createIndex("by-city", "city");

        // Cities store
        db.createObjectStore("cities", { keyPath: "name" });
      }

      // Add spatial indices in version 2
      if (oldVersion < 2) {
        let benchStore;
        if (db.objectStoreNames.contains("benches")) {
          // Access existing store during upgrade via transaction
          benchStore = transaction.objectStore("benches");
        } else {
          benchStore = db.createObjectStore("benches", { keyPath: "id" });
        }
        if (!benchStore.indexNames.contains("by-geohash")) {
          benchStore.createIndex("by-geohash", "geohash");
        }

        let trashStore;
        if (db.objectStoreNames.contains("trash")) {
          trashStore = transaction.objectStore("trash");
        } else {
          trashStore = db.createObjectStore("trash", { keyPath: "id" });
        }
        if (!trashStore.indexNames.contains("by-geohash")) {
          trashStore.createIndex("by-geohash", "geohash");
        }
      }
    },
  });
}

/**
 * Get cached city information
 */
export async function getCityCache(cityName: string): Promise<CityCache | undefined> {
  const db = await getDB();
  return db.get("cities", cityName.trim().toLowerCase());
}

/**
 * Save city cache entry
 */
export async function saveCityCache(city: CityCache): Promise<void> {
  const db = await getDB();
  await db.put("cities", {
    ...city,
    name: city.name.trim().toLowerCase(), // Normalized key for index lookup
  });
}

/**
 * Get all benches for a city from IndexedDB
 */
export async function getBenchesByCity(cityName: string): Promise<Bench[]> {
  const db = await getDB();
  const tx = db.transaction("benches", "readonly");
  const index = tx.store.index("by-city");
  return index.getAll(cityName.trim().toLowerCase());
}

/**
 * Get all trash locations for a city from IndexedDB
 */
export async function getTrashByCity(cityName: string): Promise<Trash[]> {
  const db = await getDB();
  const tx = db.transaction("trash", "readonly");
  const index = tx.store.index("by-city");
  return index.getAll(cityName.trim().toLowerCase());
}

/**
 * Save multiple benches in a transaction, chunked to prevent main-thread choking or transaction memory bloat
 */
export async function saveBenches(benches: Bench[]): Promise<void> {
  if (benches.length === 0) return;
  const db = await getDB();
  const chunkSize = 500;

  for (let i = 0; i < benches.length; i += chunkSize) {
    const chunk = benches.slice(i, i + chunkSize);
    const tx = db.transaction("benches", "readwrite");
    await Promise.all([
      ...chunk.map((bench) => tx.store.put(bench)),
      tx.done,
    ]);
  }
}

/**
 * Save multiple trash coordinates in a transaction, chunked to remain highly reactive to memory limits
 */
export async function saveTrash(trash: Trash[]): Promise<void> {
  if (trash.length === 0) return;
  const db = await getDB();
  const chunkSize = 500;

  for (let i = 0; i < trash.length; i += chunkSize) {
    const chunk = trash.slice(i, i + chunkSize);
    const tx = db.transaction("trash", "readwrite");
    await Promise.all([
      ...chunk.map((t) => tx.store.put(t)),
      tx.done,
    ]);
  }
}

/**
 * Reset / purge cached city data
 */
export async function deleteCityData(cityName: string): Promise<void> {
  const db = await getDB();
  const normalizedCity = cityName.trim().toLowerCase();

  // Remove city record
  await db.delete("cities", normalizedCity);

  // Remove matching benches
  const benchTx = db.transaction("benches", "readwrite");
  const benchIndex = benchTx.store.index("by-city");
  const benches = await benchIndex.getAll(normalizedCity);
  await Promise.all([
    ...benches.map((b) => benchTx.store.delete(b.id)),
    benchTx.done,
  ]);

  // Remove matching trash
  const trashTx = db.transaction("trash", "readwrite");
  const trashIndex = trashTx.store.index("by-city");
  const trashItems = await trashIndex.getAll(normalizedCity);
  await Promise.all([
    ...trashItems.map((t) => trashTx.store.delete(t.id)),
    trashTx.done,
  ]);
}
