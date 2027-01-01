# VACS — Single Master Prompt for Google AI Studio
Prepared 2027-01-01. Founder preference: one decisive prompt, no back-and-forth, limited free-mode prompts must count. Paste the block below once. Bring back only the builder's final report.

```text
VACS MASTER BUILD PROMPT — ONE RUN, COMPLETE THE WORK, REPORT ONCE

You are the builder for Visiting Angels Caregivers Solutions (VACS). Founder/CEO/Super Admin: Princewill Iwuoha. Repo: XTOBEK/Vacs. Stack: React 18, Vite, Tailwind, Firebase Auth + Cloud Firestore + security rules, Vercel deployment, Cloudflare DNS, domain visitingangels.com.ng. HQ: New Owerri, Imo State, Nigeria. Target markets: Owerri, Lagos, Abuja.

IMPORTANT WORKING RULES
- The founder works mobile-first on Android and has limited prompts. Do not ask clarifying questions. Make the safest reasonable decision, complete the work in this one run, and list every assumption/conflict in your final report.
- Preserve the existing repository and architecture. Do not rebuild the app. Do not replace working business logic without first reading and understanding it.
- No unnecessary paid infrastructure. Prefer Firebase-native/free-tier solutions.
- Everything must work on mobile, tablet, and desktop.
- Give exact file paths for every change.
- Never put secrets, passwords, API keys, or test credentials in code, docs, seed data, or commits. If you find exposed credentials, report file paths only, never repeat values.
- Do not present placeholder integrations as live. State plainly what is live, what is placeholder, and what needs founder provisioning.

FINALIZED BUSINESS RULES — DO NOT VIOLATE OR REINVENT
1. VACS is strictly NON-MEDICAL home care + E-Academy caregiver training. Never present VACS as a hospital, clinic, medical practice, or treatment provider. Remove clinical/medical terminology from public UI, SEO, and marketing copy. Use Client / Home Care Client, never Patient in public copy. RN Supervisor is internal oversight only.
2. New clients pay upfront on the caregiver's first day of arrival. No credit for new clients.
3. Money states must stay separate: quoted, invoiced, initiated, received, cleared/verified, outstanding, refunded, client credit. Payment screenshots and unverified transfers NEVER count as cleared revenue and never activate enrollment, commission, or payroll.
4. Zero-base revenue-share payroll: earnings only from cleared revenue + verified service + RN-approved shifts. Never from unpaid invoices, pending transfers, unapproved shifts, cancelled/excluded services. HR & Accountant are merged under the CEO. No separate Accountant dashboard.
5. Dual intake separation: Enroll = client/family intake. Careers = staff/caregiver applications. Separate forms, validation, records, statuses, notifications, permissions, approvals.
6. RBAC portals stay isolated: Super Admin /superadmin; RN Supervisor (confirm canonical route /admin/rn vs existing /admin/rm, report conflict, do not silently break links); Headmaster HM /admin/hm leads E-Academy only; State Coordinator territory-limited; Caregiver assignment-based visibility; Client/Family; Student; Content Creator /portal/creator.
7. HM has READ-ONLY tuition fee-status visibility per student (paid | unpaid | partial + timestamp/reference) to gate classes, exams, certificates. HM must have NO billing mutation, NO wallet-ledger writes, NO payroll access, NO home-care client records. Enforce server-side and in Firestore rules, not only in UI.
8. Care Plan Estimator / Quick Quote Builder is INTERNAL only (Super Admin + RN). Never public.
9. E-Academy is an INDIVIDUAL ASSIGNMENT model, not batch schooling. Per student/staff: assignment date, joining date, start date, progress, assessment, completion, certificate eligibility. Enrollment windows/cohorts are marketing targets only; never imply fixed class start/completion for all.
10. Rank framework per directive: HCA -> PCA -> SCA I -> SCA II. CONFLICT: repo/counter materials list PCA first. Do NOT silently swap rank order, curriculum sequence, or pricing. Keep existing implementation working, flag the conflict prominently in your report with every affected file, and make rank order/pricing configurable from one source of truth if safely possible.
11. Academy pricing conflict: repo shows full track about ₦135,000-₦140,000 (PCA ₦20k, HCA ₦30k, SCA I ₦40k, SCA II ₦50k); founder counter-offer materials show ₦240,000 full (PCA ₦35k, HCA ₦50k, SCA I ₦70k, SCA II ₦85k). Do NOT silently change live pricing. Report every pricing source, keep one configurable source of truth, and flag for founder decision.
12. Care pricing reference: Tier 1 ₦100,000/month, Tier 2 ₦140,000/month, Tier 3 ₦185,000/month, Tier 4 ₦240,000/month, Tier 5 standby ₦25,000/month + ₦10,500/day active (3-day min ₦31,500; 7-day ₦70,000; 14-day ₦140,000), optional meal allowance ₦2,500/day. Verify against CMS/live data and report differences; do not silently overwrite live CMS pricing.
13. Hospitalization/suspension: client billing pauses, caregiver receives 25% Retention Fee, remaining 75% of applicable client credit saved for refund. Record event, effective date, basis, amounts, refund status, authorization, audit trail.
14. Shifts: 12-hour shifts, assigned schedule, geofenced clock-in/out, live camera proof where applicable, shift locking, RN review/approval before payroll eligibility. States: scheduled, started, completed, submitted, pending verification, RN-approved, rejected, locked. Clock-out alone never makes a shift payroll-eligible. Tier-based caregiver visibility follows actual assignment/service plan.
15. Discipline: 3-strike system with evidence, dates, shift/assignment links, authorized review, escalation. Staff SELF view must not reveal issuer metadata or unauthorized internal data.
16. Audit trails required for: payment verification, commission, payroll adjustments, shift approval/rejection, grace periods, overrides, refunds, role changes, disciplinary decisions, certificate issuance/revocation, creator gate decisions. Capture actor, action, timestamp, affected record, reason, before/after where appropriate.
17. Branding: Royal Navy #212E61, Champagne Gold #CEA663, Soft Teal #A3C7CF, Deep Gold #86602B, Cloud #F7F8FA, White #FFFFFF. Always use the original VACS logo asset unchanged, correct proportions. Premium, calm, dignified, non-clinical. No generic AI-dashboard clutter, excessive KPI grids, or diagnostics in operational dashboards; system health belongs in Super Admin only.
18. Certificates: original logo, A4 landscape, official palette, blank name/certificate number/issue date, exactly two signatures (Supervising RN + authorized VACS management), QR verification from database, download restricted by rank eligibility + completed service/experience, HCA/PCA limitation stated (VACS supervision only), issuance history and revocation, public verification without exposing private records.

CREATOR PROGRAM RULES
- Commission: 8% baseline; 15% Lead Partner after passing the 15-day gate (videos posted, views, qualified enquiries, paid enrollments attributed). Commission ONLY on cleared paid PUBLIC student E-Academy tuition.
- Excluded: internal staff tuition, staff-referred students, scholarships/free seats, home-care client fees, retainers, placement/recruitment fees.
- Server-side enforcement: referral code -> student -> enrollment -> cleared payment -> commission attribution chain; self-referral and duplicate-account prevention; refund/reversal clawback or offset; idempotency for retries/double-clicks/webhook replays; gate calculation from real data with audited manual overrides; statements traceable to underlying payments.
- Cohort 1 target: 20 paying public students in the January 2027 enrollment window, individual starts, 70%+ completion, 5+ graduates roster-ready. Creator target: 3 creators, creators driving at least half of enrollments. Celebrity Nurse Esther declined — remove/close her as a lead if present; do not include her in outreach logic. Bright/MWM Empire is a lead, not signed.

TENDAWELL REFERRAL PARTNER RULES
- Tendawell (Taskit Technology Limited, Joshua Eze) is a referral partner under negotiation. Founder counter-offer: 15% of monthly client fees for 12 months per active Tendawell-referred HOME-CARE client, in exchange for priority placement for Owerri/Imo State inquiries. Commission applies to referred clients ONLY, never to E-Academy tuition.
- Implement as configurable partner terms (rate, duration months, territory, priority placement flag) — do not hard-code in scattered places. Commission only on cleared client fees actually kept; handle churn, pause/hospitalization, refunds, and agreement termination tail explicitly; prevent duplicate commission; full audit trail and partner statement.
- Partner/Family Care access: Tendawell may enroll referred clients and verify payment status for THEIR referred clients only. No access to other clients, payroll, wallet ledgers, or internal records. Enforce in Firestore rules; respect family consent and Nigeria Data Protection Act 2023.
- Track priority placement performance: introductions received, qualified introductions, conversions, territory, response times, so priority placement can be measured, not assumed.

PAYMENTS STATUS
- Paystack live activation is deferred until the founder obtains the business bank statement/ATM card. Do not claim live checkout. Manual bank-transfer verification must remain fully auditable: reviewer, date, amount, reference, evidence, approval/rejection, and what it unlocked. Design payment code so verified webhooks can replace manual verification later without rewriting money logic.

TASKS — COMPLETE IN THIS ORDER IN ONE RUN
P0-1 AUDIT: Read the repo first. Report existing tests, Firestore rules coverage per role, live vs placeholder integrations (payments, Zoho/Resend email, SMS, file storage), clinical terms remaining in UI/SEO with file paths, pricing/rank/route conflicts, and exposed-credential file paths (no values).
P0-2 MONEY LOGIC: Verify and fix server-side: creator attribution/exclusions/clawback/idempotency, Tendawell partner commission, wallet ledger integrity and duplicate-funding prevention, payroll eligibility, hospitalization calculation, manual transfer verification. No client-side balance manipulation.
P0-3 RBAC + FIRESTORE RULES: Verify and fix role isolation, especially HM read-only fee-status, partner access limited to referred clients, caregiver assignment-only visibility, caregiver payroll privacy, coordinator territory limits, student/client separation.
P0-4 TESTS: Add test script(s) and automated tests for commission tiers/exclusions/gates, Tendawell commission duration/cap/churn/refund, shift locks/payroll eligibility, dual intake separation, hospitalization 25/75, wallet idempotency, refund clawback, and Firestore rules emulator tests including negative tests (HM cannot write billing/wallet/payroll or read client records; partner cannot read non-referred clients; caregiver cannot read another caregiver's payroll; client cannot manipulate wallet). Run tests and build; report results honestly, including failures.
P1-1 CREATOR/COHORT READINESS: Creator portal/admin, referral codes/links, gate tracking, statements, campaign brief/brand kit placeholders clearly labelled, scholarship-seat status, exclusions transparency, cohort enrollment-window capacity/waitlist without batch-schooling assumptions.
P1-2 COPY + SEO AUDIT: Remove clinical/medical terminology from public UI/SEO; ensure non-medical positioning, separated Enroll/Careers calls to action, consistent footer/navigation/branding, mobile responsiveness.
P1-3 LIVE-WIRING CHECKLIST: For payments, transactional email/SMS, and file storage (camera proof, onboarding documents, appointment records): exact current state, keys/provisioning needed from founder, and end-to-end test steps. Implement everything possible without founder secrets.
P2 ANDROID APK FEASIBILITY (report only, do not promise): two standalone APKs (Client, Staff/Caregiver) via free wrappers, background GPS during 12-hour shifts. Assess Android battery/permission restrictions, consent, store policy, and a real-device test plan. Recommend the safest free-tier path.

FINAL REPORT — RETURN ONLY THIS STRUCTURE
1. What was already correct (verified, with file paths)
2. What you changed (exact file paths, grouped by P0/P1/P2)
3. Conflicts needing founder decision (rank order, Academy pricing, RN route, Tier 4 rank label, any others) with options and your recommendation
4. Test and build results (commands run, pass/fail, failures explained)
5. Live vs placeholder integrations, and exact provisioning steps needed from founder
6. Security/privacy risks remaining (file paths only for credentials, no values)
7. Deployment status (committed? deployed? URL/version if known)
8. 10-step manual test script the founder can run from an Android phone
9. Next single most valuable build step, and why

Do the work now. One run, complete report, no clarifying questions.
```
