import React, { useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Zap,
} from 'lucide-react';
import {
  Booking,
  ChargerBay,
  ConnectorType,
  Station,
  UserProfile,
  UserRole,
} from '../types';
import {
  buildDefaultChargerBays,
  DEFAULT_CHARGER_PRESET,
  DefaultChargerPreset,
  sanitizeFirestoreId,
  searchRealEvStationsFromGooglePlaces,
} from '../services/googlePlacesService';

interface AdminPageProps {
  currentUser: UserProfile | null;
  firestoreStations: Station[];
  users: UserProfile[];
  bookings: Booking[];
  onImportOrSaveStation: (station: Station) => Promise<Station>;
  onToggleStationApproval: (station: Station, isApproved: boolean) => Promise<void>;
  onDeleteStation: (stationId: string) => Promise<void>;
  onUpdateUserRole: (uid: string, role: UserRole) => Promise<void>;
  onCancelBooking: (bookingId: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

const CONNECTORS: ConnectorType[] = [
  'CCS2',
  'Type 2',
  'CHAdeMO',
  'GB/T',
  'Bharat DC001',
  'Bharat AC001',
];

export const AdminPage: React.FC<AdminPageProps> = ({
  currentUser,
  firestoreStations,
  users,
  bookings,
  onImportOrSaveStation,
  onToggleStationApproval,
  onDeleteStation,
  onUpdateUserRole,
  onCancelBooking,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'import' | 'catalog' | 'bookings' | 'users'>(
    'import'
  );

  // Live Google Places Fetch State
  const [searchQuery, setSearchQuery] = useState('HITEC City Hyderabad');
  const [preset, setPreset] = useState<DefaultChargerPreset>(DEFAULT_CHARGER_PRESET);
  const [fetchingPlaces, setFetchingPlaces] = useState(false);
  const [fetchedPlaces, setFetchedPlaces] = useState<Station[]>([]);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [importingAll, setImportingAll] = useState(false);

  // Custom Station Form State
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customArea, setCustomArea] = useState('HITEC City');
  const [customAddress, setCustomAddress] = useState('');
  const [customLat, setCustomLat] = useState('17.4474');
  const [customLng, setCustomLng] = useState('78.3762');
  const [customKw, setCustomKw] = useState('60');
  const [customPrice, setCustomPrice] = useState('14');
  const [customConnector, setCustomConnector] = useState<ConnectorType>('CCS2');

  // Strict RBAC guard
  if (!currentUser || currentUser.role !== 'admin') {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-8 py-16 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-600 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
          Administrator Access Required
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          This portal is restricted to verified platform administrators.
        </p>
      </div>
    );
  }

  const importedIds = new Set(firestoreStations.map((s) => s.id));

  const handleFetchFromGoogleMaps = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setFetchingPlaces(true);
    try {
      const results = await searchRealEvStationsFromGooglePlaces({
        queryText: searchQuery.trim(),
        preset,
        maxResultCount: 12,
      });
      setFetchedPlaces(results);
      if (results.length === 0) {
        onNotify(`No EV charging stations found on Google Maps for "${searchQuery}".`);
      } else {
        onNotify(`Fetched ${results.length} real EV stations from Google Maps Places API.`);
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to fetch from Google Maps Places API.'
      );
    } finally {
      setFetchingPlaces(false);
    }
  };

  const handleImportSingle = async (st: Station) => {
    setImportingId(st.id);
    try {
      await onImportOrSaveStation(st);
      onNotify(`Imported "${st.name}" into Firestore catalog.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to import station.');
    } finally {
      setImportingId(null);
    }
  };

  const handleImportAllFetched = async () => {
    const unimported = fetchedPlaces.filter((p) => !importedIds.has(p.id));
    if (unimported.length === 0) {
      onNotify('All fetched stations are already in the Firestore catalog.');
      return;
    }
    setImportingAll(true);
    try {
      for (const st of unimported) {
        await onImportOrSaveStation(st);
      }
      onNotify(`Imported ${unimported.length} real EV stations into Firestore!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Batch import interrupted.');
    } finally {
      setImportingAll(false);
    }
  };

  const handleCreateCustomStation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim() || !customAddress.trim()) return;

