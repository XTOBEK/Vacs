import React, { useState, useEffect } from "react";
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
  addDoc,
  orderBy,
  setDoc,
  deleteDoc,
} from "firebase/firestore";
import {
  LayoutDashboard,
  Users,
  Calendar,
  ShieldAlert,
  FileText,
  CreditCard,
  Edit,
  Package,
  GraduationCap,
  Download,
  Heart,
  Search,
  MoreVertical,
  Plus,
  Minus,
  Lock,
  ShieldCheck,
  Trash2,
  Activity,
  Siren,
  ArrowRight,
  Award,
  ClipboardList,
} from "lucide-react";
import { CertificateGeneratorModule } from "../../components/admin/CertificateGeneratorModule";
import AppDownloadCenter from "../../components/dashboard/AppDownloadCenter";
import { CaregiverAssignment } from "../../components/CaregiverAssignment";
import { ApplicantManager } from "./ApplicantManager";
import RNSupervisorManager from "./RNSupervisorManager";
import { TemplateEditor } from "../../components/admin/TemplateEditor";
import { seedDatabase } from "../../lib/seed";
import SchedulingManager from "./SchedulingManager";
import LMSManager from "./LMSManager";
import FinancialManager from "./FinancialManager";
import CeoTodoList from "../../components/admin/CeoTodoList";
import ClientAssessmentsQueue from "../../components/admin/ClientAssessmentsQueue";
import VacsDashboardOverview from "../../components/admin/VacsDashboardOverview";
import { isUnreadPendingStatus, useVacsData } from "../../context/VacsDataContext";
import { logAudit } from "../../lib/audit";
import OnboardingModal from "../../components/care/OnboardingModal";
import { formatWatDateTime } from "../../lib/nigeriaTime";
import SecurityDeskModule from "../../components/care/SecurityDeskModule";
import CareLogsFeed from "../../components/care/CareLogsFeed";
import ProfileKycModule from "../../components/care/ProfileKycModule";
import {
  ShiftHandoverPanel,
  ShiftOversightQueue,
} from "../../components/care/ShiftTimerAndHandover";
import AcademyModule from "../../components/care/AcademyModule";
import {
  VACS_CANONICAL_BRANDING,
  sanitizeCmsAbout,
  sanitizeCmsBranding,
  sanitizeCmsContact,
} from "../../lib/cmsDefaults";

const StaffLoginRequired = ({ title, description, icon: Icon }: any) => (
  <div className="flex flex-col items-center justify-center p-20 text-center space-y-6">
    <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-300">
      <Icon size={32} />
    </div>
    <div>
      <h3 className="text-xl font-black text-slate-900 uppercase italic tracking-tighter">
        {title}
      </h3>
      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-2 max-w-xs mx-auto leading-relaxed">
        {description}
      </p>
    </div>
    <Link to="/login/coordinator">
      <Button className="rounded-full bg-[#212E61] text-white border-none px-8 font-black uppercase tracking-widest text-[10px] h-12">
        Sign In as Staff
      </Button>
    </Link>
  </div>
);

