import React, { useEffect, useMemo, useState } from "react";
import { collection, onSnapshot, doc, setDoc } from "firebase/firestore";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  Clock,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Users,
  FileText,
  Download,
  RefreshCw,
  AlertTriangle,
  Building2,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { db } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import { useVacsData } from "../../context/VacsDataContext";
import {
  computeOperationalMetrics,
  isShiftAttendanceVerified,
  getVerifiedShiftHours,
} from "../../lib/operationalMetrics";
import {
  deriveRecordState,
  getAuthenticatedHeaders,
  getUserAssignedState,
  matchesStateJurisdiction,
  normalizeNigerianStateName,
  resolveCanonicalRole,
} from "../../lib/rbac";
import { formatNaira, StateOperationalReportRecord, CareObservationRecord } from "../../lib/vacsTypes";
import { formatWatDateTime } from "../../lib/nigeriaTime";
import { usePayrollShifts } from "../../lib/payrollStore";
import { useDispatchHubs } from "../../lib/nigeriaLocations";
import {
  DistributionBarList,
  KpiStatCard,
  ServiceComplianceDonut,
  StateServicePerformanceChart,
} from "./DashboardCharts";
import { logAudit } from "../../lib/audit";

/* ==========================================================================
   1. ATTENDANCE & VERIFIED HOURS MODULE (SUPER ADMIN & STATE COORDINATOR)
   ========================================================================== */
