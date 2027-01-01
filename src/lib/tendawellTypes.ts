export type PartnerRevenueSourceType =
  | "HOME_CARE_CLIENT_FEE"
  | "ACADEMY_TUITION"
  | "RETAINER_NON_CARE"
  | "PLACEMENT_FEE"
  | "STAFF_REFERRAL"
  | "SCHOLARSHIP";

export type PartnerPaymentVerificationState =
  | "QUOTED"
  | "INVOICED"
  | "INITIATED"
  | "PENDING_TRANSFER"
  | "SCREENSHOT_ONLY"
  | "CLEARED"
  | "REFUNDED"
  | "REVERSED"
  | "CHURNED";

export type PartnerAgreementStatus =
  | "NEGOTIATION_COUNTER_OFFER"
  | "ACTIVE"
  | "PAUSED"
  | "TERMINATED";

export type PartnerCommissionStatus =
  | "ELIGIBLE"
  | "HELD_PAUSE_HOSPITALIZATION"
  | "EXCLUDED"
  | "REVERSED_CLAWBACK"
  | "PAID"
  | "CAP_REACHED"
  | "TERMINATION_EXCLUDED";

export interface ReferralPartnerConfig {
  id: string;
  legalName: string;
  displayName: string;
  contactName: string;
  partnerCode: string;
  ratePct: number;
  durationMonths: number;
  territory: string;
  priorityPlacement: boolean;
  appliesTo: "HOME_CARE_CLIENT_FEES_ONLY";
  agreementStatus: PartnerAgreementStatus;
  effectiveStartDate: string | null;
  effectiveTerminationDate: string | null;
  updatedAtIso: string;
}

export const DEFAULT_TENDAWELL_PARTNER_CONFIG: ReferralPartnerConfig = {
  id: "PARTNER-TENDAWELL",
  legalName: "Taskit Technology Limited",
  displayName: "Tendawell",
  contactName: "Joshua Eze",
  partnerCode: "VACS-TENDAWELL",
  ratePct: 15,
  durationMonths: 12,
  territory: "Owerri / Imo State",
  priorityPlacement: true,
  appliesTo: "HOME_CARE_CLIENT_FEES_ONLY",
  agreementStatus: "NEGOTIATION_COUNTER_OFFER",
  effectiveStartDate: null,
  effectiveTerminationDate: null,
  updatedAtIso: "2027-01-01T00:00:00.000Z",
};

export interface PartnerCommissionEvaluationInput {
  partner: ReferralPartnerConfig;
  clientId: string;
  billingPeriod: string; // e.g. "2027-02"
  monthNumber: number; // 1-indexed active billing month for this referred client
  sourceType: PartnerRevenueSourceType;
  paymentState: PartnerPaymentVerificationState;
  clearedAmountNgn: number;
  refundedAmountNgn?: number;
  paymentClearedDateIso: string;
  isReferredByPartner: boolean;
  isPausedForHospitalisation?: boolean;
  isChurned?: boolean;
  previouslyPaidCommissionNgn?: number;
}

export interface PartnerCommissionEvaluationResult {
  idempotencyKey: string;
  status: PartnerCommissionStatus;
  eligible: boolean;
  basisNgn: number;
  basisKobo: number;
  commissionNgn: number;
  commissionKobo: number;
  clawbackDeltaNgn: number;
  clawbackDeltaKobo: number;
  reason: string;
}

