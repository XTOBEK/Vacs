import { formatWatTime, getWatDateKey, getWatNowIso, getWatNowMs } from "./nigeriaTime";
import { DEMO_CAREGIVER_IDS } from "./autoUsers";
import {
  ActiveShiftLockRecord,
  CaregiverRankCode,
  DEFAULT_RATE_CARD,
  MIN_SHIFT_REST_GAP_HOURS,
  RateCardConfig,
  ServiceTierId,
  SubsistenceOption,
  getRankDefinition,
} from "./vacsTypes";

export type PayrollShiftStatus =
  | "VERIFIED"
  | "PENDING_REVIEW"
  | "FLAGGED"
  | "APPROVED"
  | "PAID";

export type ShiftCategory =
  | "Morning Shift"
  | "Daytime Shift"
  | "Graveyard Shift"
  | "24-Hour Live-In";

export type CaregiverRankLabel = "PCA" | "HCA" | "SCA I" | "SCA II";

export interface PayrollShiftRecord {
  id: string;
  caregiverId: string;
  caregiverName: string;
  rank: CaregiverRankLabel;
  rankCode: CaregiverRankCode;
  branchId: string;
  clientId: string;
  clientName: string;
  serviceTier: ServiceTierId;
  serviceTierLabel: string;
  shiftCategory: ShiftCategory;
  shiftDate: string;
  scheduledStartIso: string;
  scheduledEndIso: string;
  scheduledHours: number;
  activeDays: number;
  clockIn12hWAT: string;
  clockOut12hWAT: string;
  actualMinutes: number;
  scheduledMinutes: number;
  overtimeMinutesRequested: number;
  overtimeApproved: boolean;
  overtimePayNGN: number;
  handoverCompleted: boolean;
  careLogNotes: string;
  earlyExitReason: string;
  earlyExitFlagged: boolean;
  mealsProvidedByClient: boolean;
  verificationStatus: PayrollShiftStatus;
  basePayNGN: number;
  rankMultiplier: number;
  appliedMultiplier: number;
  completionFactor: number;
  subsistenceNGN: number;
  deductionNGN: number;
  deductionReason: string;
  shiftCarePayNGN: number;
  shiftPayoutNGN: number;
  concurrencyBlocked: boolean;
  concurrencyOverridden: boolean;
  concurrencyConflictNote: string;
  shiftAssignmentRole?: "PRIMARY" | "RELIEF" | "SINGLE";
  pairedCaregiverId?: string;
  pairedCaregiverName?: string;
  restGapFlagged?: boolean;
  restGapHours?: number | null;
  restGapNote?: string;
  hrRestGapOverridden?: boolean;
  rnVerified: boolean;
  rnReviewNote: string;
  rnReviewedBy: string;
  rnReviewedAtWAT: string;
  approvedBy: string;
  approvedAtWAT: string;
  payoutBatchId: string;
  paidAtWAT: string;
  updatedAtIso: string;
}

export interface ClientShiftGroupSubtotal {
  clientId: string;
  clientName: string;
  serviceTier: ServiceTierId;
  serviceTierLabel: string;
  shifts: PayrollShiftRecord[];
  shiftCount: number;
  eligibleShiftCount: number;
  flaggedCount: number;
  pendingReviewCount: number;
  countsByCategory: Record<ShiftCategory, number>;
  verifiedShiftPayNGN: number;
  overtimePayNGN: number;
  subsistenceNGN: number;
  deductionsNGN: number;
  clientSubtotalNGN: number;
  totalHours: number;
}

export interface CaregiverPayrollSummary {
  caregiverId: string;
  caregiverName: string;
  rank: CaregiverRankLabel;
  rankCode: CaregiverRankCode;
  rankMultiplier: number;
  branchId: string;
  assignedClientCount: number;
  clientGroups: ClientShiftGroupSubtotal[];
  totalShiftCount: number;
  eligibleShiftCount: number;
  flaggedShiftCount: number;
  pendingReviewCount: number;
  approvedShiftCount: number;
  paidShiftCount: number;
  totalVerifiedShiftPayNGN: number;
  totalOvertimePayNGN: number;
  totalSubsistenceNGN: number;
  totalDeductionsNGN: number;
  netPayableNGN: number;
  unpaidApprovedNGN: number;
  totalHoursWorked: number;
  liveInDaysWorked: number;
  rotationWarning: string | null;
  meetsMinWageFloor: boolean;
  minWageFloorNGN: number;
  concurrencyConflictsCount: number;
  fatigueViolationsCount: number;
  primarySplitPayNGN: number;
  reliefSplitPayNGN: number;
}

export interface PayrollLedgerStats {
  totalCaregivers: number;
  totalShifts: number;
  flaggedShifts: number;
  pendingReviewShifts: number;
  verifiedAndApprovedShifts: number;
  paidShifts: number;
  totalGrossCarePayNGN: number;
  totalSubsistenceNGN: number;
  totalDeductionsNGN: number;
  totalNetPayableNGN: number;
}

export const PAYROLL_SHIFTS_STORAGE_KEY = "vacs_payroll_shifts_v1";

/**
 * Per-shift base caregiver rates (PCA = 1.00x baseline) derived from VACS 2026 Nigeria Rate Card.
 * Tier 5 episodic 24-hour live-in uses direct fixed rate: ₦6,500/day (3d = ₦19,500, 7d = ₦45,500, 14d = ₦91,000).
 */
export const BASE_SHIFT_RATES_NGN: Record<ServiceTierId, Record<ShiftCategory, number>> = {
  TIER_1: {
    "Morning Shift": 2500,
    "Daytime Shift": 2500,
    "Graveyard Shift": 3000,
    "24-Hour Live-In": 4500,
  },
  TIER_2: {
    "Morning Shift": 3000,
    "Daytime Shift": 3500,
    "Graveyard Shift": 4000,
    "24-Hour Live-In": 5000,
  },
  TIER_3: {
    "Morning Shift": 4000,
    "Daytime Shift": 4800,
    "Graveyard Shift": 5200,
    "24-Hour Live-In": 5500,
  },
  TIER_4: {
    "Morning Shift": 4200,
    "Daytime Shift": 4800,
    "Graveyard Shift": 5200,
    "24-Hour Live-In": 5200,
  },
  TIER_5: {
    "Morning Shift": 6500,
    "Daytime Shift": 6500,
    "Graveyard Shift": 6500,
    "24-Hour Live-In": 6500,
  },
};

export function normalizeRankLabel(
  rawRank?: string | null,
  rateCard: RateCardConfig = DEFAULT_RATE_CARD
): {
  label: CaregiverRankLabel;
  code: CaregiverRankCode;
  multiplier: number;
} {
  const def = getRankDefinition(rawRank || "PCA");
  const labelMap: Record<CaregiverRankCode, CaregiverRankLabel> = {
    PCA: "PCA",
    HCA: "HCA",
    SCA_I: "SCA I",
    SCA_II: "SCA II",
  };
  return {
    label: labelMap[def.code],
    code: def.code,
    multiplier: rateCard.rankMultipliers?.[def.code] ?? def.multiplier,
  };
}

export function resolveTierDisplayName(tier: ServiceTierId): string {
  switch (tier) {
    case "TIER_1":
      return "Tier 1";
    case "TIER_2":
      return "Tier 2";
    case "TIER_3":
      return "Tier 3";
    case "TIER_4":
      return "Tier 4";
    case "TIER_5":
      return "Tier 5 Call-In";
  }
}

