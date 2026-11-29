import React, { useState } from 'react';
import {
  Compass,
  ExternalLink,
  List,
  LocateFixed,
  Map as MapIcon,
  Navigation,
  Search,
  Sparkles,
  Zap,
} from 'lucide-react';
import { StationMap } from '../components/StationMap';
import {
  ChargingSpeed,
  ConnectorType,
  Station,
  StationFilterState,
  UserProfile,
} from '../types';
import { filterAndSortStations } from '../utils/calculations';

export type LocationPermissionStatus =
  | 'detecting'
  | 'granted'
  | 'prompt'
  | 'denied'
  | 'unsupported';

interface DiscoverPageProps {
  stations: Station[];
  filters: StationFilterState;
  onChangeFilters: React.Dispatch<React.SetStateAction<StationFilterState>>;
  userLocation: { lat: number; lng: number; label: string };
  locationPermission: LocationPermissionStatus;
  onUseMyLocation: () => void;
  locating: boolean;
  isFetchingLivePlaces: boolean;
  onFetchLiveGooglePlaces: (
    areaQuery: string,
    coordsOverride?: { lat: number; lng: number }
  ) => Promise<void>;
  currentUser: UserProfile | null;
  onBookStation: (station: Station) => void;
  hasGoogleMapsApiKey: boolean;
}

const ALL_CONNECTORS: ConnectorType[] = [
  'CCS2',
  'Type 2',
  'CHAdeMO',
  'GB/T',
  'Bharat DC001',
  'Bharat AC001',
];

const ALL_SPEEDS: ChargingSpeed[] = ['DC Fast', 'AC Slow'];

