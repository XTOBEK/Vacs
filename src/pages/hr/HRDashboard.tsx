import React, { useEffect, useMemo, useState } from "react";
import { Navigate, Route, Routes, Link, useSearchParams } from "react-router-dom";
import {
  collection,
  addDoc,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  Calculator,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  CreditCard,
  FileCheck2,
  FileText,
  Gift,
  Heart,
  LayoutDashboard,
  Lock,
  MessageSquare,
  Navigation,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Truck,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import DashboardLayout from "../../components/layout/DashboardLayout";
import IdCardManagementPanel from "../../components/id/IdCardManagementPanel";
import StaffReprimandPanel from "../../components/care/StaffReprimandPanel";
import { Button } from "../../components/ui/Button";
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from "../../lib/firebase";
import { cn } from "../../lib/utils";
import {
  ActiveShiftLockRecord,
  CAREGIVER_RANKS,
  DEFAULT_RATE_CARD,
  MIN_SHIFT_REST_GAP_HOURS,
  RateCardConfig,
  SERVICE_TIERS,
  ServiceTierId,
  STANDARD_MONTHLY_WORK_HOURS,
  SubsistenceOption,
  calcTier5EpisodeQuote,
  evaluateStaffHrEligibility,
  formatNaira,
  getRankDefinition,
  getStaffCompensationSchedule,
  normalizeRateCardConfig,
} from "../../lib/vacsTypes";
import {
  aggregatePayrollByCaregiver,
  computeTierSplitAllocation,
} from "../../lib/payrollEngine";
import { usePayrollShifts } from "../../lib/payrollStore";
import {
  formatWatDate,
  formatWatTime,
  getWatLastNoonBoundaryMs,
  getWatNowIso,
  getWatNowMs,
} from "../../lib/nigeriaTime";
import { TeamCliqRouteView } from "../../components/care/PersistentTeamCliqShell";
import FinancialManager from "../admin/FinancialManager";
import CarePlanBillCalculator from "../../components/admin/CarePlanBillCalculator";
import LegalContractsModule from "../../components/admin/LegalContractsModule";
import CrmPipelineModule from "../../components/admin/CrmPipelineModule";
import SchedulingManager from "../admin/SchedulingManager";
import { AttendanceVerificationView, SuperAdminAnalyticsView } from "../../components/admin/SuperAdminOpsViews";
import { ApplicantManager } from "../admin/ApplicantManager";
import { ClientManager, StaffManager } from "../admin/AdminDashboard";
import ProfileKycModule from "../../components/care/ProfileKycModule";
import ProofOfServiceModule from "../../components/hr/ProofOfServiceModule";
import TransportOperationsPanel from "../../components/admin/TransportOperationsPanel";
import SupportTicketsAdminView from "../../components/admin/SupportTicketsAdminView";
import SuperAdminReferralsPage from "../superadmin/SuperAdminReferralsPage";
import ReferralsDashboardPanel from "../shared/ReferralsDashboardView";
import StaffRouteNavigator from "../../components/care/StaffRouteNavigator";
import { useVacsData } from "../../context/VacsDataContext";

interface HRDashboardProps {
  user: any;
  onLogout: () => Promise<void> | void;
}

export default function HRDashboard({ user, onLogout }: HRDashboardProps) {
  const [staffUsers, setStaffUsers] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [careLogs, setCareLogs] = useState<any[]>([]);
  const [applications, setApplications] = useState<any[]>([]);
  const [shiftLocks, setShiftLocks] = useState<ActiveShiftLockRecord[]>([]);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Filters & Drafts
  const [staffSearch, setStaffSearch] = useState("");
  const [eligibilityFilter, setEligibilityFilter] = useState<
    "ALL" | "ELIGIBLE" | "HOLD"
  >("ALL");
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [reliefDrafts, setReliefDrafts] = useState<Record<string, string>>({});
  const [copiedPortalUrl, setCopiedPortalUrl] = useState(false);

  // Tier 3 / 4 Split Calculator State
  const [calcTierId, setCalcTierId] = useState<ServiceTierId>("TIER_3");
  const [calcPrimaryShifts, setCalcPrimaryShifts] = useState<number>(22);
  const [calcReliefShifts, setCalcReliefShifts] = useState<number>(4);
  const [calcSubsistence, setCalcSubsistence] =
    useState<SubsistenceOption>("HOUSEHOLD_MEALS");

  const [rateCard, setRateCard] = useState<RateCardConfig>(DEFAULT_RATE_CARD);

  const [searchParams] = useSearchParams();
  const { pendingAssessmentsCount } = useVacsData();
  const { shifts: payrollShifts } = usePayrollShifts({ viewerRole: "HR" });

  useEffect(() => {
    const filterParam = String(searchParams.get("filter") || "").toUpperCase();
    if (filterParam === "ELIGIBLE" || filterParam === "HOLD" || filterParam === "ALL") {
      setEligibilityFilter(filterParam as "ALL" | "ELIGIBLE" | "HOLD");
    }
  }, [searchParams]);

  useEffect(() => {
    const unsubUsers = onSnapshot(
      query(collection(db, "users"), where("role", "in", ["CAREGIVER", "RN"])),
      (snap) => {
        const rows = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter(
            (u: any) => u.role === "CAREGIVER" || u.role === "RN"
          );
        setStaffUsers(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, "users")
    );

    const unsubShifts = onSnapshot(
      collection(db, "shifts"),
      (snap) => {
        setShifts(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, "shifts")
    );

    const unsubLogs = onSnapshot(
      collection(db, "proof_of_service"),
      (snap) => {
        setCareLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );

    const parseAppTs = (val: any) => {
      if (!val) return 0;
      if (typeof val === "string") return Date.parse(val) || 0;
      if (typeof val?.toMillis === "function") return val.toMillis();
      if (typeof val?.seconds === "number") return val.seconds * 1000;
      return 0;
    };
    let fsAppsList: any[] = [];
    let sqlAppsList: any[] = [];
    const mergeAndSetApps = () => {
      const byId = new Map<string, any>();
      for (const a of sqlAppsList) if (a?.id) byId.set(a.id, a);
      for (const a of fsAppsList) if (a?.id) byId.set(a.id, { ...(byId.get(a.id) || {}), ...a });
      const merged = Array.from(byId.values()).sort(
        (a, b) => parseAppTs(b.createdAt) - parseAppTs(a.createdAt)
      );
      setApplications(merged);
    };

    const unsubApps = onSnapshot(
      collection(db, "applications"),
      (snap) => {
        fsAppsList = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        mergeAndSetApps();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, "applications")
    );

    const fetchOpsFeeds = async () => {
      try {
        const locksRes = await fetch("/api/shift-locks");
        if (locksRes.ok) {
          const data = await locksRes.json();
          if (Array.isArray(data.locks)) setShiftLocks(data.locks);
        }
      } catch {
        // non-blocking
      }
      try {
        const appRes = await fetch("/api/applications");
        if (appRes.ok) {
          const data = await appRes.json();
          if (Array.isArray(data.applications)) {
            sqlAppsList = data.applications;
            mergeAndSetApps();
          }
        }
      } catch {
        // non-blocking
      }
    };
    fetchOpsFeeds();
    const timer = setInterval(fetchOpsFeeds, 20000);

    fetch("/api/rate-card")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.rateCard?.tiers) setRateCard(normalizeRateCardConfig(data.rateCard));
      })
      .catch(() => {});

    const unsubRateCard = onSnapshot(
      doc(db, "cms", "rate_card"),
      (snap) => {
        if (snap.exists() && snap.data()?.tiers) {
          setRateCard((prev) =>
            normalizeRateCardConfig({ ...prev, ...(snap.data() as Partial<RateCardConfig>) })
          );
        }
      },
      () => {}
    );

    return () => {
      unsubUsers();
      unsubShifts();
      unsubLogs();
      unsubApps();
      unsubRateCard();
      clearInterval(timer);
    };
  }, []);

  const staffWithEligibility = useMemo(() => {
    return staffUsers.map((u) => ({
      ...u,
      eligibility: evaluateStaffHrEligibility(u),
    }));
  }, [staffUsers]);

  const { caregivers: payrollSummaries } = useMemo(
    () => aggregatePayrollByCaregiver(payrollShifts, rateCard),
    [payrollShifts, rateCard]
  );

  const fatigueShifts = useMemo(
    () =>
      payrollShifts.filter(
        (s) =>
          (s.restGapFlagged && !s.hrRestGapOverridden) ||
          (s.concurrencyBlocked && !s.concurrencyOverridden)
      ),
    [payrollShifts]
  );

  const splitShifts = useMemo(() => {
    return [...shifts]
      .filter(
        (s) =>
          s.serviceTier === "TIER_3" ||
          s.serviceTier === "TIER_4" ||
          s.isEpisodicLiveIn ||
          s.shiftAssignmentRole === "PRIMARY" ||
          s.shiftAssignmentRole === "RELIEF"
      )
      .sort(
        (a, b) =>
          Date.parse(b.startTime || b.createdAt || "") -
          Date.parse(a.startTime || a.createdAt || "")
      );
  }, [shifts]);

  const pendingApps = useMemo(
    () =>
      applications.filter(
        (a) =>
          a.status === "PENDING" ||
          a.status === "PENDING_REVIEW" ||
          (a.guarantorStatus || "PENDING") !== "VERIFIED"
      ),
    [applications]
  );

  const eligibleCount = staffWithEligibility.filter(
    (s) => s.eligibility.eligible
  ).length;
  const heldCount = staffWithEligibility.length - eligibleCount;

  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return staffWithEligibility.filter((s) => {
      if (eligibilityFilter === "ELIGIBLE" && !s.eligibility.eligible) {
        return false;
      }
      if (eligibilityFilter === "HOLD" && s.eligibility.eligible) {
        return false;
      }
      if (!q) return true;
      return (
        String(s.fullName || s.full_name || "")
          .toLowerCase()
          .includes(q) ||
        String(s.email || "")
          .toLowerCase()
          .includes(q) ||
        String(s.eligibility.rankShortLabel || "")
          .toLowerCase()
          .includes(q)
      );
    });
  }, [staffWithEligibility, staffSearch, eligibilityFilter]);

  const splitCalcResult = useMemo(
    () =>
      computeTierSplitAllocation({
        tierId: calcTierId,
        primaryShiftsCount: calcPrimaryShifts,
        reliefShiftsCount: calcReliefShifts,
        subsistenceOption: calcSubsistence,
        activeLiveInDays: calcPrimaryShifts,
        rateCard,
      }),
    [calcTierId, calcPrimaryShifts, calcReliefShifts, calcSubsistence, rateCard]
  );

  const routineAuditMetrics = useMemo(() => {
    const noonBoundary = getWatLastNoonBoundaryMs();
    const recentNoonArchives = careLogs.filter((l) => {
      const ts = Date.parse(l.shiftDate || "");
      return !Number.isNaN(ts) && ts >= noonBoundary - 24 * 60 * 60 * 1000;
    });
    const photoLogs = careLogs.filter((l) => Boolean(l.cameraProofUrl));
    const liveCameraCount = photoLogs.length;
    const activeLocks = shiftLocks.filter((l) => l.shiftStatus === "ACTIVE");

    return {
      totalLogs: careLogs.length,
      recentNoonArchives: recentNoonArchives.length,
      liveCameraCount,
      photoLogsCount: photoLogs.length,
      activeLocks,
      noonBoundaryWat: formatWatTime(noonBoundary, false),
    };
  }, [careLogs, shiftLocks]);

  const showNotice = (text: string, type: "success" | "error" = "success") => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 5000);
  };

  const logHrAudit = async (action: string, targetId: string, detail: string) => {
    try {
      await addDoc(collection(db, "audit_logs"), {
        actorUid: auth.currentUser?.uid || user?.uid || "hr-system",
        actorEmail: user?.email || auth.currentUser?.email || "hr@vacs.test",
        actorRole: "HR",
        action,
        targetId,
        detail,
        createdAt: getWatNowIso(),
      });
    } catch {
      // non-blocking
    }
  };

  const handleUpdateStaffGate = async (
    staff: any,
    updates: {
      hrFixedClientEligible?: boolean;
      guarantorStatus?: "VERIFIED" | "PENDING";
      attendanceHold?: boolean;
    }
  ) => {
    setBusyId(staff.id);
    const nowIso = getWatNowIso();
    const note = (noteDrafts[staff.id] ?? staff.hrComplianceNote ?? "").trim();
    const payload: Record<string, any> = {
      ...updates,
      hrComplianceNote: note,
      hrReviewedBy: user?.fullName || user?.email || "HR Manager",
      hrReviewedAt: nowIso,
      updatedAt: nowIso,
    };
    if (updates.guarantorStatus) {
      payload.guarantorVerified = updates.guarantorStatus === "VERIFIED";
    }
    try {
      await updateDoc(doc(db, "users", staff.id), payload);
      await logHrAudit(
        "HR_ELIGIBILITY_UPDATE",
        staff.id,
        `Updated eligibility for ${staff.fullName || staff.email}: ${JSON.stringify(updates)}`
      );
      showNotice(
        `Saved HR Eligibility status for ${staff.fullName || staff.email}.`
      );
    } catch (err: any) {
      showNotice(
        err?.message || "Could not update staff eligibility record.",
        "error"
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleAssignReliefOnShift = async (shift: any) => {
    const reliefId = reliefDrafts[shift.id] ?? shift.reliefCaregiverId ?? "";
    const reliefUser = staffWithEligibility.find((s) => s.id === reliefId);
    if (reliefId && reliefId === shift.caregiverId) {
      showNotice(
        "Relief caregiver must be a different person from the Primary caregiver.",
        "error"
      );
      return;
    }
    if (reliefUser && !reliefUser.eligibility.eligible) {
      showNotice(
        `${reliefUser.fullName} does not pass the HR Eligibility Gate yet (${reliefUser.eligibility.blockers.join(", ")}).`,
        "error"
      );
      return;
    }

    setBusyId(shift.id);
    const nowIso = getWatNowIso();
    try {
      await updateDoc(doc(db, "shifts", shift.id), {
        shiftAssignmentRole: shift.shiftAssignmentRole || "PRIMARY",
        reliefCaregiverId: reliefId || null,
        reliefCaregiverName: reliefUser
          ? reliefUser.fullName || reliefUser.full_name
          : null,
        hrReviewedBy: user?.fullName || "HR Manager",
        updatedAt: nowIso,
      });
      await logHrAudit(
        "HR_RELIEF_PAIRING",
        shift.id,
        `Paired relief caregiver ${reliefUser?.fullName || "None"} for shift ${shift.id}`
      );
      showNotice(
        reliefUser
          ? `Paired ${reliefUser.fullName} as Designated Relief for ${shift.clientName}.`
          : `Cleared relief assignment for ${shift.clientName}.`
      );
    } catch (err: any) {
      showNotice(
        err?.message || "Could not save relief pairing on this shift.",
        "error"
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleFatigueHold = async (shift: any) => {
    setBusyId(shift.id);
    const nextHold = !shift.hrFatigueHold;
    try {
      await updateDoc(doc(db, "shifts", shift.id), {
        hrFatigueHold: nextHold,
        hrComplianceNote: nextHold
          ? `Held by HR (${MIN_SHIFT_REST_GAP_HOURS}h rest-gap protection active)`
          : "Cleared by HR compliance review",
        hrReviewedBy: user?.fullName || "HR Manager",
        updatedAt: getWatNowIso(),
      });
      await logHrAudit(
        nextHold ? "HR_FATIGUE_HOLD" : "HR_FATIGUE_CLEAR",
        shift.id,
        `${nextHold ? "Activated" : "Cleared"} HR fatigue hold on shift ${shift.id}`
      );
      showNotice(
        nextHold
          ? `Placed HR fatigue hold on ${shift.caregiverName}'s visit.`
          : `Cleared HR fatigue hold for ${shift.caregiverName}.`
      );
    } catch (err: any) {
      showNotice(err?.message || "Could not update fatigue hold.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewFatiguePayrollShift = async (
    shiftId: string,
    action: "FLAG_REST_GAP" | "OVERRIDE_REST_GAP"
  ) => {
    setBusyId(shiftId);
    const nowIso = getWatNowIso();
    const patch =
      action === "FLAG_REST_GAP"
        ? {
            verificationStatus: "FLAGGED",
            hrRestGapOverridden: false,
            rnReviewNote: `HR held pay pending ${MIN_SHIFT_REST_GAP_HOURS}h rest-gap compliance review.`,
            updatedAtIso: nowIso,
          }
        : {
            hrRestGapOverridden: true,
            verificationStatus: "PENDING_REVIEW",
            rnReviewNote: "HR approved rest-gap exception after supervisor check.",
            updatedAtIso: nowIso,
          };

    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch(
        `/api/payroll/shifts/${encodeURIComponent(shiftId)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "x-vacs-role": "HR",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ actorRole: "HR", patch }),
        }
      );
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.message || "Could not update payroll shift review.");
      }
      showNotice("Updated rest-gap review status on shift record.");
    } catch (err: any) {
      showNotice(err?.message || "Update failed.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateApplicantCompliance = async (
    app: any,
    guarantorStatus: "VERIFIED" | "PENDING"
  ) => {
    setBusyId(app.id);
    const note = (noteDrafts[app.id] ?? app.hrComplianceNote ?? "").trim();
    const nowIso = getWatNowIso();
    try {
      await updateDoc(doc(db, "applications", app.id), {
        guarantorStatus,
        hrComplianceNote: note,
        reviewedBy: user?.fullName || user?.full_name || user?.displayName || user?.email || "Staff Account",
        reviewedAt: nowIso,
      });
      await logHrAudit(
        "HR_APPLICANT_GUARANTOR",
        app.id,
        `Set applicant ${app.fullName} guarantorStatus to ${guarantorStatus}`
      );
      showNotice(
        `Updated guarantor check for ${app.fullName} (${guarantorStatus}).`
      );
    } catch (err: any) {
      showNotice(err?.message || "Could not save applicant check.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const menuItems = [
    {
      path: "/admin/hr",
      label: "HR Overview",
      mobileLabel: "Home",
      icon: LayoutDashboard,
      keywords: "hr overview summary metrics safety queue",
    },
    {
      path: "/admin/hr/staff",
      label: "Staff Directory & KYC",
      mobileLabel: "Staff",
      icon: UserCheck,
      section: "People & Clients",
      keywords: "staff directory kyc credentials guarantors",
    },
    {
      path: "/admin/hr/eligibility",
      label: "Eligibility Gate",
      mobileLabel: "Clearance",
      icon: ShieldCheck,
      section: "People & Clients",
      keywords: "eligibility gate cleared held verification",
    },
    {
      path: "/admin/hr/applicants",
      label: "Staff Onboarding",
      mobileLabel: "Hiring",
      icon: UserPlus,
      badgeCount: pendingApps.length,
      section: "People & Clients",
      keywords: "applicants onboarding hiring guarantors",
    },
    {
      path: "/admin/hr/clients",
      label: "Clients & Families",
      mobileLabel: "Clients",
      icon: Users,
      section: "People & Clients",
      keywords: "clients families households accounts",
    },
    {
      path: "/admin/hr/enrollments",
      label: "Care Recipients",
      mobileLabel: "Recipients",
      icon: Heart,
      section: "People & Clients",
      keywords: "care recipients beneficiaries intake requests",
    },
    {
      path: "/admin/hr/scheduling",
      label: "Scheduling & Routing",
      mobileLabel: "Shifts",
      icon: Calendar,
      section: "Scheduling & Verification",
      keywords: "scheduling shifts dispatch routing caregivers roster",
    },
    {
      path: "/admin/hr/split-shifts",
      label: "Split-Shift & Fatigue",
      mobileLabel: "Fatigue",
      icon: Clock,
      badgeCount: fatigueShifts.length,
      section: "Scheduling & Verification",
      keywords: "split shifts rest gap fatigue guard relief pairing",
    },
    {
      path: "/admin/hr/attendance",
      label: "Attendance & Hours",
      mobileLabel: "Attendance",
      icon: CheckCircle2,
      section: "Scheduling & Verification",
      keywords: "attendance check in out verified hours gps",
    },
    {
      path: "/admin/hr/proof-of-service",
      label: "Proof of Service",
      mobileLabel: "Proof",
      icon: Camera,
      section: "Scheduling & Verification",
      keywords: "proof of service clock in clock out live camera verified pending",
    },
    {
      path: "/admin/hr/transport",
      label: "Transport & Logistics",
      mobileLabel: "Transport",
      icon: Truck,
      section: "Scheduling & Verification",
      keywords: "transport logistics travel requests driver transfer",
    },
    {
      path: "/admin/hr/finances",
      label: "Billing & Finance",
      mobileLabel: "Billing",
      icon: CreditCard,
      section: "Finance & Billing",
      keywords: "billing finance invoices bank proofs ledger agreements",
    },
    {
      path: "/admin/hr/payroll",
      label: "Payroll & Payouts",
      mobileLabel: "Payroll",
      icon: FileText,
      section: "Finance & Billing",
      keywords: "payroll payouts caregiver wages disbursements",
    },
    {
      path: "/admin/hr/calculator",
      label: "Price Quote",
      mobileLabel: "Quote",
      icon: Calculator,
      section: "Finance & Billing",
      keywords: "price quote bill calculator service tiers",
    },
    {
      path: "/admin/hr/margins",
      label: "Tier Rates & Split Pay",
      mobileLabel: "Rates",
      icon: Wallet,
      section: "Finance & Billing",
      keywords: "tier rates split pay margins primary relief",
    },
    {
      path: "/admin/hr/referrals",
      label: "Referrals & Payouts",
      mobileLabel: "Referrals",
      icon: Heart,
      section: "Finance & Billing",
      keywords: "referrals commission payouts attribution",
    },
    {
      path: "/admin/hr/crm",
      label: "CRM & Client Leads",
      mobileLabel: "CRM",
      icon: Briefcase,
      section: "Growth, Legal & Analytics",
      keywords: "crm leads family inquiries pipeline outreach",
    },
    {
      path: "/admin/hr/contracts",
      label: "Contracts & Disputes",
      mobileLabel: "Contracts",
      icon: Scale,
      section: "Growth, Legal & Analytics",
      keywords: "contracts agreements legal overdue payment disputes",
    },
    {
      path: "/admin/hr/analytics",
      label: "Analytics & Reports",
      mobileLabel: "Analytics",
      icon: ShieldCheck,
      section: "Growth, Legal & Analytics",
      keywords: "analytics financial summaries reports kpis compliance",
    },
    {
      path: "/admin/hr/tickets",
      label: "Family Support Tickets",
      mobileLabel: "Tickets",
      icon: MessageSquare,
      section: "Compliance & Workspace",
      keywords: "support tickets family complaints requests billing help",
    },
    {
      path: "/admin/hr/audit",
      label: "Routine & Safety Audit",
      mobileLabel: "Audit",
      icon: FileCheck2,
      section: "Compliance & Workspace",
      keywords: "routine safety audit camera proof shift locks",
    },
    {
      path: "/admin/hr/cliq",
      label: "Team Cliq",
      mobileLabel: "Cliq",
      icon: Users,
      section: "Compliance & Workspace",
      keywords: "cliq team messages collaboration",
    },
    {
      path: "/admin/hr/route-map",
      label: "Route Map",
      mobileLabel: "Route",
      icon: Navigation,
      section: "Compliance & Workspace",
      keywords: "route map directions trip ping navigation gps",
    },
    {
      path: "/admin/hr/id-cards",
      label: "Staff ID Cards",
      mobileLabel: "ID Cards",
      icon: CreditCard,
      section: "Compliance & Workspace",
      keywords: "staff id cards cr80 qr barcode verify",
    },
    {
      path: "/admin/hr/reprimands",
      label: "Staff Warnings",
      mobileLabel: "Warnings",
      icon: ShieldAlert,
      section: "Compliance & Workspace",
      keywords: "3 strike reprimand warnings lift request",
    },
    {
      path: "/admin/hr/my-referrals",
      label: "Refer & Earn (My Kit)",
      mobileLabel: "My Kit",
      icon: Gift,
      section: "Compliance & Workspace",
      keywords: "referrals refer earn campaigns flyers share handle personal",
    },
    {
      path: "/admin/hr/profile",
      label: "My HR Profile",
      mobileLabel: "Profile",
      icon: UserCheck,
      section: "Compliance & Workspace",
      keywords: "my hr profile portal link account",
    },
  ];

  const portalUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/login/hr`
      : "https://visitingangels.com.ng/login/hr";

  const copyPortalLink = async () => {
    try {
      await navigator.clipboard.writeText(portalUrl);
      setCopiedPortalUrl(true);
      setTimeout(() => setCopiedPortalUrl(false), 2500);
    } catch {
      // ignore
    }
  };

  return (
    <DashboardLayout user={user} onLogout={onLogout} menuItems={menuItems}>
      <div className="space-y-6 font-sans text-[#263044]">
        {feedback && (
          <div
            className={cn(
              "p-4 rounded-xl border text-sm font-semibold flex items-center justify-between gap-3",
              feedback.type === "success"
                ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
            )}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs font-bold underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        <Routes>
          {/* 1. HR Overview */}
          <Route
            index
            element={
              <div className="space-y-6">
                <section className="bg-[#212E61] text-white rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  <div className="space-y-2 max-w-2xl">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#CEA663]">
                      Human Resources &amp; Staff Safety Hub
                    </p>
                    <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                      Workforce Eligibility, Rest Gaps &amp; Split-Shift Continuity
                    </h2>
                    <p className="text-sm text-[#E6EAF0]/90 leading-relaxed">
                      Verify every caregiver&apos;s ID and 2 guarantors before fixed family placement, block unsafe back-to-back double shifts (&lt;{MIN_SHIFT_REST_GAP_HOURS}h rest), and coordinate Primary + Relief pairs for 12-hour and 24-hour plans.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3 shrink-0">
                    <Link to="/admin/hr/eligibility">
                      <Button variant="gold" className="rounded-xl gap-2">
                        <span>Review Eligibility Gate</span>
                        <ArrowRight size={16} />
                      </Button>
                    </Link>
                    <Link to="/admin/hr/split-shifts">
                      <Button
                        variant="outline"
                        className="rounded-xl border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white"
                      >
                        Manage Split Shifts
                      </Button>
                    </Link>
                  </div>
                </section>

                {/* KPI Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <Link
                    to="/admin/hr/eligibility?filter=ELIGIBLE"
                    className="group bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-1 hover:border-[#212E61] transition-colors focus:outline-none focus:ring-2 focus:ring-[#212E61]/30"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#667085]">
                        Cleared for Fixed Clients
                      </p>
                      <ArrowUpRight size={14} className="text-[#94A3B8] group-hover:text-[#212E61] transition-colors" />
                    </div>
                    <p className="text-3xl font-bold text-[#065F46] tabular-nums">
                      {eligibleCount}
                    </p>
                    <p className="text-xs text-[#667085]">
                      Out of {staffWithEligibility.length} Caregivers &amp; RNs
                    </p>
                  </Link>

                  <Link
                    to="/admin/hr/eligibility?filter=HOLD"
                    className="group bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-1 hover:border-[#212E61] transition-colors focus:outline-none focus:ring-2 focus:ring-[#212E61]/30"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#667085]">
                        Held Pending Verification
                      </p>
                      <ArrowUpRight size={14} className="text-[#94A3B8] group-hover:text-[#212E61] transition-colors" />
                    </div>
                    <p className="text-3xl font-bold text-[#991B1B] tabular-nums">
                      {heldCount}
                    </p>
                    <p className="text-xs text-[#667085]">
                      Missing ID, 2 guarantors, or clean record
                    </p>
                  </Link>

                  <Link
                    to="/admin/hr/split-shifts"
                    className="group bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-1 hover:border-[#212E61] transition-colors focus:outline-none focus:ring-2 focus:ring-[#212E61]/30"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#667085]">
                        Rest-Gap &amp; Overlap Flags
                      </p>
                      <ArrowUpRight size={14} className="text-[#94A3B8] group-hover:text-[#212E61] transition-colors" />
                    </div>
                    <p className="text-3xl font-bold text-[#92400E] tabular-nums">
                      {fatigueShifts.length}
                    </p>
                    <p className="text-xs text-[#667085]">
                      Mandatory {MIN_SHIFT_REST_GAP_HOURS}h gap between visits
                    </p>
                  </Link>

                  <Link
                    to="/admin/hr/applicants"
                    className="group bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-1 hover:border-[#212E61] transition-colors focus:outline-none focus:ring-2 focus:ring-[#212E61]/30"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#667085]">
                        Applicants Awaiting HR Check
                      </p>
                      <ArrowUpRight size={14} className="text-[#94A3B8] group-hover:text-[#212E61] transition-colors" />
                    </div>
                    <p className="text-3xl font-bold text-[#212E61] tabular-nums">
                      {pendingApps.length}
                    </p>
                    <p className="text-xs text-[#667085]">
                      New caregiver &amp; RN applications
                    </p>
                  </Link>
                </div>

                {/* Quick Action Split */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-bold text-[#212E61]">
                        4-Tier Non-Overlapping Summary
                      </h3>
                      <Link
                        to="/admin/hr/margins"
                        className="text-xs font-semibold text-[#0F4C5C] hover:underline"
                      >
                        Open Split Calculator →
                      </Link>
                    </div>
                    <div className="divide-y divide-[#E6EAF0]">
                      {SERVICE_TIERS.filter((t) => t.id !== "TIER_5").map(
                        (tier) => (
                          <div
                            key={tier.id}
                            className="py-3 flex items-center justify-between gap-3 text-sm"
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-[#212E61] truncate">
                                {tier.code} · {tier.dailyHoursLabel}
                              </p>
                              <p className="text-xs text-[#667085] truncate">
                                Min Rank: {getRankDefinition(tier.minRank).shortLabel} · Caregiver Pool{" "}
                                {formatNaira(tier.caregiverMonthlyPayNgn || 0)}
                              </p>
                            </div>
                            <div className="text-right shrink-0 tabular-nums">
                              <p className="font-bold text-[#212E61]">
                                {formatNaira(tier.baseMonthlyNgn)}/mo
                              </p>
                              <p className="text-xs font-semibold text-[#065F46]">
                                {tier.grossMarginPct?.toFixed(1)}% Margin
                              </p>
                            </div>
                          </div>
                        )
                      )}
                    </div>
                  </div>

                  <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-bold text-[#212E61]">
                        Priority Workforce &amp; Safety Queue
                      </h3>
                      <Link
                        to="/admin/hr/audit"
                        className="text-xs font-semibold text-[#0F4C5C] hover:underline"
                      >
                        Run Routine Audit →
                      </Link>
                    </div>

                    {fatigueShifts.length === 0 && heldCount === 0 ? (
                      <div className="p-5 rounded-xl bg-[#D1FAE5]/40 border border-[#A7F3D0] text-sm text-[#065F46] font-semibold flex items-center gap-3">
                        <CheckCircle2 size={20} className="shrink-0" />
                        <span>
                          All active staff meet HR Eligibility standards and no back-to-back rest-gap breaches are open.
                        </span>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {fatigueShifts.slice(0, 3).map((sh) => (
                          <div
                            key={sh.id}
                            className="p-3.5 rounded-xl bg-[#FEF3C7]/60 border border-[#FDE68A] space-y-1"
                          >
                            <p className="text-xs font-bold text-[#92400E]">
                              {sh.concurrencyBlocked
                                ? "Overlapping Clock-In Blocked"
                                : "Rest-Gap Fatigue Alert (<8h)"}
                            </p>
                            <p className="text-sm font-bold text-[#212E61]">
                              {sh.caregiverName} · {sh.clientName}
                            </p>
                            <p className="text-xs text-[#475569]">
                              {sh.restGapNote || sh.concurrencyConflictNote}
                            </p>
                          </div>
                        ))}
                        {staffWithEligibility
                          .filter((s) => !s.eligibility.eligible)
                          .slice(0, 3)
                          .map((st) => (
                            <div
                              key={st.id}
                              className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-[#212E61] truncate">
                                  {st.fullName || st.email}
                                </p>
                                <p className="text-xs text-[#991B1B] truncate">
                                  Hold: {st.eligibility.blockers.join(" · ")}
                                </p>
                              </div>
                              <Link
                                to="/admin/hr/eligibility"
                                className="text-xs font-bold text-[#212E61] underline shrink-0"
                              >
                                Review
                              </Link>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            }
          />

          {/* 2. HR Eligibility Gate */}
          <Route
            path="eligibility"
            element={
              <div className="space-y-6">
                <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                      <h2 className="text-xl font-bold text-[#212E61]">
                        HR Eligibility Gate (Fixed-Client Continuity)
                      </h2>
                      <p className="text-sm text-[#667085]">
                        Only caregivers with verified ID/KYC, 2 verified guarantors, clean attendance, and active HR clearance may lead Tier 2–5 or fixed family schedules.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {(["ALL", "ELIGIBLE", "HOLD"] as const).map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setEligibilityFilter(tab)}
                          className={cn(
                            "px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold border cursor-pointer",
                            eligibilityFilter === tab
                              ? "bg-[#212E61] text-white border-[#212E61]"
                              : "bg-[#F7F8FA] text-[#667085] border-[#E6EAF0] hover:text-[#212E61]"
                          )}
                        >
                          {tab === "ALL"
                            ? `All Staff (${staffWithEligibility.length})`
                            : tab === "ELIGIBLE"
                            ? `Eligible (${eligibleCount})`
                            : `On Hold (${heldCount})`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <input
                    type="text"
                    value={staffSearch}
                    onChange={(e) => setStaffSearch(e.target.value)}
                    placeholder="Search caregiver or RN by name, email, or rank (PCA, HCA, SCA I, SCA II)..."
                    className="w-full h-11 px-4 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm outline-none focus:border-[#212E61] focus:bg-white"
                  />
                </div>

                <div className="space-y-4">
                  {filteredStaff.map((st) => {
                    const gate = st.eligibility;
                    const noteVal =
                      noteDrafts[st.id] ?? st.hrComplianceNote ?? "";
                    return (
                      <div
                        key={st.id}
                        className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4"
                      >
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-lg font-bold text-[#212E61]">
                                {st.fullName || st.full_name || st.email}
                              </h3>
                              <span className="px-2.5 py-0.5 rounded-md bg-[#EEF6F6] border border-[#A3C7CF] text-xs font-semibold text-[#0F4C5C] tabular-nums">
                                {st.role === "RN"
                                  ? "RN Supervisor"
                                  : `${gate.rankShortLabel} · ${gate.rankMultiplier.toFixed(2)}x`}
                              </span>
                              <span
                                className={cn(
                                  "px-2.5 py-0.5 rounded-md text-xs font-semibold border",
                                  gate.eligible
                                    ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                                    : "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                                )}
                              >
                                {gate.eligible
                                  ? "Cleared for Fixed Clients"
                                  : "Blocked by HR Gate"}
                              </span>
                            </div>
                            <p className="text-xs text-[#667085]">
                              {st.email} · Hub: {(st.branchId || "owerri").toUpperCase()}
                            </p>
                          </div>

                          <div className="flex flex-wrap gap-2 shrink-0">
                            <Button
                              type="button"
                              size="sm"
                              variant={
                                st.hrFixedClientEligible === false
                                  ? "primary"
                                  : "outline"
                              }
                              disabled={busyId === st.id}
                              onClick={() =>
                                handleUpdateStaffGate(st, {
                                  hrFixedClientEligible:
                                    st.hrFixedClientEligible === false
                                      ? true
                                      : false,
                                })
                              }
                              className="min-h-[40px] rounded-xl text-xs font-semibold"
                            >
                              {st.hrFixedClientEligible === false
                                ? "Restore Fixed-Client Clearance"
                                : "Hold Fixed Assignments"}
                            </Button>

                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busyId === st.id}
                              onClick={() =>
                                handleUpdateStaffGate(st, {
                                  guarantorStatus: gate.guarantorsVerified
                                    ? "PENDING"
                                    : "VERIFIED",
                                })
                              }
                              className="min-h-[40px] rounded-xl text-xs font-semibold"
                            >
                              {gate.guarantorsVerified
                                ? "Guarantors Verified"
                                : "Verify 2 Guarantors"}
                            </Button>

                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busyId === st.id}
                              onClick={() =>
                                handleUpdateStaffGate(st, {
                                  attendanceHold: !st.attendanceHold,
                                })
                              }
                              className="min-h-[40px] rounded-xl text-xs font-semibold"
                            >
                              {st.attendanceHold
                                ? "Clear Attendance Hold"
                                : "Set Attendance Hold"}
                            </Button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                          <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                            <p className="text-[#667085]">Identity &amp; KYC</p>
                            <p
                              className={cn(
                                "font-bold mt-0.5",
                                gate.kycVerified
                                  ? "text-[#065F46]"
                                  : "text-[#991B1B]"
                              )}
                            >
                              {gate.kycVerified ? "Verified" : "Pending"}
                            </p>
                          </div>
                          <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                            <p className="text-[#667085]">2 Guarantors</p>
                            <p
                              className={cn(
                                "font-bold mt-0.5",
                                gate.guarantorsVerified
                                  ? "text-[#065F46]"
                                  : "text-[#991B1B]"
                              )}
                            >
                              {gate.guarantorsVerified ? "Verified" : "Pending"}
                            </p>
                          </div>
                          <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                            <p className="text-[#667085]">Attendance Record</p>
                            <p
                              className={cn(
                                "font-bold mt-0.5",
                                gate.cleanAttendance
                                  ? "text-[#065F46]"
                                  : "text-[#991B1B]"
                              )}
                            >
                              {gate.cleanAttendance
                                ? "Clean (0 Flags)"
                                : "Flagged / On Hold"}
                            </p>
                          </div>
                          <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                            <p className="text-[#667085]">Account Status</p>
                            <p
                              className={cn(
                                "font-bold mt-0.5",
                                gate.activeStatus
                                  ? "text-[#065F46]"
                                  : "text-[#991B1B]"
                              )}
                            >
                              {gate.activeStatus ? "Active" : st.status}
                            </p>
                          </div>
                        </div>

                        {gate.blockers.length > 0 && (
                          <p className="text-xs font-semibold text-[#991B1B]">
                            Blockers: {gate.blockers.join(" · ")}
                          </p>
                        )}

                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={noteVal}
                            onChange={(e) =>
                              setNoteDrafts((prev) => ({
                                ...prev,
                                [st.id]: e.target.value,
                              }))
                            }
                            placeholder="Add HR compliance or guarantor verification note..."
                            className="flex-1 h-10 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs outline-none focus:bg-white"
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busyId === st.id}
                            onClick={() => handleUpdateStaffGate(st, {})}
                            className="h-10 rounded-xl text-xs font-semibold shrink-0"
                          >
                            Save HR Note
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            }
          />

          {/* 3. Split-Shift & Fatigue Guard */}
          <Route
            path="split-shifts"
            element={
              <div className="space-y-6">
                <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-2">
                  <h2 className="text-xl font-bold text-[#212E61]">
                    Split-Shift Pairing &amp; {MIN_SHIFT_REST_GAP_HOURS}-Hour Fatigue Guard
                  </h2>
                  <p className="text-sm text-[#667085]">
                    Tier 3 (12-Hr) and Tier 4 (24-Hr Day-7 Rotation) require paired Primary + Designated Relief caregivers. No caregiver is permitted to work back-to-back double shifts without an {MIN_SHIFT_REST_GAP_HOURS}-hour rest gap.
                  </p>
                </div>

                {/* Fatigue / Overlap Alerts from Payroll Engine */}
                <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-bold text-[#212E61]">
                      Rest-Gap &amp; Concurrency Alerts ({fatigueShifts.length})
                    </h3>
                    <span className="text-xs font-semibold text-[#667085]">
                      Minimum Rest Gap: {MIN_SHIFT_REST_GAP_HOURS} Hours
                    </span>
                  </div>

                  {fatigueShifts.length === 0 ? (
                    <div className="p-4 rounded-xl bg-[#D1FAE5]/40 border border-[#A7F3D0] text-sm font-semibold text-[#065F46]">
                      No unresolved rest-gap or concurrent clock-in violations detected across active payroll shifts.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {fatigueShifts.map((sh) => (
                        <div
                          key={sh.id}
                          className="p-4 rounded-xl bg-[#FEF3C7]/40 border border-[#FDE68A] flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                        >
                          <div className="space-y-1 min-w-0">
                            <p className="text-sm font-bold text-[#212E61]">
                              {sh.caregiverName} ({sh.rank}) → {sh.clientName}
                            </p>
                            <p className="text-xs font-mono text-[#475569] tabular-nums">
                              {sh.shiftDate} · {sh.clockIn12hWAT} to{" "}
                              {sh.clockOut12hWAT} · {sh.serviceTierLabel}
                            </p>
                            <p className="text-xs font-semibold text-[#92400E]">
                              {sh.restGapNote || sh.concurrencyConflictNote}
                            </p>
                          </div>
                          {sh.restGapFlagged && !sh.concurrencyBlocked && (
                            <div className="flex flex-wrap gap-2 shrink-0">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busyId === sh.id}
                                onClick={() =>
                                  handleReviewFatiguePayrollShift(
                                    sh.id,
                                    "FLAG_REST_GAP"
                                  )
                                }
                                className="rounded-xl text-xs font-semibold border-[#FECACA] text-[#991B1B]"
                              >
                                Hold Shift Pay
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                disabled={busyId === sh.id}
                                onClick={() =>
                                  handleReviewFatiguePayrollShift(
                                    sh.id,
                                    "OVERRIDE_REST_GAP"
                                  )
                                }
                                className="rounded-xl text-xs font-semibold"
                              >
                                Approve Exception
                              </Button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Scheduled Tier 3 / Tier 4 Primary + Relief Pairing */}
                <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
                  <h3 className="text-lg font-bold text-[#212E61]">
                    Tier 3 &amp; Tier 4 Primary + Relief Shift Registry ({splitShifts.length})
                  </h3>

                  {splitShifts.length === 0 ? (
                    <p className="text-sm text-[#667085]">
                      No Tier 3 or Tier 4 shifts scheduled yet. Create shifts in Scheduling Manager to pair Primary and Relief coverage.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {splitShifts.map((sh) => {
                        const selectedRelief =
                          reliefDrafts[sh.id] ?? sh.reliefCaregiverId ?? "";
                        return (
                          <div
                            key={sh.id}
                            className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex flex-col xl:flex-row xl:items-center justify-between gap-4"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold text-[#212E61]">
                                  {sh.caregiverName} → {sh.clientName}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-white border border-[#E6EAF0] text-xs font-semibold text-[#0F4C5C]">
                                  {sh.tierLabel || sh.serviceTier}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-white border border-[#E6EAF0] text-xs font-semibold text-[#263044]">
                                  {sh.shiftAssignmentRole === "RELIEF"
                                    ? "Designated Relief"
                                    : "Primary Continuity"}
                                </span>
                                {sh.hrFatigueHold && (
                                  <span className="px-2 py-0.5 rounded bg-[#FEE2E2] border border-[#FECACA] text-xs font-semibold text-[#991B1B]">
                                    HR Fatigue Hold
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-[#667085]">
                                {formatWatDate(sh.startTime)} ·{" "}
                                {formatWatTime(sh.startTime, false)} to{" "}
                                {formatWatTime(sh.endTime, false)}
                                {sh.reliefCaregiverName
                                  ? ` · Relief: ${sh.reliefCaregiverName}`
                                  : " · No relief paired yet"}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <select
                                value={selectedRelief}
                                onChange={(e) =>
                                  setReliefDrafts((prev) => ({
                                    ...prev,
                                    [sh.id]: e.target.value,
                                  }))
                                }
                                className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs font-semibold text-[#212E61]"
                              >
                                <option value="">No Relief Paired</option>
                                {staffWithEligibility
                                  .filter(
                                    (s) =>
                                      s.id !== sh.caregiverId &&
                                      s.eligibility.eligible
                                  )
                                  .map((s) => (
                                    <option key={s.id} value={s.id}>
                                      {s.fullName || s.email} (
                                      {s.eligibility.rankShortLabel})
                                    </option>
                                  ))}
                              </select>
                              <Button
                                type="button"
                                size="sm"
                                disabled={busyId === sh.id}
                                onClick={() => handleAssignReliefOnShift(sh)}
                                className="h-10 rounded-xl text-xs font-semibold"
                              >
                                Save Relief Pair
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busyId === sh.id}
                                onClick={() => handleToggleFatigueHold(sh)}
                                className="h-10 rounded-xl text-xs font-semibold"
                              >
                                {sh.hrFatigueHold ? "Clear Hold" : "Fatigue Hold"}
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            }
          />

          {/* 4. Tier Rates & Split Pay Calculator */}
          <Route
            path="margins"
            element={
              <div className="space-y-6">
                <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-bold text-[#212E61]">
                        VACS 2026 Rate Card, Margins &amp; 160-Hr Staff Pay Schedule
                      </h2>
                      <p className="text-sm text-[#667085]">
                        Live pricing bands with separated Caregiver Base Pool, RN Supervision allocation, ~30% VACS gross profit, and standard {STANDARD_MONTHLY_WORK_HOURS}-hr hourly equivalents.
                      </p>
                    </div>
                    <Link to="/admin/hr/calculator">
                      <Button variant="outline" size="sm" className="rounded-xl text-xs font-semibold gap-1.5">
                        <Calculator size={14} />
                        Open Full Bill &amp; Earnings Calculator
                      </Button>
                    </Link>
                  </div>

                  {/* Mobile 1-column cards (no horizontal table scrolling) */}
                  <div className="grid grid-cols-1 gap-3 md:hidden tabular-nums">
                    {SERVICE_TIERS.filter((t) => t.id !== "TIER_5").map((t) => {
                      const live = rateCard.tiers[t.id] || t;
                      const clientMonthly = Math.round(live.baseMonthlyNgn || 0);
                      const caregiverPool = Math.round(live.caregiverMonthlyPayNgn || t.caregiverMonthlyPayNgn || 0);
                      const rnAlloc = Math.round(live.rnOversightAllocationNgn || t.rnOversightAllocationNgn || 0);
                      const vacsProfit = Math.max(0, clientMonthly - caregiverPool - rnAlloc);
                      const marginPct = clientMonthly > 0 ? (vacsProfit / clientMonthly) * 100 : 0;
                      const caregiverHourly = caregiverPool / STANDARD_MONTHLY_WORK_HOURS;
                      const minRankCode = live.minRank || t.minRank;
                      const mult = rateCard.rankMultipliers?.[minRankCode] ?? getRankDefinition(minRankCode).multiplier;

                      return (
                        <div
                          key={t.id}
                          className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-bold text-[#212E61] text-sm">
                                {live.name || t.name}
                              </p>
                              <p className="text-xs text-[#667085]">
                                {live.scheduleLabel || `${t.dailyHoursLabel} · ${t.monthlyHoursLabel}`}
                              </p>
                            </div>
                            <span className="text-xs font-bold text-[#065F46] shrink-0">
                              {marginPct.toFixed(1)}% Margin
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E6EAF0] text-xs">
                            <div>
                              <p className="text-[#667085]">Client Monthly</p>
                              <p className="font-bold text-[#212E61]">
                                {formatNaira(clientMonthly)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[#667085]">Caregiver Pool</p>
                              <p className="font-semibold text-[#212E61]">
                                {formatNaira(caregiverPool)} (≈ ₦{Math.round(caregiverHourly).toLocaleString()}/hr)
                              </p>
                            </div>
                            <div>
                              <p className="text-[#667085]">RN Supervision</p>
                              <p className="font-medium">
                                {formatNaira(rnAlloc)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[#667085]">VACS Profit / Rank</p>
                              <p className="font-semibold text-[#065F46]">
                                {formatNaira(vacsProfit)} · {getRankDefinition(minRankCode).shortLabel} ({mult.toFixed(2)}x)
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Tablet & Laptop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-[#E6EAF0] text-xs font-bold uppercase tracking-wider text-[#667085]">
                          <th className="py-3 pr-4">Tier &amp; Hours</th>
                          <th className="py-3 pr-4">Min Rank</th>
                          <th className="py-3 pr-4 text-right">Client Monthly</th>
                          <th className="py-3 pr-4 text-right">Caregiver Pay (160h)</th>
                          <th className="py-3 pr-4 text-right">RN Supervision</th>
                          <th className="py-3 text-right">VACS Profit (%)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E6EAF0] tabular-nums">
                        {SERVICE_TIERS.filter((t) => t.id !== "TIER_5").map((t) => {
                          const live = rateCard.tiers[t.id] || t;
                          const clientMonthly = Math.round(live.baseMonthlyNgn || 0);
                          const caregiverPool = Math.round(live.caregiverMonthlyPayNgn || t.caregiverMonthlyPayNgn || 0);
                          const rnAlloc = Math.round(live.rnOversightAllocationNgn || t.rnOversightAllocationNgn || 0);
                          const vacsProfit = Math.max(0, clientMonthly - caregiverPool - rnAlloc);
                          const marginPct = clientMonthly > 0 ? (vacsProfit / clientMonthly) * 100 : 0;
                          const caregiverHourly = caregiverPool / STANDARD_MONTHLY_WORK_HOURS;
                          const minRankCode = live.minRank || t.minRank;
                          const mult = rateCard.rankMultipliers?.[minRankCode] ?? getRankDefinition(minRankCode).multiplier;

                          return (
                            <tr key={t.id}>
                              <td className="py-3.5 pr-4">
                                <p className="font-bold text-[#212E61]">
                                  {live.name || t.name}
                                </p>
                                <p className="text-xs text-[#667085]">
                                  {live.scheduleLabel || `${t.dailyHoursLabel} · ${t.monthlyHoursLabel}`}
                                </p>
                              </td>
                              <td className="py-3.5 pr-4 font-semibold">
                                {getRankDefinition(minRankCode).shortLabel} ({mult.toFixed(2)}x)
                              </td>
                              <td className="py-3.5 pr-4 text-right font-bold text-[#212E61]">
                                {formatNaira(clientMonthly)}
                              </td>
                              <td className="py-3.5 pr-4 text-right">
                                <span className="font-semibold text-[#212E61]">{formatNaira(caregiverPool)}</span>
                                <span className="block text-xs text-[#667085]">
                                  ₦{caregiverHourly.toFixed(2)}/hr (≈ ₦{Math.round(caregiverHourly).toLocaleString()}/hr)
                                </span>
                              </td>
                              <td className="py-3.5 pr-4 text-right">
                                {formatNaira(rnAlloc)}
                              </td>
                              <td className="py-3.5 text-right font-bold text-[#065F46]">
                                {formatNaira(vacsProfit)} ({marginPct.toFixed(1)}%)
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Tier 5 On-Call Standby & Crisis Blocks */}
                  <div className="pt-3 border-t border-[#E6EAF0] space-y-3">
                    <h3 className="text-sm font-bold text-[#212E61]">
                      Tier 5: On-Call Standby &amp; 24-Hr Crisis Surge Blocks (Feeding +{formatNaira(rateCard.subsistence?.dailyFeedingAllowanceNgn || 2500)}/day Pass-Through)
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
                      {(["STANDBY_ONLY", "SURGE_3_DAY", "SURGE_7_DAY", "SURGE_14_DAY"] as const).map((blk) => {
                        const q = calcTier5EpisodeQuote(blk, "FEEDING_ALLOWANCE", rateCard);
                        return (
                          <div key={blk} className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-1">
                            <p className="text-xs font-bold text-[#212E61]">{q.label}</p>
                            <p className="text-sm font-bold text-[#263044]">Client: {formatNaira(q.careClientNgn)}</p>
                            <p className="text-xs text-[#475569]">Caregiver: {formatNaira(q.caregiverPayoutNgn)}</p>
                            <p className="text-xs font-semibold text-[#065F46]">
                              Margin: {formatNaira(q.vacsMarginNgn)} ({q.marginPct.toFixed(1)}%)
                            </p>
                            {q.feedingAllowanceNgn > 0 && (
                              <p className="text-xs text-[#86602B]">
                                Feeding Pass-Through: +{formatNaira(q.feedingAllowanceNgn)}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* All 7 Staff Compensation Roles (160 Hours/Month Standard Basis) */}
                  <div className="pt-3 border-t border-[#E6EAF0] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-[#212E61]">
                          All 7 VACS Staff Roles — Hourly &amp; Monthly Compensation ({STANDARD_MONTHLY_WORK_HOURS} Hrs/Mo Basis)
                        </h3>
                        <p className="text-xs text-[#667085]">
                          Federal Minimum Wage Floor: {formatNaira(rateCard.benchmarks?.federalMinWageNgn || 70000)}/mo · Internal Staff Academy Waiver: ₦0 across Levels 1–4.
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
                      {getStaffCompensationSchedule(rateCard).map((role) => (
                        <div key={role.roleCode} className="p-3.5 rounded-xl bg-[#FAFBFD] border border-[#E6EAF0] space-y-1">
                          <p className="text-xs font-bold text-[#212E61]">{role.title}</p>
                          <p className="text-base font-bold text-[#263044]">{formatNaira(role.monthlyBaseNgn)} / mo</p>
                          <p className="text-xs text-[#0F4C5C] font-semibold">
                            Exact ₦{role.hourlyExactNgn.toFixed(2)}/hr (≈ {formatNaira(role.hourlyDisplayNgn)}/hr)
                          </p>
                          <p className="text-[11px] text-[#667085]">{role.tierReference}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Split-Shift Payroll Allocator */}
                <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-5">
                  <div>
                    <h3 className="text-lg font-bold text-[#212E61]">
                      Tier 3 &amp; Tier 4 Primary vs. Designated Relief Split Pay
                    </h3>
                    <p className="text-sm text-[#667085]">
                      Calculate how the monthly Caregiver Pool is split automatically when a Designated Relief covers rest gaps or Day-7 live-in rotations.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1">
                        Service Tier
                      </label>
                      <select
                        value={calcTierId}
                        onChange={(e) =>
                          setCalcTierId(e.target.value as ServiceTierId)
                        }
                        className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-semibold"
                      >
                        <option value="TIER_3">
                          Tier 3 ({formatNaira(rateCard.tiers.TIER_3.caregiverMonthlyPayNgn || 120000)} Pool)
                        </option>
                        <option value="TIER_4">
                          Tier 4 ({formatNaira(rateCard.tiers.TIER_4.caregiverMonthlyPayNgn || 155000)} Pool)
                        </option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1">
                        Primary Caregiver Days/Shifts
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={calcPrimaryShifts}
                        onChange={(e) =>
                          setCalcPrimaryShifts(
                            Math.max(1, Number(e.target.value) || 1)
                          )
                        }
                        className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-semibold tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1">
                        Designated Relief Days/Shifts
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={calcReliefShifts}
                        onChange={(e) =>
                          setCalcReliefShifts(
                            Math.max(0, Number(e.target.value) || 0)
                          )
                        }
                        className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-semibold tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1">
                        Live-In Meals (Tier 4)
                      </label>
                      <select
                        value={calcSubsistence}
                        disabled={calcTierId !== "TIER_4"}
                        onChange={(e) =>
                          setCalcSubsistence(
                            e.target.value as SubsistenceOption
                          )
                        }
                        className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-semibold disabled:opacity-60"
                      >
                        <option value="HOUSEHOLD_MEALS">
                          Client Provides Meals (₦0)
                        </option>
                        <option value="FEEDING_ALLOWANCE">
                          Feeding Allowance ({formatNaira(rateCard.subsistence?.dailyFeedingAllowanceNgn || 2500)}/day)
                        </option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 tabular-nums">
                    <div className="p-4 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF]">
                      <p className="text-xs font-semibold text-[#0F4C5C]">
                        Primary Caregiver Share
                      </p>
                      <p className="text-2xl font-bold text-[#212E61] mt-1">
                        {formatNaira(splitCalcResult.primaryShareNgn)}
                      </p>
                      <p className="text-xs text-[#475569] mt-0.5">
                        {formatNaira(splitCalcResult.perPrimaryShiftNgn)}/shift ·{" "}
                        {splitCalcResult.primaryShiftsCount} shifts
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-[#F7F0E4] border border-[#CEA663]/50">
                      <p className="text-xs font-semibold text-[#86602B]">
                        Designated Relief Share
                      </p>
                      <p className="text-2xl font-bold text-[#212E61] mt-1">
                        {formatNaira(splitCalcResult.reliefShareNgn)}
                      </p>
                      <p className="text-xs text-[#475569] mt-0.5">
                        {formatNaira(splitCalcResult.perReliefShiftNgn)}/shift ·{" "}
                        {splitCalcResult.reliefShiftsCount} shifts
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                      <p className="text-xs font-semibold text-[#667085]">
                        RN Supervision &amp; Feeding
                      </p>
                      <p className="text-2xl font-bold text-[#212E61] mt-1">
                        {formatNaira(
                          splitCalcResult.rnOversightNgn +
                            splitCalcResult.subsistenceNgn
                        )}
                      </p>
                      <p className="text-xs text-[#475569] mt-0.5">
                        RN {formatNaira(splitCalcResult.rnOversightNgn)} + Meals{" "}
                        {formatNaira(splitCalcResult.subsistenceNgn)}
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-[#D1FAE5]/40 border border-[#A7F3D0]">
                      <p className="text-xs font-semibold text-[#065F46]">
                        VACS Gross Profit
                      </p>
                      <p className="text-2xl font-bold text-[#065F46] mt-1">
                        {formatNaira(splitCalcResult.vacsGrossProfitNgn)}
                      </p>
                      <p className="text-xs text-[#065F46] mt-0.5">
                        {splitCalcResult.vacsMarginPct.toFixed(1)}% of{" "}
                        {formatNaira(splitCalcResult.clientMonthlyRateNgn)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            }
          />

          {/* 5. Routine & Safety Audit */}
          <Route
            path="audit"
            element={
              <div className="space-y-6">
                <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-2">
                  <h2 className="text-xl font-bold text-[#212E61]">
                    Routine, Clock-In Lock &amp; Camera Proof Audit
                  </h2>
                  <p className="text-sm text-[#667085]">
                    Live verification of Nigeria WAT 12-hour AM/PM schedules, single-caregiver client locks, 12:00 PM WAT counter resets, and live camera proof-of-care enforcement.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3">
                    <div className="flex items-center gap-2.5 text-[#212E61]">
                      <Clock size={20} />
                      <h3 className="text-base font-bold">
                        12-Hour AM/PM WAT Clock Standard
                      </h3>
                    </div>
                    <p className="text-sm text-[#475569]">
                      Current Nigeria Time:{" "}
                      <span className="font-bold text-[#212E61]">
                        {formatWatTime(getWatNowMs(), true)}
                      </span>
                    </p>
                    <p className="text-xs text-[#667085]">
                      Latest 12:00 PM WAT daily archive boundary:{" "}
                      <span className="font-semibold text-[#212E61]">
                        {routineAuditMetrics.noonBoundaryWat}
                      </span>{" "}
                      ({routineAuditMetrics.recentNoonArchives} archived entries in last cycle).
                    </p>
                  </div>

                  <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3">
                    <div className="flex items-center gap-2.5 text-[#212E61]">
                      <Camera size={20} />
                      <h3 className="text-base font-bold">
                        Live Camera Proof Enforcement
                      </h3>
                    </div>
                    <p className="text-sm text-[#475569] tabular-nums">
                      <span className="font-bold text-[#065F46]">
                        {routineAuditMetrics.liveCameraCount}
                      </span>{" "}
                      / {routineAuditMetrics.photoLogsCount} logged photo proofs captured strictly via live camera.
                    </p>
                    <p className="text-xs text-[#667085]">
                      Gallery uploads are disabled across Care Activity proof capture; every photo carries a WAT timestamp watermark.
                    </p>
                  </div>

                  <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3 md:col-span-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 text-[#212E61]">
                        <Lock size={20} />
                        <h3 className="text-base font-bold">
                          Active Client Shift Locks ({routineAuditMetrics.activeLocks.length})
                        </h3>
                      </div>
                      <span className="text-xs font-semibold text-[#0F4C5C]">
                        Concurrent Duplicate Clock-In Guard Active
                      </span>
                    </div>

                    {routineAuditMetrics.activeLocks.length === 0 ? (
                      <p className="text-sm text-[#667085]">
                        No caregivers are currently clocked into an active home visit.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {routineAuditMetrics.activeLocks.map((lk) => (
                          <div
                            key={lk.clientId}
                            className="p-3.5 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] space-y-1"
                          >
                            <p className="text-sm font-bold text-[#212E61]">
                              {lk.clientName}
                            </p>
                            <p className="text-xs text-[#0F4C5C] font-semibold">
                              Locked to: {lk.activeStaffName} (
                              {lk.activeStaffRank})
                            </p>
                            <p className="text-xs text-[#475569]">
                              Clocked In: {lk.clockInTimeWAT}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            }
          />

          {/* 6. Staff Onboarding & Guarantors */}
          <Route
            path="applicants"
            element={
              <div className="space-y-6">
                <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-2">
                  <h2 className="text-xl font-bold text-[#212E61]">
                    Staff Onboarding &amp; Guarantor Verification
                  </h2>
                  <p className="text-sm text-[#667085]">
                    Verify two guarantors and record HR screening notes for incoming caregivers and RNs before final Super Admin activation.
                  </p>
                </div>

                {applications.length === 0 ? (
                  <div className="bg-white border border-[#E6EAF0] rounded-2xl p-8 text-center text-sm text-[#667085]">
                    No caregiver or RN applications are currently in the queue.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {applications.map((app) => {
                      const gStatus = app.guarantorStatus || "PENDING";
                      const noteVal =
                        noteDrafts[app.id] ?? app.hrComplianceNote ?? "";
                      return (
                        <div
                          key={app.id}
                          className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4"
                        >
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                            <div>
                              <h3 className="text-base font-bold text-[#212E61]">
                                {app.fullName || app.email}
                              </h3>
                              <p className="text-xs text-[#667085]">
                                {app.rankLabel || app.requestedRank || "PCA"} ·{" "}
                                {app.email} · {app.phone || "No phone"}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={cn(
                                  "px-2.5 py-1 rounded-md text-xs font-semibold border",
                                  gStatus === "VERIFIED"
                                    ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                                    : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                                )}
                              >
                                Guarantors: {gStatus}
                              </span>
                              <Button
                                type="button"
                                size="sm"
                                variant={
                                  gStatus === "VERIFIED" ? "outline" : "primary"
                                }
                                disabled={busyId === app.id}
                                onClick={() =>
                                  handleUpdateApplicantCompliance(
                                    app,
                                    gStatus === "VERIFIED"
                                      ? "PENDING"
                                      : "VERIFIED"
                                  )
                                }
                                className="rounded-xl text-xs font-semibold"
                              >
                                {gStatus === "VERIFIED"
                                  ? "Mark Pending"
                                  : "Verify 2 Guarantors"}
                              </Button>
                            </div>
                          </div>

                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={noteVal}
                              onChange={(e) =>
                                setNoteDrafts((prev) => ({
                                  ...prev,
                                  [app.id]: e.target.value,
                                }))
                              }
                              placeholder="HR interview or guarantor phone check notes..."
                              className="flex-1 h-10 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs outline-none focus:bg-white"
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busyId === app.id}
                              onClick={() =>
                                handleUpdateApplicantCompliance(
                                  app,
                                  gStatus === "VERIFIED"
                                    ? "VERIFIED"
                                    : "PENDING"
                                )
                              }
                              className="h-10 rounded-xl text-xs font-semibold shrink-0"
                            >
                              Save Note
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            }
          />

          {/* 7. My HR Profile */}
          <Route
            path="profile"
            element={
              <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-5 max-w-2xl">
                <div>
                  <h2 className="text-xl font-bold text-[#212E61]">
                    HR &amp; Compliance Profile
                  </h2>
                  <p className="text-sm text-[#667085]">
                    Account scope and dedicated HR portal link.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                    <p className="text-xs text-[#667085]">Name</p>
                    <p className="font-bold text-[#212E61] mt-0.5">
                      {user?.fullName || user?.full_name || user?.displayName || user?.email || "Staff Account"}
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                    <p className="text-xs text-[#667085]">Email</p>
                    <p className="font-bold text-[#212E61] mt-0.5">
                      {user?.email || "Not provided"}
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                    <p className="text-xs text-[#667085]">Role</p>
                    <p className="font-bold text-[#0F4C5C] mt-0.5">
                      HR &amp; Compliance Manager (HR)
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                    <p className="text-xs text-[#667085]">Assigned Scope</p>
                    <p className="font-bold text-[#212E61] mt-0.5">
                      All VACS Hubs (Global)
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#0F4C5C]">
                      Dedicated HR Login Link
                    </p>
                    <p className="text-xs font-mono text-[#212E61] truncate mt-0.5">
                      {portalUrl}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={copyPortalLink}
                    className="rounded-xl text-xs font-semibold gap-1.5 shrink-0 bg-white"
                  >
                    {copiedPortalUrl ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copiedPortalUrl ? "Copied" : "Copy Link"}</span>
                  </Button>
                </div>
              </div>
            }
          />

          {/* Staff Management sub-routes */}
          <Route path="clients" element={<ClientManager user={user} isSuper={false} viewerRole="HR" branchId="global" />} />
          <Route path="enrollments" element={<ApplicantManager user={user} isSuper={false} viewerRole="HR" branchId="global" />} />
          <Route path="staff" element={<StaffManager user={user} isSuper={false} viewerRole="HR" branchId="global" />} />
          <Route path="kyc" element={<ProfileKycModule user={user} mode="HR" />} />

          {/* Staff Routing sub-routes */}
          <Route path="scheduling" element={<SchedulingManager user={user} isSuper={false} />} />
          <Route path="attendance" element={<AttendanceVerificationView user={user} isSuper={false} backPath="/admin/hr" />} />
          <Route path="proof-of-service" element={<ProofOfServiceModule roleHeader="HR" />} />
          <Route path="transport" element={<TransportOperationsPanel user={user} />} />
          <Route path="route-map" element={<StaffRouteNavigator user={user} roleLabel="HR Manager" />} />
          <Route
            path="id-cards"
            element={
              <IdCardManagementPanel
                user={user}
                allowedScope="STAFF"
                roleLabel="HR Manager"
              />
            }
          />
          <Route
            path="reprimands"
            element={<StaffReprimandPanel user={user} mode="STAFF" />}
          />
          <Route path="tickets" element={<SupportTicketsAdminView user={user} roleLabel="HR Manager" />} />
          <Route
            path="assessments"
            element={
              <div className="p-8 sm:p-12 max-w-2xl mx-auto text-center space-y-3 bg-white border border-[#E6EAF0] rounded-2xl">
                <Lock size={32} className="text-[#86602B] mx-auto" />
                <h2 className="text-xl font-bold text-[#212E61]">Access Restricted: RN Oversight Only</h2>
                <p className="text-sm text-[#667085]">
                  Client Assessments are managed exclusively in the Registered Nurse Dashboard (/admin/rn).
                </p>
              </div>
            }
          />
          <Route
            path="care-log"
            element={
              <div className="p-8 sm:p-12 max-w-2xl mx-auto text-center space-y-3 bg-white border border-[#E6EAF0] rounded-2xl">
                <Lock size={32} className="text-[#86602B] mx-auto" />
                <h2 className="text-xl font-bold text-[#212E61]">Full Service Reports Restricted</h2>
                <p className="text-sm text-[#667085]">
                  Use Proof of Service to confirm clock-in/out times and live camera captures. Full narratives stay restricted to RN Oversight.
                </p>
              </div>
            }
          />

          {/* Finance, Analytics, Billing, Contracts & CRM */}
          <Route path="finances" element={<FinancialManager isSuper={false} viewerRole="HR" adminEmail={user?.email || ""} branchId="global" />} />
          <Route path="payroll" element={<FinancialManager isSuper={false} viewerRole="HR" adminEmail={user?.email || ""} branchId="global" initialTab="PAYOUTS" />} />
          <Route path="analytics" element={<SuperAdminAnalyticsView />} />
          <Route path="referrals" element={<SuperAdminReferralsPage user={user} />} />
          <Route path="my-referrals" element={<ReferralsDashboardPanel user={user} />} />
          <Route path="calculator" element={<CarePlanBillCalculator />} />
          <Route path="contracts" element={<LegalContractsModule user={user} isSuper={false} branchId="global" />} />
          <Route path="crm" element={<CrmPipelineModule user={user} isSuper={false} branchId="global" />} />

          <Route path="cliq" element={<TeamCliqRouteView />} />
          <Route path="*" element={<Navigate to="/admin/hr" replace />} />
        </Routes>
      </div>
    </DashboardLayout>
  );
}
