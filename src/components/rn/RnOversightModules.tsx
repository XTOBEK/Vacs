import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  collection,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  HeartHandshake,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  UserCheck,
} from "lucide-react";
import { auth, db } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import {
  deriveRecordState,
  getAuthenticatedHeaders,
  isBeneficiaryUnderRnOversight,
} from "../../lib/rbac";
import { computeOperationalMetrics } from "../../lib/operationalMetrics";
import { formatCaregiverRank } from "../../lib/autoUsers";
import { computeKycCompletion, type CareObservationRecord } from "../../lib/vacsTypes";
import { formatWatDateTime } from "../../lib/nigeriaTime";
import { logAudit } from "../../lib/audit";
import { QualityScoreRing, KpiStatCard } from "../admin/DashboardCharts";
import { useVacsData } from "../../context/VacsDataContext";

const NON_MEDICAL_FORBIDDEN_RE = /\b(prescribe|prescription|diagnos(e|is)|dosage\s+order|chemotherapy|surgery)\b/i;

/* ==========================================================================
   1. RN ASSIGNED BENEFICIARIES VIEW
   ========================================================================== */
export function RnAssignedBeneficiariesView({ rnUser }: { rnUser: any }) {
  const navigate = useNavigate();
  const { clientEnrollments } = useVacsData();
  const [clients, setClients] = useState<any[]>([]);
  const [careLogs, setCareLogs] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubClients = onSnapshot(
      collection(db, "clients"),
      (snap) => {
        setClients(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      () => setLoading(false)
    );
    const unsubLogs = onSnapshot(
      collection(db, "care_logs"),
      (snap) => setCareLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    const unsubShifts = onSnapshot(
      collection(db, "shifts"),
      (snap) => setShifts(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    return () => {
      unsubClients();
      unsubLogs();
      unsubShifts();
    };
  }, []);

  const beneficiaries = useMemo(() => {
    const merged = new Map<string, any>();
    for (const c of clients) {
      merged.set(c.id, { ...c, source: "CLIENT" });
    }
    for (const e of clientEnrollments) {
      if (!merged.has(e.id)) {
        merged.set(e.id, {
          id: e.id,
          fullName: e.clientName || e.contactName || "Care Recipient",
          tier: e.serviceTierLabel || e.serviceTier || "Personal Care",
          serviceTier: e.serviceTier,
          branchId: e.branchId || "owerri",
          state: deriveRecordState(e),
          address: e.address || e.landmark || "",
          status: e.status === "APPROVED" ? "ACTIVE" : e.status,
          assessmentStatus: e.assessmentStatus,
          assignedRnId: (e as any).assignedRnId,
          assignedCaregiverId: e.assignedCaregiverId,
          assignedCaregiverName: e.assignedCaregiverName,
          source: "ENROLLMENT",
        });
      }
    }
    const list = Array.from(merged.values()).filter((item) =>
      isBeneficiaryUnderRnOversight(item, rnUser)
    );
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((b) =>
      `${b.fullName || ""} ${b.tier || ""} ${b.state || deriveRecordState(b)} ${b.assignedCaregiverName || ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [clients, clientEnrollments, rnUser, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-[26px] font-bold text-[#212E61] tracking-tight">
            Assigned Beneficiaries (RN Oversight)
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Monitor care recipients, assigned caregivers, recent wellness notes, and non-medical care plan readiness.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            onClick={() => navigate("/admin/rn/observations")}
            className="h-10 px-4 rounded-xl bg-[#212E61] text-white text-xs font-semibold gap-1.5"
          >
            <Plus size={15} /> Log Care Observation
          </Button>
          <Link to="/admin/rn/assessments">
            <Button variant="outline" className="h-10 px-4 rounded-xl text-xs font-semibold">
              Care Plan Reviews
            </Button>
          </Link>
        </div>
      </div>

      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search beneficiary, state, tier, or caregiver..."
            className="h-10 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-medium text-[#263044] outline-none focus:border-[#212E61] w-full sm:w-80"
          />
          <span className="text-xs font-semibold text-[#667085] tabular-nums">
            {beneficiaries.length} Assigned Beneficiaries
          </span>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-[#667085]">
            Loading assigned beneficiaries...
          </div>
        ) : beneficiaries.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#667085]">
            No beneficiaries match your oversight filter yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F7F8FA] text-xs uppercase text-[#667085] font-semibold border-y border-[#E6EAF0]">
                <tr>
                  <th className="px-4 py-3">Care Recipient</th>
                  <th className="px-4 py-3">State / Hub</th>
                  <th className="px-4 py-3">Care Plan Tier</th>
                  <th className="px-4 py-3">Assigned Caregiver</th>
                  <th className="px-4 py-3">Recent Reports</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0]">
                {beneficiaries.map((b) => {
                  const recLogs = careLogs.filter(
                    (l) =>
                      l.clientId === b.id ||
                      (l.clientName && b.fullName && l.clientName.toLowerCase() === b.fullName.toLowerCase())
                  );
                  const latestShift = shifts.find(
                    (s) => s.clientId === b.id || s.clientName === b.fullName
                  );
                  const caregiverDisplay =
                    b.assignedCaregiverName ||
                    latestShift?.caregiverName ||
                    "Unassigned";
                  const stateLabel = b.state || deriveRecordState(b) || "Imo State";

                  return (
                    <tr key={b.id} className="hover:bg-[#F7F8FA]">
                      <td className="px-4 py-3.5">
                        <p className="font-bold text-[#212E61]">{b.fullName || "Care Recipient"}</p>
                        <p className="text-xs text-[#667085] truncate max-w-xs">
                          {b.address || b.phone || "Registered VACS Household"}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-[#263044]">
                        {stateLabel}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="px-2.5 py-1 rounded-md bg-[#EEF6F9] text-[#212E61] border border-[#D3E6ED] text-xs font-semibold">
                          {b.tier || b.serviceTier || "Personal Care"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-[#263044]">
                        {caregiverDisplay}
                      </td>
                      <td className="px-4 py-3.5 text-xs tabular-nums">
                        <span className="font-semibold text-[#212E61]">{recLogs.length}</span> logs
                        {recLogs.some((l) => !l.rnReviewed && l.reportStatus !== "RN_APPROVED") && (
                          <span className="ml-2 px-2 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] font-semibold">
                            Needs Review
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap space-x-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => navigate(`/admin/rn/observations?beneficiaryId=${encodeURIComponent(b.id)}`)}
                          className="h-8 px-3 rounded-lg text-xs font-semibold"
                        >
                          Log Observation
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => navigate("/admin/rn/care-log")}
                          className="h-8 px-3 rounded-lg text-xs font-semibold bg-[#212E61] text-white"
                        >
                          Reports
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ==========================================================================
   2. RN CARE OBSERVATIONS & CORRECTIVE ACTIONS VIEW
   ========================================================================== */
export function RnCareObservationsView({ rnUser }: { rnUser: any }) {
  const { clientEnrollments } = useVacsData();
  const [observations, setObservations] = useState<CareObservationRecord[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadErrors, setLoadErrors] = useState<string[]>([]);
  const [retryTick, setRetryTick] = useState(0);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Form inputs
  const [beneficiaryId, setBeneficiaryId] = useState("");
  const [caregiverId, setCaregiverId] = useState("");
  const [category, setCategory] = useState<CareObservationRecord["category"]>("CARE_QUALITY");
  const [severity, setSeverity] = useState<CareObservationRecord["severity"]>("LOW");
  const [observationNote, setObservationNote] = useState("");
  const [correctiveAction, setCorrectiveAction] = useState("");
  const [carePlanUpdateRecommended, setCarePlanUpdateRecommended] = useState(false);

  const pushObsErr = (label: string, err: any) => {
    const msg = `${label}: ${err?.message || "Could not load records"}`;
    setLoadErrors((prev) => (prev.includes(msg) ? prev : [...prev, msg]));
  };

  const loadServerObservations = async () => {
    try {
      const headers = await getAuthenticatedHeaders();
      const res = await fetch("/api/rn/observations", { headers });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          pushObsErr("Observations API", { message: `Access denied (HTTP ${res.status})` });
        } else {
          pushObsErr("Observations API", { message: `Request failed (HTTP ${res.status})` });
        }
        return;
      }
      const data = await res.json();
      if (Array.isArray(data.observations)) {
        setObservations((prev) => {
          const map = new Map<string, CareObservationRecord>();
          prev.forEach((o) => map.set(o.id, o));
          data.observations.forEach((o: CareObservationRecord) => map.set(o.id, o));
          return Array.from(map.values()).sort(
            (a, b) => Date.parse(b.createdAtIso || "") - Date.parse(a.createdAtIso || "")
          );
        });
      }
    } catch (err: any) {
      pushObsErr("Observations API", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoadErrors([]);
    setLoading(true);
    loadServerObservations();

    const unsubObs = onSnapshot(
      collection(db, "care_observations"),
      (snap) => {
        const fsList = snap.docs.map((d) => ({ id: d.id, ...d.data() } as CareObservationRecord));
        setObservations((prev) => {
          const map = new Map<string, CareObservationRecord>();
          prev.forEach((o) => map.set(o.id, o));
          fsList.forEach((o) => map.set(o.id, o));
          return Array.from(map.values()).sort(
            (a, b) => Date.parse(b.createdAtIso || "") - Date.parse(a.createdAtIso || "")
          );
        });
        setLoading(false);
      },
      (err) => {
        pushObsErr("Care observations", err);
        setLoading(false);
      }
    );

    const unsubClients = onSnapshot(
      collection(db, "clients"),
      (snap) => setClients(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => pushObsErr("Beneficiaries", err)
    );
    const unsubCg = onSnapshot(
      query(collection(db, "users"), where("role", "==", "CAREGIVER")),
      (snap) => setCaregivers(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => pushObsErr("Caregivers", err)
    );

    return () => {
      unsubObs();
      unsubClients();
      unsubCg();
    };
  }, [retryTick]);

  const beneficiaryChoices = useMemo(() => {
    const map = new Map<string, any>();
    clients.forEach((c) => map.set(c.id, c));
    clientEnrollments.forEach((e) => {
      if (!map.has(e.id)) {
        map.set(e.id, {
          id: e.id,
          fullName: e.clientName || e.contactName || "Care Recipient",
          state: deriveRecordState(e),
          branchId: e.branchId || "owerri",
        });
      }
    });
    return Array.from(map.values());
  }, [clients, clientEnrollments]);

  useEffect(() => {
    if (!beneficiaryId && beneficiaryChoices.length > 0) {
      setBeneficiaryId(beneficiaryChoices[0].id);
    }
  }, [beneficiaryChoices, beneficiaryId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const selectedBeneficiary = beneficiaryChoices.find((b) => b.id === beneficiaryId);
    if (!selectedBeneficiary || !observationNote.trim()) {
      setFeedback({ type: "err", text: "Select a beneficiary and enter a clear observation note." });
      return;
    }
    if (NON_MEDICAL_FORBIDDEN_RE.test(observationNote)) {
      setFeedback({
        type: "err",
        text: "VACS RN Oversight is non-medical. Do not enter prescriptions, dosages, or diagnoses. Write daily care observations or external doctor referral notes instead.",
      });
      return;
    }

    const selectedCg = caregivers.find((c) => c.id === caregiverId);
    const state = deriveRecordState(selectedBeneficiary) || "Imo State";
    const branchId = String(selectedBeneficiary.branchId || "owerri").toLowerCase();

    setSaving(true);
    try {
      const headers = await getAuthenticatedHeaders();
      const res = await fetch("/api/rn/observations", {
        method: "POST",
        headers,
        body: JSON.stringify({
          beneficiaryId: selectedBeneficiary.id,
          beneficiaryName: selectedBeneficiary.fullName || selectedBeneficiary.clientName || "Care Recipient",
          caregiverId: selectedCg?.id || "",
          caregiverName: selectedCg?.fullName || selectedCg?.email || "",
          state,
          branchId,
          category,
          severity,
          observationNote: observationNote.trim(),
          correctiveAction: correctiveAction.trim(),
          carePlanUpdateRecommended,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not record care observation.");
      }

      if (data.observation?.id) {
        await setDoc(doc(db, "care_observations", data.observation.id), data.observation, {
          merge: true,
        }).catch(() => {});
        setObservations((prev) => [data.observation, ...prev.filter((o) => o.id !== data.observation.id)]);
      }

      await logAudit(
        rnUser?.email || "rn-supervisor",
        "RN_OBSERVATION_RECORDED",
        `Recorded ${category} (${severity}) care observation for ${selectedBeneficiary.fullName}.`,
        branchId
      );

      setObservationNote("");
      setCorrectiveAction("");
      setCarePlanUpdateRecommended(false);
      setFeedback({
        type: "ok",
        text: `Observation logged for ${selectedBeneficiary.fullName} and audit trail updated.`,
      });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Observation save failed." });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateCorrectiveStatus = async (
    obs: CareObservationRecord,
    nextStatus: "OPEN" | "IN_PROGRESS" | "COMPLETED"
  ) => {
    setUpdatingId(obs.id);
    setFeedback(null);
    try {
      const headers = await getAuthenticatedHeaders();
      const res = await fetch(`/api/rn/observations/${encodeURIComponent(obs.id)}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ correctiveStatus: nextStatus }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Could not update corrective action status.");
      }
      await setDoc(
        doc(db, "care_observations", obs.id),
        { correctiveStatus: nextStatus, updatedAtIso: new Date().toISOString() },
        { merge: true }
      ).catch(() => {});
      setObservations((prev) =>
        prev.map((item) => (item.id === obs.id ? { ...item, correctiveStatus: nextStatus } : item))
      );
      setFeedback({ type: "ok", text: `Corrective status marked ${nextStatus.replace("_", " ")}.` });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Status update failed." });
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl sm:text-[26px] font-bold text-[#212E61] tracking-tight">
          Care Observations &amp; Corrective Actions
        </h2>
        <p className="text-sm text-[#667085] mt-1">
          Record supportive non-medical RN observations, recommend care plan updates, and track corrective follow-ups.
        </p>
      </div>

      <div className="p-4 rounded-xl bg-[#EEF6F9] border border-[#CFE0E5] text-xs text-[#212E61] flex items-start gap-2.5">
        <Stethoscope size={18} className="shrink-0 mt-0.5 text-[#0F4C5C]" />
        <p>
          <strong>VACS Non-Medical Scope Reminder:</strong> Use this log for comfort, mobility support, meal/hydration intake, caregiver conduct, and family communication observations. For acute health changes, escalate externally to the family&apos;s doctor or preferred hospital.
        </p>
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
            className="h-8 px-3 rounded-lg text-xs font-semibold bg-white border-[#FECACA] text-[#991B1B] gap-1.5 shrink-0"
          >
            <RefreshCw size={13} /> Retry
          </Button>
        </div>
      )}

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

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <h3 className="text-base font-bold text-[#212E61]">Record New RN Care Observation</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#475569]">Beneficiary</label>
            <select
              value={beneficiaryId}
              onChange={(e) => setBeneficiaryId(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-medium text-[#263044]"
            >
              {beneficiaryChoices.length === 0 ? (
                <option value="">No beneficiaries found</option>
              ) : (
                beneficiaryChoices.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.fullName || b.clientName} ({b.state || deriveRecordState(b) || "Imo State"})
                  </option>
                ))
              )}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#475569]">Caregiver (Optional)</label>
            <select
              value={caregiverId}
              onChange={(e) => setCaregiverId(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-medium text-[#263044]"
            >
              <option value="">General Beneficiary Observation</option>
              {caregivers.map((cg) => (
                <option key={cg.id} value={cg.id}>
                  {cg.fullName || cg.email}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#475569]">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as CareObservationRecord["category"])}
              className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-medium text-[#263044]"
            >
              <option value="CARE_QUALITY">Care Quality Check</option>
              <option value="COMFORT_SUPPORT">Comfort &amp; Routine Support</option>
              <option value="MOBILITY_ASSIST">Mobility &amp; Fall Safety</option>
              <option value="HYDRATION_MEALS">Hydration &amp; Meal Support</option>
              <option value="CAREGIVER_CONDUCT">Caregiver Supervision</option>
              <option value="CARE_PLAN_UPDATE">Care Plan Update Request</option>
              <option value="FAMILY_COMMUNICATION">Family Communication</option>
              <option value="SAFETY_CONCERN">Safety Concern</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#475569]">Priority Level</label>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value as CareObservationRecord["severity"])}
              className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-medium text-[#263044]"
            >
              <option value="LOW">Low (Routine)</option>
              <option value="MEDIUM">Medium (Follow-Up)</option>
              <option value="HIGH">High (Prompt Action)</option>
              <option value="URGENT">Urgent (Escalate Immediately)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#475569]">Non-Medical Observation Note</label>
            <textarea
              rows={3}
              value={observationNote}
              onChange={(e) => setObservationNote(e.target.value)}
              placeholder="Document observed daily care adherence, mobility comfort, routine quality, or family feedback..."
              className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs text-[#263044] outline-none focus:border-[#212E61]"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#475569]">Corrective Action Plan (Optional)</label>
            <textarea
              rows={3}
              value={correctiveAction}
              onChange={(e) => setCorrectiveAction(e.target.value)}
              placeholder="Specify caregiver coaching, routine change, or coordinator follow-up action..."
              className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs text-[#263044] outline-none focus:border-[#212E61]"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#263044] cursor-pointer">
            <input
              type="checkbox"
              checked={carePlanUpdateRecommended}
              onChange={(e) => setCarePlanUpdateRecommended(e.target.checked)}
              className="w-4 h-4 rounded border-[#CBD5E1] accent-[#212E61]"
            />
            Flag care plan for tier or routine update review
          </label>
          <Button
            type="submit"
            disabled={saving || beneficiaryChoices.length === 0}
            className="h-10 px-5 rounded-xl bg-[#212E61] text-white text-xs font-semibold"
          >
            {saving ? "Recording..." : "Save Care Observation"}
          </Button>
        </div>
      </form>

      {/* Recorded Observations & Corrective Tracker */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E6EAF0] flex items-center justify-between">
          <h3 className="text-base font-bold text-[#212E61]">
            Oversight Observation &amp; Corrective Action Log
          </h3>
          <span className="text-xs font-semibold text-[#667085] tabular-nums">
            {observations.length} Logged
          </span>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-[#667085]">Loading observations...</div>
        ) : observations.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#667085]">
            No RN care observations logged yet. Use the form above to record your first oversight review.
          </div>
        ) : (
          <div className="divide-y divide-[#E6EAF0]">
            {observations.map((obs) => (
              <div key={obs.id} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="space-y-2 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#212E61]">{obs.beneficiaryName}</span>
                    {obs.caregiverName && (
                      <span className="text-xs text-[#667085]">· Caregiver: {obs.caregiverName}</span>
                    )}
                    <span className="px-2 py-0.5 rounded bg-[#F7F8FA] border border-[#E6EAF0] text-[11px] font-semibold text-[#475569]">
                      {obs.category.replace(/_/g, " ")}
                    </span>
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded text-[11px] font-semibold border",
                        obs.severity === "URGENT" || obs.severity === "HIGH"
                          ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                          : obs.severity === "MEDIUM"
                          ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                          : "bg-[#EEF6F9] text-[#0F4C5C] border-[#D3E6ED]"
                      )}
                    >
                      {obs.severity}
                    </span>
                    {obs.carePlanUpdateRecommended && (
                      <span className="px-2 py-0.5 rounded bg-[#F7F0E4] text-[#86602B] border border-[#CEA663]/40 text-[11px] font-semibold">
                        Care Plan Review Recommended
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-[#263044]">{obs.observationNote}</p>
                  {obs.correctiveAction && (
                    <p className="text-xs text-[#475569] bg-[#F7F8FA] px-3 py-2 rounded-lg border border-[#E6EAF0]">
                      <strong>Corrective Action:</strong> {obs.correctiveAction}
                    </p>
                  )}
                  <p className="text-[11px] text-[#667085]">
                    Recorded by {obs.recordedByName} · {obs.state} ·{" "}
                    {obs.createdAtIso ? formatWatDateTime(obs.createdAtIso) : "Recent"}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {(["OPEN", "IN_PROGRESS", "COMPLETED"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={updatingId === obs.id}
                      onClick={() => handleUpdateCorrectiveStatus(obs, st)}
                      className={cn(
                        "px-3 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors",
                        obs.correctiveStatus === st
                          ? st === "COMPLETED"
                            ? "bg-[#15803D] text-white border-[#15803D]"
                            : st === "IN_PROGRESS"
                            ? "bg-[#212E61] text-white border-[#212E61]"
                            : "bg-[#92400E] text-white border-[#92400E]"
                          : "bg-white text-[#475569] border-[#E6EAF0] hover:bg-[#F7F8FA]"
                      )}
                    >
                      {st.replace("_", " ")}
                    </button>
                  ))}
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
   3. RN CARE QUALITY & COMPLIANCE VIEW
   ========================================================================== */
export function RnCareQualityComplianceView({
  rnUser,
  mode = "quality",
}: {
  rnUser: any;
  mode?: "quality" | "compliance";
}) {
  const { clientEnrollments } = useVacsData();
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [careLogs, setCareLogs] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [reprimands, setReprimands] = useState<any[]>([]);
  const location = useLocation();
  const [loading, setLoading] = useState(true);
  const [loadErrors, setLoadErrors] = useState<string[]>([]);
  const [retryTick, setRetryTick] = useState(0);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [watchlistFilter, setWatchlistFilter] = useState<"flagged" | "all">("flagged");

  useEffect(() => {
    setLoadErrors([]);
    setLoading(true);
    const pushErr = (label: string, err: any) => {
      const msg = `${label}: ${err?.message || "Could not load records"}`;
      setLoadErrors((prev) => (prev.includes(msg) ? prev : [...prev, msg]));
    };
    let doneCount = 0;
    const markDone = () => {
      doneCount += 1;
      if (doneCount >= 4) setLoading(false);
    };

    const u1 = onSnapshot(
      query(collection(db, "users"), where("role", "==", "CAREGIVER")),
      (snap) => {
        setCaregivers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        markDone();
      },
      (err) => {
        pushErr("Caregivers", err);
        markDone();
      }
    );
    const u2 = onSnapshot(
      collection(db, "shifts"),
      (snap) => {
        setShifts(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        markDone();
      },
      (err) => {
        pushErr("Shifts", err);
        markDone();
      }
    );
    const u3 = onSnapshot(
      collection(db, "care_logs"),
      (snap) => {
        setCareLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        markDone();
      },
      (err) => {
        pushErr("Care logs", err);
        markDone();
      }
    );
    const u4 = onSnapshot(
      collection(db, "security_incidents"),
      (snap) => {
        setIncidents(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        markDone();
      },
      (err) => {
        pushErr("Incidents", err);
        markDone();
      }
    );

    let active = true;
    (async () => {
      try {
        const headers = await getAuthenticatedHeaders();
        const res = await fetch("/api/reprimands", { headers });
        if (res.ok && active) {
          const data = await res.json();
          if (Array.isArray(data.reprimands)) {
            setReprimands(data.reprimands);
          }
        }
      } catch {
        // non-fatal: fall back to Firestore compliance_strikes field
      }
    })();

    return () => {
      active = false;
      u1();
      u2();
      u3();
      u4();
    };
  }, [retryTick]);

  const ops = useMemo(
    () =>
      computeOperationalMetrics({
        users: caregivers,
        enrollments: clientEnrollments,
        shifts,
        careLogs,
        incidents,
      }),
    [caregivers, clientEnrollments, shifts, careLogs, incidents]
  );

  // Honest percentages: return null when no records exist instead of faking 100%
  const reportTimelinessPct: number | null = useMemo(() => {
    if (careLogs.length === 0) return null;
    const approved = careLogs.filter(
      (l) => l.rnReviewed === true || String(l.reportStatus || "").toUpperCase() === "RN_APPROVED"
    ).length;
    return Math.round((approved / careLogs.length) * 100);
  }, [careLogs]);

  const carePlanAdherencePct: number | null = useMemo(() => {
    if (clientEnrollments.length === 0) return null;
    return Math.round((ops.carePlansApproved / clientEnrollments.length) * 100);
  }, [clientEnrollments.length, ops.carePlansApproved]);

  const incidentResolutionPct: number | null = useMemo(() => {
    if (incidents.length === 0) return null;
    return Math.round((ops.resolvedIncidents / incidents.length) * 100);
  }, [incidents.length, ops.resolvedIncidents]);

  // Build full real standing for every caregiver
  const caregiverStandings = useMemo(() => {
    const activeRepByUid = new Map<string, number>();
    const activeRepByEmail = new Map<string, number>();
    for (const rep of reprimands) {
      if (String(rep?.status || "").toUpperCase() !== "ACTIVE") continue;
      if (rep.staffUid) {
        activeRepByUid.set(rep.staffUid, (activeRepByUid.get(rep.staffUid) || 0) + 1);
      }
      if (rep.staffEmail) {
        const em = String(rep.staffEmail).toLowerCase().trim();
        activeRepByEmail.set(em, (activeRepByEmail.get(em) || 0) + 1);
      }
    }

    return caregivers.map((cg) => {
      const kyc = computeKycCompletion(cg);
      const isManuallyVerified =
        String(cg.verificationStatus || "").toUpperCase() === "VERIFIED";
      const kycCleared =
        (isManuallyVerified && kyc.pct >= 80) ||
        (kyc.pct === 100 && kyc.blockers.length === 0);

      const cgEmail = String(cg.email || "").toLowerCase().trim();
      const serverActiveNotices = Math.max(
        activeRepByUid.get(cg.id) || 0,
        cg.uid ? activeRepByUid.get(cg.uid) || 0 : 0,
        cgEmail ? activeRepByEmail.get(cgEmail) || 0 : 0
      );
      const profileStrikes = Number(cg.compliance_strikes || 0);
      const activeNotices = Math.max(serverActiveNotices, profileStrikes);

      const cgLogs = careLogs.filter(
        (l) =>
          l.caregiverId === cg.id ||
          (cg.uid && l.caregiverId === cg.uid) ||
          (cgEmail && String(l.caregiverEmail || "").toLowerCase().trim() === cgEmail)
      );
      const returnedReports = cgLogs.filter((l) => {
        const st = String(l.reportStatus || "").toUpperCase();
        return st === "RETURNED_FOR_CORRECTION" || st === "REJECTED";
      }).length;
      const approvedReports = cgLogs.filter((l) => {
        const st = String(l.reportStatus || "").toUpperCase();
        return st === "RN_APPROVED" || (!st && l.rnReviewed === true);
      }).length;

      const cgShifts = shifts.filter(
        (s) =>
          s.caregiverId === cg.id ||
          (cg.uid && s.caregiverId === cg.uid)
      );
      const verifiedVisits = cgShifts.filter((s) => {
        const st = String(s.status || "").toUpperCase();
        return (
          s.verifiedAttendance === true ||
          st === "COMPLETED" ||
          st === "COMPLETED_AUTHORIZED_EARLY" ||
          st === "VERIFIED"
        );
      }).length;

      const reasons: string[] = [];
      if (activeNotices > 0) {
        reasons.push(`${activeNotices} active compliance notice${activeNotices === 1 ? "" : "s"}`);
      }
      if (!kycCleared) {
        if (kyc.blockers.length > 0) {
          reasons.push(`Pending verification: ${kyc.blockers.join(", ")}`);
        } else {
          reasons.push(`KYC profile ${kyc.pct}% complete`);
        }
      }
      if (returnedReports > 0) {
        reasons.push(`${returnedReports} returned/rejected report${returnedReports === 1 ? "" : "s"}`);
      }

      const needsAttention = reasons.length > 0;
      const standingLabel =
        activeNotices >= 3
          ? "Critical"
          : activeNotices > 0 || returnedReports > 0
          ? "Action Needed"
          : !kycCleared
          ? "KYC Pending"
          : "Compliant";

      return {
        cg,
        kyc,
        kycCleared,
        activeNotices,
        profileStrikes,
        returnedReports,
        approvedReports,
        totalReports: cgLogs.length,
        verifiedVisits,
        reasons,
        needsAttention,
        standingLabel,
      };
    });
  }, [caregivers, reprimands, careLogs, shifts]);

  const kycReadyCount = caregiverStandings.filter((s) => s.kycCleared).length;
  const kycReadinessPct: number | null =
    caregivers.length > 0 ? Math.round((kycReadyCount / caregivers.length) * 100) : null;

  // Include ALL real measured metrics (including KYC Readiness) in composite score
  const measuredScores = [
    ops.serviceCompliancePct,
    reportTimelinessPct,
    carePlanAdherencePct,
    kycReadinessPct,
    incidentResolutionPct,
  ].filter((v): v is number => v !== null);

  const compositeScore: number | null =
    measuredScores.length > 0
      ? Math.round(measuredScores.reduce((sum, v) => sum + v, 0) / measuredScores.length)
      : null;

  const flaggedStandings = caregiverStandings.filter((s) => s.needsAttention);
  const displayedStandings =
    watchlistFilter === "flagged" ? flaggedStandings : caregiverStandings;

  const handleClearStrike = async (cg: any) => {
    try {
      const nextStrikes = Math.max(0, Number(cg.compliance_strikes || 1) - 1);
      await updateDoc(doc(db, "users", cg.id), {
        compliance_strikes: nextStrikes,
        complianceReviewedAt: new Date().toISOString(),
      });
      await logAudit(
        rnUser?.email || "rn-supervisor",
        "RN_COMPLIANCE_REVIEW",
        `Cleared compliance notice for caregiver ${cg.fullName || cg.email} (${nextStrikes} remaining).`,
        cg.branchId || "owerri"
      );
      setFeedback({ type: "ok", text: `Updated standing for ${cg.fullName || cg.email}.` });
      setTimeout(() => setFeedback(null), 3500);
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Could not update standing." });
    }
  };

  const portalBasePath = location.pathname.startsWith("/admin/superadmin")
    ? "/admin/superadmin"
    : location.pathname.startsWith("/admin/rn")
    ? "/admin/rn"
    : "/admin/rm";
  const kycLinkBase = `${portalBasePath}/staff`;

  const formatPct = (v: number | null) => (v === null ? "—" : `${v}%`);

  const scrollToReadinessTable = () => {
    setWatchlistFilter(kycReadinessPct !== null && kycReadinessPct < 100 ? "flagged" : "all");
    document.getElementById("staff-readiness-table")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl sm:text-[26px] font-bold text-[#212E61] tracking-tight">
            {mode === "compliance"
              ? "Care Compliance & Procedure Standards"
              : "Care Quality Oversight & Supervision"}
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            {mode === "compliance"
              ? "Real-time SOP compliance, credential readiness, report reviews, and caregiver standing from your live database."
              : "Live quality benchmarks computed from verified visits, care plans, KYC clearance, reports, and incidents."}
          </p>
        </div>
        {loading && (
          <span className="text-xs font-semibold text-[#667085] shrink-0">
            Syncing live records...
          </span>
        )}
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
            className="h-8 px-3 rounded-lg text-xs font-semibold bg-white border-[#FECACA] text-[#991B1B] gap-1.5 shrink-0"
          >
            <RefreshCw size={13} /> Retry
          </Button>
        </div>
      )}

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

      {/* Top 4 KPI Cards — Real database ratios only, clickable to drill down */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiStatCard
          label="Attendance Compliance"
          value={formatPct(ops.serviceCompliancePct)}
          subtext={
            ops.completedVisits + ops.missedVisits > 0
              ? `${ops.completedVisits} verified · ${ops.missedVisits} missed`
              : `${ops.scheduledVisits} scheduled · none verified yet`
          }
          icon={CheckCircle2}
          to={`${portalBasePath}/care-log`}
          tone={
            ops.serviceCompliancePct === null
              ? "navy"
              : ops.serviceCompliancePct >= 85
              ? "mint"
              : ops.serviceCompliancePct >= 60
              ? "gold"
              : "rose"
          }
        />
        <KpiStatCard
          label="RN Report Approval"
          value={formatPct(reportTimelinessPct)}
          subtext={
            ops.totalReports > 0
              ? `${ops.reportsRnApproved} of ${ops.totalReports} reports approved`
              : "No care reports submitted yet"
          }
          icon={ClipboardCheck}
          to={`${portalBasePath}/care-log?status=APPROVED`}
          tone={
            reportTimelinessPct === null
              ? "navy"
              : reportTimelinessPct >= 85
              ? "mint"
              : reportTimelinessPct >= 60
              ? "gold"
              : "rose"
          }
        />
        <KpiStatCard
          label="Caregiver KYC Ready"
          value={formatPct(kycReadinessPct)}
          subtext={
            caregivers.length > 0
              ? `${kycReadyCount} of ${caregivers.length} fully cleared`
              : "No caregivers on roster yet"
          }
          icon={UserCheck}
          onClick={scrollToReadinessTable}
          tone={
            kycReadinessPct === null
              ? "teal"
              : kycReadinessPct >= 85
              ? "mint"
              : kycReadinessPct >= 60
              ? "gold"
              : "rose"
          }
        />
        <KpiStatCard
          label="Incident Resolution"
          value={formatPct(incidentResolutionPct)}
          subtext={
            incidents.length > 0
              ? `${ops.resolvedIncidents} of ${incidents.length} resolved · ${ops.openIncidents} open`
              : "No incidents recorded yet"
          }
          icon={ShieldAlert}
          to={`${portalBasePath}/security`}
          tone={
            incidentResolutionPct === null
              ? "teal"
              : incidentResolutionPct >= 85
              ? "mint"
              : incidentResolutionPct >= 60
              ? "gold"
              : "rose"
          }
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#212E61]">Care Quality Benchmark</h3>
            <span className="text-xs font-medium text-[#667085]">
              {measuredScores.length} of 5 metrics active
            </span>
          </div>
          <QualityScoreRing
            scorePct={compositeScore}
            items={[
              {
                label: "Care Plan Readiness",
                valuePct: carePlanAdherencePct,
                detail:
                  clientEnrollments.length > 0
                    ? `${ops.carePlansApproved} of ${clientEnrollments.length} care plans ready`
                    : "No enrollments recorded yet",
              },
              {
                label: "Report Review Completion",
                valuePct: reportTimelinessPct,
                detail:
                  ops.totalReports > 0
                    ? `${ops.reportsRnApproved} of ${ops.totalReports} reports approved`
                    : "No care reports submitted yet",
              },
              {
                label: "Attendance & SOP Adherence",
                valuePct: ops.serviceCompliancePct,
                detail:
                  ops.completedVisits + ops.missedVisits > 0
                    ? `${ops.completedVisits} verified of ${ops.completedVisits + ops.missedVisits} evaluated`
                    : "No completed or missed visits yet",
              },
              {
                label: "Caregiver KYC Clearance",
                valuePct: kycReadinessPct,
                detail:
                  caregivers.length > 0
                    ? `${kycReadyCount} of ${caregivers.length} caregivers cleared`
                    : "No caregivers on roster yet",
              },
              {
                label: "Incident Follow-Up Rate",
                valuePct: incidentResolutionPct,
                detail:
                  incidents.length > 0
                    ? `${ops.resolvedIncidents} of ${incidents.length} incidents closed`
                    : "No incidents recorded yet",
              },
            ]}
          />
          <p className="text-xs text-[#667085] pt-2 border-t border-[#F1F5F9]">
            The overall Quality Score averages only metrics with real records in the database. Missing categories show &ldquo;—&rdquo; instead of defaulting to 100%.
          </p>
        </div>

        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#212E61]">Caregiver Compliance Watchlist</h3>
              <p className="text-xs text-[#667085]">
                Includes incomplete KYC, pending guarantors, returned reports, and active notices.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F1F5F9] border border-[#E6EAF0]">
              <button
                type="button"
                onClick={() => setWatchlistFilter("flagged")}
                className={cn(
                  "px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors",
                  watchlistFilter === "flagged"
                    ? "bg-[#212E61] text-white"
                    : "text-[#667085] hover:text-[#212E61]"
                )}
              >
                Flagged ({flaggedStandings.length})
              </button>
              <button
                type="button"
                onClick={() => setWatchlistFilter("all")}
                className={cn(
                  "px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors",
                  watchlistFilter === "all"
                    ? "bg-[#212E61] text-white"
                    : "text-[#667085] hover:text-[#212E61]"
                )}
              >
                All ({caregiverStandings.length})
              </button>
            </div>
          </div>

          {caregiverStandings.length === 0 ? (
            <div className="p-6 rounded-xl bg-[#F7F8FA] border border-dashed border-[#E6EAF0] text-center space-y-1">
              <UserCheck size={24} className="text-[#94A3B8] mx-auto" />
              <p className="text-sm font-bold text-[#263044]">No Caregivers Found</p>
              <p className="text-xs text-[#667085]">Add or approve caregivers to track compliance standing.</p>
            </div>
          ) : displayedStandings.length === 0 ? (
            <div className="p-6 rounded-xl bg-[#EEF8F2] border border-[#D0EBDC] text-center space-y-1">
              <ShieldCheck size={24} className="text-[#15803D] mx-auto" />
              <p className="text-sm font-bold text-[#212E61]">All Caregivers Compliant</p>
              <p className="text-xs text-[#667085]">
                All {caregiverStandings.length} caregivers are KYC cleared with zero active notices or returned reports.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {displayedStandings.map((item) => {
                const { cg, kyc, activeNotices, profileStrikes, reasons, standingLabel, needsAttention } = item;
                return (
                  <div
                    key={cg.id}
                    className={cn(
                      "p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3",
                      standingLabel === "Critical"
                        ? "bg-[#FEF2F2] border-[#FECACA]"
                        : needsAttention
                        ? "bg-[#FFFBEB] border-[#FDE68A]"
                        : "bg-[#EEF8F2] border-[#D0EBDC]"
                    )}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-[#212E61] truncate">
                          {cg.fullName || cg.email}
                        </p>
                        <span
                          className={cn(
                            "px-2 py-0.5 rounded-md text-[11px] font-semibold border",
                            standingLabel === "Critical"
                              ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                              : standingLabel === "Action Needed"
                              ? "bg-[#FFEDD5] text-[#9A3412] border-[#FED7AA]"
                              : standingLabel === "KYC Pending"
                              ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                              : "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                          )}
                        >
                          {standingLabel}
                        </span>
                      </div>
                      <p className="text-xs text-[#475569]">
                        {formatCaregiverRank(cg.rank, cg.tier)} · KYC {kyc.pct}% · {item.verifiedVisits} verified visit{item.verifiedVisits === 1 ? "" : "s"}
                      </p>
                      {reasons.length > 0 && (
                        <p className="text-xs font-medium text-[#92400E]">
                          {reasons.join(" · ")}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {profileStrikes > 0 && (
                        <Button
                          size="sm"
                          onClick={() => handleClearStrike(cg)}
                          className="h-8 px-3 rounded-lg text-xs font-semibold"
                        >
                          Clear 1 Notice
                        </Button>
                      )}
                      {activeNotices > 0 && profileStrikes === 0 && (
                        <span className="text-[11px] font-semibold text-[#991B1B]">
                          {activeNotices} HR Warning{activeNotices === 1 ? "" : "s"}
                        </span>
                      )}
                      <Link
                        to={`${kycLinkBase}?id=${encodeURIComponent(cg.id)}`}
                        className="px-3 py-1.5 rounded-lg bg-white border border-[#E6EAF0] text-xs font-semibold text-[#212E61] hover:bg-[#F7F8FA]"
                      >
                        Review Profile
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Structured Caregiver Compliance Table */}
      {caregiverStandings.length > 0 && (
        <div id="staff-readiness-table" className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden scroll-mt-4">
          <div className="p-4 sm:p-5 border-b border-[#E6EAF0] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#212E61]">Staff Readiness Breakdown</h3>
              <p className="text-xs text-[#667085]">
                Every caregiver&apos;s verified credentials, visits, reports, and compliance notices in one view.
              </p>
            </div>
            <span className="text-xs font-semibold text-[#667085] tabular-nums">
              {kycReadyCount} of {caregiverStandings.length} cleared
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[#475569] border-b border-[#E6EAF0]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Caregiver</th>
                  <th className="py-3 px-4 font-semibold">KYC Ready</th>
                  <th className="py-3 px-4 font-semibold">Guarantors</th>
                  <th className="py-3 px-4 font-semibold">Verified Visits</th>
                  <th className="py-3 px-4 font-semibold">Care Reports</th>
                  <th className="py-3 px-4 font-semibold">Notices</th>
                  <th className="py-3 px-4 font-semibold">Standing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {caregiverStandings.map((item) => {
                  const guarantorStatus = String(item.cg.guarantorStatus || "PENDING").toUpperCase();
                  return (
                    <tr key={item.cg.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#212E61]">
                          {item.cg.fullName || item.cg.email}
                        </p>
                        <p className="text-[11px] text-[#667085]">
                          {formatCaregiverRank(item.cg.rank, item.cg.tier)}
                        </p>
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        <span
                          className={cn(
                            "font-semibold",
                            item.kycCleared ? "text-[#15803D]" : "text-[#92400E]"
                          )}
                        >
                          {item.kyc.pct}%
                        </span>
                        {item.kyc.blockers.length > 0 && (
                          <p className="text-[11px] text-[#667085]">
                            Missing: {item.kyc.blockers.join(", ")}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={cn(
                            "px-2 py-0.5 rounded-md border text-[11px] font-semibold",
                            guarantorStatus === "VERIFIED"
                              ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                              : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                          )}
                        >
                          {guarantorStatus === "VERIFIED" ? "Verified" : "Pending"}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-semibold text-[#263044] tabular-nums">
                        {item.verifiedVisits}
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        <span className="font-semibold text-[#263044]">
                          {item.approvedReports}/{item.totalReports}
                        </span>
                        {item.returnedReports > 0 && (
                          <span className="ml-1.5 text-[11px] font-semibold text-[#991B1B]">
                            ({item.returnedReports} returned)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-semibold tabular-nums text-[#263044]">
                        {item.activeNotices}
                      </td>
                      <td className="py-3 px-4">
                        <Link
                          to={`${kycLinkBase}?id=${encodeURIComponent(item.cg.id)}`}
                          className={cn(
                            "inline-flex items-center px-2.5 py-1 rounded-md border text-[11px] font-semibold hover:underline",
                            item.standingLabel === "Compliant"
                              ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                              : item.standingLabel === "Critical"
                              ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                              : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                          )}
                        >
                          {item.standingLabel}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   4. RN OVERSIGHT REPORTS VIEW (LIVE METRICS + DRILLDOWN + MATCHING CSV)
   ========================================================================== */
type OversightFilter = "ALL" | "RN_APPROVED" | "PENDING" | "RETURNED" | "OBSERVATIONS";

function safeCsvField(value: unknown): string {
  const raw = String(value ?? "").replace(/\r?\n/g, " ");
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function normalizeCareLogStatus(log: any): string {
  const st = String(log?.reportStatus || "").toUpperCase().trim();
  if (st) return st;
  return log?.rnReviewed === true ? "RN_APPROVED" : "SUBMITTED";
}

export function RnOversightReportsView({
  rnUser,
  basePath,
}: {
  rnUser?: any;
  basePath?: string;
} = {}) {
  const location = useLocation();
  const { clientEnrollments } = useVacsData();
  const [careLogs, setCareLogs] = useState<any[]>([]);
  const [serverReviews, setServerReviews] = useState<Record<string, any>>({});
  const [shifts, setShifts] = useState<any[]>([]);
  const [observations, setObservations] = useState<CareObservationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadErrors, setLoadErrors] = useState<string[]>([]);
  const [retryTick, setRetryTick] = useState(0);
  const [activeFilter, setActiveFilter] = useState<OversightFilter>("ALL");
  const [stateFilter, setStateFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const effectiveBasePath =
    basePath ||
    (location.pathname.startsWith("/admin/superadmin")
      ? "/admin/superadmin"
      : location.pathname.startsWith("/admin/rn")
      ? "/admin/rn"
      : "/admin/rm");

  useEffect(() => {
    setLoadErrors([]);
    setLoading(true);
    let active = true;
    let settled = 0;
    const markSettled = () => {
      settled += 1;
      if (settled >= 3 && active) setLoading(false);
    };
    const pushErr = (label: string, err: any) => {
      const msg = `${label}: ${err?.message || "Could not load records"}`;
      if (!active) return;
      setLoadErrors((prev) => (prev.includes(msg) ? prev : [...prev, msg]));
    };

    const u1 = onSnapshot(
      collection(db, "care_logs"),
      (s) => {
        setCareLogs(s.docs.map((d) => ({ id: d.id, ...d.data() })));
        markSettled();
      },
      (err) => {
        pushErr("Service reports", err);
        markSettled();
      }
    );
    const u2 = onSnapshot(
      collection(db, "shifts"),
      (s) => {
        setShifts(s.docs.map((d) => ({ id: d.id, ...d.data() })));
        markSettled();
      },
      (err) => {
        pushErr("Shifts", err);
        markSettled();
      }
    );
    const u3 = onSnapshot(
      collection(db, "care_observations"),
      (s) => {
        const fsObs = s.docs.map((d) => ({ id: d.id, ...d.data() } as CareObservationRecord));
        setObservations((prev) => {
          const map = new Map<string, CareObservationRecord>();
          prev.forEach((o) => map.set(o.id, o));
          fsObs.forEach((o) => map.set(o.id, o));
          return Array.from(map.values()).sort(
            (a, b) => Date.parse(b.createdAtIso || "") - Date.parse(a.createdAtIso || "")
          );
        });
        markSettled();
      },
      (err) => {
        pushErr("Care observations", err);
        markSettled();
      }
    );

    (async () => {
      try {
        const headers = await getAuthenticatedHeaders();
        const [obsRes, revRes] = await Promise.all([
          fetch("/api/rn/observations", { headers }),
          fetch("/api/reports/service", { headers }),
        ]);

        if (obsRes.ok && active) {
          const data = await obsRes.json();
          if (Array.isArray(data.observations)) {
            setObservations((prev) => {
              const map = new Map<string, CareObservationRecord>();
              prev.forEach((o) => map.set(o.id, o));
              data.observations.forEach((o: CareObservationRecord) => map.set(o.id, o));
              return Array.from(map.values()).sort(
                (a, b) => Date.parse(b.createdAtIso || "") - Date.parse(a.createdAtIso || "")
              );
            });
          }
        } else if (active && !obsRes.ok) {
          pushErr("Observations API", { message: `HTTP ${obsRes.status}` });
        }

        if (revRes.ok && active) {
          const revData = await revRes.json();
          const map: Record<string, any> = {};
          for (const r of revData.reviews || []) {
            if (r.logId) map[r.logId] = r;
          }
          setServerReviews(map);
        } else if (active && !revRes.ok) {
          pushErr("Report reviews API", { message: `HTTP ${revRes.status}` });
        }
      } catch (err: any) {
        pushErr("Oversight API", err);
      }
    })();

    return () => {
      active = false;
      u1();
      u2();
      u3();
    };
  }, [retryTick]);

  const mergedLogs = useMemo(() => {
    return careLogs.map((log) => {
      const srv = serverReviews[log.id];
      const base = srv
        ? {
            ...log,
            reportStatus: log.reportStatus || srv.reportStatus,
            rnReviewedBy: log.rnReviewedBy || srv.rnReviewedBy,
            rnReviewedAt: log.rnReviewedAt || srv.rnReviewedAt,
            rnNote: log.rnNote || srv.rnNote,
          }
        : log;
      return {
        ...base,
        _state: deriveRecordState(base) || "Unspecified",
        _status: normalizeCareLogStatus(base),
      };
    });
  }, [careLogs, serverReviews]);

  const scopedLogs = useMemo(
    () =>
      rnUser
        ? mergedLogs.filter((l) => isBeneficiaryUnderRnOversight(l, rnUser))
        : mergedLogs,
    [mergedLogs, rnUser]
  );

  const availableStates = useMemo(() => {
    const set = new Set<string>();
    scopedLogs.forEach((l) => set.add(l._state));
    observations.forEach((o) => {
      if (o.state) set.add(o.state);
    });
    return Array.from(set).sort();
  }, [scopedLogs, observations]);

  const stateFilteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedLogs.filter((l) => {
      if (stateFilter !== "ALL" && l._state !== stateFilter) return false;
      if (!q) return true;
      const hay = `${l.clientName || ""} ${l.caregiverName || ""} ${l._state} ${l.notes || ""} ${l._status}`.toLowerCase();
      return hay.includes(q);
    });
  }, [scopedLogs, stateFilter, searchQuery]);

  const stateFilteredObservations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return observations.filter((o) => {
      if (stateFilter !== "ALL" && (o.state || "Unspecified") !== stateFilter) return false;
      if (!q) return true;
      const hay = `${o.beneficiaryName || ""} ${o.caregiverName || ""} ${o.state || ""} ${o.observationNote || ""} ${o.correctiveStatus || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [observations, stateFilter, searchQuery]);

  const ops = useMemo(
    () =>
      computeOperationalMetrics({
        enrollments: clientEnrollments,
        shifts,
        careLogs: stateFilteredLogs,
      }),
    [clientEnrollments, shifts, stateFilteredLogs]
  );

  // Build exact row sets so card counts, table rows, and CSV export ALWAYS match 1:1
  const reportRows = useMemo(() => {
    const toUnified = (l: any) => ({
      id: l.id,
      type: "Service Report" as const,
      recipient: l.clientName || "Unnamed Recipient",
      staff: l.caregiverName || "Caregiver",
      state: l._state,
      status: l._status,
      timestamp: l.watTimestamp || l.timestamp || "",
      summary: l.notes || l.rnNote || "—",
    });
    return {
      approved: stateFilteredLogs.filter((l) => l._status === "RN_APPROVED").map(toUnified),
      pending: stateFilteredLogs
        .filter((l) => l._status === "SUBMITTED" || l._status === "COORDINATOR_REVIEWED" || (!["RN_APPROVED", "RETURNED_FOR_CORRECTION", "REJECTED"].includes(l._status)))
        .map(toUnified),
      returned: stateFilteredLogs
        .filter((l) => l._status === "RETURNED_FOR_CORRECTION" || l._status === "REJECTED")
        .map(toUnified),
      observations: stateFilteredObservations.map((o) => ({
        id: o.id,
        type: "RN Observation" as const,
        recipient: o.beneficiaryName || "Care Recipient",
        staff: o.caregiverName || o.recordedByName || "RN Supervisor",
        state: o.state || "Unspecified",
        status: o.correctiveStatus || "OPEN",
        timestamp: o.createdAtIso || "",
        summary: o.observationNote || "—",
      })),
    };
  }, [stateFilteredLogs, stateFilteredObservations]);

  const visibleRows = useMemo(() => {
    if (activeFilter === "RN_APPROVED") return reportRows.approved;
    if (activeFilter === "PENDING") return reportRows.pending;
    if (activeFilter === "RETURNED") return reportRows.returned;
    if (activeFilter === "OBSERVATIONS") return reportRows.observations;
    return [
      ...reportRows.observations,
      ...reportRows.pending,
      ...reportRows.returned,
      ...reportRows.approved,
    ];
  }, [activeFilter, reportRows]);

  const approvalRatePct =
    stateFilteredLogs.length > 0
      ? Math.round((reportRows.approved.length / stateFilteredLogs.length) * 100)
      : null;

  const activeFilterLabel: Record<OversightFilter, string> = {
    ALL: "All Oversight Records",
    RN_APPROVED: "Reports RN Approved",
    PENDING: "Reports Pending RN Review",
    RETURNED: "Returned / Rejected Reports",
    OBSERVATIONS: "Care Observations Logged",
  };

  const deepLinkForFilter: Record<OversightFilter, string> = {
    ALL: `${effectiveBasePath}/care-log`,
    RN_APPROVED: `${effectiveBasePath}/care-log?status=APPROVED`,
    PENDING: `${effectiveBasePath}/care-log?status=PENDING`,
    RETURNED: `${effectiveBasePath}/care-log?status=RETURNED`,
    OBSERVATIONS: `${effectiveBasePath}/observations`,
  };

  const exportOversightCsv = () => {
    const header = ["Type", "Record ID", "Recipient", "Staff", "State", "Status", "Timestamp", "Summary"]
      .map(safeCsvField)
      .join(",");
    const rows = visibleRows.map((row) =>
      [row.type, row.id, row.recipient, row.staff, row.state, row.status, row.timestamp, row.summary]
        .map(safeCsvField)
        .join(",")
    );
    const blob = new Blob([[header, ...rows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const slug = activeFilter.toLowerCase();
    a.download = `vacs-rn-oversight-${slug}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-[26px] font-bold text-[#212E61] tracking-tight">
            RN Oversight Summary Reports
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Click any summary card to inspect the exact records behind the count. CSV export matches your active filter.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setRetryTick((t) => t + 1)}
            className="h-10 px-3.5 rounded-xl text-xs font-semibold gap-1.5"
          >
            <RefreshCw size={14} className={cn(loading && "animate-spin")} />
            Refresh
          </Button>
          <Button
            type="button"
            onClick={exportOversightCsv}
            disabled={visibleRows.length === 0}
            className="h-10 px-4 rounded-xl bg-[#212E61] text-white text-xs font-semibold gap-1.5"
          >
            <Download size={15} /> Export Oversight CSV ({visibleRows.length})
          </Button>
        </div>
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
            className="h-8 px-3 rounded-lg text-xs font-semibold bg-white border-[#FECACA] text-[#991B1B] gap-1.5 shrink-0"
          >
            <RefreshCw size={13} /> Retry
          </Button>
        </div>
      )}

      {/* Interactive Drillable KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={cn("rounded-2xl transition-all", activeFilter === "RN_APPROVED" && "ring-2 ring-[#15803D] ring-offset-2")}>
          <KpiStatCard
            label="Reports RN Approved"
            value={loading ? "—" : reportRows.approved.length}
            subtext={
              approvalRatePct === null
                ? "No reports submitted yet"
                : `${approvalRatePct}% of ${stateFilteredLogs.length} reports`
            }
            icon={CheckCircle2}
            tone="mint"
            onClick={() => setActiveFilter((prev) => (prev === "RN_APPROVED" ? "ALL" : "RN_APPROVED"))}
          />
        </div>
        <div className={cn("rounded-2xl transition-all", activeFilter === "PENDING" && "ring-2 ring-[#CEA663] ring-offset-2")}>
          <KpiStatCard
            label="Reports Pending RN"
            value={loading ? "—" : reportRows.pending.length}
            subtext={ops.reportsCoordinatorReviewed > 0 ? `${ops.reportsCoordinatorReviewed} routed by coordinator` : "Click to inspect queue"}
            icon={FileText}
            tone="gold"
            onClick={() => setActiveFilter((prev) => (prev === "PENDING" ? "ALL" : "PENDING"))}
          />
        </div>
        <div className={cn("rounded-2xl transition-all", activeFilter === "RETURNED" && "ring-2 ring-[#991B1B] ring-offset-2")}>
          <KpiStatCard
            label="Returned / Rejected"
            value={loading ? "—" : reportRows.returned.length}
            subtext="Correction requested"
            icon={AlertTriangle}
            tone="rose"
            onClick={() => setActiveFilter((prev) => (prev === "RETURNED" ? "ALL" : "RETURNED"))}
          />
        </div>
        <div className={cn("rounded-2xl transition-all", activeFilter === "OBSERVATIONS" && "ring-2 ring-[#212E61] ring-offset-2")}>
          <KpiStatCard
            label="Care Observations Logged"
            value={loading ? "—" : reportRows.observations.length}
            subtext="Supervision log"
            icon={HeartHandshake}
            tone="navy"
            onClick={() => setActiveFilter((prev) => (prev === "OBSERVATIONS" ? "ALL" : "OBSERVATIONS"))}
          />
        </div>
      </div>

      {/* Filters & Underlying Live Records Table (1:1 Match with Card Counts & CSV) */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E6EAF0] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-[#212E61]">
                {activeFilterLabel[activeFilter]} ({visibleRows.length})
              </h3>
              {activeFilter !== "ALL" && (
                <button
                  type="button"
                  onClick={() => setActiveFilter("ALL")}
                  className="text-xs font-semibold text-[#667085] hover:text-[#212E61] underline cursor-pointer"
                >
                  Show All
                </button>
              )}
            </div>
            <p className="text-xs text-[#667085]">
              Showing exact live database records matching your selected card and filters.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {availableStates.length > 1 && (
              <select
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value)}
                className="h-9 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-medium text-[#263044]"
                aria-label="Filter by state"
              >
                <option value="ALL">All States</option>
                {availableStates.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            )}
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search recipient, staff, note..."
              className="h-9 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs text-[#263044] outline-none focus:border-[#212E61] w-full sm:w-56"
            />
            <Link
              to={deepLinkForFilter[activeFilter]}
              className="inline-flex items-center h-9 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs font-semibold text-[#212E61] hover:bg-[#F7F8FA] whitespace-nowrap"
            >
              Open Full Queue →
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-[#667085]">
            Loading live oversight records...
          </div>
        ) : visibleRows.length === 0 ? (
          <div className="p-10 text-center space-y-1.5">
            <p className="text-sm font-bold text-[#212E61]">
              {loadErrors.length > 0
                ? "Could not load records due to a connection or permission issue"
                : "No records match this selection yet"}
            </p>
            <p className="text-xs text-[#667085]">
              {loadErrors.length > 0
                ? "Use the Retry button above to reload live records."
                : "Submit a care report or record an RN observation to populate this view."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[720px]">
              <thead className="bg-[#F8FAFC] text-[#475569] border-b border-[#E6EAF0]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Type</th>
                  <th className="py-3 px-4 font-semibold">Care Recipient</th>
                  <th className="py-3 px-4 font-semibold">Staff</th>
                  <th className="py-3 px-4 font-semibold">State</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Timestamp</th>
                  <th className="py-3 px-4 font-semibold">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {visibleRows.map((row) => (
                  <tr key={`${row.type}-${row.id}`} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-4 whitespace-nowrap font-semibold text-[#212E61]">
                      {row.type}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#263044]">{row.recipient}</td>
                    <td className="py-3 px-4 text-[#475569]">{row.staff}</td>
                    <td className="py-3 px-4 text-[#475569] whitespace-nowrap">{row.state}</td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-md border text-[11px] font-semibold",
                          row.status === "RN_APPROVED" || row.status === "COMPLETED"
                            ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                            : row.status === "RETURNED_FOR_CORRECTION" || row.status === "REJECTED"
                            ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                            : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                        )}
                      >
                        {row.status.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-[#667085] whitespace-nowrap tabular-nums">
                      {row.timestamp
                        ? row.timestamp.includes("T")
                          ? formatWatDateTime(row.timestamp)
                          : row.timestamp
                        : "—"}
                    </td>
                    <td className="py-3 px-4 text-[#475569] max-w-xs truncate" title={row.summary}>
                      {row.summary}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ==========================================================================
   5. RN SETTINGS & SCOPE BOUNDARY VIEW
   ========================================================================== */
export function RnSettingsView({ rnUser }: { rnUser: any }) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl sm:text-[26px] font-bold text-[#212E61] tracking-tight">
          RN Oversight Preferences &amp; Role Scope
        </h2>
        <p className="text-sm text-[#667085] mt-1">
          Verify your supervision scope, assigned state coverage, and VACS non-medical oversight boundaries.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-3">
          <h3 className="text-base font-bold text-[#212E61]">RN Supervisor Profile</h3>
          <div className="text-sm space-y-2 text-[#475569]">
            <p>
              <strong>Name:</strong> {rnUser?.fullName || "RN Supervisor"}
            </p>
            <p>
              <strong>Email:</strong> {rnUser?.email || auth.currentUser?.email || "—"}
            </p>
            <p>
              <strong>Oversight Coverage:</strong> {rnUser?.assignedState || "Multi-State Quality Oversight"}
            </p>
          </div>
        </div>

        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-[#212E61]">
            <Lock size={18} />
            <h3 className="text-base font-bold">Role Access &amp; Compliance Boundaries</h3>
          </div>
          <ul className="text-xs text-[#475569] space-y-2 list-disc pl-4">
            <li>Authorized to approve, reject, or return caregiver service reports and review care plans.</li>
            <li>Authorized to record non-medical observations, monitor caregiver standing, and escalate emergencies.</li>
            <li>Payroll payouts, client invoicing, and Super Admin account setup are handled by the HR &amp; Payroll Manager and Super Admin.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   6. EXPLICIT RESTRICTED ACCESS GUARD (PAYROLL / PLATFORM BILLING)
   ========================================================================== */
export function RnRestrictedFinanceNotice() {
  return (
    <div className="max-w-xl mx-auto my-8 bg-white border border-[#E6EAF0] rounded-2xl p-8 text-center space-y-4">
      <div className="w-12 h-12 rounded-2xl bg-[#FEF3C7] text-[#92400E] flex items-center justify-center mx-auto">
        <Lock size={24} />
      </div>
      <h3 className="text-lg font-bold text-[#212E61]">
        Restricted Access: Payroll &amp; Billing Controls Excluded
      </h3>
      <p className="text-sm text-[#667085] leading-relaxed">
        RN Oversight focuses exclusively on care quality, service report approvals, care plan reviews, and caregiver supervision. Payroll approvals and billing controls belong to the HR &amp; Payroll Manager &amp; Super Admin.
      </p>
      <Link to="/admin/rm">
        <Button className="h-10 px-5 rounded-xl bg-[#212E61] text-white text-xs font-semibold">
          Return to RN Overview
        </Button>
      </Link>
    </div>
  );
}
