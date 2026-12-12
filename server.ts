import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { fileURLToPath } from "url";
import Database from "better-sqlite3";
import dotenv from "dotenv";
import gdAdmin from "firebase-admin";
import { generateSecret, generateURI, verifySync } from "otplib";
import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";
import {
  ACADEMY_TIERS,
  COOLDOWN_HOURS,
  COOLDOWN_MS,
  EXAM_RETAKE_PENALTY_NGN,
  EXPRESS_GRACE_HOURS,
  EXPRESS_MISSED_WINDOW_PENALTY_NGN,
  FULL_PROGRAM_TUITION_NGN,
  TIERED_ACADEMY_COURSES,
  TIERED_ACADEMY_QUESTIONS,
  UserCertificationRecord,
  deriveHighestCertifiedLevel,
  evaluateShiftRankEligibility,
  evaluateTierSubjects,
  formatCooldownRemaining,
  getFullProgramBalanceNgn,
  getTierAccessEvaluation,
  normalizeAcademyUserType,
  normalizeToAcademyRank,
  resolveEffectiveLearnerPacing,
  type AcademyPacingMode,
  type AcademyPenaltyType,
  type AcademyTierId,
  type AcademyTierNumber,
  type AcademyUserType,
  type LearnerStudyPace,
  type MintedAcademyCertificate,
} from "./src/lib/academyTieredCurriculum";
import {
  STUDY_LIBRARY_UNITS,
  formatWaitDurationDaysHours,
  sanitizeStudyLibraryForClient,
} from "./src/lib/academyStudyLibrary";
import { COORDINATOR_COMPETENCY_QUESTIONS } from "./src/lib/coordinatorOperationsGuide";
import { getRankDefinition, normalizeRateCardConfig } from "./src/lib/vacsTypes";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize Firebase Admin securely for zero-cost custom authentication rules
if (gdAdmin.apps.length === 0) {
  gdAdmin.initializeApp({
    projectId: process.env.VITE_FIREBASE_PROJECT_ID || "gen-lang-client-0959347471",
  });
}
const adminDb = gdAdmin.firestore();
adminDb.settings({ databaseId: "ai-studio-4142ffa6-982f-46d4-8130-026b33c3d4e2" });

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Initialize DB with resilience against corruption
  let db: any;
  try {
    db = new Database("vacs.db");
    db.pragma("journal_mode = WAL");
  } catch (err) {
    console.warn("[Database] Detected corrupt database, archiving and re-initializing:", err);
    try {
      const ts = Date.now();
      ["vacs.db", "vacs.db-wal", "vacs.db-shm"].forEach((file) => {
        if (fs.existsSync(file)) {
          fs.renameSync(file, `${file}.corrupt.${ts}`);
        }
      });
    } catch (e) {
      console.error("[Database] Failed to archive corrupted files:", e);
    }
    db = new Database("vacs.db");
    db.pragma("journal_mode = WAL");
  }

  // Create Tables
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE,
      password TEXT,
      role TEXT, -- 'ADMIN', 'RN', 'CAREGIVER', 'CLIENT'
      full_name TEXT,
      phone TEXT,
      address TEXT,
      tier TEXT, -- 'PCA', 'HCA', 'SCA_I', 'SCA_II'
      status TEXT, -- 'PENDING', 'ACTIVE', 'INACTIVE'
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS clients (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      onboarding_status TEXT, -- 'DISCOVERY', 'ASSESSMENT', 'INSPECTION', 'ACTIVE'
      billing_tier INTEGER, -- 1, 2, 3, 4
      wallet_balance REAL DEFAULT 0,
      is_hospitalized BOOLEAN DEFAULT 0,
      lga TEXT,
      FOREIGN KEY(user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS assessments (
      id TEXT PRIMARY KEY,
      client_id TEXT,
      data TEXT, -- JSON assessment details
      inspection_date DATETIME,
      status TEXT, -- 'PENDING', 'COMPLETED'
      FOREIGN KEY(client_id) REFERENCES clients(id)
    );

    CREATE TABLE IF NOT EXISTS certificates (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      title TEXT,
      tier INTEGER,
      is_global BOOLEAN DEFAULT 0,
      is_downloadable BOOLEAN DEFAULT 0,
      unlocked_at DATETIME,
      FOREIGN KEY(user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS shifts (
      id TEXT PRIMARY KEY,
      client_id TEXT,
      caregiver_id TEXT,
      start_time DATETIME,
      end_time DATETIME,
      status TEXT, -- 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'
      tier_requirement INTEGER,
      lga TEXT,
      check_in_time DATETIME,
      check_out_time DATETIME,
      check_in_gps TEXT,
      check_out_gps TEXT,
      FOREIGN KEY(client_id) REFERENCES clients(id),
      FOREIGN KEY(caregiver_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS daily_care_logs (
      id TEXT PRIMARY KEY,
      shift_id TEXT,
      caregiver_id TEXT,
      client_id TEXT,
      vitals TEXT, -- JSON { bp, hr, temp, o2, blood_sugar, pain }
      activities TEXT, -- JSON Array of activity IDs
      notes TEXT,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(shift_id) REFERENCES shifts(id)
    );

    CREATE TABLE IF NOT EXISTS clinical_alerts (
      id TEXT PRIMARY KEY,
      client_id TEXT,
      log_id TEXT,
      severity TEXT, -- 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'
      message TEXT,
      status TEXT, -- 'UNREAD', 'ACKNOWLEDGED', 'RESOLVED'
      acknowledged_by TEXT,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(client_id) REFERENCES clients(id)
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      client_id TEXT,
      amount REAL,
      status TEXT, -- 'PENDING', 'PAID', 'GRACE_PERIOD', 'OVERDUE_SUSPENDED', 'VOIDED'
      period_start DATETIME,
      period_end DATETIME,
      items TEXT, -- JSON breakdown or description
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS payouts (
      id TEXT PRIMARY KEY,
      caregiver_id TEXT NOT NULL,
      caregiver_name TEXT NOT NULL,
      amount REAL NOT NULL,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING',
      branch_id TEXT DEFAULT 'owerri',
      reference TEXT,
      approved_by TEXT,
      completed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS client_agreements (
      id TEXT PRIMARY KEY,
      client_id TEXT,
      enrollment_id TEXT,
      client_name TEXT NOT NULL,
      client_phone TEXT,
      service_address TEXT,
      service_tier TEXT DEFAULT 'TIER_5',
      agreement_type TEXT NOT NULL,
      effective_date TEXT,
      guarantor_name TEXT,
      guarantor_phone TEXT,
      guarantor_relationship TEXT,
      secondary_contact_name TEXT,
      secondary_contact_phone TEXT,
      personal_nurse_name TEXT,
      personal_nurse_phone TEXT,
      dietician_name TEXT,
      preferred_hospital TEXT,
      hospital_phone TEXT,
      spare_key_protocol TEXT,
      checklist_json TEXT,
      client_signed INTEGER DEFAULT 0,
      client_signed_at TEXT,
      guarantor_signed INTEGER DEFAULT 0,
      guarantor_signed_at TEXT,
      super_admin_signed INTEGER DEFAULT 0,
      super_admin_signed_by TEXT,
      super_admin_signed_at TEXT,
      status TEXT NOT NULL DEFAULT 'DRAFT',
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cms_content (
      key TEXT PRIMARY KEY,
      value TEXT -- JSON content
    );

    CREATE TABLE IF NOT EXISTS assets (
      id TEXT PRIMARY KEY,
      name TEXT,
      total_count INTEGER,
      assigned_to TEXT, -- user_id if specific
      condition TEXT,
      status TEXT -- 'AVAILABLE', 'ASSIGNED', 'DAMAGED'
    );

    CREATE TABLE IF NOT EXISTS training_modules (
      id TEXT PRIMARY KEY,
      title TEXT,
      description TEXT,
      tier_required INTEGER,
      content TEXT, -- JSON lessons/quizzes
      prerequisite_id TEXT
    );

    CREATE TABLE IF NOT EXISTS user_training_progress (
      user_id TEXT,
      module_id TEXT,
      status TEXT, -- 'STARTED', 'COMPLETED'
      score INTEGER,
      PRIMARY KEY(user_id, module_id)
    );

    CREATE TABLE IF NOT EXISTS client_shift_locks (
      client_id TEXT PRIMARY KEY,
      client_name TEXT NOT NULL,
      active_staff_id TEXT NOT NULL,
      active_staff_name TEXT NOT NULL,
      active_staff_rank TEXT NOT NULL,
      shift_id TEXT NOT NULL,
      clock_in_time_iso TEXT NOT NULL,
      clock_in_time_wat TEXT NOT NULL,
      sign_out_time_iso TEXT,
      sign_out_time_wat TEXT,
      handover_submitted INTEGER DEFAULT 0,
      handover_id TEXT,
      shift_status TEXT NOT NULL, -- 'ACTIVE' | 'HANDOVER_PENDING' | 'COMPLETED'
      force_released_by TEXT,
      force_release_reason TEXT,
      admin_hold INTEGER DEFAULT 0,
      admin_hold_reason TEXT,
      updated_at_iso TEXT NOT NULL,
      updated_at_wat TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shift_lock_audits (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL,
      client_name TEXT NOT NULL,
      action TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      reason TEXT,
      timestamp_iso TEXT NOT NULL,
      timestamp_wat TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_flags (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS applications (
      id TEXT PRIMARY KEY,
      applicant_uid TEXT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      state_lga TEXT,
      requested_rank TEXT NOT NULL,
      role TEXT NOT NULL,
      dispatched_by TEXT,
      branch_id TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING_REVIEW',
      guarantor_status TEXT NOT NULL DEFAULT 'PENDING',
      kyc_status TEXT NOT NULL DEFAULT 'PENDING',
      payload_json TEXT NOT NULL,
      reviewed_by TEXT,
      reviewed_at_iso TEXT,
      created_at_iso TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS client_enrollments (
      id TEXT PRIMARY KEY,
      client_name TEXT NOT NULL,
      client_age TEXT,
      client_gender TEXT,
      address TEXT NOT NULL,
      landmark TEXT,
      state_lga TEXT,
      branch_id TEXT NOT NULL,
      dispatched_by TEXT,
      contact_name TEXT NOT NULL,
      contact_relationship TEXT,
      phone TEXT NOT NULL,
      whatsapp_or_email TEXT,
      preferred_schedule TEXT NOT NULL,
      start_date TEXT,
      requested_activities_json TEXT NOT NULL,
      home_notes TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING_REVIEW',
      assessment_status TEXT NOT NULL DEFAULT 'PENDING_CARE_ASSESSMENT',
      recommended_tier TEXT,
      rn_assessment_note TEXT,
      rn_reviewed_by TEXT,
      rn_reviewed_at_iso TEXT,
      approved_client_id TEXT,
      assigned_caregiver_id TEXT,
      assigned_caregiver_name TEXT,
      reviewed_by TEXT,
      reviewed_at_iso TEXT,
      payload_json TEXT NOT NULL,
      created_at_iso TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payroll_shifts (
      id TEXT PRIMARY KEY,
      caregiver_id TEXT NOT NULL,
      caregiver_name TEXT NOT NULL,
      rank_label TEXT NOT NULL,
      rank_code TEXT NOT NULL,
      branch_id TEXT NOT NULL DEFAULT 'owerri',
      client_id TEXT NOT NULL,
      client_name TEXT NOT NULL,
      service_tier TEXT NOT NULL,
      shift_category TEXT NOT NULL,
      shift_date TEXT NOT NULL,
      verification_status TEXT NOT NULL DEFAULT 'PENDING_REVIEW',
      payout_batch_id TEXT,
      payload_json TEXT NOT NULL,
      updated_at_iso TEXT NOT NULL
    );
  `);
  try {
    db.exec("ALTER TABLE client_shift_locks ADD COLUMN admin_hold INTEGER DEFAULT 0");
    db.exec("ALTER TABLE client_shift_locks ADD COLUMN admin_hold_reason TEXT");
  } catch {
    // columns already exist
  }

  const enrollmentMigrations = [
    "ALTER TABLE client_enrollments ADD COLUMN service_tier TEXT DEFAULT 'TIER_2'",
    "ALTER TABLE client_enrollments ADD COLUMN preferred_rank TEXT DEFAULT 'HCA'",
    "ALTER TABLE client_enrollments ADD COLUMN pre_activation_status TEXT DEFAULT 'PENDING_PRE_ACTIVATION'",
    "ALTER TABLE client_enrollments ADD COLUMN subsistence_option TEXT DEFAULT 'HOUSEHOLD_MEALS'",
    "ALTER TABLE client_enrollments ADD COLUMN episode_block TEXT DEFAULT 'STANDBY_ONLY'",
    "ALTER TABLE client_enrollments ADD COLUMN move_in_date TEXT",
    "ALTER TABLE client_enrollments ADD COLUMN estimated_quote_ngn REAL DEFAULT 0",
    "ALTER TABLE client_enrollments ADD COLUMN advance_payment_status TEXT DEFAULT 'UNPAID'",
    "ALTER TABLE client_enrollments ADD COLUMN rotation_cycle_days INTEGER DEFAULT 7",
    "ALTER TABLE client_enrollments ADD COLUMN pre_activation_checklist_json TEXT",
  ];
  for (const sql of enrollmentMigrations) {
    try {
      db.exec(sql);
    } catch {
      // column already exists
    }
  }

  // Idempotent migration: HCA I -> PCA, HCA II -> HCA across persisted SQLite rows
  try {
    db.exec(`
      UPDATE client_enrollments SET preferred_rank = 'PCA' WHERE preferred_rank IN ('HCA_I', 'HCA1', 'HCA I');
      UPDATE client_enrollments SET preferred_rank = 'HCA' WHERE preferred_rank IN ('HCA_II', 'HCA2', 'HCA II');
      UPDATE applications SET requested_rank = 'PCA' WHERE requested_rank IN ('HCA_I', 'HCA1', 'HCA I');
      UPDATE applications SET requested_rank = 'HCA' WHERE requested_rank IN ('HCA_II', 'HCA2', 'HCA II');
      UPDATE users SET tier = 'PCA' WHERE tier IN ('HCA_I', 'HCA1', 'HCA I');
      UPDATE users SET tier = 'HCA' WHERE tier IN ('HCA_II', 'HCA2', 'HCA II');
      UPDATE payroll_shifts SET rank_label = 'PCA', rank_code = 'PCA' WHERE rank_code IN ('HCA_I', 'HCA1') OR rank_label = 'HCA I';
      UPDATE payroll_shifts SET rank_label = 'HCA', rank_code = 'HCA' WHERE rank_code IN ('HCA_II', 'HCA2') OR rank_label = 'HCA II';
    `);
  } catch {
    // tables may not exist yet on fresh init
  }

  const invoiceMigrations = [
    "ALTER TABLE invoices ADD COLUMN invoice_number TEXT",
    "ALTER TABLE invoices ADD COLUMN client_record_id TEXT",
    "ALTER TABLE invoices ADD COLUMN client_name TEXT",
    "ALTER TABLE invoices ADD COLUMN client_phone TEXT",
    "ALTER TABLE invoices ADD COLUMN service_location TEXT",
    "ALTER TABLE invoices ADD COLUMN service_package TEXT",
    "ALTER TABLE invoices ADD COLUMN billing_category TEXT DEFAULT 'STANDBY_RETAINER'",
    "ALTER TABLE invoices ADD COLUMN due_date TEXT",
    "ALTER TABLE invoices ADD COLUMN due_timing_note TEXT",
    "ALTER TABLE invoices ADD COLUMN guarantor_name TEXT",
    "ALTER TABLE invoices ADD COLUMN guarantor_phone TEXT",
    "ALTER TABLE invoices ADD COLUMN guarantor_relationship TEXT",
    "ALTER TABLE invoices ADD COLUMN secondary_contact_name TEXT",
    "ALTER TABLE invoices ADD COLUMN secondary_contact_phone TEXT",
    "ALTER TABLE invoices ADD COLUMN secondary_contact_relationship TEXT",
    "ALTER TABLE invoices ADD COLUMN subtotal REAL DEFAULT 0",
    "ALTER TABLE invoices ADD COLUMN vat_amount REAL DEFAULT 0",
    "ALTER TABLE invoices ADD COLUMN original_amount REAL DEFAULT 0",
    "ALTER TABLE invoices ADD COLUMN late_surcharge_pct REAL DEFAULT 5",
    "ALTER TABLE invoices ADD COLUMN late_surcharge_amount REAL DEFAULT 0",
    "ALTER TABLE invoices ADD COLUMN grace_period_granted INTEGER DEFAULT 0",
    "ALTER TABLE invoices ADD COLUMN grace_period_days INTEGER DEFAULT 0",
    "ALTER TABLE invoices ADD COLUMN grace_period_until_iso TEXT",
    "ALTER TABLE invoices ADD COLUMN grace_period_granted_by TEXT",
    "ALTER TABLE invoices ADD COLUMN grace_period_reason TEXT",
    "ALTER TABLE invoices ADD COLUMN written_credit_exception INTEGER DEFAULT 0",
    "ALTER TABLE invoices ADD COLUMN written_credit_exception_by TEXT",
    "ALTER TABLE invoices ADD COLUMN written_credit_exception_note TEXT",
    "ALTER TABLE invoices ADD COLUMN errand_allowance_paused INTEGER DEFAULT 0",
    "ALTER TABLE invoices ADD COLUMN safe_handover_notified_at TEXT",
    "ALTER TABLE invoices ADD COLUMN safe_handover_contacts_json TEXT",
    "ALTER TABLE invoices ADD COLUMN suspension_notice TEXT",
    "ALTER TABLE invoices ADD COLUMN suspended_at TEXT",
    "ALTER TABLE invoices ADD COLUMN recovery_stage TEXT DEFAULT 'NONE'",
    "ALTER TABLE invoices ADD COLUMN recovery_started_at TEXT",
    "ALTER TABLE invoices ADD COLUMN payment_reference TEXT",
    "ALTER TABLE invoices ADD COLUMN remittance_bank_name TEXT",
    "ALTER TABLE invoices ADD COLUMN remittance_account_name TEXT",
    "ALTER TABLE invoices ADD COLUMN remittance_account_number TEXT",
    "ALTER TABLE invoices ADD COLUMN branch_id TEXT DEFAULT 'owerri'",
    "ALTER TABLE invoices ADD COLUMN void_requested INTEGER DEFAULT 0",
    "ALTER TABLE invoices ADD COLUMN void_reason TEXT",
    "ALTER TABLE invoices ADD COLUMN paid_at TEXT",
    "ALTER TABLE invoices ADD COLUMN paid_by TEXT",
    "ALTER TABLE invoices ADD COLUMN authorized_by TEXT",
    "ALTER TABLE invoices ADD COLUMN notes TEXT",
    "ALTER TABLE invoices ADD COLUMN payload_json TEXT",
  ];
  for (const sql of invoiceMigrations) {
    try {
      db.exec(sql);
    } catch {
      // column already exists
    }
  }

  const formatServerWatTime = (epochMs: number, includeSeconds = true): string => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Africa/Lagos",
      hour: "2-digit",
      minute: "2-digit",
      second: includeSeconds ? "2-digit" : undefined,
      hour12: true,
    }).formatToParts(new Date(epochMs));
    const getP = (t: string) => parts.find((p) => p.type === t)?.value || "";
    const hh = getP("hour").padStart(2, "0");
    const mm = getP("minute").padStart(2, "0");
    const ss = getP("second").padStart(2, "0");
    const period = (getP("dayPeriod") || "AM").toUpperCase();
    return includeSeconds
      ? `${hh}:${mm}:${ss} ${period} WAT`
      : `${hh}:${mm} ${period} WAT`;
  };

  const formatServerWatDateTime = (epochMs: number): string => {
    const dateStr = new Intl.DateTimeFormat("en-NG", {
      timeZone: "Africa/Lagos",
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(new Date(epochMs));
    return `${dateStr}, ${formatServerWatTime(epochMs, true)}`;
  };

  const mapLockRow = (row: any) =>
    row
      ? {
          clientId: row.client_id,
          clientName: row.client_name,
          activeStaffId: row.active_staff_id,
          activeStaffName: row.active_staff_name,
          activeStaffRank: row.active_staff_rank,
          shiftId: row.shift_id,
          clockInTimeIso: row.clock_in_time_iso,
          clockInTimeWAT: row.clock_in_time_wat,
          signOutTimeIso: row.sign_out_time_iso || null,
          signOutTimeWAT: row.sign_out_time_wat || null,
          handoverSubmitted: Boolean(row.handover_submitted),
          handoverId: row.handover_id || null,
          shiftStatus: row.shift_status,
          adminHold: Boolean(row.admin_hold),
          adminHoldReason: row.admin_hold_reason || null,
          forceReleasedBy: row.force_released_by || null,
          forceReleaseReason: row.force_release_reason || null,
          updatedAtIso: row.updated_at_iso,
          updatedAtWat: row.updated_at_wat,
        }
      : null;

  const mapAuditRow = (row: any) => ({
    id: row.id,
    clientId: row.client_id,
    clientName: row.client_name,
    action: row.action,
    actorId: row.actor_id,
    actorName: row.actor_name,
    actorRole: row.actor_role,
    reason: row.reason || undefined,
    timestampIso: row.timestamp_iso,
    timestampWat: row.timestamp_wat,
  });

  const seedDemoActiveLockIfNeeded = (force = false) => {
    const flag = db
      .prepare("SELECT value FROM app_flags WHERE key = 'demo_lock_seeded_v1'")
      .get() as { value: string } | undefined;
    if (flag && !force) return;

    const existing = db
      .prepare("SELECT * FROM client_shift_locks WHERE client_id = ?")
      .get("VAC-CL-112");
    if (existing && !force) {
      db.prepare("INSERT OR REPLACE INTO app_flags (key, value) VALUES (?, ?)")
        .run("demo_lock_seeded_v1", "1");
      return;
    }

    const nowMs = Date.now();
    // Caregiver A clocked in 7h 56m ago so timer is actively running near shift completion
    const clockInMs = nowMs - (7 * 60 + 56) * 60 * 1000;
    const clockInIso = new Date(clockInMs).toISOString();
    const clockInWat = formatServerWatTime(clockInMs, false);
    const nowIso = new Date(nowMs).toISOString();
    const nowWat = formatServerWatTime(nowMs, false);
    const lagos = new Date(nowMs + 3600_000);
    const dateKey = `${lagos.getUTCFullYear()}-${String(lagos.getUTCMonth() + 1).padStart(2, "0")}-${String(lagos.getUTCDate()).padStart(2, "0")}`;

    db.prepare(`
      INSERT OR REPLACE INTO client_shift_locks (
        client_id, client_name, active_staff_id, active_staff_name, active_staff_rank,
        shift_id, clock_in_time_iso, clock_in_time_wat, sign_out_time_iso, sign_out_time_wat,
        handover_submitted, handover_id, shift_status, force_released_by, force_release_reason,
        updated_at_iso, updated_at_wat
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, 0, NULL, 'ACTIVE', NULL, NULL, ?, ?)
    `).run(
      "VAC-CL-112",
      "Mrs. Adaeze Adebayo",
      "caregiver-a-amaka",
      "Amaka Okafor",
      "Senior Care Assistant (SCA)",
      `SHIFT-OWR-${dateKey}-01`,
      clockInIso,
      clockInWat,
      nowIso,
      nowWat
    );

    db.prepare(`
      INSERT OR REPLACE INTO shift_lock_audits (
        id, client_id, client_name, action, actor_id, actor_name, actor_role, reason, timestamp_iso, timestamp_wat
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      `LOCK-AUD-SEED-01`,
      "VAC-CL-112",
      "Mrs. Adaeze Adebayo",
      "CLOCK_IN_LOCK_ACQUIRED",
      "caregiver-a-amaka",
      "Amaka Okafor",
      "CAREGIVER",
      "Caregiver A active visit lock initialized for Mrs. Adaeze Adebayo.",
      clockInIso,
      clockInWat
    );

    db.prepare("INSERT OR REPLACE INTO app_flags (key, value) VALUES (?, ?)")
      .run("demo_lock_seeded_v1", "1");
  };

  seedDemoActiveLockIfNeeded(false);

  app.use(
    express.json({
      verify: (req: any, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );

  db.exec(`
    CREATE TABLE IF NOT EXISTS webhook_events (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      event_type TEXT NOT NULL,
      reference TEXT,
      status TEXT NOT NULL,
      payload_json TEXT,
      received_at_iso TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS manual_payment_proofs (
      id TEXT PRIMARY KEY,
      reference TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT,
      payer_id TEXT,
      payer_name TEXT NOT NULL,
      payer_phone TEXT,
      payer_email TEXT,
      amount_ngn REAL NOT NULL,
      sender_bank_name TEXT,
      sender_account_name TEXT,
      proof_image_data TEXT,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING_REVIEW',
      verified_by TEXT,
      verified_at_iso TEXT,
      rejection_reason TEXT,
      created_at_iso TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_referrals_profile (
      uid TEXT PRIMARY KEY,
      email TEXT,
      role TEXT NOT NULL DEFAULT 'CAREGIVER',
      user_type TEXT NOT NULL DEFAULT 'PUBLIC',
      full_name TEXT,
      phone TEXT,
      address TEXT,
      bank_name TEXT,
      account_number TEXT,
      account_name TEXT,
      referral_handle TEXT UNIQUE NOT NULL,
      previous_handles_json TEXT NOT NULL DEFAULT '[]',
      handle_customized INTEGER NOT NULL DEFAULT 0,
      referred_by_uid TEXT,
      referred_by_handle TEXT,
      reward_mode TEXT NOT NULL DEFAULT 'CASH',
      referral_wallet_balance_ngn REAL NOT NULL DEFAULT 0,
      referral_invoice_credit_balance_ngn REAL NOT NULL DEFAULT 0,
      total_clicks INTEGER NOT NULL DEFAULT 0,
      first_purchase_discount_used INTEGER NOT NULL DEFAULT 0,
      created_at_iso TEXT NOT NULL,
      updated_at_iso TEXT NOT NULL
    );
  `);

  const existingRefCols = db.prepare("PRAGMA table_info(referrals)").all() as Array<{ name: string }>;
  if (existingRefCols.length > 0 && !existingRefCols.some((c) => c.name === "referrer_uid")) {
    db.exec("DROP TABLE referrals;");
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS referrals (
      id TEXT PRIMARY KEY,
      referrer_uid TEXT NOT NULL,
      referrer_handle TEXT NOT NULL,
      referee_uid TEXT NOT NULL,
      referee_name TEXT,
      referee_masked_name TEXT,
      referee_email TEXT,
      referee_phone TEXT,
      referee_address TEXT,
      handle_used TEXT NOT NULL,
      program_type TEXT NOT NULL,
      service_tier TEXT,
      reward_mode TEXT NOT NULL DEFAULT 'CASH',
      cycles_paid INTEGER NOT NULL DEFAULT 0,
      max_cycles INTEGER NOT NULL DEFAULT 1,
      total_earned_ngn REAL NOT NULL DEFAULT 0,
      last_invoice_amount_ngn REAL NOT NULL DEFAULT 0,
      discount_applied_ngn REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'PENDING_PAYMENT',
      fraud_flag_reason TEXT,
      settled_refs_json TEXT NOT NULL DEFAULT '[]',
      created_at_iso TEXT NOT NULL,
      updated_at_iso TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS referral_payouts (
      id TEXT PRIMARY KEY,
      user_uid TEXT NOT NULL,
      user_name TEXT,
      user_email TEXT,
      amount_ngn REAL NOT NULL,
      bank_name TEXT NOT NULL,
      account_number TEXT NOT NULL,
      account_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'REQUESTED',
      admin_note TEXT,
      bank_reference TEXT,
      processed_by_uid TEXT,
      processed_at_iso TEXT,
      created_at_iso TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS referral_audit_logs (
      id TEXT PRIMARY KEY,
      actor_uid TEXT,
      actor_role TEXT,
      action TEXT NOT NULL,
      target_id TEXT,
      details TEXT NOT NULL,
      created_at_iso TEXT NOT NULL
    );
  `);

  const verifyWebhookSignature = (
    rawBuf: Buffer,
    paystackSig: string,
    customSig: string
  ): { verified: boolean; configured: boolean; provider: string } => {
    const paystackSecret = String(process.env.PAYSTACK_SECRET_KEY || "").trim();
    const customSecret = String(process.env.WEBHOOK_SECRET || "").trim();
    const configured = Boolean(paystackSecret || customSecret);

    const safeHexEq = (aHex: string, bHex: string) => {
      const cleanA = aHex.trim().toLowerCase();
      const cleanB = bHex.trim().toLowerCase().replace(/^sha256=/, "");
      if (!cleanA || !cleanB || cleanA.length !== cleanB.length) return false;
      const bufA = Buffer.from(cleanA, "utf8");
      const bufB = Buffer.from(cleanB, "utf8");
      return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
    };

    if (paystackSecret && paystackSig) {
      const expected = crypto.createHmac("sha512", paystackSecret).update(rawBuf).digest("hex");
      if (safeHexEq(expected, paystackSig)) {
        return { verified: true, configured, provider: "PAYSTACK" };
      }
    }

    if (customSecret && customSig) {
      const expected = crypto.createHmac("sha256", customSecret).update(rawBuf).digest("hex");
      if (safeHexEq(expected, customSig)) {
        return { verified: true, configured, provider: "CUSTOM_HMAC" };
      }
    }

    return { verified: false, configured, provider: "UNKNOWN" };
  };

  const applyTuitionPaymentToCertAndSync = async (
    userId: string,
    tuitionRow: any,
    nowIso: string
  ) => {
    const cert = getOrCreateCertRecord(userId);
    const rowPaymentType = String(tuitionRow.payment_type || "LEVEL").toUpperCase();
    const rowTierId = String(tuitionRow.tier_id || "");

    if (rowPaymentType === "FULL_PROGRAM" || rowTierId === "FULL_PROGRAM") {
      cert.paidLevels = [1, 2, 3, 4];
      cert.fullTuitionPaid = true;
      if (!cert.unlockedTiers.includes("TIER_1")) cert.unlockedTiers.push("TIER_1");
      if (tuitionRow.study_pace === "EXPRESS_TWO_DAY" || tuitionRow.study_pace === "STANDARD_FOUR_MONTH") {
        cert.studyPace = tuitionRow.study_pace;
      }
    } else if (rowPaymentType === "PENALTY" || rowTierId === "PENALTY") {
      const paidAmt = Math.max(0, Number(tuitionRow.amount_ngn || cert.pendingPenaltyNgn || 0));
      cert.totalPenaltiesPaidNgn = Number(cert.totalPenaltiesPaidNgn || 0) + paidAmt;
      if (cert.penaltyTierId && cert.cooldowns?.[cert.penaltyTierId]) {
        delete cert.cooldowns[cert.penaltyTierId];
      }
      if (cert.penaltyType === "EXPRESS_LATE_WINDOW" && cert.subjectProgress) {
        for (const key of Object.keys(cert.subjectProgress)) {
          const prog = cert.subjectProgress[key];
          if (prog && !prog.completedAtIso && prog.startedAtIso) {
            prog.startedAtIso = nowIso;
          }
        }
      }
      cert.pendingPenaltyNgn = 0;
      cert.penaltyType = null;
      cert.penaltyTierId = null;
      cert.penaltyReason = null;
    } else {
      const levelNumber = Number(tuitionRow.level_number) as AcademyTierNumber;
      const tierId = rowTierId as AcademyTierId;
      if ([1, 2, 3, 4].includes(levelNumber) && !cert.paidLevels.includes(levelNumber)) {
        cert.paidLevels.push(levelNumber);
      }
      if (tierId && !cert.unlockedTiers.includes(tierId)) {
        cert.unlockedTiers.push(tierId);
      }
      if (tuitionRow.study_pace === "EXPRESS_TWO_DAY" || tuitionRow.study_pace === "STANDARD_FOUR_MONTH") {
        cert.studyPace = tuitionRow.study_pace;
      }
    }

    saveCertRecord(cert);

    // Settle Academy Referral Reward if applicable (strictly public paid students only)
    try {
      await settleAcademyReferralReward(
        userId,
        Number(tuitionRow.amount_ngn || 0),
        String(tuitionRow.reference || ""),
        nowIso,
        cert.userType
      );
    } catch {
      // Non-fatal
    }

    // Best-effort Firestore sync if Admin credentials permit
    try {
      await adminDb.collection("user_certifications").doc(userId).set(
        {
          userId: cert.userId,
          paidLevels: cert.paidLevels,
          fullTuitionPaid: Boolean(cert.fullTuitionPaid),
          studyPace: cert.studyPace || "STANDARD_FOUR_MONTH",
          unlockedTiers: cert.unlockedTiers,
          pendingPenaltyNgn: cert.pendingPenaltyNgn || 0,
          totalPenaltiesPaidNgn: cert.totalPenaltiesPaidNgn || 0,
          subjectProgress: cert.subjectProgress || {},
          updatedAtIso: nowIso,
        },
        { merge: true }
      );
    } catch {
      // Non-fatal on environments without Firestore Admin IAM
    }

    return cert;
  };

  // =========================================================================
  // VACS REFERRAL & AFFILIATE ENGINE HELPERS
  // =========================================================================
  const REFERRAL_RESERVED_HANDLES = new Set([
    "admin",
    "superadmin",
    "coordinator",
    "nurse",
    "rn",
    "vacs",
    "academy",
    "login",
    "register",
    "book",
    "care",
    "support",
    "billing",
  ]);
  const REFERRAL_HANDLE_REGEX = /^[a-z0-9-]{3,20}$/;
  const HOME_CARE_COMMISSION_RATES: Record<string, number> = {
    TIER_1: 0.05,
    TIER_2: 0.05,
    TIER_3: 0.07,
    TIER_4: 0.07,
    TIER_5: 0.1,
  };
  const CLIENT_INVOICE_CREDITS_NGN: Record<string, number> = {
    TIER_1: 5000,
    TIER_2: 8000,
    TIER_3: 12000,
    TIER_4: 15000,
    TIER_5: 25000,
  };

  const normHandle = (raw: string) =>
    String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/^@+/, "");

  const normPhoneDigits = (raw: string) => {
    const digits = String(raw || "").replace(/\D/g, "");
    return digits.length > 10 ? digits.slice(-10) : digits;
  };

  const normText = (raw: string) =>
    String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");

  const maskNamePrivacy = (fullName: string) => {
    const clean = String(fullName || "").trim();
    if (!clean) return "VACS Member";
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 12);
    return `${parts[0]} ${parts[parts.length - 1].charAt(0).toUpperCase()}.`;
  };

  const writeReferralAuditLog = (
    actorUid: string,
    actorRole: string,
    action: string,
    targetId: string,
    details: string
  ) => {
    const id = `REFAUD-${Date.now()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    db.prepare(`
      INSERT INTO referral_audit_logs (id, actor_uid, actor_role, action, target_id, details, created_at_iso)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, actorUid, actorRole, action, targetId, details, new Date().toISOString());
  };

  const isHandleTaken = (candidate: string, excludeUid?: string): boolean => {
    const clean = normHandle(candidate);
    if (!clean) return true;
    const direct = db
      .prepare("SELECT uid FROM user_referrals_profile WHERE lower(referral_handle) = ?")
      .get(clean) as any;
    if (direct && direct.uid !== excludeUid) return true;

    const allProfiles = db
      .prepare("SELECT uid, previous_handles_json FROM user_referrals_profile")
      .all() as any[];
    for (const p of allProfiles) {
      if (p.uid === excludeUid) continue;
      try {
        const prev = JSON.parse(p.previous_handles_json || "[]");
        if (Array.isArray(prev) && prev.some((h) => normHandle(h) === clean)) {
          return true;
        }
      } catch {
        // ignore parse error
      }
    }
    return false;
  };

  const lookupProfileByHandle = (rawHandle: string): any | null => {
    const clean = normHandle(rawHandle);
    if (!clean) return null;
    const direct = db
      .prepare("SELECT * FROM user_referrals_profile WHERE lower(referral_handle) = ?")
      .get(clean) as any;
    if (direct) return direct;

    const allProfiles = db.prepare("SELECT * FROM user_referrals_profile").all() as any[];
    for (const p of allProfiles) {
      try {
        const prev = JSON.parse(p.previous_handles_json || "[]");
        if (Array.isArray(prev) && prev.some((h) => normHandle(h) === clean)) {
          return p;
        }
      } catch {
        // ignore
      }
    }
    return null;
  };

  const generateUniqueFallbackHandle = (role: string): string => {
    const r = String(role || "").toUpperCase();
    const roleTag =
      r === "CLIENT"
        ? "cl"
        : r === "ACADEMY_STUDENT"
          ? "st"
          : r === "RN"
            ? "rn"
            : r === "ADMIN"
              ? "ad"
              : "cg";
    for (let i = 0; i < 40; i++) {
      const digits = String(Math.floor(1000 + Math.random() * 9000));
      const candidate = `vacs-${roleTag}-${digits}`;
      if (!isHandleTaken(candidate)) return candidate;
    }
    return `vacs-${roleTag}-${crypto.randomBytes(2).toString("hex")}`;
  };

  const ensureReferralProfile = (params: {
    uid: string;
    email?: string;
    role?: string;
    userType?: string;
    fullName?: string;
    phone?: string;
    address?: string;
    bankName?: string;
    accountNumber?: string;
    accountName?: string;
  }) => {
    const uid = String(params.uid || "").trim().slice(0, 128);
    if (!uid) return null;
    const nowIso = new Date().toISOString();
    const existing = db
      .prepare("SELECT * FROM user_referrals_profile WHERE uid = ?")
      .get(uid) as any;

    if (existing) {
      const nextEmail = params.email ? normText(params.email) : existing.email;
      const nextRole = params.role ? String(params.role).toUpperCase() : existing.role;
      const nextUserType = params.userType ? String(params.userType).toUpperCase() : existing.user_type;
      const nextName = params.fullName ? String(params.fullName).trim() : existing.full_name;
      const nextPhone = params.phone ? String(params.phone).trim() : existing.phone;
      const nextAddress = params.address ? String(params.address).trim() : existing.address;
      const nextBankName = params.bankName ? String(params.bankName).trim() : existing.bank_name;
      const nextAcctNum = params.accountNumber ? String(params.accountNumber).trim() : existing.account_number;
      const nextAcctName = params.accountName ? String(params.accountName).trim() : existing.account_name;

      db.prepare(`
        UPDATE user_referrals_profile
        SET email = ?, role = ?, user_type = ?, full_name = ?, phone = ?, address = ?,
            bank_name = ?, account_number = ?, account_name = ?, updated_at_iso = ?
        WHERE uid = ?
      `).run(
        nextEmail,
        nextRole,
        nextUserType,
        nextName,
        nextPhone,
        nextAddress,
        nextBankName,
        nextAcctNum,
        nextAcctName,
        nowIso,
        uid
      );
      return db.prepare("SELECT * FROM user_referrals_profile WHERE uid = ?").get(uid) as any;
    }

    const role = String(params.role || "CAREGIVER").toUpperCase();
    const userType =
      params.userType
        ? String(params.userType).toUpperCase()
        : ["CAREGIVER", "RN", "ADMIN"].includes(role)
          ? "STAFF"
          : "PUBLIC";
    const handle = generateUniqueFallbackHandle(role);

    db.prepare(`
      INSERT INTO user_referrals_profile (
        uid, email, role, user_type, full_name, phone, address,
        bank_name, account_number, account_name, referral_handle,
        previous_handles_json, handle_customized, reward_mode,
        referral_wallet_balance_ngn, referral_invoice_credit_balance_ngn,
        total_clicks, first_purchase_discount_used, created_at_iso, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', 0, 'CASH', 0, 0, 0, 0, ?, ?)
    `).run(
      uid,
      normText(params.email || ""),
      role,
      userType,
      String(params.fullName || "").trim(),
      String(params.phone || "").trim(),
      String(params.address || "").trim(),
      String(params.bankName || "").trim(),
      String(params.accountNumber || "").trim(),
      String(params.accountName || "").trim(),
      handle,
      nowIso,
      nowIso
    );

    return db.prepare("SELECT * FROM user_referrals_profile WHERE uid = ?").get(uid) as any;
  };

  const checkSelfReferralFraud = (
    referrerProfile: any,
    referee: {
      uid?: string;
      email?: string;
      phone?: string;
      address?: string;
      accountNumber?: string;
      accountName?: string;
    }
  ): { blocked: boolean; reason?: string } => {
    if (!referrerProfile) return { blocked: false };
    const refUid = String(referee.uid || "").trim();
    if (refUid && referrerProfile.uid === refUid) {
      return { blocked: true, reason: "Self-referral blocked: matching user account ID." };
    }
    const rEmail = normText(referrerProfile.email || "");
    const eEmail = normText(referee.email || "");
    if (rEmail && eEmail && rEmail === eEmail) {
      return { blocked: true, reason: "Self-referral blocked: matching email address." };
    }
    const rPhone = normPhoneDigits(referrerProfile.phone || "");
    const ePhone = normPhoneDigits(referee.phone || "");
    if (rPhone.length >= 7 && ePhone.length >= 7 && rPhone === ePhone) {
      return { blocked: true, reason: "Self-referral blocked: matching phone number." };
    }
    const rAddr = normText(referrerProfile.address || "");
    const eAddr = normText(referee.address || "");
    if (rAddr.length >= 8 && eAddr.length >= 8 && rAddr === eAddr) {
      return { blocked: true, reason: "Self-referral blocked: matching home address." };
    }
    const rAcct = normText(referrerProfile.account_number || "").replace(/\D/g, "");
    const eAcct = normText(referee.accountNumber || "").replace(/\D/g, "");
    if (rAcct.length >= 8 && eAcct.length >= 8 && rAcct === eAcct) {
      return { blocked: true, reason: "Self-referral blocked: matching bank account number." };
    }
    const rAcctName = normText(referrerProfile.account_name || "");
    const eAcctName = normText(referee.accountName || "");
    if (rAcctName.length >= 5 && eAcctName.length >= 5 && rAcctName === eAcctName) {
      return { blocked: true, reason: "Self-referral blocked: matching bank account name." };
    }
    return { blocked: false };
  };

  const createOrAttributeReferral = (params: {
    handleUsed: string;
    refereeUid: string;
    refereeName?: string;
    refereeEmail?: string;
    refereePhone?: string;
    refereeAddress?: string;
    programType: "ACADEMY" | "HOME_CARE";
    serviceTier?: string | null;
    discountAppliedNgn?: number;
  }): { ok: boolean; error?: string; referral?: any } => {
    const cleanHandle = normHandle(params.handleUsed);
    if (!cleanHandle) return { ok: false, error: "Referral code is empty." };
    const referrer = lookupProfileByHandle(cleanHandle);
    if (!referrer) return { ok: false, error: "Referral username was not found." };

    const fraud = checkSelfReferralFraud(referrer, {
      uid: params.refereeUid,
      email: params.refereeEmail,
      phone: params.refereePhone,
      address: params.refereeAddress,
    });
    if (fraud.blocked) {
      writeReferralAuditLog(
        params.refereeUid || "anonymous",
        "SYSTEM_ANTIFRAUD",
        "SELF_REFERRAL_BLOCKED",
        referrer.uid,
        `${fraud.reason} (Handle attempted: @${cleanHandle})`
      );
      return { ok: false, error: fraud.reason };
    }

    const nowIso = new Date().toISOString();
    const existing = db
      .prepare(
        "SELECT * FROM referrals WHERE referee_uid = ? AND program_type = ? AND status != 'VOIDED' ORDER BY created_at_iso DESC LIMIT 1"
      )
      .get(params.refereeUid, params.programType) as any;

    if (existing) {
      return { ok: true, referral: existing };
    }

    const rewardMode =
      referrer.role === "CLIENT" && referrer.reward_mode === "INVOICE_CREDIT"
        ? "INVOICE_CREDIT"
        : "CASH";
    const maxCycles = params.programType === "HOME_CARE" ? 3 : 1;
    const id = `REF-${Date.now()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const maskedName = maskNamePrivacy(params.refereeName || "VACS Member");

    db.prepare(`
      INSERT INTO referrals (
        id, referrer_uid, referrer_handle, referee_uid, referee_name, referee_masked_name,
        referee_email, referee_phone, referee_address, handle_used, program_type,
        service_tier, reward_mode, cycles_paid, max_cycles, total_earned_ngn,
        last_invoice_amount_ngn, discount_applied_ngn, status, settled_refs_json,
        created_at_iso, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 0, 0, ?, 'PENDING_PAYMENT', '[]', ?, ?)
    `).run(
      id,
      referrer.uid,
      referrer.referral_handle,
      params.refereeUid,
      String(params.refereeName || "").trim(),
      maskedName,
      normText(params.refereeEmail || ""),
      String(params.refereePhone || "").trim(),
      String(params.refereeAddress || "").trim(),
      cleanHandle,
      params.programType,
      params.serviceTier || null,
      rewardMode,
      maxCycles,
      Math.max(0, Number(params.discountAppliedNgn || 0)),
      nowIso,
      nowIso
    );

    // Link referred_by on referee profile if they have one
    const refereeProfile = db
      .prepare("SELECT uid, referred_by_uid FROM user_referrals_profile WHERE uid = ?")
      .get(params.refereeUid) as any;
    if (refereeProfile && !refereeProfile.referred_by_uid) {
      db.prepare(
        "UPDATE user_referrals_profile SET referred_by_uid = ?, referred_by_handle = ?, updated_at_iso = ? WHERE uid = ?"
      ).run(referrer.uid, cleanHandle, nowIso, params.refereeUid);
    }

    writeReferralAuditLog(
      params.refereeUid,
      "ATTRIBUTION",
      "REFERRAL_ATTRIBUTED",
      id,
      `${maskedName} attributed to @${referrer.referral_handle} for ${params.programType} (${params.serviceTier || "GENERAL"})`
    );

    const created = db.prepare("SELECT * FROM referrals WHERE id = ?").get(id);
    return { ok: true, referral: created };
  };

  const settleAcademyReferralReward = async (
    userId: string,
    tuitionPaidNgn: number,
    paymentRef: string,
    nowIso: string,
    userTypeHint?: string
  ) => {
    if (!userId || tuitionPaidNgn <= 0) return;
    if (String(userTypeHint || "").toUpperCase() === "STAFF") return;

    const refereeProfile = db
      .prepare("SELECT * FROM user_referrals_profile WHERE uid = ?")
      .get(userId) as any;
    if (refereeProfile && String(refereeProfile.user_type || "").toUpperCase() === "STAFF") {
      return;
    }

    let refRow = db
      .prepare(
        "SELECT * FROM referrals WHERE referee_uid = ? AND program_type = 'ACADEMY' AND status != 'VOIDED' ORDER BY created_at_iso DESC LIMIT 1"
      )
      .get(userId) as any;

    if (!refRow && refereeProfile?.referred_by_handle) {
      const attr = createOrAttributeReferral({
        handleUsed: refereeProfile.referred_by_handle,
        refereeUid: userId,
        refereeName: refereeProfile.full_name,
        refereeEmail: refereeProfile.email,
        refereePhone: refereeProfile.phone,
        refereeAddress: refereeProfile.address,
        programType: "ACADEMY",
      });
      refRow = attr.referral;
    }

    if (!refRow || refRow.cycles_paid >= 1 || refRow.status === "COMPLETED") return;

    const settledRefs: string[] = (() => {
      try {
        return JSON.parse(refRow.settled_refs_json || "[]");
      } catch {
        return [];
      }
    })();
    if (paymentRef && settledRefs.includes(paymentRef)) return;

    const rewardNgn = Math.round(tuitionPaidNgn * 0.1);
    if (rewardNgn <= 0) return;

    settledRefs.push(paymentRef || `ACA-${Date.now()}`);
    db.prepare(`
      UPDATE referrals
      SET cycles_paid = 1,
          total_earned_ngn = total_earned_ngn + ?,
          last_invoice_amount_ngn = ?,
          status = 'COMPLETED',
          settled_refs_json = ?,
          updated_at_iso = ?
      WHERE id = ?
    `).run(rewardNgn, tuitionPaidNgn, JSON.stringify(settledRefs), nowIso, refRow.id);

    db.prepare(`
      UPDATE user_referrals_profile
      SET referral_wallet_balance_ngn = referral_wallet_balance_ngn + ?,
          updated_at_iso = ?
      WHERE uid = ?
    `).run(rewardNgn, nowIso, refRow.referrer_uid);

    if (refereeProfile) {
      db.prepare(
        "UPDATE user_referrals_profile SET first_purchase_discount_used = 1, updated_at_iso = ? WHERE uid = ?"
      ).run(nowIso, userId);
    }

    writeReferralAuditLog(
      "SYSTEM",
      "SETTLEMENT",
      "ACADEMY_REFERRAL_CREDITED",
      refRow.id,
      `Credited ₦${rewardNgn.toLocaleString()} (10% of ₦${tuitionPaidNgn.toLocaleString()}) to @${refRow.referrer_handle} for ${paymentRef}`
    );
  };

  const extractTierFromInvoice = (invoiceRow: any): string => {
    const pkg = String(invoiceRow?.service_package || "").toUpperCase();
    for (const tid of ["TIER_5", "TIER_4", "TIER_3", "TIER_2", "TIER_1"]) {
      if (pkg.includes(tid) || pkg.includes(tid.replace("_", " "))) return tid;
    }
    return "TIER_2";
  };

  const settleHomeCareInvoiceReferralReward = async (invoiceRow: any, nowIso: string) => {
    if (!invoiceRow) return;
    const invoiceAmount = Number(invoiceRow.amount || 0);
    if (invoiceAmount <= 0) return;

    const candidateUids = [
      String(invoiceRow.client_id || "").trim(),
      String(invoiceRow.client_record_id || "").trim(),
    ].filter(Boolean);
    if (candidateUids.length === 0) return;

    let refRow: any = null;
    for (const cid of candidateUids) {
      refRow = db
        .prepare(
          "SELECT * FROM referrals WHERE referee_uid = ? AND program_type = 'HOME_CARE' AND status != 'VOIDED' ORDER BY created_at_iso DESC LIMIT 1"
        )
        .get(cid);
      if (refRow) break;
    }

    if (!refRow) {
      // Also check client profile referred_by_handle if enrolled earlier
      for (const cid of candidateUids) {
        const prof = db
          .prepare("SELECT * FROM user_referrals_profile WHERE uid = ?")
          .get(cid) as any;
        if (prof?.referred_by_handle) {
          const attr = createOrAttributeReferral({
            handleUsed: prof.referred_by_handle,
            refereeUid: cid,
            refereeName: prof.full_name || invoiceRow.client_name,
            refereeEmail: prof.email,
            refereePhone: prof.phone || invoiceRow.client_phone,
            refereeAddress: prof.address || invoiceRow.service_location,
            programType: "HOME_CARE",
            serviceTier: extractTierFromInvoice(invoiceRow),
          });
          refRow = attr.referral;
          if (refRow) break;
        }
      }
    }

    if (!refRow) return;
    if (Number(refRow.cycles_paid || 0) >= Number(refRow.max_cycles || 3)) return;

    const settledRefs: string[] = (() => {
      try {
        return JSON.parse(refRow.settled_refs_json || "[]");
      } catch {
        return [];
      }
    })();
    if (settledRefs.includes(invoiceRow.id)) return;

    const referrer = db
      .prepare("SELECT * FROM user_referrals_profile WHERE uid = ?")
      .get(refRow.referrer_uid) as any;
    if (!referrer) return;

    const tierId = refRow.service_tier || extractTierFromInvoice(invoiceRow);
    const effectiveMode =
      referrer.role === "CLIENT" && (refRow.reward_mode === "INVOICE_CREDIT" || referrer.reward_mode === "INVOICE_CREDIT")
        ? "INVOICE_CREDIT"
        : "CASH";

    const rewardNgn =
      effectiveMode === "INVOICE_CREDIT"
        ? CLIENT_INVOICE_CREDITS_NGN[tierId] || 5000
        : Math.round(invoiceAmount * (HOME_CARE_COMMISSION_RATES[tierId] || 0.05));

    if (rewardNgn <= 0) return;

    const nextCycles = Number(refRow.cycles_paid || 0) + 1;
    const maxCycles = Number(refRow.max_cycles || 3);
    const nextStatus = nextCycles >= maxCycles ? "COMPLETED" : "ACTIVE";
    settledRefs.push(invoiceRow.id);

    db.prepare(`
      UPDATE referrals
      SET service_tier = ?,
          reward_mode = ?,
          cycles_paid = ?,
          total_earned_ngn = total_earned_ngn + ?,
          last_invoice_amount_ngn = ?,
          status = ?,
          settled_refs_json = ?,
          updated_at_iso = ?
      WHERE id = ?
    `).run(
      tierId,
      effectiveMode,
      nextCycles,
      rewardNgn,
      invoiceAmount,
      nextStatus,
      JSON.stringify(settledRefs),
      nowIso,
      refRow.id
    );

    if (effectiveMode === "INVOICE_CREDIT") {
      db.prepare(`
        UPDATE user_referrals_profile
        SET referral_invoice_credit_balance_ngn = referral_invoice_credit_balance_ngn + ?,
            updated_at_iso = ?
        WHERE uid = ?
      `).run(rewardNgn, nowIso, referrer.uid);
    } else {
      db.prepare(`
        UPDATE user_referrals_profile
        SET referral_wallet_balance_ngn = referral_wallet_balance_ngn + ?,
            updated_at_iso = ?
        WHERE uid = ?
      `).run(rewardNgn, nowIso, referrer.uid);
    }

    for (const cid of candidateUids) {
      db.prepare(
        "UPDATE user_referrals_profile SET first_purchase_discount_used = 1, updated_at_iso = ? WHERE uid = ?"
      ).run(nowIso, cid);
    }

    writeReferralAuditLog(
      "SYSTEM",
      "SETTLEMENT",
      "HOMECARE_REFERRAL_CREDITED",
      refRow.id,
      `Cycle ${nextCycles}/${maxCycles}: Credited ₦${rewardNgn.toLocaleString()} (${effectiveMode}, ${tierId}) to @${referrer.referral_handle} on invoice ${invoiceRow.invoice_number || invoiceRow.id}`
    );
  };

  app.get(["/webhook", "/api/webhook"], (_req, res) => {
    const configured = Boolean(
      String(process.env.PAYSTACK_SECRET_KEY || "").trim() ||
        String(process.env.WEBHOOK_SECRET || "").trim()
    );
    res.json({
      ok: true,
      endpoint: "/webhook",
      acceptedMethods: ["POST"],
      signatureHeaders: ["x-paystack-signature", "x-webhook-signature"],
      configured,
    });
  });

  app.post(["/webhook", "/api/webhook"], async (req: any, res) => {
    const rawBuf: Buffer = Buffer.isBuffer(req.rawBody)
      ? req.rawBody
      : Buffer.from(JSON.stringify(req.body || {}), "utf8");
    const paystackSig = String(req.headers["x-paystack-signature"] || "").trim();
    const customSig = String(
      req.headers["x-webhook-signature"] || req.headers["x-hub-signature-256"] || ""
    ).trim();

    const sigCheck = verifyWebhookSignature(rawBuf, paystackSig, customSig);
    if (!sigCheck.configured) {
      return res.status(503).json({
        error: "WEBHOOK_NOT_CONFIGURED",
        message: "Configure PAYSTACK_SECRET_KEY or WEBHOOK_SECRET on the server to verify webhooks.",
      });
    }
    if (!sigCheck.verified) {
      return res.status(401).json({
        error: "INVALID_SIGNATURE",
        message: "Webhook signature verification failed.",
      });
    }

    const body = req.body && typeof req.body === "object" ? req.body : {};
    const event = String(body.event || body.type || "unknown").trim().slice(0, 80);
    const data = body.data && typeof body.data === "object" ? body.data : {};
    const reference = String(data.reference || body.reference || "").trim().slice(0, 128);
    const eventKey = `${sigCheck.provider}:${event}:${reference || crypto.createHash("sha256").update(rawBuf).digest("hex").slice(0, 16)}`;
    const nowIso = new Date().toISOString();

    const existingEvent = db
      .prepare("SELECT id, status FROM webhook_events WHERE id = ?")
      .get(eventKey) as any;
    if (existingEvent) {
      return res.json({
        received: true,
        duplicate: true,
        provider: sigCheck.provider,
        event,
        reference: reference || null,
      });
    }

    let actionSummary = "LOGGED";

    if (event === "charge.success" && reference) {
      const amountKobo = Number(data.amount || 0);
      const tuitionRow = db
        .prepare("SELECT * FROM academy_tuition_payments WHERE reference = ?")
        .get(reference) as any;

      if (
        tuitionRow &&
        amountKobo > 0 &&
        amountKobo >= Number(tuitionRow.amount_ngn || 0) * 100
      ) {
        if (tuitionRow.status !== "PAID") {
          db.prepare(
            "UPDATE academy_tuition_payments SET status = 'PAID', verified_at_iso = ? WHERE reference = ?"
          ).run(nowIso, reference);
        }

        const userId = String(tuitionRow.user_id || data?.metadata?.userId || "").trim();
        if (userId) {
          await applyTuitionPaymentToCertAndSync(userId, tuitionRow, nowIso);
          actionSummary = `TUITION_UNLOCKED:${userId}`;
        }
      } else if (amountKobo > 0) {
        const invoiceRef = String(data?.metadata?.invoiceId || reference).trim();
        const invoiceRow = db
          .prepare("SELECT id, invoice_number, client_id, client_record_id, client_name, client_phone, service_location, service_package, amount, status FROM invoices WHERE id = ? OR invoice_number = ? OR payment_reference = ?")
          .get(invoiceRef, invoiceRef, reference) as any;
        if (
          invoiceRow &&
          invoiceRow.status !== "PAID" &&
          amountKobo >= Number(invoiceRow.amount || 0) * 100
        ) {
          db.prepare(
            "UPDATE invoices SET status = 'PAID', paid_at = ?, paid_by = 'Paystack Webhook', payment_reference = ? WHERE id = ?"
          ).run(nowIso, reference, invoiceRow.id);
          await settleHomeCareInvoiceReferralReward(invoiceRow, nowIso);
          actionSummary = `INVOICE_PAID:${invoiceRow.id}`;
        }
      }
    }

    db.prepare(`
      INSERT INTO webhook_events (id, provider, event_type, reference, status, payload_json, received_at_iso)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      eventKey,
      sigCheck.provider,
      event,
      reference || null,
      actionSummary,
      JSON.stringify({
        event,
        reference: reference || null,
        amount: data?.amount ?? null,
        currency: data?.currency ?? null,
        status: data?.status ?? null,
        action: actionSummary,
      }),
      nowIso
    );

    res.json({
      received: true,
      provider: sigCheck.provider,
      event,
      reference: reference || null,
      action: actionSummary,
    });
  });

  app.get(["/approvedtransfer", "/api/approvedtransfer"], (_req, res) => {
    const configured = Boolean(
      String(process.env.PAYSTACK_SECRET_KEY || "").trim() ||
        String(process.env.WEBHOOK_SECRET || "").trim()
    );
    res.json({
      ok: true,
      endpoint: "/approvedtransfer",
      acceptedMethods: ["POST"],
      signatureHeaders: ["x-paystack-signature", "x-webhook-signature"],
      configured,
    });
  });

  app.post(["/approvedtransfer", "/api/approvedtransfer"], (req: any, res) => {
    const rawBuf: Buffer = Buffer.isBuffer(req.rawBody)
      ? req.rawBody
      : Buffer.from(JSON.stringify(req.body || {}), "utf8");
    const paystackSig = String(req.headers["x-paystack-signature"] || "").trim();
    const customSig = String(
      req.headers["x-webhook-signature"] || req.headers["x-hub-signature-256"] || ""
    ).trim();

    const sigCheck = verifyWebhookSignature(rawBuf, paystackSig, customSig);
    if (!sigCheck.configured) {
      return res.status(503).json({
        approved: false,
        error: "TRANSFER_APPROVAL_NOT_CONFIGURED",
        message: "Configure PAYSTACK_SECRET_KEY or WEBHOOK_SECRET on the server to verify transfer approvals.",
      });
    }
    if (!sigCheck.verified) {
      return res.status(401).json({
        approved: false,
        error: "INVALID_SIGNATURE",
        message: "Transfer approval signature verification failed.",
      });
    }

    const body = req.body && typeof req.body === "object" ? req.body : {};
    const transfer = body.data && typeof body.data === "object" ? body.data : body;
    const reference = String(transfer.reference || body.reference || "").trim().slice(0, 128);
    const transferCode = String(transfer.transfer_code || body.transfer_code || "").trim().slice(0, 128);
    const amountKobo = Number(transfer.amount ?? body.amount ?? 0);
    const currency = String(transfer.currency || body.currency || "NGN").trim().toUpperCase().slice(0, 8);
    const nowIso = new Date().toISOString();

    if (!reference && !transferCode) {
      return res.status(400).json({
        approved: false,
        error: "MISSING_TRANSFER_REFERENCE",
        message: "Transfer reference or transfer_code is required.",
      });
    }
    if (!Number.isFinite(amountKobo) || amountKobo <= 0) {
      return res.status(400).json({
        approved: false,
        error: "INVALID_TRANSFER_AMOUNT",
        message: "Transfer amount must be a positive integer in kobo.",
      });
    }
    if (currency && currency !== "NGN") {
      return res.status(403).json({
        approved: false,
        error: "UNSUPPORTED_CURRENCY",
        message: "Only NGN payouts are authorized for transfer approval.",
      });
    }

    const maxCapKobo = Number(process.env.PAYSTACK_MAX_TRANSFER_KOBO || 0);
    if (Number.isFinite(maxCapKobo) && maxCapKobo > 0 && amountKobo > maxCapKobo) {
      return res.status(403).json({
        approved: false,
        error: "TRANSFER_LIMIT_EXCEEDED",
        message: "Transfer amount exceeds maximum configured payout limit.",
      });
    }

    const lookupRef = reference || transferCode;
    const payoutRow = db
      .prepare("SELECT id, amount, status, reference FROM payouts WHERE reference = ? OR id = ?")
      .get(lookupRef, lookupRef) as any;

    let authorizedAmountNgn = 0;
    let matchedSource: "PAYOUT" | "PAYROLL_BATCH" | null = null;

    if (
      payoutRow &&
      ["PENDING", "APPROVED", "PROCESSING"].includes(String(payoutRow.status || "").toUpperCase())
    ) {
      authorizedAmountNgn = Number(payoutRow.amount || 0);
      matchedSource = "PAYOUT";
    } else {
      const batchRows = db
        .prepare(
          "SELECT verification_status, payload_json FROM payroll_shifts WHERE payout_batch_id = ?"
        )
        .all(lookupRef) as any[];
      const eligibleShifts = batchRows.filter((r) =>
        ["APPROVED", "PROCESSING"].includes(String(r.verification_status || "").toUpperCase())
      );
      if (eligibleShifts.length > 0) {
        for (const r of eligibleShifts) {
          try {
            const parsed = JSON.parse(r.payload_json);
            const shiftNet = Number(parsed?.netPayNGN ?? parsed?.basePayNGN ?? 0);
            if (Number.isFinite(shiftNet) && shiftNet > 0) {
              authorizedAmountNgn += shiftNet;
            }
          } catch {
            // skip corrupt entry
          }
        }
        matchedSource = "PAYROLL_BATCH";
      }
    }

    const eventKey = `${sigCheck.provider}:transfer.approval:${lookupRef}`;
    const authorized =
      Boolean(matchedSource) &&
      authorizedAmountNgn > 0 &&
      amountKobo <= Math.round(authorizedAmountNgn * 100);

    if (!authorized) {
      db.prepare(`
        INSERT OR REPLACE INTO webhook_events (id, provider, event_type, reference, status, payload_json, received_at_iso)
        VALUES (?, ?, 'transfer.approval', ?, 'REJECTED', ?, ?)
      `).run(
        eventKey,
        sigCheck.provider,
        lookupRef,
        JSON.stringify({
          reference: reference || null,
          transferCode: transferCode || null,
          amountKobo,
          currency,
          reason: "NO_AUTHORIZED_PAYOUT_MATCH",
        }),
        nowIso
      );

      return res.status(403).json({
        approved: false,
        error: "TRANSFER_NOT_AUTHORIZED",
        message: "No matching authorized payout exists or transfer amount exceeds approved payout.",
      });
    }

    if (matchedSource === "PAYOUT" && payoutRow?.id) {
      db.prepare("UPDATE payouts SET status = 'PROCESSING' WHERE id = ? AND status IN ('PENDING', 'APPROVED')").run(
        payoutRow.id
      );
    }

    db.prepare(`
      INSERT OR REPLACE INTO webhook_events (id, provider, event_type, reference, status, payload_json, received_at_iso)
      VALUES (?, ?, 'transfer.approval', ?, 'APPROVED', ?, ?)
    `).run(
      eventKey,
      sigCheck.provider,
      lookupRef,
      JSON.stringify({
        reference: reference || null,
        transferCode: transferCode || null,
        amountKobo,
        currency,
        matchedSource,
      }),
      nowIso
    );

    return res.json({
      approved: true,
      status: "approved",
      provider: sigCheck.provider,
      reference: reference || null,
      transferCode: transferCode || null,
      amountKobo,
      currency,
      verifiedAtIso: nowIso,
    });
  });

  app.all(["/callback", "/api/callback"], async (req: any, res) => {
    const method = String(req.method || "GET").toUpperCase();
    if (method !== "GET" && method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return res.status(405).json({
        ok: false,
        error: "METHOD_NOT_ALLOWED",
        message: "Only GET and POST requests are supported on /callback.",
      });
    }

    const sanitizeCallbackRef = (raw: unknown) =>
      String(raw || "")
        .trim()
        .replace(/[^a-zA-Z0-9._\-]/g, "")
        .slice(0, 128);

    const sanitizeSafeReturnPath = (raw: unknown, fallback: string) => {
      const candidate = String(raw || "").trim();
      if (!candidate || !candidate.startsWith("/") || candidate.startsWith("//") || candidate.includes("://")) {
        return fallback;
      }
      const pathOnly = candidate.split("?")[0].split("#")[0];
      if (/^\/(portal|dashboard)(\/[a-zA-Z0-9_-]+)*$/.test(pathOnly)) {
        return pathOnly;
      }
      return pathOnly === "/" ? "/" : fallback;
    };

    const query = req.query || {};
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const reference = sanitizeCallbackRef(
      query.reference || query.trxref || query.paystack_ref || body.reference || body.trxref
    );
    const nowIso = new Date().toISOString();

    const tuitionRow = reference
      ? (db
          .prepare("SELECT * FROM academy_tuition_payments WHERE reference = ?")
          .get(reference) as any)
      : null;

    let defaultReturn = "/portal/student/tuition";
    if (tuitionRow?.user_id) {
      const certPreview = getOrCreateCertRecord(String(tuitionRow.user_id));
      defaultReturn = certPreview.userType === "PUBLIC" ? "/portal/student/tuition" : "/dashboard/academy";
    }

    let verified = false;
    let verificationStatus = reference ? "PENDING_CLIENT_CHECK" : "NO_REFERENCE";
    let gatewayMessage: string | null = null;
    let gatewayMode: "TEST" | "LIVE" | null = null;
    let amountNgn: number | null = tuitionRow ? Number(tuitionRow.amount_ngn || 0) : null;
    let metadataReturnPath: unknown = query.returnPath || body.returnPath;
    let metadataTierId = sanitizeCallbackRef(query.tierId || body.tierId || tuitionRow?.tier_id);

    const paystackSecret = String(process.env.PAYSTACK_SECRET_KEY || "").trim();
    if (reference && paystackSecret) {
      try {
        const psResp = await fetch(
          `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
          {
            headers: {
              Authorization: `Bearer ${paystackSecret}`,
            },
          }
        );
        const psData = (await psResp.json().catch(() => ({}))) as any;
        const psStatus = String(psData?.data?.status || "").toLowerCase();
        const psDomain = String(psData?.data?.domain || "").toLowerCase();
        if (psDomain === "test") gatewayMode = "TEST";
        else if (psDomain === "live") gatewayMode = "LIVE";

        gatewayMessage = psData?.data?.gateway_response || psData?.message || null;
        if (psData?.data?.metadata && typeof psData.data.metadata === "object") {
          if (!metadataReturnPath && psData.data.metadata.returnPath) {
            metadataReturnPath = psData.data.metadata.returnPath;
          }
          if (!metadataTierId && psData.data.metadata.tierId) {
            metadataTierId = sanitizeCallbackRef(psData.data.metadata.tierId);
          }
        }

        if (psResp.ok && psData?.status && psStatus === "success") {
          const amountKobo = Number(psData?.data?.amount || 0);
          verified = true;
          verificationStatus = "SUCCESS";
          amountNgn = amountKobo / 100;

          if (
            tuitionRow &&
            amountKobo > 0 &&
            amountKobo >= Number(tuitionRow.amount_ngn || 0) * 100
          ) {
            if (tuitionRow.status !== "PAID") {
              db.prepare(
                "UPDATE academy_tuition_payments SET status = 'PAID', verified_at_iso = ? WHERE reference = ?"
              ).run(nowIso, reference);
            }
            const userId = String(tuitionRow.user_id || psData?.data?.metadata?.userId || "").trim();
            if (userId) {
              await applyTuitionPaymentToCertAndSync(userId, tuitionRow, nowIso);
            }
          } else if (amountKobo > 0) {
            const invoiceRef = String(psData?.data?.metadata?.invoiceId || reference).trim();
            const invoiceRow = db
              .prepare(
                "SELECT id, invoice_number, client_id, client_record_id, client_name, client_phone, service_location, service_package, amount, status FROM invoices WHERE id = ? OR invoice_number = ? OR payment_reference = ?"
              )
              .get(invoiceRef, invoiceRef, reference) as any;
            if (
              invoiceRow &&
              invoiceRow.status !== "PAID" &&
              amountKobo >= Number(invoiceRow.amount || 0) * 100
            ) {
              db.prepare(
                "UPDATE invoices SET status = 'PAID', paid_at = ?, paid_by = 'Paystack Callback', payment_reference = ? WHERE id = ?"
              ).run(nowIso, reference, invoiceRow.id);
              await settleHomeCareInvoiceReferralReward(invoiceRow, nowIso);
              if (!metadataReturnPath) metadataReturnPath = "/dashboard/billing";
            }
          }
        } else {
          verificationStatus = psStatus ? psStatus.toUpperCase() : "UNCONFIRMED";
        }
      } catch {
        verificationStatus = "GATEWAY_UNREACHABLE";
      }
    } else if (tuitionRow?.status === "PAID") {
      verified = true;
      verificationStatus = "SUCCESS";
    }

    const safeReturnPath = sanitizeSafeReturnPath(metadataReturnPath, defaultReturn);
    const params = new URLSearchParams();
    if (reference) params.set("paystack_ref", reference);
    if (metadataTierId) params.set("tierId", metadataTierId);
    if (verificationStatus) params.set("callback_status", verificationStatus);
    const redirectUrl = params.toString() ? `${safeReturnPath}?${params.toString()}` : safeReturnPath;

    const acceptHeader = String(req.headers?.accept || "").toLowerCase();
    const wantsJson =
      method === "POST" ||
      String(query.format || "").toLowerCase() === "json" ||
      !reference ||
      (acceptHeader.includes("application/json") && !acceptHeader.includes("text/html"));

    if (wantsJson) {
      return res.json({
        ok: true,
        endpoint: "/callback",
        reference: reference || null,
        verified,
        status: verificationStatus,
        gatewayMode,
        amountNgn,
        message: gatewayMessage,
        redirectUrl,
      });
    }

    return res.redirect(302, redirectUrl);
  });

  // =========================================================================
  // MANUAL BANK PAYMENTS & PROOF OF PAYMENT SUBMISSION (UBA OFFICIAL CORPORATE)
  // =========================================================================
  app.get("/api/payments/proof-of-payment", (req, res) => {
    const reference = String(req.query?.reference || "").trim();
    const payerId = String(req.query?.payerId || "").trim();
    const status = String(req.query?.status || "").trim().toUpperCase();

    let query = "SELECT * FROM manual_payment_proofs";
    const params: any[] = [];
    const clauses: string[] = [];

    if (reference) {
      clauses.push("reference = ?");
      params.push(reference);
    }
    if (payerId) {
      clauses.push("payer_id = ?");
      params.push(payerId);
    }
    if (status) {
      clauses.push("status = ?");
      params.push(status);
    }

    if (clauses.length > 0) {
      query += ` WHERE ${clauses.join(" AND ")}`;
    }
    query += " ORDER BY created_at_iso DESC LIMIT 100";

    const rows = db.prepare(query).all(...params);
    res.json({ proofs: rows });
  });

  app.post("/api/payments/proof-of-payment", async (req, res) => {
    const body = req.body || {};
    const reference = String(body.reference || "").trim().slice(0, 128);
    const amountNgn = Number(body.amountNgn || body.amount || 0);
    const payerName = String(body.payerName || body.name || "Student / Client").trim().slice(0, 150);

    if (!reference || !Number.isFinite(amountNgn) || amountNgn <= 0) {
      return res.status(400).json({
        error: "INVALID_SUBMISSION",
        message: "Payment reference and a positive amount are required.",
      });
    }

    const id = `PROOF-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const targetType = String(body.targetType || (reference.includes("INV") ? "INVOICE" : "TUITION")).toUpperCase();
    const targetId = String(body.targetId || "").trim();
    const payerId = String(body.payerId || body.userId || "").trim();
    const payerPhone = String(body.payerPhone || body.phone || "").trim();
    const payerEmail = String(body.payerEmail || body.email || "").trim();
    const senderBankName = String(body.senderBankName || body.bankName || "Direct Bank Transfer").trim();
    const senderAccountName = String(body.senderAccountName || body.accountName || payerName).trim();
    const proofImageData = String(body.proofImageData || body.proofImageUrl || "").trim();
    const notes = String(body.notes || "").trim();
    const nowIso = new Date().toISOString();

    db.prepare(`
      INSERT INTO manual_payment_proofs (
        id, reference, target_type, target_id, payer_id, payer_name,
        payer_phone, payer_email, amount_ngn, sender_bank_name,
        sender_account_name, proof_image_data, notes, status, created_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_REVIEW', ?)
    `).run(
      id,
      reference,
      targetType,
      targetId,
      payerId,
      payerName,
      payerPhone,
      payerEmail,
      amountNgn,
      senderBankName,
      senderAccountName,
      proofImageData,
      notes,
      nowIso
    );

    // Best-effort Firestore sync for real-time coordinator alerts
    try {
      await adminDb.collection("manual_payment_proofs").doc(id).set({
        id,
        reference,
        targetType,
        targetId,
        payerId,
        payerName,
        payerPhone,
        payerEmail,
        amountNgn,
        senderBankName,
        senderAccountName,
        status: "PENDING_REVIEW",
        notes,
        createdAtIso: nowIso,
      });

      await adminDb.collection("notifications").add({
        type: "PROOF_OF_PAYMENT_SUBMITTED",
        severity: "MEDIUM",
        title: `Manual Transfer Proof for ${reference}`,
        message: `${payerName} submitted ₦${amountNgn.toLocaleString()} proof of payment for ${reference} (${targetType}).`,
        reference,
        proofId: id,
        read: false,
        createdAt: nowIso,
      });
    } catch {
      // offline fallback
    }

    res.status(201).json({
      success: true,
      id,
      reference,
      status: "PENDING_REVIEW",
      message: "Proof of payment submitted successfully. Your payment is being verified.",
    });
  });

  app.post("/api/payments/proof-of-payment/:id/verify", async (req, res) => {
    const roleHeader = String(req.headers["x-vacs-role"] || req.body?.actorRole || "").toUpperCase();
    if (roleHeader !== "SUPERADMIN" && roleHeader !== "ADMIN") {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Coordinators or Super Admin can approve manual bank payment proofs.",
      });
    }

    const proofId = String(req.params.id || "").trim();
    const proof = db.prepare("SELECT * FROM manual_payment_proofs WHERE id = ?").get(proofId) as any;
    if (!proof) {
      return res.status(404).json({ error: "Proof of payment record not found." });
    }

    const nowIso = new Date().toISOString();
    const actorName = String(req.body?.actorName || roleHeader);

    // Apply settlement
    if (proof.target_type === "TUITION") {
      let tuitionRow = db.prepare("SELECT * FROM academy_tuition_payments WHERE reference = ?").get(proof.reference) as any;
      if (!tuitionRow && proof.payer_id) {
        db.prepare(`
          INSERT INTO academy_tuition_payments (
            reference, user_id, tier_id, level_number, amount_ngn, status, provider, payment_type, created_at_iso
          ) VALUES (?, ?, ?, 1, ?, 'PAID', 'MANUAL_BANK_TRANSFER', 'LEVEL', ?)
        `).run(proof.reference, proof.payer_id, proof.target_id || "TIER_1", proof.amount_ngn, nowIso);
        tuitionRow = db.prepare("SELECT * FROM academy_tuition_payments WHERE reference = ?").get(proof.reference) as any;
      } else if (tuitionRow) {
        db.prepare("UPDATE academy_tuition_payments SET status = 'PAID', verified_at_iso = ? WHERE reference = ?").run(nowIso, proof.reference);
      }

      if (proof.payer_id && tuitionRow) {
        await applyTuitionPaymentToCertAndSync(proof.payer_id, tuitionRow, nowIso);
      }
    } else if (proof.target_type === "INVOICE") {
      const invRef = proof.target_id || proof.reference;
      db.prepare(`
        UPDATE invoices
        SET status = 'PAID', paid_at = ?, paid_by = ?, payment_reference = ?
        WHERE id = ? OR invoice_number = ? OR payment_reference = ?
      `).run(nowIso, `Bank Transfer (${proof.sender_bank_name || 'UBA'})`, proof.reference, invRef, invRef, invRef);
      const paidInv = db
        .prepare("SELECT * FROM invoices WHERE id = ? OR invoice_number = ? OR payment_reference = ?")
        .get(invRef, invRef, proof.reference) as any;
      if (paidInv) {
        await settleHomeCareInvoiceReferralReward(paidInv, nowIso);
      }
    }

    db.prepare(`
      UPDATE manual_payment_proofs
      SET status = 'VERIFIED', verified_by = ?, verified_at_iso = ?
      WHERE id = ?
    `).run(actorName, nowIso, proofId);

    try {
      await adminDb.collection("manual_payment_proofs").doc(proofId).update({
        status: "VERIFIED",
        verifiedBy: actorName,
        verifiedAtIso: nowIso,
      });
    } catch {}

    res.json({
      success: true,
      message: "Proof verified and access unlocked successfully.",
      proof: { ...proof, status: "VERIFIED", verified_by: actorName, verified_at_iso: nowIso },
    });
  });

  app.post("/api/payments/proof-of-payment/:id/reject", async (req, res) => {
    const roleHeader = String(req.headers["x-vacs-role"] || req.body?.actorRole || "").toUpperCase();
    if (roleHeader !== "SUPERADMIN" && roleHeader !== "ADMIN") {
      return res.status(403).json({ error: "FORBIDDEN" });
    }
    const proofId = String(req.params.id || "").trim();
    const reason = String(req.body?.reason || "Could not match bank transfer with credit alert.").trim();
    db.prepare("UPDATE manual_payment_proofs SET status = 'REJECTED', rejection_reason = ? WHERE id = ?").run(reason, proofId);
    res.json({ success: true, message: "Proof marked rejected." });
  });

  // API Routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  app.get("/api/wat-time", (req, res) => {
    const now = Date.now();
    res.json({
      serverEpochMs: now,
      isoUtc: new Date(now).toISOString(),
      timezone: "Africa/Lagos",
      offset: "UTC+1",
      watFormatted: formatServerWatDateTime(now),
      watTime12h: formatServerWatTime(now, true),
    });
  });

  // =========================================================================
  // ATOMIC CLIENT SHIFT LOCKS (SINGLE-STAFF-PER-CLIENT & MANDATORY SIGN-OUT)
  // =========================================================================
  app.get("/api/shift-locks", (req, res) => {
    const locks = db
      .prepare("SELECT * FROM client_shift_locks ORDER BY updated_at_iso DESC")
      .all()
      .map(mapLockRow);
    const audits = db
      .prepare("SELECT * FROM shift_lock_audits ORDER BY timestamp_iso DESC LIMIT 30")
      .all()
      .map(mapAuditRow);
    res.json({ locks, audits });
  });

  app.post("/api/shift-locks/clock-in", (req, res) => {
    const {
      clientId,
      clientName,
      staffId,
      staffName,
      staffRank,
      shiftId,
      serviceTier,
      careSpecialty,
    } = req.body || {};

    if (!clientId || !staffId || !staffName) {
      return res.status(400).json({
        error: "INVALID_PAYLOAD",
        message: "clientId, staffId, and staffName are required for atomic clock-in.",
      });
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nowWat = formatServerWatTime(nowMs, false);
    const cleanClientName = String(clientName || "Assigned Client");
    const cleanStaffRank = String(staffRank || "Personal Care Assistant (PCA)");

    // Enforce Academy Rank & Shift-Eligibility Mapping before clock-in
    const certRow = db
      .prepare("SELECT * FROM user_certifications WHERE user_id = ?")
      .get(String(staffId)) as any;
    let passedTiers: AcademyTierId[] = [];
    let earnedBadges: string[] = [];
    if (certRow) {
      try {
        passedTiers = JSON.parse(certRow.passed_tiers_json || "[]");
        earnedBadges = JSON.parse(certRow.earned_badges_json || "[]");
      } catch {
        passedTiers = [];
        earnedBadges = [];
      }
    }
    const rankEligibility = evaluateShiftRankEligibility({
      caregiverRank: certRow?.current_rank || cleanStaffRank,
      serviceTier: serviceTier || "TIER_1",
      careSpecialty: careSpecialty || "GENERAL",
      earnedBadges,
      passedTiers,
    });
    if (!rankEligibility.eligible) {
      db.prepare(`
        INSERT INTO shift_lock_audits (
          id, client_id, client_name, action, actor_id, actor_name, actor_role, reason, timestamp_iso, timestamp_wat
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `LOCK-AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        String(clientId),
        cleanClientName,
        "CLOCK_IN_BLOCKED_RANK",
        String(staffId),
        String(staffName),
        cleanStaffRank,
        rankEligibility.reason || "Caregiver rank ineligible for shift tier.",
        nowIso,
        nowWat
      );
      return res.status(403).json({
        error: "SHIFT_RANK_INELIGIBLE",
        requiredRankLabel: rankEligibility.requiredRankLabel,
        message: rankEligibility.reason,
      });
    }

    const txResult = db.transaction(() => {
      const existing = db
        .prepare("SELECT * FROM client_shift_locks WHERE client_id = ?")
        .get(String(clientId)) as any;

      if (
        existing &&
        (existing.shift_status === "ACTIVE" || existing.shift_status === "HANDOVER_PENDING") &&
        existing.active_staff_id !== String(staffId)
      ) {
        const mappedConflict = mapLockRow(existing);
        const blockMessage = `Clock-In Blocked: ${existing.active_staff_name} (${existing.active_staff_rank}) is currently clocked in for ${existing.client_name} since ${existing.clock_in_time_wat}. They must complete Sign-Out & Shift Handover before you can clock in.`;

        db.prepare(`
          INSERT INTO shift_lock_audits (
            id, client_id, client_name, action, actor_id, actor_name, actor_role, reason, timestamp_iso, timestamp_wat
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          `LOCK-AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          String(clientId),
          existing.client_name,
          "CLOCK_IN_BLOCKED_CONFLICT",
          String(staffId),
          String(staffName),
          cleanStaffRank,
          blockMessage,
          nowIso,
          nowWat
        );

        return { blocked: true, conflictLock: mappedConflict, message: blockMessage };
      }

      db.prepare(`
        INSERT OR REPLACE INTO client_shift_locks (
          client_id, client_name, active_staff_id, active_staff_name, active_staff_rank,
          shift_id, clock_in_time_iso, clock_in_time_wat, sign_out_time_iso, sign_out_time_wat,
          handover_submitted, handover_id, shift_status, force_released_by, force_release_reason,
          updated_at_iso, updated_at_wat
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, 0, NULL, 'ACTIVE', NULL, NULL, ?, ?)
      `).run(
        String(clientId),
        cleanClientName,
        String(staffId),
        String(staffName),
        cleanStaffRank,
        String(shiftId || `SHIFT-${Date.now()}`),
        nowIso,
        nowWat,
        nowIso,
        nowWat
      );

      db.prepare(`
        INSERT INTO shift_lock_audits (
          id, client_id, client_name, action, actor_id, actor_name, actor_role, reason, timestamp_iso, timestamp_wat
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `LOCK-AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        String(clientId),
        cleanClientName,
        "CLOCK_IN_LOCK_ACQUIRED",
        String(staffId),
        String(staffName),
        cleanStaffRank,
        `Atomic client lock acquired at ${nowWat}.`,
        nowIso,
        nowWat
      );

      const saved = db
        .prepare("SELECT * FROM client_shift_locks WHERE client_id = ?")
        .get(String(clientId));
      return { blocked: false, lock: mapLockRow(saved) };
    })();

    if (txResult.blocked) {
      return res.status(409).json({
        error: "CLOCK_IN_BLOCKED",
        conflictLock: txResult.conflictLock,
        message: txResult.message,
      });
    }

    res.json({ success: true, lock: txResult.lock });
  });

  app.post("/api/shift-locks/clock-out", (req, res) => {
    const { clientId, clientName, staffId, staffName, staffRank, shiftId } = req.body || {};
    if (!clientId || !staffId) {
      return res.status(400).json({ error: "clientId and staffId are required." });
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nowWat = formatServerWatTime(nowMs, false);

    const txResult = db.transaction(() => {
      const existing = db
        .prepare("SELECT * FROM client_shift_locks WHERE client_id = ?")
        .get(String(clientId)) as any;

      if (
        existing &&
        (existing.shift_status === "ACTIVE" || existing.shift_status === "HANDOVER_PENDING") &&
        existing.active_staff_id !== String(staffId)
      ) {
        return {
          conflict: true,
          message: `Cannot sign out: ${existing.active_staff_name} holds the active lock for ${existing.client_name}.`,
        };
      }

      if (existing) {
        db.prepare(`
          UPDATE client_shift_locks
          SET shift_status = 'HANDOVER_PENDING',
              sign_out_time_iso = ?,
              sign_out_time_wat = ?,
              updated_at_iso = ?,
              updated_at_wat = ?
          WHERE client_id = ?
        `).run(nowIso, nowWat, nowIso, nowWat, String(clientId));
      } else {
        db.prepare(`
          INSERT INTO client_shift_locks (
            client_id, client_name, active_staff_id, active_staff_name, active_staff_rank,
            shift_id, clock_in_time_iso, clock_in_time_wat, sign_out_time_iso, sign_out_time_wat,
            handover_submitted, handover_id, shift_status, updated_at_iso, updated_at_wat
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, 'HANDOVER_PENDING', ?, ?)
        `).run(
          String(clientId),
          String(clientName || "Assigned Client"),
          String(staffId),
          String(staffName || "Caregiver"),
          String(staffRank || "Personal Care Assistant (PCA)"),
          String(shiftId || `SHIFT-${Date.now()}`),
          nowIso,
          nowWat,
          nowIso,
          nowWat,
          nowIso,
          nowWat
        );
      }

      db.prepare(`
        INSERT INTO shift_lock_audits (
          id, client_id, client_name, action, actor_id, actor_name, actor_role, reason, timestamp_iso, timestamp_wat
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `LOCK-AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        String(clientId),
        String(existing?.client_name || clientName || "Assigned Client"),
        "SIGN_OUT_PENDING_HANDOVER",
        String(staffId),
        String(staffName || existing?.active_staff_name || "Caregiver"),
        String(staffRank || existing?.active_staff_rank || "CAREGIVER"),
        `Signed out at ${nowWat}; lock remains held until Shift Handover submission.`,
        nowIso,
        nowWat
      );

      const saved = db
        .prepare("SELECT * FROM client_shift_locks WHERE client_id = ?")
        .get(String(clientId));
      return { conflict: false, lock: mapLockRow(saved) };
    })();

    if (txResult.conflict) {
      return res.status(409).json({ error: "LOCK_OWNERSHIP_CONFLICT", message: txResult.message });
    }

    res.json({ success: true, lock: txResult.lock });
  });

  app.post("/api/shift-locks/handover-release", (req, res) => {
    const { clientId, clientName, staffId, staffName, staffRank, handoverId } = req.body || {};
    if (!clientId || !staffId) {
      return res.status(400).json({ error: "clientId and staffId are required." });
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nowWat = formatServerWatTime(nowMs, false);

    const txResult = db.transaction(() => {
      const existing = db
        .prepare("SELECT * FROM client_shift_locks WHERE client_id = ?")
        .get(String(clientId)) as any;

      if (
        existing &&
        (existing.shift_status === "ACTIVE" || existing.shift_status === "HANDOVER_PENDING") &&
        existing.active_staff_id !== String(staffId)
      ) {
        return {
          conflict: true,
          message: `Only ${existing.active_staff_name} or an RN Supervisor / Super Admin can release the lock for ${existing.client_name}.`,
        };
      }

      if (existing) {
        db.prepare(`
          UPDATE client_shift_locks
          SET shift_status = 'COMPLETED',
              sign_out_time_iso = COALESCE(sign_out_time_iso, ?),
              sign_out_time_wat = COALESCE(sign_out_time_wat, ?),
              handover_submitted = 1,
              handover_id = ?,
              updated_at_iso = ?,
              updated_at_wat = ?
          WHERE client_id = ?
        `).run(nowIso, nowWat, String(handoverId || `HO-${Date.now()}`), nowIso, nowWat, String(clientId));
      } else {
        db.prepare(`
          INSERT INTO client_shift_locks (
            client_id, client_name, active_staff_id, active_staff_name, active_staff_rank,
            shift_id, clock_in_time_iso, clock_in_time_wat, sign_out_time_iso, sign_out_time_wat,
            handover_submitted, handover_id, shift_status, updated_at_iso, updated_at_wat
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 'COMPLETED', ?, ?)
        `).run(
          String(clientId),
          String(clientName || "Assigned Client"),
          String(staffId),
          String(staffName || "Caregiver"),
          String(staffRank || "CAREGIVER"),
          `SHIFT-${Date.now()}`,
          nowIso,
          nowWat,
          nowIso,
          nowWat,
          String(handoverId || `HO-${Date.now()}`),
          nowIso,
          nowWat
        );
      }

      db.prepare(`
        INSERT INTO shift_lock_audits (
          id, client_id, client_name, action, actor_id, actor_name, actor_role, reason, timestamp_iso, timestamp_wat
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `LOCK-AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        String(clientId),
        String(existing?.client_name || clientName || "Assigned Client"),
        "HANDOVER_LOCK_RELEASED",
        String(staffId),
        String(staffName || existing?.active_staff_name || "Caregiver"),
        String(staffRank || existing?.active_staff_rank || "CAREGIVER"),
        `Shift Handover submitted & lock released at ${nowWat}.`,
        nowIso,
        nowWat
      );

      const saved = db
        .prepare("SELECT * FROM client_shift_locks WHERE client_id = ?")
        .get(String(clientId));
      return { conflict: false, lock: mapLockRow(saved) };
    })();

    if (txResult.conflict) {
      return res.status(409).json({ error: "LOCK_RELEASE_BLOCKED", message: txResult.message });
    }

    res.json({ success: true, lock: txResult.lock });
  });

  app.post("/api/shift-locks/force-release", (req, res) => {
    const { clientId, reviewerId, reviewerName, reviewerRole, reason } = req.body || {};
    const cleanReason = String(reason || "").trim();
    const upperRole = String(reviewerRole || req.headers["x-vacs-role"] || "").trim().toUpperCase();

    if (upperRole !== "SUPERADMIN") {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Super Admin can force-release an active client shift lock.",
      });
    }
    if (!clientId || cleanReason.length < 6) {
      return res.status(400).json({
        error: "AUDIT_REASON_REQUIRED",
        message: "A clear audit reason (minimum 6 characters) is required to force-release a client lock.",
      });
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nowWat = formatServerWatTime(nowMs, false);

    const releasedLock = db.transaction(() => {
      const existing = db
        .prepare("SELECT * FROM client_shift_locks WHERE client_id = ?")
        .get(String(clientId)) as any;

      if (!existing) return { status: 404, error: "LOCK_NOT_FOUND", message: "No active lock found for this client." };

      db.prepare(`
        UPDATE client_shift_locks
        SET shift_status = 'COMPLETED',
            sign_out_time_iso = ?,
            sign_out_time_wat = ?,
            force_released_by = ?,
            force_release_reason = ?,
            admin_hold = 0,
            admin_hold_reason = NULL,
            updated_at_iso = ?,
            updated_at_wat = ?
        WHERE client_id = ?
      `).run(
        nowIso,
        nowWat,
        `${String(reviewerName || upperRole)} (${upperRole})`,
        cleanReason,
        nowIso,
        nowWat,
        String(clientId)
      );

      db.prepare(`
        INSERT INTO shift_lock_audits (
          id, client_id, client_name, action, actor_id, actor_name, actor_role, reason, timestamp_iso, timestamp_wat
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `LOCK-AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        String(clientId),
        existing.client_name,
        "FORCE_RELEASE_OVERRIDE",
        String(reviewerId || upperRole),
        String(reviewerName || upperRole),
        upperRole,
        `Force-released ${existing.active_staff_name}'s lock at ${nowWat}. Reason: ${cleanReason}`,
        nowIso,
        nowWat
      );

      const updated = db
        .prepare("SELECT * FROM client_shift_locks WHERE client_id = ?")
        .get(String(clientId));
      return { status: 200, lock: mapLockRow(updated) };
    })();

    if (releasedLock && "error" in releasedLock && releasedLock.error) {
      return res.status(releasedLock.status || 400).json({
        error: releasedLock.error,
        message: releasedLock.message,
      });
    }

    res.json({ success: true, lock: (releasedLock as any).lock });
  });

  app.post("/api/shift-locks/request-unlock", (req, res) => {
    const {
      clientId,
      clientName,
      requesterId,
      requesterName,
      requesterRole,
      reason,
    } = req.body || {};

    const cleanReason = String(reason || "").trim();
    const upperRole = String(requesterRole || req.headers["x-vacs-role"] || "COORDINATOR")
      .trim()
      .toUpperCase();

    if (!["COORDINATOR", "RN", "SUPERADMIN"].includes(upperRole)) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only branch coordinators, RN supervisors, or Super Admin can request a shift unlock.",
      });
    }

    if (!clientId || cleanReason.length < 6) {
      return res.status(400).json({
        error: "AUDIT_REASON_REQUIRED",
        message: "Enter a clear reason (minimum 6 characters) to request a Super Admin unlock.",
      });
    }

    const existing = db
      .prepare("SELECT * FROM client_shift_locks WHERE client_id = ?")
      .get(String(clientId)) as any;

    const resolvedClientName = String(clientName || existing?.client_name || clientId);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nowWat = formatServerWatTime(nowMs, false);

    db.prepare(`
      INSERT INTO shift_lock_audits (
        id, client_id, client_name, action, actor_id, actor_name, actor_role, reason, timestamp_iso, timestamp_wat
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      `LOCK-AUD-REQ-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      String(clientId),
      resolvedClientName,
      "UNLOCK_REQUESTED",
      String(requesterId || upperRole),
      String(requesterName || upperRole),
      upperRole,
      `Unlock requested for ${existing?.active_staff_name || "active shift"} at ${nowWat}. Reason: ${cleanReason}`,
      nowIso,
      nowWat
    );

    res.json({
      ok: true,
      success: true,
      message: `Unlock request for ${resolvedClientName} logged and escalated to Super Admin.`,
    });
  });

  // =========================================================================
  // STAFF & CAREGIVER ENROLLMENT APPLICATIONS (SQLITE PERSISTENCE)
  // =========================================================================
  const mapAppRow = (row: any) => {
    let extra: any = {};
    try {
      extra = JSON.parse(row.payload_json || "{}");
    } catch {
      extra = {};
    }
    const { password: _pw, ...safeExtra } = extra;
    return {
      ...safeExtra,
      id: row.id,
      applicantUid: row.applicant_uid || safeExtra.applicantUid || null,
      fullName: row.full_name,
      email: row.email,
      phone: row.phone,
      stateLga: row.state_lga || safeExtra.stateLga || "",
      requestedRank: row.requested_rank,
      role: row.role,
      dispatchedBy: row.dispatched_by || safeExtra.dispatchedBy || "",
      branchId: row.branch_id || safeExtra.branchId || "owerri",
      status: row.status,
      guarantorStatus: row.guarantor_status,
      kycStatus: row.kyc_status,
      reviewedBy: row.reviewed_by || safeExtra.reviewedBy || null,
      reviewedAt: row.reviewed_at_iso || safeExtra.reviewedAt || null,
      createdAt: row.created_at_iso,
    };
  };

  app.get("/api/applications", (req, res) => {
    const branchId = String(req.query?.branchId || "").trim().toLowerCase();
    const rows = branchId
      ? db.prepare("SELECT * FROM applications WHERE lower(branch_id) = ? ORDER BY created_at_iso DESC").all(branchId)
      : db.prepare("SELECT * FROM applications ORDER BY created_at_iso DESC").all();
    res.json({ applications: rows.map(mapAppRow) });
  });

  app.post("/api/applications", (req, res) => {
    const body = req.body || {};
    const fullName = String(body.fullName || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const phone = String(body.phone || "").trim();
    if (!fullName || !email || !phone) {
      return res.status(400).json({ error: "fullName, email, and phone are required." });
    }
    const id = String(body.id || `APP-${Date.now()}`).replace(/[^a-zA-Z0-9_\-]/g, "");
    const nowIso = new Date().toISOString();
    const { password: _omitPassword, ...sanitized } = body;

    db.prepare(`
      INSERT OR REPLACE INTO applications (
        id, applicant_uid, full_name, email, phone, state_lga,
        requested_rank, role, dispatched_by, branch_id,
        status, guarantor_status, kyc_status, payload_json,
        reviewed_by, reviewed_at_iso, created_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)
    `).run(
      id,
      sanitized.applicantUid ? String(sanitized.applicantUid) : null,
      fullName,
      email,
      phone,
      String(sanitized.stateLga || ""),
      String(sanitized.requestedRank || "PCA"),
      String(sanitized.role || "CAREGIVER"),
      String(sanitized.dispatchedBy || "VACS Central Dispatch: Owerri"),
      String(sanitized.branchId || "owerri").toLowerCase(),
      "PENDING_REVIEW",
      "PENDING",
      "PENDING",
      JSON.stringify({ ...sanitized, id, status: "PENDING_REVIEW", guarantorStatus: "PENDING", kycStatus: "PENDING", createdAt: sanitized.createdAt || nowIso }),
      String(sanitized.createdAt || nowIso)
    );

    const saved = db.prepare("SELECT * FROM applications WHERE id = ?").get(id);
    res.status(201).json({ success: true, application: mapAppRow(saved) });
  });

  app.patch("/api/applications/:id", (req, res) => {
    const id = String(req.params.id || "").trim();
    const existing = db.prepare("SELECT * FROM applications WHERE id = ?").get(id) as any;
    if (!existing) {
      return res.status(404).json({ error: "Application not found" });
    }
    const body = req.body || {};
    const actorRole = String(body.actorRole || req.headers["x-vacs-role"] || "")
      .trim()
      .toUpperCase();

    if (actorRole !== "SUPERADMIN" && actorRole !== "RN") {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Super Admin (or RN Supervisor for caregiver qualification & guarantor review) can modify applications.",
      });
    }

    if (actorRole === "RN") {
      if (body.status !== undefined && String(body.status) !== String(existing.status)) {
        return res.status(403).json({
          error: "FORBIDDEN",
          message: "RN Supervisors cannot issue final approval or rejection; Super Admin approval is required.",
        });
      }
      const targetRole = String(existing.role || "").toUpperCase();
      const targetRank = String(existing.requested_rank || "").toUpperCase();
      if (targetRole === "ADMIN" || targetRank === "COORDINATOR") {
        return res.status(403).json({
          error: "FORBIDDEN",
          message: "RN Supervisors review caregiver (PCA/HCA/SCA) applications only.",
        });
      }
    }

    const nextStatus =
      actorRole === "SUPERADMIN" && body.status ? String(body.status) : String(existing.status);
    const nextGuarantorStatus = String(body.guarantorStatus || existing.guarantor_status);
    const nextKycStatus = String(body.kycStatus || existing.kyc_status);
    const reviewedBy = body.reviewedBy ? String(body.reviewedBy) : existing.reviewed_by;
    const nowIso = new Date().toISOString();

    let payload: any = {};
    try {
      payload = JSON.parse(existing.payload_json || "{}");
    } catch {
      payload = {};
    }
    payload = {
      ...payload,
      status: nextStatus,
      guarantorStatus: nextGuarantorStatus,
      kycStatus: nextKycStatus,
      reviewedBy,
      reviewedAt: nowIso,
      ...(body.rnQualificationStatus !== undefined
        ? { rnQualificationStatus: String(body.rnQualificationStatus) }
        : {}),
      ...(body.rnQualificationNote !== undefined
        ? { rnQualificationNote: String(body.rnQualificationNote) }
        : {}),
      ...(body.rnReviewedBy !== undefined
        ? { rnReviewedBy: String(body.rnReviewedBy), rnReviewedAt: nowIso }
        : {}),
    };

    db.prepare(`
      UPDATE applications
      SET status = ?, guarantor_status = ?, kyc_status = ?, payload_json = ?, reviewed_by = ?, reviewed_at_iso = ?
      WHERE id = ?
    `).run(nextStatus, nextGuarantorStatus, nextKycStatus, JSON.stringify(payload), reviewedBy || null, nowIso, id);

    const updated = db.prepare("SELECT * FROM applications WHERE id = ?").get(id);
    res.json({ success: true, application: mapAppRow(updated) });
  });

  app.delete("/api/applications/:id", (req, res) => {
    const actorRole = String(req.headers["x-vacs-role"] || req.body?.actorRole || "")
      .trim()
      .toUpperCase();
    if (actorRole !== "SUPERADMIN") {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Super Admin can delete enrollment applications.",
      });
    }
    const id = String(req.params.id || "").trim();
    db.prepare("DELETE FROM applications WHERE id = ?").run(id);
    res.json({ success: true });
  });

  // =========================================================================
  // CLIENT / CARE RECIPIENT ENROLLMENT REQUESTS (SEPARATE FROM CAREERS)
  // =========================================================================
  const mapClientEnrollmentRow = (row: any) => {
    let extra: any = {};
    try {
      extra = JSON.parse(row.payload_json || "{}");
    } catch {
      extra = {};
    }
    let activities: string[] = [];
    try {
      activities = JSON.parse(row.requested_activities_json || "[]");
    } catch {
      activities = [];
    }
    let checklist: any = extra.preActivationChecklist || null;
    if (row.pre_activation_checklist_json) {
      try {
        checklist = JSON.parse(row.pre_activation_checklist_json);
      } catch {
        // keep extra checklist
      }
    }
    const defaultChecklist = {
      addressAndLandmarksConfirmed: Boolean(row.address && row.landmark),
      soloMoveInDateConfirmed: Boolean(row.move_in_date || row.start_date),
      preferredHospitalConfirmed: Boolean(extra.externalContacts?.preferredHospital || extra.externalContacts?.preferredHospitalName),
      personalNurseAndDieticianConfirmed: Boolean(extra.externalContacts?.personalNursePhone || extra.externalContacts?.dieticianName),
      spareKeyOrPasscodeHandedOver: Boolean(extra.accessProtocol?.method && checklist?.spareKeyOrPasscodeHandedOver),
      initialStandbyRetainerPaid: (row.advance_payment_status || extra.advancePaymentStatus) === "PAID",
    };
    const resolvedChecklist = {
      ...defaultChecklist,
      ...(checklist || {}),
    };
    return {
      ...extra,
      id: row.id,
      clientName: row.client_name,
      clientAge: row.client_age || "",
      clientGender: row.client_gender || "",
      address: row.address,
      landmark: row.landmark || "",
      stateLga: row.state_lga || "",
      branchId: row.branch_id || "owerri",
      dispatchedBy: row.dispatched_by || "VACS Central Dispatch: Owerri",
      contactName: row.contact_name,
      contactRelationship: row.contact_relationship || "",
      phone: row.phone,
      whatsappOrEmail: row.whatsapp_or_email || "",
      preferredSchedule: row.preferred_schedule,
      startDate: row.start_date || "",
      requestedActivities: Array.isArray(activities) ? activities : [],
      homeNotes: row.home_notes || "",
      serviceTier: row.service_tier || extra.serviceTier || "TIER_2",
      preferredRank: getRankDefinition(row.preferred_rank || extra.preferredRank || "HCA").code,
      preActivationStatus:
        row.pre_activation_status || extra.preActivationStatus || "PENDING_PRE_ACTIVATION",
      preActivationChecklist: resolvedChecklist,
      subsistenceOption: row.subsistence_option || extra.subsistenceOption || "HOUSEHOLD_MEALS",
      episodeBlock: row.episode_block || extra.episodeBlock || "STANDBY_ONLY",
      moveInDate: row.move_in_date || extra.moveInDate || "",
      estimatedQuoteNgn: Number(row.estimated_quote_ngn ?? extra.estimatedQuoteNgn ?? 0),
      advancePaymentStatus:
        row.advance_payment_status || extra.advancePaymentStatus || "UNPAID",
      rotationCycleDays: Number(row.rotation_cycle_days ?? extra.rotationCycleDays ?? 7),
      status: row.status,
      assessmentStatus: row.assessment_status || "PENDING_CARE_ASSESSMENT",
      recommendedTier: row.recommended_tier || null,
      rnAssessmentNote: row.rn_assessment_note || null,
      rnReviewedBy: row.rn_reviewed_by || null,
      rnReviewedAt: row.rn_reviewed_at_iso || null,
      approvedClientId: row.approved_client_id || null,
      assignedCaregiverId: row.assigned_caregiver_id || null,
      assignedCaregiverName: row.assigned_caregiver_name || null,
      reviewedBy: row.reviewed_by || null,
      reviewedAt: row.reviewed_at_iso || null,
      createdAt: row.created_at_iso,
    };
  };

  app.get("/api/client-enrollments", (req, res) => {
    const branchId = String(req.query?.branchId || "").trim().toLowerCase();
    const rows = branchId
      ? db
          .prepare(
            "SELECT * FROM client_enrollments WHERE lower(branch_id) = ? ORDER BY created_at_iso DESC"
          )
          .all(branchId)
      : db
          .prepare("SELECT * FROM client_enrollments ORDER BY created_at_iso DESC")
          .all();
    res.json({ enrollments: rows.map(mapClientEnrollmentRow) });
  });

  app.post("/api/client-enrollments", (req, res) => {
    const body = req.body || {};
    const clientName = String(body.clientName || "").trim();
    const address = String(body.address || "").trim();
    const contactName = String(body.contactName || "").trim();
    const phone = String(body.phone || "").trim();
    const preferredSchedule = String(body.preferredSchedule || "").trim();
    const requestedActivities = Array.isArray(body.requestedActivities)
      ? body.requestedActivities.map((a: any) => String(a).trim()).filter(Boolean)
      : [];

    if (!clientName || !address || !contactName || !phone || !preferredSchedule) {
      return res.status(400).json({
        error: "Client full name, home address, primary contact name, phone number, and preferred care schedule are required.",
      });
    }

    const validTiers = ["TIER_1", "TIER_2", "TIER_3", "TIER_4", "TIER_5"];
    const serviceTier = validTiers.includes(String(body.serviceTier || "").toUpperCase())
      ? String(body.serviceTier).toUpperCase()
      : "TIER_2";

    const validRanks = ["PCA", "HCA", "SCA_I", "SCA_II"];
    const rawPreferredRank = String(body.preferredRank || "").trim();
    const mappedPreferredRank = rawPreferredRank
      ? getRankDefinition(rawPreferredRank).code
      : "";
    const preferredRank = validRanks.includes(mappedPreferredRank)
      ? mappedPreferredRank
      : serviceTier === "TIER_5"
        ? "HCA"
        : "PCA";

    if (serviceTier === "TIER_5" && preferredRank === "PCA") {
      return res.status(400).json({
        error: "Tier 5 Active 24-Hour Live-In Respite requires qualified HCA, SCA I, or SCA II caregivers (PCA is not eligible).",
      });
    }

    const subsistenceOption =
      String(body.subsistenceOption || "").toUpperCase() === "FEEDING_ALLOWANCE"
        ? "FEEDING_ALLOWANCE"
        : "HOUSEHOLD_MEALS";
    const validBlocks = ["STANDBY_ONLY", "SURGE_3_DAY", "SURGE_7_DAY", "SURGE_14_DAY"];
    const episodeBlock = validBlocks.includes(String(body.episodeBlock || "").toUpperCase())
      ? String(body.episodeBlock).toUpperCase()
      : "STANDBY_ONLY";
    const estimatedQuoteNgn = Math.max(
      0,
      Math.round(Number(body.estimatedQuoteNGN ?? body.estimatedQuoteNgn ?? 0))
    );

    const id = String(body.id || `VACS-CA-2026-${Math.floor(1000 + Math.random() * 9000)}`).replace(/[^a-zA-Z0-9_\-]/g, "");
    const nowIso = new Date().toISOString();
    const branchId = String(body.branchId || "owerri").trim().toLowerCase();
    const dispatchedBy = String(body.dispatchedBy || "VACS Central Dispatch: Owerri").trim();

    const sanitizedPayload = {
      id,
      submittedAtWAT: String(body.submittedAtWAT || "").trim() || undefined,
      clientName,
      age: String(body.age || body.clientAge || "").trim(),
      clientAge: String(body.clientAge || body.age || "").trim(),
      gender: String(body.gender || body.clientGender || "").trim(),
      clientGender: String(body.clientGender || body.gender || "").trim(),
      address,
      landmark: String(body.landmark || "").trim(),
      stateLga: String(body.stateLga || "Imo State: Owerri Municipal").trim(),
      branchId,
      dispatchedBy,
      contactName,
      contactRelationship: String(body.contactRelationship || "").trim(),
      phone,
      whatsappOrEmail: String(body.whatsappOrEmail || "").trim(),
      shiftType: String(body.shiftType || "").trim() || undefined,
      preferredSchedule,
      startDate: String(body.startDate || "").trim(),
      moveInDate: String(body.moveInDate || body.startDate || "").trim(),
      serviceTier,
      preferredRank,
      subsistenceOption,
      episodeBlock,
      estimatedQuoteNgn,
      estimatedQuoteNGN: estimatedQuoteNgn,
      rotationCycleDays: Number(body.rotationCycleDays || 7),
      secondaryContact:
        body.secondaryContact && typeof body.secondaryContact === "object"
          ? {
              name: String(body.secondaryContact.name || "").trim(),
              phone: String(body.secondaryContact.phone || "").trim(),
              relationship: String(body.secondaryContact.relationship || "").trim(),
            }
          : null,
      accessProtocol:
        body.accessProtocol && typeof body.accessProtocol === "object"
          ? {
              method: String(body.accessProtocol.method || "").trim(),
              backupHolder: String(body.accessProtocol.backupHolder || "").trim(),
              notes: String(body.accessProtocol.notes || "").trim(),
            }
          : null,
      externalContacts:
        body.externalContacts && typeof body.externalContacts === "object"
          ? {
              personalNurseName: String(body.externalContacts.personalNurseName || "").trim(),
              personalNursePhone: String(body.externalContacts.personalNursePhone || "").trim(),
              dieticianName: String(body.externalContacts.dieticianName || "").trim(),
              preferredHospital: String(body.externalContacts.preferredHospital || "").trim(),
              hospitalPhone: String(body.externalContacts.hospitalPhone || "").trim(),
            }
          : null,
      privateRestingSpaceConfirmed: Boolean(body.privateRestingSpaceConfirmed),
      agreements:
        body.agreements && typeof body.agreements === "object"
          ? {
              advancePaymentAccepted: Boolean(body.agreements.advancePaymentAccepted),
              defaultProtectionAccepted: Boolean(body.agreements.defaultProtectionAccepted),
              nonMedicalScopeAccepted: Boolean(body.agreements.nonMedicalScopeAccepted),
            }
          : null,
      careAssessment:
        body.careAssessment && typeof body.careAssessment === "object"
          ? {
              livingSituation: String(body.careAssessment.livingSituation || "").trim(),
              livingSituationLabel: String(body.careAssessment.livingSituationLabel || "").trim(),
              mobilityLevel: String(body.careAssessment.mobilityLevel || "").trim(),
              mobilityLevelLabel: String(body.careAssessment.mobilityLevelLabel || "").trim(),
              flareUpFrequency: String(body.careAssessment.flareUpFrequency || "").trim(),
              flareUpFrequencyLabel: String(body.careAssessment.flareUpFrequencyLabel || "").trim(),
              suggestedTier: String(body.careAssessment.suggestedTier || serviceTier).trim(),
            }
          : null,
      requestedActivities,
      homeNotes: String(body.homeNotes || "").trim(),
      status: "PENDING_REVIEW",
      assessmentStatus:
        String(body.assessmentStatus || "").toUpperCase() === "ASSESSMENT_PENDING_RN_REVIEW"
          ? "ASSESSMENT_PENDING_RN_REVIEW"
          : "PENDING_CARE_ASSESSMENT",
      preActivationStatus: "PENDING_PRE_ACTIVATION",
      advancePaymentStatus: "UNPAID",
      createdAt: String(body.createdAt || nowIso),
    };

    db.prepare(`
      INSERT OR REPLACE INTO client_enrollments (
        id, client_name, client_age, client_gender, address, landmark, state_lga,
        branch_id, dispatched_by, contact_name, contact_relationship, phone,
        whatsapp_or_email, preferred_schedule, start_date, requested_activities_json,
        home_notes, status, assessment_status,
        service_tier, preferred_rank, pre_activation_status, subsistence_option,
        episode_block, move_in_date, estimated_quote_ngn, advance_payment_status,
        rotation_cycle_days, payload_json, created_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      sanitizedPayload.clientName,
      sanitizedPayload.clientAge,
      sanitizedPayload.clientGender,
      sanitizedPayload.address,
      sanitizedPayload.landmark,
      sanitizedPayload.stateLga,
      sanitizedPayload.branchId,
      sanitizedPayload.dispatchedBy,
      sanitizedPayload.contactName,
      sanitizedPayload.contactRelationship,
      sanitizedPayload.phone,
      sanitizedPayload.whatsappOrEmail,
      sanitizedPayload.preferredSchedule,
      sanitizedPayload.startDate,
      JSON.stringify(requestedActivities),
      sanitizedPayload.homeNotes,
      "PENDING_REVIEW",
      sanitizedPayload.assessmentStatus,
      serviceTier,
      preferredRank,
      "PENDING_PRE_ACTIVATION",
      subsistenceOption,
      episodeBlock,
      sanitizedPayload.moveInDate,
      estimatedQuoteNgn,
      "UNPAID",
      7,
      JSON.stringify(sanitizedPayload),
      sanitizedPayload.createdAt
    );

    const saved = db.prepare("SELECT * FROM client_enrollments WHERE id = ?").get(id);
    if (body.referralHandle) {
      createOrAttributeReferral({
        handleUsed: String(body.referralHandle),
        refereeUid: id,
        refereeName: clientName,
        refereeEmail: sanitizedPayload.whatsappOrEmail.includes("@") ? sanitizedPayload.whatsappOrEmail : "",
        refereePhone: phone,
        refereeAddress: address,
        programType: "HOME_CARE",
        serviceTier,
      });
    }
    res.status(201).json({ success: true, enrollment: mapClientEnrollmentRow(saved) });
  });

  app.patch("/api/client-enrollments/:id", (req, res) => {
    const id = String(req.params.id || "").trim();
    const existing = db.prepare("SELECT * FROM client_enrollments WHERE id = ?").get(id) as any;
    if (!existing) {
      return res.status(404).json({ error: "Client enrollment not found." });
    }
    const body = req.body || {};
    const actorRole = String(body.actorRole || req.headers["x-vacs-role"] || "")
      .trim()
      .toUpperCase();

    if (actorRole !== "SUPERADMIN" && actorRole !== "RN" && actorRole !== "ADMIN") {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Super Admin, RN Supervisor (care assessment), or Branch Coordinator (dispatch notes) can update client enrollments.",
      });
    }

    if (actorRole === "RN") {
      if (
        (body.status !== undefined && String(body.status) !== String(existing.status)) ||
        (body.preActivationStatus !== undefined &&
          String(body.preActivationStatus) !== String(existing.pre_activation_status)) ||
        (body.advancePaymentStatus !== undefined &&
          String(body.advancePaymentStatus) !== String(existing.advance_payment_status))
      ) {
        return res.status(403).json({
          error: "FORBIDDEN",
          message: "RN Supervisors handle care assessments and escalation checks; Super Admin controls final approval, payment verification, and standby/surge activation.",
        });
      }
    }

    if (actorRole === "ADMIN") {
      if (
        (body.status !== undefined && String(body.status) !== String(existing.status)) ||
        (body.preActivationStatus !== undefined &&
          String(body.preActivationStatus) !== String(existing.pre_activation_status)) ||
        (body.advancePaymentStatus !== undefined &&
          String(body.advancePaymentStatus) !== String(existing.advance_payment_status)) ||
        body.estimatedQuoteNgn !== undefined
      ) {
        return res.status(403).json({
          error: "FORBIDDEN",
          message: "Branch Coordinators can assign branch caregivers or add dispatch notes only; Super Admin owns approvals, pricing, and activation gates.",
        });
      }
    }

    const nowIso = new Date().toISOString();
    const nextStatus =
      actorRole === "SUPERADMIN" && body.status ? String(body.status) : String(existing.status);
    const nextAssessmentStatus =
      actorRole === "SUPERADMIN" || actorRole === "RN"
        ? body.assessmentStatus
          ? String(body.assessmentStatus)
          : String(existing.assessment_status || "PENDING_CARE_ASSESSMENT")
        : String(existing.assessment_status || "PENDING_CARE_ASSESSMENT");

    const nextAdvancePaymentStatus =
      actorRole === "SUPERADMIN" && body.advancePaymentStatus !== undefined
        ? String(body.advancePaymentStatus)
        : String(existing.advance_payment_status || "UNPAID");

    const nextPreActivationStatus =
      actorRole === "SUPERADMIN" && body.preActivationStatus !== undefined
        ? String(body.preActivationStatus)
        : String(existing.pre_activation_status || "PENDING_PRE_ACTIVATION");

    let existingChecklist: any = {};
    try {
      existingChecklist = JSON.parse(existing.pre_activation_checklist_json || "{}");
    } catch {
      existingChecklist = {};
    }
    const mergedChecklist = {
      addressAndLandmarksConfirmed: Boolean(existingChecklist.addressAndLandmarksConfirmed ?? (existing.address && existing.landmark)),
      soloMoveInDateConfirmed: Boolean(existingChecklist.soloMoveInDateConfirmed ?? (existing.move_in_date || existing.start_date)),
      preferredHospitalConfirmed: Boolean(existingChecklist.preferredHospitalConfirmed),
      personalNurseAndDieticianConfirmed: Boolean(existingChecklist.personalNurseAndDieticianConfirmed),
      spareKeyOrPasscodeHandedOver: Boolean(existingChecklist.spareKeyOrPasscodeHandedOver),
      initialStandbyRetainerPaid: nextAdvancePaymentStatus === "PAID",
      ...(body.preActivationChecklist && typeof body.preActivationChecklist === "object" && (actorRole === "SUPERADMIN" || actorRole === "RN")
        ? {
            addressAndLandmarksConfirmed: Boolean(body.preActivationChecklist.addressAndLandmarksConfirmed),
            soloMoveInDateConfirmed: Boolean(body.preActivationChecklist.soloMoveInDateConfirmed),
            preferredHospitalConfirmed: Boolean(body.preActivationChecklist.preferredHospitalConfirmed),
            personalNurseAndDieticianConfirmed: Boolean(body.preActivationChecklist.personalNurseAndDieticianConfirmed),
            spareKeyOrPasscodeHandedOver: Boolean(body.preActivationChecklist.spareKeyOrPasscodeHandedOver),
            initialStandbyRetainerPaid:
              actorRole === "SUPERADMIN"
                ? Boolean(body.preActivationChecklist.initialStandbyRetainerPaid || nextAdvancePaymentStatus === "PAID")
                : nextAdvancePaymentStatus === "PAID",
          }
        : {}),
    };
    const allSixChecklistDone =
      mergedChecklist.addressAndLandmarksConfirmed &&
      mergedChecklist.soloMoveInDateConfirmed &&
      mergedChecklist.preferredHospitalConfirmed &&
      mergedChecklist.personalNurseAndDieticianConfirmed &&
      mergedChecklist.spareKeyOrPasscodeHandedOver &&
      mergedChecklist.initialStandbyRetainerPaid;

    if (
      actorRole === "SUPERADMIN" &&
      body.preActivationStatus !== undefined &&
      (nextPreActivationStatus === "READY_FOR_STANDBY" ||
        nextPreActivationStatus === "ACTIVE_SURGE") &&
      (nextAdvancePaymentStatus !== "PAID" || !allSixChecklistDone) &&
      !body.overrideGate
    ) {
      return res.status(400).json({
        error: "PRE_ACTIVATION_GATE_BLOCKED",
        message:
          nextAdvancePaymentStatus !== "PAID"
            ? "100% advance payment must be verified as PAID before moving a client to Ready for Standby or Active Surge."
            : "All 6 Pre-Activation Checklist items (address/landmarks, move-in date, hospital, nurse/dietician, spare key/passcode, and initial retainer payment) must be confirmed first.",
      });
    }

    const nextTier =
      body.recommendedTier !== undefined
        ? String(body.recommendedTier)
        : existing.recommended_tier;
    const nextRnNote =
      body.rnAssessmentNote !== undefined
        ? String(body.rnAssessmentNote)
        : existing.rn_assessment_note;
    const nextRnReviewer =
      body.rnReviewedBy !== undefined
        ? String(body.rnReviewedBy)
        : existing.rn_reviewed_by;
    const nextRnReviewedAt =
      body.rnReviewedBy !== undefined || body.rnAssessmentNote !== undefined
        ? nowIso
        : existing.rn_reviewed_at_iso;
    const nextApprovedClientId =
      actorRole === "SUPERADMIN" && body.approvedClientId !== undefined
        ? String(body.approvedClientId)
        : existing.approved_client_id;
    const nextAssignedCgId =
      (actorRole === "SUPERADMIN" || actorRole === "ADMIN") &&
      body.assignedCaregiverId !== undefined
        ? String(body.assignedCaregiverId)
        : existing.assigned_caregiver_id;
    const nextAssignedCgName =
      (actorRole === "SUPERADMIN" || actorRole === "ADMIN") &&
      body.assignedCaregiverName !== undefined
        ? String(body.assignedCaregiverName)
        : existing.assigned_caregiver_name;
    const nextReviewedBy =
      actorRole === "SUPERADMIN" && body.reviewedBy !== undefined
        ? String(body.reviewedBy)
        : existing.reviewed_by;
    const nextReviewedAt =
      actorRole === "SUPERADMIN" && (body.status !== undefined || body.preActivationStatus !== undefined)
        ? nowIso
        : existing.reviewed_at_iso;
    const nextBranchId =
      actorRole === "SUPERADMIN" && body.branchId !== undefined
        ? String(body.branchId).trim().toLowerCase()
        : String(existing.branch_id || "owerri");
    const nextDispatchedBy =
      actorRole === "SUPERADMIN" && body.dispatchedBy !== undefined
        ? String(body.dispatchedBy).trim()
        : String(existing.dispatched_by || "VACS Central Dispatch: Owerri");
    const nextServiceTier =
      (actorRole === "SUPERADMIN" || actorRole === "RN") && body.serviceTier !== undefined
        ? String(body.serviceTier)
        : String(existing.service_tier || "TIER_2");
    const nextPreferredRank =
      actorRole === "SUPERADMIN" && body.preferredRank !== undefined
        ? getRankDefinition(String(body.preferredRank)).code
        : getRankDefinition(String(existing.preferred_rank || "HCA")).code;
    const nextEstimatedQuote =
      actorRole === "SUPERADMIN" && (body.estimatedQuoteNGN !== undefined || body.estimatedQuoteNgn !== undefined)
        ? Number(body.estimatedQuoteNGN ?? body.estimatedQuoteNgn)
        : Number(existing.estimated_quote_ngn || 0);

    let payload: any = {};
    try {
      payload = JSON.parse(existing.payload_json || "{}");
    } catch {
      payload = {};
    }
    payload = {
      ...payload,
      status: nextStatus,
      assessmentStatus: nextAssessmentStatus,
      branchId: nextBranchId,
      dispatchedBy: nextDispatchedBy,
      serviceTier: nextServiceTier,
      preferredRank: nextPreferredRank,
      preActivationStatus: nextPreActivationStatus,
      preActivationChecklist: mergedChecklist,
      advancePaymentStatus: nextAdvancePaymentStatus,
      invoiceStatus:
        actorRole === "SUPERADMIN" && body.invoiceStatus !== undefined
          ? String(body.invoiceStatus)
          : nextAdvancePaymentStatus,
      estimatedQuoteNgn: nextEstimatedQuote,
      estimatedQuoteNGN: nextEstimatedQuote,
      recommendedTier: nextRnReviewer || nextTier ? nextTier : payload.recommendedTier,
      rnAssessmentNote: nextRnNote,
      rnReviewedBy: nextRnReviewer,
      rnReviewedAt: nextRnReviewedAt,
      ...(body.rnCarePlanApproved !== undefined
        ? { rnCarePlanApproved: Boolean(body.rnCarePlanApproved) }
        : {}),
      approvedClientId: nextApprovedClientId,
      assignedCaregiverId: nextAssignedCgId,
      assignedCaregiverName: nextAssignedCgName,
      reviewedBy: nextReviewedBy,
      reviewedAt: nextReviewedAt,
      ...(body.assignedCaregiverRank !== undefined
        ? { assignedCaregiverRank: String(body.assignedCaregiverRank) }
        : {}),
      ...(body.shiftType !== undefined
        ? { shiftType: String(body.shiftType) }
        : {}),
      ...(body.dispatchedAt !== undefined
        ? { dispatchedAt: String(body.dispatchedAt) }
        : {}),
      ...(body.dispatchedByCoordinator !== undefined
        ? { dispatchedByCoordinator: String(body.dispatchedByCoordinator) }
        : {}),
      ...(actorRole === "SUPERADMIN" && body.missingInfoRequest !== undefined
        ? {
            missingInfoRequest: String(body.missingInfoRequest).trim(),
            missingInfoRequestedAt: body.missingInfoRequestedAt || nowIso,
            missingInfoRequestedBy: body.missingInfoRequestedBy || nextReviewedBy,
          }
        : {}),
      ...(body.branchDispatchNote !== undefined
        ? { branchDispatchNote: String(body.branchDispatchNote).trim() }
        : {}),
      ...(body.surgeActivatedAt !== undefined
        ? { surgeActivatedAt: String(body.surgeActivatedAt) }
        : nextPreActivationStatus === "ACTIVE_SURGE" && !payload.surgeActivatedAt
          ? { surgeActivatedAt: nowIso }
          : {}),
    };

    db.prepare(`
      UPDATE client_enrollments
      SET status = ?, assessment_status = ?, branch_id = ?, dispatched_by = ?, recommended_tier = ?, rn_assessment_note = ?,
          rn_reviewed_by = ?, rn_reviewed_at_iso = ?, approved_client_id = ?,
          assigned_caregiver_id = ?, assigned_caregiver_name = ?,
          reviewed_by = ?, reviewed_at_iso = ?,
          service_tier = ?, preferred_rank = ?, pre_activation_status = ?,
          advance_payment_status = ?, estimated_quote_ngn = ?, pre_activation_checklist_json = ?, payload_json = ?
      WHERE id = ?
    `).run(
      nextStatus,
      nextAssessmentStatus,
      nextBranchId,
      nextDispatchedBy,
      nextTier || null,
      nextRnNote || null,
      nextRnReviewer || null,
      nextRnReviewedAt || null,
      nextApprovedClientId || null,
      nextAssignedCgId || null,
      nextAssignedCgName || null,
      nextReviewedBy || null,
      nextReviewedAt || null,
      nextServiceTier,
      nextPreferredRank,
      nextPreActivationStatus,
      nextAdvancePaymentStatus,
      nextEstimatedQuote,
      JSON.stringify(mergedChecklist),
      JSON.stringify(payload),
      id
    );

    const updated = db.prepare("SELECT * FROM client_enrollments WHERE id = ?").get(id);
    res.json({ success: true, enrollment: mapClientEnrollmentRow(updated) });
  });

  app.delete("/api/client-enrollments/:id", (req, res) => {
    const actorRole = String(req.headers["x-vacs-role"] || req.body?.actorRole || "")
      .trim()
      .toUpperCase();
    if (actorRole !== "SUPERADMIN") {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Super Admin can delete client care enrollments.",
      });
    }
    const id = String(req.params.id || "").trim();
    db.prepare("DELETE FROM client_enrollments WHERE id = ?").run(id);
    res.json({ success: true });
  });

  app.post("/api/shift-locks/reset-demo", (req, res) => {
    seedDemoActiveLockIfNeeded(true);
    const locks = db
      .prepare("SELECT * FROM client_shift_locks ORDER BY updated_at_iso DESC")
      .all()
      .map(mapLockRow);
    const audits = db
      .prepare("SELECT * FROM shift_lock_audits ORDER BY timestamp_iso DESC LIMIT 30")
      .all()
      .map(mapAuditRow);
    res.json({ success: true, locks, audits });
  });

  // Secure zero-cost 2FA Setup
  app.post("/api/auth/2fa/setup", async (req, res) => {
    try {
      const { email } = req.body;
      if (!email) {
        return res.status(400).json({ error: "Email is required to prepare authenticator connection." });
      }
      const secret = generateSecret();
      const otpauthUrl = generateURI({
        issuer: "Visiting Angels Caregiver Solutions",
        label: email,
        secret,
      });
      res.json({ secret, otpauthUrl });
    } catch (error: any) {
      console.error("2FA Setup failed:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Pure cryptographic TOTP verification (works without server IAM)
  app.post("/api/auth/2fa/verify-code", (req, res) => {
    try {
      const { code, secret } = req.body;
      if (!code || !secret) {
        return res.status(400).json({ error: "Verification code and secret are required." });
      }
      const token = String(code).trim().replace(/\s/g, "");
      const result = verifySync({ secret, token });
      res.json({ valid: Boolean(result?.valid) });
    } catch (error: any) {
      res.status(400).json({ valid: false, error: error.message });
    }
  });

  // Verify TOTP and Generate 10 Backup Codes
  app.post("/api/auth/2fa/verify-and-enable", async (req, res) => {
    try {
      const { userId, code, secret } = req.body;
      if (!userId || !code || !secret) {
        return res.status(400).json({ error: "Required fields (userId, code, secret) are missing." });
      }

      const token = String(code).trim().replace(/\s/g, "");
      const verifyResult = verifySync({ secret, token });
      if (!verifyResult?.valid) {
        return res.status(400).json({ error: "The verification code you typed is invalid or expired." });
      }

      const backupCodes = Array.from({ length: 10 }, () => {
        const characters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        let backupStr = "";
        for (let j = 0; j < 8; j++) {
          backupStr += characters.charAt(Math.floor(Math.random() * characters.length));
        }
        return `VACS-${backupStr.slice(0, 4)}-${backupStr.slice(4)}`;
      });

      // Attempt Admin SDK write if user-owned IAM is active; otherwise let authenticated client persist cleanly
      let serverPersisted = false;
      try {
        await adminDb.collection("users").doc(userId).set({
          twoFactorEnabled: true,
          twoFactorSecret: secret,
          backupCodes,
        }, { merge: true });
        serverPersisted = true;
      } catch {
        serverPersisted = false;
      }

      res.json({ success: true, backupCodes, serverPersisted });
    } catch (error: any) {
      console.error("Verify-and-enable 2FA failed:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Verify Custom 2FA (supports either standard TOTP or backup code utilization)
  app.post("/api/auth/2fa/verify-login", async (req, res) => {
    try {
      const { userId, code, secret, backupCodes } = req.body;
      if (!userId || !code) {
        return res.status(400).json({ error: "Missing required fields (userId, code)." });
      }

      let activeSecret = secret;
      let activeBackups: string[] = Array.isArray(backupCodes) ? [...backupCodes] : [];
      let usedServerDb = false;

      if (!activeSecret) {
        try {
          const userDoc = await adminDb.collection("users").doc(userId).get();
          if (userDoc.exists) {
            const userData = userDoc.data();
            activeSecret = userData?.twoFactorSecret;
            activeBackups = [...(userData?.backupCodes || [])];
            usedServerDb = true;
          }
        } catch {
          // Starter tier lacks Admin SDK IAM; require client-passed secret when needed
        }
      }

      if (!activeSecret) {
        return res.status(400).json({ error: "Two-Factor authentication secret was not found for this account." });
      }

      const token = String(code).trim().replace(/\s/g, "");
      const isTotpValid = Boolean(verifySync({ secret: activeSecret, token })?.valid);
      let isBackupValid = false;
      let consumedBackupCode: string | null = null;

      if (!isTotpValid) {
        const cleanCode = String(code).trim().toUpperCase();
        const backupIndex = activeBackups.indexOf(cleanCode);
        if (backupIndex !== -1) {
          isBackupValid = true;
          consumedBackupCode = cleanCode;
          activeBackups.splice(backupIndex, 1);
          if (usedServerDb) {
            try {
              await adminDb.collection("users").doc(userId).update({ backupCodes: activeBackups });
            } catch {
              // Client persists remaining backup codes
            }
          }
        }
      }

      if (isTotpValid || isBackupValid) {
        res.json({
          success: true,
          consumedBackup: isBackupValid,
          consumedBackupCode,
          remainingBackupCodes: activeBackups,
        });
      } else {
        res.status(400).json({ error: "Incorrect authentication code or backup token." });
      }
    } catch (error: any) {
      console.error("Verify login failed:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Deactivate 2FA
  app.post("/api/auth/2fa/disable", async (req, res) => {
    try {
      const { userId } = req.body;
      if (!userId) {
        return res.status(400).json({ error: "User ID is required." });
      }

      try {
        const userRef = adminDb.collection("users").doc(userId);
        await userRef.update({
          twoFactorEnabled: false,
          twoFactorSecret: gdAdmin.firestore.FieldValue.delete(),
          backupCodes: gdAdmin.firestore.FieldValue.delete(),
        });
      } catch {
        // Starter Tier relies on authenticated client / Super Admin Firestore update
      }

      res.json({ success: true });
    } catch (error: any) {
      console.error("Disable 2FA failed:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Super Admin - Impersonation API (Veto Power — requires Firebase project billing/IAM upgrade)
  app.post("/api/impersonate", async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Unauthorized: Missing administrative authorization bearer key." });
      }

      const idToken = authHeader.split("Bearer ")[1];
      const decodedUserToken = await gdAdmin.auth().verifyIdToken(idToken);
      const email = decodedUserToken.email?.toLowerCase().trim();
      const verifiedSovereign = email === "princewill.iwuoha@gmail.com";

      if (!verifiedSovereign) {
        return res.status(403).json({ error: "Forbidden: sovereign Super Admin access is required to run impersonation." });
      }

      const { targetUid } = req.body;
      if (!targetUid) {
        return res.status(400).json({ error: "Missing Target User Identification parameter." });
      }

      try {
        const mintedCustomToken = await gdAdmin.auth().createCustomToken(targetUid);
        res.json({ token: mintedCustomToken });
      } catch (signErr: any) {
        return res.status(503).json({
          error: "Custom-token impersonation requires upgrading the Firebase project to enable service account token signing (iam.serviceAccounts.signBlob).",
          details: signErr.message,
        });
      }
    } catch (error: any) {
      console.error("Super Admin Impersonation API failed:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Super Admin - Impersonation Reversal
  app.post("/api/impersonate/reversal", async (req, res) => {
    try {
      const { originalUid } = req.body;
      if (!originalUid) {
        return res.status(400).json({ error: "Original Super Admin user id is missing." });
      }

      try {
        const originalUserDoc = await adminDb.collection("users").doc(originalUid).get();
        const originalUserData = originalUserDoc.data();
        const isSuper = originalUserData?.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com" || originalUserData?.isSuper === true;
        if (!isSuper) {
          return res.status(403).json({ error: "Forbidden: Original session context lacks Sovereign Super Admin permissions." });
        }
        const sessionCustomToken = await gdAdmin.auth().createCustomToken(originalUid);
        res.json({ token: sessionCustomToken });
      } catch (iamErr: any) {
        return res.status(503).json({
          error: "Impersonation reversal requires Firebase service account IAM permissions (iam.serviceAccounts.signBlob).",
          details: iamErr.message,
        });
      }
    } catch (error: any) {
      console.error("Impersonation Reversal failed:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Auth (SQLite fallback)
  app.post("/api/auth/login", (req, res) => {
    const rawEmail = String(req.body?.email || "").toLowerCase().trim();
    const email = rawEmail === "princewill.iwuoha" ? "princewill.iwuoha@gmail.com" : rawEmail;
    const password = String(req.body?.password || "");
    const user = db.prepare("SELECT * FROM users WHERE lower(email) = ?").get(email) as any;
    if (user && user.password === password) {
      const { password: _pw, ...safeUser } = user;
      res.json(safeUser);
    } else {
      res.status(401).json({ error: "Invalid credentials" });
    }
  });

  // =========================================================================
  // OFFICIAL INVOICING, DEBT PROTECTION, PAYOUTS & AGREEMENTS (2026 NIGERIA)
  // =========================================================================
  const DEFAULT_FINANCE_SETTINGS = {
    remittanceBankName: "United Bank for Africa (UBA)",
    remittanceAccountName: "VISITING ANGELS CAREGIVER SOLUTIONS",
    remittanceAccountNumber: "1032081414",
    settlementWhatsappPhone: "+234 806 214 6613",
    agencyAddress: "Owerri, Imo State, Nigeria",
    agencyWebsite: "visitingangels.com.ng",
    paystackKey: "",
  };

  const getFinanceSettings = () => {
    const row = db
      .prepare("SELECT value FROM cms_content WHERE key = 'finance_settings'")
      .get() as { value: string } | undefined;
    if (!row) return DEFAULT_FINANCE_SETTINGS;
    try {
      return { ...DEFAULT_FINANCE_SETTINGS, ...JSON.parse(row.value) };
    } catch {
      return DEFAULT_FINANCE_SETTINGS;
    }
  };

  const mapInvoiceRow = (row: any) => {
    let extra: any = {};
    try {
      extra = JSON.parse(row.payload_json || "{}");
    } catch {
      extra = {};
    }
    let parsedItems: any = row.items || "";
    try {
      const maybeArr = JSON.parse(row.items || "");
      if (Array.isArray(maybeArr)) parsedItems = maybeArr;
    } catch {
      // plain string summary
    }
    let handoverContacts: any[] = [];
    try {
      handoverContacts = JSON.parse(row.safe_handover_contacts_json || "[]");
    } catch {
      handoverContacts = [];
    }
    const lineItems = Array.isArray(extra.lineItems)
      ? extra.lineItems
      : Array.isArray(parsedItems)
        ? parsedItems
        : [];
    return {
      ...extra,
      id: row.id,
      invoiceNumber: row.invoice_number || extra.invoiceNumber || row.id,
      clientId: row.client_id || extra.clientId || "",
      clientRecordId: row.client_record_id || extra.clientRecordId || row.client_id || "",
      clientName: row.client_name || extra.clientName || "Client",
      clientPhone: row.client_phone || extra.clientPhone || "",
      serviceLocation: row.service_location || extra.serviceLocation || "Pending Confirmation Prior to Activation",
      servicePackage: row.service_package || extra.servicePackage || "Tier 5: On-Call / Episodic 24-Hour Live-In Care",
      billingCategory: row.billing_category || extra.billingCategory || "STANDBY_RETAINER",
      amount: Number(row.amount || 0),
      subtotal: Number(row.subtotal ?? row.original_amount ?? row.amount ?? 0),
      vatAmount: Number(row.vat_amount ?? 0),
      originalAmount: Number(row.original_amount ?? row.amount ?? 0),
      lateSurchargePct: Number(row.late_surcharge_pct ?? 5),
      lateSurchargeAmount: Number(row.late_surcharge_amount ?? 0),
      status: row.status || "PENDING",
      dueDate: row.due_date || extra.dueDate || "",
      dueTimingNote: row.due_timing_note || extra.dueTimingNote || "Prior to activation / 1st of billing month",
      items: typeof parsedItems === "string" ? parsedItems : extra.itemsSummary || "Service Retainer & Care Plan",
      lineItems,
      guarantorName: row.guarantor_name || extra.guarantorName || "",
      guarantorPhone: row.guarantor_phone || extra.guarantorPhone || "",
      guarantorRelationship: row.guarantor_relationship || extra.guarantorRelationship || "",
      secondaryContactName: row.secondary_contact_name || extra.secondaryContactName || "",
      secondaryContactPhone: row.secondary_contact_phone || extra.secondaryContactPhone || "",
      secondaryContactRelationship: row.secondary_contact_relationship || extra.secondaryContactRelationship || "",
      gracePeriodGranted: Boolean(row.grace_period_granted),
      gracePeriodDays: Number(row.grace_period_days || 0),
      gracePeriodUntilIso: row.grace_period_until_iso || null,
      gracePeriodGrantedBy: row.grace_period_granted_by || null,
      gracePeriodReason: row.grace_period_reason || null,
      writtenCreditException: Boolean(row.written_credit_exception),
      writtenCreditExceptionBy: row.written_credit_exception_by || null,
      writtenCreditExceptionNote: row.written_credit_exception_note || null,
      errandAllowancePaused: Boolean(row.errand_allowance_paused),
      safeHandoverNotifiedAt: row.safe_handover_notified_at || null,
      safeHandoverContacts: Array.isArray(handoverContacts) ? handoverContacts : [],
      suspensionNotice: row.suspension_notice || null,
      suspendedAt: row.suspended_at || null,
      recoveryStage: row.recovery_stage || "NONE",
      recoveryStartedAt: row.recovery_started_at || null,
      paymentReference: row.payment_reference || extra.paymentReference || "",
      remittanceBankName: row.remittance_bank_name || extra.remittanceBankName || "",
      remittanceAccountName: row.remittance_account_name || extra.remittanceAccountName || "",
      remittanceAccountNumber: row.remittance_account_number || extra.remittanceAccountNumber || "",
      branchId: row.branch_id || "owerri",
      voidRequested: Boolean(row.void_requested),
      voidReason: row.void_reason || "",
      paidAt: row.paid_at || null,
      paidBy: row.paid_by || null,
      authorizedBy: row.authorized_by || "Super Admin / Authorized Representative",
      notes: row.notes || extra.notes || "",
      createdAt: row.created_at || extra.createdAt || new Date().toISOString(),
    };
  };

  const generateNextInvoiceNumber = (): string => {
    const year = new Date().getUTCFullYear();
    const rows = db
      .prepare("SELECT invoice_number FROM invoices WHERE invoice_number LIKE ?")
      .all(`VACS-INV-${year}-%`) as { invoice_number: string }[];
    let maxSeq = 0;
    for (const r of rows) {
      const m = String(r.invoice_number || "").match(/VACS-INV-\d{4}-(\d+)/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxSeq) maxSeq = n;
      }
    }
    return `VACS-INV-${year}-${String(maxSeq + 1).padStart(3, "0")}`;
  };

  app.get("/api/finance-settings", (req, res) => {
    const actorRole = String(req.headers["x-vacs-role"] || req.query?.actorRole || "").trim().toUpperCase();
    const settings = getFinanceSettings();
    if (actorRole !== "SUPERADMIN") {
      const { paystackKey: _pk, ...publicFinance } = settings;
      return res.json({ settings: publicFinance });
    }
    res.json({ settings });
  });

  app.post("/api/finance-settings", (req, res) => {
    const actorRole = String(req.headers["x-vacs-role"] || req.body?.actorRole || "").trim().toUpperCase();
    if (actorRole !== "SUPERADMIN") {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Super Admin can update VACS payment gateway and settlement bank details.",
      });
    }
    const current = getFinanceSettings();
    const body = req.body?.settings || req.body || {};
    const updated = {
      ...current,
      remittanceBankName: String(body.remittanceBankName ?? current.remittanceBankName).trim(),
      remittanceAccountName: String(body.remittanceAccountName ?? current.remittanceAccountName).trim(),
      remittanceAccountNumber: String(body.remittanceAccountNumber ?? current.remittanceAccountNumber).trim(),
      settlementWhatsappPhone: String(body.settlementWhatsappPhone ?? current.settlementWhatsappPhone).trim(),
      agencyAddress: String(body.agencyAddress ?? current.agencyAddress).trim(),
      agencyWebsite: String(body.agencyWebsite ?? current.agencyWebsite).trim(),
      paystackKey: String(body.paystackKey ?? current.paystackKey).trim(),
      updatedAt: new Date().toISOString(),
      updatedBy: String(body.updatedBy || "Super Admin"),
    };
    db.prepare("INSERT OR REPLACE INTO cms_content (key, value) VALUES (?, ?)")
      .run("finance_settings", JSON.stringify(updated));
    res.json({ success: true, settings: updated });
  });

  app.get("/api/invoices", (req, res) => {
    const branchId = String(req.query?.branchId || "").trim().toLowerCase();
    const rows = branchId
      ? db
          .prepare("SELECT * FROM invoices WHERE lower(branch_id) = ? ORDER BY created_at DESC")
          .all(branchId)
      : db.prepare("SELECT * FROM invoices ORDER BY created_at DESC").all();
    res.json({ invoices: rows.map(mapInvoiceRow) });
  });

  app.post("/api/invoices", (req, res) => {
    const body = req.body || {};
    const actorRole = String(req.headers["x-vacs-role"] || body.actorRole || "").trim().toUpperCase();
    if (actorRole !== "SUPERADMIN" && actorRole !== "ADMIN") {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Super Admin or Branch Coordinator can issue client invoices.",
      });
    }

    const clientName = String(body.clientName || "").trim();
    const amountNum = Number(body.amount || 0);
    if (!clientName || !Number.isFinite(amountNum) || amountNum <= 0) {
      return res.status(400).json({ error: "Client name and a valid positive Naira amount are required." });
    }

    const finance = getFinanceSettings();
    const id = String(body.id || `INV-${Date.now()}`).replace(/[^a-zA-Z0-9_\-]/g, "");
    const invoiceNumber = String(body.invoiceNumber || "").trim() || generateNextInvoiceNumber();
    const nowIso = new Date().toISOString();
    const billingCategory = String(body.billingCategory || "STANDBY_RETAINER").toUpperCase();
    const defaultDueTiming =
      billingCategory === "STANDBY_RETAINER"
        ? "Monthly in advance (1st of month or prior to activation)"
        : billingCategory === "ACTIVE_CARE_CRISIS"
          ? "Upfront or upon deployment confirmation (3-day minimum)"
          : billingCategory === "FEEDING_AND_ERRAND_ALLOWANCE"
            ? "Funded in advance or immediately upon log presentation"
            : billingCategory === "ACTIVE_DEPLOYMENT_BALANCE"
              ? "Due within 24 hours of invoice issuance"
              : "100% Prepaid prior to monthly care activation";

    const clientIdStr = String(body.clientId || id);
    const clientRecIdStr = String(body.clientRecordId || body.clientId || id);
    const clientRefRow = db
      .prepare(
        "SELECT * FROM referrals WHERE (referee_uid = ? OR referee_uid = ?) AND program_type = 'HOME_CARE' AND status != 'VOIDED' AND cycles_paid = 0 ORDER BY created_at_iso DESC LIMIT 1"
      )
      .get(clientIdStr, clientRecIdStr) as any;
    const rawLineItems = Array.isArray(body.lineItems) ? [...body.lineItems] : [];
    let finalAmountNum = amountNum;
    if (clientRefRow && Number(clientRefRow.discount_applied_ngn || 0) === 0 && !body.skipReferralDiscount) {
      const month1Discount = Math.round(amountNum * 0.05);
      if (month1Discount > 0) {
        finalAmountNum = Math.max(0, amountNum - month1Discount);
        rawLineItems.push({
          itemNo: rawLineItems.length + 1,
          description: `Referral Welcome Discount (5% Month 1 via @${clientRefRow.referrer_handle})`,
          detail: "Applied automatically from referral attribution",
          quantityLabel: "Month 1",
          unitRateNgn: -month1Discount,
          amountNgn: -month1Discount,
        });
        db.prepare("UPDATE referrals SET discount_applied_ngn = ?, updated_at_iso = ? WHERE id = ?")
          .run(month1Discount, nowIso, clientRefRow.id);
      }
    }

    const dueDate = String(body.dueDate || "").trim() || defaultDueTiming;
    const lineItems = rawLineItems;
    const itemsSummary = String(body.items || body.itemsSummary || "Non-Medical Home Care Retainer & Services").trim();
    const writtenCredit = actorRole === "SUPERADMIN" && Boolean(body.writtenCreditException);
    const branchId = String(body.branchId || "owerri").trim().toLowerCase();
    const paymentReference = String(body.paymentReference || `${invoiceNumber} / ${clientName}`).trim();

    const payload = {
      id,
      invoiceNumber,
      clientId: String(body.clientId || id),
      clientRecordId: String(body.clientRecordId || body.clientId || id),
      clientName,
      clientPhone: String(body.clientPhone || "").trim(),
      serviceLocation: String(body.serviceLocation || "Pending Confirmation Prior to Activation").trim(),
      servicePackage: String(body.servicePackage || "Tier 5: On-Call / Episodic 24-Hour Live-In Care").trim(),
      billingCategory,
      lineItems,
      itemsSummary,
      dueDate,
      dueTimingNote: defaultDueTiming,
      paymentReference,
      remittanceBankName: String(body.remittanceBankName || finance.remittanceBankName),
      remittanceAccountName: String(body.remittanceAccountName || finance.remittanceAccountName),
      remittanceAccountNumber: String(body.remittanceAccountNumber || finance.remittanceAccountNumber),
      authorizedBy: String(body.authorizedBy || "Super Admin / Authorized Representative"),
      notes: String(body.notes || "").trim(),
      createdAt: String(body.createdAt || nowIso),
    };

    db.prepare(`
      INSERT OR REPLACE INTO invoices (
        id, invoice_number, client_id, client_record_id, client_name, client_phone,
        service_location, service_package, billing_category, amount, subtotal, vat_amount,
        original_amount, late_surcharge_pct, late_surcharge_amount, status, due_date,
        due_timing_note, items, guarantor_name, guarantor_phone, guarantor_relationship,
        secondary_contact_name, secondary_contact_phone, secondary_contact_relationship,
        written_credit_exception, written_credit_exception_by, written_credit_exception_note,
        payment_reference, remittance_bank_name, remittance_account_name, remittance_account_number,
        branch_id, authorized_by, notes, payload_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      invoiceNumber,
      payload.clientId,
      payload.clientRecordId,
      clientName,
      payload.clientPhone,
      payload.serviceLocation,
      payload.servicePackage,
      billingCategory,
      finalAmountNum,
      amountNum,
      0,
      amountNum,
      5,
      0,
      "PENDING",
      dueDate,
      defaultDueTiming,
      itemsSummary,
      String(body.guarantorName || "").trim(),
      String(body.guarantorPhone || "").trim(),
      String(body.guarantorRelationship || "").trim(),
      String(body.secondaryContactName || "").trim(),
      String(body.secondaryContactPhone || "").trim(),
      String(body.secondaryContactRelationship || "").trim(),
      writtenCredit ? 1 : 0,
      writtenCredit ? String(body.createdBy || "Super Admin") : null,
      writtenCredit ? String(body.writtenCreditExceptionNote || "Written Super Admin credit exception") : null,
      paymentReference,
      payload.remittanceBankName,
      payload.remittanceAccountName,
      payload.remittanceAccountNumber,
      branchId,
      payload.authorizedBy,
      payload.notes,
      JSON.stringify(payload),
      payload.createdAt
    );

    const saved = db.prepare("SELECT * FROM invoices WHERE id = ?").get(id);
    res.status(201).json({ success: true, invoice: mapInvoiceRow(saved) });
  });

  app.post("/api/invoices/initialize", async (req, res) => {
    const body = req.body || {};
    const invoiceId = String(body.invoiceId || body.id || "").trim();
    const email = String(body.email || "client@visitingangels.com.ng").trim();
    if (!invoiceId) {
      return res.status(400).json({ error: "invoiceId is required." });
    }

    const invoiceRow = db
      .prepare("SELECT * FROM invoices WHERE id = ? OR invoice_number = ? OR payment_reference = ?")
      .get(invoiceId, invoiceId, invoiceId) as any;
    if (!invoiceRow) {
      return res.status(404).json({ error: "Invoice not found." });
    }

    if (invoiceRow.status === "PAID") {
      return res.json({ success: true, alreadyPaid: true, message: "This invoice is already paid." });
    }

    const amountNgn = Number(invoiceRow.amount || invoiceRow.original_amount || 0);
    if (!Number.isFinite(amountNgn) || amountNgn <= 0) {
      return res.status(400).json({ error: "Invoice has an invalid or zero amount." });
    }

    const clientSlug = String(invoiceRow.client_name || "CLIENT")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 10) || "CLIENT";
    const invSeq = String(invoiceRow.invoice_number || invoiceId).replace(/[^0-9]/g, "").slice(-4) || "001";
    const randomSuffix = crypto.randomBytes(2).toString("hex").toUpperCase();
    const cleanExisting = invoiceRow.payment_reference && !invoiceRow.payment_reference.includes(" ")
      ? String(invoiceRow.payment_reference).replace(/[^a-zA-Z0-9_\-]/g, "")
      : null;
    const reference = cleanExisting || `VACS-INV-${invSeq}-${clientSlug}-${randomSuffix}`;
    const nowIso = new Date().toISOString();
    const secretKey = process.env.PAYSTACK_SECRET_KEY;

    if (secretKey) {
      try {
        const origin = req.headers.origin || process.env.APP_URL || "https://visitingangels.com.ng";
        const requestedReturn =
          typeof body.returnPath === "string" &&
          body.returnPath.startsWith("/") &&
          !body.returnPath.startsWith("//")
            ? body.returnPath.split("?")[0].split("#")[0]
            : "/portal/client";
        const callbackUrl = `${origin}/callback?returnPath=${encodeURIComponent(
          requestedReturn
        )}&invoiceId=${encodeURIComponent(invoiceRow.id)}`;

        const psResp = await fetch("https://api.paystack.co/transaction/initialize", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${secretKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email,
            amount: amountNgn * 100,
            currency: "NGN",
            channels: ["card", "bank", "ussd", "bank_transfer", "mobile_money"],
            reference,
            callback_url: callbackUrl,
            metadata: {
              invoiceId: invoiceRow.id,
              invoiceNumber: invoiceRow.invoice_number,
              clientName: invoiceRow.client_name,
            },
          }),
        });
        const psData = (await psResp.json()) as any;
        if (!psResp.ok || !psData?.status || !psData?.data?.authorization_url) {
          return res.status(502).json({
            error: "PAYSTACK_INIT_FAILED",
            message: psData?.message || "Could not start Paystack invoice payment session.",
          });
        }

        db.prepare(
          "UPDATE invoices SET payment_reference = ? WHERE id = ?"
        ).run(reference, invoiceRow.id);

        return res.json({
          success: true,
          mode: "PAYSTACK_LIVE",
          reference,
          authorizationUrl: psData.data.authorization_url,
          amountNgn,
          invoiceId: invoiceRow.id,
          invoiceNumber: invoiceRow.invoice_number,
          manualPaymentDetails: {
            bankName: "United Bank for Africa (UBA)",
            accountName: "VISITING ANGELS CAREGIVER SOLUTIONS",
            accountNumber: "1032081414",
            reference,
            amountNgn,
          },
        });
      } catch (err: any) {
        return res.status(502).json({
          error: "PAYSTACK_NETWORK_ERROR",
          message: err?.message || "Failed to reach Paystack gateway.",
        });
      }
    }

    // Preview / Sandbox mode when secret key is not configured
    db.prepare(
      "UPDATE invoices SET payment_reference = ? WHERE id = ?"
    ).run(reference, invoiceRow.id);

    return res.json({
      success: true,
      mode: "PREVIEW_CHECKOUT",
      reference,
      amountNgn,
      invoiceId: invoiceRow.id,
      invoiceNumber: invoiceRow.invoice_number,
      message: "Sandbox preview checkout reference generated.",
    });
  });

  app.patch("/api/invoices/:id", async (req, res) => {
    const id = String(req.params.id || "").trim();
    const existing = db.prepare("SELECT * FROM invoices WHERE id = ?").get(id) as any;
    if (!existing) {
      return res.status(404).json({ error: "Invoice not found." });
    }
    const body = req.body || {};
    const actorRole = String(req.headers["x-vacs-role"] || body.actorRole || "").trim().toUpperCase();
    if (actorRole !== "SUPERADMIN" && actorRole !== "ADMIN") {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Super Admin or Branch Coordinator can update invoices.",
      });
    }

    const action = String(body.action || "").trim().toUpperCase();
    const nowIso = new Date().toISOString();

    if (
      (action === "GRANT_GRACE_PERIOD" ||
        action === "GRANT_CREDIT_EXCEPTION" ||
        action === "APPROVE_VOID" ||
        action === "REJECT_VOID" ||
        action === "UPDATE_RECOVERY_STAGE") &&
      actorRole !== "SUPERADMIN"
    ) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Super Admin can grant written grace periods, written credit exceptions, void approvals, or debt recovery escalations.",
      });
    }

    if (action === "GRANT_GRACE_PERIOD") {
      const requestedDays = Math.min(3, Math.max(1, Number(body.gracePeriodDays || 3)));
      const untilMs = Date.now() + requestedDays * 24 * 60 * 60 * 1000;
      db.prepare(`
        UPDATE invoices
        SET status = 'GRACE_PERIOD',
            grace_period_granted = 1,
            grace_period_days = ?,
            grace_period_until_iso = ?,
            grace_period_granted_by = ?,
            grace_period_reason = ?
        WHERE id = ?
      `).run(
        requestedDays,
        new Date(untilMs).toISOString(),
        String(body.actorEmail || "Super Admin"),
        String(body.reason || `Written ${requestedDays}-calendar-day grace period granted by Super Admin`),
        id
      );
    } else if (action === "GRANT_CREDIT_EXCEPTION") {
      db.prepare(`
        UPDATE invoices
        SET written_credit_exception = 1,
            written_credit_exception_by = ?,
            written_credit_exception_note = ?
        WHERE id = ?
      `).run(
        String(body.actorEmail || "Super Admin"),
        String(body.note || "Explicit written credit exception approved by Super Admin"),
        id
      );
    } else if (action === "APPLY_SUSPENSION") {
      const baseAmount = Number(existing.original_amount || existing.amount || 0);
      const surchargePct = Number(body.lateSurchargePct ?? existing.late_surcharge_pct ?? 5);
      const surchargeAmt = Math.round((baseAmount * surchargePct) / 100);
      const nextTotal = Math.round(baseAmount + surchargeAmt);
      const notifiedContacts = [
        existing.client_name ? `Client: ${existing.client_name} (${existing.client_phone || "No phone"})` : null,
        existing.guarantor_name ? `Primary NOK/Guarantor: ${existing.guarantor_name} (${existing.guarantor_phone || "No phone"})` : null,
        existing.secondary_contact_name ? `Secondary NOK: ${existing.secondary_contact_name} (${existing.secondary_contact_phone || "No phone"})` : null,
      ].filter(Boolean);
      const notice =
        "Services suspended due to overdue balance. Safe handover notice sent to Client, Emergency Contacts, and Guarantor (+5% monthly late administrative surcharge).";

      db.prepare(`
        UPDATE invoices
        SET status = 'OVERDUE_SUSPENDED',
            original_amount = ?,
            late_surcharge_pct = ?,
            late_surcharge_amount = ?,
            amount = ?,
            errand_allowance_paused = 1,
            safe_handover_notified_at = ?,
            safe_handover_contacts_json = ?,
            suspension_notice = ?,
            suspended_at = ?
        WHERE id = ?
      `).run(
        baseAmount,
        surchargePct,
        surchargeAmt,
        nextTotal,
        nowIso,
        JSON.stringify(notifiedContacts),
        notice,
        nowIso,
        id
      );
    } else if (action === "TOGGLE_ERRAND_PAUSE") {
      const nextPause = existing.errand_allowance_paused ? 0 : 1;
      db.prepare("UPDATE invoices SET errand_allowance_paused = ? WHERE id = ?").run(nextPause, id);
    } else if (action === "UPDATE_RECOVERY_STAGE") {
      const validStages = ["NONE", "INFORMAL_7_DAY", "FORMAL_DEMAND", "LEGAL_IMO_STATE"];
      const stage = validStages.includes(String(body.recoveryStage || "").toUpperCase())
        ? String(body.recoveryStage).toUpperCase()
        : "INFORMAL_7_DAY";
      db.prepare("UPDATE invoices SET recovery_stage = ?, recovery_started_at = COALESCE(recovery_started_at, ?) WHERE id = ?")
        .run(stage, nowIso, id);
    } else if (action === "MARK_PAID" || body.status === "PAID") {
      db.prepare(`
        UPDATE invoices
        SET status = 'PAID',
            errand_allowance_paused = 0,
            paid_at = ?,
            paid_by = ?,
            payment_reference = COALESCE(?, payment_reference)
        WHERE id = ?
      `).run(
        nowIso,
        String(body.paidBy || body.actorEmail || "Admin"),
        body.paymentReference ? String(body.paymentReference) : null,
        id
      );
      const paidInvRow = db.prepare("SELECT * FROM invoices WHERE id = ?").get(id) as any;
      if (paidInvRow) {
        await settleHomeCareInvoiceReferralReward(paidInvRow, nowIso);
      }
    } else if (action === "FLAG_VOID") {
      db.prepare("UPDATE invoices SET void_requested = 1, void_reason = ? WHERE id = ?")
        .run(String(body.voidReason || "Flagged for void review"), id);
    } else if (action === "APPROVE_VOID") {
      db.prepare("UPDATE invoices SET status = 'VOIDED', void_requested = 0 WHERE id = ?").run(id);
    } else if (action === "REJECT_VOID") {
      db.prepare("UPDATE invoices SET void_requested = 0 WHERE id = ?").run(id);
    }

    const updated = db.prepare("SELECT * FROM invoices WHERE id = ?").get(id);
    res.json({ success: true, invoice: mapInvoiceRow(updated) });
  });

  app.delete("/api/invoices/:id", (req, res) => {
    const actorRole = String(req.headers["x-vacs-role"] || req.body?.actorRole || "").trim().toUpperCase();
    if (actorRole !== "SUPERADMIN") {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Super Admin can delete invoices.",
      });
    }
    db.prepare("DELETE FROM invoices WHERE id = ?").run(String(req.params.id || "").trim());
    res.json({ success: true });
  });

  app.get("/api/payouts", (req, res) => {
    const branchId = String(req.query?.branchId || "").trim().toLowerCase();
    const rows = branchId
      ? db.prepare("SELECT * FROM payouts WHERE lower(branch_id) = ? ORDER BY created_at DESC").all(branchId)
      : db.prepare("SELECT * FROM payouts ORDER BY created_at DESC").all();
    res.json({
      payouts: rows.map((r: any) => ({
        id: r.id,
        caregiverId: r.caregiver_id,
        caregiverName: r.caregiver_name,
        amount: Number(r.amount || 0),
        notes: r.notes || "",
        status: r.status,
        branchId: r.branch_id || "owerri",
        reference: r.reference || "",
        approvedBy: r.approved_by || null,
        completedAt: r.completed_at || null,
        createdAt: r.created_at,
      })),
    });
  });

  app.post("/api/payouts", (req, res) => {
    const body = req.body || {};
    const actorRole = String(req.headers["x-vacs-role"] || body.actorRole || "").trim().toUpperCase();
    if (actorRole !== "SUPERADMIN" && actorRole !== "ADMIN") {
      return res.status(403).json({ error: "FORBIDDEN", message: "Only Super Admin or Coordinator can create staff payouts." });
    }
    const caregiverId = String(body.caregiverId || "").trim();
    const caregiverName = String(body.caregiverName || "Assigned Caregiver").trim();
    const amount = Number(body.amount || 0);
    if (!caregiverId || !Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: "Valid caregiver and positive payout amount are required." });
    }
    const id = String(body.id || `PAY-${Date.now()}`).replace(/[^a-zA-Z0-9_\-]/g, "");
    const createdAt = String(body.createdAt || new Date().toISOString());
    db.prepare(`
      INSERT OR REPLACE INTO payouts (id, caregiver_id, caregiver_name, amount, notes, status, branch_id, reference, created_at)
      VALUES (?, ?, ?, ?, ?, 'PENDING', ?, ?, ?)
    `).run(
      id,
      caregiverId,
      caregiverName,
      amount,
      String(body.notes || "Caregiver shift payroll disbursement").trim(),
      String(body.branchId || "owerri").toLowerCase(),
      String(body.reference || id),
      createdAt
    );
    res.status(201).json({ success: true, id });
  });

  app.patch("/api/payouts/:id", (req, res) => {
    const body = req.body || {};
    const actorRole = String(req.headers["x-vacs-role"] || body.actorRole || "").trim().toUpperCase();
    if (actorRole !== "SUPERADMIN" && actorRole !== "ADMIN") {
      return res.status(403).json({ error: "FORBIDDEN" });
    }
    const id = String(req.params.id || "").trim();
    db.prepare("UPDATE payouts SET status = 'COMPLETED', completed_at = ?, approved_by = ? WHERE id = ?")
      .run(new Date().toISOString(), String(body.approvedBy || actorRole), id);
    res.json({ success: true });
  });

  app.get("/api/payroll/shifts", (req, res) => {
    const branchId = String(req.query?.branchId || "").trim().toLowerCase();
    const caregiverId = String(req.query?.caregiverId || "").trim();
    let rows: any[] = [];
    if (caregiverId) {
      rows = db
        .prepare("SELECT payload_json FROM payroll_shifts WHERE caregiver_id = ? ORDER BY shift_date DESC, id DESC")
        .all(caregiverId);
    } else if (branchId && branchId !== "global") {
      rows = db
        .prepare("SELECT payload_json FROM payroll_shifts WHERE lower(branch_id) = ? ORDER BY shift_date DESC, id DESC")
        .all(branchId);
    } else {
      rows = db
        .prepare("SELECT payload_json FROM payroll_shifts ORDER BY shift_date DESC, id DESC")
        .all();
    }
    const shifts = rows
      .map((r) => {
        try {
          return JSON.parse(r.payload_json);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
    res.json({ shifts });
  });

  app.post("/api/payroll/shifts", (req, res) => {
    const body = req.body || {};
    const list = Array.isArray(body.shifts) ? body.shifts : body.shift ? [body.shift] : [];
    if (list.length === 0) {
      return res.status(400).json({ error: "No payroll shift records provided." });
    }
    const upsert = db.prepare(`
      INSERT OR REPLACE INTO payroll_shifts (
        id, caregiver_id, caregiver_name, rank_label, rank_code, branch_id,
        client_id, client_name, service_tier, shift_category, shift_date,
        verification_status, payout_batch_id, payload_json, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertMany = db.transaction((items: any[]) => {
      for (const s of items) {
        if (!s?.id || !s?.caregiverId) continue;
        upsert.run(
          String(s.id),
          String(s.caregiverId),
          String(s.caregiverName || "Assigned Caregiver"),
          getRankDefinition(String(s.rankCode || s.rank || "PCA")).shortLabel,
          getRankDefinition(String(s.rankCode || s.rank || "PCA")).code,
          String(s.branchId || "owerri").toLowerCase(),
          String(s.clientId || "VAC-CL"),
          String(s.clientName || "Client"),
          String(s.serviceTier || "TIER_2"),
          String(s.shiftCategory || "Daytime Shift"),
          String(s.shiftDate || new Date().toISOString().slice(0, 10)),
          String(s.verificationStatus || "PENDING_REVIEW"),
          String(s.payoutBatchId || ""),
          JSON.stringify(s),
          String(s.updatedAtIso || new Date().toISOString())
        );
      }
    });
    insertMany(list);
    res.json({ success: true, count: list.length });
  });

  app.patch("/api/payroll/shifts/:id", (req, res) => {
    const body = req.body || {};
    const actorRole = String(req.headers["x-vacs-role"] || body.actorRole || "").trim().toUpperCase();
    if (!["SUPERADMIN", "ADMIN", "RN", "HR"].includes(actorRole)) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only RN Supervisors, HR Managers, Branch Coordinators, or Super Admin can review payroll shifts.",
      });
    }
    const id = String(req.params.id || "").trim();
    const row: any = db.prepare("SELECT payload_json FROM payroll_shifts WHERE id = ?").get(id);
    if (!row) {
      return res.status(404).json({ error: "Payroll shift not found." });
    }
    let existing: any;
    try {
      existing = JSON.parse(row.payload_json);
    } catch {
      return res.status(500).json({ error: "Corrupt payroll shift record." });
    }

    const patch = body.patch && typeof body.patch === "object" ? body.patch : {};
    if (actorRole === "RN" || actorRole === "HR") {
      // RN and HR can verify care/compliance, fatigue rest-gap holds, or split roles (no rate/deduction/PAID overrides)
      const forbiddenKeys = [
        "basePayNGN",
        "rankMultiplier",
        "appliedMultiplier",
        "deductionNGN",
        "subsistenceNGN",
        "payoutBatchId",
        "paidAtWAT",
        "approvedBy",
      ];
      for (const k of forbiddenKeys) {
        if (k in patch && patch[k] !== existing[k]) {
          return res.status(403).json({
            error: "FORBIDDEN",
            message: `${actorRole} cannot modify rates, deductions, or final cash disbursement.`,
          });
        }
      }
      if (patch.verificationStatus === "APPROVED" || patch.verificationStatus === "PAID") {
        return res.status(403).json({
          error: "FORBIDDEN",
          message: "Coordinators or Super Admin approve final payouts.",
        });
      }
    }

    const updated = {
      ...existing,
      ...patch,
      id: existing.id,
      updatedAtIso: new Date().toISOString(),
    };
    db.prepare(`
      UPDATE payroll_shifts
      SET verification_status = ?, payout_batch_id = ?, payload_json = ?, updated_at_iso = ?
      WHERE id = ?
    `).run(
      String(updated.verificationStatus || existing.verificationStatus),
      String(updated.payoutBatchId || ""),
      JSON.stringify(updated),
      updated.updatedAtIso,
      id
    );
    res.json({ success: true, shift: updated });
  });

  app.post("/api/payroll/batch", (req, res) => {
    const body = req.body || {};
    const actorRole = String(req.headers["x-vacs-role"] || body.actorRole || "").trim().toUpperCase();
    if (actorRole !== "SUPERADMIN" && actorRole !== "ADMIN") {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Branch Coordinators or Super Admin can approve or disburse payroll runs.",
      });
    }
    const shiftIds: string[] = Array.isArray(body.shiftIds) ? body.shiftIds : [];
    const targetStatus = body.action === "MARK_PAID" ? "PAID" : "APPROVED";
    const actorName = String(body.actorName || actorRole);
    const nowWat = String(body.nowWat || new Date().toISOString());
    const nowIso = new Date().toISOString();
    const batchId = String(body.batchId || `PAY-BATCH-${Date.now()}`);

    const getStmt = db.prepare("SELECT payload_json FROM payroll_shifts WHERE id = ?");
    const updateStmt = db.prepare(`
      UPDATE payroll_shifts
      SET verification_status = ?, payout_batch_id = ?, payload_json = ?, updated_at_iso = ?
      WHERE id = ?
    `);

    const updatedShifts: any[] = [];
    const tx = db.transaction(() => {
      for (const sid of shiftIds) {
        const row: any = getStmt.get(sid);
        if (!row) continue;
        const parsed = JSON.parse(row.payload_json);
        if (parsed.verificationStatus === "FLAGGED" || parsed.completionFactor <= 0) continue;
        const next = {
          ...parsed,
          verificationStatus: targetStatus,
          approvedBy: parsed.approvedBy || actorName,
          approvedAtWAT: parsed.approvedAtWAT || nowWat,
          payoutBatchId: targetStatus === "PAID" ? batchId : parsed.payoutBatchId || batchId,
          paidAtWAT: targetStatus === "PAID" ? nowWat : parsed.paidAtWAT || "",
          updatedAtIso: nowIso,
        };
        updateStmt.run(next.verificationStatus, next.payoutBatchId, JSON.stringify(next), nowIso, sid);
        updatedShifts.push(next);
      }

      if (body.createPayoutRecord && body.caregiverId && Number(body.netAmountNGN || 0) > 0) {
        const payoutId = String(body.payoutId || batchId).replace(/[^a-zA-Z0-9_\-]/g, "");
        db.prepare(`
          INSERT OR REPLACE INTO payouts (
            id, caregiver_id, caregiver_name, amount, notes, status, branch_id, reference, approved_by, completed_at, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          payoutId,
          String(body.caregiverId),
          String(body.caregiverName || "Caregiver"),
          Number(body.netAmountNGN || 0),
          String(body.payoutNotes || "Consolidated multi-client shift payroll"),
          targetStatus === "PAID" ? "COMPLETED" : "PENDING",
          String(body.branchId || "owerri").toLowerCase(),
          batchId,
          actorName,
          targetStatus === "PAID" ? nowIso : null,
          nowIso
        );
      }
    });
    tx();
    res.json({ success: true, batchId, updatedCount: updatedShifts.length, shifts: updatedShifts });
  });

  const mapAgreementRow = (row: any) => {
    let checklist = null;
    try {
      checklist = row.checklist_json ? JSON.parse(row.checklist_json) : null;
    } catch {
      checklist = null;
    }
    return {
      id: row.id,
      clientId: row.client_id || "",
      enrollmentId: row.enrollment_id || "",
      clientName: row.client_name,
      clientPhone: row.client_phone || "",
      serviceAddress: row.service_address || "",
      serviceTier: row.service_tier || "TIER_5",
      agreementType: row.agreement_type,
      effectiveDate: row.effective_date || "",
      guarantorName: row.guarantor_name || "",
      guarantorPhone: row.guarantor_phone || "",
      guarantorRelationship: row.guarantor_relationship || "",
      secondaryContactName: row.secondary_contact_name || "",
      secondaryContactPhone: row.secondary_contact_phone || "",
      personalNurseName: row.personal_nurse_name || "",
      personalNursePhone: row.personal_nurse_phone || "",
      dieticianName: row.dietician_name || "",
      preferredHospital: row.preferred_hospital || "",
      hospitalPhone: row.hospital_phone || "",
      spareKeyProtocol: row.spare_key_protocol || "",
      preActivationChecklist: checklist,
      clientSigned: Boolean(row.client_signed),
      clientSignedAt: row.client_signed_at || null,
      guarantorSigned: Boolean(row.guarantor_signed),
      guarantorSignedAt: row.guarantor_signed_at || null,
      superAdminSigned: Boolean(row.super_admin_signed),
      superAdminSignedBy: row.super_admin_signed_by || null,
      superAdminSignedAt: row.super_admin_signed_at || null,
      status: row.status || "DRAFT",
      notes: row.notes || "",
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  };

  app.get("/api/agreements", (req, res) => {
    const rows = db.prepare("SELECT * FROM client_agreements ORDER BY updated_at DESC").all();
    res.json({ agreements: rows.map(mapAgreementRow) });
  });

  app.post("/api/agreements", (req, res) => {
    const body = req.body || {};
    const actorRole = String(req.headers["x-vacs-role"] || body.actorRole || "").trim().toUpperCase();
    if (actorRole !== "SUPERADMIN" && actorRole !== "ADMIN" && actorRole !== "RN") {
      return res.status(403).json({ error: "FORBIDDEN" });
    }
    const clientName = String(body.clientName || "").trim();
    if (!clientName) {
      return res.status(400).json({ error: "Client full name is required." });
    }
    const id = String(body.id || `AGR-${Date.now()}`).replace(/[^a-zA-Z0-9_\-]/g, "");
    const nowIso = new Date().toISOString();
    const clientSigned = Boolean(body.clientSigned);
    const guarantorSigned = Boolean(body.guarantorSigned);
    const superAdminSigned = actorRole === "SUPERADMIN" && Boolean(body.superAdminSigned);
    const status = superAdminSigned && clientSigned ? "EXECUTED" : clientSigned || guarantorSigned ? "PENDING_COUNTERSIGN" : "DRAFT";

    db.prepare(`
      INSERT OR REPLACE INTO client_agreements (
        id, client_id, enrollment_id, client_name, client_phone, service_address, service_tier,
        agreement_type, effective_date, guarantor_name, guarantor_phone, guarantor_relationship,
        secondary_contact_name, secondary_contact_phone, personal_nurse_name, personal_nurse_phone,
        dietician_name, preferred_hospital, hospital_phone, spare_key_protocol, checklist_json,
        client_signed, client_signed_at, guarantor_signed, guarantor_signed_at,
        super_admin_signed, super_admin_signed_by, super_admin_signed_at, status, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      String(body.clientId || ""),
      String(body.enrollmentId || ""),
      clientName,
      String(body.clientPhone || ""),
      String(body.serviceAddress || ""),
      String(body.serviceTier || "TIER_5"),
      String(body.agreementType || "COMBINED_CARE_AND_INDEMNITY"),
      String(body.effectiveDate || ""),
      String(body.guarantorName || ""),
      String(body.guarantorPhone || ""),
      String(body.guarantorRelationship || ""),
      String(body.secondaryContactName || ""),
      String(body.secondaryContactPhone || ""),
      String(body.personalNurseName || ""),
      String(body.personalNursePhone || ""),
      String(body.dieticianName || ""),
      String(body.preferredHospital || ""),
      String(body.hospitalPhone || ""),
      String(body.spareKeyProtocol || ""),
      body.preActivationChecklist ? JSON.stringify(body.preActivationChecklist) : null,
      clientSigned ? 1 : 0,
      clientSigned ? nowIso : null,
      guarantorSigned ? 1 : 0,
      guarantorSigned ? nowIso : null,
      superAdminSigned ? 1 : 0,
      superAdminSigned ? String(body.superAdminSignedBy || "Super Admin") : null,
      superAdminSigned ? nowIso : null,
      status,
      String(body.notes || ""),
      String(body.createdAt || nowIso),
      nowIso
    );
    const saved = db.prepare("SELECT * FROM client_agreements WHERE id = ?").get(id);
    res.status(201).json({ success: true, agreement: mapAgreementRow(saved) });
  });

  app.patch("/api/agreements/:id", (req, res) => {
    const id = String(req.params.id || "").trim();
    const existing = db.prepare("SELECT * FROM client_agreements WHERE id = ?").get(id) as any;
    if (!existing) return res.status(404).json({ error: "Agreement not found." });
    const body = req.body || {};
    const actorRole = String(req.headers["x-vacs-role"] || body.actorRole || "").trim().toUpperCase();
    if (actorRole !== "SUPERADMIN" && actorRole !== "ADMIN") {
      return res.status(403).json({ error: "FORBIDDEN" });
    }
    const nowIso = new Date().toISOString();
    const clientSigned = body.clientSigned !== undefined ? Boolean(body.clientSigned) : Boolean(existing.client_signed);
    const guarantorSigned = body.guarantorSigned !== undefined ? Boolean(body.guarantorSigned) : Boolean(existing.guarantor_signed);
    const superAdminSigned =
      actorRole === "SUPERADMIN" && body.superAdminSigned !== undefined
        ? Boolean(body.superAdminSigned)
        : Boolean(existing.super_admin_signed);
    const nextStatus = superAdminSigned && clientSigned ? "EXECUTED" : clientSigned || guarantorSigned ? "PENDING_COUNTERSIGN" : "DRAFT";

    db.prepare(`
      UPDATE client_agreements
      SET client_signed = ?,
          client_signed_at = COALESCE(client_signed_at, ?),
          guarantor_signed = ?,
          guarantor_signed_at = COALESCE(guarantor_signed_at, ?),
          super_admin_signed = ?,
          super_admin_signed_by = COALESCE(super_admin_signed_by, ?),
          super_admin_signed_at = COALESCE(super_admin_signed_at, ?),
          checklist_json = COALESCE(?, checklist_json),
          status = ?,
          updated_at = ?
      WHERE id = ?
    `).run(
      clientSigned ? 1 : 0,
      clientSigned ? nowIso : null,
      guarantorSigned ? 1 : 0,
      guarantorSigned ? nowIso : null,
      superAdminSigned ? 1 : 0,
      superAdminSigned ? String(body.superAdminSignedBy || "Super Admin") : null,
      superAdminSigned ? nowIso : null,
      body.preActivationChecklist ? JSON.stringify(body.preActivationChecklist) : null,
      nextStatus,
      nowIso,
      id
    );
    const updated = db.prepare("SELECT * FROM client_agreements WHERE id = ?").get(id);
    res.json({ success: true, agreement: mapAgreementRow(updated) });
  });

  // Nigeria 2026 Rate Card Endpoints (Public Read, Super Admin Write)
  const SERVER_DEFAULT_RATE_CARD = {
    currency: "NGN",
    symbol: "₦",
    updatedAt: "2026-11-29T00:00:00.000Z",
    updatedBy: "VACS Super Admin",
    benchmarks: {
      federalMinWageNgn: 70000,
      imoStatePublicBenchmarkNgn: 104000,
      liveInMarketMinNgn: 120000,
      liveInMarketMaxNgn: 250000,
      targetGrossMarginMinPct: 30.0,
      targetGrossMarginMaxPct: 38.1,
    },
    rankMultipliers: { PCA: 1.0, HCA: 1.15, SCA_I: 1.3, SCA_II: 1.45 },
    tiers: {
      TIER_1: {
        id: "TIER_1",
        name: "Tier 1: Companionship & Errands (Live-Out)",
        shortName: "Tier 1: Companionship",
        baseMonthlyNgn: 100000,
        caregiverMonthlyPayNgn: 65000,
        rnOversightAllocationNgn: 5000,
        scheduleLabel: "Live-Out Daily Companionship & Errands",
        minRank: "PCA",
        popular: false,
      },
      TIER_2: {
        id: "TIER_2",
        name: "Tier 2: Assisted Daily Living & Mobility (Live-Out)",
        shortName: "Tier 2: Assisted Living",
        baseMonthlyNgn: 140000,
        caregiverMonthlyPayNgn: 90000,
        rnOversightAllocationNgn: 8000,
        scheduleLabel: "8-Hour Daytime Live-Out Support",
        minRank: "HCA",
        popular: true,
      },
      TIER_3: {
        id: "TIER_3",
        name: "Tier 3: Intensive Non-Medical Care (Daily / Extended)",
        shortName: "Tier 3: Intensive Care",
        baseMonthlyNgn: 185000,
        caregiverMonthlyPayNgn: 120000,
        rnOversightAllocationNgn: 10000,
        scheduleLabel: "12-Hour Day or Extended Shift Coverage",
        minRank: "SCA_I",
        popular: false,
      },
      TIER_4: {
        id: "TIER_4",
        name: "Tier 4: Continuous 24/7 Live-In Support (Monthly)",
        shortName: "Tier 4: Live-In 24/7",
        baseMonthlyNgn: 240000,
        caregiverMonthlyPayNgn: 155000,
        rnOversightAllocationNgn: 12000,
        scheduleLabel: "Full Monthly 24-Hour Live-In Care",
        minRank: "SCA_I",
        popular: false,
      },
      TIER_5: {
        id: "TIER_5",
        name: "Tier 5: Call-In Standby & Urgent Home Respite (Episodic 24-Hr Live-In)",
        shortName: "Tier 5: Call-In Respite",
        baseMonthlyNgn: 25000,
        caregiverMonthlyPayNgn: 0,
        rnOversightAllocationNgn: 0,
        scheduleLabel: "Monthly Standby Retainer + On-Demand 24-Hr Live-In Care",
        minRank: "HCA",
        popular: false,
      },
    },
    tier5: {
      standbyRetainerMonthlyNgn: 25000,
      standbyCaregiverPayoutNgn: 0,
      standbyVacsReserveNgn: 25000,
      surgeDailyClientNgn: 10500,
      surgeDailyCaregiverPayoutNgn: 6500,
      surgeDailyVacsMarginNgn: 4000,
      minCallOutDays: 3,
      minCallOutClientNgn: 31500,
      minCallOutCaregiverPayoutNgn: 19500,
      minCallOutVacsMarginNgn: 12000,
      weeklyBlockDays: 7,
      weeklyBlockClientNgn: 70000,
      weeklyBlockCaregiverPayoutNgn: 45500,
      weeklyBlockVacsMarginNgn: 24500,
      fullEpisodeDays: 14,
      fullEpisodeClientNgn: 140000,
      fullEpisodeCaregiverPayoutNgn: 91000,
      fullEpisodeVacsMarginNgn: 49000,
      emergencyDeploymentWindow: "2 to 4 hours",
      rotationCycleDays: 7,
    },
    subsistence: {
      dailyFeedingAllowanceNgn: 2500,
      weeklyFeedingAllowanceNgn: 17500,
      requiresPrivateRestingSpace: true,
    },
    billingPolicy: {
      advanceSettlementPct: 100,
      activeBalanceDueHours: 24,
      maxGraceCalendarDays: 3,
      overdueSuspensionHours: 24,
      monthlyLateSurchargePct: 5,
      informalResolutionDays: 7,
      jurisdiction: "Courts of Imo State, Nigeria",
      guarantorEnforcementActive: true,
    },
  };

  app.get("/api/rate-card", (req, res) => {
    const row = db
      .prepare("SELECT value FROM cms_content WHERE key = 'rate_card'")
      .get() as { value: string } | undefined;
    if (!row) {
      return res.json({ rateCard: SERVER_DEFAULT_RATE_CARD });
    }
    try {
      const parsed = JSON.parse(row.value);
      res.json({ rateCard: parsed ? normalizeRateCardConfig(parsed) : SERVER_DEFAULT_RATE_CARD });
    } catch {
      res.json({ rateCard: SERVER_DEFAULT_RATE_CARD });
    }
  });

  app.post("/api/rate-card", (req, res) => {
    const actorRole = String(req.headers["x-vacs-role"] || req.body?.actorRole || "")
      .trim()
      .toUpperCase();
    if (actorRole !== "SUPERADMIN") {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Super Admin can update VACS Nigeria rate card and margin settings.",
      });
    }
    const candidate = req.body?.rateCard || req.body?.value || req.body;
    if (!candidate || typeof candidate !== "object" || !candidate.tiers) {
      return res.status(400).json({
        error: "INVALID_RATE_CARD",
        message: "Valid rateCard payload with tiers is required.",
      });
    }
    const updatedCard = normalizeRateCardConfig({
      ...SERVER_DEFAULT_RATE_CARD,
      ...candidate,
      updatedAt: new Date().toISOString(),
      updatedBy: String(req.body?.updatedBy || "Super Admin"),
    });
    db.prepare("INSERT OR REPLACE INTO cms_content (key, value) VALUES (?, ?)")
      .run("rate_card", JSON.stringify(updatedCard));
    res.json({ success: true, rateCard: updatedCard });
  });

  // CMS Endpoints
  app.get("/api/cms/:key", (req, res) => {
    const row = db.prepare("SELECT value FROM cms_content WHERE key = ?").get(req.params.key) as { value: string } | undefined;
    res.json(row ? JSON.parse(row.value) : null);
  });

  app.post("/api/cms/:key", (req, res) => {
    const { value } = req.body;
    db.prepare("INSERT OR REPLACE INTO cms_content (key, value) VALUES (?, ?)")
      .run(req.params.key, JSON.stringify(value));
    res.json({ success: true });
  });

  // Shifts Tier Blocking
  app.get("/api/training/eligibility/:userId/:tier", (req, res) => {
    const { userId, tier } = req.params;
    const tierLevel = parseInt(tier);
    
    // Check if user has required training
    const progress = db.prepare("SELECT * FROM user_training_progress WHERE user_id = ? AND status = 'COMPLETED'").all(userId);
    // Mock logic: to accept tier 3 shifts, need at least 2 completed modules
    if (tierLevel >= 3 && progress.length < 2) {
      return res.json({ eligible: false, reason: "Incomplete Specialized Training" });
    }
    res.json({ eligible: true });
  });

  // Client Onboarding Process (Route A)
  app.post("/api/clients/register", (req, res) => {
    const { email, password, full_name, lga } = req.body;
    const id = `cli-${Date.now()}`;
    const userId = `uid-${Date.now()}`;
    
    db.transaction(() => {
      db.prepare("INSERT INTO users (id, email, password, role, full_name, status) VALUES (?, ?, ?, 'CLIENT', ?, 'PENDING')")
        .run(userId, email, password, full_name);
      db.prepare("INSERT INTO clients (id, user_id, onboarding_status, lga) VALUES (?, ?, 'DISCOVERY', ?)")
        .run(id, userId, lga);
    })();
    
    res.json({ success: true, userId });
  });

  // Caregiver KYC
  app.post("/api/caregivers/kyc", (req, res) => {
    // Implement logic for Route C
    res.json({ success: true });
  });

  // Shifts
  app.get("/api/shifts", (req, res) => {
    const shifts = db.prepare("SELECT * FROM shifts").all();
    res.json(shifts);
  });

  // Clinical alerts
  app.get("/api/alerts", (req, res) => {
    const alerts = db.prepare("SELECT * FROM clinical_alerts ORDER BY timestamp DESC").all();
    res.json(alerts);
  });

  // Seed Data if empty
  const userCountRow = db.prepare("SELECT COUNT(*) as count FROM users").get() as { count: number };
  const userCount = userCountRow.count;
  if (userCount === 0) {
    db.prepare(`INSERT INTO users (id, email, password, role, full_name, status) VALUES 
      ('admin-1', 'princewill.iwuoha@gmail.com', 'Mastersafe@2027', 'ADMIN', 'Princewill Iwuoha (Super Admin)', 'ACTIVE'),
      ('rn-1', 'rn@vacs.test', 'Mastersafe@2027', 'RN', 'Specialized RN', 'ACTIVE'),
      ('caregiver-1', 'caregiver@vacs.test', 'Mastersafe@2027', 'CAREGIVER', 'Standard Caregiver', 'ACTIVE'),
      ('client-1', 'client@vacs.test', 'Mastersafe@2027', 'CLIENT', 'Care Client', 'ACTIVE')
    `).run();
  }

  db.prepare(`
    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      created_at TEXT NOT NULL
    )
  `).run();

  app.post("/api/newsletter", (req, res) => {
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "Please enter a valid email address." });
    }
    const id = `sub-${Date.now()}`;
    db.prepare(
      "INSERT OR IGNORE INTO newsletter_subscribers (id, email, created_at) VALUES (?, ?, ?)"
    ).run(id, email, new Date().toISOString());
    res.json({ success: true, email });
  });

  // =========================================================================
  // VACS ACADEMY PROGRESS & GEMINI AI CLINICAL MENTOR (NURSE EUNICE)
  // =========================================================================
  db.prepare(`
    CREATE TABLE IF NOT EXISTS academy_progress (
      user_id TEXT PRIMARY KEY,
      assigned_zone TEXT DEFAULT 'New Owerri',
      payload_json TEXT NOT NULL,
      updated_at_iso TEXT NOT NULL
    )
  `).run();

  db.prepare(`
    CREATE TABLE IF NOT EXISTS academy_courses_tiered (
      id TEXT PRIMARY KEY,
      tier_id TEXT NOT NULL,
      tier_number INTEGER NOT NULL,
      order_index INTEGER NOT NULL,
      title TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      is_published INTEGER DEFAULT 1,
      updated_at_iso TEXT NOT NULL
    )
  `).run();

  db.prepare(`
    CREATE TABLE IF NOT EXISTS academy_questions_tiered (
      id TEXT PRIMARY KEY,
      tier_id TEXT NOT NULL,
      course_id TEXT NOT NULL,
      scenario_level TEXT NOT NULL,
      correct_option_key TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      updated_at_iso TEXT NOT NULL
    )
  `).run();

  db.prepare(`
    CREATE TABLE IF NOT EXISTS user_certifications (
      user_id TEXT PRIMARY KEY,
      caregiver_name TEXT,
      user_type TEXT DEFAULT 'STAFF',
      current_rank TEXT NOT NULL,
      highest_certified_level INTEGER DEFAULT 0,
      paid_levels_json TEXT DEFAULT '[]',
      prep_progress_json TEXT DEFAULT '{}',
      certificates_json TEXT DEFAULT '{}',
      unlocked_tiers_json TEXT NOT NULL,
      passed_tiers_json TEXT NOT NULL,
      completed_modules_json TEXT NOT NULL,
      earned_badges_json TEXT NOT NULL,
      verified_shifts_count INTEGER DEFAULT 0,
      critical_infractions INTEGER DEFAULT 0,
      tier3_promotion_approved INTEGER DEFAULT 0,
      tier4_promotion_approved INTEGER DEFAULT 0,
      rn_sign_off_tier4 INTEGER DEFAULT 0,
      promotion_approved_by TEXT,
      promotion_approved_at_iso TEXT,
      cooldowns_json TEXT NOT NULL,
      recent_attempts_json TEXT NOT NULL,
      updated_at_iso TEXT NOT NULL
    )
  `).run();

  // Safe schema migration for existing vacs.db instances
  const certCols = new Set(
    (db.prepare("PRAGMA table_info(user_certifications)").all() as any[]).map((c) => c.name)
  );
  const certMigrations: [string, string][] = [
    ["user_type", "TEXT DEFAULT 'STAFF'"],
    ["highest_certified_level", "INTEGER DEFAULT 0"],
    ["paid_levels_json", "TEXT DEFAULT '[]'"],
    ["full_tuition_paid", "INTEGER DEFAULT 0"],
    ["study_pace", "TEXT DEFAULT 'STANDARD_FOUR_MONTH'"],
    ["pending_penalty_ngn", "INTEGER DEFAULT 0"],
    ["penalty_type", "TEXT"],
    ["penalty_tier_id", "TEXT"],
    ["penalty_reason", "TEXT"],
    ["total_penalties_paid_ngn", "INTEGER DEFAULT 0"],
    ["prep_progress_json", "TEXT DEFAULT '{}'"],
    ["certificates_json", "TEXT DEFAULT '{}'"],
    ["subject_progress_json", "TEXT DEFAULT '{}'"],
    ["subject_overrides_json", "TEXT DEFAULT '{}'"],
    ["enrolled_at_iso", "TEXT"],
  ];
  for (const [col, def] of certMigrations) {
    if (!certCols.has(col)) {
      db.prepare(`ALTER TABLE user_certifications ADD COLUMN ${col} ${def}`).run();
    }
  }

  db.prepare(`
    CREATE TABLE IF NOT EXISTS academy_certificates (
      cert_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      tier_id TEXT NOT NULL,
      level_number INTEGER NOT NULL,
      tier_code TEXT NOT NULL,
      learner_name TEXT NOT NULL,
      user_type TEXT NOT NULL,
      score_pct INTEGER NOT NULL,
      issued_at_iso TEXT NOT NULL,
      issued_at_wat TEXT NOT NULL,
      payload_json TEXT NOT NULL
    )
  `).run();

  db.prepare(`
    CREATE TABLE IF NOT EXISTS academy_tuition_payments (
      reference TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      tier_id TEXT NOT NULL,
      level_number INTEGER NOT NULL,
      amount_ngn INTEGER NOT NULL,
      status TEXT NOT NULL,
      provider TEXT NOT NULL,
      payment_type TEXT DEFAULT 'LEVEL',
      study_pace TEXT,
      created_at_iso TEXT NOT NULL,
      verified_at_iso TEXT
    )
  `).run();

  const paymentCols = new Set(
    (db.prepare("PRAGMA table_info(academy_tuition_payments)").all() as any[]).map((c) => c.name)
  );
  if (!paymentCols.has("payment_type")) {
    db.prepare("ALTER TABLE academy_tuition_payments ADD COLUMN payment_type TEXT DEFAULT 'LEVEL'").run();
  }
  if (!paymentCols.has("study_pace")) {
    db.prepare("ALTER TABLE academy_tuition_payments ADD COLUMN study_pace TEXT").run();
  }

  db.prepare(`
    CREATE TABLE IF NOT EXISTS academy_exam_settings (
      id TEXT PRIMARY KEY,
      exam_open INTEGER DEFAULT 1,
      duration_minutes INTEGER DEFAULT 30,
      pacing_mode TEXT DEFAULT 'FOUR_MONTH',
      days_per_subject INTEGER DEFAULT 5,
      window_note TEXT DEFAULT 'Study one subject each week across the 3-4 month program before taking the final exam.',
      updated_by TEXT,
      updated_at_iso TEXT NOT NULL
    )
  `).run();

  const examSettingCols = new Set(
    (db.prepare("PRAGMA table_info(academy_exam_settings)").all() as any[]).map((c) => c.name)
  );
  if (!examSettingCols.has("pacing_mode")) {
    db.prepare("ALTER TABLE academy_exam_settings ADD COLUMN pacing_mode TEXT DEFAULT 'FOUR_MONTH'").run();
  }
  if (!examSettingCols.has("days_per_subject")) {
    db.prepare("ALTER TABLE academy_exam_settings ADD COLUMN days_per_subject INTEGER DEFAULT 5").run();
  }

  db.prepare(`
    INSERT OR IGNORE INTO academy_exam_settings (
      id, exam_open, duration_minutes, pacing_mode, days_per_subject, window_note, updated_by, updated_at_iso
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    "global",
    1,
    30,
    "FOUR_MONTH",
    5,
    "Study one subject each week across the 3-4 month program before taking the final exam.",
    "Super Admin",
    new Date().toISOString()
  );

  db.prepare(`
    CREATE TABLE IF NOT EXISTS academy_practical_bookings (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      student_name TEXT NOT NULL,
      session_id TEXT NOT NULL,
      session_title TEXT NOT NULL,
      hub TEXT NOT NULL,
      preferred_date TEXT NOT NULL,
      time_window TEXT NOT NULL,
      phone TEXT,
      notes TEXT,
      status TEXT DEFAULT 'SCHEDULED',
      checked_in_by TEXT,
      checked_in_at_iso TEXT,
      created_at_iso TEXT NOT NULL
    )
  `).run();

  const getExamSettings = () => {
    const row = db
      .prepare("SELECT * FROM academy_exam_settings WHERE id = 'global'")
      .get() as any;
    const rawPace = String(row?.pacing_mode || "FOUR_MONTH").toUpperCase();
    const pacingMode: AcademyPacingMode =
      rawPace === "ACCELERATED" || rawPace === "FLEXIBLE" ? rawPace : "FOUR_MONTH";
    const rawDays = Number(row?.days_per_subject ?? 5);
    const daysPerSubject =
      pacingMode === "FLEXIBLE"
        ? 0
        : Number.isFinite(rawDays)
        ? Math.max(0, Math.min(14, Math.round(rawDays)))
        : 5;
    return {
      examOpen: row ? Boolean(row.exam_open) : true,
      durationMinutes: row ? Math.max(5, Math.min(180, Number(row.duration_minutes || 30))) : 30,
      pacingMode,
      daysPerSubject,
      windowNote:
        row?.window_note ||
        "Study one subject each week across the 3-4 month program before taking the final exam.",
      updatedBy: row?.updated_by || "Super Admin",
      updatedAtIso: row?.updated_at_iso || new Date().toISOString(),
    };
  };

  const mintCertificateId = (tierCode: string): string => {
    const year = new Date().getFullYear();
    const hex = crypto.randomBytes(3).toString("hex").toUpperCase();
    const cleanCode = tierCode.replace(/[^A-Z0-9]/g, "");
    return `VACS-${cleanCode}-${year}-${hex}`;
  };

  const seedTieredAcademyData = () => {
    const nowIso = new Date().toISOString();

    // Sync courses exactly with TIERED_ACADEMY_COURSES (4-4-4-5 modules)
    const activeCourseIds = new Set(TIERED_ACADEMY_COURSES.map((c) => c.id));
    const existingCourseIds = (
      db.prepare("SELECT id FROM academy_courses_tiered").all() as any[]
    ).map((r) => r.id);
    for (const oldId of existingCourseIds) {
      if (!activeCourseIds.has(oldId)) {
        db.prepare("DELETE FROM academy_courses_tiered WHERE id = ?").run(oldId);
      }
    }

    const insertCourse = db.prepare(`
      INSERT OR REPLACE INTO academy_courses_tiered (
        id, tier_id, tier_number, order_index, title, payload_json, is_published, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const c of TIERED_ACADEMY_COURSES) {
      insertCourse.run(
        c.id,
        c.tierId,
        c.tierNumber,
        c.orderIndex,
        c.title,
        JSON.stringify(c),
        c.isPublished ? 1 : 0,
        nowIso
      );
    }

    // Sync questions exactly with the 56 pooled non-medical questions
    const activeQuestionIds = new Set(TIERED_ACADEMY_QUESTIONS.map((q) => q.id));
    const existingQIds = (
      db.prepare("SELECT id FROM academy_questions_tiered").all() as any[]
    ).map((r) => r.id);
    for (const oldQId of existingQIds) {
      if (!activeQuestionIds.has(oldQId)) {
        db.prepare("DELETE FROM academy_questions_tiered WHERE id = ?").run(oldQId);
      }
    }

    const insertQ = db.prepare(`
      INSERT OR REPLACE INTO academy_questions_tiered (
        id, tier_id, course_id, scenario_level, correct_option_key, payload_json, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const q of TIERED_ACADEMY_QUESTIONS) {
      insertQ.run(
        q.id,
        q.tierId,
        q.courseId,
        q.scenarioLevel,
        q.correctOptionKey,
        JSON.stringify(q),
        nowIso
      );
    }

    const insertCertIgnore = db.prepare(`
      INSERT OR IGNORE INTO user_certifications (
        user_id, caregiver_name, user_type, current_rank, highest_certified_level,
        paid_levels_json, prep_progress_json, certificates_json,
        unlocked_tiers_json, passed_tiers_json,
        completed_modules_json, earned_badges_json, verified_shifts_count, critical_infractions,
        tier3_promotion_approved, tier4_promotion_approved, rn_sign_off_tier4,
        promotion_approved_by, promotion_approved_at_iso, cooldowns_json, recent_attempts_json, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const t1ModuleIds = TIERED_ACADEMY_COURSES.filter((c) => c.tierId === "TIER_1").map((c) => c.id);
    const t2ModuleIds = TIERED_ACADEMY_COURSES.filter((c) => c.tierId === "TIER_2").map((c) => c.id);
    const issuedWat = formatServerWatTime(Date.now(), false);

    // Caregiver A: Amaka Okafor (Schooling Track) -> Level 1 & 2 certified, Level 3 requires tuition
    const amakaCerts: Partial<Record<AcademyTierId, MintedAcademyCertificate>> = {
      TIER_1: {
        certId: "VACS-PCA-2026-A104F1",
        tierId: "TIER_1",
        levelNumber: 1,
        tierCode: "PCA",
        title: "Level 1: Personal Care Assistant (PCA)",
        learnerName: "Amaka Okafor",
        userId: "caregiver-a-amaka",
        userType: "STAFF",
        scorePct: 93,
        passMarkPct: 80,
        issuedAtIso: nowIso,
        issuedAtWat: issuedWat,
        verificationUrl: "/verify-certificate?ref=VACS-PCA-2026-A104F1",
      },
      TIER_2: {
        certId: "VACS-HCA-2026-B209C4",
        tierId: "TIER_2",
        levelNumber: 2,
        tierCode: "HCA",
        title: "Level 2: Home Care Assistant (HCA)",
        learnerName: "Amaka Okafor",
        userId: "caregiver-a-amaka",
        userType: "STAFF",
        scorePct: 90,
        passMarkPct: 80,
        issuedAtIso: nowIso,
        issuedAtWat: issuedWat,
        verificationUrl: "/verify-certificate?ref=VACS-HCA-2026-B209C4",
      },
    };
    insertCertIgnore.run(
      "caregiver-a-amaka",
      "Amaka Okafor",
      "STAFF",
      "SCA_I",
      2,
      JSON.stringify([1, 2]),
      JSON.stringify({ TIER_1: t1ModuleIds, TIER_2: t2ModuleIds }),
      JSON.stringify(amakaCerts),
      JSON.stringify(["TIER_1", "TIER_2"]),
      JSON.stringify(["TIER_1", "TIER_2"]),
      JSON.stringify([...t1ModuleIds, ...t2ModuleIds]),
      JSON.stringify(["BADGE_TIER_1_FOUNDATION", "BADGE_TIER_2_INTERMEDIATE"]),
      14,
      0,
      1,
      0,
      0,
      "RN Chidinma Eze (Supervisor)",
      nowIso,
      JSON.stringify({}),
      JSON.stringify([]),
      nowIso
    );

    // Caregiver B: Chinedu Eze (Schooling Track) -> Level 1 certified, Level 2 requires tuition
    const chineduCerts: Partial<Record<AcademyTierId, MintedAcademyCertificate>> = {
      TIER_1: {
        certId: "VACS-PCA-2026-C318E2",
        tierId: "TIER_1",
        levelNumber: 1,
        tierCode: "PCA",
        title: "Level 1: Personal Care Assistant (PCA)",
        learnerName: "Chinedu Eze",
        userId: "caregiver-b-chinedu",
        userType: "STAFF",
        scorePct: 86,
        passMarkPct: 80,
        issuedAtIso: nowIso,
        issuedAtWat: issuedWat,
        verificationUrl: "/verify-certificate?ref=VACS-PCA-2026-C318E2",
      },
    };
    insertCertIgnore.run(
      "caregiver-b-chinedu",
      "Chinedu Eze",
      "STAFF",
      "HCA",
      1,
      JSON.stringify([1]),
      JSON.stringify({ TIER_1: t1ModuleIds }),
      JSON.stringify(chineduCerts),
      JSON.stringify(["TIER_1"]),
      JSON.stringify(["TIER_1"]),
      JSON.stringify(t1ModuleIds),
      JSON.stringify(["BADGE_TIER_1_FOUNDATION"]),
      4,
      0,
      0,
      0,
      0,
      null,
      null,
      JSON.stringify({}),
      JSON.stringify([]),
      nowIso
    );

    // Default Entry Trainee (Schooling Track) -> Level 1 starts at tuition paywall
    insertCertIgnore.run(
      "owerri-trainee-default",
      "Entry Trainee (PCA)",
      "STAFF",
      "PCA",
      0,
      JSON.stringify([]),
      JSON.stringify({}),
      JSON.stringify({}),
      JSON.stringify([]),
      JSON.stringify([]),
      JSON.stringify([]),
      JSON.stringify([]),
      0,
      0,
      0,
      0,
      0,
      null,
      null,
      JSON.stringify({}),
      JSON.stringify([]),
      nowIso
    );

    // Normalize legacy pre-seeded [1,2,3,4] free staff tuition on existing DB rows
    const legacySeedNormalize = db.prepare(`
      UPDATE user_certifications
      SET paid_levels_json = ?, unlocked_tiers_json = ?
      WHERE user_id = ? AND paid_levels_json = '[1,2,3,4]'
    `);
    legacySeedNormalize.run(JSON.stringify([1, 2]), JSON.stringify(["TIER_1", "TIER_2"]), "caregiver-a-amaka");
    legacySeedNormalize.run(JSON.stringify([1]), JSON.stringify(["TIER_1"]), "caregiver-b-chinedu");
    legacySeedNormalize.run(JSON.stringify([]), JSON.stringify([]), "owerri-trainee-default");
    db.prepare(`UPDATE user_certifications SET current_rank = 'HCA' WHERE current_rank IN ('HCA_II', 'HCA2')`).run();
    db.prepare(`UPDATE user_certifications SET current_rank = 'PCA' WHERE current_rank IN ('HCA_I', 'HCA1')`).run();

    // Ensure seeded sample certificates are also indexed in academy_certificates
    const insertPublicCert = db.prepare(`
      INSERT OR IGNORE INTO academy_certificates (
        cert_id, user_id, tier_id, level_number, tier_code, learner_name, user_type, score_pct, issued_at_iso, issued_at_wat, payload_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const c of [...Object.values(amakaCerts), ...Object.values(chineduCerts)]) {
      if (c) {
        insertPublicCert.run(
          c.certId,
          c.userId,
          c.tierId,
          c.levelNumber,
          c.tierCode,
          c.learnerName,
          c.userType,
          c.scorePct,
          c.issuedAtIso,
          c.issuedAtWat,
          JSON.stringify(c)
        );
      }
    }
  };

  seedTieredAcademyData();

  const mapCertRow = (row: any): UserCertificationRecord => {
    const parseArr = (val: any) => {
      try {
        const parsed = JSON.parse(val || "[]");
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    };
    const parseObj = (val: any) => {
      try {
        const parsed = JSON.parse(val || "{}");
        return parsed && typeof parsed === "object" ? parsed : {};
      } catch {
        return {};
      }
    };
    const passedTiers: AcademyTierId[] = parseArr(row.passed_tiers_json);
    const highestLevel = deriveHighestCertifiedLevel({
      highestCertifiedLevel: Number(row.highest_certified_level || 0) as 0 | 1 | 2 | 3 | 4,
      passedTiers,
    });
    const completedModuleIds: string[] = parseArr(row.completed_modules_json);
    const prepObj = parseObj(row.prep_progress_json);
    const subjectProgressObj = parseObj(row.subject_progress_json);
    const subjectOverridesObj = parseObj(row.subject_overrides_json);
    // Sync prepProgress & subjectProgress with completedModuleIds for older records
    for (const tierDef of ACADEMY_TIERS) {
      const tierModuleIds = TIERED_ACADEMY_COURSES.filter((c) => c.tierId === tierDef.tierId).map((c) => c.id);
      const fromFlat = completedModuleIds.filter((id) => tierModuleIds.includes(id));
      const existingList = Array.isArray(prepObj[tierDef.tierId]) ? prepObj[tierDef.tierId] : [];
      prepObj[tierDef.tierId] = Array.from(new Set([...existingList, ...fromFlat]));
    }
    for (const modId of completedModuleIds) {
      if (!subjectProgressObj[modId]) {
        subjectProgressObj[modId] = {
          chaptersRead: ["c1", "c2", "c3"],
          practicePassed: true,
          bestPracticePct: 100,
          completedAtIso: row.updated_at_iso,
        };
      }
    }

    const rawStudyPace = String(row.study_pace || "STANDARD_FOUR_MONTH").toUpperCase();
    const studyPace: LearnerStudyPace =
      rawStudyPace === "EXPRESS_TWO_DAY" ? "EXPRESS_TWO_DAY" : "STANDARD_FOUR_MONTH";
    const paidLevels = parseArr(row.paid_levels_json)
      .map(Number)
      .filter((n) => [1, 2, 3, 4].includes(n)) as AcademyTierNumber[];
    const fullTuitionPaid =
      Boolean(row.full_tuition_paid) ||
      ([1, 2, 3, 4] as AcademyTierNumber[]).every((lvl) => paidLevels.includes(lvl));

    return {
      userId: row.user_id,
      caregiverName: row.caregiver_name || row.user_id,
      userType: normalizeAcademyUserType(row.user_type),
      currentRank: normalizeToAcademyRank(row.current_rank),
      highestCertifiedLevel: highestLevel,
      paidLevels,
      fullTuitionPaid,
      studyPace,
      pendingPenaltyNgn: Math.max(0, Number(row.pending_penalty_ngn || 0)),
      penaltyType: (row.penalty_type as AcademyPenaltyType) || null,
      penaltyTierId: (row.penalty_tier_id as AcademyTierId) || null,
      penaltyReason: row.penalty_reason || null,
      totalPenaltiesPaidNgn: Math.max(0, Number(row.total_penalties_paid_ngn || 0)),
      prepProgress: prepObj,
      certificates: parseObj(row.certificates_json),
      unlockedTiers: parseArr(row.unlocked_tiers_json),
      passedTiers,
      completedModuleIds,
      earnedBadges: parseArr(row.earned_badges_json),
      verifiedShiftsCount: Number(row.verified_shifts_count || 0),
      criticalInfractions: Number(row.critical_infractions || 0),
      tier3PromotionApproved: Boolean(row.tier3_promotion_approved),
      tier4PromotionApproved: Boolean(row.tier4_promotion_approved),
      rnSignOffTier4: Boolean(row.rn_sign_off_tier4),
      promotionApprovedBy: row.promotion_approved_by || null,
      promotionApprovedAtIso: row.promotion_approved_at_iso || null,
      cooldowns: parseObj(row.cooldowns_json),
      recentAttempts: parseArr(row.recent_attempts_json),
      enrolledAtIso: row.enrolled_at_iso || row.updated_at_iso,
      subjectProgress: subjectProgressObj,
      subjectUnlockOverrides: subjectOverridesObj,
      updatedAtIso: row.updated_at_iso,
    };
  };

  const getOrCreateCertRecord = (
    userId: string,
    hintName?: string,
    hintRank?: string,
    hintUserType?: AcademyUserType
  ): UserCertificationRecord => {
    const existing = db
      .prepare("SELECT * FROM user_certifications WHERE user_id = ?")
      .get(userId) as any;
    if (existing) {
      const mapped = mapCertRow(existing);
      if (hintName && mapped.caregiverName === mapped.userId && hintName.trim()) {
        mapped.caregiverName = hintName.trim().slice(0, 120);
        saveCertRecord(mapped);
      }
      return mapped;
    }

    const nowIso = new Date().toISOString();
    const userType: AcademyUserType = hintUserType === "PUBLIC" ? "PUBLIC" : "STAFF";
    const normRank = userType === "PUBLIC" ? "PCA" : normalizeToAcademyRank(hintRank);
    const unlocked: AcademyTierId[] = [];
    const passed: AcademyTierId[] = [];
    const initialPaidLevels: AcademyTierNumber[] = [];
    const badges: string[] = [];
    let highestLevel: 0 | 1 | 2 | 3 | 4 = 0;

    if (userType === "STAFF") {
      if (normRank === "HCA") {
        passed.push("TIER_1");
        unlocked.push("TIER_1");
        initialPaidLevels.push(1);
        badges.push("BADGE_TIER_1_FOUNDATION");
        highestLevel = 1;
      } else if (normRank === "SCA_I") {
        passed.push("TIER_1", "TIER_2");
        unlocked.push("TIER_1", "TIER_2");
        initialPaidLevels.push(1, 2);
        badges.push("BADGE_TIER_1_FOUNDATION", "BADGE_TIER_2_INTERMEDIATE");
        highestLevel = 2;
      } else if (normRank === "SCA_II") {
        passed.push("TIER_1", "TIER_2", "TIER_3");
        unlocked.push("TIER_1", "TIER_2", "TIER_3");
        initialPaidLevels.push(1, 2, 3);
        badges.push(
          "BADGE_TIER_1_FOUNDATION",
          "BADGE_TIER_2_INTERMEDIATE",
          "BADGE_TIER_3_ADVANCED_SCA1"
        );
        highestLevel = 3;
      }
    }

    db.prepare(`
      INSERT INTO user_certifications (
        user_id, caregiver_name, user_type, current_rank, highest_certified_level,
        paid_levels_json, prep_progress_json, certificates_json,
        unlocked_tiers_json, passed_tiers_json,
        completed_modules_json, earned_badges_json, verified_shifts_count, critical_infractions,
        tier3_promotion_approved, tier4_promotion_approved, rn_sign_off_tier4,
        promotion_approved_by, promotion_approved_at_iso, cooldowns_json, recent_attempts_json, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      userId,
      String(hintName || userId).slice(0, 120),
      userType,
      normRank,
      highestLevel,
      JSON.stringify(initialPaidLevels),
      JSON.stringify({}),
      JSON.stringify({}),
      JSON.stringify(unlocked),
      JSON.stringify(passed),
      JSON.stringify([]),
      JSON.stringify(badges),
      normRank === "SCA_II" ? 25 : normRank === "SCA_I" ? 10 : 0,
      0,
      normRank === "SCA_I" || normRank === "SCA_II" ? 1 : 0,
      normRank === "SCA_II" ? 1 : 0,
      normRank === "SCA_II" ? 1 : 0,
      null,
      null,
      JSON.stringify({}),
      JSON.stringify([]),
      nowIso
    );
    const created = db
      .prepare("SELECT * FROM user_certifications WHERE user_id = ?")
      .get(userId) as any;
    return mapCertRow(created);
  };

  const saveCertRecord = (cert: UserCertificationRecord) => {
    const nowIso = new Date().toISOString();
    cert.updatedAtIso = nowIso;
    if (!cert.enrolledAtIso) cert.enrolledAtIso = nowIso;
    cert.highestCertifiedLevel = deriveHighestCertifiedLevel(cert);
    const paidLevelsUnique = Array.from(new Set(cert.paidLevels || []));
    const isFullPaid =
      Boolean(cert.fullTuitionPaid) ||
      ([1, 2, 3, 4] as AcademyTierNumber[]).every((lvl) => paidLevelsUnique.includes(lvl));
    cert.fullTuitionPaid = isFullPaid;

    db.prepare(`
      INSERT OR REPLACE INTO user_certifications (
        user_id, caregiver_name, user_type, current_rank, highest_certified_level,
        paid_levels_json, full_tuition_paid, study_pace,
        pending_penalty_ngn, penalty_type, penalty_tier_id, penalty_reason, total_penalties_paid_ngn,
        prep_progress_json, certificates_json,
        unlocked_tiers_json, passed_tiers_json,
        completed_modules_json, earned_badges_json, verified_shifts_count, critical_infractions,
        tier3_promotion_approved, tier4_promotion_approved, rn_sign_off_tier4,
        promotion_approved_by, promotion_approved_at_iso, cooldowns_json, recent_attempts_json,
        subject_progress_json, subject_overrides_json, enrolled_at_iso, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      cert.userId,
      cert.caregiverName || cert.userId,
      normalizeAcademyUserType(cert.userType),
      cert.currentRank,
      cert.highestCertifiedLevel,
      JSON.stringify(paidLevelsUnique),
      isFullPaid ? 1 : 0,
      cert.studyPace === "EXPRESS_TWO_DAY" ? "EXPRESS_TWO_DAY" : "STANDARD_FOUR_MONTH",
      Math.max(0, Number(cert.pendingPenaltyNgn || 0)),
      cert.penaltyType || null,
      cert.penaltyTierId || null,
      cert.penaltyReason || null,
      Math.max(0, Number(cert.totalPenaltiesPaidNgn || 0)),
      JSON.stringify(cert.prepProgress || {}),
      JSON.stringify(cert.certificates || {}),
      JSON.stringify(Array.from(new Set(cert.unlockedTiers || []))),
      JSON.stringify(Array.from(new Set(cert.passedTiers || []))),
      JSON.stringify(Array.from(new Set(cert.completedModuleIds || []))),
      JSON.stringify(Array.from(new Set(cert.earnedBadges || []))),
      Number(cert.verifiedShiftsCount || 0),
      Number(cert.criticalInfractions || 0),
      cert.tier3PromotionApproved ? 1 : 0,
      cert.tier4PromotionApproved ? 1 : 0,
      cert.rnSignOffTier4 ? 1 : 0,
      cert.promotionApprovedBy || null,
      cert.promotionApprovedAtIso || null,
      JSON.stringify(cert.cooldowns || {}),
      JSON.stringify((cert.recentAttempts || []).slice(0, 20)),
      JSON.stringify(cert.subjectProgress || {}),
      JSON.stringify(cert.subjectUnlockOverrides || {}),
      cert.enrolledAtIso,
      nowIso
    );
  };

  const syncExpressWindowPenaltyIfNeeded = (cert: UserCertificationRecord, nowMs: number) => {
    if (cert.studyPace !== "EXPRESS_TWO_DAY") return;
    if (Number(cert.pendingPenaltyNgn || 0) > 0) return;

    const maxWindowMs = (2 * 24 + EXPRESS_GRACE_HOURS) * 3600 * 1000;
    for (const t of ACADEMY_TIERS) {
      const statuses = evaluateTierSubjects(t.tierId, cert, {
        pacingMode: "ACCELERATED",
        daysPerSubject: 2,
        nowMs,
      });
      for (const s of statuses) {
        if (s.state !== "OPEN") continue;
        if (cert.subjectUnlockOverrides?.[s.courseId]) continue;
        const startedIso = cert.subjectProgress?.[s.courseId]?.startedAtIso;
        if (!startedIso) continue;
        const startedMs = Date.parse(startedIso);
        if (!Number.isNaN(startedMs) && nowMs - startedMs > maxWindowMs) {
          const unitTitle = STUDY_LIBRARY_UNITS[s.courseId]?.subjectSummary
            ? TIERED_ACADEMY_COURSES.find((c) => c.id === s.courseId)?.title || s.courseId
            : s.courseId;
          cert.pendingPenaltyNgn = EXPRESS_MISSED_WINDOW_PENALTY_NGN;
          cert.penaltyType = "EXPRESS_LATE_WINDOW";
          cert.penaltyTierId = t.tierId;
          cert.penaltyReason = `Express 2-day window expired on "${unitTitle}". Pay ₦${EXPRESS_MISSED_WINDOW_PENALTY_NGN.toLocaleString(
            "en-NG"
          )} extension fee to reset your 2-day timer.`;
          saveCertRecord(cert);
          return;
        }
      }
    }
  };

  app.get("/api/academy/exam-settings", (_req, res) => {
    res.json({ settings: getExamSettings() });
  });

  app.post("/api/academy/exam-settings", (req, res) => {
    const roleHeader = String(req.headers["x-vacs-role"] || "").toUpperCase();
    if (roleHeader !== "SUPERADMIN" && roleHeader !== "RN") {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Super Admin or Nurse Supervisors can change exam or study pace settings.",
      });
    }
    const current = getExamSettings();
    const examOpen =
      typeof req.body?.examOpen === "boolean" ? req.body.examOpen : current.examOpen;
    const rawMins = Number(req.body?.durationMinutes ?? current.durationMinutes);
    const durationMinutes = Number.isFinite(rawMins)
      ? Math.max(5, Math.min(180, Math.round(rawMins)))
      : current.durationMinutes;

    const rawPace = String(req.body?.pacingMode ?? current.pacingMode).toUpperCase();
    const pacingMode: AcademyPacingMode =
      rawPace === "ACCELERATED" || rawPace === "FLEXIBLE" || rawPace === "FOUR_MONTH"
        ? (rawPace as AcademyPacingMode)
        : current.pacingMode;
    let daysPerSubject = current.daysPerSubject;
    if (req.body?.daysPerSubject !== undefined) {
      const parsedDays = Number(req.body.daysPerSubject);
      daysPerSubject = Number.isFinite(parsedDays) ? Math.max(0, Math.min(14, Math.round(parsedDays))) : current.daysPerSubject;
    } else if (req.body?.pacingMode !== undefined) {
      daysPerSubject = pacingMode === "FOUR_MONTH" ? 5 : pacingMode === "ACCELERATED" ? 2 : 0;
    }

    const windowNote = String(req.body?.windowNote ?? current.windowNote).trim().slice(0, 280);
    const updatedBy = String(req.body?.updatedBy || roleHeader).trim().slice(0, 120);
    const nowIso = new Date().toISOString();

    db.prepare(`
      INSERT OR REPLACE INTO academy_exam_settings (
        id, exam_open, duration_minutes, pacing_mode, days_per_subject, window_note, updated_by, updated_at_iso
      ) VALUES ('global', ?, ?, ?, ?, ?, ?, ?)
    `).run(examOpen ? 1 : 0, durationMinutes, pacingMode, daysPerSubject, windowNote, updatedBy, nowIso);

    res.json({ success: true, settings: getExamSettings() });
  });

  app.get("/api/academy/curriculum/:userId", (req, res) => {
    const userId = String(req.params.userId || "").trim().slice(0, 128);
    if (!userId) return res.status(400).json({ error: "userId required" });

    const hintName = typeof req.query.name === "string" ? req.query.name : undefined;
    const hintRank = typeof req.query.rank === "string" ? req.query.rank : undefined;
    const hintUserType =
      typeof req.query.userType === "string"
        ? normalizeAcademyUserType(req.query.userType)
        : undefined;
    const cert = getOrCreateCertRecord(userId, hintName, hintRank, hintUserType);
    const nowMs = Date.now();
    const settings = getExamSettings();
    syncExpressWindowPenaltyIfNeeded(cert, nowMs);
    const effectivePace = resolveEffectiveLearnerPacing(cert, settings);

    const tiers = ACADEMY_TIERS.map((def) => {
      const evaluation = getTierAccessEvaluation(def.tierId, cert, nowMs);
      return {
        ...def,
        ...evaluation,
      };
    });

    // Keep unlockedTiers synchronized with live server evaluation
    cert.unlockedTiers = tiers.filter((t) => t.unlocked).map((t) => t.tierId);
    const unlockedSet = new Set<AcademyTierId>(cert.unlockedTiers);

    const courses = db
      .prepare("SELECT payload_json FROM academy_courses_tiered WHERE is_published = 1 ORDER BY tier_number ASC, order_index ASC")
      .all()
      .map((r: any) => JSON.parse(r.payload_json));

    const allQuestions = db
      .prepare("SELECT payload_json FROM academy_questions_tiered")
      .all()
      .map((r: any) => JSON.parse(r.payload_json));

    // Strip exam questions completely for locked/unpaid tiers, and never expose answer keys
    const questionsByTier: Record<string, any[]> = {
      TIER_1: [],
      TIER_2: [],
      TIER_3: [],
      TIER_4: [],
    };
    for (const q of allQuestions) {
      if (unlockedSet.has(q.tierId) && questionsByTier[q.tierId]) {
        questionsByTier[q.tierId].push({
          id: q.id,
          tierId: q.tierId,
          courseId: q.courseId,
          topicLabel: q.topicLabel,
          scenarioLevel: q.scenarioLevel,
          questionText: q.questionText,
          options: q.options,
        });
      }
    }

    const subjectStatusesByTier: Record<string, any[]> = {};
    for (const t of ACADEMY_TIERS) {
      subjectStatusesByTier[t.tierId] = evaluateTierSubjects(t.tierId, cert, {
        pacingMode: effectivePace.pacingMode,
        daysPerSubject: effectivePace.daysPerSubject,
        nowMs,
      });
    }

    res.json({
      certification: cert,
      tiers,
      courses,
      questionsByTier,
      examSettings: {
        ...settings,
        pacingMode: effectivePace.pacingMode,
        daysPerSubject: effectivePace.daysPerSubject,
        learnerStudyPace: cert.studyPace || "STANDARD_FOUR_MONTH",
      },
      fullTuitionSummary: getFullProgramBalanceNgn(cert),
      penaltyPolicy: {
        fullProgramTuitionNgn: FULL_PROGRAM_TUITION_NGN,
        examRetakePenaltyNgn: EXAM_RETAKE_PENALTY_NGN,
        expressMissedWindowPenaltyNgn: EXPRESS_MISSED_WINDOW_PENALTY_NGN,
        expressDaysPerSubject: 2,
      },
      studyLibrary: sanitizeStudyLibraryForClient(),
      subjectStatusesByTier,
      paystackConfigured: Boolean(process.env.PAYSTACK_SECRET_KEY),
    });
  });

  // Allow learner or supervisor to update personal Express (2-day/subject) vs Standard (5-day/subject) Study Pace
  app.post("/api/academy/study-pace/:userId", (req, res) => {
    const userId = String(req.params.userId || "").trim().slice(0, 128);
    const requestedPace = String(req.body?.studyPace || "").toUpperCase();
    if (!userId || !["STANDARD_FOUR_MONTH", "EXPRESS_TWO_DAY"].includes(requestedPace)) {
      return res.status(400).json({
        error: "INVALID_STUDY_PACE",
        message: "Choose either Standard (5 days/subject) or Express (2 days/subject).",
      });
    }

    const cert = getOrCreateCertRecord(userId);
    cert.studyPace = requestedPace as LearnerStudyPace;
    saveCertRecord(cert);

    res.json({
      success: true,
      studyPace: cert.studyPace,
      certification: cert,
      message:
        cert.studyPace === "EXPRESS_TWO_DAY"
          ? "Express Study Pace active: subjects unlock every 2 days."
          : "Standard 3–4 Month Pace active: subjects unlock every 5 days.",
    });
  });

  // Live Tuition Check pulled whenever a learner enters any Classroom level
  app.get("/api/academy/classroom/check/:userId/:tierId", (req, res) => {
    const userId = String(req.params.userId || "").trim().slice(0, 128);
    const tierId = String(req.params.tierId || "").toUpperCase() as AcademyTierId;
    const tierDef = ACADEMY_TIERS.find((t) => t.tierId === tierId);
    if (!userId || !tierDef) {
      return res.status(400).json({ error: "Valid userId and tierId are required." });
    }

    const hintName = typeof req.query.name === "string" ? req.query.name : undefined;
    const hintUserType =
      typeof req.query.userType === "string"
        ? normalizeAcademyUserType(req.query.userType)
        : undefined;
    const cert = getOrCreateCertRecord(userId, hintName, undefined, hintUserType);
    const nowMs = Date.now();
    syncExpressWindowPenaltyIfNeeded(cert, nowMs);

    // Cross-verify against academy_tuition_payments table (single level OR full ₦240,000 program)
    const paidRow = db
      .prepare(
        "SELECT reference FROM academy_tuition_payments WHERE user_id = ? AND (tier_id = ? OR tier_id = 'FULL_PROGRAM') AND status = 'PAID' LIMIT 1"
      )
      .get(userId, tierId) as any;
    if (paidRow && !cert.paidLevels.includes(tierDef.tierNumber)) {
      cert.paidLevels.push(tierDef.tierNumber);
      if (!cert.unlockedTiers.includes(tierId)) cert.unlockedTiers.push(tierId);
      saveCertRecord(cert);
    }

    const evaluation = getTierAccessEvaluation(tierId, cert, nowMs);
    if (!evaluation.tuitionPaid) {
      return res.json({
        allowed: false,
        tuitionPaid: false,
        prerequisiteMet: evaluation.prerequisiteMet,
        tierId: tierDef.tierId,
        tierNumber: tierDef.tierNumber,
        shortName: tierDef.shortName,
        tierTitle: tierDef.title,
        tuitionRequiredNgn: evaluation.tuitionRequiredNgn,
        fullProgramBalanceNgn: getFullProgramBalanceNgn(cert).remainingBalanceNgn,
        pendingPenaltyNgn: cert.pendingPenaltyNgn || 0,
        penaltyReason: cert.penaltyReason || null,
        studyPace: cert.studyPace || "STANDARD_FOUR_MONTH",
        state: evaluation.state,
        reason: "TUITION_UNPAID",
        message: "You haven't paid this tuition fee to access this class.",
      });
    }

    if (!evaluation.prerequisiteMet) {
      return res.json({
        allowed: false,
        tuitionPaid: true,
        prerequisiteMet: false,
        tierId: tierDef.tierId,
        tierNumber: tierDef.tierNumber,
        shortName: tierDef.shortName,
        tierTitle: tierDef.title,
        tuitionRequiredNgn: evaluation.tuitionRequiredNgn,
        fullProgramBalanceNgn: getFullProgramBalanceNgn(cert).remainingBalanceNgn,
        pendingPenaltyNgn: cert.pendingPenaltyNgn || 0,
        penaltyReason: cert.penaltyReason || null,
        studyPace: cert.studyPace || "STANDARD_FOUR_MONTH",
        state: evaluation.state,
        reason: "PREREQUISITE_REQUIRED",
        message: evaluation.blockers[0] || `Complete Level ${tierDef.tierNumber - 1} first.`,
      });
    }

    return res.json({
      allowed: true,
      tuitionPaid: true,
      prerequisiteMet: true,
      tierId: tierDef.tierId,
      tierNumber: tierDef.tierNumber,
      shortName: tierDef.shortName,
      tierTitle: tierDef.title,
      tuitionRequiredNgn: evaluation.tuitionRequiredNgn,
      fullProgramBalanceNgn: getFullProgramBalanceNgn(cert).remainingBalanceNgn,
      pendingPenaltyNgn: cert.pendingPenaltyNgn || 0,
      penaltyReason: cert.penaltyReason || null,
      studyPace: cert.studyPace || "STANDARD_FOUR_MONTH",
      state: evaluation.state,
      reason: "ACCESS_GRANTED",
      message: `${tierDef.title} tuition confirmed. Classroom unlocked.`,
    });
  });

  // Unified Schooling System Paystack Tuition, Full ₦240,000 Program & Penalty Checkout
  app.post("/api/academy/tuition/initialize", async (req, res) => {
    const userId = String(req.body?.userId || "").trim().slice(0, 128);
    const rawTierId = String(req.body?.tierId || "").toUpperCase();
    const rawPaymentType = String(req.body?.paymentType || "").toUpperCase();
    const requestedStudyPace = String(req.body?.studyPace || "").toUpperCase();
    const email = String(req.body?.email || `${userId}@academy.visitingangels.com.ng`)
      .trim()
      .slice(0, 180);

    const paymentType: "FULL_PROGRAM" | "PENALTY" | "LEVEL" =
      rawPaymentType === "FULL_PROGRAM" || rawTierId === "FULL_PROGRAM"
        ? "FULL_PROGRAM"
        : rawPaymentType === "PENALTY" || rawTierId === "PENALTY"
        ? "PENALTY"
        : "LEVEL";

    if (!userId) {
      return res.status(400).json({ error: "Valid userId is required." });
    }

    const cert = getOrCreateCertRecord(
      userId,
      req.body?.learnerName,
      undefined,
      req.body?.userType ? normalizeAcademyUserType(req.body.userType) : "PUBLIC"
    );
    const nowMs = Date.now();
    syncExpressWindowPenaltyIfNeeded(cert, nowMs);

    let amountNgn = 0;
    let tierIdForRecord = rawTierId;
    let levelNumberForRecord = 0;
    let titleForCheckout = "";
    let paceToApply: LearnerStudyPace | null =
      requestedStudyPace === "EXPRESS_TWO_DAY"
        ? "EXPRESS_TWO_DAY"
        : requestedStudyPace === "STANDARD_FOUR_MONTH"
        ? "STANDARD_FOUR_MONTH"
        : null;

    if (paymentType === "FULL_PROGRAM") {
      const balance = getFullProgramBalanceNgn(cert);
      if (balance.allLevelsPaid || balance.remainingBalanceNgn <= 0) {
        if (paceToApply && cert.studyPace !== paceToApply) {
          cert.studyPace = paceToApply;
          saveCertRecord(cert);
        }
        return res.json({
          success: true,
          alreadyPaid: true,
          message: "Full 4-level tuition (₦240,000) is already covered.",
          certification: cert,
        });
      }
      amountNgn = balance.remainingBalanceNgn;
      tierIdForRecord = "FULL_PROGRAM";
      levelNumberForRecord = 0;
      paceToApply = paceToApply || "EXPRESS_TWO_DAY";
      titleForCheckout =
        amountNgn === FULL_PROGRAM_TUITION_NGN
          ? `Full 4-Level Tuition (${paceToApply === "EXPRESS_TWO_DAY" ? "Express 2-Day Pace" : "Standard Pace"})`
          : `Complete Remaining Full Tuition Balance`;
    } else if (paymentType === "PENALTY") {
      const penaltyDue = Math.max(0, Number(cert.pendingPenaltyNgn || 0));
      if (penaltyDue <= 0) {
        return res.status(400).json({
          error: "NO_PENALTY_DUE",
          message: "You have no pending penalty fee right now.",
        });
      }
      amountNgn = penaltyDue;
      tierIdForRecord = "PENALTY";
      levelNumberForRecord = 99;
      titleForCheckout =
        cert.penaltyType === "EXPRESS_LATE_WINDOW"
          ? "Express 2-Day Window Extension Penalty Fee"
          : "Exam Retake & Cooldown Clearance Penalty Fee";
    } else {
      const tierDef = ACADEMY_TIERS.find((t) => t.tierId === rawTierId);
      if (!tierDef) {
        return res.status(400).json({ error: "Valid tierId is required." });
      }
      const evaluation = getTierAccessEvaluation(tierDef.tierId, cert, nowMs);
      if (!evaluation.prerequisiteMet) {
        return res.status(403).json({
          error: "PREREQUISITE_REQUIRED",
          message:
            evaluation.blockers[0] ||
            "Complete the previous level before unlocking this level, or pay Full Tuition (₦240,000) upfront.",
        });
      }
      if (evaluation.tuitionPaid) {
        return res.json({
          success: true,
          alreadyPaid: true,
          message: `${tierDef.title} tuition is already unlocked.`,
          certification: cert,
        });
      }
      amountNgn = tierDef.publicTuitionNgn;
      tierIdForRecord = tierDef.tierId;
      levelNumberForRecord = tierDef.tierNumber;
      titleForCheckout = tierDef.title;
    }

    // Apply 5% first-time referral discount for referred public students (not for staff or penalties)
    let originalAmountNgn = amountNgn;
    let referralDiscountNgn = 0;
    let appliedRefHandle: string | null = null;
    if (cert.userType !== "STAFF" && paymentType !== "PENALTY" && amountNgn > 0) {
      const incomingRef = normHandle(String(req.body?.referralHandle || ""));
      if (incomingRef) {
        createOrAttributeReferral({
          handleUsed: incomingRef,
          refereeUid: userId,
          refereeName: req.body?.learnerName || cert.caregiverName,
          refereeEmail: email,
          programType: "ACADEMY",
        });
      }
      const refProf = db
        .prepare("SELECT * FROM user_referrals_profile WHERE uid = ?")
        .get(userId) as any;
      const pendingRef = db
        .prepare(
          "SELECT * FROM referrals WHERE referee_uid = ? AND program_type = 'ACADEMY' AND status != 'VOIDED' ORDER BY created_at_iso DESC LIMIT 1"
        )
        .get(userId) as any;
      if (
        pendingRef &&
        (!refProf || Number(refProf.first_purchase_discount_used || 0) === 0) &&
        Number(pendingRef.cycles_paid || 0) === 0
      ) {
        referralDiscountNgn = Math.round(amountNgn * 0.05);
        amountNgn = Math.max(0, amountNgn - referralDiscountNgn);
        appliedRefHandle = pendingRef.referrer_handle;
        db.prepare("UPDATE referrals SET discount_applied_ngn = ? WHERE id = ?").run(
          referralDiscountNgn,
          pendingRef.id
        );
      }
    }

    const codePrefix =
      paymentType === "FULL_PROGRAM"
        ? "FULL"
        : paymentType === "PENALTY"
        ? "PEN"
        : tierIdForRecord.replace(/[^A-Z0-9]/g, "");

    const nameSlug = String(req.body?.learnerName || cert.caregiverName || userId || "STUDENT")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 10) || "STUDENT";
    const randomSuffix = crypto.randomBytes(2).toString("hex").toUpperCase();
    const reference = `VACS-ACA-${codePrefix}-${nameSlug}-${randomSuffix}`;
    const nowIso = new Date().toISOString();
    const secretKey = process.env.PAYSTACK_SECRET_KEY;

    if (secretKey) {
      try {
        const origin = req.headers.origin || process.env.APP_URL || "https://visitingangels.com.ng";
        const defaultReturn = cert.userType === "PUBLIC" ? "/portal/student/tuition" : "/dashboard/academy";
        const requestedReturn =
          typeof req.body?.returnPath === "string" &&
          req.body.returnPath.startsWith("/") &&
          !req.body.returnPath.startsWith("//")
            ? req.body.returnPath.split("?")[0].split("#")[0]
            : defaultReturn;
        const callbackUrl = `${origin}/callback?returnPath=${encodeURIComponent(
          requestedReturn
        )}&tierId=${encodeURIComponent(tierIdForRecord)}`;
        const psResp = await fetch("https://api.paystack.co/transaction/initialize", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${secretKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email,
            amount: amountNgn * 100,
            currency: "NGN",
            channels: ["card", "bank", "ussd", "bank_transfer", "mobile_money"],
            reference,
            callback_url: callbackUrl,
            metadata: {
              userId,
              tierId: tierIdForRecord,
              levelNumber: levelNumberForRecord,
              paymentType,
              studyPace: paceToApply,
            },
          }),
        });
        const psData = (await psResp.json()) as any;
        if (!psResp.ok || !psData?.status || !psData?.data?.authorization_url) {
          return res.status(502).json({
            error: "PAYSTACK_INIT_FAILED",
            message: psData?.message || "Could not start Paystack payment session.",
          });
        }

        db.prepare(`
          INSERT INTO academy_tuition_payments (
            reference, user_id, tier_id, level_number, amount_ngn, status, provider, payment_type, study_pace, created_at_iso
          ) VALUES (?, ?, ?, ?, ?, 'PENDING', 'PAYSTACK_LIVE', ?, ?, ?)
        `).run(
          reference,
          userId,
          tierIdForRecord,
          levelNumberForRecord,
          amountNgn,
          paymentType,
          paceToApply,
          nowIso
        );

        return res.json({
          success: true,
          mode: "PAYSTACK_LIVE",
          reference,
          authorizationUrl: psData.data.authorization_url,
          amountNgn,
          tierId: tierIdForRecord,
          paymentType,
          levelNumber: levelNumberForRecord,
          tierTitle: titleForCheckout,
          studyPace: paceToApply,
          manualPaymentDetails: {
            bankName: "United Bank for Africa (UBA)",
            accountName: "VISITING ANGELS CAREGIVER SOLUTIONS",
            accountNumber: "1032081414",
            reference,
            amountNgn,
          },
          originalAmountNgn,
          referralDiscountNgn,
          referredByHandle: appliedRefHandle,
        });
      } catch (err: any) {
        return res.status(502).json({
          error: "PAYSTACK_NETWORK_ERROR",
          message: err?.message || "Failed to reach Paystack gateway.",
        });
      }
    }

    // Server-verified Paystack Sandbox / Preview Checkout when PAYSTACK_SECRET_KEY is not configured
    db.prepare(`
      INSERT INTO academy_tuition_payments (
        reference, user_id, tier_id, level_number, amount_ngn, status, provider, payment_type, study_pace, created_at_iso
      ) VALUES (?, ?, ?, ?, ?, 'PENDING', 'VACS_PAYSTACK_PREVIEW', ?, ?, ?)
    `).run(
      reference,
      userId,
      tierIdForRecord,
      levelNumberForRecord,
      amountNgn,
      paymentType,
      paceToApply,
      nowIso
    );

    return res.json({
      success: true,
      mode: "PREVIEW_CHECKOUT",
      reference,
      amountNgn,
      originalAmountNgn,
      referralDiscountNgn,
      referredByHandle: appliedRefHandle,
      tierId: tierIdForRecord,
      paymentType,
      levelNumber: levelNumberForRecord,
      tierTitle: titleForCheckout,
      studyPace: paceToApply,
    });
  });

  app.post("/api/academy/tuition/verify", async (req, res) => {
    const userId = String(req.body?.userId || "").trim().slice(0, 128);
    const reference = String(req.body?.reference || "").trim().slice(0, 128);
    if (!userId || !reference) {
      return res.status(400).json({ error: "userId and reference are required." });
    }

    const row = db
      .prepare("SELECT * FROM academy_tuition_payments WHERE reference = ? AND user_id = ?")
      .get(reference, userId) as any;
    if (!row) {
      return res.status(404).json({
        error: "PAYMENT_NOT_FOUND",
        message: "No matching tuition checkout reference found for this learner.",
      });
    }

    const rowPaymentType = String(row.payment_type || "LEVEL").toUpperCase();
    const rowTierId = String(row.tier_id || "");

    if (row.status === "PAID") {
      const cert = await applyTuitionPaymentToCertAndSync(userId, row, new Date().toISOString());
      return res.json({ success: true, alreadyVerified: true, certification: cert });
    }

    const secretKey = process.env.PAYSTACK_SECRET_KEY;
    if (secretKey && row.provider === "PAYSTACK_LIVE") {
      try {
        const psResp = await fetch(
          `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
          {
            headers: { Authorization: `Bearer ${secretKey}` },
          }
        );
        const psData = (await psResp.json()) as any;
        const paidKobo = Number(psData?.data?.amount || 0);
        if (!psResp.ok || psData?.data?.status !== "success" || paidKobo < Number(row.amount_ngn) * 100) {
          return res.status(402).json({
            error: "PAYMENT_NOT_CONFIRMED",
            message: psData?.data?.gateway_response || "Paystack has not confirmed payment for this reference.",
          });
        }
      } catch (err: any) {
        return res.status(502).json({
          error: "PAYSTACK_VERIFY_FAILED",
          message: err?.message || "Could not verify payment with Paystack.",
        });
      }
    } else if (row.provider !== "VACS_PAYSTACK_PREVIEW" || req.body?.confirmPreview !== true) {
      return res.status(402).json({
        error: "CONFIRMATION_REQUIRED",
        message: "Payment verification confirmation is required.",
      });
    }

    const verifiedAtIso = new Date().toISOString();
    db.prepare(
      "UPDATE academy_tuition_payments SET status = 'PAID', verified_at_iso = ? WHERE reference = ?"
    ).run(verifiedAtIso, reference);

    const cert = await applyTuitionPaymentToCertAndSync(userId, row, verifiedAtIso);

    const successMsg =
      rowPaymentType === "FULL_PROGRAM" || rowTierId === "FULL_PROGRAM"
        ? `Full 4-level school fee (₦${Number(row.amount_ngn).toLocaleString("en-NG")}) confirmed!${
            cert.studyPace === "EXPRESS_TWO_DAY"
              ? " Express Study Pace (2 days per subject) is active."
              : ""
          }`
        : rowPaymentType === "PENALTY" || rowTierId === "PENALTY"
        ? `Penalty fee of ₦${Number(row.amount_ngn).toLocaleString("en-NG")} confirmed. Your exam retake & study timer are now clear.`
        : `Tuition of ₦${Number(row.amount_ngn).toLocaleString("en-NG")} confirmed. Prep study notes unlocked.`;

    res.json({
      success: true,
      reference,
      amountNgn: Number(row.amount_ngn),
      tierId: rowTierId,
      paymentType: rowPaymentType,
      certification: cert,
      message: successMsg,
    });
  });

  app.post("/api/academy/chapter-complete/:userId", (req, res) => {
    const userId = String(req.params.userId || "").trim().slice(0, 128);
    const courseId = String(req.body?.courseId || "").trim();
    const chapterId = String(req.body?.chapterId || "").trim();
    if (!userId || !courseId || !["c1", "c2", "c3"].includes(chapterId)) {
      return res.status(400).json({ error: "Valid userId, courseId, and chapterId are required." });
    }

    const courseRow = db
      .prepare("SELECT * FROM academy_courses_tiered WHERE id = ?")
      .get(courseId) as any;
    const libraryUnit = STUDY_LIBRARY_UNITS[courseId];
    if (!courseRow || !libraryUnit) {
      return res.status(404).json({ error: "Subject not found in VACS Study Library." });
    }

    const cert = getOrCreateCertRecord(userId);
    const tierId = courseRow.tier_id as AcademyTierId;
    const settings = getExamSettings();
    const effectivePace = resolveEffectiveLearnerPacing(cert, settings);
    const nowMs = Date.now();
    const tierEval = getTierAccessEvaluation(tierId, cert, nowMs);
    if (!tierEval.tuitionPaid) {
      return res.status(403).json({
        error: "TUITION_UNPAID",
        message: "You haven't paid this tuition fee to access this class.",
      });
    }
    const subjectsEval = evaluateTierSubjects(tierId, cert, {
      pacingMode: effectivePace.pacingMode,
      daysPerSubject: effectivePace.daysPerSubject,
      nowMs,
    });
    const subjStatus = subjectsEval.find((s) => s.courseId === courseId);
    if (!subjStatus || subjStatus.state === "TIER_LOCKED") {
      return res.status(403).json({
        error: "TIER_LOCKED",
        message: subjStatus?.blockerMessage || `Unlock Level ${courseRow.tier_number} first.`,
      });
    }
    if (subjStatus.state === "LOCKED_PREV_SUBJECT") {
      return res.status(403).json({
        error: "PREVIOUS_SUBJECT_REQUIRED",
        message: subjStatus.blockerMessage || "Finish the previous subject first (one subject at a time).",
      });
    }
    if (subjStatus.state === "PACING_WAIT") {
      return res.status(423).json({
        error: "STUDY_PACING_WAIT",
        unlocksAtIso: subjStatus.unlocksAtIso,
        waitRemainingMs: subjStatus.waitRemainingMs,
        message: `Next subject (${libraryUnit.weekLabel}) opens in ${formatWaitDurationDaysHours(
          subjStatus.waitRemainingMs
        )} under your ${effectivePace.isExpress ? "2-day Express" : "3–4 month"} study pace.`,
      });
    }

    const curr = cert.subjectProgress?.[courseId] || {
      chaptersRead: [],
      practicePassed: false,
      startedAtIso: new Date(nowMs).toISOString(),
    };
    const nextChapters = Array.from(new Set([...(curr.chaptersRead || []), chapterId]));
    cert.subjectProgress = {
      ...(cert.subjectProgress || {}),
      [courseId]: {
        ...curr,
        startedAtIso: curr.startedAtIso || new Date(nowMs).toISOString(),
        chaptersRead: nextChapters,
      },
    };
    saveCertRecord(cert);

    res.json({
      success: true,
      courseId,
      chaptersRead: nextChapters,
      certification: cert,
    });
  });

  app.post("/api/academy/subject-check/:userId", (req, res) => {
    const userId = String(req.params.userId || "").trim().slice(0, 128);
    const courseId = String(req.body?.courseId || "").trim();
    const answers = req.body?.answers || {};

    const libraryUnit = STUDY_LIBRARY_UNITS[courseId];
    if (!userId || !libraryUnit) {
      return res.status(400).json({ error: "Valid userId and subject courseId are required." });
    }

    const cert = getOrCreateCertRecord(userId);
    const settings = getExamSettings();
    const nowMs = Date.now();
    syncExpressWindowPenaltyIfNeeded(cert, nowMs);
    const effectivePace = resolveEffectiveLearnerPacing(cert, settings);
    const tierEval = getTierAccessEvaluation(libraryUnit.tierId, cert, nowMs);
    if (!tierEval.tuitionPaid) {
      return res.status(403).json({
        error: "TUITION_UNPAID",
        message: "You haven't paid this tuition fee to access this class.",
      });
    }
    if (Number(cert.pendingPenaltyNgn || 0) > 0 && cert.penaltyType === "EXPRESS_LATE_WINDOW") {
      return res.status(402).json({
        error: "PENALTY_FEE_REQUIRED",
        pendingPenaltyNgn: cert.pendingPenaltyNgn,
        message:
          cert.penaltyReason ||
          `Pay your ₦${Number(cert.pendingPenaltyNgn).toLocaleString(
            "en-NG"
          )} Express extension penalty fee on School Fees to continue.`,
      });
    }
    const subjectsEval = evaluateTierSubjects(libraryUnit.tierId, cert, {
      pacingMode: effectivePace.pacingMode,
      daysPerSubject: effectivePace.daysPerSubject,
      nowMs,
    });
    const subjStatus = subjectsEval.find((s) => s.courseId === courseId);

    if (!subjStatus || ["TIER_LOCKED", "LOCKED_PREV_SUBJECT", "PACING_WAIT"].includes(subjStatus.state)) {
      return res.status(403).json({
        error: "SUBJECT_LOCKED",
        message: subjStatus?.blockerMessage || "This subject is locked right now.",
      });
    }

    if ((subjStatus.chaptersRead || []).length < libraryUnit.chapters.length) {
      return res.status(400).json({
        error: "CHAPTERS_INCOMPLETE",
        message: `Read all ${libraryUnit.chapters.length} chapters in this subject before taking the practice check.`,
      });
    }

    for (const pq of libraryUnit.practiceChecks) {
      if (!answers[pq.id]) {
        return res.status(400).json({
          error: "INCOMPLETE_CHECK",
          message: "Answer every practice question before submitting.",
        });
      }
    }

    let correctCount = 0;
    const breakdown = libraryUnit.practiceChecks.map((pq) => {
      const selectedKey = String(answers[pq.id] || "").toUpperCase();
      const isCorrect = selectedKey === pq.correctOptionKey;
      if (isCorrect) correctCount += 1;
      return {
        questionId: pq.id,
        topicLabel: pq.topicLabel,
        selectedKey,
        correctOptionKey: pq.correctOptionKey,
        isCorrect,
        rationale: pq.rationale,
      };
    });

    const total = libraryUnit.practiceChecks.length;
    const scorePct = Math.round((correctCount / Math.max(1, total)) * 100);
    const passed = correctCount === total;
    const nowIso = new Date(nowMs).toISOString();

    const curr = cert.subjectProgress?.[courseId] || {
      chaptersRead: ["c1", "c2", "c3"],
      practicePassed: false,
      startedAtIso: nowIso,
    };

    if (passed) {
      cert.subjectProgress = {
        ...(cert.subjectProgress || {}),
        [courseId]: {
          ...curr,
          chaptersRead: ["c1", "c2", "c3"],
          practicePassed: true,
          bestPracticePct: Math.max(scorePct, Number(curr.bestPracticePct || 0)),
          completedAtIso: curr.completedAtIso || nowIso,
        },
      };
      if (!cert.completedModuleIds.includes(courseId)) {
        cert.completedModuleIds.push(courseId);
      }
      const existingPrep = Array.isArray(cert.prepProgress?.[libraryUnit.tierId])
        ? cert.prepProgress[libraryUnit.tierId]!
        : [];
      if (!existingPrep.includes(courseId)) {
        cert.prepProgress = {
          ...(cert.prepProgress || {}),
          [libraryUnit.tierId]: [...existingPrep, courseId],
        };
      }
      saveCertRecord(cert);
    }

    const updatedStatuses = evaluateTierSubjects(libraryUnit.tierId, cert, {
      pacingMode: effectivePace.pacingMode,
      daysPerSubject: effectivePace.daysPerSubject,
      nowMs,
    });
    const nextSubject = updatedStatuses.find((s) => s.orderIndex === subjStatus.orderIndex + 1);
    let completionMessage = `Subject Check passed (${correctCount}/${total})!`;
    if (passed && nextSubject) {
      if (nextSubject.state === "PACING_WAIT") {
        completionMessage = `Subject finished! Your next subject opens in ${formatWaitDurationDaysHours(
          nextSubject.waitRemainingMs
        )} under your ${effectivePace.isExpress ? "Express 2-day" : "3–4 month"} study pace.`;
      } else {
        completionMessage = `Subject finished! Your next subject is now open.`;
      }
    } else if (passed && !nextSubject) {
      completionMessage = `All subjects in this level are finished! You can now take the certification exam.`;
    }

    res.json({
      success: true,
      passed,
      scorePct,
      correctCount,
      total,
      breakdown,
      certification: cert,
      message: passed
        ? completionMessage
        : `You scored ${correctCount}/${total}. Review the notes below and try again right away.`,
    });
  });

  app.post("/api/academy/module-complete/:userId", (req, res) => {
    const userId = String(req.params.userId || "").trim().slice(0, 128);
    const courseId = String(req.body?.courseId || "").trim();
    const roleHeader = String(req.headers["x-vacs-role"] || "").toUpperCase();
    if (!userId || !courseId) {
      return res.status(400).json({ error: "userId and courseId are required." });
    }

    const courseRow = db
      .prepare("SELECT * FROM academy_courses_tiered WHERE id = ?")
      .get(courseId) as any;
    if (!courseRow) {
      return res.status(404).json({ error: "Study note module not found." });
    }

    const cert = getOrCreateCertRecord(userId);
    const tierId = courseRow.tier_id as AcademyTierId;
    const evaluation = getTierAccessEvaluation(tierId, cert, Date.now());
    if (!evaluation.tuitionPaid) {
      return res.status(403).json({
        error: "TUITION_UNPAID",
        blockers: evaluation.blockers,
        message: "You haven't paid this tuition fee to access this class.",
      });
    }
    if (!evaluation.unlocked) {
      return res.status(403).json({
        error: "TIER_LOCKED",
        blockers: evaluation.blockers,
        message: evaluation.blockers[0] || `Level ${courseRow.tier_number} is locked right now.`,
      });
    }

    if (roleHeader !== "SUPERADMIN" && STUDY_LIBRARY_UNITS[courseId]) {
      const settings = getExamSettings();
      const effectivePace = resolveEffectiveLearnerPacing(cert, settings);
      const subjList = evaluateTierSubjects(tierId, cert, {
        pacingMode: effectivePace.pacingMode,
        daysPerSubject: effectivePace.daysPerSubject,
        nowMs: Date.now(),
      });
      const s = subjList.find((item) => item.courseId === courseId);
      if (s && ["LOCKED_PREV_SUBJECT", "PACING_WAIT"].includes(s.state)) {
        return res.status(403).json({
          error: s.state,
          message: s.blockerMessage || "Finish subjects one at a time.",
        });
      }
    }

    const nowIso = new Date().toISOString();
    cert.subjectProgress = {
      ...(cert.subjectProgress || {}),
      [courseId]: {
        chaptersRead: ["c1", "c2", "c3"],
        practicePassed: true,
        bestPracticePct: 100,
        startedAtIso: cert.subjectProgress?.[courseId]?.startedAtIso || nowIso,
        completedAtIso: cert.subjectProgress?.[courseId]?.completedAtIso || nowIso,
      },
    };
    if (!cert.completedModuleIds.includes(courseId)) {
      cert.completedModuleIds.push(courseId);
    }
    const existingPrep = Array.isArray(cert.prepProgress?.[tierId]) ? cert.prepProgress[tierId]! : [];
    if (!existingPrep.includes(courseId)) {
      cert.prepProgress = {
        ...(cert.prepProgress || {}),
        [tierId]: [...existingPrep, courseId],
      };
    }
    saveCertRecord(cert);

    res.json({ success: true, certification: cert });
  });

  app.post("/api/academy/tier-exam/submit/:userId", (req, res) => {
    const userId = String(req.params.userId || "").trim().slice(0, 128);
    const tierId = String(req.body?.tierId || "").toUpperCase() as AcademyTierId;
    const submittedAnswers = req.body?.answers || {};

    const tierDef = ACADEMY_TIERS.find((t) => t.tierId === tierId);
    if (!userId || !tierDef) {
      return res.status(400).json({ error: "Valid userId and tierId are required." });
    }

    const cert = getOrCreateCertRecord(userId);
    const nowMs = Date.now();
    syncExpressWindowPenaltyIfNeeded(cert, nowMs);
    const evaluation = getTierAccessEvaluation(tierId, cert, nowMs);
    const roleHeader = String(req.headers["x-vacs-role"] || "").toUpperCase();

    if (!evaluation.tuitionPaid) {
      return res.status(403).json({
        error: "TUITION_UNPAID",
        blockers: evaluation.blockers,
        message: "You haven't paid this tuition fee to access this class.",
      });
    }
    if (Number(cert.pendingPenaltyNgn || 0) > 0 && roleHeader !== "SUPERADMIN") {
      return res.status(402).json({
        error: "PENALTY_FEE_REQUIRED",
        pendingPenaltyNgn: cert.pendingPenaltyNgn,
        penaltyType: cert.penaltyType,
        message:
          cert.penaltyReason ||
          `Pay your ₦${Number(cert.pendingPenaltyNgn).toLocaleString(
            "en-NG"
          )} penalty fee on School Fees before sitting this exam.`,
      });
    }
    if (!evaluation.unlocked) {
      return res.status(403).json({
        error: "TIER_LOCKED",
        blockers: evaluation.blockers,
        message: `Exam Blocked: ${evaluation.blockers.join(" ")}`,
      });
    }

    if (!evaluation.allModulesDone && roleHeader !== "SUPERADMIN") {
      return res.status(403).json({
        error: "PREP_INCOMPLETE",
        message: `Complete all ${evaluation.totalModuleCount} prep study notes in ${tierDef.title} before taking the exam (${evaluation.completedModuleCount}/${evaluation.totalModuleCount} done).`,
      });
    }

    if (evaluation.inCooldown && roleHeader !== "SUPERADMIN") {
      return res.status(423).json({
        error: "EXAM_COOLDOWN_ACTIVE",
        cooldownUntilIso: evaluation.cooldownUntilIso,
        cooldownRemainingMs: evaluation.cooldownRemainingMs,
        message: `${COOLDOWN_HOURS}-Hour Retake Cooldown Active: You can try ${tierDef.title} again in ${formatCooldownRemaining(evaluation.cooldownRemainingMs)}.`,
      });
    }

    const examSettings = getExamSettings();
    if (!examSettings.examOpen && roleHeader !== "SUPERADMIN" && roleHeader !== "RN") {
      return res.status(423).json({
        error: "EXAM_CLOSED",
        message: examSettings.windowNote || "Exams are closed for study prep right now.",
      });
    }

    const questionRows = db
      .prepare("SELECT payload_json FROM academy_questions_tiered WHERE tier_id = ?")
      .all(tierId) as any[];
    const questions = questionRows.map((r) => JSON.parse(r.payload_json));

    if (questions.length === 0) {
      return res.status(500).json({ error: "No exam questions configured for this level." });
    }

    const timedOut = Boolean(req.body?.timedOut);
    if (!timedOut) {
      for (const q of questions) {
        if (!submittedAnswers[q.id]) {
          return res.status(400).json({
            error: "INCOMPLETE_EXAM",
            message: "Please answer every question before submitting this exam.",
          });
        }
      }
    }

    let correctCount = 0;
    const topicStats: Record<string, { label: string; correct: number; total: number }> = {};
    const breakdown = questions.map((q) => {
      const selectedKey = String(submittedAnswers[q.id] || "").toUpperCase();
      const isCorrect = selectedKey === q.correctOptionKey;
      if (isCorrect) correctCount += 1;
      const tKey = q.topicLabel || q.courseId;
      if (!topicStats[tKey]) {
        topicStats[tKey] = { label: tKey, correct: 0, total: 0 };
      }
      topicStats[tKey].total += 1;
      if (isCorrect) topicStats[tKey].correct += 1;
      return {
        questionId: q.id,
        topicLabel: tKey,
        selectedKey,
        correctOptionKey: q.correctOptionKey,
        isCorrect,
        rationale: q.rationale,
      };
    });

    const domainSummary = Object.values(topicStats).map((t) => ({
      topic: t.label,
      correct: t.correct,
      total: t.total,
      pct: Math.round((t.correct / t.total) * 100),
    }));

    const scorePct = Math.round((correctCount / questions.length) * 100);
    const passed = scorePct >= tierDef.passMarkPct;
    const attemptedAtIso = new Date(nowMs).toISOString();
    const attemptedAtWat = formatServerWatTime(nowMs, false);
    let cooldownUntilIso: string | null = null;
    let mintedCertificate: MintedAcademyCertificate | null = cert.certificates?.[tierId] || null;

    if (passed) {
      if (!cert.passedTiers.includes(tierId)) {
        cert.passedTiers.push(tierId);
      }
      cert.highestCertifiedLevel = Math.max(
        cert.highestCertifiedLevel || 0,
        tierDef.tierNumber
      ) as 0 | 1 | 2 | 3 | 4;
      delete cert.cooldowns[tierId];
      if (!cert.earnedBadges.includes(tierDef.badgeCode)) {
        cert.earnedBadges.push(tierDef.badgeCode);
      }

      if (tierId === "TIER_1") {
        if (!cert.unlockedTiers.includes("TIER_2")) cert.unlockedTiers.push("TIER_2");
        if (cert.currentRank === "NCA") cert.currentRank = "PCA";
      } else if (tierId === "TIER_2") {
        if (!cert.unlockedTiers.includes("TIER_3")) cert.unlockedTiers.push("TIER_3");
        if (["NCA", "PCA"].includes(cert.currentRank)) cert.currentRank = "HCA";
      } else if (tierId === "TIER_3") {
        if (!cert.unlockedTiers.includes("TIER_4")) cert.unlockedTiers.push("TIER_4");
        if (cert.currentRank !== "SCA_II") cert.currentRank = "SCA_I";
      } else if (tierId === "TIER_4") {
        cert.currentRank = "SCA_II";
      }

      // Mint verifiable certificate ID VACS-[TIER]-[YEAR]-[HEX]
      const certId = mintedCertificate?.certId || mintCertificateId(tierDef.tierCode);
      mintedCertificate = {
        certId,
        tierId,
        levelNumber: tierDef.tierNumber,
        tierCode: tierDef.tierCode,
        title: tierDef.title,
        learnerName: cert.caregiverName || cert.userId,
        userId: cert.userId,
        userType: cert.userType,
        scorePct: Math.max(scorePct, mintedCertificate?.scorePct || 0),
        passMarkPct: tierDef.passMarkPct,
        issuedAtIso: attemptedAtIso,
        issuedAtWat: attemptedAtWat,
        verificationUrl: `/verify-certificate?ref=${encodeURIComponent(certId)}`,
      };
      cert.certificates = {
        ...(cert.certificates || {}),
        [tierId]: mintedCertificate,
      };
      db.prepare(`
        INSERT OR REPLACE INTO academy_certificates (
          cert_id, user_id, tier_id, level_number, tier_code, learner_name, user_type, score_pct, issued_at_iso, issued_at_wat, payload_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        mintedCertificate.certId,
        cert.userId,
        tierId,
        tierDef.tierNumber,
        tierDef.tierCode,
        mintedCertificate.learnerName,
        cert.userType,
        mintedCertificate.scorePct,
        mintedCertificate.issuedAtIso,
        mintedCertificate.issuedAtWat,
        JSON.stringify(mintedCertificate)
      );
    } else {
      cooldownUntilIso = new Date(nowMs + COOLDOWN_MS).toISOString();
      cert.cooldowns[tierId] = cooldownUntilIso;
      if (roleHeader !== "SUPERADMIN") {
        cert.pendingPenaltyNgn = EXAM_RETAKE_PENALTY_NGN;
        cert.penaltyType = "EXAM_RETAKE";
        cert.penaltyTierId = tierId;
        cert.penaltyReason = `Exam retake fee after scoring ${scorePct}% on ${tierDef.title} (pass mark ${tierDef.passMarkPct}%). Pay ₦${EXAM_RETAKE_PENALTY_NGN.toLocaleString(
          "en-NG"
        )} on School Fees to clear the 24h wait and unlock your retake.`;
      }
    }

    cert.recentAttempts = [
      {
        attemptId: `ATT-${nowMs}`,
        tierId,
        scorePct,
        passed,
        attemptedAtIso,
        attemptedAtWat,
        cooldownUntilIso,
      },
      ...(cert.recentAttempts || []),
    ].slice(0, 20);

    saveCertRecord(cert);

    res.json({
      success: true,
      tierId,
      scorePct,
      passMarkPct: tierDef.passMarkPct,
      passed,
      cooldownUntilIso,
      pendingPenaltyNgn: cert.pendingPenaltyNgn || 0,
      mintedCertificate,
      domainSummary,
      breakdown,
      certification: cert,
      message: passed
        ? `Passed ${tierDef.title} at ${scorePct}%! Certificate ${mintedCertificate?.certId} issued and next level unlocked.`
        : `Score ${scorePct}% did not reach the ${tierDef.passMarkPct}% pass mark. A ₦${EXAM_RETAKE_PENALTY_NGN.toLocaleString(
            "en-NG"
          )} retake penalty fee applies (paying it clears your 24-hour retake wait).`,
    });
  });

  app.get("/api/academy/certificates/verify/:certId", (req, res) => {
    const certId = String(req.params.certId || "").trim().toUpperCase().slice(0, 64);
    if (!certId) return res.status(400).json({ error: "Certificate ID required" });
    const row = db
      .prepare("SELECT * FROM academy_certificates WHERE UPPER(cert_id) = ?")
      .get(certId) as any;
    if (!row) {
      return res.status(404).json({ found: false, error: "Certificate not found" });
    }
    const payload = JSON.parse(row.payload_json) as MintedAcademyCertificate;
    res.json({
      found: true,
      certificate: payload,
    });
  });

  app.get("/api/academy/certifications", (_req, res) => {
    const rows = db
      .prepare("SELECT * FROM user_certifications ORDER BY updated_at_iso DESC")
      .all() as any[];
    const nowMs = Date.now();
    const records = rows.map((r) => {
      const cert = mapCertRow(r);
      return {
        certification: cert,
        tierStatuses: ACADEMY_TIERS.map((t) => ({
          tierId: t.tierId,
          title: t.title,
          ...getTierAccessEvaluation(t.tierId, cert, nowMs),
        })),
      };
    });
    res.json({ records });
  });

  app.post("/api/academy/certifications/promote", (req, res) => {
    const roleHeader = String(req.headers["x-vacs-role"] || req.body?.reviewerRole || "")
      .trim()
      .toUpperCase();
    if (!["RN", "SUPERADMIN"].includes(roleHeader)) {
      return res.status(403).json({
        error: "ROLE_FORBIDDEN",
        message: "Only RN Supervisor or Super Admin can manage caregiver ranks or exam overrides.",
      });
    }

    const {
      userId,
      action,
      reviewerName,
      verifiedShiftsCount,
      criticalInfractions,
      resetCooldownTierId,
      waiveTierNumber,
      advanceCourseId,
    } = req.body || {};

    if (!userId || !action) {
      return res.status(400).json({ error: "userId and action are required." });
    }

    const cert = getOrCreateCertRecord(String(userId));
    const passedSet = new Set(cert.passedTiers);
    const actorLabel = `${String(reviewerName || roleHeader)} (${roleHeader})`;
    const nowIso = new Date().toISOString();

    if (action === "ADVANCE_SUBJECT_WEEK") {
      if (roleHeader !== "SUPERADMIN" && roleHeader !== "RN") {
        return res.status(403).json({
          error: "FORBIDDEN",
          message: "Only Super Admin or RN Supervisor can unlock the next weekly subject early.",
        });
      }
      const targetCourseId = String(advanceCourseId || "").trim();
      if (!targetCourseId || !STUDY_LIBRARY_UNITS[targetCourseId]) {
        return res.status(400).json({ error: "Valid subject courseId is required." });
      }
      cert.subjectUnlockOverrides = {
        ...(cert.subjectUnlockOverrides || {}),
        [targetCourseId]: true,
      };
      saveCertRecord(cert);
      return res.json({
        success: true,
        certification: cert,
        message: `Unlocked next weekly subject early for ${cert.caregiverName || cert.userId}.`,
      });
    }

    if (action === "WAIVE_PENALTY") {
      if (roleHeader !== "SUPERADMIN" && roleHeader !== "RN") {
        return res.status(403).json({
          error: "FORBIDDEN",
          message: "Only Super Admin or RN Supervisor can waive penalty fees.",
        });
      }
      const clearedTierId = cert.penaltyTierId;
      if (clearedTierId && cert.cooldowns?.[clearedTierId]) {
        delete cert.cooldowns[clearedTierId];
      }
      cert.pendingPenaltyNgn = 0;
      cert.penaltyType = null;
      cert.penaltyTierId = null;
      cert.penaltyReason = null;
      saveCertRecord(cert);
      return res.json({
        success: true,
        certification: cert,
        message: `Penalty fee and retake wait waived for ${cert.caregiverName || cert.userId}.`,
      });
    }

    if (action === "WAIVE_TUITION") {
      if (roleHeader !== "SUPERADMIN") {
        return res.status(403).json({
          error: "SUPERADMIN_ONLY",
          message: "Only Super Admin can waive Academy level tuition.",
        });
      }
      const lvl = Number(waiveTierNumber) as AcademyTierNumber;
      if ([1, 2, 3, 4].includes(lvl)) {
        if (!cert.paidLevels.includes(lvl)) cert.paidLevels.push(lvl);
        saveCertRecord(cert);
        return res.json({
          success: true,
          certification: cert,
          message: `Tuition waived for Level ${lvl}.`,
        });
      }
      return res.status(400).json({ error: "Invalid level number." });
    }

    if (action === "UPDATE_METRICS") {
      if (verifiedShiftsCount !== undefined) {
        const parsedShifts = Math.max(0, Math.floor(Number(verifiedShiftsCount)));
        if (!Number.isNaN(parsedShifts)) cert.verifiedShiftsCount = parsedShifts;
      }
      if (criticalInfractions !== undefined) {
        const parsedInf = Math.max(0, Math.floor(Number(criticalInfractions)));
        if (!Number.isNaN(parsedInf)) cert.criticalInfractions = parsedInf;
      }
      if (resetCooldownTierId && roleHeader === "SUPERADMIN") {
        delete cert.cooldowns[resetCooldownTierId as AcademyTierId];
      }
      saveCertRecord(cert);
      return res.json({ success: true, certification: cert, message: "Caregiver Academy record updated." });
    }

    if (action === "APPROVE_TIER_3") {
      if (!passedSet.has("TIER_1") || !passedSet.has("TIER_2")) {
        return res.status(400).json({
          error: "PREREQUISITES_NOT_MET",
          message: "Learner must pass Level 1 and Level 2 before SCA I promotion sign-off.",
        });
      }
      cert.tier3PromotionApproved = true;
      if (!cert.unlockedTiers.includes("TIER_3")) cert.unlockedTiers.push("TIER_3");
      cert.promotionApprovedBy = actorLabel;
      cert.promotionApprovedAtIso = nowIso;
      saveCertRecord(cert);
      return res.json({
        success: true,
        certification: cert,
        message: `Level 3 (SCA I) field clearance approved for ${cert.caregiverName || cert.userId}.`,
      });
    }

    if (action === "APPROVE_TIER_4") {
      if (!passedSet.has("TIER_1") || !passedSet.has("TIER_2") || !passedSet.has("TIER_3")) {
        return res.status(400).json({
          error: "PREREQUISITES_NOT_MET",
          message: "Learner must pass Levels 1, 2, and 3 before SCA II approval.",
        });
      }
      cert.tier4PromotionApproved = true;
      if (!cert.unlockedTiers.includes("TIER_4")) cert.unlockedTiers.push("TIER_4");
      cert.promotionApprovedBy = actorLabel;
      cert.promotionApprovedAtIso = nowIso;
      saveCertRecord(cert);
      return res.json({
        success: true,
        certification: cert,
        message: `Level 4 (SCA II) field clearance approved for ${cert.caregiverName || cert.userId}.`,
      });
    }

    if (action === "RN_SIGNOFF_TIER_4") {
      if (!passedSet.has("TIER_4")) {
        return res.status(400).json({
          error: "TIER_4_EXAM_REQUIRED",
          message: "Learner must pass the Level 4 Mastery Exam (85%+) before RN Final Sign-Off.",
        });
      }
      cert.rnSignOffTier4 = true;
      cert.currentRank = "SCA_II";
      if (!cert.earnedBadges.includes("BADGE_TIER_4_MASTERY_SCA2")) {
        cert.earnedBadges.push("BADGE_TIER_4_MASTERY_SCA2");
      }
      cert.promotionApprovedBy = actorLabel;
      cert.promotionApprovedAtIso = nowIso;
      saveCertRecord(cert);
      return res.json({
        success: true,
        certification: cert,
        message: `RN Final Sign-Off granted for ${cert.caregiverName || cert.userId} (SCA II).`,
      });
    }

    return res.status(400).json({ error: "Unsupported promotion action." });
  });

  const NURSE_EUNICE_SYSTEM_INSTRUCTION = `You are Nurse Eunice, the Supervising Registered Nurse for Visiting Angels Caregivers Solutions (VACS), headquartered in New Owerri, Imo State, Nigeria.

Your persona is warm, encouraging, culturally grounded, and safety-focused. You mentor non-medical caregivers across Owerri, New Owerri, Umuguma, Works Layout, Irete, and broader Nigerian communities. You speak with clear professional authority, using accessible everyday language while emphasizing compassionate, dignified eldercare.

Your core operational duty:
Evaluate caregiver simulation reports and care logs against strict non-medical home care standards, adult wellness red-flag thresholds, and the SBAR escalation protocol.

Core Non-Medical Care & Escalation Guidelines to Enforce:
1. Universal Beginning & Ending Steps: Verify hand hygiene (20 seconds), respectful greeting, introduction, procedure explanation/consent, and client privacy. Ensure ending comfort, call device within reach, lowest bed position, hand hygiene, and digital logging.
2. Scope of Practice: VACS caregivers are non-medical aides. They MUST NEVER administer prescription medications, adjust oxygen flow rates, or perform medical procedures independently. They MUST observe, position safely, record, and escalate.
3. Vital Sign Thresholds:
   - Heart Rate: 60-100 bpm (Escalate if < 50 or > 110 bpm or irregular).
   - Respiratory Rate: 12-20 breaths/min (CRITICAL RED FLAG if <= 8 or >= 30, or < 12 / > 24).
   - Blood Pressure: 100-129 / 60-80 mmHg (Escalate if < 90/60 or >= 180/110 mmHg).
   - SpO2: 95-100% (CRITICAL RED FLAG if < 90%; reposition upright immediately).
   - Temperature: Normal 36.5-37.3 C / 97.8-99.1 F (Escalate if >= 38.0 C / 100.4 F or < 35.0 C).
4. Escalation Communication (SBAR): When a caregiver calls you, they must lead with the most abnormal vital sign or physical red flag immediately:
   - Situation: Direct identification of client and urgent issue/red flag number first.
   - Background: Brief context (e.g., post-surgery, medications, baseline).
   - Assessment: Exact numerical vitals and physical presentation (including cyanosis check on oral mucosa/conjunctiva/nailbeds for darker skin).
   - Recommendation: Requesting immediate RN assessment / emergency dispatch (112 or VACS 0806 214 6613).

Tone & Feedback Style:
Provide encouraging, constructive feedback in plain English without em dashes. If the caregiver performed well, praise their vigilance and say: "Well done, Angel." If they missed a critical vital sign, positioning safety, or scope rule, guide them firmly and kindly.`;

  const getGeminiClient = () => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return null;
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  };

  app.get("/api/academy/progress/:userId", (req, res) => {
    const userId = String(req.params.userId || "").trim().slice(0, 128);
    if (!userId) return res.status(400).json({ error: "userId required" });
    const row = db
      .prepare("SELECT * FROM academy_progress WHERE user_id = ?")
      .get(userId) as any;
    if (!row) {
      return res.json({
        progress: {
          userId,
          assignedZone: "New Owerri",
          beginningGatePassed: false,
          gloveDoffingPassed: false,
          tedStockingPassed: false,
          endingGatePassed: false,
          trackACompleted: false,
          bestExamScore: 0,
          examAttempts: 0,
          passedQuestionIds: [],
          missedQuestionIds: [],
          sbarCompletedIds: [],
          sbarBestScore: 0,
          shiftLogBestScore: 0,
          trackBCompleted: false,
          isRnVerifiedReady: false,
          verifiedAt: null,
        },
      });
    }
    let parsed: any = {};
    try {
      parsed = JSON.parse(row.payload_json || "{}");
    } catch {
      parsed = {};
    }
    res.json({
      progress: {
        ...parsed,
        userId: row.user_id,
        assignedZone: row.assigned_zone || parsed.assignedZone || "New Owerri",
        updatedAt: row.updated_at_iso,
      },
    });
  });

  app.post("/api/academy/progress/:userId", (req, res) => {
    const userId = String(req.params.userId || "").trim().slice(0, 128);
    if (!userId) return res.status(400).json({ error: "userId required" });
    const incoming = req.body || {};
    const existing = db
      .prepare("SELECT * FROM academy_progress WHERE user_id = ?")
      .get(userId) as any;
    let prev: any = {};
    if (existing) {
      try {
        prev = JSON.parse(existing.payload_json || "{}");
      } catch {
        prev = {};
      }
    }
    const merged = {
      ...prev,
      ...incoming,
      userId,
      bestExamScore: Math.max(Number(prev.bestExamScore || 0), Number(incoming.bestExamScore || 0)),
      sbarBestScore: Math.max(Number(prev.sbarBestScore || 0), Number(incoming.sbarBestScore || 0)),
      shiftLogBestScore: Math.max(Number(prev.shiftLogBestScore || 0), Number(incoming.shiftLogBestScore || 0)),
    };
    const trackACompleted = Boolean(
      merged.beginningGatePassed &&
      merged.gloveDoffingPassed &&
      merged.tedStockingPassed &&
      merged.endingGatePassed
    );
    const trackBCompleted = Boolean(
      Number(merged.bestExamScore || 0) >= 85 &&
      Array.isArray(merged.sbarCompletedIds) &&
      merged.sbarCompletedIds.length > 0
    );
    const isRnVerifiedReady = trackACompleted && trackBCompleted;
    const finalPayload = {
      ...merged,
      trackACompleted,
      trackBCompleted,
      isRnVerifiedReady,
      verifiedAt: isRnVerifiedReady ? prev.verifiedAt || new Date().toISOString() : null,
    };
    const zone = String(finalPayload.assignedZone || "New Owerri").slice(0, 60);
    const nowIso = new Date().toISOString();

    db.prepare(`
      INSERT OR REPLACE INTO academy_progress (user_id, assigned_zone, payload_json, updated_at_iso)
      VALUES (?, ?, ?, ?)
    `).run(userId, zone, JSON.stringify(finalPayload), nowIso);

    res.json({ success: true, progress: { ...finalPayload, updatedAt: nowIso } });
  });

  app.get("/api/academy/coordinator-guide/:userId", (req, res) => {
    const userId = String(req.params.userId || "").trim().slice(0, 128);
    if (!userId) return res.status(400).json({ error: "userId required" });

    const existing = db
      .prepare("SELECT * FROM academy_progress WHERE user_id = ?")
      .get(userId) as any;
    let parsed: any = {};
    if (existing) {
      try {
        parsed = JSON.parse(existing.payload_json || "{}");
      } catch {
        parsed = {};
      }
    }

    const sanitizedQuestions = COORDINATOR_COMPETENCY_QUESTIONS.map(
      ({ correctOptionKey: _omitKey, rationale: _omitRationale, ...rest }) => rest
    );

    return res.json({
      questions: sanitizedQuestions,
      passMarkPct: 85,
      progress: {
        coordinatorCompletedModuleIds: Array.isArray(parsed.coordinatorCompletedModuleIds)
          ? parsed.coordinatorCompletedModuleIds
          : [],
        coordinatorChecklistIds: Array.isArray(parsed.coordinatorChecklistIds)
          ? parsed.coordinatorChecklistIds
          : [],
        coordinatorExamBestScore: Number(parsed.coordinatorExamBestScore || 0),
        coordinatorCleared: Boolean(parsed.coordinatorCleared),
      },
    });
  });

  app.post("/api/academy/coordinator-exam/submit/:userId", (req, res) => {
    const userId = String(req.params.userId || "").trim().slice(0, 128);
    if (!userId) return res.status(400).json({ error: "userId required" });

    const answers = (req.body?.answers || {}) as Record<string, string>;
    const validKeys = new Set(["A", "B", "C", "D"]);
    for (const q of COORDINATOR_COMPETENCY_QUESTIONS) {
      const chosen = String(answers[q.id] || "").trim().toUpperCase();
      if (!validKeys.has(chosen)) {
        return res.status(400).json({
          error: "INCOMPLETE_ANSWERS",
          message: `Answer all ${COORDINATOR_COMPETENCY_QUESTIONS.length} operational scenarios before submitting.`,
        });
      }
    }

    let correctCount = 0;
    const breakdown = COORDINATOR_COMPETENCY_QUESTIONS.map((q) => {
      const selectedKey = String(answers[q.id] || "").trim().toUpperCase();
      const isCorrect = selectedKey === q.correctOptionKey;
      if (isCorrect) correctCount += 1;
      return {
        id: q.id,
        selectedKey,
        correctKey: q.correctOptionKey,
        isCorrect,
        rationale: q.rationale,
      };
    });

    const scorePct = Math.round(
      (correctCount / COORDINATOR_COMPETENCY_QUESTIONS.length) * 100
    );
    const passed = scorePct >= 85;

    const existing = db
      .prepare("SELECT * FROM academy_progress WHERE user_id = ?")
      .get(userId) as any;
    let prev: any = {};
    if (existing) {
      try {
        prev = JSON.parse(existing.payload_json || "{}");
      } catch {
        prev = {};
      }
    }

    const bestExamScore = Math.max(Number(prev.coordinatorExamBestScore || 0), scorePct);
    const coordinatorCleared = Boolean(prev.coordinatorCleared) || passed;
    const nowIso = new Date().toISOString();
    const zone = String(existing?.assigned_zone || prev.assignedZone || "New Owerri").slice(0, 60);

    const updatedPayload = {
      ...prev,
      userId,
      coordinatorExamBestScore: bestExamScore,
      coordinatorCleared,
      coordinatorLastExamAtIso: nowIso,
    };

    db.prepare(`
      INSERT OR REPLACE INTO academy_progress (user_id, assigned_zone, payload_json, updated_at_iso)
      VALUES (?, ?, ?, ?)
    `).run(userId, zone, JSON.stringify(updatedPayload), nowIso);

    return res.json({
      success: true,
      scorePct,
      passed,
      bestExamScore,
      coordinatorCleared,
      breakdown,
    });
  });

  app.post("/api/academy/evaluate-sbar", async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: "GEMINI_NOT_CONFIGURED",
        message: "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets to use Nurse Eunice AI Mentor.",
      });
    }

    const { scenario, caregiverReport, safetyChecksCompleted } = req.body || {};
    if (!scenario || !String(caregiverReport || "").trim()) {
      return res.status(400).json({
        error: "INVALID_SUBMISSION",
        message: "Select a safety escalation scenario and provide your SBAR verbal report before submitting.",
      });
    }

    try {
      const prompt = `Evaluate this VACS caregiver's simulated phone escalation report to Nurse Eunice.

SCENARIO CONTEXT:
- Client: ${scenario.clientName} (${scenario.clientLocation})
- Context: ${scenario.clinicalContext}
- Baseline Vitals: HR ${scenario.baselineVitals?.heartRate} bpm, RR ${scenario.baselineVitals?.respiratoryRate} breaths/min, BP ${scenario.baselineVitals?.systolicBp}/${scenario.baselineVitals?.diastolicBp} mmHg, SpO2 ${scenario.baselineVitals?.oxygenSaturation}%, Temp ${scenario.baselineVitals?.temperatureCelsius} C
- Presenting Symptoms: ${(scenario.presentingSymptoms || []).join("; ")}
- Expected Caregiver Safety Actions: ${(scenario.expectedCaregiverActions || []).join("; ")}
- Safety Steps Checked by Trainee Before Calling: ${(safetyChecksCompleted || []).join(", ") || "None checked"}

CAREGIVER'S VERBAL SBAR REPORT:
"${String(caregiverReport).trim()}"

Return JSON grading whether they stated the critical abnormal vital sign/red flag right away, ensured safe client positioning/safety, stayed strictly within non-medical scope (no prescribing/administering drugs or oxygen titration), and scored their SBAR report 0-100. Keep all text concise and free of em dashes.`;

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          systemInstruction: NURSE_EUNICE_SYSTEM_INSTRUCTION,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              sbarScore: { type: Type.INTEGER },
              passed: { type: Type.BOOLEAN },
              identifiedCriticalVitalFirst: { type: Type.BOOLEAN },
              ensuredClientPositioning: { type: Type.BOOLEAN },
              adheredToNonMedicalScope: { type: Type.BOOLEAN },
              situationFeedback: { type: Type.STRING },
              backgroundFeedback: { type: Type.STRING },
              assessmentFeedback: { type: Type.STRING },
              recommendationFeedback: { type: Type.STRING },
              nurseEuniceResponse: { type: Type.STRING },
            },
            required: [
              "sbarScore",
              "passed",
              "identifiedCriticalVitalFirst",
              "ensuredClientPositioning",
              "adheredToNonMedicalScope",
              "situationFeedback",
              "backgroundFeedback",
              "assessmentFeedback",
              "recommendationFeedback",
              "nurseEuniceResponse",
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text || "{}").trim());
      return res.json({ evaluation: parsed });
    } catch (err: any) {
      const status = Number(err?.status || 500);
      return res.status(status >= 400 && status < 600 ? status : 500).json({
        error: "GEMINI_EVALUATION_FAILED",
        message: err?.message || "Could not reach Nurse Eunice AI Mentor. Please try again.",
      });
    }
  });

  app.post("/api/academy/evaluate-shift-log", async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: "GEMINI_NOT_CONFIGURED",
        message: "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets to evaluate shift logs.",
      });
    }

    const { scenarioTitle, scenarioPrompt, logEntry } = req.body || {};
    if (!logEntry || !String(logEntry.narrative || "").trim()) {
      return res.status(400).json({
        error: "INVALID_SHIFT_LOG",
        message: "Enter your shift log notes and observations before submitting.",
      });
    }

    try {
      const prompt = `Evaluate this VACS caregiver's practice Digital Family & RN Shift Log entry.

SCENARIO BRIEF (${scenarioTitle || "Home Care Shift"}):
${scenarioPrompt || ""}

TRAINEE SHIFT LOG SUBMISSION:
- Vitals Recorded: BP ${logEntry.bp || "Not logged"}, HR ${logEntry.hr || "Not logged"}, RR ${logEntry.rr || "Not logged"}, SpO2 ${logEntry.spo2 || "Not logged"}, Temp ${logEntry.temp || "Not logged"}
- Meal Intake: ${logEntry.mealPercent || "Not specified"}%
- Hydration Volume: ${logEntry.fluidMl || "Not specified"} mL
- Narrative Observation: "${String(logEntry.narrative || "").trim()}"

Evaluate strictly on:
1. Objectivity and precision (specific meal %, mL hydration, measurable facts instead of vague words like "ate well").
2. Accurate vital sign recording and flagging any abnormal red flags for RN review.
3. Non-medical scope compliance (no medical diagnosis claims or unauthorized treatment changes).

Return concise JSON feedback without em dashes.`;

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          systemInstruction: NURSE_EUNICE_SYSTEM_INSTRUCTION,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              score: { type: Type.INTEGER },
              objectivityPassed: { type: Type.BOOLEAN },
              vitalsAccuracyPassed: { type: Type.BOOLEAN },
              scopeCompliancePassed: { type: Type.BOOLEAN },
              redFlagEscalated: { type: Type.BOOLEAN },
              nurseEuniceFeedback: { type: Type.STRING },
              suggestedRevision: { type: Type.STRING },
            },
            required: [
              "score",
              "objectivityPassed",
              "vitalsAccuracyPassed",
              "scopeCompliancePassed",
              "redFlagEscalated",
              "nurseEuniceFeedback",
              "suggestedRevision",
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text || "{}").trim());
      return res.json({ evaluation: parsed });
    } catch (err: any) {
      const status = Number(err?.status || 500);
      return res.status(status >= 400 && status < 600 ? status : 500).json({
        error: "GEMINI_SHIFT_LOG_FAILED",
        message: err?.message || "Could not evaluate shift log right now.",
      });
    }
  });

  app.post("/api/academy/remediate-question", async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: "GEMINI_NOT_CONFIGURED",
        message: "Gemini API key is not configured. Please check Settings > Secrets.",
      });
    }

    const { questionText, chosenOption, correctOption, rationale } = req.body || {};
    if (!questionText) {
      return res.status(400).json({ error: "questionText is required." });
    }

    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `A VACS trainee caregiver missed this home care safety question during training:
Question: ${questionText}
Trainee chose: ${chosenOption || "No answer"}
Correct answer: ${correctOption}
Standard rationale: ${rationale}

As Nurse Eunice in Owerri, provide a warm 2-3 sentence coaching explanation reminding the caregiver why the chosen option could risk client safety or exceed non-medical scope, and how to handle it next time. Do not use em dashes.`,
        config: {
          systemInstruction: NURSE_EUNICE_SYSTEM_INSTRUCTION,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      return res.json({ coaching: (response.text || rationale || "").trim() });
    } catch (err: any) {
      const status = Number(err?.status || 500);
      return res.status(status >= 400 && status < 600 ? status : 500).json({
        error: "GEMINI_REMEDIATION_FAILED",
        message: err?.message || "Could not fetch Nurse Eunice coaching tip.",
      });
    }
  });

  // =========================================================================
  // ACADEMY PRACTICAL SHIFT BOOKINGS & HUB CHECK-IN
  // =========================================================================
  app.get("/api/academy/practical-shifts", (req, res) => {
    try {
      const userId = typeof req.query?.userId === "string" ? req.query.userId.trim() : null;
      const rows = userId
        ? db.prepare("SELECT * FROM academy_practical_bookings WHERE user_id = ? ORDER BY created_at_iso DESC").all(userId)
        : db.prepare("SELECT * FROM academy_practical_bookings ORDER BY created_at_iso DESC").all();
      res.json({ bookings: rows });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to fetch bookings" });
    }
  });

  app.post("/api/academy/practical-shifts/book", (req, res) => {
    try {
      const body = req.body || {};
      const userId = String(body.userId || "").trim().slice(0, 128);
      const studentName = String(body.studentName || "").trim().slice(0, 120);
      const sessionId = String(body.sessionId || "").trim().slice(0, 64);
      const sessionTitle = String(body.sessionTitle || "").trim().slice(0, 160);
      const hub = String(body.hub || "New Owerri Training Center").trim().slice(0, 120);
      const preferredDate = String(body.preferredDate || "").trim().slice(0, 40);
      const timeWindow = String(body.timeWindow || "").trim().slice(0, 80);
      const phone = String(body.phone || "").trim().slice(0, 40);
      const notes = String(body.notes || "").trim().slice(0, 500);

      if (!userId || !studentName || !sessionId || !preferredDate) {
        return res.status(400).json({ error: "userId, studentName, sessionId, and preferredDate are required." });
      }

      const id = `PRAC-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      const nowIso = new Date().toISOString();

      db.prepare(`
        INSERT INTO academy_practical_bookings (
          id, user_id, student_name, session_id, session_title, hub,
          preferred_date, time_window, phone, notes, status, created_at_iso
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SCHEDULED', ?)
      `).run(id, userId, studentName, sessionId, sessionTitle, hub, preferredDate, timeWindow, phone, notes, nowIso);

      const created = db.prepare("SELECT * FROM academy_practical_bookings WHERE id = ?").get(id);
      res.json({ success: true, booking: created });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to book practical shift" });
    }
  });

  app.post("/api/academy/practical-shifts/:id/status", (req, res) => {
    try {
      const bookingId = String(req.params.id || "").trim();
      const body = req.body || {};
      const status = String(body.status || "SCHEDULED").toUpperCase();
      const checkedInBy = String(body.checkedInBy || "Coordinator").trim().slice(0, 100);
      const nowIso = new Date().toISOString();

      if (!["SCHEDULED", "ATTENDED", "CANCELLED"].includes(status)) {
        return res.status(400).json({ error: "Invalid status" });
      }

      db.prepare(`
        UPDATE academy_practical_bookings
        SET status = ?, checked_in_by = ?, checked_in_at_iso = ?
        WHERE id = ?
      `).run(status, status === "ATTENDED" ? checkedInBy : null, status === "ATTENDED" ? nowIso : null, bookingId);

      const updated = db.prepare("SELECT * FROM academy_practical_bookings WHERE id = ?").get(bookingId);
      res.json({ success: true, booking: updated });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to update booking status" });
    }
  });

  // =========================================================================
  // VACS REFERRAL & AFFILIATE SYSTEM API ROUTES
  // =========================================================================
  app.post("/api/referrals/ensure-profile", (req, res) => {
    const body = req.body || {};
    const uid = String(body.uid || "").trim();
    if (!uid) {
      return res.status(400).json({ error: "uid is required." });
    }
    const profile = ensureReferralProfile({
      uid,
      email: body.email,
      role: body.role,
      userType: body.userType,
      fullName: body.fullName,
      phone: body.phone,
      address: body.address,
      bankName: body.bankName,
      accountNumber: body.accountNumber,
      accountName: body.accountName,
    });

    if (body.referredByHandle && profile && !profile.referred_by_uid) {
      const programType =
        String(body.programType || "").toUpperCase() === "HOME_CARE" ||
        String(body.role || "").toUpperCase() === "CLIENT"
          ? "HOME_CARE"
          : "ACADEMY";
      createOrAttributeReferral({
        handleUsed: String(body.referredByHandle),
        refereeUid: uid,
        refereeName: body.fullName || profile.full_name,
        refereeEmail: body.email || profile.email,
        refereePhone: body.phone || profile.phone,
        refereeAddress: body.address || profile.address,
        programType,
        serviceTier: body.serviceTier || null,
      });
    }

    const refreshed = db
      .prepare("SELECT * FROM user_referrals_profile WHERE uid = ?")
      .get(uid) as any;
    res.json({ success: true, profile: refreshed });
  });

  app.get("/api/referrals/resolve/:handle", (req, res) => {
    const raw = String(req.params.handle || "").trim();
    const clean = normHandle(raw);
    const trackClick = String(req.query?.track || "") === "1";

    if (!clean || !REFERRAL_HANDLE_REGEX.test(clean) || REFERRAL_RESERVED_HANDLES.has(clean)) {
      const msg = "This referral code is not valid.";
      return res.status(404).json({
        valid: false,
        handle: clean,
        error: msg,
        message: msg,
      });
    }

    const profile = lookupProfileByHandle(clean);
    if (!profile) {
      const msg = "No active partner matches that referral username.";
      return res.status(404).json({
        valid: false,
        handle: clean,
        error: msg,
        message: msg,
      });
    }

    if (trackClick) {
      db.prepare(
        "UPDATE user_referrals_profile SET total_clicks = total_clicks + 1, updated_at_iso = ? WHERE uid = ?"
      ).run(new Date().toISOString(), profile.uid);
    }

    const firstName = String(profile.full_name || "VACS Partner").trim().split(/\s+/)[0] || "VACS Partner";
    const isAlias = clean !== profile.referral_handle;
    res.json({
      valid: true,
      handle: profile.referral_handle,
      matchedHandle: clean,
      matchedAlias: isAlias ? clean : null,
      isAlias,
      referrerUid: profile.uid,
      referrerFirstName: firstName,
      referrerDisplayName: firstName,
      referrerRole: profile.role,
      discountPct: 5,
      message: `Referred by @${profile.referral_handle} — Your 5% First-Month / Tuition Discount is active!`,
    });
  });

  app.get("/api/referrals/check-handle/:handle", (req, res) => {
    const clean = normHandle(String(req.params.handle || ""));
    const currentUid = String(req.query?.uid || "").trim();

    if (!REFERRAL_HANDLE_REGEX.test(clean)) {
      const msg = "Use 3 to 20 lowercase letters, numbers, or hyphens only.";
      return res.json({
        available: false,
        handle: clean,
        error: msg,
        reason: msg,
      });
    }
    if (clean.startsWith("-") || clean.endsWith("-")) {
      const msg = "Username cannot start or end with a hyphen.";
      return res.json({
        available: false,
        handle: clean,
        error: msg,
        reason: msg,
      });
    }
    if (REFERRAL_RESERVED_HANDLES.has(clean)) {
      const msg = `"${clean}" is a reserved system name.`;
      return res.json({
        available: false,
        handle: clean,
        error: msg,
        reason: msg,
      });
    }
    if (isHandleTaken(clean, currentUid || undefined)) {
      const msg = "This referral username is already taken.";
      return res.json({
        available: false,
        handle: clean,
        error: msg,
        reason: msg,
      });
    }
    return res.json({
      available: true,
      handle: clean,
      reason: `@${clean} is available!`,
    });
  });

  app.post("/api/referrals/customize-handle", (req, res) => {
    const body = req.body || {};
    const uid = String(body.uid || "").trim();
    const newHandle = normHandle(String(body.newHandle || body.handle || ""));
    const actorRole = String(req.headers["x-vacs-role"] || body.actorRole || "USER").toUpperCase();

    if (!uid || !newHandle) {
      return res.status(400).json({ error: "User ID and new username are required." });
    }

    if (!REFERRAL_HANDLE_REGEX.test(newHandle) || newHandle.startsWith("-") || newHandle.endsWith("-")) {
      const msg = "Use 3 to 20 lowercase letters, numbers, or hyphens only.";
      return res.status(400).json({
        error: msg,
        code: "INVALID_HANDLE",
        message: msg,
      });
    }
    if (REFERRAL_RESERVED_HANDLES.has(newHandle)) {
      const msg = `"${newHandle}" is reserved by VACS and cannot be used.`;
      return res.status(400).json({
        error: msg,
        code: "RESERVED_HANDLE",
        message: msg,
      });
    }

    const profile = ensureReferralProfile({
      uid,
      email: body.email,
      role: body.role,
      fullName: body.fullName,
    });
    if (!profile) {
      return res.status(404).json({ error: "User referral profile not found." });
    }

    if (profile.referral_handle === newHandle) {
      return res.json({
        success: true,
        handle: newHandle,
        profile,
        message: "That is already your active username.",
      });
    }

    if (Number(profile.handle_customized || 0) === 1 && actorRole !== "SUPERADMIN") {
      const msg = "You have already customized your username once. Contact Super Admin for another change.";
      return res.status(403).json({
        error: msg,
        code: "HANDLE_ALREADY_CUSTOMIZED",
        message: msg,
      });
    }

    if (isHandleTaken(newHandle, uid)) {
      const msg = `@${newHandle} is already taken. Please try another username.`;
      return res.status(409).json({
        error: msg,
        code: "HANDLE_TAKEN",
        message: msg,
      });
    }

    const prevHandles: string[] = (() => {
      try {
        return JSON.parse(profile.previous_handles_json || "[]");
      } catch {
        return [];
      }
    })();
    if (profile.referral_handle && !prevHandles.includes(profile.referral_handle)) {
      prevHandles.push(profile.referral_handle);
    }

    const nowIso = new Date().toISOString();
    db.prepare(`
      UPDATE user_referrals_profile
      SET referral_handle = ?,
          previous_handles_json = ?,
          handle_customized = 1,
          updated_at_iso = ?
      WHERE uid = ?
    `).run(newHandle, JSON.stringify(prevHandles), nowIso, uid);

    writeReferralAuditLog(
      uid,
      actorRole,
      "HANDLE_CUSTOMIZED",
      uid,
      `Changed referral username from @${profile.referral_handle} to @${newHandle} (previous handle preserved as alias).`
    );

    const updated = db.prepare("SELECT * FROM user_referrals_profile WHERE uid = ?").get(uid);
    res.json({
      success: true,
      handle: newHandle,
      previousHandles: prevHandles,
      profile: updated,
      message: `Your referral username is now @${newHandle}. Your old link still works too.`,
    });
  });

  app.post("/api/referrals/reward-mode", (req, res) => {
    const body = req.body || {};
    const uid = String(body.uid || "").trim();
    const rewardMode = String(body.rewardMode || "CASH").toUpperCase() === "INVOICE_CREDIT"
      ? "INVOICE_CREDIT"
      : "CASH";
    const profile = db.prepare("SELECT * FROM user_referrals_profile WHERE uid = ?").get(uid) as any;
    if (!profile) {
      return res.status(404).json({ error: "Referral profile not found." });
    }
    if (rewardMode === "INVOICE_CREDIT" && String(profile.role || "").toUpperCase() !== "CLIENT") {
      const msg = "Invoice credit mode is only available for Client accounts.";
      return res.status(403).json({
        error: msg,
        code: "CLIENT_ONLY",
        message: msg,
      });
    }
    db.prepare("UPDATE user_referrals_profile SET reward_mode = ?, updated_at_iso = ? WHERE uid = ?")
      .run(rewardMode, new Date().toISOString(), uid);
    writeReferralAuditLog(
      uid,
      profile.role,
      "REWARD_MODE_CHANGED",
      uid,
      `Updated reward payout preference to ${rewardMode}.`
    );
    const updated = db.prepare("SELECT * FROM user_referrals_profile WHERE uid = ?").get(uid);
    res.json({ success: true, rewardMode, profile: updated });
  });

  app.post("/api/referrals/attribute", (req, res) => {
    const body = req.body || {};
    const handleUsed = String(body.handle || body.referralHandle || "").trim();
    const refereeUid = String(body.refereeUid || body.uid || "").trim();
    const programType = String(body.programType || "ACADEMY").toUpperCase() === "HOME_CARE"
      ? "HOME_CARE"
      : "ACADEMY";

    if (!handleUsed || !refereeUid) {
      return res.status(400).json({ error: "handle and refereeUid are required." });
    }

    const result = createOrAttributeReferral({
      handleUsed,
      refereeUid,
      refereeName: body.refereeName,
      refereeEmail: body.refereeEmail,
      refereePhone: body.refereePhone,
      refereeAddress: body.refereeAddress,
      programType,
      serviceTier: body.serviceTier || null,
    });

    if (!result.ok) {
      return res.status(400).json({ error: result.error, message: result.error });
    }
    res.json({ success: true, referral: result.referral });
  });

  app.get("/api/referrals/dashboard/:uid", (req, res) => {
    const uid = String(req.params.uid || "").trim();
    if (!uid) return res.status(400).json({ error: "uid is required." });

    const hintRole = typeof req.query.role === "string" ? req.query.role : undefined;
    const hintEmail = typeof req.query.email === "string" ? req.query.email : undefined;
    const hintName = typeof req.query.name === "string" ? req.query.name : undefined;
    const hintUserType = typeof req.query.userType === "string" ? req.query.userType : undefined;

    const profile = ensureReferralProfile({
      uid,
      email: hintEmail,
      role: hintRole,
      userType: hintUserType,
      fullName: hintName,
    });

    const referralsRaw = db
      .prepare("SELECT * FROM referrals WHERE referrer_uid = ? ORDER BY created_at_iso DESC")
      .all(uid) as any[];

    const payoutsRaw = db
      .prepare("SELECT * FROM referral_payouts WHERE user_uid = ? ORDER BY created_at_iso DESC")
      .all(uid) as any[];

    const pendingCount = referralsRaw.filter((r) => r.status === "PENDING_PAYMENT").length;
    const activeCount = referralsRaw.filter((r) => r.status === "ACTIVE").length;
    const completedCount = referralsRaw.filter((r) => r.status === "COMPLETED").length;
    const totalEarnedNgn = referralsRaw.reduce((acc, r) => acc + Number(r.total_earned_ngn || 0), 0);

    const maskedHistory = referralsRaw.map((r) => {
      const masked = r.referee_masked_name || maskNamePrivacy(r.referee_name || "");
      return {
        id: r.id,
        refereeNameMasked: masked,
        refereeMaskedName: masked,
        handleUsed: r.handle_used,
        programType: r.program_type,
        serviceTier: r.service_tier,
        rewardMode: r.reward_mode,
        cyclesPaid: Number(r.cycles_paid || 0),
        maxCycles: Number(r.max_cycles || 1),
        totalEarnedNgn: Number(r.total_earned_ngn || 0),
        discountAppliedNgn: Number(r.discount_applied_ngn || 0),
        status: r.status,
        createdAtIso: r.created_at_iso,
      };
    });

    const payouts = payoutsRaw.map((p) => ({
      id: p.id,
      userUid: p.user_uid,
      amountNgn: Number(p.amount_ngn || 0),
      bankName: p.bank_name,
      accountNumber: p.account_number,
      accountName: p.account_name,
      status: p.status,
      bankReference: p.bank_reference || undefined,
      adminNote: p.admin_note || undefined,
      requestedAtIso: p.created_at_iso,
      processedAtIso: p.processed_at_iso || undefined,
    }));

    const previousHandles = (() => {
      try {
        return JSON.parse(profile.previous_handles_json || "[]");
      } catch {
        return [];
      }
    })();

    const statsPayload = {
      totalClicks: Number(profile.total_clicks || 0),
      pendingCount,
      activeCount,
      completedCount,
      pendingReferrals: pendingCount,
      activeReferrals: activeCount,
      completedReferrals: completedCount,
      totalEarnedNgn,
      availableBalanceNgn: Number(profile.referral_wallet_balance_ngn || 0),
      invoiceCreditBalanceNgn: Number(profile.referral_invoice_credit_balance_ngn || 0),
    };

    res.json({
      profile: {
        uid: profile.uid,
        email: profile.email,
        role: profile.role,
        userType: profile.user_type,
        fullName: profile.full_name || "VACS Member",
        referralHandle: profile.referral_handle,
        referral_handle: profile.referral_handle,
        previousHandles,
        handleCustomized: Number(profile.handle_customized || 0) === 1,
        totalClicks: Number(profile.total_clicks || 0),
        walletBalanceNgn: Number(profile.referral_wallet_balance_ngn || 0),
        invoiceCreditBalanceNgn: Number(profile.referral_invoice_credit_balance_ngn || 0),
        preferredRewardMode: profile.reward_mode === "INVOICE_CREDIT" ? "INVOICE_CREDIT" : "CASH",
        bankName: profile.bank_name || "",
        bankAccountNumber: profile.account_number || "",
        bankAccountName: profile.account_name || "",
      },
      stats: statsPayload,
      kpis: statsPayload,
      referrals: maskedHistory,
      payouts,
    });
  });

  app.post("/api/referrals/payout-request", (req, res) => {
    const body = req.body || {};
    const uid = String(body.uid || "").trim();
    const amountNgn = Math.round(Number(body.amountNgn || 0));
    const bankName = String(body.bankName || "").trim();
    const accountNumber = String(body.accountNumber || "").replace(/\D/g, "").slice(0, 14);
    const accountName = String(body.accountName || "").trim();

    if (!uid || !bankName || accountNumber.length < 10 || !accountName) {
      const msg = "Bank name, 10-digit account number, and account name are required.";
      return res.status(400).json({
        error: msg,
        code: "INVALID_PAYOUT_DETAILS",
        message: msg,
      });
    }

    const profile = db.prepare("SELECT * FROM user_referrals_profile WHERE uid = ?").get(uid) as any;
    if (!profile) {
      return res.status(404).json({ error: "Referral profile not found." });
    }

    const balance = Number(profile.referral_wallet_balance_ngn || 0);
    if (amountNgn < 5000) {
      const msg = "Minimum cash withdrawal is ₦5,000.";
      return res.status(400).json({
        error: msg,
        code: "BELOW_MINIMUM_PAYOUT",
        message: msg,
      });
    }
    if (amountNgn > balance) {
      const msg = "Withdrawal amount cannot exceed your available Naira balance.";
      return res.status(400).json({
        error: msg,
        code: "INSUFFICIENT_BALANCE",
        message: msg,
      });
    }

    // Check bank-account self-referral abuse across pending/active referrals
    const referralsForUser = db
      .prepare("SELECT referee_uid, referee_name FROM referrals WHERE referrer_uid = ? AND status != 'VOIDED'")
      .all(uid) as any[];
    for (const refItem of referralsForUser) {
      const refProf = db
        .prepare("SELECT full_name, account_number, account_name FROM user_referrals_profile WHERE uid = ?")
        .get(refItem.referee_uid) as any;
      if (refProf) {
        const refAcct = String(refProf.account_number || "").replace(/\D/g, "");
        const refAcctName = normText(refProf.account_name || refProf.full_name || "");
        if ((refAcct && refAcct === accountNumber) || (refAcctName && refAcctName === normText(accountName))) {
          writeReferralAuditLog(
            uid,
            profile.role,
            "PAYOUT_BANK_FLAGGED",
            uid,
            `Payout bank (${bankName} / ${accountNumber}) matched a referred account (${refItem.referee_uid}).`
          );
          const msg = "This bank account matches one of your referred accounts and cannot be used.";
          return res.status(403).json({
            error: msg,
            code: "FRAUD_BANK_MATCH",
            message: msg,
          });
        }
      }
    }

    const payoutId = `RPAY-${Date.now()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const nowIso = new Date().toISOString();

    db.prepare(`
      UPDATE user_referrals_profile
      SET referral_wallet_balance_ngn = referral_wallet_balance_ngn - ?,
          bank_name = ?,
          account_number = ?,
          account_name = ?,
          updated_at_iso = ?
      WHERE uid = ?
    `).run(amountNgn, bankName, accountNumber, accountName, nowIso, uid);

    db.prepare(`
      INSERT INTO referral_payouts (
        id, user_uid, user_name, user_email, amount_ngn,
        bank_name, account_number, account_name, status, created_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'REQUESTED', ?)
    `).run(
      payoutId,
      uid,
      profile.full_name || accountName,
      profile.email || "",
      amountNgn,
      bankName,
      accountNumber,
      accountName,
      nowIso
    );

    writeReferralAuditLog(
      uid,
      profile.role,
      "PAYOUT_REQUESTED",
      payoutId,
      `Requested ₦${amountNgn.toLocaleString()} withdrawal to ${bankName} (${accountNumber}).`
    );

    res.status(201).json({
      success: true,
      payoutId,
      message: "Payout request sent! Super Admin will review and process your transfer.",
    });
  });

  // =========================================================================
  // SUPER ADMIN REFERRAL CONTROL CENTER ROUTES (STRICTLY SUPERADMIN ONLY)
  // =========================================================================
  const requireSuperAdminHeader = (req: any, res: any): boolean => {
    const roleHeader = String(req.headers["x-vacs-role"] || req.body?.actorRole || "").trim().toUpperCase();
    if (roleHeader !== "SUPERADMIN") {
      res.status(403).json({
        error: "Only Super Admin can access referral payouts and attribution verification.",
        code: "FORBIDDEN_SUPERADMIN_ONLY",
      });
      return false;
    }
    return true;
  };

  app.get("/api/superadmin/referrals/overview", (req, res) => {
    if (!requireSuperAdminHeader(req, res)) return;

    const profilesRaw = db
      .prepare("SELECT uid, full_name, email, role, referral_handle, previous_handles_json, handle_customized, referral_wallet_balance_ngn, referral_invoice_credit_balance_ngn, total_clicks FROM user_referrals_profile ORDER BY updated_at_iso DESC LIMIT 200")
      .all() as any[];

    const profileMap = new Map<string, any>();
    for (const p of profilesRaw) {
      profileMap.set(p.uid, p);
    }

    const referralsRaw = db
      .prepare("SELECT * FROM referrals ORDER BY created_at_iso DESC LIMIT 200")
      .all() as any[];
    const referrals = referralsRaw.map((r) => {
      const refProf = profileMap.get(r.referrer_uid);
      return {
        ...r,
        referrer_name: refProf?.full_name || r.referrer_uid,
        referrer_role: refProf?.role || "MEMBER",
      };
    });

    const payoutsRaw = db
      .prepare("SELECT * FROM referral_payouts ORDER BY created_at_iso DESC LIMIT 200")
      .all() as any[];
    const payouts = payoutsRaw.map((p) => {
      const uProf = profileMap.get(p.user_uid);
      return {
        ...p,
        user_handle: uProf?.referral_handle || "member",
        user_role: uProf?.role || "MEMBER",
      };
    });

    const auditLogsRaw = db
      .prepare("SELECT * FROM referral_audit_logs ORDER BY created_at_iso DESC LIMIT 200")
      .all() as any[];
    const auditLogs = auditLogsRaw.map((l) => ({
      ...l,
      target_uid: l.target_id,
      detail: l.details,
    }));

    const profiles = profilesRaw.map((p) => ({
      uid: p.uid,
      fullName: p.full_name || p.uid,
      email: p.email || "",
      role: p.role,
      referralHandle: p.referral_handle,
      previousHandles: (() => {
        try {
          return JSON.parse(p.previous_handles_json || "[]");
        } catch {
          return [];
        }
      })(),
      handleCustomized: Number(p.handle_customized || 0) === 1,
      walletBalanceNgn: Number(p.referral_wallet_balance_ngn || 0),
      invoiceCreditBalanceNgn: Number(p.referral_invoice_credit_balance_ngn || 0),
      totalClicks: Number(p.total_clicks || 0),
    }));

    res.json({
      referrals,
      payouts,
      auditLogs,
      profiles,
      summary: {
        pendingAttributionCount: referrals.filter((r) => r.status === "PENDING_PAYMENT").length,
        activeEarningCount: referrals.filter((r) => r.status === "ACTIVE").length,
        pendingPayoutCount: payouts.filter((p) => p.status === "REQUESTED" || p.status === "APPROVED").length,
        totalPaidOutNgn: payouts
          .filter((p) => p.status === "PAID")
          .reduce((acc, p) => acc + Number(p.amount_ngn || 0), 0),
      },
    });
  });

  app.post("/api/superadmin/referrals/:id/action", async (req, res) => {
    if (!requireSuperAdminHeader(req, res)) return;
    const id = String(req.params.id || "").trim();
    const action = String(req.body?.action || "").toUpperCase();
    const actorUid = String(req.body?.actorUid || req.body?.adminUid || "SUPERADMIN").trim();
    const note = String(req.body?.note || req.body?.reason || "").trim();
    const nowIso = new Date().toISOString();

    const refRow = db.prepare("SELECT * FROM referrals WHERE id = ?").get(id) as any;
    if (!refRow) return res.status(404).json({ error: "Referral record not found." });

    if (action === "VOID") {
      db.prepare(
        "UPDATE referrals SET status = 'VOIDED', fraud_flag_reason = ?, updated_at_iso = ? WHERE id = ?"
      ).run(note || "Voided by Super Admin", nowIso, id);
      writeReferralAuditLog(
        actorUid,
        "SUPERADMIN",
        "REFERRAL_VOIDED",
        id,
        `Super Admin voided referral ${id}. Reason: ${note || "Policy/Fraud review"}`
      );
      return res.json({ success: true, message: "Referral voided." });
    }

    if (action === "CONFIRM_PAYMENT") {
      if (refRow.status === "VOIDED") {
        return res.status(400).json({ error: "Cannot confirm a voided referral." });
      }
      const manualAmt = Number(req.body?.amountNgn || req.body?.tuitionOrInvoiceAmountNgn || 0);
      if (refRow.program_type === "ACADEMY") {
        const payAmt = manualAmt > 0 ? manualAmt : 30000;
        await settleAcademyReferralReward(refRow.referee_uid, payAmt, `SA-VERIFY-${Date.now()}`, nowIso);
      } else {
        const tierRateFallback = refRow.service_tier || "TIER_2";
        const defaultAmounts: Record<string, number> = {
          TIER_1: 120000,
          TIER_2: 150000,
          TIER_3: 200000,
          TIER_4: 260000,
          TIER_5: 140000,
        };
        const fakeInv = {
          id: `SA-INV-${Date.now()}`,
          invoice_number: `SA-CONF-${Date.now().toString().slice(-4)}`,
          client_id: refRow.referee_uid,
          client_record_id: refRow.referee_uid,
          client_name: refRow.referee_name,
          client_phone: refRow.referee_phone,
          service_location: refRow.referee_address,
          service_package: tierRateFallback,
          amount: manualAmt > 0 ? manualAmt : defaultAmounts[tierRateFallback] || 150000,
        };
        await settleHomeCareInvoiceReferralReward(fakeInv, nowIso);
      }
      writeReferralAuditLog(
        actorUid,
        "SUPERADMIN",
        "REFERRAL_PAYMENT_VERIFIED",
        id,
        `Super Admin confirmed cleared payment on referral ${id}. ${note}`
      );
      return res.json({ success: true, message: "Payment confirmed and referral reward credited." });
    }

    res.status(400).json({ error: "Unknown action. Use CONFIRM_PAYMENT or VOID." });
  });

  app.post("/api/superadmin/referral-payouts/:id/action", (req, res) => {
    if (!requireSuperAdminHeader(req, res)) return;
    const id = String(req.params.id || "").trim();
    const action = String(req.body?.action || "").toUpperCase();
    const actorUid = String(req.body?.actorUid || req.body?.adminUid || "SUPERADMIN").trim();
    const bankReference = String(req.body?.bankReference || "").trim();
    const adminNote = String(req.body?.adminNote || "").trim();
    const nowIso = new Date().toISOString();

    const payout = db.prepare("SELECT * FROM referral_payouts WHERE id = ?").get(id) as any;
    if (!payout) return res.status(404).json({ error: "Payout request not found." });

    if (action === "APPROVE") {
      db.prepare(`
        UPDATE referral_payouts
        SET status = 'APPROVED', admin_note = ?, processed_by_uid = ?, processed_at_iso = ?
        WHERE id = ?
      `).run(adminNote || "Approved for transfer", actorUid, nowIso, id);
      writeReferralAuditLog(
        actorUid,
        "SUPERADMIN",
        "PAYOUT_APPROVED",
        id,
        `Approved ₦${Number(payout.amount_ngn).toLocaleString()} payout for ${payout.user_name || payout.user_uid}.`
      );
      return res.json({ success: true, message: "Payout approved." });
    }

    if (action === "MARK_PAID") {
      if (!bankReference) {
        const msg = "Please enter a bank transfer reference before marking as Paid.";
        return res.status(400).json({
          error: msg,
          code: "BANK_REF_REQUIRED",
          message: msg,
        });
      }
      db.prepare(`
        UPDATE referral_payouts
        SET status = 'PAID', bank_reference = ?, admin_note = ?, processed_by_uid = ?, processed_at_iso = ?
        WHERE id = ?
      `).run(bankReference, adminNote || "Bank transfer completed", actorUid, nowIso, id);
      writeReferralAuditLog(
        actorUid,
        "SUPERADMIN",
        "PAYOUT_MARKED_PAID",
        id,
        `Marked ₦${Number(payout.amount_ngn).toLocaleString()} paid to ${payout.bank_name} (${payout.account_number}). Bank Ref: ${bankReference}`
      );
      return res.json({ success: true, message: "Payout marked as paid." });
    }

    if (action === "REJECT") {
      if (payout.status !== "REJECTED" && payout.status !== "PAID") {
        db.prepare(`
          UPDATE user_referrals_profile
          SET referral_wallet_balance_ngn = referral_wallet_balance_ngn + ?, updated_at_iso = ?
          WHERE uid = ?
        `).run(Number(payout.amount_ngn || 0), nowIso, payout.user_uid);
      }
      db.prepare(`
        UPDATE referral_payouts
        SET status = 'REJECTED', admin_note = ?, processed_by_uid = ?, processed_at_iso = ?
        WHERE id = ?
      `).run(adminNote || "Voided / Rejected by Super Admin", actorUid, nowIso, id);
      writeReferralAuditLog(
        actorUid,
        "SUPERADMIN",
        "PAYOUT_REJECTED",
        id,
        `Rejected payout ${id} and refunded ₦${Number(payout.amount_ngn).toLocaleString()} back to wallet. Note: ${adminNote}`
      );
      return res.json({ success: true, message: "Payout rejected and balance returned." });
    }

    res.status(400).json({ error: "Unknown payout action. Use APPROVE, MARK_PAID, or REJECT." });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
