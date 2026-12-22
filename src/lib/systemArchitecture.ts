export const CANONICAL_VACS_ARCHITECTURE = {
  appName: "Visiting Angels Caregivers Solutions (VACS)",
  domain: "visitingangels.com.ng",
  coreRules: [
    "Separate Role Portals: Each user only opens their own dashboard — Super Admin (/admin/superadmin), HR & Payroll Manager (/admin/hr), Academy Head Master (/admin/hm), Branch Coordinator (/admin/coordinator), RN Supervisor (/admin/rm), Caregiver (/portal/caregiver), Client & Family (/portal/client), and Academy Student (/portal/student).",
    "Unified HR & Payroll Structure: All HR, accounting, invoicing, client payments, and automated payroll live under the single HR & Payroll Manager role. There is no separate Accountant role.",
    "Care & Jobs Stay Separate: Client care requests (/enroll) and staff job applications (/careers/apply) follow separate review queues and records.",
  ],
  modules: [
    {
      name: "Client Leads & Follow-Ups",
      mappedSystem: "Sales & Intake",
      description: "Tracks new family inquiries, follow-ups, and care enrollment history inside HR & Payroll.",
    },
    {
      name: "Billing, Ledger & Automated Payroll",
      mappedSystem: "HR & Payroll",
      description: "Runs client invoicing, bank payment proofs, accounting ledger, and cleared-cash payroll. Rate calculator sits in Super Admin and HR & Payroll; RN Supervisors cannot access payroll or billing tools.",
    },
    {
      name: "Team Messages & Alerts",
      mappedSystem: "Team Messaging",
      description: "Powers internal staff chat, client updates, and live safety alerts across management teams.",
    },
    {
      name: "Staff Hiring & Compliance",
      mappedSystem: "HR & Staffing",
      description: "Manages hiring, background checks, rest-gap rules, shift scheduling, ID cards, and QR checks.",
    },
    {
      name: "Client Agreements & Records",
      mappedSystem: "Legal & Terms",
      description: "Stores signed client service terms, indemnity agreements, and overdue payment follow-ups.",
    },
  ],
  functionalRules: [
    "Shift & Proof Rules: Shifts are capped at 12 hours (except 24/7 live-in 7-day rotations). Two caregivers cannot clock in for the same client at the same time. Live camera check-ins and Nigeria-time (WAT) logs are required.",
    "Automated Payroll Gate: Caregiver finishes shift → RN Supervisor approves → HR & Payroll is notified → pay is calculated from verified hours. Payouts only release after client payment clears.",
    "Academy Pacing & Scope: Public Academy info stays separate from the private student classroom. Learners pick 1 Chapter/Day (default), 5 Chapters/Day, or Unlimited pace. PCA covers companionship and light home help only; HCA and above add personal hygiene, safe transfers, and wellness checks.",
    "Three-Strike Privacy & Safety: Staff and students only see their own strike count and standing. Same issuer can lift directly; a different admin requires approval. Emergency alerts notify Super Admin, Coordinator, and RN Supervisor.",
  ],
};