export function getBaseShiftRateNGN(
  tier: ServiceTierId,
  category: ShiftCategory,
  activeDays = 1,
  rateCard: RateCardConfig = DEFAULT_RATE_CARD
): number {
  const safeDays = Math.max(1, Math.round(activeDays || 1));
  if (tier === "TIER_5") {
    const dailyRate = rateCard.tier5?.surgeDailyCaregiverPayoutNgn || 6500;
    return dailyRate * safeDays;
  }
  const perUnit = BASE_SHIFT_RATES_NGN[tier]?.[category] ?? BASE_SHIFT_RATES_NGN.TIER_2["Daytime Shift"];
  if (category === "24-Hour Live-In") {
    return perUnit * safeDays;
  }
  return perUnit;
}

export function computeShiftPayrollNumbers(
  shift: PayrollShiftRecord,
  rateCard: RateCardConfig = DEFAULT_RATE_CARD
): PayrollShiftRecord {
  const rankMeta = normalizeRankLabel(shift.rankCode || shift.rank, rateCard);
  const activeDays = Math.max(1, Math.round(shift.activeDays || 1));
  const basePayNGN =
    shift.basePayNGN > 0
      ? Math.round(shift.basePayNGN)
      : getBaseShiftRateNGN(shift.serviceTier, shift.shiftCategory, activeDays, rateCard);

  // Tier 5 fixed episodic crisis rate pays exact ₦6,500/day caregiver share (multiplier 1.00 on base)
  const isTier5FixedSurge = shift.serviceTier === "TIER_5";
  const appliedMultiplier = isTier5FixedSurge ? 1.0 : rankMeta.multiplier;

  // Enforce anti-cheating & completion rules
  let effectiveFactor = Number.isFinite(shift.completionFactor) ? shift.completionFactor : 1.0;

  if (shift.concurrencyBlocked && !shift.concurrencyOverridden) {
    effectiveFactor = 0;
  } else if (shift.verificationStatus === "FLAGGED") {
    effectiveFactor = 0;
  } else if (shift.verificationStatus === "PENDING_REVIEW" && shift.earlyExitFlagged) {
    effectiveFactor = 0;
  } else {
    effectiveFactor = Math.max(0, Math.min(1.0, effectiveFactor));
  }

  // Overtime is strictly capped at 0 unless approved by RN Supervisor or Super Admin
  const scheduledHourlyEquivalent =
    shift.scheduledHours > 0
      ? (basePayNGN * appliedMultiplier) / shift.scheduledHours
      : 0;
  const approvedOvertimePay =
    shift.overtimeApproved && shift.overtimeMinutesRequested > 0 && effectiveFactor > 0
      ? Math.round((shift.overtimeMinutesRequested / 60) * scheduledHourlyEquivalent)
      : 0;

  // Separate subsistence passthrough (₦2,500/day when client does NOT provide meals on-site; ₦0 when provided)
  const dailySubsistence = rateCard.subsistence?.dailyFeedingAllowanceNgn || 2500;
  const computedSubsistence =
    shift.mealsProvidedByClient || effectiveFactor === 0
      ? 0
      : shift.subsistenceNGN > 0
      ? Math.round(shift.subsistenceNGN)
      : shift.shiftCategory === "24-Hour Live-In"
      ? dailySubsistence * activeDays
      : 0;

  const deductionNGN = Math.max(0, Math.round(shift.deductionNGN || 0));
  const shiftCarePayNGN =
    Math.round(basePayNGN * appliedMultiplier * effectiveFactor) + approvedOvertimePay;
  const shiftPayoutNGN = Math.max(0, shiftCarePayNGN + computedSubsistence - deductionNGN);

  return {
    ...shift,
    rank: rankMeta.label,
    rankCode: rankMeta.code,
    rankMultiplier: rankMeta.multiplier,
    appliedMultiplier,
    basePayNGN,
    completionFactor: effectiveFactor,
    overtimePayNGN: approvedOvertimePay,
    subsistenceNGN: computedSubsistence,
    deductionNGN,
    shiftCarePayNGN,
    shiftPayoutNGN,
  };
}

/**
 * Detects overlapping clock-in intervals for the SAME caregiver across multiple clients.
 * If two shifts overlap in WAT time without a Super Admin override, the later shift is marked concurrencyBlocked.
 */
export function applyCaregiverConcurrencyGuard(
  rawShifts: PayrollShiftRecord[],
  rateCard: RateCardConfig = DEFAULT_RATE_CARD
): PayrollShiftRecord[] {
  const byCaregiver = new Map<string, PayrollShiftRecord[]>();
  for (const s of rawShifts) {
    const list = byCaregiver.get(s.caregiverId) || [];
    list.push({ ...s });
    byCaregiver.set(s.caregiverId, list);
  }

  const output: PayrollShiftRecord[] = [];
  for (const [, list] of byCaregiver.entries()) {
    list.sort(
      (a, b) => Date.parse(a.scheduledStartIso || "") - Date.parse(b.scheduledStartIso || "")
    );

    const acceptedIntervals: Array<{
      id: string;
      clientName: string;
      startMs: number;
      endMs: number;
    }> = [];

    for (const shift of list) {
      const startMs = Date.parse(shift.scheduledStartIso || "");
      const endMs = Date.parse(shift.scheduledEndIso || "");
      const validWindow = !Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs > startMs;

      if (shift.concurrencyOverridden) {
        output.push(computeShiftPayrollNumbers(shift, rateCard));
        if (validWindow) {
          acceptedIntervals.push({
            id: shift.id,
            clientName: shift.clientName,
            startMs,
            endMs,
          });
        }
        continue;
      }

      if (shift.concurrencyBlocked) {
        output.push(
          computeShiftPayrollNumbers({
            ...shift,
            verificationStatus: "FLAGGED",
            completionFactor: 0,
          }, rateCard)
        );
        continue;
      }

      const conflict = validWindow
        ? acceptedIntervals.find(
            (prev) =>
              prev.id !== shift.id &&
              startMs < prev.endMs &&
              endMs > prev.startMs
          )
        : undefined;

      if (conflict) {
        output.push(
          computeShiftPayrollNumbers({
            ...shift,
            concurrencyBlocked: true,
            verificationStatus: "FLAGGED",
            completionFactor: 0,
            concurrencyConflictNote:
              shift.concurrencyConflictNote ||
              `Overlapped active shift window with ${conflict.clientName}. Blocked by single-staff concurrency rule.`,
          }, rateCard)
        );
      } else {
        let updatedShift = shift;
        if (validWindow && acceptedIntervals.length > 0) {
          const priorCompleted = acceptedIntervals
            .filter((prev) => prev.id !== shift.id && prev.endMs <= startMs)
            .sort((a, b) => b.endMs - a.endMs)[0];
          if (priorCompleted) {
            const gapHours = (startMs - priorCompleted.endMs) / (60 * 60 * 1000);
            if (gapHours >= 0 && gapHours < MIN_SHIFT_REST_GAP_HOURS && !shift.hrRestGapOverridden) {
              const roundedGap = Number(gapHours.toFixed(1));
              updatedShift = {
                ...shift,
                restGapFlagged: true,
                restGapHours: roundedGap,
                restGapNote:
                  shift.restGapNote ||
                  `Back-to-back double shift flagged (${roundedGap}h rest gap after ${priorCompleted.clientName}; minimum ${MIN_SHIFT_REST_GAP_HOURS}h required).`,
                verificationStatus:
                  shift.verificationStatus === "VERIFIED"
                    ? "PENDING_REVIEW"
                    : shift.verificationStatus,
              };
            }
          }
        }
        output.push(computeShiftPayrollNumbers(updatedShift, rateCard));
        if (validWindow) {
          acceptedIntervals.push({
            id: shift.id,
            clientName: shift.clientName,
            startMs,
            endMs,
          });
        }
      }
    }
  }

  output.sort(
    (a, b) => Date.parse(b.scheduledStartIso || "") - Date.parse(a.scheduledStartIso || "")
  );
  return output;
}

