export interface GeoCoordinates {
  lat: number;
  lng: number;
}

export interface ClientGeoFence {
  lat: number;
  lng: number;
  radiusMeters: number;
  addressLabel: string;
  source: "CLIENT_VERIFIED" | "SHIFT_LOCATION" | "BRANCH_DEFAULT";
}

export type GeoCheckInStatus =
  | "INSIDE_GEOFENCE"
  | "OUTSIDE_GEOFENCE"
  | "OUTSIDE_EXCEPTION_OVERRIDE"
  | "GPS_UNAVAILABLE_OVERRIDE";

export interface GeoCheckInValidationResult {
  withinFence: boolean;
  distanceMeters: number;
  radiusMeters: number;
  accuracyMeters: number | null;
  formattedDistance: string;
  status: GeoCheckInStatus;
  checkedAtIso: string;
  caregiverCoords: GeoCoordinates;
  clientFence: ClientGeoFence;
}

export interface GeoCheckInAuditRecord {
  id?: string;
  caregiverId: string;
  caregiverName: string;
  clientId: string;
  clientName: string;
  shiftId: string;
  branchId: string;
  status: GeoCheckInStatus;
  withinFence: boolean;
  distanceMeters: number;
  radiusMeters: number;
  accuracyMeters: number | null;
  caregiverLat: number;
  caregiverLng: number;
  clientLat: number;
  clientLng: number;
  overrideReason?: string;
  watTimestamp: string;
  createdAt: string;
}

export const DEFAULT_GEOFENCE_RADIUS_METERS = 150;
export const MIN_GEOFENCE_RADIUS_METERS = 50;
export const MAX_GEOFENCE_RADIUS_METERS = 500;

const KNOWN_CLIENT_HOME_COORDS: Record<
  string,
  { lat: number; lng: number; addressLabel: string; radiusMeters?: number }
> = {
  "VAC-CL-112": {
    lat: 5.4926,
    lng: 7.0342,
    addressLabel: "Plot 18 Ikenegbu Layout, Owerri Municipal",
    radiusMeters: 150,
  },
  "VAC-CL-101": {
    lat: 5.4878,
    lng: 7.0419,
    addressLabel: "Works Layout, Owerri Municipal",
    radiusMeters: 150,
  },
  "VAC-CL-115": {
    lat: 5.4754,
    lng: 7.0085,
    addressLabel: "New Owerri Solo-Living Residence",
    radiusMeters: 150,
  },
  "VAC-CL-205": {
    lat: 5.4985,
    lng: 7.0221,
    addressLabel: "GRA Owerri Residence",
    radiusMeters: 150,
  },
};

const BRANCH_DEFAULT_COORDS: Record<string, { lat: number; lng: number; addressLabel: string }> = {
  owerri: {
    lat: 5.4891,
    lng: 7.0176,
    addressLabel: "Owerri Care Zone (Imo State)",
  },
  lagos: {
    lat: 6.4541,
    lng: 3.4346,
    addressLabel: "Lagos Care Zone (Victoria Island / Ikoyi)",
  },
  abuja: {
    lat: 9.0765,
    lng: 7.3986,
    addressLabel: "Abuja FCT Care Zone (Wuse / Maitama)",
  },
};

const EARTH_RADIUS_METERS = 6_371_000;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Great-circle Haversine distance in meters between two GPS coordinates.
 */
export function calculateHaversineMeters(a: GeoCoordinates, b: GeoCoordinates): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
  return Math.round(EARTH_RADIUS_METERS * c);
}

export function clampGeoFenceRadius(radius?: number): number {
  if (typeof radius !== "number" || !Number.isFinite(radius)) {
    return DEFAULT_GEOFENCE_RADIUS_METERS;
  }
  return Math.min(
    MAX_GEOFENCE_RADIUS_METERS,
    Math.max(MIN_GEOFENCE_RADIUS_METERS, Math.round(radius))
  );
}

export function formatDistanceLabel(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return "0 m";
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  return `${km >= 10 ? km.toFixed(1) : km.toFixed(2)} km`;
}

/**
 * Resolves the authoritative client home geo-fence from:
 * 1) client.geoFence / client.homeLocation saved by RN/Admin
 * 2) shift.geoFence / shift.homeCoordinates
 * 3) known client anchor or branch default
 */