    const stId = sanitizeFirestoreId(
      `${customArea}-${customName}`.toLowerCase(),
      'st'
    );
    const chargers: ChargerBay[] = buildDefaultChargerBays(stId, {
      fastKw: Number(customKw) || 60,
      fastPricePerKwh: Number(customPrice) || 14,
      fastConnector: customConnector,
      includeAcBay: true,
      acKw: 22,
      acPricePerKwh: 11,
    });

    const newStation: Station = {
      id: stId,
      googlePlaceId: stId,
      name: customName.trim(),
      area: customArea.trim() || 'Hyderabad',
      address: customAddress.trim(),
      lat: Number(customLat) || 17.4474,
      lng: Number(customLng) || 78.3762,
      rating: 4.8,
      reviewCount: 1,
      operatingHours: 'Open 24 Hours',
      googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${customLat},${customLng}`,
      isApproved: true,
      chargers,
    };

    await onImportOrSaveStation(newStation);
    onNotify(`Created station "${newStation.name}" in Firestore.`);
    setCustomName('');
    setCustomAddress('');
    setShowCustomForm(false);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 pb-20 md:pb-12 space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            <ShieldCheck className="w-4 h-4" />
            <span>Admin Portal & Real EV Data Importer</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">
            Station Catalog & Booking Control
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Fetch real-world EV charging stations from Google Maps Places API and manage Firestore records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('import')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
              activeTab === 'import'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            1. Import Real Stations
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
              activeTab === 'catalog'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            2. Firestore Catalog ({firestoreStations.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('bookings')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
              activeTab === 'bookings'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            3. All Bookings ({bookings.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
              activeTab === 'users'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            4. Users ({users.length})
          </button>
        </div>
      </div>

      {/* TAB 1: Live Google Maps Places EV Station Importer */}
      {activeTab === 'import' && (
        <div className="space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              <span>Fetch Real EV Charging Stations via Google Maps Places API</span>
            </h2>

            <form
              onSubmit={handleFetchFromGoogleMaps}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
            >
              <div className="md:col-span-5">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Target City, Neighborhood, or Corridor
                </label>
                <div className="relative">
                  <Compass className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="e.g. HITEC City Hyderabad, Jubilee Hills, Bengaluru..."
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Default Fast Connector
                </label>
                <select
                  value={preset.fastConnector}
                  onChange={(e) =>
                    setPreset((p) => ({
                      ...p,
                      fastConnector: e.target.value as ConnectorType,
                    }))
                  }
                  className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {CONNECTORS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Default Power (kW)
                </label>
                <input
                  type="number"
                  min={7}
                  max={350}
                  value={preset.fastKw}
                  onChange={(e) =>
                    setPreset((p) => ({ ...p, fastKw: Number(e.target.value) || 60 }))
                  }
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="md:col-span-1">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  ₹/kWh
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={preset.fastPricePerKwh}
                  onChange={(e) =>
                    setPreset((p) => ({
                      ...p,
                      fastPricePerKwh: Number(e.target.value) || 14,
                    }))
                  }
                  className="w-full px-2.5 py-2 text-xs sm:text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={fetchingPlaces}
                  className="w-full py-2.5 px-4 text-xs sm:text-sm font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white cursor-pointer"
                >
                  {fetchingPlaces ? 'Searching...' : 'Search Places'}
                </button>
              </div>
            </form>
          </div>

          {/* Fetched Results Table */}
          {fetchedPlaces.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Live Google Maps Places Results ({fetchedPlaces.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Click "Import to Catalog" on individual stations or import all at once into Firestore.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={importingAll}
                  onClick={handleImportAllFetched}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {importingAll ? 'Importing All...' : 'Import All to Firestore'}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {fetchedPlaces.map((st) => {
                  const isAlreadyImported = importedIds.has(st.id);
                  return (
                    <div
                      key={st.id}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                          {st.area} · ★ {st.rating} ({st.reviewCount})
                        </div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {st.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                          {st.address}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          GPS: {st.lat.toFixed(4)}, {st.lng.toFixed(4)} · {st.chargers.length} Bays ({preset.fastConnector} {preset.fastKw}kW)
                        </div>
                      </div>

                      <div className="shrink-0">
                        {isAlreadyImported ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Imported</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={importingId === st.id}
                            onClick={() => handleImportSingle(st)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-emerald-600 text-white hover:opacity-90 cursor-pointer"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>
                              {importingId === st.id ? 'Saving...' : 'Import'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Firestore Station Catalog */}
      {activeTab === 'catalog' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Firestore Station Catalog ({firestoreStations.length})
              </h2>
              <p className="text-xs text-slate-500">
                Stations stored in Firestore can be booked by any authenticated user.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCustomForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showCustomForm ? 'Hide Manual Form' : 'Add Station Manually'}</span>
            </button>
          </div>

          {showCustomForm && (
            <form
              onSubmit={handleCreateCustomStation}
              className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"
            >
              <div>
                <label className="block font-semibold mb-1">Station Name</label>
                <input
                  type="text"
                  required
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="e.g. Madhapur Metro Fast Hub"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Area / Neighborhood</label>
                <input
                  type="text"
                  required
                  value={customArea}
                  onChange={(e) => setCustomArea(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Street Address</label>
                <input
                  type="text"
                  required
                  value={customAddress}
                  onChange={(e) => setCustomAddress(e.target.value)}
                  placeholder="Full street address"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Latitude / Longitude</label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={customLat}
                    onChange={(e) => setCustomLat(e.target.value)}
                    className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                  />
                  <input
                    type="text"
                    value={customLng}
                    onChange={(e) => setCustomLng(e.target.value)}
                    className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Fast Connector & Power (kW)</label>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={customConnector}
                    onChange={(e) => setCustomConnector(e.target.value as ConnectorType)}
                    className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    {CONNECTORS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    value={customKw}
                    onChange={(e) => setCustomKw(e.target.value)}
                    className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                  />
                </div>
              </div>
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <label className="block font-semibold mb-1">Tariff (₹/kWh)</label>
                  <input
                    type="number"
                    value={customPrice}
                    onChange={(e) => setCustomPrice(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                >
                  Save Station
                </button>
              </div>
            </form>
          )}

          {firestoreStations.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No stations imported into Firestore yet. Use the "1. Import Real Stations" tab to fetch and import real EV stations from Google Maps.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {firestoreStations.map((st) => (
                <div
                  key={st.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-900 dark:text-white">
                        {st.name}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${
                          st.isApproved
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {st.isApproved ? 'Published' : 'Hidden'}
                      </span>
                    </div>
                    <div className="text-slate-500">
                      {st.area} · {st.address}
                    </div>
                    <div className="text-slate-400 font-mono">
                      {st.chargers.length} Bays ·{' '}
                      {st.chargers
                        .map((c) => `${c.connectorType} (${c.powerKw}kW @ ₹${c.pricePerKwh})`)
                        .join(', ')}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleStationApproval(st, !st.isApproved)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {st.isApproved ? 'Hide' : 'Publish'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteStation(st.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      title="Delete station"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: All Bookings */}
      {activeTab === 'bookings' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Zap className="w-4 h-4 text-emerald-600" />
            <span>Platform Bookings ({bookings.length})</span>
          </h2>

          {bookings.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              No bookings recorded in Firestore yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {bookings.map((bk) => (
                <div
                  key={bk.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {bk.stationName} · {bk.chargerName} ({bk.connectorType})
                    </div>
                    <div className="text-slate-500">
                      Driver: {bk.userName} ({bk.userEmail}) · ID: {bk.id}
                    </div>
                    <div className="font-mono text-slate-400">
                      {bk.date} at {bk.startTime} ({bk.durationMinutes}m) · ₹{bk.totalAmount}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-1 rounded font-bold uppercase text-[10px] ${
                        bk.status === 'confirmed'
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      {bk.status}
                    </span>
                    {bk.status === 'confirmed' && (
                      <button
                        type="button"
                        onClick={() => onCancelBooking(bk.id)}
                        className="px-2.5 py-1 rounded border border-rose-200 text-rose-600 font-semibold hover:bg-rose-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Users & Role Control */}
      {activeTab === 'users' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-600" />
            <span>Registered Users & Role Security ({users.length})</span>
          </h2>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {users.map((u) => (
              <div
                key={u.uid}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {u.displayName}
                  </div>
                  <div className="text-slate-500">{u.email}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-1 rounded font-bold uppercase text-[10px] ${
                      u.role === 'admin'
                        ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {u.role}
                  </span>
                  {u.uid !== currentUser.uid && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateUserRole(u.uid, u.role === 'admin' ? 'user' : 'admin')
                      }
                      className="px-3 py-1 rounded border border-slate-200 dark:border-slate-700 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {u.role === 'admin' ? 'Demote to User' : 'Promote to Admin'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
