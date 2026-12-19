import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  CanonicalShiftType,
  ClientAssessmentRecord,
  isUnreadPendingStatus,
  useVacsData,
} from "../../context/VacsDataContext";
import { useDispatchHubs } from "../../lib/nigeriaLocations";
import {
  PRE_ACTIVATION_CHECKLIST_ITEMS,
  PreActivationStatus,
  SERVICE_TIERS,
  ServiceTierId,
  formatNaira,
  getRankDefinition,
  isPreActivationChecklistComplete,
  isRankEligibleForTier5Surge,
} from "../../lib/vacsTypes";
import { evaluateShiftRankEligibility } from "../../lib/academyTieredCurriculum";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import { matchesStateJurisdiction } from "../../lib/rbac";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  HeartHandshake,
  KeyRound,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  Stethoscope,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from "lucide-react";

interface ClientAssessmentsQueueProps {
  roleMode: "SUPERADMIN" | "RN" | "COORDINATOR" | "HR";
  user: any;
  branchId?: string;
}

const SHIFT_OPTIONS: CanonicalShiftType[] = [
  "Morning Shift",
  "Daytime Shift",
  "Graveyard Shift",
  "24-Hour Live-In Surge",
];

function getStatusBadge(status: string) {
  const norm = String(status || "PENDING_REVIEW").toUpperCase();
  if (norm === "APPROVED") {
    return {
      label: "Approved & Active",
      cls: "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]",
    };
  }
  if (norm === "NEEDS_INFO") {
    return {
      label: "Missing Info Requested",
      cls: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
    };
  }
  if (norm === "REJECTED") {
    return {
      label: "Rejected",
      cls: "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]",
    };
  }
  return {
    label: "Pending Review",
    cls: "bg-[#F7F0E4] text-[#86602B] border-[#CEA663]/50",
  };
}

