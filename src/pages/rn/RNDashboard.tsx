import React, { useState, useEffect, useMemo } from "react";
import { Routes, Route, Link, useNavigate, useSearchParams } from "react-router-dom";
import DashboardLayout from "../../components/layout/DashboardLayout";
import {
  Activity,
  BookOpen,
  ClipboardCheck,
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
  Calculator,
  Award,
  ClipboardList,
} from "lucide-react";
import { CertificateGeneratorModule } from "../../components/admin/CertificateGeneratorModule";
import { ApplicantManager } from "../admin/ApplicantManager";
import CarePlanBillCalculator from "../../components/admin/CarePlanBillCalculator";
import ClientAssessmentsQueue from "../../components/admin/ClientAssessmentsQueue";
import VacsDashboardOverview from "../../components/admin/VacsDashboardOverview";
import { isUnreadPendingStatus, useVacsData } from "../../context/VacsDataContext";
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
import SecurityDeskModule from "../../components/care/SecurityDeskModule";
import RNPayrollReviewView from "../../components/rn/RNPayrollReviewView";
import { formatCaregiverRank } from "../../lib/autoUsers";
import { computeKycCompletion, DEFAULT_ACADEMY_COURSES } from "../../lib/vacsTypes";
import {
  ShiftHandoverPanel,
  ShiftOversightQueue,
} from "../../components/care/ShiftTimerAndHandover";
import {
  formatWatDateTime,
  formatWatScheduleRange,
  formatWatTime,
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
  const { pendingAssessmentsCount } = useVacsData();

  const menuItems = [
    { path: "/admin/rm", label: "Home", mobileLabel: "Home", icon: LayoutDashboard, keywords: "home overview dashboard summary quality metrics" },
    {
      path: "/admin/rm/enrollments",
      label: "New Requests & Jobs",
      mobileLabel: "Requests",
      icon: Users,
      section: "Daily Care",
      keywords: "intake careers job applications client requests onboarding",
    },
    {
      path: "/admin/rm/assessments",
      label: "Care Checklists",
      mobileLabel: "Checklists",
      icon: ClipboardList,
      section: "Daily Care",
      badgeCount: pendingAssessmentsCount,
      keywords: "assessments checklists care tier evaluation home matching",
    },
    { path: "/admin/rm/care-log", label: "Care Notes", mobileLabel: "Notes", icon: Activity, section: "Daily Care", keywords: "care log notes wellness vitals shift notes" },
    { path: "/admin/rm/security", label: "Safety & Alerts", mobileLabel: "Safety", icon: ShieldCheck, section: "Daily Care", keywords: "alerts emergency security desk safety incidents" },
    { path: "/admin/rm/staff", label: "Staff & ID Checks", mobileLabel: "Staff", icon: UserCheck, section: "Care Team", keywords: "caregivers staff kyc credentials guarantors nin verification profile" },
    { path: "/admin/rm/academy", label: "Training & Exams", mobileLabel: "Training", icon: GraduationCap, section: "Care Team", keywords: "training academy courses exams certifications" },
    { path: "/admin/rm/certificates", label: "Certificates", mobileLabel: "Badges", icon: Award, section: "Care Team", keywords: "certificates id badge awards" },
    { path: "/admin/rm/payroll-review", label: "Shift & Pay Check", mobileLabel: "Pay Check", icon: ShieldCheck, section: "Money & Quotes", keywords: "payroll shifts hours overtime pay review" },
    { path: "/admin/rm/calculator", label: "Price Quote", mobileLabel: "Quote", icon: Calculator, section: "Money & Quotes", keywords: "quote estimate bill calculator pricing care plan" },
    { path: "/admin/rm/cms", label: "Edit Care Guides", mobileLabel: "Guides", icon: BookOpen, section: "System Settings", keywords: "cms routines sops courses academy templates edit" },
  ];

  return (
    <DashboardLayout user={user} onLogout={onLogout} menuItems={menuItems}>
      <Routes>
        <Route index element={<RNOverview rnUser={user} />} />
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
        <Route path="calculator" element={<CarePlanBillCalculator />} />
        <Route path="care-log" element={<RNCareLogPage rnUser={user} />} />
        <Route path="academy" element={<AcademyModule user={user} />} />
        <Route
          path="security"
          element={
            <SecurityDeskModule
              user={user}
              roleMode="RN"
              onInspectKyc={(cgId) => navigate(`/admin/rm/staff?id=${cgId}`)}
            />
          }
        />
        <Route path="staff" element={<RNStaffCredentialsView rnUser={user} />} />
        <Route path="payroll-review" element={<RNPayrollReviewView rnUser={user} />} />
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

        {/* Legacy routes preserved for direct links */}
        <Route path="onboarding" element={<OnboardingAndRoutines rnUser={user} />} />
        <Route path="downloads" element={<AppDownloadCenter role="rn" />} />
        <Route path="alerts" element={<AlertTracker />} />
        <Route path="audit" element={<ClinicalAudit rnUser={user} />} />
        <Route
          path="*"
          element={
            <div className="p-12 text-center text-[#667085] font-semibold text-sm">
              Select a supervision view from the menu.
            </div>
          }
        />
      </Routes>
    </DashboardLayout>
  );
}

