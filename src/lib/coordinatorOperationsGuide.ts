export type GuideRoleKey = "STATE_COORDINATOR" | "RN" | "HM" | "HR";

export interface RoleGuideConfig {
  id: string;
  roleName: string;
  scopeLevel: string;
  dashboardSections: string[];
  escalationTargets: string[];
}

export interface RolePlaybookModule {
  id: string;
  moduleNumber: number;
  title: string;
  coreFocus: string;
  summary: string;
  keyTasks: string[];
  standard: string;
  escalationBoundary: string;
}

export interface RoleNavEntry {
  label: string;
  stage: string;
  routeSuffix: string;
  purpose: string;
  firstAction: string;
}

export interface RoleRoutineBlock {
  window: string;
  title: string;
  summary: string;
  steps: string[];
}

export interface RoleExceptionScenario {
  title: string;
  firstStep: string;
  escalateWhen: string;
}

export interface RoleChecklistItem {
  id: string;
  text: string;
}

export interface RolePlaybookDefinition {
  roleKey: GuideRoleKey;
  shortLabel: string;
  roleName: string;
  portalLabel: string;
  defaultBasePath: string;
  summary: string;
  scopeLevel: string;
  escalatesTo: string[];
  boundaryNote: string;
  hasServerExam: boolean;
  modules: RolePlaybookModule[];
  navMap: RoleNavEntry[];
  dailyRoutines: RoleRoutineBlock[];
  exceptions: RoleExceptionScenario[];
  allowedDirectly: string[];
  mustEscalate: string[];
  checklist: RoleChecklistItem[];
}

export interface CoordinatorAcademyModuleItem {
  id: string;
  moduleNumber: number;
  title: string;
  coreFocus: string;
  keyTasks: string[];
  summary: string;
  operationalStandard: string;
  escalationBoundary: string;
}

export interface CoordinatorCompetencyQuestion {
  id: string;
  moduleId: string;
  questionText: string;
  options: {
    optionKey: "A" | "B" | "C" | "D";
    text: string;
  }[];
  correctOptionKey: "A" | "B" | "C" | "D";
  rationale: string;
}

export type SanitizedCoordinatorQuestion = Omit<
  CoordinatorCompetencyQuestion,
  "correctOptionKey" | "rationale"
>;

export interface RoleGuideSection {
  sectionNumber: number;
  id: string;
  heading: string;
  subtitle: string;
  summary: string;
  blocks: {
    title: string;
    detail: string;
    actionSteps: string[];
    badgeLabel?: string;
    routePath?: string;
  }[];
}

