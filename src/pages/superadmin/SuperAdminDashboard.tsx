import React, { useState, useEffect, useMemo } from "react";
import { Routes, Route, Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import DashboardLayout from "../../components/layout/DashboardLayout";
import { Button } from "../../components/ui/Button";
import { cn } from "../../lib/utils";
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from "../../lib/firebase";
import {
  collection,
  onSnapshot,
  query,
  doc,
  updateDoc,
  setDoc,
  deleteField,
} from "firebase/firestore";
import {
  LayoutDashboard,
  ShieldAlert,
  FileText,
  Edit,
  GraduationCap,
  Heart,
  Search,
  Plus,
  Lock,
  ShieldCheck,
  Trash2,
  CheckCircle,
  X,
  UserCheck,
  UserPlus,
  Activity,
  BookOpen,
  CreditCard,
  Calculator,
  Calendar,
  Eye,
  Siren,
  ArrowRight,
  Award,
  ClipboardList,
  Users,
  Clock,
  Gift,
} from "lucide-react";
import { CertificateGeneratorModule } from "../../components/admin/CertificateGeneratorModule";
import SuperAdminReferralsPage from "./SuperAdminReferralsPage";
import AppDownloadCenter from "../../components/dashboard/AppDownloadCenter";
import CarePlanBillCalculator from "../../components/admin/CarePlanBillCalculator";
import ClientAssessmentsQueue from "../../components/admin/ClientAssessmentsQueue";
import VacsDashboardOverview from "../../components/admin/VacsDashboardOverview";
import { isUnreadPendingStatus, useVacsData } from "../../context/VacsDataContext";
import { ApplicantManager } from "../admin/ApplicantManager";
import { ClientManager } from "../admin/AdminDashboard";
import FinancialManager from "../admin/FinancialManager";
import SchedulingManager from "../admin/SchedulingManager";
import { logAudit } from "../../lib/audit";
import OnboardingModal from "../../components/care/OnboardingModal";
import CareLogsFeed from "../../components/care/CareLogsFeed";
import AcademyModule from "../../components/care/AcademyModule";
import CmsManagerModule from "../../components/care/CmsManagerModule";
import ProfileKycModule from "../../components/care/ProfileKycModule";
import SecurityDeskModule from "../../components/care/SecurityDeskModule";
import {
  DEFAULT_ACADEMY_COURSES,
  DEFAULT_RATE_CARD,
  CAREGIVER_RANKS,
  SERVICE_TIERS,
  RateCardConfig,
  ServiceTierId,
  CaregiverRankCode,
  calcTier5EpisodeQuote,
  formatNaira,
  getRankDefinition,
  normalizeRateCardConfig,
} from "../../lib/vacsTypes";
import { formatWatDateTime } from "../../lib/nigeriaTime";
import {
  ShiftHandoverPanel,
} from "../../components/care/ShiftTimerAndHandover";
import {
  VACS_CANONICAL_BRANDING,
  VACS_CANONICAL_CONTACT,
  sanitizeCmsAbout,
  sanitizeCmsBranding,
  sanitizeCmsContact,
  sanitizeCmsLanding,
} from "../../lib/cmsDefaults";

export default function SuperAdminDashboard({ user, onLogout }: any) {
  const navigate = useNavigate();
  const { pendingAssessmentsCount } = useVacsData();

  // Silent Audit Trail for Super Admin Dashboard loaded
  useEffect(() => {
    if (user) {
      logAudit(
        user.email || "unknown_superadmin",
        "SESSION_INITIALIZED",
        "Super Admin workstation dashboard session initialized.",
        "global"
      );
    }
  }, [user]);

  const menuItems = [
    { path: "/admin/superadmin", label: "Home", mobileLabel: "Home", icon: LayoutDashboard, keywords: "home overview dashboard summary metrics" },
    {
      path: "/admin/superadmin/enrollments",
      label: "New Requests & Jobs",
      mobileLabel: "Requests",
      icon: UserPlus,
      section: "Daily Care",
      keywords: "intake careers job applications new client enrollments requests onboarding",
    },
    {
      path: "/admin/superadmin/assessments",
      label: "Care Checklists",
      mobileLabel: "Checklists",
      icon: ClipboardList,
      section: "Daily Care",
      badgeCount: pendingAssessmentsCount,
      keywords: "assessments checklists care tier home evaluation matching",
    },
    { path: "/admin/superadmin/clients", label: "Clients", icon: Users, section: "Daily Care", keywords: "clients active households families" },
    { path: "/admin/superadmin/scheduling", label: "Shifts", mobileLabel: "Shifts", icon: Calendar, section: "Daily Care", keywords: "shifts scheduling roster assign calendar" },
    { path: "/admin/superadmin/care-log", label: "Care Notes", mobileLabel: "Notes", icon: Activity, section: "Daily Care", keywords: "care log notes wellness vitals shift logs" },
    { path: "/admin/superadmin/security", label: "Safety & Alerts", mobileLabel: "Safety", icon: ShieldCheck, section: "Daily Care", keywords: "alerts emergency security desk safety incidents" },
    { path: "/admin/superadmin/staff", label: "Staff & ID Checks", mobileLabel: "Staff", icon: UserCheck, section: "Care Team", keywords: "caregivers staff kyc credentials guarantors nin verification profile" },
    { path: "/admin/superadmin/students", label: "Academy Students", mobileLabel: "Students", icon: GraduationCap, section: "Care Team", keywords: "students academy scholars school enrolled public learners" },
    { path: "/admin/superadmin/certificates", label: "Certificates", mobileLabel: "Badges", icon: Award, section: "Care Team", keywords: "certificates id badge awards" },
    { path: "/admin/superadmin/finances", label: "Payments & Bills", mobileLabel: "Bills", icon: CreditCard, section: "Money & Bills", keywords: "finance billing invoices payments payroll revenue" },
    { path: "/admin/superadmin/referrals", label: "Referrals & Payouts", mobileLabel: "Referrals", icon: Gift, section: "Money & Bills", keywords: "referrals affiliate payouts commission fraud handle" },
    { path: "/admin/superadmin/calculator", label: "Price Quote", mobileLabel: "Quote", icon: Calculator, section: "Money & Bills", keywords: "quote estimate bill calculator pricing care plan" },
    { path: "/admin/superadmin/academy", label: "Training & Exams", mobileLabel: "Training", icon: GraduationCap, section: "System Settings", keywords: "academy training courses lessons exams timer open close certifications" },
    { path: "/admin/superadmin/cms", label: "Edit Website & Lessons", mobileLabel: "Edit Site", icon: BookOpen, section: "System Settings", keywords: "cms website content courses routines sops rate card edit" },
    { path: "/admin/superadmin/access", label: "Users & Roles", mobileLabel: "Roles", icon: Lock, section: "System Settings", keywords: "users roles access control permissions accounts" },
    { path: "/admin/superadmin/audit", label: "Activity History", mobileLabel: "History", icon: FileText, section: "System Settings", keywords: "audit logs history security actions" },
  ];

  return (
    <DashboardLayout user={user} onLogout={onLogout} menuItems={menuItems}>
      {!auth.currentUser && (
        <div className="mb-5 rounded-xl bg-[#FEF3C7] text-[#92400E] px-4 py-3 text-xs font-semibold flex flex-wrap items-center justify-center gap-3 border border-[#FDE68A]">
          <ShieldAlert size={16} className="shrink-0" />
          <span>Working in Preview Mode: Sign in with Super Admin credentials to save changes.</span>
          <Link
            to="/login/superadmin"
            className="bg-[#212E61] text-white px-3.5 py-1.5 rounded-lg font-semibold text-xs hover:bg-[#1A2550] transition-colors"
          >
            Sign In Now
          </Link>
        </div>
      )}

      <Routes>
        <Route index element={<SuperAdminOverview user={user} />} />
        <Route path="assessments" element={<ClientAssessmentsQueue roleMode="SUPERADMIN" user={user} />} />
        <Route path="enrollments" element={<ApplicantManager user={user} isSuper={true} viewerRole="SUPERADMIN" />} />
        <Route path="clients" element={<ClientManager user={user} isSuper={true} branchId="global" />} />
        <Route path="scheduling" element={<SchedulingManager />} />
        <Route path="calculator" element={<CarePlanBillCalculator />} />
        <Route path="care-log" element={<SuperAdminCareLogPage user={user} />} />
        <Route path="finances" element={<FinancialManager isSuper={true} adminEmail={user?.email || ""} branchId="global" />} />
        <Route path="referrals" element={<SuperAdminReferralsPage user={user} />} />
        <Route path="certificates" element={<CertificateGeneratorModule viewerRole="SUPERADMIN" currentUserName={user?.email || "Super Admin"} />} />
        <Route path="students" element={<AcademyModule user={user} initialTab="school-admin" />} />
        <Route path="academy" element={<AcademyModule user={user} initialTab="tiered" />} />
        <Route
          path="security"
          element={
            <SecurityDeskModule
              user={user}
              roleMode="SUPERADMIN"
              onInspectKyc={(cgId) => navigate(`/admin/superadmin/staff?id=${cgId}`)}
            />
          }
        />
        <Route path="staff" element={<SuperAdminStaffKycPage user={user} />} />
        <Route path="kyc" element={<SuperAdminStaffKycPage user={user} />} />
        <Route path="cms" element={<SuperAdminUnifiedCmsPage user={user} />} />
        <Route path="access" element={<AccessControlManager user={user} />} />
        <Route path="audit" element={<SuperAdminAuditLogsViewer />} />
        <Route path="downloads" element={<AppDownloadCenter role="admin" />} />
        <Route path="*" element={<Navigate to="/admin/superadmin" replace />} />
      </Routes>
    </DashboardLayout>
  );
}

function SuperAdminCareLogPage({ user }: { user: any }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#263044] tracking-tight">
            Care Log &amp; Wellness Oversight
          </h2>
          <p className="text-sm font-medium text-[#667085] mt-1">
            All wellness readings, daily care activities, and nurse reviews.
          </p>
        </div>
        <Link to="/admin/superadmin/cms" className="shrink-0">
          <Button className="h-11 px-4 rounded-xl text-xs font-semibold">
            Manage Routine Templates
          </Button>
        </Link>
      </div>
      <CareLogsFeed reviewerUser={user} viewerRole="SUPERADMIN" maxItems={30} />
      <ShiftHandoverPanel
        user={user}
        activeShift={null}
        roleMode="SUPERADMIN"
      />
    </div>
  );
}

function SuperAdminStaffKycPage({ user }: { user: any }) {
  const [searchParams] = useSearchParams();
  const initialId = searchParams.get("id");
  return <ProfileKycModule user={user} mode="SUPERADMIN" initialCaregiverId={initialId} />;
}

