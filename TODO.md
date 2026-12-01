# Project Progress & Roadmap

## Status Summary
Core authentication (`princewill.iwuoha@gmail.com` / `Mastersafe@2027`), optional TOTP 2FA with backup codes and Super Admin remote disable, role-based portals (`/superadmin`, `/admin`, `/rn`, `/caregiver`, `/client`), Dynamic CMS, legal pages (`/privacy`, `/terms`), scheduling, LMS academy, and deployed Firestore security rules are all verified and operational.

## How to use this list
- `[x]` Built and verified in the current codebase.
- `[ ]` Actual missing node or external provisioning step not yet completed.

## Completed
- [x] Core App structure, routing, and mobile-responsive layouts
- [x] Authentication (Firebase Email/Password + local Express/SQLite fallback with `princewill.iwuoha@gmail.com` / `Mastersafe@2027`)
- [x] Optional 2FA (TOTP via `otplib` v13), backup codes, and Super Admin remote 2FA disable
- [x] Sovereign Gate (`/superadmin`) & Branch Admin Dashboard (`/admin`) unified without split-brain routes
- [x] Clinical & Field Portals: RN Supervisor (`/rn`), Caregiver (`/caregiver`), Client & Family (`/client`)
- [x] Scheduling logistics node with double-booking checks
- [x] Internal Academy (LMS) modules and assessments
- [x] Financial & Payroll ledgers persisted in Firestore
- [x] Dynamic CMS (`/superadmin/cms`) and Legal Pages (`/privacy`, `/terms`) wired cleanly
- [x] Real-time Firestore `notifications` & `audit_logs` streams
- [x] Deployed `firestore.rules` with strict role immutability and self-service 2FA updates
- [x] Removed orphan/contradicting files (`src/pages/user/LinkClinicalIdentity.tsx`, `laravel-cms`)

## Remaining Missing Nodes
- [ ] **Live Payment Gateway Webhooks (Paystack / Flutterwave):** Wire real checkout modals and verified server-side webhook handlers (`PAYSTACK_SECRET_KEY`, `FLW_SECRET_KEY`)
- [ ] **Super Admin User Impersonation IAM Upgrade:** Upgrade Firebase from Starter Tier to a user-owned Blaze project and grant `roles/iam.serviceAccountTokenCreator` so `createCustomToken` works live
- [ ] **Cloud Storage Binary Uploads:** Integrate Firebase Storage buckets for Care Kit verification photos and applicant credential documents
- [ ] **Automated Email & SMS Dispatch:** Connect external messaging providers (e.g., Resend / Termii) for transactional invoice emails and shift SMS alerts
- [ ] **Vercel Environment Variables & Emulator Unit Tests:** Add `VITE_FIREBASE_*` and `GEMINI_API_KEY` to Vercel production settings and implement runnable `firestore.rules.test.ts` emulator assertions
