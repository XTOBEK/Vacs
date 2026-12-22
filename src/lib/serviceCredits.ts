import {
  DEFAULT_RATE_CARD,
  SERVICE_TIERS,
  type RateCardConfig,
  type ServiceTierId,
} from "./vacsTypes";

export type WalletType = "CARE" | "ACADEMY";
export type WalletStatus = "ACTIVE" | "SUSPENDED" | "UNDERFUNDED";
export type WalletOperationalStatus = "FUNDED" | "UNDERFUNDED" | "PAUSED";
export type TransactionDirection = "CREDIT" | "DEBIT" | "ZERO";

export type WalletTransactionType =
  | "TOP_UP"
  | "SHIFT_DEDUCTION"
  | "PAUSED_DAY"
  | "LATE_CANCEL_FEE"
  | "TUITION_PAYMENT"
  | "PRACTICAL_CARRYOVER"
  | "EXAM_FEE"
  | "REFUND"
  | "ADJUSTMENT"
  | "REVERSAL";

export const WALLET_TRANSACTION_LABELS: Record<WalletTransactionType, string> = {
  TOP_UP: "Wallet Top-Up",
  SHIFT_DEDUCTION: "Verified Care Shift",
  PAUSED_DAY: "Paused Care Day (₦0.00)",
  LATE_CANCEL_FEE: "Late Cancellation Charge",
  TUITION_PAYMENT: "Academy Tuition Fee",
  PRACTICAL_CARRYOVER: "Practical Carryover Fee",
  EXAM_FEE: "Academy Exam Fee",
  REFUND: "Approved Refund",
  ADJUSTMENT: "Super Admin Adjustment",
  REVERSAL: "Ledger Reversal",
};

export type PauseEvaluationMode =
  | "DISABLED"
  | "NOTICE_HOURS"
  | "PREVIOUS_DAY_CUTOFF"
  | "BOTH_REQUIRED";

export type PaymentGatewayKind = "PAYSTACK" | "FLUTTERWAVE" | "BANK_TRANSFER";

export interface WalletRecord {
  walletId: string;
  ownerUid: string;
  ownerRole: string;
  ownerName: string;
  ownerEmail: string;
  walletType: WalletType;
  currency: "NGN";
  availableBalanceKobo: number;
  reservedBalanceKobo: number;
  totalDepositedKobo: number;
  pausedDaysCount: number;
  status: WalletStatus;
  operationalStatus: WalletOperationalStatus;
  createdAt: string;
  updatedAt: string;
}

export interface WalletTransactionRecord {
  transactionId: string;
  walletId: string;
  ownerUid: string;
  walletType: WalletType;
  transactionType: WalletTransactionType;
  amountKobo: number;
  direction: TransactionDirection;
  balanceBeforeKobo: number;
  balanceAfterKobo: number;
  referenceId: string;
  referenceType: string;
  shiftId?: string | null;
  serviceDate?: string | null;
  caregiverRef?: string | null;
  proofStatus?: string | null;
  description: string;
  label: string;
  createdBy: string;
  createdByRole: string;
  createdAt: string;
  idempotencyKey: string;
  metadata?: Record<string, any>;
}

export interface CarePauseRecord {
  pauseId: string;
  walletId: string;
  clientId: string;
  ownerUid: string;
  shiftId: string;
  shiftDate: string;
  requestedAt: string;
  scheduledStartAt: string;
  timezone: "Africa/Lagos";
  qualifiesForZeroFee: boolean;
  lateFeeKobo: number;
  policyId: string;
  status: "PAUSED_ZERO_FEE" | "PAUSED_WITH_LATE_FEE" | "BLOCKED_UNDERFUNDED";
  decisionReason: string;
  transactionId?: string | null;
  processedAt: string;
}

export interface WalletPolicyConfig {
  policyId: string;
  pauseNoticeHours: number | null;
  previousDayCutoffTime: string | null; // "HH:MM" 24-hour in Africa/Lagos, e.g. "20:00"
  timezone: "Africa/Lagos";
  evaluationMode: PauseEvaluationMode;
  lateCancellationFeeKobo: number;
  lateFeeEnabled: boolean;
  paystackEnabled: boolean;
  flutterwaveEnabled: boolean;
  bankTransferReviewRequired: boolean;
  requireSupervisorShiftValidation: boolean;
  refundPolicyReference: string;
  effectiveFrom: string;
  active: boolean;
  updatedBy: string;
  updatedAt: string;
}

