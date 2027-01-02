# VACS CEO Strategic Roadmap & Operational Priorities
## Executive Lead: Princewill Iwuoha (CEO)

This roadmap tracks verified capabilities and the actual remaining infrastructure items for **Visiting Angels Caregivers Solutions (VACS)** non-medical home care operations and **VACS E-Academy** at `visitingangels.com.ng`.

### 1. Verified & Completed Core Systems
- [x] **Master Login Credentials & Role Access:**
    - Firebase Auth & Firestore (`princewill.iwuoha@gmail.com` — credentials held in secure password vault, never in repo) active (`role: ADMIN`, `isSuper: true`).
    - Local Express/SQLite fallback active alongside QA test personas (`rn@vacs.test`, `caregiver@vacs.test`, `client@vacs.test`, `coordinator@vacs.test`).
- [x] **Optional 2FA (TOTP), Backup Codes & Remote Disable:**
    - Fixed `otplib` v13 server exports, implemented backup code consumption, and wired client Firestore 2FA persistence plus Super Admin remote 2FA disable.
- [x] **Strict Non-Medical Home Care & Dual Intake Queues:**
    - 5 Nigeria Non-Medical Service Tiers and 4 Caregiver Ranks (PCA, HCA, SCA I, SCA II).
    - Separate review queues for **Incoming Client Enrollments** vs **Careers Staff Applications**, resilient application submission (handles existing Firebase accounts gracefully), and instant Super Admin notifications.
- [x] **VACS E-Academy School Front Portal & Administration:**
    - Full School portal accessible from the main navigation bar and footer.
    - Extended 3–4 month (17-week) sequential subject-by-subject study library and exam progression tracking.
    - Dedicated *School Admin Shifts & Training Logs* management tab and Scholar counts synced into Operations Dashboards.
- [x] **Clean Dashboards, Shift Locks & Dynamic CMS:**
    - Streamlined Super Admin, Branch Coordinator, RN Supervisor, Caregiver, and Client/Family portals in plain English without congested checklists or clinical jargon.
    - Single-staff-per-client shift locks (WAT), Security Desk, Financial/Payroll ledgers, Dynamic CMS, `/privacy`, `/terms`, and hardened `firestore.rules`.

### 2. Actual Remaining Nodes (To Build / Provision)
- [ ] **Live Payment Gateway Checkout & Webhooks (Paystack / Flutterwave):**
    - Invoice and payout ledgers exist, but live checkout modals and verified server-side payment webhook routes (`PAYSTACK_SECRET_KEY`, `FLW_SECRET_KEY`) still need live keys and wiring.
- [ ] **Super Admin Live Session Switch (`createCustomToken` IAM Upgrade):**
    - Role Preview works cleanly; live session swap via Firebase Admin `createCustomToken` requires upgrading from Starter Tier to a Blaze project with `iam.serviceAccounts.signBlob`.
- [ ] **Cloud File Upload Storage (Firebase Storage):**
    - Care Kit photo checks and applicant documents currently store verification metadata without uploading binary files to a Cloud Storage bucket.
- [ ] **Automated Transactional Email & SMS Notifications:**
    - Real-time in-app notifications work via Firestore and SQLite; external Email (Resend) and SMS (Termii) delivery for invoices, shift dispatches, and alerts need API keys.
- [ ] **Production Env Vars & Security Rules Emulator Tests:**
    - Confirm `VITE_FIREBASE_*` and `GEMINI_API_KEY` in Vercel/production settings and add runnable emulator tests (`firestore.rules.test.ts`).
