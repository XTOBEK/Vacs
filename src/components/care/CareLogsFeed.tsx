import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { collection, deleteDoc, doc, onSnapshot, updateDoc } from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import { formatWatDateTime, getWatNowIso } from "../../lib/nigeriaTime";
import {
  deriveRecordState,
  getAuthenticatedHeaders,
  isBeneficiaryUnderRnOversight,
  matchesStateJurisdiction,
} from "../../lib/rbac";
import { logAudit } from "../../lib/audit";
import type { ServiceReportStatus } from "../../lib/vacsTypes";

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

function normalizeReportStatus(log: any): ServiceReportStatus {
  const raw = String(log?.reportStatus || "").toUpperCase().trim();
  if (raw === "COORDINATOR_REVIEWED") return "COORDINATOR_REVIEWED";
  if (raw === "RN_APPROVED") return "RN_APPROVED";
  if (raw === "RETURNED_FOR_CORRECTION") return "RETURNED_FOR_CORRECTION";
  if (raw === "REJECTED") return "REJECTED";
  if (log?.rnReviewed === true) return "RN_APPROVED";
  return "SUBMITTED";
}

function getStatusBadgeProps(status: ServiceReportStatus) {
  switch (status) {
    case "RN_APPROVED":
      return {
        label: "RN Approved",
        classes: "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]",
      };
    case "COORDINATOR_REVIEWED":
      return {
        label: "Routed to RN",
        classes: "bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]",
      };
    case "RETURNED_FOR_CORRECTION":
      return {
        label: "Returned for Correction",
        classes: "bg-[#FFEDD5] text-[#9A3412] border-[#FED7AA]",
      };
    case "REJECTED":
      return {
        label: "Rejected",
        classes: "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]",
      };
    default:
      return {
        label: "Pending Review",
        classes: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
      };
  }
}

