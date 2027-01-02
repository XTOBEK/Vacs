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
  PACE_LABELS,
  createDefaultIndividualPlan,
  deriveIndividualProgressPct,
  deriveTrainingTrackerStatus,
  evaluateFastTrackCertificationGate,
  getPrimaryJoiningDate,
  getTargetCompletionDate,
  getTrainingStartDate,
  normalizeLearningPace,
  type AcademyTimelineEvent,
  type IndividualClassAssignment,
  type IndividualLearningPace,
  type IndividualScheduledExam,
  type LearnerIndividualPlanProfile,
} from "./src/lib/academyIndividualPlan";
import {
  STUDY_LIBRARY_UNITS,
  formatWaitDurationDaysHours,
  sanitizeStudyLibraryForClient,
} from "./src/lib/academyStudyLibrary";
import {
  DEFAULT_ACADEMY_POLICY_SETTINGS,
  DEFAULT_PROGRAMME_POLICIES,
  evaluateProgrammeCertificateEligibility,
  type AcademyPolicySettings,
  type ProgrammeCode,
} from "./src/lib/academyFramework";
import { COORDINATOR_COMPETENCY_QUESTIONS } from "./src/lib/coordinatorOperationsGuide";
import { getRankDefinition, normalizeRateCardConfig, type RateCardConfig } from "./src/lib/vacsTypes";
import {
  CREATOR_OUTREACH_REGISTER,
  CREATOR_OUTREACH_STATUSES,
  OFFICIAL_CREATOR_AGREEMENT_DETAILS,
} from "./src/lib/creatorOutreachRegister";
import {
  VACS_EMAIL_TEMPLATES,
  ZOHO_SENDERS,
  createZohoMailService,
  formatWatTimestamp,
  getDefaultSenderForRoleOrEvent,
  normalizeSenderEmail,
} from "./server/zohoMail";
import { WalletEngine } from "./server/walletEngine";
import { registerWalletRoutes } from "./server/walletRoutes";
import { registerTendawellRoutes } from "./server/tendawellRoutes";
import { registerAcademyVideoRoutes } from "./server/academyVideoRoutes";
import {
  checkShiftPayrollEligibility,
  computeHospitalisationSplit,
} from "./src/lib/tendawellTypes";
import {
  USERNAME_REGEX_SERVER,
  REFERRAL_CODE_REGEX_SERVER,
  RESERVED_USERNAMES_SERVER,
  normalizeUsernameServer,
  normalizeReferralCodeServer,
  validateUsernameServer,
  isGenericUsernameValue,
  generateUniqueReferralCode,
  planLegacyReferralMigration,
  type LegacyMemberRecord,
} from "./server/referralMigration";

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

  // Content Security Policy & iframe headers allowing VACS Team Cliq, Firebase Auth/Firestore, and payment portals across all dashboards
  app.use((_req, res, next) => {
    res.setHeader(
      "Content-Security-Policy",
      [
        "default-src 'self' https: data: blob:",
        "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: https://apis.google.com https://www.gstatic.com https://maps.googleapis.com https://maps.gstatic.com https://js.paystack.co https://checkout.flutterwave.com https://cliq.zoho.com https://*.zoho.com https://*.zohocdn.com https://translate.google.com https://translate.googleapis.com https://analytics.ahrefs.com",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://maps.googleapis.com https://*.zohocdn.com https://translate.googleapis.com",
        "font-src 'self' data: https://fonts.gstatic.com https://*.zohocdn.com",
        "img-src 'self' data: blob: https:",
        "media-src 'self' blob: data: https://storage.googleapis.com https://firebasestorage.googleapis.com",
        "connect-src 'self' https: wss: data: blob:",
        "worker-src 'self' blob:",
        "frame-src 'self' https://*.firebaseapp.com https://*.googleapis.com https://accounts.google.com https://www.google.com https://cliq.zoho.com https://*.zoho.com https://*.zohopublic.com https://checkout.paystack.com https://checkout.flutterwave.com",
        "frame-ancestors 'self' https://*.run.app https://aistudio.google.com https://*.google.com",
      ].join("; ")
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });

  // Initialize DB with resilience against corruption
  let db: any;
  try {
    db = new Database("vacs.db", { timeout: 7000 });
    db.pragma("journal_mode = DELETE");
    db.pragma("synchronous = NORMAL");
    db.pragma("busy_timeout = 7000");
  } catch (err) {
    console.warn("[Database] Initial open error, cleaning up stale lock/journal files:", err);
    try {
      ["vacs.db-wal", "vacs.db-shm"].forEach((file) => {
        if (fs.existsSync(file)) {
          try { fs.unlinkSync(file); } catch { /* ignore */ }
        }
      });
      db = new Database("vacs.db", { timeout: 7000 });
      db.pragma("journal_mode = DELETE");
      db.pragma("busy_timeout = 7000");
    } catch (recoveryErr) {
      console.error("[Database] Critical failure, archiving and re-initializing:", recoveryErr);
      const ts = Date.now();
      ["vacs.db", "vacs.db-wal", "vacs.db-shm"].forEach((file) => {
        if (fs.existsSync(file)) {
          try { fs.renameSync(file, `${file}.corrupt.${ts}`); } catch { /* ignore */ }
        }
      });
      db = new Database("vacs.db", { timeout: 7000 });
      db.pragma("journal_mode = DELETE");
    }
  }

  let httpServer: ReturnType<typeof app.listen> | null = null;
  let viteServer: Awaited<ReturnType<typeof createViteServer>> | null = null;

  const gracefulShutdown = () => {
    const forceExit = setTimeout(() => process.exit(0), 500);
    forceExit.unref();
    try {
      if (viteServer) {
        void viteServer.close().catch(() => {});
      }
      if (httpServer) {
        httpServer.closeAllConnections?.();
        httpServer.close(() => {
          try {
            if (db && db.open) {
              db.close();
            }
          } catch { /* ignore */ }
          process.exit(0);
        });
        return;
      }
      if (db && db.open) {
        db.close();
      }
    } catch { /* ignore */ }
    process.exit(0);
  };
  process.on("SIGINT", gracefulShutdown);
  process.on("SIGTERM", gracefulShutdown);

  // Create Tables
  db.exec(`
    CREATE TABLE IF NOT EXISTS inquiries (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT,
      location_lga TEXT,
      message TEXT NOT NULL,
      status TEXT DEFAULT 'NEW',
      created_at_iso TEXT NOT NULL
    );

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

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS staff_reprimands (
      strike_id TEXT PRIMARY KEY,
      staff_id TEXT NOT NULL,
      staff_uid TEXT NOT NULL,
      staff_name TEXT NOT NULL,
      strike_number INTEGER NOT NULL,
      category TEXT NOT NULL,
      issued_by_role TEXT NOT NULL,
      issued_by_staff_id TEXT NOT NULL,
      issued_by_name TEXT NOT NULL,
      reason TEXT NOT NULL,
      timestamp_iso TEXT NOT NULL,
      timestamp_wat TEXT NOT NULL,
      acknowledged_at_iso TEXT,
      acknowledged_at_wat TEXT,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      revoked_by TEXT,
      revoke_reason TEXT
    );

    CREATE TABLE IF NOT EXISTS id_sequences (
      card_type TEXT NOT NULL,
      year INTEGER NOT NULL,
      last_number INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (card_type, year)
    );

    CREATE TABLE IF NOT EXISTS identity_cards (
      card_id TEXT PRIMARY KEY,
      card_type TEXT NOT NULL,
      unique_id TEXT UNIQUE NOT NULL,
      owner_uid TEXT,
      email TEXT,
      full_name TEXT NOT NULL,
      photo_url TEXT,
      designation TEXT NOT NULL,
      department TEXT,
      programme TEXT,
      state_of_assignment TEXT,
      joining_date TEXT NOT NULL,
      training_start_date TEXT,
      status TEXT NOT NULL,
      verification_token TEXT UNIQUE NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      replaced_from_card_id TEXT,
      issued_by_uid TEXT,
      issued_by_name TEXT,
      issued_by_role TEXT,
      created_at_iso TEXT NOT NULL,
      created_at_wat TEXT,
      updated_at_iso TEXT NOT NULL,
      updated_at_wat TEXT
    );

    CREATE TABLE IF NOT EXISTS identity_card_history (
      id TEXT PRIMARY KEY,
      card_id TEXT NOT NULL,
      unique_id TEXT NOT NULL,
      action TEXT NOT NULL,
      reason TEXT,
      actor_uid TEXT,
      actor_name TEXT,
      actor_role TEXT,
      previous_status TEXT,
      new_status TEXT,
      occurred_at_iso TEXT NOT NULL,
      occurred_at_wat TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reprimand_lift_requests (
      request_id TEXT PRIMARY KEY,
      strike_id TEXT NOT NULL,
      target_id TEXT NOT NULL,
      target_name TEXT,
      target_type TEXT NOT NULL DEFAULT 'STAFF',
      issuer_uid TEXT,
      issuer_name TEXT,
      issuer_role TEXT,
      requested_by_uid TEXT,
      requested_by_name TEXT,
      requested_by_role TEXT,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING_SUPERADMIN',
      decision_by_uid TEXT,
      decision_by_name TEXT,
      decision_note TEXT,
      created_at_iso TEXT NOT NULL,
      created_at_wat TEXT NOT NULL,
      decided_at_iso TEXT,
      decided_at_wat TEXT
    );

    CREATE TABLE IF NOT EXISTS reprimand_audit_logs (
      id TEXT PRIMARY KEY,
      strike_id TEXT NOT NULL,
      target_id TEXT,
      target_type TEXT,
      action TEXT NOT NULL,
      actor_uid TEXT,
      actor_name TEXT,
      actor_role TEXT,
      note TEXT,
      occurred_at_iso TEXT NOT NULL,
      occurred_at_wat TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS trip_pings (
      ping_id TEXT PRIMARY KEY,
      staff_uid TEXT NOT NULL,
      staff_id TEXT,
      staff_name TEXT NOT NULL,
      shift_id TEXT,
      client_id TEXT,
      client_name TEXT,
      origin_lat REAL,
      origin_lng REAL,
      origin_label TEXT,
      dest_lat REAL,
      dest_lng REAL,
      dest_label TEXT,
      current_lat REAL,
      current_lng REAL,
      distance_meters REAL,
      accuracy_meters REAL,
      travel_mode TEXT,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      note TEXT,
      created_at_iso TEXT NOT NULL,
      created_at_wat TEXT NOT NULL,
      updated_at_iso TEXT NOT NULL,
      updated_at_wat TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shift_telemetry_logs (
      id TEXT PRIMARY KEY,
      shift_id TEXT,
      client_id TEXT,
      staff_id TEXT,
      staff_uid TEXT,
      event_type TEXT NOT NULL,
      lat REAL,
      lng REAL,
      distance_meters REAL,
      radius_meters REAL,
      within_fence INTEGER,
      detail TEXT,
      timestamp_iso TEXT NOT NULL,
      timestamp_wat TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shift_violation_flags (
      id TEXT PRIMARY KEY,
      shift_id TEXT,
      client_id TEXT,
      client_name TEXT,
      staff_id TEXT,
      staff_uid TEXT,
      staff_name TEXT,
      flag_type TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'HIGH',
      detail TEXT,
      justification_note TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING',
      reviewed_by TEXT,
      reviewed_role TEXT,
      resolution_note TEXT,
      escalated_strike_id TEXT,
      created_at_iso TEXT NOT NULL,
      created_at_wat TEXT NOT NULL,
      updated_at_iso TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS assets (
      id TEXT PRIMARY KEY,
      name TEXT,
      total_count INTEGER,
      assigned_to TEXT, -- user_id if specific
      condition TEXT,
      status TEXT -- 'AVAILABLE', 'ASSIGNED', 'DAMAGED'
    );

    CREATE TABLE IF NOT EXISTS dispatch_branches (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      region TEXT NOT NULL,
      address TEXT,
      phone TEXT,
      lead_coordinator TEXT,
      is_custom INTEGER DEFAULT 1,
      created_at TEXT NOT NULL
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
      created_at_iso TEXT NOT NULL,
      created_at TEXT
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

  const userMigrations = [
    "ALTER TABLE users ADD COLUMN staff_id TEXT",
    "ALTER TABLE users ADD COLUMN profile_photo_url TEXT",
    "ALTER TABLE users ADD COLUMN photo_updated_at TEXT",
    "ALTER TABLE users ADD COLUMN photo_approval_status TEXT DEFAULT 'APPROVED'",
    "ALTER TABLE users ADD COLUMN strike_count INTEGER DEFAULT 0",
    "ALTER TABLE users ADD COLUMN account_status TEXT DEFAULT 'ACTIVE'",
  ];
  for (const sql of userMigrations) {
    try {
      db.exec(sql);
    } catch {
      // column already exists
    }
  }

  // Backfill deterministic staff_id for any user missing one
  try {
    const allUsers = db.prepare("SELECT id, email, role, staff_id FROM users").all() as any[];
    for (const u of allUsers) {
      if (!u.staff_id) {
        const emailLower = String(u.email || "").toLowerCase().trim();
        const isSuper = emailLower === "princewill.iwuoha@gmail.com";
        const roleUpper = String(u.role || "").toUpperCase();
        const prefix = isSuper || roleUpper === "SUPERADMIN" ? "ADM" : roleUpper === "ADMIN" ? "CRD" : roleUpper === "RN" ? "RN" : roleUpper === "HR" ? "HR" : "CG";
        const cleanId = String(u.id || "vacs").replace(/[^a-zA-Z0-9]/g, "");
        let hash = 0;
        for (let i = 0; i < cleanId.length; i++) {
          hash = (hash * 31 + cleanId.charCodeAt(i)) % 9000;
        }
        const generatedId = `VACS-${prefix}-${String(1000 + Math.abs(hash))}`;
        db.prepare("UPDATE users SET staff_id = ? WHERE id = ?").run(generatedId, u.id);
      }
    }
  } catch {
    // ignore backfill errors on startup
  }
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
    "ALTER TABLE applications ADD COLUMN requested_rank TEXT DEFAULT 'CAREGIVER'",
    "ALTER TABLE applications ADD COLUMN created_at_iso TEXT",
    "ALTER TABLE applications ADD COLUMN created_at TEXT",
    "ALTER TABLE users ADD COLUMN created_at TEXT",
    "ALTER TABLE users ADD COLUMN username TEXT",
    "ALTER TABLE users ADD COLUMN username_key TEXT",
    "ALTER TABLE users ADD COLUMN referral_code TEXT",
    "ALTER TABLE users ADD COLUMN referred_by_uid TEXT",
    "ALTER TABLE users ADD COLUMN referred_by_code TEXT",
    "ALTER TABLE users ADD COLUMN username_setup_required INTEGER DEFAULT 0",
    "ALTER TABLE users ADD COLUMN must_change_password INTEGER DEFAULT 0",
    "ALTER TABLE users ADD COLUMN family_manager_uid TEXT",
    "ALTER TABLE users ADD COLUMN beneficiary_id TEXT",
    "ALTER TABLE users ADD COLUMN sub_role TEXT",
    "ALTER TABLE invoices ADD COLUMN created_at TEXT",
    "ALTER TABLE payouts ADD COLUMN created_at TEXT",
    "ALTER TABLE dispatch_branches ADD COLUMN created_at TEXT",
    "ALTER TABLE client_agreements ADD COLUMN created_at TEXT",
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

  const userRbacMigrations = [
    "ALTER TABLE users ADD COLUMN assigned_state TEXT DEFAULT 'Imo State'",
    "ALTER TABLE users ADD COLUMN branch_id TEXT DEFAULT 'owerri'",
    "ALTER TABLE users ADD COLUMN sub_role TEXT",
    "ALTER TABLE users ADD COLUMN assigned_beneficiaries_json TEXT",
    "ALTER TABLE users ADD COLUMN assigned_caregivers_json TEXT",
  ];
  for (const sql of userRbacMigrations) {
    try {
      db.exec(sql);
    } catch {
      // column already exists
    }
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS care_observations (
      id TEXT PRIMARY KEY,
      beneficiary_id TEXT NOT NULL,
      beneficiary_name TEXT NOT NULL,
      caregiver_id TEXT,
      caregiver_name TEXT,
      state TEXT,
      branch_id TEXT DEFAULT 'owerri',
      category TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'LOW',
      observation_note TEXT NOT NULL,
      corrective_action TEXT,
      corrective_status TEXT NOT NULL DEFAULT 'OPEN',
      care_plan_update_recommended INTEGER DEFAULT 0,
      recorded_by_uid TEXT,
      recorded_by_name TEXT,
      created_at_iso TEXT NOT NULL,
      updated_at_iso TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS state_operational_reports (
      id TEXT PRIMARY KEY,
      state TEXT NOT NULL,
      branch_id TEXT DEFAULT 'owerri',
      report_period_type TEXT NOT NULL,
      period_label TEXT NOT NULL,
      coordinator_uid TEXT NOT NULL,
      coordinator_name TEXT NOT NULL,
      total_clients INTEGER DEFAULT 0,
      active_beneficiaries INTEGER DEFAULT 0,
      scheduled_visits INTEGER DEFAULT 0,
      completed_visits INTEGER DEFAULT 0,
      missed_visits INTEGER DEFAULT 0,
      verified_service_hours REAL DEFAULT 0,
      open_incidents INTEGER DEFAULT 0,
      summary TEXT NOT NULL,
      highlights TEXT,
      escalations_to_super_admin TEXT,
      status TEXT NOT NULL DEFAULT 'SUBMITTED',
      acknowledged_by TEXT,
      acknowledged_at_iso TEXT,
      created_at_iso TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS service_report_reviews (
      log_id TEXT PRIMARY KEY,
      report_status TEXT NOT NULL DEFAULT 'SUBMITTED',
      state TEXT,
      branch_id TEXT DEFAULT 'owerri',
      coordinator_reviewed_by TEXT,
      coordinator_reviewed_at TEXT,
      coordinator_note TEXT,
      rn_reviewed_by TEXT,
      rn_reviewed_at TEXT,
      rn_note TEXT,
      correction_reason TEXT,
      updated_at_iso TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS system_audit_logs (
      id TEXT PRIMARY KEY,
      actor_uid TEXT,
      actor_email TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      details TEXT NOT NULL,
      target_id TEXT,
      state TEXT,
      branch_id TEXT DEFAULT 'owerri',
      timestamp_iso TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rbac_role_permissions (
      key TEXT PRIMARY KEY,
      matrix_json TEXT NOT NULL,
      updated_by TEXT,
      updated_at_iso TEXT NOT NULL
    );
  `);

  const HUB_STATE_FALLBACK: Record<string, string> = {
    owerri: "Imo State",
    enugu: "Enugu State",
    lagos: "Lagos State",
    ibadan: "Oyo State",
    abuja: "FCT Abuja",
    portharcourt: "Rivers State",
    kano: "Kano State",
    bauchi: "Bauchi State",
  };

  const normalizeServerState = (raw?: string | null, branchFallback?: string | null): string => {
    const clean = String(raw || "").trim();
    const lower = clean.toLowerCase();
    if (HUB_STATE_FALLBACK[lower]) return HUB_STATE_FALLBACK[lower];
    if (lower.includes("imo") || lower.includes("owerri")) return "Imo State";
    if (lower.includes("abia") || lower.includes("aba") || lower.includes("umuahia")) return "Abia State";
    if (lower.includes("anambra") || lower.includes("awka") || lower.includes("onitsha")) return "Anambra State";
    if (lower.includes("enugu")) return "Enugu State";
    if (lower.includes("ebonyi")) return "Ebonyi State";
    if (lower.includes("lagos") || lower.includes("ikeja") || lower.includes("lekki")) return "Lagos State";
    if (lower.includes("oyo") || lower.includes("ibadan")) return "Oyo State";
    if (lower.includes("abuja") || lower.includes("fct")) return "FCT Abuja";
    if (lower.includes("rivers") || lower.includes("port harcourt")) return "Rivers State";
    if (lower.includes("kano")) return "Kano State";
    if (lower.includes("bauchi")) return "Bauchi State";
    if (clean.includes(":")) return clean.split(":")[0].trim();
    if (clean) return clean;
    const bLower = String(branchFallback || "owerri").toLowerCase().trim();
    return HUB_STATE_FALLBACK[bLower] || "Imo State";
  };

  async function verifyFirebaseUserFromReq(req: any): Promise<{ uid: string; email: string } | null> {
    const authHeader = String(req.headers.authorization || "");
    if (!authHeader.startsWith("Bearer ")) return null;
    const idToken = authHeader.slice(7).trim();
    if (!idToken) return null;
    try {
      const decoded = await gdAdmin.auth().verifyIdToken(idToken);
      return {
        uid: decoded.uid,
        email: String(decoded.email || "").toLowerCase().trim(),
      };
    } catch {
      return null;
    }
  }

  interface VerifiedActorContext {
    uid: string;
    email: string;
    role: string;
    isSuper: boolean;
    assignedState: string;
    branchId: string;
    fullName: string;
  }

  const resolveVerifiedStaffContext = async (
    req: any
  ): Promise<VerifiedActorContext | null> => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller) return null;

    if (caller.email === "princewill.iwuoha@gmail.com") {
      return {
        uid: caller.uid,
        email: caller.email,
        role: "SUPERADMIN",
        isSuper: true,
        assignedState: "ALL",
        branchId: "global",
        fullName: "Princewill Iwuoha (Super Admin)",
      };
    }

    try {
      const fsSnap = await adminDb.collection("users").doc(caller.uid).get();
      if (fsSnap.exists) {
        const data = fsSnap.data() as any;
        const r = String(data?.role || "").trim().toUpperCase();
        const isSuperFlag = data?.isSuper === true;
        const branch = String(data?.branchId || "owerri").toLowerCase().trim();
        const state = normalizeServerState(data?.assignedState || data?.stateLga || branch, branch);
        const fullName = String(data?.fullName || data?.full_name || caller.email);
        if (isSuperFlag) {
          return {
            uid: caller.uid,
            email: caller.email,
            role: "SUPERADMIN",
            isSuper: true,
            assignedState: "ALL",
            branchId: "global",
            fullName,
          };
        }
        return {
          uid: caller.uid,
          email: caller.email,
          role: r === "ADMIN" ? "COORDINATOR" : r || "CAREGIVER",
          isSuper: false,
          assignedState: state,
          branchId: branch,
          fullName,
        };
      }
    } catch {
      // fall through to SQLite lookup
    }

    const sqlUser = db
      .prepare("SELECT role, full_name, assigned_state, branch_id FROM users WHERE id = ? OR lower(email) = ? LIMIT 1")
      .get(caller.uid, caller.email) as any;
    const sqlRole = String(sqlUser?.role || "").trim().toUpperCase();
    const branch = String(sqlUser?.branch_id || (caller.email === "coordinator@vacs.test" ? "owerri" : "owerri")).toLowerCase().trim();
    const allowDevTestEmails = process.env.NODE_ENV !== "production";
    const fallbackRole =
      sqlRole ||
      (allowDevTestEmails && caller.email === "coordinator@vacs.test"
        ? "ADMIN"
        : allowDevTestEmails && caller.email === "rn@vacs.test"
        ? "RN"
        : allowDevTestEmails && caller.email === "hr@vacs.test"
        ? "HR"
        : allowDevTestEmails && caller.email === "hm@vacs.test"
        ? "HM"
        : "CAREGIVER");
    return {
      uid: caller.uid,
      email: caller.email,
      role: fallbackRole === "ADMIN" ? "COORDINATOR" : fallbackRole,
      isSuper: false,
      assignedState: normalizeServerState(sqlUser?.assigned_state || branch, branch),
      branchId: branch,
      fullName: String(sqlUser?.full_name || caller.email),
    };
  };

  const canCoordinatorAccessJurisdiction = (
    actor: VerifiedActorContext | null,
    targetStateOrBranch?: string | null,
    targetBranch?: string | null
  ): boolean => {
    if (!actor) return false;
    if (actor.isSuper || actor.role === "SUPERADMIN") return true;
    if (actor.role !== "COORDINATOR" && actor.role !== "ADMIN") return false;
    const actorState = normalizeServerState(actor.assignedState, actor.branchId).toLowerCase();
    const recState = normalizeServerState(targetStateOrBranch, targetBranch).toLowerCase();
    if (recState && actorState === recState) return true;
    if (targetBranch && actor.branchId && String(targetBranch).toLowerCase().trim() === actor.branchId) {
      return true;
    }
    return false;
  };

  const recordServerAuditLog = (params: {
    actor?: VerifiedActorContext | null;
    actorEmail?: string;
    actorRole?: string;
    action: string;
    details: string;
    targetId?: string;
    state?: string;
    branchId?: string;
  }) => {
    const nowIso = new Date().toISOString();
    const id = `AUD-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const actorEmail = String(params.actor?.email || params.actorEmail || "system");
    const actorRole = String(params.actor?.role || params.actorRole || "SYSTEM");
    const branchId = String(params.branchId || params.actor?.branchId || "owerri").toLowerCase();
    const state = String(params.state || params.actor?.assignedState || normalizeServerState(null, branchId));
    try {
      db.prepare(`
        INSERT INTO system_audit_logs (
          id, actor_uid, actor_email, actor_role, action, details, target_id, state, branch_id, timestamp_iso
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        params.actor?.uid || "",
        actorEmail,
        actorRole,
        params.action,
        params.details.slice(0, 2000),
        params.targetId || "",
        state,
        branchId,
        nowIso
      );
      void adminDb
        .collection("audit_logs")
        .doc(id)
        .set({
          admin: actorEmail,
          actorRole,
          action: params.action,
          details: params.details.slice(0, 2000),
          targetId: params.targetId || "",
          state,
          branchId,
          timestamp: nowIso,
        })
        .catch(() => {});
    } catch {
      // non-blocking
    }
  };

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

  // Safe schema migrations for upgraded 3-strike reprimands
  for (const sql of [
    "ALTER TABLE staff_reprimands ADD COLUMN target_type TEXT DEFAULT 'STAFF'",
    "ALTER TABLE staff_reprimands ADD COLUMN issued_by_uid TEXT",
    "ALTER TABLE staff_reprimands ADD COLUMN revoked_by_uid TEXT",
    "ALTER TABLE staff_reprimands ADD COLUMN revoked_by_name TEXT",
    "ALTER TABLE staff_reprimands ADD COLUMN revoked_by_role TEXT",
    "ALTER TABLE staff_reprimands ADD COLUMN revoked_at_iso TEXT",
    "ALTER TABLE staff_reprimands ADD COLUMN revoked_at_wat TEXT",
  ]) {
    try {
      db.exec(sql);
    } catch {
      // Column already exists
    }
  }

  const mapVerificationStatusLabel = (rawStatus: string, cardType: string): string => {
    const s = String(rawStatus || "").trim().toUpperCase();
    if (s === "ACTIVE") return "Verified — Active";
    if (s === "ON_LEAVE") return "Verified — On Leave";
    if (s === "IN_PROGRESS") return "Verified — In Progress";
    if (s === "PENDING_VERIFICATION" || s === "PENDING") return "Pending Verification";
    if (s === "SUSPENDED") return "Suspended";
    if (s === "REVOKED") return "Revoked";
    return cardType === "STUDENT" ? "Verified — In Progress" : "Pending Verification";
  };

  const mintNextPermanentId = db.transaction((cardType: "STAFF" | "STUDENT") => {
    const year = new Date().getFullYear();
    db.prepare(`
      INSERT INTO id_sequences (card_type, year, last_number)
      VALUES (?, ?, 0)
      ON CONFLICT(card_type, year) DO NOTHING
    `).run(cardType, year);
    db.prepare(`
      UPDATE id_sequences
      SET last_number = last_number + 1
      WHERE card_type = ? AND year = ?
    `).run(cardType, year);
    const row = db
      .prepare("SELECT last_number FROM id_sequences WHERE card_type = ? AND year = ?")
      .get(cardType, year) as { last_number: number };
    const seq = String(row.last_number).padStart(6, "0");
    const prefix = cardType === "STAFF" ? "VACS-EMP" : "VACS-STD";
    return `${prefix}-${year}-${seq}`;
  });

  const mapIdentityCardRow = (row: any) => {
    if (!row) return null;
    const verificationStatus = mapVerificationStatusLabel(row.status, row.card_type);
    return {
      cardId: row.card_id,
      cardType: row.card_type as "STAFF" | "STUDENT",
      uniqueId: row.unique_id,
      ownerUid: row.owner_uid || "",
      email: row.email || "",
      fullName: row.full_name,
      photoUrl: row.photo_url || "",
      designation: row.designation,
      department: row.department || "",
      programme: row.programme || "",
      stateOfAssignment: row.state_of_assignment || "",
      joiningDate: row.joining_date,
      trainingStartDate: row.training_start_date || "",
      status: row.status,
      verificationStatus,
      verificationToken: row.verification_token,
      version: Number(row.version || 1),
      replacedFromCardId: row.replaced_from_card_id || null,
      issuedByUid: row.issued_by_uid || "",
      issuedByName: row.issued_by_name || "",
      issuedByRole: row.issued_by_role || "",
      createdAtIso: row.created_at_iso,
      createdAtWat: row.created_at_wat || "",
      updatedAtIso: row.updated_at_iso,
      updatedAtWat: row.updated_at_wat || "",
    };
  };

  const issueOrGetPermanentIdCard = (params: {
    cardType: "STAFF" | "STUDENT";
    ownerUid?: string;
    email?: string;
    fullName: string;
    photoUrl?: string;
    designation: string;
    department?: string;
    programme?: string;
    stateOfAssignment?: string;
    joiningDate?: string;
    trainingStartDate?: string;
    status?: string;
    actorUid?: string;
    actorName?: string;
    actorRole?: string;
  }) => {
    const cleanEmail = String(params.email || "").trim().toLowerCase();
    const cleanUid = String(params.ownerUid || "").trim();
    const existing = db
      .prepare(`
        SELECT * FROM identity_cards
        WHERE card_type = ?
          AND (
            (? != '' AND owner_uid = ?)
            OR (? != '' AND lower(email) = ?)
          )
        ORDER BY version DESC, created_at_iso DESC
        LIMIT 1
      `)
      .get(params.cardType, cleanUid, cleanUid, cleanEmail, cleanEmail) as any;

    if (existing) {
      return { card: mapIdentityCardRow(existing), created: false };
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nowWat = formatServerWatDateTime(nowMs);
    const uniqueId = mintNextPermanentId(params.cardType);
    const cardId = `IDC-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
    const verificationToken = crypto.randomBytes(12).toString("hex");
    const defaultStatus = params.cardType === "STUDENT" ? "IN_PROGRESS" : "ACTIVE";
    const status = String(params.status || defaultStatus).toUpperCase();
    const joiningDate = String(params.joiningDate || nowIso.slice(0, 10));

    db.transaction(() => {
      db.prepare(`
        INSERT INTO identity_cards (
          card_id, card_type, unique_id, owner_uid, email, full_name, photo_url,
          designation, department, programme, state_of_assignment, joining_date,
          training_start_date, status, verification_token, version, replaced_from_card_id,
          issued_by_uid, issued_by_name, issued_by_role, created_at_iso, created_at_wat,
          updated_at_iso, updated_at_wat
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, NULL, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        cardId,
        params.cardType,
        uniqueId,
        cleanUid || null,
        cleanEmail || null,
        String(params.fullName || "VACS Member").trim(),
        params.photoUrl || null,
        String(params.designation || (params.cardType === "STUDENT" ? "Academy Student" : "HCA")).trim(),
        params.department || (params.cardType === "STAFF" ? "Care Services" : "VACS Academy"),
        params.programme || (params.cardType === "STUDENT" ? "HCA" : null),
        params.stateOfAssignment || "Imo State",
        joiningDate,
        params.trainingStartDate || (params.cardType === "STUDENT" ? joiningDate : null),
        status,
        verificationToken,
        params.actorUid || "system",
        params.actorName || "VACS System",
        params.actorRole || "SUPERADMIN",
        nowIso,
        nowWat,
        nowIso,
        nowWat
      );

      db.prepare(`
        INSERT INTO identity_card_history (
          id, card_id, unique_id, action, reason, actor_uid, actor_name, actor_role,
          previous_status, new_status, occurred_at_iso, occurred_at_wat
        ) VALUES (?, ?, ?, 'ISSUED', 'Initial permanent ID card issued', ?, ?, ?, NULL, ?, ?, ?)
      `).run(
        `IDH-${crypto.randomBytes(6).toString("hex").toUpperCase()}`,
        cardId,
        uniqueId,
        params.actorUid || "system",
        params.actorName || "VACS System",
        params.actorRole || "SUPERADMIN",
        status,
        nowIso,
        nowWat
      );

      if (params.cardType === "STAFF" && (cleanUid || cleanEmail)) {
        try {
          db.prepare("UPDATE users SET staff_id = ? WHERE id = ? OR lower(email) = ?").run(
            uniqueId,
            cleanUid,
            cleanEmail
          );
        } catch {
          // non-blocking
        }
      }
    })();

    const created = db.prepare("SELECT * FROM identity_cards WHERE card_id = ?").get(cardId);
    return { card: mapIdentityCardRow(created), created: true };
  };

  const resolveCertificateUniqueId = (userId: string, userType?: string) => {
    const cleanUid = String(userId || "").trim();
    if (!cleanUid) return { uniqueId: "", idLabel: userType === "PUBLIC" ? "Student ID" : "Staff ID" };
    const cardTypePref = String(userType || "").toUpperCase() === "PUBLIC" ? "STUDENT" : "STAFF";
    const card = db
      .prepare("SELECT unique_id, card_type FROM identity_cards WHERE owner_uid = ? OR lower(email) = lower(?) ORDER BY CASE WHEN card_type = ? THEN 0 ELSE 1 END, version DESC LIMIT 1")
      .get(cleanUid, cleanUid, cardTypePref) as any;
    if (card?.unique_id) {
      return {
        uniqueId: String(card.unique_id),
        idLabel: card.card_type === "STUDENT" ? "Student ID" : "Staff ID",
      };
    }
    const u = db.prepare("SELECT staff_id, role FROM users WHERE id = ? OR lower(email) = lower(?) LIMIT 1").get(cleanUid, cleanUid) as any;
    if (u?.staff_id) {
      return {
        uniqueId: String(u.staff_id),
        idLabel: String(u.staff_id).startsWith("VACS-STD-") ? "Student ID" : "Staff ID",
      };
    }
    return {
      uniqueId: cleanUid,
      idLabel: cardTypePref === "STUDENT" ? "Student ID" : "Staff ID",
    };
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

  if (process.env.ENABLE_DEMO_SEEDS === "true") {
    seedDemoActiveLockIfNeeded(false);
  }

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

    CREATE TABLE IF NOT EXISTS proof_of_service (
      id TEXT PRIMARY KEY,
      shift_id TEXT,
      client_id TEXT NOT NULL,
      caregiver_id TEXT NOT NULL,
      shift_date TEXT NOT NULL,
      clock_in TEXT NOT NULL,
      clock_out TEXT,
      camera_proof_url TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING',
      branch_id TEXT,
      created_at_iso TEXT NOT NULL,
      updated_at_iso TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS hospitalisation_cases (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL,
      client_name TEXT NOT NULL,
      beneficiary_id TEXT,
      beneficiary_name TEXT,
      agreement_id TEXT,
      admission_date TEXT NOT NULL,
      discharge_date TEXT,
      resumption_date TEXT,
      remaining_contract_value_ngn REAL NOT NULL DEFAULT 0,
      caregiver_retention_pct REAL NOT NULL DEFAULT 25,
      client_credit_pct REAL NOT NULL DEFAULT 75,
      caregiver_retention_ngn REAL NOT NULL DEFAULT 0,
      client_credit_ngn REAL NOT NULL DEFAULT 0,
      payout_status TEXT NOT NULL DEFAULT 'CALCULATED',
      credit_status TEXT NOT NULL DEFAULT 'CLIENT_CREDIT_AVAILABLE',
      case_status TEXT NOT NULL DEFAULT 'PAUSED_PENDING_VERIFICATION',
      notes TEXT,
      recorded_by TEXT,
      verified_by TEXT,
      approved_by TEXT,
      audit_trail_json TEXT,
      created_at_iso TEXT NOT NULL,
      updated_at_iso TEXT NOT NULL
    );
  `);

  try {
    const hospCols = new Set(
      (db.prepare("PRAGMA table_info(hospitalisation_cases)").all() as any[]).map((c) => c.name)
    );
    if (!hospCols.has("updated_at_iso")) {
      const existingCount = Number(
        (db.prepare("SELECT COUNT(*) as c FROM hospitalisation_cases").get() as any)?.c || 0
      );
      if (existingCount === 0) {
        db.exec(`
          DROP TABLE IF EXISTS hospitalisation_cases;
          CREATE TABLE hospitalisation_cases (
            id TEXT PRIMARY KEY,
            client_id TEXT NOT NULL,
            client_name TEXT NOT NULL,
            beneficiary_id TEXT,
            beneficiary_name TEXT,
            agreement_id TEXT,
            admission_date TEXT NOT NULL,
            discharge_date TEXT,
            resumption_date TEXT,
            remaining_contract_value_ngn REAL NOT NULL DEFAULT 0,
            caregiver_retention_pct REAL NOT NULL DEFAULT 25,
            client_credit_pct REAL NOT NULL DEFAULT 75,
            caregiver_retention_ngn REAL NOT NULL DEFAULT 0,
            client_credit_ngn REAL NOT NULL DEFAULT 0,
            payout_status TEXT NOT NULL DEFAULT 'CALCULATED',
            credit_status TEXT NOT NULL DEFAULT 'CLIENT_CREDIT_AVAILABLE',
            case_status TEXT NOT NULL DEFAULT 'PAUSED_PENDING_VERIFICATION',
            notes TEXT,
            recorded_by TEXT,
            verified_by TEXT,
            approved_by TEXT,
            audit_trail_json TEXT,
            created_at_iso TEXT NOT NULL,
            updated_at_iso TEXT NOT NULL
          );
        `);
      } else {
        const additions: Array<[string, string]> = [
          ["beneficiary_name", "TEXT"],
          ["agreement_id", "TEXT"],
          ["admission_date", "TEXT DEFAULT ''"],
          ["discharge_date", "TEXT"],
          ["resumption_date", "TEXT"],
          ["remaining_contract_value_ngn", "REAL NOT NULL DEFAULT 0"],
          ["caregiver_retention_pct", "REAL NOT NULL DEFAULT 25"],
          ["client_credit_pct", "REAL NOT NULL DEFAULT 75"],
          ["caregiver_retention_ngn", "REAL NOT NULL DEFAULT 0"],
          ["client_credit_ngn", "REAL NOT NULL DEFAULT 0"],
          ["payout_status", "TEXT NOT NULL DEFAULT 'CALCULATED'"],
          ["credit_status", "TEXT NOT NULL DEFAULT 'CLIENT_CREDIT_AVAILABLE'"],
          ["case_status", "TEXT NOT NULL DEFAULT 'PAUSED_PENDING_VERIFICATION'"],
          ["notes", "TEXT"],
          ["recorded_by", "TEXT"],
          ["verified_by", "TEXT"],
          ["approved_by", "TEXT"],
          ["audit_trail_json", "TEXT"],
          ["created_at_iso", "TEXT DEFAULT ''"],
          ["updated_at_iso", "TEXT DEFAULT ''"],
        ];
        for (const [col, def] of additions) {
          if (!hospCols.has(col)) {
            db.exec(`ALTER TABLE hospitalisation_cases ADD COLUMN ${col} ${def}`);
          }
        }
      }
    }
  } catch (err) {
    console.warn("[DB] hospitalisation_cases schema check warning:", err);
  }

  db.exec(`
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
      username TEXT,
      username_key TEXT,
      username_setup_required INTEGER NOT NULL DEFAULT 0,
      referral_code TEXT,
      referral_handle TEXT UNIQUE NOT NULL,
      previous_handles_json TEXT NOT NULL DEFAULT '[]',
      handle_customized INTEGER NOT NULL DEFAULT 0,
      referred_by_uid TEXT,
      referred_by_code TEXT,
      referred_by_handle TEXT,
      referral_migration_status TEXT NOT NULL DEFAULT 'NATIVE',
      legacy_referral_snapshot_json TEXT,
      reward_mode TEXT NOT NULL DEFAULT 'CASH',
      referral_wallet_balance_ngn REAL NOT NULL DEFAULT 0,
      referral_invoice_credit_balance_ngn REAL NOT NULL DEFAULT 0,
      total_clicks INTEGER NOT NULL DEFAULT 0,
      first_purchase_discount_used INTEGER NOT NULL DEFAULT 0,
      created_at_iso TEXT NOT NULL,
      updated_at_iso TEXT NOT NULL
    );
  `);

  const referralProfileMigrations = [
    "ALTER TABLE user_referrals_profile ADD COLUMN username TEXT",
    "ALTER TABLE user_referrals_profile ADD COLUMN username_key TEXT",
    "ALTER TABLE user_referrals_profile ADD COLUMN username_setup_required INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE user_referrals_profile ADD COLUMN referral_code TEXT",
    "ALTER TABLE user_referrals_profile ADD COLUMN referred_by_code TEXT",
    "ALTER TABLE user_referrals_profile ADD COLUMN referral_migration_status TEXT NOT NULL DEFAULT 'NATIVE'",
    "ALTER TABLE user_referrals_profile ADD COLUMN legacy_referral_snapshot_json TEXT",
    "ALTER TABLE referrals ADD COLUMN referrer_code TEXT",
  ];
  for (const sql of referralProfileMigrations) {
    try {
      db.exec(sql);
    } catch {
      // column already exists
    }
  }
  try {
    db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_ref_profile_username_key ON user_referrals_profile(username_key) WHERE username_key IS NOT NULL AND username_key != '';
      CREATE UNIQUE INDEX IF NOT EXISTS idx_ref_profile_referral_code ON user_referrals_profile(referral_code) WHERE referral_code IS NOT NULL AND referral_code != '';
    `);
  } catch {
    // ignore if legacy data temporarily prevents unique index until migration
  }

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

    CREATE TABLE IF NOT EXISTS creator_profiles (
      uid TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      full_name TEXT NOT NULL,
      legal_name TEXT,
      platform TEXT DEFAULT 'TikTok / Instagram',
      social_handle TEXT,
      commission_rate_pct REAL NOT NULL DEFAULT 8,
      tier_status TEXT NOT NULL DEFAULT 'BASELINE_8',
      agreement_start_date TEXT,
      agreement_end_date TEXT,
      videos_first_15_days INTEGER NOT NULL DEFAULT 0,
      videos_total_30_days INTEGER NOT NULL DEFAULT 0,
      cumulative_views INTEGER NOT NULL DEFAULT 0,
      qualified_enquiries INTEGER NOT NULL DEFAULT 0,
      paid_enrollments_attributed INTEGER NOT NULL DEFAULT 0,
      compliance_breaches INTEGER NOT NULL DEFAULT 0,
      scholarship_seat_status TEXT NOT NULL DEFAULT 'LOCKED',
      scholarship_nominee_state TEXT,
      bank_name TEXT,
      account_number TEXT,
      account_name TEXT,
      notes TEXT,
      created_at_iso TEXT NOT NULL,
      updated_at_iso TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS creator_cohorts (
      id TEXT PRIMARY KEY,
      cohort_name TEXT NOT NULL,
      cohort_tag TEXT NOT NULL DEFAULT '#VACSCohort1',
      window_start TEXT NOT NULL,
      window_end TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      gross_public_tuition_ngn REAL NOT NULL DEFAULT 0,
      excluded_staff_tuition_ngn REAL NOT NULL DEFAULT 0,
      excluded_staff_referral_tuition_ngn REAL NOT NULL DEFAULT 0,
      excluded_scholarship_count INTEGER NOT NULL DEFAULT 0,
      refunds_ngn REAL NOT NULL DEFAULT 0,
      processing_fees_ngn REAL NOT NULL DEFAULT 0,
      discounts_ngn REAL NOT NULL DEFAULT 0,
      public_paid_students_count INTEGER NOT NULL DEFAULT 0,
      instalment_payments_count INTEGER NOT NULL DEFAULT 0,
      payout_due_date TEXT,
      updated_at_iso TEXT NOT NULL,
      created_at_iso TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS creator_payout_statements (
      id TEXT PRIMARY KEY,
      creator_uid TEXT NOT NULL,
      cohort_id TEXT NOT NULL,
      period_label TEXT NOT NULL,
      net_collected_tuition_ngn REAL NOT NULL DEFAULT 0,
      commission_rate_pct REAL NOT NULL DEFAULT 8,
      commission_earned_ngn REAL NOT NULL DEFAULT 0,
      deductions_note TEXT,
      status TEXT NOT NULL DEFAULT 'ESTIMATED',
      payout_due_date TEXT,
      bank_reference TEXT,
      paid_at_iso TEXT,
      created_at_iso TEXT NOT NULL,
      updated_at_iso TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academy_payment_reminders (
      id TEXT PRIMARY KEY,
      student_uid TEXT NOT NULL,
      student_name TEXT NOT NULL,
      student_email TEXT,
      student_phone TEXT,
      balance_due_ngn REAL NOT NULL DEFAULT 0,
      pending_penalty_ngn REAL NOT NULL DEFAULT 0,
      unpaid_levels_json TEXT NOT NULL DEFAULT '[]',
      channel_email INTEGER NOT NULL DEFAULT 0,
      channel_in_app INTEGER NOT NULL DEFAULT 0,
      email_status TEXT,
      email_error TEXT,
      message_text TEXT NOT NULL,
      sent_by_uid TEXT NOT NULL,
      sent_by_name TEXT NOT NULL,
      sent_at_iso TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS crm_leads (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      source TEXT DEFAULT 'Website Care Request',
      stage TEXT DEFAULT 'NEW_LEAD',
      branch_id TEXT DEFAULT 'owerri',
      state_lga TEXT,
      service_interest TEXT,
      estimated_monthly_ngn INTEGER DEFAULT 0,
      assigned_to_name TEXT,
      assigned_to_role TEXT,
      notes TEXT,
      next_follow_up_iso TEXT,
      outreach_history_json TEXT DEFAULT '[]',
      lead_type TEXT DEFAULT 'CLIENT',
      batch_label TEXT,
      batch_order INTEGER DEFAULT 0,
      content_fit TEXT,
      campaign_fit TEXT,
      profile_url TEXT,
      profile_link_label TEXT,
      is_discovery_link INTEGER DEFAULT 0,
      contact_status TEXT,
      outreach_status TEXT DEFAULT 'Not contacted',
      fixed_fee_quote_ngn REAL DEFAULT 0,
      is_excluded INTEGER DEFAULT 0,
      exclusion_reason TEXT,
      verification_checks_json TEXT DEFAULT '{}',
      created_at_iso TEXT NOT NULL,
      updated_at_iso TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS workspace_links (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL CHECK(kind IN ('FORM', 'SHEET')),
      external_id TEXT NOT NULL,
      title TEXT NOT NULL,
      url TEXT,
      created_by TEXT NOT NULL,
      created_at_iso TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payment_disputes (
      id TEXT PRIMARY KEY,
      invoice_id TEXT,
      invoice_number TEXT,
      client_id TEXT,
      client_name TEXT NOT NULL,
      branch_id TEXT DEFAULT 'owerri',
      amount_owed_ngn INTEGER DEFAULT 0,
      days_overdue INTEGER DEFAULT 0,
      status TEXT DEFAULT 'OPEN',
      escalation_level TEXT DEFAULT '7-Day Informal Notice',
      reason TEXT NOT NULL,
      resolution_notes TEXT,
      raised_by_name TEXT,
      raised_by_role TEXT,
      created_at_iso TEXT NOT NULL,
      updated_at_iso TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS collaboration_messages (
      id TEXT PRIMARY KEY,
      channel_id TEXT NOT NULL,
      client_id TEXT,
      client_name TEXT,
      sender_uid TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      sender_role TEXT NOT NULL,
      branch_id TEXT DEFAULT 'owerri',
      message_type TEXT DEFAULT 'CHAT',
      body TEXT NOT NULL,
      is_emergency INTEGER DEFAULT 0,
      created_at_iso TEXT NOT NULL,
      created_at_wat TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS beneficiaries (
      id TEXT PRIMARY KEY,
      account_ref TEXT,
      family_manager_uid TEXT NOT NULL,
      recipient_uid TEXT,
      full_name TEXT NOT NULL,
      relationship TEXT,
      phone TEXT,
      address TEXT,
      state TEXT,
      branch_id TEXT DEFAULT 'owerri',
      service_tier TEXT DEFAULT 'TIER_2',
      status TEXT DEFAULT 'ACTIVE',
      assigned_caregiver_id TEXT,
      assigned_caregiver_name TEXT,
      assigned_coordinator_id TEXT,
      assigned_coordinator_name TEXT,
      assigned_rn_id TEXT,
      assigned_rn_name TEXT,
      credit_balance_ngn REAL DEFAULT 0,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS family_access (
      id TEXT PRIMARY KEY,
      family_manager_uid TEXT NOT NULL,
      invitee_email TEXT NOT NULL,
      invitee_name TEXT NOT NULL,
      relationship TEXT,
      access_role TEXT NOT NULL,
      beneficiary_ids_json TEXT NOT NULL DEFAULT '[]',
      permissions_json TEXT NOT NULL DEFAULT '{}',
      verification_code TEXT NOT NULL,
      identity_verified INTEGER DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'PENDING',
      member_uid TEXT,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY,
      ticket_number TEXT NOT NULL,
      family_manager_uid TEXT NOT NULL,
      beneficiary_id TEXT NOT NULL,
      beneficiary_name TEXT,
      category TEXT NOT NULL,
      subject TEXT NOT NULL,
      description TEXT NOT NULL,
      priority TEXT DEFAULT 'MEDIUM',
      status TEXT DEFAULT 'OPEN',
      branch_id TEXT DEFAULT 'owerri',
      state TEXT,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS client_documents (
      id TEXT PRIMARY KEY,
      family_manager_uid TEXT NOT NULL,
      beneficiary_id TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      client_visible INTEGER DEFAULT 1,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transport_requests (
      id TEXT PRIMARY KEY,
      request_number TEXT NOT NULL,
      client_id TEXT,
      client_name TEXT,
      beneficiary_id TEXT,
      origin_state TEXT NOT NULL,
      destination_state TEXT NOT NULL,
      purpose TEXT NOT NULL,
      estimated_fee_ngn REAL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'PENDING_REVIEW',
      branch_id TEXT DEFAULT 'owerri',
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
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

    // Module 1: Trigger Academy enrollment / tuition unlocked email
    try {
      const target = resolveUserContact(userId);
      if (target.email && rowPaymentType !== "PENALTY") {
        const courseLabel =
          rowPaymentType === "FULL_PROGRAM" || rowTierId === "FULL_PROGRAM"
            ? "Full 4-Level Caregiver Certification Program (PCA to SCA II)"
            : `Level ${tuitionRow.level_number || 1} (${rowTierId || "TIER_1"})`;
        void zohoMail.sendTemplateEmail({
          templateId: "academy_enrollment_unlocked",
          senderEmail: "academy@visitingangels.com.ng",
          toEmail: target.email,
          toName: target.fullName || cert.caregiverName,
          eventType: "ACADEMY_ENROLLMENT_UNLOCKED",
          triggeredBy: "SYSTEM_ACADEMY",
          variables: {
            full_name: target.fullName || cert.caregiverName || "Student",
            course_level: courseLabel,
            staff_id: String(tuitionRow.reference || userId),
            branch: target.branch || "Owerri",
            portal_link: `${getAppOrigin()}${cert.userType === "PUBLIC" ? "/portal/student" : "/dashboard/academy"}`,
          },
        });
      }
    } catch {
      // Non-blocking email dispatch
    }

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
  // ZOHO MAIL SERVICE & SHARED LOOKUP HELPERS
  // =========================================================================
  const zohoMail = createZohoMailService(db);

  const walletEngine = new WalletEngine(db, {
    mirror: {
      async syncDoc(collectionName, docId, payload) {
        try {
          await adminDb.collection(collectionName).doc(docId).set(payload, { merge: true });
        } catch {
          // Non-blocking if sandbox lacks Firestore Admin IAM
        }
      },
    },
    notifier: {
      async notify({ userId, targetRole, allowedRoles, title, message, type, severity, email, recipientName, walletType, relatedRef }) {
        try {
          await adminDb.collection("notifications").add({
            userId: userId || null,
            targetRole: targetRole || null,
            allowedRoles: allowedRoles || null,
            title,
            message,
            type: type || "WALLET_ALERT",
            severity: severity || "LOW",
            walletType: walletType || null,
            relatedRef: relatedRef || null,
            read: false,
            createdAtIso: new Date().toISOString(),
          });
        } catch {
          // Non-blocking Firestore notification
        }
        const contact = userId ? resolveUserContact(userId) : { email: "", fullName: "", role: "", branch: "", staffId: "" };
        const toEmail = String(email || contact.email || "").trim();
        if (toEmail) {
          void zohoMail.sendEmail({
            senderEmail: "billing@visitingangels.com.ng",
            toEmail,
            toName: String(recipientName || contact.fullName || toEmail),
            subject: title,
            bodyText: `${message}\n\nManage or review in your VACS Portal: ${getAppOrigin()}${resolvePortalPathForRole(contact.role || targetRole)}`,
            templateId: "custom",
            eventType: type || "WALLET_NOTIFICATION",
            triggeredBy: "VACS_WALLET_SYSTEM",
            variables: {
              full_name: String(recipientName || contact.fullName || toEmail),
              portal_link: `${getAppOrigin()}${resolvePortalPathForRole(contact.role || targetRole)}`,
              status_note: message,
            },
          });
        }
      },
    },
  });

  const getAppOrigin = (req?: any): string => {
    const envUrl = String(process.env.APP_URL || "").trim().replace(/\/+$/, "");
    if (envUrl && envUrl !== "MY_APP_URL" && /^https?:\/\//i.test(envUrl)) {
      return envUrl;
    }
    const proto = String(req?.headers?.["x-forwarded-proto"] || req?.protocol || "https").split(",")[0].trim();
    const host = String(req?.headers?.["x-forwarded-host"] || req?.headers?.host || "").split(",")[0].trim();
    if (host && !host.includes("0.0.0.0")) {
      return `${proto}://${host}`;
    }
    return "https://visitingangels.com.ng";
  };

  const inferVacsBranch = (rawLocation?: string): string => {
    const low = String(rawLocation || "").toLowerCase();
    if (low.includes("lagos") || low.includes("ikeja") || low.includes("lekki") || low.includes("vi")) return "Lagos";
    if (low.includes("abuja") || low.includes("fct") || low.includes("maitama") || low.includes("wuse")) return "Abuja";
    if (low.includes("warri") || low.includes("delta")) return "Warri";
    if (low.includes("owerri") || low.includes("imo") || !low.trim()) return "Owerri";
    return String(rawLocation || "Owerri").split(":")[0].trim().slice(0, 48) || "Owerri";
  };

  const resolvePortalPathForRole = (role?: string, userType?: string): string => {
    const r = String(role || "").toUpperCase();
    if (r === "SUPERADMIN") return "/admin/superadmin";
    if (r === "HM" || r === "HEAD_MASTER") return "/admin/hm";
    if (r === "ADMIN" || r === "COORDINATOR") return "/admin/coordinator";
    if (r === "RN") return "/admin/rm";
    if (r === "HR") return "/admin/hr";
    if (r === "CLIENT") return "/portal/client";
    if (r === "ACADEMY_STUDENT" || String(userType || "").toUpperCase() === "PUBLIC") return "/portal/student";
    return "/portal/caregiver";
  };

  const resolveUserContact = (idOrUid: string): { email: string; fullName: string; role: string; branch: string; staffId: string } => {
    const key = String(idOrUid || "").trim();
    if (!key) return { email: "", fullName: "", role: "", branch: "Owerri", staffId: "" };

    const u = db
      .prepare("SELECT id, email, role, full_name, address, tier FROM users WHERE id = ? OR lower(email) = ? LIMIT 1")
      .get(key, key.toLowerCase()) as any;
    if (u?.email) {
      return {
        email: String(u.email).trim().toLowerCase(),
        fullName: String(u.full_name || u.email).trim(),
        role: String(u.tier || u.role || "CAREGIVER"),
        branch: inferVacsBranch(u.address),
        staffId: String(u.id || key),
      };
    }

    const refProf = db
      .prepare("SELECT uid, email, role, full_name, address FROM user_referrals_profile WHERE uid = ? LIMIT 1")
      .get(key) as any;
    if (refProf?.email) {
      return {
        email: String(refProf.email).trim().toLowerCase(),
        fullName: String(refProf.full_name || refProf.email).trim(),
        role: String(refProf.role || "MEMBER"),
        branch: inferVacsBranch(refProf.address),
        staffId: String(refProf.uid || key),
      };
    }

    const appRow = db
      .prepare("SELECT id, email, full_name, role, requested_rank, branch_id, state_lga FROM applications WHERE applicant_uid = ? OR id = ? LIMIT 1")
      .get(key, key) as any;
    if (appRow?.email) {
      return {
        email: String(appRow.email).trim().toLowerCase(),
        fullName: String(appRow.full_name || appRow.email).trim(),
        role: String(appRow.requested_rank || appRow.role || "CAREGIVER"),
        branch: inferVacsBranch(appRow.branch_id || appRow.state_lga),
        staffId: String(appRow.id || key),
      };
    }

    const cliEnroll = db
      .prepare("SELECT id, client_name, whatsapp_or_email, branch_id, state_lga FROM client_enrollments WHERE approved_client_id = ? OR id = ? LIMIT 1")
      .get(key, key) as any;
    if (cliEnroll?.whatsapp_or_email && String(cliEnroll.whatsapp_or_email).includes("@")) {
      return {
        email: String(cliEnroll.whatsapp_or_email).trim().toLowerCase(),
        fullName: String(cliEnroll.client_name || "VACS Client").trim(),
        role: "CLIENT",
        branch: inferVacsBranch(cliEnroll.branch_id || cliEnroll.state_lga),
        staffId: String(cliEnroll.id || key),
      };
    }

    return { email: "", fullName: "", role: "", branch: "Owerri", staffId: key };
  };

  const resolveInvoiceClientEmail = (invoiceRow: any): { email: string; name: string; branch: string } => {
    const candidates = [
      String(invoiceRow?.client_id || "").trim(),
      String(invoiceRow?.client_record_id || "").trim(),
    ].filter(Boolean);
    for (const cid of candidates) {
      const cliRow = db.prepare("SELECT user_id, lga FROM clients WHERE id = ? OR user_id = ? LIMIT 1").get(cid, cid) as any;
      if (cliRow?.user_id) {
        const contact = resolveUserContact(cliRow.user_id);
        if (contact.email) {
          return {
            email: contact.email,
            name: String(invoiceRow?.client_name || contact.fullName || "Client"),
            branch: inferVacsBranch(invoiceRow?.service_location || cliRow.lga || contact.branch),
          };
        }
      }
      const contact = resolveUserContact(cid);
      if (contact.email) {
        return {
          email: contact.email,
          name: String(invoiceRow?.client_name || contact.fullName || "Client"),
          branch: inferVacsBranch(invoiceRow?.service_location || contact.branch),
        };
      }
    }
    return {
      email: "",
      name: String(invoiceRow?.client_name || "VACS Client"),
      branch: inferVacsBranch(invoiceRow?.service_location),
    };
  };

  const notifyFraudAlertToSuperAdmin = (params: {
    flaggedName: string;
    refId: string;
    reason: string;
    req?: any;
  }) => {
    const origin = getAppOrigin(params.req);
    const deepLink = `${origin}/admin/superadmin/referrals`;
    void zohoMail.sendTemplateEmail({
      templateId: "referral_fraud_alert",
      senderEmail: "billing@visitingangels.com.ng",
      toEmail: "princewill.iwuoha@gmail.com",
      toName: "Super Admin (VACS Referral Oversight)",
      eventType: "REFERRAL_FRAUD_LOCK_ALERT",
      triggeredBy: "SYSTEM_ANTIFRAUD",
      variables: {
        full_name: params.flaggedName || "Flagged Account",
        staff_id: params.refId,
        status_note: params.reason,
        portal_link: deepLink,
      },
    });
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
  const REFERRAL_HANDLE_REGEX = /^[a-z0-9_-]{3,20}$/;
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

  const collectUsedReferralCodes = (): Set<string> => {
    const used = new Set<string>();
    const rows = db
      .prepare("SELECT referral_code FROM user_referrals_profile WHERE referral_code IS NOT NULL AND referral_code != ''")
      .all() as Array<{ referral_code?: string }>;
    for (const r of rows) {
      if (r.referral_code) used.add(normalizeReferralCodeServer(r.referral_code));
    }
    const uRows = db
      .prepare("SELECT referral_code FROM users WHERE referral_code IS NOT NULL AND referral_code != ''")
      .all() as Array<{ referral_code?: string }>;
    for (const u of uRows) {
      if (u.referral_code) used.add(normalizeReferralCodeServer(u.referral_code));
    }
    return used;
  };

  const isHandleTaken = (candidate: string, excludeUid?: string): boolean => {
    const clean = normHandle(candidate);
    if (!clean || isGenericUsernameValue(clean)) return true;

    const directProfile = db
      .prepare(
        "SELECT uid FROM user_referrals_profile WHERE lower(username_key) = ? OR lower(username) = ? OR lower(referral_handle) = ? LIMIT 1"
      )
      .get(clean, clean, clean) as any;
    if (directProfile && directProfile.uid !== excludeUid) return true;

    const directUser = db
      .prepare("SELECT id FROM users WHERE lower(username_key) = ? OR lower(username) = ? LIMIT 1")
      .get(clean, clean) as any;
    if (directUser && directUser.id !== excludeUid) return true;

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
    const rawTrimmed = String(rawHandle || "").trim();
    if (!rawTrimmed || isGenericUsernameValue(rawTrimmed)) return null;

    const upperCode = normalizeReferralCodeServer(rawTrimmed);
    if (REFERRAL_CODE_REGEX_SERVER.test(upperCode)) {
      const byCode = db
        .prepare("SELECT * FROM user_referrals_profile WHERE upper(referral_code) = ? LIMIT 1")
        .get(upperCode) as any;
      if (byCode) return byCode;

      const userByCode = db
        .prepare("SELECT * FROM users WHERE upper(referral_code) = ? LIMIT 1")
        .get(upperCode) as any;
      if (userByCode) {
        return ensureReferralProfile({
          uid: userByCode.id,
          email: userByCode.email,
          role: userByCode.role,
          fullName: userByCode.full_name,
          phone: userByCode.phone,
          address: userByCode.address,
          username: userByCode.username_key || userByCode.username,
          referralCode: userByCode.referral_code,
        });
      }
    }

    const clean = normHandle(rawTrimmed);
    if (!clean || isGenericUsernameValue(clean)) return null;

    const direct = db
      .prepare(
        "SELECT * FROM user_referrals_profile WHERE lower(username_key) = ? OR lower(username) = ? OR lower(referral_handle) = ? LIMIT 1"
      )
      .get(clean, clean, clean) as any;
    if (direct) return direct;

    const userRow = db
      .prepare("SELECT * FROM users WHERE lower(username_key) = ? OR lower(username) = ? LIMIT 1")
      .get(clean, clean) as any;
    if (userRow) {
      return ensureReferralProfile({
        uid: userRow.id,
        email: userRow.email,
        role: userRow.role,
        fullName: userRow.full_name,
        phone: userRow.phone,
        address: userRow.address,
        username: userRow.username_key || userRow.username,
        referralCode: userRow.referral_code,
      });
    }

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

  const lookupProfileByHandleAsync = async (rawHandle: string): Promise<any | null> => {
    const localHit = lookupProfileByHandle(rawHandle);
    if (localHit) return localHit;

    const rawTrimmed = String(rawHandle || "").trim();
    if (!rawTrimmed || isGenericUsernameValue(rawTrimmed)) return null;
    const upperCode = normalizeReferralCodeServer(rawTrimmed);
    const clean = normHandle(rawTrimmed);
    const isCodeFormat = REFERRAL_CODE_REGEX_SERVER.test(upperCode);

    if (!isCodeFormat && (!clean || isGenericUsernameValue(clean))) return null;

    try {
      let fsUid = "";
      if (isCodeFormat) {
        const codeDoc = await adminDb.collection("referralCodes").doc(upperCode).get();
        if (codeDoc.exists && codeDoc.data()?.status !== "REVOKED") {
          fsUid = String(codeDoc.data()?.uid || "").trim();
        }
      } else {
        const unameDoc = await adminDb.collection("usernames").doc(clean).get();
        if (unameDoc.exists) {
          fsUid = String(unameDoc.data()?.uid || "").trim();
        }
      }
      if (fsUid) {
        const uDoc = await adminDb.collection("users").doc(fsUid).get();
        if (uDoc.exists) {
          const d = uDoc.data() as any;
          return ensureReferralProfile({
            uid: fsUid,
            email: d.email || "",
            role: d.role || "CLIENT",
            fullName: d.fullName || d.full_name || "VACS Member",
            phone: d.phone || "",
            address: d.address || "",
            username: d.usernameKey || d.username,
            referralCode: d.referralCode || (isCodeFormat ? upperCode : undefined),
          });
        }
      }
    } catch {
      // Firestore Admin SDK may be unavailable on Starter Tier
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
      const candidate = `vacs_${roleTag}_${digits}`;
      if (!isHandleTaken(candidate)) return candidate;
    }
    return `vacs_${roleTag}_${crypto.randomBytes(3).toString("hex")}`;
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
    username?: string;
    referralCode?: string;
    referredByUid?: string;
    referredByCode?: string;
    usernameSetupRequired?: boolean;
  }) => {
    const uid = String(params.uid || "").trim().slice(0, 128);
    if (!uid) return null;
    const nowIso = new Date().toISOString();
    const existing = db
      .prepare("SELECT * FROM user_referrals_profile WHERE uid = ?")
      .get(uid) as any;

    const validProvidedUsername = (() => {
      if (!params.username) return "";
      const check = validateUsernameServer(params.username);
      if (check.valid && !isGenericUsernameValue(check.normalized) && !isHandleTaken(check.normalized, uid)) {
        return check.normalized;
      }
      return "";
    })();

    const validProvidedCode = (() => {
      const norm = normalizeReferralCodeServer(params.referralCode || "");
      return REFERRAL_CODE_REGEX_SERVER.test(norm) ? norm : "";
    })();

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

      let nextCode = normalizeReferralCodeServer(existing.referral_code || "");
      if (!REFERRAL_CODE_REGEX_SERVER.test(nextCode)) {
        nextCode = validProvidedCode || generateUniqueReferralCode(collectUsedReferralCodes());
      }

      const nextUsernameKey = validProvidedUsername || existing.username_key || existing.username || "";
      const nextReferralHandle = validProvidedUsername || existing.referral_handle;
      const nextSetupReq =
        params.usernameSetupRequired !== undefined
          ? params.usernameSetupRequired
            ? 1
            : 0
          : validProvidedUsername
            ? 0
            : Number(existing.username_setup_required || (!existing.username_key ? 1 : 0));

      const nextReferredByUid = existing.referred_by_uid || (params.referredByUid && params.referredByUid !== uid ? params.referredByUid : null);
      const nextReferredByCode = existing.referred_by_code || params.referredByCode || existing.referred_by_handle || null;

      db.prepare(`
        UPDATE user_referrals_profile
        SET email = ?, role = ?, user_type = ?, full_name = ?, phone = ?, address = ?,
            bank_name = ?, account_number = ?, account_name = ?,
            username = ?, username_key = ?, username_setup_required = ?,
            referral_code = ?, referral_handle = ?,
            referred_by_uid = ?, referred_by_code = ?,
            updated_at_iso = ?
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
        nextUsernameKey || null,
        nextUsernameKey || null,
        nextSetupReq,
        nextCode,
        nextReferralHandle,
        nextReferredByUid,
        nextReferredByCode,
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
    const tempOrChosenHandle = validProvidedUsername || generateUniqueFallbackHandle(role);
    const setupRequiredFlag = validProvidedUsername ? 0 : 1;
    const assignedCode = validProvidedCode || generateUniqueReferralCode(collectUsedReferralCodes());

    db.prepare(`
      INSERT INTO user_referrals_profile (
        uid, email, role, user_type, full_name, phone, address,
        bank_name, account_number, account_name,
        username, username_key, username_setup_required, referral_code,
        referral_handle, previous_handles_json, handle_customized,
        referred_by_uid, referred_by_code, referral_migration_status,
        reward_mode, referral_wallet_balance_ngn, referral_invoice_credit_balance_ngn,
        total_clicks, first_purchase_discount_used, created_at_iso, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, 'NATIVE', 'CASH', 0, 0, 0, 0, ?, ?)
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
      tempOrChosenHandle,
      tempOrChosenHandle,
      setupRequiredFlag,
      assignedCode,
      tempOrChosenHandle,
      validProvidedUsername ? 1 : 0,
      params.referredByUid && params.referredByUid !== uid ? params.referredByUid : null,
      params.referredByCode || null,
      nowIso,
      nowIso
    );

    return db.prepare("SELECT * FROM user_referrals_profile WHERE uid = ?").get(uid) as any;
  };

  // One-time startup backfill: ensure every existing referral profile has a permanent VACS-XXXXXX code
  // and migrate legacy hyphenated fallback handles (e.g. vacs-cg-7640 -> vacs_cg_7640) while preserving lookup history.
  try {
    const legacyProfiles = db.prepare("SELECT * FROM user_referrals_profile").all() as any[];
    const usedCodesBackfill = collectUsedReferralCodes();
    for (const lp of legacyProfiles) {
      let nextCode = normalizeReferralCodeServer(lp.referral_code || "");
      let dirty = false;
      if (!REFERRAL_CODE_REGEX_SERVER.test(nextCode)) {
        nextCode = generateUniqueReferralCode(usedCodesBackfill);
        usedCodesBackfill.add(nextCode);
        dirty = true;
      }
      let nextHandle = String(lp.referral_handle || "").trim();
      let nextPrevJson = lp.previous_handles_json || "[]";
      if (nextHandle && nextHandle.includes("-") && /^vacs-[a-z]{2}-\d+$/i.test(nextHandle)) {
        const prevList: string[] = (() => {
          try {
            const parsed = JSON.parse(nextPrevJson);
            return Array.isArray(parsed) ? parsed : [];
          } catch {
            return [];
          }
        })();
        if (!prevList.includes(nextHandle.toLowerCase())) {
          prevList.push(nextHandle.toLowerCase());
        }
        nextPrevJson = JSON.stringify(prevList);
        nextHandle = nextHandle.toLowerCase().replace(/-/g, "_");
        dirty = true;
      }
      if (dirty) {
        db.prepare(
          "UPDATE user_referrals_profile SET referral_code = ?, referral_handle = ?, username = COALESCE(NULLIF(username, ''), ?), username_key = COALESCE(NULLIF(username_key, ''), ?), previous_handles_json = ?, updated_at_iso = ? WHERE uid = ?"
        ).run(nextCode, nextHandle, nextHandle, nextHandle, nextPrevJson, new Date().toISOString(), lp.uid);
      }
    }
    // Also ensure a default active cohort row exists (zeroed, honest real-data baseline) if none created yet
    const existingCohortCount = (db.prepare("SELECT COUNT(*) as c FROM creator_cohorts").get() as any)?.c || 0;
    if (existingCohortCount === 0) {
      const nowIso = new Date().toISOString();
      const today = nowIso.slice(0, 10);
      const in90Days = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const in97Days = new Date(Date.now() + 97 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      db.prepare(`
        INSERT INTO creator_cohorts (
          id, cohort_name, cohort_tag, window_start, window_end, status,
          gross_public_tuition_ngn, excluded_staff_tuition_ngn, excluded_staff_referral_tuition_ngn,
          excluded_scholarship_count, refunds_ngn, processing_fees_ngn, discounts_ngn,
          public_paid_students_count, instalment_payments_count, payout_due_date,
          created_at_iso, updated_at_iso
        ) VALUES (?, ?, ?, ?, ?, 'ACTIVE', 0, 0, 0, 0, 0, 0, 0, 0, 0, ?, ?, ?)
      `).run("COHORT-1", "VACS E-Academy Cohort 1", "#VACSCohort1", today, in90Days, in97Days, nowIso, nowIso);
    }

    // Safe additive migrations for existing crm_leads databases
    for (const stmt of [
      "ALTER TABLE crm_leads ADD COLUMN lead_type TEXT DEFAULT 'CLIENT'",
      "ALTER TABLE crm_leads ADD COLUMN batch_label TEXT",
      "ALTER TABLE crm_leads ADD COLUMN batch_order INTEGER DEFAULT 0",
      "ALTER TABLE crm_leads ADD COLUMN content_fit TEXT",
      "ALTER TABLE crm_leads ADD COLUMN campaign_fit TEXT",
      "ALTER TABLE crm_leads ADD COLUMN profile_url TEXT",
      "ALTER TABLE crm_leads ADD COLUMN profile_link_label TEXT",
      "ALTER TABLE crm_leads ADD COLUMN is_discovery_link INTEGER DEFAULT 0",
      "ALTER TABLE crm_leads ADD COLUMN contact_status TEXT",
      "ALTER TABLE crm_leads ADD COLUMN outreach_status TEXT DEFAULT 'Not contacted'",
      "ALTER TABLE crm_leads ADD COLUMN fixed_fee_quote_ngn REAL DEFAULT 0",
      "ALTER TABLE crm_leads ADD COLUMN is_excluded INTEGER DEFAULT 0",
      "ALTER TABLE crm_leads ADD COLUMN exclusion_reason TEXT",
      "ALTER TABLE crm_leads ADD COLUMN verification_checks_json TEXT DEFAULT '{}'",
    ]) {
      try {
        db.exec(stmt);
      } catch {
        // column already exists
      }
    }

    // Idempotent seed: Creator Outreach Register Batches 1-3 (40 prospects + 1 excluded guard)
    const insertCreatorSeed = db.prepare(`
      INSERT OR IGNORE INTO crm_leads (
        id, full_name, email, phone, source, stage, branch_id, state_lga, service_interest,
        estimated_monthly_ngn, assigned_to_name, assigned_to_role, notes, next_follow_up_iso,
        outreach_history_json, lead_type, batch_label, batch_order, content_fit, campaign_fit,
        profile_url, profile_link_label, is_discovery_link, contact_status, outreach_status,
        fixed_fee_quote_ngn, is_excluded, exclusion_reason, verification_checks_json,
        created_at_iso, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'SUPERADMIN', ?, '', '[]', 'CREATOR_OUTREACH', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, '{}', ?, ?)
    `);
    const seedNowIso = new Date().toISOString();
    for (const c of CREATOR_OUTREACH_REGISTER) {
      insertCreatorSeed.run(
        c.id,
        c.fullName,
        c.email.toLowerCase(),
        c.phone,
        `Creator Outreach Register (${c.batchLabel})`,
        c.isExcluded ? "ARCHIVED" : "NEW_LEAD",
        c.branchId,
        c.baseLocation,
        c.campaignFit,
        "VACS Partnerships Team",
        c.notes,
        c.batchLabel,
        c.batchOrder,
        c.contentFit,
        c.campaignFit,
        c.profileUrl,
        c.profileLinkLabel,
        c.isDiscoveryLink ? 1 : 0,
        c.contactStatus,
        c.outreachStatus,
        c.isExcluded ? 1 : 0,
        c.exclusionReason || "",
        seedNowIso,
        seedNowIso
      );
    }
  } catch (backfillErr) {
    console.warn("Referral/Creator startup backfill skipped:", backfillErr);
  }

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
    const rawUsed = String(params.handleUsed || "").trim();
    if (!rawUsed || isGenericUsernameValue(rawUsed)) {
      return { ok: false, error: "Referral code is missing or generic." };
    }
    const referrer = lookupProfileByHandle(rawUsed);
    if (!referrer) return { ok: false, error: "Referral code or username was not found." };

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
        `${fraud.reason} (Code attempted: ${rawUsed})`
      );
      notifyFraudAlertToSuperAdmin({
        flaggedName: `${referrer.full_name || referrer.uid} (${referrer.referral_code || referrer.username_key || referrer.referral_handle})`,
        refId: referrer.uid,
        reason: `${fraud.reason} (Code attempted: ${rawUsed})`,
      });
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

    const refereeProfile = db
      .prepare("SELECT uid, referred_by_uid FROM user_referrals_profile WHERE uid = ?")
      .get(params.refereeUid) as any;
    if (refereeProfile?.referred_by_uid && refereeProfile.referred_by_uid !== referrer.uid) {
      return {
        ok: false,
        error: "Referral attribution is already locked to a different referring member.",
      };
    }

    const rewardMode =
      referrer.role === "CLIENT" && referrer.reward_mode === "INVOICE_CREDIT"
        ? "INVOICE_CREDIT"
        : "CASH";
    const maxCycles = params.programType === "HOME_CARE" ? 3 : 1;
    const id = `REF-${Date.now()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const maskedName = maskNamePrivacy(params.refereeName || "VACS Member");
    const referrerCode = referrer.referral_code || normalizeReferralCodeServer(rawUsed);
    const referrerLiveUsername = referrer.username_key || referrer.username || referrer.referral_handle;
    const normalizedUsed = REFERRAL_CODE_REGEX_SERVER.test(normalizeReferralCodeServer(rawUsed))
      ? normalizeReferralCodeServer(rawUsed)
      : normHandle(rawUsed);

    db.prepare(`
      INSERT INTO referrals (
        id, referrer_uid, referrer_handle, referrer_code, referee_uid, referee_name, referee_masked_name,
        referee_email, referee_phone, referee_address, handle_used, program_type,
        service_tier, reward_mode, cycles_paid, max_cycles, total_earned_ngn,
        last_invoice_amount_ngn, discount_applied_ngn, status, settled_refs_json,
        created_at_iso, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 0, 0, ?, 'PENDING_PAYMENT', '[]', ?, ?)
    `).run(
      id,
      referrer.uid,
      referrerLiveUsername,
      referrerCode,
      params.refereeUid,
      String(params.refereeName || "").trim(),
      maskedName,
      normText(params.refereeEmail || ""),
      String(params.refereePhone || "").trim(),
      String(params.refereeAddress || "").trim(),
      normalizedUsed,
      params.programType,
      params.serviceTier || null,
      rewardMode,
      maxCycles,
      Math.max(0, Number(params.discountAppliedNgn || 0)),
      nowIso,
      nowIso
    );

    if (refereeProfile && !refereeProfile.referred_by_uid) {
      db.prepare(
        "UPDATE user_referrals_profile SET referred_by_uid = ?, referred_by_code = ?, referred_by_handle = ?, updated_at_iso = ? WHERE uid = ?"
      ).run(referrer.uid, referrerCode, referrerLiveUsername, nowIso, params.refereeUid);
    }
    try {
      db.prepare(
        "UPDATE users SET referred_by_uid = COALESCE(NULLIF(referred_by_uid, ''), ?), referred_by_code = COALESCE(NULLIF(referred_by_code, ''), ?) WHERE id = ?"
      ).run(referrer.uid, referrerCode, params.refereeUid);
    } catch {
      // users row might be client enrollment without auth user row yet
    }

    writeReferralAuditLog(
      params.refereeUid,
      "ATTRIBUTION",
      "REFERRAL_ATTRIBUTED",
      id,
      `${maskedName} attributed to UID ${referrer.uid} (${referrerCode} / @${referrerLiveUsername}) for ${params.programType} (${params.serviceTier || "GENERAL"})`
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

    const fallbackRefCodeOrHandle = String(
      refereeProfile?.referred_by_code || refereeProfile?.referred_by_handle || ""
    ).trim();
    if (!refRow && fallbackRefCodeOrHandle) {
      const attr = createOrAttributeReferral({
        handleUsed: fallbackRefCodeOrHandle,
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
      } else if (
        reference.startsWith("VACS-CWL-") ||
        reference.startsWith("VACS-AWL-") ||
        Boolean(db.prepare("SELECT intent_id FROM payment_intents WHERE reference = ? LIMIT 1").get(reference))
      ) {
        const walletRes = await walletEngine.processGatewayVerification({
          provider: sigCheck.provider === "PAYSTACK" ? "PAYSTACK" : "FLUTTERWAVE",
          reference,
          eventId: eventKey,
          signatureValid: true,
          gatewayStatus: String(data?.status || "success"),
          currency: String(data?.currency || "NGN"),
          verifiedAmountKobo: amountKobo,
          rawResponse: JSON.stringify(body),
        });
        actionSummary =
          walletRes.status === "CREDITED"
            ? `WALLET_CREDITED:${walletRes.wallet?.walletId || reference}`
            : walletRes.duplicate
            ? `WALLET_DUPLICATE:${reference}`
            : `WALLET_IGNORED:${walletRes.status || reference}`;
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
          const invTarget = resolveInvoiceClientEmail(invoiceRow);
          if (invTarget.email) {
            void zohoMail.sendTemplateEmail({
              templateId: "client_payment_confirmed",
              senderEmail: "billing@visitingangels.com.ng",
              toEmail: invTarget.email,
              toName: invTarget.name,
              eventType: "CLIENT_CARE_PAYMENT_CONFIRMED",
              triggeredBy: "PAYSTACK_WEBHOOK",
              variables: {
                full_name: invTarget.name,
                staff_id: String(invoiceRow.invoice_number || invoiceRow.id),
                amount_ngn: `₦${Number(invoiceRow.amount || 0).toLocaleString("en-NG")}`,
                branch: invTarget.branch,
                portal_link: `${getAppOrigin(req)}/portal/client`,
              },
            });
          }
          actionSummary = `INVOICE_PAID:${invoiceRow.id}`;
        }
      }
    } else if (
      reference &&
      (event === "charge.failed" || event === "charge.abandoned") &&
      Boolean(db.prepare("SELECT intent_id FROM payment_intents WHERE reference = ? LIMIT 1").get(reference))
    ) {
      await walletEngine.processGatewayVerification({
        provider: sigCheck.provider === "PAYSTACK" ? "PAYSTACK" : "FLUTTERWAVE",
        reference,
        eventId: eventKey,
        signatureValid: true,
        gatewayStatus: String(data?.status || event.replace("charge.", "")),
        currency: String(data?.currency || "NGN"),
        verifiedAmountKobo: Number(data?.amount || 0),
        rawResponse: JSON.stringify(body),
      });
      actionSummary = `WALLET_GATEWAY_${event.toUpperCase()}:${reference}`;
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
          } else if (
            reference.startsWith("VACS-CWL-") ||
            reference.startsWith("VACS-AWL-") ||
            Boolean(db.prepare("SELECT intent_id FROM payment_intents WHERE reference = ? LIMIT 1").get(reference))
          ) {
            const walletVerify = await walletEngine.processGatewayVerification({
              provider: "PAYSTACK",
              reference,
              eventId: `CALLBACK-PS-${reference}`,
              signatureValid: true,
              gatewayStatus: String(psData?.data?.status || "failed"),
              currency: String(psData?.data?.currency || "NGN"),
              verifiedAmountKobo: amountKobo,
              rawResponse: JSON.stringify(psData),
            });
            if (!metadataReturnPath) {
              metadataReturnPath =
                walletVerify.wallet?.walletType === "ACADEMY"
                  ? "/portal/student/tuition"
                  : "/portal/client/billing";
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
              const invTarget = resolveInvoiceClientEmail(invoiceRow);
              if (invTarget.email) {
                void zohoMail.sendTemplateEmail({
                  templateId: "client_payment_confirmed",
                  senderEmail: "billing@visitingangels.com.ng",
                  toEmail: invTarget.email,
                  toName: invTarget.name,
                  eventType: "CLIENT_CARE_PAYMENT_CONFIRMED",
                  triggeredBy: "PAYSTACK_CALLBACK",
                  variables: {
                    full_name: invTarget.name,
                    staff_id: String(invoiceRow.invoice_number || invoiceRow.id),
                    amount_ngn: `₦${Number(invoiceRow.amount || 0).toLocaleString("en-NG")}`,
                    branch: invTarget.branch,
                    portal_link: `${getAppOrigin(req)}/portal/client`,
                  },
                });
              }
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
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) {
      return res.status(401).json({
        error: "UNAUTHORIZED",
        message: "Please sign in with an authorized staff account to verify bank payment proofs.",
      });
    }
    const roleHeader = actor.isSuper ? "SUPERADMIN" : actor.role;
    if (
      roleHeader !== "SUPERADMIN" &&
      roleHeader !== "ADMIN" &&
      roleHeader !== "COORDINATOR" &&
      roleHeader !== "HR"
    ) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only HR, Coordinators, or Super Admin can approve manual bank payment proofs.",
      });
    }

    const proofId = String(req.params.id || "").trim();
    const proof = db.prepare("SELECT * FROM manual_payment_proofs WHERE id = ?").get(proofId) as any;
    if (!proof) {
      return res.status(404).json({ error: "Proof of payment record not found." });
    }

    const prevProofStatus = String(proof.status || "PENDING_REVIEW");
    let targetBeforeStatus = "NONE";
    let targetAfterStatus = "NONE";

    const nowIso = new Date().toISOString();
    const actorName = String(actor.fullName || actor.email || roleHeader);

    // Apply settlement
    if (proof.target_type === "TUITION") {
      let tuitionRow = db.prepare("SELECT * FROM academy_tuition_payments WHERE reference = ?").get(proof.reference) as any;
      targetBeforeStatus = tuitionRow ? String(tuitionRow.status || "PENDING") : "NOT_FOUND";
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
      targetAfterStatus = "PAID";

      if (proof.payer_id && tuitionRow) {
        await applyTuitionPaymentToCertAndSync(proof.payer_id, tuitionRow, nowIso);
      }
    } else if (proof.target_type === "INVOICE") {
      const invRef = proof.target_id || proof.reference;
      const beforeInv = db
        .prepare("SELECT * FROM invoices WHERE id = ? OR invoice_number = ? OR payment_reference = ?")
        .get(invRef, invRef, invRef) as any;
      targetBeforeStatus = beforeInv ? String(beforeInv.status || "PENDING") : "NOT_FOUND";
      db.prepare(`
        UPDATE invoices
        SET status = 'PAID', paid_at = ?, paid_by = ?, payment_reference = ?
        WHERE id = ? OR invoice_number = ? OR payment_reference = ?
      `).run(nowIso, `Bank Transfer (${proof.sender_bank_name || 'UBA'})`, proof.reference, invRef, invRef, invRef);
      const paidInv = db
        .prepare("SELECT * FROM invoices WHERE id = ? OR invoice_number = ? OR payment_reference = ?")
        .get(invRef, invRef, proof.reference) as any;
      targetAfterStatus = paidInv ? String(paidInv.status || "PAID") : targetBeforeStatus;
      if (paidInv) {
        await settleHomeCareInvoiceReferralReward(paidInv, nowIso);
        const invTarget = resolveInvoiceClientEmail(paidInv);
        const targetEmail = invTarget.email || String(proof.payer_email || "").trim().toLowerCase();
        if (targetEmail) {
          void zohoMail.sendTemplateEmail({
            templateId: "client_payment_confirmed",
            senderEmail: "billing@visitingangels.com.ng",
            toEmail: targetEmail,
            toName: invTarget.name || proof.payer_name || "VACS Client",
            eventType: "CLIENT_CARE_PAYMENT_CONFIRMED",
            triggeredBy: actorName,
            variables: {
              full_name: invTarget.name || proof.payer_name || "VACS Client",
              staff_id: String(paidInv.invoice_number || proof.reference),
              amount_ngn: `₦${Number(proof.amount_ngn || paidInv.amount || 0).toLocaleString("en-NG")}`,
              branch: invTarget.branch || "Owerri",
              portal_link: `${getAppOrigin(req)}/portal/client`,
            },
          });
        }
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

    recordServerAuditLog({
      actor,
      action: "MANUAL_PAYMENT_PROOF_VERIFIED",
      targetId: proofId,
      details: `UBA 1032081414 proof ${proof.reference} (₦${Number(proof.amount_ngn || 0).toLocaleString("en-NG")}) for ${proof.payer_name || "unknown"} — proof status: ${prevProofStatus} → VERIFIED; target ${proof.target_type || "PAYMENT"}:${proof.target_id || proof.reference} status: ${targetBeforeStatus} → ${targetAfterStatus}`,
      branchId: "global",
    });

    res.json({
      success: true,
      message: "Proof verified and access unlocked successfully.",
      proof: { ...proof, status: "VERIFIED", verified_by: actorName, verified_at_iso: nowIso },
    });
  });

  app.post("/api/payments/proof-of-payment/:id/reject", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) {
      return res.status(401).json({
        error: "UNAUTHORIZED",
        message: "Please sign in with an authorized staff account to reject bank payment proofs.",
      });
    }
    const roleHeader = actor.isSuper ? "SUPERADMIN" : actor.role;
    if (
      roleHeader !== "SUPERADMIN" &&
      roleHeader !== "ADMIN" &&
      roleHeader !== "COORDINATOR" &&
      roleHeader !== "HR"
    ) {
      return res.status(403).json({ error: "FORBIDDEN" });
    }
    const proofId = String(req.params.id || "").trim();
    const proof = db.prepare("SELECT * FROM manual_payment_proofs WHERE id = ?").get(proofId) as any;
    if (!proof) {
      return res.status(404).json({ error: "Proof of payment record not found." });
    }
    const prevProofStatus = String(proof.status || "PENDING_REVIEW");
    const reason = String(req.body?.reason || "Could not match bank transfer with credit alert.").trim();
    db.prepare("UPDATE manual_payment_proofs SET status = 'REJECTED', rejection_reason = ? WHERE id = ?").run(reason, proofId);
    recordServerAuditLog({
      actor,
      action: "MANUAL_PAYMENT_PROOF_REJECTED",
      targetId: proofId,
      details: `UBA 1032081414 proof ${proof.reference} (₦${Number(proof.amount_ngn || 0).toLocaleString("en-NG")}) from ${proof.payer_name || "unknown"} — proof status: ${prevProofStatus} → REJECTED; reason: ${reason}`,
      branchId: "global",
    });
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

    const requestedDurationMins = Number(req.body?.scheduledDurationMins || 0);
    const requestedShiftHours = Number(req.body?.shiftHours || 0);
    if (requestedDurationMins > 720 || requestedShiftHours > 12) {
      return res.status(400).json({
        error: "MAX_SHIFT_DURATION_EXCEEDED",
        message: "Shift length exceeds the strict 12-hour (720-minute) maximum cap. Continuous coverage must rotate between Primary and Relief caregivers.",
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

  app.post("/api/shift-locks/force-release", async (req, res) => {
    const verifiedActor = await resolveVerifiedStaffContext(req);
    if (!verifiedActor) {
      return res.status(401).json({ error: "UNAUTHENTICATED", message: "Please sign in first." });
    }
    const { clientId, reason } = req.body || {};
    const cleanReason = String(reason || "").trim();
    const upperRole = verifiedActor.isSuper ? "SUPERADMIN" : verifiedActor.role;
    const reviewerId = verifiedActor.uid;
    const reviewerName = verifiedActor.fullName || verifiedActor.email || upperRole;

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

  app.post("/api/shift-locks/request-unlock", async (req, res) => {
    const verifiedActor = await resolveVerifiedStaffContext(req);
    if (!verifiedActor) {
      return res.status(401).json({ error: "UNAUTHENTICATED", message: "Please sign in first." });
    }
    const {
      clientId,
      clientName,
      reason,
    } = req.body || {};

    const cleanReason = String(reason || "").trim();
    const upperRole = verifiedActor.isSuper ? "SUPERADMIN" : verifiedActor.role;
    const requesterId = verifiedActor.uid;
    const requesterName = verifiedActor.fullName || verifiedActor.email || upperRole;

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
    try {
      const body = req.body || {};
      const fullName = String(body.fullName || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const phone = String(body.phone || "").trim();
      if (!fullName || !email || !phone) {
        return res.status(400).json({ error: "Please provide your full name, email address, and phone number." });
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
      const appOrigin = getAppOrigin(req);
      const rankLabel =
        String(sanitized.role || "").toUpperCase() === "ADMIN" ||
        String(sanitized.requestedRank || "").toUpperCase() === "COORDINATOR"
          ? "Branch Coordinator"
          : String(sanitized.requestedRank || "PCA");
      const branchLabel = inferVacsBranch(sanitized.branchId || sanitized.stateLga);

      // Confirmation email to applicant from careers@
      void zohoMail
        .sendEmail({
          senderEmail: "careers@visitingangels.com.ng",
          toEmail: email,
          toName: fullName,
          subject: `VACS Application Received — ${rankLabel} (${branchLabel})`,
          bodyText: `Dear ${fullName},\n\nThank you for applying for the ${rankLabel} position at Visiting Angels Caregivers Solutions (VACS), ${branchLabel} branch.\n\nApplication Reference: ${id}\nSubmitted Location: ${String(sanitized.stateLga || branchLabel)}\n\nOur HR & Recruitment Team will review your credentials and guarantors and notify you of next steps.\n\nPortal Gateway: ${appOrigin}/portals\n\nWarm regards,\nVACS Careers & HR`,
          templateId: "career_application_received",
          eventType: "CAREER_APPLICATION_SUBMITTED",
          triggeredBy: email,
        })
        .then((result) => {
          if (result.status !== "SENT") {
            console.warn(
              `[EMAIL][APPLICANT] ${result.status} for ${email} (${id}): ${result.errorMessage || "Not sent"}`
            );
          }
        })
        .catch((err) => {
          console.error("[EMAIL][APPLICANT] Dispatch error:", err);
        });

      // Internal HR dispatch notification (send from careers@ to avoid self-send filtering)
      const hrRecipients = new Set<string>(["hr@visitingangels.com.ng"]);
      const extraHrEmail = String(process.env.HR_NOTIFICATION_EMAIL || "").trim().toLowerCase();
      if (extraHrEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(extraHrEmail)) {
        hrRecipients.add(extraHrEmail);
      }
      const hrAlertBody = `New Staff Application Received:\n\nApplicant: ${fullName}\nRole / Rank: ${rankLabel}\nBranch Hub: ${branchLabel}\nPhone: ${phone}\nEmail: ${email}\nLocation: ${String(sanitized.stateLga || "Not specified")}\nReference ID: ${id}\n\nHR Review Queue: ${appOrigin}/admin/hr/applicants?appId=${encodeURIComponent(id)}\nSuper Admin Queue: ${appOrigin}/admin/superadmin/enrollments?queue=careers&appId=${encodeURIComponent(id)}`;
      for (const hrEmail of hrRecipients) {
        void zohoMail
          .sendEmail({
            senderEmail: "careers@visitingangels.com.ng",
            toEmail: hrEmail,
            toName: "VACS HR & Recruitment",
            subject: `New ${rankLabel} Application: ${fullName} (${branchLabel})`,
            bodyText: hrAlertBody,
            templateId: "hr_application_alert",
            eventType: "CAREER_APPLICATION_HR_ALERT",
            triggeredBy: email,
          })
          .then((result) => {
            if (result.status !== "SENT") {
              console.warn(
                `[EMAIL][HR_ALERT] ${result.status} for ${hrEmail} (${id}): ${result.errorMessage || "Not sent"}`
              );
            }
          })
          .catch((err) => {
            console.error("[EMAIL][HR_ALERT] Dispatch error:", err);
          });
      }

      const zohoReady = zohoMail.getZohoConfig().configured;
      res.status(201).json({
        success: true,
        application: mapAppRow(saved),
        hrEmailNotification: {
          recipients: Array.from(hrRecipients),
          status: zohoReady ? "DISPATCHING" : "QUEUED_ZOHO_NOT_CONFIGURED",
        },
      });
    } catch (err: any) {
      console.error("[API] POST /api/applications failed:", err);
      res.status(500).json({ error: "Could not save your application right now. Please try again." });
    }
  });

  app.patch("/api/applications/:id", async (req, res) => {
    const id = String(req.params.id || "").trim();
    const existing = db.prepare("SELECT * FROM applications WHERE id = ?").get(id) as any;
    if (!existing) {
      return res.status(404).json({ error: "Application not found" });
    }
    const body = req.body || {};
    const verifiedActor = await resolveVerifiedStaffContext(req);
    if (!verifiedActor) {
      return res.status(401).json({ error: "UNAUTHENTICATED", message: "Please sign in first." });
    }
    const actorRole = verifiedActor.isSuper ? "SUPERADMIN" : verifiedActor.role;

    if (actorRole !== "SUPERADMIN" && actorRole !== "RN" && actorRole !== "HR") {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Super Admin, HR, or RN Supervisor can modify staff applications.",
      });
    }

    if (actorRole === "RN" || actorRole === "HR") {
      if (body.status !== undefined && String(body.status) !== String(existing.status)) {
        return res.status(403).json({
          error: "FORBIDDEN",
          message: "HR and RN Supervisors cannot issue final approval or rejection; Super Admin approval is required.",
        });
      }
      if (actorRole === "RN") {
        const targetRole = String(existing.role || "").toUpperCase();
        const targetRank = String(existing.requested_rank || "").toUpperCase();
        if (targetRole === "ADMIN" || targetRank === "COORDINATOR") {
          return res.status(403).json({
            error: "FORBIDDEN",
            message: "RN Supervisors review caregiver (PCA/HCA/SCA) applications only.",
          });
        }
      }
    }

    const nextStatus =
      actorRole === "SUPERADMIN" && body.status ? String(body.status) : String(existing.status);
    const nextGuarantorStatus = String(body.guarantorStatus || existing.guarantor_status);
    const nextKycStatus = String(body.kycStatus || existing.kyc_status);
    const nextApplicantUid = body.applicantUid ? String(body.applicantUid).trim() : existing.applicant_uid;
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
      ...(nextApplicantUid ? { applicantUid: nextApplicantUid } : {}),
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
      SET applicant_uid = ?, status = ?, guarantor_status = ?, kyc_status = ?, payload_json = ?, reviewed_by = ?, reviewed_at_iso = ?
      WHERE id = ?
    `).run(nextApplicantUid || null, nextStatus, nextGuarantorStatus, nextKycStatus, JSON.stringify(payload), reviewedBy || null, nowIso, id);

    if (actorRole === "SUPERADMIN" && nextStatus === "APPROVED") {
      const rawRole = String(existing.role || "").toUpperCase();
      const rawRank = String(existing.requested_rank || "").toUpperCase();
      const normalizedRole =
        rawRole === "ADMIN" || rawRank === "COORDINATOR"
          ? "ADMIN"
          : rawRole === "HM" || rawRole === "HEAD_MASTER" || rawRank === "HM" || rawRank === "HEAD_MASTER"
          ? "HM"
          : rawRole === "HR" || rawRank === "HR"
          ? "HR"
          : rawRole === "RN" || rawRank === "RN"
          ? "RN"
          : "CAREGIVER";
      const cleanEmail = String(existing.email || "").trim().toLowerCase();
      const targetUserId = String(nextApplicantUid || id).trim().slice(0, 128);
      if (targetUserId && cleanEmail) {
        const existingUser = db
          .prepare("SELECT id FROM users WHERE id = ? OR lower(email) = ?")
          .get(targetUserId, cleanEmail) as { id: string } | undefined;
        if (existingUser) {
          db.prepare(`
            UPDATE users
            SET role = ?, full_name = ?, phone = ?, address = ?, tier = ?, status = 'ACTIVE', account_status = 'ACTIVE'
            WHERE id = ?
          `).run(
            normalizedRole,
            String(existing.full_name || "VACS Staff").slice(0, 100),
            String(existing.phone || ""),
            String(payload.address || ""),
            String(existing.requested_rank || normalizedRole),
            existingUser.id
          );
        } else {
          db.prepare(`
            INSERT INTO users (id, email, password, role, full_name, phone, address, tier, status, account_status)
            VALUES (?, ?, '', ?, ?, ?, ?, ?, 'ACTIVE', 'ACTIVE')
          `).run(
            targetUserId,
            cleanEmail,
            normalizedRole,
            String(existing.full_name || "VACS Staff").slice(0, 100),
            String(existing.phone || ""),
            String(payload.address || ""),
            String(existing.requested_rank || normalizedRole)
          );
        }
        try {
          ensureReferralProfile({
            uid: targetUserId,
            email: cleanEmail,
            role: normalizedRole,
            userType: "STAFF",
            fullName: String(existing.full_name || "VACS Staff"),
            phone: String(existing.phone || ""),
            address: String(payload.address || ""),
          });
        } catch {
          // non-blocking referral sync
        }
        try {
          const rankMap: Record<string, string> = {
            ADMIN: "Coordinator",
            RN: "RN",
            HR: "Coordinator",
            HM: "Coordinator",
            PCA: "PCA",
            HCA: "HCA",
            SCA_I: "SCA I",
            SCA_II: "SCA II",
          };
          const rawRankKey = String(existing.requested_rank || normalizedRole).toUpperCase().replace(/\s+/g, "_");
          const designation = rankMap[rawRankKey] || rankMap[normalizedRole] || "HCA";
          issueOrGetPermanentIdCard({
            cardType: "STAFF",
            ownerUid: targetUserId,
            email: cleanEmail,
            fullName: String(existing.full_name || "VACS Staff"),
            designation,
            department: normalizedRole === "RN" ? "Clinical Supervision" : "Care Services",
            stateOfAssignment: String(existing.state_lga || "Imo State"),
            status: "ACTIVE",
            actorUid: verifiedActor?.uid || "system",
            actorName: verifiedActor?.fullName || "Super Admin",
            actorRole: actorRole,
          });
        } catch {
          // non-blocking ID card generation
        }
      }
    }

    const updated = db.prepare("SELECT * FROM applications WHERE id = ?").get(id);
    const appEmail = String(existing.email || "").trim().toLowerCase();
    const appOrigin = getAppOrigin(req);
    const rankLabel =
      String(existing.role || "").toUpperCase() === "ADMIN" ||
      String(existing.requested_rank || "").toUpperCase() === "COORDINATOR"
        ? "Branch Coordinator"
        : String(existing.requested_rank || existing.role || "Caregiver");
    const portalPath = resolvePortalPathForRole(existing.role, "STAFF");
    const branchLabel = inferVacsBranch(existing.branch_id || existing.state_lga);

    if (appEmail) {
      if (actorRole === "SUPERADMIN" && nextStatus === "APPROVED" && existing.status !== "APPROVED") {
        void zohoMail.sendTemplateEmail({
          templateId: "offer_onboarding",
          senderEmail: "hr@visitingangels.com.ng",
          toEmail: appEmail,
          toName: existing.full_name,
          eventType: "STAFF_ONBOARDING_APPROVED",
          triggeredBy: reviewedBy || actorRole,
          variables: {
            full_name: existing.full_name,
            rank: rankLabel,
            branch: branchLabel,
            staff_id: id,
            portal_link: `${appOrigin}${portalPath}`,
          },
        });
      } else if (actorRole === "SUPERADMIN" && nextStatus === "REJECTED" && existing.status !== "REJECTED") {
        void zohoMail.sendTemplateEmail({
          templateId: "kyc_guarantor_update",
          senderEmail: "hr@visitingangels.com.ng",
          toEmail: appEmail,
          toName: existing.full_name,
          eventType: "STAFF_APPLICATION_REJECTED",
          triggeredBy: reviewedBy || actorRole,
          variables: {
            full_name: existing.full_name,
            rank: rankLabel,
            branch: branchLabel,
            staff_id: id,
            status_note: "Application not approved at this time. Contact VACS HR for feedback.",
            portal_link: `${appOrigin}/careers`,
          },
        });
      } else if (
        nextGuarantorStatus !== existing.guarantor_status ||
        nextKycStatus !== existing.kyc_status
      ) {
        void zohoMail.sendTemplateEmail({
          templateId: "kyc_guarantor_update",
          senderEmail: "hr@visitingangels.com.ng",
          toEmail: appEmail,
          toName: existing.full_name,
          eventType: "KYC_GUARANTOR_STATUS_UPDATED",
          triggeredBy: reviewedBy || actorRole,
          variables: {
            full_name: existing.full_name,
            rank: rankLabel,
            branch: branchLabel,
            staff_id: id,
            status_note: `Guarantors: ${nextGuarantorStatus} · KYC: ${nextKycStatus}`,
            portal_link: `${appOrigin}${portalPath}`,
          },
        });
      }
    }

    res.json({ success: true, application: mapAppRow(updated) });
  });

  app.delete("/api/applications/:id", async (req, res) => {
    const verifiedActor = await resolveVerifiedStaffContext(req);
    if (!verifiedActor) {
      return res.status(401).json({ error: "UNAUTHENTICATED", message: "Please sign in first." });
    }
    const actorRole = verifiedActor.isSuper ? "SUPERADMIN" : verifiedActor.role;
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
    if (body.referralCode || body.referralHandle) {
      createOrAttributeReferral({
        handleUsed: String(body.referralCode || body.referralHandle),
        refereeUid: id,
        refereeName: clientName,
        refereeEmail: sanitizedPayload.whatsappOrEmail.includes("@") ? sanitizedPayload.whatsappOrEmail : "",
        refereePhone: phone,
        refereeAddress: address,
        programType: "HOME_CARE",
        serviceTier,
      });
    }
    const appOrigin = getAppOrigin(req);
    const branchLabel = inferVacsBranch(branchId || sanitizedPayload.stateLga);
    const maybeClientEmail = sanitizedPayload.whatsappOrEmail.includes("@")
      ? sanitizedPayload.whatsappOrEmail.trim().toLowerCase()
      : "";
    if (maybeClientEmail) {
      void zohoMail.sendTemplateEmail({
        templateId: "client_care_welcome",
        senderEmail: "info@visitingangels.com.ng",
        toEmail: maybeClientEmail,
        toName: contactName || clientName,
        eventType: "CLIENT_CARE_ENROLL_SUBMITTED",
        triggeredBy: maybeClientEmail,
        variables: {
          full_name: contactName || clientName,
          staff_id: id,
          rank: `${serviceTier} (${preferredRank})`,
          branch: branchLabel,
          portal_link: `${appOrigin}/portal/client`,
        },
      });
    }
    void zohoMail
      .sendEmail({
        senderEmail: "info@visitingangels.com.ng",
        toEmail: "info@visitingangels.com.ng",
        toName: "VACS Client Care Desk",
        subject: `New Client Care Request: ${clientName} (${branchLabel})`,
        bodyText: `New Family Care Enrollment Submitted:\n\nCare Recipient: ${clientName}\nPrimary Contact: ${contactName} (${phone})\nBranch Hub: ${branchLabel}\nService Tier: ${serviceTier}\nSchedule: ${preferredSchedule}\nEnrollment ID: ${id}\n\nRN Review Queue: ${appOrigin}/admin/rm/enrollments?queue=clients\nCoordinator Queue: ${appOrigin}/admin/coordinator/applicants\nSuper Admin Queue: ${appOrigin}/admin/superadmin/enrollments?queue=clients`,
        templateId: "client_enroll_internal_alert",
        eventType: "CLIENT_CARE_ENROLL_ALERT",
        triggeredBy: contactName || clientName,
      })
      .then((result) => {
        if (result.status !== "SENT") {
          console.warn(
            `[EMAIL][CLIENT_ENROLL] ${result.status} (${id}): ${result.errorMessage || "Not sent"}`
          );
        }
      })
      .catch((err) => {
        console.error("[EMAIL][CLIENT_ENROLL] Dispatch error:", err);
      });

    res.status(201).json({ success: true, enrollment: mapClientEnrollmentRow(saved) });
  });

  app.patch("/api/client-enrollments/:id", async (req, res) => {
    const id = String(req.params.id || "").trim();
    const existing = db.prepare("SELECT * FROM client_enrollments WHERE id = ?").get(id) as any;
    if (!existing) {
      return res.status(404).json({ error: "Client enrollment not found." });
    }
    const body = req.body || {};
    const verifiedActor = await resolveVerifiedStaffContext(req);
    if (!verifiedActor) {
      return res.status(401).json({ error: "UNAUTHENTICATED", message: "Please sign in first." });
    }
    const actorRole = verifiedActor.isSuper ? "SUPERADMIN" : verifiedActor.role;

    if (
      actorRole !== "SUPERADMIN" &&
      actorRole !== "RN" &&
      actorRole !== "ADMIN" &&
      actorRole !== "COORDINATOR" &&
      actorRole !== "HR"
    ) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Super Admin, HR, RN Supervisor (care assessment), or Branch Coordinator (dispatch notes) can update client enrollments.",
      });
    }

    const isBillingOrAdmin = actorRole === "SUPERADMIN" || actorRole === "HR";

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
          message: "RN Supervisors handle care assessments and escalation checks; HR or Super Admin controls approval, payment verification, and standby/surge activation.",
        });
      }
    }

    if (actorRole === "ADMIN" || actorRole === "COORDINATOR") {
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
          message: "Branch Coordinators can assign branch caregivers or add dispatch notes only; HR or Super Admin owns approvals, pricing, and activation gates.",
        });
      }
    }

    const nowIso = new Date().toISOString();
    const nextStatus =
      isBillingOrAdmin && body.status ? String(body.status) : String(existing.status);
    const nextAssessmentStatus =
      isBillingOrAdmin || actorRole === "RN"
        ? body.assessmentStatus
          ? String(body.assessmentStatus)
          : String(existing.assessment_status || "PENDING_CARE_ASSESSMENT")
        : String(existing.assessment_status || "PENDING_CARE_ASSESSMENT");

    const nextAdvancePaymentStatus =
      isBillingOrAdmin && body.advancePaymentStatus !== undefined
        ? String(body.advancePaymentStatus)
        : String(existing.advance_payment_status || "UNPAID");

    const nextPreActivationStatus =
      isBillingOrAdmin && body.preActivationStatus !== undefined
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
      ...(body.preActivationChecklist && typeof body.preActivationChecklist === "object" && (isBillingOrAdmin || actorRole === "RN")
        ? {
            addressAndLandmarksConfirmed: Boolean(body.preActivationChecklist.addressAndLandmarksConfirmed),
            soloMoveInDateConfirmed: Boolean(body.preActivationChecklist.soloMoveInDateConfirmed),
            preferredHospitalConfirmed: Boolean(body.preActivationChecklist.preferredHospitalConfirmed),
            personalNurseAndDieticianConfirmed: Boolean(body.preActivationChecklist.personalNurseAndDieticianConfirmed),
            spareKeyOrPasscodeHandedOver: Boolean(body.preActivationChecklist.spareKeyOrPasscodeHandedOver),
            initialStandbyRetainerPaid:
              isBillingOrAdmin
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
      isBillingOrAdmin &&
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
      isBillingOrAdmin && body.approvedClientId !== undefined
        ? String(body.approvedClientId)
        : existing.approved_client_id;
    const nextAssignedCgId =
      (isBillingOrAdmin || actorRole === "ADMIN" || actorRole === "COORDINATOR") &&
      body.assignedCaregiverId !== undefined
        ? String(body.assignedCaregiverId)
        : existing.assigned_caregiver_id;
    const nextAssignedCgName =
      (isBillingOrAdmin || actorRole === "ADMIN" || actorRole === "COORDINATOR") &&
      body.assignedCaregiverName !== undefined
        ? String(body.assignedCaregiverName)
        : existing.assigned_caregiver_name;
    const nextReviewedBy =
      isBillingOrAdmin && body.reviewedBy !== undefined
        ? String(body.reviewedBy)
        : existing.reviewed_by;
    const nextReviewedAt =
      isBillingOrAdmin && (body.status !== undefined || body.preActivationStatus !== undefined)
        ? nowIso
        : existing.reviewed_at_iso;
    const nextBranchId =
      isBillingOrAdmin && body.branchId !== undefined
        ? String(body.branchId).trim().toLowerCase()
        : String(existing.branch_id || "owerri");
    const nextDispatchedBy =
      isBillingOrAdmin && body.dispatchedBy !== undefined
        ? String(body.dispatchedBy).trim()
        : String(existing.dispatched_by || "VACS Central Dispatch: Owerri");
    const nextServiceTier =
      (isBillingOrAdmin || actorRole === "RN") && body.serviceTier !== undefined
        ? String(body.serviceTier)
        : String(existing.service_tier || "TIER_2");
    const nextPreferredRank =
      isBillingOrAdmin && body.preferredRank !== undefined
        ? getRankDefinition(String(body.preferredRank)).code
        : getRankDefinition(String(existing.preferred_rank || "HCA")).code;
    const nextEstimatedQuote =
      isBillingOrAdmin && (body.estimatedQuoteNGN !== undefined || body.estimatedQuoteNgn !== undefined)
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
        isBillingOrAdmin && body.invoiceStatus !== undefined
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
      ...(isBillingOrAdmin && body.missingInfoRequest !== undefined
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

  app.delete("/api/client-enrollments/:id", async (req, res) => {
    const verifiedActor = await resolveVerifiedStaffContext(req);
    if (!verifiedActor) {
      return res.status(401).json({ error: "UNAUTHENTICATED", message: "Please sign in first." });
    }
    const actorRole = verifiedActor.isSuper ? "SUPERADMIN" : verifiedActor.role;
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

      const targetUid = typeof req.body?.targetUid === "string" ? req.body.targetUid.trim() : "";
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
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Unauthorized: Missing authorization bearer token." });
      }
      const idToken = authHeader.split("Bearer ")[1];
      const decodedToken = await gdAdmin.auth().verifyIdToken(idToken);
      const callerEmail = decodedToken.email?.toLowerCase().trim() || "";
      const originalUid = typeof req.body?.originalUid === "string" ? req.body.originalUid.trim() : "";
      if (!originalUid) {
        return res.status(400).json({ error: "Original Super Admin user id is missing." });
      }
      if (decodedToken.uid !== originalUid && callerEmail !== "princewill.iwuoha@gmail.com") {
        return res.status(403).json({ error: "Forbidden: Only the active verified Super Admin session can reverse impersonation." });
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

  app.get("/api/finance-settings", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    const settings = getFinanceSettings();
    if (!actor?.isSuper) {
      const { paystackKey: _pk, ...publicFinance } = settings;
      return res.json({ settings: publicFinance });
    }
    res.json({ settings });
  });

  app.post("/api/finance-settings", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor?.isSuper) {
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
      updatedBy: actor.email || String(body.updatedBy || "Super Admin"),
    };
    db.prepare("INSERT OR REPLACE INTO cms_content (key, value) VALUES (?, ?)")
      .run("finance_settings", JSON.stringify(updated));
    recordServerAuditLog({
      actor,
      action: "FINANCE_SETTINGS_UPDATED",
      details: `Updated remittance & gateway settings by ${actor.email}`,
      branchId: "global",
    });
    res.json({ success: true, settings: updated });
  });

  app.get("/api/invoices", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) {
      return res.status(401).json({ error: "Authentication required to read invoices." });
    }
    if (actor.role === "RN" || actor.role === "CAREGIVER" || actor.role === "ACADEMY_STUDENT") {
      return res.status(403).json({ error: "FORBIDDEN", message: "Billing records are restricted to Super Admin, HR, State Coordinators, and linked Clients." });
    }
    const branchId = String(req.query?.branchId || "").trim().toLowerCase();
    let rows: any[] = [];
    if (actor.isSuper || actor.role === "HR") {
      rows = branchId && branchId !== "global"
        ? db.prepare("SELECT * FROM invoices WHERE lower(branch_id) = ? ORDER BY created_at DESC").all(branchId)
        : db.prepare("SELECT * FROM invoices ORDER BY created_at DESC").all();
    } else if (actor.role === "COORDINATOR") {
      rows = db
        .prepare("SELECT * FROM invoices WHERE lower(branch_id) = ? ORDER BY created_at DESC")
        .all(actor.branchId);
    } else {
      const beneficiaryRows = db
        .prepare("SELECT id FROM beneficiaries WHERE family_manager_uid = ? OR recipient_uid = ?")
        .all(actor.uid, actor.uid) as Array<{ id: string }>;
      const accessRows = db
        .prepare("SELECT family_manager_uid, beneficiary_ids_json FROM family_access WHERE (member_uid = ? OR lower(invitee_email) = ?) AND status = 'ACCEPTED'")
        .all(actor.uid, actor.email) as any[];
      const allowedIds = new Set<string>([actor.uid]);
      for (const b of beneficiaryRows) allowedIds.add(b.id);
      for (const acc of accessRows) {
        if (acc.family_manager_uid) allowedIds.add(acc.family_manager_uid);
        try {
          const ids = JSON.parse(acc.beneficiary_ids_json || "[]");
          if (Array.isArray(ids)) ids.forEach((id: string) => allowedIds.add(String(id)));
        } catch {}
      }
      const idArr = Array.from(allowedIds);
      const placeholders = idArr.map(() => "?").join(",");
      rows = db
        .prepare(`SELECT * FROM invoices WHERE client_id IN (${placeholders}) OR client_record_id IN (${placeholders}) ORDER BY created_at DESC`)
        .all(...idArr, ...idArr);
    }
    res.json({ invoices: rows.map(mapInvoiceRow) });
  });

  app.post("/api/invoices", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor || (!actor.isSuper && actor.role !== "COORDINATOR" && actor.role !== "HR")) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Super Admin, HR, or State Coordinator can issue client invoices.",
      });
    }
    const body = req.body || {};
    const actorRole = actor.isSuper ? "SUPERADMIN" : actor.role === "HR" ? "HR" : "ADMIN";
    if (!actor.isSuper && actor.role !== "HR" && !canCoordinatorAccessJurisdiction(actor, body.serviceLocation, body.branchId || actor.branchId)) {
      return res.status(403).json({
        error: "STATE_JURISDICTION_DENIED",
        message: `Coordinator jurisdiction is restricted to ${actor.assignedState}.`,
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
        ? "Monthly on the 1st (or on your agreed start date)"
        : billingCategory === "ACTIVE_CARE_CRISIS"
          ? "Agreed with your coordinator when you book care (3-day minimum)"
          : billingCategory === "FEEDING_AND_ERRAND_ALLOWANCE"
            ? "Funded with your care plan or after itemized receipts"
            : billingCategory === "ACTIVE_DEPLOYMENT_BALANCE"
              ? "Due within 24 hours of invoice date"
              : "Monthly on the 1st (or on your agreed start date)";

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
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor || (!actor.isSuper && actor.role !== "COORDINATOR" && actor.role !== "HR")) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Super Admin, HR, or State Coordinator can update invoices.",
      });
    }
    const id = String(req.params.id || "").trim();
    const existing = db.prepare("SELECT * FROM invoices WHERE id = ?").get(id) as any;
    if (!existing) {
      return res.status(404).json({ error: "Invoice not found." });
    }
    if (!actor.isSuper && actor.role !== "HR" && !canCoordinatorAccessJurisdiction(actor, existing.service_location, existing.branch_id)) {
      return res.status(403).json({
        error: "STATE_JURISDICTION_DENIED",
        message: `Invoice belongs outside your assigned state (${actor.assignedState}).`,
      });
    }
    const body = req.body || {};
    const actorRole = actor.isSuper ? "SUPERADMIN" : actor.role === "HR" ? "HR" : "ADMIN";

    const action = String(body.action || "").trim().toUpperCase();
    const nowIso = new Date().toISOString();

    if (
      (action === "GRANT_GRACE_PERIOD" ||
        action === "GRANT_CREDIT_EXCEPTION" ||
        action === "APPROVE_VOID" ||
        action === "REJECT_VOID" ||
        action === "UPDATE_RECOVERY_STAGE") &&
      !actor.isSuper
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
        const invTarget = resolveInvoiceClientEmail(paidInvRow);
        if (invTarget.email) {
          void zohoMail.sendTemplateEmail({
            templateId: "client_payment_confirmed",
            senderEmail: "billing@visitingangels.com.ng",
            toEmail: invTarget.email,
            toName: invTarget.name,
            eventType: "CLIENT_CARE_PAYMENT_CONFIRMED",
            triggeredBy: String(body.actorEmail || actorRole),
            variables: {
              full_name: invTarget.name,
              staff_id: String(paidInvRow.invoice_number || paidInvRow.id),
              amount_ngn: `₦${Number(paidInvRow.amount || 0).toLocaleString("en-NG")}`,
              branch: invTarget.branch,
              portal_link: `${getAppOrigin(req)}/portal/client`,
            },
          });
        }
      }
    } else if (action === "FLAG_VOID") {
      db.prepare("UPDATE invoices SET void_requested = 1, void_reason = ? WHERE id = ?")
        .run(String(body.voidReason || "Flagged for void review"), id);
    } else if (action === "APPROVE_VOID") {
      db.prepare("UPDATE invoices SET status = 'VOIDED', void_requested = 0 WHERE id = ?").run(id);
    } else if (action === "REJECT_VOID") {
      db.prepare("UPDATE invoices SET void_requested = 0 WHERE id = ?").run(id);
    }

    const updated = db.prepare("SELECT * FROM invoices WHERE id = ?").get(id) as any;
    const beforeSummary = `status=${existing.status || "UNKNOWN"}, graceDays=${existing.grace_period_days || 0}, amount=₦${Number(existing.amount || 0).toLocaleString("en-NG")}, recoveryStage=${existing.recovery_stage || "NONE"}`;
    const afterSummary = `status=${updated?.status || "UNKNOWN"}, graceDays=${updated?.grace_period_days || 0}, amount=₦${Number(updated?.amount || 0).toLocaleString("en-NG")}, recoveryStage=${updated?.recovery_stage || "NONE"}`;
    recordServerAuditLog({
      actor,
      action: `INVOICE_${action || "UPDATED"}`,
      targetId: id,
      details: `Invoice ${existing.invoice_number || id} (${existing.client_name || "client"}) — BEFORE: [${beforeSummary}] → AFTER: [${afterSummary}]${body.reason ? `; reason: ${String(body.reason).trim()}` : ""}${body.note ? `; note: ${String(body.note).trim()}` : ""}`,
      branchId: String(existing.branch_id || actor.branchId || "owerri"),
    });
    res.json({ success: true, invoice: mapInvoiceRow(updated) });
  });

  app.delete("/api/invoices/:id", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor?.isSuper) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Super Admin can delete invoices.",
      });
    }
    const targetId = String(req.params.id || "").trim();
    db.prepare("DELETE FROM invoices WHERE id = ?").run(targetId);
    recordServerAuditLog({
      actor,
      action: "INVOICE_DELETED",
      details: `Deleted invoice ${targetId}`,
      targetId,
    });
    res.json({ success: true });
  });

  app.get("/api/payouts", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) {
      return res.status(401).json({ error: "Authentication required." });
    }
    if (actor.role === "RN") {
      return res.status(403).json({ error: "FORBIDDEN", message: "RN Oversight does not have access to payroll payout ledgers." });
    }
    const branchId = String(req.query?.branchId || "").trim().toLowerCase();
    let rows: any[] = [];
    if (actor.isSuper || actor.role === "HR") {
      rows = branchId && branchId !== "global"
        ? db.prepare("SELECT * FROM payouts WHERE lower(branch_id) = ? ORDER BY created_at DESC").all(branchId)
        : db.prepare("SELECT * FROM payouts ORDER BY created_at DESC").all();
    } else if (actor.role === "COORDINATOR") {
      rows = db.prepare("SELECT * FROM payouts WHERE lower(branch_id) = ? ORDER BY created_at DESC").all(actor.branchId);
    } else if (actor.role === "CAREGIVER") {
      rows = db.prepare("SELECT * FROM payouts WHERE caregiver_id = ? ORDER BY created_at DESC").all(actor.uid);
    } else {
      return res.status(403).json({ error: "FORBIDDEN" });
    }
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

  app.post("/api/payouts", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor || (!actor.isSuper && actor.role !== "COORDINATOR" && actor.role !== "HR")) {
      return res.status(403).json({ error: "FORBIDDEN", message: "Only Super Admin, HR, or State Coordinator can create staff payouts." });
    }
    const body = req.body || {};
    const targetBranch = String(body.branchId || actor.branchId || "owerri").toLowerCase();
    if (!actor.isSuper && actor.role !== "HR" && !canCoordinatorAccessJurisdiction(actor, null, targetBranch)) {
      return res.status(403).json({ error: "STATE_JURISDICTION_DENIED" });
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
      targetBranch,
      String(body.reference || id),
      createdAt
    );
    recordServerAuditLog({
      actor,
      action: "PAYOUT_CREATED",
      details: `Created payout ${id} for ${caregiverName} (₦${amount})`,
      targetId: id,
      branchId: targetBranch,
    });
    res.status(201).json({ success: true, id });
  });

  app.patch("/api/payouts/:id", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor || (!actor.isSuper && actor.role !== "COORDINATOR" && actor.role !== "HR")) {
      return res.status(403).json({ error: "FORBIDDEN" });
    }
    const body = req.body || {};
    const id = String(req.params.id || "").trim();
    const row = db.prepare("SELECT * FROM payouts WHERE id = ?").get(id) as any;
    if (!row) return res.status(404).json({ error: "Payout not found." });
    if (!actor.isSuper && actor.role !== "HR" && !canCoordinatorAccessJurisdiction(actor, null, row.branch_id)) {
      return res.status(403).json({ error: "STATE_JURISDICTION_DENIED" });
    }
    const prevPayoutStatus = String(row.status || "PENDING");
    db.prepare("UPDATE payouts SET status = 'COMPLETED', completed_at = ?, approved_by = ? WHERE id = ?")
      .run(new Date().toISOString(), String(actor.email || actor.role), id);
    recordServerAuditLog({
      actor,
      action: "PAYOUT_DISBURSED",
      details: `Payout ${id} for ${row.caregiver_name || row.caregiver_id} (₦${Number(row.amount || 0).toLocaleString("en-NG")}, ref=${row.reference || id}) — BEFORE: [status=${prevPayoutStatus}] → AFTER: [status=COMPLETED]`,
      targetId: id,
      branchId: row.branch_id,
    });
    res.json({ success: true });
  });

  app.get("/api/payroll/shifts", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) {
      return res.status(401).json({ error: "Authentication required." });
    }
    if (actor.role === "RN") {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "RN Oversight cannot access caregiver payroll ledgers. Use Care Plans and Service Reports instead.",
      });
    }
    const branchId = String(req.query?.branchId || "").trim().toLowerCase();
    const caregiverId = String(req.query?.caregiverId || "").trim();
    let rows: any[] = [];
    if (actor.role === "CAREGIVER") {
      rows = db
        .prepare("SELECT payload_json FROM payroll_shifts WHERE caregiver_id = ? ORDER BY shift_date DESC, id DESC")
        .all(actor.uid);
    } else if (actor.isSuper || actor.role === "HR") {
      if (caregiverId) {
        rows = db.prepare("SELECT payload_json FROM payroll_shifts WHERE caregiver_id = ? ORDER BY shift_date DESC, id DESC").all(caregiverId);
      } else if (branchId && branchId !== "global") {
        rows = db.prepare("SELECT payload_json FROM payroll_shifts WHERE lower(branch_id) = ? ORDER BY shift_date DESC, id DESC").all(branchId);
      } else {
        rows = db.prepare("SELECT payload_json FROM payroll_shifts ORDER BY shift_date DESC, id DESC").all();
      }
    } else if (actor.role === "COORDINATOR") {
      rows = db
        .prepare("SELECT payload_json FROM payroll_shifts WHERE lower(branch_id) = ? ORDER BY shift_date DESC, id DESC")
        .all(actor.branchId);
    } else {
      return res.status(403).json({ error: "FORBIDDEN" });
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

  app.post("/api/payroll/shifts", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor || (!actor.isSuper && actor.role !== "COORDINATOR" && actor.role !== "HR")) {
      return res.status(403).json({ error: "FORBIDDEN" });
    }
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
          String(s.branchId || actor.branchId || "owerri").toLowerCase(),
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

  app.patch("/api/payroll/shifts/:id", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor || (!actor.isSuper && !["COORDINATOR", "HR"].includes(actor.role))) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only HR Managers, State Coordinators, or Super Admin can update payroll shifts.",
      });
    }
    const body = req.body || {};
    const actorRole = actor.isSuper ? "SUPERADMIN" : actor.role === "COORDINATOR" ? "ADMIN" : actor.role;
    const id = String(req.params.id || "").trim();
    const row: any = db.prepare("SELECT branch_id, payload_json FROM payroll_shifts WHERE id = ?").get(id);
    if (!row) {
      return res.status(404).json({ error: "Payroll shift not found." });
    }
    if (!actor.isSuper && actor.role === "COORDINATOR" && !canCoordinatorAccessJurisdiction(actor, null, row.branch_id)) {
      return res.status(403).json({ error: "STATE_JURISDICTION_DENIED" });
    }
    let existing: any;
    try {
      existing = JSON.parse(row.payload_json);
    } catch {
      return res.status(500).json({ error: "Corrupt payroll shift record." });
    }

    const patch = body.patch && typeof body.patch === "object" ? body.patch : {};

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

  app.delete("/api/payroll/shifts/:id", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!actor.isSuper && actor.role !== "SUPERADMIN") {
      return res.status(403).json({
        error: "FORBIDDEN: Only Super Admin can delete payroll shift records.",
      });
    }
    const id = String(req.params.id || "").trim();
    if (!id || id.length > 160) {
      return res.status(400).json({ error: "Invalid payroll shift ID." });
    }
    const existing: any = db
      .prepare("SELECT id, caregiver_name, branch_id, shift_date FROM payroll_shifts WHERE id = ?")
      .get(id);
    if (!existing) {
      return res.status(404).json({ error: "Payroll shift not found." });
    }
    db.prepare("DELETE FROM payroll_shifts WHERE id = ?").run(id);
    try {
      await adminDb.collection("payroll_shifts").doc(id).delete();
    } catch {
      // client also cleans up Firestore under Super Admin rules
    }
    recordServerAuditLog({
      actor,
      action: "PAYROLL_SHIFT_DELETED",
      details: `Super Admin deleted payroll shift ${id} (${existing.caregiver_name || "Unknown"}, ${existing.shift_date || ""}).`,
      targetId: id,
      branchId: existing.branch_id,
    });
    res.json({ success: true, deletedShiftId: id });
  });

  app.post("/api/payroll/shifts/bulk-delete", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!actor.isSuper && actor.role !== "SUPERADMIN") {
      return res.status(403).json({
        error: "FORBIDDEN: Only Super Admin can bulk-delete payroll shift records.",
      });
    }
    const rawIds = Array.isArray(req.body?.shiftIds) ? req.body.shiftIds : [];
    const shiftIds = Array.from(
      new Set(
        rawIds
          .map((id: unknown) => (typeof id === "string" ? id.trim() : ""))
          .filter((id: string) => id.length > 0 && id.length <= 160)
          .slice(0, 200)
      )
    ) as string[];
    if (shiftIds.length === 0) {
      return res.status(400).json({ error: "Provide at least one valid shift ID to delete." });
    }
    const delStmt = db.prepare("DELETE FROM payroll_shifts WHERE id = ?");
    const deleteTx = db.transaction((ids: string[]) => {
      let count = 0;
      for (const sid of ids) {
        const result = delStmt.run(sid);
        count += result.changes;
      }
      return count;
    });
    const deletedCount = deleteTx(shiftIds);
    for (const sid of shiftIds) {
      try {
        await adminDb.collection("payroll_shifts").doc(sid).delete();
      } catch {
        // client also cleans up Firestore under Super Admin rules
      }
    }
    recordServerAuditLog({
      actor,
      action: "PAYROLL_SHIFTS_BULK_DELETED",
      details: `Super Admin bulk-deleted ${shiftIds.length} payroll shift record(s) (${deletedCount} removed from database).`,
      targetId: shiftIds[0],
    });
    res.json({ success: true, deletedCount: shiftIds.length, removedFromSql: deletedCount });
  });

  app.post("/api/payroll/batch", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor || (!actor.isSuper && actor.role !== "COORDINATOR" && actor.role !== "HR")) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only HR Managers, State Coordinators, or Super Admin can approve or disburse payroll runs.",
      });
    }
    const body = req.body || {};
    if (!actor.isSuper && actor.role !== "HR" && !canCoordinatorAccessJurisdiction(actor, null, body.branchId || actor.branchId)) {
      return res.status(403).json({ error: "STATE_JURISDICTION_DENIED" });
    }
    const shiftIds: string[] = Array.isArray(body.shiftIds) ? body.shiftIds : [];
    const targetStatus = body.action === "MARK_PAID" ? "PAID" : "APPROVED";
    const actorName = actor.fullName || actor.email || actor.role;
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
        const rnApproved = Boolean(
          parsed.rnApproved ||
            parsed.verificationStatus === "RN_APPROVED" ||
            parsed.verificationStatus === "VERIFIED" ||
            parsed.verificationStatus === "APPROVED"
        );
        const revenueCleared = Boolean(
          parsed.revenueCleared !== false &&
            parsed.paymentStatus !== "UNPAID" &&
            parsed.paymentStatus !== "PENDING_TRANSFER" &&
            parsed.paymentStatus !== "SCREENSHOT_ONLY"
        );
        const serviceVerified = Boolean(
          parsed.serviceVerified !== false &&
            !parsed.clockedOutOnly
        );
        const elig = checkShiftPayrollEligibility({
          verificationStatus: String(parsed.verificationStatus || ""),
          rnApproved,
          revenueCleared,
          serviceVerified,
          completionFactor: Number(parsed.completionFactor ?? 1),
          clockedOutOnly: Boolean(parsed.clockedOutOnly),
        });
        const superOverrideReason =
          actor.isSuper && typeof body.overrideReason === "string" ? body.overrideReason.trim() : "";
        if (!elig.eligible && !superOverrideReason) {
          continue;
        }
        if (!elig.eligible && superOverrideReason) {
          recordServerAuditLog({
            actor,
            action: "PAYROLL_ELIGIBILITY_OVERRIDE",
            details: `Super Admin override for shift ${sid}: ${superOverrideReason} (blocked reasons: ${elig.reasons.join("; ")})`,
            targetId: sid,
            branchId: String(parsed.branchId || body.branchId || "owerri"),
          });
        }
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

  app.post("/api/agreements", async (req, res) => {
    const body = req.body || {};
    const verifiedActor = await resolveVerifiedStaffContext(req);
    if (!verifiedActor) {
      return res.status(401).json({ error: "UNAUTHENTICATED", message: "Please sign in first." });
    }
    const actorRole = verifiedActor.isSuper ? "SUPERADMIN" : verifiedActor.role;
    if (
      actorRole !== "SUPERADMIN" &&
      actorRole !== "ADMIN" &&
      actorRole !== "COORDINATOR" &&
      actorRole !== "HR" &&
      actorRole !== "RN"
    ) {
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

  app.patch("/api/agreements/:id", async (req, res) => {
    const id = String(req.params.id || "").trim();
    const existing = db.prepare("SELECT * FROM client_agreements WHERE id = ?").get(id) as any;
    if (!existing) return res.status(404).json({ error: "Agreement not found." });
    const body = req.body || {};
    const verifiedActor = await resolveVerifiedStaffContext(req);
    if (!verifiedActor) {
      return res.status(401).json({ error: "UNAUTHENTICATED", message: "Please sign in first." });
    }
    const actorRole = verifiedActor.isSuper ? "SUPERADMIN" : verifiedActor.role;
    if (
      actorRole !== "SUPERADMIN" &&
      actorRole !== "ADMIN" &&
      actorRole !== "COORDINATOR" &&
      actorRole !== "HR"
    ) {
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
        scheduleLabel: "Live-Out Daily Companionship & Errands (~6 hrs/day)",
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
        scheduleLabel: "Monthly Standby Retainer + 2 to 4 Hr Rapid 24-Hr Live-In Care",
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

  app.post("/api/rate-card", async (req, res) => {
    const verifiedActor = await resolveVerifiedStaffContext(req);
    if (!verifiedActor) {
      return res.status(401).json({ error: "UNAUTHENTICATED", message: "Please sign in first." });
    }
    const actorRole = verifiedActor.isSuper ? "SUPERADMIN" : verifiedActor.role;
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

    if (email && String(email).includes("@")) {
      void zohoMail.sendTemplateEmail({
        templateId: "client_care_welcome",
        senderEmail: "info@visitingangels.com.ng",
        toEmail: String(email).trim().toLowerCase(),
        toName: String(full_name || "VACS Client"),
        eventType: "CLIENT_ACCOUNT_REGISTERED",
        triggeredBy: String(email).trim().toLowerCase(),
        variables: {
          full_name: String(full_name || "VACS Client"),
          staff_id: id,
          rank: "Client Care Plan",
          branch: inferVacsBranch(lga),
          portal_link: `${getAppOrigin(req)}/portal/client`,
        },
      });
    }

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

  // Seed demo accounts ONLY when explicitly opted in via non-production env vars (never hardcode passwords)
  const demoSeedEnabled = process.env.ENABLE_DEMO_SEEDS === "true" && process.env.NODE_ENV !== "production";
  const demoSeedPassword = String(process.env.DEMO_SEED_PASSWORD || "").trim();
  if (demoSeedEnabled && demoSeedPassword.length >= 8) {
    const userCountRow = db.prepare("SELECT COUNT(*) as count FROM users").get() as { count: number };
    if (userCountRow.count === 0) {
      const insertSeed = db.prepare(
        "INSERT OR IGNORE INTO users (id, email, password, role, full_name, status) VALUES (?, ?, ?, ?, ?, 'ACTIVE')"
      );
      insertSeed.run("admin-1", "princewill.iwuoha@gmail.com", demoSeedPassword, "ADMIN", "Princewill Iwuoha (Super Admin)");
      insertSeed.run("rn-1", "rn@vacs.test", demoSeedPassword, "RN", "Specialized RN");
      insertSeed.run("caregiver-1", "caregiver@vacs.test", demoSeedPassword, "CAREGIVER", "Standard Caregiver");
      insertSeed.run("client-1", "client@vacs.test", demoSeedPassword, "CLIENT", "Care Client");
    }
    const insertRole = db.prepare(
      "INSERT OR IGNORE INTO users (id, email, password, role, full_name, status) VALUES (?, ?, ?, ?, ?, 'ACTIVE')"
    );
    insertRole.run("hm-1", "hm@vacs.test", demoSeedPassword, "HM", "VACS Head of Academy");
    insertRole.run("hr-1", "hr@vacs.test", demoSeedPassword, "HR", "Adaeze Nwosu (HR & Compliance Lead)");
    insertRole.run("coordinator-1", "coordinator@vacs.test", demoSeedPassword, "ADMIN", "Nkechi Nwankwo (Imo State Coordinator)");
  }

  db.prepare(`
    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      created_at TEXT NOT NULL
    )
  `).run();

  app.post("/api/newsletter", async (req, res) => {
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "Please enter a valid email address." });
    }
    const id = `sub-${Date.now()}`;
    db.prepare(
      "INSERT OR IGNORE INTO newsletter_subscribers (id, email, created_at) VALUES (?, ?, ?)"
    ).run(id, email, new Date().toISOString());

    const origin = getAppOrigin(req);
    let emailFeedback: { status: string; logId: string | null; note: string } = {
      status: "QUEUED",
      logId: null,
      note: "Subscribed cleanly.",
    };
    try {
      const dispatch = await zohoMail.sendTemplateEmail({
        templateId: "newsletter_welcome",
        senderEmail: "info@visitingangels.com.ng",
        replyTo: "info@visitingangels.com.ng",
        toEmail: email,
        toName: "VACS Newsletter Subscriber",
        eventType: "NEWSLETTER_SUBSCRIBED",
        triggeredBy: email,
        variables: {
          email,
          portal_link: `${origin}/plans`,
        },
      });
      emailFeedback = {
        status: dispatch.status,
        logId: dispatch.logId,
        note: dispatch.feedbackSummary,
      };
    } catch {
      // Non-blocking fallback
    }

    res.json({ success: true, email, emailFeedback });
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
    ["welcome_email_sent", "INTEGER DEFAULT 0"],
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
      payload_json TEXT NOT NULL,
      super_admin_approved INTEGER DEFAULT 0,
      super_admin_approved_by TEXT,
      super_admin_approved_at_iso TEXT
    )
  `).run();

  const academyCertCols = new Set(
    (db.prepare("PRAGMA table_info(academy_certificates)").all() as any[]).map((c) => c.name)
  );
  if (!academyCertCols.has("super_admin_approved")) {
    db.prepare("ALTER TABLE academy_certificates ADD COLUMN super_admin_approved INTEGER DEFAULT 0").run();
  }
  if (!academyCertCols.has("super_admin_approved_by")) {
    db.prepare("ALTER TABLE academy_certificates ADD COLUMN super_admin_approved_by TEXT").run();
  }
  if (!academyCertCols.has("super_admin_approved_at_iso")) {
    db.prepare("ALTER TABLE academy_certificates ADD COLUMN super_admin_approved_at_iso TEXT").run();
  }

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

  db.prepare(`
    CREATE TABLE IF NOT EXISTS academy_learner_plans (
      user_id TEXT PRIMARY KEY,
      full_name TEXT,
      learner_type TEXT NOT NULL,
      learning_pace TEXT NOT NULL,
      assigned_instructor_name TEXT,
      payload_json TEXT NOT NULL,
      updated_at_iso TEXT NOT NULL
    )
  `).run();

  db.prepare(`
    CREATE TABLE IF NOT EXISTS academy_class_assignments (
      id TEXT PRIMARY KEY,
      learner_id TEXT NOT NULL,
      course_id TEXT NOT NULL,
      tier_id TEXT NOT NULL,
      module_id TEXT NOT NULL,
      status TEXT NOT NULL,
      available_date_iso TEXT NOT NULL,
      start_date_iso TEXT,
      due_date_iso TEXT,
      payload_json TEXT NOT NULL,
      updated_at_iso TEXT NOT NULL
    )
  `).run();

  db.prepare(`
    CREATE TABLE IF NOT EXISTS academy_scheduled_exams (
      id TEXT PRIMARY KEY,
      learner_id TEXT NOT NULL,
      course_id TEXT NOT NULL,
      tier_id TEXT NOT NULL,
      exam_type TEXT NOT NULL,
      exam_date TEXT NOT NULL,
      status TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      updated_at_iso TEXT NOT NULL
    )
  `).run();

  db.prepare(`
    CREATE TABLE IF NOT EXISTS academy_timeline_events (
      id TEXT PRIMARY KEY,
      learner_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      occurred_at_iso TEXT NOT NULL,
      payload_json TEXT NOT NULL
    )
  `).run();

  db.prepare(`
    CREATE TABLE IF NOT EXISTS academy_cohorts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      programme_code TEXT NOT NULL,
      status TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at_iso TEXT NOT NULL
    )
  `).run();

  db.prepare(`
    CREATE TABLE IF NOT EXISTS academy_applications (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      programme_code TEXT NOT NULL,
      status TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      submitted_at_iso TEXT NOT NULL
    )
  `).run();

  db.prepare(`
    CREATE TABLE IF NOT EXISTS academy_instructors (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      full_name TEXT NOT NULL,
      email TEXT,
      status TEXT NOT NULL,
      payload_json TEXT NOT NULL
    )
  `).run();

  db.prepare(`
    CREATE TABLE IF NOT EXISTS academy_sessions (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      programme_code TEXT NOT NULL,
      session_date TEXT NOT NULL,
      status TEXT NOT NULL,
      payload_json TEXT NOT NULL
    )
  `).run();

  db.prepare(`
    CREATE TABLE IF NOT EXISTS academy_attendance (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      student_id TEXT NOT NULL,
      status TEXT NOT NULL,
      marked_at_iso TEXT NOT NULL,
      payload_json TEXT NOT NULL
    )
  `).run();

  db.prepare(`
    CREATE TABLE IF NOT EXISTS academy_assignments (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      programme_code TEXT NOT NULL,
      due_date_iso TEXT NOT NULL,
      status TEXT NOT NULL,
      payload_json TEXT NOT NULL
    )
  `).run();

  db.prepare(`
    CREATE TABLE IF NOT EXISTS academy_submissions (
      id TEXT PRIMARY KEY,
      assignment_id TEXT NOT NULL,
      student_id TEXT NOT NULL,
      status TEXT NOT NULL,
      submitted_at_iso TEXT NOT NULL,
      payload_json TEXT NOT NULL
    )
  `).run();

  db.prepare(`
    CREATE TABLE IF NOT EXISTS academy_announcements (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      target_audience TEXT NOT NULL,
      created_at_iso TEXT NOT NULL,
      payload_json TEXT NOT NULL
    )
  `).run();

  db.prepare(`
    CREATE TABLE IF NOT EXISTS academy_messages (
      id TEXT PRIMARY KEY,
      sender_uid TEXT NOT NULL,
      recipient_uid TEXT NOT NULL,
      student_id TEXT,
      created_at_iso TEXT NOT NULL,
      payload_json TEXT NOT NULL
    )
  `).run();

  db.prepare(`
    CREATE TABLE IF NOT EXISTS academy_audit_logs (
      id TEXT PRIMARY KEY,
      actor_uid TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      action TEXT NOT NULL,
      summary TEXT NOT NULL,
      occurred_at_iso TEXT NOT NULL,
      payload_json TEXT NOT NULL
    )
  `).run();

  db.prepare(`
    CREATE TABLE IF NOT EXISTS academy_policy_settings (
      id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      updated_at_iso TEXT NOT NULL
    )
  `).run();

  // Seed initial Academy LMS records once if tables are empty
  try {
    const instrCount = (db.prepare("SELECT COUNT(*) as cnt FROM academy_instructors").get() as any)?.cnt || 0;
    if (instrCount === 0) {
      const nowIso = new Date().toISOString();
      const seedInstructors = [
        {
          id: "INST-RN-CHIDINMA",
          userId: "rn@vacs.test",
          fullName: "RN Chidinma Eze",
          email: "rn@vacs.test",
          phone: "+234 806 214 6613",
          specialty: "Non-Medical Clinical Safety, SBAR & Fall Prevention",
          rankTitle: "Supervising Registered Nurse",
          assignedCourses: ["t1-ethics-boundaries", "t2-mobility-transfers", "t4-bedbound-palliative"],
          status: "ACTIVE",
          createdAtIso: nowIso,
        },
        {
          id: "INST-HM-LEAD",
          userId: "hm@vacs.test",
          fullName: "VACS Head of Academy",
          email: "hm@vacs.test",
          phone: "+234 803 441 7200",
          specialty: "Caregiver Ethics, Documentation & Coordinator Distinction",
          rankTitle: "Head of Academy",
          assignedCourses: ["t1-dignity-privacy", "t3-dementia-support", "t4-peer-mentorship"],
          status: "ACTIVE",
          createdAtIso: nowIso,
        },
      ];
      for (const inst of seedInstructors) {
        db.prepare("INSERT OR IGNORE INTO academy_instructors (id, user_id, full_name, email, status, payload_json) VALUES (?, ?, ?, ?, ?, ?)").run(
          inst.id,
          inst.userId,
          inst.fullName,
          inst.email,
          inst.status,
          JSON.stringify(inst)
        );
      }
    }

    const cohortCount = (db.prepare("SELECT COUNT(*) as cnt FROM academy_cohorts").get() as any)?.cnt || 0;
    if (cohortCount === 0) {
      const nowIso = new Date().toISOString();
      const todayStr = nowIso.slice(0, 10);
      const seedCohorts = [
        {
          id: "COH-PCA-2026-12",
          name: "PCA Foundation Intake",
          programmeCode: "PCA",
          status: "ACTIVE",
          instructorId: "INST-HM-LEAD",
          instructorName: "VACS Head of Academy",
          startDateIso: todayStr,
          endDateIso: "2027-03-31",
          capacity: 30,
          description: "Personal Care Assistant training group (individual pacing supported).",
          createdAtIso: nowIso,
        },
        {
          id: "COH-HCA-2026-12",
          name: "HCA Supervision Group",
          programmeCode: "HCA",
          status: "ACTIVE",
          instructorId: "INST-RN-CHIDINMA",
          instructorName: "RN Supervising Instructor",
          startDateIso: todayStr,
          endDateIso: "2027-04-15",
          capacity: 25,
          description: "Home Care Assistant practical safety & home hygiene track.",
          createdAtIso: nowIso,
        },
        {
          id: "COH-SCA1-2026-12",
          name: "SCA I Senior Care Track",
          programmeCode: "SCA_I",
          status: "ACTIVE",
          instructorId: "INST-RN-CHIDINMA",
          instructorName: "RN Supervising Instructor",
          startDateIso: todayStr,
          endDateIso: "2027-04-30",
          capacity: 20,
          description: "Senior Care Assistant I dementia & non-medical practice cohort.",
          createdAtIso: nowIso,
        },
      ];
      for (const coh of seedCohorts) {
        db.prepare("INSERT OR IGNORE INTO academy_cohorts (id, name, programme_code, status, payload_json, created_at_iso) VALUES (?, ?, ?, ?, ?, ?)").run(
          coh.id,
          coh.name,
          coh.programmeCode,
          coh.status,
          JSON.stringify(coh),
          coh.createdAtIso
        );
      }
    }

    const sessionCount = (db.prepare("SELECT COUNT(*) as cnt FROM academy_sessions").get() as any)?.cnt || 0;
    if (sessionCount === 0) {
      const todayDate = new Date().toISOString().slice(0, 10);
      const tomorrowDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      const seedSessions = [
        {
          id: "SES-PCA-01",
          title: "PCA Hygiene & Personal Care Fundamentals",
          courseId: "t1-hygiene-sanitation",
          programmeCode: "PCA",
          cohortId: "COH-PCA-2026-12",
          cohortName: "PCA Foundation Intake",
          instructorId: "INST-HM-LEAD",
          instructorName: "VACS Head of Academy",
          sessionDate: todayDate,
          startTime: "1:00 PM",
          endTime: "3:00 PM",
          format: "INSTRUCTOR_LED",
          locationOrLink: "Owerri Training Hub · Room 2",
          status: "SCHEDULED",
          createdAtIso: new Date().toISOString(),
        },
        {
          id: "SES-HCA-01",
          title: "HCA Safe Mobility & Fall Prevention Lab",
          courseId: "t2-mobility-transfers",
          programmeCode: "HCA",
          cohortId: "COH-HCA-2026-12",
          cohortName: "HCA Supervision Group",
          instructorId: "INST-RN-CHIDINMA",
          instructorName: "RN Supervising Instructor",
          sessionDate: tomorrowDate,
          startTime: "9:00 AM",
          endTime: "11:00 AM",
          format: "LIVE",
          locationOrLink: "Live Clinical Demonstration Room",
          status: "SCHEDULED",
          createdAtIso: new Date().toISOString(),
        },
      ];
      for (const s of seedSessions) {
        db.prepare("INSERT OR IGNORE INTO academy_sessions (id, title, programme_code, session_date, status, payload_json) VALUES (?, ?, ?, ?, ?, ?)").run(
          s.id,
          s.title,
          s.programmeCode,
          s.sessionDate,
          s.status,
          JSON.stringify(s)
        );
      }
    }

    const assignCount = (db.prepare("SELECT COUNT(*) as cnt FROM academy_assignments").get() as any)?.cnt || 0;
    if (assignCount === 0) {
      const dueIso = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
      const seedAssigns = [
        {
          id: "ASG-PCA-01",
          title: "Daily Care Plan & Safe Feeding Checklist",
          courseId: "t1-dignity-privacy",
          programmeCode: "PCA",
          cohortId: "COH-PCA-2026-12",
          studentId: null,
          dueDateIso: dueIso,
          instructions: "Write a step-by-step morning care checklist covering client dignity, handwashing, and upright meal positioning.",
          maxScore: 100,
          status: "OPEN",
          createdBy: "VACS Head of Academy",
          createdAtIso: new Date().toISOString(),
        },
        {
          id: "ASG-HCA-01",
          title: "Home Fall Hazard Audit Report",
          courseId: "t2-mobility-transfers",
          programmeCode: "HCA",
          cohortId: "COH-HCA-2026-12",
          studentId: null,
          dueDateIso: dueIso,
          instructions: "List 5 common home fall hazards in a bedroom or bathroom and state how to fix each one safely.",
          maxScore: 100,
          status: "OPEN",
          createdBy: "RN Supervising Instructor",
          createdAtIso: new Date().toISOString(),
        },
      ];
      for (const a of seedAssigns) {
        db.prepare("INSERT OR IGNORE INTO academy_assignments (id, title, programme_code, due_date_iso, status, payload_json) VALUES (?, ?, ?, ?, ?, ?)").run(
          a.id,
          a.title,
          a.programmeCode,
          a.dueDateIso,
          a.status,
          JSON.stringify(a)
        );
      }
    }

    const annCount = (db.prepare("SELECT COUNT(*) as cnt FROM academy_announcements").get() as any)?.cnt || 0;
    if (annCount === 0) {
      const ann = {
        id: "ANN-WELCOME-01",
        title: "Welcome to VACS Academy Term Schedule",
        body: "All enrolled students and VACS staff trainees should review their individual learning plan, attend scheduled practical skills labs, and complete coursework assignments before requesting certification review.",
        targetAudience: "ALL",
        priority: "IMPORTANT",
        authorName: "Head of Academy",
        createdAtIso: new Date().toISOString(),
      };
      db.prepare("INSERT OR IGNORE INTO academy_announcements (id, title, target_audience, created_at_iso, payload_json) VALUES (?, ?, ?, ?, ?)").run(
        ann.id,
        ann.title,
        ann.targetAudience,
        ann.createdAtIso,
        JSON.stringify(ann)
      );
    }
  } catch {
    // non-fatal seed guard
  }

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

  app.post("/api/academy/exam-settings", async (req, res) => {
    const verifiedActor = await resolveVerifiedStaffContext(req);
    if (!verifiedActor) {
      return res.status(401).json({ error: "UNAUTHENTICATED", message: "Please sign in first." });
    }
    const roleHeader = verifiedActor.isSuper ? "SUPERADMIN" : verifiedActor.role;
    if (!["SUPERADMIN", "RN", "HM", "HEAD_MASTER"].includes(roleHeader)) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Super Admin, Academy Head Master, or Nurse Supervisors can change exam or study pace settings.",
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
    const hintEmail = typeof req.query.email === "string" ? req.query.email.trim().toLowerCase() : undefined;
    const existedBefore = Boolean(
      db.prepare("SELECT user_id FROM user_certifications WHERE user_id = ?").get(userId)
    );
    const cert = getOrCreateCertRecord(userId, hintName, hintRank, hintUserType);

    if (!existedBefore) {
      const sentRow = db
        .prepare("SELECT welcome_email_sent FROM user_certifications WHERE user_id = ?")
        .get(userId) as { welcome_email_sent?: number } | undefined;
      if (Number(sentRow?.welcome_email_sent || 0) === 0) {
        const resolved = resolveUserContact(userId);
        const targetEmail = hintEmail || resolved.email;
        if (targetEmail && targetEmail.includes("@")) {
          db.prepare("UPDATE user_certifications SET welcome_email_sent = 1 WHERE user_id = ?").run(userId);
          void zohoMail.sendTemplateEmail({
            templateId: "academy_admission",
            senderEmail: "academy@visitingangels.com.ng",
            toEmail: targetEmail,
            toName: hintName || resolved.fullName || cert.caregiverName,
            eventType: cert.userType === "PUBLIC" ? "ACADEMY_PUBLIC_SIGNUP" : "ACADEMY_STAFF_SIGNUP",
            triggeredBy: "SYSTEM_ACADEMY",
            variables: {
              full_name: hintName || resolved.fullName || cert.caregiverName || "Student",
              rank: cert.userType === "PUBLIC" ? "Public Paid Student Track" : `Internal Free Staff Track (${cert.currentRank})`,
              branch: resolved.branch || "Owerri",
              staff_id: userId,
              portal_link: `${getAppOrigin(req)}${cert.userType === "PUBLIC" ? "/portal/student" : "/dashboard/academy"}`,
            },
          });
        }
      }
    }

    const nowMs = Date.now();
    const settings = getExamSettings();
    syncExpressWindowPenaltyIfNeeded(cert, nowMs);

    const planRow = db
      .prepare("SELECT payload_json FROM academy_learner_plans WHERE user_id = ?")
      .get(userId) as { payload_json: string } | undefined;
    const learnerPlan = planRow?.payload_json
      ? (JSON.parse(planRow.payload_json) as LearnerIndividualPlanProfile)
      : null;
    if (learnerPlan) {
      cert.learningPace = learnerPlan.learningPace;
      cert.customDaysPerModule = learnerPlan.customDaysPerModule ?? null;
      cert.trainingStartDate = getTrainingStartDate(learnerPlan);
      cert.targetCompletionDate = getTargetCompletionDate(learnerPlan);
      cert.assignedInstructorName = learnerPlan.assignedInstructorName;
    }

    const effectivePace = resolveEffectiveLearnerPacing(cert);

    const assignedRows = db
      .prepare("SELECT payload_json FROM academy_class_assignments WHERE learner_id = ?")
      .all(userId) as { payload_json: string }[];
    const assignedWindows: Record<
      string,
      {
        availableDateIso?: string | null;
        startDateIso?: string | null;
        dueDateIso?: string | null;
        status?: string | null;
      }
    > = {};
    for (const r of assignedRows) {
      try {
        const a = JSON.parse(r.payload_json) as IndividualClassAssignment;
        if (a.status !== "CANCELLED") {
          assignedWindows[a.moduleId] = {
            availableDateIso: a.availableDateIso,
            startDateIso: a.startDateIso,
            dueDateIso: a.dueDateIso,
            status: a.status,
          };
        }
      } catch {
        // ignore invalid row
      }
    }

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
        assignedClassWindows: assignedWindows,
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
        individualPace: effectivePace.individualPace,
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

  // Allow learner or supervisor to update personal chapter-based Study Pace
  // Default: ONE_CHAPTER_DAY (1 chapter/day), FAST: FIVE_CHAPTERS_DAY (5 chapters/day), UNLIMITED: UNLIMITED_PACE
  app.post("/api/academy/study-pace/:userId", (req, res) => {
    const userId = String(req.params.userId || "").trim().slice(0, 128);
    const requestedPace = String(req.body?.studyPace || "").toUpperCase();
    const allowedPaces = [
      "ONE_CHAPTER_DAY",
      "FIVE_CHAPTERS_DAY",
      "UNLIMITED_PACE",
      "STANDARD_FOUR_MONTH",
      "EXPRESS_TWO_DAY",
    ];
    if (!userId || !allowedPaces.includes(requestedPace)) {
      return res.status(400).json({
        error: "INVALID_STUDY_PACE",
        message: "Choose 1 Chapter / Day (Default), 5 Chapters / Day (Fast Pace), or Unlimited Pace.",
      });
    }

    const normalized: LearnerStudyPace =
      requestedPace === "UNLIMITED_PACE"
        ? "UNLIMITED_PACE"
        : requestedPace === "FIVE_CHAPTERS_DAY" || requestedPace === "EXPRESS_TWO_DAY"
        ? "FIVE_CHAPTERS_DAY"
        : "ONE_CHAPTER_DAY";

    const cert = getOrCreateCertRecord(userId);
    cert.studyPace = normalized;
    cert.learningPace =
      normalized === "UNLIMITED_PACE"
        ? "UNLIMITED"
        : normalized === "FIVE_CHAPTERS_DAY"
        ? "FAST_TRACK"
        : "STANDARD";
    saveCertRecord(cert);

    res.json({
      success: true,
      studyPace: cert.studyPace,
      certification: cert,
      message:
        normalized === "UNLIMITED_PACE"
          ? "Unlimited Pace active: study as many chapters per day as you like."
          : normalized === "FIVE_CHAPTERS_DAY"
          ? "Fast Pace active: up to 5 new chapters unlock each day."
          : "Default Daily Pace active: 1 new chapter unlocks each day.",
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

    if (cert.userType === "STAFF" && paymentType !== "PENALTY") {
      return res.json({
        success: true,
        alreadyPaid: true,
        message: "Internal VACS staff carry a ₦0 tuition waiver across all 4 Academy levels.",
        certification: cert,
      });
    }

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
      const incomingRef = String(req.body?.referralCode || req.body?.referralHandle || "").trim();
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
    const planRow = db
      .prepare("SELECT payload_json FROM academy_learner_plans WHERE user_id = ?")
      .get(userId) as { payload_json: string } | undefined;
    if (planRow?.payload_json) {
      try {
        const lp = JSON.parse(planRow.payload_json) as LearnerIndividualPlanProfile;
        cert.learningPace = lp.learningPace;
        cert.customDaysPerModule = lp.customDaysPerModule ?? null;
      } catch {}
    }
    const effectivePace = resolveEffectiveLearnerPacing(cert);
    const nowMs = Date.now();
    const tierEval = getTierAccessEvaluation(tierId, cert, nowMs);
    if (!tierEval.tuitionPaid) {
      return res.status(403).json({
        error: "TUITION_UNPAID",
        message: "You haven't paid this tuition fee to access this class.",
      });
    }
    const assignedWindows: Record<string, { availableDateIso?: string | null; status?: string | null }> = {};
    const assignedRows = db
      .prepare("SELECT payload_json FROM academy_class_assignments WHERE learner_id = ?")
      .all(userId) as { payload_json: string }[];
    for (const r of assignedRows) {
      try {
        const a = JSON.parse(r.payload_json) as IndividualClassAssignment;
        if (a.status !== "CANCELLED") assignedWindows[a.moduleId] = a;
      } catch {}
    }
    const subjectsEval = evaluateTierSubjects(tierId, cert, {
      pacingMode: effectivePace.pacingMode,
      daysPerSubject: effectivePace.daysPerSubject,
      nowMs,
      assignedClassWindows: assignedWindows,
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
      chapterReadTimestamps: {},
      practicePassed: false,
      startedAtIso: new Date(nowMs).toISOString(),
    };
    const alreadyRead = (curr.chaptersRead || []).includes(chapterId);
    const watDateKey = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Lagos",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(nowMs));
    const readTodayList = Array.isArray(cert.dailyChapterReads?.[watDateKey])
      ? cert.dailyChapterReads![watDateKey]
      : [];
    const dailyCount = new Set(readTodayList).size;
    const cap = effectivePace.chaptersPerDay;

    if (!alreadyRead && cap !== null && dailyCount >= cap) {
      return res.status(429).json({
        error: "DAILY_CHAPTER_LIMIT_REACHED",
        chaptersPerDay: cap,
        chaptersReadToday: dailyCount,
        message: `Daily pace limit reached (${dailyCount} of ${cap} chapter${
          cap === 1 ? "" : "s"
        } read today under ${effectivePace.paceLabel}). Come back tomorrow or switch your pace to 5 Chapters / Day or Unlimited Pace.`,
      });
    }

    const nowIso = new Date(nowMs).toISOString();
    const nextChapters = Array.from(new Set([...(curr.chaptersRead || []), chapterId]));
    cert.subjectProgress = {
      ...(cert.subjectProgress || {}),
      [courseId]: {
        ...curr,
        startedAtIso: curr.startedAtIso || nowIso,
        chaptersRead: nextChapters,
        chapterReadTimestamps: {
          ...(curr.chapterReadTimestamps || {}),
          ...(!alreadyRead ? { [chapterId]: nowIso } : {}),
        },
      },
    };
    if (!alreadyRead) {
      cert.dailyChapterReads = {
        ...(cert.dailyChapterReads || {}),
        [watDateKey]: Array.from(new Set([...readTodayList, `${courseId}:${chapterId}`])),
      };
    }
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
    const nowMs = Date.now();
    syncExpressWindowPenaltyIfNeeded(cert, nowMs);
    const planRow = db
      .prepare("SELECT payload_json FROM academy_learner_plans WHERE user_id = ?")
      .get(userId) as { payload_json: string } | undefined;
    if (planRow?.payload_json) {
      try {
        const lp = JSON.parse(planRow.payload_json) as LearnerIndividualPlanProfile;
        cert.learningPace = lp.learningPace;
        cert.customDaysPerModule = lp.customDaysPerModule ?? null;
      } catch {}
    }
    const effectivePace = resolveEffectiveLearnerPacing(cert);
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
    const assignedWindows: Record<string, { availableDateIso?: string | null; status?: string | null }> = {};
    const assignedRows = db
      .prepare("SELECT payload_json FROM academy_class_assignments WHERE learner_id = ?")
      .all(userId) as { payload_json: string }[];
    for (const r of assignedRows) {
      try {
        const a = JSON.parse(r.payload_json) as IndividualClassAssignment;
        if (a.status !== "CANCELLED") assignedWindows[a.moduleId] = a;
      } catch {}
    }
    const subjectsEval = evaluateTierSubjects(libraryUnit.tierId, cert, {
      pacingMode: effectivePace.pacingMode,
      daysPerSubject: effectivePace.daysPerSubject,
      nowMs,
      assignedClassWindows: assignedWindows,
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

  app.post("/api/academy/module-complete/:userId", async (req, res) => {
    const userId = String(req.params.userId || "").trim().slice(0, 128);
    const courseId = String(req.body?.courseId || "").trim();
    const verifiedActor = await resolveVerifiedStaffContext(req);
    const roleHeader = verifiedActor ? (verifiedActor.isSuper ? "SUPERADMIN" : verifiedActor.role) : "";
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

  app.post("/api/academy/tier-exam/submit/:userId", async (req, res) => {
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
    const verifiedActor = await resolveVerifiedStaffContext(req);
    const roleHeader = verifiedActor ? (verifiedActor.isSuper ? "SUPERADMIN" : verifiedActor.role) : "";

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
    const individualExams = listLearnerExams(userId).filter(
      (ex) =>
        ex.tierId === tierId &&
        ex.eligibilityVerified &&
        ex.attemptsUsed < ex.attemptsAllowed &&
        ["OPEN", "SCHEDULED", "RESCHEDULED"].includes(ex.status)
    );
    const hasActiveIndividualExam = individualExams.some((ex) => {
      const openMs = Date.parse(ex.openingTimeIso);
      const closeMs = Date.parse(ex.closingTimeIso);
      return (Number.isNaN(openMs) || nowMs >= openMs) && (Number.isNaN(closeMs) || nowMs <= closeMs);
    });
    if (!examSettings.examOpen && !hasActiveIndividualExam && roleHeader !== "SUPERADMIN" && roleHeader !== "RN") {
      return res.status(423).json({
        error: "EXAM_CLOSED",
        message: examSettings.windowNote || "This examination is not open on your personal schedule right now.",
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

      // Flag quiz-passed-after-video for analytics on lessons the learner started in this level
      try {
        db.prepare(`
          UPDATE academy_video_progress
          SET quiz_passed_after_video = 1, updated_at_iso = ?
          WHERE user_id = ?
            AND started_at_iso IS NOT NULL
            AND course_id IN (SELECT course_id FROM academy_video_assets WHERE level = ?)
        `).run(attemptedAtIso, userId, tierDef.tierNumber);
      } catch {
        // non-blocking if video table not yet queried
      }

      // Mint verifiable certificate ID VACS-[TIER]-[YEAR]-[HEX] (download locked until Super Admin release)
      const certId = mintedCertificate?.certId || mintCertificateId(tierDef.tierCode);
      const isAlreadyReleased = Boolean((mintedCertificate as any)?.superAdminApproved);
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
        ...(isAlreadyReleased
          ? {
              superAdminApproved: true,
              superAdminApprovedBy: (mintedCertificate as any)?.superAdminApprovedBy,
              superAdminApprovedAtIso: (mintedCertificate as any)?.superAdminApprovedAtIso,
            }
          : { superAdminApproved: false }),
      } as any;
      cert.certificates = {
        ...(cert.certificates || {}),
        [tierId]: mintedCertificate,
      };
      db.prepare(`
        INSERT OR REPLACE INTO academy_certificates (
          cert_id, user_id, tier_id, level_number, tier_code, learner_name, user_type, score_pct, issued_at_iso, issued_at_wat, payload_json, super_admin_approved
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
        JSON.stringify(mintedCertificate),
        isAlreadyReleased ? 1 : 0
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

    try {
      const learner = resolveUserContact(userId);
      if (learner.email) {
        const outcome = passed ? `PASSED (${scorePct}%)` : `NOT YET PASSED (${scorePct}%)`;
        const statusNote = passed
          ? `Certificate ID issued: ${mintedCertificate?.certId}. Next curriculum tier is now unlocked.`
          : `Score ${scorePct}% was below the ${tierDef.passMarkPct}% pass mark. You may review prep lessons and clear the retake fee on your School Fees tab.`;
        void zohoMail.sendTemplateEmail({
          templateId: "academy_exam_result",
          senderEmail: "academy@visitingangels.com.ng",
          toEmail: learner.email,
          toName: learner.fullName || cert.caregiverName,
          eventType: passed ? "ACADEMY_EXAM_PASSED" : "ACADEMY_EXAM_FAILED",
          triggeredBy: "SYSTEM_ACADEMY",
          variables: {
            full_name: learner.fullName || cert.caregiverName || "Student",
            course_level: tierDef.title,
            exam_outcome: outcome,
            status_note: statusNote,
            portal_link: `${getAppOrigin(req)}${cert.userType === "PUBLIC" ? "/portal/student" : "/dashboard/academy"}`,
          },
        });
      }
    } catch {
      // Non-blocking
    }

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
    const payload = JSON.parse(row.payload_json) as any;
    const idInfo = resolveCertificateUniqueId(String(row.user_id), String(row.user_type));
    const isHmApproved = Boolean(payload.hmApproved);
    const isSuperApproved = Number(row.super_admin_approved || 0) === 1 || Boolean(payload.superAdminApproved);
    const rnApproved = Boolean(payload.rnApproved);
    const coordinatorApproved = Boolean(payload.coordinatorOrAdminApproved);
    res.json({
      found: true,
      certificate: {
        ...payload,
        certId: row.cert_id,
        userId: row.user_id,
        uniqueId: payload.uniqueId || payload.staffId || idInfo.uniqueId,
        staffId: payload.staffId || payload.uniqueId || idInfo.uniqueId,
        idLabel: payload.idLabel || idInfo.idLabel,
        rnApproved,
        rnApprovedTitle: payload.rnApprovedTitle || "RN Supervisor",
        coordinatorOrAdminApproved: coordinatorApproved,
        approvedByTitle: payload.approvedByTitle || "Coordinator",
        hmApproved: isHmApproved,
        superAdminApproved: isSuperApproved,
        superAdminApprovedBy: row.super_admin_approved_by || payload.superAdminApprovedBy || null,
        superAdminApprovedAtIso: row.super_admin_approved_at_iso || payload.superAdminApprovedAtIso || null,
        validatedReady: rnApproved && coordinatorApproved && (isHmApproved || isSuperApproved) && !payload.revoked,
      },
    });
  });

  app.get("/api/academy/certifications", async (_req, res) => {
    await syncFirestoreAcademyToSqlite();
    const rows = db
      .prepare("SELECT * FROM user_certifications ORDER BY updated_at_iso DESC")
      .all() as any[];
    const userRows = db
      .prepare("SELECT id, email, role FROM users")
      .all() as any[];
    const userById = new Map<string, any>();
    for (const u of userRows) {
      if (u?.id) userById.set(String(u.id), u);
    }
    const nowMs = Date.now();
    const records = rows
      .filter((r) => {
        const u = userById.get(String(r.user_id));
        const emailLower = String(u?.email || "").toLowerCase().trim();
        return r.user_id !== "admin-1" && emailLower !== "princewill.iwuoha@gmail.com";
      })
      .map((r) => {
        const cert = mapCertRow(r);
        const u = userById.get(cert.userId);
        return {
          certification: cert,
          email: u?.email || null,
          staffRole: u?.role ? String(u.role).toUpperCase() : cert.userType === "STAFF" ? "STAFF" : "ACADEMY_STUDENT",
          tierStatuses: ACADEMY_TIERS.map((t) => ({
            tierId: t.tierId,
            title: t.title,
            ...getTierAccessEvaluation(t.tierId, cert, nowMs),
          })),
        };
      });
    res.json({ records });
  });

  app.post("/api/academy/certifications/promote", async (req, res) => {
    const verifiedActor = await resolveVerifiedStaffContext(req);
    if (!verifiedActor) {
      return res.status(401).json({ error: "UNAUTHENTICATED", message: "Please sign in first." });
    }
    const roleHeader = verifiedActor.isSuper ? "SUPERADMIN" : verifiedActor.role;
    if (!["RN", "SUPERADMIN", "HM", "HEAD_MASTER"].includes(roleHeader)) {
      return res.status(403).json({
        error: "ROLE_FORBIDDEN",
        message: "Only RN Supervisor, Academy Head Master, or Super Admin can manage caregiver Academy actions.",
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
      if (!["SUPERADMIN", "RN", "HM", "HEAD_MASTER"].includes(roleHeader)) {
        return res.status(403).json({
          error: "FORBIDDEN",
          message: "Only Super Admin, Head Master, or RN Supervisor can unlock the next weekly subject early.",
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
      if (!["SUPERADMIN", "RN", "HM", "HEAD_MASTER"].includes(roleHeader)) {
        return res.status(403).json({
          error: "FORBIDDEN",
          message: "Only Super Admin, Head Master, or RN Supervisor can waive penalty fees.",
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

    if (action === "APPROVE_TIER_3" || action === "APPROVE_TIER_4" || action === "RN_SIGNOFF_TIER_4") {
      if (action === "APPROVE_TIER_3") {
        if (!passedSet.has("TIER_1") || !passedSet.has("TIER_2")) {
          return res.status(400).json({
            error: "PREREQUISITES_NOT_MET",
            message: "Learner must pass Level 1 and Level 2 before SCA I promotion sign-off.",
          });
        }
        cert.tier3PromotionApproved = true;
        if (!cert.unlockedTiers.includes("TIER_3")) cert.unlockedTiers.push("TIER_3");
      } else if (action === "APPROVE_TIER_4") {
        if (!passedSet.has("TIER_3")) {
          return res.status(400).json({
            error: "PREREQUISITES_NOT_MET",
            message: "Learner must pass Level 3 (SCA I) before SCA II promotion approval.",
          });
        }
        cert.tier4PromotionApproved = true;
        if (!cert.unlockedTiers.includes("TIER_4")) cert.unlockedTiers.push("TIER_4");
      } else if (action === "RN_SIGNOFF_TIER_4") {
        if (roleHeader !== "RN" && roleHeader !== "SUPERADMIN") {
          return res.status(403).json({
            error: "RN_OR_SUPERADMIN_REQUIRED",
            message: "Only an RN Supervisor or Super Admin can grant final clinical RN sign-off.",
          });
        }
        cert.rnSignOffTier4 = true;
        cert.tier4PromotionApproved = true;
        if (!cert.unlockedTiers.includes("TIER_4")) cert.unlockedTiers.push("TIER_4");
      }

      cert.promotionApprovedBy = actorLabel;
      cert.promotionApprovedAtIso = nowIso;
      saveCertRecord(cert);

      if (roleHeader === "SUPERADMIN") {
        const learner = resolveUserContact(String(userId));
        if (learner.email) {
          void zohoMail.sendTemplateEmail({
            templateId: "certificate_approved",
            senderEmail: "academy@visitingangels.com.ng",
            toEmail: learner.email,
            toName: learner.fullName || cert.caregiverName,
            eventType: "ACADEMY_CERTIFICATE_APPROVED",
            triggeredBy: actorLabel,
            variables: {
              full_name: learner.fullName || cert.caregiverName || "Caregiver",
              rank: action === "APPROVE_TIER_3" ? "Senior Care Assistant I (SCA I)" : "Senior Care Assistant II (SCA II)",
              staff_id: String(userId),
              branch: learner.branch || "Owerri",
              portal_link: `${getAppOrigin(req)}${cert.userType === "PUBLIC" ? "/portal/student" : "/dashboard/academy"}`,
            },
          });
        }
      }

      return res.json({
        success: true,
        certification: cert,
        message:
          action === "APPROVE_TIER_3"
            ? `Level 3 (SCA I) field clearance approved for ${cert.caregiverName || cert.userId}.`
            : action === "APPROVE_TIER_4"
            ? `Level 4 (SCA II) field clearance approved for ${cert.caregiverName || cert.userId}.`
            : `RN Final Sign-Off granted for ${cert.caregiverName || cert.userId} (SCA II).`,
      });
    }

    return res.status(400).json({ error: "Unsupported promotion action." });
  });

  const NURSE_EUNICE_SYSTEM_INSTRUCTION = `You are Nurse Eunice, Supervising Registered Nurse for Visiting Angels Caregivers Solutions (VACS) in New Owerri, Nigeria.

Speak like a warm, real Nigerian supervising nurse on the phone with a caregiver. Use short, everyday sentences (under 15 words when possible). Never sound robotic or use textbook AI phrases. Never use em dashes.

Core Care & Safety Rules to Check:
1. Starting & Ending Steps: 20-second handwash, respectful greeting, privacy curtains, call bell within reach, lowest bed height, and written shift log.
2. Care Boundaries: VACS caregivers are non-medical aides. They NEVER give prescription medicine, adjust oxygen dials, or diagnose illness. They observe, keep the client safe, record numbers, and call the nurse.
3. Normal vs Urgent Vital Signs:
   - Heart Rate: 60-100 bpm (Call nurse if < 50 or > 110 or uneven).
   - Breathing Rate: 12-20/min (Urgent if <= 8, < 12, > 24, or >= 30).
   - Blood Pressure: 100-129 / 60-80 mmHg (Call nurse if < 90/60 or >= 180/110).
   - Oxygen (SpO2): 95-100% (Urgent if < 90%; sit client upright right away).
   - Temperature: 36.5-37.3 C (Call nurse if >= 38.0 C or < 35.0 C).
4. Phone Call Order (SBAR): State the client's name and the worst reading in the very first sentence. Share brief history, full readings (including inner eyelids/nailbeds check), and ask clearly for nurse review or 112 dispatch.

Feedback Style:
Keep notes practical, warm, and easy to read. Praise good work with "Well done, Angel." Guide missed safety steps kindly and directly.`;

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
        message: "Nurse Eunice call feedback is temporarily unavailable right now.",
      });
    }

    const { scenario, caregiverReport, safetyChecksCompleted } = req.body || {};
    if (!scenario || !String(caregiverReport || "").trim()) {
      return res.status(400).json({
        error: "INVALID_SUBMISSION",
        message: "Pick a call practice case and enter your SBAR report before sending.",
      });
    }

    try {
      const prompt = `Review this VACS caregiver's practice phone report to Nurse Eunice.

CASE DETAILS:
- Client: ${scenario.clientName} (${scenario.clientLocation})
- Situation: ${scenario.clinicalContext}
- Readings: HR ${scenario.baselineVitals?.heartRate} bpm, Breathing ${scenario.baselineVitals?.respiratoryRate}/min, BP ${scenario.baselineVitals?.systolicBp}/${scenario.baselineVitals?.diastolicBp} mmHg, SpO2 ${scenario.baselineVitals?.oxygenSaturation}%, Temp ${scenario.baselineVitals?.temperatureCelsius} C
- Warning Signs: ${(scenario.presentingSymptoms || []).join("; ")}
- Expected Care Steps: ${(scenario.expectedCaregiverActions || []).join("; ")}
- Safety Steps Checked First: ${(safetyChecksCompleted || []).join(", ") || "None checked"}

CAREGIVER'S PHONE REPORT:
"${String(caregiverReport).trim()}"

Return JSON grading whether they gave the urgent vital sign right away, kept the client positioned safely, respected non-medical boundaries, and score 0-100. Write short, plain sentences in everyday language without em dashes.`;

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
        message: err?.message || "Could not reach Nurse Eunice right now. Please try again.",
      });
    }
  });

  app.post("/api/academy/evaluate-shift-log", async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: "GEMINI_NOT_CONFIGURED",
        message: "Shift note review is temporarily unavailable right now.",
      });
    }

    const { scenarioTitle, scenarioPrompt, logEntry } = req.body || {};
    if (!logEntry || !String(logEntry.narrative || "").trim()) {
      return res.status(400).json({
        error: "INVALID_SHIFT_LOG",
        message: "Write your shift note before submitting.",
      });
    }

    try {
      const prompt = `Review this VACS caregiver's practice Shift Note for the family and Supervising Nurse.

CASE BRIEF (${scenarioTitle || "Home Care Shift"}):
${scenarioPrompt || ""}

CAREGIVER SHIFT NOTE:
- Vitals: BP ${logEntry.bp || "Not logged"}, HR ${logEntry.hr || "Not logged"}, RR ${logEntry.rr || "Not logged"}, SpO2 ${logEntry.spo2 || "Not logged"}, Temp ${logEntry.temp || "Not logged"}
- Meal Eaten: ${logEntry.mealPercent || "Not stated"}%
- Water/Fluids: ${logEntry.fluidMl || "Not stated"} mL
- Shift Note: "${String(logEntry.narrative || "").trim()}"

Check strictly on:
1. Clear numbers and facts (exact meal %, mL drinks, real facts instead of vague words like "ate well").
2. Correct vital sign numbers and flagging warning signs for Nurse Eunice.
3. Care boundaries (no diagnosing or giving unauthorized treatment).

Write short, warm, plain-English feedback and a sample revised note without em dashes.`;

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
        message: "Nurse Eunice tips are temporarily unavailable right now.",
      });
    }

    const { questionText, chosenOption, correctOption, rationale } = req.body || {};
    if (!questionText) {
      return res.status(400).json({ error: "questionText is required." });
    }

    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `A student missed this home care safety question:
Question: ${questionText}
Student picked: ${chosenOption || "No answer"}
Right answer: ${correctOption}
Key reason: ${rationale}

As Nurse Eunice in Owerri, explain in 2 simple everyday sentences why that choice could put a client at risk, and what to do instead. Keep sentences short and never use em dashes.`,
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
  // INDIVIDUAL LEARNING PLANS, CLASS ASSIGNMENTS, EXAMS & TRACKER APIS
  // =========================================================================
  const isAcademySupervisorActor = (actor: VerifiedActorContext | null): boolean => {
    if (!actor) return false;
    return (
      actor.isSuper ||
      ["SUPERADMIN", "HM", "HEAD_MASTER", "RN", "INSTRUCTOR", "ACADEMY_INSTRUCTOR"].includes(actor.role)
    );
  };

  const isHeadOfAcademyActor = (actor: VerifiedActorContext | null): boolean => {
    if (!actor) return false;
    return actor.isSuper || ["SUPERADMIN", "HM", "HEAD_MASTER"].includes(actor.role);
  };

  const resolveAcademyActor = async (req: any): Promise<{
    verified: boolean;
    actor: VerifiedActorContext | null;
    isSupervisor: boolean;
  }> => {
    const actor = await resolveVerifiedStaffContext(req);
    if (actor) {
      return {
        verified: true,
        actor,
        isSupervisor: isAcademySupervisorActor(actor),
      };
    }
    return { verified: false, actor: null, isSupervisor: false };
  };

  const getOrCreateIndividualPlan = (
    userId: string,
    cert?: UserCertificationRecord | null
  ): LearnerIndividualPlanProfile => {
    const row = db
      .prepare("SELECT payload_json FROM academy_learner_plans WHERE user_id = ?")
      .get(userId) as { payload_json: string } | undefined;
    const sqlUser = db
      .prepare("SELECT full_name, email, role, created_at FROM users WHERE id = ? LIMIT 1")
      .get(userId) as { full_name?: string; email?: string; role?: string; created_at?: string } | undefined;

    if (row?.payload_json) {
      try {
        const parsed = JSON.parse(row.payload_json) as LearnerIndividualPlanProfile;
        if (cert?.caregiverName && (!parsed.fullName || parsed.fullName === userId)) {
          parsed.fullName = cert.caregiverName;
        }
        if (sqlUser?.email && !parsed.email) {
          parsed.email = sqlUser.email;
        }
        return parsed;
      } catch {
        // recreate if corrupt
      }
    }

    const learnerType: AcademyUserType =
      cert?.userType ||
      (String(sqlUser?.role || "").toUpperCase() === "CAREGIVER" ||
      String(sqlUser?.role || "").toUpperCase() === "STAFF" ||
      userId.startsWith("caregiver-")
        ? "STAFF"
        : "PUBLIC");

    const plan = createDefaultIndividualPlan({
      userId,
      fullName: cert?.caregiverName || sqlUser?.full_name || userId,
      email: sqlUser?.email || null,
      learnerType,
      legacyStudyPace: cert?.studyPace || null,
    });
    saveIndividualPlan(plan);
    return plan;
  };

  const saveIndividualPlan = (plan: LearnerIndividualPlanProfile) => {
    const nowIso = new Date().toISOString();
    plan.updatedAtIso = nowIso;
    db.prepare(`
      INSERT OR REPLACE INTO academy_learner_plans (
        user_id, full_name, learner_type, learning_pace, assigned_instructor_name, payload_json, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      plan.userId,
      plan.fullName || plan.userId,
      plan.learnerType,
      plan.learningPace,
      plan.assignedInstructorName || null,
      JSON.stringify(plan),
      nowIso
    );

    const certRow = db
      .prepare("SELECT * FROM user_certifications WHERE user_id = ?")
      .get(plan.userId) as any;
    if (certRow) {
      const cert = mapCertRow(certRow);
      cert.learningPace = plan.learningPace;
      cert.customDaysPerModule = plan.customDaysPerModule ?? null;
      cert.trainingStartDate = getTrainingStartDate(plan);
      cert.targetCompletionDate = getTargetCompletionDate(plan);
      cert.assignedInstructorName = plan.assignedInstructorName;
      cert.studyPace =
        plan.learningPace === "FAST_TRACK" ? "EXPRESS_TWO_DAY" : "STANDARD_FOUR_MONTH";
      saveCertRecord(cert);
    }

    void adminDb
      .collection("academy_learner_plans")
      .doc(plan.userId)
      .set(plan, { merge: true })
      .catch(() => {});
  };

  const recordTimelineEvent = (event: Omit<AcademyTimelineEvent, "id">) => {
    const id = `EVT-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    const fullEvent: AcademyTimelineEvent = { id, ...event };
    db.prepare(`
      INSERT INTO academy_timeline_events (
        id, learner_id, event_type, occurred_at_iso, payload_json
      ) VALUES (?, ?, ?, ?, ?)
    `).run(
      id,
      fullEvent.learnerId,
      fullEvent.eventType,
      fullEvent.occurredAtIso,
      JSON.stringify(fullEvent)
    );
    void adminDb
      .collection("academy_timeline_events")
      .doc(id)
      .set(fullEvent)
      .catch(() => {});
    return fullEvent;
  };

  const notifyAcademyUser = (params: {
    userId: string;
    title: string;
    message: string;
    category: string;
  }) => {
    const nowIso = new Date().toISOString();
    void adminDb
      .collection("notifications")
      .add({
        userId: params.userId,
        title: params.title.slice(0, 190),
        message: params.message.slice(0, 1900),
        category: params.category,
        read: false,
        createdAt: nowIso,
      })
      .catch(() => {});
  };

  let lastAcademyFirestoreSyncMs = 0;
  let academyFirestoreSyncPromise: Promise<void> | null = null;
  let adminFirestoreSyncDisabledUntilMs = 0;

  const syncFirestoreAcademyToSqlite = async (force = false): Promise<void> => {
    const nowMs = Date.now();
    if (!force && nowMs < adminFirestoreSyncDisabledUntilMs) return;
    if (!force && nowMs - lastAcademyFirestoreSyncMs < 12000) return;
    if (academyFirestoreSyncPromise) return academyFirestoreSyncPromise;

    academyFirestoreSyncPromise = (async () => {
      const nowIso = new Date().toISOString();
      // Preflight single probe so Starter Tier (without Admin IAM) skips 14 redundant gRPC retries
      try {
        await adminDb.collection("users").limit(1).get();
      } catch {
        adminFirestoreSyncDisabledUntilMs = Date.now() + 5 * 60 * 1000;
        lastAcademyFirestoreSyncMs = Date.now();
        return;
      }

      // 1. Sync users (students + staff) from Firestore into SQLite users, certs, plans, and instructors
      try {
        const usersSnap = await adminDb.collection("users").get();
        for (const d of usersSnap.docs) {
          const data = d.data() as any;
          const uid = String(d.id || data?.uid || "").trim();
          const email = String(data?.email || "").trim().toLowerCase();
          if (!uid) continue;
          const role = String(data?.role || "CAREGIVER").trim().toUpperCase();
          const fullName = String(data?.fullName || data?.full_name || email || uid).trim();
          const phone = String(data?.phone || "").trim();
          const address = String(data?.address || "").trim();
          const tier = String(data?.tier || data?.requestedRank || data?.rank || "").trim();
          const status = String(data?.status || "ACTIVE").trim();
          const accountStatus = String(data?.accountStatus || "ACTIVE").trim();
          const branchId = String(data?.branchId || "owerri").trim().toLowerCase();
          const assignedState = String(data?.assignedState || "Imo State").trim();
          const createdAt = String(data?.createdAt || nowIso);

          const existingByIdOrEmail = email
            ? (db.prepare("SELECT id FROM users WHERE id = ? OR lower(email) = ? LIMIT 1").get(uid, email) as any)
            : (db.prepare("SELECT id FROM users WHERE id = ? LIMIT 1").get(uid) as any);

          if (existingByIdOrEmail?.id) {
            db.prepare(`
              UPDATE users
              SET role = ?, full_name = ?, phone = COALESCE(NULLIF(?, ''), phone),
                  address = COALESCE(NULLIF(?, ''), address),
                  tier = COALESCE(NULLIF(?, ''), tier),
                  status = ?, account_status = ?, branch_id = ?, assigned_state = ?
              WHERE id = ?
            `).run(role, fullName, phone, address, tier, status, accountStatus, branchId, assignedState, existingByIdOrEmail.id);
          } else {
            db.prepare(`
              INSERT OR IGNORE INTO users (
                id, email, password, role, full_name, phone, address, tier, status, account_status, branch_id, assigned_state, created_at
              ) VALUES (?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(uid, email || null, role, fullName, phone, address, tier, status, accountStatus, branchId, assignedState, createdAt);
          }

          const effectiveUserId = String(existingByIdOrEmail?.id || uid);

          if (["RN", "HM", "HEAD_MASTER", "INSTRUCTOR", "ACADEMY_INSTRUCTOR"].includes(role)) {
            const existingInstr = email
              ? (db.prepare("SELECT id FROM academy_instructors WHERE user_id = ? OR lower(email) = ? LIMIT 1").get(effectiveUserId, email) as any)
              : (db.prepare("SELECT id FROM academy_instructors WHERE user_id = ? LIMIT 1").get(effectiveUserId) as any);
            if (!existingInstr) {
              const instId = `INST-${effectiveUserId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48)}`;
              const instObj = {
                id: instId,
                userId: effectiveUserId,
                fullName,
                email,
                phone,
                specialty: role === "RN" ? "Clinical Care Supervision & Safety" : "Caregiver Training & Assessment",
                rankTitle: role === "RN" ? "Registered Nurse Instructor" : role === "HM" || role === "HEAD_MASTER" ? "Head of Academy" : "Academy Instructor",
                assignedCourses: [],
                status: status.toUpperCase() === "INACTIVE" || status.toUpperCase() === "SUSPENDED" ? "INACTIVE" : "ACTIVE",
                createdAtIso: createdAt,
              };
              db.prepare("INSERT OR IGNORE INTO academy_instructors (id, user_id, full_name, email, status, payload_json) VALUES (?, ?, ?, ?, ?, ?)").run(
                instId, effectiveUserId, fullName, email, instObj.status, JSON.stringify(instObj)
              );
            }
          }

          if (["ACADEMY_STUDENT", "CAREGIVER", "STAFF", "RN", "INSTRUCTOR", "ACADEMY_INSTRUCTOR"].includes(role)) {
            const userType: AcademyUserType = role === "ACADEMY_STUDENT" ? "PUBLIC" : "STAFF";
            const cert = getOrCreateCertRecord(effectiveUserId, fullName, tier || undefined, userType);
            getOrCreateIndividualPlan(effectiveUserId, cert);
          }
        }
      } catch {
        // Firestore offline or skipped
      }

      // 2. Sync user_certifications from Firestore
      try {
        const certSnap = await adminDb.collection("user_certifications").get();
        for (const d of certSnap.docs) {
          const fsCert = d.data() as any;
          const uid = String(d.id || fsCert?.userId || "").trim();
          if (!uid) continue;
          const localRow = db.prepare("SELECT updated_at_iso FROM user_certifications WHERE user_id = ?").get(uid) as any;
          const fsUpdated = String(fsCert?.updatedAtIso || "");
          const localUpdated = String(localRow?.updated_at_iso || "");
          if (!localRow || (fsUpdated && fsUpdated > localUpdated)) {
            const base = getOrCreateCertRecord(uid, fsCert?.caregiverName, fsCert?.currentRank, fsCert?.userType);
            saveCertRecord({
              ...base,
              ...fsCert,
              userId: uid,
              caregiverName: String(fsCert?.caregiverName || base.caregiverName || uid),
            });
          }
        }
      } catch {}

      // 3. Sync academy_learner_plans from Firestore
      try {
        const plansSnap = await adminDb.collection("academy_learner_plans").get();
        for (const d of plansSnap.docs) {
          const p = d.data() as any;
          const uid = String(d.id || p?.userId || "").trim();
          if (!uid || !p) continue;
          const localRow = db.prepare("SELECT updated_at_iso FROM academy_learner_plans WHERE user_id = ?").get(uid) as any;
          const fsUpdated = String(p?.updatedAtIso || "");
          const localUpdated = String(localRow?.updated_at_iso || "");
          if (!localRow || (fsUpdated && fsUpdated > localUpdated)) {
            db.prepare(`
              INSERT OR REPLACE INTO academy_learner_plans (
                user_id, full_name, learner_type, learning_pace, assigned_instructor_name, payload_json, updated_at_iso
              ) VALUES (?, ?, ?, ?, ?, ?, ?)
            `).run(
              uid,
              String(p.fullName || uid),
              String(p.learnerType || "PUBLIC"),
              String(p.learningPace || "STANDARD"),
              p.assignedInstructorName || null,
              JSON.stringify({ ...p, userId: uid }),
              fsUpdated || nowIso
            );
          }
        }
      } catch {}

      // 4. Sync Academy collections into SQLite
      const syncJsonTable = async (
        colName: string,
        onDoc: (id: string, data: any) => void
      ) => {
        try {
          const snap = await adminDb.collection(colName).get();
          for (const d of snap.docs) {
            onDoc(d.id, d.data());
          }
        } catch {}
      };

      await syncJsonTable("academy_applications", (id, data) => {
        db.prepare("INSERT OR IGNORE INTO academy_applications (id, full_name, email, programme_code, status, payload_json, submitted_at_iso) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
          id,
          String(data.fullName || id),
          String(data.email || ""),
          String(data.programmeCode || "PCA"),
          String(data.status || "PENDING"),
          JSON.stringify({ ...data, id }),
          String(data.submittedAtIso || nowIso)
        );
      });

      await syncJsonTable("academy_cohorts", (id, data) => {
        db.prepare("INSERT OR IGNORE INTO academy_cohorts (id, name, programme_code, status, payload_json, created_at_iso) VALUES (?, ?, ?, ?, ?, ?)").run(
          id,
          String(data.name || id),
          String(data.programmeCode || "PCA"),
          String(data.status || "ACTIVE"),
          JSON.stringify({ ...data, id }),
          String(data.createdAtIso || nowIso)
        );
      });

      await syncJsonTable("academy_instructors", (id, data) => {
        db.prepare("INSERT OR IGNORE INTO academy_instructors (id, user_id, full_name, email, status, payload_json) VALUES (?, ?, ?, ?, ?, ?)").run(
          id,
          data.userId || null,
          String(data.fullName || id),
          String(data.email || ""),
          String(data.status || "ACTIVE"),
          JSON.stringify({ ...data, id })
        );
      });

      await syncJsonTable("academy_sessions", (id, data) => {
        db.prepare("INSERT OR IGNORE INTO academy_sessions (id, title, programme_code, session_date, status, payload_json) VALUES (?, ?, ?, ?, ?, ?)").run(
          id,
          String(data.title || id),
          String(data.programmeCode || "PCA"),
          String(data.sessionDate || nowIso.slice(0, 10)),
          String(data.status || "SCHEDULED"),
          JSON.stringify({ ...data, id })
        );
      });

      await syncJsonTable("academy_attendance", (id, data) => {
        db.prepare("INSERT OR IGNORE INTO academy_attendance (id, session_id, student_id, status, marked_at_iso, payload_json) VALUES (?, ?, ?, ?, ?, ?)").run(
          id,
          String(data.sessionId || ""),
          String(data.studentId || ""),
          String(data.status || "PRESENT"),
          String(data.markedAtIso || nowIso),
          JSON.stringify({ ...data, id })
        );
      });

      await syncJsonTable("academy_assignments", (id, data) => {
        db.prepare("INSERT OR IGNORE INTO academy_assignments (id, title, programme_code, due_date_iso, status, payload_json) VALUES (?, ?, ?, ?, ?, ?)").run(
          id,
          String(data.title || id),
          String(data.programmeCode || "PCA"),
          String(data.dueDateIso || nowIso.slice(0, 10)),
          String(data.status || "OPEN"),
          JSON.stringify({ ...data, id })
        );
      });

      await syncJsonTable("academy_submissions", (id, data) => {
        db.prepare("INSERT OR IGNORE INTO academy_submissions (id, assignment_id, student_id, status, submitted_at_iso, payload_json) VALUES (?, ?, ?, ?, ?, ?)").run(
          id,
          String(data.assignmentId || ""),
          String(data.studentId || ""),
          String(data.status || "SUBMITTED"),
          String(data.submittedAtIso || nowIso),
          JSON.stringify({ ...data, id })
        );
      });

      await syncJsonTable("academy_announcements", (id, data) => {
        db.prepare("INSERT OR IGNORE INTO academy_announcements (id, title, target_audience, created_at_iso, payload_json) VALUES (?, ?, ?, ?, ?)").run(
          id,
          String(data.title || id),
          String(data.targetAudience || "ALL"),
          String(data.createdAtIso || nowIso),
          JSON.stringify({ ...data, id })
        );
      });

      await syncJsonTable("academy_messages", (id, data) => {
        db.prepare("INSERT OR IGNORE INTO academy_messages (id, sender_uid, recipient_uid, student_id, created_at_iso, payload_json) VALUES (?, ?, ?, ?, ?, ?)").run(
          id,
          String(data.senderUid || ""),
          String(data.recipientUid || "HM_OFFICE"),
          String(data.studentId || ""),
          String(data.createdAtIso || nowIso),
          JSON.stringify({ ...data, id })
        );
      });

      await syncJsonTable("academy_audit_logs", (id, data) => {
        db.prepare("INSERT OR IGNORE INTO academy_audit_logs (id, actor_uid, actor_name, action, summary, occurred_at_iso, payload_json) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
          id,
          String(data.actorUid || ""),
          String(data.actorName || "Academy Staff"),
          String(data.action || "AUDIT"),
          String(data.summary || ""),
          String(data.occurredAtIso || nowIso),
          JSON.stringify({ ...data, id })
        );
      });

      await syncJsonTable("academy_class_assignments", (id, data) => {
        db.prepare(`
          INSERT OR IGNORE INTO academy_class_assignments (
            id, learner_id, course_id, tier_id, module_id, status, available_date_iso, start_date_iso, due_date_iso, payload_json, updated_at_iso
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          String(data.learnerId || ""),
          String(data.courseId || ""),
          String(data.tierId || "TIER_1"),
          String(data.moduleId || data.courseId || ""),
          String(data.status || "AVAILABLE"),
          String(data.availableDateIso || nowIso.slice(0, 10)),
          data.startDateIso || null,
          data.dueDateIso || null,
          JSON.stringify({ ...data, id }),
          String(data.updatedAtIso || nowIso)
        );
      });

      await syncJsonTable("academy_scheduled_exams", (id, data) => {
        db.prepare(`
          INSERT OR IGNORE INTO academy_scheduled_exams (
            id, learner_id, course_id, tier_id, exam_type, exam_date, status, payload_json, updated_at_iso
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          String(data.learnerId || ""),
          String(data.courseId || "TIER_1"),
          String(data.tierId || "TIER_1"),
          String(data.examType || "THEORY_EXAM"),
          String(data.examDate || nowIso.slice(0, 10)),
          String(data.status || "OPEN"),
          JSON.stringify({ ...data, id }),
          String(data.updatedAtIso || nowIso)
        );
      });

      lastAcademyFirestoreSyncMs = Date.now();
    })().finally(() => {
      academyFirestoreSyncPromise = null;
    });

    return academyFirestoreSyncPromise;
  };

  const listLearnerAssignments = (learnerId: string): IndividualClassAssignment[] => {
    const rows = db
      .prepare("SELECT payload_json FROM academy_class_assignments WHERE learner_id = ? ORDER BY available_date_iso ASC")
      .all(learnerId) as { payload_json: string }[];
    return rows
      .map((r) => {
        try {
          return JSON.parse(r.payload_json) as IndividualClassAssignment;
        } catch {
          return null;
        }
      })
      .filter((x): x is IndividualClassAssignment => Boolean(x));
  };

  const listLearnerExams = (learnerId: string): IndividualScheduledExam[] => {
    const rows = db
      .prepare("SELECT payload_json FROM academy_scheduled_exams WHERE learner_id = ? ORDER BY exam_date ASC")
      .all(learnerId) as { payload_json: string }[];
    return rows
      .map((r) => {
        try {
          return JSON.parse(r.payload_json) as IndividualScheduledExam;
        } catch {
          return null;
        }
      })
      .filter((x): x is IndividualScheduledExam => Boolean(x));
  };

  const listLearnerTimeline = (learnerId: string): AcademyTimelineEvent[] => {
    const rows = db
      .prepare("SELECT payload_json FROM academy_timeline_events WHERE learner_id = ? ORDER BY occurred_at_iso DESC LIMIT 120")
      .all(learnerId) as { payload_json: string }[];
    return rows
      .map((r) => {
        try {
          return JSON.parse(r.payload_json) as AcademyTimelineEvent;
        } catch {
          return null;
        }
      })
      .filter((x): x is AcademyTimelineEvent => Boolean(x));
  };

  app.get("/api/academy/tracker", async (req, res) => {
    const { verified, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !isSupervisor) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only the Head of Academy, Registered Nurses, or Super Admin can access the Academy tracker.",
      });
    }

    await syncFirestoreAcademyToSqlite();

    const certRows = db
      .prepare("SELECT * FROM user_certifications ORDER BY updated_at_iso DESC")
      .all() as any[];
    const userRows = db
      .prepare("SELECT id, email, full_name, role, status, branch_id, tier, created_at FROM users")
      .all() as any[];
    const userMap = new Map<string, any>();
    for (const u of userRows) {
      if (u?.id) userMap.set(String(u.id), u);
    }

    // Ensure seeded / active caregivers, instructors, staff, and academy students also appear cleanly if not yet in user_certifications
    for (const u of userRows) {
      const r = String(u.role || "").toUpperCase();
      const emailLower = String(u.email || "").toLowerCase().trim();
      if (emailLower === "princewill.iwuoha@gmail.com" || u.id === "admin-1") continue;
      if (["ACADEMY_STUDENT", "CAREGIVER", "STAFF", "RN", "INSTRUCTOR", "ACADEMY_INSTRUCTOR", "HR", "HM", "HEAD_MASTER", "COORDINATOR", "ADMIN"].includes(r)) {
        const exists = certRows.some((c) => c.user_id === u.id);
        if (!exists) {
          getOrCreateCertRecord(
            String(u.id),
            u.full_name || u.email,
            u.tier || undefined,
            r === "ACADEMY_STUDENT" ? "PUBLIC" : "STAFF"
          );
        }
      }
    }

    const allCertRows = db
      .prepare("SELECT * FROM user_certifications ORDER BY updated_at_iso DESC")
      .all() as any[];

    const nowMs = Date.now();
    const learners = allCertRows
      .filter((row) => {
        const u = userMap.get(String(row.user_id));
        const emailLower = String(u?.email || "").toLowerCase().trim();
        return row.user_id !== "admin-1" && emailLower !== "princewill.iwuoha@gmail.com";
      })
      .map((row) => {
      const cert = mapCertRow(row);
      const u = userMap.get(cert.userId);
      const plan = getOrCreateIndividualPlan(cert.userId, cert);
      const classAssignments = listLearnerAssignments(cert.userId);
      const scheduledExams = listLearnerExams(cert.userId);
      const timelineEvents = listLearnerTimeline(cert.userId);
      const practicalBookings = db
        .prepare("SELECT * FROM academy_practical_bookings WHERE user_id = ? ORDER BY created_at_iso DESC")
        .all(cert.userId) as any[];
      const attendedPracticals = practicalBookings.filter((b) => b.status === "ATTENDED").length;

      const progressPct = deriveIndividualProgressPct({
        cert,
        classAssignments,
        totalCatalogCourses: TIERED_ACADEMY_COURSES.length,
      });
      const trainingStatus = deriveTrainingTrackerStatus({
        cert,
        plan,
        classAssignments,
        scheduledExams,
        nowMs,
      });

      const nextClass =
        classAssignments
          .filter((a) => a.status !== "COMPLETED" && a.status !== "CANCELLED")
          .sort((a, b) => (a.startDateIso || a.availableDateIso).localeCompare(b.startDateIso || b.availableDateIso))[0] ||
        null;

      const nextExam =
        scheduledExams
          .filter((e) => e.status === "SCHEDULED" || e.status === "OPEN" || e.status === "RESCHEDULED")
          .sort((a, b) => a.examDate.localeCompare(b.examDate))[0] || null;

      const fastTrackGate = evaluateFastTrackCertificationGate({
        cert,
        plan,
        scheduledExams,
        practicalAttendedCount: attendedPracticals,
      });

      return {
        userId: cert.userId,
        fullName: plan.fullName || cert.caregiverName || u?.full_name || cert.userId,
        email: plan.email || u?.email || null,
        learnerType: plan.learnerType,
        staffRole: u?.role ? String(u.role).toUpperCase() : plan.learnerType === "STAFF" ? "STAFF" : "ACADEMY_STUDENT",
        currentRank: cert.currentRank,
        programmeName:
          plan.learnerType === "STAFF"
            ? plan.staffDates.currentTrainingProgramme || plan.programmeName
            : plan.programmeName,
        dateJoined: getPrimaryJoiningDate(plan),
        trainingStartDate: getTrainingStartDate(plan),
        learningPace: plan.learningPace,
        assignedInstructorName: plan.assignedInstructorName,
        progressPct,
        nextClass: nextClass
          ? {
              id: nextClass.id,
              lessonTitle: nextClass.lessonTitle,
              startDateIso: nextClass.startDateIso,
              classFormat: nextClass.classFormat,
            }
          : null,
        nextExam: nextExam
          ? {
              id: nextExam.id,
              examTitle: nextExam.examTitle,
              examDate: nextExam.examDate,
              examType: nextExam.examType,
            }
          : null,
        targetCompletionDate: getTargetCompletionDate(plan),
        trainingStatus,
        plan,
        certification: cert,
        classAssignments,
        scheduledExams,
        timelineEvents,
        practicalBookings,
        fastTrackGate,
      };
    });

    res.json({ learners });
  });

  app.get("/api/academy/individual/:userId/plan", async (req, res) => {
    const targetUserId = String(req.params.userId || "").trim().slice(0, 128);
    if (!targetUserId) return res.status(400).json({ error: "userId is required." });

    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || (!isSupervisor && actor?.uid !== targetUserId)) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "You can only view your own personal learning plan.",
      });
    }

    await syncFirestoreAcademyToSqlite();

    const cert = getOrCreateCertRecord(targetUserId);
    const plan = getOrCreateIndividualPlan(targetUserId, cert);
    const classAssignments = listLearnerAssignments(targetUserId);
    const rawExams = listLearnerExams(targetUserId);
    const scheduledExams = isSupervisor
      ? rawExams
      : rawExams.map((e) =>
          e.resultPublished
            ? e
            : {
                ...e,
                latestScorePct: null,
                passed: null,
                attemptHistory: e.attemptHistory.map((a) => ({
                  ...a,
                  scorePct: null,
                  passed: null,
                  answers: undefined,
                })),
              }
        );

    const timelineEvents = listLearnerTimeline(targetUserId);
    const practicalBookings = db
      .prepare("SELECT * FROM academy_practical_bookings WHERE user_id = ? ORDER BY created_at_iso DESC")
      .all(targetUserId) as any[];
    const attendedPracticals = practicalBookings.filter((b) => b.status === "ATTENDED").length;

    const nowMs = Date.now();
    const assignedWindows: Record<string, any> = {};
    for (const a of classAssignments) {
      if (a.status !== "CANCELLED") {
        assignedWindows[a.moduleId] = {
          availableDateIso: a.availableDateIso,
          startDateIso: a.startDateIso,
          dueDateIso: a.dueDateIso,
          status: a.status,
        };
      }
    }

    const effectivePace = resolveEffectiveLearnerPacing(cert);
    const subjectStatusesByTier: Record<string, any[]> = {};
    for (const t of ACADEMY_TIERS) {
      subjectStatusesByTier[t.tierId] = evaluateTierSubjects(t.tierId, cert, {
        pacingMode: effectivePace.pacingMode,
        daysPerSubject: effectivePace.daysPerSubject,
        nowMs,
        assignedClassWindows: assignedWindows,
      });
    }

    const progressPct = deriveIndividualProgressPct({
      cert,
      classAssignments,
      totalCatalogCourses: TIERED_ACADEMY_COURSES.length,
    });
    const trainingStatus = deriveTrainingTrackerStatus({
      cert,
      plan,
      classAssignments,
      scheduledExams: rawExams,
      nowMs,
    });
    const fastTrackGate = evaluateFastTrackCertificationGate({
      cert,
      plan,
      scheduledExams: rawExams,
      practicalAttendedCount: attendedPracticals,
    });

    res.json({
      certification: cert,
      plan,
      classAssignments,
      scheduledExams,
      timelineEvents,
      practicalBookings,
      subjectStatusesByTier,
      progressPct,
      trainingStatus,
      fastTrackGate,
    });
  });

  app.post("/api/academy/individual/:userId/pace", async (req, res) => {
    const targetUserId = String(req.params.userId || "").trim().slice(0, 128);
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !isSupervisor || !actor) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only authorized Academy leaders (Head Master, RN, Super Admin) can assign or change a learner's pace.",
      });
    }

    const body = req.body || {};
    const requestedPace = normalizeLearningPace(body.learningPace);
    const reason = String(body.reason || "").trim().slice(0, 400);
    if (!reason) {
      return res.status(400).json({ error: "Please enter a clear reason for this pace setting." });
    }

    const cert = getOrCreateCertRecord(targetUserId);
    const plan = getOrCreateIndividualPlan(targetUserId, cert);
    const previousPace = plan.paceAssignedAtIso ? plan.learningPace : null;
    const nowIso = new Date().toISOString();

    plan.learningPace = requestedPace;
    if (requestedPace === "CUSTOM") {
      plan.customDaysPerModule = Math.max(0, Math.min(30, Number(body.customDaysPerModule ?? 3)));
      plan.customWeeklyHours = Math.max(1, Math.min(60, Number(body.customWeeklyHours ?? 10)));
    } else {
      plan.customDaysPerModule = null;
      plan.customWeeklyHours =
        requestedPace === "FAST_TRACK" ? 18 : requestedPace === "EXTENDED" ? 6 : 10;
    }

    const revisedTarget = body.revisedTargetCompletionDate
      ? String(body.revisedTargetCompletionDate).trim().slice(0, 32)
      : plan.studentDates.expectedCompletionDate;
    if (revisedTarget) {
      plan.studentDates.expectedCompletionDate = revisedTarget;
    }
    if (body.assignedInstructorName) {
      plan.assignedInstructorName = String(body.assignedInstructorName).trim().slice(0, 120);
      plan.assignedInstructorId = String(body.assignedInstructorId || "").trim().slice(0, 128) || plan.assignedInstructorId;
    }

    plan.paceAssignedAtIso = nowIso;
    plan.paceAssignedByName = actor.fullName;
    plan.paceChangeReason = reason;
    plan.paceHistory = [
      {
        id: `PACE-${Date.now()}`,
        assignedAtIso: nowIso,
        assignedByUid: actor.uid,
        assignedByName: actor.fullName,
        previousPace,
        newPace: requestedPace,
        customDaysPerModule: plan.customDaysPerModule ?? null,
        customWeeklyHours: plan.customWeeklyHours ?? null,
        reason,
        revisedTargetCompletionDate: revisedTarget || null,
      },
      ...(plan.paceHistory || []),
    ].slice(0, 40);

    if (body.resolvedReviewRequestId) {
      plan.paceReviewRequests = (plan.paceReviewRequests || []).map((r) =>
        r.id === body.resolvedReviewRequestId
          ? {
              ...r,
              status: "APPROVED",
              reviewedByName: actor.fullName,
              reviewedAtIso: nowIso,
              reviewerNote: reason,
            }
          : r
      );
    }

    saveIndividualPlan(plan);

    const timelineEvt = recordTimelineEvent({
      learnerId: targetUserId,
      eventType: previousPace ? "PACE_CHANGED" : "PACE_ASSIGNED",
      title: previousPace
        ? `Learning Pace Updated: ${PACE_LABELS[previousPace]} -> ${PACE_LABELS[requestedPace]}`
        : `Learning Pace Assigned: ${PACE_LABELS[requestedPace]}`,
      description: `${reason}${revisedTarget ? ` · Target finish: ${revisedTarget}` : ""}`,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      occurredAtIso: nowIso,
    });

    recordServerAuditLog({
      actor,
      action: previousPace ? "ACADEMY_PACE_CHANGED" : "ACADEMY_PACE_ASSIGNED",
      targetId: targetUserId,
      details: `${plan.fullName}: ${previousPace || "UNSET"} -> ${requestedPace} (${reason})`,
    });

    notifyAcademyUser({
      userId: targetUserId,
      title: `Your Learning Pace is Now ${PACE_LABELS[requestedPace]}`,
      message: `Updated by ${actor.fullName}. Note: ${reason}${
        revisedTarget ? ` Expected completion: ${revisedTarget}.` : ""
      }`,
      category: "ACADEMY_PACE_CHANGE",
    });

    res.json({ success: true, plan, timelineEvent: timelineEvt });
  });

  app.post("/api/academy/individual/:userId/pace-review-request", async (req, res) => {
    const targetUserId = String(req.params.userId || "").trim().slice(0, 128);
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !actor || (!isSupervisor && actor.uid !== targetUserId)) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only the signed-in learner can request a pace review on their own plan.",
      });
    }

    const requestedPace = normalizeLearningPace(req.body?.requestedPace);
    const reason = String(req.body?.reason || "").trim().slice(0, 400);
    if (!reason) {
      return res.status(400).json({ error: "Please explain why you want a pace review." });
    }

    const cert = getOrCreateCertRecord(targetUserId);
    const plan = getOrCreateIndividualPlan(targetUserId, cert);
    const nowIso = new Date().toISOString();

    const newReq = {
      id: `PRQ-${Date.now()}`,
      learnerId: targetUserId,
      learnerName: plan.fullName,
      currentPace: plan.learningPace,
      requestedPace,
      reason,
      status: "PENDING" as const,
      requestedAtIso: nowIso,
    };
    plan.paceReviewRequests = [newReq, ...(plan.paceReviewRequests || [])].slice(0, 20);
    saveIndividualPlan(plan);

    recordTimelineEvent({
      learnerId: targetUserId,
      eventType: "PACE_REVIEW_REQUESTED",
      title: `Pace Review Requested (${PACE_LABELS[requestedPace]})`,
      description: reason,
      actorUid: actor.uid,
      actorName: plan.fullName,
      actorRole: actor.role,
      occurredAtIso: nowIso,
    });

    res.json({ success: true, request: newReq, plan });
  });

  app.post("/api/academy/individual/:userId/dates", async (req, res) => {
    const targetUserId = String(req.params.userId || "").trim().slice(0, 128);
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !isSupervisor || !actor) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only authorized Academy leaders can update joining and training timeline dates.",
      });
    }

    const body = req.body || {};
    const correctionReason = String(body.reason || "Academy date update").trim().slice(0, 300);
    const cert = getOrCreateCertRecord(targetUserId);
    const plan = getOrCreateIndividualPlan(targetUserId, cert);
    const nowIso = new Date().toISOString();

    const cleanDate = (v: any): string | null | undefined => {
      if (v === undefined) return undefined;
      const s = String(v || "").trim().slice(0, 32);
      return s || null;
    };

    if (body.programmeName) {
      plan.programmeName = String(body.programmeName).trim().slice(0, 200);
    }
    if (body.assignedInstructorName !== undefined) {
      plan.assignedInstructorName = String(body.assignedInstructorName || "").trim().slice(0, 120) || null;
    }
    if (body.studentDates && typeof body.studentDates === "object") {
      const sd = body.studentDates;
      const nextReg = cleanDate(sd.academyRegistrationDate);
      const nextJoin = cleanDate(sd.academyJoiningDate);
      const nextEnrol = cleanDate(sd.programmeEnrolmentDate);
      const nextStart = cleanDate(sd.actualTrainingStartDate);
      const nextExp = cleanDate(sd.expectedCompletionDate);
      const nextAct = cleanDate(sd.actualCompletionDate);
      const nextGrad = cleanDate(sd.graduationDate);
      if (nextReg !== undefined) plan.studentDates.academyRegistrationDate = nextReg;
      if (nextJoin !== undefined) plan.studentDates.academyJoiningDate = nextJoin;
      if (nextEnrol !== undefined) plan.studentDates.programmeEnrolmentDate = nextEnrol;
      if (nextStart !== undefined) plan.studentDates.actualTrainingStartDate = nextStart;
      if (nextExp !== undefined) plan.studentDates.expectedCompletionDate = nextExp;
      if (nextAct !== undefined) plan.studentDates.actualCompletionDate = nextAct;
      if (nextGrad !== undefined) plan.studentDates.graduationDate = nextGrad;
    }
    if (body.staffDates && typeof body.staffDates === "object") {
      const st = body.staffDates;
      const nextEmpJoin = cleanDate(st.vacsEmploymentJoiningDate);
      const nextAcaEnrol = cleanDate(st.academyEnrolmentDate);
      const nextStart = cleanDate(st.trainingStartDate);
      const nextDeploy = cleanDate(st.fieldDeploymentDate);
      if (nextEmpJoin !== undefined) plan.staffDates.vacsEmploymentJoiningDate = nextEmpJoin;
      if (nextAcaEnrol !== undefined) plan.staffDates.academyEnrolmentDate = nextAcaEnrol;
      if (nextStart !== undefined) plan.staffDates.trainingStartDate = nextStart;
      if (nextDeploy !== undefined) plan.staffDates.fieldDeploymentDate = nextDeploy;
      if (st.currentTrainingProgramme !== undefined) {
        plan.staffDates.currentTrainingProgramme = String(st.currentTrainingProgramme || "").trim().slice(0, 200) || null;
      }
      if (st.employmentStatus) {
        const empSt = String(st.employmentStatus).toUpperCase();
        if (["ACTIVE", "ON_PROBATION", "ON_LEAVE", "SUSPENDED", "DEPLOYED", "INACTIVE"].includes(empSt)) {
          plan.staffDates.employmentStatus = empSt as any;
        }
      }
    }

    saveIndividualPlan(plan);

    const evt = recordTimelineEvent({
      learnerId: targetUserId,
      eventType: "DATES_UPDATED",
      title: "Joining & Training Timeline Dates Updated",
      description: correctionReason,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      occurredAtIso: nowIso,
    });

    recordServerAuditLog({
      actor,
      action: "ACADEMY_DATES_UPDATED",
      targetId: targetUserId,
      details: `${plan.fullName}: ${correctionReason}`,
    });

    res.json({ success: true, plan, timelineEvent: evt });
  });

  app.get("/api/academy/individual/:userId/classes", async (req, res) => {
    const targetUserId = String(req.params.userId || "").trim().slice(0, 128);
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || (!isSupervisor && actor?.uid !== targetUserId)) {
      return res.status(403).json({ error: "FORBIDDEN" });
    }
    res.json({ classes: listLearnerAssignments(targetUserId) });
  });

  app.post("/api/academy/individual/:userId/classes", async (req, res) => {
    const targetUserId = String(req.params.userId || "").trim().slice(0, 128);
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !isSupervisor || !actor) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only authorized Academy leaders can assign individual classes or materials.",
      });
    }

    const body = req.body || {};
    const cert = getOrCreateCertRecord(targetUserId);
    const plan = getOrCreateIndividualPlan(targetUserId, cert);
    const nowIso = new Date().toISOString();

    if (body.assignMaterialOnly) {
      const mat = {
        id: `MAT-${Date.now()}`,
        title: String(body.title || "Assigned Study Guide").trim().slice(0, 160),
        courseId: String(body.courseId || "t1-ethics-boundaries").trim().slice(0, 128),
        resourceNote: String(body.learningMaterial || body.resourceNote || "").trim().slice(0, 1000),
        assignedAtIso: nowIso,
        assignedByName: actor.fullName,
      };
      plan.assignedMaterials = [mat, ...(plan.assignedMaterials || [])].slice(0, 50);
      saveIndividualPlan(plan);
      recordTimelineEvent({
        learnerId: targetUserId,
        eventType: "MATERIAL_ASSIGNED",
        title: `Learning Material Assigned: ${mat.title}`,
        description: mat.resourceNote || "Custom learning material added to your personal plan.",
        actorUid: actor.uid,
        actorName: actor.fullName,
        actorRole: actor.role,
        occurredAtIso: nowIso,
      });
      notifyAcademyUser({
        userId: targetUserId,
        title: `New Learning Material: ${mat.title}`,
        message: `${actor.fullName} added study material to your My Learning Plan.`,
        category: "ACADEMY_MATERIAL_ASSIGNED",
      });
      return res.json({ success: true, material: mat, plan });
    }

    const moduleId = String(body.moduleId || body.courseId || "").trim().slice(0, 128);
    const catalogCourse = TIERED_ACADEMY_COURSES.find((c) => c.id === moduleId);
    const tierId = (catalogCourse?.tierId || String(body.tierId || "TIER_1").toUpperCase()) as AcademyTierId;
    const rawFormat = String(body.classFormat || "RECORDED").toUpperCase();
    const classFormat = (["RECORDED", "LIVE", "INSTRUCTOR_LED"].includes(rawFormat)
      ? rawFormat
      : "RECORDED") as IndividualClassAssignment["classFormat"];
    const availableDateIso = String(body.availableDateIso || nowIso.slice(0, 10)).trim();
    const startDateIso = String(body.startDateIso || availableDateIso).trim();
    const dueDateIso = body.dueDateIso ? String(body.dueDateIso).trim() : null;
    const instructorName = String(
      body.instructorName || plan.assignedInstructorName || actor.fullName || "Assigned Academy Instructor"
    ).trim().slice(0, 120);

    const assignmentId = `CLS-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const availableMs = Date.parse(availableDateIso);
    const initialStatus =
      !Number.isNaN(availableMs) && availableMs <= Date.now() ? "AVAILABLE" : "SCHEDULED";

    const assignment: IndividualClassAssignment = {
      id: assignmentId,
      learnerId: targetUserId,
      learnerName: plan.fullName,
      learnerType: plan.learnerType,
      courseId: String(body.courseId || moduleId || "t1-ethics-boundaries").trim(),
      tierId,
      moduleId: moduleId || "t1-ethics-boundaries",
      lessonTitle: String(body.lessonTitle || catalogCourse?.title || "Individual Class Session").trim().slice(0, 200),
      instructorId: String(body.instructorId || actor.uid).trim(),
      instructorName,
      classFormat,
      learningMaterial: String(body.learningMaterial || catalogCourse?.summary || "").trim().slice(0, 1000),
      availableDateIso,
      startDateIso,
      dueDateIso,
      completionRequirement: String(body.completionRequirement || "Complete lesson review and practice check").trim().slice(0, 300),
      status: initialStatus,
      bookingConfirmed: false,
      rescheduleHistory: [],
      assignedByUid: actor.uid,
      assignedByName: actor.fullName,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    db.prepare(`
      INSERT INTO academy_class_assignments (
        id, learner_id, course_id, tier_id, module_id, status, available_date_iso, start_date_iso, due_date_iso, payload_json, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      assignment.id,
      assignment.learnerId,
      assignment.courseId,
      assignment.tierId,
      assignment.moduleId,
      assignment.status,
      assignment.availableDateIso,
      assignment.startDateIso,
      assignment.dueDateIso,
      JSON.stringify(assignment),
      nowIso
    );

    void adminDb.collection("academy_class_assignments").doc(assignment.id).set(assignment).catch(() => {});

    if (!plan.assignedInstructorName) {
      plan.assignedInstructorName = instructorName;
      saveIndividualPlan(plan);
    }

    const evt = recordTimelineEvent({
      learnerId: targetUserId,
      eventType: "CLASS_ASSIGNED",
      title: `Class Assigned: ${assignment.lessonTitle}`,
      description: `${classFormat} class with ${instructorName} · Available ${availableDateIso}${
        dueDateIso ? ` · Due ${dueDateIso}` : ""
      }`,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      occurredAtIso: nowIso,
    });

    recordServerAuditLog({
      actor,
      action: "ACADEMY_CLASS_ASSIGNED",
      targetId: assignment.id,
      details: `Assigned ${assignment.lessonTitle} to ${plan.fullName} (${classFormat}, available ${availableDateIso})`,
    });

    notifyAcademyUser({
      userId: targetUserId,
      title:
        initialStatus === "AVAILABLE"
          ? `Lesson Unlocked: ${assignment.lessonTitle}`
          : `New Class Assigned: ${assignment.lessonTitle}`,
      message: `${classFormat.replace("_", "-")} session with ${instructorName}. Opens: ${availableDateIso}.${
        dueDateIso ? ` Due by ${dueDateIso}.` : ""
      }`,
      category: initialStatus === "AVAILABLE" ? "ACADEMY_LESSON_UNLOCKED" : "ACADEMY_CLASS_ASSIGNED",
    });

    res.json({ success: true, assignment, timelineEvent: evt });
  });

  app.patch("/api/academy/individual/classes/:assignmentId", async (req, res) => {
    const assignmentId = String(req.params.assignmentId || "").trim();
    const row = db
      .prepare("SELECT payload_json FROM academy_class_assignments WHERE id = ?")
      .get(assignmentId) as { payload_json: string } | undefined;
    if (!row?.payload_json) {
      return res.status(404).json({ error: "Class assignment not found." });
    }
    const existing = JSON.parse(row.payload_json) as IndividualClassAssignment;

    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !actor) {
      return res.status(403).json({ error: "FORBIDDEN" });
    }

    const action = String(req.body?.action || "RESCHEDULE").toUpperCase();
    const nowIso = new Date().toISOString();

    if (action === "CONFIRM_BOOKING") {
      if (!isSupervisor && actor.uid !== existing.learnerId) {
        return res.status(403).json({ error: "FORBIDDEN" });
      }
      existing.bookingConfirmed = true;
      existing.bookingSlot = String(req.body?.bookingSlot || existing.startDateIso).trim().slice(0, 120);
      existing.bookingNotes = String(req.body?.bookingNotes || "").trim().slice(0, 400);
      existing.updatedAtIso = nowIso;
    } else if (action === "COMPLETE") {
      if (!isSupervisor && actor.uid !== existing.learnerId) {
        return res.status(403).json({ error: "FORBIDDEN" });
      }
      existing.status = "COMPLETED";
      existing.completedAtIso = nowIso;
      existing.updatedAtIso = nowIso;
      recordTimelineEvent({
        learnerId: existing.learnerId,
        eventType: "CLASS_COMPLETED",
        title: `Class Completed: ${existing.lessonTitle}`,
        description: `Completed by ${existing.learnerName}`,
        actorUid: actor.uid,
        actorName: actor.fullName,
        actorRole: actor.role,
        occurredAtIso: nowIso,
      });
    } else {
      if (!isSupervisor) {
        return res.status(403).json({
          error: "FORBIDDEN",
          message: "Only Academy supervisors can reschedule assigned classes.",
        });
      }
      const nextStart = String(req.body?.startDateIso || existing.startDateIso).trim();
      const nextAvailable = String(req.body?.availableDateIso || nextStart || existing.availableDateIso).trim();
      const nextDue = req.body?.dueDateIso !== undefined ? (req.body.dueDateIso ? String(req.body.dueDateIso).trim() : null) : existing.dueDateIso;
      const reason = String(req.body?.reason || "Individual timetable adjustment").trim().slice(0, 300);

      existing.rescheduleHistory = [
        {
          rescheduledAtIso: nowIso,
          rescheduledByName: actor.fullName,
          previousStartDateIso: existing.startDateIso,
          newStartDateIso: nextStart,
          previousDueDateIso: existing.dueDateIso,
          newDueDateIso: nextDue,
          reason,
        },
        ...(existing.rescheduleHistory || []),
      ];
      existing.availableDateIso = nextAvailable;
      existing.startDateIso = nextStart;
      existing.dueDateIso = nextDue;
      if (req.body?.instructorName) {
        existing.instructorName = String(req.body.instructorName).trim().slice(0, 120);
      }
      existing.status = "RESCHEDULED";
      existing.updatedAtIso = nowIso;

      recordTimelineEvent({
        learnerId: existing.learnerId,
        eventType: "CLASS_RESCHEDULED",
        title: `Class Rescheduled: ${existing.lessonTitle}`,
        description: `Moved to ${nextStart}${nextDue ? ` (Due ${nextDue})` : ""} · ${reason}`,
        actorUid: actor.uid,
        actorName: actor.fullName,
        actorRole: actor.role,
        occurredAtIso: nowIso,
      });

      recordServerAuditLog({
        actor,
        action: "ACADEMY_CLASS_RESCHEDULED",
        targetId: existing.id,
        details: `Rescheduled ${existing.lessonTitle} for ${existing.learnerName} to ${nextStart} (${reason})`,
      });

      notifyAcademyUser({
        userId: existing.learnerId,
        title: `Class Rescheduled: ${existing.lessonTitle}`,
        message: `Your personal class date is now ${nextStart}.${nextDue ? ` Due date: ${nextDue}.` : ""} Reason: ${reason}`,
        category: "ACADEMY_CLASS_RESCHEDULED",
      });
    }

    db.prepare(`
      UPDATE academy_class_assignments
      SET status = ?, available_date_iso = ?, start_date_iso = ?, due_date_iso = ?, payload_json = ?, updated_at_iso = ?
      WHERE id = ?
    `).run(
      existing.status,
      existing.availableDateIso,
      existing.startDateIso,
      existing.dueDateIso,
      JSON.stringify(existing),
      nowIso,
      existing.id
    );
    void adminDb.collection("academy_class_assignments").doc(existing.id).set(existing, { merge: true }).catch(() => {});

    res.json({ success: true, assignment: existing });
  });

  app.get("/api/academy/individual/:userId/exams", async (req, res) => {
    const targetUserId = String(req.params.userId || "").trim().slice(0, 128);
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || (!isSupervisor && actor?.uid !== targetUserId)) {
      return res.status(403).json({ error: "FORBIDDEN" });
    }
    res.json({ exams: listLearnerExams(targetUserId) });
  });

  app.post("/api/academy/individual/:userId/exams", async (req, res) => {
    const targetUserId = String(req.params.userId || "").trim().slice(0, 128);
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !isSupervisor || !actor) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only authorized Academy leaders can schedule individual examinations.",
      });
    }

    const body = req.body || {};
    const cert = getOrCreateCertRecord(targetUserId);
    const plan = getOrCreateIndividualPlan(targetUserId, cert);
    const nowIso = new Date().toISOString();

    const tierId = (["TIER_1", "TIER_2", "TIER_3", "TIER_4"].includes(String(body.tierId || "").toUpperCase())
      ? String(body.tierId).toUpperCase()
      : "TIER_1") as AcademyTierId;
    const tierDef = ACADEMY_TIERS.find((t) => t.tierId === tierId) || ACADEMY_TIERS[0];
    const moduleId = String(body.moduleId || body.courseId || "").trim().slice(0, 128);
    const rawExamType = String(body.examType || "THEORY_EXAM").toUpperCase();
    const examType = (["THEORY_EXAM", "PRACTICAL_CHECK", "ORAL_SBAR", "FINAL_CERTIFICATION"].includes(rawExamType)
      ? rawExamType
      : "THEORY_EXAM") as IndividualScheduledExam["examType"];

    const examDate = String(body.examDate || nowIso.slice(0, 10)).trim();
    const openingTimeIso = String(body.openingTimeIso || `${examDate}T08:00:00.000Z`).trim();
    const closingTimeIso = String(body.closingTimeIso || `${examDate}T18:00:00.000Z`).trim();
    const durationMinutes = Math.max(10, Math.min(240, Number(body.durationMinutes ?? 45)));
    const attemptsAllowed = Math.max(1, Math.min(5, Number(body.attemptsAllowed ?? 1)));
    const passMarkPct = Math.max(50, Math.min(100, Number(body.passMarkPct ?? tierDef.passMarkPct)));
    const examinerName = String(body.examinerName || actor.fullName).trim().slice(0, 120);
    const scheduleId = `EXM-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    const openMs = Date.parse(openingTimeIso);
    const closeMs = Date.parse(closingTimeIso);
    const nowMs = Date.now();
    const initialStatus =
      !Number.isNaN(openMs) && !Number.isNaN(closeMs) && nowMs >= openMs && nowMs <= closeMs
        ? "OPEN"
        : "SCHEDULED";

    const exam: IndividualScheduledExam = {
      id: scheduleId,
      learnerId: targetUserId,
      learnerName: plan.fullName,
      learnerType: plan.learnerType,
      courseId: String(body.courseId || moduleId || tierId),
      tierId,
      moduleId: moduleId || tierId,
      examTitle: String(body.examTitle || `${tierDef.shortName} Individual Examination`).trim().slice(0, 200),
      examType,
      examDate,
      openingTimeIso,
      closingTimeIso,
      durationMinutes,
      attemptsAllowed,
      attemptsUsed: 0,
      passMarkPct,
      instructions: String(body.instructions || "Answer every question carefully within your scheduled exam window.").trim().slice(0, 1000),
      examinerId: String(body.examinerId || actor.uid),
      examinerName,
      eligibilityVerified: body.eligibilityVerified !== false,
      eligibilityNote: body.eligibilityNote ? String(body.eligibilityNote).trim().slice(0, 200) : "Cleared by Academy supervisor",
      status: initialStatus,
      resultPublished: false,
      latestScorePct: null,
      passed: null,
      attemptHistory: [],
      rescheduleHistory: [],
      assignedByUid: actor.uid,
      assignedByName: actor.fullName,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    db.prepare(`
      INSERT INTO academy_scheduled_exams (
        id, learner_id, course_id, tier_id, exam_type, exam_date, status, payload_json, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      exam.id,
      exam.learnerId,
      exam.courseId,
      exam.tierId,
      exam.examType,
      exam.examDate,
      exam.status,
      JSON.stringify(exam),
      nowIso
    );
    void adminDb.collection("academy_scheduled_exams").doc(exam.id).set(exam).catch(() => {});

    const evt = recordTimelineEvent({
      learnerId: targetUserId,
      eventType: "EXAM_SCHEDULED",
      title: `Examination Scheduled: ${exam.examTitle}`,
      description: `${exam.examDate} · ${exam.durationMinutes} min · Pass mark ${exam.passMarkPct}% · Examiner: ${examinerName}`,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      occurredAtIso: nowIso,
    });

    recordServerAuditLog({
      actor,
      action: "ACADEMY_EXAM_SCHEDULED",
      targetId: exam.id,
      details: `Scheduled ${exam.examTitle} for ${plan.fullName} on ${exam.examDate}`,
    });

    notifyAcademyUser({
      userId: targetUserId,
      title: `Examination Scheduled: ${exam.examTitle}`,
      message: `Your personal exam date is ${exam.examDate} (${exam.durationMinutes} mins, pass mark ${exam.passMarkPct}%). Examiner: ${examinerName}.`,
      category: "ACADEMY_EXAM_SCHEDULED",
    });

    res.json({ success: true, exam, timelineEvent: evt });
  });

  app.patch("/api/academy/individual/exams/:scheduleId", async (req, res) => {
    const scheduleId = String(req.params.scheduleId || "").trim();
    const row = db
      .prepare("SELECT payload_json FROM academy_scheduled_exams WHERE id = ?")
      .get(scheduleId) as { payload_json: string } | undefined;
    if (!row?.payload_json) {
      return res.status(404).json({ error: "Scheduled examination not found." });
    }
    const existing = JSON.parse(row.payload_json) as IndividualScheduledExam;

    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !isSupervisor || !actor) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only authorized Academy leaders or examiners can update examination schedules or publish results.",
      });
    }

    const action = String(req.body?.action || "RESCHEDULE").toUpperCase();
    const nowIso = new Date().toISOString();

    if (action === "RESCHEDULE") {
      const nextDate = String(req.body?.examDate || existing.examDate).trim();
      const nextOpen = String(req.body?.openingTimeIso || existing.openingTimeIso).trim();
      const nextClose = String(req.body?.closingTimeIso || existing.closingTimeIso).trim();
      const reason = String(req.body?.reason || "Individual exam reschedule").trim().slice(0, 300);

      existing.rescheduleHistory = [
        {
          rescheduledAtIso: nowIso,
          rescheduledByName: actor.fullName,
          previousExamDate: existing.examDate,
          newExamDate: nextDate,
          previousOpeningTimeIso: existing.openingTimeIso,
          newOpeningTimeIso: nextOpen,
          previousClosingTimeIso: existing.closingTimeIso,
          newClosingTimeIso: nextClose,
          reason,
        },
        ...(existing.rescheduleHistory || []),
      ];
      existing.examDate = nextDate;
      existing.openingTimeIso = nextOpen;
      existing.closingTimeIso = nextClose;
      existing.status = "RESCHEDULED";
      existing.updatedAtIso = nowIso;

      recordTimelineEvent({
        learnerId: existing.learnerId,
        eventType: "EXAM_RESCHEDULED",
        title: `Examination Rescheduled: ${existing.examTitle}`,
        description: `New date: ${nextDate} · ${reason}`,
        actorUid: actor.uid,
        actorName: actor.fullName,
        actorRole: actor.role,
        occurredAtIso: nowIso,
      });

      notifyAcademyUser({
        userId: existing.learnerId,
        title: `Exam Rescheduled: ${existing.examTitle}`,
        message: `Your new examination date is ${nextDate}. Reason: ${reason}`,
        category: "ACADEMY_EXAM_RESCHEDULED",
      });
    } else if (action === "APPROVE_RETAKE") {
      existing.attemptsAllowed = Math.max(existing.attemptsAllowed + 1, existing.attemptsUsed + 1);
      existing.retakeApprovedBy = actor.fullName;
      existing.retakeApprovedAtIso = nowIso;
      existing.status = "OPEN";
      existing.updatedAtIso = nowIso;

      recordTimelineEvent({
        learnerId: existing.learnerId,
        eventType: "EXAM_RETAKE_APPROVED",
        title: `Approved Retake Granted: ${existing.examTitle}`,
        description: `Attempts allowed increased to ${existing.attemptsAllowed} by ${actor.fullName}`,
        actorUid: actor.uid,
        actorName: actor.fullName,
        actorRole: actor.role,
        occurredAtIso: nowIso,
      });

      notifyAcademyUser({
        userId: existing.learnerId,
        title: `Exam Retake Approved: ${existing.examTitle}`,
        message: `${actor.fullName} granted an approved retake attempt. Open My Learning Plan to sit your exam.`,
        category: "ACADEMY_EXAM_RETAKE",
      });
    } else if (action === "PUBLISH_RESULT") {
      const latestAttempt = existing.attemptHistory?.[0];
      if (!latestAttempt && req.body?.scorePct === undefined) {
        return res.status(400).json({ error: "No submitted attempt or score provided to publish." });
      }
      const finalScore =
        req.body?.scorePct !== undefined
          ? Math.max(0, Math.min(100, Math.round(Number(req.body.scorePct))))
          : Number(latestAttempt?.scorePct ?? existing.latestScorePct ?? 0);
      const passed = finalScore >= existing.passMarkPct;

      if (latestAttempt && !latestAttempt.locked) {
        latestAttempt.scorePct = finalScore;
        latestAttempt.passed = passed;
        latestAttempt.gradedByName = actor.fullName;
        latestAttempt.gradedAtIso = nowIso;
        latestAttempt.feedbackNote = req.body?.feedbackNote ? String(req.body.feedbackNote).trim().slice(0, 500) : latestAttempt.feedbackNote;
        latestAttempt.locked = true;
      }

      existing.latestScorePct = finalScore;
      existing.passed = passed;
      existing.resultPublished = true;
      existing.status = "GRADED";
      existing.updatedAtIso = nowIso;

      if (passed) {
        const cert = getOrCreateCertRecord(existing.learnerId);
        const tierDef = ACADEMY_TIERS.find((t) => t.tierId === existing.tierId) || ACADEMY_TIERS[0];
        if (!cert.passedTiers.includes(existing.tierId)) {
          cert.passedTiers.push(existing.tierId);
        }
        if (!cert.earnedBadges.includes(tierDef.badgeCode)) {
          cert.earnedBadges.push(tierDef.badgeCode);
        }
        cert.highestCertifiedLevel = Math.max(cert.highestCertifiedLevel || 0, tierDef.tierNumber) as any;
        saveCertRecord(cert);

        const plan = getOrCreateIndividualPlan(existing.learnerId, cert);
        if (plan.learnerType === "STAFF") {
          plan.staffDates.certificationDates[existing.tierId] = nowIso.slice(0, 10);
        }
        saveIndividualPlan(plan);
      }

      recordTimelineEvent({
        learnerId: existing.learnerId,
        eventType: "EXAM_RESULT_PUBLISHED",
        title: `Examination Result Published: ${existing.examTitle}`,
        description: `Score: ${finalScore}% (${passed ? "Passed" : "Not Passed"}) · Published by ${actor.fullName}`,
        actorUid: actor.uid,
        actorName: actor.fullName,
        actorRole: actor.role,
        occurredAtIso: nowIso,
      });

      notifyAcademyUser({
        userId: existing.learnerId,
        title: `Exam Result Published: ${existing.examTitle}`,
        message: `You scored ${finalScore}% (Pass mark: ${existing.passMarkPct}%). Status: ${
          passed ? "PASSED" : "Not yet passed"
        }.`,
        category: "ACADEMY_EXAM_RESULT",
      });
    } else {
      return res.status(400).json({ error: "Unsupported examination action." });
    }

    db.prepare(`
      UPDATE academy_scheduled_exams
      SET exam_date = ?, status = ?, payload_json = ?, updated_at_iso = ?
      WHERE id = ?
    `).run(existing.examDate, existing.status, JSON.stringify(existing), nowIso, existing.id);
    void adminDb.collection("academy_scheduled_exams").doc(existing.id).set(existing, { merge: true }).catch(() => {});

    recordServerAuditLog({
      actor,
      action: `ACADEMY_EXAM_${action}`,
      targetId: existing.id,
      details: `${existing.examTitle} for ${existing.learnerName}: ${action}`,
    });

    res.json({ success: true, exam: existing });
  });

  app.post("/api/academy/individual/exams/:scheduleId/submit", async (req, res) => {
    const scheduleId = String(req.params.scheduleId || "").trim();
    const row = db
      .prepare("SELECT payload_json FROM academy_scheduled_exams WHERE id = ?")
      .get(scheduleId) as { payload_json: string } | undefined;
    if (!row?.payload_json) {
      return res.status(404).json({ error: "Scheduled examination not found." });
    }
    const existing = JSON.parse(row.payload_json) as IndividualScheduledExam;

    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !actor || (!isSupervisor && actor.uid !== existing.learnerId)) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "You can only submit examinations assigned to your own learning plan.",
      });
    }

    if (!existing.eligibilityVerified) {
      return res.status(403).json({
        error: "NOT_ELIGIBLE",
        message: "Your eligibility for this examination has not been verified yet.",
      });
    }

    if (existing.attemptsUsed >= existing.attemptsAllowed) {
      return res.status(403).json({
        error: "NO_ATTEMPTS_REMAINING",
        message: "All examination attempts have been used. Request an approved retake from the Head of Academy.",
      });
    }

    const nowMs = Date.now();
    const openMs = Date.parse(existing.openingTimeIso);
    const closeMs = Date.parse(existing.closingTimeIso);
    if (!isSupervisor && !Number.isNaN(openMs) && nowMs < openMs) {
      return res.status(423).json({
        error: "EXAM_NOT_OPEN_YET",
        message: `This exam opens at ${existing.openingTimeIso}.`,
      });
    }
    if (!isSupervisor && !Number.isNaN(closeMs) && nowMs > closeMs) {
      return res.status(423).json({
        error: "EXAM_WINDOW_CLOSED",
        message: "Your examination closing time has passed. Contact the Head of Academy to reschedule.",
      });
    }

    const submittedAnswers = (req.body?.answers || {}) as Record<string, string>;
    const nowIso = new Date(nowMs).toISOString();
    let scorePct: number | null = null;
    let passed: boolean | null = null;

    if (existing.examType === "THEORY_EXAM" || existing.examType === "FINAL_CERTIFICATION") {
      const qRows = db
        .prepare("SELECT payload_json FROM academy_questions_tiered WHERE tier_id = ?")
        .all(existing.tierId) as { payload_json: string }[];
      const questions = qRows.map((r) => JSON.parse(r.payload_json));
      if (questions.length > 0 && Object.keys(submittedAnswers).length > 0) {
        let correct = 0;
        for (const q of questions) {
          if (String(submittedAnswers[q.id] || "").toUpperCase() === q.correctOptionKey) {
            correct += 1;
          }
        }
        scorePct = Math.round((correct / questions.length) * 100);
        passed = scorePct >= existing.passMarkPct;
      }
    }

    const attemptNumber = existing.attemptsUsed + 1;
    const submission = {
      attemptId: `SUB-${nowMs}`,
      attemptNumber,
      submittedAtIso: nowIso,
      answers: submittedAnswers,
      scorePct,
      passed,
      locked: true,
      feedbackNote: req.body?.submissionNote ? String(req.body.submissionNote).trim().slice(0, 500) : null,
    };

    existing.attemptsUsed = attemptNumber;
    existing.attemptHistory = [submission, ...(existing.attemptHistory || [])];
    existing.latestScorePct = scorePct;
    existing.passed = passed;
    existing.status = "SUBMITTED";
    existing.updatedAtIso = nowIso;

    db.prepare(`
      UPDATE academy_scheduled_exams
      SET status = ?, payload_json = ?, updated_at_iso = ?
      WHERE id = ?
    `).run(existing.status, JSON.stringify(existing), nowIso, existing.id);
    void adminDb.collection("academy_scheduled_exams").doc(existing.id).set(existing, { merge: true }).catch(() => {});

    recordTimelineEvent({
      learnerId: existing.learnerId,
      eventType: "EXAM_SUBMITTED",
      title: `Examination Submitted: ${existing.examTitle} (Attempt ${attemptNumber})`,
      description: `Submitted and locked for examiner review & result publication.`,
      actorUid: actor.uid,
      actorName: existing.learnerName,
      actorRole: actor.role,
      occurredAtIso: nowIso,
    });

    res.json({
      success: true,
      exam: {
        ...existing,
        latestScorePct: existing.resultPublished ? existing.latestScorePct : null,
        passed: existing.resultPublished ? existing.passed : null,
      },
      message: "Examination submitted and locked. Your examiner will publish your official result shortly.",
    });
  });

  app.post("/api/academy/individual/:userId/fast-track-enroll", async (req, res) => {
    const targetUserId = String(req.params.userId || "").trim().slice(0, 128);
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !isSupervisor || !actor) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only authorized Academy leaders can enroll learners in fast-track training.",
      });
    }

    const body = req.body || {};
    const nowIso = new Date().toISOString();
    const todayDate = nowIso.slice(0, 10);
    const sqlUser = db
      .prepare("SELECT full_name, email, role, created_at FROM users WHERE id = ? LIMIT 1")
      .get(targetUserId) as any;

    const cert = getOrCreateCertRecord(
      targetUserId,
      body.fullName || sqlUser?.full_name,
      body.currentRank,
      "STAFF"
    );
    const plan = getOrCreateIndividualPlan(targetUserId, cert);

    // Preserve existing employment joining date and employment status!
    if (body.vacsEmploymentJoiningDate && !plan.staffDates.vacsEmploymentJoiningDate) {
      plan.staffDates.vacsEmploymentJoiningDate = String(body.vacsEmploymentJoiningDate).trim();
    }
    if (body.employmentStatus) {
      plan.staffDates.employmentStatus = String(body.employmentStatus).toUpperCase() as any;
    }
    plan.learnerType = "STAFF";
    plan.learningPace = "FAST_TRACK";
    plan.staffDates.academyEnrolmentDate = String(body.academyEnrolmentDate || todayDate).trim();
    plan.staffDates.trainingStartDate = String(body.trainingStartDate || todayDate).trim();
    plan.staffDates.currentTrainingProgramme = String(
      body.programmeName || "Fast-Track VACS Staff Onboarding & Certification"
    ).trim();
    if (body.expectedCompletionDate) {
      plan.studentDates.expectedCompletionDate = String(body.expectedCompletionDate).trim();
    }
    if (body.assignedInstructorName) {
      plan.assignedInstructorName = String(body.assignedInstructorName).trim();
    }

    const reason = String(
      body.reason || "Fast-track individual enrolment for existing VACS staff"
    ).trim();
    plan.paceAssignedAtIso = nowIso;
    plan.paceAssignedByName = actor.fullName;
    plan.paceChangeReason = reason;
    plan.paceHistory = [
      {
        id: `PACE-${Date.now()}`,
        assignedAtIso: nowIso,
        assignedByUid: actor.uid,
        assignedByName: actor.fullName,
        previousPace: null,
        newPace: "FAST_TRACK",
        reason,
        revisedTargetCompletionDate: plan.studentDates.expectedCompletionDate || null,
      },
      ...(plan.paceHistory || []),
    ];

    saveIndividualPlan(plan);

    const evt = recordTimelineEvent({
      learnerId: targetUserId,
      eventType: "FAST_TRACK_ENROLLED",
      title: "Enrolled in Fast-Track Staff Training",
      description: `${plan.staffDates.currentTrainingProgramme} · Employment status preserved (${plan.staffDates.employmentStatus})`,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      occurredAtIso: nowIso,
    });

    notifyAcademyUser({
      userId: targetUserId,
      title: "Enrolled in Fast-Track VACS Training",
      message: `${actor.fullName} set up your individual Fast-Track plan starting ${plan.staffDates.trainingStartDate}. Open My Learning Plan to view your assigned lessons.`,
      category: "ACADEMY_FAST_TRACK_ENROLLED",
    });

    recordServerAuditLog({
      actor,
      action: "ACADEMY_FAST_TRACK_STAFF_ENROLLED",
      targetId: targetUserId,
      details: `Fast-track staff enrolment for ${plan.fullName} by ${actor.fullName}`,
    });

    res.json({ success: true, plan, timelineEvent: evt });
  });

  app.post("/api/academy/individual/:userId/deployment-clearance", async (req, res) => {
    const targetUserId = String(req.params.userId || "").trim().slice(0, 128);
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !isSupervisor || !actor) {
      return res.status(403).json({ error: "FORBIDDEN" });
    }

    const action = String(req.body?.action || "SUBMIT_FOR_CLEARANCE").toUpperCase();
    const cert = getOrCreateCertRecord(targetUserId);
    const plan = getOrCreateIndividualPlan(targetUserId, cert);
    const scheduledExams = listLearnerExams(targetUserId);
    const attendedPracticals = (
      db.prepare("SELECT * FROM academy_practical_bookings WHERE user_id = ?").all(targetUserId) as any[]
    ).filter((b) => b.status === "ATTENDED").length;

    const gate = evaluateFastTrackCertificationGate({
      cert,
      plan,
      scheduledExams,
      practicalAttendedCount: attendedPracticals,
    });
    const nowIso = new Date().toISOString();

    if (action === "SUBMIT_FOR_CLEARANCE") {
      if (!gate.canSubmitForClearance) {
        return res.status(400).json({
          error: "REQUIREMENTS_INCOMPLETE",
          missingRequirements: gate.missingRequirements,
          message: "Complete all required lessons and pass an official examination before submitting for clearance.",
        });
      }
      plan.deploymentClearanceStatus = "PENDING_RN_OR_ADMIN";
      plan.certificateEligibilityStatus = "AWAITING_RN_CLEARANCE";
      plan.deploymentSubmittedAtIso = nowIso;
      plan.deploymentSubmittedByName = actor.fullName;
      saveIndividualPlan(plan);

      recordTimelineEvent({
        learnerId: targetUserId,
        eventType: "DEPLOYMENT_CLEARANCE_SUBMITTED",
        title: "Training Completion Submitted for RN & Super Admin Clearance",
        description: `Submitted by ${actor.fullName} for certification and deployment approval.`,
        actorUid: actor.uid,
        actorName: actor.fullName,
        actorRole: actor.role,
        occurredAtIso: nowIso,
      });

      notifyAcademyUser({
        userId: targetUserId,
        title: "Training Record Submitted for Clearance",
        message: `${actor.fullName} sent your training completion record to the Registered Nurse and Super Admin for final clearance.`,
        category: "ACADEMY_CLEARANCE_SUBMITTED",
      });
      return res.json({ success: true, plan });
    }

    if (action === "APPROVE_DEPLOYMENT_CLEARANCE") {
      if (actor.role !== "RN" && !actor.isSuper && actor.role !== "SUPERADMIN") {
        return res.status(403).json({
          error: "RN_OR_SUPERADMIN_ONLY",
          message: "Only a Registered Nurse or Super Admin can approve final field deployment clearance.",
        });
      }
      if (!gate.canSubmitForClearance || (attendedPracticals < 1 && Number(cert.verifiedShiftsCount || 0) < 1)) {
        return res.status(400).json({
          error: "SAFETY_GATES_INCOMPLETE",
          missingRequirements: gate.missingRequirements,
          message: "Mandatory lessons, passed exam, and practical/verified shift checks must be complete before deployment clearance.",
        });
      }

      plan.deploymentClearanceStatus = "CLEARED";
      plan.certificateEligibilityStatus = "CERTIFIED";
      plan.deploymentClearedAtIso = nowIso;
      plan.deploymentClearedByName = actor.fullName;
      if (plan.learnerType === "STAFF") {
        plan.staffDates.fieldDeploymentDate = String(req.body?.fieldDeploymentDate || nowIso.slice(0, 10)).trim();
        plan.staffDates.employmentStatus = "DEPLOYED";
      } else {
        plan.studentDates.actualCompletionDate = plan.studentDates.actualCompletionDate || nowIso.slice(0, 10);
      }
      saveIndividualPlan(plan);

      recordTimelineEvent({
        learnerId: targetUserId,
        eventType: "CERTIFICATE_EARNED",
        title: "Cleared for Certification & Deployment",
        description: `Approved by ${actor.fullName} (${actor.role})`,
        actorUid: actor.uid,
        actorName: actor.fullName,
        actorRole: actor.role,
        occurredAtIso: nowIso,
      });

      notifyAcademyUser({
        userId: targetUserId,
        title: "Cleared for Certification & Field Deployment",
        message: `${actor.fullName} approved your final training clearance.`,
        category: "ACADEMY_DEPLOYMENT_CLEARED",
      });

      recordServerAuditLog({
        actor,
        action: "ACADEMY_DEPLOYMENT_CLEARED",
        targetId: targetUserId,
        details: `Approved certification & deployment clearance for ${plan.fullName}`,
      });
      return res.json({ success: true, plan });
    }

    return res.status(400).json({ error: "Unsupported clearance action." });
  });

  // =========================================================================
  // VACS ACADEMY LMS: HM WORKSPACE, STUDENT PORTAL, COHORTS, TIMETABLE,
  // ATTENDANCE, ASSIGNMENTS, ANNOUNCEMENTS, MESSAGES, CERTIFICATES & ONBOARDING
  // =========================================================================
  const getAcademyPolicySettings = (): AcademyPolicySettings => {
    const row = db
      .prepare("SELECT payload_json FROM academy_policy_settings WHERE id = 'global'")
      .get() as { payload_json?: string } | undefined;
    if (row?.payload_json) {
      try {
        const parsed = JSON.parse(row.payload_json);
        return {
          ...DEFAULT_ACADEMY_POLICY_SETTINGS,
          ...parsed,
          programmes: {
            ...DEFAULT_PROGRAMME_POLICIES,
            ...(parsed?.programmes || {}),
          },
        };
      } catch {
        // fallback
      }
    }
    return DEFAULT_ACADEMY_POLICY_SETTINGS;
  };

  const recordAcademyAudit = (params: {
    actor: VerifiedActorContext;
    action: string;
    summary: string;
    targetId?: string;
  }) => {
    const id = `ACA-AUD-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const occurredAtIso = new Date().toISOString();
    const entry = {
      id,
      actorUid: params.actor.uid,
      actorName: params.actor.fullName,
      actorRole: params.actor.role,
      action: params.action,
      summary: params.summary,
      targetId: params.targetId || null,
      occurredAtIso,
    };
    db.prepare(`
      INSERT INTO academy_audit_logs (id, actor_uid, actor_name, action, summary, occurred_at_iso, payload_json)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, entry.actorUid, entry.actorName, entry.action, entry.summary, occurredAtIso, JSON.stringify(entry));
    void adminDb.collection("academy_audit_logs").doc(id).set(entry).catch(() => {});
    recordServerAuditLog({
      actor: params.actor,
      action: params.action,
      targetId: params.targetId || id,
      details: params.summary,
    });
    return entry;
  };

  const getLearnerFieldServiceMetrics = (userId: string) => {
    const shiftRows = db
      .prepare("SELECT status, clock_in_time, clock_out_time FROM shifts WHERE caregiver_id = ?")
      .all(userId) as any[];
    const completedShifts = shiftRows.filter((s) => String(s.status || "").toUpperCase() === "COMPLETED");
    let fieldHours = 0;
    for (const s of completedShifts) {
      if (s.clock_in_time && s.clock_out_time) {
        const hrs = Math.max(0, (Date.parse(s.clock_out_time) - Date.parse(s.clock_in_time)) / 3600000);
        fieldHours += Math.min(24, hrs || 8);
      } else {
        fieldHours += 8;
      }
    }
    const practicalAttended = (
      db.prepare("SELECT status FROM academy_practical_bookings WHERE user_id = ?").all(userId) as any[]
    ).filter((b) => b.status === "ATTENDED").length;

    const certRow = db.prepare("SELECT * FROM user_certifications WHERE user_id = ?").get(userId) as any;
    const cert = certRow ? mapCertRow(certRow) : null;
    const verifiedShiftsCount = Math.max(completedShifts.length, Number(cert?.verifiedShiftsCount || 0));
    const verifiedFieldHours = Math.round(Math.max(fieldHours, verifiedShiftsCount * 8));

    const attRows = db
      .prepare("SELECT status FROM academy_attendance WHERE student_id = ?")
      .all(userId) as any[];
    const attendancePct: number | null =
      attRows.length > 0
        ? Math.round(
            (attRows.filter((a) => ["PRESENT", "LATE"].includes(String(a.status).toUpperCase())).length /
              attRows.length) *
              100
          )
        : null;

    return {
      verifiedShiftsCount,
      verifiedFieldHours,
      practicalAttendedCount: practicalAttended,
      attendancePct,
      attendanceSessionsCount: attRows.length,
    };
  };

  app.get("/api/academy/hm/overview", async (req, res) => {
    const { verified, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !isSupervisor) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Head of Academy, Instructors, Registered Nurses, or Super Admin can access Academy operations.",
      });
    }

    await syncFirestoreAcademyToSqlite();

    const policy = getAcademyPolicySettings();
    const userRows = db
      .prepare("SELECT id, email, full_name, role, status, branch_id, tier, created_at FROM users")
      .all() as any[];
    const studentUsers = userRows.filter((u) => {
      const r = String(u.role || "").toUpperCase();
      const emailLower = String(u.email || "").toLowerCase().trim();
      if (emailLower === "princewill.iwuoha@gmail.com" || u.id === "admin-1") return false;
      return ["ACADEMY_STUDENT", "CAREGIVER", "STAFF", "RN", "INSTRUCTOR", "ACADEMY_INSTRUCTOR", "HR", "HM", "HEAD_MASTER", "COORDINATOR", "ADMIN"].includes(r);
    });
    for (const u of studentUsers) {
      getOrCreateCertRecord(
        String(u.id),
        u.full_name || u.email,
        u.tier || undefined,
        String(u.role).toUpperCase() === "ACADEMY_STUDENT" ? "PUBLIC" : "STAFF"
      );
    }

    const certRows = db.prepare("SELECT * FROM user_certifications ORDER BY updated_at_iso DESC").all() as any[];
    const cohorts = (db.prepare("SELECT payload_json FROM academy_cohorts ORDER BY created_at_iso DESC").all() as any[])
      .map((r) => JSON.parse(r.payload_json));
    const applications = (db.prepare("SELECT payload_json FROM academy_applications ORDER BY submitted_at_iso DESC").all() as any[])
      .map((r) => JSON.parse(r.payload_json));
    const instructors = (db.prepare("SELECT payload_json FROM academy_instructors").all() as any[])
      .map((r) => JSON.parse(r.payload_json));
    const sessions = (db.prepare("SELECT payload_json FROM academy_sessions ORDER BY session_date ASC").all() as any[])
      .map((r) => JSON.parse(r.payload_json));
    const attendanceRows = (db.prepare("SELECT payload_json FROM academy_attendance ORDER BY marked_at_iso DESC").all() as any[])
      .map((r) => JSON.parse(r.payload_json));
    const assignments = (db.prepare("SELECT payload_json FROM academy_assignments ORDER BY due_date_iso ASC").all() as any[])
      .map((r) => JSON.parse(r.payload_json));
    const submissions = (db.prepare("SELECT payload_json FROM academy_submissions ORDER BY submitted_at_iso DESC").all() as any[])
      .map((r) => JSON.parse(r.payload_json));
    const announcements = (db.prepare("SELECT payload_json FROM academy_announcements ORDER BY created_at_iso DESC LIMIT 20").all() as any[])
      .map((r) => JSON.parse(r.payload_json));
    const auditLogs = (db.prepare("SELECT payload_json FROM academy_audit_logs ORDER BY occurred_at_iso DESC LIMIT 40").all() as any[])
      .map((r) => JSON.parse(r.payload_json));
    const certMints = (db.prepare("SELECT * FROM academy_certificates ORDER BY issued_at_iso DESC").all() as any[]);
    const staffApps = (
      db.prepare("SELECT id, email, status, role, payload_json, COALESCE(created_at, created_at_iso) AS created_at FROM applications").all() as any[]
    ).map((a) => {
      let sourceAcademyUserId: string | null = null;
      try {
        const parsed = a.payload_json ? JSON.parse(a.payload_json) : null;
        if (parsed?.sourceAcademyUserId) {
          sourceAcademyUserId = String(parsed.sourceAcademyUserId).trim();
        }
      } catch {
        sourceAcademyUserId = null;
      }
      return { ...a, sourceAcademyUserId };
    });

    const nowMs = Date.now();
    const programmeBreakdown: Record<ProgrammeCode, number> = { HCA: 0, PCA: 0, SCA_I: 0, SCA_II: 0 };
    const atRiskStudents: any[] = [];
    const learnersSummary: any[] = [];
    let completionSum = 0;

    for (const row of certRows) {
      const cert = mapCertRow(row);
      const userRec = userRows.find((u) => String(u.id) === cert.userId);
      const emailLower = String(userRec?.email || "").toLowerCase().trim();
      if (cert.userId === "admin-1" || emailLower === "princewill.iwuoha@gmail.com") continue;
      const plan = getOrCreateIndividualPlan(cert.userId, cert);
      const classAssignments = listLearnerAssignments(cert.userId);
      const scheduledExams = listLearnerExams(cert.userId);
      const fieldMetrics = getLearnerFieldServiceMetrics(cert.userId);
      const progressPct = deriveIndividualProgressPct({
        cert,
        classAssignments,
        totalCatalogCourses: TIERED_ACADEMY_COURSES.length,
      });
      completionSum += progressPct;

      const status = deriveTrainingTrackerStatus({
        cert,
        plan,
        classAssignments,
        scheduledExams,
        nowMs,
      });

      const rankKey: ProgrammeCode =
        cert.currentRank === "HCA" || cert.currentRank === "SCA_I" || cert.currentRank === "SCA_II"
          ? cert.currentRank
          : "PCA";
      programmeBreakdown[rankKey] += 1;

      const studentSubs = submissions.filter((s) => s.studentId === cert.userId);
      const missingCount = Math.max(0, assignments.length - studentSubs.length);
      const riskReasons: string[] = [];
      if (
        fieldMetrics.attendanceSessionsCount > 0 &&
        fieldMetrics.attendancePct !== null &&
        fieldMetrics.attendancePct < policy.atRiskAttendanceThresholdPct
      ) {
        riskReasons.push(`Low attendance (${fieldMetrics.attendancePct}%)`);
      }
      if (status === "OVERDUE") {
        riskReasons.push("Overdue learning schedule");
      }
      if (missingCount >= policy.atRiskMissingAssignmentsCount) {
        riskReasons.push(`${missingCount} pending assignments`);
      }
      if (riskReasons.length > 0) {
        atRiskStudents.push({
          userId: cert.userId,
          fullName: plan.fullName || cert.caregiverName || cert.userId,
          programmeCode: rankKey,
          attendancePct: fieldMetrics.attendancePct,
          progressPct,
          reasons: riskReasons,
        });
      }

      const staffRoleNorm = String(userRec?.role || "").toUpperCase();
      const isActiveStaff =
        plan.learnerType === "STAFF" ||
        (Boolean(userRec) &&
          ["CAREGIVER", "STAFF", "RN", "INSTRUCTOR", "ACADEMY_INSTRUCTOR", "HR", "HM", "HEAD_MASTER", "COORDINATOR", "ADMIN", "SUPERVISOR"].includes(staffRoleNorm) &&
          !["SUSPENDED", "INACTIVE", "REJECTED"].includes(String(userRec.status || "active").toUpperCase()));
      const hasIssuedCert = Object.values(cert.certificates || {}).some((c: any) => Boolean(c?.superAdminApproved));
      const isGraduate = cert.passedTiers.length > 0 || plan.certificateEligibilityStatus === "CERTIFIED";
      const lifecycleStage = isActiveStaff
        ? "ACTIVE_VACS_STAFF"
        : hasIssuedCert
        ? "CERTIFICATE_HOLDER"
        : isGraduate
        ? "TRAINING_GRADUATE"
        : "STUDENT";

      const userEmailLower = String(userRec?.email || "").trim().toLowerCase();
      const planEmailLower = String(plan.email || "").trim().toLowerCase();
      const matchedOnboardingApp = staffApps.find((a) => {
        const appEmailLower = String(a.email || "").trim().toLowerCase();
        if (a.sourceAcademyUserId && a.sourceAcademyUserId === cert.userId) return true;
        if (String(a.id || "").includes(cert.userId)) return true;
        if (userEmailLower && appEmailLower === userEmailLower) return true;
        if (planEmailLower && appEmailLower === planEmailLower) return true;
        return false;
      });
      const onboardingTransferred = Boolean(matchedOnboardingApp);

      learnersSummary.push({
        userId: cert.userId,
        fullName: plan.fullName || cert.caregiverName || userRec?.full_name || cert.userId,
        email: plan.email || userRec?.email || null,
        learnerType: plan.learnerType,
        staffRole: userRec?.role ? String(userRec.role).toUpperCase() : plan.learnerType === "STAFF" ? "STAFF" : "ACADEMY_STUDENT",
        lifecycleStage,
        onboardingTransferred,
        onboardingApplicationId: matchedOnboardingApp?.id || null,
        onboardingStatus: matchedOnboardingApp?.status || null,
        programmeCode: rankKey,
        programmeName: plan.programmeName,
        learningPace: plan.learningPace,
        trainingStatus: status,
        progressPct,
        attendancePct: fieldMetrics.attendancePct,
        verifiedFieldHours: fieldMetrics.verifiedFieldHours,
        verifiedShiftsCount: fieldMetrics.verifiedShiftsCount,
        assignedInstructorName: plan.assignedInstructorName,
        dateJoined: getPrimaryJoiningDate(plan),
        enrolledAtIso: cert.enrolledAtIso,
        certificatesCount: Object.keys(cert.certificates || {}).length,
      });
    }

    const activeAttendancePct: number | null =
      attendanceRows.length > 0
        ? Math.round(
            (attendanceRows.filter((a) => ["PRESENT", "LATE"].includes(String(a.status).toUpperCase())).length /
              attendanceRows.length) *
              100
          )
        : null;

    const pendingSubmissions = submissions.filter((s) => s.status === "SUBMITTED").length;
    const pendingCertReviews = certMints.filter((c) => Number(c.super_admin_approved || 0) === 0).length;

    res.json({
      kpis: {
        totalStudents: learnersSummary.length,
        activeStudents: learnersSummary.filter((l) => l.trainingStatus !== "NOT_YET_STARTED").length,
        inactiveStudents: learnersSummary.filter((l) => l.trainingStatus === "NOT_YET_STARTED").length,
        pendingApplications: applications.filter((a) => ["PENDING", "UNDER_REVIEW"].includes(a.status)).length,
        activeCohorts: cohorts.filter((c) => c.status === "ACTIVE").length,
        availableInstructors: instructors.filter((i) => i.status === "ACTIVE").length,
        totalCourses: TIERED_ACADEMY_COURSES.length,
        attendanceRatePct: activeAttendancePct,
        courseCompletionRatePct: learnersSummary.length > 0 ? Math.round(completionSum / learnersSummary.length) : null,
        pendingAssignments: pendingSubmissions,
        atRiskCount: atRiskStudents.length,
        pendingCertificates: pendingCertReviews,
      },
      programmeBreakdown,
      recentEnrollments: learnersSummary.slice(0, 6),
      upcomingSessions: sessions.slice(0, 6),
      atRiskStudents: atRiskStudents.slice(0, 10),
      latestActivities: auditLogs.slice(0, 8),
      learnersSummary,
      announcements,
      policy,
    });
  });

  // ------------------------------------------------------------------------
  // HM / HEAD OF ACADEMY — TUITION PAYMENTS LEDGER & UNPAID STUDENT REMINDERS
  // ------------------------------------------------------------------------
  const isHmOrSuperActor = (actor: VerifiedActorContext | null): boolean => {
    if (!actor) return false;
    if (actor.isSuper || actor.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com") {
      return true;
    }
    const r = String(actor.role || "").toUpperCase();
    return r === "HM" || r === "HEAD_MASTER" || r === "SUPER_ADMIN" || r === "SUPERADMIN";
  };

  const buildAcademyPaymentReminderText = (params: {
    studentName: string;
    balanceRemainingNgn: number;
    pendingPenaltyNgn: number;
    unpaidLevels: number[];
    customMessage?: string;
  }): string => {
    const firstName = String(params.studentName || "Student").trim().split(/\s+/)[0] || "Student";
    const totalDue = Math.max(0, Number(params.balanceRemainingNgn || 0) + Number(params.pendingPenaltyNgn || 0));
    const levelText =
      params.unpaidLevels.length === 4
        ? "Levels 1 to 4 (Full Program)"
        : params.unpaidLevels.length > 0
          ? `Level${params.unpaidLevels.length === 1 ? "" : "s"} ${params.unpaidLevels.join(", ")}`
          : "your pending fee";
    const lines = [
      `Hello ${firstName},`,
      "",
      `This is a friendly reminder from the VACS E-Academy Head Master's office.`,
    ];
    if (params.balanceRemainingNgn > 0) {
      lines.push(
        `Your school tuition for ${levelText} is still pending: ₦${Math.round(params.balanceRemainingNgn).toLocaleString("en-NG")}.`
      );
    }
    if (params.pendingPenaltyNgn > 0) {
      lines.push(
        `There is also a pending fee of ₦${Math.round(params.pendingPenaltyNgn).toLocaleString("en-NG")}.`
      );
    }
    if (totalDue > 0) {
      lines.push(`Total due: ₦${Math.round(totalDue).toLocaleString("en-NG")}.`);
    }
    if (params.customMessage?.trim()) {
      lines.push("", params.customMessage.trim());
    }
    lines.push(
      "",
      "You can pay online or upload your bank transfer proof here:",
      "https://visitingangels.com.ng/portal/student/tuition",
      "",
      "Need help? Reply to academy@visitingangels.com.ng.",
      "— VACS E-Academy Office · Care Dignity Always"
    );
    return lines.join("\n");
  };

  app.get("/api/academy/hm/tuition-ledger", async (req, res) => {
    const { verified, actor } = await resolveAcademyActor(req);
    if (!verified || !isHmOrSuperActor(actor)) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only the Head Master (HM) or Super Admin can view school tuition payments and send reminders.",
      });
    }

    await syncFirestoreAcademyToSqlite();

    const tierPriceMap = new Map<number, number>();
    const tierLabelMap = new Map<string, string>();
    for (const t of ACADEMY_TIERS) {
      tierPriceMap.set(Number(t.tierNumber), Number(t.publicTuitionNgn || 0));
      tierLabelMap.set(t.tierId, t.title || `Level ${t.tierNumber}`);
    }
    tierLabelMap.set("FULL_PROGRAM", "Full Program (Levels 1–4)");

    const userRows = db
      .prepare("SELECT id, email, full_name, phone, role, status, created_at FROM users")
      .all() as any[];
    const userById = new Map<string, any>();
    for (const u of userRows) userById.set(String(u.id), u);

    const certRows = db.prepare("SELECT * FROM user_certifications ORDER BY updated_at_iso DESC").all() as any[];
    const certById = new Map<string, any>();
    for (const c of certRows) certById.set(String(c.user_id), c);

    const planRows = db.prepare("SELECT user_id, payload_json FROM academy_learner_plans").all() as any[];
    const planById = new Map<string, any>();
    for (const p of planRows) {
      try {
        planById.set(String(p.user_id), JSON.parse(p.payload_json));
      } catch {
        // ignore corrupt row
      }
    }

    const paymentRows = db
      .prepare("SELECT * FROM academy_tuition_payments ORDER BY COALESCE(verified_at_iso, created_at_iso) DESC")
      .all() as any[];

    const reminderRows = db
      .prepare("SELECT * FROM academy_payment_reminders ORDER BY sent_at_iso DESC LIMIT 200")
      .all() as any[];

    const reminderStatsByStudent = new Map<string, { count: number; lastAt: string }>();
    for (const r of reminderRows) {
      const key = String(r.student_uid);
      const prev = reminderStatsByStudent.get(key);
      if (!prev) {
        reminderStatsByStudent.set(key, { count: 1, lastAt: r.sent_at_iso });
      } else {
        prev.count += 1;
        if (r.sent_at_iso > prev.lastAt) prev.lastAt = r.sent_at_iso;
      }
    }

    // Track actual cleared payments per user
    const paidSumByUser = new Map<string, number>();
    const payments = paymentRows.map((p) => {
      const uid = String(p.user_id || "");
      const u = userById.get(uid);
      const cert = certById.get(uid);
      const plan = planById.get(uid);
      const amount = Math.max(0, Number(p.amount_ngn || 0));
      const statusUpper = String(p.status || "PENDING").toUpperCase();
      if (statusUpper === "PAID") {
        paidSumByUser.set(uid, (paidSumByUser.get(uid) || 0) + amount);
      }
      return {
        reference: p.reference,
        userId: uid,
        studentName: plan?.fullName || cert?.caregiver_name || u?.full_name || uid,
        studentEmail: plan?.email || u?.email || "",
        userType: String(cert?.user_type || (u?.role === "ACADEMY_STUDENT" ? "PUBLIC" : "STAFF")).toUpperCase(),
        tierId: p.tier_id,
        tierLabel: tierLabelMap.get(String(p.tier_id)) || `Level ${p.level_number || 1}`,
        levelNumber: Number(p.level_number || 0),
        amountNgn: amount,
        status: statusUpper,
        provider: p.provider || "PAYSTACK",
        paymentType: p.payment_type || "LEVEL",
        createdAtIso: p.created_at_iso,
        verifiedAtIso: p.verified_at_iso || null,
      };
    });

    const paidPayments = payments.filter((p) => p.status === "PAID");
    const totalCollectedNgn = paidPayments.reduce((sum, p) => sum + p.amountNgn, 0);

    // Academy-related bank transfer proofs
    const allProofs = db
      .prepare("SELECT * FROM manual_payment_proofs ORDER BY created_at_iso DESC LIMIT 150")
      .all() as any[];
    const academyProofs = allProofs
      .filter((pr) => {
        const t = String(pr.target_type || "").toUpperCase();
        const ref = String(pr.reference || "").toUpperCase();
        return (
          t.includes("ACADEMY") ||
          t.includes("TUITION") ||
          t.includes("SCHOOL") ||
          ref.startsWith("ACA-") ||
          ref.startsWith("VACS-ACA")
        );
      })
      .map((pr) => ({
        id: pr.id,
        reference: pr.reference,
        targetType: pr.target_type,
        payerId: pr.payer_id,
        payerName: pr.payer_name || pr.payer_email || pr.payer_id,
        payerEmail: pr.payer_email || "",
        payerPhone: pr.payer_phone || "",
        amountNgn: Math.max(0, Number(pr.amount_ngn || 0)),
        senderBankName: pr.sender_bank_name || "",
        senderAccountName: pr.sender_account_name || "",
        status: String(pr.status || "PENDING").toUpperCase(),
        notes: pr.notes || "",
        createdAtIso: pr.created_at_iso,
        verifiedAtIso: pr.verified_at_iso || null,
      }));
    const pendingProofs = academyProofs.filter((pr) => pr.status === "PENDING");
    const pendingProofsNgn = pendingProofs.reduce((sum, pr) => sum + pr.amountNgn, 0);

    // Evaluate pending vs fully paid PUBLIC students + staff waived count
    const pendingStudents: any[] = [];
    const paidStudents: any[] = [];
    const seenStudentIds = new Set<string>();
    let staffWaivedCount = 0;

    const evaluatePublicStudent = (uid: string, sourceHint?: any) => {
      if (!uid || seenStudentIds.has(uid)) return;
      const u = userById.get(uid);
      const cert = certById.get(uid);
      const plan = planById.get(uid);
      const email = String(plan?.email || u?.email || sourceHint?.email || "").trim().toLowerCase();
      if (email === "princewill.iwuoha@gmail.com" || uid === "admin-1") return;

      const userType = String(
        cert?.user_type ||
          plan?.learnerType ||
          (u?.role === "ACADEMY_STUDENT" ? "PUBLIC" : sourceHint ? "PUBLIC" : "STAFF")
      ).toUpperCase();
      if (userType === "STAFF") {
        staffWaivedCount += 1;
        seenStudentIds.add(uid);
        return;
      }

      seenStudentIds.add(uid);
      const paidLevels: number[] = (() => {
        try {
          const parsed = JSON.parse(cert?.paid_levels_json || "[]");
          return Array.isArray(parsed) ? parsed.map(Number).filter((n) => n >= 1 && n <= 4) : [];
        } catch {
          return [];
        }
      })();
      const fullPaid = Number(cert?.full_tuition_paid || 0) === 1 || paidLevels.length >= 4;
      const unpaidLevels = fullPaid ? [] : [1, 2, 3, 4].filter((lvl) => !paidLevels.includes(lvl));
      const balanceRemainingNgn = fullPaid
        ? 0
        : unpaidLevels.reduce((sum, lvl) => sum + (tierPriceMap.get(lvl) || 0), 0);
      const pendingPenaltyNgn = Math.max(0, Number(cert?.pending_penalty_ngn || 0));
      const amountPaidNgn =
        paidSumByUser.get(uid) ??
        (fullPaid
          ? FULL_PROGRAM_TUITION_NGN
          : paidLevels.reduce((sum, lvl) => sum + (tierPriceMap.get(lvl) || 0), 0));

      const fullName = String(
        plan?.fullName || cert?.caregiver_name || u?.full_name || sourceHint?.fullName || email || uid
      ).trim();
      const phone = String(plan?.phone || u?.phone || sourceHint?.phone || "").trim();
      const stats = reminderStatsByStudent.get(uid);

      if (!fullPaid || pendingPenaltyNgn > 0) {
        const paymentStatus =
          sourceHint && !cert && !u
            ? "APPLICATION_UNPAID"
            : fullPaid && pendingPenaltyNgn > 0
              ? "PENALTY_DUE"
              : paidLevels.length > 0
                ? "PARTIAL"
                : "UNPAID";
        pendingStudents.push({
          userId: uid,
          fullName,
          email,
          phone,
          paymentStatus,
          paidLevels,
          unpaidLevels,
          amountPaidNgn,
          balanceRemainingNgn,
          pendingPenaltyNgn,
          enrolledAtIso: cert?.enrolled_at_iso || u?.created_at || sourceHint?.submittedAtIso || null,
          remindersSentCount: stats?.count || 0,
          lastReminderAtIso: stats?.lastAt || null,
          reminderPreviewText: buildAcademyPaymentReminderText({
            studentName: fullName,
            balanceRemainingNgn,
            pendingPenaltyNgn,
            unpaidLevels,
          }),
        });
      } else {
        paidStudents.push({
          userId: uid,
          fullName,
          email,
          phone,
          paidLevels: fullPaid ? [1, 2, 3, 4] : paidLevels,
          amountPaidNgn,
          enrolledAtIso: cert?.enrolled_at_iso || u?.created_at || null,
        });
      }
    };

    for (const c of certRows) evaluatePublicStudent(String(c.user_id));
    for (const u of userRows) {
      if (String(u.role || "").toUpperCase() === "ACADEMY_STUDENT") {
        evaluatePublicStudent(String(u.id));
      }
    }

    // Also include unpaid Academy applications (PENDING / APPROVED) not yet linked to a student user row
    const appRows = db.prepare("SELECT payload_json FROM academy_applications ORDER BY submitted_at_iso DESC").all() as any[];
    for (const row of appRows) {
      try {
        const appObj = JSON.parse(row.payload_json);
        const st = String(appObj?.status || "").toUpperCase();
        if (!["PENDING", "UNDER_REVIEW", "APPROVED"].includes(st)) continue;
        const appEmail = String(appObj?.email || "").toLowerCase().trim();
        const existingUser = appEmail ? userRows.find((u) => String(u.email || "").toLowerCase().trim() === appEmail) : null;
        if (existingUser) {
          evaluatePublicStudent(String(existingUser.id), appObj);
        } else {
          evaluatePublicStudent(`app:${appObj.id}`, {
            fullName: appObj.fullName || appObj.applicantName || "Applicant",
            email: appObj.email || "",
            phone: appObj.phone || "",
            submittedAtIso: appObj.submittedAtIso || null,
          });
        }
      } catch {
        // ignore corrupt row
      }
    }

    const totalOutstandingNgn = pendingStudents.reduce(
      (sum, s) => sum + Number(s.balanceRemainingNgn || 0),
      0
    );
    const totalPendingPenaltiesNgn = pendingStudents.reduce(
      (sum, s) => sum + Number(s.pendingPenaltyNgn || 0),
      0
    );

    const remindersLog = reminderRows.slice(0, 50).map((r) => ({
      id: r.id,
      studentUid: r.student_uid,
      studentName: r.student_name,
      studentEmail: r.student_email || "",
      balanceDueNgn: Number(r.balance_due_ngn || 0),
      pendingPenaltyNgn: Number(r.pending_penalty_ngn || 0),
      channelEmail: Number(r.channel_email || 0) === 1,
      channelInApp: Number(r.channel_in_app || 0) === 1,
      emailStatus: r.email_status || null,
      emailError: r.email_error || null,
      sentByName: r.sent_by_name,
      sentAtIso: r.sent_at_iso,
    }));

    return res.json({
      summary: {
        totalCollectedNgn,
        paidPaymentsCount: paidPayments.length,
        pendingPaymentsCount: payments.filter((p) => p.status !== "PAID").length,
        pendingTransferProofsCount: pendingProofs.length,
        pendingTransferProofsNgn: pendingProofsNgn,
        unpaidStudentsCount: pendingStudents.filter((s) => s.paymentStatus === "UNPAID" || s.paymentStatus === "APPLICATION_UNPAID").length,
        partiallyPaidStudentsCount: pendingStudents.filter((s) => s.paymentStatus === "PARTIAL").length,
        penaltyDueStudentsCount: pendingStudents.filter((s) => s.paymentStatus === "PENALTY_DUE").length,
        totalPendingStudentsCount: pendingStudents.length,
        fullyPaidStudentsCount: paidStudents.length,
        totalOutstandingNgn,
        totalPendingPenaltiesNgn,
        staffWaivedCount,
        fullProgramTuitionNgn: FULL_PROGRAM_TUITION_NGN,
        remindersSentCount: reminderRows.length,
      },
      payments,
      pendingProofs: academyProofs,
      pendingStudents,
      paidStudents,
      remindersLog,
    });
  });

  app.post("/api/academy/hm/tuition-reminders", async (req, res) => {
    const { verified, actor } = await resolveAcademyActor(req);
    if (!verified || !isHmOrSuperActor(actor) || !actor) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only the Head Master (HM) or Super Admin can send school fee reminders.",
      });
    }

    const body = req.body || {};
    const rawIds: string[] = Array.isArray(body.studentIds)
      ? body.studentIds.map((x: any) => String(x || "").trim()).filter(Boolean)
      : [];
    const uniqueIds = Array.from(new Set(rawIds)).slice(0, 50);
    if (uniqueIds.length === 0) {
      return res.status(400).json({ error: "Please select at least one student to remind." });
    }
    const customMessage = String(body.customMessage || "").trim().slice(0, 600);
    const sendEmail = body.sendEmail !== false;
    const sendInApp = body.sendInApp !== false;

    if (!sendEmail && !sendInApp) {
      return res.status(400).json({ error: "Select at least one delivery option (In-App Message or Email)." });
    }

    const tierPriceMap = new Map<number, number>();
    for (const t of ACADEMY_TIERS) {
      tierPriceMap.set(Number(t.tierNumber), Number(t.publicTuitionNgn || 0));
    }

    const results: any[] = [];
    const nowIso = new Date().toISOString();

    for (const studentUid of uniqueIds) {
      let fullName = studentUid;
      let email = "";
      let phone = "";
      let unpaidLevels: number[] = [1, 2, 3, 4];
      let balanceRemainingNgn = FULL_PROGRAM_TUITION_NGN;
      let pendingPenaltyNgn = 0;

      if (studentUid.startsWith("app:")) {
        const appId = studentUid.slice(4);
        const appRow = db
          .prepare("SELECT payload_json FROM academy_applications WHERE id = ? LIMIT 1")
          .get(appId) as any;
        if (!appRow?.payload_json) {
          results.push({ studentUid, ok: false, error: "Application not found." });
          continue;
        }
        try {
          const appObj = JSON.parse(appRow.payload_json);
          fullName = String(appObj.fullName || appObj.applicantName || "Applicant").trim();
          email = String(appObj.email || "").trim().toLowerCase();
          phone = String(appObj.phone || "").trim();
        } catch {
          results.push({ studentUid, ok: false, error: "Application record could not be read." });
          continue;
        }
      } else {
        const cert = db.prepare("SELECT * FROM user_certifications WHERE user_id = ? LIMIT 1").get(studentUid) as any;
        const u = db.prepare("SELECT id, email, full_name, phone, role FROM users WHERE id = ? LIMIT 1").get(studentUid) as any;
        const planRow = db.prepare("SELECT payload_json FROM academy_learner_plans WHERE user_id = ? LIMIT 1").get(studentUid) as any;
        const plan = planRow?.payload_json ? (() => { try { return JSON.parse(planRow.payload_json); } catch { return null; } })() : null;

        if (!cert && !u) {
          results.push({ studentUid, ok: false, error: "Student record not found." });
          continue;
        }
        if (String(cert?.user_type || "").toUpperCase() === "STAFF") {
          results.push({ studentUid, ok: false, error: "Internal staff carry a ₦0 tuition waiver." });
          continue;
        }

        const paidLevels: number[] = (() => {
          try {
            const parsed = JSON.parse(cert?.paid_levels_json || "[]");
            return Array.isArray(parsed) ? parsed.map(Number).filter((n) => n >= 1 && n <= 4) : [];
          } catch {
            return [];
          }
        })();
        const fullPaid = Number(cert?.full_tuition_paid || 0) === 1 || paidLevels.length >= 4;
        unpaidLevels = fullPaid ? [] : [1, 2, 3, 4].filter((lvl) => !paidLevels.includes(lvl));
        balanceRemainingNgn = fullPaid
          ? 0
          : unpaidLevels.reduce((sum, lvl) => sum + (tierPriceMap.get(lvl) || 0), 0);
        pendingPenaltyNgn = Math.max(0, Number(cert?.pending_penalty_ngn || 0));
        if (balanceRemainingNgn === 0 && pendingPenaltyNgn === 0) {
          results.push({ studentUid, ok: false, error: "Student has already paid in full." });
          continue;
        }

        fullName = String(plan?.fullName || cert?.caregiver_name || u?.full_name || studentUid).trim();
        email = String(plan?.email || u?.email || "").trim().toLowerCase();
        phone = String(plan?.phone || u?.phone || "").trim();
      }

      const messageText = buildAcademyPaymentReminderText({
        studentName: fullName,
        balanceRemainingNgn,
        pendingPenaltyNgn,
        unpaidLevels,
        customMessage,
      });

      let inAppSaved = false;
      if (sendInApp && !studentUid.startsWith("app:")) {
        const msgId = `ACA-MSG-${Date.now()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
        const msgPayload = {
          id: msgId,
          senderUid: actor.uid,
          senderName: actor.fullName || "Head of Academy",
          senderRole: actor.role || "HM",
          recipientUid: studentUid,
          recipientName: fullName,
          studentId: studentUid,
          subject: "School Tuition Payment Reminder",
          body: messageText,
          createdAtIso: nowIso,
          read: false,
        };
        db.prepare(
          "INSERT INTO academy_messages (id, sender_uid, recipient_uid, student_id, created_at_iso, payload_json) VALUES (?, ?, ?, ?, ?, ?)"
        ).run(msgId, actor.uid, studentUid, studentUid, nowIso, JSON.stringify(msgPayload));
        void adminDb.collection("academy_messages").doc(msgId).set(msgPayload).catch(() => {});
        void adminDb
          .collection("notifications")
          .add({
            userId: studentUid,
            type: "TUITION_REMINDER",
            title: "VACS E-Academy Tuition Reminder",
            message: `Tuition balance pending: ₦${Math.round(balanceRemainingNgn + pendingPenaltyNgn).toLocaleString("en-NG")}. Tap to view payment options.`,
            text: messageText,
            branchId: "owerri",
            read: false,
            createdAt: nowIso,
          })
          .catch(() => {});
        inAppSaved = true;
      }

      let emailStatus: string | null = null;
      let emailError: string | null = null;
      if (sendEmail && email) {
        try {
          const emailRes = await zohoMail.sendEmail({
            senderEmail: "academy@visitingangels.com.ng",
            toEmail: email,
            toName: fullName,
            subject: "Friendly Reminder: VACS E-Academy Tuition Payment",
            bodyText: messageText,
            templateId: "academy_tuition_reminder",
            eventType: "ACADEMY_TUITION_REMINDER",
            triggeredBy: actor.email || actor.uid,
          });
          emailStatus = String(emailRes?.status || "QUEUED").toUpperCase();
          if (emailRes?.errorMessage) emailError = String(emailRes.errorMessage);
        } catch (err: any) {
          emailStatus = "FAILED";
          emailError = err?.message || "Email dispatch failed";
        }
      } else if (sendEmail && !email) {
        emailStatus = "NO_EMAIL";
      }

      const reminderId = `ACA-REM-${Date.now()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
      db.prepare(`
        INSERT INTO academy_payment_reminders (
          id, student_uid, student_name, student_email, student_phone,
          balance_due_ngn, pending_penalty_ngn, unpaid_levels_json,
          channel_email, channel_in_app, email_status, email_error,
          message_text, sent_by_uid, sent_by_name, sent_at_iso
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        reminderId,
        studentUid,
        fullName,
        email || null,
        phone || null,
        balanceRemainingNgn,
        pendingPenaltyNgn,
        JSON.stringify(unpaidLevels),
        sendEmail ? 1 : 0,
        inAppSaved ? 1 : 0,
        emailStatus,
        emailError,
        messageText,
        actor.uid,
        actor.fullName || actor.email || "Head of Academy",
        nowIso
      );

      recordAcademyAudit({
        actor,
        action: "TUITION_REMINDER_SENT",
        targetId: studentUid,
        summary: `Sent tuition reminder to ${fullName} (Due: ₦${Math.round(balanceRemainingNgn + pendingPenaltyNgn).toLocaleString("en-NG")}${emailStatus ? `, Email: ${emailStatus}` : ""}${inAppSaved ? ", In-App: SENT" : ""}).`,
      });

      results.push({
        studentUid,
        fullName,
        ok: true,
        inAppSaved,
        emailStatus,
        emailError,
        whatsappText: messageText,
      });
    }

    const okCount = results.filter((r) => r.ok).length;
    return res.json({
      success: okCount > 0,
      sentCount: okCount,
      failedCount: results.length - okCount,
      results,
    });
  });

  app.get("/api/academy/student/overview/:userId", async (req, res) => {
    const targetUserId = String(req.params.userId || "").trim().slice(0, 128);
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || (!isSupervisor && actor?.uid !== targetUserId)) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "You can only view your own student learning portal.",
      });
    }

    await syncFirestoreAcademyToSqlite();

    const cert = getOrCreateCertRecord(targetUserId);
    const plan = getOrCreateIndividualPlan(targetUserId, cert);
    const policy = getAcademyPolicySettings();
    const fieldMetrics = getLearnerFieldServiceMetrics(targetUserId);
    const cohorts = (db.prepare("SELECT payload_json FROM academy_cohorts").all() as any[]).map((r) => JSON.parse(r.payload_json));
    const sessions = (db.prepare("SELECT payload_json FROM academy_sessions ORDER BY session_date ASC").all() as any[])
      .map((r) => JSON.parse(r.payload_json))
      .filter((s) => !Array.isArray(s.learnerIds) || s.learnerIds.length === 0 || s.learnerIds.includes(targetUserId));
    const assignments = (db.prepare("SELECT payload_json FROM academy_assignments ORDER BY due_date_iso ASC").all() as any[])
      .map((r) => JSON.parse(r.payload_json))
      .filter((a) => !a.studentId || a.studentId === targetUserId);
    const submissions = (db.prepare("SELECT payload_json FROM academy_submissions WHERE student_id = ? ORDER BY submitted_at_iso DESC").all(targetUserId) as any[])
      .map((r) => JSON.parse(r.payload_json));
    const announcements = (db.prepare("SELECT payload_json FROM academy_announcements ORDER BY created_at_iso DESC LIMIT 10").all() as any[])
      .map((r) => JSON.parse(r.payload_json));
    const scheduledExams = listLearnerExams(targetUserId).map((e) =>
      e.resultPublished || isSupervisor
        ? e
        : { ...e, latestScorePct: null, passed: null }
    );

    const totalModules = TIERED_ACADEMY_COURSES.length;
    const completedModules = (cert.completedModuleIds || []).length;
    const inProgressModules = Object.values(cert.subjectProgress || {}).filter(
      (p) => (p.chaptersRead || []).length > 0 && !p.practicePassed
    ).length;
    const pendingModules = Math.max(0, totalModules - completedModules - inProgressModules);

    const assignedProgramme: ProgrammeCode =
      cert.currentRank === "HCA" || cert.currentRank === "SCA_I" || cert.currentRank === "SCA_II"
        ? cert.currentRank
        : "PCA";
    const activeCohort = cohorts.find((c) => c.programmeCode === assignedProgramme && c.status === "ACTIVE") || cohorts[0] || null;

    const heldRanks = (Object.values(cert.certificates || {}) as any[])
      .filter((c) => Boolean(c?.superAdminApproved))
      .map((c) => c.tierCode as ProgrammeCode);

    const bestExamScorePct = Math.max(
      0,
      ...(cert.recentAttempts || []).map((a) => Number(a.scorePct || 0)),
      ...scheduledExams.filter((e) => e.resultPublished).map((e) => Number(e.latestScorePct || 0))
    );

    const eligibilityByProgramme: Record<string, any> = {};
    (["HCA", "PCA", "SCA_I", "SCA_II"] as ProgrammeCode[]).forEach((code) => {
      const minted = Object.values(cert.certificates || {}).find((c: any) => c?.tierCode === code) as any;
      eligibilityByProgramme[code] = evaluateProgrammeCertificateEligibility({
        programmeCode: code,
        policy,
        courseCompletionPct: Math.round((completedModules / Math.max(1, totalModules)) * 100),
        bestAssessmentScorePct: minted?.scorePct ?? bestExamScorePct,
        attendancePct: fieldMetrics.attendancePct ?? 0,
        verifiedFieldHours: fieldMetrics.verifiedFieldHours,
        verifiedShiftsCount: fieldMetrics.verifiedShiftsCount,
        heldRanks,
        rnApproved: Boolean(minted?.rnApproved || cert.rnSignOffTier4),
        managementApproved: Boolean(minted?.coordinatorOrAdminApproved || cert.tier3PromotionApproved),
        superAdminApproved: Boolean(minted?.superAdminApproved),
        revoked: Boolean(minted?.revoked),
      });
    });

    res.json({
      student: {
        userId: targetUserId,
        fullName: plan.fullName || cert.caregiverName || actor?.fullName || "Academy Student",
        programmeCode: assignedProgramme,
        programmeName: plan.programmeName,
        cohort: activeCohort,
        learningPace: plan.learningPace,
      },
      progressSummary: {
        overallPct: Math.round((completedModules / Math.max(1, totalModules)) * 100),
        completed: completedModules,
        inProgress: inProgressModules,
        pending: pendingModules,
        totalModules,
      },
      fieldMetrics,
      upcomingSessions: sessions.slice(0, 6),
      assignments: assignments.map((a) => ({
        ...a,
        submission: submissions.find((s) => s.assignmentId === a.id) || null,
      })),
      scheduledExams,
      recentResults: (cert.recentAttempts || []).slice(0, 5),
      eligibilityByProgramme,
      announcements,
      policy,
    });
  });

  // Applications & Admissions
  app.get("/api/academy/applications", async (req, res) => {
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !actor) return res.status(403).json({ error: "FORBIDDEN" });
    await syncFirestoreAcademyToSqlite();
    const rows = (db.prepare("SELECT payload_json FROM academy_applications ORDER BY submitted_at_iso DESC").all() as any[])
      .map((r) => JSON.parse(r.payload_json));
    const filtered = isSupervisor
      ? rows
      : rows.filter((a) => a.applicantUid === actor.uid || String(a.email || "").toLowerCase() === actor.email);
    res.json({ applications: filtered });
  });

  app.post("/api/academy/applications", async (req, res) => {
    const body = req.body || {};
    const fullName = String(body.fullName || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const phone = String(body.phone || "").trim();
    const programmeCode = (["HCA", "PCA", "SCA_I", "SCA_II"].includes(String(body.programmeCode || "").toUpperCase())
      ? String(body.programmeCode).toUpperCase()
      : "PCA") as ProgrammeCode;
    if (!fullName || !email) {
      return res.status(400).json({ error: "Full name and email are required." });
    }
    const { actor, isSupervisor } = await resolveAcademyActor(req);
    const id = `ACA-APP-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const nowIso = new Date().toISOString();
    const autoEnroll = isSupervisor && Boolean(body.autoEnroll);
    const application = {
      id,
      fullName,
      email,
      phone,
      stateLga: String(body.stateLga || "Imo State").trim(),
      programmeCode,
      cohortId: body.cohortId || null,
      priorExperience: String(body.priorExperience || "").trim(),
      status: autoEnroll ? "ENROLLED" : "PENDING",
      applicantUid: body.applicantUid || actor?.uid || null,
      submittedAtIso: nowIso,
      reviewedBy: autoEnroll && actor ? actor.fullName : undefined,
      reviewedAtIso: autoEnroll ? nowIso : undefined,
    };
    db.prepare("INSERT INTO academy_applications (id, full_name, email, programme_code, status, payload_json, submitted_at_iso) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
      id, fullName, email, programmeCode, application.status, JSON.stringify(application), nowIso
    );
    void adminDb.collection("academy_applications").doc(id).set(application).catch(() => {});

    if (autoEnroll) {
      const studentUid = body.applicantUid || `student-${email.replace(/[^a-z0-9]/g, "-")}`;
      const cert = getOrCreateCertRecord(studentUid, fullName, programmeCode, "PUBLIC");
      const plan = getOrCreateIndividualPlan(studentUid, cert);
      plan.programmeName = DEFAULT_PROGRAMME_POLICIES[programmeCode].name;
      plan.studentDates.academyRegistrationDate = nowIso.slice(0, 10);
      plan.studentDates.academyJoiningDate = nowIso.slice(0, 10);
      plan.studentDates.programmeEnrolmentDate = nowIso.slice(0, 10);
      saveIndividualPlan(plan);
    }
    if (actor && isSupervisor) {
      recordAcademyAudit({
        actor,
        action: autoEnroll ? "ACADEMY_STUDENT_ENROLLED" : "ACADEMY_APPLICATION_CREATED",
        summary: `${autoEnroll ? "Registered & enrolled" : "Recorded application for"} ${fullName} (${programmeCode})`,
        targetId: id,
      });
    }
    res.json({ success: true, application });
  });

  app.patch("/api/academy/applications/:id", async (req, res) => {
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !isHeadOfAcademyActor(actor) && !(isSupervisor && actor?.role === "RN")) {
      return res.status(403).json({ error: "Only Head of Academy or Super Admin can review admissions." });
    }
    const id = String(req.params.id || "").trim();
    const row = db.prepare("SELECT payload_json FROM academy_applications WHERE id = ?").get(id) as any;
    if (!row) return res.status(404).json({ error: "Application not found." });
    const appRec = JSON.parse(row.payload_json);
    const nextStatus = String(req.body?.status || appRec.status).toUpperCase();
    const nowIso = new Date().toISOString();
    appRec.status = nextStatus;
    appRec.reviewerNote = String(req.body?.reviewerNote || appRec.reviewerNote || "").trim();
    appRec.reviewedBy = actor!.fullName;
    appRec.reviewedAtIso = nowIso;
    if (req.body?.cohortId) appRec.cohortId = req.body.cohortId;

    db.prepare("UPDATE academy_applications SET status = ?, payload_json = ? WHERE id = ?").run(
      nextStatus, JSON.stringify(appRec), id
    );
    void adminDb.collection("academy_applications").doc(id).set(appRec, { merge: true }).catch(() => {});

    if (nextStatus === "APPROVED" || nextStatus === "ENROLLED") {
      const studentUid = appRec.applicantUid || `student-${String(appRec.email).replace(/[^a-z0-9]/g, "-")}`;
      const cert = getOrCreateCertRecord(studentUid, appRec.fullName, appRec.programmeCode, "PUBLIC");
      const plan = getOrCreateIndividualPlan(studentUid, cert);
      plan.programmeName = DEFAULT_PROGRAMME_POLICIES[appRec.programmeCode as ProgrammeCode]?.name || plan.programmeName;
      plan.studentDates.academyRegistrationDate = plan.studentDates.academyRegistrationDate || appRec.submittedAtIso?.slice(0, 10) || nowIso.slice(0, 10);
      plan.studentDates.academyJoiningDate = plan.studentDates.academyJoiningDate || nowIso.slice(0, 10);
      plan.studentDates.programmeEnrolmentDate = nowIso.slice(0, 10);
      saveIndividualPlan(plan);
      recordTimelineEvent({
        learnerId: studentUid,
        eventType: "PROGRAMME_ENROLLED",
        title: `Enrolled in ${appRec.programmeCode} Programme`,
        description: `Approved by ${actor!.fullName}. Note: Enrolled as Academy Student (not auto-hired into VACS active staff).`,
        actorUid: actor!.uid,
        actorName: actor!.fullName,
        actorRole: actor!.role,
        occurredAtIso: nowIso,
      });
    }

    recordAcademyAudit({
      actor: actor!,
      action: `ACADEMY_APPLICATION_${nextStatus}`,
      summary: `${appRec.fullName} (${appRec.programmeCode}) marked ${nextStatus}`,
      targetId: id,
    });
    res.json({ success: true, application: appRec });
  });

  // Cohorts CRUD
  app.get("/api/academy/cohorts", async (req, res) => {
    const { verified } = await resolveAcademyActor(req);
    if (!verified) return res.status(403).json({ error: "Sign in required." });
    await syncFirestoreAcademyToSqlite();
    const cohorts = (db.prepare("SELECT payload_json FROM academy_cohorts ORDER BY created_at_iso DESC").all() as any[])
      .map((r) => JSON.parse(r.payload_json));
    res.json({ cohorts });
  });

  app.post("/api/academy/cohorts", async (req, res) => {
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !isSupervisor || !actor) return res.status(403).json({ error: "FORBIDDEN" });
    const body = req.body || {};
    const id = `COH-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const cohort = {
      id,
      name: String(body.name || "New Intake Group").trim(),
      programmeCode: (["HCA", "PCA", "SCA_I", "SCA_II"].includes(String(body.programmeCode).toUpperCase())
        ? String(body.programmeCode).toUpperCase()
        : "PCA") as ProgrammeCode,
      status: String(body.status || "ACTIVE").toUpperCase(),
      instructorId: String(body.instructorId || "INST-HM-LEAD"),
      instructorName: String(body.instructorName || actor.fullName),
      startDateIso: String(body.startDateIso || nowIso.slice(0, 10)),
      endDateIso: String(body.endDateIso || ""),
      capacity: Number(body.capacity || 25),
      description: String(body.description || "").trim(),
      createdAtIso: nowIso,
    };
    db.prepare("INSERT INTO academy_cohorts (id, name, programme_code, status, payload_json, created_at_iso) VALUES (?, ?, ?, ?, ?, ?)").run(
      id, cohort.name, cohort.programmeCode, cohort.status, JSON.stringify(cohort), nowIso
    );
    void adminDb.collection("academy_cohorts").doc(id).set(cohort).catch(() => {});
    recordAcademyAudit({ actor, action: "ACADEMY_COHORT_CREATED", summary: `Created cohort ${cohort.name} (${cohort.programmeCode})`, targetId: id });
    res.json({ success: true, cohort });
  });

  // Instructors CRUD
  app.get("/api/academy/instructors", async (req, res) => {
    const { verified } = await resolveAcademyActor(req);
    if (!verified) return res.status(403).json({ error: "Sign in required." });
    await syncFirestoreAcademyToSqlite();
    const instructors = (db.prepare("SELECT payload_json FROM academy_instructors").all() as any[])
      .map((r) => JSON.parse(r.payload_json));
    res.json({ instructors });
  });

  app.post("/api/academy/instructors", async (req, res) => {
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !isSupervisor || !actor) return res.status(403).json({ error: "FORBIDDEN" });
    const body = req.body || {};
    const id = `INST-${Date.now()}`;
    const inst = {
      id,
      userId: body.userId || null,
      fullName: String(body.fullName || "").trim(),
      email: String(body.email || "").trim().toLowerCase(),
      phone: String(body.phone || "").trim(),
      specialty: String(body.specialty || "Caregiver Practice & Safety").trim(),
      rankTitle: String(body.rankTitle || "Academy Instructor").trim(),
      assignedCourses: Array.isArray(body.assignedCourses) ? body.assignedCourses : [],
      status: String(body.status || "ACTIVE").toUpperCase(),
      createdAtIso: new Date().toISOString(),
    };
    if (!inst.fullName) return res.status(400).json({ error: "Instructor full name is required." });
    db.prepare("INSERT INTO academy_instructors (id, user_id, full_name, email, status, payload_json) VALUES (?, ?, ?, ?, ?, ?)").run(
      id, inst.userId, inst.fullName, inst.email, inst.status, JSON.stringify(inst)
    );
    void adminDb.collection("academy_instructors").doc(id).set(inst).catch(() => {});
    recordAcademyAudit({ actor, action: "ACADEMY_INSTRUCTOR_ADDED", summary: `Added instructor ${inst.fullName}`, targetId: id });
    res.json({ success: true, instructor: inst });
  });

  // Courses & Curriculum CRUD (augments seeded TIERED_ACADEMY_COURSES)
  app.get("/api/academy/courses", async (req, res) => {
    const { verified } = await resolveAcademyActor(req);
    if (!verified) return res.status(403).json({ error: "Sign in required." });
    const customRows = (db.prepare("SELECT payload_json FROM academy_courses_tiered").all() as any[]).map((r) => JSON.parse(r.payload_json));
    const mergedMap = new Map<string, any>();
    for (const c of TIERED_ACADEMY_COURSES) mergedMap.set(c.id, c);
    for (const c of customRows) if (c?.id) mergedMap.set(c.id, { ...(mergedMap.get(c.id) || {}), ...c });
    res.json({ courses: Array.from(mergedMap.values()) });
  });

  app.post("/api/academy/courses", async (req, res) => {
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !isSupervisor || !actor) return res.status(403).json({ error: "FORBIDDEN" });
    const body = req.body || {};
    const tierId = (["TIER_1", "TIER_2", "TIER_3", "TIER_4"].includes(String(body.tierId).toUpperCase())
      ? String(body.tierId).toUpperCase()
      : "TIER_1") as AcademyTierId;
    const tierNumber = tierId === "TIER_4" ? 4 : tierId === "TIER_3" ? 3 : tierId === "TIER_2" ? 2 : 1;
    const id = String(body.id || `custom-${Date.now()}`).trim();
    const course = {
      id,
      tierId,
      tierNumber,
      orderIndex: Number(body.orderIndex || 5),
      title: String(body.title || "").trim(),
      summary: String(body.summary || "").trim(),
      content: String(body.content || "").trim(),
      durationMins: Number(body.durationMins || 20),
      requiredRankLabel: String(body.requiredRankLabel || `Level ${tierNumber}`),
      nonMedicalGuardrail: String(body.nonMedicalGuardrail || "Observe, assist, and report non-medical care findings only."),
      keyChecklist: Array.isArray(body.keyChecklist) ? body.keyChecklist : [],
      isPublished: body.isPublished !== false,
    };
    if (!course.title) return res.status(400).json({ error: "Course title is required." });
    db.prepare(`
      INSERT OR REPLACE INTO academy_courses_tiered (id, tier_id, tier_number, order_index, title, summary, content, payload_json, updated_at_iso)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, tierId, tierNumber, course.orderIndex, course.title, course.summary, course.content, JSON.stringify(course), new Date().toISOString());
    void adminDb.collection("academy_courses").doc(id).set(course, { merge: true }).catch(() => {});
    recordAcademyAudit({ actor, action: "ACADEMY_COURSE_SAVED", summary: `Saved course module "${course.title}" (${tierId})`, targetId: id });
    res.json({ success: true, course });
  });

  // Class Timetable Sessions
  app.get("/api/academy/sessions", async (req, res) => {
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !actor) return res.status(403).json({ error: "Sign in required." });
    await syncFirestoreAcademyToSqlite();
    const sessions = (db.prepare("SELECT payload_json FROM academy_sessions ORDER BY session_date ASC").all() as any[])
      .map((r) => JSON.parse(r.payload_json))
      .filter((s) => isSupervisor || !Array.isArray(s.learnerIds) || s.learnerIds.length === 0 || s.learnerIds.includes(actor.uid));
    res.json({ sessions });
  });

  app.post("/api/academy/sessions", async (req, res) => {
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !isSupervisor || !actor) return res.status(403).json({ error: "FORBIDDEN" });
    const body = req.body || {};
    const id = `SES-${Date.now()}`;
    const session = {
      id,
      title: String(body.title || "").trim(),
      courseId: String(body.courseId || "t1-ethics-boundaries"),
      programmeCode: (["HCA", "PCA", "SCA_I", "SCA_II"].includes(String(body.programmeCode).toUpperCase())
        ? String(body.programmeCode).toUpperCase()
        : "PCA") as ProgrammeCode,
      cohortId: body.cohortId || null,
      cohortName: body.cohortName || null,
      instructorId: body.instructorId || null,
      instructorName: String(body.instructorName || actor.fullName),
      sessionDate: String(body.sessionDate || new Date().toISOString().slice(0, 10)),
      startTime: String(body.startTime || "10:00 AM"),
      endTime: String(body.endTime || "12:00 PM"),
      format: ["RECORDED", "LIVE", "INSTRUCTOR_LED"].includes(String(body.format).toUpperCase())
        ? String(body.format).toUpperCase()
        : "INSTRUCTOR_LED",
      locationOrLink: String(body.locationOrLink || "Owerri Training Hub").trim(),
      learnerIds: Array.isArray(body.learnerIds) ? body.learnerIds : [],
      status: "SCHEDULED",
      createdAtIso: new Date().toISOString(),
    };
    if (!session.title) return res.status(400).json({ error: "Session title is required." });
    db.prepare("INSERT INTO academy_sessions (id, title, programme_code, session_date, status, payload_json) VALUES (?, ?, ?, ?, ?, ?)").run(
      id, session.title, session.programmeCode, session.sessionDate, session.status, JSON.stringify(session)
    );
    void adminDb.collection("academy_sessions").doc(id).set(session).catch(() => {});
    recordAcademyAudit({ actor, action: "ACADEMY_SESSION_SCHEDULED", summary: `Scheduled "${session.title}" on ${session.sessionDate}`, targetId: id });
    res.json({ success: true, session });
  });

  // Attendance
  app.get("/api/academy/attendance", async (req, res) => {
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !actor) return res.status(403).json({ error: "Sign in required." });
    await syncFirestoreAcademyToSqlite();
    const rows = isSupervisor
      ? (db.prepare("SELECT payload_json FROM academy_attendance ORDER BY marked_at_iso DESC").all() as any[])
      : (db.prepare("SELECT payload_json FROM academy_attendance WHERE student_id = ? ORDER BY marked_at_iso DESC").all(actor.uid) as any[]);
    res.json({ attendance: rows.map((r) => JSON.parse(r.payload_json)) });
  });

  app.post("/api/academy/attendance", async (req, res) => {
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !isSupervisor || !actor) return res.status(403).json({ error: "FORBIDDEN" });
    const body = req.body || {};
    const sessionId = String(body.sessionId || "").trim();
    const studentId = String(body.studentId || "").trim();
    const status = String(body.status || "PRESENT").toUpperCase();
    if (!sessionId || !studentId || !["PRESENT", "ABSENT", "LATE", "EXCUSED"].includes(status)) {
      return res.status(400).json({ error: "sessionId, studentId, and valid attendance status are required." });
    }
    const id = `ATT-${sessionId}-${studentId}`;
    const nowIso = new Date().toISOString();
    const record = {
      id,
      sessionId,
      sessionTitle: String(body.sessionTitle || sessionId),
      sessionDate: String(body.sessionDate || nowIso.slice(0, 10)),
      studentId,
      studentName: String(body.studentName || studentId),
      programmeCode: body.programmeCode || "PCA",
      status,
      note: String(body.note || "").trim(),
      markedBy: actor.fullName,
      markedAtIso: nowIso,
    };
    db.prepare("INSERT OR REPLACE INTO academy_attendance (id, session_id, student_id, status, marked_at_iso, payload_json) VALUES (?, ?, ?, ?, ?, ?)").run(
      id, sessionId, studentId, status, nowIso, JSON.stringify(record)
    );
    void adminDb.collection("academy_attendance").doc(id).set(record, { merge: true }).catch(() => {});
    recordAcademyAudit({ actor, action: "ACADEMY_ATTENDANCE_MARKED", summary: `Marked ${record.studentName} as ${status} for ${record.sessionTitle}`, targetId: id });
    res.json({ success: true, record });
  });

  // Assignments & Student Submissions
  app.get("/api/academy/assignments", async (req, res) => {
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !actor) return res.status(403).json({ error: "Sign in required." });
    await syncFirestoreAcademyToSqlite();
    const assignments = (db.prepare("SELECT payload_json FROM academy_assignments ORDER BY due_date_iso ASC").all() as any[])
      .map((r) => JSON.parse(r.payload_json))
      .filter((a) => isSupervisor || !a.studentId || a.studentId === actor.uid);
    const submissions = isSupervisor
      ? (db.prepare("SELECT payload_json FROM academy_submissions ORDER BY submitted_at_iso DESC").all() as any[]).map((r) => JSON.parse(r.payload_json))
      : (db.prepare("SELECT payload_json FROM academy_submissions WHERE student_id = ? ORDER BY submitted_at_iso DESC").all(actor.uid) as any[]).map((r) => JSON.parse(r.payload_json));
    res.json({ assignments, submissions });
  });

  app.post("/api/academy/assignments", async (req, res) => {
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !isSupervisor || !actor) return res.status(403).json({ error: "FORBIDDEN" });
    const body = req.body || {};
    const id = `ASG-${Date.now()}`;
    const assignment = {
      id,
      title: String(body.title || "").trim(),
      courseId: String(body.courseId || "t1-ethics-boundaries"),
      programmeCode: (["HCA", "PCA", "SCA_I", "SCA_II"].includes(String(body.programmeCode).toUpperCase())
        ? String(body.programmeCode).toUpperCase()
        : "PCA") as ProgrammeCode,
      cohortId: body.cohortId || null,
      studentId: body.studentId || null,
      dueDateIso: String(body.dueDateIso || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)),
      instructions: String(body.instructions || "").trim(),
      maxScore: Number(body.maxScore || 100),
      status: "OPEN",
      createdBy: actor.fullName,
      createdAtIso: new Date().toISOString(),
    };
    if (!assignment.title) return res.status(400).json({ error: "Assignment title is required." });
    db.prepare("INSERT INTO academy_assignments (id, title, programme_code, due_date_iso, status, payload_json) VALUES (?, ?, ?, ?, ?, ?)").run(
      id, assignment.title, assignment.programmeCode, assignment.dueDateIso, assignment.status, JSON.stringify(assignment)
    );
    void adminDb.collection("academy_assignments").doc(id).set(assignment).catch(() => {});
    recordAcademyAudit({ actor, action: "ACADEMY_ASSIGNMENT_CREATED", summary: `Created assignment "${assignment.title}" (${assignment.programmeCode})`, targetId: id });
    res.json({ success: true, assignment });
  });

  app.post("/api/academy/submissions", async (req, res) => {
    const { verified, actor } = await resolveAcademyActor(req);
    if (!verified || !actor) return res.status(403).json({ error: "Sign in required." });
    const body = req.body || {};
    const assignmentId = String(body.assignmentId || "").trim();
    const submissionText = String(body.submissionText || "").trim();
    if (!assignmentId || !submissionText) {
      return res.status(400).json({ error: "assignmentId and your written response are required." });
    }
    const id = `SUB-${assignmentId}-${actor.uid}`;
    const nowIso = new Date().toISOString();
    const submission = {
      id,
      assignmentId,
      assignmentTitle: String(body.assignmentTitle || assignmentId),
      studentId: actor.uid,
      studentName: actor.fullName,
      submissionText,
      attachmentNote: String(body.attachmentNote || "").trim(),
      status: "SUBMITTED",
      scorePct: null,
      instructorFeedback: null,
      gradedBy: null,
      gradedAtIso: null,
      submittedAtIso: nowIso,
    };
    db.prepare("INSERT OR REPLACE INTO academy_submissions (id, assignment_id, student_id, status, submitted_at_iso, payload_json) VALUES (?, ?, ?, ?, ?, ?)").run(
      id, assignmentId, actor.uid, submission.status, nowIso, JSON.stringify(submission)
    );
    void adminDb.collection("academy_submissions").doc(id).set(submission, { merge: true }).catch(() => {});
    res.json({ success: true, submission });
  });

  app.patch("/api/academy/submissions/:id", async (req, res) => {
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !isSupervisor || !actor) {
      return res.status(403).json({ error: "Only Instructors, Head of Academy, or Supervisors can grade assignments." });
    }
    const id = String(req.params.id || "").trim();
    const row = db.prepare("SELECT payload_json FROM academy_submissions WHERE id = ?").get(id) as any;
    if (!row) return res.status(404).json({ error: "Submission not found." });
    const sub = JSON.parse(row.payload_json);
    const nowIso = new Date().toISOString();
    sub.scorePct = Math.max(0, Math.min(100, Number(req.body?.scorePct ?? 0)));
    sub.instructorFeedback = String(req.body?.instructorFeedback || "").trim();
    sub.status = String(req.body?.status || "GRADED").toUpperCase();
    sub.gradedBy = actor.fullName;
    sub.gradedAtIso = nowIso;

    db.prepare("UPDATE academy_submissions SET status = ?, payload_json = ? WHERE id = ?").run(
      sub.status, JSON.stringify(sub), id
    );
    void adminDb.collection("academy_submissions").doc(id).set(sub, { merge: true }).catch(() => {});
    notifyAcademyUser({
      userId: sub.studentId,
      title: `Assignment Graded: ${sub.assignmentTitle || sub.assignmentId}`,
      message: `${actor.fullName} scored your submission ${sub.scorePct}%.`,
      category: "ACADEMY_ASSIGNMENT_GRADED",
    });
    recordAcademyAudit({ actor, action: "ACADEMY_SUBMISSION_GRADED", summary: `Graded ${sub.studentName}'s assignment (${sub.scorePct}%)`, targetId: id });
    res.json({ success: true, submission: sub });
  });

  // Announcements & Messages
  app.get("/api/academy/announcements", async (req, res) => {
    const { verified } = await resolveAcademyActor(req);
    if (!verified) return res.status(403).json({ error: "Sign in required." });
    await syncFirestoreAcademyToSqlite();
    const announcements = (db.prepare("SELECT payload_json FROM academy_announcements ORDER BY created_at_iso DESC LIMIT 30").all() as any[])
      .map((r) => JSON.parse(r.payload_json));
    res.json({ announcements });
  });

  app.post("/api/academy/announcements", async (req, res) => {
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !isSupervisor || !actor) return res.status(403).json({ error: "FORBIDDEN" });
    const body = req.body || {};
    const title = String(body.title || "").trim();
    const msgBody = String(body.body || "").trim();
    if (!title || !msgBody) return res.status(400).json({ error: "Title and message body are required." });
    const id = `ANN-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const announcement = {
      id,
      title,
      body: msgBody,
      targetAudience: String(body.targetAudience || "ALL").toUpperCase(),
      priority: String(body.priority || "NORMAL").toUpperCase(),
      authorUid: actor.uid,
      authorName: actor.fullName,
      createdAtIso: nowIso,
    };
    db.prepare("INSERT INTO academy_announcements (id, title, target_audience, created_at_iso, payload_json) VALUES (?, ?, ?, ?, ?)").run(
      id, title, announcement.targetAudience, nowIso, JSON.stringify(announcement)
    );
    void adminDb.collection("academy_announcements").doc(id).set(announcement).catch(() => {});
    recordAcademyAudit({ actor, action: "ACADEMY_ANNOUNCEMENT_PUBLISHED", summary: `Published announcement "${title}"`, targetId: id });
    res.json({ success: true, announcement });
  });

  app.get("/api/academy/messages", async (req, res) => {
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || !actor) return res.status(403).json({ error: "Sign in required." });
    await syncFirestoreAcademyToSqlite();
    const rows = isSupervisor
      ? (db.prepare("SELECT payload_json FROM academy_messages ORDER BY created_at_iso DESC LIMIT 100").all() as any[])
      : (db.prepare("SELECT payload_json FROM academy_messages WHERE sender_uid = ? OR recipient_uid = ? OR student_id = ? ORDER BY created_at_iso DESC LIMIT 60").all(actor.uid, actor.uid, actor.uid) as any[]);
    res.json({ messages: rows.map((r) => JSON.parse(r.payload_json)) });
  });

  app.post("/api/academy/messages", async (req, res) => {
    const { verified, actor } = await resolveAcademyActor(req);
    if (!verified || !actor) return res.status(403).json({ error: "Sign in required." });
    const bodyText = String(req.body?.body || "").trim();
    if (!bodyText) return res.status(400).json({ error: "Message text is required." });
    const id = `MSG-${Date.now()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    const nowIso = new Date().toISOString();
    const recipientUid = String(req.body?.recipientUid || "HM_OFFICE").trim();
    const msg = {
      id,
      senderUid: actor.uid,
      senderName: actor.fullName,
      senderRole: actor.role,
      recipientUid,
      recipientName: String(req.body?.recipientName || "Academy Office").trim(),
      studentId: String(req.body?.studentId || actor.uid),
      subject: String(req.body?.subject || "Academy Support Message").trim(),
      body: bodyText,
      read: false,
      createdAtIso: nowIso,
    };
    db.prepare("INSERT INTO academy_messages (id, sender_uid, recipient_uid, student_id, created_at_iso, payload_json) VALUES (?, ?, ?, ?, ?, ?)").run(
      id, msg.senderUid, msg.recipientUid, msg.studentId, nowIso, JSON.stringify(msg)
    );
    void adminDb.collection("academy_messages").doc(id).set(msg).catch(() => {});
    res.json({ success: true, message: msg });
  });

  // Policy Settings & Audit Logs
  app.get("/api/academy/policy-settings", async (req, res) => {
    const { verified } = await resolveAcademyActor(req);
    if (!verified) return res.status(403).json({ error: "Sign in required." });
    res.json({ settings: getAcademyPolicySettings() });
  });

  app.post("/api/academy/policy-settings", async (req, res) => {
    const { verified, actor } = await resolveAcademyActor(req);
    if (!verified || !isHeadOfAcademyActor(actor) || !actor) {
      return res.status(403).json({ error: "Only Head of Academy or Super Admin can update Academy policy settings." });
    }
    const current = getAcademyPolicySettings();
    const next: AcademyPolicySettings = {
      ...current,
      ...(req.body || {}),
      programmes: {
        ...current.programmes,
        ...(req.body?.programmes || {}),
      },
      updatedBy: actor.fullName,
      updatedAtIso: new Date().toISOString(),
    };
    db.prepare("INSERT OR REPLACE INTO academy_policy_settings (id, payload_json, updated_at_iso) VALUES ('global', ?, ?)").run(
      JSON.stringify(next),
      next.updatedAtIso
    );
    recordAcademyAudit({ actor, action: "ACADEMY_POLICY_UPDATED", summary: "Updated Academy programme eligibility and threshold policies" });
    res.json({ success: true, settings: next });
  });

  app.get("/api/academy/audit-logs", async (req, res) => {
    const { verified, actor } = await resolveAcademyActor(req);
    if (!verified || !isHeadOfAcademyActor(actor) && actor?.role !== "RN") {
      return res.status(403).json({ error: "Only Head of Academy, Registered Nurses, or Super Admin can view Academy audit logs." });
    }
    await syncFirestoreAcademyToSqlite();
    const logs = (db.prepare("SELECT payload_json FROM academy_audit_logs ORDER BY occurred_at_iso DESC LIMIT 120").all() as any[])
      .map((r) => JSON.parse(r.payload_json));
    res.json({ logs });
  });

  // Certificate Eligibility Check, Sign-off, Revocation & Graduate-to-Staff Onboarding Transfer
  app.get("/api/academy/certificates/eligibility/:userId", async (req, res) => {
    const targetUserId = String(req.params.userId || "").trim().slice(0, 128);
    const { verified, actor, isSupervisor } = await resolveAcademyActor(req);
    if (!verified || (!isSupervisor && actor?.uid !== targetUserId)) {
      return res.status(403).json({ error: "FORBIDDEN" });
    }
    const cert = getOrCreateCertRecord(targetUserId);
    const policy = getAcademyPolicySettings();
    const fieldMetrics = getLearnerFieldServiceMetrics(targetUserId);
    const totalModules = TIERED_ACADEMY_COURSES.length;
    const completedModules = (cert.completedModuleIds || []).length;
    const bestScore = Math.max(0, ...(cert.recentAttempts || []).map((a) => Number(a.scorePct || 0)));
    const heldRanks = (Object.values(cert.certificates || {}) as any[])
      .filter((c) => Boolean(c?.superAdminApproved && !c?.revoked))
      .map((c) => c.tierCode as ProgrammeCode);

    const evaluations: Record<string, any> = {};
    (["HCA", "PCA", "SCA_I", "SCA_II"] as ProgrammeCode[]).forEach((code) => {
      const minted = Object.values(cert.certificates || {}).find((c: any) => c?.tierCode === code) as any;
      evaluations[code] = evaluateProgrammeCertificateEligibility({
        programmeCode: code,
        policy,
        courseCompletionPct: Math.round((completedModules / Math.max(1, totalModules)) * 100),
        bestAssessmentScorePct: minted?.scorePct ?? bestScore,
        attendancePct: fieldMetrics.attendancePct,
        verifiedFieldHours: fieldMetrics.verifiedFieldHours,
        verifiedShiftsCount: fieldMetrics.verifiedShiftsCount,
        heldRanks,
        rnApproved: Boolean(minted?.rnApproved || cert.rnSignOffTier4),
        managementApproved: Boolean(minted?.coordinatorOrAdminApproved || cert.tier3PromotionApproved),
        superAdminApproved: Boolean(minted?.superAdminApproved),
        revoked: Boolean(minted?.revoked),
      });
    });

    res.json({ evaluations, fieldMetrics, certification: cert });
  });

  app.post("/api/academy/certificates/revoke", async (req, res) => {
    const { verified, actor } = await resolveAcademyActor(req);
    if (!verified || !actor || (!actor.isSuper && actor.role !== "SUPERADMIN" && actor.role !== "HM" && actor.role !== "HEAD_MASTER")) {
      return res.status(403).json({ error: "Only Head of Academy or Super Admin can revoke certificates." });
    }
    const certId = String(req.body?.certId || "").trim();
    const reason = String(req.body?.reason || "Revoked pending compliance audit").trim();
    if (!certId) return res.status(400).json({ error: "certId is required." });

    const row = db.prepare("SELECT * FROM academy_certificates WHERE cert_id = ?").get(certId) as any;
    if (!row) return res.status(404).json({ error: "Certificate record not found." });

    const nowIso = new Date().toISOString();
    let payload: any = {};
    try { payload = JSON.parse(row.payload_json || "{}"); } catch { payload = {}; }
    const prevApproved = Number(row.super_admin_approved || 0) === 1 || Boolean(payload.superAdminApproved);
    const prevRevoked = Boolean(payload.revoked);
    payload.revoked = true;
    payload.superAdminApproved = false;
    payload.revokedBy = actor.fullName;
    payload.revokedAtIso = nowIso;
    payload.revocationReason = reason;
    payload.revocationHistory = [
      { action: "REVOKED", actorName: actor.fullName, reason, atIso: nowIso },
      ...(Array.isArray(payload.revocationHistory) ? payload.revocationHistory : []),
    ];

    db.prepare(`
      UPDATE academy_certificates
      SET super_admin_approved = 0, payload_json = ?
      WHERE cert_id = ?
    `).run(JSON.stringify(payload), certId);

    const certRecord = getOrCreateCertRecord(String(row.user_id));
    if (certRecord.certificates && certRecord.certificates[row.tier_id as AcademyTierId]) {
      certRecord.certificates[row.tier_id as AcademyTierId] = {
        ...certRecord.certificates[row.tier_id as AcademyTierId],
        ...payload,
      };
      saveCertRecord(certRecord);
    }

    const revSummary = `Revoked certificate ${certId} for ${row.learner_name} — BEFORE: [approved=${prevApproved}, revoked=${prevRevoked}] → AFTER: [approved=false, revoked=true]; reason: ${reason}`;
    recordAcademyAudit({
      actor,
      action: "ACADEMY_CERTIFICATE_REVOKED",
      summary: revSummary,
      targetId: certId,
    });
    recordServerAuditLog({
      actorEmail: actor.email || actor.fullName,
      actorRole: actor.isSuper ? "SUPERADMIN" : actor.role,
      action: "ACADEMY_CERTIFICATE_REVOKED",
      details: revSummary,
      targetId: certId,
      branchId: "global",
    });
    res.json({ success: true, certId, revoked: true });
  });

  app.post("/api/academy/graduates/:userId/transfer-onboarding", async (req, res) => {
    const { verified, actor } = await resolveAcademyActor(req);
    if (!verified || !actor || !isHeadOfAcademyActor(actor)) {
      return res.status(403).json({ error: "Only Head of Academy or Super Admin can transfer training graduates to VACS staff onboarding." });
    }
    const targetUserId = String(req.params.userId || "").trim().slice(0, 128);
    const cert = getOrCreateCertRecord(targetUserId);
    const plan = getOrCreateIndividualPlan(targetUserId, cert);
    const userRec = db.prepare("SELECT id, email, full_name, phone, role FROM users WHERE id = ? LIMIT 1").get(targetUserId) as any;
    const email = String(plan.email || userRec?.email || `${targetUserId}@academy.vacs.local`).toLowerCase();
    const fullName = String(plan.fullName || cert.caregiverName || userRec?.full_name || targetUserId);

    const allApps = db
      .prepare("SELECT id, email, status, payload_json FROM applications")
      .all() as any[];
    const existingApp = allApps.find((a) => {
      if (String(a.email || "").trim().toLowerCase() === email) return true;
      if (String(a.id || "").includes(targetUserId)) return true;
      try {
        const parsed = a.payload_json ? JSON.parse(a.payload_json) : null;
        return Boolean(parsed?.sourceAcademyUserId && String(parsed.sourceAcademyUserId).trim() === targetUserId);
      } catch {
        return false;
      }
    });
    if (existingApp) {
      return res.json({
        success: true,
        alreadyTransferred: true,
        applicationId: existingApp.id,
        status: existingApp.status,
        message: `${fullName} is already in VACS Staff Onboarding (${existingApp.status.replace(/_/g, " ")}, Ref: ${existingApp.id}).`,
      });
    }

    const appId = `ONB-ACAD-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const rankCode = cert.currentRank && cert.currentRank !== "NCA" ? cert.currentRank : "PCA";
    const appDoc = {
      id: appId,
      fullName: fullName.slice(0, 120),
      email: email.slice(0, 200),
      phone: String(userRec?.phone || req.body?.phone || "Not provided").slice(0, 40),
      role: "CAREGIVER",
      targetRank: rankCode,
      requestedRank: rankCode,
      branchId: "owerri",
      state: "Imo State",
      status: "PENDING_REVIEW",
      source: "ACADEMY_GRADUATE",
      sourceAcademyUserId: targetUserId,
      academyGraduateVerified: cert.passedTiers.length > 0,
      notes: `Transferred from VACS Academy by ${actor.fullName}. Requires HR & RN onboarding checks before active staff activation.`,
      createdAt: nowIso,
    };

    db.prepare(`
      INSERT INTO applications (id, full_name, email, phone, requested_rank, role, branch_id, status, created_at_iso, created_at, payload_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(appId, appDoc.fullName, appDoc.email, appDoc.phone, rankCode, "CAREGIVER", "owerri", "PENDING_REVIEW", nowIso, nowIso, JSON.stringify(appDoc));
    void adminDb.collection("applications").doc(appId).set(appDoc).catch(() => {});

    recordAcademyAudit({
      actor,
      action: "ACADEMY_GRADUATE_TRANSFERRED_TO_ONBOARDING",
      summary: `Transferred graduate ${appDoc.fullName} (${rankCode}) to HR Staff Onboarding queue (pending review — not auto-hired).`,
      targetId: appId,
    });

    res.json({
      success: true,
      applicationId: appId,
      status: "PENDING_REVIEW",
      applicationDoc: appDoc,
      message: `${appDoc.fullName} sent to HR Staff Onboarding (Ref: ${appId}).`,
    });
  });

  // =========================================================================
  // VACS IDENTITY & REFERRAL SYSTEM API ROUTES
  // =========================================================================
  app.get("/api/auth/check-username/:username", async (req, res) => {
    const raw = String(req.params.username || "").trim();
    const excludeUid = String(req.query?.uid || "").trim() || undefined;
    const validation = validateUsernameServer(raw);

    if (!validation.valid) {
      return res.json({
        available: false,
        username: validation.normalized,
        usernameKey: validation.normalized,
        error: validation.error,
        reason: validation.error,
      });
    }

    if (isHandleTaken(validation.normalized, excludeUid)) {
      const msg = `@${validation.normalized} is already taken. Please choose another username.`;
      return res.json({
        available: false,
        username: validation.normalized,
        usernameKey: validation.normalized,
        error: msg,
        reason: msg,
      });
    }

    // Best-effort Firestore uniqueness check when Admin SDK IAM is active
    try {
      const snap = await adminDb.collection("usernames").doc(validation.normalized).get();
      if (snap.exists && String(snap.data()?.uid || "") !== (excludeUid || "")) {
        const msg = `@${validation.normalized} is already registered to another member.`;
        return res.json({
          available: false,
          username: validation.normalized,
          usernameKey: validation.normalized,
          error: msg,
          reason: msg,
        });
      }
    } catch {
      // ignore if preview Admin SDK IAM is unavailable (client SDK also verifies in Firestore transaction)
    }

    return res.json({
      available: true,
      username: validation.normalized,
      usernameKey: validation.normalized,
      reason: `@${validation.normalized} is available!`,
    });
  });

  app.post("/api/users/sync-identity", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in to save your member identity." });
    }
    const actor = await resolveVerifiedStaffContext(req);
    const body = req.body || {};
    const uid = String(body.uid || caller.uid || "").trim().slice(0, 128);
    if (!uid) return res.status(400).json({ error: "User ID is required." });

    const isSuper = actor?.isSuper || caller.email === "princewill.iwuoha@gmail.com";
    if (!isSuper && uid !== caller.uid) {
      return res.status(403).json({ error: "Forbidden: You can only update your own account identity." });
    }

    const rawUsername = String(body.username || body.usernameKey || "").trim();
    const validation = validateUsernameServer(rawUsername);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error, code: "INVALID_USERNAME" });
    }

    if (isHandleTaken(validation.normalized, uid)) {
      return res.status(409).json({
        error: `@${validation.normalized} is already taken. Please pick another username.`,
        code: "USERNAME_TAKEN",
      });
    }

    // Resolve optional referral code/username to referrer UID (if provided & not already attributed)
    let resolvedReferrerUid: string | null = null;
    let resolvedReferrerCode: string | null = null;
    const rawRefInput = String(body.referralInput || body.referredByCode || body.referredByHandle || "").trim();
    const existingProf = db.prepare("SELECT * FROM user_referrals_profile WHERE uid = ?").get(uid) as any;

    if (rawRefInput && !existingProf?.referred_by_uid) {
      const refProfile = await lookupProfileByHandleAsync(rawRefInput);
      if (!refProfile) {
        return res.status(404).json({
          error: "The referral code entered does not match any active VACS member.",
          code: "INVALID_REFERRAL_CODE",
        });
      }
      const fraud = checkSelfReferralFraud(refProfile, {
        uid,
        email: body.email || caller.email,
        phone: body.phone,
        address: body.address,
      });
      if (fraud.blocked) {
        return res.status(400).json({ error: fraud.reason, code: "SELF_REFERRAL_BLOCKED" });
      }
      resolvedReferrerUid = refProfile.uid;
      resolvedReferrerCode = refProfile.referral_code || normalizeReferralCodeServer(rawRefInput);
    }

    const requestedCode = normalizeReferralCodeServer(String(body.referralCode || ""));
    const usedCodes = collectUsedReferralCodes();
    const existingCode = normalizeReferralCodeServer(existingProf?.referral_code || "");
    const finalReferralCode = REFERRAL_CODE_REGEX_SERVER.test(existingCode)
      ? existingCode
      : REFERRAL_CODE_REGEX_SERVER.test(requestedCode) && !usedCodes.has(requestedCode)
        ? requestedCode
        : generateUniqueReferralCode(usedCodes);

    const profile = ensureReferralProfile({
      uid,
      email: body.email || caller.email,
      role: body.role || "CLIENT",
      userType: body.userType,
      fullName: body.fullName,
      phone: body.phone,
      address: body.address,
      username: validation.normalized,
      referralCode: finalReferralCode,
      referredByUid: resolvedReferrerUid || undefined,
      referredByCode: resolvedReferrerCode || undefined,
      usernameSetupRequired: false,
    });

    // Keep SQLite users table synchronized if user row exists
    try {
      db.prepare(`
        UPDATE users
        SET username = ?,
            username_key = ?,
            referral_code = COALESCE(NULLIF(referral_code, ''), ?),
            referred_by_uid = COALESCE(NULLIF(referred_by_uid, ''), ?),
            referred_by_code = COALESCE(NULLIF(referred_by_code, ''), ?),
            username_setup_required = 0
        WHERE id = ? OR lower(email) = ?
      `).run(
        validation.normalized,
        validation.normalized,
        finalReferralCode,
        resolvedReferrerUid || null,
        resolvedReferrerCode || null,
        uid,
        normText(body.email || caller.email)
      );
    } catch {
      // public user might only reside in Firestore + user_referrals_profile
    }

    if (resolvedReferrerUid && resolvedReferrerCode) {
      const programType =
        String(body.programType || "").toUpperCase() === "HOME_CARE" ||
        String(body.role || profile?.role || "").toUpperCase() === "CLIENT"
          ? "HOME_CARE"
          : "ACADEMY";
      createOrAttributeReferral({
        handleUsed: resolvedReferrerCode,
        refereeUid: uid,
        refereeName: body.fullName || profile?.full_name,
        refereeEmail: body.email || caller.email,
        refereePhone: body.phone || profile?.phone,
        refereeAddress: body.address || profile?.address,
        programType,
        serviceTier: body.serviceTier || null,
      });
    }

    // Best-effort Firestore mirror (no failure if Admin SDK lacks IAM in preview; client runs atomic Tx)
    try {
      const nowIso = new Date().toISOString();
      await adminDb.collection("usernames").doc(validation.normalized).set(
        {
          uid,
          username: validation.normalized,
          createdAt: nowIso,
        },
        { merge: true }
      );
      await adminDb.collection("referralCodes").doc(finalReferralCode).set(
        {
          uid,
          status: "ACTIVE",
          createdAt: nowIso,
        },
        { merge: true }
      );
      const userPatch: Record<string, any> = {
        username: validation.normalized,
        usernameKey: validation.normalized,
        usernameSetupRequired: false,
        referralCode: finalReferralCode,
        updatedAt: nowIso,
      };
      if (resolvedReferrerUid) {
        userPatch.referredByUid = resolvedReferrerUid;
        userPatch.referredByCode = resolvedReferrerCode;
      }
      await adminDb.collection("users").doc(uid).set(userPatch, { merge: true });
    } catch {
      // client handles atomic Firestore transaction directly
    }

    const refreshed = db.prepare("SELECT * FROM user_referrals_profile WHERE uid = ?").get(uid) as any;
    writeReferralAuditLog(
      uid,
      String(profile?.role || "MEMBER"),
      "IDENTITY_SYNCED",
      uid,
      `Synchronized unique identity @${validation.normalized} with permanent referral code ${finalReferralCode}${resolvedReferrerUid ? ` (referredByUid: ${resolvedReferrerUid})` : ""}.`
    );

    return res.json({
      success: true,
      uid,
      username: validation.normalized,
      usernameKey: validation.normalized,
      referralCode: finalReferralCode,
      referredByUid: refreshed?.referred_by_uid || resolvedReferrerUid || null,
      referredByCode: refreshed?.referred_by_code || resolvedReferrerCode || null,
      profile: refreshed,
    });
  });

  app.post("/api/referrals/ensure-profile", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in to access your referral profile." });
    }
    const actor = await resolveVerifiedStaffContext(req);
    const body = req.body || {};
    const uid = String(body.uid || caller.uid || "").trim();
    if (!uid) {
      return res.status(400).json({ error: "uid is required." });
    }
    const isPrivileged = Boolean(
      actor?.isSuper ||
      caller.email === "princewill.iwuoha@gmail.com" ||
      actor?.role === "HR"
    );
    if (!isPrivileged && uid !== caller.uid) {
      return res.status(403).json({ error: "You can only initialize your own referral profile." });
    }

    const bankObj = body.bankInfo && typeof body.bankInfo === "object" ? body.bankInfo : {};
    const existingProf = db
      .prepare("SELECT referred_by_uid FROM user_referrals_profile WHERE uid = ?")
      .get(uid) as any;

    let verifiedRefUid: string | undefined;
    let verifiedRefCode: string | undefined;
    const rawRefInput = String(body.referredByCode || body.referredByHandle || "").trim();
    if (rawRefInput && !existingProf?.referred_by_uid) {
      const refOwner = await lookupProfileByHandleAsync(rawRefInput);
      if (refOwner && refOwner.uid !== uid) {
        verifiedRefUid = refOwner.uid;
        verifiedRefCode = refOwner.referral_code || normalizeReferralCodeServer(rawRefInput);
      }
    }

    const profile = ensureReferralProfile({
      uid,
      email: body.email || (uid === caller.uid ? caller.email : undefined),
      role: body.role,
      userType: body.userType,
      fullName: body.fullName,
      phone: body.phone,
      address: body.address,
      bankName: body.bankName || bankObj.bankName,
      accountNumber: body.accountNumber || bankObj.accountNumber,
      accountName: body.accountName || bankObj.accountName,
      username: body.username || body.usernameKey,
      referralCode: body.referralCode,
      referredByUid: verifiedRefUid,
      referredByCode: verifiedRefCode,
    });

    if (rawRefInput && profile) {
      const programType =
        String(body.programType || "").toUpperCase() === "HOME_CARE" ||
        String(body.role || "").toUpperCase() === "CLIENT"
          ? "HOME_CARE"
          : "ACADEMY";
      const existingRefRow = db
        .prepare(
          "SELECT id FROM referrals WHERE referee_uid = ? AND program_type = ? AND status != 'VOIDED' LIMIT 1"
        )
        .get(uid, programType) as any;
      if (!existingRefRow) {
        createOrAttributeReferral({
          handleUsed: verifiedRefCode || rawRefInput,
          refereeUid: uid,
          refereeName: body.fullName || profile.full_name,
          refereeEmail: body.email || profile.email,
          refereePhone: body.phone || profile.phone,
          refereeAddress: body.address || profile.address,
          programType,
          serviceTier: body.serviceTier || null,
        });
      }
    }

    const refreshed = db
      .prepare("SELECT * FROM user_referrals_profile WHERE uid = ?")
      .get(uid) as any;
    res.json({ success: true, profile: refreshed });
  });

  app.get("/api/referrals/resolve/:handle", async (req, res) => {
    const raw = String(req.params.handle || "").trim();
    const clean = normHandle(raw);
    const upperCode = normalizeReferralCodeServer(raw);
    const trackClick = String(req.query?.track || "") === "1";
    const isCodeFormat = REFERRAL_CODE_REGEX_SERVER.test(upperCode);

    if (
      !raw ||
      isGenericUsernameValue(clean) ||
      (!isCodeFormat && (!clean || !REFERRAL_HANDLE_REGEX.test(clean) || REFERRAL_RESERVED_HANDLES.has(clean)))
    ) {
      const msg = "This referral code is not valid.";
      return res.status(404).json({
        valid: false,
        handle: clean,
        code: upperCode,
        error: msg,
        message: msg,
      });
    }

    let profile = lookupProfileByHandle(isCodeFormat ? upperCode : clean);

    // Fallback: lookup in Firestore referralCodes / usernames if not yet cached in SQLite
    if (!profile) {
      try {
        let fsUid = "";
        if (isCodeFormat) {
          const codeDoc = await adminDb.collection("referralCodes").doc(upperCode).get();
          if (codeDoc.exists && codeDoc.data()?.status !== "REVOKED") {
            fsUid = String(codeDoc.data()?.uid || "").trim();
          }
        } else {
          const unameDoc = await adminDb.collection("usernames").doc(clean).get();
          if (unameDoc.exists) {
            fsUid = String(unameDoc.data()?.uid || "").trim();
          }
        }
        if (fsUid) {
          const uDoc = await adminDb.collection("users").doc(fsUid).get();
          if (uDoc.exists) {
            const d = uDoc.data() as any;
            profile = ensureReferralProfile({
              uid: fsUid,
              email: d.email || "",
              role: d.role || "CLIENT",
              fullName: d.fullName || d.full_name || "VACS Member",
              username: d.usernameKey || d.username,
              referralCode: d.referralCode || (isCodeFormat ? upperCode : undefined),
            });
          }
        }
      } catch {
        // ignore if Admin SDK Firestore access unavailable in preview
      }
    }

    if (!profile) {
      const msg = "No active partner matches that referral code or username.";
      return res.status(404).json({
        valid: false,
        handle: clean,
        code: upperCode,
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
    const liveUsername = profile.username_key || profile.username || profile.referral_handle;
    const liveCode = profile.referral_code || (isCodeFormat ? upperCode : liveUsername);
    const isAlias = !isCodeFormat && clean !== liveUsername;

    res.json({
      valid: true,
      found: true,
      referralCode: liveCode,
      username: liveUsername,
      handle: liveUsername,
      matchedHandle: isCodeFormat ? liveCode : clean,
      matchedAlias: isAlias ? clean : null,
      isAlias,
      referrerUid: profile.uid,
      referrerFirstName: firstName,
      referrerName: firstName,
      referrerDisplayName: firstName,
      referrerRole: profile.role,
      discountPct: 5,
      message: `Referred by ${liveCode} (@${liveUsername}) · Your 5% First-Month / Tuition Discount is active!`,
    });
  });

  app.get("/api/referrals/check-handle/:handle", async (req, res) => {
    const raw = String(req.params.handle || "");
    const clean = normHandle(raw);
    const currentUid = String(req.query?.uid || "").trim();
    const validation = validateUsernameServer(clean);

    if (!validation.valid) {
      return res.json({
        available: false,
        handle: clean,
        username: clean,
        error: validation.error,
        reason: validation.error,
      });
    }
    if (isHandleTaken(validation.normalized, currentUid || undefined)) {
      const msg = `@${validation.normalized} is already taken.`;
      return res.json({
        available: false,
        handle: validation.normalized,
        username: validation.normalized,
        error: msg,
        reason: msg,
      });
    }
    try {
      const snap = await adminDb.collection("usernames").doc(validation.normalized).get();
      if (snap.exists && String(snap.data()?.uid || "") !== currentUid) {
        const msg = `@${validation.normalized} is already taken.`;
        return res.json({
          available: false,
          handle: validation.normalized,
          username: validation.normalized,
          error: msg,
          reason: msg,
        });
      }
    } catch {
      // ignore if Admin SDK Firestore unavailable in preview
    }
    return res.json({
      available: true,
      handle: validation.normalized,
      username: validation.normalized,
      reason: `@${validation.normalized} is available!`,
    });
  });

  const handleUsernameUpdateRequest = async (req: any, res: any) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in to update your username." });
    }
    const verifiedActor = await resolveVerifiedStaffContext(req);
    const body = req.body || {};
    const uid = String(body.uid || caller.uid || "").trim();
    const rawInput = String(body.newUsername || body.username || body.newHandle || body.handle || "");
    const validation = validateUsernameServer(rawInput);
    const actorRole = verifiedActor?.isSuper ? "SUPERADMIN" : verifiedActor?.role || "MEMBER";

    if (!uid || !rawInput.trim()) {
      return res.status(400).json({ error: "User ID and new username are required." });
    }
    if (actorRole !== "SUPERADMIN" && uid !== caller.uid) {
      return res.status(403).json({ error: "You can only update your own username." });
    }
    if (!validation.valid) {
      return res.status(400).json({
        error: validation.error,
        code: "INVALID_USERNAME",
        message: validation.error,
      });
    }
    const newUsername = validation.normalized;

    const profile = ensureReferralProfile({
      uid,
      email: body.email || caller.email,
      role: body.role,
      fullName: body.fullName,
    });
    if (!profile) {
      return res.status(404).json({ error: "User profile not found." });
    }

    const currentKey = profile.username_key || profile.username || profile.referral_handle;
    if (currentKey === newUsername && Number(profile.username_setup_required || 0) === 0) {
      return res.json({
        success: true,
        username: newUsername,
        handle: newUsername,
        referralCode: profile.referral_code,
        profile,
        message: "That is already your active username.",
      });
    }

    if (isHandleTaken(newUsername, uid)) {
      const msg = `@${newUsername} is already taken. Please try another username.`;
      return res.status(409).json({
        error: msg,
        code: "USERNAME_TAKEN",
        message: msg,
      });
    }

    try {
      const fsCheck = await adminDb.collection("usernames").doc(newUsername).get();
      if (fsCheck.exists && String(fsCheck.data()?.uid || "") !== uid) {
        const msg = `@${newUsername} is already reserved by another member.`;
        return res.status(409).json({
          error: msg,
          code: "USERNAME_TAKEN",
          message: msg,
        });
      }
    } catch {
      // ignore if Admin SDK Firestore access unavailable in preview
    }

    const prevHandles: string[] = (() => {
      try {
        return JSON.parse(profile.previous_handles_json || "[]");
      } catch {
        return [];
      }
    })();
    if (
      currentKey &&
      !isGenericUsernameValue(currentKey) &&
      !String(currentKey).startsWith("vacs_") &&
      !String(currentKey).startsWith("vacs-") &&
      !prevHandles.includes(currentKey)
    ) {
      prevHandles.push(currentKey);
    }

    const nowIso = new Date().toISOString();
    const requestedCode = normalizeReferralCodeServer(String(body.referralCode || ""));
    const usedCodes = collectUsedReferralCodes();
    const permanentCode =
      profile.referral_code && REFERRAL_CODE_REGEX_SERVER.test(profile.referral_code)
        ? profile.referral_code
        : REFERRAL_CODE_REGEX_SERVER.test(requestedCode) && !usedCodes.has(requestedCode)
          ? requestedCode
          : generateUniqueReferralCode(usedCodes);

    db.prepare(`
      UPDATE user_referrals_profile
      SET username = ?,
          username_key = ?,
          username_setup_required = 0,
          referral_code = ?,
          referral_handle = ?,
          previous_handles_json = ?,
          handle_customized = 1,
          updated_at_iso = ?
      WHERE uid = ?
    `).run(newUsername, newUsername, permanentCode, newUsername, JSON.stringify(prevHandles), nowIso, uid);

    try {
      db.prepare(`
        UPDATE users
        SET username = ?, username_key = ?, username_setup_required = 0, referral_code = COALESCE(NULLIF(referral_code, ''), ?)
        WHERE id = ? OR lower(email) = ?
      `).run(newUsername, newUsername, permanentCode, uid, normText(profile.email || caller.email));
    } catch {
      // users row may not exist for public signups
    }

    try {
      if (currentKey && currentKey !== newUsername) {
        const oldDoc = await adminDb.collection("usernames").doc(currentKey).get();
        if (oldDoc.exists && oldDoc.data()?.uid === uid) {
          await adminDb.collection("usernames").doc(currentKey).delete();
        }
      }
      await adminDb.collection("usernames").doc(newUsername).set({
        uid,
        username: newUsername,
        createdAt: nowIso,
      });
      await adminDb.collection("referralCodes").doc(permanentCode).set(
        { uid, status: "ACTIVE", createdAt: nowIso },
        { merge: true }
      );
      await adminDb.collection("users").doc(uid).set(
        {
          username: newUsername,
          usernameKey: newUsername,
          usernameSetupRequired: false,
          referralCode: permanentCode,
          updatedAt: nowIso,
        },
        { merge: true }
      );
    } catch {
      // client transaction handles Firestore when preview Admin SDK lacks IAM
    }

    writeReferralAuditLog(
      uid,
      actorRole,
      "USERNAME_UPDATED",
      uid,
      `Updated username from @${currentKey} to @${newUsername}. Permanent referral code ${permanentCode} and referral history preserved.`
    );

    const updated = db.prepare("SELECT * FROM user_referrals_profile WHERE uid = ?").get(uid);
    return res.json({
      success: true,
      username: newUsername,
      usernameKey: newUsername,
      handle: newUsername,
      referralCode: permanentCode,
      previousHandles: prevHandles,
      profile: updated,
      message: `Username saved as @${newUsername}. Your referral code (${permanentCode}) and referral history remain unchanged.`,
    });
  };

  app.post("/api/referrals/customize-handle", handleUsernameUpdateRequest);
  app.post("/api/users/update-username", handleUsernameUpdateRequest);

  app.post("/api/referrals/reward-mode", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in to change your reward payout mode." });
    }
    const verifiedActor = await resolveVerifiedStaffContext(req);
    const body = req.body || {};
    const uid = String(body.uid || caller.uid || "").trim();
    const isSuper = Boolean(verifiedActor?.isSuper || caller.email === "princewill.iwuoha@gmail.com");
    if (!isSuper && uid !== caller.uid) {
      return res.status(403).json({ error: "You can only update your own reward payout mode." });
    }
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

  app.post("/api/referrals/attribute", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in to record referral attribution." });
    }
    const actor = await resolveVerifiedStaffContext(req);
    const body = req.body || {};
    const handleUsed = String(body.referralCode || body.handle || body.referralHandle || "").trim();
    const refereeUid = String(body.refereeUid || body.uid || caller.uid || "").trim();
    const isPrivileged = Boolean(
      actor?.isSuper ||
      caller.email === "princewill.iwuoha@gmail.com" ||
      actor?.role === "HR"
    );
    if (!isPrivileged && refereeUid !== caller.uid) {
      return res.status(403).json({ error: "You can only attribute referrals for your own account." });
    }
    const programType = String(body.programType || "ACADEMY").toUpperCase() === "HOME_CARE"
      ? "HOME_CARE"
      : "ACADEMY";

    if (!handleUsed || !refereeUid) {
      return res.status(400).json({ error: "referralCode (or username) and refereeUid are required." });
    }

    // Prime SQLite cache if referrer currently exists only in Firestore
    await lookupProfileByHandleAsync(handleUsed);

    const result = createOrAttributeReferral({
      handleUsed,
      refereeUid,
      refereeName: body.refereeName,
      refereeEmail: body.refereeEmail || (refereeUid === caller.uid ? caller.email : undefined),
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

  app.get("/api/referrals/dashboard/:uid", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in to view your referral dashboard." });
    }
    const actor = await resolveVerifiedStaffContext(req);
    const uid = String(req.params.uid || "").trim();
    if (!uid) return res.status(400).json({ error: "uid is required." });
    const isPrivileged = Boolean(
      actor?.isSuper ||
      caller.email === "princewill.iwuoha@gmail.com" ||
      actor?.role === "HR"
    );
    if (!isPrivileged && uid !== caller.uid) {
      return res.status(403).json({ error: "You can only view your own referral dashboard." });
    }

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

    // Dynamically resolve referrer info if this member was referred by another UID
    let referrerDisplay: { uid: string; username: string | null; referralCode: string | null } | null = null;
    if (profile.referred_by_uid) {
      const refOwner = db
        .prepare("SELECT uid, username_key, username, referral_handle, referral_code FROM user_referrals_profile WHERE uid = ? LIMIT 1")
        .get(profile.referred_by_uid) as any;
      referrerDisplay = {
        uid: profile.referred_by_uid,
        username: refOwner?.username_key || refOwner?.username || refOwner?.referral_handle || null,
        referralCode: refOwner?.referral_code || profile.referred_by_code || null,
      };
    }

    const pendingCount = referralsRaw.filter((r) => r.status === "PENDING_PAYMENT").length;
    const activeCount = referralsRaw.filter((r) => r.status === "ACTIVE").length;
    const completedCount = referralsRaw.filter((r) => r.status === "COMPLETED").length;
    const totalEarnedNgn = referralsRaw.reduce((acc, r) => acc + Number(r.total_earned_ngn || 0), 0);

    // Strictly privacy-safe member referral history (NO referee email, phone, or address)
    const maskedHistory = referralsRaw.map((r) => {
      const refereeProf = db
        .prepare("SELECT full_name, username_key, username FROM user_referrals_profile WHERE uid = ? LIMIT 1")
        .get(r.referee_uid) as any;
      const masked = maskNamePrivacy(refereeProf?.full_name || r.referee_name || "") || r.referee_masked_name;
      return {
        id: r.id,
        refereeUid: r.referee_uid,
        refereeUsername: refereeProf?.username_key || refereeProf?.username || null,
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

    const liveUsername =
      !isGenericUsernameValue(profile.username_key || profile.username || profile.referral_handle)
        ? profile.username_key || profile.username || profile.referral_handle
        : "";
    const liveCode = profile.referral_code || "";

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
        username: liveUsername,
        usernameKey: liveUsername,
        usernameSetupRequired: Number(profile.username_setup_required || 0) === 1 || !liveUsername,
        referralCode: liveCode,
        referredByUid: profile.referred_by_uid || null,
        referredByCode: profile.referred_by_code || null,
        referrerInfo: referrerDisplay,
        referralHandle: liveUsername,
        referral_handle: liveUsername,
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

  app.post("/api/referrals/payout-request", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in to submit a referral payout request." });
    }
    const body = req.body || {};
    const uid = String(body.uid || caller.uid || "").trim();
    if (uid !== caller.uid && caller.email !== "princewill.iwuoha@gmail.com") {
      return res.status(403).json({ error: "You can only request payouts for your own account." });
    }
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
          notifyFraudAlertToSuperAdmin({
            flaggedName: `${profile.full_name || uid} (@${profile.username_key || profile.referral_handle || profile.uid})`,
            refId: uid,
            reason: `Blocked payout bank (${bankName} / ****${accountNumber.slice(-4)}) matched referred account (${refItem.referee_uid}).`,
            req,
          });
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
  // REFERRAL CONTROL CENTER ROUTES (SUPERADMIN & HR FOR MANAGEMENT; AUDIT SUPERADMIN ONLY)
  // =========================================================================
  const requireReferralManagerHeader = async (
    req: any,
    res: any
  ): Promise<{ allowed: boolean; role: string; actor: VerifiedActorContext | null }> => {
    const verifiedActor = await resolveVerifiedStaffContext(req);
    if (!verifiedActor) {
      res.status(401).json({
        error: "Please sign in to manage referral payouts and attribution verification.",
        code: "UNAUTHENTICATED",
      });
      return { allowed: false, role: "", actor: null };
    }
    const roleHeader = verifiedActor.isSuper ? "SUPERADMIN" : verifiedActor.role;
    if (roleHeader !== "SUPERADMIN" && roleHeader !== "HR") {
      res.status(403).json({
        error: "Only HR or Super Admin can manage referral payouts and attribution verification.",
        code: "FORBIDDEN_FINANCE_ONLY",
      });
      return { allowed: false, role: roleHeader, actor: verifiedActor };
    }
    return { allowed: true, role: roleHeader, actor: verifiedActor };
  };

  app.get("/api/superadmin/referrals/overview", async (req, res) => {
    const guard = await requireReferralManagerHeader(req, res);
    if (!guard.allowed) return;
    const isSuper = guard.role === "SUPERADMIN";

    const profilesRaw = db
      .prepare(`
        SELECT uid, full_name, email, role, username, username_key, username_setup_required,
               referral_code, referral_handle, previous_handles_json, handle_customized,
               referred_by_uid, referred_by_code, referred_by_handle, referral_migration_status,
               referral_wallet_balance_ngn, referral_invoice_credit_balance_ngn, total_clicks
        FROM user_referrals_profile
        ORDER BY updated_at_iso DESC
        LIMIT 300
      `)
      .all() as any[];

    const profileMap = new Map<string, any>();
    for (const p of profilesRaw) {
      profileMap.set(p.uid, p);
    }

    const referralsRaw = db
      .prepare("SELECT * FROM referrals ORDER BY created_at_iso DESC LIMIT 300")
      .all() as any[];
    const referrals = referralsRaw.map((r) => {
      const refProf = profileMap.get(r.referrer_uid);
      const refereeProf = profileMap.get(r.referee_uid);
      return {
        ...r,
        referrer_name: refProf?.full_name || r.referrer_uid,
        referrer_username: refProf?.username_key || refProf?.username || r.referrer_handle,
        referrer_code: refProf?.referral_code || r.referrer_code || null,
        referrer_role: refProf?.role || "MEMBER",
        referee_username: refereeProf?.username_key || refereeProf?.username || null,
      };
    });

    const payoutsRaw = db
      .prepare("SELECT * FROM referral_payouts ORDER BY created_at_iso DESC LIMIT 300")
      .all() as any[];
    const payouts = payoutsRaw.map((p) => {
      const uProf = profileMap.get(p.user_uid);
      return {
        ...p,
        user_handle: uProf?.username_key || uProf?.referral_handle || p.user_uid,
        user_code: uProf?.referral_code || null,
        user_role: uProf?.role || "MEMBER",
      };
    });

    const auditLogsRaw = isSuper
      ? (db
          .prepare("SELECT * FROM referral_audit_logs ORDER BY created_at_iso DESC LIMIT 300")
          .all() as any[])
      : [];
    const auditLogs = auditLogsRaw.map((l) => ({
      ...l,
      target_uid: l.target_id,
      detail: l.details,
    }));

    // Flag suspicious duplicates (shared usernames/handles or generic placeholders)
    const handleCounts = new Map<string, number>();
    for (const p of profilesRaw) {
      const k = normHandle(p.username_key || p.referral_handle || "");
      if (k) handleCounts.set(k, (handleCounts.get(k) || 0) + 1);
    }

    const profiles = profilesRaw.map((p) => {
      const referrerProf = p.referred_by_uid ? profileMap.get(p.referred_by_uid) : null;
      const k = normHandle(p.username_key || p.referral_handle || "");
      const hasSuspiciousDuplicate =
        isGenericUsernameValue(p.username) ||
        isGenericUsernameValue(p.referral_handle) ||
        (k ? (handleCounts.get(k) || 0) > 1 : false);
      return {
        uid: p.uid,
        fullName: p.full_name || p.uid,
        email: p.email || "",
        role: p.role,
        username: p.username_key || p.username || "",
        usernameKey: p.username_key || p.username || "",
        usernameSetupRequired: Number(p.username_setup_required || 0) === 1,
        referralCode: p.referral_code || "",
        referredByUid: p.referred_by_uid || null,
        referredByCode: p.referred_by_code || p.referred_by_handle || null,
        referrerUsername: referrerProf?.username_key || referrerProf?.username || referrerProf?.referral_handle || null,
        referrerFullName: referrerProf?.full_name || null,
        migrationStatus: p.referral_migration_status || "NATIVE",
        suspiciousDuplicate: hasSuspiciousDuplicate,
        referralHandle: p.username_key || p.referral_handle,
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
      };
    });

    res.json({
      referrals,
      payouts,
      auditLogs,
      auditRestricted: !isSuper,
      profiles,
      summary: {
        pendingAttributionCount: referrals.filter((r) => r.status === "PENDING_PAYMENT").length,
        activeEarningCount: referrals.filter((r) => r.status === "ACTIVE").length,
        pendingPayoutCount: payouts.filter((p) => p.status === "REQUESTED" || p.status === "APPROVED").length,
        totalPaidOutNgn: payouts
          .filter((p) => p.status === "PAID")
          .reduce((acc, p) => acc + Number(p.amount_ngn || 0), 0),
        flaggedRecordsCount: profiles.filter(
          (p) =>
            p.suspiciousDuplicate ||
            p.migrationStatus === "AMBIGUOUS_REVIEW" ||
            p.migrationStatus === "UNRESOLVED" ||
            !p.referralCode
        ).length,
      },
    });
  });

  app.get("/api/superadmin/referrals/search", async (req, res) => {
    const guard = await requireReferralManagerHeader(req, res);
    if (!guard.allowed) return;
    const rawQ = String(req.query?.q || "").trim();
    const qLower = rawQ.toLowerCase().replace(/^@+/, "");
    const qUpper = rawQ.toUpperCase();

    const profilesRaw = db
      .prepare("SELECT * FROM user_referrals_profile ORDER BY updated_at_iso DESC LIMIT 500")
      .all() as any[];
    const byUid = new Map<string, any>();
    for (const p of profilesRaw) byUid.set(p.uid, p);

    const matched = !qLower
      ? profilesRaw.slice(0, 25)
      : profilesRaw.filter((p) => {
          return (
            String(p.uid || "").toLowerCase().includes(qLower) ||
            String(p.username_key || "").toLowerCase().includes(qLower) ||
            String(p.username || "").toLowerCase().includes(qLower) ||
            String(p.referral_handle || "").toLowerCase().includes(qLower) ||
            String(p.referral_code || "").toUpperCase().includes(qUpper) ||
            String(p.referred_by_uid || "").toLowerCase().includes(qLower) ||
            String(p.full_name || "").toLowerCase().includes(qLower) ||
            String(p.email || "").toLowerCase().includes(qLower)
          );
        });

    const results = matched.map((p) => {
      const referrer = p.referred_by_uid ? byUid.get(p.referred_by_uid) : null;
      const memberReferrals = db
        .prepare("SELECT id, referee_uid, referee_masked_name, program_type, status, total_earned_ngn, created_at_iso FROM referrals WHERE referrer_uid = ? ORDER BY created_at_iso DESC")
        .all(p.uid) as any[];
      return {
        uid: p.uid,
        fullName: p.full_name || p.uid,
        email: p.email || "",
        role: p.role,
        username: p.username_key || p.username || "",
        referralHandle: p.referral_handle || "",
        referralCode: p.referral_code || "",
        usernameSetupRequired: Number(p.username_setup_required || 0) === 1,
        referredByUid: p.referred_by_uid || null,
        referredByCode: p.referred_by_code || p.referred_by_handle || null,
        referrerInfo: referrer
          ? {
              uid: referrer.uid,
              fullName: referrer.full_name,
              username: referrer.username_key || referrer.username || referrer.referral_handle,
              referralCode: referrer.referral_code,
            }
          : null,
        migrationStatus: p.referral_migration_status || "NATIVE",
        downstreamReferralsCount: memberReferrals.length,
        downstreamReferrals: memberReferrals,
      };
    });

    res.json({ query: rawQ, count: results.length, results });
  });

  const collectCombinedLegacyMemberRecords = async (): Promise<{
    records: LegacyMemberRecord[];
    firestoreIncluded: boolean;
  }> => {
    const merged = new Map<string, LegacyMemberRecord>();

    const sqlUsers = db.prepare("SELECT * FROM users").all() as any[];
    for (const u of sqlUsers) {
      merged.set(u.id, {
        uid: u.id,
        email: u.email || "",
        fullName: u.full_name || "",
        role: u.role || "CAREGIVER",
        username: u.username || null,
        usernameKey: u.username_key || null,
        referralCode: u.referral_code || null,
        referredByUid: u.referred_by_uid || null,
        referredByCode: u.referred_by_code || null,
        usernameSetupRequired: Boolean(Number(u.username_setup_required || 0)),
      });
    }

    const sqlProfiles = db.prepare("SELECT * FROM user_referrals_profile").all() as any[];
    for (const p of sqlProfiles) {
      const existing = merged.get(p.uid);
      let prevHandles: string[] = [];
      try {
        prevHandles = JSON.parse(p.previous_handles_json || "[]");
      } catch {
        prevHandles = [];
      }
      let snap: Record<string, any> | null = null;
      try {
        snap = p.legacy_referral_snapshot_json ? JSON.parse(p.legacy_referral_snapshot_json) : null;
      } catch {
        snap = null;
      }
      merged.set(p.uid, {
        uid: p.uid,
        email: p.email || existing?.email || "",
        fullName: p.full_name || existing?.fullName || "",
        role: p.role || existing?.role || "CAREGIVER",
        username: p.username || existing?.username || null,
        usernameKey: p.username_key || existing?.usernameKey || null,
        referralHandle: p.referral_handle || null,
        previousHandles: prevHandles,
        referralCode: p.referral_code || existing?.referralCode || null,
        referredByUid: p.referred_by_uid || existing?.referredByUid || null,
        referredByCode: p.referred_by_code || existing?.referredByCode || null,
        referredByHandle: p.referred_by_handle || null,
        referralMigrationStatus: p.referral_migration_status || null,
        usernameSetupRequired:
          Boolean(Number(p.username_setup_required || 0)) || Boolean(existing?.usernameSetupRequired),
        legacyReferralSnapshot: snap,
      });
    }

    let firestoreIncluded = false;
    try {
      const fsUsers = await adminDb.collection("users").get();
      firestoreIncluded = true;
      for (const docSnap of fsUsers.docs) {
        const d = docSnap.data() as any;
        const uid = docSnap.id;
        const existing = merged.get(uid);
        merged.set(uid, {
          uid,
          email: d.email || existing?.email || "",
          fullName: d.fullName || d.full_name || existing?.fullName || "",
          role: d.role || existing?.role || "CLIENT",
          username: d.username || existing?.username || null,
          usernameKey: d.usernameKey || existing?.usernameKey || null,
          referralHandle: existing?.referralHandle || d.referralHandle || null,
          previousHandles: existing?.previousHandles || [],
          referralCode: d.referralCode || existing?.referralCode || null,
          referredByUid: d.referredByUid || existing?.referredByUid || null,
          referredByCode: d.referredByCode || existing?.referredByCode || null,
          referredByHandle: existing?.referredByHandle || d.referredByHandle || null,
          referralMigrationStatus: d.referralMigrationStatus || existing?.referralMigrationStatus || null,
          usernameSetupRequired:
            typeof d.usernameSetupRequired === "boolean"
              ? d.usernameSetupRequired
              : existing?.usernameSetupRequired,
          legacyReferralSnapshot: d.legacyReferralSnapshot || existing?.legacyReferralSnapshot || null,
        });
      }
    } catch {
      firestoreIncluded = false;
    }

    return {
      records: Array.from(merged.values()),
      firestoreIncluded,
    };
  };

  // ========================================================================
  // CONTENT CREATOR PROGRAM — STRICT READ-ONLY PARTNER APIS + SUPER ADMIN
  // Grounded in VACS E-Academy Content Creator Promotion & Cohort Revenue-Share Agreement
  // ========================================================================
  const CREATOR_CAMPAIGN_BRIEF = {
    tagline: OFFICIAL_CREATOR_AGREEMENT_DETAILS.tagline,
    websiteUrl: OFFICIAL_CREATOR_AGREEMENT_DETAILS.websiteUrl,
    agreementPdfUrl: OFFICIAL_CREATOR_AGREEMENT_DETAILS.agreementPdfUrl,
    modelLabel: OFFICIAL_CREATOR_AGREEMENT_DETAILS.modelLabel,
    brandRepresentative: OFFICIAL_CREATOR_AGREEMENT_DETAILS.brandRepresentative,
    location: OFFICIAL_CREATOR_AGREEMENT_DETAILS.location,
    contentMix: OFFICIAL_CREATOR_AGREEMENT_DETAILS.contentMix,
    initialTermDays: OFFICIAL_CREATOR_AGREEMENT_DETAILS.initialTermDays,
    reviewCadenceDays: OFFICIAL_CREATOR_AGREEMENT_DETAILS.reviewCadenceDays,
    evaluationGateDays: OFFICIAL_CREATOR_AGREEMENT_DETAILS.evaluationGateDays,
    terminationNoticeDays: OFFICIAL_CREATOR_AGREEMENT_DETAILS.terminationNoticeDays,
    payoutWindowDays: OFFICIAL_CREATOR_AGREEMENT_DETAILS.payoutWindowDays,
    leadPartnerTermMonths: OFFICIAL_CREATOR_AGREEMENT_DETAILS.leadPartnerTermMonths,
    videosPer30Days: OFFICIAL_CREATOR_AGREEMENT_DETAILS.videosPer30Days,
    videosFirst15Days: OFFICIAL_CREATOR_AGREEMENT_DETAILS.videosFirst15Days,
    scholarshipSeatValueNgn: OFFICIAL_CREATOR_AGREEMENT_DETAILS.scholarshipSeatValueNgn,
    scholarshipStateRequirement: OFFICIAL_CREATOR_AGREEMENT_DETAILS.scholarshipStateRequirement,
    campaignObjective: OFFICIAL_CREATOR_AGREEMENT_DETAILS.campaignObjective,
    coreMessage: OFFICIAL_CREATOR_AGREEMENT_DETAILS.coreMessage,
    targetAudience: OFFICIAL_CREATOR_AGREEMENT_DETAILS.targetAudience,
    contentDirection: OFFICIAL_CREATOR_AGREEMENT_DETAILS.contentDirection,
    trackingAndReporting: OFFICIAL_CREATOR_AGREEMENT_DETAILS.trackingAndReporting,
    standaloneRule: OFFICIAL_CREATOR_AGREEMENT_DETAILS.standaloneRule,
    falseScarcityRule: OFFICIAL_CREATOR_AGREEMENT_DETAILS.falseScarcityRule,
    scholarshipConditions: OFFICIAL_CREATOR_AGREEMENT_DETAILS.scholarshipConditions,
    adReinvestmentRule: OFFICIAL_CREATOR_AGREEMENT_DETAILS.adReinvestmentRule,
    ipLicenceRule: OFFICIAL_CREATOR_AGREEMENT_DETAILS.ipLicenceRule,
    disclosureRule: OFFICIAL_CREATOR_AGREEMENT_DETAILS.disclosureRule,
    confidentialityRule: OFFICIAL_CREATOR_AGREEMENT_DETAILS.confidentialityRule,
    payoutReversalRule: OFFICIAL_CREATOR_AGREEMENT_DETAILS.payoutReversalRule,
    governingLaw: OFFICIAL_CREATOR_AGREEMENT_DETAILS.governingLaw,
    videoConcepts: [
      {
        title: "Care is a skill, not just a good intention.",
        summary: "Introduce why practical training and supervision matter in everyday non-medical home care.",
      },
      {
        title: "What does a non-medical home-care assistant do?",
        summary: "Explain daily-living support honestly without implying nursing or clinical duties.",
      },
      {
        title: "Could caregiving be a skill you learn?",
        summary: "Introduce the VACS E-Academy and explain how to find verified cohort details.",
      },
      {
        title: "Dignity in everyday care.",
        summary: "Show respectful communication, patience, privacy, and compassion.",
      },
    ],
    mandatoryHashtags: ["#VACSEAcademy", "#VisitingAngelsNigeria", "#VACSCohort", "#CareDignityAlways"],
    permittedHashtags: ["#HomeCareTraining", "#CaregiversSkills", "#NonMedicalCare", "#LearnASkillNigeria", "#Owerri"],
    prohibitedHashtags: ["#NursingTraining", "#MedicalAssistant", "#GuaranteedJob", "#UKCareVisa"],
    brandColors: [
      { name: "Royal Navy", hex: "#212E61" },
      { name: "Champagne Gold", hex: "#CEA663" },
      { name: "Soft Teal", hex: "#A3C7CF" },
      { name: "Deep Gold", hex: "#86602B" },
      { name: "Cloud", hex: "#F7F8FA" },
      { name: "White", hex: "#FFFFFF" },
    ],
    allocationBreakdown: [
      { category: "Expansion & Capital Reserve", pct: 55, note: "Infrastructure, institutional scale, and long-term operating reserve" },
      { category: "Operations & Practical Costs", pct: 20, note: "Logistical coordination, operational materials, and delivery overhead" },
      { category: "Curriculum & Assessment", pct: 12, note: "Course delivery, educator evaluations, and cohort completion certification" },
      { category: "Creator Revenue Share", pct: 8, note: "Direct performance-based commission for cohort campaign partners" },
      { category: "Controlled Ad Reinvestment", pct: 5, note: "Dedicated advertising reserve managed internally by VACS (not owed to creators)" },
    ],
    callToAction: "Explore the VACS E-Academy and check the current cohort details at visitingangels.com.ng.",
    complianceNotice:
      "VACS provides non-medical home-care services and caregiver training. Do not describe training as a medical or nursing qualification, promise clinical services, publish false scarcity claims, or guarantee employment, salary, overseas visas, or enrolment outcomes.",
  };

  const computeCohortNetTuition = (c: any) => {
    const grossPublic = Math.max(0, Number(c?.gross_public_tuition_ngn || 0));
    const refunds = Math.max(0, Number(c?.refunds_ngn || 0));
    const processingFees = Math.max(0, Number(c?.processing_fees_ngn || 0));
    const discounts = Math.max(0, Number(c?.discounts_ngn || 0));
    const netCollected = Math.max(0, grossPublic - refunds - processingFees - discounts);
    return {
      grossPublicTuitionNgn: grossPublic,
      excludedStaffTuitionNgn: Math.max(0, Number(c?.excluded_staff_tuition_ngn || 0)),
      excludedStaffReferralTuitionNgn: Math.max(0, Number(c?.excluded_staff_referral_tuition_ngn || 0)),
      excludedScholarshipCount: Math.max(0, Number(c?.excluded_scholarship_count || 0)),
      refundsNgn: refunds,
      processingFeesNgn: processingFees,
      discountsNgn: discounts,
      netCollectedTuitionNgn: netCollected,
      publicPaidStudentsCount: Math.max(0, Number(c?.public_paid_students_count || 0)),
      instalmentPaymentsCount: Math.max(0, Number(c?.instalment_payments_count || 0)),
    };
  };

  const formatCreatorProfileSafe = (p: any) => {
    const videos15 = Math.max(0, Number(p.videos_first_15_days || 0));
    const videos30 = Math.max(0, Number(p.videos_total_30_days || 0));
    const views = Math.max(0, Number(p.cumulative_views || 0));
    const enquiries = Math.max(0, Number(p.qualified_enquiries || 0));
    const conversions = Math.max(0, Number(p.paid_enrollments_attributed || 0));
    const breaches = Math.max(0, Number(p.compliance_breaches || 0));
    const deliverablesPassed = videos15 >= 2 && breaches === 0;
    const trafficPassed = views >= 2500 || enquiries >= 10;
    const conversionPassed = conversions >= 2;
    const gatePassed = deliverablesPassed && trafficPassed && conversionPassed;

    return {
      uid: p.uid,
      email: p.email,
      fullName: p.full_name,
      legalName: p.legal_name || p.full_name,
      platform: p.platform || "TikTok / Instagram",
      socialHandle: p.social_handle || "",
      commissionRatePct: Number(p.commission_rate_pct || 8),
      tierStatus: p.tier_status || "BASELINE_8",
      agreementStartDate: p.agreement_start_date || null,
      agreementEndDate: p.agreement_end_date || null,
      videosFirst15Days: videos15,
      videosTotal30Days: videos30,
      cumulativeViews: views,
      qualifiedEnquiries: enquiries,
      paidEnrollmentsAttributed: conversions,
      complianceBreaches: breaches,
      scholarshipSeatStatus: p.scholarship_seat_status || "LOCKED",
      scholarshipNomineeState: p.scholarship_nominee_state || "Imo State, Nigeria",
      bankName: p.bank_name || "",
      accountNumberMasked: p.account_number
        ? `${"*".repeat(Math.max(0, String(p.account_number).length - 4))}${String(p.account_number).slice(-4)}`
        : "",
      accountName: p.account_name || "",
      performanceGate: {
        deliverablesPassed,
        trafficPassed,
        conversionPassed,
        gatePassed,
        targets: {
          videos15Days: 2,
          videos30Days: 4,
          views: 2500,
          enquiries: 10,
          paidEnrollments: 2,
        },
      },
      updatedAtIso: p.updated_at_iso,
    };
  };

  const syncLiveAcademyTuitionIntoCohort = (cohortId: string) => {
    const cohort = db.prepare("SELECT * FROM creator_cohorts WHERE id = ?").get(cohortId) as any;
    if (!cohort) return null;

    const paidRows = db
      .prepare("SELECT user_id, amount_ngn, payment_type, verified_at_iso, created_at_iso FROM academy_tuition_payments WHERE status = 'PAID'")
      .all() as any[];

    const certStmt = db.prepare("SELECT user_type FROM user_certifications WHERE user_id = ? LIMIT 1");
    const refProfStmt = db.prepare("SELECT user_type, role, referred_by_uid FROM user_referrals_profile WHERE uid = ? LIMIT 1");
    const referrerStmt = db.prepare("SELECT role, user_type FROM user_referrals_profile WHERE uid = ? LIMIT 1");
    const userRowStmt = db.prepare("SELECT role FROM users WHERE id = ? LIMIT 1");
    const refRowStmt = db.prepare(
      "SELECT referrer_uid FROM referrals WHERE referee_uid = ? AND program_type = 'ACADEMY' AND status != 'VOIDED' ORDER BY created_at_iso DESC LIMIT 1"
    );

    const STAFF_ROLES = new Set(["CAREGIVER", "RN", "HR", "ADMIN", "HM", "HEAD_MASTER", "SUPER_ADMIN", "STAFF"]);

    let grossPublic = 0;
    let excludedStaff = 0;
    let excludedStaffRef = 0;
    const publicStudentSet = new Set<string>();
    let instalmentCount = 0;

    for (const row of paidRows) {
      const amount = Math.max(0, Number(row.amount_ngn || 0));
      if (amount <= 0) continue;
      const payDate = String(row.verified_at_iso || row.created_at_iso || "").slice(0, 10);
      if (cohort.window_start && payDate && payDate < cohort.window_start) continue;
      if (cohort.window_end && payDate && payDate > cohort.window_end) continue;

      const uid = String(row.user_id || "").trim();
      const certRow = certStmt.get(uid) as any;
      const refProf = refProfStmt.get(uid) as any;
      const userRow = userRowStmt.get(uid) as any;

      const isStaffLearner =
        String(certRow?.user_type || "").toUpperCase() === "STAFF" ||
        String(refProf?.user_type || "").toUpperCase() === "STAFF" ||
        STAFF_ROLES.has(String(userRow?.role || "").toUpperCase()) ||
        STAFF_ROLES.has(String(refProf?.role || "").toUpperCase());

      if (isStaffLearner) {
        excludedStaff += amount;
        continue;
      }

      // Check Section 4 exclusion: students enrolled through VACS internal staff referral codes/links
      const refRow = refRowStmt.get(uid) as any;
      const referrerUid = String(refRow?.referrer_uid || refProf?.referred_by_uid || "").trim();
      let referredByInternalStaff = false;
      if (referrerUid) {
        const referrerProf = referrerStmt.get(referrerUid) as any;
        const referrerUser = userRowStmt.get(referrerUid) as any;
        referredByInternalStaff =
          String(referrerProf?.user_type || "").toUpperCase() === "STAFF" ||
          STAFF_ROLES.has(String(referrerProf?.role || "").toUpperCase()) ||
          STAFF_ROLES.has(String(referrerUser?.role || "").toUpperCase());
      }

      if (referredByInternalStaff) {
        excludedStaffRef += amount;
        continue;
      }

      grossPublic += amount;
      if (uid) publicStudentSet.add(uid);
      if (String(row.payment_type || "").toUpperCase() !== "FULL_PROGRAM") {
        instalmentCount += 1;
      }
    }

    const nowIso = new Date().toISOString();
    db.prepare(`
      UPDATE creator_cohorts
      SET gross_public_tuition_ngn = ?,
          excluded_staff_tuition_ngn = ?,
          excluded_staff_referral_tuition_ngn = ?,
          public_paid_students_count = ?,
          instalment_payments_count = ?,
          updated_at_iso = ?
      WHERE id = ?
    `).run(grossPublic, excludedStaff, excludedStaffRef, publicStudentSet.size, instalmentCount, nowIso, cohortId);

    return db.prepare("SELECT * FROM creator_cohorts WHERE id = ?").get(cohortId) as any;
  };

  // STRICT READ-ONLY Content Creator Dashboard (zero student PII returned)
  app.get("/api/creator/dashboard", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in to view your Content Creator dashboard." });
    }
    const actor = await resolveVerifiedStaffContext(req);
    const isSuper = Boolean(actor?.isSuper || caller.email === "princewill.iwuoha@gmail.com");

    const requestedUid = typeof req.query.uid === "string" ? req.query.uid.trim() : "";
    const targetUid = isSuper && requestedUid ? requestedUid : caller.uid;

    // Look up creator profile by uid or email (case-insensitive)
    let creatorRow = db.prepare("SELECT * FROM creator_profiles WHERE uid = ?").get(targetUid) as any;
    if (!creatorRow && targetUid === caller.uid && caller.email) {
      creatorRow = db
        .prepare("SELECT * FROM creator_profiles WHERE lower(email) = ? LIMIT 1")
        .get(caller.email.toLowerCase().trim()) as any;
    }

    // Verify access: must be CONTENT_CREATOR (or enrolled in creator_profiles) or Super Admin
    let isAuthorizedCreator = isSuper || Boolean(creatorRow);
    if (!isAuthorizedCreator) {
      const refProf = db.prepare("SELECT role FROM user_referrals_profile WHERE uid = ?").get(caller.uid) as any;
      const uRow = db.prepare("SELECT role FROM users WHERE id = ?").get(caller.uid) as any;
      if (
        String(refProf?.role || "").toUpperCase() === "CONTENT_CREATOR" ||
        String(uRow?.role || "").toUpperCase() === "CONTENT_CREATOR"
      ) {
        isAuthorizedCreator = true;
      } else {
        try {
          const fsUser = await adminDb.collection("users").doc(caller.uid).get();
          if (fsUser.exists && String(fsUser.data()?.role || "").toUpperCase() === "CONTENT_CREATOR") {
            isAuthorizedCreator = true;
          }
        } catch {
          // ignore if Admin SDK unavailable
        }
      }
    }

    if (!isAuthorizedCreator) {
      return res.status(403).json({
        error: "This dashboard is strictly reserved for approved VACS Content Creator partners.",
      });
    }

    // Provision a read-only zeroed baseline creator row if approved user just signed in for first time
    if (!creatorRow && !isSuper) {
      const nowIso = new Date().toISOString();
      const start = nowIso.slice(0, 10);
      const end = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const displayName = caller.email ? caller.email.split("@")[0] : "VACS Creator";
      db.prepare(`
        INSERT OR IGNORE INTO creator_profiles (
          uid, email, full_name, legal_name, platform, social_handle,
          commission_rate_pct, tier_status, agreement_start_date, agreement_end_date,
          created_at_iso, updated_at_iso
        ) VALUES (?, ?, ?, ?, 'TikTok / Instagram', '', 8, 'BASELINE_8', ?, ?, ?, ?)
      `).run(caller.uid, caller.email || "", displayName, displayName, start, end, nowIso, nowIso);
      creatorRow = db.prepare("SELECT * FROM creator_profiles WHERE uid = ?").get(caller.uid) as any;
    }

    const refProfile = ensureReferralProfile({
      uid: creatorRow?.uid || targetUid,
      email: creatorRow?.email || caller.email || "",
      role: "CONTENT_CREATOR",
      userType: "PUBLIC",
      fullName: creatorRow?.full_name || "VACS Creator Partner",
    });

    const cohortsRaw = db
      .prepare("SELECT * FROM creator_cohorts ORDER BY created_at_iso DESC")
      .all() as any[];

    const ratePct = Number(creatorRow?.commission_rate_pct || 8);
    const cohorts = cohortsRaw.map((c) => {
      const calc = computeCohortNetTuition(c);
      const estimatedCommissionNgn = Math.round(calc.netCollectedTuitionNgn * (ratePct / 100));
      return {
        id: c.id,
        cohortName: c.cohort_name,
        cohortTag: c.cohort_tag,
        windowStart: c.window_start,
        windowEnd: c.window_end,
        status: c.status,
        payoutDueDate: c.payout_due_date,
        ...calc,
        commissionRatePct: ratePct,
        estimatedCommissionNgn,
        updatedAtIso: c.updated_at_iso,
      };
    });

    const activeCohort = cohorts.find((c) => c.status === "ACTIVE") || cohorts[0] || null;

    const statementsRaw = creatorRow
      ? (db
          .prepare("SELECT * FROM creator_payout_statements WHERE creator_uid = ? ORDER BY created_at_iso DESC")
          .all(creatorRow.uid) as any[])
      : [];

    const statements = statementsRaw.map((s) => ({
      id: s.id,
      cohortId: s.cohort_id,
      periodLabel: s.period_label,
      netCollectedTuitionNgn: Number(s.net_collected_tuition_ngn || 0),
      commissionRatePct: Number(s.commission_rate_pct || 8),
      commissionEarnedNgn: Number(s.commission_earned_ngn || 0),
      deductionsNote: s.deductions_note || "",
      status: s.status,
      payoutDueDate: s.payout_due_date || null,
      bankReference: s.bank_reference || "",
      paidAtIso: s.paid_at_iso || null,
      createdAtIso: s.created_at_iso,
    }));

    const totalPaidNgn = statements
      .filter((s) => s.status === "PAID")
      .reduce((sum, s) => sum + s.commissionEarnedNgn, 0);
    const totalPendingNgn = statements
      .filter((s) => s.status !== "PAID")
      .reduce((sum, s) => sum + s.commissionEarnedNgn, 0);

    return res.json({
      readOnly: true,
      allowedSelfMutations: ["username", "password"],
      creator: creatorRow ? formatCreatorProfileSafe(creatorRow) : null,
      account: {
        uid: refProfile?.uid || targetUid,
        email: creatorRow?.email || caller.email || "",
        username: refProfile?.username_key || refProfile?.username || "",
        referralCode: refProfile?.referral_code || "",
        totalClicks: Number(refProfile?.total_clicks || 0),
      },
      activeCohort,
      cohorts,
      statements,
      summary: {
        commissionRatePct: ratePct,
        totalPaidNgn,
        totalPendingNgn,
        activeEstimatedCommissionNgn: activeCohort?.estimatedCommissionNgn || 0,
        activeNetCollectedTuitionNgn: activeCohort?.netCollectedTuitionNgn || 0,
      },
      campaignBrief: CREATOR_CAMPAIGN_BRIEF,
      privacyNotice:
        "Student personal, contact, and individual financial records are strictly excluded from creator reporting. All figures reflect aggregated cohort-level totals only.",
    });
  });

  // Super Admin ONLY: Overview of all creators, cohorts, and payout statements
  app.get("/api/superadmin/creators/overview", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller) return res.status(401).json({ error: "Authentication required." });
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor?.isSuper && caller.email !== "princewill.iwuoha@gmail.com") {
      return res.status(403).json({ error: "Only Super Admin can manage the Content Creator Program." });
    }

    const creators = (db.prepare("SELECT * FROM creator_profiles ORDER BY updated_at_iso DESC").all() as any[]).map((p) => ({
      ...formatCreatorProfileSafe(p),
      accountNumber: p.account_number || "",
      notes: p.notes || "",
    }));
    const cohorts = (db.prepare("SELECT * FROM creator_cohorts ORDER BY created_at_iso DESC").all() as any[]).map((c) => ({
      id: c.id,
      cohortName: c.cohort_name,
      cohortTag: c.cohort_tag,
      windowStart: c.window_start,
      windowEnd: c.window_end,
      status: c.status,
      payoutDueDate: c.payout_due_date,
      ...computeCohortNetTuition(c),
      updatedAtIso: c.updated_at_iso,
    }));
    const statements = (
      db.prepare("SELECT * FROM creator_payout_statements ORDER BY created_at_iso DESC").all() as any[]
    ).map((s) => ({
      id: s.id,
      creatorUid: s.creator_uid,
      cohortId: s.cohort_id,
      periodLabel: s.period_label,
      netCollectedTuitionNgn: Number(s.net_collected_tuition_ngn || 0),
      commissionRatePct: Number(s.commission_rate_pct || 8),
      commissionEarnedNgn: Number(s.commission_earned_ngn || 0),
      deductionsNote: s.deductions_note || "",
      status: s.status,
      payoutDueDate: s.payout_due_date || null,
      bankReference: s.bank_reference || "",
      paidAtIso: s.paid_at_iso || null,
      createdAtIso: s.created_at_iso,
    }));

    const outreachRows = db
      .prepare("SELECT batch_label, outreach_status, is_excluded FROM crm_leads WHERE lead_type = 'CREATOR_OUTREACH'")
      .all() as any[];
    const outreachSummary = {
      totalActiveProspects: outreachRows.filter((r) => !r.is_excluded).length,
      excludedCount: outreachRows.filter((r) => Boolean(r.is_excluded)).length,
      batch1Count: outreachRows.filter((r) => !r.is_excluded && String(r.batch_label || "").startsWith("Batch 1")).length,
      batch2Count: outreachRows.filter((r) => !r.is_excluded && String(r.batch_label || "").startsWith("Batch 2")).length,
      batch3Count: outreachRows.filter((r) => !r.is_excluded && String(r.batch_label || "").startsWith("Batch 3")).length,
      contactedCount: outreachRows.filter((r) => !r.is_excluded && r.outreach_status && r.outreach_status !== "Not contacted").length,
      interestedCount: outreachRows.filter((r) => !r.is_excluded && ["Interested", "Terms requested", "Replied"].includes(String(r.outreach_status || ""))).length,
      commissionAcceptedCount: outreachRows.filter((r) => !r.is_excluded && r.outreach_status === "Commission accepted").length,
      fixedFeeOnlyCount: outreachRows.filter((r) => !r.is_excluded && r.outreach_status === "Fixed-fee only").length,
    };

    return res.json({ creators, cohorts, statements, outreachSummary });
  });

  // Super Admin ONLY: Create / update Content Creator partner profile & 15-day gate metrics
  app.post("/api/superadmin/creators/profile", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller) return res.status(401).json({ error: "Authentication required." });
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor?.isSuper && caller.email !== "princewill.iwuoha@gmail.com") {
      return res.status(403).json({ error: "Only Super Admin can update Content Creator profiles." });
    }

    const b = req.body || {};
    const email = String(b.email || "").trim().toLowerCase();
    const uid = String(b.uid || `creator_${crypto.createHash("sha256").update(email || String(Date.now())).digest("hex").slice(0, 12)}`).trim();
    const fullName = String(b.fullName || "").trim();
    if (!email || !fullName) {
      return res.status(400).json({ error: "Creator full name and email are required." });
    }

    const rateRaw = Number(b.commissionRatePct);
    const commissionRatePct = rateRaw === 15 ? 15 : 8;
    const tierStatus =
      b.tierStatus === "SUSPENDED"
        ? "SUSPENDED"
        : commissionRatePct === 15
          ? "LEAD_PARTNER_15"
          : "BASELINE_8";
    const scholarshipSeatStatus = ["LOCKED", "UNLOCKED", "REDEEMED", "VOIDED"].includes(String(b.scholarshipSeatStatus || ""))
      ? String(b.scholarshipSeatStatus)
      : "LOCKED";

    const nowIso = new Date().toISOString();
    const existing = db.prepare("SELECT * FROM creator_profiles WHERE uid = ? OR lower(email) = ? LIMIT 1").get(uid, email) as any;
    const targetUid = existing ? existing.uid : uid;

    if (existing) {
      db.prepare(`
        UPDATE creator_profiles
        SET email = ?, full_name = ?, legal_name = ?, platform = ?, social_handle = ?,
            commission_rate_pct = ?, tier_status = ?, agreement_start_date = ?, agreement_end_date = ?,
            videos_first_15_days = ?, videos_total_30_days = ?, cumulative_views = ?,
            qualified_enquiries = ?, paid_enrollments_attributed = ?, compliance_breaches = ?,
            scholarship_seat_status = ?, scholarship_nominee_state = ?,
            bank_name = ?, account_number = ?, account_name = ?, notes = ?, updated_at_iso = ?
        WHERE uid = ?
      `).run(
        email,
        fullName,
        String(b.legalName || fullName).trim(),
        String(b.platform || existing.platform || "TikTok / Instagram").trim(),
        String(b.socialHandle || "").trim(),
        commissionRatePct,
        tierStatus,
        b.agreementStartDate || existing.agreement_start_date || nowIso.slice(0, 10),
        b.agreementEndDate || existing.agreement_end_date || new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
        Math.max(0, Math.floor(Number(b.videosFirst15Days ?? existing.videos_first_15_days ?? 0))),
        Math.max(0, Math.floor(Number(b.videosTotal30Days ?? existing.videos_total_30_days ?? 0))),
        Math.max(0, Math.floor(Number(b.cumulativeViews ?? existing.cumulative_views ?? 0))),
        Math.max(0, Math.floor(Number(b.qualifiedEnquiries ?? existing.qualified_enquiries ?? 0))),
        Math.max(0, Math.floor(Number(b.paidEnrollmentsAttributed ?? existing.paid_enrollments_attributed ?? 0))),
        Math.max(0, Math.floor(Number(b.complianceBreaches ?? existing.compliance_breaches ?? 0))),
        scholarshipSeatStatus,
        String(b.scholarshipNomineeState || existing.scholarship_nominee_state || "Imo State, Nigeria").trim(),
        String(b.bankName ?? existing.bank_name ?? "").trim(),
        String(b.accountNumber ?? existing.account_number ?? "").trim(),
        String(b.accountName ?? existing.account_name ?? "").trim(),
        String(b.notes ?? existing.notes ?? "").trim(),
        nowIso,
        targetUid
      );
    } else {
      const start = b.agreementStartDate || nowIso.slice(0, 10);
      const end =
        b.agreementEndDate ||
        new Date(Date.now() + (commissionRatePct === 15 ? 365 : 90) * 86400000).toISOString().slice(0, 10);
      db.prepare(`
        INSERT INTO creator_profiles (
          uid, email, full_name, legal_name, platform, social_handle,
          commission_rate_pct, tier_status, agreement_start_date, agreement_end_date,
          videos_first_15_days, videos_total_30_days, cumulative_views,
          qualified_enquiries, paid_enrollments_attributed, compliance_breaches,
          scholarship_seat_status, scholarship_nominee_state,
          bank_name, account_number, account_name, notes, created_at_iso, updated_at_iso
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        targetUid,
        email,
        fullName,
        String(b.legalName || fullName).trim(),
        String(b.platform || "TikTok / Instagram").trim(),
        String(b.socialHandle || "").trim(),
        commissionRatePct,
        tierStatus,
        start,
        end,
        Math.max(0, Math.floor(Number(b.videosFirst15Days || 0))),
        Math.max(0, Math.floor(Number(b.videosTotal30Days || 0))),
        Math.max(0, Math.floor(Number(b.cumulativeViews || 0))),
        Math.max(0, Math.floor(Number(b.qualifiedEnquiries || 0))),
        Math.max(0, Math.floor(Number(b.paidEnrollmentsAttributed || 0))),
        Math.max(0, Math.floor(Number(b.complianceBreaches || 0))),
        scholarshipSeatStatus,
        String(b.scholarshipNomineeState || "Imo State, Nigeria").trim(),
        String(b.bankName || "").trim(),
        String(b.accountNumber || "").trim(),
        String(b.accountName || "").trim(),
        String(b.notes || "").trim(),
        nowIso,
        nowIso
      );
    }

    // Ensure matching user_referrals_profile has CONTENT_CREATOR role if it's a standalone creator account
    ensureReferralProfile({
      uid: targetUid,
      email,
      role: "CONTENT_CREATOR",
      userType: "PUBLIC",
      fullName,
    });

    if (existing && (Number(existing.commission_rate_pct || 8) !== commissionRatePct || existing.tier_status !== tierStatus)) {
      recordServerAuditLog({
        actor,
        action: "CREATOR_GATE_DECISION",
        details: `Creator ${targetUid} rate/tier updated from ${existing.commission_rate_pct}% (${existing.tier_status}) to ${commissionRatePct}% (${tierStatus}). Note: ${String(b.notes || b.overrideReason || "manual review").slice(0, 240)}`,
        targetId: targetUid,
      });
    }

    const saved = db.prepare("SELECT * FROM creator_profiles WHERE uid = ?").get(targetUid) as any;
    return res.json({ success: true, creator: formatCreatorProfileSafe(saved) });
  });

  // Super Admin ONLY: Create / update cohort financials
  app.post("/api/superadmin/creators/cohorts", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller) return res.status(401).json({ error: "Authentication required." });
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor?.isSuper && caller.email !== "princewill.iwuoha@gmail.com") {
      return res.status(403).json({ error: "Only Super Admin can update cohort financials." });
    }

    const b = req.body || {};
    const id = String(b.id || `COHORT-${Date.now()}`).trim();
    const cohortName = String(b.cohortName || "").trim();
    if (!cohortName) return res.status(400).json({ error: "Cohort name is required." });

    const nowIso = new Date().toISOString();
    const status = ["ACTIVE", "CLOSED", "RECONCILED"].includes(String(b.status || ""))
      ? String(b.status)
      : "ACTIVE";
    const existing = db.prepare("SELECT * FROM creator_cohorts WHERE id = ?").get(id) as any;

    if (existing) {
      db.prepare(`
        UPDATE creator_cohorts
        SET cohort_name = ?, cohort_tag = ?, window_start = ?, window_end = ?, status = ?,
            gross_public_tuition_ngn = ?, excluded_staff_tuition_ngn = ?, excluded_staff_referral_tuition_ngn = ?,
            excluded_scholarship_count = ?, refunds_ngn = ?, processing_fees_ngn = ?, discounts_ngn = ?,
            public_paid_students_count = ?, instalment_payments_count = ?, payout_due_date = ?, updated_at_iso = ?
        WHERE id = ?
      `).run(
        cohortName,
        String(b.cohortTag || existing.cohort_tag || "#VACSCohort").trim(),
        String(b.windowStart || existing.window_start).slice(0, 10),
        String(b.windowEnd || existing.window_end).slice(0, 10),
        status,
        Math.max(0, Number(b.grossPublicTuitionNgn ?? existing.gross_public_tuition_ngn ?? 0)),
        Math.max(0, Number(b.excludedStaffTuitionNgn ?? existing.excluded_staff_tuition_ngn ?? 0)),
        Math.max(0, Number(b.excludedStaffReferralTuitionNgn ?? existing.excluded_staff_referral_tuition_ngn ?? 0)),
        Math.max(0, Math.floor(Number(b.excludedScholarshipCount ?? existing.excluded_scholarship_count ?? 0))),
        Math.max(0, Number(b.refundsNgn ?? existing.refunds_ngn ?? 0)),
        Math.max(0, Number(b.processingFeesNgn ?? existing.processing_fees_ngn ?? 0)),
        Math.max(0, Number(b.discountsNgn ?? existing.discounts_ngn ?? 0)),
        Math.max(0, Math.floor(Number(b.publicPaidStudentsCount ?? existing.public_paid_students_count ?? 0))),
        Math.max(0, Math.floor(Number(b.instalmentPaymentsCount ?? existing.instalment_payments_count ?? 0))),
        b.payoutDueDate || existing.payout_due_date || null,
        nowIso,
        id
      );
    } else {
      db.prepare(`
        INSERT INTO creator_cohorts (
          id, cohort_name, cohort_tag, window_start, window_end, status,
          gross_public_tuition_ngn, excluded_staff_tuition_ngn, excluded_staff_referral_tuition_ngn,
          excluded_scholarship_count, refunds_ngn, processing_fees_ngn, discounts_ngn,
          public_paid_students_count, instalment_payments_count, payout_due_date,
          created_at_iso, updated_at_iso
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        cohortName,
        String(b.cohortTag || "#VACSCohort").trim(),
        String(b.windowStart || nowIso.slice(0, 10)).slice(0, 10),
        String(b.windowEnd || new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10)).slice(0, 10),
        status,
        Math.max(0, Number(b.grossPublicTuitionNgn || 0)),
        Math.max(0, Number(b.excludedStaffTuitionNgn || 0)),
        Math.max(0, Number(b.excludedStaffReferralTuitionNgn || 0)),
        Math.max(0, Math.floor(Number(b.excludedScholarshipCount || 0))),
        Math.max(0, Number(b.refundsNgn || 0)),
        Math.max(0, Number(b.processingFeesNgn || 0)),
        Math.max(0, Number(b.discountsNgn || 0)),
        Math.max(0, Math.floor(Number(b.publicPaidStudentsCount || 0))),
        Math.max(0, Math.floor(Number(b.instalmentPaymentsCount || 0))),
        b.payoutDueDate || null,
        nowIso,
        nowIso
      );
    }

    const saved = db.prepare("SELECT * FROM creator_cohorts WHERE id = ?").get(id) as any;
    return res.json({ success: true, cohort: { id: saved.id, cohortName: saved.cohort_name, ...computeCohortNetTuition(saved) } });
  });

  // Super Admin ONLY: Pull real paid Academy tuition (excluding staff & staff-referred students) into cohort
  app.post("/api/superadmin/creators/sync-live-tuition", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller) return res.status(401).json({ error: "Authentication required." });
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor?.isSuper && caller.email !== "princewill.iwuoha@gmail.com") {
      return res.status(403).json({ error: "Only Super Admin can sync live cohort tuition." });
    }
    const cohortId = String(req.body?.cohortId || "").trim();
    if (!cohortId) return res.status(400).json({ error: "cohortId is required." });
    const synced = syncLiveAcademyTuitionIntoCohort(cohortId);
    if (!synced) return res.status(404).json({ error: "Cohort not found." });
    return res.json({ success: true, cohort: { id: synced.id, cohortName: synced.cohort_name, ...computeCohortNetTuition(synced) } });
  });

  // Super Admin ONLY: Create / reconcile / mark paid a creator payout statement
  app.post("/api/superadmin/creators/statements", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller) return res.status(401).json({ error: "Authentication required." });
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor?.isSuper && caller.email !== "princewill.iwuoha@gmail.com") {
      return res.status(403).json({ error: "Only Super Admin can issue or update creator payout statements." });
    }

    const b = req.body || {};
    const creatorUid = String(b.creatorUid || "").trim();
    const cohortId = String(b.cohortId || "").trim();
    if (!creatorUid || !cohortId) {
      return res.status(400).json({ error: "creatorUid and cohortId are required." });
    }
    const creator = db.prepare("SELECT * FROM creator_profiles WHERE uid = ?").get(creatorUid) as any;
    const cohort = db.prepare("SELECT * FROM creator_cohorts WHERE id = ?").get(cohortId) as any;
    if (!creator || !cohort) {
      return res.status(404).json({ error: "Creator profile or cohort not found." });
    }

    const calc = computeCohortNetTuition(cohort);
    const ratePct = Number(b.commissionRatePct || creator.commission_rate_pct || 8);
    const earnedNgn = Math.round(calc.netCollectedTuitionNgn * (ratePct / 100));
    const status = ["ESTIMATED", "RECONCILED", "PAID"].includes(String(b.status || ""))
      ? String(b.status)
      : "ESTIMATED";
    const nowIso = new Date().toISOString();
    const id = String(b.id || `CSTM-${Date.now()}`).trim();
    const paidAtIso = status === "PAID" ? (b.paidAtIso || nowIso) : null;
    const periodLabel = String(b.periodLabel || cohort.cohort_name || "Active Cohort").trim();

    const existingByPeriod = !b.id
      ? (db
          .prepare(
            "SELECT * FROM creator_payout_statements WHERE creator_uid = ? AND cohort_id = ? AND period_label = ? LIMIT 1"
          )
          .get(creatorUid, cohortId, periodLabel) as any)
      : null;
    if (existingByPeriod && existingByPeriod.status === "PAID" && status !== "PAID") {
      return res.status(409).json({
        error: "DUPLICATE_STATEMENT",
        message: "A PAID statement already exists for this creator, cohort, and period.",
      });
    }
    const resolvedId = existingByPeriod ? existingByPeriod.id : id;
    const existing = db.prepare("SELECT id FROM creator_payout_statements WHERE id = ?").get(resolvedId) as any;
    if (existing) {
      db.prepare(`
        UPDATE creator_payout_statements
        SET status = ?, net_collected_tuition_ngn = ?, commission_rate_pct = ?,
            commission_earned_ngn = ?, deductions_note = ?, payout_due_date = ?,
            bank_reference = ?, paid_at_iso = ?, updated_at_iso = ?
        WHERE id = ?
      `).run(
        status,
        calc.netCollectedTuitionNgn,
        ratePct,
        earnedNgn,
        String(b.deductionsNote || "").trim(),
        b.payoutDueDate || cohort.payout_due_date || null,
        String(b.bankReference || "").trim(),
        paidAtIso,
        nowIso,
        resolvedId
      );
    } else {
      db.prepare(`
        INSERT INTO creator_payout_statements (
          id, creator_uid, cohort_id, period_label, net_collected_tuition_ngn,
          commission_rate_pct, commission_earned_ngn, deductions_note, status,
          payout_due_date, bank_reference, paid_at_iso, created_at_iso, updated_at_iso
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        resolvedId,
        creatorUid,
        cohortId,
        periodLabel,
        calc.netCollectedTuitionNgn,
        ratePct,
        earnedNgn,
        String(b.deductionsNote || "").trim(),
        status,
        b.payoutDueDate || cohort.payout_due_date || null,
        String(b.bankReference || "").trim(),
        paidAtIso,
        nowIso,
        nowIso
      );
    }

    recordServerAuditLog({
      actor,
      action: existing ? "CREATOR_STATEMENT_UPDATED" : "CREATOR_STATEMENT_CREATED",
      details: `Creator statement ${resolvedId} (${creatorUid}, cohort=${cohortId}, rate=${ratePct}%, earned=₦${earnedNgn}, status=${status}).`,
      targetId: resolvedId,
    });
    const saved = db.prepare("SELECT * FROM creator_payout_statements WHERE id = ?").get(resolvedId) as any;
    return res.json({ success: true, statement: saved, duplicateReused: Boolean(existingByPeriod) });
  });

  // ========================================================================
  // TENDAWELL REFERRAL PARTNER APIS (CONFIGURABLE, HOME-CARE ONLY, NDPA 2023)
  // ========================================================================
  registerTendawellRoutes({
    app,
    db,
    resolveActor: resolveVerifiedStaffContext,
    recordGlobalAudit: recordServerAuditLog,
  });

  // ========================================================================
  // E-ACADEMY PRIVATE VIDEO ROUTES (SIGNED URLS, AUDIT, PROGRESS, ANALYTICS)
  // ========================================================================
  registerAcademyVideoRoutes({
    app,
    db,
    adminDb,
    adminStorageBucket: () => {
      try {
        const bucketName =
          process.env.VITE_FIREBASE_STORAGE_BUCKET ||
          process.env.FIREBASE_STORAGE_BUCKET ||
          "gen-lang-client-0959347471.firebasestorage.app";
        return gdAdmin.storage().bucket(bucketName);
      } catch {
        return null;
      }
    },
    resolveActor: async (req) => {
      const actor = await resolveVerifiedStaffContext(req);
      if (!actor) return null;
      // Ensure public academy learners are strictly gated by paidLevels even if users row defaults to CAREGIVER
      if (actor.role === "CAREGIVER" && !actor.isSuper) {
        try {
          const certRow = db
            .prepare("SELECT user_type FROM user_certifications WHERE user_id = ? LIMIT 1")
            .get(actor.uid) as any;
          if (String(certRow?.user_type || "").toUpperCase() === "PUBLIC") {
            return { ...actor, role: "ACADEMY_STUDENT" };
          }
        } catch {
          // keep resolved role
        }
      }
      return actor;
    },
    getFeeEntitlement: (userId) => {
      const cert = getOrCreateCertRecord(userId);
      return {
        paidLevels: Array.isArray(cert.paidLevels) ? cert.paidLevels : [],
        fullTuitionPaid: Boolean(cert.fullTuitionPaid),
      };
    },
  });

  app.post("/api/superadmin/referrals/migrate-dry-run", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller) {
      return res.status(401).json({ error: "Authentication required." });
    }
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor?.isSuper && caller.email !== "princewill.iwuoha@gmail.com") {
      return res.status(403).json({ error: "Only the Super Admin can inspect or run identity migrations." });
    }

    const { records, firestoreIncluded } = await collectCombinedLegacyMemberRecords();
    const report = planLegacyReferralMigration(records);
    return res.json({
      mode: "DRY_RUN",
      backupAdvice:
        "Export a Firestore + SQLite (vacs.db) backup snapshot before applying legacy migration changes.",
      firestoreIncluded,
      ...report,
    });
  });

  app.post("/api/superadmin/referrals/migrate-apply", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller) {
      return res.status(401).json({ error: "Authentication required." });
    }
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor?.isSuper && caller.email !== "princewill.iwuoha@gmail.com") {
      return res.status(403).json({ error: "Only the Super Admin can execute legacy migration." });
    }

    const body = req.body || {};
    if (body.confirmDryRunReviewed !== true || body.confirmBackupTaken !== true) {
      return res.status(400).json({
        error: "Safety check required: confirm that you reviewed the dry-run report and saved a backup first.",
        code: "MIGRATION_CONFIRMATION_REQUIRED",
      });
    }

    const { records, firestoreIncluded } = await collectCombinedLegacyMemberRecords();
    const plan = planLegacyReferralMigration(records);
    if (body.expectedDryRunHash && String(body.expectedDryRunHash) !== plan.dryRunHash) {
      return res.status(409).json({
        error: "Database state changed since your dry-run preview. Re-run Dry-Run before applying.",
        code: "DRY_RUN_STALE",
        latestDryRunHash: plan.dryRunHash,
      });
    }

    const nowIso = new Date().toISOString();
    let sqliteUpdated = 0;
    const applySqliteTx = db.transaction(() => {
      for (const item of plan.items) {
        if (item.action === "ALREADY_MIGRATED") continue;
        const existingProf = db
          .prepare("SELECT uid FROM user_referrals_profile WHERE uid = ?")
          .get(item.uid) as any;
        const snapJson = JSON.stringify(item.legacySnapshot);

        if (existingProf) {
          db.prepare(`
            UPDATE user_referrals_profile
            SET username = ?,
                username_key = ?,
                username_setup_required = ?,
                referral_code = ?,
                referral_handle = ?,
                referred_by_uid = COALESCE(NULLIF(referred_by_uid, ''), ?),
                referred_by_code = COALESCE(NULLIF(referred_by_code, ''), ?),
                referral_migration_status = ?,
                legacy_referral_snapshot_json = COALESCE(legacy_referral_snapshot_json, ?),
                updated_at_iso = ?
            WHERE uid = ?
          `).run(
            item.nextUsername,
            item.nextUsernameKey,
            item.usernameSetupRequired ? 1 : 0,
            item.nextReferralCode,
            item.nextUsernameKey,
            item.nextReferredByUid,
            item.nextReferredByCode,
            item.migrationStatus,
            snapJson,
            nowIso,
            item.uid
          );
        } else {
          db.prepare(`
            INSERT INTO user_referrals_profile (
              uid, email, role, user_type, full_name,
              username, username_key, username_setup_required, referral_code,
              referral_handle, previous_handles_json, handle_customized,
              referred_by_uid, referred_by_code, referral_migration_status, legacy_referral_snapshot_json,
              reward_mode, referral_wallet_balance_ngn, referral_invoice_credit_balance_ngn,
              total_clicks, first_purchase_discount_used, created_at_iso, updated_at_iso
            ) VALUES (?, ?, ?, 'PUBLIC', ?, ?, ?, ?, ?, ?, '[]', 0, ?, ?, ?, ?, 'CASH', 0, 0, 0, 0, ?, ?)
          `).run(
            item.uid,
            item.email,
            item.role || "CAREGIVER",
            item.fullName || item.uid,
            item.nextUsername,
            item.nextUsernameKey,
            item.usernameSetupRequired ? 1 : 0,
            item.nextReferralCode,
            item.nextUsernameKey,
            item.nextReferredByUid,
            item.nextReferredByCode,
            item.migrationStatus,
            snapJson,
            nowIso,
            nowIso
          );
        }

        db.prepare(`
          UPDATE users
          SET username = ?,
              username_key = ?,
              username_setup_required = ?,
              referral_code = ?,
              referred_by_uid = COALESCE(NULLIF(referred_by_uid, ''), ?),
              referred_by_code = COALESCE(NULLIF(referred_by_code, ''), ?)
          WHERE id = ?
        `).run(
          item.nextUsername,
          item.nextUsernameKey,
          item.usernameSetupRequired ? 1 : 0,
          item.nextReferralCode,
          item.nextReferredByUid,
          item.nextReferredByCode,
          item.uid
        );
        sqliteUpdated++;
      }
    });

    applySqliteTx();

    let firestoreSyncedCount = 0;
    let firestoreSkippedReason = firestoreIncluded ? "" : "Firestore Admin SDK IAM unavailable in preview runtime";
    if (firestoreIncluded) {
      try {
        for (const item of plan.items) {
          if (item.action === "ALREADY_MIGRATED") continue;
          await adminDb.collection("usernames").doc(item.nextUsernameKey).set(
            { uid: item.uid, username: item.nextUsername, createdAt: nowIso },
            { merge: true }
          );
          await adminDb.collection("referralCodes").doc(item.nextReferralCode).set(
            { uid: item.uid, status: "ACTIVE", createdAt: nowIso },
            { merge: true }
          );
          const patch: Record<string, any> = {
            username: item.nextUsername,
            usernameKey: item.nextUsernameKey,
            usernameSetupRequired: item.usernameSetupRequired,
            referralCode: item.nextReferralCode,
            referralMigrationStatus: item.migrationStatus,
            legacyReferralSnapshot: item.legacySnapshot,
            updatedAt: nowIso,
          };
          if (item.nextReferredByUid) {
            patch.referredByUid = item.nextReferredByUid;
            patch.referredByCode = item.nextReferredByCode;
          }
          await adminDb.collection("users").doc(item.uid).set(patch, { merge: true });
          firestoreSyncedCount++;
        }
      } catch (err: any) {
        firestoreSkippedReason = err?.message || "Firestore write permission unavailable in preview";
      }
    }

    writeReferralAuditLog(
      caller.uid,
      "SUPERADMIN",
      "LEGACY_REFERRAL_MIGRATION_APPLIED",
      plan.dryRunHash,
      `Applied idempotent migration (${sqliteUpdated} SQLite records updated, ${firestoreSyncedCount} Firestore docs synced). Flagged ${plan.summary.ambiguousReferralsFlagged} ambiguous & ${plan.summary.unresolvedReferralsFlagged} unresolved.`
    );

    return res.json({
      success: true,
      mode: "APPLIED",
      dryRunHash: plan.dryRunHash,
      sqliteUpdated,
      firestoreSyncedCount,
      firestoreSkippedReason: firestoreSkippedReason || null,
      summary: plan.summary,
    });
  });

  app.post("/api/superadmin/referrals/:id/action", async (req, res) => {
    const guard = await requireReferralManagerHeader(req, res);
    if (!guard.allowed) return;
    const id = String(req.params.id || "").trim();
    const action = String(req.body?.action || "").toUpperCase();
    const actorUid = String(guard.actor?.uid || guard.role).trim();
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
        guard.role,
        "REFERRAL_VOIDED",
        id,
        `${guard.role} voided referral ${id}. Reason: ${note || "Policy/Fraud review"}`
      );
      notifyFraudAlertToSuperAdmin({
        flaggedName: `${refRow.referee_masked_name || refRow.referee_uid} (@${refRow.referrer_handle || "member"})`,
        refId: id,
        reason: note || "Referral voided / locked under Super Admin fraud review.",
        req,
      });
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
        guard.role,
        "REFERRAL_PAYMENT_VERIFIED",
        id,
        `${guard.role} confirmed cleared payment on referral ${id}. ${note}`
      );
      return res.json({ success: true, message: "Payment confirmed and referral reward credited." });
    }

    res.status(400).json({ error: "Unknown action. Use CONFIRM_PAYMENT or VOID." });
  });

  app.post("/api/superadmin/referral-payouts/:id/action", async (req, res) => {
    const guard = await requireReferralManagerHeader(req, res);
    if (!guard.allowed) return;
    const id = String(req.params.id || "").trim();
    const action = String(req.body?.action || "").toUpperCase();
    const actorUid = String(guard.actor?.uid || guard.role).trim();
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
        guard.role,
        "PAYOUT_APPROVED",
        id,
        `Approved ₦${Number(payout.amount_ngn).toLocaleString()} payout for ${payout.user_name || payout.user_uid}.`
      );
      const payoutEmail = String(payout.user_email || resolveUserContact(payout.user_uid).email || "").trim().toLowerCase();
      if (payoutEmail) {
        void zohoMail.sendTemplateEmail({
          templateId: "referral_payout_sent",
          senderEmail: "billing@visitingangels.com.ng",
          toEmail: payoutEmail,
          toName: payout.user_name || "VACS Member",
          eventType: "REFERRAL_PAYOUT_APPROVED",
          triggeredBy: actorUid,
          variables: {
            full_name: payout.user_name || "VACS Member",
            staff_id: id,
            amount_ngn: `₦${Number(payout.amount_ngn || 0).toLocaleString("en-NG")}`,
            status_note: `Approved for bank transfer to ${payout.bank_name} (****${String(payout.account_number || "").slice(-4)}).`,
            portal_link: `${getAppOrigin(req)}/dashboard/referrals`,
          },
        });
      }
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
        guard.role,
        "PAYOUT_MARKED_PAID",
        id,
        `Marked ₦${Number(payout.amount_ngn).toLocaleString()} paid to ${payout.bank_name} (${payout.account_number}). Bank Ref: ${bankReference}`
      );
      const payoutEmail = String(payout.user_email || resolveUserContact(payout.user_uid).email || "").trim().toLowerCase();
      if (payoutEmail) {
        void zohoMail.sendTemplateEmail({
          templateId: "referral_payout_sent",
          senderEmail: "billing@visitingangels.com.ng",
          toEmail: payoutEmail,
          toName: payout.user_name || "VACS Member",
          eventType: "REFERRAL_PAYOUT_RELEASED",
          triggeredBy: actorUid,
          variables: {
            full_name: payout.user_name || "VACS Member",
            staff_id: id,
            amount_ngn: `₦${Number(payout.amount_ngn || 0).toLocaleString("en-NG")}`,
            status_note: `Transfer sent to ${payout.bank_name} (****${String(payout.account_number || "").slice(-4)}). Bank Ref: ${bankReference}`,
            portal_link: `${getAppOrigin(req)}/dashboard/referrals`,
          },
        });
      }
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
        guard.role,
        "PAYOUT_REJECTED",
        id,
        `Rejected payout ${id} and refunded ₦${Number(payout.amount_ngn).toLocaleString()} back to wallet. Note: ${adminNote}`
      );
      return res.json({ success: true, message: "Payout rejected and balance returned." });
    }

    res.status(400).json({ error: "Unknown payout action. Use APPROVE, MARK_PAID, or REJECT." });
  });

  // ============================================================================
  // APP RELEASE (.APK), GUARDIAN PREFS & SUPER ADMIN PRE-LAUNCH RESET
  // ============================================================================
  const DEFAULT_APP_RELEASE = {
    apkUrl: "",
    apkVersion: "v2.8.4",
    apkSizeLabel: "Android Package (.apk)",
    releaseNotes:
      "Official VACS Android package for caregivers, families, RN supervisors, and Academy students.",
    updatedAt: "",
  };

  // verifyFirebaseUserFromReq hoisted to RBAC section above

  app.get("/api/app/release", (_req, res) => {
    try {
      const row = db
        .prepare("SELECT value FROM cms_content WHERE key = 'app_release'")
        .get() as { value: string } | undefined;
      if (!row?.value) {
        return res.json({ release: DEFAULT_APP_RELEASE });
      }
      const parsed = JSON.parse(row.value);
      res.json({ release: { ...DEFAULT_APP_RELEASE, ...(parsed || {}) } });
    } catch {
      res.json({ release: DEFAULT_APP_RELEASE });
    }
  });

  app.post("/api/superadmin/app-release", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller || caller.email !== "princewill.iwuoha@gmail.com") {
      return res.status(403).json({
        error: "Only the signed-in Super Admin can update the official Android APK release.",
      });
    }

    const rawUrl = String(req.body?.apkUrl || "").trim();
    if (
      rawUrl &&
      !rawUrl.startsWith("https://") &&
      !rawUrl.startsWith("http://") &&
      !rawUrl.startsWith("/")
    ) {
      return res.status(400).json({
        error: "APK download URL must start with https://, http://, or /.",
      });
    }

    const nextRelease = {
      apkUrl: rawUrl,
      apkVersion: String(req.body?.apkVersion || DEFAULT_APP_RELEASE.apkVersion).trim().slice(0, 40),
      apkSizeLabel: String(req.body?.apkSizeLabel || DEFAULT_APP_RELEASE.apkSizeLabel).trim().slice(0, 60),
      releaseNotes: String(req.body?.releaseNotes || DEFAULT_APP_RELEASE.releaseNotes).trim().slice(0, 400),
      updatedAt: new Date().toISOString(),
      updatedBy: caller.email,
    };

    db.prepare("INSERT OR REPLACE INTO cms_content (key, value) VALUES (?, ?)")
      .run("app_release", JSON.stringify(nextRelease));

    res.json({ success: true, release: nextRelease });
  });

  app.get("/api/client/notification-preferences/:uid", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    const targetUid = String(req.params.uid || "").trim();
    if (
      !caller ||
      (caller.uid !== targetUid && caller.email !== "princewill.iwuoha@gmail.com")
    ) {
      return res.status(403).json({ error: "Unauthorized access to guardian alert preferences." });
    }
    const safeKey = `guardian_prefs_${targetUid.replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const row = db
      .prepare("SELECT value FROM cms_content WHERE key = ?")
      .get(safeKey) as { value: string } | undefined;
    if (!row?.value) {
      return res.json({ preferences: null });
    }
    try {
      res.json({ preferences: JSON.parse(row.value) });
    } catch {
      res.json({ preferences: null });
    }
  });

  app.post("/api/client/notification-preferences/:uid", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    const targetUid = String(req.params.uid || "").trim();
    if (
      !caller ||
      (caller.uid !== targetUid && caller.email !== "princewill.iwuoha@gmail.com")
    ) {
      return res.status(403).json({ error: "Unauthorized access to guardian alert preferences." });
    }
    const safeKey = `guardian_prefs_${targetUid.replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const incoming = req.body?.preferences || {};
    const sanitized = {
      guardianName: String(incoming.guardianName || "").trim().slice(0, 120),
      whatsappPhone: String(incoming.whatsappPhone || "").trim().slice(0, 40),
      alertEmail: String(incoming.alertEmail || "").trim().slice(0, 200),
      channels: {
        inApp: incoming?.channels?.inApp !== false,
        whatsapp: Boolean(incoming?.channels?.whatsapp),
        email: Boolean(incoming?.channels?.email),
        sms: Boolean(incoming?.channels?.sms),
      },
      events: {
        shiftArrivalDeparture: incoming?.events?.shiftArrivalDeparture !== false,
        dailyMealsAndActivities: incoming?.events?.dailyMealsAndActivities !== false,
        wellnessFlags: incoming?.events?.wellnessFlags !== false,
        invoicesAndReceipts: incoming?.events?.invoicesAndReceipts !== false,
      },
      updatedAt: new Date().toISOString(),
    };
    db.prepare("INSERT OR REPLACE INTO cms_content (key, value) VALUES (?, ?)")
      .run(safeKey, JSON.stringify(sanitized));
    res.json({ success: true, preferences: sanitized });
  });

  // ============================================================================
  // VACS MASTER SYSTEM: GLOBAL SETTINGS, PROFILE PHOTOS, GEOFENCE, BREAKS & REPRIMANDS
  // ============================================================================
  const DEFAULT_GLOBAL_SETTINGS = {
    requirePhotoApproval: true,
    geofenceRadiusMeters: 40,
    heartbeatIntervalMinutes: 3,
    heartbeatGapAlertMinutes: 10,
    breakGraceMinutes: 5,
  };

  const getGlobalSettings = () => {
    try {
      const row = db.prepare("SELECT value FROM settings WHERE key = 'global'").get() as { value: string } | undefined;
      if (!row?.value) return DEFAULT_GLOBAL_SETTINGS;
      return { ...DEFAULT_GLOBAL_SETTINGS, ...JSON.parse(row.value) };
    } catch {
      return DEFAULT_GLOBAL_SETTINGS;
    }
  };

  app.get("/api/settings/global", (_req, res) => {
    res.json({ settings: getGlobalSettings() });
  });

  app.post("/api/settings/global", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller || caller.email !== "princewill.iwuoha@gmail.com") {
      return res.status(403).json({ error: "Only verified Super Admin can modify global geofence and security settings." });
    }
    const current = getGlobalSettings();
    const incoming = req.body || {};
    const radius = Number(incoming.geofenceRadiusMeters ?? current.geofenceRadiusMeters);
    const clampedRadius = Math.min(50, Math.max(30, Number.isFinite(radius) ? radius : 40));

    const nextSettings = {
      requirePhotoApproval: incoming.requirePhotoApproval !== false,
      geofenceRadiusMeters: clampedRadius,
      heartbeatIntervalMinutes: 3,
      heartbeatGapAlertMinutes: 10,
      breakGraceMinutes: 5,
      updatedAt: new Date().toISOString(),
      updatedBy: caller.email,
    };

    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('global', ?)")
      .run(JSON.stringify(nextSettings));
    res.json({ success: true, settings: nextSettings });
  });

  app.post("/api/staff/profile-photo", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    const targetUid = String(req.body?.uid || caller?.uid || "").trim();
    const staffId = String(req.body?.staffId || "").trim();
    const photoDataUrl = String(req.body?.photoDataUrl || "").trim();

    if (!targetUid || !photoDataUrl) {
      return res.status(400).json({ error: "uid and photoDataUrl are required." });
    }

    if (!caller || (caller.uid !== targetUid && caller.email !== "princewill.iwuoha@gmail.com")) {
      return res.status(403).json({ error: "Unauthorized profile photo upload." });
    }

    try {
      const matches = photoDataUrl.match(/^data:image\/([a-zA-Z]+);base64,(.+)$/);
      if (!matches) {
        return res.status(400).json({ error: "Invalid image data URL format." });
      }
      const mimeSub = matches[1].toLowerCase();
      const ext = mimeSub === "png" ? "png" : mimeSub === "jpeg" || mimeSub === "jpg" ? "jpg" : "webp";
      const base64Data = matches[2];
      const buffer = Buffer.from(base64Data, "base64");

      if (buffer.length > 5 * 1024 * 1024) {
        return res.status(400).json({ error: "Image size exceeds 5MB limit." });
      }

      const callerDbRow = db
        .prepare("SELECT staff_id FROM users WHERE id = ? OR lower(email) = ?")
        .get(targetUid, String(caller.email || "").toLowerCase()) as any;
      const fallbackHash = (() => {
        const cleanId = String(targetUid || "vacs").replace(/[^a-zA-Z0-9]/g, "");
        let h = 0;
        for (let i = 0; i < cleanId.length; i++) h = (h * 31 + cleanId.charCodeAt(i)) % 9000;
        return `VACS-STF-${String(1000 + Math.abs(h))}`;
      })();
      const resolvedStaffId = String(callerDbRow?.staff_id || staffId || fallbackHash).trim();
      const safeStaffId = resolvedStaffId.replace(/[^a-zA-Z0-9_-]/g, "_");
      const photosDir = path.resolve(process.cwd(), "public", "staff-photos", safeStaffId);
      if (!photosDir.startsWith(path.resolve(process.cwd(), "public", "staff-photos"))) {
        return res.status(403).json({ error: "Path traversal violation." });
      }
      if (!fs.existsSync(photosDir)) {
        fs.mkdirSync(photosDir, { recursive: true });
      }

      const photoFileName = `avatar.${ext}`;
      const absolutePhotoPath = path.join(photosDir, photoFileName);
      fs.writeFileSync(absolutePhotoPath, buffer);

      const publicUrl = `/staff-photos/${safeStaffId}/${photoFileName}`;
      const nowIso = new Date().toISOString();
      const settings = getGlobalSettings();
      const approvalStatus = settings.requirePhotoApproval ? "PENDING" : "APPROVED";

      db.prepare(`
        UPDATE users
        SET profile_photo_url = ?, photo_updated_at = ?, photo_approval_status = ?
        WHERE id = ? OR email = ?
      `).run(publicUrl, nowIso, approvalStatus, targetUid, caller.email);

      res.json({
        success: true,
        profilePhotoUrl: publicUrl,
        photoUpdatedAt: nowIso,
        photoApprovalStatus: approvalStatus,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to save profile photo." });
    }
  });

  app.post("/api/staff/profile-photo/review", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    const targetUid = String(req.body?.uid || "").trim();
    const decision = String(req.body?.decision || "").toUpperCase(); // APPROVED | REJECTED

    if (!targetUid || !["APPROVED", "REJECTED"].includes(decision)) {
      return res.status(400).json({ error: "Valid uid and decision (APPROVED|REJECTED) are required." });
    }

    const callerUser = db.prepare("SELECT role, email FROM users WHERE email = ?").get(caller?.email || "") as any;
    const isSuper = caller?.email === "princewill.iwuoha@gmail.com" || callerUser?.role === "ADMIN";
    const isRN = callerUser?.role === "RN";
    if (!isSuper && !isRN) {
      return res.status(403).json({ error: "Only RN Supervisor, Coordinator, or Super Admin can review profile photos." });
    }

    db.prepare("UPDATE users SET photo_approval_status = ? WHERE id = ?").run(decision, targetUid);
    res.json({ success: true, status: decision });
  });

  app.post("/api/shift-locks/heartbeat", (req, res) => {
    const { clientId, staffId, lat, lng } = req.body || {};
    if (!clientId || !staffId) {
      return res.status(400).json({ error: "clientId and staffId required." });
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nowWat = formatServerWatTime(nowMs, false);
    const settings = getGlobalSettings();

    const lock = db.prepare("SELECT * FROM client_shift_locks WHERE client_id = ?").get(clientId) as any;
    if (!lock || lock.shift_status !== "ACTIVE") {
      return res.json({ ok: true, active: false });
    }

    // Check geofence
    const clientHome = { lat: 5.4926, lng: 7.0342 }; // Owerri anchor default
    const dMeters = typeof lat === "number" && typeof lng === "number" ? calculateHaversineMeters({ lat, lng }, clientHome) : 0;
    const withinFence = dMeters <= settings.geofenceRadiusMeters;

    if (!withinFence && !lock.on_break) {
      db.prepare(`
        INSERT INTO shift_violation_flags (id, shift_id, client_id, client_name, staff_id, staff_uid, staff_name, flag_type, severity, detail, status, created_at_iso, created_at_wat, updated_at_iso)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'PERIMETER_BREACH', 'HIGH', ?, 'PENDING', ?, ?, ?)
      `).run(
        `VFLAG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        lock.shift_id,
        clientId,
        lock.client_name,
        staffId,
        staffId,
        lock.active_staff_name,
        `Caregiver heartbeat detected ${dMeters}m from client home (radius limit ${settings.geofenceRadiusMeters}m)`,
        nowIso,
        nowWat,
        nowIso
      );
    }

    res.json({
      ok: true,
      distanceMeters: dMeters,
      radiusMeters: settings.geofenceRadiusMeters,
      withinFence,
    });
  });

  app.post("/api/shift-locks/break/start", (req, res) => {
    const { clientId, staffId, category, durationMinutes, reason } = req.body || {};
    if (!clientId || !staffId || !category || !reason) {
      return res.status(400).json({ error: "clientId, staffId, category, and reason are required." });
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nowWat = formatServerWatTime(nowMs, false);
    const durMins = Number(durationMinutes || 30);
    const returnMs = nowMs + durMins * 60 * 1000;
    const returnIso = new Date(returnMs).toISOString();
    const returnWat = formatServerWatTime(returnMs, false);

    db.prepare(`
      UPDATE client_shift_locks
      SET shift_status = 'ON_BREAK',
          on_break = 1,
          break_started_at_iso = ?,
          break_expected_return_at_iso = ?,
          break_expected_return_at_wat = ?,
          break_category = ?,
          break_reason = ?,
          updated_at_iso = ?,
          updated_at_wat = ?
      WHERE client_id = ?
    `).run(nowIso, returnIso, returnWat, category, reason, nowIso, nowWat, clientId);

    res.json({ success: true, expectedReturnAtWat: returnWat });
  });

  app.post("/api/shift-locks/break/resume", (req, res) => {
    const { clientId, staffId } = req.body || {};
    if (!clientId) return res.status(400).json({ error: "clientId required." });

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nowWat = formatServerWatTime(nowMs, false);

    db.prepare(`
      UPDATE client_shift_locks
      SET shift_status = 'ACTIVE',
          on_break = 0,
          updated_at_iso = ?,
          updated_at_wat = ?
      WHERE client_id = ?
    `).run(nowIso, nowWat, clientId);

    res.json({ success: true });
  });

  app.get("/api/reprimands", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in to view warnings and strikes." });
    }
    const effectiveRole = caller.isSuper ? "SUPERADMIN" : caller.role;
    const selfOnly = String(req.query.selfOnly || "") === "1";
    const isAdmin =
      !selfOnly &&
      ["SUPERADMIN", "ADMIN", "COORDINATOR", "RN", "HR", "HM", "HEAD_MASTER"].includes(effectiveRole);
    const callerEmail = String(caller.email || "").trim().toLowerCase();
    const callerUid = String(caller.uid || "").trim();

    const rows = db
      .prepare("SELECT * FROM staff_reprimands ORDER BY timestamp_iso DESC")
      .all() as any[];

    const pendingRequests = isAdmin
      ? (db.prepare("SELECT * FROM reprimand_lift_requests ORDER BY created_at_iso DESC").all() as any[])
      : [];

    const pendingByStrike = new Map<string, any>();
    for (const lr of pendingRequests) {
      if (lr.status === "PENDING_SUPERADMIN") {
        pendingByStrike.set(String(lr.strike_id), lr);
      }
    }

    const ownUserRow = !isAdmin && callerEmail
      ? (db.prepare("SELECT id, staff_id FROM users WHERE lower(email) = ? LIMIT 1").get(callerEmail) as any)
      : null;

    const filteredRows = isAdmin
      ? rows
      : rows.filter((r) => {
          const matchUid = callerUid && String(r.staff_uid || "") === callerUid;
          const matchId = callerUid && String(r.staff_id || "").toUpperCase() === callerUid.toUpperCase();
          const matchEmailUid =
            ownUserRow &&
            (String(r.staff_uid || "") === String(ownUserRow.id) ||
              (ownUserRow.staff_id && String(r.staff_id || "").toUpperCase() === String(ownUserRow.staff_id).toUpperCase()));
          return Boolean(matchUid || matchId || matchEmailUid);
        });

    // Strict privacy: staff and students NEVER see who issued the strike!
    const reprimands = filteredRows.map((r) => {
      const base = {
        strikeId: r.strike_id,
        staffId: r.staff_id,
        staffUid: r.staff_uid,
        staffName: r.staff_name,
        targetType: r.target_type || "STAFF",
        strikeNumber: Number(r.strike_number || 1),
        category: r.category,
        reason: r.reason,
        timestampIso: r.timestamp_iso,
        timestampWat: r.timestamp_wat,
        acknowledgedAtIso: r.acknowledged_at_iso,
        acknowledgedAtWat: r.acknowledged_at_wat,
        status: r.status,
      };
      if (!isAdmin) return base;
      const pendingReq = pendingByStrike.get(String(r.strike_id));
      return {
        ...base,
        issuedByUid: r.issued_by_uid || "",
        issuedByRole: r.issued_by_role,
        issuedByStaffId: r.issued_by_staff_id,
        issuedByName: r.issued_by_name,
        revokedBy: r.revoked_by || "",
        revokedByName: r.revoked_by_name || r.revoked_by || "",
        revokedByRole: r.revoked_by_role || "",
        revokedAtWat: r.revoked_at_wat || "",
        revokeReason: r.revoke_reason || "",
        pendingLiftRequest: pendingReq
          ? {
              requestId: pendingReq.request_id,
              requestedByName: pendingReq.requested_by_name,
              requestedByRole: pendingReq.requested_by_role,
              reason: pendingReq.reason,
              createdAtWat: pendingReq.created_at_wat,
            }
          : null,
      };
    });

    if (!isAdmin) {
      return res.json({ reprimands, isAdminView: false });
    }

    const liftRequests = pendingRequests.map((lr) => ({
      requestId: lr.request_id,
      strikeId: lr.strike_id,
      targetId: lr.target_id,
      targetName: lr.target_name || "",
      targetType: lr.target_type || "STAFF",
      issuerName: lr.issuer_name || "",
      issuerRole: lr.issuer_role || "",
      requestedByUid: lr.requested_by_uid || "",
      requestedByName: lr.requested_by_name || "",
      requestedByRole: lr.requested_by_role || "",
      reason: lr.reason,
      status: lr.status,
      decisionByName: lr.decision_by_name || "",
      decisionNote: lr.decision_note || "",
      createdAtWat: lr.created_at_wat,
      decidedAtWat: lr.decided_at_wat || "",
    }));

    const auditLogs = (
      db.prepare("SELECT * FROM reprimand_audit_logs ORDER BY occurred_at_iso DESC LIMIT 100").all() as any[]
    ).map((a) => ({
      id: a.id,
      strikeId: a.strike_id,
      targetId: a.target_id,
      targetType: a.target_type || "STAFF",
      action: a.action,
      actorName: a.actor_name,
      actorRole: a.actor_role,
      note: a.note || "",
      occurredAtWat: a.occurred_at_wat,
    }));

    res.json({ reprimands, liftRequests, auditLogs, isAdminView: true });
  });

  app.post("/api/reprimands/issue", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in with an authorized account to issue warnings." });
    }
    const actorRole = caller.isSuper ? "SUPERADMIN" : caller.role;
    const normalizedActorRole =
      actorRole === "HEAD_MASTER" ? "HM" : actorRole === "ADMIN" ? "COORDINATOR" : actorRole;

    const { staffId, targetType, targetName, category, reason, issuerName, issuerStaffId, issuerUid } = req.body || {};
    if (!staffId || !category || !reason) {
      return res.status(400).json({ error: "Recipient ID, reason category, and short note are required." });
    }

    const cleanTargetType: "STAFF" | "STUDENT" =
      String(targetType || "").toUpperCase() === "STUDENT" ? "STUDENT" : "STAFF";

    const canIssueStudent = ["SUPERADMIN", "HM"].includes(normalizedActorRole);
    const canIssueStaff = ["SUPERADMIN", "HR", "COORDINATOR", "RN"].includes(normalizedActorRole);
    if (cleanTargetType === "STUDENT" && !canIssueStudent) {
      return res.status(403).json({ error: "Only Head of Academy (HM) or Super Admin can issue Academy student warnings." });
    }
    if (cleanTargetType === "STAFF" && !canIssueStaff) {
      return res.status(403).json({ error: "Only Super Admin, HR, Coordinator, or RN Supervisor can issue staff warnings." });
    }

    const lookup = String(staffId).trim();
    const idCard = db
      .prepare("SELECT * FROM identity_cards WHERE UPPER(unique_id) = UPPER(?) OR owner_uid = ? OR lower(email) = lower(?) LIMIT 1")
      .get(lookup, lookup, lookup) as any;
    const targetUser = db
      .prepare("SELECT * FROM users WHERE UPPER(staff_id) = UPPER(?) OR id = ? OR lower(email) = lower(?) LIMIT 1")
      .get(lookup, lookup, lookup) as any;

    const resolvedTargetId = String(idCard?.unique_id || targetUser?.staff_id || lookup).toUpperCase();
    const resolvedTargetUid = String(idCard?.owner_uid || targetUser?.id || resolvedTargetId);
    const resolvedTargetName = String(
      targetName || idCard?.full_name || targetUser?.full_name || targetUser?.email || resolvedTargetId
    );

    const activeCountRow = db
      .prepare("SELECT COUNT(*) as cnt FROM staff_reprimands WHERE (UPPER(staff_id) = UPPER(?) OR staff_uid = ?) AND status = 'ACTIVE'")
      .get(resolvedTargetId, resolvedTargetUid) as { cnt: number };
    const nextStrikeNum = Math.min(3, Number(activeCountRow?.cnt || 0) + 1);
    const nextAccountStatus = nextStrikeNum >= 3 ? "SUSPENDED_PENDING_REVIEW" : "PROBATION";

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nowWat = formatServerWatDateTime(nowMs);
    const strikeId = `STRK-${Date.now()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const finalIssuerUid = String(caller?.uid || issuerUid || caller?.email || `${normalizedActorRole}:${issuerName || "admin"}`);
    const finalIssuerName = String(caller?.fullName || issuerName || caller?.email || normalizedActorRole);
    const finalIssuerStaffId = String(issuerStaffId || (caller as any)?.staffId || normalizedActorRole);

    db.transaction(() => {
      db.prepare(`
        INSERT INTO staff_reprimands (
          strike_id, staff_id, staff_uid, staff_name, target_type, strike_number,
          category, issued_by_uid, issued_by_role, issued_by_staff_id, issued_by_name,
          reason, timestamp_iso, timestamp_wat, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
      `).run(
        strikeId,
        resolvedTargetId,
        resolvedTargetUid,
        resolvedTargetName,
        cleanTargetType,
        nextStrikeNum,
        String(category).trim(),
        finalIssuerUid,
        normalizedActorRole,
        finalIssuerStaffId,
        finalIssuerName,
        String(reason).trim(),
        nowIso,
        nowWat
      );

      db.prepare(`
        INSERT INTO reprimand_audit_logs (
          id, strike_id, target_id, target_type, action, actor_uid, actor_name, actor_role, note, occurred_at_iso, occurred_at_wat
        ) VALUES (?, ?, ?, ?, 'ISSUED', ?, ?, ?, ?, ?, ?)
      `).run(
        `RAL-${crypto.randomBytes(5).toString("hex").toUpperCase()}`,
        strikeId,
        resolvedTargetId,
        cleanTargetType,
        finalIssuerUid,
        finalIssuerName,
        normalizedActorRole,
        `${category}: ${String(reason).trim()}`,
        nowIso,
        nowWat
      );

      if (targetUser?.id) {
        db.prepare(`
          UPDATE users
          SET strike_count = ?, account_status = ?
          WHERE id = ?
        `).run(nextStrikeNum, nextAccountStatus, targetUser.id);
      }
    })();

    res.json({
      success: true,
      reprimand: {
        strikeId,
        staffId: resolvedTargetId,
        staffName: resolvedTargetName,
        targetType: cleanTargetType,
        strikeNumber: nextStrikeNum,
        category: String(category).trim(),
        reason: String(reason).trim(),
        timestampWat: nowWat,
        status: "ACTIVE",
      },
    });
  });

  app.post("/api/reprimands/:strikeId/acknowledge", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in to acknowledge this warning." });
    }
    const strikeId = req.params.strikeId;
    const strike = db.prepare("SELECT * FROM staff_reprimands WHERE strike_id = ?").get(strikeId) as any;
    if (!strike) return res.status(404).json({ error: "Warning record not found." });
    const ownUser = caller.email
      ? (db.prepare("SELECT id, staff_id FROM users WHERE lower(email) = ? LIMIT 1").get(caller.email.toLowerCase()) as any)
      : null;
    const isOwner =
      String(strike.staff_uid || "") === caller.uid ||
      (ownUser && String(strike.staff_uid || "") === String(ownUser.id)) ||
      (ownUser?.staff_id && String(strike.staff_id || "").toUpperCase() === String(ownUser.staff_id).toUpperCase());
    const isAdminActor = caller.isSuper || ["HR", "HM", "HEAD_MASTER", "COORDINATOR", "ADMIN", "RN"].includes(caller.role);
    if (!isOwner && !isAdminActor) {
      return res.status(403).json({ error: "You can only acknowledge your own warning." });
    }
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nowWat = formatServerWatDateTime(nowMs);

    db.prepare(`
      UPDATE staff_reprimands
      SET acknowledged_at_iso = ?, acknowledged_at_wat = ?
      WHERE strike_id = ?
    `).run(nowIso, nowWat, strikeId);

    res.json({ success: true, acknowledgedAtWat: nowWat });
  });

  app.post("/api/reprimands/:strikeId/revoke", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in with an authorized account to lift warnings." });
    }
    const actorRole = caller.isSuper ? "SUPERADMIN" : caller.role;
    const normalizedActorRole =
      actorRole === "HEAD_MASTER" ? "HM" : actorRole === "ADMIN" ? "COORDINATOR" : actorRole;

    if (!["SUPERADMIN", "HR", "HM", "COORDINATOR", "RN"].includes(normalizedActorRole)) {
      return res.status(403).json({ error: "Not authorized to lift warnings." });
    }

    const strikeId = req.params.strikeId;
    const { revokeReason } = req.body || {};
    const cleanReason = String(revokeReason || "").trim();
    if (!cleanReason) {
      return res.status(400).json({ error: "Please write a reason for lifting this strike." });
    }

    const strike = db.prepare("SELECT * FROM staff_reprimands WHERE strike_id = ?").get(strikeId) as any;
    if (!strike) return res.status(404).json({ error: "Strike record not found." });

    const finalActorUid = String(caller.uid || "").trim();
    const finalActorName = String(caller.fullName || caller.email || normalizedActorRole).trim();
    const isSuper = Boolean(caller.isSuper || normalizedActorRole === "SUPERADMIN");
    const isSameIssuer =
      (strike.issued_by_uid && finalActorUid && String(strike.issued_by_uid) === finalActorUid) ||
      (strike.issued_by_name &&
        finalActorName &&
        String(strike.issued_by_name).toLowerCase() === finalActorName.toLowerCase() &&
        String(strike.issued_by_role || "").toUpperCase() === normalizedActorRole);

    if (!isSuper && !isSameIssuer) {
      return res.status(403).json({
        error: "CONFLICT_OF_POWER",
        message: "You cannot lift a strike issued by someone else. Please use 'Ask to Lift' to send a request to the Super Admin.",
      });
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nowWat = formatServerWatDateTime(nowMs);
    const nextStatus = isSuper && !isSameIssuer ? "REVOKED_BY_SUPERADMIN" : "LIFTED_BY_ISSUER";

    const prevStrikeStatus = String(strike.status || "ACTIVE");
    const prevCountRow = db
      .prepare("SELECT COUNT(*) as cnt FROM staff_reprimands WHERE staff_id = ? AND status = 'ACTIVE'")
      .get(strike.staff_id) as { cnt: number };
    const prevUserRow = db
      .prepare("SELECT strike_count, account_status FROM users WHERE UPPER(staff_id) = UPPER(?) OR id = ? LIMIT 1")
      .get(strike.staff_id, strike.staff_uid) as any;
    let newCountAfterRevoke = 0;
    let newAcctStatusAfterRevoke = "ACTIVE";

    db.transaction(() => {
      db.prepare(`
        UPDATE staff_reprimands
        SET status = ?, revoked_by = ?, revoked_by_uid = ?, revoked_by_name = ?, revoked_by_role = ?,
            revoke_reason = ?, revoked_at_iso = ?, revoked_at_wat = ?
        WHERE strike_id = ?
      `).run(
        nextStatus,
        finalActorName,
        finalActorUid,
        finalActorName,
        normalizedActorRole,
        cleanReason,
        nowIso,
        nowWat,
        strikeId
      );

      const activeStrikes = db
        .prepare("SELECT COUNT(*) as cnt FROM staff_reprimands WHERE staff_id = ? AND status = 'ACTIVE'")
        .get(strike.staff_id) as { cnt: number };
      newCountAfterRevoke = Number(activeStrikes?.cnt || 0);
      newAcctStatusAfterRevoke =
        newCountAfterRevoke === 0 ? "ACTIVE" : newCountAfterRevoke >= 3 ? "SUSPENDED_PENDING_REVIEW" : "PROBATION";
      db.prepare(`
        UPDATE users
        SET strike_count = ?, account_status = ?
        WHERE UPPER(staff_id) = UPPER(?) OR id = ?
      `).run(newCountAfterRevoke, newAcctStatusAfterRevoke, strike.staff_id, strike.staff_uid);

      const beforeAfterNote = `Strike ${strikeId} for ${strike.staff_id} — BEFORE: [status=${prevStrikeStatus}, activeStrikes=${Number(prevCountRow?.cnt || 0)}, account=${prevUserRow?.account_status || "UNKNOWN"}] → AFTER: [status=${nextStatus}, activeStrikes=${newCountAfterRevoke}, account=${newAcctStatusAfterRevoke}]; reason: ${cleanReason}`;
      db.prepare(`
        INSERT INTO reprimand_audit_logs (
          id, strike_id, target_id, target_type, action, actor_uid, actor_name, actor_role, note, occurred_at_iso, occurred_at_wat
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `RAL-${crypto.randomBytes(5).toString("hex").toUpperCase()}`,
        strikeId,
        strike.staff_id,
        strike.target_type || "STAFF",
        nextStatus,
        finalActorUid,
        finalActorName,
        normalizedActorRole,
        beforeAfterNote,
        nowIso,
        nowWat
      );
    })();

    recordServerAuditLog({
      actor: caller,
      action: `REPRIMAND_${nextStatus}`,
      targetId: strikeId,
      details: `Strike ${strikeId} (${strike.staff_id}) — BEFORE: [status=${prevStrikeStatus}, activeStrikes=${Number(prevCountRow?.cnt || 0)}, account=${prevUserRow?.account_status || "UNKNOWN"}] → AFTER: [status=${nextStatus}, activeStrikes=${newCountAfterRevoke}, account=${newAcctStatusAfterRevoke}]; issuer=${strike.issued_by_name} (${strike.issued_by_role}); reason: ${cleanReason}`,
      branchId: "global",
    });

    res.json({ success: true, status: nextStatus, liftedAtWat: nowWat });
  });

  app.post("/api/reprimands/:strikeId/request-lift", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in with an authorized account to submit a lift request." });
    }
    const actorRole = caller.isSuper ? "SUPERADMIN" : caller.role;
    const normalizedActorRole =
      actorRole === "HEAD_MASTER" ? "HM" : actorRole === "ADMIN" ? "COORDINATOR" : actorRole;

    if (!["SUPERADMIN", "HR", "HM", "COORDINATOR", "RN"].includes(normalizedActorRole)) {
      return res.status(403).json({ error: "Only authorized admins can submit a lift request." });
    }

    const strikeId = req.params.strikeId;
    const reason = String(req.body?.reason || "").trim();
    if (!reason || reason.length < 5) {
      return res.status(400).json({ error: "Please enter a clear written reason for your lift request." });
    }

    const strike = db.prepare("SELECT * FROM staff_reprimands WHERE strike_id = ?").get(strikeId) as any;
    if (!strike) return res.status(404).json({ error: "Strike record not found." });
    if (strike.status !== "ACTIVE") {
      return res.status(400).json({ error: "This strike is already lifted." });
    }

    const existingPending = db
      .prepare("SELECT request_id FROM reprimand_lift_requests WHERE strike_id = ? AND status = 'PENDING_SUPERADMIN'")
      .get(strikeId) as any;
    if (existingPending) {
      return res.status(409).json({ error: "A lift request for this strike is already waiting for Super Admin review." });
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nowWat = formatServerWatDateTime(nowMs);
    const requestId = `LREQ-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
    const finalActorUid = String(caller?.uid || req.body?.actorUid || normalizedActorRole);
    const finalActorName = String(caller?.fullName || req.body?.actorName || caller?.email || normalizedActorRole);

    db.transaction(() => {
      db.prepare(`
        INSERT INTO reprimand_lift_requests (
          request_id, strike_id, target_id, target_name, target_type,
          issuer_uid, issuer_name, issuer_role,
          requested_by_uid, requested_by_name, requested_by_role,
          reason, status, created_at_iso, created_at_wat
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_SUPERADMIN', ?, ?)
      `).run(
        requestId,
        strikeId,
        strike.staff_id,
        strike.staff_name,
        strike.target_type || "STAFF",
        strike.issued_by_uid || "",
        strike.issued_by_name,
        strike.issued_by_role,
        finalActorUid,
        finalActorName,
        normalizedActorRole,
        reason,
        nowIso,
        nowWat
      );

      db.prepare(`
        INSERT INTO reprimand_audit_logs (
          id, strike_id, target_id, target_type, action, actor_uid, actor_name, actor_role, note, occurred_at_iso, occurred_at_wat
        ) VALUES (?, ?, ?, ?, 'LIFT_REQUESTED', ?, ?, ?, ?, ?, ?)
      `).run(
        `RAL-${crypto.randomBytes(5).toString("hex").toUpperCase()}`,
        strikeId,
        strike.staff_id,
        strike.target_type || "STAFF",
        finalActorUid,
        finalActorName,
        normalizedActorRole,
        reason,
        nowIso,
        nowWat
      );
    })();

    res.json({ success: true, requestId, status: "PENDING_SUPERADMIN", createdAtWat: nowWat });
  });

  app.post("/api/reprimands/lift-requests/:requestId/decide", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller || !(caller.isSuper || caller.role === "SUPERADMIN")) {
      return res.status(403).json({ error: "Only Super Admin can approve or reject lift requests." });
    }

    const requestId = req.params.requestId;
    const decision = String(req.body?.decision || "").trim().toUpperCase();
    const note = String(req.body?.note || "").trim();
    if (!["APPROVE", "REJECT"].includes(decision)) {
      return res.status(400).json({ error: "Decision must be APPROVE or REJECT." });
    }

    const lr = db.prepare("SELECT * FROM reprimand_lift_requests WHERE request_id = ?").get(requestId) as any;
    if (!lr) return res.status(404).json({ error: "Lift request not found." });
    if (lr.status !== "PENDING_SUPERADMIN") {
      return res.status(400).json({ error: "This lift request has already been decided." });
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nowWat = formatServerWatDateTime(nowMs);
    const deciderUid = String(caller?.uid || "superadmin");
    const deciderName = String(caller?.fullName || req.body?.deciderName || "Super Admin");
    const newReqStatus = decision === "APPROVE" ? "APPROVED" : "REJECTED";

    const prevStrike = db.prepare("SELECT status FROM staff_reprimands WHERE strike_id = ?").get(lr.strike_id) as any;
    const prevCountRow = db
      .prepare("SELECT COUNT(*) as cnt FROM staff_reprimands WHERE staff_id = ? AND status = 'ACTIVE'")
      .get(lr.target_id) as { cnt: number };
    const prevUserRow = db
      .prepare("SELECT strike_count, account_status FROM users WHERE UPPER(staff_id) = UPPER(?) LIMIT 1")
      .get(lr.target_id) as any;
    let nextStrikeStatus = String(prevStrike?.status || "ACTIVE");
    let nextActiveCount = Number(prevCountRow?.cnt || 0);
    let nextAccountStatus = String(prevUserRow?.account_status || "ACTIVE");

    db.transaction(() => {
      db.prepare(`
        UPDATE reprimand_lift_requests
        SET status = ?, decision_by_uid = ?, decision_by_name = ?, decision_note = ?, decided_at_iso = ?, decided_at_wat = ?
        WHERE request_id = ?
      `).run(newReqStatus, deciderUid, deciderName, note || newReqStatus, nowIso, nowWat, requestId);

      if (decision === "APPROVE") {
        nextStrikeStatus = "LIFTED_BY_SUPERADMIN_APPROVAL";
        db.prepare(`
          UPDATE staff_reprimands
          SET status = 'LIFTED_BY_SUPERADMIN_APPROVAL', revoked_by = ?, revoked_by_uid = ?,
              revoked_by_name = ?, revoked_by_role = 'SUPERADMIN', revoke_reason = ?,
              revoked_at_iso = ?, revoked_at_wat = ?
          WHERE strike_id = ?
        `).run(
          deciderName,
          deciderUid,
          deciderName,
          note || lr.reason,
          nowIso,
          nowWat,
          lr.strike_id
        );

        const activeStrikes = db
          .prepare("SELECT COUNT(*) as cnt FROM staff_reprimands WHERE staff_id = ? AND status = 'ACTIVE'")
          .get(lr.target_id) as { cnt: number };
        nextActiveCount = Number(activeStrikes?.cnt || 0);
        nextAccountStatus =
          nextActiveCount === 0 ? "ACTIVE" : nextActiveCount >= 3 ? "SUSPENDED_PENDING_REVIEW" : "PROBATION";
        db.prepare(`
          UPDATE users
          SET strike_count = ?, account_status = ?
          WHERE UPPER(staff_id) = UPPER(?)
        `).run(nextActiveCount, nextAccountStatus, lr.target_id);
      }

      const decisionSummary = `Lift request ${requestId} (${lr.strike_id}, ${lr.target_id}) — BEFORE: [request=PENDING_SUPERADMIN, strike=${prevStrike?.status || "ACTIVE"}, activeStrikes=${Number(prevCountRow?.cnt || 0)}, account=${prevUserRow?.account_status || "UNKNOWN"}] → AFTER: [request=${newReqStatus}, strike=${nextStrikeStatus}, activeStrikes=${nextActiveCount}, account=${nextAccountStatus}]; issuer=${lr.issuer_name} (${lr.issuer_role}); requestedBy=${lr.requested_by_name} (${lr.requested_by_role})${note ? `; note: ${note}` : ""}`;

      db.prepare(`
        INSERT INTO reprimand_audit_logs (
          id, strike_id, target_id, target_type, action, actor_uid, actor_name, actor_role, note, occurred_at_iso, occurred_at_wat
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'SUPERADMIN', ?, ?, ?)
      `).run(
        `RAL-${crypto.randomBytes(5).toString("hex").toUpperCase()}`,
        lr.strike_id,
        lr.target_id,
        lr.target_type || "STAFF",
        decision === "APPROVE" ? "LIFT_APPROVED" : "LIFT_REJECTED",
        deciderUid,
        deciderName,
        decisionSummary,
        nowIso,
        nowWat
      );

      recordServerAuditLog({
        actor: caller,
        action: decision === "APPROVE" ? "REPRIMAND_LIFT_APPROVED" : "REPRIMAND_LIFT_REJECTED",
        targetId: lr.strike_id,
        details: decisionSummary,
        branchId: "global",
      });
    })();

    res.json({ success: true, status: newReqStatus, decidedAtWat: nowWat });
  });

  app.get("/api/violation-flags", (_req, res) => {
    const violations = db.prepare("SELECT * FROM shift_violation_flags ORDER BY created_at_iso DESC LIMIT 50").all().map((v: any) => ({
      id: v.id,
      shiftId: v.shift_id,
      clientId: v.client_id,
      clientName: v.client_name,
      staffId: v.staff_id,
      staffName: v.staff_name,
      flagType: v.flag_type,
      severity: v.severity,
      detail: v.detail,
      status: v.status,
      createdAtWat: v.created_at_wat,
    }));
    res.json({ violations });
  });

  app.post("/api/violation-flags/:id/triage", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    const flagId = req.params.id;
    const { action, resolutionNote, reviewerName, reviewerRole } = req.body || {};

    if (!["DISMISS", "ESCALATE"].includes(action)) {
      return res.status(400).json({ error: "Action must be DISMISS or ESCALATE." });
    }

    const flag = db.prepare("SELECT * FROM shift_violation_flags WHERE id = ?").get(flagId) as any;
    if (!flag) return res.status(404).json({ error: "Violation flag not found." });

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nowWat = formatServerWatTime(nowMs, false);

    if (action === "DISMISS") {
      db.prepare(`
        UPDATE shift_violation_flags
        SET status = 'DISMISSED', reviewed_by = ?, reviewed_role = ?, resolution_note = ?, updated_at_iso = ?
        WHERE id = ?
      `).run(reviewerName || caller?.email || "Supervisor", reviewerRole || "ADMIN", resolutionNote, nowIso, flagId);
      return res.json({ success: true, status: "DISMISSED" });
    }

    // ESCALATE to formal reprimand
    const targetUser = db.prepare("SELECT * FROM users WHERE staff_id = ? OR id = ?").get(flag.staff_id, flag.staff_uid) as any;
    const currentStrikes = Number(targetUser?.strike_count || 0);
    const nextStrike = Math.min(3, currentStrikes + 1);
    const strikeId = `STRK-${Date.now()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

    db.transaction(() => {
      db.prepare(`
        INSERT INTO staff_reprimands (strike_id, staff_id, staff_uid, staff_name, strike_number, category, issued_by_role, issued_by_staff_id, issued_by_name, reason, timestamp_iso, timestamp_wat, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
      `).run(
        strikeId,
        flag.staff_id,
        flag.staff_uid || targetUser?.id || "unknown",
        flag.staff_name,
        nextStrike,
        flag.flag_type,
        reviewerRole || "ADMIN",
        (caller as any)?.staff_id || caller?.uid || "ID-PENDING",
        reviewerName || caller?.email || "Supervisor",
        flag.detail,
        nowIso,
        nowWat
      );

      db.prepare(`
        UPDATE users
        SET strike_count = ?, account_status = ?
        WHERE staff_id = ? OR id = ?
      `).run(nextStrike, nextStrike >= 3 ? "SUSPENDED_PENDING_REVIEW" : "PROBATION", flag.staff_id, flag.staff_uid);

      db.prepare(`
        UPDATE shift_violation_flags
        SET status = 'ESCALATED_TO_STRIKE', reviewed_by = ?, reviewed_role = ?, resolution_note = ?, escalated_strike_id = ?, updated_at_iso = ?
        WHERE id = ?
      `).run(reviewerName || caller?.email, reviewerRole || "ADMIN", resolutionNote, strikeId, nowIso, flagId);
    })();

    res.json({ success: true, status: "ESCALATED_TO_STRIKE", strikeId });
  });

  app.get("/api/auth/approved-profile", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller || !caller.email) {
      return res.status(401).json({ error: "Authentication required." });
    }

    const normEmail = String(caller.email).toLowerCase().trim();
    const uid = String(caller.uid || "").trim();

    const appRow = db
      .prepare(
        "SELECT * FROM applications WHERE lower(email) = ? AND upper(status) = 'APPROVED' ORDER BY COALESCE(reviewed_at_iso, created_at_iso) DESC LIMIT 1"
      )
      .get(normEmail) as any;

    const userRow = db
      .prepare("SELECT id, email, username, role, full_name, phone, address, tier, status, account_status, assigned_state, branch_id, sub_role, must_change_password FROM users WHERE id = ? OR lower(email) = ? LIMIT 1")
      .get(uid, normEmail) as any;

    return res.json({
      application: appRow ? mapAppRow(appRow) : null,
      user: userRow
        ? {
            uid: userRow.id,
            email: userRow.email,
            username: userRow.username || undefined,
            role: userRow.role,
            fullName: userRow.full_name,
            phone: userRow.phone,
            address: userRow.address,
            tier: userRow.tier,
            status: userRow.status,
            accountStatus: userRow.account_status,
            assignedState: userRow.assigned_state,
            branchId: userRow.branch_id,
            subRole: userRow.sub_role,
            mustChangePassword: Boolean(Number(userRow.must_change_password || 0)),
          }
        : null,
    });
  });

  const hashStoredPassword = (plain: string): string => {
    const salt = crypto.randomBytes(16).toString("hex");
    const derived = crypto.scryptSync(plain, salt, 64).toString("hex");
    return `scrypt:${salt}:${derived}`;
  };

  const verifyStoredPassword = (stored: string, candidate: string): boolean => {
    if (!stored || !candidate) return false;
    if (stored.startsWith("scrypt:")) {
      const parts = stored.split(":");
      if (parts.length !== 3) return false;
      const [, salt, expectedHex] = parts;
      const actualBuf = crypto.scryptSync(candidate, salt, 64);
      const expectedBuf = Buffer.from(expectedHex, "hex");
      if (actualBuf.length !== expectedBuf.length) return false;
      return crypto.timingSafeEqual(actualBuf, expectedBuf);
    }
    return stored === candidate;
  };

  const generateUniqueFirstNameUsername = (fullName: string): string => {
    const firstWordRaw = String(fullName || "")
      .trim()
      .split(/\s+/)[0] || "care";
    const base = firstWordRaw
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 14) || "member";
    for (let attempt = 0; attempt < 15; attempt++) {
      const num = crypto.randomInt(1000, 9999);
      const candidate = `${base}.${num}`;
      const exists = db
        .prepare("SELECT id FROM users WHERE lower(username) = ? LIMIT 1")
        .get(candidate) as any;
      if (!exists) return candidate;
    }
    return `${base}.${Date.now().toString().slice(-5)}`;
  };

  const generateReadableTempPassword = (): string => {
    const digits = crypto.randomInt(1000, 9999);
    const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
    return `Vacs@${digits}${suffix}`;
  };

  app.get("/api/auth/resolve-username/:username", async (req, res) => {
    const clean = String(req.params.username || "")
      .replace(/^@+/, "")
      .toLowerCase()
      .trim()
      .slice(0, 80);
    if (!clean) {
      return res.status(400).json({ found: false });
    }
    try {
      const row = db
        .prepare("SELECT email FROM users WHERE lower(username) = ? OR lower(username_key) = ? LIMIT 1")
        .get(clean, clean) as { email?: string } | undefined;
      if (row?.email && String(row.email).includes("@")) {
        return res.json({ found: true, email: String(row.email).toLowerCase().trim() });
      }
      const refRow = db
        .prepare("SELECT email FROM user_referrals_profile WHERE lower(username_key) = ? OR lower(username) = ? OR lower(referral_handle) = ? LIMIT 1")
        .get(clean, clean, clean) as { email?: string } | undefined;
      if (refRow?.email && String(refRow.email).includes("@")) {
        return res.json({ found: true, email: String(refRow.email).toLowerCase().trim() });
      }
      try {
        const uSnap = await adminDb.collection("usernames").doc(clean).get();
        if (uSnap.exists && uSnap.data()?.uid) {
          const userDoc = await adminDb.collection("users").doc(String(uSnap.data()!.uid)).get();
          const email = String(userDoc.data()?.email || "").toLowerCase().trim();
          if (email.includes("@")) {
            return res.json({ found: true, email });
          }
        }
      } catch {
        // ignore if Firestore Admin IAM unavailable in preview
      }
      return res.json({ found: false });
    } catch {
      return res.json({ found: false });
    }
  });

  app.post("/api/auth/check-provisioned", (req, res) => {
    const rawIdentifier = String(req.body?.email || req.body?.username || "").toLowerCase().trim();
    const candidatePassword = String(req.body?.password || "");
    if (!rawIdentifier || !candidatePassword) {
      return res.json({ provisioned: false });
    }
    try {
      const cleanUsername = rawIdentifier.replace(/^@+/, "");
      const row = db
        .prepare("SELECT email, password, status, account_status, must_change_password FROM users WHERE lower(email) = ? OR lower(username) = ? LIMIT 1")
        .get(rawIdentifier, cleanUsername) as any;
      if (!row) {
        return res.json({ provisioned: false });
      }
      const statusUp = String(row.status || row.account_status || "").toUpperCase().trim();
      const isActive = statusUp === "ACTIVE" || statusUp === "PROBATION";
      const passwordMatches = verifyStoredPassword(String(row.password || ""), candidatePassword);
      return res.json({
        provisioned: isActive && passwordMatches,
        email: row.email || undefined,
        mustChangePassword: Boolean(Number(row.must_change_password || 0)),
      });
    } catch {
      return res.json({ provisioned: false });
    }
  });

  app.post("/api/auth/mark-password-changed", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller) {
      return res.status(401).json({ error: "Authentication required." });
    }
    const normEmail = String(caller.email || "").toLowerCase().trim();
    const uid = String(caller.uid || "").trim();
    const reason = String(req.body?.reason || "Password updated by account holder").trim().slice(0, 140);

    try {
      const userRow = db
        .prepare("SELECT id, email, username, role, full_name, sub_role FROM users WHERE id = ? OR lower(email) = ? LIMIT 1")
        .get(uid, normEmail) as any;

      if (userRow) {
        db.prepare("UPDATE users SET must_change_password = 0 WHERE id = ?").run(userRow.id);
      }

      if (normEmail) {
        const effectiveRole =
          normEmail === "princewill.iwuoha@gmail.com"
            ? "SUPERADMIN"
            : String(userRow?.role || req.body?.role || "CLIENT").toUpperCase();
        const senderEmail = getDefaultSenderForRoleOrEvent("SECURITY", effectiveRole);
        void zohoMail.sendTemplateEmail({
          templateId: "password_security_notice",
          senderEmail,
          toEmail: normEmail,
          toName: userRow?.full_name || normEmail,
          eventType: "PASSWORD_UPDATED",
          triggeredBy: normEmail || uid,
          variables: {
            full_name: userRow?.full_name || normEmail,
            username: userRow?.username || normEmail,
            email: normEmail,
            status_note: reason,
            timestamp_wat: formatWatTimestamp(),
            portal_link: `${getAppOrigin(req)}${resolvePortalPathForRole(effectiveRole)}`,
          },
        });
      }

      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to update security state." });
    }
  });

  app.post("/api/client/welcome", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller) {
      return res.status(401).json({ error: "Authentication required." });
    }
    const body = req.body || {};
    const toEmail = String(caller.email || body.email || "").toLowerCase().trim();
    const fullName = String(body.fullName || "VACS Family Member").trim().slice(0, 120);
    const branch = inferVacsBranch(body.branchId || body.state || "Owerri");
    if (!toEmail || !toEmail.includes("@")) {
      return res.json({ success: false, skipped: true });
    }

    const safeKey = `client_welcome_${caller.uid.replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const existing = db.prepare("SELECT value FROM cms_content WHERE key = ?").get(safeKey) as any;
    if (existing?.value) {
      return res.json({ success: true, alreadySent: true });
    }

    db.prepare("INSERT OR REPLACE INTO cms_content (key, value) VALUES (?, ?)").run(safeKey, new Date().toISOString());
    const result = await zohoMail.sendTemplateEmail({
      templateId: "client_care_welcome",
      senderEmail: "info@visitingangels.com.ng",
      toEmail,
      toName: fullName,
      eventType: "CLIENT_PORTAL_WELCOME",
      triggeredBy: toEmail,
      variables: {
        full_name: fullName,
        staff_id: `VACS-${caller.uid.slice(-6).toUpperCase()}`,
        rank: String(body.accountType || "Family Care Account").replace(/_/g, " "),
        branch,
        portal_link: `${getAppOrigin(req)}/portal/client`,
      },
    });
    res.json({ success: true, result });
  });

  app.post("/api/notifications/cam-checkin-notify", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller) {
      return res.status(401).json({ error: "Authentication required." });
    }
    const body = req.body || {};
    const caregiverName = String(body.caregiverName || caller.email || "Caregiver").trim();
    const clientName = String(body.clientName || "Assigned Client").trim();
    const clientEmail = String(body.clientEmail || "").toLowerCase().trim();
    const branchLabel = inferVacsBranch(body.branchId || "Owerri");
    const watTime = String(body.watTime || formatWatTimestamp()).trim();
    const isException = Boolean(body.isException);

    // Route exception escalations via superadmin@visitingangels.com.ng, routine arrival notices to client via info@visitingangels.com.ng
    if (isException) {
      void zohoMail.sendTemplateEmail({
        templateId: "emergency_alert",
        senderEmail: "superadmin@visitingangels.com.ng",
        toEmail: "superadmin@visitingangels.com.ng",
        toName: "VACS Operations Desk",
        eventType: "CAM_CHECKIN_EXCEPTION_ALERT",
        triggeredBy: caller.email || caller.uid,
        variables: {
          full_name: caregiverName,
          rank: "Caregiver Arrival Check",
          staff_id: String(body.shiftId || "SHIFT-CAM"),
          branch: branchLabel,
          course_level: `GPS/Arrival Check Notice (${clientName})`,
          status_note: String(body.note || `Live arrival logged at ${watTime} for ${clientName}.`),
          portal_link: `${getAppOrigin(req)}/admin/superadmin`,
        },
      });
    }

    let clientEmailResult: any = null;
    if (clientEmail && clientEmail.includes("@")) {
      clientEmailResult = await zohoMail.sendEmail({
        senderEmail: "info@visitingangels.com.ng",
        toEmail: clientEmail,
        toName: clientName,
        subject: `VACS Visit Started: ${caregiverName} Checked In (${watTime})`,
        bodyText: `Hello,\n\n${caregiverName} has completed live camera arrival verification for ${clientName} at ${watTime} in ${branchLabel}.\n\nView real-time visit updates and Proof of Service anytime on your VACS Client Portal:\n${getAppOrigin(req)}/portal/client\n\nWarm regards,\nVACS Client Care Desk`,
        templateId: "cam_checkin_client_notice",
        eventType: "CAM_CHECKIN_CLIENT_NOTICE",
        triggeredBy: caller.email || caller.uid,
      });
    }

    res.json({ success: true, clientEmailResult });
  });

  app.post("/api/superadmin/users/create", async (req, res) => {
    try {
      const actor = await resolveVerifiedStaffContext(req);
      if (!actor || (!actor.isSuper && actor.role !== "SUPERADMIN" && actor.email !== "princewill.iwuoha@gmail.com")) {
        return res.status(403).json({
          error: "Only a signed-in Super Admin can create staff or user records.",
        });
      }

      const body = req.body || {};
      const cleanEmail = String(body.email || "").toLowerCase().trim();
      const fullName = String(body.fullName || "").trim().slice(0, 100);
      const rawPassword = String(body.password || "").trim();
      const generatedPassword = crypto.randomBytes(12).toString("base64url");
      const password = rawPassword.length >= 6 ? rawPassword : generatedPassword;
      const rawRole = String(body.role || "CAREGIVER").toUpperCase();
      const role = rawRole === "SUPER_ADMIN" ? "ADMIN" : rawRole;
      const rank = String(body.rank || role).trim();
      const branchId = String(body.branchId || "owerri").toLowerCase().trim();
      const phone = String(body.phone || "").trim();
      const address = String(body.address || "").trim();
      const status = String(body.status || "active").toLowerCase().trim();
      const isSuper = Boolean(body.isSuper || rawRole === "SUPER_ADMIN");
      const providedUid = String(body.uid || "").trim();

      if (!cleanEmail || !cleanEmail.includes("@")) {
        return res.status(400).json({ error: "A valid email address is required." });
      }
      if (!fullName) {
        return res.status(400).json({ error: "Full name is required." });
      }

      let authUid = providedUid;
      let authProvisioned = Boolean(providedUid);
      let authErrorReason = "";

      if (!authUid) {
        try {
          const userRecord = await gdAdmin.auth().createUser({
            email: cleanEmail,
            password,
            displayName: fullName,
          });
          authUid = userRecord.uid;
          authProvisioned = true;
        } catch (authErr: any) {
          authErrorReason = String(authErr?.code || authErr?.message || "");
          if (authErr?.code === "auth/email-already-exists") {
            try {
              const existingRecord = await gdAdmin.auth().getUserByEmail(cleanEmail);
              authUid = existingRecord.uid;
              authProvisioned = true;
            } catch {
              authUid = "";
            }
          }
        }
      }

      const existingByEmail = db
        .prepare("SELECT id FROM users WHERE lower(email) = ? LIMIT 1")
        .get(cleanEmail) as { id: string } | undefined;

      if (!authUid) {
        authUid =
          existingByEmail?.id ||
          `usr_${cleanEmail.replace(/[^a-z0-9]/g, "_").slice(0, 40)}_${Date.now().toString(36)}`;
      }

      const sqlStatus = status === "active" ? "ACTIVE" : "PENDING";
      const assignedState = normalizeServerState(body.assignedState || body.stateLga || branchId, branchId);
      const subRole = body.subRole ? String(body.subRole).trim().toUpperCase() : null;
      const assignedBeneficiariesJson = JSON.stringify(
        Array.isArray(body.assignedBeneficiaryIds) ? body.assignedBeneficiaryIds : []
      );
      const assignedCaregiversJson = JSON.stringify(
        Array.isArray(body.assignedCaregiverIds) ? body.assignedCaregiverIds : []
      );

      if (existingByEmail && existingByEmail.id !== authUid) {
        db.prepare(`
          UPDATE users
          SET id = ?, password = ?, role = ?, full_name = ?, phone = ?, address = ?, tier = ?,
              status = ?, account_status = ?, assigned_state = ?, branch_id = ?, sub_role = ?,
              assigned_beneficiaries_json = ?, assigned_caregivers_json = ?
          WHERE lower(email) = ?
        `).run(
          authUid, password, role, fullName, phone, address, rank,
          sqlStatus, sqlStatus, assignedState, branchId, subRole,
          assignedBeneficiariesJson, assignedCaregiversJson, cleanEmail
        );
      } else {
        db.prepare(`
          INSERT INTO users (id, email, password, role, full_name, phone, address, tier, status, account_status, assigned_state, branch_id, sub_role, assigned_beneficiaries_json, assigned_caregivers_json)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            email = excluded.email,
            password = excluded.password,
            role = excluded.role,
            full_name = excluded.full_name,
            phone = excluded.phone,
            address = excluded.address,
            tier = excluded.tier,
            status = excluded.status,
            account_status = excluded.account_status,
            assigned_state = excluded.assigned_state,
            branch_id = excluded.branch_id,
            sub_role = excluded.sub_role,
            assigned_beneficiaries_json = excluded.assigned_beneficiaries_json,
            assigned_caregivers_json = excluded.assigned_caregivers_json
        `).run(authUid, cleanEmail, password, role, fullName, phone, address, rank, sqlStatus, sqlStatus, assignedState, branchId, subRole, assignedBeneficiariesJson, assignedCaregiversJson);
      }

      recordServerAuditLog({
        actor,
        action: "USER_ACCOUNT_CREATED",
        details: `Created user ${cleanEmail} (${role}) assigned to ${assignedState} / ${branchId}`,
        targetId: authUid,
        state: assignedState,
        branchId,
      });

      return res.json({
        success: true,
        authProvisioned,
        authErrorReason: authErrorReason || undefined,
        user: {
          uid: authUid,
          id: authUid,
          email: cleanEmail,
          fullName,
          role,
          subRole,
          rank,
          branchId,
          assignedState,
          isSuper,
          assignedBeneficiaryIds: Array.isArray(body.assignedBeneficiaryIds) ? body.assignedBeneficiaryIds : [],
          assignedCaregiverIds: Array.isArray(body.assignedCaregiverIds) ? body.assignedCaregiverIds : [],
          phone,
          address,
          status,
          verificationStatus: status === "active" ? "VERIFIED" : "PENDING",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Failed to create user account." });
    }
  });

  app.get("/api/branches", (_req, res) => {
    try {
      const customRows = db.prepare("SELECT * FROM dispatch_branches ORDER BY created_at DESC").all() as any[];
      return res.json({
        success: true,
        branches: customRows,
      });
    } catch {
      return res.json({ success: true, branches: [] });
    }
  });

  app.post("/api/superadmin/branches", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller || caller.email !== "princewill.iwuoha@gmail.com") {
      return res.status(403).json({
        error: "Only the signed-in Super Admin can manage dispatch branches.",
      });
    }

    const body = req.body || {};
    const rawId = String(body.id || body.branchId || "").toLowerCase().trim().replace(/[^a-z0-9_-]/g, "_");
    const label = String(body.label || body.name || "").trim();
    const region = String(body.region || "South East").trim();
    const address = String(body.address || "").trim();
    const phone = String(body.phone || "").trim();
    const leadCoordinator = String(body.leadCoordinator || "").trim();

    if (!rawId || !label) {
      return res.status(400).json({ error: "Branch ID and Display Label are required." });
    }

    const nowIso = new Date().toISOString();
    try {
      db.prepare(`
        INSERT INTO dispatch_branches (id, label, region, address, phone, lead_coordinator, is_custom, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 1, ?)
        ON CONFLICT(id) DO UPDATE SET
          label = excluded.label,
          region = excluded.region,
          address = excluded.address,
          phone = excluded.phone,
          lead_coordinator = excluded.lead_coordinator
      `).run(rawId, label, region, address, phone, leadCoordinator, nowIso);

      return res.json({
        success: true,
        branch: {
          id: rawId,
          label,
          region,
          address,
          phone,
          leadCoordinator,
          isCustom: true,
        },
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Failed to save branch." });
    }
  });

  app.delete("/api/superadmin/branches/:id", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller || caller.email !== "princewill.iwuoha@gmail.com") {
      return res.status(403).json({
        error: "Only the signed-in Super Admin can delete dispatch branches.",
      });
    }

    const branchId = String(req.params.id || "").toLowerCase().trim();
    if (!branchId || branchId === "owerri") {
      return res.status(400).json({ error: "Cannot delete the primary Owerri HQ central dispatch hub." });
    }

    try {
      db.prepare("DELETE FROM dispatch_branches WHERE id = ?").run(branchId);
      return res.json({ success: true, deletedId: branchId });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Failed to delete branch." });
    }
  });

  app.post("/api/superadmin/users/sync", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller || caller.email !== "princewill.iwuoha@gmail.com") {
      return res.status(403).json({
        error: "Only the signed-in Super Admin can sync staff user records.",
      });
    }

    const body = req.body || {};
    const targetUid = String(body.uid || body.id || "").trim().slice(0, 128);
    const cleanEmail = String(body.email || "").toLowerCase().trim();
    const fullName = String(body.fullName || body.full_name || "VACS Staff").trim().slice(0, 100);
    const role = String(body.role || "CAREGIVER").toUpperCase();
    const statusRaw = String(body.status || "active").toLowerCase();
    const sqlStatus =
      statusRaw === "active"
        ? "ACTIVE"
        : statusRaw === "locked_pending_review" || statusRaw === "pending_review"
        ? "PENDING"
        : "INACTIVE";
    const phone = String(body.phone || "").trim();
    const address = String(body.address || "").trim();
    const tier = String(body.requestedRank || body.rank || role).trim();
    const branchId = String(body.branchId || "owerri").toLowerCase().trim();
    const assignedState = normalizeServerState(body.assignedState || body.stateLga || branchId, branchId);
    const subRole = body.subRole ? String(body.subRole).trim().toUpperCase() : null;
    const assignedBeneficiariesJson = JSON.stringify(
      Array.isArray(body.assignedBeneficiaryIds) ? body.assignedBeneficiaryIds : []
    );
    const assignedCaregiversJson = JSON.stringify(
      Array.isArray(body.assignedCaregiverIds) ? body.assignedCaregiverIds : []
    );
    const applicationId = body.applicationId ? String(body.applicationId).trim() : null;

    if (!targetUid || !cleanEmail) {
      return res.status(400).json({ error: "Both uid and email are required to sync a user record." });
    }

    try {
      const existing = db
        .prepare("SELECT id FROM users WHERE id = ? OR lower(email) = ? LIMIT 1")
        .get(targetUid, cleanEmail) as { id: string } | undefined;

      if (existing) {
        db.prepare(`
          UPDATE users
          SET email = ?, role = ?, full_name = ?, phone = ?, address = ?, tier = ?, status = ?, account_status = ?, assigned_state = ?, branch_id = ?, sub_role = ?, assigned_beneficiaries_json = ?, assigned_caregivers_json = ?
          WHERE id = ?
        `).run(cleanEmail, role, fullName, phone, address, tier, sqlStatus, sqlStatus, assignedState, branchId, subRole, assignedBeneficiariesJson, assignedCaregiversJson, existing.id);
      } else {
        db.prepare(`
          INSERT INTO users (id, email, password, role, full_name, phone, address, tier, status, account_status, assigned_state, branch_id, sub_role, assigned_beneficiaries_json, assigned_caregivers_json)
          VALUES (?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(targetUid, cleanEmail, role, fullName, phone, address, tier, sqlStatus, sqlStatus, assignedState, branchId, subRole, assignedBeneficiariesJson, assignedCaregiversJson);
      }
      recordServerAuditLog({
        actor: { uid: caller.uid, email: caller.email, role: "SUPERADMIN", isSuper: true, assignedState: "ALL", branchId: "global", fullName: "Super Admin" },
        action: "USER_ROLE_STATE_SYNCED",
        details: `Synced ${cleanEmail} -> role=${role}, state=${assignedState}, branch=${branchId}, status=${sqlStatus}`,
        targetId: targetUid,
        state: assignedState,
        branchId,
      });

      if (applicationId) {
        db.prepare("UPDATE applications SET applicant_uid = ? WHERE id = ?").run(targetUid, applicationId);
      }

      try {
        ensureReferralProfile({
          uid: targetUid,
          email: cleanEmail,
          role,
          userType: role === "CLIENT" || role === "ACADEMY_STUDENT" ? "PUBLIC" : "STAFF",
          fullName,
          phone,
          address,
        });
      } catch {
        // non-blocking
      }

      return res.json({ success: true, uid: targetUid, email: cleanEmail, role });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Failed to sync user record." });
    }
  });

  app.delete("/api/superadmin/users/:id", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller || caller.email !== "princewill.iwuoha@gmail.com") {
      return res.status(403).json({
        error: "Only the signed-in Super Admin (CEO) can delete staff, HR, HM, student, or user records.",
      });
    }

    const targetId = String(req.params.id || "").trim();
    const targetEmail = String(req.query?.email || req.body?.email || "").toLowerCase().trim();
    if (!targetId) {
      return res.status(400).json({ error: "User ID is required." });
    }
    if (
      targetId === "admin-1" ||
      targetId === caller.uid ||
      targetEmail === "princewill.iwuoha@gmail.com"
    ) {
      return res.status(400).json({ error: "The primary Super Admin (CEO) account cannot be deleted." });
    }

    const removed: Record<string, number> = {};
    let resolvedEmail = targetEmail;
    let resolvedUsername = "";
    let resolvedReferralCode = "";

    const tx = db.transaction(() => {
      const existing = db
        .prepare("SELECT id, email, username_key, username, referral_code FROM users WHERE id = ? OR (lower(email) = ? AND ? != '')")
        .get(targetId, targetEmail, targetEmail) as { id?: string; email?: string; username_key?: string; username?: string; referral_code?: string } | undefined;

      if (existing?.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com") {
        throw new Error("PROTECTED_SUPER_ADMIN");
      }

      if (existing?.email) resolvedEmail = existing.email.toLowerCase().trim();
      resolvedUsername = String(existing?.username_key || existing?.username || "").toLowerCase().trim();
      resolvedReferralCode = String(existing?.referral_code || "").toUpperCase().trim();

      const idsToClean = Array.from(new Set([targetId, existing?.id].filter(Boolean) as string[]));
      const userTables: Array<[string, string]> = [
        ["user_certifications", "user_id"],
        ["user_training_progress", "user_id"],
        ["academy_progress", "user_id"],
        ["academy_certificates", "user_id"],
        ["academy_learner_plans", "user_id"],
        ["academy_class_assignments", "learner_id"],
        ["academy_scheduled_exams", "learner_id"],
        ["academy_practical_bookings", "user_id"],
        ["academy_attendance", "student_id"],
        ["academy_submissions", "student_id"],
        ["academy_timeline_events", "learner_id"],
        ["academy_instructors", "user_id"],
        ["identity_cards", "owner_uid"],
        ["applications", "applicant_uid"],
        ["staff_reprimands", "staff_uid"],
        ["user_referrals_profile", "uid"],
        ["certificates", "user_id"],
        ["shifts", "caregiver_id"],
      ];

      for (const uidVal of idsToClean) {
        for (const [tbl, col] of userTables) {
          try {
            const r = db.prepare(`DELETE FROM ${tbl} WHERE ${col} = ?`).run(uidVal);
            if (r.changes > 0) {
              removed[tbl] = (removed[tbl] || 0) + r.changes;
            }
          } catch {
            // table may not exist yet
          }
        }
      }

      if (resolvedEmail && resolvedEmail !== "princewill.iwuoha@gmail.com") {
        const emailTables: Array<[string, string]> = [
          ["academy_applications", "email"],
          ["academy_instructors", "email"],
          ["applications", "email"],
          ["identity_cards", "email"],
          ["user_referrals_profile", "email"],
        ];
        for (const [tbl, col] of emailTables) {
          try {
            const r = db.prepare(`DELETE FROM ${tbl} WHERE lower(${col}) = ?`).run(resolvedEmail);
            if (r.changes > 0) {
              removed[tbl] = (removed[tbl] || 0) + r.changes;
            }
          } catch {
            // ignore
          }
        }
      }

      const r1 = db
        .prepare(
          "DELETE FROM users WHERE (id = ? OR (lower(email) = ? AND ? != '')) AND lower(email) != 'princewill.iwuoha@gmail.com'"
        )
        .run(targetId, resolvedEmail, resolvedEmail);
      removed.users = r1.changes;
    });

    try {
      tx();

      // Best-effort Firestore cleanup when server Admin SDK has IAM
      let firestoreServerDeleted = false;
      try {
        const uSnap = await adminDb.collection("users").doc(targetId).get();
        const uData = uSnap.exists ? (uSnap.data() as any) : null;
        const fsEmail = String(uData?.email || "").toLowerCase().trim();
        if (fsEmail !== "princewill.iwuoha@gmail.com") {
          const unameKey = String(uData?.usernameKey || uData?.username || resolvedUsername || "").toLowerCase().trim();
          const refCode = String(uData?.referralCode || resolvedReferralCode || "").toUpperCase().trim();
          if (unameKey) {
            const uDoc = await adminDb.collection("usernames").doc(unameKey).get();
            if (uDoc.exists && uDoc.data()?.uid === targetId) {
              await adminDb.collection("usernames").doc(unameKey).delete();
            }
          }
          if (refCode) {
            const cDoc = await adminDb.collection("referralCodes").doc(refCode).get();
            if (cDoc.exists && cDoc.data()?.uid === targetId) {
              await adminDb.collection("referralCodes").doc(refCode).delete();
            }
          }
          await adminDb.collection("user_certifications").doc(targetId).delete().catch(() => {});
          await adminDb.collection("academy_learner_plans").doc(targetId).delete().catch(() => {});
          await adminDb.collection("users").doc(targetId).delete();
          firestoreServerDeleted = true;
        }
      } catch {
        // client SDK handles Firestore deletion directly on Starter Tier preview
      }

      // Best-effort Firebase Auth login deletion when IAM allows it
      let authDeleted = false;
      try {
        await gdAdmin.auth().deleteUser(targetId);
        authDeleted = true;
      } catch {
        // Starter Tier preview lacks IAM for Admin Auth deletion
      }

      // Record durable audit log for deletion
      const removedSummary = Object.entries(removed)
        .filter(([, count]) => count > 0)
        .map(([tbl, count]) => `${tbl}:${count}`)
        .join(", ");
      const auditId = `aud-del-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const auditDetails = `Permanently deleted user ${resolvedEmail || targetId} (removed: ${removedSummary || "none"}, firestoreServerDeleted: ${firestoreServerDeleted}, authDeleted: ${authDeleted})`;
      try {
        db.prepare(`
          INSERT INTO system_audit_logs (
            id, actor_uid, actor_email, actor_role, action, details, target_id, state, branch_id, timestamp_iso
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          auditId,
          caller.uid || "",
          caller.email || "superadmin",
          "SUPER_ADMIN",
          "STAFF_OR_USER_DELETED",
          auditDetails.slice(0, 2000),
          targetId,
          "Imo State",
          "owerri",
          new Date().toISOString()
        );
      } catch {
        // non-fatal audit log write
      }

      return res.json({
        success: true,
        deletedId: targetId,
        removed,
        firestoreServerDeleted,
        authDeleted,
      });
    } catch (err: any) {
      if (err?.message === "PROTECTED_SUPER_ADMIN") {
        return res.status(400).json({ error: "The primary Super Admin (CEO) account cannot be deleted." });
      }
      return res.status(500).json({ error: err?.message || "Failed to delete user record." });
    }
  });

  const RBAC_MATRIX_ROLES = ["SUPER_ADMIN", "ADMIN", "HR", "HM", "RN", "CAREGIVER"] as const;
  const RBAC_MATRIX_PERMS = [
    "clients_care",
    "staff_management",
    "rn_oversight",
    "scheduling",
    "attendance",
    "finance_wallets",
    "calculator",
    "academy",
    "id_cards",
    "branding",
    "rbac_admin",
    "audit_logs",
    "delete_records",
  ] as const;

  const sanitizeServerRbacMatrix = (raw: any): Record<string, Record<string, boolean>> => {
    const clean: Record<string, Record<string, boolean>> = {};
    for (const role of RBAC_MATRIX_ROLES) {
      clean[role] = {};
      const src = raw && typeof raw === "object" ? raw[role] : null;
      for (const perm of RBAC_MATRIX_PERMS) {
        if (role === "SUPER_ADMIN") {
          clean[role][perm] = true;
        } else {
          clean[role][perm] = Boolean(src && src[perm] === true);
        }
      }
    }
    return clean;
  };

  app.get("/api/rbac/permissions", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller) {
      return res.status(401).json({ error: "Sign in required to load role permissions." });
    }
    try {
      const row = db
        .prepare("SELECT matrix_json, updated_by, updated_at_iso FROM rbac_role_permissions WHERE key = 'default'")
        .get() as { matrix_json?: string; updated_by?: string; updated_at_iso?: string } | undefined;
      if (!row?.matrix_json) {
        return res.json({ matrix: null, updatedBy: null, updatedAt: null });
      }
      return res.json({
        matrix: JSON.parse(row.matrix_json),
        updatedBy: row.updated_by || null,
        updatedAt: row.updated_at_iso || null,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Failed to load role permissions." });
    }
  });

  app.put("/api/rbac/permissions", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller || caller.email !== "princewill.iwuoha@gmail.com") {
      return res.status(403).json({
        error: "Only the signed-in Super Admin (CEO) can update role permissions.",
      });
    }
    const rawMatrix = req.body?.matrix;
    if (!rawMatrix || typeof rawMatrix !== "object") {
      return res.status(400).json({ error: "Valid permissions matrix is required." });
    }
    const sanitized = sanitizeServerRbacMatrix(rawMatrix);
    const nowIso = new Date().toISOString();
    try {
      db.prepare(`
        INSERT INTO rbac_role_permissions (key, matrix_json, updated_by, updated_at_iso)
        VALUES ('default', ?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET
          matrix_json = excluded.matrix_json,
          updated_by = excluded.updated_by,
          updated_at_iso = excluded.updated_at_iso
      `).run(JSON.stringify(sanitized), caller.email, nowIso);

      try {
        db.prepare(`
          INSERT INTO system_audit_logs (
            id, actor_uid, actor_email, actor_role, action, details, target_id, state, branch_id, timestamp_iso
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          `aud-rbac-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          caller.uid || "",
          caller.email,
          "SUPER_ADMIN",
          "RBAC_MATRIX_UPDATED",
          "Updated role permission rules for Admin, HR, HM, RN, and Caregiver roles.",
          "settings/rbac_permissions",
          "Imo State",
          "owerri",
          nowIso
        );
      } catch {
        // non-fatal audit log write
      }

      return res.json({
        success: true,
        matrix: sanitized,
        updatedBy: caller.email,
        updatedAt: nowIso,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Failed to save role permissions." });
    }
  });

  app.delete("/api/superadmin/clients/:id", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller || caller.email !== "princewill.iwuoha@gmail.com") {
      return res.status(403).json({
        error: "Only the signed-in Super Admin can delete client records.",
      });
    }

    const clientId = String(req.params.id || "").trim();
    if (!clientId) {
      return res.status(400).json({ error: "Client ID is required." });
    }

    const removed: Record<string, number> = {};
    const tx = db.transaction(() => {
      const clientTables: Array<[string, string]> = [
        ["client_shift_locks", "client_id"],
        ["shift_lock_audits", "client_id"],
        ["assessments", "client_id"],
        ["shifts", "client_id"],
        ["daily_care_logs", "client_id"],
        ["clinical_alerts", "client_id"],
        ["invoices", "client_id"],
        ["client_agreements", "client_id"],
      ];
      for (const [tbl, col] of clientTables) {
        try {
          const r = db.prepare(`DELETE FROM ${tbl} WHERE ${col} = ?`).run(clientId);
          removed[tbl] = r.changes;
        } catch {
          // ignore if table absent
        }
      }
      const rMain = db.prepare("DELETE FROM clients WHERE id = ? OR user_id = ?").run(clientId, clientId);
      removed.clients = rMain.changes;
    });

    try {
      tx();
      return res.json({ success: true, deletedId: clientId, removed });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Failed to delete client record." });
    }
  });

  app.post(["/api/admin/wipe-database", "/api/superadmin/prelaunch-reset"], async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller || caller.email !== "princewill.iwuoha@gmail.com") {
      return res.status(403).json({
        error: "Forbidden: Only the verified Super Admin can perform a pre-launch wipe.",
      });
    }

    const confirmationText = String(req.body?.confirmationText || "").trim();
    if (confirmationText !== "RESET FOR LAUNCH") {
      return res.status(400).json({
        error: "Confirmation phrase mismatch. Type RESET FOR LAUNCH exactly to proceed.",
      });
    }

    const sqliteCleared: Record<string, number> = {};
    const wipeTransaction = db.transaction(() => {
      const userRes = db
        .prepare("DELETE FROM users WHERE lower(email) != 'princewill.iwuoha@gmail.com'")
        .run();
      sqliteCleared.users = userRes.changes;

      const tablesToClear = [
        "clients",
        "assessments",
        "certificates",
        "shifts",
        "daily_care_logs",
        "clinical_alerts",
        "invoices",
        "payouts",
        "client_agreements",
        "assets",
        "user_training_progress",
        "client_shift_locks",
        "shift_lock_audits",
        "shift_telemetry_logs",
        "shift_violation_flags",
        "staff_reprimands",
        "app_flags",
        "applications",
        "client_enrollments",
        "payroll_shifts",
        "webhook_events",
        "manual_payment_proofs",
        "user_referrals_profile",
        "referrals",
        "referral_payouts",
        "referral_audit_logs",
        "newsletter_subscribers",
        "academy_progress",
        "user_certifications",
        "academy_certificates",
        "academy_tuition_payments",
        "academy_practical_bookings",
        "care_observations",
        "state_operational_reports",
        "service_report_reviews",
        "system_audit_logs",
      ];

      for (const tbl of tablesToClear) {
        try {
          const r = db.prepare(`DELETE FROM ${tbl}`).run();
          sqliteCleared[tbl] = r.changes;
        } catch {
          // ignore if table absent
        }
      }

      db.prepare("DELETE FROM cms_content WHERE key LIKE 'guardian_prefs_%'").run();
    });

    wipeTransaction();

    let firestoreServerCleared = false;
    let firestoreDeletedDocs = 0;

    try {
      const usersSnap = await adminDb.collection("users").get();
      const batchDeletes: Promise<any>[] = [];
      for (const docSnap of usersSnap.docs) {
        const data = docSnap.data();
        const email = String(data?.email || "").toLowerCase().trim();
        if (email !== "princewill.iwuoha@gmail.com") {
          batchDeletes.push(docSnap.ref.delete());
          firestoreDeletedDocs += 1;
        }
      }

      const firestoreCollections = [
        "clients",
        "shifts",
        "care_logs",
        "notifications",
        "assessments",
        "invoices",
        "applications",
        "client_enrollments",
        "security_incidents",
        "activeShiftLocks",
        "payroll_shifts",
        "geo_checkins",
        "referrals",
        "referral_payouts",
        "referral_audit_logs",
        "user_certifications",
        "client_agreements",
        "payouts",
        "assets",
      ];

      for (const colName of firestoreCollections) {
        const snap = await adminDb.collection(colName).get();
        for (const d of snap.docs) {
          batchDeletes.push(d.ref.delete());
          firestoreDeletedDocs += 1;
        }
      }

      if (batchDeletes.length > 0) {
        await Promise.all(batchDeletes);
      }
      firestoreServerCleared = true;
    } catch {
      firestoreServerCleared = false;
    }

    res.json({
      success: true,
      preservedSuperAdmin: "princewill.iwuoha@gmail.com",
      sqliteCleared,
      firestoreServerCleared,
      firestoreDeletedDocs,
      resetAt: new Date().toISOString(),
    });
  });

  // =========================================================================
  // MODULE 1-4: PUBLIC CONTACT, ACADEMY WELCOME, KYC NOTIFY & SUPER ADMIN ZOHO EMAIL CENTER
  // =========================================================================
  app.post("/api/contact", async (req, res) => {
    const body = req.body || {};
    const name = String(body.name || "").trim().slice(0, 120);
    const email = String(body.email || "").trim().toLowerCase().slice(0, 180);
    const subject = String(body.subject || "General Care Inquiry").trim().slice(0, 160);
    const locationLga = String(body.locationLga || "Owerri").trim().slice(0, 140);
    const message = String(body.message || "").trim().slice(0, 2000);

    if (!name || !email || !message) {
      return res.status(400).json({ error: "Name, email address, and message are required." });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "Please enter a valid email address." });
    }

    const id = `INQ-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const branchLabel = inferVacsBranch(locationLga);
    db.prepare(`
      INSERT INTO inquiries (id, name, email, subject, location_lga, message, status, created_at_iso)
      VALUES (?, ?, ?, ?, ?, ?, 'NEW', ?)
    `).run(id, name, email, subject, locationLga, message, nowIso);

    const origin = getAppOrigin(req);
    void zohoMail.sendEmail({
      senderEmail: "info@visitingangels.com.ng",
      toEmail: email,
      toName: name,
      subject: `We Received Your Message — ${subject} (${id})`,
      bodyText: `Dear ${name},\n\nThank you for contacting Visiting Angels Caregivers Solutions (VACS).\n\nInquiry Topic: ${subject}\nLocation: ${locationLga}\nReference ID: ${id}\n\nOur care coordination team in ${branchLabel} will review your message and get back to you shortly.\n\nVisit VACS anytime: ${origin}\n\nWarm regards,\nVACS Client Care & General Inquiries`,
      templateId: "contact_inquiry_receipt",
      eventType: "CONTACT_FORM_SUBMITTED",
      triggeredBy: email,
    });

    void zohoMail.sendEmail({
      senderEmail: "info@visitingangels.com.ng",
      toEmail: "info@visitingangels.com.ng",
      toName: "VACS Info Desk",
      subject: `New Website Contact Inquiry: ${subject} — ${name}`,
      bodyText: `New Contact Form Submission:\n\nFrom: ${name} <${email}>\nTopic: ${subject}\nLocation: ${locationLga}\nReference ID: ${id}\n\nMessage:\n${message}`,
      templateId: "contact_inquiry_internal_alert",
      eventType: "CONTACT_FORM_INTERNAL_ALERT",
      triggeredBy: email,
    });

    res.status(201).json({ success: true, id });
  });

  app.post("/api/academy/welcome", async (req, res) => {
    const body = req.body || {};
    const userId = String(body.userId || "").trim().slice(0, 128);
    const email = String(body.email || "").trim().toLowerCase();
    const fullName = String(body.fullName || "Academy Student").trim().slice(0, 120);
    const track = String(body.userType || "PUBLIC").toUpperCase() === "STAFF" ? "STAFF" : "PUBLIC";
    const branch = inferVacsBranch(body.branch || body.stateLga);

    if (!userId || !email || !email.includes("@")) {
      return res.status(400).json({ error: "Valid userId and email are required." });
    }

    const cert = getOrCreateCertRecord(userId, fullName, undefined, track);
    const sentRow = db
      .prepare("SELECT welcome_email_sent FROM user_certifications WHERE user_id = ?")
      .get(userId) as { welcome_email_sent?: number } | undefined;

    if (Number(sentRow?.welcome_email_sent || 0) === 1) {
      return res.json({ success: true, alreadySent: true });
    }

    db.prepare("UPDATE user_certifications SET welcome_email_sent = 1 WHERE user_id = ?").run(userId);
    const result = await zohoMail.sendTemplateEmail({
      templateId: "academy_admission",
      senderEmail: "academy@visitingangels.com.ng",
      toEmail: email,
      toName: fullName,
      eventType: track === "PUBLIC" ? "ACADEMY_PUBLIC_SIGNUP" : "ACADEMY_STAFF_SIGNUP",
      triggeredBy: email,
      variables: {
        full_name: fullName,
        rank: track === "PUBLIC" ? "Public Paid Student Track" : `Internal Free Staff Track (${cert.currentRank})`,
        branch,
        staff_id: userId,
        portal_link: `${getAppOrigin(req)}${track === "PUBLIC" ? "/portal/student" : "/dashboard/academy"}`,
      },
    });

    res.json({ success: true, result });
  });

  app.post("/api/academy/certificates/notify-approval", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    const staffCtx = await resolveVerifiedStaffContext(req);
    const isAllowed =
      caller?.email === "princewill.iwuoha@gmail.com" ||
      staffCtx?.isSuper === true ||
      staffCtx?.role === "HM" ||
      staffCtx?.role === "HEAD_MASTER";
    if (!isAllowed) {
      return res.status(403).json({
        error: "Only Super Admin or Head of Academy (HM) can send certificate release emails.",
      });
    }
    const body = req.body || {};
    const staffId = String(body.staffId || body.certId || "").trim();
    const staffName = String(body.staffName || "Caregiver").trim();
    const rank = String(body.rank || "Certified Caregiver").trim();
    const branch = inferVacsBranch(body.issuingBranch || "Owerri");

    const resolved = resolveUserContact(staffId);
    const toEmail = String(body.email || resolved.email || "").trim().toLowerCase();
    if (!toEmail) {
      return res.json({ success: false, skipped: true, reason: "No recipient email matched this certificate." });
    }

    const result = await zohoMail.sendTemplateEmail({
      templateId: "certificate_approved",
      senderEmail: "academy@visitingangels.com.ng",
      toEmail,
      toName: staffName,
      eventType: "SUPERADMIN_CERTIFICATE_RELEASED",
      triggeredBy: caller.email,
      variables: {
        full_name: staffName,
        rank,
        staff_id: String(body.certId || staffId),
        branch,
        portal_link: `${getAppOrigin(req)}/verify-certificate?ref=${encodeURIComponent(String(body.certId || ""))}`,
      },
    });
    res.json({ success: true, result });
  });

  app.post("/api/hr/kyc-notification", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller) {
      return res.status(401).json({ error: "Authentication required." });
    }
    const body = req.body || {};
    const toEmail = String(body.email || "").trim().toLowerCase();
    const fullName = String(body.fullName || "VACS Staff").trim();
    const role = String(body.role || "CAREGIVER").trim();
    const rank = String(body.rank || role).trim();
    const branch = inferVacsBranch(body.branch || body.stateLga);
    const staffId = String(body.staffId || body.uid || "").trim();
    const statusNote = String(body.statusNote || "KYC and Guarantor credentials updated.").trim();

    if (!toEmail || !toEmail.includes("@")) {
      return res.json({ success: false, skipped: true, reason: "Missing recipient email." });
    }

    const result = await zohoMail.sendTemplateEmail({
      templateId: "kyc_guarantor_update",
      senderEmail: "hr@visitingangels.com.ng",
      toEmail,
      toName: fullName,
      eventType: "KYC_GUARANTOR_STATUS_UPDATED",
      triggeredBy: caller.email || caller.uid,
      variables: {
        full_name: fullName,
        rank,
        branch,
        staff_id: staffId,
        status_note: statusNote,
        portal_link: `${getAppOrigin(req)}${resolvePortalPathForRole(role, "STAFF")}`,
      },
    });
    res.json({ success: true, result });
  });

  const requireSuperAdminBearer = async (req: any, res: any): Promise<{ uid: string; email: string } | null> => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller || caller.email !== "princewill.iwuoha@gmail.com") {
      res.status(403).json({
        error: "FORBIDDEN_SUPERADMIN_ONLY",
        message: "Email & Broadcast Center is strictly restricted to the signed-in Super Admin.",
      });
      return null;
    }
    return caller;
  };

  // Super Admin ONLY: Read-only environment key readiness checker (NEVER returns values, prefixes, or lengths)
  app.get("/api/superadmin/env-status", async (req, res) => {
    const caller = await requireSuperAdminBearer(req, res);
    if (!caller) return;

    const specs: Array<{
      key: string;
      group: string;
      required: boolean;
      label: string;
      impact: string;
      whereToFix: string;
    }> = [
      {
        key: "ACADEMY_VIDEO_SIGNING_SECRET",
        group: "Academy Video & App",
        required: true,
        label: "Video Link Protection Key",
        impact: "Protects paid Academy lesson videos so only enrolled students can stream them.",
        whereToFix: "AI Studio → Settings → Secrets (add a random 32+ character value), then restart.",
      },
      {
        key: "APP_URL",
        group: "Academy Video & App",
        required: true,
        label: "Website Address",
        impact: "Used for portal links inside emails, receipts, and payment callbacks.",
        whereToFix: "AI Studio → Settings → Secrets (set to your live app URL).",
      },
      {
        key: "ENABLE_DEMO_SEEDS",
        group: "Academy Video & App",
        required: false,
        label: "Demo Seed Switch",
        impact: "Keep off or unset in live production so test accounts are never created.",
        whereToFix: "AI Studio → Settings → Secrets (leave unset for production).",
      },
      {
        key: "ZOHO_CLIENT_ID",
        group: "Email (Zoho Mail)",
        required: true,
        label: "Zoho Client ID",
        impact: "Connects VACS Email & Broadcast Center to your Zoho Mail account.",
        whereToFix: "AI Studio → Settings → Secrets (from Zoho API Console).",
      },
      {
        key: "ZOHO_CLIENT_SECRET",
        group: "Email (Zoho Mail)",
        required: true,
        label: "Zoho Client Secret",
        impact: "Lets the server send official HR, Academy, Billing, and Info emails.",
        whereToFix: "AI Studio → Settings → Secrets (from Zoho API Console).",
      },
      {
        key: "ZOHO_REFRESH_TOKEN",
        group: "Email (Zoho Mail)",
        required: true,
        label: "Zoho Refresh Token",
        impact: "Keeps Zoho email sending connected automatically without re-login.",
        whereToFix: "AI Studio → Settings → Secrets (from Zoho OAuth token generator).",
      },
      {
        key: "ZOHO_ACCOUNT_ID",
        group: "Email (Zoho Mail)",
        required: true,
        label: "Zoho Account ID",
        impact: "Tells Zoho which mailbox sends outgoing VACS messages.",
        whereToFix: "AI Studio → Settings → Secrets (from Zoho Mail Admin / API).",
      },
      {
        key: "ZOHO_REGION",
        group: "Email (Zoho Mail)",
        required: false,
        label: "Zoho Region",
        impact: "Picks the right Zoho data center (for example, com or eu).",
        whereToFix: "AI Studio → Settings → Secrets (defaults to com if not set).",
      },
      {
        key: "HR_NOTIFICATION_EMAIL",
        group: "Email (Zoho Mail)",
        required: false,
        label: "HR Alert Inbox",
        impact: "Receives instant alerts when new staff or caregiver applications arrive.",
        whereToFix: "AI Studio → Settings → Secrets (for example, hr@visitingangels.com.ng).",
      },
      {
        key: "PAYSTACK_SECRET_KEY",
        group: "Payments (Paystack & Flutterwave)",
        required: true,
        label: "Paystack Secret Key",
        impact: "Verifies card/transfer payments and funds Care and Academy wallets.",
        whereToFix: "AI Studio → Settings → Secrets (from Paystack Dashboard → API Keys).",
      },
      {
        key: "VITE_PAYSTACK_PUBLIC_KEY",
        group: "Payments (Paystack & Flutterwave)",
        required: true,
        label: "Paystack Public Key",
        impact: "Opens the Paystack checkout popup for families and students.",
        whereToFix: "AI Studio → Settings → Secrets (from Paystack Dashboard → API Keys).",
      },
      {
        key: "WEBHOOK_SECRET",
        group: "Payments (Paystack & Flutterwave)",
        required: true,
        label: "Payment Webhook Secret",
        impact: "Checks that payment notifications really come from your payment gateway.",
        whereToFix: "AI Studio → Settings → Secrets (matches your gateway webhook setting).",
      },
      {
        key: "PAYSTACK_MAX_TRANSFER_KOBO",
        group: "Payments (Paystack & Flutterwave)",
        required: false,
        label: "Paystack Transfer Limit",
        impact: "Caps single automated payouts in kobo as a safety guardrail.",
        whereToFix: "AI Studio → Settings → Secrets (optional safety limit).",
      },
      {
        key: "FLUTTERWAVE_SECRET_KEY",
        group: "Payments (Paystack & Flutterwave)",
        required: false,
        label: "Flutterwave Secret Key",
        impact: "Only needed if you turn on Flutterwave as a backup payment option.",
        whereToFix: "AI Studio → Settings → Secrets (from Flutterwave Dashboard).",
      },
      {
        key: "FLUTTERWAVE_WEBHOOK_HASH",
        group: "Payments (Paystack & Flutterwave)",
        required: false,
        label: "Flutterwave Webhook Hash",
        impact: "Verifies Flutterwave payment notices when Flutterwave is turned on.",
        whereToFix: "AI Studio → Settings → Secrets (from Flutterwave Webhooks page).",
      },
      {
        key: "FIREBASE_PROJECT_ID",
        group: "Firebase & Cloud Storage",
        required: true,
        label: "Firebase Project ID",
        impact: "Links the server to your live Firebase logins, database, and storage.",
        whereToFix: "AI Studio → Settings → Secrets (or Firebase project config).",
      },
      {
        key: "FIREBASE_STORAGE_BUCKET",
        group: "Firebase & Cloud Storage",
        required: true,
        label: "Firebase Storage Bucket",
        impact: "Stores uploaded files, certificates, and cloud-hosted lesson videos.",
        whereToFix: "AI Studio → Settings → Secrets (from Firebase Console → Storage).",
      },
      {
        key: "VITE_FIREBASE_DATABASE_ID",
        group: "Firebase & Cloud Storage",
        required: true,
        label: "Firestore Database ID",
        impact: "Points the app to the right Firestore database for live records.",
        whereToFix: "AI Studio → Settings → Secrets (matches firebase-applet-config.json).",
      },
      {
        key: "VITE_GOOGLE_MAPS_API_KEY",
        group: "Maps & AI",
        required: false,
        label: "Google Maps Key",
        impact: "Powers live route maps and address pins for caregiver visits.",
        whereToFix: "AI Studio → Settings → Secrets (from Google Cloud Maps Console).",
      },
      {
        key: "GEMINI_API_KEY",
        group: "Maps & AI",
        required: false,
        label: "AI Feature Key",
        impact: "Powers optional smart helper features on the server.",
        whereToFix: "AI Studio → Settings → Secrets (managed automatically in AI Studio).",
      },
    ];

    const items = specs.map((spec) => {
      const configured = Boolean(String(process.env[spec.key] || "").trim());
      return {
        key: spec.key,
        group: spec.group,
        required: spec.required,
        label: spec.label,
        configured,
        impact: spec.impact,
        whereToFix: spec.whereToFix,
      };
    });

    const connected = items.filter((item) => item.configured).length;
    const missing = items.length - connected;
    const requiredMissing = items.filter((item) => item.required && !item.configured).length;

    return res.json({
      checkedAtIso: new Date().toISOString(),
      summary: {
        total: items.length,
        connected,
        missing,
        requiredMissing,
      },
      items,
    });
  });

  // Super Admin ONLY: Store non-sensitive Google Form & Google Sheet IDs/titles (never OAuth tokens)
  app.get("/api/superadmin/workspace-links", async (req, res) => {
    const caller = await requireSuperAdminBearer(req, res);
    if (!caller) return;
    const rows = db
      .prepare("SELECT id, kind, external_id, title, url, created_by, created_at_iso FROM workspace_links ORDER BY created_at_iso DESC")
      .all() as any[];
    return res.json({ links: rows });
  });

  app.post("/api/superadmin/workspace-links", async (req, res) => {
    const caller = await requireSuperAdminBearer(req, res);
    if (!caller) return;
    const kind = String(req.body?.kind || "").toUpperCase();
    const externalId = String(req.body?.externalId || "").trim().replace(/[^a-zA-Z0-9_-]/g, "");
    const title = String(req.body?.title || "").trim().slice(0, 140);
    const rawUrl = String(req.body?.url || "").trim();
    if (kind !== "FORM" && kind !== "SHEET") {
      return res.status(400).json({ error: "Link kind must be FORM or SHEET." });
    }
    if (!externalId || !title) {
      return res.status(400).json({ error: "Valid externalId and title are required." });
    }
    let safeUrl = "";
    if (rawUrl) {
      try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol === "https:" && parsed.hostname.endsWith("google.com")) {
          safeUrl = parsed.toString();
        }
      } catch {
        safeUrl = "";
      }
    }
    const id = `${kind}-${externalId}`;
    const nowIso = new Date().toISOString();
    db.prepare(`
      INSERT OR REPLACE INTO workspace_links (id, kind, external_id, title, url, created_by, created_at_iso)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, kind, externalId, title, safeUrl, caller.email, nowIso);
    const saved = db
      .prepare("SELECT id, kind, external_id, title, url, created_by, created_at_iso FROM workspace_links WHERE id = ?")
      .get(id);
    return res.status(201).json({ success: true, link: saved });
  });

  app.delete("/api/superadmin/workspace-links/:id", async (req, res) => {
    const caller = await requireSuperAdminBearer(req, res);
    if (!caller) return;
    const id = String(req.params.id || "").trim();
    db.prepare("DELETE FROM workspace_links WHERE id = ?").run(id);
    return res.json({ success: true });
  });

  // Public read-only: expose ONLY saved Google Form responder links (never Sheets, IDs, or admin info)
  app.get("/api/public/feedback-forms", (_req, res) => {
    const rows = db
      .prepare("SELECT title, url FROM workspace_links WHERE kind = 'FORM' AND url LIKE 'https://docs.google.com/forms/%' ORDER BY created_at_iso DESC LIMIT 5")
      .all() as Array<{ title: string; url: string }>;
    const forms = rows
      .filter((r) => {
        try {
          const parsed = new URL(r.url);
          return parsed.protocol === "https:" && parsed.hostname === "docs.google.com" && parsed.pathname.startsWith("/forms/");
        } catch {
          return false;
        }
      })
      .map((r) => ({ title: r.title, url: r.url }));
    return res.json({ forms });
  });

  app.get("/api/superadmin/emails/templates", async (req, res) => {
    const caller = await requireSuperAdminBearer(req, res);
    if (!caller) return;
    res.json({
      senders: ZOHO_SENDERS,
      templates: VACS_EMAIL_TEMPLATES,
      configStatus: zohoMail.getZohoConfig(),
    });
  });

  app.get("/api/superadmin/emails/recipients", async (req, res) => {
    const caller = await requireSuperAdminBearer(req, res);
    if (!caller) return;

    const origin = getAppOrigin(req);
    const mapByEmail = new Map<string, any>();

    const normalizeRecipientRank = (rawRole?: string, rawTier?: string, rawUserType?: string): { code: string; label: string } => {
      const rUp = String(rawRole || "").toUpperCase();
      const tUp = String(rawTier || "").toUpperCase().replace(/\s+/g, "_");
      if (rUp === "SUPERADMIN" || rUp === "SUPER_ADMIN") {
        return { code: "SUPERADMIN", label: "Super Admin (Sovereign Gate)" };
      }
      if (rUp === "HM" || rUp === "HEAD_MASTER" || tUp.includes("HEAD_MASTER") || tUp.includes("HEAD MASTER")) {
        return { code: "HM", label: "Academy Head Master (HM)" };
      }
      if (rUp === "ADMIN" || tUp === "COORDINATOR" || tUp.includes("COORDINATOR")) {
        return { code: "COORDINATOR", label: "Branch Coordinator" };
      }
      if (rUp === "RN" || tUp === "RN" || tUp.includes("REGISTERED_NURSE")) {
        return { code: "RN", label: "RN Supervisor" };
      }
      if (rUp === "HR" || tUp === "HR") {
        return { code: "HR", label: "HR & Compliance" };
      }
      if (rUp === "CLIENT") {
        return { code: "CLIENT", label: "Active Client" };
      }
      if (rUp === "ACADEMY_STUDENT" || String(rawUserType || "").toUpperCase() === "PUBLIC") {
        return { code: "ACADEMY_STUDENT", label: "Academy Student" };
      }
      if (tUp.includes("SCA_II") || tUp.includes("SCA II") || tUp === "TIER_4") {
        return { code: "SCA_II", label: "Senior Care Assistant II (SCA II)" };
      }
      if (tUp.includes("SCA_I") || tUp.includes("SCA I") || tUp.includes("SCA") || tUp === "TIER_3") {
        return { code: "SCA_I", label: "Senior Care Assistant I (SCA I)" };
      }
      if (tUp.includes("HCA") || tUp === "TIER_2") {
        return { code: "HCA", label: "Home Care Assistant (HCA)" };
      }
      return { code: "PCA", label: "Personal Care Assistant (PCA)" };
    };

    const upsertRecipient = (entry: any) => {
      const email = String(entry.email || "").trim().toLowerCase();
      if (!email || !email.includes("@")) return;
      const existing = mapByEmail.get(email);
      if (!existing) {
        mapByEmail.set(email, entry);
      } else {
        mapByEmail.set(email, {
          ...existing,
          ...entry,
          fullName: entry.fullName || existing.fullName,
          staffId: entry.staffId || existing.staffId,
        });
      }
    };

    // Ensure Super Admin is always available in directory for testing and executive dispatch
    upsertRecipient({
      id: "superadmin-root",
      uid: "superadmin-root",
      email: "princewill.iwuoha@gmail.com",
      fullName: "Princewill Iwuoha (Super Admin)",
      rankCode: "SUPERADMIN",
      rankLabel: "Super Admin (Sovereign Gate)",
      role: "SUPERADMIN",
      branch: "Global / Central Office",
      staffId: "SUPERADMIN-01",
      portalLink: `${origin}/admin/superadmin`,
      status: "ACTIVE",
      source: "executive",
    });

    // 1. SQLite users
    const userRows = db.prepare("SELECT id, email, role, full_name, address, tier, status FROM users").all() as any[];
    for (const u of userRows) {
      const isSuperEmail = String(u.email || "").toLowerCase().trim() === "princewill.iwuoha@gmail.com";
      const rankInfo = isSuperEmail
        ? { code: "SUPERADMIN", label: "Super Admin (Sovereign Gate)" }
        : normalizeRecipientRank(u.role, u.tier);
      const branch = isSuperEmail ? "Global / Central Office" : inferVacsBranch(u.address);
      const portalPath = isSuperEmail ? "/admin/superadmin" : resolvePortalPathForRole(u.role);
      upsertRecipient({
        id: u.id,
        uid: u.id,
        email: u.email,
        fullName: u.full_name || (isSuperEmail ? "Princewill Iwuoha (Super Admin)" : u.email),
        rankCode: rankInfo.code,
        rankLabel: rankInfo.label,
        role: isSuperEmail ? "SUPERADMIN" : u.role || "CAREGIVER",
        branch,
        staffId: u.id,
        portalLink: `${origin}${portalPath}`,
        status: u.status || "ACTIVE",
        source: "users",
      });
    }

    // 2. Referral profiles (fills in academy students & clients)
    const refRows = db.prepare("SELECT uid, email, role, user_type, full_name, address FROM user_referrals_profile").all() as any[];
    for (const rp of refRows) {
      const isSuperEmail = String(rp.email || "").toLowerCase().trim() === "princewill.iwuoha@gmail.com";
      if (isSuperEmail) continue;
      const rankInfo = normalizeRecipientRank(rp.role, undefined, rp.user_type);
      const branch = inferVacsBranch(rp.address);
      const portalPath = resolvePortalPathForRole(rp.role, rp.user_type);
      upsertRecipient({
        id: rp.uid,
        uid: rp.uid,
        email: rp.email,
        fullName: rp.full_name || rp.email,
        rankCode: rankInfo.code,
        rankLabel: rankInfo.label,
        role: rp.role || "CAREGIVER",
        branch,
        staffId: rp.uid,
        portalLink: `${origin}${portalPath}`,
        status: "ACTIVE",
        source: "referrals",
      });
    }

    // 3. Client enrollment requests with email addresses
    const enrollRows = db.prepare("SELECT id, client_name, contact_name, whatsapp_or_email, branch_id, state_lga, service_tier, status FROM client_enrollments").all() as any[];
    for (const ce of enrollRows) {
      const em = String(ce.whatsapp_or_email || "").trim().toLowerCase();
      if (!em.includes("@")) continue;
      upsertRecipient({
        id: ce.id,
        uid: ce.id,
        email: em,
        fullName: ce.contact_name || ce.client_name || em,
        rankCode: "CLIENT",
        rankLabel: `Client (${ce.service_tier || "Care Plan"})`,
        role: "CLIENT",
        branch: inferVacsBranch(ce.branch_id || ce.state_lga),
        staffId: ce.id,
        portalLink: `${origin}/portal/client`,
        status: ce.status || "ACTIVE",
        source: "client_enrollments",
      });
    }

    // 4. Job applicants
    const appRows = db.prepare("SELECT id, applicant_uid, email, full_name, role, requested_rank, branch_id, state_lga, status FROM applications").all() as any[];
    for (const ap of appRows) {
      const rankInfo = normalizeRecipientRank(ap.role, ap.requested_rank);
      const branch = inferVacsBranch(ap.branch_id || ap.state_lga);
      const portalPath = resolvePortalPathForRole(ap.role);
      upsertRecipient({
        id: ap.applicant_uid || ap.id,
        uid: ap.applicant_uid || ap.id,
        email: ap.email,
        fullName: ap.full_name || ap.email,
        rankCode: rankInfo.code,
        rankLabel: rankInfo.label,
        role: ap.role || "CAREGIVER",
        branch,
        staffId: ap.id,
        portalLink: `${origin}${portalPath}`,
        status: ap.status || "PENDING_REVIEW",
        source: "applications",
      });
    }

    res.json({ recipients: Array.from(mapByEmail.values()) });
  });

  app.post("/api/superadmin/emails/send", async (req, res) => {
    const caller = await requireSuperAdminBearer(req, res);
    if (!caller) return;

    const body = req.body || {};
    const senderEmail = String(body.senderEmail || "info@visitingangels.com.ng").trim().toLowerCase();
    const subject = String(body.subject || "").trim();
    const bodyText = String(body.bodyText || "").trim();
    const templateId = String(body.templateId || "custom").trim();
    const recipients = Array.isArray(body.recipients) ? body.recipients : [];

    if (!subject || !bodyText) {
      return res.status(400).json({ error: "Email subject and message body are required." });
    }
    if (recipients.length === 0) {
      return res.status(400).json({ error: "Select at least one recipient before sending." });
    }
    if (recipients.length > 250) {
      return res.status(400).json({ error: "Maximum 250 recipients per dispatch batch." });
    }

    const origin = getAppOrigin(req);
    const results = [];
    let sent = 0;
    let queued = 0;
    let failed = 0;

    for (const r of recipients) {
      const toEmail = String(r?.email || "").trim().toLowerCase();
      if (!toEmail) continue;
      const fullName = String(r?.fullName || r?.name || toEmail).trim();
      const rank = String(r?.rankLabel || r?.rank || "Team Member").trim();
      const branch = String(r?.branch || "Owerri").trim();
      const staffId = String(r?.staffId || r?.uid || r?.id || "VACS-ID").trim();
      const portalLink = String(r?.portalLink || `${origin}/portals`).trim();

      const resItem = await zohoMail.sendEmail({
        senderEmail,
        toEmail,
        toName: fullName,
        subject,
        bodyText,
        templateId,
        eventType: "SUPERADMIN_MANUAL_DISPATCH",
        triggeredBy: caller.email,
        variables: {
          full_name: fullName,
          rank,
          branch,
          staff_id: staffId,
          portal_link: portalLink,
          status_note: "Sent directly from VACS Super Admin Email Center.",
          amount_ngn: "₦0",
          course_level: "VACS Training Academy",
          exam_outcome: "Update",
        },
      });
      if (resItem.status === "SENT") sent += 1;
      else if (resItem.status === "QUEUED") queued += 1;
      else failed += 1;
      results.push(resItem);
    }

    res.json({
      success: true,
      summary: { total: results.length, sent, queued, failed },
      results,
    });
  });

  app.post("/api/superadmin/emails/test-self", async (req, res) => {
    const caller = await requireSuperAdminBearer(req, res);
    if (!caller) return;

    const senderEmail = normalizeSenderEmail(req.body?.senderEmail || "superadmin@visitingangels.com.ng");
    const subject = String(req.body?.subject || "VACS Super Admin Dispatch Test — System Verification").trim().slice(0, 240);
    const bodyText = String(
      req.body?.bodyText ||
        "Hello Princewill,\n\nThis is an official verification email dispatched through Visiting Angels Caregivers Solutions (VACS).\n\nYour Super Admin Executive Dispatch is working as expected.\n\nWarm regards,\nVACS Executive Office"
    ).trim();

    const origin = getAppOrigin(req);
    const result = await zohoMail.sendEmail({
      senderEmail,
      toEmail: "princewill.iwuoha@gmail.com",
      toName: "Princewill Iwuoha (Super Admin)",
      subject,
      bodyText,
      templateId: "custom",
      eventType: "SUPERADMIN_VERIFICATION_DISPATCH",
      triggeredBy: caller.email,
      variables: {
        full_name: "Princewill Iwuoha",
        rank: "Super Admin",
        branch: "Global / Central Office",
        staff_id: "SUPERADMIN-01",
        portal_link: `${origin}/admin/superadmin`,
        status_note: "Dispatched from VACS Email Center test tool.",
      },
    });

    res.json({
      success: true,
      result,
      summary: zohoMail.getStatusSummary(),
    });
  });

  app.get("/api/superadmin/emails/logs", async (req, res) => {
    const caller = await requireSuperAdminBearer(req, res);
    if (!caller) return;

    const statusFilter = String(req.query?.status || "ALL").trim().toUpperCase();
    const senderGroup = String(req.query?.senderGroup || "ALL").trim().toUpperCase();
    const search = String(req.query?.search || "").trim().toLowerCase();

    const clauses: string[] = [];
    const params: any[] = [];
    if (statusFilter !== "ALL") {
      clauses.push("status = ?");
      params.push(statusFilter);
    }
    if (senderGroup !== "ALL") {
      clauses.push("sender_group = ?");
      params.push(senderGroup);
    }
    if (search) {
      clauses.push("(lower(recipient_email) LIKE ? OR lower(recipient_name) LIKE ? OR lower(subject) LIKE ? OR lower(sender_email) LIKE ? OR lower(event_type) LIKE ?)");
      const like = `%${search}%`;
      params.push(like, like, like, like, like);
    }

    let sql = "SELECT * FROM email_logs";
    if (clauses.length > 0) {
      sql += ` WHERE ${clauses.join(" AND ")}`;
    }
    sql += " ORDER BY timestamp_ms DESC LIMIT 250";

    const logs = db.prepare(sql).all(...params);
    res.json({
      logs,
      summary: zohoMail.getStatusSummary(),
    });
  });

  // =========================================================================
  // MULTI-TENANT GOVERNANCE: ACADEMY CERT RELEASE, CRM, CLIQ, LEGAL, EMERGENCY
  // (resolveVerifiedStaffContext hoisted to RBAC section)
  // =========================================================================

  app.get("/api/academy/certificates/all", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in to view graduate certificates." });
    }
    const role = caller.isSuper ? "SUPERADMIN" : caller.role;
    if (!["SUPERADMIN", "COORDINATOR", "RN", "ADMIN", "HM", "HEAD_MASTER"].includes(role)) {
      return res.status(403).json({ error: "Only Supervisors, Academy Head Master, or Super Admin can view graduate certificates." });
    }
    const rows = db
      .prepare("SELECT * FROM academy_certificates ORDER BY issued_at_iso DESC")
      .all() as any[];
    const certificates = rows.map((row) => {
      let payload: any = {};
      try {
        payload = JSON.parse(row.payload_json || "{}");
      } catch {
        payload = {};
      }
      const idInfo = resolveCertificateUniqueId(String(row.user_id), String(row.user_type));
      const approved = Number(row.super_admin_approved || 0) === 1 || Boolean(payload.superAdminApproved);
      const hmApproved = Boolean(payload.hmApproved);
      return {
        ...payload,
        certId: row.cert_id,
        userId: row.user_id,
        uniqueId: payload.uniqueId || payload.staffId || idInfo.uniqueId,
        staffId: payload.staffId || payload.uniqueId || idInfo.uniqueId,
        idLabel: payload.idLabel || idInfo.idLabel,
        tierId: row.tier_id,
        levelNumber: row.level_number,
        tierCode: row.tier_code,
        learnerName: row.learner_name,
        userType: row.user_type,
        scorePct: row.score_pct,
        issuedAtIso: row.issued_at_iso,
        issuedAtWat: row.issued_at_wat,
        rnApproved: Boolean(payload.rnApproved),
        rnApprovedTitle: payload.rnApprovedTitle || "RN Supervisor",
        coordinatorOrAdminApproved: Boolean(payload.coordinatorOrAdminApproved),
        approvedByTitle: payload.approvedByTitle || "Coordinator",
        hmApproved,
        superAdminApproved: approved,
        superAdminApprovedBy: row.super_admin_approved_by || payload.superAdminApprovedBy || null,
        superAdminApprovedAtIso: row.super_admin_approved_at_iso || payload.superAdminApprovedAtIso || null,
      };
    });
    res.json({ certificates });
  });

  app.post("/api/academy/certificates/sign", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in to sign certificates." });
    }
    const role = caller.isSuper ? "SUPERADMIN" : caller.role;
    const signatureRole = String(req.body?.signatureRole || "").trim().toUpperCase();

    if (signatureRole === "RN" && !["RN", "SUPERADMIN"].includes(role)) {
      return res.status(403).json({ error: "Only RN Supervisor or Super Admin can apply the RN signature." });
    }
    if (signatureRole === "COORDINATOR" && !["COORDINATOR", "ADMIN", "SUPERADMIN"].includes(role)) {
      return res.status(403).json({ error: "Only Coordinator or Super Admin can apply the Coordinator signature." });
    }
    if (!["RN", "COORDINATOR"].includes(signatureRole)) {
      return res.status(400).json({ error: "signatureRole must be RN or COORDINATOR." });
    }

    const certId = String(req.body?.certId || "").trim();
    if (!certId) return res.status(400).json({ error: "certId is required." });

    const row = db.prepare("SELECT * FROM academy_certificates WHERE cert_id = ?").get(certId) as any;
    if (!row) return res.status(404).json({ error: "Certificate not found." });

    let payload: any = {};
    try {
      payload = JSON.parse(row.payload_json || "{}");
    } catch {
      payload = {};
    }

    const nowMs = Date.now();
    const nowWat = formatServerWatDateTime(nowMs);
    const signerName = String(req.body?.signerName || caller?.fullName || caller?.email || signatureRole).trim();
    const signerTitle = String(
      req.body?.signerTitle || (signatureRole === "RN" ? "RN Supervisor" : "Coordinator")
    ).trim();
    const note = String(req.body?.note || "").trim();

    const prevRn = Boolean(payload.rnApproved);
    const prevCoord = Boolean(payload.coordinatorOrAdminApproved);
    if (signatureRole === "RN") {
      payload.rnApproved = true;
      payload.rnApprovedBy = signerName;
      payload.rnApprovedTitle = signerTitle;
      payload.rnApprovedAtWAT = nowWat;
      if (note) payload.rnNote = note;
    } else {
      payload.coordinatorOrAdminApproved = true;
      payload.approvedByRole = role === "SUPERADMIN" ? "SUPERADMIN" : "COORDINATOR";
      payload.approvedByName = signerName;
      payload.approvedByTitle = signerTitle;
      payload.approvedAtWAT = nowWat;
      if (note) payload.coordinatorNote = note;
    }
    payload.fieldCleared = Boolean(payload.rnApproved && payload.coordinatorOrAdminApproved);

    db.prepare("UPDATE academy_certificates SET payload_json = ? WHERE cert_id = ?").run(
      JSON.stringify(payload),
      certId
    );
    recordServerAuditLog({
      actor: caller,
      action: `CERTIFICATE_SIGNED_${signatureRole}`,
      targetId: certId,
      details: `Certificate ${certId} (${row.learner_name}) signed by ${signerName} (${signatureRole}) — BEFORE: [rn=${prevRn}, coordinator=${prevCoord}] → AFTER: [rn=${Boolean(payload.rnApproved)}, coordinator=${Boolean(payload.coordinatorOrAdminApproved)}]${note ? `; note: ${note}` : ""}`,
      branchId: "global",
    });
    return res.json({ success: true, certId, certificate: payload });
  });

  app.post("/api/academy/certificates/recommend", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in to recommend certificates." });
    }
    const role = caller.isSuper ? "SUPERADMIN" : caller.role;
    if (!["SUPERADMIN", "HM", "HEAD_MASTER", "RN"].includes(role)) {
      return res.status(403).json({ error: "Only Head Master, RN Supervisor, or Super Admin can recommend certificates." });
    }
    const certId = String(req.body?.certId || "").trim();
    const recommendedBy = String(req.body?.recommendedBy || caller?.email || "Academy Head Master").trim();
    if (!certId) {
      return res.status(400).json({ error: "certId is required." });
    }
    const row = db
      .prepare("SELECT * FROM academy_certificates WHERE cert_id = ?")
      .get(certId) as any;
    if (!row) {
      return res.status(404).json({ error: "Academy certificate record not found." });
    }
    let payload: any = {};
    try {
      payload = JSON.parse(row.payload_json || "{}");
    } catch {
      payload = {};
    }
    const prevRec = Boolean(payload.hmRecommended);
    payload.hmRecommended = true;
    payload.hmRecommendedBy = recommendedBy;
    payload.hmRecommendedAtIso = new Date().toISOString();
    db.prepare("UPDATE academy_certificates SET payload_json = ? WHERE cert_id = ?").run(
      JSON.stringify(payload),
      certId
    );
    recordServerAuditLog({
      actor: caller,
      action: "CERTIFICATE_RECOMMENDED",
      targetId: certId,
      details: `Certificate ${certId} (${row.learner_name}) — BEFORE: [recommended=${prevRec}] → AFTER: [recommended=true]`,
      branchId: "global",
    });
    return res.json({ success: true, certId, hmRecommended: true });
  });

  app.post("/api/academy/certificates/approve-download", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in to approve certificate downloads." });
    }
    const role = caller.isSuper ? "SUPERADMIN" : caller.role;
    const isHm = role === "HM" || role === "HEAD_MASTER";
    const isSuper = role === "SUPERADMIN";
    if (!isHm && !isSuper) {
      return res.status(403).json({ error: "Only Head of Academy (HM) or Super Admin can approve certificate download." });
    }

    const certId = String(req.body?.certId || "").trim();
    const approverName = String(
      req.body?.approverName || caller?.fullName || caller?.email || (isHm ? "Head of Academy (HM)" : "Super Admin")
    ).trim();
    if (!certId) {
      return res.status(400).json({ error: "certId is required." });
    }

    const row = db
      .prepare("SELECT * FROM academy_certificates WHERE cert_id = ?")
      .get(certId) as any;
    if (!row) {
      return res.status(404).json({ error: "Academy certificate record not found." });
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nowWat = formatServerWatDateTime(nowMs);
    let payload: any = {};
    try {
      payload = JSON.parse(row.payload_json || "{}");
    } catch {
      payload = {};
    }

    // Require BOTH Coordinator and RN Supervisor signatures before download unlock
    if (!payload.rnApproved || !payload.coordinatorOrAdminApproved) {
      return res.status(400).json({
        error: "Both Coordinator and RN Supervisor signatures are required before approving download.",
      });
    }

    const prevDownloadApproved = Number(row.super_admin_approved || 0) === 1;
    const idInfo = resolveCertificateUniqueId(String(row.user_id), String(row.user_type));
    payload.uniqueId = payload.uniqueId || idInfo.uniqueId;
    payload.staffId = payload.staffId || idInfo.uniqueId;
    payload.idLabel = payload.idLabel || idInfo.idLabel;
    payload.fieldCleared = true;
    payload.downloadApprovedByRole = isHm ? "HM" : "SUPERADMIN";
    if (isHm) {
      payload.hmApproved = true;
      payload.hmApprovedBy = approverName;
      payload.hmApprovedAtWAT = nowWat;
    } else {
      payload.superAdminApproved = true;
      payload.superAdminApprovedBy = approverName;
      payload.superAdminApprovedAtIso = nowIso;
      payload.superAdminApprovedAtWAT = nowWat;
    }

    db.prepare(`
      UPDATE academy_certificates
      SET super_admin_approved = 1,
          super_admin_approved_by = ?,
          super_admin_approved_at_iso = ?,
          payload_json = ?
      WHERE cert_id = ?
    `).run(approverName, nowIso, JSON.stringify(payload), certId);

    recordServerAuditLog({
      actor: caller,
      action: isHm ? "CERTIFICATE_APPROVED_BY_HM" : "CERTIFICATE_APPROVED_BY_SUPERADMIN",
      targetId: certId,
      details: `Certificate ${certId} (${row.learner_name}, ID=${payload.uniqueId}) — BEFORE: [downloadApproved=${prevDownloadApproved}] → AFTER: [downloadApproved=true, approvedBy=${approverName} (${isHm ? "HM" : "SUPERADMIN"})]`,
      branchId: "global",
    });

    const certRecord = getOrCreateCertRecord(String(row.user_id));
    if (certRecord.certificates && certRecord.certificates[row.tier_id as AcademyTierId]) {
      certRecord.certificates[row.tier_id as AcademyTierId] = {
        ...certRecord.certificates[row.tier_id as AcademyTierId],
        ...payload,
      };
      saveCertRecord(certRecord);
    }

    try {
      await adminDb.collection("user_certifications").doc(String(row.user_id)).set(
        {
          certificates: certRecord.certificates || {},
          updatedAtIso: nowIso,
        },
        { merge: true }
      );
    } catch {
      // ignore if offline
    }

    const resolved = resolveUserContact(String(row.user_id));
    if (resolved.email) {
      void zohoMail.sendTemplateEmail({
        templateId: "certificate_approved",
        senderEmail: "academy@visitingangels.com.ng",
        toEmail: resolved.email,
        toName: row.learner_name || resolved.fullName,
        eventType: isHm ? "HM_CERTIFICATE_RELEASED" : "SUPERADMIN_CERTIFICATE_RELEASED",
        triggeredBy: caller?.email || approverName,
        variables: {
          full_name: row.learner_name || resolved.fullName,
          rank: payload.title || row.tier_code,
          staff_id: payload.uniqueId || certId,
          branch: "Owerri",
          portal_link: `${getAppOrigin(req)}/verify-certificate?ref=${encodeURIComponent(certId)}`,
        },
      });
    }

    res.json({ success: true, certificate: payload });
  });

  // =========================================================================
  // OFFICIAL VACS STAFF & STUDENT IDENTITY CARDS (CR80 + LIVE QR VERIFY)
  // =========================================================================
  app.get("/api/id-cards", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in to view ID cards." });
    }
    const role = caller.isSuper ? "SUPERADMIN" : caller.role;
    const ownerOnly = String(req.query.ownerOnly || "") === "1";
    const cardTypeFilter = String(req.query.cardType || "").trim().toUpperCase();
    const q = String(req.query.q || "").trim().toLowerCase();

    const isAdmin = ["SUPERADMIN", "ADMIN", "COORDINATOR", "RN", "HR", "HM", "HEAD_MASTER"].includes(role);
    let rows = db.prepare("SELECT * FROM identity_cards ORDER BY updated_at_iso DESC").all() as any[];

    if (ownerOnly || !isAdmin) {
      const uid = String(caller.uid || "").trim();
      const email = String(caller.email || "").trim().toLowerCase();
      rows = rows.filter(
        (r) =>
          (uid && String(r.owner_uid || "") === uid) ||
          (email && String(r.email || "").toLowerCase() === email)
      );
    } else if (role === "HM" || role === "HEAD_MASTER") {
      if (cardTypeFilter === "STAFF") {
        rows = [];
      } else {
        rows = rows.filter((r) => r.card_type === "STUDENT");
      }
    } else if (cardTypeFilter === "STAFF" || cardTypeFilter === "STUDENT") {
      rows = rows.filter((r) => r.card_type === cardTypeFilter);
    }

    if (q) {
      rows = rows.filter(
        (r) =>
          String(r.full_name || "").toLowerCase().includes(q) ||
          String(r.unique_id || "").toLowerCase().includes(q) ||
          String(r.email || "").toLowerCase().includes(q) ||
          String(r.designation || "").toLowerCase().includes(q)
      );
    }

    res.json({ cards: rows.map(mapIdentityCardRow) });
  });

  app.post("/api/id-cards/issue", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in to issue ID cards." });
    }
    const role = caller.isSuper ? "SUPERADMIN" : caller.role;
    const body = req.body || {};
    const cardType: "STAFF" | "STUDENT" =
      String(body.cardType || "STAFF").trim().toUpperCase() === "STUDENT" ? "STUDENT" : "STAFF";

    // Strict RBAC: Only HR/Super Admin issue Staff cards; only HM/Super Admin issue Student cards
    if (cardType === "STAFF" && !["SUPERADMIN", "HR"].includes(role)) {
      return res.status(403).json({ error: "Only HR or Super Admin can issue Staff ID cards." });
    }
    if (cardType === "STUDENT" && !["SUPERADMIN", "HM", "HEAD_MASTER"].includes(role)) {
      return res.status(403).json({ error: "Only Head of Academy (HM) or Super Admin can issue Student ID cards." });
    }

    const fullName = String(body.fullName || "").trim();
    if (!fullName) {
      return res.status(400).json({ error: "Full legal name is required." });
    }

    const result = issueOrGetPermanentIdCard({
      cardType,
      ownerUid: body.ownerUid,
      email: body.email,
      fullName,
      photoUrl: body.photoUrl,
      designation:
        body.designation ||
        (cardType === "STUDENT" ? `${body.programme || "HCA"} Training Student` : "HCA"),
      department: body.department,
      programme: body.programme,
      stateOfAssignment: body.stateOfAssignment,
      joiningDate: body.joiningDate,
      trainingStartDate: body.trainingStartDate,
      status: body.status,
      actorUid: caller.uid,
      actorName: caller.fullName || caller.email || role,
      actorRole: role,
    });

    recordServerAuditLog({
      actor: caller,
      action: result.created ? `ID_CARD_ISSUED_${cardType}` : `ID_CARD_RETRIEVED_${cardType}`,
      targetId: result.card.cardId,
      details: `${result.created ? "Issued new" : "Retrieved existing"} ${cardType} ID ${result.card.uniqueId} for ${fullName} (status=${result.card.status})`,
      branchId: "global",
    });

    res.json({ success: true, card: result.card, created: result.created });
  });

  app.post("/api/id-cards/:cardId/action", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in to manage ID cards." });
    }
    const role = caller.isSuper ? "SUPERADMIN" : caller.role;
    const cardId = String(req.params.cardId || "").trim();
    const action = String(req.body?.action || "").trim().toUpperCase();
    const reason = String(req.body?.reason || "").trim();

    const row = db.prepare("SELECT * FROM identity_cards WHERE card_id = ?").get(cardId) as any;
    if (!row) return res.status(404).json({ error: "ID card not found." });

    const canManageStaff = ["SUPERADMIN", "HR"].includes(role);
    const canManageStudent = ["SUPERADMIN", "HM", "HEAD_MASTER"].includes(role);
    if (row.card_type === "STAFF" && !canManageStaff) {
      return res.status(403).json({ error: "Only HR or Super Admin can update Staff ID cards." });
    }
    if (row.card_type === "STUDENT" && !canManageStudent) {
      return res.status(403).json({ error: "Only Head of Academy (HM) or Super Admin can update Student ID cards." });
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nowWat = formatServerWatDateTime(nowMs);
    const actorUid = caller?.uid || role;
    const actorName = caller?.fullName || req.body?.actorName || role;

    const statusMap: Record<string, string> = {
      ACTIVATE: "ACTIVE",
      RESTORE: "ACTIVE",
      SET_ON_LEAVE: "ON_LEAVE",
      SET_IN_PROGRESS: "IN_PROGRESS",
      SUSPEND: "SUSPENDED",
      REVOKE: "REVOKED",
    };

    const prevStatus = String(row.status);
    let nextStatus = prevStatus;
    let nextVersion = Number(row.version || 1);
    let nextPhotoUrl = row.photo_url;

    if (action === "REPLACE_DAMAGED") {
      nextVersion += 1;
      if (req.body?.photoUrl) nextPhotoUrl = String(req.body.photoUrl);
    } else if (action === "UPDATE_PHOTO" && req.body?.photoUrl) {
      nextPhotoUrl = String(req.body.photoUrl);
    } else if (statusMap[action]) {
      nextStatus = statusMap[action];
    } else if (action !== "REPRINT") {
      return res.status(400).json({ error: "Unsupported ID card action." });
    }

    db.transaction(() => {
      db.prepare(`
        UPDATE identity_cards
        SET status = ?, version = ?, photo_url = ?, updated_at_iso = ?, updated_at_wat = ?
        WHERE card_id = ?
      `).run(nextStatus, nextVersion, nextPhotoUrl, nowIso, nowWat, cardId);

      db.prepare(`
        INSERT INTO identity_card_history (
          id, card_id, unique_id, action, reason, actor_uid, actor_name, actor_role,
          previous_status, new_status, occurred_at_iso, occurred_at_wat
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `IDH-${crypto.randomBytes(6).toString("hex").toUpperCase()}`,
        cardId,
        row.unique_id,
        action,
        reason || `Action: ${action}`,
        actorUid,
        actorName,
        role,
        prevStatus,
        nextStatus,
        nowIso,
        nowWat
      );
    })();

    const updated = db.prepare("SELECT * FROM identity_cards WHERE card_id = ?").get(cardId);
    recordServerAuditLog({
      actor: caller,
      action: `ID_CARD_${action}`,
      targetId: cardId,
      details: `${row.card_type} ID ${row.unique_id} (${row.full_name}) — BEFORE: [status=${prevStatus}, version=${Number(row.version || 1)}] → AFTER: [status=${nextStatus}, version=${nextVersion}]${reason ? `; reason: ${reason}` : ""}`,
      branchId: "global",
    });
    res.json({ success: true, card: mapIdentityCardRow(updated) });
  });

  app.get("/api/id-cards/:cardId/history", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in to view ID card history." });
    }
    const role = caller.isSuper ? "SUPERADMIN" : caller.role;
    if (!["SUPERADMIN", "HR", "HM", "HEAD_MASTER", "COORDINATOR", "RN"].includes(role)) {
      return res.status(403).json({ error: "Not authorized to view card history." });
    }
    const cardId = String(req.params.cardId || "").trim();
    const rows = db
      .prepare("SELECT * FROM identity_card_history WHERE card_id = ? ORDER BY occurred_at_iso DESC")
      .all(cardId) as any[];
    res.json({
      history: rows.map((h) => ({
        id: h.id,
        cardId: h.card_id,
        uniqueId: h.unique_id,
        action: h.action,
        reason: h.reason || "",
        actorName: h.actor_name || "",
        actorRole: h.actor_role || "",
        previousStatus: h.previous_status || "",
        newStatus: h.new_status || "",
        occurredAtWat: h.occurred_at_wat,
      })),
    });
  });

  // PUBLIC LIVE QR VERIFICATION — returns ONLY approved public fields!
  app.get("/api/id-cards/verify/:tokenOrId", (req, res) => {
    const q = String(req.params.tokenOrId || "").trim();
    if (!q) {
      return res.status(400).json({ valid: false, verificationStatus: "Invalid ID" });
    }
    const row = db
      .prepare(`
        SELECT card_type, unique_id, full_name, photo_url, designation, department,
               programme, state_of_assignment, joining_date, training_start_date,
               status, updated_at_wat
        FROM identity_cards
        WHERE verification_token = ? OR UPPER(unique_id) = UPPER(?)
        LIMIT 1
      `)
      .get(q, q) as any;

    if (!row) {
      return res.status(404).json({
        valid: false,
        verificationStatus: "Invalid ID",
        message: "This ID number was not found in the official VACS records.",
      });
    }

    const verificationStatus = mapVerificationStatusLabel(row.status, row.card_type);
    res.json({
      valid: !["SUSPENDED", "REVOKED"].includes(String(row.status || "").toUpperCase()),
      verificationStatus,
      card: {
        cardType: row.card_type,
        uniqueId: row.unique_id,
        fullName: row.full_name,
        photoUrl: row.photo_url || "",
        designation: row.designation,
        department: row.department || "",
        programme: row.programme || "",
        stateOfAssignment: row.state_of_assignment || "",
        joiningDate: row.joining_date,
        trainingStartDate: row.training_start_date || "",
        status: row.status,
        verificationStatus,
        updatedAtWat: row.updated_at_wat || "",
      },
    });
  });

  // =========================================================================
  // E-ACADEMY EXISTING STAFF / USER DETECTION
  // =========================================================================
  app.post("/api/academy/detect-user", (req, res) => {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const staffId = String(req.body?.staffId || "").trim().toUpperCase();
    const uid = String(req.body?.uid || "").trim();

    if (!email && !staffId && !uid) {
      return res.json({ found: false, isExistingStaff: false });
    }

    const staffRoles = new Set(["ADMIN", "COORDINATOR", "RN", "HR", "HM", "HEAD_MASTER", "CAREGIVER", "SUPERADMIN", "STAFF"]);

    const idCard = db
      .prepare(`
        SELECT * FROM identity_cards
        WHERE (? != '' AND UPPER(unique_id) = ?)
           OR (? != '' AND lower(email) = ?)
           OR (? != '' AND owner_uid = ?)
        ORDER BY CASE WHEN card_type = 'STAFF' THEN 0 ELSE 1 END, version DESC
        LIMIT 1
      `)
      .get(staffId, staffId, email, email, uid, uid) as any;

    const sqlUser = db
      .prepare(`
        SELECT id, email, role, full_name, tier, staff_id, branch_id
        FROM users
        WHERE (? != '' AND UPPER(staff_id) = ?)
           OR (? != '' AND lower(email) = ?)
           OR (? != '' AND id = ?)
        LIMIT 1
      `)
      .get(staffId, staffId, email, email, uid, uid) as any;

    const appRow = email
      ? (db.prepare("SELECT * FROM applications WHERE lower(email) = ? ORDER BY created_at_iso DESC LIMIT 1").get(email) as any)
      : null;

    const userRole = String(sqlUser?.role || "").toUpperCase();
    const isStaffByCard = idCard?.card_type === "STAFF";
    const isStaffByUser = Boolean(sqlUser && staffRoles.has(userRole));
    const isStaffByApp = Boolean(appRow && String(appRow.status || "").toUpperCase() === "APPROVED");

    if (isStaffByCard || isStaffByUser || isStaffByApp) {
      const resolvedUid = String(sqlUser?.id || idCard?.owner_uid || appRow?.applicant_uid || uid || "");
      const resolvedStaffId = String(idCard?.unique_id || sqlUser?.staff_id || staffId || "");
      const resolvedName = String(sqlUser?.full_name || idCard?.full_name || appRow?.full_name || "");
      const resolvedEmail = String(sqlUser?.email || idCard?.email || appRow?.email || email || "");
      const resolvedRank = String(sqlUser?.tier || idCard?.designation || appRow?.requested_rank || "HCA");
      const resolvedRole = String(userRole || (isStaffByCard ? "CAREGIVER" : appRow?.role || "CAREGIVER"));

      return res.json({
        found: true,
        isExistingStaff: true,
        userType: "STAFF",
        feeWaived: true,
        uid: resolvedUid,
        staffId: resolvedStaffId,
        email: resolvedEmail,
        fullName: resolvedName,
        role: resolvedRole,
        rank: resolvedRank,
        branchId: sqlUser?.branch_id || "owerri",
        source: isStaffByCard ? "identity_cards" : isStaffByUser ? "users" : "applications",
        message: "We found your VACS staff record! Your Academy training stays free — please sign in with your staff account.",
      });
    }

    if (idCard?.card_type === "STUDENT" || sqlUser) {
      return res.json({
        found: true,
        isExistingStaff: false,
        userType: "PUBLIC",
        feeWaived: false,
        uid: String(sqlUser?.id || idCard?.owner_uid || uid || ""),
        staffId: String(idCard?.unique_id || sqlUser?.staff_id || ""),
        email: String(sqlUser?.email || idCard?.email || email || ""),
        fullName: String(sqlUser?.full_name || idCard?.full_name || ""),
        role: "ACADEMY_STUDENT",
        rank: String(idCard?.programme || "PCA"),
        source: idCard ? "identity_cards" : "users",
        message: "We found your existing Academy student account. Please sign in to continue.",
      });
    }

    return res.json({ found: false, isExistingStaff: false });
  });

  // =========================================================================
  // FIELD STAFF ROUTE MAP & TRIP PINGS (SQLite persistent + Admin Live View)
  // =========================================================================
  const mapTripPingRow = (r: any) => ({
    pingId: r.ping_id,
    staffUid: r.staff_uid,
    staffId: r.staff_id || "",
    staffName: r.staff_name,
    shiftId: r.shift_id || "",
    clientId: r.client_id || "",
    clientName: r.client_name || "",
    originLat: r.origin_lat,
    originLng: r.origin_lng,
    originLabel: r.origin_label || "",
    destLat: r.dest_lat,
    destLng: r.dest_lng,
    destLabel: r.dest_label || "",
    currentLat: r.current_lat,
    currentLng: r.current_lng,
    distanceMeters: r.distance_meters,
    accuracyMeters: r.accuracy_meters,
    travelMode: r.travel_mode || "DRIVING",
    status: r.status,
    note: r.note || "",
    createdAtIso: r.created_at_iso,
    createdAtWat: r.created_at_wat,
    updatedAtIso: r.updated_at_iso,
    updatedAtWat: r.updated_at_wat,
  });

  app.get("/api/trip-pings", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in to view field trip pings." });
    }
    const role = caller.isSuper ? "SUPERADMIN" : caller.role;
    const isAdmin = ["SUPERADMIN", "ADMIN", "COORDINATOR", "RN"].includes(role);
    const staffUidFilter = String(req.query.staffUid || "").trim();

    let rows = db.prepare("SELECT * FROM trip_pings ORDER BY updated_at_iso DESC LIMIT 100").all() as any[];
    if (!isAdmin) {
      rows = rows.filter((r) => String(r.staff_uid) === String(caller.uid));
    } else if (staffUidFilter) {
      rows = rows.filter((r) => String(r.staff_uid) === staffUidFilter);
    }

    res.json({ pings: rows.map(mapTripPingRow) });
  });

  app.post("/api/trip-pings", async (req, res) => {
    const body = req.body || {};
    const caller = await resolveVerifiedStaffContext(req);
    const staffUid = String(caller?.uid || body.staffUid || "").trim();
    const staffName = String(body.staffName || caller?.fullName || "Field Staff").trim();
    if (!staffUid) {
      return res.status(400).json({ error: "Staff ID is required to start a trip ping." });
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nowWat = formatServerWatDateTime(nowMs);
    const pingId = `PING-${Date.now()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

    const safeNum = (v: any) => (Number.isFinite(Number(v)) ? Number(v) : null);

    db.prepare(`
      INSERT INTO trip_pings (
        ping_id, staff_uid, staff_id, staff_name, shift_id, client_id, client_name,
        origin_lat, origin_lng, origin_label, dest_lat, dest_lng, dest_label,
        current_lat, current_lng, distance_meters, accuracy_meters, travel_mode,
        status, note, created_at_iso, created_at_wat, updated_at_iso, updated_at_wat
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      pingId,
      staffUid,
      body.staffId || null,
      staffName,
      body.shiftId || null,
      body.clientId || null,
      body.clientName || null,
      safeNum(body.originLat),
      safeNum(body.originLng),
      body.originLabel || null,
      safeNum(body.destLat),
      safeNum(body.destLng),
      body.destLabel || null,
      safeNum(body.currentLat ?? body.originLat),
      safeNum(body.currentLng ?? body.originLng),
      safeNum(body.distanceMeters),
      safeNum(body.accuracyMeters),
      String(body.travelMode || "DRIVING").toUpperCase(),
      String(body.status || "ACTIVE").toUpperCase(),
      body.note || null,
      nowIso,
      nowWat,
      nowIso,
      nowWat
    );

    const saved = db.prepare("SELECT * FROM trip_pings WHERE ping_id = ?").get(pingId);
    res.json({ success: true, ping: mapTripPingRow(saved) });
  });

  app.patch("/api/trip-pings/:pingId", async (req, res) => {
    const pingId = String(req.params.pingId || "").trim();
    const existing = db.prepare("SELECT * FROM trip_pings WHERE ping_id = ?").get(pingId) as any;
    if (!existing) return res.status(404).json({ error: "Trip ping not found." });

    const body = req.body || {};
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nowWat = formatServerWatDateTime(nowMs);
    const safeNum = (v: any, fallback: any) =>
      v === undefined ? fallback : Number.isFinite(Number(v)) ? Number(v) : fallback;

    db.prepare(`
      UPDATE trip_pings
      SET current_lat = ?, current_lng = ?, distance_meters = ?, accuracy_meters = ?,
          status = ?, note = ?, updated_at_iso = ?, updated_at_wat = ?
      WHERE ping_id = ?
    `).run(
      safeNum(body.currentLat, existing.current_lat),
      safeNum(body.currentLng, existing.current_lng),
      safeNum(body.distanceMeters, existing.distance_meters),
      safeNum(body.accuracyMeters, existing.accuracy_meters),
      String(body.status || existing.status).toUpperCase(),
      body.note !== undefined ? String(body.note) : existing.note,
      nowIso,
      nowWat,
      pingId
    );

    const updated = db.prepare("SELECT * FROM trip_pings WHERE ping_id = ?").get(pingId);
    res.json({ success: true, ping: mapTripPingRow(updated) });
  });

  // Sales & Marketing: CRM Leads & Outreach
  const mapCrmLeadRow = (row: any) => {
    let outreachHistory: any[] = [];
    try {
      outreachHistory = JSON.parse(row.outreach_history_json || "[]");
    } catch {
      outreachHistory = [];
    }
    return {
      id: row.id,
      fullName: row.full_name,
      email: row.email || "",
      phone: row.phone || "",
      source: row.source || "Website Care Request",
      stage: row.stage || "NEW_LEAD",
      branchId: row.branch_id || "owerri",
      stateLga: row.state_lga || "",
      serviceInterest: row.service_interest || "",
      estimatedMonthlyNgn: Number(row.estimated_monthly_ngn || 0),
      assignedToName: row.assigned_to_name || "",
      assignedToRole: row.assigned_to_role || "",
      notes: row.notes || "",
      nextFollowUpIso: row.next_follow_up_iso || "",
      leadType: (row.lead_type || "CLIENT") as "CLIENT" | "CREATOR_OUTREACH",
      batchLabel: row.batch_label || "",
      batchOrder: Number(row.batch_order || 0),
      contentFit: row.content_fit || "",
      campaignFit: row.campaign_fit || "",
      profileUrl: row.profile_url || "",
      profileLinkLabel: row.profile_link_label || "",
      isDiscoveryLink: Boolean(row.is_discovery_link),
      contactStatus: row.contact_status || "",
      outreachStatus: row.outreach_status || "Not contacted",
      fixedFeeQuoteNgn: Number(row.fixed_fee_quote_ngn || 0),
      isExcluded: Boolean(row.is_excluded),
      exclusionReason: row.exclusion_reason || "",
      verificationChecks: (() => {
        try {
          const parsed = JSON.parse(row.verification_checks_json || "{}");
          return parsed && typeof parsed === "object" ? parsed : {};
        } catch {
          return {};
        }
      })(),
      outreachHistory,
      createdAtIso: row.created_at_iso,
      updatedAtIso: row.updated_at_iso,
    };
  };

  app.get("/api/crm/leads", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller || (!caller.isSuper && caller.role !== "COORDINATOR" && caller.role !== "HR")) {
      return res.status(403).json({ error: "CRM access is restricted to authenticated Super Admin, HR, and State Coordinators." });
    }
    const leadTypeFilter = String(req.query?.leadType || "").trim().toUpperCase();
    const branchFilter = String(req.query?.branchId || "").trim().toLowerCase();
    const isGlobalViewer = caller.isSuper || caller.role === "HR";

    if (leadTypeFilter === "CREATOR_OUTREACH" && !isGlobalViewer) {
      return res.status(403).json({ error: "Creator outreach register is managed by Super Admin and HR." });
    }

    let rows: any[] = [];
    if (leadTypeFilter === "CREATOR_OUTREACH") {
      rows = db
        .prepare("SELECT * FROM crm_leads WHERE lead_type = 'CREATOR_OUTREACH' ORDER BY is_excluded ASC, batch_label ASC, batch_order ASC, full_name ASC")
        .all() as any[];
    } else if (leadTypeFilter === "CLIENT") {
      rows = !isGlobalViewer
        ? (db.prepare("SELECT * FROM crm_leads WHERE coalesce(lead_type, 'CLIENT') = 'CLIENT' AND lower(branch_id) = ? ORDER BY updated_at_iso DESC").all(caller.branchId) as any[])
        : branchFilter && branchFilter !== "global"
          ? (db.prepare("SELECT * FROM crm_leads WHERE coalesce(lead_type, 'CLIENT') = 'CLIENT' AND lower(branch_id) = ? ORDER BY updated_at_iso DESC").all(branchFilter) as any[])
          : (db.prepare("SELECT * FROM crm_leads WHERE coalesce(lead_type, 'CLIENT') = 'CLIENT' ORDER BY updated_at_iso DESC").all() as any[]);
    } else {
      rows = !isGlobalViewer
        ? (db.prepare("SELECT * FROM crm_leads WHERE coalesce(lead_type, 'CLIENT') = 'CLIENT' AND lower(branch_id) = ? ORDER BY updated_at_iso DESC").all(caller.branchId) as any[])
        : branchFilter && branchFilter !== "global"
          ? (db.prepare("SELECT * FROM crm_leads WHERE lower(branch_id) = ? ORDER BY updated_at_iso DESC").all(branchFilter) as any[])
          : (db.prepare("SELECT * FROM crm_leads ORDER BY updated_at_iso DESC").all() as any[]);
    }
    res.json({ leads: rows.map(mapCrmLeadRow) });
  });

  app.post("/api/crm/leads", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller || (!caller.isSuper && caller.role !== "COORDINATOR" && caller.role !== "HR")) {
      return res.status(403).json({ error: "CRM access is restricted to authenticated Super Admin, HR, and State Coordinators." });
    }
    const role = caller.role;
    const body = req.body || {};
    const leadType = String(body.leadType || "CLIENT").toUpperCase() === "CREATOR_OUTREACH"
      ? "CREATOR_OUTREACH"
      : "CLIENT";
    if (leadType === "CREATOR_OUTREACH" && !caller.isSuper && caller.role !== "HR") {
      return res.status(403).json({ error: "Only Super Admin and HR can add creator outreach prospects." });
    }
    const targetBranch = caller.isSuper || caller.role === "HR"
      ? String(body.branchId || (leadType === "CREATOR_OUTREACH" ? "global" : "owerri")).trim().toLowerCase()
      : caller.branchId;
    const fullName = String(body.fullName || "").trim();
    if (!fullName) {
      return res.status(400).json({ error: "Lead fullName is required." });
    }
    const nowIso = new Date().toISOString();
    const id = String(
      body.id || `${leadType === "CREATOR_OUTREACH" ? "CRM-CR" : "CRM"}-${Date.now()}-${Math.floor(Math.random() * 1000)}`
    ).replace(/[^a-zA-Z0-9_\-]/g, "");
    const safeOutreachStatus = CREATOR_OUTREACH_STATUSES.includes(body.outreachStatus)
      ? body.outreachStatus
      : "Not contacted";
    const preserveIfExists = Boolean(body.preserveIfExists);
    const insertSql = preserveIfExists
      ? `
      INSERT OR IGNORE INTO crm_leads (
        id, full_name, email, phone, source, stage, branch_id, state_lga, service_interest,
        estimated_monthly_ngn, assigned_to_name, assigned_to_role, notes, next_follow_up_iso,
        outreach_history_json, lead_type, batch_label, batch_order, content_fit, campaign_fit,
        profile_url, profile_link_label, is_discovery_link, contact_status, outreach_status,
        fixed_fee_quote_ngn, is_excluded, exclusion_reason, verification_checks_json,
        created_at_iso, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
      : `
      INSERT OR REPLACE INTO crm_leads (
        id, full_name, email, phone, source, stage, branch_id, state_lga, service_interest,
        estimated_monthly_ngn, assigned_to_name, assigned_to_role, notes, next_follow_up_iso,
        outreach_history_json, lead_type, batch_label, batch_order, content_fit, campaign_fit,
        profile_url, profile_link_label, is_discovery_link, contact_status, outreach_status,
        fixed_fee_quote_ngn, is_excluded, exclusion_reason, verification_checks_json,
        created_at_iso, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    const runInfo = db.prepare(insertSql).run(
      id,
      fullName,
      String(body.email || "").trim().toLowerCase(),
      String(body.phone || "").trim(),
      String(body.source || (leadType === "CREATOR_OUTREACH" ? "Creator Outreach Register" : "Website Care Request")).trim(),
      String(body.stage || "NEW_LEAD").trim().toUpperCase(),
      targetBranch,
      String(body.stateLga || (leadType === "CREATOR_OUTREACH" ? "Nigeria" : `${caller.assignedState}: Central`)).trim(),
      String(body.serviceInterest || (leadType === "CREATOR_OUTREACH" ? "Both campaigns" : "Tier 2 Care")).trim(),
      Math.max(0, Math.round(Number(body.estimatedMonthlyNgn || 0))),
      String(body.assignedToName || caller.fullName || caller.email || "State Coordinator").trim(),
      String(body.assignedToRole || role).trim(),
      String(body.notes || "").trim(),
      String(body.nextFollowUpIso || "").trim(),
      JSON.stringify(Array.isArray(body.outreachHistory) ? body.outreachHistory : []),
      leadType,
      String(body.batchLabel || "").trim(),
      Math.max(0, Math.floor(Number(body.batchOrder || 0))),
      String(body.contentFit || "").trim(),
      String(body.campaignFit || "").trim(),
      String(body.profileUrl || "").trim(),
      String(body.profileLinkLabel || "").trim(),
      body.isDiscoveryLink ? 1 : 0,
      String(body.contactStatus || "").trim(),
      safeOutreachStatus,
      Math.max(0, Number(body.fixedFeeQuoteNgn || 0)),
      body.isExcluded ? 1 : 0,
      String(body.exclusionReason || "").trim(),
      JSON.stringify(body.verificationChecks && typeof body.verificationChecks === "object" ? body.verificationChecks : {}),
      String(body.createdAtIso || nowIso),
      nowIso
    );
    const saved = db.prepare("SELECT * FROM crm_leads WHERE id = ?").get(id);
    const wasPreserved = preserveIfExists && runInfo.changes === 0;
    res.status(wasPreserved ? 200 : 201).json({
      success: true,
      preserved: wasPreserved,
      lead: mapCrmLeadRow(saved),
    });
  });

  app.patch("/api/crm/leads/:id", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller || (!caller.isSuper && caller.role !== "COORDINATOR" && caller.role !== "HR")) {
      return res.status(403).json({ error: "CRM access is restricted to authenticated Super Admin, HR, and State Coordinators." });
    }
    const id = String(req.params.id || "").trim();
    const row = db.prepare("SELECT * FROM crm_leads WHERE id = ?").get(id) as any;
    if (!row) return res.status(404).json({ error: "CRM lead not found." });
    const isCreator = row.lead_type === "CREATOR_OUTREACH";
    if (isCreator && !caller.isSuper && caller.role !== "HR") {
      return res.status(403).json({ error: "Only Super Admin and HR can update creator outreach records." });
    }
    if (!isCreator && !caller.isSuper && caller.role !== "HR" && !canCoordinatorAccessJurisdiction(caller, row.state_lga, row.branch_id)) {
      return res.status(403).json({ error: "STATE_JURISDICTION_DENIED" });
    }

    const b = req.body || {};
    const nowIso = new Date().toISOString();
    const nextStage = b.stage ? String(b.stage).trim().toUpperCase() : row.stage;
    const nextNotes = b.notes !== undefined ? String(b.notes).trim() : row.notes;
    const nextEmail = b.email !== undefined ? String(b.email).trim().toLowerCase() : row.email;
    const nextPhone = b.phone !== undefined ? String(b.phone).trim() : row.phone;
    const nextContactStatus = b.contactStatus !== undefined ? String(b.contactStatus).trim() : row.contact_status;
    const nextProfileUrl = b.profileUrl !== undefined ? String(b.profileUrl).trim() : row.profile_url;
    const nextProfileLinkLabel = b.profileLinkLabel !== undefined ? String(b.profileLinkLabel).trim() : row.profile_link_label;
    const nextOutreachStatus =
      b.outreachStatus && CREATOR_OUTREACH_STATUSES.includes(b.outreachStatus)
        ? b.outreachStatus
        : row.outreach_status;
    const nextFixedFee =
      b.fixedFeeQuoteNgn !== undefined
        ? Math.max(0, Number(b.fixedFeeQuoteNgn || 0))
        : Number(row.fixed_fee_quote_ngn || 0);
    const nextChecksJson =
      b.verificationChecks && typeof b.verificationChecks === "object"
        ? JSON.stringify(b.verificationChecks)
        : row.verification_checks_json || "{}";
    const nextFollowUp =
      b.nextFollowUpIso !== undefined ? String(b.nextFollowUpIso).trim() : row.next_follow_up_iso || "";

    db.prepare(`
      UPDATE crm_leads
      SET stage = ?, notes = ?, email = ?, phone = ?, contact_status = ?,
          profile_url = ?, profile_link_label = ?, outreach_status = ?,
          fixed_fee_quote_ngn = ?, verification_checks_json = ?, next_follow_up_iso = ?, updated_at_iso = ?
      WHERE id = ?
    `).run(
      nextStage,
      nextNotes,
      nextEmail,
      nextPhone,
      nextContactStatus,
      nextProfileUrl,
      nextProfileLinkLabel,
      nextOutreachStatus,
      nextFixedFee,
      nextChecksJson,
      nextFollowUp,
      nowIso,
      id
    );
    const saved = db.prepare("SELECT * FROM crm_leads WHERE id = ?").get(id);
    res.json({ success: true, lead: mapCrmLeadRow(saved) });
  });

  app.post("/api/crm/leads/:id/outreach", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller || (!caller.isSuper && caller.role !== "COORDINATOR" && caller.role !== "HR")) {
      return res.status(403).json({ error: "CRM access is restricted to authenticated Super Admin, HR, and State Coordinators." });
    }
    const role = caller.role;
    const id = String(req.params.id || "").trim();
    const row = db.prepare("SELECT * FROM crm_leads WHERE id = ?").get(id) as any;
    if (!row) return res.status(404).json({ error: "CRM lead not found." });
    if (Boolean(row.is_excluded)) {
      return res.status(409).json({
        error: `Outreach blocked: ${row.full_name} is marked as excluded (${row.exclusion_reason || "Do not contact"}).`,
      });
    }
    const isCreator = row.lead_type === "CREATOR_OUTREACH";
    if (isCreator && !caller.isSuper && caller.role !== "HR") {
      return res.status(403).json({ error: "Only Super Admin and HR can log creator outreach notes." });
    }
    if (!isCreator && !caller.isSuper && caller.role !== "HR" && !canCoordinatorAccessJurisdiction(caller, row.state_lga, row.branch_id)) {
      return res.status(403).json({ error: "STATE_JURISDICTION_DENIED" });
    }

    const summary = String(req.body?.summary || "").trim();
    if (!summary) return res.status(400).json({ error: "Outreach summary is required." });

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const existing = mapCrmLeadRow(row).outreachHistory;
    const nextEntry = {
      id: `OUT-${nowMs}`,
      channel: String(req.body?.channel || "WHATSAPP").toUpperCase(),
      summary,
      actorName: String(req.body?.actorName || caller.email || role),
      createdAtIso: nowIso,
      createdAtWat: formatServerWatTime(nowMs, false),
    };
    const updatedHistory = [nextEntry, ...existing].slice(0, 50);
    const shouldAdvanceToContacted =
      isCreator && (!row.outreach_status || row.outreach_status === "Not contacted");
    db.prepare(`
      UPDATE crm_leads
      SET outreach_history_json = ?,
          outreach_status = ?,
          updated_at_iso = ?
      WHERE id = ?
    `).run(
      JSON.stringify(updatedHistory),
      shouldAdvanceToContacted ? "Contacted" : row.outreach_status,
      nowIso,
      id
    );
    const saved = db.prepare("SELECT * FROM crm_leads WHERE id = ?").get(id);
    res.json({ success: true, lead: mapCrmLeadRow(saved) });
  });

  // Super Admin / HR: Idempotently re-sync missing Creator Outreach Register entries (never overwrites edits)
  app.post("/api/crm/creators/seed-register", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller || (!caller.isSuper && caller.role !== "HR")) {
      return res.status(403).json({ error: "Only Super Admin and HR can sync the Creator Outreach Register." });
    }
    const insertCreatorSeed = db.prepare(`
      INSERT OR IGNORE INTO crm_leads (
        id, full_name, email, phone, source, stage, branch_id, state_lga, service_interest,
        estimated_monthly_ngn, assigned_to_name, assigned_to_role, notes, next_follow_up_iso,
        outreach_history_json, lead_type, batch_label, batch_order, content_fit, campaign_fit,
        profile_url, profile_link_label, is_discovery_link, contact_status, outreach_status,
        fixed_fee_quote_ngn, is_excluded, exclusion_reason, verification_checks_json,
        created_at_iso, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'SUPERADMIN', ?, '', '[]', 'CREATOR_OUTREACH', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, '{}', ?, ?)
    `);
    const nowIso = new Date().toISOString();
    let inserted = 0;
    for (const c of CREATOR_OUTREACH_REGISTER) {
      const info = insertCreatorSeed.run(
        c.id,
        c.fullName,
        c.email.toLowerCase(),
        c.phone,
        `Creator Outreach Register (${c.batchLabel})`,
        c.isExcluded ? "ARCHIVED" : "NEW_LEAD",
        c.branchId,
        c.baseLocation,
        c.campaignFit,
        "VACS Partnerships Team",
        c.notes,
        c.batchLabel,
        c.batchOrder,
        c.contentFit,
        c.campaignFit,
        c.profileUrl,
        c.profileLinkLabel,
        c.isDiscoveryLink ? 1 : 0,
        c.contactStatus,
        c.outreachStatus,
        c.isExcluded ? 1 : 0,
        c.exclusionReason || "",
        nowIso,
        nowIso
      );
      if (info.changes > 0) inserted += 1;
    }
    const refreshedRows = db
      .prepare("SELECT * FROM crm_leads WHERE lead_type = 'CREATOR_OUTREACH' ORDER BY is_excluded ASC, batch_label ASC, batch_order ASC, full_name ASC")
      .all() as any[];
    res.json({
      success: true,
      inserted,
      totalRegisterEntries: CREATOR_OUTREACH_REGISTER.length,
      leads: refreshedRows.map(mapCrmLeadRow),
    });
  });

  // Super Admin ONLY: Promote an accepted CRM Creator Outreach prospect into active Content Creator Partner
  app.post("/api/crm/creators/:id/promote", async (req, res) => {
    const caller = await verifyFirebaseUserFromReq(req);
    if (!caller) return res.status(401).json({ error: "Authentication required." });
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor?.isSuper && caller.email !== "princewill.iwuoha@gmail.com") {
      return res.status(403).json({ error: "Only Super Admin can promote a creator into an active partner account." });
    }
    const id = String(req.params.id || "").trim();
    const row = db.prepare("SELECT * FROM crm_leads WHERE id = ? AND lead_type = 'CREATOR_OUTREACH'").get(id) as any;
    if (!row) return res.status(404).json({ error: "Creator prospect not found." });
    if (Boolean(row.is_excluded)) {
      return res.status(409).json({ error: "Excluded creators cannot be promoted to active partner status." });
    }
    const email = String(req.body?.email || row.email || "").trim().toLowerCase();
    if (!email || !email.includes("@")) {
      return res.status(400).json({ error: "Add a verified creator email address before promoting to partner." });
    }
    const nowIso = new Date().toISOString();
    const start = nowIso.slice(0, 10);
    const end = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10);
    const uid = `creator_${crypto.createHash("sha256").update(email).digest("hex").slice(0, 12)}`;
    const existingCreator = db.prepare("SELECT uid FROM creator_profiles WHERE lower(email) = ? LIMIT 1").get(email) as any;
    const targetUid = existingCreator?.uid || uid;

    if (!existingCreator) {
      db.prepare(`
        INSERT INTO creator_profiles (
          uid, email, full_name, legal_name, platform, social_handle,
          commission_rate_pct, tier_status, agreement_start_date, agreement_end_date,
          scholarship_nominee_state, notes, created_at_iso, updated_at_iso
        ) VALUES (?, ?, ?, ?, ?, ?, 8, 'BASELINE_8', ?, ?, 'Imo State, Nigeria', ?, ?, ?)
      `).run(
        targetUid,
        email,
        row.full_name,
        row.full_name,
        row.profile_link_label || "TikTok / Instagram",
        row.profile_url || "",
        start,
        end,
        `Promoted from CRM Creator Outreach (${row.batch_label || "Register"}) · ${row.campaign_fit || ""}`,
        nowIso,
        nowIso
      );
    }

    db.prepare(`
      UPDATE crm_leads
      SET email = ?, outreach_status = 'Commission accepted', stage = 'WON_CLIENT', updated_at_iso = ?
      WHERE id = ?
    `).run(email, nowIso, id);

    const saved = db.prepare("SELECT * FROM crm_leads WHERE id = ?").get(id);
    const profile = db.prepare("SELECT * FROM creator_profiles WHERE uid = ?").get(targetUid) as any;
    return res.json({
      success: true,
      alreadyExisted: Boolean(existingCreator),
      lead: mapCrmLeadRow(saved),
      creator: profile ? formatCreatorProfileSafe(profile) : null,
    });
  });

  // Legal: Contracts & Overdue Payment Disputes
  const mapDisputeRow = (row: any) => ({
    id: row.id,
    invoiceId: row.invoice_id || "",
    invoiceNumber: row.invoice_number || "",
    clientId: row.client_id || "",
    clientName: row.client_name,
    branchId: row.branch_id || "owerri",
    amountOwedNgn: Number(row.amount_owed_ngn || 0),
    daysOverdue: Number(row.days_overdue || 0),
    status: row.status || "OPEN",
    escalationLevel: row.escalation_level || "7-Day Informal Notice",
    reason: row.reason,
    resolutionNotes: row.resolution_notes || "",
    raisedByName: row.raised_by_name || "",
    raisedByRole: row.raised_by_role || "",
    createdAtIso: row.created_at_iso,
    updatedAtIso: row.updated_at_iso,
  });

  app.get("/api/legal/disputes", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller || (!caller.isSuper && caller.role !== "COORDINATOR" && caller.role !== "HR")) {
      return res.status(403).json({ error: "Legal disputes are restricted to authenticated Super Admin, HR, and State Coordinators." });
    }
    const branchFilter = String(req.query?.branchId || "").trim().toLowerCase();
    const rows = !caller.isSuper && caller.role !== "HR"
      ? db.prepare("SELECT * FROM payment_disputes WHERE lower(branch_id) = ? ORDER BY updated_at_iso DESC").all(caller.branchId)
      : branchFilter && branchFilter !== "global"
        ? db.prepare("SELECT * FROM payment_disputes WHERE lower(branch_id) = ? ORDER BY updated_at_iso DESC").all(branchFilter)
        : db.prepare("SELECT * FROM payment_disputes ORDER BY updated_at_iso DESC").all();
    res.json({ disputes: rows.map(mapDisputeRow) });
  });

  app.post("/api/legal/disputes", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller || (!caller.isSuper && caller.role !== "COORDINATOR" && caller.role !== "HR")) {
      return res.status(403).json({ error: "Only authenticated Super Admin, HR, or State Coordinator can log payment disputes." });
    }
    const role = caller.role;
    const body = req.body || {};
    const clientName = String(body.clientName || "").trim();
    const reason = String(body.reason || "").trim();
    if (!clientName || !reason) {
      return res.status(400).json({ error: "clientName and reason are required." });
    }
    const targetBranch = caller.isSuper || caller.role === "HR" ? String(body.branchId || "owerri").trim().toLowerCase() : caller.branchId;
    const nowIso = new Date().toISOString();
    const id = String(body.id || `DSP-${Date.now()}`).replace(/[^a-zA-Z0-9_\-]/g, "");
    db.prepare(`
      INSERT OR REPLACE INTO payment_disputes (
        id, invoice_id, invoice_number, client_id, client_name, branch_id, amount_owed_ngn,
        days_overdue, status, escalation_level, reason, resolution_notes, raised_by_name,
        raised_by_role, created_at_iso, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      String(body.invoiceId || "").trim(),
      String(body.invoiceNumber || "").trim(),
      String(body.clientId || "").trim(),
      clientName,
      targetBranch,
      Math.max(0, Math.round(Number(body.amountOwedNgn || 0))),
      Math.max(0, Math.round(Number(body.daysOverdue || 0))),
      "OPEN",
      String(body.escalationLevel || "7-Day Informal Notice").trim(),
      reason,
      "",
      String(body.raisedByName || caller.email || role).trim(),
      String(body.raisedByRole || role).trim(),
      nowIso,
      nowIso
    );
    const saved = db.prepare("SELECT * FROM payment_disputes WHERE id = ?").get(id);
    res.status(201).json({ success: true, dispute: mapDisputeRow(saved) });
  });

  app.patch("/api/legal/disputes/:id", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller || (!caller.isSuper && caller.role !== "COORDINATOR" && caller.role !== "HR")) {
      return res.status(403).json({ error: "Only authenticated Super Admin, HR, or Coordinator can update disputes." });
    }
    const id = String(req.params.id || "").trim();
    const row = db.prepare("SELECT * FROM payment_disputes WHERE id = ?").get(id) as any;
    if (!row) return res.status(404).json({ error: "Payment dispute not found." });
    if (!caller.isSuper && caller.role !== "HR" && !canCoordinatorAccessJurisdiction(caller, null, row.branch_id)) {
      return res.status(403).json({ error: "STATE_JURISDICTION_DENIED" });
    }

    const nextStatus = String(req.body?.status || row.status).trim().toUpperCase();
    if (["COURT_ESCALATED", "RESOLVED_PAID", "WRITTEN_OFF"].includes(nextStatus) && !caller.isSuper) {
      return res.status(403).json({ error: "Only Super Admin can authorize court escalation, write-off, or final settlement." });
    }
    const nowIso = new Date().toISOString();
    const resolutionNotes = String(req.body?.resolutionNotes || row.resolution_notes || "").trim();
    db.prepare("UPDATE payment_disputes SET status = ?, resolution_notes = ?, updated_at_iso = ? WHERE id = ?").run(
      nextStatus,
      resolutionNotes,
      nowIso,
      id
    );
    const saved = db.prepare("SELECT * FROM payment_disputes WHERE id = ?").get(id);
    res.json({ success: true, dispute: mapDisputeRow(saved) });
  });

  // Collaboration: Cliq Messaging (Strict Tenant & Channel Isolation)
  const mapCliqRow = (row: any) => ({
    id: row.id,
    channelId: row.channel_id,
    clientId: row.client_id || "",
    clientName: row.client_name || "",
    senderUid: row.sender_uid,
    senderName: row.sender_name,
    senderRole: row.sender_role,
    branchId: row.branch_id || "owerri",
    messageType: row.message_type || "CHAT",
    body: row.body,
    isEmergency: Number(row.is_emergency || 0) === 1,
    createdAtIso: row.created_at_iso,
    createdAtWat: row.created_at_wat,
  });

  // =========================================================================
  // PROOF OF SERVICE (READ-ONLY PROJECTION FOR HR — ZERO NARRATIVE FIELDS)
  // =========================================================================
  const to12HourWat = (val: unknown): string => {
    const raw = String(val || "").trim();
    if (!raw) return "";
    if (/^\d{1,2}:\d{2}(\s?[AP]M)$/i.test(raw)) return raw.toUpperCase();
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) {
      return new Intl.DateTimeFormat("en-US", {
        timeZone: "Africa/Lagos",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }).format(new Date(parsed));
    }
    return raw;
  };

  const mapProofOfServiceRow = (row: any) => ({
    clientId: String(row.client_id || ""),
    caregiverId: String(row.caregiver_id || ""),
    shiftDate: String(row.shift_date || ""),
    clockIn: to12HourWat(row.clock_in),
    clockOut: row.clock_out ? to12HourWat(row.clock_out) : "",
    cameraProofUrl: String(row.camera_proof_url || ""),
    status: row.status === "VERIFIED" ? "VERIFIED" : "PENDING",
  });

  app.get("/api/proof-of-service", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in to view Proof of Service records." });
    }
    const role = caller.isSuper ? "SUPERADMIN" : caller.role;
    const allowed = ["SUPERADMIN", "HR", "RN", "ADMIN", "COORDINATOR", "CAREGIVER"];
    if (!allowed.includes(role)) {
      return res.status(403).json({ error: "Access denied for Proof of Service records." });
    }
    let rows: any[] = [];
    if (role === "CAREGIVER" && caller?.uid) {
      rows = db
        .prepare("SELECT * FROM proof_of_service WHERE caregiver_id = ? ORDER BY updated_at_iso DESC LIMIT 200")
        .all(caller.uid) as any[];
    } else {
      rows = db
        .prepare("SELECT * FROM proof_of_service ORDER BY updated_at_iso DESC LIMIT 300")
        .all() as any[];
    }
    return res.json({ records: rows.map(mapProofOfServiceRow) });
  });

  app.post("/api/proof-of-service", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    const body = req.body || {};
    const clientId = String(body.clientId || "").trim();
    const caregiverId = String(body.caregiverId || caller?.uid || "").trim();
    const shiftDate = String(body.shiftDate || new Date().toISOString().slice(0, 10)).trim();
    const clockIn = to12HourWat(body.clockIn || new Date().toISOString());
    const clockOut = body.clockOut ? to12HourWat(body.clockOut) : "";
    const cameraProofUrl = String(body.cameraProofUrl || "").trim();
    const rawStatus = String(body.status || "").trim().toUpperCase();
    const status = rawStatus === "VERIFIED" || (cameraProofUrl && clockIn) ? "VERIFIED" : "PENDING";

    if (!clientId || !caregiverId) {
      return res.status(400).json({ error: "clientId and caregiverId are required." });
    }
    // Enforce live camera capture only (reject generic non-image/non-https URLs)
    if (
      cameraProofUrl &&
      !cameraProofUrl.startsWith("data:image/") &&
      !cameraProofUrl.startsWith("https://")
    ) {
      return res.status(400).json({ error: "Invalid camera proof image format." });
    }

    const nowIso = new Date().toISOString();
    const id = String(body.id || body.shiftId || `POS-${clientId}-${caregiverId}-${shiftDate}`).replace(/[^a-zA-Z0-9_.-]/g, "_").slice(0, 120);
    const existing = db.prepare("SELECT * FROM proof_of_service WHERE id = ?").get(id) as any;

    if (existing) {
      db.prepare(`
        UPDATE proof_of_service
        SET clock_in = COALESCE(NULLIF(?, ''), clock_in),
            clock_out = COALESCE(NULLIF(?, ''), clock_out),
            camera_proof_url = COALESCE(NULLIF(?, ''), camera_proof_url),
            status = ?,
            updated_at_iso = ?
        WHERE id = ?
      `).run(clockIn, clockOut, cameraProofUrl, status, nowIso, id);
    } else {
      db.prepare(`
        INSERT INTO proof_of_service (
          id, shift_id, client_id, caregiver_id, shift_date, clock_in, clock_out,
          camera_proof_url, status, branch_id, created_at_iso, updated_at_iso
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        String(body.shiftId || ""),
        clientId,
        caregiverId,
        shiftDate,
        clockIn,
        clockOut,
        cameraProofUrl,
        status,
        String(body.branchId || "owerri").toLowerCase(),
        nowIso,
        nowIso
      );
    }

    const saved = db.prepare("SELECT * FROM proof_of_service WHERE id = ?").get(id) as any;
    const projected = mapProofOfServiceRow(saved);
    try {
      await adminDb.collection("proof_of_service").doc(id).set(projected, { merge: true });
    } catch {
      // non-blocking firestore sync
    }
    return res.status(201).json({ success: true, record: projected });
  });

  // =========================================================================
  // HOSPITALISATION & TEMPORARY SERVICE PAUSE WORKFLOW (NO AUTO-TRANSFER)
  // =========================================================================
  const mapHospitalisationRow = (r: any) => ({
    id: r.id,
    clientId: r.client_id,
    clientName: r.client_name,
    beneficiaryId: r.beneficiary_id,
    beneficiaryName: r.beneficiary_name,
    agreementId: r.agreement_id,
    admissionDate: r.admission_date,
    dischargeDate: r.discharge_date,
    resumptionDate: r.resumption_date,
    remainingContractValueNgn: Number(r.remaining_contract_value_ngn || 0),
    caregiverRetentionPct: Number(r.caregiver_retention_pct ?? 25),
    clientCreditPct: Number(r.client_credit_pct ?? 75),
    caregiverRetentionNgn: Number(r.caregiver_retention_ngn || 0),
    clientCreditNgn: Number(r.client_credit_ngn || 0),
    payoutStatus: r.payout_status,
    creditStatus: r.credit_status,
    caseStatus: r.case_status,
    notes: r.notes || "",
    recordedBy: r.recorded_by || "",
    verifiedBy: r.verified_by || "",
    approvedBy: r.approved_by || "",
    auditTrail: (() => {
      try { return JSON.parse(r.audit_trail_json || "[]"); } catch { return []; }
    })(),
    createdAtIso: r.created_at_iso,
    updatedAtIso: r.updated_at_iso,
  });

  app.get("/api/hospitalisation-cases", async (req, res) => {
    try {
      const caller = await resolveVerifiedStaffContext(req);
      if (!caller) {
        return res.status(401).json({ error: "Please sign in to view hospitalisation cases." });
      }
      const role = caller.isSuper ? "SUPERADMIN" : caller.role;
      if (["SUPERADMIN", "HR", "ADMIN", "COORDINATOR"].includes(role)) {
        const rows = db
          .prepare("SELECT * FROM hospitalisation_cases ORDER BY updated_at_iso DESC LIMIT 200")
          .all() as any[];
        return res.json({ cases: rows.map(mapHospitalisationRow) });
      }
      if (caller?.uid) {
        const { managerIds, beneficiaryIds } = resolveFamilyScopeIds(caller.uid, caller.email);
        const scopedIds = Array.from(new Set([caller.uid, ...managerIds, ...beneficiaryIds].filter(Boolean)));
        if (scopedIds.length === 0) {
          return res.json({ cases: [] });
        }
        const ph = scopedIds.map(() => "?").join(",");
        const rows = db
          .prepare(`SELECT * FROM hospitalisation_cases WHERE client_id IN (${ph}) OR beneficiary_id IN (${ph}) ORDER BY updated_at_iso DESC LIMIT 200`)
          .all(...scopedIds, ...scopedIds) as any[];
        return res.json({ cases: rows.map(mapHospitalisationRow) });
      }
      return res.status(403).json({ error: "Access denied for hospitalisation financial cases." });
    } catch (err: any) {
      console.error("[GET /api/hospitalisation-cases]", err);
      return res.status(500).json({ error: "Could not load hospitalisation cases." });
    }
  });

  app.post("/api/hospitalisation-cases", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in to record a pause case." });
    }
    const role = caller.isSuper ? "SUPERADMIN" : caller.role;
    if (!["SUPERADMIN", "HR", "ADMIN", "COORDINATOR"].includes(role)) {
      return res.status(403).json({ error: "Access denied." });
    }
    const body = req.body || {};
    const clientId = String(body.clientId || "").trim();
    const clientName = String(body.clientName || "").trim();
    const admissionDate = String(body.admissionDate || new Date().toISOString().slice(0, 10)).trim();
    const remainingValue = Math.max(0, Number(body.remainingContractValueNgn || 0));
    const retentionPct = Math.min(100, Math.max(0, Number(body.caregiverRetentionPct ?? 25)));
    const split = computeHospitalisationSplit(remainingValue, retentionPct);
    const creditPct = split.clientCreditPct;
    const caregiverRetentionNgn = split.caregiverRetentionNgn;
    const clientCreditNgn = split.clientCreditNgn;
    if (!clientId || !clientName) {
      return res.status(400).json({ error: "clientId and clientName are required." });
    }
    const nowIso = new Date().toISOString();
    const id = `HOSP-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const actor = String(body.actorName || caller?.email || role).trim();
    const auditTrail = [
      { action: "RECORDED", actor, role, atIso: nowIso, note: body.notes || "Temporary pause recorded pending verification." },
    ];
    db.prepare(`
      INSERT INTO hospitalisation_cases (
        id, client_id, client_name, beneficiary_id, beneficiary_name, agreement_id,
        admission_date, remaining_contract_value_ngn, caregiver_retention_pct, client_credit_pct,
        caregiver_retention_ngn, client_credit_ngn, payout_status, credit_status, case_status,
        notes, recorded_by, audit_trail_json, created_at_iso, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CALCULATED', 'CLIENT_CREDIT_AVAILABLE', 'PAUSED_PENDING_VERIFICATION', ?, ?, ?, ?, ?)
    `).run(
      id,
      clientId,
      clientName,
      String(body.beneficiaryId || ""),
      String(body.beneficiaryName || clientName),
      String(body.agreementId || ""),
      admissionDate,
      remainingValue,
      retentionPct,
      creditPct,
      caregiverRetentionNgn,
      clientCreditNgn,
      String(body.notes || "").slice(0, 2000),
      actor,
      JSON.stringify(auditTrail),
      nowIso,
      nowIso
    );
    try {
      await adminDb.collection("hospitalisation_cases").doc(id).set({
        id,
        clientId,
        clientName,
        familyManagerUid: String(body.familyManagerUid || clientId),
        beneficiaryId: String(body.beneficiaryId || ""),
        beneficiaryName: String(body.beneficiaryName || clientName),
        agreementId: String(body.agreementId || ""),
        admissionDate,
        remainingContractValueNgn: remainingValue,
        caregiverRetentionPct: retentionPct,
        clientCreditPct: creditPct,
        caregiverRetentionNgn,
        clientCreditNgn,
        payoutStatus: "CALCULATED",
        creditStatus: "CLIENT_CREDIT_AVAILABLE",
        caseStatus: "PAUSED_PENDING_VERIFICATION",
        notes: String(body.notes || "").slice(0, 2000),
        recordedBy: actor,
        auditTrail,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      });
    } catch {
      // non-blocking firestore sync
    }
    return res.status(201).json({ success: true, id });
  });

  app.post("/api/hospitalisation-cases/:id/action", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller) {
      return res.status(401).json({ error: "Please sign in to update pause cases." });
    }
    const role = caller.isSuper ? "SUPERADMIN" : caller.role;
    if (!["SUPERADMIN", "HR"].includes(role)) {
      return res.status(403).json({ error: "Only HR or Super Admin can verify or approve pause calculations." });
    }
    const id = String(req.params.id || "").trim();
    const row = db.prepare("SELECT * FROM hospitalisation_cases WHERE id = ?").get(id) as any;
    if (!row) return res.status(404).json({ error: "Hospitalisation case not found." });

    const body = req.body || {};
    const action = String(body.action || "").toUpperCase();
    const actor = String(body.actorName || caller?.email || role).trim();
    const nowIso = new Date().toISOString();
    const trail = (() => {
      try { return JSON.parse(row.audit_trail_json || "[]"); } catch { return []; }
    })();

    let payoutStatus = row.payout_status;
    let creditStatus = row.credit_status;
    let caseStatus = row.case_status;
    let verifiedBy = row.verified_by;
    let approvedBy = row.approved_by;
    let dischargeDate = row.discharge_date;
    let resumptionDate = row.resumption_date;

    if (action === "SUBMIT_FOR_APPROVAL") {
      payoutStatus = "PENDING_APPROVAL";
      verifiedBy = actor;
      caseStatus = "PAUSED_VERIFIED";
    } else if (action === "APPROVE") {
      payoutStatus = "APPROVED";
      approvedBy = actor;
      caseStatus = "APPROVED_AWAITING_PAYOUT";
    } else if (action === "MARK_PAYMENT_COMPLETED") {
      payoutStatus = "PAYMENT_COMPLETED";
    } else if (action === "REQUEST_REFUND") {
      creditStatus = "REFUND_REQUESTED";
    } else if (action === "COMPLETE_REFUND") {
      creditStatus = "REFUND_COMPLETED";
    } else if (action === "RESUME_SERVICE") {
      caseStatus = "RESUMED";
      dischargeDate = String(body.dischargeDate || nowIso.slice(0, 10));
      resumptionDate = String(body.resumptionDate || nowIso.slice(0, 10));
    } else {
      return res.status(400).json({ error: "Unsupported action." });
    }

    trail.push({ action, actor, role, atIso: nowIso, note: String(body.note || "").slice(0, 500) });

    db.prepare(`
      UPDATE hospitalisation_cases
      SET payout_status = ?, credit_status = ?, case_status = ?,
          verified_by = ?, approved_by = ?, discharge_date = ?, resumption_date = ?,
          audit_trail_json = ?, updated_at_iso = ?
      WHERE id = ?
    `).run(
      payoutStatus, creditStatus, caseStatus,
      verifiedBy, approvedBy, dischargeDate, resumptionDate,
      JSON.stringify(trail), nowIso, id
    );
    try {
      await adminDb.collection("hospitalisation_cases").doc(id).set({
        payoutStatus, creditStatus, caseStatus,
        verifiedBy, approvedBy, dischargeDate, resumptionDate,
        auditTrail: trail, updatedAtIso: nowIso,
      }, { merge: true });
    } catch {
      // non-blocking firestore sync
    }
    return res.json({ success: true, payoutStatus, creditStatus, caseStatus });
  });

  const CLIQ_CHANNEL_ACCESS: Record<string, string[]> = {
    "branch-operations": ["SUPERADMIN", "COORDINATOR", "ADMIN", "RN", "HR", "HM", "HEAD_MASTER", "CAREGIVER"],
    "clinical-rn-desk": ["SUPERADMIN", "COORDINATOR", "ADMIN", "RN", "CAREGIVER"],
    "superadmin-command": ["SUPERADMIN", "COORDINATOR", "ADMIN", "RN", "HR", "HM", "HEAD_MASTER"],
    "all-departments": ["SUPERADMIN", "COORDINATOR", "ADMIN", "RN", "HR", "HM", "HEAD_MASTER", "CAREGIVER"],
    "client-updates": ["SUPERADMIN", "COORDINATOR", "ADMIN", "RN", "CLIENT", "PATIENT", "FAMILY_CARE_MANAGER", "CARE_RECIPIENT"],
    "emergency-alerts": ["SUPERADMIN", "COORDINATOR", "ADMIN", "RN", "HR", "HM", "HEAD_MASTER"],
  };

  interface DepartmentMailProfile {
    key: string;
    label: string;
    senderInbox: string;
    sqlRoles: string[];
    portalPath: string;
  }

  const CLIQ_DEPARTMENT_PROFILES: Record<string, DepartmentMailProfile> = {
    SUPERADMIN: {
      key: "SUPERADMIN",
      label: "Super Admin & Executive Office",
      senderInbox: "superadmin@visitingangels.com.ng",
      sqlRoles: ["SUPERADMIN"],
      portalPath: "/admin/superadmin",
    },
    COORDINATOR: {
      key: "COORDINATOR",
      label: "Branch Operations & Coordinator",
      senderInbox: "info@visitingangels.com.ng",
      sqlRoles: ["ADMIN", "COORDINATOR"],
      portalPath: "/admin/coordinator",
    },
    RN: {
      key: "RN",
      label: "RN Supervisor & Care Quality",
      senderInbox: "hr@visitingangels.com.ng",
      sqlRoles: ["RN"],
      portalPath: "/admin/rn",
    },
    HR: {
      key: "HR",
      label: "HR, Payroll & Accounts",
      senderInbox: "hr@visitingangels.com.ng",
      sqlRoles: ["HR"],
      portalPath: "/admin/hr",
    },
    HM: {
      key: "HM",
      label: "Training Academy (Head Master)",
      senderInbox: "academy@visitingangels.com.ng",
      sqlRoles: ["HM", "HEAD_MASTER"],
      portalPath: "/admin/hm",
    },
    CAREGIVER: {
      key: "CAREGIVER",
      label: "Field Caregiver Team",
      senderInbox: "careers@visitingangels.com.ng",
      sqlRoles: ["CAREGIVER"],
      portalPath: "/portal/caregiver",
    },
    BILLING: {
      key: "BILLING",
      label: "Client Billing & Invoicing",
      senderInbox: "billing@visitingangels.com.ng",
      sqlRoles: ["HR", "SUPERADMIN"],
      portalPath: "/admin/hr",
    },
  };

  const normalizeCliqRole = (rawRole: unknown): string => {
    const clean = String(rawRole || "").trim().toUpperCase();
    if (clean === "SUPER_ADMIN" || clean === "SUPERADMIN") return "SUPERADMIN";
    if (clean === "STATE_COORDINATOR" || clean === "COORDINATOR" || clean === "ADMIN") return "COORDINATOR";
    if (clean === "HEAD_MASTER" || clean === "HM") return "HM";
    if (clean === "FAMILY_MANAGER" || clean === "FAMILY_CARE_MANAGER") return "FAMILY_CARE_MANAGER";
    if (clean === "RECIPIENT" || clean === "CARE_RECIPIENT") return "CARE_RECIPIENT";
    return clean || "CAREGIVER";
  };

  const isClientSideCliqRole = (role: string) =>
    ["CLIENT", "PATIENT", "FAMILY_CARE_MANAGER", "CARE_RECIPIENT"].includes(role);

  app.get("/api/cliq/email-feedback", async (req, res) => {
    try {
      const caller = await resolveVerifiedStaffContext(req);
      if (!caller) {
        return res.status(401).json({ error: "Please sign in to inspect Team Cliq email delivery status." });
      }
      const role = normalizeCliqRole(caller.isSuper ? "SUPERADMIN" : caller.role);
      if (isClientSideCliqRole(role)) {
        return res.status(403).json({ error: "Department email delivery receipts are restricted to internal staff." });
      }
      const rows = db
        .prepare(
          `SELECT id, created_at_wat, sender_email, recipient_email, recipient_name, subject, status, zoho_message_id, error_message, triggered_by
           FROM email_logs
           WHERE event_type IN ('CLIQ_DEPARTMENT_RELAY', 'AGENCY_EMERGENCY_TRIGGERED')
           ORDER BY timestamp_ms DESC
           LIMIT 30`
        )
        .all();
      res.json({
        zohoConfigured: zohoMail.getZohoConfig().configured,
        deliveries: rows,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Could not load email delivery feedback." });
    }
  });

  app.get("/api/cliq/messages", async (req, res) => {
    try {
      const caller = await resolveVerifiedStaffContext(req);
      if (!caller) {
        return res.status(401).json({ error: "Please sign in to view chat messages." });
      }
      const role = normalizeCliqRole(caller.isSuper ? "SUPERADMIN" : caller.role);
      const channelId = String(req.query?.channelId || "branch-operations").trim();
      const clientId = String(req.query?.clientId || "").trim();

      const allowedRoles = CLIQ_CHANNEL_ACCESS[channelId];
      if (!allowedRoles || !allowedRoles.includes(role)) {
        return res.status(403).json({ error: "Access denied for this Cliq channel." });
      }

      if (isClientSideCliqRole(role)) {
        if (channelId !== "client-updates") {
          return res.status(403).json({ error: "Clients may only access their scoped family updates thread." });
        }
        const targetClientId = caller?.uid || clientId;
        const rows = db
          .prepare("SELECT * FROM collaboration_messages WHERE channel_id = 'client-updates' AND client_id = ? ORDER BY created_at_iso ASC LIMIT 120")
          .all(targetClientId);
        return res.json({ messages: rows.map(mapCliqRow) });
      }

      const rows =
        channelId === "client-updates" && clientId
          ? db.prepare("SELECT * FROM collaboration_messages WHERE channel_id = ? AND client_id = ? ORDER BY created_at_iso ASC LIMIT 120").all(channelId, clientId)
          : db.prepare("SELECT * FROM collaboration_messages WHERE channel_id = ? ORDER BY created_at_iso ASC LIMIT 120").all(channelId);
      res.json({ messages: rows.map(mapCliqRow) });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Could not load chat messages." });
    }
  });

  app.post("/api/cliq/messages", async (req, res) => {
    try {
      const caller = await resolveVerifiedStaffContext(req);
      if (!caller) {
        return res.status(401).json({ error: "Please sign in to send chat messages." });
      }
      const role = normalizeCliqRole(caller.isSuper ? "SUPERADMIN" : caller.role);
      const body = req.body || {};
      const channelId = String(body.channelId || "branch-operations").trim();
      const rawMessageBody = String(body.body || "").trim().slice(0, 1800);
      if (!rawMessageBody) {
        return res.status(400).json({ error: "Message body is required." });
      }

      const allowedRoles = CLIQ_CHANNEL_ACCESS[channelId];
      if (!allowedRoles || !allowedRoles.includes(role)) {
        return res.status(403).json({ error: "Access denied for posting to this Cliq channel." });
      }
      if (channelId === "emergency-alerts" && role !== "SUPERADMIN" && role !== "RN") {
        return res.status(403).json({ error: "Only Super Admin and RN Supervisors can post into #emergency-alerts." });
      }

      // Cross-department Point A -> Point B routing for internal staff
      const rawTargets = Array.isArray(body.targetDepartments)
        ? body.targetDepartments.map((d: unknown) => String(d || "").trim().toUpperCase()).filter(Boolean)
        : [];
      const expandedTargets: string[] = !isClientSideCliqRole(role)
        ? rawTargets.includes("ALL")
          ? Object.keys(CLIQ_DEPARTMENT_PROFILES)
          : rawTargets.filter((k) => Boolean(CLIQ_DEPARTMENT_PROFILES[k]))
        : [];
      const sourceProfile = CLIQ_DEPARTMENT_PROFILES[role] || CLIQ_DEPARTMENT_PROFILES.COORDINATOR;
      const targetLabels = expandedTargets.map((k) => CLIQ_DEPARTMENT_PROFILES[k]?.label || k);
      const routePrefix =
        !isClientSideCliqRole(role) && expandedTargets.length > 0
          ? `[From ${sourceProfile.label} → To ${rawTargets.includes("ALL") ? "All Departments" : targetLabels.join(", ")}]\n`
          : "";
      const messageBody = `${routePrefix}${rawMessageBody}`.slice(0, 2000);

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const nowWat = formatServerWatTime(nowMs, false);
      const id = `CLIQ-${nowMs}-${Math.floor(Math.random() * 1000)}`;
      const scopedClientId =
        isClientSideCliqRole(role) ? caller?.uid || String(body.clientId || body.senderUid || "") : String(body.clientId || "");
      const senderName = String(body.senderName || caller?.email || role).trim();
      const branchId = String(body.branchId || "owerri").trim().toLowerCase();

      db.prepare(`
        INSERT INTO collaboration_messages (
          id, channel_id, client_id, client_name, sender_uid, sender_name, sender_role,
          branch_id, message_type, body, is_emergency, created_at_iso, created_at_wat
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        channelId,
        scopedClientId,
        String(body.clientName || "").trim(),
        String(caller?.uid || body.senderUid || "user").trim(),
        senderName,
        role,
        branchId,
        channelId === "emergency-alerts" ? "EMERGENCY" : "CHAT",
        messageBody,
        channelId === "emergency-alerts" ? 1 : 0,
        nowIso,
        nowWat
      );

      let emailDispatchSummary: {
        triggered: boolean;
        sourceDepartment: string;
        targetDepartments: string[];
        replyToEmail: string;
        totalAttempted: number;
        sentCount: number;
        queuedCount: number;
        failedCount: number;
        zohoConfigured: boolean;
        deliveries: Array<{
          department: string;
          email: string;
          status: string;
          logId: string;
          zohoMessageId: string | null;
          feedbackSummary: string;
        }>;
      } | null = null;

      const shouldNotifyEmails =
        !isClientSideCliqRole(role) &&
        expandedTargets.length > 0 &&
        body.sendEmailNotification !== false;

      if (shouldNotifyEmails) {
        const origin = getAppOrigin(req);
        const replyToEmail =
          caller?.email && caller.email.endsWith("@visitingangels.com.ng")
            ? caller.email
            : sourceProfile.senderInbox;
        const recipientMap = new Map<string, { email: string; name: string; deptLabel: string; portalPath: string }>();

        for (const deptKey of expandedTargets) {
          const prof = CLIQ_DEPARTMENT_PROFILES[deptKey];
          if (!prof) continue;
          recipientMap.set(prof.senderInbox.toLowerCase(), {
            email: prof.senderInbox.toLowerCase(),
            name: prof.label,
            deptLabel: prof.label,
            portalPath: prof.portalPath,
          });
          if (deptKey === "SUPERADMIN") {
            recipientMap.set("princewill.iwuoha@gmail.com", {
              email: "princewill.iwuoha@gmail.com",
              name: "Princewill Iwuoha (Super Admin)",
              deptLabel: prof.label,
              portalPath: prof.portalPath,
            });
          }
          // Include registered active internal leaders (non-caregiver bulk flood avoided unless CAREGIVER explicitly chosen and active)
          if (prof.sqlRoles.length > 0) {
            const placeholders = prof.sqlRoles.map(() => "?").join(",");
            const staffRows = db
              .prepare(
                `SELECT email, full_name FROM users WHERE UPPER(role) IN (${placeholders}) AND UPPER(COALESCE(status, 'ACTIVE')) = 'ACTIVE' LIMIT 25`
              )
              .all(...prof.sqlRoles) as Array<{ email?: string; full_name?: string }>;
            for (const s of staffRows) {
              const em = String(s.email || "").trim().toLowerCase();
              if (!em || !em.includes("@") || em.endsWith(".test")) continue;
              if (!recipientMap.has(em)) {
                recipientMap.set(em, {
                  email: em,
                  name: String(s.full_name || prof.label).trim(),
                  deptLabel: prof.label,
                  portalPath: prof.portalPath,
                });
              }
            }
          }
        }

        const targets = Array.from(recipientMap.values()).slice(0, 40);
        const dispatchResults = await Promise.all(
          targets.map(async (target) => {
            const result = await zohoMail.sendTemplateEmail({
              templateId: "department_relay",
              senderEmail: sourceProfile.senderInbox,
              replyTo: replyToEmail,
              toEmail: target.email,
              toName: target.name,
              eventType: "CLIQ_DEPARTMENT_RELAY",
              triggeredBy: caller?.email || senderName,
              variables: {
                full_name: target.name,
                source_dept: sourceProfile.label,
                sender_name: senderName,
                target_dept: target.deptLabel,
                branch: inferVacsBranch(branchId),
                staff_id: id,
                status_note: rawMessageBody,
                reply_to_email: replyToEmail,
                portal_link: `${origin}${target.portalPath}`,
              },
            });
            return {
              department: target.deptLabel,
              email: result.recipientEmail,
              status: result.status,
              logId: result.logId,
              zohoMessageId: result.zohoMessageId,
              feedbackSummary: result.feedbackSummary,
            };
          })
        );

        emailDispatchSummary = {
          triggered: true,
          sourceDepartment: sourceProfile.label,
          targetDepartments: targetLabels,
          replyToEmail,
          totalAttempted: dispatchResults.length,
          sentCount: dispatchResults.filter((d) => d.status === "SENT").length,
          queuedCount: dispatchResults.filter((d) => d.status === "QUEUED").length,
          failedCount: dispatchResults.filter((d) => d.status === "FAILED").length,
          zohoConfigured: zohoMail.getZohoConfig().configured,
          deliveries: dispatchResults,
        };
      }

      const saved = db.prepare("SELECT * FROM collaboration_messages WHERE id = ?").get(id);
      res.status(201).json({ success: true, message: mapCliqRow(saved), emailDispatchSummary });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Could not send chat message." });
    }
  });

  // Emergency & Security: Exclusively Super Admin & RN Portals Trigger -> Notifies Super Admin, Coordinator, and RN Supervisor
  app.post("/api/emergency/trigger", async (req, res) => {
    const caller = await resolveVerifiedStaffContext(req);
    if (!caller) {
      return res.status(401).json({ error: "UNAUTHENTICATED", message: "Please sign in to trigger an emergency alert." });
    }
    const effectiveRole = caller.isSuper ? "SUPERADMIN" : caller.role;
    if (!["SUPERADMIN", "RN"].includes(effectiveRole)) {
      return res.status(403).json({
        error: "EMERGENCY_TRIGGER_RESTRICTED",
        message: "Emergency alert triggers are restricted exclusively to Super Admin and RN Supervisor portals.",
      });
    }

    const body = req.body || {};
    const title = String(body.title || body.emergencyType || "Agency Emergency Alert").trim().slice(0, 140);
    const message = String(body.message || body.description || "").trim().slice(0, 1200);
    const severity = String(body.severity || "CRITICAL").toUpperCase() === "HIGH" ? "HIGH" : "CRITICAL";
    const branchId = String(body.branchId || "owerri").trim().toLowerCase();
    const clientName = String(body.clientName || "Active Care Operations").trim();
    const clientId = String(body.clientId || "").trim();
    if (!message) {
      return res.status(400).json({ error: "Emergency instructions or description are required." });
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nowWat = formatServerWatTime(nowMs, false);
    const emergencyId = `EMG-${nowMs}`;
    const actorName = String(body.triggeredBy || caller?.email || effectiveRole).trim();

    // 1. Record in Cliq #emergency-alerts
    db.prepare(`
      INSERT INTO collaboration_messages (
        id, channel_id, client_id, client_name, sender_uid, sender_name, sender_role,
        branch_id, message_type, body, is_emergency, created_at_iso, created_at_wat
      ) VALUES (?, 'emergency-alerts', ?, ?, ?, ?, ?, ?, 'EMERGENCY', ?, 1, ?, ?)
    `).run(
      `CLIQ-${emergencyId}`,
      clientId,
      clientName,
      caller?.uid || effectiveRole,
      actorName,
      effectiveRole,
      branchId,
      `[${severity}] ${title} (${clientName}): ${message}`,
      nowIso,
      nowWat
    );

    // 2. Write Firestore notifications & security_incident targeting Super Admin, Coordinator, and RN Supervisor
    const notifiedRoles = ["SUPERADMIN", "ADMIN", "RN"];
    try {
      await adminDb.collection("security_incidents").doc(emergencyId).set({
        id: emergencyId,
        reporterId: caller?.uid || effectiveRole,
        reporterName: actorName,
        reporterRole: effectiveRole,
        category: "Emergency Notification",
        isEmergencyNotification: true,
        emergencyType: title,
        severity,
        emergencyStatus: "NEW",
        status: "NEW",
        clientId,
        clientName,
        branchId,
        notifiedRoles,
        description: message,
        watTimestamp: nowWat,
        createdAt: nowIso,
      });

      await adminDb.collection("notifications").add({
        type: "EMERGENCY_NOTIFICATION",
        severity,
        title,
        message: `${actorName} (${effectiveRole}) triggered an urgent alert for ${clientName}: ${message}`,
        text: `${title}: ${message}`,
        audience: "SUPERADMIN_COORDINATOR_RN",
        notifiedRoles,
        branchId,
        triggeredBy: actorName,
        triggeredByRole: effectiveRole,
        read: false,
        resolved: false,
        watTimestamp: nowWat,
        createdAt: nowIso,
      });
    } catch {
      // non-blocking if Firestore offline
    }

    // 3. Email Super Admin, Coordinators, and RN Supervisors via Zoho
    try {
      const origin = getAppOrigin(req);
      const staffEmails = db
        .prepare("SELECT email, full_name, role FROM users WHERE UPPER(role) IN ('ADMIN', 'RN') OR lower(email) = 'princewill.iwuoha@gmail.com'")
        .all() as any[];
      const uniqueTargets = new Map<string, { email: string; name: string; role: string }>();
      uniqueTargets.set("princewill.iwuoha@gmail.com", {
        email: "princewill.iwuoha@gmail.com",
        name: "Princewill Iwuoha (Super Admin)",
        role: "SUPERADMIN",
      });
      for (const s of staffEmails) {
        const em = String(s.email || "").trim().toLowerCase();
        if (em && em.includes("@") && !uniqueTargets.has(em)) {
          uniqueTargets.set(em, { email: em, name: s.full_name || em, role: s.role || "SUPERVISOR" });
        }
      }
      for (const t of uniqueTargets.values()) {
        void zohoMail.sendTemplateEmail({
          templateId: "emergency_alert",
          senderEmail: "superadmin@visitingangels.com.ng",
          toEmail: t.email,
          toName: t.name,
          eventType: "AGENCY_EMERGENCY_TRIGGERED",
          triggeredBy: actorName,
          variables: {
            full_name: actorName,
            rank: effectiveRole,
            staff_id: emergencyId,
            branch: inferVacsBranch(branchId),
            course_level: title,
            status_note: `${clientName}: ${message} (Notified: Super Admin, Coordinator, RN Supervisor)`,
            portal_link: `${origin}${t.role === "RN" ? "/admin/rm/security" : t.role === "ADMIN" ? "/admin/coordinator/security" : "/admin/superadmin/security"}`,
          },
        });
      }
    } catch {
      // non-blocking
    }

    res.status(201).json({
      success: true,
      emergencyId,
      notifiedRoles,
      watTimestamp: nowWat,
    });
  });

  // ========================================================================
  // VACS MULTI-ROLE RBAC, OVERSIGHT, SERVICE REPORT WORKFLOW & STATE REPORTS
  // ========================================================================
  app.get("/api/audit-logs", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!actor.isSuper && actor.role !== "SUPERADMIN") {
      return res.status(403).json({ error: "FORBIDDEN: Only Super Admin may inspect organization audit logs." });
    }
    const rows = db
      .prepare("SELECT * FROM system_audit_logs ORDER BY timestamp_iso DESC LIMIT 250")
      .all() as any[];
    res.json({
      logs: rows.map((r) => ({
        id: r.id,
        actorUid: r.actor_uid,
        admin: r.actor_email,
        actorRole: r.actor_role,
        action: r.action,
        details: r.details,
        targetId: r.target_id,
        state: r.state,
        branchId: r.branch_id,
        timestamp: r.timestamp_iso,
      })),
    });
  });

  app.post("/api/audit-logs", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    const body = req.body || {};
    const action = String(body.action || "SYSTEM_EVENT").trim().slice(0, 120);
    const details = String(body.details || "").trim().slice(0, 2000);
    if (!details) return res.status(400).json({ error: "Audit event details are required." });
    const targetId = String(body.targetId || "").trim().slice(0, 128);
    const branchId = String(body.branchId || actor.branchId || "owerri").toLowerCase();
    const state = normalizeServerState(body.state || actor.assignedState, branchId);
    recordServerAuditLog({ actor, action, details, targetId, state, branchId });
    try {
      await adminDb.collection("audit_logs").add({
        admin: actor.email,
        actorUid: actor.uid,
        actorRole: actor.role,
        action,
        details,
        targetId,
        state,
        branchId,
        timestamp: new Date().toISOString(),
      });
    } catch {
      // non-blocking on Starter Tier
    }
    res.status(201).json({ success: true });
  });

  app.post("/api/superadmin/users/:id/access", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!actor.isSuper && actor.role !== "SUPERADMIN") {
      return res.status(403).json({ error: "FORBIDDEN: Only Super Admin can assign roles, states, or suspend accounts." });
    }
    const targetId = String(req.params.id || "").trim();
    if (!targetId) return res.status(400).json({ error: "Target user ID is required." });

    const body = req.body || {};
    const allowedRoles = new Set(["ADMIN", "HR", "RN", "HM", "HEAD_MASTER", "CAREGIVER", "CLIENT", "PATIENT", "ACADEMY_STUDENT"]);
    const nextRole = body.role ? String(body.role).trim().toUpperCase() : undefined;
    if (nextRole && !allowedRoles.has(nextRole)) {
      return res.status(400).json({ error: "Unsupported role value." });
    }

    const existing = db.prepare("SELECT * FROM users WHERE id = ? OR lower(email) = ? LIMIT 1").get(targetId, String(body.email || "").toLowerCase()) as any;
    const targetEmail = String(existing?.email || body.email || "").toLowerCase().trim();
    if (targetEmail === "princewill.iwuoha@gmail.com" && (nextRole && nextRole !== "ADMIN" || body.status === "SUSPENDED")) {
      return res.status(403).json({ error: "Root Super Admin cannot be demoted or suspended." });
    }

    const branchId = body.branchId ? String(body.branchId).toLowerCase().trim() : String(existing?.branch_id || "owerri");
    const assignedState = body.assignedState
      ? normalizeServerState(String(body.assignedState), branchId)
      : normalizeServerState(existing?.assigned_state || branchId, branchId);
    const subRole = body.subRole ? String(body.subRole).trim().toUpperCase() : existing?.sub_role || null;
    const nextStatus = body.status ? String(body.status).trim().toUpperCase() : String(existing?.status || "ACTIVE");
    const assignedBeneficiaries = Array.isArray(body.assignedBeneficiaryIds)
      ? body.assignedBeneficiaryIds.map(String).slice(0, 200)
      : undefined;
    const assignedCaregivers = Array.isArray(body.assignedCaregiverIds)
      ? body.assignedCaregiverIds.map(String).slice(0, 200)
      : undefined;

    if (existing) {
      db.prepare(`
        UPDATE users
        SET role = COALESCE(?, role),
            status = ?,
            assigned_state = ?,
            branch_id = ?,
            sub_role = COALESCE(?, sub_role),
            assigned_beneficiaries_json = COALESCE(?, assigned_beneficiaries_json),
            assigned_caregivers_json = COALESCE(?, assigned_caregivers_json)
        WHERE id = ?
      `).run(
        nextRole || null,
        nextStatus,
        assignedState,
        branchId,
        subRole,
        assignedBeneficiaries ? JSON.stringify(assignedBeneficiaries) : null,
        assignedCaregivers ? JSON.stringify(assignedCaregivers) : null,
        existing.id
      );
    }

    try {
      await adminDb.collection("users").doc(targetId).set(
        {
          ...(nextRole ? { role: nextRole } : {}),
          ...(body.isSuper !== undefined ? { isSuper: Boolean(body.isSuper) } : {}),
          status: nextStatus,
          assignedState,
          assignedStates: [assignedState],
          branchId,
          ...(subRole ? { subRole } : {}),
          ...(assignedBeneficiaries ? { assignedBeneficiaryIds: assignedBeneficiaries } : {}),
          ...(assignedCaregivers ? { assignedCaregiverIds: assignedCaregivers } : {}),
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch {
      // client also updates Firestore when online
    }

    recordServerAuditLog({
      actor,
      action: "USER_ACCESS_UPDATED",
      details: `Updated access for ${targetEmail || targetId} — BEFORE: [role=${existing?.role || "NEW"}, state=${existing?.assigned_state || "UNKNOWN"}, status=${existing?.status || "UNKNOWN"}] → AFTER: [role=${nextRole || existing?.role || "unchanged"}, state=${assignedState}, status=${nextStatus}]`,
      targetId,
      state: assignedState,
      branchId,
    });

    res.json({
      success: true,
      userId: targetId,
      role: nextRole || existing?.role,
      assignedState,
      branchId,
      status: nextStatus,
    });
  });

  app.get("/api/reports/service", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!actor.isSuper && !["SUPERADMIN", "RN", "COORDINATOR", "ADMIN"].includes(actor.role)) {
      return res.status(403).json({ error: "FORBIDDEN" });
    }
    const rows = db.prepare("SELECT * FROM service_report_reviews ORDER BY updated_at_iso DESC").all() as any[];
    const filtered = actor.isSuper || actor.role === "SUPERADMIN" || actor.role === "RN"
      ? rows
      : rows.filter((r) => canCoordinatorAccessJurisdiction(actor, r.state, r.branch_id));
    res.json({
      reviews: filtered.map((r) => ({
        logId: r.log_id,
        reportStatus: r.report_status,
        state: r.state,
        branchId: r.branch_id,
        coordinatorReviewedBy: r.coordinator_reviewed_by,
        coordinatorReviewedAt: r.coordinator_reviewed_at,
        coordinatorNote: r.coordinator_note,
        rnReviewedBy: r.rn_reviewed_by,
        rnReviewedAt: r.rn_reviewed_at,
        rnNote: r.rn_note,
        correctionReason: r.correction_reason,
        updatedAtIso: r.updated_at_iso,
      })),
    });
  });

  app.post("/api/reports/service/:logId/coordinator-review", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!actor.isSuper && !["SUPERADMIN", "COORDINATOR", "ADMIN"].includes(actor.role)) {
      return res.status(403).json({ error: "FORBIDDEN: Only a State Coordinator or Super Admin can perform preliminary routing." });
    }

    const logId = String(req.params.logId || "").trim();
    const body = req.body || {};
    const requestedStatus = String(body.reportStatus || body.decision || "COORDINATOR_REVIEWED").toUpperCase();
    if (!actor.isSuper && actor.role !== "SUPERADMIN" && ["RN_APPROVED", "REJECTED", "RETURNED_FOR_CORRECTION"].includes(requestedStatus)) {
      return res.status(403).json({
        error: "FORBIDDEN: State Coordinators cannot issue final RN approval or rejection. Route report to RN Oversight instead.",
      });
    }

    const branchId = String(body.branchId || actor.branchId || "owerri").toLowerCase();
    const state = normalizeServerState(body.state, branchId);
    if (!actor.isSuper && actor.role !== "SUPERADMIN" && !canCoordinatorAccessJurisdiction(actor, state, branchId)) {
      return res.status(403).json({ error: `FORBIDDEN: Report belongs to ${state}, outside your jurisdiction (${actor.assignedState}).` });
    }

    const nowIso = new Date().toISOString();
    const coordinatorNote = String(body.note || body.coordinatorNote || "Reviewed by State Coordinator and routed to RN Oversight.").slice(0, 1000);

    db.prepare(`
      INSERT INTO service_report_reviews (
        log_id, report_status, state, branch_id, coordinator_reviewed_by, coordinator_reviewed_at, coordinator_note, updated_at_iso
      ) VALUES (?, 'COORDINATOR_REVIEWED', ?, ?, ?, ?, ?, ?)
      ON CONFLICT(log_id) DO UPDATE SET
        report_status = 'COORDINATOR_REVIEWED',
        state = COALESCE(excluded.state, service_report_reviews.state),
        branch_id = COALESCE(excluded.branch_id, service_report_reviews.branch_id),
        coordinator_reviewed_by = excluded.coordinator_reviewed_by,
        coordinator_reviewed_at = excluded.coordinator_reviewed_at,
        coordinator_note = excluded.coordinator_note,
        updated_at_iso = excluded.updated_at_iso
    `).run(logId, state, branchId, actor.fullName || actor.email, nowIso, coordinatorNote, nowIso);

    try {
      await adminDb.collection("care_logs").doc(logId).set(
        {
          reportStatus: "COORDINATOR_REVIEWED",
          coordinatorReviewedBy: actor.fullName || actor.email,
          coordinatorReviewedAt: nowIso,
          coordinatorNote,
          state,
          branchId,
        },
        { merge: true }
      );
    } catch {
      // non-blocking
    }

    recordServerAuditLog({
      actor,
      action: "SERVICE_REPORT_ROUTED_TO_RN",
      details: `Coordinator reviewed service report ${logId} (${state}) and routed to RN Oversight.`,
      targetId: logId,
      state,
      branchId,
    });

    res.json({ success: true, logId, reportStatus: "COORDINATOR_REVIEWED", state });
  });

  app.post("/api/reports/service/:logId/rn-decision", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!actor.isSuper && actor.role !== "RN" && actor.role !== "SUPERADMIN") {
      return res.status(403).json({
        error: "FORBIDDEN: Only Registered Nurses (RN Oversight) or Super Admin can approve, reject, or return service reports.",
      });
    }

    const logId = String(req.params.logId || "").trim();
    const body = req.body || {};
    const decision = String(body.decision || body.reportStatus || "").toUpperCase().trim();
    if (!["RN_APPROVED", "RETURNED_FOR_CORRECTION", "REJECTED"].includes(decision)) {
      return res.status(400).json({ error: "Decision must be RN_APPROVED, RETURNED_FOR_CORRECTION, or REJECTED." });
    }
    const rnNote = String(body.rnNote || body.note || "").trim().slice(0, 2000);
    const correctionReason = String(body.correctionReason || rnNote || "").trim().slice(0, 1000);
    if ((decision === "RETURNED_FOR_CORRECTION" || decision === "REJECTED") && !correctionReason) {
      return res.status(400).json({ error: "A clear non-medical review reason is required when returning or rejecting a report." });
    }

    const branchId = String(body.branchId || "owerri").toLowerCase();
    const state = normalizeServerState(body.state, branchId);
    const nowIso = new Date().toISOString();

    db.prepare(`
      INSERT INTO service_report_reviews (
        log_id, report_status, state, branch_id, rn_reviewed_by, rn_reviewed_at, rn_note, correction_reason, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(log_id) DO UPDATE SET
        report_status = excluded.report_status,
        rn_reviewed_by = excluded.rn_reviewed_by,
        rn_reviewed_at = excluded.rn_reviewed_at,
        rn_note = excluded.rn_note,
        correction_reason = excluded.correction_reason,
        updated_at_iso = excluded.updated_at_iso
    `).run(logId, decision, state, branchId, actor.fullName || actor.email, nowIso, rnNote, correctionReason, nowIso);

    try {
      await adminDb.collection("care_logs").doc(logId).set(
        {
          reportStatus: decision,
          rnReviewed: decision === "RN_APPROVED",
          rnReviewedBy: actor.fullName || actor.email,
          rnReviewedAt: nowIso,
          rnNote,
          ...(decision !== "RN_APPROVED" ? { rnCorrectionNote: correctionReason } : {}),
        },
        { merge: true }
      );
    } catch {
      // non-blocking
    }

    recordServerAuditLog({
      actor,
      action: `SERVICE_REPORT_${decision}`,
      details: `RN Oversight decision=${decision} on report ${logId}. Note: ${correctionReason || rnNote || "Approved"}`,
      targetId: logId,
      state,
      branchId,
    });

    res.json({ success: true, logId, reportStatus: decision });
  });

  app.delete("/api/reports/service/:logId", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!actor.isSuper && actor.role !== "SUPERADMIN") {
      return res.status(403).json({ error: "FORBIDDEN: Only Super Admin can delete care logs." });
    }
    const logId = String(req.params.logId || "").trim();
    if (!logId || logId.length > 160) {
      return res.status(400).json({ error: "Invalid log ID." });
    }
    db.prepare("DELETE FROM service_report_reviews WHERE log_id = ?").run(logId);
    try {
      await adminDb.collection("care_logs").doc(logId).delete();
    } catch {
      // client also deletes directly from Firestore under Super Admin rules
    }
    recordServerAuditLog({
      actor,
      action: "SERVICE_REPORT_DELETED",
      details: `Super Admin deleted care log/report ${logId}.`,
      targetId: logId,
    });
    res.json({ success: true, deletedLogId: logId });
  });

  app.post("/api/reports/service/bulk-delete", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!actor.isSuper && actor.role !== "SUPERADMIN") {
      return res.status(403).json({ error: "FORBIDDEN: Only Super Admin can bulk-delete care logs." });
    }
    const rawIds = Array.isArray(req.body?.logIds) ? req.body.logIds : [];
    const logIds = rawIds
      .map((id: unknown) => (typeof id === "string" ? id.trim() : ""))
      .filter((id: string) => id.length > 0 && id.length <= 160)
      .slice(0, 200);
    if (logIds.length === 0) {
      return res.status(400).json({ error: "Provide at least one valid log ID to delete." });
    }
    const delStmt = db.prepare("DELETE FROM service_report_reviews WHERE log_id = ?");
    const deleteTx = db.transaction((ids: string[]) => {
      for (const id of ids) delStmt.run(id);
    });
    deleteTx(logIds);
    for (const id of logIds) {
      try {
        await adminDb.collection("care_logs").doc(id).delete();
      } catch {
        // client deletes directly from Firestore as well
      }
    }
    recordServerAuditLog({
      actor,
      action: "SERVICE_REPORTS_BULK_DELETED",
      details: `Super Admin bulk-deleted ${logIds.length} care log(s).`,
      targetId: logIds[0],
    });
    res.json({ success: true, deletedCount: logIds.length });
  });

  app.get("/api/rn/observations", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!actor.isSuper && !["SUPERADMIN", "RN", "COORDINATOR", "ADMIN"].includes(actor.role)) {
      return res.status(403).json({ error: "FORBIDDEN" });
    }
    const rows = db.prepare("SELECT * FROM care_observations ORDER BY created_at_iso DESC LIMIT 200").all() as any[];
    const filtered = actor.isSuper || actor.role === "SUPERADMIN" || actor.role === "RN"
      ? rows
      : rows.filter((r) => canCoordinatorAccessJurisdiction(actor, r.state, r.branch_id));
    res.json({
      observations: filtered.map((r) => ({
        id: r.id,
        beneficiaryId: r.beneficiary_id,
        beneficiaryName: r.beneficiary_name,
        caregiverId: r.caregiver_id,
        caregiverName: r.caregiver_name,
        state: r.state,
        branchId: r.branch_id,
        category: r.category,
        severity: r.severity,
        observationNote: r.observation_note,
        correctiveAction: r.corrective_action,
        correctiveStatus: r.corrective_status,
        carePlanUpdateRecommended: Boolean(r.care_plan_update_recommended),
        recordedByUid: r.recorded_by_uid,
        recordedByName: r.recorded_by_name,
        createdAtIso: r.created_at_iso,
        updatedAtIso: r.updated_at_iso,
      })),
    });
  });

  app.post("/api/rn/observations", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!actor.isSuper && actor.role !== "RN" && actor.role !== "SUPERADMIN") {
      return res.status(403).json({ error: "FORBIDDEN: Only Registered Nurses (RN Oversight) or Super Admin can log RN care observations." });
    }
    const body = req.body || {};
    const beneficiaryId = String(body.beneficiaryId || "").trim();
    const beneficiaryName = String(body.beneficiaryName || "").trim();
    const observationNote = String(body.observationNote || "").trim();
    if (!beneficiaryId || !beneficiaryName || !observationNote) {
      return res.status(400).json({ error: "Beneficiary and observation note are required." });
    }

    const forbiddenMedical = /\b(prescribe|prescription|diagnos(e|is)|dosage\s+order|chemotherapy|surgery)\b/i;
    if (forbiddenMedical.test(observationNote)) {
      return res.status(400).json({
        error: "VACS operates strictly within non-medical home care scope. Remove medical diagnosis or prescription directives and record supportive care observations or external physician referral notes only.",
      });
    }

    const allowedCategories = new Set([
      "CARE_QUALITY",
      "COMFORT_SUPPORT",
      "MOBILITY_ASSIST",
      "HYDRATION_MEALS",
      "FAMILY_COMMUNICATION",
      "CAREGIVER_CONDUCT",
      "CARE_PLAN_UPDATE",
      "SAFETY_CONCERN",
    ]);
    const category = allowedCategories.has(String(body.category || "").toUpperCase())
      ? String(body.category).toUpperCase()
      : "CARE_QUALITY";
    const severity = ["LOW", "MEDIUM", "HIGH", "URGENT"].includes(String(body.severity || "").toUpperCase())
      ? String(body.severity).toUpperCase()
      : "LOW";
    const branchId = String(body.branchId || "owerri").toLowerCase();
    const state = normalizeServerState(body.state, branchId);
    const correctiveAction = String(body.correctiveAction || "").trim().slice(0, 1000);
    const correctiveStatus = correctiveAction ? "IN_PROGRESS" : "OPEN";
    const carePlanUpdateRecommended = Boolean(body.carePlanUpdateRecommended);
    const nowIso = new Date().toISOString();
    const id = `OBS-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    db.prepare(`
      INSERT INTO care_observations (
        id, beneficiary_id, beneficiary_name, caregiver_id, caregiver_name, state, branch_id,
        category, severity, observation_note, corrective_action, corrective_status,
        care_plan_update_recommended, recorded_by_uid, recorded_by_name, created_at_iso, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      beneficiaryId,
      beneficiaryName,
      String(body.caregiverId || ""),
      String(body.caregiverName || ""),
      state,
      branchId,
      category,
      severity,
      observationNote.slice(0, 2000),
      correctiveAction,
      correctiveStatus,
      carePlanUpdateRecommended ? 1 : 0,
      actor.uid,
      actor.fullName,
      nowIso,
      nowIso
    );

    const record = {
      id,
      beneficiaryId,
      beneficiaryName,
      caregiverId: String(body.caregiverId || ""),
      caregiverName: String(body.caregiverName || ""),
      state,
      branchId,
      category,
      severity,
      observationNote: observationNote.slice(0, 2000),
      correctiveAction,
      correctiveStatus,
      carePlanUpdateRecommended,
      recordedByUid: actor.uid,
      recordedByName: actor.fullName,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    try {
      await adminDb.collection("care_observations").doc(id).set(record);
    } catch {
      // non-blocking
    }

    recordServerAuditLog({
      actor,
      action: "RN_OBSERVATION_RECORDED",
      details: `RN recorded ${category} (${severity}) observation for ${beneficiaryName}.`,
      targetId: id,
      state,
      branchId,
    });

    res.status(201).json({ success: true, observation: record });
  });

  app.patch("/api/rn/observations/:id", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!actor.isSuper && actor.role !== "RN" && actor.role !== "SUPERADMIN") {
      return res.status(403).json({ error: "FORBIDDEN: Only RN Oversight or Super Admin can update corrective status." });
    }
    const id = String(req.params.id || "").trim();
    const existing = db.prepare("SELECT * FROM care_observations WHERE id = ?").get(id) as any;
    if (!existing) return res.status(404).json({ error: "Observation not found." });

    const body = req.body || {};
    const nextStatus = ["OPEN", "IN_PROGRESS", "COMPLETED"].includes(String(body.correctiveStatus || "").toUpperCase())
      ? String(body.correctiveStatus).toUpperCase()
      : String(existing.corrective_status);
    const nextAction = body.correctiveAction !== undefined ? String(body.correctiveAction).slice(0, 1000) : existing.corrective_action;
    const nowIso = new Date().toISOString();

    db.prepare(`
      UPDATE care_observations
      SET corrective_status = ?, corrective_action = ?, updated_at_iso = ?
      WHERE id = ?
    `).run(nextStatus, nextAction, nowIso, id);

    try {
      await adminDb.collection("care_observations").doc(id).set(
        { correctiveStatus: nextStatus, correctiveAction: nextAction, updatedAtIso: nowIso },
        { merge: true }
      );
    } catch {
      // non-blocking
    }

    recordServerAuditLog({
      actor,
      action: "RN_CORRECTIVE_ACTION_UPDATED",
      details: `Updated observation ${id} corrective status to ${nextStatus}.`,
      targetId: id,
      state: existing.state,
      branchId: existing.branch_id,
    });

    res.json({ success: true, id, correctiveStatus: nextStatus });
  });

  app.post("/api/rn/care-plan-review", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!actor.isSuper && actor.role !== "RN" && actor.role !== "SUPERADMIN") {
      return res.status(403).json({ error: "FORBIDDEN: Only Registered Nurses or Super Admin can review care plans." });
    }
    const body = req.body || {};
    const enrollmentId = String(body.enrollmentId || "").trim();
    const assessmentStatus = String(body.assessmentStatus || "READY_FOR_CARE").toUpperCase();
    const recommendedTier = String(body.recommendedTier || "").trim();
    const rnAssessmentNote = String(body.rnAssessmentNote || "").trim().slice(0, 1000);
    if (!enrollmentId || !rnAssessmentNote) {
      return res.status(400).json({ error: "Enrollment ID and non-medical care plan recommendation note are required." });
    }

    const nowIso = new Date().toISOString();
    const existing = db.prepare("SELECT * FROM client_enrollments WHERE id = ?").get(enrollmentId) as any;
    if (existing) {
      let payload: any = {};
      try {
        payload = JSON.parse(existing.payload_json || "{}");
      } catch {
        payload = {};
      }
      payload = {
        ...payload,
        assessmentStatus,
        recommendedTier: recommendedTier || payload.recommendedTier || existing.recommended_tier,
        rnAssessmentNote,
        rnReviewedBy: actor.fullName || actor.email,
        rnReviewedAt: nowIso,
      };
      db.prepare(`
        UPDATE client_enrollments
        SET assessment_status = ?, recommended_tier = ?, rn_assessment_note = ?, rn_reviewed_by = ?, rn_reviewed_at = ?, payload_json = ?
        WHERE id = ?
      `).run(
        assessmentStatus,
        payload.recommendedTier || null,
        rnAssessmentNote,
        actor.fullName || actor.email,
        nowIso,
        JSON.stringify(payload),
        enrollmentId
      );
    }

    try {
      await adminDb.collection("client_enrollments").doc(enrollmentId).set(
        {
          assessmentStatus,
          ...(recommendedTier ? { recommendedTier } : {}),
          rnAssessmentNote,
          rnReviewedBy: actor.fullName || actor.email,
          rnReviewedAt: nowIso,
        },
        { merge: true }
      );
    } catch {
      // non-blocking
    }

    recordServerAuditLog({
      actor,
      action: "RN_CARE_PLAN_REVIEWED",
      details: `RN reviewed care plan ${enrollmentId} (${assessmentStatus}).`,
      targetId: enrollmentId,
      state: normalizeServerState(existing?.state_lga || body.state, existing?.branch_id || "owerri"),
      branchId: existing?.branch_id || "owerri",
    });

    res.json({ success: true, enrollmentId, assessmentStatus });
  });

  app.get("/api/coordinator/state-reports", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!actor.isSuper && !["SUPERADMIN", "COORDINATOR", "ADMIN"].includes(actor.role)) {
      return res.status(403).json({ error: "FORBIDDEN: Only State Coordinators and Super Admin access state operational reports." });
    }
    const rows = db.prepare("SELECT * FROM state_operational_reports ORDER BY created_at_iso DESC LIMIT 200").all() as any[];
    const filtered = actor.isSuper || actor.role === "SUPERADMIN"
      ? rows
      : rows.filter((r) => canCoordinatorAccessJurisdiction(actor, r.state, r.branch_id));
    res.json({
      reports: filtered.map((r) => ({
        id: r.id,
        state: r.state,
        branchId: r.branch_id,
        reportPeriodType: r.report_period_type,
        periodLabel: r.period_label,
        coordinatorUid: r.coordinator_uid,
        coordinatorName: r.coordinator_name,
        totalClients: Number(r.total_clients || 0),
        activeBeneficiaries: Number(r.active_beneficiaries || 0),
        scheduledVisits: Number(r.scheduled_visits || 0),
        completedVisits: Number(r.completed_visits || 0),
        missedVisits: Number(r.missed_visits || 0),
        verifiedServiceHours: Number(r.verified_service_hours || 0),
        openIncidents: Number(r.open_incidents || 0),
        summary: r.summary,
        highlights: r.highlights,
        escalationsToSuperAdmin: r.escalations_to_super_admin,
        status: r.status,
        acknowledgedBy: r.acknowledged_by,
        acknowledgedAtIso: r.acknowledged_at_iso,
        createdAtIso: r.created_at_iso,
      })),
    });
  });

  app.post("/api/coordinator/state-reports", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!actor.isSuper && !["SUPERADMIN", "COORDINATOR", "ADMIN"].includes(actor.role)) {
      return res.status(403).json({ error: "FORBIDDEN: Only State Coordinators or Super Admin can submit state reports." });
    }

    const body = req.body || {};
    const branchId = String(body.branchId || actor.branchId || "owerri").toLowerCase();
    const targetState = normalizeServerState(body.state || actor.assignedState, branchId);
    if (!actor.isSuper && actor.role !== "SUPERADMIN" && !canCoordinatorAccessJurisdiction(actor, targetState, branchId)) {
      return res.status(403).json({
        error: `FORBIDDEN: You cannot submit a state report for ${targetState} from your assigned jurisdiction (${actor.assignedState}).`,
      });
    }

    const periodType = String(body.reportPeriodType || "WEEKLY").toUpperCase() === "MONTHLY" ? "MONTHLY" : "WEEKLY";
    const periodLabel = String(body.periodLabel || "").trim();
    const summary = String(body.summary || "").trim();
    if (!periodLabel || !summary) {
      return res.status(400).json({ error: "Period label and operational summary are required." });
    }

    const id = `STR-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const nowIso = new Date().toISOString();
    const report = {
      id,
      state: targetState,
      branchId,
      reportPeriodType: periodType,
      periodLabel: periodLabel.slice(0, 80),
      coordinatorUid: actor.uid,
      coordinatorName: actor.fullName || actor.email,
      totalClients: Number(body.totalClients || 0),
      activeBeneficiaries: Number(body.activeBeneficiaries || 0),
      scheduledVisits: Number(body.scheduledVisits || 0),
      completedVisits: Number(body.completedVisits || 0),
      missedVisits: Number(body.missedVisits || 0),
      verifiedServiceHours: Number(body.verifiedServiceHours || 0),
      openIncidents: Number(body.openIncidents || 0),
      summary: summary.slice(0, 2000),
      highlights: String(body.highlights || "").slice(0, 1000),
      escalationsToSuperAdmin: String(body.escalationsToSuperAdmin || "").slice(0, 1000),
      status: "SUBMITTED",
      createdAtIso: nowIso,
    };

    db.prepare(`
      INSERT INTO state_operational_reports (
        id, state, branch_id, report_period_type, period_label, coordinator_uid, coordinator_name,
        total_clients, active_beneficiaries, scheduled_visits, completed_visits, missed_visits,
        verified_service_hours, open_incidents, summary, highlights, escalations_to_super_admin, status, created_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SUBMITTED', ?)
    `).run(
      report.id,
      report.state,
      report.branchId,
      report.reportPeriodType,
      report.periodLabel,
      report.coordinatorUid,
      report.coordinatorName,
      report.totalClients,
      report.activeBeneficiaries,
      report.scheduledVisits,
      report.completedVisits,
      report.missedVisits,
      report.verifiedServiceHours,
      report.openIncidents,
      report.summary,
      report.highlights,
      report.escalationsToSuperAdmin,
      report.createdAtIso
    );

    try {
      await adminDb.collection("state_reports").doc(id).set(report);
    } catch {
      // non-blocking
    }

    recordServerAuditLog({
      actor,
      action: "STATE_OPERATIONAL_REPORT_SUBMITTED",
      details: `${report.state} ${report.reportPeriodType} report (${report.periodLabel}) submitted by ${report.coordinatorName}.`,
      targetId: id,
      state: report.state,
      branchId: report.branchId,
    });

    res.status(201).json({ success: true, report });
  });

  app.patch("/api/coordinator/state-reports/:id/acknowledge", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!actor.isSuper && actor.role !== "SUPERADMIN") {
      return res.status(403).json({ error: "FORBIDDEN: Only Super Admin can acknowledge state operational reports." });
    }
    const id = String(req.params.id || "").trim();
    const existing = db.prepare("SELECT * FROM state_operational_reports WHERE id = ?").get(id) as any;
    if (!existing) return res.status(404).json({ error: "State operational report not found." });

    const nowIso = new Date().toISOString();
    db.prepare(`
      UPDATE state_operational_reports
      SET status = 'ACKNOWLEDGED', acknowledged_by = ?, acknowledged_at_iso = ?
      WHERE id = ?
    `).run(actor.fullName || actor.email, nowIso, id);

    try {
      await adminDb.collection("state_reports").doc(id).set(
        { status: "ACKNOWLEDGED", acknowledgedBy: actor.fullName || actor.email, acknowledgedAtIso: nowIso },
        { merge: true }
      );
    } catch {
      // non-blocking
    }

    recordServerAuditLog({
      actor,
      action: "STATE_REPORT_ACKNOWLEDGED",
      details: `Super Admin acknowledged ${existing.state} operational report (${existing.period_label}).`,
      targetId: id,
      state: existing.state,
      branchId: existing.branch_id,
    });

    res.json({ success: true, id, status: "ACKNOWLEDGED" });
  });

  // ========================================================================
  // FAMILY & CLIENT PORTAL + SUPER ADMIN CLIENTS & FAMILIES CONSOLE APIS
  // ========================================================================

  const resolveFamilyScopeIds = (uid: string, email: string) => {
    const managerIds = new Set<string>([uid]);
    const beneficiaryIds = new Set<string>([uid]);
    const ownedBeneficiaries = db
      .prepare("SELECT id FROM beneficiaries WHERE family_manager_uid = ? OR recipient_uid = ?")
      .all(uid, uid) as Array<{ id: string }>;
    for (const b of ownedBeneficiaries) beneficiaryIds.add(b.id);
    const grants = db
      .prepare(
        "SELECT family_manager_uid, beneficiary_ids_json FROM family_access WHERE (member_uid = ? OR lower(invitee_email) = ?) AND status = 'ACCEPTED'"
      )
      .all(uid, email.toLowerCase()) as any[];
    for (const g of grants) {
      if (g.family_manager_uid) managerIds.add(g.family_manager_uid);
      try {
        const list = JSON.parse(g.beneficiary_ids_json || "[]");
        if (Array.isArray(list)) list.forEach((x: any) => beneficiaryIds.add(String(x)));
      } catch {}
    }
    return { managerIds: Array.from(managerIds), beneficiaryIds: Array.from(beneficiaryIds) };
  };

  app.get("/api/family/beneficiaries", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (actor.isSuper || actor.role === "SUPERADMIN" || actor.role === "HR" || actor.role === "RN") {
      const rows = db.prepare("SELECT payload_json FROM beneficiaries ORDER BY created_at DESC").all() as any[];
      return res.json({ beneficiaries: rows.map((r) => JSON.parse(r.payload_json)) });
    }
    if (actor.role === "COORDINATOR") {
      const rows = db.prepare("SELECT payload_json FROM beneficiaries WHERE lower(branch_id) = ? ORDER BY created_at DESC").all(actor.branchId) as any[];
      return res.json({ beneficiaries: rows.map((r) => JSON.parse(r.payload_json)) });
    }
    const { managerIds, beneficiaryIds } = resolveFamilyScopeIds(actor.uid, actor.email);
    const cleanActorEmail = String(actor.email || "").toLowerCase().trim();
    const rows = db
      .prepare(`SELECT payload_json FROM beneficiaries ORDER BY created_at DESC`)
      .all() as any[];
    const managerSet = new Set(managerIds);
    const beneficiarySet = new Set(beneficiaryIds);
    const scoped = rows
      .map((r) => JSON.parse(r.payload_json))
      .filter((b: any) =>
        managerSet.has(b.familyManagerUid) ||
        beneficiarySet.has(b.id) ||
        b.recipientUid === actor.uid ||
        b.careRecipientUid === actor.uid ||
        (cleanActorEmail && String(b.careRecipientEmail || "").toLowerCase().trim() === cleanActorEmail)
      );
    return res.json({ beneficiaries: scoped });
  });

  app.post("/api/family/beneficiaries/provision-account", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });

    const body = req.body || {};
    const fullName = String(body.fullName || "").trim().slice(0, 120);
    const recipientEmail = String(body.recipientEmail || body.email || "").toLowerCase().trim();
    const phone = String(body.phone || "").trim().slice(0, 40);
    const address = String(body.address || "").trim().slice(0, 240);
    const branchId = String(body.branchId || actor.branchId || "owerri").toLowerCase().trim();
    const state = normalizeServerState(body.state || branchId, branchId);
    const managerName = String(body.familyManagerName || actor.fullName || actor.email || "Your Family Care Manager").trim();

    if (!fullName || fullName.length < 2) {
      return res.status(400).json({ error: "Beneficiary full name is required." });
    }
    if (!recipientEmail || !recipientEmail.includes("@") || recipientEmail.length > 200) {
      return res.status(400).json({ error: "A valid care recipient email address is required." });
    }

    const existingEmail = db
      .prepare("SELECT id, email, username, must_change_password FROM users WHERE lower(email) = ? LIMIT 1")
      .get(recipientEmail) as any;

    const username = existingEmail?.username
      ? String(existingEmail.username).trim()
      : generateUniqueFirstNameUsername(fullName);
    const tempPassword = generateReadableTempPassword();
    const hashedPassword = hashStoredPassword(tempPassword);
    const accountId = existingEmail?.id || `rec_${crypto.randomBytes(8).toString("hex")}`;
    const nowIso = new Date().toISOString();

    if (existingEmail) {
      db.prepare(`
        UPDATE users
        SET username = ?,
            password = ?,
            full_name = ?,
            phone = COALESCE(NULLIF(?, ''), phone),
            address = COALESCE(NULLIF(?, ''), address),
            role = 'CLIENT',
            sub_role = 'CARE_RECIPIENT',
            status = 'ACTIVE',
            account_status = 'ACTIVE',
            branch_id = ?,
            assigned_state = ?,
            must_change_password = 1,
            family_manager_uid = ?
        WHERE id = ?
      `).run(
        username,
        hashedPassword,
        fullName,
        phone,
        address,
        branchId,
        state,
        actor.uid,
        existingEmail.id
      );
    } else {
      db.prepare(`
        INSERT INTO users (
          id, email, password, role, full_name, phone, address, tier, status, account_status,
          assigned_state, branch_id, sub_role, username, must_change_password, family_manager_uid, created_at
        ) VALUES (?, ?, ?, 'CLIENT', ?, ?, ?, 'TIER_1', 'ACTIVE', 'ACTIVE', ?, ?, 'CARE_RECIPIENT', ?, 1, ?, ?)
      `).run(
        accountId,
        recipientEmail,
        hashedPassword,
        fullName,
        phone,
        address,
        state,
        branchId,
        username,
        actor.uid,
        nowIso
      );
    }

    const emailResult = await zohoMail.sendTemplateEmail({
      templateId: "care_recipient_credentials",
      senderEmail: "info@visitingangels.com.ng",
      toEmail: recipientEmail,
      toName: fullName,
      eventType: "CARE_RECIPIENT_CREDENTIALS_ISSUED",
      triggeredBy: actor.email || actor.uid,
      variables: {
        full_name: fullName,
        username,
        email: recipientEmail,
        temp_password: tempPassword,
        manager_name: managerName,
        branch: inferVacsBranch(branchId),
        portal_link: `${getAppOrigin(req)}/client-login`,
      },
    });

    recordServerAuditLog({
      actor,
      action: "CARE_RECIPIENT_ACCOUNT_GENERATED",
      details: `Auto-generated Care Recipient username (${username}) for ${fullName} <${recipientEmail}>; email ${emailResult.status}`,
      targetId: accountId,
      state,
      branchId,
    });

    return res.status(201).json({
      success: true,
      accountId,
      username,
      email: recipientEmail,
      tempPassword,
      mustChangePassword: true,
      emailResult,
    });
  });

  app.post("/api/family/beneficiaries", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    const body = req.body || {};
    const fullName = String(body.fullName || "").trim();
    if (!fullName) return res.status(400).json({ error: "Care recipient full name is required." });

    const isStaff = actor.isSuper || ["SUPERADMIN", "COORDINATOR", "HR", "RN"].includes(actor.role);
    const familyManagerUid = isStaff && body.familyManagerUid ? String(body.familyManagerUid).trim() : actor.uid;
    const nowIso = new Date().toISOString();
    const id = String(body.id || `BEN-${Date.now()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`).replace(/[^a-zA-Z0-9_\-]/g, "");
    const accountRef = String(body.accountRef || `VACS-${id.slice(-6).toUpperCase()}`);
    const branchId = String(body.branchId || actor.branchId || "owerri").toLowerCase().trim();
    const state = normalizeServerState(body.state || body.stateLga || branchId, branchId);
    const resolvedRecipientUid = String(body.careRecipientUid || body.recipientUid || "").trim();

    const record = {
      id,
      accountRef,
      familyManagerUid,
      familyManagerName: String(body.familyManagerName || actor.fullName || actor.email),
      familyManagerEmail: String(body.familyManagerEmail || actor.email),
      recipientUid: resolvedRecipientUid,
      careRecipientUid: resolvedRecipientUid,
      careRecipientEmail: String(body.careRecipientEmail || "").toLowerCase().trim(),
      careRecipientUsername: String(body.careRecipientUsername || "").toLowerCase().trim(),
      fullName,
      relationship: String(body.relationship || "Parent").trim(),
      age: String(body.age || "").trim(),
      gender: String(body.gender || "").trim(),
      phone: String(body.phone || "").trim(),
      address: String(body.address || "").trim(),
      landmark: String(body.landmark || "").trim(),
      stateLga: String(body.stateLga || state).trim(),
      state,
      branchId,
      serviceTier: String(body.serviceTier || "TIER_2").trim(),
      serviceTierLabel: String(body.serviceTierLabel || "Tier 2: Assisted Daily Living").trim(),
      preferredSchedule: String(body.preferredSchedule || "Morning Care (8:00 AM - 4:00 PM)").trim(),
      status: String(body.status || "PENDING_ONBOARDING").trim().toUpperCase(),
      carePlanNotes: String(body.carePlanNotes || "").trim(),
      requestedActivities: Array.isArray(body.requestedActivities) ? body.requestedActivities : ["Personal Care Support", "Meal Assistance", "Companionship"],
      assignedCaregiverId: String(body.assignedCaregiverId || "").trim(),
      assignedCaregiverName: String(body.assignedCaregiverName || "").trim(),
      assignedCoordinatorId: String(body.assignedCoordinatorId || "").trim(),
      assignedCoordinatorName: String(body.assignedCoordinatorName || "").trim(),
      assignedRnId: String(body.assignedRnId || "").trim(),
      assignedRnName: String(body.assignedRnName || "").trim(),
      commencementDate: String(body.commencementDate || nowIso.slice(0, 10)),
      creditBalanceNgn: Number(body.creditBalanceNgn || 0),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.prepare(`
      INSERT OR REPLACE INTO beneficiaries (
        id, account_ref, family_manager_uid, recipient_uid, full_name, relationship, phone, address,
        state, branch_id, service_tier, status, assigned_caregiver_id, assigned_caregiver_name,
        assigned_coordinator_id, assigned_coordinator_name, assigned_rn_id, assigned_rn_name,
        credit_balance_ngn, payload_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, accountRef, familyManagerUid, record.recipientUid, fullName, record.relationship, record.phone,
      record.address, state, branchId, record.serviceTier, record.status, record.assignedCaregiverId,
      record.assignedCaregiverName, record.assignedCoordinatorId, record.assignedCoordinatorName,
      record.assignedRnId, record.assignedRnName, record.creditBalanceNgn, JSON.stringify(record), nowIso, nowIso
    );

    if (resolvedRecipientUid) {
      try {
        db.prepare("UPDATE users SET beneficiary_id = ? WHERE id = ? OR lower(email) = ?")
          .run(id, resolvedRecipientUid, record.careRecipientEmail || "");
      } catch {
        // non-blocking link
      }
    }

    try {
      await adminDb.collection("beneficiaries").doc(id).set(record, { merge: true });
      await adminDb.collection("clients").doc(id).set({
        id,
        uid: familyManagerUid,
        familyManagerUid,
        recipientUid: record.recipientUid || null,
        careRecipientUid: record.careRecipientUid || null,
        accountRef,
        fullName,
        name: fullName,
        relationship: record.relationship,
        phone: record.phone,
        address: record.address,
        state,
        stateLga: record.stateLga,
        branchId,
        tier: record.serviceTier,
        serviceTier: record.serviceTier,
        serviceTierLabel: record.serviceTierLabel,
        status: record.status,
        assignedCaregiverId: record.assignedCaregiverId || null,
        assignedCaregiverName: record.assignedCaregiverName || null,
        assignedCoordinatorId: record.assignedCoordinatorId || null,
        assignedCoordinatorName: record.assignedCoordinatorName || null,
        assignedRnId: record.assignedRnId || null,
        assignedRnName: record.assignedRnName || null,
        carePlanNotes: record.carePlanNotes,
        requestedActivities: record.requestedActivities,
        commencementDate: record.commencementDate,
        creditBalanceNgn: record.creditBalanceNgn,
        createdAt: nowIso,
        updatedAt: nowIso,
      }, { merge: true });
    } catch {
      // client handles Firestore fallback
    }

    recordServerAuditLog({
      actor,
      action: "BENEFICIARY_CREATED",
      details: `Added care recipient ${fullName} (${accountRef}) under family manager ${familyManagerUid}`,
      targetId: id,
      state,
      branchId,
    });

    res.status(201).json({ success: true, beneficiary: record });
  });

  app.post("/api/superadmin/clients", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor || (!actor.isSuper && actor.role !== "SUPERADMIN" && actor.role !== "HR" && actor.role !== "COORDINATOR")) {
      return res.status(403).json({ error: "FORBIDDEN: Only authorized administrators can register new client accounts." });
    }
    const body = req.body || {};
    const fullName = String(body.fullName || body.primaryContactName || "").trim();
    const email = String(body.email || "").toLowerCase().trim();
    const phone = String(body.phone || "").trim();
    if (!fullName || !email) {
      return res.status(400).json({ error: "Primary contact name and email address are required." });
    }
    const password = String(body.password || "VacsFamily@2026").trim();
    const branchId = String(body.branchId || actor.branchId || "owerri").toLowerCase().trim();
    const state = normalizeServerState(body.state || body.stateLga || branchId, branchId);
    const nowIso = new Date().toISOString();

    let authUid = "";
    try {
      const created = await gdAdmin.auth().createUser({ email, password: password.length >= 6 ? password : "VacsFamily@2026", displayName: fullName });
      authUid = created.uid;
    } catch (err: any) {
      if (err?.code === "auth/email-already-exists") {
        try {
          const ex = await gdAdmin.auth().getUserByEmail(email);
          authUid = ex.uid;
        } catch {
          authUid = `fam_${email.replace(/[^a-z0-9]/g, "_").slice(0, 32)}_${Date.now().toString(36)}`;
        }
      } else {
        authUid = `fam_${email.replace(/[^a-z0-9]/g, "_").slice(0, 32)}_${Date.now().toString(36)}`;
      }
    }

    const accountRef = `VACS-${authUid.slice(-6).toUpperCase()}`;
    const userPayload = {
      uid: authUid,
      email,
      fullName,
      phone,
      address: String(body.address || "").trim(),
      role: "CLIENT",
      subRole: "FAMILY_CARE_MANAGER",
      branchId,
      assignedState: state,
      state,
      accountRef,
      status: String(body.status || "active").toLowerCase(),
      serviceTier: String(body.serviceTier || "TIER_2"),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.prepare(`
      INSERT INTO users (id, email, password, role, full_name, phone, address, tier, status, account_status, assigned_state, branch_id, sub_role)
      VALUES (?, ?, ?, 'CLIENT', ?, ?, ?, ?, 'ACTIVE', 'ACTIVE', ?, ?, 'FAMILY_CARE_MANAGER')
      ON CONFLICT(id) DO UPDATE SET
        email = excluded.email, full_name = excluded.full_name, phone = excluded.phone,
        address = excluded.address, assigned_state = excluded.assigned_state, branch_id = excluded.branch_id
    `).run(authUid, email, password, fullName, phone, userPayload.address, userPayload.serviceTier, state, branchId);

    const beneficiaryName = String(body.beneficiaryName || fullName).trim();
    const beneficiaryId = `BEN-${Date.now()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const beneficiary = {
      id: beneficiaryId,
      accountRef,
      familyManagerUid: authUid,
      familyManagerName: fullName,
      familyManagerEmail: email,
      fullName: beneficiaryName,
      relationship: String(body.relationship || "Parent").trim(),
      phone,
      address: userPayload.address,
      state,
      stateLga: String(body.stateLga || state),
      branchId,
      serviceTier: userPayload.serviceTier,
      serviceTierLabel: String(body.serviceTierLabel || "Tier 2: Assisted Daily Living"),
      status: String(body.serviceStatus || "PENDING_ONBOARDING").toUpperCase(),
      commencementDate: String(body.commencementDate || nowIso.slice(0, 10)),
      creditBalanceNgn: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.prepare(`
      INSERT OR REPLACE INTO beneficiaries (
        id, account_ref, family_manager_uid, recipient_uid, full_name, relationship, phone, address,
        state, branch_id, service_tier, status, credit_balance_ngn, payload_json, created_at, updated_at
      ) VALUES (?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
    `).run(
      beneficiaryId, accountRef, authUid, beneficiaryName, beneficiary.relationship, phone,
      userPayload.address, state, branchId, beneficiary.serviceTier, beneficiary.status,
      JSON.stringify(beneficiary), nowIso, nowIso
    );

    try {
      await adminDb.collection("users").doc(authUid).set(userPayload, { merge: true });
      await adminDb.collection("beneficiaries").doc(beneficiaryId).set(beneficiary, { merge: true });
      await adminDb.collection("clients").doc(beneficiaryId).set({
        ...beneficiary,
        uid: authUid,
        name: beneficiaryName,
        email,
        tier: beneficiary.serviceTier,
      }, { merge: true });
    } catch {}

    recordServerAuditLog({
      actor,
      action: "CLIENT_ACCOUNT_CREATED",
      details: `Created client family account ${fullName} (${email}) with initial care recipient ${beneficiaryName}`,
      targetId: authUid,
      state,
      branchId,
    });

    res.status(201).json({ success: true, user: userPayload, beneficiary });
  });

  app.get("/api/family/access", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (actor.isSuper || ["SUPERADMIN", "HR", "COORDINATOR"].includes(actor.role)) {
      const rows = db.prepare("SELECT payload_json FROM family_access ORDER BY created_at DESC").all() as any[];
      return res.json({ accessList: rows.map((r) => JSON.parse(r.payload_json)) });
    }
    const rows = db
      .prepare("SELECT payload_json FROM family_access WHERE family_manager_uid = ? OR member_uid = ? OR lower(invitee_email) = ? ORDER BY created_at DESC")
      .all(actor.uid, actor.uid, actor.email) as any[];
    return res.json({ accessList: rows.map((r) => JSON.parse(r.payload_json)) });
  });

  app.post("/api/family/access/invite", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    const body = req.body || {};
    const inviteeEmail = String(body.inviteeEmail || "").toLowerCase().trim();
    const inviteeName = String(body.inviteeName || "").trim();
    if (!inviteeEmail || !inviteeName) {
      return res.status(400).json({ error: "Invitee name and email address are required." });
    }
    const isStaff = actor.isSuper || ["SUPERADMIN", "HR", "COORDINATOR"].includes(actor.role);
    const familyManagerUid = isStaff && body.familyManagerUid ? String(body.familyManagerUid).trim() : actor.uid;
    const nowIso = new Date().toISOString();
    const id = `FAM-${Date.now()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const verificationCode = `VACS-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const beneficiaryIds = Array.isArray(body.beneficiaryIds) ? body.beneficiaryIds.map(String) : [];
    const beneficiaryNames = Array.isArray(body.beneficiaryNames) ? body.beneficiaryNames.map(String) : [];
    const accessRole = ["FAMILY_CARE_MANAGER", "CARE_RECIPIENT", "AUTHORIZED_VIEWER"].includes(String(body.accessRole || "").toUpperCase())
      ? String(body.accessRole).toUpperCase()
      : "AUTHORIZED_VIEWER";

    const record = {
      id,
      familyManagerUid,
      familyAccountName: String(body.familyAccountName || actor.fullName || actor.email),
      beneficiaryIds,
      beneficiaryNames,
      inviteeEmail,
      inviteeName,
      inviteePhone: String(body.inviteePhone || "").trim(),
      relationship: String(body.relationship || "Family Member").trim(),
      accessRole,
      permissions: body.permissions || {},
      verificationCode,
      identityVerified: false,
      status: "PENDING",
      memberUid: "",
      invitedByUid: actor.uid,
      invitedByName: actor.fullName || actor.email,
      invitedAtIso: nowIso,
      auditHistory: [
        {
          timestampIso: nowIso,
          actor: actor.fullName || actor.email,
          action: "INVITATION_SENT",
          detail: `Invited ${inviteeName} (${inviteeEmail}) as ${accessRole.replace(/_/g, " ")}.`,
        },
      ],
    };

    db.prepare(`
      INSERT INTO family_access (
        id, family_manager_uid, invitee_email, invitee_name, relationship, access_role,
        beneficiary_ids_json, permissions_json, verification_code, identity_verified, status,
        member_uid, payload_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'PENDING', '', ?, ?, ?)
    `).run(
      id, familyManagerUid, inviteeEmail, inviteeName, record.relationship, accessRole,
      JSON.stringify(beneficiaryIds), JSON.stringify(record.permissions), verificationCode,
      JSON.stringify(record), nowIso, nowIso
    );

    try {
      await adminDb.collection("family_access").doc(id).set(record, { merge: true });
      await adminDb.collection("notifications").add({
        type: "FAMILY_INVITATION",
        severity: "LOW",
        title: "Family Care Access Invitation",
        message: `${record.invitedByName} invited ${inviteeName} to access VACS care records. Verification code: ${verificationCode}.`,
        userId: familyManagerUid,
        read: false,
        createdAt: nowIso,
      });
    } catch {}

    recordServerAuditLog({
      actor,
      action: "FAMILY_ACCESS_INVITED",
      details: `Invited ${inviteeEmail} (${accessRole}) for beneficiaries ${beneficiaryIds.join(", ")}`,
      targetId: id,
    });

    res.status(201).json({ success: true, access: record });
  });

  app.post("/api/family/access/accept", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    const verificationCode = String(req.body?.verificationCode || "").trim().toUpperCase();
    if (!verificationCode) return res.status(400).json({ error: "Verification code is required." });

    const row = db
      .prepare("SELECT * FROM family_access WHERE verification_code = ? AND status = 'PENDING' LIMIT 1")
      .get(verificationCode) as any;
    if (!row) return res.status(404).json({ error: "Invitation not found or already processed." });
    if (row.invitee_email.toLowerCase() !== actor.email.toLowerCase() && !actor.isSuper) {
      return res.status(403).json({ error: "This invitation is bound to a different email address." });
    }

    const nowIso = new Date().toISOString();
    const record = JSON.parse(row.payload_json);
    record.status = "ACCEPTED";
    record.identityVerified = true;
    record.memberUid = actor.uid;
    record.acceptedAtIso = nowIso;
    record.auditHistory = [
      ...(record.auditHistory || []),
      {
        timestampIso: nowIso,
        actor: actor.fullName || actor.email,
        action: "INVITATION_ACCEPTED",
        detail: `Verified identity and accepted ${record.accessRole.replace(/_/g, " ")} access.`,
      },
    ];

    db.prepare(
      "UPDATE family_access SET status = 'ACCEPTED', identity_verified = 1, member_uid = ?, payload_json = ?, updated_at = ? WHERE id = ?"
    ).run(actor.uid, JSON.stringify(record), nowIso, row.id);

    try {
      await adminDb.collection("family_access").doc(row.id).set(record, { merge: true });
      await adminDb.collection("users").doc(actor.uid).set({
        role: "CLIENT",
        subRole: record.accessRole === "CARE_RECIPIENT" ? "CARE_RECIPIENT" : "FAMILY_CARE_MANAGER",
        familyManagerUid: record.familyManagerUid,
        updatedAt: nowIso,
      }, { merge: true });
    } catch {}

    res.json({ success: true, access: record });
  });

  app.post("/api/family/access/:id/revoke", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    const id = String(req.params.id || "").trim();
    const row = db.prepare("SELECT * FROM family_access WHERE id = ?").get(id) as any;
    if (!row) return res.status(404).json({ error: "Access record not found." });
    if (row.family_manager_uid !== actor.uid && !actor.isSuper && actor.role !== "HR") {
      return res.status(403).json({ error: "FORBIDDEN: Only the primary Family Care Manager or Super Admin may revoke access." });
    }
    const nowIso = new Date().toISOString();
    const record = JSON.parse(row.payload_json);
    record.status = "REVOKED";
    record.revokedAtIso = nowIso;
    record.revokedByName = actor.fullName || actor.email;
    record.auditHistory = [
      ...(record.auditHistory || []),
      {
        timestampIso: nowIso,
        actor: actor.fullName || actor.email,
        action: "ACCESS_REVOKED",
        detail: `Revoked access for ${record.inviteeName} (${record.inviteeEmail}).`,
      },
    ];
    db.prepare("UPDATE family_access SET status = 'REVOKED', payload_json = ?, updated_at = ? WHERE id = ?")
      .run(JSON.stringify(record), nowIso, id);
    try {
      await adminDb.collection("family_access").doc(id).set(record, { merge: true });
    } catch {}
    recordServerAuditLog({ actor, action: "FAMILY_ACCESS_REVOKED", details: `Revoked family access ${id}`, targetId: id });
    res.json({ success: true, access: record });
  });

  app.get("/api/support-tickets", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (actor.isSuper || ["SUPERADMIN", "HR", "RN"].includes(actor.role)) {
      const rows = db.prepare("SELECT payload_json FROM support_tickets ORDER BY updated_at DESC").all() as any[];
      return res.json({ tickets: rows.map((r) => JSON.parse(r.payload_json)) });
    }
    if (actor.role === "COORDINATOR") {
      const rows = db.prepare("SELECT payload_json FROM support_tickets WHERE lower(branch_id) = ? ORDER BY updated_at DESC").all(actor.branchId) as any[];
      return res.json({ tickets: rows.map((r) => JSON.parse(r.payload_json)) });
    }
    const { managerIds, beneficiaryIds } = resolveFamilyScopeIds(actor.uid, actor.email);
    const mPh = managerIds.map(() => "?").join(",");
    const bPh = beneficiaryIds.map(() => "?").join(",");
    const rows = db
      .prepare(`SELECT payload_json FROM support_tickets WHERE family_manager_uid IN (${mPh}) OR beneficiary_id IN (${bPh}) ORDER BY updated_at DESC`)
      .all(...managerIds, ...beneficiaryIds) as any[];
    return res.json({ tickets: rows.map((r) => JSON.parse(r.payload_json)) });
  });

  app.post("/api/support-tickets", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    const body = req.body || {};
    const subject = String(body.subject || "").trim();
    const description = String(body.description || "").trim();
    if (!subject || !description) return res.status(400).json({ error: "Subject and description are required." });

    const nowIso = new Date().toISOString();
    const id = `TKT-${Date.now()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const ticketNumber = `VACS-SUP-${String(Date.now()).slice(-5)}`;
    const branchId = String(body.branchId || actor.branchId || "owerri").toLowerCase();
    const state = normalizeServerState(body.state || branchId, branchId);
    const ticket = {
      id,
      ticketNumber,
      familyManagerUid: String(body.familyManagerUid || actor.uid),
      beneficiaryId: String(body.beneficiaryId || actor.uid),
      beneficiaryName: String(body.beneficiaryName || actor.fullName || "Care Recipient"),
      createdByUid: actor.uid,
      createdByName: actor.fullName || actor.email,
      createdByRole: actor.role,
      category: String(body.category || "GENERAL_INQUIRY").toUpperCase(),
      subject,
      description,
      requestedDate: String(body.requestedDate || ""),
      requestedTimeSlot: String(body.requestedTimeSlot || ""),
      priority: String(body.priority || "MEDIUM").toUpperCase(),
      status: "OPEN",
      branchId,
      state,
      responses: [],
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    db.prepare(`
      INSERT INTO support_tickets (
        id, ticket_number, family_manager_uid, beneficiary_id, beneficiary_name, category,
        subject, description, priority, status, branch_id, state, payload_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?, ?, ?, ?)
    `).run(
      id, ticketNumber, ticket.familyManagerUid, ticket.beneficiaryId, ticket.beneficiaryName,
      ticket.category, subject, description, ticket.priority, branchId, state, JSON.stringify(ticket), nowIso, nowIso
    );

    try {
      await adminDb.collection("support_tickets").doc(id).set(ticket, { merge: true });
      await adminDb.collection("notifications").add({
        type: "SUPPORT_TICKET",
        severity: ticket.priority === "URGENT" ? "HIGH" : "LOW",
        title: `New ${ticket.category.replace(/_/g, " ")}: ${subject}`,
        message: `${ticket.createdByName} submitted ${ticketNumber} for ${ticket.beneficiaryName}.`,
        branchId,
        read: false,
        createdAt: nowIso,
      });
    } catch {}

    res.status(201).json({ success: true, ticket });
  });

  app.post("/api/support-tickets/:id/reply", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    const id = String(req.params.id || "").trim();
    const row = db.prepare("SELECT * FROM support_tickets WHERE id = ?").get(id) as any;
    if (!row) return res.status(404).json({ error: "Support ticket not found." });
    const bodyText = String(req.body?.body || "").trim();
    if (!bodyText) return res.status(400).json({ error: "Response text is required." });

    const nowIso = new Date().toISOString();
    const ticket = JSON.parse(row.payload_json);
    const reply = {
      id: `REP-${Date.now()}`,
      senderUid: actor.uid,
      senderName: actor.fullName || actor.email,
      senderRole: actor.role,
      body: bodyText,
      createdAtIso: nowIso,
    };
    ticket.responses = [...(ticket.responses || []), reply];
    ticket.updatedAtIso = nowIso;
    if (req.body?.status) {
      ticket.status = String(req.body.status).toUpperCase();
    } else if (actor.isSuper || ["COORDINATOR", "RN", "HR"].includes(actor.role)) {
      ticket.status = ticket.status === "OPEN" ? "IN_PROGRESS" : ticket.status;
    }

    db.prepare("UPDATE support_tickets SET status = ?, payload_json = ?, updated_at = ? WHERE id = ?")
      .run(ticket.status, JSON.stringify(ticket), nowIso, id);
    try {
      await adminDb.collection("support_tickets").doc(id).set(ticket, { merge: true });
      await adminDb.collection("notifications").add({
        type: "SUPPORT_TICKET_RESPONSE",
        severity: "LOW",
        title: `Update on ${ticket.ticketNumber}`,
        message: `${reply.senderName}: ${bodyText.slice(0, 140)}`,
        userId: ticket.familyManagerUid,
        read: false,
        createdAt: nowIso,
      });
    } catch {}
    res.json({ success: true, ticket });
  });

  app.post("/api/care-logs/:id/feedback", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    const logId = String(req.params.id || "").trim();
    const feedbackText = String(req.body?.feedback || "").trim().slice(0, 1000);
    if (!feedbackText) return res.status(400).json({ error: "Feedback text is required." });
    const nowIso = new Date().toISOString();
    try {
      await adminDb.collection("care_logs").doc(logId).set({
        clientFeedback: feedbackText,
        clientFeedbackBy: actor.fullName || actor.email,
        clientFeedbackAt: nowIso,
      }, { merge: true });
    } catch {}
    res.json({ success: true, logId, clientFeedback: feedbackText, clientFeedbackAt: nowIso });
  });

  app.get("/api/transport-requests", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (actor.isSuper || ["SUPERADMIN", "HR"].includes(actor.role)) {
      const rows = db.prepare("SELECT payload_json FROM transport_requests ORDER BY updated_at DESC").all() as any[];
      return res.json({ requests: rows.map((r) => JSON.parse(r.payload_json)) });
    }
    if (actor.role === "COORDINATOR") {
      const rows = db.prepare("SELECT payload_json FROM transport_requests WHERE lower(branch_id) = ? ORDER BY updated_at DESC").all(actor.branchId) as any[];
      return res.json({ requests: rows.map((r) => JSON.parse(r.payload_json)) });
    }
    return res.status(403).json({ error: "FORBIDDEN" });
  });

  app.post("/api/transport-requests", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor || (!actor.isSuper && !["SUPERADMIN", "COORDINATOR", "RN", "HR"].includes(actor.role))) {
      return res.status(403).json({ error: "FORBIDDEN" });
    }
    const body = req.body || {};
    const originState = String(body.originState || "").trim();
    const destinationState = String(body.destinationState || "").trim();
    const purpose = String(body.purpose || "").trim();
    if (!originState || !destinationState || !purpose) {
      return res.status(400).json({ error: "Origin state, destination state, and purpose are required." });
    }
    const nowIso = new Date().toISOString();
    const id = `TRN-${Date.now()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const requestNumber = `VACS-TRN-${String(Date.now()).slice(-5)}`;
    const branchId = String(body.branchId || actor.branchId || "owerri").toLowerCase();
    const record = {
      id,
      requestNumber,
      clientId: String(body.clientId || ""),
      clientName: String(body.clientName || ""),
      beneficiaryId: String(body.beneficiaryId || body.clientId || ""),
      beneficiaryName: String(body.beneficiaryName || body.clientName || ""),
      originState,
      destinationState,
      purpose,
      estimatedFeeNgn: Math.max(0, Number(body.estimatedFeeNgn || 0)),
      status: "PENDING_REVIEW",
      requestedBy: actor.fullName || actor.email,
      branchId,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    db.prepare(`
      INSERT INTO transport_requests (
        id, request_number, client_id, client_name, beneficiary_id, origin_state, destination_state,
        purpose, estimated_fee_ngn, status, branch_id, payload_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_REVIEW', ?, ?, ?, ?)
    `).run(
      id, requestNumber, record.clientId, record.clientName, record.beneficiaryId, originState,
      destinationState, purpose, record.estimatedFeeNgn, branchId, JSON.stringify(record), nowIso, nowIso
    );
    try {
      await adminDb.collection("transport_requests").doc(id).set(record, { merge: true });
    } catch {}
    res.status(201).json({ success: true, request: record });
  });

  app.patch("/api/transport-requests/:id", async (req, res) => {
    const actor = await resolveVerifiedStaffContext(req);
    if (!actor || (!actor.isSuper && !["SUPERADMIN", "COORDINATOR", "HR"].includes(actor.role))) {
      return res.status(403).json({ error: "FORBIDDEN" });
    }
    const id = String(req.params.id || "").trim();
    const row = db.prepare("SELECT * FROM transport_requests WHERE id = ?").get(id) as any;
    if (!row) return res.status(404).json({ error: "Transport request not found." });
    if (actor.role === "COORDINATOR" && String(row.branch_id || "").toLowerCase() !== String(actor.branchId || "").toLowerCase()) {
      return res.status(403).json({ error: "You can only update transport requests for your assigned state." });
    }
    const record = JSON.parse(row.payload_json);
    const allowedStatuses = new Set(["PENDING_REVIEW", "APPROVED", "REJECTED", "IN_TRANSIT", "COMPLETED", "CANCELLED"]);
    const nextStatus = String(req.body?.status || record.status).toUpperCase();
    if (!allowedStatuses.has(nextStatus)) {
      return res.status(400).json({ error: "Invalid transport request status." });
    }
    const nowIso = new Date().toISOString();
    record.status = nextStatus;
    record.reviewedBy = actor.fullName || actor.email;
    record.reviewedAtIso = nowIso;
    record.reviewNote = String(req.body?.reviewNote || "").trim();
    record.updatedAtIso = nowIso;
    db.prepare("UPDATE transport_requests SET status = ?, payload_json = ?, updated_at = ? WHERE id = ?")
      .run(nextStatus, JSON.stringify(record), nowIso, id);
    try {
      await adminDb.collection("transport_requests").doc(id).set(record, { merge: true });
    } catch {}
    recordServerAuditLog({
      actor,
      action: `TRANSPORT_REQUEST_${nextStatus}`,
      details: `Transport request ${record.requestNumber} (${record.originState} -> ${record.destinationState}) marked ${nextStatus}.`,
      targetId: id,
      branchId: record.branchId,
    });
    res.json({ success: true, id, status: nextStatus });
  });

  // =========================================================================
  // VACS SERVICE CREDITS — DUAL WALLET & IMMUTABLE KOBO LEDGER ROUTES
  // =========================================================================
  registerWalletRoutes({
    app,
    db,
    engine: walletEngine,
    resolveActor: async (req) => {
      const caller = await verifyFirebaseUserFromReq(req);
      if (!caller) return null;
      const base = await resolveVerifiedStaffContext(req);
      if (!base) return null;

      // Ensure public students / client family accounts don't silently fall back to CAREGIVER
      // when their Firestore/SQLite `users` record has not set an explicit `role` field yet.
      let effectiveRole = base.role;
      let effectiveName = base.fullName;
      if (!base.isSuper && effectiveRole === "CAREGIVER") {
        const sqlUser = db
          .prepare("SELECT role, full_name FROM users WHERE id = ? OR lower(email) = ? LIMIT 1")
          .get(caller.uid, caller.email) as any;
        const explicitSqlRole = String(sqlUser?.role || "").trim().toUpperCase();
        if (!explicitSqlRole) {
          const certRow = db
            .prepare("SELECT user_type, caregiver_name FROM user_certifications WHERE user_id = ? LIMIT 1")
            .get(caller.uid) as any;
          const famGrant = db
            .prepare(
              "SELECT access_role, invitee_name FROM family_access WHERE (member_uid = ? OR lower(invitee_email) = ?) AND status = 'ACCEPTED' LIMIT 1"
            )
            .get(caller.uid, caller.email.toLowerCase()) as any;
          const clientRec = db
            .prepare("SELECT id, full_name FROM beneficiaries WHERE family_manager_uid = ? OR recipient_uid = ? LIMIT 1")
            .get(caller.uid, caller.uid) as any;
          if (String(certRow?.user_type || "").toUpperCase() === "PUBLIC") {
            effectiveRole = "ACADEMY_STUDENT";
            if (certRow?.caregiver_name) effectiveName = String(certRow.caregiver_name);
          } else if (clientRec) {
            effectiveRole = "CLIENT";
          } else if (famGrant?.access_role) {
            effectiveRole = String(famGrant.access_role).toUpperCase();
            if (famGrant.invitee_name) effectiveName = String(famGrant.invitee_name);
          }
        }
      }

      return {
        ...base,
        role: effectiveRole,
        fullName: effectiveName,
      };
    },
    resolveFamilyScopeIds: (uid: string, email?: string | null) => {
      const cleanEmail = String(email || "").toLowerCase().trim();
      const baseScope = resolveFamilyScopeIds(uid, cleanEmail);
      const canManageSet = new Set<string>([uid]);
      const grants = db
        .prepare(
          "SELECT family_manager_uid, access_role FROM family_access WHERE (member_uid = ? OR lower(invitee_email) = ?) AND status = 'ACCEPTED'"
        )
        .all(uid, cleanEmail) as Array<{ family_manager_uid: string; access_role: string }>;
      for (const g of grants) {
        if (String(g.access_role || "").toUpperCase() === "FAMILY_CARE_MANAGER" && g.family_manager_uid) {
          canManageSet.add(g.family_manager_uid);
        }
      }
      return {
        managerIds: baseScope.managerIds,
        beneficiaryIds: baseScope.beneficiaryIds,
        canManageWalletIds: Array.from(canManageSet),
      };
    },
    unlockAcademyItemFromWallet: async ({ userId, itemType, itemId, amountNgn, reference, studyPace }) => {
      const nowIso = new Date().toISOString();
      if (itemType === "PRACTICAL_CARRYOVER") {
        const cert = getOrCreateCertRecord(userId);
        (cert as any).carryoverClearedAtIso = nowIso;
        (cert as any).carryoverReference = reference;
        saveCertRecord(cert);
        try {
          await adminDb.collection("user_certifications").doc(userId).set(
            {
              carryoverClearedAtIso: nowIso,
              carryoverReference: reference,
              updatedAtIso: nowIso,
            },
            { merge: true }
          );
        } catch {}
        return cert;
      }

      const tierMatch = ACADEMY_TIERS.find((t) => t.tierId === itemId);
      let paymentType = "LEVEL";
      let tierId = itemId;
      let levelNumber = tierMatch?.tierNumber || 1;
      if (itemType === "EXAM_RETAKE") {
        paymentType = "PENALTY";
        tierId = "PENALTY";
      } else if (itemId === "FULL_PROGRAM") {
        paymentType = "FULL_PROGRAM";
        tierId = "FULL_PROGRAM";
        levelNumber = 4;
      } else if (itemType === "COURSE") {
        const cRow = db.prepare("SELECT tier_id FROM academy_courses_tiered WHERE id = ? LIMIT 1").get(itemId) as any;
        const resolvedTierId = String(cRow?.tier_id || itemId);
        const mappedTier = ACADEMY_TIERS.find((t) => t.tierId === resolvedTierId);
        tierId = resolvedTierId;
        levelNumber = mappedTier?.tierNumber || 1;
      }

      const fakeTuitionRow = {
        reference,
        user_id: userId,
        tier_id: tierId,
        level_number: levelNumber,
        amount_ngn: amountNgn,
        payment_type: paymentType,
        study_pace: studyPace || null,
      };
      db.prepare(`
        INSERT OR IGNORE INTO academy_tuition_payments (
          reference, user_id, tier_id, level_number, amount_ngn, status, provider, payment_type, study_pace, created_at_iso, verified_at_iso
        ) VALUES (?, ?, ?, ?, ?, 'PAID', 'ACADEMY_WALLET', ?, ?, ?, ?)
      `).run(
        reference,
        userId,
        tierId,
        levelNumber,
        amountNgn,
        paymentType,
        studyPace || null,
        nowIso,
        nowIso
      );
      return applyTuitionPaymentToCertAndSync(userId, fakeTuitionRow, nowIso);
    },
    getRateCard: () => {
      const row = db
        .prepare("SELECT value FROM cms_content WHERE key = 'rate_card'")
        .get() as { value: string } | undefined;
      if (!row) return SERVER_DEFAULT_RATE_CARD as RateCardConfig;
      try {
        const parsed = JSON.parse(row.value);
        return (parsed ? normalizeRateCardConfig(parsed) : SERVER_DEFAULT_RATE_CARD) as RateCardConfig;
      } catch {
        return SERVER_DEFAULT_RATE_CARD as RateCardConfig;
      }
    },
    getGatewayConfigStatus: () => ({
      paystackConfigured: Boolean(String(process.env.PAYSTACK_SECRET_KEY || "").trim()),
      flutterwaveConfigured: Boolean(String(process.env.FLUTTERWAVE_SECRET_KEY || "").trim()),
    }),
  });

  // Global API error handler to guarantee JSON responses instead of HTML error pages
  app.use((err: any, req: any, res: any, next: any) => {
    console.error("[API Error]", err);
    if (req.path.startsWith("/api/")) {
      return res.status(500).json({ error: err?.message || "Internal server error" });
    }
    next(err);
  });

  const CANONICAL_SITE_ORIGIN = "https://visitingangels.com.ng";
  const CANONICAL_ALIAS_REDIRECTS: Record<string, string> = {
    "/pricing": "/plans",
    "/plan": "/plans",
    "/care-plans": "/plans",
    "/app": "/download",
    "/whatsapp": "/download",
    "/verify": "/verify-certificate",
  };

  const normalizeSeoPath = (rawPath: string): string => {
    const clean = String(rawPath || "/").split("?")[0].split("#")[0] || "/";
    if (clean === "/") return "/";
    return clean.replace(/\/+$/, "") || "/";
  };

  const ROUTE_SEO_META: Record<
    string,
    { title: string; description: string; keywords: string }
  > = {
    "/": {
      title: "Home Caregiver & Caregiver Service Nigeria | VACS",
      description:
        "Trusted home caregiver and live-in home caregiver service in New Owerri, Lagos, and Abuja. Structured, supervised non-medical daily living support.",
      keywords:
        "home caregiver, live-in home caregiver, caregiver service, caregiver jobs, caregiver jobs near me, non-medical home care Nigeria, New Owerri home care, VACS Nigeria",
    },
    "/new-owerri": {
      title: "Home Care in New Owerri, Imo State | VACS Head Office",
      description:
        "Structured, supervised non-medical home care from our New Owerri head office at Unit #1, FXHH+8X5, Ogbosisi / Umuguma Road corridor, 460281.",
      keywords:
        "New Owerri home care, home caregiver New Owerri, Umuguma caregiver service, Ogbosisi Road home care, Imo State non-medical home care, VACS 460281",
    },
    "/enroll": {
      title: "Book Non-Medical Home Care | Client Signup | VACS",
      description:
        "Sign up for structured, supervised non-medical home care in New Owerri, Lagos, and Abuja. Compare plans and request a vetted caregiver today.",
      keywords:
        "book home caregiver Nigeria, client signup VACS, New Owerri home care booking, non-medical home care plans",
    },
    "/academy": {
      title: "VACS Training E-Academy | 4-Level Caregiver School",
      description:
        "Certified VACS E-Academy training in Nigeria. Explore 4 non-medical caregiving levels (PCA to SCA II), study options, fees, and student admissions.",
      keywords:
        "VACS E-Academy, caregiver training Nigeria, certified caregiver school New Owerri, PCA HCA SCA training",
    },
    "/services": {
      title: "Caregiver Service & Home Caregiver Support | VACS",
      description:
        "Book a dependable non-medical home caregiver service in Nigeria: companionship, personal care, meal prep, errands, and live-in daily living support.",
      keywords:
        "caregiver service, home caregiver, live-in home caregiver, non-medical caregiver service Nigeria, senior companion care New Owerri Lagos Abuja",
    },
    "/plans": {
      title: "Live-In Home Caregiver Plans & Rates | VACS",
      description:
        "Compare Naira plans for a home caregiver or 24/7 live-in home caregiver service in Nigeria—companionship, assisted living, and respite.",
      keywords:
        "live-in home caregiver, home caregiver plans, caregiver service pricing Nigeria, 24/7 live-in care New Owerri Lagos Abuja, Naira home care rates",
    },
    "/careers": {
      title: "Caregiver Jobs Near Me in Nigeria | VACS Careers",
      description:
        "Apply for caregiver jobs near me in New Owerri, Lagos, Abuja & more. Fair Naira pay for day, night, and live-in home caregiver roles.",
      keywords:
        "caregiver jobs, caregiver jobs near me, live-in home caregiver jobs, home caregiver vacancies Nigeria, PCA HCA SCA caregiver jobs Owerri Lagos Abuja",
    },
    "/careers/apply": {
      title: "Apply for Caregiver Jobs | VACS Careers Application",
      description:
        "Submit your application for non-medical home caregiver, live-in care, or coordinator roles in New Owerri, Lagos, and Abuja with VACS Nigeria.",
      keywords:
        "apply caregiver job Nigeria, VACS careers application, home caregiver recruitment New Owerri",
    },
    "/about": {
      title: "About VACS | Trusted Home Caregiver Service Nigeria",
      description:
        "Learn how Visiting Angels Caregivers Solutions delivers safe, structured, supervised non-medical home caregiver services from New Owerri across Nigeria.",
      keywords:
        "home caregiver, caregiver service Nigeria, Visiting Angels Caregivers Solutions, New Owerri home care, live-in home caregiver agency Owerri Lagos Abuja",
    },
    "/contact": {
      title: "Contact VACS | Book Caregiver Service or Ask Us",
      description:
        "Contact VACS at Unit #1, FXHH+8X5, Ogbosisi / Umuguma Road, New Owerri, 460281 to book non-medical home care or ask about caregiver roles.",
      keywords:
        "caregiver service contact, book home caregiver Nigeria, New Owerri head office VACS, caregiver jobs near me Owerri Lagos Abuja",
    },
    "/faq": {
      title: "Home Caregiver & Live-In Care FAQ | VACS Nigeria",
      description:
        "Get clear answers about VACS non-medical home caregiver pricing, vetting, live-in schedules, and structured supervision in Nigeria.",
      keywords:
        "home caregiver FAQ, live-in home caregiver schedule, caregiver service cost Nigeria, caregiver jobs FAQ, VACS Nigeria",
    },
    "/download": {
      title: "Download VACS App & Official WhatsApp | Home Care",
      description:
        "Install the standalone VACS web app or connect directly on WhatsApp for structured non-medical home care and certified VACS E-Academy training.",
      keywords:
        "VACS app, Visiting Angels Nigeria app, standalone web app, VACS WhatsApp care desk",
    },
    "/verify-certificate": {
      title: "Verify VACS E-Academy Certificate | Official Lookup",
      description:
        "Verify a Visiting Angels Caregivers Solutions E-Academy training certificate using its official reference number.",
      keywords:
        "verify caregiver certificate Nigeria, VACS certificate lookup, VACS E-Academy verification",
    },
    "/verify-id": {
      title: "Verify VACS Staff or Student ID | Official Lookup",
      description:
        "Confirm the active status of a Visiting Angels Caregivers Solutions caregiver, staff member, or Academy student ID card.",
      keywords:
        "verify caregiver ID Nigeria, VACS staff ID check, VACS student ID verification",
    },
    "/privacy": {
      title: "Privacy & Data Protection Policy | VACS Nigeria",
      description:
        "Read how Visiting Angels Caregivers Solutions protects family, client, and caregiver records in Nigeria.",
      keywords: "VACS privacy policy, Visiting Angels Nigeria data protection",
    },
    "/terms": {
      title: "Terms of Non-Medical Care Service | VACS Nigeria",
      description:
        "Review the terms for VACS non-medical daily living support, live-in schedules, and service standards in Nigeria.",
      keywords: "VACS terms of service, non-medical home care terms Nigeria",
    },
    "/portals": {
      title: "VACS Sign-In Portals | Clients, Staff & Students",
      description:
        "Access official VACS sign-in portals for families, caregivers, Academy students, and coordination teams.",
      keywords: "VACS login, VACS client portal, VACS student login",
    },
  };

  const escapeHtmlAttr = (value: string): string =>
    String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

  const injectCanonicalIntoHtml = (html: string, pathname: string): string => {
    const normalizedPath = normalizeSeoPath(pathname);
    const canonicalUrl = `${CANONICAL_SITE_ORIGIN}${normalizedPath}`;
    const safeUrl = escapeHtmlAttr(canonicalUrl);
    let next = html.replace(
      /<link\s+rel=["']canonical["']\s+href=["'][^"']*["']\s*\/?>/i,
      `<link rel="canonical" href="${safeUrl}" />`
    );
    next = next.replace(
      /<meta\s+property=["']og:url["']\s+content=["'][^"']*["']\s*\/?>/i,
      `<meta property="og:url" content="${safeUrl}" />`
    );

    const routeMeta = ROUTE_SEO_META[normalizedPath.toLowerCase()];
    if (routeMeta) {
      const safeTitle = escapeHtmlAttr(routeMeta.title);
      const safeDesc = escapeHtmlAttr(routeMeta.description);
      const safeKw = escapeHtmlAttr(routeMeta.keywords);
      next = next.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
      next = next.replace(
        /<meta\s+name=["']description["'][\s\S]*?\/?>/i,
        `<meta name="description" content="${safeDesc}" />`
      );
      next = next.replace(
        /<meta\s+name=["']keywords["'][\s\S]*?\/?>/i,
        `<meta name="keywords" content="${safeKw}" />`
      );
      next = next.replace(
        /<meta\s+property=["']og:title["'][\s\S]*?\/?>/i,
        `<meta property="og:title" content="${safeTitle}" />`
      );
      next = next.replace(
        /<meta\s+property=["']og:description["'][\s\S]*?\/?>/i,
        `<meta property="og:description" content="${safeDesc}" />`
      );
      next = next.replace(
        /<meta\s+name=["']twitter:title["'][\s\S]*?\/?>/i,
        `<meta name="twitter:title" content="${safeTitle}" />`
      );
      next = next.replace(
        /<meta\s+name=["']twitter:description["'][\s\S]*?\/?>/i,
        `<meta name="twitter:description" content="${safeDesc}" />`
      );
    }
    return next;
  };

  const shouldHandleAsSpaHtml = (req: any): boolean => {
    if (req.method !== "GET") return false;
    const p = String(req.path || "/");
    if (
      p.startsWith("/api/") ||
      p.startsWith("/assets/") ||
      p.startsWith("/@") ||
      p.startsWith("/src/") ||
      p.startsWith("/node_modules/")
    ) {
      return false;
    }
    const lastSeg = p.split("/").pop() || "";
    if (lastSeg.includes(".")) return false;
    const accept = String(req.headers?.accept || "");
    if (accept && !accept.includes("text/html") && !accept.includes("*/*")) {
      return false;
    }
    return true;
  };

  const resolveCanonicalAliasRedirect = (req: any, res: any): boolean => {
    if (req.method !== "GET" && req.method !== "HEAD") return false;
    const p = String(req.path || "/");
    if (
      p.startsWith("/api/") ||
      p.startsWith("/assets/") ||
      p.startsWith("/@") ||
      p.startsWith("/src/") ||
      p.startsWith("/node_modules/")
    ) {
      return false;
    }
    const lastSeg = p.split("/").pop() || "";
    if (lastSeg.includes(".")) return false;
    const normalized = normalizeSeoPath(p).toLowerCase();
    const target = CANONICAL_ALIAS_REDIRECTS[normalized];
    if (!target) return false;
    const qIdx = String(req.originalUrl || "").indexOf("?");
    const search = qIdx >= 0 ? String(req.originalUrl).slice(qIdx) : "";
    res.redirect(301, `${target}${search}`);
    return true;
  };

  // Vite middleware for development (start asynchronously so port 3000 binds immediately)
  if (process.env.NODE_ENV !== "production") {
    const vitePromise = createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: "spa",
    })
      .then((vite) => {
        viteServer = vite;
        return vite;
      })
      .catch((err) => {
        console.error("[Vite] Failed to initialize dev server:", err);
        process.exit(1);
      });

    app.use(async (req, res, next) => {
      try {
        if (resolveCanonicalAliasRedirect(req, res)) return;
        const vite = await vitePromise;
        if (shouldHandleAsSpaHtml(req)) {
          const indexHtmlPath = path.join(process.cwd(), "index.html");
          const rawTemplate = fs.readFileSync(indexHtmlPath, "utf8");
          const transformed = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
          const withCanonical = injectCanonicalIntoHtml(transformed, req.path || "/");
          res.status(200).set("Content-Type", "text/html; charset=utf-8").send(withCanonical);
          return;
        }
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distPath = path.join(process.cwd(), "dist");
    const distIndexPath = path.join(distPath, "index.html");
    const cachedDistIndexHtml = fs.existsSync(distIndexPath)
      ? fs.readFileSync(distIndexPath, "utf8")
      : "";
    app.use(express.static(distPath, { index: false }));
    app.get("*", (req, res) => {
      if (resolveCanonicalAliasRedirect(req, res)) return;
      const html = cachedDistIndexHtml || fs.readFileSync(distIndexPath, "utf8");
      const withCanonical = injectCanonicalIntoHtml(html, req.path || "/");
      res.status(200).set("Content-Type", "text/html; charset=utf-8").send(withCanonical);
    });
  }

  httpServer = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

function calculateHaversineMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (val: number) => (val * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
  return Math.round(R * c);
}

startServer().catch((err) => {
  console.error("Fatal server startup error:", err);
  process.exit(1);
});
