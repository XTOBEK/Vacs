import React, { useState, useEffect, useMemo } from "react";
import { Routes, Route, Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import DashboardLayout from "../../components/layout/DashboardLayout";
import { Button } from "../../components/ui/Button";
import { cn } from "../../lib/utils";
import { initializeApp, deleteApp } from "firebase/app";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  signOut,
} from "firebase/auth";
import {
  auth,
  db,
  firebaseConfig,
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
  deleteDoc,
  getDoc,
  getDocs,
  deleteField,
  where,
  limit,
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
  Smartphone,
  RotateCcw,
  Mail,
  PhoneCall,
  Building2,
  MapPin,
  Phone,
  Truck,
  MessageSquare,
  Navigation,
  Share2,
  Upload,
  Wallet,
  LogIn,
  Video,
} from "lucide-react";
import {
  DEFAULT_RBAC_MATRIX,
  MATRIX_PERMISSIONS,
  MATRIX_ROLES,
  normalizeRbacMatrix,
  type MatrixPermissionKey,
  type MatrixRoleKey,
  type RbacPermissionMatrix,
} from "../../lib/rbacMatrix";
import SuperAdminWalletControlCentre from "../../components/superadmin/SuperAdminWalletControlCentre";
import SocialMediaManager from "../../components/admin/SocialMediaManager";
import { CertificateGeneratorModule } from "../../components/admin/CertificateGeneratorModule";
import SuperAdminReferralsPage from "./SuperAdminReferralsPage";
import SuperAdminCreatorsPage from "./SuperAdminCreatorsPage";
import ReferralsDashboardPanel from "../shared/ReferralsDashboardView";
import SuperAdminEmailCenter, { EmailActivityLogsPanel } from "../../components/admin/SuperAdminEmailCenter";
import SuperAdminEnvStatusPanel from "../../components/admin/SuperAdminEnvStatusPanel";
import SuperAdminWorkspaceFeedbackPanel from "../../components/admin/SuperAdminWorkspaceFeedbackPanel";
import CrmPipelineModule from "../../components/admin/CrmPipelineModule";
import LegalContractsModule from "../../components/admin/LegalContractsModule";
import SystemArchitectureModule from "../../components/admin/SystemArchitectureModule";
import TransportOperationsPanel from "../../components/admin/TransportOperationsPanel";
import StaffRouteNavigator from "../../components/care/StaffRouteNavigator";
import IdCardManagementPanel from "../../components/id/IdCardManagementPanel";
import StaffReprimandPanel from "../../components/care/StaffReprimandPanel";
import SupportTicketsAdminView from "../../components/admin/SupportTicketsAdminView";
import { TeamCliqRouteView } from "../../components/care/PersistentTeamCliqShell";
import AppDownloadCenter from "../../components/dashboard/AppDownloadCenter";
import AdminProfileSettingsView from "../../components/dashboard/AdminProfileSettingsView";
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
import HmLessonVideosView from "../../components/care/academy/HmLessonVideosView";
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
  STANDARD_MONTHLY_WORK_HOURS,
  CaregiverRankCode,
  calcTier5EpisodeQuote,
  formatNaira,
  getRankDefinition,
  normalizeRateCardConfig,
} from "../../lib/vacsTypes";
import { formatWatDateTime } from "../../lib/nigeriaTime";
import {
  getStoredCustomBranches,
  NIGERIA_REGIONS,
  NIGERIA_STATES_DATA,
  NigeriaRegion,
  saveStoredCustomBranches,
  syncDispatchHubsFromServer,
  useDispatchHubs,
  VacsDispatchHub,
} from "../../lib/nigeriaLocations";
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
import {
  buildCompleteApprovedUserPayload,
  sanitizeFirestoreId,
} from "../../lib/staffProfileResolver";
import { computeOperationalMetrics } from "../../lib/operationalMetrics";
import { getAuthenticatedHeaders, normalizeNigerianStateName } from "../../lib/rbac";
import { usePayrollShifts } from "../../lib/payrollStore";
import {
  buildSyntheticRoleViewAsProfile,
  getDashboardPathForRole,
  normalizePortalRole,
  startSuperViewAs,
} from "../../lib/superAdminViewAs";
import {
  DistributionBarList,
  KpiStatCard,
  ServiceComplianceDonut,
} from "../../components/admin/DashboardCharts";
import {
  AttendanceVerificationView,
  SuperAdminAnalyticsView,
  SuperAdminCoordinatorsView,
  SuperAdminRnOversightView,
} from "../../components/admin/SuperAdminOpsViews";

async function safeJsonFetch(
  url: string,
  init?: RequestInit
): Promise<{
  ok: boolean;
  status: number;
  unavailable: boolean;
  data: any;
  rawText: string;
}> {
  try {
    const res = await fetch(url, init);
    const contentType = String(res.headers.get("content-type") || "").toLowerCase();
    const rawText = await res.text();
    const trimmed = rawText.trim();
    const looksHtmlOrVercelNotFound =
      res.status === 404 ||
      res.status === 405 ||
      trimmed.startsWith("<") ||
      trimmed.toLowerCase().startsWith("the page could not be found") ||
      (!contentType.includes("application/json") && !trimmed.startsWith("{") && !trimmed.startsWith("["));

    if (looksHtmlOrVercelNotFound) {
      return {
        ok: false,
        status: res.status,
        unavailable: true,
        data: null,
        rawText,
      };
    }

    let data: any = {};
    try {
      data = trimmed ? JSON.parse(trimmed) : {};
    } catch {
      return {
        ok: false,
        status: res.status,
        unavailable: true,
        data: null,
        rawText,
      };
    }

    return {
      ok: res.ok,
      status: res.status,
      unavailable: false,
      data,
      rawText,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      unavailable: true,
      data: null,
      rawText: "",
    };
  }
}

export default function SuperAdminDashboard({ user, onLogout }: any) {
  const navigate = useNavigate();
  const { pendingAssessmentsCount, clientEnrollments: sharedEnrollments } = useVacsData();
  const [navTaskCounts, setNavTaskCounts] = useState({
    staffApps: 0,
    proofs: 0,
    payouts: 0,
    incidents: 0,
    tickets: 0,
  });

  useEffect(() => {
    const isPendingStatus = (val: any) => {
      const s = String(val || "").toUpperCase().trim();
      return !s || s === "PENDING" || s === "PENDING_REVIEW" || s === "NEW" || s === "SUBMITTED" || s === "OPEN" || s === "UNDER_REVIEW";
    };

    const unsubApps = onSnapshot(
      collection(db, "applications"),
      (snap) => {
        const count = snap.docs.filter((d) => isPendingStatus(d.data()?.status)).length;
        setNavTaskCounts((prev) => ({ ...prev, staffApps: count }));
      },
      () => {}
    );
    const unsubInvoices = onSnapshot(
      collection(db, "invoices"),
      (snap) => {
        const count = snap.docs.filter((d) => {
          const data = d.data() as any;
          const st = String(data?.status || "").toUpperCase();
          return st === "PENDING_VERIFICATION" || st === "PROOF_UPLOADED" || st === "PENDING_REVIEW";
        }).length;
        setNavTaskCounts((prev) => ({ ...prev, proofs: count }));
      },
      () => {}
    );
    const unsubPayouts = onSnapshot(
      collection(db, "payouts"),
      (snap) => {
        const count = snap.docs.filter((d) => isPendingStatus(d.data()?.status)).length;
        setNavTaskCounts((prev) => ({ ...prev, payouts: count }));
      },
      () => {}
    );
    const unsubIncidents = onSnapshot(
      collection(db, "security_incidents"),
      (snap) => {
        const count = snap.docs.filter((d) => {
          const data = d.data() as any;
          const st = String(data?.emergencyStatus || data?.status || "NEW").toUpperCase();
          return st !== "RESOLVED" && st !== "CLOSED";
        }).length;
        setNavTaskCounts((prev) => ({ ...prev, incidents: count }));
      },
      () => {}
    );
    const unsubTickets = onSnapshot(
      collection(db, "support_tickets"),
      (snap) => {
        const count = snap.docs.filter((d) => {
          const st = String(d.data()?.status || "OPEN").toUpperCase();
          return st !== "RESOLVED" && st !== "CLOSED";
        }).length;
        setNavTaskCounts((prev) => ({ ...prev, tickets: count }));
      },
      () => {}
    );

    return () => {
      unsubApps();
      unsubInvoices();
      unsubPayouts();
      unsubIncidents();
      unsubTickets();
    };
  }, []);

  const pendingEnrollmentsBadge = useMemo(
    () => (sharedEnrollments || []).filter((e: any) => isUnreadPendingStatus(e?.status)).length,
    [sharedEnrollments]
  );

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
    { path: "/admin/superadmin", label: "Overview", mobileLabel: "Overview", icon: LayoutDashboard, keywords: "overview home dashboard summary metrics" },
    {
      path: "/admin/superadmin/clients",
      label: "Clients & Families",
      mobileLabel: "Clients",
      icon: Users,
      section: "Clients & Care",
      keywords: "clients families active households",
    },
    {
      path: "/admin/superadmin/crm",
      label: "CRM & Client Leads",
      mobileLabel: "CRM",
      icon: ClipboardList,
      section: "Clients & Care",
      keywords: "crm leads pipeline prospects inquiries sales conversion follow up",
    },
    {
      path: "/admin/superadmin/enrollments",
      label: "Care Recipients",
      mobileLabel: "Recipients",
      icon: Heart,
      section: "Clients & Care",
      badgeCount: pendingEnrollmentsBadge,
      keywords: "care recipients beneficiaries new requests jobs intake onboarding",
    },
    {
      path: "/admin/superadmin/assessments",
      label: "Client Assessments",
      mobileLabel: "Assess",
      icon: ShieldCheck,
      section: "Clients & Care",
      badgeCount: pendingAssessmentsCount,
      keywords: "client assessments rn review intake approval activation",
    },
    {
      path: "/admin/superadmin/care-log",
      label: "Care Logs & Reports",
      mobileLabel: "Logs",
      icon: Activity,
      section: "Clients & Care",
      keywords: "care logs service reports wellness readings nurse reviews",
    },
    {
      path: "/admin/superadmin/contracts",
      label: "Client Agreements",
      mobileLabel: "Contracts",
      icon: FileText,
      section: "Clients & Care",
      keywords: "contracts agreements legal disputes signatures",
    },
    { path: "/admin/superadmin/scheduling", label: "Scheduling & Shifts", mobileLabel: "Shifts", icon: Calendar, section: "Clients & Care", keywords: "shifts scheduling roster assign calendar" },
    { path: "/admin/superadmin/attendance", label: "Attendance", mobileLabel: "Attendance", icon: Clock, section: "Clients & Care", keywords: "attendance check in out verified hours gps" },
    { path: "/admin/superadmin/transport", label: "Transport & Logistics", mobileLabel: "Transport", icon: Truck, section: "Clients & Care", keywords: "transport logistics travel requests driver vehicle transfer" },
    { path: "/admin/superadmin/route-map", label: "Route Map", mobileLabel: "Route", icon: Navigation, section: "Clients & Care", keywords: "route map directions trip ping navigation gps" },
    { path: "/admin/superadmin/staff", label: "Staff Management", mobileLabel: "Staff", icon: UserCheck, section: "Staffs & Oversight", badgeCount: navTaskCounts.staffApps, keywords: "caregivers staff kyc credentials guarantors nin verification profile" },
    { path: "/admin/superadmin/rn-oversight", label: "RN Oversight", mobileLabel: "RNs", icon: ShieldCheck, section: "Staffs & Oversight", keywords: "registered nurse oversight supervision care quality" },
    { path: "/admin/superadmin/coordinators", label: "Coordinators", mobileLabel: "States", icon: MapPin, section: "Staffs & Oversight", keywords: "state coordinators imo state reports dispatch hub" },
    { path: "/admin/superadmin/reprimands", label: "Warnings & Strikes", mobileLabel: "Strikes", icon: ShieldAlert, section: "Staffs & Oversight", keywords: "3 strike reprimand warnings lift request approval queue" },
    {
      path: "/admin/superadmin/academy",
      label: "VACS Academy",
      mobileLabel: "Academy",
      icon: GraduationCap,
      section: "Academy & Credentials",
      subItems: [
        { path: "/admin/superadmin/academy/students", label: "Students & School Shifts", icon: GraduationCap },
        { path: "/admin/superadmin/academy/grades", label: "Grades, Tuition & Promotions", icon: Award },
        { path: "/admin/superadmin/academy/videos", label: "Lesson Videos", icon: Video },
        { path: "/admin/superadmin/academy/guide", label: "Manager Guide & Check", icon: BookOpen },
        { path: "/admin/superadmin/academy/help", label: "Quick Help Contacts", icon: PhoneCall },
      ],
      keywords: "academy training students school shifts grades tuition promotions videos mp4 srt upload guide help",
    },
    { path: "/admin/superadmin/certificates", label: "Certificates", mobileLabel: "Badges", icon: Award, section: "Academy & Credentials", keywords: "certificates id badge awards" },
    { path: "/admin/superadmin/id-cards", label: "ID Cards", mobileLabel: "ID Cards", icon: CreditCard, section: "Academy & Credentials", keywords: "staff student id cards cr80 qr barcode verify" },
    { path: "/admin/superadmin/tickets", label: "Family Support Tickets", mobileLabel: "Tickets", icon: MessageSquare, section: "Support & Messages", badgeCount: navTaskCounts.tickets, keywords: "support tickets family help complaints requests" },
    { path: "/admin/superadmin/security", label: "Support & Safety", mobileLabel: "Safety", icon: ShieldAlert, section: "Support & Messages", badgeCount: navTaskCounts.incidents, keywords: "support incidents complaints alerts emergency security desk safety" },
    { path: "/admin/superadmin/cliq", label: "Team Cliq & Messages", mobileLabel: "Messages", icon: Mail, section: "Support & Messages", keywords: "cliq chat collaboration internal messages client updates" },
    { path: "/admin/superadmin/email-center", label: "Email & Broadcast Center", mobileLabel: "Emails", icon: Mail, section: "Support & Messages", keywords: "zoho email broadcast center send templates logs hr academy billing info" },
    { path: "/admin/superadmin/feedback", label: "Forms, Meet & Contacts", mobileLabel: "Google", icon: ClipboardList, section: "Support & Messages", keywords: "google forms sheets meet calendar contacts feedback outreach schedule video call spreadsheet" },
    { path: "/admin/superadmin/referrals", label: "Refer & Earn", mobileLabel: "Refer", icon: Gift, section: "Support & Messages", keywords: "referrals refer earn campaigns flyers share handle" },
    { path: "/admin/superadmin/creators", label: "Content Creator Program", mobileLabel: "Creators", icon: Share2, section: "Academy & Credentials", keywords: "content creator partner program 8% 15% cohort revenue share statements" },
    {
      path: "/admin/superadmin/wallets",
      label: "Wallet Control Centre",
      mobileLabel: "Wallets",
      icon: Wallet,
      section: "Financial Management",
      subItems: [
        { path: "/admin/superadmin/wallets?tab=OVERVIEW", label: "Wallet Overview & Recon", icon: Wallet },
        { path: "/admin/superadmin/wallets?tab=BANK_REVIEWS", label: "Bank Transfer Reviews", icon: Building2 },
        { path: "/admin/superadmin/wallets?tab=REFUNDS", label: "Refund Requests", icon: RotateCcw },
        { path: "/admin/superadmin/wallets?tab=ADJUSTMENTS", label: "Manual Adjustments", icon: Edit },
        { path: "/admin/superadmin/wallets?tab=POLICIES", label: "Wallet Policies", icon: Lock },
        { path: "/admin/superadmin/wallets?tab=AUDIT_LOGS", label: "Financial Audit Logs", icon: FileText },
      ],
      keywords: "wallet financial management ledger care academy bank transfer refund policy adjustment reconciliation",
    },
    { path: "/admin/superadmin/finances", label: "Invoices & Billing", mobileLabel: "Billing", icon: CreditCard, section: "Financial Management", keywords: "invoices billing receipts payments clients" },
    { path: "/admin/superadmin/proofs", label: "Payment Proofs", mobileLabel: "Proofs", icon: CheckCircle, section: "Financial Management", badgeCount: navTaskCounts.proofs, keywords: "payment proofs transfer receipts verify approve" },
    { path: "/admin/superadmin/payroll", label: "Payroll & Payouts", mobileLabel: "Payroll", icon: Wallet, section: "Financial Management", badgeCount: navTaskCounts.payouts, keywords: "payroll payouts caregiver wages hr salary" },
    { path: "/admin/superadmin/analytics", label: "Financial Reports", mobileLabel: "Reports", icon: Activity, section: "Financial Management", keywords: "analytics financial reports revenue summary charts" },
    { path: "/admin/superadmin/referral-payouts", label: "Referral Payouts", mobileLabel: "Payouts", icon: Gift, section: "Financial Management", keywords: "referral payouts commissions approve pay" },
    { path: "/admin/superadmin/payment-settings", label: "Payment Gateways", mobileLabel: "Gateways", icon: Lock, section: "Financial Management", keywords: "payment gateways paystack bank settings ledger" },
    { path: "/admin/superadmin/calculator", label: "Rate & Split Calculator", mobileLabel: "Calculator", icon: Calculator, section: "Financial Management", keywords: "calculator price quote tier margin caregiver earnings surge" },
    {
      path: "/admin/superadmin/access",
      label: "Roles & Permissions",
      mobileLabel: "Roles",
      icon: Lock,
      section: "System & Governance",
      subItems: [
        { path: "/admin/superadmin/access?tab=users", label: "Users & Roles", icon: Users },
        { path: "/admin/superadmin/access?tab=permissions", label: "Permissions Matrix", icon: ShieldCheck },
        { path: "/admin/superadmin/access?tab=branches", label: "Branches & Regions", icon: Building2 },
        { path: "/admin/superadmin/access?tab=release", label: "App Release & Reset", icon: Smartphone },
      ],
      keywords: "users roles permissions matrix access control accounts state assignment dispatch branches regions app release launch reset",
    },
    {
      path: "/admin/superadmin/cms",
      label: "System & Website CMS",
      mobileLabel: "Website",
      icon: BookOpen,
      section: "System & Governance",
      subItems: [
        { path: "/admin/superadmin/cms?tab=social", label: "Social Media", icon: Share2 },
        { path: "/admin/superadmin/cms?tab=about", label: "Website Pages & Prices", icon: Edit },
        { path: "/admin/superadmin/cms?tab=academy", label: "Lessons & Care Guides", icon: BookOpen },
      ],
      keywords: "system settings cms website content social media facebook instagram tiktok courses routines sops rate card edit",
    },
    { path: "/admin/superadmin/setup", label: "Setup & Keys", mobileLabel: "Keys", icon: Lock, section: "System & Governance", keywords: "setup keys env secrets status zoho paystack flutterwave firebase video signing secret readiness" },
    { path: "/admin/superadmin/audit", label: "Audit Logs", mobileLabel: "Audit", icon: FileText, section: "System & Governance", keywords: "audit logs history security actions email delivery" },
    { path: "/admin/superadmin/architecture", label: "Portal Roles & Rules", mobileLabel: "Rules", icon: ShieldCheck, section: "System & Governance", keywords: "portal roles app rules system overview boundaries guide" },
    { path: "/admin/superadmin/profile", label: "My Profile & Resume", mobileLabel: "Profile", icon: UserCheck, section: "System & Governance", keywords: "profile resume cv photo bank nin guarantors 2fa security password settings" },
    { path: "/admin/hr", label: "Open HR & Payroll Portal", mobileLabel: "HR", icon: UserCheck, section: "Role Portals (Override)", keywords: "hr payroll portal override step in" },
    { path: "/admin/coordinator", label: "Open Coordinator Portal", mobileLabel: "Coord", icon: MapPin, section: "Role Portals (Override)", keywords: "branch state coordinator portal override step in" },
    { path: "/admin/rm", label: "Open RN Supervisor Portal", mobileLabel: "RN", icon: ShieldCheck, section: "Role Portals (Override)", keywords: "rn registered nurse supervisor portal override step in" },
    { path: "/admin/hm", label: "Open Academy HM Portal", mobileLabel: "HM", icon: GraduationCap, section: "Role Portals (Override)", keywords: "hm head master academy school portal override step in" },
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
        <Route
          path="crm"
          element={<CrmPipelineModule user={user} isSuper={true} branchId="global" />}
        />
        <Route path="cliq" element={<TeamCliqRouteView />} />
        <Route
          path="contracts"
          element={<LegalContractsModule user={user} isSuper={true} branchId="global" />}
        />
        <Route path="architecture" element={<SystemArchitectureModule />} />
        <Route
          path="assessments"
          element={<ClientAssessmentsQueue user={user} roleMode="SUPERADMIN" />}
        />
        <Route path="enrollments" element={<ApplicantManager user={user} isSuper={true} viewerRole="SUPERADMIN" />} />
        <Route path="clients" element={<ClientManager user={user} isSuper={true} branchId="global" />} />
        <Route path="rn-oversight" element={<SuperAdminRnOversightView user={user} />} />
        <Route path="coordinators" element={<SuperAdminCoordinatorsView user={user} />} />
        <Route path="scheduling" element={<SchedulingManager user={user} isSuper={true} />} />
        <Route path="attendance" element={<AttendanceVerificationView user={user} isSuper={true} backPath="/admin/superadmin" />} />
        <Route path="transport" element={<TransportOperationsPanel user={user} />} />
        <Route path="route-map" element={<StaffRouteNavigator user={user} roleLabel="Super Admin" />} />
        <Route path="tickets" element={<SupportTicketsAdminView user={user} roleLabel="Super Admin" />} />
        <Route path="calculator" element={<CarePlanBillCalculator />} />
        <Route path="care-log" element={<SuperAdminCareLogPage user={user} />} />
        <Route path="wallets" element={<SuperAdminWalletsRouteView />} />
        <Route
          path="finances"
          element={
            <FinancialManager
              key="invoices"
              isSuper={true}
              viewerRole="SUPERADMIN"
              adminEmail={user?.email || ""}
              branchId="global"
              initialTab="INVOICES"
            />
          }
        />
        <Route
          path="proofs"
          element={
            <FinancialManager
              key="proofs"
              isSuper={true}
              viewerRole="SUPERADMIN"
              adminEmail={user?.email || ""}
              branchId="global"
              initialTab="PROOFS"
            />
          }
        />
        <Route
          path="ledger"
          element={
            <FinancialManager
              key="ledger"
              isSuper={true}
              viewerRole="SUPERADMIN"
              adminEmail={user?.email || ""}
              branchId="global"
              initialTab="LEDGER"
            />
          }
        />
        <Route
          path="payment-settings"
          element={
            <FinancialManager
              key="gateways"
              isSuper={true}
              viewerRole="SUPERADMIN"
              adminEmail={user?.email || ""}
              branchId="global"
              initialTab="GATEWAYS"
            />
          }
        />
        <Route
          path="payroll"
          element={
            <FinancialManager
              key="payouts"
              isSuper={true}
              viewerRole="SUPERADMIN"
              adminEmail={user?.email || ""}
              branchId="global"
              initialTab="PAYOUTS"
            />
          }
        />
        <Route path="analytics" element={<SuperAdminAnalyticsView />} />
        <Route path="referral-payouts" element={<SuperAdminReferralsPage user={user} />} />
        <Route path="creators" element={<SuperAdminCreatorsPage user={user} />} />
        <Route
          path="referrals"
          element={
            <div className="space-y-4">
              <div className="rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] px-4 py-3 text-xs text-[#212E61] font-medium flex flex-wrap items-center justify-between gap-2">
                <span>This is your personal referral link and campaign kit.</span>
                <Link
                  to="/admin/superadmin/referral-payouts"
                  className="font-bold underline hover:text-[#1A2550]"
                >
                  Open Referral Payouts &amp; Approvals →
                </Link>
              </div>
              <ReferralsDashboardPanel user={user} />
            </div>
          }
        />
        <Route path="certificates" element={<CertificateGeneratorModule viewerRole="SUPERADMIN" currentUserName={user?.email || "Super Admin"} />} />
        <Route
          path="id-cards"
          element={
            <IdCardManagementPanel
              user={user}
              allowedScope="ALL"
              roleLabel="Super Admin"
            />
          }
        />
        <Route
          path="reprimands"
          element={<StaffReprimandPanel user={user} mode="AUTO" />}
        />
        <Route path="academy/students" element={<AcademyModule user={user} initialTab="school-admin" />} />
        <Route path="academy/grades" element={<AcademyModule user={user} initialTab="tiered" />} />
        <Route
          path="academy/videos"
          element={
            <HmLessonVideosView
              user={user}
              feeStatusPath="/admin/superadmin/academy/grades"
              roleLabel="Super Admin"
            />
          }
        />
        <Route path="academy/guide" element={<AcademyModule user={user} initialTab="coordinator" />} />
        <Route path="academy/help" element={<AcademyModule user={user} initialTab="pocket-guide" />} />
        <Route path="academy" element={<AcademyModule user={user} initialTab="school-admin" />} />
        <Route path="students" element={<Navigate to="/admin/superadmin/academy/students" replace />} />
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
        <Route
          path="support"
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
        <Route
          path="profile"
          element={
            <AdminProfileSettingsView
              user={user}
              roleMode="SUPERADMIN"
              roleTitle="Super Admin & CEO"
              portalPath="/login/superadmin"
              scopeLabel="All Hubs (Global)"
            />
          }
        />
        <Route path="settings" element={<Navigate to="/admin/superadmin/cms" replace />} />
        <Route path="access" element={<AccessControlManager user={user} />} />
        <Route path="users" element={<Navigate to="/admin/superadmin/access?tab=users" replace />} />
        <Route path="roles" element={<Navigate to="/admin/superadmin/access?tab=users" replace />} />
        <Route path="branches" element={<Navigate to="/admin/superadmin/access?tab=branches" replace />} />
        <Route path="release" element={<Navigate to="/admin/superadmin/access?tab=release" replace />} />
        <Route path="reports" element={<Navigate to="/admin/superadmin/audit" replace />} />
        <Route path="service-reports" element={<Navigate to="/admin/superadmin/attendance" replace />} />
        <Route path="notifications" element={<Navigate to="/admin/superadmin/audit" replace />} />
        <Route path="email-center" element={<SuperAdminEmailCenter user={user} />} />
        <Route path="feedback" element={<SuperAdminWorkspaceFeedbackPanel />} />
        <Route path="setup" element={<SuperAdminEnvStatusPanel />} />
        <Route path="audit" element={<SuperAdminAuditLogsViewer />} />
        <Route path="downloads" element={<AppDownloadCenter role="admin" />} />
        <Route path="*" element={<Navigate to="/admin/superadmin" replace />} />
      </Routes>
    </DashboardLayout>
  );
}