export interface BankTransferReviewRecord {
  reviewId: string;
  walletId: string;
  ownerUid: string;
  walletType: WalletType;
  reference: string;
  paymentDate: string;
  amountKobo: number;
  senderBank: string;
  senderAccountName: string;
  payerName: string;
  payerPhone: string;
  payerEmail: string;
  evidenceDataUrl: string;
  notes: string;
  status: "PENDING_REVIEW" | "APPROVED" | "REJECTED";
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  reviewNote?: string | null;
  transactionId?: string | null;
  createdAt: string;
}

export interface RefundRequestRecord {
  refundId: string;
  walletId: string;
  ownerUid: string;
  walletType: WalletType;
  sourceTransactionId: string;
  amountKobo: number;
  reason: string;
  bankDetails?: {
    bankName?: string;
    accountNumber?: string;
    accountName?: string;
  };
  status:
    | "PENDING_REVIEW"
    | "APPROVED_PAYOUT_PENDING"
    | "PAYOUT_VERIFIED"
    | "COMPLETED"
    | "REJECTED"
    | "FAILED";
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  reviewRationale?: string | null;
  externalSettlementRef?: string | null;
  transactionId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WalletAuditLogRecord {
  auditId: string;
  walletId: string;
  ownerUid: string;
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  reason: string;
  beforeBalanceKobo: number;
  afterBalanceKobo: number;
  relatedTxId?: string | null;
  metadata?: Record<string, any>;
  createdAt: string;
}

export interface WalletOperationalStatusDTO {
  clientId: string;
  beneficiaryId: string;
  clientName: string;
  operationalStatus: WalletOperationalStatus;
}

export const DEFAULT_UNCONFIGURED_WALLET_POLICY: WalletPolicyConfig = {
  policyId: "global",
  pauseNoticeHours: null,
  previousDayCutoffTime: null,
  timezone: "Africa/Lagos",
  evaluationMode: "DISABLED",
  lateCancellationFeeKobo: 0,
  lateFeeEnabled: false,
  paystackEnabled: false,
  flutterwaveEnabled: false,
  bankTransferReviewRequired: true,
  requireSupervisorShiftValidation: true,
  refundPolicyReference: "VACS Client Cancellation & Refund Procedure (v2026)",
  effectiveFrom: "",
  active: false,
  updatedBy: "SYSTEM_DEFAULT",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

/**
 * Exact integer kobo parser from Naira string/number input without float precision drift.
 * Accepts e.g. 10500, "10,500.50", "10500.00". Rejects negative, NaN, or >2 decimal places.
 */
export function parseNairaToKobo(input: string | number): number {
  if (typeof input === "number") {
    if (!Number.isFinite(input) || input < 0) {
      throw new Error("Invalid non-negative Naira amount.");
    }
    const fixed = input.toFixed(2);
    return parseNairaToKobo(fixed);
  }
  const cleaned = String(input || "")
    .trim()
    .replace(/[₦,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    throw new Error("Amount must be a valid non-negative Naira value with at most 2 decimal places.");
  }
  const [nairaPart, koboPart = ""] = cleaned.split(".");
  const paddedKobo = (koboPart + "00").slice(0, 2);
  const totalKobo = Number(nairaPart) * 100 + Number(paddedKobo);
  if (!Number.isSafeInteger(totalKobo) || totalKobo < 0) {
    throw new Error("Amount exceeds safe integer kobo boundary.");
  }
  return totalKobo;
}

export function assertSafeIntegerKobo(value: unknown, fieldName = "amountKobo"): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${fieldName} must be a non-negative safe integer in kobo.`);
  }
  return value;
}

export function koboToNgnFloat(kobo: number): number {
  const safe = Number.isSafeInteger(kobo) ? kobo : Math.round(Number(kobo || 0));
  return safe / 100;
}

export function formatKoboAsNaira(
  kobo: number,
  options: { alwaysShowKobo?: boolean } = {}
): string {
  const safe = Number.isFinite(kobo) ? Math.round(kobo) : 0;
  const sign = safe < 0 ? "-" : "";
  const abs = Math.abs(safe);
  const wholeNaira = Math.floor(abs / 100);
  const remKobo = abs % 100;
  const formattedWhole = wholeNaira.toLocaleString("en-NG");
  if (options.alwaysShowKobo || remKobo > 0) {
    return `${sign}₦${formattedWhole}.${String(remKobo).padStart(2, "0")}`;
  }
  return `${sign}₦${formattedWhole}.00`;
}

export function getTransactionPlainLabel(
  txType: WalletTransactionType,
  walletType: WalletType
): string {
  switch (txType) {
    case "TOP_UP":
      return walletType === "ACADEMY" ? "Academy Wallet Top-Up" : "Care Wallet Top-Up";
    case "SHIFT_DEDUCTION":
      return "Verified Shift Deduction";
    case "PAUSED_DAY":
      return "PAUSED — ₦0.00";
    case "LATE_CANCEL_FEE":
      return "Late Cancellation Charge";
    case "TUITION_PAYMENT":
      return "Academy Tuition Payment";
    case "PRACTICAL_CARRYOVER":
      return "Practical Training Carryover";
    case "EXAM_FEE":
      return "Academy Examination Fee";
    case "REFUND":
      return "Refund Processed";
    case "ADJUSTMENT":
      return "Super Admin Adjustment";
    case "REVERSAL":
      return "Transaction Reversal";
    default:
      return "Wallet Transaction";
  }
}

/**
 * Computes authoritative shift deduction in integer kobo from the active client rate card
 * and scheduled shift duration/tier. Never hardcodes every shift as 12 hours or one flat rate.
 */
export function computeShiftDeductionKobo(params: {
  agreedShiftRateKobo?: number | null;
  serviceTier?: string | null;
  scheduledDurationMins?: number | null;
  isStandbyOnly?: boolean;
  rateCard?: RateCardConfig | null;
  monthlyCycleDays?: number;
}): {
  amountKobo: number;
  formulaNote: string;
  tierId: ServiceTierId;
  scheduledDurationMins: number;
} {
  if (
    typeof params.agreedShiftRateKobo === "number" &&
    Number.isSafeInteger(params.agreedShiftRateKobo) &&
    params.agreedShiftRateKobo > 0
  ) {
    return {
      amountKobo: params.agreedShiftRateKobo,
      formulaNote: "Contracted shift rate from client service agreement",
      tierId: (String(params.serviceTier || "TIER_2").toUpperCase() as ServiceTierId) || "TIER_2",
      scheduledDurationMins: Math.max(60, Math.round(Number(params.scheduledDurationMins || 480))),
    };
  }

  const card = params.rateCard || DEFAULT_RATE_CARD;
  const rawTier = String(params.serviceTier || "TIER_2").toUpperCase();
  const tierId: ServiceTierId =
    rawTier === "TIER_1" ||
    rawTier === "TIER_2" ||
    rawTier === "TIER_3" ||
    rawTier === "TIER_4" ||
    rawTier === "TIER_5"
      ? (rawTier as ServiceTierId)
      : "TIER_2";

  if (tierId === "TIER_5") {
    if (params.isStandbyOnly) {
      const kobo = Math.round(card.tier5.standbyRetainerMonthlyNgn * 100);
      return {
        amountKobo: kobo,
        formulaNote: "Tier 5 Monthly Standby Retainer",
        tierId,
        scheduledDurationMins: 720,
      };
    }
    const surgeKobo = Math.round(card.tier5.surgeDailyClientNgn * 100);
    return {
      amountKobo: surgeKobo,
      formulaNote: `Tier 5 Rapid 24-Hr Surge Daily Rate (${formatKoboAsNaira(surgeKobo)}/day)`,
      tierId,
      scheduledDurationMins: Math.min(720, Math.max(60, Math.round(Number(params.scheduledDurationMins || 720)))),
    };
  }

  const tierDef = SERVICE_TIERS.find((t) => t.id === tierId) || SERVICE_TIERS[1];
  const cardTier = card.tiers?.[tierId];
  const monthlyNgn = Number(cardTier?.baseMonthlyNgn || tierDef.baseMonthlyNgn);
  const monthlyKobo = Math.round(monthlyNgn * 100);

  // TIER_1 (~6h), TIER_2 (~8h), TIER_3 (~12h), TIER_4 (24/7 Live-In split into 2 x 12h paired shifts or daily allocation)
  const defaultMins =
    tierId === "TIER_1"
      ? 360
      : tierId === "TIER_2"
      ? 480
      : 720;
  const scheduledDurationMins = Math.min(
    720,
    Math.max(60, Math.round(Number(params.scheduledDurationMins || defaultMins)))
  );

  // Standard VACS operational month is 26 live-out care days (or 30 calendar days for 24/7 live-in)
  const cycleDays =
    typeof params.monthlyCycleDays === "number" && params.monthlyCycleDays > 0
      ? params.monthlyCycleDays
      : tierId === "TIER_4"
      ? 30
      : 26;

  // Integer rounding in kobo: round(monthlyKobo / cycleDays)
  let shiftKobo = Math.round(monthlyKobo / cycleDays);
  // If TIER_4 24/7 daily care is executed across two paired 12h shifts (primary + relief),
  // proportional half-day shift allocation when explicitly 12h paired shift vs full 24h daily settlement
  if (tierId === "TIER_4" && scheduledDurationMins <= 720) {
    // Keep daily pro-rata unless half-shift flag passed; caller can also pass agreedShiftRateKobo
    shiftKobo = Math.round(monthlyKobo / cycleDays);
  }

  return {
    amountKobo: shiftKobo,
    formulaNote: `${tierDef.shortName} (${Math.round(scheduledDurationMins / 60)}h window · ${formatKoboAsNaira(monthlyKobo)}/mo ÷ ${cycleDays} days)`,
    tierId,
    scheduledDurationMins,
  };
}

/**
 * Extracts Africa/Lagos calendar parts (YYYY-MM-DD, HH, MM, SS) deterministically on any server TZ.
 */
export function getAfricaLagosDateParts(epochMs: number): {
  dateKey: string;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(new Date(epochMs));

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const rawHour = Number(map.hour);
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(map.minute);
  const second = Number(map.second);
  const dateKey = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return { dateKey, year, month, day, hour, minute, second };
}

/**
 * Converts an Africa/Lagos local date + HH:MM time into UTC epoch ms (Africa/Lagos is permanently UTC+01:00, no DST).
 */
export function lagosLocalDateTimeToEpochMs(dateKey: string, timeHm: string): number {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || "").trim());
  const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(String(timeHm || "").trim());
  if (!dateMatch || !timeMatch) {
    throw new Error("Invalid Africa/Lagos shift date or time format.");
  }
  const y = Number(dateMatch[1]);
  const m = Number(dateMatch[2]);
  const d = Number(dateMatch[3]);
  const hh = Number(timeMatch[1]);
  const mm = Number(timeMatch[2]);
  if (m < 1 || m > 12 || d < 1 || d > 31 || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    throw new Error("Out-of-range Africa/Lagos date or time components.");
  }
  // Africa/Lagos is UTC+1 year-round (since 1919, no DST)
  return Date.UTC(y, m - 1, d, hh - 1, mm, 0, 0);
}

export interface PauseDecisionResult {
  qualifiesForZeroFee: boolean;
  lateFeeKobo: number;
  decisionReason: string;
  cutoffTimestampIso: string | null;
  hoursRemainingBeforeShift: number;
  policyActive: boolean;
}

/**
 * Evaluates whether a Care Pause request qualifies for ₦0.00 pause or triggers an active Super Admin late fee.
 * CRITICAL: Never invents a fee when policy is unconfigured or inactive!
 */
export function evaluateCarePausePolicy(params: {
  policy: WalletPolicyConfig | null | undefined;
  serverNowMs: number;
  shiftStartIso?: string | null;
  shiftDateKey?: string | null; // YYYY-MM-DD in Africa/Lagos
  shiftStartTimeHm?: string | null; // e.g. "08:00"
}): PauseDecisionResult {
  const serverNowMs = Number(params.serverNowMs);
  let shiftStartMs = 0;

  if (params.shiftStartIso) {
    const parsed = Date.parse(params.shiftStartIso);
    if (!Number.isNaN(parsed)) shiftStartMs = parsed;
  }
  if (!shiftStartMs && params.shiftDateKey) {
    shiftStartMs = lagosLocalDateTimeToEpochMs(
      params.shiftDateKey,
      params.shiftStartTimeHm || "08:00"
    );
  }
  if (!shiftStartMs) {
    throw new Error("Scheduled shift start date/time is required to evaluate care pause policy.");
  }

  const hoursRemainingBeforeShift = (shiftStartMs - serverNowMs) / 3_600_000;
  const policy = params.policy;

  // Guard: If no Super Admin policy is active or fee is not enabled/configured, never invent a late fee!
  if (
    !policy ||
    !policy.active ||
    policy.evaluationMode === "DISABLED" ||
    !policy.lateFeeEnabled
  ) {
    return {
      qualifiesForZeroFee: true,
      lateFeeKobo: 0,
      decisionReason:
        "No active automatic late-cancellation fee policy configured by Super Admin; recorded as PAUSED — ₦0.00.",
      cutoffTimestampIso: null,
      hoursRemainingBeforeShift: Math.round(hoursRemainingBeforeShift * 100) / 100,
      policyActive: false,
    };
  }

  const feeKobo =
    Number.isSafeInteger(policy.lateCancellationFeeKobo) && policy.lateCancellationFeeKobo > 0
      ? policy.lateCancellationFeeKobo
      : 0;

  let noticeMet = true;
  let cutoffMet = true;
  let effectiveCutoffMs: number | null = null;

  if (
    policy.evaluationMode === "NOTICE_HOURS" ||
    policy.evaluationMode === "BOTH_REQUIRED"
  ) {
    const requiredHours = Number(policy.pauseNoticeHours || 0);
    if (requiredHours > 0) {
      const noticeCutoffMs = shiftStartMs - requiredHours * 3_600_000;
      effectiveCutoffMs =
        effectiveCutoffMs === null ? noticeCutoffMs : Math.min(effectiveCutoffMs, noticeCutoffMs);
      noticeMet = serverNowMs <= noticeCutoffMs;
    }
  }

  if (
    policy.evaluationMode === "PREVIOUS_DAY_CUTOFF" ||
    policy.evaluationMode === "BOTH_REQUIRED"
  ) {
    if (policy.previousDayCutoffTime) {
      const shiftLagos = getAfricaLagosDateParts(shiftStartMs);
      const prevDayEpoch = Date.UTC(shiftLagos.year, shiftLagos.month - 1, shiftLagos.day - 1, 12, 0, 0);
      const prevDayParts = getAfricaLagosDateParts(prevDayEpoch);
      const prevCutoffMs = lagosLocalDateTimeToEpochMs(
        prevDayParts.dateKey,
        policy.previousDayCutoffTime
      );
      effectiveCutoffMs =
        effectiveCutoffMs === null ? prevCutoffMs : Math.min(effectiveCutoffMs, prevCutoffMs);
      cutoffMet = serverNowMs <= prevCutoffMs;
    }
  }

  const qualifies =
    policy.evaluationMode === "NOTICE_HOURS"
      ? noticeMet
      : policy.evaluationMode === "PREVIOUS_DAY_CUTOFF"
      ? cutoffMet
      : noticeMet && cutoffMet;

  if (qualifies) {
    return {
      qualifiesForZeroFee: true,
      lateFeeKobo: 0,
      decisionReason:
        "Pause submitted within the authorised VACS notice window (Africa/Lagos); recorded as PAUSED — ₦0.00.",
      cutoffTimestampIso: effectiveCutoffMs ? new Date(effectiveCutoffMs).toISOString() : null,
      hoursRemainingBeforeShift: Math.round(hoursRemainingBeforeShift * 100) / 100,
      policyActive: true,
    };
  }

  return {
    qualifiesForZeroFee: false,
    lateFeeKobo: feeKobo,
    decisionReason:
      feeKobo > 0
        ? `Pause request fell inside the active VACS cancellation cutoff (Africa/Lagos); authorised charge of ${formatKoboAsNaira(feeKobo)} applied.`
        : "Pause request fell inside the cancellation cutoff; configured charge is ₦0.00.",
    cutoffTimestampIso: effectiveCutoffMs ? new Date(effectiveCutoffMs).toISOString() : null,
    hoursRemainingBeforeShift: Math.round(hoursRemainingBeforeShift * 100) / 100,
    policyActive: true,
  };
}

export interface LedgerReconciliationResult {
  walletId: string;
  ownerUid: string;
  walletType: WalletType;
  walletBalanceKobo: number;
  computedLedgerBalanceKobo: number;
  discrepancyKobo: number;
  matches: boolean;
  transactionCount: number;
}

/**
 * Authoritative reconciliation: compares derived wallet availableBalanceKobo against immutable ledger sum.
 * Never mutates balances silently.
 */
export function reconcileWalletWithLedger(
  wallet: Pick<WalletRecord, "walletId" | "ownerUid" | "walletType" | "availableBalanceKobo">,
  transactions: Pick<WalletTransactionRecord, "walletId" | "amountKobo" | "direction">[]
): LedgerReconciliationResult {
  let computed = 0;
  let count = 0;
  for (const tx of transactions) {
    if (tx.walletId !== wallet.walletId) continue;
    count += 1;
    if (tx.direction === "CREDIT") {
      computed += Number(tx.amountKobo || 0);
    } else if (tx.direction === "DEBIT") {
      computed -= Number(tx.amountKobo || 0);
    }
  }
  const discrepancyKobo = wallet.availableBalanceKobo - computed;
  return {
    walletId: wallet.walletId,
    ownerUid: wallet.ownerUid,
    walletType: wallet.walletType,
    walletBalanceKobo: wallet.availableBalanceKobo,
    computedLedgerBalanceKobo: computed,
    discrepancyKobo,
    matches: discrepancyKobo === 0,
    transactionCount: count,
  };
}
