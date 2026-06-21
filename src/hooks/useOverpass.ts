import axios from "axios";
import { useCallback } from "react";
import { Trash } from "../types";

export interface rawOSMElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: {
    lat: number;
    lon: number;
  };
  tags?: Record<string, string>;
}

// Resilient collection of high-load Overpass public API instances
const OVERPASS_ENDPOINTS = [
  "https://overpass.osm.ch/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://api.openstreetmap.fr/oapi/interpreter",
  "https://overpass.openstreetmap.ru/api/interpreter"
];

export function useOverpass() {
  /**
   * Internal query router applying multi-mirror fallbacks and client timeout guards.
   */
  const queryWithFallback = useCallback(async (
    query: string,
    progressCallback?: (msg: string) => void
  ): Promise<any> => {
    let lastError: any = null;

    for (let i = 0; i < OVERPASS_ENDPOINTS.length; i++) {
      const endpoint = OVERPASS_ENDPOINTS[i];
      let host = "Unknown Engine";
      try {
        host = new URL(endpoint).hostname;
      } catch (e) {
        // Fallback name
      }

      const stepLabel = `Mirror ${i + 1}/${OVERPASS_ENDPOINTS.length} (${host})`;
      if (progressCallback) {
        progressCallback(`Querying OSM node map via ${stepLabel}...`);
      }

      try {
        const response = await axios.post(endpoint, query, {
          headers: {
            "Content-Type": "text/plain",
          },
          timeout: 12000, // 12-second circuit-break before trying next mirror
        });

        if (response.data && response.data.elements) {
          return response.data;
        }
      } catch (err: any) {
        console.warn(`Overpass router bypassed ${host} due to: ${err.message || err}`);
        lastError = err;
      }
    }

    throw lastError || new Error("All active OpenStreetMap Overpass servers returned timeouts or bad gateway responses.");
  }, []);

  /**
   * Fetch benches within a Nominatim bounding box.
   * bbox coordinates: [latMin, latMax, lonMin, lonMax]
   */
  const fetchBenches = useCallback(async (
    bbox: [string, string, string, string],
    progressCallback?: (msg: string) => void
  ) => {
    const [latMin, latMax, lonMin, lonMax] = bbox;
    const query = `[out:json][timeout:25];
(
  node["amenity"="bench"](${latMin},${lonMin},${latMax},${lonMax});
  way["amenity"="bench"](${latMin},${lonMin},${latMax},${lonMax});
);
out center;`;

    const data = await queryWithFallback(query, progressCallback);
    const elements: rawOSMElement[] = data?.elements ?? [];

    return elements
      .filter((el) => {
        const lat = el.lat ?? el.center?.lat;
        const lon = el.lon ?? el.center?.lon;
        return lat !== undefined && lon !== undefined;
      })
      .map((el) => {
        const lat = el.lat ?? el.center!.lat;
        const lon = el.lon ?? el.center!.lon;
        return {
          id: el.id,
          lat,
          lon,
          osmTags: el.tags ?? {},
        };
      });
  }, [queryWithFallback]);

  /**
   * Fetch trash cans and recycling bins within a Nominatim bounding box.
   * bbox coordinates: [latMin, latMax, lonMin, lonMax]
   */
  const fetchTrash = useCallback(async (
    bbox: [string, string, string, string],
    progressCallback?: (msg: string) => void
  ): Promise<Trash[]> => {
    const [latMin, latMax, lonMin, lonMax] = bbox;
    const query = `[out:json][timeout:25];
(
  node["amenity"~"waste_basket|recycling"](${latMin},${lonMin},${latMax},${lonMax});
  way["amenity"~"waste_basket|recycling"](${latMin},${lonMin},${latMax},${lonMax});
);
out center;`;

    const data = await queryWithFallback(query, progressCallback);
    const elements: rawOSMElement[] = data?.elements ?? [];

    return elements
      .filter((el) => {
        const lat = el.lat ?? el.center?.lat;
        const lon = el.lon ?? el.center?.lon;
        return lat !== undefined && lon !== undefined;
      })
      .map((el) => {
        const lat = el.lat ?? el.center!.lat;
        const lon = el.lon ?? el.center!.lon;
        const amenityType = el.tags?.amenity;
        return {
          id: el.id,
          lat,
          lon,
          type: (amenityType === "recycling" ? "recycling" : "trash") as "trash" | "recycling",
          city: "", // filled in by orchestrator
        };
      });
  }, [queryWithFallback]);

  return { fetchBenches, fetchTrash };
}
