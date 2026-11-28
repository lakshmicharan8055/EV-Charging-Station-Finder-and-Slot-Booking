import { ChargerBay, ConnectorType, Station } from '../types';

/**
 * Sanitizes any arbitrary string (such as a Google Place ID) into a valid Firestore document ID
 * matching ^[a-zA-Z0-9_\-]+$ with max length 128.
 */
export function sanitizeFirestoreId(rawId: string, prefix = 'st'): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_');
  const candidate = cleaned.length > 0 ? `${prefix}-${cleaned}` : `${prefix}-${Date.now()}`;
  return candidate.slice(0, 120);
}

/**
 * Extracts a concise neighborhood/area label from a formatted Google Maps address.
 */
export function extractAreaFromAddress(address: string, fallbackArea = 'Hyderabad'): string {
  if (!address || !address.trim()) return fallbackArea;
  const parts = address
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p.length > 2 && !/^\d+$/.test(p));
  if (parts.length >= 3) {
    return parts[parts.length - 3].slice(0, 90);
  }
  if (parts.length >= 2) {
    return parts[0].slice(0, 90);
  }
  return fallbackArea.slice(0, 90);
}

export interface DefaultChargerPreset {
  fastKw: number;
  fastPricePerKwh: number;
  fastConnector: ConnectorType;
  includeAcBay: boolean;
  acKw: number;
  acPricePerKwh: number;
}

export const DEFAULT_CHARGER_PRESET: DefaultChargerPreset = {
  fastKw: 60,
  fastPricePerKwh: 14,
  fastConnector: 'CCS2',
  includeAcBay: true,
  acKw: 22,
  acPricePerKwh: 11,
};

/**
 * Generates standard charger bays for a newly discovered or imported EV charging station.
 */
export function buildDefaultChargerBays(
  stationId: string,
  preset: DefaultChargerPreset = DEFAULT_CHARGER_PRESET
): ChargerBay[] {
  const bays: ChargerBay[] = [
    {
      id: `${stationId}-bay-1`.slice(0, 120),
      name: 'Bay 1 · DC Fast',
      connectorType: preset.fastConnector,
      speedType: 'DC Fast',
      powerKw: preset.fastKw,
      pricePerKwh: preset.fastPricePerKwh,
      isAvailable: true,
    },
    {
      id: `${stationId}-bay-2`.slice(0, 120),
      name: 'Bay 2 · DC Fast',
      connectorType: preset.fastConnector,
      speedType: 'DC Fast',
      powerKw: preset.fastKw,
      pricePerKwh: preset.fastPricePerKwh,
      isAvailable: true,
    },
  ];

  if (preset.includeAcBay) {
    bays.push({
      id: `${stationId}-bay-3`.slice(0, 120),
      name: 'Bay 3 · AC Type 2',
      connectorType: 'Type 2',
      speedType: 'AC Slow',
      powerKw: preset.acKw,
      pricePerKwh: preset.acPricePerKwh,
      isAvailable: true,
    });
  }

  return bays;
}

interface GooglePlaceResult {
  id?: string;
  displayName?: string;
  formattedAddress?: string;
  location?: {
    lat: number | (() => number);
    lng: number | (() => number);
  };
  rating?: number;
  userRatingCount?: number;
  regularOpeningHours?: {
    weekdayDescriptions?: string[];
  };
  googleMapsURI?: string;
}

interface GooglePlacesLibrary {
  Place?: {
    searchByText: (request: {
      textQuery: string;
      fields: string[];
      maxResultCount?: number;
      locationBias?: { lat: number; lng: number };
    }) => Promise<{ places?: GooglePlaceResult[] }>;
  };
}

interface WindowWithGoogleMaps {
  google?: {
    maps?: {
      importLibrary?: (libName: string) => Promise<unknown>;
    };
  };
}

/**
 * Queries real EV charging stations from the official Google Maps JavaScript SDK Places Library (New)
 * using Place.searchByText.
 */
export async function searchRealEvStationsFromGooglePlaces(params: {
  queryText: string;
  center?: { lat: number; lng: number };
  preset?: DefaultChargerPreset;
  maxResultCount?: number;
}): Promise<Station[]> {
  const g = (window as unknown as WindowWithGoogleMaps).google;
  if (!g?.maps?.importLibrary) {
    throw new Error('Google Maps JS SDK is still initializing. Please try again in a moment.');
  }

  const placesLib = (await g.maps.importLibrary('places')) as GooglePlacesLibrary;
  const PlaceClass = placesLib.Place;

  if (!PlaceClass || typeof PlaceClass.searchByText !== 'function') {
    throw new Error('Google Maps Places API (New) is unavailable.');
  }

  const trimmed = params.queryText.trim();
  const normalizedQuery =
    trimmed.toLowerCase().includes('ev') || trimmed.toLowerCase().includes('charg')
      ? trimmed
      : `EV charging station in ${trimmed || 'Hyderabad'}`;

  const request: {
    textQuery: string;
    fields: string[];
    maxResultCount?: number;
    locationBias?: { lat: number; lng: number };
  } = {
    textQuery: normalizedQuery,
    fields: [
      'id',
      'displayName',
      'formattedAddress',
      'location',
      'rating',
      'userRatingCount',
      'regularOpeningHours',
      'googleMapsURI',
    ],
    maxResultCount: params.maxResultCount ?? 12,
  };

  if (params.center) {
    request.locationBias = {
      lat: params.center.lat,
      lng: params.center.lng,
    };
  }

  try {
    const { places } = await PlaceClass.searchByText(request);
    if (!places || places.length === 0) {
      return [];
    }

    const mapped: Station[] = [];
    for (const p of places) {
      const loc = p.location;
      if (!loc) continue;
      const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
      const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

      const placeId = (p.id || `${Math.abs(Math.round(lat * 10000))}_${Math.abs(Math.round(lng * 10000))}`).slice(
        0,
        190
      );
      const stationId = sanitizeFirestoreId(placeId, 'gmp');
      const name = (p.displayName || 'EV Charging Station').slice(0, 150);
      const address = (p.formattedAddress || 'Hyderabad, Telangana').slice(0, 290);
      const area = extractAreaFromAddress(address, trimmed || 'Hyderabad');
      const rating =
        typeof p.rating === 'number' && p.rating >= 0 && p.rating <= 5
          ? Math.round(p.rating * 10) / 10
          : 4.5;
      const reviewCount =
        typeof p.userRatingCount === 'number' && p.userRatingCount >= 0
          ? p.userRatingCount
          : 12;

      const weekdayDescriptions = p.regularOpeningHours?.weekdayDescriptions;
      const operatingHours =
        weekdayDescriptions && weekdayDescriptions.length > 0
          ? weekdayDescriptions[0].slice(0, 110)
          : 'Open 24 Hours';

      mapped.push({
        id: stationId,
        googlePlaceId: placeId,
        name,
        area,
        address,
        lat,
        lng,
        rating,
        reviewCount,
        operatingHours,
        googleMapsUri: (
          p.googleMapsURI ||
          `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
        ).slice(0, 490),
        isApproved: true,
        chargers: buildDefaultChargerBays(stationId, params.preset),
        source: 'google_places',
      });
    }

    return mapped;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      msg.includes('RESOURCE_EXHAUSTED') ||
      msg.includes('OVER_QUERY_LIMIT') ||
      msg.includes('429') ||
      msg.includes('QuotaExceeded')
    ) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
    throw err;
  }
}
