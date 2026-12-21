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
  ArrowLeftRight,
  Clock,
  Crosshair,
  ExternalLink,
  Flag,
  MapPin,
  Navigation,
  Play,
  RotateCcw,
  Route as RouteIcon,
  Square,
  Users,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { collection, getDocs, limit, query } from "firebase/firestore";
import { db } from "../../lib/firebase";
import {
  calculateHaversineMeters,
  formatDistanceLabel,
  type GeoCoordinates,
} from "../../lib/geofencing";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";

type TravelModeChoice = "DRIVING" | "WALKING";

interface SavedDestinationOption {
  id: string;
  label: string;
  address: string;
  lat: number;
  lng: number;
  source: "CLIENT" | "BENEFICIARY";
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

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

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

    const autocomplete = new placesLib.PlaceAutocompleteElement();
    autocomplete.style.width = "100%";
    autocomplete.style.display = "block";
    autocomplete.setAttribute("placeholder", placeholder);
    autocomplete.includedRegionCodes = ["ng"];
    host.appendChild(autocomplete);

    const syncBounds = () => {
      if (!map) return;
      const bounds = map.getBounds();
      if (bounds) {
        autocomplete.locationBias = bounds.toJSON();
      }
    };
    syncBounds();
    const boundsListener = map ? map.addListener("bounds_changed", syncBounds) : null;