export interface TierSplitAllocationResult {
  tierId: ServiceTierId;
  tierName: string;
  clientMonthlyRateNgn: number;
  caregiverPoolNgn: number;
  rnOversightNgn: number;
  vacsGrossProfitNgn: number;
  vacsMarginPct: number;
  primaryShiftsCount: number;
  reliefShiftsCount: number;
  totalShiftsCount: number;
  primaryShareNgn: number;
  reliefShareNgn: number;
  perPrimaryShiftNgn: number;
  perReliefShiftNgn: number;
  subsistenceNgn: number;
  totalPrimaryWithSubsistenceNgn: number;
}

export function computeTierSplitAllocation(params: {
  tierId: ServiceTierId;
  primaryShiftsCount: number;
  reliefShiftsCount: number;
  subsistenceOption?: SubsistenceOption;
  activeLiveInDays?: number;
  rateCard?: RateCardConfig;
}): TierSplitAllocationResult {
  const rateCard = params.rateCard || DEFAULT_RATE_CARD;
  const tierCfg = rateCard.tiers[params.tierId] || rateCard.tiers.TIER_3;
  const clientMonthlyRateNgn = Math.round(tierCfg.baseMonthlyNgn || 0);
  const caregiverPoolNgn = Math.round(tierCfg.caregiverMonthlyPayNgn || 0);
  const rnOversightNgn = Math.round(tierCfg.rnOversightAllocationNgn || 0);
  const vacsGrossProfitNgn = Math.max(0, clientMonthlyRateNgn - caregiverPoolNgn - rnOversightNgn);
  const vacsMarginPct =
    clientMonthlyRateNgn > 0
      ? Number(((vacsGrossProfitNgn / clientMonthlyRateNgn) * 100).toFixed(1))
      : 0;

  const primaryShiftsCount = Math.max(0, Math.round(params.primaryShiftsCount || 0));
  const reliefShiftsCount = Math.max(0, Math.round(params.reliefShiftsCount || 0));
  const totalShiftsCount = primaryShiftsCount + reliefShiftsCount;

  const primaryShareNgn =
    totalShiftsCount > 0
      ? Math.round((caregiverPoolNgn * primaryShiftsCount) / totalShiftsCount)
      : caregiverPoolNgn;
  const reliefShareNgn =
    totalShiftsCount > 0 ? Math.max(0, caregiverPoolNgn - primaryShareNgn) : 0;

  const perPrimaryShiftNgn =
    primaryShiftsCount > 0 ? Math.round(primaryShareNgn / primaryShiftsCount) : 0;
  const perReliefShiftNgn =
    reliefShiftsCount > 0 ? Math.round(reliefShareNgn / reliefShiftsCount) : 0;

  const dailyFeeding = rateCard.subsistence?.dailyFeedingAllowanceNgn || 2500;
  const subsistenceNgn =
    params.tierId === "TIER_4" && params.subsistenceOption === "FEEDING_ALLOWANCE"
      ? Math.max(0, Math.round(params.activeLiveInDays || 30)) * dailyFeeding
      : 0;

  return {
    tierId: params.tierId,
    tierName: tierCfg.shortName || tierCfg.name,
    clientMonthlyRateNgn,
    caregiverPoolNgn,
    rnOversightNgn,
    vacsGrossProfitNgn,
    vacsMarginPct,
    primaryShiftsCount,
    reliefShiftsCount,
    totalShiftsCount,
    primaryShareNgn,
    reliefShareNgn,
    perPrimaryShiftNgn,
    perReliefShiftNgn,
    subsistenceNgn,
    totalPrimaryWithSubsistenceNgn: primaryShareNgn + subsistenceNgn,
  };
}

