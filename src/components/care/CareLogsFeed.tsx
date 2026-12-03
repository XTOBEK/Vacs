import React, { useEffect, useState } from "react";
import { Activity, AlertTriangle, Camera, CheckCircle2, ClipboardCheck } from "lucide-react";
import { collection, doc, onSnapshot, updateDoc } from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import { formatWatDateTime, getWatNowIso } from "../../lib/nigeriaTime";

interface CareLogsFeedProps {
  reviewerUser: any;
  viewerRole?: "CAREGIVER" | "COORDINATOR" | "RN" | "SUPERADMIN";
  maxItems?: number;
}

function toMs(val: any): number {
  if (!val) return 0;
  if (typeof val === "number") return val;
  if (typeof val === "string") {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof val?.seconds === "number") return val.seconds * 1000;
  return 0;
}

export default function CareLogsFeed({
  reviewerUser,
  viewerRole,
  maxItems = 20,
}: CareLogsFeedProps) {
  const effectiveRole: "CAREGIVER" | "COORDINATOR" | "RN" | "SUPERADMIN" =
    viewerRole ||
    (reviewerUser?.isSuper ||
    reviewerUser?.email?.toLowerCase?.() === "princewill.iwuoha@gmail.com"
      ? "SUPERADMIN"
      : reviewerUser?.role === "RN"
      ? "RN"
      : reviewerUser?.role === "ADMIN"
      ? "COORDINATOR"
      : "CAREGIVER");
  const canReviewLogs = effectiveRole === "RN" || effectiveRole === "SUPERADMIN";

  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, "care_logs"),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a: any, b: any) => toMs(b.timestamp) - toMs(a.timestamp));
        setLogs(list);
        setLoading(false);
      },
      (err) => {
        console.warn("care_logs feed warning:", err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const handleMarkReviewed = async (logId: string) => {
    if (!canReviewLogs) return;
    setUpdatingId(logId);
    try {
      await updateDoc(doc(db, "care_logs", logId), {
        rnReviewed: true,
        rnReviewedBy:
          reviewerUser?.fullName || auth.currentUser?.email || "RN Supervisor",
        rnReviewedAt: getWatNowIso(),
      });
    } catch (err) {
      console.warn("Review update failed:", err);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSaveRnNote = async (log: any, toggleFlag?: boolean) => {
    if (!canReviewLogs) return;
    const draftText = (noteDrafts[log.id] ?? log.rnNote ?? "").trim();
    const nextFlag = typeof toggleFlag === "boolean" ? toggleFlag : Boolean(log.flaggedToRn);
    setUpdatingId(log.id);
    try {
      await updateDoc(doc(db, "care_logs", log.id), {
        rnNote: draftText,
        flaggedToRn: nextFlag,
        rnReviewedBy:
          reviewerUser?.fullName || auth.currentUser?.email || "RN Supervisor",
        rnReviewedAt: getWatNowIso(),
      });
    } catch (err) {
      console.warn("RN note update failed:", err);
    } finally {
      setUpdatingId(null);
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-sm font-medium text-[#475569] bg-white rounded-2xl border border-[#E2E8F0]">
        Loading shift logs &amp; wellness readings...
      </div>
    );
  }

  return (
    <section className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
      <div className="p-4 sm:p-6 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#0F4C5C]/10 text-[#0F4C5C] flex items-center justify-center shrink-0">
            <Activity size={20} />
          </div>
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-[#1E293B] tracking-tight">
              Shift Logs &amp; Wellness Readings Feed
            </h3>
            <p className="text-xs sm:text-sm text-[#475569]">
              {effectiveRole === "COORDINATOR"
                ? "Read-only branch submission timestamps and activity summary"
                : "Live caregiver wellness entries, daily activity counts, and RN notes"}
            </p>
          </div>
        </div>
        <span className="px-3 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[#1E293B] text-xs font-semibold tabular-nums shrink-0">
          {logs.length} Entries
        </span>
      </div>

      {logs.length === 0 ? (
        <div className="p-10 text-center text-sm text-[#475569]">
          No shift wellness readings or activity logs have been submitted yet.
        </div>
      ) : (
        <div className="divide-y divide-[#E2E8F0]">
          {logs.slice(0, maxItems).map((log) => {
            const vitals = log.vitals || {};
            const hasOutOfRange =
              Array.isArray(log.outOfRangeFlags) &&
              log.outOfRangeFlags.length > 0;
            const timeStr = log.watTimestamp
              ? log.watTimestamp
              : log.timestamp
              ? formatWatDateTime(toMs(log.timestamp))
              : "Recent";

            return (
              <div
                key={log.id}
                className={cn(
                  "p-4 sm:p-6 flex flex-col lg:flex-row lg:items-start justify-between gap-4",
                  hasOutOfRange || log.flaggedToRn
                    ? "bg-[#FEF3C7]/35"
                    : "bg-white"
                )}
              >
                <div className="space-y-2.5 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-[#1E293B]">
                      {log.clientName || "Client Visit"}
                    </span>
                    <span className="text-xs text-[#475569]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-sm font-semibold text-[#0F4C5C]">
                      {log.caregiverName || "Caregiver"}
                    </span>
                    <span className="text-xs font-medium text-[#475569] tabular-nums">
                      {timeStr}
                    </span>
                    {(hasOutOfRange || log.flaggedToRn) && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-xs font-semibold">
                        <AlertTriangle size={12} /> Needs Attention
                      </span>
                    )}
                    {log.rnReviewed && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#D1FAE5] text-[#065F46] border border-[#A7F3D0] text-xs font-semibold">
                        <CheckCircle2 size={12} /> Reviewed
                      </span>
                    )}
                  </div>

                  {/* Wellness readings */}
                  <div className="flex flex-wrap gap-2 text-xs tabular-nums">
                    {vitals.temp != null && (
                      <span className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] font-medium text-[#1E293B]">
                        Temp: <strong>{vitals.temp} °C</strong>
                      </span>
                    )}
                    {vitals.hr != null && (
                      <span className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] font-medium text-[#1E293B]">
                        HR: <strong>{vitals.hr} bpm</strong>
                      </span>
                    )}
                    {vitals.glucose != null && (
                      <span className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] font-medium text-[#1E293B]">
                        Glucose: <strong>{vitals.glucose} mg/dL</strong>
                      </span>
                    )}
                    {(vitals.sys != null || vitals.dia != null) && (
                      <span className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] font-medium text-[#1E293B]">
                        BP:{" "}
                        <strong>
                          {vitals.sys ?? "--"}/{vitals.dia ?? "--"} mmHg
                        </strong>
                      </span>
                    )}
                    {vitals.o2 != null && (
                      <span className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] font-medium text-[#1E293B]">
                        SpO2: <strong>{vitals.o2}%</strong>
                      </span>
                    )}
                    {log.mood && (
                      <span className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] font-medium text-[#0F4C5C]">
                        Mood: {log.mood} · Appetite: {log.appetite || "Good"}
                      </span>
                    )}
                  </div>

                  {hasOutOfRange && (
                    <p className="text-xs sm:text-sm font-semibold text-[#92400E] break-words">
                      Flagged: {log.outOfRangeFlags.join(" · ")}
                    </p>
                  )}

                  {Array.isArray(log.activities) &&
                    log.activities.length > 0 && (
                      <p className="text-xs sm:text-sm text-[#475569] break-words">
                        <span className="font-semibold text-[#1E293B]">
                          Activities:
                        </span>{" "}
                        {log.activities.join(", ")}
                      </p>
                    )}

                  {log.notes && (
                    <p className="text-sm text-[#475569] bg-[#F8FAFC] px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] break-words">
                      "{log.notes}"
                    </p>
                  )}

                  {log.rnNote && (
                    <p className="text-xs sm:text-sm text-[#0F4C5C] bg-[#0F4C5C]/5 px-3.5 py-2 rounded-xl border border-[#0F4C5C]/20 font-medium break-words">
                      <strong>RN Note:</strong> {log.rnNote}
                    </p>
                  )}

                  {log.proofPhotoUrl && (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                      <img
                        src={log.proofPhotoUrl}
                        alt={`${log.activityKey || "Activity"} live camera proof`}
                        className="w-full sm:w-36 h-24 object-cover rounded-lg border border-[#E2E8F0] shrink-0"
                      />
                      <div className="min-w-0 space-y-1">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#D1FAE5] text-[#065F46] border border-[#A7F3D0] text-xs font-semibold">
                          <Camera size={12} /> Live Camera Proof
                        </span>
                        <p className="text-xs font-semibold text-[#1E293B]">
                          {log.activityKey || "Daily Care Activity"} ·{" "}
                          <span className="font-mono tabular-nums">
                            {log.capturedAtWat || timeStr}
                          </span>
                        </p>
                      </div>
                    </div>
                  )}

                  {canReviewLogs && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="text"
                        value={noteDrafts[log.id] ?? log.rnNote ?? ""}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({
                            ...prev,
                            [log.id]: e.target.value,
                          }))
                        }
                        placeholder="Add RN review note (optional)..."
                        className="flex-1 h-10 px-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#1E293B]"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={updatingId === log.id}
                        onClick={() => handleSaveRnNote(log)}
                        className="h-10 rounded-xl text-xs font-semibold shrink-0"
                      >
                        Save Note
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={log.flaggedToRn ? "danger" : "outline"}
                        disabled={updatingId === log.id}
                        onClick={() => handleSaveRnNote(log, !log.flaggedToRn)}
                        className="h-10 rounded-xl text-xs font-semibold shrink-0"
                      >
                        {log.flaggedToRn ? "Clear Flag" : "Flag Issue"}
                      </Button>
                    </div>
                  )}
                </div>

                {canReviewLogs && !log.rnReviewed && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={updatingId === log.id}
                    onClick={() => handleMarkReviewed(log.id)}
                    variant="outline"
                    className="gap-1.5 shrink-0"
                  >
                    <ClipboardCheck size={15} />
                    {updatingId === log.id ? "Signing..." : "Mark Reviewed"}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