export const ROLE_PLAYBOOKS: Record<GuideRoleKey, RolePlaybookDefinition> = {
  STATE_COORDINATOR: {
    roleKey: "STATE_COORDINATOR",
    shortLabel: "Coordinator",
    roleName: "State Coordinator",
    portalLabel: "State Coordinator Portal",
    defaultBasePath: "/admin/coordinator",
    summary:
      "Run daily shifts, branch staffing, and family follow-ups inside your state hub while keeping every visit safe and non-medical.",
    scopeLevel: "Assigned state hub and field shifts",
    escalatesTo: ["RN Supervisor", "Super Admin"],
    boundaryNote:
      "Coordinators handle scheduling, proof checks, and branch logistics. Send health concerns to the RN Supervisor and lock overrides or billing changes to Super Admin.",
    hasServerExam: true,
    modules: [
      {
        id: "coord-1-role-scope",
        moduleNumber: 1,
        title: "Role Scope & Boundaries",
        coreFocus: "Running a state hub safely under non-medical care rules",
        summary:
          "You coordinate caregivers, shift schedules, and client follow-ups across your assigned state without acting as a medical provider or changing system-wide controls.",
        keyTasks: [
          "Keep every visit strictly inside non-medical daily care boundaries.",
          "Send health and safety questions straight to the RN Supervisor.",
          "Request Super Admin approval before system, billing, or lock overrides.",
        ],
        standard:
          "Confirm every new client completes RN readiness review before the first shift starts.",
        escalationBoundary:
          "Escalate wellness concerns to the RN Supervisor immediately. Escalate permissions, shift unlocks, and invoice issues to Super Admin.",
      },
      {
        id: "coord-2-dashboard-nav",
        moduleNumber: 2,
        title: "Intake-to-Care Flow",
        coreFocus: "Moving families cleanly from enquiry to active care",
        summary:
          "Keep new enquiries, care assessments, and active clients in separate stages so no family waits too long or starts care before checks finish.",
        keyTasks: [
          "Stage 1 (Intake): Check new family enquiries separately from job applicants.",
          "Stage 2 (Assessments): Confirm care needs, hours, and non-medical scope fit.",
          "Stage 3 (Active Clients): Maintain directions, contacts, and active shift rosters.",
        ],
        standard:
          "Start each day with urgent alerts on Overview, then review new intake requests before updating shift schedules.",
        escalationBoundary:
          "Do not approve final hiring overrides, edit pricing cards, or void client invoices without Super Admin.",
      },
      {
        id: "coord-3-shift-coverage",
        moduleNumber: 3,
        title: "Shift Coverage & Rank Rules",
        coreFocus: "Keeping 12-hour AM/PM WAT shifts fully covered",
        summary:
          "Fill every Morning, Daytime, Night, and Day-7 live-in rotation using only caregivers who hold the required rank and cleared ID checks.",
        keyTasks: [
          "Match PCA, HCA, and SCA I/II caregivers to the right care tier.",
          "Catch open shifts and Day-7 relief handovers at least 24 hours ahead.",
          "Replace late call-outs with standby staff from the same hub.",
        ],
        standard:
          "Never place a PCA on Tier 2+ personal care, dementia, bedbound, or live-in cases.",
        escalationBoundary:
          "If an outgoing caregiver did not sign out, ask Super Admin for a shift unlock instead of skipping clock-in.",
      },
      {
        id: "coord-4-verification-alerts",
        moduleNumber: 4,
        title: "Live Proof & Alert Triage",
        coreFocus: "Checking visit photos, logs, and urgent messages",
        summary:
          "Make sure every active visit has live camera photos, complete meal and hydration logs, and fast follow-up on safety or kit issues.",
        keyTasks: [
          "Accept live camera photos only and flag old gallery uploads.",
          "Confirm visit times and handover notes are logged in 12-hour WAT format.",
          "Respond quickly to dispatch tickets, kit shortages, and safety flags.",
        ],
        standard:
          "Audit active care logs midday and verify every handover closes cleanly before evening cutover.",
        escalationBoundary:
          "Never clear abnormal health readings, falls, or low oxygen flags yourself. Route them straight to the RN Supervisor.",
      },
      {
        id: "coord-5-quality-reporting",
        moduleNumber: 5,
        title: "Quality & State Reporting",
        coreFocus: "Keeping branch records accurate before payroll closes",
        summary:
          "Track late arrivals, handover gaps, and family feedback so leadership gets an honest view of state readiness each week.",
        keyTasks: [
          "Review weekly attendance trends and repeat handover delays.",
          "Check Day-7 relief notes before live-in rotation changes.",
          "Submit clear weekly and monthly state summaries on time.",
        ],
        standard:
          "Close all finished shift logs and handovers before payroll export so staff pay matches verified work.",
        escalationBoundary:
          "Pay rates belong to HR & Payroll. Warning reversals and terminations require leadership approval.",
      },
    ],
    navMap: [
      {
        label: "Overview & Operations",
        stage: "Command",
        routeSuffix: "/operations",
        purpose: "See today's active shifts, open tasks, and urgent state alerts in one view.",
        firstAction: "Clear red urgent banners before starting routine scheduling.",
      },
      {
        label: "Applicant & Intake Queue",
        stage: "Stage 1",
        routeSuffix: "/applicants",
        purpose: "Screen new family care requests separately from caregiver job applications.",
        firstAction: "Check contact details and state hub completeness first.",
      },
      {
        label: "Client Care Assessments",
        stage: "Stage 2",
        routeSuffix: "/assessments",
        purpose: "Review care needs, service tier fit, and non-medical scope before care begins.",
        firstAction: "Confirm RN readiness check is done before dispatch.",
      },
      {
        label: "Active Clients",
        stage: "Stage 3",
        routeSuffix: "/clients",
        purpose: "Manage active family profiles, home landmarks, and live-in rotation schedules.",
        firstAction: "Verify landmark directions and family contacts are up to date.",
      },
      {
        label: "Scheduling & Shifts",
        stage: "Coverage",
        routeSuffix: "/scheduling",
        purpose: "Build and adjust 12-hour AM/PM WAT shifts with built-in rank checks.",
        firstAction: "Filter uncovered shifts for the next 48 hours.",
      },
      {
        label: "Staff Assignments",
        stage: "Workforce",
        routeSuffix: "/assignments",
        purpose: "Check caregiver placement, rank level, KYC clearance, and availability.",
        firstAction: "Confirm ID check and care kit are cleared before assigning.",
      },
      {
        label: "Care Logs & Proof",
        stage: "Audit",
        routeSuffix: "/care-log",
        purpose: "Inspect live visit photos, meal notes, hydration, and shift handovers.",
        firstAction: "Flag missing live photos or incomplete handover notes.",
      },
      {
        label: "Incidents & Safety Desk",
        stage: "Escalations",
        routeSuffix: "/security",
        purpose: "Track dispatch issues, kit shortages, emergency alerts, and unlock requests.",
        firstAction: "Handle branch logistics and escalate safety issues to RN immediately.",
      },
      {
        label: "State Reports",
        stage: "Reporting",
        routeSuffix: "/state-reports",
        purpose: "Submit weekly and monthly operational summaries for your state hub.",
        firstAction: "Reconcile completed shifts and open follow-ups before sending.",
      },
    ],
    dailyRoutines: [
      {
        window: "06:45 – 08:30 AM WAT",
        title: "Morning Shift Launch",
        summary: "Confirm night staff signed out and daytime caregivers arrived on time.",
        steps: [
          "Check Overview for overnight alerts or missed handovers.",
          "Confirm every 07:00 AM / 08:00 AM shift shows active.",
          "Call any caregiver 10 minutes late; assign standby if unreachable at 15 minutes.",
        ],
      },
      {
        window: "12:30 – 02:00 PM WAT",
        title: "Midday Proof & Rotation Check",
        summary: "Verify live camera proof and lock in tomorrow's relief staff.",
        steps: [
          "Spot-check active Care Logs for live photos and complete meal notes.",
          "Confirm 01:00 PM afternoon arrivals cleared shift handover.",
          "Confirm Day-7 relief caregivers are booked for live-in homes.",
        ],
      },
      {
        window: "06:45 – 09:15 PM WAT",
        title: "Evening Handover Close",
        summary: "Make sure daytime visits close cleanly and night staff settle in safely.",
        steps: [
          "Verify daytime handover forms are submitted so client locks release.",
          "Confirm safe arrival for evening and night shift caregivers.",
          "Share a short end-of-day note on open gaps or escalations.",
        ],
      },
    ],
    exceptions: [
      {
        title: "Caregiver is late or absent",
        firstStep: "Call at +10 min and update the family politely on arrival time.",
        escalateWhen: "Unreachable at +15 min: send rank-eligible standby and log for review.",
      },
      {
        title: "Rank does not match care tier",
        firstStep: "Respect the system block and filter for HCA, SCA I, or SCA II staff.",
        escalateWhen: "No eligible staff in your hub: ask Super Admin for cross-hub support.",
      },
      {
        title: "Missing live photo or incomplete log",
        firstStep: "Message the caregiver immediately to capture live proof and fill blanks.",
        escalateWhen: "Numbers look wrong or copied: notify RN Supervisor and hold payroll check.",
      },
      {
        title: "Shift lock blocked or emergency alert",
        firstStep: "Ask outgoing caregiver to finish Sign-Out and handover first.",
        escalateWhen: "Staff unreachable: request Super Admin unlock. Safety alerts go to RN + 112.",
      },
    ],
    allowedDirectly: [
      "Assign rank-eligible caregivers to scheduled shifts",
      "Update landmark directions and branch dispatch notes",
      "Handle routine care kit and transport issues",
      "Request Super Admin shift unlocks with a clear reason",
    ],
    mustEscalate: [
      "Approve RN Care Plans or judge abnormal health readings",
      "Force-release active client shift locks",
      "Change caregiver bank details or pay rates",
      "Void client invoices or reverse formal warnings",
    ],
    checklist: [
      { id: "coord-chk-boundaries", text: "I know what stays non-medical and when to call RN Supervisor or Super Admin." },
      { id: "coord-chk-intake", text: "I keep Stage 1 Intake, Stage 2 Assessments, and Stage 3 Active Clients separate." },
      { id: "coord-chk-shifts", text: "I can monitor 12-hour AM/PM WAT shifts and Day-7 live-in relief handovers." },
      { id: "coord-chk-ranks", text: "I enforce PCA, HCA, and SCA rank checks on every assignment." },
      { id: "coord-chk-proof", text: "I check live camera proof only and escalate urgent safety flags right away." },
    ],
  },

  RN: {
    roleKey: "RN",
    shortLabel: "RN Supervisor",
    roleName: "RN Supervisor",
    portalLabel: "RN Quality & Oversight Portal",
    defaultBasePath: "/admin/rn",
    summary:
      "Lead care quality, daily service report reviews, care plans, and safety escalations across assigned care recipients without mixing in billing or academy administration.",
    scopeLevel: "Non-medical care quality, safety, and caregiver supervision",
    escalatesTo: ["Super Admin", "Emergency 112 / Personal Doctor"],
    boundaryNote:
      "RN Supervisors oversee care quality, daily plans, and staff readiness. Financial ledgers, payroll controls, and Academy school enrolment belong to HR and Head of Academy.",
    hasServerExam: false,
    modules: [
      {
        id: "rn-1-oversight-scope",
        moduleNumber: 1,
        title: "Quality Oversight Boundaries",
        coreFocus: "Leading care standards across non-medical home visits",
        summary:
          "Your portal focuses strictly on client wellbeing, care plans, service report accuracy, and caregiver readiness — separate from payroll and Academy admissions.",
        keyTasks: [
          "Focus exclusively on assigned recipients, care plans, and safety.",
          "Flag urgent medical symptoms for family doctors or Emergency 112.",
          "Do not handle payroll rates, invoices, or school tuition approvals.",
        ],
        standard:
          "Every care plan clearly states non-medical daily tasks and clear warning signs for caregivers.",
        escalationBoundary:
          "Escalate medical emergencies to 112 / family physician and system policy issues to Super Admin.",
      },
      {
        id: "rn-2-care-plans",
        moduleNumber: 2,
        title: "Assessments & Care Plans",
        coreFocus: "Building clear, safe daily routines before shifts start",
        summary:
          "Review incoming client assessments and publish clear step-by-step routines so caregivers know exactly what to help with on every shift.",
        keyTasks: [
          "Verify client needs match the chosen service tier and caregiver rank.",
          "Write plain daily routines for meals, bathing, mobility, and reminders.",
          "Update care plans promptly whenever a family reports new needs.",
        ],
        standard:
          "Publish updated routines before the next shift handover so both day and night teams stay aligned.",
        escalationBoundary:
          "Escalate high-risk requests outside non-medical scope to Super Admin and the family's doctor.",
      },
      {
        id: "rn-3-report-reviews",
        moduleNumber: 3,
        title: "Service Report & Wellness Reviews",
        coreFocus: "Approving accurate caregiver logs and catching gaps early",
        summary:
          "Review submitted care reports, meals, hydration, and wellness observations to approve clean records or return incomplete entries with clear notes.",
        keyTasks: [
          "Approve complete logs with live camera proof and accurate WAT times.",
          "Return missing or unclear entries with specific instructions to fix.",
          "Check repeated late submissions or skipped observation fields.",
        ],
        standard:
          "Review pending service reports promptly so family dashboards and quality scores reflect real data.",
        escalationBoundary:
          "Flag suspected false entries immediately for Super Admin review before payroll lock.",
      },
      {
        id: "rn-4-safety-escalations",
        moduleNumber: 4,
        title: "Observations & Urgent Escalations",
        coreFocus: "Fast triage for abnormal readings, falls, and hazards",
        summary:
          "Record quality observations, track corrective actions, and coordinate calm step-by-step response whenever a caregiver reports a safety red flag.",
        keyTasks: [
          "Triage abnormal temperature, BP, pulse, blood sugar, or SpO2 flags immediately.",
          "Log structured corrective actions with clear follow-up dates.",
          "Close incident tickets only after confirming recipient safety.",
        ],
        standard:
          "Use clear SBAR handover notes when escalating urgent events to families, doctors, or Super Admin.",
        escalationBoundary:
          "Never tell a caregiver to change medication doses, perform injections, or adjust oxygen flow rates.",
      },
      {
        id: "rn-5-supervision-compliance",
        moduleNumber: 5,
        title: "Caregiver Supervision & Compliance",
        coreFocus: "Monitoring credentials, readiness, and honest quality metrics",
        summary:
          "Review caregiver IDs, guarantor status, warnings, and care-readiness checks so only verified, prepared staff support families.",
        keyTasks: [
          "Verify ID, guarantor, and care kit status during supervision checks.",
          "Document coaching notes and submit formal warnings when standards slip.",
          "Export clean oversight summaries from live database records.",
        ],
        standard:
          "Base quality and compliance decisions solely on verified visits, cleared records, and closed incidents.",
        escalationBoundary:
          "Route final suspensions, warning reversals, and pay holds to Super Admin and HR.",
      },
    ],
    navMap: [
      {
        label: "RN Overview",
        stage: "Command",
        routeSuffix: "",
        purpose: "View pending report reviews, open escalations, and real care quality numbers.",
        firstAction: "Clear urgent escalations and abnormal readings first.",
      },
      {
        label: "Assigned Beneficiaries",
        stage: "Care",
        routeSuffix: "/beneficiaries",
        purpose: "Browse all recipients under your oversight and inspect active care details.",
        firstAction: "Check clients marked pending review or newly onboarded.",
      },
      {
        label: "Client Assessments",
        stage: "Intake",
        routeSuffix: "/assessments",
        purpose: "Evaluate incoming care requests and recommend safe tier matching.",
        firstAction: "Confirm non-medical boundaries before clearing readiness.",
      },
      {
        label: "Care Plans & Routines",
        stage: "Care",
        routeSuffix: "/care-plans",
        purpose: "Create, update, and publish daily care routines shared with families and staff.",
        firstAction: "Review plans missing published tasks or recent updates.",
      },
      {
        label: "Service Report Reviews",
        stage: "Audit",
        routeSuffix: "/care-log",
        purpose: "Approve, return, or reject daily caregiver care logs and wellness entries.",
        firstAction: "Filter pending reports and include a clear note when returning.",
      },
      {
        label: "Care Observations",
        stage: "Quality",
        routeSuffix: "/observations",
        purpose: "Log supervision checks, caregiver coaching, and corrective follow-ups.",
        firstAction: "Close overdue observations with documented proof.",
      },
      {
        label: "Caregiver Supervision",
        stage: "Staff",
        routeSuffix: "/staff",
        purpose: "Check staff credentials, guarantors, rank levels, and warning standing.",
        firstAction: "Verify ID clearance before approving high-acuity assignments.",
      },
      {
        label: "Visit Sign-Off Queue",
        stage: "Audit",
        routeSuffix: "/audit",
        purpose: "Confirm finished shifts and handover notes meet care standards.",
        firstAction: "Prioritize shifts with missing handover details.",
      },
      {
        label: "Incidents & Escalations",
        stage: "Safety",
        routeSuffix: "/security",
        purpose: "Manage open safety alerts, falls, hazards, and emergency follow-ups.",
        firstAction: "Acknowledge high-priority incidents right away.",
      },
      {
        label: "Care Quality & Compliance",
        stage: "Metrics",
        routeSuffix: "/compliance",
        purpose: "Track live attendance compliance, report approval rate, and staff KYC readiness.",
        firstAction: "Click any metric card to inspect the records behind the percentage.",
      },
      {
        label: "Oversight Reports",
        stage: "Reporting",
        routeSuffix: "/reports",
        purpose: "Filter and export honest CSV quality summaries backed by live data.",
        firstAction: "Confirm date range and status filter before exporting.",
      },
    ],
    dailyRoutines: [
      {
        window: "07:30 – 09:00 AM WAT",
        title: "Morning Safety & Overnight Review",
        summary: "Catch overnight alerts, falls, or abnormal readings immediately.",
        steps: [
          "Open Incidents & Escalations and check overnight safety tickets.",
          "Scan new overnight Service Reports for missing wellness entries.",
          "Follow up on any overdue corrective actions.",
        ],
      },
      {
        window: "12:00 – 02:30 PM WAT",
        title: "Care Plans & Report Reviews",
        summary: "Keep pending client assessments and report queues moving smoothly.",
        steps: [
          "Approve complete daytime reports and return incomplete logs with clear notes.",
          "Publish updated routines for newly onboarded or changed care plans.",
          "Spot-check caregivers flagged for missing KYC or repeated delays.",
        ],
      },
      {
        window: "05:00 – 06:30 PM WAT",
        title: "Compliance & Handover Wrap-Up",
        summary: "Verify daily quality status and flag risks before night shifts take over.",
        steps: [
          "Confirm open safety escalations have an assigned owner for tonight.",
          "Review live Compliance watchlist counts and warning follow-ups.",
          "Note any unresolved concerns for Super Admin review.",
        ],
      },
    ],
    exceptions: [
      {
        title: "Abnormal reading (e.g. SpO2 < 90% or high fever)",
        firstStep: "Keep caregiver with recipient in a safe position and gather full reading details.",
        escalateWhen: "Immediately contact family, personal doctor or 112, and log in Incidents.",
      },
      {
        title: "Family requests a medical procedure",
        firstStep: "Politely restate VACS non-medical scope and pause the task.",
        escalateWhen: "Alert Super Admin and recommend coordination with a licensed hospital or nurse.",
      },
      {
        title: "Incomplete or suspicious care report",
        firstStep: "Return the report with a clear note asking for missing details or live proof.",
        escalateWhen: "If falsified data is suspected, escalate to Super Admin and hold approval.",
      },
      {
        title: "Caregiver working without cleared KYC",
        firstStep: "Flag the profile on Compliance watchlist immediately.",
        escalateWhen: "Ask Coordinator and HR to pause new assignments until checks clear.",
      },
    ],
    allowedDirectly: [
      "Approve, return, or reject submitted Service Reports",
      "Publish and update non-medical Care Plans and daily routines",
      "Log Care Observations and coaching follow-ups",
      "Triage Incidents and export live Oversight Reports",
    ],
    mustEscalate: [
      "Approve Academy school admissions, cohorts, or tuition payments",
      "Modify client invoices, care wallets, or caregiver payroll",
      "Give medical prescriptions, injections, or oxygen rate orders",
      "Lift formal suspensions or reverse Super Admin warnings",
    ],
    checklist: [
      { id: "rn-chk-scope", text: "I keep my work inside non-medical oversight, separate from HM and payroll tools." },
      { id: "rn-chk-plans", text: "I review client assessments and publish clear daily Care Plans before shifts begin." },
      { id: "rn-chk-reports", text: "I approve complete Service Reports and return missing logs with helpful notes." },
      { id: "rn-chk-safety", text: "I triage abnormal readings immediately using clear SBAR handover notes." },
      { id: "rn-chk-compliance", text: "I inspect live Compliance cards and verify KYC readiness on staff profiles." },
    ],
  },

  HM: {
    roleKey: "HM",
    shortLabel: "Head of Academy",
    roleName: "Head of Academy (HM)",
    portalLabel: "Academy Head Master Portal",
    defaultBasePath: "/admin/hm",
    summary:
      "Lead VACS Academy admissions, classes, timetables, assessments, student progress, and certificate eligibility across all staff and public learners.",
    scopeLevel: "VACS Academy school operations, cohorts, and learner outcomes",
    escalatesTo: ["Super Admin", "RN Supervisor (for practical standards)"],
    boundaryNote:
      "The Head of Academy runs school enrolment, cohorts, grading, and certificates. Client home-care shifts, RN safety reviews, and staff payroll belong to their own portals.",
    hasServerExam: false,
    modules: [
      {
        id: "hm-1-school-scope",
        moduleNumber: 1,
        title: "Academy Leadership & Scope",
        coreFocus: "Running a structured, credible training school",
        summary:
          "You own the full learner journey from admissions to graduation across both internal caregiver onboarding and public Academy students.",
        keyTasks: [
          "Track learner pacing, enrolment status, and at-risk delays honestly.",
          "Keep internal staff training separate from public tuition records.",
          "Protect certificate integrity until all required steps are passed.",
        ],
        standard:
          "Use live student records and verified pass marks for every graduation or certificate release.",
        escalationBoundary:
          "Escalate tuition refunds, policy changes, and system-wide rank overrides to Super Admin.",
      },
      {
        id: "hm-2-admissions-cohorts",
        moduleNumber: 2,
        title: "Admissions & Cohorts",
        coreFocus: "Enrolling learners into clear classes and start dates",
        summary:
          "Review incoming enrolment requests, assign start dates and expected completion dates, and place students inside organized cohorts.",
        keyTasks: [
          "Screen new applications thoroughly before approving admission.",
          "Assign every admitted learner to an active cohort and instructor.",
          "Set realistic start and completion dates for each learning plan.",
        ],
        standard:
          "No active learner should remain unassigned without an instructor or expected completion date.",
        escalationBoundary:
          "Escalate bank transfer disputes or tuition fee waivers to Super Admin / Finance.",
      },
      {
        id: "hm-3-curriculum-timetable",
        moduleNumber: 3,
        title: "Courses, Pathways & Timetable",
        coreFocus: "Scheduling live lessons and maintaining clear study paths",
        summary:
          "Manage PCA, HCA, and SCA learning pathways, publish class timetables, and keep instructors aligned with practical care standards.",
        keyTasks: [
          "Publish weekly class schedules with clear dates and instructors.",
          "Check training pathway prerequisites before advancing learners.",
          "Coordinate with RN Supervisors when care procedures change.",
        ],
        standard:
          "Ensure every class session records instructor attendance and learner participation.",
        escalationBoundary:
          "Clinical content edits and non-medical SOP changes should be aligned with RN Supervisor.",
      },
      {
        id: "hm-4-grading-attendance",
        moduleNumber: 4,
        title: "Attendance, Assignments & Exams",
        coreFocus: "Tracking progress honestly and spotting at-risk students early",
        summary:
          "Record daily attendance, grade submitted coursework, oversee timed exams, and follow up quickly with students falling behind.",
        keyTasks: [
          "Mark class attendance as Present, Absent, Late, or Excused daily.",
          "Review overdue assignments and release fair exam feedback.",
          "Send early reminders to learners marked At-Risk or Overdue.",
        ],
        standard:
          "Keep grading and pass-mark thresholds consistent across every cohort and retake.",
        escalationBoundary:
          "Escalate repeated academic dishonesty or formal appeals to Super Admin.",
      },
      {
        id: "hm-5-credentials-reports",
        moduleNumber: 5,
        title: "Certificates, ID Cards & Reports",
        coreFocus: "Releasing earned credentials and clean graduation reports",
        summary:
          "Issue certificates and student ID cards only once coursework, attendance, and exam standards are verified, and export honest academy summaries.",
        keyTasks: [
          "Verify pass marks and required modules before releasing certificates.",
          "Manage student ID cards and document warnings when rules are broken.",
          "Export clean completion and attendance reports for leadership.",
        ],
        standard:
          "Never issue a certificate with incomplete required assessments or unresolved holds.",
        escalationBoundary:
          "Route caregiver job placement and live client shift dispatch to Coordinator and HR.",
      },
    ],
    navMap: [
      {
        label: "HM Overview",
        stage: "Command",
        routeSuffix: "",
        purpose: "Review live learner counts, completion rates, at-risk students, and pending tasks.",
        firstAction: "Check overdue learners and pending admissions first.",
      },
      {
        label: "Student Management",
        stage: "Learners",
        routeSuffix: "/students",
        purpose: "View individual learner plans, pacing, dates, and overall progress.",
        firstAction: "Open any At-Risk learner profile to add a follow-up plan.",
      },
      {
        label: "Admissions & Enrolment",
        stage: "Intake",
        routeSuffix: "/admissions",
        purpose: "Approve or decline new applications and enroll admitted learners cleanly.",
        firstAction: "Verify required details and assign cohort start dates.",
      },
      {
        label: "Cohorts & Classes",
        stage: "Academics",
        routeSuffix: "/cohorts",
        purpose: "Group learners into intake batches and track batch completion progress.",
        firstAction: "Check each active cohort has an assigned instructor.",
      },
      {
        label: "Courses & Pathways",
        stage: "Academics",
        routeSuffix: "/courses",
        purpose: "Manage module structure across PCA, HCA, and SCA training pathways.",
        firstAction: "Confirm prerequisites match current VACS rank rules.",
      },
      {
        label: "Class Timetable",
        stage: "Schedule",
        routeSuffix: "/timetable",
        purpose: "Schedule live and recorded classes across all active cohorts.",
        firstAction: "Confirm upcoming week's sessions have assigned trainers.",
      },
      {
        label: "Attendance",
        stage: "Daily",
        routeSuffix: "/attendance",
        purpose: "Record daily learner attendance and spot repeated absences quickly.",
        firstAction: "Save attendance immediately after each session ends.",
      },
      {
        label: "Assessments & Results",
        stage: "Grading",
        routeSuffix: "/results",
        purpose: "Track exam scores, transcripts, retakes, and graduation eligibility.",
        firstAction: "Review pending exam grades and borderline scores.",
      },
      {
        label: "Certificates & ID Cards",
        stage: "Credentials",
        routeSuffix: "/certificates",
        purpose: "Issue, hold, or revoke earned Academy certificates once criteria pass.",
        firstAction: "Confirm all pass marks before releasing a new certificate.",
      },
      {
        label: "Student Warnings",
        stage: "Discipline",
        routeSuffix: "/reprimands",
        purpose: "Record conduct warnings, attendance strikes, and improvement follow-ups.",
        firstAction: "Log clear dates and recovery steps on every notice.",
      },
      {
        label: "Academy Reports",
        stage: "Reporting",
        routeSuffix: "/reports",
        purpose: "Export live cohort completion, attendance, and assessment CSV reports.",
        firstAction: "Verify date range and cohort filter before downloading.",
      },
    ],
    dailyRoutines: [
      {
        window: "08:00 – 09:30 AM WAT",
        title: "Morning Class & Attendance Check",
        summary: "Confirm today's classes, trainers, and student attendance status.",
        steps: [
          "Check Class Timetable to verify today's sessions have instructors.",
          "Review yesterday's unrecorded attendance registers.",
          "Scan HM Overview for newly submitted admissions.",
        ],
      },
      {
        window: "12:30 – 02:30 PM WAT",
        title: "Grading & At-Risk Outreach",
        summary: "Keep learners moving on schedule and clear pending coursework.",
        steps: [
          "Grade pending assignments and exam submissions.",
          "Message learners flagged Overdue or At-Risk with next steps.",
          "Approve complete admissions and assign cohort seats.",
        ],
      },
      {
        window: "04:30 – 06:00 PM WAT",
        title: "Certificate & Report Close",
        summary: "Verify graduation checks and wrap up cohort records cleanly.",
        steps: [
          "Confirm eligible graduates passed all modules before issuing certificates.",
          "Record any student warnings or coaching follow-ups.",
          "Update announcements for tomorrow's schedule if changed.",
        ],
      },
    ],
    exceptions: [
      {
        title: "Student falls behind expected dates",
        firstStep: "Open their learning plan, record attendance context, and set a recovery check-in.",
        escalateWhen: "No response after 2 follow-ups: issue a formal warning or alert Super Admin.",
      },
      {
        title: "Student fails a required exam",
        firstStep: "Share missed areas clearly and schedule an approved retake window.",
        escalateWhen: "Multiple failed attempts: escalate to RN Supervisor for practical coaching.",
      },
      {
        title: "Certificate requested before checks finish",
        firstStep: "Hold release and show the learner which module or exam is still pending.",
        escalateWhen: "Never bypass pass marks without explicit Super Admin sign-off.",
      },
      {
        title: "Disputed tuition or transfer proof",
        firstStep: "Keep enrolment on hold pending verified confirmation.",
        escalateWhen: "Send proof reference to Finance / Super Admin for reconciliation.",
      },
    ],
    allowedDirectly: [
      "Approve complete admissions and organize cohorts and timetables",
      "Mark attendance, grade coursework, and monitor exam results",
      "Issue certificates for verified passing learners",
      "Send announcements, manage student ID cards, and record warnings",
    ],
    mustEscalate: [
      "Assign caregivers to live client home shifts",
      "Modify client care plans or triage clinical incidents",
      "Refund tuition fees or change global pricing cards",
      "Override failed pass marks without leadership approval",
    ],
    checklist: [
      { id: "hm-chk-scope", text: "I focus on Academy students, cohorts, and grading — separate from live shifts." },
      { id: "hm-chk-admissions", text: "Every admitted learner has a cohort, instructor, and completion date." },
      { id: "hm-chk-attendance", text: "Attendance registers and assignments are updated promptly each day." },
      { id: "hm-chk-certs", text: "I verify all required pass marks before releasing any certificate." },
      { id: "hm-chk-reports", text: "I use live Academy Reports and follow up with At-Risk students early." },
    ],
  },

  HR: {
    roleKey: "HR",
    shortLabel: "HR & Payroll",
    roleName: "HR & Payroll Manager",
    portalLabel: "HR & Payroll Operations Portal",
    defaultBasePath: "/admin/hr",
    summary:
      "Oversee staff onboarding, ID and guarantor clearance, attendance verification, split-shift fairness, payroll accuracy, and client invoicing.",
    scopeLevel: "Workforce onboarding, payroll verification, and billing controls",
    escalatesTo: ["Super Admin", "RN Supervisor (for care disputes)"],
    boundaryNote:
      "HR & Payroll owns onboarding clearance, attendance verification, pay calculations, and contracts. Care plans, safety triage, and Academy grading belong to RN and Head of Academy.",
    hasServerExam: false,
    modules: [
      {
        id: "hr-1-role-scope",
        moduleNumber: 1,
        title: "HR & Payroll Boundaries",
        coreFocus: "Protecting fair pay, clear contracts, and verified staffing",
        summary:
          "You ensure only cleared staff enter payroll and every payout matches verified shift attendance and live proof of service.",
        keyTasks: [
          "Check staff IDs, guarantors, and eligibility before clearing for work.",
          "Tie every payroll payout to verified attendance and proof records.",
          "Keep personal bank details and dispute records confidential.",
        ],
        standard:
          "Zero unverified shifts or incomplete ID profiles should bypass the eligibility gate.",
        escalationBoundary:
          "Escalate final terminations, bank vault overrides, and major refunds to Super Admin.",
      },
      {
        id: "hr-2-onboarding-kyc",
        moduleNumber: 2,
        title: "Onboarding & Eligibility Gate",
        coreFocus: "Clearing IDs, guarantors, and readiness before first shift",
        summary:
          "Review incoming job applicants, verify IDs and guarantor records, issue staff ID cards, and hold incomplete profiles until cleared.",
        keyTasks: [
          "Check government ID, address, and 2 valid guarantors on each profile.",
          "Use Eligibility Gate to clearly see who is Ready vs On Hold.",
          "Keep staff warnings and onboarding notes current.",
        ],
        standard:
          "Track honest KYC readiness percentages based only on verified records.",
        escalationBoundary:
          "Escalate suspected fake documents directly to Super Admin immediately.",
      },
      {
        id: "hr-3-attendance-proof",
        moduleNumber: 3,
        title: "Attendance & Proof of Service",
        coreFocus: "Verifying completed hours and preventing staff fatigue",
        summary:
          "Audit logged hours, live proof-of-service photos, and rest gaps between consecutive shifts before approving payroll cycles.",
        keyTasks: [
          "Cross-check shift clock-ins against Proof of Service captures.",
          "Spot rest-gap violations in Split-Shift & Fatigue monitoring.",
          "Resolve missing clock-outs with Coordinator before closing pay.",
        ],
        standard:
          "Hold disputed or unproven shifts for review instead of guessing hours.",
        escalationBoundary:
          "Ask RN Supervisor to confirm care-log accuracy when a visit is disputed.",
      },
      {
        id: "hr-4-payroll-billing",
        moduleNumber: 4,
        title: "Payroll, Rates & Client Invoicing",
        coreFocus: "Accurate payouts, tier splits, and verified bank proofs",
        summary:
          "Calculate caregiver earnings, review exceptions, confirm client bank transfer proofs, and reconcile financial records cleanly.",
        keyTasks: [
          "Inspect flagged Payroll Exceptions before approving payouts.",
          "Verify client bank transfer proofs against exact invoice amounts.",
          "Use Tier Rates & Split Pay rules consistently on shared shifts.",
        ],
        standard:
          "Never approve a payout or mark an invoice paid without matching proof.",
        escalationBoundary:
          "Escalate rate-card changes, large manual adjustments, and refunds to Super Admin.",
      },
      {
        id: "hr-5-contracts-compliance",
        moduleNumber: 5,
        title: "Contracts, Warnings & Support",
        coreFocus: "Keeping documentation fair, timely, and audit-ready",
        summary:
          "Track active contracts, resolve billing support tickets, document staff warnings fairly, and export clean workforce analytics.",
        keyTasks: [
          "Follow up on unsigned contracts and active dispute records.",
          "Reply promptly to payroll or billing support tickets.",
          "Review staff warnings consistently before escalation.",
        ],
        standard:
          "Record clear reasons and dates on every hold, deduction, or contract update.",
        escalationBoundary:
          "Route legal escalations and final dismissal approvals to Super Admin.",
      },
    ],
    navMap: [
      {
        label: "HR Overview",
        stage: "Command",
        routeSuffix: "",
        purpose: "Review live staff clearance, payroll exceptions, pending proofs, and alerts.",
        firstAction: "Check Payroll Exceptions and held staff profiles first.",
      },
      {
        label: "Eligibility Gate",
        stage: "Onboarding",
        routeSuffix: "/eligibility",
        purpose: "Verify which staff are cleared to work versus held for missing KYC items.",
        firstAction: "Review staff on Hold and message them missing requirements.",
      },
      {
        label: "Staff Directory & KYC",
        stage: "Onboarding",
        routeSuffix: "/staff",
        purpose: "Inspect staff profiles, IDs, guarantors, rank levels, and contact details.",
        firstAction: "Confirm verified IDs and 2 guarantors before marking ready.",
      },
      {
        label: "Staff Onboarding",
        stage: "Intake",
        routeSuffix: "/applicants",
        purpose: "Screen new caregiver job applications and move strong candidates forward.",
        firstAction: "Filter new applications by completeness and state hub.",
      },
      {
        label: "Attendance & Hours",
        stage: "Audit",
        routeSuffix: "/attendance",
        purpose: "Verify shift check-ins, check-outs, and total logged hours.",
        firstAction: "Flag missing sign-outs before closing the pay cycle.",
      },
      {
        label: "Proof of Service",
        stage: "Audit",
        routeSuffix: "/proof-of-service",
        purpose: "Audit live visit proof linked to billable and payable shifts.",
        firstAction: "Hold shifts missing clear proof until resolved.",
      },
      {
        label: "Split-Shift & Fatigue",
        stage: "Safety",
        routeSuffix: "/split-shifts",
        purpose: "Monitor consecutive shift splits and enforce minimum rest gaps.",
        firstAction: "Flag back-to-back schedules below required rest hours.",
      },
      {
        label: "Automated Payroll",
        stage: "Payroll",
        routeSuffix: "/payroll",
        purpose: "Prepare payouts, resolve exceptions, and export payroll cycles.",
        firstAction: "Clear every flagged exception before releasing batch pay.",
      },
      {
        label: "Client Invoicing",
        stage: "Billing",
        routeSuffix: "/finances",
        purpose: "Manage issued invoices, overdue balances, and payment status.",
        firstAction: "Check overdue invoices and follow up politely.",
      },
      {
        label: "Bank Transfer Proofs",
        stage: "Billing",
        routeSuffix: "/proofs",
        purpose: "Verify uploaded client payment receipts against real invoice amounts.",
        firstAction: "Match amount, date, and reference before approving.",
      },
      {
        label: "Contracts & Disputes",
        stage: "Governance",
        routeSuffix: "/contracts",
        purpose: "Track signed agreements, open disputes, and compliance records.",
        firstAction: "Prioritize open billing or contract disputes.",
      },
    ],
    dailyRoutines: [
      {
        window: "08:30 – 10:00 AM WAT",
        title: "KYC & Proof Queue Check",
        summary: "Clear pending staff verifications and new client bank proofs.",
        steps: [
          "Review newly uploaded IDs, guarantors, and onboarding profiles.",
          "Verify waiting Bank Transfer Proofs so funded care starts on time.",
          "Check open Support Tickets for urgent pay or invoice questions.",
        ],
      },
      {
        window: "12:30 – 03:00 PM WAT",
        title: "Attendance & Fatigue Audit",
        summary: "Keep verified hours clean ahead of payroll close.",
        steps: [
          "Spot-check Proof of Service and missing clock-outs from yesterday.",
          "Review Split-Shift & Fatigue alerts for short rest gaps.",
          "Follow up on held Eligibility Gate profiles.",
        ],
      },
      {
        window: "04:30 – 06:00 PM WAT",
        title: "Payroll Exceptions & Closeout",
        summary: "Document holds clearly before leaving for the day.",
        steps: [
          "Clear or annotate flagged Payroll Exceptions with written reasons.",
          "Confirm overdue invoices and contract disputes have next steps.",
          "Brief Super Admin on any major discrepancies or refund requests.",
        ],
      },
    ],
    exceptions: [
      {
        title: "Staff member missing KYC or guarantors",
        firstStep: "Keep status on Hold inside Eligibility Gate and list missing items clearly.",
        escalateWhen: "If invalid or altered documents appear, escalate immediately to Super Admin.",
      },
      {
        title: "Payroll exception or unproven shift",
        firstStep: "Hold that shift line and ask Coordinator to confirm check-in/out proof.",
        escalateWhen: "Unresolved disputes or care quality complaints go to RN + Super Admin.",
      },
      {
        title: "Client bank transfer proof does not match invoice",
        firstStep: "Do not approve yet; ask the family for the correct receipt or balance.",
        escalateWhen: "Escalate suspected duplicate or reversed transfers to Super Admin.",
      },
      {
        title: "Rest-gap or fatigue warning",
        firstStep: "Flag the schedule and ask Coordinator to adjust relief coverage.",
        escalateWhen: "Repeated unsafe scheduling should be reported to Super Admin.",
      },
    ],
    allowedDirectly: [
      "Verify staff IDs, guarantors, and Eligibility Gate standing",
      "Audit Attendance, Proof of Service, and Split-Shift fatigue flags",
      "Verify matching client bank transfer proofs and run payroll checks",
      "Manage contracts, staff warnings, and billing support tickets",
    ],
    mustEscalate: [
      "Modify RN Care Plans or make care-safety decisions",
      "Approve Academy admissions, grades, or certificates",
      "Change global rate cards or override payout bank vaults",
      "Issue final terminations or large invoice voids alone",
    ],
    checklist: [
      { id: "hr-chk-scope", text: "I focus on onboarding, payroll, and billing — separate from care plans and Academy." },
      { id: "hr-chk-kyc", text: "I verify IDs and 2 guarantors inside Eligibility Gate before clearing staff." },
      { id: "hr-chk-proof", text: "I tie payroll checks strictly to verified attendance and Proof of Service." },
      { id: "hr-chk-exceptions", text: "I resolve or document every Payroll Exception before payout release." },
      { id: "hr-chk-transfers", text: "I match amount and reference on every Bank Transfer Proof before approval." },
    ],
  },
};

