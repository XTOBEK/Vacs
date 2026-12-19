import { deriveRecordState } from "./rbac";

export interface OperationalMetricsSummary {
  totalClients: number;
  activeClients: number;
  totalBeneficiaries: number;
  activeBeneficiaries: number;
  totalStaff: number;
  activeStaff: number;
  inactiveStaff: number;
  caregiversCount: number;
  registeredNursesCount: number;
  stateCoordinatorsCount: number;
  scheduledVisits: number;
  completedVisits: number;
  missedVisits: number;
  cancelledVisits: number;
  ongoingVisits: number;
  verifiedServiceHours: number;
  serviceCompliancePct: number;
  totalReports: number;
  reportsPendingReview: number;
  reportsCoordinatorReviewed: number;
  reportsRnApproved: number;
  reportsReturnedOrRejected: number;
  openIncidents: number;
  resolvedIncidents: number;
  openComplaints: number;
  carePlansAwaitingReview: number;
  carePlansApproved: number;
  // Strictly separated Client Billing vs Caregiver Payroll
  monthlyRevenueNgn: number;
  totalCollectedBillingNgn: number;
  outstandingBillingNgn: number;
  overdueInvoicesCount: number;
  caregiverPayrollVerifiedNgn: number;
  caregiverPayrollPendingApprovalNgn: number;
  caregiverPayrollDisbursedNgn: number;
  // Distribution charts
  careDistributionByPlan: Array<{ label: string; tier: string; count: number; pct: number }>;
  activeCareByState: Array<{ state: string; count: number; pct: number }>;
  visitTrendSeries: Array<{ dateLabel: string; dateKey: string; scheduled: number; completed: number; missed: number }>;
  staffRankBreakdown: Array<{ rank: string; count: number }>;
}

function toMs(val: any): number {
  if (!val) return 0;
  if (typeof val === "number") return val;
  if (typeof val === "string") {
    const t = Date.parse(val);
    return Number.isNaN(t) ? 0 : t;
  }
  if (typeof val?.toMillis === "function") return val.toMillis();
  if (typeof val?.seconds === "number") return val.seconds * 1000;
  return 0;
}

/**
 * Attendance verification source of truth:
 * Never counts a SCHEDULED or unverified shift as completed.
 */
export function isShiftAttendanceVerified(shift: any): boolean {
  if (!shift) return false;
  if (shift.verifiedAttendance === true) return true;
  const st = String(shift.status || "").toUpperCase().trim();
  const isDoneStatus =
    st === "COMPLETED" ||
    st === "COMPLETED_AUTHORIZED_EARLY" ||
    st === "VERIFIED";
  if (!isDoneStatus) return false;

  const hasClockIn = Boolean(
    shift.clockedInAt ||
      shift.clockedInAtWat ||
      shift.checkInGeoValidation ||
      shift.checkInLocation ||
      shift.clockIn12hWAT
  );
  const hasClockOut = Boolean(
    shift.completedAt ||
      shift.completedAtWat ||
      shift.signOutTimeWAT ||
      shift.clockOut12hWAT ||
      shift.handoverSubmittedAt ||
      shift.handoverNotes
  );
  // Require at least clock-in or positive verified active minutes alongside completed status
  const mins = Number(shift.cappedPayableMins ?? shift.actualActiveMins ?? 0);
  return (hasClockIn && hasClockOut) || mins > 0;
}

export function getVerifiedShiftHours(shift: any): number {
  if (!isShiftAttendanceVerified(shift)) return 0;
  const mins = Number(shift.cappedPayableMins ?? shift.actualActiveMins ?? 0);
  if (Number.isFinite(mins) && mins > 0) {
    return Math.min(24, Math.round((mins / 60) * 100) / 100);
  }
  const inMs = toMs(shift.clockedInAt);
  const outMs = toMs(shift.completedAt);
  if (inMs > 0 && outMs > inMs) {
    const hrs = (outMs - inMs) / 3_600_000;
    return Math.min(12, Math.round(hrs * 100) / 100);
  }
  const schedMins = Number(shift.scheduledDurationMins || 0);
  if (schedMins > 0 && (shift.clockedInAt || shift.completedAt)) {
    return Math.min(12, Math.round((schedMins / 60) * 100) / 100);
  }
  return 0;
}

