import React, { useState, useEffect, useMemo } from "react";
import { Routes, Route, Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import DashboardLayout from "../../components/layout/DashboardLayout";
import {
  Activity,
  BookOpen,
  ClipboardCheck,
  Compass,
  MapPin,
  GraduationCap,
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,
  UserCheck,
  Plus,
  Trash2,
  LayoutDashboard,
  ChevronRight,
  Users,
  Award,
  ClipboardList,
  FileText,
  HeartHandshake,
  MessageSquare,
  Settings,
  Stethoscope,
  TrendingUp,
  Gift,
  Navigation,
  Wallet,
} from "lucide-react";
import { CareWalletOperationalList } from "../../components/common/CareWalletStatusBadge";
import { CertificateGeneratorModule } from "../../components/admin/CertificateGeneratorModule";
import StaffReprimandPanel from "../../components/care/StaffReprimandPanel";
import { ApplicantManager } from "../admin/ApplicantManager";
import ClientAssessmentsQueue from "../../components/admin/ClientAssessmentsQueue";
import { useVacsData } from "../../context/VacsDataContext";
import { auth, db } from "../../lib/firebase";
import {
  collection,
  query,
  where,
  onSnapshot,
  updateDoc,
  doc,
} from "firebase/firestore";
import AppDownloadCenter from "../../components/dashboard/AppDownloadCenter";
import { Button } from "../../components/ui/Button";
import { cn } from "../../lib/utils";
import OnboardingModal from "../../components/care/OnboardingModal";
import CareLogsFeed from "../../components/care/CareLogsFeed";
import AcademyModule from "../../components/care/AcademyModule";
import CmsManagerModule from "../../components/care/CmsManagerModule";
import ProfileKycModule from "../../components/care/ProfileKycModule";
import AdminProfileSettingsView from "../../components/dashboard/AdminProfileSettingsView";
import SecurityDeskModule from "../../components/care/SecurityDeskModule";
import { TeamCliqRouteView } from "../../components/care/PersistentTeamCliqShell";
import EmergencyBroadcastModal from "../../components/care/EmergencyBroadcastModal";
import { KpiStatCard, QualityScoreRing } from "../../components/admin/DashboardCharts";
import { computeOperationalMetrics } from "../../lib/operationalMetrics";
import { deriveRecordState, isBeneficiaryUnderRnOversight } from "../../lib/rbac";
import RnCarePlansView from "../../components/rn/RnCarePlansView";
import ReferralsDashboardPanel from "../shared/ReferralsDashboardView";
import StaffRouteNavigator from "../../components/care/StaffRouteNavigator";
import {
  RnAssignedBeneficiariesView,
  RnCareObservationsView,
  RnCareQualityComplianceView,
  RnOversightReportsView,
  RnRestrictedFinanceNotice,
  RnSettingsView,
} from "../../components/rn/RnOversightModules";
import { formatCaregiverRank, setActiveDemoCaregiverPersona } from "../../lib/autoUsers";
import { computeKycCompletion, getRankDefinition } from "../../lib/vacsTypes";
import {
  ShiftHandoverPanel,
  ShiftOversightQueue,
} from "../../components/care/ShiftTimerAndHandover";
import {
  formatWatDateTime,
  formatWatScheduleRange,
} from "../../lib/nigeriaTime";

function toMs(val: any): number {
  if (!val) return 0;
  if (typeof val === "number") return val;
  if (typeof val === "string") {
    const t = Date.parse(val);
    return isNaN(t) ? 0 : t;
  }
  if (typeof val?.toMillis === "function") return val.toMillis();
  if (typeof val?.seconds === "number") return val.seconds * 1000;
  return 0;
}

export default function RNDashboard({ user, onLogout }: any) {
  const navigate = useNavigate();
  const location = useLocation();
  const basePath = location.pathname.startsWith("/admin/rn") ? "/admin/rn" : "/admin/rm";
  const { pendingAssessmentsCount } = useVacsData();

  const menuItems = [
    { path: basePath, label: "RN Overview", mobileLabel: "Overview", icon: LayoutDashboard, keywords: "home overview dashboard rn quality metrics" },
    {
      path: `${basePath}/beneficiaries`,
      label: "Assigned Beneficiaries",
      mobileLabel: "Recipients",
      icon: HeartHandshake,
      section: "Care Oversight",
      keywords: "beneficiaries recipients clients care plans assigned",
    },
    {
      path: `${basePath}/assessments`,
      label: "Client Assessments",
      mobileLabel: "Assessments",
      icon: ClipboardList,
      section: "Care Oversight",
      badgeCount: pendingAssessmentsCount,
      keywords: "care plans assessments checklists review recommendations",
    },
    {
      path: `${basePath}/care-plans`,
      label: "Care Plans & Routines",
      mobileLabel: "Plans",
      icon: ClipboardCheck,
      section: "Care Oversight",
      keywords: "care plans daily routines tasks publish family",
    },
    {
      path: `${basePath}/care-log`,
      label: "Service Report Reviews",
      mobileLabel: "Reports",
      icon: Activity,
      section: "Care Oversight",
      keywords: "service reports approve reject return care notes wellness",
    },
    {
      path: `${basePath}/observations`,
      label: "Care Observations",
      mobileLabel: "Observe",
      icon: Stethoscope,
      section: "Care Oversight",
      keywords: "observations corrective actions quality check non-medical",
    },
    {
      path: `${basePath}/staff`,
      label: "Caregiver Supervision",
      mobileLabel: "Caregivers",
      icon: UserCheck,
      section: "Supervision & Safety",
      keywords: "caregivers supervision kyc credentials standing guarantors",
    },
    {
      path: `${basePath}/audit`,
      label: "Visit Sign-Off Queue",
      mobileLabel: "Sign-Off",
      icon: CheckCircle2,
      section: "Supervision & Safety",
      keywords: "visit sign off shift review handover queue",
    },
    {
      path: `${basePath}/security`,
      label: "Incidents & Escalations",
      mobileLabel: "Escalations",
      icon: ShieldAlert,
      section: "Supervision & Safety",
      keywords: "incidents escalations emergency alerts safety",
    },
    {
      path: `${basePath}/wallet-status`,
      label: "Care Wallet Status",
      mobileLabel: "Funding",
      icon: Wallet,
      section: "Supervision & Safety",
      keywords: "care wallet funded underfunded paused status",
    },
    {
      path: `${basePath}/quality`,
      label: "Care Quality",
      mobileLabel: "Quality",
      icon: TrendingUp,
      section: "Quality & Reports",
      keywords: "care quality benchmarks scores oversight",
    },
    {
      path: `${basePath}/compliance`,
      label: "Compliance",
      mobileLabel: "Compliance",
      icon: ShieldCheck,
      section: "Quality & Reports",
      keywords: "compliance vacs standards watchlist audit",
    },
    {
      path: `${basePath}/reports`,
      label: "Oversight Reports",
      mobileLabel: "Summary",
      icon: FileText,
      section: "Quality & Reports",
      keywords: "oversight reports export csv summary",
    },
    {
      path: `${basePath}/academy`,
      label: "Training & Exams",
      mobileLabel: "Training",
      icon: GraduationCap,
      section: "Training & Workspace",
      keywords: "training academy courses certifications",
    },
    {
      path: `${basePath}/guide`,
      label: "RN Guide & Check",
      mobileLabel: "Guide",
      icon: Compass,
      section: "Training & Workspace",
      keywords: "rn guide playbook checklist daily routine",
    },
    {
      path: `${basePath}/cms`,
      label: "Care Guides & SOPs",
      mobileLabel: "Guides",
      icon: BookOpen,
      section: "Training & Workspace",
      keywords: "cms routines guides sops",
    },
    {
      path: `${basePath}/cliq`,
      label: "Messages",
      mobileLabel: "Messages",
      icon: MessageSquare,
      section: "Training & Workspace",
      keywords: "cliq messages team alerts communications",
    },
    {
      path: `${basePath}/route-map`,
      label: "Route Map",
      mobileLabel: "Route",
      icon: Navigation,
      section: "Training & Workspace",
      keywords: "route map directions trip ping navigation gps",
    },
    {
      path: `${basePath}/reprimands`,
      label: "Staff Warnings",
      mobileLabel: "Warnings",
      icon: ShieldAlert,
      section: "Training & Workspace",
      keywords: "3 strike reprimand warnings lift request",
    },
    {
      path: `${basePath}/referrals`,
      label: "Refer & Earn",
      mobileLabel: "Refer",
      icon: Gift,
      section: "Training & Workspace",
      keywords: "referrals refer earn campaigns flyers share handle rewards",
    },
    {
      path: `${basePath}/profile`,
      label: "My Profile & Resume",
      mobileLabel: "Profile",
      icon: UserCheck,
      section: "Training & Workspace",
      keywords: "profile resume cv photo bank nin guarantors 2fa security password settings",
    },
    {
      path: `${basePath}/settings`,
      label: "Settings",
      mobileLabel: "Settings",
      icon: Settings,
      section: "Training & Workspace",
      keywords: "settings profile scope boundary",
    },
  ];

  return (
    <DashboardLayout user={user} onLogout={onLogout} menuItems={menuItems}>
      <Routes>
        <Route index element={<RNOverview rnUser={user} basePath={basePath} />} />
        <Route path="beneficiaries" element={<RnAssignedBeneficiariesView rnUser={user} />} />
        <Route path="care-plans" element={<RnCarePlansView rnUser={user} />} />
        <Route
          path="assessments"
          element={
            <ClientAssessmentsQueue
              roleMode="RN"
              user={user}
              branchId={user?.branchId || "owerri"}
            />
          }
        />
        <Route path="care-log" element={<RNCareLogPage rnUser={user} basePath={basePath} />} />
        <Route path="observations" element={<RnCareObservationsView rnUser={user} />} />
        <Route path="quality" element={<RnCareQualityComplianceView rnUser={user} mode="quality" />} />
        <Route path="compliance" element={<RnCareQualityComplianceView rnUser={user} mode="compliance" />} />
        <Route path="reports" element={<RnOversightReportsView rnUser={user} basePath={basePath} />} />
        <Route path="route-map" element={<StaffRouteNavigator user={user} roleLabel="RN Supervisor" />} />
        <Route path="reprimands" element={<StaffReprimandPanel user={user} mode="STAFF" />} />
        <Route path="referrals" element={<ReferralsDashboardPanel user={user} />} />
        <Route
          path="profile"
          element={
            <AdminProfileSettingsView
              user={user}
              roleMode="RN"
              roleTitle="Registered Nurse Supervisor (RN)"
              portalPath="/login/rn-supervisor"
              scopeLabel="Care Quality Oversight"
            />
          }
        />
        <Route path="settings" element={<RnSettingsView rnUser={user} />} />
        <Route path="cliq" element={<TeamCliqRouteView />} />
        <Route path="academy" element={<AcademyModule user={user} initialTab="tiered" />} />
        <Route path="guide" element={<AcademyModule user={user} initialTab="coordinator" />} />
        <Route
          path="security"
          element={
            <SecurityDeskModule
              user={user}
              roleMode="RN"
              onInspectKyc={(cgId) => navigate(`${basePath}/staff?id=${cgId}`)}
            />
          }
        />
        <Route path="staff" element={<RNStaffCredentialsView rnUser={user} />} />
        <Route path="certificates" element={<CertificateGeneratorModule viewerRole="RN" currentUserName={user?.email || "RN Supervisor"} />} />
        <Route
          path="enrollments"
          element={
            <ApplicantManager
              user={user}
              branchId={user?.branchId || "owerri"}
              isSuper={false}
              viewerRole="RN"
            />
          }
        />
        <Route path="cms" element={<CmsManagerModule user={user} />} />
        <Route path="audit" element={<RNVisitSignOffQueuePage rnUser={user} basePath={basePath} />} />

        {/* Explicitly block financial & payroll controls from RN Oversight */}
        <Route
          path="wallet-status"
          element={<CareWalletOperationalList roleLabel="RN Supervisor" />}
        />
        <Route path="payroll-review" element={<RnRestrictedFinanceNotice />} />
        <Route path="calculator" element={<RnRestrictedFinanceNotice />} />

        {/* Legacy oversight routes preserved */}
        <Route path="onboarding" element={<OnboardingAndRoutines rnUser={user} />} />
        <Route path="downloads" element={<AppDownloadCenter role="rn" />} />
        <Route path="alerts" element={<AlertTracker />} />
        <Route path="care-audit" element={<CareQualityAudit rnUser={user} />} />
        <Route
          path="*"
          element={
            <div className="p-12 text-center text-[#667085] font-semibold text-sm">
              Select an RN oversight view from the menu.
            </div>
          }
        />
      </Routes>
    </DashboardLayout>
  );
}

function RNCareLogPage({ rnUser, basePath = "/admin/rn" }: { rnUser: any; basePath?: string }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#263044] tracking-tight">
            Care Log &amp; Wellness Oversight
          </h2>
          <p className="text-sm font-medium text-[#667085] mt-1">
            Review caregiver Wellness Readings, Daily Care Activity logs, and client care routines.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <Link to={`${basePath}/care-plans`}>
            <Button className="h-11 px-4 rounded-xl text-xs font-semibold">
              Manage Care Plans
            </Button>
          </Link>
          <Link to={`${basePath}/audit`}>
            <Button variant="outline" className="h-11 px-4 rounded-xl text-xs font-semibold">
              Shift Sign-Off Queue
            </Button>
          </Link>
        </div>
      </div>

      <CareLogsFeed reviewerUser={rnUser} viewerRole="RN" maxItems={30} />
      <ShiftHandoverPanel
        user={rnUser}
        activeShift={null}
        roleMode="RN"
      />
    </div>
  );
}

