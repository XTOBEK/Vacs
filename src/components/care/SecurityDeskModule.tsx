import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Lock,
  Siren,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import {
  computeKycCompletion,
  deriveShiftFromTier,
  type ActiveShiftLockRecord,
} from "../../lib/vacsTypes";
import { formatCaregiverRank } from "../../lib/autoUsers";
import { logAudit } from "../../lib/audit";
import { matchesStateJurisdiction } from "../../lib/rbac";
import {
  formatWatScheduleRange,
  formatWatScheduleSlot,
  formatWatTime,
} from "../../lib/nigeriaTime";
import {
  forceReleaseClientLockAtomic,
  getLocalShiftLockSnapshot,
  refreshShiftLocksFromServer,
  requestClientUnlockAtomic,
  resetDemoShiftLockScenario,
  subscribeShiftLocks,
} from "../../lib/shiftLocks";
import SecuritySettings from "../dashboard/SecuritySettings";
import StaffReprimandPanel from "./StaffReprimandPanel";
import ShiftViolationTriagePanel from "./ShiftViolationTriagePanel";

interface SecurityDeskModuleProps {
  user: any;
  roleMode: "CLIENT" | "CAREGIVER" | "COORDINATOR" | "RN" | "SUPERADMIN";
  shifts?: any[];
  activeClient?: any;
  activeShift?: any;
  clientDirectory?: any[];
  onSwitchClient?: (clientId: string) => void;
  activePatientsPath?: string;
  onInspectKyc?: (caregiverId: string) => void;
}

function toMs(val: any): number {
  if (!val) return 0;
  if (typeof val === "number") return val;
  if (typeof val === "string") {
    const t = Date.parse(val);
    return Number.isNaN(t) ? 0 : t;
  }
  if (typeof val?.seconds === "number") return val.seconds * 1000;
  return 0;
}

