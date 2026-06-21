import { Bench, Trash, NearestTrashInfo, RiskLevel } from "../types";

const BASE32 = "0123456789bcdefghjkmnpqrstuvwxyz";

/**
 * Encodes a latitude and longitude into a geohash string using standard binary search.
 * High spatial-efficiency design to support fast lookups.
 */
export function encodeGeohash(lat: number, lon: number, precision = 7): string {
  let latMin = -90, latMax = 90;
  let lonMin = -180, lonMax = 180;
  let geohash = "";
  let isEven = true;
  let bit = 0;
  let ch = 0;

  while (geohash.length < precision) {
    if (isEven) {
      const mid = (lonMin + lonMax) / 2;
      if (lon > mid) {
        ch = (ch << 1) | 1;
        lonMin = mid;
      } else {
        ch = (ch << 1) | 0;
        lonMax = mid;
      }
    } else {
      const mid = (latMin + latMax) / 2;
      if (lat > mid) {
        ch = (ch << 1) | 1;
        latMin = mid;
      } else {
        ch = (ch << 1) | 0;
        latMax = mid;
      }
    }

    isEven = !isEven;
    if (bit < 4) {
      bit++;
    } else {
      geohash += BASE32[ch];
      bit = 0;
      ch = 0;
    }
  }
  return geohash;
}

/**
 * Decodes a geohash back into its bounding lat/lon limits.
 */
export function decodeGeohash(geohash: string): { minLat: number; maxLat: number; minLon: number; maxLon: number } {
  let minLat = -90, maxLat = 90;
  let minLon = -180, maxLon = 180;
  let isEven = true;

  for (let i = 0; i < geohash.length; i++) {
    const c = geohash[i];
    const index = BASE32.indexOf(c);
    if (index === -1) continue;

    for (let j = 4; j >= 0; j--) {
      const bit = (index >> j) & 1;
      if (isEven) {
        const mid = (minLon + maxLon) / 2;
        if (bit === 1) {
          minLon = mid;
        } else {
          maxLon = mid;
        }
      } else {
        const mid = (minLat + maxLat) / 2;
        if (bit === 1) {
          minLat = mid;
        } else {
          maxLat = mid;
        }
      }
      isEven = !isEven;
    }
  }

  return { minLat, maxLat, minLon, maxLon };
}

/**
 * Returns the geohashes of the 8 immediate adjacent cells to expand the query range.
 */
export function getGeohashNeighbors(geohash: string): string[] {
  const bbox = decodeGeohash(geohash);
  const latHeight = bbox.maxLat - bbox.minLat;
  const lonWidth = bbox.maxLon - bbox.minLon;
  const latCenter = (bbox.minLat + bbox.maxLat) / 2;
  const lonCenter = (bbox.minLon + bbox.maxLon) / 2;
  const precision = geohash.length;

  const neighbors: string[] = [];

  const dLat = [-1, -1, -1, 0, 0, 1, 1, 1];
  const dLon = [-1, 0, 1, -1, 1, -1, 0, 1];

  for (let i = 0; i < 8; i++) {
    const nLat = latCenter + dLat[i] * latHeight;
    const nLon = lonCenter + dLon[i] * lonWidth;

    let adjLat = nLat;
    let adjLon = nLon;
    if (adjLat > 90) adjLat = 90;
    if (adjLat < -90) adjLat = -90;
    if (adjLon > 180) adjLon -= 360;
    if (adjLon < -180) adjLon += 360;

    neighbors.push(encodeGeohash(adjLat, adjLon, precision));
  }

  return neighbors;
}

/**
 * Calculates the geodetic distance between two coordinates using the Haversine formula.
 * Returns distance in meters.
 */
export function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000; // Earth's radius in meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * For a given bench, search the list of trash/recycling entities 
 * and return the closest one with geodetic distance in meters.
 * Employs a spatial grid pre-filter to achieve massive O(N) performance boosts on large sets.
 */
export function findNearestTrash(
  benchLat: number,
  benchLon: number,
  trashList: Trash[]
): NearestTrashInfo | undefined {
  if (!trashList || trashList.length === 0) {
    return undefined;
  }

  // Spatial pre-filter box (~1.1km lat, ~1.3km lon for typical mid-latitude grids)
  const latDelta = 0.01;
  const lonDelta = 0.015;

  let candidates = trashList.filter(
    (t) => Math.abs(t.lat - benchLat) < latDelta && Math.abs(t.lon - benchLon) < lonDelta
  );

  if (candidates.length === 0) {
    candidates = trashList;
  }

  let minDistance = Infinity;
  let nearest: Trash | undefined = undefined;

  for (let i = 0; i < candidates.length; i++) {
    const t = candidates[i];
    const dist = haversine(benchLat, benchLon, t.lat, t.lon);
    if (dist < minDistance) {
      minDistance = dist;
      nearest = t;
    }
  }

  if (!nearest) return undefined;

  return {
    id: nearest.id,
    distance: Math.round(minDistance),
    type: nearest.type,
  };
}

/**
 * Fast search using pre-grouped map of Geohash7 entries.
 * Compares against candidates found in the bench's own geohash cell,
 * plus the 8 adjacent cells (covering ~460m x 460m).
 * If none found in those cells, falls back to the pre-filtered general bounding box finder.
 */
export function findNearestTrashWithGeohashing(
  benchLat: number,
  benchLon: number,
  benchGeohash: string,
  trashSpatialMap: Map<string, Trash[]>,
  fullTrashList: Trash[]
): NearestTrashInfo | undefined {
  const neighbors = getGeohashNeighbors(benchGeohash);
  const cellsToQuery = [benchGeohash, ...neighbors];

  const candidates: Trash[] = [];
  for (let i = 0; i < cellsToQuery.length; i++) {
    const cell = cellsToQuery[i];
    const list = trashSpatialMap.get(cell);
    if (list) {
      candidates.push(...list);
    }
  }

  if (candidates.length > 0) {
    let minDistance = Infinity;
    let nearest: Trash | undefined = undefined;

    for (let i = 0; i < candidates.length; i++) {
      const t = candidates[i];
      const dist = haversine(benchLat, benchLon, t.lat, t.lon);
      if (dist < minDistance) {
        minDistance = dist;
        nearest = t;
      }
    }

    if (nearest) {
      return {
        id: nearest.id,
        distance: Math.round(minDistance),
        type: nearest.type,
      };
    }
  }

  return findNearestTrash(benchLat, benchLon, fullTrashList);
}

/**
 * Computes the risk rating level for a bench based on its nearest trash item's proximity.
 */
export function getRiskLevel(distance: number | undefined): RiskLevel {
  if (distance === undefined) {
    return "GREEN";
  }
  if (distance < 5) return "RED";
  if (distance < 20) return "YELLOW";
  return "GREEN";
}