export function resolveClientGeoFence(
  client?: any,
  shift?: any
): ClientGeoFence {
  const clientGeo = client?.geoFence || client?.homeGeoFence || client?.homeLocation;
  if (
    clientGeo &&
    typeof clientGeo.lat === "number" &&
    typeof clientGeo.lng === "number" &&
    Number.isFinite(clientGeo.lat) &&
    Number.isFinite(clientGeo.lng)
  ) {
    return {
      lat: clientGeo.lat,
      lng: clientGeo.lng,
      radiusMeters: clampGeoFenceRadius(clientGeo.radiusMeters),
      addressLabel:
        clientGeo.addressLabel ||
        client?.address ||
        shift?.location ||
        "Verified Client Home",
      source: "CLIENT_VERIFIED",
    };
  }

  const shiftGeo = shift?.geoFence || shift?.homeCoordinates;
  if (
    shiftGeo &&
    typeof shiftGeo.lat === "number" &&
    typeof shiftGeo.lng === "number" &&
    Number.isFinite(shiftGeo.lat) &&
    Number.isFinite(shiftGeo.lng)
  ) {
    return {
      lat: shiftGeo.lat,
      lng: shiftGeo.lng,
      radiusMeters: clampGeoFenceRadius(shiftGeo.radiusMeters),
      addressLabel:
        shiftGeo.addressLabel ||
        shift?.location ||
        client?.address ||
        "Scheduled Visit Address",
      source: "SHIFT_LOCATION",
    };
  }

  const clientId = String(shift?.clientId || client?.id || client?.uid || "").trim();
  if (clientId && KNOWN_CLIENT_HOME_COORDS[clientId]) {
    const anchor = KNOWN_CLIENT_HOME_COORDS[clientId];
    return {
      lat: anchor.lat,
      lng: anchor.lng,
      radiusMeters: clampGeoFenceRadius(anchor.radiusMeters),
      addressLabel: client?.address || shift?.location || anchor.addressLabel,
      source: "BRANCH_DEFAULT",
    };
  }

  const branchKey = String(
    shift?.branchId || client?.branchId || "owerri"
  ).toLowerCase();
  const branch = BRANCH_DEFAULT_COORDS[branchKey] || BRANCH_DEFAULT_COORDS.owerri;

  return {
    lat: branch.lat,
    lng: branch.lng,
    radiusMeters: DEFAULT_GEOFENCE_RADIUS_METERS,
    addressLabel: client?.address || shift?.location || branch.addressLabel,
    source: "BRANCH_DEFAULT",
  };
}

export function validateGeoFenceArrival(
  caregiverCoords: GeoCoordinates,
  clientFence: ClientGeoFence,
  accuracyMeters: number | null = null
): GeoCheckInValidationResult {
  const distanceMeters = calculateHaversineMeters(caregiverCoords, {
    lat: clientFence.lat,
    lng: clientFence.lng,
  });
  const radiusMeters = clampGeoFenceRadius(clientFence.radiusMeters);
  const withinFence = distanceMeters <= radiusMeters;

  return {
    withinFence,
    distanceMeters,
    radiusMeters,
    accuracyMeters:
      typeof accuracyMeters === "number" && Number.isFinite(accuracyMeters)
        ? Math.round(accuracyMeters)
        : null,
    formattedDistance: formatDistanceLabel(distanceMeters),
    status: withinFence ? "INSIDE_GEOFENCE" : "OUTSIDE_GEOFENCE",
    checkedAtIso: new Date().toISOString(),
    caregiverCoords,
    clientFence,
  };
}

/**
 * Generates realistic demo coordinates near or inside the client home perimeter
 * so QA / demo personas testing off-site can exercise GPS arrival passes.
 */
export function buildDemoInFenceCoords(clientFence: ClientGeoFence): GeoCoordinates {
  // ~28 meters northeast of client home pin (well inside 150m default circle)
  return {
    lat: Number((clientFence.lat + 0.00018).toFixed(6)),
    lng: Number((clientFence.lng + 0.00018).toFixed(6)),
  };
}

export function getGeoAuditDocId(shiftId: string, caregiverId: string): string {
  const safeShift = String(shiftId || "shift").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 48);
  const safeStaff = String(caregiverId || "staff").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 32);
  return `geo_${safeShift}_${safeStaff}_${Date.now()}`.slice(0, 120);
}