export default function SecurityDeskModule({
  user,
  roleMode,
  shifts = [],
  activeClient,
  activeShift,
  clientDirectory = [],
  onSwitchClient,
  activePatientsPath = "/portal/caregiver/active-patient",
  onInspectKyc,
}: SecurityDeskModuleProps) {
  const isSuper =
    user?.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com" ||
    user?.isSuper === true;
  const showSuperAdminCommand = roleMode === "SUPERADMIN" && isSuper;

  const [incidents, setIncidents] = useState<any[]>([]);
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [safeSaving, setSafeSaving] = useState(false);

  // Caregiver Field Incident form
  const [category, setCategory] = useState("Client Fall");
  const [severity, setSeverity] = useState("HIGH");
  const [clientName, setClientName] = useState("");
  const [locationText, setLocationText] = useState("");
  const [description, setDescription] = useState("");
  const [submittingIncident, setSubmittingIncident] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [show2FA, setShow2FA] = useState(roleMode === "CLIENT");

  // Client & Caregiver Emergency Notification Trigger state
  const [emergencyType, setEmergencyType] = useState(
    "Sudden Symptom Escalation (Personal Nurse / Hospital)"
  );
  const [emergencyClientName, setEmergencyClientName] = useState(
    roleMode === "CLIENT" ? user?.fullName || user?.full_name || "" : ""
  );
  const [emergencyLocation, setEmergencyLocation] = useState(
    user?.address || user?.stateLga || "Owerri, Imo State"
  );
  const [emergencyDetails, setEmergencyDetails] = useState("");
  const [triggeringEmergency, setTriggeringEmergency] = useState(false);

  // Supervisor Incoming Emergency Notification notes & action state
  const [emergencyNoteMap, setEmergencyNoteMap] = useState<Record<string, string>>({});
  const [updatingEmergencyId, setUpdatingEmergencyId] = useState<string | null>(null);

  // Active Client Shift Locks & Force-Release Override
  const [lockSnapshot, setLockSnapshot] = useState(() => getLocalShiftLockSnapshot());
  const [forceReasonMap, setForceReasonMap] = useState<Record<string, string>>({});
  const [releasingClientId, setReleasingClientId] = useState<string | null>(null);
  const [restoringDemoLock, setRestoringDemoLock] = useState(false);

  const uid = auth.currentUser?.uid || user?.uid;

  const scopedClientId = activeClient?.id || activeShift?.clientId || "";
  const scopedClientName =
    activeShift?.clientName || activeClient?.fullName || "";
  const scopedClientAddress =
    activeShift?.location ||
    activeClient?.address ||
    user?.address ||
    user?.stateLga ||
    "Owerri, Imo State";
  const scopedTierInfo = useMemo(
    () =>
      deriveShiftFromTier(
        activeShift?.serviceTier || activeClient?.serviceTier
      ),
    [activeShift?.serviceTier, activeClient?.serviceTier]
  );
  const scopedLock = scopedClientId
    ? lockSnapshot.locks[scopedClientId] || null
    : null;

  useEffect(() => {
    if (roleMode !== "CAREGIVER" || !scopedClientId) return;
    if (scopedClientName) {
      setClientName(scopedClientName);
      setEmergencyClientName(scopedClientName);
    }
    if (scopedClientAddress) {
      setLocationText(scopedClientAddress);
      setEmergencyLocation(scopedClientAddress);
    }
  }, [roleMode, scopedClientId, scopedClientName, scopedClientAddress]);

  useEffect(() => {
    refreshShiftLocksFromServer().then((snap) => setLockSnapshot(snap));
    return subscribeShiftLocks(() => {
      setLockSnapshot(getLocalShiftLockSnapshot());
    });
  }, []);

  useEffect(() => {
    if (!uid) return;
    const incQ =
      (roleMode === "CAREGIVER" || roleMode === "CLIENT") && !isSuper
        ? query(collection(db, "security_incidents"), where("reporterId", "==", uid))
        : collection(db, "security_incidents");

    const unsubInc = onSnapshot(
      incQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((item) =>
            roleMode === "COORDINATOR" && !isSuper
              ? matchesStateJurisdiction(item, user)
              : true
          )
          .sort((a: any, b: any) => toMs(b.createdAt) - toMs(a.createdAt));
        setIncidents(list);
      },
      () => {}
    );

    let unsubCg: (() => void) | undefined;
    if (
      roleMode === "COORDINATOR" ||
      roleMode === "RN" ||
      roleMode === "SUPERADMIN"
    ) {
      unsubCg = onSnapshot(
        query(collection(db, "users"), where("role", "==", "CAREGIVER")),
        (snap) => {
          const allCg = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          setCaregivers(
            roleMode === "COORDINATOR" && !isSuper
              ? allCg.filter((cg) => matchesStateJurisdiction(cg, user))
              : allCg
          );
        },
        () => {}
      );
    }

    let unsubAudit: (() => void) | undefined;
    if (showSuperAdminCommand) {
      unsubAudit = onSnapshot(
        collection(db, "audit_logs"),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a: any, b: any) => toMs(b.timestamp) - toMs(a.timestamp))
            .slice(0, 8);
          setAuditLogs(list);
        },
        () => {}
      );
    }

    return () => {
      unsubInc();
      if (unsubCg) unsubCg();
      if (unsubAudit) unsubAudit();
    };
  }, [uid, roleMode, isSuper, showSuperAdminCommand]);

  const complianceBlocked = useMemo(() => {
    return caregivers
      .map((cg) => ({ cg, stats: computeKycCompletion(cg) }))
      .filter((item) => item.stats.blockers.length > 0);
  }, [caregivers]);

  const handleSafeCheckInToggle = async (
    nextLabel: "Safe on Visit" | "En Route to Client" | "Shift Concluded Safe"
  ) => {
    if (!uid) return;
    setSafeSaving(true);
    try {
      const nowIso = new Date().toISOString();
      await updateDoc(doc(db, "users", uid), {
        uid,
        fullName: user?.fullName || user?.full_name || "Caregiver",
        email: user?.email || auth.currentUser?.email,
        role: user?.role || "CAREGIVER",
        safeCheckIn: {
          active: nextLabel === "Safe on Visit" || nextLabel === "En Route to Client",
          statusLabel: nextLabel,
          checkedInAt: nowIso,
          activeClientId: scopedClientId || null,
          activeClientName: scopedClientName || null,
          locationNote: scopedClientAddress || user?.stateLga || "Owerri Dispatch Zone",
        },
      });
      setFeedback({ type: "ok", text: `Safe Check-In updated: ${nextLabel}.` });
      setTimeout(() => setFeedback(null), 3500);
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Could not update Safe Check-In." });
    } finally {
      setSafeSaving(false);
    }
  };

  const handleSubmitIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !description.trim()) return;
    setSubmittingIncident(true);
    setFeedback(null);
    try {
      const nowIso = new Date().toISOString();
      const incidentId = `INC-${Date.now()}`;
      await setDoc(doc(db, "security_incidents", incidentId), {
        id: incidentId,
        reporterId: uid,
        reporterName: user?.fullName || auth.currentUser?.email || "Caregiver",
        category,
        severity,
        clientId: scopedClientId || "",
        clientName: clientName.trim() || scopedClientName || "Active Visit",
        location: locationText.trim() || scopedClientAddress || user?.stateLga || "Owerri",
        description: description.trim(),
        status: "OPEN",
        createdAt: nowIso,
      });

      await addDoc(collection(db, "notifications"), {
        type: "SAFETY_INCIDENT",
        severity,
        title: `Field Safety Report: ${category}`,
        message: `${user?.fullName || "Caregiver"} reported ${category} (${clientName.trim() || scopedClientName || "Home Visit"}): ${description.trim()}`,
        text: `${category}: ${description.trim()}`,
        reporterId: uid,
        branchId: user?.branchId || "owerri",
        read: false,
        resolved: false,
        createdAt: nowIso,
      });

      setDescription("");
      setClientName(scopedClientName || "");
      setLocationText(scopedClientAddress || "");
      setFeedback({
        type: "ok",
        text: "Field Safety Report submitted and escalated to RN Supervisor & Super Admin.",
      });
    } catch (err: any) {
      setFeedback({
        type: "err",
        text: err?.message || "Could not file safety report.",
      });
    } finally {
      setSubmittingIncident(false);
    }
  };

  const handleTriggerEmergencyNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !emergencyDetails.trim()) return;
    if (roleMode !== "SUPERADMIN" && roleMode !== "RN") return;

    setTriggeringEmergency(true);
    setFeedback(null);
    try {
      const nowIso = new Date().toISOString();
      const watTimestamp = formatWatTime(nowIso, false);
      const emergencyId = `EMG-${Date.now()}`;
      const reporterName =
        user?.fullName ||
        user?.full_name ||
        auth.currentUser?.email ||
        (roleMode === "SUPERADMIN" ? "Super Admin" : "RN Supervisor");
      const targetClientName =
        emergencyClientName.trim() ||
        scopedClientName ||
        shifts.find((s) => s.status === "ONGOING")?.clientName ||
        "Active Client Visit";
      const targetClientId =
        scopedClientId ||
        shifts.find((s) => s.status === "ONGOING")?.clientId ||
        "";

      const token = await auth.currentUser?.getIdToken().catch(() => null);
      await fetch("/api/emergency/trigger", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          "x-vacs-role": roleMode,
        },
        body: JSON.stringify({
          title: emergencyType,
          emergencyType,
          message: emergencyDetails.trim(),
          severity: "CRITICAL",
          branchId: user?.branchId || "owerri",
          clientId: targetClientId,
          clientName: targetClientName,
          triggeredBy: reporterName,
        }),
      }).catch(() => {});

      await setDoc(doc(db, "security_incidents", emergencyId), {
        id: emergencyId,
        reporterId: uid,
        reporterName,
        reporterRole: roleMode,
        category: "Emergency Notification",
        isEmergencyNotification: true,
        emergencyType,
        severity: "CRITICAL",
        emergencyStatus: "NEW",
        status: "NEW",
        clientId: targetClientId,
        clientName: targetClientName,
        notifiedRoles: ["SUPERADMIN", "ADMIN", "RN"],
        location: emergencyLocation.trim() || scopedClientAddress || user?.stateLga || "Owerri, Imo State",
        branchId: user?.branchId || "owerri",
        description: emergencyDetails.trim(),
        watTimestamp,
        createdAt: nowIso,
      });

      try {
        await addDoc(collection(db, "notifications"), {
          type: "EMERGENCY_NOTIFICATION",
          severity: "CRITICAL",
          title: `Emergency Notification: ${emergencyType}`,
          message: `${reporterName} (${roleMode}) triggered an urgent alert for ${targetClientName} at ${watTimestamp}: ${emergencyDetails.trim()}`,
          text: `${emergencyType}: ${emergencyDetails.trim()}`,
          reporterId: uid,
          reporterRole: roleMode,
          audience: "SUPERVISORS",
          notifiedRoles: ["SUPERADMIN", "ADMIN", "RN"],
          branchId: user?.branchId || "owerri",
          read: false,
          resolved: false,
          watTimestamp,
          createdAt: nowIso,
        });
      } catch {
        // non-blocking
      }

      setEmergencyDetails("");
      setFeedback({
        type: "ok",
        text: `Emergency alert sent at ${watTimestamp}. Super Admin, Branch Coordinator, and RN Supervisor have been notified.`,
      });
    } catch (err: any) {
      setFeedback({
        type: "err",
        text: err?.message || "Could not send emergency notification.",
      });
    } finally {
      setTriggeringEmergency(false);
    }
  };

  const handleEmergencyTriageAction = async (
    inc: any,
    nextStatus: "ACKNOWLEDGED" | "RESOLVED"
  ) => {
    if (roleMode !== "RN" && roleMode !== "COORDINATOR" && roleMode !== "SUPERADMIN") {
      return;
    }
    setUpdatingEmergencyId(inc.id);
    setFeedback(null);
    try {
      const nowIso = new Date().toISOString();
      const nowWat = formatWatTime(nowIso, false);
      const actorName = user?.fullName || auth.currentUser?.email || roleMode;
      const noteText = (emergencyNoteMap[inc.id] || "").trim();

      const updatePayload: Record<string, any> = {
        emergencyStatus: nextStatus,
        status: nextStatus,
        updatedAt: nowIso,
        updatedBy: actorName,
      };
      if (noteText) {
        updatePayload.supervisorNote = noteText;
      }
      if (nextStatus === "ACKNOWLEDGED") {
        updatePayload.acknowledgedBy = actorName;
        updatePayload.acknowledgedRole = roleMode;
        updatePayload.acknowledgedAt = nowIso;
        updatePayload.acknowledgedAtWat = nowWat;
      } else {
        updatePayload.resolvedBy = actorName;
        updatePayload.resolvedRole = roleMode;
        updatePayload.resolvedAt = nowIso;
        updatePayload.resolvedAtWat = nowWat;
      }

      await updateDoc(doc(db, "security_incidents", inc.id), updatePayload);
      await logAudit(
        user?.email || auth.currentUser?.email || actorName,
        nextStatus === "ACKNOWLEDGED"
          ? "EMERGENCY_NOTIFICATION_ACKNOWLEDGED"
          : "EMERGENCY_NOTIFICATION_RESOLVED",
        `${nextStatus} emergency ${inc.id} (${inc.emergencyType || inc.category}) at ${nowWat}${noteText ? `. Note: ${noteText}` : ""}`,
        user?.branchId || "owerri"
      );
      setFeedback({
        type: "ok",
        text: `Emergency ${inc.id} marked ${nextStatus} at ${nowWat}.`,
      });
    } catch (err: any) {
      setFeedback({
        type: "err",
        text: err?.message || "Could not update emergency status.",
      });
    } finally {
      setUpdatingEmergencyId(null);
    }
  };

  const handleResolveIncident = async (inc: any) => {
    try {
      await updateDoc(doc(db, "security_incidents", inc.id), {
        status: "RESOLVED",
        resolvedAt: new Date().toISOString(),
        resolvedBy: user?.fullName || auth.currentUser?.email || "Supervisor",
      });
      await logAudit(
        user?.email || auth.currentUser?.email || "supervisor",
        "SAFETY_INCIDENT_RESOLVED",
        `Resolved incident ${inc.id} (${inc.category})`,
        user?.branchId || "owerri"
      );
      setFeedback({ type: "ok", text: `Incident ${inc.id} marked RESOLVED.` });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Could not resolve incident." });
    }
  };

  const emergencyIncidents = useMemo(
    () =>
      incidents.filter(
        (i) => i.isEmergencyNotification === true || i.category === "Emergency Notification"
      ),
    [incidents]
  );

  const fieldSafetyIncidents = useMemo(
    () =>
      incidents.filter(
        (i) => i.isEmergencyNotification !== true && i.category !== "Emergency Notification"
      ),
    [incidents]
  );

  const activeLocksList = useMemo(
    () =>
      (Object.values(lockSnapshot.locks) as ActiveShiftLockRecord[]).filter(
        (l) => l.shiftStatus === "ACTIVE" || l.shiftStatus === "HANDOVER_PENDING"
      ),
    [lockSnapshot.locks]
  );

  const handleForceReleaseLock = async (clientId: string, targetClientName: string) => {
    if (!showSuperAdminCommand) {
      setFeedback({
        type: "err",
        text: "Access Restricted: Only Super Admin can force-release an active client shift lock.",
      });
      return;
    }

    const reason = (forceReasonMap[clientId] || "").trim();
    if (reason.length < 6) {
      setFeedback({
        type: "err",
        text: "Enter a clear audit reason (minimum 6 characters) before force-releasing an active client lock.",
      });
      return;
    }

    setReleasingClientId(clientId);
    const reviewerName =
      user?.fullName || auth.currentUser?.email || "Super Admin";
    const res = await forceReleaseClientLockAtomic({
      clientId,
      reviewerId: uid || "superadmin",
      reviewerName,
      reviewerRole: "SUPERADMIN",
      reason,
    });
    setReleasingClientId(null);

    if (!res.ok) {
      setFeedback({ type: "err", text: res.message || "Could not release client lock." });
      return;
    }

    await logAudit(
      user?.email || auth.currentUser?.email || reviewerName,
      "SHIFT_LOCK_FORCE_RELEASED",
      `Force-released ${targetClientName} (${clientId}) lock at ${res.lock?.signOutTimeWAT || formatWatTime(undefined, false)} by Super Admin. Reason: ${reason}`,
      user?.branchId || "owerri"
    );

    setForceReasonMap((prev) => ({ ...prev, [clientId]: "" }));
    setFeedback({
      type: "ok",
      text: `Lock force-released for ${targetClientName} at ${res.lock?.signOutTimeWAT}. Incoming caregiver can now clock in.`,
    });
  };

  const handleRequestUnlock = async (clientId: string, targetClientName: string) => {
    const reason = (forceReasonMap[clientId] || "").trim();
    if (reason.length < 6) {
      setFeedback({
        type: "err",
        text: "Enter a clear reason (minimum 6 characters) before requesting a Super Admin unlock.",
      });
      return;
    }

    setReleasingClientId(clientId);
    const requesterName =
      user?.fullName ||
      auth.currentUser?.email ||
      (roleMode === "COORDINATOR" ? "Branch Coordinator" : "RN Supervisor");

    const res = await requestClientUnlockAtomic({
      clientId,
      clientName: targetClientName,
      requesterId: uid || "coordinator",
      requesterName,
      requesterRole: roleMode === "COORDINATOR" ? "COORDINATOR" : "RN",
      reason,
    });
    setReleasingClientId(null);

    if (!res.ok) {
      setFeedback({ type: "err", text: res.message || "Could not send unlock request." });
      return;
    }

    try {
      await addDoc(collection(db, "notifications"), {
        type: "SHIFT_LOCK_UNLOCK_REQUEST",
        severity: "HIGH",
        title: `Unlock Requested: ${targetClientName}`,
        message: `${requesterName} requested Super Admin unlock for ${targetClientName}. Reason: ${reason}`,
        text: `Unlock request for ${targetClientName}: ${reason}`,
        audience: "SUPERADMIN",
        recipientRole: "SUPERADMIN",
        branchId: user?.branchId || "owerri",
        read: false,
        resolved: false,
        createdAt: new Date().toISOString(),
      });
      await logAudit(
        user?.email || auth.currentUser?.email || requesterName,
        "SHIFT_LOCK_UNLOCK_REQUESTED",
        `Requested Super Admin unlock for ${targetClientName} (${clientId}). Reason: ${reason}`,
        user?.branchId || "owerri"
      );
    } catch {
      // audit log & API request remain recorded
    }

    setForceReasonMap((prev) => ({ ...prev, [clientId]: "" }));
    setFeedback({
      type: "ok",
      text: `Unlock request sent to Super Admin for ${targetClientName}.`,
    });
  };

  const handleRestoreDemoLock = async () => {
    if (!showSuperAdminCommand) return;
    setRestoringDemoLock(true);
    await resetDemoShiftLockScenario();
    setRestoringDemoLock(false);
    setFeedback({
      type: "ok",
      text: "Demo shift lock state restored for concurrency testing.",
    });
  };

  const safeStatus = user?.safeCheckIn?.statusLabel || "Shift Concluded Safe";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-xl bg-[#212E61] text-white flex items-center justify-center shrink-0">
            <ShieldCheck size={24} />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#212E61] uppercase tracking-wider">
              {roleMode === "CAREGIVER"
                ? "Client Care Security & Safety Protection"
                : "VACS Safety, Compliance & Dispatch Protection"}
            </p>
            <h2 className="text-2xl font-bold text-[#263044] tracking-tight break-words">
              {roleMode === "CAREGIVER" ? "Care Security" : "Security Desk"}
            </h2>
          </div>
        </div>

        {roleMode === "CAREGIVER" && (
          <Link to={activePatientsPath} className="shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5 min-h-[44px] rounded-xl"
            >
              <ArrowLeft size={15} />
              All Assigned Clients
            </Button>
          </Link>
        )}

        {(roleMode === "RN" || roleMode === "COORDINATOR" || roleMode === "SUPERADMIN") && (
          <span className="px-3 py-1.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-semibold text-[#991B1B] tabular-nums shrink-0">
            {
              emergencyIncidents.filter(
                (e) => (e.emergencyStatus || e.status) !== "RESOLVED"
              ).length
            }{" "}
            Active Emergency Alerts
          </span>
        )}
      </div>

      {/* CAREGIVER SCOPED PATIENT CONTEXT + SINGLE-STAFF LOCK GUARD */}
      {roleMode === "CAREGIVER" && scopedClientId && (
        <div className="rounded-2xl bg-[#EEF6F6] border border-[#A3C7CF] p-4 sm:p-5 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-bold text-[#0F4C5C] uppercase tracking-wider">
                Active Client Safety Scope
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base sm:text-lg font-bold text-[#1E293B] break-words">
                  {scopedClientName || "Assigned Client"}
                </span>
                <span className="px-2.5 py-0.5 rounded-md bg-white border border-[#A3C7CF] text-xs font-semibold text-[#0F4C5C]">
                  {scopedTierInfo.tierShortLabel}
                </span>
                <span className="px-2.5 py-0.5 rounded-md bg-[#0F4C5C] text-white text-xs font-semibold">
                  {activeShift?.derivedShiftType || scopedTierInfo.derivedShiftType}
                </span>
                <span className="px-2.5 py-0.5 rounded-md bg-white border border-[#E2E8F0] text-xs font-mono font-semibold text-[#334155] tabular-nums">
                  {formatWatScheduleRange(
                    activeShift?.startTime || scopedTierInfo.startTime,
                    activeShift?.endTime || scopedTierInfo.endTime
                  )}
                </span>
              </div>
              <p className="text-xs text-[#475569] break-words">
                Home Address: {scopedClientAddress}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border",
                  scopedLock &&
                    (scopedLock.shiftStatus === "ACTIVE" ||
                      scopedLock.shiftStatus === "HANDOVER_PENDING")
                    ? scopedLock.activeStaffId === uid
                      ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                      : "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                    : "bg-white text-[#1E293B] border-[#CBD5E1]"
                )}
              >
                <Lock size={14} className="shrink-0" />
                {scopedLock && scopedLock.shiftStatus === "ACTIVE"
                  ? scopedLock.activeStaffId === uid
                    ? `Active Lock: You (${scopedLock.clockInTimeWAT})`
                    : `Locked by ${scopedLock.activeStaffName}`
                  : scopedLock && scopedLock.shiftStatus === "HANDOVER_PENDING"
                  ? "Handover Pending Verification"
                  : "Visit Lock Open"}
              </span>
            </div>
          </div>

          {clientDirectory.length > 1 && onSwitchClient && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#CFE0E5]">
              <span className="text-xs font-semibold text-[#475569] mr-1">
                Switch Client:
              </span>
              {clientDirectory.map((c: any) => {
                const isCurr = c.id === scopedClientId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSwitchClient(c.id)}
                    className={cn(
                      "px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold border transition-colors cursor-pointer",
                      isCurr
                        ? "bg-[#212E61] text-white border-[#212E61]"
                        : "bg-white text-[#1E293B] border-[#E2E8F0] hover:border-[#0F4C5C]"
                    )}
                  >
                    {c.fullName}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {feedback && (
        <div
          className={cn(
            "p-4 rounded-xl border text-sm font-semibold flex items-center gap-2",
            feedback.type === "ok"
              ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          {feedback.type === "ok" ? (
            <CheckCircle2 size={18} className="shrink-0" />
          ) : (
            <ShieldAlert size={18} className="shrink-0" />
          )}
          <span className="min-w-0 break-words">{feedback.text}</span>
        </div>
      )}

      {/* SUPER ADMIN & RN SUPERVISOR ONLY: TRIGGER EMERGENCY NOTIFICATION */}
      {(roleMode === "SUPERADMIN" || roleMode === "RN") && (
        <div className="bg-white border border-[#FECACA] rounded-2xl p-4 sm:p-6 space-y-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#FEE2E2] pb-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center shrink-0">
                <Siren size={22} />
              </div>
              <div className="min-w-0">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#FEE2E2] text-[#991B1B] text-xs font-semibold">
                  {roleMode === "SUPERADMIN" ? "Super Admin Command" : "RN Supervisor Command"}
                </span>
                <h3 className="text-lg font-bold text-[#263044] mt-1">
                  Trigger Agency Emergency Alert
                </h3>
                <p className="text-sm text-[#667085] mt-0.5">
                  Send an immediate priority alert that notifies Super Admin, Branch Coordinator, and RN Supervisor across VACS Cliq, live dashboards, and email.
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleTriggerEmergencyNotification} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Emergency Type
                </label>
                <select
                  value={emergencyType}
                  onChange={(e) => setEmergencyType(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044]"
                >
                  <option value="Sudden Symptom Escalation (Personal Nurse / Hospital)">
                    Sudden Symptom Escalation (Personal Nurse / Hospital)
                  </option>
                  <option value="Urgent Home Safety Hazard">Urgent Home Safety Hazard</option>
                  <option value="Missing / Late Shift Coverage">Missing / Late Shift Coverage</option>
                  <option value="Severe Fall or Distress">Severe Fall or Distress</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Client Name
                </label>
                <input
                  type="text"
                  value={emergencyClientName}
                  onChange={(e) => setEmergencyClientName(e.target.value)}
                  placeholder="Client full name"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Home Address / Area
                </label>
                <input
                  type="text"
                  value={emergencyLocation}
                  onChange={(e) => setEmergencyLocation(e.target.value)}
                  placeholder="Client home address / LGA"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                Emergency Instructions &amp; Details
              </label>
              <textarea
                rows={3}
                required
                value={emergencyDetails}
                onChange={(e) => setEmergencyDetails(e.target.value)}
                placeholder="Describe what happened and immediate instructions for the Coordinator and RN team..."
                className="w-full p-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044]"
              />
            </div>

            <Button
              type="submit"
              variant="danger"
              disabled={triggeringEmergency}
              className="h-11 px-6 rounded-xl text-sm font-semibold gap-2"
            >
              <Siren size={16} />
              {triggeringEmergency
                ? "Sending Emergency Alert..."
                : "Trigger Emergency Alert"}
            </Button>
          </form>
        </div>
      )}

      {/* CLIENT & CAREGIVER GUIDANCE CARD (EMERGENCY TRIGGERS RESTRICTED TO SUPER ADMIN & RN) */}
      {(roleMode === "CLIENT" || roleMode === "CAREGIVER") && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 space-y-3 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EEF6F6] text-[#212E61] flex items-center justify-center shrink-0">
              <Siren size={20} />
            </div>
            <div className="min-w-0 space-y-1">
              <h3 className="text-base font-bold text-[#212E61]">
                Urgent Escalation Protocol
              </h3>
              <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                Agency-wide emergency alerts are issued directly by your <strong>RN Supervisor</strong> or <strong>Super Admin</strong>. If you notice an urgent medical or home issue right now, contact the family&apos;s Personal Nurse or Preferred Hospital immediately, then post in Team Cliq or submit a Safety Incident report below.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SUPER ADMIN GOVERNANCE SUMMARY */}
      {showSuperAdminCommand && (
        <div className="bg-[#F8FAFC] text-[#263044] rounded-2xl p-4 sm:p-6 border border-[#E2E8F0] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#EEF6F6] text-[#0F4C5C] border border-[#CFE0E5] text-xs font-semibold">
              Super Admin Emergency &amp; Lock Governance
            </span>
            <h3 className="text-lg font-bold text-[#1E293B] tracking-tight">
              Emergency Triage Queue &amp; Shift Lock Override
            </h3>
            <p className="text-sm text-[#475569] max-w-2xl leading-relaxed">
              Super Admin and RN Supervisors trigger agency emergency alerts from this command desk. Review active emergency alerts below and manage shift lock overrides with full WAT audit logs.
            </p>
          </div>
          <div className="px-4 py-3 rounded-xl bg-white border border-[#E2E8F0] text-xs font-semibold text-[#1E293B] shrink-0">
            SLA: Acknowledge within 5 mins WAT
          </div>
        </div>
      )}

      {/* CAREGIVER VIEW: SAFE CHECK-IN + SHIFT ARRIVAL LOG + INCIDENT REPORT */}
      {roleMode === "CAREGIVER" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-6 min-w-0">
            {/* Safe Check-In Toggle */}
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-4">
              <div>
                <h3 className="text-lg font-bold text-[#263044]">Safe Check-In Status</h3>
                <p className="text-xs font-medium text-[#667085] mt-0.5">
                  Current status:{" "}
                  <span className="font-semibold text-[#212E61]">{safeStatus}</span>
                </p>
              </div>
              <div className="grid gap-2.5">
                {(
                  [
                    "Safe on Visit",
                    "En Route to Client",
                    "Shift Concluded Safe",
                  ] as const
                ).map((label) => (
                  <button
                    key={label}
                    type="button"
                    disabled={safeSaving}
                    onClick={() => handleSafeCheckInToggle(label)}
                    className={cn(
                      "w-full px-4 py-3 rounded-xl border text-sm font-semibold text-left flex items-center justify-between transition-colors cursor-pointer min-h-[44px]",
                      safeStatus === label
                        ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                        : "bg-[#F7F8FA] border-[#E6EAF0] text-[#263044] hover:bg-white"
                    )}
                  >
                    <span className="min-w-0 break-words">{label}</span>
                    {safeStatus === label && <CheckCircle2 size={18} className="shrink-0" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Shift Arrival / Departure Log */}
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-3">
              <div className="flex items-center gap-2">
                <Clock size={18} className="text-[#212E61] shrink-0" />
                <h3 className="text-lg font-bold text-[#263044]">
                  Shift Arrival &amp; Departure Log
                </h3>
              </div>
              {(() => {
                const patientShifts = scopedClientId
                  ? shifts.filter((s) => s.clientId === scopedClientId)
                  : shifts;
                if (patientShifts.length === 0) {
                  return (
                    <p className="text-sm text-[#667085] py-4">
                      No clock-in logs recorded for this client yet. Clock in from My Clients when your visit starts.
                    </p>
                  );
                }
                return (
                  <div className="space-y-2.5">
                    {patientShifts.slice(0, 5).map((s) => (
                      <div
                        key={s.id}
                        className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#263044] break-words">
                            {s.clientName || "Assigned Client"}
                          </p>
                          <p className="text-xs font-mono font-medium text-[#667085] tabular-nums mt-0.5">
                            {s.clockedInAt
                              ? `In: ${formatWatTime(s.clockedInAt, false)}`
                              : `${s.date || "Today"} · ${formatWatScheduleSlot(
                                  s.startTime || "08:00",
                                  true
                                )}`}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "px-2.5 py-1 rounded-md text-xs font-semibold border shrink-0",
                            s.status === "ONGOING" || s.status === "COMPLETED"
                              ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                              : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                          )}
                        >
                          {s.status}
                        </span>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Field Incident / Safety Report Form */}
          <div className="lg:col-span-7 bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-5 min-w-0">
            <div>
              <h3 className="text-lg font-bold text-[#263044]">
                Field Incident / Safety Report
              </h3>
              <p className="text-sm text-[#667085] mt-0.5">
                Report client falls, unsafe home hazards, or dispatch concerns directly to your RN Supervisor and Super Admin.
              </p>
            </div>

            <form onSubmit={handleSubmitIncident} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    Incident Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044]"
                  >
                    <option value="Client Fall">Client Fall</option>
                    <option value="Unsafe Home Hazard">Unsafe Home Hazard</option>
                    <option value="Dispatch Issue">Dispatch Issue</option>
                    <option value="Care Kit Issue">Equipment / Care Kit Issue</option>
                    <option value="Other">Other Safety Concern</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    Priority Level
                  </label>
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044]"
                  >
                    <option value="LOW">Low Priority</option>
                    <option value="MEDIUM">Medium Priority</option>
                    <option value="HIGH">High Priority (RN Follow-up)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    Client Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Client full name"
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    Location / Area
                  </label>
                  <input
                    type="text"
                    value={locationText}
                    onChange={(e) => setLocationText(e.target.value)}
                    placeholder="Client home address / LGA"
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Safety Description &amp; Immediate Actions Taken
                </label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                  placeholder="Describe what happened clearly so RN Supervision can support you..."
                  className="w-full p-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044]"
                />
              </div>

              <Button
                type="submit"
                disabled={submittingIncident}
                className="h-11 px-6 rounded-xl text-sm font-semibold"
              >
                {submittingIncident ? "Submitting Report..." : "Submit Field Safety Report"}
              </Button>
            </form>

            {fieldSafetyIncidents.length > 0 && (
              <div className="pt-4 border-t border-[#E6EAF0] space-y-2.5">
                <p className="text-xs font-semibold text-[#667085] uppercase tracking-wider">
                  Your Recent Field Safety Reports
                </p>
                {fieldSafetyIncidents.slice(0, 4).map((inc) => (
                  <div
                    key={inc.id}
                    className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[#263044] break-words">
                        {inc.category} · {inc.clientName}
                      </p>
                      <p className="text-xs text-[#667085] break-words mt-0.5">{inc.description}</p>
                    </div>
                    <span
                      className={cn(
                        "px-2.5 py-1 rounded-md text-xs font-semibold border shrink-0",
                        inc.status === "RESOLVED"
                          ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                          : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                      )}
                    >
                      {inc.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* COORDINATOR, RN SUPERVISOR & SUPER ADMIN MONITORING VIEWS */}
      {(roleMode === "COORDINATOR" || roleMode === "RN" || roleMode === "SUPERADMIN") && (
        <div className="space-y-6">
          <div className="space-y-6">
            <ShiftViolationTriagePanel user={user} />
            <StaffReprimandPanel user={user} />
          </div>

          {/* Incoming Emergency Notifications Triage Queue */}
          <div className="bg-white border border-[#FECACA] rounded-2xl p-4 sm:p-6 space-y-4 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#FEE2E2] pb-4">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center shrink-0">
                  <Siren size={20} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-bold text-[#263044]">
                    Incoming Emergency Notifications
                  </h3>
                  <p className="text-sm text-[#667085] mt-0.5">
                    Real-time emergency triggers from Clients and Caregivers. Acknowledge receipt and log escalation notes in WAT.
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-[#FEE2E2] border border-[#FECACA] text-xs font-mono font-semibold text-[#991B1B] tabular-nums shrink-0">
                {
                  emergencyIncidents.filter(
                    (e) => (e.emergencyStatus || e.status) !== "RESOLVED"
                  ).length
                }{" "}
                Open
              </span>
            </div>

            {emergencyIncidents.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-sm font-semibold text-[#065F46] flex items-center gap-2">
                <CheckCircle2 size={18} className="shrink-0" />
                <span>No emergency notifications triggered. All active home care visits are clear.</span>
              </div>
            ) : (
              <div className="space-y-3">
                {emergencyIncidents.map((emg) => {
                  const emgStatus = emg.emergencyStatus || emg.status || "NEW";
                  const watTime = emg.watTimestamp || formatWatTime(emg.createdAt, false);
                  return (
                    <div
                      key={emg.id}
                      className={cn(
                        "p-4 rounded-xl border space-y-3",
                        emgStatus === "RESOLVED"
                          ? "bg-[#F8FAFC] border-[#E2E8F0]"
                          : emgStatus === "ACKNOWLEDGED"
                          ? "bg-[#FFFBEB] border-[#FDE68A]"
                          : "bg-[#FEF2F2] border-[#FECACA]"
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#1E293B] break-words">
                            {emg.emergencyType || "Emergency Notification"} · {emg.clientName || "Client Visit"}
                          </p>
                          <p className="text-xs text-[#475569] mt-0.5 tabular-nums">
                            Reported by {emg.reporterName || "User"} ({emg.reporterRole || "CAREGIVER"}) ·{" "}
                            {emg.location || "Owerri"} · {watTime}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "px-2.5 py-1 rounded-md text-xs font-semibold border shrink-0",
                            emgStatus === "RESOLVED"
                              ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                              : emgStatus === "ACKNOWLEDGED"
                              ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                              : "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                          )}
                        >
                          {emgStatus}
                        </span>
                      </div>

                      <p className="text-sm text-[#1E293B] break-words">{emg.description}</p>

                      {emg.supervisorNote && (
                        <p className="text-xs font-medium text-[#0F4C5C] bg-white px-3 py-2 rounded-lg border border-[#E2E8F0]">
                          Supervisor Note: {emg.supervisorNote}
                        </p>
                      )}

                      {emgStatus !== "RESOLVED" && (
                        <div className="flex flex-col sm:flex-row gap-2 pt-1">
                          <input
                            type="text"
                            value={emergencyNoteMap[emg.id] ?? emg.supervisorNote ?? ""}
                            onChange={(e) =>
                              setEmergencyNoteMap((prev) => ({
                                ...prev,
                                [emg.id]: e.target.value,
                              }))
                            }
                            placeholder="Add escalation note (e.g. Contacted Personal Nurse, ambulance en route)..."
                            className="flex-1 h-11 px-3.5 rounded-xl border border-[#CBD5E1] bg-white text-sm text-[#1E293B]"
                          />
                          {emgStatus === "NEW" && (
                            <Button
                              type="button"
                              variant="outline"
                              disabled={updatingEmergencyId === emg.id}
                              onClick={() =>
                                handleEmergencyTriageAction(emg, "ACKNOWLEDGED")
                              }
                              className="h-11 px-4 rounded-xl text-xs font-semibold border-[#F59E0B] text-[#92400E] hover:bg-[#FEF3C7] shrink-0"
                            >
                              Acknowledge
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="success"
                            disabled={updatingEmergencyId === emg.id}
                            onClick={() => handleEmergencyTriageAction(emg, "RESOLVED")}
                            className="h-11 px-4 rounded-xl text-xs font-semibold shrink-0"
                          >
                            Resolve
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Active Client Shift Locks & Super Admin Force-Release */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E6EAF0] pb-4">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] text-[#92400E] flex items-center justify-center shrink-0">
                  <Lock size={20} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-bold text-[#263044] break-words">
                    {showSuperAdminCommand
                      ? "Active Client Shift Locks & Force-Release Override"
                      : "Active Client Shift Locks (Read-Only Monitor)"}
                  </h3>
                  <p className="text-sm text-[#667085] mt-0.5">
                    {showSuperAdminCommand
                      ? "Enforces single-staff-per-client protection. Super Admin can force-release stuck locks with an audit trail."
                      : roleMode === "COORDINATOR"
                      ? "Track live client shift locks across your branch. Need an emergency unlock? Send a request to Super Admin."
                      : "Live shift lock status. Only Super Admin can force-release locks; RN Supervisors manage early-release or extra-hours reviews in Shift Oversight."}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2.5 py-1 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0] text-xs font-mono font-semibold text-[#263044] tabular-nums">
                  {activeLocksList.length} Active Locks
                </span>
                {showSuperAdminCommand && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={restoringDemoLock}
                    onClick={handleRestoreDemoLock}
                    className="text-xs"
                  >
                    {restoringDemoLock ? "Restoring..." : "Restore Caregiver A Demo Lock"}
                  </Button>
                )}
              </div>
            </div>

            {activeLocksList.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-sm font-semibold text-[#065F46] flex items-center gap-2">
                <CheckCircle2 size={18} className="shrink-0" />
                <span>All client visit slots are currently unlocked and available for incoming Clock-In.</span>
              </div>
            ) : (
              <div className="space-y-3">
                {activeLocksList.map((lock) => (
                  <div
                    key={lock.clientId}
                    className="p-4 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#263044] break-words">
                          {lock.clientName} ({lock.clientId}) ·{" "}
                          <span className="text-[#212E61]">
                            {lock.activeStaffName} ({lock.activeStaffRank})
                          </span>
                        </p>
                        <p className="text-xs text-[#667085] tabular-nums mt-0.5">
                          Clocked In: {lock.clockInTimeWAT}
                          {lock.signOutTimeWAT ? ` · Signed Out: ${lock.signOutTimeWAT}` : ""}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "px-2.5 py-1 rounded-lg text-xs font-semibold border shrink-0",
                          lock.shiftStatus === "HANDOVER_PENDING"
                            ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                            : "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                        )}
                      >
                        {lock.shiftStatus === "HANDOVER_PENDING"
                          ? "Sign-Out Pending Handover"
                          : "Occupied: Active Caregiver on Duty"}
                      </span>
                    </div>

                    {showSuperAdminCommand ? (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={forceReasonMap[lock.clientId] || ""}
                          onChange={(e) =>
                            setForceReasonMap((prev) => ({
                              ...prev,
                              [lock.clientId]: e.target.value,
                            }))
                          }
                          placeholder="Mandatory audit reason (e.g., Caregiver phone battery died after relief arrival)..."
                          className="flex-1 h-11 px-3.5 rounded-xl border border-[#FDE68A] bg-white text-sm text-[#263044] outline-none focus:border-[#212E61]"
                        />
                        <Button
                          type="button"
                          variant="danger"
                          disabled={releasingClientId === lock.clientId}
                          onClick={() => handleForceReleaseLock(lock.clientId, lock.clientName)}
                          className="h-11 px-4 rounded-xl text-xs sm:text-sm font-semibold shrink-0"
                        >
                          {releasingClientId === lock.clientId
                            ? "Releasing..."
                            : "Force-Release Lock"}
                        </Button>
                      </div>
                    ) : roleMode === "COORDINATOR" ? (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={forceReasonMap[lock.clientId] || ""}
                          onChange={(e) =>
                            setForceReasonMap((prev) => ({
                              ...prev,
                              [lock.clientId]: e.target.value,
                            }))
                          }
                          placeholder="Why does Super Admin need to unlock this shift? (min 6 chars)..."
                          className="flex-1 h-11 px-3.5 rounded-xl border border-[#FDE68A] bg-white text-sm text-[#263044] outline-none focus:border-[#212E61]"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          disabled={releasingClientId === lock.clientId}
                          onClick={() => handleRequestUnlock(lock.clientId, lock.clientName)}
                          className="h-11 px-4 rounded-xl text-xs sm:text-sm font-semibold border-[#F59E0B] text-[#92400E] hover:bg-[#FEF3C7] shrink-0"
                        >
                          {releasingClientId === lock.clientId
                            ? "Sending..."
                            : "Request Unlock"}
                        </Button>
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-white/80 border border-[#FDE68A] text-xs font-semibold text-[#92400E] flex items-center gap-2">
                        <Lock size={14} className="shrink-0" />
                        <span>
                          Read-only lock status. Only Super Admin can force-release an active client shift lock.
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {lockSnapshot.audits.length > 0 && (
              <div className="pt-3 border-t border-[#E6EAF0] space-y-2">
                <p className="text-xs font-semibold text-[#667085] uppercase tracking-wider">
                  Shift Lock &amp; Override Audit Log (AM/PM WAT)
                </p>
                <div className="space-y-1.5">
                  {lockSnapshot.audits.slice(0, 6).map((a) => (
                    <div
                      key={a.id}
                      className="px-3.5 py-2.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs flex flex-wrap items-center justify-between gap-2"
                    >
                      <span className="font-semibold text-[#263044] min-w-0 break-words">
                        [{a.action}] {a.clientName}: {a.reason} (by {a.actorName})
                      </span>
                      <span className="font-mono text-[#667085] tabular-nums shrink-0">
                        {a.timestampWat}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Compliance Gate */}
          <div className="lg:col-span-6 bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Lock size={18} className="text-[#92400E] shrink-0" />
                <h3 className="text-lg font-bold text-[#263044] break-words">
                  Dispatch Compliance Gate
                </h3>
              </div>
              <span className="px-2.5 py-1 rounded-md bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-xs font-mono font-semibold tabular-nums shrink-0">
                {complianceBlocked.length} Held
              </span>
            </div>
            <p className="text-sm text-[#667085]">
              Caregivers below have PENDING or REJECTED Nigerian KYC (NIN, BVN, O&apos;Level, JAMB) or Guarantor records.
            </p>

            {complianceBlocked.length === 0 ? (
              <div className="p-5 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-sm font-semibold text-[#065F46] flex items-center gap-2">
                <CheckCircle2 size={18} className="shrink-0" />
                <span>All active caregivers have passed KYC and Guarantor verification.</span>
              </div>
            ) : (
              <div className="space-y-2.5">
                {complianceBlocked.map(({ cg, stats }) => (
                  <div
                    key={cg.id}
                    className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[#263044] break-words">
                        {cg.fullName || cg.email}
                      </p>
                      <p className="text-xs font-medium text-[#92400E] mt-0.5 break-words">
                        {formatCaregiverRank(cg.rank)} · Pending: {stats.blockers.join(", ")}
                      </p>
                    </div>
                    {onInspectKyc && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => onInspectKyc(cg.id)}
                        className="h-10 px-4 rounded-xl text-xs font-semibold shrink-0"
                      >
                        Review KYC
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Live Safe Check-In Monitor */}
            <div className="pt-4 border-t border-[#E6EAF0] space-y-2.5">
              <div className="flex items-center gap-2">
                <UserCheck size={16} className="text-[#212E61] shrink-0" />
                <h4 className="text-sm font-bold text-[#263044]">
                  Live Safe Check-In Monitor
                </h4>
              </div>
              {caregivers.slice(0, 6).map((cg) => (
                <div
                  key={cg.id}
                  className="px-3.5 py-2.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#263044] break-words">
                      {cg.fullName || cg.email}
                    </p>
                    <p className="text-xs text-[#667085] break-words">
                      {cg.safeCheckIn?.locationNote || cg.stateLga || "Owerri"}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-md bg-white border border-[#E6EAF0] text-xs font-semibold text-[#212E61] shrink-0">
                    {cg.safeCheckIn?.statusLabel ||
                      (cg.shiftStatus === "ONGOING" ? "On Active Visit" : "Standby")}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Field Incident Resolution Queue */}
          <div className="lg:col-span-6 bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle size={18} className="text-[#991B1B] shrink-0" />
                <h3 className="text-lg font-bold text-[#263044] break-words">
                  Field Incident Resolution Queue
                </h3>
              </div>
              <span className="px-2.5 py-1 rounded-md bg-[#F7F8FA] border border-[#E6EAF0] text-xs font-mono font-semibold text-[#263044] tabular-nums shrink-0">
                {fieldSafetyIncidents.filter((i) => i.status !== "RESOLVED").length} Open
              </span>
            </div>

            {fieldSafetyIncidents.length === 0 ? (
              <p className="text-sm text-[#667085] py-8 text-center">
                No field safety incidents reported. Active visits are clear.
              </p>
            ) : (
              <div className="space-y-3">
                {fieldSafetyIncidents.map((inc) => {
                  const isLogisticsIncident =
                    inc.category === "Dispatch Issue" ||
                    inc.category === "Care Kit Issue";
                  const canResolveThisIncident =
                    showSuperAdminCommand ||
                    (roleMode === "RN" && !isLogisticsIncident) ||
                    (roleMode === "COORDINATOR" && isLogisticsIncident);

                  return (
                    <div
                      key={inc.id}
                      className={cn(
                        "p-4 rounded-xl border space-y-2.5",
                        inc.status === "RESOLVED"
                          ? "bg-[#F7F8FA] border-[#E6EAF0]"
                          : "bg-[#FEF2F2] border-[#FECACA]"
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#263044] break-words min-w-0">
                          {inc.category}: {inc.clientName}
                        </span>
                        <span
                          className={cn(
                            "text-xs font-semibold px-2.5 py-1 rounded-md border shrink-0",
                            inc.status === "RESOLVED"
                              ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                              : "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                          )}
                        >
                          {inc.status}
                        </span>
                      </div>
                      <p className="text-sm text-[#263044] break-words">{inc.description}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#667085]">
                        <span className="min-w-0 break-words">
                          By {inc.reporterName} · {inc.location}
                        </span>
                        {inc.status !== "RESOLVED" && canResolveThisIncident && (
                          <Button
                            type="button"
                            size="sm"
                            variant="success"
                            onClick={() => handleResolveIncident(inc)}
                            className="h-10 px-4 rounded-xl text-xs font-semibold shrink-0"
                          >
                            Mark Resolved
                          </Button>
                        )}
                        {inc.status !== "RESOLVED" && !canResolveThisIncident && (
                          <span className="px-2.5 py-1 rounded-md bg-white border border-[#E6EAF0] text-xs font-semibold text-[#667085] shrink-0">
                            {isLogisticsIncident
                              ? "Branch Dispatch Queue"
                              : "RN Nurse Review Only"}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Super Admin Audit Trail Preview */}
            {showSuperAdminCommand && auditLogs.length > 0 && (
              <div className="pt-4 border-t border-[#E6EAF0] space-y-2.5">
                <p className="text-xs font-semibold text-[#667085] uppercase tracking-wider">
                  Recent Security &amp; Broadcast Audit Trail
                </p>
                {auditLogs.slice(0, 5).map((log) => (
                  <div
                    key={log.id}
                    className="px-3.5 py-2.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs flex items-center justify-between gap-3"
                  >
                    <span className="truncate font-semibold text-[#263044] min-w-0">
                      {log.action}: {log.details}
                    </span>
                    <span className="text-xs font-mono text-[#667085] shrink-0 tabular-nums">
                      {log.timestamp ? formatWatTime(toMs(log.timestamp), false) : ""}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        </div>
      )}

      {/* Account 2FA Settings (Optional Toggle) */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[#263044]">
              Account Authenticator Security (2FA)
            </h3>
            <p className="text-sm text-[#667085]">
              Manage authenticator app verification and backup recovery codes.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => setShow2FA(!show2FA)}
            className="h-11 px-4 rounded-xl text-sm font-semibold shrink-0"
          >
            {show2FA ? "Hide 2FA Settings" : "Manage 2FA"}
          </Button>
        </div>
        {show2FA && (
          <div className="mt-6 pt-6 border-t border-[#E6EAF0]">
            <SecuritySettings currentUserProfile={user} />
          </div>
        )}
      </div>
    </div>
  );
}