function SuperAdminUnifiedCmsPage({ user }: { user: any }) {
  const [searchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab") || "";
  const websiteTabs = new Set(["branding", "landing", "about", "services", "faq", "plans", "rate_card", "contact"]);
  const initialSection: "academy" | "website" = websiteTabs.has(requestedTab) ? "website" : "academy";
  const [cmsSection, setCmsSection] = useState<"academy" | "website">(initialSection);

  useEffect(() => {
    if (websiteTabs.has(requestedTab)) {
      setCmsSection("website");
    }
  }, [requestedTab]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-1.5 p-1.5 bg-[#F1F5F9] rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setCmsSection("academy")}
          className={cn(
            "px-4 py-2.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors min-h-[44px]",
            cmsSection === "academy"
              ? "bg-[#212E61] text-white"
              : "text-[#667085] hover:text-[#263044]"
          )}
        >
          Lessons, Guides &amp; Daily Routines
        </button>
        <button
          type="button"
          onClick={() => setCmsSection("website")}
          className={cn(
            "px-4 py-2.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors min-h-[44px]",
            cmsSection === "website"
              ? "bg-[#212E61] text-white"
              : "text-[#667085] hover:text-[#263044]"
          )}
        >
          Website Pages &amp; Prices
        </button>
      </div>

      {cmsSection === "academy" ? (
        <CmsManagerModule user={user} />
      ) : (
        <SuperAdminCMSManager user={user} initialTab={websiteTabs.has(requestedTab) ? requestedTab : "about"} />
      )}
    </div>
  );
}

const AUDIT_SWITCHER_PERSONAS = [
  {
    id: "caregiver_a",
    name: "Amaka Okafor",
    roleLabel: "Caregiver A (SCA I)",
    roleMatch: "CAREGIVER",
    emailHint: "amaka",
    portalRoute: "/portal/caregiver",
    scopeNote: "Tier 4 / Tier 5 Active Call-In Respite & 24-Hr Live-In shifts, per-client Care Log isolation.",
  },
  {
    id: "caregiver_b",
    name: "Chinedu Eze",
    roleLabel: "Caregiver B (HCA)",
    roleMatch: "CAREGIVER",
    emailHint: "chinedu",
    portalRoute: "/portal/caregiver",
    scopeNote: "Tier 2 Assisted Daily Living shifts, Morning / Daytime WAT windows, 8 daily activities.",
  },
  {
    id: "rn_supervisor",
    name: "RN Chidinma Eze",
    roleLabel: "RN Supervisor",
    roleMatch: "RN",
    emailHint: "rn",
    portalRoute: "/admin/rm",
    scopeNote: "Wellness Readings escalation review, Bill Calculator, Incoming Emergency Notifications triage.",
  },
  {
    id: "coordinator",
    name: "Nkechi Nwankwo",
    roleLabel: "Branch Coordinator",
    roleMatch: "ADMIN",
    emailHint: "coordinator",
    portalRoute: "/admin/coordinator",
    scopeNote: "Owerri hub shift scheduling, ID checks, and emergency response.",
  },
  {
    id: "client_sponsor",
    name: "Chief Olumide Adeyemi",
    roleLabel: "Client / Family Sponsor",
    roleMatch: "CLIENT",
    emailHint: "client",
    portalRoute: "/portal/client",
    scopeNote: "Loved-one care feed, daily wellness status, Security Desk emergency trigger, billing.",
  },
  {
    id: "academy_student",
    name: "Public Academy Student",
    roleLabel: "E-Academy Student",
    roleMatch: "ACADEMY_STUDENT",
    emailHint: "student",
    portalRoute: "/portal/student",
    scopeNote: "Public 16-week E-Academy learner portal, study library, Paystack tuition, and exams.",
  },
];

/* ==========================================================================
   MODULE: SUPER ADMIN OVERVIEW (ANALYTICS)
   ========================================================================== */
function SuperAdminOverview({ user }: { user: any }) {
  const navigate = useNavigate();
  const { clientEnrollments: sharedEnrollments, pendingAssessmentsCount } = useVacsData();
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [allDirectoryUsers, setAllDirectoryUsers] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [allClientEnrollments, setAllClientEnrollments] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [careLogs, setCareLogs] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [securityIncidents, setSecurityIncidents] = useState<any[]>([]);
  const [assessments, setAssessments] = useState<any[]>([]);
  const [pendingApplications, setPendingApplications] = useState<any[]>([]);
  const [pendingClientEnrollments, setPendingClientEnrollments] = useState<any[]>([]);
  const [academyRecords, setAcademyRecords] = useState<any[]>([]);
  const [examSettings, setExamSettings] = useState<{
    examOpen: boolean;
    durationMinutes: number;
    pacingMode: string;
  }>({ examOpen: true, durationMinutes: 30, pacingMode: "FOUR_MONTH" });
  const [coursesCount, setCoursesCount] = useState<number>(DEFAULT_ACADEMY_COURSES.length);
  const [loading, setLoading] = useState(true);
  const [selectedAuditPersonaId, setSelectedAuditPersonaId] = useState<string>("caregiver_a");
  const [auditSwitchFeedback, setAuditSwitchFeedback] = useState<string | null>(null);
  const [switchingSession, setSwitchingSession] = useState(false);
  const [overviewTab, setOverviewTab] = useState<"school" | "ops" | "intake" | "governance">("school");

  useEffect(() => {
    let fsApps: any[] = [];
    let sqlApps: any[] = [];
    const syncPendingApps = () => {
      const merged = new Map<string, any>();
      for (const a of sqlApps) if (a?.id) merged.set(a.id, a);
      for (const a of fsApps) if (a?.id) merged.set(a.id, { ...(merged.get(a.id) || {}), ...a });
      const pending = Array.from(merged.values()).filter(
        (a) => a.status === "PENDING" || a.status === "PENDING_REVIEW"
      );
      setPendingApplications(pending);
    };

    let fsClients: any[] = [];
    let sqlClients: any[] = [];
    const syncPendingClients = () => {
      const merged = new Map<string, any>();
      for (const c of sqlClients) if (c?.id) merged.set(c.id, c);
      for (const c of fsClients) if (c?.id) merged.set(c.id, { ...(merged.get(c.id) || {}), ...c });
      const allList = Array.from(merged.values());
      setAllClientEnrollments(allList);
      setPendingClientEnrollments(
        allList.filter((c) => c.status === "PENDING" || c.status === "PENDING_REVIEW")
      );
    };

    fetch("/api/applications")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && Array.isArray(d.applications)) {
          sqlApps = d.applications;
          syncPendingApps();
        }
      })
      .catch(() => {});

    fetch("/api/client-enrollments")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && Array.isArray(d.enrollments)) {
          sqlClients = d.enrollments;
          syncPendingClients();
        }
      })
      .catch(() => {});

    fetch("/api/academy/certifications", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && Array.isArray(d.records)) {
          setAcademyRecords(d.records);
        }
      })
      .catch(() => {});

    fetch("/api/academy/exam-settings", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.settings) {
          setExamSettings({
            examOpen: Boolean(d.settings.examOpen),
            durationMinutes: Number(d.settings.durationMinutes || 30),
            pacingMode: String(d.settings.pacingMode || "FOUR_MONTH"),
          });
        }
      })
      .catch(() => {});

    const unsubApps = onSnapshot(
      collection(db, "applications"),
      (snap) => {
        fsApps = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        syncPendingApps();
      },
      () => {}
    );

    const unsubClientEnroll = onSnapshot(
      collection(db, "client_enrollments"),
      (snap) => {
        fsClients = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        syncPendingClients();
      },
      () => {}
    );

    const unsubClients = onSnapshot(
      collection(db, "clients"),
      (snap) => {
        setClients(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );

    const unsubUsers = onSnapshot(
      collection(db, "users"),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setAllDirectoryUsers(list);
        setCaregivers(list.filter((u: any) => u.role === "CAREGIVER"));
        setLoading(false);
      },
      () => setLoading(false)
    );
    const unsubShifts = onSnapshot(
      collection(db, "shifts"),
      (snap) => setShifts(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    const unsubLogs = onSnapshot(
      collection(db, "care_logs"),
      (snap) => setCareLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    const unsubNotifs = onSnapshot(
      collection(db, "notifications"),
      (snap) => setNotifications(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    const unsubIncidents = onSnapshot(
      collection(db, "security_incidents"),
      (snap) => setSecurityIncidents(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    const unsubAssessments = onSnapshot(
      collection(db, "assessments"),
      (snap) => setAssessments(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    const unsubExams = onSnapshot(
      collection(db, "exams"),
      (snap) => {
        if (!snap.empty) setCoursesCount(snap.size);
      },
      () => {}
    );

    return () => {
      unsubApps();
      unsubClientEnroll();
      unsubClients();
      unsubUsers();
      unsubShifts();
      unsubLogs();
      unsubNotifs();
      unsubIncidents();
      unsubAssessments();
      unsubExams();
    };
  }, []);

  const activeVisitsNow = useMemo(() => {
    const ongoingShifts = shifts.filter((s) => s.status === "ONGOING").length;
    const ongoingCgs = caregivers.filter((c) => c.shiftStatus === "ONGOING").length;
    return Math.max(ongoingShifts, ongoingCgs);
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
    const activeAlerts = notifications.filter(
      (a) => !a.read && !a.resolved && a.type !== "EMERGENCY_BROADCAST"
    ).length;
    const unreviewedLogs = careLogs.filter((l) => l.flagged && !l.rnReviewed).length;
    return Math.max(activeAlerts, unreviewedLogs);
  }, [notifications, careLogs]);

  const incomingEmergencyList = useMemo(() => {
    return securityIncidents
      .filter(
        (s) =>
          (s.isEmergencyNotification === true || s.category === "Emergency Notification") &&
          (s.emergencyStatus || s.status || "NEW") !== "RESOLVED"
      )
      .sort((a, b) => Date.parse(b.createdAt || "") - Date.parse(a.createdAt || ""));
  }, [securityIncidents]);

  const effectivePendingEnrollments = useMemo(() => {
    const byId = new Map<string, any>();
    for (const c of sharedEnrollments) if (c?.id) byId.set(c.id, c);
    for (const c of pendingClientEnrollments) if (c?.id) byId.set(c.id, { ...(byId.get(c.id) || {}), ...c });
    return Array.from(byId.values()).filter((c) => isUnreadPendingStatus(c.status));
  }, [sharedEnrollments, pendingClientEnrollments]);

  const totalClientsCount = useMemo(() => {
    const dirClients = allDirectoryUsers.filter((u) => u.role === "CLIENT").length;
    return Math.max(clients.length, dirClients) + Math.max(pendingAssessmentsCount, effectivePendingEnrollments.length);
  }, [allDirectoryUsers, clients.length, pendingAssessmentsCount, effectivePendingEnrollments.length]);

  const carePlanBreakdown = useMemo(() => {
    const active = clients.filter((c) => (c.status || "ACTIVE") === "ACTIVE").length;
    const pending = Math.max(pendingAssessmentsCount, effectivePendingEnrollments.length);
    const completed = shifts.filter((s) => s.status === "COMPLETED").length;
    return { active, pending, completed };
  }, [clients, pendingAssessmentsCount, effectivePendingEnrollments.length, shifts]);

  const upcomingShiftsList = useMemo(() => {
    return shifts
      .filter((s) => s.status === "SCHEDULED" || s.status === "PENDING" || s.status === "ONGOING")
      .slice(0, 4)
      .map((s) => ({
        id: s.id,
        timeLabel: s.startTime ? formatWatDateTime(s.startTime) : s.shiftType || "Scheduled Visit",
        detail: s.clientName || s.caregiverName || "Home Visit",
      }));
  }, [shifts]);

  const recentActivityList = useMemo(() => {
    const sorted = [...notifications].sort(
      (a, b) => Date.parse(b.createdAt || "") - Date.parse(a.createdAt || "")
    );
    return sorted.slice(0, 4).map((n, idx) => ({
      id: n.id || `act-${idx}`,
      text: n.title || n.message || n.text || "Care branch update logged",
      time: n.createdAt ? formatWatDateTime(n.createdAt) : "Recent",
      tone: (idx % 3 === 0 ? "teal" : idx % 3 === 1 ? "navy" : "gold") as "teal" | "navy" | "gold",
    }));
  }, [notifications]);

  const academyCompletionRate = useMemo(() => {
    if (assessments.length === 0) return coursesCount > 0 ? 100 : 0;
    const passed = assessments.filter((a) => a.status === "PASSED" || Number(a.score || 0) >= 66).length;
    return Math.round((passed / assessments.length) * 100);
  }, [assessments, coursesCount]);

  const academyLearnersSummary = useMemo(() => {
    const byId = new Map<
      string,
      {
        userId: string;
        fullName: string;
        email?: string;
        userType: "PUBLIC" | "STAFF";
        highestLevel: number;
        paidCount: number;
      }
    >();

    for (const item of academyRecords) {
      const rec = item?.certification;
      if (!rec?.userId) continue;
      byId.set(rec.userId, {
        userId: rec.userId,
        fullName: rec.caregiverName || rec.userId,
        userType: rec.userType === "PUBLIC" ? "PUBLIC" : "STAFF",
        highestLevel: Number(rec.highestCertifiedLevel || 0),
        paidCount: Array.isArray(rec.paidLevels) ? rec.paidLevels.length : 0,
      });
    }

    allDirectoryUsers.forEach((u) => {
      const role = String(u.role || "").toUpperCase();
      const userType = String(u.userType || "").toUpperCase();
      const isStudent = role === "ACADEMY_STUDENT" || userType === "PUBLIC";
      const uid = u.uid || u.id;
      if (!uid || !isStudent) return;
      const existing = byId.get(uid);
      byId.set(uid, {
        userId: uid,
        fullName: u.fullName || u.full_name || existing?.fullName || u.email || "E-Academy Student",
        email: u.email,
        userType: "PUBLIC",
        highestLevel: existing?.highestLevel || 0,
        paidCount: existing?.paidCount || 0,
      });
    });

    const list = Array.from(byId.values()).sort((a, b) => {
      if (a.userType !== b.userType) return a.userType === "PUBLIC" ? -1 : 1;
      return a.fullName.localeCompare(b.fullName);
    });
    const publicStudents = list.filter((x) => x.userType === "PUBLIC");
    const certifiedCount = list.filter((x) => x.highestLevel >= 1).length;
    return {
      list,
      totalCount: list.length,
      publicCount: publicStudents.length,
      staffCount: list.length - publicStudents.length,
      certifiedCount,
    };
  }, [academyRecords, allDirectoryUsers]);

  const academyScholarsCount = academyLearnersSummary.publicCount;

  const workforceCounts = useMemo(() => {
    const counts = {
      PCA: 0,
      HCA: 0,
      "SCA I": 0,
      "SCA II": 0,
      RN: 0,
    };
    allDirectoryUsers.forEach((u) => {
      const role = String(u.role || "").toUpperCase();
      if (role === "RN") {
        counts.RN += 1;
        return;
      }
      if (role !== "CAREGIVER") return;
      const shortRank = getRankDefinition(u.rank || "PCA").shortLabel;
      if (shortRank === "HCA") counts.HCA += 1;
      else if (shortRank === "SCA I") counts["SCA I"] += 1;
      else if (shortRank === "SCA II") counts["SCA II"] += 1;
      else counts.PCA += 1;
    });
    return Object.entries(counts).map(([label, count]) => ({ label, count }));
  }, [allDirectoryUsers]);

  const topStaffRows = useMemo(() => {
    return allDirectoryUsers
      .filter((u) => u.role === "CAREGIVER" || u.role === "RN")
      .slice(0, 5)
      .map((u) => {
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
          roleOrRank: u.role === "RN" ? "RN Supervisor" : getRankDefinition(u.rank || "PCA").shortLabel,
          branchLabel: u.branchId ? `${String(u.branchId).toUpperCase()} Hub` : undefined,
          status,
          href: `/admin/superadmin/staff?id=${u.id}`,
        };
      });
  }, [allDirectoryUsers]);

  const recentClientRows = useMemo(() => {
    const enrollRows = (sharedEnrollments.length > 0 ? sharedEnrollments : allClientEnrollments)
      .slice(0, 5)
      .map((e) => {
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
          href: "/admin/superadmin/assessments",
        };
      });
    if (enrollRows.length > 0) return enrollRows;
    return clients.slice(0, 5).map((c) => ({
      id: c.id,
      name: c.fullName || "Client Household",
      careTier: c.tier || "Home Care Plan",
      status: (c.status === "SUSPENDED" ? "Inactive" : "Active") as "Active" | "Inactive",
      href: "/admin/superadmin/enrollments",
    }));
  }, [sharedEnrollments, allClientEnrollments, clients]);

  const activeAuditPersona =
    AUDIT_SWITCHER_PERSONAS.find((p) => p.id === selectedAuditPersonaId) ||
    AUDIT_SWITCHER_PERSONAS[0];

  const matchedDirectoryUser = useMemo(() => {
    return allDirectoryUsers.find((u) => {
      const r = String(u.role || "").toUpperCase();
      if (activeAuditPersona.roleMatch === "ADMIN" && u.isSuper) return false;
      if (r !== activeAuditPersona.roleMatch) return false;
      const haystack = `${u.fullName || u.full_name || ""} ${u.email || ""}`.toLowerCase();
      return haystack.includes(activeAuditPersona.emailHint);
    }) || allDirectoryUsers.find((u) => String(u.role || "").toUpperCase() === activeAuditPersona.roleMatch && !u.isSuper);
  }, [allDirectoryUsers, activeAuditPersona]);

  const handleLivePersonaSwitch = async () => {
    setAuditSwitchFeedback(null);
    if (!matchedDirectoryUser?.id) {
      setAuditSwitchFeedback(
        `No live Firestore account matched ${activeAuditPersona.roleLabel}. Showing Safe Audit Preview details below, or select a specific account under Access Control.`
      );
      return;
    }
    try {
      setSwitchingSession(true);
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        throw new Error("Sign in with live Super Admin credentials to launch a full session switch.");
      }
      const response = await fetch("/api/impersonate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ targetUid: matchedDirectoryUser.id }),
      });
      const result = await response.json();
      if (!response.ok || result.error) {
        throw new Error(result.error || "Custom token impersonation requires IAM signBlob permission.");
      }
      localStorage.setItem("vacs_original_admin_uid", auth.currentUser?.uid || "");
      localStorage.setItem(
        "vacs_original_admin_email",
        auth.currentUser?.email || "princewill.iwuoha@gmail.com"
      );
      localStorage.setItem(
        "vacs_original_admin_name",
        user?.fullName || user?.full_name || "Super Admin"
      );
      await logAudit(
        user?.email || "superadmin",
        "SUPER_ADMIN_IMPERSONATION_START",
        `Super Admin switched session to audit ${matchedDirectoryUser.email || matchedDirectoryUser.id} (${activeAuditPersona.roleLabel})`,
        matchedDirectoryUser.branchId || "owerri"
      );
      const { signInWithCustomToken } = await import("firebase/auth");
      await signInWithCustomToken(auth, result.token);
      window.location.href = activeAuditPersona.portalRoute;
    } catch (err: any) {
      setAuditSwitchFeedback(
        `Safe Audit Preview active: ${err?.message || "Live session swap unavailable in this project environment."}`
      );
    } finally {
      setSwitchingSession(false);
    }
  };

  if (loading) {
    return (
      <div className="p-16 text-center text-sm font-semibold text-[#667085]">
        Loading VACS Super Admin Overview...
      </div>
    );
  }

  return (
    <div className="space-y-6 font-sans">
      {incomingEmergencyList.length > 0 && (
        <div className="rounded-2xl bg-[#FEF2F2] border-2 border-[#EF4444] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#991B1B] text-white flex items-center justify-center shrink-0">
              <Siren size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#991B1B]">
                Incoming Emergency Notifications ({incomingEmergencyList.length} Active)
              </p>
              <p className="text-xs font-medium text-[#7F1D1D] mt-0.5 break-words">
                Latest from {incomingEmergencyList[0].reporterName || "Client / Caregiver"} ({incomingEmergencyList[0].watTimestamp || "WAT"}): {incomingEmergencyList[0].description}
              </p>
            </div>
          </div>
          <Link
            to="/admin/superadmin/security"
            className="inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-xl bg-[#991B1B] text-white text-xs font-semibold hover:bg-[#7F1D1D] shrink-0"
          >
            Manage Emergency Queue
            <ArrowRight size={14} />
          </Link>
        </div>
      )}

      {/* Pending Staff / Caregiver Application Banner */}
      {pendingApplications.length > 0 && (
        <div className="rounded-2xl bg-[#EEF2FF] border border-[#C7D2FE] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#212E61] text-white flex items-center justify-center shrink-0">
              <UserPlus size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#212E61]">
                {pendingApplications.length} New Staff {pendingApplications.length === 1 ? "Application" : "Applications"} Waiting for Review
              </p>
              <p className="text-xs font-medium text-[#475569] mt-0.5 break-words">
                {pendingApplications[0].fullName} applied for {pendingApplications[0].rankLabel || pendingApplications[0].requestedRank} · {pendingApplications[0].dispatchedBy || "Owerri Hub"}
              </p>
            </div>
          </div>
          <Link
            to={`/admin/superadmin/enrollments?queue=careers&appId=${pendingApplications[0].id}`}
            className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-[#212E61] text-white text-xs font-semibold hover:bg-[#1A2550] shrink-0"
          >
            Review Applicant
            <ArrowRight size={14} />
          </Link>
        </div>
      )}

      <VacsDashboardOverview
        title="Overview"
        subtitle="Visiting Angels Caregivers Solutions · Operations & E-Academy"
        clientsCount={totalClientsCount}
        caregiversCount={caregivers.length}
        activeCarePlansCount={carePlanBreakdown.active}
        upcomingBookingsCount={upcomingShiftsList.length + effectivePendingEnrollments.length}
        clientSubtext={`${effectivePendingEnrollments.length} awaiting review`}
        caregiverSubtext={`${caregivers.filter((c) => c.verificationStatus === "VERIFIED").length} verified`}
        plansSubtext={`${activeVisitsNow} visits active now`}
        bookingsSubtext="Scheduled & pending"
        recentActivities={recentActivityList}
        carePlanCounts={carePlanBreakdown}
        workforceCounts={workforceCounts}
        topStaffRows={topStaffRows}
        recentClientRows={recentClientRows}
        upcomingAppointments={
          upcomingShiftsList.length > 0
            ? upcomingShiftsList
            : effectivePendingEnrollments.slice(0, 3).map((e) => ({
                id: e.id,
                timeLabel: e.submittedAtWAT || e.preferredSchedule || "Assessment Pending",
                detail: e.clientName || "New Client",
              }))
        }
        paths={{
          clients: "/admin/superadmin/clients",
          caregivers: "/admin/superadmin/staff",
          plans: "/admin/superadmin/calculator",
          bookings: "/admin/superadmin/scheduling",
          activities: "/admin/superadmin/care-log",
          planDetails: "/admin/superadmin/calculator",
          addNewClient: "/admin/superadmin/enrollments",
          addNewClientLabel: "New Requests & Jobs",
          scheduleCare: "/admin/superadmin/scheduling",
          scheduleCareLabel: "Assign Shifts",
          manageContent: "/admin/superadmin/cms",
          manageContentLabel: "Edit Website & Lessons",
          assessments: "/admin/superadmin/assessments",
          students: "/admin/superadmin/students",
          studentsLabel: `Academy Students (${academyScholarsCount})`,
        }}
      />

      {/* Compact Executive Operations & School Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <OverviewCard
          title="Active Visits Now"
          value={activeVisitsNow}
          description="Live caregiver visits in progress"
          iconBg="bg-[#212E61]/10 text-[#212E61]"
          icon={<Activity size={20} />}
          onClick={() => navigate("/admin/superadmin/care-log")}
        />
        <OverviewCard
          title="Pending ID Checks"
          value={pendingKycCount}
          description="Staff awaiting full clearance"
          iconBg="bg-[#FEF3C7] text-[#92400E]"
          icon={<UserCheck size={20} />}
          onClick={() => navigate("/admin/superadmin/staff")}
        />
        <OverviewCard
          title="Enrolled Students"
          value={academyScholarsCount}
          description={`${academyLearnersSummary.certifiedCount} graduates · ${examSettings.examOpen ? "Exams open" : "Study mode"}`}
          iconBg="bg-[#EEF6F6] text-[#0F4C5C]"
          icon={<GraduationCap size={20} />}
          onClick={() => navigate("/admin/superadmin/students")}
        />
        <OverviewCard
          title="Wellness & Safety Alerts"
          value={flaggedWellnessCount + incomingEmergencyList.length}
          description={`${incomingEmergencyList.length} urgent · ${flaggedWellnessCount} flagged checks`}
          iconBg="bg-[#FEE2E2] text-[#991B1B]"
          icon={<Siren size={20} />}
          onClick={() => navigate("/admin/superadmin/security")}
        />
      </div>

      {/* Focused Executive Workspace Switcher (Uncongested) */}
      <div className="space-y-4">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-2 flex flex-wrap gap-1.5">
          {[
            { id: "school", label: `E-Academy & Students (${academyLearnersSummary.totalCount})` },
            { id: "ops", label: `Live Shifts & Care Notes (${shifts.length})` },
            {
              id: "intake",
              label: `New Requests (${pendingClientEnrollments.length + pendingApplications.length})`,
            },
            { id: "governance", label: "Prices & Role Preview" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setOverviewTab(tab.id as any)}
              className={cn(
                "px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer min-h-[42px]",
                overviewTab === tab.id
                  ? "bg-[#212E61] text-white"
                  : "text-[#667085] hover:text-[#212E61] hover:bg-[#F7F8FA]"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {overviewTab === "school" && (
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#E6EAF0]">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-[#212E61] text-[#CEA663] flex items-center justify-center shrink-0">
                  <GraduationCap size={22} />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base sm:text-lg font-bold text-[#212E61]">
                      VACS E-Academy &amp; School Administration
                    </h3>
                    <span
                      className={cn(
                        "px-2.5 py-0.5 rounded-md text-xs font-semibold border",
                        examSettings.examOpen
                          ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                          : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                      )}
                    >
                      {examSettings.examOpen ? "Exams Open" : "Closed for Study"}
                    </span>
                  </div>
                  <p className="text-xs text-[#667085] mt-0.5 tabular-nums">
                    {academyLearnersSummary.publicCount} Public Students · {academyLearnersSummary.staffCount} Staff Learners ·{" "}
                    {examSettings.durationMinutes} min exam timer ·{" "}
                    {examSettings.pacingMode === "FOUR_MONTH"
                      ? "3–4 Month Pace"
                      : examSettings.pacingMode === "ACCELERATED"
                      ? "Fast Track"
                      : "Self-Paced"}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                <Link
                  to="/admin/superadmin/students"
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#212E61] text-white text-xs font-semibold hover:bg-[#1A2550] transition-colors"
                >
                  <Users size={15} />
                  Open Students &amp; Shifts
                </Link>
                <Link
                  to="/admin/superadmin/academy"
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-[#212E61] text-xs font-semibold hover:border-[#212E61] transition-colors"
                >
                  <Clock size={15} />
                  Grades, Tuition &amp; Exams
                </Link>
              </div>
            </div>

            {academyLearnersSummary.list.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {academyLearnersSummary.list.slice(0, 6).map((learner) => (
                  <div
                    key={learner.userId}
                    className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#212E61] truncate">
                        {learner.fullName}
                      </p>
                      <p className="text-xs text-[#667085] truncate mt-0.5 tabular-nums">
                        {learner.userType === "PUBLIC" ? "Public Student" : "Care Staff"} · Level{" "}
                        {learner.highestLevel} of 4
                      </p>
                    </div>
                    <Link
                      to="/admin/superadmin/students"
                      className="px-3 py-1.5 rounded-lg bg-white border border-[#E6EAF0] text-xs font-semibold text-[#212E61] hover:border-[#212E61] shrink-0"
                    >
                      Manage
                    </Link>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#667085] py-4 text-center">
                No students enrolled yet. Open Students &amp; Shifts to view practical training schedules.
              </p>
            )}
          </div>
        )}

        {overviewTab === "ops" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E6EAF0]">
                <div>
                  <h3 className="text-base font-bold text-[#212E61]">Live &amp; Upcoming Shifts</h3>
                  <p className="text-xs text-[#667085]">Latest scheduled home visits across branches</p>
                </div>
                <Link
                  to="/admin/superadmin/scheduling"
                  className="text-xs font-semibold text-[#212E61] hover:underline inline-flex items-center gap-1"
                >
                  All Shifts <ArrowRight size={13} />
                </Link>
              </div>
              {shifts.length === 0 ? (
                <p className="text-xs text-[#667085] py-6 text-center">No shifts recorded yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {shifts.slice(0, 4).map((s) => (
                    <div
                      key={s.id}
                      className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-[#212E61] truncate">
                          {s.clientName || "Client Visit"}
                        </p>
                        <p className="text-[#667085] truncate mt-0.5">
                          {s.caregiverName || "Assigned Staff"} · {s.startTime ? formatWatDateTime(s.startTime) : s.shiftType || "Scheduled"}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-md bg-white border border-[#E6EAF0] font-semibold text-[#212E61] shrink-0">
                        {s.status || "SCHEDULED"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E6EAF0]">
                <div>
                  <h3 className="text-base font-bold text-[#212E61]">Latest Care Notes</h3>
                  <p className="text-xs text-[#667085]">Recent wellness checks and caregiver notes</p>
                </div>
                <Link
                  to="/admin/superadmin/care-log"
                  className="text-xs font-semibold text-[#212E61] hover:underline inline-flex items-center gap-1"
                >
                  Open Care Notes <ArrowRight size={13} />
                </Link>
              </div>
              {careLogs.length === 0 ? (
                <p className="text-xs text-[#667085] py-6 text-center">No care notes logged yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {careLogs.slice(0, 4).map((log) => (
                    <div
                      key={log.id}
                      className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-[#212E61] truncate">
                          {log.clientName || "Home Care Visit"}
                        </p>
                        <p className="text-[#667085] truncate mt-0.5">
                          {log.caregiverName || "Caregiver"} · {log.notes || log.summary || "Care check logged"}
                        </p>
                      </div>
                      {log.flagged && (
                        <span className="px-2.5 py-1 rounded-md bg-[#FEE2E2] text-[#991B1B] font-semibold shrink-0">
                          Flagged
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {overviewTab === "intake" && (
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] flex items-center justify-center shrink-0">
                  <UserPlus size={20} />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base sm:text-lg font-bold text-[#263044]">
                      Applicant &amp; Enrollment Intake Queue
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-md bg-[#EEF6F6] text-[#212E61] border border-[#A3C7CF] text-xs font-semibold tabular-nums">
                      {pendingClientEnrollments.length} Incoming Client Enrollments
                    </span>
                    <span className="px-2.5 py-0.5 rounded-md bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-xs font-semibold tabular-nums">
                      {pendingApplications.length} Careers Applicants
                    </span>
                  </div>
                  <p className="text-xs text-[#667085] mt-0.5">
                    Screen incoming client home care requests separately from caregiver and staff job applications before care assessment.
                  </p>
                </div>
              </div>
              <Link to="/admin/superadmin/enrollments" className="shrink-0">
                <Button className="h-10 px-4 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold">
                  Open Intake Queue
                </Button>
              </Link>
            </div>

            {pendingApplications.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                {pendingApplications.slice(0, 4).map((app) => (
                  <div
                    key={app.id}
                    className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#263044] truncate">{app.fullName}</p>
                      <p className="text-xs text-[#667085] truncate">
                        {app.rankLabel || app.requestedRank || app.role} · {app.dispatchedBy || app.branchId}
                      </p>
                    </div>
                    <Link
                      to={`/admin/superadmin/enrollments?queue=careers&appId=${app.id}`}
                      className="px-3 py-1.5 rounded-lg bg-white border border-[#E6EAF0] text-xs font-semibold text-[#212E61] hover:border-[#212E61] shrink-0"
                    >
                      Review
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {overviewTab === "governance" && (
          <div className="space-y-6">
            {/* Super Admin Governance & Emergency Alert Management */}
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3.5">
                <div className="flex flex-wrap items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-[#0F4C5C]/10 border border-[#0F4C5C]/20 flex items-center justify-center text-[#0F4C5C] shrink-0">
                    <ShieldCheck size={20} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-bold text-[#1E293B]">
                        Pricing, Margins &amp; Safety Oversight
                      </h3>
                      <span className="px-2.5 py-0.5 rounded-md bg-[#EEF6F6] text-[#0F4C5C] border border-[#A3C7CF] text-xs font-semibold">
                        Super Admin Only
                      </span>
                    </div>
                    <p className="text-xs text-[#475569] font-medium mt-0.5">
                      Set service prices, calculate client quotes, verify staff IDs, and handle safety alerts
                    </p>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-semibold text-[#1E293B] tabular-nums">
                  Academy Pass Rate: {academyCompletionRate}%
                </span>
              </div>
              <p className="text-sm text-[#475569] leading-relaxed max-w-3xl">
                Review incoming emergency notifications sent from Client and Caregiver Security Desks, update Nigeria Tier 1 to 5 rates and margins, audit caregiver clearances, or open the Care Plan Bill Calculator.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <Link
                  to="/admin/superadmin/calculator"
                  className="inline-flex items-center gap-1.5 h-11 px-4 rounded-xl bg-[#212E61] text-white text-xs font-semibold hover:bg-[#1A2550] transition-colors"
                >
                  <Calculator size={15} />
                  Care Plan Bill Calculator
                </Link>
                <Link
                  to="/admin/superadmin/cms?tab=rate_card"
                  className="inline-flex items-center gap-1.5 h-11 px-4 rounded-xl bg-[#0F4C5C] text-white text-xs font-semibold hover:bg-[#0B3945] transition-colors"
                >
                  Rate Card &amp; Margin Settings
                </Link>
                <Link
                  to="/admin/superadmin/security"
                  className="inline-flex items-center gap-1.5 h-11 px-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold hover:bg-[#FEE2E2] transition-colors"
                >
                  <Siren size={14} />
                  Emergency Alert Queue ({incomingEmergencyList.length})
                </Link>
                <Link
                  to="/admin/superadmin/staff"
                  className="inline-flex items-center h-11 px-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-[#1E293B] text-xs font-semibold hover:bg-slate-100 transition-colors"
                >
                  Staff &amp; ID Vault
                </Link>
                <Link
                  to="/admin/superadmin/cms"
                  className="inline-flex items-center h-11 px-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-[#1E293B] text-xs font-semibold hover:bg-slate-100 transition-colors"
                >
                  Website &amp; Course Editor
                </Link>
                <Link
                  to="/admin/superadmin/scheduling"
                  className="inline-flex items-center h-11 px-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-[#1E293B] text-xs font-semibold hover:bg-slate-100 transition-colors"
                >
                  Shift Scheduling
                </Link>
              </div>
            </div>

            {/* Super Admin Exclusive Multi-Role Audit Switcher */}
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] flex items-center justify-center shrink-0">
                    <Eye size={19} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base sm:text-lg font-bold text-[#1E293B]">
                        Switch &amp; Preview Other Portals
                      </h3>
                      <span className="px-2.5 py-0.5 rounded-md bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-xs font-semibold">
                        Super Admin Exclusive
                      </span>
                    </div>
                    <p className="text-xs text-[#475569] mt-0.5">
                      Check Caregiver, RN Supervisor, Branch Coordinator, and Client views without affecting active shifts.
                    </p>
                  </div>
                </div>
                <Link
                  to="/admin/superadmin/access"
                  className="text-xs font-semibold text-[#0F4C5C] hover:underline shrink-0"
                >
                  Open Users &amp; Roles Directory
                </Link>
              </div>

              <div className="flex flex-wrap gap-2">
                {AUDIT_SWITCHER_PERSONAS.map((persona) => {
                  const active = persona.id === activeAuditPersona.id;
                  return (
                    <button
                      key={persona.id}
                      type="button"
                      onClick={() => {
                        setSelectedAuditPersonaId(persona.id);
                        setAuditSwitchFeedback(null);
                      }}
                      className={cn(
                        "px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer min-h-[40px]",
                        active
                          ? "bg-[#212E61] text-white border-[#212E61]"
                          : "bg-[#F8FAFC] text-[#1E293B] border-[#E2E8F0] hover:border-[#0F4C5C]"
                      )}
                    >
                      {persona.roleLabel}
                    </button>
                  );
                })}
              </div>

              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-[#1E293B]">
                      {matchedDirectoryUser?.fullName || matchedDirectoryUser?.full_name || activeAuditPersona.name}
                    </p>
                    <span className="px-2 py-0.5 rounded-md bg-white border border-[#E2E8F0] text-xs font-semibold text-[#0F4C5C]">
                      Route: {activeAuditPersona.portalRoute}
                    </span>
                    {matchedDirectoryUser?.email && (
                      <span className="text-xs text-[#475569] truncate">
                        {matchedDirectoryUser.email}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    {activeAuditPersona.scopeNote}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleLivePersonaSwitch}
                    disabled={switchingSession}
                    className="h-10 px-4 rounded-xl text-xs font-semibold border-[#FDE68A] bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A]"
                  >
                    {switchingSession ? "Switching..." : `Switch Session to ${activeAuditPersona.roleLabel}`}
                  </Button>
                </div>
              </div>

              {auditSwitchFeedback && (
                <div className="p-3 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] text-xs font-semibold">
                  {auditSwitchFeedback}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function OverviewCard({ title, value, description, iconBg, icon, onClick }: any) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "text-left bg-white border border-[#E6EAF0] rounded-2xl p-5 flex flex-col justify-between transition-colors hover:border-[#212E61] min-w-0",
        onClick && "cursor-pointer"
      )}
    >
      <div className="flex items-center justify-between gap-3 mb-4">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#667085] min-w-0 break-words">
          {title}
        </span>
        <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center shrink-0", iconBg)}>
          {icon}
        </div>
      </div>
      <div>
        <h4 className="text-3xl font-bold text-[#263044] tracking-tight tabular-nums leading-none mb-2">
          {value}
        </h4>
        <p className="text-xs text-[#667085] font-medium leading-relaxed">{description}</p>
      </div>
    </button>
  );
}

/* ==========================================================================
   MODULE: ACCESS CONTROL / ROLE ASSIGNMENT
   ========================================================================== */
function AccessControlManager({ user: superAdminUser }: any) {
  const [users, setUsers] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  
  // Edit Form Fields
  const [targetRole, setTargetRole] = useState("CAREGIVER");
  const [targetBranch, setTargetBranch] = useState("owerri");
  const [targetStatus, setTargetStatus] = useState("active");
  const [isSaving, setIsSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [onboardingTarget, setOnboardingTarget] = useState<any | null>(null);

  useEffect(() => {
    const q = query(collection(db, "users"));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const uList = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));
        setUsers(uList);
        setLoading(false);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, "users");
        setLoading(false);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleSelectUser = (u: any) => {
    setSelectedUser(u);
    setTargetRole(u.role || "CAREGIVER");
    setTargetBranch(u.branchId || "owerri");
    setTargetStatus(u.status || "active");
    setSuccessMessage("");
  };

  const handleUpdatePrivilege = async () => {
    if (!selectedUser) return;
    setIsSaving(true);
    setSuccessMessage("");
    try {
      const userRef = doc(db, "users", selectedUser.id);
      
      const isSuperSet = targetRole === "SUPER_ADMIN";
      const finalRole = isSuperSet ? "ADMIN" : targetRole;

      const upData: any = {
        role: finalRole,
        isSuper: isSuperSet,
        branchId: targetBranch,
        status: targetStatus,
        verificationStatus: "VERIFIED",
      };

      await setDoc(userRef, upData, { merge: true });

      // Live Audit Logging
      await logAudit(
        superAdminUser?.email || "princewill.iwuoha@gmail.com",
        "PRIVILEGE_ESCALATION",
        `User ${selectedUser.email || selectedUser.id} privilege rearranged to role: ${targetRole}, branch: ${targetBranch.toUpperCase()}, status: ${targetStatus}.`,
        targetBranch
      );

      setSuccessMessage("Account security profile rebuilt successfully.");
      
      // Update local state copy to highlight
      setSelectedUser({
        ...selectedUser,
        ...upData,
        role: finalRole,
        isSuper: isSuperSet,
      });

    } catch (err: any) {
      setSuccessMessage("Failed to update user privilege: " + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const filteredUsers = users.filter((u) => {
    const text = `${u.fullName || u.full_name || ""} ${u.email || ""} ${u.role || ""}`.toLowerCase();
    return text.includes(searchTerm.toLowerCase());
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl sm:text-[28px] font-bold text-[#263044] tracking-tight">
          Access Control &amp; Staff Roles
        </h2>
        <p className="text-[#667085] text-sm font-medium mt-1">
          Manage user roles, regional hub assignments, and account verification clearances.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* User list pane */}
        <div className="lg:col-span-2 space-y-5 min-w-0">
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5 space-y-3">
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#667085]">
              Search Staff Registry
            </label>
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#667085]" size={16} />
              <input
                type="text"
                placeholder="Search by name, email, or role..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full h-11 pl-10 pr-4 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044] outline-none focus:border-[#212E61] transition-colors"
              />
            </div>
          </div>

          <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-[#E6EAF0] flex flex-wrap justify-between items-center gap-2 bg-[#F7F8FA]">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#263044]">
                Staff &amp; User Directory
              </p>
              <span className="text-xs font-semibold bg-white text-[#212E61] px-3 py-1 rounded-md border border-[#E6EAF0] tabular-nums">
                {filteredUsers.length} Accounts
              </span>
            </div>

            {loading ? (
              <div className="p-16 text-center text-sm font-medium text-[#667085]">
                Loading user directory...
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="p-16 text-center text-sm font-medium text-[#667085]">
                No matching accounts in directory.
              </div>
            ) : (
              <div className="divide-y divide-[#E6EAF0]">
                {filteredUsers.map((u) => {
                  const isUserSuper =
                    u.isSuper || u.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com";
                  const displayRole = isUserSuper ? "SUPER_ADMIN" : u.role;
                  const isUserSelected = selectedUser?.id === u.id;

                  return (
                    <div
                      key={u.id}
                      onClick={() => handleSelectUser(u)}
                      className={cn(
                        "p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 cursor-pointer transition-colors",
                        isUserSelected
                          ? "bg-[#212E61]/5 ring-1 ring-inset ring-[#212E61]/30"
                          : "hover:bg-[#F7F8FA]"
                      )}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-[#212E61] text-white flex items-center justify-center font-bold text-sm uppercase shrink-0">
                          {u.fullName?.[0] || u.full_name?.[0] || "?"}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#263044] truncate">
                            {u.fullName || u.full_name || "VACS Account"}
                          </p>
                          <p className="text-xs text-[#667085] truncate mt-0.5">
                            {u.email}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "px-2.5 py-1 text-xs font-semibold rounded-md border",
                            u.status === "active"
                              ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                              : "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                          )}
                        >
                          {u.status || "active"}
                        </span>

                        <span
                          className={cn(
                            "px-2.5 py-1 text-xs font-semibold rounded-md border",
                            displayRole === "SUPER_ADMIN"
                              ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                              : displayRole === "ADMIN" || displayRole === "RN" || displayRole === "HR"
                              ? "bg-[#EEF6F6] text-[#212E61] border-[#A3C7CF]"
                              : "bg-[#F7F8FA] text-[#667085] border-[#E6EAF0]"
                          )}
                        >
                          {displayRole || "CAREGIVER"}
                        </span>

                        <span className="text-xs text-[#667085] font-medium">
                          Hub: {(u.branchId || "owerri").toUpperCase()}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Selected settings card */}
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-5 min-w-0">
          {selectedUser ? (
            <div className="space-y-5">
              <div>
                <h3 className="text-lg font-bold text-[#263044]">
                  Account Permissions
                </h3>
                <p className="text-xs text-[#667085]">
                  Update role, hub, and access status for selected staff member.
                </p>
              </div>

              <div className="p-3.5 bg-[#F7F8FA] rounded-xl space-y-1 border border-[#E6EAF0]">
                <p className="text-sm font-bold text-[#263044] truncate">
                  {selectedUser.fullName || selectedUser.full_name || "Profile Loaded"}
                </p>
                <p className="text-xs text-[#667085] truncate font-mono select-all">
                  UID: {selectedUser.id}
                </p>
                <p className="text-xs text-[#667085] truncate">
                  {selectedUser.email}
                </p>
              </div>

              {successMessage && (
                <div className="p-3.5 bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] rounded-xl text-xs font-semibold flex items-center gap-2">
                  <CheckCircle size={16} className="shrink-0" />
                  <span className="min-w-0 break-words">{successMessage}</span>
                </div>
              )}

              {/* Form inputs */}
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    Assign System Role
                  </label>
                  <select
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044] outline-none focus:border-[#212E61]"
                  >
                    <option value="SUPER_ADMIN">Super Admin</option>
                    <option value="ADMIN">Branch Coordinator (Admin)</option>
                    <option value="HR">HR &amp; Compliance Manager</option>
                    <option value="RN">RN Supervisor</option>
                    <option value="CAREGIVER">Caregiver (PCA / HCA / SCA)</option>
                    <option value="ACADEMY_STUDENT">E-Academy Student</option>
                    <option value="CLIENT">Client / Family Sponsor</option>
                    <option value="PATIENT">Client / Family Member</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    Hub Assignment
                  </label>
                  <select
                    value={targetBranch}
                    onChange={(e) => setTargetBranch(e.target.value)}
                    className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044] outline-none focus:border-[#212E61]"
                  >
                    <option value="owerri">Owerri HQ Hub</option>
                    <option value="lagos">Lagos Hub</option>
                    <option value="abuja">Abuja Hub</option>
                    <option value="portharcourt">Port Harcourt Hub</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    Account Status
                  </label>
                  <select
                    value={targetStatus}
                    onChange={(e) => setTargetStatus(e.target.value)}
                    className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044] outline-none focus:border-[#212E61]"
                  >
                    <option value="active">Active / Verified</option>
                    <option value="locked_pending_review">Locked Pending Review</option>
                    <option value="permanently_terminated">Deactivated</option>
                  </select>
                </div>

                <Button
                  onClick={handleUpdatePrivilege}
                  disabled={isSaving}
                  className="w-full h-11 text-sm font-semibold rounded-xl"
                >
                  {isSaving ? "Saving Changes..." : "Save Role & Clearance"}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOnboardingTarget(selectedUser)}
                  className="w-full h-11 text-xs font-semibold rounded-xl gap-2"
                >
                  <UserCheck size={16} />
                  Edit Onboarding, Rank &amp; Guarantors
                </Button>

                <div className="border-t border-[#E6EAF0] pt-5 space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
                    Super Admin Security Controls
                  </p>

                  <div className="flex items-center justify-between text-xs font-semibold text-[#667085] bg-[#F7F8FA] px-3.5 py-2.5 rounded-xl border border-[#E6EAF0]">
                    <span>Two-Factor Auth (2FA):</span>
                    {selectedUser.twoFactorEnabled ? (
                      <span className="text-[#065F46]">Active</span>
                    ) : (
                      <span className="text-[#667085]">Inactive</span>
                    )}
                  </div>

                  {selectedUser.twoFactorEnabled && (
                    <Button
                      variant="outline"
                      onClick={async () => {
                        try {
                          setIsSaving(true);
                          await updateDoc(doc(db, "users", selectedUser.id), {
                            twoFactorEnabled: false,
                            twoFactorSecret: deleteField(),
                            backupCodes: deleteField(),
                          });

                          await logAudit(
                            superAdminUser?.email || "princewill.iwuoha@gmail.com",
                            "REMOTE_MEMBER_2FA_DISABLE",
                            `Super Admin remotely disabled 2FA for user ID: ${selectedUser.id} (${selectedUser.email || selectedUser.fullName})`,
                            selectedUser.branchId || "owerri"
                          );

                          setSuccessMessage("Two-Factor Authentication disabled for this user.");
                          setSelectedUser({ ...selectedUser, twoFactorEnabled: false });
                        } catch (err: any) {
                          setSuccessMessage("Failed to disable 2FA: " + err.message);
                        } finally {
                          setIsSaving(false);
                        }
                      }}
                      disabled={isSaving}
                      className="w-full h-11 text-xs font-semibold rounded-xl border-[#FECACA] text-[#991B1B] hover:bg-[#FEE2E2]"
                    >
                      Disable User 2FA
                    </Button>
                  )}

                  <Button
                    variant="outline"
                    onClick={async () => {
                      try {
                        setIsSaving(true);
                        const idToken = await auth.currentUser?.getIdToken();
                        if (!idToken)
                          throw new Error("Unable to retrieve Super Admin Session ID Token.");

                        const response = await fetch("/api/impersonate", {
                          method: "POST",
                          headers: {
                            "Content-Type": "application/json",
                            Authorization: `Bearer ${idToken}`,
                          },
                          body: JSON.stringify({ targetUid: selectedUser.id }),
                        });
                        const result = await response.json();
                        if (result.error) throw new Error(result.error);

                        localStorage.setItem("vacs_original_admin_uid", auth.currentUser?.uid || "");
                        localStorage.setItem(
                          "vacs_original_admin_email",
                          auth.currentUser?.email || "princewill.iwuoha@gmail.com"
                        );
                        localStorage.setItem(
                          "vacs_original_admin_name",
                          superAdminUser?.fullName || superAdminUser?.full_name || "Super Admin"
                        );

                        await logAudit(
                          superAdminUser?.email || "princewill.iwuoha@gmail.com",
                          "SUPER_ADMIN_IMPERSONATION_START",
                          `Super admin initiated session impersonation on member user ID: ${selectedUser.id} (${selectedUser.email})`,
                          selectedUser.branchId || "owerri"
                        );

                        const { signInWithCustomToken } = await import("firebase/auth");
                        await signInWithCustomToken(auth, result.token);
                        window.location.href = "/admin";
                      } catch (err: any) {
                        setSuccessMessage("Impersonation unavailable: " + err.message);
                      } finally {
                        setIsSaving(false);
                      }
                    }}
                    disabled={isSaving}
                    className="w-full h-11 text-xs font-semibold rounded-xl border-[#FDE68A] bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A]"
                  >
                    Preview As Selected User
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-8 text-center text-sm font-medium text-[#667085]">
              Select an account on the left to manage roles, hubs, or onboarding/guarantor records.
            </div>
          )}
        </div>
      </div>

      {onboardingTarget && (
        <OnboardingModal
          caregiver={onboardingTarget}
          editorUser={superAdminUser}
          onClose={() => setOnboardingTarget(null)}
          onSaved={(msg) => setSuccessMessage(msg)}
        />
      )}
    </div>
  );
}

/* ==========================================================================
   MODULE: DYNAMIC CMS WORKSTATION (THE 5 MODULES)
   ========================================================================== */
function SuperAdminCMSManager({ user, initialTab = "about" }: any) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [cmsData, setCmsData] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [cmsFeedback, setCmsFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  const [brandingForm, setBrandingForm] = useState({
    name: VACS_CANONICAL_BRANDING.name,
    tagline: VACS_CANONICAL_BRANDING.tagline,
    logoUrl: ""
  });

  const [landingForm, setLandingForm] = useState({
    heroBadge: "Nurse Supervised Home Care",
    heroTitle: "Compassionate Care. A Better Tomorrow.",
    heroDescription: "VACS provides warm, nurse supervised home care across Nigeria. Stay safe and comfortable at home with trusted daily support.",
    stat1Value: "Owerri HQ",
    stat1Label: "Serving Nigeria",
    heroImage: ""
  });

  const [aboutForm, setAboutForm] = useState({
    hero_title: "",
    hero_subtitle: "",
    mission_statement: "",
    tagline: "",
    description: "",
    integrityText: ""
  });

  const [contactForm, setContactForm] = useState({
    phone: VACS_CANONICAL_CONTACT.phone,
    email: VACS_CANONICAL_CONTACT.email,
    address: VACS_CANONICAL_CONTACT.address,
    emergency: VACS_CANONICAL_CONTACT.emergency,
    mapsUrl: ""
  });

  const [rateCardForm, setRateCardForm] = useState<RateCardConfig>(() =>
    JSON.parse(JSON.stringify(DEFAULT_RATE_CARD))
  );

  const [currentList, setCurrentList] = useState<any[]>([]);
  const [isEditingList, setIsEditingList] = useState<boolean>(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);

  const [serviceItem, setServiceItem] = useState({ title: "", desc: "", icon: "Users", features: "" });
  const [faqItem, setFaqItem] = useState({ question: "", answer: "", category: "General", sort_order: 1 });
  const [planItem, setPlanItem] = useState({ name: "", price: "", period: "", desc: "", features: "", popular: false });

  useEffect(() => {
    fetch("/api/rate-card")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.rateCard?.tiers) {
          setRateCardForm((prev) => ({ ...prev, ...data.rateCard }));
        }
      })
      .catch(() => {});

    const q = query(collection(db, "cms"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data: any = {};
      snapshot.docs.forEach((d) => {
        data[d.id] = d.data();
      });
      setCmsData(data);

      if (data.branding) {
        setBrandingForm(sanitizeCmsBranding(data.branding));
      }

      if (data.landing) {
        const cleanLanding = sanitizeCmsLanding(data.landing);
        setLandingForm({
          heroBadge: cleanLanding.heroBadge || "Nurse Supervised Home Care",
          heroTitle: cleanLanding.heroTitle || "Compassionate Care. A Better Tomorrow.",
          heroDescription: cleanLanding.heroDescription,
          stat1Value: cleanLanding.stat1Value || "Owerri HQ",
          stat1Label: cleanLanding.stat1Label || "Serving Nigeria",
          heroImage: cleanLanding.heroImage || ""
        });
      }

      if (data.about) {
        const cleanAbout = sanitizeCmsAbout(data.about);
        setAboutForm({
          hero_title: cleanAbout.title,
          hero_subtitle: cleanAbout.tagline,
          mission_statement: cleanAbout.missionText,
          tagline: cleanAbout.tagline,
          description: cleanAbout.description,
          integrityText: cleanAbout.integrityText
        });
      }
      if (data.contact) {
        const cleanContact = sanitizeCmsContact(data.contact);
        setContactForm({
          phone: cleanContact.phone,
          email: cleanContact.email,
          address: cleanContact.address,
          emergency: cleanContact.emergency,
          mapsUrl: cleanContact.mapsUrl
        });
      }

      if (data.rate_card?.tiers) {
        setRateCardForm(normalizeRateCardConfig(data.rate_card));
      }

      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (activeTab === "services") {
      setCurrentList(cmsData.services?.list || [
        { title: "Senior Companion Care", desc: "Warm companionship, reheating approved meals, and gentle daily support", icon: "Users", features: ["Approved Meal Tray Service", "Medication Reminders"] }
      ]);
    } else if (activeTab === "faq") {
      setCurrentList(cmsData.faq?.list || [
        { question: "What is VACS?", answer: "Visiting Angels Caregivers Solutions is a supervised non-medical home care agency in Nigeria.", category: "General", sort_order: 1 }
      ]);
    } else if (activeTab === "plans") {
      setCurrentList(cmsData.plans?.list || SERVICE_TIERS.map((t) => ({
        name: t.name,
        price: formatNaira(t.baseMonthlyNgn),
        period: t.isEpisodic ? "monthly standby retainer" : "per month",
        desc: t.tagline,
        features: t.highlights,
        popular: Boolean(t.popular),
      })));
    }
    setIsEditingList(false);
    setEditingIndex(null);
  }, [activeTab, cmsData]);

  const handleSaveAboutOrContact = async (destDoc: string, payload: any) => {
    setIsSaving(true);
    setCmsFeedback(null);
    try {
      const normalizedPayload = destDoc === "about"
        ? {
            ...payload,
            title: payload.hero_title,
            tagline: payload.hero_subtitle || payload.tagline,
            description: payload.description || payload.mission_statement,
            missionText: payload.mission_statement,
          }
        : payload;
      await setDoc(doc(db, "cms", destDoc), normalizedPayload, { merge: true });
      await logAudit(
        user?.email || "princewill.iwuoha@gmail.com",
        "CMS_UPDATE",
        `Updated website section: ${destDoc.toUpperCase()}`,
        "global"
      );
      setCmsFeedback(`Saved changes to ${destDoc.toUpperCase()} page.`);
      setTimeout(() => setCmsFeedback(null), 4000);
    } catch (err: any) {
      setCmsFeedback("Save failed: " + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveRateCard = async () => {
    setIsSaving(true);
    setCmsFeedback(null);
    try {
      const t5 = rateCardForm.tier5;
      const normalized: RateCardConfig = normalizeRateCardConfig({
        ...rateCardForm,
        updatedAt: new Date().toISOString(),
        updatedBy: user?.email || "superadmin@vacs.test",
        tiers: {
          ...rateCardForm.tiers,
          TIER_5: {
            ...rateCardForm.tiers.TIER_5,
            baseMonthlyNgn: Number(t5.standbyRetainerMonthlyNgn) || 25000,
          },
        },
        tier5: {
          ...t5,
          standbyVacsReserveNgn: Math.max(
            0,
            Number(t5.standbyRetainerMonthlyNgn) - Number(t5.standbyCaregiverPayoutNgn || 0)
          ),
          surgeDailyVacsMarginNgn: Math.max(
            0,
            Number(t5.surgeDailyClientNgn) - Number(t5.surgeDailyCaregiverPayoutNgn)
          ),
          minCallOutVacsMarginNgn: Math.max(
            0,
            Number(t5.minCallOutClientNgn) - Number(t5.minCallOutCaregiverPayoutNgn)
          ),
          weeklyBlockVacsMarginNgn: Math.max(
            0,
            Number(t5.weeklyBlockClientNgn) - Number(t5.weeklyBlockCaregiverPayoutNgn)
          ),
          fullEpisodeVacsMarginNgn: Math.max(
            0,
            Number(t5.fullEpisodeClientNgn) - Number(t5.fullEpisodeCaregiverPayoutNgn)
          ),
        },
      });

      const res = await fetch("/api/rate-card", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-vacs-role": "SUPERADMIN",
        },
        body: JSON.stringify({
          rateCard: normalized,
          updatedBy: user?.email || "superadmin@vacs.test",
          actorRole: "SUPERADMIN",
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || err.error || "Failed to publish rate card to API.");
      }

      try {
        await setDoc(doc(db, "cms", "rate_card"), normalized, { merge: true });
      } catch (fsErr) {
        console.warn("Firestore cms/rate_card sync warning:", fsErr);
      }

      setRateCardForm(normalized);
      await logAudit(
        user?.email || "princewill.iwuoha@gmail.com",
        "RATE_CARD_UPDATED",
        `Updated 2026 Nigeria Rate Card (Standby: ${formatNaira(normalized.tier5.standbyRetainerMonthlyNgn)}, Surge Day: ${formatNaira(normalized.tier5.surgeDailyClientNgn)}, Feeding: ${formatNaira(normalized.subsistence.dailyFeedingAllowanceNgn)}/day).`,
        "global"
      );
      setCmsFeedback("2026 Nigeria Rate Card & Margin Settings published live to public Pricing and Enroll pages.");
      setTimeout(() => setCmsFeedback(null), 5000);
    } catch (err: any) {
      setCmsFeedback("Rate Card save failed: " + (err?.message || "Unknown error"));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveListToFirestore = async (updatedList: any[]) => {
    setIsSaving(true);
    setCmsFeedback(null);
    try {
      await setDoc(doc(db, "cms", activeTab), { list: updatedList }, { merge: true });
      await logAudit(
        user?.email || "princewill.iwuoha@gmail.com",
        "CMS_UPDATE",
        `Updated list items in ${activeTab.toUpperCase()}`,
        "global"
      );
      setCmsFeedback(`Saved ${activeTab.toUpperCase()} list updates.`);
      setTimeout(() => setCmsFeedback(null), 4000);
    } catch (err: any) {
      setCmsFeedback("Failed to save list updates: " + err.message);
    } finally {
      setIsSaving(false);
      setIsEditingList(false);
      setEditingIndex(null);
    }
  };

  const toFeatureStr = (val: any) => Array.isArray(val) ? val.join(", ") : (val || "");
  const toFeatureArr = (val: any) => Array.isArray(val)
    ? val
    : typeof val === "string"
      ? val.split(",").map((s: string) => s.trim()).filter(Boolean)
      : [];

  const handleTriggerAddListItem = () => {
    setEditingIndex(null);
    setServiceItem({ title: "", desc: "", icon: "Users", features: "" });
    setFaqItem({ question: "", answer: "", category: "General", sort_order: currentList.length + 1 });
    setPlanItem({ name: "", price: "", period: "", desc: "", features: "", popular: false });
    setIsEditingList(true);
  };

  const handleTriggerEditListItem = (index: number) => {
    const item = currentList[index];
    setEditingIndex(index);
    if (activeTab === "services") setServiceItem({ ...item, features: toFeatureStr(item.features) });
    if (activeTab === "faq") setFaqItem({ ...item });
    if (activeTab === "plans") setPlanItem({ ...item, features: toFeatureStr(item.features) });
    setIsEditingList(true);
  };

  const handleCommitFormToList = () => {
    let targetPayload: any;
    if (activeTab === "services") {
      targetPayload = { ...serviceItem, features: toFeatureArr(serviceItem.features), status: true };
    } else if (activeTab === "faq") {
      targetPayload = { ...faqItem, status: true };
    } else if (activeTab === "plans") {
      targetPayload = { ...planItem, features: toFeatureArr(planItem.features), status: true };
    }

    const newList = [...currentList];
    if (editingIndex !== null) {
      newList[editingIndex] = targetPayload;
    } else {
      newList.push(targetPayload);
    }
    setCurrentList(newList);
    handleSaveListToFirestore(newList);
  };

  const handleDeleteListItem = (index: number) => {
    const newList = currentList.filter((_, idx) => idx !== index);
    setCurrentList(newList);
    handleSaveListToFirestore(newList);
  };

  if (loading) {
    return (
      <div className="p-16 text-center text-sm font-medium text-[#667085]">
        Loading website content settings...
      </div>
    );
  }

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#263044] tracking-tight">
            Public Website &amp; Plans CMS
          </h2>
          <p className="text-[#667085] text-sm font-medium mt-1">
            Update website branding, pages, services, and care plans live.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1.5 bg-[#F1F5F9] rounded-xl">
          {[
            { id: "branding", label: "Branding" },
            { id: "landing", label: "Landing" },
            { id: "about", label: "About" },
            { id: "services", label: "Services" },
            { id: "faq", label: "FAQ" },
            { id: "plans", label: "Plans" },
            { id: "rate_card", label: "Rate Card & Margins" },
            { id: "contact", label: "Contact" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={cn(
                "px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer min-h-[40px]",
                activeTab === t.id
                  ? "bg-[#212E61] text-white"
                  : "text-[#667085] hover:text-[#263044]"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {cmsFeedback && (
        <div className="p-4 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-sm font-semibold">
          {cmsFeedback}
        </div>
      )}

      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 lg:p-8">
        {activeTab === "rate_card" && (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E6EAF0] pb-4">
              <div>
                <h3 className="text-lg font-bold text-[#263044]">
                  2026 Nigeria Rate Card &amp; Internal Margin Split (Super Admin Only)
                </h3>
                <p className="text-xs text-[#667085] mt-0.5">
                  Client rates sync live to Public Pricing &amp; Enroll pages. Caregiver payouts and VACS margins remain strictly internal.
                </p>
              </div>
              <Button
                type="button"
                disabled={isSaving}
                onClick={handleSaveRateCard}
                className="rounded-xl text-sm font-semibold h-11 px-6 shrink-0"
              >
                {isSaving ? "Publishing..." : "Save & Publish Rate Card"}
              </Button>
            </div>

            {/* Tiers 1-4 Base Monthly Rates + Rank Multipliers */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="p-5 rounded-2xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-4">
                <h4 className="text-sm font-bold text-[#212E61]">
                  Tiers 1 to 4 Base Monthly Rates (₦ NGN)
                </h4>
                <div className="space-y-3">
                  {(["TIER_1", "TIER_2", "TIER_3", "TIER_4"] as ServiceTierId[]).map((tid) => {
                    const tierCfg = rateCardForm.tiers[tid];
                    return (
                      <div key={tid} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <label className="text-xs font-semibold text-[#263044]">
                          {tierCfg.name}
                        </label>
                        <input
                          type="number"
                          value={tierCfg.baseMonthlyNgn}
                          onChange={(e) =>
                            setRateCardForm((prev) => ({
                              ...prev,
                              tiers: {
                                ...prev.tiers,
                                [tid]: {
                                  ...prev.tiers[tid],
                                  baseMonthlyNgn: Number(e.target.value) || 0,
                                },
                              },
                            }))
                          }
                          className="w-full sm:w-44 h-10 px-3 rounded-xl border border-[#CBD5E1] bg-white text-sm font-mono font-bold text-[#263044] tabular-nums"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-4">
                <h4 className="text-sm font-bold text-[#212E61]">
                  Caregiver Rank Rate Multipliers (PCA to SCA II)
                </h4>
                <div className="space-y-3">
                  {CAREGIVER_RANKS.map((r) => (
                    <div key={r.code} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#263044]">{r.label}</p>
                        <p className="text-xs text-[#667085]">
                          {r.tier5SurgeEligible ? "Tier 5 Surge Eligible" : "Standard Tiers Only"}
                        </p>
                      </div>
                      <input
                        type="number"
                        step="0.05"
                        value={rateCardForm.rankMultipliers[r.code as CaregiverRankCode]}
                        onChange={(e) =>
                          setRateCardForm((prev) => ({
                            ...prev,
                            rankMultipliers: {
                              ...prev.rankMultipliers,
                              [r.code]: Number(e.target.value) || 1.0,
                            },
                          }))
                        }
                        className="w-full sm:w-32 h-10 px-3 rounded-xl border border-[#CBD5E1] bg-white text-sm font-mono font-bold text-[#263044] tabular-nums"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Tier 5 Call-In Standby & Surge Splits */}
            <div className="p-5 rounded-2xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-[#212E61]">
                  Tier 5: On-Call Standby &amp; 24-Hr Live-In Care Splits
                </h4>
                <span className="text-xs font-semibold text-[#667085]">
                  Mandatory 7-Day Rotation · 2 to 4 Hr Deployment Window
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-white border border-[#E6EAF0] space-y-2">
                  <p className="text-xs font-bold text-[#263044]">Monthly Standby Retainer</p>
                  <label className="block text-xs text-[#667085]">Client Retainer (₦/mo)</label>
                  <input
                    type="number"
                    value={rateCardForm.tier5.standbyRetainerMonthlyNgn}
                    onChange={(e) =>
                      setRateCardForm((prev) => ({
                        ...prev,
                        tier5: { ...prev.tier5, standbyRetainerMonthlyNgn: Number(e.target.value) || 0 },
                      }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm font-mono font-bold tabular-nums"
                  />
                  <label className="block text-xs text-[#667085]">Caregiver Payout (₦/mo)</label>
                  <input
                    type="number"
                    value={rateCardForm.tier5.standbyCaregiverPayoutNgn}
                    onChange={(e) =>
                      setRateCardForm((prev) => ({
                        ...prev,
                        tier5: { ...prev.tier5, standbyCaregiverPayoutNgn: Number(e.target.value) || 0 },
                      }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm font-mono font-bold tabular-nums"
                  />
                </div>

                <div className="p-4 rounded-xl bg-white border border-[#E6EAF0] space-y-2">
                  <p className="text-xs font-bold text-[#263044]">Daily 24-Hr Surge Rate</p>
                  <label className="block text-xs text-[#667085]">Client Rate (₦/day)</label>
                  <input
                    type="number"
                    value={rateCardForm.tier5.surgeDailyClientNgn}
                    onChange={(e) =>
                      setRateCardForm((prev) => ({
                        ...prev,
                        tier5: { ...prev.tier5, surgeDailyClientNgn: Number(e.target.value) || 0 },
                      }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm font-mono font-bold tabular-nums"
                  />
                  <label className="block text-xs text-[#667085]">Caregiver Share (₦/day)</label>
                  <input
                    type="number"
                    value={rateCardForm.tier5.surgeDailyCaregiverPayoutNgn}
                    onChange={(e) =>
                      setRateCardForm((prev) => ({
                        ...prev,
                        tier5: { ...prev.tier5, surgeDailyCaregiverPayoutNgn: Number(e.target.value) || 0 },
                      }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm font-mono font-bold tabular-nums"
                  />
                </div>

                <div className="p-4 rounded-xl bg-white border border-[#E6EAF0] space-y-2">
                  <p className="text-xs font-bold text-[#263044]">3-Day Minimum Call-Out</p>
                  <label className="block text-xs text-[#667085]">Client Block (₦)</label>
                  <input
                    type="number"
                    value={rateCardForm.tier5.minCallOutClientNgn}
                    onChange={(e) =>
                      setRateCardForm((prev) => ({
                        ...prev,
                        tier5: { ...prev.tier5, minCallOutClientNgn: Number(e.target.value) || 0 },
                      }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm font-mono font-bold tabular-nums"
                  />
                  <label className="block text-xs text-[#667085]">Caregiver Share (₦)</label>
                  <input
                    type="number"
                    value={rateCardForm.tier5.minCallOutCaregiverPayoutNgn}
                    onChange={(e) =>
                      setRateCardForm((prev) => ({
                        ...prev,
                        tier5: { ...prev.tier5, minCallOutCaregiverPayoutNgn: Number(e.target.value) || 0 },
                      }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm font-mono font-bold tabular-nums"
                  />
                </div>

                <div className="p-4 rounded-xl bg-white border border-[#E6EAF0] space-y-2">
                  <p className="text-xs font-bold text-[#263044]">7-Day Weekly Live-In Block</p>
                  <label className="block text-xs text-[#667085]">Client Block (₦)</label>
                  <input
                    type="number"
                    value={rateCardForm.tier5.weeklyBlockClientNgn}
                    onChange={(e) =>
                      setRateCardForm((prev) => ({
                        ...prev,
                        tier5: { ...prev.tier5, weeklyBlockClientNgn: Number(e.target.value) || 0 },
                      }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm font-mono font-bold tabular-nums"
                  />
                  <label className="block text-xs text-[#667085]">Caregiver Share (₦)</label>
                  <input
                    type="number"
                    value={rateCardForm.tier5.weeklyBlockCaregiverPayoutNgn}
                    onChange={(e) =>
                      setRateCardForm((prev) => ({
                        ...prev,
                        tier5: { ...prev.tier5, weeklyBlockCaregiverPayoutNgn: Number(e.target.value) || 0 },
                      }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm font-mono font-bold tabular-nums"
                  />
                </div>

                <div className="p-4 rounded-xl bg-white border border-[#E6EAF0] space-y-2">
                  <p className="text-xs font-bold text-[#263044]">14-Day Care Block (Two 7-Day Shifts)</p>
                  <label className="block text-xs text-[#667085]">Client Block (₦)</label>
                  <input
                    type="number"
                    value={rateCardForm.tier5.fullEpisodeClientNgn}
                    onChange={(e) =>
                      setRateCardForm((prev) => ({
                        ...prev,
                        tier5: { ...prev.tier5, fullEpisodeClientNgn: Number(e.target.value) || 0 },
                      }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm font-mono font-bold tabular-nums"
                  />
                  <label className="block text-xs text-[#667085]">Caregiver Share (₦)</label>
                  <input
                    type="number"
                    value={rateCardForm.tier5.fullEpisodeCaregiverPayoutNgn}
                    onChange={(e) =>
                      setRateCardForm((prev) => ({
                        ...prev,
                        tier5: { ...prev.tier5, fullEpisodeCaregiverPayoutNgn: Number(e.target.value) || 0 },
                      }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm font-mono font-bold tabular-nums"
                  />
                </div>

                <div className="p-4 rounded-xl bg-white border border-[#E6EAF0] space-y-2">
                  <p className="text-xs font-bold text-[#263044]">Subsistence &amp; Billing Policy</p>
                  <label className="block text-xs text-[#667085]">Feeding Allowance (₦/day, 100% pass-through)</label>
                  <input
                    type="number"
                    value={rateCardForm.subsistence.dailyFeedingAllowanceNgn}
                    onChange={(e) =>
                      setRateCardForm((prev) => ({
                        ...prev,
                        subsistence: { ...prev.subsistence, dailyFeedingAllowanceNgn: Number(e.target.value) || 0 },
                      }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm font-mono font-bold tabular-nums"
                  />
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div>
                      <label className="block text-xs text-[#667085]">Suspend (Hrs)</label>
                      <input
                        type="number"
                        value={rateCardForm.billingPolicy.overdueSuspensionHours}
                        onChange={(e) =>
                          setRateCardForm((prev) => ({
                            ...prev,
                            billingPolicy: {
                              ...prev.billingPolicy,
                              overdueSuspensionHours: Number(e.target.value) || 12,
                            },
                          }))
                        }
                        className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm font-mono font-bold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#667085]">Late Fee (%)</label>
                      <input
                        type="number"
                        value={rateCardForm.billingPolicy.monthlyLateSurchargePct}
                        onChange={(e) =>
                          setRateCardForm((prev) => ({
                            ...prev,
                            billingPolicy: {
                              ...prev.billingPolicy,
                              monthlyLateSurchargePct: Number(e.target.value) || 5,
                            },
                          }))
                        }
                        className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm font-mono font-bold tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Internal Margin Verification Table */}
              <div className="overflow-x-auto bg-white border border-[#E6EAF0] rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E6EAF0] bg-[#F7F8FA] text-[#667085] uppercase tracking-wider">
                      <th className="p-3">Tier 5 Option</th>
                      <th className="p-3">Client Rate</th>
                      <th className="p-3">Caregiver Payout</th>
                      <th className="p-3">VACS Margin</th>
                      <th className="p-3">Margin %</th>
                      <th className="p-3">Feeding Pass-Through</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6EAF0] tabular-nums">
                    {(["STANDBY_ONLY", "SURGE_3_DAY", "SURGE_7_DAY", "SURGE_14_DAY"] as const).map((blk) => {
                      const q = calcTier5EpisodeQuote(blk, "FEEDING_ALLOWANCE", rateCardForm);
                      return (
                        <tr key={blk} className="font-medium text-[#263044]">
                          <td className="p-3 font-bold">{q.label}</td>
                          <td className="p-3 font-bold">{formatNaira(q.careClientNgn)}</td>
                          <td className="p-3 text-[#212E61] font-semibold">{formatNaira(q.caregiverPayoutNgn)}</td>
                          <td className="p-3 text-[#065F46] font-bold">{formatNaira(q.vacsMarginNgn)}</td>
                          <td className="p-3 font-bold">{q.marginPct.toFixed(1)}%</td>
                          <td className="p-3 text-[#667085]">
                            {q.feedingAllowanceNgn > 0 ? `+${formatNaira(q.feedingAllowanceNgn)} (100% pass-through)` : "₦0"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === "branding" && (
          <div className="space-y-5 max-w-2xl">
            <div>
              <h3 className="text-lg font-bold text-[#263044]">Site Branding</h3>
              <p className="text-xs text-[#667085] font-medium">Header Name, Tagline, and Logo</p>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Organization Name
                </label>
                <input
                  type="text"
                  value={brandingForm.name}
                  onChange={(e) => setBrandingForm({ ...brandingForm, name: e.target.value })}
                  className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Brand Tagline
                </label>
                <input
                  type="text"
                  value={brandingForm.tagline}
                  onChange={(e) => setBrandingForm({ ...brandingForm, tagline: e.target.value })}
                  className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Logo Image URL (Optional)
                </label>
                <input
                  type="text"
                  value={brandingForm.logoUrl}
                  onChange={(e) => setBrandingForm({ ...brandingForm, logoUrl: e.target.value })}
                  placeholder="https://..."
                  className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm text-[#263044]"
                />
              </div>
              <Button
                disabled={isSaving}
                onClick={() => handleSaveAboutOrContact("branding", brandingForm)}
                className="rounded-xl text-sm font-semibold h-11 px-6"
              >
                {isSaving ? "Saving..." : "Save Branding"}
              </Button>
            </div>
          </div>
        )}

        {activeTab === "landing" && (
          <div className="space-y-5 max-w-2xl">
            <div>
              <h3 className="text-lg font-bold text-[#263044]">Home Landing Hero</h3>
              <p className="text-xs text-[#667085] font-medium">Main Homepage Headline &amp; Photo</p>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Top Badge Text
                </label>
                <input
                  type="text"
                  value={landingForm.heroBadge}
                  onChange={(e) => setLandingForm({ ...landingForm, heroBadge: e.target.value })}
                  className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Hero Title
                </label>
                <input
                  type="text"
                  value={landingForm.heroTitle}
                  onChange={(e) => setLandingForm({ ...landingForm, heroTitle: e.target.value })}
                  className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Hero Description
                </label>
                <textarea
                  rows={3}
                  value={landingForm.heroDescription}
                  onChange={(e) =>
                    setLandingForm({ ...landingForm, heroDescription: e.target.value })
                  }
                  className="w-full p-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm text-[#263044]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    Stat Value
                  </label>
                  <input
                    type="text"
                    value={landingForm.stat1Value}
                    onChange={(e) => setLandingForm({ ...landingForm, stat1Value: e.target.value })}
                    className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    Stat Label
                  </label>
                  <input
                    type="text"
                    value={landingForm.stat1Label}
                    onChange={(e) => setLandingForm({ ...landingForm, stat1Label: e.target.value })}
                    className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Hero Photo URL
                </label>
                <input
                  type="text"
                  value={landingForm.heroImage}
                  onChange={(e) => setLandingForm({ ...landingForm, heroImage: e.target.value })}
                  placeholder="https://..."
                  className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm text-[#263044]"
                />
              </div>
              <Button
                disabled={isSaving}
                onClick={() => handleSaveAboutOrContact("landing", landingForm)}
                className="rounded-xl text-sm font-semibold h-11 px-6"
              >
                {isSaving ? "Saving..." : "Save Home Hero"}
              </Button>
            </div>
          </div>
        )}

        {activeTab === "about" && (
          <div className="space-y-5 max-w-2xl">
            <div>
              <h3 className="text-lg font-bold text-[#263044]">About Information</h3>
              <p className="text-xs text-[#667085] font-medium">Public About Page Copy</p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Display Heading
                </label>
                <input
                  type="text"
                  value={aboutForm.hero_title}
                  onChange={(e) => setAboutForm({ ...aboutForm, hero_title: e.target.value })}
                  className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Tagline Sub-header
                </label>
                <input
                  type="text"
                  value={aboutForm.hero_subtitle}
                  onChange={(e) => setAboutForm({ ...aboutForm, hero_subtitle: e.target.value })}
                  className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Mission &amp; Care Statement
                </label>
                <textarea
                  rows={4}
                  value={aboutForm.mission_statement}
                  onChange={(e) =>
                    setAboutForm({ ...aboutForm, mission_statement: e.target.value })
                  }
                  className="w-full p-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm text-[#263044] leading-relaxed"
                />
              </div>

              <Button
                disabled={isSaving}
                onClick={() => handleSaveAboutOrContact("about", aboutForm)}
                className="rounded-xl text-sm font-semibold h-11 px-6"
              >
                {isSaving ? "Saving..." : "Save About Page"}
              </Button>
            </div>
          </div>
        )}

        {activeTab === "contact" && (
          <div className="space-y-5 max-w-2xl">
            <div>
              <h3 className="text-lg font-bold text-[#263044]">Contact Information</h3>
              <p className="text-xs text-[#667085] font-medium">Hotlines and hub addresses</p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Admissions Phone Line
                </label>
                <input
                  type="text"
                  value={contactForm.phone}
                  onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                  className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Official Support Email
                </label>
                <input
                  type="email"
                  value={contactForm.email}
                  onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                  className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Office Physical Address
                </label>
                <input
                  type="text"
                  value={contactForm.address}
                  onChange={(e) => setContactForm({ ...contactForm, address: e.target.value })}
                  className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Urgent Support Hotline
                </label>
                <input
                  type="text"
                  value={contactForm.emergency}
                  onChange={(e) => setContactForm({ ...contactForm, emergency: e.target.value })}
                  className="w-full h-11 px-3.5 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] font-semibold rounded-xl text-sm"
                />
              </div>

              <Button
                disabled={isSaving}
                onClick={() => handleSaveAboutOrContact("contact", contactForm)}
                className="rounded-xl text-sm font-semibold h-11 px-6"
              >
                {isSaving ? "Saving..." : "Save Contact Info"}
              </Button>
            </div>
          </div>
        )}

        {(activeTab === "services" || activeTab === "faq" || activeTab === "plans") && (
          <div className="space-y-6">
            <div className="flex flex-wrap justify-between items-center gap-3 bg-[#F7F8FA] border border-[#E6EAF0] p-4 sm:p-5 rounded-xl">
              <div>
                <h3 className="text-base font-bold text-[#263044] capitalize">
                  {activeTab} List
                </h3>
                <p className="text-xs text-[#667085] font-medium">
                  Manage items published on the public website
                </p>
              </div>
              {!isEditingList && (
                <Button
                  onClick={handleTriggerAddListItem}
                  className="rounded-xl text-xs font-semibold h-11 px-5 gap-2"
                >
                  <Plus size={15} /> Add New Item
                </Button>
              )}
            </div>

            {isEditingList ? (
              <div className="bg-[#F7F8FA] p-5 sm:p-6 rounded-2xl border border-[#E6EAF0] space-y-5 max-w-xl">
                <div className="flex justify-between items-center">
                  <span className="text-base font-bold text-[#263044]">
                    {editingIndex !== null ? "Edit Item" : "Create Item"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsEditingList(false)}
                    className="w-10 h-10 rounded-lg text-[#667085] hover:text-[#263044] flex items-center justify-center cursor-pointer"
                    aria-label="Close editor"
                  >
                    <X size={18} />
                  </button>
                </div>

                {activeTab === "services" && (
                  <div className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1">
                        Title
                      </label>
                      <input
                        type="text"
                        value={serviceItem.title}
                        onChange={(e) => setServiceItem({ ...serviceItem, title: e.target.value })}
                        className="w-full h-11 px-3.5 bg-white border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1">
                        Description
                      </label>
                      <textarea
                        rows={3}
                        value={serviceItem.desc}
                        onChange={(e) => setServiceItem({ ...serviceItem, desc: e.target.value })}
                        className="w-full p-3.5 bg-white border border-[#E6EAF0] rounded-xl text-sm text-[#263044]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1">
                        Features (comma separated)
                      </label>
                      <input
                        type="text"
                        placeholder="Meal preparation, Mobility support, Medication reminders"
                        value={serviceItem.features}
                        onChange={(e) =>
                          setServiceItem({ ...serviceItem, features: e.target.value })
                        }
                        className="w-full h-11 px-3.5 bg-white border border-[#E6EAF0] rounded-xl text-sm text-[#263044]"
                      />
                    </div>
                  </div>
                )}

                {activeTab === "faq" && (
                  <div className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1">
                        Question
                      </label>
                      <input
                        type="text"
                        value={faqItem.question}
                        onChange={(e) => setFaqItem({ ...faqItem, question: e.target.value })}
                        className="w-full h-11 px-3.5 bg-white border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1">
                        Answer
                      </label>
                      <textarea
                        rows={3}
                        value={faqItem.answer}
                        onChange={(e) => setFaqItem({ ...faqItem, answer: e.target.value })}
                        className="w-full p-3.5 bg-white border border-[#E6EAF0] rounded-xl text-sm text-[#263044]"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-semibold text-[#667085] mb-1">
                          Category
                        </label>
                        <input
                          type="text"
                          value={faqItem.category}
                          onChange={(e) => setFaqItem({ ...faqItem, category: e.target.value })}
                          className="w-full h-11 px-3.5 bg-white border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#667085] mb-1">
                          Sort Order
                        </label>
                        <input
                          type="number"
                          value={faqItem.sort_order}
                          onChange={(e) =>
                            setFaqItem({ ...faqItem, sort_order: Number(e.target.value) })
                          }
                          className="w-full h-11 px-3.5 bg-white border border-[#E6EAF0] rounded-xl text-sm font-mono font-semibold text-[#263044] tabular-nums"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === "plans" && (
                  <div className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1">
                        Plan Name
                      </label>
                      <input
                        type="text"
                        value={planItem.name}
                        onChange={(e) => setPlanItem({ ...planItem, name: e.target.value })}
                        className="w-full h-11 px-3.5 bg-white border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044]"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-semibold text-[#667085] mb-1">
                          Price Display
                        </label>
                        <input
                          type="text"
                          value={planItem.price}
                          onChange={(e) => setPlanItem({ ...planItem, price: e.target.value })}
                          className="w-full h-11 px-3.5 bg-white border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#667085] mb-1">
                          Billing Period
                        </label>
                        <input
                          type="text"
                          value={planItem.period}
                          onChange={(e) => setPlanItem({ ...planItem, period: e.target.value })}
                          className="w-full h-11 px-3.5 bg-white border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1">
                        Description
                      </label>
                      <textarea
                        rows={2}
                        value={planItem.desc}
                        onChange={(e) => setPlanItem({ ...planItem, desc: e.target.value })}
                        className="w-full p-3.5 bg-white border border-[#E6EAF0] rounded-xl text-sm text-[#263044]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1">
                        Included Features (comma separated)
                      </label>
                      <input
                        type="text"
                        placeholder="LGA Verified Caregiver, Daily RN Log Review, Emergency Support"
                        value={planItem.features}
                        onChange={(e) => setPlanItem({ ...planItem, features: e.target.value })}
                        className="w-full h-11 px-3.5 bg-white border border-[#E6EAF0] rounded-xl text-sm text-[#263044]"
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-3">
                  <Button
                    onClick={handleCommitFormToList}
                    disabled={isSaving}
                    className="flex-1 rounded-xl text-sm font-semibold h-11"
                  >
                    Save &amp; Publish Item
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setIsEditingList(false)}
                    className="rounded-xl text-sm font-semibold h-11 px-5"
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                {currentList.map((item, index) => (
                  <div
                    key={index}
                    className="border border-[#E6EAF0] rounded-xl p-5 flex flex-col justify-between bg-white"
                  >
                    <div>
                      <div className="flex justify-between items-start gap-3 mb-2">
                        <span className="text-base font-bold text-[#263044] break-words min-w-0">
                          {item.title || item.question || item.name}
                        </span>

                        <div className="flex gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleTriggerEditListItem(index)}
                            className="w-9 h-9 rounded-lg hover:bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-center text-[#212E61] cursor-pointer"
                            aria-label="Edit item"
                          >
                            <Edit size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteListItem(index)}
                            className="w-9 h-9 rounded-lg hover:bg-[#FEE2E2] border border-[#FECACA] flex items-center justify-center text-[#991B1B] cursor-pointer"
                            aria-label="Delete item"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>

                      <p className="text-sm text-[#667085] leading-relaxed mb-3 break-words">
                        {item.desc || item.answer}
                      </p>
                    </div>

                    {(item.price || item.category) && (
                      <div className="border-t border-[#E6EAF0] pt-3 mt-2 flex justify-between text-xs text-[#667085] font-semibold">
                        <span>{item.category || "Plan Rate"}</span>
                        <span className="text-[#212E61] tabular-nums">
                          {item.price
                            ? `${item.price} (${item.period})`
                            : `Order: ${item.sort_order}`}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==========================================================================
   MODULE: AUDIT LOGS TRACE VIEWER
   ========================================================================== */
function SuperAdminAuditLogsViewer() {
  const [logs, setLogs] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, "audit_logs"));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => {
          const raw = d.data();
          return {
            id: d.id,
            ...raw,
            timestampFormatted: raw.timestamp?.seconds
              ? formatWatDateTime(raw.timestamp.seconds * 1000)
              : typeof raw.timestamp === "string"
              ? formatWatDateTime(raw.timestamp)
              : "Live",
          };
        });

        list.sort((a: any, b: any) => {
          const aS = a.timestamp?.seconds || Date.parse(a.timestamp || "") / 1000 || 0;
          const bS = b.timestamp?.seconds || Date.parse(b.timestamp || "") / 1000 || 0;
          return bS - aS;
        });

        setLogs(list);
        setLoading(false);
      },
      (err) => {
        console.error("Audit tracer log failed to hook stream:", err);
        setLoading(false);
      }
    );
    return () => unsubscribe();
  }, []);

  const filteredLogs = logs.filter((l) => {
    const text = `${l.admin || ""} ${l.action || ""} ${l.details || ""}`.toLowerCase();
    return text.includes(searchTerm.toLowerCase());
  });

  return (
    <div className="space-y-6 font-sans">
      <div>
        <h2 className="text-2xl sm:text-[28px] font-bold text-[#263044] tracking-tight">
          Agency Audit Trail
        </h2>
        <p className="text-[#667085] text-sm font-medium mt-1">
          Timestamped activity record across VACS hubs and staff accounts.
        </p>
      </div>

      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E6EAF0] bg-[#F7F8FA] flex flex-col sm:flex-row justify-between sm:items-center gap-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#263044]">
            Activity Stream
          </p>
          <div className="relative max-w-xs w-full">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#667085]" size={15} />
            <input
              type="text"
              placeholder="Search audit log..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full h-11 pl-10 pr-4 bg-white border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044] outline-none focus:border-[#212E61]"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-16 text-center text-sm font-medium text-[#667085]">
            Loading audit records...
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-16 text-center text-sm font-medium text-[#667085]">
            No audit records found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6EAF0] text-[#667085] text-xs font-semibold uppercase tracking-wider bg-[#F7F8FA]">
                  <th className="p-4">Staff Member</th>
                  <th className="p-4">Action</th>
                  <th className="p-4">Details</th>
                  <th className="p-4">Hub</th>
                  <th className="p-4">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0]">
                {filteredLogs.map((log) => {
                  const isAlert =
                    log.action === "PRIVILEGE_ESCALATION" ||
                    log.action === "EMERGENCY_BROADCAST_SENT";
                  return (
                    <tr key={log.id} className="text-[#263044] text-sm hover:bg-[#F7F8FA] transition-colors">
                      <td className="p-4 font-semibold break-words">{log.admin}</td>
                      <td className="p-4">
                        <span
                          className={cn(
                            "px-2.5 py-1 text-xs font-semibold rounded-md border whitespace-nowrap",
                            isAlert
                              ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                              : "bg-[#EEF6F6] text-[#212E61] border-[#A3C7CF]"
                          )}
                        >
                          {log.action}
                        </span>
                      </td>
                      <td className="p-4 text-[#667085] leading-relaxed min-w-[220px]">
                        {log.details}
                      </td>
                      <td className="p-4 font-semibold text-xs text-[#667085]">
                        {(log.branchId || "Global").toUpperCase()}
                      </td>
                      <td className="p-4 text-xs font-mono text-[#667085] tabular-nums whitespace-nowrap">
                        {log.timestampFormatted}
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
