import React, { Component, ErrorInfo, ReactNode, useCallback, useEffect, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  InfoWindow,
  Map as GoogleMap,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { ExternalLink, MapPin, Navigation, Zap } from 'lucide-react';
import { Station } from '../types';

export interface EnrichedStation extends Station {
  distanceKm: number;
  lowestPrice: number;
  maxKw: number;
  availableCount: number;
}

interface StationMapProps {
  stations: EnrichedStation[];
  userLocation: { lat: number; lng: number };
  selectedStationId: string | null;
  onSelectStation: (stationId: string) => void;
  onOpenBooking: (stationId: string) => void;
  hasApiKey: boolean;
}

interface MapErrorBoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface MapErrorBoundaryState {
  hasMapCrash: boolean;
}

class LocalMapErrorBoundary extends Component<MapErrorBoundaryProps, MapErrorBoundaryState> {
  public state: MapErrorBoundaryState = { hasMapCrash: false };

  public static getDerivedStateFromError(): MapErrorBoundaryState {
    return { hasMapCrash: true };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn('Google Maps canvas degraded to interactive grid view:', error.message, info);
  }

  public render() {
    if (this.state.hasMapCrash) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

interface StationMarkerItemProps {
  station: EnrichedStation;
  isSelected: boolean;
  isActiveInfo: boolean;
  onMarkerClick: (stationId: string) => void;
  onCloseInfo: () => void;
  onSelectStation: (stationId: string) => void;
  onOpenBooking: (stationId: string) => void;
}

const StationMarkerItem: React.FC<StationMarkerItemProps> = ({
  station,
  isSelected,
  isActiveInfo,
  onMarkerClick,
  onCloseInfo,
  onSelectStation,
  onOpenBooking,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const hasAvailable = station.availableCount > 0;

  if (!Number.isFinite(station.lat) || !Number.isFinite(station.lng)) {
    return null;
  }

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: Number(station.lat), lng: Number(station.lng) }}
        title={`${station.name} · ${station.maxKw}kW · ₹${station.lowestPrice}/kWh`}
        onClick={() => onMarkerClick(station.id)}
      >
        <div
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-white border-2 border-white shadow-md transition-transform cursor-pointer whitespace-nowrap ${
            isSelected || isActiveInfo
              ? 'bg-emerald-700 scale-110 ring-2 ring-emerald-400'
              : hasAvailable
              ? 'bg-emerald-600 hover:scale-105'
              : 'bg-slate-600'
          }`}
        >
          <span>⚡ {station.maxKw}kW</span>
          <span className="opacity-90">· ₹{station.lowestPrice}</span>
        </div>
      </AdvancedMarker>

      {isActiveInfo && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={onCloseInfo}>
          <div className="p-1 text-slate-900 font-sans min-w-[210px]">
            <div className="text-[11px] font-bold text-emerald-700 mb-0.5">
              {station.area} · {station.distanceKm} km
            </div>
            <div className="text-sm font-bold text-slate-900 leading-snug mb-1">
              {station.name}
            </div>
            <div className="text-xs text-slate-600 mb-2.5">
              {station.availableCount}/{station.chargers.length} Bays · From ₹
              {station.lowestPrice}/kWh · ★ {station.rating}
            </div>
            <div className="flex items-center gap-1.5">
              {station.googleMapsUri && (
                <a
                  href={station.googleMapsUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-semibold border border-slate-300"
                >
                  <span>Directions</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  onSelectStation(station.id);
                  onOpenBooking(station.id);
                }}
                className="flex-1 px-2.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
              >
                Book Slot
              </button>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface MapInnerContentProps {
  stations: EnrichedStation[];
  userLocation: { lat: number; lng: number };
  selectedStationId: string | null;
  activeInfoStationId: string | null;
  onMarkerClick: (stationId: string) => void;
  onCloseInfo: () => void;
  onSelectStation: (stationId: string) => void;
  onOpenBooking: (stationId: string) => void;
}

/**
 * Only renders <AdvancedMarker> elements after `useMap()` is ready and `useApiLoadingStatus()`
 * confirms the Google Maps JS SDK loaded without `AUTH_FAILURE` / `InvalidKeyMapError`.
 * This completely prevents the `Cannot read properties of undefined (reading 'get')` crash on Vercel.
 */
const MapInnerContent: React.FC<MapInnerContentProps> = ({
  stations,
  userLocation,
  selectedStationId,
  activeInfoStationId,
  onMarkerClick,
  onCloseInfo,
  onSelectStation,
  onOpenBooking,
}) => {
  const map = useMap();
  const apiStatus = useApiLoadingStatus();

  useEffect(() => {
    if (!map || !selectedStationId) return;
    const target = stations.find((s) => s.id === selectedStationId);
    if (target && Number.isFinite(target.lat) && Number.isFinite(target.lng)) {
      map.panTo({ lat: target.lat, lng: target.lng });
    }
  }, [map, selectedStationId, stations]);

  useEffect(() => {
    if (!map || !Number.isFinite(userLocation.lat) || !Number.isFinite(userLocation.lng)) return;
    map.panTo({ lat: userLocation.lat, lng: userLocation.lng });
  }, [map, userLocation.lat, userLocation.lng]);

  // Do NOT mount AdvancedMarker until the Google Map instance is initialized and loaded
  if (!map || apiStatus !== APILoadingStatus.LOADED) {
    return null;
  }

  return (
    <>
      {Number.isFinite(userLocation.lat) && Number.isFinite(userLocation.lng) && (
        <AdvancedMarker
          position={{ lat: Number(userLocation.lat), lng: Number(userLocation.lng) }}
          title="Your Device Location"
        >
          <div className="w-5 h-5 rounded-full bg-sky-600 border-2 border-white shadow-md flex items-center justify-center">
            <div className="w-2 h-2 rounded-full bg-white animate-pulse" />
          </div>
        </AdvancedMarker>
      )}

      {stations.map((st) => (
        <StationMarkerItem
          key={st.id}
          station={st}
          isSelected={st.id === selectedStationId}
          isActiveInfo={st.id === activeInfoStationId}
          onMarkerClick={onMarkerClick}
          onCloseInfo={onCloseInfo}
          onSelectStation={onSelectStation}
          onOpenBooking={onOpenBooking}
        />
      ))}
    </>
  );
};

const InteractiveRadarFallback: React.FC<{
  stations: EnrichedStation[];
  userLocation: { lat: number; lng: number };
  selectedStationId: string | null;
  onSelectStation: (stationId: string) => void;
  onOpenBooking: (stationId: string) => void;
}> = ({ stations, userLocation, selectedStationId, onSelectStation, onOpenBooking }) => {
  const activeStation =
    stations.find((s) => s.id === selectedStationId) || stations[0] || null;

  return (
    <div className="w-full h-full bg-slate-900 text-white p-5 flex flex-col justify-between relative overflow-hidden">
      {/* Subtle coordinate grid backdrop */}
      <div
        className="absolute inset-0 opacity-15 pointer-events-none"
        style={{
          backgroundImage:
            'radial-gradient(circle at 2px 2px, #10b981 1px, transparent 0)',
          backgroundSize: '28px 28px',
        }}
      />

      <div className="relative z-10 flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <div className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5" />
            <span>Interactive EV Station Grid</span>
          </div>
          <p className="text-[11px] text-slate-400 font-mono">
            GPS Center: {userLocation.lat.toFixed(4)}, {userLocation.lng.toFixed(4)}
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-md bg-slate-800 text-[11px] font-semibold text-slate-300 border border-slate-700">
          Add VITE_GOOGLE_MAPS_API_KEY in Vercel for map tiles
        </span>
      </div>

      {/* Interactive Pin Grid */}
      <div className="relative z-10 my-3 flex-1 overflow-y-auto pr-1">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {stations.map((st) => {
            const isSelected = activeStation?.id === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onSelectStation(st.id)}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-950/80 border-emerald-500 ring-1 ring-emerald-400'
                    : 'bg-slate-800/80 border-slate-700/80 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[11px] font-mono text-emerald-400 font-bold">
                  <span>⚡ {st.maxKw}kW</span>
                  <span>{st.distanceKm} km</span>
                </div>
                <div className="text-xs font-bold text-white truncate mt-1">
                  {st.name}
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {st.area} · ₹{st.lowestPrice}/kWh
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Station Quick Action Card */}
      {activeStation && (
        <div className="relative z-10 p-3.5 rounded-xl bg-slate-800/95 border border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-emerald-400">
              {activeStation.area} · {activeStation.distanceKm} km away · ★ {activeStation.rating}
            </div>
            <div className="text-sm font-bold text-white truncate">
              {activeStation.name}
            </div>
            <div className="text-xs text-slate-400 truncate">
              {activeStation.address}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {activeStation.googleMapsUri && (
              <a
                href={activeStation.googleMapsUri}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold"
              >
                <span>Open Maps</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            <button
              type="button"
              onClick={() => onOpenBooking(activeStation.id)}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
            >
              Book Slot
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const GoogleMapAuthenticatedCanvas: React.FC<{
  stations: EnrichedStation[];
  userLocation: { lat: number; lng: number };
  selectedStationId: string | null;
  activeInfoStationId: string | null;
  onMarkerClick: (stationId: string) => void;
  onCloseInfo: () => void;
  onSelectStation: (stationId: string) => void;
  onOpenBooking: (stationId: string) => void;
  fallbackView: ReactNode;
}> = ({
  stations,
  userLocation,
  selectedStationId,
  activeInfoStationId,
  onMarkerClick,
  onCloseInfo,
  onSelectStation,
  onOpenBooking,
  fallbackView,
}) => {
  const apiStatus = useApiLoadingStatus();
  if (
    apiStatus === APILoadingStatus.AUTH_FAILURE ||
    apiStatus === APILoadingStatus.FAILED
  ) {
    return <>{fallbackView}</>;
  }

  return (
    <>
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={{ lat: userLocation.lat, lng: userLocation.lng }}
        defaultZoom={12}
        gestureHandling="greedy"
        disableDefaultUI={false}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        className="w-full h-full"
      >
        <MapInnerContent
          stations={stations}
          userLocation={userLocation}
          selectedStationId={selectedStationId}
          activeInfoStationId={activeInfoStationId}
          onMarkerClick={onMarkerClick}
          onCloseInfo={onCloseInfo}
          onSelectStation={onSelectStation}
          onOpenBooking={onOpenBooking}
        />
      </GoogleMap>

      {/* Bottom Live Grid Status Overlay */}
      <div className="absolute bottom-3 left-3 z-[20] bg-white/95 dark:bg-slate-900/95 backdrop-blur px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-3 shadow-sm">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
          <Zap className="w-3.5 h-3.5 text-emerald-600" />
          Google Maps Live EV Network
        </span>
        <span>·</span>
        <span>{stations.length} Stations</span>
      </div>

      {/* Quick Instruction Pill */}
      <div className="absolute top-3 right-14 z-[20] hidden sm:flex items-center gap-2">
        <span className="bg-white/95 dark:bg-slate-900/95 backdrop-blur px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 shadow-sm">
          <Navigation className="w-3 h-3 text-emerald-600" />
          Click any kW pin to book
        </span>
      </div>
    </>
  );
};

export const StationMap: React.FC<StationMapProps> = ({
  stations,
  userLocation,
  selectedStationId,
  onSelectStation,
  onOpenBooking,
  hasApiKey,
}) => {
  const [activeInfoStationId, setActiveInfoStationId] = useState<string | null>(
    selectedStationId || (stations[0]?.id ?? null)
  );
  const [mapAuthError, setMapAuthError] = useState(false);

  useEffect(() => {
    if (selectedStationId) {
      setActiveInfoStationId(selectedStationId);
    }
  }, [selectedStationId]);

  useEffect(() => {
    const onAuthErr = () => setMapAuthError(true);
    window.addEventListener('gmp-map-auth-error', onAuthErr);
    return () => window.removeEventListener('gmp-map-auth-error', onAuthErr);
  }, []);

  const handleMarkerClick = useCallback(
    (stationId: string) => {
      setActiveInfoStationId(stationId);
      onSelectStation(stationId);
    },
    [onSelectStation]
  );

  const handleCloseInfo = useCallback(() => {
    setActiveInfoStationId(null);
  }, []);

  const shouldUseFallback = !hasApiKey || mapAuthError;

  const fallbackView = (
    <InteractiveRadarFallback
      stations={stations}
      userLocation={userLocation}
      selectedStationId={selectedStationId}
      onSelectStation={onSelectStation}
      onOpenBooking={onOpenBooking}
    />
  );

  return (
    <div
      data-testid="hyderabad-station-map"
      className="relative w-full h-[460px] lg:h-[620px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900"
    >
      {shouldUseFallback ? (
        fallbackView
      ) : (
        <LocalMapErrorBoundary fallback={fallbackView}>
          <GoogleMapAuthenticatedCanvas
            stations={stations}
            userLocation={userLocation}
            selectedStationId={selectedStationId}
            activeInfoStationId={activeInfoStationId}
            onMarkerClick={handleMarkerClick}
            onCloseInfo={handleCloseInfo}
            onSelectStation={onSelectStation}
            onOpenBooking={onOpenBooking}
            fallbackView={fallbackView}
          />
        </LocalMapErrorBoundary>
      )}
    </div>
  );
};