function SuperAdminWalletsRouteView() {
  const [searchParams] = useSearchParams();
  const rawTab = String(searchParams.get("tab") || "OVERVIEW").toUpperCase();
  const allowed = [
    "OVERVIEW",
    "CARE_WALLETS",
    "ACADEMY_WALLETS",
    "LEDGER",
    "GATEWAY_INTENTS",
    "BANK_REVIEWS",
    "REFUNDS",
    "ADJUSTMENTS",
    "POLICIES",
    "AUDIT_LOGS",
  ];
  const initialTab = (allowed.includes(rawTab) ? rawTab : "OVERVIEW") as any;
  return <SuperAdminWalletControlCentre key={initialTab} initialTab={initialTab} />;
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
  const initialEmail = searchParams.get("email");
  return (
    <ProfileKycModule
      user={user}
      mode="SUPERADMIN"
      initialCaregiverId={initialId}
      initialEmail={initialEmail}
    />
  );
}

function SuperAdminUnifiedCmsPage({ user }: { user: any }) {
  const [searchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab") || "";
  const websiteTabs = new Set(["branding", "landing", "about", "services", "faq", "plans", "rate_card", "contact", "social"]);
  const initialSection: "academy" | "website" = websiteTabs.has(requestedTab) ? "website" : "academy";
  const [cmsSection, setCmsSection] = useState<"academy" | "website">(initialSection);

  useEffect(() => {
    if (websiteTabs.has(requestedTab)) {
      setCmsSection("website");
    } else if (requestedTab === "academy") {
      setCmsSection("academy");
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
    scopeNote: "Wellness Readings review, care plans, service report approvals, and safety alerts.",
  },
  {
    id: "hm_headmaster",
    name: "Academy Head Master",
    roleLabel: "Head Master (HM)",
    roleMatch: "HM",
    emailHint: "hm",
    portalRoute: "/admin/hm",
    scopeNote: "VACS Training Academy students, cohorts, daily pacing, grading, certificates, and student IDs.",
  },
  {
    id: "hr_manager",
    name: "HR & Payroll Manager",
    roleLabel: "HR & Payroll",
    roleMatch: "HR",
    emailHint: "hr",
    portalRoute: "/admin/hr",
    scopeNote: "Staff onboarding, KYC checks, payroll runs, invoices, payment proofs, and rest-gap rules.",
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
    scopeNote: "Public 4-level E-Academy student portal, study library, Paystack tuition, and exams.",
  },
];

/* ==========================================================================
   MODULE: SUPER ADMIN OVERVIEW (ANALYTICS)
   ========================================================================== */
function SuperAdminOverview({ user }: { user: any }) {
  const navigate = useNavigate();
  const { clientEnrollments: sharedEnrollments, pendingAssessmentsCount } = useVacsData();
  const { shifts: payrollShifts } = usePayrollShifts({ isSuper: true });
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [allDirectoryUsers, setAllDirectoryUsers] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [allClientEnrollments, setAllClientEnrollments] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [careLogs, setCareLogs] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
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
    const parseTs = (val: any) => {
      if (!val) return 0;
      if (typeof val === "string") return Date.parse(val) || 0;
      if (typeof val?.toMillis === "function") return val.toMillis();
      if (typeof val?.seconds === "number") return val.seconds * 1000;
      return 0;
    };
    const syncPendingApps = () => {
      const merged = new Map<string, any>();
      for (const a of sqlApps) if (a?.id) merged.set(a.id, a);
      for (const a of fsApps) if (a?.id) merged.set(a.id, { ...(merged.get(a.id) || {}), ...a });
      const pending = Array.from(merged.values())
        .filter((a) => a.status === "PENDING" || a.status === "PENDING_REVIEW")
        .sort((a, b) => parseTs(b.createdAt) - parseTs(a.createdAt));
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
    const unsubInvoices = onSnapshot(
      collection(db, "invoices"),
      (snap) => setInvoices(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    const unsubPayouts = onSnapshot(
      collection(db, "payouts"),
      (snap) => setPayouts(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    const unsubAudit = onSnapshot(
      collection(db, "audit_logs"),
      (snap) => setAuditLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );

    getAuthenticatedHeaders().then((headers) => {
      fetch("/api/invoices", { headers })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (Array.isArray(d?.invoices)) setInvoices((prev) => (prev.length >= d.invoices.length ? prev : d.invoices));
        })
        .catch(() => {});
      fetch("/api/audit-logs", { headers })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (Array.isArray(d?.logs)) setAuditLogs((prev) => (prev.length >= d.logs.length ? prev : d.logs));
        })
        .catch(() => {});
    });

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
      unsubInvoices();
      unsubPayouts();
      unsubAudit();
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
        (kyc.ninStatus || "PENDING") !== "VERIFIED"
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
    if (assessments.length === 0) return null;
    const passed = assessments.filter((a) => a.status === "PASSED" || Number(a.score || 0) >= 66).length;
    return Math.round((passed / assessments.length) * 100);
  }, [assessments]);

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
    const isEligible = (u: any) =>
      !u.isSuper &&
      String(u.email || "").toLowerCase().trim() !== "princewill.iwuoha@gmail.com" &&
      normalizePortalRole(u.role) === activeAuditPersona.roleMatch;
    return (
      allDirectoryUsers.find((u) => {
        if (!isEligible(u)) return false;
        const haystack = `${u.fullName || u.full_name || ""} ${u.email || ""}`.toLowerCase();
        return haystack.includes(activeAuditPersona.emailHint);
      }) || allDirectoryUsers.find(isEligible)
    );
  }, [allDirectoryUsers, activeAuditPersona]);

  const handleLivePersonaSwitch = async () => {
    setAuditSwitchFeedback(null);
    try {
      setSwitchingSession(true);
      const targetProfile =
        matchedDirectoryUser ||
        buildSyntheticRoleViewAsProfile(
          activeAuditPersona.roleMatch,
          activeAuditPersona.name
        );
      const destPath = startSuperViewAs(targetProfile);
      void logAudit(
        user?.email || "superadmin",
        "SUPER_ADMIN_VIEW_AS_START",
        `Super Admin opened ${activeAuditPersona.roleLabel} dashboard as ${targetProfile.email || targetProfile.id} (no password override)`,
        targetProfile.branchId || "owerri"
      ).catch(() => {});
      navigate(destPath);
    } catch (err: any) {
      setAuditSwitchFeedback(
        `Could not open ${activeAuditPersona.roleLabel} dashboard: ${err?.message || "Please try again."}`
      );
    } finally {
      setSwitchingSession(false);
    }
  };

  const opsMetrics = useMemo(
    () =>
      computeOperationalMetrics({
        users: allDirectoryUsers,
        clients,
        enrollments: allClientEnrollments.length > 0 ? allClientEnrollments : sharedEnrollments,
        shifts,
        careLogs,
        invoices,
        payouts,
        payrollShifts,
        incidents: securityIncidents,
      }),
    [allDirectoryUsers, clients, allClientEnrollments, sharedEnrollments, shifts, careLogs, invoices, payouts, payrollShifts, securityIncidents]
  );

  const combinedActivityFeed = useMemo(() => {
    const items: { id: string; text: string; time: string; ts: number }[] = [];
    auditLogs.forEach((a) => {
      const ts = a.timestamp?.seconds ? a.timestamp.seconds * 1000 : Date.parse(a.timestamp || "") || 0;
      items.push({
        id: `aud-${a.id}`,
        text: a.details || a.action || "System event logged",
        time: ts ? formatWatDateTime(ts) : "Recent",
        ts,
      });
    });
    notifications.forEach((n) => {
      const ts = Date.parse(n.createdAt || "") || 0;
      items.push({
        id: `not-${n.id}`,
        text: n.title || n.message || n.text || "Operational alert",
        time: ts ? formatWatDateTime(ts) : "Recent",
        ts,
      });
    });
    return items.sort((a, b) => b.ts - a.ts).slice(0, 6);
  }, [auditLogs, notifications]);

  return (
    <div className="space-y-6 font-sans">
      {/* Executive Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
            Super Admin Dashboard
          </h2>
          <p className="text-sm text-[#667085] mt-0.5">
            Organization-wide oversight across VACS clients, beneficiaries, caregivers, RN supervision, billing, and payroll.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl bg-white border border-[#E6EAF0] text-xs font-semibold text-[#212E61]">
            <Calendar size={14} className="text-[#667085]" />
            {new Date().toLocaleDateString("en-US", {
              weekday: "short",
              month: "short",
              day: "numeric",
              year: "numeric",
              timeZone: "Africa/Lagos",
            })}
          </span>
          <Link to="/admin/superadmin/enrollments">
            <Button variant="outline" className="h-10 px-3.5 rounded-xl text-xs font-semibold border-[#E6EAF0]">
              + Client / Intake
            </Button>
          </Link>
          <Link to="/admin/superadmin/access?tab=users&action=add&role=CAREGIVER">
            <Button className="h-10 px-4 rounded-xl text-xs font-semibold bg-[#212E61] text-white gap-1.5">
              <UserPlus size={14} />
              + Add Staff
            </Button>
          </Link>
          <Link to="/admin/superadmin/access">
            <Button variant="outline" className="h-10 px-3.5 rounded-xl text-xs font-semibold border-[#E6EAF0]">
              Roles &amp; Hubs
            </Button>
          </Link>
        </div>
      </div>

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

      {/* Top 6 KPI Strip (Live Firebase + Verified Attendance Metrics) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <KpiStatCard
          label="Total Clients & Families"
          value={opsMetrics.totalClients}
          subtext={`${effectivePendingEnrollments.length} pending review`}
          icon={Users}
          tone="navy"
          to="/admin/superadmin/clients"
        />
        <KpiStatCard
          label="Care Recipients"
          value={opsMetrics.totalBeneficiaries}
          subtext="Active & enrolled"
          icon={Heart}
          tone="teal"
          to="/admin/superadmin/enrollments"
        />
        <KpiStatCard
          label="Active Staff"
          value={opsMetrics.activeStaff}
          subtext={`${opsMetrics.inactiveStaff} inactive / pending`}
          icon={UserCheck}
          tone="mint"
          to="/admin/superadmin/staff"
        />
        <KpiStatCard
          label="Registered Nurses"
          value={opsMetrics.registeredNursesCount}
          subtext="RN oversight team"
          icon={ShieldCheck}
          tone="gold"
          to="/admin/superadmin/rn-oversight"
        />
        <KpiStatCard
          label="State Coordinators"
          value={opsMetrics.stateCoordinatorsCount}
          subtext="State dispatch leads"
          icon={MapPin}
          tone="lavender"
          to="/admin/superadmin/coordinators"
        />
        <KpiStatCard
          label="Monthly Revenue"
          value={formatNaira(opsMetrics.monthlyRevenueNgn)}
          subtext="Full access · Revenue & reports"
          icon={CreditCard}
          tone="rose"
          to="/admin/superadmin/analytics"
        />
      </div>

      {/* Middle 3-Column Operational Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-[#212E61]">Service Overview</h3>
            <Link to="/admin/superadmin/attendance" className="text-xs font-semibold text-[#212E61] hover:underline">
              Verify Attendance →
            </Link>
          </div>
          <ServiceComplianceDonut
            compliancePct={opsMetrics.serviceCompliancePct}
            centerLabel="Service Compliance"
            segments={[
              { label: "Completed Visits", count: opsMetrics.completedVisits, color: "#15803D" },
              { label: "Pending Reports", count: opsMetrics.reportsPendingReview, color: "#D97706" },
              { label: "Missed Visits", count: opsMetrics.missedVisits, color: "#DC2626" },
              { label: "Cancelled", count: opsMetrics.cancelledVisits, color: "#94A3B8" },
            ]}
          />
        </div>

        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#212E61]">Operational Summary</h3>
            <span className="text-[11px] font-semibold text-[#667085]">Attendance-verified</span>
          </div>
          <div className="divide-y divide-[#E6EAF0] text-sm">
            <div className="py-2 flex items-center justify-between">
              <span className="text-[#475569]">Scheduled Visits</span>
              <span className="font-bold text-[#212E61] tabular-nums">{opsMetrics.scheduledVisits}</span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-[#475569]">Verified Completed Visits</span>
              <span className="font-bold text-[#15803D] tabular-nums">{opsMetrics.completedVisits}</span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-[#475569]">Verified Service Hours</span>
              <span className="font-bold text-[#212E61] tabular-nums">{opsMetrics.verifiedServiceHours} hrs</span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-[#475569]">Reports Submitted / RN-Approved</span>
              <span className="font-bold text-[#212E61] tabular-nums">
                {opsMetrics.totalReports} / {opsMetrics.reportsRnApproved}
              </span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-[#475569]">Open Incidents &amp; Complaints</span>
              <span className="font-bold text-[#991B1B] tabular-nums">{opsMetrics.openIncidents}</span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-[#475569]">Payroll Pending Approval</span>
              <span className="font-bold text-[#86602B] tabular-nums">
                {formatNaira(opsMetrics.caregiverPayrollPendingApprovalNgn)} <span className="font-normal text-[11px] text-[#667085]">(Read-only · HR)</span>
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#212E61]">Recent System Activity</h3>
            <Link to="/admin/superadmin/audit" className="text-xs font-semibold text-[#212E61] hover:underline">
              View All →
            </Link>
          </div>
          {combinedActivityFeed.length === 0 ? (
            <p className="text-xs text-[#667085] py-8 text-center">No recent activity logged yet.</p>
          ) : (
            <div className="space-y-2.5">
              {combinedActivityFeed.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-3 py-1.5 border-b border-[#E6EAF0] last:border-b-0">
                  <div className="flex items-start gap-2 min-w-0">
                    <CheckCircle size={15} className="text-[#15803D] shrink-0 mt-0.5" />
                    <span className="text-xs text-[#263044] leading-snug line-clamp-2">{item.text}</span>
                  </div>
                  <span className="text-[11px] text-[#667085] whitespace-nowrap shrink-0">{item.time}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom 3-Column Distributions & Quick Access */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3.5">
          <h3 className="text-base font-bold text-[#212E61]">Care Distribution by Plan</h3>
          <DistributionBarList items={opsMetrics.careDistributionByPlan} emptyText="No active care plans enrolled yet." />
        </div>

        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3.5">
          <h3 className="text-base font-bold text-[#212E61]">Active Care by State/Zone</h3>
          <DistributionBarList
            items={opsMetrics.activeCareByState.map((s) => ({
              label: s.state,
              count: s.count,
              pct: s.pct,
            }))}
            emptyText="No state coverage records yet."
          />
        </div>

        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3.5">
          <h3 className="text-base font-bold text-[#212E61]">Quick Access</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {[
              { label: "Add Client", icon: UserPlus, path: "/admin/superadmin/enrollments" },
              { label: "Assign Care", icon: Calendar, path: "/admin/superadmin/scheduling" },
              { label: "Verify Attendance", icon: Clock, path: "/admin/superadmin/attendance" },
              { label: "Support Tickets", icon: MessageSquare, path: "/admin/superadmin/tickets" },
              { label: "Coordinators", icon: MapPin, path: "/admin/superadmin/coordinators" },
              { label: "System Settings", icon: ShieldCheck, path: "/admin/superadmin/cms" },
            ].map((q) => (
              <Link
                key={q.path}
                to={q.path}
                className="flex flex-col items-center justify-center text-center gap-1.5 p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] hover:bg-white transition-colors"
              >
                <q.icon size={18} className="text-[#212E61]" />
                <span className="text-[11px] font-semibold text-[#263044]">{q.label}</span>
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Compact Executive Operations & School Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <OverviewCard
          title="Active Visits Now"
          value={activeVisitsNow}
          description="Live caregiver visits in progress"
          iconBg="bg-[#212E61]/10 text-[#212E61]"
          icon={<Activity size={20} />}
          onClick={() => navigate("/admin/superadmin/attendance")}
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
                    Individual Learning Plans Active
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                <Link
                  to="/admin/superadmin/students"
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#212E61] text-white text-xs font-semibold hover:bg-[#1A2550] transition-colors"
                >
                  <Users size={15} />
                  Open Training Tracker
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
                  to="/admin/superadmin/attendance"
                  className="text-xs font-semibold text-[#212E61] hover:underline inline-flex items-center gap-1"
                >
                  Open Attendance <ArrowRight size={13} />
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
                  Academy Pass Rate: {academyCompletionRate === null ? "—" : `${academyCompletionRate}%`}
                </span>
              </div>
              <p className="text-sm text-[#475569] leading-relaxed max-w-3xl">
                Review incoming emergency notifications sent from Client and Caregiver Security Desks, update Nigeria Tier 1 to 5 rates and margins, audit caregiver clearances, or check transport requests.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <Link
                  to="/admin/superadmin/transport"
                  className="inline-flex items-center gap-1.5 h-11 px-4 rounded-xl bg-[#212E61] text-white text-xs font-semibold hover:bg-[#1A2550] transition-colors"
                >
                  <Truck size={15} />
                  Transport &amp; Logistics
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
                      Sign in as any staff, Head Master, HR, RN, Coordinator, Client, or Student with no password—your Super Admin session stays active so you can return anytime.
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
                    className="h-10 px-4 rounded-xl text-xs font-semibold border-[#FDE68A] bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A] gap-1.5"
                  >
                    <LogIn size={14} />
                    <span>{switchingSession ? "Opening..." : `Sign In As ${activeAuditPersona.roleLabel}`}</span>
                  </Button>
                </div>
              </div>

              {auditSwitchFeedback && (
                <div className="p-3 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] text-xs font-semibold">
                  {auditSwitchFeedback}
                </div>
              )}
            </div>

            <SystemArchitectureModule />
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
const ROLE_FILTER_TABS = [
  { id: "ALL", label: "All Users" },
  { id: "SUPER_ADMIN", label: "Super Admin" },
  { id: "HM", label: "Head Master (HM)" },
  { id: "RN", label: "RN Supervisors" },
  { id: "ADMIN", label: "Coordinators" },
  { id: "HR", label: "HR & Compliance" },
  { id: "CAREGIVER", label: "Caregivers" },
  { id: "ACADEMY_STUDENT", label: "Academy Students" },
  { id: "CLIENT", label: "Clients" },
] as const;

const DEFAULT_RANK_BY_ROLE: Record<string, string> = {
  SUPER_ADMIN: "Super Administrator",
  HM: "Academy Head Master (HM)",
  RN: "Registered Nurse Supervisor (RN)",
  ADMIN: "Branch Coordinator",
  HR: "HR & Compliance Manager",
  CAREGIVER: "Personal Care Assistant (PCA)",
  ACADEMY_STUDENT: "E-Academy Trainee",
  CLIENT: "Client / Family Sponsor",
  PATIENT: "Client / Family Member",
};

const CAREGIVER_RANK_CHOICES = [
  "Personal Care Assistant (PCA)",
  "Home Care Assistant (HCA)",
  "Senior Care Assistant I (SCA I)",
  "Senior Care Assistant II (SCA II)",
] as const;

const VALID_ACCESS_SUBTABS = new Set<"users" | "permissions" | "branches" | "release">([
  "users",
  "permissions",
  "branches",
  "release",
]);

function AccessControlManager({ user: superAdminUser }: any) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialEmailParam = searchParams.get("email") || searchParams.get("search") || "";
  const initialUidParam = searchParams.get("uid") || "";
  const tabParamRaw = String(searchParams.get("tab") || "users").toLowerCase();
  const resolvedTabParam = VALID_ACCESS_SUBTABS.has(tabParamRaw as any)
    ? (tabParamRaw as "users" | "permissions" | "branches" | "release")
    : "users";
  const dispatchHubs = useDispatchHubs();

  const [activeSubTab, setActiveSubTab] = useState<"users" | "permissions" | "branches" | "release">(resolvedTabParam);
  const [users, setUsers] = useState<any[]>([]);
  const [approvedStaffApps, setApprovedStaffApps] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState(initialEmailParam);
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [syncingApproved, setSyncingApproved] = useState(false);

  // Granular Role Permissions Matrix state
  const [rbacMatrix, setRbacMatrix] = useState<RbacPermissionMatrix>(() =>
    normalizeRbacMatrix(DEFAULT_RBAC_MATRIX)
  );
  const [rbacLoading, setRbacLoading] = useState(false);
  const [rbacSaving, setRbacSaving] = useState(false);
  const [rbacMeta, setRbacMeta] = useState<{ updatedBy?: string | null; updatedAt?: string | null }>({});
  const [rbacFeedback, setRbacFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    const loadPermissions = async () => {
      setRbacLoading(true);
      try {
        const fsSnap = await getDoc(doc(db, "settings", "rbac_permissions"));
        if (active && fsSnap.exists()) {
          const data = fsSnap.data() as any;
          if (data?.matrix) {
            setRbacMatrix(normalizeRbacMatrix(data.matrix));
            setRbacMeta({ updatedBy: data.updatedBy || null, updatedAt: data.updatedAt || null });
          }
        }
      } catch {
        // Fallback to backend SQLite copy
      }
      try {
        const token = await auth.currentUser?.getIdToken().catch(() => null);
        if (token) {
          const res = await fetch("/api/rbac/permissions", {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (res.ok) {
            const json = await res.json();
            if (active && json?.matrix) {
              setRbacMatrix(normalizeRbacMatrix(json.matrix));
              setRbacMeta({ updatedBy: json.updatedBy || null, updatedAt: json.updatedAt || null });
            }
          }
        }
      } catch {
        // non-fatal
      } finally {
        if (active) setRbacLoading(false);
      }
    };
    void loadPermissions();
    return () => {
      active = false;
    };
  }, []);

  const toggleMatrixPerm = (roleKey: MatrixRoleKey, permKey: MatrixPermissionKey) => {
    if (roleKey === "SUPER_ADMIN") return;
    setRbacFeedback(null);
    setRbacMatrix((prev) => ({
      ...prev,
      [roleKey]: {
        ...prev[roleKey],
        [permKey]: !prev[roleKey][permKey],
      },
    }));
  };

  const handleSaveRbacMatrix = async () => {
    setRbacSaving(true);
    setRbacFeedback(null);
    const normalized = normalizeRbacMatrix(rbacMatrix);
    const nowIso = new Date().toISOString();
    const actorEmail = superAdminUser?.email || auth.currentUser?.email || "superadmin";
    let savedFirestore = false;
    let savedServer = false;
    try {
      try {
        await setDoc(
          doc(db, "settings", "rbac_permissions"),
          {
            matrix: normalized,
            updatedBy: actorEmail,
            updatedAt: nowIso,
          },
          { merge: true }
        );
        savedFirestore = true;
      } catch (fsErr) {
        console.warn("Firestore RBAC save warning:", fsErr);
      }

      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (token) {
        const res = await fetch("/api/rbac/permissions", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ matrix: normalized }),
        });
        if (res.ok) {
          savedServer = true;
        }
      }

      if (!savedFirestore && !savedServer) {
        throw new Error("Could not save permissions right now. Please make sure you are signed in as Super Admin.");
      }

      setRbacMatrix(normalized);
      setRbacMeta({ updatedBy: actorEmail, updatedAt: nowIso });
      await logAudit(
        actorEmail,
        "RBAC_MATRIX_UPDATED",
        "Updated role permission rules for Admin, HR, HM, RN, and Caregiver roles.",
        "global"
      ).catch(() => {});
      setRbacFeedback({
        type: "ok",
        text: "Role permissions saved successfully.",
      });
    } catch (err: any) {
      setRbacFeedback({
        type: "err",
        text: err?.message || "Failed to save permissions. Please try again.",
      });
    } finally {
      setRbacSaving(false);
    }
  };

  const switchSubTab = (nextTab: "users" | "permissions" | "branches" | "release") => {
    setActiveSubTab(nextTab);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("tab", nextTab);
    nextParams.delete("action");
    nextParams.delete("role");
    setSearchParams(nextParams, { replace: true });
  };

  // Edit Form Fields
  const [targetFullName, setTargetFullName] = useState("");
  const [targetPhone, setTargetPhone] = useState("");
  const [targetRank, setTargetRank] = useState("");
  const [targetRole, setTargetRole] = useState("CAREGIVER");
  const [targetBranch, setTargetBranch] = useState("owerri");
  const [targetState, setTargetState] = useState("Imo State");
  const [targetStatus, setTargetStatus] = useState("active");
  const [isSaving, setIsSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [onboardingTarget, setOnboardingTarget] = useState<any | null>(null);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [deletingUserUid, setDeletingUserUid] = useState<string | null>(null);

  // Add Staff / User Modal State
  const [isAddUserOpen, setIsAddUserOpen] = useState(false);
  const [newFullName, setNewFullName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState("CAREGIVER");
  const [newRank, setNewRank] = useState("Personal Care Assistant (PCA)");
  const [newBranchId, setNewBranchId] = useState("owerri");
  const [newAssignedState, setNewAssignedState] = useState("Imo State");
  const [newPhone, setNewPhone] = useState("");
  const [newStatus, setNewStatus] = useState("active");
  const [creatingUser, setCreatingUser] = useState(false);
  const [createUserError, setCreateUserError] = useState("");

  // Dispatch Branches & Regions Manager State
  const [branchRegionFilter, setBranchRegionFilter] = useState<string>("ALL");
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [branchFormId, setBranchFormId] = useState("");
  const [branchFormLabel, setBranchFormLabel] = useState("");
  const [branchFormRegion, setBranchFormRegion] = useState<NigeriaRegion>("South East");
  const [branchFormAddress, setBranchFormAddress] = useState("");
  const [branchFormPhone, setBranchFormPhone] = useState("");
  const [branchFormCoordinator, setBranchFormCoordinator] = useState("");
  const [savingBranch, setSavingBranch] = useState(false);
  const [deletingBranchId, setDeletingBranchId] = useState<string | null>(null);
  const [confirmDeleteBranchId, setConfirmDeleteBranchId] = useState<string | null>(null);
  const [branchFeedback, setBranchFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Android APK Release Manager state
  const [apkUrl, setApkUrl] = useState("");
  const [apkVersion, setApkVersion] = useState("v2.8.4");
  const [apkNotes, setApkNotes] = useState(
    "Official VACS Android package for caregivers, families, RN supervisors, and Academy students."
  );
  const [savingApk, setSavingApk] = useState(false);
  const [apkFeedback, setApkFeedback] = useState<string | null>(null);

  // Pre-launch Clear Cache & Wipe Test Users state
  const [resetPhrase, setResetPhrase] = useState("");
  const [resettingLaunch, setResettingLaunch] = useState(false);
  const [resetReport, setResetReport] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/app/release")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.release) {
          setApkUrl(data.release.apkUrl || "");
          setApkVersion(data.release.apkVersion || "v2.8.4");
          if (data.release.releaseNotes) setApkNotes(data.release.releaseNotes);
        }
      })
      .catch(() => {});
  }, []);

  const handleSaveApkRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingApk(true);
    setApkFeedback(null);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        throw new Error("Please sign in with your Super Admin account to publish app releases.");
      }
      const releasePayload = {
        apkUrl: apkUrl.trim(),
        apkVersion: apkVersion.trim() || "v2.8.4",
        releaseNotes: apkNotes.trim(),
        updatedAt: new Date().toISOString(),
        updatedBy: superAdminUser?.email || "princewill.iwuoha@gmail.com",
      };
      const res = await safeJsonFetch("/api/superadmin/app-release", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(releasePayload),
      });
      if (!res.unavailable && !res.ok) {
        throw new Error(res.data?.error || "Could not update APK release.");
      }
      await setDoc(doc(db, "config", "app_release"), releasePayload, { merge: true }).catch(() => {});
      setApkFeedback("Official App Download link updated on /download.");
    } catch (err: any) {
      setApkFeedback(err?.message || "Failed to update APK release.");
    } finally {
      setSavingApk(false);
    }
  };

  const handlePrelaunchWipe = async () => {
    if (resetPhrase.trim() !== "RESET FOR LAUNCH") {
      setResetReport({
        type: "err",
        text: "Please type RESET FOR LAUNCH exactly before running the launch reset.",
      });
      return;
    }

    setResettingLaunch(true);
    setResetReport(null);

    let clearedBrowserCaches = 0;
    let clearedLocalKeys = 0;
    let clientFirestoreDeleted = 0;

    try {
      if (typeof window !== "undefined" && "caches" in window) {
        const cacheKeys = await window.caches.keys();
        clearedBrowserCaches = cacheKeys.length;
        await Promise.all(cacheKeys.map((k) => window.caches.delete(k)));
      }

      if (typeof window !== "undefined") {
        const removeMatching = (storage: Storage) => {
          const keysToRemove: string[] = [];
          for (let i = 0; i < storage.length; i++) {
            const k = storage.key(i);
            if (
              k &&
              (k.startsWith("vacs_") ||
                k.startsWith("academy_") ||
                k.startsWith("referral_") ||
                k.includes("demo"))
            ) {
              keysToRemove.push(k);
            }
          }
          keysToRemove.forEach((k) => storage.removeItem(k));
          clearedLocalKeys += keysToRemove.length;
        };
        removeMatching(window.localStorage);
        removeMatching(window.sessionStorage);
      }

      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        throw new Error("Super Admin Firebase sign-in token is required to wipe server test users.");
      }

      const res = await safeJsonFetch("/api/superadmin/prelaunch-reset", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ confirmationText: resetPhrase.trim() }),
      });
      let backendData: any = { firestoreServerCleared: false, sqliteCleared: {} };
      if (!res.unavailable) {
        if (!res.ok) {
          throw new Error(res.data?.error || "Pre-launch server wipe failed.");
        }
        backendData = res.data || backendData;
      }

      if (!backendData.firestoreServerCleared) {
        const usersSnap = await getDocs(collection(db, "users"));
        for (const uDoc of usersSnap.docs) {
          const email = String(uDoc.data()?.email || "").toLowerCase().trim();
          if (email !== "princewill.iwuoha@gmail.com") {
            await deleteDoc(uDoc.ref).catch(() => {});
            clientFirestoreDeleted += 1;
          }
        }
        const colsToSweep = [
          "clients",
          "shifts",
          "care_logs",
          "notifications",
          "invoices",
          "applications",
          "client_enrollments",
          "security_incidents",
          "activeShiftLocks",
          "payroll_shifts",
          "geo_checkins",
          "client_agreements",
          "payouts",
          "assets",
          "assessments",
          "referrals",
          "referral_payouts",
          "referral_audit_logs",
          "user_certifications",
        ];
        for (const colName of colsToSweep) {
          const snap = await getDocs(collection(db, colName)).catch(() => null);
          if (snap) {
            for (const d of snap.docs) {
              await deleteDoc(d.ref).catch(() => {});
              clientFirestoreDeleted += 1;
            }
          }
        }
      }

      const sqliteTotal = Object.values(
        (backendData.sqliteCleared || {}) as Record<string, number>
      ).reduce((sum, n) => sum + Number(n || 0), 0);
      const totalFs = Number(backendData.firestoreDeletedDocs || 0) + clientFirestoreDeleted;

      await logAudit(
        superAdminUser?.email || "princewill.iwuoha@gmail.com",
        "PRELAUNCH_CACHE_AND_TEST_USER_WIPE",
        `Super Admin cleared ${clearedBrowserCaches} cache buckets, ${clearedLocalKeys} local keys, ${sqliteTotal} SQLite test rows, and ${totalFs} Firestore test records while preserving princewill.iwuoha@gmail.com.`,
        "global"
      ).catch(() => {});

      setResetPhrase("");
      setResetReport({
        type: "ok",
        text: `Launch reset complete: cleared ${clearedBrowserCaches} cache buckets, ${clearedLocalKeys} browser test keys, ${sqliteTotal} database test rows, and ${totalFs} cloud test records. Your Super Admin account (princewill.iwuoha@gmail.com), website pages, rate card, and Academy lessons stayed intact.`,
      });
    } catch (err: any) {
      setResetReport({
        type: "err",
        text: err?.message || "Could not complete launch reset.",
      });
    } finally {
      setResettingLaunch(false);
    }
  };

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

    let fsApps: any[] = [];
    let sqlApps: any[] = [];
    const mergeApproved = () => {
      const byId = new Map<string, any>();
      for (const a of sqlApps) if (a?.id) byId.set(a.id, a);
      for (const a of fsApps) {
        if (!a?.id) continue;
        const prev = byId.get(a.id) || {};
        byId.set(a.id, {
          ...prev,
          ...a,
          applicantUid: a.applicantUid || prev.applicantUid || null,
        });
      }
      setApprovedStaffApps(
        Array.from(byId.values()).filter(
          (a: any) => String(a?.status || "").toUpperCase() === "APPROVED"
        )
      );
    };

    const unsubApps = onSnapshot(
      collection(db, "applications"),
      (snap) => {
        fsApps = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        mergeApproved();
      },
      () => {}
    );

    fetch("/api/applications")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.applications)) {
          sqlApps = data.applications;
          mergeApproved();
        }
      })
      .catch(() => {});

    return () => {
      unsubscribe();
      unsubApps();
    };
  }, []);

  useEffect(() => {
    const raw = String(searchParams.get("tab") || "").toLowerCase();
    if (VALID_ACCESS_SUBTABS.has(raw as any)) {
      setActiveSubTab(raw as "users" | "branches" | "release");
    } else if (!raw) {
      setActiveSubTab("users");
    }
  }, [searchParams]);

  useEffect(() => {
    const action = String(searchParams.get("action") || "").toLowerCase();
    if (action !== "add") return;
    const requestedRole = String(searchParams.get("role") || "CAREGIVER").toUpperCase();
    const mappedRole = requestedRole === "HEAD_MASTER" ? "HM" : requestedRole;
    const validRole = DEFAULT_RANK_BY_ROLE[mappedRole] ? mappedRole : "CAREGIVER";
    setActiveSubTab("users");
    setCreateUserError("");
    setNewRole(validRole);
    setNewRank(DEFAULT_RANK_BY_ROLE[validRole] || "Personal Care Assistant (PCA)");
    if (validRole === "RN" || validRole === "SUPER_ADMIN") {
      setNewBranchId("global");
      setNewAssignedState("ALL");
    } else {
      setNewBranchId("owerri");
      setNewAssignedState("Imo State");
    }
    setIsAddUserOpen(true);

    const cleaned = new URLSearchParams(searchParams);
    cleaned.delete("action");
    cleaned.delete("role");
    setSearchParams(cleaned, { replace: true });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (initialEmailParam) {
      setSearchTerm(initialEmailParam);
    }
  }, [initialEmailParam]);

  const handleSelectUser = (u: any) => {
    setSelectedUser(u);
    const isUserSuper =
      u?.isSuper || String(u?.email || "").toLowerCase().trim() === "princewill.iwuoha@gmail.com";
    const normRole = String(u?.role || "CAREGIVER").toUpperCase();
    const mappedRole = isUserSuper
      ? "SUPER_ADMIN"
      : normRole === "HEAD_MASTER"
      ? "HM"
      : normRole;
    setTargetFullName(u.fullName || u.full_name || "");
    setTargetPhone(u.phone || "");
    const rawRank = u.rank || u.requestedRank || DEFAULT_RANK_BY_ROLE[mappedRole] || mappedRole;
    setTargetRank(
      mappedRole === "CAREGIVER"
        ? CAREGIVER_RANK_CHOICES.find((c) => c === rawRank || rawRank.includes(c.split("(")[1]?.replace(")", "") || "")) ||
            String(rawRank)
        : rawRank
    );
    setTargetRole(mappedRole);
    const branchSlug = String(u.branchId || (isUserSuper ? "global" : "owerri")).toLowerCase();
    setTargetBranch(branchSlug);
    const rawAssignedState = String(u.assignedState || "").trim();
    const resolvedState =
      isUserSuper || rawAssignedState.toUpperCase() === "ALL" || branchSlug === "global"
        ? "ALL"
        : normalizeNigerianStateName(rawAssignedState) ||
          normalizeNigerianStateName(branchSlug) ||
          "Imo State";
    setTargetState(resolvedState);
    const rawStatus = String(u.status || "active").toLowerCase().trim();
    setTargetStatus(rawStatus === "active" ? "active" : rawStatus);
    setConfirmDeleteUid(null);
    setSuccessMessage("");
    setErrorMessage("");
  };

  useEffect(() => {
    if (users.length === 0) return;
    const normEmail = initialEmailParam.toLowerCase().trim();
    const normUid = initialUidParam.trim();
    if (!normEmail && !normUid) return;
    const match = users.find(
      (u) =>
        (normUid && (u.id === normUid || u.uid === normUid)) ||
        (normEmail && String(u.email || "").toLowerCase().trim() === normEmail)
    );
    if (match && (!selectedUser || selectedUser.id !== match.id)) {
      handleSelectUser(match);
    }
  }, [users, initialEmailParam, initialUidParam]);

  const unlinkedApprovedApps = useMemo(() => {
    const knownEmails = new Set(
      users.map((u) => String(u.email || "").toLowerCase().trim()).filter(Boolean)
    );
    const knownUids = new Set(users.map((u) => u.id).filter(Boolean));
    const knownAppIds = new Set(users.map((u) => u.applicationId).filter(Boolean));
    return approvedStaffApps.filter((a) => {
      const email = String(a?.email || "").toLowerCase().trim();
      const uid = String(a?.applicantUid || a?.uid || "").trim();
      if (uid && knownUids.has(uid)) return false;
      if (email && knownEmails.has(email)) return false;
      if (a?.id && knownAppIds.has(a.id)) return false;
      return Boolean(email || uid);
    });
  }, [users, approvedStaffApps]);

  const handleSyncApprovedApps = async () => {
    if (unlinkedApprovedApps.length === 0) return;
    setSyncingApproved(true);
    setSuccessMessage("");
    setErrorMessage("");
    let syncedCount = 0;
    try {
      const reviewerEmail = superAdminUser?.email || auth.currentUser?.email || "princewill.iwuoha@gmail.com";
      const idToken = await auth.currentUser?.getIdToken().catch(() => null);
      for (const app of unlinkedApprovedApps) {
        const targetUid = sanitizeFirestoreId(app.applicantUid || app.uid || app.id);
        const userPayload = buildCompleteApprovedUserPayload(app, targetUid, reviewerEmail, {
          nextStatus: "APPROVED",
          verifyGuarantors: String(app.guarantorStatus || "").toUpperCase() === "VERIFIED",
        });
        await setDoc(doc(db, "users", targetUid), userPayload, { merge: true });
        await setDoc(
          doc(db, "applications", app.id),
          { applicantUid: targetUid, updatedAt: new Date().toISOString() },
          { merge: true }
        ).catch(() => {});
        if (idToken) {
          await fetch("/api/superadmin/users/sync", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              uid: targetUid,
              email: userPayload.email,
              fullName: userPayload.fullName,
              phone: userPayload.phone,
              role: userPayload.role,
              rank: userPayload.rank,
              status: "ACTIVE",
              accountStatus: "active",
              branchId: userPayload.branchId,
              applicationId: app.id,
            }),
          }).catch(() => {});
        }
        syncedCount += 1;
      }
      setSuccessMessage(`Synced ${syncedCount} approved staff account${syncedCount === 1 ? "" : "s"} into Users & Roles.`);
    } catch (err: any) {
      setErrorMessage("Could not sync approved staff: " + (err?.message || "Please try again."));
    } finally {
      setSyncingApproved(false);
    }
  };

  const isProtectedRootCeo = (target: any) => {
    const tEmail = String(target?.email || "").toLowerCase().trim();
    const tId = String(target?.id || target?.uid || "").trim();
    return (
      tEmail === "princewill.iwuoha@gmail.com" ||
      tId === "admin-1" ||
      (Boolean(superAdminUser?.uid) && tId === superAdminUser.uid)
    );
  };

  const handleDeleteUserAccount = async (targetUser: any) => {
    if (!targetUser?.id) return;
    const targetEmail = String(targetUser.email || "").toLowerCase().trim();
    if (isProtectedRootCeo(targetUser)) {
      setErrorMessage("The primary Super Admin (CEO) account cannot be deleted.");
      setConfirmDeleteUid(null);
      return;
    }

    setDeletingUserUid(targetUser.id);
    setSuccessMessage("");
    setErrorMessage("");
    const displayName = targetUser.fullName || targetUser.full_name || targetEmail || targetUser.id;
    try {
      // 1. Delete Firestore profile first (primary source of truth)
      await deleteDoc(doc(db, "users", targetUser.id));

      // 2. Clean up unique username, referral code index, and student certification/plan docs
      const unameKey = String(targetUser.usernameKey || targetUser.username || "").toLowerCase().trim();
      const refCode = String(targetUser.referralCode || "").toUpperCase().trim();
      if (unameKey) {
        await deleteDoc(doc(db, "usernames", unameKey)).catch(() => {});
      }
      if (refCode) {
        await deleteDoc(doc(db, "referralCodes", refCode)).catch(() => {});
      }
      await deleteDoc(doc(db, "user_certifications", targetUser.id)).catch(() => {});
      await deleteDoc(doc(db, "academy_learner_plans", targetUser.id)).catch(() => {});

      // 3. Remove matching SQLite user, HR/HM/student records, ID cards & applications
      let serverWarning = "";
      let authDeleted = false;
      const idToken = await auth.currentUser?.getIdToken().catch(() => null);
      if (idToken) {
        const res = await fetch(
          `/api/superadmin/users/${encodeURIComponent(targetUser.id)}?email=${encodeURIComponent(targetEmail)}`,
          {
            method: "DELETE",
            headers: { Authorization: `Bearer ${idToken}` },
          }
        ).catch(() => null);
        if (!res) {
          serverWarning = " (Server database cleanup could not be reached.)";
        } else {
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            serverWarning = ` (Server cleanup warning: ${data?.error || `HTTP ${res.status}`})`;
          } else {
            authDeleted = Boolean(data?.authDeleted);
          }
        }
      }

      // 4. Reflect removal immediately in UI state
      setUsers((prev) => prev.filter((u) => u.id !== targetUser.id));
      if (targetEmail) {
        setApprovedStaffApps((prev) =>
          prev.filter((a: any) => String(a?.email || "").toLowerCase().trim() !== targetEmail)
        );
      }

      await logAudit(
        superAdminUser?.email || "princewill.iwuoha@gmail.com",
        "STAFF_OR_USER_DELETED",
        `CEO / Super Admin permanently deleted account: ${displayName} (${targetEmail || targetUser.id}, role: ${targetUser.role || "USER"})`,
        targetUser.branchId || "owerri"
      ).catch(() => {});

      setConfirmDeleteUid(null);
      if (selectedUser?.id === targetUser.id) {
        setSelectedUser(null);
      }
      setSuccessMessage(
        `Removed "${displayName}" from VACS records${authDeleted ? " and sign-in." : " (portal access revoked immediately)."}${serverWarning}`
      );
    } catch (err: any) {
      setErrorMessage(
        "Failed to delete account: " +
          (err?.code === "permission-denied"
            ? "Permission denied by security rules. Make sure you are signed in with the Super Admin account."
            : err?.message || "Please try again.")
      );
    } finally {
      setDeletingUserUid(null);
    }
  };

  const handleUpdatePrivilege = async () => {
    if (!selectedUser) return;
    const cleanEmail = String(selectedUser.email || "").toLowerCase().trim();
    const isProtectedSuper =
      cleanEmail === "princewill.iwuoha@gmail.com" || selectedUser.id === superAdminUser?.uid;

    if (isProtectedSuper && (targetRole !== "SUPER_ADMIN" || targetStatus !== "active")) {
      setErrorMessage("The root Super Admin account must remain active with Super Admin clearance.");
      return;
    }

    setIsSaving(true);
    setSuccessMessage("");
    setErrorMessage("");
    try {
      const userRef = doc(db, "users", selectedUser.id);
      const isSuperSet = targetRole === "SUPER_ADMIN";
      const finalRole = isSuperSet ? "ADMIN" : targetRole;
      const cleanName = targetFullName.trim() || selectedUser.fullName || selectedUser.full_name || "VACS Staff";
      const cleanPhone = targetPhone.trim();
      const cleanRank = targetRank.trim() || DEFAULT_RANK_BY_ROLE[targetRole] || finalRole;

      const resolvedAssignedState =
        isSuperSet || targetState === "ALL" || targetBranch === "global"
          ? "ALL"
          : normalizeNigerianStateName(targetState) ||
            normalizeNigerianStateName(targetBranch) ||
            "Imo State";
      const derivedSubRole =
        finalRole === "ADMIN" && !isSuperSet
          ? "STATE_COORDINATOR"
          : finalRole === "CLIENT"
          ? selectedUser.subRole || "CARE_RECIPIENT"
          : finalRole;

      const upData: any = {
        fullName: cleanName,
        full_name: cleanName,
        phone: cleanPhone,
        rank: cleanRank,
        role: finalRole,
        subRole: derivedSubRole,
        isSuper: isSuperSet,
        branchId: targetBranch,
        assignedState: resolvedAssignedState,
        assignedStates: resolvedAssignedState === "ALL" ? ["ALL"] : [resolvedAssignedState],
        status: targetStatus,
        verificationStatus:
          targetStatus === "active"
            ? "VERIFIED"
            : selectedUser.verificationStatus || "PENDING",
        updatedAt: new Date().toISOString(),
      };

      await setDoc(userRef, upData, { merge: true });

      const idToken = await auth.currentUser?.getIdToken().catch(() => null);
      if (idToken && selectedUser.email) {
        const mappedServerStatus =
          targetStatus === "active"
            ? "ACTIVE"
            : targetStatus === "locked_pending_review"
            ? "PENDING"
            : "SUSPENDED";
        await fetch("/api/superadmin/users/sync", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            uid: selectedUser.id,
            email: selectedUser.email,
            fullName: cleanName,
            phone: cleanPhone,
            role: finalRole,
            rank: cleanRank,
            status: mappedServerStatus,
            accountStatus: targetStatus,
            branchId: targetBranch,
            assignedState: resolvedAssignedState,
            applicationId: selectedUser.applicationId,
          }),
        }).catch(() => {});

        await fetch(`/api/superadmin/users/${encodeURIComponent(selectedUser.id)}/access`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            email: selectedUser.email,
            role: finalRole,
            isSuper: isSuperSet,
            branchId: targetBranch,
            assignedState: resolvedAssignedState,
            subRole: derivedSubRole,
            status: mappedServerStatus,
          }),
        }).catch(() => {});
      }

      if (
        selectedUser.applicationId &&
        ["ADMIN", "HR", "RN", "HM", "CAREGIVER"].includes(finalRole)
      ) {
        await setDoc(
          doc(db, "applications", selectedUser.applicationId),
          {
            fullName: cleanName,
            phone: cleanPhone,
            role: finalRole,
            branchId: targetBranch,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        ).catch(() => {});
      }

      await logAudit(
        superAdminUser?.email || "princewill.iwuoha@gmail.com",
        "PRIVILEGE_AND_PROFILE_UPDATED",
        `User ${selectedUser.email || selectedUser.id} updated (${cleanName}, role: ${targetRole}, rank: ${cleanRank}, branch: ${targetBranch.toUpperCase()}, status: ${targetStatus}).`,
        targetBranch
      );

      setSuccessMessage("Staff profile, role, and dispatch hub saved.");
      setSelectedUser({
        ...selectedUser,
        ...upData,
        role: finalRole,
        isSuper: isSuperSet,
      });
    } catch (err: any) {
      setErrorMessage("Failed to update user profile: " + (err?.message || "Please try again."));
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateUserAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateUserError("");
    const cleanEmail = newEmail.toLowerCase().trim();
    const cleanName = newFullName.trim();
    if (!cleanName || !cleanEmail || !cleanEmail.includes("@")) {
      setCreateUserError("Please enter a valid full name and email address.");
      return;
    }
    if (newPassword.trim().length < 6) {
      setCreateUserError("Password must be at least 6 characters.");
      return;
    }

    setCreatingUser(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        throw new Error("Please sign in with your Super Admin account to add staff or users.");
      }

      const isSuperSet = newRole === "SUPER_ADMIN";
      const actualRole = isSuperSet ? "ADMIN" : newRole;
      const cleanRank = newRank.trim() || DEFAULT_RANK_BY_ROLE[newRole] || actualRole;
      const resolvedNewState =
        isSuperSet || newAssignedState === "ALL" || newBranchId === "global"
          ? "ALL"
          : normalizeNigerianStateName(newAssignedState) ||
            normalizeNigerianStateName(newBranchId) ||
            "Imo State";
      const derivedNewSubRole =
        actualRole === "ADMIN" && !isSuperSet
          ? "STATE_COORDINATOR"
          : actualRole === "CLIENT"
          ? "CARE_RECIPIENT"
          : actualRole === "PATIENT"
          ? "CARE_RECIPIENT"
          : actualRole;

      const apiCreate = await safeJsonFetch("/api/superadmin/users/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          fullName: cleanName,
          email: cleanEmail,
          password: newPassword.trim(),
          role: actualRole,
          rank: cleanRank,
          branchId: newBranchId,
          assignedState: resolvedNewState,
          subRole: derivedNewSubRole,
          isSuper: isSuperSet,
          phone: newPhone.trim(),
          status: newStatus,
        }),
      });

      if (!apiCreate.unavailable && apiCreate.status === 400) {
        throw new Error(apiCreate.data?.error || "Please check the staff name and email address.");
      }

      let rawCreatedUid = apiCreate.ok ? String(apiCreate.data?.user?.uid || "") : "";
      let authProvisioned = Boolean(apiCreate.ok && apiCreate.data?.authProvisioned);

      // Mirror the working /apply flow: whenever the Express route is unavailable, returns an error,
      // or Admin Auth SDK lacks IAM permissions, create real Firebase Auth login credentials directly
      // via an isolated secondary Firebase App so the current Super Admin stays signed in.
      if (!authProvisioned) {
        const secondaryAppName = `VACSProvision_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
        const secondaryAuth = getAuth(secondaryApp);
        try {
          try {
            const cred = await createUserWithEmailAndPassword(
              secondaryAuth,
              cleanEmail,
              newPassword.trim()
            );
            rawCreatedUid = cred.user.uid;
            authProvisioned = true;
            await updateProfile(cred.user, { displayName: cleanName.slice(0, 100) }).catch(() => {});
          } catch (authErr: any) {
            const code = String(authErr?.code || authErr?.message || "");
            if (code.includes("email-already-in-use")) {
              try {
                const existingCred = await signInWithEmailAndPassword(
                  secondaryAuth,
                  cleanEmail,
                  newPassword.trim()
                );
                rawCreatedUid = existingCred.user.uid;
                authProvisioned = true;
              } catch {
                const existingSnap = await getDocs(
                  query(collection(db, "users"), where("email", "==", cleanEmail), limit(1))
                ).catch(() => null);
                if (existingSnap && !existingSnap.empty) {
                  rawCreatedUid = existingSnap.docs[0].id;
                  authProvisioned = true;
                } else {
                  throw new Error(
                    "An account with this email already exists in Firebase Sign-In with a different password. Enter their current password to link their staff record, or use another email."
                  );
                }
              }
            } else if (code.includes("invalid-email")) {
              throw new Error("Please enter a valid email address.");
            } else if (code.includes("weak-password")) {
              throw new Error("Password must be at least 6 characters.");
            } else if (!rawCreatedUid) {
              throw new Error(authErr?.message || "Could not create login credentials for this user.");
            }
          }
        } finally {
          await signOut(secondaryAuth).catch(() => {});
          await deleteApp(secondaryApp).catch(() => {});
        }
      }

      if (!rawCreatedUid) {
        throw new Error("Could not assign an account ID for this user.");
      }

      const data = { authProvisioned };
      const createdUid = sanitizeFirestoreId(rawCreatedUid);
      const userDocPayload: Record<string, any> = {
        uid: createdUid,
        fullName: cleanName,
        full_name: cleanName,
        email: cleanEmail,
        phone: newPhone.trim(),
        role: actualRole,
        subRole: derivedNewSubRole,
        isSuper: isSuperSet,
        rank: cleanRank,
        branchId: newBranchId,
        assignedState: resolvedNewState,
        assignedStates: resolvedNewState === "ALL" ? ["ALL"] : [resolvedNewState],
        status: newStatus,
        verificationStatus: newStatus === "active" ? "VERIFIED" : "PENDING",
        userType: actualRole === "CLIENT" || actualRole === "PATIENT" || actualRole === "ACADEMY_STUDENT" ? "PUBLIC" : "STAFF",
        createdBy: superAdminUser?.email || "princewill.iwuoha@gmail.com",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      if (
        !data.authProvisioned &&
        newStatus === "active" &&
        ["ADMIN", "HR", "RN", "HM", "CAREGIVER"].includes(actualRole)
      ) {
        const manualAppId = sanitizeFirestoreId(`manual_${createdUid}`);
        userDocPayload.applicationId = manualAppId;
        await setDoc(
          doc(db, "applications", manualAppId),
          {
            id: manualAppId,
            fullName: cleanName,
            email: cleanEmail,
            phone: newPhone.trim(),
            role: actualRole,
            requestedRole: actualRole,
            requestedRank: cleanRank,
            rankLabel: cleanRank,
            branchId: newBranchId,
            stateLga: resolvedNewState === "ALL" ? "National / All Hubs" : resolvedNewState,
            status: "APPROVED",
            reviewedBy: superAdminUser?.email || "princewill.iwuoha@gmail.com",
            reviewedAt: new Date().toISOString(),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        ).catch(() => {});
      }

      await setDoc(doc(db, "users", createdUid), userDocPayload, { merge: true });
      await fetch(`/api/superadmin/users/${encodeURIComponent(createdUid)}/access`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          email: cleanEmail,
          role: actualRole,
          isSuper: isSuperSet,
          branchId: newBranchId,
          assignedState: resolvedNewState,
          subRole: derivedNewSubRole,
          status: newStatus === "active" ? "ACTIVE" : "PENDING",
        }),
      }).catch(() => {});

      await logAudit(
        superAdminUser?.email || "princewill.iwuoha@gmail.com",
        "SUPER_ADMIN_CREATED_USER",
        `Super Admin created ${newRole} account for ${cleanName} (${cleanEmail}) at ${newBranchId.toUpperCase()} hub.`,
        newBranchId
      ).catch(() => {});

      setIsAddUserOpen(false);
      switchSubTab("users");
      setNewFullName("");
      setNewEmail("");
      setNewPhone("");
      setNewPassword("");
      setRoleFilter("ALL");
      setSearchTerm(cleanEmail);
      handleSelectUser({ id: createdUid, ...userDocPayload });
      setSuccessMessage(
        `Created ${cleanName} (${cleanEmail}) with ${newRole} access. They can sign in right away with their email and assigned password.`
      );
    } catch (err: any) {
      setCreateUserError(err?.message || "Failed to add user.");
    } finally {
      setCreatingUser(false);
    }
  };

  const startEditBranch = (hub: VacsDispatchHub) => {
    setEditingBranchId(hub.id);
    setBranchFormId(hub.id);
    setBranchFormLabel(hub.label);
    setBranchFormRegion(hub.region || "South East");
    setBranchFormAddress(hub.address || "");
    setBranchFormPhone(hub.phone || "");
    setBranchFormCoordinator(hub.leadCoordinator || "");
    setBranchFeedback(null);
  };

  const resetBranchForm = () => {
    setEditingBranchId(null);
    setBranchFormId("");
    setBranchFormLabel("");
    setBranchFormRegion("South East");
    setBranchFormAddress("");
    setBranchFormPhone("");
    setBranchFormCoordinator("");
  };

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setBranchFeedback(null);
    const derivedId = (editingBranchId || branchFormId || branchFormLabel)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 48);
    const cleanLabel = branchFormLabel.trim();

    if (!derivedId || !cleanLabel) {
      setBranchFeedback({
        type: "err",
        text: "Please provide a branch name (and optional short hub ID).",
      });
      return;
    }

    setSavingBranch(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        throw new Error("Please sign in with your Super Admin account to manage branches.");
      }

      const payloadHub: VacsDispatchHub = {
        id: derivedId,
        label: cleanLabel,
        region: branchFormRegion,
        address: branchFormAddress.trim(),
        phone: branchFormPhone.trim(),
        leadCoordinator: branchFormCoordinator.trim(),
        isCustom: true,
      };

      const res = await safeJsonFetch("/api/superadmin/branches", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(payloadHub),
      });
      if (!res.unavailable && !res.ok) {
        throw new Error(res.data?.error || "Could not save dispatch branch.");
      }

      const existingCustom = getStoredCustomBranches().filter(
        (b) => b.id.toLowerCase() !== derivedId
      );
      const nextCustom = [...existingCustom, payloadHub];
      saveStoredCustomBranches(nextCustom);

      await setDoc(
        doc(db, "config", "dispatch_branches"),
        {
          branches: nextCustom,
          updatedAt: new Date().toISOString(),
          updatedBy: superAdminUser?.email || "princewill.iwuoha@gmail.com",
        },
        { merge: true }
      ).catch(() => {});

      await syncDispatchHubsFromServer(true);

      await logAudit(
        superAdminUser?.email || "princewill.iwuoha@gmail.com",
        editingBranchId ? "DISPATCH_BRANCH_UPDATED" : "DISPATCH_BRANCH_CREATED",
        `Super Admin ${editingBranchId ? "updated" : "added"} branch "${cleanLabel}" (${derivedId}, ${branchFormRegion}).`,
        derivedId
      ).catch(() => {});

      setBranchFeedback({
        type: "ok",
        text: `${editingBranchId ? "Updated" : "Added"} dispatch hub "${cleanLabel}" in ${branchFormRegion}. All intake and staff forms updated immediately.`,
      });
      resetBranchForm();
    } catch (err: any) {
      setBranchFeedback({
        type: "err",
        text: err?.message || "Failed to save branch.",
      });
    } finally {
      setSavingBranch(false);
    }
  };

  const handleDeleteBranch = async (branchId: string) => {
    const cleanId = branchId.toLowerCase().trim();
    if (!cleanId || cleanId === "owerri") {
      setBranchFeedback({
        type: "err",
        text: "The primary Owerri HQ hub cannot be removed.",
      });
      setConfirmDeleteBranchId(null);
      return;
    }

    setDeletingBranchId(cleanId);
    setBranchFeedback(null);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        throw new Error("Please sign in with your Super Admin account to delete branches.");
      }

      const res = await safeJsonFetch(`/api/superadmin/branches/${encodeURIComponent(cleanId)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!res.unavailable && !res.ok) {
        throw new Error(res.data?.error || "Could not delete dispatch branch.");
      }

      const nextCustom = getStoredCustomBranches().filter(
        (b) => b.id.toLowerCase() !== cleanId
      );
      saveStoredCustomBranches(nextCustom);

      await setDoc(
        doc(db, "config", "dispatch_branches"),
        {
          branches: nextCustom,
          updatedAt: new Date().toISOString(),
          updatedBy: superAdminUser?.email || "princewill.iwuoha@gmail.com",
        },
        { merge: true }
      ).catch(() => {});

      await syncDispatchHubsFromServer(true);

      await logAudit(
        superAdminUser?.email || "princewill.iwuoha@gmail.com",
        "DISPATCH_BRANCH_DELETED",
        `Super Admin removed custom dispatch branch (${cleanId}).`,
        "owerri"
      ).catch(() => {});

      setConfirmDeleteBranchId(null);
      if (editingBranchId === cleanId) resetBranchForm();
      setBranchFeedback({
        type: "ok",
        text: `Removed custom branch "${cleanId}".`,
      });
    } catch (err: any) {
      setBranchFeedback({
        type: "err",
        text: err?.message || "Failed to delete branch.",
      });
    } finally {
      setDeletingBranchId(null);
    }
  };

  const resolveDisplayRole = (u: any) => {
    const isUserSuper =
      u?.isSuper || String(u?.email || "").toLowerCase().trim() === "princewill.iwuoha@gmail.com";
    if (isUserSuper) return "SUPER_ADMIN";
    const norm = String(u?.role || "CAREGIVER").toUpperCase();
    return norm === "HEAD_MASTER" ? "HM" : norm;
  };

  const roleCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: users.length };
    for (const u of users) {
      const r = resolveDisplayRole(u);
      counts[r] = (counts[r] || 0) + 1;
      if (r === "PATIENT") {
        counts.CLIENT = (counts.CLIENT || 0) + 1;
      }
    }
    return counts;
  }, [users]);

  const filteredUsers = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    return users.filter((u) => {
      const r = resolveDisplayRole(u);
      const matchesRole =
        roleFilter === "ALL"
          ? true
          : roleFilter === "CLIENT"
          ? r === "CLIENT" || r === "PATIENT"
          : r === roleFilter;
      if (!matchesRole) return false;
      if (!term) return true;
      const text = `${u.fullName || u.full_name || ""} ${u.email || ""} ${r} ${u.rank || ""} ${u.requestedRole || ""} ${u.requestedRank || ""} ${u.branchId || ""} ${u.phone || ""}`.toLowerCase();
      return text.includes(term);
    });
  }, [users, roleFilter, searchTerm]);

  const filteredBranches = useMemo(() => {
    if (branchRegionFilter === "ALL") return dispatchHubs;
    return dispatchHubs.filter((b) => b.region === branchRegionFilter);
  }, [dispatchHubs, branchRegionFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#263044] tracking-tight">
            Users, Roles &amp; Dispatch Hubs
          </h2>
          <p className="text-[#667085] text-sm font-medium mt-1">
            Add or edit RN Supervisors, Head Masters, State Coordinators, HR, caregivers, and clients, manage regional hubs, or publish the Android app link.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => {
            setCreateUserError("");
            setIsAddUserOpen(true);
          }}
          className="h-11 px-4 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-sm font-semibold gap-2 shrink-0"
        >
          <Plus size={16} />
          Add Staff / User
        </Button>
      </div>

      {/* Section Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Roles, branches, and app release views"
        className="inline-flex flex-wrap items-center gap-1 p-1.5 bg-[#F1F5F9] border border-[#E6EAF0] rounded-xl"
      >
        {[
          { id: "users", label: "Users & Roles", count: users.length },
          { id: "permissions", label: "Permissions Matrix", count: MATRIX_PERMISSIONS.length },
          { id: "branches", label: "Dispatch Branches & Regions", count: dispatchHubs.length },
          { id: "release", label: "App Release & Launch Reset" },
        ].map((tab) => {
          const isActive = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => switchSubTab(tab.id as "users" | "permissions" | "branches" | "release")}
              className={cn(
                "px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer flex items-center gap-2 min-h-[40px]",
                isActive
                  ? "bg-[#212E61] text-white shadow-sm"
                  : "text-[#667085] hover:text-[#263044] hover:bg-white/70"
              )}
            >
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <span
                  className={cn(
                    "px-2 py-0.5 rounded-md text-[11px] font-bold tabular-nums",
                    isActive ? "bg-white/15 text-white" : "bg-white text-[#212E61]"
                  )}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeSubTab === "users" && (
        <>
          {successMessage && (
            <div className="p-3.5 bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] rounded-xl text-xs font-semibold flex items-center gap-2">
              <CheckCircle size={16} className="shrink-0" />
              <span className="min-w-0 break-words">{successMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div className="p-3.5 bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] rounded-xl text-xs font-semibold flex items-center gap-2">
              <ShieldAlert size={16} className="shrink-0" />
              <span className="min-w-0 break-words">{errorMessage}</span>
            </div>
          )}

          {unlinkedApprovedApps.length > 0 && (
            <div className="bg-[#FEF3C7] border border-[#FDE68A] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#92400E]">
                  {unlinkedApprovedApps.length} approved staff applicant
                  {unlinkedApprovedApps.length === 1 ? " is" : "s are"} missing from Users &amp; Roles
                </p>
                <p className="text-xs text-[#92400E]/90 mt-0.5">
                  Sync them now so their role, hub, and sign-in profile appear in this directory right away.
                </p>
              </div>
              <Button
                type="button"
                disabled={syncingApproved}
                onClick={handleSyncApprovedApps}
                className="h-10 px-4 rounded-xl text-xs font-semibold shrink-0"
              >
                {syncingApproved
                  ? "Syncing Staff..."
                  : `Sync ${unlinkedApprovedApps.length} to Users & Roles`}
              </Button>
            </div>
          )}

          {/* Role Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {ROLE_FILTER_TABS.map((f) => {
              const count = roleCounts[f.id] || 0;
              const isSelected = roleFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setRoleFilter(f.id)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer flex items-center gap-1.5",
                    isSelected
                      ? "bg-[#212E61] text-white border-[#212E61]"
                      : "bg-white text-[#667085] border-[#E6EAF0] hover:text-[#263044]"
                  )}
                >
                  <span>{f.label}</span>
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums",
                      isSelected ? "bg-white/20 text-white" : "bg-[#F7F8FA] text-[#263044]"
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            {/* User list pane */}
            <div className="lg:col-span-2 space-y-5 min-w-0">
              <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5 space-y-3">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#667085]">
                  Search All Accounts (RN, Head Master, Coordinators, Caregivers, Clients)
                </label>
                <div className="relative">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#667085]" size={16} />
                  <input
                    type="text"
                    placeholder="Search by name, email, role, phone, or branch..."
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
                    No matching accounts in this role or search filter.
                  </div>
                ) : (
                  <div className="divide-y divide-[#E6EAF0]">
                    {filteredUsers.map((u) => {
                      const isUserSuper = isProtectedRootCeo(u);
                      const displayRole = resolveDisplayRole(u);
                      const isUserSelected = selectedUser?.id === u.id;
                      const statusLower = String(u.status || "active").toLowerCase();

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
                              {(u.rank || u.phone) && (
                                <p className="text-[11px] text-[#667085] truncate mt-0.5">
                                  {[u.rank, u.phone].filter(Boolean).join(" · ")}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={cn(
                                "px-2.5 py-1 text-xs font-semibold rounded-md border",
                                statusLower === "active"
                                  ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                                  : statusLower.includes("pending")
                                  ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                                  : "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                              )}
                            >
                              {statusLower === "active"
                                ? "active"
                                : statusLower === "permanently_terminated"
                                ? "deactivated"
                                : u.status}
                            </span>

                            <span
                              className={cn(
                                "px-2.5 py-1 text-xs font-semibold rounded-md border",
                                displayRole === "SUPER_ADMIN"
                                  ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                                  : displayRole === "HM"
                                  ? "bg-[#F3E8FF] text-[#6B21A8] border-[#E9D5FF]"
                                  : displayRole === "ADMIN" || displayRole === "RN" || displayRole === "HR"
                                  ? "bg-[#EEF6F6] text-[#212E61] border-[#A3C7CF]"
                                  : "bg-[#F7F8FA] text-[#667085] border-[#E6EAF0]"
                              )}
                            >
                              {displayRole || "CAREGIVER"}
                            </span>

                            {(u.requestedRank === "COORDINATOR" || u.requestedRole === "ADMIN") &&
                              displayRole !== "ADMIN" &&
                              displayRole !== "SUPER_ADMIN" && (
                                <span className="px-2.5 py-1 text-xs font-semibold rounded-md border bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]">
                                  Requested: Coordinator
                                </span>
                              )}

                            {(u.requestedRole === "HM" || u.requestedRank === "HM") &&
                              displayRole !== "HM" &&
                              displayRole !== "SUPER_ADMIN" && (
                                <span className="px-2.5 py-1 text-xs font-semibold rounded-md border bg-[#F3E8FF] text-[#6B21A8] border-[#E9D5FF]">
                                  Requested: Head Master
                                </span>
                              )}

                            <span className="text-xs text-[#667085] font-medium">
                              Hub: {(u.branchId || "owerri").toUpperCase()}
                            </span>

                            {!isUserSuper && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const destPath = startSuperViewAs(u);
                                  void logAudit(
                                    superAdminUser?.email || "princewill.iwuoha@gmail.com",
                                    "SUPER_ADMIN_VIEW_AS_START",
                                    `Super Admin signed in as ${u.email || u.id} (${displayRole}) with no password`,
                                    u.branchId || "owerri"
                                  ).catch(() => {});
                                  navigate(destPath);
                                }}
                                title={`Open ${displayRole} dashboard as this user (no password)`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#FDE68A] bg-[#FEF3C7] text-xs font-semibold text-[#92400E] hover:bg-[#FDE68A] cursor-pointer"
                              >
                                <LogIn size={12} />
                                Sign In As
                              </button>
                            )}

                            {!isUserSuper && (
                              confirmDeleteUid === u.id ? (
                                <div
                                  className="flex items-center gap-1.5"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    disabled={deletingUserUid === u.id}
                                    onClick={() => handleDeleteUserAccount(u)}
                                    className="px-2.5 py-1 rounded-md bg-[#991B1B] text-white text-xs font-semibold hover:bg-[#7F1D1D] cursor-pointer disabled:opacity-60"
                                  >
                                    {deletingUserUid === u.id ? "Deleting..." : "Confirm"}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={deletingUserUid === u.id}
                                    onClick={() => setConfirmDeleteUid(null)}
                                    className="px-2 py-1 rounded-md border border-[#E6EAF0] bg-white text-xs font-semibold text-[#667085] hover:text-[#263044] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setConfirmDeleteUid(u.id);
                                  }}
                                  title="Delete account"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#FECACA] bg-white text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2] cursor-pointer"
                                >
                                  <Trash2 size={12} />
                                  Delete
                                </button>
                              )
                            )}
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
                      Edit Staff &amp; User Profile
                    </h3>
                    <p className="text-xs text-[#667085]">
                      Change name, role (RN, Head Master, Coordinator, HR, Caregiver), hub, or status.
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

                  {errorMessage && (
                    <div className="p-3.5 bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] rounded-xl text-xs font-semibold flex items-center gap-2">
                      <ShieldAlert size={16} className="shrink-0" />
                      <span className="min-w-0 break-words">{errorMessage}</span>
                    </div>
                  )}

                  {/* Form inputs */}
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                        Full Name
                      </label>
                      <input
                        type="text"
                        value={targetFullName}
                        onChange={(e) => setTargetFullName(e.target.value)}
                        placeholder="Full name"
                        className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044] outline-none focus:border-[#212E61]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                        Phone Number
                      </label>
                      <input
                        type="text"
                        value={targetPhone}
                        onChange={(e) => setTargetPhone(e.target.value)}
                        placeholder="+234..."
                        className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044] outline-none focus:border-[#212E61]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                        Assign System Role
                      </label>
                      <select
                        value={targetRole}
                        onChange={(e) => {
                          const nextR = e.target.value;
                          setTargetRole(nextR);
                          if (nextR === "CAREGIVER") {
                            if (!CAREGIVER_RANK_CHOICES.includes(targetRank as any)) {
                              setTargetRank(DEFAULT_RANK_BY_ROLE.CAREGIVER);
                            }
                          } else if (nextR === "SUPER_ADMIN") {
                            setTargetBranch("global");
                            setTargetState("ALL");
                            setTargetRank(DEFAULT_RANK_BY_ROLE.SUPER_ADMIN);
                          } else if (
                            !targetRank ||
                            Object.values(DEFAULT_RANK_BY_ROLE).includes(targetRank) ||
                            CAREGIVER_RANK_CHOICES.includes(targetRank as any)
                          ) {
                            setTargetRank(DEFAULT_RANK_BY_ROLE[nextR] || nextR);
                          }
                        }}
                        className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044] outline-none focus:border-[#212E61]"
                      >
                        <option value="SUPER_ADMIN">Super Admin</option>
                        <option value="HM">Academy Head Master (HM)</option>
                        <option value="RN">RN Supervisor</option>
                        <option value="ADMIN">State Coordinator (Admin)</option>
                        <option value="HR">HR &amp; Compliance Manager</option>
                        <option value="CAREGIVER">Caregiver (PCA / HCA / SCA)</option>
                        <option value="ACADEMY_STUDENT">E-Academy Student</option>
                        <option value="CLIENT">Client / Family Sponsor</option>
                        <option value="PATIENT">Client / Family Member</option>
                        {![
                          "SUPER_ADMIN",
                          "HM",
                          "RN",
                          "ADMIN",
                          "HR",
                          "CAREGIVER",
                          "ACADEMY_STUDENT",
                          "CLIENT",
                          "PATIENT",
                        ].includes(targetRole) && (
                          <option value={targetRole}>{targetRole}</option>
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                        {targetRole === "CAREGIVER" ? "Caregiver Rank" : "Rank / Job Title"}
                      </label>
                      {targetRole === "CAREGIVER" ? (
                        <select
                          value={targetRank}
                          onChange={(e) => setTargetRank(e.target.value)}
                          className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044] outline-none focus:border-[#212E61]"
                        >
                          {CAREGIVER_RANK_CHOICES.map((rOpt) => (
                            <option key={rOpt} value={rOpt}>
                              {rOpt}
                            </option>
                          ))}
                          {!CAREGIVER_RANK_CHOICES.includes(targetRank as any) && targetRank && (
                            <option value={targetRank}>{targetRank}</option>
                          )}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={targetRank}
                          onChange={(e) => setTargetRank(e.target.value)}
                          placeholder="e.g. Registered Nurse Supervisor (RN)"
                          className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044] outline-none focus:border-[#212E61]"
                        />
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                        Dispatch Hub Assignment
                      </label>
                      <select
                        value={targetBranch}
                        onChange={(e) => {
                          const nextBranch = e.target.value;
                          setTargetBranch(nextBranch);
                          if (nextBranch === "global") {
                            setTargetState("ALL");
                            return;
                          }
                          const matchedHub = dispatchHubs.find((h) => h.id === nextBranch);
                          const inferred =
                            normalizeNigerianStateName(matchedHub?.label) ||
                            normalizeNigerianStateName(nextBranch);
                          if (inferred) setTargetState(inferred);
                        }}
                        className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044] outline-none focus:border-[#212E61]"
                      >
                        <option value="global">All Hubs / National Oversight (Global)</option>
                        {dispatchHubs.map((hub) => (
                          <option key={hub.id} value={hub.id}>
                            {hub.label} ({hub.region})
                          </option>
                        ))}
                        {targetBranch &&
                          targetBranch !== "global" &&
                          !dispatchHubs.some((h) => h.id === targetBranch) && (
                            <option value={targetBranch}>{targetBranch.toUpperCase()} Hub</option>
                          )}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                        Assigned State Jurisdiction
                      </label>
                      <select
                        value={targetState}
                        onChange={(e) => setTargetState(e.target.value)}
                        className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044] outline-none focus:border-[#212E61]"
                      >
                        <option value="ALL">All Nigerian States (National)</option>
                        {NIGERIA_STATES_DATA.map((st) => (
                          <option key={st.state} value={st.state}>
                            {st.state}
                          </option>
                        ))}
                        {targetState &&
                          targetState !== "ALL" &&
                          !NIGERIA_STATES_DATA.some((st) => st.state === targetState) && (
                            <option value={targetState}>{targetState}</option>
                          )}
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
                        <option value="permanently_terminated">Deactivated / Suspended</option>
                      </select>
                    </div>

                    <Button
                      onClick={handleUpdatePrivilege}
                      disabled={isSaving}
                      className="w-full h-11 text-sm font-semibold rounded-xl"
                    >
                      {isSaving ? "Saving Changes..." : "Save Role & Profile"}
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

                    {["CAREGIVER", "RN", "HM", "HEAD_MASTER", "HR", "ADMIN"].includes(
                      String(selectedUser.role || "").toUpperCase()
                    ) && (
                      <Link
                        to={`/admin/superadmin/staff?id=${encodeURIComponent(selectedUser.id)}${selectedUser.email ? `&email=${encodeURIComponent(selectedUser.email)}` : ""}`}
                        className="w-full h-11 text-xs font-semibold rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] hover:bg-white text-[#212E61] flex items-center justify-center gap-2 transition-colors"
                      >
                        <ShieldCheck size={16} />
                        Open in Staff &amp; ID Checks
                      </Link>
                    )}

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
                              setErrorMessage("Failed to disable 2FA: " + err.message);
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
                        onClick={() => {
                          if (!selectedUser) return;
                          const destPath = startSuperViewAs(selectedUser);
                          void logAudit(
                            superAdminUser?.email || "princewill.iwuoha@gmail.com",
                            "SUPER_ADMIN_VIEW_AS_START",
                            `Super Admin signed in as ${selectedUser.email || selectedUser.id} (${selectedUser.role || "USER"}) with no password`,
                            selectedUser.branchId || "owerri"
                          ).catch(() => {});
                          navigate(
                            destPath ||
                              getDashboardPathForRole(
                                selectedUser.role,
                                selectedUser.isSuper,
                                selectedUser.email
                              )
                          );
                        }}
                        disabled={isSaving || isProtectedRootCeo(selectedUser)}
                        className="w-full h-11 text-xs font-semibold rounded-xl border-[#FDE68A] bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A] gap-2"
                      >
                        <LogIn size={14} />
                        <span>Sign In As This User (No Password)</span>
                      </Button>

                      {!isProtectedRootCeo(selectedUser) && (
                          confirmDeleteUid === selectedUser.id ? (
                            <div className="p-3 rounded-xl bg-[#FEE2E2] border border-[#FECACA] space-y-2">
                              <p className="text-xs font-semibold text-[#991B1B]">
                                Remove {selectedUser.fullName || selectedUser.email} from VACS?
                              </p>
                              <p className="text-[11px] text-[#7F1D1D] leading-snug">
                                This removes their portal access, ID card link, training enrollment, and staff profile. This action is logged in Audit Logs.
                              </p>
                              <div className="flex gap-2">
                                <Button
                                  type="button"
                                  disabled={deletingUserUid === selectedUser.id}
                                  onClick={() => handleDeleteUserAccount(selectedUser)}
                                  className="flex-1 h-10 text-xs font-semibold rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] text-white border-none gap-1.5"
                                >
                                  <Trash2 size={14} />
                                  {deletingUserUid === selectedUser.id ? "Deleting..." : "Confirm Delete"}
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  disabled={deletingUserUid === selectedUser.id}
                                  onClick={() => setConfirmDeleteUid(null)}
                                  className="h-10 px-4 text-xs font-semibold rounded-xl bg-white"
                                >
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              disabled={isSaving}
                              onClick={() => setConfirmDeleteUid(selectedUser.id)}
                              className="w-full h-11 text-xs font-semibold rounded-xl border-[#FECACA] text-[#991B1B] hover:bg-[#FEE2E2] gap-2"
                            >
                              <Trash2 size={15} />
                              Delete Staff / User Account
                            </Button>
                          )
                        )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-8 text-center text-sm font-medium text-[#667085]">
                  Select any RN, Head Master, coordinator, caregiver, or client account on the left to edit their role, hub, or access status.
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {activeSubTab === "permissions" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden shadow-xs">
          <div className="p-5 sm:p-6 border-b border-[#E6EAF0] flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#F7F8FA]">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <ShieldCheck size={18} className="text-[#212E61]" />
                <h3 className="text-base sm:text-lg font-bold text-[#212E61]">
                  Role Permissions Matrix
                </h3>
              </div>
              <p className="text-xs text-[#667085] max-w-2xl">
                Turn portal features on or off for each staff role. Super Admin (CEO) always keeps full access and cannot be locked out.
              </p>
              {rbacMeta.updatedAt && (
                <p className="text-[11px] text-[#667085]">
                  Last saved {new Date(rbacMeta.updatedAt).toLocaleString()}
                  {rbacMeta.updatedBy ? ` by ${rbacMeta.updatedBy}` : ""}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                disabled={rbacSaving}
                onClick={() => {
                  setRbacMatrix(normalizeRbacMatrix(DEFAULT_RBAC_MATRIX));
                  setRbacFeedback({ type: "ok", text: "Reset to default permissions. Click Save Permissions to apply." });
                }}
                className="h-10 px-3.5 rounded-xl text-xs font-semibold"
              >
                Reset Defaults
              </Button>
              <Button
                type="button"
                disabled={rbacSaving || rbacLoading}
                onClick={handleSaveRbacMatrix}
                className="h-10 px-4 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold"
              >
                {rbacSaving ? "Saving..." : "Save Permissions"}
              </Button>
            </div>
          </div>

          {rbacFeedback && (
            <div
              className={cn(
                "mx-5 mt-4 p-3 rounded-xl text-xs font-semibold border flex items-center gap-2",
                rbacFeedback.type === "ok"
                  ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                  : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
              )}
            >
              {rbacFeedback.type === "ok" ? <CheckCircle size={15} /> : <ShieldAlert size={15} />}
              <span>{rbacFeedback.text}</span>
            </div>
          )}

          <div className="overflow-x-auto p-5">
            <table className="w-full min-w-[760px] text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6EAF0] text-xs font-bold text-[#212E61]">
                  <th className="py-3 pr-4">Feature / Action</th>
                  {MATRIX_ROLES.map((r) => (
                    <th key={r.key} className="py-3 px-3 text-center whitespace-nowrap">
                      <div className="inline-flex flex-col items-center gap-0.5">
                        <span>{r.short}</span>
                        <span className="text-[10px] font-medium text-[#667085]">{r.locked ? "Always On" : r.label.split(" ")[0]}</span>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0]">
                {MATRIX_PERMISSIONS.map((perm) => (
                  <tr key={perm.key} className="hover:bg-[#F7F8FA]/80">
                    <td className="py-3 pr-4">
                      <p className="text-sm font-semibold text-[#263044]">{perm.label}</p>
                      <p className="text-[11px] text-[#667085]">{perm.help}</p>
                    </td>
                    {MATRIX_ROLES.map((role) => {
                      const checked = Boolean(rbacMatrix[role.key]?.[perm.key]);
                      return (
                        <td key={`${role.key}-${perm.key}`} className="py-3 px-3 text-center">
                          <label className="inline-flex items-center justify-center w-9 h-9 rounded-lg hover:bg-[#EEF6F6] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={Boolean(role.locked)}
                              onChange={() => toggleMatrixPerm(role.key, perm.key)}
                              aria-label={`${role.label} - ${perm.label}`}
                              className="w-4 h-4 accent-[#212E61] disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
                            />
                          </label>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeSubTab === "branches" && (
        <div className="space-y-5">
          {/* Region Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {["ALL", ...NIGERIA_REGIONS].map((reg) => {
              const count =
                reg === "ALL"
                  ? dispatchHubs.length
                  : dispatchHubs.filter((h) => h.region === reg).length;
              const isSelected = branchRegionFilter === reg;
              return (
                <button
                  key={reg}
                  type="button"
                  onClick={() => setBranchRegionFilter(reg)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer flex items-center gap-1.5",
                    isSelected
                      ? "bg-[#212E61] text-white border-[#212E61]"
                      : "bg-white text-[#667085] border-[#E6EAF0] hover:text-[#263044]"
                  )}
                >
                  <span>{reg === "ALL" ? "All Regions" : reg}</span>
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums",
                      isSelected ? "bg-white/20 text-white" : "bg-[#F7F8FA] text-[#263044]"
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            {/* Dispatch Hubs List */}
            <div className="lg:col-span-2 bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden min-w-0">
              <div className="p-4 sm:p-5 border-b border-[#E6EAF0] flex flex-wrap items-center justify-between gap-2 bg-[#F7F8FA]">
                <div className="flex items-center gap-2">
                  <Building2 size={16} className="text-[#212E61]" />
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#263044]">
                    Active Dispatch Branches &amp; Regional Hubs
                  </p>
                </div>
                <span className="text-xs font-semibold bg-white text-[#212E61] px-3 py-1 rounded-md border border-[#E6EAF0] tabular-nums">
                  {filteredBranches.length} Hubs
                </span>
              </div>

              <div className="divide-y divide-[#E6EAF0]">
                {filteredBranches.map((hub) => {
                  const isCoreHq = hub.id.toLowerCase() === "owerri";
                  const isCustom = Boolean(hub.isCustom);
                  return (
                    <div
                      key={hub.id}
                      className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#F7F8FA]/70 transition-colors"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[#263044]">
                            {hub.label}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-[#EEF6F6] border border-[#A3C7CF] text-[11px] font-semibold text-[#212E61]">
                            {hub.region}
                          </span>
                          <span
                            className={cn(
                              "px-2 py-0.5 rounded-md text-[11px] font-semibold border",
                              isCustom
                                ? "bg-[#F7F0E4] text-[#86602B] border-[#CEA663]/50"
                                : "bg-[#F7F8FA] text-[#667085] border-[#E6EAF0]"
                            )}
                          >
                            {isCoreHq ? "Primary HQ" : isCustom ? "Custom Hub" : "Default Hub"}
                          </span>
                        </div>
                        <p className="text-xs text-[#667085] font-mono">
                          ID: {hub.id}
                          {hub.leadCoordinator ? ` · Coordinator: ${hub.leadCoordinator}` : ""}
                        </p>
                        {(hub.address || hub.phone) && (
                          <p className="text-xs text-[#667085] flex flex-wrap items-center gap-3 pt-0.5">
                            {hub.address && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin size={12} /> {hub.address}
                              </span>
                            )}
                            {hub.phone && (
                              <span className="inline-flex items-center gap-1">
                                <Phone size={12} /> {hub.phone}
                              </span>
                            )}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditBranch(hub)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E6EAF0] bg-white text-xs font-semibold text-[#212E61] hover:border-[#212E61] cursor-pointer"
                        >
                          <Edit size={13} />
                          Edit
                        </button>

                        {isCustom && !isCoreHq && (
                          confirmDeleteBranchId === hub.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deletingBranchId === hub.id}
                                onClick={() => handleDeleteBranch(hub.id)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#991B1B] text-white text-xs font-semibold hover:bg-[#7F1D1D] cursor-pointer disabled:opacity-60"
                              >
                                {deletingBranchId === hub.id ? "Removing..." : "Confirm"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteBranchId(null)}
                                className="px-2.5 py-1.5 rounded-lg border border-[#E6EAF0] bg-white text-xs font-semibold text-[#667085] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteBranchId(hub.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#FECACA] bg-white text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2] cursor-pointer"
                            >
                              <Trash2 size={13} />
                              Remove
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Add / Edit Branch Form */}
            <form
              onSubmit={handleSaveBranch}
              className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-4 min-w-0"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-[#263044]">
                    {editingBranchId ? "Edit Dispatch Hub" : "Add Branch or Region"}
                  </h3>
                  <p className="text-xs text-[#667085] mt-0.5">
                    New hubs appear immediately in staff applications, client intake, and broadcasts.
                  </p>
                </div>
                {editingBranchId && (
                  <button
                    type="button"
                    onClick={resetBranchForm}
                    className="text-xs font-semibold text-[#667085] hover:text-[#263044] underline cursor-pointer"
                  >
                    New Branch
                  </button>
                )}
              </div>

              {branchFeedback && (
                <div
                  className={cn(
                    "p-3.5 rounded-xl text-xs font-semibold border leading-relaxed",
                    branchFeedback.type === "ok"
                      ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                      : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
                  )}
                >
                  {branchFeedback.text}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Nigeria Geopolitical Region *
                </label>
                <select
                  value={branchFormRegion}
                  onChange={(e) => setBranchFormRegion(e.target.value as NigeriaRegion)}
                  className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044] outline-none focus:border-[#212E61]"
                >
                  {NIGERIA_REGIONS.map((reg) => (
                    <option key={reg} value={reg}>
                      {reg}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Branch Display Name *
                </label>
                <input
                  type="text"
                  required
                  value={branchFormLabel}
                  onChange={(e) => setBranchFormLabel(e.target.value)}
                  placeholder="e.g. VACS Aba Hub: Ariaria / Osisioma (Abia)"
                  className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044] outline-none focus:border-[#212E61]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Short Hub Code (ID)
                </label>
                <input
                  type="text"
                  disabled={Boolean(editingBranchId)}
                  value={branchFormId}
                  onChange={(e) =>
                    setBranchFormId(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "_"))
                  }
                  placeholder="e.g. aba (auto-generated if blank)"
                  className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-mono text-[#263044] outline-none focus:border-[#212E61] disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Lead Coordinator Name
                </label>
                <input
                  type="text"
                  value={branchFormCoordinator}
                  onChange={(e) => setBranchFormCoordinator(e.target.value)}
                  placeholder="e.g. Chinedu Okafor"
                  className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044] outline-none focus:border-[#212E61]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Office Address
                </label>
                <input
                  type="text"
                  value={branchFormAddress}
                  onChange={(e) => setBranchFormAddress(e.target.value)}
                  placeholder="Street address & landmark"
                  className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044] outline-none focus:border-[#212E61]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Dispatch Phone Line
                </label>
                <input
                  type="text"
                  value={branchFormPhone}
                  onChange={(e) => setBranchFormPhone(e.target.value)}
                  placeholder="+234..."
                  className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044] outline-none focus:border-[#212E61]"
                />
              </div>

              <Button
                type="submit"
                disabled={savingBranch}
                className="w-full h-11 rounded-xl text-sm font-semibold"
              >
                {savingBranch
                  ? "Saving Hub..."
                  : editingBranchId
                  ? "Save Hub Changes"
                  : "Create Dispatch Hub"}
              </Button>
            </form>
          </div>
        </div>
      )}

      {activeSubTab === "release" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
          <form
            onSubmit={handleSaveApkRelease}
            className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#EEF6F6] text-[#212E61] flex items-center justify-center shrink-0">
                <Smartphone size={20} />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#212E61]">
                  Official Android App (.apk) Release Link
                </h3>
                <p className="text-xs text-[#667085] mt-0.5">
                  Attach your hosted signed Android .apk link so visitors on /download get a direct native Android install alongside the standalone web app.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">
                  Signed APK File URL (https://...)
                </label>
                <input
                  type="url"
                  value={apkUrl}
                  onChange={(e) => setApkUrl(e.target.value)}
                  placeholder="https://downloads.visitingangels.com.ng/vacs-care-v2.apk"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044] outline-none focus:border-[#212E61]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1">
                    App Version
                  </label>
                  <input
                    type="text"
                    value={apkVersion}
                    onChange={(e) => setApkVersion(e.target.value)}
                    placeholder="v2.8.4"
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044] outline-none focus:border-[#212E61]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1">
                    Public Hub Page
                  </label>
                  <Link
                    to="/download"
                    className="h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-semibold text-[#212E61] flex items-center justify-between hover:border-[#212E61]"
                  >
                    <span>Preview /download</span>
                    <ArrowRight size={14} />
                  </Link>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">
                  Release Notes
                </label>
                <input
                  type="text"
                  value={apkNotes}
                  onChange={(e) => setApkNotes(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044] outline-none focus:border-[#212E61]"
                />
              </div>
            </div>

            <Button type="submit" disabled={savingApk} className="w-full h-11 rounded-xl text-sm font-semibold">
              {savingApk ? "Publishing APK Link..." : "Save Official APK Link"}
            </Button>

            {apkFeedback && (
              <p className="text-xs font-semibold text-[#065F46] bg-[#D1FAE5] border border-[#A7F3D0] p-3 rounded-xl">
                {apkFeedback}
              </p>
            )}
          </form>

          <div className="bg-white border border-[#FECACA] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center shrink-0">
                <RotateCcw size={20} />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#991B1B]">
                  Clear Cache &amp; Wipe All Test Users for Official Launch
                </h3>
                <p className="text-xs text-[#667085] mt-0.5 leading-relaxed">
                  Clears app cache, browser test keys, all test/demo staff, clients, shifts, invoices, and enrollments so VACS launches clean. Keeps{" "}
                  <strong className="text-[#263044]">princewill.iwuoha@gmail.com</strong>, CMS site content, Rate Card, and Academy curriculum intact.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="prelaunch-reset-input"
                className="block text-xs font-bold text-[#991B1B]"
              >
                Type RESET FOR LAUNCH to confirm permanent wipe
              </label>
              <input
                id="prelaunch-reset-input"
                type="text"
                value={resetPhrase}
                onChange={(e) => setResetPhrase(e.target.value)}
                placeholder="RESET FOR LAUNCH"
                className="w-full h-11 px-3.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-sm font-bold text-[#991B1B] outline-none focus:border-[#991B1B]"
              />
            </div>

            <Button
              type="button"
              disabled={resettingLaunch || resetPhrase.trim() !== "RESET FOR LAUNCH"}
              onClick={handlePrelaunchWipe}
              className="w-full h-11 rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-sm font-bold disabled:opacity-50"
            >
              {resettingLaunch
                ? "Clearing Cache & Wiping Test Users..."
                : "Clear Cache & Reset All Test Users"}
            </Button>

            {resetReport && (
              <div
                className={cn(
                  "p-3.5 rounded-xl text-xs font-semibold border leading-relaxed",
                  resetReport.type === "ok"
                    ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                    : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
                )}
              >
                {resetReport.text}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Staff / User Modal */}
      {isAddUserOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white w-full max-w-lg rounded-2xl border border-[#E6EAF0] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 bg-[#212E61] text-white flex items-center justify-between gap-3 shrink-0">
              <div>
                <h3 className="text-lg font-bold">Add Staff or User Account</h3>
                <p className="text-xs text-[#A3C7CF]">
                  Directly provision an RN, Head Master, Coordinator, HR, Caregiver, or Client account.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddUserOpen(false)}
                className="w-9 h-9 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateUserAccount} className="p-6 space-y-4 overflow-y-auto">
              {createUserError && (
                <div className="p-3 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-xs font-semibold text-[#991B1B]">
                  {createUserError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    Full Legal Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newFullName}
                    onChange={(e) => setNewFullName(e.target.value)}
                    placeholder="e.g. Dr. Adaobi Nwosu"
                    className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium outline-none focus:border-[#212E61]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="staff@visitingangels.com.ng"
                    className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium outline-none focus:border-[#212E61]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    Temporary Password *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-mono outline-none focus:border-[#212E61]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    System Role *
                  </label>
                  <select
                    value={newRole}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewRole(val);
                      setNewRank(DEFAULT_RANK_BY_ROLE[val] || val);
                      if (val === "SUPER_ADMIN" || val === "RN") {
                        setNewBranchId("global");
                        setNewAssignedState("ALL");
                      } else if (newBranchId === "global") {
                        setNewBranchId("owerri");
                        setNewAssignedState("Imo State");
                      }
                    }}
                    className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium outline-none focus:border-[#212E61]"
                  >
                    <option value="CAREGIVER">Caregiver (PCA / HCA / SCA)</option>
                    <option value="RN">Registered Nurse Supervisor (RN)</option>
                    <option value="HM">Academy Head Master (HM)</option>
                    <option value="ADMIN">State Coordinator (Admin)</option>
                    <option value="HR">HR &amp; Compliance Manager</option>
                    <option value="ACADEMY_STUDENT">E-Academy Student</option>
                    <option value="CLIENT">Client / Family Sponsor</option>
                    <option value="PATIENT">Client / Family Member</option>
                    <option value="SUPER_ADMIN">Super Admin</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    {newRole === "CAREGIVER" ? "Caregiver Rank" : "Rank / Title"}
                  </label>
                  {newRole === "CAREGIVER" ? (
                    <select
                      value={newRank}
                      onChange={(e) => setNewRank(e.target.value)}
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium outline-none focus:border-[#212E61]"
                    >
                      {CAREGIVER_RANK_CHOICES.map((rOpt) => (
                        <option key={rOpt} value={rOpt}>
                          {rOpt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={newRank}
                      onChange={(e) => setNewRank(e.target.value)}
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium outline-none focus:border-[#212E61]"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    Dispatch Hub *
                  </label>
                  <select
                    value={newBranchId}
                    onChange={(e) => {
                      const nextBranch = e.target.value;
                      setNewBranchId(nextBranch);
                      if (nextBranch === "global") {
                        setNewAssignedState("ALL");
                        return;
                      }
                      const matchedHub = dispatchHubs.find((h) => h.id === nextBranch);
                      const inferred =
                        normalizeNigerianStateName(matchedHub?.label) ||
                        normalizeNigerianStateName(nextBranch);
                      if (inferred) setNewAssignedState(inferred);
                    }}
                    className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium outline-none focus:border-[#212E61]"
                  >
                    <option value="global">All Hubs / National Oversight (Global)</option>
                    {dispatchHubs.map((hub) => (
                      <option key={hub.id} value={hub.id}>
                        {hub.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    Assigned State *
                  </label>
                  <select
                    value={newAssignedState}
                    onChange={(e) => setNewAssignedState(e.target.value)}
                    className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium outline-none focus:border-[#212E61]"
                  >
                    <option value="ALL">All Nigerian States (National)</option>
                    {NIGERIA_STATES_DATA.map((st) => (
                      <option key={st.state} value={st.state}>
                        {st.state}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="+234..."
                    className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium outline-none focus:border-[#212E61]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    Initial Status
                  </label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value)}
                    className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium outline-none focus:border-[#212E61]"
                  >
                    <option value="active">Active (Immediate Portal Sign-In)</option>
                    <option value="locked_pending_review">Pending Review</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-[#E6EAF0]">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsAddUserOpen(false)}
                  className="h-11 px-4 rounded-xl text-sm font-semibold"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={creatingUser}
                  className="h-11 px-5 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-sm font-semibold"
                >
                  {creatingUser ? "Creating Account..." : "Create Account"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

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
          setRateCardForm(normalizeRateCardConfig(data.rateCard));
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
      const savedStamp = new Date().toISOString();
      const basePayload = destDoc === "about"
        ? {
            ...payload,
            title: payload.hero_title,
            tagline: payload.hero_subtitle || payload.tagline,
            description: payload.description || payload.mission_statement,
            missionText: payload.mission_statement,
          }
        : payload;
      const normalizedPayload = {
        ...basePayload,
        updatedAt: savedStamp,
      };
      const targetDocRef = doc(db, "cms", destDoc);
      await setDoc(targetDocRef, normalizedPayload, { merge: true });
      const verifySnap = await getDoc(targetDocRef);
      if (!verifySnap.exists() || verifySnap.data()?.updatedAt !== savedStamp) {
        throw new Error("Save could not be confirmed in Firestore. Please retry.");
      }
      await logAudit(
        user?.email || "princewill.iwuoha@gmail.com",
        "CMS_UPDATE",
        `Updated website section: ${destDoc.toUpperCase()}`,
        "global"
      );
      setCmsFeedback(`Saved changes to ${destDoc.toUpperCase()} page.`);
      setTimeout(() => setCmsFeedback(null), 4000);
    } catch (err: any) {
      setCmsFeedback("Save failed: " + (err?.message || "Unknown error"));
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

      const authHeaders = await getAuthenticatedHeaders("SUPERADMIN");
      const res = await fetch("/api/rate-card", {
        method: "POST",
        headers: {
          ...authHeaders,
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
      const savedStamp = new Date().toISOString();
      const targetDocRef = doc(db, "cms", activeTab);
      await setDoc(targetDocRef, { list: updatedList, updatedAt: savedStamp }, { merge: true });
      const verifySnap = await getDoc(targetDocRef);
      if (!verifySnap.exists() || verifySnap.data()?.updatedAt !== savedStamp) {
        throw new Error("List update could not be confirmed in Firestore.");
      }
      await logAudit(
        user?.email || "princewill.iwuoha@gmail.com",
        "CMS_UPDATE",
        `Updated list items in ${activeTab.toUpperCase()}`,
        "global"
      );
      setCmsFeedback(`Saved ${activeTab.toUpperCase()} list updates.`);
      setTimeout(() => setCmsFeedback(null), 4000);
      setIsEditingList(false);
      setEditingIndex(null);
    } catch (err: any) {
      setCmsFeedback("Failed to save list updates: " + (err?.message || "Unknown error"));
    } finally {
      setIsSaving(false);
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
            { id: "social", label: "Social Media" },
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
        <div
          className={cn(
            "p-4 rounded-xl border text-sm font-semibold",
            cmsFeedback.toLowerCase().includes("failed")
              ? "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
              : "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
          )}
        >
          {cmsFeedback}
        </div>
      )}

      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 lg:p-8">
        {activeTab === "social" && <SocialMediaManager user={user} />}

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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-[#212E61]">
                    Tiers 1 to 4 Monthly Rates &amp; Caregiver/RN Splits (₦ NGN)
                  </h4>
                  <span className="text-xs font-medium text-[#667085]">
                    {STANDARD_MONTHLY_WORK_HOURS} hrs/mo standard hourly basis
                  </span>
                </div>
                <div className="space-y-3">
                  {(["TIER_1", "TIER_2", "TIER_3", "TIER_4"] as ServiceTierId[]).map((tid) => {
                    const tierCfg = rateCardForm.tiers[tid];
                    const clientMonthly = Number(tierCfg.baseMonthlyNgn) || 0;
                    const caregiverPay = Number(tierCfg.caregiverMonthlyPayNgn ?? 0);
                    const rnAlloc = Number(tierCfg.rnOversightAllocationNgn ?? 0);
                    const profitNgn = Math.max(0, clientMonthly - caregiverPay - rnAlloc);
                    const marginPct = clientMonthly > 0 ? (profitNgn / clientMonthly) * 100 : 0;
                    const hourlyEquiv = caregiverPay / STANDARD_MONTHLY_WORK_HOURS;

                    return (
                      <div key={tid} className="p-3.5 rounded-xl bg-white border border-[#E6EAF0] space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#212E61]">{tierCfg.name}</span>
                          <span className="text-xs font-semibold text-[#065F46] tabular-nums">
                            Profit: {formatNaira(profitNgn)} ({marginPct.toFixed(1)}%) · ≈ ₦{hourlyEquiv.toFixed(2)}/hr
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-semibold text-[#667085] mb-1">Client Monthly</label>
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
                              className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-mono font-bold text-[#263044] tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-[#667085] mb-1">Caregiver Pay</label>
                            <input
                              type="number"
                              value={tierCfg.caregiverMonthlyPayNgn ?? 0}
                              onChange={(e) =>
                                setRateCardForm((prev) => ({
                                  ...prev,
                                  tiers: {
                                    ...prev.tiers,
                                    [tid]: {
                                      ...prev.tiers[tid],
                                      caregiverMonthlyPayNgn: Number(e.target.value) || 0,
                                    },
                                  },
                                }))
                              }
                              className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-mono font-bold text-[#263044] tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-[#667085] mb-1">RN Oversight</label>
                            <input
                              type="number"
                              value={tierCfg.rnOversightAllocationNgn ?? 0}
                              onChange={(e) =>
                                setRateCardForm((prev) => ({
                                  ...prev,
                                  tiers: {
                                    ...prev.tiers,
                                    [tid]: {
                                      ...prev.tiers[tid],
                                      rnOversightAllocationNgn: Number(e.target.value) || 0,
                                    },
                                  },
                                }))
                              }
                              className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-mono font-bold text-[#263044] tabular-nums"
                            />
                          </div>
                        </div>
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
          <div className="space-y-6 max-w-3xl">
            <div>
              <h3 className="text-lg font-bold text-[#263044]">Site Branding &amp; Logo</h3>
              <p className="text-xs text-[#667085] font-medium">
                Update your organization name, tagline, logo image, and ID card settings.
              </p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                <div className="w-20 h-20 rounded-xl bg-white border border-[#E6EAF0] flex items-center justify-center overflow-hidden shrink-0">
                  {brandingForm.logoUrl ? (
                    <img
                      src={brandingForm.logoUrl}
                      alt="Brand logo preview"
                      className="w-full h-full object-contain p-1.5"
                    />
                  ) : (
                    <span className="text-[11px] font-semibold text-[#667085] text-center px-2">
                      No logo set
                    </span>
                  )}
                </div>
                <div className="space-y-2 min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#212E61]">Logo Upload &amp; Live Preview</p>
                  <p className="text-[11px] text-[#667085]">
                    Upload a PNG, JPG, WebP, or SVG logo (max 400 KB) or paste an image link below.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold cursor-pointer">
                      <Upload size={14} />
                      <span>Upload Logo</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          if (file.size > 400 * 1024) {
                            setCmsFeedback("Logo image must be 400 KB or smaller.");
                            e.target.value = "";
                            return;
                          }
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === "string") {
                              setBrandingForm((prev) => ({ ...prev, logoUrl: reader.result as string }));
                              setCmsFeedback("Logo ready. Click Save Branding to publish it.");
                            }
                          };
                          reader.readAsDataURL(file);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {brandingForm.logoUrl && (
                      <button
                        type="button"
                        onClick={() => setBrandingForm((prev) => ({ ...prev, logoUrl: "" }))}
                        className="px-3 py-2 rounded-xl border border-[#FECACA] bg-white text-[#991B1B] text-xs font-semibold hover:bg-[#FEE2E2] cursor-pointer"
                      >
                        Remove Logo
                      </button>
                    )}
                  </div>
                </div>
              </div>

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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-2 text-[#212E61]">
                  <CreditCard size={18} />
                  <h4 className="text-sm font-bold">ID Card Template Settings</h4>
                </div>
                <p className="text-xs text-[#667085]">
                  Customize staff and student ID cards, QR verification links, and print layouts.
                </p>
                <Link
                  to="/admin/superadmin/id-cards"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#212E61] hover:underline"
                >
                  <span>Open ID Card Manager</span>
                  <ArrowRight size={13} />
                </Link>
              </div>
              <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-2 text-[#212E61]">
                  <UserCheck size={18} />
                  <h4 className="text-sm font-bold">Verified Profile &amp; Photo Unlock</h4>
                </div>
                <p className="text-xs text-[#667085]">
                  Need to update a locked staff profile or passport photo? Unlock any staff profile back to Draft from Staff Management.
                </p>
                <Link
                  to="/admin/superadmin/staff"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#212E61] hover:underline"
                >
                  <span>Open Staff Management</span>
                  <ArrowRight size={13} />
                </Link>
              </div>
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
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") === "emails" ? "emails" : "audit";
  const [activeTab, setActiveTab] = useState<"audit" | "emails">(initialTab);
  const [logs, setLogs] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const paramTab = searchParams.get("tab");
    if (paramTab === "emails" || paramTab === "audit") {
      setActiveTab(paramTab);
    }
  }, [searchParams]);

  const handleTabSwitch = (nextTab: "audit" | "emails") => {
    setActiveTab(nextTab);
    setSearchParams(nextTab === "emails" ? { tab: "emails" } : {});
  };

  useEffect(() => {
    let fsLogs: any[] = [];
    let sqlLogs: any[] = [];

    const mergeAndSetLogs = () => {
      const byId = new Map<string, any>();
      for (const l of sqlLogs) {
        if (!l?.id) continue;
        byId.set(l.id, {
          ...l,
          timestampFormatted: l.timestamp ? formatWatDateTime(l.timestamp) : "Live",
        });
      }
      for (const l of fsLogs) {
        if (!l?.id) continue;
        byId.set(l.id, { ...(byId.get(l.id) || {}), ...l });
      }
      const list = Array.from(byId.values()).sort((a: any, b: any) => {
        const aS = a.timestamp?.seconds || Date.parse(a.timestamp || "") / 1000 || 0;
        const bS = b.timestamp?.seconds || Date.parse(b.timestamp || "") / 1000 || 0;
        return bS - aS;
      });
      setLogs(list);
      setLoading(false);
    };

    getAuthenticatedHeaders().then((headers) => {
      fetch("/api/audit-logs", { headers })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (Array.isArray(data?.logs)) {
            sqlLogs = data.logs;
            mergeAndSetLogs();
          }
        })
        .catch(() => {});
    });

    const q = query(collection(db, "audit_logs"));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        fsLogs = snapshot.docs.map((d) => {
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
        mergeAndSetLogs();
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#263044] tracking-tight">
            {activeTab === "emails" ? "Zoho Email Delivery Logs" : "Agency Audit Trail"}
          </h2>
          <p className="text-[#667085] text-sm font-medium mt-1">
            {activeTab === "emails"
              ? "Every sent, queued, and failed automated or broadcast email with 12-hour WAT timestamps."
              : "Timestamped activity record across VACS hubs and staff accounts."}
          </p>
        </div>

        <div className="flex items-center gap-1.5 p-1 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => handleTabSwitch("audit")}
            className={cn(
              "px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap",
              activeTab === "audit"
                ? "bg-[#212E61] text-white"
                : "text-[#475569] hover:text-[#212E61]"
            )}
          >
            Audit Trail
          </button>
          <button
            type="button"
            onClick={() => handleTabSwitch("emails")}
            className={cn(
              "px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap",
              activeTab === "emails"
                ? "bg-[#212E61] text-white"
                : "text-[#475569] hover:text-[#212E61]"
            )}
          >
            Email Delivery Logs
          </button>
        </div>
      </div>

      {activeTab === "emails" ? (
        <EmailActivityLogsPanel />
      ) : (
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
      )}
    </div>
  );
}
