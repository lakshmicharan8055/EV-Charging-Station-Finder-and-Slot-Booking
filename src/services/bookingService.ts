import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { Booking, ConnectorType, OccupiedSlot, Station, UserProfile } from '../types';
import { doIntervalsOverlap, timeToMinutes } from '../utils/calculations';

function formatTimestamp(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export const bookingService = {
  /**
   * Subscribes to non-PII occupied slots in /occupied_slots so any user can see real-time booked slots
   * on the booking time-slot grid without exposing other users' PII.
   */
  subscribeToOccupiedSlots(onUpdate: (slots: OccupiedSlot[]) => void): () => void {
    const q = query(
      collection(db, 'occupied_slots'),
      where('status', '==', 'confirmed')
    );

    return onSnapshot(
      q,
      (snapshot) => {
        const list: OccupiedSlot[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: data.id || d.id,
            bookingId: data.bookingId || d.id,
            userId: data.userId,
            stationId: data.stationId,
            chargerId: data.chargerId,
            date: data.date,
            startTime: data.startTime,
            durationMinutes: data.durationMinutes,
            status: data.status === 'cancelled' ? 'cancelled' : 'confirmed',
          };
        });
        onUpdate(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'occupied_slots');
      }
    );
  },

  /**
   * Subscribes to the signed-in user's bookings (or all bookings if signed in as the bootstrapped admin).
   */
  subscribeToBookings(
    currentUser: UserProfile | null,
    onUpdate: (bookings: Booking[]) => void
  ): () => void {
    if (!currentUser) {
      onUpdate([]);
      return () => {};
    }

    const isBootstrapAdmin =
      currentUser.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

    const q = isBootstrapAdmin
      ? collection(db, 'bookings')
      : query(collection(db, 'bookings'), where('userId', '==', currentUser.uid));

    return onSnapshot(
      q,
      (snapshot) => {
        const list: Booking[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            return {
              id: data.id || d.id,
              userId: data.userId,
              userName: data.userName,
              userEmail: data.userEmail,
              stationId: data.stationId,
              stationName: data.stationName,
              stationAddress: data.stationAddress,
              chargerId: data.chargerId,
              chargerName: data.chargerName,
              connectorType: data.connectorType as ConnectorType,
              powerKw: Number(data.powerKw) || 60,
              pricePerKwh: Number(data.pricePerKwh) || 14,
              date: data.date,
              startTime: data.startTime,
              durationMinutes: data.durationMinutes,
              totalAmount: Number(data.totalAmount) || 0,
              status: data.status,
              qrPayload: data.qrPayload,
              createdAt: formatTimestamp(data.createdAt),
              updatedAt: formatTimestamp(data.updatedAt),
            };
          })
          .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
        onUpdate(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'bookings');
      }
    );
  },

  /**
   * Creates a new booking atomically across /bookings/{bookingId} and /occupied_slots/{bookingId}.
   * Validates that no active occupied slot overlaps the requested time interval.
   */
  async createBooking(params: {
    user: UserProfile;
    station: Station;
    chargerId: string;
    chargerName: string;
    connectorType: ConnectorType;
    powerKw: number;
    pricePerKwh: number;
    date: string;
    startTime: string;
    durationMinutes: 30 | 60 | 90 | 120;
    totalAmount: number;
    occupiedSlots: OccupiedSlot[];
  }): Promise<{ booking?: Booking; error?: string }> {
    const reqStart = timeToMinutes(params.startTime);
    const reqEnd = reqStart + params.durationMinutes;

    const hasConflict = params.occupiedSlots.some((slot) => {
      if (
        slot.status !== 'confirmed' ||
        slot.stationId !== params.station.id ||
        slot.chargerId !== params.chargerId ||
        slot.date !== params.date
      ) {
        return false;
      }
      const sStart = timeToMinutes(slot.startTime);
      const sEnd = sStart + slot.durationMinutes;
      return doIntervalsOverlap(reqStart, reqEnd, sStart, sEnd);
    });

    if (hasConflict) {
      return {
        error: 'This charger time slot is already reserved. Please select another time or bay.',
      };
    }

    // Verify that the station exists in Firestore /stations/{stationId} as required by firestore.rules
    const stationRef = doc(db, 'stations', params.station.id);
    try {
      const stationSnap = await getDoc(stationRef);
      if (!stationSnap.exists()) {
        return {
          error:
            'This station comes from live Google Maps preview and has not been imported into the catalog yet. Ask an Admin to import it first.',
        };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `stations/${params.station.id}`);
    }

    const bookingId = `CS-${Date.now().toString(36).toUpperCase()}-${Math.floor(
      1000 + Math.random() * 9000
    )}`;

    const qrPayload = JSON.stringify({
      bookingId,
      stationId: params.station.id,
      chargerId: params.chargerId,
      date: params.date,
      startTime: params.startTime,
      duration: params.durationMinutes,
      user: params.user.email,
    }).slice(0, 490);

    const bookingDocData = {
      id: bookingId,
      userId: params.user.uid,
      userName: (params.user.displayName || 'EV Driver').slice(0, 100),
      userEmail: (params.user.email || 'user@example.com').slice(0, 200),
      stationId: params.station.id.slice(0, 128),
      stationName: params.station.name.slice(0, 160),
      stationAddress: params.station.address.slice(0, 300),
      chargerId: params.chargerId.slice(0, 128),
      chargerName: params.chargerName.slice(0, 100),
      connectorType: params.connectorType,
      powerKw: Number(params.powerKw) || 60,
      pricePerKwh: Number(params.pricePerKwh) || 14,
      date: params.date,
      startTime: params.startTime,
      durationMinutes: params.durationMinutes,
      totalAmount: Math.max(0, Math.round(params.totalAmount)),
      status: 'confirmed' as const,
      qrPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const occupiedSlotDocData = {
      id: bookingId,
      bookingId,
      userId: params.user.uid,
      stationId: params.station.id.slice(0, 128),
      chargerId: params.chargerId.slice(0, 128),
      date: params.date,
      startTime: params.startTime,
      durationMinutes: params.durationMinutes,
      status: 'confirmed' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'bookings', bookingId), bookingDocData);
      batch.set(doc(db, 'occupied_slots', bookingId), occupiedSlotDocData);
      await batch.commit();

      return {
        booking: {
          ...bookingDocData,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `bookings/${bookingId}`);
    }
  },

  /**
   * Cancels an active booking atomically across /bookings/{bookingId} and /occupied_slots/{bookingId}.
   */
  async cancelBooking(bookingId: string): Promise<void> {
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'bookings', bookingId), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'occupied_slots', bookingId), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `bookings/${bookingId}`);
    }
  },
};
