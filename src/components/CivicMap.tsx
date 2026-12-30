import { useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import { MapPin } from 'lucide-react';
import type { Complaint, ComplaintSeverity } from '../types/civic';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
const DEFAULT_CENTER = { lat: 17.385, lng: 78.4867 }; // Hyderabad civic center default

const PIN_COLORS: Record<ComplaintSeverity, { background: string; borderColor: string; glyphColor: string }> = {
  Low: { background: '#475569', borderColor: '#1e293b', glyphColor: '#ffffff' },
  Medium: { background: '#1d4ed8', borderColor: '#1e3a8a', glyphColor: '#ffffff' },
  High: { background: '#d97706', borderColor: '#92400e', glyphColor: '#ffffff' },
  Critical: { background: '#dc2626', borderColor: '#991b1b', glyphColor: '#ffffff' },
};

interface PinPickerProps {
  mode: 'picker';
  latitude: number | null;
  longitude: number | null;
  onSelectLocation: (lat: number, lng: number) => void;
  heightClass?: string;
}

interface OverviewProps {
  mode: 'overview';
  complaints: Complaint[];
  onSelectComplaint?: (id: string) => void;
  heightClass?: string;
}

interface SingleViewProps {
  mode: 'single';
  latitude: number;
  longitude: number;
  title: string;
  subtitle?: string;
  severity?: ComplaintSeverity;
  heightClass?: string;
}

export type CivicMapProps = PinPickerProps | OverviewProps | SingleViewProps;

function MissingKeyFallback({
  message,
  coords,
  heightClass,
}: {
  message: string;
  coords?: { lat: number; lng: number } | null;
  heightClass: string;
}) {
  return (
    <div
      className={`${heightClass} w-full rounded-lg border border-slate-200 bg-slate-100 flex flex-col items-center justify-center p-6 text-center`}
    >
      <MapPin className="w-6 h-6 text-slate-500 mb-2" aria-hidden="true" />
      <p className="text-sm font-semibold text-slate-800">{message}</p>
      {coords && (
        <p className="text-xs font-mono tabular-nums text-slate-600 mt-1">
          {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
        </p>
      )}
    </div>
  );
}

export function CivicMap(props: CivicMapProps) {
  const heightClass = props.heightClass || 'h-[320px]';
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (!MAPS_API_KEY || MAPS_API_KEY === 'MY_GOOGLE_MAPS_API_KEY') {
    const coords =
      props.mode === 'single'
        ? { lat: props.latitude, lng: props.longitude }
        : props.mode === 'picker' && props.latitude !== null && props.longitude !== null
          ? { lat: props.latitude, lng: props.longitude }
          : null;
    return (
      <MissingKeyFallback
        message="Google Maps API key not configured. Coordinate entry remains available."
        coords={coords}
        heightClass={heightClass}
      />
    );
  }

  if (props.mode === 'picker') {
    const center =
      props.latitude !== null && props.longitude !== null
        ? { lat: props.latitude, lng: props.longitude }
        : DEFAULT_CENTER;

    const handleMapClick = (ev: MapMouseEvent) => {
      const latLng = ev.detail.latLng;
      if (latLng) {
        props.onSelectLocation(Number(latLng.lat.toFixed(6)), Number(latLng.lng.toFixed(6)));
      }
    };

    return (
      <APIProvider apiKey={MAPS_API_KEY} language="en" region="IN">
        <div className={`${heightClass} w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-100`}>
          <GoogleMap
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            defaultCenter={center}
            center={center}
            defaultZoom={props.latitude !== null ? 15 : 11}
            gestureHandling="greedy"
            onClick={handleMapClick}
            className="w-full h-full"
          >
            {props.latitude !== null && props.longitude !== null && (
              <AdvancedMarker position={{ lat: props.latitude, lng: props.longitude }} title="Complaint location">
                <Pin background="#1d4ed8" borderColor="#1e3a8a" glyphColor="#ffffff" />
              </AdvancedMarker>
            )}
          </GoogleMap>
        </div>
      </APIProvider>
    );
  }

  if (props.mode === 'single') {
    const pos = { lat: props.latitude, lng: props.longitude };
    const color = PIN_COLORS[props.severity || 'Medium'];
    return (
      <APIProvider apiKey={MAPS_API_KEY} language="en" region="IN">
        <div className={`${heightClass} w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-100`}>
          <GoogleMap
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            defaultCenter={pos}
            center={pos}
            defaultZoom={15}
            gestureHandling="cooperative"
            className="w-full h-full"
          >
            <AdvancedMarker position={pos} title={props.title}>
              <Pin
                background={color.background}
                borderColor={color.borderColor}
                glyphColor={color.glyphColor}
              />
            </AdvancedMarker>
          </GoogleMap>
        </div>
      </APIProvider>
    );
  }

  const mappable = props.complaints.filter(
    (c): c is Complaint & { latitude: number; longitude: number } =>
      typeof c.latitude === 'number' && typeof c.longitude === 'number',
  );

  if (mappable.length === 0) {
    return (
      <MissingKeyFallback
        message="No complaints have GPS coordinates attached yet."
        heightClass={heightClass}
      />
    );
  }

  const avgLat = mappable.reduce((sum, c) => sum + c.latitude, 0) / mappable.length;
  const avgLng = mappable.reduce((sum, c) => sum + c.longitude, 0) / mappable.length;
  const activeComplaint = mappable.find((c) => c.id === selectedId) || null;

  return (
    <APIProvider apiKey={MAPS_API_KEY} language="en" region="IN">
      <div className={`${heightClass} w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-100`}>
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={{ lat: avgLat, lng: avgLng }}
          defaultZoom={7}
          gestureHandling="greedy"
          className="w-full h-full"
        >
          {mappable.map((complaint) => {
            const color =
              complaint.status === 'Resolved'
                ? { background: '#059669', borderColor: '#065f46', glyphColor: '#ffffff' }
                : PIN_COLORS[complaint.severity];
            return (
              <AdvancedMarker
                key={complaint.id}
                position={{ lat: complaint.latitude, lng: complaint.longitude }}
                title={`${complaint.complaintCode}: ${complaint.title}`}
                onClick={() => setSelectedId(complaint.id)}
              >
                <Pin
                  background={color.background}
                  borderColor={color.borderColor}
                  glyphColor={color.glyphColor}
                />
              </AdvancedMarker>
            );
          })}

          {activeComplaint && (
            <InfoWindow
              position={{ lat: activeComplaint.latitude, lng: activeComplaint.longitude }}
              onCloseClick={() => setSelectedId(null)}
            >
              <div className="max-w-[220px] p-1 text-slate-900">
                <p className="text-[11px] font-mono text-slate-500">{activeComplaint.complaintCode}</p>
                <p className="text-xs font-semibold mt-0.5 leading-snug">{activeComplaint.title}</p>
                <p className="text-[11px] text-slate-600 mt-1">
                  {activeComplaint.category} · {activeComplaint.status}
                </p>
                {props.onSelectComplaint && (
                  <button
                    type="button"
                    onClick={() => props.onSelectComplaint?.(activeComplaint.id)}
                    className="mt-2 text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    Open complaint details
                  </button>
                )}
              </div>
            </InfoWindow>
          )}
        </GoogleMap>
      </div>
    </APIProvider>
  );
}