export default function AdminDashboard({ user, onLogout, isSuper: propIsSuper }: any) {
  const isSuper = propIsSuper ?? (user?.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com");
  const branchId = user?.branchId || "owerri";
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Silent Audit Trail for Admin Dashboard loaded
  useEffect(() => {
    if (user) {
      logAudit(
        user.email || "unknown_admin",
        "AUTH_SESSION_INITIALIZED",
        `Dashboard session loaded. Partition: ${branchId.toUpperCase()}. Super Admin: ${isSuper}`,
        branchId
      );
    }
  }, [user]);

  const basePath = "/admin/coordinator";
  const { clientEnrollments: sharedEnrollments } = useVacsData();
  const pendingAssessmentsCount = React.useMemo(
    () =>
      sharedEnrollments.filter(
        (e: any) =>
          (isSuper || (e.branchId || "owerri") === branchId) &&
          isUnreadPendingStatus(e.status)
      ).length,
    [sharedEnrollments, isSuper, branchId]
  );

  const menuItems = [
    { path: basePath, label: "Home", mobileLabel: "Home", icon: LayoutDashboard, keywords: "home overview dashboard summary metrics" },
    {
      path: `${basePath}/applicants`,
      label: "New Requests & Jobs",
      mobileLabel: "Requests",
      icon: ShieldAlert,
      section: "Daily Care",
      keywords: "intake careers job applications client requests onboarding",
    },
    {
      path: `${basePath}/assessments`,
      label: "Care Checklists",
      mobileLabel: "Checklists",
      icon: ClipboardList,
      section: "Daily Care",
      badgeCount: pendingAssessmentsCount,
      keywords: "assessments checklists care tier evaluation matching",
    },
    { path: `${basePath}/clients`, label: "Clients", icon: Users, section: "Daily Care", keywords: "clients active households families" },
    {
      path: `${basePath}/scheduling`,
      label: "Shifts",
      mobileLabel: "Shifts",
      icon: Calendar,
      section: "Daily Care",
      keywords: "shifts scheduling roster assign calendar",
    },
    {
      path: `${basePath}/care-log`,
      label: "Care Notes",
      mobileLabel: "Notes",
      icon: Activity,
      section: "Daily Care",
      keywords: "care log notes wellness vitals shift notes",
    },
    {
      path: `${basePath}/security`,
      label: "Safety & Alerts",
      mobileLabel: "Safety",
      icon: ShieldAlert,
      section: "Daily Care",
      keywords: "alerts emergency security desk safety incidents",
    },
    {
      path: `${basePath}/staff`,
      label: "Staff List",
      mobileLabel: "Staff",
      icon: Users,
      section: "Care Team",
      keywords: "caregivers staff roster profiles",
    },
    {
      path: `${basePath}/supervisors`,
      label: "Nurse Supervisors",
      mobileLabel: "Nurses",
      icon: ShieldCheck,
      section: "Care Team",
      keywords: "rn nurses supervisors quality safety oversight",
    },
    {
      path: `${basePath}/kyc`,
      label: "ID Checks",
      mobileLabel: "IDs",
      icon: ShieldCheck,
      section: "Care Team",
      keywords: "kyc verification id guarantors nin clearance",
    },
    {
      path: `${basePath}/certificates`,
      label: "Certificates",
      mobileLabel: "Badges",
      icon: Award,
      section: "Care Team",
      keywords: "certificates id badge awards",
    },
    {
      path: `${basePath}/academy`,
      label: "Manager Guide",
      mobileLabel: "Guide",
      icon: GraduationCap,
      section: "Care Team",
      keywords: "academy training coordinator guide exam courses",
    },
    ...(isSuper
      ? [
          {
            path: `${basePath}/lms`,
            label: "Edit Lessons",
            mobileLabel: "Edit",
            icon: GraduationCap,
            section: "Care Team",
            keywords: "cms courses modules lms training editor",
          },
        ]
      : []),
    {
      path: `${basePath}/finances`,
      label: "Payments",
      mobileLabel: "Payments",
      icon: CreditCard,
      section: "Money & Bills",
      keywords: "finances payments money billing ledger",
    },
    {
      path: `${basePath}/payroll`,
      label: "Staff Pay",
      mobileLabel: "Pay",
      icon: FileText,
      section: "Money & Bills",
      keywords: "payroll pay salaries wages caregivers",
    },
    {
      path: `${basePath}/invoicing`,
      label: "Client Bills",
      mobileLabel: "Bills",
      icon: FileText,
      section: "Money & Bills",
      keywords: "invoices bills client statements",
    },
    {
      path: `${basePath}/inventory`,
      label: "Supplies & Kits",
      mobileLabel: "Supplies",
      icon: Package,
      section: "System Settings",
      keywords: "assets kits supplies inventory equipment",
    },
    {
      path: `${basePath}/downloads`,
      label: "Phone App",
      mobileLabel: "App",
      icon: Download,
      section: "System Settings",
      keywords: "app download mobile android ios install",
    },
  ];

  return (
    <DashboardLayout user={user} onLogout={onLogout} menuItems={menuItems}>
      {!auth.currentUser && (
        <div className="bg-amber-500 text-white p-3 text-[9px] font-black uppercase tracking-[0.2em] flex items-center justify-center gap-4 animate-in fade-in slide-in-from-top duration-150">
          <ShieldAlert size={14} />
          <span>
            Working in Offline Mode: Please sign in to access live staff
            records.
          </span>
          <Link
            to="/login/coordinator"
            className="bg-white text-amber-600 px-4 py-1 rounded-full hover:bg-white/90 transition-colors"
          >
            Sign In Now
          </Link>
        </div>
      )}
      <Routes>
        <Route index element={<AdminOverview user={user} isSuper={isSuper} branchId={branchId} />} />
        <Route
          path="assessments"
          element={
            <ClientAssessmentsQueue
              roleMode={isSuper ? "SUPERADMIN" : "COORDINATOR"}
              user={user}
              branchId={branchId}
            />
          }
        />
        <Route path="downloads" element={<AppDownloadCenter role="admin" />} />
        <Route
          path="applicants"
          element={
            <ApplicantManager
              user={user}
              branchId={branchId}
              isSuper={isSuper}
              viewerRole={isSuper ? "SUPERADMIN" : "COORDINATOR"}
            />
          }
        />
        <Route path="clients" element={<ClientManager user={user} isSuper={isSuper} branchId={branchId} />} />
        <Route path="scheduling" element={<SchedulingManager />} />
        <Route
          path="care-log"
          element={<AdminCareLogView user={user} isSuper={isSuper} branchId={branchId} />}
        />
        <Route
          path="security"
          element={
            <SecurityDeskModule
              user={user}
              roleMode={isSuper ? "SUPERADMIN" : "COORDINATOR"}
              onInspectKyc={(cgId) => navigate(`${basePath}/kyc?id=${cgId}`)}
            />
          }
        />
        <Route
          path="kyc"
          element={
            <ProfileKycModule
              user={user}
              mode={isSuper ? "SUPERADMIN" : "COORDINATOR"}
              initialCaregiverId={searchParams.get("id")}
            />
          }
        />
        <Route path="finances" element={<FinancialManager isSuper={isSuper} adminEmail={user?.email || ""} branchId={branchId} />} />
        <Route
          path="payroll"
          element={
            <FinancialManager isSuper={isSuper} adminEmail={user?.email || ""} branchId={branchId} initialTab="PAYOUTS" />
          }
        />
        <Route
          path="invoicing"
          element={
            <FinancialManager isSuper={isSuper} adminEmail={user?.email || ""} branchId={branchId} initialTab="INVOICES" />
          }
        />
        <Route path="academy" element={<AcademyModule user={user} />} />
        <Route path="lms" element={isSuper ? <LMSManager /> : <Navigate to={`${basePath}/academy`} replace />} />
        <Route
          path="inventory"
          element={
            <InventoryManager user={user} branchId={branchId} isSuper={isSuper} />
          }
        />
        <Route path="supervisors" element={<RNSupervisorManager />} />
        <Route path="staff" element={<StaffManager user={user} isSuper={isSuper} branchId={branchId} />} />
        <Route path="certificates" element={<CertificateGeneratorModule viewerRole="COORDINATOR" currentUserName={user?.email || "Branch Coordinator"} />} />
        <Route path="*" element={<Navigate to={basePath} replace />} />
      </Routes>
    </DashboardLayout>
  );
}

const AdminOverview = ({ user, isSuper = false, branchId = "owerri" }: any) => {
  const { clientEnrollments: sharedEnrollments } = useVacsData();
  const [staff, setStaff] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [enrollments, setEnrollments] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [securityIncidents, setSecurityIncidents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const displayedStaff = isSuper ? staff : staff.filter((s: any) => s.branchId === branchId);
  const displayedClients = isSuper ? clients : clients.filter((c: any) => c.branchId === branchId);
  const mergedEnrollments = React.useMemo(() => {
    const byId = new Map<string, any>();
    for (const e of sharedEnrollments) if (e?.id) byId.set(e.id, e);
    for (const e of enrollments) if (e?.id) byId.set(e.id, { ...(byId.get(e.id) || {}), ...e });
    return Array.from(byId.values());
  }, [sharedEnrollments, enrollments]);
  const displayedEnrollments = isSuper
    ? mergedEnrollments
    : mergedEnrollments.filter((e: any) => (e.branchId || "owerri") === branchId);
  const displayedShifts = isSuper ? shifts : shifts.filter((s: any) => s.branchId === branchId);
  const displayedNotifications = isSuper
    ? notifications
    : notifications.filter((n: any) => n.branchId === branchId || !n.branchId);
  const displayedEmergencies = securityIncidents
    .filter((s: any) => {
      const matchesBranch = isSuper || !s.branchId || s.branchId === branchId;
      const isEmergency = s.isEmergencyNotification === true || s.category === "Emergency Notification";
      const unresolved = (s.emergencyStatus || s.status || "NEW") !== "RESOLVED";
      return matchesBranch && isEmergency && unresolved;
    })
    .sort((a: any, b: any) => Date.parse(b.createdAt || "") - Date.parse(a.createdAt || ""));

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    const unsubStaff = onSnapshot(
      collection(db, "users"),
      (snapshot) => {
        setStaff(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      (error) => {
        console.warn("Firestore access restricted:", error.message);
      }
    );

    const unsubClients = onSnapshot(
      collection(db, "clients"),
      (snapshot) => {
        setClients(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (error) => {
        console.warn("Firestore access restricted:", error.message);
        setLoading(false);
      }
    );

    const unsubEnroll = onSnapshot(
      collection(db, "client_enrollments"),
      (snapshot) => {
        setEnrollments(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );

    const unsubShifts = onSnapshot(
      collection(db, "shifts"),
      (snapshot) => {
        setShifts(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );

    const unsubNotes = onSnapshot(
      collection(db, "notifications"),
      (snapshot) => {
        const toMs = (v: any) =>
          typeof v === "string" ? Date.parse(v) || 0 : v?.seconds ? v.seconds * 1000 : 0;
        const notes = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        setNotifications(
          notes.sort((a: any, b: any) => toMs(b.createdAt) - toMs(a.createdAt)).slice(0, 10)
        );
      },
      (error) => {
        console.warn("Notification stream restricted:", error.message);
      }
    );

    const unsubIncidents = onSnapshot(
      collection(db, "security_incidents"),
      (snapshot) => {
        setSecurityIncidents(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );

    return () => {
      unsubStaff();
      unsubClients();
      unsubEnroll();
      unsubShifts();
      unsubNotes();
      unsubIncidents();
    };
  }, [user]);

  if (!user) {
    return (
      <StaffLoginRequired
        title="Overview Access Locked"
        description="Please sign in to view the latest care summary and family updates."
        icon={ShieldAlert}
      />
    );
  }

  const caregiversOnly = displayedStaff.filter((s) => s.role === "CAREGIVER");
  const pendingReviews = displayedStaff.filter((s) => s.kitStatus !== "VERIFIED").length;
  const pendingEnrollments = displayedEnrollments.filter((e) =>
    isUnreadPendingStatus(e.status)
  );
  const activeClients = displayedClients.filter((c) => (c.status || "ACTIVE") === "ACTIVE").length;
  const completedShifts = displayedShifts.filter((s) => s.status === "COMPLETED").length;
  const upcomingShifts = displayedShifts.filter(
    (s) => s.status === "SCHEDULED" || s.status === "PENDING" || s.status === "ONGOING"
  );

  const recentActivities = displayedNotifications.slice(0, 4).map((n: any, idx: number) => ({
    id: n.id || `note-${idx}`,
    text: n.title || n.message || n.msg || n.text || "Care branch activity recorded",
    time: n.createdAt ? formatWatDateTime(n.createdAt) : n.time || "Recent",
    tone: (idx % 3 === 0 ? "teal" : idx % 3 === 1 ? "navy" : "gold") as "teal" | "navy" | "gold",
  }));

  const upcomingAppointments =
    upcomingShifts.length > 0
      ? upcomingShifts.slice(0, 4).map((s: any) => ({
          id: s.id,
          timeLabel: s.startTime ? formatWatDateTime(s.startTime) : s.shiftType || "Scheduled Visit",
          detail: s.clientName || s.caregiverName || "Home Visit",
        }))
      : pendingEnrollments.slice(0, 3).map((e: any) => ({
          id: e.id,
          timeLabel: e.preferredSchedule || "Assessment Pending",
          detail: e.clientName || "Client Request",
        }));

  const workforceCounts = React.useMemo(() => {
    const counts = { "HCA I": 0, "HCA II": 0, "SCA I": 0, "SCA II": 0, RN: 0 };
    displayedStaff.forEach((u: any) => {
      const role = String(u.role || "").toUpperCase();
      if (role === "RN") {
        counts.RN += 1;
        return;
      }
      if (role !== "CAREGIVER") return;
      const rawRank = String(u.rank || "HCA I").toUpperCase().replace(/_/g, " ").trim();
      if (rawRank === "HCA II") counts["HCA II"] += 1;
      else if (rawRank === "SCA I") counts["SCA I"] += 1;
      else if (rawRank === "SCA II") counts["SCA II"] += 1;
      else counts["HCA I"] += 1;
    });
    return Object.entries(counts).map(([label, count]) => ({ label, count }));
  }, [displayedStaff]);

  const topStaffRows = React.useMemo(() => {
    return displayedStaff
      .filter((u: any) => u.role === "CAREGIVER" || u.role === "RN")
      .slice(0, 5)
      .map((u: any) => {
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
          href: `/admin/coordinator/kyc?id=${u.id}`,
        };
      });
  }, [displayedStaff]);

  const recentClientRows = React.useMemo(() => {
    if (displayedEnrollments.length > 0) {
      return displayedEnrollments.slice(0, 5).map((e: any) => {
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
          href: "/admin/coordinator/assessments",
        };
      });
    }
    return displayedClients.slice(0, 5).map((c: any) => ({
      id: c.id,
      name: c.fullName || "Client Household",
      careTier: c.tier || "Home Care Plan",
      status: (c.status === "SUSPENDED" ? "Inactive" : "Active") as "Active" | "Inactive",
      href: "/admin/coordinator/clients",
    }));
  }, [displayedEnrollments, displayedClients]);

  if (loading) {
    return (
      <div className="p-16 text-center text-sm font-semibold text-[#667085]">
        Loading VACS Operations Overview...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {displayedEmergencies.length > 0 && (
        <div className="rounded-2xl bg-[#FEF2F2] border-2 border-[#EF4444] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#991B1B] text-white flex items-center justify-center shrink-0">
              <Siren size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#991B1B]">
                Incoming Emergency Notifications ({displayedEmergencies.length} Active)
              </p>
              <p className="text-xs font-medium text-[#7F1D1D] mt-0.5 break-words">
                From {displayedEmergencies[0].reporterName || "Client / Caregiver"} ({displayedEmergencies[0].watTimestamp || "WAT"}): {displayedEmergencies[0].description}
              </p>
            </div>
          </div>
          <Link
            to="/admin/coordinator/security"
            className="inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-xl bg-[#991B1B] text-white text-xs font-semibold hover:bg-[#7F1D1D] shrink-0"
          >
            Acknowledge &amp; Resolve
            <ArrowRight size={14} />
          </Link>
        </div>
      )}

      {/* Start Here: 4-Step Common Coordinator Tasks Strip */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5">
        <div className="mb-3">
          <h2 className="text-sm font-bold text-[#212E61]">
            Start Here · Quick Daily Steps
          </h2>
          <p className="text-xs text-[#667085]">
            Follow these four steps in order, or press Ctrl+K anytime to jump to any page.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <Link
            to="/admin/coordinator/applicants"
            className="flex items-center justify-between gap-2.5 p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] transition-colors"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#212E61]">1. New Requests</p>
              <p className="text-[11px] text-[#667085] truncate">Client care &amp; job forms</p>
            </div>
            <ArrowRight size={14} className="text-[#667085] shrink-0" />
          </Link>
          <Link
            to="/admin/coordinator/assessments"
            className="flex items-center justify-between gap-2.5 p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] transition-colors"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#212E61]">2. Care Checklists</p>
              <p className="text-[11px] text-[#667085] truncate">Check needs before assigning</p>
            </div>
            {pendingEnrollments.length > 0 ? (
              <span className="px-2 py-0.5 rounded-full bg-[#212E61] text-[#CEA663] text-[11px] font-bold tabular-nums shrink-0">
                {pendingEnrollments.length}
              </span>
            ) : (
              <ArrowRight size={14} className="text-[#667085] shrink-0" />
            )}
          </Link>
          <Link
            to="/admin/coordinator/scheduling"
            className="flex items-center justify-between gap-2.5 p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] transition-colors"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#212E61]">3. Assign Shifts</p>
              <p className="text-[11px] text-[#667085] truncate">Pick caregivers &amp; times</p>
            </div>
            <ArrowRight size={14} className="text-[#667085] shrink-0" />
          </Link>
          <Link
            to="/admin/coordinator/care-log"
            className="flex items-center justify-between gap-2.5 p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] transition-colors"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#212E61]">4. Care Notes</p>
              <p className="text-[11px] text-[#667085] truncate">Read live visit check-ins</p>
            </div>
            <ArrowRight size={14} className="text-[#667085] shrink-0" />
          </Link>
        </div>
      </div>

      <VacsDashboardOverview
        title="Overview"
        subtitle={
          isSuper
            ? "Main Office View"
            : `Branch Manager · ${branchId.toUpperCase()} Hub`
        }
        clientsCount={displayedClients.length + pendingEnrollments.length}
        caregiversCount={caregiversOnly.length || displayedStaff.length}
        activeCarePlansCount={activeClients}
        upcomingBookingsCount={upcomingShifts.length + pendingEnrollments.length}
        clientSubtext={`${pendingEnrollments.length} new requests`}
        caregiverSubtext={`${pendingReviews} reviews pending`}
        plansSubtext="Active households"
        bookingsSubtext="Scheduled & pending"
        recentActivities={recentActivities}
        carePlanCounts={{
          active: activeClients,
          pending: pendingEnrollments.length,
          completed: completedShifts,
        }}
        workforceCounts={workforceCounts}
        topStaffRows={topStaffRows}
        recentClientRows={recentClientRows}
        upcomingAppointments={upcomingAppointments}
        paths={{
          clients: "/admin/coordinator/clients",
          caregivers: "/admin/coordinator/staff",
          plans: "/admin/coordinator/clients",
          bookings: "/admin/coordinator/scheduling",
          activities: "/admin/coordinator/care-log",
          planDetails: "/admin/coordinator/clients",
          addNewClient: "/admin/coordinator/applicants",
          addNewClientLabel: "New Requests & Jobs",
          scheduleCare: "/admin/coordinator/scheduling",
          scheduleCareLabel: "Assign Shifts",
          manageContent: "/admin/coordinator/care-log",
          manageContentLabel: "Read Care Notes",
          assessments: "/admin/coordinator/assessments",
        }}
      />

      {isSuper && <CeoTodoList />}
    </div>
  );
};

function CMSManager({ user }: any) {
  if (!user) {
    return (
      <StaffLoginRequired
        title="CMS Section Locked"
        description="Please sign in as an authorized user to update website content."
        icon={Edit}
      />
    );
  }

  const [activeSegment, setActiveSegment] = React.useState("branding");
  const [cmsData, setCmsData] = useState<any>({});
  const [isSaving, setIsSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [cmsFeedback, setCmsFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ type: "service" | "faq" | "plan"; index: number } | null>(null);

  // CRUD Sub-states
  const [editingItemIndex, setEditingItemIndex] = useState<number | null>(null);
  const [isAddingNew, setIsAddingNew] = useState(false);

  // Form states
  const [serviceForm, setServiceForm] = useState({
    title: "",
    desc: "",
    icon: "Users",
    features: "",
    status: true
  });

  const [faqForm, setFaqForm] = useState({
    question: "",
    answer: "",
    category: "General",
    sort_order: 0
  });

  const [planForm, setPlanForm] = useState({
    name: "",
    price: "",
    period: "",
    desc: "",
    features: "",
    popular: false,
    status: true
  });

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    const q = query(collection(db, "cms"));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const data: any = {};
        snapshot.docs.forEach((doc) => {
          data[doc.id] = doc.data();
        });
        setCmsData(data);
        setLoading(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, "cms");
        setLoading(false);
      },
    );
    return () => unsubscribe();
  }, [user]);

  const handleSave = async (segment: string, data: any) => {
    setIsSaving(true);
    setCmsFeedback(null);
    try {
      await setDoc(doc(db, "cms", segment), data, { merge: true });
      setCmsFeedback({ type: "success", text: "Website content saved." });
      setTimeout(() => setCmsFeedback(null), 4000);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `cms/${segment}`);
      setCmsFeedback({ type: "error", text: "Could not save changes. Please try again." });
    } finally {
      setIsSaving(false);
    }
  };

  if (loading)
    return (
      <div className="p-20 text-center text-xs font-semibold uppercase tracking-widest text-slate-400">
        Loading Website Content...
      </div>
    );

  // Sanitized fallbacks so legacy placeholder docs never override canonical VACS details
  const brandingData = {
    ...sanitizeCmsBranding(cmsData.branding),
    primaryColor: cmsData.branding?.primaryColor || VACS_CANONICAL_BRANDING.primaryColor,
    secondaryColor: cmsData.branding?.secondaryColor || VACS_CANONICAL_BRANDING.secondaryColor,
  };
  const aboutData = sanitizeCmsAbout(cmsData.about);

  const servicesList = cmsData.services?.list || [
    {
      title: "Senior Companion Care",
      desc: "Warm non-medical daily support for older adults, focused on friendly company, meals, and safe movement at home.",
      icon: "Users",
      features: ["Meal Reheating & Prep", "Medication Reminders", "Guided Walks", "Light Housekeeping"],
      status: true
    },
    {
      title: "Assisted Daily Living & Transfers",
      desc: "Structured non-medical daily living support for clients needing steady mobility, hygiene, and household assistance.",
      icon: "Zap",
      features: ["Safe Transfers & Standing", "Daily Wellness Logs", "Bathing & Grooming Help", "RN Quality Review"],
      status: true
    },
    {
      title: "Daily Wellness Tracking",
      desc: "Consistent non-medical tracking of Temperature, Heart Rate, Blood Pressure, Blood Sugar, and Oxygen levels guided by RN Supervisors.",
      icon: "Activity",
      features: ["Blood Sugar Logging", "BP & Pulse Checks", "Appetite & Mood Notes", "Hospital Escalation Path"],
      status: true
    },
    {
      title: "Memory & Companion Support",
      desc: "Calm, gentle HCA II and SCA caregivers trained in Mind Jog activities, daily routines, and family respite relief.",
      icon: "Shield",
      features: ["Home Safety Checks", "Mind Jog Activities", "Family Respite Support", "24-Hr Rotation Ready"],
      status: true
    }
  ];

  const faqList = cmsData.faq?.list || [
    {
      question: "What is VACS and how is it different from standard agencies?",
      answer: "Visiting Angels Caregivers Solutions (VACS) pairs trained non-medical caregivers with RN Supervisors who oversee care quality and caregiver coaching. Families receive daily care logs and clear escalation to their Personal Nurse or Preferred Hospital when needed.",
      category: "Care",
      sort_order: 1
    },
    {
      question: "What are the 5 Nigeria Service Tiers (including Tier 5 Call-In Respite)?",
      answer: "VACS offers Tiers 1 to 4 for regular monthly non-medical home care (₦100,000 to ₦240,000/month base rates across HCA I to SCA II ranks), plus Tier 5 Call-In Standby & Urgent Home Respite for solo-living clients (₦25,000/month standby retainer + 2 to 4 hour rapid 24-hour live-in dispatch at ₦10,500/day, ₦31,500 for 3 days, ₦70,000/week, or ₦140,000 for 14 days).",
      category: "Billing",
      sort_order: 2
    },
    {
      question: "Do you give injections, IV drips, or hospital treatments?",
      answer: "No. VACS is strictly a non-medical home care provider—never a hospital, clinic, or medical facility. Caregivers assist with bathing, meals, mobility, medication reminders, laundry, and daily check-ins. Urgent medical issues escalate immediately to your Personal Nurse or Preferred Hospital.",
      category: "General",
      sort_order: 3
    },
    {
      question: "How do you screen caregivers and handle 24-hour live-in rotation?",
      answer: "Every caregiver passes Nigerian KYC verification (NIN, masked BVN, WAEC/NECO/NABTEB, JAMB, bank account, and 2 verified guarantors) plus a Care Kit check. For 24-hour live-in care, VACS enforces a mandatory 7-day caregiver rotation to prevent fatigue.",
      category: "Standard",
      sort_order: 4
    }
  ];

  const plansList = cmsData.plans?.list || [
    {
      name: "Tier 1: Companionship & Errands",
      price: "₦100,000",
      period: "per month base (HCA I)",
      desc: "Warm companionship, light chores, errands, and daily household check-ins.",
      features: ["NIN & Guarantor Verified", "Weekly RN Quality Review", "Meals & Med Reminders", "Live Camera Proof Check-In"],
      popular: false,
      status: true
    },
    {
      name: "Tier 2: Assisted Daily Living & Mobility",
      price: "₦140,000",
      period: "per month base (HCA II)",
      desc: "Daytime hands-on support for bathing, safe transfers, walks, and daily wellness logs.",
      features: ["Safe Mobility & Transfers", "Daily Temp, BP & SpO2 Logs", "RN Supervisor Flag Alerts", "Structured Shift Handovers"],
      popular: true,
      status: true
    },
    {
      name: "Tier 5: Call-In Standby & Urgent Home Respite",
      price: "₦25,000",
      period: "per month standby + ₦10,500/day active care",
      desc: "Low standby retainer with 2 to 4 hr rapid 24-hr live-in dispatch & 7-day caregiver rotation.",
      features: ["HCA II / SCA I / SCA II Only", "7-Day Caregiver Rotation", "₦31.5k 3-Day / ₦70k 7-Day / ₦140k 14-Day", "Personal Nurse & Hospital Escalation"],
      popular: false,
      status: true
    }
  ];

  const contactData = sanitizeCmsContact(cmsData.contact);

  // CRUD functions
  const handleAddNewService = () => {
    setServiceForm({ title: "", desc: "", icon: "Users", features: "", status: true });
    setEditingItemIndex(null);
    setIsAddingNew(true);
  };

  const handleEditService = (index: number) => {
    const item = servicesList[index];
    setServiceForm({
      title: item.title,
      desc: item.desc,
      icon: item.icon || "Users",
      features: Array.isArray(item.features) ? item.features.join(", ") : "",
      status: item.status !== false
    });
    setEditingItemIndex(index);
    setIsAddingNew(false);
  };

  const handleDeleteService = async (index: number) => {
    const list = [...servicesList];
    list.splice(index, 1);
    setConfirmDelete(null);
    await handleSave("services", { list });
  };

  const handleSaveServiceForm = async () => {
    if (!serviceForm.title || !serviceForm.desc) {
      setCmsFeedback({ type: "error", text: "Please fill in the service title and description." });
      return;
    }
    const featuresArray = serviceForm.features
      .split(",")
      .map((f) => f.trim())
      .filter((f) => f.length > 0);

    const list = [...servicesList];
    const itemObj = {
      title: serviceForm.title,
      desc: serviceForm.desc,
      icon: serviceForm.icon,
      features: featuresArray,
      status: serviceForm.status
    };

    if (editingItemIndex !== null) {
      list[editingItemIndex] = itemObj;
    } else {
      list.push(itemObj);
    }

    await handleSave("services", { list });
    setIsAddingNew(false);
    setEditingItemIndex(null);
  };

  const handleAddNewFaq = () => {
    setFaqForm({ question: "", answer: "", category: "General", sort_order: faqList.length + 1 });
    setEditingItemIndex(null);
    setIsAddingNew(true);
  };

  const handleEditFaq = (index: number) => {
    const item = faqList[index];
    setFaqForm({
      question: item.question,
      answer: item.answer,
      category: item.category || "General",
      sort_order: Number(item.sort_order) || 0
    });
    setEditingItemIndex(index);
    setIsAddingNew(false);
  };

  const handleDeleteFaq = async (index: number) => {
    const list = [...faqList];
    list.splice(index, 1);
    setConfirmDelete(null);
    await handleSave("faq", { list });
  };

  const handleSaveFaqForm = async () => {
    if (!faqForm.question || !faqForm.answer) {
      setCmsFeedback({ type: "error", text: "Please fill in both the FAQ Question and Answer." });
      return;
    }
    const list = [...faqList];
    const itemObj = {
      question: faqForm.question,
      answer: faqForm.answer,
      category: faqForm.category,
      sort_order: Number(faqForm.sort_order) || 0
    };

    if (editingItemIndex !== null) {
      list[editingItemIndex] = itemObj;
    } else {
      list.push(itemObj);
    }

    await handleSave("faq", { list });
    setIsAddingNew(false);
    setEditingItemIndex(null);
  };

  const handleAddNewPlan = () => {
    setPlanForm({ name: "", price: "", period: "", desc: "", features: "", popular: false, status: true });
    setEditingItemIndex(null);
    setIsAddingNew(true);
  };

  const handleEditPlan = (index: number) => {
    const item = plansList[index];
    setPlanForm({
      name: item.name,
      price: item.price,
      period: item.period,
      desc: item.desc,
      features: Array.isArray(item.features) ? item.features.join(", ") : "",
      popular: item.popular === true,
      status: item.status !== false
    });
    setEditingItemIndex(index);
    setIsAddingNew(false);
  };

  const handleDeletePlan = async (index: number) => {
    const list = [...plansList];
    list.splice(index, 1);
    setConfirmDelete(null);
    await handleSave("plans", { list });
  };

  const handleSavePlanForm = async () => {
    if (!planForm.name || !planForm.price || !planForm.desc) {
      setCmsFeedback({ type: "error", text: "Please fill in the plan name, price rates, and short description." });
      return;
    }
    const featuresArray = planForm.features
      .split(",")
      .map((f) => f.trim())
      .filter((f) => f.length > 0);

    const list = [...plansList];
    const itemObj = {
      name: planForm.name,
      price: planForm.price,
      period: planForm.period,
      desc: planForm.desc,
      features: featuresArray,
      popular: planForm.popular,
      status: planForm.status
    };

    if (editingItemIndex !== null) {
      list[editingItemIndex] = itemObj;
    } else {
      list.push(itemObj);
    }

    await handleSave("plans", { list });
    setIsAddingNew(false);
    setEditingItemIndex(null);
  };

  return (
    <div className="space-y-10">
      <div className="bg-[#212E61] border border-white/10 text-white p-10 rounded-[3rem] relative overflow-hidden shadow-2xl">
        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-6">
            <span className="px-3 py-1 bg-[#CEA663] text-[#212E61] text-[10px] font-black rounded-lg uppercase tracking-[0.2em] shadow-lg shadow-[#CEA663]/20">
              VACS Website Control
            </span>
            <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#CEA663]">
              Super Admin Access
            </span>
          </div>
          <h3 className="text-5xl font-black mb-4 tracking-tighter italic uppercase underline decoration-[#CEA663]/50 decoration-8 underline-offset-8">
            Website CMS Workstation
          </h3>
          <p className="text-slate-400 text-lg max-w-lg font-medium leading-relaxed">
            Configure branding copy, about pages, care services, global plans, and help guides.
          </p>
        </div>
        <LayoutDashboard className="absolute top-1/2 right-12 -translate-y-1/2 w-48 h-48 text-white/5 -z-0 rotate-12" />
      </div>

      <div className="flex flex-col lg:flex-row gap-10">
        {/* CMS Navigation */}
        <div className="w-full lg:w-72 shrink-0 space-y-4">
          <CMSNavItem
            active={activeSegment === "branding"}
            onClick={() => { setActiveSegment("branding"); setIsAddingNew(false); setEditingItemIndex(null); }}
            label="Agency Brand Identity"
          />
          <CMSNavItem
            active={activeSegment === "about"}
            onClick={() => { setActiveSegment("about"); setIsAddingNew(false); setEditingItemIndex(null); }}
            label="About Story & Mission"
          />
          <CMSNavItem
            active={activeSegment === "services"}
            onClick={() => { setActiveSegment("services"); setIsAddingNew(false); setEditingItemIndex(null); }}
            label="Care Services Tracks"
          />
          <CMSNavItem
            active={activeSegment === "faq"}
            onClick={() => { setActiveSegment("faq"); setIsAddingNew(false); setEditingItemIndex(null); }}
            label="Help FAQ Library"
          />
          <CMSNavItem
            active={activeSegment === "care_plans"}
            onClick={() => { setActiveSegment("care_plans"); setIsAddingNew(false); setEditingItemIndex(null); }}
            label="Care Plans & Packages"
          />
          <CMSNavItem
            active={activeSegment === "contact"}
            onClick={() => { setActiveSegment("contact"); setIsAddingNew(false); setEditingItemIndex(null); }}
            label="Contact Office Details"
          />
          <CMSNavItem
            active={activeSegment === "templates"}
            onClick={() => { setActiveSegment("templates"); setIsAddingNew(false); setEditingItemIndex(null); }}
            label="Communication Templates"
          />
        </div>

        {/* Editor Panes */}
        <div className="flex-1 bg-white border border-slate-200 rounded-[3rem] p-10 shadow-sm min-h-[600px] relative">
          {cmsFeedback && (
            <div
              className={cn(
                "mb-6 p-4 rounded-2xl border text-xs font-bold",
                cmsFeedback.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                  : "bg-rose-50 border-rose-200 text-rose-700"
              )}
            >
              {cmsFeedback.text}
            </div>
          )}
          
          {/* SEGMENT 1: BRANDING */}
          {activeSegment === "branding" && (
            <div className="space-y-12 h-full flex flex-col">
              <div className="grid md:grid-cols-2 gap-10">
                <div className="space-y-8">
                  <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 italic">
                    Identity Settings
                  </h4>
                  <CMSField
                    label="Agency Name"
                    defaultValue={brandingData.name}
                    onChange={(val: string) =>
                      (cmsData.branding = { ...brandingData, ...cmsData.branding, name: val })
                    }
                  />
                  <CMSField
                    label="Our Care Promise"
                    defaultValue={brandingData.tagline}
                    onChange={(val: string) =>
                      (cmsData.branding = { ...brandingData, ...cmsData.branding, tagline: val })
                    }
                  />
                  <div className="grid grid-cols-2 gap-4">
                    <CMSField
                      label="Primary Color (HEX)"
                      defaultValue={brandingData.primaryColor}
                      onChange={(val: string) =>
                        (cmsData.branding = {
                          ...brandingData,
                          ...cmsData.branding,
                          primaryColor: val,
                        })
                      }
                    />
                    <CMSField
                      label="Secondary Color (HEX)"
                      defaultValue={brandingData.secondaryColor}
                      onChange={(val: string) =>
                        (cmsData.branding = {
                          ...brandingData,
                          ...cmsData.branding,
                          secondaryColor: val,
                        })
                      }
                    />
                  </div>
                </div>
                <div className="space-y-6">
                  <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 italic">
                    Agency Logo
                  </h4>
                  <div className="p-8 border-2 border-dashed border-slate-100 bg-slate-50 rounded-[2rem] text-center group cursor-pointer hover:border-blue-500 transition-colors duration-150">
                    <div className="flex items-center justify-center gap-2 mb-6">
                      {cmsData.branding?.logoUrl ? (
                        <img
                          src={cmsData.branding.logoUrl}
                          className="h-10 object-contain"
                          alt="Logo"
                        />
                      ) : (
                        <>
                          <Heart
                            className="text-blue-600"
                            size={40}
                            fill="currentColor"
                          />
                          <span className="text-2xl font-black tracking-tighter text-slate-900 italic uppercase">
                            VACS
                          </span>
                        </>
                      )}
                    </div>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-6">
                      Current Logo (Link)
                    </p>
                    <CMSField
                      label="Logo Link"
                      defaultValue={cmsData.branding?.logoUrl || ""}
                      onChange={(val: string) =>
                        (cmsData.branding = {
                          ...cmsData.branding,
                          logoUrl: val,
                        })
                      }
                    />
                  </div>
                </div>
              </div>
              <div className="mt-auto pt-10 border-t border-slate-100 flex justify-end gap-5">
                <Button
                  disabled={isSaving}
                  onClick={() => handleSave("branding", cmsData.branding)}
                  className="h-14 px-12 rounded-full text-[11px] font-black uppercase tracking-widest bg-blue-600 border-none shadow-2xl shadow-blue-500/20"
                >
                  {isSaving ? "Saving..." : "Save Brand Settings"}
                </Button>
              </div>
            </div>
          )}

          {/* SEGMENT 2: ABOUT STORY & MISSION */}
          {activeSegment === "about" && (
            <div className="space-y-12">
              <div className="grid md:grid-cols-2 gap-10">
                <CMSField
                  label="Hero Large Headline"
                  defaultValue={aboutData.title}
                  onChange={(val: string) => (aboutData.title = val)}
                />
                <CMSField
                  label="Hero Small Tagline Badge"
                  defaultValue={aboutData.tagline}
                  onChange={(val: string) => (aboutData.tagline = val)}
                />
                <div className="md:col-span-2">
                  <CMSField
                    type="textarea"
                    label="Core Story Description"
                    defaultValue={aboutData.description}
                    onChange={(val: string) => (aboutData.description = val)}
                  />
                </div>
                <CMSField
                  label="Our Mission Statement headline"
                  defaultValue={aboutData.missionText}
                  onChange={(val: string) => (aboutData.missionText = val)}
                />
                <CMSField
                  label="RN Review / Care Integrity Paragraph"
                  defaultValue={aboutData.integrityText}
                  onChange={(val: string) => (aboutData.integrityText = val)}
                />
                <div className="md:col-span-2">
                  <CMSField
                    label="Banner Photo Link (URL)"
                    defaultValue={aboutData.bannerUrl}
                    onChange={(val: string) => (aboutData.bannerUrl = val)}
                  />
                </div>
              </div>
              <div className="flex justify-end pt-10 border-t border-slate-100">
                <Button
                  disabled={isSaving}
                  onClick={() => handleSave("about", aboutData)}
                  className="h-14 px-12 rounded-full text-[11px] font-black uppercase tracking-widest bg-blue-600 border-none animate-none"
                >
                  {isSaving ? "Saving..." : "Save About Settings"}
                </Button>
              </div>
            </div>
          )}

          {/* SEGMENT 3: SERVICES */}
          {activeSegment === "services" && (
            <div className="space-y-8">
              {!isAddingNew && editingItemIndex === null ? (
                // List services
                <div className="space-y-6">
                  <div className="flex justify-between items-center pb-4 border-b border-slate-150">
                    <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">Active Care Services</h3>
                    <Button onClick={handleAddNewService} className="h-11 px-6 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-600 border-none flex items-center gap-2">
                      <Plus size={14} /> Add Service Module
                    </Button>
                  </div>
                  
                  <div className="grid md:grid-cols-2 gap-6">
                    {servicesList.map((item: any, idx: number) => (
                      <div key={idx} className="p-6 rounded-3xl border border-slate-150 bg-slate-50 relative flex flex-col justify-between">
                        <div>
                          <div className="flex justify-between items-start mb-2">
                            <span className="text-[9px] font-mono bg-blue-100 text-blue-800 px-2 py-1 rounded uppercase font-black">{item.icon || "Users"}</span>
                            <span className={`text-[9px] px-2 py-1 rounded font-black uppercase ${item.status !== false ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>
                              {item.status !== false ? "Active" : "Hidden"}
                            </span>
                          </div>
                          <h4 className="text-base font-black text-slate-800 italic uppercase mb-2">{item.title}</h4>
                          <p className="text-xs text-slate-500 font-medium line-clamp-2">{item.desc}</p>
                        </div>
                        <div className="flex gap-3 justify-end pt-6 items-center">
                          <button onClick={() => handleEditService(idx)} className="text-[10px] font-black uppercase tracking-wider text-blue-600 hover:text-blue-800">Edit</button>
                          {confirmDelete?.type === "service" && confirmDelete.index === idx ? (
                            <>
                              <button onClick={() => handleDeleteService(idx)} className="text-[10px] font-black uppercase tracking-wider text-white bg-red-600 px-2.5 py-1 rounded-md">Confirm Delete</button>
                              <button onClick={() => setConfirmDelete(null)} className="text-[10px] font-black uppercase tracking-wider text-slate-500">Cancel</button>
                            </>
                          ) : (
                            <button onClick={() => setConfirmDelete({ type: "service", index: idx })} className="text-[10px] font-black uppercase tracking-wider text-red-600 hover:text-red-800">Delete</button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                // Form service
                <div className="space-y-8">
                  <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                    <h3 className="text-sm font-black text-slate-800 italic uppercase">{editingItemIndex !== null ? "Edit Service Block" : "Add Service Block"}</h3>
                    <button onClick={() => { setIsAddingNew(false); setEditingItemIndex(null); }} className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">Cancel</button>
                  </div>
                  
                  <div className="grid md:grid-cols-2 gap-8">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Service Title</label>
                      <input 
                        value={serviceForm.title}
                        onChange={(e) => setServiceForm({ ...serviceForm, title: e.target.value })}
                        className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium text-slate-700 focus:bg-white focus:ring-2 focus:ring-blue-600 outline-none" 
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Lucide Symbol Icon</label>
                      <select 
                        value={serviceForm.icon}
                        onChange={(e) => setServiceForm({ ...serviceForm, icon: e.target.value })}
                        className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium text-slate-700 focus:bg-white focus:ring-2 focus:ring-blue-600 outline-none"
                      >
                        <option value="Users">Companion Partners (Users)</option>
                        <option value="Zap">Recovery Assist (Zap)</option>
                        <option value="Activity">Physiological (Activity)</option>
                        <option value="Shield">Safety Guard (Shield)</option>
                        <option value="Stethoscope">RN Supervision (Stethoscope)</option>
                        <option value="Heart">Caregivers Heart (Heart)</option>
                        <option value="Clock">Time Shift (Clock)</option>
                      </select>
                    </div>

                    <div className="md:col-span-2 space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Quick Service Description</label>
                      <textarea 
                        value={serviceForm.desc}
                        onChange={(e) => setServiceForm({ ...serviceForm, desc: e.target.value })}
                        className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium text-slate-700 min-h-[100px] focus:bg-white focus:ring-2 focus:ring-blue-600 outline-none"
                      />
                    </div>

                    <div className="md:col-span-2 space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Core Features Bullet points (comma-separated)</label>
                      <input 
                        value={serviceForm.features}
                        onChange={(e) => setServiceForm({ ...serviceForm, features: e.target.value })}
                        placeholder="e.g. Vital Monitoring, BP Tracking, Progress Auditing"
                        className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium text-slate-700 focus:bg-white focus:ring-2 focus:ring-blue-600 outline-none" 
                      />
                    </div>

                    <div className="flex items-center gap-3 pt-4">
                      <input 
                        type="checkbox"
                        id="status"
                        checked={serviceForm.status}
                        onChange={(e) => setServiceForm({ ...serviceForm, status: e.target.checked })}
                        className="w-5 h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <label htmlFor="status" className="text-[11px] font-black text-slate-600 uppercase tracking-wider cursor-pointer">Service active and visible</label>
                    </div>
                  </div>

                  <div className="flex justify-end gap-4 pt-8 border-t border-slate-100">
                    <button onClick={() => { setIsAddingNew(false); setEditingItemIndex(null); }} className="h-14 px-8 rounded-full text-[10px] font-bold uppercase tracking-wider text-slate-400">Cancel</button>
                    <Button onClick={handleSaveServiceForm} className="h-14 px-12 rounded-full text-[11px] font-black uppercase tracking-widest bg-blue-600 border-none">Save Service</Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SEGMENT 4: FAQ LIBRARY */}
          {activeSegment === "faq" && (
            <div className="space-y-8">
              {!isAddingNew && editingItemIndex === null ? (
                // FAQ List Overview
                <div className="space-y-6">
                  <div className="flex justify-between items-center pb-4 border-b border-slate-150">
                    <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">Care &amp; Service FAQ Library</h3>
                    <Button onClick={handleAddNewFaq} className="h-11 px-6 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-600 border-none flex items-center gap-2">
                      <Plus size={14} /> Add Question FAQ
                    </Button>
                  </div>
                  
                  <div className="space-y-4">
                    {faqList.map((item: any, idx: number) => (
                      <div key={idx} className="p-6 rounded-3xl border border-slate-150 bg-slate-50 relative flex justify-between items-center gap-8">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            <span className="text-[8px] font-mono bg-blue-100 text-blue-800 px-2 py-0.5 rounded uppercase font-black">{item.category || "General"}</span>
                            <span className="text-[8px] font-mono bg-slate-200 text-slate-700 px-2 py-0.5 rounded font-black">Weight: {item.sort_order || 0}</span>
                          </div>
                          <h4 className="text-sm font-black text-slate-800">{item.question}</h4>
                        </div>
                        <div className="flex gap-3 shrink-0 items-center">
                          <button onClick={() => handleEditFaq(idx)} className="text-[10px] font-black uppercase tracking-wider text-blue-600 hover:text-blue-800">Edit</button>
                          {confirmDelete?.type === "faq" && confirmDelete.index === idx ? (
                            <>
                              <button onClick={() => handleDeleteFaq(idx)} className="text-[10px] font-black uppercase tracking-wider text-white bg-red-600 px-2.5 py-1 rounded-md">Confirm Delete</button>
                              <button onClick={() => setConfirmDelete(null)} className="text-[10px] font-black uppercase tracking-wider text-slate-500">Cancel</button>
                            </>
                          ) : (
                            <button onClick={() => setConfirmDelete({ type: "faq", index: idx })} className="text-[10px] font-black uppercase tracking-wider text-red-600 hover:text-red-800">Delete</button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                // FAQ Form
                <div className="space-y-8">
                  <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                    <h3 className="text-sm font-black text-slate-800 italic uppercase">{editingItemIndex !== null ? "Edit FAQ Element" : "Add FAQ Element"}</h3>
                    <button onClick={() => { setIsAddingNew(false); setEditingItemIndex(null); }} className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">Cancel</button>
                  </div>
                  
                  <div className="grid md:grid-cols-2 gap-8">
                    <div className="md:col-span-2 space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Question Title</label>
                      <input 
                        value={faqForm.question}
                        onChange={(e) => setFaqForm({ ...faqForm, question: e.target.value })}
                        className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium text-slate-700 focus:bg-white focus:ring-2 focus:ring-blue-600 outline-none" 
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Category Group</label>
                      <select 
                        value={faqForm.category}
                        onChange={(e) => setFaqForm({ ...faqForm, category: e.target.value })}
                        className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium text-slate-700 focus:bg-white focus:ring-2 focus:ring-blue-600 outline-none"
                      >
                        <option value="General">General</option>
                        <option value="Medical">Medical Oversight</option>
                        <option value="Billing">Billing Fees</option>
                        <option value="Standard">Caregivers Support</option>
                      </select>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Sorting Weight</label>
                      <input 
                        type="number"
                        value={faqForm.sort_order}
                        onChange={(e) => setFaqForm({ ...faqForm, sort_order: Number(e.target.value) })}
                        className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium text-slate-700 focus:bg-white focus:ring-2 focus:ring-blue-600 outline-none" 
                      />
                    </div>

                    <div className="md:col-span-2 space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">FAQ Answer Output</label>
                      <textarea 
                        value={faqForm.answer}
                        onChange={(e) => setFaqForm({ ...faqForm, answer: e.target.value })}
                        className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium text-slate-700 min-h-[140px] focus:bg-white focus:ring-2 focus:ring-blue-600 outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-4 pt-8 border-t border-slate-100">
                    <button onClick={() => { setIsAddingNew(false); setEditingItemIndex(null); }} className="h-14 px-8 rounded-full text-[10px] font-bold uppercase tracking-wider text-slate-400">Cancel</button>
                    <Button onClick={handleSaveFaqForm} className="h-14 px-12 rounded-full text-[11px] font-black uppercase tracking-widest bg-blue-600 border-none">Save FAQ</Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SEGMENT 5: CARE PLANS */}
          {activeSegment === "care_plans" && (
            <div className="space-y-8">
              {!isAddingNew && editingItemIndex === null ? (
                // Care Tiers List
                <div className="space-y-6">
                  <div className="flex justify-between items-center pb-4 border-b border-slate-150">
                    <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">Care Tiers & Tiers Plans</h3>
                    <Button onClick={handleAddNewPlan} className="h-11 px-6 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-600 border-none flex items-center gap-2">
                      <Plus size={14} /> Add Care Package
                    </Button>
                  </div>
                  
                  <div className="grid md:grid-cols-2 gap-6">
                    {plansList.map((item: any, idx: number) => (
                      <div key={idx} className="p-6 rounded-2xl border border-slate-150 bg-slate-50 relative flex flex-col justify-between">
                        <div>
                          <div className="flex justify-between items-start mb-2">
                            <span className="text-[9px] font-mono bg-blue-100 text-blue-800 px-2 py-1 rounded font-black uppercase">{item.price} / {item.period || "session"}</span>
                            <div className="flex gap-2">
                              {item.popular === true && (
                                <span className="text-[8px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded uppercase font-black">Popular</span>
                              )}
                              <span className={`text-[8px] px-1.5 py-0.5 rounded font-black uppercase ${item.status !== false ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>
                                {item.status !== false ? "Active" : "Hidden"}
                              </span>
                            </div>
                          </div>
                          <h4 className="text-sm font-black text-slate-800 italic uppercase mb-2">{item.name}</h4>
                          <p className="text-xs text-slate-500 font-medium line-clamp-2">{item.desc}</p>
                        </div>
                        <div className="flex gap-3 justify-end pt-6 items-center">
                          <button onClick={() => handleEditPlan(idx)} className="text-[10px] font-black uppercase tracking-wider text-blue-600 hover:text-blue-800">Edit</button>
                          {confirmDelete?.type === "plan" && confirmDelete.index === idx ? (
                            <>
                              <button onClick={() => handleDeletePlan(idx)} className="text-[10px] font-black uppercase tracking-wider text-white bg-red-600 px-2.5 py-1 rounded-md">Confirm Delete</button>
                              <button onClick={() => setConfirmDelete(null)} className="text-[10px] font-black uppercase tracking-wider text-slate-500">Cancel</button>
                            </>
                          ) : (
                            <button onClick={() => setConfirmDelete({ type: "plan", index: idx })} className="text-[10px] font-black uppercase tracking-wider text-red-600 hover:text-red-800">Delete</button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                // Care Tier Form
                <div className="space-y-8">
                  <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                    <h3 className="text-sm font-black text-slate-800 italic uppercase">{editingItemIndex !== null ? "Edit Care Plan Package" : "Create Care Plan Package"}</h3>
                    <button onClick={() => { setIsAddingNew(false); setEditingItemIndex(null); }} className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">Cancel</button>
                  </div>
                  
                  <div className="grid md:grid-cols-2 gap-8">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Plan Name</label>
                      <input 
                        value={planForm.name}
                        onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
                        className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium text-slate-700 focus:bg-white focus:ring-2 focus:ring-blue-600 outline-none" 
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Price Rate</label>
                        <input 
                          value={planForm.price}
                          placeholder="e.g. ₦140,000"
                          onChange={(e) => setPlanForm({ ...planForm, price: e.target.value })}
                          className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium text-slate-700 focus:bg-white focus:ring-2 focus:ring-blue-600 outline-none" 
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Rate Period</label>
                        <input 
                          value={planForm.period}
                          placeholder="e.g. per month"
                          onChange={(e) => setPlanForm({ ...planForm, period: e.target.value })}
                          className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium text-slate-700 focus:bg-white focus:ring-2 focus:ring-blue-600 outline-none" 
                        />
                      </div>
                    </div>

                    <div className="md:col-span-2 space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Target Description</label>
                      <textarea 
                        value={planForm.desc}
                        onChange={(e) => setPlanForm({ ...planForm, desc: e.target.value })}
                        className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium text-slate-700 min-h-[90px] focus:bg-white focus:ring-2 focus:ring-blue-600 outline-none"
                      />
                    </div>

                    <div className="md:col-span-2 space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Plan Features (comma-separated)</label>
                      <input 
                        value={planForm.features}
                        onChange={(e) => setPlanForm({ ...planForm, features: e.target.value })}
                        placeholder="e.g. Advanced Academy Graduate, Daily RN Audit, Vital Sign Monitoring"
                        className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium text-slate-700 focus:bg-white focus:ring-2 focus:ring-blue-600 outline-none" 
                      />
                    </div>

                    <div className="flex items-center gap-6 pt-4">
                      <div className="flex items-center gap-3">
                        <input 
                          type="checkbox"
                          id="popular"
                          checked={planForm.popular}
                          onChange={(e) => setPlanForm({ ...planForm, popular: e.target.checked })}
                          className="w-5 h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                        <label htmlFor="popular" className="text-[11px] font-black text-slate-600 uppercase tracking-wider cursor-pointer">Popular recommended badge</label>
                      </div>

                      <div className="flex items-center gap-3">
                        <input 
                          type="checkbox"
                          id="plan_status"
                          checked={planForm.status}
                          onChange={(e) => setPlanForm({ ...planForm, status: e.target.checked })}
                          className="w-5 h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                        <label htmlFor="plan_status" className="text-[11px] font-black text-slate-600 uppercase tracking-wider cursor-pointer">Plan package active and visible</label>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end gap-4 pt-8 border-t border-slate-100">
                    <button onClick={() => { setIsAddingNew(false); setEditingItemIndex(null); }} className="h-14 px-8 rounded-full text-[10px] font-bold uppercase tracking-wider text-slate-400">Cancel</button>
                    <Button onClick={handleSavePlanForm} className="h-14 px-12 rounded-full text-[11px] font-black uppercase tracking-widest bg-blue-600 border-none">Save Care Plan</Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SEGMENT 6: CONTACT OFFICE DETAILS */}
          {activeSegment === "contact" && (
            <div className="space-y-12">
              <div className="grid md:grid-cols-2 gap-10">
                <CMSField
                  label="Primary Contact Phone"
                  defaultValue={contactData.phone}
                  onChange={(val: string) => (contactData.phone = val)}
                />
                <CMSField
                  label="General Admissions Email Address"
                  defaultValue={contactData.email}
                  onChange={(val: string) => (contactData.email = val)}
                />
                <CMSField
                  label="Physical Office Address String"
                  defaultValue={contactData.address}
                  onChange={(val: string) => (contactData.address = val)}
                />
                <CMSField
                  label="24/7 Support Hotline Line"
                  defaultValue={contactData.emergency}
                  onChange={(val: string) => (contactData.emergency = val)}
                />
                <div className="md:col-span-2">
                  <CMSField
                    label="Google Maps Embed Location Path (URL)"
                    defaultValue={contactData.mapsUrl}
                    onChange={(val: string) => (contactData.mapsUrl = val)}
                  />
                </div>
              </div>
              <div className="flex justify-end pt-10 border-t border-slate-100">
                <Button
                  disabled={isSaving}
                  onClick={() => handleSave("contact", contactData)}
                  className="h-14 px-12 rounded-full text-[11px] font-black uppercase tracking-widest bg-blue-600 border-none"
                >
                  {isSaving ? "Saving..." : "Save Contact Info"}
                </Button>
              </div>
            </div>
          )}

          {activeSegment === "templates" && <TemplateEditor />}
        </div>
      </div>
    </div>
  );
}

function CMSNavItem({ active, onClick, label }: any) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full text-left p-6 rounded-2xl border transition-colors duration-150 flex items-center justify-between group",
        active
          ? "bg-white border-blue-200 shadow-lg shadow-blue-500/5 text-blue-600 z-10"
          : "bg-transparent border-transparent text-slate-400 hover:text-slate-600 hover:bg-slate-100/50",
      )}
    >
      <span className="text-[11px] font-black uppercase tracking-widest italic">
        {label}
      </span>
      {active ? (
        <ChevronRight size={18} />
      ) : (
        <div className="w-1 h-1 bg-slate-200 rounded-full group-hover:bg-slate-400"></div>
      )}
    </button>
  );
}

function ChevronRight({ size = 20, className = "" }: any) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

function StaffManager({ user, isSuper = false, branchId = "owerri" }: any) {
  const [staff, setStaff] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [newStaffEmail, setNewStaffEmail] = useState("");
  const [newStaffName, setNewStaffName] = useState("");
  const [staffMsg, setStaffMsg] = useState<string | null>(null);
  const [editingOnboarding, setEditingOnboarding] = useState<any | null>(null);

  if (!user) {
    return (
      <StaffLoginRequired
        title="Staff List Locked"
        description="Please sign in to view and manage your caregivers."
        icon={Users}
      />
    );
  }

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    const q = query(collection(db, "users"));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const staffList = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));
        setStaff(staffList);
        setLoading(false);
      },
      (error) => {
        console.warn("Staff list error:", error.message);
        setLoading(false);
      },
    );

    return () => unsubscribe();
  }, [user]);

  const branchStaff = isSuper ? staff : staff.filter((s: any) => s.branchId === branchId);
  const displayedStaff = branchStaff.filter((s: any) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (s.fullName || s.full_name || "").toLowerCase().includes(q) ||
      (s.email || "").toLowerCase().includes(q) ||
      (s.id || "").toLowerCase().includes(q)
    );
  });

  const handleAddStaff = async (e?: React.FormEvent) => {
    if (!isSuper) return;
    if (e) e.preventDefault();
    if (!newStaffEmail.trim()) {
      setShowAddForm(true);
      return;
    }
    try {
      const newDocRef = doc(collection(db, "users"));
      await setDoc(newDocRef, {
        uid: newDocRef.id,
        email: newStaffEmail.trim().toLowerCase(),
        fullName: newStaffName.trim() || "New Caregiver",
        role: "CAREGIVER",
        verificationStatus: "PENDING",
        kitStatus: "MISSING",
        status: "active",
        branchId: branchId || "owerri",
        createdAt: new Date().toISOString(),
      });
      logAudit(user?.email || "unknown", "STAFF_RECORD_CREATED", `Created caregiver profile for ${newStaffEmail} in branch: ${branchId.toUpperCase()}`, branchId);
      setNewStaffEmail("");
      setNewStaffName("");
      setShowAddForm(false);
      setStaffMsg("Caregiver added to directory.");
      setTimeout(() => setStaffMsg(null), 4000);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, "users");
    }
  };

  const handleDeactivateStaff = async (staffId: string) => {
    if (!isSuper) return;
    try {
      await updateDoc(doc(db, "users", staffId), {
        verificationStatus: "BLOCKED",
      });
      logAudit(user?.email || "unknown", "STAFF_RECORD_DEACTIVATED", `Deactivated caregiver ${staffId}`, branchId);
      setStaffMsg("Caregiver deactivated.");
      setTimeout(() => setStaffMsg(null), 4000);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${staffId}`);
    }
  };

  const handleAssignSupervisor = async (
    staffId: string,
    supervisorId: string,
  ) => {
    try {
      await updateDoc(doc(db, "users", staffId), { supervisorId });
      setStaffMsg("Supervisor assigned successfully.");
      setTimeout(() => setStaffMsg(null), 4000);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${staffId}`);
    }
  };

  const handleUpdateVerificationStatus = async (
    staffId: string,
    verificationStatus: string,
  ) => {
    if (!isSuper) return;
    try {
      await updateDoc(doc(db, "users", staffId), { verificationStatus });
      setStaffMsg("Verification status updated.");
      setTimeout(() => setStaffMsg(null), 4000);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${staffId}`);
    }
  };

  const handleAdjustStrikes = async (
    staffId: string,
    currentStrikes: number,
    amount: number,
  ) => {
    if (!isSuper) return;
    const newStrikes = Math.max(0, currentStrikes + amount);
    try {
      const updateData: any = { compliance_strikes: newStrikes };
      if (newStrikes >= 3) {
        updateData.verificationStatus = "BLOCKED";
        updateData.status = "locked_pending_review";
      }
      await updateDoc(doc(db, "users", staffId), updateData);
      setStaffMsg(`Quality notices adjusted to ${newStrikes}.`);
      setTimeout(() => setStaffMsg(null), 4000);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${staffId}`);
    }
  };

  const handleTerminateUser = async (staffId: string) => {
    if (!isSuper) return;
    try {
      await updateDoc(doc(db, "users", staffId), {
        verificationStatus: "TERMINATED",
        status: "permanently_terminated",
        terminatedAt: new Date(),
      });
      setStaffMsg("User status updated to TERMINATED.");
      setTimeout(() => setStaffMsg(null), 4000);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${staffId}`);
    }
  };

  const handleDeleteStaff = async (staffId: string) => {
    if (!isSuper) return;
    try {
      const { deleteDoc } = await import("firebase/firestore");
      await deleteDoc(doc(db, "users", staffId));
      setStaffMsg("User record removed from registry.");
      setTimeout(() => setStaffMsg(null), 4000);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${staffId}`);
    }
  };

  const rns = staff.filter((s) => s.role === "RN");

  return (
    <div className="space-y-6">
      {!auth.currentUser && (
        <div className="p-4 bg-slate-100 rounded-2xl border border-slate-200 text-slate-500 text-[10px] font-black uppercase tracking-widest flex items-center gap-3">
          <ShieldAlert size={14} />
          Note: Staff data hidden for privacy security. Sign in with Staff ID to
          unlock repository.
        </div>
      )}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-xl font-black text-slate-900 italic uppercase italic tracking-tighter">
            Caregiver Directory
          </h3>
          <p className="text-slate-500 text-[10px] font-black uppercase tracking-widest mt-1">
            Verification and Performance Records
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              size={14}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search caregiver name or ID..."
              className="pl-10 pr-4 h-10 bg-white border border-slate-200 rounded-full text-[10px] font-black uppercase tracking-widest w-64 focus:ring-2 focus:ring-[#CEA663] outline-none transition-colors duration-150"
            />
          </div>
          {isSuper && (
            <Button
              onClick={() => setShowAddForm(!showAddForm)}
              className="h-10 text-xs font-black uppercase tracking-widest rounded-full shadow-lg shadow-[#CEA663]/10 bg-[#CEA663] text-[#212E61] hover:bg-[#B88F4D] border-none"
            >
              Register New Caregiver
            </Button>
          )}
        </div>
      </div>

      {staffMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
          {staffMsg}
        </div>
      )}

      {isSuper && showAddForm && (
        <form onSubmit={handleAddStaff} className="p-6 bg-white border border-slate-200 rounded-3xl grid md:grid-cols-3 gap-4 items-end">
          <div className="space-y-1">
            <label className="text-[9px] font-black uppercase text-slate-400">Full Name</label>
            <input type="text" required value={newStaffName} onChange={(e) => setNewStaffName(e.target.value)} placeholder="Adaobi Nwachukwu" className="w-full h-11 px-4 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold" />
          </div>
          <div className="space-y-1">
            <label className="text-[9px] font-black uppercase text-slate-400">Email</label>
            <input type="email" required value={newStaffEmail} onChange={(e) => setNewStaffEmail(e.target.value)} placeholder="caregiver@vacs.test" className="w-full h-11 px-4 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold" />
          </div>
          <div className="flex gap-2">
            <Button type="submit" className="h-11 px-6 rounded-xl bg-[#212E61] text-white border-none text-[10px] font-black uppercase">Save Caregiver</Button>
            <Button type="button" variant="outline" onClick={() => setShowAddForm(false)} className="h-11 px-4 rounded-xl text-[10px]">Cancel</Button>
          </div>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-[2rem] overflow-hidden shadow-sm">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50 border-b border-slate-100 uppercase text-[10px] font-black tracking-widest text-slate-400">
            <tr>
              <th className="px-2 py-4 md:px-6 md:py-5">Name</th>
              <th className="px-2 py-4 md:px-6 md:py-5 hidden sm:table-cell">
                Role
              </th>
              <th className="px-2 py-4 md:px-6 md:py-5 hidden md:table-cell">
                Status
              </th>
              <th className="px-2 py-4 md:px-6 md:py-5 hidden md:table-cell">
                Kit Check
              </th>
              <th className="px-2 py-4 md:px-6 md:py-5 hidden md:table-cell">
                Supervised By
              </th>
              <th className="px-2 py-4 md:px-6 md:py-5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              Array(3)
                .fill(0)
                .map((_, i) => (
                  <tr key={i}>
                    <td
                      colSpan={5}
                      className="px-6 py-8 h-10 bg-slate-100/50"
                    ></td>
                  </tr>
                ))
            ) : displayedStaff.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-6 py-20 text-center text-[10px] font-black uppercase tracking-widest text-slate-400 opacity-50 italic"
                >
                  No caregivers registered yet.
                </td>
              </tr>
            ) : (
              displayedStaff.map((agent) => (
                <StaffRow
                  key={agent.id}
                  agent={agent}
                  rns={rns}
                  isSuper={isSuper}
                  onAssignSupervisor={handleAssignSupervisor}
                  onUpdateStatus={handleUpdateVerificationStatus}
                  onDeactivate={handleDeactivateStaff}
                  onDelete={handleDeleteStaff}
                  onEditOnboarding={() => setEditingOnboarding(agent)}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      {editingOnboarding && (
        <OnboardingModal
          caregiver={editingOnboarding}
          editorUser={user}
          editorRole={isSuper ? "SUPERADMIN" : "COORDINATOR"}
          onClose={() => setEditingOnboarding(null)}
          onSaved={(msg) => {
            setStaffMsg(msg);
            setTimeout(() => setStaffMsg(null), 4000);
          }}
        />
      )}

      {/* Care Quality Monitoring */}
      <div className="mt-12 bg-white border border-slate-200 rounded-[3rem] overflow-hidden shadow-2xl relative">
        <div className="p-10 border-b border-slate-100 bg-slate-900 text-white flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-6">
            <div className="w-14 h-14 bg-[#CEA663] rounded-2xl flex items-center justify-center text-[#212E61] shadow-xl">
              <ShieldAlert size={28} />
            </div>
            <div>
              <h3 className="text-2xl font-black tracking-tighter uppercase italic">
                Care Quality Monitoring
              </h3>
              <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest mt-1">
                Live Updates on Services Provided
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">
              System Status:
            </span>
            <div className="w-2 h-2 bg-emerald-500 rounded-full"></div>
            <span className="text-[9px] font-black uppercase tracking-widest text-emerald-500">
              Monitoring Active
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 text-[10px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100">
              <tr>
                <th className="px-10 py-6">Caregiver</th>
                <th className="px-10 py-6 text-center">Caution Flags</th>
                <th className="px-10 py-6">Status</th>
                <th className="px-10 py-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {displayedStaff
                .filter(
                  (s) =>
                    (s.compliance_strikes || 0) > 0 ||
                    s.status === "locked_pending_review",
                )
                .map((agent) => (
                  <tr
                    key={agent.id}
                    className="hover:bg-slate-50 transition-colors"
                  >
                    <td className="px-10 py-8">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 font-black italic">
                          {agent.fullName?.[0] || agent.full_name?.[0]}
                        </div>
                        <div>
                          <p className="text-base font-black text-slate-900 tracking-tight uppercase italic">
                            {agent.fullName || agent.full_name}
                          </p>
                          <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">
                            {agent.role}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-10 py-8 text-center">
                      <div className="flex items-center justify-center gap-2">
                        {[1, 2, 3].map((i) => (
                          <div
                            key={i}
                            className={cn(
                              "w-3 h-3 rounded-full",
                              i <= (agent.compliance_strikes || 0)
                                ? "bg-rose-500 shadow-lg shadow-rose-500/20"
                                : "bg-slate-200",
                            )}
                          ></div>
                        ))}
                        <span className="text-xs font-black text-slate-900 ml-2">
                          {agent.compliance_strikes || 0} / 3 Flags
                        </span>
                      </div>
                    </td>
                    <td className="px-10 py-8">
                      <span
                        className={cn(
                          "px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border",
                          agent.status === "locked_pending_review"
                            ? "bg-rose-50 border-rose-200 text-rose-600"
                            : "bg-blue-50 border-blue-200 text-blue-600",
                        )}
                      >
                        {agent.status === "locked_pending_review"
                          ? "Review Needed"
                          : "Active"}
                      </span>
                    </td>
                    <td className="px-10 py-8 text-right">
                      {isSuper ? (
                        <div className="flex items-center justify-end gap-3">
                          <Button
                            onClick={() =>
                              handleAdjustStrikes(
                                agent.id,
                                agent.compliance_strikes || 0,
                                1,
                              )
                            }
                            variant="outline"
                            size="sm"
                            className="h-9 px-4 rounded-xl text-[9px] font-black uppercase tracking-widest border-rose-200 text-rose-600 hover:bg-rose-50 gap-2"
                          >
                            Flag Issue
                          </Button>
                          <Button
                            onClick={() =>
                              handleAdjustStrikes(
                                agent.id,
                                agent.compliance_strikes || 0,
                                -1,
                              )
                            }
                            variant="outline"
                            size="sm"
                            className="h-9 px-4 rounded-xl text-[9px] font-black uppercase tracking-widest border-slate-200 text-slate-600 hover:bg-slate-50 gap-2"
                          >
                            Clear Flag
                          </Button>
                          <Button
                            onClick={() => handleTerminateUser(agent.id)}
                            variant="outline"
                            size="sm"
                            className="h-9 px-4 rounded-xl text-[9px] font-black uppercase tracking-widest border-slate-200 text-slate-800 hover:bg-slate-50 gap-2"
                          >
                            Lock Node
                          </Button>
                          <Button
                            onClick={() => handleDeleteStaff(agent.id)}
                            variant="outline"
                            size="sm"
                            className="h-9 px-4 rounded-xl text-[9px] font-black uppercase tracking-widest bg-rose-600 text-white border-none hover:bg-rose-700 gap-2"
                          >
                            Purge Access
                          </Button>
                        </div>
                      ) : (
                        <span className="inline-flex items-center px-3 py-1 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold uppercase tracking-wider">
                          Super Admin Only
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              {displayedStaff.filter(
                (s) =>
                  (s.compliance_strikes || 0) > 0 ||
                  s.status === "locked_pending_review",
              ).length === 0 && (
                <tr>
                  <td colSpan={4} className="px-10 py-20 text-center">
                    <ShieldCheck
                      size={48}
                      className="mx-auto text-slate-100 mb-4"
                    />
                    <p className="text-[10px] font-black text-slate-300 uppercase tracking-widest italic">
                      All caregivers are following our standard care practices.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StaffRow({
  agent,
  rns,
  isSuper = false,
  onAssignSupervisor,
  onUpdateStatus,
  onDeactivate,
  onDelete,
  onEditOnboarding,
}: any) {
  const fullName = agent.fullName || agent.full_name || "Unknown Agent";
  const initials = fullName
    .split(" ")
    .map((n: string) => n[0])
    .join("");

  return (
    <tr className="hover:bg-slate-50 transition-colors group">
      <td className="px-2 py-4 md:px-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 group-hover:bg-blue-100 group-hover:text-blue-700 font-bold text-[11px] font-serif italic transition-colors">
            {initials}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-black text-slate-800 tracking-tight uppercase italic">
              {fullName}
            </p>
            <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest truncate">
              {agent.email}
            </p>
          </div>
        </div>
      </td>
      <td className="px-2 py-4 md:px-6 hidden sm:table-cell">
        <span className="px-2.5 py-1 bg-slate-100 text-slate-600 text-[9px] font-black rounded-lg border border-slate-200 uppercase tracking-widest">
          {agent.role}
        </span>
      </td>
      <td className="px-2 py-4 md:px-6 hidden md:table-cell">
        {isSuper ? (
          <select
            className={cn(
              "p-2 text-[9px] font-black uppercase tracking-widest rounded-lg border",
              agent.verificationStatus === "VERIFIED"
                ? "bg-emerald-50 border-emerald-100 text-emerald-600"
                : agent.verificationStatus === "BLOCKED"
                  ? "bg-red-50 border-red-100 text-red-600"
                  : "bg-slate-50 border-slate-200 text-slate-400",
            )}
            defaultValue={agent.verificationStatus || "PENDING"}
            onChange={(e) => onUpdateStatus(agent.id, e.target.value)}
          >
            <option value="DRAFT">Draft</option>
            <option value="PENDING">Pending</option>
            <option value="VERIFIED">Verified</option>
            <option value="REJECTED">Rejected</option>
            <option value="BLOCKED">Blocked</option>
          </select>
        ) : (
          <span
            className={cn(
              "inline-flex px-2.5 py-1 text-[9px] font-black uppercase tracking-widest rounded-lg border",
              agent.verificationStatus === "VERIFIED"
                ? "bg-emerald-50 border-emerald-100 text-emerald-600"
                : agent.verificationStatus === "BLOCKED"
                  ? "bg-red-50 border-red-100 text-red-600"
                  : "bg-slate-50 border-slate-200 text-slate-500",
            )}
          >
            {agent.verificationStatus || "PENDING"}
          </span>
        )}
      </td>
      <td className="px-2 py-4 md:px-6 hidden md:table-cell">
        <div
          className={cn(
            "inline-flex items-center gap-2 text-[9px] font-black uppercase tracking-widest",
            agent.kitStatus === "VERIFIED"
              ? "text-emerald-600"
              : "text-amber-500",
          )}
        >
          <div
            className={cn(
              "w-1.5 h-1.5 rounded-full",
              agent.kitStatus === "VERIFIED"
                ? "bg-emerald-600"
                : "bg-amber-500",
            )}
          ></div>
          {agent.kitStatus || "MISSING"}
        </div>
      </td>
      <td className="px-2 py-4 md:px-6 hidden md:table-cell">
        {agent.role !== "RN" && agent.role !== "ADMIN" ? (
          <select
            className="p-2 text-[9px] bg-slate-50 rounded-lg border border-slate-200"
            defaultValue={agent.supervisorId || ""}
            onChange={(e) => onAssignSupervisor(agent.id, e.target.value)}
          >
            <option value="">Select RN Supervisor</option>
            {rns.map((rn: any) => (
              <option key={rn.id} value={rn.id}>
                {rn.fullName || rn.full_name}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-[9px] font-bold text-slate-400 uppercase">
            N/A
          </span>
        )}
      </td>
      <td className="px-2 py-4 md:px-6 text-right">
        <div className="flex items-center justify-end gap-2 text-right">
          <Button
            variant="ghost"
            size="sm"
            onClick={onEditOnboarding}
            title={isSuper ? "Edit Onboarding & Guarantors" : "Edit Branch Dispatch"}
            className="h-8 w-8 p-0 rounded-lg hover:bg-white hover:text-blue-600"
          >
            <Edit size={14} />
          </Button>
          {isSuper && (
            <>
              <Button
                onClick={() => onDeactivate(agent.id)}
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0 rounded-lg hover:bg-white hover:text-amber-600"
                title="Deactivate Agent"
              >
                <ShieldAlert size={14} />
              </Button>
              <Button
                onClick={() => onDelete(agent.id)}
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0 rounded-lg hover:bg-white hover:text-red-600 text-rose-500"
                title="Purge Record"
              >
                <Trash2 size={14} />
              </Button>
            </>
          )}
        </div>
      </td>
    </tr>
  );
}
function RuleInfo({ rule, desc }: any) {
  return (
    <div className="p-8 bg-white/5 border border-white/10 rounded-[2rem] hover:bg-white/10 transition-colors group">
      <p className="text-[10px] font-black text-[#CEA663] uppercase tracking-[0.2em] mb-4 group-hover:text-[#CEA663]/80 transition-colors">
        {rule}
      </p>
      <p className="text-[11px] text-slate-300 font-bold leading-relaxed uppercase tracking-wide opacity-80">
        {desc}
      </p>
    </div>
  );
}

function AssetCard({
  title,
  items,
  assignedTo,
  managedBy,
  visibility,
  status,
  isRN = false,
}: any) {
  return (
    <div
      className={cn(
        "p-8 rounded-[2.5rem] border shadow-sm relative overflow-hidden",
        isRN ? "bg-slate-900 text-white" : "bg-white border-slate-200",
      )}
    >
      <div className="relative z-10">
        <h4 className="font-black text-lg uppercase tracking-tight italic mb-6">
          {title}
        </h4>
        <ul className="space-y-3 mb-8">
          {items.map((item: string, i: number) => (
            <li
              key={i}
              className="flex items-center gap-3 text-xs font-medium opacity-80"
            >
              <div className="w-1.5 h-1.5 rounded-full bg-blue-500"></div>
              {item}
            </li>
          ))}
        </ul>
        <div className="space-y-2 text-[10px] font-black uppercase tracking-widest opacity-60">
          <p>Assigned: {assignedTo}</p>
          <p>Managed: {managedBy}</p>
          <p>Visibility: {visibility}</p>
          <p className="pt-4 font-mono">{status}</p>
        </div>
      </div>
    </div>
  );
}

function StatCard({ title, value, trend, color, isCritical }: any) {
  return (
    <div
      className={cn(
        "bg-white p-5 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden transition-colors duration-150 hover:border-slate-300",
        isCritical && "border-l-4 border-l-red-500",
      )}
    >
      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">
        {title}
      </p>
      <div className="flex items-end justify-between">
        <h4
          className={cn(
            "text-3xl font-black tracking-tight",
            isCritical ? "text-red-600" : "text-slate-900",
          )}
        >
          {value}
        </h4>
        <span
          className={cn(
            "text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-tighter",
            trend.includes("+")
              ? "bg-emerald-50 text-emerald-600"
              : "bg-slate-50 text-slate-400",
          )}
        >
          {trend}
        </span>
      </div>
    </div>
  );
}

function CMSField({ label, defaultValue, type = "text", onChange }: any) {
  return (
    <div className="space-y-2">
      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">
        {label}
      </label>
      {type === "textarea" ? (
        <textarea
          className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-blue-600 focus:bg-white outline-none min-h-[120px] text-sm font-medium text-slate-700 transition-colors duration-150"
          defaultValue={defaultValue}
          onChange={(e) => onChange?.(e.target.value)}
        />
      ) : (
        <input
          className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-blue-600 focus:bg-white outline-none text-sm font-medium text-slate-700 transition-colors duration-150"
          defaultValue={defaultValue}
          onChange={(e) => onChange?.(e.target.value)}
        />
      )}
    </div>
  );
}

export function ClientManager({ user, isSuper = false, branchId = "owerri" }: any) {
  const [activeTab, setActiveTab] = React.useState("registry");
  const [clients, setClients] = useState<any[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  if (!user) {
    return (
      <StaffLoginRequired
        title="Client Records Locked"
        description="Privacy Protection: Please sign in to your staff account to view client records."
        icon={ShieldAlert}
      />
    );
  }

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    let unsubClients: () => void = () => {};
    let unsubStaff: () => void = () => {};

    // --- Clients ---
    const qClients = query(collection(db, "clients"));
    unsubClients = onSnapshot(
      qClients,
      (snapshot) => {
        setClients(
          snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })),
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, "clients");
      },
    );

    // --- Staff ---
    const qStaff = query(collection(db, "users"));
    unsubStaff = onSnapshot(
      qStaff,
      (snapshot) => {
        setStaff(snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })));
        setLoading(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, "users");
        setLoading(false);
      },
    );

    return () => {
      unsubClients();
      unsubStaff();
    };
  }, [user]);

  const filteredClients = isSuper ? clients : clients.filter((c: any) => c.branchId === branchId);

  if (loading) return <div>Loading...</div>;

  return (
    <div className="space-y-10">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-black text-slate-900 tracking-tighter italic uppercase">
            Client Engagement Console
          </h2>
          <p className="text-slate-400 text-xs font-bold uppercase tracking-widest mt-1">
            Managed Service Agreements &amp; Retainer Controls
          </p>
        </div>
        <div className="flex gap-4">
          <button
            onClick={() => setActiveTab("registry")}
            className={cn(
              "px-8 py-3 rounded-full text-[10px] font-black uppercase tracking-widest transition-colors duration-150",
              activeTab === "registry"
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-400 hover:bg-slate-200",
            )}
          >
            Client Registry
          </button>
          <button
            onClick={() => setActiveTab("legal")}
            className={cn(
              "px-8 py-3 rounded-full text-[10px] font-black uppercase tracking-widest transition-colors duration-150",
              activeTab === "legal"
                ? "bg-red-600 text-white"
                : "bg-slate-100 text-slate-400 hover:bg-slate-200",
            )}
          >
            Legal & Penalties
          </button>
        </div>
      </div>

      {activeTab === "registry" ? (
        <div className="grid lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            {loading ? (
              <div className="p-20 text-center text-slate-400 text-xs font-semibold uppercase tracking-widest">
                Scanning Registry...
              </div>
            ) : filteredClients.length === 0 ? (
              <div className="p-20 bg-white border border-slate-200 rounded-[3rem] text-center text-slate-400 text-[10px] font-black uppercase tracking-widest italic">
                Node Registry Empty
              </div>
            ) : (
              filteredClients.map((client, i) => (
                <div
                  key={i}
                  className="bg-white border border-slate-200 rounded-[2.5rem] p-8 shadow-sm group hover:border-blue-500 transition-colors duration-150"
                >
                  <div className="flex items-center justify-between mb-8">
                    <div className="flex items-center gap-6">
                      <div
                        className={cn(
                          "w-12 h-12 rounded-[1.2rem] flex items-center justify-center text-white",
                          client.status === "HOSPITALIZED"
                            ? "bg-amber-500"
                            : "bg-blue-600",
                        )}
                      >
                        <ShieldAlert size={24} />
                      </div>
                      <div>
                        <h4 className="text-xl font-black text-slate-900 tracking-tight uppercase italic">
                          {client.fullName || client.name}
                        </h4>
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">
                          {client.id} • {client.tier}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">
                        Pulse Status
                      </p>
                      <span
                        className={cn(
                          "px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest",
                          client.status === "HOSPITALIZED"
                            ? "bg-amber-50 text-amber-600 border border-amber-100"
                            : "bg-emerald-50 text-emerald-600 border border-emerald-100",
                        )}
                      >
                        {client.status}
                      </span>
                    </div>
                  </div>

                  <div className="grid md:grid-cols-2 gap-8 items-end">
                    <div className="space-y-3">
                      <div className="flex justify-between text-[10px] font-black uppercase tracking-widest">
                        <span className="text-slate-400">
                          Care Engagement Stability
                        </span>
                        <span
                          className={
                            (client.health || 0) < 20
                              ? "text-red-500"
                              : "text-emerald-500"
                          }
                        >
                          {client.health || 100}%
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={cn(
                            "h-full rounded-full transition-[width] duration-150",
                            (client.health || 0) < 20
                              ? "bg-red-500"
                              : "bg-emerald-500",
                          )}
                          style={{ width: `${client.health || 100}%` }}
                        ></div>
                      </div>
                    </div>
                    <div className="flex gap-3 justify-end">
                      <CaregiverAssignment
                        client={{ uid: client.id, ...client }}
                        staffList={staff}
                      />
                      <Button
                        variant="outline"
                        className="h-10 px-6 rounded-xl text-[9px] font-black uppercase tracking-widest border-slate-200"
                        onClick={async () => {
                          await logAudit(
                            user?.email || "unknown",
                            "CLIENT_LOGS_VIEWED",
                            `Examined care history logs for client: ${client.fullName || client.name} (${client.id})`,
                            branchId
                          );
                          setActiveTab("legal");
                        }}
                      >
                        View Logs
                      </Button>
                      {client.status === "HOSPITALIZED" && (
                        <Button
                          onClick={async () => {
                            await updateDoc(doc(db, "clients", client.id), {
                              pulseClauseActive: true,
                              retentionRate: 0.25,
                              updatedAt: new Date().toISOString()
                            });
                            await logAudit(user?.email || "unknown", "PULSE_CLAUSE_ACTIVATED", `Activated 25% Pulse retention pause for ${client.fullName || client.id}`, branchId);
                          }}
                          className="h-10 px-6 rounded-xl text-[9px] font-black uppercase tracking-widest bg-amber-600 border-none hover:bg-amber-700 shadow-lg shadow-amber-500/10"
                        >
                          {client.pulseClauseActive ? "Pulse Pause Active" : "Activate Pulse Clause"}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-8">
            <div className="bg-slate-900 rounded-[3rem] p-10 text-white relative overflow-hidden shadow-2xl">
              <h3 className="text-xl font-black italic uppercase tracking-tight mb-4 relative z-10">
                Pulse Clause Trigger
              </h3>
              <p className="text-slate-400 text-xs font-medium leading-relaxed mb-8 relative z-10">
                When a client is hospitalized, the system pauses billing and
                triggers a 25% Retention Fee payment to the caregiver to prevent
                attrition.
              </p>
              <div className="p-6 bg-white/5 rounded-2xl border border-white/10 relative z-10">
                <div className="flex justify-between items-center mb-4">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                    Automated Billing Logic
                  </span>
                  <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]"></div>
                </div>
                <div className="space-y-4">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">Staff Retention Fee</span>
                    <span className="font-bold">25% (Paid)</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">Client Credit Refund</span>
                    <span className="font-bold">75% (Saved)</span>
                  </div>
                </div>
              </div>
              <ShieldAlert
                size={140}
                className="absolute -bottom-10 -left-10 text-white/5 -z-0"
              />
            </div>

            <div className="bg-white border border-slate-200 rounded-[3rem] p-8 shadow-sm">
              <h3 className="text-sm font-black italic uppercase tracking-tight mb-6">
                Zone 3 Logistics Panel
              </h3>
              <div className="space-y-4">
                {[1].map((i) => (
                  <div
                    key={i}
                    className="p-6 bg-slate-50 rounded-2xl border border-slate-100"
                  >
                    <p className="text-[10px] font-black text-rose-600 uppercase tracking-widest mb-2">
                      Manual Review Required
                    </p>
                    <p className="font-bold text-slate-800 text-sm mb-4">
                      Inter-state Transport Request (Ogun Node)
                    </p>
                    <div className="grid grid-cols-2 gap-4">
                      <Button
                        onClick={() => logAudit(user?.email || "admin", "LOGISTICS_FEE_APPROVED", "Approved Zone 3 inter-state transport fee.", branchId)}
                        className="h-9 px-0 rounded-xl text-[9px] font-black uppercase bg-slate-900 border-none"
                      >
                        Approve Fee
                      </Button>
                      <Button
                        onClick={() => logAudit(user?.email || "admin", "LOGISTICS_FEE_REJECTED", "Rejected Zone 3 inter-state transport fee.", branchId)}
                        variant="outline"
                        className="h-9 px-0 rounded-xl text-[9px] font-black uppercase border-slate-200 text-slate-500"
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="max-w-4xl mx-auto space-y-8">
          <div className="bg-red-50 border border-red-100 rounded-[3rem] p-12 text-center relative overflow-hidden">
            <div className="relative z-10">
              <ShieldAlert size={64} className="text-red-500 mx-auto mb-8" />
              <h2 className="text-4xl font-black text-slate-900 tracking-tighter uppercase italic mb-4">
                Poaching Protection Gate
              </h2>
              <p className="text-slate-500 text-sm font-medium leading-relaxed max-w-xl mx-auto mb-10">
                The VACS Service Agreement strictly prohibits private engagement
                of field staff. Breach of contract triggers the Succession Fee
                protocol.
              </p>
              <div className="flex flex-col md:flex-row items-center justify-center gap-6">
                <div className="bg-white px-8 py-4 rounded-2xl border border-red-200 shadow-xl shadow-red-500/5">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">
                    Legal Succession Fee
                  </p>
                  <p className="text-3xl font-black text-red-600 tracking-tighter">
                    ₦500,000.00
                  </p>
                </div>
                <div className="bg-white px-8 py-4 rounded-2xl border border-red-200 shadow-xl shadow-red-500/5">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">
                    Penalty Trigger
                  </p>
                  <p className="text-3xl font-black text-slate-900 tracking-tighter italic">
                    LEDGER_FREEZE
                  </p>
                </div>
              </div>
            </div>
            <CreditCard
              size={300}
              className="absolute -bottom-20 -right-20 text-red-500/5 -z-0"
            />
          </div>

          <div className="bg-white border border-slate-200 rounded-[3rem] p-12 shadow-sm">
            <h3 className="text-xl font-black text-slate-900 uppercase italic tracking-tight mb-8 underline decoration-blue-500 decoration-4 underline-offset-8">
              Active Legal Disputes
            </h3>
            <div className="space-y-6">
              {[1].map((i) => (
                <div
                  key={i}
                  className="flex items-center justify-between p-8 bg-slate-50 rounded-3xl border border-slate-100 group hover:border-red-500 transition-colors duration-150"
                >
                  <div className="flex items-center gap-6">
                    <div className="w-14 h-14 bg-red-600 rounded-2xl flex items-center justify-center text-white shadow-xl shadow-red-600/20">
                      <ShieldAlert size={24} />
                    </div>
                    <div>
                      <h4 className="text-lg font-black text-slate-900 tracking-tight uppercase italic">
                        Dispute #2026-L44
                      </h4>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">
                        Client: Mr. Benson • Private Hire Flag
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-6">
                    <div className="text-right">
                      <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">
                        Status
                      </p>
                      <p className="text-xs font-black text-red-600 uppercase tracking-tighter">
                        Wallet Locked
                      </p>
                    </div>
                    <Button
                      onClick={() => logAudit(user?.email || "admin", "LEGAL_DISPATCH_SENT", "Dispatched compliance notice for Dispute #2026-L44.", branchId)}
                      className="h-12 px-8 rounded-xl bg-slate-900 border-none text-[10px] uppercase font-black tracking-widest shadow-xl"
                    >
                      Legal Dispatch
                    </Button>
                  </div>
                </div>
              ))}
              <div className="p-12 text-center text-slate-300 font-black uppercase tracking-[0.4em] text-[10px] mt-10">
                No further protocol breaches detected.
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AcademyManager({ user }: any) {
  if (!user) {
    return (
      <StaffLoginRequired
        title="Academy Locked"
        description="Academy Access Restricted: Training records are only available to signed-in staff members."
        icon={GraduationCap}
      />
    );
  }
  return (
    <div className="space-y-12">
      <div className="bg-blue-600 rounded-[3rem] p-12 text-white relative overflow-hidden shadow-2xl flex flex-col md:flex-row items-center justify-between gap-10">
        <div className="relative z-10 max-w-xl">
          <div className="flex items-center gap-3 mb-6">
            <span className="px-3 py-1 bg-white/20 text-[10px] font-black rounded-lg uppercase tracking-widest">
              LMS Control Center
            </span>
            <div className="w-1.5 h-1.5 bg-emerald-400 rounded-full"></div>
          </div>
          <h2 className="text-6xl font-black tracking-tighter italic uppercase mb-4">
            VACS Academy Node
          </h2>
          <p className="text-blue-100 text-lg font-medium leading-relaxed opacity-80">
            Manage certification locking, medical kit audits, and the 6-month
            loyalty threshold for Global SCA status.
          </p>
        </div>
        <GraduationCap
          size={240}
          className="text-white/10 absolute -bottom-10 -right-10 -z-0"
        />
        <div className="bg-white text-slate-900 p-8 rounded-[2.5rem] min-w-[280px] shadow-2xl relative z-10">
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">
            Active Trainees
          </p>
          <h4 className="text-5xl font-black tracking-tighter italic mb-6">
            142
          </h4>
          <Button className="w-full h-12 rounded-xl bg-blue-600 border-none text-white text-[10px] font-black uppercase tracking-widest shadow-xl shadow-blue-500/20 hover:bg-blue-700">
            Deploy New Module
          </Button>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8">
          <h3 className="text-xl font-black text-slate-900 uppercase italic tracking-tight underline decoration-blue-500 decoration-4 underline-offset-8">
            Track Certification Locking
          </h3>
          {[
            {
              track: "Track 1: HCA Foundational",
              lockType: "Medical Kit Verification",
              status: "82% Compliant",
              isGlobal: false,
            },
            {
              track: "Track 2: HCA II & Live-In Care",
              lockType: "RN Care Log Sign-Off",
              status: "44% Pending Audit",
              isGlobal: false,
            },
            {
              track: "Track 3: Global SCA (Senior Care Assistant)",
              lockType: "6-Month Tenure + Kit",
              status: "Restricted Access",
              isGlobal: true,
            },
          ].map((track, i) => (
            <div
              key={i}
              className="bg-white border border-slate-200 rounded-[2.5rem] p-8 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6 group hover:border-blue-500 transition-colors duration-150"
            >
              <div className="flex items-center gap-6">
                <div
                  className={cn(
                    "w-14 h-14 rounded-2xl flex items-center justify-center text-white",
                    track.isGlobal ? "bg-slate-900" : "bg-blue-500",
                  )}
                >
                  <ShieldAlert size={28} />
                </div>
                <div>
                  <h4 className="text-lg font-black text-slate-900 tracking-tight uppercase italic">
                    {track.track}
                  </h4>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">
                    Digital Lock: {track.lockType}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-6">
                <div className="text-right">
                  <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">
                    Ecosystem Status
                  </p>
                  <p className="text-xs font-black text-blue-600 uppercase tracking-tighter">
                    {track.status}
                  </p>
                </div>
                <ChevronRight
                  size={24}
                  className="text-slate-200 group-hover:text-blue-500 transition-colors"
                />
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-8">
          <div className="bg-slate-50 border border-slate-200 rounded-[3rem] p-10 shadow-inner">
            <h3 className="text-sm font-black italic uppercase tracking-tight mb-8">
              Asset & Buyout Logic
            </h3>
            <div className="space-y-8">
              <div className="space-y-4">
                <h4 className="text-[9px] font-black text-slate-400 uppercase tracking-widest">
                  Tenure Protection
                </h4>
                <p className="text-xs font-medium text-slate-600 leading-relaxed">
                  Certificates are hidden until Staff reach **180 days** of
                  service or pay the **Buyout/Release Fee**.
                </p>
                <Button
                  variant="outline"
                  className="w-full h-10 rounded-xl text-[9px] font-black border-slate-200 uppercase tracking-widest"
                >
                  Configure Fees
                </Button>
              </div>
              <div className="h-px bg-slate-200"></div>
              <div className="space-y-4">
                <h4 className="text-[9px] font-black text-slate-400 uppercase tracking-widest">
                  Gate Verification
                </h4>
                <p className="text-xs font-medium text-slate-600 leading-relaxed">
                  RN-Manual Sign-Off required for <strong className="font-semibold">Live-In &amp; SCA Rank</strong>{" "}
                  elevation.
                </p>
                <Button className="w-full h-12 rounded-xl bg-slate-950 text-white border-none text-[9px] font-black uppercase tracking-widest shadow-xl">
                  RN Audit Queue
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function FranchiseOverview() {
  const [branches, setBranches] = useState<any[]>([]);
  useEffect(() => {
    const unsub = onSnapshot(collection(db, "users"), (snap) => {
      const counts: Record<string, { staff: number; verified: number }> = {};
      snap.docs.forEach(d => {
        const u: any = d.data();
        const b = (u.branchId || "owerri").toLowerCase();
        if (!counts[b]) counts[b] = { staff: 0, verified: 0 };
        counts[b].staff += 1;
        if (u.verificationStatus === "VERIFIED") counts[b].verified += 1;
      });
      setBranches(Object.entries(counts).map(([name, info]) => ({ name, ...info })));
    });
    return unsub;
  }, []);

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-3xl font-black text-slate-900 uppercase italic tracking-tighter">Branch & Franchise Network</h2>
        <p className="text-xs text-slate-400 font-bold uppercase tracking-widest mt-1">Regional operational metrics across active branches</p>
      </div>
      <div className="grid md:grid-cols-3 gap-6">
        {branches.map(b => (
          <div key={b.name} className="bg-white p-8 rounded-[2rem] border border-slate-200 shadow-sm space-y-2">
            <p className="text-[10px] font-black uppercase tracking-widest text-blue-600">{b.name} branch</p>
            <p className="text-3xl font-black text-slate-900">{b.staff} Staff</p>
            <p className="text-xs text-slate-500">{b.verified} verified members</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function InventoryManager({ user, branchId = "owerri", isSuper = false }: any) {
  const [assets, setAssets] = useState<any[]>([]);
  const [staffList, setStaffList] = useState<any[]>([]);
  const [showProvisionForm, setShowProvisionForm] = useState(false);
  const [assetTitle, setAssetTitle] = useState("");
  const [assetItems, setAssetItems] = useState("BP Monitor, Gait Belt, Stethoscope");
  const [assetAssignee, setAssetAssignee] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!user) {
    return (
      <StaffLoginRequired
        title="Inventory Locked"
        description="Inventory Access Locked: Please sign in to manage equipment and caregiver care kits."
        icon={Package}
      />
    );
  }

  useEffect(() => {
    const unsubAssets = onSnapshot(collection(db, "assets"), (snap) => {
      setAssets(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (err) => console.warn("Assets listener:", err.message));

    const unsubUsers = onSnapshot(collection(db, "users"), (snap) => {
      setStaffList(snap.docs.map(d => ({ id: d.id, ...d.data() })).filter((u: any) => u.role === "CAREGIVER" || u.role === "RN"));
    }, (err) => console.warn("Inventory users listener:", err.message));

    return () => {
      unsubAssets();
      unsubUsers();
    };
  }, []);

  const scopedStaff = isSuper ? staffList : staffList.filter(s => (s.branchId || "owerri") === branchId);
  const unverifiedStaff = scopedStaff.filter(s => s.kitStatus !== "VERIFIED");
  const verifiedRate = scopedStaff.length > 0 ? Math.round(((scopedStaff.length - unverifiedStaff.length) / scopedStaff.length) * 100) : 100;

  const handleProvisionAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetTitle.trim()) return;
    try {
      await addDoc(collection(db, "assets"), {
        title: assetTitle.trim(),
        items: assetItems.split(",").map(s => s.trim()).filter(Boolean),
        assignedTo: assetAssignee || "Branch Pool",
        managedBy: "Supervising RN",
        visibility: "Staff Profile",
        status: "DEPLOYED",
        branchId,
        createdAt: new Date().toISOString()
      });
      setAssetTitle("");
      setAssetAssignee("");
      setShowProvisionForm(false);
      setFeedback("Equipment kit provisioned.");
      setTimeout(() => setFeedback(null), 4000);
    } catch (err) {
      console.error(err);
    }
  };

  const handleVerifyStaffKit = async (staffId: string) => {
    if (!isSuper) return;
    try {
      await updateDoc(doc(db, "users", staffId), {
        kitStatus: "VERIFIED",
        kitVerifiedAt: new Date().toISOString()
      });
      setFeedback("Staff kit verified.");
      setTimeout(() => setFeedback(null), 4000);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-12">
      <div className="flex flex-col lg:flex-row items-center justify-between gap-10">
        <div>
          <h2 className="text-4xl lg:text-5xl font-black text-slate-900 tracking-tighter italic uppercase">
            Asset & Kit Registry
          </h2>
          <p className="text-slate-400 text-xs font-bold uppercase tracking-widest mt-1">
            Care Kits &amp; Home Monitoring Equipment Ledger
          </p>
        </div>
        <div className="flex gap-4">
          <div className="p-6 bg-white border border-slate-200 rounded-[2rem] shadow-sm flex items-center gap-6">
            <div>
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">
                Kit Verification Rate
              </p>
              <p className="text-2xl font-black text-slate-900 tracking-tighter">
                {verifiedRate}%
              </p>
            </div>
            <div className="w-12 h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-blue-600 transition-[width] duration-150" style={{ width: `${verifiedRate}%` }}></div>
            </div>
          </div>
          <Button onClick={() => setShowProvisionForm(!showProvisionForm)} className="h-16 px-10 rounded-[2rem] bg-blue-600 text-[11px] font-black uppercase tracking-widest shadow-2xl shadow-blue-500/20 border-none">
            Provision Assets
          </Button>
        </div>
      </div>

      {feedback && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">{feedback}</div>
      )}

      {showProvisionForm && (
        <form onSubmit={handleProvisionAsset} className="bg-white border border-slate-200 rounded-[2rem] p-8 grid md:grid-cols-3 gap-4 items-end">
          <div className="space-y-1">
            <label className="text-[9px] font-black uppercase text-slate-400">Kit / Asset Title</label>
            <input type="text" required value={assetTitle} onChange={e => setAssetTitle(e.target.value)} placeholder="HCA Caregiver Kit" className="w-full h-11 px-4 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold" />
          </div>
          <div className="space-y-1">
            <label className="text-[9px] font-black uppercase text-slate-400">Items (comma separated)</label>
            <input type="text" value={assetItems} onChange={e => setAssetItems(e.target.value)} className="w-full h-11 px-4 rounded-xl bg-slate-50 border border-slate-200 text-xs" />
          </div>
          <div className="space-y-1">
            <label className="text-[9px] font-black uppercase text-slate-400">Assign To Staff (Optional)</label>
            <select value={assetAssignee} onChange={e => setAssetAssignee(e.target.value)} className="w-full h-11 px-4 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold">
              <option value="">Branch Equipment Pool</option>
              {scopedStaff.map(s => <option key={s.id} value={s.uid || s.id}>{s.fullName}</option>)}
            </select>
          </div>
          <div className="md:col-span-3 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setShowProvisionForm(false)} className="rounded-xl text-[10px]">Cancel</Button>
            <Button type="submit" className="rounded-xl bg-[#212E61] text-white border-none text-[10px] px-6">Save Equipment</Button>
          </div>
        </form>
      )}

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
        {assets.length > 0 ? assets.map(a => (
          <AssetCard
            key={a.id}
            title={a.title}
            items={Array.isArray(a.items) ? a.items : []}
            assignedTo={a.assignedTo || "Individual Staff"}
            managedBy={a.managedBy || "Supervising RN"}
            visibility={a.visibility || "Staff Profile Only"}
            status={a.status || "DEPLOYED"}
            isRN={String(a.title || "").toLowerCase().includes("rn") || String(a.title || "").toLowerCase().includes("assessment")}
          />
        )) : (
          <>
            <AssetCard
              title="HCA Caregiver Kit"
              items={["BP Monitor", "Gait Belt", "Stethoscope"]}
              assignedTo="Individual Staff"
              managedBy="Supervising RN"
              visibility="HIDDEN (Staff Profile Only)"
              status="Standard Kit"
            />
            <AssetCard
              title="RN Home Assessment Bag"
              items={["Sphygmomanometer", "Pulse Oximeter", "RN Scrubs"]}
              assignedTo="Supervising RN"
              managedBy="Super-Admin"
              visibility="RN EXCLUSIVE"
              status="Supervisor Kit"
              isRN
            />
          </>
        )}

        <div className="p-10 bg-slate-900 rounded-[3rem] text-white relative overflow-hidden group shadow-2xl">
          <div className="relative z-10">
            <h4 className="text-xl font-black italic uppercase tracking-tight mb-4">
              Kit Audit Queue
            </h4>
            <p className="text-slate-400 text-xs font-medium leading-relaxed mb-6">
              Verify caregiver kits so staff can accept Tier II and Tier III cases.
            </p>
            <div className="bg-white/5 border border-white/10 p-5 rounded-2xl mb-6 space-y-3 max-h-48 overflow-y-auto">
              <div className="flex justify-between items-center text-[10px] font-black uppercase tracking-widest">
                <span className="text-slate-400">Awaiting Verification</span>
                <span className="text-amber-400">{unverifiedStaff.length} Staff</span>
              </div>
              {unverifiedStaff.slice(0, 4).map(s => (
                <div key={s.id} className="flex items-center justify-between text-xs pt-2 border-t border-white/10">
                  <span className="truncate pr-2 font-semibold">{s.fullName || s.email}</span>
                  {isSuper ? (
                    <button
                      onClick={() => handleVerifyStaffKit(s.id)}
                      className="px-3 py-1 rounded-lg bg-emerald-500 text-slate-950 font-black text-[9px] uppercase hover:bg-emerald-400"
                    >
                      Verify
                    </button>
                  ) : (
                    <span className="px-2.5 py-1 rounded-lg bg-white/10 text-amber-300 font-bold text-[9px] uppercase">
                      RN / Admin Verify
                    </span>
                  )}
                </div>
              ))}
              {unverifiedStaff.length === 0 && (
                <p className="text-[10px] text-emerald-400 font-bold">All branch caregiver kits verified.</p>
              )}
            </div>
          </div>
          <Package
            size={160}
            className="absolute -bottom-10 -right-10 text-white/5 -z-0 group-hover:scale-110 transition-transform"
          />
        </div>
      </div>
    </div>
  );
}

function AuditLogsViewer({ isSuper }: { isSuper: boolean }) {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, "audit_logs"), orderBy("timestamp", "desc"));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        setLogs(snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        })));
        setLoading(false);
      },
      (error) => {
        console.error("Audit log subscription failed:", error);
        setLoading(false);
      }
    );
    return unsub;
  }, []);

  if (!isSuper) {
    return (
      <div className="p-12 text-center text-red-500 font-bold uppercase tracking-widest bg-red-50 rounded-2xl">
        Access Denied: Super Admin Authority Required
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-black text-slate-900 uppercase tracking-tight">
          Agency Audit Trail
        </h2>
        <p className="text-xs text-slate-400 font-bold uppercase tracking-widest mt-1">
          Timestamped activity record across VACS hubs
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-[2.5rem] overflow-hidden shadow-sm">
        <div className="p-8 border-b border-slate-100 bg-slate-900 text-white flex items-center justify-between">
          <h3 className="text-sm font-black uppercase tracking-widest">
            Ledger Audit Stream
          </h3>
          <span className="text-[9px] font-black px-3 py-1 bg-emerald-500/10 text-emerald-400 rounded-full uppercase tracking-widest border border-emerald-500/20">
            SECURE REPOSITORY LIVE
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 text-[10px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100">
              <tr>
                <th className="px-8 py-5">Timestamp</th>
                <th className="px-8 py-5">Staff Identity</th>
                <th className="px-8 py-5">Action Type</th>
                <th className="px-8 py-5">Branch Silo</th>
                <th className="px-8 py-5">Log Entry Parameters</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-8 py-20 text-center text-slate-400">
                    Loading audit records...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-8 py-20 text-center text-slate-400 italic">
                    NO REGISTERED TRANSGREGATIONS RECORDED IN SILO
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const dateStr = log.timestamp?.seconds
                    ? formatWatDateTime(log.timestamp.seconds * 1000)
                    : "STAMP_PENDING";
                  return (
                    <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-8 py-5 text-slate-500 whitespace-nowrap">{dateStr}</td>
                      <td className="px-8 py-5 text-slate-900 font-black">{log.admin}</td>
                      <td className="px-8 py-5">
                        <span className="px-2 py-0.5 bg-slate-200 text-slate-700 rounded text-[9px] font-bold border border-slate-300 uppercase">
                          {log.action}
                        </span>
                      </td>
                      <td className="px-8 py-5">
                        <span className="px-2 py-0.5 bg-blue-50 text-blue-600 rounded text-[9px] font-bold border border-blue-100 uppercase">
                          {log.branchId}
                        </span>
                      </td>
                      <td className="px-8 py-5 text-slate-600 max-w-md break-words">{log.details}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function AdminCareLogView({ user, isSuper, branchId }: any) {
  const [shifts, setShifts] = useState<any[]>([]);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, "shifts"),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setShifts(isSuper ? list : list.filter((s: any) => !s.branchId || s.branchId === branchId));
      },
      () => {}
    );
    return () => unsub();
  }, [isSuper, branchId]);

  const roleMode = isSuper ? "SUPERADMIN" : "COORDINATOR";

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6">
        <h2 className="text-2xl font-bold text-[#1E293B] tracking-tight">
          {isSuper ? "Agency Care Logs & Shift Oversight" : `Branch Care Logs (${String(branchId).toUpperCase()})`}
        </h2>
        <p className="text-sm text-[#475569] mt-1">
          {isSuper
            ? "Monitor active shift timers, wellness logs, and shift handovers across all VACS branches."
            : "Read-only branch visibility into active shift timers, caregiver care logs, and shift handovers. Request a Super Admin unlock if a shift lock needs override."}
        </p>
      </div>

      <ShiftOversightQueue reviewerUser={user} reviewerRole={roleMode} shifts={shifts} />
      <CareLogsFeed reviewerUser={user} viewerRole={roleMode} maxItems={25} />
      <ShiftHandoverPanel user={user} activeShift={null} roleMode={roleMode} />
    </div>
  );
}

