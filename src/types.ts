export type RiskLevel = "RED" | "YELLOW" | "GREEN";

export interface NearestTrashInfo {
  distance: number; // in meters (rounded)
  type: "trash" | "recycling";
  id: string | number;
}

export interface Bench {
  id: string | number;
  lat: number;
  lon: number;
  city: string;
  osmTags: Record<string, string>;
  nearestTrash?: NearestTrashInfo;
  riskLevel: RiskLevel;
  lastUpdated: number;
  geohash?: string;
}

export interface Trash {
  id: string | number;
  lat: number;
  lon: number;
  type: "trash" | "recycling";
  city: string;
  geohash?: string;
}

export interface CityCache {
  name: string;
  lat: number;
  lon: number;
  bbox: [string, string, string, string]; // [latMin, latMax, lonMin, lonMax]
  lastFetch: number; // timestamp
}
