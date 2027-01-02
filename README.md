# Visiting Angels Caregivers Solutions (VACS)

> **🚀 Launching Cohort 1 (7 January 2027)?** Open **[COHORT_LAUNCH_CHECKLIST.md](./COHORT_LAUNCH_CHECKLIST.md)** for the complete step-by-step list of founder, Firebase Console, Paystack, Zoho Mail, and launch-day verification tasks.

## Architecture & Services
- **Auth/Database**: Firebase (Google Authentication, Cloud Firestore)
- **Frontend**: React 18, Vite, Tailwind CSS
- **Backend**: Express (`server.ts`) + SQLite (`vacs.db`) + Firebase Admin SDK
- **Media/Assets**: Private E-Academy lesson videos served via short-lived signed URLs (see [`academy-videos/README.md`](./academy-videos/README.md))

## Access Links
- Development URL: [https://ais-dev-agnsikcsp4hwr76hirmhn4-832386282005.europe-west2.run.app](https://ais-dev-agnsikcsp4hwr76hirmhn4-832386282005.europe-west2.run.app)
- Shared App URL: [https://ais-pre-agnsikcsp4hwr76hirmhn4-832386282005.europe-west2.run.app](https://ais-pre-agnsikcsp4hwr76hirmhn4-832386282005.europe-west2.run.app)

## Credentials & Access
### Super Admin
- URL: `/superadmin`
- Account: `princewill.iwuoha@gmail.com`
- Password: *(stored privately in your password manager — never commit passwords to GitHub)*

## Environment Setup
See `.env.example` for the full list of required and optional variables (`VITE_FIREBASE_*`, `FIREBASE_*`, `PAYSTACK_*`, `ZOHO_*`, `ACADEMY_VIDEO_SIGNING_SECRET`, `VITE_GOOGLE_MAPS_API_KEY`).

