import crypto from "node:crypto";
import {
  assertSafeIntegerKobo,
  computeShiftDeductionKobo,
  DEFAULT_UNCONFIGURED_WALLET_POLICY,
  evaluateCarePausePolicy,
  formatKoboAsNaira,
  getTransactionPlainLabel,
  reconcileWalletWithLedger,
  type BankTransferReviewRecord,
  type CarePauseRecord,
  type LedgerReconciliationResult,
  type PaymentGatewayKind,
  type RefundRequestRecord,
  type TransactionDirection,
  type WalletAuditLogRecord,
  type WalletOperationalStatus,
  type WalletOperationalStatusDTO,
  type WalletPolicyConfig,
  type WalletRecord,
  type WalletStatus,
  type WalletTransactionRecord,
  type WalletTransactionType,
  type WalletType,
} from "../src/lib/serviceCredits";
import type { RateCardConfig } from "../src/lib/vacsTypes";

export class WalletEngineError extends Error {
  code: string;
  statusCode: number;
  details?: Record<string, any>;

  constructor(
    code: string,
    message: string,
    statusCode = 400,
    details?: Record<string, any>
  ) {
    super(message);
    this.name = "WalletEngineError";
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export interface WalletFirestoreMirror {
  syncDoc: (collectionName: string, docId: string, data: Record<string, any>) => Promise<void>;
}

export interface WalletNotifier {
  notify: (params: {
    userId?: string;
    targetRole?: string;
    allowedRoles?: string[];
    type: string;
    severity?: "LOW" | "MEDIUM" | "HIGH";
    title: string;
    message: string;
    email?: string;
    recipientName?: string;
    walletType?: WalletType;
    relatedRef?: string;
  }) => Promise<void>;
}

const CARE_ALLOWED_TX_TYPES = new Set<WalletTransactionType>([
  "TOP_UP",
  "SHIFT_DEDUCTION",
  "PAUSED_DAY",
  "LATE_CANCEL_FEE",
  "REFUND",
  "ADJUSTMENT",
  "REVERSAL",
]);

const ACADEMY_ALLOWED_TX_TYPES = new Set<WalletTransactionType>([
  "TOP_UP",
  "TUITION_PAYMENT",
  "PRACTICAL_CARRYOVER",
  "EXAM_FEE",
  "REFUND",
  "ADJUSTMENT",
  "REVERSAL",
]);

function mapWalletRow(row: any): WalletRecord {
  return {
    walletId: String(row.wallet_id),
    ownerUid: String(row.owner_uid),
    ownerRole: String(row.owner_role || "CLIENT"),
    ownerName: String(row.owner_name || ""),
    ownerEmail: String(row.owner_email || ""),
    walletType: String(row.wallet_type) as WalletType,
    currency: "NGN",
    availableBalanceKobo: Number(row.available_balance_kobo || 0),
    reservedBalanceKobo: Number(row.reserved_balance_kobo || 0),
    totalDepositedKobo: Number(row.total_deposited_kobo || 0),
    pausedDaysCount: Number(row.paused_days_count || 0),
    status: String(row.status || "ACTIVE") as WalletStatus,
    operationalStatus: String(row.operational_status || "FUNDED") as WalletOperationalStatus,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapTransactionRow(row: any): WalletTransactionRecord {
  let meta: Record<string, any> | undefined;
  try {
    meta = row.metadata_json ? JSON.parse(row.metadata_json) : undefined;
  } catch {
    meta = undefined;
  }
  return {
    transactionId: String(row.transaction_id),
    walletId: String(row.wallet_id),
    ownerUid: String(row.owner_uid),
    walletType: String(row.wallet_type) as WalletType,
    transactionType: String(row.transaction_type) as WalletTransactionType,
    amountKobo: Number(row.amount_kobo || 0),
    direction: String(row.direction) as TransactionDirection,
    balanceBeforeKobo: Number(row.balance_before_kobo || 0),
    balanceAfterKobo: Number(row.balance_after_kobo || 0),
    referenceId: String(row.reference_id || ""),
    referenceType: String(row.reference_type || ""),
    shiftId: row.shift_id || null,
    serviceDate: row.service_date || null,
    caregiverRef: row.caregiver_ref || null,
    proofStatus: row.proof_status || null,
    description: String(row.description || ""),
    label: String(row.label || ""),
    createdBy: String(row.created_by || ""),
    createdByRole: String(row.created_by_role || "SYSTEM"),
    createdAt: String(row.created_at),
    idempotencyKey: String(row.idempotency_key),
    metadata: meta,
  };
}

function mapPolicyRow(row: any): WalletPolicyConfig {
  if (!row) return { ...DEFAULT_UNCONFIGURED_WALLET_POLICY };
  return {
    policyId: String(row.policy_id || "global"),
    pauseNoticeHours:
      row.pause_notice_hours === null || row.pause_notice_hours === undefined
        ? null
        : Number(row.pause_notice_hours),
    previousDayCutoffTime: row.previous_day_cutoff_time || null,
    timezone: "Africa/Lagos",
    evaluationMode: String(row.evaluation_mode || "DISABLED") as any,
    lateCancellationFeeKobo: Number(row.late_cancellation_fee_kobo || 0),
    lateFeeEnabled: Boolean(Number(row.late_fee_enabled || 0)),
    paystackEnabled: Boolean(Number(row.paystack_enabled || 0)),
    flutterwaveEnabled: Boolean(Number(row.flutterwave_enabled || 0)),
    bankTransferReviewRequired: Boolean(Number(row.bank_transfer_review_required ?? 1)),
    requireSupervisorShiftValidation: Boolean(
      Number(row.require_supervisor_shift_validation ?? 1)
    ),
    refundPolicyReference: String(
      row.refund_policy_reference || DEFAULT_UNCONFIGURED_WALLET_POLICY.refundPolicyReference
    ),
    effectiveFrom: String(row.effective_from || ""),
    active: Boolean(Number(row.active || 0)),
    updatedBy: String(row.updated_by || "SYSTEM_DEFAULT"),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

function mapCarePauseRow(row: any): CarePauseRecord {
  return {
    pauseId: String(row.pause_id),
    walletId: String(row.wallet_id),
    clientId: String(row.client_id),
    ownerUid: String(row.owner_uid),
    shiftId: String(row.shift_id),
    shiftDate: String(row.shift_date),
    requestedAt: String(row.requested_at),
    scheduledStartAt: String(row.scheduled_start_at),
    timezone: "Africa/Lagos",
    qualifiesForZeroFee: Boolean(Number(row.qualifies_for_zero_fee || 0)),
    lateFeeKobo: Number(row.late_fee_kobo || 0),
    policyId: String(row.policy_id || "global"),
    status: String(row.status) as CarePauseRecord["status"],
    decisionReason: String(row.decision_reason || ""),
    transactionId: row.transaction_id || null,
    processedAt: String(row.processed_at),
  };
}

function mapBankReviewRow(row: any): BankTransferReviewRecord {
  return {
    reviewId: String(row.review_id),
    walletId: String(row.wallet_id),
    ownerUid: String(row.owner_uid),
    walletType: String(row.wallet_type) as WalletType,
    reference: String(row.reference),
    paymentDate: String(row.payment_date),
    amountKobo: Number(row.amount_kobo || 0),
    senderBank: String(row.sender_bank || ""),
    senderAccountName: String(row.sender_account_name || ""),
    payerName: String(row.payer_name || ""),
    payerPhone: String(row.payer_phone || ""),
    payerEmail: String(row.payer_email || ""),
    evidenceDataUrl: String(row.evidence_data_url || ""),
    notes: String(row.notes || ""),
    status: String(row.status) as BankTransferReviewRecord["status"],
    reviewedBy: row.reviewed_by || null,
    reviewedAt: row.reviewed_at || null,
    reviewNote: row.review_note || null,
    transactionId: row.transaction_id || null,
    createdAt: String(row.created_at),
  };
}

function mapRefundRow(row: any): RefundRequestRecord {
  let bankDetails: any = undefined;
  try {
    bankDetails = row.bank_details_json ? JSON.parse(row.bank_details_json) : undefined;
  } catch {
    bankDetails = undefined;
  }
  return {
    refundId: String(row.refund_id),
    walletId: String(row.wallet_id),
    ownerUid: String(row.owner_uid),
    walletType: String(row.wallet_type) as WalletType,
    sourceTransactionId: String(row.source_transaction_id),
    amountKobo: Number(row.amount_kobo || 0),
    reason: String(row.reason || ""),
    bankDetails,
    status: String(row.status) as RefundRequestRecord["status"],
    reviewedBy: row.reviewed_by || null,
    reviewedAt: row.reviewed_at || null,
    reviewRationale: row.review_rationale || null,
    externalSettlementRef: row.external_settlement_ref || null,
    transactionId: row.transaction_id || null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapAuditRow(row: any): WalletAuditLogRecord {
  let metadata: any = undefined;
  try {
    metadata = row.metadata_json ? JSON.parse(row.metadata_json) : undefined;
  } catch {
    metadata = undefined;
  }
  return {
    auditId: String(row.audit_id),
    walletId: String(row.wallet_id),
    ownerUid: String(row.owner_uid),
    actorUid: String(row.actor_uid),
    actorEmail: String(row.actor_email),
    actorRole: String(row.actor_role),
    action: String(row.action),
    reason: String(row.reason),
    beforeBalanceKobo: Number(row.before_balance_kobo || 0),
    afterBalanceKobo: Number(row.after_balance_kobo || 0),
    relatedTxId: row.related_tx_id || null,
    metadata,
    createdAt: String(row.created_at),
  };
}

export function initWalletSchema(db: any): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS wallets (
      wallet_id TEXT PRIMARY KEY,
      owner_uid TEXT NOT NULL,
      owner_role TEXT NOT NULL,
      owner_name TEXT DEFAULT '',
      owner_email TEXT DEFAULT '',
      wallet_type TEXT NOT NULL CHECK (wallet_type IN ('CARE', 'ACADEMY')),
      currency TEXT NOT NULL DEFAULT 'NGN' CHECK (currency = 'NGN'),
      available_balance_kobo INTEGER NOT NULL DEFAULT 0 CHECK (available_balance_kobo >= 0),
      reserved_balance_kobo INTEGER NOT NULL DEFAULT 0 CHECK (reserved_balance_kobo >= 0),
      total_deposited_kobo INTEGER NOT NULL DEFAULT 0 CHECK (total_deposited_kobo >= 0),
      paused_days_count INTEGER NOT NULL DEFAULT 0 CHECK (paused_days_count >= 0),
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED', 'UNDERFUNDED')),
      operational_status TEXT NOT NULL DEFAULT 'FUNDED' CHECK (operational_status IN ('FUNDED', 'UNDERFUNDED', 'PAUSED')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(owner_uid, wallet_type)
    );

    CREATE TABLE IF NOT EXISTS wallet_transactions (
      transaction_id TEXT PRIMARY KEY,
      wallet_id TEXT NOT NULL,
      owner_uid TEXT NOT NULL,
      wallet_type TEXT NOT NULL CHECK (wallet_type IN ('CARE', 'ACADEMY')),
      transaction_type TEXT NOT NULL,
      amount_kobo INTEGER NOT NULL CHECK (amount_kobo >= 0),
      direction TEXT NOT NULL CHECK (direction IN ('CREDIT', 'DEBIT', 'ZERO')),
      balance_before_kobo INTEGER NOT NULL,
      balance_after_kobo INTEGER NOT NULL,
      reference_id TEXT NOT NULL,
      reference_type TEXT NOT NULL,
      shift_id TEXT,
      service_date TEXT,
      caregiver_ref TEXT,
      proof_status TEXT,
      description TEXT NOT NULL,
      label TEXT NOT NULL,
      metadata_json TEXT,
      created_by TEXT NOT NULL,
      created_by_role TEXT NOT NULL,
      created_at TEXT NOT NULL,
      idempotency_key TEXT UNIQUE NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_wallet_tx_wallet_created ON wallet_transactions(wallet_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_wallet_tx_owner ON wallet_transactions(owner_uid, wallet_type);

    CREATE TABLE IF NOT EXISTS care_pauses (
      pause_id TEXT PRIMARY KEY,
      wallet_id TEXT NOT NULL,
      client_id TEXT NOT NULL,
      owner_uid TEXT NOT NULL,
      shift_id TEXT NOT NULL,
      shift_date TEXT NOT NULL,
      requested_at TEXT NOT NULL,
      scheduled_start_at TEXT NOT NULL,
      timezone TEXT NOT NULL DEFAULT 'Africa/Lagos',
      qualifies_for_zero_fee INTEGER NOT NULL,
      late_fee_kobo INTEGER NOT NULL DEFAULT 0,
      policy_id TEXT NOT NULL,
      status TEXT NOT NULL,
      decision_reason TEXT NOT NULL,
      transaction_id TEXT,
      processed_at TEXT NOT NULL,
      UNIQUE(owner_uid, shift_id, shift_date)
    );

    CREATE TABLE IF NOT EXISTS payment_intents (
      intent_id TEXT PRIMARY KEY,
      reference TEXT UNIQUE NOT NULL,
      wallet_id TEXT NOT NULL,
      owner_uid TEXT NOT NULL,
      wallet_type TEXT NOT NULL CHECK (wallet_type IN ('CARE', 'ACADEMY')),
      gateway TEXT NOT NULL CHECK (gateway IN ('PAYSTACK', 'FLUTTERWAVE', 'BANK_TRANSFER')),
      amount_kobo INTEGER NOT NULL CHECK (amount_kobo > 0),
      currency TEXT NOT NULL DEFAULT 'NGN',
      status TEXT NOT NULL CHECK (status IN ('PENDING', 'CONFIRMED', 'FAILED', 'CANCELLED')),
      gateway_response TEXT,
      metadata_json TEXT,
      created_at TEXT NOT NULL,
      confirmed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS payment_webhook_events (
      event_id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      reference TEXT NOT NULL,
      signature_valid INTEGER NOT NULL,
      payload_hash TEXT NOT NULL,
      status TEXT NOT NULL,
      processed_at TEXT NOT NULL,
      error_message TEXT
    );

    CREATE TABLE IF NOT EXISTS bank_transfer_reviews (
      review_id TEXT PRIMARY KEY,
      wallet_id TEXT NOT NULL,
      owner_uid TEXT NOT NULL,
      wallet_type TEXT NOT NULL CHECK (wallet_type IN ('CARE', 'ACADEMY')),
      reference TEXT UNIQUE NOT NULL,
      payment_date TEXT NOT NULL,
      amount_kobo INTEGER NOT NULL CHECK (amount_kobo > 0),
      sender_bank TEXT NOT NULL,
      sender_account_name TEXT NOT NULL,
      payer_name TEXT NOT NULL,
      payer_phone TEXT DEFAULT '',
      payer_email TEXT DEFAULT '',
      evidence_data_url TEXT NOT NULL,
      notes TEXT DEFAULT '',
      status TEXT NOT NULL CHECK (status IN ('PENDING_REVIEW', 'APPROVED', 'REJECTED')),
      reviewed_by TEXT,
      reviewed_at TEXT,
      review_note TEXT,
      transaction_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS refund_requests (
      refund_id TEXT PRIMARY KEY,
      wallet_id TEXT NOT NULL,
      owner_uid TEXT NOT NULL,
      wallet_type TEXT NOT NULL CHECK (wallet_type IN ('CARE', 'ACADEMY')),
      source_transaction_id TEXT NOT NULL,
      amount_kobo INTEGER NOT NULL CHECK (amount_kobo > 0),
      reason TEXT NOT NULL,
      bank_details_json TEXT,
      status TEXT NOT NULL,
      reviewed_by TEXT,
      reviewed_at TEXT,
      review_rationale TEXT,
      external_settlement_ref TEXT,
      transaction_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wallet_policies (
      policy_id TEXT PRIMARY KEY,
      pause_notice_hours REAL,
      previous_day_cutoff_time TEXT,
      timezone TEXT NOT NULL DEFAULT 'Africa/Lagos',
      evaluation_mode TEXT NOT NULL DEFAULT 'DISABLED',
      late_cancellation_fee_kobo INTEGER NOT NULL DEFAULT 0,
      late_fee_enabled INTEGER NOT NULL DEFAULT 0,
      paystack_enabled INTEGER NOT NULL DEFAULT 0,
      flutterwave_enabled INTEGER NOT NULL DEFAULT 0,
      bank_transfer_review_required INTEGER NOT NULL DEFAULT 1,
      require_supervisor_shift_validation INTEGER NOT NULL DEFAULT 1,
      refund_policy_reference TEXT NOT NULL,
      effective_from TEXT DEFAULT '',
      active INTEGER NOT NULL DEFAULT 0,
      updated_by TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wallet_audit_logs (
      audit_id TEXT PRIMARY KEY,
      wallet_id TEXT NOT NULL,
      owner_uid TEXT NOT NULL,
      actor_uid TEXT NOT NULL,
      actor_email TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      reason TEXT NOT NULL,
      before_balance_kobo INTEGER NOT NULL,
      after_balance_kobo INTEGER NOT NULL,
      related_tx_id TEXT,
      metadata_json TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS camera_proof_challenges (
      challenge_id TEXT PRIMARY KEY,
      shift_id TEXT NOT NULL,
      caregiver_id TEXT NOT NULL,
      nonce TEXT UNIQUE NOT NULL,
      issued_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      consumed_at TEXT,
      proof_hash TEXT,
      capture_method TEXT
    );

    CREATE TABLE IF NOT EXISTS academy_wallet_charges (
      charge_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      wallet_id TEXT NOT NULL,
      item_type TEXT NOT NULL CHECK (item_type IN ('COURSE', 'TIER', 'EXAM_RETAKE', 'PRACTICAL_CARRYOVER')),
      item_id TEXT NOT NULL,
      amount_kobo INTEGER NOT NULL CHECK (amount_kobo >= 0),
      transaction_id TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  db.prepare(`
    INSERT OR IGNORE INTO wallet_policies (
      policy_id, pause_notice_hours, previous_day_cutoff_time, timezone, evaluation_mode,
      late_cancellation_fee_kobo, late_fee_enabled, paystack_enabled, flutterwave_enabled,
      bank_transfer_review_required, require_supervisor_shift_validation,
      refund_policy_reference, effective_from, active, updated_by, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    "global",
    null,
    null,
    "Africa/Lagos",
    "DISABLED",
    0,
    0,
    process.env.PAYSTACK_SECRET_KEY ? 1 : 0,
    process.env.FLUTTERWAVE_SECRET_KEY ? 1 : 0,
    1,
    1,
    DEFAULT_UNCONFIGURED_WALLET_POLICY.refundPolicyReference,
    "",
    0,
    "SYSTEM_DEFAULT",
    new Date().toISOString()
  );
}

export class WalletEngine {
  private db: any;
  private mirror?: WalletFirestoreMirror;
  private notifier?: WalletNotifier;

  constructor(
    db: any,
    options?: {
      mirror?: WalletFirestoreMirror;
      notifier?: WalletNotifier;
    }
  ) {
    this.db = db;
    this.mirror = options?.mirror;
    this.notifier = options?.notifier;
    initWalletSchema(db);
  }

  private async mirrorDoc(collectionName: string, docId: string, data: Record<string, any>) {
    if (!this.mirror) return;
    try {
      await this.mirror.syncDoc(collectionName, docId, data);
    } catch {
      // Non-blocking Firestore mirror; authoritative SQLite transaction already committed
    }
  }

  private async notifyEvent(params: Parameters<WalletNotifier["notify"]>[0]) {
    if (!this.notifier) return;
    try {
      await this.notifier.notify(params);
    } catch {
      // Never lose committed ledger mutation due to notification failure
    }
  }

  getActivePolicy(): WalletPolicyConfig {
    const row = this.db
      .prepare("SELECT * FROM wallet_policies WHERE policy_id = 'global' LIMIT 1")
      .get();
    return mapPolicyRow(row);
  }

  updatePolicy(params: {
    actorUid: string;
    actorEmail: string;
    actorRole: string;
    pauseNoticeHours: number | null;
    previousDayCutoffTime: string | null;
    evaluationMode: WalletPolicyConfig["evaluationMode"];
    lateCancellationFeeKobo: number;
    lateFeeEnabled: boolean;
    paystackEnabled: boolean;
    flutterwaveEnabled: boolean;
    bankTransferReviewRequired: boolean;
    requireSupervisorShiftValidation: boolean;
    refundPolicyReference: string;
    effectiveFrom: string;
    active: boolean;
  }): WalletPolicyConfig {
    if (params.actorRole !== "SUPERADMIN") {
      throw new WalletEngineError("FORBIDDEN", "Only Super Admin can configure wallet policies.", 403);
    }
    assertSafeIntegerKobo(params.lateCancellationFeeKobo, "lateCancellationFeeKobo");
    if (
      params.previousDayCutoffTime &&
      !/^([01]\d|2[0-3]):([0-5]\d)$/.test(params.previousDayCutoffTime)
    ) {
      throw new WalletEngineError(
        "INVALID_CUTOFF_TIME",
        "previousDayCutoffTime must use 24-hour HH:MM format (e.g. 20:00)."
      );
    }
    if (
      params.pauseNoticeHours !== null &&
      (!Number.isFinite(params.pauseNoticeHours) || params.pauseNoticeHours < 0 || params.pauseNoticeHours > 168)
    ) {
      throw new WalletEngineError(
        "INVALID_NOTICE_HOURS",
        "pauseNoticeHours must be between 0 and 168 hours."
      );
    }
    if (params.active && params.evaluationMode === "DISABLED") {
      throw new WalletEngineError(
        "INVALID_POLICY_MODE",
        "Select NOTICE_HOURS, PREVIOUS_DAY_CUTOFF, or BOTH_REQUIRED before activating cancellation policy."
      );
    }

    const nowIso = new Date().toISOString();
    const prev = this.getActivePolicy();

    const txn = this.db.transaction(() => {
      this.db.prepare(`
        UPDATE wallet_policies
        SET pause_notice_hours = ?,
            previous_day_cutoff_time = ?,
            timezone = 'Africa/Lagos',
            evaluation_mode = ?,
            late_cancellation_fee_kobo = ?,
            late_fee_enabled = ?,
            paystack_enabled = ?,
            flutterwave_enabled = ?,
            bank_transfer_review_required = ?,
            require_supervisor_shift_validation = ?,
            refund_policy_reference = ?,
            effective_from = ?,
            active = ?,
            updated_by = ?,
            updated_at = ?
        WHERE policy_id = 'global'
      `).run(
        params.pauseNoticeHours,
        params.previousDayCutoffTime,
        params.evaluationMode,
        params.lateCancellationFeeKobo,
        params.lateFeeEnabled ? 1 : 0,
        params.paystackEnabled ? 1 : 0,
        params.flutterwaveEnabled ? 1 : 0,
        params.bankTransferReviewRequired ? 1 : 0,
        params.requireSupervisorShiftValidation ? 1 : 0,
        String(params.refundPolicyReference || "").slice(0, 300),
        String(params.effectiveFrom || nowIso).slice(0, 64),
        params.active ? 1 : 0,
        params.actorEmail,
        nowIso
      );

      const auditId = `WAUD-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
      this.db.prepare(`
        INSERT INTO wallet_audit_logs (
          audit_id, wallet_id, owner_uid, actor_uid, actor_email, actor_role,
          action, reason, before_balance_kobo, after_balance_kobo, related_tx_id, metadata_json, created_at
        ) VALUES (?, 'POLICY-GLOBAL', 'SYSTEM', ?, ?, ?, 'WALLET_POLICY_UPDATED', ?, ?, ?, NULL, ?, ?)
      `).run(
        auditId,
        params.actorUid,
        params.actorEmail,
        params.actorRole,
        `Updated pause/fee policy (${params.evaluationMode}, active=${params.active}, fee=${formatKoboAsNaira(params.lateCancellationFeeKobo)})`,
        prev.lateCancellationFeeKobo,
        params.lateCancellationFeeKobo,
        JSON.stringify({ previous: prev, next: params }),
        nowIso
      );
      return auditId;
    });

    const auditId = txn();
    const updated = this.getActivePolicy();
    void this.mirrorDoc("walletPolicies", "global", updated);
    const auditRow = this.db
      .prepare("SELECT * FROM wallet_audit_logs WHERE audit_id = ?")
      .get(auditId);
    if (auditRow) void this.mirrorDoc("walletAuditLogs", auditId, mapAuditRow(auditRow));
    return updated;
  }

  /**
   * Enforces role-to-wallet-type eligibility and guarantees at most one wallet per type per owner.
   */
  getOrCreateWallet(params: {
    ownerUid: string;
    walletType: WalletType;
    ownerRole: string;
    ownerName?: string;
    ownerEmail?: string;
  }): WalletRecord {
    const ownerUid = String(params.ownerUid || "").trim();
    if (!ownerUid) {
      throw new WalletEngineError("INVALID_OWNER", "Valid wallet ownerUid is required.");
    }
    const roleUpper = String(params.ownerRole || "").toUpperCase().trim();

    if (params.walletType === "CARE") {
      if (roleUpper === "ACADEMY_STUDENT") {
        throw new WalletEngineError(
          "WALLET_TYPE_FORBIDDEN",
          "Academy students cannot open or use a Care Wallet.",
          403
        );
      }
      if (roleUpper === "CAREGIVER") {
        throw new WalletEngineError(
          "WALLET_TYPE_FORBIDDEN",
          "Caregiver accounts cannot hold Care Wallets.",
          403
        );
      }
    }

    if (params.walletType === "ACADEMY") {
      if (
        roleUpper === "CLIENT" ||
        roleUpper === "PATIENT" ||
        roleUpper === "FAMILY_CARE_MANAGER" ||
        roleUpper === "CARE_RECIPIENT"
      ) {
        throw new WalletEngineError(
          "WALLET_TYPE_FORBIDDEN",
          "Home care client accounts cannot pay through an Academy Wallet.",
          403
        );
      }
    }

    const existing = this.db
      .prepare("SELECT * FROM wallets WHERE owner_uid = ? AND wallet_type = ? LIMIT 1")
      .get(ownerUid, params.walletType);
    if (existing) {
      const mapped = mapWalletRow(existing);
      if (
        (params.ownerName && !mapped.ownerName) ||
        (params.ownerEmail && !mapped.ownerEmail)
      ) {
        const nowIso = new Date().toISOString();
        this.db
          .prepare(
            "UPDATE wallets SET owner_name = COALESCE(NULLIF(owner_name, ''), ?), owner_email = COALESCE(NULLIF(owner_email, ''), ?), updated_at = ? WHERE wallet_id = ?"
          )
          .run(params.ownerName || "", params.ownerEmail || "", nowIso, mapped.walletId);
        return this.getWalletById(mapped.walletId)!;
      }
      return mapped;
    }

    const prefix = params.walletType === "CARE" ? "WAL-CARE" : "WAL-ACA";
    const walletId = `${prefix}-${ownerUid.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80)}`;
    const nowIso = new Date().toISOString();

    this.db
      .prepare(`
        INSERT OR IGNORE INTO wallets (
          wallet_id, owner_uid, owner_role, owner_name, owner_email, wallet_type, currency,
          available_balance_kobo, reserved_balance_kobo, total_deposited_kobo, paused_days_count,
          status, operational_status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'NGN', 0, 0, 0, 0, 'ACTIVE', 'UNDERFUNDED', ?, ?)
      `)
      .run(
        walletId,
        ownerUid,
        roleUpper || (params.walletType === "CARE" ? "CLIENT" : "ACADEMY_STUDENT"),
        String(params.ownerName || "").slice(0, 120),
        String(params.ownerEmail || "").slice(0, 160),
        params.walletType,
        nowIso,
        nowIso
      );

    const created = mapWalletRow(
      this.db
        .prepare("SELECT * FROM wallets WHERE owner_uid = ? AND wallet_type = ? LIMIT 1")
        .get(ownerUid, params.walletType)
    );
    void this.mirrorDoc("wallets", created.walletId, created);
    return created;
  }

  getWalletById(walletId: string): WalletRecord | null {
    const row = this.db.prepare("SELECT * FROM wallets WHERE wallet_id = ?").get(walletId);
    return row ? mapWalletRow(row) : null;
  }

  getWalletByOwner(ownerUid: string, walletType: WalletType): WalletRecord | null {
    const row = this.db
      .prepare("SELECT * FROM wallets WHERE owner_uid = ? AND wallet_type = ? LIMIT 1")
      .get(ownerUid, walletType);
    return row ? mapWalletRow(row) : null;
  }

  listWallets(walletType?: WalletType): WalletRecord[] {
    const rows = walletType
      ? this.db
          .prepare("SELECT * FROM wallets WHERE wallet_type = ? ORDER BY updated_at DESC LIMIT 500")
          .all(walletType)
      : this.db.prepare("SELECT * FROM wallets ORDER BY updated_at DESC LIMIT 500").all();
    return rows.map(mapWalletRow);
  }

  listTransactions(params: {
    walletId?: string;
    ownerUid?: string;
    walletType?: WalletType;
    transactionType?: WalletTransactionType;
    search?: string;
    fromIso?: string;
    toIso?: string;
    limit?: number;
  }): WalletTransactionRecord[] {
    const clauses: string[] = [];
    const args: any[] = [];
    if (params.walletId) {
      clauses.push("wallet_id = ?");
      args.push(params.walletId);
    }
    if (params.ownerUid) {
      clauses.push("owner_uid = ?");
      args.push(params.ownerUid);
    }
    if (params.walletType) {
      clauses.push("wallet_type = ?");
      args.push(params.walletType);
    }
    if (params.transactionType) {
      clauses.push("transaction_type = ?");
      args.push(params.transactionType);
    }
    if (params.fromIso) {
      clauses.push("created_at >= ?");
      args.push(params.fromIso);
    }
    if (params.toIso) {
      clauses.push("created_at <= ?");
      args.push(params.toIso);
    }
    if (params.search && params.search.trim()) {
      const q = `%${params.search.trim().toLowerCase()}%`;
      clauses.push(
        "(lower(transaction_id) LIKE ? OR lower(reference_id) LIKE ? OR lower(description) LIKE ? OR lower(label) LIKE ?)"
      );
      args.push(q, q, q, q);
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const lim = Math.min(500, Math.max(1, Number(params.limit || 200)));
    const rows = this.db
      .prepare(`SELECT * FROM wallet_transactions ${whereSql} ORDER BY created_at DESC LIMIT ?`)
      .all(...args, lim);
    return rows.map(mapTransactionRow);
  }

  getTransactionById(transactionId: string): WalletTransactionRecord | null {
    const row = this.db
      .prepare("SELECT * FROM wallet_transactions WHERE transaction_id = ?")
      .get(transactionId);
    return row ? mapTransactionRow(row) : null;
  }

  /**
   * Core atomic ledger mutation primitive.
   * Ensures idempotency, walletType isolation, non-negative balances, and immutable audit trail.
   */
  private executeAtomicLedgerMutation(params: {
    walletId: string;
    expectedWalletType: WalletType;
    transactionType: WalletTransactionType;
    amountKobo: number;
    direction: TransactionDirection;
    referenceId: string;
    referenceType: string;
    description: string;
    idempotencyKey: string;
    actorUid: string;
    actorEmail: string;
    actorRole: string;
    shiftId?: string | null;
    serviceDate?: string | null;
    caregiverRef?: string | null;
    proofStatus?: string | null;
    incrementDeposited?: boolean;
    incrementPausedDays?: boolean;
    nextOperationalStatus?: WalletOperationalStatus;
    allowWhenSuspended?: boolean;
    auditAction?: string;
    auditReason?: string;
    metadata?: Record<string, any>;
  }): { wallet: WalletRecord; transaction: WalletTransactionRecord; idempotentReplay: boolean } {
    assertSafeIntegerKobo(params.amountKobo, "amountKobo");
    if (!params.idempotencyKey || !params.idempotencyKey.trim()) {
      throw new WalletEngineError("IDEMPOTENCY_REQUIRED", "idempotencyKey is required.");
    }

    const allowedSet =
      params.expectedWalletType === "CARE" ? CARE_ALLOWED_TX_TYPES : ACADEMY_ALLOWED_TX_TYPES;
    if (!allowedSet.has(params.transactionType)) {
      throw new WalletEngineError(
        "WALLET_TYPE_MISMATCH",
        `Transaction type ${params.transactionType} is not permitted on ${params.expectedWalletType} wallets.`,
        400
      );
    }

    if (params.direction === "ZERO" && params.amountKobo !== 0) {
      throw new WalletEngineError("INVALID_AMOUNT", "ZERO direction requires amountKobo === 0.");
    }
    if (params.direction !== "ZERO" && params.amountKobo <= 0) {
      throw new WalletEngineError("INVALID_AMOUNT", "Credit or debit transactions must be > 0 kobo.");
    }

    const txRunner = this.db.transaction(() => {
      const existingTx = this.db
        .prepare("SELECT * FROM wallet_transactions WHERE idempotency_key = ? LIMIT 1")
        .get(params.idempotencyKey);
      if (existingTx) {
        const w = this.getWalletById(existingTx.wallet_id);
        return {
          wallet: w!,
          transaction: mapTransactionRow(existingTx),
          idempotentReplay: true,
        };
      }

      const walletRow = this.db
        .prepare("SELECT * FROM wallets WHERE wallet_id = ? LIMIT 1")
        .get(params.walletId);
      if (!walletRow) {
        throw new WalletEngineError("WALLET_NOT_FOUND", "Target wallet not found.", 404);
      }

      const wallet = mapWalletRow(walletRow);
      if (wallet.walletType !== params.expectedWalletType) {
        throw new WalletEngineError(
          "WALLET_TYPE_MISMATCH",
          `Cross-wallet operation rejected: wallet is ${wallet.walletType}, expected ${params.expectedWalletType}.`,
          400
        );
      }

      if (wallet.status === "SUSPENDED" && !params.allowWhenSuspended) {
        throw new WalletEngineError(
          "WALLET_SUSPENDED",
          "This wallet is currently suspended. Contact Super Admin support.",
          403
        );
      }

      const beforeKobo = wallet.availableBalanceKobo;
      let afterKobo = beforeKobo;

      if (params.direction === "CREDIT") {
        afterKobo = beforeKobo + params.amountKobo;
      } else if (params.direction === "DEBIT") {
        if (beforeKobo < params.amountKobo) {
          throw new WalletEngineError(
            "INSUFFICIENT_FUNDS",
            `Insufficient ${wallet.walletType === "CARE" ? "Care" : "Academy"} Wallet balance (${formatKoboAsNaira(beforeKobo)} available, ${formatKoboAsNaira(params.amountKobo)} required).`,
            402,
            {
              availableBalanceKobo: beforeKobo,
              requiredAmountKobo: params.amountKobo,
            }
          );
        }
        afterKobo = beforeKobo - params.amountKobo;
      }

      const nowIso = new Date().toISOString();
      const txId = `VTX-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
      const label = getTransactionPlainLabel(params.transactionType, wallet.walletType);

      const newTotalDeposited =
        wallet.totalDepositedKobo + (params.incrementDeposited ? params.amountKobo : 0);
      const newPausedDays = wallet.pausedDaysCount + (params.incrementPausedDays ? 1 : 0);
      const nextOpStatus: WalletOperationalStatus =
        params.nextOperationalStatus ||
        (afterKobo > 0 ? "FUNDED" : "UNDERFUNDED");
      const nextWalletStatus: WalletStatus =
        wallet.status === "SUSPENDED"
          ? "SUSPENDED"
          : afterKobo > 0
          ? "ACTIVE"
          : nextOpStatus === "UNDERFUNDED"
          ? "UNDERFUNDED"
          : "ACTIVE";

      this.db
        .prepare(`
          INSERT INTO wallet_transactions (
            transaction_id, wallet_id, owner_uid, wallet_type, transaction_type,
            amount_kobo, direction, balance_before_kobo, balance_after_kobo,
            reference_id, reference_type, shift_id, service_date, caregiver_ref, proof_status,
            description, label, metadata_json, created_by, created_by_role, created_at, idempotency_key
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          txId,
          wallet.walletId,
          wallet.ownerUid,
          wallet.walletType,
          params.transactionType,
          params.amountKobo,
          params.direction,
          beforeKobo,
          afterKobo,
          params.referenceId,
          params.referenceType,
          params.shiftId || null,
          params.serviceDate || null,
          params.caregiverRef || null,
          params.proofStatus || null,
          params.description.slice(0, 500),
          label,
          params.metadata ? JSON.stringify(params.metadata) : null,
          params.actorEmail || params.actorUid,
          params.actorRole,
          nowIso,
          params.idempotencyKey
        );

      this.db
        .prepare(`
          UPDATE wallets
          SET available_balance_kobo = ?,
              total_deposited_kobo = ?,
              paused_days_count = ?,
              status = ?,
              operational_status = ?,
              updated_at = ?
          WHERE wallet_id = ?
        `)
        .run(
          afterKobo,
          newTotalDeposited,
          newPausedDays,
          nextWalletStatus,
          nextOpStatus,
          nowIso,
          wallet.walletId
        );

      if (params.auditAction) {
        const auditId = `WAUD-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
        this.db
          .prepare(`
            INSERT INTO wallet_audit_logs (
              audit_id, wallet_id, owner_uid, actor_uid, actor_email, actor_role,
              action, reason, before_balance_kobo, after_balance_kobo, related_tx_id, metadata_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `)
          .run(
            auditId,
            wallet.walletId,
            wallet.ownerUid,
            params.actorUid,
            params.actorEmail,
            params.actorRole,
            params.auditAction,
            (params.auditReason || params.description).slice(0, 500),
            beforeKobo,
            afterKobo,
            txId,
            params.metadata ? JSON.stringify(params.metadata) : null,
            nowIso
          );
      }

      const updatedWallet = this.getWalletById(wallet.walletId)!;
      const insertedTx = this.getTransactionById(txId)!;
      return {
        wallet: updatedWallet,
        transaction: insertedTx,
        idempotentReplay: false,
      };
    });

    const result = txRunner();
    if (!result.idempotentReplay) {
      void this.mirrorDoc("wallets", result.wallet.walletId, result.wallet);
      void this.mirrorDoc(
        "walletTransactions",
        result.transaction.transactionId,
        result.transaction
      );
      if (params.auditAction) {
        const latestAudit = this.db
          .prepare("SELECT * FROM wallet_audit_logs WHERE related_tx_id = ? ORDER BY created_at DESC LIMIT 1")
          .get(result.transaction.transactionId);
        if (latestAudit) {
          void this.mirrorDoc("walletAuditLogs", latestAudit.audit_id, mapAuditRow(latestAudit));
        }
      }
    }
    return result;
  }

  /* ========================================================================
     1. PAYMENT INTENTS, WEBHOOKS & BANK TRANSFER QUEUE
     ======================================================================== */
  createPaymentIntent(params: {
    ownerUid: string;
    ownerRole: string;
    ownerName?: string;
    ownerEmail?: string;
    walletType: WalletType;
    amountKobo: number;
    gateway: PaymentGatewayKind;
    reference?: string;
  }) {
    assertSafeIntegerKobo(params.amountKobo, "amountKobo");
    if (params.amountKobo <= 0) {
      throw new WalletEngineError("INVALID_AMOUNT", "Top-up amount must be greater than ₦0.00.");
    }
    const wallet = this.getOrCreateWallet({
      ownerUid: params.ownerUid,
      walletType: params.walletType,
      ownerRole: params.ownerRole,
      ownerName: params.ownerName,
      ownerEmail: params.ownerEmail,
    });
    if (wallet.status === "SUSPENDED") {
      throw new WalletEngineError("WALLET_SUSPENDED", "Wallet is suspended and cannot receive top-ups.", 403);
    }

    const prefix = params.walletType === "CARE" ? "VACS-CWL" : "VACS-AWL";
    const reference =
      (params.reference && params.reference.trim()) ||
      `${prefix}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const intentId = `PINT-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const nowIso = new Date().toISOString();

    try {
      this.db
        .prepare(`
          INSERT INTO payment_intents (
            intent_id, reference, wallet_id, owner_uid, wallet_type, gateway, amount_kobo, currency, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'NGN', 'PENDING', ?)
        `)
        .run(
          intentId,
          reference,
          wallet.walletId,
          wallet.ownerUid,
          wallet.walletType,
          params.gateway,
          params.amountKobo,
          nowIso
        );
    } catch (err: any) {
      if (String(err?.message || "").includes("UNIQUE")) {
        throw new WalletEngineError("DUPLICATE_REFERENCE", "Payment reference already exists.", 409);
      }
      throw err;
    }

    const intent = this.db
      .prepare("SELECT * FROM payment_intents WHERE intent_id = ?")
      .get(intentId);
    void this.mirrorDoc("paymentIntents", intentId, intent);
    return { wallet, intent };
  }

  /**
   * Authoritative gateway confirmation (webhook or server-verified gateway API response).
   * Rejects invalid signature, wrong currency, insufficient amount, failed/pending status, or duplicate webhooks.
   */
  async processGatewayVerification(params: {
    provider: "PAYSTACK" | "FLUTTERWAVE";
    reference: string;
    eventId?: string;
    signatureValid: boolean;
    gatewayStatus: string;
    currency: string;
    verifiedAmountKobo: number;
    payloadHash?: string;
    rawResponse?: string;
  }) {
    const reference = String(params.reference || "").trim();
    if (!reference) {
      throw new WalletEngineError("MISSING_REFERENCE", "Payment reference is required.");
    }
    const eventId =
      String(params.eventId || `${params.provider}:${reference}:${params.gatewayStatus}`).trim();
    const nowIso = new Date().toISOString();
    const payloadHash =
      params.payloadHash ||
      crypto.createHash("sha256").update(`${eventId}:${reference}:${params.verifiedAmountKobo}`).digest("hex");

    if (!params.signatureValid) {
      this.db
        .prepare(`
          INSERT OR IGNORE INTO payment_webhook_events (
            event_id, provider, reference, signature_valid, payload_hash, status, processed_at, error_message
          ) VALUES (?, ?, ?, 0, ?, 'REJECTED_INVALID_SIGNATURE', ?, 'Invalid webhook signature')
        `)
        .run(`REJ-${Date.now()}-${eventId}`, params.provider, reference, payloadHash, nowIso);
      throw new WalletEngineError("INVALID_WEBHOOK_SIGNATURE", "Invalid payment webhook signature.", 401);
    }

    const existingEvent = this.db
      .prepare("SELECT * FROM payment_webhook_events WHERE event_id = ? AND status = 'CREDITED' LIMIT 1")
      .get(eventId);
    if (existingEvent) {
      const intentRow = this.db
        .prepare("SELECT * FROM payment_intents WHERE reference = ? LIMIT 1")
        .get(reference);
      const wallet = intentRow ? this.getWalletById(intentRow.wallet_id) : null;
      return {
        status: "DUPLICATE_IGNORED",
        duplicate: true,
        wallet,
      };
    }

    const intent = this.db
      .prepare("SELECT * FROM payment_intents WHERE reference = ? LIMIT 1")
      .get(reference);
    if (!intent) {
      throw new WalletEngineError("INTENT_NOT_FOUND", `No pending payment intent found for ${reference}.`, 404);
    }

    const normStatus = String(params.gatewayStatus || "").toLowerCase().trim();
    if (normStatus !== "success" && normStatus !== "successful" && normStatus !== "completed") {
      const mappedFail =
        normStatus === "pending" || normStatus === "processing" ? "PENDING" : "FAILED";
      if (mappedFail === "FAILED") {
        this.db
          .prepare("UPDATE payment_intents SET status = 'FAILED', gateway_response = ? WHERE reference = ? AND status = 'PENDING'")
          .run(String(params.rawResponse || normStatus).slice(0, 400), reference);
      }
      this.db
        .prepare(`
          INSERT OR IGNORE INTO payment_webhook_events (
            event_id, provider, reference, signature_valid, payload_hash, status, processed_at, error_message
          ) VALUES (?, ?, ?, 1, ?, ?, ?, ?)
        `)
        .run(
          eventId,
          params.provider,
          reference,
          payloadHash,
          mappedFail,
          nowIso,
          `Gateway returned non-success status: ${normStatus}`
        );
      throw new WalletEngineError(
        mappedFail === "PENDING" ? "PAYMENT_PENDING" : "PAYMENT_FAILED",
        `Payment ${reference} is ${mappedFail.toLowerCase()} and cannot credit wallet.`,
        402
      );
    }

    if (String(params.currency || "").toUpperCase() !== "NGN") {
      throw new WalletEngineError(
        "INVALID_CURRENCY",
        `Expected currency NGN, received ${params.currency || "UNKNOWN"}.`,
        400
      );
    }

    assertSafeIntegerKobo(params.verifiedAmountKobo, "verifiedAmountKobo");
    if (params.verifiedAmountKobo !== Number(intent.amount_kobo)) {
      throw new WalletEngineError(
        "AMOUNT_MISMATCH",
        `Verified payment amount (${formatKoboAsNaira(params.verifiedAmountKobo)}) does not match expected intent (${formatKoboAsNaira(Number(intent.amount_kobo))}).`,
        400
      );
    }

    const creditResult = this.executeAtomicLedgerMutation({
      walletId: intent.wallet_id,
      expectedWalletType: intent.wallet_type as WalletType,
      transactionType: "TOP_UP",
      amountKobo: params.verifiedAmountKobo,
      direction: "CREDIT",
      referenceId: reference,
      referenceType: `${params.provider}_TOP_UP`,
      description: `${intent.wallet_type === "CARE" ? "Care" : "Academy"} Wallet Top-Up via ${params.provider} (${reference})`,
      idempotencyKey: `GATEWAY-CREDIT-${reference}`,
      actorUid: intent.owner_uid,
      actorEmail: `${params.provider}_WEBHOOK`,
      actorRole: "SYSTEM",
      proofStatus: "GATEWAY_VERIFIED",
      incrementDeposited: true,
      nextOperationalStatus: "FUNDED",
      auditAction: "WALLET_TOP_UP_VERIFIED",
      auditReason: `Verified ${params.provider} top-up ${reference}`,
      metadata: {
        provider: params.provider,
        intentId: intent.intent_id,
        eventId,
      },
    });

    this.db
      .prepare("UPDATE payment_intents SET status = 'CONFIRMED', confirmed_at = ?, gateway_response = ? WHERE reference = ?")
      .run(nowIso, String(params.rawResponse || "success").slice(0, 400), reference);

    this.db
      .prepare(`
        INSERT OR REPLACE INTO payment_webhook_events (
          event_id, provider, reference, signature_valid, payload_hash, status, processed_at, error_message
        ) VALUES (?, ?, ?, 1, ?, 'CREDITED', ?, NULL)
      `)
      .run(eventId, params.provider, reference, payloadHash, nowIso);

    const updatedIntent = this.db
      .prepare("SELECT * FROM payment_intents WHERE reference = ?")
      .get(reference);
    if (updatedIntent) void this.mirrorDoc("paymentIntents", updatedIntent.intent_id, updatedIntent);

    await this.notifyEvent({
      userId: creditResult.wallet.ownerUid,
      type: "WALLET_TOP_UP_CONFIRMED",
      severity: "LOW",
      title: `${creditResult.wallet.walletType === "CARE" ? "Care" : "Academy"} Wallet Credited`,
      message: `${formatKoboAsNaira(params.verifiedAmountKobo)} top-up (${reference}) confirmed. New balance: ${formatKoboAsNaira(creditResult.wallet.availableBalanceKobo)}.`,
      email: creditResult.wallet.ownerEmail,
      recipientName: creditResult.wallet.ownerName,
      walletType: creditResult.wallet.walletType,
      relatedRef: reference,
    });

    return {
      status: creditResult.idempotentReplay ? "DUPLICATE_IGNORED" : "CREDITED",
      duplicate: creditResult.idempotentReplay,
      wallet: creditResult.wallet,
      transaction: creditResult.transaction,
    };
  }

  async submitBankTransferEvidence(params: {
    ownerUid: string;
    ownerRole: string;
    ownerName?: string;
    ownerEmail?: string;
    walletType: WalletType;
    reference: string;
    paymentDate: string;
    amountKobo: number;
    senderBank: string;
    senderAccountName: string;
    payerName: string;
    payerPhone?: string;
    payerEmail?: string;
    evidenceDataUrl: string;
    notes?: string;
  }): Promise<BankTransferReviewRecord> {
    assertSafeIntegerKobo(params.amountKobo, "amountKobo");
    if (params.amountKobo <= 0) {
      throw new WalletEngineError("INVALID_AMOUNT", "Transfer amount must be greater than ₦0.00.");
    }
    const ref = String(params.reference || "").trim();
    if (!ref) {
      throw new WalletEngineError("MISSING_REFERENCE", "Bank transfer reference is required.");
    }
    if (!params.evidenceDataUrl || (!params.evidenceDataUrl.startsWith("data:image/") && !params.evidenceDataUrl.startsWith("data:application/pdf") && !params.evidenceDataUrl.startsWith("https://"))) {
      throw new WalletEngineError("INVALID_EVIDENCE", "Valid supporting transfer receipt image or PDF evidence is required.");
    }

    const existing = this.db
      .prepare("SELECT review_id FROM bank_transfer_reviews WHERE reference = ? LIMIT 1")
      .get(ref);
    if (existing) {
      throw new WalletEngineError(
        "DUPLICATE_PAYMENT_REFERENCE",
        `A bank transfer submission already exists for reference ${ref}.`,
        409
      );
    }

    const wallet = this.getOrCreateWallet({
      ownerUid: params.ownerUid,
      walletType: params.walletType,
      ownerRole: params.ownerRole,
      ownerName: params.ownerName || params.payerName,
      ownerEmail: params.ownerEmail || params.payerEmail,
    });

    const reviewId = `BTR-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const nowIso = new Date().toISOString();

    this.db
      .prepare(`
        INSERT INTO bank_transfer_reviews (
          review_id, wallet_id, owner_uid, wallet_type, reference, payment_date, amount_kobo,
          sender_bank, sender_account_name, payer_name, payer_phone, payer_email,
          evidence_data_url, notes, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_REVIEW', ?)
      `)
      .run(
        reviewId,
        wallet.walletId,
        wallet.ownerUid,
        wallet.walletType,
        ref,
        String(params.paymentDate || nowIso.slice(0, 10)).slice(0, 64),
        params.amountKobo,
        String(params.senderBank || "").slice(0, 120),
        String(params.senderAccountName || "").slice(0, 120),
        String(params.payerName || "").slice(0, 120),
        String(params.payerPhone || "").slice(0, 40),
        String(params.payerEmail || "").slice(0, 160),
        params.evidenceDataUrl,
        String(params.notes || "").slice(0, 500),
        nowIso
      );

    const saved = mapBankReviewRow(
      this.db.prepare("SELECT * FROM bank_transfer_reviews WHERE review_id = ?").get(reviewId)
    );
    void this.mirrorDoc("bankTransferReviews", reviewId, saved);

    await this.notifyEvent({
      userId: wallet.ownerUid,
      targetRole: "SUPERADMIN",
      allowedRoles: ["SUPERADMIN"],
      type: "BANK_TRANSFER_PENDING_REVIEW",
      severity: "MEDIUM",
      title: "Bank Transfer Pending Verification",
      message: `${params.payerName || wallet.ownerName} submitted UBA bank transfer proof (${ref}) for ${formatKoboAsNaira(params.amountKobo)} (${wallet.walletType} Wallet).`,
      walletType: wallet.walletType,
      relatedRef: ref,
    });

    return saved;
  }

  listBankTransferReviews(params?: {
    status?: string;
    walletType?: WalletType;
    ownerUid?: string;
  }): BankTransferReviewRecord[] {
    const clauses: string[] = [];
    const args: any[] = [];
    if (params?.status) {
      clauses.push("status = ?");
      args.push(params.status);
    }
    if (params?.walletType) {
      clauses.push("wallet_type = ?");
      args.push(params.walletType);
    }
    if (params?.ownerUid) {
      clauses.push("owner_uid = ?");
      args.push(params.ownerUid);
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = this.db
      .prepare(`SELECT * FROM bank_transfer_reviews ${whereSql} ORDER BY created_at DESC LIMIT 300`)
      .all(...args);
    return rows.map(mapBankReviewRow);
  }

  async reviewBankTransfer(params: {
    reviewId: string;
    decision: "APPROVE" | "REJECT";
    actorUid: string;
    actorEmail: string;
    actorRole: string;
    reviewNote: string;
  }) {
    if (params.actorRole !== "SUPERADMIN") {
      throw new WalletEngineError("FORBIDDEN", "Only Super Admin can approve or reject wallet bank transfers.", 403);
    }
    const row = this.db
      .prepare("SELECT * FROM bank_transfer_reviews WHERE review_id = ? LIMIT 1")
      .get(params.reviewId);
    if (!row) {
      throw new WalletEngineError("REVIEW_NOT_FOUND", "Bank transfer review record not found.", 404);
    }
    const review = mapBankReviewRow(row);
    if (review.status !== "PENDING_REVIEW") {
      throw new WalletEngineError(
        "ALREADY_REVIEWED",
        `Bank transfer ${review.reference} was already ${review.status}.`,
        409
      );
    }
    if (!params.reviewNote || params.reviewNote.trim().length < 4) {
      throw new WalletEngineError("NOTE_REQUIRED", "A brief verification note is required.");
    }

    const nowIso = new Date().toISOString();

    if (params.decision === "REJECT") {
      this.db
        .prepare(`
          UPDATE bank_transfer_reviews
          SET status = 'REJECTED', reviewed_by = ?, reviewed_at = ?, review_note = ?
          WHERE review_id = ?
        `)
        .run(params.actorEmail, nowIso, params.reviewNote.trim().slice(0, 500), review.reviewId);

      const wallet = this.getWalletById(review.walletId)!;
      const auditId = `WAUD-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
      this.db
        .prepare(`
          INSERT INTO wallet_audit_logs (
            audit_id, wallet_id, owner_uid, actor_uid, actor_email, actor_role,
            action, reason, before_balance_kobo, after_balance_kobo, related_tx_id, metadata_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'BANK_TRANSFER_REJECTED', ?, ?, ?, NULL, ?, ?)
        `)
        .run(
          auditId,
          wallet.walletId,
          wallet.ownerUid,
          params.actorUid,
          params.actorEmail,
          params.actorRole,
          `Rejected transfer ${review.reference}: ${params.reviewNote.trim()}`,
          wallet.availableBalanceKobo,
          wallet.availableBalanceKobo,
          JSON.stringify({ reviewId: review.reviewId, reference: review.reference }),
          nowIso
        );

      const updated = mapBankReviewRow(
        this.db.prepare("SELECT * FROM bank_transfer_reviews WHERE review_id = ?").get(review.reviewId)
      );
      void this.mirrorDoc("bankTransferReviews", updated.reviewId, updated);

      await this.notifyEvent({
        userId: wallet.ownerUid,
        type: "BANK_TRANSFER_REJECTED",
        severity: "HIGH",
        title: "Bank Transfer Not Verified",
        message: `Your bank transfer (${review.reference}) was rejected: ${params.reviewNote.trim()}.`,
        email: review.payerEmail || wallet.ownerEmail,
        recipientName: review.payerName || wallet.ownerName,
        walletType: wallet.walletType,
        relatedRef: review.reference,
      });

      return { review: updated, wallet, transaction: null };
    }

    const creditResult = this.executeAtomicLedgerMutation({
      walletId: review.walletId,
      expectedWalletType: review.walletType,
      transactionType: "TOP_UP",
      amountKobo: review.amountKobo,
      direction: "CREDIT",
      referenceId: review.reference,
      referenceType: "BANK_TRANSFER_VERIFIED",
      description: `${review.walletType === "CARE" ? "Care" : "Academy"} Wallet Bank Transfer Verified (${review.reference})`,
      idempotencyKey: `BANK-APPROVE-${review.reviewId}`,
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      actorRole: params.actorRole,
      proofStatus: "BANK_VERIFIED",
      incrementDeposited: true,
      nextOperationalStatus: "FUNDED",
      auditAction: "BANK_TRANSFER_APPROVED",
      auditReason: `Verified transfer ${review.reference}: ${params.reviewNote.trim()}`,
      metadata: {
        reviewId: review.reviewId,
        senderBank: review.senderBank,
        senderAccountName: review.senderAccountName,
      },
    });

    this.db
      .prepare(`
        UPDATE bank_transfer_reviews
        SET status = 'APPROVED', reviewed_by = ?, reviewed_at = ?, review_note = ?, transaction_id = ?
        WHERE review_id = ?
      `)
      .run(
        params.actorEmail,
        nowIso,
        params.reviewNote.trim().slice(0, 500),
        creditResult.transaction.transactionId,
        review.reviewId
      );

    const updated = mapBankReviewRow(
      this.db.prepare("SELECT * FROM bank_transfer_reviews WHERE review_id = ?").get(review.reviewId)
    );
    void this.mirrorDoc("bankTransferReviews", updated.reviewId, updated);

    await this.notifyEvent({
      userId: creditResult.wallet.ownerUid,
      type: "WALLET_TOP_UP_CONFIRMED",
      severity: "LOW",
      title: "Bank Transfer Confirmed & Credited",
      message: `Your UBA transfer (${review.reference}) of ${formatKoboAsNaira(review.amountKobo)} has been verified and credited.`,
      email: review.payerEmail || creditResult.wallet.ownerEmail,
      recipientName: review.payerName || creditResult.wallet.ownerName,
      walletType: creditResult.wallet.walletType,
      relatedRef: review.reference,
    });

    return {
      review: updated,
      wallet: creditResult.wallet,
      transaction: creditResult.transaction,
    };
  }

  /* ========================================================================
     2. CAMERA CHALLENGE & VERIFIED CARE SHIFT DEDUCTIONS
     ======================================================================== */
  issueCameraProofChallenge(params: { shiftId: string; caregiverId: string }) {
    const shiftId = String(params.shiftId || "").trim();
    const caregiverId = String(params.caregiverId || "").trim();
    if (!shiftId || !caregiverId) {
      throw new WalletEngineError("INVALID_REQUEST", "shiftId and caregiverId are required.");
    }
    const challengeId = `CAM-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const nonce = crypto.randomBytes(16).toString("hex");
    const issuedAtMs = Date.now();
    const issuedAt = new Date(issuedAtMs).toISOString();
    const expiresAt = new Date(issuedAtMs + 30 * 60_000).toISOString();

    this.db
      .prepare(`
        INSERT INTO camera_proof_challenges (
          challenge_id, shift_id, caregiver_id, nonce, issued_at, expires_at
        ) VALUES (?, ?, ?, ?, ?, ?)
      `)
      .run(challengeId, shiftId, caregiverId, nonce, issuedAt, expiresAt);

    return { challengeId, nonce, shiftId, caregiverId, issuedAt, expiresAt };
  }

  validateAndConsumeCameraProof(params: {
    shiftId: string;
    caregiverId: string;
    captureMethod: string;
    photoDataUrl: string;
    challengeNonce?: string | null;
  }) {
    if (String(params.captureMethod || "").toUpperCase() !== "LIVE_CAMERA") {
      throw new WalletEngineError(
        "GALLERY_UPLOAD_BLOCKED",
        "Gallery or file uploads are strictly rejected. Live camera capture is required.",
        400
      );
    }
    const url = String(params.photoDataUrl || "").trim();
    if (!url || (!url.startsWith("data:image/") && !url.startsWith("https://"))) {
      throw new WalletEngineError(
        "MISSING_CAMERA_PROOF",
        "Valid live camera proof image is required.",
        400
      );
    }

    const nowIso = new Date().toISOString();
    const proofHash = crypto.createHash("sha256").update(url).digest("hex");

    if (params.challengeNonce) {
      const ch = this.db
        .prepare("SELECT * FROM camera_proof_challenges WHERE nonce = ? LIMIT 1")
        .get(params.challengeNonce);
      if (!ch) {
        throw new WalletEngineError("INVALID_CAMERA_CHALLENGE", "Server camera proof nonce not found.", 400);
      }
      if (ch.shift_id !== params.shiftId || ch.caregiver_id !== params.caregiverId) {
        throw new WalletEngineError(
          "INVALID_CAMERA_CHALLENGE",
          "Camera proof challenge does not match this shift and caregiver.",
          403
        );
      }
      if (ch.consumed_at) {
        throw new WalletEngineError("REPLAYED_CAMERA_CHALLENGE", "Camera proof nonce already consumed.", 409);
      }
      if (Date.parse(ch.expires_at) < Date.now()) {
        throw new WalletEngineError("EXPIRED_CAMERA_CHALLENGE", "Camera proof challenge expired. Capture a fresh photo.", 400);
      }
      this.db
        .prepare(
          "UPDATE camera_proof_challenges SET consumed_at = ?, proof_hash = ?, capture_method = 'LIVE_CAMERA' WHERE challenge_id = ?"
        )
        .run(nowIso, proofHash, ch.challenge_id);
    }

    return {
      verified: true,
      proofHash,
      verifiedAtIso: nowIso,
      captureMethod: "LIVE_CAMERA" as const,
    };
  }

  /**
   * Executes one atomic verified CARE shift deduction.
   * Never deducts unverified/scheduled-only/cancelled shifts, never performs partial deductions,
   * never cancels active care agreements on insufficient funds.
   */
  async processVerifiedShiftDeduction(params: {
    shiftId: string;
    clientId: string;
    ownerUid: string;
    ownerRole?: string;
    ownerName?: string;
    ownerEmail?: string;
    caregiverId: string;
    assignedCaregiverId: string;
    caregiverName?: string;
    serviceDate: string;
    shiftStatus: string;
    clockInTimeIso?: string | null;
    gpsStatus?: string | null;
    cameraProofUrl?: string | null;
    cameraCaptureMethod?: string | null;
    cameraProofChallengeNonce?: string | null;
    supervisorValidated: boolean;
    agreedShiftRateKobo?: number | null;
    serviceTier?: string | null;
    scheduledDurationMins?: number | null;
    rateCard?: RateCardConfig | null;
    actorUid: string;
    actorEmail: string;
    actorRole: string;
  }) {
    const shiftStatusUpper = String(params.shiftStatus || "").toUpperCase();
    if (shiftStatusUpper === "CANCELLED" || shiftStatusUpper === "PAUSED") {
      throw new WalletEngineError(
        "SHIFT_CANCELLED",
        `Shift ${params.shiftId} is ${shiftStatusUpper} and cannot generate a deduction.`,
        400
      );
    }
    if (!params.assignedCaregiverId || params.caregiverId !== params.assignedCaregiverId) {
      throw new WalletEngineError(
        "UNAUTHORIZED_CAREGIVER",
        "Only the caregiver authorised for this scheduled shift can fulfill verification.",
        403
      );
    }
    if (!params.clockInTimeIso) {
      throw new WalletEngineError(
        "CLOCK_IN_REQUIRED",
        "Caregiver GPS/time clock-in is required before shift deduction.",
        400
      );
    }
    if (String(params.gpsStatus || "").toUpperCase() === "GPS_DENIED_WITHOUT_EXCEPTION") {
      throw new WalletEngineError(
        "GPS_PERMISSION_REQUIRED",
        "Location verification failed without approved supervisor exception.",
        400
      );
    }

    const proof = this.validateAndConsumeCameraProof({
      shiftId: params.shiftId,
      caregiverId: params.caregiverId,
      captureMethod: String(params.cameraCaptureMethod || ""),
      photoDataUrl: String(params.cameraProofUrl || ""),
      challengeNonce: params.cameraProofChallengeNonce,
    });

    const policy = this.getActivePolicy();
    if (policy.requireSupervisorShiftValidation && !params.supervisorValidated) {
      throw new WalletEngineError(
        "AWAITING_SUPERVISOR_VALIDATION",
        "Shift requires RN/Supervisor fulfilment validation before Care Wallet deduction.",
        409
      );
    }

    const wallet = this.getOrCreateWallet({
      ownerUid: params.ownerUid,
      walletType: "CARE",
      ownerRole: params.ownerRole || "CLIENT",
      ownerName: params.ownerName,
      ownerEmail: params.ownerEmail,
    });

    if (wallet.status === "SUSPENDED") {
      throw new WalletEngineError("WALLET_SUSPENDED", "Care Wallet is suspended.", 403);
    }

    // Check idempotency early before insufficient funds check
    const idempotencyKey = `SHIFT-DEDUCT-${params.shiftId}`;
    const existingTx = this.db
      .prepare("SELECT * FROM wallet_transactions WHERE idempotency_key = ? LIMIT 1")
      .get(idempotencyKey);
    if (existingTx) {
      return {
        status: "DEDUCTED",
        duplicate: true,
        wallet: this.getWalletById(existingTx.wallet_id)!,
        transaction: mapTransactionRow(existingTx),
      };
    }

    const rateCalc = computeShiftDeductionKobo({
      agreedShiftRateKobo: params.agreedShiftRateKobo,
      serviceTier: params.serviceTier,
      scheduledDurationMins: params.scheduledDurationMins,
      rateCard: params.rateCard,
    });

    if (wallet.availableBalanceKobo < rateCalc.amountKobo) {
      const nowIso = new Date().toISOString();
      this.db
        .prepare("UPDATE wallets SET operational_status = 'UNDERFUNDED', status = 'UNDERFUNDED', updated_at = ? WHERE wallet_id = ?")
        .run(nowIso, wallet.walletId);
      const updatedWallet = this.getWalletById(wallet.walletId)!;
      void this.mirrorDoc("wallets", updatedWallet.walletId, updatedWallet);

      await this.notifyEvent({
        userId: updatedWallet.ownerUid,
        targetRole: "COORDINATOR",
        allowedRoles: ["SUPERADMIN", "COORDINATOR", "RN"],
        type: "CARE_WALLET_UNDERFUNDED",
        severity: "HIGH",
        title: "Care Wallet Low / Underfunded",
        message: `Verified shift ${params.shiftId} for ${updatedWallet.ownerName || params.clientId} requires wallet funding. Care agreement stays active while pending payment.`,
        email: updatedWallet.ownerEmail,
        recipientName: updatedWallet.ownerName,
        walletType: "CARE",
        relatedRef: params.shiftId,
      });

      throw new WalletEngineError(
        "UNDERFUNDED",
        `Insufficient Care Wallet balance (${formatKoboAsNaira(wallet.availableBalanceKobo)} available, ${formatKoboAsNaira(rateCalc.amountKobo)} required). Care agreement remains active; client and operations notified.`,
        402,
        {
          operationalStatus: "UNDERFUNDED",
          availableBalanceKobo: wallet.availableBalanceKobo,
          requiredAmountKobo: rateCalc.amountKobo,
        }
      );
    }

    const result = this.executeAtomicLedgerMutation({
      walletId: wallet.walletId,
      expectedWalletType: "CARE",
      transactionType: "SHIFT_DEDUCTION",
      amountKobo: rateCalc.amountKobo,
      direction: "DEBIT",
      referenceId: params.shiftId,
      referenceType: "VERIFIED_SHIFT",
      shiftId: params.shiftId,
      serviceDate: params.serviceDate,
      caregiverRef: `${params.caregiverName || params.caregiverId}`,
      proofStatus: "CAMERA_AND_SUPERVISOR_VERIFIED",
      description: `Verified ${rateCalc.tierId} shift (${Math.round(rateCalc.scheduledDurationMins / 60)}h) · ${rateCalc.formulaNote}`,
      idempotencyKey,
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      actorRole: params.actorRole,
      nextOperationalStatus:
        wallet.availableBalanceKobo - rateCalc.amountKobo > 0 ? "FUNDED" : "UNDERFUNDED",
      auditAction: "VERIFIED_SHIFT_DEDUCTION",
      auditReason: `Shift ${params.shiftId} deducted after GPS, live camera (${proof.proofHash.slice(0, 12)}), and supervisor validation`,
      metadata: {
        clientId: params.clientId,
        caregiverId: params.caregiverId,
        proofHash: proof.proofHash,
        formulaNote: rateCalc.formulaNote,
        scheduledDurationMins: rateCalc.scheduledDurationMins,
      },
    });

    await this.notifyEvent({
      userId: result.wallet.ownerUid,
      type: "SHIFT_DEDUCTION_RECORDED",
      severity: "LOW",
      title: "Verified Care Shift Deducted",
      message: `${formatKoboAsNaira(rateCalc.amountKobo)} deducted for verified care visit on ${params.serviceDate} (${params.shiftId}).`,
      email: result.wallet.ownerEmail,
      recipientName: result.wallet.ownerName,
      walletType: "CARE",
      relatedRef: params.shiftId,
    });

    return {
      status: "DEDUCTED",
      duplicate: result.idempotentReplay,
      wallet: result.wallet,
      transaction: result.transaction,
    };
  }

  /* ========================================================================
     3. TIMEZONE-AWARE CARE PAUSE ENGINE (Africa/Lagos)
     ======================================================================== */
  listCarePauses(ownerUid?: string): CarePauseRecord[] {
    const rows = ownerUid
      ? this.db
          .prepare("SELECT * FROM care_pauses WHERE owner_uid = ? ORDER BY processed_at DESC LIMIT 200")
          .all(ownerUid)
      : this.db.prepare("SELECT * FROM care_pauses ORDER BY processed_at DESC LIMIT 300").all();
    return rows.map(mapCarePauseRow);
  }

  async requestCarePause(params: {
    ownerUid: string;
    ownerRole: string;
    ownerName?: string;
    ownerEmail?: string;
    clientId: string;
    shiftId: string;
    shiftDate: string; // YYYY-MM-DD in Africa/Lagos
    shiftStartTimeHm?: string; // e.g. "08:00"
    scheduledStartIso?: string;
    reason?: string;
    actorUid: string;
    actorEmail: string;
    actorRole: string;
    serverNowMsOverride?: number; // Strictly for unit tests when explicitly called inside test harness
  }): Promise<{
    pause: CarePauseRecord;
    wallet: WalletRecord;
    transaction: WalletTransactionRecord;
  }> {
    const serverNowMs =
      typeof params.serverNowMsOverride === "number" && process.env.NODE_ENV === "test"
        ? params.serverNowMsOverride
        : Date.now();
    const requestedAtIso = new Date(serverNowMs).toISOString();

    const wallet = this.getOrCreateWallet({
      ownerUid: params.ownerUid,
      walletType: "CARE",
      ownerRole: params.ownerRole,
      ownerName: params.ownerName,
      ownerEmail: params.ownerEmail,
    });

    const existingPause = this.db
      .prepare(
        "SELECT * FROM care_pauses WHERE owner_uid = ? AND shift_id = ? AND shift_date = ? LIMIT 1"
      )
      .get(wallet.ownerUid, params.shiftId, params.shiftDate);
    if (existingPause) {
      const tx = existingPause.transaction_id
        ? this.getTransactionById(existingPause.transaction_id)
        : null;
      return {
        pause: mapCarePauseRow(existingPause),
        wallet,
        transaction: tx!,
      };
    }

    const policy = this.getActivePolicy();
    const decision = evaluateCarePausePolicy({
      policy,
      serverNowMs,
      shiftStartIso: params.scheduledStartIso,
      shiftDateKey: params.shiftDate,
      shiftStartTimeHm: params.shiftStartTimeHm || "08:00",
    });

    const scheduledStartAt =
      params.scheduledStartIso || `${params.shiftDate}T${params.shiftStartTimeHm || "08:00"}:00+01:00`;
    const pauseId = `PAUSE-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    let ledgerResult: { wallet: WalletRecord; transaction: WalletTransactionRecord; idempotentReplay: boolean };
    let pauseStatus: CarePauseRecord["status"];

    if (decision.qualifiesForZeroFee || decision.lateFeeKobo === 0) {
      pauseStatus = "PAUSED_ZERO_FEE";
      ledgerResult = this.executeAtomicLedgerMutation({
        walletId: wallet.walletId,
        expectedWalletType: "CARE",
        transactionType: "PAUSED_DAY",
        amountKobo: 0,
        direction: "ZERO",
        referenceId: pauseId,
        referenceType: "CARE_PAUSE",
        shiftId: params.shiftId,
        serviceDate: params.shiftDate,
        proofStatus: "PAUSED_ZERO_FEE",
        description: `${decision.decisionReason}${params.reason ? ` (${params.reason})` : ""}`,
        idempotencyKey: `CARE-PAUSE-${wallet.ownerUid}-${params.shiftId}-${params.shiftDate}`,
        actorUid: params.actorUid,
        actorEmail: params.actorEmail,
        actorRole: params.actorRole,
        incrementPausedDays: true,
        nextOperationalStatus: "PAUSED",
        auditAction: "CARE_PAUSED_ZERO_FEE",
        auditReason: decision.decisionReason,
        metadata: {
          pauseId,
          policyId: policy.policyId,
          hoursRemainingBeforeShift: decision.hoursRemainingBeforeShift,
        },
      });
    } else {
      if (wallet.availableBalanceKobo < decision.lateFeeKobo) {
        this.db
          .prepare("UPDATE wallets SET operational_status = 'UNDERFUNDED', status = 'UNDERFUNDED', updated_at = ? WHERE wallet_id = ?")
          .run(requestedAtIso, wallet.walletId);
        const w = this.getWalletById(wallet.walletId)!;
        void this.mirrorDoc("wallets", w.walletId, w);
        throw new WalletEngineError(
          "UNDERFUNDED_FOR_LATE_CANCEL",
          `Late cancellation fee of ${formatKoboAsNaira(decision.lateFeeKobo)} applies, but Care Wallet balance is ${formatKoboAsNaira(wallet.availableBalanceKobo)}.`,
          402,
          { lateFeeKobo: decision.lateFeeKobo, availableBalanceKobo: wallet.availableBalanceKobo }
        );
      }

      pauseStatus = "PAUSED_WITH_LATE_FEE";
      ledgerResult = this.executeAtomicLedgerMutation({
        walletId: wallet.walletId,
        expectedWalletType: "CARE",
        transactionType: "LATE_CANCEL_FEE",
        amountKobo: decision.lateFeeKobo,
        direction: "DEBIT",
        referenceId: pauseId,
        referenceType: "LATE_CANCELLATION",
        shiftId: params.shiftId,
        serviceDate: params.shiftDate,
        proofStatus: "LATE_PAUSE_FEE",
        description: `${decision.decisionReason}${params.reason ? ` (${params.reason})` : ""}`,
        idempotencyKey: `CARE-PAUSE-${wallet.ownerUid}-${params.shiftId}-${params.shiftDate}`,
        actorUid: params.actorUid,
        actorEmail: params.actorEmail,
        actorRole: params.actorRole,
        incrementPausedDays: true,
        nextOperationalStatus: "PAUSED",
        auditAction: "CARE_PAUSED_LATE_FEE",
        auditReason: decision.decisionReason,
        metadata: {
          pauseId,
          policyId: policy.policyId,
          hoursRemainingBeforeShift: decision.hoursRemainingBeforeShift,
        },
      });
    }

    const processedAt = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO care_pauses (
          pause_id, wallet_id, client_id, owner_uid, shift_id, shift_date, requested_at,
          scheduled_start_at, timezone, qualifies_for_zero_fee, late_fee_kobo, policy_id,
          status, decision_reason, transaction_id, processed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Africa/Lagos', ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        pauseId,
        wallet.walletId,
        params.clientId,
        wallet.ownerUid,
        params.shiftId,
        params.shiftDate,
        requestedAtIso,
        scheduledStartAt,
        decision.qualifiesForZeroFee ? 1 : 0,
        decision.lateFeeKobo,
        policy.policyId,
        pauseStatus,
        decision.decisionReason,
        ledgerResult.transaction.transactionId,
        processedAt
      );

    const pauseRecord = mapCarePauseRow(
      this.db.prepare("SELECT * FROM care_pauses WHERE pause_id = ?").get(pauseId)
    );
    void this.mirrorDoc("carePauses", pauseId, pauseRecord);

    await this.notifyEvent({
      userId: wallet.ownerUid,
      type: decision.qualifiesForZeroFee ? "CARE_PAUSE_ACCEPTED" : "LATE_CANCEL_FEE_APPLIED",
      severity: decision.qualifiesForZeroFee ? "LOW" : "MEDIUM",
      title: decision.qualifiesForZeroFee
        ? `Care Paused (${params.shiftDate}) — ₦0.00`
        : `Late Cancellation Fee Applied (${formatKoboAsNaira(decision.lateFeeKobo)})`,
      message: decision.decisionReason,
      email: wallet.ownerEmail,
      recipientName: wallet.ownerName,
      walletType: "CARE",
      relatedRef: pauseId,
    });

    return {
      pause: pauseRecord,
      wallet: ledgerResult.wallet,
      transaction: ledgerResult.transaction,
    };
  }

  /* ========================================================================
     4. ACADEMY WALLET BILLING & STAFF FEE WAIVER
     ======================================================================== */
  async processAcademyWalletCharge(params: {
    userId: string;
    ownerRole: string;
    ownerName?: string;
    ownerEmail?: string;
    isInternalStaff: boolean;
    itemType: "COURSE" | "TIER" | "EXAM_RETAKE" | "PRACTICAL_CARRYOVER";
    itemId: string;
    itemTitle: string;
    amountKobo: number;
    actorUid: string;
    actorEmail: string;
  }) {
    assertSafeIntegerKobo(params.amountKobo, "amountKobo");

    // Preserve fee-waived training record for verified internal VACS staff without charging Academy Wallet
    if (
      params.isInternalStaff &&
      (params.itemType === "COURSE" || params.itemType === "TIER")
    ) {
      return {
        staffExempt: true,
        amountKobo: 0,
        wallet: null,
        transaction: null,
        message: "Internal VACS staff training fee waived (₦0.00).",
      };
    }

    if (params.amountKobo <= 0) {
      throw new WalletEngineError("INVALID_AMOUNT", "Academy fee must be greater than ₦0.00.");
    }

    const wallet = this.getOrCreateWallet({
      ownerUid: params.userId,
      walletType: "ACADEMY",
      ownerRole: params.ownerRole,
      ownerName: params.ownerName,
      ownerEmail: params.ownerEmail,
    });

    // Prevent duplicate course/tier payments
    if (params.itemType === "COURSE" || params.itemType === "TIER") {
      const existingCharge = this.db
        .prepare(
          "SELECT * FROM academy_wallet_charges WHERE user_id = ? AND item_type = ? AND item_id = ? LIMIT 1"
        )
        .get(params.userId, params.itemType, params.itemId);
      if (existingCharge) {
        throw new WalletEngineError(
          "DUPLICATE_COURSE_PAYMENT",
          `${params.itemTitle || params.itemId} has already been paid for from your Academy Wallet.`,
          409
        );
      }
    }

    const txType: WalletTransactionType =
      params.itemType === "PRACTICAL_CARRYOVER"
        ? "PRACTICAL_CARRYOVER"
        : params.itemType === "EXAM_RETAKE"
        ? "EXAM_FEE"
        : "TUITION_PAYMENT";

    const idempotencyKey =
      params.itemType === "COURSE" || params.itemType === "TIER"
        ? `ACA-CHARGE-${params.userId}-${params.itemType}-${params.itemId}`
        : `ACA-CHARGE-${params.userId}-${params.itemType}-${params.itemId}-${crypto.randomBytes(3).toString("hex")}`;

    const result = this.executeAtomicLedgerMutation({
      walletId: wallet.walletId,
      expectedWalletType: "ACADEMY",
      transactionType: txType,
      amountKobo: params.amountKobo,
      direction: "DEBIT",
      referenceId: `${params.itemType}:${params.itemId}`,
      referenceType: `ACADEMY_${params.itemType}`,
      proofStatus: "ACADEMY_ENROLMENT_UNLOCKED",
      description: `${params.itemTitle} (${params.itemId})`,
      idempotencyKey,
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      actorRole: params.ownerRole,
      nextOperationalStatus:
        wallet.availableBalanceKobo - params.amountKobo > 0 ? "FUNDED" : "UNDERFUNDED",
      auditAction: `ACADEMY_${params.itemType}_PAID`,
      auditReason: `Academy Wallet debit for ${params.itemTitle}`,
      metadata: {
        itemType: params.itemType,
        itemId: params.itemId,
        itemTitle: params.itemTitle,
      },
    });

    const chargeId = `ACHG-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    this.db
      .prepare(`
        INSERT INTO academy_wallet_charges (
          charge_id, user_id, wallet_id, item_type, item_id, amount_kobo, transaction_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        chargeId,
        params.userId,
        wallet.walletId,
        params.itemType,
        params.itemId,
        params.amountKobo,
        result.transaction.transactionId,
        new Date().toISOString()
      );

    return {
      staffExempt: false,
      amountKobo: params.amountKobo,
      wallet: result.wallet,
      transaction: result.transaction,
      message: `${params.itemTitle} confirmed and unlocked via Academy Wallet.`,
    };
  }

  /* ========================================================================
     5. REFUNDS & SUPER ADMIN MANUAL CORRECTIONS
     ======================================================================== */
  async submitRefundRequest(params: {
    ownerUid: string;
    walletType: WalletType;
    sourceTransactionId: string;
    amountKobo: number;
    reason: string;
    bankDetails?: { bankName?: string; accountNumber?: string; accountName?: string };
  }): Promise<RefundRequestRecord> {
    assertSafeIntegerKobo(params.amountKobo, "amountKobo");
    if (params.amountKobo <= 0) {
      throw new WalletEngineError("INVALID_AMOUNT", "Refund amount must be positive.");
    }
    if (!params.reason || params.reason.trim().length < 8) {
      throw new WalletEngineError("REASON_REQUIRED", "Please explain the cancellation/refund reason (min 8 chars).");
    }

    const wallet = this.getWalletByOwner(params.ownerUid, params.walletType);
    if (!wallet) {
      throw new WalletEngineError("WALLET_NOT_FOUND", "No wallet found for refund.", 404);
    }

    const sourceTx = this.getTransactionById(params.sourceTransactionId);
    if (!sourceTx || sourceTx.walletId !== wallet.walletId) {
      throw new WalletEngineError("SOURCE_TX_NOT_FOUND", "Source transaction not found on this wallet.", 404);
    }
    if (sourceTx.direction !== "CREDIT" && sourceTx.transactionType !== "TOP_UP") {
      throw new WalletEngineError("INVALID_SOURCE_TX", "Refunds must reference an eligible credit/top-up transaction.");
    }
    if (params.amountKobo > sourceTx.amountKobo) {
      throw new WalletEngineError(
        "AMOUNT_EXCEEDS_SOURCE",
        `Refund cannot exceed original transaction (${formatKoboAsNaira(sourceTx.amountKobo)}).`
      );
    }
    if (params.amountKobo > wallet.availableBalanceKobo) {
      throw new WalletEngineError(
        "INSUFFICIENT_FUNDS",
        `Available balance (${formatKoboAsNaira(wallet.availableBalanceKobo)}) is lower than requested refund.`
      );
    }

    // Prevent duplicate refunds against the same source transaction
    const existingRefund = this.db
      .prepare(`
        SELECT * FROM refund_requests
        WHERE source_transaction_id = ?
          AND status IN ('PENDING_REVIEW', 'APPROVED_PAYOUT_PENDING', 'PAYOUT_VERIFIED', 'COMPLETED')
        LIMIT 1
      `)
      .get(params.sourceTransactionId);
    if (existingRefund) {
      throw new WalletEngineError(
        "DUPLICATE_REFUND_REQUEST",
        `A refund request (${existingRefund.status}) already exists for transaction ${params.sourceTransactionId}.`,
        409
      );
    }

    const refundId = `REF-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const nowIso = new Date().toISOString();

    this.db
      .prepare(`
        INSERT INTO refund_requests (
          refund_id, wallet_id, owner_uid, wallet_type, source_transaction_id,
          amount_kobo, reason, bank_details_json, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_REVIEW', ?, ?)
      `)
      .run(
        refundId,
        wallet.walletId,
        wallet.ownerUid,
        wallet.walletType,
        params.sourceTransactionId,
        params.amountKobo,
        params.reason.trim().slice(0, 500),
        params.bankDetails ? JSON.stringify(params.bankDetails) : null,
        nowIso,
        nowIso
      );

    const record = mapRefundRow(
      this.db.prepare("SELECT * FROM refund_requests WHERE refund_id = ?").get(refundId)
    );
    void this.mirrorDoc("refundRequests", refundId, record);

    await this.notifyEvent({
      userId: wallet.ownerUid,
      targetRole: "SUPERADMIN",
      allowedRoles: ["SUPERADMIN"],
      type: "REFUND_REQUEST_SUBMITTED",
      severity: "MEDIUM",
      title: "Refund Request Queued",
      message: `${wallet.ownerName || wallet.ownerUid} requested a ${formatKoboAsNaira(params.amountKobo)} refund (${refundId}).`,
      walletType: wallet.walletType,
      relatedRef: refundId,
    });

    return record;
  }

  listRefundRequests(params?: { status?: string; ownerUid?: string }): RefundRequestRecord[] {
    const clauses: string[] = [];
    const args: any[] = [];
    if (params?.status) {
      clauses.push("status = ?");
      args.push(params.status);
    }
    if (params?.ownerUid) {
      clauses.push("owner_uid = ?");
      args.push(params.ownerUid);
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = this.db
      .prepare(`SELECT * FROM refund_requests ${whereSql} ORDER BY created_at DESC LIMIT 300`)
      .all(...args);
    return rows.map(mapRefundRow);
  }

  async processRefundAction(params: {
    refundId: string;
    action: "APPROVE" | "VERIFY_SETTLEMENT" | "COMPLETE" | "REJECT" | "MARK_FAILED";
    actorUid: string;
    actorEmail: string;
    actorRole: string;
    rationale: string;
    externalSettlementRef?: string;
  }) {
    if (params.actorRole !== "SUPERADMIN") {
      throw new WalletEngineError("FORBIDDEN", "Only Super Admin can process wallet refunds.", 403);
    }
    if (!params.rationale || params.rationale.trim().length < 6) {
      throw new WalletEngineError("RATIONALE_REQUIRED", "A written refund decision rationale is required.");
    }

    const row = this.db
      .prepare("SELECT * FROM refund_requests WHERE refund_id = ? LIMIT 1")
      .get(params.refundId);
    if (!row) {
      throw new WalletEngineError("REFUND_NOT_FOUND", "Refund request not found.", 404);
    }
    const refund = mapRefundRow(row);
    const nowIso = new Date().toISOString();

    if (refund.status === "COMPLETED" || refund.status === "REJECTED") {
      throw new WalletEngineError(
        "REFUND_TERMINAL",
        `Refund ${refund.refundId} is already in terminal state ${refund.status}.`,
        409
      );
    }

    if (params.action === "REJECT") {
      this.db
        .prepare(`
          UPDATE refund_requests
          SET status = 'REJECTED', reviewed_by = ?, reviewed_at = ?, review_rationale = ?, updated_at = ?
          WHERE refund_id = ?
        `)
        .run(params.actorEmail, nowIso, params.rationale.trim(), nowIso, refund.refundId);
      const updated = mapRefundRow(
        this.db.prepare("SELECT * FROM refund_requests WHERE refund_id = ?").get(refund.refundId)
      );
      void this.mirrorDoc("refundRequests", updated.refundId, updated);
      return { refund: updated, wallet: this.getWalletById(refund.walletId), transaction: null };
    }

    if (params.action === "MARK_FAILED") {
      this.db
        .prepare(`
          UPDATE refund_requests
          SET status = 'FAILED', reviewed_by = ?, reviewed_at = ?, review_rationale = ?, updated_at = ?
          WHERE refund_id = ?
        `)
        .run(params.actorEmail, nowIso, params.rationale.trim(), nowIso, refund.refundId);
      const updated = mapRefundRow(
        this.db.prepare("SELECT * FROM refund_requests WHERE refund_id = ?").get(refund.refundId)
      );
      void this.mirrorDoc("refundRequests", updated.refundId, updated);

      await this.notifyEvent({
        userId: refund.ownerUid,
        type: "REFUND_FAILED",
        severity: "HIGH",
        title: "Refund Payout Failed",
        message: `Refund ${refund.refundId} payout could not settle externally (${params.rationale.trim()}). Balance remains unchanged.`,
        walletType: refund.walletType,
        relatedRef: refund.refundId,
      });

      return { refund: updated, wallet: this.getWalletById(refund.walletId), transaction: null };
    }

    if (params.action === "APPROVE") {
      if (refund.status !== "PENDING_REVIEW") {
        throw new WalletEngineError("INVALID_TRANSITION", "Only PENDING_REVIEW requests can be approved.");
      }
      this.db
        .prepare(`
          UPDATE refund_requests
          SET status = 'APPROVED_PAYOUT_PENDING', reviewed_by = ?, reviewed_at = ?, review_rationale = ?, updated_at = ?
          WHERE refund_id = ?
        `)
        .run(params.actorEmail, nowIso, params.rationale.trim(), nowIso, refund.refundId);
      const updated = mapRefundRow(
        this.db.prepare("SELECT * FROM refund_requests WHERE refund_id = ?").get(refund.refundId)
      );
      void this.mirrorDoc("refundRequests", updated.refundId, updated);

      await this.notifyEvent({
        userId: refund.ownerUid,
        type: "REFUND_APPROVED",
        severity: "LOW",
        title: "Refund Request Approved",
        message: `Your refund request (${refund.refundId}) for ${formatKoboAsNaira(refund.amountKobo)} has been approved and queued for settlement verification.`,
        walletType: refund.walletType,
        relatedRef: refund.refundId,
      });
      return { refund: updated, wallet: this.getWalletById(refund.walletId), transaction: null };
    }

    if (params.action === "VERIFY_SETTLEMENT") {
      if (!params.externalSettlementRef || params.externalSettlementRef.trim().length < 4) {
        throw new WalletEngineError(
          "SETTLEMENT_REF_REQUIRED",
          "External payout or source-bank settlement reference is required before completing a refund."
        );
      }
      this.db
        .prepare(`
          UPDATE refund_requests
          SET status = 'PAYOUT_VERIFIED', external_settlement_ref = ?, review_rationale = ?, updated_at = ?
          WHERE refund_id = ?
        `)
        .run(params.externalSettlementRef.trim(), params.rationale.trim(), nowIso, refund.refundId);
      const updated = mapRefundRow(
        this.db.prepare("SELECT * FROM refund_requests WHERE refund_id = ?").get(refund.refundId)
      );
      void this.mirrorDoc("refundRequests", updated.refundId, updated);
      return { refund: updated, wallet: this.getWalletById(refund.walletId), transaction: null };
    }

    // COMPLETE: Requires external settlement reference verified (either in this call or previously)
    const settlementRef = String(
      params.externalSettlementRef || refund.externalSettlementRef || ""
    ).trim();
    if (!settlementRef || (refund.status !== "PAYOUT_VERIFIED" && !params.externalSettlementRef)) {
      throw new WalletEngineError(
        "SETTLEMENT_VERIFICATION_REQUIRED",
        "Verify the external bank or gateway payout settlement reference before marking refund COMPLETED."
      );
    }

    const wallet = this.getWalletById(refund.walletId)!;
    const txRes = this.executeAtomicLedgerMutation({
      walletId: wallet.walletId,
      expectedWalletType: wallet.walletType,
      transactionType: "REFUND",
      amountKobo: refund.amountKobo,
      direction: "DEBIT",
      referenceId: settlementRef,
      referenceType: "CONTRACTUAL_REFUND",
      proofStatus: "SETTLEMENT_VERIFIED",
      description: `Refund Processed (${refund.refundId} · Settlement: ${settlementRef}): ${params.rationale.trim()}`,
      idempotencyKey: `REFUND-COMPLETE-${refund.refundId}`,
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      actorRole: params.actorRole,
      auditAction: "REFUND_COMPLETED",
      auditReason: params.rationale.trim(),
      metadata: {
        refundId: refund.refundId,
        sourceTransactionId: refund.sourceTransactionId,
        externalSettlementRef: settlementRef,
      },
    });

    this.db
      .prepare(`
        UPDATE refund_requests
        SET status = 'COMPLETED',
            external_settlement_ref = ?,
            transaction_id = ?,
            reviewed_by = COALESCE(reviewed_by, ?),
            reviewed_at = COALESCE(reviewed_at, ?),
            review_rationale = ?,
            updated_at = ?
        WHERE refund_id = ?
      `)
      .run(
        settlementRef,
        txRes.transaction.transactionId,
        params.actorEmail,
        nowIso,
        params.rationale.trim(),
        nowIso,
        refund.refundId
      );

    const updated = mapRefundRow(
      this.db.prepare("SELECT * FROM refund_requests WHERE refund_id = ?").get(refund.refundId)
    );
    void this.mirrorDoc("refundRequests", updated.refundId, updated);

    await this.notifyEvent({
      userId: wallet.ownerUid,
      type: "REFUND_COMPLETED",
      severity: "LOW",
      title: "Refund Processed",
      message: `Your refund (${refund.refundId}) of ${formatKoboAsNaira(refund.amountKobo)} has been settled (${settlementRef}).`,
      email: wallet.ownerEmail,
      recipientName: wallet.ownerName,
      walletType: wallet.walletType,
      relatedRef: settlementRef,
    });

    return { refund: updated, wallet: txRes.wallet, transaction: txRes.transaction };
  }

  /**
   * Super Admin exclusive manual adjustment or transaction reversal.
   * Requires mandatory written reason, preserves immutable ledger, records before/after kobo snapshots.
   */
  executeManualAdjustment(params: {
    walletId: string;
    adjustmentKind: "CREDIT" | "DEBIT" | "REVERSAL" | "DISPUTE_CORRECTION";
    direction?: "CREDIT" | "DEBIT";
    amountKobo: number;
    reason: string;
    relatedTransactionId?: string;
    idempotencyKey?: string;
    actorUid: string;
    actorEmail: string;
    actorRole: string;
  }) {
    if (params.actorRole !== "SUPERADMIN") {
      throw new WalletEngineError("FORBIDDEN", "Only Super Admin can execute manual wallet adjustments.", 403);
    }
    if (!params.reason || params.reason.trim().length < 8) {
      throw new WalletEngineError(
        "MANDATORY_REASON_REQUIRED",
        "A detailed written rationale (minimum 8 characters) is mandatory for every manual adjustment."
      );
    }
    const wallet = this.getWalletById(params.walletId);
    if (!wallet) {
      throw new WalletEngineError("WALLET_NOT_FOUND", "Wallet not found.", 404);
    }

    let amountKobo = params.amountKobo;
    let direction: "CREDIT" | "DEBIT" =
      params.adjustmentKind === "CREDIT"
        ? "CREDIT"
        : params.adjustmentKind === "DEBIT"
        ? "DEBIT"
        : params.direction || "CREDIT";
    let txType: WalletTransactionType =
      params.adjustmentKind === "REVERSAL" ? "REVERSAL" : "ADJUSTMENT";

    if (params.adjustmentKind === "REVERSAL") {
      if (!params.relatedTransactionId) {
        throw new WalletEngineError("RELATED_TX_REQUIRED", "Select the original transaction to reverse.");
      }
      const orig = this.getTransactionById(params.relatedTransactionId);
      if (!orig || orig.walletId !== wallet.walletId) {
        throw new WalletEngineError("RELATED_TX_NOT_FOUND", "Original transaction not found on this wallet.", 404);
      }
      if (orig.direction === "ZERO") {
        throw new WalletEngineError("CANNOT_REVERSE_ZERO_TX", "Zero-value paused entries do not carry a financial reversal.");
      }
      const alreadyReversed = this.db
        .prepare("SELECT transaction_id FROM wallet_transactions WHERE reference_id = ? AND transaction_type = 'REVERSAL' LIMIT 1")
        .get(orig.transactionId);
      if (alreadyReversed) {
        throw new WalletEngineError("DUPLICATE_REVERSAL", `Transaction ${orig.transactionId} has already been reversed.`, 409);
      }
      amountKobo = orig.amountKobo;
      direction = orig.direction === "DEBIT" ? "CREDIT" : "DEBIT";
    }

    assertSafeIntegerKobo(amountKobo, "amountKobo");
    if (amountKobo <= 0) {
      throw new WalletEngineError("INVALID_AMOUNT", "Adjustment amount must be greater than ₦0.00.");
    }

    const idem =
      params.idempotencyKey ||
      (params.adjustmentKind === "REVERSAL"
        ? `REV-${params.relatedTransactionId}`
        : `ADJ-${wallet.walletId}-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`);

    return this.executeAtomicLedgerMutation({
      walletId: wallet.walletId,
      expectedWalletType: wallet.walletType,
      transactionType: txType,
      amountKobo,
      direction,
      referenceId: params.relatedTransactionId || `MANUAL-${Date.now()}`,
      referenceType: params.adjustmentKind,
      proofStatus: "SUPERADMIN_AUTHORIZED",
      description: `${params.adjustmentKind.replace(/_/g, " ")}: ${params.reason.trim()}`,
      idempotencyKey: idem,
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      actorRole: params.actorRole,
      allowWhenSuspended: true,
      auditAction: `SUPERADMIN_${params.adjustmentKind}`,
      auditReason: params.reason.trim(),
      metadata: {
        adjustmentKind: params.adjustmentKind,
        relatedTransactionId: params.relatedTransactionId || null,
      },
    });
  }

  setWalletStatus(params: {
    walletId: string;
    status: WalletStatus;
    reason: string;
    actorUid: string;
    actorEmail: string;
    actorRole: string;
  }): WalletRecord {
    if (params.actorRole !== "SUPERADMIN") {
      throw new WalletEngineError("FORBIDDEN", "Only Super Admin can suspend or activate wallets.", 403);
    }
    if (!params.reason || params.reason.trim().length < 5) {
      throw new WalletEngineError("REASON_REQUIRED", "A written reason is required to change wallet status.");
    }
    const wallet = this.getWalletById(params.walletId);
    if (!wallet) {
      throw new WalletEngineError("WALLET_NOT_FOUND", "Wallet not found.", 404);
    }
    const nowIso = new Date().toISOString();
    const auditId = `WAUD-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    this.db.transaction(() => {
      this.db
        .prepare("UPDATE wallets SET status = ?, updated_at = ? WHERE wallet_id = ?")
        .run(params.status, nowIso, wallet.walletId);
      this.db
        .prepare(`
          INSERT INTO wallet_audit_logs (
            audit_id, wallet_id, owner_uid, actor_uid, actor_email, actor_role,
            action, reason, before_balance_kobo, after_balance_kobo, related_tx_id, metadata_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'WALLET_STATUS_CHANGED', ?, ?, ?, NULL, ?, ?)
        `)
        .run(
          auditId,
          wallet.walletId,
          wallet.ownerUid,
          params.actorUid,
          params.actorEmail,
          params.actorRole,
          `Status changed ${wallet.status} -> ${params.status}: ${params.reason.trim()}`,
          wallet.availableBalanceKobo,
          wallet.availableBalanceKobo,
          JSON.stringify({ previousStatus: wallet.status, nextStatus: params.status }),
          nowIso
        );
    })();

    const updated = this.getWalletById(wallet.walletId)!;
    void this.mirrorDoc("wallets", updated.walletId, updated);
    return updated;
  }

  /* ========================================================================
     6. READ-ONLY OPERATIONAL STATUS FOR COORDINATOR / RN + RECONCILIATION
     ======================================================================== */
  /**
   * Returns STRICTLY read-only status indicators only (FUNDED | UNDERFUNDED | PAUSED).
   * Zero Naira amounts, zero kobo fields, zero transaction history, zero receipts.
   */
  listOperationalStatusesForOps(): WalletOperationalStatusDTO[] {
    const careWallets = this.listWallets("CARE");
    return careWallets.map((w) => ({
      clientId: w.ownerUid,
      beneficiaryId: w.ownerUid,
      clientName: w.ownerName || "Care Client",
      operationalStatus: w.operationalStatus,
    }));
  }

  listAuditLogs(limit = 200): WalletAuditLogRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM wallet_audit_logs ORDER BY created_at DESC LIMIT ?")
      .all(Math.min(500, Math.max(1, limit)));
    return rows.map(mapAuditRow);
  }

  /**
   * Compares every wallet's stored balance with its immutable ledger sum.
   * Flags discrepancies explicitly without silently mutating balances.
   */
  reconcileAllWallets(): {
    checkedAt: string;
    totalWallets: number;
    matchedCount: number;
    discrepancyCount: number;
    discrepancies: LedgerReconciliationResult[];
    results: LedgerReconciliationResult[];
  } {
    const wallets = this.listWallets();
    const results: LedgerReconciliationResult[] = [];
    for (const wallet of wallets) {
      const txs = this.listTransactions({ walletId: wallet.walletId, limit: 5000 });
      results.push(reconcileWalletWithLedger(wallet, txs));
    }
    const discrepancies = results.filter((r) => !r.matches);
    return {
      checkedAt: new Date().toISOString(),
      totalWallets: wallets.length,
      matchedCount: results.length - discrepancies.length,
      discrepancyCount: discrepancies.length,
      discrepancies,
      results,
    };
  }

  getSuperAdminOverviewMetrics() {
    const careWallets = this.listWallets("CARE");
    const academyWallets = this.listWallets("ACADEMY");
    const allTx = this.listTransactions({ limit: 5000 });
    const pendingRefunds = this.listRefundRequests().filter((r) =>
      ["PENDING_REVIEW", "APPROVED_PAYOUT_PENDING", "PAYOUT_VERIFIED"].includes(r.status)
    );
    const pendingTransfers = this.listBankTransferReviews({ status: "PENDING_REVIEW" });

    const sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0);

    return {
      care: {
        walletCount: careWallets.length,
        totalAvailableKobo: sum(careWallets.map((w) => w.availableBalanceKobo)),
        totalReservedKobo: sum(careWallets.map((w) => w.reservedBalanceKobo)),
        totalTopUpsKobo: sum(
          allTx
            .filter((t) => t.walletType === "CARE" && t.transactionType === "TOP_UP")
            .map((t) => t.amountKobo)
        ),
        totalVerifiedDeductionsKobo: sum(
          allTx
            .filter((t) => t.walletType === "CARE" && t.transactionType === "SHIFT_DEDUCTION")
            .map((t) => t.amountKobo)
        ),
        outstandingRefundsKobo: sum(
          pendingRefunds
            .filter((r) => r.walletType === "CARE")
            .map((r) => r.amountKobo)
        ),
        outstandingRefundsCount: pendingRefunds.filter((r) => r.walletType === "CARE").length,
      },
      academy: {
        walletCount: academyWallets.length,
        totalAvailableKobo: sum(academyWallets.map((w) => w.availableBalanceKobo)),
        totalTopUpsKobo: sum(
          allTx
            .filter((t) => t.walletType === "ACADEMY" && t.transactionType === "TOP_UP")
            .map((t) => t.amountKobo)
        ),
        totalTuitionPaymentsKobo: sum(
          allTx
            .filter((t) => t.walletType === "ACADEMY" && t.transactionType === "TUITION_PAYMENT")
            .map((t) => t.amountKobo)
        ),
        totalExamFeesKobo: sum(
          allTx
            .filter((t) => t.walletType === "ACADEMY" && t.transactionType === "EXAM_FEE")
            .map((t) => t.amountKobo)
        ),
        totalPracticalCarryoversKobo: sum(
          allTx
            .filter((t) => t.walletType === "ACADEMY" && t.transactionType === "PRACTICAL_CARRYOVER")
            .map((t) => t.amountKobo)
        ),
      },
      queues: {
        pendingBankTransfers: pendingTransfers.length,
        pendingRefunds: pendingRefunds.length,
      },
    };
  }
}
