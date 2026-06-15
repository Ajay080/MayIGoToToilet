import axios from "axios";
import type { Toilet } from "../types";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

const api = axios.create({
  baseURL: API_BASE,
  timeout: 10000,
});

/**
 * Fetch nearby toilets from the backend.
 * Falls back to the public map data API directly if the backend is unreachable.
 */
export async function fetchNearbyToilets(
  lat: number,
  lon: number,
  radius: number = 5000,
  bbox: [number, number, number, number] | null = null
): Promise<Toilet[]> {
  try {
    const response = await api.get<Toilet[]>("/api/toilets", {
      params: { 
        lat: bbox ? undefined : lat, 
        lon: bbox ? undefined : lon, 
        radius: bbox ? undefined : radius,
        bbox: bbox ? bbox.join(",") : undefined 
      },
    });
    
    // Fallback to public map database directly if local database has 0 toilets seeded for this search area
    if (response.data.length === 0) {
      console.info("Backend returned 0 toilets. Fetching live from public map database...");
      return fetchFromPublicMapDirectly(lat, lon, radius, bbox);
    }
    
    return response.data;
  } catch (error) {
    console.warn("Backend unreachable, falling back to public map database...", error);
    return fetchFromPublicMapDirectly(lat, lon, radius, bbox);
  }
}

/**
 * Directly query the free public map database as a fallback when the backend is offline.
 * This lets the frontend work standalone without the backend running.
 */
async function fetchFromPublicMapDirectly(
  lat: number,
  lon: number,
  radius: number,
  bbox: [number, number, number, number] | null = null
): Promise<Toilet[]> {
  let bboxStr = "";
  if (bbox) {
    // bbox is [minLat, minLon, maxLat, maxLon]
    bboxStr = `${bbox[0]},${bbox[1]},${bbox[2]},${bbox[3]}`;
  } else {
    // Convert radius (meters) to a rough bounding box
    const delta = radius / 111320; // ~1 degree = 111,320 meters
    bboxStr = `${lat - delta},${lon - delta},${lat + delta},${lon + delta}`;
  }

  const query = `
    [out:json][timeout:25];
    (
      node["amenity"="toilets"](${bboxStr});
      node["amenity"="toilet"](${bboxStr});
    );
    out body;
  `;

  try {
    const response = await axios.post(
      "https://overpass-api.de/api/interpreter",
      `data=${encodeURIComponent(query)}`,
      { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
    );

    const elements = response.data.elements || [];
    
    // Use center of bbox or the original lat/lon as sorting origin
    const originLat = bbox ? (bbox[0] + bbox[2]) / 2 : lat;
    const originLon = bbox ? (bbox[1] + bbox[3]) / 2 : lon;

    return elements
      .filter((el: any) => el.lat && el.lon)
      .map((el: any, index: number) => {
        const tags = el.tags || {};
        const toiletLat = el.lat;
        const toiletLon = el.lon;

        // Haversine distance calculation
        const R = 6371000;
        const dLat = ((toiletLat - originLat) * Math.PI) / 180;
        const dLon = ((toiletLon - originLon) * Math.PI) / 180;
        const a =
          Math.sin(dLat / 2) ** 2 +
          Math.cos((originLat * Math.PI) / 180) *
            Math.cos((toiletLat * Math.PI) / 180) *
            Math.sin(dLon / 2) ** 2;
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        const distance = R * c;

        return {
          id: el.id || index,
          external_id: String(el.id),
          name: tags.name || null,
          lat: toiletLat,
          lon: toiletLon,
          tags,
          wheelchair: tags.wheelchair === "yes" ? true : tags.wheelchair === "no" ? false : null,
          fee: tags.fee === "yes" ? true : tags.fee === "no" ? false : null,
          opening_hours: tags.opening_hours || null,
          distance_meters: Math.round(distance),
        };
      })
      .sort((a: Toilet, b: Toilet) => (a.distance_meters ?? Infinity) - (b.distance_meters ?? Infinity));
  } catch (err) {
    console.error("Public map API fallback also failed:", err);
    return [];
  }
}

/**
 * Seed the backend database with toilet data for a bounding box.
 */
export async function seedToilets(
  minLat: number,
  minLon: number,
  maxLat: number,
  maxLon: number
) {
  return api.post("/api/toilets/seed", {
    min_lat: minLat,
    min_lon: minLon,
    max_lat: maxLat,
    max_lon: maxLon,
  });
}

export interface GeocodingResult {
  place_id: number;
  external_id: number;
  lat: string;
  lon: string;
  display_name: string;
  boundingbox?: string[];
}

/**
 * Address lookup / Autocomplete suggestions using public geocoding API.
 */
export async function searchAddress(query: string): Promise<GeocodingResult[]> {
  if (!query || query.trim().length < 3) return [];
  try {
    const response = await axios.get<GeocodingResult[]>(
      "https://nominatim.openstreetmap.org/search",
      {
        params: {
          q: query,
          format: "json",
          limit: 5,
        },
      }
    );
    return response.data;
  } catch (err) {
    console.error("Geocoding lookup failed:", err);
    return [];
  }
}
