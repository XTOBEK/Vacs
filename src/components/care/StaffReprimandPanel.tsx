import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { Button } from "../ui/Button";
import { auth } from "../../lib/firebase";
import { cn } from "../../lib/utils";
import { formatWatDateTime } from "../../lib/nigeriaTime";
import { safeParseJson } from "../../lib/safeJson";

interface StaffReprimandPanelProps {
  user: any;
  targetStaffId?: string | null;
  mode?: "AUTO" | "STAFF" | "STUDENT" | "SELF";
}

interface ReprimandRecord {
  strikeId: string;
  staffId: string;
  staffUid: string;
  staffName: string;
  targetType?: "STAFF" | "STUDENT";
  strikeNumber: number;
  category: string;
  issuedByUid?: string;
  issuedByRole?: string;
  issuedByStaffId?: string;
  issuedByName?: string;
  reason?: string;
  timestampIso: string;
  timestampWat: string;
  acknowledgedAtIso?: string | null;
  acknowledgedAtWat?: string | null;
  status: string;
  revokedBy?: string | null;
  revokeReason?: string | null;
  revokedAtWat?: string | null;
  pendingLiftRequest?: boolean;
}

interface LiftRequestRecord {
  requestId: string;
  strikeId: string;
  targetId: string;
  targetName: string;
  targetType: string;
  issuerName: string;
  issuerRole: string;
  requestedByUid: string;
  requestedByName: string;
  requestedByRole: string;
  reason: string;
  status: "PENDING_SUPERADMIN" | "APPROVED" | "REJECTED";
  decisionByName?: string | null;
  decisionNote?: string | null;
  createdAtWat: string;
  decidedAtWat?: string | null;
}

interface AuditLogRecord {
  id: string;
  strikeId: string;
  targetId: string;
  targetType: string;
  action: string;
  actorName: string;
  actorRole: string;
  note: string;
  occurredAtWat: string;
}

const STAFF_CATEGORIES = [
  { value: "PERIMETER_BREACH", label: "Left client home area" },
  { value: "HEARTBEAT_ABANDONMENT", label: "Stopped sending check-in updates" },
  { value: "OVERDUE_BREAK", label: "Returned late from break" },
  { value: "FAKE_PROOF_UPLOAD", label: "Uploaded wrong or old photo" },
  { value: "LATE_ARRIVAL", label: "Arrived late or missed shift" },
  { value: "MISCONDUCT", label: "Conduct or care rule issue" },
];

const STUDENT_CATEGORIES = [
  { value: "LACK_OF_SERIOUSNESS", label: "Lack of seriousness after paying fees" },
  { value: "FOOLING_AROUND", label: "Disruptive behaviour or fooling around" },
  { value: "MISSED_PRACTICAL", label: "Missed scheduled practical class" },
  { value: "MISSED_EXAM", label: "Missed scheduled exam" },
  { value: "ATTENDANCE_ISSUE", label: "Repeated absence from training" },
  { value: "MISCONDUCT", label: "Academy rule violation" },
];

function formatCategoryLabel(cat: string): string {
  const match = [...STAFF_CATEGORIES, ...STUDENT_CATEGORIES].find((c) => c.value === cat);
  return match ? match.label : String(cat || "Policy warning").replace(/_/g, " ");
}

