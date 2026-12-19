import React, { useState, useEffect, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  collection,
  onSnapshot,
  doc,
  updateDoc,
  deleteDoc,
  setDoc,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "../../lib/firebase";
import {
  buildCompleteApprovedUserPayload,
  normalizeStaffSystemRole,
  sanitizeFirestoreId,
} from "../../lib/staffProfileResolver";
import { Button } from "../../components/ui/Button";
import {
  ArrowRight,
  Trash2,
  UserCheck,
  UserX,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertTriangle,
  HeartHandshake,
  Briefcase,
  MapPin,
  Clock,
  ClipboardList,
} from "lucide-react";
import { logAudit } from "../../lib/audit";
import { cn } from "../../lib/utils";
import { matchesStateJurisdiction } from "../../lib/rbac";
import {
  CAREGIVER_RANKS,
  SERVICE_TIERS,
  PreActivationStatus,
  formatNaira,
  getRankDefinition,
  isRankEligibleForTier5Surge,
} from "../../lib/vacsTypes";
import { useVacsData } from "../../context/VacsDataContext";

interface ApplicantManagerProps {
  user: any;
  branchId?: string;
  isSuper?: boolean;
  viewerRole?: "COORDINATOR" | "RN" | "SUPERADMIN" | "HR";
}

function maskEnd4(val?: string) {
  const clean = String(val || "").trim();
  if (!clean) return "N/A";
  if (clean.length <= 4) return clean;
  return `${"*".repeat(clean.length - 4)}${clean.slice(-4)}`;
}

const CARE_TIER_OPTIONS = SERVICE_TIERS.map((t) => ({
  id: t.id,
  label: t.name,
}));

const CLIENT_ASSESSMENT_LABELS: Record<string, string> = {
  ASSESSMENT_PENDING_RN_REVIEW: "Pending RN Review",
  PENDING_CARE_ASSESSMENT: "Pending Care Assessment",
  READY_FOR_CARE: "Ready for Care",
  HOME_VISIT_NEEDED: "Home Visit Needed",
  SPECIAL_SUPPORT_NEEDED: "Special Support Needed",
};

const PRE_ACTIVATION_LABELS: Record<string, { label: string; cls: string }> = {
  PENDING_PRE_ACTIVATION: {
    label: "Pending Pre-Activation Gate",
    cls: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
  },
  READY_FOR_STANDBY: {
    label: "Ready for Standby (2 to 4 Hr Ready)",
    cls: "bg-[#EEF6F6] text-[#212E61] border-[#A3C7CF]",
  },
  ACTIVE_SURGE: {
    label: "Active 24-Hr Surge",
    cls: "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]",
  },
};

const PAYMENT_LABELS: Record<string, { label: string; cls: string }> = {
  UNPAID: {
    label: "100% Advance Unpaid",
    cls: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
  },
  PAID: {
    label: "100% Advance Paid",
    cls: "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]",
  },
  OVERDUE_SUSPENDED: {
    label: "Overdue: Suspended (12h Rule)",
    cls: "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]",
  },
};

const TIER5_BLOCK_LABELS: Record<string, string> = {
  STANDBY_ONLY: "Monthly Standby Retainer Only (₦25,000/mo)",
  SURGE_3_DAY: "3-Day Minimum Surge Call-Out (₦31,500)",
  SURGE_7_DAY: "7-Day Weekly Live-In Block (₦70,000)",
  SURGE_14_DAY: "14-Day Care Block (2x7d Rotation, ₦140,000)",
};

function resolveTierIdFromItem(item: any): string {
  const raw = String(item?.serviceTier || item?.recommendedTier || "").toUpperCase();
  if (raw.includes("TIER_5") || raw.includes("TIER 5") || raw.includes("CALL IN")) return "TIER_5";
  if (raw.includes("TIER_4") || raw.includes("TIER 4") || raw.includes("24")) return "TIER_4";
  if (raw.includes("TIER_3") || raw.includes("TIER 3") || raw.includes("EXTENDED")) return "TIER_3";
  if (raw.includes("TIER_2") || raw.includes("TIER 2") || raw.includes("ACTIVE")) return "TIER_2";
  if (raw.includes("TIER_1") || raw.includes("TIER 1") || raw.includes("ESSENTIAL")) return "TIER_1";
  return "TIER_2";
}

export const ApplicantManager = ({
  user,
  branchId = "owerri",
  isSuper = false,
  viewerRole,
}: ApplicantManagerProps) => {
  const effectiveRole: "COORDINATOR" | "RN" | "SUPERADMIN" | "HR" =
    viewerRole ||
    (isSuper ? "SUPERADMIN" : user?.role === "RN" ? "RN" : user?.role === "HR" ? "HR" : "COORDINATOR");
  const isSuperReviewer = effectiveRole === "SUPERADMIN";
  const isRnReviewer = effectiveRole === "RN";
  const isHrReviewer = effectiveRole === "HR";
  const isCoordinatorReviewer = effectiveRole === "COORDINATOR";
  const portalBasePath =
    effectiveRole === "SUPERADMIN"
      ? "/admin/superadmin"
      : effectiveRole === "HR"
      ? "/admin/hr"
      : effectiveRole === "RN"
      ? "/admin/rm"
      : "/admin/coordinator";

  const getAuthHeaders = async (roleOverride?: string): Promise<Record<string, string>> => {
    const token = auth.currentUser ? await auth.currentUser.getIdToken().catch(() => "") : "";
    return {
      "Content-Type": "application/json",
      "x-vacs-role": roleOverride || effectiveRole,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const { clientEnrollments: sharedEnrollments } = useVacsData();
  const [searchParams, setSearchParams] = useSearchParams();
  const queueParam = searchParams.get("queue") || searchParams.get("tab") || searchParams.get("type");
  const appIdParam = searchParams.get("appId") || searchParams.get("id");
  const initialQueue: "CLIENTS" | "CAREERS" =
    queueParam?.toLowerCase() === "careers" || queueParam?.toLowerCase() === "staff"
      ? "CAREERS"
      : "CLIENTS";
  const [activeQueue, setActiveQueue] = useState<"CLIENTS" | "CAREERS">(initialQueue);

  // Careers / Staff Applications state
  const [firestoreApps, setFirestoreApps] = useState<any[]>([]);
  const [sqliteApps, setSqliteApps] = useState<any[]>([]);
  const [directoryUsers, setDirectoryUsers] = useState<any[]>([]);
  const [rnQualStatusMap, setRnQualStatusMap] = useState<Record<string, string>>({});
  const [rnQualNoteMap, setRnQualNoteMap] = useState<Record<string, string>>({});

  // Client Care Enrollments state
  const [firestoreClients, setFirestoreClients] = useState<any[]>([]);
  const [sqliteClients, setSqliteClients] = useState<any[]>([]);
  const [caregiversList, setCaregiversList] = useState<any[]>([]);
  const [clientAssessmentMap, setClientAssessmentMap] = useState<Record<string, string>>({});
  const [clientTierMap, setClientTierMap] = useState<Record<string, string>>({});
  const [clientNoteMap, setClientNoteMap] = useState<Record<string, string>>({});
  const [clientAssignCgMap, setClientAssignCgMap] = useState<Record<string, string>>({});
  const [clientDispatchNoteMap, setClientDispatchNoteMap] = useState<Record<string, string>>({});
  const [clientPaymentMap, setClientPaymentMap] = useState<Record<string, string>>({});
  const [clientGateMap, setClientGateMap] = useState<Record<string, PreActivationStatus>>({});

  const [filterStatus, setFilterStatus] = useState<"PENDING" | "APPROVED" | "REJECTED" | "ALL">("PENDING");
  const [careerSearch, setCareerSearch] = useState("");
  const [careerRoleFilter, setCareerRoleFilter] = useState<"ALL" | "COORDINATOR" | "RN" | "HM" | "CAREGIVER">("ALL");
  const [expandedId, setExpandedId] = useState<string | null>(appIdParam || null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [syncingAllApproved, setSyncingAllApproved] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
    actionLink?: { label: string; to: string };
  } | null>(null);

  useEffect(() => {
    if (queueParam) {
      const q = queueParam.toLowerCase();
      if (q === "careers" || q === "staff") {
        setActiveQueue("CAREERS");
      } else if (q === "clients") {
        setActiveQueue("CLIENTS");
      }
    }
  }, [queueParam]);

  useEffect(() => {
    if (appIdParam) {
      setExpandedId(appIdParam);
    }
  }, [appIdParam]);

  const loadSqliteApps = async () => {
    try {
      const url = isSuper || isHrReviewer
        ? "/api/applications"
        : `/api/applications?branchId=${encodeURIComponent(branchId)}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setSqliteApps(Array.isArray(data.applications) ? data.applications : []);
      }
    } catch {
      // fallback to Firestore only if offline
    }
  };

  const loadSqliteClients = async () => {
    try {
      const url = isSuper || isHrReviewer
        ? "/api/client-enrollments"
        : `/api/client-enrollments?branchId=${encodeURIComponent(branchId)}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setSqliteClients(Array.isArray(data.enrollments) ? data.enrollments : []);
      }
    } catch {
      // fallback to Firestore only if offline
    }
  };

  useEffect(() => {
    loadSqliteApps();
    loadSqliteClients();

    const unsubApps = onSnapshot(
      collection(db, "applications"),
      (snap) => {
        setFirestoreApps(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      (err) => {
        console.warn("Firestore applications stream warning:", err?.message);
      }
    );

    const unsubClients = onSnapshot(
      collection(db, "client_enrollments"),
      (snap) => {
        setFirestoreClients(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      (err) => {
        console.warn("Firestore client_enrollments stream warning:", err?.message);
      }
    );

    const unsubCg = onSnapshot(
      query(collection(db, "users"), where("role", "==", "CAREGIVER")),
      (snap) => {
        setCaregiversList(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );

    const unsubDirUsers = isSuperReviewer
      ? onSnapshot(
          collection(db, "users"),
          (snap) => {
            setDirectoryUsers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
          },
          () => {}
        )
      : () => {};

    return () => {
      unsubApps();
      unsubClients();
      unsubCg();
      unsubDirUsers();
    };
  }, [branchId, isSuper, isSuperReviewer]);

  const toMs = (val: any) => {
    if (!val) return 0;
    if (typeof val === "string") return Date.parse(val) || 0;
    if (typeof val?.toMillis === "function") return val.toMillis();
    if (typeof val?.seconds === "number") return val.seconds * 1000;
    return 0;
  };

  const mergedApps = useMemo(() => {
    const byId = new Map<string, any>();
    for (const item of sqliteApps) if (item?.id) byId.set(item.id, item);
    for (const item of firestoreApps) {
      if (item?.id) {
        const prev = byId.get(item.id) || {};
        byId.set(item.id, {
          ...prev,
          ...item,
          applicantUid: item.applicantUid || prev.applicantUid || null,
        });
      }
    }
    const list = Array.from(byId.values()).filter((app) => {
      if (isSuperReviewer || isRnReviewer || isHrReviewer) return true;
      return matchesStateJurisdiction(app, { ...user, branchId, role: "COORDINATOR" });
    });
    list.sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
    return list;
  }, [firestoreApps, sqliteApps, isSuperReviewer, isRnReviewer, isHrReviewer, user, branchId]);

  const mergedClientEnrollments = useMemo(() => {
    const byId = new Map<string, any>();
    for (const item of sharedEnrollments) if (item?.id) byId.set(item.id, item);
    for (const item of sqliteClients) if (item?.id) byId.set(item.id, { ...(byId.get(item.id) || {}), ...item });
    for (const item of firestoreClients) {
      if (item?.id) {
        const prev = byId.get(item.id) || {};
        byId.set(item.id, { ...prev, ...item });
      }
    }
    const list = Array.from(byId.values()).filter((item) => {
      if (isSuperReviewer || isRnReviewer || isHrReviewer) return true;
      return matchesStateJurisdiction(item, { ...user, branchId, role: "COORDINATOR" });
    });
    list.sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
    return list;
  }, [sharedEnrollments, firestoreClients, sqliteClients, isSuperReviewer, isRnReviewer, isHrReviewer, user, branchId]);

  const isPendingStatus = (st?: string) => st === "PENDING" || st === "PENDING_REVIEW" || st === "NEEDS_INFO";

  const activeItems = activeQueue === "CLIENTS" ? mergedClientEnrollments : mergedApps;

  const filteredItems = useMemo(() => {
    let list = activeItems;
    if (filterStatus === "PENDING") {
      list = list.filter((a) => isPendingStatus(a.status));
    } else if (filterStatus !== "ALL") {
      list = list.filter((a) => a.status === filterStatus);
    }
    if (activeQueue === "CAREERS") {
      if (careerRoleFilter !== "ALL") {
        list = list.filter((a) => {
          const rankUp = String(a.requestedRank || "").toUpperCase();
          const roleUp = String(a.role || "").toUpperCase();
          if (careerRoleFilter === "COORDINATOR") return rankUp === "COORDINATOR" || roleUp === "ADMIN";
          if (careerRoleFilter === "RN") return rankUp === "RN" || roleUp === "RN";
          if (careerRoleFilter === "HM") return rankUp === "HM" || rankUp === "HEAD_MASTER" || roleUp === "HM" || roleUp === "HEAD_MASTER";
          return (
            rankUp !== "COORDINATOR" &&
            roleUp !== "ADMIN" &&
            rankUp !== "RN" &&
            roleUp !== "RN" &&
            rankUp !== "HM" &&
            rankUp !== "HEAD_MASTER" &&
            roleUp !== "HM" &&
            roleUp !== "HEAD_MASTER"
          );
        });
      }
      const q = careerSearch.trim().toLowerCase();
      if (q) {
        list = list.filter((a) =>
          `${a.fullName || ""} ${a.email || ""} ${a.phone || ""} ${a.requestedRank || ""} ${a.rankLabel || ""} ${a.role || ""} ${a.dispatchedBy || ""} ${a.branchId || ""}`
            .toLowerCase()
            .includes(q)
        );
      }
    }
    return list;
  }, [activeItems, filterStatus, activeQueue, careerRoleFilter, careerSearch]);

  const counts = useMemo(
    () => ({
      pending: activeItems.filter((a) => isPendingStatus(a.status)).length,
      approved: activeItems.filter((a) => a.status === "APPROVED").length,
      rejected: activeItems.filter((a) => a.status === "REJECTED").length,
      all: activeItems.length,
    }),
    [activeItems]
  );

  const clientPendingCount = useMemo(
    () => mergedClientEnrollments.filter((a) => isPendingStatus(a.status)).length,
    [mergedClientEnrollments]
  );

  const careersPendingCount = useMemo(
    () => mergedApps.filter((a) => isPendingStatus(a.status)).length,
    [mergedApps]
  );

  useEffect(() => {
    if (!queueParam && clientPendingCount === 0 && careersPendingCount > 0) {
      setActiveQueue("CAREERS");
    }
  }, [clientPendingCount, careersPendingCount, queueParam]);

  /* -------------------------------------------------------------------------
     CLIENT CARE ENROLLMENT HANDLERS
     ------------------------------------------------------------------------- */
  const handleClientCareAssessment = async (item: any) => {
    if (!isRnReviewer && !isSuperReviewer) return;
    const nextAssess =
      clientAssessmentMap[item.id] ||
      (item.assessmentStatus && item.assessmentStatus !== "PENDING_CARE_ASSESSMENT"
        ? item.assessmentStatus
        : "READY_FOR_CARE");
    const chosenTierId =
      clientTierMap[item.id] || resolveTierIdFromItem(item);
    const chosenTierDef =
      SERVICE_TIERS.find((t) => t.id === chosenTierId) || SERVICE_TIERS[1];
    const nextNote = (clientNoteMap[item.id] ?? item.rnAssessmentNote ?? "").trim();
    const reviewerEmail = user?.email || "rn@vacs.test";
    const nowIso = new Date().toISOString();

    setProcessingId(item.id);
    setFeedback(null);
    try {
      try {
        await updateDoc(doc(db, "client_enrollments", item.id), {
          assessmentStatus: nextAssess,
          serviceTier: chosenTierDef.id,
          recommendedTier: chosenTierDef.name,
          rnAssessmentNote: nextNote,
          rnReviewedBy: reviewerEmail,
          rnReviewedAt: nowIso,
        });
      } catch (fsErr) {
        console.warn("Firestore client care assessment warning:", fsErr);
      }

      const res = await fetch(`/api/client-enrollments/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-vacs-role": effectiveRole,
        },
        body: JSON.stringify({
          assessmentStatus: nextAssess,
          serviceTier: chosenTierDef.id,
          recommendedTier: chosenTierDef.name,
          rnAssessmentNote: nextNote,
          rnReviewedBy: reviewerEmail,
          actorRole: effectiveRole,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || err.error || "Failed to save care assessment.");
      }

      await logAudit(
        reviewerEmail,
        "CLIENT_CARE_ASSESSMENT_SAVED",
        `Saved care assessment (${nextAssess}, ${chosenTierDef.name}) for client request ${item.clientName} (${item.id}).`,
        item.branchId || branchId
      );

      await loadSqliteClients();
      setFeedback({
        type: "success",
        text: `Care assessment saved for ${item.clientName}. Super Admin can now confirm payment & Pre-Activation readiness.`,
      });
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Could not save client care assessment.",
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handleCoordinatorDispatchSave = async (item: any) => {
    if (!isCoordinatorReviewer && !isSuperReviewer && !isHrReviewer) return;
    const chosenCgId = clientAssignCgMap[item.id] ?? item.assignedCaregiverId ?? "";
    const chosenCg = caregiversList.find((c) => c.id === chosenCgId || c.uid === chosenCgId);
    const chosenCgName = chosenCg?.fullName || (chosenCgId ? item.assignedCaregiverName : "") || "";
    const tierId = clientTierMap[item.id] || resolveTierIdFromItem(item);

    if (chosenCg && tierId === "TIER_5") {
      const cgRank = chosenCg.requestedRank || chosenCg.rank || chosenCg.tier;
      if (!isRankEligibleForTier5Surge(cgRank)) {
        setFeedback({
          type: "error",
          text: `${chosenCg.fullName} holds ${getRankDefinition(cgRank).shortLabel}. Tier 5 Live-In Surge requires HCA, SCA I, or SCA II.`,
        });
        return;
      }
    }

    const dispatchNote = (clientDispatchNoteMap[item.id] ?? item.branchDispatchNote ?? "").trim();
    const reviewerEmail = user?.email || "coordinator@vacs.test";

    setProcessingId(item.id);
    setFeedback(null);
    try {
      try {
        await updateDoc(doc(db, "client_enrollments", item.id), {
          assignedCaregiverId: chosenCgId || null,
          assignedCaregiverName: chosenCgName || null,
          branchDispatchNote: dispatchNote,
        });
      } catch (fsErr) {
        console.warn("Firestore branch dispatch update warning:", fsErr);
      }

      const headers = await getAuthHeaders(effectiveRole);
      const res = await fetch(`/api/client-enrollments/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          assignedCaregiverId: chosenCgId || undefined,
          assignedCaregiverName: chosenCgName || undefined,
          branchDispatchNote: dispatchNote,
          actorRole: effectiveRole,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || err.error || "Could not save branch dispatch update.");
      }

      await logAudit(
        reviewerEmail,
        "BRANCH_DISPATCH_UPDATED",
        `Updated branch dispatch assignment (${chosenCgName || "Unassigned"}) for ${item.clientName} (${item.id}).`,
        item.branchId || branchId
      );

      await loadSqliteClients();
      setFeedback({
        type: "success",
        text: `Branch dispatch note & caregiver assignment saved for ${item.clientName}.`,
      });
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Could not update branch dispatch details.",
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handlePreActivationGateSave = async (item: any) => {
    if (!isSuperReviewer && !isHrReviewer) {
      setFeedback({
        type: "error",
        text: "Only Super Admin or HR Manager can verify 100% advance payment or unlock Standby / Active Surge.",
      });
      return;
    }

    const nextPayment = (clientPaymentMap[item.id] || item.advancePaymentStatus || "UNPAID") as
      | "UNPAID"
      | "PAID"
      | "OVERDUE_SUSPENDED";
    const nextGate = (clientGateMap[item.id] ||
      item.preActivationStatus ||
      "PENDING_PRE_ACTIVATION") as PreActivationStatus;

    if (
      (nextGate === "READY_FOR_STANDBY" || nextGate === "ACTIVE_SURGE") &&
      nextPayment !== "PAID"
    ) {
      setFeedback({
        type: "error",
        text: "Pre-Activation Gate Blocked: 100% advance settlement must be marked PAID before activating Standby or 24-Hr Surge.",
      });
      return;
    }

    const reviewerEmail = user?.email || "superadmin@vacs.test";
    const nowIso = new Date().toISOString();

    setProcessingId(item.id);
    setFeedback(null);
    try {
      try {
        await updateDoc(doc(db, "client_enrollments", item.id), {
          advancePaymentStatus: nextPayment,
          preActivationStatus: nextGate,
          reviewedBy: reviewerEmail,
          reviewedAt: nowIso,
        });
      } catch (fsErr) {
        console.warn("Firestore pre-activation gate update warning:", fsErr);
      }

      if (item.approvedClientId) {
        try {
          await updateDoc(doc(db, "clients", item.approvedClientId), {
            advancePaymentStatus: nextPayment,
            preActivationStatus: nextGate,
            status:
              nextPayment === "OVERDUE_SUSPENDED"
                ? "SUSPENDED"
                : nextGate === "ACTIVE_SURGE"
                ? "ACTIVE"
                : item.status === "APPROVED"
                ? "ACTIVE"
                : "STANDBY",
            updatedAt: nowIso,
            updatedBy: reviewerEmail,
          });
        } catch {
          // ignore if client doc not yet synced
        }
      }

      const headers = await getAuthHeaders(effectiveRole);
      const res = await fetch(`/api/client-enrollments/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          advancePaymentStatus: nextPayment,
          preActivationStatus: nextGate,
          reviewedBy: reviewerEmail,
          actorRole: effectiveRole,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || err.error || "Could not update Pre-Activation Gate.");
      }

      await logAudit(
        reviewerEmail,
        "PRE_ACTIVATION_GATE_UPDATED",
        `Updated ${item.clientName} (${item.id}) -> Payment: ${nextPayment}, Readiness: ${nextGate}.`,
        item.branchId || branchId
      );

      await loadSqliteClients();
      setFeedback({
        type: "success",
        text: `Pre-Activation Gate updated for ${item.clientName}: ${PAYMENT_LABELS[nextPayment]?.label || nextPayment} · ${PRE_ACTIVATION_LABELS[nextGate]?.label || nextGate}.`,
      });
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Could not save Pre-Activation Gate.",
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handleClientDecision = async (
    item: any,
    nextStatus: "APPROVED" | "REJECTED"
  ) => {
    if (!isSuperReviewer) {
      setFeedback({
        type: "error",
        text: "Only Super Admin can give final approval or rejection on client enrollments.",
      });
      return;
    }

    const chosenTierId = clientTierMap[item.id] || resolveTierIdFromItem(item);
    const chosenTierDef =
      SERVICE_TIERS.find((t) => t.id === chosenTierId) || SERVICE_TIERS[1];
    const chosenCgId = clientAssignCgMap[item.id] ?? item.assignedCaregiverId ?? "";
    const chosenCg = caregiversList.find((c) => c.id === chosenCgId || c.uid === chosenCgId);
    const chosenCgName = chosenCg?.fullName || (chosenCgId ? item.assignedCaregiverName : "") || "";

    if (nextStatus === "APPROVED" && chosenCg && chosenTierDef.id === "TIER_5") {
      const cgRank = chosenCg.requestedRank || chosenCg.rank || chosenCg.tier;
      if (!isRankEligibleForTier5Surge(cgRank)) {
        setFeedback({
          type: "error",
          text: `Cannot assign ${chosenCg.fullName} (${getRankDefinition(cgRank).shortLabel}) to Tier 5 Call-In Live-In Surge. Select HCA, SCA I, or SCA II.`,
        });
        return;
      }
    }

    setProcessingId(item.id);
    setFeedback(null);
    const reviewerEmail = user?.email || "superadmin@vacs.test";
    const nowIso = new Date().toISOString();
    const chosenPayment =
      clientPaymentMap[item.id] || item.advancePaymentStatus || "UNPAID";
    const chosenGate: PreActivationStatus =
      clientGateMap[item.id] ||
      item.preActivationStatus ||
      (chosenPayment === "PAID" ? "READY_FOR_STANDBY" : "PENDING_PRE_ACTIVATION");
    const approvedClientId =
      nextStatus === "APPROVED" ? item.approvedClientId || `VAC-CL-${Date.now()}` : null;

    try {
      if (nextStatus === "APPROVED" && approvedClientId) {
        try {
          await setDoc(
            doc(db, "clients", approvedClientId),
            {
              id: approvedClientId,
              uid: approvedClientId,
              fullName: item.clientName,
              age: item.clientAge || "",
              gender: item.clientGender || "",
              address: item.address,
              landmark: item.landmark || "",
              stateLga: item.stateLga || "",
              branchId: item.branchId || "owerri",
              dispatchedBy: item.dispatchedBy || "VACS Central Dispatch: Owerri",
              contactName: item.contactName,
              contactRelationship: item.contactRelationship || "",
              phone: item.phone,
              whatsappOrEmail: item.whatsappOrEmail || "",
              secondaryContact: item.secondaryContact || null,
              accessProtocol: item.accessProtocol || null,
              externalContacts: item.externalContacts || null,
              preferredSchedule: item.preferredSchedule,
              routineTasks: Array.isArray(item.requestedActivities)
                ? item.requestedActivities
                : [],
              careNotes: item.rnAssessmentNote || item.homeNotes || "",
              tier: chosenTierDef.name,
              serviceTier: chosenTierDef.id,
              preferredRank: item.preferredRank || chosenTierDef.minRank,
              preActivationStatus: chosenGate,
              advancePaymentStatus: chosenPayment,
              subsistenceOption: item.subsistenceOption || "HOUSEHOLD_MEALS",
              episodeBlock: item.episodeBlock || "STANDBY_ONLY",
              moveInDate: item.moveInDate || item.startDate || "",
              estimatedQuoteNgn: item.estimatedQuoteNgn || chosenTierDef.baseMonthlyNgn,
              rotationCycleDays: item.rotationCycleDays || 7,
              assignedCaregiverId: chosenCgId || null,
              assignedCaregiverName: chosenCgName || null,
              status: chosenPayment === "OVERDUE_SUSPENDED" ? "SUSPENDED" : "ACTIVE",
              health: 95,
              enrollmentId: item.id,
              createdAt: nowIso,
              updatedAt: nowIso,
              updatedBy: reviewerEmail,
            },
            { merge: true }
          );
        } catch (clientErr) {
          console.warn("Firestore client creation warning:", clientErr);
        }
      }

      try {
        await updateDoc(doc(db, "client_enrollments", item.id), {
          status: nextStatus,
          assessmentStatus:
            nextStatus === "APPROVED" ? "READY_FOR_CARE" : item.assessmentStatus || "PENDING_CARE_ASSESSMENT",
          serviceTier: chosenTierDef.id,
          recommendedTier: chosenTierDef.name,
          preActivationStatus: chosenGate,
          advancePaymentStatus: chosenPayment,
          approvedClientId,
          assignedCaregiverId: chosenCgId || null,
          assignedCaregiverName: chosenCgName || null,
          reviewedBy: reviewerEmail,
          reviewedAt: nowIso,
        });
      } catch (fsErr) {
        console.warn("Firestore client_enrollments update warning:", fsErr);
      }

      const res = await fetch(`/api/client-enrollments/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-vacs-role": "SUPERADMIN",
        },
        body: JSON.stringify({
          status: nextStatus,
          assessmentStatus:
            nextStatus === "APPROVED" ? "READY_FOR_CARE" : item.assessmentStatus,
          serviceTier: chosenTierDef.id,
          recommendedTier: chosenTierDef.name,
          preActivationStatus: chosenGate,
          advancePaymentStatus: chosenPayment,
          overrideGate: chosenPayment !== "PAID" ? true : undefined,
          approvedClientId,
          assignedCaregiverId: chosenCgId || undefined,
          assignedCaregiverName: chosenCgName || undefined,
          reviewedBy: reviewerEmail,
          actorRole: "SUPERADMIN",
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || err.error || "Failed to update client enrollment.");
      }

      await logAudit(
        reviewerEmail,
        nextStatus === "APPROVED" ? "CLIENT_ENROLLMENT_APPROVED" : "CLIENT_ENROLLMENT_REJECTED",
        `${nextStatus} client care request ${item.id} for ${item.clientName}${approvedClientId ? ` (Client ID: ${approvedClientId}, ${chosenTierDef.id})` : ""}.`,
        item.branchId || branchId
      );

      await loadSqliteClients();
      setFeedback({
        type: "success",
        text:
          nextStatus === "APPROVED"
            ? `${item.clientName || "Client"} has been approved and added to active VACS Clients (${chosenTierDef.shortName}).`
            : `${item.clientName || "Client"}'s care request was marked as Rejected.`,
        ...(nextStatus === "APPROVED"
          ? { actionLink: { label: "Open in Clients", to: "/admin/superadmin/clients" } }
          : {}),
      });
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Could not update client care enrollment.",
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handleDeleteClientEnrollment = async (id: string) => {
    if (!isSuperReviewer) {
      setFeedback({
        type: "error",
        text: "Only Super Admin can delete client care enrollments.",
      });
      return;
    }
    setProcessingId(id);
    setFeedback(null);
    try {
      try {
        await deleteDoc(doc(db, "client_enrollments", id));
      } catch {
        // ignore if SQLite-only
      }
      await fetch(`/api/client-enrollments/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { "x-vacs-role": "SUPERADMIN" },
      });
      setConfirmDeleteId(null);
      await loadSqliteClients();
      setFeedback({
        type: "success",
        text: "Client enrollment record removed.",
      });
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Could not delete client enrollment.",
      });
    } finally {
      setProcessingId(null);
    }
  };

  const appNameOrClientName = (item: any) => item?.clientName || item?.fullName || "Record";

  const findLinkedDirectoryUser = (app: any) => {
    const cleanEmail = String(app?.email || "").toLowerCase().trim();
    return directoryUsers.find(
      (u) =>
        (app?.applicantUid && (u.id === app.applicantUid || u.uid === app.applicantUid)) ||
        (cleanEmail && String(u.email || "").toLowerCase().trim() === cleanEmail)
    );
  };

  const isStaffUserSyncedForApp = (app: any) => {
    if (String(app?.status || "").toUpperCase() !== "APPROVED") return true;
    const linked = findLinkedDirectoryUser(app);
    if (!linked) return false;
    const expectedRole = normalizeStaffSystemRole(app?.role, app?.requestedRank);
    const statusLower = String(linked.status || "").toLowerCase();
    return linked.role === expectedRole && statusLower === "active";
  };

  const unlinkedApprovedApps = useMemo(() => {
    if (!isSuperReviewer) return [];
    return mergedApps.filter(
      (app) =>
        String(app?.status || "").toUpperCase() === "APPROVED" &&
        !isStaffUserSyncedForApp(app)
    );
  }, [mergedApps, directoryUsers, isSuperReviewer]);

  const syncApprovedApplicantToUsers = async (
    app: any,
    options?: {
      nextStatus?: "APPROVED" | "REJECTED";
      verifyGuarantors?: boolean;
      existingUser?: Record<string, any> | null;
    }
  ) => {
    const reviewerEmail = user?.email || auth.currentUser?.email || "princewill.iwuoha@gmail.com";
    const cleanEmail = String(app?.email || "").toLowerCase().trim();
    const nextStatus = options?.nextStatus || "APPROVED";
    const verifyGuarantors =
      options?.verifyGuarantors ??
      String(app?.guarantorStatus || "").toUpperCase() === "VERIFIED";

    let targetUid = app?.applicantUid ? sanitizeFirestoreId(app.applicantUid) : "";
    let existingUser = options?.existingUser || null;

    if (!existingUser && targetUid) {
      const matchById = directoryUsers.find((u) => u.id === targetUid || u.uid === targetUid);
      if (matchById) existingUser = matchById;
    }

    if (!targetUid && cleanEmail) {
      const matchByEmail = directoryUsers.find(
        (u) => String(u.email || "").toLowerCase().trim() === cleanEmail
      );
      if (matchByEmail) {
        targetUid = sanitizeFirestoreId(matchByEmail.id || matchByEmail.uid);
        existingUser = matchByEmail;
      } else {
        try {
          const userSnap = await getDocs(
            query(collection(db, "users"), where("email", "==", cleanEmail))
          );
          if (!userSnap.empty) {
            targetUid = sanitizeFirestoreId(userSnap.docs[0].id);
            existingUser = userSnap.docs[0].data();
          }
        } catch {
          // ignore query failure and use deterministic ID below
        }
      }
    }

    if (!targetUid) {
      targetUid = sanitizeFirestoreId(app?.id || `VACS-USR-${Date.now()}`);
    }

    const completeUserDoc = buildCompleteApprovedUserPayload(app, targetUid, reviewerEmail, {
      nextStatus,
      verifyGuarantors,
      existingUser,
    });

    try {
      await setDoc(doc(db, "users", targetUid), completeUserDoc, { merge: true });
    } catch (userErr) {
      handleFirestoreError(userErr, OperationType.WRITE, `users/${targetUid}`);
    }

    try {
      const idToken = await auth.currentUser?.getIdToken().catch(() => null);
      if (idToken) {
        await fetch("/api/superadmin/users/sync", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            ...completeUserDoc,
            applicationId: app.id,
          }),
        }).catch(() => {});
      }
    } catch {
      // non-blocking SQLite sync
    }

    return { targetUid, completeUserDoc };
  };

  /* -------------------------------------------------------------------------
     CAREERS STAFF & CAREGIVER APPLICATION HANDLERS
     ------------------------------------------------------------------------- */
  const handleReviewAction = async (
    app: any,
    nextStatus: "APPROVED" | "REJECTED",
    verifyGuarantors: boolean
  ) => {
    if (!isSuperReviewer) {
      setFeedback({
        type: "error",
        text: "Only Super Admin can give final approval or rejection on staff applications.",
      });
      return;
    }

    setProcessingId(app.id);
    setFeedback(null);
    const reviewerEmail = user?.email || auth.currentUser?.email || "superadmin@vacs.test";
    const nowIso = new Date().toISOString();
    const nextGuarantorStatus = verifyGuarantors
      ? "VERIFIED"
      : app.guarantorStatus || "PENDING";
    const nextKycStatus =
      nextStatus === "APPROVED" && verifyGuarantors
        ? "VERIFIED"
        : nextStatus === "REJECTED"
        ? "REJECTED"
        : "PENDING";
    const normalizedRole = normalizeStaffSystemRole(app.role, app.requestedRank);

    try {
      let resolvedUid = app.applicantUid ? sanitizeFirestoreId(app.applicantUid) : null;

      if (nextStatus === "APPROVED") {
        const synced = await syncApprovedApplicantToUsers(app, {
          nextStatus: "APPROVED",
          verifyGuarantors,
        });
        resolvedUid = synced.targetUid;
      } else if (resolvedUid) {
        await syncApprovedApplicantToUsers(app, {
          nextStatus: "REJECTED",
          verifyGuarantors: false,
        });
      }

      const appPatch: Record<string, any> = {
        id: app.id,
        fullName: app.fullName,
        email: String(app.email || "").toLowerCase().trim(),
        role: normalizedRole,
        status: nextStatus,
        guarantorStatus: nextGuarantorStatus,
        kycStatus: nextKycStatus,
        reviewedBy: reviewerEmail,
        reviewedAt: nowIso,
        ...(resolvedUid ? { applicantUid: resolvedUid } : {}),
        ...(app.requestedRank ? { requestedRank: app.requestedRank } : {}),
        ...(app.rankLabel ? { rankLabel: app.rankLabel } : {}),
        ...(app.branchId ? { branchId: app.branchId } : {}),
        ...(app.dispatchedBy ? { dispatchedBy: app.dispatchedBy } : {}),
      };

      try {
        await setDoc(doc(db, "applications", app.id), appPatch, { merge: true });
      } catch (fsErr) {
        handleFirestoreError(fsErr, OperationType.WRITE, `applications/${app.id}`);
      }

      await fetch(`/api/applications/${encodeURIComponent(app.id)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-vacs-role": "SUPERADMIN",
        },
        body: JSON.stringify({
          status: nextStatus,
          guarantorStatus: nextGuarantorStatus,
          kycStatus: nextKycStatus,
          applicantUid: resolvedUid,
          reviewedBy: reviewerEmail,
          actorRole: "SUPERADMIN",
        }),
      }).catch(() => {});

      await logAudit(
        reviewerEmail,
        nextStatus === "APPROVED" ? "CAREER_APP_APPROVED" : "CAREER_APP_REJECTED",
        `${nextStatus} staff application ${app.id} for ${app.fullName} (${app.requestedRank || normalizedRole}). Guarantor status: ${nextGuarantorStatus}.`,
        app.branchId || branchId
      );

      await loadSqliteApps();
      const emailParam = encodeURIComponent(String(app.email || "").toLowerCase().trim());
      setFeedback({
        type: "success",
        text:
          nextStatus === "APPROVED"
            ? `${app.fullName} is now approved as ${normalizedRole} and synced to Users & Roles (${verifyGuarantors ? "KYC & Guarantors Verified" : "Guarantors Pending"}).`
            : `${app.fullName}'s application was marked as Rejected.`,
        ...(nextStatus === "APPROVED"
          ? {
              actionLink: {
                label: "Open in Users & Roles",
                to: `/admin/superadmin/access?email=${emailParam}`,
              },
            }
          : {}),
      });
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Could not update application status or activate the user profile.",
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handleSyncSingleApproved = async (app: any, openAfter = false) => {
    if (!isSuperReviewer) return;
    setProcessingId(app.id);
    setFeedback(null);
    try {
      const { targetUid } = await syncApprovedApplicantToUsers(app, {
        nextStatus: "APPROVED",
        verifyGuarantors: String(app.guarantorStatus || "").toUpperCase() === "VERIFIED",
      });
      await setDoc(
        doc(db, "applications", app.id),
        {
          id: app.id,
          fullName: app.fullName,
          email: String(app.email || "").toLowerCase().trim(),
          role: normalizeStaffSystemRole(app.role, app.requestedRank),
          status: "APPROVED",
          applicantUid: targetUid,
        },
        { merge: true }
      ).catch(() => {});
      await fetch(`/api/applications/${encodeURIComponent(app.id)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-vacs-role": "SUPERADMIN",
        },
        body: JSON.stringify({
          status: "APPROVED",
          applicantUid: targetUid,
          actorRole: "SUPERADMIN",
        }),
      }).catch(() => {});
      await loadSqliteApps();
      const emailParam = encodeURIComponent(String(app.email || "").toLowerCase().trim());
      if (openAfter) {
        window.location.href = `/admin/superadmin/access?email=${emailParam}`;
        return;
      }
      setFeedback({
        type: "success",
        text: `${app.fullName} is synced to Users & Roles and ready to sign in.`,
        actionLink: {
          label: "Open in Users & Roles",
          to: `/admin/superadmin/access?email=${emailParam}`,
        },
      });
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Could not sync this user to Users & Roles.",
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handleSyncAllApprovedToUsers = async () => {
    if (!isSuperReviewer || unlinkedApprovedApps.length === 0) return;
    setSyncingAllApproved(true);
    setFeedback(null);
    let syncedCount = 0;
    try {
      for (const app of unlinkedApprovedApps) {
        const { targetUid } = await syncApprovedApplicantToUsers(app, {
          nextStatus: "APPROVED",
          verifyGuarantors: String(app.guarantorStatus || "").toUpperCase() === "VERIFIED",
        });
        await setDoc(
          doc(db, "applications", app.id),
          {
            id: app.id,
            fullName: app.fullName,
            email: String(app.email || "").toLowerCase().trim(),
            role: normalizeStaffSystemRole(app.role, app.requestedRank),
            status: "APPROVED",
            applicantUid: targetUid,
          },
          { merge: true }
        ).catch(() => {});
        syncedCount += 1;
      }
      await loadSqliteApps();
      setFeedback({
        type: "success",
        text: `Synced ${syncedCount} approved staff ${syncedCount === 1 ? "account" : "accounts"} into Users & Roles.`,
        actionLink: {
          label: "Open Users & Roles",
          to: "/admin/superadmin/access",
        },
      });
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Some approved staff could not be synced.",
      });
    } finally {
      setSyncingAllApproved(false);
    }
  };

  const handleRnQualificationReview = async (app: any) => {
    if (!isRnReviewer && !isSuperReviewer) return;
    const requestedRank = String(app.requestedRank || app.role || "").toUpperCase();
    if (requestedRank === "COORDINATOR" || app.role === "ADMIN") {
      setFeedback({
        type: "error",
        text: "RN Supervisors review caregiver (PCA/HCA/SCA) qualifications only.",
      });
      return;
    }

    const qualStatus =
      rnQualStatusMap[app.id] || app.rnQualificationStatus || "RECOMMENDED";
    const qualNote = (rnQualNoteMap[app.id] ?? app.rnQualificationNote ?? "").trim();
    const reviewerEmail = user?.email || "rn@vacs.test";

    setProcessingId(app.id);
    setFeedback(null);
    try {
      const nowIso = new Date().toISOString();
      try {
        await updateDoc(doc(db, "applications", app.id), {
          rnQualificationStatus: qualStatus,
          rnQualificationNote: qualNote,
          rnReviewedBy: reviewerEmail,
          rnReviewedAt: nowIso,
        });
      } catch (fsErr) {
        console.warn("Firestore RN qualification review warning:", fsErr);
      }

      await fetch(`/api/applications/${encodeURIComponent(app.id)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-vacs-role": effectiveRole,
        },
        body: JSON.stringify({
          rnQualificationStatus: qualStatus,
          rnQualificationNote: qualNote,
          rnReviewedBy: reviewerEmail,
          actorRole: effectiveRole,
        }),
      });

      await logAudit(
        reviewerEmail,
        "RN_QUALIFICATION_REVIEWED",
        `RN reviewed care qualifications (${qualStatus}) for ${app.fullName} (${app.id}).`,
        app.branchId || branchId
      );

      await loadSqliteApps();
      setFeedback({
        type: "success",
        text: `Care qualification review (${qualStatus}) saved for ${app.fullName}. Super Admin can now issue final approval.`,
      });
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Could not save care qualification review.",
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handleVerifyGuarantorsOnly = async (app: any) => {
    if (!isSuperReviewer && !isRnReviewer && !isHrReviewer) return;
    setProcessingId(app.id);
    setFeedback(null);
    const reviewerEmail = user?.email || (isHrReviewer ? "hr-reviewer@vacs.test" : "rn-reviewer@vacs.test");
    try {
      try {
        await updateDoc(doc(db, "applications", app.id), {
          guarantorStatus: "VERIFIED",
          kycStatus: "VERIFIED",
          reviewedBy: reviewerEmail,
        });
      } catch {
        // ignore if Firestore doc doesn't exist
      }
      const headers = await getAuthHeaders(effectiveRole);
      await fetch(`/api/applications/${encodeURIComponent(app.id)}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          guarantorStatus: "VERIFIED",
          kycStatus: "VERIFIED",
          reviewedBy: reviewerEmail,
          actorRole: effectiveRole,
        }),
      });
      if (isSuperReviewer) {
        await syncApprovedApplicantToUsers(app, {
          nextStatus: "APPROVED",
          verifyGuarantors: true,
        });
      } else if (app.applicantUid) {
        await setDoc(
          doc(db, "users", app.applicantUid),
          {
            uid: sanitizeFirestoreId(app.applicantUid),
            fullName: String(app.fullName || "VACS Staff").slice(0, 100),
            email: String(app.email || "").toLowerCase().trim(),
            role: normalizeStaffSystemRole(app.role, app.requestedRank),
            guarantorStatus: "VERIFIED",
            guarantorVerified: true,
          },
          { merge: true }
        );
      }
      await loadSqliteApps();
      setFeedback({
        type: "success",
        text: `Guarantors verified for ${app.fullName}.`,
      });
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Unable to verify guarantors right now.",
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handleDeleteApp = async (id: string) => {
    if (!isSuperReviewer) {
      setFeedback({
        type: "error",
        text: "Only Super Admin can delete applications.",
      });
      return;
    }
    setProcessingId(id);
    setFeedback(null);
    try {
      try {
        await deleteDoc(doc(db, "applications", id));
      } catch {
        // ignore if SQLite-only
      }
      await fetch(`/api/applications/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { "x-vacs-role": "SUPERADMIN" },
      });
      setConfirmDeleteId(null);
      await loadSqliteApps();
      setFeedback({
        type: "success",
        text: "Staff application record removed.",
      });
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Could not delete application.",
      });
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-6 font-sans">
      {/* Page Title & Queue Switcher */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-2xl sm:text-[28px] font-bold text-[#263044] tracking-tight">
              Applicant &amp; Enrollment Intake
            </h2>
            <p className="text-sm font-medium text-[#667085] mt-1">
              {isSuperReviewer
                ? "Screen incoming client enrollment requests separately from caregiver and staff job applications so hiring and care onboarding stay clear."
                : isRnReviewer
                ? `Vet incoming client requests and caregiver (PCA/HCA/SCA) job applications for ${branchId.toUpperCase()} Hub before care evaluation or Super Admin sign-off.`
                : `Intake screening queue for ${branchId.toUpperCase()} Hub. Check submission completeness before Client Care Assessment and Super Admin sign-off.`}
            </p>
          </div>

          <Link
            to={`${portalBasePath}/assessments`}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] text-xs font-bold text-[#212E61] hover:bg-[#E1F0F0] transition-colors shrink-0"
          >
            <span>Next Stage: Client Care Assessments</span>
            <ArrowRight size={14} />
          </Link>
        </div>

        {/* 3-Stage Onboarding Sequence Banner */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <div className="p-3 rounded-xl bg-[#212E61] text-white border border-[#212E61]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#CEA663]">
              Stage 1 (Current View)
            </p>
            <p className="text-xs font-bold mt-0.5">Applicant &amp; Enrollment Intake</p>
            <p className="text-[11px] text-white/80 mt-0.5">
              Intake screening: separate client requests from Careers staff applications and check completeness.
            </p>
          </div>
          <Link
            to={`${portalBasePath}/assessments`}
            className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] transition-colors block"
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#86602B]">
              Stage 2 · Care Matching
            </p>
            <p className="text-xs font-bold text-[#212E61] mt-0.5">Client Care Assessments</p>
            <p className="text-[11px] text-[#667085] mt-0.5">
              Evaluate client care needs, non-medical scope, service tier, and 12-hour shift readiness.
            </p>
          </Link>
          <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#065F46]">
              Stage 3 · Ready for Care
            </p>
            <p className="text-xs font-bold text-[#212E61] mt-0.5">Active Clients &amp; Dispatch</p>
            <p className="text-[11px] text-[#667085] mt-0.5">
              Finalized client record cleared for rank-eligible caregiver assignment and scheduling.
            </p>
          </div>
        </div>

        {/* Queue Switch Alert Banners */}
        {activeQueue === "CLIENTS" && careersPendingCount > 0 && (
          <div className="p-4 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 text-[#92400E]">
              <Briefcase size={16} className="shrink-0" />
              <span>
                <strong>{careersPendingCount} Caregiver &amp; Staff {careersPendingCount === 1 ? "applicant is" : "applicants are"} waiting for review</strong> in the Careers Applicants queue.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveQueue("CAREERS");
                setExpandedId(null);
                setFeedback(null);
              }}
              className="px-3.5 py-1.5 rounded-lg bg-[#212E61] text-white font-bold hover:bg-[#1A2550] shrink-0 cursor-pointer"
            >
              Review Staff Applicants ({careersPendingCount}) &rarr;
            </button>
          </div>
        )}

        {activeQueue === "CAREERS" && clientPendingCount > 0 && (
          <div className="p-4 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 text-[#212E61]">
              <HeartHandshake size={16} className="shrink-0" />
              <span>
                <strong>{clientPendingCount} Client Care {clientPendingCount === 1 ? "enrollment is" : "enrollments are"} waiting for intake screening</strong>.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveQueue("CLIENTS");
                setExpandedId(null);
                setFeedback(null);
              }}
              className="px-3.5 py-1.5 rounded-lg bg-[#212E61] text-white font-bold hover:bg-[#1A2550] shrink-0 cursor-pointer"
            >
              Review Client Requests ({clientPendingCount}) &rarr;
            </button>
          </div>
        )}

        {/* Dual Queue Switcher + Status Filter */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2 p-1.5 bg-[#E6EAF0]/70 rounded-xl w-fit">
            <button
              type="button"
              onClick={() => {
                setActiveQueue("CLIENTS");
                setExpandedId(null);
                setFeedback(null);
              }}
              className={cn(
                "px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer transition-colors min-h-[44px] flex items-center gap-2",
                activeQueue === "CLIENTS"
                  ? "bg-[#212E61] text-white shadow-sm"
                  : "text-[#667085] hover:text-[#263044]"
              )}
            >
              <HeartHandshake size={16} />
              <span>Incoming Client Enrollments</span>
              <span
                className={cn(
                  "px-2 py-0.5 rounded-md text-xs font-bold tabular-nums",
                  activeQueue === "CLIENTS"
                    ? "bg-white/20 text-white"
                    : "bg-[#FEF3C7] text-[#92400E]"
                )}
              >
                {clientPendingCount} Pending
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveQueue("CAREERS");
                setExpandedId(null);
                setFeedback(null);
              }}
              className={cn(
                "px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer transition-colors min-h-[44px] flex items-center gap-2",
                activeQueue === "CAREERS"
                  ? "bg-[#212E61] text-white shadow-sm"
                  : "text-[#667085] hover:text-[#263044]"
              )}
            >
              <Briefcase size={16} />
              <span>Careers Staff Applicants</span>
              <span
                className={cn(
                  "px-2 py-0.5 rounded-md text-xs font-bold tabular-nums",
                  activeQueue === "CAREERS"
                    ? "bg-white/20 text-white"
                    : "bg-[#FEF3C7] text-[#92400E]"
                )}
              >
                {careersPendingCount} Pending
              </span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5 p-1.5 bg-[#F1F5F9] rounded-xl w-fit">
            {[
              { key: "PENDING", label: `Pending (${counts.pending})` },
              { key: "APPROVED", label: `Approved (${counts.approved})` },
              { key: "REJECTED", label: `Rejected (${counts.rejected})` },
              { key: "ALL", label: `All (${counts.all})` },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterStatus(tab.key as any)}
                className={cn(
                  "px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors min-h-[40px]",
                  filterStatus === tab.key
                    ? "bg-[#212E61] text-white"
                    : "text-[#667085] hover:text-[#263044]"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={cn(
            "p-4 rounded-xl border text-sm font-semibold flex flex-col sm:flex-row sm:items-center justify-between gap-3",
            feedback.type === "success"
              ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {feedback.type === "success" ? <CheckCircle2 size={18} className="shrink-0" /> : <AlertTriangle size={18} className="shrink-0" />}
            <span>{feedback.text}</span>
          </div>
          {feedback.actionLink && (
            <Link
              to={feedback.actionLink.to}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#212E61] text-white text-xs font-bold hover:bg-[#1A2550] shrink-0 transition-colors"
            >
              <span>{feedback.actionLink.label}</span>
              <ArrowRight size={14} />
            </Link>
          )}
        </div>
      )}

      {/* QUEUE 1: CLIENT CARE ENROLLMENTS */}
      {activeQueue === "CLIENTS" && (
        <div className="space-y-4">
          {filteredItems.length === 0 ? (
            <div className="p-14 text-center bg-white border border-dashed border-[#CBD5E1] rounded-2xl">
              <p className="text-sm font-semibold text-[#667085]">
                No client care enrollment requests in this filter.
              </p>
            </div>
          ) : (
            filteredItems.map((item) => {
              const isExpanded = expandedId === item.id;
              const pending = isPendingStatus(item.status);
              const activities = Array.isArray(item.requestedActivities)
                ? item.requestedActivities
                : [];
              const assessLabel =
                CLIENT_ASSESSMENT_LABELS[item.assessmentStatus || "PENDING_CARE_ASSESSMENT"] ||
                item.assessmentStatus ||
                "Pending Care Assessment";
              const resolvedTierId = resolveTierIdFromItem(item);
              const tierDef =
                SERVICE_TIERS.find((t) => t.id === resolvedTierId) || SERVICE_TIERS[1];
              const gateStatus = item.preActivationStatus || "PENDING_PRE_ACTIVATION";
              const gateMeta =
                PRE_ACTIVATION_LABELS[gateStatus] || PRE_ACTIVATION_LABELS.PENDING_PRE_ACTIVATION;
              const paymentStatus = item.advancePaymentStatus || "UNPAID";
              const paymentMeta =
                PAYMENT_LABELS[paymentStatus] || PAYMENT_LABELS.UNPAID;
              const rankMeta = item.preferredRank
                ? getRankDefinition(item.preferredRank)
                : null;
              const ext = item.externalContacts || {};
              const sec = item.secondaryContact || {};
              const acc = item.accessProtocol || {};

              return (
                <div
                  key={item.id}
                  className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4 shadow-sm"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-rose-600 text-white flex items-center justify-center font-bold text-base shrink-0">
                        {item.clientName?.[0] || "C"}
                      </div>
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base sm:text-lg font-bold text-[#263044]">
                            {item.clientName}
                          </h3>
                          {item.clientAge && (
                            <span className="px-2.5 py-0.5 rounded-md bg-[#F7F8FA] border border-[#E6EAF0] text-xs font-semibold text-[#667085]">
                              {item.clientAge} · {item.clientGender || "Client"}
                            </span>
                          )}
                          <span
                            className={cn(
                              "px-2.5 py-0.5 rounded-md border text-xs font-semibold",
                              pending
                                ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                                : item.status === "APPROVED"
                                ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                                : "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                            )}
                          >
                            {item.status === "PENDING_REVIEW" ? "Pending Review" : item.status}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-md border bg-[#EEF6F6] text-[#212E61] border-[#A3C7CF] text-xs font-semibold">
                            {assessLabel}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-md border bg-[#F7F8FA] text-[#263044] border-[#E6EAF0] text-xs font-semibold">
                            {item.recommendedTier || tierDef.name}
                          </span>
                          {rankMeta && (
                            <span className="px-2.5 py-0.5 rounded-md border bg-[#F1F5F9] text-[#212E61] border-[#CBD5E1] text-xs font-semibold">
                              Rank: {rankMeta.shortLabel}
                            </span>
                          )}
                          {typeof item.estimatedQuoteNgn === "number" && item.estimatedQuoteNgn > 0 && (
                            <span className="px-2.5 py-0.5 rounded-md border bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0] text-xs font-bold tabular-nums">
                              Quote: {formatNaira(item.estimatedQuoteNgn)}
                            </span>
                          )}
                          <span className={cn("px-2.5 py-0.5 rounded-md border text-xs font-semibold", gateMeta.cls)}>
                            {gateMeta.label}
                          </span>
                          <span className={cn("px-2.5 py-0.5 rounded-md border text-xs font-semibold", paymentMeta.cls)}>
                            {paymentMeta.label}
                          </span>
                        </div>

                        <p className="text-xs sm:text-sm text-[#667085]">
                          Primary Contact:{" "}
                          <span className="font-semibold text-[#263044]">
                            {item.contactName}
                          </span>
                          {item.contactRelationship ? ` (${item.contactRelationship})` : ""} ·{" "}
                          <span className="tabular-nums">{item.phone}</span> · Dispatched By:{" "}
                          <span className="font-semibold text-[#263044]">
                            {item.dispatchedBy || (item.branchId || "owerri").toUpperCase()}
                          </span>
                        </p>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-[#667085]">
                          <span className="inline-flex items-center gap-1">
                            <Clock size={13} className="text-[#212E61]" />
                            <strong className="text-[#263044]">{item.preferredSchedule}</strong>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin size={13} className="text-[#212E61]" />
                            {item.landmark || item.address}
                          </span>
                          {(item.moveInDate || item.startDate) && (
                            <span className="font-semibold text-[#212E61] tabular-nums">
                              Move-In / Start: {item.moveInDate || item.startDate}
                            </span>
                          )}
                          {item.subsistenceOption && (
                            <span className="px-2 py-0.5 rounded bg-[#F7F8FA] border border-[#E6EAF0] font-semibold text-[#263044]">
                              {item.subsistenceOption === "FEEDING_ALLOWANCE"
                                ? "₦2,500/day Feeding Allowance"
                                : "3 Household Meals"}
                            </span>
                          )}
                        </div>

                        {activities.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {activities.map((act: string) => (
                              <span
                                key={act}
                                className="px-2 py-0.5 rounded-md bg-[#F7F8FA] border border-[#E6EAF0] text-xs font-medium text-[#263044]"
                              >
                                {act}
                              </span>
                            ))}
                          </div>
                        )}

                        {item.careAssessment && (
                          <div className="mt-1.5 p-2.5 rounded-lg bg-[#EEF6F6] border border-[#A3C7CF]/60 text-xs text-[#263044] grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {item.careAssessment.livingSituationLabel && (
                              <span>
                                <strong className="text-[#212E61]">Living:</strong>{" "}
                                {item.careAssessment.livingSituationLabel}
                              </span>
                            )}
                            {item.careAssessment.mobilityLevelLabel && (
                              <span>
                                <strong className="text-[#212E61]">Mobility:</strong>{" "}
                                {item.careAssessment.mobilityLevelLabel}
                              </span>
                            )}
                            {item.careAssessment.flareUpFrequencyLabel && (
                              <span>
                                <strong className="text-[#212E61]">Urgent Support Need:</strong>{" "}
                                {item.careAssessment.flareUpFrequencyLabel}
                              </span>
                            )}
                          </div>
                        )}

                        {item.rnAssessmentNote && (
                          <p className="text-xs text-[#212E61] font-medium pt-0.5">
                            RN Care Assessment: {item.rnAssessmentNote}
                          </p>
                        )}
                        {item.branchDispatchNote && (
                          <p className="text-xs text-[#667085] font-medium">
                            Branch Dispatch Note: {item.branchDispatchNote}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setExpandedId(isExpanded ? null : item.id)}
                        className="h-10 px-3.5 rounded-xl text-xs font-semibold gap-1.5"
                      >
                        {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                        {isExpanded ? "Hide Details" : "View Full Request"}
                      </Button>

                      {pending && isSuperReviewer && (
                        <>
                          <Button
                            type="button"
                            disabled={processingId === item.id}
                            onClick={() => handleClientDecision(item, "APPROVED")}
                            className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold gap-1.5"
                          >
                            <UserCheck size={15} /> Approve &amp; Create Client
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            disabled={processingId === item.id}
                            onClick={() => handleClientDecision(item, "REJECTED")}
                            className="h-10 px-3.5 rounded-xl border-[#FECACA] text-[#991B1B] hover:bg-[#FEE2E2] text-xs font-semibold gap-1.5"
                          >
                            <UserX size={15} /> Reject
                          </Button>
                        </>
                      )}

                      {pending && !isSuperReviewer && (
                        <span className="px-3 py-2 rounded-xl bg-[#FEF3C7] text-[#92400E] text-xs font-semibold">
                          Super Admin Final Approval
                        </span>
                      )}

                      {isSuperReviewer &&
                        (confirmDeleteId === item.id ? (
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="danger"
                              disabled={processingId === item.id}
                              onClick={() => handleDeleteClientEnrollment(item.id)}
                              className="h-10 px-3 rounded-xl text-xs font-semibold"
                            >
                              Confirm Delete
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => setConfirmDeleteId(null)}
                              className="h-10 px-3 rounded-xl text-xs font-semibold"
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="h-10 w-10 p-0 rounded-xl text-[#667085] hover:text-[#991B1B] hover:bg-[#FEE2E2]"
                            aria-label="Delete client enrollment"
                          >
                            <Trash2 size={16} />
                          </Button>
                        ))}
                    </div>
                  </div>

                  {/* RN Assessment Controls (RN Supervisor & Super Admin) */}
                  {(isRnReviewer || (isSuperReviewer && pending)) && (
                    <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#212E61]">
                        <ClipboardList size={15} />
                        <span>
                          {isRnReviewer
                            ? "RN Supervisor Care Assessment & External Escalation Check"
                            : "Care Plan Tier & Caregiver Dispatch Setup"}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
                        <select
                          value={
                            clientAssessmentMap[item.id] ||
                            item.assessmentStatus ||
                            "READY_FOR_CARE"
                          }
                          onChange={(e) =>
                            setClientAssessmentMap((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs font-semibold text-[#263044]"
                        >
                          <option value="PENDING_CARE_ASSESSMENT">Pending RN Review</option>
                          <option value="READY_FOR_CARE">Ready for Home Care</option>
                          <option value="HOME_VISIT_NEEDED">Needs RN Home Visit First</option>
                          <option value="SPECIAL_SUPPORT_NEEDED">Needs SCA Special Support</option>
                        </select>

                        <select
                          value={
                            clientTierMap[item.id] ||
                            resolveTierIdFromItem(item)
                          }
                          onChange={(e) =>
                            setClientTierMap((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs font-semibold text-[#263044]"
                        >
                          {CARE_TIER_OPTIONS.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.label}
                            </option>
                          ))}
                        </select>

                        {isSuperReviewer ? (
                          <select
                            value={clientAssignCgMap[item.id] ?? item.assignedCaregiverId ?? ""}
                            onChange={(e) =>
                              setClientAssignCgMap((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                            className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs font-semibold text-[#263044]"
                          >
                            <option value="">Assign Caregiver Later</option>
                            {caregiversList.map((cg) => {
                              const cgRank = cg.requestedRank || cg.rank || cg.tier;
                              const tierIdNow = clientTierMap[item.id] || resolveTierIdFromItem(item);
                              const ineligible =
                                tierIdNow === "TIER_5" && !isRankEligibleForTier5Surge(cgRank);
                              return (
                                <option key={cg.id} value={cg.uid || cg.id} disabled={ineligible}>
                                  {cg.fullName} ({getRankDefinition(cgRank).shortLabel})
                                  {ineligible ? " (Ineligible for Tier 5)" : ""}
                                </option>
                              );
                            })}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={clientNoteMap[item.id] ?? item.rnAssessmentNote ?? ""}
                            onChange={(e) =>
                              setClientNoteMap((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                            placeholder="Care assessment & external contact notes..."
                            className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs text-[#263044]"
                          />
                        )}

                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={processingId === item.id}
                          onClick={() => handleClientCareAssessment(item)}
                          className="h-10 px-4 rounded-xl text-xs font-semibold"
                        >
                          {processingId === item.id ? "Saving..." : "Save Care Assessment"}
                        </Button>
                      </div>

                      {isSuperReviewer && (
                        <input
                          type="text"
                          value={clientNoteMap[item.id] ?? item.rnAssessmentNote ?? ""}
                          onChange={(e) =>
                            setClientNoteMap((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          placeholder="Optional RN / Dispatch note for caregiver..."
                          className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs text-[#263044]"
                        />
                      )}
                    </div>
                  )}

                  {/* Branch Coordinator / HR Dispatch Controls */}
                  {(isCoordinatorReviewer || isHrReviewer) && (
                    <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#212E61]">
                        <ClipboardList size={15} />
                        <span>
                          {isHrReviewer
                            ? "HR Staff Routing & Caregiver Assignment (All Hubs)"
                            : `Branch Dispatch & Rotation Assignment (${branchId.toUpperCase()} Hub)`}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                        <select
                          value={clientAssignCgMap[item.id] ?? item.assignedCaregiverId ?? ""}
                          onChange={(e) =>
                            setClientAssignCgMap((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs font-semibold text-[#263044]"
                        >
                          <option value="">Assign Qualified Branch Caregiver...</option>
                          {caregiversList.map((cg) => {
                            const cgRank = cg.requestedRank || cg.rank || cg.tier;
                            const ineligible =
                              resolvedTierId === "TIER_5" && !isRankEligibleForTier5Surge(cgRank);
                            return (
                              <option key={cg.id} value={cg.uid || cg.id} disabled={ineligible}>
                                {cg.fullName} ({getRankDefinition(cgRank).shortLabel})
                                {ineligible ? " (Ineligible for Tier 5)" : ""}
                              </option>
                            );
                          })}
                        </select>
                        <input
                          type="text"
                          value={clientDispatchNoteMap[item.id] ?? item.branchDispatchNote ?? ""}
                          onChange={(e) =>
                            setClientDispatchNoteMap((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          placeholder="Travel window / Day-7 rotation relief plan..."
                          className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs text-[#263044]"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={processingId === item.id}
                          onClick={() => handleCoordinatorDispatchSave(item)}
                          className="h-10 px-4 rounded-xl text-xs font-semibold"
                        >
                          {processingId === item.id ? "Saving..." : "Save Branch Dispatch"}
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Super Admin & HR Pre-Activation Readiness Gate */}
                  {(isSuperReviewer || isHrReviewer) && (
                    <div className="p-3.5 rounded-xl bg-[#ECFDF5]/60 border border-[#A7F3D0] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-[#065F46]">
                          <ShieldCheck size={15} />
                          <span>Pre-Activation Readiness Gate &amp; 100% Advance Settlement</span>
                        </div>
                        <span className="text-xs font-medium text-[#667085]">
                          Standby / 24-Hr Surge unlocks only after 100% advance payment is PAID
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                        <select
                          value={clientPaymentMap[item.id] || paymentStatus}
                          onChange={(e) =>
                            setClientPaymentMap((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          className="h-10 px-3 rounded-xl border border-[#A7F3D0] bg-white text-xs font-semibold text-[#263044]"
                        >
                          <option value="UNPAID">Advance Settlement: UNPAID</option>
                          <option value="PAID">Advance Settlement: 100% PAID</option>
                           <option value="OVERDUE_SUSPENDED">Overdue: Suspended (3-Day Grace Max + 5%)</option>
                        </select>

                        <select
                          value={clientGateMap[item.id] || gateStatus}
                          onChange={(e) =>
                            setClientGateMap((prev) => ({
                              ...prev,
                              [item.id]: e.target.value as PreActivationStatus,
                            }))
                          }
                          className="h-10 px-3 rounded-xl border border-[#A7F3D0] bg-white text-xs font-semibold text-[#263044]"
                        >
                          <option value="PENDING_PRE_ACTIVATION">Pending Pre-Activation Gate</option>
                          <option value="READY_FOR_STANDBY">Ready for Standby (2 to 4 Hr Ready)</option>
                          <option value="ACTIVE_SURGE">Active 24-Hr Live-In Surge</option>
                        </select>

                        <Button
                          type="button"
                          size="sm"
                          disabled={processingId === item.id}
                          onClick={() => handlePreActivationGateSave(item)}
                          className="h-10 px-4 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold"
                        >
                          {processingId === item.id ? "Updating Gate..." : "Update Readiness Gate"}
                        </Button>
                      </div>
                    </div>
                  )}

                  {isExpanded && (
                    <div className="pt-4 border-t border-[#E6EAF0] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs sm:text-sm">
                      <div className="bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl p-4 space-y-1.5">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                          Home Location &amp; Access Protocol
                        </p>
                        <p>
                          <span className="text-[#667085]">State / LGA:</span>{" "}
                          <span className="font-semibold">{item.stateLga || "Not provided"}</span>
                        </p>
                        <p>
                          <span className="text-[#667085]">Address:</span>{" "}
                          <span className="font-semibold">{item.address}</span>
                        </p>
                        <p>
                          <span className="text-[#667085]">Landmark:</span>{" "}
                          <span className="font-semibold">{item.landmark || "Not provided"}</span>
                        </p>
                        <p>
                          <span className="text-[#667085]">Key / Entry Protocol:</span>{" "}
                          <span className="font-semibold">
                            {acc.method || acc.keyHolderName
                              ? `${acc.method || acc.keyHolderName} (${acc.keyHolderPhone || "No phone"})`
                              : "Pending setup"}
                          </span>
                        </p>
                        {acc.gateOrCompoundInstructions && (
                          <p className="text-xs text-[#667085]">
                            Entry Notes: {acc.gateOrCompoundInstructions}
                          </p>
                        )}
                      </div>

                      <div className="bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl p-4 space-y-1.5">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                          Contacts &amp; External Escalation
                        </p>
                        <p>
                          <span className="text-[#667085]">Primary NOK:</span>{" "}
                          <span className="font-semibold">
                            {item.contactName} ({item.contactRelationship || "Family"}) · {item.phone}
                          </span>
                        </p>
                        <p>
                          <span className="text-[#667085]">Secondary NOK:</span>{" "}
                          <span className="font-semibold">
                            {sec.name
                              ? `${sec.name} (${sec.relationship || "Family"}) · ${sec.phone || "No phone"}`
                              : "Not provided"}
                          </span>
                        </p>
                        <p>
                          <span className="text-[#667085]">Personal Nurse:</span>{" "}
                          <span className="font-semibold">
                            {ext.personalNurseName
                              ? `${ext.personalNurseName} (${ext.personalNursePhone || "N/A"})`
                              : "Not listed"}
                          </span>
                        </p>
                        <p>
                          <span className="text-[#667085]">Dietician:</span>{" "}
                          <span className="font-semibold">
                            {ext.dieticianName
                              ? `${ext.dieticianName} (${ext.dieticianPhone || "N/A"})`
                              : "Not listed"}
                          </span>
                        </p>
                        <p>
                          <span className="text-[#667085]">Preferred Hospital:</span>{" "}
                          <span className="font-semibold">
                            {ext.preferredHospital || ext.preferredHospitalName
                              ? `${ext.preferredHospital || ext.preferredHospitalName} (${ext.hospitalPhone || ext.preferredHospitalPhone || "N/A"})`
                              : "Not listed"}
                          </span>
                        </p>
                      </div>

                      <div className="bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl p-4 space-y-1.5">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                          Plan, Subsistence &amp; Notes
                        </p>
                        <p>
                          <span className="text-[#667085]">Care Block / Plan:</span>{" "}
                          <span className="font-semibold">
                            {TIER5_BLOCK_LABELS[item.episodeBlock || ""] || tierDef.shortName}
                          </span>
                        </p>
                        <p>
                          <span className="text-[#667085]">Move-In / Start Date:</span>{" "}
                          <span className="font-semibold">{item.moveInDate || item.startDate || "As soon as ready"}</span>
                        </p>
                        <p>
                          <span className="text-[#667085]">Private Resting Space:</span>{" "}
                          <span className="font-semibold">
                            {item.privateRestingSpaceConfirmed ? "Confirmed" : "Needs Confirmation"}
                          </span>
                        </p>
                        <p className="text-[#263044] leading-relaxed">
                          <span className="text-[#667085]">Home Notes:</span>{" "}
                          {item.homeNotes || "No extra home notes added."}
                        </p>
                        {item.careAssessment && (
                          <div className="pt-2 border-t border-[#E6EAF0] space-y-1 text-xs">
                            <p className="font-bold text-[#212E61]">Guided Care Assessment</p>
                            {item.careAssessment.livingSituationLabel && (
                              <p><span className="text-[#667085]">Living:</span> {item.careAssessment.livingSituationLabel}</p>
                            )}
                            {item.careAssessment.mobilityLevelLabel && (
                              <p><span className="text-[#667085]">Mobility:</span> {item.careAssessment.mobilityLevelLabel}</p>
                            )}
                            {item.careAssessment.flareUpFrequencyLabel && (
                              <p><span className="text-[#667085]">Urgent Support Need:</span> {item.careAssessment.flareUpFrequencyLabel}</p>
                            )}
                          </div>
                        )}
                        {item.approvedClientId && (
                          <p className="text-xs font-mono font-semibold text-[#065F46] pt-1">
                            Active Client ID: {item.approvedClientId}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* QUEUE 2: CAREERS STAFF & CAREGIVER APPLICATIONS */}
      {activeQueue === "CAREERS" && (
        <div className="space-y-4">
          {isSuperReviewer && unlinkedApprovedApps.length > 0 && (
            <div className="p-4 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 text-[#92400E]">
                <AlertTriangle size={16} className="shrink-0" />
                <span>
                  <strong>
                    {unlinkedApprovedApps.length} approved staff{" "}
                    {unlinkedApprovedApps.length === 1 ? "applicant is" : "applicants are"} missing from Users &amp; Roles.
                  </strong>{" "}
                  Sync now so they appear in Roles and can open their portal.
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                disabled={syncingAllApproved}
                onClick={handleSyncAllApprovedToUsers}
                className="h-9 px-3.5 rounded-lg bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-bold shrink-0"
              >
                {syncingAllApproved ? "Syncing..." : "Sync All to Users & Roles"}
              </Button>
            </div>
          )}

          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <input
              type="text"
              value={careerSearch}
              onChange={(e) => setCareerSearch(e.target.value)}
              placeholder="Search applicant by name, email, role, or hub..."
              className="w-full md:max-w-sm h-10 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs sm:text-sm text-[#263044] outline-none focus:border-[#212E61]"
            />
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "ALL", label: "All Roles" },
                  { id: "COORDINATOR", label: "Coordinators" },
                  { id: "RN", label: "RN Supervisors" },
                  { id: "HM", label: "Head Masters (HM)" },
                  { id: "CAREGIVER", label: "Caregivers" },
                ] as const
              ).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setCareerRoleFilter(r.id)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors",
                    careerRoleFilter === r.id
                      ? "bg-[#212E61] text-white"
                      : "bg-[#F1F5F9] text-[#667085] hover:text-[#263044]"
                  )}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <div className="p-14 text-center bg-white border border-dashed border-[#CBD5E1] rounded-2xl">
              <p className="text-sm font-semibold text-[#667085]">
                No staff or caregiver applications in this filter.
              </p>
            </div>
          ) : (
            filteredItems.map((app) => {
              const isExpanded = expandedId === app.id;
              const pending = isPendingStatus(app.status);
              const guarantorsList = Array.isArray(app.guarantors) ? app.guarantors : [];
              const isCaregiverApp =
                String(app.requestedRank || app.role || "").toUpperCase() !== "COORDINATOR" &&
                app.role !== "ADMIN";

              return (
                <div
                  key={app.id}
                  className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4 shadow-sm"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-[#212E61] text-white flex items-center justify-center font-bold text-base shrink-0">
                        {app.fullName?.[0] || "V"}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base sm:text-lg font-bold text-[#263044]">
                            {app.fullName}
                          </h3>
                          <span className="px-2.5 py-0.5 rounded-md bg-[#EEF6F6] text-[#212E61] border border-[#A3C7CF] text-xs font-semibold">
                            {app.rankLabel || app.requestedRank || app.role}
                          </span>
                          <span
                            className={cn(
                              "px-2.5 py-0.5 rounded-md border text-xs font-semibold",
                              pending
                                ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                                : app.status === "APPROVED"
                                ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                                : "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                            )}
                          >
                            {app.status}
                          </span>
                          <span
                            className={cn(
                              "px-2.5 py-0.5 rounded-md border text-xs font-semibold",
                              app.guarantorStatus === "VERIFIED"
                                ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                                : "bg-[#F7F8FA] text-[#667085] border-[#E6EAF0]"
                            )}
                          >
                            Guarantors: {app.guarantorStatus || "PENDING"}
                          </span>
                          {app.rnQualificationStatus && (
                            <span className="px-2.5 py-0.5 rounded-md border bg-[#EEF6F6] text-[#212E61] border-[#A3C7CF] text-xs font-semibold">
                              RN Review: {app.rnQualificationStatus}
                            </span>
                          )}
                        </div>
                        <p className="text-xs sm:text-sm text-[#667085] mt-1">
                          {app.email} · {app.phone || "No phone"} · Dispatched By:{" "}
                          <span className="font-semibold text-[#263044]">
                            {app.dispatchedBy || (app.branchId || "owerri").toUpperCase()}
                          </span>
                        </p>
                        {app.rnQualificationNote && (
                          <p className="text-xs text-[#212E61] mt-1 font-medium">
                            RN Note: {app.rnQualificationNote}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setExpandedId(isExpanded ? null : app.id)}
                        className="h-10 px-3.5 rounded-xl text-xs font-semibold gap-1.5"
                      >
                        {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                        {isExpanded ? "Hide Details" : "Inspect KYC"}
                      </Button>

                      {pending && isSuperReviewer && (
                        <>
                          <Button
                            type="button"
                            disabled={processingId === app.id}
                            onClick={() => handleReviewAction(app, "APPROVED", true)}
                            className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold gap-1.5"
                          >
                            <UserCheck size={15} /> Approve &amp; Verify All
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            disabled={processingId === app.id}
                            onClick={() => handleReviewAction(app, "APPROVED", false)}
                            className="h-10 px-3.5 rounded-xl text-xs font-semibold"
                          >
                            Approve (Guarantors Pending)
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            disabled={processingId === app.id}
                            onClick={() => handleReviewAction(app, "REJECTED", false)}
                            className="h-10 px-3.5 rounded-xl border-[#FECACA] text-[#991B1B] hover:bg-[#FEE2E2] text-xs font-semibold gap-1.5"
                          >
                            <UserX size={15} /> Reject
                          </Button>
                        </>
                      )}

                      {pending && !isSuperReviewer && (
                        <span className="px-3 py-2 rounded-xl bg-[#FEF3C7] text-[#92400E] text-xs font-semibold">
                          Super Admin Final Approval
                        </span>
                      )}

                      {(isSuperReviewer || isRnReviewer || isHrReviewer) &&
                        app.status === "APPROVED" &&
                        app.guarantorStatus !== "VERIFIED" && (
                          <Button
                            type="button"
                            disabled={processingId === app.id}
                            onClick={() => handleVerifyGuarantorsOnly(app)}
                            className="h-10 px-4 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold gap-1.5"
                          >
                            <ShieldCheck size={15} /> Verify Guarantors
                          </Button>
                        )}

                      {isSuperReviewer && app.status === "APPROVED" && (
                        isStaffUserSyncedForApp(app) ? (
                          <Link
                            to={`/admin/superadmin/access?email=${encodeURIComponent(
                              String(app.email || "").toLowerCase().trim()
                            )}`}
                            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] text-[#212E61] hover:bg-[#E1F0F0] text-xs font-semibold transition-colors"
                          >
                            <span>Users &amp; Roles</span>
                            <ArrowRight size={14} />
                          </Link>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            disabled={processingId === app.id}
                            onClick={() => handleSyncSingleApproved(app, false)}
                            className="h-10 px-3.5 rounded-xl border-[#FDE68A] bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A] text-xs font-semibold gap-1.5"
                          >
                            <UserCheck size={15} />
                            {processingId === app.id ? "Syncing..." : "Sync to Users & Roles"}
                          </Button>
                        )
                      )}

                      {isSuperReviewer &&
                        (confirmDeleteId === app.id ? (
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="danger"
                              disabled={processingId === app.id}
                              onClick={() => handleDeleteApp(app.id)}
                              className="h-10 px-3 rounded-xl text-xs font-semibold"
                            >
                              Confirm Delete
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => setConfirmDeleteId(null)}
                              className="h-10 px-3 rounded-xl text-xs font-semibold"
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => setConfirmDeleteId(app.id)}
                            className="h-10 w-10 p-0 rounded-xl text-[#667085] hover:text-[#991B1B] hover:bg-[#FEE2E2]"
                            aria-label="Delete application"
                          >
                            <Trash2 size={16} />
                          </Button>
                        ))}
                    </div>
                  </div>

                  {isRnReviewer && isCaregiverApp && (
                    <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex flex-col md:flex-row md:items-center gap-2.5">
                      <select
                        value={
                          rnQualStatusMap[app.id] ||
                          app.rnQualificationStatus ||
                          "RECOMMENDED"
                        }
                        onChange={(e) =>
                          setRnQualStatusMap((prev) => ({
                            ...prev,
                            [app.id]: e.target.value,
                          }))
                        }
                        className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs font-semibold text-[#263044]"
                      >
                        <option value="RECOMMENDED">Qualified for Care (Recommended)</option>
                        <option value="NEEDS_FOLLOWUP">Needs Credential Follow-Up</option>
                        <option value="NOT_QUALIFIED">Not Qualified</option>
                      </select>
                      <input
                        type="text"
                        value={rnQualNoteMap[app.id] ?? app.rnQualificationNote ?? ""}
                        onChange={(e) =>
                          setRnQualNoteMap((prev) => ({
                            ...prev,
                            [app.id]: e.target.value,
                          }))
                        }
                        placeholder="Care qualification note for Super Admin..."
                        className="flex-1 h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs text-[#263044]"
                      />
                      <Button
                        type="button"
                        size="sm"
                        disabled={processingId === app.id}
                        onClick={() => handleRnQualificationReview(app)}
                        className="h-10 px-4 rounded-xl text-xs font-semibold shrink-0"
                      >
                        {processingId === app.id ? "Saving..." : "Save Care Qualification"}
                      </Button>
                    </div>
                  )}

                  {isExpanded && (
                    <div className="pt-4 border-t border-[#E6EAF0] grid grid-cols-1 md:grid-cols-3 gap-4 text-xs sm:text-sm">
                      <div className="bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl p-4 space-y-1.5">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                          Personal &amp; Bank
                        </p>
                        <p>
                          <span className="text-[#667085]">State / LGA:</span>{" "}
                          <span className="font-semibold">{app.stateLga || "Not provided"}</span>
                        </p>
                        <p>
                          <span className="text-[#667085]">Address:</span>{" "}
                          <span className="font-semibold">{app.address || "Not provided"}</span>
                        </p>
                        <p>
                          <span className="text-[#667085]">Bank:</span>{" "}
                          <span className="font-semibold">
                            {app.bankInfo?.bankName || "N/A"} ·{" "}
                            {isCoordinatorReviewer
                              ? maskEnd4(app.bankInfo?.accountNumber)
                              : app.bankInfo?.accountNumber || "N/A"}
                          </span>
                        </p>
                        <p>
                          <span className="text-[#667085]">Account Name:</span>{" "}
                          <span className="font-semibold">{app.bankInfo?.accountName || "N/A"}</span>
                        </p>
                      </div>

                      <div className="bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl p-4 space-y-1.5">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                          Nigerian KYC &amp; Education
                        </p>
                        <p>
                          <span className="text-[#667085]">NIN:</span>{" "}
                          <span className="font-mono font-semibold">
                            {isCoordinatorReviewer ? maskEnd4(app.kyc?.nin) : app.kyc?.nin || "N/A"}
                          </span>
                        </p>
                        <p>
                          <span className="text-[#667085]">BVN (Masked):</span>{" "}
                          <span className="font-mono font-semibold">{app.kyc?.bvnMasked || "N/A"}</span>
                        </p>
                        <p>
                          <span className="text-[#667085]">O'Level:</span>{" "}
                          <span className="font-semibold">
                            {app.kyc?.oLevel?.body || "N/A"} ({app.kyc?.oLevel?.examNumber || "N/A"})
                          </span>
                        </p>
                        <p className="text-xs text-[#667085]">
                          {app.kyc?.oLevel?.gradesSummary || "No grades summary"}
                        </p>
                        <p>
                          <span className="text-[#667085]">JAMB:</span>{" "}
                          <span className="font-semibold">
                            {app.kyc?.jamb?.regNumber || "N/A"} · Score: {app.kyc?.jamb?.score || "N/A"}
                          </span>
                        </p>
                      </div>

                      <div className="bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl p-4 space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                          Guarantors ({guarantorsList.length})
                        </p>
                        {guarantorsList.length === 0 ? (
                          <p className="text-xs text-[#667085]">No guarantor details submitted.</p>
                        ) : (
                          guarantorsList.map((g: any, idx: number) => (
                            <div key={idx} className="text-xs border-b last:border-b-0 border-[#E6EAF0] pb-2 last:pb-0">
                              <p className="font-bold text-[#263044]">
                                {idx + 1}. {g.fullName} ({g.relationship})
                              </p>
                              <p className="text-[#667085]">
                                {g.phone} · {g.idType || "ID Pending"}
                              </p>
                              <p className="text-[#667085]">{g.address}</p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