export default function CareLogsFeed({
  reviewerUser,
  viewerRole,
  maxItems = 25,
}: CareLogsFeedProps) {
  const effectiveRole: "CAREGIVER" | "COORDINATOR" | "RN" | "SUPERADMIN" =
    viewerRole ||
    (reviewerUser?.isSuper ||
    reviewerUser?.email?.toLowerCase?.() === "princewill.iwuoha@gmail.com"
      ? "SUPERADMIN"
      : reviewerUser?.role === "RN"
      ? "RN"
      : reviewerUser?.role === "ADMIN" || reviewerUser?.role === "COORDINATOR"
      ? "COORDINATOR"
      : "CAREGIVER");

  const isRnOrSuper = effectiveRole === "RN" || effectiveRole === "SUPERADMIN";
  const isCoordinator = effectiveRole === "COORDINATOR";
  const canDeleteLogs = effectiveRole === "SUPERADMIN";

  const [searchParams] = useSearchParams();
  const [logs, setLogs] = useState<any[]>([]);
  const [serverReviews, setServerReviews] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [showAllLogs, setShowAllLogs] = useState(false);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "PENDING" | "ROUTED" | "APPROVED" | "RETURNED"
  >("ALL");
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  useEffect(() => {
    const raw = String(searchParams.get("status") || "").toUpperCase().trim();
    if (!raw) return;
    if (raw === "APPROVED" || raw === "RN_APPROVED") setStatusFilter("APPROVED");
    else if (raw === "PENDING" || raw === "SUBMITTED") setStatusFilter("PENDING");
    else if (raw === "ROUTED" || raw === "COORDINATOR_REVIEWED") setStatusFilter("ROUTED");
    else if (raw === "RETURNED" || raw === "RETURNED_FOR_CORRECTION" || raw === "REJECTED") {
      setStatusFilter("RETURNED");
    } else if (raw === "ALL") {
      setStatusFilter("ALL");
    }
  }, [searchParams]);

  useEffect(() => {
    setLoadError(null);
    setLoading(true);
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
        setLoadError(err?.message || "Could not load service reports.");
        setLoading(false);
      }
    );

    if (isRnOrSuper || isCoordinator) {
      (async () => {
        try {
          const headers = await getAuthenticatedHeaders();
          const res = await fetch("/api/reports/service", { headers });
          if (res.ok) {
            const data = await res.json();
            const map: Record<string, any> = {};
            for (const r of data.reviews || []) {
              if (r.logId) map[r.logId] = r;
            }
            setServerReviews(map);
          }
        } catch {
          // fallback cleanly to Firestore snapshot fields
        }
      })();
    }

    return () => unsub();
  }, [isRnOrSuper, isCoordinator, retryTick]);

  const mergedLogs = useMemo(() => {
    return logs.map((log) => {
      const srv = serverReviews[log.id];
      if (!srv) return log;
      return {
        ...log,
        reportStatus: log.reportStatus || srv.reportStatus,
        coordinatorReviewedBy: log.coordinatorReviewedBy || srv.coordinatorReviewedBy,
        coordinatorReviewedAt: log.coordinatorReviewedAt || srv.coordinatorReviewedAt,
        coordinatorNote: log.coordinatorNote || srv.coordinatorNote,
        rnReviewedBy: log.rnReviewedBy || srv.rnReviewedBy,
        rnReviewedAt: log.rnReviewedAt || srv.rnReviewedAt,
        rnNote: log.rnNote || srv.rnNote,
        rnCorrectionNote: log.rnCorrectionNote || srv.correctionReason,
      };
    });
  }, [logs, serverReviews]);

  const scopedLogs = useMemo(() => {
    return mergedLogs.filter((log) => {
      if (isCoordinator) {
        return matchesStateJurisdiction(log, reviewerUser);
      }
      if (effectiveRole === "RN") {
        return isBeneficiaryUnderRnOversight(log, reviewerUser);
      }
      return true;
    });
  }, [mergedLogs, isCoordinator, effectiveRole, reviewerUser]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedLogs.filter((log) => {
      const st = normalizeReportStatus(log);
      if (statusFilter === "PENDING" && st !== "SUBMITTED" && st !== "COORDINATOR_REVIEWED") {
        return false;
      }
      if (statusFilter === "ROUTED" && st !== "COORDINATOR_REVIEWED") return false;
      if (statusFilter === "APPROVED" && st !== "RN_APPROVED") return false;
      if (
        statusFilter === "RETURNED" &&
        st !== "RETURNED_FOR_CORRECTION" &&
        st !== "REJECTED"
      ) {
        return false;
      }
      if (!q) return true;
      const hay = `${log.clientName || ""} ${log.caregiverName || ""} ${deriveRecordState(log)} ${log.notes || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [scopedLogs, statusFilter, search]);

  const handleCoordinatorRouteToRn = async (log: any) => {
    if (!isCoordinator && effectiveRole !== "SUPERADMIN") return;
    setUpdatingId(log.id);
    setFeedback(null);
    const note = (
      noteDrafts[log.id] ??
      log.coordinatorNote ??
      "Verified shift submission details in state; routed to RN Oversight for formal review."
    ).trim();
    const state = deriveRecordState(log) || "Imo State";
    const branchId = String(log.branchId || reviewerUser?.branchId || "owerri").toLowerCase();
    const reviewerName =
      reviewerUser?.fullName || auth.currentUser?.email || "State Coordinator";
    const nowIso = getWatNowIso();

    try {
      const headers = await getAuthenticatedHeaders();
      const res = await fetch(
        `/api/reports/service/${encodeURIComponent(log.id)}/coordinator-review`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            reportStatus: "COORDINATOR_REVIEWED",
            note,
            state,
            branchId,
          }),
        }
      );
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Could not route report to RN Oversight.");
      }

      await updateDoc(doc(db, "care_logs", log.id), {
        reportStatus: "COORDINATOR_REVIEWED",
        coordinatorReviewedBy: reviewerName,
        coordinatorReviewedAt: nowIso,
        coordinatorNote: note,
        state,
        branchId,
      }).catch(() => {});

      setServerReviews((prev) => ({
        ...prev,
        [log.id]: {
          ...(prev[log.id] || {}),
          logId: log.id,
          reportStatus: "COORDINATOR_REVIEWED",
          coordinatorReviewedBy: reviewerName,
          coordinatorReviewedAt: nowIso,
          coordinatorNote: note,
        },
      }));

      await logAudit(
        reviewerUser?.email || "coordinator",
        "SERVICE_REPORT_ROUTED_TO_RN",
        `Coordinator routed service report ${log.id} (${log.clientName || "Client"}) to RN Oversight.`,
        branchId
      );

      setFeedback({
        type: "ok",
        text: `Report for ${log.clientName || "client"} routed to RN Oversight.`,
      });
    } catch (err: any) {
      setFeedback({
        type: "err",
        text: err?.message || "Could not route service report.",
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleRnDecision = async (
    log: any,
    decision: "RN_APPROVED" | "RETURNED_FOR_CORRECTION" | "REJECTED"
  ) => {
    if (!isRnOrSuper) return;
    const draftNote = (noteDrafts[log.id] ?? log.rnNote ?? "").trim();
    if (
      (decision === "RETURNED_FOR_CORRECTION" || decision === "REJECTED") &&
      !draftNote
    ) {
      setFeedback({
        type: "err",
        text: "Please enter a clear non-medical review note explaining what needs correction before returning or rejecting a report.",
      });
      return;
    }

    setUpdatingId(log.id);
    setFeedback(null);
    const state = deriveRecordState(log) || "Imo State";
    const branchId = String(log.branchId || "owerri").toLowerCase();
    const reviewerName =
      reviewerUser?.fullName || auth.currentUser?.email || "RN Supervisor";
    const nowIso = getWatNowIso();

    try {
      const headers = await getAuthenticatedHeaders();
      const res = await fetch(
        `/api/reports/service/${encodeURIComponent(log.id)}/rn-decision`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            decision,
            rnNote: draftNote,
            correctionReason: decision === "RN_APPROVED" ? "" : draftNote,
            state,
            branchId,
          }),
        }
      );
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Could not record RN decision.");
      }

      await updateDoc(doc(db, "care_logs", log.id), {
        reportStatus: decision,
        rnReviewed: decision === "RN_APPROVED",
        rnReviewedBy: reviewerName,
        rnReviewedAt: nowIso,
        rnNote: draftNote,
        ...(decision !== "RN_APPROVED"
          ? { rnCorrectionNote: draftNote }
          : { rnCorrectionNote: "" }),
      }).catch(() => {});

      setServerReviews((prev) => ({
        ...prev,
        [log.id]: {
          ...(prev[log.id] || {}),
          logId: log.id,
          reportStatus: decision,
          rnReviewedBy: reviewerName,
          rnReviewedAt: nowIso,
          rnNote: draftNote,
          correctionReason: decision === "RN_APPROVED" ? "" : draftNote,
        },
      }));

      await logAudit(
        reviewerUser?.email || "rn-supervisor",
        `SERVICE_REPORT_${decision}`,
        `RN set service report ${log.id} (${log.clientName || "Client"}) to ${decision}.`,
        branchId
      );

      setFeedback({
        type: "ok",
        text:
          decision === "RN_APPROVED"
            ? `Service report for ${log.clientName || "client"} approved.`
            : decision === "RETURNED_FOR_CORRECTION"
            ? `Service report returned to caregiver/coordinator for correction.`
            : `Service report marked rejected and logged for audit.`,
      });
    } catch (err: any) {
      setFeedback({
        type: "err",
        text: err?.message || "RN decision update failed.",
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSaveRnNote = async (log: any, toggleFlag?: boolean) => {
    if (!isRnOrSuper) return;
    const draftText = (noteDrafts[log.id] ?? log.rnNote ?? "").trim();
    const nextFlag =
      typeof toggleFlag === "boolean" ? toggleFlag : Boolean(log.flaggedToRn);
    setUpdatingId(log.id);
    setFeedback(null);
    try {
      await updateDoc(doc(db, "care_logs", log.id), {
        rnNote: draftText,
        flaggedToRn: nextFlag,
        rnReviewedBy:
          reviewerUser?.fullName || auth.currentUser?.email || "RN Supervisor",
        rnReviewedAt: getWatNowIso(),
      });
      setFeedback({
        type: "ok",
        text:
          typeof toggleFlag === "boolean"
            ? nextFlag
              ? "Report flagged for RN follow-up."
              : "RN flag cleared."
            : "RN note saved.",
      });
    } catch (err: any) {
      setFeedback({
        type: "err",
        text: err?.message || "Could not update RN note.",
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const visibleLogs = showAllLogs ? filteredLogs : filteredLogs.slice(0, maxItems);

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleSelectAllVisible = () => {
    const visibleIds = filteredLogs.map((l) => l.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
    if (allSelected) {
      setSelectedIds(new Set());
      setConfirmBulkDelete(false);
    } else {
      setSelectedIds(new Set(visibleIds));
    }
  };

  const handleDeleteSingleLog = async (log: any) => {
    if (!canDeleteLogs) return;
    setDeletingId(log.id);
    setFeedback(null);
    try {
      await deleteDoc(doc(db, "care_logs", log.id));
      try {
        const headers = await getAuthenticatedHeaders();
        await fetch(`/api/reports/service/${encodeURIComponent(log.id)}`, {
          method: "DELETE",
          headers,
        });
      } catch {
        // Firestore deletion already succeeded
      }
      setServerReviews((prev) => {
        const copy = { ...prev };
        delete copy[log.id];
        return copy;
      });
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(log.id);
        return next;
      });
      setConfirmDeleteId(null);
      void logAudit(
        reviewerUser?.email || "superadmin",
        "CARE_LOG_DELETED",
        `Deleted care log ${log.id} (${log.clientName || "Client"})`,
        String(log.branchId || "owerri")
      ).catch(() => {});
      setFeedback({ type: "ok", text: `Deleted care log for ${log.clientName || "client"}.` });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Could not delete care log." });
    } finally {
      setDeletingId(null);
    }
  };

  const handleBulkDeleteLogs = async () => {
    if (!canDeleteLogs || selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    setBulkDeleting(true);
    setFeedback(null);
    let deletedCount = 0;
    try {
      for (const id of ids) {
        await deleteDoc(doc(db, "care_logs", id));
        deletedCount += 1;
      }
      try {
        const headers = await getAuthenticatedHeaders();
        await fetch("/api/reports/service/bulk-delete", {
          method: "POST",
          headers,
          body: JSON.stringify({ logIds: ids }),
        });
      } catch {
        // Firestore deletions already succeeded
      }
      setServerReviews((prev) => {
        const copy = { ...prev };
        for (const id of ids) delete copy[id];
        return copy;
      });
      setSelectedIds(new Set());
      setConfirmBulkDelete(false);
      void logAudit(
        reviewerUser?.email || "superadmin",
        "CARE_LOGS_BULK_DELETED",
        `Bulk-deleted ${deletedCount} care log(s).`,
        "global"
      ).catch(() => {});
      setFeedback({
        type: "ok",
        text: `Deleted ${deletedCount} care log${deletedCount === 1 ? "" : "s"}. Metrics updated live.`,
      });
    } catch (err: any) {
      setFeedback({
        type: "err",
        text:
          deletedCount > 0
            ? `Deleted ${deletedCount} log(s), then stopped: ${err?.message || "Unknown error"}`
            : err?.message || "Could not delete selected care logs.",
      });
    } finally {
      setBulkDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-sm font-medium text-[#667085] bg-white rounded-2xl border border-[#E6EAF0]">
        Loading shift logs &amp; service reports...
      </div>
    );
  }

  return (
    <section className="bg-white rounded-2xl border border-[#E6EAF0] overflow-hidden">
      <div className="p-4 sm:p-6 border-b border-[#E6EAF0] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#212E61]/10 text-[#212E61] flex items-center justify-center shrink-0">
              <Activity size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-bold text-[#263044] tracking-tight">
                Service Reports &amp; Wellness Readings Feed
              </h3>
              <p className="text-xs sm:text-sm text-[#667085]">
                {isCoordinator
                  ? "Review shift reports in your assigned state and route them to RN Oversight. Only RNs approve or reject service reports."
                  : isRnOrSuper
                  ? "Approve, return for correction, or reject submitted caregiver service reports within VACS non-medical scope."
                  : "Live caregiver wellness entries and daily care activity logs"}
              </p>
            </div>
          </div>
          <span className="px-3 py-1.5 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0] text-[#263044] text-xs font-semibold tabular-nums shrink-0">
            {filteredLogs.length} / {scopedLogs.length} Reports
          </span>
        </div>

        {(isRnOrSuper || isCoordinator) && (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "ALL", label: "All Reports" },
                  { id: "PENDING", label: "Pending RN" },
                  { id: "ROUTED", label: "Routed by Coordinator" },
                  { id: "APPROVED", label: "RN Approved" },
                  { id: "RETURNED", label: "Returned / Rejected" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={cn(
                    "px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors",
                    statusFilter === tab.id
                      ? "bg-[#212E61] text-white border-[#212E61]"
                      : "bg-[#F7F8FA] text-[#475569] border-[#E6EAF0] hover:text-[#212E61]"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search client, caregiver, or state..."
              className="h-9 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs text-[#263044] outline-none focus:border-[#212E61] w-full md:w-64"
            />
          </div>
        )}

        {canDeleteLogs && filteredLogs.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#F1F5F9]">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#263044] cursor-pointer">
              <input
                type="checkbox"
                checked={
                  filteredLogs.length > 0 &&
                  filteredLogs.every((l) => selectedIds.has(l.id))
                }
                onChange={handleToggleSelectAllVisible}
                className="w-4 h-4 accent-[#212E61] rounded"
              />
              <span>
                Select all filtered ({filteredLogs.length})
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              {selectedIds.size > 0 && !confirmBulkDelete && (
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  onClick={() => setConfirmBulkDelete(true)}
                  className="h-9 px-3.5 rounded-xl text-xs font-semibold gap-1.5"
                >
                  <Trash2 size={14} />
                  Delete Selected ({selectedIds.size})
                </Button>
              )}
              {confirmBulkDelete && (
                <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FEE2E2] border border-[#FECACA]">
                  <span className="text-xs font-semibold text-[#991B1B]">
                    Permanently delete {selectedIds.size} log{selectedIds.size === 1 ? "" : "s"}?
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    disabled={bulkDeleting}
                    onClick={handleBulkDeleteLogs}
                    className="h-8 px-3 rounded-lg text-xs font-semibold"
                  >
                    {bulkDeleting ? "Deleting..." : "Confirm Delete"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={bulkDeleting}
                    onClick={() => setConfirmBulkDelete(false)}
                    className="h-8 px-3 rounded-lg text-xs font-semibold bg-white"
                  >
                    Cancel
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}

        {feedback && (
          <div
            className={cn(
              "p-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3",
              feedback.type === "ok"
                ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
            )}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      {loadError && (
        <div className="mx-4 sm:mx-6 mt-4 p-3.5 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>Could not load live service reports: {loadError}</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setRetryTick((t) => t + 1)}
            className="h-8 px-3 rounded-lg text-xs font-semibold bg-white border-[#FECACA] text-[#991B1B] gap-1.5 shrink-0"
          >
            <RefreshCw size={13} /> Retry
          </Button>
        </div>
      )}

      {filteredLogs.length === 0 ? (
        <div className="p-10 text-center text-sm text-[#667085]">
          {loadError
            ? "Reports are unavailable right now. Please click Retry above."
            : "No service reports match your current role scope or filter."}
        </div>
      ) : (
        <div className="divide-y divide-[#E6EAF0]">
          {visibleLogs.map((log) => {
            const vitals = log.vitals || {};
            const hasOutOfRange =
              Array.isArray(log.outOfRangeFlags) &&
              log.outOfRangeFlags.length > 0;
            const timeStr = log.watTimestamp
              ? log.watTimestamp
              : log.timestamp
              ? formatWatDateTime(toMs(log.timestamp))
              : "Recent";
            const rStatus = normalizeReportStatus(log);
            const badge = getStatusBadgeProps(rStatus);
            const recordState = deriveRecordState(log);

            return (
              <div
                key={log.id}
                className={cn(
                  "p-4 sm:p-6 flex flex-col gap-4",
                  hasOutOfRange || log.flaggedToRn || rStatus === "RETURNED_FOR_CORRECTION"
                    ? "bg-[#FEF3C7]/25"
                    : "bg-white"
                )}
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-2.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {canDeleteLogs && (
                        <input
                          type="checkbox"
                          checked={selectedIds.has(log.id)}
                          onChange={() => toggleSelectId(log.id)}
                          aria-label={`Select log for ${log.clientName || "client"}`}
                          className="w-4 h-4 accent-[#212E61] rounded shrink-0 cursor-pointer"
                        />
                      )}
                      <span className="text-base font-bold text-[#263044]">
                        {log.clientName || "Client Visit"}
                      </span>
                      <span className="text-xs text-[#667085]" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-sm font-semibold text-[#212E61]">
                        {log.caregiverName || "Caregiver"}
                      </span>
                      {recordState && (
                        <span className="px-2 py-0.5 rounded-md bg-[#F7F8FA] border border-[#E6EAF0] text-[11px] font-semibold text-[#475569]">
                          {recordState}
                        </span>
                      )}
                      <span className="text-xs font-medium text-[#667085] tabular-nums">
                        {timeStr}
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border text-xs font-semibold",
                          badge.classes
                        )}
                      >
                        <CheckCircle2 size={12} /> {badge.label}
                      </span>
                      {(hasOutOfRange || log.flaggedToRn) && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-xs font-semibold">
                          <AlertTriangle size={12} /> Needs Attention
                        </span>
                      )}
                    </div>

                    {/* Wellness readings */}
                    <div className="flex flex-wrap gap-2 text-xs tabular-nums">
                      {vitals.temp != null && (
                        <span className="px-2.5 py-1 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0] font-medium text-[#263044]">
                          Temp: <strong>{vitals.temp} °C</strong>
                        </span>
                      )}
                      {vitals.hr != null && (
                        <span className="px-2.5 py-1 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0] font-medium text-[#263044]">
                          HR: <strong>{vitals.hr} bpm</strong>
                        </span>
                      )}
                      {vitals.glucose != null && (
                        <span className="px-2.5 py-1 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0] font-medium text-[#263044]">
                          Glucose: <strong>{vitals.glucose} mg/dL</strong>
                        </span>
                      )}
                      {(vitals.sys != null || vitals.dia != null) && (
                        <span className="px-2.5 py-1 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0] font-medium text-[#263044]">
                          BP:{" "}
                          <strong>
                            {vitals.sys ?? "--"}/{vitals.dia ?? "--"} mmHg
                          </strong>
                        </span>
                      )}
                      {vitals.o2 != null && (
                        <span className="px-2.5 py-1 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0] font-medium text-[#263044]">
                          SpO2: <strong>{vitals.o2}%</strong>
                        </span>
                      )}
                      {log.mood && (
                        <span className="px-2.5 py-1 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0] font-medium text-[#212E61]">
                          Mood: {log.mood} · Appetite: {log.appetite || "Good"}
                        </span>
                      )}
                    </div>

                    {hasOutOfRange && (
                      <p className="text-xs sm:text-sm font-semibold text-[#92400E] break-words">
                        Flagged: {log.outOfRangeFlags.join(" · ")}
                      </p>
                    )}

                    {Array.isArray(log.activities) && log.activities.length > 0 && (
                      <p className="text-xs sm:text-sm text-[#667085] break-words">
                        <span className="font-semibold text-[#263044]">
                          Activities:
                        </span>{" "}
                        {log.activities.join(", ")}
                      </p>
                    )}

                    {log.notes && (
                      <p className="text-sm text-[#667085] bg-[#F7F8FA] px-3.5 py-2.5 rounded-xl border border-[#E6EAF0] break-words">
                        &ldquo;{log.notes}&rdquo;
                      </p>
                    )}

                    {log.coordinatorNote && (
                      <p className="text-xs sm:text-sm text-[#0369A1] bg-[#E0F2FE]/60 px-3.5 py-2 rounded-xl border border-[#BAE6FD] font-medium break-words">
                        <strong>Coordinator Routing Note:</strong> {log.coordinatorNote}
                        {log.coordinatorReviewedBy ? ` (${log.coordinatorReviewedBy})` : ""}
                      </p>
                    )}

                    {(log.rnNote || log.rnCorrectionNote) && (
                      <p className="text-xs sm:text-sm text-[#212E61] bg-[#212E61]/5 px-3.5 py-2 rounded-xl border border-[#212E61]/20 font-medium break-words">
                        <strong>RN Oversight Note:</strong> {log.rnNote || log.rnCorrectionNote}
                        {log.rnReviewedBy ? ` — ${log.rnReviewedBy}` : ""}
                      </p>
                    )}

                    {log.proofPhotoUrl && (
                      <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                        <img
                          src={log.proofPhotoUrl}
                          alt={`${log.activityKey || "Activity"} live camera proof`}
                          className="w-full sm:w-36 h-24 object-cover rounded-lg border border-[#E6EAF0] shrink-0"
                        />
                        <div className="min-w-0 space-y-1">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#D1FAE5] text-[#065F46] border border-[#A7F3D0] text-xs font-semibold">
                            <Camera size={12} /> Live Camera Proof
                          </span>
                          <p className="text-xs font-semibold text-[#263044]">
                            {log.activityKey || "Daily Care Activity"} ·{" "}
                            <span className="font-mono tabular-nums">
                              {log.capturedAtWat || timeStr}
                            </span>
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Role-based Review Controls */}
                {isCoordinator &&
                  (rStatus === "SUBMITTED" || rStatus === "RETURNED_FOR_CORRECTION") && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#F1F5F9]">
                      <input
                        type="text"
                        value={noteDrafts[log.id] ?? log.coordinatorNote ?? ""}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({
                            ...prev,
                            [log.id]: e.target.value,
                          }))
                        }
                        placeholder="Add state coordinator routing note before sending to RN Oversight..."
                        className="flex-1 h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs text-[#263044]"
                      />
                      <Button
                        type="button"
                        size="sm"
                        disabled={updatingId === log.id}
                        onClick={() => handleCoordinatorRouteToRn(log)}
                        className="h-10 px-4 rounded-xl text-xs font-semibold bg-[#212E61] text-white gap-1.5 shrink-0"
                      >
                        <Send size={14} />
                        {updatingId === log.id ? "Routing..." : "Route to RN Oversight"}
                      </Button>
                    </div>
                  )}

                {isRnOrSuper && (
                  <div className="flex flex-col gap-2.5 pt-2 border-t border-[#F1F5F9]">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={noteDrafts[log.id] ?? log.rnNote ?? ""}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({
                            ...prev,
                            [log.id]: e.target.value,
                          }))
                        }
                        placeholder="RN non-medical oversight note or correction reason (required to return/reject)..."
                        className="flex-1 h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs text-[#263044]"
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

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="success"
                        disabled={updatingId === log.id || rStatus === "RN_APPROVED"}
                        onClick={() => handleRnDecision(log, "RN_APPROVED")}
                        className="h-9 px-3.5 rounded-xl text-xs font-semibold gap-1.5"
                      >
                        <ClipboardCheck size={14} />
                        {rStatus === "RN_APPROVED" ? "RN Approved" : "Approve Report"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={updatingId === log.id}
                        onClick={() =>
                          handleRnDecision(log, "RETURNED_FOR_CORRECTION")
                        }
                        className="h-9 px-3.5 rounded-xl text-xs font-semibold gap-1.5 border-[#F59E0B] text-[#92400E] hover:bg-[#FEF3C7]"
                      >
                        <RotateCcw size={14} />
                        Return for Correction
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        disabled={updatingId === log.id}
                        onClick={() => handleRnDecision(log, "REJECTED")}
                        className="h-9 px-3.5 rounded-xl text-xs font-semibold gap-1.5"
                      >
                        <XCircle size={14} />
                        Reject Report
                      </Button>
                      {canDeleteLogs && (
                        confirmDeleteId === log.id ? (
                          <div className="inline-flex items-center gap-1.5 ml-auto">
                            <span className="text-xs font-semibold text-[#991B1B]">Delete log?</span>
                            <Button
                              type="button"
                              size="sm"
                              variant="danger"
                              disabled={deletingId === log.id}
                              onClick={() => handleDeleteSingleLog(log)}
                              className="h-9 px-3 rounded-xl text-xs font-semibold"
                            >
                              {deletingId === log.id ? "Deleting..." : "Confirm"}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={deletingId === log.id}
                              onClick={() => setConfirmDeleteId(null)}
                              className="h-9 px-3 rounded-xl text-xs font-semibold"
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(log.id)}
                            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-[#FECACA] bg-white text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2] cursor-pointer ml-auto"
                          >
                            <Trash2 size={13} />
                            Delete
                          </button>
                        )
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {filteredLogs.length > maxItems && (
            <div className="p-4 text-center bg-[#F8FAFC]">
              <button
                type="button"
                onClick={() => setShowAllLogs((prev) => !prev)}
                className="text-xs font-semibold text-[#212E61] hover:underline cursor-pointer"
              >
                {showAllLogs
                  ? `Show first ${maxItems} reports`
                  : `Show all ${filteredLogs.length} reports`}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
