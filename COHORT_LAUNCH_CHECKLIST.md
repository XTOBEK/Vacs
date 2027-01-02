# VACS E-Academy — Founder Launch Checklist (Cohort 1: 7 January 2027)

**Owner:** Princewill Iwuoha (CEO / Founder / Super Admin)  
**Launch Target:** **7 January 2027** (6 days from 1 January 2027)  
**Live Website:** `https://visitingangels.com.ng`  
**Firebase Project:** `gen-lang-client-0959347471`  
**Firestore Database ID:** `ai-studio-4142ffa6-982f-46d4-8130-026b33c3d4e2`  
**Firebase Storage Bucket:** `gen-lang-client-0959347471.firebasestorage.app`  
**GitHub Repo:** `XTOBEK/Vacs`

> **Why this file exists:** Some tasks can only be done inside your personal accounts (Firebase Console, Zoho Mail, Paystack, AI Studio Secrets, GitHub). This checklist puts **every single remaining task** in one place—ordered by priority—so nothing slips through before Cohort 1 starts.

---

## Live Status Snapshot (Checked 2 January 2027)

| Area | Current Status | Launch Blocker? |
| :--- | :--- | :--- |
| App code, tests & TypeScript build | Passing (`45/45` tests, `0` errors) | Done |
| Firestore Security Rules (`firestore.rules`) | Deployed & lint-clean (`0` errors) | Done |
| Google Workspace Hub (Forms, Sheets, Meet, Calendar, Contacts) | Connected in **Super Admin → Forms, Meet & Contacts** & linked from CRM | Done (sign in once to authorize) |
| Super Admin **Setup & Keys** status page | Live read-only checker at `/admin/superadmin/setup` (no secret values exposed) | Done |
| CRM Resync & friendlier billing wording | Fixed (non-destructive sync + removed scary pay-on-deployment wording) | Done |
| 17 E-Academy MP4 Lesson Videos | `17/17` uploaded & approved in **Private Server Staging** (`0/17` in Firebase Storage yet) | **YES — move to Cloud Storage** |
| 17 `.srt` Closed Caption Files | `0/17` saved (videos already have burned-in English subtitles) | Recommended |
| `storage.rules` in Firebase Console | File exists in repo, **NOT yet published in Console** | **YES** |
| `ACADEMY_VIDEO_SIGNING_SECRET` | **Missing** (using fallback hash right now) | **YES (Security)** |
| Paystack Live Keys & Webhooks | **Missing** (`PAYSTACK_SECRET_KEY`, `WEBHOOK_SECRET`, `VITE_PAYSTACK_PUBLIC_KEY`) | **YES (Live payments)** |
| Zoho Mail OAuth2 Secrets | **Missing** (`4 FAILED` + `2 QUEUED` emails in database) | **YES (Receipts/alerts)** |
| Plaintext Super Admin Password in Repo | **Cleaned from all code & `.md` files (`VACS_TEST_CREDENTIALS.md` deleted)** — **rotate in Firebase Auth!** | **YES — rotate & make repo private** |
| Official 7 Jan 2027 Cohort Record | Existing cohorts start `2026-12-19` — needs Jan 7 Cohort check/update | **YES** |
| Production Hosting Check (`server.ts` vs Vercel) | Needs verification so `/api/*` routes run on live domain | **YES** |
| Firestore Composite Indexes (`firestore.indexes.json`) | 24 indexes defined in repo — confirm enabled in Console | Recommended |
| Video Intro Slide Numbering (Levels 2–4) | Slides show global `5–17`; app labels per level (`Level 2 • Lesson 1`, etc.) | **NO — can wait** |
| Super Admin Live Session Switch (`signBlob` IAM) | Preview mode works; live token switch needs Blaze IAM | **NO — optional** |
| Google Maps Browser Key (`VITE_GOOGLE_MAPS_API_KEY`) | Missing (only needed for caregiver GPS route maps) | **NO — optional for Cohort 1** |

---

## P0 — Security Fixes (Do TODAY — 1 Jan 2027)