function RNCareLogPage({ rnUser }: { rnUser: any }) {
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
          <Link to="/admin/rm/cms">
            <Button className="h-11 px-4 rounded-xl text-xs font-semibold">
              Manage Client Routines
            </Button>
          </Link>
          <Link to="/admin/rm/audit">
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
            KYC, Bank &amp; Guarantors Vault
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

function RNOverview({ rnUser }: { rnUser: any }) {
  const navigate = useNavigate();
  const { pendingAssessmentsCount, clientEnrollments } = useVacsData();
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [rnStaff, setRnStaff] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [incomingEmergencies, setIncomingEmergencies] = useState<any[]>([]);
  const [careLogs, setCareLogs] = useState<any[]>([]);
  const [assessments, setAssessments] = useState<any[]>([]);
  const [coursesCount, setCoursesCount] = useState<number>(DEFAULT_ACADEMY_COURSES.length);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [editingCaregiver, setEditingCaregiver] = useState<any | null>(null);

  useEffect(() => {
    const cgQ = query(collection(db, "users"), where("role", "==", "CAREGIVER"));
    const unsubCg = onSnapshot(
      cgQ,
      (snapshot) => {
        setCaregivers(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (error) => {
        console.warn("Caregiver stream restricted:", error.message);
        setLoading(false);
      }
    );

    const rnQ = query(collection(db, "users"), where("role", "==", "RN"));
    const unsubRn = onSnapshot(
      rnQ,
      (snapshot) => {
        setRnStaff(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );

    const unsubClients = onSnapshot(
      collection(db, "clients"),
      (snapshot) => {
        setClients(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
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
      (error) => {
        console.warn("Shifts stream restricted:", error.message);
      }
    );

    const unsubAlerts = onSnapshot(
      collection(db, "notifications"),
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a: any, b: any) => toMs(b.createdAt) - toMs(a.createdAt));
        setAlerts(list);
      },
      (error) => {
        console.warn("Alerts stream restricted:", error.message);
      }
    );

    const unsubLogs = onSnapshot(
      collection(db, "care_logs"),
      (snapshot) => {
        setCareLogs(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );

    const unsubAssessments = onSnapshot(
      collection(db, "assessments"),
      (snapshot) => {
        setAssessments(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );

    const unsubExams = onSnapshot(
      collection(db, "exams"),
      (snapshot) => {
        if (!snapshot.empty) {
          setCoursesCount(snapshot.size);
        }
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
              (i.isEmergencyNotification === true ||
                i.category === "Emergency Notification") &&
              i.emergencyStatus !== "RESOLVED" &&
              i.status !== "RESOLVED"
          )
          .sort((a: any, b: any) => toMs(b.createdAt) - toMs(a.createdAt));
        setIncomingEmergencies(list);
      },
      () => {}
    );

    return () => {
      unsubCg();
      unsubRn();
      unsubClients();
      unsubShifts();
      unsubAlerts();
      unsubLogs();
      unsubAssessments();
      unsubExams();
      unsubEmergencies();
    };
  }, []);

  const showNotice = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const watchlist = caregivers.filter(
    (c) => (c.compliance_strikes || 0) > 0 && (c.compliance_strikes || 0) < 3
  );
  const openAudits = shifts.filter((s) => !s.rnAudited);
  const activeAlerts = alerts.filter(
    (a) => !a.read && !a.resolved && a.type !== "EMERGENCY_BROADCAST"
  );
  const urgentAlert =
    activeAlerts.find(
      (a) =>
        a.severity === "CRITICAL" ||
        a.severity === "HIGH" ||
        a.type === "WELLNESS_ALERT" ||
        a.type === "CONCERN_FLAG"
    ) || activeAlerts[0];

  const activeVisitsNow = useMemo(() => {
    const ongoingShifts = shifts.filter((s) => s.status === "ONGOING").length;
    const ongoingCaregivers = caregivers.filter((c) => c.shiftStatus === "ONGOING").length;
    return Math.max(ongoingShifts, ongoingCaregivers);
  }, [shifts, caregivers]);

  const pendingKycCount = useMemo(() => {
    return caregivers.filter((c) => {
      const kyc = c.kyc || {};
      return (
        (c.guarantorStatus || "PENDING") !== "VERIFIED" ||
        (kyc.ninStatus || "PENDING") !== "VERIFIED" ||
        (kyc.bvnStatus || "PENDING") !== "VERIFIED" ||
        (kyc.oLevelStatus || "PENDING") !== "VERIFIED" ||
        (kyc.jambStatus || "PENDING") !== "VERIFIED"
      );
    }).length;
  }, [caregivers]);

  const flaggedWellnessCount = useMemo(() => {
    const unreviewedLogs = careLogs.filter((l) => l.flagged && !l.rnReviewed).length;
    return Math.max(activeAlerts.length, unreviewedLogs);
  }, [careLogs, activeAlerts]);

  const academyCompletionRate = useMemo(() => {
    if (caregivers.length === 0 || coursesCount === 0) return 0;
    const passedAssessments = assessments.filter((a) => a.passed !== false).length;
    const denominator = caregivers.length * coursesCount;
    return Math.min(100, Math.round((passedAssessments / denominator) * 100));
  }, [caregivers.length, assessments, coursesCount]);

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

  const handleClearComplianceStrike = async (cg: any) => {
    try {
      const nextStrikes = Math.max(0, (cg.compliance_strikes || 1) - 1);
      await updateDoc(doc(db, "users", cg.id), {
        uid: cg.uid || cg.id,
        fullName: cg.fullName || cg.full_name || "Caregiver",
        email: cg.email,
        role: cg.role || "CAREGIVER",
        compliance_strikes: nextStrikes,
        status: "active",
        complianceReviewedAt: new Date().toISOString(),
      });
      showNotice(`Quality review saved for ${cg.fullName || cg.email}.`);
    } catch (error: any) {
      showNotice(`Review update failed: ${error.message}`);
    }
  };

  const avgPerformance = caregivers.length
    ? (
        caregivers.reduce(
          (sum, c) => sum + Math.max(70, 100 - (c.compliance_strikes || 0) * 10),
          0
        ) / caregivers.length
      ).toFixed(1)
    : "98.0";

  const workforceCounts = useMemo(() => {
    const counts = { PCA: 0, "HCA I": 0, "HCA II": 0, "SCA I": 0, "SCA II": 0, RN: rnStaff.length || 1 };
    caregivers.forEach((u) => {
      const rawRank = String(u.rank || "HCA I").toUpperCase().replace(/_/g, " ").trim();
      if (rawRank === "PCA") counts.PCA += 1;
      else if (rawRank === "HCA II") counts["HCA II"] += 1;
      else if (rawRank === "SCA I") counts["SCA I"] += 1;
      else if (rawRank === "SCA II") counts["SCA II"] += 1;
      else counts["HCA I"] += 1;
    });
    return Object.entries(counts).map(([label, count]) => ({ label, count }));
  }, [caregivers, rnStaff.length]);

  const topStaffRows = useMemo(() => {
    return [...caregivers, ...rnStaff].slice(0, 5).map((u) => {
      const status: "Active" | "On Visit" | "Pending" | "Inactive" =
        u.shiftStatus === "ONGOING"
          ? "On Visit"
          : u.status === "suspended"
          ? "Inactive"
          : u.verificationStatus === "VERIFIED"
          ? "Active"
          : "Pending";
      return {
        id: u.id,
        name: u.fullName || u.full_name || u.email || "Care Staff",
        roleOrRank: u.role === "RN" ? "RN Supervisor" : String(u.rank || "HCA I").replace(/_/g, " "),
        branchLabel: u.branchId ? `${String(u.branchId).toUpperCase()} Hub` : undefined,
        status,
        href: `/admin/rm/staff?id=${u.id}`,
      };
    });
  }, [caregivers, rnStaff]);

  const recentClientRows = useMemo(() => {
    if (clientEnrollments.length > 0) {
      return clientEnrollments.slice(0, 5).map((e) => {
        const norm = String(e.status || "PENDING_REVIEW").toUpperCase();
        const status: "Active" | "Pending" | "Awaiting Info" | "Inactive" =
          norm === "APPROVED"
            ? "Active"
            : norm === "NEEDS_INFO"
            ? "Awaiting Info"
            : norm === "REJECTED"
            ? "Inactive"
            : "Pending";
        return {
          id: e.id,
          name: e.clientName || "Client Enrollment",
          careTier: e.serviceTierLabel || e.serviceTier || "Home Care Plan",
          status,
          href: "/admin/rm/assessments",
        };
      });
    }
    return clients.slice(0, 5).map((c) => ({
      id: c.id,
      name: c.fullName || "Client Household",
      careTier: c.tier || "Home Care Plan",
      status: (c.status === "SUSPENDED" ? "Inactive" : "Active") as "Active" | "Inactive",
      href: "/admin/rm/enrollments",
    }));
  }, [clientEnrollments, clients]);

  const rnActiveClients = clients.filter((c) => (c.status || "ACTIVE") === "ACTIVE").length;
  const rnPendingAssessments = clientEnrollments.filter((e) => isUnreadPendingStatus(e.status)).length;
  const rnCompletedShifts = shifts.filter((s) => s.status === "COMPLETED").length;
  const rnUpcomingShifts = shifts
    .filter((s) => s.status === "SCHEDULED" || s.status === "PENDING" || s.status === "ONGOING")
    .slice(0, 4)
    .map((s) => ({
      id: s.id,
      timeLabel: s.startTime ? formatWatDateTime(s.startTime) : s.shiftType || "Scheduled Visit",
      detail: s.clientName || s.caregiverName || "Home Visit",
    }));
  const rnRecentActivities = alerts.slice(0, 4).map((n, idx) => ({
    id: n.id || `rn-act-${idx}`,
    text: n.title || n.message || n.text || "Care quality update logged",
    time: n.createdAt ? formatWatDateTime(n.createdAt) : "Recent",
    tone: (idx % 3 === 0 ? "teal" : idx % 3 === 1 ? "navy" : "gold") as "teal" | "navy" | "gold",
  }));

  return (
    <div className="space-y-6">
      {statusMessage && (
        <div className="px-4 py-3.5 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-sm font-semibold flex items-center justify-between gap-3">
          <span className="min-w-0 break-words">{statusMessage}</span>
          <CheckCircle2 size={18} className="shrink-0" />
        </div>
      )}

      {/* Hero Oversight Section */}
      <div className="bg-[#212E61] border border-[#1A2550] p-5 sm:p-6 lg:p-8 rounded-2xl text-white">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 bg-white/15 text-white text-xs font-semibold rounded-md border border-white/20">
                RN Supervisor Oversight
              </span>
              <span className="text-white/80 text-xs font-medium">
                Home Care Quality Hub
              </span>
            </div>
            <h2 className="text-2xl sm:text-[28px] font-bold tracking-tight break-words">
              Welcome, {rnUser?.fullName || "RN Supervisor"}
            </h2>
            <p className="text-white/85 text-sm max-w-2xl leading-relaxed">
              Monitor live client visits, verify Nigerian KYC &amp; guarantor records, review flagged Wellness Readings, and publish Academy &amp; Routine CMS updates.
            </p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <Link to="/admin/rm/assessments">
                <Button className="h-11 px-5 rounded-xl bg-white text-[#212E61] hover:bg-slate-100 text-xs font-bold gap-1.5">
                  <Users size={15} />
                  Client Care Assessments ({pendingAssessmentsCount})
                </Button>
              </Link>
              <Link to="/admin/rm/staff">
                <Button
                  variant="outline"
                  className="h-11 px-5 rounded-xl bg-white/10 text-white border-white/25 hover:bg-white/20 text-xs font-semibold"
                >
                  Verify KYC &amp; Guarantors ({pendingKycCount})
                </Button>
              </Link>
              <Link to="/admin/rm/security">
                <Button
                  variant="outline"
                  className="h-11 px-5 rounded-xl bg-white/10 text-white border-white/25 hover:bg-white/20 text-xs font-semibold"
                >
                  Security Desk ({incomingEmergencies.length})
                </Button>
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 shrink-0">
            <div className="p-4 sm:p-5 bg-white/10 rounded-xl border border-white/15 min-w-[136px] text-center">
              <p className="text-xs font-semibold text-white/85 mb-1">
                Pending Sign-Offs
              </p>
              <p className="text-3xl font-bold text-white tabular-nums">
                {String(openAudits.length).padStart(2, "0")}
              </p>
            </div>
            <div className="p-4 sm:p-5 bg-white/10 rounded-xl border border-white/15 min-w-[136px] text-center">
              <p className="text-xs font-semibold text-[#FECACA] mb-1">
                Emergency Queue
              </p>
              <p className="text-3xl font-bold text-white tabular-nums">
                {String(incomingEmergencies.length).padStart(2, "0")}
              </p>
            </div>
          </div>
        </div>
      </div>

      {incomingEmergencies.length > 0 && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <ShieldAlert size={22} className="text-[#991B1B] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#991B1B] tabular-nums">
                {incomingEmergencies.length} Active Client/Caregiver Emergency Notification{incomingEmergencies.length > 1 ? "s" : ""}
              </p>
              <p className="text-xs text-[#7F1D1D] mt-0.5 break-words">
                Latest: {incomingEmergencies[0]?.clientName || incomingEmergencies[0]?.reporterName} ({incomingEmergencies[0]?.watTimestamp || "Now"}). Open Security Desk to acknowledge and escalate to Personal Nurse or Preferred Hospital.
              </p>
            </div>
          </div>
          <Link to="/admin/rm/security" className="shrink-0">
            <Button variant="danger" size="sm" className="rounded-xl">
              Review Queue
            </Button>
          </Link>
        </div>
      )}

      {/* Start Here: 4-Step Common RN Tasks Strip */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5">
        <div className="mb-3">
          <h3 className="text-sm font-bold text-[#212E61]">
            Start Here · Quick Daily Steps
          </h3>
          <p className="text-xs text-[#667085]">
            Follow these four steps for daily checks, or press Ctrl+K anytime to jump to any page.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <Link
            to="/admin/rm/assessments"
            className="flex items-center justify-between gap-2.5 p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] transition-colors"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#212E61]">1. Care Checklists</p>
              <p className="text-[11px] text-[#667085] truncate">Check client needs &amp; care level</p>
            </div>
            {pendingAssessmentsCount > 0 ? (
              <span className="px-2 py-0.5 rounded-full bg-[#212E61] text-[#CEA663] text-[11px] font-bold tabular-nums shrink-0">
                {pendingAssessmentsCount}
              </span>
            ) : (
              <ChevronRight size={14} className="text-[#667085] shrink-0" />
            )}
          </Link>
          <Link
            to="/admin/rm/staff"
            className="flex items-center justify-between gap-2.5 p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] transition-colors"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#212E61]">2. Staff &amp; ID Checks</p>
              <p className="text-[11px] text-[#667085] truncate">Check IDs &amp; guarantors</p>
            </div>
            {pendingKycCount > 0 ? (
              <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-[11px] font-bold tabular-nums shrink-0">
                {pendingKycCount}
              </span>
            ) : (
              <ChevronRight size={14} className="text-[#667085] shrink-0" />
            )}
          </Link>
          <Link
            to="/admin/rm/care-log"
            className="flex items-center justify-between gap-2.5 p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] transition-colors"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#212E61]">3. Care Notes</p>
              <p className="text-[11px] text-[#667085] truncate">Read daily health checks</p>
            </div>
            <ChevronRight size={14} className="text-[#667085] shrink-0" />
          </Link>
          <Link
            to="/admin/rm/academy"
            className="flex items-center justify-between gap-2.5 p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] transition-colors"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#212E61]">4. Training &amp; Exams</p>
              <p className="text-[11px] text-[#667085] truncate">Lessons, exams &amp; timer</p>
            </div>
            <ChevronRight size={14} className="text-[#667085] shrink-0" />
          </Link>
        </div>
      </div>

      {/* VACS Analytics, Workforce Ranks & Operational Directories */}
      <VacsDashboardOverview
        title="Overview"
        subtitle="Home Care Quality · Nurse Supervisor Desk"
        clientsCount={clients.length + rnPendingAssessments}
        caregiversCount={caregivers.length}
        activeCarePlansCount={rnActiveClients}
        upcomingBookingsCount={rnUpcomingShifts.length + rnPendingAssessments}
        clientSubtext={`${rnPendingAssessments} waiting for review`}
        caregiverSubtext={`${caregivers.filter((c) => c.verificationStatus === "VERIFIED").length} verified`}
        plansSubtext={`${activeVisitsNow} visits active now`}
        bookingsSubtext="Scheduled & pending"
        recentActivities={rnRecentActivities}
        carePlanCounts={{
          active: rnActiveClients,
          pending: rnPendingAssessments,
          completed: rnCompletedShifts,
        }}
        workforceCounts={workforceCounts}
        topStaffRows={topStaffRows}
        recentClientRows={recentClientRows}
        upcomingAppointments={rnUpcomingShifts}
        paths={{
          clients: "/admin/rm/assessments",
          caregivers: "/admin/rm/staff",
          plans: "/admin/rm/calculator",
          bookings: "/admin/rm/payroll-review",
          activities: "/admin/rm/care-log",
          planDetails: "/admin/rm/calculator",
          addNewClient: "/admin/rm/enrollments",
          addNewClientLabel: "New Requests & Jobs",
          scheduleCare: "/admin/rm/care-log",
          scheduleCareLabel: "Read Care Notes",
          manageContent: "/admin/rm/cms",
          manageContentLabel: "Edit Care Guides",
          assessments: "/admin/rm/assessments",
        }}
      />

      {/* 4 Live Clinical Oversight KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
            Active Visits Now
          </p>
          <p className="text-3xl font-bold text-[#212E61] mt-2 tabular-nums">
            {activeVisitsNow}
          </p>
          <p className="text-xs font-medium text-[#667085] mt-1">
            Live caregiver clock-ins
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate("/admin/rm/staff")}
          className="text-left bg-white border border-[#E6EAF0] rounded-2xl p-5 cursor-pointer hover:border-[#212E61] transition-colors min-w-0"
        >
          <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
            Pending KYC / Guarantors
          </p>
          <p className="text-3xl font-bold text-[#92400E] mt-2 tabular-nums">
            {pendingKycCount}
          </p>
          <p className="text-xs font-medium text-[#667085] mt-1">
            Awaiting RN verification
          </p>
        </button>
        <button
          type="button"
          onClick={() => navigate("/admin/rm/care-log")}
          className="text-left bg-white border border-[#E6EAF0] rounded-2xl p-5 cursor-pointer hover:border-[#212E61] transition-colors min-w-0"
        >
          <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
            Flagged Wellness Readings
          </p>
          <p className="text-3xl font-bold text-[#991B1B] mt-2 tabular-nums">
            {flaggedWellnessCount}
          </p>
          <p className="text-xs font-medium text-[#667085] mt-1">
            Out-of-range check alerts
          </p>
        </button>
        <button
          type="button"
          onClick={() => navigate("/admin/rm/academy")}
          className="text-left bg-white border border-[#E6EAF0] rounded-2xl p-5 cursor-pointer hover:border-[#212E61] transition-colors min-w-0"
        >
          <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
            Academy Completion Rate
          </p>
          <p className="text-3xl font-bold text-[#065F46] mt-2 tabular-nums">
            {academyCompletionRate}%
          </p>
          <p className="text-xs font-medium text-[#667085] mt-1 tabular-nums">
            Across {caregivers.length} caregivers
          </p>
        </button>
      </div>

      {/* Live WAT Shift Timers, Discrepancies & Overtime Oversight */}
      <ShiftOversightQueue
        reviewerUser={rnUser}
        reviewerRole="RN"
        shifts={shifts}
      />

      {/* Live Wellness & Shift Logs Feed */}
      <CareLogsFeed reviewerUser={rnUser} viewerRole="RN" maxItems={12} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6 min-w-0">
          {/* Flagged Alerts Block */}
          <div className="bg-white rounded-2xl border border-[#E6EAF0] overflow-hidden">
            <div className="p-4 sm:p-6 border-b border-[#E6EAF0] flex flex-wrap justify-between items-center gap-2">
              <h3 className="text-lg font-bold text-[#263044] flex items-center gap-2.5">
                <ShieldAlert className="text-[#991B1B] shrink-0" size={20} />
                <span>Escalations &amp; Wellness Alerts</span>
              </h3>
              <Link
                to="/admin/rm/alerts"
                className="text-xs font-semibold text-[#212E61] hover:underline flex items-center gap-1"
              >
                Full Ledger <ChevronRight size={14} />
              </Link>
            </div>

            <div className="p-4 sm:p-6">
              {urgentAlert ? (
                <div className="p-5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl space-y-4">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <span className="px-2.5 py-1 rounded-md bg-[#FEE2E2] text-[#991B1B] border border-[#FECACA] text-xs font-semibold">
                      {urgentAlert.type || "Concern Flag"} · {urgentAlert.severity || "HIGH"}
                    </span>
                    <span className="text-xs font-mono font-semibold text-[#991B1B] tabular-nums">
                      {urgentAlert.createdAt
                        ? formatWatTime(toMs(urgentAlert.createdAt), false)
                        : "Active"}
                    </span>
                  </div>
                  <div>
                    <p className="text-base font-bold text-[#263044] break-words">
                      {urgentAlert.title || "RN Review Requested"}
                    </p>
                    <p className="text-sm text-[#667085] mt-1 break-words">
                      {urgentAlert.message || urgentAlert.text}
                    </p>
                  </div>
                  <Button
                    variant="danger"
                    onClick={() => handleInterveneAlert(urgentAlert.id)}
                    className="rounded-xl px-5 h-11 text-xs font-semibold"
                  >
                    Mark Resolved
                  </Button>
                </div>
              ) : (
                <div className="p-6 text-center bg-[#D1FAE5]/40 border border-[#A7F3D0] rounded-xl">
                  <CheckCircle2 size={28} className="text-[#065F46] mx-auto mb-2" />
                  <p className="text-sm font-bold text-[#263044]">
                    All Flagged Concerns Resolved
                  </p>
                  <p className="text-xs text-[#667085] mt-1">
                    No urgent escalations waiting right now.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Pending Visit Reviews */}
          <div className="bg-white rounded-2xl border border-[#E6EAF0] overflow-hidden">
            <div className="p-4 sm:p-6 border-b border-[#E6EAF0] flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-[#263044] flex items-center gap-2.5">
                <ClipboardCheck className="text-[#212E61] shrink-0" size={20} />
                <span>Pending Visit Reviews</span>
              </h3>
              <Link
                to="/admin/rm/audit"
                className="text-xs font-semibold text-[#212E61] hover:underline"
              >
                Open Queue
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-[#F7F8FA] text-xs text-[#667085] uppercase font-semibold tracking-wider border-b border-[#E6EAF0]">
                  <tr>
                    <th className="px-4 sm:px-6 py-3.5">Visit / Client</th>
                    <th className="px-4 sm:px-6 py-3.5">Caregiver</th>
                    <th className="px-4 sm:px-6 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6EAF0]">
                  {openAudits.length === 0 ? (
                    <tr>
                      <td
                        colSpan={3}
                        className="px-6 py-8 text-center text-sm text-[#667085]"
                      >
                        All scheduled visits have been reviewed.
                      </td>
                    </tr>
                  ) : (
                    openAudits.slice(0, 5).map((shift) => (
                      <tr key={shift.id} className="hover:bg-[#F7F8FA]">
                        <td className="px-4 sm:px-6 py-4">
                          <p className="text-sm font-bold text-[#263044]">
                            {shift.clientName || "Client Visit"}
                          </p>
                          <p className="text-xs text-[#667085] tabular-nums mt-0.5">
                            {shift.date || "Today"} · {shift.status || "ASSIGNED"}
                          </p>
                        </td>
                        <td className="px-4 sm:px-6 py-4 text-sm font-medium text-[#263044]">
                          {shift.caregiverName || "Assigned Caregiver"}
                        </td>
                        <td className="px-4 sm:px-6 py-4 text-right">
                          <Button
                            onClick={() => handleSignOffShift(shift.id)}
                            variant="outline"
                            className="h-10 px-4 rounded-xl text-xs font-semibold"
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
        </div>

        {/* Right Column: Caregiver Onboarding, Fleet & Watchlist */}
        <div className="space-y-6 min-w-0">
          {/* SCA / HCA Caregiver Directory & Quick Onboarding */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-[#667085] uppercase tracking-wider flex items-center gap-2">
                <MapPin size={15} className="text-[#212E61] shrink-0" />
                <span>Caregivers &amp; Onboarding</span>
              </h4>
              <span className="text-xs font-semibold text-[#667085] tabular-nums">
                {caregivers.length} staff
              </span>
            </div>

            <div className="space-y-3">
              {loading ? (
                <p className="text-sm text-[#667085]">Loading caregivers...</p>
              ) : caregivers.length === 0 ? (
                <p className="text-sm text-[#667085]">No caregivers registered yet.</p>
              ) : (
                caregivers.slice(0, 6).map((cg) => {
                  const ongoing = cg.shiftStatus === "ONGOING";
                  const gStatus = cg.guarantorStatus || "PENDING";
                  const kycPct = computeKycCompletion(cg).pct;
                  return (
                    <div
                      key={cg.id}
                      className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-[#263044] break-words">
                          {cg.fullName || cg.email}
                        </p>
                        <p className="text-xs font-medium text-[#667085] break-words mt-0.5">
                          {formatCaregiverRank(cg.rank, cg.tier)} ·{" "}
                          {ongoing ? "On Visit" : cg.availabilityState || "Available"}
                        </p>
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          <span
                            className={cn(
                              "px-2.5 py-0.5 rounded-md text-xs font-semibold border",
                              gStatus === "VERIFIED"
                                ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                                : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                            )}
                          >
                            Guarantors: {gStatus}
                          </span>
                          <span
                            className={cn(
                              "px-2.5 py-0.5 rounded-md text-xs font-semibold border",
                              cg.kitStatus === "VERIFIED"
                                ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                                : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                            )}
                          >
                            Kit: {cg.kitStatus === "VERIFIED" ? "Approved" : "Pending"}
                          </span>
                          <Link
                            to={`/admin/rm/staff?id=${cg.id}`}
                            className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-white border border-[#E6EAF0] text-[#212E61] hover:bg-slate-100 tabular-nums"
                          >
                            KYC: {kycPct}%
                          </Link>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setEditingCaregiver(cg)}
                        className="h-10 px-3.5 rounded-xl text-xs font-semibold shrink-0"
                      >
                        Edit / Verify
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Performance & Watchlist */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-[#667085] uppercase tracking-wider">
                Team Standing
              </h4>
              <span className="px-2.5 py-1 rounded-md bg-[#D1FAE5] text-[#065F46] border border-[#A7F3D0] text-xs font-mono font-bold tabular-nums">
                {avgPerformance}%
              </span>
            </div>
            {watchlist.length === 0 ? (
              <p className="text-sm text-[#667085]">
                All caregivers are within VACS care quality standards.
              </p>
            ) : (
              watchlist.map((agent) => (
                <div
                  key={agent.id}
                  className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#263044] truncate">
                      {agent.fullName || agent.email}
                    </p>
                    <p className="text-xs font-medium text-[#92400E] tabular-nums">
                      {agent.compliance_strikes} Notices
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => handleClearComplianceStrike(agent)}
                    className="h-9 px-3.5 rounded-xl text-xs font-semibold shrink-0"
                  >
                    Clear
                  </Button>
                </div>
              ))
            )}
          </div>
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
          SCA / HCA Onboarding &amp; Client Care Routines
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
            SCA / HCA Onboarding &amp; Guarantor Verification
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

function ClinicalAudit({ rnUser }: { rnUser: any }) {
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
            Inspect compliance scores and update SCA/HCA onboarding or guarantors.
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
