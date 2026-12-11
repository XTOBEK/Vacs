import React, { useEffect, useRef } from "react";
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
} from "@vis.gl/react-google-maps";
import { AlertTriangle, CheckCircle2, MapPin, Navigation } from "lucide-react";
import {
  type ClientGeoFence,
  type GeoCoordinates,
  formatDistanceLabel,
} from "../../lib/geofencing";
import { cn } from "../../lib/utils";

interface GeoFenceCircleProps {
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
  withinFence: boolean | null;
}

function GeoFenceCircleOverlay({
  centerLat,
  centerLng,
  radiusMeters,
  withinFence,
}: GeoFenceCircleProps) {
  const map = useMap();
  const circleRef = useRef<google.maps.Circle | null>(null);

  useEffect(() => {
    if (!map || typeof google === "undefined" || !google.maps?.Circle) {
      return;
    }

    const strokeColor =
      withinFence === true
        ? "#059669"
        : withinFence === false
        ? "#DC2626"
        : "#212E61";
    const fillColor =
      withinFence === true
        ? "#10B981"
        : withinFence === false
        ? "#EF4444"
        : "#212E61";

    if (!circleRef.current) {
      circleRef.current = new google.maps.Circle({
        map,
        center: { lat: centerLat, lng: centerLng },
        radius: radiusMeters,
        strokeColor,
        strokeOpacity: 0.9,
        strokeWeight: 2,
        fillColor,
        fillOpacity: 0.16,
        clickable: false,
      });
    } else {
      circleRef.current.setCenter({ lat: centerLat, lng: centerLng });
      circleRef.current.setRadius(radiusMeters);
      circleRef.current.setOptions({ strokeColor, fillColor });
    }
  }, [map, centerLat, centerLng, radiusMeters, withinFence]);

  useEffect(() => {
    return () => {
      if (circleRef.current) {
        circleRef.current.setMap(null);
        circleRef.current = null;
      }
    };
  }, []);

  return null;
}

interface InnerMapViewportProps {
  clientFence: ClientGeoFence;
  caregiverCoords: GeoCoordinates | null;
  withinFence: boolean | null;
  editableHomePin?: boolean;
  onHomePinChange?: (coords: GeoCoordinates) => void;
  fallbackBanner: React.ReactNode;
}

