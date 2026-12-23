import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from "@vis.gl/react-google-maps";
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  Crosshair,
  ExternalLink,
  Flag,
  Loader2,
  MapPin,
  Navigation,
  Play,
  RotateCcw,
  Route as RouteIcon,
  Send,
  Square,
  Users,
} from "lucide-react";
import { collection, getDocs, limit, query } from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import {
  calculateHaversineMeters,
  formatDistanceLabel,
  type GeoCoordinates,
} from "../../lib/geofencing";
import { formatWatDateTime } from "../../lib/nigeriaTime";
import AdminTripPingsPanel from "./AdminTripPingsPanel";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";

type TravelModeChoice = "DRIVING" | "WALKING";

interface SavedDestinationOption {
  id: string;
  clientId: string;
  label: string;
  address: string;
  lat: number;
  lng: number;
  source: "CLIENT" | "BENEFICIARY";
}

interface ActiveShiftOption {
  shiftId: string;
  clientId: string;
  clientName: string;
  status: string;
}

interface RoutePoint {
  lat: number;
  lng: number;
  label: string;
}

interface RouteSummary {
  distanceMeters: number;
  durationMillis: number;
  steps: Array<{ instruction: string; distanceMeters?: number }>;
}

const BRANCH_MAP_CENTERS: Record<string, GeoCoordinates> = {
  owerri: { lat: 5.4891, lng: 7.0176 },
  lagos: { lat: 6.4541, lng: 3.4346 },
  abuja: { lat: 9.0765, lng: 7.3986 },
};