export const ROLE_PLAYBOOK_ORDER: GuideRoleKey[] = [
  "STATE_COORDINATOR",
  "RN",
  "HM",
  "HR",
];

export function resolveGuideRoleKey(canonicalRole?: string | null): GuideRoleKey {
  const r = String(canonicalRole || "").toUpperCase().trim();
  if (r === "RN") return "RN";
  if (r === "HM" || r === "HEAD_MASTER") return "HM";
  if (r === "HR") return "HR";
  return "STATE_COORDINATOR";
}

// Backwards-compatible exports used by server.ts and legacy imports
export const ROLE_GUIDE_PRESETS: RoleGuideConfig[] = ROLE_PLAYBOOK_ORDER.map((key) => {
  const p = ROLE_PLAYBOOKS[key];
  return {
    id: key.toLowerCase(),
    roleName: p.roleName,
    scopeLevel: p.scopeLevel,
    dashboardSections: p.navMap.map((n) => n.label),
    escalationTargets: p.escalatesTo,
  };
});

export const DEFAULT_COORDINATOR_GUIDE_CONFIG: RoleGuideConfig = ROLE_GUIDE_PRESETS[0];

export const COORDINATOR_ACADEMY_MODULES: CoordinatorAcademyModuleItem[] =
  ROLE_PLAYBOOKS.STATE_COORDINATOR.modules.map((m) => ({
    id: m.id,
    moduleNumber: m.moduleNumber,
    title: m.title,
    coreFocus: m.coreFocus,
    keyTasks: m.keyTasks,
    summary: m.summary,
    operationalStandard: m.standard,
    escalationBoundary: m.escalationBoundary,
  }));