### [ ] 1. Rotate Your Super Admin Password & Enable 2FA
- **Why:** Your public GitHub repo (`XTOBEK/Vacs`) previously contained your plaintext Super Admin password across `README.md`, `CEO_TODO.md`, `TODO.md`, `DIAGNOSIS.md`, and `VACS_TEST_CREDENTIALS.md`. (`README.md` has now been cleaned, but you MUST change the password because it is already in Git history.)
- **Steps:**
  1. Sign in to the app as `princewill.iwuoha@gmail.com`.
  2. Go to **Super Admin → My Profile & Resume** (`/admin/superadmin/profile`).
  3. Change your password to a brand-new strong password (save it in your password manager — **never** paste it into GitHub or chat).
  4. Turn on **2FA (Authenticator App)** and save your backup codes offline.
  5. *(Strongly recommended)* On GitHub → `XTOBEK/Vacs` → **Settings → General → Danger Zone → Change visibility → Make private**.
  6. Remove the old password text from `CEO_TODO.md`, `TODO.md`, `DIAGNOSIS.md`, and `VACS_TEST_CREDENTIALS.md` (and delete `VACS_TEST_CREDENTIALS.md` from GitHub if no longer needed).
- **How to verify:** Old password fails on sign-in; new password + 2FA works.

### [ ] 2. Set a Private `ACADEMY_VIDEO_SIGNING_SECRET`
- **Why:** Protects the 5-minute signed links that stream your paid lesson videos.
- **Steps:**
  1. Generate a random 64-character secret string (e.g. from your password manager generator).
  2. Open **AI Studio → Secrets / Environment Variables**.
  3. Add: `ACADEMY_VIDEO_SIGNING_SECRET` = *(your random secret)*.
  4. Add the exact same variable to your production server host when deploying.
- **How to verify:** Restart app; Super Admin → **Academy → Lesson Videos → Preview** still plays smoothly.

---

## P1 — Cohort 1 Launch Blockers (Do 2–4 Jan 2027)