export function computeOperationalMetrics(input: {
  users?: any[];
  clients?: any[];
  enrollments?: any[];
  shifts?: any[];
  careLogs?: any[];
  invoices?: any[];
  payouts?: any[];
  payrollShifts?: any[];
  incidents?: any[];
}): OperationalMetricsSummary {
  const users = input.users || [];
  const clients = input.clients || [];
  const enrollments = input.enrollments || [];
  const shifts = input.shifts || [];
  const careLogs = input.careLogs || [];
  const invoices = input.invoices || [];
  const payouts = input.payouts || [];
  const payrollShifts = input.payrollShifts || [];
  const incidents = input.incidents || [];

  // 1. Clients & Care Recipients (Beneficiaries)
  const clientUsers = users.filter((u) => {
    const r = String(u?.role || "").toUpperCase();
    return r === "CLIENT" || r === "PATIENT";
  });
  const totalClients = Math.max(clients.length, clientUsers.length);
  const activeClients = clients.filter((c) => {
    const st = String(c?.status || "ACTIVE").toUpperCase();
    return st !== "INACTIVE" && st !== "SUSPENDED" && st !== "TERMINATED";
  }).length || clientUsers.filter((u) => String(u?.status || "active").toLowerCase() === "active").length;

  const approvedEnrollments = enrollments.filter(
    (e) => String(e?.status || "").toUpperCase() === "APPROVED"
  );
  const totalBeneficiaries = Math.max(clients.length, approvedEnrollments.length, totalClients);
  const activeBeneficiaries = activeClients || totalBeneficiaries;

  // 2. Staff & Roles
  const staffRoles = new Set(["CAREGIVER", "RN", "ADMIN", "HR", "HM", "HEAD_MASTER"]);
  const staffUsers = users.filter((u) =>
    staffRoles.has(String(u?.role || "").toUpperCase()) || u?.isSuper === true
  );
  const activeStaff = staffUsers.filter((u) => {
    const st = String(u?.status || "active").toLowerCase();
    return st === "active" || st === "verified";
  }).length;
  const inactiveStaff = Math.max(0, staffUsers.length - activeStaff);

  const caregivers = staffUsers.filter(
    (u) => String(u?.role || "").toUpperCase() === "CAREGIVER"
  );
  const registeredNursesCount = staffUsers.filter(
    (u) => String(u?.role || "").toUpperCase() === "RN"
  ).length;
  const stateCoordinatorsCount = staffUsers.filter(
    (u) => String(u?.role || "").toUpperCase() === "ADMIN" && !u?.isSuper
  ).length;

  // 3. Visits & Verified Service Hours
  const nowMs = Date.now();
  let scheduledVisits = 0;
  let completedVisits = 0;
  let missedVisits = 0;
  let cancelledVisits = 0;
  let ongoingVisits = 0;
  let verifiedServiceHours = 0;

  for (const s of shifts) {
    const st = String(s?.status || "SCHEDULED").toUpperCase();
    if (st === "CANCELLED") {
      cancelledVisits += 1;
      continue;
    }
    if (isShiftAttendanceVerified(s)) {
      completedVisits += 1;
      scheduledVisits += 1;
      verifiedServiceHours += getVerifiedShiftHours(s);
      continue;
    }
    if (st === "ONGOING" || st === "HANDOVER_PENDING") {
      ongoingVisits += 1;
      scheduledVisits += 1;
      continue;
    }
    if (st === "MISSED" || st === "NO_SHOW" || st === "INCOMPLETE_DISCREPANCY") {
      missedVisits += 1;
      scheduledVisits += 1;
      continue;
    }
    // Check if scheduled shift endTime passed over 12 hours ago with no clock-in
    const endMs = toMs(s?.endTime) || (s?.date ? Date.parse(`${s.date}T23:59:00Z`) : 0);
    if (endMs > 0 && nowMs - endMs > 12 * 3_600_000 && !s?.clockedInAt) {
      missedVisits += 1;
      scheduledVisits += 1;
    } else {
      scheduledVisits += 1;
    }
  }

  verifiedServiceHours = Math.round(verifiedServiceHours * 10) / 10;
  const evaluatedVisits = completedVisits + missedVisits;
  const serviceCompliancePct =
    evaluatedVisits > 0
      ? Math.round((completedVisits / evaluatedVisits) * 100)
      : shifts.length > 0
      ? 100
      : 100;

  // 4. Service Reports Workflow (care_logs)
  let reportsPendingReview = 0;
  let reportsCoordinatorReviewed = 0;
  let reportsRnApproved = 0;
  let reportsReturnedOrRejected = 0;

  for (const log of careLogs) {
    const rStatus = String(log?.reportStatus || "").toUpperCase();
    if (rStatus === "RN_APPROVED" || (!rStatus && log?.rnReviewed === true)) {
      reportsRnApproved += 1;
    } else if (rStatus === "RETURNED_FOR_CORRECTION" || rStatus === "REJECTED") {
      reportsReturnedOrRejected += 1;
    } else if (rStatus === "COORDINATOR_REVIEWED") {
      reportsCoordinatorReviewed += 1;
      reportsPendingReview += 1;
    } else {
      reportsPendingReview += 1;
    }
  }

  // 5. Incidents & Care Plans
  const openIncidents = incidents.filter((inc) => {
    const st = String(inc?.status || inc?.emergencyStatus || "NEW").toUpperCase();
    return st !== "RESOLVED" && st !== "CLOSED";
  }).length;
  const resolvedIncidents = Math.max(0, incidents.length - openIncidents);
  const openComplaints = incidents.filter((inc) => {
    const st = String(inc?.status || "NEW").toUpperCase();
    const cat = String(inc?.category || "").toLowerCase();
    return st !== "RESOLVED" && (cat.includes("complaint") || cat.includes("quality") || cat.includes("service"));
  }).length;

  const carePlansAwaitingReview = enrollments.filter((e) => {
    const st = String(e?.status || "").toUpperCase();
    const ast = String(e?.assessmentStatus || "").toUpperCase();
    return (
      st !== "REJECTED" &&
      (ast === "" ||
        ast === "PENDING_CARE_ASSESSMENT" ||
        ast === "HOME_VISIT_NEEDED" ||
        e?.carePlanNeedsUpdate === true)
    );
  }).length;
  const carePlansApproved = enrollments.filter(
    (e) => String(e?.assessmentStatus || "").toUpperCase() === "READY_FOR_CARE"
  ).length;

  // 6. Client Billing (Isolated from Caregiver Payroll)
  const nowDate = new Date();
  const currentMonthPrefix = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, "0")}`;
  let monthlyRevenueNgn = 0;
  let totalCollectedBillingNgn = 0;
  let outstandingBillingNgn = 0;
  let overdueInvoicesCount = 0;

  for (const inv of invoices) {
    const st = String(inv?.status || "").toUpperCase();
    const amt = Number(inv?.amount || 0);
    if (st === "PAID") {
      totalCollectedBillingNgn += amt;
      const dt = String(inv?.paidAt || inv?.createdAt || "");
      if (dt.startsWith(currentMonthPrefix) || !dt) {
        monthlyRevenueNgn += amt;
      }
    } else if (st !== "VOIDED") {
      outstandingBillingNgn += amt;
      if (st === "OVERDUE_SUSPENDED" || st === "FAILED") {
        overdueInvoicesCount += 1;
      }
    }
  }

  // 7. Caregiver Payroll (Isolated from Client Billing)
  let caregiverPayrollVerifiedNgn = 0;
  let caregiverPayrollPendingApprovalNgn = 0;
  let caregiverPayrollDisbursedNgn = 0;

  for (const ps of payrollShifts) {
    const st = String(ps?.verificationStatus || "").toUpperCase();
    const pay = Number(ps?.shiftPayoutNGN || 0);
    if (st === "PAID") {
      caregiverPayrollDisbursedNgn += pay;
    } else if (st === "APPROVED" || st === "VERIFIED") {
      caregiverPayrollVerifiedNgn += pay;
    } else if (st === "PENDING_REVIEW") {
      caregiverPayrollPendingApprovalNgn += pay;
    }
  }
  const completedPayoutsNgn = payouts
    .filter((p) => String(p?.status || "").toUpperCase() === "COMPLETED")
    .reduce((sum, p) => sum + Number(p?.amount || 0), 0);
  caregiverPayrollDisbursedNgn = Math.max(caregiverPayrollDisbursedNgn, completedPayoutsNgn);

  // 8. Care Distribution by Plan
  const tierLabels: Record<string, string> = {
    TIER_1: "Companionship",
    TIER_2: "Personal Care",
    TIER_3: "Home Support",
    TIER_4: "Respite / Complex Care",
    TIER_5: "24-Hr Live-In",
  };
  const tierCounts: Record<string, number> = {
    TIER_1: 0,
    TIER_2: 0,
    TIER_3: 0,
    TIER_4: 0,
    TIER_5: 0,
  };
  const tierSource = clients.length > 0 ? clients : enrollments;
  for (const c of tierSource) {
    const rawTier = String(c?.serviceTier || c?.tier || "TIER_2").toUpperCase().trim();
    const key = rawTier.startsWith("TIER_")
      ? rawTier
      : rawTier === "1"
      ? "TIER_1"
      : rawTier === "3"
      ? "TIER_3"
      : rawTier === "4"
      ? "TIER_4"
      : rawTier === "5"
      ? "TIER_5"
      : "TIER_2";
    tierCounts[key] = (tierCounts[key] || 0) + 1;
  }
  const totalTierCount = Object.values(tierCounts).reduce((a, b) => a + b, 0);
  const careDistributionByPlan = Object.entries(tierCounts)
    .map(([tier, count]) => ({
      tier,
      label: tierLabels[tier] || tier,
      count,
      pct: totalTierCount > 0 ? Math.round((count / totalTierCount) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // 9. Active Care by State/Zone
  const stateMap = new Map<string, number>();
  for (const c of tierSource) {
    const st = deriveRecordState(c) || "Imo State";
    stateMap.set(st, (stateMap.get(st) || 0) + 1);
  }
  const totalStateCount = Array.from(stateMap.values()).reduce((a, b) => a + b, 0);
  const activeCareByState = Array.from(stateMap.entries())
    .map(([state, count]) => ({
      state,
      count,
      pct: totalStateCount > 0 ? Math.round((count / totalStateCount) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  // 10. Visit Trend Series (last 7 days from actual shifts)
  const dayBuckets: Array<{ dateKey: string; dateLabel: string; scheduled: number; completed: number; missed: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86_400_000);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    dayBuckets.push({ dateKey: key, dateLabel: label, scheduled: 0, completed: 0, missed: 0 });
  }
  const bucketByKey = new Map(dayBuckets.map((b) => [b.dateKey, b]));
  for (const s of shifts) {
    const rawDate = String(s?.date || s?.startTime || s?.createdAt || "").slice(0, 10);
    const bucket = bucketByKey.get(rawDate);
    if (!bucket) continue;
    const st = String(s?.status || "SCHEDULED").toUpperCase();
    if (st === "CANCELLED") continue;
    bucket.scheduled += 1;
    if (isShiftAttendanceVerified(s)) {
      bucket.completed += 1;
    } else if (st === "MISSED" || st === "NO_SHOW") {
      bucket.missed += 1;
    }
  }

  // 11. Caregiver rank breakdown
  const rankMap = new Map<string, number>([
    ["PCA", 0],
    ["HCA", 0],
    ["SCA I", 0],
    ["SCA II", 0],
  ]);
  for (const cg of caregivers) {
    const rawRank = String(cg?.rank || "").toUpperCase();
    if (rawRank.includes("SCA II") || rawRank.includes("SCA_II")) {
      rankMap.set("SCA II", (rankMap.get("SCA II") || 0) + 1);
    } else if (rawRank.includes("SCA")) {
      rankMap.set("SCA I", (rankMap.get("SCA I") || 0) + 1);
    } else if (rawRank.includes("HCA")) {
      rankMap.set("HCA", (rankMap.get("HCA") || 0) + 1);
    } else {
      rankMap.set("PCA", (rankMap.get("PCA") || 0) + 1);
    }
  }
  const staffRankBreakdown = Array.from(rankMap.entries()).map(([rank, count]) => ({ rank, count }));

  return {
    totalClients,
    activeClients,
    totalBeneficiaries,
    activeBeneficiaries,
    totalStaff: staffUsers.length,
    activeStaff,
    inactiveStaff,
    caregiversCount: caregivers.length,
    registeredNursesCount,
    stateCoordinatorsCount,
    scheduledVisits,
    completedVisits,
    missedVisits,
    cancelledVisits,
    ongoingVisits,
    verifiedServiceHours,
    serviceCompliancePct,
    totalReports: careLogs.length,
    reportsPendingReview,
    reportsCoordinatorReviewed,
    reportsRnApproved,
    reportsReturnedOrRejected,
    openIncidents,
    resolvedIncidents,
    openComplaints,
    carePlansAwaitingReview,
    carePlansApproved,
    monthlyRevenueNgn,
    totalCollectedBillingNgn,
    outstandingBillingNgn,
    overdueInvoicesCount,
    caregiverPayrollVerifiedNgn,
    caregiverPayrollPendingApprovalNgn,
    caregiverPayrollDisbursedNgn,
    careDistributionByPlan,
    activeCareByState,
    visitTrendSeries: dayBuckets,
    staffRankBreakdown,
  };
}
