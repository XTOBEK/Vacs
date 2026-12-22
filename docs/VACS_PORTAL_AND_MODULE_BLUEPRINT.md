# Visiting Angels Caregivers Solutions (VACS)
## Complete Portal, Feature & Module Blueprint

**Domain:** `visitingangels.com.ng`  
**Document Purpose:** Full code-verified reference of every portal, newly added system, dashboard section, tab, table column, modal, and button label—ready for ChatGPT visualization prompts, design reviews, and Google Docs import.  
**Last Updated:** 2026-12-22

---

# Part 1 — Brand System, Shared Features & All 8 Dashboards

## 1. Brand & Visual System (Global Styling)
- **Colours:**
  - Royal Navy: `#212E61` (primary)
  - Champagne Gold: `#CEA663` (accent)
  - Deep Gold: `#86602B`
  - Soft Teal: `#A3C7CF`
  - Cloud: `#F7F8FA` (app background)
  - White: `#FFFFFF` (cards)
  - Borders: `#E6EAF0`
- **Official Logo:** Original navy, gold, and teal VACS emblem (never redrawn or modified).
- **Physical ID Format:** CR80 PVC card (`3.375 × 2.125 in`, landscape, front + back, live QR verification + barcode).
- **Certificate Format:** Print/PDF-ready landscape A4 layout with dark navy & gold borders and dual signature blocks.
- **Shared Top Bar / Shell (all dashboards):**
  - Open/Close navigation menu (mobile drawer + desktop sidebar)
  - **Quick Find Page** search modal (jump to any page or task)
  - **Notification Bell** (role-filtered so each role only sees its own alerts; links safely redirect within that role's portal)
  - **Messages / Team Cliq** quick button
  - **Pending Client Care Assessments** badge (where authorized)
  - **Change / Reset Password** button
  - **Logout** button
  - **Offline Indicator** banner when internet drops
  - **Auto-Logout Manager** + **Two-Step Verification (2FA)** + **Force First-Login Password Change** screens
  - **Return to Admin** floating bar (when Super Admin views another account)

---

## 2. Recently Added & Upgraded Cross-Portal Features

### A. Redesigned Certificate System (`CertificateGeneratorModule`)
- **Fields displayed:** Full name, permanent **Unique Staff ID** (`VACS-EMP-YYYY-XXXXXX`) or **Student ID** (`VACS-STD-YYYY-XXXXXX`), rank/track (`NCA/HCA I`, `HCA II`, `SCA I`, `SCA II`, Coordinator), issue date, verification ID.
- **Dual signature requirement:** Requires **Coordinator Signature** AND **RN Supervisor Signature** (name + title).
- **Approval gate:** Download remains **locked** until **both** signatures are applied **and** either **Head of Academy (HM)** or **Super Admin** approves download.
- **Buttons / Actions:** `Preview Certificate`, `Sign as Coordinator`, `Sign as RN`, `Approve Download`, `Revoke Certificate`, `Save Record`, Issue Certificate modal.
- **Public check page:** `/verify-certificate`.

### B. Official CR80 Staff & Student ID Card System (`IdCardManagementPanel` + `VacsIdCard`)
- **Two distinct card designs:**
  - **Staff ID (`VACS-EMP-YYYY-000001`):** Photo, full name, official HR designation (`HCA`, `PCA`, `SCA I`, `SCA II`, `RN`, `Coordinator`), Staff ID, department, state, joining date, status, live DB QR code, barcode, HR back-side statement.
  - **Student ID (`VACS-STD-YYYY-000001`):** Photo, full name, Student ID, programme, joining date, training start date, learning status, live DB QR code, barcode, Academy Secretariat back-side info.
- **Buttons / Actions (Admin/HR/HM):** `Refresh`, Issue Card modal, `Preview`, `Print / Save PDF` (front & back CR80), `Reprint`, `Replace` (damaged card), `Suspend`, `Revoke`, Restore, `View History` / Close.
- **Photo & Selfie Uploader (`StaffPhotoUploader` + `ProfileKycModule`):** Crops/compresses square 500×500 JPEG, `Take Selfie`, `Capture Photo`, `Cancel`, upload from device, with Firestore fallback if `/api/` is unavailable.
- **Public QR check pages:** `/verify-id`, `/verify-staff`, `/verify-student`.

### C. Unified 3-Strike Reprimand System (`StaffReprimandPanel`)
- **Scope:**
  - **HM:** Issues warnings/strikes to Academy **students**.
  - **Super Admin / HR / Coordinator / RN Supervisor:** Issues warnings/strikes to **staff/caregivers**.
- **Visibility privacy rule:**
  - **Admins:** See issuer name, role, timestamp, and reason.
  - **Staff & Students (`SELF` mode):** Only see their strike count (`1/3`, `2/3`, `3/3`) and policy status—**never** who issued it.
- **Anti-Conflict-of-Power Lift Rule:**
  - **Same Issuer:** Can lift their own strike directly.
  - **Different Admin:** Direct removal is blocked; opens **`Ask to Lift`** modal requiring a written reason → sends to **`Pending Super Admin Approval`** queue.
- **Buttons / Actions:** `Refresh`, Issue Strike modal, `Lift Directly` / `Ask to Lift`, `Approve Lift`, `Reject`, `Confirm Decision`, `Cancel`, status filter tabs.

### D. Route Map & Trip Ping (`StaffRouteNavigator` + `AdminTripPingsPanel`)
- **Features:** Interactive Google Map with start/destination/live GPS markers, swap/clear controls, graceful error states when GPS is denied/times out, 12-hour **WAT** timestamps, tied to active shift/client.
- **Buttons / Actions:** `Swap`, `Clear`, Start/End Trip tracking, **`Send Location Ping Now`** (manual area note + GPS fallback), Supervisor monitor feed (`AdminTripPingsPanel`).

### E. E-Academy Existing User Detection (`academyUserDetector`)
- Detects returning staff entering `/academy` or `/dashboard/academy` by **Unique Staff ID**, email, or UID.
- Prevents duplicate student records, preserves **free internal staff** status vs. paid public students, and syncs rank/role.

### F. Role-Isolated Notifications & HR Email Routing (`notificationRouting`)
- Blocks Coordinator/HR alerts from leaking into HM (and vice versa).
- New job applications send alerts to HR email (from `careers@` to `hr@`) and link strictly inside the viewer's own portal.

---

## 3. Complete Breakdown of All 8 Dashboards (Sections, Modules & Actions)

### 3.1 Super Admin Dashboard (`/admin/superadmin/*`)
*Full global oversight across all states, finances, Academy, ID cards, warnings, and system settings.*
- **Overview:** KPI stat cards, new requests counter (client enrollments + staff applications), service compliance donut, distribution bars, quick navigation.
- **Clients & Care:**
  - `Clients & Families` (households, accounts)
  - `Care Recipients` (new requests, intake, onboarding)
  - `Scheduling & Shifts` (roster, assign caregivers)
  - `Attendance` (verified check-in/out, GPS hours)
  - `Transport & Logistics` (travel requests, vehicles, transfers)
  - `Route Map` (live trip ping monitor)
- **People & Oversight:**
  - `Staff Management` (directory, KYC, guarantors, NIN)
  - `RN Oversight` (clinical supervision status)
  - `Coordinators` (state hubs & reports)
  - `Warnings & Strikes` (full 3-strike panel + **Super Admin Lift Request Approval Queue**: `Approve Lift` / `Reject` / `Confirm Decision`)
- **Academy & Credentials:**
  - `VACS Academy` (sub-tabs: *Students & School Shifts*, *Grades, Tuition & Promotions*, *Manager Guide & Check*, *Quick Help Contacts*)
  - `Certificates` (sign, preview, **Approve Download**, revoke, issue)
  - `ID Cards` (staff + student CR80 cards, print, replace, suspend, revoke, history)
- **Support & Messages:**
  - `Family Support Tickets`
  - `Support & Safety` (incidents, complaints, emergency broadcasts)
  - `Team Cliq & Messages` (internal chat)
  - `Email & Broadcast Center` (Zoho mail send, templates, activity logs)
  - `Refer & Earn` (campaigns, flyers, payout control)
- **System & Governance:**
  - `Roles & Permissions` (sub-tabs: *Users & Roles*, *Branches & Regions*, *App Release & Reset*)
  - `System Settings` (CMS website content, courses, routines, SOPs, rate card)
  - `Rate & Split Calculator` (pricing quote, tier margin, caregiver earnings)
  - `Audit Logs` (security, email delivery, reprimand lift decisions)
  - `System Architecture` (multi-tenant rules & boundaries)
- **Extra Routes:** Preview Mode warning banner (if unauthenticated), App Download Center, standalone `/superadmin/referrals`.

### 3.2 Branch Coordinator Dashboard (`/admin/coordinator/*`)
*State-level operations, team assignments, schedules, support, and certificate co-signing.*
- **State Operations:** `State Operations`, `Client Requests & Jobs`, `Transport & Logistics`, `Route Map`
- **Team & Visits:** `Care Team`, `Staff Assignments`, `Care Schedule`, `Attendance`
- **Quality & Reporting:** `Incidents & Complaints`, `Staff Warnings`, `Family Support Tickets`, `State Performance`, `State Reports`
- **Workspace & Support:** `ID & Guarantors Check`, `Manager Guide`, `Communications`, `Support`, `Refer & Earn`, `Settings`
- **Additional Connected Views:** `Clients`, `CRM`, `Contracts`, `Finances`, `Certificates` (**Sign as Coordinator** + preview; cannot approve download alone).

### 3.3 Head of Academy — HM Dashboard (`/admin/hm/*`, `/hm-portal/*`, `/hm/*`)
*Complete school/E-Academy administration, student lifecycle, certificates approval, student IDs, and student warnings.*
- **Top Alerts:** Auth warning banner if not signed in; `Refresh` button on database error.
- **HM Overview:** Live KPI metrics (students, staff learners, cohorts, pass rates), quick links to open student plans.
- **Learners & Admissions:** `Student Management`, `Admissions & Enrolment`
- **Academics & Curriculum:** `Cohorts & Classes`, `Courses & Curriculum`, `Training Pathways`, `Instructor Management`
- **Schedule & Grading:** `Class Timetable`, `Attendance`, `Assignments`, `Assessments & Examinations` (school-admin tab), `Results & Grading` (tiered tab)
- **Credentials & Reports:** `Certificate Management` (preview, **Approve Download**, revoke, issue), `Student ID Cards` (CR80 **Student-only** scope), `Student Warnings` (3-strike **STUDENT mode**), `Academy Reports` (CSV export)
- **Communication & Admin:** `Announcements`, `Messages`, `Team Cliq`, `Refer & Earn`, `Academy Settings`, `Audit History`

### 3.4 HR & Compliance Manager Dashboard (`/admin/hr/*`)
*Hiring, KYC eligibility, staff ID cards, scheduling, payroll, finance, billing, CRM, legal contracts, and warnings.*
- **HR Overview:** Key HR metrics, eligibility filter tabs (`ALL`, `ELIGIBLE`, etc.).
- **People & Clients:** `Staff Directory & KYC`, `Eligibility Gate`, `Staff Onboarding`, `Clients & Families`, `Care Recipients`
- **Scheduling & Verification:** `Scheduling & Routing`, `Split-Shift & Fatigue`, `Attendance & Hours`, `Proof of Service`, `Transport & Logistics`
- **Finance & Billing:** `Billing & Finance`, `Payroll & Payouts`, `Price Quote`, `Tier Rates & Split Pay`, `Referrals & Payouts`
- **Growth, Legal & Analytics:** `CRM & Client Leads`, `Contracts & Disputes`, `Analytics & Reports`
- **Compliance & Workspace:** `Family Support Tickets`, `Routine & Safety Audit`, `Team Cliq`, `Route Map`, `Staff ID Cards`, `Staff Warnings`, `Refer & Earn (My Kit)`, `My HR Profile`

### 3.5 RN Supervisor Dashboard (`/admin/rn/*`, `/admin/rm/*`)
*Clinical quality oversight, care plans, visit sign-offs, caregiver supervision, certificate RN signature, and warnings. (Finance/payroll routes are intentionally restricted.)*
- **RN Overview:** Clinical quality dashboard metrics.
- **Care Oversight:** `Assigned Beneficiaries`, `Client Assessments`, `Care Plans & Routines`, `Service Report Reviews`, `Care Observations`
- **Supervision & Safety:** `Caregiver Supervision`, `Visit Sign-Off Queue`, `Incidents & Escalations`
- **Quality & Reports:** `Care Quality`, `Compliance`, `Oversight Reports`
- **Training & Workspace:** `Training & Exams`, `Care Guides & SOPs`, `Messages`, `Route Map`, `Staff Warnings`, `Refer & Earn`, `Settings`
- **Additional Connected Routes:** `Certificates` (**Sign as RN** + preview), `Care Audit`, `Alerts`, `Onboarding & Routines`, `Downloads`.

### 3.6 Caregiver / Field Staff Portal (`/portal/caregiver/*`)
- `Home` · `My Clients` · `Route Map` · `My Pay` · `Refer & Earn` · `My Learning Plan` · `Training & Exams` · `My ID Card` · `My Standing` (private strike count only, no issuer identity) · `Team Cliq` · `My Profile & ID` (passport upload / `Take Selfie` / KYC)

### 3.7 E-Academy Student Portal (`/portal/student/*`)
- **Home:** `My Dashboard`
- **Learning:** `My Courses`, `Learning Materials`, `Class Timetable`, `Attendance`
- **Assessments:** `Assignments`, `Assessments & Exams`, `My Results`
- **Credentials:** `Training Pathway`, `My Certificates`, `Student ID Card`, `My Standing` (private strike count only, no issuer identity)
- **Community & Support:** `Announcements`, `Messages`
- **Account:** `My Profile`, `Help & Support`, `Refer & Earn`

### 3.8 Client / Family Portal (`/portal/client/*`)
- **Family Care Manager Mode:** `Overview`, `My Beneficiaries`, `Care Schedule`, `Care Team`, `Service Reports`, `Care Plan`, `Billing & Payments` (bank transfer card + `ProofOfPaymentModal`), `Messages`, `Documents`, `Family Access`, `Support`, `Settings` (notification toggles: In-App, WhatsApp, Email, SMS), `Alerts`, `Refer & Earn`, `Mobile App`, `Security Desk`
- **Care Recipient Mode:** Simplified subset (*My Dashboard, My Care Schedule, My Care Team, My Service Updates, My Care Plan, Messages, Help & Support, My Profile, Alerts, Refer & Earn, Mobile App, Security Desk*).
- **Mobile Bottom Nav:** `Home`, `Schedule`, `Reports`, `Support`, `More`.

### 3.9 Public Website & Gateway Routes
- **Marketing & Info:** `/`, `/about`, `/services`, `/faq`, `/plans`, `/contact`, `/download`, `/privacy`, `/terms`
- **Intake & Portals:** `/careers`, `/careers/apply`, `/enroll`, `/academy`, `/dashboard/academy`, `/r/:handle`
- **Login Gates:** `/portals`, `/staff-login`, `/client-login`, `/login/caregiver`, `/login/rn-supervisor`, `/login/hr`, `/login/student`, `/login/head-master`, `/login/coordinator`, `/login/superadmin`
- **Live Verification Pages:** `/verify-certificate`, `/verify-id`, `/verify-staff`, `/verify-student`

---

# Part 2 — Deep Module-by-Module Internals (Buttons, Tabs, Columns & Forms)

## 1. Email & Broadcast Center (`SuperAdminEmailCenter.tsx`)
*Super Admin Only · 2 top-level views: **Compose & Broadcast** and **Email Activity Logs**.*

- **Access Gate:** Non-Super Admin sees `Super Admin Access Only`.
- **Top Controls:** `Compose & Broadcast` tab · `Email Activity Logs` tab · `Refresh` button.

### View A — Compose & Broadcast (2-Column Workflow)
**Panel 1: `1. Choose Recipients`**
- **Search:** `"Search by name, email, or staff ID..."`
- **Branch Filter Pills:** Filter by branch/state (`branchFilter`)
- **Role / Rank Filter Pills:** `All People` · `Super Admin` · `Academy Head Master (HM)` · `Operations & Clinical Supervisors` · `Branch Coordinators` · `RN Supervisors` · `SCA II` · `SCA I` · `HCA` · `PCA` · `HR Team` · `Academy Students` · `Active Clients`
- **Bulk Selection:** `Select All Filtered (N)` · `Clear Selected`
- **Manual Entry:** `Full name` + `email@example.com` + `Add` button
- **Selected Recipients Tray:** Selected count, individual remove chips, `Remove All`

**Panel 2: `2. Write & Send Email`**
- **Sender Mailbox Dropdown (`From`):**
  - `info@visitingangels.com.ng — General Inquiries`
  - `academy@visitingangels.com.ng — VACS Academy`
  - `hr@visitingangels.com.ng — HR & Onboarding`
  - `careers@visitingangels.com.ng — Careers`
  - `billing@visitingangels.com.ng — Billing & Payouts`
  - `superadmin@visitingangels.com.ng — Executive Office`
- **Subject Input:** `"Enter a clear email subject..."`
- **Body Merge-Tag Chips:** `{{full_name}}`, `{{rank}}`, `{{branch}}`, `{{staff_id}}`, `{{portal_link}}`
- **Live Preview Toggle:** Previews rendered subject/body using the first selected recipient
- **Buttons:** `Send Test to Me (princewill.iwuoha@gmail.com)` · Primary Send / Broadcast button

### View B — Email Activity Logs (`EmailActivityLogsPanel`)
- **Status Filter Buttons** (`statusFilter`) · **Search:** `"Search email, subject, event..."` · **`Refresh`** · **Expandable log rows**

---

## 2. Scheduling & Care Management (`SchedulingManager.tsx`)
*Used in Super Admin, Branch Coordinator, and HR portals.*

1. **`Schedule a New Visit`:**
   - Inputs: `Service Tier`, `Care Specialty`, Shift role (`SINGLE` / `PRIMARY` / `RELIEF`), `Caregiver`, `Client / Loved One`, Rotation toggle + `Rotation Day (1 to 7)`, `Subsistence`, `Visit Date`, `Start Time`, `End Time`.
   - Button: `Confirm Schedule` (`Scheduling visit...`).
2. **`Current Schedule Feed`:** Active shifts ledger with caregiver, client, tier, specialty, rotation day, time window, and status.
3. **`Client Home GPS Check-In Area`:**
   - Inputs: `Select Client Home`, `Home Street / Estate Note`, `Latitude` (default `5.4926`), `Longitude` (default `7.0342`), geofence radius (default `150` m).
   - Buttons: `Use My Current GPS` · `Save Home Check-In Area` (`Saving Home Area...`).
4. **Embedded `TransportOperationsPanel`:** `Operations & Logistics: Transport Requests`.

---

## 3. Financial Manager (`FinancialManager.tsx`)
*Header: `Client Invoicing, Debt Protection & Agreements` · `Export CSV` · `2026 Quick Quote Builder` (Super Admin & RN only) with `Use Quote (...)`.*

### 6 Tabs
1. **`Client Invoicing` (`INVOICES`):**
   - Form: `Create Official Invoice (VACS-INV-2026-XXX)` · Button: `Issue Official Invoice`
   - Modal 1: **Official Printable Invoice Modal** (`Print` via `window.print()`)
   - Modal 2: **Grant Written Grace Period** (3-day grace, Super Admin only)
2. **`Books & Accounting Ledger` (`LEDGER`):** Button: `Download Ledger CSV`
3. **`Bank Proofs (N)` (`PROOFS`):**
   - Header: `Manual Bank Transfer Proofs (UBA 1032081414)`
   - Buttons: `Refresh Queue` · `Verify` · `Reject`
   - Modal 3: **Uploaded Bank Receipt Preview Modal** (`Receipt from ...`)
4. **`Staff Payouts` (`PAYOUTS`):** Section: `Queue New Staff Payout` · Button: `Add to Payout Queue`
5. **`Agreements & Indemnity` (`AGREEMENTS`):**
   - `Episodic Client Care Plan & Standby Retainer Agreement`:
     1. `1. Client Care Profile & 5 Approved Support Duties`
     2. `2. Non-Medical Scope & Emergency Escalation Contacts`
     3. `3. Rapid Call-In Dispatch (2 to 4 Hr Arrival) & Home Access`
     4. `4. Standby Retainer & Active Billing`
   - Buttons: `Print` · `Save Execution Record`
6. **`Payment Settings` (Super Admin) / `Bank Details` (Others) (`GATEWAYS`):**
   - Form: `Official Invoice Bank Remittance & Payment Settings` · Button: `Save Payment Settings`

---

## 4. Head of Academy (HM) Complete Module Suite
### 4A. `HmOverviewView` (HM Home Dashboard)
- **KPI / Rank Cards:** `HCA · Home Care`, `PCA · Personal Care`, `SCA I · Senior Care`, `SCA II · Coordinator`, `Active Cohorts`, `Instructors`, `Course Completion`, `Sessions`, `Attendance Rate`, `Pending Grading`
- **Panels:** `Enrolment by Rank`, `Recent Enrolments`, `Class Schedule`, `VACS Academy Standard`, `Training Pathway Rules`, `At-Risk Students` / `Need Support`, `Latest Activities`

### 4B. All 14 HM Portal Views (`HmPortalViews.tsx`)
| # | View / Module | Columns / Structure | Inputs, Filters & Exact Buttons |
|---|---|---|---|
| 1 | **Student Management** (`HmStudentDirectoryView`) | Table: `Student / Staff`, `Programme & Pace`, `Role / Stage`, `Progress & Attendance`, `Verified Field Work`, `Actions` | Search: `"Search by name, email, role, or ID..."` · Open learner individual learning plan |
| 2 | **Admissions & Enrolment** (`HmAdmissionsView`) | Status tabs: `PENDING`, `UNDER_REVIEW` | Input: `Full legal name` · Buttons: `Enrol Student` (`Enrolling...`), `Decline` |
| 3 | **Cohorts & Classes** (`HmCohortsView`) | Cohort creation form + list | Inputs: `"e.g. Owerri Q1 PCA Intake"`, `"Select or enter instructor name"` · Button: `Save Cohort` |
| 4 | **Courses & Curriculum** (`HmCoursesView`) | Module creation form + list | Input: `"e.g. Safe Dementia Home Walks"` · Button: `Publish Module` |
| 5 | **Training Pathways** (`HmPathwaysView`) | Pathway rules, prerequisites & required hours form | Button: `Save Pathway Rules` (`Saving...`) |
| 6 | **Instructor Management** (`HmInstructorsView`) | Instructor directory & add form | Button: `Add Instructor` (`Saving...`) |
| 7 | **Class Timetable** (`HmTimetableView`) | Session scheduler + live/recorded list | Inputs: `"e.g. Safe Transfers Lab"`, `"Select or enter instructor name"` · Button: `Add to Timetable` |
| 8 | **Attendance** (`HmAttendanceView`) | Table: `Student`, `Overall Rate`, `Session Status`, `Mark Attendance` | Mark student status (present / absent / late / excused) |
| 9 | **Assignments** (`HmAssignmentsView`) | Filter tab: `GRADED` + coursework form & grading list | Input: `"Feedback for student..."` · Buttons: `Publish Assignment`, `Grade Work`, `Save Grade` |
| 10 | **Academy Reports** (`HmReportsView`) | Table: `Learner`, `Programme`, `Stage`, `Lessons`, `Attendance`, `Field Hours` | Button: `Download CSV Report` |
| 11 | **Announcements** (`HmAnnouncementsView`) | Broadcast notice composer + feed | Button: `Publish Update` |
| 12 | **Messages** (`HmMessagesView`) | HM inbox/message composer | Input: `"e.g. Lab Schedule Reminder"` · Button: `Send Message` |
| 13 | **Academy Settings** (`HmSettingsView`) | Rules & at-risk threshold settings form | Button: `Save Academy Settings` |
| 14 | **Audit History** (`HmAuditHistoryView`) | Table: `Date & Time`, `Person`, `Action`, `Summary` | Read-only accountability log |

---

## Ready-to-Use ChatGPT Prompt
> *"Using the exact VACS architecture, modules, tabs, table columns, and button labels in this document—with Royal Navy `#212E61`, Champagne Gold `#CEA663`, Soft Teal `#A3C7CF`, and Cloud `#F7F8FA`—generate clean, high-fidelity UI layout prompts, sitemap diagrams, and interactive user-flow charts for [pick dashboard(s) or module(s)]. Keep all labels in plain English and do not invent extra roles or remove required approval gates."*
