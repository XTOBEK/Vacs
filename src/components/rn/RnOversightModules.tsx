import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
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

  const loadServerObservations = async () => {
    try {
      const headers = await getAuthenticatedHeaders();
      const res = await fetch("/api/rn/observations", { headers });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.observations)) {
          setObservations(data.observations);
        }
      }
    } catch {
      // Firestore listener remains active fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadServerObservations();

    const unsubObs = onSnapshot(
      collection(db, "care_observations"),
      (snap) => {
        const fsList = snap.docs.map((d) => ({ id: d.id, ...d.data() } as CareObservationRecord));
        if (fsList.length > 0) {
          setObservations((prev) => {
            const map = new Map<string, CareObservationRecord>();
            prev.forEach((o) => map.set(o.id, o));
            fsList.forEach((o) => map.set(o.id, o));
            return Array.from(map.values()).sort(
              (a, b) => Date.parse(b.createdAtIso || "") - Date.parse(a.createdAtIso || "")
            );
          });
        }
        setLoading(false);
      },
      () => setLoading(false)
    );

    const unsubClients = onSnapshot(
      collection(db, "clients"),
      (snap) => setClients(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    const unsubCg = onSnapshot(
      query(collection(db, "users"), where("role", "==", "CAREGIVER")),
      (snap) => setCaregivers(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );

    return () => {
      unsubObs();
      unsubClients();
      unsubCg();
    };
  }, []);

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
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    const u1 = onSnapshot(
      query(collection(db, "users"), where("role", "==", "CAREGIVER")),
      (snap) => setCaregivers(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    const u2 = onSnapshot(
      collection(db, "shifts"),
      (snap) => setShifts(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    const u3 = onSnapshot(
      collection(db, "care_logs"),
      (snap) => setCareLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    const u4 = onSnapshot(
      collection(db, "security_incidents"),
      (snap) => setIncidents(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, []);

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

  const reportTimelinessPct = useMemo(() => {
    if (careLogs.length === 0) return 100;
    const approved = careLogs.filter(
      (l) => l.rnReviewed === true || l.reportStatus === "RN_APPROVED"
    ).length;
    return Math.round((approved / careLogs.length) * 100);
  }, [careLogs]);

  const carePlanAdherencePct = useMemo(() => {
    if (clientEnrollments.length === 0) return 100;
    return Math.round((ops.carePlansApproved / Math.max(1, clientEnrollments.length)) * 100) || 100;
  }, [clientEnrollments.length, ops.carePlansApproved]);

  const incidentResolutionPct = useMemo(() => {
    if (incidents.length === 0) return 100;
    return Math.round((ops.resolvedIncidents / incidents.length) * 100);
  }, [incidents.length, ops.resolvedIncidents]);

  const kycReadyCount = caregivers.filter((c) => computeKycCompletion(c).pct >= 80).length;
  const kycReadinessPct = caregivers.length
    ? Math.round((kycReadyCount / caregivers.length) * 100)
    : 100;

  const compositeScore = Math.round(
    (ops.serviceCompliancePct +
      reportTimelinessPct +
      carePlanAdherencePct +
      incidentResolutionPct) /
      4
  );

  const watchlist = caregivers.filter((c) => (c.compliance_strikes || 0) > 0);

  const handleClearStrike = async (cg: any) => {
    try {
      const nextStrikes = Math.max(0, (cg.compliance_strikes || 1) - 1);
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
      setFeedback(`Updated standing for ${cg.fullName || cg.email}.`);
      setTimeout(() => setFeedback(null), 3500);
    } catch (err: any) {
      setFeedback(err?.message || "Could not update standing.");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl sm:text-[26px] font-bold text-[#212E61] tracking-tight">
          {mode === "compliance"
            ? "Care Compliance & Procedure Standards"
            : "Care Quality Oversight & Supervision"}
        </h2>
        <p className="text-sm text-[#667085] mt-1">
          {mode === "compliance"
            ? "Monitor VACS care SOP compliance, credential readiness, and caregiver corrective standing."
            : "Live care quality benchmarks derived from verified visit attendance, report reviews, and incident resolution."}
        </p>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-xs font-semibold">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiStatCard label="Attendance Compliance" value={`${ops.serviceCompliancePct}%`} subtext={`${ops.completedVisits} verified visits`} icon={CheckCircle2} tone="mint" />
        <KpiStatCard label="RN Report Approval" value={`${reportTimelinessPct}%`} subtext={`${ops.reportsRnApproved} of ${ops.totalReports} reports`} icon={ClipboardCheck} tone="navy" />
        <KpiStatCard label="Caregiver KYC Ready" value={`${kycReadinessPct}%`} subtext={`${kycReadyCount} of ${caregivers.length} cleared`} icon={UserCheck} tone="teal" />
        <KpiStatCard label="Incident Resolution" value={`${incidentResolutionPct}%`} subtext={`${ops.openIncidents} open escalations`} icon={ShieldAlert} tone="gold" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
          <h3 className="text-base font-bold text-[#212E61]">Care Quality Benchmark</h3>
          <QualityScoreRing
            scorePct={compositeScore}
            items={[
              { label: "Care Plan Readiness", valuePct: carePlanAdherencePct },
              { label: "Report Review Completion", valuePct: reportTimelinessPct },
              { label: "Attendance & SOP Adherence", valuePct: ops.serviceCompliancePct },
              { label: "Incident Follow-Up Rate", valuePct: incidentResolutionPct },
            ]}
          />
        </div>

        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#212E61]">Caregiver Compliance Watchlist</h3>
            <span className="text-xs font-semibold text-[#667085]">
              {watchlist.length} Flagged
            </span>
          </div>
          {watchlist.length === 0 ? (
            <div className="p-6 rounded-xl bg-[#EEF8F2] border border-[#D0EBDC] text-center space-y-1">
              <ShieldCheck size={24} className="text-[#15803D] mx-auto" />
              <p className="text-sm font-bold text-[#212E61]">All Caregivers Compliant</p>
              <p className="text-xs text-[#667085]">No active compliance notices on staff profiles.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {watchlist.map((cg) => (
                <div
                  key={cg.id}
                  className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#212E61] truncate">
                      {cg.fullName || cg.email}
                    </p>
                    <p className="text-xs text-[#92400E]">
                      {formatCaregiverRank(cg.rank, cg.tier)} · {cg.compliance_strikes} notice(s)
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => handleClearStrike(cg)}
                    className="h-9 px-3.5 rounded-xl text-xs font-semibold shrink-0"
                  >
                    Clear 1 Notice
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   4. RN OVERSIGHT REPORTS VIEW (LIVE METRICS + CSV EXPORT)
   ========================================================================== */
export function RnOversightReportsView() {
  const { clientEnrollments } = useVacsData();
  const [careLogs, setCareLogs] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [observations, setObservations] = useState<CareObservationRecord[]>([]);

  useEffect(() => {
    const u1 = onSnapshot(collection(db, "care_logs"), (s) =>
      setCareLogs(s.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    const u2 = onSnapshot(collection(db, "shifts"), (s) =>
      setShifts(s.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    (async () => {
      try {
        const headers = await getAuthenticatedHeaders();
        const res = await fetch("/api/rn/observations", { headers });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.observations)) setObservations(data.observations);
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      u1();
      u2();
    };
  }, []);

  const ops = useMemo(
    () => computeOperationalMetrics({ enrollments: clientEnrollments, shifts, careLogs }),
    [clientEnrollments, shifts, careLogs]
  );

  const exportOversightCsv = () => {
    const header = "Type,Recipient,Staff,State,Status,Timestamp,Summary\n";
    const obsRows = observations.map(
      (o) =>
        `"RN Observation","${o.beneficiaryName}","${o.caregiverName || ""}","${o.state}","${o.correctiveStatus}","${o.createdAtIso}","${(o.observationNote || "").replace(/"/g, "'")}"`
    );
    const logRows = careLogs.map(
      (l) =>
        `"Service Report","${l.clientName || ""}","${l.caregiverName || ""}","${deriveRecordState(l)}","${l.reportStatus || (l.rnReviewed ? "RN_APPROVED" : "SUBMITTED")}","${l.watTimestamp || l.timestamp || ""}","${(l.notes || "").replace(/"/g, "'")}"`
    );
    const blob = new Blob([header + [...obsRows, ...logRows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vacs-rn-oversight-report-${new Date().toISOString().slice(0, 10)}.csv`;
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
            Export live service report review decisions, care observations, and care plan readiness summaries.
          </p>
        </div>
        <Button
          onClick={exportOversightCsv}
          className="h-10 px-4 rounded-xl bg-[#212E61] text-white text-xs font-semibold gap-1.5"
        >
          <Download size={15} /> Export Oversight CSV
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiStatCard label="Reports RN Approved" value={ops.reportsRnApproved} subtext="Signed off" icon={CheckCircle2} tone="mint" />
        <KpiStatCard label="Reports Pending RN" value={ops.reportsPendingReview} subtext="Awaiting action" icon={FileText} tone="gold" />
        <KpiStatCard label="Returned / Rejected" value={ops.reportsReturnedOrRejected} subtext="Correction requested" icon={AlertTriangle} tone="rose" />
        <KpiStatCard label="Care Observations Logged" value={observations.length} subtext="Supervision log" icon={HeartHandshake} tone="navy" />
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
