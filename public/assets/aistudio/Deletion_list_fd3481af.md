# VACS — Deletion list for Google AI Studio
Prepared 2027-01-02. Founder approval required before running. Do not delete business logic, ledgers, audit records, or user data.

## A. Secrets and credential exposure (highest priority, parked by founder until go-ahead)
1. Delete file `VACS_TEST_CREDENTIALS.md` entirely.
2. Delete credential lines from `README.md`, `TODO.md`, `CEO_TODO.md`, `CHANGELOG.md` (replace with "credentials held in secure vault, never in repo").
3. Remove hardcoded test personas/passwords from `src/lib/autoUsers.ts` or gate them behind non-production seed flag with env-only secrets.
4. Rotate every exposed password after deletion; deletion alone does not undo public git history. Make repo private.

## B. Conflicts to delete once founder decisions confirmed
5. Delete losing pricing set from `src/lib/pricingConfigFlags.ts` and seed/CMS defaults (keep confirmed Academy pricing only).
6. Delete losing rank order everywhere (curriculum, certificates, pricing, tiers) keeping confirmed PCA/HCA/SCA sequence.
7. Delete `/admin/rm` route implementation after redirect to canonical RN route is live; remove stale references in TODO/docs.
8. Delete duplicate Tier 4 rank label (SCA I repeated) replace with confirmed SCA II.

## C. Dead/placeholder/hardcoded UI
9. Delete hardcoded Missing Videos count logic that showed 0; compute from real lesson statuses.
10. Delete placeholder integrations presented as live (email/SMS/payment buttons without keys must show "not connected", not fake success).
11. Delete generic diagnostic/KPI widgets from ordinary role dashboards; keep in Super Admin only.
12. Delete orphan sitemap entries with no internal links OR add links; delete non-canonical duplicates from sitemap.

## D. Content/compliance deletions
13. Delete clinical/medical terminology from public copy, SEO, service descriptions: patient, diagnosis, treatment, clinical procedures, medication administration claims.
14. Delete "Client / Patient" label; keep Client / Home Care Client.
15. Delete Celebrity Nurse Esther from creator outreach targets, seed data, CRM active lists (keep historical declined record only).
16. Delete guaranteed job/income/visa claims from Academy/creator marketing copy if present.
17. Delete any public/unlisted YouTube lesson links from student portal once private videos approved; keep only as internal reference notes.

## E. Never delete
- Wallet/payroll/commission ledgers, audit logs, shift records, enrollment/payment records, certificate issuance history, disciplinary records.
- Original VACS logo asset. Paid lesson MP4s must never enter git; delete immediately if ever committed and rotate storage paths.
