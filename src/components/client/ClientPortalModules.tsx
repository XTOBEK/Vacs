import React, { useState, type FormEvent } from "react";
import {
  Activity,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  Heart,
  KeyRound,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { doc, setDoc, updateDoc } from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { getAuthenticatedHeaders } from "../../lib/rbac";
import { cn } from "../../lib/utils";
import { Button } from "../ui/Button";
import { formatWatDateTime, formatWatScheduleRange } from "../../lib/nigeriaTime";
import { SERVICE_TIERS } from "../../lib/vacsTypes";
import CollaborationCliqModule from "../care/CollaborationCliqModule";
import {
  DEFAULT_FAMILY_PERMISSIONS,
  type BeneficiaryRecord,
  type ClientDocumentRecord,
  type FamilyAccessPermissions,
  type FamilyAccessRecord,
  type SupportTicketCategory,
  type SupportTicketRecord,
} from "../../lib/portalTypes";

/* ==========================================================================
   1. MY BENEFICIARIES (FAMILY MANAGER)
   ========================================================================== */
export function BeneficiariesModule({
  user,
  beneficiaries,
  activeBeneficiary,
  onSelectBeneficiary,
  onRefresh,
}: {
  user: any;
  beneficiaries: BeneficiaryRecord[];
  activeBeneficiary: BeneficiaryRecord | null;
  onSelectBeneficiary: (id: string) => void;
  onRefresh: () => void;
}) {
  const [showAddModal, setShowAddModal] = useState(false);
  const [fullName, setFullName] = useState("");
  const [relationship, setRelationship] = useState("Parent");
  const [age, setAge] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [stateLga, setStateLga] = useState(user?.assignedState || "Imo State");
  const [serviceTier, setServiceTier] = useState("TIER_2");
  const [carePlanNotes, setCarePlanNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const handleAddBeneficiary = async (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    setSaving(true);
    setNotice(null);
    try {
      const headers = await getAuthenticatedHeaders();
      const tierMeta = SERVICE_TIERS.find((t) => t.id === serviceTier);
      const res = await fetch("/api/family/beneficiaries", {
        method: "POST",
        headers,
        body: JSON.stringify({
          fullName: fullName.trim(),
          relationship,
          age: age.trim(),
          phone: phone.trim(),
          address: address.trim(),
          stateLga: stateLga.trim(),
          state: stateLga.trim(),
          branchId: user?.branchId || "owerri",
          serviceTier,
          serviceTierLabel: tierMeta ? `${tierMeta.code}: ${tierMeta.shortName}` : "Tier 2: Assisted Daily Living",
          carePlanNotes: carePlanNotes.trim(),
          status: "PENDING_ONBOARDING",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not add beneficiary.");

      if (data.beneficiary?.id) {
        await setDoc(doc(db, "beneficiaries", data.beneficiary.id), data.beneficiary, { merge: true }).catch(() => {});
        onSelectBeneficiary(data.beneficiary.id);
      }

      setFullName("");
      setAge("");
      setPhone("");
      setAddress("");
      setCarePlanNotes("");
      setShowAddModal(false);
      setNotice({
        type: "ok",
        text: `${data.beneficiary?.fullName || fullName} has been added to your family care account.`,
      });
      onRefresh();
    } catch (err: any) {
      setNotice({ type: "err", text: err?.message || "Could not save beneficiary." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 font-sans text-[#263044]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
            My Beneficiaries
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Select a loved one to view their care schedule, reports, and billing, or register another care recipient.
          </p>
        </div>
        <Button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="h-11 px-5 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-bold gap-2 shrink-0"
        >
          <Plus size={16} />
          <span>Add Beneficiary</span>
        </Button>
      </div>

      {notice && (
        <div
          className={cn(
            "p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between",
            notice.type === "ok"
              ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {beneficiaries.length === 0 ? (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-12 text-center space-y-3">
          <Users size={36} className="mx-auto text-[#A3C7CF]" />
          <p className="text-base font-bold text-[#212E61]">No beneficiaries linked yet</p>
          <p className="text-sm text-[#667085] max-w-md mx-auto">
            Add a parent or family member receiving care to manage their schedule, care team, and approved reports.
          </p>
          <Button type="button" onClick={() => setShowAddModal(true)} className="h-10 px-5 rounded-xl text-xs font-bold">
            Register First Beneficiary
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {beneficiaries.map((b) => {
            const isSelected = activeBeneficiary?.id === b.id;
            return (
              <div
                key={b.id}
                className={cn(
                  "bg-white rounded-2xl border p-5 sm:p-6 shadow-xs transition-all space-y-4",
                  isSelected ? "border-[#212E61] ring-2 ring-[#212E61]/15" : "border-[#E6EAF0]"
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-14 h-14 rounded-full bg-[#EEF6F6] border border-[#A3C7CF] flex items-center justify-center text-lg font-bold text-[#212E61] shrink-0 overflow-hidden">
                      {b.profileImage ? (
                        <img src={b.profileImage} alt={b.fullName} className="w-full h-full object-cover" />
                      ) : (
                        b.fullName[0] || "B"
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-lg font-bold text-[#212E61] truncate">{b.fullName}</h3>
                      <p className="text-xs text-[#667085]">
                        Relationship: {b.relationship || "Care Recipient"} · Ref: {b.accountRef || b.id.slice(0, 8)}
                      </p>
                    </div>
                  </div>
                  <span
                    className={cn(
                      "px-2.5 py-1 rounded-full border text-xs font-semibold shrink-0",
                      b.status === "HOSPITALIZED" || b.status === "PAUSED"
                        ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                        : b.status === "ACTIVE"
                        ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                        : "bg-[#F7F8FA] text-[#475569] border-[#E6EAF0]"
                    )}
                  >
                    {b.status === "ACTIVE" ? "Active Care" : b.status.replace(/_/g, " ")}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs bg-[#F7F8FA] p-3.5 rounded-xl border border-[#E6EAF0]">
                  <div>
                    <p className="text-[#667085]">Care Plan</p>
                    <p className="font-semibold text-[#212E61] mt-0.5 truncate">
                      {b.serviceTierLabel || b.serviceTier || "Home Care Support"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#667085]">Assigned Caregiver</p>
                    <p className="font-semibold text-[#212E61] mt-0.5 truncate">
                      {b.assignedCaregiverName || "Pending Assignment"}
                    </p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-[#667085]">Location</p>
                    <p className="font-medium text-[#263044] mt-0.5 truncate">
                      {b.address || b.stateLga || b.state || "Registered Home Address"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <Button
                    type="button"
                    variant={isSelected ? "primary" : "outline"}
                    onClick={() => onSelectBeneficiary(b.id)}
                    className="h-10 px-4 rounded-xl text-xs font-semibold flex-1"
                  >
                    {isSelected ? "Currently Viewing" : "Switch to This Beneficiary"}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showAddModal && (
        <div className="fixed inset-0 z-[120] bg-[#212E61]/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleAddBeneficiary}
            className="bg-white rounded-2xl border border-[#E6EAF0] shadow-xl max-w-lg w-full p-6 sm:p-7 space-y-4 my-8"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-[#212E61]">Register Care Recipient</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="w-9 h-9 rounded-lg hover:bg-[#F7F8FA] flex items-center justify-center text-[#667085] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#667085] mb-1">Full Name *</label>
                <input
                  required
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Chief Godwin Okafor"
                  className="w-full h-10 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044] outline-none focus:border-[#212E61]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Relationship</label>
                <select
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044] outline-none focus:border-[#212E61]"
                >
                  <option value="Parent">Parent</option>
                  <option value="Spouse">Spouse</option>
                  <option value="Grandparent">Grandparent</option>
                  <option value="Sibling">Sibling</option>
                  <option value="Relative">Relative</option>
                  <option value="Self">Self</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Age (Optional)</label>
                <input
                  type="text"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="e.g. 78"
                  className="w-full h-10 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044] outline-none focus:border-[#212E61]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Phone</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+234 800 000 0000"
                  className="w-full h-10 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044] outline-none focus:border-[#212E61]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">State / Area</label>
                <input
                  type="text"
                  value={stateLga}
                  onChange={(e) => setStateLga(e.target.value)}
                  placeholder="Imo State"
                  className="w-full h-10 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044] outline-none focus:border-[#212E61]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#667085] mb-1">Home Care Address</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street address and nearest landmark"
                  className="w-full h-10 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044] outline-none focus:border-[#212E61]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#667085] mb-1">Preferred Care Plan</label>
                <select
                  value={serviceTier}
                  onChange={(e) => setServiceTier(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044] outline-none focus:border-[#212E61]"
                >
                  {SERVICE_TIERS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.code}: {t.shortName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#667085] mb-1">Care Preferences &amp; Notes</label>
                <textarea
                  rows={2}
                  value={carePlanNotes}
                  onChange={(e) => setCarePlanNotes(e.target.value)}
                  placeholder="Mobility assistance, dietary notes, or preferred visiting hours..."
                  className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044] outline-none focus:border-[#212E61]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowAddModal(false)} className="h-10 px-4 rounded-xl text-xs">
                Cancel
              </Button>
              <Button type="submit" disabled={saving} className="h-10 px-5 rounded-xl bg-[#212E61] text-white text-xs font-bold">
                {saving ? "Saving..." : "Save Beneficiary"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   2. CARE TEAM MODULE
   ========================================================================== */
export function CareTeamModule({
  beneficiary,
  caregiver,
  rnSupervisor,
  shifts,
}: {
  beneficiary: BeneficiaryRecord | null;
  caregiver: any;
  rnSupervisor: any;
  shifts: any[];
}) {
  const uniqueCaregivers = React.useMemo(() => {
    const map = new Map<string, { id: string; name: string; role: string; status: string }>();
    if (caregiver) {
      map.set(caregiver.id || caregiver.uid, {
        id: caregiver.id || caregiver.uid,
        name: caregiver.fullName || caregiver.full_name || "Assigned Caregiver",
        role: caregiver.rank || caregiver.requestedRank || "Primary Caregiver",
        status: caregiver.verificationStatus === "VERIFIED" ? "Verified Caregiver" : "Assigned",
      });
    } else if (beneficiary?.assignedCaregiverName) {
      map.set(beneficiary.assignedCaregiverId || "primary", {
        id: beneficiary.assignedCaregiverId || "primary",
        name: beneficiary.assignedCaregiverName,
        role: "Primary Caregiver",
        status: "Assigned",
      });
    }
    for (const s of shifts) {
      if (s.caregiverName && !map.has(s.caregiverId || s.caregiverName)) {
        map.set(s.caregiverId || s.caregiverName, {
          id: s.caregiverId || s.caregiverName,
          name: s.caregiverName,
          role: s.caregiverRank || "Visiting Caregiver",
          status: "Scheduled on Care Team",
        });
      }
    }
    return Array.from(map.values());
  }, [caregiver, beneficiary, shifts]);

  return (
    <div className="space-y-6 font-sans text-[#263044]">
      <div>
        <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
          Care Team
        </h2>
        <p className="text-sm text-[#667085] mt-1">
          Verified caregivers, nurse oversight, and coordination support for{" "}
          <span className="font-semibold text-[#212E61]">{beneficiary?.fullName || "your loved one"}</span>.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
            <h3 className="text-lg font-bold text-[#212E61]">Assigned Caregivers</h3>
            {uniqueCaregivers.length === 0 ? (
              <div className="p-8 bg-[#F7F8FA] rounded-xl border border-dashed border-[#E6EAF0] text-center text-sm text-[#667085]">
                Your VACS Coordinator and Supervising Nurse are finalizing caregiver matching for this care plan.
              </div>
            ) : (
              <div className="space-y-3">
                {uniqueCaregivers.map((cg) => (
                  <div
                    key={cg.id}
                    className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-[#212E61] text-[#CEA663] flex items-center justify-center font-bold text-lg shrink-0">
                        {cg.name[0]}
                      </div>
                      <div className="min-w-0">
                        <p className="text-base font-bold text-[#212E61] truncate">{cg.name}</p>
                        <p className="text-xs text-[#667085]">{cg.role}</p>
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-[#D1FAE5] text-[#065F46] border border-[#A7F3D0] text-xs font-semibold self-start sm:self-auto">
                      {cg.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
            <h3 className="text-lg font-bold text-[#212E61]">Oversight &amp; Coordination</h3>
            <div className="p-4 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] space-y-1">
              <p className="text-xs font-bold text-[#0F4C5C]">Registered Nurse (RN) Oversight</p>
              <p className="text-sm font-bold text-[#212E61]">
                {rnSupervisor?.fullName || beneficiary?.assignedRnName || "VACS RN Supervision Desk"}
              </p>
              <p className="text-xs text-[#475569]">
                Reviews care plans, wellness trends, and caregiver service reports before family release.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-1">
              <p className="text-xs font-bold text-[#667085]">Care Coordinator</p>
              <p className="text-sm font-bold text-[#212E61]">
                {beneficiary?.assignedCoordinatorName || "VACS Branch Care Desk"}
              </p>
              <p className="text-xs text-[#475569]">
                Manages visit scheduling, caregiver continuity, and family support requests.
              </p>
            </div>
          </div>

          <div className="p-5 bg-[#212E61] text-white rounded-2xl space-y-2">
            <div className="flex items-center gap-2 text-[#CEA663]">
              <ShieldCheck size={18} />
              <h4 className="text-sm font-bold">VACS Care &amp; Safety Standard</h4>
            </div>
            <p className="text-xs text-white/85 leading-relaxed">
              Every assigned caregiver passes identity verification, guarantor vetting, and VACS Academy training. Please channel all schedule requests and payments directly through VACS.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   3. SERVICE REPORTS MODULE (RN-APPROVED CLIENT-VISIBLE ONLY + FEEDBACK)
   ========================================================================== */
export function ServiceReportsModule({
  beneficiary,
  approvedReports,
  incidents,
  onFeedbackSaved,
}: {
  beneficiary: BeneficiaryRecord | null;
  approvedReports: any[];
  incidents: any[];
  onFeedbackSaved: () => void;
}) {
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmitFeedback = async (reportId: string) => {
    const text = (feedbackDrafts[reportId] || "").trim();
    if (!text) return;
    setSavingId(reportId);
    try {
      const headers = await getAuthenticatedHeaders();
      await fetch(`/api/care-logs/${encodeURIComponent(reportId)}/feedback`, {
        method: "POST",
        headers,
        body: JSON.stringify({ feedback: text }),
      }).catch(() => {});
      await updateDoc(doc(db, "care_logs", reportId), {
        clientFeedback: text,
        clientFeedbackAt: new Date().toISOString(),
      }).catch(() => {});
      setFeedbackDrafts((prev) => ({ ...prev, [reportId]: "" }));
      setNotice("Feedback submitted and attached to the visit report.");
      onFeedbackSaved();
      setTimeout(() => setNotice(null), 4000);
    } finally {
      setSavingId(null);
    }
  };

  const handleDownloadReport = (r: any) => {
    const lines = [
      "VISITING ANGELS CAREGIVERS SOLUTIONS — APPROVED VISIT REPORT",
      `Beneficiary: ${r.clientName || beneficiary?.fullName || "Care Recipient"}`,
      `Visit Reference: ${r.shiftId || r.id}`,
      `Caregiver: ${r.caregiverName || "Assigned Caregiver"}`,
      `Submitted: ${r.watTimestamp || (r.timestamp ? formatWatDateTime(r.timestamp) : "")}`,
      `Review Status: Approved by ${r.rnReviewedBy || "VACS RN Supervisor"}`,
      r.checkInTime || r.clockedInAtWat ? `Check-in: ${r.checkInTime || r.clockedInAtWat}` : "",
      r.checkOutTime || r.completedAtWat ? `Check-out: ${r.checkOutTime || r.completedAtWat}` : "",
      Array.isArray(r.activities) && r.activities.length > 0
        ? `\nTasks Completed:\n- ${r.activities.join("\n- ")}`
        : "",
      `\nGeneral Observations:\n${r.clientVisibleSummary || r.notes || "Daily living support completed."}`,
      r.clientFeedback ? `\nClient Feedback:\n${r.clientFeedback}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    const blob = new Blob([lines], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vacs-service-report-${r.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 font-sans text-[#263044]">
      <div>
        <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
          Service Reports
        </h2>
        <p className="text-sm text-[#667085] mt-1">
          RN-approved caregiver visit reports for{" "}
          <span className="font-semibold text-[#212E61]">{beneficiary?.fullName || "your loved one"}</span>. Only verified, approved reports appear here.
        </p>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-xs font-semibold">
          {notice}
        </div>
      )}

      {/* Independent Incident Escalation Notice (Separate from Report Approval) */}
      {incidents.length > 0 && (
        <div className="bg-[#FEF3C7]/60 border border-[#FDE68A] rounded-2xl p-4 sm:p-5 space-y-2">
          <div className="flex items-center gap-2 text-[#92400E]">
            <AlertTriangle size={18} />
            <h3 className="text-sm font-bold">Independent Incident Escalation Status</h3>
          </div>
          <div className="space-y-2">
            {incidents.slice(0, 3).map((inc) => (
              <div key={inc.id} className="bg-white/80 rounded-xl p-3 border border-[#FDE68A] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-[#212E61]">{inc.category || "Care Escalation"}</span>
                  <span className="text-[#667085] ml-2">{inc.watTimestamp || inc.createdAt?.slice(0, 10)}</span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] font-semibold border border-[#FDE68A]">
                  {String(inc.status || inc.emergencyStatus || "OPEN").replace(/_/g, " ")}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {approvedReports.length === 0 ? (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-12 text-center space-y-2">
          <ClipboardCheck size={36} className="mx-auto text-[#A3C7CF]" />
          <p className="text-base font-bold text-[#212E61]">No approved service reports yet</p>
          <p className="text-sm text-[#667085] max-w-md mx-auto">
            Caregiver shift reports are reviewed by a VACS Registered Nurse before appearing in your family portal.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {approvedReports.map((r) => {
            const vitals = r.vitals || {};
            return (
              <div
                key={r.id}
                className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 shadow-xs space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E6EAF0] pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-[#212E61]">
                        Visit Report · {r.watTimestamp || (r.timestamp ? formatWatDateTime(r.timestamp) : "Recent Visit")}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#D1FAE5] text-[#065F46] border border-[#A7F3D0] text-xs font-semibold">
                        <CheckCircle2 size={12} /> RN Approved
                      </span>
                    </div>
                    <p className="text-xs text-[#667085]">
                      Caregiver: <strong className="text-[#212E61]">{r.caregiverName || "Assigned Caregiver"}</strong>
                      {r.shiftId ? ` · Shift Ref: ${r.shiftId}` : ""}
                      {r.rnReviewedBy ? ` · Approved by ${r.rnReviewedBy}` : ""}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleDownloadReport(r)}
                    className="h-9 px-3.5 rounded-xl text-xs font-semibold gap-1.5 shrink-0"
                  >
                    <Download size={14} />
                    <span>Download Report</span>
                  </Button>
                </div>

                {/* Vitals Snapshot (when recorded) */}
                {(vitals.temp != null || vitals.hr != null || vitals.sys != null || vitals.o2 != null) && (
                  <div className="flex flex-wrap gap-2 text-xs tabular-nums">
                    {vitals.temp != null && (
                      <span className="px-2.5 py-1 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0]">
                        Temp: <strong>{vitals.temp} °C</strong>
                      </span>
                    )}
                    {vitals.hr != null && (
                      <span className="px-2.5 py-1 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0]">
                        Heart Rate: <strong>{vitals.hr} bpm</strong>
                      </span>
                    )}
                    {(vitals.sys != null || vitals.dia != null) && (
                      <span className="px-2.5 py-1 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0]">
                        BP: <strong>{vitals.sys ?? "--"}/{vitals.dia ?? "--"} mmHg</strong>
                      </span>
                    )}
                    {vitals.o2 != null && (
                      <span className="px-2.5 py-1 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0]">
                        SpO2: <strong>{vitals.o2}%</strong>
                      </span>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                    <p className="text-xs font-bold text-[#212E61] mb-2">Tasks Completed</p>
                    {Array.isArray(r.activities) && r.activities.length > 0 ? (
                      <ul className="space-y-1.5">
                        {r.activities.map((act: string) => (
                          <li key={act} className="flex items-center gap-2 text-xs text-[#263044]">
                            <CheckCircle2 size={14} className="text-[#0D9488] shrink-0" />
                            <span>{act}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-[#667085]">Routine daily care support completed.</p>
                    )}
                  </div>

                  <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-1.5">
                    <p className="text-xs font-bold text-[#212E61]">General Observations</p>
                    <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                      {r.clientVisibleSummary || r.notes || "Care visit completed smoothly."}
                    </p>
                    {r.mood && (
                      <p className="text-xs text-[#667085] pt-1">
                        Mood: <strong>{r.mood}</strong> · Appetite: <strong>{r.appetite || "Good"}</strong>
                      </p>
                    )}
                  </div>
                </div>

                {/* Family Feedback */}
                <div className="p-3.5 rounded-xl bg-[#EFF6FF]/60 border border-[#BFDBFE] space-y-2">
                  <p className="text-xs font-bold text-[#212E61]">Family Feedback</p>
                  {r.clientFeedback ? (
                    <p className="text-sm text-[#263044]">&ldquo;{r.clientFeedback}&rdquo;</p>
                  ) : (
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={feedbackDrafts[r.id] || ""}
                        onChange={(e) =>
                          setFeedbackDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))
                        }
                        placeholder="Add your feedback on this visit..."
                        className="flex-1 h-9 px-3 rounded-lg border border-[#E6EAF0] bg-white text-xs text-[#263044]"
                      />
                      <Button
                        type="button"
                        size="sm"
                        disabled={savingId === r.id || !(feedbackDrafts[r.id] || "").trim()}
                        onClick={() => handleSubmitFeedback(r.id)}
                        className="h-9 px-4 rounded-lg bg-[#212E61] text-white text-xs font-semibold"
                      >
                        {savingId === r.id ? "Saving..." : "Submit Feedback"}
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   4. CARE PLAN MODULE
   ========================================================================== */
export function CarePlanModule({
  beneficiary,
  agreements,
  onRequestChangePath,
}: {
  beneficiary: BeneficiaryRecord | null;
  agreements: any[];
  onRequestChangePath: string;
}) {
  const activeTier = SERVICE_TIERS.find(
    (t) => t.id === (beneficiary?.serviceTier || "TIER_2")
  );
  const latestAgreement = agreements[0] || null;

  return (
    <div className="space-y-6 font-sans text-[#263044]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
            Care Plan
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Approved non-medical care plan and daily support schedule for{" "}
            <span className="font-semibold text-[#212E61]">{beneficiary?.fullName || "Care Recipient"}</span>.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6EAF0] pb-4">
            <div>
              <p className="text-xs font-semibold text-[#86602B] uppercase tracking-wider">
                Approved Service Package
              </p>
              <h3 className="text-xl font-bold text-[#212E61] mt-0.5">
                {beneficiary?.serviceTierLabel || activeTier?.name || "Home Care Support Plan"}
              </h3>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#D1FAE5] text-[#065F46] border border-[#A7F3D0] text-xs font-semibold">
              {beneficiary?.status === "HOSPITALIZED" ? "Temporarily Paused" : "Active Plan"}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
              <p className="text-[#667085]">Preferred Visit Schedule</p>
              <p className="font-bold text-[#212E61] mt-1">
                {beneficiary?.preferredSchedule || activeTier?.scheduleLabel || "Scheduled Home Visits"}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
              <p className="text-[#667085]">RN Oversight Review</p>
              <p className="font-bold text-[#212E61] mt-1">
                {beneficiary?.carePlanApprovedBy
                  ? `Approved by ${beneficiary.carePlanApprovedBy}`
                  : "Supervised by VACS RN Team"}
              </p>
            </div>
          </div>

          <div>
            <p className="text-xs font-bold text-[#212E61] mb-2.5">Included Daily Care Activities</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(beneficiary?.requestedActivities?.length
                ? beneficiary.requestedActivities
                : ["Personal hygiene & bathing support", "Meal preparation & hydration", "Mobility & safe transfers", "Companionship & wellness checks"]
              ).map((act) => (
                <div
                  key={act}
                  className="flex items-center gap-2 p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs font-medium text-[#263044]"
                >
                  <CheckCircle2 size={14} className="text-[#0D9488] shrink-0" />
                  <span>{act}</span>
                </div>
              ))}
            </div>
          </div>

          {beneficiary?.carePlanNotes && (
            <div className="p-4 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF]">
              <p className="text-xs font-bold text-[#0F4C5C] mb-1">Care Plan Guidance</p>
              <p className="text-sm text-[#263044] leading-relaxed">{beneficiary.carePlanNotes}</p>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
            <h3 className="text-base font-bold text-[#212E61]">Service Agreement Reference</h3>
            {latestAgreement ? (
              <div className="space-y-2 text-xs">
                <p>
                  <span className="text-[#667085]">Agreement Ref:</span>{" "}
                  <strong className="text-[#212E61]">{latestAgreement.agreementRef || latestAgreement.id}</strong>
                </p>
                <p>
                  <span className="text-[#667085]">Effective Date:</span>{" "}
                  <strong className="text-[#212E61]">{latestAgreement.effectiveDate || "Active"}</strong>
                </p>
                <p>
                  <span className="text-[#667085]">Signature Status:</span>{" "}
                  <span className="px-2 py-0.5 rounded bg-[#D1FAE5] text-[#065F46] font-semibold">
                    {latestAgreement.status || "ACTIVE"}
                  </span>
                </p>
              </div>
            ) : (
              <p className="text-xs text-[#667085]">
                Your VACS non-medical home care plan is managed under your active VACS service agreement.
              </p>
            )}
            <a
              href={onRequestChangePath}
              className="inline-flex items-center justify-center w-full h-10 rounded-xl bg-[#212E61] text-white text-xs font-bold hover:bg-[#1A2550] transition-colors"
            >
              Request Care Plan Update
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   5. DOCUMENTS MODULE
   ========================================================================== */
export function DocumentsModule({
  documents,
  agreements,
  invoices,
}: {
  documents: ClientDocumentRecord[];
  agreements: any[];
  invoices: any[];
}) {
  const handleDownloadDoc = (docItem: ClientDocumentRecord) => {
    const content = [
      "VISITING ANGELS CAREGIVERS SOLUTIONS (VACS)",
      `DOCUMENT: ${docItem.title}`,
      `Category: ${docItem.category.replace(/_/g, " ")}`,
      `Date: ${docItem.createdAtIso}`,
      "",
      docItem.contentText || docItem.summary || "Official VACS client record.",
    ].join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${docItem.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 font-sans text-[#263044]">
      <div>
        <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
          Documents
        </h2>
        <p className="text-sm text-[#667085] mt-1">
          Download signed service agreements, care plan summaries, and official billing receipts.
        </p>
      </div>

      {documents.length === 0 && agreements.length === 0 && invoices.length === 0 ? (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-12 text-center space-y-2">
          <FileText size={36} className="mx-auto text-[#A3C7CF]" />
          <p className="text-base font-bold text-[#212E61]">No documents available yet</p>
          <p className="text-sm text-[#667085]">
            Service agreements, care plan summaries, and payment receipts will appear here once issued.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl divide-y divide-[#E6EAF0] overflow-hidden shadow-xs">
          {documents.map((d) => (
            <div key={d.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F7F8FA]">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] text-[#212E61] flex items-center justify-center shrink-0">
                  <FileText size={18} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#212E61] truncate">{d.title}</p>
                  <p className="text-xs text-[#667085] mt-0.5">{d.summary || d.category.replace(/_/g, " ")}</p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleDownloadDoc(d)}
                className="h-9 px-3.5 rounded-xl text-xs font-semibold gap-1.5 shrink-0"
              >
                <Download size={14} />
                <span>Download</span>
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   6. FAMILY ACCESS MODULE (INVITE, VERIFY, PERMISSIONS, REVOKE, AUDIT)
   ========================================================================== */
export function FamilyAccessModule({
  user,
  beneficiaries,
  accessList,
  onRefresh,
}: {
  user: any;
  beneficiaries: BeneficiaryRecord[];
  accessList: FamilyAccessRecord[];
  onRefresh: () => void;
}) {
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteeName, setInviteeName] = useState("");
  const [inviteeEmail, setInviteeEmail] = useState("");
  const [inviteePhone, setInviteePhone] = useState("");
  const [relationship, setRelationship] = useState("Sibling");
  const [accessRole, setAccessRole] = useState<"AUTHORIZED_VIEWER" | "CARE_RECIPIENT" | "FAMILY_CARE_MANAGER">("AUTHORIZED_VIEWER");
  const [selectedBenIds, setSelectedBenIds] = useState<string[]>(() =>
    beneficiaries.map((b) => b.id)
  );
  const [permissions, setPermissions] = useState<FamilyAccessPermissions>(
    DEFAULT_FAMILY_PERMISSIONS.AUTHORIZED_VIEWER
  );
  const [verifyCodeInput, setVerifyCodeInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const handleRoleChange = (nextRole: "AUTHORIZED_VIEWER" | "CARE_RECIPIENT" | "FAMILY_CARE_MANAGER") => {
    setAccessRole(nextRole);
    setPermissions({ ...DEFAULT_FAMILY_PERMISSIONS[nextRole] });
  };

  const handleInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (!inviteeName.trim() || !inviteeEmail.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const headers = await getAuthenticatedHeaders();
      const benIds = selectedBenIds.length > 0 ? selectedBenIds : beneficiaries.map((b) => b.id);
      const benNames = beneficiaries.filter((b) => benIds.includes(b.id)).map((b) => b.fullName);
      const res = await fetch("/api/family/access/invite", {
        method: "POST",
        headers,
        body: JSON.stringify({
          inviteeName: inviteeName.trim(),
          inviteeEmail: inviteeEmail.trim(),
          inviteePhone: inviteePhone.trim(),
          relationship,
          accessRole,
          beneficiaryIds: benIds,
          beneficiaryNames: benNames,
          permissions,
          familyAccountName: user?.fullName || user?.email,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not send invitation.");
      if (data.access?.id) {
        await setDoc(doc(db, "family_access", data.access.id), data.access, { merge: true }).catch(() => {});
      }
      setInviteeName("");
      setInviteeEmail("");
      setInviteePhone("");
      setShowInviteModal(false);
      setFeedback({
        type: "ok",
        text: `Invitation created for ${data.access?.inviteeName}. Share verification code ${data.access?.verificationCode} so they can confirm their identity.`,
      });
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Could not send invitation." });
    } finally {
      setSaving(false);
    }
  };

  const handleAcceptCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!verifyCodeInput.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const headers = await getAuthenticatedHeaders();
      const res = await fetch("/api/family/access/accept", {
        method: "POST",
        headers,
        body: JSON.stringify({ verificationCode: verifyCodeInput.trim().toUpperCase() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Verification code could not be accepted.");
      setVerifyCodeInput("");
      setFeedback({ type: "ok", text: "Identity verified and family access activated." });
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Verification failed." });
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async (item: FamilyAccessRecord) => {
    setFeedback(null);
    try {
      const headers = await getAuthenticatedHeaders();
      const res = await fetch(`/api/family/access/${encodeURIComponent(item.id)}/revoke`, {
        method: "POST",
        headers,
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Could not revoke access.");
      }
      setFeedback({ type: "ok", text: `Access revoked for ${item.inviteeName}.` });
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Could not revoke access." });
    }
  };

  return (
    <div className="space-y-6 font-sans text-[#263044]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
            Family Access
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Invite authorized family members or link a care recipient with verified beneficiary-level permissions.
          </p>
        </div>
        <Button
          type="button"
          onClick={() => setShowInviteModal(true)}
          className="h-11 px-5 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-bold gap-2 shrink-0"
        >
          <UserPlus size={16} />
          <span>Invite Family Member</span>
        </Button>
      </div>

      {feedback && (
        <div
          className={cn(
            "p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3",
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

      {/* Verify / Accept Invitation Box */}
      <form
        onSubmit={handleAcceptCode}
        className="bg-[#EEF6F6] border border-[#A3C7CF] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white text-[#212E61] flex items-center justify-center shrink-0">
            <KeyRound size={18} />
          </div>
          <div>
            <p className="text-sm font-bold text-[#212E61]">Have a Family Invitation Code?</p>
            <p className="text-xs text-[#475569]">Enter the verification code sent to your email to link your account.</p>
          </div>
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={verifyCodeInput}
            onChange={(e) => setVerifyCodeInput(e.target.value)}
            placeholder="VACS-XXXXXX"
            className="h-10 px-3 rounded-xl border border-[#A3C7CF] bg-white text-xs font-bold uppercase text-[#212E61] w-36"
          />
          <Button type="submit" disabled={saving || !verifyCodeInput.trim()} className="h-10 px-4 rounded-xl bg-[#212E61] text-white text-xs font-bold">
            Verify &amp; Accept
          </Button>
        </div>
      </form>

      {/* Access List */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden shadow-xs">
        <div className="p-5 border-b border-[#E6EAF0] bg-[#F7F8FA] flex items-center justify-between">
          <h3 className="text-base font-bold text-[#212E61]">Authorized Members &amp; Pending Invitations</h3>
          <span className="text-xs font-semibold text-[#667085]">{accessList.length} Record(s)</span>
        </div>

        {accessList.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#667085]">
            No additional family members have been invited yet.
          </div>
        ) : (
          <div className="divide-y divide-[#E6EAF0]">
            {accessList.map((item) => (
              <div key={item.id} className="p-5 space-y-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-base font-bold text-[#212E61]">{item.inviteeName}</p>
                      <span
                        className={cn(
                          "px-2.5 py-0.5 rounded-full border text-xs font-semibold",
                          item.status === "ACCEPTED"
                            ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                            : item.status === "REVOKED"
                            ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                            : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                        )}
                      >
                        {item.status === "ACCEPTED" ? "Verified & Active" : item.status === "REVOKED" ? "Revoked" : "Pending Verification"}
                      </span>
                    </div>
                    <p className="text-xs text-[#667085] mt-0.5">
                      {item.inviteeEmail} · {item.relationship} · Role: {item.accessRole.replace(/_/g, " ")}
                    </p>
                    <p className="text-xs text-[#475569] mt-1">
                      Beneficiaries: {item.beneficiaryNames?.join(", ") || "All Family Beneficiaries"}
                      {item.status === "PENDING" && (
                        <span className="ml-2 font-mono font-bold text-[#212E61]">
                          Code: {item.verificationCode}
                        </span>
                      )}
                    </p>
                  </div>

                  {item.status !== "REVOKED" && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => handleRevoke(item)}
                      className="h-9 px-3.5 rounded-xl border-[#FECACA] text-[#991B1B] hover:bg-[#FEE2E2] text-xs font-semibold shrink-0"
                    >
                      Revoke Access
                    </Button>
                  )}
                </div>

                {/* Permission pills */}
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(item.permissions || {})
                    .filter(([, allowed]) => Boolean(allowed))
                    .map(([permKey]) => (
                      <span
                        key={permKey}
                        className="px-2 py-0.5 rounded-md bg-[#F7F8FA] border border-[#E6EAF0] text-[11px] font-medium text-[#475569]"
                      >
                        {permKey.replace(/([A-Z])/g, " $1").trim()}
                      </span>
                    ))}
                </div>

                {/* Audit History */}
                {Array.isArray(item.auditHistory) && item.auditHistory.length > 0 && (
                  <div className="pt-2 border-t border-[#F1F5F9] space-y-1">
                    {item.auditHistory.map((aud, idx) => (
                      <p key={idx} className="text-[11px] text-[#667085]">
                        <span className="font-semibold text-[#212E61]">{formatWatDateTime(aud.timestampIso)}</span> — {aud.detail}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {showInviteModal && (
        <div className="fixed inset-0 z-[120] bg-[#212E61]/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleInvite}
            className="bg-white rounded-2xl border border-[#E6EAF0] shadow-xl max-w-lg w-full p-6 sm:p-7 space-y-4 my-8"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-[#212E61]">Invite Authorized Family Member</h3>
              <button type="button" onClick={() => setShowInviteModal(false)} className="w-9 h-9 rounded-lg hover:bg-[#F7F8FA] flex items-center justify-center cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Full Name *</label>
                <input
                  required
                  type="text"
                  value={inviteeName}
                  onChange={(e) => setInviteeName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Email Address *</label>
                <input
                  required
                  type="email"
                  value={inviteeEmail}
                  onChange={(e) => setInviteeEmail(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Relationship</label>
                <input
                  type="text"
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Account Role</label>
                <select
                  value={accessRole}
                  onChange={(e) => handleRoleChange(e.target.value as any)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                >
                  <option value="AUTHORIZED_VIEWER">Authorized Family Member</option>
                  <option value="FAMILY_CARE_MANAGER">Co-Family Care Manager</option>
                  <option value="CARE_RECIPIENT">Care Recipient</option>
                </select>
              </div>
            </div>

            {beneficiaries.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-[#212E61]">Linked Beneficiaries</p>
                <div className="flex flex-wrap gap-2">
                  {beneficiaries.map((b) => {
                    const checked = selectedBenIds.includes(b.id);
                    return (
                      <label key={b.id} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedBenIds((prev) =>
                              e.target.checked ? [...prev, b.id] : prev.filter((id) => id !== b.id)
                            )
                          }
                        />
                        <span>{b.fullName}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <p className="text-xs font-bold text-[#212E61]">Permissions</p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {[
                  { key: "viewSchedule", label: "View Care Schedule" },
                  { key: "viewReports", label: "View Approved Reports" },
                  { key: "viewCarePlan", label: "View Care Plan" },
                  { key: "viewBilling", label: "View Billing & Invoices" },
                  { key: "makePayments", label: "Submit Payments" },
                  { key: "sendMessages", label: "Message VACS Team" },
                ].map((p) => (
                  <label key={p.key} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean((permissions as any)[p.key])}
                      onChange={(e) =>
                        setPermissions((prev) => ({ ...prev, [p.key]: e.target.checked }))
                      }
                    />
                    <span>{p.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowInviteModal(false)} className="h-10 px-4 rounded-xl text-xs">
                Cancel
              </Button>
              <Button type="submit" disabled={saving} className="h-10 px-5 rounded-xl bg-[#212E61] text-white text-xs font-bold">
                {saving ? "Sending..." : "Send Invitation"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   7. MESSAGES & SUPPORT TICKETS MODULE
   ========================================================================== */
export function MessagesAndSupportModule({
  user,
  beneficiary,
  tickets,
  mode = "messages",
  onRefresh,
}: {
  user: any;
  beneficiary: BeneficiaryRecord | null;
  tickets: SupportTicketRecord[];
  mode?: "messages" | "support";
  onRefresh: () => void;
}) {
  const [category, setCategory] = useState<SupportTicketCategory>("GENERAL_INQUIRY");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<"LOW" | "MEDIUM" | "HIGH">("MEDIUM");
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const clientScopeId = beneficiary?.id || auth.currentUser?.uid || user?.uid;

  const handleCreateTicket = async (e: FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const headers = await getAuthenticatedHeaders();
      const res = await fetch("/api/support-tickets", {
        method: "POST",
        headers,
        body: JSON.stringify({
          familyManagerUid: beneficiary?.familyManagerUid || auth.currentUser?.uid || user?.uid,
          beneficiaryId: clientScopeId,
          beneficiaryName: beneficiary?.fullName || user?.fullName || "Care Recipient",
          category,
          subject: subject.trim(),
          description: description.trim(),
          priority,
          branchId: beneficiary?.branchId || user?.branchId || "owerri",
          state: beneficiary?.state || user?.assignedState || "Imo State",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not submit ticket.");
      if (data.ticket?.id) {
        await setDoc(doc(db, "support_tickets", data.ticket.id), data.ticket, { merge: true }).catch(() => {});
      }
      setSubject("");
      setDescription("");
      setFeedback(`Support request ${data.ticket?.ticketNumber || ""} submitted. Our care team will respond shortly.`);
      onRefresh();
    } catch (err: any) {
      setFeedback(err?.message || "Failed to submit support ticket.");
    } finally {
      setSaving(false);
    }
  };

  const handleReplyTicket = async (ticketId: string) => {
    const bodyText = (replyDrafts[ticketId] || "").trim();
    if (!bodyText) return;
    const headers = await getAuthenticatedHeaders();
    const res = await fetch(`/api/support-tickets/${encodeURIComponent(ticketId)}/reply`, {
      method: "POST",
      headers,
      body: JSON.stringify({ body: bodyText }),
    });
    if (res.ok) {
      setReplyDrafts((prev) => ({ ...prev, [ticketId]: "" }));
      onRefresh();
    }
  };

  return (
    <div className="space-y-6 font-sans text-[#263044]">
      {mode === "messages" ? (
        <>
          <CollaborationCliqModule
            user={user}
            roleMode="CLIENT"
            clientIdScope={clientScopeId}
          />
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-[#212E61]">Need to raise a formal schedule change or complaint?</p>
              <p className="text-xs text-[#667085]">Create a tracked support ticket below or use the Support tab.</p>
            </div>
          </div>
        </>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleCreateTicket}
          className="lg:col-span-5 bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs"
        >
          <div>
            <h3 className="text-lg font-bold text-[#212E61]">
              {mode === "support" ? "Contact VACS Support" : "Create Support Ticket"}
            </h3>
            <p className="text-xs text-[#667085] mt-0.5">
              For {beneficiary?.fullName || "your loved one"} · Tracked by VACS Care Desk
            </p>
          </div>

          {feedback && (
            <div className="p-3 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-xs font-semibold">
              {feedback}
            </div>
          )}

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">Request Type</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SupportTicketCategory)}
                className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
              >
                <option value="GENERAL_INQUIRY">Service Inquiry</option>
                <option value="SCHEDULE_REQUEST">Schedule Change Request</option>
                <option value="CARE_REQUEST">Care Plan / Support Request</option>
                <option value="BILLING_QUESTION">Billing Question</option>
                <option value="COMPLAINT">Concern or Complaint</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as any)}
                className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Normal</option>
                <option value="HIGH">Urgent</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">Subject *</label>
              <input
                required
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of your request"
                className="w-full h-10 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">Details *</label>
              <textarea
                required
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Share dates, times, or details so our coordinator can assist quickly..."
                className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
              />
            </div>
          </div>

          <Button type="submit" disabled={saving} className="w-full h-11 rounded-xl bg-[#212E61] text-white text-xs font-bold gap-2">
            <Send size={15} />
            <span>{saving ? "Submitting..." : "Submit Support Request"}</span>
          </Button>
        </form>

        <div className="lg:col-span-7 bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden shadow-xs">
          <div className="p-5 border-b border-[#E6EAF0] bg-[#F7F8FA] flex items-center justify-between">
            <h3 className="text-base font-bold text-[#212E61]">Support Tickets &amp; Requests</h3>
            <span className="text-xs font-semibold text-[#667085]">{tickets.length} Ticket(s)</span>
          </div>
          {tickets.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#667085]">
              No support tickets submitted yet.
            </div>
          ) : (
            <div className="divide-y divide-[#E6EAF0]">
              {tickets.map((t) => (
                <div key={t.id} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[#86602B]">
                        {t.ticketNumber} · {t.category.replace(/_/g, " ")}
                      </p>
                      <h4 className="text-base font-bold text-[#212E61]">{t.subject}</h4>
                    </div>
                    <span
                      className={cn(
                        "px-2.5 py-0.5 rounded-full border text-xs font-semibold",
                        t.status === "RESOLVED" || t.status === "CLOSED"
                          ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                          : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                      )}
                    >
                      {t.status.replace(/_/g, " ")}
                    </span>
                  </div>
                  <p className="text-sm text-[#475569]">{t.description}</p>

                  {Array.isArray(t.responses) && t.responses.length > 0 && (
                    <div className="space-y-2 pl-3 border-l-2 border-[#A3C7CF]">
                      {t.responses.map((rep) => (
                        <div key={rep.id} className="p-2.5 rounded-xl bg-[#F7F8FA] text-xs">
                          <p className="font-bold text-[#212E61]">
                            {rep.senderName}{" "}
                            <span className="font-normal text-[#667085]">· {formatWatDateTime(rep.createdAtIso)}</span>
                          </p>
                          <p className="text-[#263044] mt-0.5">{rep.body}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={replyDrafts[t.id] || ""}
                      onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))}
                      placeholder="Add a follow-up message..."
                      className="flex-1 h-9 px-3 rounded-lg border border-[#E6EAF0] bg-[#F7F8FA] text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleReplyTicket(t.id)}
                      className="h-9 px-3.5 rounded-lg bg-[#212E61] text-white text-xs font-semibold"
                    >
                      Reply
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