export const DiscoverPage: React.FC<DiscoverPageProps> = ({
  stations,
  filters,
  onChangeFilters,
  userLocation,
  locationPermission,
  onUseMyLocation,
  locating,
  isFetchingLivePlaces,
  onFetchLiveGooglePlaces,
  onBookStation,
  hasGoogleMapsApiKey,
}) => {
  const [viewMode, setViewMode] = useState<'split' | 'list' | 'map'>('split');
  const [selectedMapStationId, setSelectedMapStationId] = useState<string | null>(
    stations[0]?.id ?? null
  );
  const [livePlaceAreaInput, setLivePlaceAreaInput] = useState('Hyderabad');

  const filteredStations = filterAndSortStations(stations, filters, userLocation);

  const toggleConnector = (conn: ConnectorType) => {
    onChangeFilters((prev) => ({
      ...prev,
      connectorTypes: prev.connectorTypes.includes(conn)
        ? prev.connectorTypes.filter((c) => c !== conn)
        : [...prev.connectorTypes, conn],
    }));
  };

  const toggleSpeed = (spd: ChargingSpeed) => {
    onChangeFilters((prev) => ({
      ...prev,
      speedTypes: prev.speedTypes.includes(spd)
        ? prev.speedTypes.filter((s) => s !== spd)
        : [...prev.speedTypes, spd],
    }));
  };

  const handleLiveSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!livePlaceAreaInput.trim()) return;
    await onFetchLiveGooglePlaces(livePlaceAreaInput.trim());
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6 pb-20 md:pb-10 space-y-5">
      {/* Auto-Detect Location Permission Bar (shown when permission is prompt or denied) */}
      {(locationPermission === 'prompt' || locationPermission === 'denied') && (
        <div className="bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-emerald-950 dark:text-emerald-200">
            <Navigation className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              {locationPermission === 'denied'
                ? 'Location permission is blocked in your browser settings. Enable location access or click Detect Device Location to find EV chargers closest to you.'
                : 'Allow device location permission to automatically center the map and load EV charging stations around your current GPS coordinates.'}
            </span>
          </div>
          <button
            type="button"
            onClick={onUseMyLocation}
            disabled={locating}
            className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LocateFixed className={`w-3.5 h-3.5 ${locating ? 'animate-spin' : ''}`} />
            <span>{locating ? 'Detecting GPS...' : 'Allow & Auto-Detect Location'}</span>
          </button>
        </div>
      )}

      {/* Top Search & Live Google Maps Places Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                EV Charging Station Discovery
              </h1>
              {locationPermission === 'granted' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-md bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  GPS Auto-Detected
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Showing {filteredStations.length} stations near {userLocation.label} (
              {userLocation.lat.toFixed(3)}, {userLocation.lng.toFixed(3)})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onUseMyLocation}
              disabled={locating}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-emerald-500 transition-colors cursor-pointer"
            >
              <LocateFixed
                className={`w-3.5 h-3.5 text-emerald-600 ${locating ? 'animate-spin' : ''}`}
              />
              <span>
                {locating
                  ? 'Detecting Device GPS...'
                  : locationPermission === 'granted'
                  ? 'Refresh My GPS'
                  : 'Detect My Location'}
              </span>
            </button>

            {/* View Toggle */}
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('split')}
                className={`hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  viewMode === 'split'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                <span>Split</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>List</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  viewMode === 'map'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                <span>Map</span>
              </button>
            </div>
          </div>
        </div>

        {/* Filter & Live Google Places Lookup Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filters.searchQuery}
              onChange={(e) =>
                onChangeFilters((prev) => ({ ...prev, searchQuery: e.target.value }))
              }
              placeholder="Filter loaded stations by name, area, or connector..."
              aria-label="Filter stations"
              className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
            />
          </div>

          <form
            onSubmit={handleLiveSearchSubmit}
            className="lg:col-span-5 flex items-center gap-2"
          >
            <div className="relative flex-1">
              <Compass className="w-4 h-4 text-emerald-600 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={livePlaceAreaInput}
                onChange={(e) => setLivePlaceAreaInput(e.target.value)}
                placeholder="City or area (e.g. HITEC City, Bengaluru, Mumbai)..."
                aria-label="Search real EV stations on Google Maps"
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <button
              type="submit"
              disabled={isFetchingLivePlaces}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isFetchingLivePlaces ? 'Fetching...' : 'Fetch Live Places'}</span>
            </button>
          </form>

          <div className="lg:col-span-2 flex items-center justify-end">
            <select
              aria-label="Sort stations by"
              value={filters.sortBy}
              onChange={(e) =>
                onChangeFilters((prev) => ({
                  ...prev,
                  sortBy: e.target.value as StationFilterState['sortBy'],
                }))
              }
              className="w-full px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
            >
              <option value="distance">Sort: Nearest</option>
              <option value="price">Sort: Lowest Tariff</option>
              <option value="rating">Sort: Highest Rated</option>
            </select>
          </div>
        </div>

        {/* Clean Connector & Speed Filter Bar */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-400 mr-1">Connectors:</span>
            {ALL_CONNECTORS.map((conn) => {
              const active = filters.connectorTypes.includes(conn);
              return (
                <button
                  key={conn}
                  type="button"
                  onClick={() => toggleConnector(conn)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {conn}
                </button>
              );
            })}

            <span className="text-[11px] font-semibold text-slate-400 ml-2 mr-1">Speed:</span>
            {ALL_SPEEDS.map((spd) => {
              const active = filters.speedTypes.includes(spd);
              return (
                <button
                  key={spd}
                  type="button"
                  onClick={() => toggleSpeed(spd)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {spd}
                </button>
              );
            })}
          </div>

          {(filters.connectorTypes.length > 0 ||
            filters.speedTypes.length > 0 ||
            filters.searchQuery) && (
            <button
              type="button"
              onClick={() =>
                onChangeFilters({
                  searchQuery: '',
                  connectorTypes: [],
                  speedTypes: [],
                  onlyAvailableNow: false,
                  sortBy: 'distance',
                })
              }
              className="text-xs font-semibold text-slate-500 hover:text-emerald-600 cursor-pointer"
            >
              Clear Filters
            </button>
          )}
        </div>
      </div>

      {/* Main Content Split View: Station List + Interactive Google Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {viewMode !== 'map' && (
          <div
            className={`${
              viewMode === 'list' ? 'lg:col-span-12' : 'lg:col-span-6'
            } space-y-3`}
          >
            {filteredStations.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
                <p className="text-base font-bold text-slate-900 dark:text-white">
                  {isFetchingLivePlaces
                    ? 'Fetching real EV charging stations near you...'
                    : 'No EV stations match your current filters.'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Use the "Fetch Live Places" search above or click "Detect My Location" to load real EV charging stations around you.
                </p>
              </div>
            ) : (
              <div
                className={
                  viewMode === 'list'
                    ? 'grid grid-cols-1 md:grid-cols-2 gap-4'
                    : 'space-y-3'
                }
              >
                {filteredStations.map((st) => {
                  const uniqueConnectors = Array.from(
                    new Set(st.chargers.map((c) => c.connectorType))
                  );
                  const isSelected = selectedMapStationId === st.id;

                  return (
                    <article
                      key={st.id}
                      onMouseEnter={() => setSelectedMapStationId(st.id)}
                      className={`bg-white dark:bg-slate-900 border rounded-xl p-4 transition-all ${
                        isSelected
                          ? 'border-emerald-500 ring-1 ring-emerald-500/30'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                            <span>{st.area}</span>
                            <span>·</span>
                            <span className="font-mono tabular-nums">{st.distanceKm} km</span>
                            <span>·</span>
                            <span>★ {st.rating}</span>
                            {st.source === 'firestore' && (
                              <span className="px-1.5 py-0.5 text-[10px] rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                Verified Catalog
                              </span>
                            )}
                          </div>
                          <h2 className="text-base font-bold text-slate-900 dark:text-white truncate mt-0.5">
                            {st.name}
                          </h2>
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                            {st.address}
                          </p>
                        </div>

                        <div className="text-right shrink-0 font-mono tabular-nums">
                          <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                            ₹{st.lowestPrice}
                            <span className="text-[11px] font-normal text-slate-500">/kWh</span>
                          </div>
                          <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                            Up to {st.maxKw} kW
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                            <Zap className="w-3.5 h-3.5" />
                            {st.availableCount}/{st.chargers.length} Bays
                          </span>
                          <span className="text-slate-300 dark:text-slate-700">·</span>
                          <span className="text-slate-600 dark:text-slate-300 font-medium">
                            {uniqueConnectors.join(' · ')}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          {st.googleMapsUri && (
                            <a
                              href={st.googleMapsUri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              <span>Directions</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => onBookStation(st)}
                            className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer"
                          >
                            Book Slot
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Right Column: Interactive Google Map */}
        {viewMode !== 'list' && (
          <div
            className={`${
              viewMode === 'map' ? 'lg:col-span-12' : 'lg:col-span-6'
            } lg:sticky lg:top-20`}
          >
            <StationMap
              stations={filteredStations}
              userLocation={userLocation}
              selectedStationId={selectedMapStationId}
              onSelectStation={(stId) => setSelectedMapStationId(stId)}
              onOpenBooking={(stId) => {
                const target = stations.find((s) => s.id === stId);
                if (target) onBookStation(target);
              }}
              hasApiKey={hasGoogleMapsApiKey}
            />
          </div>
        )}
      </div>
    </div>
  );
};