export function AttendanceVerificationView({
  user,
  isSuper = false,
  backPath = "/admin/superadmin",
  onAssignReplacement,
}: {
  user: any;
  isSuper?: boolean;
  backPath?: string;
  onAssignReplacement?: (shift: any) => void;
}) {
  const isGlobalScope = isSuper || String(user?.role || "").toUpperCase() === "HR";
  const assignedState = getUserAssignedState(user);
  const [shifts, setShifts] = useState<any[]>([]);
  const [geoCheckIns, setGeoCheckIns] = useState<any[]>([]);
  const [activeLocks, setActiveLocks] = useState<any[]>([]);
  const [filterTab, setFilterTab] = useState<"ALL" | "VERIFIED" | "MISSED" | "UNVERIFIED">("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    const unsubShifts = onSnapshot(
      collection(db, "shifts"),
      (snap) => {
        setShifts(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      () => setLoading(false)
    );
    const unsubGeo = onSnapshot(
      collection(db, "geo_checkins"),
      (snap) => {
        setGeoCheckIns(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );
    const unsubLocks = onSnapshot(
      collection(db, "activeShiftLocks"),
      (snap) => {
        setActiveLocks(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );
    return () => {
      unsubShifts();
      unsubGeo();
      unsubLocks();
    };
  }, []);

  const scopedShifts = useMemo(() => {
    return shifts
      .filter((s) => isGlobalScope || matchesStateJurisdiction(s, user))
      .sort((a, b) => Date.parse(b.startTime || b.updatedAt || "") - Date.parse(a.startTime || a.updatedAt || ""));
  }, [shifts, isGlobalScope, user]);

  const scopedGeo = useMemo(() => {
    return geoCheckIns
      .filter((g) => isGlobalScope || matchesStateJurisdiction(g, user))
      .sort((a, b) => Date.parse(b.createdAt || "") - Date.parse(a.createdAt || ""));
  }, [geoCheckIns, isGlobalScope, user]);

  const filteredShifts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedShifts.filter((s) => {
      const verified = isShiftAttendanceVerified(s);
      const st = String(s.status || "").toUpperCase();
      if (filterTab === "VERIFIED" && !verified) return false;
      if (filterTab === "MISSED" && st !== "MISSED" && st !== "NO_SHOW") return false;
      if (filterTab === "UNVERIFIED" && (verified || st === "CANCELLED")) return false;
      if (!q) return true;
      const hay = `${s.clientName || ""} ${s.caregiverName || ""} ${deriveRecordState(s)} ${s.status || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [scopedShifts, filterTab, search]);

  const summary = useMemo(() => {
    const verified = scopedShifts.filter((s) => isShiftAttendanceVerified(s));
    const hours = verified.reduce((acc, s) => acc + getVerifiedShiftHours(s), 0);
    const missed = scopedShifts.filter((s) => {
      const st = String(s.status || "").toUpperCase();
      return st === "MISSED" || st === "NO_SHOW";
    }).length;
    return {
      total: scopedShifts.length,
      verifiedCount: verified.length,
      verifiedHours: Math.round(hours * 10) / 10,
      missed,
      activeCheckIns: activeLocks.filter((l) => l.shiftStatus === "ACTIVE" || l.shiftStatus === "HANDOVER_PENDING").length,
    };
  }, [scopedShifts, activeLocks]);

  const handleMarkMissedFollowUp = async (shift: any) => {
    setFeedback(null);
    try {
      await setDoc(
        doc(db, "shifts", shift.id),
        {
          missedFollowUpNote: `Follow-up initiated by ${user?.fullName || user?.email || "Supervisor"} at ${formatWatDateTime(new Date().toISOString())}`,
          followUpStatus: "COORDINATOR_FOLLOWING_UP",
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      await logAudit(
        user?.email || "supervisor",
        "MISSED_VISIT_FOLLOW_UP",
        `Logged attendance follow-up for ${shift.clientName || shift.clientId} (${deriveRecordState(shift)}).`,
        shift.branchId || "owerri"
      );
      setFeedback({ type: "ok", text: `Follow-up recorded for ${shift.clientName || shift.id}.` });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Could not record follow-up." });
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-[26px] font-bold text-[#212E61] tracking-tight">
            Attendance &amp; Verified Service Hours
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            {isGlobalScope
              ? "Organization-wide check-in/out records. Scheduled visits count as completed only after verified attendance."
              : `Check-in/out verification and missed-visit follow-up strictly for ${assignedState}.`}
          </p>
        </div>
        <Link
          to={backPath}
          className="text-xs font-semibold text-[#212E61] hover:underline self-start sm:self-auto"
        >
          Back to Overview
        </Link>
      </div>

      {feedback && (
        <div
          className={cn(
            "p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between",
            feedback.type === "ok"
              ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline ml-3 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiStatCard label="Verified Completed Visits" value={summary.verifiedCount} subtext="Attendance verified" icon={CheckCircle2} tone="mint" />
        <KpiStatCard label="Verified Service Hours" value={`${summary.verifiedHours} hrs`} subtext="Source of truth for billing & pay" icon={Clock} tone="navy" />
        <KpiStatCard label="Active Check-Ins Now" value={summary.activeCheckIns} subtext="Live GPS lock sessions" icon={MapPin} tone="teal" />
        <KpiStatCard label="Missed Visits" value={summary.missed} subtext="Requires follow-up" icon={AlertTriangle} tone="rose" />
      </div>

      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(["ALL", "VERIFIED", "UNVERIFIED", "MISSED"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterTab(tab)}
                className={cn(
                  "px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors",
                  filterTab === tab
                    ? "bg-[#212E61] text-white border-[#212E61]"
                    : "bg-[#F7F8FA] text-[#475569] border-[#E6EAF0] hover:text-[#212E61]"
                )}
              >
                {tab === "ALL"
                  ? "All Visits"
                  : tab === "VERIFIED"
                  ? "Attendance Verified"
                  : tab === "UNVERIFIED"
                  ? "Scheduled / Pending Check-Out"
                  : "Missed Visits"}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by client, caregiver, or state..."
            className="h-10 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-xs font-medium text-[#263044] outline-none focus:border-[#212E61] w-full md:w-72"
          />
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-[#667085]">Loading attendance records...</div>
        ) : filteredShifts.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#667085]">
            No shift attendance records match this filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E6EAF0] bg-[#F7F8FA] text-xs font-semibold uppercase tracking-wider text-[#667085]">
                  <th className="p-3.5">Care Recipient</th>
                  <th className="p-3.5">Caregiver</th>
                  <th className="p-3.5">State</th>
                  <th className="p-3.5">Attendance Status</th>
                  <th className="p-3.5">Verified Hours</th>
                  <th className="p-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0]">
                {filteredShifts.slice(0, 40).map((s) => {
                  const verified = isShiftAttendanceVerified(s);
                  const hrs = getVerifiedShiftHours(s);
                  const st = String(s.status || "SCHEDULED").toUpperCase();
                  return (
                    <tr key={s.id} className="hover:bg-[#F7F8FA]">
                      <td className="p-3.5 font-semibold text-[#212E61]">
                        {s.clientName || s.clientId}
                        <p className="text-[11px] text-[#667085] font-normal">
                          {s.startTime ? formatWatDateTime(s.startTime) : "Scheduled shift"}
                        </p>
                      </td>
                      <td className="p-3.5 text-[#263044]">{s.caregiverName || s.caregiverId || "Unassigned"}</td>
                      <td className="p-3.5 text-xs text-[#667085]">{deriveRecordState(s)}</td>
                      <td className="p-3.5">
                        <span
                          className={cn(
                            "px-2.5 py-1 rounded-md text-xs font-semibold border",
                            verified
                              ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                              : st === "MISSED" || st === "NO_SHOW"
                              ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                              : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                          )}
                        >
                          {verified ? "Verified Completed" : st}
                        </span>
                      </td>
                      <td className="p-3.5 font-mono text-xs font-bold text-[#212E61] tabular-nums">
                        {verified ? `${hrs} hrs` : "0 hrs (Unverified)"}
                      </td>
                      <td className="p-3.5 text-right">
                        {!verified && (st === "MISSED" || st === "NO_SHOW" || st === "SCHEDULED") && (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleMarkMissedFollowUp(s)}
                              className="px-2.5 py-1.5 rounded-lg border border-[#E6EAF0] bg-white hover:bg-[#EEF6F6] text-xs font-semibold text-[#212E61] cursor-pointer"
                            >
                              Log Follow-Up
                            </button>
                            {onAssignReplacement && (
                              <button
                                type="button"
                                onClick={() => onAssignReplacement(s)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#212E61] text-white text-xs font-semibold hover:bg-[#1A2550] cursor-pointer"
                              >
                                Replace Caregiver
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent GPS Check-Ins */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5 space-y-3">
        <h3 className="text-base font-bold text-[#212E61]">Recent Arrival GPS Check-Ins</h3>
        {scopedGeo.length === 0 ? (
          <p className="text-xs text-[#667085] py-4">No GPS geo check-ins logged yet for this scope.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {scopedGeo.slice(0, 9).map((g) => (
              <div key={g.id} className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#212E61] truncate">{g.caregiverName || g.caregiverId}</span>
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded text-[10px] font-bold border",
                      g.withinFence
                        ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                        : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                    )}
                  >
                    {g.withinFence ? "Within Zone" : "Override"}
                  </span>
                </div>
                <p className="text-xs text-[#475569] truncate">Client: {g.clientName || g.clientId}</p>
                <p className="text-[11px] text-[#667085]">{g.watTimestamp || formatWatDateTime(g.createdAt)}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==========================================================================
   2. SUPER ADMIN: STATE COORDINATORS & STATE REPORTS VIEW
   ========================================================================== */
export function SuperAdminCoordinatorsView({ user }: { user: any }) {
  const dispatchHubs = useDispatchHubs();
  const [directoryUsers, setDirectoryUsers] = useState<any[]>([]);
  const [stateReports, setStateReports] = useState<StateOperationalReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const loadReports = async () => {
    try {
      const headers = await getAuthenticatedHeaders();
      const res = await fetch("/api/coordinator/state-reports", { headers });
      if (res.ok) {
        const d = await res.json();
        if (Array.isArray(d.reports)) setStateReports(d.reports);
      }
    } catch {
      // fallback via Firestore listener below
    }
  };

  useEffect(() => {
    loadReports();
    const unsubUsers = onSnapshot(
      collection(db, "users"),
      (snap) => {
        setDirectoryUsers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      () => setLoading(false)
    );
    const unsubReports = onSnapshot(
      collection(db, "state_reports"),
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as StateOperationalReportRecord[];
        if (rows.length > 0) {
          setStateReports((prev) => {
            const byId = new Map<string, StateOperationalReportRecord>();
            for (const p of prev) byId.set(p.id, p);
            for (const r of rows) byId.set(r.id, { ...(byId.get(r.id) || {}), ...r });
            return Array.from(byId.values()).sort((a, b) =>
              String(b.createdAtIso || "").localeCompare(String(a.createdAtIso || ""))
            );
          });
        }
      },
      () => {}
    );
    return () => {
      unsubUsers();
      unsubReports();
    };
  }, []);

  const coordinators = useMemo(
    () => directoryUsers.filter((u) => resolveCanonicalRole(u) === "STATE_COORDINATOR"),
    [directoryUsers]
  );

  const handleAssignCoordinatorHub = async (coord: any, nextBranchId: string) => {
    const hub = dispatchHubs.find((h) => h.id === nextBranchId);
    const nextState =
      nextBranchId === "global"
        ? "All States (National)"
        : normalizeNigerianStateName(hub?.label) ||
          normalizeNigerianStateName(nextBranchId) ||
          "Imo State";
    setSavingId(coord.id);
    setFeedback(null);
    try {
      const headers = await getAuthenticatedHeaders();
      await fetch(`/api/superadmin/users/${encodeURIComponent(coord.id)}/access`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          email: coord.email,
          role: "ADMIN",
          branchId: nextBranchId,
          assignedState: nextState,
          subRole: "STATE_COORDINATOR",
        }),
      });
      await setDoc(
        doc(db, "users", coord.id),
        {
          branchId: nextBranchId,
          assignedState: nextState,
          assignedStates: [nextState],
          subRole: "STATE_COORDINATOR",
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      await logAudit(
        user?.email || "superadmin",
        "COORDINATOR_STATE_ASSIGNED",
        `Assigned ${coord.fullName || coord.email} to ${nextState} (${nextBranchId}).`,
        nextBranchId
      );
      setFeedback({ type: "ok", text: `${coord.fullName || coord.email} assigned to ${nextState}.` });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Could not reassign state." });
    } finally {
      setSavingId(null);
    }
  };

  const handleAcknowledgeReport = async (report: StateOperationalReportRecord) => {
    setSavingId(report.id);
    setFeedback(null);
    try {
      const headers = await getAuthenticatedHeaders();
      const res = await fetch(`/api/coordinator/state-reports/${encodeURIComponent(report.id)}/acknowledge`, {
        method: "PATCH",
        headers,
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Could not acknowledge report.");
      }
      setStateReports((prev) =>
        prev.map((r) => (r.id === report.id ? { ...r, status: "ACKNOWLEDGED", acknowledgedBy: user?.email } : r))
      );
      setFeedback({ type: "ok", text: `Acknowledged ${report.state} operational report (${report.periodLabel}).` });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Acknowledgement failed." });
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-[26px] font-bold text-[#212E61] tracking-tight">
            State Coordinators &amp; Operational Reports
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Assign State Coordinators to specific Nigerian states/hubs and review submitted weekly or monthly state reports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link to="/admin/superadmin/access?tab=users&action=add&role=ADMIN">
            <Button className="h-10 px-4 rounded-xl text-xs font-semibold gap-1.5 bg-[#212E61] text-white">
              <UserPlus size={14} />
              Add Coordinator
            </Button>
          </Link>
          <Link to="/admin/superadmin/access?tab=users">
            <Button variant="outline" className="h-10 px-4 rounded-xl text-xs font-semibold">
              Manage Accounts &amp; Roles
            </Button>
          </Link>
        </div>
      </div>

      {feedback && (
        <div
          className={cn(
            "p-3.5 rounded-xl border text-xs font-semibold",
            feedback.type === "ok"
              ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          {feedback.text}
        </div>
      )}

      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-[#212E61]">Active State Coordinators ({coordinators.length})</h3>
          <span className="text-xs text-[#667085]">Each coordinator only sees their assigned state</span>
        </div>

        {loading ? (
          <p className="text-sm text-[#667085] py-8 text-center">Loading coordinator roster...</p>
        ) : coordinators.length === 0 ? (
          <p className="text-sm text-[#667085] py-8 text-center">
            No State Coordinators found yet. Create or promote one under Roles &amp; Permissions.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {coordinators.map((coord) => (
              <div key={coord.id} className="p-4 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#212E61] truncate">{coord.fullName || coord.full_name || coord.email}</p>
                    <p className="text-xs text-[#667085] truncate">{coord.email}</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-md bg-[#EEF6F6] border border-[#A3C7CF] text-[#212E61] text-xs font-bold shrink-0">
                    {getUserAssignedState(coord)}
                  </span>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#667085] mb-1">
                    Assigned State / Dispatch Hub
                  </label>
                  <select
                    disabled={savingId === coord.id}
                    value={String(coord.branchId || "owerri").toLowerCase()}
                    onChange={(e) => handleAssignCoordinatorHub(coord, e.target.value)}
                    className="w-full h-10 px-3 bg-white border border-[#E6EAF0] rounded-xl text-xs font-semibold text-[#212E61]"
                  >
                    {coord.branchId &&
                      String(coord.branchId).toLowerCase() !== "global" &&
                      !dispatchHubs.some((h) => h.id === String(coord.branchId).toLowerCase()) && (
                        <option value={String(coord.branchId).toLowerCase()}>
                          {String(coord.branchId)}
                        </option>
                      )}
                    <option value="global">All Hubs / National Oversight (Global)</option>
                    {dispatchHubs.map((hub) => (
                      <option key={hub.id} value={hub.id}>
                        {normalizeNigerianStateName(hub.label) || normalizeNigerianStateName(hub.id) || hub.region} ({hub.label})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
        <h3 className="text-base font-bold text-[#212E61]">
          Submitted State Operational Reports ({stateReports.length})
        </h3>
        {stateReports.length === 0 ? (
          <p className="text-sm text-[#667085] py-8 text-center">
            No weekly or monthly state operational reports submitted yet.
          </p>
        ) : (
          <div className="space-y-3">
            {stateReports.map((r) => (
              <div key={r.id} className="p-4 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-sm font-bold text-[#212E61]">
                      {r.state} · {r.reportPeriodType} ({r.periodLabel})
                    </span>
                    <p className="text-xs text-[#667085]">
                      Submitted by {r.coordinatorName} · {formatWatDateTime(r.createdAtIso)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "px-2.5 py-1 rounded-md text-xs font-semibold border",
                        r.status === "ACKNOWLEDGED"
                          ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                          : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                      )}
                    >
                      {r.status === "ACKNOWLEDGED" ? "Acknowledged" : "Submitted"}
                    </span>
                    {r.status !== "ACKNOWLEDGED" && (
                      <Button
                        type="button"
                        disabled={savingId === r.id}
                        onClick={() => handleAcknowledgeReport(r)}
                        className="h-9 px-3 rounded-lg text-xs font-semibold"
                      >
                        Acknowledge
                      </Button>
                    )}
                  </div>
                </div>
                <p className="text-sm text-[#263044]">{r.summary}</p>
                <div className="flex flex-wrap gap-4 text-xs font-semibold text-[#475569] pt-1">
                  <span>Clients: {r.totalClients}</span>
                  <span>Completed Visits: {r.completedVisits}/{r.scheduledVisits}</span>
                  <span>Verified Hours: {r.verifiedServiceHours} hrs</span>
                  <span>Open Incidents: {r.openIncidents}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==========================================================================
   3. SUPER ADMIN: RN OVERSIGHT MONITOR & ASSIGNMENT VIEW
   ========================================================================== */
export function SuperAdminRnOversightView({ user }: { user: any }) {
  const [directoryUsers, setDirectoryUsers] = useState<any[]>([]);
  const [observations, setObservations] = useState<CareObservationRecord[]>([]);
  const [careLogs, setCareLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    const loadObs = async () => {
      try {
        const headers = await getAuthenticatedHeaders();
        const res = await fetch("/api/rn/observations", { headers });
        if (res.ok) {
          const d = await res.json();
          if (Array.isArray(d.observations)) setObservations(d.observations);
        }
      } catch {
        // fallback below
      }
    };
    loadObs();

    const unsubUsers = onSnapshot(
      collection(db, "users"),
      (snap) => {
        setDirectoryUsers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      () => setLoading(false)
    );
    const unsubObs = onSnapshot(
      collection(db, "care_observations"),
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as CareObservationRecord[];
        if (rows.length > 0) setObservations(rows);
      },
      () => {}
    );
    const unsubLogs = onSnapshot(
      collection(db, "care_logs"),
      (snap) => setCareLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    return () => {
      unsubUsers();
      unsubObs();
      unsubLogs();
    };
  }, []);

  const rns = useMemo(() => directoryUsers.filter((u) => resolveCanonicalRole(u) === "RN"), [directoryUsers]);
  const dispatchHubs = useDispatchHubs();

  const handleAssignRnState = async (rn: any, nextBranchId: string) => {
    const hub = dispatchHubs.find((h) => h.id === nextBranchId);
    const nextState =
      nextBranchId === "global"
        ? "ALL"
        : normalizeNigerianStateName(hub?.label) ||
          normalizeNigerianStateName(nextBranchId) ||
          "Imo State";
    setSavingId(rn.id);
    try {
      const headers = await getAuthenticatedHeaders();
      await fetch(`/api/superadmin/users/${encodeURIComponent(rn.id)}/access`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          email: rn.email,
          role: "RN",
          branchId: nextBranchId,
          assignedState: nextState,
          subRole: "RN",
        }),
      });
      await setDoc(
        doc(db, "users", rn.id),
        { branchId: nextBranchId, assignedState: nextState, updatedAt: new Date().toISOString() },
        { merge: true }
      );
      await logAudit(
        user?.email || "superadmin",
        "RN_ASSIGNMENT_UPDATED",
        `Assigned RN ${rn.fullName || rn.email} primary focus to ${nextState}.`,
        nextBranchId
      );
      setFeedback({ type: "ok", text: `Updated ${rn.fullName || rn.email} oversight focus to ${nextState}.` });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Could not update RN assignment." });
    } finally {
      setSavingId(null);
    }
  };

  const pendingReportsCount = careLogs.filter((l) => !l.rnReviewed && l.reportStatus !== "RN_APPROVED").length;

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-[26px] font-bold text-[#212E61] tracking-tight">
            RN Oversight &amp; Care Quality Governance
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Supervise Registered Nurses, monitor care report reviews, and track non-medical care observations.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link to="/admin/superadmin/access?tab=users&action=add&role=RN">
            <Button className="h-10 px-4 rounded-xl text-xs font-semibold gap-1.5 bg-[#212E61] text-white">
              <UserPlus size={14} />
              Add RN
            </Button>
          </Link>
          <Link to="/admin/superadmin/care-log">
            <Button variant="outline" className="h-10 px-4 rounded-xl text-xs font-semibold">
              Open Service Reports
            </Button>
          </Link>
        </div>
      </div>

      {feedback && (
        <div
          className={cn(
            "p-3.5 rounded-xl border text-xs font-semibold",
            feedback.type === "ok"
              ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiStatCard label="Registered Nurses" value={rns.length} subtext="Active oversight team" icon={UserCheck} tone="gold" />
        <KpiStatCard label="Reports Awaiting RN Review" value={pendingReportsCount} subtext="Non-medical care logs" icon={FileText} tone="teal" />
        <KpiStatCard label="Logged Care Observations" value={observations.length} subtext={`${observations.filter((o) => o.correctiveStatus !== "COMPLETED").length} open corrective items`} icon={ShieldCheck} tone="navy" />
      </div>

      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
        <h3 className="text-base font-bold text-[#212E61]">Registered Nurse Supervisors ({rns.length})</h3>
        {loading ? (
          <p className="text-sm text-[#667085] py-6 text-center">Loading RN team...</p>
        ) : rns.length === 0 ? (
          <p className="text-sm text-[#667085] py-6 text-center">No Registered Nurses found in directory.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {rns.map((rn) => (
              <div key={rn.id} className="p-4 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[#212E61]">{rn.fullName || rn.full_name || rn.email}</p>
                    <p className="text-xs text-[#667085]">{rn.email}</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-md bg-[#FDF7EB] border border-[#CEA663]/50 text-[#86602B] text-xs font-bold">
                    {getUserAssignedState(rn)}
                  </span>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#667085] mb-1">Primary Oversight Jurisdiction</label>
                  <select
                    disabled={savingId === rn.id}
                    value={String(rn.branchId || "owerri").toLowerCase()}
                    onChange={(e) => handleAssignRnState(rn, e.target.value)}
                    className="w-full h-10 px-3 bg-white border border-[#E6EAF0] rounded-xl text-xs font-semibold text-[#212E61]"
                  >
                    {rn.branchId &&
                      String(rn.branchId).toLowerCase() !== "global" &&
                      !dispatchHubs.some((h) => h.id === String(rn.branchId).toLowerCase()) && (
                        <option value={String(rn.branchId).toLowerCase()}>
                          {String(rn.branchId)}
                        </option>
                      )}
                    <option value="global">All States / National Oversight (Global)</option>
                    {dispatchHubs.map((hub) => (
                      <option key={hub.id} value={hub.id}>
                        {normalizeNigerianStateName(hub.label) || normalizeNigerianStateName(hub.id) || hub.region} ({hub.label})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3">
        <h3 className="text-base font-bold text-[#212E61]">Recent Non-Medical RN Observations</h3>
        {observations.length === 0 ? (
          <p className="text-sm text-[#667085] py-6 text-center">No RN observations recorded yet.</p>
        ) : (
          <div className="space-y-2.5">
            {observations.slice(0, 12).map((o) => (
              <div key={o.id} className="p-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#212E61]">
                    {o.beneficiaryName} · <span className="text-xs font-semibold text-[#86602B]">{o.category.replace(/_/g, " ")}</span>
                  </p>
                  <p className="text-xs text-[#263044] mt-0.5">{o.observationNote}</p>
                  <p className="text-[11px] text-[#667085] mt-0.5">
                    Logged by {o.recordedByName || "RN Supervisor"} · {o.state || "Imo State"}
                  </p>
                </div>
                <span
                  className={cn(
                    "px-2.5 py-1 rounded-md text-xs font-semibold border self-start sm:self-center shrink-0",
                    o.correctiveStatus === "COMPLETED"
                      ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                      : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                  )}
                >
                  {o.correctiveStatus}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==========================================================================
   4. SUPER ADMIN: ORGANIZATION ANALYTICS & REPORTS VIEW
   ========================================================================== */
export function SuperAdminAnalyticsView() {
  const { clientEnrollments } = useVacsData();
  const { shifts: payrollShifts } = usePayrollShifts({ isSuper: true });
  const [users, setUsers] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [careLogs, setCareLogs] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [loadErrors, setLoadErrors] = useState<string[]>([]);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    setLoadErrors([]);
    const pushErr = (label: string, err: any) => {
      const msg = `${label}: ${err?.message || "Could not load records"}`;
      setLoadErrors((prev) => (prev.includes(msg) ? prev : [...prev, msg]));
    };
    const unsubs = [
      onSnapshot(collection(db, "users"), (s) => setUsers(s.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => pushErr("Users", e)),
      onSnapshot(collection(db, "clients"), (s) => setClients(s.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => pushErr("Clients", e)),
      onSnapshot(collection(db, "shifts"), (s) => setShifts(s.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => pushErr("Shifts", e)),
      onSnapshot(collection(db, "care_logs"), (s) => setCareLogs(s.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => pushErr("Care logs", e)),
      onSnapshot(collection(db, "invoices"), (s) => setInvoices(s.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => pushErr("Invoices", e)),
      onSnapshot(collection(db, "payouts"), (s) => setPayouts(s.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => pushErr("Payouts", e)),
      onSnapshot(collection(db, "security_incidents"), (s) => setIncidents(s.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => pushErr("Incidents", e)),
    ];
    return () => unsubs.forEach((u) => u());
  }, [retryTick]);

  const metrics = useMemo(
    () =>
      computeOperationalMetrics({
        users,
        clients,
        enrollments: clientEnrollments,
        shifts,
        careLogs,
        invoices,
        payouts,
        payrollShifts,
        incidents,
      }),
    [users, clients, clientEnrollments, shifts, careLogs, invoices, payouts, payrollShifts, incidents]
  );

  const exportSummaryCsv = () => {
    const rows = [
      ["Metric", "Value"],
      ["Total Client Accounts", String(metrics.totalClients)],
      ["Active Beneficiaries", String(metrics.totalBeneficiaries)],
      ["Active Staff", String(metrics.activeStaff)],
      ["Registered Nurses", String(metrics.registeredNursesCount)],
      ["State Coordinators", String(metrics.stateCoordinatorsCount)],
      ["Scheduled Visits", String(metrics.scheduledVisits)],
      ["Attendance-Verified Completed Visits", String(metrics.completedVisits)],
      ["Verified Service Hours", String(metrics.verifiedServiceHours)],
      ["Missed Visits", String(metrics.missedVisits)],
      [
        "Service Compliance %",
        metrics.serviceCompliancePct === null ? "N/A" : `${metrics.serviceCompliancePct}%`,
      ],
      ["Reports Submitted", String(metrics.totalReports)],
      ["Reports Approved (RN)", String(metrics.reportsRnApproved)],
      ["Client Billing Revenue (Paid)", formatNaira(metrics.totalCollectedBillingNgn)],
      ["Client Billing Pending", formatNaira(metrics.outstandingBillingNgn)],
      [
        "Caregiver Payroll Total (Separate)",
        formatNaira(
          metrics.caregiverPayrollPendingApprovalNgn +
            metrics.caregiverPayrollVerifiedNgn +
            metrics.caregiverPayrollDisbursedNgn
        ),
      ],
      ["Open Incidents & Complaints", String(metrics.openIncidents)],
    ];
    const csv = "data:text/csv;charset=utf-8," + rows.map((r) => r.join(",")).join("\n");
    const link = document.createElement("a");
    link.href = encodeURI(csv);
    link.download = `VACS_Organization_Report_${Date.now()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-[26px] font-bold text-[#212E61] tracking-tight">
            Analytics &amp; Organization Reports
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Live verification metrics across visits, hours, service compliance, and separated billing vs. caregiver payroll.
          </p>
        </div>
        <Button type="button" onClick={exportSummaryCsv} className="h-10 px-4 rounded-xl text-xs font-semibold gap-2">
          <Download size={15} />
          Export Report CSV
        </Button>
      </div>

      {loadErrors.length > 0 && (
        <div className="p-3.5 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="space-y-0.5">
            {loadErrors.map((err) => (
              <p key={err}>{err}</p>
            ))}
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setRetryTick((t) => t + 1)}
            className="h-8 px-3 rounded-lg text-xs font-semibold bg-white border-[#FECACA] text-[#991B1B] shrink-0"
          >
            Retry
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
          <h3 className="text-base font-bold text-[#212E61]">Service Overview &amp; Attendance Compliance</h3>
          <ServiceComplianceDonut
            compliancePct={metrics.serviceCompliancePct}
            segments={[
              { label: "Verified Completed Visits", count: metrics.completedVisits, color: "#15803D" },
              { label: "Pending Reports", count: metrics.reportsPendingReview, color: "#D97706" },
              { label: "Missed Visits", count: metrics.missedVisits, color: "#DC2626" },
              { label: "Cancelled", count: metrics.cancelledVisits, color: "#94A3B8" },
            ]}
          />
        </div>

        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
          <h3 className="text-base font-bold text-[#212E61]">7-Day Scheduled vs Verified Visits</h3>
          <StateServicePerformanceChart
            data={metrics.visitTrendSeries.map((d) => ({
              label: d.dateLabel,
              scheduled: d.scheduled,
              completed: d.completed,
            }))}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
          <h3 className="text-base font-bold text-[#212E61]">Care Distribution by Plan</h3>
          <DistributionBarList items={metrics.careDistributionByPlan} />
        </div>
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
          <h3 className="text-base font-bold text-[#212E61]">Active Care by State</h3>
          <DistributionBarList
            items={metrics.activeCareByState.map((s) => ({
              label: s.state,
              count: s.count,
              pct: s.pct,
            }))}
          />
        </div>
      </div>

      {/* Separated Billing vs Payroll Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#667085]">Client Billing Summary (Separate)</p>
          <p className="text-2xl font-extrabold text-[#212E61] tabular-nums">{formatNaira(metrics.monthlyRevenueNgn)}</p>
          <p className="text-xs text-[#475569]">
            Paid: {formatNaira(metrics.totalCollectedBillingNgn)} · Pending Invoices: {formatNaira(metrics.outstandingBillingNgn)}
          </p>
        </div>
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#667085]">Caregiver Payroll Summary (Separate)</p>
          <p className="text-2xl font-extrabold text-[#86602B] tabular-nums">
            {formatNaira(
              metrics.caregiverPayrollPendingApprovalNgn +
                metrics.caregiverPayrollVerifiedNgn +
                metrics.caregiverPayrollDisbursedNgn
            )}
          </p>
          <p className="text-xs text-[#475569]">
            Pending Review: {formatNaira(metrics.caregiverPayrollPendingApprovalNgn)} · Approved:{" "}
            {formatNaira(metrics.caregiverPayrollVerifiedNgn)} · Paid:{" "}
            {formatNaira(metrics.caregiverPayrollDisbursedNgn)}
          </p>
        </div>
      </div>
    </div>
  );
}
