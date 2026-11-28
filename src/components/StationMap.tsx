import React, { useCallback, useEffect, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useAdvancedMarkerRef,
  useMap,
} from '@vis.gl/react-google-maps';
import { ExternalLink, Navigation, Zap } from 'lucide-react';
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

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: station.lat, lng: station.lng }}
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

interface MapCameraSyncProps {
  stations: EnrichedStation[];
  selectedStationId: string | null;
  userLocation: { lat: number; lng: number };
}

const MapCameraSync: React.FC<MapCameraSyncProps> = ({
  stations,
  selectedStationId,
  userLocation,
}) => {
  const map = useMap();

  useEffect(() => {
    if (!map || !selectedStationId) return;
    const target = stations.find((s) => s.id === selectedStationId);
    if (target) {
      map.panTo({ lat: target.lat, lng: target.lng });
    }
  }, [map, selectedStationId, stations]);

  useEffect(() => {
    if (!map) return;
    map.panTo({ lat: userLocation.lat, lng: userLocation.lng });
  }, [map, userLocation.lat, userLocation.lng]);

  return null;
};

export const StationMap: React.FC<StationMapProps> = ({
  stations,
  userLocation,
  selectedStationId,
  onSelectStation,
  onOpenBooking,
}) => {
  const [activeInfoStationId, setActiveInfoStationId] = useState<string | null>(
    selectedStationId || (stations[0]?.id ?? null)
  );

  useEffect(() => {
    if (selectedStationId) {
      setActiveInfoStationId(selectedStationId);
    }
  }, [selectedStationId]);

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

  return (
    <div
      data-testid="hyderabad-station-map"
      className="relative w-full h-[460px] lg:h-[620px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900"
    >
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={{ lat: userLocation.lat, lng: userLocation.lng }}
        defaultZoom={12}
        gestureHandling="greedy"
        disableDefaultUI={false}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        className="w-full h-full"
      >
        <MapCameraSync
          stations={stations}
          selectedStationId={selectedStationId}
          userLocation={userLocation}
        />

        {/* Current Driver GPS Marker */}
        <AdvancedMarker
          position={{ lat: userLocation.lat, lng: userLocation.lng }}
          title="Your Location"
        >
          <div className="w-5 h-5 rounded-full bg-sky-600 border-2 border-white shadow-md flex items-center justify-center">
            <div className="w-2 h-2 rounded-full bg-white animate-pulse" />
          </div>
        </AdvancedMarker>

        {/* EV Station Advanced Markers */}
        {stations.map((st) => (
          <StationMarkerItem
            key={st.id}
            station={st}
            isSelected={st.id === selectedStationId}
            isActiveInfo={st.id === activeInfoStationId}
            onMarkerClick={handleMarkerClick}
            onCloseInfo={handleCloseInfo}
            onSelectStation={onSelectStation}
            onOpenBooking={onOpenBooking}
          />
        ))}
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
    </div>
  );
};
