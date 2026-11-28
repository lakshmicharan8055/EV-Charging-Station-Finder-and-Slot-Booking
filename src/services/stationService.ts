import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { ChargerBay, Station, UserProfile } from '../types';
import { sanitizeFirestoreId } from './googlePlacesService';

function formatTimestamp(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export const stationService = {
  /**
   * Subscribes to approved EV charging stations in Firestore.
   * If currentUser is the bootstrapped admin, subscribes to all stations (including unapproved).
   */
  subscribeToStations(
    currentUser: UserProfile | null,
    onUpdate: (stations: Station[]) => void
  ): () => void {
    const isBootstrapAdmin =
      currentUser?.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

    const q = isBootstrapAdmin
      ? collection(db, 'stations')
      : query(collection(db, 'stations'), where('isApproved', '==', true));

    return onSnapshot(
      q,
      (snapshot) => {
        const list: Station[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: data.id || d.id,
            googlePlaceId: data.googlePlaceId || d.id,
            name: data.name || 'EV Charging Station',
            area: data.area || 'Hyderabad',
            address: data.address || '',
            lat: Number(data.lat) || 17.4474,
            lng: Number(data.lng) || 78.3762,
            rating: Number(data.rating) || 4.5,
            reviewCount: Number(data.reviewCount) || 10,
            operatingHours: data.operatingHours || 'Open 24 Hours',
            googleMapsUri: data.googleMapsUri || '',
            isApproved: Boolean(data.isApproved),
            chargers: Array.isArray(data.chargers) ? (data.chargers as ChargerBay[]) : [],
            source: 'firestore',
            createdAt: formatTimestamp(data.createdAt),
            updatedAt: formatTimestamp(data.updatedAt),
          };
        });
        onUpdate(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'stations');
      }
    );
  },

  /**
   * Admin-only: Imports or updates a station in Firestore /stations/{stationId}
   * adhering strictly to firebase-blueprint.json & firestore.rules validation.
   */
  async importOrSaveStation(station: Station): Promise<Station> {
    const safeId = sanitizeFirestoreId(station.id || station.googlePlaceId || 'st', 'st');
    const path = `stations/${safeId}`;
    const ref = doc(db, 'stations', safeId);

    const chargers: ChargerBay[] = (station.chargers || []).slice(0, 10).map((c, idx) => ({
      id: (c.id || `${safeId}-bay-${idx + 1}`).slice(0, 128),
      name: (c.name || `Bay ${idx + 1}`).slice(0, 100),
      connectorType: c.connectorType || 'CCS2',
      speedType: c.speedType || 'DC Fast',
      powerKw: Number(c.powerKw) || 60,
      pricePerKwh: Number(c.pricePerKwh) || 14,
      isAvailable: c.isAvailable !== false,
    }));

    const basePayload = {
      id: safeId,
      googlePlaceId: (station.googlePlaceId || safeId).slice(0, 200),
      name: (station.name || 'EV Charging Station').slice(0, 160),
      area: (station.area || 'Hyderabad').slice(0, 100),
      address: (station.address || 'Hyderabad').slice(0, 300),
      lat: Number(station.lat) || 17.4474,
      lng: Number(station.lng) || 78.3762,
      rating: Math.min(5, Math.max(0, Number(station.rating) || 4.5)),
      reviewCount: Math.max(0, Number(station.reviewCount) || 1),
      operatingHours: (station.operatingHours || 'Open 24 Hours').slice(0, 120),
      googleMapsUri: (station.googleMapsUri || '').slice(0, 500),
      isApproved: station.isApproved !== false,
      chargers,
    };

    try {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        await updateDoc(ref, {
          name: basePayload.name,
          area: basePayload.area,
          address: basePayload.address,
          lat: basePayload.lat,
          lng: basePayload.lng,
          rating: basePayload.rating,
          reviewCount: basePayload.reviewCount,
          operatingHours: basePayload.operatingHours,
          googleMapsUri: basePayload.googleMapsUri,
          isApproved: basePayload.isApproved,
          chargers: basePayload.chargers,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...basePayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      return {
        ...basePayload,
        source: 'firestore',
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  /**
   * Admin-only: Toggles station approval visibility.
   */
  async setStationApproval(station: Station, isApproved: boolean): Promise<void> {
    const path = `stations/${station.id}`;
    try {
      await updateDoc(doc(db, 'stations', station.id), {
        isApproved,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  /**
   * Admin-only: Deletes a station from Firestore.
   */
  async deleteStation(stationId: string): Promise<void> {
    const path = `stations/${stationId}`;
    try {
      await deleteDoc(doc(db, 'stations', stationId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },
};