### [ ] 3. Enable Firebase Storage & Publish `storage.rules`
- **Why:** Your 17 MP4 videos are currently inside local private server staging (`.private-academy-videos/`). Local disk is wiped on cloud redeploys and is NOT accessible across servers. Paid videos must live in private Firebase Storage so only paid students can stream them.
- **Steps:**
  1. Open [Firebase Console](https://console.firebase.google.com/) and select project **`gen-lang-client-0959347471`**.
  2. In the left menu, click **Build → Storage** (if prompted, click **Get Started** and choose Production Mode, region `europe-west2` or closest available).
  3. Verify the bucket name matches **`gen-lang-client-0959347471.firebasestorage.app`**.
  4. Click the **Rules** tab, open `/storage.rules` from this repo, copy the **entire** file contents, paste into Firebase Console, and click **Publish**.
     - *Check:* There must be NO `allow read: if true;` anywhere.
  5. **Upload the 17 MP4 videos privately** (choose one method):
     - **Option A (Firebase Console — works right now with zero IAM setup):**  
       Open **Storage → Files**, create folders `academy-videos/level1`, `academy-videos/level2`, `academy-videos/level3`, `academy-videos/level4`, and upload each MP4 to its exact path in the table below. **Do NOT click "Create download token" or make the bucket public.**
     - **Option B (From your phone/computer inside the app):**  
       Ensure your project is on the Firebase **Blaze** plan and grant the server's service account **`Storage Object Admin`** (`roles/storage.objectAdmin`) + **`Service Account Token Creator`** (`roles/iam.serviceAccountTokenCreator`) in Google Cloud Console → IAM. Then upload/replace right inside **Super Admin → Academy → Lesson Videos**.
- **How to verify:** An unpaid student or signed-out browser hitting any `academy-videos/...` Storage URL gets **Permission Denied (403)**. A paid student clicking Play inside the portal streams smoothly.

### [ ] 4. Configure Paystack Live Keys & Webhooks (Accept Real Tuition)
- **Why:** Without Paystack keys, checkout stays in **Preview Mode** and cannot verify real bank/card payments automatically.
- **Steps:**
  1. Log in to [Paystack Dashboard](https://dashboard.paystack.com/) → **Settings → API Keys & Webhooks**.
  2. Copy your **Live** (or Test first!) **Secret Key** and **Public Key**.
  3. In **AI Studio → Secrets** (and your production server env), add:
     - `PAYSTACK_SECRET_KEY` = `sk_live_...` *(use `sk_test_...` first to test safely)*
     - `VITE_PAYSTACK_PUBLIC_KEY` = `pk_live_...`
     - `WEBHOOK_SECRET` = *(a secret string, or reuse your Paystack secret key if matching your handler)*
     - *(Optional safety cap)* `PAYSTACK_MAX_TRANSFER_KOBO` = e.g. `50000000` (₦500,000 max per automated transfer)
  4. In Paystack Dashboard, set:
     - **Webhook URL:** `https://<YOUR-LIVE-API-DOMAIN>/api/webhook`
     - **Callback URL:** `https://<YOUR-LIVE-API-DOMAIN>/callback`
     - **Transfer Approval URL** *(if using Paystack Transfers)*: `https://<YOUR-LIVE-API-DOMAIN>/approvedtransfer`
  5. Confirm your **bank transfer fallback account details** inside **Super Admin → Wallet Control Centre → Wallet Policies** so students paying by bank transfer see the right VACS corporate account.
  6. Note: Flutterwave is currently **disabled** (`flutterwave_enabled: 0`). Leave it off unless you also add `FLUTTERWAVE_SECRET_KEY` and `FLUTTERWAVE_WEBHOOK_HASH`.
- **How to verify:** Run one test-mode tuition checkout, confirm Paystack sends a webhook, and confirm the student's Wallet / Level fee status automatically turns **Paid**.

### [ ] 5. Connect Zoho Mail OAuth2 (Stop Email Failures)
- **Why:** Right now Zoho secrets are missing, so transactional emails are failing (**4 failed, 2 queued** in the database). Students need confirmation emails, receipts, and cohort welcome messages on Jan 7.
- **Steps:**
  1. Open [Zoho API Console](https://api-console.zoho.com/) (or `.eu`/`.uk` matching your account region) and create a **Server-based / Self Client** app.
  2. Request scopes: `ZohoMail.messages.CREATE`, `ZohoMail.accounts.READ` (match your Zoho senders configured in `server/zohoMail.ts`).
  3. Generate your `ZOHO_REFRESH_TOKEN` and fetch your `ZOHO_ACCOUNT_ID`.
  4. In **AI Studio → Secrets** (and your production host), add:
     - `ZOHO_CLIENT_ID`
     - `ZOHO_CLIENT_SECRET`
     - `ZOHO_REFRESH_TOKEN`
     - `ZOHO_ACCOUNT_ID`
     - `ZOHO_REGION` = `com` *(or `eu`, `uk`, `in`, `com.au`, `jp`)*
     - *(Optional)* `HR_NOTIFICATION_EMAIL` = extra inbox to copy on new staff applications
  5. Restart the server.
- **How to verify:** Open **Super Admin → Email & Broadcast Center** (`/admin/superadmin/email-center`), send a test email to `princewill.iwuoha@gmail.com`, and verify it arrives in your inbox and shows **SENT** in Email Activity Logs.

### [ ] 6. Confirm Live Hosting Serves BOTH Frontend & Backend API (`/api/*`)
- **Why:** `vercel.json` is set up for static Vite SPA hosting (`vite build` → `dist`), while all video signing, wallets, Zoho email, and Paystack webhooks live inside Express **`server.ts`**.
- **Steps:**
  1. Decide which live URL students will visit on 7 January (`https://visitingangels.com.ng`):
     - If hosting on **Cloud Run / Railway / Render / VPS**: run `npm run build` + `tsx server.ts` (or compiled server) so `/api/*` endpoints work on the **same domain**.
     - Make sure `APP_URL` is set to your exact live URL (e.g. `https://visitingangels.com.ng`).
     - Confirm `ENABLE_DEMO_SEEDS` is **NOT set** (or `false`) in production so test accounts never seed into live data.
  2. Add all `VITE_FIREBASE_*` and `FIREBASE_*` variables (listed in `.env.example`) to your production host.
  3. Update **Firebase Console → Authentication → Settings → Authorized Domains** to include `visitingangels.com.ng` (and `www.visitingangels.com.ng`).
- **How to verify:** Open `https://visitingangels.com.ng/api/academy/videos/catalog` in an incognito browser tab — it must return **`401 Authentication required`** JSON (NOT an HTML 404 page).

### [ ] 7. Publish Firestore Composite Indexes (`firestore.indexes.json`)
- **Why:** 24 composite indexes power fast filtering for shifts, care logs, invoices, support tickets, and academy schedules.
- **Steps:**
  1. Open **Firebase Console → Firestore Database** (`ai-studio-4142ffa6-982f-46d4-8130-026b33c3d4e2`) → **Indexes → Composite**.
  2. Either run `firebase deploy --only firestore:indexes` from your local machine OR watch the browser console during your rehearsal (step 9) and click any Firebase-generated index creation link.
- **How to verify:** All indexes show green **Enabled** status and no dashboard tab shows "query requires an index" errors.

### [ ] 8. Create / Verify the Official 7 January 2027 Cohort
- **Why:** Existing database cohorts currently show start date `2026-12-19` (December test intake).
- **Steps:**
  1. Go to **Super Admin → Academy → Students & School Shifts** (`/admin/superadmin/academy/students`).
  2. Confirm your Cohort 1 start date is set to **`2027-01-07`**, seat capacity, assigned instructor/HM, and welcome note are accurate.
  3. Check **Exam Settings** (`exam_open`, duration `30 mins`, pacing `FOUR_MONTH` / `5 days per subject`).
  4. Review **Content Creator Program** (`/admin/superadmin/creators`) if you are onboarding creators before Jan 7 (0 creators currently entered).
- **How to verify:** New students signing up see the **7 January 2027 Cohort** details accurately.

---

## P2 — Recommended Before Launch (Do 4–6 Jan 2027)

### [ ] 9. Add the 17 `.srt` Closed Caption Files (Optional — Videos Already Have Burned-In Subtitles)
All 17 MP4 videos are **already uploaded, approved, and have burned-in English subtitles**, so this will NOT block students from learning. Adding `.srt` files unlocks the player's **CC On / Off** toggle AND auto-fills the readable **Lesson Transcript** under each video.

Go to **Super Admin → Academy → Lesson Videos** (`/admin/superadmin/academy/videos`) → tap **Paste / Edit SRT** (or **Upload SRT**) under each lesson:

- [ ] **Level 1 • Lesson 1** (`t1-ethics-boundaries`) — `level1-lesson1-t1-ethics-boundaries.srt`
- [ ] **Level 1 • Lesson 2** (`t1-hygiene-sanitation`) — `level1-lesson2-t1-hygiene-sanitation.srt`
- [ ] **Level 1 • Lesson 3** (`t1-dignity-privacy`) — `level1-lesson3-t1-dignity-privacy.srt`
- [ ] **Level 1 • Lesson 4** (`t1-nutrition-hydration`) — `level1-lesson4-t1-nutrition-hydration.srt`
- [ ] **Level 2 • Lesson 1** (`t2-mobility-falls`) — `level2-lesson1-t2-mobility-falls.srt`
- [ ] **Level 2 • Lesson 2** (`t2-personal-care-adls`) — `level2-lesson2-t2-personal-care-adls.srt`
- [ ] **Level 2 • Lesson 3** (`t2-wellness-logs`) — `level2-lesson3-t2-wellness-logs.srt`
- [ ] **Level 2 • Lesson 4** (`t2-home-hazards-firstaid`) — `level2-lesson4-t2-home-hazards-firstaid.srt`
- [ ] **Level 3 • Lesson 1** (`t3-dementia-cognitive`) — `level3-lesson1-t3-dementia-cognitive.srt`
- [ ] **Level 3 • Lesson 2** (`t3-behavioral-deescalation`) — `level3-lesson2-t3-behavioral-deescalation.srt`
- [ ] **Level 3 • Lesson 3** (`t3-chronic-routine`) — `level3-lesson3-t3-chronic-routine.srt`
- [ ] **Level 3 • Lesson 4** (`t3-family-handover`) — `level3-lesson4-t3-family-handover.srt`
- [ ] **Level 4 • Lesson 1** (`t4-bedbound-skin`) — `level4-lesson1-t4-bedbound-skin.srt`
- [ ] **Level 4 • Lesson 2** (`t4-palliative-companion`) — `level4-lesson2-t4-palliative-companion.srt`
- [ ] **Level 4 • Lesson 3** (`t4-emergency-triage`) — `level4-lesson3-t4-emergency-triage.srt`
- [ ] **Level 4 • Lesson 4** (`t4-mentorship-audits`) — `level4-lesson4-t4-mentorship-audits.srt`
- [ ] **Level 4 • Lesson 5** (`t4-sbar-quality-documentation`) — `level4-lesson5-t4-sbar-quality-documentation.srt`

### [ ] 10. Full End-to-End Dry Run (Do on 6 Jan 2027 on Your Phone + Laptop)
Walk through exactly what your first paying student will do on 7 January:
- [ ] Open the live site on a phone (Android Chrome + cellular data if possible).
- [ ] Sign up as a fresh test **E-Academy Student** account.
- [ ] Confirm welcome email arrives via Zoho Mail.
- [ ] Pay tuition for **Level 1** (Paystack test OR real bank transfer approved inside **Wallet Control Centre**).
- [ ] Confirm **Level 1 • Lesson 1** plays smoothly and **Level 2 • Lesson 1** stays **locked**.
- [ ] Seek/watch past 80% and confirm progress updates properly.
- [ ] Confirm your Head Master / Instructor account can sign in and sees the test student inside **Academy → Students**.
- [ ] Verify the **Wallet / Billing** reconciliation shows ₦0 drift after the test payment.

---

## P3 — Can Safely Wait Until After 7 January Launch

- [ ] **Re-render Video Intro Slides (Levels 2–4):** Right now the burned-in title slides inside Levels 2–4 say global lesson numbers (`Lesson 5` through `Lesson 17`), while the app correctly labels them per level (`Level 2 • Lesson 1` through `Level 4 • Lesson 5`). Order and content match 100%, so you can fix the slide text after launch.
- [ ] **Super Admin Live Session Switch (`iam.serviceAccounts.signBlob`):** Read-only Role Preview works already. Enabling full session token swap requires Blaze + `roles/iam.serviceAccountTokenCreator` in Google Cloud IAM.
- [ ] **Google Maps Browser Key (`VITE_GOOGLE_MAPS_API_KEY`):** Only needed for caregiver shift GPS route maps on the Care Operations side (not needed for E-Academy Cohort 1 classes).
- [ ] **Firebase Storage for Care Kit Photos & Applicant KYC Documents:** Separate from lesson videos; upload rules can be extended after Cohort 1 launches.
- [ ] **Automated SMS Alerts (e.g. Termii):** In-app alerts and Zoho Mail cover Cohort 1 launch; SMS can be added later.

---

## Suggested Day-by-Day Schedule

| Day | Focus |
| :--- | :--- |
| **1 Jan (Today)** | Rotate Super Admin password, enable 2FA, make GitHub repo private (or remove old password from remaining `.md` files), add `ACADEMY_VIDEO_SIGNING_SECRET`. |
| **2 Jan** | Enable Firebase Storage, publish `storage.rules`, upload the 17 MP4s privately (or grant IAM). |
| **3 Jan** | Add Zoho Mail secrets + test email delivery; add Paystack keys + webhooks. |
| **4 Jan** | Confirm live domain serves both frontend & `/api/*`, add Authorized Domain in Firebase Auth, publish Firestore indexes. |
| **5 Jan** | Create/update official **7 January 2027 Cohort**, paste/upload `.srt` captions as time allows. |
| **6 Jan** | Complete full phone + laptop **End-to-End Dry Run** (signup → pay → email → watch Level 1 → confirm Level 2 locked). |
| **7 Jan** | **Cohort 1 Launch Day!** Monitor Wallet Control Centre, Email Activity Logs, and Lesson Videos Analytics. |
