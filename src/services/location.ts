import type { Cafe, PlayerLocation } from '../types';

export const GOOGLE_MAPS_API_KEY: string =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';

export const GOOGLE_MAPS_ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

export const DEFAULT_INDIA_CENTER = { lat: 20.5937, lng: 78.9629 };

export function isGoogleMapsConfigured(): boolean {
  return Boolean(GOOGLE_MAPS_API_KEY);
}

export interface CityPreset {
  name: string;
  lat: number;
  lng: number;
}

export const INDIA_CITY_PRESETS: CityPreset[] = [
  { name: 'Delhi', lat: 28.6139, lng: 77.209 },
  { name: 'Gurugram', lat: 28.4595, lng: 77.0266 },
  { name: 'Noida', lat: 28.5355, lng: 77.391 },
  { name: 'Mumbai', lat: 19.076, lng: 72.8777 },
  { name: 'Bengaluru', lat: 12.9716, lng: 77.5946 },
  { name: 'Hyderabad', lat: 17.385, lng: 78.4867 },
  { name: 'Pune', lat: 18.5204, lng: 73.8567 },
  { name: 'Chennai', lat: 13.0827, lng: 80.2707 },
  { name: 'Kolkata', lat: 22.5726, lng: 88.3639 },
  { name: 'Ahmedabad', lat: 23.0225, lng: 72.5714 },
  { name: 'Jaipur', lat: 26.9124, lng: 75.7873 },
  { name: 'Chandigarh', lat: 30.7333, lng: 76.7794 },
  { name: 'Indore', lat: 22.7196, lng: 75.8577 },
  { name: 'Lucknow', lat: 26.8467, lng: 80.9462 },
  { name: 'Surat', lat: 21.1702, lng: 72.8311 },
  { name: 'Nagpur', lat: 21.1458, lng: 79.0882 },
  { name: 'Kochi', lat: 9.9312, lng: 76.2673 },
  { name: 'Bhopal', lat: 23.2599, lng: 77.4126 },
  { name: 'Patna', lat: 25.5941, lng: 85.1376 },
  { name: 'Dehradun', lat: 30.3165, lng: 78.0322 },
];

export function hasValidCoordinates(lat?: number, lng?: number): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function getValidCoordinates(
  lat?: number,
  lng?: number
): { lat: number; lng: number } | null {
  if (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  ) {
    return { lat, lng };
  }
  return null;
}

/**
 * Great-circle distance in kilometers using the Haversine formula.
 */
export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistanceKm(km: number): string {
  if (!Number.isFinite(km) || km < 0) return '';
  if (km < 1) {
    const meters = Math.max(50, Math.round((km * 1000) / 50) * 50);
    return `${meters} m away`;
  }
  if (km < 10) {
    return `${km.toFixed(1)} km away`;
  }
  return `${Math.round(km)} km away`;
}

export function findNearestCityPreset(lat: number, lng: number, maxKm = 65): CityPreset | null {
  let best: CityPreset | null = null;
  let bestDist = Infinity;
  for (const preset of INDIA_CITY_PRESETS) {
    const dist = calculateDistanceKm(lat, lng, preset.lat, preset.lng);
    if (dist < bestDist) {
      bestDist = dist;
      best = preset;
    }
  }
  return best && bestDist <= maxKm ? best : null;
}

export function buildGoogleMapsSearchUrl(cafe: Pick<Cafe, 'name' | 'address' | 'area' | 'city' | 'lat' | 'lng' | 'mapLink'>): string {
  const coords = getValidCoordinates(cafe.lat, cafe.lng);
  if (coords) {
    return `https://www.google.com/maps/search/?api=1&query=${coords.lat.toFixed(6)},${coords.lng.toFixed(6)}`;
  }
  if (cafe.mapLink && cafe.mapLink.trim()) {
    return cafe.mapLink.trim();
  }
  const query = [cafe.name, cafe.address, cafe.area, cafe.city].filter(Boolean).join(' ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function buildGoogleMapsDirectionsUrl(
  cafe: Pick<Cafe, 'name' | 'address' | 'area' | 'city' | 'lat' | 'lng'>,
  origin?: Pick<PlayerLocation, 'lat' | 'lng'> | null
): string {
  const destCoords = getValidCoordinates(cafe.lat, cafe.lng);
  const destination = destCoords
    ? `${destCoords.lat.toFixed(6)},${destCoords.lng.toFixed(6)}`
    : [cafe.name, cafe.address, cafe.area, cafe.city].filter(Boolean).join(', ');
  const params = new URLSearchParams({ api: '1', destination });
  const origCoords = origin ? getValidCoordinates(origin.lat, origin.lng) : null;
  if (origCoords) {
    params.set('origin', `${origCoords.lat.toFixed(6)},${origCoords.lng.toFixed(6)}`);
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/**
 * Extracts latitude/longitude from common Google Maps URLs or pasted "lat, lng" text.
 */
export function extractLatLngFromMapLink(rawInput: string): { lat: number; lng: number } | null {
  const text = rawInput.trim();
  if (!text) return null;

  const patterns: RegExp[] = [
    // Exact raw coordinates: "28.6139, 77.2090"
    /^\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/,
    // !3dLAT!4dLNG (Google Maps place pin)
    /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/,
    // @LAT,LNG (Google Maps viewport URL)
    /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/,
    // ?q=LAT,LNG or &query=LAT,LNG or ll=LAT,LNG or center=LAT,LNG or destination=LAT,LNG
    /[?&](?:q|query|ll|center|destination)=(-?\d{1,2}\.\d+)(?:%2C|,)(-?\d{1,3}\.\d+)/i,
  ];

  for (const regex of patterns) {
    const match = text.match(regex);
    if (match) {
      const lat = Number(match[1]);
      const lng = Number(match[2]);
      if (hasValidCoordinates(lat, lng)) {
        return { lat, lng };
      }
    }
  }
  return null;
}

export function requestCurrentGPSPosition(): Promise<{ lat: number; lng: number; accuracy: number }> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      reject(new Error('GPS location is not supported on this device or browser.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        if (!hasValidCoordinates(latitude, longitude)) {
          reject(new Error('Could not read valid GPS coordinates. Please try again.'));
          return;
        }
        resolve({ lat: latitude, lng: longitude, accuracy });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(
            new Error(
              'Location permission denied. Allow location access in browser settings or select your city manually.'
            )
          );
        } else if (err.code === err.TIMEOUT) {
          reject(new Error('Location request timed out. Please try again or pick your city manually.'));
        } else {
          reject(new Error('Could not detect your live location. Please try again or pick your city manually.'));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 60000,
      }
    );
  });
}

/**
 * Computes distance in km between a player's location and a cafe.
 * Returns null if either side lacks coordinates.
 */
export function getDistanceToCafeKm(
  cafe: Pick<Cafe, 'lat' | 'lng'>,
  playerLocation?: Pick<PlayerLocation, 'lat' | 'lng'> | null
): number | null {
  const orig = playerLocation ? getValidCoordinates(playerLocation.lat, playerLocation.lng) : null;
  const dest = getValidCoordinates(cafe.lat, cafe.lng);
  if (!orig || !dest) return null;
  return calculateDistanceKm(orig.lat, orig.lng, dest.lat, dest.lng);
}
