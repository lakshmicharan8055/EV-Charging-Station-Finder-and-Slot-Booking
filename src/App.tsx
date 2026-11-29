/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { AuthModal } from './components/AuthModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppView, Navbar } from './components/Navbar';
import { AdminPage } from './pages/AdminPage';
import { BookingFlowModal } from './pages/BookingFlowModal';
import { DiscoverPage, LocationPermissionStatus } from './pages/DiscoverPage';
import { DriverDashboardPage } from './pages/DriverDashboardPage';
import { authService } from './services/authService';
import { bookingService } from './services/bookingService';
import { searchRealEvStationsFromGooglePlaces } from './services/googlePlacesService';
import { stationService } from './services/stationService';
import {
  Booking,
  OccupiedSlot,
  Station,
  StationFilterState,
  UserProfile,
} from './types';

const GOOGLE_MAPS_API_KEY = String(
  import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''
).trim();

const HAS_GOOGLE_MAPS_API_KEY =
  GOOGLE_MAPS_API_KEY.length > 10 &&
  GOOGLE_MAPS_API_KEY !== 'YOUR_GOOGLE_MAPS_API_KEY';

const MapsProviderWrapper: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  if (!HAS_GOOGLE_MAPS_API_KEY) {
    return <>{children}</>;
  }
  return (
    <APIProvider apiKey={GOOGLE_MAPS_API_KEY} language="en" region="IN">
      {children}
    </APIProvider>
  );
};

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('chargespot_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [activeView, setActiveView] = useState<AppView>('discover');
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);

  // Firestore & Live Google Places stations
  const [firestoreStations, setFirestoreStations] = useState<Station[]>([]);
  const [livePlacesStations, setLivePlacesStations] = useState<Station[]>([]);
  const [isFetchingLivePlaces, setIsFetchingLivePlaces] = useState(false);
  const hasAutoInitializedRef = useRef(false);

  // Firestore bookings & non-PII occupied slots
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [occupiedSlots, setOccupiedSlots] = useState<OccupiedSlot[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);

  // Modal states
  const [bookingModalStation, setBookingModalStation] = useState<Station | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  // User GPS location & permission state (defaulting to HITEC City, Hyderabad until device GPS resolves)
  const [userLocation, setUserLocation] = useState<{
    lat: number;
    lng: number;
    label: string;
  }>({
    lat: 17.4474,
    lng: 78.3762,
    label: 'HITEC City, Hyderabad',
  });
  const [locating, setLocating] = useState(false);
  const [locationPermission, setLocationPermission] =
    useState<LocationPermissionStatus>('detecting');

  // Filter state
  const [filters, setFilters] = useState<StationFilterState>({
    searchQuery: '',
    connectorTypes: [],
    speedTypes: [],
    onlyAvailableNow: false,
    sortBy: 'distance',
  });

  // Toast & Quota state
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    const handleQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 4000);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('chargespot_theme', theme);
  }, [theme]);

  // 1. Subscribe to Firebase Authentication
  useEffect(() => {
    const unsub = authService.subscribeToAuth((user, ready) => {
      setCurrentUser(user);
      setIsAuthReady(ready);
    });
    return () => unsub();
  }, []);

  // 2. Subscribe to Firestore Stations & Occupied Slots
  useEffect(() => {
    if (!isAuthReady) return;
    const unsubStations = stationService.subscribeToStations(currentUser, (list) => {
      setFirestoreStations(list);
    });
    const unsubSlots = bookingService.subscribeToOccupiedSlots((slots) => {
      setOccupiedSlots(slots);
    });
    return () => {
      unsubStations();
      unsubSlots();
    };
  }, [isAuthReady, currentUser]);

  // 3. Subscribe to Bookings & Users when signed in
  useEffect(() => {
    if (!isAuthReady || !currentUser) {
      setBookings([]);
      setUsers([]);
      return;
    }
    const unsubBookings = bookingService.subscribeToBookings(currentUser, (list) => {
      setBookings(list);
    });
    const unsubUsers = authService.subscribeToAllUsers(currentUser, (list) => {
      setUsers(list);
    });
    return () => {
      unsubBookings();
      unsubUsers();
    };
  }, [isAuthReady, currentUser]);

  // 4. Fetch live EV charging stations from Google Maps Places API (or OpenChargeMap fallback)
  const handleFetchLiveGooglePlaces = useCallback(
    async (
      areaQuery: string,
      coordsOverride?: { lat: number; lng: number }
    ) => {
      setIsFetchingLivePlaces(true);
      const centerCoords = coordsOverride || {
        lat: userLocation.lat,
        lng: userLocation.lng,
      };
      try {
        const places = await searchRealEvStationsFromGooglePlaces({
          queryText: areaQuery,
          center: centerCoords,
          maxResultCount: 12,
        });
        setLivePlacesStations(places);
        if (places.length > 0) {
          if (!coordsOverride) {
            setUserLocation({
              lat: places[0].lat,
              lng: places[0].lng,
              label: areaQuery,
            });
          }
          showToast(
            `Loaded ${places.length} real EV charging stations near ${areaQuery}.`
          );
        } else {
          showToast(`No EV stations found for "${areaQuery}".`);
        }
      } catch (err) {
        console.warn('Live Places fetch info:', err);
      } finally {
        setIsFetchingLivePlaces(false);
      }
    },
    [userLocation.lat, userLocation.lng, showToast]
  );

  // 5. Auto-Detect Device Location via Browser Permissions & Geolocation API
  const requestDeviceLocation = useCallback(
    (isAutoStartup = false) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setLocationPermission('unsupported');
        if (!isAutoStartup) {
          showToast('Geolocation is not supported by your browser.');
        } else {
          handleFetchLiveGooglePlaces('Hyderabad', { lat: 17.4474, lng: 78.3762 });
        }
        return;
      }

      setLocating(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLocating(false);
          setLocationPermission('granted');
          const coords = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          };
          setUserLocation({
            lat: coords.lat,
            lng: coords.lng,
            label: 'Your Device Location',
          });
          showToast('Location detected! Loading nearby EV charging stations.');
          handleFetchLiveGooglePlaces('EV charging station near me', coords);
        },
        (err) => {
          setLocating(false);
          if (err.code === err.PERMISSION_DENIED) {
            setLocationPermission('denied');
            if (!isAutoStartup) {
              showToast(
                'Location permission denied. Please allow location access in your browser site settings.'
              );
            }
          } else {
            setLocationPermission('prompt');
            if (!isAutoStartup) {
              showToast('Could not read GPS signal; showing default Hyderabad area.');
            }
          }
          if (isAutoStartup && firestoreStations.length === 0) {
            handleFetchLiveGooglePlaces('Hyderabad', { lat: 17.4474, lng: 78.3762 });
          }
        },
        {
          enableHighAccuracy: true,
          timeout: 6000,
          maximumAge: 60000,
        }
      );
    },
    [firestoreStations.length, handleFetchLiveGooglePlaces, showToast]
  );

  // Automatically check permission & request device GPS location on startup
  useEffect(() => {
    if (!isAuthReady || hasAutoInitializedRef.current) return;
    hasAutoInitializedRef.current = true;

    if (typeof navigator !== 'undefined' && 'permissions' in navigator) {
      navigator.permissions
        .query({ name: 'geolocation' as PermissionName })
        .then((status) => {
          if (status.state === 'granted') {
            setLocationPermission('granted');
            requestDeviceLocation(true);
          } else if (status.state === 'prompt') {
            setLocationPermission('prompt');
            // Trigger browser location permission prompt on load
            requestDeviceLocation(true);
          } else {
            setLocationPermission('denied');
            if (firestoreStations.length === 0) {
              handleFetchLiveGooglePlaces('Hyderabad', { lat: 17.4474, lng: 78.3762 });
            }
          }
          status.onchange = () => {
            if (status.state === 'granted') {
              setLocationPermission('granted');
              requestDeviceLocation(false);
            } else if (status.state === 'denied') {
              setLocationPermission('denied');
            }
          };
        })
        .catch(() => {
          requestDeviceLocation(true);
        });
    } else {
      requestDeviceLocation(true);
    }
  }, [
    isAuthReady,
    firestoreStations.length,
    handleFetchLiveGooglePlaces,
    requestDeviceLocation,
  ]);

  // Merge Firestore stations with any live Google Places / OpenChargeMap stations
  const combinedStations: Station[] = React.useMemo(() => {
    const mapById = new Map<string, Station>();
    for (const fsStation of firestoreStations) {
      mapById.set(fsStation.id, fsStation);
    }
    for (const lpStation of livePlacesStations) {
      if (!mapById.has(lpStation.id)) {
        mapById.set(lpStation.id, lpStation);
      }
    }
    return Array.from(mapById.values());
  }, [firestoreStations, livePlacesStations]);

  const handleSignInWithGoogle = async () => {
    const profile = await authService.signInWithGoogle();
    showToast(`Signed in as ${profile.displayName} (${profile.role.toUpperCase()}).`);
  };

  return (
    <ErrorBoundary>
      <MapsProviderWrapper>
        <div
          id="top"
          className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
        >
          {gmpQuotaExceeded && (
            <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
              <span>
                Google Maps Platform quota reached. If you are the app owner, visit{' '}
                <a
                  href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-semibold text-amber-950 hover:text-amber-800"
                >
                  maps developer site
                </a>{' '}
                for instructions to update your account.
              </span>
            </div>
          )}

          <Navbar
            activeView={activeView}
            onNavigate={(view) => {
              setActiveView(view);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            currentUser={currentUser}
            onOpenAuth={() => setIsAuthModalOpen(true)}
          />

          {/* Toast Notification */}
          {toastMessage && (
            <div
              role="status"
              aria-live="polite"
              className="fixed bottom-16 md:bottom-6 right-4 z-50 max-w-sm bg-slate-900 dark:bg-emerald-600 text-white px-4 py-3 rounded-xl shadow-lg border border-slate-700 dark:border-emerald-500 text-xs font-semibold flex items-center justify-between gap-3"
            >
              <span>{toastMessage}</span>
              <button
                type="button"
                onClick={() => setToastMessage(null)}
                className="text-slate-300 hover:text-white text-xs cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Main Content */}
          <main className="flex-1">
            {activeView === 'discover' && (
              <DiscoverPage
                stations={combinedStations}
                filters={filters}
                onChangeFilters={setFilters}
                userLocation={userLocation}
                locationPermission={locationPermission}
                onUseMyLocation={() => requestDeviceLocation(false)}
                locating={locating}
                isFetchingLivePlaces={isFetchingLivePlaces}
                onFetchLiveGooglePlaces={handleFetchLiveGooglePlaces}
                currentUser={currentUser}
                onBookStation={(station) => setBookingModalStation(station)}
                hasGoogleMapsApiKey={HAS_GOOGLE_MAPS_API_KEY}
              />
            )}

            {activeView === 'my-bookings' && (
              <DriverDashboardPage
                currentUser={currentUser}
                bookings={bookings}
                onSignIn={async () => setIsAuthModalOpen(true)}
                onCancelBooking={async (bookingId) => {
                  await bookingService.cancelBooking(bookingId);
                  showToast(`Booking ${bookingId} cancelled.`);
                }}
                onGoToDiscover={() => setActiveView('discover')}
              />
            )}

            {activeView === 'admin' && (
              <AdminPage
                currentUser={currentUser}
                firestoreStations={firestoreStations}
                users={users}
                bookings={bookings}
                onImportOrSaveStation={async (st) => {
                  const saved = await stationService.importOrSaveStation(st);
                  return saved;
                }}
                onToggleStationApproval={async (st, approved) => {
                  await stationService.setStationApproval(st, approved);
                  showToast(
                    `${st.name} ${approved ? 'published to map' : 'hidden from map'}.`
                  );
                }}
                onDeleteStation={async (stationId) => {
                  await stationService.deleteStation(stationId);
                  showToast('Station removed from Firestore catalog.');
                }}
                onUpdateUserRole={async (uid, newRole) => {
                  await authService.updateUserRole(uid, newRole);
                  showToast(`Updated user role to ${newRole.toUpperCase()}.`);
                }}
                onCancelBooking={async (bookingId) => {
                  await bookingService.cancelBooking(bookingId);
                  showToast(`Booking ${bookingId} cancelled by admin.`);
                }}
                onNotify={showToast}
              />
            )}
          </main>

          {/* Concise Footer */}
          <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-5 px-4 sm:px-8 mb-14 md:mb-0">
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
              <div>
                <span className="font-bold text-slate-900 dark:text-white">ChargeSpot</span> ·
                EV Charging Station Discovery & Slot Reservation
              </div>
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setActiveView('discover')}
                  className="hover:text-emerald-600 cursor-pointer"
                >
                  Find Chargers
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('my-bookings')}
                  className="hover:text-emerald-600 cursor-pointer"
                >
                  My Bookings
                </button>
                {currentUser?.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => setActiveView('admin')}
                    className="hover:text-emerald-600 cursor-pointer"
                  >
                    Admin Panel
                  </button>
                )}
              </div>
            </div>
          </footer>

          {/* Streamlined Slot Booking & QR Check-In Modal */}
          <BookingFlowModal
            isOpen={Boolean(bookingModalStation)}
            onClose={() => setBookingModalStation(null)}
            station={bookingModalStation}
            currentUser={currentUser}
            occupiedSlots={occupiedSlots}
            onSignInRequired={async () => {
              setIsAuthModalOpen(true);
            }}
            onAdminImportStation={async (st) => {
              const saved = await stationService.importOrSaveStation(st);
              setBookingModalStation(saved);
              return saved;
            }}
            onConfirmBooking={async (params) => {
              if (!currentUser) {
                return { error: 'Please sign in first.' };
              }
              const res = await bookingService.createBooking({
                user: currentUser,
                station: params.station,
                chargerId: params.chargerId,
                chargerName: params.chargerName,
                connectorType: params.connectorType,
                powerKw: params.powerKw,
                pricePerKwh: params.pricePerKwh,
                date: params.date,
                startTime: params.startTime,
                durationMinutes: params.durationMinutes,
                totalAmount: params.totalAmount,
                occupiedSlots,
              });
              if (res.booking) {
                showToast(`Slot reserved! Booking ID: ${res.booking.id}`);
              }
              return res;
            }}
            onGoToMyBookings={() => {
              setActiveView('my-bookings');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNotify={showToast}
          />

          {/* Firebase Google Sign-In & Role Modal */}
          <AuthModal
            isOpen={isAuthModalOpen}
            onClose={() => setIsAuthModalOpen(false)}
            currentUser={currentUser}
            onSignInWithGoogle={handleSignInWithGoogle}
            onLogout={async () => {
              await authService.logout();
              setActiveView('discover');
              showToast('Signed out.');
            }}
            theme={theme}
            onToggleTheme={() =>
              setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
            }
          />
        </div>
      </MapsProviderWrapper>
    </ErrorBoundary>
  );
}
