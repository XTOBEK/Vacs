export const CANONICAL_VACS_ARCHITECTURE = {
  appName: "Visiting Angels Caregivers Solutions (VACS)",
  domain: "visitingangels.com.ng",
  coreRules: [
    "Role Isolation: Enforce strict routing across /admin (Super Admin), /coordinator, /rn (RN Supervisor), /caregiver (PCA/SCA), and /client. Staff must not access unauthorized portals.",
    "Data Segregation: Maintain separate workflows for Client Enrollments versus staff Careers applications."
  ],
  modules: [
    { name: "CRM", mappedSystem: "Sales & Marketing", description: "Centralize lead tracking, prospective client pipelines, and outreach history." },
    { name: "Books & Invoice", mappedSystem: "Finance", description: "Integrate accounting ledgers and automated invoicing. Restrict billing calculator access strictly to Super Admin and RN portals." },
    { name: "Cliq", mappedSystem: "Collaboration", description: "Power intra-agency communication, client updates, and the real-time emergency notification system." },
    { name: "People", mappedSystem: "Human Resources", description: "Manage staff recruitment, onboarding documentation, and internal HR workflows." },
    { name: "Contracts", mappedSystem: "Legal", description: "Secure client terms, service agreements, and dispute logs for overdue payments." }
  ],
  functionalRules: [
    "Shift Enforcement: Enforce a 12-hour maximum shift duration; prevent simultaneous check-ins by two field staff for same patient; live camera capture required for daily care activities.",
    "Academy Management: Separate internal staff courses (free) from public enrolment (paid); restrict downloadable completion certificates to Super Admin approval.",
    "Emergency & Security: Restrict Staff Switcher and emergency triggers exclusively to Super Admin and RN portals; configure emergency alert triggers that notify Super Admin, Coordinator, and RN Supervisor."
  ]
};
