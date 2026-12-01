# VACS CEO Strategic Roadmap & Operational Priorities
## Executive Lead: Princewill Iwuoha (CEO)

This directive tracks verified operational capabilities and the actual remaining unbuilt nodes for live clinical operations at `visitingangels.com.ng`.

### 1. Verified & Completed Core Systems
- [x] **Master Login Credentials Confirmed:**
    - Firebase Auth & Firestore (`princewill.iwuoha@gmail.com` / `Mastersafe@2027`) verified active (`role: ADMIN`, `isSuper: true`).
    - Local SQLite/Express fallback (`princewill.iwuoha` / `Mastersafe@2027`) verified active alongside QA test roles (`rn@vacs.test`, `caregiver@vacs.test`, `client@vacs.test`, `coordinator@vacs.test`).
- [x] **Optional 2FA (TOTP), Backup Codes & Remote Disable:**
    - Fixed `otplib` v13 server exports, implemented backup code consumption, and wired client Firestore 2FA persistence plus Super Admin remote 2FA disable.
- [x] **Role Portals, Scheduling, Academy (LMS) & Clinical Audits:**
    - Admin (`/admin`), Sovereign (`/superadmin`), RN Supervisor (`/rn`), Caregiver (`/caregiver`), and Client/Family (`/client`) portals wired to live Firestore records, scheduling conflict checks, LMS assessments, and compliance strike ledgers.
- [x] **Unified Routing, Dynamic CMS & Legal Pages:**
    - Removed contradicting orphan pages (`LinkClinicalIdentity`, legacy PHP CMS), fixed `/admin` vs `/superadmin` split-brain links, and added `/privacy` and `/terms`.
- [x] **Firestore Security Rules Hardened & Deployed:**
    - Deployed updated `firestore.rules` allowing safe self-service 2FA updates while keeping `role` and `uid` immutable.

### 2. Actual Missing Nodes (Remaining To Build / Provision)
- [ ] **Live Payment Gateway Checkout & Webhooks (Paystack / Flutterwave):**
    - Invoice and payout ledgers exist in Firestore, but live checkout modals and verified server-side payment webhook routes (`PAYSTACK_SECRET_KEY`, `FLW_SECRET_KEY`) are not yet integrated.
- [ ] **Super Admin User Impersonation (`createCustomToken` IAM Upgrade):**
    - Impersonation endpoints and UI return banners exist, but Firebase Admin `createCustomToken` is blocked on the hosted Starter Tier (`iam.serviceAccounts.signBlob`). Upgrading to a user-owned Blaze project with Service Account Token Creator IAM is required for live session swapping.
- [ ] **Cloud File Upload Storage (Firebase Storage):**
    - Care Kit photo checks and applicant documents currently store verification metadata in Firestore without uploading binary files to a Cloud Storage bucket.
- [ ] **Automated Transactional Email & SMS Notifications:**
    - Real-time in-app notifications work via Firestore; external Email (e.g. Resend) and SMS (e.g. Termii) delivery for invoices, shift dispatches, and alerts are not yet connected.
- [ ] **Vercel Production Env Vars & Automated Security Rules Emulator Tests:**
    - Configure `VITE_FIREBASE_*` and `GEMINI_API_KEY` in Vercel Project Settings for `visitingangels.com.ng`, and implement runnable emulator tests (`firestore.rules.test.ts`) covering `security_spec.md`.
