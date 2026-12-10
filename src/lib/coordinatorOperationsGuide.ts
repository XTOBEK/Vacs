export interface RoleGuideConfig {
  id: string;
  roleName: string;
  scopeLevel: string;
  dashboardSections: string[];
  escalationTargets: string[];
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

export const ROLE_GUIDE_PRESETS: RoleGuideConfig[] = [
  {
    id: "coordinator",
    roleName: "Coordinator (Branch / State Manager)",
    scopeLevel: "Branch / State operations management under non-medical care boundaries",
    dashboardSections: [
      "Overview/Dispatch Board",
      "Applicant & Enrollment Intake",
      "Client Care Assessments",
      "Active Clients & Care Plans",
      "Shifts (12-hour AM/PM WAT)",
      "Caregivers & Ranks",
      "Proof & Wellness Logs",
      "Alerts/Escalations",
      "Reports",
    ],
    escalationTargets: ["Super Admin", "RN Admin"],
  },
  {
    id: "rn-supervisor",
    roleName: "RN Supervisor (Non-Medical Quality & Safety Lead)",
    scopeLevel: "Branch / State non-medical care plan oversight, vitals triage & rank clearance",
    dashboardSections: [
      "Applicant & Enrollment Intake",
      "Client Care Assessments",
      "Caregivers & Academy Promotions",
      "Care Logs & Vitals Thresholds",
      "Emergency Alerts & SBAR",
      "Branch Audit Summaries",
    ],
    escalationTargets: ["Super Admin", "Emergency 112 / Personal Physician"],
  },
  {
    id: "state-ops-lead",
    roleName: "State Operations Lead (Multi-Branch Manager)",
    scopeLevel: "Multi-branch workforce coverage, quality parity & dispatch SLA oversight",
    dashboardSections: [
      "Regional Overview Board",
      "Applicant & Enrollment Intake",
      "Client Care Assessments",
      "Cross-Branch Shifts (12-hour AM/PM WAT)",
      "Caregivers & Ranks",
      "Active Clients & Care Plans",
      "Alerts/Escalations",
      "Payroll & Branch Reports",
    ],
    escalationTargets: ["Super Admin", "Lead RN Supervisor"],
  },
];

export const DEFAULT_COORDINATOR_GUIDE_CONFIG: RoleGuideConfig = ROLE_GUIDE_PRESETS[0];

export const COORDINATOR_ACADEMY_MODULES: CoordinatorAcademyModuleItem[] = [
  {
    id: "coord-1-role-scope",
    moduleNumber: 1,
    title: "Role Scope & Boundaries",
    coreFocus: "Operating as a branch or state manager within VACS",
    keyTasks: [
      "Enforce non-medical boundaries on all client visits and dispatches",
      "Follow escalation paths to RN Admin and Super Admin",
      "Avoid unauthorized system, financial, or disciplinary overrides",
    ],
    summary:
      "You coordinate caregiver coverage, logistics, and branch readiness across your assigned hub without acting as a medical provider or overriding Super Admin controls.",
    operationalStandard:
      "Confirm every client request passes RN Care Readiness before dispatch, and ensure caregivers strictly observe, assist, and log rather than diagnose or medicate.",
    escalationBoundary:
      "Escalate wellness or safety concerns to RN Admin immediately; escalate system permissions, lock overrides, and billing exceptions to Super Admin.",
  },
  {
    id: "coord-2-dashboard-nav",
    moduleNumber: 2,
    title: "Dashboard Navigation & Intake-to-Care Sequence",
    coreFocus: "Moving cleanly from intake screening to care assessment and active scheduling",
    keyTasks: [
      "Stage 1 (Applicant & Enrollment Intake): Screen incoming Client Enrollments separately from Careers job applications",
      "Stage 2 (Client Care Assessments): Evaluate care needs, non-medical scope, service tier fit, and 12-hour shift expectations",
      "Stage 3 (Active Clients & Scheduling): Activate vetted client records and monitor alert queues in Security Desk",
    ],
    summary:
      "Keep intake screening, care-need evaluation, and active client onboarding separate so no client is approved before care needs are checked or left waiting once cleared.",
    operationalStandard:
      "Follow the exact 3-step order every day: check red Emergency banners on Overview first, triage Applicant & Enrollment Intake completeness, then complete Client Care Assessments before Scheduling.",
    escalationBoundary:
      "Do not approve final Super Admin hiring/client overrides, modify CMS pricing, void invoices, or unlock active shift concurrency locks without Super Admin review.",
  },
  {
    id: "coord-3-shift-coverage",
    moduleNumber: 3,
    title: "Shift & Coverage Operations",
    coreFocus: "Keeping 12-hour AM/PM WAT shifts covered",
    keyTasks: [
      "Assign rank-eligible caregivers (HCA I/II, SCA I/II) by care tier",
      "Spot uncovered Morning, Daytime, Graveyard, or Day-7 rotation slots early",
      "Handle last-minute call-outs and caregiver swap requests cleanly",
    ],
    summary:
      "Keep all scheduled 12-hour AM/PM WAT blocks covered while strictly respecting caregiver rank gating and single-staff-per-client concurrency locks.",
    operationalStandard:
      "Never force an HCA I into Tier 2+ ADLs, Tier 3 dementia/memory cases, Tier 4 bedbound/palliative comfort, or Tier 5 surge visits.",
    escalationBoundary:
      "If an outgoing caregiver failed to sign out and submit handover, request a Super Admin lock unlock with a clear reason rather than telling the relief caregiver to bypass clock-in.",
  },
  {
    id: "coord-4-verification-alerts",
    moduleNumber: 4,
    title: "Verification & Alert Handling",
    coreFocus: "Checking proof-of-service and handling urgent flags",
    keyTasks: [
      "Review live camera-only activity proof and Reject gallery uploads",
      "Check manual wellness log entries for completeness and WAT timestamps",
      "Respond promptly to emergency alert dispatches and Security Desk tickets",
    ],
    summary:
      "Verify that active visits have genuine live camera proof, timely wellness logs, and rapid triage on incoming Security Desk or Emergency alerts.",
    operationalStandard:
      "Audit Care Log timestamps in 12-hour hh:mm AM/PM WAT format and confirm Dispatch Issue or Care Kit Issue tickets receive immediate follow-up.",
    escalationBoundary:
      "Never clear or dismiss safety red flags (abnormal vitals, falls, low oxygen) independently; route immediately to RN Admin and keep Super Admin informed.",
  },
  {
    id: "coord-5-quality-reporting",
    moduleNumber: 5,
    title: "Branch Quality & Reporting",
    coreFocus: "Maintaining branch standards and handover clarity",
    keyTasks: [
      "Audit shift handover notes and Day-7 live-in rotation transitions",
      "Track attendance reliability, late arrivals, and compliance strike flags",
      "Prepare concise branch coverage and quality summaries for leadership",
    ],
    summary:
      "Keep your branch reliable by tracking late check-ins, handover quality, client satisfaction cues, and shift readiness metrics ahead of payroll lock.",
    operationalStandard:
      "Verify shift logs and handovers are closed cleanly before payroll cycle export so caregiver pay matches verified completed service blocks.",
    escalationBoundary:
      "Payroll rate adjustments, strike reversals, and staff suspensions or terminations belong strictly to RN Admin / Super Admin governance.",
  },
];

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
        text: "Ask an HCA I caregiver to watch a video and give the injection carefully.",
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
      "You need to cover an urgent Dementia & Memory Care shift (Tier 3) in New Owerri. Caregiver Tunde holds HCA I (Tier 1 Foundation) and is available nearby. What does Coordinator policy require?",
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
      "Coordinators must enforce Rank & Shift Eligibility at assignment time. HCA I staff cannot be assigned to Tier 2+, Dementia (SCA I+), or Bedbound/Palliative (SCA II) shifts.",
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
        text: "Confirm the Day-7 relief caregiver (HCA II / SCA eligible), verify travel/landmark briefing, and ensure structured rotation handover is scheduled.",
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
  const escList = config.escalationTargets.join(" and ");
  const sectionsText = config.dashboardSections.join(", ");

  return [
    {
      sectionNumber: 1,
      id: "role-overview",
      heading: "1. ROLE OVERVIEW & OPERATING MANDATE",
      subtitle: `${config.roleName} · ${config.scopeLevel}`,
      summary: `As ${config.roleName}, you own day-to-day operational continuity across ${config.scopeLevel}. You connect clients, caregivers, and supervisors while protecting VACS non-medical boundaries and escalating immediately to ${escList} whenever RN oversight, disciplinary, or system authority is required.`,
      blocks: [
        {
          title: "Daily Operational Ownership",
          detail:
            "Keep shift schedules covered, verify timely caregiver arrivals and handovers, clear branch dispatch notes, and track open client assessments across your assigned zone.",
          actionSteps: [
            "Ensure 100% of scheduled 12-hour AM/PM WAT windows have an eligible, KYC-verified caregiver assigned before shift start.",
            "Keep client landmark instructions, gate passcodes, and Day-7 rotation relief details current for field staff.",
            "Coordinate Care Kit readiness and Dispatch Issue resolution in Security Desk.",
          ],
          badgeLabel: "Direct Ownership",
        },
        {
          title: "Strict Non-Medical & Scope Stop Line",
          detail: `Never cross into medical diagnosis, medication dosing, wound care, or unauthorized system edits. Route wellness/safety questions and system overrides strictly to ${escList}.`,
          actionSteps: [
            "Never advise families or caregivers on prescription changes, injections, or oxygen flow rates.",
            "Never approve an unqualified caregiver (such as HCA I on dementia or bedbound cases) to fill a coverage gap.",
            "Never modify caregiver bank payout accounts, invoice voids, or RN quality readiness sign-offs.",
          ],
          badgeLabel: "Hard Stop Boundary",
        },
      ],
    },
    {
      sectionNumber: 2,
      id: "navigation-map",
      heading: "2. DASHBOARD NAVIGATION MAP",
      subtitle: `Primary Views: ${sectionsText}`,
      summary:
        "Use this section-by-section map to move directly between queues without losing context during busy morning and evening WAT shift turnovers.",
      blocks: config.dashboardSections.map((sectionName, idx) => {
        const lower = sectionName.toLowerCase();
        const intakeRoute = basePath.includes("/coordinator")
          ? `${basePath}/applicants`
          : `${basePath}/enrollments`;

        if (lower.includes("overview") || lower.includes("dispatch")) {
          return {
            title: sectionName,
            detail:
              "Your operational command center showing active clients, caregiver headcount by rank, pending intake counts, upcoming shifts, and unresolved emergency banners.",
            actionSteps: [
              "Check top red Emergency Notification banner before any routine work.",
              "Verify Pending Review client care assessment counts and Pending Care Kit counts.",
            ],
            badgeLabel: `View ${idx + 1}`,
            routePath: basePath,
          };
        }
        if (lower.includes("intake") || lower.includes("applicant") || lower.includes("career")) {
          return {
            title: sectionName,
            detail:
              "Stage 1 dual-stream intake triage: screen incoming Client Enrollments separately from Careers staff applications and verify completeness.",
            actionSteps: [
              "Keep Incoming Client Enrollments separate from Careers Staff Applicants.",
              "Verify contact, branch, and submission completeness before Client Care Assessment or Super Admin sign-off.",
            ],
            badgeLabel: "Stage 1: Intake",
            routePath: intakeRoute,
          };
        }
        if (lower.includes("assessment")) {
          return {
            title: sectionName,
            detail:
              "Stage 2 care matching and readiness: evaluate client care requirements, non-medical scope boundaries, service tier fit, RN readiness, and 12-hour shift expectations.",
            actionSteps: [
              "Confirm RN Care Readiness and non-medical boundaries before activating care.",
              "Verify caregiver rank matches the client care tier before finalizing assignment.",
            ],
            badgeLabel: "Stage 2: Care Match",
            routePath: `${basePath}/assessments`,
          };
        }
        if (lower.includes("shift") || lower.includes("scheduling")) {
          return {
            title: sectionName,
            detail:
              "12-hour AM/PM WAT schedule builder and live shift ledger enforcing single-staff concurrency and service-tier rank gates.",
            actionSteps: [
              "Filter upcoming Morning, Daytime, Graveyard, and 24-Hour Live-In shifts for uncovered slots.",
              "Verify Care Specialty Gate (General, Dementia/Memory, Bedbound/Palliative) matches caregiver rank.",
            ],
            badgeLabel: `View ${idx + 1}`,
            routePath: `${basePath}/scheduling`,
          };
        }
        if (lower.includes("caregiver") || lower.includes("rank")) {
          return {
            title: sectionName,
            detail:
              "Workforce roster displaying rank tiers (HCA I/II, SCA I/II), KYC verification status, Care Kit clearance, and active visit lock state.",
            actionSteps: [
              "Check VerificationStatus = VERIFIED and KitStatus = VERIFIED prior to dispatch.",
              "Monitor compliance strikes and refer Tier 3/4 promotion candidates to RN/Super Admin.",
            ],
            badgeLabel: `View ${idx + 1}`,
            routePath: `${basePath}/staff`,
          };
        }
        if (lower.includes("client") || lower.includes("plan")) {
          return {
            title: sectionName,
            detail:
              "Stage 3 active client records: finalized onboarded households, landmarks, care plans, and Day-7 rotation schedules.",
            actionSteps: [
              "Confirm client passed Stage 1 Intake and Stage 2 Care Assessment before scheduling shifts.",
              "Verify landmark directions and Day-7 rotation notes in the client record.",
            ],
            badgeLabel: "Stage 3: Active",
            routePath: `${basePath}/clients`,
          };
        }
        if (lower.includes("proof") || lower.includes("log") || lower.includes("wellness")) {
          return {
            title: sectionName,
            detail:
              "Live care activity stream containing meal %, hydration mL, wellness readings, live camera proof thumbnails, and shift handovers.",
            actionSteps: [
              "Inspect timestamps (12h AM/PM WAT) and confirm photos are live camera captures.",
              "Escalate any abnormal vital thresholds or missing logs to RN Admin immediately.",
            ],
            badgeLabel: `View ${idx + 1}`,
            routePath: `${basePath}/care-log`,
          };
        }
        if (lower.includes("alert") || lower.includes("escalation") || lower.includes("emergency")) {
          return {
            title: sectionName,
            detail:
              "Security Desk & Emergency Notification queue tracking Dispatch Issues, Care Kit Issues, hazard reports, and active lock unlock requests.",
            actionSteps: [
              "Resolve branch Dispatch Issues and Care Kit shortages directly.",
              `Route urgent health escalations and shift-lock force-release requests to ${escList}.`,
            ],
            badgeLabel: `View ${idx + 1}`,
            routePath: `${basePath}/security`,
          };
        }
        return {
          title: sectionName,
          detail:
            "Shift completion metrics, verified payroll readiness counts, attendance trends, and branch operational handover summaries.",
          actionSteps: [
            "Reconcile completed verified shifts vs. flagged or incomplete handovers before cycle close.",
            `Share concise daily coverage and exception summary with ${escList}.`,
          ],
          badgeLabel: `View ${idx + 1}`,
          routePath: `${basePath}/finances`,
        };
      }),
    },
    {
      sectionNumber: 3,
      id: "daily-routines",
      heading: "3. DAILY & SHIFT-BY-SHIFT ROUTINES",
      subtitle: "12-Hour AM / PM WAT Operational Cadence",
      summary:
        "Consistent morning and evening checks catch missed clock-ins, unverified photos, and uncovered live-in rotations before clients feel any service gap.",
      blocks: [
        {
          title: "Morning Shift Launch Check (06:45 AM to 08:30 AM WAT)",
          detail:
            "Confirm outgoing graveyard staff completed Sign-Out and Shift Handover so incoming daytime/morning caregivers acquire the client lock on time.",
          actionSteps: [
            "Open Shifts & Overview to verify every 07:00 AM / 08:00 AM WAT shift transitions to ONGOING.",
            "Call any caregiver missing clock-in within 10 minutes of scheduled start; trigger backup standby if unreachable after 15 minutes.",
            "Confirm pending overnight Security Desk or Emergency flags are acknowledged.",
          ],
          badgeLabel: "AM Routine",
        },
        {
          title: "Midday Proof & Care Log Audit (12:30 PM to 02:00 PM WAT)",
          detail:
            "Spot-check Proof & Wellness Logs across active households to verify live camera compliance and objective hydration/meal tracking.",
          actionSteps: [
            "Verify afternoon Tier 1 (01:00 PM WAT) arrivals clear single-staff concurrency.",
            "Check live camera proof captures and confirm zero gallery re-uploads.",
            "Review Day 6/7 live-in rotation alerts and lock in relief staff for tomorrow.",
          ],
          badgeLabel: "Midday Audit",
        },
        {
          title: "Evening Handover & Graveyard Cutover (06:45 PM to 09:15 PM WAT)",
          detail:
            "Ensure daytime shifts conclude with submitted Shift Handover forms and night/graveyard staff (07:00 PM WAT) are safely settled.",
          actionSteps: [
            "Verify Shift Handover completion so client locks return cleanly to COMPLETED/ready state.",
            "Confirm Safe Check-In status for night staff and evening arrivals.",
            `Publish brief End-of-Day Branch Status Note for ${escList}.`,
          ],
          badgeLabel: "PM Routine",
        },
      ],
    },
    {
      sectionNumber: 4,
      id: "exception-playbook",
      heading: "4. EXCEPTION & ALERT PLAYBOOK",
      subtitle: `Clear Triage Steps & Escalation Triggers -> ${escList}`,
      summary:
        "When something breaks on a live shift, follow these exact decision rules so routine branch logistics stay fast and high-risk issues reach RN or Super Admin immediately.",
      blocks: [
        {
          title: "Scenario A: Caregiver Late or Absent for Scheduled Shift",
          detail:
            "Immediate coverage protection without breaking rank eligibility rules.",
          actionSteps: [
            "Direct Action: Attempt phone check at +10 min; notify client family politely of ETA.",
            "Direct Action: If unreachable at +15 min, dispatch a rank-eligible standby caregiver from the same hub.",
            "Escalate: Log attendance/reliability note for RN/Super Admin strike review if unexcused no-show occurs.",
          ],
          badgeLabel: "Coverage Gap",
        },
        {
          title: "Scenario B: Rank or Tier Mismatch During Assignment",
          detail:
            "Prevent under-trained staff from entering high-acuity, dementia, or bedbound homes.",
          actionSteps: [
            "Direct Action: Respect the dashboard lock; filter roster strictly to HCA II+, SCA I+, or SCA II as required by tier/specialty.",
            "Escalate: If zero eligible staff exist in your hub, escalate to State Operations / Super Admin for cross-branch temporary dispatch. Never override rank.",
          ],
          badgeLabel: "Rank Gate",
        },
        {
          title: "Scenario C: Incomplete Wellness Log or Missing Live Proof",
          detail:
            "Protect billing accuracy and client safety audit trails.",
          actionSteps: [
            "Direct Action: Message caregiver immediately to capture live camera proof and complete missing meal/hydration/handover fields.",
            "Escalate: If wellness values appear abnormal or falsified, alert RN Admin immediately for quality verification and flag shift for payroll hold.",
          ],
          badgeLabel: "Proof Exception",
        },
        {
          title: "Scenario D: Active Shift Lock Conflict or Emergency Alert",
          detail:
            "Handle blocked clock-ins and critical incidents cleanly.",
          actionSteps: [
            "Direct Action (Lock Conflict): Contact outgoing staff to submit Sign-Out & Handover first.",
            "Escalate (Lock Override): Submit Request Unlock to Super Admin with staff name and reason.",
            "Escalate (Emergency Alert): Immediately coordinate with RN Admin and 112 / VACS Emergency Dispatch while keeping family updated.",
          ],
          badgeLabel: "Urgent Escalation",
        },
      ],
    },
    {
      sectionNumber: 5,
      id: "permissions-checklist",
      heading: "5. PERMISSIONS, GUARDRAILS & ROLE CHECKLIST",
      subtitle: "Direct Authority vs. Escalated Governance + Launch Readiness",
      summary: `Before managing a live VACS branch, verify every boundary between ${config.roleName} actions and ${escList} authority, and complete the readiness checklist below.`,
      blocks: [
        {
          title: "Allowed Directly vs. Requires Escalation",
          detail:
            "Clear separation of duties prevents accidental compliance, payroll, or safety boundary violations.",
          actionSteps: [
            "DIRECT ACTION: Assign rank-eligible caregivers to scheduled shifts and update landmark/travel dispatch notes.",
            "DIRECT ACTION: Triage branch Dispatch Issues & Care Kit Issues, verify live camera proof, and submit Super Admin unlock requests.",
            `ESCALATE TO ${escList.toUpperCase()}: Approve RN Care Plans, grant Tier 3/4 Academy promotions, force-release shift locks, reverse compliance strikes, void invoices, or alter bank vaults.`,
          ],
          badgeLabel: "RBAC Matrix",
        },
        {
          title: "Pre-Launch Coordinator Readiness Checklist",
          detail:
            "Complete every verification item before taking command of live branch operations.",
          actionSteps: [
            "Confirm understanding of VACS non-medical boundaries and 12-hour AM/PM WAT shift windows.",
            "Distinguish Stage 1 (Applicant & Enrollment Intake) from Stage 2 (Client Care Assessments) and Stage 3 (Active Clients).",
            "Demonstrate filtering caregivers by rank (HCA I/II, SCA I/II) and care specialty in Scheduling & Client Care Assessments.",
            "Locate unresolved Emergency Notifications, Proof & Wellness Logs, and Super Admin Unlock Request controls.",
            "Pass the Coordinator Operations Competency Exam at 85% or higher.",
          ],
          badgeLabel: "Readiness Gate",
        },
      ],
    },
  ];
}

