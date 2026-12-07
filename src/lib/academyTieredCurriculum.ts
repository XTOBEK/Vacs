import type { CaregiverRankCode, ServiceTierId } from "./vacsTypes";

export type AcademyTierNumber = 1 | 2 | 3 | 4;
export type AcademyTierId = "TIER_1" | "TIER_2" | "TIER_3" | "TIER_4";
export type AcademyCareSpecialty =
  | "GENERAL"
  | "DEMENTIA_MEMORY"
  | "BEDBOUND_PALLIATIVE";

export interface AcademyTierDefinition {
  tierId: AcademyTierId;
  tierNumber: AcademyTierNumber;
  title: string;
  targetRankLabel: string;
  targetRankCodes: string[];
  coreOperationalScope: string;
  passMarkPct: number;
  assessmentFocus: string;
  prerequisiteTiers: AcademyTierId[];
  minVerifiedShifts: number;
  maxCriticalInfractions: number;
  requiresPromotionApproval: boolean;
  requiresRnSignOff: boolean;
  badgeCode: string;
  badgeLabel: string;
}

export interface TieredAcademyCourse {
  id: string;
  tierId: AcademyTierId;
  tierNumber: AcademyTierNumber;
  orderIndex: number;
  title: string;
  summary: string;
  content: string;
  durationMins: number;
  requiredRankLabel: string;
  nonMedicalGuardrail: string;
  keyChecklist: string[];
  isPublished: boolean;
}

export interface TieredExamQuestion {
  id: string;
  tierId: AcademyTierId;
  courseId: string;
  scenarioLevel: "FOUNDATION" | "INTERMEDIATE" | "ADVANCED" | "MASTERY";
  questionText: string;
  options: {
    optionKey: "A" | "B" | "C" | "D";
    text: string;
  }[];
  correctOptionKey: "A" | "B" | "C" | "D";
  rationale: string;
}

export interface TierExamAttemptRecord {
  attemptId: string;
  tierId: AcademyTierId;
  scorePct: number;
  passed: boolean;
  attemptedAtIso: string;
  attemptedAtWat: string;
  cooldownUntilIso: string | null;
}

export interface UserCertificationRecord {
  userId: string;
  caregiverName?: string;
  currentRank: CaregiverRankCode | "NCA";
  unlockedTiers: AcademyTierId[];
  passedTiers: AcademyTierId[];
  completedModuleIds: string[];
  earnedBadges: string[];
  verifiedShiftsCount: number;
  criticalInfractions: number;
  tier3PromotionApproved: boolean;
  tier4PromotionApproved: boolean;
  rnSignOffTier4: boolean;
  promotionApprovedBy?: string | null;
  promotionApprovedAtIso?: string | null;
  cooldowns: Partial<Record<AcademyTierId, string>>;
  recentAttempts: TierExamAttemptRecord[];
  updatedAtIso?: string;
}

export const ACADEMY_TIERS: AcademyTierDefinition[] = [
  {
    tierId: "TIER_1",
    tierNumber: 1,
    title: "Tier 1: Foundation",
    targetRankLabel: "NCA / HCA I (Entry-Level)",
    targetRankCodes: ["NCA", "PCA", "HCA_I"],
    coreOperationalScope:
      "Companionship, household upkeep, errands, basic meal prep, safety observation",
    passMarkPct: 80,
    assessmentFocus:
      "Safety rules, red-flag recognition, when to stop and call the supervising RN, and app compliance",
    prerequisiteTiers: [],
    minVerifiedShifts: 0,
    maxCriticalInfractions: 0,
    requiresPromotionApproval: false,
    requiresRnSignOff: false,
    badgeCode: "BADGE_TIER_1_FOUNDATION",
    badgeLabel: "Tier 1 Foundation (NCA / HCA I)",
  },
  {
    tierId: "TIER_2",
    tierNumber: 2,
    title: "Tier 2: Intermediate",
    targetRankLabel: "HCA II (Experienced)",
    targetRankCodes: ["HCA_II"],
    coreOperationalScope: "Hands-on ADLs, wellness logging, fall prevention",
    passMarkPct: 85,
    assessmentFocus:
      "Scenario-based questions on safe physical handling, observation vs. diagnosis, and RN escalation",
    prerequisiteTiers: ["TIER_1"],
    minVerifiedShifts: 0,
    maxCriticalInfractions: 0,
    requiresPromotionApproval: false,
    requiresRnSignOff: false,
    badgeCode: "BADGE_TIER_2_INTERMEDIATE",
    badgeLabel: "Tier 2 Intermediate ADLs (HCA II)",
  },
  {
    tierId: "TIER_3",
    tierNumber: 3,
    title: "Tier 3: Advanced",
    targetRankLabel: "SCA I (Senior Caregiver I)",
    targetRankCodes: ["SCA_I"],
    coreOperationalScope:
      "Complex non-medical cases, memory care, post-hospital home recovery support",
    passMarkPct: 90,
    assessmentFocus:
      "Case-study evaluations on behavioral triggers, environmental stabilization, and family dynamics",
    prerequisiteTiers: ["TIER_1", "TIER_2"],
    minVerifiedShifts: 10,
    maxCriticalInfractions: 0,
    requiresPromotionApproval: true,
    requiresRnSignOff: false,
    badgeCode: "BADGE_TIER_3_ADVANCED_SCA1",
    badgeLabel: "Tier 3 Memory & Recovery Care (SCA I)",
  },
  {
    tierId: "TIER_4",
    tierNumber: 4,
    title: "Tier 4: Mastery",
    targetRankLabel: "SCA II (Senior Caregiver II)",
    targetRankCodes: ["SCA_II"],
    coreOperationalScope:
      "High-acuity non-medical care, bedbound comfort, end-of-life support, field mentoring",
    passMarkPct: 95,
    assessmentFocus:
      "High-stakes situational judgment, dispatch execution while awaiting medical help, and RN supervisor sign-off",
    prerequisiteTiers: ["TIER_1", "TIER_2", "TIER_3"],
    minVerifiedShifts: 25,
    maxCriticalInfractions: 0,
    requiresPromotionApproval: true,
    requiresRnSignOff: true,
    badgeCode: "BADGE_TIER_4_MASTERY_SCA2",
    badgeLabel: "Tier 4 Bedbound & Palliative Mastery (SCA II)",
  },
];