    const handleSelect = (e: Event) => {
      const event = e as google.maps.places.PlacePredictionSelectEvent;
      const place = event.placePrediction.toPlace();
      void place
        .fetchFields({
          fields: ["location", "viewport", "displayName", "formattedAddress"],
        })
        .then(() => {
          if (!place.location) return;
          const lat = place.location.lat();
          const lng = place.location.lng();
          const label =
            place.displayName || place.formattedAddress || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
          if (map) {
            if (place.viewport) {
              map.fitBounds(place.viewport);
            } else {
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
        .catch(() => {
          // ignore transient fetch errors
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
        "rounded-xl border bg-white px-2 py-1 min-h-[44px] flex items-center transition-colors",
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
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);

  const onSummaryRef = useRef(onSummary);
  const onErrorRef = useRef(onError);
  const onLoadingRef = useRef(onLoading);
  onSummaryRef.current = onSummary;
  onErrorRef.current = onError;
  onLoadingRef.current = onLoading;

  useEffect(() => {
    if (originLat == null || originLng == null || destLat == null || destLng == null) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onSummaryRef.current(null);
      onErrorRef.current(null);
      onLoadingRef.current(false);
      return;
    }

    if (!routesLib || !map) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      onLoadingRef.current(false);
      return;
    }

    const requestKey = `${originLat},${originLng}->${destLat},${destLng}:${travelMode}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      onLoadingRef.current(false);
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: originLat, lng: originLng },
        destination: { lat: destLat, lng: destLng },
        travelMode,
        fields: ["path", "distanceMeters", "durationMillis", "viewport", "legs"],
      };
      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onErrorRef.current(null);
    onLoadingRef.current(true);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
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

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 60);
        }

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
      .catch(() => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
        lastFetchedKeyRef.current = requestKey;
        onLoadingRef.current(false);
        onSummaryRef.current(null);
        onErrorRef.current("Could not load road directions right now. Use Open in Google Maps below for turn-by-turn guidance.");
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
  initialDest,
}: {
  user: any;
  savedDestinations: SavedDestinationOption[];
  initialDest: RoutePoint | null;
}) {
  const apiStatus = useApiLoadingStatus();
  const branchKey = String(user?.branchId || "owerri").toLowerCase();
  const defaultCenter = BRANCH_MAP_CENTERS[branchKey] || BRANCH_MAP_CENTERS.owerri;

  const [origin, setOrigin] = useState<RoutePoint | null>(null);
  const [destination, setDestination] = useState<RoutePoint | null>(initialDest);
  const [livePosition, setLivePosition] = useState<GeoCoordinates | null>(null);
  const [travelMode, setTravelMode] = useState<TravelModeChoice>("DRIVING");
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [liveTripActive, setLiveTripActive] = useState(false);
  const [tripArrived, setTripArrived] = useState(false);
  const watchIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (initialDest && !destination) {
      setDestination(initialDest);
    }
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
    return calculateHaversineMeters(start, destination);
  }, [origin, destination, livePosition, liveTripActive]);

  const handleMapClick = (lat: number, lng: number) => {
    const pt: RoutePoint = {
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      label: `Pinned (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
    };
    setTripArrived(false);
    if (!origin) {
      setOrigin(pt);
    } else if (!destination) {
      setDestination(pt);
    } else {
      // Third click moves destination so staff can quickly re-ping target
      setDestination(pt);
    }
  };

  const handleUseMyGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus("GPS is not supported on this browser. Click the map to drop your Start pin.");
      return;
    }
    setGpsStatus("Getting your current location...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const pt: RoutePoint = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          label: "My Current Location",
        };
        setOrigin(pt);
        setLivePosition({ lat: pt.lat, lng: pt.lng });
        setGpsStatus(null);
      },
      () => {
        setGpsStatus("Location access blocked. Tap the map or search your area above to set Start.");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const toggleLiveTrip = () => {
    if (liveTripActive) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setLiveTripActive(false);
      return;
    }
    if (!destination) {
      setGpsStatus("Drop a Destination pin first before starting your trip.");
      return;
    }
    setTripArrived(false);
    setLiveTripActive(true);
    if (navigator.geolocation) {
      setGpsStatus("Live trip tracking active. Move along the blue route.");
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const next = {
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
          };
          setLivePosition(next);
          if (!origin) {
            setOrigin({ ...next, label: "My Current Location" });
          }
          const dist = calculateHaversineMeters(next, destination);
          if (dist <= 150) {
            setTripArrived(true);
            setGpsStatus("You are within 150 m of your destination.");
          }
        },
        () => {
          setGpsStatus("Could not stream live GPS. Route directions remain visible on the map.");
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 12000 }
      );
    } else {
      setGpsStatus("Trip started. Use Open in Google Maps for voice turn-by-turn guidance.");
    }
  };

  const handleSwap = () => {
    const prevOrigin = origin;
    const prevDest = destination;
    setOrigin(prevDest);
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
  };

  const nextClickHint = !origin
    ? "Click 1: Tap the map to drop your Start pin (e.g. Orji)"
    : !destination
    ? "Click 2: Tap the map to drop your Destination pin (e.g. Works Layout)"
    : "Route ready. Tap anywhere to move Destination, or click Swap.";

  const externalUrl = buildGoogleMapsExternalUrl(origin, destination, travelMode);
  const mapUnavailable =
    apiStatus === APILoadingStatus.FAILED || apiStatus === APILoadingStatus.AUTH_FAILURE;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Control Rail */}
      <div className="xl:col-span-4 space-y-4">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#86602B]">Two-Click Trip Ping</p>
            <p className="text-xs text-[#667085] leading-relaxed">
              Search both areas below, or tap the map twice to drop Start (A) and Destination (B).
            </p>
          </div>