export function buildReusableGuidePromptText(config: RoleGuideConfig): string {
  return `Act as a Senior Operations Architect and Technical Product Writer for Visiting Angels Caregivers Solutions (VACS), a non-medical home care platform. Build a comprehensive, practical "${config.roleName} Operations & Dashboard Navigation Guide" designed for a leader who needs to operate within VACS cleanly and safely.

Parameterized Configuration:
- [ROLE_NAME]: ${config.roleName}
- [SCOPE_LEVEL]: ${config.scopeLevel}
- [DASHBOARD_SECTIONS]: ${config.dashboardSections.join(", ")}
- [ESCALATION_TARGETS]: ${config.escalationTargets.join(" and ")}

Include these exact sections in the guide:
1. ROLE OVERVIEW & OPERATING MANDATE: What ${config.roleName} owns day to day, how they support caregivers and clients under non-medical boundaries, and where their authority stops.
2. DASHBOARD NAVIGATION MAP: Section-by-section walkthrough across ${config.dashboardSections.join(", ")}.
3. DAILY & SHIFT-BY-SHIFT ROUTINES: Morning/evening (12-hour AM/PM WAT) checks, unconfirmed check-ins, live camera-only proof & wellness logs, and shift handovers.
4. EXCEPTION & ALERT PLAYBOOK: Triaging absent caregivers, rank/tier assignment mismatches, incomplete logs, and emergency alerts with clear escalation triggers to ${config.escalationTargets.join(" and ")}.
5. PERMISSIONS, GUARDRAILS & ROLE CHECKLIST: Direct actions vs. escalated governance, onboarding checklist, and competency questions.`;
}
