import React, { useEffect, useMemo, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Clock,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { doc, setDoc, updateDoc } from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import CameraProofModal from "./CameraProofModal";
import { projectProofOfService } from "../../lib/proofOfService";
import {
  formatWatTime,
  getWatLastNoonBoundaryMs,
  getWatNextNoonBoundaryMs,
  getWatNowIso,
  getWatNowMs,
} from "../../lib/nigeriaTime";
import type { ActivityProofRecord } from "../../lib/vacsTypes";

export const CORE_ACTIVITIES = [
  { key: "Bathing", icon: "🚿", label: "Bathing" },
  { key: "Meals", icon: "🍽️", label: "Meals" },
  { key: "Meds Reminder", icon: "💊", label: "Meds Reminder" },
  { key: "Moving", icon: "🛏️", label: "Moving" },
  { key: "Laundry", icon: "🧺", label: "Laundry" },
  { key: "Walk", icon: "🚶", label: "Walk" },
  { key: "Clean", icon: "🧹", label: "Clean" },
  { key: "Mind Jog", icon: "🧠", label: "Mind Jog" },
] as const;

export type ActivityCountsMap = Record<string, number>;

export function createZeroCounts(): ActivityCountsMap {
  return CORE_ACTIVITIES.reduce((acc, item) => {
    acc[item.key] = 0;
    return acc;
  }, {} as ActivityCountsMap);
}

function formatCountdown(msRemaining: number): string {
  const totalSec = Math.max(0, Math.floor(msRemaining / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${hrs}h ${String(mins).padStart(2, "0")}m ${String(secs).padStart(2, "0")}s`;
}

interface ActivityTrackerProps {
  user: any;
  activeShift?: any;
  assignedClient?: any;
  onCountsChange?: (counts: ActivityCountsMap) => void;
  onProofCaptured?: (proof: ActivityProofRecord) => void;
}

export default function ActivityTracker({
  user,
  activeShift,
  assignedClient,
  onCountsChange,
  onProofCaptured,
}: ActivityTrackerProps) {
  const uid = auth.currentUser?.uid || user?.uid || "guest";
  const clientKey =
    activeShift?.clientId || assignedClient?.uid || assignedClient?.id || "default";
  const storageKey = `vacs_activity_counts_v2_${uid}_${clientKey}`;
  const proofsStorageKey = `vacs_activity_proofs_v1_${uid}_${clientKey}`;

  const loadClientCounts = (key: string): { counts: ActivityCountsMap; lastResetAt: string } => {
    try {
      const saved = localStorage.getItem(key);
      if (saved) {
        const parsed = JSON.parse(saved);
        const lastResetMs = parsed.lastResetAt ? Date.parse(parsed.lastResetAt) : 0;
        if (lastResetMs >= getWatLastNoonBoundaryMs()) {
          return {
            counts: { ...createZeroCounts(), ...(parsed.counts || {}) },
            lastResetAt: parsed.lastResetAt,
          };
        }
      }
    } catch {
      // ignore parse errors
    }
    const perClientStored = user?.activityCountersByClient?.[clientKey];
    if (perClientStored?.counts && perClientStored?.lastResetAt) {
      const fsReset = Date.parse(perClientStored.lastResetAt);
      if (!Number.isNaN(fsReset) && fsReset >= getWatLastNoonBoundaryMs()) {
        return {
          counts: { ...createZeroCounts(), ...perClientStored.counts },
          lastResetAt: perClientStored.lastResetAt,
        };
      }
    }
    if (clientKey === "default" && user?.activityCounters && user?.lastActivityResetAt) {
      const fsReset = Date.parse(user.lastActivityResetAt);
      if (!Number.isNaN(fsReset) && fsReset >= getWatLastNoonBoundaryMs()) {
        return {
          counts: { ...createZeroCounts(), ...user.activityCounters },
          lastResetAt: user.lastActivityResetAt,
        };
      }
    }
    return {
      counts: createZeroCounts(),
      lastResetAt: new Date(getWatLastNoonBoundaryMs()).toISOString(),
    };
  };

  const loadClientProofs = (key: string): ActivityProofRecord[] => {
    try {
      const saved = localStorage.getItem(key);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  };

  const [counts, setCounts] = useState<ActivityCountsMap>(() => loadClientCounts(storageKey).counts);
  const [lastResetAt, setLastResetAt] = useState<string>(() => loadClientCounts(storageKey).lastResetAt);
  const [proofs, setProofs] = useState<ActivityProofRecord[]>(() => loadClientProofs(proofsStorageKey));

  const [countdownText, setCountdownText] = useState<string>(() =>
    formatCountdown(getWatNextNoonBoundaryMs() - getWatNowMs())
  );
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [cameraTarget, setCameraTarget] = useState<{
    key: string;
    label: string;
  } | null>(null);

  useEffect(() => {
    const loaded = loadClientCounts(storageKey);
    setCounts(loaded.counts);
    setLastResetAt(loaded.lastResetAt);
    setProofs(loadClientProofs(proofsStorageKey));
    setConfirmResetOpen(false);
    setStatusNotice(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey, proofsStorageKey]);

  const clientName =
    activeShift?.clientName || assignedClient?.fullName || "Assigned Client";
  const clientId =
    activeShift?.clientId || assignedClient?.uid || assignedClient?.id || null;
  const shiftRef = activeShift?.id || "ACTIVE-VISIT";

  const persistState = async (nextCounts: ActivityCountsMap, resetIso: string) => {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ counts: nextCounts, lastResetAt: resetIso })
      );
    } catch {
      // ignore storage errors
    }

    if (auth.currentUser?.uid && user?.uid === auth.currentUser.uid) {
      try {
        await updateDoc(doc(db, "users", auth.currentUser.uid), {
          uid: auth.currentUser.uid,
          fullName: user?.fullName || user?.full_name || "Caregiver",
          email: user?.email || auth.currentUser.email,
          role: user?.role || "CAREGIVER",
          [`activityCountersByClient.${clientKey}`]: {
            counts: nextCounts,
            lastResetAt: resetIso,
            clientName,
          },
        });
      } catch {
        // non-blocking
      }
    }
  };

  const archiveAndReset = async (reason: "NOON_AUTO_RESET" | "MANUAL_RESET") => {
    const totalDone = (Object.values(counts) as number[]).reduce(
      (sum, n) => sum + Number(n || 0),
      0
    );
    const nowMs = getWatNowMs();
    const nowIso = new Date(nowMs).toISOString();
    const boundaryIso =
      reason === "NOON_AUTO_RESET"
        ? new Date(getWatLastNoonBoundaryMs(nowMs)).toISOString()
        : nowIso;

    if (totalDone > 0 && auth.currentUser?.uid) {
      try {
        const archiveId = `ARC-${Date.now()}`;
        const summaryList = (Object.entries(counts) as Array<[string, number]>)
          .filter(([, n]) => Number(n) > 0)
          .map(([k, n]) => `${k} (${n}x)`);
        await setDoc(doc(db, "care_logs", archiveId), {
          id: archiveId,
          entryType:
            reason === "NOON_AUTO_RESET"
              ? "NOON_AUTO_RESET_ARCHIVE"
              : "MANUAL_ACTIVITY_ARCHIVE",
          caregiverId: auth.currentUser.uid,
          caregiverName: user?.fullName || user?.email || "Caregiver",
          clientId,
          clientName,
          shiftId: activeShift?.id || null,
          activityCounts: counts,
          activities: summaryList,
          notes: `Previous cycle activity counts archived (${
            reason === "NOON_AUTO_RESET"
              ? "12:00 PM WAT Daily Auto-Reset"
              : "Shift Handover Reset"
          }) at ${formatWatTime(nowMs, true)}.`,
          timestamp: nowIso,
          watTimestamp: formatWatTime(nowMs, true),
          branchId: user?.branchId || "owerri",
          status: "ARCHIVED",
          rnReviewed: false,
        });
      } catch {
        // non-blocking
      }
    }

    const fresh = createZeroCounts();
    setCounts(fresh);
    setLastResetAt(boundaryIso);
    setConfirmResetOpen(false);
    await persistState(fresh, boundaryIso);
    setStatusNotice(
      reason === "NOON_AUTO_RESET"
        ? "12:00 PM WAT daily reset completed. Previous counts were archived to your shift log."
        : "Activity counters archived and reset to 0 for handover."
    );
    setTimeout(() => setStatusNotice(null), 5000);
  };

  useEffect(() => {
    if (onCountsChange) onCountsChange(counts);
  }, [counts, onCountsChange]);

  useEffect(() => {
    const tick = () => {
      const nowMs = getWatNowMs();
      const lastBoundary = getWatLastNoonBoundaryMs(nowMs);
      const storedResetMs = Date.parse(lastResetAt) || 0;

      if (storedResetMs < lastBoundary) {
        archiveAndReset("NOON_AUTO_RESET");
      }

      const nextNoon = getWatNextNoonBoundaryMs(nowMs);
      setCountdownText(formatCountdown(nextNoon - nowMs));
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastResetAt]);

  const decrementCount = (key: string) => {
    setCounts((prev) => {
      const nextVal = Math.max(0, (prev[key] || 0) - 1);
      const next = { ...prev, [key]: nextVal };
      persistState(next, lastResetAt);
      return next;
    });
  };

  const handleCameraProofConfirmed = async (proof: ActivityProofRecord) => {
    const nextCounts = {
      ...counts,
      [proof.activityKey]: (counts[proof.activityKey] || 0) + 1,
    };
    setCounts(nextCounts);
    await persistState(nextCounts, lastResetAt);

    const nextProofs = [proof, ...proofs].slice(0, 24);
    setProofs(nextProofs);
    try {
      localStorage.setItem(proofsStorageKey, JSON.stringify(nextProofs));
    } catch {
      // ignore storage quota errors
    }

    const activeUid = auth.currentUser?.uid || user?.uid;
    if (activeUid) {
      try {
        const logId = proof.id;
        await setDoc(doc(db, "care_logs", logId), {
          id: logId,
          entryType: "ACTIVITY_CAMERA_PROOF",
          caregiverId: activeUid,
          caregiverName: proof.caregiverName,
          clientId,
          clientName: proof.clientName,
          shiftId: activeShift?.id || null,
          activityKey: proof.activityKey,
          activities: [`${proof.activityKey} (Live Camera Proof)`],
          proofPhotoUrl: proof.photoDataUrl,
          captureMethod: "LIVE_CAMERA",
          capturedAtWat: proof.capturedAtWat,
          notes:
            proof.note ||
            `Live camera proof captured for ${proof.activityKey} at ${proof.capturedAtWat}.`,
          timestamp: proof.capturedAtIso || getWatNowIso(),
          branchId: user?.branchId || "owerri",
          status: "SAVED",
          rnReviewed: false,
        });
      } catch {
        // local cache still retained
      }

      // Project live camera proof to HR read-only Proof of Service (7 fields only)
      void projectProofOfService({
        shiftId: activeShift?.id || undefined,
        clientId,
        caregiverId: activeUid,
        clockIn: activeShift?.clockedInAt || proof.capturedAtIso || getWatNowIso(),
        clockOut: activeShift?.clockedOutAt || "",
        cameraProofUrl: proof.photoDataUrl,
        status: "VERIFIED",
        branchId: user?.branchId || "owerri",
      });
    }

    if (onProofCaptured) onProofCaptured(proof);
    setCameraTarget(null);
    setStatusNotice(
      `Live camera proof saved for ${proof.activityKey} at ${proof.capturedAtWat}.`
    );
    setTimeout(() => setStatusNotice(null), 5000);
  };

  const completedCategories = useMemo(
    () => CORE_ACTIVITIES.filter((a) => (counts[a.key] || 0) > 0).length,
    [counts]
  );
  const totalTaps = useMemo(
    () =>
      (Object.values(counts) as number[]).reduce(
        (sum, n) => sum + Number(n || 0),
        0
      ),
    [counts]
  );

  return (
    <section className="bg-white rounded-2xl border border-[#E6EAF0] p-4 sm:p-6 space-y-5">
      {/* Header + 12:00 PM WAT Auto-Reset Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E6EAF0] pb-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#065F46] bg-[#D1FAE5] border border-[#A7F3D0] px-2.5 py-1 rounded-lg">
              Live Camera Proof Required
            </span>
            <span className="text-xs font-semibold text-[#263044] bg-[#F7F8FA] border border-[#E6EAF0] px-2.5 py-1 rounded-lg inline-flex items-center gap-1.5 tabular-nums">
              <Clock size={14} className="text-[#212E61] shrink-0" />
              <span>Auto-resets daily at 12:00 PM WAT ({countdownText})</span>
            </span>
          </div>
          <h3 className="text-lg sm:text-xl font-bold text-[#263044] tracking-tight tabular-nums">
            Daily Care Activities for {clientName} ({completedCategories}/8 categories · {totalTaps} actions)
          </h3>
          <p className="text-xs text-[#475569]">
            Isolated per client log. Ongoing Graveyard Shift and 24-Hour Live-In timers continue uninterrupted past 12:00 PM WAT.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!confirmResetOpen ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmResetOpen(true)}
              className="gap-1.5"
            >
              <RotateCcw size={14} />
              Reset Now (Shift Handover)
            </Button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 p-2 rounded-xl bg-[#FEF3C7] border border-[#FDE68A]">
              <span className="text-xs font-semibold text-[#92400E] px-1">
                Archive &amp; reset to 0?
              </span>
              <Button
                type="button"
                size="sm"
                onClick={() => archiveAndReset("MANUAL_RESET")}
                className="bg-[#92400E] hover:bg-[#78350F] text-white"
              >
                Confirm
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setConfirmResetOpen(false)}
              >
                Cancel
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Anti-Fake-Upload Policy Notice */}
      <div className="p-3.5 rounded-xl bg-[#FEF3C7]/70 border border-[#FDE68A] text-[#92400E] flex items-start sm:items-center gap-2.5">
        <ShieldCheck size={18} className="shrink-0 mt-0.5 sm:mt-0" />
        <p className="text-xs font-semibold leading-relaxed">
          Live Camera Capture Only: Gallery &amp; file uploads disabled to keep proof accurate.
        </p>
      </div>

      {/* Progress bar */}
      <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
        <div
          className="h-full bg-[#212E61] rounded-full transition-[width] duration-150"
          style={{ width: `${Math.round((completedCategories / 8) * 100)}%` }}
        />
      </div>

      {statusNotice && (
        <div className="p-3.5 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-sm font-medium flex items-center gap-2">
          <CheckCircle2 size={16} className="shrink-0" />
          <span className="min-w-0 break-words">{statusNotice}</span>
        </div>
      )}

      {/* 8 Exact Core Daily Activities with Live Camera Proof Trigger */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {CORE_ACTIVITIES.map((item) => {
          const count = counts[item.key] || 0;
          const active = count > 0;
          const latestProof = proofs.find((p) => p.activityKey === item.key);

          return (
            <div
              key={item.key}
              className={cn(
                "rounded-xl border p-3.5 sm:p-4 flex flex-col justify-between gap-3 min-w-0 transition-colors",
                active
                  ? "bg-[#D1FAE5]/35 border-[#10B981]"
                  : "bg-[#F7F8FA] border-[#E6EAF0]"
              )}
            >
              <div className="min-w-0 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-2xl leading-none" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span
                    className={cn(
                      "min-w-[30px] h-7 px-2 rounded-lg text-xs font-mono font-bold inline-flex items-center justify-center tabular-nums shrink-0",
                      active
                        ? "bg-[#065F46] text-white"
                        : "bg-white text-[#667085] border border-[#E6EAF0]"
                    )}
                  >
                    {count}
                  </span>
                </div>
                <p className="text-sm sm:text-base font-bold text-[#263044] break-words">
                  {item.label}
                </p>
                <p className="text-xs text-[#667085] leading-snug">
                  Live Camera Capture Only: Gallery &amp; file uploads disabled.
                </p>
                {latestProof && (
                  <p className="text-xs font-semibold text-[#065F46] tabular-nums truncate">
                    Last proof: {latestProof.capturedAtWat}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-[#E6EAF0]">
                <button
                  type="button"
                  onClick={() => decrementCount(item.key)}
                  disabled={count === 0}
                  aria-label={`Decrease ${item.label} count`}
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-white border border-[#E6EAF0] text-[#263044] flex items-center justify-center disabled:opacity-40 hover:bg-slate-100 cursor-pointer shrink-0"
                >
                  <Minus size={16} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCameraTarget({ key: item.key, label: item.label })
                  }
                  aria-label={`Capture live camera proof for ${item.label}`}
                  className="flex-1 min-h-[44px] px-2.5 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer min-w-0"
                >
                  <Camera size={15} className="shrink-0" />
                  <Plus size={14} className="shrink-0" />
                  <span className="truncate">Camera Proof</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Live Camera Proofs Captured This Cycle */}
      {proofs.length > 0 && (
        <div className="pt-4 border-t border-[#E6EAF0] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-[#263044]">
              Timestamped Live Camera Proofs ({proofs.length})
            </h4>
            <span className="text-xs font-semibold text-[#065F46]">
              Synced for RN &amp; Super Admin Audit
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {proofs.slice(0, 8).map((proof) => (
              <div
                key={proof.id}
                className="rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] overflow-hidden flex flex-col"
              >
                <img
                  src={proof.photoDataUrl}
                  alt={`${proof.activityKey} live proof`}
                  className="w-full h-32 object-cover bg-slate-900"
                />
                <div className="p-3 space-y-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#263044] truncate">
                      {proof.activityKey}
                    </span>
                    <span className="text-xs font-semibold text-[#065F46] shrink-0">
                      Live
                    </span>
                  </div>
                  <p className="text-xs font-mono text-[#667085] tabular-nums truncate">
                    {proof.capturedAtWat}
                  </p>
                  <p className="text-xs text-[#667085] truncate">
                    Shift: {proof.shiftId}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CMS / RN Assigned Client Care Routine Tasks */}
      {Array.isArray(assignedClient?.routineTasks) &&
        assignedClient.routineTasks.length > 0 && (
          <div className="pt-4 border-t border-[#E6EAF0] space-y-2.5">
            <p className="text-xs font-semibold text-[#667085]">
              RN-Assigned Daily Care Routine for {assignedClient.fullName || "Client"}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {assignedClient.routineTasks.map((task: string, idx: number) => (
                <div
                  key={idx}
                  className="px-3.5 py-2.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-sm font-medium text-[#263044] flex items-start gap-2 min-w-0"
                >
                  <CheckCircle2
                    size={16}
                    className="text-[#212E61] shrink-0 mt-0.5"
                  />
                  <span className="min-w-0 break-words">{task}</span>
                </div>
              ))}
            </div>
          </div>
        )}

      <CameraProofModal
        isOpen={Boolean(cameraTarget)}
        activityKey={cameraTarget?.key || ""}
        activityLabel={cameraTarget?.label || ""}
        shiftId={shiftRef}
        caregiverId={uid}
        caregiverName={user?.fullName || user?.full_name || "Caregiver"}
        clientName={clientName}
        onClose={() => setCameraTarget(null)}
        onCaptureConfirmed={handleCameraProofConfirmed}
      />
    </section>
  );
}
