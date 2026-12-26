import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRightLeft,
  Camera,
  CheckCircle2,
  Clock,
  Coffee,
  Globe,
  Lock,
  MapPin,
  Navigation,
  Play,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
  UserCheck,
} from "lucide-react";
import { addDoc, collection, doc, limit, onSnapshot, query, setDoc, updateDoc } from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { getAuthenticatedHeaders } from "../../lib/rbac";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import { GeoFenceMapCard } from "./GeoFenceMapCard";
import CameraProofModal from "./CameraProofModal";
import { projectProofOfService } from "../../lib/proofOfService";
import {
  buildDemoInFenceCoords,
  getGeoAuditDocId,
  resolveClientGeoFence,
  validateGeoFenceArrival,
  type GeoCheckInStatus,
  type GeoCheckInValidationResult,
} from "../../lib/geofencing";
import {
  evaluateShiftTiming,
  formatHmLabel,
  formatHmsDuration,
  formatWatScheduleRange,
  formatWatTime,
  getWatDateKey,
  getWatNowIso,
  getWatNowMs,
  getWatSyncStatus,
  subscribeWatSync,
  syncNigeriaWorldTime,
} from "../../lib/nigeriaTime";
import { formatCaregiverRank } from "../../lib/autoUsers";
import {
  acquireClientShiftLockAtomic,
  buildClockInBlockedBannerText,
  getLocalShiftLockSnapshot,
  markSignOutHandoverPendingAtomic,
  refreshShiftLocksFromServer,
  releaseLockViaHandoverAtomic,
  requestClientUnlockAtomic,
  subscribeShiftLocks,
} from "../../lib/shiftLocks";
import {
  CORE_ACTIVITIES,
  type ActivityCountsMap,
} from "./ActivityTracker";
import { buildInitialSeedHandover } from "../../lib/mockData";
import {
  deriveShiftFromTier,
  type ShiftBreakInterval,
  type ShiftHandoverRecord,
} from "../../lib/vacsTypes";

export function useNigeriaClock() {
  const [watNowMs, setWatNowMs] = useState<number>(() => getWatNowMs());
  const [syncInfo, setSyncInfo] = useState(() => getWatSyncStatus());

  useEffect(() => {
    syncNigeriaWorldTime();
    const unsub = subscribeWatSync(() => setSyncInfo(getWatSyncStatus()));
    const interval = setInterval(() => {
      setWatNowMs(getWatNowMs());
    }, 1000);
    return () => {
      unsub();
      clearInterval(interval);
    };
  }, []);

  return { watNowMs, syncInfo };
}

export function WatLiveClockBadge({ compact = false }: { compact?: boolean }) {
  const { watNowMs, syncInfo } = useNigeriaClock();
  const timeText = formatWatTime(watNowMs, !compact);

  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-[#263044] tabular-nums shrink-0",
        compact ? "px-2.5 py-1.5 text-xs" : "px-3.5 py-2 text-xs sm:text-sm"
      )}
      title={`${syncInfo.label} · Timezone: Africa/Lagos (UTC+1)`}
    >
      <Globe size={14} className="text-[#212E61] shrink-0" />
      <span className="font-mono font-bold whitespace-nowrap">{timeText}</span>
      {!compact && (
        <span className="text-xs font-medium text-[#667085] hidden md:inline whitespace-nowrap">
          · Africa/Lagos ({syncInfo.label})
        </span>
      )}
    </div>
  );
}

interface ActiveShiftTimerPanelProps {
  user: any;
  activeShift: any;
  assignedClient?: any;
  shifts: any[];
  embeddedSurface?: boolean;
  hideVisitList?: boolean;
  onLocalShiftUpdate?: (updatedShift: any) => void;
  onSelectClientId?: (clientId: string) => void;
}

