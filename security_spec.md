# VACS Multi-Role Security Specification

## 1. Core Data & Access Invariants
1. **Super Admin Organization Authority**: Only email-verified `princewill.iwuoha@gmail.com` or database-verified `isSuper == true` holds organization-wide CRUD, audit log inspection, role assignment, state assignment, and payroll/billing override powers.
2. **RN Non-Medical Oversight Isolation**: Users with `role == 'RN'` have oversight access to care recipients, care logs, care observations, care plan reviews, staff supervision, incidents, and VACS Academy. RNs are strictly denied access to `/invoices`, `/payouts`, `/payroll_shifts`, `/crm_leads`, `/payment_disputes`, `/state_reports`, and role/privilege mutation.
3. **State Coordinator Jurisdiction Scoping**: Users with `role == 'ADMIN'` and `isSuper != true` are strictly bounded to their assigned state/hub (`assignedState` / `branchId`) across clients, enrollments, shifts, care logs, observations, invoices, payouts, payroll, CRM leads, disputes, and state reports. Coordinators cannot approve RN-controlled service reports (`RN_APPROVED`, `REJECTED`, `RETURNED_FOR_CORRECTION`).
4. **Verified Attendance Truth**: Scheduled shifts are never counted as completed or billable without verified attendance records. Client billing and caregiver payroll remain separate collections (`/invoices` vs `/payouts` and `/payroll_shifts`).
5. **Caregiver & Client Scope**: Caregivers only read/write their own profile, certifications, assigned client care logs, geo check-ins, and personal payouts. Clients/Family Care Managers only access their linked recipient profile, invoices, and care agreements.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Return `PERMISSION_DENIED`)
1. Coordinator (`Imo State`) attempting to read or list `/clients/{id}` or `/shifts/{id}` belonging to `Lagos State` / `lagos`.
2. Coordinator attempting to update `/care_logs/{logId}` with `reportStatus: "RN_APPROVED"`.
3. RN attempting to read, list, create, or update `/payroll_shifts/{shiftId}`, `/payouts/{payoutId}`, `/invoices/{invoiceId}`, or `/finance-settings`.
4. Coordinator attempting to create `/state_reports/{id}` with `state: "Enugu State"` while assigned to `"Imo State"`.
5. Caregiver attempting to update `/users/{self}` with `role: "ADMIN"` or `isSuper: true`.
6. Unverified token (`email_verified: false`) impersonating root Super Admin.
7. Coordinator attempting to create or update `/care_observations/{id}` (reserved for RN / Super Admin).
8. RN attempting to mutate `/state_reports/{id}` or `/settings/global`.
9. Client attempting to read `/audit_logs/{id}` or another family's `/invoices/{id}`.
10. Coordinator attempting to `delete` `/users/{id}` or mutate `/users/{id}` `isSuper` / `role` / `assignedState`.
11. Caregiver attempting to modify `/geo_checkins/{id}` after creation (immutable audit record).
12. Any actor sending oversized (>128 chars) or invalid document IDs (`../etc/passwd`) to any match path.
13. Client or student attempting direct Firestore write (`create`, `update`, `delete`) to `/users/{userId}/wallet/{walletId}`, `/wallets/{walletId}`, `/wallet_transactions/{id}`, `/care_pauses/{id}`, `/payment_intents/{id}`, `/bank_transfer_reviews/{id}`, `/refund_requests/{id}`, `/wallet_policies/{id}`, or `/wallet_audit_logs/{id}` (all financial writes MUST originate from the verified Express/Admin backend ledger engine).
14. Coordinator, RN Supervisor, or Caregiver attempting to read `/wallets/{walletId}`, `/wallet_transactions/{id}`, `/bank_transfer_reviews/{id}`, `/refund_requests/{id}`, or `/wallet_audit_logs/{id}` (Coordinators/RNs receive read-only status badges `FUNDED | UNDERFUNDED | PAUSED` via `/api/wallets/operational-status` only).
15. Cross-wallet misuse (Client Care Wallet paying Academy tuition/exams or Student Academy Wallet paying Care shifts/subscriptions) or P2P transfers (blocked at API & ledger engine).
16. Any user attempting to claim an already-existing `/usernames/{usernameKey}`, delete/overwrite another member's `/usernames/{usernameKey}` or `/referralCodes/{referralCode}`, self-refer (`referredByUid == request.auth.uid`), or mutate `referredByUid` / `referralCode` on `/users/{uid}` after attribution.
17. Unauthenticated or non-Super-Admin listing `/usernames` or `/referralCodes` (targeted `get` only; no blanket enumeration or PII leakage).