function InnerGeoFenceMap({
  clientFence,
  caregiverCoords,
  withinFence,
  editableHomePin = false,
  onHomePinChange,
  fallbackBanner,
}: InnerMapViewportProps) {
  const apiStatus = useApiLoadingStatus();

  if (
    apiStatus === APILoadingStatus.FAILED ||
    apiStatus === APILoadingStatus.AUTH_FAILURE
  ) {
    return <>{fallbackBanner}</>;
  }

  const center = caregiverCoords
    ? {
        lat: (clientFence.lat + caregiverCoords.lat) / 2,
        lng: (clientFence.lng + caregiverCoords.lng) / 2,
      }
    : { lat: clientFence.lat, lng: clientFence.lng };

  return (
    <div className="w-full h-64 sm:h-72 rounded-xl overflow-hidden border border-[#E6EAF0] bg-[#F7F8FA] relative">
      <GoogleMap
        defaultCenter={center}
        center={center}
        defaultZoom={caregiverCoords ? 15 : 16}
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={["gmp_mcp_codeassist_v1_aistudio"]}
        gestureHandling="cooperative"
        streetViewControl={false}
        fullscreenControl={false}
        mapTypeControl={false}
        onClick={(e) => {
          if (!editableHomePin || !onHomePinChange) return;
          const latLng = e.detail?.latLng;
          if (latLng && typeof latLng.lat === "number" && typeof latLng.lng === "number") {
            onHomePinChange({
              lat: Number(latLng.lat.toFixed(6)),
              lng: Number(latLng.lng.toFixed(6)),
            });
          }
        }}
      >
        <GeoFenceCircleOverlay
          centerLat={clientFence.lat}
          centerLng={clientFence.lng}
          radiusMeters={clientFence.radiusMeters}
          withinFence={withinFence}
        />

        <AdvancedMarker
          position={{ lat: clientFence.lat, lng: clientFence.lng }}
          title={`Client Home: ${clientFence.addressLabel}`}
        >
          <Pin
            background="#212E61"
            borderColor="#FFFFFF"
            glyphColor="#CEA663"
          />
        </AdvancedMarker>

        {caregiverCoords && (
          <AdvancedMarker
            position={{ lat: caregiverCoords.lat, lng: caregiverCoords.lng }}
            title="Your Current GPS Location"
          >
            <Pin
              background={withinFence ? "#059669" : "#DC2626"}
              borderColor="#FFFFFF"
              glyphColor="#FFFFFF"
            />
          </AdvancedMarker>
        )}
      </GoogleMap>

      {editableHomePin && (
        <div className="absolute bottom-2.5 left-2.5 right-2.5 sm:right-auto pointer-events-none">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/95 border border-[#E6EAF0] text-xs font-semibold text-[#263044] shadow-sm">
            <MapPin size={13} className="text-[#212E61]" />
            Tap anywhere on the map to move the client&apos;s home pin
          </span>
        </div>
      )}
    </div>
  );
}

export interface GeoFenceMapCardProps {
  clientName: string;
  clientFence: ClientGeoFence;
  caregiverCoords?: GeoCoordinates | null;
  distanceMeters?: number | null;
  withinFence?: boolean | null;
  accuracyMeters?: number | null;
  editableHomePin?: boolean;
  onHomePinChange?: (coords: GeoCoordinates) => void;
  compact?: boolean;
  className?: string;
}

export function GeoFenceMapCard({
  clientName,
  clientFence,
  caregiverCoords = null,
  distanceMeters = null,
  withinFence = null,
  accuracyMeters = null,
  editableHomePin = false,
  onHomePinChange,
  compact = false,
  className,
}: GeoFenceMapCardProps) {
  const apiKey = (import.meta as any).env?.VITE_GOOGLE_MAPS_API_KEY || "";

  const statusTone =
    withinFence === true
      ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
      : withinFence === false
      ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
      : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0]";

  const statusText =
    withinFence === true && distanceMeters !== null
      ? `Inside check-in area (${formatDistanceLabel(distanceMeters)} away)`
      : withinFence === false && distanceMeters !== null
      ? `Outside check-in area (${formatDistanceLabel(distanceMeters)} away)`
      : `Allowed check-in area: within ${clientFence.radiusMeters} m`;

  const fallbackView = (
    <div className="w-full rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] p-4 space-y-2 text-xs text-[#475569]">
      <div className="flex items-center gap-2 font-bold text-[#263044]">
        <Navigation size={15} className="text-[#212E61] shrink-0" />
        <span>Distance Check Active (Map Preview Unavailable)</span>
      </div>
      <p>
        Client home point:{" "}
        <span className="font-mono font-semibold text-[#263044]">
          {clientFence.lat.toFixed(5)}, {clientFence.lng.toFixed(5)}
        </span>{" "}
        · Allowed distance: <strong>{clientFence.radiusMeters} m</strong>
      </p>
      {caregiverCoords && (
        <p>
          Your GPS point:{" "}
          <span className="font-mono font-semibold text-[#263044]">
            {caregiverCoords.lat.toFixed(5)}, {caregiverCoords.lng.toFixed(5)}
          </span>
          {distanceMeters !== null && (
            <>
              {" "}
              · Distance: <strong>{formatDistanceLabel(distanceMeters)}</strong>
            </>
          )}
        </p>
      )}
    </div>
  );

  return (
    <div
      className={cn(
        "rounded-2xl border border-[#E6EAF0] bg-white space-y-3",
        compact ? "p-3.5" : "p-4",
        className
      )}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-bold text-[#263044] flex items-center gap-1.5">
            <MapPin size={14} className="text-[#212E61] shrink-0" />
            <span className="truncate">Home Check-In Map: {clientName}</span>
          </p>
          <p className="text-xs text-[#667085] truncate mt-0.5">
            {clientFence.addressLabel}
            {clientFence.source === "CLIENT_VERIFIED"
              ? " · Saved Home Pin"
              : " · Care Zone Pin"}
          </p>
        </div>

        <span
          className={cn(
            "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold tabular-nums shrink-0 w-fit",
            statusTone
          )}
        >
          {withinFence === true ? (
            <CheckCircle2 size={13} />
          ) : withinFence === false ? (
            <AlertTriangle size={13} />
          ) : (
            <Navigation size={13} />
          )}
          {statusText}
        </span>
      </div>

      {apiKey ? (
        <APIProvider
          apiKey={apiKey}
          language="en"
          region="NG"
          libraries={["marker"]}
        >
          <InnerGeoFenceMap
            clientFence={clientFence}
            caregiverCoords={caregiverCoords}
            withinFence={withinFence}
            editableHomePin={editableHomePin}
            onHomePinChange={onHomePinChange}
            fallbackBanner={fallbackView}
          />
        </APIProvider>
      ) : (
        fallbackView
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#667085]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#212E61]" />
            Client Home ({clientFence.radiusMeters} m zone)
          </span>
          {caregiverCoords && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className={cn(
                  "w-2.5 h-2.5 rounded-full",
                  withinFence ? "bg-[#059669]" : "bg-[#DC2626]"
                )}
              />
              Your GPS Location
            </span>
          )}
        </div>
        {accuracyMeters !== null && (
          <span className="tabular-nums font-medium">
            GPS accuracy: ±{accuracyMeters} m
          </span>
        )}
      </div>
    </div>
  );
}