export default function ClientAssessmentsQueue({
  roleMode,
  user,
  branchId = "owerri",
}: ClientAssessmentsQueueProps) {
  const {
    clientEnrollments,
    caregivers,
    togglePreActivationChecklist,
    updateBillingStatus,
    approveAndActivateClient,
    assignBranchCoordinator,
    requestMissingInfo,
    rejectClientAssessment,
    deleteClientAssessment,
    rnApproveCareReadiness,
    coordinatorDispatchCaregiver,
  } = useVacsData();
  const dispatchHubs = useDispatchHubs();

  const [statusFilter, setStatusFilter] = useState<
    "PENDING_REVIEW" | "APPROVED" | "NEEDS_INFO" | "ALL"
  >("PENDING_REVIEW");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [drawerNotice, setDrawerNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Role-specific working inputs inside drawer
  const [branchChoice, setBranchChoice] = useState("owerri");
  const [branchNote, setBranchNote] = useState("");
  const [missingInfoNote, setMissingInfoNote] = useState("");
  const [billingPayment, setBillingPayment] = useState<"UNPAID" | "PAID" | "OVERDUE_SUSPENDED">(
    "UNPAID"
  );
  const [billingGate, setBillingGate] = useState<PreActivationStatus>("PENDING_PRE_ACTIVATION");

  const [rnAssessmentStatus, setRnAssessmentStatus] = useState("READY_FOR_CARE");
  const [rnTier, setRnTier] = useState<ServiceTierId>("TIER_2");
  const [rnNote, setRnNote] = useState("");
  const [rnHospitalChecked, setRnHospitalChecked] = useState(false);
  const [rnNurseDietChecked, setRnNurseDietChecked] = useState(false);

  const [coordCaregiverId, setCoordCaregiverId] = useState("");
  const [coordShiftType, setCoordShiftType] = useState<CanonicalShiftType>("Morning Shift");
  const [coordDispatchNote, setCoordDispatchNote] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const scopedEnrollments = useMemo(() => {
    if (roleMode === "COORDINATOR") {
      return clientEnrollments.filter((item) =>
        matchesStateJurisdiction(item, { ...user, branchId, role: "COORDINATOR" })
      );
    }
    return clientEnrollments;
  }, [clientEnrollments, roleMode, user, branchId]);

  const counts = useMemo(() => {
    const pendingReview = scopedEnrollments.filter((e) =>
      isUnreadPendingStatus(e.status)
    ).length;
    const approved = scopedEnrollments.filter((e) => e.status === "APPROVED").length;
    const needsInfo = scopedEnrollments.filter((e) => e.status === "NEEDS_INFO").length;
    return {
      pendingReview,
      approved,
      needsInfo,
      all: scopedEnrollments.length,
    };
  }, [scopedEnrollments]);

  const filteredList = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return scopedEnrollments.filter((item) => {
      const matchesTab =
        statusFilter === "ALL"
          ? true
          : statusFilter === "PENDING_REVIEW"
          ? isUnreadPendingStatus(item.status)
          : item.status === statusFilter;

      if (!matchesTab) return false;
      if (!q) return true;

      const haystack = [
        item.id,
        item.clientName,
        item.contactName,
        item.phone,
        item.address,
        item.landmark,
        item.serviceTierLabel,
        item.shiftType,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [scopedEnrollments, statusFilter, searchTerm]);

  const activeRecord: ClientAssessmentRecord | null = useMemo(
    () => scopedEnrollments.find((item) => item.id === selectedId) || null,
    [scopedEnrollments, selectedId]
  );

  const openDrawer = (record: ClientAssessmentRecord) => {
    setSelectedId(record.id);
    setDrawerNotice(null);
    setConfirmDelete(false);
    setBranchChoice(record.branchId || "owerri");
    setBranchNote(record.branchDispatchNote || "");
    setMissingInfoNote(record.missingInfoRequest || "");
    setBillingPayment(record.advancePaymentStatus || "UNPAID");
    setBillingGate(record.preActivationStatus || "PENDING_PRE_ACTIVATION");
    setRnAssessmentStatus(
      record.assessmentStatus && record.assessmentStatus !== "PENDING_CARE_ASSESSMENT"
        ? record.assessmentStatus
        : "READY_FOR_CARE"
    );
    setRnTier(record.serviceTier || "TIER_2");
    setRnNote(record.rnAssessmentNote || "");
    setRnHospitalChecked(Boolean(record.preActivationChecklist?.preferredHospitalConfirmed));
    setRnNurseDietChecked(
      Boolean(record.preActivationChecklist?.personalNurseAndDieticianConfirmed)
    );
    setCoordCaregiverId(record.assignedCaregiverId || "");
    setCoordShiftType(record.shiftType || "Morning Shift");
    setCoordDispatchNote(record.branchDispatchNote || "");
  };

  const handleToggleChecklist = async (key: keyof ClientAssessmentRecord["preActivationChecklist"]) => {
    if (!activeRecord) return;
    setActionBusy(true);
    setDrawerNotice(null);
    try {
      await togglePreActivationChecklist(activeRecord.id, key, user?.email);
      setDrawerNotice({
        type: "success",
        text: "Pre-Activation Checklist updated.",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveBilling = async () => {
    if (!activeRecord) return;
    setActionBusy(true);
    setDrawerNotice(null);
    const result = await updateBillingStatus(activeRecord.id, {
      advancePaymentStatus: billingPayment,
      preActivationStatus: billingGate,
      actorEmail: user?.email,
    });
    setDrawerNotice({ type: result.ok ? "success" : "error", text: result.message });
    setActionBusy(false);
  };

  const handleAssignBranch = async () => {
    if (!activeRecord) return;
    setActionBusy(true);
    setDrawerNotice(null);
    const result = await assignBranchCoordinator(
      activeRecord.id,
      branchChoice,
      branchNote,
      user?.email
    );
    setDrawerNotice({ type: result.ok ? "success" : "error", text: result.message });
    setActionBusy(false);
  };

  const handleRequestMissingInfo = async () => {
    if (!activeRecord) return;
    setActionBusy(true);
    setDrawerNotice(null);
    const result = await requestMissingInfo(activeRecord.id, missingInfoNote, user?.email);
    setDrawerNotice({ type: result.ok ? "success" : "error", text: result.message });
    setActionBusy(false);
  };

  const handleApproveAndActivate = async () => {
    if (!activeRecord) return;
    setActionBusy(true);
    setDrawerNotice(null);
    const result = await approveAndActivateClient(activeRecord.id, {
      actorEmail: user?.email,
      serviceTier: activeRecord.serviceTier,
      advancePaymentStatus: billingPayment,
      preActivationStatus: billingGate,
    });
    setDrawerNotice({ type: result.ok ? "success" : "error", text: result.message });
    setActionBusy(false);
  };

  const handleReject = async () => {
    if (!activeRecord) return;
    setActionBusy(true);
    setDrawerNotice(null);
    const result = await rejectClientAssessment(activeRecord.id, user?.email);
    setDrawerNotice({ type: result.ok ? "success" : "error", text: result.message });
    setActionBusy(false);
  };

  const handleDelete = async () => {
    if (!activeRecord) return;
    setActionBusy(true);
    const result = await deleteClientAssessment(activeRecord.id);
    setActionBusy(false);
    if (result.ok) {
      setSelectedId(null);
    }
  };

  const handleRnApprove = async () => {
    if (!activeRecord) return;
    setActionBusy(true);
    setDrawerNotice(null);
    const result = await rnApproveCareReadiness(activeRecord.id, {
      assessmentStatus: rnAssessmentStatus,
      serviceTier: rnTier,
      rnAssessmentNote: rnNote,
      rnCarePlanApproved: true,
      actorEmail: user?.email,
      preferredHospitalConfirmed: rnHospitalChecked,
      personalNurseAndDieticianConfirmed: rnNurseDietChecked,
    });
    setDrawerNotice({ type: result.ok ? "success" : "error", text: result.message });
    setActionBusy(false);
  };

  const handleCoordinatorDispatch = async () => {
    if (!activeRecord) return;
    const chosenCg = caregivers.find(
      (cg) => cg.uid === coordCaregiverId || cg.id === coordCaregiverId
    );
    const cgRank = chosenCg ? chosenCg.requestedRank || chosenCg.rank || chosenCg.tier : "";
    setActionBusy(true);
    setDrawerNotice(null);
    const result = await coordinatorDispatchCaregiver(activeRecord.id, {
      caregiverId: coordCaregiverId,
      caregiverName: chosenCg?.fullName || chosenCg?.full_name || "",
      caregiverRank: cgRank,
      shiftType: coordShiftType,
      branchDispatchNote: coordDispatchNote,
      actorEmail: user?.email,
    });
    setDrawerNotice({ type: result.ok ? "success" : "error", text: result.message });
    setActionBusy(false);
  };

  const roleSubtitle =
    roleMode === "SUPERADMIN"
      ? "Review new family requests, check quotes, confirm pre-activation checklists, and activate clients."
      : roleMode === "HR"
      ? "Review family requests, check billing and pre-activation checklists, and dispatch caregivers across hubs."
      : roleMode === "RN"
      ? "Check daily care needs, Personal Nurse and Preferred Hospital details, and sign off Care Readiness."
      : `Review ${branchId.toUpperCase()} Hub requests, check landmarks, and assign a caregiver for the shift.`;

  const portalBasePath =
    roleMode === "SUPERADMIN"
      ? "/admin/superadmin"
      : roleMode === "HR"
      ? "/admin/hr"
      : roleMode === "RN"
      ? "/admin/rm"
      : "/admin/coordinator";
  const intakeRoutePath =
    roleMode === "COORDINATOR"
      ? "/admin/coordinator/applicants"
      : `${portalBasePath}/enrollments`;

  return (
    <section className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-5 shadow-sm font-sans">
      {/* Header + Live Pending Counter */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[#212E61] text-white flex items-center justify-center shrink-0">
            <HeartHandshake size={21} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg sm:text-xl font-bold text-[#212E61] tracking-tight">
                Client Care Assessments
              </h3>
              <span className="px-2.5 py-0.5 rounded-md bg-[#F7F0E4] text-[#86602B] border border-[#CEA663]/50 text-xs font-bold tabular-nums">
                {counts.pendingReview} Pending Review
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#667085] mt-1 leading-relaxed">
              {roleSubtitle}
            </p>
          </div>
        </div>

        <div className="relative w-full lg:w-72 shrink-0">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#667085]"
          />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search ID, client name, landmark..."
            className="w-full h-11 pl-9 pr-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs sm:text-sm font-medium text-[#263044] focus:border-[#212E61] outline-none"
          />
        </div>
      </div>

      {/* 3-Stage Intake to Active Care Sequence */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        <Link
          to={intakeRoutePath}
          className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] transition-colors block"
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
            Stage 1 · Intake Triage
          </p>
          <p className="text-xs font-bold text-[#212E61] mt-0.5">
            Applicant &amp; Enrollment Intake
          </p>
          <p className="text-[11px] text-[#667085] mt-0.5">
            Initial screening for incoming client requests and Careers staff applications.
          </p>
        </Link>
        <div className="p-3 rounded-xl bg-[#212E61] text-white border border-[#212E61]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#CEA663]">
            Stage 2 (Current View)
          </p>
          <p className="text-xs font-bold mt-0.5">Client Care Assessments</p>
          <p className="text-[11px] text-white/80 mt-0.5">
            Evaluate care needs, non-medical scope boundaries, service tier fit, and shift schedule.
          </p>
        </div>
        {roleMode !== "RN" ? (
          <Link
            to={`${portalBasePath}/clients`}
            className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] transition-colors block"
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#065F46] flex items-center justify-between gap-1">
              <span>Stage 3 · Final Onboarding</span>
              <ArrowRight size={12} />
            </p>
            <p className="text-xs font-bold text-[#212E61] mt-0.5">Active Clients &amp; Dispatch</p>
            <p className="text-[11px] text-[#667085] mt-0.5">
              Onboarded client records ready for rank-eligible caregiver scheduling.
            </p>
          </Link>
        ) : (
          <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#065F46]">
              Stage 3 · Final Onboarding
            </p>
            <p className="text-xs font-bold text-[#212E61] mt-0.5">Active Clients &amp; Dispatch</p>
            <p className="text-[11px] text-[#667085] mt-0.5">
              Finalized after RN Care Readiness and Super Admin activation.
            </p>
          </div>
        )}
      </div>

      {/* Filter Tabs (Default: PENDING_REVIEW) */}
      <div className="flex flex-wrap gap-1.5 p-1.5 bg-[#F1F5F9] rounded-xl w-fit max-w-full">
        {[
          { key: "PENDING_REVIEW", label: `Pending Review (${counts.pendingReview})` },
          { key: "APPROVED", label: `Approved (${counts.approved})` },
          { key: "NEEDS_INFO", label: `Needs Info (${counts.needsInfo})` },
          { key: "ALL", label: `All (${counts.all})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatusFilter(tab.key as any)}
            className={cn(
              "px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors min-h-[40px]",
              statusFilter === tab.key
                ? "bg-[#212E61] text-white"
                : "text-[#667085] hover:text-[#263044]"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Queue Rows */}
      {filteredList.length === 0 ? (
        <div className="p-8 sm:p-10 text-center rounded-xl border border-dashed border-[#CBD5E1] bg-[#F7F8FA]">
          <p className="text-sm font-semibold text-[#263044]">
            No client assessments match this view right now.
          </p>
          <p className="text-xs text-[#667085] mt-1">
            New submissions from the Client Assessment form appear here immediately.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredList.map((item) => {
            const statusMeta = getStatusBadge(item.status);
            const checklistDoneCount = PRE_ACTIVATION_CHECKLIST_ITEMS.filter((c) =>
              Boolean(item.preActivationChecklist?.[c.key])
            ).length;

            return (
              <div
                key={item.id}
                className="rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]/60 hover:border-[#212E61]/40 transition-colors p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#212E61] bg-white border border-[#E6EAF0] px-2.5 py-0.5 rounded-md tabular-nums">
                      {item.id}
                    </span>
                    <span className="text-xs font-semibold text-[#667085] tabular-nums inline-flex items-center gap-1">
                      <Clock size={12} className="text-[#212E61]" />
                      {item.submittedAtWAT}
                    </span>
                    <span
                      className={cn(
                        "px-2.5 py-0.5 rounded-md border text-xs font-semibold",
                        statusMeta.cls
                      )}
                    >
                      {statusMeta.label}
                    </span>
                    {item.rnCarePlanApproved && (
                      <span className="px-2.5 py-0.5 rounded-md bg-[#EEF6F6] text-[#0F4C5C] border border-[#A3C7CF] text-xs font-semibold">
                        RN Care Ready
                      </span>
                    )}
                    {item.assignedCaregiverName && (
                      <span className="px-2.5 py-0.5 rounded-md bg-[#D1FAE5] text-[#065F46] border border-[#A7F3D0] text-xs font-semibold">
                        Caregiver: {item.assignedCaregiverName}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <p className="text-base font-bold text-[#212E61]">{item.clientName}</p>
                    <p className="text-xs text-[#667085]">
                      {item.age ? `${item.age} yrs` : "Age on file"} · {item.gender} · Family:{" "}
                      <span className="font-semibold text-[#263044]">
                        {item.nextOfKinPrimary?.name}
                      </span>{" "}
                      ({item.nextOfKinPrimary?.phone})
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#667085]">
                    <span className="font-semibold text-[#212E61]">{item.serviceTierLabel}</span>
                    <span>Shift: {item.shiftType}</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={12} className="text-[#212E61]" />
                      {item.landmark || item.address}
                    </span>
                    <span className="tabular-nums font-semibold text-[#263044]">
                      Est. Quote: {formatNaira(item.estimatedQuoteNGN)}
                    </span>
                    <span className="tabular-nums">
                      Checklist: {checklistDoneCount}/6
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    onClick={() => openDrawer(item)}
                    className="h-11 px-4 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold gap-1.5"
                  >
                    <Eye size={15} />
                    <span>
                      {roleMode === "RN"
                        ? "Review Care Plan"
                        : roleMode === "COORDINATOR"
                        ? "Dispatch & Assign"
                        : "Inspect & Manage"}
                    </span>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Inspection Drawer */}
      {activeRecord && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Client Assessment Inspection Drawer"
        >
          <div className="w-full max-w-2xl bg-white h-full overflow-y-auto shadow-2xl border-l border-[#E6EAF0] flex flex-col">
            {/* Drawer Header */}
            <div className="sticky top-0 z-10 bg-white border-b border-[#E6EAF0] px-5 py-4 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#212E61] bg-[#F7F8FA] border border-[#E6EAF0] px-2.5 py-0.5 rounded-md tabular-nums">
                    {activeRecord.id}
                  </span>
                  <span className="text-xs font-semibold text-[#667085] tabular-nums">
                    Submitted: {activeRecord.submittedAtWAT}
                  </span>
                </div>
                <h4 className="text-xl font-bold text-[#212E61] mt-1">
                  {activeRecord.clientName}
                </h4>
                <p className="text-xs text-[#667085]">
                  {activeRecord.serviceTierLabel} · {activeRecord.shiftType} ·{" "}
                  {activeRecord.dispatchedBy}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="w-10 h-10 rounded-xl border border-[#E6EAF0] flex items-center justify-center text-[#667085] hover:text-[#212E61] hover:bg-[#F7F8FA] cursor-pointer shrink-0"
                aria-label="Close drawer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="p-5 space-y-5 flex-1">
              {drawerNotice && (
                <div
                  className={cn(
                    "p-3.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center gap-2.5",
                    drawerNotice.type === "success"
                      ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                      : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
                  )}
                >
                  {drawerNotice.type === "success" ? (
                    <CheckCircle2 size={16} className="shrink-0" />
                  ) : (
                    <AlertTriangle size={16} className="shrink-0" />
                  )}
                  <span>{drawerNotice.text}</span>
                </div>
              )}

              {activeRecord.missingInfoRequest && (
                <div className="p-3.5 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-xs text-[#92400E] space-y-1">
                  <p className="font-bold">Missing Info Request on File:</p>
                  <p>{activeRecord.missingInfoRequest}</p>
                </div>
              )}

              {/* 1. Client & Location Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-1.5 text-xs sm:text-sm">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#212E61] flex items-center gap-1.5">
                    <MapPin size={14} /> Client &amp; Home Location
                  </p>
                  <p>
                    <span className="text-[#667085]">Age / Gender:</span>{" "}
                    <span className="font-semibold">
                      {activeRecord.age || "N/A"} yrs · {activeRecord.gender}
                    </span>
                  </p>
                  <p>
                    <span className="text-[#667085]">State / LGA:</span>{" "}
                    <span className="font-semibold">{activeRecord.stateLga}</span>
                  </p>
                  <p>
                    <span className="text-[#667085]">Address:</span>{" "}
                    <span className="font-semibold">{activeRecord.address}</span>
                  </p>
                  <p>
                    <span className="text-[#667085]">Landmark:</span>{" "}
                    <span className="font-semibold">{activeRecord.landmark || "Not provided"}</span>
                  </p>
                  <p>
                    <span className="text-[#667085]">Move-In / Start Date:</span>{" "}
                    <span className="font-semibold tabular-nums">
                      {activeRecord.moveInDate || "To be confirmed"}
                    </span>
                  </p>
                </div>

                {/* 2. Next of Kin & External Escalation Directory */}
                <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-1.5 text-xs sm:text-sm">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#212E61] flex items-center gap-1.5">
                    <Phone size={14} /> Contacts &amp; Escalation
                  </p>
                  <p>
                    <span className="text-[#667085]">Primary Next-of-Kin:</span>{" "}
                    <span className="font-semibold">
                      {activeRecord.nextOfKinPrimary?.name} ({activeRecord.nextOfKinPrimary?.relationship})
                    </span>{" "}
                    · {activeRecord.nextOfKinPrimary?.phone}
                  </p>
                  {activeRecord.whatsappOrEmail && (
                    <p>
                      <span className="text-[#667085]">WhatsApp / Email:</span>{" "}
                      <span className="font-semibold">{activeRecord.whatsappOrEmail}</span>
                    </p>
                  )}
                  <p>
                    <span className="text-[#667085]">Secondary Next-of-Kin:</span>{" "}
                    <span className="font-semibold">
                      {activeRecord.nextOfKinSecondary?.name
                        ? `${activeRecord.nextOfKinSecondary.name} (${activeRecord.nextOfKinSecondary.relationship || "Backup"}) · ${activeRecord.nextOfKinSecondary.phone}`
                        : "Not provided"}
                    </span>
                  </p>
                  <p>
                    <span className="text-[#667085]">Personal Nurse:</span>{" "}
                    <span className="font-semibold">
                      {activeRecord.personalNurse?.name || "Not provided"}
                      {activeRecord.personalNurse?.phone
                        ? ` (${activeRecord.personalNurse.phone})`
                        : ""}
                    </span>
                  </p>
                  <p>
                    <span className="text-[#667085]">Dietician:</span>{" "}
                    <span className="font-semibold">
                      {activeRecord.dietician?.name || "Not provided"}
                    </span>
                  </p>
                  <p>
                    <span className="text-[#667085]">Preferred Hospital:</span>{" "}
                    <span className="font-semibold">
                      {activeRecord.preferredHospital?.name || "Not provided"}
                      {activeRecord.preferredHospital?.phone
                        ? ` (${activeRecord.preferredHospital.phone})`
                        : ""}
                    </span>
                  </p>
                </div>
              </div>

              {/* 3. Care Scope, Schedule, Activities, Subsistence & Quote */}
              <div className="p-4 rounded-xl bg-[#EEF6F6]/60 border border-[#A3C7CF]/60 space-y-3 text-xs sm:text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#212E61] flex items-center gap-1.5">
                    <ClipboardCheck size={14} /> Care Plan, Schedule &amp; Daily Activities
                  </p>
                  <span className="px-2.5 py-1 rounded-md bg-white border border-[#A3C7CF] text-xs font-bold text-[#212E61] tabular-nums">
                    Estimated Quote: {formatNaira(activeRecord.estimatedQuoteNGN)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <p>
                    <span className="text-[#667085]">Service Tier:</span>{" "}
                    <span className="font-semibold text-[#212E61]">
                      {activeRecord.serviceTierLabel}
                    </span>
                  </p>
                  <p>
                    <span className="text-[#667085]">Preferred Rank:</span>{" "}
                    <span className="font-semibold">
                      {getRankDefinition(activeRecord.preferredRank).label}
                    </span>
                  </p>
                  <p>
                    <span className="text-[#667085]">Shift Type:</span>{" "}
                    <span className="font-semibold">{activeRecord.shiftType}</span>
                  </p>
                  <p>
                    <span className="text-[#667085]">Schedule Window:</span>{" "}
                    <span className="font-semibold">{activeRecord.preferredSchedule}</span>
                  </p>
                  <p>
                    <span className="text-[#667085]">Subsistence:</span>{" "}
                    <span className="font-semibold">
                      {activeRecord.subsistenceOption === "FEEDING_ALLOWANCE"
                        ? "₦2,500/day Feeding Allowance"
                        : "3 Approved Household Meals"}
                    </span>
                  </p>
                  <p>
                    <span className="text-[#667085]">Private Resting Space:</span>{" "}
                    <span className="font-semibold">
                      {activeRecord.privateRestingSpaceConfirmed ? "Confirmed" : "Pending Check"}
                    </span>
                  </p>
                </div>

                {activeRecord.careAssessment && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-xs">
                    <div className="bg-white rounded-lg p-2.5 border border-[#E6EAF0]">
                      <p className="text-[#667085] font-semibold">Living Situation</p>
                      <p className="font-semibold text-[#263044] mt-0.5">
                        {activeRecord.careAssessment.livingSituationLabel || "Captured"}
                      </p>
                    </div>
                    <div className="bg-white rounded-lg p-2.5 border border-[#E6EAF0]">
                      <p className="text-[#667085] font-semibold">Mobility Level</p>
                      <p className="font-semibold text-[#263044] mt-0.5">
                        {activeRecord.careAssessment.mobilityLevelLabel || "Captured"}
                      </p>
                    </div>
                    <div className="bg-white rounded-lg p-2.5 border border-[#E6EAF0]">
                      <p className="text-[#667085] font-semibold">Urgent Respite Need</p>
                      <p className="font-semibold text-[#263044] mt-0.5">
                        {activeRecord.careAssessment.flareUpFrequencyLabel || "Captured"}
                      </p>
                    </div>
                  </div>
                )}

                <div>
                  <p className="text-xs font-semibold text-[#667085] mb-1.5">
                    Requested Daily Activities ({activeRecord.requestedActivities.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {activeRecord.requestedActivities.map((act) => (
                      <span
                        key={act}
                        className="px-2.5 py-1 rounded-md bg-white border border-[#E6EAF0] text-xs font-semibold text-[#212E61]"
                      >
                        {act}
                      </span>
                    ))}
                  </div>
                </div>

                {activeRecord.accessProtocol && (
                  <div className="pt-1 text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#212E61]">
                      <KeyRound size={13} /> Home Entry:
                    </span>{" "}
                    <span>{activeRecord.accessProtocol.method}</span>
                    {activeRecord.accessProtocol.backupHolder && (
                      <span> · Backup: {activeRecord.accessProtocol.backupHolder}</span>
                    )}
                    {activeRecord.accessProtocol.notes && (
                      <p className="text-[#667085] mt-0.5">
                        Notes: {activeRecord.accessProtocol.notes}
                      </p>
                    )}
                  </div>
                )}

                {activeRecord.homeNotes && (
                  <p className="text-xs text-[#263044] bg-white p-3 rounded-lg border border-[#E6EAF0]">
                    <strong className="text-[#212E61]">Family Home Notes:</strong>{" "}
                    {activeRecord.homeNotes}
                  </p>
                )}
              </div>

              {/* =================================================================
                  ROLE PANEL A: SUPER ADMIN WORKBENCH
                 ================================================================= */}
              {(roleMode === "SUPERADMIN" || roleMode === "HR") && (
                <div className="space-y-4 border-t border-[#E6EAF0] pt-4">
                  {/* Pre-Activation Checklist Toggles */}
                  <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                        Pre-Activation Checklist
                      </p>
                      <span className="text-xs font-semibold text-[#065F46]">
                        {isPreActivationChecklistComplete(activeRecord.preActivationChecklist)
                          ? "All 6 Verified"
                          : "Click to toggle verification"}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      {PRE_ACTIVATION_CHECKLIST_ITEMS.map((chk) => {
                        const checked = Boolean(activeRecord.preActivationChecklist?.[chk.key]);
                        return (
                          <label
                            key={chk.key}
                            className={cn(
                              "flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer text-xs",
                              checked
                                ? "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]"
                                : "bg-white border-[#E6EAF0] text-[#263044]"
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={actionBusy}
                              onChange={() => handleToggleChecklist(chk.key)}
                              className="mt-0.5 w-4 h-4 accent-[#212E61]"
                            />
                            <div>
                              <p className="font-semibold">{chk.label}</p>
                              <p className="text-[11px] opacity-80">{chk.helper}</p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Quote & Invoice Status */}
                  <div className="p-4 rounded-xl bg-[#ECFDF5]/60 border border-[#A7F3D0] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#065F46]">
                        Quote &amp; Advance Payment Status
                      </p>
                      <span className="text-sm font-bold text-[#212E61] tabular-nums">
                        {formatNaira(activeRecord.estimatedQuoteNGN)}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <select
                        value={billingPayment}
                        onChange={(e) => setBillingPayment(e.target.value as any)}
                        className="h-10 px-3 rounded-xl border border-[#A7F3D0] bg-white text-xs font-semibold text-[#263044]"
                      >
                        <option value="UNPAID">Invoice: UNPAID</option>
                        <option value="PAID">Invoice: 100% PAID</option>
                        <option value="OVERDUE_SUSPENDED">Overdue: Suspended</option>
                      </select>

                      <select
                        value={billingGate}
                        onChange={(e) => setBillingGate(e.target.value as PreActivationStatus)}
                        className="h-10 px-3 rounded-xl border border-[#A7F3D0] bg-white text-xs font-semibold text-[#263044]"
                      >
                        <option value="PENDING_PRE_ACTIVATION">Pending Pre-Activation</option>
                        <option value="READY_FOR_STANDBY">Ready for Standby</option>
                        <option value="ACTIVE_SURGE">Active 24-Hr Surge</option>
                      </select>

                      <Button
                        type="button"
                        disabled={actionBusy}
                        onClick={handleSaveBilling}
                        className="h-10 px-3 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold"
                      >
                        Save Billing Status
                      </Button>
                    </div>
                  </div>

                  {/* Assign Branch / Coordinator */}
                  <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#212E61] flex items-center gap-1.5">
                      <Building2 size={14} /> Assign Branch / Coordinator
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <select
                        value={branchChoice}
                        onChange={(e) => setBranchChoice(e.target.value)}
                        className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs font-semibold text-[#263044]"
                      >
                        {branchChoice &&
                          branchChoice !== "global" &&
                          !dispatchHubs.some((b) => b.id === branchChoice) && (
                            <option value={branchChoice}>{branchChoice}</option>
                          )}
                        <option value="global">All Hubs / Central Dispatch</option>
                        {dispatchHubs.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={branchNote}
                        onChange={(e) => setBranchNote(e.target.value)}
                        placeholder="Optional coordinator dispatch instruction..."
                        className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs text-[#263044]"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        disabled={actionBusy}
                        onClick={handleAssignBranch}
                        className="h-10 px-3 rounded-xl text-xs font-semibold"
                      >
                        Assign Branch
                      </Button>
                    </div>
                  </div>

                  {/* Request Missing Info */}
                  <div className="p-4 rounded-xl bg-[#FEF3C7]/50 border border-[#FDE68A] space-y-2.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#92400E]">
                      Request Missing Info from Family
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="text"
                        value={missingInfoNote}
                        onChange={(e) => setMissingInfoNote(e.target.value)}
                        placeholder="e.g., Please confirm preferred hospital phone number and gate passcode."
                        className="flex-1 h-10 px-3 rounded-xl border border-[#FDE68A] bg-white text-xs text-[#263044]"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        disabled={actionBusy}
                        onClick={handleRequestMissingInfo}
                        className="h-10 px-4 rounded-xl border-[#CEA663] text-[#86602B] text-xs font-semibold shrink-0"
                      >
                        Request Missing Info
                      </Button>
                    </div>
                  </div>

                  {/* Primary Governance Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        disabled={actionBusy}
                        onClick={handleApproveAndActivate}
                        className="h-11 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold gap-1.5"
                      >
                        <UserCheck size={15} />
                        Approve &amp; Activate Client
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={actionBusy}
                        onClick={handleReject}
                        className="h-11 px-4 rounded-xl border-[#FECACA] text-[#991B1B] hover:bg-[#FEE2E2] text-xs font-semibold gap-1.5"
                      >
                        <UserX size={15} />
                        Reject
                      </Button>
                    </div>

                    {roleMode === "SUPERADMIN" && (confirmDelete ? (
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="danger"
                          disabled={actionBusy}
                          onClick={handleDelete}
                          className="h-10 px-3 rounded-xl text-xs font-semibold"
                        >
                          Confirm Delete
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setConfirmDelete(false)}
                          className="h-10 px-3 rounded-xl text-xs font-semibold"
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => setConfirmDelete(true)}
                        className="h-10 px-3 rounded-xl text-[#667085] hover:text-[#991B1B] hover:bg-[#FEE2E2] text-xs font-semibold gap-1.5"
                      >
                        <Trash2 size={14} /> Remove
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              {/* =================================================================
                  ROLE PANEL B: RN SUPERVISOR (/admin/rm) CARE READINESS REVIEW
                 ================================================================= */}
              {roleMode === "RN" && (
                <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#212E61] flex items-center gap-1.5">
                      <Stethoscope size={15} /> RN Care Scope &amp; Pre-Activation Readiness
                    </p>
                    {activeRecord.rnCarePlanApproved && (
                      <span className="px-2.5 py-0.5 rounded-md bg-[#D1FAE5] text-[#065F46] border border-[#A7F3D0] text-xs font-semibold">
                        Signed Off by RN
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1">
                        Care Assessment Finding
                      </label>
                      <select
                        value={rnAssessmentStatus}
                        onChange={(e) => setRnAssessmentStatus(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs font-semibold text-[#263044]"
                      >
                        <option value="READY_FOR_CARE">Ready for Home Care</option>
                        <option value="HOME_VISIT_NEEDED">Needs RN Home Visit First</option>
                        <option value="SPECIAL_SUPPORT_NEEDED">Needs Senior Care Assistant</option>
                        <option value="PENDING_CARE_ASSESSMENT">Pending RN Review</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1">
                        Recommended Service Tier
                      </label>
                      <select
                        value={rnTier}
                        onChange={(e) => setRnTier(e.target.value as ServiceTierId)}
                        className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs font-semibold text-[#263044]"
                      >
                        {SERVICE_TIERS.map((tier) => (
                          <option key={tier.id} value={tier.id}>
                            {tier.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="flex items-center gap-2 p-3 rounded-xl bg-white border border-[#E6EAF0] text-xs font-semibold text-[#263044] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rnHospitalChecked}
                        onChange={(e) => setRnHospitalChecked(e.target.checked)}
                        className="w-4 h-4 accent-[#212E61]"
                      />
                      <span>Preferred Hospital Escalation Verified</span>
                    </label>
                    <label className="flex items-center gap-2 p-3 rounded-xl bg-white border border-[#E6EAF0] text-xs font-semibold text-[#263044] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rnNurseDietChecked}
                        onChange={(e) => setRnNurseDietChecked(e.target.checked)}
                        className="w-4 h-4 accent-[#212E61]"
                      />
                      <span>Personal Nurse &amp; Dietician Contacts Verified</span>
                    </label>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1">
                      RN Non-Medical Care Plan &amp; Escalation Notes
                    </label>
                    <textarea
                      rows={3}
                      value={rnNote}
                      onChange={(e) => setRnNote(e.target.value)}
                      placeholder="Document mobility transfer guidance, approved meal reheating rules, and escalation contacts..."
                      className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-white text-xs sm:text-sm text-[#263044] outline-none focus:border-[#212E61]"
                    />
                  </div>

                  <Button
                    type="button"
                    disabled={actionBusy}
                    onClick={handleRnApprove}
                    className="h-11 px-5 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold gap-1.5"
                  >
                    <ShieldCheck size={16} />
                    {actionBusy ? "Saving Sign-Off..." : "Approve Care Plan & Care Readiness"}
                  </Button>
                </div>
              )}

              {/* =================================================================
                  ROLE PANEL C: BRANCH COORDINATOR (/admin/coordinator) DISPATCH
                 ================================================================= */}
              {(roleMode === "COORDINATOR" || roleMode === "HR") && (
                <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#212E61] flex items-center gap-1.5">
                      <Users size={15} /> Branch Dispatch &amp; Caregiver Assignment
                    </p>
                    <span className="text-xs font-semibold text-[#667085]">
                      {branchId.toUpperCase()} Hub
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1">
                        Shift Schedule Window
                      </label>
                      <select
                        value={coordShiftType}
                        onChange={(e) => setCoordShiftType(e.target.value as CanonicalShiftType)}
                        className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs font-semibold text-[#263044]"
                      >
                        {coordShiftType && !SHIFT_OPTIONS.includes(coordShiftType) && (
                          <option value={coordShiftType}>{coordShiftType}</option>
                        )}
                        {SHIFT_OPTIONS.map((shift) => (
                          <option key={shift} value={shift}>
                            {shift}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1">
                        Assign Available Caregiver (PCA to SCA II)
                      </label>
                      <select
                        value={coordCaregiverId}
                        onChange={(e) => setCoordCaregiverId(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs font-semibold text-[#263044]"
                      >
                        <option value="">Select caregiver to dispatch...</option>
                        {caregivers.map((cg) => {
                          const cgRank = cg.requestedRank || cg.rank || cg.tier;
                          const surgeBlocked =
                            activeRecord.serviceTier === "TIER_5" &&
                            !isRankEligibleForTier5Surge(cgRank);
                          const rankCheck = evaluateShiftRankEligibility({
                            caregiverRank: cgRank,
                            serviceTier: activeRecord.serviceTier,
                            careSpecialty: (activeRecord as any).careSpecialty || "GENERAL",
                          });
                          const ineligible = surgeBlocked || !rankCheck.eligible;
                          return (
                            <option
                              key={cg.id}
                              value={cg.uid || cg.id}
                              disabled={ineligible}
                            >
                              {cg.fullName || cg.full_name} ({getRankDefinition(cgRank).shortLabel})
                              {ineligible ? ` (Requires ${rankCheck.requiredRankLabel})` : ""}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1">
                      Landmark Travel Window &amp; Day-7 Rotation Note
                    </label>
                    <input
                      type="text"
                      value={coordDispatchNote}
                      onChange={(e) => setCoordDispatchNote(e.target.value)}
                      placeholder="e.g., Gate confirmation via primary NOK; relief caregiver set for Day 7."
                      className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs sm:text-sm text-[#263044]"
                    />
                  </div>

                  <Button
                    type="button"
                    disabled={actionBusy}
                    onClick={handleCoordinatorDispatch}
                    className="h-11 px-5 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold gap-1.5"
                  >
                    <Calendar size={16} />
                    {actionBusy ? "Dispatching..." : "Assign & Dispatch Caregiver"}
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