export function ActiveShiftTimerPanel({
  user,
  activeShift,
  assignedClient,
  shifts,
  embeddedSurface = false,
  hideVisitList = false,
  onLocalShiftUpdate,
  onSelectClientId,
}: ActiveShiftTimerPanelProps) {
  const { watNowMs } = useNigeriaClock();
  const [lockSnapshot, setLockSnapshot] = useState(() =>
    getLocalShiftLockSnapshot()
  );
  const [selectedShiftId, setSelectedShiftId] = useState<string | null>(
    activeShift?.id || null
  );
  const [geoFeedback, setGeoFeedback] = useState<string | null>(null);
  const [arrivalCheck, setArrivalCheck] = useState<GeoCheckInValidationResult | null>(null);
  const [verifyingGps, setVerifyingGps] = useState(false);
  const [showExceptionBox, setShowExceptionBox] = useState(false);
  const [exceptionMode, setExceptionMode] = useState<"OUTSIDE" | "GPS_BLOCKED">("OUTSIDE");
  const [exceptionReason, setExceptionReason] = useState("");
  const [exceptionError, setExceptionError] = useState<string | null>(null);
  const [lockConflictError, setLockConflictError] = useState<string | null>(null);
  const [clockingIn, setClockingIn] = useState(false);
  const [breakReason, setBreakReason] = useState("Short Rest / Hydration");
  const [showEarlyWarning, setShowEarlyWarning] = useState(false);
  const [earlyExitReason, setEarlyExitReason] = useState("");
  const [earlyError, setEarlyError] = useState<string | null>(null);
  const [overtimeReason, setOvertimeReason] = useState("");
  const [overtimeSubmitted, setOvertimeSubmitted] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [arrivalCamModalOpen, setArrivalCamModalOpen] = useState(false);
  const [arrivalCameraUrl, setArrivalCameraUrl] = useState<string>(
    activeShift?.clockInCameraProofUrl || ""
  );
  const [arrivalCameraWat, setArrivalCameraWat] = useState<string>(
    activeShift?.clockInCameraAtWat || ""
  );

  useEffect(() => {
    refreshShiftLocksFromServer().then((snap) => setLockSnapshot(snap));
    return subscribeShiftLocks(() => {
      setLockSnapshot(getLocalShiftLockSnapshot());
    });
  }, []);

  useEffect(() => {
    setSelectedShiftId(activeShift?.id || null);
    setLockConflictError(null);
    setGeoFeedback(null);
    setArrivalCheck(null);
    setShowExceptionBox(false);
    setExceptionReason("");
    setExceptionError(null);
    setArrivalCameraUrl(activeShift?.clockInCameraProofUrl || "");
    setArrivalCameraWat(activeShift?.clockInCameraAtWat || "");
  }, [activeShift?.id, user?.uid]);

  const displayedShift = useMemo(() => {
    if (!selectedShiftId) return activeShift;
    const match = shifts.find((s) => s.id === selectedShiftId);
    if (!match) return activeShift;
    if (activeShift && match.id === activeShift.id) return activeShift;
    return match;
  }, [selectedShiftId, shifts, activeShift]);

  const currentStaffId = user?.isDemoPersona
    ? user.uid
    : auth.currentUser?.uid || user?.uid || "caregiver-a-amaka";
  const currentStaffName =
    user?.fullName || user?.full_name || auth.currentUser?.email || "Caregiver";
  const currentStaffRank = formatCaregiverRank(user?.rank, user?.tier);

  const targetClientId =
    displayedShift?.clientId || assignedClient?.id || "VAC-CL-112";
  const activeClientLock = lockSnapshot.locks[targetClientId] || null;
  const conflictLock =
    activeClientLock &&
    (activeClientLock.shiftStatus === "ACTIVE" ||
      activeClientLock.shiftStatus === "HANDOVER_PENDING") &&
    activeClientLock.activeStaffId !== currentStaffId
      ? activeClientLock
      : null;
  const isHandoverPendingForMe = Boolean(
    activeClientLock &&
      activeClientLock.shiftStatus === "HANDOVER_PENDING" &&
      activeClientLock.activeStaffId === currentStaffId
  );

  const shiftStatus = isHandoverPendingForMe || displayedShift?.status === "HANDOVER_PENDING"
    ? "HANDOVER_PENDING"
    : displayedShift?.status === "ONGOING" ||
      (activeClientLock?.shiftStatus === "ACTIVE" &&
        activeClientLock.activeStaffId === currentStaffId)
    ? "ONGOING"
    : displayedShift?.status || "ASSIGNED";

  const clockInIso =
    displayedShift?.clockedInAt ||
    (activeClientLock?.activeStaffId === currentStaffId
      ? activeClientLock.clockInTimeIso
      : undefined);
  const timing = useMemo(
    () => evaluateShiftTiming(displayedShift, watNowMs, clockInIso),
    [displayedShift, watNowMs, clockInIso]
  );

  const clientLabel =
    displayedShift?.clientName ||
    assignedClient?.fullName ||
    "Assigned Client";
  const clientArea =
    displayedShift?.location ||
    assignedClient?.address ||
    "Client Care Zone";
  const scheduleLabel = `${displayedShift?.date || getWatDateKey(watNowMs)} · ${formatWatScheduleRange(
    displayedShift?.startTime || "08:00",
    displayedShift?.endTime || "16:00"
  )}`;
  const derivedTierInfo = useMemo(
    () => deriveShiftFromTier(displayedShift?.serviceTier || assignedClient?.serviceTier),
    [displayedShift?.serviceTier, assignedClient?.serviceTier]
  );

  const clientGeoFence = useMemo(
    () => resolveClientGeoFence(assignedClient, displayedShift),
    [assignedClient, displayedShift]
  );

  const storedGeoValidation = displayedShift?.checkInGeoValidation || null;
  const displayCoords = arrivalCheck
    ? arrivalCheck.caregiverCoords
    : storedGeoValidation &&
      typeof storedGeoValidation.caregiverLat === "number" &&
      typeof storedGeoValidation.caregiverLng === "number"
    ? { lat: storedGeoValidation.caregiverLat, lng: storedGeoValidation.caregiverLng }
    : null;
  const displayDistanceMeters = arrivalCheck
    ? arrivalCheck.distanceMeters
    : typeof storedGeoValidation?.distanceMeters === "number"
    ? storedGeoValidation.distanceMeters
    : null;
  const displayWithinFence = arrivalCheck
    ? arrivalCheck.withinFence
    : typeof storedGeoValidation?.withinFence === "boolean"
    ? storedGeoValidation.withinFence
    : null;
  const displayAccuracyMeters = arrivalCheck
    ? arrivalCheck.accuracyMeters
    : typeof storedGeoValidation?.accuracyMeters === "number"
    ? storedGeoValidation.accuracyMeters
    : null;

  const persistShiftPatch = async (patch: Record<string, any>) => {
    const updated = { ...(displayedShift || {}), ...patch };
    if (onLocalShiftUpdate) onLocalShiftUpdate(updated);

    if (displayedShift?.id && !displayedShift?.isDemoFallback) {
      try {
        await updateDoc(doc(db, "shifts", displayedShift.id), patch);
      } catch {
        // non-blocking for demo/offline fallback
      }
    }
  };

  const completeClockIn = async (
    lat: number,
    lng: number,
    source: string,
    validation: GeoCheckInValidationResult | null,
    overrideStatus?: GeoCheckInStatus,
    overrideReasonText?: string
  ) => {
    setLockConflictError(null);
    const shiftId = displayedShift?.id || `SHIFT-${Date.now()}`;
    const lockRes = await acquireClientShiftLockAtomic({
      clientId: targetClientId,
      clientName: clientLabel,
      staffId: currentStaffId,
      staffName: currentStaffName,
      staffRank: currentStaffRank,
      shiftId,
      serviceTier: displayedShift?.serviceTier || assignedClient?.serviceTier || "TIER_1",
      careSpecialty: displayedShift?.careSpecialty || assignedClient?.careSpecialty || "GENERAL",
    });

    if (!lockRes.ok || !("lock" in lockRes)) {
      setLockConflictError(
        "message" in lockRes
          ? lockRes.message
          : "Clock-In Blocked: another caregiver is currently active for this client."
      );
      setGeoFeedback(null);
      setClockingIn(false);
      return;
    }

    const acquiredLock = lockRes.lock;
    const nowIso = acquiredLock.clockInTimeIso || getWatNowIso();
    const nowWat = acquiredLock.clockInTimeWAT || formatWatTime(nowIso, false);
    const geoStatus: GeoCheckInStatus =
      overrideStatus ||
      (validation?.withinFence ? "INSIDE_GEOFENCE" : "OUTSIDE_EXCEPTION_OVERRIDE");
    const isExceptionOverride =
      geoStatus === "OUTSIDE_EXCEPTION_OVERRIDE" ||
      geoStatus === "GPS_UNAVAILABLE_OVERRIDE";

    const geoRecord = {
      status: geoStatus,
      withinFence: validation?.withinFence ?? false,
      distanceMeters: validation?.distanceMeters ?? 0,
      radiusMeters: clientGeoFence.radiusMeters,
      accuracyMeters: validation?.accuracyMeters ?? null,
      caregiverLat: lat,
      caregiverLng: lng,
      clientLat: clientGeoFence.lat,
      clientLng: clientGeoFence.lng,
      overrideReason: overrideReasonText?.trim() || null,
      checkedAtWat: nowWat,
      checkedAtIso: nowIso,
      source,
    };

    if (auth.currentUser?.uid && auth.currentUser.uid === currentStaffId) {
      try {
        await updateDoc(doc(db, "users", auth.currentUser.uid), {
          uid: currentStaffId,
          fullName: currentStaffName,
          email: user?.email || auth.currentUser?.email,
          role: user?.role || "CAREGIVER",
          lastLocation: {
            lat,
            lng,
            source,
            geoFenceStatus: geoStatus,
            withinFence: geoRecord.withinFence,
            distanceMeters: geoRecord.distanceMeters,
            radiusMeters: geoRecord.radiusMeters,
            timestamp: nowIso,
            watTimestamp: nowWat,
          },
          shiftStatus: "ONGOING",
          availabilityState: "On Active Visit",
          lastClockIn: nowIso,
        });
      } catch {
        // allow fallback demo continuation
      }

      try {
        const auditId = getGeoAuditDocId(shiftId, currentStaffId);
        await setDoc(doc(db, "geo_checkins", auditId), {
          caregiverId: currentStaffId,
          caregiverName: currentStaffName,
          clientId: targetClientId,
          clientName: clientLabel,
          shiftId,
          branchId: user?.branchId || displayedShift?.branchId || "owerri",
          status: geoStatus,
          withinFence: geoRecord.withinFence,
          distanceMeters: geoRecord.distanceMeters,
          radiusMeters: geoRecord.radiusMeters,
          accuracyMeters: geoRecord.accuracyMeters,
          caregiverLat: lat,
          caregiverLng: lng,
          clientLat: clientGeoFence.lat,
          clientLng: clientGeoFence.lng,
          overrideReason: geoRecord.overrideReason || "",
          watTimestamp: nowWat,
          createdAt: nowIso,
        });
      } catch {
        // non-blocking for demo/offline fallback
      }

      if (isExceptionOverride) {
        try {
          const distanceNote = validation
            ? `${validation.formattedDistance} away from ${clientLabel}'s home (limit ${clientGeoFence.radiusMeters} m)`
            : "GPS location unavailable on device";
          const alertMsg = `${currentStaffName} clocked in with a GPS exception for ${clientLabel} at ${nowWat} (${distanceNote}). Reason: ${overrideReasonText?.trim()}`;
          await addDoc(collection(db, "notifications"), {
            type: "GEOFENCE_EXCEPTION_CHECKIN",
            severity: "HIGH",
            title: `GPS Check-In Exception: ${clientLabel}`,
            message: alertMsg,
            text: alertMsg,
            caregiverId: currentStaffId,
            shiftId,
            clientId: targetClientId,
            clientName: clientLabel,
            branchId: user?.branchId || "owerri",
            read: false,
            resolved: false,
            createdAt: nowIso,
          });
        } catch {
          // non-blocking
        }
      }
    }

    await persistShiftPatch({
      status: "ONGOING",
      clockedInAt: nowIso,
      clockedInAtWat: nowWat,
      breakIntervals: displayedShift?.breakIntervals || [],
      discrepancyFlag: false,
      geoFenceDiscrepancy: isExceptionOverride,
      geoFenceStatus: geoStatus,
      checkInLocation: { lat, lng },
      checkInGeoValidation: geoRecord,
      ...(arrivalCameraUrl ? { clockInCameraProofUrl: arrivalCameraUrl, clockInCameraAtWat: arrivalCameraWat } : {}),
    });

    // Project read-only Proof of Service (7 fields only — no narrative notes)
    void projectProofOfService({
      shiftId,
      clientId: targetClientId,
      caregiverId: currentStaffId,
      shiftDate: getWatDateKey(nowIso),
      clockIn: nowIso,
      cameraProofUrl: arrivalCameraUrl || "",
      status: arrivalCameraUrl ? "VERIFIED" : "PENDING",
      branchId: user?.branchId || displayedShift?.branchId || "owerri",
    });

    if (auth.currentUser?.uid) {
      const targetNotifyUser =
        assignedClient?.familyManagerUid ||
        displayedShift?.familyManagerUid ||
        targetClientId;
      if (targetNotifyUser && targetNotifyUser !== currentStaffId) {
        addDoc(collection(db, "notifications"), {
          userId: targetNotifyUser,
          type: "CAREGIVER_ARRIVAL",
          title: `Visit Started: ${clientLabel}`,
          message: `${currentStaffName} checked in at ${nowWat}${arrivalCameraUrl ? " with live camera verification." : "."}`,
          text: `${currentStaffName} arrived and clocked in for ${clientLabel} at ${nowWat}.`,
          branchId: user?.branchId || displayedShift?.branchId || "owerri",
          read: false,
          createdAt: nowIso,
        }).catch(() => {});
      }

      getAuthenticatedHeaders()
        .then((headers) =>
          fetch("/api/notifications/cam-checkin-notify", {
            method: "POST",
            headers,
            body: JSON.stringify({
              caregiverName: currentStaffName,
              clientName: clientLabel,
              clientEmail:
                assignedClient?.familyManagerEmail ||
                assignedClient?.email ||
                displayedShift?.clientEmail ||
                "",
              branchId: user?.branchId || displayedShift?.branchId || "owerri",
              shiftId,
              watTime: nowWat,
              isException: isExceptionOverride,
              note: overrideReasonText?.trim() || undefined,
            }),
          })
        )
        .catch(() => {});
    }

    setGeoFeedback(null);
    setShowExceptionBox(false);
    setExceptionReason("");
    setExceptionError(null);
    setActionNotice(
      isExceptionOverride
        ? `Clocked in with supervisor audit alert at ${nowWat}. Your exception note was sent for review.`
        : `Arrival verified (${validation?.formattedDistance || "inside home zone"}). Clocked in at ${nowWat}.`
    );
    setTimeout(() => setActionNotice(null), 6000);
    setClockingIn(false);
  };

  const handleVerifyArrivalGps = () => {
    setGeoFeedback(null);
    setExceptionError(null);
    if (!navigator.geolocation) {
      setGeoFeedback(
        "Your browser cannot share GPS location. Check device permissions or request a supervisor exception check-in."
      );
      setExceptionMode("GPS_BLOCKED");
      setShowExceptionBox(true);
      return;
    }

    setVerifyingGps(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const result = validateGeoFenceArrival(
          { lat: position.coords.latitude, lng: position.coords.longitude },
          clientGeoFence,
          position.coords.accuracy
        );
        setArrivalCheck(result);
        setVerifyingGps(false);
        if (!result.withinFence) {
          setGeoFeedback(
            `You are ${result.formattedDistance} away from ${clientLabel}'s home. Normal check-in requires being within ${result.radiusMeters} m.`
          );
          setExceptionMode("OUTSIDE");
          setShowExceptionBox(true);
        } else {
          setShowExceptionBox(false);
          setActionNotice(
            `GPS confirmed: you are ${result.formattedDistance} from ${clientLabel}'s home (inside the ${result.radiusMeters} m zone).`
          );
          setTimeout(() => setActionNotice(null), 5000);
        }
      },
      () => {
        setVerifyingGps(false);
        setGeoFeedback(
          "Location access was blocked on your device. Turn on GPS and try again, or log an exception reason for your supervisor."
        );
        setExceptionMode("GPS_BLOCKED");
        setShowExceptionBox(true);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
  };

  const handleSimulateInFenceDemo = () => {
    if (!user?.isDemoPersona) return;
    const demoCoords = buildDemoInFenceCoords(clientGeoFence);
    const result = validateGeoFenceArrival(demoCoords, clientGeoFence, 12);
    setArrivalCheck(result);
    setGeoFeedback(null);
    setShowExceptionBox(false);
    setExceptionError(null);
    completeClockIn(
      demoCoords.lat,
      demoCoords.lng,
      "DEMO_GEOFENCE_VERIFIED",
      result,
      "INSIDE_GEOFENCE"
    );
  };

  const handleSubmitGeoException = () => {
    if (exceptionReason.trim().length < 8) {
      setExceptionError(
        "Please write a clear reason (at least 8 characters), such as client taken to clinic or GPS signal issue."
      );
      return;
    }
    setExceptionError(null);
    setClockingIn(true);
    const lat = arrivalCheck?.caregiverCoords.lat ?? clientGeoFence.lat;
    const lng = arrivalCheck?.caregiverCoords.lng ?? clientGeoFence.lng;
    const mode: GeoCheckInStatus =
      exceptionMode === "GPS_BLOCKED" || !arrivalCheck
        ? "GPS_UNAVAILABLE_OVERRIDE"
        : "OUTSIDE_EXCEPTION_OVERRIDE";
    completeClockIn(
      lat,
      lng,
      mode,
      arrivalCheck,
      mode,
      exceptionReason.trim()
    );
  };

  const handleClockIn = () => {
    if (conflictLock) {
      setLockConflictError(buildClockInBlockedBannerText(conflictLock));
      return;
    }
    if (isHandoverPendingForMe || shiftStatus === "HANDOVER_PENDING") {
      setLockConflictError(
        "Complete and submit your Shift Handover below before starting another visit."
      );
      return;
    }
    if (Number(displayedShift?.scheduledDurationMins || 0) > 720) {
      setLockConflictError(
        "12-Hour Shift Limit: A single visit cannot exceed 12 hours. Ask your Branch Coordinator to split this into two 12-hour shifts."
      );
      return;
    }

    setGeoFeedback(null);
    setExceptionError(null);
    setLockConflictError(null);
    setClockingIn(true);
    if (!navigator.geolocation) {
      setGeoFeedback(
        "Browser location is unavailable. Turn on GPS on your device or submit an exception check-in for supervisor review."
      );
      setExceptionMode("GPS_BLOCKED");
      setShowExceptionBox(true);
      setClockingIn(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const validation = validateGeoFenceArrival(
          { lat: position.coords.latitude, lng: position.coords.longitude },
          clientGeoFence,
          position.coords.accuracy
        );
        setArrivalCheck(validation);
        if (!validation.withinFence) {
          setGeoFeedback(
            `Clock-in paused: you are ${validation.formattedDistance} away from ${clientLabel}'s home (must be within ${validation.radiusMeters} m). Move closer and tap Check My GPS, or request a supervisor exception below.`
          );
          setExceptionMode("OUTSIDE");
          setShowExceptionBox(true);
          setClockingIn(false);
          return;
        }
        completeClockIn(
          position.coords.latitude,
          position.coords.longitude,
          "GPS_GEOFENCE_VERIFIED",
          validation,
          "INSIDE_GEOFENCE"
        );
      },
      () => {
        setGeoFeedback(
          "Location access was blocked. Allow GPS in your browser or log an exception check-in reason for your supervisor."
        );
        setExceptionMode("GPS_BLOCKED");
        setShowExceptionBox(true);
        setClockingIn(false);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
  };

  const handleToggleBreak = async () => {
    const nowIso = getWatNowIso();
    const nowWat = formatWatTime(nowIso, true);
    const existing: ShiftBreakInterval[] = Array.isArray(
      activeShift?.breakIntervals
    )
      ? [...activeShift.breakIntervals]
      : [];

    if (timing.isOnBreak) {
      const updated = existing.map((b) =>
        !b.endedAtIso ? { ...b, endedAtIso: nowIso, endedAtWat: nowWat } : b
      );
      await persistShiftPatch({ breakIntervals: updated });
      setActionNotice(`Break ended at ${nowWat}. Active shift timer resumed.`);
    } else {
      const nextBreak: ShiftBreakInterval = {
        id: `BRK-${Date.now()}`,
        startedAtIso: nowIso,
        startedAtWat: nowWat,
        reason: breakReason || "Rest / Hydration",
      };
      await persistShiftPatch({ breakIntervals: [...existing, nextBreak] });
      setActionNotice(`Break started at ${nowWat}. Break minutes are excluded from active hours.`);
    }
    setTimeout(() => setActionNotice(null), 5000);
  };

  const finalizeClockOut = async (mode: "NORMAL" | "EARLY_AUTHORIZED" | "EARLY_DISCREPANCY") => {
    const nowIso = getWatNowIso();
    const nowWat = formatWatTime(nowIso, false);

    // Close any open break interval
    const closedBreaks: ShiftBreakInterval[] = (
      Array.isArray(displayedShift?.breakIntervals) ? displayedShift.breakIntervals : []
    ).map((b: ShiftBreakInterval) =>
      !b.endedAtIso ? { ...b, endedAtIso: nowIso, endedAtWat: nowWat } : b
    );

    const pendingRes = await markSignOutHandoverPendingAtomic({
      clientId: targetClientId,
      clientName: clientLabel,
      staffId: currentStaffId,
      staffName: currentStaffName,
      staffRank: currentStaffRank,
      shiftId: displayedShift?.id || "SHIFT-OWR-ACTIVE",
    });

    if (!pendingRes.ok) {
      setLockConflictError(
        pendingRes.message || "Could not transition shift sign-out lock."
      );
      return;
    }

    const finalExitStatus =
      mode === "EARLY_DISCREPANCY"
        ? "INCOMPLETE_DISCREPANCY"
        : mode === "EARLY_AUTHORIZED"
        ? "COMPLETED_AUTHORIZED_EARLY"
        : "COMPLETED";

    if (auth.currentUser?.uid && auth.currentUser.uid === currentStaffId) {
      try {
        await updateDoc(doc(db, "users", auth.currentUser.uid), {
          uid: currentStaffId,
          fullName: currentStaffName,
          email: user?.email || auth.currentUser?.email,
          role: user?.role || "CAREGIVER",
          shiftStatus: "HANDOVER_PENDING",
          availabilityState: "Available / Between Visits",
        });
      } catch {
        // non-blocking
      }
    }

    await persistShiftPatch({
      status: "HANDOVER_PENDING",
      pendingCompletionStatus: finalExitStatus,
      completedAt: nowIso,
      completedAtWat: nowWat,
      signOutTimeWAT: nowWat,
      breakIntervals: closedBreaks,
      actualActiveMins: Math.floor(timing.activeElapsedMs / 60_000),
      cappedPayableMins: timing.cappedPayableMins,
      discrepancyFlag: mode === "EARLY_DISCREPANCY",
      fullCreditBlocked: mode === "EARLY_DISCREPANCY",
      earlyExitReason: mode === "EARLY_DISCREPANCY" ? earlyExitReason.trim() : undefined,
      shortfallMins: mode === "EARLY_DISCREPANCY" ? timing.shortfallMins : 0,
    });

    if (mode === "EARLY_DISCREPANCY" && auth.currentUser?.uid) {
      const msg = `${currentStaffName} clocked out ${timing.shortfallMins} mins early from ${clientLabel} at ${nowWat} without RN/Admin override. Full shift credit blocked pending review. Reason: ${earlyExitReason.trim()}`;
      try {
        await addDoc(collection(db, "notifications"), {
          type: "EARLY_EXIT_DISCREPANCY",
          severity: "HIGH",
          title: `Incomplete Shift / Time Discrepancy: ${clientLabel}`,
          message: msg,
          text: msg,
          caregiverId: currentStaffId,
          shiftId: displayedShift?.id || null,
          clientName: clientLabel,
          branchId: user?.branchId || "owerri",
          read: false,
          resolved: false,
          createdAt: nowIso,
        });
      } catch {
        // non-blocking
      }
    }

    setShowEarlyWarning(false);
    setEarlyExitReason("");
    setEarlyError(null);
    setActionNotice(
      mode === "EARLY_DISCREPANCY"
        ? `Early sign-out recorded at ${nowWat} (flagged for RN review). Submit Shift Handover below to complete sign-out and release the client lock.`
        : `Signed out at ${nowWat} (${formatHmLabel(
            timing.cappedPayableMins
          )} active). Submit Shift Handover below to complete sign-out and release ${clientLabel}'s lock.`
    );
    setTimeout(() => setActionNotice(null), 7000);
  };

  const handleClockOutAttempt = () => {
    setEarlyError(null);
    if (timing.isEarlyExit && !timing.earlyReleaseApproved) {
      setShowEarlyWarning(true);
      return;
    }
    if (timing.isEarlyExit && timing.earlyReleaseApproved) {
      finalizeClockOut("EARLY_AUTHORIZED");
      return;
    }
    finalizeClockOut("NORMAL");
  };

  const handleConfirmDiscrepancyExit = () => {
    if (earlyExitReason.trim().length < 6) {
      setEarlyError("Please enter a clear reason (at least 6 characters) before logging an early exit.");
      return;
    }
    finalizeClockOut("EARLY_DISCREPANCY");
  };

  const handleRequestOvertimeReview = async () => {
    const reason = overtimeReason.trim() || "Extended client comfort handover support";
    const nowIso = getWatNowIso();
    const nowWat = formatWatTime(nowIso, true);
    const caregiverName =
      user?.fullName || user?.full_name || auth.currentUser?.email || "Caregiver";

    await persistShiftPatch({
      overtimeApproval: {
        status: "PENDING_REVIEW",
        requestedMins: timing.overtimeMins,
        requestReason: reason,
      },
    });

    if (auth.currentUser?.uid) {
      const msg = `${caregiverName} requested RN/Admin overtime review (+${timing.overtimeMins} mins past scheduled WAT end) for ${clientLabel} at ${nowWat}. Reason: ${reason}`;
      try {
        await addDoc(collection(db, "notifications"), {
          type: "OVERTIME_REVIEW_REQUEST",
          severity: "MEDIUM",
          title: `Overtime Review Requested: ${clientLabel}`,
          message: msg,
          text: msg,
          caregiverId: auth.currentUser.uid,
          shiftId: activeShift?.id || null,
          clientName: clientLabel,
          branchId: user?.branchId || "owerri",
          read: false,
          resolved: false,
          createdAt: nowIso,
        });
      } catch {
        // non-blocking
      }
    }

    setOvertimeSubmitted(true);
    setActionNotice(
      `Overtime review request (+${timing.overtimeMins}m) sent to RN Supervisor. Extra hours remain non-billable unless approved.`
    );
    setTimeout(() => setActionNotice(null), 6000);
  };

  const statusBadge = useMemo(() => {
    if (conflictLock) {
      return {
        label: "Occupied: Active Caregiver on Duty",
        cls: "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]",
      };
    }
    if (shiftStatus === "HANDOVER_PENDING") {
      return {
        label: "Sign-Out Pending Handover",
        cls: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
      };
    }
    if (shiftStatus === "INCOMPLETE_DISCREPANCY") {
      return {
        label: "Incomplete Shift / Time Discrepancy",
        cls: "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]",
      };
    }
    if (shiftStatus === "ONGOING" && timing.isWindowReached) {
      return {
        label: "Shift Window Reached: Handover or Clock-Out Required",
        cls: "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]",
      };
    }
    if (shiftStatus === "ONGOING" && timing.isOnBreak) {
      return {
        label: "On Approved Break (Paused)",
        cls: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
      };
    }
    if (shiftStatus === "ONGOING") {
      return {
        label: `Active Shift · Elapsed ${formatHmsDuration(timing.activeElapsedMs)}`,
        cls: "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]",
      };
    }
    if (shiftStatus === "COMPLETED" || shiftStatus === "COMPLETED_AUTHORIZED_EARLY") {
      return {
        label: "Shift Completed (WAT Verified)",
        cls: "bg-slate-100 text-[#667085] border-[#E6EAF0]",
      };
    }
    return {
      label: "Scheduled · Ready for WAT Clock-In",
      cls: "bg-[#F7F8FA] text-[#667085] border-[#E6EAF0]",
    };
  }, [shiftStatus, timing, conflictLock]);

  const conflictBannerText =
    lockConflictError || (conflictLock ? buildClockInBlockedBannerText(conflictLock) : null);

  return (
    <section
      className={cn(
        "border rounded-2xl space-y-5",
        embeddedSurface
          ? "bg-[#F8FAFC] border-[#E2E8F0] p-4 sm:p-5"
          : "bg-white border-[#E6EAF0] p-4 sm:p-6"
      )}
    >
      {/* Header + Live WAT Badge */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#E6EAF0] pb-4">
        <div className="min-w-0 space-y-1">
          <h3 className="text-lg font-bold text-[#263044] tracking-tight">
            Live Schedule &amp; Visit Shift Timer
          </h3>
          <p className="text-xs sm:text-sm text-[#667085]">
            All visit start, break, and sign-out records anchor to Nigeria World Time (Africa/Lagos · AM/PM WAT) with one caregiver per client at a time.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <WatLiveClockBadge />
          <span
            className={cn(
              "px-3 py-1.5 text-xs font-semibold rounded-lg border tabular-nums",
              statusBadge.cls
            )}
          >
            {statusBadge.label}
          </span>
        </div>
      </div>

      {/* Single-Staff-Per-Client Conflict / Lock Banner */}
      {conflictBannerText && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] flex items-start gap-3"
        >
          <Lock size={20} className="shrink-0 mt-0.5" />
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold">
                Occupied: Active Caregiver on Duty
              </span>
              {conflictLock && (
                <span className="px-2 py-0.5 rounded-md bg-white/80 border border-[#FECACA] text-xs font-semibold tabular-nums">
                  {conflictLock.shiftStatus === "HANDOVER_PENDING"
                    ? "Sign-Out Pending Handover"
                    : "Active Lock"}
                </span>
              )}
            </div>
            <p className="text-sm font-medium leading-relaxed break-words">
              {conflictBannerText}
            </p>
          </div>
        </div>
      )}

      {/* Mandatory Sign-Out Handover Pending Notice */}
      {shiftStatus === "HANDOVER_PENDING" && !conflictLock && (
        <div className="p-4 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] flex items-start gap-3">
          <AlertTriangle size={20} className="shrink-0 mt-0.5" />
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-bold">
              Signed out at{" "}
              {activeClientLock?.signOutTimeWAT ||
                displayedShift?.completedAtWat ||
                formatWatTime(watNowMs, false)}: Submit Shift Handover to Release Client Lock
            </p>
            <p className="text-xs sm:text-sm font-medium leading-relaxed">
              {clientLabel} remains locked to your session until you submit the Shift Handover form below so the incoming caregiver has full continuity notes.
            </p>
          </div>
        </div>
      )}

      {geoFeedback && !conflictLock && (
        <div className="p-4 bg-[#FEF3C7] border border-[#FDE68A] rounded-xl space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm font-medium text-[#92400E] min-w-0">{geoFeedback}</p>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={verifyingGps || Boolean(conflictLock) || isHandoverPendingForMe}
                onClick={handleVerifyArrivalGps}
                className="bg-white border-[#F59E0B] text-[#92400E] hover:bg-[#FFFBEB]"
              >
                {verifyingGps ? "Checking GPS..." : "Retry GPS Check"}
              </Button>
              {user?.isDemoPersona && (
                <Button
                  type="button"
                  size="sm"
                  disabled={clockingIn || Boolean(conflictLock) || isHandoverPendingForMe}
                  onClick={handleSimulateInFenceDemo}
                  className="bg-[#065F46] hover:bg-[#047857] text-white"
                >
                  Simulate Inside Home (Demo)
                </Button>
              )}
            </div>
          </div>

          {showExceptionBox && (
            <div className="pt-3 border-t border-[#FDE68A] space-y-2.5">
              <p className="text-xs font-bold text-[#92400E]">
                Supervisor Exception Check-In (Sent for RN / Branch Review)
              </p>
              {exceptionError && (
                <p className="text-xs font-bold text-[#991B1B]">{exceptionError}</p>
              )}
              <textarea
                rows={2}
                value={exceptionReason}
                onChange={(e) => setExceptionReason(e.target.value)}
                placeholder="Explain why you are checking in outside the client's home area or without GPS (e.g., meeting client at clinic, GPS signal blocked indoors)..."
                className="w-full p-3 rounded-xl border border-[#FDE68A] bg-white text-xs sm:text-sm text-[#263044] outline-none"
              />
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setShowExceptionBox(false);
                    setExceptionError(null);
                  }}
                  className="bg-white"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={clockingIn || Boolean(conflictLock) || isHandoverPendingForMe}
                  onClick={handleSubmitGeoException}
                  className="bg-[#92400E] hover:bg-[#78350F] text-white"
                >
                  Clock In with Supervisor Alert
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {actionNotice && (
        <div className="p-3.5 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-sm font-medium flex items-center gap-2">
          <CheckCircle2 size={16} className="shrink-0" />
          <span className="min-w-0 break-words">{actionNotice}</span>
        </div>
      )}

      {/* Tier 5 / Episodic 24-Hr Live-In 7-Day Rotation Tracker Banner */}
      {(displayedShift?.isEpisodicLiveIn || displayedShift?.serviceTier === "TIER_5") && (
        <div
          className={cn(
            "p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs",
            (displayedShift?.rotationDay || 1) >= 7
              ? "bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]"
              : "bg-[#EEF6F6]/70 border-[#A3C7CF] text-[#212E61]"
          )}
        >
          <div className="space-y-0.5 min-w-0">
            <p className="font-bold tabular-nums">
              Tier 5 Episodic 24-Hr Live-In · Day {displayedShift?.rotationDay || 1} of{" "}
              {displayedShift?.rotationCycleDays || 7} (Mandatory Relief Rotation on Day 7)
            </p>
            <p className="font-medium opacity-90">
              Subsistence:{" "}
              {displayedShift?.subsistenceOption === "FEEDING_ALLOWANCE"
                ? "₦2,500/day Feeding Allowance (100% pass-through) + Private Resting Space"
                : "3 Daily Household Meals + Private Resting Space"}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-white/80 border border-current/20 font-bold tabular-nums shrink-0 w-fit">
            {(displayedShift?.rotationDay || 1) >= 7
              ? "Rotation Relief Due Today"
              : `${Math.max(0, (displayedShift?.rotationCycleDays || 7) - (displayedShift?.rotationDay || 1))}d to Relief Swap`}
          </span>
        </div>
      )}

      {/* Primary Shift Summary Strip */}
      <div className="p-4 sm:p-5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-4">
        <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-[#E2E8F0]">
          <span className="px-2.5 py-1 rounded-lg bg-[#0F4C5C] text-white text-xs font-semibold">
            {displayedShift?.tierLabel || derivedTierInfo.tierShortLabel}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-white border border-[#E2E8F0] text-[#1E293B] text-xs font-semibold">
            Derived Shift: {displayedShift?.derivedShiftType || derivedTierInfo.derivedShiftType}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-[#EEF6F6] border border-[#A3C7CF] text-[#0F4C5C] text-xs font-semibold">
            {displayedShift?.tierState || derivedTierInfo.tierState}
          </span>
          <span className="text-xs font-medium text-[#475569] tabular-nums">
            {displayedShift?.windowLabelWat || derivedTierInfo.windowLabelWat}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#667085]">Assigned Client</p>
            <p className="text-base font-bold text-[#263044] mt-0.5 break-words">
              {clientLabel}
            </p>
            <p className="text-xs text-[#667085] mt-0.5 break-words">{clientArea}</p>
          </div>

          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#667085]">VACS Shift Schedule</p>
            <p className="text-sm font-bold text-[#263044] mt-0.5 tabular-nums">
              {scheduleLabel}
            </p>
            <p className="text-xs text-[#667085] mt-0.5 tabular-nums">
              Scheduled: {formatHmLabel(timing.scheduledDurationMins)} · Grace:{" "}
              {timing.handoverGraceMins}m
            </p>
          </div>

          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#667085]">Active Work Timer (WAT)</p>
            <p className="text-lg font-mono font-bold text-[#212E61] mt-0.5 tabular-nums">
              {shiftStatus === "ONGOING"
                ? formatHmsDuration(timing.activeElapsedMs)
                : activeShift?.actualActiveMins != null
                ? formatHmLabel(activeShift.actualActiveMins)
                : "00:00:00"}
            </p>
            <p className="text-xs text-[#667085] mt-0.5 tabular-nums">
              Break logged: {formatHmLabel(Math.floor(timing.totalBreakMs / 60_000))}
            </p>
          </div>

          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#667085]">
              {timing.isWindowReached
                ? "Extra Time Beyond Window"
                : "Remaining Scheduled Time"}
            </p>
            <p
              className={cn(
                "text-lg font-mono font-bold mt-0.5 tabular-nums",
                timing.isWindowReached ? "text-[#991B1B]" : "text-[#263044]"
              )}
            >
              {timing.isWindowReached
                ? `+${formatHmLabel(timing.overtimeMins)}`
                : formatHmsDuration(timing.remainingScheduledMs)}
            </p>
            <p className="text-xs text-[#667085] mt-0.5 tabular-nums">
              Payable cap:{" "}
              {timing.overtimeApproved
                ? "Overtime Approved"
                : `${formatHmLabel(timing.scheduledDurationMins)} max`}
            </p>
          </div>
        </div>

        {/* 12-Hour Maximum Shift Limit Banner */}
        {shiftStatus === "ONGOING" && (timing.isApproachingMaxDuration || timing.isMaxDurationReached) && (
          <div className="p-4 rounded-xl bg-[#991B1B] text-white border border-[#7F1D1D] space-y-1.5">
            <div className="flex items-start gap-2.5">
              <ShieldAlert size={18} className="shrink-0 mt-0.5 text-[#FDE68A]" />
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-bold">
                  {timing.isMaxDurationReached
                    ? "12-Hour Shift Limit Reached: Clock Out Now"
                    : "Approaching 12-Hour Shift Maximum"}
                </p>
                <p className="text-xs font-medium text-red-100 leading-relaxed">
                  {timing.isMaxDurationReached
                    ? "VACS strictly caps every caregiver shift at 12 hours to protect safety. Please submit your Shift Handover and tap Clock Out now so your relief caregiver can take over."
                    : "Your visit is nearing the 12-hour safety limit. Prepare your handover notes for the incoming relief caregiver."}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Anti-Overtime Exploitation Banner when Scheduled End Reached */}
        {shiftStatus === "ONGOING" && timing.isWindowReached && (
          <div className="p-4 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] space-y-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle size={18} className="shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-bold">
                  Shift Window Reached: Handover or Clock-Out Required
                </p>
                <p className="text-xs font-medium leading-relaxed">
                  Scheduled VACS shift ended at{" "}
                  <strong className="tabular-nums">
                    {formatWatTime(timing.scheduledEndMs, false)}
                  </strong>
                  . Extra minutes beyond your scheduled window do{" "}
                  <strong>not</strong> automatically accrue payable or billable
                  hours unless approved by an RN Supervisor or Super Admin (capped at 12h max).
                </p>
              </div>
            </div>

            {timing.isMaxDurationReached ? (
              <p className="text-xs font-bold text-[#991B1B] bg-white/80 border border-[#FECACA] px-3 py-2 rounded-lg">
                12-Hour Ceiling Active: Extensions past 12 hours are blocked. Assign a paired relief caregiver and clock out.
              </p>
            ) : !overtimeSubmitted &&
            activeShift?.overtimeApproval?.status !== "PENDING_REVIEW" &&
            !timing.overtimeApproved ? (
              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <input
                  type="text"
                  value={overtimeReason}
                  onChange={(e) => setOvertimeReason(e.target.value)}
                  placeholder="Optional: state reason if incoming relief is delayed or extra care is needed..."
                  className="flex-1 h-11 px-3.5 rounded-xl border border-[#FECACA] bg-white text-xs sm:text-sm text-[#263044] outline-none"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleRequestOvertimeReview}
                  className="bg-white border-[#FECACA] text-[#991B1B] hover:bg-[#FEF2F2] shrink-0"
                >
                  Request RN Overtime Review
                </Button>
              </div>
            ) : (
              <p className="text-xs font-semibold text-[#92400E] bg-[#FEF3C7] border border-[#FDE68A] px-3 py-2 rounded-lg">
                {timing.overtimeApproved
                  ? `RN/Admin Overtime Approved (${activeShift?.overtimeApproval?.approvedMins || timing.overtimeMins}m).`
                  : "Overtime review request logged for RN Supervisor / Super Admin."}
              </p>
            )}
          </div>
        )}

        {/* Approved Early Release Badge */}
        {timing.earlyReleaseApproved && (
          <div className="p-3.5 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-xs font-semibold flex items-center gap-2">
            <ShieldCheck size={16} className="shrink-0" />
            <span>
              RN / Admin Early-Release Override Active (Authorized by{" "}
              {activeShift?.earlyReleaseOverride?.authorizedBy}:{" "}
              {activeShift?.earlyReleaseOverride?.reason})
            </span>
          </div>
        )}

        {/* Home Geo-Fence Arrival Verification Map */}
        <div className="space-y-2.5 pt-1">
          <GeoFenceMapCard
            compact
            clientName={clientLabel}
            clientFence={clientGeoFence}
            caregiverCoords={displayCoords}
            distanceMeters={displayDistanceMeters}
            withinFence={displayWithinFence}
            accuracyMeters={displayAccuracyMeters}
          />
          {clientGeoFence && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF]">
              <span className="text-xs font-medium text-[#0F4C5C] tabular-nums">
                Home Pin: {clientGeoFence.lat.toFixed(4)}, {clientGeoFence.lng.toFixed(4)}
              </span>
              <Link
                to={`/portal/caregiver/route-map?destLat=${clientGeoFence.lat}&destLng=${clientGeoFence.lng}&destName=${encodeURIComponent(clientLabel)}`}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#212E61] hover:text-[#0F4C5C] transition-colors whitespace-nowrap"
              >
                <Navigation size={13} />
                Plan Route to Home
              </Link>
            </div>
          )}
          {storedGeoValidation && (
            <div
              className={cn(
                "px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex flex-wrap items-center justify-between gap-2",
                storedGeoValidation.status === "INSIDE_GEOFENCE"
                  ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                  : "bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]"
              )}
            >
              <span className="flex items-center gap-1.5">
                <MapPin size={14} className="shrink-0" />
                {storedGeoValidation.status === "INSIDE_GEOFENCE"
                  ? `Arrival GPS Verified at ${storedGeoValidation.checkedAtWat} (${storedGeoValidation.distanceMeters} m from client home)`
                  : `Exception Check-In Logged at ${storedGeoValidation.checkedAtWat}${
                      storedGeoValidation.overrideReason
                        ? ` · "${storedGeoValidation.overrideReason}"`
                        : ""
                    }`}
              </span>
              <span className="tabular-nums opacity-90">
                Zone limit: {storedGeoValidation.radiusMeters} m
              </span>
            </div>
          )}
        </div>

        {/* Shift Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E6EAF0]">
          {shiftStatus === "ONGOING" ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {!timing.isOnBreak && (
                  <select
                    value={breakReason}
                    onChange={(e) => setBreakReason(e.target.value)}
                    aria-label="Break reason"
                    className="h-11 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs font-semibold text-[#263044]"
                  >
                    <option value="Short Rest / Hydration">Short Rest / Hydration</option>
                    <option value="Lunch Break">Lunch Break</option>
                    <option value="Prayer / Personal Pause">Prayer / Personal Pause</option>
                  </select>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleToggleBreak}
                  className="gap-2"
                >
                  <Coffee size={15} />
                  {timing.isOnBreak ? "Resume Shift (End Break)" : "Pause for Break"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setArrivalCamModalOpen(true)}
                  className="gap-1.5"
                >
                  <Camera size={15} />
                  {arrivalCameraUrl ? "Camera Check-In Verified" : "Live Camera Check-In"}
                </Button>
              </div>

              <Button
                type="button"
                variant="danger"
                onClick={handleClockOutAttempt}
                className="w-full sm:w-auto gap-2 tabular-nums"
              >
                <Square size={15} />
                Clock Out (WAT)
              </Button>
            </>
          ) : (
            <div className="w-full flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-medium text-[#667085] max-w-md">
                {conflictLock
                  ? `Blocked: ${conflictLock.activeStaffName} (${conflictLock.activeStaffRank}) is on duty since ${conflictLock.clockInTimeWAT}.`
                  : shiftStatus === "HANDOVER_PENDING"
                  ? "Submit Shift Handover below to finish sign-out and unlock the client."
                  : shiftStatus === "COMPLETED"
                  ? "Sign-out and Shift Handover completed for this visit."
                  : shiftStatus === "INCOMPLETE_DISCREPANCY"
                  ? "This shift closed early without RN/Admin authorization and is flagged for review."
                  : `To clock in, stand within ${clientGeoFence.radiusMeters} m of ${clientLabel}'s home and share your GPS location or live arrival camera check.`}
              </p>
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
                {shiftStatus !== "COMPLETED" &&
                  shiftStatus !== "HANDOVER_PENDING" &&
                  !conflictLock && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setArrivalCamModalOpen(true)}
                        disabled={clockingIn || isHandoverPendingForMe}
                        className="gap-1.5"
                      >
                        <Camera size={14} />
                        {arrivalCameraUrl ? "Camera Check Ready" : "Live Camera Check-In"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleVerifyArrivalGps}
                        disabled={verifyingGps || clockingIn || isHandoverPendingForMe}
                        className="gap-1.5"
                      >
                        <Navigation size={14} />
                        {verifyingGps ? "Checking GPS..." : "Check My GPS"}
                      </Button>
                    </>
                  )}
                <Button
                  type="button"
                  onClick={handleClockIn}
                  disabled={clockingIn || Boolean(conflictLock) || isHandoverPendingForMe}
                  className="w-full sm:w-auto gap-2"
                >
                  {conflictLock ? <Lock size={15} /> : <Play size={15} />}
                  {conflictLock
                    ? "Clock In (Blocked: Occupied)"
                    : clockingIn
                    ? "Checking GPS & WAT..."
                    : "Clock In (WAT)"}
                </Button>
              </div>
            </div>
          )}
        </div>

        <CameraProofModal
          isOpen={arrivalCamModalOpen}
          activityKey="Shift Arrival Check-In"
          activityLabel="Shift Arrival Check-In"
          shiftId={displayedShift?.id || `SHIFT-${targetClientId}`}
          caregiverId={currentStaffId}
          caregiverName={currentStaffName}
          clientName={clientLabel}
          onClose={() => setArrivalCamModalOpen(false)}
          onCaptureConfirmed={async (proof) => {
            setArrivalCameraUrl(proof.photoDataUrl);
            setArrivalCameraWat(proof.capturedAtWat);
            setArrivalCamModalOpen(false);
            const activeShiftId = displayedShift?.id || `SHIFT-${Date.now()}`;
            await persistShiftPatch({
              clockInCameraProofUrl: proof.photoDataUrl,
              clockInCameraAtWat: proof.capturedAtWat,
            });
            void projectProofOfService({
              shiftId: activeShiftId,
              clientId: targetClientId,
              caregiverId: currentStaffId,
              shiftDate: getWatDateKey(proof.capturedAtIso),
              clockIn: clockInIso || proof.capturedAtIso,
              cameraProofUrl: proof.photoDataUrl,
              status: "VERIFIED",
              branchId: user?.branchId || displayedShift?.branchId || "owerri",
            });
            if (auth.currentUser?.uid) {
              const targetNotifyUser =
                assignedClient?.familyManagerUid ||
                displayedShift?.familyManagerUid ||
                targetClientId;
              if (targetNotifyUser && targetNotifyUser !== currentStaffId) {
                addDoc(collection(db, "notifications"), {
                  userId: targetNotifyUser,
                  type: "CAM_CHECKIN_VERIFIED",
                  title: `Live Camera Arrival Verified: ${clientLabel}`,
                  message: `${currentStaffName} completed live camera arrival check-in at ${proof.capturedAtWat}.`,
                  text: `${currentStaffName} verified arrival with live camera at ${proof.capturedAtWat}.`,
                  branchId: user?.branchId || displayedShift?.branchId || "owerri",
                  read: false,
                  createdAt: proof.capturedAtIso,
                }).catch(() => {});
              }
              getAuthenticatedHeaders()
                .then((headers) =>
                  fetch("/api/notifications/cam-checkin-notify", {
                    method: "POST",
                    headers,
                    body: JSON.stringify({
                      caregiverName: currentStaffName,
                      clientName: clientLabel,
                      clientEmail:
                        assignedClient?.familyManagerEmail ||
                        assignedClient?.email ||
                        displayedShift?.clientEmail ||
                        "",
                      branchId: user?.branchId || displayedShift?.branchId || "owerri",
                      shiftId: activeShiftId,
                      watTime: proof.capturedAtWat,
                      isException: false,
                    }),
                  })
                )
                .catch(() => {});
            }
            setActionNotice(
              `Live camera arrival check-in saved at ${proof.capturedAtWat}. Proof of Service is verified.`
            );
            setTimeout(() => setActionNotice(null), 6000);
          }}
        />

        {/* Anti-Shortchange Early Clock-Out Blocker */}
        {showEarlyWarning && (
          <div className="p-4 sm:p-5 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] space-y-3">
            <div className="flex items-start gap-2.5 text-[#92400E]">
              <ShieldAlert size={20} className="shrink-0 mt-0.5" />
              <div className="space-y-1 min-w-0">
                <p className="text-sm font-bold">
                  Early Clock-Out Blocked: Full-Shift Credit Protected
                </p>
                <p className="text-xs font-medium leading-relaxed">
                  You still have{" "}
                  <strong className="tabular-nums">
                    {formatHmLabel(timing.shortfallMins)}
                  </strong>{" "}
                  remaining before scheduled end (
                  <strong className="tabular-nums">
                    {formatWatTime(timing.scheduledEndMs, false)}
                  </strong>
                  ). Closing early without an RN Supervisor or Super Admin
                  override blocks full-shift credit and flags this visit as an{" "}
                  <strong>Incomplete Shift / Time Discrepancy</strong>.
                </p>
              </div>
            </div>

            {earlyError && (
              <p className="text-xs font-bold text-[#991B1B]">{earlyError}</p>
            )}

            <textarea
              rows={2}
              value={earlyExitReason}
              onChange={(e) => setEarlyExitReason(e.target.value)}
              placeholder="If leaving early due to a client request or urgent issue, enter the exact reason for RN Supervisor review..."
              className="w-full p-3 rounded-xl border border-[#FDE68A] bg-white text-xs sm:text-sm text-[#263044] outline-none"
            />

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowEarlyWarning(false);
                  setEarlyError(null);
                }}
                className="bg-white"
              >
                Keep Visit Active
              </Button>
              <Button
                type="button"
                variant="danger"
                onClick={handleConfirmDiscrepancyExit}
              >
                Log Early Exit &amp; Flag Discrepancy
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Upcoming Visits List */}
      {!hideVisitList && !embeddedSurface && shifts.length > 0 && (
        <div className="space-y-3">
          <h4 className="text-sm font-bold text-[#263044]">
            Assigned Visit Schedule (Nigeria Time, AM/PM WAT)
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {shifts.slice(0, 4).map((s: any) => {
              const cardLock = s.clientId ? lockSnapshot.locks[s.clientId] : undefined;
              const isCardOccupiedByOther = Boolean(
                cardLock &&
                  (cardLock.shiftStatus === "ACTIVE" ||
                    cardLock.shiftStatus === "HANDOVER_PENDING") &&
                  cardLock.activeStaffId !== currentStaffId
              );
              const isSelected = displayedShift?.id === s.id;

              const cardTier = deriveShiftFromTier(s.serviceTier);

              return (
                <div
                  key={s.id}
                  onClick={() => {
                    setSelectedShiftId(s.id);
                    if (s.clientId) onSelectClientId?.(s.clientId);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedShiftId(s.id);
                      if (s.clientId) onSelectClientId?.(s.clientId);
                    }
                  }}
                  className={cn(
                    "p-4 rounded-xl bg-white border flex flex-col gap-3 min-w-0 transition-colors cursor-pointer",
                    isSelected
                      ? "border-[#212E61] ring-1 ring-[#212E61]/25"
                      : "border-[#E6EAF0] hover:border-[#CBD5E1]"
                  )}
                >
                  <div className="flex items-start justify-between gap-3 min-w-0">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[#263044] truncate">
                        {s.clientName || "Client Visit"}
                      </p>
                      <p className="text-xs font-medium text-[#667085] mt-0.5 tabular-nums">
                        {s.date || "Today"} ·{" "}
                        {formatWatScheduleRange(s.startTime || "08:00", s.endTime || "16:00")}
                      </p>
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-[11px] font-semibold text-[#0F4C5C]">
                          {s.tierLabel || cardTier.tierShortLabel}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-[11px] font-semibold text-[#1E293B]">
                          {s.derivedShiftType || cardTier.derivedShiftType}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-[#EEF6F6] border border-[#A3C7CF] text-[11px] font-semibold text-[#0F4C5C]">
                          {s.tierState || cardTier.tierState}
                        </span>
                      </div>
                      {isCardOccupiedByOther && cardLock && (
                        <p className="text-xs font-semibold text-[#991B1B] mt-1 break-words">
                          Active: {cardLock.activeStaffName} since {cardLock.clockInTimeWAT}
                        </p>
                      )}
                      {(s.isEpisodicLiveIn || s.serviceTier === "TIER_5") && (
                        <p className="text-xs font-semibold text-[#212E61] mt-1 tabular-nums">
                          24-Hr Live-In · Day {s.rotationDay || 1} of {s.rotationCycleDays || 7}
                        </p>
                      )}
                    </div>
                    <span
                      className={cn(
                        "px-2.5 py-1 rounded-lg text-xs font-semibold border shrink-0 whitespace-nowrap",
                        isCardOccupiedByOther
                          ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                          : s.status === "ONGOING"
                          ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                          : s.status === "HANDOVER_PENDING"
                          ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                          : s.status === "INCOMPLETE_DISCREPANCY"
                          ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                          : s.status?.startsWith("COMPLETED")
                          ? "bg-slate-100 text-[#667085] border-[#E6EAF0]"
                          : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                      )}
                    >
                      {isCardOccupiedByOther
                        ? "Occupied: Active Caregiver on Duty"
                        : s.status === "HANDOVER_PENDING"
                        ? "Handover Pending"
                        : s.status === "INCOMPLETE_DISCREPANCY"
                        ? "Discrepancy Flag"
                        : s.status || "Scheduled"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F1F5F9]">
                    <span className="text-xs font-medium text-[#667085]">
                      {isSelected ? "Selected in Shift Timer" : "Tap to view in Shift Timer"}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      disabled={
                        isCardOccupiedByOther ||
                        s.status === "ONGOING" ||
                        s.status === "HANDOVER_PENDING"
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedShiftId(s.id);
                        if (s.clientId) onSelectClientId?.(s.clientId);
                      }}
                      className="h-9 px-3 text-xs shrink-0"
                    >
                      {isCardOccupiedByOther
                        ? "Clock In Disabled"
                        : s.status === "ONGOING"
                        ? "Active"
                        : "Select Visit"}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

interface ShiftHandoverPanelProps {
  user: any;
  activeShift: any;
  assignedClient?: any;
  activityCounts?: ActivityCountsMap;
  latestWellness?: any;
  roleMode?: "CAREGIVER" | "COORDINATOR" | "RN" | "SUPERADMIN";
  onHandoverSubmitted?: (handoverId: string, nowIso: string, nowWat: string) => void;
}

export function ShiftHandoverPanel({
  user,
  activeShift,
  assignedClient,
  activityCounts = {},
  latestWellness,
  roleMode = "CAREGIVER",
  onHandoverSubmitted,
}: ShiftHandoverPanelProps) {
  const uid = user?.isDemoPersona
    ? user.uid
    : auth.currentUser?.uid || user?.uid || "guest";
  const storageKey = `vacs_shift_handovers_v1`;
  const clientIdScope =
    activeShift?.clientId || assignedClient?.uid || assignedClient?.id || "";
  const clientName =
    activeShift?.clientName ||
    assignedClient?.fullName ||
    "Assigned Client";

  const [handovers, setHandovers] = useState<ShiftHandoverRecord[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return activeShift?.isDemoFallback ? [buildInitialSeedHandover(activeShift, uid)] : [];
  });

  const [summaryNotes, setSummaryNotes] = useState("");
  const [clientMood, setClientMood] = useState<"Good" | "Fair" | "Low">("Good");
  const [clientAppetite, setClientAppetite] = useState<"Good" | "Fair" | "Low">("Good");
  const [pendingItems, setPendingItems] = useState("");
  const [isDay7RotationHandover, setIsDay7RotationHandover] = useState<boolean>(
    () => (activeShift?.rotationDay || 0) >= 7
  );
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  useEffect(() => {
    setSummaryNotes("");
    setPendingItems("");
    setFeedback(null);
    setIsDay7RotationHandover((activeShift?.rotationDay || 0) >= 7);
  }, [clientIdScope, activeShift?.rotationDay]);

  const scopedHandovers = useMemo(() => {
    if (!clientIdScope || roleMode !== "CAREGIVER") return handovers;
    const filtered = handovers.filter((h) => !h.clientId || h.clientId === clientIdScope);
    return filtered;
  }, [handovers, clientIdScope, roleMode]);

  const completedList = useMemo(
    () =>
      CORE_ACTIVITIES.filter((a) => (activityCounts[a.key] || 0) > 0).map(
        (a) => `${a.label} (${activityCounts[a.key]}x)`
      ),
    [activityCounts]
  );

  const pendingList = useMemo(
    () =>
      CORE_ACTIVITIES.filter((a) => (activityCounts[a.key] || 0) === 0).map(
        (a) => a.label
      ),
    [activityCounts]
  );

  const persistHandovers = (next: ShiftHandoverRecord[]) => {
    setHandovers(next);
    try {
      if (next.length === 0) {
        localStorage.removeItem(storageKey);
      } else {
        localStorage.setItem(storageKey, JSON.stringify(next.slice(0, 20)));
      }
    } catch {
      // ignore
    }
  };

  const handleDeleteHandover = (id: string) => {
    if (roleMode !== "SUPERADMIN") return;
    persistHandovers(handovers.filter((h) => h.id !== id));
    setConfirmDeleteId(null);
    setFeedback("Handover entry deleted.");
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleClearAllHandovers = () => {
    if (roleMode !== "SUPERADMIN") return;
    persistHandovers([]);
    setConfirmClearAll(false);
    setConfirmDeleteId(null);
    setFeedback("All saved handover entries cleared.");
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleSubmitHandover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!summaryNotes.trim()) {
      setFeedback("Please write a brief handover summary before submitting.");
      return;
    }

    setSubmitting(true);
    const nowIso = getWatNowIso();
    const nowWat = formatWatTime(nowIso, false);
    const caregiverName =
      user?.fullName || user?.full_name || auth.currentUser?.email || "Caregiver";
    const hoId = `HO-${Date.now()}`;
    const targetClientId =
      activeShift?.clientId || assignedClient?.id || "VAC-CL-112";

    const record: ShiftHandoverRecord = {
      id: hoId,
      shiftId: activeShift?.id || "SHIFT-OWR-ACTIVE",
      caregiverId: uid,
      outgoingCaregiverName: caregiverName,
      clientId: targetClientId,
      clientName,
      summaryNotes: isDay7RotationHandover
        ? `[Day-7 Caregiver Rotation Handover] ${summaryNotes.trim()}`
        : summaryNotes.trim(),
      completedActivities: completedList,
      pendingActivities: pendingList,
      latestWellnessSnapshot: latestWellness
        ? {
            temp: latestWellness.temp ?? null,
            hr: latestWellness.hr ?? null,
            glucose: latestWellness.glucose ?? null,
            sys: latestWellness.sys ?? null,
            dia: latestWellness.dia ?? null,
            o2: latestWellness.o2 ?? null,
            recordedAtWat: latestWellness.recordedAtWat || nowWat,
          }
        : undefined,
      clientMood,
      clientAppetite,
      pendingItemsForNextShift:
        pendingItems.trim() ||
        (pendingList.length > 0
          ? `Follow up on remaining activities: ${pendingList.join(", ")}`
          : "All 8 core daily activities completed for this cycle."),
      submittedAtIso: nowIso,
      submittedAtWat: nowWat,
      status: "SUBMITTED",
      isDay7RotationHandover,
      rotationDay: activeShift?.rotationDay || null,
    };

    if (roleMode === "CAREGIVER") {
      await releaseLockViaHandoverAtomic({
        clientId: targetClientId,
        clientName,
        staffId: uid,
        staffName: caregiverName,
        staffRank: formatCaregiverRank(user?.rank, user?.tier),
        handoverId: hoId,
      });
    }

    if (auth.currentUser?.uid) {
      try {
        await setDoc(doc(db, "care_logs", hoId), {
          id: hoId,
          entryType: "SHIFT_HANDOVER",
          caregiverId: auth.currentUser.uid,
          caregiverName,
          clientId: record.clientId,
          clientName,
          shiftId: record.shiftId,
          activities: completedList,
          pendingActivities: pendingList,
          mood: clientMood,
          appetite: clientAppetite,
          notes: `${summaryNotes.trim()} | Next shift items: ${record.pendingItemsForNextShift}`,
          handover: record,
          timestamp: nowIso,
          watTimestamp: nowWat,
          branchId: user?.branchId || "owerri",
          status: "SUBMITTED",
          rnReviewed: false,
        });
      } catch {
        // non-blocking
      }
    }

    if (activeShift?.id && !activeShift?.isDemoFallback) {
      try {
        await updateDoc(doc(db, "shifts", activeShift.id), {
          status: activeShift?.pendingCompletionStatus || "COMPLETED",
          handoverSubmittedAtWat: nowWat,
          handoverId: hoId,
        });
      } catch {
        // non-blocking
      }
    }

    // Project clock-out timestamp to HR read-only Proof of Service
    void projectProofOfService({
      shiftId: record.shiftId || undefined,
      clientId: record.clientId || targetClientId,
      caregiverId: auth.currentUser?.uid || uid,
      shiftDate: getWatDateKey(nowIso),
      clockIn: activeShift?.clockedInAt || activeShift?.clockInTimeIso || nowIso,
      clockOut: nowIso,
      status: "PENDING",
      branchId: user?.branchId || "owerri",
    });

    persistHandovers([record, ...handovers]);
    onHandoverSubmitted?.(hoId, nowIso, nowWat);
    setSummaryNotes("");
    setPendingItems("");
    setSubmitting(false);
    setFeedback(
      `Shift handover submitted at ${nowWat}. Client lock released for ${clientName}. The incoming caregiver can now clock in.`
    );
    setTimeout(() => setFeedback(null), 7000);
  };

  const handleAcknowledgeHandover = async (ho: ShiftHandoverRecord) => {
    const nowIso = getWatNowIso();
    const nowWat = formatWatTime(nowIso, true);
    const ackName =
      user?.fullName || user?.full_name || auth.currentUser?.email || "Staff Member";
    const ackRole =
      roleMode === "RN"
        ? "RN Supervisor"
        : roleMode === "SUPERADMIN"
        ? "Super Admin"
        : "Incoming Caregiver";

    const updatedList: ShiftHandoverRecord[] = handovers.map((item) =>
      item.id === ho.id
        ? {
            ...item,
            status: "ACKNOWLEDGED",
            acknowledgedBy: ackName,
            acknowledgedByRole: ackRole,
            acknowledgedAtIso: nowIso,
            acknowledgedAtWat: nowWat,
          }
        : item
    );
    persistHandovers(updatedList);

    if (auth.currentUser?.uid) {
      const ackId = `HO-ACK-${Date.now()}`;
      try {
        await setDoc(doc(db, "care_logs", ackId), {
          id: ackId,
          entryType: "HANDOVER_ACKNOWLEDGMENT",
          caregiverId: auth.currentUser.uid,
          caregiverName: ackName,
          clientId: ho.clientId || null,
          clientName: ho.clientName,
          shiftId: ho.shiftId,
          notes: `Shift handover ${ho.id} acknowledged by ${ackName} (${ackRole}) at ${nowWat}.`,
          timestamp: nowIso,
          watTimestamp: nowWat,
          branchId: user?.branchId || "owerri",
          status: "ACKNOWLEDGED",
          rnReviewed: roleMode !== "CAREGIVER",
        });
      } catch {
        // non-blocking
      }
    }

    setFeedback(`Handover acknowledged with WAT identity lock at ${nowWat}.`);
    setTimeout(() => setFeedback(null), 5000);
  };

  return (
    <section className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E6EAF0] pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#212E61]/10 text-[#212E61] flex items-center justify-center shrink-0">
            <ArrowRightLeft size={20} />
          </div>
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-[#263044] tracking-tight">
              Shift Handover &amp; Continuity Log
            </h3>
            <p className="text-xs sm:text-sm text-[#667085]">
              Structured outgoing summary &amp; incoming caregiver / RN acknowledgment anchored to WAT.
            </p>
          </div>
        </div>
        <span className="px-3 py-1.5 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0] text-xs font-semibold text-[#263044] tabular-nums shrink-0">
          {scopedHandovers.filter((h) => h.status === "SUBMITTED").length} Pending Acknowledgment
        </span>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-sm font-medium flex items-center gap-2">
          <CheckCircle2 size={16} className="shrink-0" />
          <span className="min-w-0 break-words">{feedback}</span>
        </div>
      )}

      {/* Outgoing Caregiver Handover Form (hidden for Branch Coordinator read-only view) */}
      {roleMode !== "COORDINATOR" ? (
      <form
        onSubmit={handleSubmitHandover}
        className="p-4 sm:p-5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold text-[#263044]">
            Outgoing Shift Handover Submission: {clientName}
          </p>
          <span className="text-xs font-semibold text-[#212E61] inline-flex items-center gap-1">
            <Lock size={13} /> Auto-locked with WAT timestamp &amp; identity
          </span>
        </div>

        {/* Auto-synced Completed vs Pending Activities Summary */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-xl bg-white border border-[#E6EAF0]">
            <p className="text-xs font-semibold text-[#065F46] mb-1.5">
              Completed This Cycle ({completedList.length})
            </p>
            <p className="text-xs text-[#263044] leading-relaxed">
              {completedList.length > 0
                ? completedList.join(" · ")
                : "No activities logged yet in current cycle."}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-white border border-[#E6EAF0]">
            <p className="text-xs font-semibold text-[#92400E] mb-1.5">
              Pending for Next Shift ({pendingList.length})
            </p>
            <p className="text-xs text-[#667085] leading-relaxed">
              {pendingList.length > 0
                ? pendingList.join(" · ")
                : "All 8 core activities completed."}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#667085]">
              Client Mood at Handover
            </label>
            <div className="flex gap-2">
              {(["Good", "Fair", "Low"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setClientMood(m)}
                  className={cn(
                    "flex-1 min-h-[44px] rounded-xl text-xs font-semibold border cursor-pointer",
                    clientMood === m
                      ? "bg-[#212E61] text-white border-[#212E61]"
                      : "bg-white text-[#667085] border-[#E6EAF0]"
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#667085]">
              Client Appetite at Handover
            </label>
            <div className="flex gap-2">
              {(["Good", "Fair", "Low"] as const).map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setClientAppetite(a)}
                  className={cn(
                    "flex-1 min-h-[44px] rounded-xl text-xs font-semibold border cursor-pointer",
                    clientAppetite === a
                      ? "bg-[#212E61] text-white border-[#212E61]"
                      : "bg-white text-[#667085] border-[#E6EAF0]"
                  )}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="handover-summary"
              className="block text-xs font-semibold text-[#667085] mb-1.5"
            >
              Handover Summary Notes
            </label>
            <textarea
              id="handover-summary"
              rows={2}
              value={summaryNotes}
              onChange={(e) => setSummaryNotes(e.target.value)}
              placeholder="Summarize client comfort, rest, meals, hydration, and any updates..."
              className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-white text-sm text-[#263044] outline-none focus:border-[#212E61]"
            />
          </div>
          <div>
            <label
              htmlFor="handover-pending"
              className="block text-xs font-semibold text-[#667085] mb-1.5"
            >
              Pending Items for Incoming Caregiver
            </label>
            <textarea
              id="handover-pending"
              rows={2}
              value={pendingItems}
              onChange={(e) => setPendingItems(e.target.value)}
              placeholder="e.g., Afternoon walk, medication reminder at 06:00 PM WAT, dinner prep..."
              className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-white text-sm text-[#263044] outline-none focus:border-[#212E61]"
            />
          </div>
        </div>

        <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-[#E6EAF0] cursor-pointer">
          <input
            type="checkbox"
            checked={isDay7RotationHandover}
            onChange={(e) => setIsDay7RotationHandover(e.target.checked)}
            className="w-4 h-4 mt-0.5 accent-[#212E61]"
          />
          <span className="text-xs font-semibold text-[#263044]">
            Day-7 Caregiver Rotation Handover (Mandatory 7-day live-in relief swap for incoming HCA / SCA caregiver)
          </span>
        </label>

        <div className="flex justify-end">
          <Button type="submit" disabled={submitting} className="gap-2">
            <ArrowRightLeft size={15} />
            {submitting ? "Submitting Handover..." : "Submit Shift Handover (WAT Lock)"}
          </Button>
        </div>
      </form>
      ) : (
        <div className="p-3.5 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-xs font-semibold text-[#92400E]">
          Branch Coordinator View: Handover logs are read-only here. Caregivers submit handovers and RN Supervisors co-sign them.
        </div>
      )}

      {/* Handover Feed & Incoming Acknowledgment */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-[#263044]">
            Recent Shift Handovers ({scopedHandovers.length})
          </h4>
          {roleMode === "SUPERADMIN" && scopedHandovers.length > 0 && (
            confirmClearAll ? (
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[#991B1B]">
                  Clear all {handovers.length} saved handovers?
                </span>
                <button
                  type="button"
                  onClick={handleClearAllHandovers}
                  className="px-2.5 py-1 rounded-lg bg-[#991B1B] text-white text-xs font-semibold hover:bg-[#7F1D1D] cursor-pointer"
                >
                  Confirm Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="px-2.5 py-1 rounded-lg border border-[#E6EAF0] bg-white text-[#475569] text-xs font-semibold hover:bg-[#F7F8FA] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] text-xs font-semibold hover:bg-[#FEE2E2] cursor-pointer"
              >
                <Trash2 size={13} /> Clear All Handovers
              </button>
            )
          )}
        </div>
        <div className="space-y-3">
          {scopedHandovers.slice(0, 5).map((ho) => (
            <div
              key={ho.id}
              className="p-4 rounded-xl border border-[#E6EAF0] bg-white space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-[#263044] break-words">
                      {ho.clientName} · From {ho.outgoingCaregiverName}
                    </p>
                    {ho.isDay7RotationHandover && (
                      <span className="px-2 py-0.5 rounded-md bg-[#EEF6F6] border border-[#A3C7CF] text-[#212E61] text-xs font-semibold">
                        Day-7 Rotation Handover
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#667085] font-mono tabular-nums mt-0.5">
                    Submitted: {ho.submittedAtWat} · Mood: {ho.clientMood} · Appetite:{" "}
                    {ho.clientAppetite}
                  </p>
                </div>
                <span
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-xs font-semibold border shrink-0",
                    ho.status === "ACKNOWLEDGED"
                      ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                      : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                  )}
                >
                  {ho.status === "ACKNOWLEDGED"
                    ? "Acknowledged"
                    : "Awaiting Acknowledgment"}
                </span>
              </div>

              <p className="text-sm text-[#263044] leading-relaxed break-words">
                {ho.summaryNotes}
              </p>

              <p className="text-xs text-[#667085] bg-[#F7F8FA] p-3 rounded-lg border border-[#E6EAF0] break-words">
                <strong className="text-[#263044]">Next Shift Items:</strong>{" "}
                {ho.pendingItemsForNextShift}
              </p>

              {ho.status === "ACKNOWLEDGED" ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#065F46] flex items-center gap-1.5 tabular-nums">
                    <UserCheck size={14} />
                    Acknowledged by {ho.acknowledgedBy} ({ho.acknowledgedByRole}) at{" "}
                    {ho.acknowledgedAtWat}
                  </p>
                  {roleMode === "SUPERADMIN" && (
                    confirmDeleteId === ho.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDeleteHandover(ho.id)}
                          className="px-2.5 py-1 rounded-lg bg-[#991B1B] text-white text-xs font-semibold hover:bg-[#7F1D1D] cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1 rounded-lg border border-[#E6EAF0] bg-white text-[#475569] text-xs font-semibold hover:bg-[#F7F8FA] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(ho.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#FECACA] bg-white text-[#991B1B] text-xs font-semibold hover:bg-[#FEF2F2] cursor-pointer"
                      >
                        <Trash2 size={12} /> Delete
                      </button>
                    )
                  )}
                </div>
              ) : roleMode !== "COORDINATOR" ? (
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {roleMode === "SUPERADMIN" && (
                    confirmDeleteId === ho.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDeleteHandover(ho.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#991B1B] text-white text-xs font-semibold hover:bg-[#7F1D1D] cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1.5 rounded-lg border border-[#E6EAF0] bg-white text-[#475569] text-xs font-semibold hover:bg-[#F7F8FA] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(ho.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#FECACA] bg-white text-[#991B1B] text-xs font-semibold hover:bg-[#FEF2F2] cursor-pointer"
                      >
                        <Trash2 size={12} /> Delete
                      </button>
                    )
                  )}
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleAcknowledgeHandover(ho)}
                    className="gap-1.5"
                  >
                    <CheckCircle2 size={14} />
                    {roleMode === "RN" || roleMode === "SUPERADMIN"
                      ? "Co-Sign Handover (WAT Lock)"
                      : "Acknowledge Handover (WAT Lock)"}
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

interface ShiftOversightQueueProps {
  reviewerUser: any;
  reviewerRole: "COORDINATOR" | "RN" | "SUPERADMIN";
  shifts: any[];
}

export function ShiftOversightQueue({
  reviewerUser,
  reviewerRole,
  shifts,
}: ShiftOversightQueueProps) {
  const { watNowMs } = useNigeriaClock();
  const [overrideReasonMap, setOverrideReasonMap] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [geoAuditLogs, setGeoAuditLogs] = useState<any[]>([]);
  const isCoordinator = reviewerRole === "COORDINATOR";
  const canApproveTiming = reviewerRole === "RN" || reviewerRole === "SUPERADMIN";

  useEffect(() => {
    if (!auth.currentUser) return;
    const unsub = onSnapshot(
      query(collection(db, "geo_checkins"), limit(12)),
      (snap) => {
        const rows = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a: any, b: any) =>
            String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
          );
        setGeoAuditLogs(rows.slice(0, 8));
      },
      () => {
        // non-blocking if user has limited demo rules
      }
    );
    return () => unsub();
  }, []);

  const reviewerName =
    reviewerUser?.fullName ||
    auth.currentUser?.email ||
    (reviewerRole === "RN"
      ? "RN Supervisor"
      : reviewerRole === "COORDINATOR"
      ? "Branch Coordinator"
      : "Super Admin");

  const monitoredShifts = useMemo(
    () =>
      shifts.filter(
        (s) =>
          s.status === "ONGOING" ||
          s.status === "INCOMPLETE_DISCREPANCY" ||
          s.discrepancyFlag ||
          s.geoFenceDiscrepancy ||
          s.overtimeApproval?.status === "PENDING_REVIEW"
      ),
    [shifts]
  );

  const handleRequestShiftUnlock = async (shift: any) => {
    const reason = (overrideReasonMap[shift.id] || "").trim();
    if (reason.length < 6) {
      setNotice("Enter a clear reason (at least 6 characters) to ask Super Admin for an unlock.");
      return;
    }
    const res = await requestClientUnlockAtomic({
      clientId: shift.clientId || shift.id,
      clientName: shift.clientName || "Client Visit",
      requesterId: auth.currentUser?.uid || reviewerUser?.uid || "coordinator",
      requesterName: reviewerName,
      requesterRole: "COORDINATOR",
      reason,
    });
    if (res.ok) {
      setOverrideReasonMap((prev) => ({ ...prev, [shift.id]: "" }));
    }
    setNotice(res.message || "Unlock request sent to Super Admin.");
    setTimeout(() => setNotice(null), 5000);
  };

  const handleAuthorizeEarlyRelease = async (shift: any) => {
    if (!canApproveTiming) return;
    const reason =
      overrideReasonMap[shift.id]?.trim() ||
      "Client / family requested early wrap-up (RN verified)";
    const nowIso = getWatNowIso();
    const nowWat = formatWatTime(nowIso, true);
    try {
      await updateDoc(doc(db, "shifts", shift.id), {
        earlyReleaseOverride: {
          approved: true,
          authorizedBy: reviewerName,
          authorizedByRole: reviewerRole,
          reason,
          authorizedAtIso: nowIso,
          authorizedAtWat: nowWat,
        },
        discrepancyFlag: false,
        fullCreditBlocked: false,
        status:
          shift.status === "INCOMPLETE_DISCREPANCY"
            ? "COMPLETED_AUTHORIZED_EARLY"
            : shift.status,
      });
      setNotice(`Authorized early release for ${shift.clientName || "shift"} at ${nowWat}.`);
      setTimeout(() => setNotice(null), 5000);
    } catch (err: any) {
      setNotice(`Could not update shift: ${err?.message}`);
    }
  };

  const handleOvertimeDecision = async (shift: any, approve: boolean) => {
    if (!canApproveTiming) return;
    const nowIso = getWatNowIso();
    const nowWat = formatWatTime(nowIso, true);
    const timing = evaluateShiftTiming(shift, watNowMs);
    try {
      await updateDoc(doc(db, "shifts", shift.id), {
        overtimeApproval: {
          status: approve ? "APPROVED" : "REJECTED",
          requestedMins: shift.overtimeApproval?.requestedMins ?? timing.overtimeMins,
          approvedMins: approve
            ? shift.overtimeApproval?.requestedMins ?? timing.overtimeMins
            : 0,
          reviewedBy: reviewerName,
          reviewedAtWat: nowWat,
          reviewNote: approve
            ? "Approved by supervision due to verified client care need."
            : "Extra minutes capped at scheduled VACS shift hours.",
        },
      });
      setNotice(
        approve
          ? `Approved overtime for ${shift.clientName || "shift"} at ${nowWat}.`
          : `Capped hours at scheduled duration for ${shift.clientName || "shift"}.`
      );
      setTimeout(() => setNotice(null), 5000);
    } catch (err: any) {
      setNotice(`Could not update overtime status: ${err?.message}`);
    }
  };

  return (
    <section className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
      <div className="p-4 sm:p-6 border-b border-[#E6EAF0] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#212E61]/10 text-[#212E61] flex items-center justify-center shrink-0">
            <Clock size={20} />
          </div>
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-[#263044]">
              {isCoordinator
                ? "Live WAT Shift Monitor & Unlock Requests"
                : "Live WAT Shift Timers, GPS Arrivals & Discrepancies"}
            </h3>
            <p className="text-xs sm:text-sm text-[#667085]">
              {isCoordinator
                ? "Track active visit timers, arrival GPS checks, and send Super Admin unlock requests."
                : "Verify caregiver arrival GPS checks, enforce early-exit rules, and review extra hours."}
            </p>
          </div>
        </div>
        <WatLiveClockBadge compact />
      </div>

      {notice && (
        <div className="mx-4 sm:mx-6 mt-4 p-3.5 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-xs sm:text-sm font-semibold">
          {notice}
        </div>
      )}

      <div className="p-4 sm:p-6 space-y-3">
        {monitoredShifts.length === 0 ? (
          <div className="p-6 text-center rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-sm text-[#667085]">
            No active visits, GPS check-in exceptions, or time discrepancies right now.
          </div>
        ) : (
          monitoredShifts.map((s) => {
            const evalResult = evaluateShiftTiming(s, watNowMs);
            const hasDiscrepancy =
              s.status === "INCOMPLETE_DISCREPANCY" || s.discrepancyFlag;
            const hasGeoException = Boolean(s.geoFenceDiscrepancy);
            const geoCheck = s.checkInGeoValidation || null;
            const needsOvertimeDecision =
              evalResult.isWindowReached ||
              s.overtimeApproval?.status === "PENDING_REVIEW";

            return (
              <div
                key={s.id}
                className={cn(
                  "p-4 rounded-xl border space-y-3",
                  hasDiscrepancy
                    ? "bg-[#FEF2F2] border-[#FECACA]"
                    : hasGeoException || needsOvertimeDecision
                    ? "bg-[#FFFBEB] border-[#FDE68A]"
                    : "bg-[#F7F8FA] border-[#E6EAF0]"
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#263044]">
                      {s.clientName || "Client Visit"} ·{" "}
                      <span className="text-[#212E61]">
                        {s.caregiverName || "Assigned Caregiver"}
                      </span>
                    </p>
                    <p className="text-xs text-[#667085] tabular-nums mt-0.5">
                      Schedule: {formatWatScheduleRange(s.startTime || "08:00", s.endTime || "16:00")} ·
                      Elapsed:{" "}
                      {s.status === "ONGOING"
                        ? formatHmsDuration(evalResult.activeElapsedMs)
                        : formatHmLabel(s.actualActiveMins || 0)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {geoCheck && (
                      <span
                        className={cn(
                          "px-2.5 py-1 rounded-lg text-xs font-semibold border inline-flex items-center gap-1 tabular-nums",
                          geoCheck.status === "INSIDE_GEOFENCE"
                            ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                            : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                        )}
                      >
                        <MapPin size={12} />
                        {geoCheck.status === "INSIDE_GEOFENCE"
                          ? `GPS Verified · ${geoCheck.distanceMeters} m`
                          : `GPS Exception · ${geoCheck.distanceMeters ?? "?"} m`}
                      </span>
                    )}
                    <span
                      className={cn(
                        "px-2.5 py-1 rounded-lg text-xs font-semibold border",
                        hasDiscrepancy
                          ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                          : needsOvertimeDecision
                          ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                          : "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                      )}
                    >
                      {hasDiscrepancy
                        ? `Early Exit Discrepancy (-${s.shortfallMins || evalResult.shortfallMins}m)`
                        : needsOvertimeDecision
                        ? `Window Reached (+${evalResult.overtimeMins}m)`
                        : "Active On Schedule"}
                    </span>
                  </div>
                </div>

                {geoCheck?.overrideReason && (
                  <p className="text-xs font-medium text-[#92400E]">
                    GPS Check-In Exception Reason: &quot;{geoCheck.overrideReason}&quot;
                  </p>
                )}

                {s.earlyExitReason && (
                  <p className="text-xs font-medium text-[#991B1B]">
                    Caregiver Reason: &quot;{s.earlyExitReason}&quot;
                  </p>
                )}

                {canApproveTiming ? (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <input
                      type="text"
                      value={overrideReasonMap[s.id] || ""}
                      onChange={(e) =>
                        setOverrideReasonMap((prev) => ({
                          ...prev,
                          [s.id]: e.target.value,
                        }))
                      }
                      placeholder="Documented override reason (e.g., family request / verified emergency)..."
                      className="flex-1 h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs text-[#263044]"
                    />
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleAuthorizeEarlyRelease(s)}
                      >
                        Approve Early Release
                      </Button>
                      {needsOvertimeDecision && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => handleOvertimeDecision(s, true)}
                          >
                            Approve Overtime
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="danger"
                            onClick={() => handleOvertimeDecision(s, false)}
                          >
                            Cap Hours
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <input
                      type="text"
                      value={overrideReasonMap[s.id] || ""}
                      onChange={(e) =>
                        setOverrideReasonMap((prev) => ({
                          ...prev,
                          [s.id]: e.target.value,
                        }))
                      }
                      placeholder="Reason for Super Admin unlock request (if stuck)..."
                      className="flex-1 h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs text-[#263044]"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleRequestShiftUnlock(s)}
                      className="border-[#F59E0B] text-[#92400E] hover:bg-[#FEF3C7] shrink-0"
                    >
                      Request Unlock
                    </Button>
                  </div>
                )}
              </div>
            );
          })
        )}

        {geoAuditLogs.length > 0 && (
          <div className="pt-3 border-t border-[#E6EAF0] space-y-2.5">
            <p className="text-xs font-bold text-[#263044] flex items-center gap-1.5">
              <MapPin size={14} className="text-[#212E61]" />
              Recent Caregiver GPS Check-Ins
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {geoAuditLogs.map((log) => (
                <div
                  key={log.id}
                  className={cn(
                    "p-3 rounded-xl border text-xs space-y-1",
                    log.withinFence
                      ? "bg-[#F7F8FA] border-[#E6EAF0]"
                      : "bg-[#FFFBEB] border-[#FDE68A]"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#263044] truncate">
                      {log.caregiverName} → {log.clientName}
                    </span>
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded-md font-semibold border shrink-0 tabular-nums",
                        log.withinFence
                          ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                          : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                      )}
                    >
                      {log.withinFence ? `Verified (${log.distanceMeters} m)` : `Exception (${log.distanceMeters} m)`}
                    </span>
                  </div>
                  <p className="text-[#667085] tabular-nums">
                    {log.watTimestamp} · Zone limit: {log.radiusMeters} m
                  </p>
                  {log.overrideReason && (
                    <p className="text-[#92400E] font-medium">
                      Reason: &quot;{log.overrideReason}&quot;
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