export const COORDINATOR_COMPETENCY_QUESTIONS: CoordinatorCompetencyQuestion[] = [
  {
    id: "COORD-Q1",
    moduleId: "coord-1-role-scope",
    questionText:
      "A family contacts you directly as Branch Coordinator asking if their assigned caregiver can administer a new prescription injection at home. What is your required action?",
    options: [
      {
        optionKey: "A",
        text: "Approve it inside Branch Dispatch notes so the caregiver does not lose the shift.",
      },
      {
        optionKey: "B",
        text: "Refuse the medical request under VACS non-medical boundaries and escalate immediately to RN Admin to coordinate with the family's Personal Nurse or physician.",
      },
      {
        optionKey: "C",
        text: "Ask a PCA caregiver to watch a video and give the injection carefully.",
      },
      {
        optionKey: "D",
        text: "Add an extra fee to the client invoice and authorize the procedure yourself.",
      },
    ],
    correctOptionKey: "B",
    rationale:
      "Coordinators operate strictly under VACS non-medical boundaries. Any medical or invasive request must be refused for non-medical aides and escalated to RN Admin.",
  },
  {
    id: "COORD-Q2",
    moduleId: "coord-2-dashboard-nav",
    questionText:
      "When signing in at 07:30 AM WAT to open your branch shift window, which dashboard queue must you inspect FIRST if a red banner appears at the top of Overview?",
    options: [
      {
        optionKey: "A",
        text: "Assets & Kits inventory counts.",
      },
      {
        optionKey: "B",
        text: "Security Desk / Alerts & Escalations to acknowledge incoming Emergency Notifications and route RN support.",
      },
      {
        optionKey: "C",
        text: "Internal Academy course templates.",
      },
      {
        optionKey: "D",
        text: "App Gateway download links.",
      },
    ],
    correctOptionKey: "B",
    rationale:
      "Unresolved Emergency Notifications in Alerts / Security Desk carry the highest urgency and must be triaged first before routine scheduling.",
  },
  {
    id: "COORD-Q3",
    moduleId: "coord-3-shift-coverage",
    questionText:
      "You need to cover an urgent Dementia & Memory Care shift (Tier 3) in New Owerri. Caregiver Tunde holds PCA (Tier 1 Foundation) and is available nearby. What does Coordinator policy require?",
    options: [
      {
        optionKey: "A",
        text: "Assign Tunde immediately because he lives close to the landmark.",
      },
      {
        optionKey: "B",
        text: "Do NOT assign Tunde; Tier 3 Dementia & Memory Care shifts require an SCA I or SCA II certified caregiver. Select an eligible SCA caregiver or escalate coverage options.",
      },
      {
        optionKey: "C",
        text: "Change Tunde's rank label manually in your local notes for one day.",
      },
      {
        optionKey: "D",
        text: "Have Tunde work without clocking in so the system block does not trigger.",
      },
    ],
    correctOptionKey: "B",
    rationale:
      "Coordinators must enforce Rank & Shift Eligibility at assignment time. PCA staff cannot be assigned to Tier 2+, Dementia (SCA I+), or Bedbound/Palliative (SCA II) shifts.",
  },
  {
    id: "COORD-Q4",
    moduleId: "coord-3-shift-coverage",
    questionText:
      "At 07:05 AM WAT, an incoming daytime caregiver reports they are blocked from clocking in because the graveyard caregiver forgot to complete Sign-Out & Shift Handover. How should you resolve this?",
    options: [
      {
        optionKey: "A",
        text: "Contact the outgoing caregiver to finish Sign-Out & Handover properly, or submit a formal Unlock Request with a clear reason to Super Admin if unreachable.",
      },
      {
        optionKey: "B",
        text: "Tell the incoming caregiver to log in using the outgoing caregiver's phone.",
      },
      {
        optionKey: "C",
        text: "Wait until evening shift change to document the shift.",
      },
      {
        optionKey: "D",
        text: "Tell the caregiver to skip clock-in and send a WhatsApp voice note instead.",
      },
    ],
    correctOptionKey: "A",
    rationale:
      "Single-staff shift locks can only be cleared via proper caregiver Sign-Out + Handover or a Super Admin force-release override following a formal Coordinator unlock request.",
  },
  {
    id: "COORD-Q5",
    moduleId: "coord-4-verification-alerts",
    questionText:
      "While auditing Proof & Wellness Logs for a daytime visit, you notice a caregiver uploaded a blurry old gallery screenshot instead of a live camera photo for meal verification, alongside an incomplete vital log. What is your direct action?",
    options: [
      {
        optionKey: "A",
        text: "Approve the shift for payroll anyway to avoid delays.",
      },
      {
        optionKey: "B",
        text: "Flag the proof discrepancy, require a live camera capture and complete log from the caregiver immediately, and notify RN Admin if wellness data is abnormal or missing.",
      },
      {
        optionKey: "C",
        text: "Type estimated vital sign numbers into the log yourself.",
      },
      {
        optionKey: "D",
        text: "Delete the client's care log history for the day.",
      },
    ],
    correctOptionKey: "B",
    rationale:
      "VACS enforces live camera-only proof and accurate caregiver-recorded wellness observations. Coordinators never fabricate numbers or approve unverified gallery uploads.",
  },
  {
    id: "COORD-Q6",
    moduleId: "coord-5-quality-reporting",
    questionText:
      "Which combination of actions is strictly OUTSIDE Coordinator direct authority and requires Super Admin or RN Admin action?",
    options: [
      {
        optionKey: "A",
        text: "Assigning an eligible caregiver to a morning shift and adding landmark travel notes.",
      },
      {
        optionKey: "B",
        text: "Force-releasing an active client shift lock, altering Caregiver Bank Payout Vault details, voiding invoices, or granting RN Quality & Care Plan sign-off.",
      },
      {
        optionKey: "C",
        text: "Reviewing pending Care Kit issues in Security Desk and tracking attendance.",
      },
      {
        optionKey: "D",
        text: "Preparing a daily branch coverage summary for leadership.",
      },
    ],
    correctOptionKey: "B",
    rationale:
      "Force-releasing shift locks, voiding invoices, altering payout vaults, and granting RN quality sign-off are restricted strictly to Super Admin or RN Admin.",
  },
  {
    id: "COORD-Q7",
    moduleId: "coord-3-shift-coverage",
    questionText:
      "A 24-Hour Live-In caregiver reaches Day 6 of a 7-day episodic rotation. What proactive step must the Coordinator verify in Scheduling & Client Assessments?",
    options: [
      {
        optionKey: "A",
        text: "Nothing until Day 8 when the caregiver stops answering calls.",
      },
      {
        optionKey: "B",
        text: "Confirm the Day-7 relief caregiver (HCA / SCA eligible), verify travel/landmark briefing, and ensure structured rotation handover is scheduled.",
      },
      {
        optionKey: "C",
        text: "Ask the client's neighbor to cover Day 7 informally.",
      },
      {
        optionKey: "D",
        text: "Convert the shift to unlogged standby hours automatically.",
      },
    ],
    correctOptionKey: "B",
    rationale:
      "Mandatory Day-7 rotations prevent caregiver burnout and keep coverage seamless through pre-assigned eligible relief staff.",
  },
  {
    id: "COORD-Q8",
    moduleId: "coord-4-verification-alerts",
    questionText:
      "A caregiver calls you stating their client's oxygen saturation is 88% and breathing is labored. As Coordinator, what is the right triage sequence?",
    options: [
      {
        optionKey: "A",
        text: "Tell the caregiver to turn the oxygen cylinder knob up to 8 L/min and call back tomorrow.",
      },
      {
        optionKey: "B",
        text: "Keep the caregiver with the client seated upright, escalate immediately to RN Admin and emergency dispatch (112 / VACS line), and monitor Alerts until RN & Super Admin confirm resolution.",
      },
      {
        optionKey: "C",
        text: "Mark the shift completed early so the caregiver can go home.",
      },
      {
        optionKey: "D",
        text: "Ask the caregiver to send a routine Shift Handover at 07:00 PM WAT.",
      },
    ],
    correctOptionKey: "B",
    rationale:
      "SpO2 < 90% is a critical safety red flag. Coordinators never issue medical orders; they ensure immediate RN Admin and emergency dispatch escalation while tracking live resolution.",
  },
  {
    id: "COORD-Q9",
    moduleId: "coord-2-dashboard-nav",
    questionText:
      "Where do you separate incoming Caregiver Careers applications from incoming family care requests, and which view evaluates the client's care needs and shift expectations before final active onboarding?",
    options: [
      {
        optionKey: "A",
        text: "Do everything inside Assets & Kits so nothing is missed.",
      },
      {
        optionKey: "B",
        text: "Use Applicant & Enrollment Intake for dual-stream intake screening (Clients vs Careers), use Client Care Assessments to match care needs, scope, and shifts, then manage the finalized record in Clients.",
      },
      {
        optionKey: "C",
        text: "Skip Client Care Assessments and move every new submission straight into Scheduling.",
      },
      {
        optionKey: "D",
        text: "Merge caregiver job applications into Active Clients for faster dispatch.",
      },
    ],
    correctOptionKey: "B",
    rationale:
      "Applicant & Enrollment Intake handles initial dual-stream screening (Clients vs Careers), Client Care Assessments handles care-need evaluation and tier/shift readiness, and Clients holds active onboarded records.",
  },
];

export function buildParameterizedRoleGuide(
  config: RoleGuideConfig,
  basePath = "/admin/coordinator"
): RoleGuideSection[] {
  const match = ROLE_PLAYBOOK_ORDER.map((k) => ROLE_PLAYBOOKS[k]).find(
    (p) => p.roleKey.toLowerCase() === config.id.toLowerCase() || p.roleName === config.roleName
  );
  const playbook = match || ROLE_PLAYBOOKS.STATE_COORDINATOR;
  return [
    {
      sectionNumber: 1,
      id: "navigation-map",
      heading: "Dashboard Map",
      subtitle: playbook.portalLabel,
      summary: playbook.summary,
      blocks: playbook.navMap.map((n) => ({
        title: n.label,
        detail: n.purpose,
        actionSteps: [n.firstAction],
        badgeLabel: n.stage,
        routePath: `${basePath}${n.routeSuffix}`,
      })),
    },
  ];
}

export function buildReusableGuidePromptText(config: RoleGuideConfig): string {
  return `${config.roleName} - Operations Guide\nScope: ${config.scopeLevel}\nEscalates To: ${config.escalationTargets.join(", ")}`;
}
