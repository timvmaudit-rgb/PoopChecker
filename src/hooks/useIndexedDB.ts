import { useState, useCallback } from "react";
import axios from "axios";
import { useOverpass } from "./useOverpass";
import {
  getCityCache,
  saveCityCache,
  getBenchesByCity,
  getTrashByCity,
  saveBenches,
  saveTrash,
  deleteCityData,
} from "../lib/db";
import { Bench, Trash, CityCache } from "../types";
import { findNearestTrash, getRiskLevel, encodeGeohash, findNearestTrashWithGeohashing } from "../utils/geo";

const CACHE_RETENTION_MS = 7 * 24 * 60 * 60 * 1000; // 7 Days

export function useIndexedDB() {
  const [benches, setBenches] = useState<Bench[]>([]);
  const [trash, setTrash] = useState<Trash[]>([]);
  const [progress, setProgress] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  
  // High fidelity search summary properties
  const [searchSummary, setSearchSummary] = useState<{
    cityName: string;
    displayName: string;
    source: "cache" | "live";
    lastFetchTime?: number;
  } | null>(null);

  const { fetchBenches, fetchTrash } = useOverpass();

  /**
   * Helper to format human-readable cache age
   */
  const getCacheAge = useCallback((lastFetch: number | undefined): string | null => {
    if (!lastFetch) return null;
    const diff = Date.now() - lastFetch;
    if (diff < 60000) return "just now";
    
    const minutes = Math.floor(diff / 60000);
    if (minutes < 60) return `${minutes}m ago`;
    
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  }, []);

  /**
   * Clears a city from cache entirely and resets state
   */
  const forceRefreshCity = useCallback(async (cityName: string) => {
    if (!cityName) return;
    try {
      setLoading(true);
      setError(null);
      setProgress(`Clearing local cache for '${cityName}'...`);
      await deleteCityData(cityName);
      setProgress("Purge complete!");
      // Refetch city data live
      await fetchCity(cityName, true);
    } catch (err: any) {
      setError(err.message || "Failed to force update city cache.");
      setLoading(false);
    }
  }, []);

  /**
   * Main fetch engine
   */
  const fetchCity = useCallback(async (cityName: string, forceLive = false): Promise<Bench[]> => {
    if (!cityName || cityName.trim() === "") {
      throw new Error("City name cannot be blank.");
    }

    const normalizedCity = cityName.trim().toLowerCase();
    setLoading(true);
    setError(null);
    setProgress("Initializing database checklist...");

    try {
      // 1. Check DB Cache
      const cache = await getCityCache(normalizedCity);
      const isFresh = cache && (Date.now() - cache.lastFetch < CACHE_RETENTION_MS);

      if (cache && isFresh && !forceLive) {
        setProgress("Querying cached system telemetry...");
        const cachedBenches = await getBenchesByCity(normalizedCity);
        const cachedTrash = await getTrashByCity(normalizedCity);

        setBenches(cachedBenches);
        setTrash(cachedTrash);
        setSearchSummary({
          cityName: normalizedCity,
          displayName: cache.name.charAt(0).toUpperCase() + cache.name.slice(1),
          source: "cache",
          lastFetchTime: cache.lastFetch,
        });
        setLoading(false);
        return cachedBenches;
      }

      // 2. Fetch via Geocoding Nominatim
      setProgress("Locating city coordinates via Nominatim lookup coordinates...");
      const nominatimUrl = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
        cityName.trim()
      )}&limit=1`;
      
      const geoResponse = await axios.get(nominatimUrl, {
        headers: {
          "User-Agent": "PoopCheck/1.0 (contact: tim.woell@gmail.com; professional-app)",
        },
        timeout: 8000,
      });

      if (!geoResponse.data || geoResponse.data.length === 0) {
        throw new Error(
          `City '${cityName}' not located. Check for spelling errors or add country qualifiers (e.g., 'Bochum, Germany').`
        );
      }

      const place = geoResponse.data[0];
      const rawBbox = place.boundingbox; // ["latMin", "latMax", "lonMin", "lonMax"]
      const latMin = parseFloat(rawBbox[0]);
      const latMax = parseFloat(rawBbox[1]);
      const lonMin = parseFloat(rawBbox[2]);
      const lonMax = parseFloat(rawBbox[3]);

      // Guard against giant geographical lookups to avoid browser crash / API ban
      const latDiff = Math.abs(latMax - latMin);
      const lonDiff = Math.abs(lonMax - lonMin);
      if (latDiff > 0.5 || lonDiff > 0.5) {
        throw new Error(
          "Target query grid exceeds maximum bounds (0.5 degrees). Please query a specific municipal city name instead of state or entire countries."
        );
      }

      const bbox: [string, string, string, string] = [
        rawBbox[0],
        rawBbox[1],
        rawBbox[2],
        rawBbox[3],
      ];

      // Update progress
      setProgress(`Retrieving urban map node clusters for '${place.display_name}'...`);

      // 3. Query Overpass API Benches and Trash in parallel
      const [rawBenches, rawTrash] = await Promise.all([
        fetchBenches(bbox, (msg) => setProgress(msg)),
        fetchTrash(bbox, (msg) => setProgress(msg)),
      ]);

      setProgress(`Synthesizing nearest-neighbor risk indexes for ${rawBenches.length} benches...`);

      // 4. Transform raw benches with distance computation
      const timestamp = Date.now();
      const processedTrash: Trash[] = rawTrash.map((t) => {
        const gh = encodeGeohash(t.lat, t.lon, 7);
        return {
          ...t,
          city: normalizedCity,
          geohash: gh,
        };
      });

      // Construct highly performant spatial Hash Map in O(N)
      const trashSpatialMap = new Map<string, Trash[]>();
      for (let i = 0; i < processedTrash.length; i++) {
        const t = processedTrash[i];
        const gh = t.geohash!;
        if (!trashSpatialMap.has(gh)) {
          trashSpatialMap.set(gh, []);
        }
        trashSpatialMap.get(gh)!.push(t);
      }

      const processedBenches: Bench[] = rawBenches.map((pb) => {
        const gh = encodeGeohash(pb.lat, pb.lon, 7);
        const nearest = findNearestTrashWithGeohashing(
          pb.lat,
          pb.lon,
          gh,
          trashSpatialMap,
          processedTrash
        );
        const riskLevel = getRiskLevel(nearest?.distance);

        return {
          id: pb.id,
          lat: pb.lat,
          lon: pb.lon,
          city: normalizedCity,
          osmTags: pb.osmTags,
          nearestTrash: nearest,
          riskLevel,
          lastUpdated: timestamp,
          geohash: gh,
        };
      });

      // 5. Update cache stores
      setProgress("Persisting data segments into solid IndexedDB space...");
      
      const cityCache: CityCache = {
        name: normalizedCity,
        lat: parseFloat(place.lat),
        lon: parseFloat(place.lon),
        bbox,
        lastFetch: timestamp,
      };

      // If we are forcing live updates, clear previous records first to avoid leftovers
      if (forceLive) {
        await deleteCityData(normalizedCity);
      }

      await saveCityCache(cityCache);
      await saveTrash(processedTrash);
      await saveBenches(processedBenches);

      // Establish final values
      setBenches(processedBenches);
      setTrash(processedTrash);
      setSearchSummary({
        cityName: normalizedCity,
        displayName: place.display_name,
        source: "live",
        lastFetchTime: timestamp,
      });
      setLoading(false);
      return processedBenches;
    } catch (err: any) {
      console.error("Fetch City error:", err);
      // Give a highly informative error description
      setError(
        err.response?.status === 429
          ? "Overpass/OSM servers are saturated (Rate Limited). Please wait a few moments and try and search again."
          : err.message || "An unexpected error occurred during OSM collection."
      );
      setLoading(false);
      return [];
    }
  }, [fetchBenches, fetchTrash]);

  return {
    benches,
    trash,
    loading,
    error,
    progress,
    searchSummary,
    fetchCity,
    forceRefreshCity,
    getCacheAge,
  };
}
