# Project Progress & Roadmap

## Status Summary
VACS (`visitingangels.com.ng`) operates as a **strict non-medical home care & personal support platform** integrated with the **VACS E-Academy** caregiver training school. Core authentication (`princewill.iwuoha@gmail.com` — credentials held in secure vault, never in repo), optional TOTP 2FA, role-based portals (`/admin/superadmin`, `/admin/coordinator`, `/admin/rm`, `/portal/caregiver`, `/portal/client`), Dual Intake Queues, VACS E-Academy 17-week sequential study portal & School Administration, Dynamic CMS, legal pages (`/privacy`, `/terms`), scheduling, and deployed Firestore security rules are verified and operational.

## How to use this list
- `[x]` Built and verified in the current codebase.
- `[ ]` Actual missing node or external provisioning step not yet completed.

## Completed
- [x] **Strict Non-Medical Home Care Compliance:** Consistent use of *Client / Home Care Client* and *VACS Care Kit* terminology across website, client forms, caregiver portal, and safety tools.
- [x] **5 Service Tiers & 4 Caregiver Ranks:** Tier 1–5 Nigeria home care plans and PCA / HCA / SCA I / SCA II rank progression with Bill Calculator (`CarePlanBillCalculator`) and Advance Settlement Readiness Gate.
- [x] **Authentication & 2FA:** Firebase Email/Password + local Express/SQLite fallback (`princewill.iwuoha@gmail.com` — credentials held in secure vault, never in repo), optional TOTP 2FA (`otplib` v13), backup codes, and Super Admin remote disable.
- [x] **Careers & Client Intake Pipeline:** Dual intake separation (`Incoming Client Enrollments` vs `Careers Staff Applicants`) with auth-recovery handling on duplicate email sign-ups, live header/inbox badge alerts, and deep-linked applicant review.
- [x] **VACS E-Academy School Front Portal:** Top-level nav & footer navigation, 3–4 month (17-week) subject-by-subject sequential study curriculum library, student dashboard readiness, and *School Admin Shifts & Training Logs* (`SchoolAdminShiftsTab`).
- [x] **Clean Role Portals & Metrics:** Unified `/admin/superadmin`, `/admin/coordinator`, `/admin/rm`, `/portal/caregiver`, and `/portal/client` dashboards with E-Academy Scholar metrics and uncluttered plain-English layouts.
- [x] **Live Shifts, Safety & Care Notes:** Single-staff-per-client shift locks synced to Nigeria WAT, Care Kit live camera check, Wellness Readings feed, Security Desk escalations, Financial & Payroll ledgers, and Dynamic CMS.
- [x] **Hardened Firestore Rules:** Deployed `firestore.rules` with strict role/UID immutability and safe self-service 2FA updates.

## Remaining Missing Nodes (To Build / Provision)
- [ ] **Live Payment Gateway Webhooks (Paystack / Flutterwave):** Wire real checkout modals and verified server-side webhook handlers (`PAYSTACK_SECRET_KEY`, `FLW_SECRET_KEY`).
- [ ] **Super Admin Live Session Switch IAM Upgrade:** Upgrade Firebase from Starter Tier to a user-owned Blaze project and grant `roles/iam.serviceAccountTokenCreator` so `createCustomToken` works live.
- [ ] **Cloud Storage Binary Uploads:** Integrate Firebase Storage buckets for Care Kit verification photos and applicant credential documents.
- [ ] **Automated Email & SMS Dispatch:** Connect external messaging providers (e.g., Resend / Termii) for transactional invoice emails and shift SMS alerts.
- [ ] **Production Env Vars & Security Rules Emulator Tests:** Confirm `VITE_FIREBASE_*` and `GEMINI_API_KEY` in production hosting settings and add runnable `firestore.rules.test.ts` assertions.
