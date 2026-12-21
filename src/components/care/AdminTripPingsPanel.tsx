import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  Navigation,
  RefreshCw,
} from "lucide-react";
import { auth } from "../../lib/firebase";
import { formatDistanceLabel } from "../../lib/geofencing";
import { cn } from "../../lib/utils";

interface TripPingRecord {
  pingId: string;
  staffUid: string;
  staffId: string;
  staffName: string;
  shiftId?: string | null;
  clientId?: string | null;
  clientName?: string | null;
  originLat?: number | null;
  originLng?: number | null;
  originLabel?: string | null;
  destLat?: number | null;
  destLng?: number | null;
  destLabel?: string | null;
  currentLat?: number | null;
  currentLng?: number | null;
  distanceMeters?: number | null;
  accuracyMeters?: number | null;
  travelMode?: string;
  status: string;
  note?: string | null;
  createdAtWat: string;
  updatedAtWat: string;
}

export default function AdminTripPingsPanel({ roleLabel }: { roleLabel: string }) {
  const [pings, setPings] = useState<TripPingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadPings = useCallback(async () => {
    setErrorMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch("/api/trip-pings", {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          "x-vacs-role": roleLabel.toUpperCase().includes("SUPER")
            ? "SUPERADMIN"
            : roleLabel.toUpperCase().includes("RN")
            ? "RN"
            : "COORDINATOR",
        },
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data?.error || "Could not load field trip pings.");
        return;
      }
      setPings(Array.isArray(data.pings) ? data.pings : []);
    } catch {
      setErrorMsg("Could not reach the server to load trip pings.");
    } finally {
      setLoading(false);
    }
  }, [roleLabel]);

  useEffect(() => {
    loadPings();
    const timer = window.setInterval(loadPings, 15000);
    return () => window.clearInterval(timer);
  }, [loadPings]);

  return (
    <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6EAF0] pb-3">
        <div>
          <h3 className="text-base font-bold text-[#212E61] flex items-center gap-2">
            <Navigation size={16} className="text-[#CEA663]" />
            Recent Field Staff Trip Pings
          </h3>
          <p className="text-xs text-[#667085] mt-0.5">
            Live check-in trips linked to active shifts and client homes (12-hour WAT time).
          </p>
        </div>
        <button
          type="button"
          onClick={loadPings}
          className="px-3 py-1.5 rounded-lg border border-[#E6EAF0] bg-[#F7F8FA] hover:bg-white text-xs font-semibold text-[#212E61] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <p className="text-xs text-[#667085] py-6 text-center">Loading trip pings...</p>
      ) : pings.length === 0 ? (
        <p className="text-xs text-[#667085] py-6 text-center">
          No field trip pings have been sent yet. When a staff member starts a trip or drops a ping, it appears here right away.
        </p>
      ) : (
        <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
          {pings.map((p) => {
            const lat = p.currentLat ?? p.originLat;
            const lng = p.currentLng ?? p.originLng;
            const mapsLink =
              typeof lat === "number" && typeof lng === "number"
                ? `https://www.google.com/maps?q=${lat},${lng}`
                : null;
            const isArrived = p.status === "ARRIVED";
            const isActive = p.status === "ACTIVE";
            return (
              <div
                key={p.pingId}
                className="p-3.5 rounded-xl border border-[#E6EAF0] bg-[#FAFBFD] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#212E61]">{p.staffName}</span>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#212E61] text-[#CEA663]">
                      {p.staffId}
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold text-[10px]",
                        isArrived
                          ? "bg-[#D1FAE5] text-[#065F46]"
                          : isActive
                          ? "bg-[#DBEAFE] text-[#1E40AF]"
                          : "bg-slate-200 text-slate-700"
                      )}
                    >
                      {isArrived ? <CheckCircle2 size={11} /> : <Navigation size={11} />}
                      {p.status.replace(/_/g, " ")}
                    </span>
                  </div>
                  <p className="text-[#475569] truncate">
                    <MapPin size={12} className="inline mr-1 text-[#86602B]" />
                    {p.clientName ? `Client: ${p.clientName}` : "General Visit"}
                    {p.destLabel ? ` → ${p.destLabel}` : ""}
                    {p.shiftId ? ` · Shift ${p.shiftId}` : ""}
                  </p>
                  <p className="text-[11px] text-[#667085] flex flex-wrap items-center gap-2 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Clock size={11} /> {p.updatedAtWat || p.createdAtWat}
                    </span>
                    {typeof p.distanceMeters === "number" && (
                      <span>· {formatDistanceLabel(p.distanceMeters)} away</span>
                    )}
                    {typeof p.accuracyMeters === "number" && (
                      <span>· ±{Math.round(p.accuracyMeters)} m accuracy</span>
                    )}
                  </p>
                  {p.note && <p className="text-[11px] text-[#334155] italic">“{p.note}”</p>}
                </div>

                {mapsLink && (
                  <a
                    href={mapsLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E6EAF0] bg-white hover:bg-[#EEF6F6] text-[#212E61] font-semibold shrink-0 w-fit"
                  >
                    <ExternalLink size={12} /> Open Pin
                  </a>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