export default function StaffReprimandPanel({
  user,
  targetStaffId,
  mode = "AUTO",
}: StaffReprimandPanelProps) {
  const roleUpper = String(user?.role || "").toUpperCase().trim();
  const isSuper =
    user?.isSuper === true ||
    String(user?.email || "").toLowerCase().trim() === "princewill.iwuoha@gmail.com";
  const isHM = roleUpper === "HM" || roleUpper === "HEAD_MASTER";
  const isHR = roleUpper === "HR";
  const isRN = roleUpper === "RN";
  const isCoord = roleUpper === "ADMIN" && !isSuper;
  const isAdminViewer = mode !== "SELF" && (isSuper || isHM || isHR || isRN || isCoord);
  const effectiveRole = isSuper
    ? "SUPERADMIN"
    : isHM
    ? "HM"
    : isHR
    ? "HR"
    : isRN
    ? "RN"
    : isCoord
    ? "COORDINATOR"
    : roleUpper;

  const canIssueToStudents = isSuper || isHM;
  const canIssueToStaff = isSuper || isHR || isRN || isCoord;
  const defaultTargetType: "STAFF" | "STUDENT" =
    mode === "STUDENT" || (isHM && !canIssueToStaff) ? "STUDENT" : "STAFF";

  const [reprimands, setReprimands] = useState<ReprimandRecord[]>([]);
  const [liftRequests, setLiftRequests] = useState<LiftRequestRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState<"STRIKES" | "REQUESTS" | "AUDIT">("STRIKES");
  const [filterType, setFilterType] = useState<"ALL" | "STAFF" | "STUDENT">(
    mode === "STUDENT" ? "STUDENT" : mode === "STAFF" ? "STAFF" : "ALL"
  );

  const [showIssueModal, setShowIssueModal] = useState(false);
  const [issueTargetType, setIssueTargetType] = useState<"STAFF" | "STUDENT">(defaultTargetType);
  const [selectedTargetId, setSelectedTargetId] = useState(targetStaffId || "");
  const [selectedTargetName, setSelectedTargetName] = useState("");
  const [category, setCategory] = useState(
    defaultTargetType === "STUDENT" ? "LACK_OF_SERIOUSNESS" : "LATE_ARRIVAL"
  );
  const [reason, setReason] = useState("");

  const [liftTarget, setLiftTarget] = useState<{
    strike: ReprimandRecord;
    isSameIssuer: boolean;
  } | null>(null);
  const [liftReason, setLiftReason] = useState("");

  const [decisionTarget, setDecisionTarget] = useState<{
    request: LiftRequestRecord;
    decision: "APPROVE" | "REJECT";
  } | null>(null);
  const [decisionNote, setDecisionNote] = useState("");

  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const buildHeaders = useCallback(async () => {
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "x-vacs-role": effectiveRole,
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }, [effectiveRole]);

  const loadData = useCallback(async () => {
    setErrorMsg(null);
    try {
      const headers = await buildHeaders();
      const qs = new URLSearchParams();
      if (!isAdminViewer) qs.set("selfOnly", "1");
      if (targetStaffId) qs.set("targetId", targetStaffId);
      const res = await fetch(`/api/reprimands?${qs.toString()}`, {
        headers,
        cache: "no-store",
      });
      if (res.ok) {
        const data = await safeParseJson(res);
        setReprimands(Array.isArray(data.reprimands) ? data.reprimands : []);
        if (isAdminViewer) {
          setLiftRequests(Array.isArray(data.liftRequests) ? data.liftRequests : []);
          setAuditLogs(Array.isArray(data.auditLogs) ? data.auditLogs : []);
        }
      }
    } catch {
      setErrorMsg("Could not load strikes right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [buildHeaders, isAdminViewer, targetStaffId]);

  useEffect(() => {
    loadData();
    const timer = window.setInterval(loadData, 15000);
    return () => window.clearInterval(timer);
  }, [loadData]);

  const visibleReprimands = useMemo(() => {
    if (!isAdminViewer) {
      const myUid = String(user?.uid || user?.id || "").trim();
      const myStaffId = String(user?.staffId || user?.staff_id || user?.studentId || "").trim();
      return reprimands.filter(
        (r) =>
          (myUid && r.staffUid === myUid) ||
          (myStaffId && r.staffId === myStaffId)
      );
    }
    return reprimands.filter((r) => {
      if (filterType === "ALL") return true;
      return (r.targetType || "STAFF") === filterType;
    });
  }, [reprimands, isAdminViewer, filterType, user]);

  const activeCountForSelf = useMemo(() => {
    return visibleReprimands.filter((r) => r.status === "ACTIVE").length;
  }, [visibleReprimands]);

  const pendingLiftCount = useMemo(
    () => liftRequests.filter((q) => q.status === "PENDING_SUPERADMIN").length,
    [liftRequests]
  );

  const isSameIssuer = (r: ReprimandRecord): boolean => {
    const myUid = String(auth.currentUser?.uid || user?.uid || user?.id || "").trim();
    const myEmail = String(user?.email || "").toLowerCase().trim();
    if (r.issuedByUid && myUid && r.issuedByUid === myUid) return true;
    if (r.issuedByName && myEmail && r.issuedByName.toLowerCase().trim() === myEmail) return true;
    return false;
  };

  const handleIssueStrike = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTargetId.trim() || !reason.trim()) {
      setErrorMsg("Enter the Staff or Student ID and a clear reason.");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    setActionNotice(null);
    try {
      const headers = await buildHeaders();
      const res = await fetch("/api/reprimands/issue", {
        method: "POST",
        headers,
        body: JSON.stringify({
          staffId: selectedTargetId.trim(),
          targetName: selectedTargetName.trim() || undefined,
          targetType: issueTargetType,
          category,
          reason: reason.trim(),
          issuerRole: effectiveRole,
          issuerName: user?.fullName || user?.email || effectiveRole,
          issuerUid: auth.currentUser?.uid || user?.uid || user?.id || "",
          issuerStaffId: user?.staffId || user?.staff_id || "STAFF",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Could not issue strike.");
      setActionNotice(`Strike ${data.reprimand?.strikeNumber || ""}/3 recorded.`);
      setShowIssueModal(false);
      setReason("");
      setSelectedTargetId(targetStaffId || "");
      setSelectedTargetName("");
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not issue strike.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcknowledge = async (strikeId: string) => {
    try {
      const headers = await buildHeaders();
      const res = await fetch(`/api/reprimands/${encodeURIComponent(strikeId)}/acknowledge`, {
        method: "POST",
        headers,
      });
      if (res.ok) await loadData();
    } catch {
      // ignore
    }
  };

  const handleSubmitLiftOrRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liftTarget || liftReason.trim().length < 5) {
      setErrorMsg("Please write a short clear reason (at least 5 characters).");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    setActionNotice(null);
    try {
      const headers = await buildHeaders();
      const endpoint = liftTarget.isSameIssuer
        ? `/api/reprimands/${encodeURIComponent(liftTarget.strike.strikeId)}/revoke`
        : `/api/reprimands/${encodeURIComponent(liftTarget.strike.strikeId)}/request-lift`;

      const res = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({
          revokeReason: liftReason.trim(),
          reason: liftReason.trim(),
          actorName: user?.fullName || user?.email || effectiveRole,
          actorRole: effectiveRole,
          actorUid: auth.currentUser?.uid || user?.uid || user?.id || "",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Action could not be completed.");
      setActionNotice(
        liftTarget.isSameIssuer
          ? "Strike lifted and saved to the audit record."
          : "Lift request sent to Super Admin for review."
      );
      setLiftTarget(null);
      setLiftReason("");
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not process this request.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSuperAdminDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionTarget) return;
    setSubmitting(true);
    setErrorMsg(null);
    setActionNotice(null);
    try {
      const headers = await buildHeaders();
      const res = await fetch(
        `/api/reprimands/lift-requests/${encodeURIComponent(decisionTarget.request.requestId)}/decide`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            decision: decisionTarget.decision,
            decisionNote: decisionNote.trim() || `${decisionTarget.decision} by Super Admin`,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Could not save decision.");
      setActionNotice(
        decisionTarget.decision === "APPROVE"
          ? "Lift request approved. Strike removed and logged."
          : "Lift request rejected. Strike stays active."
      );
      setDecisionTarget(null);
      setDecisionNote("");
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not save decision.");
    } finally {
      setSubmitting(false);
    }
  };

  // STRICT PRIVACY VIEW FOR STAFF & STUDENTS — NEVER show who issued the strike
  if (!isAdminViewer) {
    const cappedCount = Math.min(3, activeCountForSelf);
    const toneClass =
      cappedCount >= 3
        ? "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
        : cappedCount > 0
        ? "bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]"
        : "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]";

    return (
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4 font-sans">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6EAF0] pb-3">
          <div>
            <h3 className="text-lg font-bold text-[#212E61]">My Standing &amp; Warnings</h3>
            <p className="text-xs text-[#667085] mt-0.5">
              VACS uses a 3-strike warning system to keep care and training standards high.
            </p>
          </div>
          <span className={cn("px-3.5 py-1.5 rounded-xl border text-xs font-extrabold tabular-nums", toneClass)}>
            {cappedCount}/3 Strikes
          </span>
        </div>

        <div className={cn("p-4 rounded-xl border text-xs leading-relaxed", toneClass)}>
          {cappedCount === 0 && (
            <p className="font-semibold">
              Good standing. You have no active warnings right now. Keep up the great work!
            </p>
          )}
          {cappedCount === 1 && (
            <p className="font-semibold">
              Warning 1 of 3: Please review VACS rules and improve right away. Reaching 3 strikes pauses your account.
            </p>
          )}
          {cappedCount === 2 && (
            <p className="font-semibold">
              Final warning (2 of 3): One more strike will pause your access pending management review.
            </p>
          )}
          {cappedCount >= 3 && (
            <p className="font-semibold">
              3 of 3 strikes reached. Your account is paused for review. Please contact VACS support if you need help.
            </p>
          )}
        </div>

        {visibleReprimands.length > 0 && (
          <div className="space-y-2.5">
            {visibleReprimands.map((r) => {
              const isLifted = r.status.startsWith("REVOKED") || r.status === "LIFTED";
              const isAcked = Boolean(r.acknowledgedAtIso);
              return (
                <div
                  key={r.strikeId}
                  className={cn(
                    "p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs",
                    isLifted
                      ? "bg-slate-50 border-slate-200 text-slate-500"
                      : "bg-[#FAFBFD] border-[#E6EAF0] text-[#263044]"
                  )}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 font-bold">
                      <span>Strike {r.strikeNumber} of 3</span>
                      <span className="text-[#667085] font-medium">
                        · {formatCategoryLabel(r.category)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#667085] tabular-nums">
                      Date: {r.timestampWat || formatWatDateTime(r.timestampIso)}
                    </p>
                    <p className="text-[11px] font-semibold">
                      Status: {isLifted ? "Lifted" : isAcked ? "Seen" : "Active Warning"}
                    </p>
                  </div>
                  {!isLifted && !isAcked && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleAcknowledge(r.strikeId)}
                      className="text-xs border-[#212E61] text-[#212E61] shrink-0"
                    >
                      Mark as Seen
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E6EAF0] pb-4">
        <div>
          <h3 className="text-lg font-bold text-[#212E61] tracking-tight">
            3-Strike Reprimand System
          </h3>
          <p className="text-xs text-[#667085] mt-0.5">
            Track warnings for staff and students. Staff and students never see who gave a strike.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="outline" onClick={loadData} className="gap-1.5 text-xs">
            <RefreshCw size={13} /> Refresh
          </Button>
          {(canIssueToStaff || canIssueToStudents) && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setIssueTargetType(defaultTargetType);
                setCategory(defaultTargetType === "STUDENT" ? "LACK_OF_SERIOUSNESS" : "LATE_ARRIVAL");
                setShowIssueModal(true);
              }}
              className="gap-1.5 bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-xs"
            >
              <ShieldAlert size={14} /> Give Strike
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-[#F7F8FA] p-1 rounded-xl border border-[#E6EAF0]">
          <button
            type="button"
            onClick={() => setActiveView("STRIKES")}
            className={cn(
              "px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer",
              activeView === "STRIKES" ? "bg-[#212E61] text-white" : "text-[#475569] hover:text-[#212E61]"
            )}
          >
            All Strikes ({visibleReprimands.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveView("REQUESTS")}
            className={cn(
              "px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1.5",
              activeView === "REQUESTS" ? "bg-[#212E61] text-white" : "text-[#475569] hover:text-[#212E61]"
            )}
          >
            Lift Requests
            {pendingLiftCount > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-[#CEA663] text-[#212E61] text-[10px] font-extrabold">
                {pendingLiftCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveView("AUDIT")}
            className={cn(
              "px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1",
              activeView === "AUDIT" ? "bg-[#212E61] text-white" : "text-[#475569] hover:text-[#212E61]"
            )}
          >
            <ClipboardList size={13} /> History
          </button>
        </div>

        {activeView === "STRIKES" && (
          <div className="flex items-center gap-1.5">
            {(["ALL", "STAFF", "STUDENT"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilterType(t)}
                className={cn(
                  "px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer",
                  filterType === t
                    ? "bg-[#EEF6F6] border-[#A3C7CF] text-[#212E61]"
                    : "bg-white border-[#E6EAF0] text-[#667085]"
                )}
              >
                {t === "ALL" ? "All" : t === "STAFF" ? "Staff" : "Students"}
              </button>
            ))}
          </div>
        )}
      </div>

      {actionNotice && (
        <div className="p-3.5 bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-xs font-semibold rounded-xl flex items-center gap-2">
          <CheckCircle2 size={16} />
          <span>{actionNotice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold rounded-xl flex items-center gap-2">
          <AlertTriangle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Strikes List */}
      {activeView === "STRIKES" && (
        <div className="space-y-3">
          {loading ? (
            <p className="py-10 text-center text-xs text-[#667085]">Loading strikes...</p>
          ) : visibleReprimands.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#667085] font-medium">
              No strikes recorded yet. Everyone is in good standing.
            </p>
          ) : (
            visibleReprimands.map((r) => {
              const isStrike3 = r.strikeNumber >= 3;
              const isLifted = r.status.startsWith("REVOKED") || r.status === "LIFTED";
              const sameIssuer = isSameIssuer(r);
              return (
                <div
                  key={r.strikeId}
                  className={cn(
                    "p-4 rounded-xl border flex flex-col md:flex-row md:items-center justify-between gap-4",
                    isLifted
                      ? "bg-slate-50 border-slate-200 text-slate-500"
                      : isStrike3
                      ? "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
                      : "bg-[#FEF3C7]/50 border-[#FDE68A] text-[#92400E]"
                  )}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                      <span className="px-2.5 py-0.5 rounded bg-[#212E61] text-[#CEA663] font-mono">
                        {r.staffId}
                      </span>
                      <span className="text-[#212E61]">{r.staffName}</span>
                      <span className="px-2 py-0.5 rounded bg-white/80 border border-current/20">
                        {r.targetType === "STUDENT" ? "Student" : "Staff"} · {r.strikeNumber}/3 Strikes
                      </span>
                      {r.pendingLiftRequest && !isLifted && (
                        <span className="px-2 py-0.5 rounded bg-[#DBEAFE] text-[#1E40AF] inline-flex items-center gap-1">
                          <Clock size={11} /> Lift Pending Super Admin
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-semibold">{formatCategoryLabel(r.category)}</p>
                    <p className="text-xs text-[#334155] break-words">{r.reason}</p>
                    <p className="text-[11px] opacity-85 tabular-nums">
                      <strong>Admin log:</strong> Issued by {r.issuedByName} ({r.issuedByRole}) ·{" "}
                      {r.timestampWat || formatWatDateTime(r.timestampIso)}
                    </p>
                    {isLifted && (
                      <p className="text-[11px] text-[#065F46] font-semibold">
                        Lifted by {r.revokedBy || "Authorized Admin"} · {r.revokeReason || "Cleared"}
                      </p>
                    )}
                  </div>

                  {!isLifted && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {sameIssuer ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setLiftTarget({ strike: r, isSameIssuer: true });
                            setLiftReason("");
                          }}
                          className="bg-white border-[#065F46] text-[#065F46] hover:bg-[#D1FAE5] text-xs gap-1"
                        >
                          <ShieldCheck size={13} /> Lift My Strike
                        </Button>
                      ) : isSuper ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setLiftTarget({ strike: r, isSameIssuer: true });
                            setLiftReason("");
                          }}
                          className="bg-white border-[#991B1B] text-[#991B1B] hover:bg-[#FEE2E2] text-xs gap-1"
                        >
                          <ShieldCheck size={13} /> Lift Strike (Super Admin)
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={Boolean(r.pendingLiftRequest)}
                          onClick={() => {
                            setLiftTarget({ strike: r, isSameIssuer: false });
                            setLiftReason("");
                          }}
                          className="bg-white border-[#212E61] text-[#212E61] hover:bg-[#EEF6F6] text-xs gap-1"
                        >
                          <Lock size={13} />
                          {r.pendingLiftRequest ? "Pending Super Admin" : "Ask to Lift"}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Lift Requests Queue (Pending Super Admin Approval) */}
      {activeView === "REQUESTS" && (
        <div className="space-y-3">
          {liftRequests.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#667085]">
              No lift requests right now.
            </p>
          ) : (
            liftRequests.map((req) => (
              <div
                key={req.requestId}
                className="p-4 rounded-xl border border-[#E6EAF0] bg-[#FAFBFD] flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 font-bold">
                    <span className="text-[#212E61]">{req.targetName}</span>
                    <span className="font-mono px-2 py-0.5 rounded bg-[#212E61] text-[#CEA663]">
                      {req.targetId}
                    </span>
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded font-bold",
                        req.status === "PENDING_SUPERADMIN"
                          ? "bg-[#FEF3C7] text-[#92400E]"
                          : req.status === "APPROVED"
                          ? "bg-[#D1FAE5] text-[#065F46]"
                          : "bg-[#FEE2E2] text-[#991B1B]"
                      )}
                    >
                      {req.status === "PENDING_SUPERADMIN"
                        ? "Pending Super Admin Approval"
                        : req.status}
                    </span>
                  </div>
                  <p className="text-[#334155]">
                    <strong>Original issuer:</strong> {req.issuerName} ({req.issuerRole}) ·{" "}
                    <strong>Requested by:</strong> {req.requestedByName} ({req.requestedByRole})
                  </p>
                  <p className="text-sm text-[#212E61] font-medium">Reason: {req.reason}</p>
                  <p className="text-[11px] text-[#667085] tabular-nums">
                    Requested: {req.createdAtWat}
                    {req.decisionNote ? ` · Decision: ${req.decisionNote}` : ""}
                  </p>
                </div>

                {isSuper && req.status === "PENDING_SUPERADMIN" && (
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setDecisionTarget({ request: req, decision: "APPROVE" });
                        setDecisionNote("");
                      }}
                      className="bg-[#065F46] hover:bg-[#047857] text-white text-xs gap-1"
                    >
                      <CheckCircle2 size={13} /> Approve Lift
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setDecisionTarget({ request: req, decision: "REJECT" });
                        setDecisionNote("");
                      }}
                      className="border-[#FECACA] text-[#991B1B] hover:bg-[#FEE2E2] text-xs gap-1"
                    >
                      <XCircle size={13} /> Reject
                    </Button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Audit History */}
      {activeView === "AUDIT" && (
        <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
          {auditLogs.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#667085]">No history logged yet.</p>
          ) : (
            auditLogs.map((log) => (
              <div
                key={log.id}
                className="p-3 rounded-xl border border-[#E6EAF0] bg-[#FAFBFD] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-0.5">
                  <p className="font-bold text-[#212E61]">
                    {log.action.replace(/_/g, " ")} · <span className="font-mono">{log.targetId}</span>
                  </p>
                  <p className="text-[#475569]">{log.note}</p>
                  <p className="text-[11px] text-[#667085]">
                    By {log.actorName} ({log.actorRole})
                  </p>
                </div>
                <span className="text-[11px] font-mono text-[#667085] shrink-0 tabular-nums">
                  {log.occurredAtWat}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Issue Strike Modal */}
      {showIssueModal && (
        <div className="fixed inset-0 bg-[#212E61]/70 backdrop-blur-xs z-[200] flex items-center justify-center p-4">
          <form
            onSubmit={handleIssueStrike}
            className="w-full max-w-lg bg-white rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#212E61]">Give a Strike</h3>
              <button
                type="button"
                onClick={() => setShowIssueModal(false)}
                className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 font-bold cursor-pointer"
              >
                ×
              </button>
            </div>

            {canIssueToStaff && canIssueToStudents && (
              <div>
                <label className="block text-xs font-bold text-[#212E61] mb-1">Who is this for?</label>
                <select
                  value={issueTargetType}
                  onChange={(e) => {
                    const next = e.target.value as "STAFF" | "STUDENT";
                    setIssueTargetType(next);
                    setCategory(next === "STUDENT" ? "LACK_OF_SERIOUSNESS" : "LATE_ARRIVAL");
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] text-sm font-semibold"
                >
                  <option value="STAFF">Staff / Caregiver</option>
                  <option value="STUDENT">Academy Student</option>
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#212E61] mb-1">
                  {issueTargetType === "STUDENT" ? "Student ID or Email" : "Staff ID or Email"}
                </label>
                <input
                  type="text"
                  required
                  value={selectedTargetId}
                  onChange={(e) => setSelectedTargetId(e.target.value)}
                  placeholder={issueTargetType === "STUDENT" ? "VACS-STD-2026-000001" : "VACS-EMP-2026-000001"}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#212E61] mb-1">
                  Full Name (optional)
                </label>
                <input
                  type="text"
                  value={selectedTargetName}
                  onChange={(e) => setSelectedTargetName(e.target.value)}
                  placeholder="Helps find record"
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#212E61] mb-1">Issue Type</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] text-sm font-semibold"
              >
                {(issueTargetType === "STUDENT" ? STUDENT_CATEGORIES : STAFF_CATEGORIES).map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#212E61] mb-1">
                What happened? (Admins only)
              </label>
              <textarea
                rows={3}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Write a clear short note for admin records..."
                className="w-full p-3 rounded-xl border border-[#E6EAF0] text-sm"
              />
            </div>

            <p className="text-[11px] text-[#475569] bg-[#F7F8FA] p-2.5 rounded-lg border border-[#E6EAF0]">
              Your name and role are saved privately for admins only. The staff member or student will only see their strike count.
            </p>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowIssueModal(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting} className="bg-[#991B1B] hover:bg-[#7F1D1D] text-white">
                {submitting ? "Saving..." : "Save Strike"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Lift / Request Lift Modal */}
      {liftTarget && (
        <div className="fixed inset-0 bg-[#212E61]/70 backdrop-blur-xs z-[200] flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitLiftOrRequest}
            className="w-full max-w-md bg-white rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-lg font-bold text-[#212E61]">
              {liftTarget.isSameIssuer ? "Lift This Strike" : "Ask Super Admin to Lift Strike"}
            </h3>
            <p className="text-xs text-[#475569]">
              {liftTarget.isSameIssuer
                ? `You are lifting Strike ${liftTarget.strike.strikeNumber}/3 for ${liftTarget.strike.staffName}. This will be saved in history.`
                : `Because another admin (${liftTarget.strike.issuedByRole}) gave this strike, you cannot remove it directly. Write a clear reason below to send a request to Super Admin.`}
            </p>
            <div>
              <label className="block text-xs font-bold text-[#212E61] mb-1">
                Required Reason
              </label>
              <textarea
                rows={3}
                required
                value={liftReason}
                onChange={(e) => setLiftReason(e.target.value)}
                placeholder="Explain why this strike should be removed..."
                className="w-full p-3 rounded-xl border border-[#E6EAF0] text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setLiftTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting} className="bg-[#212E61] text-white">
                {submitting
                  ? "Saving..."
                  : liftTarget.isSameIssuer
                  ? "Lift Strike Now"
                  : "Send Request"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Super Admin Lift Decision Modal */}
      {decisionTarget && (
        <div className="fixed inset-0 bg-[#212E61]/70 backdrop-blur-xs z-[200] flex items-center justify-center p-4">
          <form
            onSubmit={handleSuperAdminDecision}
            className="w-full max-w-md bg-white rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-lg font-bold text-[#212E61]">
              {decisionTarget.decision === "APPROVE"
                ? "Approve Lift Request"
                : "Reject Lift Request"}
            </h3>
            <p className="text-xs text-[#475569]">
              Target: <strong>{decisionTarget.request.targetName}</strong> ({decisionTarget.request.targetId}).
              <br />
              Requested by: {decisionTarget.request.requestedByName} ({decisionTarget.request.requestedByRole}).
            </p>
            <div>
              <label className="block text-xs font-bold text-[#212E61] mb-1">Decision Note</label>
              <textarea
                rows={3}
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                placeholder="Optional note saved in the history log..."
                className="w-full p-3 rounded-xl border border-[#E6EAF0] text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDecisionTarget(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className={
                  decisionTarget.decision === "APPROVE"
                    ? "bg-[#065F46] hover:bg-[#047857] text-white"
                    : "bg-[#991B1B] hover:bg-[#7F1D1D] text-white"
                }
              >
                {submitting ? "Saving..." : "Confirm Decision"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