export function toKobo(ngn: number): number {
  const num = Number(ngn);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromKobo(kobo: number): number {
  return Math.round(Number(kobo) || 0) / 100;
}

export function evaluatePartnerCommission(
  input: PartnerCommissionEvaluationInput
): PartnerCommissionEvaluationResult {
  const cleanPartnerId = String(input.partner.id || "").trim();
  const cleanClientId = String(input.clientId || "").trim();
  const cleanPeriod = String(input.billingPeriod || "").trim();
  const idempotencyKey = `${cleanPartnerId}:${cleanClientId}:${cleanPeriod}`;
  const prevPaidKobo = Math.max(0, toKobo(input.previouslyPaidCommissionNgn || 0));

  const reject = (status: PartnerCommissionStatus, reason: string): PartnerCommissionEvaluationResult => ({
    idempotencyKey,
    status,
    eligible: false,
    basisNgn: 0,
    basisKobo: 0,
    commissionNgn: 0,
    commissionKobo: 0,
    clawbackDeltaNgn: 0,
    clawbackDeltaKobo: 0,
    reason,
  });

  if (!input.isReferredByPartner) {
    return reject("EXCLUDED", "Client is not attributed to this referral partner.");
  }

  if (input.sourceType !== "HOME_CARE_CLIENT_FEE") {
    return reject(
      "EXCLUDED",
      `Partner commission applies strictly to home-care client fees. Excluded source: ${input.sourceType}.`
    );
  }

  // Handle refund / reversal even after a commission was previously paid
  if (input.paymentState === "REFUNDED" || input.paymentState === "REVERSED") {
    const clawbackKobo = prevPaidKobo;
    return {
      idempotencyKey,
      status: "REVERSED_CLAWBACK",
      eligible: false,
      basisNgn: 0,
      basisKobo: 0,
      commissionNgn: 0,
      commissionKobo: 0,
      clawbackDeltaNgn: fromKobo(clawbackKobo),
      clawbackDeltaKobo: clawbackKobo,
      reason:
        clawbackKobo > 0
          ? `Payment ${input.paymentState.toLowerCase()}. Reversing prior commission of ₦${fromKobo(clawbackKobo).toLocaleString("en-NG")}.`
          : `Payment ${input.paymentState.toLowerCase()}. Zero commission owed.`,
    };
  }

  if (input.isChurned || input.paymentState === "CHURNED") {
    return reject("EXCLUDED", "Client churned before cleared payment; no ongoing commission owed.");
  }

  if (input.paymentState !== "CLEARED") {
    return reject(
      "EXCLUDED",
      `Only CLEARED/verified payments earn commission. Current state: ${input.paymentState}.`
    );
  }

  if (input.isPausedForHospitalisation) {
    return reject(
      "HELD_PAUSE_HOSPITALIZATION",
      "Client billing is paused due to hospitalization. Commission is held until active home care resumes."
    );
  }

  if (
    input.partner.effectiveTerminationDate &&
    input.paymentClearedDateIso.slice(0, 10) > input.partner.effectiveTerminationDate.slice(0, 10)
  ) {
    return reject(
      "TERMINATION_EXCLUDED",
      `Payment cleared after effective termination date (${input.partner.effectiveTerminationDate.slice(0, 10)}).`
    );
  }

  const monthNum = Math.floor(Number(input.monthNumber || 0));
  if (monthNum < 1) {
    return reject("EXCLUDED", "Billing month number must be at least 1.");
  }
  if (monthNum > input.partner.durationMonths) {
    return reject(
      "CAP_REACHED",
      `Commission cap reached (${input.partner.durationMonths} months per referred client).`
    );
  }

  const clearedKobo = Math.max(0, toKobo(input.clearedAmountNgn));
  const refundedKobo = Math.max(0, toKobo(input.refundedAmountNgn || 0));
  const netKeptKobo = Math.max(0, clearedKobo - refundedKobo);

  if (netKeptKobo <= 0) {
    return {
      idempotencyKey,
      status: prevPaidKobo > 0 ? "REVERSED_CLAWBACK" : "EXCLUDED",
      eligible: false,
      basisNgn: 0,
      basisKobo: 0,
      commissionNgn: 0,
      commissionKobo: 0,
      clawbackDeltaNgn: fromKobo(prevPaidKobo),
      clawbackDeltaKobo: prevPaidKobo,
      reason: "Net cleared client fee after refunds is ₦0.",
    };
  }

  const ratePct = Math.min(100, Math.max(0, Number(input.partner.ratePct || 0)));
  const commissionKobo = Math.round((netKeptKobo * ratePct) / 100);
  const clawbackDeltaKobo = Math.max(0, prevPaidKobo - commissionKobo);

  return {
    idempotencyKey,
    status: clawbackDeltaKobo > 0 ? "REVERSED_CLAWBACK" : "ELIGIBLE",
    eligible: true,
    basisNgn: fromKobo(netKeptKobo),
    basisKobo: netKeptKobo,
    commissionNgn: fromKobo(commissionKobo),
    commissionKobo,
    clawbackDeltaNgn: fromKobo(clawbackDeltaKobo),
    clawbackDeltaKobo,
    reason:
      refundedKobo > 0
        ? `Partial refund adjusted net fee to ₦${fromKobo(netKeptKobo).toLocaleString("en-NG")} (Month ${monthNum}/${input.partner.durationMonths}).`
        : `Cleared home-care client fee eligible at ${ratePct}% (Month ${monthNum}/${input.partner.durationMonths}).`,
  };
}

export interface HospitalisationSplitResult {
  remainingContractValueNgn: number;
  remainingContractValueKobo: number;
  caregiverRetentionPct: number;
  clientCreditPct: number;
  caregiverRetentionNgn: number;
  caregiverRetentionKobo: number;
  clientCreditNgn: number;
  clientCreditKobo: number;
  balanced: boolean;
}

export function computeHospitalisationSplit(
  remainingContractValueNgn: number,
  retentionPct = 25
): HospitalisationSplitResult {
  const safeValueKobo = Math.max(0, toKobo(remainingContractValueNgn));
  const safePct = Math.min(100, Math.max(0, Number(retentionPct)));
  const caregiverRetentionKobo = Math.round((safeValueKobo * safePct) / 100);
  const clientCreditKobo = safeValueKobo - caregiverRetentionKobo;
  return {
    remainingContractValueNgn: fromKobo(safeValueKobo),
    remainingContractValueKobo: safeValueKobo,
    caregiverRetentionPct: safePct,
    clientCreditPct: Math.max(0, 100 - safePct),
    caregiverRetentionNgn: fromKobo(caregiverRetentionKobo),
    caregiverRetentionKobo,
    clientCreditNgn: fromKobo(clientCreditKobo),
    clientCreditKobo,
    balanced: caregiverRetentionKobo + clientCreditKobo === safeValueKobo,
  };
}

export interface ShiftPayrollEligibilityInput {
  verificationStatus: string;
  rnApproved?: boolean;
  revenueCleared?: boolean;
  serviceVerified?: boolean;
  completionFactor?: number;
  clockedOutOnly?: boolean;
}

export function checkShiftPayrollEligibility(input: ShiftPayrollEligibilityInput): {
  eligible: boolean;
  reasons: string[];
} {
  const reasons: string[] = [];
  const status = String(input.verificationStatus || "").toUpperCase();
  const isBlockedStatus = ["FLAGGED", "REJECTED", "CANCELLED", "EXCLUDED", "DISPUTED"].includes(status);

  if (isBlockedStatus) {
    reasons.push(`Shift status ${status} is blocked from payroll.`);
  }
  if (input.clockedOutOnly) {
    reasons.push("Clock-out alone never makes a shift payroll-eligible.");
  }
  if (Number(input.completionFactor ?? 1) <= 0) {
    reasons.push("Shift completion factor must be greater than zero.");
  }
  if (!input.rnApproved) {
    reasons.push("RN Supervisor approval is required before payroll eligibility.");
  }
  if (!input.revenueCleared) {
    reasons.push("Cleared client revenue is required before payroll eligibility.");
  }
  if (!input.serviceVerified) {
    reasons.push("Verified service delivery proof is required before payroll eligibility.");
  }

  return {
    eligible: reasons.length === 0,
    reasons,
  };
}

export interface CreatorCommissionCalcInput {
  sourceType: "PUBLIC_ACADEMY_TUITION" | "STAFF_TUITION" | "STAFF_REFERRAL" | "SCHOLARSHIP" | "HOME_CARE_CLIENT_FEE" | "RETAINER" | "PLACEMENT_FEE";
  paymentState: "PENDING" | "SCREENSHOT_ONLY" | "CLEARED" | "REFUNDED" | "REVERSED";
  referrerUid: string;
  studentUid: string;
  grossTuitionNgn: number;
  refundsNgn?: number;
  processingFeesNgn?: number;
  discountsNgn?: number;
  ratePct: 8 | 15;
  previouslyPaidCommissionNgn?: number;
}

export function computeCreatorCommission(input: CreatorCommissionCalcInput): {
  eligible: boolean;
  netCollectedTuitionNgn: number;
  commissionNgn: number;
  clawbackNgn: number;
  reason: string;
} {
  const prevPaidKobo = Math.max(0, toKobo(input.previouslyPaidCommissionNgn || 0));

  if (input.sourceType !== "PUBLIC_ACADEMY_TUITION") {
    return {
      eligible: false,
      netCollectedTuitionNgn: 0,
      commissionNgn: 0,
      clawbackNgn: 0,
      reason: `Excluded revenue source: ${input.sourceType}. Commission applies strictly to cleared paid public student E-Academy tuition.`,
    };
  }
  if (input.referrerUid && input.studentUid && input.referrerUid === input.studentUid) {
    return {
      eligible: false,
      netCollectedTuitionNgn: 0,
      commissionNgn: 0,
      clawbackNgn: 0,
      reason: "Self-referral is blocked.",
    };
  }
  if (input.paymentState === "REFUNDED" || input.paymentState === "REVERSED") {
    return {
      eligible: false,
      netCollectedTuitionNgn: 0,
      commissionNgn: 0,
      clawbackNgn: fromKobo(prevPaidKobo),
      reason: `Tuition ${input.paymentState.toLowerCase()}. Clawback/offset applies to any prior commission paid.`,
    };
  }
  if (input.paymentState !== "CLEARED") {
    return {
      eligible: false,
      netCollectedTuitionNgn: 0,
      commissionNgn: 0,
      clawbackNgn: 0,
      reason: `Only CLEARED tuition payments qualify. Current state: ${input.paymentState}.`,
    };
  }

  const netKobo = Math.max(
    0,
    toKobo(input.grossTuitionNgn) -
      toKobo(input.refundsNgn || 0) -
      toKobo(input.processingFeesNgn || 0) -
      toKobo(input.discountsNgn || 0)
  );
  const commissionKobo = Math.round((netKobo * input.ratePct) / 100);
  const clawbackKobo = Math.max(0, prevPaidKobo - commissionKobo);

  return {
    eligible: netKobo > 0,
    netCollectedTuitionNgn: fromKobo(netKobo),
    commissionNgn: fromKobo(commissionKobo),
    clawbackNgn: fromKobo(clawbackKobo),
    reason: netKobo > 0 ? `Eligible at ${input.ratePct}% of Net Collected Tuition.` : "Net tuition after deductions is ₦0.",
  };
}