          {/* Start (A) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-[#065F46]">A · Start Location</label>
              <button
                type="button"
                onClick={handleUseMyGps}
                className="text-xs font-semibold text-[#212E61] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Crosshair size={13} />
                <span>Use My GPS</span>
              </button>
            </div>
            {!mapUnavailable && (
              <PlaceSearchInput
                placeholder="Search start (e.g. Orji, Owerri)"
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

          {/* Swap Row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#F7F8FA] rounded-lg border border-[#E6EAF0]">
              {(["DRIVING", "WALKING"] as TravelModeChoice[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTravelMode(mode)}
                  className={cn(
                    "px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap",
                    travelMode === mode
                      ? "bg-[#212E61] text-white"
                      : "text-[#667085] hover:text-[#212E61]"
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
                title="Swap start and destination"
                className="h-9 px-2.5 rounded-lg border border-[#E6EAF0] text-xs font-semibold text-[#212E61] hover:bg-[#F7F8FA] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeftRight size={13} />
                <span>Swap</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                title="Clear route pins"
                className="h-9 px-2.5 rounded-lg border border-[#E6EAF0] text-xs font-semibold text-[#667085] hover:text-[#212E61] hover:bg-[#F7F8FA] inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Clear</span>
              </button>
            </div>
          </div>

          {/* Destination (B) */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#991B1B] block">B · Destination</label>
            {!mapUnavailable && (
              <PlaceSearchInput
                placeholder="Search destination (e.g. Works Layout)"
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

          {/* Quick Pick Saved Client / Beneficiary Pin */}
          {savedDestinations.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-[#E6EAF0]">
              <label className="text-xs font-bold text-[#212E61] flex items-center gap-1.5">
                <Users size={13} />
                <span>Jump to Assigned Client Home</span>
              </label>
              <select
                defaultValue=""
                onChange={(e) => {
                  const chosen = savedDestinations.find((d) => d.id === e.target.value);
                  if (!chosen) return;
                  setDestination({
                    lat: chosen.lat,
                    lng: chosen.lng,
                    label: chosen.label,
                  });
                  setTripArrived(false);
                }}
                className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-semibold text-[#263044]"
              >
                <option value="">Choose a saved client home pin...</option>
                {savedDestinations.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label} — {d.address}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Live Trip Summary */}
          <div className="pt-3 border-t border-[#E6EAF0] space-y-3">
            {routeLoading && (
              <p className="text-xs font-semibold text-[#212E61]">Calculating best road route...</p>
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
                    <span>
                      {routeSummary ? formatDurationMinutes(routeSummary.durationMillis) : "—"}
                    </span>
                  </p>
                </div>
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
                {tripArrived ? (
                  <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
                ) : (
                  <Navigation size={14} className="shrink-0 mt-0.5" />
                )}
                <span>{gpsStatus}</span>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <Button
                type="button"
                onClick={toggleLiveTrip}
                disabled={!destination}
                className={cn(
                  "w-full h-11 rounded-xl gap-2 text-xs font-bold",
                  liveTripActive
                    ? "bg-[#DC2626] hover:bg-[#B91C1C] text-white"
                    : "bg-[#212E61] hover:bg-[#19234B] text-white"
                )}
              >
                {liveTripActive ? <Square size={14} /> : <Play size={14} />}
                <span>{liveTripActive ? "Stop Live Trip" : "Start Live Trip Tracking"}</span>
              </Button>

              {origin && destination && (
                <a
                  href={externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-11 rounded-xl border border-[#212E61]/25 bg-white hover:bg-[#EEF6F6] text-[#212E61] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <ExternalLink size={14} />
                  <span>Open Voice Directions in Google Maps</span>
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Step-by-Step Directions */}
        {routeSummary && routeSummary.steps.length > 0 && (
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#212E61] flex items-center gap-2">
              <RouteIcon size={15} className="text-[#CEA663]" />
              <span>Turn-by-Turn Steps</span>
            </h3>
            <ol className="space-y-2 max-h-60 overflow-y-auto pr-1 text-xs text-[#475569]">
              {routeSummary.steps.map((step, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 pb-2 border-b border-[#E6EAF0] last:border-b-0 last:pb-0"
                >
                  <span className="font-mono font-bold text-[#212E61] shrink-0">{idx + 1}.</span>
                  <div className="min-w-0 flex-1">
                    <p className="leading-relaxed">{step.instruction}</p>
                    {typeof step.distanceMeters === "number" && (
                      <p className="text-[11px] text-[#667085] tabular-nums mt-0.5">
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

      {/* Interactive Map Canvas */}
      <div className="xl:col-span-8 space-y-3">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E6EAF0] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#212E61] flex items-center gap-1.5">
              <MapPin size={14} className="text-[#CEA663]" />
              <span>{nextClickHint}</span>
            </span>
            <div className="flex items-center gap-3 text-[#667085] font-medium">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#059669]" /> Start (A)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" /> Destination (B)
              </span>
              {liveTripActive && (
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#212E61]" /> Live You
                </span>
              )}
            </div>
          </div>

          {mapUnavailable ? (
            <div className="p-8 bg-[#F7F8FA] text-center space-y-3">
              <AlertTriangle size={28} className="text-[#86602B] mx-auto" />
              <h3 className="text-base font-bold text-[#212E61]">Map Preview Unavailable</h3>
              <p className="text-xs text-[#667085] max-w-md mx-auto">
                The interactive map could not load right now. You can still choose a saved client home pin on the left or open voice directions in Google Maps.
              </p>
              {origin && destination && (
                <a
                  href={externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#212E61] text-white text-xs font-bold"
                >
                  <ExternalLink size={14} />
                  <span>Open Directions in Google Maps</span>
                </a>
              )}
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
                  <AdvancedMarker
                    position={{ lat: origin.lat, lng: origin.lng }}
                    title={`Start: ${origin.label}`}
                  >
                    <Pin background="#059669" borderColor="#FFFFFF" glyphColor="#FFFFFF" glyphText="A" />
                  </AdvancedMarker>
                )}

                {destination && (
                  <AdvancedMarker
                    position={{ lat: destination.lat, lng: destination.lng }}
                    title={`Destination: ${destination.label}`}
                  >
                    <Pin background="#DC2626" borderColor="#FFFFFF" glyphColor="#FFFFFF" glyphText="B" />
                  </AdvancedMarker>
                )}

                {liveTripActive && livePosition && (
                  <AdvancedMarker
                    position={{ lat: livePosition.lat, lng: livePosition.lng }}
                    title="Your Live GPS Position"
                  >
                    <Pin background="#212E61" borderColor="#CEA663" glyphColor="#FFFFFF" />
                  </AdvancedMarker>
                )}
              </GoogleMap>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#667085] px-1">
          <span>
            Tip: Click once for Start (A), click again for Destination (B), or pick any saved client home on the left.
          </span>
          {origin && destination && (
            <span className="inline-flex items-center gap-1 font-semibold text-[#212E61] tabular-nums">
              <Flag size={13} className="text-[#CEA663]" />
              {straightLineMeters !== null ? `${formatDistanceLabel(straightLineMeters)} direct` : ""}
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
    const loadDestinations = async () => {
      const options: SavedDestinationOption[] = [];
      const seen = new Set<string>();
      const pushOption = (docId: string, data: any, source: "CLIENT" | "BENEFICIARY") => {
        const geo = data?.geoFence || data?.homeGeoFence || data?.homeLocation;
        if (!geo || typeof geo.lat !== "number" || typeof geo.lng !== "number") return;
        const key = `${geo.lat.toFixed(4)},${geo.lng.toFixed(4)}:${data?.fullName || docId}`;
        if (seen.has(key)) return;
        seen.add(key);
        options.push({
          id: `${source}:${docId}`,
          label: String(data?.fullName || data?.name || "Client Home"),
          address: String(geo.addressLabel || data?.address || "Saved Home Pin"),
          lat: geo.lat,
          lng: geo.lng,
          source,
        });
      };

      try {
        const [clientsSnap, benSnap] = await Promise.all([
          getDocs(query(collection(db, "clients"), limit(40))).catch(() => null),
          getDocs(query(collection(db, "beneficiaries"), limit(40))).catch(() => null),
        ]);
        clientsSnap?.forEach((d) => pushOption(d.id, d.data(), "CLIENT"));
        benSnap?.forEach((d) => pushOption(d.id, d.data(), "BENEFICIARY"));
      } catch {
        // non-blocking
      }

      if (active) setSavedDestinations(options);
    };
    loadDestinations();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[#86602B]">
            {roleLabel} · Live Directions &amp; Trip Ping
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#212E61] tracking-tight mt-0.5">
            Route Map &amp; Trip Ping
          </h1>
          <p className="text-sm text-[#667085] mt-1">
            Tap two points on the map or search your start and destination to see the best way there.
          </p>
        </div>
      </div>

      {!apiKey ? (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-8 text-center space-y-2">
          <AlertTriangle size={28} className="text-[#86602B] mx-auto" />
          <h3 className="text-base font-bold text-[#212E61]">Google Maps Key Not Configured</h3>
          <p className="text-sm text-[#667085]">
            Please configure VITE_GOOGLE_MAPS_API_KEY in your environment settings to use live route planning.
          </p>
        </div>
      ) : (
        <APIProvider
          apiKey={apiKey}
          language="en"
          region="NG"
          libraries={["marker", "routes", "places"]}
        >
          <InnerNavigatorWorkspace
            user={user}
            savedDestinations={savedDestinations}
            initialDest={initialDest}
          />
        </APIProvider>
      )}
    </div>
  );
}