export const TIERED_ACADEMY_COURSES: TieredAcademyCourse[] = [
  // TIER 1: FOUNDATION (NCA / HCA I)
  {
    id: "t1-ethics-boundaries",
    tierId: "TIER_1",
    tierNumber: 1,
    orderIndex: 1,
    title: "VACS Ethics, Boundaries & Non-Medical Scope",
    summary:
      "Observe, assist, and report without diagnosing, prescribing, or administering medical treatment.",
    content:
      "VACS Foundation caregivers deliver warm non-medical support in Nigerian homes. Never administer injections, adjust medication dosages, diagnose illnesses, or accept private side payments outside VACS Dispatch. When you notice sudden confusion, chest discomfort, or abnormal readings, stop non-essential tasks and notify your Supervising RN immediately.",
    durationMins: 15,
    requiredRankLabel: "NCA / HCA I",
    nonMedicalGuardrail:
      "Strictly observe, assist, and report. Never prescribe, administer pills/injections, or diagnose.",
    keyChecklist: [
      "Decline any private cash side-arrangements outside VACS Dispatch",
      "Remind clients verbally on pre-packaged doses without handling prescriptions",
      "Stop immediately and call Supervising RN on any urgent red flag",
    ],
    isPublished: true,
  },
  {
    id: "t1-hygiene-sanitation",
    tierId: "TIER_1",
    tierNumber: 1,
    orderIndex: 2,
    title: "Home Hygiene, Sanitation & Basic Infection Control",
    summary:
      "20-second friction hand hygiene, clean-vs-soiled separation, and domestic surface disinfection.",
    content:
      "Prevent cross-contamination across bedrooms, bathrooms, and kitchens. Follow the 20-second soap-and-running-water handwashing protocol before and after client contact, turn off manual taps with a clean paper barrier, and separate bathroom cloths from kitchen surfaces.",
    durationMins: 15,
    requiredRankLabel: "NCA / HCA I",
    nonMedicalGuardrail:
      "Perform external environmental sanitation only; never perform sterile medical wound dressing.",
    keyChecklist: [
      "Wash hands for 20 seconds covering palms, backs, webs, thumbs, wrists, and cuticles",
      "Roll soiled laundry inward away from VACS scrubs",
      "Keep kitchen prep cloths strictly separate from bathroom cleaning cloths",
    ],
    isPublished: true,
  },
  {
    id: "t1-dignity-privacy",
    tierId: "TIER_1",
    tierNumber: 1,
    orderIndex: 3,
    title: "Client Dignity, Privacy & Communication",
    summary:
      "Knock-and-wait entry, respectful Nigerian address, privacy draping, and household confidentiality.",
    content:
      "Every visit begins with knocking, waiting for acknowledgment, greeting the client by their preferred title, and explaining every planned activity before touching belongings. Keep family health and financial details strictly confidential inside VACS systems.",
    durationMins: 12,
    requiredRankLabel: "NCA / HCA I",
    nonMedicalGuardrail:
      "Respect personal boundaries and confidentiality; never discuss client details with neighbors or on social media.",
    keyChecklist: [
      "Knock, pause, and greet respectfully by preferred name/title",
      "Close curtains/doors before any personal assistance",
      "Keep household details inside encrypted VACS Care Logs only",
    ],
    isPublished: true,
  },
  {
    id: "t1-nutrition-hydration",
    tierId: "TIER_1",
    tierNumber: 1,
    orderIndex: 4,
    title: "Basic Nutrition, Hydration & Meal Prep",
    summary:
      "Safe food hygiene, reheating approved meals, upright meal posture, and hydration tracking.",
    content:
      "Prepare and serve only approved meals aligned with the family or dietician plan. Seat clients upright at 90 degrees during meals and for 30 minutes afterward to reduce choking risk, and log meal completion percentage and fluid intake in milliliters.",
    durationMins: 15,
    requiredRankLabel: "NCA / HCA I",
    nonMedicalGuardrail:
      "Never alter therapeutic diets or feed through tubes; halt intake immediately if coughing or gurgly voice occurs.",
    keyChecklist: [
      "Seat client upright at 90 degrees before offering food or water",
      "Stop feeding immediately and call RN if client coughs on thin liquids",
      "Record exact meal % and hydration volume in mL",
    ],
    isPublished: true,
  },
  {
    id: "t1-app-workflows",
    tierId: "TIER_1",
    tierNumber: 1,
    orderIndex: 5,
    title: "VACS App Workflows (12h Shifts, Live Camera Proof)",
    summary:
      "Single-staff clock-in locks, 12-hour AM/PM WAT timekeeping, and live camera activity verification.",
    content:
      "Clock in strictly upon arrival in Africa/Lagos (WAT) 12-hour format using the atomic client shift lock. Upload live camera proof for key hygiene/meal/safety tasks when prompted, and complete Sign-Out plus Shift Handover before leaving.",
    durationMins: 10,
    requiredRankLabel: "NCA / HCA I",
    nonMedicalGuardrail:
      "Never share login credentials, bypass single-staff shift locks, or upload old gallery photos as live proof.",
    keyChecklist: [
      "Verify single-staff lock is clear before tapping Clock In",
      "Use live camera capture (never old photos) for required activity proof",
      "Complete Sign-Out and Shift Handover to release the client lock properly",
    ],
    isPublished: true,
  },

  // TIER 2: INTERMEDIATE (HCA II)
  {
    id: "t2-mobility-falls",
    tierId: "TIER_2",
    tierNumber: 2,
    orderIndex: 1,
    title: "Safe Mobility, Transfers & Fall Prevention",
    summary:
      "2-minute bed-edge dangling, locked wheelchair brakes, wide-base ergonomics, and dizziness stops.",
    content:
      "Before transferring a client out of bed, dangle their legs at the bed edge for 2 minutes to guard against sudden standing dizziness. Lock wheelchair brakes, clear floor rugs, keep a neutral lumbar spine, and stop any transfer immediately if pain or weakness appears.",
    durationMins: 18,
    requiredRankLabel: "HCA II",
    nonMedicalGuardrail:
      "Never force a fallen client upright if injured; keep them calm, stabilize the area, and call Supervising RN.",
    keyChecklist: [
      "Lock both wheelchair brakes and clear footrests before transfer",
      "Dangle legs 2 minutes on bed edge before standing",
      "Stop immediately and assist client to sit if sudden dizziness occurs",
    ],
    isPublished: true,
  },
  {
    id: "t2-personal-care-adls",
    tierId: "TIER_2",
    tierNumber: 2,
    orderIndex: 2,
    title: "Personal Hygiene, Bathing & Grooming Support",
    summary:
      "Draped partial bed baths, inner-forearm water warmth check, and early Stage-1 skin observation.",
    content:
      "Assist with daily bathing, grooming, and dressing while preserving warmth and privacy. Test water on your inner forearm and ask the client to confirm comfort, wash cleanest-to-soiled, and observe bony areas (heels, sacrum) for redness to report to the RN.",
    durationMins: 18,
    requiredRankLabel: "HCA II",
    nonMedicalGuardrail:
      "Observe skin redness and report to the RN; never apply unprescribed creams or perform clinical wound debridement.",
    keyChecklist: [
      "Drape with a clean bath blanket exposing one area at a time",
      "Confirm water warmth on inner forearm and verbally with client",
      "Report any persistent redness on heels or lower back to Supervising RN",
    ],
    isPublished: true,
  },
  {
    id: "t2-wellness-logs",
    tierId: "TIER_2",
    tierNumber: 2,
    orderIndex: 3,
    title: "Manual Wellness Reading Logs (Observation vs. Diagnosis)",
    summary:
      "5-minute seated rest before readings, accurate BP/HR/RR/SpO2/Temp entry, and out-of-range escalation.",
    content:
      "Record observable vital readings accurately without interpreting or diagnosing conditions. Ensure the client rests 5 minutes with feet flat before BP checks, count radial pulse with index/middle fingers for 60 seconds, and escalate critical thresholds immediately.",
    durationMins: 20,
    requiredRankLabel: "HCA II",
    nonMedicalGuardrail:
      "Log exact measured values only. Never tell a family 'he has hypertension' or 'stop taking this tablet'; escalate numbers to the RN.",
    keyChecklist: [
      "Rest client quietly for 5 minutes with arm supported at heart level",
      "Never guess, round up, or alter abnormal vital numbers",
      "Call RN immediately for BP >= 180/110, BP < 90/60, SpO2 < 90%, RR < 12 or > 24, Temp >= 38.0 C",
    ],
    isPublished: true,
  },
  {
    id: "t2-home-hazards-firstaid",
    tierId: "TIER_2",
    tierNumber: 2,
    orderIndex: 4,
    title: "Home Hazard Assessment & Basic First Aid",
    summary:
      "Walkway audits, nightlighting, electrical cord safety, minor scrape cleaning, and Security Desk incident logging.",
    content:
      "Proactively audit client hallways, bathrooms, and stairs for slip hazards, wet tiles, or loose mats. Apply basic external non-invasive first aid (cool water rinse for minor kitchen burn, clean dry cloth pressure for minor scrape) while reporting every incident in Security Desk.",
    durationMins: 16,
    requiredRankLabel: "HCA II",
    nonMedicalGuardrail:
      "Basic external first aid only; deep cuts, head bumps, burns, or suspected fractures require immediate RN and emergency call.",
    keyChecklist: [
      "Verify bathroom grab bars, dry floors, and working nightlights",
      "Log any fall, near-miss, or household hazard in Security Desk",
      "Never lift a client with suspected hip/neck pain after a fall",
    ],
    isPublished: true,
  },

  // TIER 3: ADVANCED (SCA I)
  {
    id: "t3-dementia-cognitive",
    tierId: "TIER_3",
    tierNumber: 3,
    orderIndex: 1,
    title: "Dementia, Alzheimer's & Cognitive Support",
    summary:
      "Validation therapy, structured daily cues, wandering-prevention door checks, and gentle redirection.",
    content:
      "Senior Care Assistants supporting memory-care clients preserve calm structure and emotional safety. Use short warm sentences, avoid arguing over memory gaps, validate feelings, secure courtyard exits gently, and maintain familiar daily meal and rest rhythms.",
    durationMins: 25,
    requiredRankLabel: "SCA I",
    nonMedicalGuardrail:
      "Never physically restrain, lock in rooms against safety policy, or sedate confused clients; stabilize environment and notify RN.",
    keyChecklist: [
      "Use calm one-step prompts and gentle eye-level communication",
      "Validate emotions instead of correcting memory errors harshly",
      "Check exit latches and maintain calm daytime light for sundowning",
    ],
    isPublished: true,
  },
  {
    id: "t3-behavioral-deescalation",
    tierId: "TIER_3",
    tierNumber: 3,
    orderIndex: 2,
    title: "Managing Challenging Behaviors & De-escalation",
    summary:
      "Identifying pain/hunger/noise triggers, lowering environmental stimulation, and safe space stabilization.",
    content:
      "Sudden agitation often reflects physical discomfort, dehydration, UTI symptoms, loud noise, or fear. Pause non-urgent tasks, give physical breathing room, reduce television/crowd noise, check for acute red flags, and document triggers for the RN Supervisor.",
    durationMins: 22,
    requiredRankLabel: "SCA I",
    nonMedicalGuardrail:
      "Never use physical force or unauthorized sedatives; create safe distance, remove sharp hazards, and summon RN/family support.",
    keyChecklist: [
      "Lower noise, dim harsh glare, and speak in a slow reassuring tone",
      "Check for unmet needs (hunger, toileting, pain, fever/dehydration cues)",
      "Secure hazardous objects calmly and log trigger patterns for RN review",
    ],
    isPublished: true,
  },
  {
    id: "t3-chronic-routine",
    tierId: "TIER_3",
    tierNumber: 3,
    orderIndex: 3,
    title: "Chronic Condition Support (Mobility & Routine Care)",
    summary:
      "Post-hospital discharge stabilization, stroke-safe meal/transfer pacing, and TED compression routine.",
    content:
      "Support clients recovering from hospital stays or living with stroke history, diabetes, or cardiac limitations. Follow RN-approved mobility pacing, apply TED stockings while supine before rising, monitor swelling or sudden shortness of breath, and stabilize upright posture during distress.",
    durationMins: 25,
    requiredRankLabel: "SCA I",
    nonMedicalGuardrail:
      "Never adjust insulin, blood-thinner doses, or oxygen flow dials; stabilize posture and trigger RN escalation immediately.",
    keyChecklist: [
      "Apply TED compression stockings supine with zero wrinkles before ambulation",
      "Monitor affected weak side safely during stroke-recovery transfers",
      "Escalate sudden calf swelling, chest pressure, or SpO2 drop immediately",
    ],
    isPublished: true,
  },
  {
    id: "t3-family-handover",
    tierId: "TIER_3",
    tierNumber: 3,
    orderIndex: 4,
    title: "Family Liaison & Detailed Shift Handover Reporting",
    summary:
      "Objective 12h WAT handovers, 7-day live-in rotation briefings, and SBAR-aligned RN/family updates.",
    content:
      "Act as a steady communication bridge between the household, incoming relief caregiver, and Supervising RN. Deliver precise Day-7 live-in rotation handovers covering appetite %, hydration mL, mood, mobility tolerance, and pending safety items.",
    durationMins: 18,
    requiredRankLabel: "SCA I",
    nonMedicalGuardrail:
      "Share factual care observations with authorized family contacts; route all clinical prognoses strictly through the RN.",
    keyChecklist: [
      "Complete structured digital Shift Handover before releasing client shift lock",
      "Brief incoming relief caregiver on behavioral triggers and routine preferences",
      "Use SBAR format when calling Supervising RN on shift changes",
    ],
    isPublished: true,
  },

  // TIER 4: MASTERY (SCA II)
  {
    id: "t4-bedbound-skin",
    tierId: "TIER_4",
    tierNumber: 4,
    orderIndex: 1,
    title: "Bedbound Comfort & Pressure-Area Prevention",
    summary:
      "2-hour draw-sheet repositioning, heel floating, wrinkle-free linens, and skin-change escalation.",
    content:
      "Caregivers supporting bedbound clients execute scheduled 2-hour turning schedules using draw sheets to avoid shear, float heels off the mattress with soft pillows, maintain dry wrinkle-free sheets, and photograph/report nothing externally while flagging skin changes to the RN immediately.",
    durationMins: 25,
    requiredRankLabel: "SCA II",
    nonMedicalGuardrail:
      "Never pack open ulcers or apply prescription topical dressings; use draw-sheet positioning and escalate to RN immediately.",
    keyChecklist: [
      "Use two-person or draw-sheet technique to avoid dragging fragile skin",
      "Inspect sacrum, heels, hips, and elbows every turn for redness",
      "Keep bed lowest when unattended and linens completely smooth",
    ],
    isPublished: true,
  },
  {
    id: "t4-palliative-companion",
    tierId: "TIER_4",
    tierNumber: 4,
    orderIndex: 2,
    title: "Palliative & End-of-Life Companion Support",
    summary:
      "Quiet comfort presence, dry-mouth comfort swabs, family emotional steadiness, and zero-overreach care.",
    content:
      "Honor cultural, spiritual, and personal wishes during palliative companion care. Maintain gentle voice, calm lighting, moistened oral comfort swabs (non-medical), comfortable pillow alignment, and immediate coordination with the Personal Nurse or RN for pain/breathing changes.",
    durationMins: 25,
    requiredRankLabel: "SCA II",
    nonMedicalGuardrail:
      "Never administer hospice morphine/injections or pronounce clinical death; call RN Supervisor and Personal Nurse immediately.",
    keyChecklist: [
      "Maintain peaceful room lighting, quiet dignity, and respectful family space",
      "Notify RN immediately if client shows pain grimacing, labored breathing, or unresponsiveness",
      "Preserve cultural/family rituals respectfully alongside VACS non-medical boundaries",
    ],
    isPublished: true,
  },
  {
    id: "t4-emergency-triage",
    tierId: "TIER_4",
    tierNumber: 4,
    orderIndex: 3,
    title: "Emergency Triage & VACS Alert Dispatch Execution",
    summary:
      "High-acuity stabilization (airway upright, crowd control, 112 + VACS Dispatch relay, SBAR precision).",
    content:
      "When acute crises strike (suspected stroke FAST signs, cardiac/PE symptoms, severe choking, or post-op crash), SCA II leads stabilize the environment: position safely, keep airway open without forcing liquids, delegate gate/key access for paramedics, dial 112 & VACS 0806 214 6613, and deliver crisp SBAR numbers.",
    durationMins: 25,
    requiredRankLabel: "SCA II",
    nonMedicalGuardrail:
      "Stabilize environment and execute emergency dispatch only; never give unprescribed drugs or adjust oxygen concentrator L/min.",
    keyChecklist: [
      "Place distressed/hypoxic client upright at 90 degrees and stay beside them",
      "Trigger VACS Emergency Notification & call 0806 214 6613 / 112 with SBAR vitals first",
      "Prepare gate access, spare key, and Preferred Hospital file for ambulance arrival",
    ],
    isPublished: true,
  },
  {
    id: "t4-mentorship-audits",
    tierId: "TIER_4",
    tierNumber: 4,
    orderIndex: 4,
    title: "Peer Mentorship & Quality Audit Protocols",
    summary:
      "Shadow-coaching junior HCA I/II staff, verifying clean-vs-soiled routines, and RN quality sign-off.",
    content:
      "SCA II field leads model VACS excellence during Day-7 handovers and peer onboarding. Audit Universal Beginning/Ending steps, live camera proof compliance, and accurate shift logging while escalating coaching needs to the Supervising RN.",
    durationMins: 20,
    requiredRankLabel: "SCA II",
    nonMedicalGuardrail:
      "Mentor within non-medical home care policy; formal disciplinary actions and clinical sign-offs remain with RN/Super Admin.",
    keyChecklist: [
      "Audit peer adherence to 20-second hand hygiene and safety gates",
      "Verify incoming caregivers understand client preferences and fall hazards",
      "Submit objective quality feedback to RN Supervisor for Tier 4 sign-off",
    ],
    isPublished: true,
  },
];