export function aggregatePayrollByCaregiver(
  shiftsInput: PayrollShiftRecord[],
  rateCard: RateCardConfig = DEFAULT_RATE_CARD,
  caregiverFilterId?: string | null
): {
  caregivers: CaregiverPayrollSummary[];
  stats: PayrollLedgerStats;
} {
  const guarded = applyCaregiverConcurrencyGuard(shiftsInput, rateCard);
  const filtered = caregiverFilterId
    ? guarded.filter((s) => s.caregiverId === caregiverFilterId)
    : guarded;

  const minWageFloorNGN = rateCard.benchmarks?.federalMinWageNgn || 70000;
  const cgMap = new Map<string, PayrollShiftRecord[]>();

  for (const s of filtered) {
    const arr = cgMap.get(s.caregiverId) || [];
    arr.push(s);
    cgMap.set(s.caregiverId, arr);
  }

  const caregivers: CaregiverPayrollSummary[] = [];
  for (const [caregiverId, cgShifts] of cgMap.entries()) {
    const first = cgShifts[0];
    const rankMeta = normalizeRankLabel(first.rankCode || first.rank, rateCard);
    const clientMap = new Map<string, PayrollShiftRecord[]>();

    for (const s of cgShifts) {
      const cKey = s.clientId || s.clientName;
      const arr = clientMap.get(cKey) || [];
      arr.push(s);
      clientMap.set(cKey, arr);
    }

    const clientGroups: ClientShiftGroupSubtotal[] = [];
    for (const [clientId, cShifts] of clientMap.entries()) {
      const countsByCategory: Record<ShiftCategory, number> = {
        "Morning Shift": 0,
        "Daytime Shift": 0,
        "Graveyard Shift": 0,
        "24-Hour Live-In": 0,
      };
      let eligibleShiftCount = 0;
      let flaggedCount = 0;
      let pendingReviewCount = 0;
      let verifiedShiftPayNGN = 0;
      let overtimePayNGN = 0;
      let subsistenceNGN = 0;
      let deductionsNGN = 0;
      let totalHours = 0;

      for (const sh of cShifts) {
        countsByCategory[sh.shiftCategory] = (countsByCategory[sh.shiftCategory] || 0) + 1;
        if (sh.verificationStatus === "FLAGGED") flaggedCount += 1;
        if (sh.verificationStatus === "PENDING_REVIEW") pendingReviewCount += 1;
        if (sh.completionFactor > 0 && sh.verificationStatus !== "FLAGGED") {
          eligibleShiftCount += 1;
          totalHours += sh.scheduledHours || 0;
        }
        verifiedShiftPayNGN += sh.shiftCarePayNGN;
        overtimePayNGN += sh.overtimePayNGN;
        subsistenceNGN += sh.subsistenceNGN;
        deductionsNGN += sh.deductionNGN;
      }

      const clientSubtotalNGN = Math.max(0, verifiedShiftPayNGN + subsistenceNGN - deductionsNGN);
      clientGroups.push({
        clientId,
        clientName: cShifts[0].clientName,
        serviceTier: cShifts[0].serviceTier,
        serviceTierLabel: cShifts[0].serviceTierLabel,
        shifts: cShifts,
        shiftCount: cShifts.length,
        eligibleShiftCount,
        flaggedCount,
        pendingReviewCount,
        countsByCategory,
        verifiedShiftPayNGN,
        overtimePayNGN,
        subsistenceNGN,
        deductionsNGN,
        clientSubtotalNGN,
        totalHours,
      });
    }

    clientGroups.sort((a, b) => b.clientSubtotalNGN - a.clientSubtotalNGN);

    const totalVerifiedShiftPayNGN = clientGroups.reduce(
      (sum, g) => sum + g.verifiedShiftPayNGN,
      0
    );
    const totalOvertimePayNGN = clientGroups.reduce((sum, g) => sum + g.overtimePayNGN, 0);
    const totalSubsistenceNGN = clientGroups.reduce((sum, g) => sum + g.subsistenceNGN, 0);
    const totalDeductionsNGN = clientGroups.reduce((sum, g) => sum + g.deductionsNGN, 0);
    const netPayableNGN = Math.max(
      0,
      totalVerifiedShiftPayNGN + totalSubsistenceNGN - totalDeductionsNGN
    );

    const unpaidApprovedNGN = cgShifts
      .filter((s) => s.verificationStatus === "APPROVED" || s.verificationStatus === "VERIFIED")
      .reduce((sum, s) => sum + s.shiftPayoutNGN, 0);

    const totalHoursWorked = clientGroups.reduce((sum, g) => sum + g.totalHours, 0);
    const liveInDaysWorked = cgShifts
      .filter((s) => s.shiftCategory === "24-Hour Live-In" && s.completionFactor > 0)
      .reduce((sum, s) => sum + (s.activeDays || 1), 0);

    const fatigueViolationsCount = cgShifts.filter(
      (s) => s.restGapFlagged && !s.hrRestGapOverridden
    ).length;

    const primarySplitPayNGN = cgShifts
      .filter((s) => s.shiftAssignmentRole !== "RELIEF")
      .reduce((sum, s) => sum + s.shiftPayoutNGN, 0);
    const reliefSplitPayNGN = cgShifts
      .filter((s) => s.shiftAssignmentRole === "RELIEF")
      .reduce((sum, s) => sum + s.shiftPayoutNGN, 0);

    const rotationWarning =
      fatigueViolationsCount > 0
        ? `${fatigueViolationsCount} back-to-back double shift(s) breached the mandatory ${MIN_SHIFT_REST_GAP_HOURS}h rest gap. HR review or relief swap required.`
        : liveInDaysWorked >= 7
        ? `${liveInDaysWorked} live-in days logged. Enforce mandatory Day-7 caregiver relief swap and rest window.`
        : totalHoursWorked > 72
        ? `${totalHoursWorked} cumulative hours across ${clientGroups.length} clients. Schedule relief coverage to prevent fatigue.`
        : null;

    caregivers.push({
      caregiverId,
      caregiverName: first.caregiverName,
      rank: rankMeta.label,
      rankCode: rankMeta.code,
      rankMultiplier: rankMeta.multiplier,
      branchId: first.branchId || "owerri",
      assignedClientCount: clientGroups.length,
      clientGroups,
      totalShiftCount: cgShifts.length,
      eligibleShiftCount: cgShifts.filter((s) => s.completionFactor > 0).length,
      flaggedShiftCount: cgShifts.filter((s) => s.verificationStatus === "FLAGGED").length,
      pendingReviewCount: cgShifts.filter((s) => s.verificationStatus === "PENDING_REVIEW").length,
      approvedShiftCount: cgShifts.filter((s) => s.verificationStatus === "APPROVED").length,
      paidShiftCount: cgShifts.filter((s) => s.verificationStatus === "PAID").length,
      totalVerifiedShiftPayNGN,
      totalOvertimePayNGN,
      totalSubsistenceNGN,
      totalDeductionsNGN,
      netPayableNGN,
      unpaidApprovedNGN,
      totalHoursWorked,
      liveInDaysWorked,
      rotationWarning,
      meetsMinWageFloor: netPayableNGN >= minWageFloorNGN,
      minWageFloorNGN,
      concurrencyConflictsCount: cgShifts.filter(
        (s) => s.concurrencyBlocked && !s.concurrencyOverridden
      ).length,
      fatigueViolationsCount,
      primarySplitPayNGN,
      reliefSplitPayNGN,
    });
  }

  caregivers.sort((a, b) => b.netPayableNGN - a.netPayableNGN);

  const stats: PayrollLedgerStats = {
    totalCaregivers: caregivers.length,
    totalShifts: filtered.length,
    flaggedShifts: filtered.filter((s) => s.verificationStatus === "FLAGGED").length,
    pendingReviewShifts: filtered.filter((s) => s.verificationStatus === "PENDING_REVIEW").length,
    verifiedAndApprovedShifts: filtered.filter(
      (s) => s.verificationStatus === "VERIFIED" || s.verificationStatus === "APPROVED"
    ).length,
    paidShifts: filtered.filter((s) => s.verificationStatus === "PAID").length,
    totalGrossCarePayNGN: caregivers.reduce((s, c) => s + c.totalVerifiedShiftPayNGN, 0),
    totalSubsistenceNGN: caregivers.reduce((s, c) => s + c.totalSubsistenceNGN, 0),
    totalDeductionsNGN: caregivers.reduce((s, c) => s + c.totalDeductionsNGN, 0),
    totalNetPayableNGN: caregivers.reduce((s, c) => s + c.netPayableNGN, 0),
  };

  return { caregivers, stats };
}

/**
 * Generates realistic multi-client sample payroll shift records across Nigeria VACS tiers
 * so Caregiver, RN Supervisor, Branch Coordinator, and Super Admin can inspect and act on live records immediately.
 */
