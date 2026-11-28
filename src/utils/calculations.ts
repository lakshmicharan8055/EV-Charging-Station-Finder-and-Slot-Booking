import { OccupiedSlot, Station, StationFilterState } from '../types';

/**
 * Haversine formula to calculate distance in kilometers between two coordinates.
 */
export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371; // Earth radius km
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

/**
 * Converts "HH:mm" to minutes from midnight.
 */
export function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/**
 * Converts minutes from midnight to "HH:mm".
 */
export function minutesToTime(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Generates 30-minute time slot start labels from 06:00 to 22:00.
 */
export function generateTimeSlots(): string[] {
  const slots: string[] = [];
  for (let mins = 6 * 60; mins <= 22 * 60; mins += 30) {
    slots.push(minutesToTime(mins));
  }
  return slots;
}

/**
 * Checks if two intervals [startA, endA) and [startB, endB) overlap.
 * Supports either numeric minute bounds or ("HH:mm", duration) overload.
 */
export function doIntervalsOverlap(
  startA: number | string,
  endOrDurationA: number,
  startB: number | string,
  endOrDurationB: number
): boolean {
  const aStart = typeof startA === 'string' ? timeToMinutes(startA) : startA;
  const aEnd = typeof startA === 'string' ? aStart + endOrDurationA : endOrDurationA;
  const bStart = typeof startB === 'string' ? timeToMinutes(startB) : startB;
  const bEnd = typeof startB === 'string' ? bStart + endOrDurationB : endOrDurationB;
  return aStart < bEnd && bStart < aEnd;
}

/**
 * Checks if a requested charger time slot is available or already booked.
 */
export function isSlotOccupied(params: {
  stationId: string;
  chargerId: string;
  date: string;
  slotTime: string;
  durationMinutes: number;
  occupiedSlots: OccupiedSlot[];
}): { occupied: boolean; reason?: string } {
  const startMins = timeToMinutes(params.slotTime);
  const endMins = startMins + params.durationMinutes;

  if (endMins > 23 * 60 + 30) {
    return {
      occupied: true,
      reason: 'Exceeds daily booking window',
    };
  }

  for (const slot of params.occupiedSlots) {
    if (
      slot.status === 'confirmed' &&
      slot.stationId === params.stationId &&
      slot.chargerId === params.chargerId &&
      slot.date === params.date
    ) {
      const sStart = timeToMinutes(slot.startTime);
      const sEnd = sStart + slot.durationMinutes;
      if (doIntervalsOverlap(startMins, endMins, sStart, sEnd)) {
        return {
          occupied: true,
          reason: `Reserved (${slot.startTime}, ${slot.durationMinutes}m)`,
        };
      }
    }
  }

  return { occupied: false };
}

/**
 * Computes the estimated session fee based on charger power, duration, and tariff.
 */
export function calculateSlotPriceInr(params: {
  powerKw: number;
  pricePerKwh: number;
  durationMinutes: 30 | 60 | 90 | 120;
}): { estimatedKwh: number; totalAmountInr: number } {
  // Assume average 65% utilization curve across the booked duration
  const hours = params.durationMinutes / 60;
  const estimatedKwh = Math.round(params.powerKw * hours * 0.65 * 10) / 10;
  const totalAmountInr = Math.max(50, Math.round(estimatedKwh * params.pricePerKwh));
  return { estimatedKwh, totalAmountInr };
}

/**
 * Filters and sorts stations according to active filter controls and user coordinates.
 */
export function filterAndSortStations(
  stations: Station[],
  filters: StationFilterState,
  userLocation: { lat: number; lng: number }
): Array<
  Station & {
    distanceKm: number;
    lowestPrice: number;
    maxKw: number;
    availableCount: number;
  }
> {
  const q = filters.searchQuery.trim().toLowerCase();

  const enriched = stations
    .filter((s) => s.isApproved)
    .map((station) => {
      const distanceKm = calculateDistanceKm(
        userLocation.lat,
        userLocation.lng,
        station.lat,
        station.lng
      );
      const lowestPrice =
        station.chargers.length > 0
          ? Math.min(...station.chargers.map((c) => c.pricePerKwh))
          : 14;
      const maxKw =
        station.chargers.length > 0
          ? Math.max(...station.chargers.map((c) => c.powerKw))
          : 60;
      const availableCount = station.chargers.filter((c) => c.isAvailable !== false).length;
      return {
        ...station,
        distanceKm,
        lowestPrice,
        maxKw,
        availableCount,
      };
    });

  const filtered = enriched.filter((station) => {
    if (q) {
      const matchesName = station.name.toLowerCase().includes(q);
      const matchesArea = station.area.toLowerCase().includes(q);
      const matchesAddr = station.address.toLowerCase().includes(q);
      const matchesConnector = station.chargers.some((c) =>
        c.connectorType.toLowerCase().includes(q)
      );
      if (!matchesName && !matchesArea && !matchesAddr && !matchesConnector) {
        return false;
      }
    }

    if (filters.connectorTypes.length > 0) {
      const hasConnector = station.chargers.some((c) =>
        filters.connectorTypes.includes(c.connectorType)
      );
      if (!hasConnector) return false;
    }

    if (filters.speedTypes.length > 0) {
      const hasSpeed = station.chargers.some((c) =>
        filters.speedTypes.includes(c.speedType)
      );
      if (!hasSpeed) return false;
    }

    if (filters.onlyAvailableNow && station.availableCount === 0) {
      return false;
    }

    return true;
  });

  filtered.sort((a, b) => {
    if (filters.sortBy === 'distance') return a.distanceKm - b.distanceKm;
    if (filters.sortBy === 'price') return a.lowestPrice - b.lowestPrice;
    return b.rating - a.rating;
  });

  return filtered;
}
