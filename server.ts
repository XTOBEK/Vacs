import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import Database from "better-sqlite3";
import dotenv from "dotenv";
import gdAdmin from "firebase-admin";
import { generateSecret, generateURI, verifySync } from "otplib";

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

  // Initialize DB
  const db = new Database("vacs.db");
  db.pragma("journal_mode = WAL");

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
      status TEXT, -- 'PENDING', 'PAID'
      period_start DATETIME,
      period_end DATETIME,
      items TEXT, -- JSON breakdown
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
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
  `);

  app.use(express.json());

  // API Routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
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
      ('client-1', 'client@vacs.test', 'Mastersafe@2027', 'CLIENT', 'Patient Client', 'ACTIVE')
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