function formatDurationMinutes(durationMillis: number): string {
  const mins = Math.max(1, Math.round(durationMillis / 60000));
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs} hr ${rem} min` : `${hrs} hr`;
}

function buildGoogleMapsExternalUrl(
  origin: RoutePoint | null,
  destination: RoutePoint | null,
  mode: TravelModeChoice
): string {
  const params = new URLSearchParams({ api: "1" });
  if (origin) params.set("origin", `${origin.lat},${origin.lng}`);
  if (destination) params.set("destination", `${destination.lat},${destination.lng}`);
  params.set("travelmode", mode === "WALKING" ? "walking" : "driving");
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

function notifyIfMapsQuotaError(err: unknown): void {
  if (!err) return;
  const anyErr = err as { status?: string | number; code?: string | number; message?: string };
  const text = `${anyErr.status ?? ""} ${anyErr.code ?? ""} ${anyErr.message ?? ""} ${String(err)}`;
  if (
    anyErr.status === 429 ||
    anyErr.code === 429 ||
    /RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|OverQuotaMapError|QuotaExceededError|429/i.test(text)
  ) {
    window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
  }
}

function describeGeolocationError(err?: GeolocationPositionError): string {
  if (!err) return "Could not get your location. Try again or tap the map.";
  if (err.code === 1) {
    return "Location permission was denied. Allow location in your browser settings, or enter your area below.";
  }
  if (err.code === 3) {
    return "GPS timed out while looking for your location. Move near a window or tap the map to drop your pin.";
  }
  return "Your phone could not find your exact location right now. You can tap the map or send a manual area ping.";
}

function PlaceSearchInput({
  placeholder,
  onSelect,
  accent,
}: {
  placeholder: string;
  onSelect: (point: RoutePoint) => void;
  accent: "origin" | "destination";
}) {
  const map = useMap();
  const placesLib = useMapsLibrary("places");
  const containerRef = useRef<HTMLDivElement>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    if (!placesLib || !containerRef.current) return;
    const host = containerRef.current;
    host.innerHTML = "";

    let autocomplete: any;
    try {
      autocomplete = new placesLib.PlaceAutocompleteElement();
      autocomplete.style.width = "100%";
      autocomplete.style.display = "block";
      autocomplete.setAttribute("placeholder", placeholder);
      autocomplete.includedRegionCodes = ["ng"];
      host.appendChild(autocomplete);
    } catch {
      return;
    }

    const syncBounds = () => {
      if (!map) return;
      const bounds = map.getBounds();
      if (bounds) autocomplete.locationBias = bounds.toJSON();
    };
    syncBounds();
    const boundsListener = map ? map.addListener("bounds_changed", syncBounds) : null;

    const handleSelect = (e: Event) => {
      const event = e as google.maps.places.PlacePredictionSelectEvent;
      const place = event.placePrediction?.toPlace();
      if (!place) return;
      void place
        .fetchFields({ fields: ["location", "viewport", "displayName", "formattedAddress"] })
        .then(() => {
          if (!place.location) return;
          const lat = place.location.lat();
          const lng = place.location.lng();
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
          const label =
            place.displayName || place.formattedAddress || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
          if (map) {
            if (place.viewport) map.fitBounds(place.viewport);
            else {
              map.setCenter(place.location);
              map.setZoom(14);
            }
          }
          onSelectRef.current({
            lat: Number(lat.toFixed(6)),
            lng: Number(lng.toFixed(6)),
            label,
          });
        })
        .catch((err) => {
          notifyIfMapsQuotaError(err);
        });
    };

    autocomplete.addEventListener("gmp-select", handleSelect);
    return () => {
      if (boundsListener && typeof google !== "undefined" && google.maps?.event) {
        google.maps.event.removeListener(boundsListener);
      }
      autocomplete.removeEventListener("gmp-select", handleSelect);
      host.innerHTML = "";
    };
  }, [placesLib, map, placeholder]);

  return (
    <div
      className={cn(
        "rounded-xl border bg-white px-2 py-1 min-h-[44px] flex items-center",
        accent === "origin" ? "border-[#059669]/40" : "border-[#DC2626]/40"
      )}
    >
      <div ref={containerRef} className="w-full min-w-0" />
    </div>
  );
}

function LiveRouteRenderer({
  originLat,
  originLng,
  destLat,
  destLng,
  travelMode,
  onSummary,
  onError,
  onLoading,
}: {
  originLat: number | null;
  originLng: number | null;
  destLat: number | null;
  destLng: number | null;
  travelMode: TravelModeChoice;
  onSummary: (summary: RouteSummary | null) => void;
  onError: (msg: string | null) => void;
  onLoading: (loading: boolean) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary("routes");
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);

  const onSummaryRef = useRef(onSummary);
  const onErrorRef = useRef(onError);
  const onLoadingRef = useRef(onLoading);
  onSummaryRef.current = onSummary;
  onErrorRef.current = onError;
  onLoadingRef.current = onLoading;

  useEffect(() => {
    const valid =
      originLat != null &&
      originLng != null &&
      destLat != null &&
      destLng != null &&
      Number.isFinite(originLat) &&
      Number.isFinite(originLng) &&
      Number.isFinite(destLat) &&
      Number.isFinite(destLng);

    if (!valid) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      onSummaryRef.current(null);
      onErrorRef.current(null);
      onLoadingRef.current(false);
      return;
    }

    if (!routesLib?.Route?.computeRoutes || !map) {
      onLoadingRef.current(false);
      return;
    }

    const requestKey = `${originLat},${originLng}->${destLat},${destLng}:${travelMode}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
    onErrorRef.current(null);
    onLoadingRef.current(true);

    routesLib.Route.computeRoutes({
      origin: { lat: originLat, lng: originLng },
      destination: { lat: destLat, lng: destLng },
      travelMode,
      fields: ["path", "distanceMeters", "durationMillis", "viewport", "legs"],
    })
      .then(({ routes }) => {
        if (cancelled) return;
        lastFetchedKeyRef.current = requestKey;
        onLoadingRef.current(false);

        if (!routes || routes.length === 0) {
          onSummaryRef.current(null);
          onErrorRef.current("No road route found between these two pins.");
          return;
        }

        const primaryRoute = routes[0];
        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: "#212E61",
            strokeOpacity: 0.92,
            strokeWeight: 5,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) map.fitBounds(primaryRoute.viewport, 60);

        const rawSteps = primaryRoute.legs?.[0]?.steps || [];
        const steps = rawSteps
          .map((s: any) => ({
            instruction: String(s?.instructions || "").trim(),
            distanceMeters: typeof s?.distanceMeters === "number" ? s.distanceMeters : undefined,
          }))
          .filter((s: { instruction: string }) => s.instruction.length > 0)
          .slice(0, 12);

        onSummaryRef.current({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
          steps,
        });
      })
      .catch((err) => {
        notifyIfMapsQuotaError(err);
        if (cancelled) return;
        lastFetchedKeyRef.current = requestKey;
        onLoadingRef.current(false);
        onSummaryRef.current(null);
        onErrorRef.current(
          "Could not draw the road line right now. Direct distance is still shown, and you can open Google Maps below."
        );
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originLat, originLng, destLat, destLng, travelMode]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

function InnerNavigatorWorkspace({
  user,
  savedDestinations,
  activeShifts,
  initialDest,
  mapEnabled,
}: {
  user: any;
  savedDestinations: SavedDestinationOption[];
  activeShifts: ActiveShiftOption[];
  initialDest: RoutePoint | null;
  mapEnabled: boolean;
}) {
  const apiStatus = useApiLoadingStatus();
  const branchKey = String(user?.branchId || "owerri").toLowerCase();
  const defaultCenter = BRANCH_MAP_CENTERS[branchKey] || BRANCH_MAP_CENTERS.owerri;

  const [origin, setOrigin] = useState<RoutePoint | null>(null);
  const [destination, setDestination] = useState<RoutePoint | null>(initialDest);
  const [selectedShiftId, setSelectedShiftId] = useState<string>(activeShifts[0]?.shiftId || "");
  const [selectedClientId, setSelectedClientId] = useState<string>(activeShifts[0]?.clientId || "");
  const [selectedClientName, setSelectedClientName] = useState<string>(activeShifts[0]?.clientName || "");
  const [livePosition, setLivePosition] = useState<GeoCoordinates | null>(null);
  const [lastAccuracy, setLastAccuracy] = useState<number | null>(null);
  const [travelMode, setTravelMode] = useState<TravelModeChoice>("DRIVING");
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [liveTripActive, setLiveTripActive] = useState(false);
  const [activePingId, setActivePingId] = useState<string | null>(null);
  const [lastPingTimeWat, setLastPingTimeWat] = useState<string | null>(null);
  const [pingNotice, setPingNotice] = useState<string | null>(null);
  const [pingSaving, setPingSaving] = useState(false);
  const [manualAreaNote, setManualAreaNote] = useState("");
  const [tripArrived, setTripArrived] = useState(false);
  const watchIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (initialDest && !destination) setDestination(initialDest);
  }, [initialDest]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, []);

  const straightLineMeters = useMemo(() => {
    const start = liveTripActive && livePosition ? livePosition : origin;
    if (!start || !destination) return null;
    if (
      !Number.isFinite(start.lat) ||
      !Number.isFinite(start.lng) ||
      !Number.isFinite(destination.lat) ||
      !Number.isFinite(destination.lng)
    ) {
      return null;
    }
    return calculateHaversineMeters(start, destination);
  }, [origin, destination, livePosition, liveTripActive]);

  const saveTripPing = async (
    status: "ACTIVE" | "ARRIVED" | "ENDED" | "MANUAL_PING",
    coords?: GeoCoordinates | null,
    accuracy?: number | null,
    noteText?: string
  ) => {
    setPingSaving(true);
    setPingNotice(null);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      const startPt = coords || livePosition || origin;
      const dist =
        startPt && destination ? calculateHaversineMeters(startPt, destination) : null;

      if (activePingId && (status === "ARRIVED" || status === "ENDED" || status === "ACTIVE")) {
        const res = await fetch(`/api/trip-pings/${encodeURIComponent(activePingId)}`, {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            status,
            currentLat: startPt?.lat ?? null,
            currentLng: startPt?.lng ?? null,
            distanceMeters: dist,
            accuracyMeters: accuracy ?? lastAccuracy,
            note: noteText || undefined,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ping) {
          setLastPingTimeWat(data.ping.updatedAtWat || formatWatDateTime(new Date().toISOString()));
          setPingNotice(
            status === "ARRIVED"
              ? "Arrival ping saved for admins."
              : status === "ENDED"
              ? "Trip ended and saved."
              : "Live location ping updated."
          );
          if (status === "ENDED") setActivePingId(null);
          return;
        }
      }

      const res = await fetch("/api/trip-pings", {
        method: "POST",
        headers,
        body: JSON.stringify({
          staffUid: auth.currentUser?.uid || user?.uid || user?.id || "staff",
          staffId: user?.staffId || user?.staff_id || "ID-PENDING",
          staffName: user?.fullName || user?.full_name || user?.email || "VACS Staff",
          shiftId: selectedShiftId || null,
          clientId: selectedClientId || null,
          clientName: selectedClientName || destination?.label || null,
          originLat: origin?.lat ?? startPt?.lat ?? null,
          originLng: origin?.lng ?? startPt?.lng ?? null,
          originLabel: origin?.label || manualAreaNote || "Current Location",
          destLat: destination?.lat ?? null,
          destLng: destination?.lng ?? null,
          destLabel: destination?.label || null,
          currentLat: startPt?.lat ?? null,
          currentLng: startPt?.lng ?? null,
          distanceMeters: dist,
          accuracyMeters: accuracy ?? lastAccuracy,
          travelMode,
          status,
          note: noteText || manualAreaNote || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Could not save trip ping.");
      if (data.ping?.pingId) setActivePingId(data.ping.pingId);
      setLastPingTimeWat(data.ping?.updatedAtWat || formatWatDateTime(new Date().toISOString()));
      setPingNotice("Trip ping sent and saved for supervisors.");
    } catch (err: any) {
      setGpsError(err?.message || "Could not save your trip ping right now. Please try again.");
    } finally {
      setPingSaving(false);
    }
  };

  const handleMapClick = (lat: number, lng: number) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    const pt: RoutePoint = {
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      label: `Pinned (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
    };
    setTripArrived(false);
    setGpsError(null);
    if (!origin) setOrigin(pt);
    else setDestination(pt);
  };

  const handleUseMyGps = () => {
    setGpsError(null);
    setGpsStatus(null);
    if (!navigator.geolocation) {
      setGpsError("GPS is not supported on this device. Tap the map or send a manual area ping.");
      return;
    }
    setGpsLoading(true);
    setGpsStatus("Finding your location...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        const pt: RoutePoint = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          label: "My Current Location",
        };
        setOrigin(pt);
        setLivePosition({ lat: pt.lat, lng: pt.lng });
        setLastAccuracy(Math.round(pos.coords.accuracy || 0));
        setGpsStatus(`Location found (±${Math.round(pos.coords.accuracy || 0)} m).`);
      },
      (err) => {
        setGpsLoading(false);
        setGpsStatus(null);
        setGpsError(describeGeolocationError(err));
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 }
    );
  };

  const toggleLiveTrip = () => {
    setGpsError(null);
    if (liveTripActive) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setLiveTripActive(false);
      void saveTripPing("ENDED", livePosition);
      return;
    }
    if (!destination) {
      setGpsError("Pick a destination or client home first before starting your trip.");
      return;
    }
    setTripArrived(false);
    setLiveTripActive(true);
    void saveTripPing("ACTIVE", livePosition || origin);

    if (navigator.geolocation) {
      setGpsStatus("Live trip tracking is on. Your updates are saved for your supervisor.");
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const next = {
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
          };
          const acc = Math.round(pos.coords.accuracy || 0);
          setLivePosition(next);
          setLastAccuracy(acc);
          if (!origin) setOrigin({ ...next, label: "My Current Location" });

          const dist = calculateHaversineMeters(next, destination);
          if (dist <= 150) {
            setTripArrived(true);
            setGpsStatus("You arrived within 150 m of your destination.");
            void saveTripPing("ARRIVED", next, acc);
          }
        },
        (err) => {
          setGpsError(describeGeolocationError(err));
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
      );
    } else {
      setGpsStatus("Trip started without live GPS. Use Send Manual Ping below if needed.");
    }
  };

  const handleManualPing = () => {
    if (!manualAreaNote.trim() && !origin && !livePosition) {
      setGpsError("Write your current area or drop a Start pin first.");
      return;
    }
    setGpsError(null);
    void saveTripPing("MANUAL_PING", livePosition || origin, lastAccuracy, manualAreaNote.trim());
  };

  const handleSwap = () => {
    const prevOrigin = origin;
    setOrigin(destination);
    setDestination(prevOrigin);
    setTripArrived(false);
  };

  const handleReset = () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setLiveTripActive(false);
    setTripArrived(false);
    setOrigin(null);
    setDestination(null);
    setRouteSummary(null);
    setRouteError(null);
    setGpsStatus(null);
    setGpsError(null);
    setPingNotice(null);
    setActivePingId(null);
  };

  const externalUrl = buildGoogleMapsExternalUrl(origin, destination, travelMode);
  const mapLoading = mapEnabled && apiStatus === APILoadingStatus.LOADING;
  const mapUnavailable =
    !mapEnabled ||
    apiStatus === APILoadingStatus.FAILED ||
    apiStatus === APILoadingStatus.AUTH_FAILURE;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Control Rail */}
      <div className="xl:col-span-4 space-y-4">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#86602B]">Live Trip &amp; Directions</p>
            <p className="text-xs text-[#667085] leading-relaxed">
              Pick your client shift, set Start and Destination, and send a trip ping so your supervisor sees your check-in.
            </p>
          </div>

          {/* Active Shift Link */}
          {activeShifts.length > 0 && (
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#212E61] block">Link to Active Shift</label>
              <select
                value={selectedShiftId}
                onChange={(e) => {
                  const chosen = activeShifts.find((s) => s.shiftId === e.target.value);
                  setSelectedShiftId(e.target.value);
                  setSelectedClientId(chosen?.clientId || "");
                  setSelectedClientName(chosen?.clientName || "");
                }}
                className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-semibold text-[#263044]"
              >
                <option value="">No shift selected</option>
                {activeShifts.map((s) => (
                  <option key={s.shiftId} value={s.shiftId}>
                    {s.clientName} ({s.status})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Start (A) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-[#065F46]">A · Start Location</label>
              <button
                type="button"
                onClick={handleUseMyGps}
                disabled={gpsLoading}
                className="text-xs font-semibold text-[#212E61] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                {gpsLoading ? <Loader2 size={13} className="animate-spin" /> : <Crosshair size={13} />}
                <span>{gpsLoading ? "Finding..." : "Use My GPS"}</span>
              </button>
            </div>
            {!mapUnavailable && (
              <PlaceSearchInput
                placeholder="Search start area..."
                accent="origin"
                onSelect={(pt) => {
                  setOrigin(pt);
                  setTripArrived(false);
                }}
              />
            )}
            {origin && (
              <p className="text-xs text-[#475569] truncate font-mono tabular-nums">
                {origin.label} · {origin.lat.toFixed(4)}, {origin.lng.toFixed(4)}
              </p>
            )}
          </div>

          {/* Mode + Swap */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#F7F8FA] rounded-lg border border-[#E6EAF0]">
              {(["DRIVING", "WALKING"] as TravelModeChoice[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTravelMode(mode)}
                  className={cn(
                    "px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer",
                    travelMode === mode ? "bg-[#212E61] text-white" : "text-[#667085]"
                  )}
                >
                  {mode === "DRIVING" ? "Drive" : "Walk"}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleSwap}
                disabled={!origin && !destination}
                className="h-9 px-2.5 rounded-lg border border-[#E6EAF0] text-xs font-semibold text-[#212E61] hover:bg-[#F7F8FA] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeftRight size={13} /> Swap
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="h-9 px-2.5 rounded-lg border border-[#E6EAF0] text-xs font-semibold text-[#667085] hover:bg-[#F7F8FA] inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw size={13} /> Clear
              </button>
            </div>
          </div>

          {/* Destination (B) */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#991B1B] block">B · Destination</label>
            {!mapUnavailable && (
              <PlaceSearchInput
                placeholder="Search destination area..."
                accent="destination"
                onSelect={(pt) => {
                  setDestination(pt);
                  setTripArrived(false);
                }}
              />
            )}
            {destination && (
              <p className="text-xs text-[#475569] truncate font-mono tabular-nums">
                {destination.label} · {destination.lat.toFixed(4)}, {destination.lng.toFixed(4)}
              </p>
            )}
          </div>

          {/* Saved Client Pin Picker */}
          {savedDestinations.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-[#E6EAF0]">
              <label className="text-xs font-bold text-[#212E61] flex items-center gap-1.5">
                <Users size={13} /> Choose Saved Client Home
              </label>
              <select
                defaultValue=""
                onChange={(e) => {
                  const chosen = savedDestinations.find((d) => d.id === e.target.value);
                  if (!chosen) return;
                  setDestination({ lat: chosen.lat, lng: chosen.lng, label: chosen.label });
                  setSelectedClientId(chosen.clientId);
                  setSelectedClientName(chosen.label);
                  setTripArrived(false);
                }}
                className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-semibold text-[#263044]"
              >
                <option value="">Choose a client home...</option>
                {savedDestinations.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label} — {d.address}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Manual Area Ping */}
          <div className="space-y-2 pt-2 border-t border-[#E6EAF0]">
            <label className="text-xs font-bold text-[#212E61] block">
              Quick Location Note (Optional)
            </label>
            <input
              type="text"
              value={manualAreaNote}
              onChange={(e) => setManualAreaNote(e.target.value)}
              placeholder="e.g. Leaving Orji junction now"
              className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] text-xs text-[#263044]"
            />
            <Button
              type="button"
              variant="outline"
              disabled={pingSaving}
              onClick={handleManualPing}
              className="w-full h-10 rounded-xl gap-2 text-xs font-bold border-[#212E61] text-[#212E61]"
            >
              <Send size={13} />
              <span>{pingSaving ? "Saving Ping..." : "Send Location Ping Now"}</span>
            </Button>
          </div>

          {/* Summary */}
          <div className="pt-3 border-t border-[#E6EAF0] space-y-3">
            {routeLoading && (
              <p className="text-xs font-semibold text-[#212E61] flex items-center gap-1.5">
                <Loader2 size={13} className="animate-spin" /> Finding best route...
              </p>
            )}

            {(routeSummary || straightLineMeters !== null) && (
              <div className="grid grid-cols-2 gap-3 bg-[#F7F8FA] rounded-xl p-3.5 border border-[#E6EAF0] tabular-nums">
                <div>
                  <p className="text-[11px] font-semibold text-[#667085]">Distance</p>
                  <p className="text-lg font-bold text-[#212E61]">
                    {routeSummary
                      ? formatDistanceLabel(routeSummary.distanceMeters)
                      : straightLineMeters !== null
                      ? `~${formatDistanceLabel(straightLineMeters)}`
                      : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-[#667085]">Est. Time</p>
                  <p className="text-lg font-bold text-[#212E61] flex items-center gap-1">
                    <Clock size={14} className="text-[#86602B]" />
                    <span>{routeSummary ? formatDurationMinutes(routeSummary.durationMillis) : "—"}</span>
                  </p>
                </div>
              </div>
            )}

            {gpsError && (
              <div className="p-3 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-xs text-[#991B1B] font-medium flex items-start gap-2">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>{gpsError}</span>
              </div>
            )}

            {routeError && (
              <div className="p-3 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-xs text-[#92400E] flex items-start gap-2">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>{routeError}</span>
              </div>
            )}

            {gpsStatus && (
              <div
                className={cn(
                  "p-3 rounded-xl border text-xs font-medium flex items-start gap-2",
                  tripArrived
                    ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                    : "bg-[#EEF6F6] border-[#A3C7CF] text-[#212E61]"
                )}
              >
                {tripArrived ? <CheckCircle2 size={14} className="shrink-0 mt-0.5" /> : <Navigation size={14} className="shrink-0 mt-0.5" />}
                <span>{gpsStatus}</span>
              </div>
            )}

            {pingNotice && (
              <div className="p-3 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-xs text-[#065F46] font-semibold flex items-center justify-between gap-2">
                <span>{pingNotice}</span>
                {lastPingTimeWat && <span className="font-mono text-[10px] tabular-nums">{lastPingTimeWat}</span>}
              </div>
            )}

            <div className="flex flex-col gap-2">
              <Button
                type="button"
                onClick={toggleLiveTrip}
                disabled={!destination || pingSaving}
                className={cn(
                  "w-full h-11 rounded-xl gap-2 text-xs font-bold",
                  liveTripActive
                    ? "bg-[#DC2626] hover:bg-[#B91C1C] text-white"
                    : "bg-[#212E61] hover:bg-[#19234B] text-white"
                )}
              >
                {liveTripActive ? <Square size={14} /> : <Play size={14} />}
                <span>{liveTripActive ? "Stop Live Trip" : "Start Live Trip"}</span>
              </Button>

              {origin && destination && (
                <a
                  href={externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-10 rounded-xl border border-[#212E61]/25 bg-white hover:bg-[#EEF6F6] text-[#212E61] text-xs font-bold inline-flex items-center justify-center gap-2"
                >
                  <ExternalLink size={14} /> Open Voice Directions
                </a>
              )}
            </div>
          </div>
        </div>

        {routeSummary && routeSummary.steps.length > 0 && (
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#212E61] flex items-center gap-2">
              <RouteIcon size={15} className="text-[#CEA663]" /> Step-by-Step Directions
            </h3>
            <ol className="space-y-2 max-h-60 overflow-y-auto pr-1 text-xs text-[#475569]">
              {routeSummary.steps.map((step, idx) => (
                <li key={idx} className="flex items-start gap-2.5 pb-2 border-b border-[#E6EAF0] last:border-b-0">
                  <span className="font-mono font-bold text-[#212E61] shrink-0">{idx + 1}.</span>
                  <div className="min-w-0 flex-1">
                    <p>{step.instruction}</p>
                    {typeof step.distanceMeters === "number" && (
                      <p className="text-[11px] text-[#667085] tabular-nums">
                        {formatDistanceLabel(step.distanceMeters)}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>

      {/* Map Viewport */}
      <div className="xl:col-span-8 space-y-3">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E6EAF0] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#212E61] flex items-center gap-1.5">
              <MapPin size={14} className="text-[#CEA663]" />
              {!origin
                ? "Tap 1: Set your Start point"
                : !destination
                ? "Tap 2: Set your Destination"
                : "Route ready. Tap to move Destination."}
            </span>
            <div className="flex items-center gap-3 text-[#667085] font-medium">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#059669]" /> Start
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" /> Destination
              </span>
            </div>
          </div>

          {mapLoading ? (
            <div className="h-[460px] bg-[#F7F8FA] flex flex-col items-center justify-center gap-2 text-sm text-[#212E61]">
              <Loader2 size={24} className="animate-spin text-[#CEA663]" />
              <span className="font-semibold">Loading live map...</span>
            </div>
          ) : mapUnavailable ? (
            <div className="p-8 bg-[#F7F8FA] text-center space-y-3">
              <AlertTriangle size={28} className="text-[#86602B] mx-auto" />
              <h3 className="text-base font-bold text-[#212E61]">Map Preview Unavailable</h3>
              <p className="text-xs text-[#667085] max-w-md mx-auto">
                The map could not load right now, but you can still pick a saved client home, write a quick area note, and send your trip ping.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#E6EAF0] hover:border-[#212E61] text-[#212E61] text-xs font-bold cursor-pointer"
                >
                  Retry Map
                </button>
                {origin && destination && (
                  <a
                    href={externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#212E61] text-white text-xs font-bold"
                  >
                    <ExternalLink size={14} /> Open in Google Maps
                  </a>
                )}
              </div>
            </div>
          ) : (
            <div className="w-full h-[460px] sm:h-[540px] relative">
              <GoogleMap
                defaultCenter={destination || origin || defaultCenter}
                defaultZoom={13}
                mapId="DEMO_MAP_ID"
                internalUsageAttributionIds={["gmp_mcp_codeassist_v1_aistudio"]}
                gestureHandling="greedy"
                streetViewControl={false}
                mapTypeControl={false}
                fullscreenControl={true}
                onClick={(e) => {
                  const latLng = e.detail?.latLng;
                  if (latLng && typeof latLng.lat === "number" && typeof latLng.lng === "number") {
                    handleMapClick(latLng.lat, latLng.lng);
                  }
                }}
              >
                <LiveRouteRenderer
                  originLat={origin?.lat ?? null}
                  originLng={origin?.lng ?? null}
                  destLat={destination?.lat ?? null}
                  destLng={destination?.lng ?? null}
                  travelMode={travelMode}
                  onSummary={setRouteSummary}
                  onError={setRouteError}
                  onLoading={setRouteLoading}
                />

                {origin && (
                  <AdvancedMarker position={{ lat: origin.lat, lng: origin.lng }} title={`Start: ${origin.label}`}>
                    <Pin background="#059669" borderColor="#FFFFFF" glyphColor="#FFFFFF" glyphText="A" />
                  </AdvancedMarker>
                )}

                {destination && (
                  <AdvancedMarker position={{ lat: destination.lat, lng: destination.lng }} title={`Destination: ${destination.label}`}>
                    <Pin background="#DC2626" borderColor="#FFFFFF" glyphColor="#FFFFFF" glyphText="B" />
                  </AdvancedMarker>
                )}

                {liveTripActive && livePosition && (
                  <AdvancedMarker position={{ lat: livePosition.lat, lng: livePosition.lng }} title="Your Live Location">
                    <Pin background="#212E61" borderColor="#CEA663" glyphColor="#FFFFFF" />
                  </AdvancedMarker>
                )}
              </GoogleMap>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#667085] px-1">
          <span>All trip ping times use 12-hour Nigeria time (WAT).</span>
          {origin && destination && straightLineMeters !== null && (
            <span className="inline-flex items-center gap-1 font-semibold text-[#212E61] tabular-nums">
              <Flag size={13} className="text-[#CEA663]" /> {formatDistanceLabel(straightLineMeters)} direct
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export default function StaffRouteNavigator({
  user,
  roleLabel = "Staff",
}: {
  user: any;
  roleLabel?: string;
}) {
  const apiKey = (import.meta as any).env?.VITE_GOOGLE_MAPS_API_KEY || "";
  const [searchParams] = useSearchParams();
  const [savedDestinations, setSavedDestinations] = useState<SavedDestinationOption[]>([]);
  const [activeShifts, setActiveShifts] = useState<ActiveShiftOption[]>([]);

  const roleUpper = String(user?.role || "").toUpperCase();
  const isAdminMonitor =
    user?.isSuper === true ||
    ["ADMIN", "SUPERADMIN", "RN", "COORDINATOR"].includes(roleUpper) ||
    roleLabel.toUpperCase().includes("SUPER") ||
    roleLabel.toUpperCase().includes("COORDINATOR") ||
    roleLabel.toUpperCase().includes("RN");

  const initialDest: RoutePoint | null = useMemo(() => {
    const dLat = Number(searchParams.get("destLat"));
    const dLng = Number(searchParams.get("destLng"));
    const dName = searchParams.get("destName") || "Client Home";
    if (Number.isFinite(dLat) && Number.isFinite(dLng) && dLat !== 0 && dLng !== 0) {
      return { lat: dLat, lng: dLng, label: dName };
    }
    return null;
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    const loadContext = async () => {
      const options: SavedDestinationOption[] = [];
      const seen = new Set<string>();
      const pushOption = (docId: string, data: any, source: "CLIENT" | "BENEFICIARY") => {
        const geo = data?.geoFence || data?.homeGeoFence || data?.homeLocation;
        if (!geo || !Number.isFinite(geo.lat) || !Number.isFinite(geo.lng)) return;
        const key = `${geo.lat.toFixed(4)},${geo.lng.toFixed(4)}:${data?.fullName || docId}`;
        if (seen.has(key)) return;
        seen.add(key);
        options.push({
          id: `${source}:${docId}`,
          clientId: docId,
          label: String(data?.fullName || data?.name || "Client Home"),
          address: String(geo.addressLabel || data?.address || "Saved Home Pin"),
          lat: geo.lat,
          lng: geo.lng,
          source,
        });
      };

      try {
        const [clientsSnap, benSnap, shiftsSnap] = await Promise.all([
          getDocs(query(collection(db, "clients"), limit(40))).catch(() => null),
          getDocs(query(collection(db, "beneficiaries"), limit(40))).catch(() => null),
          getDocs(query(collection(db, "shifts"), limit(30))).catch(() => null),
        ]);
        clientsSnap?.forEach((d) => pushOption(d.id, d.data(), "CLIENT"));
        benSnap?.forEach((d) => pushOption(d.id, d.data(), "BENEFICIARY"));

        const shiftsList: ActiveShiftOption[] = [];
        shiftsSnap?.forEach((d) => {
          const data: any = d.data();
          if (data?.status === "SCHEDULED" || data?.status === "ONGOING") {
            shiftsList.push({
              shiftId: d.id,
              clientId: String(data?.clientId || ""),
              clientName: String(data?.clientName || data?.patientName || "Assigned Client"),
              status: String(data?.status || "ACTIVE"),
            });
          }
        });
        if (active) setActiveShifts(shiftsList);
      } catch {
        // non-blocking
      }

      if (active) setSavedDestinations(options);
    };
    loadContext();
    return () => {
      active = false;
    };
  }, []);

  const workspace = (
    <InnerNavigatorWorkspace
      user={user}
      savedDestinations={savedDestinations}
      activeShifts={activeShifts}
      initialDest={initialDest}
      mapEnabled={Boolean(apiKey)}
    />
  );

  return (
    <div className="space-y-6 font-sans">
      <div>
        <p className="text-xs font-semibold text-[#86602B]">
          {roleLabel} · Live Directions &amp; Trip Ping
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#212E61] tracking-tight mt-0.5">
          Route Map &amp; Trip Ping
        </h1>
        <p className="text-sm text-[#667085] mt-1">
          Set your start and client destination, then send live trip pings linked to your shift.
        </p>
      </div>

      {apiKey ? (
        <APIProvider
          apiKey={apiKey}
          language="en"
          region="NG"
          libraries={["marker", "routes", "places"]}
        >
          {workspace}
        </APIProvider>
      ) : (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] text-xs font-semibold text-[#92400E] flex items-center gap-2">
            <AlertTriangle size={16} />
            <span>Map key not added yet. You can still send manual trip pings and pick saved client homes below.</span>
          </div>
          {workspace}
        </div>
      )}

      {isAdminMonitor && <AdminTripPingsPanel roleLabel={roleLabel} />}
    </div>
  );
}
