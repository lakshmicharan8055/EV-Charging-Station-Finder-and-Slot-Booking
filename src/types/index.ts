export type UserRole = 'user' | 'admin';

export type ConnectorType =
  | 'CCS2'
  | 'Type 2'
  | 'CHAdeMO'
  | 'GB/T'
  | 'Bharat DC001'
  | 'Bharat AC001';

export type ChargingSpeed = 'AC Slow' | 'DC Fast';

export interface ChargerBay {
  id: string;
  name: string;
  connectorType: ConnectorType;
  speedType: ChargingSpeed;
  powerKw: number;
  pricePerKwh: number;
  isAvailable: boolean;
}

export interface Station {
  id: string;
  googlePlaceId: string;
  name: string;
  area: string;
  address: string;
  lat: number;
  lng: number;
  rating: number;
  reviewCount: number;
  operatingHours: string;
  googleMapsUri?: string;
  isApproved: boolean;
  chargers: ChargerBay[];
  source?: 'firestore' | 'google_places';
  createdAt?: string;
  updatedAt?: string;
}

export type BookingStatus = 'confirmed' | 'cancelled' | 'completed';

export interface Booking {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  stationId: string;
  stationName: string;
  stationAddress: string;
  chargerId: string;
  chargerName: string;
  connectorType: ConnectorType;
  powerKw: number;
  pricePerKwh: number;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  durationMinutes: 30 | 60 | 90 | 120;
  totalAmount: number;
  status: BookingStatus;
  qrPayload: string;
  createdAt: string;
  updatedAt?: string;
}

export interface OccupiedSlot {
  id: string;
  bookingId: string;
  userId: string;
  stationId: string;
  chargerId: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  durationMinutes: 30 | 60 | 90 | 120;
  status: 'confirmed' | 'cancelled';
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: UserRole;
  createdAt: string;
  updatedAt?: string;
}

export interface StationFilterState {
  searchQuery: string;
  connectorTypes: ConnectorType[];
  speedTypes: ChargingSpeed[];
  onlyAvailableNow: boolean;
  sortBy: 'distance' | 'price' | 'rating';
}