export const TIERED_ACADEMY_QUESTIONS: TieredExamQuestion[] = [
  // =========================================================================
  // TIER 1: FOUNDATION (NCA / HCA I) - Focus: Safety, Red Flags, Stop & Call RN
  // =========================================================================
  {
    id: "T1-Q1",
    tierId: "TIER_1",
    courseId: "t1-ethics-boundaries",
    scenarioLevel: "FOUNDATION",
    questionText:
      "[NCA / HCA I Sample] During a Tier 1 companionship visit in New Owerri, a client asks you to give them an extra blood pressure pill from their bedside bottle because they feel a headache. What must you do?",
    options: [
      {
        optionKey: "A",
        text: "Give one tablet with warm water so the headache stops quickly.",
      },
      {
        optionKey: "B",
        text: "Stop, do NOT administer or adjust any medication, help the client sit safely, and immediately call the VACS Supervising RN.",
      },
      {
        optionKey: "C",
        text: "Split the tablet in half to make it safer.",
      },
      {
        optionKey: "D",
        text: "Tell the client to take herbal bitters instead and continue sweeping.",
      },
    ],
    correctOptionKey: "B",
    rationale:
      "Foundation (NCA/HCA I) caregivers never administer or alter medications. Stop, keep the client calm and seated, and call the Supervising RN immediately.",
  },
  {
    id: "T1-Q2",
    tierId: "TIER_1",
    courseId: "t1-app-workflows",
    scenarioLevel: "FOUNDATION",
    questionText:
      "[NCA / HCA I Sample] You arrive at a client home at 08:00 AM WAT and see an orange warning banner showing another VACS caregiver is still clocked in and has not completed Shift Handover. What should you do?",
    options: [
      {
        optionKey: "A",
        text: "Start caring silently and clock in later using an old gallery photo.",
      },
      {
        optionKey: "B",
        text: "Respect the single-staff shift lock, do not bypass clock-in, and contact the outgoing caregiver or VACS Dispatch / Super Admin to complete handover release.",
      },
      {
        optionKey: "C",
        text: "Ask the client's driver to sign you in under a different name.",
      },
      {
        optionKey: "D",
        text: "Delete the VACS app and write hours on paper.",
      },
    ],
    correctOptionKey: "B",
    rationale:
      "VACS enforces strict single-staff-per-client shift locks and live camera proof. Never bypass the lock or use old gallery photos.",
  },
  {
    id: "T1-Q3",
    tierId: "TIER_1",
    courseId: "t1-nutrition-hydration",
    scenarioLevel: "FOUNDATION",
    questionText:
      "[NCA / HCA I Sample] While serving reheated lunch to an independent client, the client begins coughing repeatedly after sipping water and their voice sounds wet. What is your immediate step?",
    options: [
      {
        optionKey: "A",
        text: "Stop all food and water immediately, keep the client sitting upright at 90 degrees, and call the VACS Supervising RN right away.",
      },
      {
        optionKey: "B",
        text: "Encourage them to drink more water fast to wash it down.",
      },
      {
        optionKey: "C",
        text: "Help them lie flat on the sofa to rest.",
      },
      {
        optionKey: "D",
        text: "Wait until your 4:00 PM clock-out to mention it.",
      },
    ],
    correctOptionKey: "A",
    rationale:
      "Coughing with a wet voice after liquids is a choking/aspiration red flag. Stop intake immediately, keep upright, and call the RN.",
  },
  {
    id: "T1-Q4",
    tierId: "TIER_1",
    courseId: "t1-hygiene-sanitation",
    scenarioLevel: "FOUNDATION",
    questionText:
      "After finishing a 20-second handwashing scrub in a client bathroom with a manual twist faucet, how do you shut off the tap without re-contaminating your hands?",
    options: [
      {
        optionKey: "A",
        text: "Use your clean wet palm to turn the handle tightly.",
      },
      {
        optionKey: "B",
        text: "Use a clean dry disposable paper towel barrier (or elbow) between your clean hand and the faucet handle.",
      },
      {
        optionKey: "C",
        text: "Use the sleeve of your VACS uniform.",
      },
      {
        optionKey: "D",
        text: "Leave the water running until the family returns.",
      },
    ],
    correctOptionKey: "B",
    rationale:
      "Using a clean dry paper towel barrier prevents dirty tap surfaces from transferring germs back onto freshly washed hands.",
  },
  {
    id: "T1-Q5",
    tierId: "TIER_1",
    courseId: "t1-dignity-privacy",
    scenarioLevel: "FOUNDATION",
    questionText:
      "A neighbor in the compound asks you why the elderly client you visit uses a walking stick and what medicines they take. How should you reply?",
    options: [
      {
        optionKey: "A",
        text: "Share the medicine list briefly so the neighbor can pray for them.",
      },
      {
        optionKey: "B",
        text: "Politely decline to share private client or household details, keeping all observations confidential inside VACS records.",
      },
      {
        optionKey: "C",
        text: "Post a general update on WhatsApp status without naming the street.",
      },
      {
        optionKey: "D",
        text: "Show the neighbor your Care Log screen.",
      },
    ],
    correctOptionKey: "B",
    rationale:
      "Client dignity and household privacy prohibit sharing health or personal details with neighbors or on social media.",
  },

  // =========================================================================
  // TIER 2: INTERMEDIATE (HCA II) - Focus: ADLs, Handling, Observation vs Diagnosis
  // =========================================================================
  {
    id: "T2-Q1",
    tierId: "TIER_2",
    courseId: "t2-mobility-falls",
    scenarioLevel: "INTERMEDIATE",
    questionText:
      "You are helping a Tier 2 client rise from bed for an indoor walk. What two checks must happen before standing the client upright?",
    options: [
      {
        optionKey: "A",
        text: "Clear floor rugs/cords and have the client sit dangling their legs on the bed edge for 2 minutes while checking for dizziness.",
      },
      {
        optionKey: "B",
        text: "Pull the client quickly from lying to standing so blood pressure rises fast.",
      },
      {
        optionKey: "C",
        text: "Leave wheelchair brakes unlocked so it rolls smoothly into position.",
      },
      {
        optionKey: "D",
        text: "Hold the client by one elbow and twist your waist as you lift.",
      },
    ],
    correctOptionKey: "A",
    rationale:
      "Clearing walkway hazards and 2-minute bed-edge dangling prevent orthostatic falls and back/joint injury.",
  },
  {
    id: "T2-Q2",
    tierId: "TIER_2",
    courseId: "t2-wellness-logs",
    scenarioLevel: "INTERMEDIATE",
    questionText:
      "During an afternoon check, a client's blood pressure reads 186/112 mmHg and temperature reads 38.3 C. What should you record and tell the family?",
    options: [
      {
        optionKey: "A",
        text: "Tell the family the client has severe malaria and hypertension and needs new antibiotics.",
      },
      {
        optionKey: "B",
        text: "Log the exact numbers objectively in Care Log without diagnosing, keep the client resting safely, and immediately escalate both readings to the Supervising RN.",
      },
      {
        optionKey: "C",
        text: "Lower the recorded numbers slightly in the log so the family stays calm.",
      },
      {
        optionKey: "D",
        text: "Re-check only after 6 hours at shift end.",
      },
    ],
    correctOptionKey: "B",
    rationale:
      "Caregivers observe and log exact numbers without diagnosing or falsifying data. BP >= 180/110 and Temp >= 38.0 C require immediate RN escalation.",
  },
  {
    id: "T2-Q3",
    tierId: "TIER_2",
    courseId: "t2-personal-care-adls",
    scenarioLevel: "INTERMEDIATE",
    questionText:
      "While assisting an older adult with a partial bed bath, you notice a persistent red area on their right heel that does not fade when gently pressed. What is the right action?",
    options: [
      {
        optionKey: "A",
        text: "Rub the red heel vigorously with alcohol spirit.",
      },
      {
        optionKey: "B",
        text: "Keep pressure off the heel with soft pillow alignment, avoid scrubbing the area, log the observation, and notify the Supervising RN.",
      },
      {
        optionKey: "C",
        text: "Apply leftover prescription wound ointment found in a cabinet.",
      },
      {
        optionKey: "D",
        text: "Ignore it unless an open sore appears.",
      },
    ],
    correctOptionKey: "B",
    rationale:
      "Non-blanchable redness is an early Stage-1 pressure cue. Offload pressure gently, do not massage or apply unapproved ointments, and report to the RN.",
  },
  {
    id: "T2-Q4",
    tierId: "TIER_2",
    courseId: "t2-home-hazards-firstaid",
    scenarioLevel: "INTERMEDIATE",
    questionText:
      "You hear a thud in the hallway and find your client sitting on the floor holding their left hip in pain. What is your first action?",
    options: [
      {
        optionKey: "A",
        text: "Lift them immediately back into bed so they are comfortable.",
      },
      {
        optionKey: "B",
        text: "Do NOT lift or move them, keep them warm and still where they are, alert your Supervising RN and emergency contacts immediately, and file a Security Desk incident.",
      },
      {
        optionKey: "C",
        text: "Massage the painful hip and ask them to walk to the chair.",
      },
      {
        optionKey: "D",
        text: "Finish mopping the kitchen before making any calls.",
      },
    ],
    correctOptionKey: "B",
    rationale:
      "Never lift a fallen client who has hip, back, or severe pain. Stabilize them safely in place and escalate immediately to the RN and emergency services.",
  },

  // =========================================================================
  // TIER 3: ADVANCED (SCA I) - Case Studies: Stabilization, Dementia, Post-Op
  // =========================================================================
  {
    id: "T3-Q1",
    tierId: "TIER_3",
    courseId: "t3-dementia-cognitive",
    scenarioLevel: "ADVANCED",
    questionText:
      "[SCA I Sample Case Study] At 5:30 PM WAT (sundowning hour), a client with moderate dementia becomes agitated, insists she must pack her bag to catch a bus to Aba, and reaches toward the front door. How should an SCA I stabilize the environment?",
    options: [
      {
        optionKey: "A",
        text: "Lock her inside the bedroom and argue loudly that she has lived in Owerri for 30 years.",
      },
      {
        optionKey: "B",
        text: "Validate her feeling calmly ('You want to make sure everything is safe'), reduce glare/TV noise, guide her gently to a warm tea or familiar photo album in a bright room, check exit safety, and log the trigger for the RN.",
      },
      {
        optionKey: "C",
        text: "Hold both of her wrists tightly until she sits down.",
      },
      {
        optionKey: "D",
        text: "Give her an extra sleeping tablet from the family cupboard.",
      },
    ],
    correctOptionKey: "B",
    rationale:
      "SCA I memory care relies on validation, lowering environmental triggers, gentle redirection, and zero physical restraint or unauthorized sedation.",
  },
  {
    id: "T3-Q2",
    tierId: "TIER_3",
    courseId: "t3-chronic-routine",
    scenarioLevel: "ADVANCED",
    questionText:
      "[SCA I Sample Case Study] You are assigned to a post-hospital knee-surgery client on Day 5 who suddenly develops calf tenderness, shortness of breath (RR 28/min, SpO2 88%), and BP 88/56 mmHg while seated. While awaiting RN/emergency response, how do you stabilize the situation?",
    options: [
      {
        optionKey: "A",
        text: "Massage the swollen calf and assist the client to walk briskly around the parlor.",
      },
      {
        optionKey: "B",
        text: "Keep the client seated/supported calmly upright, do NOT massage the leg, do NOT adjust any oxygen dial independently, initiate VACS RN & 112 escalation with exact vitals first, and prepare gate access.",
      },
      {
        optionKey: "C",
        text: "Lay the client flat with feet raised high in Trendelenburg and wait 30 minutes.",
      },
      {
        optionKey: "D",
        text: "Offer a cup of hot pepper soup and recheck at handover.",
      },
    ],
    correctOptionKey: "B",
    rationale:
      "Sudden post-op breathlessness, hypoxia (88%), and hypotension indicate possible Pulmonary Embolism. Never massage a tender calf; stabilize calmly upright and execute immediate emergency dispatch.",
  },
  {
    id: "T3-Q3",
    tierId: "TIER_3",
    courseId: "t3-behavioral-deescalation",
    scenarioLevel: "ADVANCED",
    questionText:
      "A normally cooperative elderly client suddenly refuses evening grooming, shouts at the reflection in a mirror, and shows dark amber urine with Temp 38.1 C. What is the best SCA I response?",
    options: [
      {
        optionKey: "A",
        text: "Pause grooming, reduce mirror glare/noise, stabilize calm space, record Temp 38.1 C and scant dark urine, and escalate immediately to the RN for possible geriatric infection review without diagnosing yourself.",
      },
      {
        optionKey: "B",
        text: "Force the shower to finish on schedule before calling anyone.",
      },
      {
        optionKey: "C",
        text: "Tell the family the client definitely has dementia progression and needs sedatives.",
      },
      {
        optionKey: "D",
        text: "Restrict drinking water to stop frequent toileting.",
      },
    ],
    correctOptionKey: "A",
    rationale:
      "Sudden behavioral shift + fever + dark urine is a classic geriatric infection/dehydration red flag. De-escalate environment, document objective signs, and alert the RN.",
  },
  {
    id: "T3-Q4",
    tierId: "TIER_3",
    courseId: "t3-family-handover",
    scenarioLevel: "ADVANCED",
    questionText:
      "During your Day-7 24-hour Live-In rotation handover to the incoming SCA caregiver in Works Layout, what must be included before you release your client shift lock?",
    options: [
      {
        optionKey: "A",
        text: "Only a text saying 'Client was fine, bye.'",
      },
      {
        optionKey: "B",
        text: "Structured Care Log handover covering exact latest vitals, meal % and hydration mL, mobility/fall precautions, behavioral cues, and pending RN notes.",
      },
      {
        optionKey: "C",
        text: "Your personal bank account details for the client to pay directly.",
      },
      {
        optionKey: "D",
        text: "Leave the home 3 hours early before the incoming caregiver arrives.",
      },
    ],
    correctOptionKey: "B",
    rationale:
      "SCA I handovers ensure seamless continuity across 7-day rotations with complete objective wellness, nutrition, and safety details.",
  },

  // =========================================================================
  // TIER 4: MASTERY (SCA II) - High-Acuity Non-Medical, Bedbound, Palliative, Dispatch
  // =========================================================================
  {
    id: "T4-Q1",
    tierId: "TIER_4",
    courseId: "t4-bedbound-skin",
    scenarioLevel: "MASTERY",
    questionText:
      "[SCA II Sample High-Stakes] You are caring for a bedbound post-stroke client on a 2-hour turning plan. During repositioning, you notice new blistering on the sacrum and wet bedding, plus RR 26/min and Temp 38.5 C. What is the exact SCA II protocol?",
    options: [
      {
        optionKey: "A",
        text: "Pop the blister with sterile tweezers, apply antibiotic powder, and wait until morning.",
      },
      {
        optionKey: "B",
        text: "Use a gentle draw-sheet turn off the sacrum onto a clean dry wrinkle-free pad, raise head of bed for breathing comfort, record exact vitals (RR 26, Temp 38.5 C), and escalate immediately to the Supervising RN.",
      },
      {
        optionKey: "C",
        text: "Drag the client across the sheet alone to save time.",
      },
      {
        optionKey: "D",
        text: "Apply hot water compress directly onto the blister.",
      },
    ],
    correctOptionKey: "B",
    rationale:
      "SCA II caregivers never pierce blisters or apply prescription topicals. Offload pressure with draw-sheet alignment, support airway, keep dry, and escalate systemic red flags (RR 26, Temp 38.5 C) to the RN.",
  },
  {
    id: "T4-Q2",
    tierId: "TIER_4",
    courseId: "t4-palliative-companion",
    scenarioLevel: "MASTERY",
    questionText:
      "[SCA II Sample High-Stakes] During palliative companion care, a frail client develops shallow noisy breathing, cold clammy hands, and stops responding to voice while anxious relatives gather in the bedroom. What is your non-medical SCA II role?",
    options: [
      {
        optionKey: "A",
        text: "Draw up liquid morphine from the bedside kit and inject it to ease breathing.",
      },
      {
        optionKey: "B",
        text: "Maintain a calm, dignified bedside presence, gently support head/pillow comfort, guide relatives gently to keep space calm, and immediately call the Supervising RN and Personal Nurse without pronouncing death or giving injections.",
      },
      {
        optionKey: "C",
        text: "Pour water into the unresponsive client's mouth so they stay hydrated.",
      },
      {
        optionKey: "D",
        text: "Sign a medical death certificate for the family.",
      },
    ],
    correctOptionKey: "B",
    rationale:
      "End-of-life companion care preserves dignity and calm comfort while leaving medication administration and clinical pronouncement strictly to the RN/Personal Nurse/physician.",
  },
  {
    id: "T4-Q3",
    tierId: "TIER_4",
    courseId: "t4-emergency-triage",
    scenarioLevel: "MASTERY",
    questionText:
      "[SCA II Sample High-Stakes] A high-acuity home care client suddenly develops left-sided facial droop, slurred speech, and arm weakness (FAST positive), with BP 196/118 mmHg and SpO2 89%. Which stabilization and dispatch sequence is mandatory?",
    options: [
      {
        optionKey: "A",
        text: "Offer cold fruit juice to revive them and wait 20 minutes to see if speech clears.",
      },
      {
        optionKey: "B",
        text: "Keep airway safe and head elevated slightly/supported (nothing by mouth), note exact onset time, trigger VACS Emergency + 112 + RN SBAR report leading with FAST stroke signs & BP 196/118, and assign gate/spare-key readiness for transport to Preferred Hospital.",
      },
      {
        optionKey: "C",
        text: "Give aspirin and two morning blood pressure pills immediately.",
      },
      {
        optionKey: "D",
        text: "Turn the oxygen concentrator dial up to 10 L/min independently.",
      },
    ],
    correctOptionKey: "B",
    rationale:
      "Suspected stroke requires zero food/drink (aspiration risk), exact onset time, immediate 112 & RN SBAR dispatch, and zero unauthorized pills or oxygen titration.",
  },
  {
    id: "T4-Q4",
    tierId: "TIER_4",
    courseId: "t4-mentorship-audits",
    scenarioLevel: "MASTERY",
    questionText:
      "While mentoring a newly assigned HCA I caregiver on a dual-shift handover, you observe them preparing to touch a bathroom tap directly with bare clean hands and skipping the 20-second scrub. How do you intervene as an SCA II lead?",
    options: [
      {
        optionKey: "A",
        text: "Ignore it because you are already leaving.",
      },
      {
        optionKey: "B",
        text: "Coach them warmly on the spot to repeat 20-second hand hygiene using a clean paper tap barrier, and log the coaching check in your RN Quality Audit note.",
      },
      {
        optionKey: "C",
        text: "Terminate their VACS employment contract immediately yourself.",
      },
      {
        optionKey: "D",
        text: "Tell the client's family the new caregiver is careless.",
      },
    ],
    correctOptionKey: "B",
    rationale:
      "SCA II mentors coach junior caregivers respectfully in real time and escalate formal quality audit notes to the RN Supervisor without shaming staff in front of clients.",
  },
];

