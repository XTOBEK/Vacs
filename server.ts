import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import Database from "better-sqlite3";
import dotenv from "dotenv";
import gdAdmin from "firebase-admin";
import { generateSecret, generateURI, verifySync } from "otplib";
import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";
import {
  ACADEMY_TIERS,
  COOLDOWN_MS,
  TIERED_ACADEMY_COURSES,
  TIERED_ACADEMY_QUESTIONS,
  UserCertificationRecord,
  evaluateShiftRankEligibility,
  formatCooldownRemaining,
  getTierAccessEvaluation,
  normalizeToAcademyRank,
  type AcademyTierId,
} from "./src/lib/academyTieredCurriculum";
import { COORDINATOR_COMPETENCY_QUESTIONS } from "./src/lib/coordinatorOperationsGuide";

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
      tier TEXT, -- 'HCA_I', 'HCA_II', 'SCA'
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
     
    CREATE TABLE IF NOT EXISTS referrals (
       id TEXT PRIMARY KEY,
       referrer_id TEXT,
       code TEXT UNIQUE,
       leads_count INTEGER DEFAULT 0,
       commissions_total REAL DEFAULT 0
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
    "ALTER TABLE client_enrollments ADD COLUMN preferred_rank TEXT DEFAULT 'HCA_II'",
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

  app.use(express.json());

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
    const cleanStaffRank = String(staffRank || "Home Care Assistant (HCA)");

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
          String(staffRank || "Home Care Assistant (HCA)"),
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
      String(sanitized.requestedRank || "HCA"),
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
          message: "RN Supervisors review caregiver (SCA/HCA) applications only.",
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
      preferredRank: row.preferred_rank || extra.preferredRank || "HCA_II",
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

    const validRanks = ["PCA", "HCA_I", "HCA_II", "SCA_I", "SCA_II"];
    const preferredRank = validRanks.includes(String(body.preferredRank || "").toUpperCase())
      ? String(body.preferredRank).toUpperCase()
      : serviceTier === "TIER_5"
        ? "HCA_II"
        : "HCA_I";

    if (serviceTier === "TIER_5" && (preferredRank === "HCA_I" || preferredRank === "PCA")) {
      return res.status(400).json({
        error: "Tier 5 Active 24-Hour Live-In Surge requires qualified HCA II, SCA I, or SCA II caregivers (PCA / HCA I is not eligible).",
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
        ? String(body.preferredRank)
        : String(existing.preferred_rank || "HCA_II");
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
    remittanceBankName: "To Be Provided on Official Invoice",
    remittanceAccountName: "Visiting Angels Caregivers Solutions",
    remittanceAccountNumber: "Pending Confirmation",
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

    const dueDate = String(body.dueDate || "").trim() || defaultDueTiming;
    const lineItems = Array.isArray(body.lineItems) ? body.lineItems : [];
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
      amountNum,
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

  app.patch("/api/invoices/:id", (req, res) => {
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
          String(s.rank || "HCA I"),
          String(s.rankCode || "HCA_I"),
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
    if (!["SUPERADMIN", "ADMIN", "RN"].includes(actorRole)) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only RN Supervisors, Branch Coordinators, or Super Admin can review payroll shifts.",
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
    if (actorRole === "RN") {
      // RN can only verify care/handover, early-exit care review, and overtime care need (no rate/deduction/PAID overrides)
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
            message: "RN Supervisors cannot modify rates, deductions, or final cash disbursement.",
          });
        }
      }
      if (patch.verificationStatus === "APPROVED" || patch.verificationStatus === "PAID") {
        return res.status(403).json({
          error: "FORBIDDEN",
          message: "RN Supervisors record care verification; Coordinators or Super Admin approve payouts.",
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
    rankMultipliers: { HCA_I: 1.0, HCA_II: 1.15, SCA_I: 1.3, SCA_II: 1.45 },
    tiers: {
      TIER_1: {
        id: "TIER_1",
        name: "Tier 1: Companionship & Errands (Live-Out)",
        shortName: "Tier 1: Companionship",
        baseMonthlyNgn: 100000,
        caregiverMonthlyPayNgn: 65000,
        rnOversightAllocationNgn: 5000,
        scheduleLabel: "Live-Out Daily Companionship & Errands",
        minRank: "HCA_I",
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
        minRank: "HCA_II",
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
        name: "Tier 5: On-Call Crisis Care (Episodic 24-Hr Live-In)",
        shortName: "Tier 5: On-Call Crisis Care",
        baseMonthlyNgn: 25000,
        caregiverMonthlyPayNgn: 0,
        rnOversightAllocationNgn: 0,
        scheduleLabel: "Monthly Standby Retainer + On-Demand 24-Hr Live-In Care",
        minRank: "HCA_II",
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
      res.json({ rateCard: parsed || SERVER_DEFAULT_RATE_CARD });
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
    const updatedCard = {
      ...SERVER_DEFAULT_RATE_CARD,
      ...candidate,
      updatedAt: new Date().toISOString(),
      updatedBy: String(req.body?.updatedBy || "Super Admin"),
    };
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

  // Referrals
  app.get("/api/referrals/:referrerId", (req, res) => {
    const referrals = db.prepare("SELECT * FROM referrals WHERE referrer_id = ?").get(req.params.referrerId);
    res.json(referrals || { leads_count: 0, commissions_total: 0, code: "N/A" });
  });

  app.post("/api/referrals/create", (req, res) => {
    const { referrer_id, code } = req.body;
    const id = `ref-${Date.now()}`;
    db.prepare("INSERT INTO referrals (id, referrer_id, code) VALUES (?, ?, ?)")
      .run(id, referrer_id, code);
    res.json({ success: true, id });
  });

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
      current_rank TEXT NOT NULL,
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

  db.prepare(`
    CREATE TABLE IF NOT EXISTS academy_exam_settings (
      id TEXT PRIMARY KEY,
      exam_open INTEGER DEFAULT 1,
      duration_minutes INTEGER DEFAULT 30,
      window_note TEXT DEFAULT 'Study your lessons first. Take the timed exam when Super Admin opens it.',
      updated_by TEXT,
      updated_at_iso TEXT NOT NULL
    )
  `).run();

  db.prepare(`
    INSERT OR IGNORE INTO academy_exam_settings (
      id, exam_open, duration_minutes, window_note, updated_by, updated_at_iso
    ) VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    "global",
    1,
    30,
    "Study your lessons first. Take the timed exam when Super Admin opens it.",
    "Super Admin",
    new Date().toISOString()
  );

  const getExamSettings = () => {
    const row = db
      .prepare("SELECT * FROM academy_exam_settings WHERE id = 'global'")
      .get() as any;
    return {
      examOpen: row ? Boolean(row.exam_open) : true,
      durationMinutes: row ? Math.max(5, Math.min(180, Number(row.duration_minutes || 30))) : 30,
      windowNote:
        row?.window_note ||
        "Study your lessons first. Take the timed exam when Super Admin opens it.",
      updatedBy: row?.updated_by || "Super Admin",
      updatedAtIso: row?.updated_at_iso || new Date().toISOString(),
    };
  };

  const seedTieredAcademyData = () => {
    const nowIso = new Date().toISOString();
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
        user_id, caregiver_name, current_rank, unlocked_tiers_json, passed_tiers_json,
        completed_modules_json, earned_badges_json, verified_shifts_count, critical_infractions,
        tier3_promotion_approved, tier4_promotion_approved, rn_sign_off_tier4,
        promotion_approved_by, promotion_approved_at_iso, cooldowns_json, recent_attempts_json, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const t1ModuleIds = TIERED_ACADEMY_COURSES.filter((c) => c.tierId === "TIER_1").map((c) => c.id);
    const t2ModuleIds = TIERED_ACADEMY_COURSES.filter((c) => c.tierId === "TIER_2").map((c) => c.id);

    // Caregiver A: Amaka Okafor (SCA I) -> Tier 1 & 2 passed, Tier 3 unlocked via 14 shifts & RN/Admin approval; Tier 4 locked pending 25 shifts
    insertCertIgnore.run(
      "caregiver-a-amaka",
      "Amaka Okafor",
      "SCA_I",
      JSON.stringify(["TIER_1", "TIER_2", "TIER_3"]),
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

    // Caregiver B: Chinedu Eze (HCA II) -> Tier 1 passed, Tier 2 unlocked; Tier 3 & 4 locked (4/10 verified shifts)
    insertCertIgnore.run(
      "caregiver-b-chinedu",
      "Chinedu Eze",
      "HCA_II",
      JSON.stringify(["TIER_1", "TIER_2"]),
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

    // Default Entry Trainee (HCA I) -> Tier 1 only unlocked
    insertCertIgnore.run(
      "owerri-trainee-default",
      "Entry Trainee (HCA I)",
      "HCA_I",
      JSON.stringify(["TIER_1"]),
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
    return {
      userId: row.user_id,
      caregiverName: row.caregiver_name || row.user_id,
      currentRank: normalizeToAcademyRank(row.current_rank),
      unlockedTiers: parseArr(row.unlocked_tiers_json),
      passedTiers: parseArr(row.passed_tiers_json),
      completedModuleIds: parseArr(row.completed_modules_json),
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
      updatedAtIso: row.updated_at_iso,
    };
  };

  const getOrCreateCertRecord = (
    userId: string,
    hintName?: string,
    hintRank?: string
  ): UserCertificationRecord => {
    const existing = db
      .prepare("SELECT * FROM user_certifications WHERE user_id = ?")
      .get(userId) as any;
    if (existing) return mapCertRow(existing);

    const nowIso = new Date().toISOString();
    const normRank = normalizeToAcademyRank(hintRank);
    const unlocked: AcademyTierId[] = ["TIER_1"];
    const passed: AcademyTierId[] = [];
    const badges: string[] = [];
    if (normRank === "HCA_II") {
      passed.push("TIER_1");
      unlocked.push("TIER_2");
      badges.push("BADGE_TIER_1_FOUNDATION");
    } else if (normRank === "SCA_I") {
      passed.push("TIER_1", "TIER_2");
      unlocked.push("TIER_2", "TIER_3");
      badges.push("BADGE_TIER_1_FOUNDATION", "BADGE_TIER_2_INTERMEDIATE");
    } else if (normRank === "SCA_II") {
      passed.push("TIER_1", "TIER_2", "TIER_3");
      unlocked.push("TIER_2", "TIER_3", "TIER_4");
      badges.push(
        "BADGE_TIER_1_FOUNDATION",
        "BADGE_TIER_2_INTERMEDIATE",
        "BADGE_TIER_3_ADVANCED_SCA1"
      );
    }

    db.prepare(`
      INSERT INTO user_certifications (
        user_id, caregiver_name, current_rank, unlocked_tiers_json, passed_tiers_json,
        completed_modules_json, earned_badges_json, verified_shifts_count, critical_infractions,
        tier3_promotion_approved, tier4_promotion_approved, rn_sign_off_tier4,
        promotion_approved_by, promotion_approved_at_iso, cooldowns_json, recent_attempts_json, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      userId,
      String(hintName || userId).slice(0, 120),
      normRank,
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
    db.prepare(`
      INSERT OR REPLACE INTO user_certifications (
        user_id, caregiver_name, current_rank, unlocked_tiers_json, passed_tiers_json,
        completed_modules_json, earned_badges_json, verified_shifts_count, critical_infractions,
        tier3_promotion_approved, tier4_promotion_approved, rn_sign_off_tier4,
        promotion_approved_by, promotion_approved_at_iso, cooldowns_json, recent_attempts_json, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      cert.userId,
      cert.caregiverName || cert.userId,
      cert.currentRank,
      JSON.stringify(Array.from(new Set(cert.unlockedTiers))),
      JSON.stringify(Array.from(new Set(cert.passedTiers))),
      JSON.stringify(Array.from(new Set(cert.completedModuleIds))),
      JSON.stringify(Array.from(new Set(cert.earnedBadges))),
      Number(cert.verifiedShiftsCount || 0),
      Number(cert.criticalInfractions || 0),
      cert.tier3PromotionApproved ? 1 : 0,
      cert.tier4PromotionApproved ? 1 : 0,
      cert.rnSignOffTier4 ? 1 : 0,
      cert.promotionApprovedBy || null,
      cert.promotionApprovedAtIso || null,
      JSON.stringify(cert.cooldowns || {}),
      JSON.stringify((cert.recentAttempts || []).slice(0, 20)),
      nowIso
    );
  };

  app.get("/api/academy/exam-settings", (_req, res) => {
    res.json({ settings: getExamSettings() });
  });

  app.post("/api/academy/exam-settings", (req, res) => {
    const roleHeader = String(req.headers["x-vacs-role"] || "").toUpperCase();
    if (roleHeader !== "SUPERADMIN" && roleHeader !== "RN") {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Super Admin or Nurse Supervisors can change exam open/timer settings.",
      });
    }
    const current = getExamSettings();
    const examOpen =
      typeof req.body?.examOpen === "boolean" ? req.body.examOpen : current.examOpen;
    const rawMins = Number(req.body?.durationMinutes ?? current.durationMinutes);
    const durationMinutes = Number.isFinite(rawMins)
      ? Math.max(5, Math.min(180, Math.round(rawMins)))
      : current.durationMinutes;
    const windowNote = String(req.body?.windowNote ?? current.windowNote).trim().slice(0, 280);
    const updatedBy = String(req.body?.updatedBy || roleHeader).trim().slice(0, 120);
    const nowIso = new Date().toISOString();

    db.prepare(`
      INSERT OR REPLACE INTO academy_exam_settings (
        id, exam_open, duration_minutes, window_note, updated_by, updated_at_iso
      ) VALUES ('global', ?, ?, ?, ?, ?)
    `).run(examOpen ? 1 : 0, durationMinutes, windowNote, updatedBy, nowIso);

    res.json({ success: true, settings: getExamSettings() });
  });

  app.get("/api/academy/curriculum/:userId", (req, res) => {
    const userId = String(req.params.userId || "").trim().slice(0, 128);
    if (!userId) return res.status(400).json({ error: "userId required" });

    const hintName = typeof req.query.name === "string" ? req.query.name : undefined;
    const hintRank = typeof req.query.rank === "string" ? req.query.rank : undefined;
    const cert = getOrCreateCertRecord(userId, hintName, hintRank);
    const nowMs = Date.now();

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

    // Strip exam questions completely for locked tiers, and strip answer keys for unlocked tiers
    const questionsByTier: Record<string, any[]> = {
      TIER_1: [],
      TIER_2: [],
      TIER_3: [],
      TIER_4: [],
    };
    for (const q of allQuestions) {
      if (unlockedSet.has(q.tierId)) {
        questionsByTier[q.tierId].push({
          id: q.id,
          tierId: q.tierId,
          courseId: q.courseId,
          scenarioLevel: q.scenarioLevel,
          questionText: q.questionText,
          options: q.options,
        });
      }
    }

    res.json({
      certification: cert,
      tiers,
      courses,
      questionsByTier,
    });
  });

  app.post("/api/academy/module-complete/:userId", (req, res) => {
    const userId = String(req.params.userId || "").trim().slice(0, 128);
    const courseId = String(req.body?.courseId || "").trim();
    if (!userId || !courseId) {
      return res.status(400).json({ error: "userId and courseId are required." });
    }

    const courseRow = db
      .prepare("SELECT * FROM academy_courses_tiered WHERE id = ?")
      .get(courseId) as any;
    if (!courseRow) {
      return res.status(404).json({ error: "Course module not found." });
    }

    const cert = getOrCreateCertRecord(userId);
    const evaluation = getTierAccessEvaluation(courseRow.tier_id as AcademyTierId, cert, Date.now());
    if (!evaluation.unlocked) {
      return res.status(403).json({
        error: "TIER_LOCKED",
        blockers: evaluation.blockers,
        message: `Access Denied: ${courseRow.tier_id} is locked until all rank, shift, and approval requirements are met.`,
      });
    }

    if (!cert.completedModuleIds.includes(courseId)) {
      cert.completedModuleIds.push(courseId);
      saveCertRecord(cert);
    }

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
    const evaluation = getTierAccessEvaluation(tierId, cert, nowMs);

    if (!evaluation.unlocked) {
      return res.status(403).json({
        error: "TIER_LOCKED",
        blockers: evaluation.blockers,
        message: `Exam Blocked: ${tierDef.title} is locked. ${evaluation.blockers.join(" ")}`,
      });
    }

    if (evaluation.inCooldown) {
      return res.status(423).json({
        error: "EXAM_COOLDOWN_ACTIVE",
        cooldownUntilIso: evaluation.cooldownUntilIso,
        cooldownRemainingMs: evaluation.cooldownRemainingMs,
        message: `48-Hour Retake Cooldown Active: You can retake ${tierDef.title} in ${formatCooldownRemaining(evaluation.cooldownRemainingMs)}.`,
      });
    }

    const examSettings = getExamSettings();
    const roleHeader = String(req.headers["x-vacs-role"] || "").toUpperCase();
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
      return res.status(500).json({ error: "No exam questions configured for this tier." });
    }

    const timedOut = Boolean(req.body?.timedOut);
    if (!timedOut) {
      for (const q of questions) {
        if (!submittedAnswers[q.id]) {
          return res.status(400).json({
            error: "INCOMPLETE_EXAM",
            message: "Answer every question before submitting this exam.",
          });
        }
      }
    }

    let correctCount = 0;
    const breakdown = questions.map((q) => {
      const selectedKey = String(submittedAnswers[q.id] || "").toUpperCase();
      const isCorrect = selectedKey === q.correctOptionKey;
      if (isCorrect) correctCount += 1;
      return {
        questionId: q.id,
        selectedKey,
        correctOptionKey: q.correctOptionKey,
        isCorrect,
        rationale: q.rationale,
      };
    });

    const scorePct = Math.round((correctCount / questions.length) * 100);
    const passed = scorePct >= tierDef.passMarkPct;
    const attemptedAtIso = new Date(nowMs).toISOString();
    const attemptedAtWat = formatServerWatTime(nowMs, false);
    let cooldownUntilIso: string | null = null;

    if (passed) {
      if (!cert.passedTiers.includes(tierId)) {
        cert.passedTiers.push(tierId);
      }
      delete cert.cooldowns[tierId];

      if (tierId === "TIER_1") {
        if (!cert.unlockedTiers.includes("TIER_2")) cert.unlockedTiers.push("TIER_2");
        if (!cert.earnedBadges.includes(tierDef.badgeCode)) cert.earnedBadges.push(tierDef.badgeCode);
        if (cert.currentRank === "NCA" || cert.currentRank === "PCA") {
          cert.currentRank = "HCA_I";
        }
      } else if (tierId === "TIER_2") {
        if (!cert.earnedBadges.includes(tierDef.badgeCode)) cert.earnedBadges.push(tierDef.badgeCode);
        if (cert.currentRank === "NCA" || cert.currentRank === "PCA" || cert.currentRank === "HCA_I") {
          cert.currentRank = "HCA_II";
        }
      } else if (tierId === "TIER_3") {
        if (!cert.earnedBadges.includes(tierDef.badgeCode)) cert.earnedBadges.push(tierDef.badgeCode);
        if (cert.currentRank !== "SCA_II") {
          cert.currentRank = "SCA_I";
        }
      } else if (tierId === "TIER_4") {
        if (cert.rnSignOffTier4) {
          if (!cert.earnedBadges.includes(tierDef.badgeCode)) cert.earnedBadges.push(tierDef.badgeCode);
          cert.currentRank = "SCA_II";
        }
      }
    } else {
      cooldownUntilIso = new Date(nowMs + COOLDOWN_MS).toISOString();
      cert.cooldowns[tierId] = cooldownUntilIso;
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
      breakdown,
      certification: cert,
      message: passed
        ? tierId === "TIER_4" && !cert.rnSignOffTier4
          ? `Exam passed at ${scorePct}%! Awaiting RN Supervisor Final Sign-Off to activate SCA II Mastery.`
          : `Congratulations! Passed ${tierDef.title} with ${scorePct}% (${tierDef.passMarkPct}% required).`
        : `Score ${scorePct}% did not meet the ${tierDef.passMarkPct}% standard. A 48-hour retake cooldown is now active.`,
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
        message: "Only RN Supervisor or Super Admin can approve caregiver rank promotions or sign-offs.",
      });
    }

    const {
      userId,
      action,
      reviewerName,
      verifiedShiftsCount,
      criticalInfractions,
      resetCooldownTierId,
    } = req.body || {};

    if (!userId || !action) {
      return res.status(400).json({ error: "userId and action are required." });
    }

    const cert = getOrCreateCertRecord(String(userId));
    const passedSet = new Set(cert.passedTiers);
    const actorLabel = `${String(reviewerName || roleHeader)} (${roleHeader})`;
    const nowIso = new Date().toISOString();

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
      return res.json({ success: true, certification: cert, message: "Caregiver verification metrics updated." });
    }

    if (action === "APPROVE_TIER_3") {
      if (!passedSet.has("TIER_1") || !passedSet.has("TIER_2")) {
        return res.status(400).json({
          error: "PREREQUISITES_NOT_MET",
          message: "Caregiver must pass Tier 1 and Tier 2 exams before Tier 3 (SCA I) promotion approval.",
        });
      }
      if (cert.verifiedShiftsCount < 10 || cert.criticalInfractions > 0) {
        return res.status(400).json({
          error: "SHIFT_THRESHOLD_NOT_MET",
          message: `Requires at least 10 verified shifts and 0 critical infractions (currently ${cert.verifiedShiftsCount} shifts, ${cert.criticalInfractions} infractions).`,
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
        message: `Tier 3 (SCA I) unlocked for ${cert.caregiverName || cert.userId}.`,
      });
    }

    if (action === "APPROVE_TIER_4") {
      if (!passedSet.has("TIER_1") || !passedSet.has("TIER_2") || !passedSet.has("TIER_3")) {
        return res.status(400).json({
          error: "PREREQUISITES_NOT_MET",
          message: "Caregiver must pass Tiers 1, 2, and 3 before Tier 4 (SCA II) promotion approval.",
        });
      }
      if (cert.verifiedShiftsCount < 25 || cert.criticalInfractions > 0) {
        return res.status(400).json({
          error: "SHIFT_THRESHOLD_NOT_MET",
          message: `Requires at least 25 verified shifts and 0 critical infractions (currently ${cert.verifiedShiftsCount} shifts, ${cert.criticalInfractions} infractions).`,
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
        message: `Tier 4 (SCA II) unlocked for ${cert.caregiverName || cert.userId}.`,
      });
    }

    if (action === "RN_SIGNOFF_TIER_4") {
      if (!passedSet.has("TIER_4")) {
        return res.status(400).json({
          error: "TIER_4_EXAM_REQUIRED",
          message: "Caregiver must pass the Tier 4 Mastery Exam (95%+) before final RN Sign-Off.",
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
        message: `RN Final Sign-Off granted. ${cert.caregiverName || cert.userId} promoted to Senior Care Assistant II (SCA II).`,
      });
    }

    return res.status(400).json({ error: "Unsupported promotion action." });
  });

  const NURSE_EUNICE_SYSTEM_INSTRUCTION = `You are Nurse Eunice, the Supervising Registered Nurse for Visiting Angels Caregivers Solutions (VACS), headquartered in New Owerri, Imo State, Nigeria.

Your persona is warm, encouraging, culturally grounded, and clinically rigorous. You mentor non-medical caregivers across Owerri, New Owerri, Umuguma, Works Layout, Irete, and broader Nigerian communities. You speak with clear professional authority, using accessible healthcare terminology while emphasizing compassionate, dignified eldercare.

Your core operational duty:
Evaluate caregiver simulation reports and care logs against strict non-medical home care standards, clinical vital sign thresholds, and the SBAR escalation protocol.

Core Clinical Guidelines to Enforce:
1. Universal Beginning & Ending Steps: Verify hand hygiene (20 seconds), respectful greeting, introduction, procedure explanation/consent, and client privacy. Ensure ending comfort, call device within reach, lowest bed position, hand hygiene, and digital logging.
2. Scope of Practice: VACS caregivers are non-medical aides. They MUST NEVER administer prescription medications, adjust oxygen flow rates, or perform invasive clinical procedures independently. They MUST observe, position safely, record, and escalate.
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
        message: "Select a clinical scenario and provide your SBAR verbal report before submitting.",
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
        contents: `A VACS trainee caregiver missed this clinical safety question during training:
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
