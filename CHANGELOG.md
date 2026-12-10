# Changelog

All notable changes to this project will be documented in this file.

## [0.4.0] - 2026-12-10

### Changed & Added
- **VACS E-Academy School Front Portal & 17-Week Curriculum:** Added School links in navbar/footer, updated program pricing, built subject-by-subject 3–4 month sequential study library, student dashboard readiness, School Admin practical shifts & training logs (`SchoolAdminShiftsTab`), and Scholar metrics in Operations Dashboards.
- **Careers & Client Intake Pipeline:** Separated `Incoming Client Enrollments` from `Careers Staff Applicants`, fixed duplicate-email submission failures in `ApplicationForm.tsx`, persisted server notifications, and wired deep-linked pending application banners in `DashboardLayout` and `SuperAdminDashboard`.
- **Dashboard UI/UX Declutter & Plain-English Compliance:** Removed unwanted "Quick Daily Steps" cards and in-dashboard to-do checklists (`CeoTodoList` renders removed from Admin/Super Admin UI), consolidated overlapping KPI/hero blocks, eliminated table status dot-scatter, fixed header truncation and Caregiver `Patient` -> `Client` / `Care Kit` non-medical terminology across dashboards.
- **Updated Roadmaps:** Synced `TODO.md` and `CEO_TODO.md` on GitHub to accurately reflect completed systems and remaining live integrations.

## [0.3.2] - 2026-12-01

### Fixed
- **2FA Server Compatibility (`otplib` v13):** Replaced removed `authenticator` CommonJS import in `server.ts` with ES named exports (`generateSecret`, `generateURI`, `verifySync`) and added `/api/auth/2fa/verify-code` plus Starter Tier Firestore persistence fallback.
- **Impersonation Error Handling:** Updated `/api/impersonate` and `/api/impersonate/reversal` to return clear HTTP `503` guidance when Firebase Starter Tier blocks `createCustomToken` (`iam.serviceAccounts.signBlob`).
- **Admin Navigation & Split-Brain Routes:** Fixed `/admin` sidebar base path so Super Admins accessing `/admin` no longer hit dead `/superadmin/*` links; unified `/admin/cms`, `/admin/access`, and `/admin/audit` redirects to `/superadmin/*`.
- **Legal Footer Routes:** Added `/privacy` and `/terms` routes (`LegalPage.tsx`) so footer navigation no longer 404s.
- **Firestore Rules:** Updated and deployed `firestore.rules` to permit authenticated self-service updates to `twoFactorEnabled`, `twoFactorSecret`, and `backupCodes` without relaxing `role` or `uid` immutability.

### Removed
- Orphan unused `src/pages/user/LinkClinicalIdentity.tsx` component and unused `laravel-cms/` directory.

## [0.3.1] - 2026-05-06
### Added
- **Scheduling Logistics Node**: Master dispatch node with double-booking prevention logic.
- **VACS Academy (LMS)**: Internal video-centric training module with assessment grading.
- **Financial Ledgers**: Firestore-backed invoicing and payout ledgers with gateway placeholder config.
- **Mobile Bottom Navigation**: Thumb-friendly navigation bar for enhanced mobile accessibility.

### Secured
- **Hardened Firestore Rules**: Implemented cross-role data isolation and caregiver assignment guards.

## [0.3.0] - 2026-05-06
### Added
- Generated QA test credentials ledger (`VACS_TEST_CREDENTIALS.md`) with standardized password `Mastersafe@2027`.
- Implemented Three-Rule Care Protocol rendering, System-Wide Compliance Oversight, RN Compliance Watchlist, and Client Service & Privacy Guarantee.

## [0.2.0] - 2026-05-04
### Changed
- **Unified Identity System:** Integrated Sovereign Super Admin (`princewill.iwuoha@gmail.com`) and standard Admin role routing across `/superadmin` and `/admin`.
- **Dynamic Content:** Migrated Landing, About, and Services pages to live Firestore data via the CMS Manager.
- **Live Monitoring:** Connected Active Incident Map and Live Feedback widgets to real-time Firestore notifications.

## [0.1.0] - 2026-05-03
### Changed
- Added responsive design breakpoints, minimizable sidebar, and mobile navigation improvements.
- Integrated `react-markdown` and initial Firestore security rules.