// ============================================================================
// RANK GATING, PREREQUISITES & SHIFT-ELIGIBILITY MAPPING HELPERS
// ============================================================================

export const COOLDOWN_HOURS = 48;
export const COOLDOWN_MS = COOLDOWN_HOURS * 60 * 60 * 1000;

export function normalizeToAcademyRank(
  rawRank?: string | null
): CaregiverRankCode | "NCA" {
  const norm = String(rawRank || "")
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  if (norm === "NCA" || norm.includes("NEW_CARE")) return "NCA";
  if (norm === "PCA" || norm.includes("PERSONAL_CARE")) return "PCA";
  if (norm.includes("SCA_II") || norm === "SCA2") return "SCA_II";
  if (norm.includes("SCA_I") || norm === "SCA1" || norm === "SCA") return "SCA_I";
  if (norm.includes("HCA_II") || norm === "HCA2") return "HCA_II";
  return "HCA_I";
}

export function getTierAccessEvaluation(
  tierId: AcademyTierId,
  cert: UserCertificationRecord,
  nowMs: number = Date.now()
): {
  unlocked: boolean;
  passed: boolean;
  inCooldown: boolean;
  cooldownRemainingMs: number;
  cooldownUntilIso: string | null;
  blockers: string[];
  allModulesDone: boolean;
  completedModuleCount: number;
  totalModuleCount: number;
} {
  const def = ACADEMY_TIERS.find((t) => t.tierId === tierId) || ACADEMY_TIERS[0];
  const passedSet = new Set(cert.passedTiers || []);
  const passed = passedSet.has(tierId);

  const tierCourses = TIERED_ACADEMY_COURSES.filter((c) => c.tierId === tierId);
  const completedSet = new Set(cert.completedModuleIds || []);
  const completedModuleCount = tierCourses.filter((c) => completedSet.has(c.id)).length;
  const allModulesDone =
    tierCourses.length > 0 && completedModuleCount === tierCourses.length;

  const blockers: string[] = [];

  for (const prereq of def.prerequisiteTiers) {
    if (!passedSet.has(prereq)) {
      const pDef = ACADEMY_TIERS.find((t) => t.tierId === prereq);
      blockers.push(`Pass ${pDef?.title || prereq} (${pDef?.passMarkPct || 80}%+ required)`);
    }
  }

  if (def.minVerifiedShifts > 0 && (cert.verifiedShiftsCount || 0) < def.minVerifiedShifts) {
    blockers.push(
      `Log at least ${def.minVerifiedShifts} verified shifts (${cert.verifiedShiftsCount || 0}/${def.minVerifiedShifts} completed)`
    );
  }

  if ((cert.criticalInfractions || 0) > def.maxCriticalInfractions) {
    blockers.push(
      `Zero critical infractions required (currently ${cert.criticalInfractions})`
    );
  }

  if (tierId === "TIER_3" && !cert.tier3PromotionApproved) {
    blockers.push("Requires Super Admin or RN Admin promotion approval for SCA I");
  }

  if (tierId === "TIER_4" && !cert.tier4PromotionApproved) {
    blockers.push("Requires Super Admin or RN Admin promotion approval for SCA II");
  }

  const explicitlyUnlocked = new Set(cert.unlockedTiers || ["TIER_1"]).has(tierId);
  const unlocked = blockers.length === 0 || (explicitlyUnlocked && blockers.length === 0);

  const cooldownUntilIso = cert.cooldowns?.[tierId] || null;
  const cooldownMs = cooldownUntilIso ? Date.parse(cooldownUntilIso) : 0;
  const cooldownRemainingMs =
    cooldownMs > nowMs && !Number.isNaN(cooldownMs) ? cooldownMs - nowMs : 0;

  return {
    unlocked,
    passed,
    inCooldown: cooldownRemainingMs > 0,
    cooldownRemainingMs,
    cooldownUntilIso: cooldownRemainingMs > 0 ? cooldownUntilIso : null,
    blockers,
    allModulesDone,
    completedModuleCount,
    totalModuleCount: tierCourses.length,
  };
}