export function buildSamplePayrollShifts(): PayrollShiftRecord[] {
  const nowMs = getWatNowMs();
  const dayMs = 24 * 60 * 60 * 1000;
  const iso = (offsetDays: number, hourWat: number, minWat = 0) => {
    const base = new Date(nowMs - offsetDays * dayMs);
    const yyyy = base.getUTCFullYear();
    const mm = base.getUTCMonth();
    const dd = base.getUTCDate();
    // WAT = UTC+1, so subtract 1 hour for UTC epoch
    return new Date(Date.UTC(yyyy, mm, dd, hourWat - 1, minWat, 0)).toISOString();
  };

  const raw: PayrollShiftRecord[] = [
    // Caregiver A: Amaka Okafor (SCA I, 1.30x) - Assigned to 3 clients
    {
      id: "PSH-AMAKA-C1-01",
      caregiverId: DEMO_CAREGIVER_IDS.CAREGIVER_A,
      caregiverName: "Amaka Okafor",
      rank: "SCA I",
      rankCode: "SCA_I",
      branchId: "owerri",
      clientId: "VAC-CL-112",
      clientName: "Mrs. Adaeze Adebayo",
      serviceTier: "TIER_2",
      serviceTierLabel: "Tier 2",
      shiftCategory: "Daytime Shift",
      shiftDate: getWatDateKey(nowMs - 4 * dayMs),
      scheduledStartIso: iso(4, 8, 0),
      scheduledEndIso: iso(4, 16, 0),
      scheduledHours: 8,
      activeDays: 1,
      clockIn12hWAT: "08:02 AM WAT",
      clockOut12hWAT: "04:04 PM WAT",
      actualMinutes: 482,
      scheduledMinutes: 480,
      overtimeMinutesRequested: 0,
      overtimeApproved: false,
      overtimePayNGN: 0,
      handoverCompleted: true,
      careLogNotes: "Assisted morning mobility, companionship walk, reheated dietician-approved lunch, tidy lounge.",
      earlyExitReason: "",
      earlyExitFlagged: false,
      mealsProvidedByClient: true,
      verificationStatus: "VERIFIED",
      basePayNGN: 3500,
      rankMultiplier: 1.3,
      appliedMultiplier: 1.3,
      completionFactor: 1.0,
      subsistenceNGN: 0,
      deductionNGN: 0,
      deductionReason: "",
      shiftCarePayNGN: 4550,
      shiftPayoutNGN: 4550,
      concurrencyBlocked: false,
      concurrencyOverridden: false,
      concurrencyConflictNote: "",
      rnVerified: true,
      rnReviewNote: "Full 8-hour shift and handover log verified.",
      rnReviewedBy: "RN Chidinma Eze",
      rnReviewedAtWAT: "04:15 PM WAT",
      approvedBy: "",
      approvedAtWAT: "",
      payoutBatchId: "",
      paidAtWAT: "",
      updatedAtIso: getWatNowIso(),
    },
    {
      id: "PSH-AMAKA-C1-02",
      caregiverId: DEMO_CAREGIVER_IDS.CAREGIVER_A,
      caregiverName: "Amaka Okafor",
      rank: "SCA I",
      rankCode: "SCA_I",
      branchId: "owerri",
      clientId: "VAC-CL-112",
      clientName: "Mrs. Adaeze Adebayo",
      serviceTier: "TIER_2",
      serviceTierLabel: "Tier 2",
      shiftCategory: "Daytime Shift",
      shiftDate: getWatDateKey(nowMs - 3 * dayMs),
      scheduledStartIso: iso(3, 8, 0),
      scheduledEndIso: iso(3, 16, 0),
      scheduledHours: 8,
      activeDays: 1,
      clockIn12hWAT: "08:00 AM WAT",
      clockOut12hWAT: "04:45 PM WAT",
      actualMinutes: 525,
      scheduledMinutes: 480,
      overtimeMinutesRequested: 45,
      overtimeApproved: false,
      overtimePayNGN: 0,
      handoverCompleted: true,
      careLogNotes: "Stayed 45 mins past window waiting for family daughter returning from Douglas Road traffic; handover completed.",
      earlyExitReason: "",
      earlyExitFlagged: false,
      mealsProvidedByClient: true,
      verificationStatus: "PENDING_REVIEW",
      basePayNGN: 3500,
      rankMultiplier: 1.3,
      appliedMultiplier: 1.3,
      completionFactor: 1.0,
      subsistenceNGN: 0,
      deductionNGN: 0,
      deductionReason: "",
      shiftCarePayNGN: 4550,
      shiftPayoutNGN: 4550,
      concurrencyBlocked: false,
      concurrencyOverridden: false,
      concurrencyConflictNote: "",
      rnVerified: false,
      rnReviewNote: "",
      rnReviewedBy: "",
      rnReviewedAtWAT: "",
      approvedBy: "",
      approvedAtWAT: "",
      payoutBatchId: "",
      paidAtWAT: "",
      updatedAtIso: getWatNowIso(),
    },
    {
      id: "PSH-AMAKA-C2-01",
      caregiverId: DEMO_CAREGIVER_IDS.CAREGIVER_A,
      caregiverName: "Amaka Okafor",
      rank: "SCA I",
      rankCode: "SCA_I",
      branchId: "owerri",
      clientId: "VAC-CL-101",
      clientName: "Chief Olumide Adeyemi",
      serviceTier: "TIER_3",
      serviceTierLabel: "Tier 3",
      shiftCategory: "Graveyard Shift",
      shiftDate: getWatDateKey(nowMs - 2 * dayMs),
      scheduledStartIso: iso(2, 20, 0),
      scheduledEndIso: iso(1, 8, 0),
      scheduledHours: 12,
      activeDays: 1,
      clockIn12hWAT: "08:00 PM WAT",
      clockOut12hWAT: "08:05 AM WAT",
      actualMinutes: 725,
      scheduledMinutes: 720,
      overtimeMinutesRequested: 0,
      overtimeApproved: false,
      overtimePayNGN: 0,
      handoverCompleted: true,
      careLogNotes: "Overnight safety watch, fall-prevention bedroom checks, morning hydration tray service, and handover to daytime relief.",
      earlyExitReason: "",
      earlyExitFlagged: false,
      mealsProvidedByClient: true,
      verificationStatus: "APPROVED",
      basePayNGN: 5200,
      rankMultiplier: 1.3,
      appliedMultiplier: 1.3,
      completionFactor: 1.0,
      subsistenceNGN: 0,
      deductionNGN: 0,
      deductionReason: "",
      shiftCarePayNGN: 6760,
      shiftPayoutNGN: 6760,
      concurrencyBlocked: false,
      concurrencyOverridden: false,
      concurrencyConflictNote: "",
      rnVerified: true,
      rnReviewNote: "Graveyard watch and wellness readings verified cleanly.",
      rnReviewedBy: "RN Chidinma Eze",
      rnReviewedAtWAT: "08:20 AM WAT",
      approvedBy: "Nkechi Nwankwo (Coordinator)",
      approvedAtWAT: "10:15 AM WAT",
      payoutBatchId: "",
      paidAtWAT: "",
      updatedAtIso: getWatNowIso(),
    },
    {
      id: "PSH-AMAKA-C2-02",
      caregiverId: DEMO_CAREGIVER_IDS.CAREGIVER_A,
      caregiverName: "Amaka Okafor",
      rank: "SCA I",
      rankCode: "SCA_I",
      branchId: "owerri",
      clientId: "VAC-CL-101",
      clientName: "Chief Olumide Adeyemi",
      serviceTier: "TIER_3",
      serviceTierLabel: "Tier 3",
      shiftCategory: "Graveyard Shift",
      shiftDate: getWatDateKey(nowMs - 1 * dayMs),
      scheduledStartIso: iso(1, 20, 0),
      scheduledEndIso: iso(0, 8, 0),
      scheduledHours: 12,
      activeDays: 1,
      clockIn12hWAT: "08:04 PM WAT",
      clockOut12hWAT: "03:20 AM WAT",
      actualMinutes: 436,
      scheduledMinutes: 720,
      overtimeMinutesRequested: 0,
      overtimeApproved: false,
      overtimePayNGN: 0,
      handoverCompleted: false,
      careLogNotes: "Night safety checks logged through 02:30 AM WAT; signed out early prior to handover wrap-up.",
      earlyExitReason: "Visiting relative arrived at residence and asked caregiver to leave early.",
      earlyExitFlagged: true,
      mealsProvidedByClient: true,
      verificationStatus: "FLAGGED",
      basePayNGN: 5200,
      rankMultiplier: 1.3,
      appliedMultiplier: 1.3,
      completionFactor: 0,
      subsistenceNGN: 0,
      deductionNGN: 0,
      deductionReason: "",
      shiftCarePayNGN: 0,
      shiftPayoutNGN: 0,
      concurrencyBlocked: false,
      concurrencyOverridden: false,
      concurrencyConflictNote: "",
      rnVerified: false,
      rnReviewNote: "",
      rnReviewedBy: "",
      rnReviewedAtWAT: "",
      approvedBy: "",
      approvedAtWAT: "",
      payoutBatchId: "",
      paidAtWAT: "",
      updatedAtIso: getWatNowIso(),
    },
    {
      id: "PSH-AMAKA-C3-01",
      caregiverId: DEMO_CAREGIVER_IDS.CAREGIVER_A,
      caregiverName: "Amaka Okafor",
      rank: "SCA I",
      rankCode: "SCA_I",
      branchId: "owerri",
      clientId: "VAC-CL-115",
      clientName: "Client A (Owerri)",
      serviceTier: "TIER_5",
      serviceTierLabel: "Tier 5 Call-In",
      shiftCategory: "24-Hour Live-In",
      shiftDate: getWatDateKey(nowMs - 12 * dayMs),
      scheduledStartIso: iso(12, 8, 0),
      scheduledEndIso: iso(5, 8, 0),
      scheduledHours: 168,
      activeDays: 7,
      clockIn12hWAT: "08:00 AM WAT",
      clockOut12hWAT: "08:00 AM WAT",
      actualMinutes: 10080,
      scheduledMinutes: 10080,
      overtimeMinutesRequested: 0,
      overtimeApproved: false,
      overtimePayNGN: 0,
      handoverCompleted: true,
      careLogNotes: "Completed 7-day Tier 5 Call-In live-in rotation block; meals not provided on-site (₦2,500/day feeding allowance applies); Day-7 handover signed.",
      earlyExitReason: "",
      earlyExitFlagged: false,
      mealsProvidedByClient: false,
      verificationStatus: "VERIFIED",
      basePayNGN: 45500,
      rankMultiplier: 1.3,
      appliedMultiplier: 1.0,
      completionFactor: 1.0,
      subsistenceNGN: 17500,
      deductionNGN: 0,
      deductionReason: "",
      shiftCarePayNGN: 45500,
      shiftPayoutNGN: 63000,
      concurrencyBlocked: false,
      concurrencyOverridden: false,
      concurrencyConflictNote: "",
      rnVerified: true,
      rnReviewNote: "7-day live-in block and Day-7 rotation handover verified.",
      rnReviewedBy: "RN Chidinma Eze",
      rnReviewedAtWAT: "08:30 AM WAT",
      approvedBy: "",
      approvedAtWAT: "",
      payoutBatchId: "",
      paidAtWAT: "",
      updatedAtIso: getWatNowIso(),
    },

    // Caregiver B: Chinedu Eze (HCA, 1.15x) - Assigned to 2 clients + 1 blocked concurrency overlap
    {
      id: "PSH-CHINEDU-C1-01",
      caregiverId: DEMO_CAREGIVER_IDS.CAREGIVER_B,
      caregiverName: "Chinedu Eze",
      rank: "HCA",
      rankCode: "HCA",
      branchId: "owerri",
      clientId: "VAC-CL-112",
      clientName: "Mrs. Adaeze Adebayo",
      serviceTier: "TIER_2",
      serviceTierLabel: "Tier 2",
      shiftCategory: "Daytime Shift",
      shiftDate: getWatDateKey(nowMs - 2 * dayMs),
      scheduledStartIso: iso(2, 8, 0),
      scheduledEndIso: iso(2, 16, 0),
      scheduledHours: 8,
      activeDays: 1,
      clockIn12hWAT: "08:03 AM WAT",
      clockOut12hWAT: "04:01 PM WAT",
      actualMinutes: 478,
      scheduledMinutes: 480,
      overtimeMinutesRequested: 0,
      overtimeApproved: false,
      overtimePayNGN: 0,
      handoverCompleted: true,
      careLogNotes: "Afternoon mobility walks, pharmacy pick-up errand, and lounge housekeeping completed.",
      earlyExitReason: "",
      earlyExitFlagged: false,
      mealsProvidedByClient: true,
      verificationStatus: "VERIFIED",
      basePayNGN: 3500,
      rankMultiplier: 1.15,
      appliedMultiplier: 1.15,
      completionFactor: 1.0,
      subsistenceNGN: 0,
      deductionNGN: 0,
      deductionReason: "",
      shiftCarePayNGN: 4025,
      shiftPayoutNGN: 4025,
      concurrencyBlocked: false,
      concurrencyOverridden: false,
      concurrencyConflictNote: "",
      rnVerified: true,
      rnReviewNote: "Clean 8-hour shift.",
      rnReviewedBy: "RN Chidinma Eze",
      rnReviewedAtWAT: "04:20 PM WAT",
      approvedBy: "",
      approvedAtWAT: "",
      payoutBatchId: "",
      paidAtWAT: "",
      updatedAtIso: getWatNowIso(),
    },
    {
      id: "PSH-CHINEDU-C3-01",
      caregiverId: DEMO_CAREGIVER_IDS.CAREGIVER_B,
      caregiverName: "Chinedu Eze",
      rank: "HCA",
      rankCode: "HCA",
      branchId: "owerri",
      clientId: "VAC-CL-115",
      clientName: "Client A (Owerri)",
      serviceTier: "TIER_5",
      serviceTierLabel: "Tier 5 Call-In",
      shiftCategory: "24-Hour Live-In",
      shiftDate: getWatDateKey(nowMs - 8 * dayMs),
      scheduledStartIso: iso(8, 8, 0),
      scheduledEndIso: iso(5, 8, 0),
      scheduledHours: 72,
      activeDays: 3,
      clockIn12hWAT: "08:00 AM WAT",
      clockOut12hWAT: "08:00 AM WAT",
      actualMinutes: 4320,
      scheduledMinutes: 4320,
      overtimeMinutesRequested: 0,
      overtimeApproved: false,
      overtimePayNGN: 0,
      handoverCompleted: true,
      careLogNotes: "3-day minimum Tier 5 call-in respite live-in block; household meals provided on-site (₦0 feeding allowance).",
      earlyExitReason: "",
      earlyExitFlagged: false,
      mealsProvidedByClient: true,
      verificationStatus: "APPROVED",
      basePayNGN: 19500,
      rankMultiplier: 1.15,
      appliedMultiplier: 1.0,
      completionFactor: 1.0,
      subsistenceNGN: 0,
      deductionNGN: 0,
      deductionReason: "",
      shiftCarePayNGN: 19500,
      shiftPayoutNGN: 19500,
      concurrencyBlocked: false,
      concurrencyOverridden: false,
      concurrencyConflictNote: "",
      rnVerified: true,
      rnReviewNote: "Relief handover verified.",
      rnReviewedBy: "RN Chidinma Eze",
      rnReviewedAtWAT: "08:10 AM WAT",
      approvedBy: "Nkechi Nwankwo (Coordinator)",
      approvedAtWAT: "11:00 AM WAT",
      payoutBatchId: "",
      paidAtWAT: "",
      updatedAtIso: getWatNowIso(),
    },
    {
      id: "PSH-CHINEDU-CONFLICT-01",
      caregiverId: DEMO_CAREGIVER_IDS.CAREGIVER_B,
      caregiverName: "Chinedu Eze",
      rank: "HCA",
      rankCode: "HCA",
      branchId: "owerri",
      clientId: "VAC-CL-101",
      clientName: "Chief Olumide Adeyemi",
      serviceTier: "TIER_1",
      serviceTierLabel: "Tier 1",
      shiftCategory: "Morning Shift",
      shiftDate: getWatDateKey(nowMs - 2 * dayMs),
      scheduledStartIso: iso(2, 9, 0),
      scheduledEndIso: iso(2, 13, 0),
      scheduledHours: 4,
      activeDays: 1,
      clockIn12hWAT: "09:15 AM WAT",
      clockOut12hWAT: "01:05 PM WAT",
      actualMinutes: 230,
      scheduledMinutes: 240,
      overtimeMinutesRequested: 0,
      overtimeApproved: false,
      overtimePayNGN: 0,
      handoverCompleted: true,
      careLogNotes: "Duplicate clock-in detected during active Daytime Shift window for Mrs. Adaeze Adebayo.",
      earlyExitReason: "",
      earlyExitFlagged: false,
      mealsProvidedByClient: true,
      verificationStatus: "FLAGGED",
      basePayNGN: 2500,
      rankMultiplier: 1.15,
      appliedMultiplier: 1.15,
      completionFactor: 0,
      subsistenceNGN: 0,
      deductionNGN: 0,
      deductionReason: "",
      shiftCarePayNGN: 0,
      shiftPayoutNGN: 0,
      concurrencyBlocked: true,
      concurrencyOverridden: false,
      concurrencyConflictNote:
        "Overlapped active shift window with Mrs. Adaeze Adebayo (08:00 AM - 04:00 PM WAT). Blocked by anti-concurrency guard.",
      rnVerified: false,
      rnReviewNote: "",
      rnReviewedBy: "",
      rnReviewedAtWAT: "",
      approvedBy: "",
      approvedAtWAT: "",
      payoutBatchId: "",
      paidAtWAT: "",
      updatedAtIso: getWatNowIso(),
    },

    // Caregiver C: Ngozi Kalu (PCA, 1.00x) - Assigned to 2 clients (Paid & Verified baseline)
    {
      id: "PSH-NGOZI-C4-01",
      caregiverId: "caregiver-c-ngozi",
      caregiverName: "Ngozi Kalu",
      rank: "PCA",
      rankCode: "PCA",
      branchId: "owerri",
      clientId: "VAC-CL-118",
      clientName: "Mrs. Nkechi Duru",
      serviceTier: "TIER_1",
      serviceTierLabel: "Tier 1",
      shiftCategory: "Morning Shift",
      shiftDate: getWatDateKey(nowMs - 6 * dayMs),
      scheduledStartIso: iso(6, 8, 0),
      scheduledEndIso: iso(6, 12, 0),
      scheduledHours: 4,
      activeDays: 1,
      clockIn12hWAT: "08:00 AM WAT",
      clockOut12hWAT: "12:04 PM WAT",
      actualMinutes: 244,
      scheduledMinutes: 240,
      overtimeMinutesRequested: 0,
      overtimeApproved: false,
      overtimePayNGN: 0,
      handoverCompleted: true,
      careLogNotes: "Companionship reading, light breakfast tray service, and pharmacy errand completed.",
      earlyExitReason: "",
      earlyExitFlagged: false,
      mealsProvidedByClient: true,
      verificationStatus: "PAID",
      basePayNGN: 2500,
      rankMultiplier: 1.0,
      appliedMultiplier: 1.0,
      completionFactor: 1.0,
      subsistenceNGN: 0,
      deductionNGN: 0,
      deductionReason: "",
      shiftCarePayNGN: 2500,
      shiftPayoutNGN: 2500,
      concurrencyBlocked: false,
      concurrencyOverridden: false,
      concurrencyConflictNote: "",
      rnVerified: true,
      rnReviewNote: "Morning visit log verified.",
      rnReviewedBy: "RN Chidinma Eze",
      rnReviewedAtWAT: "12:30 PM WAT",
      approvedBy: "Princewill Iwuoha (Super Admin)",
      approvedAtWAT: "02:00 PM WAT",
      payoutBatchId: "PAY-BATCH-2026-01",
      paidAtWAT: "05:15 PM WAT",
      updatedAtIso: getWatNowIso(),
    },
    {
      id: "PSH-NGOZI-C5-01",
      caregiverId: "caregiver-c-ngozi",
      caregiverName: "Ngozi Kalu",
      rank: "PCA",
      rankCode: "PCA",
      branchId: "owerri",
      clientId: "VAC-CL-119",
      clientName: "Chief Emeka Nwosu",
      serviceTier: "TIER_2",
      serviceTierLabel: "Tier 2",
      shiftCategory: "Daytime Shift",
      shiftDate: getWatDateKey(nowMs - 4 * dayMs),
      scheduledStartIso: iso(4, 8, 0),
      scheduledEndIso: iso(4, 16, 0),
      scheduledHours: 8,
      activeDays: 1,
      clockIn12hWAT: "08:01 AM WAT",
      clockOut12hWAT: "04:00 PM WAT",
      actualMinutes: 479,
      scheduledMinutes: 480,
      overtimeMinutesRequested: 0,
      overtimeApproved: false,
      overtimePayNGN: 0,
      handoverCompleted: true,
      careLogNotes: "Assisted mobility support, laundry fold, and evening hydration check completed.",
      earlyExitReason: "",
      earlyExitFlagged: false,
      mealsProvidedByClient: true,
      verificationStatus: "VERIFIED",
      basePayNGN: 3500,
      rankMultiplier: 1.0,
      appliedMultiplier: 1.0,
      completionFactor: 1.0,
      subsistenceNGN: 0,
      deductionNGN: 0,
      deductionReason: "",
      shiftCarePayNGN: 3500,
      shiftPayoutNGN: 3500,
      concurrencyBlocked: false,
      concurrencyOverridden: false,
      concurrencyConflictNote: "",
      rnVerified: true,
      rnReviewNote: "Verified.",
      rnReviewedBy: "RN Chidinma Eze",
      rnReviewedAtWAT: "04:40 PM WAT",
      approvedBy: "",
      approvedAtWAT: "",
      payoutBatchId: "",
      paidAtWAT: "",
      updatedAtIso: getWatNowIso(),
    },
  ];

  return applyCaregiverConcurrencyGuard(raw);
}