function RNVisitSignOffQueuePage({ rnUser, basePath = "/admin/rn" }: { rnUser: any; basePath?: string }) {
  const [shifts, setShifts] = useState<any[]>([]);
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, "shifts"),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort(
          (a: any, b: any) =>
            toMs(b.createdAt || b.startTime) - toMs(a.createdAt || a.startTime)
        );
        setShifts(list);
      },
      () => {}
    );
    return () => unsub();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[#212E61] tracking-tight">
            RN Shift Sign-Off &amp; Visit Review Queue
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Verify caregiver shift check-in/out logs, handover notes, and care quality adherence.
          </p>
        </div>
        <Link to={`${basePath}/care-log`} className="shrink-0">
          <Button variant="outline" className="h-10 px-4 rounded-xl text-xs font-semibold">
            Back to Service Reports
          </Button>
        </Link>
      </div>
      <ShiftOversightQueue reviewerUser={rnUser} reviewerRole="RN" shifts={shifts} />
    </div>
  );
}

function RNStaffCredentialsView({ rnUser }: { rnUser: any }) {
  const [searchParams] = useSearchParams();
  const initialId = searchParams.get("id");
  const [viewMode, setViewMode] = useState<"kyc" | "directory">("kyc");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2 p-1.5 bg-[#F1F5F9] rounded-xl">
          <button
            type="button"
            onClick={() => setViewMode("kyc")}
            className={cn(
              "px-4 py-2.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors min-h-[44px]",
              viewMode === "kyc"
                ? "bg-[#212E61] text-white"
                : "text-[#667085] hover:text-[#263044]"
            )}
          >
            ID, Bank &amp; Guarantors Vault
          </button>
          <button
            type="button"
            onClick={() => setViewMode("directory")}
            className={cn(
              "px-4 py-2.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors min-h-[44px]",
              viewMode === "directory"
                ? "bg-[#212E61] text-white"
                : "text-[#667085] hover:text-[#263044]"
            )}
          >
            Staff Standing &amp; CSV Export
          </button>
        </div>
      </div>

      {viewMode === "kyc" ? (
        <ProfileKycModule user={rnUser} mode="RN" initialCaregiverId={initialId} />
      ) : (
        <StaffPerformance rnUser={rnUser} />
      )}
    </div>
  );
}

