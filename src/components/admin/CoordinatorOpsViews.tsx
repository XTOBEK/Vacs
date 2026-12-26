import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  HelpCircle,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  Send,
  Settings,
  ShieldAlert,
  UserCheck,
  Users,
} from "lucide-react";
import { auth, db } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import { useVacsData } from "../../context/VacsDataContext";
import {
  deriveRecordState,
  getAuthenticatedHeaders,
  getUserAssignedState,
  matchesStateJurisdiction,
} from "../../lib/rbac";
import { computeOperationalMetrics } from "../../lib/operationalMetrics";
import { formatCaregiverRank } from "../../lib/autoUsers";
import { getEffectiveAssignmentCapabilities } from "../../lib/caregiverCapabilities";
import {
  SERVICE_TIERS,
  type StateOperationalReportRecord,
} from "../../lib/vacsTypes";
import { NIGERIA_STATES_DATA } from "../../lib/nigeriaLocations";
import { formatWatDateTime } from "../../lib/nigeriaTime";
import { logAudit } from "../../lib/audit";
import {
  DistributionBarList,
  KpiStatCard,
  ServiceComplianceDonut,
  StateServicePerformanceChart,
} from "./DashboardCharts";

function useStateScopedOperationalData(user: any, isSuper = false) {
  const { clientEnrollments } = useVacsData();
  const [users, setUsers] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [careLogs, setCareLogs] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const u1 = onSnapshot(
      collection(db, "users"),
      (s) => {
        setUsers(s.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      () => setLoading(false)
    );
    const u2 = onSnapshot(collection(db, "clients"), (s) =>
      setClients(s.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    const u3 = onSnapshot(collection(db, "shifts"), (s) =>
      setShifts(s.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    const u4 = onSnapshot(collection(db, "care_logs"), (s) =>
      setCareLogs(s.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    const u5 = onSnapshot(collection(db, "security_incidents"), (s) =>
      setIncidents(s.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, []);

  const scopeFilter = (arr: any[]) =>
    isSuper ? arr : arr.filter((item) => matchesStateJurisdiction(item, user));

  const scopedUsers = useMemo(() => scopeFilter(users), [users, user, isSuper]);
  const scopedClients = useMemo(() => scopeFilter(clients), [clients, user, isSuper]);
  const scopedEnrollments = useMemo(
    () => scopeFilter(clientEnrollments),
    [clientEnrollments, user, isSuper]
  );
  const scopedShifts = useMemo(() => scopeFilter(shifts), [shifts, user, isSuper]);
  const scopedLogs = useMemo(() => scopeFilter(careLogs), [careLogs, user, isSuper]);
  const scopedIncidents = useMemo(() => scopeFilter(incidents), [incidents, user, isSuper]);

  const metrics = useMemo(
    () =>
      computeOperationalMetrics({
        users: scopedUsers,
        clients: scopedClients,
        enrollments: scopedEnrollments,
        shifts: scopedShifts,
        careLogs: scopedLogs,
        incidents: scopedIncidents,
      }),
    [scopedUsers, scopedClients, scopedEnrollments, scopedShifts, scopedLogs, scopedIncidents]
  );

  return {
    loading,
    scopedUsers,
    scopedClients,
    scopedEnrollments,
    scopedShifts,
    scopedLogs,
    scopedIncidents,
    metrics,
  };
}

/* ==========================================================================
   1. STATE OPERATIONS & NEW CLIENT REQUEST REGISTRATION
   ========================================================================== */
export function CoordinatorStateOperationsView({
  user,
  isSuper = false,
}: {
  user: any;
  isSuper?: boolean;
}) {
  const assignedState = getUserAssignedState(user);
  const {
    loading,
    scopedUsers,
    scopedClients,
    scopedShifts,
    scopedLogs,
    scopedIncidents,
    metrics,
  } = useStateScopedOperationalData(user, isSuper);

  const [showRequestForm, setShowRequestForm] = useState(false);
  const [clientName, setClientName] = useState("");
  const [contactName, setContactName] = useState("");
  const [phone, setPhone] = useState("");
  const [lga, setLga] = useState("");
  const [address, setAddress] = useState("");
  const [serviceTier, setServiceTier] = useState("TIER_2");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const lgasForState = useMemo(() => {
    const match = NIGERIA_STATES_DATA.find(
      (s) => s.state.toLowerCase() === assignedState.toLowerCase()
    );
    return match?.lgas || [];
  }, [assignedState]);

  useEffect(() => {
    if (!lga && lgasForState.length > 0) setLga(lgasForState[0]);
  }, [lgasForState, lga]);

  const caregivers = scopedUsers.filter((u) => String(u.role || "").toUpperCase() === "CAREGIVER");
  const availableCaregivers = caregivers.filter(
    (c) => c.shiftStatus !== "ONGOING" && (c.availabilityState || "Available") !== "On Leave"
  );
  const missedShifts = scopedShifts.filter((s) => {
    const st = String(s.status || "").toUpperCase();
    return st === "MISSED" || st === "NO_SHOW";
  });
  const pendingReports = scopedLogs.filter((l) => {
    const st = String(l.reportStatus || "").toUpperCase();
    return st === "SUBMITTED" || (!st && l.rnReviewed !== true);
  });

  const handleSubmitClientRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!clientName.trim() || !phone.trim() || !address.trim()) {
      setFeedback({ type: "err", text: "Recipient name, phone number, and home address are required." });
      return;
    }
    setSubmitting(true);
    try {
      const selectedTierObj = SERVICE_TIERS.find((t) => t.id === serviceTier) || SERVICE_TIERS[1];
      const nowIso = new Date().toISOString();
      const enrollmentPayload = {
        clientName: clientName.trim(),
        contactName: contactName.trim() || clientName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        state: assignedState,
        assignedState,
        stateLga: `${assignedState}: ${lga || "HQ"}`,
        branchId: user?.branchId || "owerri",
        serviceTier,
        serviceTierLabel: selectedTierObj.name,
        status: "PENDING_REVIEW",
        assessmentStatus: "PENDING_CARE_ASSESSMENT",
        submittedByUid: user?.uid || auth.currentUser?.uid || "",
        submittedByName: user?.fullName || user?.email || "State Coordinator",
        createdAt: nowIso,
      };
      const docRef = await addDoc(collection(db, "client_enrollments"), enrollmentPayload);
      await logAudit(
        user?.email || "coordinator",
        "COORDINATOR_CLIENT_REQUEST_SUBMITTED",
        `Registered client request for ${clientName.trim()} in ${assignedState} (${docRef.id}).`,
        user?.branchId || "owerri"
      );
      setClientName("");
      setContactName("");
      setPhone("");
      setAddress("");
      setShowRequestForm(false);
      setFeedback({
        type: "ok",
        text: `Client care request registered for ${assignedState} and queued for Care Plan Coordination.`,
      });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Could not submit client request." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-[26px] font-bold text-[#212E61] tracking-tight">
            State Operations — {assignedState}
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Daily dispatch control, caregiver availability, missed-visit follow-ups, and new client request intake within {assignedState}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            onClick={() => setShowRequestForm((v) => !v)}
            className="h-10 px-4 rounded-xl bg-[#212E61] text-white text-xs font-semibold gap-1.5"
          >
            <Plus size={15} /> Register Client Request
          </Button>
          <Link to="/admin/coordinator/state-reports">
            <Button variant="outline" className="h-10 px-4 rounded-xl text-xs font-semibold">
              Submit State Report
            </Button>
          </Link>
        </div>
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
          <button type="button" onClick={() => setFeedback(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {showRequestForm && (
        <form
          onSubmit={handleSubmitClientRequest}
          className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#212E61]">
              Submit New Client Request ({assignedState})
            </h3>
            <span className="px-2.5 py-1 rounded-md bg-[#EEF6F9] text-[#212E61] text-[11px] font-semibold">
              Locked to {assignedState}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <input
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Care recipient full name *"
              className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-medium text-[#263044]"
            />
            <input
              type="text"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="Family contact person"
              className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-medium text-[#263044]"
            />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Contact phone number *"
              className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-medium text-[#263044]"
            />
            <select
              value={lga}
              onChange={(e) => setLga(e.target.value)}
              className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-medium text-[#263044]"
            >
              {lgasForState.length === 0 ? (
                <option value="HQ">{assignedState} Central</option>
              ) : (
                lgasForState.map((item) => (
                  <option key={item} value={item}>
                    {item} LGA
                  </option>
                ))
              )}
            </select>
            <select
              value={serviceTier}
              onChange={(e) => setServiceTier(e.target.value)}
              className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-medium text-[#263044]"
            >
              {SERVICE_TIERS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Home street address & landmark *"
              className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-medium text-[#263044]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowRequestForm(false)}
              className="h-9 px-4 rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="h-9 px-5 rounded-xl bg-[#212E61] text-white text-xs font-semibold"
            >
              {submitting ? "Submitting..." : "Submit Client Request"}
            </Button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiStatCard
          label="Available Caregivers"
          value={availableCaregivers.length}
          subtext={`Of ${caregivers.length} in ${assignedState}`}
          icon={UserCheck}
          tone="mint"
        />
        <KpiStatCard
          label="Reports to Route to RN"
          value={pendingReports.length}
          subtext="Preliminary coordinator review"
          icon={FileText}
          tone="gold"
        />
        <KpiStatCard
          label="Missed Visits"
          value={missedShifts.length}
          subtext="Requiring follow-up"
          icon={AlertTriangle}
          tone="rose"
        />
        <KpiStatCard
          label="Verified Service Hours"
          value={`${metrics.verifiedServiceHours} hrs`}
          subtext={`${metrics.completedVisits} completed visits`}
          icon={Clock}
          tone="navy"
        />
      </div>

      {loading ? (
        <div className="p-10 text-center text-sm text-[#667085] bg-white rounded-2xl border border-[#E6EAF0]">
          Loading {assignedState} operational data...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#212E61]">
                Pending Caregiver Availability ({caregivers.length})
              </h3>
              <Link to="/admin/coordinator/assignments" className="text-xs font-semibold text-[#212E61] hover:underline">
                Manage Assignments
              </Link>
            </div>
            {caregivers.length === 0 ? (
              <p className="text-xs text-[#667085]">No caregivers assigned to {assignedState} yet.</p>
            ) : (
              <div className="space-y-2.5">
                {caregivers.slice(0, 6).map((cg) => (
                  <div
                    key={cg.id}
                    className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#212E61] truncate">
                        {cg.fullName || cg.email}
                      </p>
                      <p className="text-[11px] text-[#667085] truncate">
                        {formatCaregiverRank(cg.rank, cg.tier)}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "px-2.5 py-0.5 rounded-md text-[11px] font-semibold border shrink-0",
                        cg.shiftStatus === "ONGOING"
                          ? "bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]"
                          : (cg.availabilityState || "Available") === "On Leave"
                          ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                          : "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                      )}
                    >
                      {cg.shiftStatus === "ONGOING" ? "On Visit" : cg.availabilityState || "Available"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#212E61]">
                State Service Quality &amp; Open Complaints
              </h3>
              <Link to="/admin/coordinator/security" className="text-xs font-semibold text-[#212E61] hover:underline">
                Incidents Desk
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                <p className="text-[11px] text-[#667085] font-semibold">Active Beneficiaries</p>
                <p className="text-xl font-extrabold text-[#212E61] tabular-nums mt-0.5">
                  {scopedClients.length}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                <p className="text-[11px] text-[#667085] font-semibold">Open Complaints / Incidents</p>
                <p className="text-xl font-extrabold text-[#991B1B] tabular-nums mt-0.5">
                  {scopedIncidents.filter((i) => i.status !== "RESOLVED").length}
                </p>
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#EEF6F9] border border-[#CFE0E5] text-xs text-[#212E61]">
              All records shown here belong strictly to <strong>{assignedState}</strong>. Cross-state dispatch requires Super Admin authorization.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   2. STATE STAFF ASSIGNMENTS & REPLACEMENT CAREGIVER COORDINATION
   ========================================================================== */
export function CoordinatorStaffAssignmentsView({
  user,
  isSuper = false,
}: {
  user: any;
  isSuper?: boolean;
}) {
  const assignedState = getUserAssignedState(user);
  const { loading, scopedUsers, scopedClients } = useStateScopedOperationalData(user, isSuper);
  const [selectedCaregiverMap, setSelectedCaregiverMap] = useState<Record<string, string>>({});
  const [replacementReasonMap, setReplacementReasonMap] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const caregivers = scopedUsers.filter((u) => String(u.role || "").toUpperCase() === "CAREGIVER");

  const handleAssignCaregiver = async (client: any) => {
    const cgId = selectedCaregiverMap[client.id] || client.assignedCaregiverId;
    if (!cgId) {
      setFeedback({ type: "err", text: "Choose a caregiver from your state roster first." });
      return;
    }
    const cg = caregivers.find((c) => c.id === cgId);
    if (!cg) return;

    setSavingId(client.id);
    setFeedback(null);
    const reason = (replacementReasonMap[client.id] || "").trim();
    const isReplacement = Boolean(client.assignedCaregiverId && client.assignedCaregiverId !== cg.id);

    try {
      await updateDoc(doc(db, "clients", client.id), {
        assignedCaregiverId: cg.id,
        assignedCaregiverName: cg.fullName || cg.email,
        replacementNote: reason || (isReplacement ? "Coordinator dispatched replacement caregiver" : "Assigned by State Coordinator"),
        updatedAt: new Date().toISOString(),
      });
      await logAudit(
        user?.email || "coordinator",
        isReplacement ? "COORDINATOR_REPLACEMENT_CAREGIVER_ASSIGNED" : "COORDINATOR_CAREGIVER_ASSIGNED",
        `${isReplacement ? "Replacement" : "Primary"} caregiver ${cg.fullName || cg.email} assigned to ${client.fullName || client.id} in ${assignedState}.`,
        user?.branchId || "owerri"
      );
      setFeedback({
        type: "ok",
        text: `${isReplacement ? "Replacement caregiver" : "Caregiver"} ${cg.fullName || cg.email} assigned to ${client.fullName}.`,
      });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Assignment failed." });
    } finally {
      setSavingId(null);
    }
  };

  const handleAvailabilityToggle = async (cg: any, nextState: "Available" | "Standby" | "On Leave") => {
    try {
      await updateDoc(doc(db, "users", cg.id), {
        availabilityState: nextState,
        updatedAt: new Date().toISOString(),
      });
      setFeedback({ type: "ok", text: `Updated ${cg.fullName || cg.email} availability to ${nextState}.` });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Could not update availability." });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-[26px] font-bold text-[#212E61] tracking-tight">
            Staff Assignments &amp; Replacements — {assignedState}
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Pair verified caregivers with clients in {assignedState}, coordinate relief replacements, and manage availability.
          </p>
        </div>
        <Link to="/admin/coordinator/scheduling">
          <Button variant="outline" className="h-10 px-4 rounded-xl text-xs font-semibold">
            Open Shift Calendar
          </Button>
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
          <button type="button" onClick={() => setFeedback(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <div className="p-10 text-center text-sm text-[#667085] bg-white rounded-2xl border border-[#E6EAF0]">
          Loading state client &amp; caregiver assignments...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-[#E6EAF0] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#212E61]">
                Client Caregiver Matching &amp; Replacements ({scopedClients.length})
              </h3>
            </div>
            {scopedClients.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#667085]">
                No active clients registered in {assignedState} yet.
              </div>
            ) : (
              <div className="divide-y divide-[#E6EAF0]">
                {scopedClients.map((client) => {
                  const chosenCgId =
                    selectedCaregiverMap[client.id] ?? client.assignedCaregiverId ?? "";
                  const chosenCg = caregivers.find((c) => c.id === chosenCgId);
                  const chosenCaps = chosenCg
                    ? getEffectiveAssignmentCapabilities(chosenCg, null, client)
                    : null;

                  return (
                  <div key={client.id} className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#212E61]">
                          {client.fullName || client.name || "Client Household"}
                        </p>
                        <p className="text-xs text-[#667085]">
                          {client.tier || client.serviceTier || "Home Care Plan"} · Current:{" "}
                          <strong className="text-[#212E61]">
                            {client.assignedCaregiverName || "Unassigned"}
                          </strong>
                        </p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded bg-[#F7F8FA] border border-[#E6EAF0] text-[11px] font-semibold text-[#475569]">
                        {deriveRecordState(client) || assignedState}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={chosenCgId}
                        onChange={(e) =>
                          setSelectedCaregiverMap((prev) => ({
                            ...prev,
                            [client.id]: e.target.value,
                          }))
                        }
                        className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-medium text-[#263044]"
                      >
                        <option value="">Select caregiver...</option>
                        {caregivers.map((cg) => (
                          <option key={cg.id} value={cg.id}>
                            {cg.fullName || cg.email} ({formatCaregiverRank(cg.rank, cg.tier)})
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={replacementReasonMap[client.id] ?? ""}
                        onChange={(e) =>
                          setReplacementReasonMap((prev) => ({
                            ...prev,
                            [client.id]: e.target.value,
                          }))
                        }
                        placeholder="Assignment or replacement note..."
                        className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs text-[#263044]"
                      />
                      <Button
                        type="button"
                        size="sm"
                        disabled={savingId === client.id}
                        onClick={() => handleAssignCaregiver(client)}
                        className="h-10 px-4 rounded-xl bg-[#212E61] text-white text-xs font-semibold gap-1.5"
                      >
                        <RefreshCw size={14} />
                        {savingId === client.id
                          ? "Saving..."
                          : client.assignedCaregiverId
                          ? "Assign / Replace"
                          : "Assign Caregiver"}
                      </Button>
                    </div>
                    {chosenCaps?.isDownTieredToPca && (
                      <p className="text-[11px] font-semibold text-[#92400E] bg-[#FEF3C7] border border-[#FDE68A] rounded-lg px-2.5 py-1.5">
                        Tier 1 cover: {chosenCg?.fullName || "Selected caregiver"} holds {chosenCaps.shortLabel} rank. Manual Wellness entry stays turned off on their dashboard while caring for this Tier 1 (PCA) client.
                      </p>
                    )}
                  </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-4 bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5 space-y-3 h-fit">
            <h3 className="text-base font-bold text-[#212E61]">
              {assignedState} Caregiver Availability
            </h3>
            {caregivers.length === 0 ? (
              <p className="text-xs text-[#667085]">No caregivers in {assignedState} yet.</p>
            ) : (
              caregivers.map((cg) => (
                <div
                  key={cg.id}
                  className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#212E61] truncate">
                      {cg.fullName || cg.email}
                    </p>
                    <span className="text-[11px] font-semibold text-[#667085]">
                      {cg.availabilityState || "Available"}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(["Available", "Standby", "On Leave"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handleAvailabilityToggle(cg, st)}
                        className={cn(
                          "px-2.5 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer",
                          (cg.availabilityState || "Available") === st
                            ? "bg-[#212E61] text-white border-[#212E61]"
                            : "bg-white text-[#475569] border-[#E6EAF0]"
                        )}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   3. STATE PERFORMANCE ANALYTICS VIEW
   ========================================================================== */
export function CoordinatorStatePerformanceView({
  user,
  isSuper = false,
}: {
  user: any;
  isSuper?: boolean;
}) {
  const assignedState = getUserAssignedState(user);
  const { loading, metrics } = useStateScopedOperationalData(user, isSuper);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl sm:text-[26px] font-bold text-[#212E61] tracking-tight">
          State Service Performance — {assignedState}
        </h2>
        <p className="text-sm text-[#667085] mt-1">
          Attendance-verified service delivery, compliance rates, and care plan mix strictly within {assignedState}.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiStatCard label="Scheduled Visits" value={metrics.scheduledVisits} subtext="State roster" icon={Calendar} tone="navy" />
        <KpiStatCard label="Completed Visits" value={metrics.completedVisits} subtext="Attendance verified" icon={CheckCircle2} tone="mint" />
        <KpiStatCard label="Missed Visits" value={metrics.missedVisits} subtext="Follow-up needed" icon={AlertTriangle} tone="rose" />
        <KpiStatCard
          label="Verified Hours"
          value={`${metrics.verifiedServiceHours} hrs`}
          subtext={
            metrics.serviceCompliancePct === null
              ? "No verified visits yet"
              : `${metrics.serviceCompliancePct}% compliance`
          }
          icon={Clock}
          tone="teal"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
          <h3 className="text-base font-bold text-[#212E61]">
            7-Day Scheduled vs Verified Visits ({assignedState})
          </h3>
          <StateServicePerformanceChart
            data={metrics.visitTrendSeries.map((d) => ({
              label: d.dateLabel,
              scheduled: d.scheduled,
              completed: d.completed,
            }))}
          />
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
          <h3 className="text-base font-bold text-[#212E61]">Service Compliance Mix</h3>
          <ServiceComplianceDonut
            loading={loading}
            compliancePct={metrics.serviceCompliancePct}
            segments={[
              { label: "Completed Visits", count: metrics.completedVisits, color: "#15803D" },
              { label: "Pending Reports", count: metrics.reportsPendingReview, color: "#CEA663" },
              { label: "Missed Visits", count: metrics.missedVisits, color: "#DC2626" },
              { label: "Cancelled", count: metrics.cancelledVisits, color: "#94A3B8" },
            ]}
          />
        </div>
      </div>

      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
        <h3 className="text-base font-bold text-[#212E61]">
          Care Plan Distribution in {assignedState}
        </h3>
        <DistributionBarList
          items={metrics.careDistributionByPlan.map((d) => ({
            label: d.label,
            count: d.count,
            pct: d.pct,
          }))}
        />
      </div>
    </div>
  );
}

/* ==========================================================================
   4. STATE WEEKLY / MONTHLY OPERATIONAL REPORTS VIEW
   ========================================================================== */
export function CoordinatorStateReportsView({
  user,
  isSuper = false,
}: {
  user: any;
  isSuper?: boolean;
}) {
  const assignedState = getUserAssignedState(user);
  const { metrics } = useStateScopedOperationalData(user, isSuper);

  const [reports, setReports] = useState<StateOperationalReportRecord[]>([]);
  const [periodType, setPeriodType] = useState<"WEEKLY" | "MONTHLY">("WEEKLY");
  const [periodLabel, setPeriodLabel] = useState(
    () => `Week of ${new Date().toISOString().slice(0, 10)}`
  );
  const [summary, setSummary] = useState("");
  const [highlights, setHighlights] = useState("");
  const [escalations, setEscalations] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const headers = await getAuthenticatedHeaders();
        const res = await fetch("/api/coordinator/state-reports", { headers });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.reports)) setReports(data.reports);
        }
      } catch {
        // fallback to Firestore listener
      } finally {
        setLoading(false);
      }
    })();

    const unsub = onSnapshot(
      collection(db, "state_reports"),
      (snap) => {
        const fsList = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as StateOperationalReportRecord))
          .filter((r) => isSuper || matchesStateJurisdiction(r, user));
        if (fsList.length > 0) {
          setReports((prev) => {
            const map = new Map<string, StateOperationalReportRecord>();
            prev.forEach((p) => map.set(p.id, p));
            fsList.forEach((f) => map.set(f.id, f));
            return Array.from(map.values()).sort(
              (a, b) => Date.parse(b.createdAtIso || "") - Date.parse(a.createdAtIso || "")
            );
          });
        }
      },
      () => {}
    );
    return () => unsub();
  }, [user, isSuper]);

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!periodLabel.trim() || !summary.trim()) {
      setFeedback({
        type: "err",
        text: "Please provide both the reporting period label and an operational summary.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const headers = await getAuthenticatedHeaders();
      const res = await fetch("/api/coordinator/state-reports", {
        method: "POST",
        headers,
        body: JSON.stringify({
          state: assignedState,
          branchId: user?.branchId || "owerri",
          reportPeriodType: periodType,
          periodLabel: periodLabel.trim(),
          totalClients: metrics.totalClients,
          activeBeneficiaries: metrics.activeBeneficiaries,
          scheduledVisits: metrics.scheduledVisits,
          completedVisits: metrics.completedVisits,
          missedVisits: metrics.missedVisits,
          verifiedServiceHours: metrics.verifiedServiceHours,
          openIncidents: metrics.openIncidents,
          summary: summary.trim(),
          highlights: highlights.trim(),
          escalationsToSuperAdmin: escalations.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not submit state operational report.");
      }

      if (data.report?.id) {
        await setDoc(doc(db, "state_reports", data.report.id), data.report, {
          merge: true,
        }).catch(() => {});
        setReports((prev) => [
          data.report,
          ...prev.filter((r) => r.id !== data.report.id),
        ]);
      }

      await logAudit(
        user?.email || "coordinator",
        "STATE_OPERATIONAL_REPORT_SUBMITTED",
        `Submitted ${periodType} operational report (${periodLabel.trim()}) for ${assignedState}.`,
        user?.branchId || "owerri"
      );

      setSummary("");
      setHighlights("");
      setEscalations("");
      setFeedback({
        type: "ok",
        text: `${periodType} operational report for ${assignedState} submitted to Super Admin.`,
      });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Report submission failed." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl sm:text-[26px] font-bold text-[#212E61] tracking-tight">
          State Operational Reports — {assignedState}
        </h2>
        <p className="text-sm text-[#667085] mt-1">
          Submit weekly or monthly operational summaries for {assignedState} directly to Super Admin oversight.
        </p>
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
          <button type="button" onClick={() => setFeedback(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      <form
        onSubmit={handleSubmitReport}
        className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-[#212E61]">
            New Weekly / Monthly State Report
          </h3>
          <span className="px-3 py-1 rounded-lg bg-[#EEF6F9] text-[#212E61] text-xs font-semibold">
            Jurisdiction Locked: {assignedState}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-[#F7F8FA] p-3.5 rounded-xl border border-[#E6EAF0] tabular-nums">
          <div>
            <span className="text-[#667085]">Active Beneficiaries:</span>{" "}
            <strong className="text-[#212E61]">{metrics.activeBeneficiaries}</strong>
          </div>
          <div>
            <span className="text-[#667085]">Verified Visits:</span>{" "}
            <strong className="text-[#15803D]">{metrics.completedVisits}</strong>
          </div>
          <div>
            <span className="text-[#667085]">Missed Visits:</span>{" "}
            <strong className="text-[#991B1B]">{metrics.missedVisits}</strong>
          </div>
          <div>
            <span className="text-[#667085]">Verified Hours:</span>{" "}
            <strong className="text-[#212E61]">{metrics.verifiedServiceHours} hrs</strong>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#475569]">Report Cadence</label>
            <select
              value={periodType}
              onChange={(e) => setPeriodType(e.target.value as "WEEKLY" | "MONTHLY")}
              className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-semibold text-[#212E61]"
            >
              <option value="WEEKLY">Weekly Operational Report</option>
              <option value="MONTHLY">Monthly Operational Report</option>
            </select>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <label className="text-xs font-semibold text-[#475569]">Reporting Period Label</label>
            <input
              type="text"
              value={periodLabel}
              onChange={(e) => setPeriodLabel(e.target.value)}
              placeholder="e.g., Dec 8 – Dec 14, 2026 or December 2026"
              className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs text-[#263044]"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-[#475569]">State Operational Summary *</label>
          <textarea
            rows={3}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder={`Summarize visit fulfillment, staffing coverage, and client feedback in ${assignedState}...`}
            className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs text-[#263044]"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#475569]">Operational Highlights</label>
            <input
              type="text"
              value={highlights}
              onChange={(e) => setHighlights(e.target.value)}
              placeholder="New onboarding completed, replacements dispatched..."
              className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs text-[#263044]"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#475569]">Escalations for Super Admin</label>
            <input
              type="text"
              value={escalations}
              onChange={(e) => setEscalations(e.target.value)}
              placeholder="Any staffing gaps, unresolved complaints, or dispatch needs..."
              className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs text-[#263044]"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <Button
            type="submit"
            disabled={submitting}
            className="h-10 px-5 rounded-xl bg-[#212E61] text-white text-xs font-semibold gap-1.5"
          >
            <Send size={14} />
            {submitting ? "Submitting..." : "Submit State Report"}
          </Button>
        </div>
      </form>

      {/* Submitted Reports History */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E6EAF0] flex items-center justify-between">
          <h3 className="text-base font-bold text-[#212E61]">Submitted State Reports</h3>
          <span className="text-xs font-semibold text-[#667085] tabular-nums">
            {reports.length} Reports
          </span>
        </div>
        {loading ? (
          <div className="p-8 text-center text-sm text-[#667085]">Loading report history...</div>
        ) : reports.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#667085]">
            No weekly or monthly state reports submitted yet.
          </div>
        ) : (
          <div className="divide-y divide-[#E6EAF0]">
            {reports.map((rep) => (
              <div key={rep.id} className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#212E61]">{rep.periodLabel}</span>
                    <span className="px-2 py-0.5 rounded bg-[#F7F8FA] border border-[#E6EAF0] text-[11px] font-semibold text-[#475569]">
                      {rep.reportPeriodType}
                    </span>
                    <span
                      className={cn(
                        "px-2.5 py-0.5 rounded text-[11px] font-semibold border",
                        rep.status === "ACKNOWLEDGED"
                          ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                          : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                      )}
                    >
                      {rep.status === "ACKNOWLEDGED" ? "Acknowledged by Super Admin" : "Submitted"}
                    </span>
                  </div>
                  <p className="text-xs text-[#263044]">{rep.summary}</p>
                  <p className="text-[11px] text-[#667085] tabular-nums">
                    {rep.completedVisits} verified visits · {rep.verifiedServiceHours} hrs ·{" "}
                    {rep.createdAtIso ? formatWatDateTime(rep.createdAtIso) : "Recent"}
                  </p>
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
   5. STATE COORDINATOR SUPPORT & SETTINGS VIEW
   ========================================================================== */
export function CoordinatorSupportSettingsView({
  user,
  mode = "settings",
}: {
  user: any;
  mode?: "support" | "settings";
}) {
  const assignedState = getUserAssignedState(user);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl sm:text-[26px] font-bold text-[#212E61] tracking-tight">
          {mode === "support"
            ? `Coordinator Support Desk — ${assignedState}`
            : `Coordinator Settings & Jurisdiction — ${assignedState}`}
        </h2>
        <p className="text-sm text-[#667085] mt-1">
          {mode === "support"
            ? "Escalation contacts for RN Oversight, Super Admin dispatch, and caregiver emergency assistance."
            : "Assigned operational jurisdiction, permissions, and reporting guardrails."}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-[#212E61]">
            <MapPin size={18} />
            <h3 className="text-base font-bold">Assigned Operational State</h3>
          </div>
          <div className="text-xs text-[#475569] space-y-2">
            <p>
              <strong>Coordinator:</strong> {user?.fullName || "State Coordinator"} ({user?.email || auth.currentUser?.email})
            </p>
            <p>
              <strong>Assigned State:</strong> <span className="font-bold text-[#212E61]">{assignedState}</span>
            </p>
            <p>
              <strong>Hub Partition:</strong> {String(user?.branchId || "owerri").toUpperCase()}
            </p>
          </div>
        </div>

        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-[#212E61]">
            <Lock size={18} />
            <h3 className="text-base font-bold">Role &amp; Jurisdiction Guardrails</h3>
          </div>
          <ul className="text-xs text-[#475569] space-y-2 list-disc pl-4">
            <li>Data queries and dispatches are filtered strictly to <strong>{assignedState}</strong>.</li>
            <li>Service reports must go to RN Oversight for formal approval. Coordinators cannot issue final RN approval or rejection.</li>
            <li>For urgent medical escalations or cross-state client transfers, escalate immediately via Security Desk or State Reports.</li>
          </ul>
          <div className="pt-2 flex flex-wrap gap-2">
            <Link to="/admin/coordinator/cliq">
              <Button size="sm" variant="outline" className="h-9 rounded-xl text-xs">
                Open Team Messages
              </Button>
            </Link>
            <Link to="/admin/coordinator/security">
              <Button size="sm" variant="danger" className="h-9 rounded-xl text-xs">
                Open Incident Desk
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