export const SAMPLE_PAYROLL_SHIFT_IDS = new Set<string>([
  "PSH-AMAKA-C1-01",
  "PSH-AMAKA-C1-02",
  "PSH-AMAKA-C2-01",
  "PSH-AMAKA-C2-02",
  "PSH-AMAKA-C3-01",
  "PSH-CHINEDU-C1-01",
  "PSH-CHINEDU-C3-01",
  "PSH-CHINEDU-CONFLICT-01",
  "PSH-NGOZI-C4-01",
  "PSH-NGOZI-C5-01",
]);

export function isSamplePayrollShiftId(id?: string | null): boolean {
  if (!id) return false;
  return SAMPLE_PAYROLL_SHIFT_IDS.has(String(id).trim());
}

export function loadLocalPayrollShifts(): PayrollShiftRecord[] {
  try {
    const raw = localStorage.getItem(PAYROLL_SHIFTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const cleaned = parsed.filter((s) => s?.id && !isSamplePayrollShiftId(s.id));
        if (cleaned.length !== parsed.length) {
          saveLocalPayrollShifts(cleaned);
        }
        return cleaned.length > 0 ? applyCaregiverConcurrencyGuard(cleaned) : [];
      }
    }
  } catch {
    // ignore storage parse failure
  }
  return [];
}