function RNOverview({ rnUser, basePath = "/admin/rn" }: { rnUser: any; basePath?: string }) {
  const navigate = useNavigate();
  const { clientEnrollments } = useVacsData();
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [incomingEmergencies, setIncomingEmergencies] = useState<any[]>([]);
  const [careLogs, setCareLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [editingCaregiver, setEditingCaregiver] = useState<any | null>(null);
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);
  const [selectedSwitchCaregiverId, setSelectedSwitchCaregiverId] = useState<string>("CAREGIVER_A");

  useEffect(() => {
    const cgQ = query(collection(db, "users"), where("role", "==", "CAREGIVER"));
    const unsubCg = onSnapshot(
      cgQ,
      (snapshot) => {
        setCaregivers(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      () => setLoading(false)
    );

    const unsubClients = onSnapshot(
      collection(db, "clients"),
      (snapshot) => setClients(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );

    const unsubShifts = onSnapshot(
      collection(db, "shifts"),
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort(
          (a: any, b: any) =>
            toMs(b.createdAt || b.startTime) - toMs(a.createdAt || a.startTime)
        );
        setShifts(list);
      },
      () => {}
    );

    const unsubAlerts = onSnapshot(
      collection(db, "notifications"),
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a: any, b: any) => toMs(b.createdAt) - toMs(a.createdAt));
        setAlerts(list);
      },
      () => {}
    );

    const unsubLogs = onSnapshot(
      collection(db, "care_logs"),
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a: any, b: any) => toMs(b.timestamp) - toMs(a.timestamp));
        setCareLogs(list);
      },
      () => {}
    );

    const unsubEmergencies = onSnapshot(
      collection(db, "security_incidents"),
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter(
            (i: any) =>
              i.emergencyStatus !== "RESOLVED" &&
              i.status !== "RESOLVED" &&
              i.status !== "CLOSED"
          )
          .sort((a: any, b: any) => toMs(b.createdAt) - toMs(a.createdAt));
        setIncomingEmergencies(list);
      },
      () => {}
    );

    return () => {
      unsubCg();
      unsubClients();
      unsubShifts();
      unsubAlerts();
      unsubLogs();
      unsubEmergencies();
    };
  }, []);

  const showNotice = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const scopedClients = useMemo(
    () => clients.filter((c) => isBeneficiaryUnderRnOversight(c, rnUser)),
    [clients, rnUser]
  );
  const scopedEnrollments = useMemo(
    () => clientEnrollments.filter((e) => isBeneficiaryUnderRnOversight(e, rnUser)),
    [clientEnrollments, rnUser]
  );
  const scopedLogs = useMemo(
    () => careLogs.filter((l) => isBeneficiaryUnderRnOversight(l, rnUser)),
    [careLogs, rnUser]
  );

  const ops = useMemo(
    () =>
      computeOperationalMetrics({
        users: caregivers,
        clients: scopedClients,
        enrollments: scopedEnrollments,
        shifts,
        careLogs: scopedLogs,
        incidents: incomingEmergencies,
      }),
    [caregivers, scopedClients, scopedEnrollments, shifts, scopedLogs, incomingEmergencies]
  );

  const reportsRequiringAction = useMemo(() => {
    return scopedLogs.filter((l) => {
      const st = String(l.reportStatus || "").toUpperCase();
      if (st) return st === "SUBMITTED" || st === "COORDINATOR_REVIEWED";
      return l.rnReviewed !== true;
    });
  }, [scopedLogs]);

  const activeAlerts = alerts.filter(
    (a) => !a.read && !a.resolved && a.type !== "EMERGENCY_BROADCAST"
  );
  const openAudits = shifts.filter((s) => !s.rnAudited);
  const watchlist = caregivers.filter(
    (c) => Number(c.compliance_strikes || 0) > 0
  );

  const reportApprovalPct: number | null = scopedLogs.length
    ? Math.round((ops.reportsRnApproved / scopedLogs.length) * 100)
    : null;
  const carePlanAdherencePct: number | null = scopedEnrollments.length
    ? Math.round((ops.carePlansApproved / scopedEnrollments.length) * 100)
    : null;
  const kycReadyCount = caregivers.filter((cg) => {
    const kyc = computeKycCompletion(cg);
    const isVerified = String(cg.verificationStatus || "").toUpperCase() === "VERIFIED";
    return (isVerified && kyc.pct >= 80) || (kyc.pct === 100 && kyc.blockers.length === 0);
  }).length;
  const kycReadinessPct: number | null = caregivers.length
    ? Math.round((kycReadyCount / caregivers.length) * 100)
    : null;
  const incidentFollowUpPct: number | null = incomingEmergencies.length
    ? Math.round((ops.resolvedIncidents / incomingEmergencies.length) * 100)
    : null;

  const activeQualityMetrics = [
    ops.serviceCompliancePct,
    reportApprovalPct,
    carePlanAdherencePct,
    kycReadinessPct,
    incidentFollowUpPct,
  ].filter((v): v is number => v !== null);
  const qualityCompositePct: number | null = activeQualityMetrics.length
    ? Math.round(
        activeQualityMetrics.reduce((sum, val) => sum + val, 0) /
          activeQualityMetrics.length
      )
    : null;

  const handleInterveneAlert = async (alertId: string) => {
    try {
      await updateDoc(doc(db, "notifications", alertId), {
        read: true,
        resolved: true,
        resolvedBy:
          rnUser?.fullName || auth.currentUser?.email || "RN Supervisor",
        resolvedAt: new Date().toISOString(),
      });
      showNotice("Intervention logged and alert marked resolved.");
    } catch (error: any) {
      showNotice(`Could not update alert: ${error.message}`);
    }
  };

  const handleSignOffShift = async (shiftId: string) => {
    try {
      await updateDoc(doc(db, "shifts", shiftId), {
        rnAudited: true,
        rnReviewedBy:
          rnUser?.fullName || auth.currentUser?.email || "RN Supervisor",
        auditedAt: new Date().toISOString(),
      });
      showNotice("Visit review signed off and verified.");
    } catch (error: any) {
      showNotice(`Could not sign off visit: ${error.message}`);
    }
  };

  const handleClearComplianceStrike = async (cg: any) => {
    try {
      const nextStrikes = Math.max(0, (cg.compliance_strikes || 1) - 1);
      await updateDoc(doc(db, "users", cg.id), {
        compliance_strikes: nextStrikes,
        complianceReviewedAt: new Date().toISOString(),
      });
      showNotice(`Quality review saved for ${cg.fullName || cg.email}.`);
    } catch (error: any) {
      showNotice(`Review update failed: ${error.message}`);
    }
  };

  return (
    <div className="space-y-6">
      {statusMessage && (
        <div className="px-4 py-3.5 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-sm font-semibold flex items-center justify-between gap-3">
          <span className="min-w-0 break-words">{statusMessage}</span>
          <CheckCircle2 size={18} className="shrink-0" />
        </div>
      )}

      {/* Header & Non-Medical Care Scope Notice */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
            RN Oversight Dashboard
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Professional oversight, care quality, report reviews, and non-medical caregiver supervision.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link to={`${basePath}/observations`}>
            <Button variant="outline" className="h-10 px-4 rounded-xl text-xs font-semibold gap-1.5">
              <Stethoscope size={15} /> Log Observation
            </Button>
          </Link>
          <Button
            type="button"
            variant="danger"
            onClick={() => setShowEmergencyModal(true)}
            className="h-10 px-4 rounded-xl text-xs font-bold gap-1.5"
          >
            <ShieldAlert size={15} /> Raise Escalation
          </Button>
        </div>
      </div>

      <div className="px-4 py-3 rounded-xl bg-[#EEF6F9] border border-[#CFE0E5] text-xs text-[#212E61] flex items-center gap-2.5">
        <ShieldCheck size={16} className="text-[#0F4C5C] shrink-0" />
        <span>
          <strong>VACS Non-Medical Care Standard:</strong> RN Oversight supervises care routines, comfort, hydration, service report quality, and external doctor referrals. We do not diagnose or prescribe.
        </span>
      </div>

      <EmergencyBroadcastModal
        isOpen={showEmergencyModal}
        onClose={() => setShowEmergencyModal(false)}
        user={{ ...rnUser, role: "RN" }}
        onSent={(summary) => showNotice(summary)}
      />

      {/* 4 Primary RN Oversight KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiStatCard
          label="Active Care Recipients"
          value={ops.totalBeneficiaries}
          subtext={`${ops.activeBeneficiaries} active under oversight`}
          icon={HeartHandshake}
          tone="teal"
          to={`${basePath}/beneficiaries`}
        />
        <KpiStatCard
          label="Reports to Review"
          value={reportsRequiringAction.length}
          subtext={`${ops.totalReports} total submitted`}
          icon={FileText}
          tone="gold"
          to={`${basePath}/care-log`}
        />
        <KpiStatCard
          label="Care Plans Awaiting Review"
          value={ops.carePlansAwaitingReview}
          subtext={`${ops.carePlansApproved} plans approved`}
          icon={ClipboardCheck}
          tone="rose"
          to={`${basePath}/assessments`}
        />
        <KpiStatCard
          label="Care Compliance"
          value={ops.serviceCompliancePct === null ? "—" : `${ops.serviceCompliancePct}%`}
          subtext={
            ops.serviceCompliancePct === null
              ? "No verified visits yet"
              : `${ops.completedVisits} verified visits`
          }
          icon={CheckCircle2}
          tone="mint"
          to={`${basePath}/compliance`}
        />
      </div>

      {/* Middle Grid: Service Reports Requiring Action + Care Quality Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden flex flex-col">
          <div className="p-4 sm:p-5 border-b border-[#E6EAF0] flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#212E61] tabular-nums">
              Reports Requiring Action ({reportsRequiringAction.length})
            </h3>
            <Link
              to={`${basePath}/care-log`}
              className="text-xs font-semibold text-[#212E61] hover:underline flex items-center gap-1"
            >
              View All <ChevronRight size={14} />
            </Link>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F8FA] text-[#667085] uppercase font-semibold border-b border-[#E6EAF0]">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Care Recipient</th>
                  <th className="px-4 py-3">Caregiver</th>
                  <th className="px-4 py-3">Service</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0]">
                {reportsRequiringAction.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#667085]">
                      All submitted service reports have been reviewed.
                    </td>
                  </tr>
                ) : (
                  reportsRequiringAction.slice(0, 6).map((log) => (
                    <tr key={log.id} className="hover:bg-[#F7F8FA]">
                      <td className="px-4 py-3 text-[#667085] tabular-nums whitespace-nowrap">
                        {log.watTimestamp
                          ? String(log.watTimestamp).slice(0, 16)
                          : log.timestamp
                          ? formatWatDateTime(toMs(log.timestamp)).slice(0, 12)
                          : "Recent"}
                      </td>
                      <td className="px-4 py-3 font-bold text-[#212E61]">
                        {log.clientName || "Client Visit"}
                      </td>
                      <td className="px-4 py-3 text-[#475569]">
                        {log.caregiverName || "Caregiver"}
                      </td>
                      <td className="px-4 py-3 text-[#475569] whitespace-nowrap">
                        {log.serviceType || log.serviceTier || "Personal Care"}
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] font-semibold whitespace-nowrap">
                          {log.reportStatus === "COORDINATOR_REVIEWED" ? "Routed" : "Pending"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          onClick={() => navigate(`${basePath}/care-log`)}
                          className="h-8 px-3 rounded-lg bg-[#212E61] text-white text-xs font-semibold"
                        >
                          Review
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E6EAF0] rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#212E61]">Care Quality Overview</h3>
            <Link to={`${basePath}/quality`} className="text-xs font-semibold text-[#212E61] hover:underline">
              Details
            </Link>
          </div>
          <QualityScoreRing
            scorePct={qualityCompositePct}
            items={[
              {
                label: "Care Plan Approval",
                valuePct: carePlanAdherencePct,
                detail: scopedEnrollments.length
                  ? `${ops.carePlansApproved} of ${scopedEnrollments.length} plans`
                  : "No care plans yet",
              },
              {
                label: "Report Approval Rate",
                valuePct: reportApprovalPct,
                detail: scopedLogs.length
                  ? `${ops.reportsRnApproved} of ${scopedLogs.length} reports`
                  : "No reports yet",
              },
              {
                label: "Attendance Compliance",
                valuePct: ops.serviceCompliancePct,
                detail:
                  ops.serviceCompliancePct === null
                    ? "No verified visits yet"
                    : `${ops.completedVisits} verified visits`,
              },
              {
                label: "Caregiver KYC Ready",
                valuePct: kycReadinessPct,
                detail: caregivers.length
                  ? `${kycReadyCount} of ${caregivers.length} cleared`
                  : "No caregivers yet",
              },
              {
                label: "Incident Follow-Up",
                valuePct: incidentFollowUpPct,
                detail: incomingEmergencies.length
                  ? `${ops.resolvedIncidents} of ${incomingEmergencies.length} resolved`
                  : "No incidents recorded",
              },
            ]}
          />
          <p className="text-xs text-[#667085]">
            Averages only active database records across visits, care plans, reports, caregiver KYC, and incidents.
          </p>
        </div>
      </div>

      {/* Bottom Grid: Active Escalations & Care Concerns + RN Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-[#E6EAF0] flex items-center justify-between">
            <h3 className="text-base font-bold text-[#212E61] flex items-center gap-2">
              <ShieldAlert size={18} className="text-[#991B1B]" />
              <span>Active Escalations &amp; Care Concerns ({incomingEmergencies.length + activeAlerts.length})</span>
            </h3>
            <Link to={`${basePath}/security`} className="text-xs font-semibold text-[#212E61] hover:underline">
              View All
            </Link>
          </div>

          <div className="p-4 sm:p-5 space-y-3">
            {incomingEmergencies.length === 0 && activeAlerts.length === 0 ? (
              <div className="p-6 text-center bg-[#EEF8F2] border border-[#D0EBDC] rounded-xl">
                <CheckCircle2 size={24} className="text-[#15803D] mx-auto mb-1.5" />
                <p className="text-sm font-bold text-[#212E61]">No Open Care Escalations</p>
                <p className="text-xs text-[#667085] mt-0.5">
                  All incident flags and wellness alerts have been resolved.
                </p>
              </div>
            ) : (
              <>
                {incomingEmergencies.slice(0, 3).map((inc) => (
                  <div
                    key={inc.id}
                    className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#991B1B] truncate">
                        {inc.clientName || inc.reporterName || "Emergency Notice"} — {inc.category || inc.emergencyType || "Escalation"}
                      </p>
                      <p className="text-xs text-[#7F1D1D] mt-0.5 truncate">
                        {deriveRecordState(inc) || "Imo State"} · {inc.watTimestamp || "Active"}
                      </p>
                    </div>
                    <Link to={`${basePath}/security`} className="shrink-0">
                      <Button size="sm" variant="danger" className="h-8 px-3 rounded-lg text-xs">
                        Escalate / Review
                      </Button>
                    </Link>
                  </div>
                ))}
                {activeAlerts.slice(0, 3).map((al) => (
                  <div
                    key={al.id}
                    className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#212E61] truncate">
                        {al.title || "Care Concern Notice"}
                      </p>
                      <p className="text-xs text-[#667085] truncate">{al.message || al.text}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleInterveneAlert(al.id)}
                      className="h-8 px-3 rounded-lg text-xs shrink-0"
                    >
                      Resolve
                    </Button>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
          <h3 className="text-base font-bold text-[#212E61]">RN Quick Actions</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <Link
              to={`${basePath}/care-log`}
              className="p-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] hover:border-[#212E61] flex flex-col items-center justify-center text-center gap-2 transition-colors"
            >
              <ClipboardCheck size={20} className="text-[#212E61]" />
              <span className="text-xs font-bold text-[#212E61]">Review Reports</span>
            </Link>
            <Link
              to={`${basePath}/care-plans`}
              className="p-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] hover:border-[#212E61] flex flex-col items-center justify-center text-center gap-2 transition-colors"
            >
              <ClipboardList size={20} className="text-[#212E61]" />
              <span className="text-xs font-bold text-[#212E61]">Update Care Plan</span>
            </Link>
            <Link
              to={`${basePath}/observations`}
              className="p-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] hover:border-[#212E61] flex flex-col items-center justify-center text-center gap-2 transition-colors"
            >
              <Stethoscope size={20} className="text-[#212E61]" />
              <span className="text-xs font-bold text-[#212E61]">Log Observation</span>
            </Link>
            <button
              type="button"
              onClick={() => setShowEmergencyModal(true)}
              className="p-3.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] hover:border-[#991B1B] flex flex-col items-center justify-center text-center gap-2 cursor-pointer transition-colors"
            >
              <ShieldAlert size={20} className="text-[#991B1B]" />
              <span className="text-xs font-bold text-[#991B1B]">Raise Escalation</span>
            </button>
          </div>
        </div>
      </div>

      {/* Clinical Staff Inspection Switcher (Preserved) */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-md bg-[#EEF6F6] text-[#0F4C5C] border border-[#CFE0E5] text-xs font-semibold">
              RN Supervision Tool
            </span>
            <h3 className="text-sm sm:text-base font-bold text-[#212E61]">
              Caregiver File Inspection Switcher
            </h3>
          </div>
          <p className="text-xs text-[#667085]">
            Inspect caregiver credentials, training progress, and documentation quality.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedSwitchCaregiverId}
            onChange={(e) => setSelectedSwitchCaregiverId(e.target.value)}
            className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-semibold text-[#212E61]"
          >
            {caregivers.map((cg) => (
              <option key={cg.id} value={cg.id}>
                {cg.fullName || cg.full_name || cg.email} ({getRankDefinition(cg.rank || "PCA").shortLabel})
              </option>
            ))}
            {(rnUser?.isSuper || caregivers.length === 0) && (
              <>
                <option value="CAREGIVER_A">Demo Preview A (SCA I · Live-In)</option>
                <option value="CAREGIVER_B">Demo Preview B (HCA · Daytime)</option>
              </>
            )}
          </select>
          <Button
            type="button"
            onClick={() => {
              if (selectedSwitchCaregiverId === "CAREGIVER_B") {
                setActiveDemoCaregiverPersona("CAREGIVER_B");
                showNotice("Caregiver inspection context switched to Demo Preview B (HCA).");
              } else if (selectedSwitchCaregiverId === "CAREGIVER_A") {
                setActiveDemoCaregiverPersona("CAREGIVER_A");
                showNotice("Caregiver inspection context switched to Demo Preview A (SCA I).");
              } else if (selectedSwitchCaregiverId) {
                navigate(`${basePath}/staff?id=${encodeURIComponent(selectedSwitchCaregiverId)}`);
              }
            }}
            className="h-10 px-4 rounded-xl bg-[#212E61] text-white text-xs font-semibold"
          >
            Inspect Staff Profile
          </Button>
        </div>
      </div>

      {/* Live Shift Timers & Service Report Feed */}
      <ShiftOversightQueue reviewerUser={rnUser} reviewerRole="RN" shifts={shifts} />
      <CareLogsFeed reviewerUser={rnUser} viewerRole="RN" maxItems={10} />

      {/* Pending Visit Sign-offs + Caregiver Onboarding & Standing */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-[#E6EAF0] overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-[#E6EAF0] flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#212E61] flex items-center gap-2">
              <ClipboardCheck className="text-[#212E61] shrink-0" size={18} />
              <span>Pending Visit Quality Sign-Offs ({openAudits.length})</span>
            </h3>
            <Link to={`${basePath}/audit`} className="text-xs font-semibold text-[#212E61] hover:underline">
              Open Queue
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F7F8FA] text-xs text-[#667085] uppercase font-semibold border-b border-[#E6EAF0]">
                <tr>
                  <th className="px-4 py-3">Visit / Client</th>
                  <th className="px-4 py-3">Caregiver</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0]">
                {openAudits.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-8 text-center text-sm text-[#667085]">
                      All completed visits have been reviewed.
                    </td>
                  </tr>
                ) : (
                  openAudits.slice(0, 5).map((shift) => (
                    <tr key={shift.id} className="hover:bg-[#F7F8FA]">
                      <td className="px-4 py-3.5">
                        <p className="font-bold text-[#212E61]">{shift.clientName || "Client Visit"}</p>
                        <p className="text-xs text-[#667085] tabular-nums">
                          {shift.date || "Recent"} · {shift.status || "SCHEDULED"}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-[#263044]">
                        {shift.caregiverName || "Assigned Caregiver"}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleSignOffShift(shift.id)}
                          className="h-9 px-3.5 rounded-xl text-xs font-semibold"
                        >
                          Sign Off
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold text-[#667085] uppercase tracking-wider flex items-center gap-1.5">
                <MapPin size={14} className="text-[#212E61]" />
                <span>Caregivers Supervised</span>
              </h4>
              <span className="text-xs font-semibold text-[#667085] tabular-nums">
                {caregivers.length} staff
              </span>
            </div>
            {loading ? (
              <p className="text-xs text-[#667085]">Loading caregivers...</p>
            ) : caregivers.length === 0 ? (
              <p className="text-xs text-[#667085]">No caregivers registered yet.</p>
            ) : (
              caregivers.slice(0, 4).map((cg) => (
                <div
                  key={cg.id}
                  className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#212E61] truncate">
                      {cg.fullName || cg.email}
                    </p>
                    <p className="text-[11px] text-[#667085] truncate">
                      {formatCaregiverRank(cg.rank, cg.tier)} · KYC {computeKycCompletion(cg).pct}%
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setEditingCaregiver(cg)}
                    className="h-8 px-2.5 rounded-lg text-[11px] font-semibold shrink-0"
                  >
                    Verify
                  </Button>
                </div>
              ))
            )}
          </div>

          {watchlist.length > 0 && (
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5 space-y-3">
              <h4 className="text-xs font-semibold text-[#92400E] uppercase tracking-wider">
                Compliance Watchlist
              </h4>
              {watchlist.slice(0, 3).map((agent) => (
                <div
                  key={agent.id}
                  className="p-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#212E61] truncate">
                      {agent.fullName || agent.email}
                    </p>
                    <p className="text-[11px] text-[#92400E]">
                      {agent.compliance_strikes} Notice(s)
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => handleClearComplianceStrike(agent)}
                    className="h-8 px-2.5 rounded-lg text-[11px] font-semibold shrink-0"
                  >
                    Clear
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {editingCaregiver && (
        <OnboardingModal
          caregiver={editingCaregiver}
          editorUser={rnUser}
          editorRole="RN"
          onClose={() => setEditingCaregiver(null)}
          onSaved={(msg) => showNotice(msg)}
        />
      )}
    </div>
  );
}

function OnboardingAndRoutines({ rnUser }: { rnUser: any }) {
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string>("");
  const [tasks, setTasks] = useState<string[]>([]);
  const [newTaskText, setNewTaskText] = useState("");
  const [editingCaregiver, setEditingCaregiver] = useState<any | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [savingRoutine, setSavingRoutine] = useState(false);

  useEffect(() => {
    const unsubCg = onSnapshot(
      query(collection(db, "users"), where("role", "==", "CAREGIVER")),
      (snap) => {
        setCaregivers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );
    const unsubCl = onSnapshot(
      collection(db, "clients"),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setClients(list);
        if (!selectedClientId && list.length > 0) {
          setSelectedClientId(list[0].id);
        }
      },
      () => {}
    );
    return () => {
      unsubCg();
      unsubCl();
    };
  }, [selectedClientId]);

  const selectedClient = clients.find((c) => c.id === selectedClientId) || null;

  useEffect(() => {
    if (selectedClient) {
      setTasks(
        Array.isArray(selectedClient.routineTasks) &&
          selectedClient.routineTasks.length > 0
          ? selectedClient.routineTasks
          : [
              "Morning Hygiene Assist",
              "Nutritious Breakfast Prep",
              "Medication Reminder",
              "Supervised Walk & Mobility Support",
              "Light Housekeeping & Laundry",
            ]
      );
    }
  }, [selectedClient]);

  const handleAddTask = () => {
    if (!newTaskText.trim()) return;
    setTasks((prev) => [...prev, newTaskText.trim()]);
    setNewTaskText("");
  };

  const handleSaveClientRoutine = async () => {
    if (!selectedClient) return;
    setSavingRoutine(true);
    try {
      await updateDoc(doc(db, "clients", selectedClient.id), {
        routineTasks: tasks,
        updatedAt: new Date().toISOString(),
        updatedBy: rnUser?.fullName || auth.currentUser?.email || "RN Supervisor",
      });
      setFeedback(`Saved Daily Care Routine for ${selectedClient.fullName}.`);
      setTimeout(() => setFeedback(null), 4000);
    } catch (err: any) {
      setFeedback(`Could not save routine: ${err.message}`);
    } finally {
      setSavingRoutine(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl sm:text-[28px] font-bold text-[#263044] tracking-tight">
          Caregiver Onboarding &amp; Client Care Routines
        </h2>
        <p className="text-sm font-medium text-[#667085] mt-1">
          Verify caregiver guarantors &amp; Care Kit status, and customize each client&apos;s daily care activities.
        </p>
      </div>

      {feedback && (
        <div className="p-4 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-sm font-semibold">
          {feedback}
        </div>
      )}

      {/* Caregiver Onboarding & Guarantors Table */}
      <div className="bg-white rounded-2xl border border-[#E6EAF0] overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-[#E6EAF0]">
          <h3 className="text-lg font-bold text-[#263044]">
            Caregiver Onboarding &amp; Guarantor Verification
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-[#F7F8FA] text-xs text-[#667085] uppercase font-semibold tracking-wider border-b border-[#E6EAF0]">
              <tr>
                <th className="px-4 sm:px-6 py-3.5">Caregiver &amp; Rank</th>
                <th className="px-4 sm:px-6 py-3.5">Dispatched By</th>
                <th className="px-4 sm:px-6 py-3.5">Care Kit</th>
                <th className="px-4 sm:px-6 py-3.5">Guarantors</th>
                <th className="px-4 sm:px-6 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6EAF0] text-sm">
              {caregivers.map((cg) => (
                <tr key={cg.id} className="hover:bg-[#F7F8FA]">
                  <td className="px-4 sm:px-6 py-4">
                    <p className="font-bold text-[#263044]">{cg.fullName || cg.email}</p>
                    <p className="text-xs text-[#667085]">
                      {formatCaregiverRank(cg.rank, cg.tier)}
                    </p>
                  </td>
                  <td className="px-4 sm:px-6 py-4 text-xs font-medium text-[#667085]">
                    {cg.dispatchedBy || `VACS Central Dispatch: ${(cg.branchId || "Owerri").toUpperCase()}`}
                  </td>
                  <td className="px-4 sm:px-6 py-4">
                    <span
                      className={cn(
                        "px-2.5 py-1 rounded-md text-xs font-semibold border whitespace-nowrap",
                        cg.kitStatus === "VERIFIED"
                          ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                          : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                      )}
                    >
                      {cg.kitStatus === "VERIFIED" ? "VACS Approved" : "Pending"}
                    </span>
                  </td>
                  <td className="px-4 sm:px-6 py-4">
                    <span
                      className={cn(
                        "px-2.5 py-1 rounded-md text-xs font-semibold border whitespace-nowrap tabular-nums",
                        cg.guarantorStatus === "VERIFIED"
                          ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                          : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                      )}
                    >
                      {cg.guarantorStatus || "PENDING"} ({Array.isArray(cg.guarantors) ? cg.guarantors.length : 0})
                    </span>
                  </td>
                  <td className="px-4 sm:px-6 py-4 text-right">
                    <Button
                      size="sm"
                      onClick={() => setEditingCaregiver(cg)}
                      className="h-10 px-4 rounded-xl text-xs font-semibold"
                    >
                      Edit Onboarding
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Client Care Routine Manager */}
      <div className="bg-white rounded-2xl border border-[#E6EAF0] p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-[#263044]">
              Client Daily Care Routine Manager
            </h3>
            <p className="text-sm text-[#667085]">
              Select a client to customize non-medical care tasks assigned to caregivers.
            </p>
          </div>
          <select
            value={selectedClientId}
            onChange={(e) => setSelectedClientId(e.target.value)}
            className="h-11 px-4 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-semibold text-[#263044]"
          >
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.fullName} ({c.tier || "Standard"})
              </option>
            ))}
          </select>
        </div>

        {selectedClient ? (
          <>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={newTaskText}
                onChange={(e) => setNewTaskText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleAddTask())}
                placeholder="Add custom non-medical care task (e.g., Afternoon Companionship Walk)"
                className="flex-1 h-12 px-4 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044]"
              />
              <Button
                type="button"
                onClick={handleAddTask}
                className="h-12 px-5 rounded-xl text-sm font-semibold gap-1.5 shrink-0"
              >
                <Plus size={16} /> Add Task
              </Button>
            </div>

            <div className="space-y-2">
              {tasks.map((task, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]"
                >
                  <span className="text-sm font-semibold text-[#263044] min-w-0 break-words">
                    {task}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTasks(tasks.filter((_, i) => i !== idx))}
                    className="w-10 h-10 rounded-xl text-[#667085] hover:text-[#991B1B] hover:bg-[#FEE2E2] flex items-center justify-center cursor-pointer shrink-0"
                    aria-label="Remove task"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>

            <Button
              type="button"
              variant="success"
              disabled={savingRoutine}
              onClick={handleSaveClientRoutine}
              className="h-11 px-6 rounded-xl text-sm font-semibold"
            >
              {savingRoutine ? "Saving Routine..." : "Save Client Care Routine"}
            </Button>
          </>
        ) : (
          <p className="text-sm text-[#667085]">No clients found in directory.</p>
        )}
      </div>

      {editingCaregiver && (
        <OnboardingModal
          caregiver={editingCaregiver}
          editorUser={rnUser}
          editorRole="RN"
          onClose={() => setEditingCaregiver(null)}
          onSaved={(msg) => setFeedback(msg)}
        />
      )}
    </div>
  );
}

function CareQualityAudit({ rnUser }: { rnUser: any }) {
  const [shifts, setShifts] = useState<any[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, "shifts"),
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        rows.sort(
          (a: any, b: any) =>
            toMs(b.createdAt || b.startTime) - toMs(a.createdAt || a.startTime)
        );
        setShifts(rows);
      },
      (err) => console.warn("Audit queue unavailable:", err.message)
    );
    return () => unsub();
  }, []);

  const toggleAudit = async (shift: any) => {
    const next = !shift.rnAudited;
    try {
      await updateDoc(doc(db, "shifts", shift.id), {
        rnAudited: next,
        rnReviewedBy: next
          ? rnUser?.fullName || auth.currentUser?.email || "RN Supervisor"
          : null,
        auditedAt: next ? new Date().toISOString() : null,
      });
      setFeedback(
        next
          ? `Verified visit for ${shift.clientName || "client"}.`
          : "Review status reset."
      );
      setTimeout(() => setFeedback(null), 3000);
    } catch (err: any) {
      setFeedback(`Error updating visit review: ${err.message}`);
    }
  };

  const pendingCount = shifts.filter((s) => !s.rnAudited).length;

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="px-4 py-3.5 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-sm font-semibold">
          {feedback}
        </div>
      )}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h3 className="text-2xl sm:text-[28px] font-bold text-[#263044] tracking-tight">
            Shift Review &amp; Sign-Off Queue
          </h3>
          <p className="text-[#667085] text-sm font-medium mt-1 tabular-nums">
            {pendingCount} visits awaiting RN review
          </p>
        </div>
      </div>

      <div className="grid gap-4">
        {shifts.length === 0 ? (
          <div className="p-12 bg-white rounded-2xl border border-[#E6EAF0] text-center text-sm font-medium text-[#667085]">
            No care visits recorded yet.
          </div>
        ) : (
          shifts.map((shift) => {
            const isAudited = !!shift.rnAudited;
            return (
              <div
                key={shift.id}
                className={cn(
                  "p-4 sm:p-6 bg-white rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4",
                  isAudited ? "border-[#A7F3D0] bg-[#D1FAE5]/20" : "border-[#E6EAF0]"
                )}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-[#263044] text-lg break-words">
                      {shift.clientName || "Client Visit"}
                    </p>
                    <span className="px-2.5 py-0.5 bg-[#212E61] text-white text-xs font-semibold rounded-md">
                      {shift.status || "SCHEDULED"}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-[#667085] mt-1 tabular-nums break-words">
                    Caregiver: {shift.caregiverName || "Assigned Staff"} ·{" "}
                    {shift.date || "Today"} ({formatWatScheduleRange(shift.startTime || "08:00", shift.endTime || "16:00")})
                  </p>
                </div>

                <Button
                  onClick={() => toggleAudit(shift)}
                  variant={isAudited ? "success" : "primary"}
                  className="h-11 px-6 rounded-xl text-xs font-semibold shrink-0"
                >
                  {isAudited ? "Visit Verified" : "Sign Off Visit"}
                </Button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function StaffPerformance({ rnUser }: { rnUser: any }) {
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [editingCaregiver, setEditingCaregiver] = useState<any | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    const unsubCg = onSnapshot(
      query(collection(db, "users"), where("role", "==", "CAREGIVER")),
      (snap) => {
        setCaregivers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      (err) => console.warn(err.message)
    );
    const unsubSh = onSnapshot(
      collection(db, "shifts"),
      (snap) => {
        setShifts(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      (err) => console.warn(err.message)
    );
    return () => {
      unsubCg();
      unsubSh();
    };
  }, []);

  const exportCsv = () => {
    const header = "Name,Email,Rank,DispatchedBy,KitStatus,Guarantors,Strikes,Score\n";
    const rows = caregivers
      .map((c) => {
        const score = Math.max(60, 100 - (c.compliance_strikes || 0) * 10);
        return `"${c.fullName || ""}","${c.email || ""}","${formatCaregiverRank(c.rank, c.tier)}","${c.dispatchedBy || ""}","${c.kitStatus || "PENDING"}","${c.guarantorStatus || "PENDING"}",${c.compliance_strikes || 0},${score}`;
      })
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "vacs-staff-performance.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="px-4 py-3.5 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-sm font-semibold">
          {feedback}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-2xl sm:text-[28px] font-bold text-[#263044] tracking-tight">
            Caregiver Directory &amp; Standing
          </h3>
          <p className="text-sm font-medium text-[#667085] mt-1">
            Inspect compliance scores and update PCA / HCA / SCA onboarding or guarantors.
          </p>
        </div>
        <Button
          onClick={exportCsv}
          className="h-11 px-5 rounded-xl text-xs font-semibold shrink-0"
        >
          Export CSV
        </Button>
      </div>

      <div className="bg-white rounded-2xl border border-[#E6EAF0] overflow-x-auto">
        <table className="w-full text-left">
          <thead className="bg-[#F7F8FA] text-xs text-[#667085] uppercase font-semibold tracking-wider border-b border-[#E6EAF0]">
            <tr>
              <th className="px-4 sm:px-6 py-3.5">Caregiver</th>
              <th className="px-4 sm:px-6 py-3.5">Dispatched By</th>
              <th className="px-4 sm:px-6 py-3.5">Kit &amp; Guarantors</th>
              <th className="px-4 sm:px-6 py-3.5">Score</th>
              <th className="px-4 sm:px-6 py-3.5 text-right">Onboarding</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6EAF0] text-sm">
            {caregivers.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-10 text-center text-sm text-[#667085]">
                  No caregivers found.
                </td>
              </tr>
            ) : (
              caregivers.map((s) => {
                const score = Math.max(60, 100 - (s.compliance_strikes || 0) * 10);
                return (
                  <tr key={s.id} className="hover:bg-[#F7F8FA]">
                    <td className="px-4 sm:px-6 py-4">
                      <p className="font-bold text-[#263044]">{s.fullName || s.email}</p>
                      <p className="text-xs text-[#667085] tabular-nums">
                        {formatCaregiverRank(s.rank, s.tier)} ·{" "}
                        {shifts.filter((sh) => sh.caregiverId === s.id).length} shifts
                      </p>
                    </td>
                    <td className="px-4 sm:px-6 py-4 text-xs font-medium text-[#667085]">
                      {s.dispatchedBy || `VACS Central Dispatch: ${(s.branchId || "Owerri").toUpperCase()}`}
                    </td>
                    <td className="px-4 sm:px-6 py-4">
                      <div className="flex flex-wrap gap-1.5">
                        <span
                          className={cn(
                            "px-2.5 py-0.5 text-xs font-semibold rounded-md border",
                            s.kitStatus === "VERIFIED"
                              ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                              : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                          )}
                        >
                          Kit: {s.kitStatus || "PENDING"}
                        </span>
                        <span
                          className={cn(
                            "px-2.5 py-0.5 text-xs font-semibold rounded-md border",
                            s.guarantorStatus === "VERIFIED"
                              ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                              : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                          )}
                        >
                          Guarantors: {s.guarantorStatus || "PENDING"}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 sm:px-6 py-4 font-bold text-[#263044] tabular-nums">
                      {score}%
                    </td>
                    <td className="px-4 sm:px-6 py-4 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setEditingCaregiver(s)}
                        className="h-10 px-4 rounded-xl text-xs font-semibold"
                      >
                        Edit Onboarding
                      </Button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {editingCaregiver && (
        <OnboardingModal
          caregiver={editingCaregiver}
          editorUser={rnUser}
          editorRole="RN"
          onClose={() => setEditingCaregiver(null)}
          onSaved={(msg) => {
            setFeedback(msg);
            setTimeout(() => setFeedback(null), 4000);
          }}
        />
      )}
    </div>
  );
}

function AlertTracker() {
  const [alerts, setAlerts] = useState<any[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, "notifications"),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a: any, b: any) => toMs(b.createdAt) - toMs(a.createdAt));
        setAlerts(list);
      },
      (err) => console.warn(err.message)
    );
    return () => unsub();
  }, []);

  const handleResolve = async (id: string) => {
    try {
      await updateDoc(doc(db, "notifications", id), {
        read: true,
        resolved: true,
        resolvedAt: new Date().toISOString(),
      });
      setStatusMsg("Alert marked as resolved.");
      setTimeout(() => setStatusMsg(null), 3000);
    } catch (err: any) {
      setStatusMsg(`Could not resolve alert: ${err.message}`);
    }
  };

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div className="px-4 py-3.5 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-sm font-semibold">
          {statusMsg}
        </div>
      )}
      <div>
        <h3 className="text-2xl sm:text-[28px] font-bold text-[#263044] tracking-tight">
          Wellness Alerts &amp; Caregiver Concerns
        </h3>
        <p className="text-sm font-medium text-[#667085] mt-1">
          Live feed of out-of-range wellness readings and caregiver escalations.
        </p>
      </div>

      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden overflow-x-auto">
        <table className="w-full text-left">
          <thead className="bg-[#F7F8FA] border-b border-[#E6EAF0] uppercase text-xs font-semibold tracking-wider text-[#667085]">
            <tr>
              <th className="px-4 sm:px-6 py-3.5">Time</th>
              <th className="px-4 sm:px-6 py-3.5">Details</th>
              <th className="px-4 sm:px-6 py-3.5">Priority</th>
              <th className="px-4 sm:px-6 py-3.5 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6EAF0]">
            {alerts.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-6 py-10 text-center text-sm text-[#667085]">
                  No alerts recorded.
                </td>
              </tr>
            ) : (
              alerts.map((a) => (
                <tr key={a.id} className="hover:bg-[#F7F8FA]">
                  <td className="px-4 sm:px-6 py-4 text-xs font-mono text-[#667085] tabular-nums">
                    {a.createdAt ? formatWatDateTime(toMs(a.createdAt)) : "Recent"}
                  </td>
                  <td className="px-4 sm:px-6 py-4">
                    <p className="text-sm font-bold text-[#263044]">
                      {a.title || a.clientName || "Care Alert"}
                    </p>
                    <p className="text-xs text-[#667085] mt-0.5">{a.message || a.text}</p>
                  </td>
                  <td className="px-4 sm:px-6 py-4">
                    <span className="px-2.5 py-1 text-xs font-semibold rounded-md bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]">
                      {a.severity || "MEDIUM"}
                    </span>
                  </td>
                  <td className="px-4 sm:px-6 py-4 text-right">
                    {!a.resolved && !a.read ? (
                      <Button
                        onClick={() => handleResolve(a.id)}
                        size="sm"
                        variant="outline"
                        className="h-10 px-4 rounded-xl text-xs font-semibold"
                      >
                        Resolve
                      </Button>
                    ) : (
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-[#D1FAE5] text-[#065F46] border border-[#A7F3D0]">
                        RESOLVED
                      </span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