export function formatCooldownRemaining(ms: number): string {
  if (ms <= 0) return "0m";
  const totalMins = Math.ceil(ms / 60000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return `${hours}h ${String(mins).padStart(2, "0")}m`;
}

/**
 * Shift-Eligibility Mapping:
 * Ties caregiver rank & Academy certifications directly to shift dispatch & clock-in locks.
 */
export function evaluateShiftRankEligibility(params: {
  caregiverRank?: string | null;
  serviceTier?: ServiceTierId | string | null;
  careSpecialty?: AcademyCareSpecialty | string | null;
  earnedBadges?: string[];
  passedTiers?: AcademyTierId[];
}): {
  eligible: boolean;
  requiredRankLabel: string;
  requiredTierLabel: string;
  reason?: string;
} {
  const rank = normalizeToAcademyRank(params.caregiverRank);
  const tier = String(params.serviceTier || "TIER_2").toUpperCase();
  const specialty = String(params.careSpecialty || "GENERAL").toUpperCase();
  const passedSet = new Set(params.passedTiers || []);
  const badgeSet = new Set(params.earnedBadges || []);

  const isScaII = rank === "SCA_II" || passedSet.has("TIER_4") || badgeSet.has("BADGE_TIER_4_MASTERY_SCA2");
  const isScaIOrAbove =
    isScaII || rank === "SCA_I" || passedSet.has("TIER_3") || badgeSet.has("BADGE_TIER_3_ADVANCED_SCA1");
  const isHcaIIOrAbove =
    isScaIOrAbove || rank === "HCA_II" || passedSet.has("TIER_2") || badgeSet.has("BADGE_TIER_2_INTERMEDIATE");

  if (specialty === "BEDBOUND_PALLIATIVE") {
    if (!isScaII) {
      return {
        eligible: false,
        requiredRankLabel: "SCA II (Tier 4 Mastery)",
        requiredTierLabel: "Tier 4 Mastery",
        reason:
          "Dispatch Blocked: Bedbound comfort & palliative care shifts require Tier 4 (SCA II) Academy certification.",
      };
    }
  }

  if (specialty === "DEMENTIA_MEMORY") {
    if (!isScaIOrAbove) {
      return {
        eligible: false,
        requiredRankLabel: "SCA I or SCA II (Tier 3+)",
        requiredTierLabel: "Tier 3 Advanced",
        reason:
          "Dispatch Blocked: Dementia & memory-care client shifts require an SCA I or SCA II certification badge.",
      };
    }
  }

  if (tier === "TIER_4") {
    if (!isScaIOrAbove) {
      return {
        eligible: false,
        requiredRankLabel: "SCA I or SCA II",
        requiredTierLabel: "Tier 3 / Tier 4",
        reason:
          "Dispatch Blocked: Tier 4 (24/7 Live-In / High-Acuity) shifts require SCA I or SCA II certification.",
      };
    }
  } else if (tier === "TIER_3") {
    if (!isScaIOrAbove) {
      return {
        eligible: false,
        requiredRankLabel: "SCA I or SCA II",
        requiredTierLabel: "Tier 3 Advanced",
        reason:
          "Dispatch Blocked: Tier 3 (Complex / Memory / Post-Hospital) shifts require SCA I or SCA II certification.",
      };
    }
  } else if (tier === "TIER_2" || tier === "TIER_5") {
    if (!isHcaIIOrAbove) {
      return {
        eligible: false,
        requiredRankLabel: "HCA II, SCA I, or SCA II",
        requiredTierLabel: "Tier 2 Intermediate",
        reason:
          "Dispatch Blocked: Tier 2 ADLs and Tier 5 Call-In Surge shifts require HCA II certification or higher (NCA/HCA I cannot be assigned).",
      };
    }
  }

  return {
    eligible: true,
    requiredRankLabel: "Verified Eligible",
    requiredTierLabel: tier,
  };
}
