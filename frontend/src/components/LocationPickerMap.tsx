import React, { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';

function createPinIcon(color: string) {
  return L.divIcon({
    className: 'custom-reunite-pin',
    html: `<div style="width:24px;height:24px;border-radius:9999px;background:${color};border:3px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.35);"></div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

const PRESET_LOCATIONS = [
  { label: 'Central Library', lat: 37.775, lng: -122.4195 },
  { label: 'Student Union', lat: 37.7766, lng: -122.4173 },
  { label: 'Civic Center Transit', lat: 37.7793, lng: -122.4191 },
  { label: 'Science Hall Plaza', lat: 37.7735, lng: -122.4215 },
];

const ClickHandler: React.FC<{ onPick: (lat: number, lng: number) => void }> = ({ onPick }) => {
  useMapEvents({
    click(e) {
      onPick(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
    },
  });
  return null;
};

const MapCenterUpdater: React.FC<{ lat: number; lng: number }> = ({ lat, lng }) => {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng]);
  }, [map, lat, lng]);
  return null;
};

interface LocationPickerMapProps {
  lat: number;
  lng: number;
  readOnly?: boolean;
  markerColor?: string;
  popupLabel?: string;
  onChange?: (lat: number, lng: number, suggestedAddress?: string) => void;
  heightClass?: string;
}

export const LocationPickerMap: React.FC<LocationPickerMapProps> = ({
  lat,
  lng,
  readOnly = false,
  markerColor = '#4f46e5',
  popupLabel,
  onChange,
  heightClass = 'h-64',
}) => {
  const icon = useMemo(() => createPinIcon(markerColor), [markerColor]);

  return (
    <div className="space-y-2">
      {!readOnly && onChange && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-slate-500 font-medium mr-1">Quick pins:</span>
          {PRESET_LOCATIONS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => onChange(preset.lat, preset.lng, preset.label)}
              className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-slate-700 font-medium transition-colors"
            >
              {preset.label}
            </button>
          ))}
        </div>
      )}

      <div className={`w-full ${heightClass} rounded-xl overflow-hidden border border-slate-200 shadow-inner`}>
        <MapContainer
          center={[lat, lng]}
          zoom={15}
          scrollWheelZoom={false}
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapCenterUpdater lat={lat} lng={lng} />
          {!readOnly && onChange && <ClickHandler onPick={(a, b) => onChange(a, b)} />}
          <Marker position={[lat, lng]} icon={icon}>
            {popupLabel && <Popup>{popupLabel}</Popup>}
          </Marker>
        </MapContainer>
      </div>
      {!readOnly && (
        <p className="text-xs text-slate-500">
          Click anywhere on the map to adjust coordinates ({lat.toFixed(4)}, {lng.toFixed(4)}).
        </p>
      )}
    </div>
  );
};