export function saveLocalPayrollShifts(shifts: PayrollShiftRecord[]): void {
  try {
    const cleaned = Array.isArray(shifts)
      ? shifts.filter((s) => s?.id && !isSamplePayrollShiftId(s.id))
      : [];
    localStorage.setItem(PAYROLL_SHIFTS_STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    // ignore storage quota warning
  }
}

/**
 * Converts a live completed or flagged runtime shift lock/record into a PayrollShiftRecord
 * so newly clocked-out visits appear in the multi-client ledger without duplicating IDs.
 */
export function mapRuntimeShiftToPayrollRecord(
  shift: any,
  lock?: ActiveShiftLockRecord | null
): PayrollShiftRecord | null {
  if (!shift || !shift.id || !shift.caregiverId) return null;
  const statusUpper = String(shift.status || "").toUpperCase();
  const isCompletedOrFlagged =
    statusUpper === "COMPLETED" ||
    statusUpper === "COMPLETED_AUTHORIZED_EARLY" ||
    statusUpper === "INCOMPLETE_DISCREPANCY" ||
    shift.discrepancyFlag === true ||
    lock?.shiftStatus === "COMPLETED";

  if (!isCompletedOrFlagged) return null;

  const tierRaw = String(shift.serviceTier || "TIER_2").toUpperCase();
  const serviceTier: ServiceTierId =
    tierRaw === "TIER_1" ||
    tierRaw === "TIER_2" ||
    tierRaw === "TIER_3" ||
    tierRaw === "TIER_4" ||
    tierRaw === "TIER_5"
      ? tierRaw
      : "TIER_2";

  const derivedRaw = String(shift.derivedShiftType || "Daytime Shift");
  const shiftCategory: ShiftCategory = derivedRaw.includes("24-Hour")
    ? "24-Hour Live-In"
    : derivedRaw.includes("Graveyard")
    ? "Graveyard Shift"
    : derivedRaw.includes("Morning")
    ? "Morning Shift"
    : "Daytime Shift";

  const rankMeta = normalizeRankLabel(shift.caregiverRank || shift.rank || "SCA I");
  const isEarlyFlag =
    statusUpper === "INCOMPLETE_DISCREPANCY" || Boolean(shift.discrepancyFlag);
  const overtimeStatus = String(shift.overtimeApproval?.status || "NONE");
  const overtimeApproved = overtimeStatus === "APPROVED";
  const overtimeMins = Number(shift.overtimeApproval?.requestedMins || 0);
  const handoverDone = Boolean(
    shift.handoverSubmitted || lock?.handoverSubmitted || statusUpper === "COMPLETED"
  );

  const verificationStatus: PayrollShiftStatus = isEarlyFlag
    ? "FLAGGED"
    : overtimeStatus === "PENDING_REVIEW" || !handoverDone
    ? "PENDING_REVIEW"
    : "VERIFIED";

  const activeDays = shiftCategory === "24-Hour Live-In" ? Number(shift.activeDays || 1) : 1;
  const scheduledHours = Math.max(
    1,
    Math.round((Number(shift.scheduledDurationMins || 480) / 60) * 10) / 10
  );

  const clockInIso = shift.clockedInAt || lock?.clockInTimeIso || getWatNowIso();
  const clockOutIso = shift.completedAt || lock?.signOutTimeIso || getWatNowIso();

  return computeShiftPayrollNumbers({
    id: String(shift.id),
    caregiverId: String(shift.caregiverId),
    caregiverName: String(shift.caregiverName || "Assigned Caregiver"),
    rank: rankMeta.label,
    rankCode: rankMeta.code,
    branchId: String(shift.branchId || "owerri"),
    clientId: String(shift.clientId || "VAC-CL-112"),
    clientName: String(shift.clientName || "Assigned Client"),
    serviceTier,
    serviceTierLabel: resolveTierDisplayName(serviceTier),
    shiftCategory,
    shiftDate: String(shift.date || getWatDateKey(getWatNowMs())),
    scheduledStartIso: clockInIso,
    scheduledEndIso: clockOutIso,
    scheduledHours,
    activeDays,
    clockIn12hWAT: shift.clockedInAtWat || lock?.clockInTimeWAT || formatWatTime(clockInIso, false),
    clockOut12hWAT: shift.completedAtWat || lock?.signOutTimeWAT || formatWatTime(clockOutIso, false),
    actualMinutes: Number(shift.actualActiveMins || shift.scheduledDurationMins || 480),
    scheduledMinutes: Number(shift.scheduledDurationMins || 480),
    overtimeMinutesRequested: overtimeMins,
    overtimeApproved,
    overtimePayNGN: 0,
    handoverCompleted: handoverDone,
    careLogNotes: String(shift.careLogNotes || "Live shift synced from WAT shift timer."),
    earlyExitReason: String(shift.earlyExitReason || ""),
    earlyExitFlagged: isEarlyFlag,
    mealsProvidedByClient: shift.subsistenceOption !== "FEEDING_ALLOWANCE",
    verificationStatus,
    basePayNGN: getBaseShiftRateNGN(serviceTier, shiftCategory, activeDays),
    rankMultiplier: rankMeta.multiplier,
    appliedMultiplier: serviceTier === "TIER_5" ? 1.0 : rankMeta.multiplier,
    completionFactor: verificationStatus === "FLAGGED" ? 0 : 1.0,
    subsistenceNGN: 0,
    deductionNGN: 0,
    deductionReason: "",
    shiftCarePayNGN: 0,
    shiftPayoutNGN: 0,
    concurrencyBlocked: false,
    concurrencyOverridden: false,
    concurrencyConflictNote: "",
    shiftAssignmentRole: shift.shiftAssignmentRole || "SINGLE",
    pairedCaregiverId: shift.reliefCaregiverId || shift.pairedCaregiverId || "",
    pairedCaregiverName: shift.reliefCaregiverName || shift.pairedCaregiverName || "",
    rnVerified: Boolean(shift.rnAudited),
    rnReviewNote: "",
    rnReviewedBy: String(shift.rnReviewedBy || ""),
    rnReviewedAtWAT: "",
    approvedBy: "",
    approvedAtWAT: "",
    payoutBatchId: "",
    paidAtWAT: "",
    updatedAtIso: getWatNowIso(),
  });
}

export function exportPayrollLedgerCsv(summaries: CaregiverPayrollSummary[]): string {
  const header = [
    "Caregiver Name",
    "Rank",
    "Multiplier",
    "Assigned Client",
    "Service Tier",
    "Shift Category",
    "Shift Date (WAT)",
    "Clock In (WAT)",
    "Clock Out (WAT)",
    "Verification Status",
    "Base Rate (NGN)",
    "Completion Factor",
    "Overtime Pay (NGN)",
    "Shift Care Pay (NGN)",
    "Subsistence Allowance (NGN)",
    "Deductions (NGN)",
    "Net Line Payout (NGN)",
  ];
  const rows: string[][] = [header];

  for (const cg of summaries) {
    for (const group of cg.clientGroups) {
      for (const sh of group.shifts) {
        rows.push([
          `"${cg.caregiverName.replace(/"/g, '""')}"`,
          cg.rank,
          `${sh.appliedMultiplier.toFixed(2)}x`,
          `"${group.clientName.replace(/"/g, '""')}"`,
          sh.serviceTierLabel,
          sh.shiftCategory,
          sh.shiftDate,
          sh.clockIn12hWAT,
          sh.clockOut12hWAT,
          sh.verificationStatus,
          String(sh.basePayNGN),
          String(sh.completionFactor),
          String(sh.overtimePayNGN),
          String(sh.shiftCarePayNGN),
          String(sh.subsistenceNGN),
          String(sh.deductionNGN),
          String(sh.shiftPayoutNGN),
        ]);
      }
    }
  }

  return rows.map((r) => r.join(",")).join("\n");
}
