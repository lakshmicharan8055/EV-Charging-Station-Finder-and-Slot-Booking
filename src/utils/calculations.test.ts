import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDistanceKm,
  calculateSlotPriceInr,
  doIntervalsOverlap,
  filterAndSortStations,
  isSlotOccupied,
} from './calculations';
import { OccupiedSlot, Station } from '../types';

test('calculateDistanceKm computes accurate distance between HITEC City and Gachibowli', () => {
  const dist = calculateDistanceKm(17.4435, 78.3772, 17.4401, 78.3489);
  assert.ok(dist > 2.5 && dist < 3.5, `Expected ~3km, got ${dist}`);
});

test('doIntervalsOverlap detects overlapping and non-overlapping slots', () => {
  assert.equal(doIntervalsOverlap('10:00', 60, '10:30', 30), true);
  assert.equal(doIntervalsOverlap('10:00', 60, '11:00', 60), false);
  assert.equal(doIntervalsOverlap('09:30', 30, '10:00', 60), false);
});

test('isSlotOccupied prevents double booking on matching station, charger, and date', () => {
  const occupiedSlots: OccupiedSlot[] = [
    {
      id: 'bk-1',
      bookingId: 'bk-1',
      userId: 'u-1',
      stationId: 'st-1',
      chargerId: 'bay-1',
      date: '2026-11-29',
      startTime: '14:00',
      durationMinutes: 60,
      status: 'confirmed',
    },
  ];

  const conflictCheck = isSlotOccupied({
    stationId: 'st-1',
    chargerId: 'bay-1',
    date: '2026-11-29',
    slotTime: '14:30',
    durationMinutes: 30,
    occupiedSlots,
  });
  assert.equal(conflictCheck.occupied, true);

  const freeCheck = isSlotOccupied({
    stationId: 'st-1',
    chargerId: 'bay-1',
    date: '2026-11-29',
    slotTime: '15:00',
    durationMinutes: 60,
    occupiedSlots,
  });
  assert.equal(freeCheck.occupied, false);
});

test('calculateSlotPriceInr computes transparent reservation fee', () => {
  const res = calculateSlotPriceInr({
    powerKw: 60,
    pricePerKwh: 14,
    durationMinutes: 60,
  });
  assert.equal(res.estimatedKwh, 39);
  assert.equal(res.totalAmountInr, 546);
});

test('filterAndSortStations filters by connector and sorts by distance', () => {
  const stations: Station[] = [
    {
      id: 'st-1',
      googlePlaceId: 'gp-1',
      name: 'HITEC Fast Hub',
      area: 'HITEC City',
      address: 'Madhapur, Hyderabad',
      lat: 17.4474,
      lng: 78.3762,
      rating: 4.8,
      reviewCount: 42,
      operatingHours: '24 Hours',
      isApproved: true,
      chargers: [
        {
          id: 'b-1',
          name: 'Bay 1',
          connectorType: 'CCS2',
          speedType: 'DC Fast',
          powerKw: 60,
          pricePerKwh: 14,
          isAvailable: true,
        },
      ],
    },
  ];

  const list = filterAndSortStations(
    stations,
    {
      searchQuery: 'HITEC',
      connectorTypes: ['CCS2'],
      speedTypes: [],
      onlyAvailableNow: true,
      sortBy: 'distance',
    },
    { lat: 17.4474, lng: 78.3762 }
  );

  assert.equal(list.length, 1);
  assert.equal(list[0].distanceKm, 0);
});

test('getVerifiedRealStationsFallback returns real EV charging stations sorted by distance to user GPS', async () => {
  const { getVerifiedRealStationsFallback } = await import('../services/googlePlacesService');
  const stations = getVerifiedRealStationsFallback({
    queryText: 'HITEC City',
    center: { lat: 17.4504, lng: 78.3808 },
  });
  assert.ok(stations.length >= 1, 'Expected at least 1 real EV station in HITEC City');
  assert.equal(stations[0].area, 'HITEC City');
  assert.ok(stations[0].chargers.length >= 2);
});

