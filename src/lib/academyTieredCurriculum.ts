import type { CaregiverRankCode, ServiceTierId } from "./vacsTypes";
import {
  formatLevelLessonLabel,
  getVideoManifestEntry,
  type AcademyVideoStatus,
} from "./academyVideoManifest";
export {
  ACADEMY_VIDEO_MANIFEST,
  ACADEMY_VIDEO_WATCH_THRESHOLD_PCT,
  ACADEMY_VIDEO_SIGNED_URL_TTL_SECONDS,
  formatLevelLessonLabel,
  getVideoManifestEntry,
  getNextVideoLesson,
  getPreviousVideoLesson,
  type AcademyVideoManifestEntry,
  type AcademyVideoStatus,
} from "./academyVideoManifest";

export type AcademyTierNumber = 1 | 2 | 3 | 4;
export type AcademyTierId = "TIER_1" | "TIER_2" | "TIER_3" | "TIER_4";
export type AcademyTierCode = "PCA" | "HCA" | "SCA_I" | "SCA_II";
export type AcademyUserType = "STAFF" | "PUBLIC";
export type AcademyLevelState =
  | "CERTIFIED"
  | "EXAM_READY"
  | "PREP_ONLY"
  | "PAYWALL"
  | "LOCKED";

export type AcademyCareSpecialty =
  | "GENERAL"
  | "DEMENTIA_MEMORY"
  | "BEDBOUND_PALLIATIVE";

export interface AcademyTierDefinition {
  tierId: AcademyTierId;
  tierNumber: AcademyTierNumber;
  tierCode: AcademyTierCode;
  shortName: string;
  title: string;
  targetRankLabel: string;
  targetRankCodes: string[];
  coreOperationalScope: string;
  passMarkPct: number;
  publicTuitionNgn: number;
  staffTuitionNgn: number;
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
  level: AcademyTierNumber;
  lessonNumber: number;
  globalOrder: number;
  displayLabel: string;
  videoStoragePath: string;
  captionsStoragePath: string;
  videoDurationMins: number;
  videoStatus: AcademyVideoStatus;
  transcript: string;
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
  topicLabel?: string;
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

export interface MintedAcademyCertificate {
  certId: string;
  tierId: AcademyTierId;
  levelNumber: AcademyTierNumber;
  tierCode: AcademyTierCode;
  title: string;
  learnerName: string;
  userId: string;
  userType: AcademyUserType;
  scorePct: number;
  passMarkPct: number;
  issuedAtIso: string;
  issuedAtWat: string;
  verificationUrl: string;
  superAdminApproved?: boolean;
  superAdminApprovedBy?: string;
  superAdminApprovedAtIso?: string;
}

export type AcademyPacingMode = "FOUR_MONTH" | "ACCELERATED" | "FLEXIBLE";
export type LearnerStudyPace =
  | "ONE_CHAPTER_DAY"
  | "FIVE_CHAPTERS_DAY"
  | "UNLIMITED_PACE"
  | "STANDARD_FOUR_MONTH"
  | "EXPRESS_TWO_DAY";
export type NormalizedChapterPace =
  | "ONE_CHAPTER_DAY"
  | "FIVE_CHAPTERS_DAY"
  | "UNLIMITED_PACE";
export type AcademyPenaltyType =
  | "EXAM_RETAKE"
  | "EXPRESS_LATE_WINDOW"
  | "ADMIN_PENALTY";

export interface SubjectStudyProgress {
  chaptersRead: string[];
  chapterReadTimestamps?: Record<string, string>;
  practicePassed: boolean;
  bestPracticePct?: number;
  startedAtIso?: string;
  completedAtIso?: string;
}

export interface UserCertificationRecord {
  userId: string;
  caregiverName?: string;
  userType: AcademyUserType;
  currentRank: CaregiverRankCode | "NCA";
  highestCertifiedLevel: 0 | 1 | 2 | 3 | 4;
  paidLevels: AcademyTierNumber[];
  fullTuitionPaid?: boolean;
  studyPace?: LearnerStudyPace;
  pendingPenaltyNgn?: number;
  penaltyType?: AcademyPenaltyType | null;
  penaltyTierId?: AcademyTierId | null;
  penaltyReason?: string | null;
  totalPenaltiesPaidNgn?: number;
  prepProgress: Partial<Record<AcademyTierId, string[]>>;
  certificates: Partial<Record<AcademyTierId, MintedAcademyCertificate>>;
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
  enrolledAtIso?: string;
  learningPace?: "FAST_TRACK" | "STANDARD" | "EXTENDED" | "CUSTOM" | "UNLIMITED";
  customDaysPerModule?: number | null;
  trainingStartDate?: string | null;
  targetCompletionDate?: string | null;
  assignedInstructorName?: string | null;
  subjectProgress?: Record<string, SubjectStudyProgress>;
  dailyChapterReads?: Record<string, string[]>;
  subjectUnlockOverrides?: Record<string, boolean>;
  updatedAtIso?: string;
}

export const ACADEMY_TIERS: AcademyTierDefinition[] = [
  {
    tierId: "TIER_1",
    tierNumber: 1,
    tierCode: "PCA",
    shortName: "PCA",
    title: "Level 1: Personal Care Assistant (PCA)",
    targetRankLabel: "PCA · Personal Care Assistant",
    targetRankCodes: ["NCA", "PCA"],
    coreOperationalScope:
      "Non-medical boundaries, home sanitation, client dignity, upright meals, and VACS shift rules",
    passMarkPct: 80,
    publicTuitionNgn: 35000,
    staffTuitionNgn: 0,
    assessmentFocus:
      "Safety rules, hygiene, dignity, choking red flags, and when to stop and call the Supervising RN",
    prerequisiteTiers: [],
    minVerifiedShifts: 0,
    maxCriticalInfractions: 0,
    requiresPromotionApproval: false,
    requiresRnSignOff: false,
    badgeCode: "BADGE_TIER_1_FOUNDATION",
    badgeLabel: "Level 1 Certified (PCA)",
  },
  {
    tierId: "TIER_2",
    tierNumber: 2,
    tierCode: "HCA",
    shortName: "HCA",
    title: "Level 2: Home Care Assistant (HCA)",
    targetRankLabel: "HCA · Home Care Assistant",
    targetRankCodes: ["HCA"],
    coreOperationalScope:
      "Safe mobility & transfers, bathing & grooming dignity, wellness observation logs, and fall prevention",
    passMarkPct: 80,
    publicTuitionNgn: 50000,
    staffTuitionNgn: 0,
    assessmentFocus:
      "Safe body handling, wellness observation vs. diagnosis, skin redness reporting, and fall response",
    prerequisiteTiers: ["TIER_1"],
    minVerifiedShifts: 0,
    maxCriticalInfractions: 0,
    requiresPromotionApproval: false,
    requiresRnSignOff: false,
    badgeCode: "BADGE_TIER_2_INTERMEDIATE",
    badgeLabel: "Level 2 Certified (HCA)",
  },
  {
    tierId: "TIER_3",
    tierNumber: 3,
    tierCode: "SCA_I",
    shortName: "SCA I",
    title: "Level 3: Senior Care Assistant I (SCA I)",
    targetRankLabel: "SCA I · Senior Care Assistant I",
    targetRankCodes: ["SCA_I"],
    coreOperationalScope:
      "Memory & dementia support, calm behavioral de-escalation, chronic daily routine help, and shift handovers",
    passMarkPct: 80,
    publicTuitionNgn: 70000,
    staffTuitionNgn: 0,
    assessmentFocus:
      "Behavioral triggers, calm home stabilization, SBAR handovers, and oxygen/medication guardrails",
    prerequisiteTiers: ["TIER_2"],
    minVerifiedShifts: 0,
    maxCriticalInfractions: 0,
    requiresPromotionApproval: false,
    requiresRnSignOff: false,
    badgeCode: "BADGE_TIER_3_ADVANCED_SCA1",
    badgeLabel: "Level 3 Certified (SCA I)",
  },
  {
    tierId: "TIER_4",
    tierNumber: 4,
    tierCode: "SCA_II",
    shortName: "SCA II",
    title: "Level 4: Senior Care Assistant II (SCA II)",
    targetRankLabel: "SCA II · Senior Care Assistant II",
    targetRankCodes: ["SCA_II"],
    coreOperationalScope:
      "Bedbound comfort, palliative companion support, urgent dispatch relay, peer coaching, and quality audits",
    passMarkPct: 85,
    publicTuitionNgn: 85000,
    staffTuitionNgn: 0,
    assessmentFocus:
      "High-acuity non-medical stabilization, 112 + RN SBAR dispatch, skin safety, and caregiver mentoring",
    prerequisiteTiers: ["TIER_3"],
    minVerifiedShifts: 0,
    maxCriticalInfractions: 0,
    requiresPromotionApproval: false,
    requiresRnSignOff: false,
    badgeCode: "BADGE_TIER_4_MASTERY_SCA2",
    badgeLabel: "Level 4 Mastery (SCA II)",
  },
];

type RawTieredAcademyCourse = Omit<
  TieredAcademyCourse,
  | "level"
  | "lessonNumber"
  | "globalOrder"
  | "displayLabel"
  | "videoStoragePath"
  | "captionsStoragePath"
  | "videoDurationMins"
  | "videoStatus"
  | "transcript"
>;

const RAW_TIERED_ACADEMY_COURSES: RawTieredAcademyCourse[] = [
  // =========================================================================
  // LEVEL 1: PCA (Personal Care Assistant) - Prep Modules 1-4
  // =========================================================================
  {
    id: "t1-ethics-boundaries",
    tierId: "TIER_1",
    tierNumber: 1,
    orderIndex: 1,
    title: "Non-Medical Scope, Ethics & VACS Shift Rules",
    summary:
      "Observe, assist, and report without diagnosing or giving medical treatment, while following 12h WAT shift rules.",
    content:
      "VACS caregivers provide warm, non-medical home care. Never give injections, change medicine doses, diagnose health issues, or take private side cash outside VACS Dispatch. Clock in cleanly in Nigeria time (WAT) using the single-staff shift lock and live camera checks, and call your Supervising RN immediately if you notice a sudden safety concern.",
    durationMins: 15,
    requiredRankLabel: "Level 1 · PCA",
    nonMedicalGuardrail:
      "Observe, assist, and report only. Never diagnose, prescribe, give pills/injections, or take side payments.",
    keyChecklist: [
      "Decline any private side payments outside VACS Dispatch",
      "Give verbal reminders on pre-packaged doses without handling prescriptions",
      "Respect single-staff shift locks and use live camera capture only",
      "Stop non-essential tasks and call Supervising RN on any red flag",
    ],
    isPublished: true,
  },
  {
    id: "t1-hygiene-sanitation",
    tierId: "TIER_1",
    tierNumber: 1,
    orderIndex: 2,
    title: "Home Hygiene, Handwashing & Clean Spaces",
    summary:
      "20-second soap-and-water handwashing, tap barriers, and clean-versus-soiled room separation.",
    content:
      "Keep bedrooms, bathrooms, and kitchens clean and safe. Wash your hands with soap and clean running water for 20 full seconds before and after client contact, shut manual taps with a clean dry paper towel barrier, roll soiled linens inward away from your scrubs, and keep kitchen cloths separate from bathroom cloths.",
    durationMins: 15,
    requiredRankLabel: "Level 1 · PCA",
    nonMedicalGuardrail:
      "Handle household hygiene and personal comfort only; never perform sterile medical wound dressing.",
    keyChecklist: [
      "Scrub palms, backs, finger webs, thumbs, wrists, and cuticles for 20 seconds",
      "Turn off manual faucets using a clean dry paper towel or elbow",
      "Roll soiled laundry inward away from your VACS uniform",
      "Separate kitchen prep cloths strictly from bathroom cleaning items",
    ],
    isPublished: true,
  },
  {
    id: "t1-dignity-privacy",
    tierId: "TIER_1",
    tierNumber: 1,
    orderIndex: 3,
    title: "Client Dignity, Respect & Household Privacy",
    summary:
      "Knock-and-wait entry, respectful Nigerian titles, privacy draping, and strict confidentiality.",
    content:
      "Always knock, wait for a reply, greet clients respectfully by their preferred name or title, and explain every step before starting. Close doors or curtains during personal care, and keep all family and household information strictly private inside VACS logs—never share details with neighbors or on WhatsApp.",
    durationMins: 12,
    requiredRankLabel: "Level 1 · PCA",
    nonMedicalGuardrail:
      "Protect household privacy at all times; never discuss client details outside authorized VACS staff.",
    keyChecklist: [
      "Knock, pause, and greet warmly by preferred title",
      "Explain each activity clearly before touching belongings",
      "Close curtains and doors before any personal assistance",
      "Keep all observations confidential inside VACS records",
    ],
    isPublished: true,
  },
  {
    id: "t1-nutrition-hydration",
    tierId: "TIER_1",
    tierNumber: 1,
    orderIndex: 4,
    title: "Safe Meals, Upright Posture & Hydration Logs",
    summary:
      "Serving approved meals, 90-degree upright sitting, choking red flags, and exact hydration tracking.",
    content:
      "Serve only family-approved meals. Seat clients upright at 90 degrees during meals and for at least 30 minutes afterward to prevent choking. If a client coughs during liquids or sounds wet/gurgly, stop food and water right away, keep them upright, and call your Supervising RN. Record exact meal percentages and water intake in mL.",
    durationMins: 15,
    requiredRankLabel: "Level 1 · PCA",
    nonMedicalGuardrail:
      "Never change special diets or feed through tubes; stop eating immediately if coughing starts.",
    keyChecklist: [
      "Seat the client upright at 90 degrees before offering food or drink",
      "Keep them upright for 30 minutes after meals",
      "Stop feeding at once and call the RN if coughing or wet voice appears",
      "Log exact meal % eaten and fluid intake in mL",
    ],
    isPublished: true,
  },

  // =========================================================================
  // LEVEL 2: HCA (Home Care Assistant) - Prep Modules 1-4
  // =========================================================================
  {
    id: "t2-mobility-falls",
    tierId: "TIER_2",
    tierNumber: 2,
    orderIndex: 1,
    title: "Safe Transfers, Ergonomics & Dizziness Prevention",
    summary:
      "2-minute bed-edge sitting, locked wheelchair brakes, wide-stance lifting, and TED stocking steps.",
    content:
      "Before helping a client stand, let them sit at the edge of the bed with feet dangling for 2 minutes so blood pressure settles. Lock both wheelchair brakes, use a wide stance with bent knees, pivot with your feet (never twist your back), and apply TED compression stockings smoothly while lying flat before rising.",
    durationMins: 18,
    requiredRankLabel: "Level 2 · HCA",
    nonMedicalGuardrail:
      "Never force a dizzy or fallen client to stand; stop safely and call your Supervising RN.",
    keyChecklist: [
      "Clear rugs and cords and lock both wheelchair brakes before any move",
      "Sit client on bed edge for 2 minutes before standing",
      "Keep wide stance, bent knees, and neutral back while pivoting feet",
      "Apply TED stockings supine with zero wrinkles and warm toes",
    ],
    isPublished: true,
  },
  {
    id: "t2-personal-care-adls",
    tierId: "TIER_2",
    tierNumber: 2,
    orderIndex: 2,
    title: "Bathing Dignity, Grooming & Skin Checks",
    summary:
      "Draped bed baths, inner-forearm water safety checks, and watching heels and sacrum for redness.",
    content:
      "Keep clients warm and covered during partial bed baths, uncovering only one section at a time. Test water on your inner forearm and ask the client if it feels comfortable. Wash cleanest to most soiled areas, and watch heels, elbows, and the lower back for redness that does not fade—report any redness to the RN right away.",
    durationMins: 18,
    requiredRankLabel: "Level 2 · HCA",
    nonMedicalGuardrail:
      "Report skin redness early to the RN; never apply unprescribed creams or perform wound procedures.",
    keyChecklist: [
      "Drape with a clean towel/blanket and expose one quadrant at a time",
      "Test water warmth on inner forearm and confirm verbally with client",
      "Check heels, sacrum, hips, and elbows for Stage-1 redness",
      "Follow clean-to-soiled glove removal (skin-to-skin cuff slide)",
    ],
    isPublished: true,
  },
  {
    id: "t2-wellness-logs",
    tierId: "TIER_2",
    tierNumber: 2,
    orderIndex: 3,
    title: "Wellness Observation Logs (Reading vs. Diagnosing)",
    summary:
      "5-minute quiet rest before BP checks, 60-second pulse/breathing counts, and red-flag thresholds.",
    content:
      "Log exact wellness numbers objectively without guessing or giving medical diagnoses. Let the client sit quietly for 5 minutes with feet flat and arm supported at heart level before taking blood pressure. Count radial pulse with index and middle fingers (never your thumb) for 60 seconds, then count breaths discreetly for 60 seconds.",
    durationMins: 20,
    requiredRankLabel: "Level 2 · HCA",
    nonMedicalGuardrail:
      "Write exact numbers only; never tell a family what illness a client has or alter tablet schedules.",
    keyChecklist: [
      "Rest client 5 minutes seated with feet flat and arm at heart level",
      "Use index & middle fingers (never thumb) for 60-second pulse",
      "Inspect darker skin around inner eyelids, mouth, and nailbeds for low oxygen cues",
      "Escalate immediately for BP >= 180/110 or < 90/60, SpO2 < 90%, RR < 12 or > 24, Temp >= 38.0 C",
    ],
    isPublished: true,
  },
  {
    id: "t2-home-hazards-firstaid",
    tierId: "TIER_2",
    tierNumber: 2,
    orderIndex: 4,
    title: "Home Safety Walkthrough & Basic First Aid",
    summary:
      "Clearing slip hazards, checking nightlights, post-fall safety pauses, and VACS Security Desk logs.",
    content:
      "Inspect hallways, bathrooms, and stairs daily for wet tiles, loose rugs, or dim nightlights. For minor kitchen scrapes, clean gently with cool water and clean dry cloth pressure. If a client falls and complains of hip, back, or head pain, do NOT lift them—keep them warm and still in place and call the Supervising RN and emergency contacts.",
    durationMins: 16,
    requiredRankLabel: "Level 2 · HCA",
    nonMedicalGuardrail:
      "Basic external first aid only; never lift a client with hip or neck pain after a fall.",
    keyChecklist: [
      "Secure loose rugs, clear cords, and confirm bright hallway nightlights",
      "Keep fallen clients with pain still and warm until RN / emergency guidance",
      "Log every fall, near-miss, or safety issue in Security Desk",
    ],
    isPublished: true,
  },

  // =========================================================================
  // LEVEL 3: SCA I (Senior Care Assistant I) - Prep Modules 1-4
  // =========================================================================
  {
    id: "t3-dementia-cognitive",
    tierId: "TIER_3",
    tierNumber: 3,
    orderIndex: 1,
    title: "Memory Care, Dementia & Sundowning Support",
    summary:
      "Emotional validation, gentle redirection, safe exit checks, and calm evening routines.",
    content:
      "Clients experiencing memory loss need calm structure, warmth, and patience. Use short, friendly one-step requests. Never argue about forgotten facts or lock someone in a room; instead validate their feelings calmly, soften harsh glare, offer a soothing familiar activity, and verify courtyard and front-door safety latches.",
    durationMins: 25,
    requiredRankLabel: "Level 3 · SCA I",
    nonMedicalGuardrail:
      "Never use physical restraints, lock clients in bedrooms, or give unapproved calming pills.",
    keyChecklist: [
      "Validate emotions warmly instead of arguing over memory gaps",
      "Use calm one-step prompts at eye level",
      "Keep steady lighting during late afternoon sundowning hours",
      "Verify compound and exit door safety unobtrusively",
    ],
    isPublished: true,
  },
  {
    id: "t3-behavioral-deescalation",
    tierId: "TIER_3",
    tierNumber: 3,
    orderIndex: 2,
    title: "Calm De-escalation & Sudden Confusion Checks",
    summary:
      "Spotting hunger, discomfort, fever, or dark-urine cues behind sudden agitation.",
    content:
      "Sudden restlessness, refusal of care, or shouting in older adults often signals physical discomfort, dehydration, fever, or urinary infection cues. Lower television and room noise, pause non-urgent tasks, give calm breathing space, check temperature and urine color objectively, and report full details to the Supervising RN.",
    durationMins: 22,
    requiredRankLabel: "Level 3 · SCA I",
    nonMedicalGuardrail:
      "Never use physical force or assume behavior is 'just aging' when fever or dark urine appears.",
    keyChecklist: [
      "Lower room noise and move sharp objects out of reach calmly",
      "Check basic comfort needs (hunger, toileting, warmth, hydration)",
      "Check temperature and hydration cues if behavior changes suddenly",
      "Log exact triggers and behaviors for Supervising RN review",
    ],
    isPublished: true,
  },
  {
    id: "t3-chronic-routine",
    tierId: "TIER_3",
    tierNumber: 3,
    orderIndex: 3,
    title: "Post-Hospital & Chronic Routine Support",
    summary:
      "Safe pacing after hospital discharge, stroke-side awareness, and oxygen/insulin guardrails.",
    content:
      "Support clients returning home after hospital care or managing long-term mobility challenges. Follow RN-approved movement pacing, support the weaker side carefully during transfers, watch for sudden calf swelling or breathing strain, and never touch oxygen concentrator flow dials or insulin/blood-pressure doses independently.",
    durationMins: 25,
    requiredRankLabel: "Level 3 · SCA I",
    nonMedicalGuardrail:
      "Never adjust oxygen L/min dials, insulin units, or prescription doses; escalate changes to RN.",
    keyChecklist: [
      "Never massage a swollen or tender calf; keep client resting and call RN",
      "Never turn up oxygen concentrator dials without RN/doctor direction",
      "Support weak arm/leg securely during post-stroke movement",
      "Alert RN at once for chest tightness, SpO2 drop, or sudden dizziness",
    ],
    isPublished: true,
  },
  {
    id: "t3-family-handover",
    tierId: "TIER_3",
    tierNumber: 3,
    orderIndex: 4,
    title: "Family Liaison, SBAR Reports & Day-7 Handovers",
    summary:
      "SBAR urgent call structure, objective numbers, and complete shift-lock handovers.",
    content:
      "When calling the Supervising RN (0806 214 6613), lead with Situation (client name + most critical abnormal number first), followed by Background, Assessment, and Recommendation. Before leaving a 12-hour shift or 7-day live-in rotation, write exact meal %, water mL, wellness readings, mood cues, and pending safety items in Shift Handover.",
    durationMins: 18,
    requiredRankLabel: "Level 3 · SCA I",
    nonMedicalGuardrail:
      "Share factual care notes with authorized family members; route medical questions to the RN.",
    keyChecklist: [
      "Open SBAR emergency calls with client name and top red-flag number",
      "Write exact %, mL, and wellness numbers instead of vague words",
      "Complete structured Shift Handover before releasing client lock",
      "Brief incoming caregiver calmly on triggers and safety checks",
    ],
    isPublished: true,
  },

  // =========================================================================
  // LEVEL 4: SCA II (Senior Care Assistant II) - Prep Modules 1-5
  // =========================================================================
  {
    id: "t4-bedbound-skin",
    tierId: "TIER_4",
    tierNumber: 4,
    orderIndex: 1,
    title: "Bedbound Comfort & Pressure Injury Prevention",
    summary:
      "2-hour draw-sheet repositioning, floating heels, wrinkle-free linens, and blister escalation.",
    content:
      "Clients confined to bed need scheduled 2-hour turns using soft draw sheets so skin is never dragged or torn. Float heels off the mattress with pillows, keep linens dry and smooth, never pierce blisters or apply leftover prescription creams, and alert the Supervising RN right away if blisters, open skin, or fever appear.",
    durationMins: 25,
    requiredRankLabel: "Level 4 · SCA II",
    nonMedicalGuardrail:
      "Never pop blisters, massage red areas, or apply prescription topicals; offload pressure and call RN.",
    keyChecklist: [
      "Turn bedbound clients every 2 hours with draw-sheet support",
      "Float heels with soft pillows and keep linens completely smooth",
      "Leave blisters intact on dry clean pads and alert the Supervising RN",
      "End every bedside check with lowest bed height and call bell in reach",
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
      "Peaceful presence, gentle oral comfort swabs, family steadiness, and legal boundaries.",
    content:
      "Provide quiet, respectful presence during end-of-life comfort care. Keep room lighting calm, align pillows gently for breathing ease, offer moist oral comfort swabs when alert (never pour fluids into an unresponsive mouth), support anxious relatives gently, and call the RN Supervisor and Personal Nurse for pain or breathing changes.",
    durationMins: 25,
    requiredRankLabel: "Level 4 · SCA II",
    nonMedicalGuardrail:
      "Never inject pain medication, force liquids into unresponsive mouths, or pronounce death.",
    keyChecklist: [
      "Keep bedroom peaceful, dignified, and supportive for family members",
      "Never offer drinks to an unresponsive or drowsy client",
      "Call RN Supervisor and Personal Nurse immediately for distress or non-response",
      "Respect family cultural and spiritual wishes calmly",
    ],
    isPublished: true,
  },
  {
    id: "t4-emergency-triage",
    tierId: "TIER_4",
    tierNumber: 4,
    orderIndex: 3,
    title: "Urgent Stabilization & Emergency Dispatch (112 + RN)",
    summary:
      "FAST stroke checks, breathing distress, severe low/high BP, hypothermia, and gate readiness.",
    content:
      "When sudden emergencies occur—FAST stroke signs (Face droop, Arm weakness, Speech slurring), severe breathlessness (SpO2 < 90% or RR 8/min), suspected cardiac distress, or hypothermia (< 35.0 C)—keep the airway safe upright, give nothing by mouth, note onset time, dial 112 and VACS (0806 214 6613) leading with exact readings, and prepare gate/spare-key access.",
    durationMins: 25,
    requiredRankLabel: "Level 4 · SCA II",
    nonMedicalGuardrail:
      "Stabilize upright (never Trendelenburg head-down), withhold food/pills, and call 112 + RN immediately.",
    keyChecklist: [
      "Keep breathless clients upright at 90 degrees and never leave them alone",
      "Use FAST signs and withhold food/water/pills on suspected stroke",
      "Never place low-BP clients head-down (Trendelenburg) without RN order",
      "Ready estate gate clearance and Preferred Hospital details for responders",
    ],
    isPublished: true,
  },
  {
    id: "t4-mentorship-audits",
    tierId: "TIER_4",
    tierNumber: 4,
    orderIndex: 4,
    title: "Peer Mentoring & Field Coaching Standards",
    summary:
      "Supporting junior PCA/HCA caregivers warmly and modeling Universal Beginning/Ending steps.",
    content:
      "Senior Care Assistants (SCA II) model VACS excellence on dual shifts and rotations. If you spot a junior caregiver skipping the 20-second handwash, touching dirty faucets, or lifting incorrectly, coach them respectfully away from client embarrassment and log objective coaching feedback for the Supervising RN.",
    durationMins: 20,
    requiredRankLabel: "Level 4 · SCA II",
    nonMedicalGuardrail:
      "Coach peers respectfully within VACS standards; formal HR discipline belongs to Coordinators and Super Admin.",
    keyChecklist: [
      "Demonstrate Universal Beginning and Ending steps on every shift",
      "Correct hygiene or safety slips privately and constructively",
      "Confirm incoming caregivers know fall hazards and routine cues",
      "Submit clear coaching notes to RN Supervisor",
    ],
    isPublished: true,
  },
  {
    id: "t4-sbar-quality-documentation",
    tierId: "TIER_4",
    tierNumber: 4,
    orderIndex: 5,
    title: "Quality Audits, Shift Verification & Zero-Error Logs",
    summary:
      "Auditing live camera proof, exact timekeeping, and transparent escalation records.",
    content:
      "High-trust home care depends on accurate records. Verify that every care log records real measured values (never guessed or rounded to look 'normal'), live camera proof reflects real-time hygiene/meal checks, and every critical alert includes exact WAT timestamps and who was notified.",
    durationMins: 20,
    requiredRankLabel: "Level 4 · SCA II",
    nonMedicalGuardrail:
      "Never falsify, soften, or backdate vital readings, shift timestamps, or incident reports.",
    keyChecklist: [
      "Record exact abnormal numbers even if worried a family might panic",
      "Confirm live camera proofs and WAT timestamps match shift arrival/exit",
      "Cross-check all red-flag alerts carry RN acknowledgment notes",
      "Protect VACS audit integrity across every home assignment",
    ],
    isPublished: true,
  },
];

export const TIERED_ACADEMY_COURSES: TieredAcademyCourse[] = RAW_TIERED_ACADEMY_COURSES.map(
  (course, idx) => {
    const manifest = getVideoManifestEntry(course.id);
    const level = (manifest?.level || course.tierNumber) as AcademyTierNumber;
    const lessonNumber = manifest?.lesson || course.orderIndex;
    const globalOrder = manifest?.globalOrder || idx + 1;
    return {
      ...course,
      level,
      lessonNumber,
      globalOrder,
      displayLabel: formatLevelLessonLabel(level, lessonNumber),
      videoStoragePath:
        manifest?.storagePath ||
        `academy-videos/level${level}/level${level}-lesson${lessonNumber}-${course.id}.mp4`,
      captionsStoragePath:
        manifest?.captionsStoragePath ||
        `academy-videos/level${level}/level${level}-lesson${lessonNumber}-${course.id}.srt`,
      videoDurationMins: manifest?.durationMins || course.durationMins,
      videoStatus: "missing",
      transcript: course.content,
    };
  }
);

// =========================================================================
// CONSOLIDATED QUESTION BANK (56 Non-Medical Questions Across Levels 1-4)
// Categorized & Reused from Tiered + Adaptive Question Banks
// =========================================================================
export const TIERED_ACADEMY_QUESTIONS: TieredExamQuestion[] = [
  // =========================================================================
  // LEVEL 1: PCA (14 Questions) - Scope, Hygiene, Dignity, Meals & Workflows
  // =========================================================================
  {
    id: "T1-Q1",
    tierId: "TIER_1",
    courseId: "t1-ethics-boundaries",
    topicLabel: "Non-Medical Scope",
    scenarioLevel: "FOUNDATION",
    questionText:
      "During a visit in New Owerri, a client asks you to give them an extra blood pressure pill from their bedside bottle because they feel a headache. What must you do?",
    options: [
      { optionKey: "A", text: "Give one tablet with warm water so the headache stops quickly." },
      { optionKey: "B", text: "Stop, do NOT give or adjust any medication, help the client sit safely, and immediately call the VACS Supervising RN." },
      { optionKey: "C", text: "Split the tablet in half to make it safer." },
      { optionKey: "D", text: "Tell the client to take herbal bitters instead and continue sweeping." },
    ],
    correctOptionKey: "B",
    rationale:
      "VACS caregivers never administer or adjust medications. Stop, keep the client seated safely, and call the Supervising RN right away.",
  },
  {
    id: "T1-Q2",
    tierId: "TIER_1",
    courseId: "t1-ethics-boundaries",
    topicLabel: "Shift Lock Rules",
    scenarioLevel: "FOUNDATION",
    questionText:
      "You arrive at a client home at 8:00 AM WAT and see a banner showing another VACS caregiver is still clocked in without completing Shift Handover. What should you do?",
    options: [
      { optionKey: "A", text: "Start caring silently and clock in later using an old gallery photo." },
      { optionKey: "B", text: "Respect the single-staff shift lock, do not bypass clock-in, and contact the outgoing caregiver or VACS Dispatch to complete handover release." },
      { optionKey: "C", text: "Ask the client's driver to sign you in under a different name." },
      { optionKey: "D", text: "Delete the VACS app and write hours on paper." },
    ],
    correctOptionKey: "B",
    rationale:
      "VACS enforces strict single-staff shift locks and live camera checks. Never bypass the lock or upload old gallery photos.",
  },
  {
    id: "T1-Q3",
    tierId: "TIER_1",
    courseId: "t1-nutrition-hydration",
    topicLabel: "Meal & Choking Safety",
    scenarioLevel: "FOUNDATION",
    questionText:
      "While serving reheated lunch, the client begins coughing repeatedly after sipping water and their voice sounds wet and gurgly. What is your immediate step?",
    options: [
      { optionKey: "A", text: "Stop all food and water immediately, keep the client sitting upright at 90 degrees, and call the VACS Supervising RN right away." },
      { optionKey: "B", text: "Encourage them to drink more water fast to wash it down." },
      { optionKey: "C", text: "Help them lie flat on the sofa to rest." },
      { optionKey: "D", text: "Wait until your 4:00 PM clock-out to mention it." },
    ],
    correctOptionKey: "A",
    rationale:
      "Coughing with a wet voice after liquids is a choking/aspiration red flag. Stop intake immediately, keep upright, and call the RN.",
  },
  {
    id: "T1-Q4",
    tierId: "TIER_1",
    courseId: "t1-hygiene-sanitation",
    topicLabel: "Hand Hygiene",
    scenarioLevel: "FOUNDATION",
    questionText:
      "After finishing a 20-second handwashing scrub in a bathroom with a manual twist faucet, how do you shut off the tap without re-contaminating your clean hands?",
    options: [
      { optionKey: "A", text: "Use your clean wet palm to turn the handle tightly." },
      { optionKey: "B", text: "Use a clean dry disposable paper towel barrier (or elbow) between your clean hand and the faucet handle." },
      { optionKey: "C", text: "Use the sleeve of your VACS uniform." },
      { optionKey: "D", text: "Leave the water running until the family returns." },
    ],
    correctOptionKey: "B",
    rationale:
      "Using a clean dry paper towel barrier keeps dirty tap surfaces from transferring germs back onto freshly washed hands.",
  },
  {
    id: "T1-Q5",
    tierId: "TIER_1",
    courseId: "t1-dignity-privacy",
    topicLabel: "Confidentiality",
    scenarioLevel: "FOUNDATION",
    questionText:
      "A neighbor asks you why the older client you visit uses a walking stick and what medicines they take. How should you reply?",
    options: [
      { optionKey: "A", text: "Share the medicine list briefly so the neighbor can pray for them." },
      { optionKey: "B", text: "Politely decline to share private client or household details, keeping all observations confidential inside VACS records." },
      { optionKey: "C", text: "Post a general update on WhatsApp status without naming the street." },
      { optionKey: "D", text: "Show the neighbor your Care Log screen." },
    ],
    correctOptionKey: "B",
    rationale:
      "Client dignity and household privacy prohibit sharing personal or health details with neighbors or on social media.",
  },
  {
    id: "T1-Q6",
    tierId: "TIER_1",
    courseId: "t1-hygiene-sanitation",
    topicLabel: "Handwashing Time",
    scenarioLevel: "FOUNDATION",
    questionText:
      "In the Universal VACS Beginning Steps, how long must you rub your hands with soap under clean running water?",
    options: [
      { optionKey: "A", text: "5 seconds quick rinse" },
      { optionKey: "B", text: "At least 20 seconds covering palms, backs, finger webs, thumbs, wrists, and cuticles" },
      { optionKey: "C", text: "Only 10 seconds if wearing gloves afterward" },
      { optionKey: "D", text: "Handwashing is optional when greeting a familiar client" },
    ],
    correctOptionKey: "B",
    rationale:
      "VACS hygiene standards require a full 20-second friction scrub covering all hand surfaces before and after client contact.",
  },
  {
    id: "T1-Q7",
    tierId: "TIER_1",
    courseId: "t1-dignity-privacy",
    topicLabel: "Bedroom Entry",
    scenarioLevel: "FOUNDATION",
    questionText:
      "What is the first step in the Universal VACS Beginning Steps before entering a client's bedroom?",
    options: [
      { optionKey: "A", text: "Walk straight in quickly to start chores" },
      { optionKey: "B", text: "Knock on the door, pause, and enter only after acknowledgment" },
      { optionKey: "C", text: "Turn on bright overhead lights without knocking" },
      { optionKey: "D", text: "Open all drawers looking for towels first" },
    ],
    correctOptionKey: "B",
    rationale:
      "Knocking and waiting for acknowledgment respects client privacy and household dignity.",
  },
  {
    id: "T1-Q8",
    tierId: "TIER_1",
    courseId: "t1-ethics-boundaries",
    topicLabel: "Side Payments & Scope",
    scenarioLevel: "FOUNDATION",
    questionText:
      "A family member offers you extra cash privately to perform an unapproved injection without telling VACS Dispatch. How must you respond?",
    options: [
      { optionKey: "A", text: "Accept the cash quietly since the family requested it" },
      { optionKey: "B", text: "Politely decline; explain VACS strictly provides non-medical care overseen by our team and notify your RN Supervisor / Dispatch" },
      { optionKey: "C", text: "Agree to perform the injection after clocking out" },
      { optionKey: "D", text: "Leave the client unattended without notice" },
    ],
    correctOptionKey: "B",
    rationale:
      "Non-medical scope rules and VACS ethics strictly prohibit private side cash deals or medical injections.",
  },
  {
    id: "T1-Q9",
    tierId: "TIER_1",
    courseId: "t1-ethics-boundaries",
    topicLabel: "Medication Boundaries",
    scenarioLevel: "FOUNDATION",
    questionText:
      "Which statement best describes a VACS caregiver's non-medical medication support role?",
    options: [
      { optionKey: "A", text: "Give verbal reminders for pre-packaged doses, observe daily routines, and log without injecting or prescribing" },
      { optionKey: "B", text: "Inject insulin and start IV drips when the family is busy" },
      { optionKey: "C", text: "Crush and push pills down a feeding tube independently" },
      { optionKey: "D", text: "Reduce blood pressure doses when readings look calm" },
    ],
    correctOptionKey: "A",
    rationale:
      "VACS caregivers give verbal reminders only; administering injections, IVs, or changing doses is strictly outside non-medical scope.",
  },
  {
    id: "T1-Q10",
    tierId: "TIER_1",
    courseId: "t1-nutrition-hydration",
    topicLabel: "Upright Meal Posture",
    scenarioLevel: "FOUNDATION",
    questionText:
      "During mealtime with an older client who has swallowing difficulty, which posture lowers choking risk?",
    options: [
      { optionKey: "A", text: "Position the client upright at 90 degrees during meals and for at least 30 minutes afterward" },
      { optionKey: "B", text: "Feed while the client is lying nearly flat at 15 degrees" },
      { optionKey: "C", text: "Put large spoonfuls in quickly before the previous bite is swallowed" },
      { optionKey: "D", text: "Offer thin liquids through a straw if coughing starts" },
    ],
    correctOptionKey: "A",
    rationale:
      "90-degree upright sitting during and for 30 minutes after meals protects the airway from choking.",
  },
  {
    id: "T1-Q11",
    tierId: "TIER_1",
    courseId: "t1-hygiene-sanitation",
    topicLabel: "Clean vs Soiled Separation",
    scenarioLevel: "FOUNDATION",
    questionText:
      "When changing soiled bed linens or briefs in a client home, how should you protect clean surfaces?",
    options: [
      { optionKey: "A", text: "Place soiled briefs directly on the clean dining table" },
      { optionKey: "B", text: "Separate clean items from soiled items, roll soiled linens inward away from scrubs, and sanitize surfaces afterward" },
      { optionKey: "C", text: "Shake soiled bedsheets in the air to dust them off" },
      { optionKey: "D", text: "Reuse the same gloves to prepare lunch afterward" },
    ],
    correctOptionKey: "B",
    rationale:
      "Separating clean vs. contaminated surfaces and rolling linens inward prevents germs from spreading.",
  },
  {
    id: "T1-Q12",
    tierId: "TIER_1",
    courseId: "t1-ethics-boundaries",
    topicLabel: "Dispatch Contact",
    scenarioLevel: "FOUNDATION",
    questionText:
      "What is the official VACS Supervisory & Dispatch phone number when a caregiver needs urgent RN guidance?",
    options: [
      { optionKey: "A", text: "0806 214 6613" },
      { optionKey: "B", text: "Wait until Monday morning email only" },
      { optionKey: "C", text: "Ask a neighbor for a phone number" },
      { optionKey: "D", text: "Only post in a public comment" },
    ],
    correctOptionKey: "A",
    rationale:
      "VACS Supervisory & Dispatch line is 0806 214 6613 (and 112 for urgent local emergencies).",
  },
  {
    id: "T1-Q13",
    tierId: "TIER_1",
    courseId: "t1-dignity-privacy",
    topicLabel: "Closing Bedside Checks",
    scenarioLevel: "FOUNDATION",
    questionText:
      "In the Universal VACS Ending Steps, which final bedside checks protect comfort and safety before leaving?",
    options: [
      { optionKey: "A", text: "Leave bed raised high and put phone across the room" },
      { optionKey: "B", text: "Smooth linens, place call device within reach, lower bed to lowest position, wash hands, and update VACS Care Log" },
      { optionKey: "C", text: "Leave privacy curtains closed tight and skip handwashing" },
      { optionKey: "D", text: "Ask the client to write their own care log" },
    ],
    correctOptionKey: "B",
    rationale:
      "Call device reach, lowest bed height, smooth linens, hand hygiene, and care logging are mandatory closing steps.",
  },
  {
    id: "T1-Q14",
    tierId: "TIER_1",
    courseId: "t1-nutrition-hydration",
    topicLabel: "Objective Logging",
    scenarioLevel: "FOUNDATION",
    questionText:
      "Which Care Log entry meets VACS clear and objective documentation standards?",
    options: [
      { optionKey: "A", text: "'Client ate well today and seemed okay.'" },
      { optionKey: "B", text: "'Client ate 75% of soft vegetable lunch upright at 90 degrees and drank 300 mL water. BP 122/76 mmHg, HR 74 bpm.'" },
      { optionKey: "C", text: "'Client has malaria and needs prescription antibiotics.'" },
      { optionKey: "D", text: "'Skipped checks because room was warm.'" },
    ],
    correctOptionKey: "B",
    rationale:
      "Logs must use exact percentages, milliliters, and measured observations without vague words or medical diagnosis.",
  },

  // =========================================================================
  // LEVEL 2: HCA (14 Questions) - Transfers, Bathing, Wellness Logs, Fall Safety
  // =========================================================================
  {
    id: "T2-Q1",
    tierId: "TIER_2",
    courseId: "t2-mobility-falls",
    topicLabel: "Safe Bed Transfers",
    scenarioLevel: "INTERMEDIATE",
    questionText:
      "You are helping a client rise from bed for an indoor walk. What two checks must happen before standing the client upright?",
    options: [
      { optionKey: "A", text: "Clear floor rugs/cords and let the client sit dangling legs on the bed edge for 2 minutes while checking for dizziness." },
      { optionKey: "B", text: "Pull the client quickly from lying to standing so circulation wakes up fast." },
      { optionKey: "C", text: "Leave wheelchair brakes unlocked so it rolls smoothly into position." },
      { optionKey: "D", text: "Hold the client by one elbow and twist your waist as you lift." },
    ],
    correctOptionKey: "A",
    rationale:
      "Clearing walkway hazards and 2-minute bed-edge dangling prevent dizziness falls and joint strain.",
  },
  {
    id: "T2-Q2",
    tierId: "TIER_2",
    courseId: "t2-wellness-logs",
    topicLabel: "Observation vs Diagnosis",
    scenarioLevel: "INTERMEDIATE",
    questionText:
      "During an afternoon check, a client's blood pressure reads 186/112 mmHg and temperature reads 38.3 C. What should you record and tell the family?",
    options: [
      { optionKey: "A", text: "Tell the family the client has severe malaria and hypertension and needs new antibiotics." },
      { optionKey: "B", text: "Log the exact numbers objectively without diagnosing, keep the client resting safely, and immediately escalate both readings to the Supervising RN." },
      { optionKey: "C", text: "Lower the recorded numbers slightly so the family stays calm." },
      { optionKey: "D", text: "Re-check only after 6 hours at shift end." },
    ],
    correctOptionKey: "B",
    rationale:
      "Caregivers log exact measured readings without diagnosing or altering numbers, and escalate BP >= 180/110 or Temp >= 38.0 C immediately.",
  },
  {
    id: "T2-Q3",
    tierId: "TIER_2",
    courseId: "t2-personal-care-adls",
    topicLabel: "Early Skin Redness",
    scenarioLevel: "INTERMEDIATE",
    questionText:
      "While helping an older adult with a partial bed bath, you notice persistent redness on their right heel that does not fade when gently pressed. What is right?",
    options: [
      { optionKey: "A", text: "Rub the red heel vigorously with alcohol spirit." },
      { optionKey: "B", text: "Keep pressure off the heel with soft pillow alignment, avoid scrubbing the area, log the observation, and notify the Supervising RN." },
      { optionKey: "C", text: "Apply leftover prescription wound ointment found in a drawer." },
      { optionKey: "D", text: "Ignore it unless an open sore appears." },
    ],
    correctOptionKey: "B",
    rationale:
      "Persistent redness is an early pressure warning. Offload weight gently, never scrub or use unapproved creams, and report to the RN.",
  },
  {
    id: "T2-Q4",
    tierId: "TIER_2",
    courseId: "t2-home-hazards-firstaid",
    topicLabel: "Post-Fall Response",
    scenarioLevel: "INTERMEDIATE",
    questionText:
      "You hear a thud in the hallway and find your client sitting on the floor holding their left hip in pain. What is your first action?",
    options: [
      { optionKey: "A", text: "Lift them immediately back into bed so they are comfortable." },
      { optionKey: "B", text: "Do NOT lift or move them, keep them warm and still where they are, alert your Supervising RN and emergency contacts, and file a Security Desk incident." },
      { optionKey: "C", text: "Massage the painful hip and ask them to walk to the chair." },
      { optionKey: "D", text: "Finish mopping the kitchen before making any calls." },
    ],
    correctOptionKey: "B",
    rationale:
      "Never lift a fallen client who has hip, back, or severe pain. Keep them still and warm and escalate immediately.",
  },
  {
    id: "T2-Q5",
    tierId: "TIER_2",
    courseId: "t2-personal-care-adls",
    topicLabel: "Clean Glove Removal",
    scenarioLevel: "INTERMEDIATE",
    questionText:
      "During safe glove removal, after peeling the first glove inside-out and balling it inside your gloved hand, what is the next step?",
    options: [
      { optionKey: "A", text: "Pinch the outside of the second glove with your bare fingers" },
      { optionKey: "B", text: "Slide clean bare fingers under the inside wrist cuff (skin-to-skin) and roll the second glove down over the first" },
      { optionKey: "C", text: "Snap the glove wrist loudly toward the bin" },
      { optionKey: "D", text: "Place the used glove in your scrub pocket" },
    ],
    correctOptionKey: "B",
    rationale:
      "Skin-to-skin removal traps dirty glove surfaces inside and protects bare hands and scrubs.",
  },
  {
    id: "T2-Q6",
    tierId: "TIER_2",
    courseId: "t2-personal-care-adls",
    topicLabel: "Bathing Dignity & Temp",
    scenarioLevel: "INTERMEDIATE",
    questionText:
      "Before starting a partial bed bath in a client's bedroom, how do you protect client dignity and water temperature safety?",
    options: [
      { optionKey: "A", text: "Leave doors open, test water with your elbow only, and uncover the full body" },
      { optionKey: "B", text: "Close curtains/doors, drape with a bath blanket exposing one area at a time, test water on your inner forearm, and ask the client's comfort" },
      { optionKey: "C", text: "Use near-boiling water so it stays hot until finished" },
      { optionKey: "D", text: "Ask a neighbor to hold the towel" },
    ],
    correctOptionKey: "B",
    rationale:
      "Draping, single-area washing, inner-forearm testing, and asking comfort protect warmth, safety, and dignity.",
  },
  {
    id: "T2-Q7",
    tierId: "TIER_2",
    courseId: "t2-mobility-falls",
    topicLabel: "Body Mechanics",
    scenarioLevel: "INTERMEDIATE",
    questionText:
      "Which body-mechanics rule protects a caregiver from lower back strain during a transfer?",
    options: [
      { optionKey: "A", text: "Keep feet close together and twist your spine while lifting" },
      { optionKey: "B", text: "Use a wide base of support, bend at the knees, keep your back neutral, and pivot with your feet" },
      { optionKey: "C", text: "Hold the client far away from your body" },
      { optionKey: "D", text: "Pull rapidly on the client's shoulder" },
    ],
    correctOptionKey: "B",
    rationale:
      "Wide stance, leg strength, neutral back, and foot pivoting protect both client and caregiver.",
  },
  {
    id: "T2-Q8",
    tierId: "TIER_2",
    courseId: "t2-mobility-falls",
    topicLabel: "TED Compression Stockings",
    scenarioLevel: "INTERMEDIATE",
    questionText:
      "When should anti-embolism (TED) compression stockings be put on a recovering client, and what final check confirms comfort?",
    options: [
      { optionKey: "A", text: "After walking for 2 hours, rolled tightly under the knee" },
      { optionKey: "B", text: "While lying flat (supine) before standing up, smoothed with zero wrinkles and warm uncompressed toes" },
      { optionKey: "C", text: "Twisted at the heel over wet skin" },
      { optionKey: "D", text: "Only at bedtime with tight bands" },
    ],
    correctOptionKey: "B",
    rationale:
      "Putting TED stockings on while supine before rising, completely smooth with warm toes, supports circulation safely.",
  },
  {
    id: "T2-Q9",
    tierId: "TIER_2",
    courseId: "t2-wellness-logs",
    topicLabel: "Radial Pulse Technique",
    scenarioLevel: "INTERMEDIATE",
    questionText:
      "Which fingers should a VACS caregiver use when checking a client's wrist pulse, and for how long?",
    options: [
      { optionKey: "A", text: "The thumb only for 10 seconds" },
      { optionKey: "B", text: "Index and middle fingers, counting for a full 60 seconds" },
      { optionKey: "C", text: "The palm of the hand" },
      { optionKey: "D", text: "Thumb and pinky for 15 seconds" },
    ],
    correctOptionKey: "B",
    rationale:
      "Never use your thumb (it has its own pulse). Count with index and middle fingers for 60 full seconds to spot irregular rhythms.",
  },
  {
    id: "T2-Q10",
    tierId: "TIER_2",
    courseId: "t2-wellness-logs",
    topicLabel: "Counting Breaths",
    scenarioLevel: "INTERMEDIATE",
    questionText:
      "Why do you count a client's breathing discreetly right after checking wrist pulse without announcing it?",
    options: [
      { optionKey: "A", text: "To skip writing notes" },
      { optionKey: "B", text: "Because people naturally change their breathing speed if they know someone is watching" },
      { optionKey: "C", text: "Because clients cannot know their numbers" },
      { optionKey: "D", text: "To avoid washing your hands afterward" },
    ],
    correctOptionKey: "B",
    rationale:
      "Keeping fingers lightly on the wrist while watching chest rise for 60 seconds yields a true resting breathing rate.",
  },
  {
    id: "T2-Q11",
    tierId: "TIER_2",
    courseId: "t2-wellness-logs",
    topicLabel: "Blood Pressure Setup",
    scenarioLevel: "INTERMEDIATE",
    questionText:
      "Before measuring a resting Blood Pressure reading, how should the client sit and rest?",
    options: [
      { optionKey: "A", text: "Standing right after walking with arm hanging down" },
      { optionKey: "B", text: "Seated quietly for 5 minutes with feet flat on the floor and cuffed bare arm supported at heart level" },
      { optionKey: "C", text: "With cuff over a thick sweater" },
      { optionKey: "D", text: "With legs tightly crossed" },
    ],
    correctOptionKey: "B",
    rationale:
      "5 minutes of quiet rest, flat feet, and a bare arm supported at heart level produce reliable readings.",
  },
  {
    id: "T2-Q12",
    tierId: "TIER_2",
    courseId: "t2-wellness-logs",
    topicLabel: "Normal Resting Ranges",
    scenarioLevel: "INTERMEDIATE",
    questionText:
      "Which resting adult readings sit inside normal baseline ranges (Heart Rate, Breathing Rate, Blood Pressure)?",
    options: [
      { optionKey: "A", text: "HR 40 bpm, RR 8/min, BP 82/50 mmHg" },
      { optionKey: "B", text: "HR 60-100 bpm, RR 12-20/min, BP 100-129 / 60-80 mmHg" },
      { optionKey: "C", text: "HR 125 bpm, RR 28/min, BP 184/112 mmHg" },
      { optionKey: "D", text: "HR 50 bpm, RR 32/min, BP 155/98 mmHg" },
    ],
    correctOptionKey: "B",
    rationale:
      "Healthy adult resting baselines are HR 60-100 bpm, RR 12-20/min, and BP 100-129 / 60-80 mmHg.",
  },
  {
    id: "T2-Q13",
    tierId: "TIER_2",
    courseId: "t2-wellness-logs",
    topicLabel: "Dark-Skin Oxygen Observation",
    scenarioLevel: "INTERMEDIATE",
    questionText:
      "How does low oxygen (cyanosis) usually appear visually in darker-skinned Nigerian clients?",
    options: [
      { optionKey: "A", text: "Only on the forehead as bright red spots" },
      { optionKey: "B", text: "As an ashen, dusky gray, or pale tone inside the lower eyelids, tongue, mouth lining, and nailbeds" },
      { optionKey: "C", text: "It is completely invisible on darker skin" },
      { optionKey: "D", text: "Bright yellow spots on the palms" },
    ],
    correctOptionKey: "B",
    rationale:
      "Always observe inner eyelids, mouth lining, tongue, and nailbeds for dusky gray or pale shifts.",
  },
  {
    id: "T2-Q14",
    tierId: "TIER_2",
    courseId: "t2-home-hazards-firstaid",
    topicLabel: "Home Hazard Audit",
    scenarioLevel: "INTERMEDIATE",
    questionText:
      "Which daily environment check belongs to Fall Prevention and Home Safety?",
    options: [
      { optionKey: "A", text: "Leaving loose throw rugs and phone cords across walkways" },
      { optionKey: "B", text: "Securing loose mats, clearing cords/clutter, verifying bathroom grab bars and working nightlights" },
      { optionKey: "C", text: "Polishing bathroom tiles until slippery" },
      { optionKey: "D", text: "Switching off hallway nightlights at night" },
    ],
    correctOptionKey: "B",
    rationale:
      "Clear dry walkways, secure mats, and lit paths to the toilet stop serious domestic falls.",
  },

  // =========================================================================
  // LEVEL 3: SCA I (14 Questions) - Memory Care, De-escalation, Chronic, SBAR
  // =========================================================================
  {
    id: "T3-Q1",
    tierId: "TIER_3",
    courseId: "t3-dementia-cognitive",
    topicLabel: "Sundowning Care",
    scenarioLevel: "ADVANCED",
    questionText:
      "At 5:30 PM WAT (sundowning hour), a client with moderate dementia becomes agitated, insists she must pack her bag for a bus to Aba, and heads toward the front door. How should you stabilize things?",
    options: [
      { optionKey: "A", text: "Lock her in the bedroom and argue loudly that she has lived in Owerri for 30 years." },
      { optionKey: "B", text: "Validate her feeling calmly ('You want to make sure things are safe'), lower glare/TV noise, gently redirect her to warm tea or a photo album, check exit latches, and log the trigger." },
      { optionKey: "C", text: "Hold both her wrists tightly until she sits down." },
      { optionKey: "D", text: "Give an extra sleeping tablet from the cupboard." },
    ],
    correctOptionKey: "B",
    rationale:
      "Memory care relies on calm validation, lowering room stimulation, gentle redirection, and zero restraints or unapproved pills.",
  },
  {
    id: "T3-Q2",
    tierId: "TIER_3",
    courseId: "t3-chronic-routine",
    topicLabel: "Post-Surgery Escalation",
    scenarioLevel: "ADVANCED",
    questionText:
      "A client 5 days home after knee surgery suddenly develops calf soreness, RR 28/min, SpO2 88%, and BP 88/56 mmHg. How do you stabilize safely while calling for help?",
    options: [
      { optionKey: "A", text: "Massage the sore calf and walk the client around the parlor." },
      { optionKey: "B", text: "Keep the client calmly seated upright, do NOT massage the calf or touch any oxygen dial, alert VACS RN & 112 with exact readings first, and ready gate access." },
      { optionKey: "C", text: "Lay the client flat with feet raised high and wait 30 minutes." },
      { optionKey: "D", text: "Serve hot pepper soup and recheck at shift handover." },
    ],
    correctOptionKey: "B",
    rationale:
      "Sudden shortness of breath after limited movement requires urgent emergency escalation—never massage a sore calf.",
  },
  {
    id: "T3-Q3",
    tierId: "TIER_3",
    courseId: "t3-behavioral-deescalation",
    topicLabel: "Sudden Behavior Shift",
    scenarioLevel: "ADVANCED",
    questionText:
      "A usually calm older client suddenly refuses evening grooming, shouts at a mirror reflection, and passes scant dark amber urine with Temp 38.1 C. Best response?",
    options: [
      { optionKey: "A", text: "Pause grooming, lower glare/noise, calm the space, record Temp 38.1 C and dark urine, and call the RN immediately without diagnosing yourself." },
      { optionKey: "B", text: "Force the shower to finish on schedule before calling anyone." },
      { optionKey: "C", text: "Tell the family the client has worsening dementia and needs sedatives." },
      { optionKey: "D", text: "Cut back drinking water to stop toileting." },
    ],
    correctOptionKey: "A",
    rationale:
      "Sudden agitation plus fever and dark concentrated urine often signal dehydration or infection cues needing RN review.",
  },
  {
    id: "T3-Q4",
    tierId: "TIER_3",
    courseId: "t3-family-handover",
    topicLabel: "Live-In Handover",
    scenarioLevel: "ADVANCED",
    questionText:
      "During Day-7 24-hour Live-In handover to the incoming caregiver in Works Layout, what must go into Shift Handover before releasing your client shift lock?",
    options: [
      { optionKey: "A", text: "A brief note saying 'Client was fine, bye.'" },
      { optionKey: "B", text: "Structured handover with exact latest wellness numbers, meal % and water mL, mobility precautions, mood triggers, and pending RN notes." },
      { optionKey: "C", text: "Your personal bank details for direct tips." },
      { optionKey: "D", text: "Leave 3 hours early before the next caregiver arrives." },
    ],
    correctOptionKey: "B",
    rationale:
      "Detailed objective handovers keep 7-day home care safe and smooth across incoming and outgoing staff.",
  },
  {
    id: "T3-Q5",
    tierId: "TIER_3",
    courseId: "t3-chronic-routine",
    topicLabel: "Oxygen Guardrail",
    scenarioLevel: "ADVANCED",
    questionText:
      "A client feeling short of breath asks you to turn their home oxygen concentrator dial from 2 L/min up to 5 L/min. What must you do?",
    options: [
      { optionKey: "A", text: "Turn it up to 5 L/min immediately to be helpful" },
      { optionKey: "B", text: "Do NOT adjust oxygen settings independently; sit the client upright and call the VACS Supervising RN immediately" },
      { optionKey: "C", text: "Switch off the oxygen machine completely" },
      { optionKey: "D", text: "Ask a family driver to change the dial" },
    ],
    correctOptionKey: "B",
    rationale:
      "Non-medical caregivers NEVER alter oxygen flow rates; unsafe changes can worsen breathing distress.",
  },
  {
    id: "T3-Q6",
    tierId: "TIER_3",
    courseId: "t3-family-handover",
    topicLabel: "SBAR Call Opening",
    scenarioLevel: "ADVANCED",
    questionText:
      "When calling the VACS Supervising RN using SBAR during an urgent change, what should you state in your very first sentence?",
    options: [
      { optionKey: "A", text: "A list of household chores you finished today" },
      { optionKey: "B", text: "The client's name and the most critical abnormal reading or physical safety sign immediately" },
      { optionKey: "C", text: "Your weekend availability schedule" },
      { optionKey: "D", text: "Your guess at a medical diagnosis" },
    ],
    correctOptionKey: "B",
    rationale:
      "SBAR leads with Situation: client name and top urgent reading so the RN grasps urgency in seconds.",
  },
  {
    id: "T3-Q7",
    tierId: "TIER_3",
    courseId: "t3-chronic-routine",
    topicLabel: "Warning vs Critical BP",
    scenarioLevel: "ADVANCED",
    questionText:
      "Which Blood Pressure reading sits in the Warning range (monitor closely & log) rather than normal or critical?",
    options: [
      { optionKey: "A", text: "112 / 72 mmHg" },
      { optionKey: "B", text: "136 / 86 mmHg" },
      { optionKey: "C", text: "190 / 118 mmHg" },
      { optionKey: "D", text: "82 / 50 mmHg" },
    ],
    correctOptionKey: "B",
    rationale:
      "130-139 / 81-89 mmHg is a Warning reading (recheck & monitor); < 90/60 or >= 180/110 requires urgent RN escalation.",
  },
  {
    id: "T3-Q8",
    tierId: "TIER_3",
    courseId: "t3-behavioral-deescalation",
    topicLabel: "Confusion & Dark Urine",
    scenarioLevel: "ADVANCED",
    questionText:
      "An 82-year-old client who is usually steady becomes suddenly confused and passes scant dark amber urine. What does this commonly signal?",
    options: [
      { optionKey: "A", text: "Normal harmless mood swing of aging" },
      { optionKey: "B", text: "Possible dehydration or urinary tract infection warning requiring water tracking, temperature/vitals check, and RN alert" },
      { optionKey: "C", text: "Need to stop all drinking water" },
      { optionKey: "D", text: "Time to give leftover home antibiotics" },
    ],
    correctOptionKey: "B",
    rationale:
      "Sudden confusion with scant dark urine frequently signals dehydration or infection warning—never restrict water or give unprescribed pills.",
  },
  {
    id: "T3-Q9",
    tierId: "TIER_3",
    courseId: "t3-chronic-routine",
    topicLabel: "Dizziness Standing Rule",
    scenarioLevel: "ADVANCED",
    questionText:
      "A client recovering at home feels dizzy after getting out of bed too quickly. What prevents orthostatic drops on future mornings?",
    options: [
      { optionKey: "A", text: "Pull them straight up fast before dizziness starts" },
      { optionKey: "B", text: "Help them sit on the edge of the bed with legs dangling for 2 full minutes under supervision before standing" },
      { optionKey: "C", text: "Leave them standing alone while fetching slippers" },
      { optionKey: "D", text: "Cancel all movement permanently without telling the RN" },
    ],
    correctOptionKey: "B",
    rationale:
      "Supervised 2-minute bed-edge sitting stabilizes circulation before standing safely.",
  },
  {
    id: "T3-Q10",
    tierId: "TIER_3",
    courseId: "t3-chronic-routine",
    topicLabel: "Temperature Red Flag",
    scenarioLevel: "ADVANCED",
    questionText:
      "Which body temperature reading is a Critical Red Flag requiring urgent RN escalation?",
    options: [
      { optionKey: "A", text: "36.8 C (98.2 F)" },
      { optionKey: "B", text: "37.1 C (98.8 F)" },
      { optionKey: "C", text: "38.4 C (101.1 F) — at or above 38.0 C" },
      { optionKey: "D", text: "37.3 C (99.1 F)" },
    ],
    correctOptionKey: "C",
    rationale:
      "Temperature >= 38.0 C or < 35.0 C is a critical safety red flag requiring immediate RN notification.",
  },
  {
    id: "T3-Q11",
    tierId: "TIER_3",
    courseId: "t3-chronic-routine",
    topicLabel: "Pulse Red Flag",
    scenarioLevel: "ADVANCED",
    questionText:
      "A client's wrist pulse counts 44 bpm and feels uneven. What is your required action?",
    options: [
      { optionKey: "A", text: "Ignore it if they are watching TV" },
      { optionKey: "B", text: "Keep them seated/resting safely, check for dizziness, and escalate HR 44 bpm (below 50) to the Supervising RN immediately" },
      { optionKey: "C", text: "Ask them to jog in place to speed up the heart" },
      { optionKey: "D", text: "Write 65 bpm so relatives do not worry" },
    ],
    correctOptionKey: "B",
    rationale:
      "Never alter readings. Pulse below 50 bpm or irregular beats require immediate RN escalation.",
  },
  {
    id: "T3-Q12",
    tierId: "TIER_3",
    courseId: "t3-dementia-cognitive",
    topicLabel: "Environmental Calm",
    scenarioLevel: "ADVANCED",
    questionText:
      "When a memory-care client refuses afternoon care loudly, what step helps restore calm first?",
    options: [
      { optionKey: "A", text: "Raise your voice so they hear clearly" },
      { optionKey: "B", text: "Pause non-urgent tasks, give safe breathing space, dim harsh glare/TV noise, and speak in a slow warm voice" },
      { optionKey: "C", text: "Call all neighbors inside to convince them" },
      { optionKey: "D", text: "Hold their shoulders down firmly" },
    ],
    correctOptionKey: "B",
    rationale:
      "Reducing noise/glare and giving respectful space defuses agitation without force.",
  },
  {
    id: "T3-Q13",
    tierId: "TIER_3",
    courseId: "t3-family-handover",
    topicLabel: "Family Question Boundaries",
    scenarioLevel: "ADVANCED",
    questionText:
      "A client's adult child calls asking whether their parent's blood pressure tablets should be doubled starting tomorrow. How do you answer?",
    options: [
      { optionKey: "A", text: "Tell them to double it for one week" },
      { optionKey: "B", text: "Share the exact recorded BP readings objectively and connect them directly with the VACS Supervising RN and client physician" },
      { optionKey: "C", text: "Promise the client is completely cured" },
      { optionKey: "D", text: "Refuse to share any daily observation notes" },
    ],
    correctOptionKey: "B",
    rationale:
      "Share factual care logs with authorized family contacts and route medication or outcome questions to the RN/doctor.",
  },
  {
    id: "T3-Q14",
    tierId: "TIER_3",
    courseId: "t3-behavioral-deescalation",
    topicLabel: "Hypertensive Warning",
    scenarioLevel: "ADVANCED",
    questionText:
      "You measure BP 188/114 mmHg on a 72-year-old client in Works Layout who reports a sudden headache and dark spots in vision. What do you do?",
    options: [
      { optionKey: "A", text: "Lay the client flat with legs propped up" },
      { optionKey: "B", text: "Keep him seated comfortably, stay beside him, and phone the Supervising RN immediately stating BP 188/114 mmHg with headache/vision spots" },
      { optionKey: "C", text: "Give an extra morning BP tablet" },
      { optionKey: "D", text: "Wait until sweeping is finished" },
    ],
    correctOptionKey: "B",
    rationale:
      "BP >= 180/110 with headache or vision spots is an urgent warning—keep seated safely and escalate immediately without giving extra pills.",
  },

  // =========================================================================
  // LEVEL 4: SCA II (14 Questions) - Bedbound, Palliative, Triage, Mentoring, Quality
  // =========================================================================
  {
    id: "T4-Q1",
    tierId: "TIER_4",
    courseId: "t4-bedbound-skin",
    topicLabel: "Bedbound Skin Care",
    scenarioLevel: "MASTERY",
    questionText:
      "While turning a bedbound post-stroke client, you spot new blistering on the lower back, wet sheets, RR 26/min, and Temp 38.5 C. Exact SCA II action?",
    options: [
      { optionKey: "A", text: "Pop the blister, apply antibiotic powder, and wait until morning." },
      { optionKey: "B", text: "Use a gentle draw-sheet turn off the lower back onto clean dry smooth linens, raise the head of bed for easier breathing, log RR 26 & Temp 38.5 C, and call Supervising RN immediately." },
      { optionKey: "C", text: "Drag the client across the sheet alone to save time." },
      { optionKey: "D", text: "Place a hot water bottle directly on the blister." },
    ],
    correctOptionKey: "B",
    rationale:
      "Never pierce blisters or apply unapproved topicals. Offload weight safely with draw sheets, keep dry, and escalate fever/rapid breathing immediately.",
  },
  {
    id: "T4-Q2",
    tierId: "TIER_4",
    courseId: "t4-palliative-companion",
    topicLabel: "Palliative Boundaries",
    scenarioLevel: "MASTERY",
    questionText:
      "During end-of-life comfort care, a frail client shows shallow noisy breathing, cold hands, and stops responding to voice while relatives gather anxiously. What is your role?",
    options: [
      { optionKey: "A", text: "Inject liquid pain medicine from the bedside kit." },
      { optionKey: "B", text: "Keep a calm, respectful bedside presence, gently align pillows for comfort, guide relatives gently, and call the Supervising RN and Personal Nurse without pronouncing death or injecting drugs." },
      { optionKey: "C", text: "Pour water into the unresponsive client's mouth." },
      { optionKey: "D", text: "Sign a medical certificate for the family." },
    ],
    correctOptionKey: "B",
    rationale:
      "Palliative companion care preserves dignity and gentle comfort while leaving medication, hydration tubes, and legal pronouncement to licensed clinicians.",
  },
  {
    id: "T4-Q3",
    tierId: "TIER_4",
    courseId: "t4-emergency-triage",
    topicLabel: "FAST Stroke Dispatch",
    scenarioLevel: "MASTERY",
    questionText:
      "A home-care client suddenly shows left facial droop, slurred speech, and arm weakness (FAST positive), with BP 196/118 mmHg and SpO2 89%. Required sequence?",
    options: [
      { optionKey: "A", text: "Give cold fruit juice and wait 20 minutes." },
      { optionKey: "B", text: "Keep airway safe/supported (nothing by mouth), note exact start time, trigger VACS Emergency + 112 + RN SBAR report leading with FAST signs & BP 196/118, and ready gate/spare-key access." },
      { optionKey: "C", text: "Give aspirin and two morning BP pills right away." },
      { optionKey: "D", text: "Turn oxygen up to 10 L/min yourself." },
    ],
    correctOptionKey: "B",
    rationale:
      "Suspected stroke demands zero food/drink/pills, exact onset time, urgent 112 & RN SBAR dispatch, and clear gate readiness.",
  },
  {
    id: "T4-Q4",
    tierId: "TIER_4",
    courseId: "t4-mentorship-audits",
    topicLabel: "Peer Coaching",
    scenarioLevel: "MASTERY",
    questionText:
      "While mentoring a junior caregiver on a dual shift, you see them touching a dirty faucet with clean bare hands and skipping the 20-second scrub. How do you step in?",
    options: [
      { optionKey: "A", text: "Ignore it because your shift is ending." },
      { optionKey: "B", text: "Coach them warmly in private to repeat the 20-second handwash using a clean paper tap barrier, and log the coaching check for the RN." },
      { optionKey: "C", text: "Fire them from VACS on the spot yourself." },
      { optionKey: "D", text: "Complain about them in front of the client's family." },
    ],
    correctOptionKey: "B",
    rationale:
      "SCA II mentors coach respectfully without embarrassing staff in front of families and share objective feedback with the RN.",
  },
  {
    id: "T4-Q5",
    tierId: "TIER_4",
    courseId: "t4-emergency-triage",
    topicLabel: "Respiratory Depression",
    scenarioLevel: "MASTERY",
    questionText:
      "An 80-year-old post-surgery client taking prescribed pain tablets becomes very hard to wake and breathes at 8 breaths per minute. Immediate action?",
    options: [
      { optionKey: "A", text: "Let them sleep off the tiredness and check in an hour." },
      { optionKey: "B", text: "Give 2 puffs from a spare inhaler in the drawer." },
      { optionKey: "C", text: "Sit the client upright to support breathing, stay beside them, and call the VACS Supervising RN + 112 immediately leading with RR 8/min." },
      { optionKey: "D", text: "Walk them around the room to wake up." },
    ],
    correctOptionKey: "C",
    rationale:
      "8 breaths/min with drowsiness is life-threatening breathing depression. Keep upright, stay beside them, and escalate immediately.",
  },
  {
    id: "T4-Q6",
    tierId: "TIER_4",
    courseId: "t4-emergency-triage",
    topicLabel: "Hypoxia SpO2 < 90%",
    scenarioLevel: "MASTERY",
    questionText:
      "After hygiene care in Irete, a client's SpO2 drops from 97% to 84% with flaring nostrils. After raising the head of bed to 90 degrees, what is next?",
    options: [
      { optionKey: "A", text: "Go wash laundry and check again in 45 minutes" },
      { optionKey: "B", text: "Stay with the client and call VACS Supervisory Dispatch / 112 immediately leading with SpO2 84% and breathing strain" },
      { optionKey: "C", text: "Lay the client flat on their stomach" },
      { optionKey: "D", text: "Offer a cold glass of juice" },
    ],
    correctOptionKey: "B",
    rationale:
      "SpO2 84% is critical hypoxia. Stay beside the upright client and escalate immediately with the SpO2 value first.",
  },
  {
    id: "T4-Q7",
    tierId: "TIER_4",
    courseId: "t4-emergency-triage",
    topicLabel: "Cardiac & PE Distress",
    scenarioLevel: "MASTERY",
    questionText:
      "An immobilized client suddenly feels chest pressure into the left shoulder, heavy sweating, pulse 126 bpm, and BP 84/52 mmHg. First step?",
    options: [
      { optionKey: "A", text: "Offer warm water and let them lie flat to nap" },
      { optionKey: "B", text: "Keep seated calmly, stay beside them, never massage legs, and call VACS Emergency / 112 leading with SBAR chest pressure, HR 126, BP 84/52" },
      { optionKey: "C", text: "Massage the calves vigorously" },
      { optionKey: "D", text: "Wait until evening handover" },
    ],
    correctOptionKey: "B",
    rationale:
      "Sudden chest pressure, rapid pulse, sweating, and low BP require immediate 112 + RN emergency escalation.",
  },
  {
    id: "T4-Q8",
    tierId: "TIER_4",
    courseId: "t4-emergency-triage",
    topicLabel: "Low BP Positioning",
    scenarioLevel: "MASTERY",
    questionText:
      "A client's Blood Pressure reads 86/54 mmHg with dizziness. Which body position is strictly PROHIBITED without direct RN order?",
    options: [
      { optionKey: "A", text: "Keeping calm and safely supported while calling the RN" },
      { optionKey: "B", text: "Independently placing the client head-down (Trendelenburg position)" },
      { optionKey: "C", text: "Checking pulse and reporting 86/54 mmHg immediately" },
      { optionKey: "D", text: "Staying beside them to prevent a fall" },
    ],
    correctOptionKey: "B",
    rationale:
      "Never place a hypotensive client head-down independently; it can harm breathing and head pressure.",
  },
  {
    id: "T4-Q9",
    tierId: "TIER_4",
    courseId: "t4-emergency-triage",
    topicLabel: "Hypothermia Flag",
    scenarioLevel: "MASTERY",
    questionText:
      "A frail client's temperature reads 34.7 C (94.5 F) and skin feels cold and clammy. How should you classify and respond?",
    options: [
      { optionKey: "A", text: "Normal healthy baseline" },
      { optionKey: "B", text: "Critical Red Flag (< 35.0 C / Hypothermia) requiring gentle warm blankets and immediate RN escalation" },
      { optionKey: "C", text: "Mild warning only; give iced water" },
      { optionKey: "D", text: "Skip logging temperatures below 36 C" },
    ],
    correctOptionKey: "B",
    rationale:
      "Temperature below 35.0 C signals dangerous hypothermia requiring warming and urgent RN contact.",
  },
  {
    id: "T4-Q10",
    tierId: "TIER_4",
    courseId: "t4-bedbound-skin",
    topicLabel: "Skin Pressure Points",
    scenarioLevel: "MASTERY",
    questionText:
      "Why must SCA caregivers inspect the lower back (sacrum), heels, hips, and elbows during every bedbound turn?",
    options: [
      { optionKey: "A", text: "To spot early Stage-1 redness or skin changes before deep pressure breakdown forms" },
      { optionKey: "B", text: "To perform wound stitching independently" },
      { optionKey: "C", text: "Only once every 3 months" },
      { optionKey: "D", text: "To count bedsheets in the room" },
    ],
    correctOptionKey: "A",
    rationale:
      "Early redness over bony areas alerts the RN before painful skin breakdown develops.",
  },
  {
    id: "T4-Q11",
    tierId: "TIER_4",
    courseId: "t4-emergency-triage",
    topicLabel: "FAST Stroke Meaning",
    scenarioLevel: "MASTERY",
    questionText:
      "In the FAST sudden stroke check, what does each letter stand for?",
    options: [
      { optionKey: "A", text: "Food, Appetite, Sleep, Temperature" },
      { optionKey: "B", text: "Face drooping, Arm weakness, Speech difficulty, Time to call emergency / RN right away" },
      { optionKey: "C", text: "Fluid, Airway, Stockings, Transfers" },
      { optionKey: "D", text: "Fever, Allergy, Sitting, Telemetry" },
    ],
    correctOptionKey: "B",
    rationale:
      "Face drooping, arm weakness, or slurred speech means Time to call 112 and VACS RN immediately.",
  },
  {
    id: "T4-Q12",
    tierId: "TIER_4",
    courseId: "t4-sbar-quality-documentation",
    topicLabel: "Audit & Honest Logs",
    scenarioLevel: "MASTERY",
    questionText:
      "During a quality audit, you discover a junior caregiver wrote 'BP 120/80' when the cuff actually read 184/108 so the family would not worry. Required SCA II action?",
    options: [
      { optionKey: "A", text: "Leave the false 120/80 note so everyone stays relaxed" },
      { optionKey: "B", text: "Re-check and log the true reading immediately, escalate to the Supervising RN, and coach the caregiver that falsifying numbers endangers lives" },
      { optionKey: "C", text: "Delete the whole day's Care Log" },
      { optionKey: "D", text: "Tell the family secretly without telling the RN" },
    ],
    correctOptionKey: "B",
    rationale:
      "Exact truthful logging saves lives; rounding down or hiding high readings delays urgent RN response.",
  },
  {
    id: "T4-Q13",
    tierId: "TIER_4",
    courseId: "t4-palliative-companion",
    topicLabel: "Oral Comfort Safety",
    scenarioLevel: "MASTERY",
    questionText:
      "A drowsy, semi-conscious palliative client appears to have dry lips. What is safe non-medical comfort care?",
    options: [
      { optionKey: "A", text: "Pour cups of water into their mouth while flat" },
      { optionKey: "B", text: "Use a lightly moistened non-medical lip/oral comfort swab without pouring free liquid, keep head gently supported, and report changes to the RN" },
      { optionKey: "C", text: "Feed solid swallowed food fast" },
      { optionKey: "D", text: "Leave mouth dry all day" },
    ],
    correctOptionKey: "B",
    rationale:
      "Never pour free liquids into a drowsy or unresponsive person's mouth; gentle moistened swabs prevent dry discomfort safely.",
  },
  {
    id: "T4-Q14",
    tierId: "TIER_4",
    courseId: "t4-sbar-quality-documentation",
    topicLabel: "Live Camera Integrity",
    scenarioLevel: "MASTERY",
    questionText:
      "When verifying shift completion and hygiene proofs as a Senior Care Assistant II, which photo standard is mandatory?",
    options: [
      { optionKey: "A", text: "Saved photos taken last week from phone gallery" },
      { optionKey: "B", text: "Live real-time camera capture taken during the actual shift task with accurate WAT timestamps" },
      { optionKey: "C", text: "Photos of the client's bedroom while unclothed" },
      { optionKey: "D", text: "Blank screenshots" },
    ],
    correctOptionKey: "B",
    rationale:
      "Live camera proofs with accurate WAT timestamps protect care quality while preserving strict client privacy.",
  },
];

// ============================================================================
// RANK GATING, PREREQUISITES, TUITION & SHIFT-ELIGIBILITY HELPERS
// ============================================================================

export const COOLDOWN_HOURS = 24;
export const COOLDOWN_MS = COOLDOWN_HOURS * 60 * 60 * 1000;

export const FULL_PROGRAM_TUITION_NGN = 240000;
export const STANDARD_PACE_DAYS_PER_SUBJECT = 1;
export const EXPRESS_PACE_DAYS_PER_SUBJECT = 0;
export const EXPRESS_GRACE_HOURS = 24;
export const EXAM_RETAKE_PENALTY_NGN = 5000;
export const EXPRESS_MISSED_WINDOW_PENALTY_NGN = 3000;

export interface StudyPaceOptionMeta {
  code: NormalizedChapterPace;
  label: string;
  shortTag: string;
  chaptersPerDay: number | null;
  approxDuration: string;
  description: string;
  isDefault?: boolean;
}

export const CHAPTER_STUDY_PACE_OPTIONS: StudyPaceOptionMeta[] = [
  {
    code: "ONE_CHAPTER_DAY",
    label: "1 Chapter / Day",
    shortTag: "Default Pace",
    chaptersPerDay: 1,
    approxDuration: "~7–8 weeks total (3 days/subject)",
    description:
      "Steady daily habit: 1 new chapter unlocks each day so you remember what you learn.",
    isDefault: true,
  },
  {
    code: "FIVE_CHAPTERS_DAY",
    label: "5 Chapters / Day",
    shortTag: "Fast Pace",
    chaptersPerDay: 5,
    approxDuration: "~11 days total (1–2 subjects/day)",
    description:
      "Focused fast track: unlock up to 5 new chapters each day when you have more study time.",
  },
  {
    code: "UNLIMITED_PACE",
    label: "Unlimited Pace",
    shortTag: "Self-Paced",
    chaptersPerDay: null,
    approxDuration: "At your own speed",
    description:
      "No daily chapter limit inside your paid level. Study as many chapters per day as you like.",
  },
];

export function normalizeChapterStudyPace(
  rawStudyPace?: string | null,
  rawLearningPace?: string | null
): NormalizedChapterPace {
  const s = String(rawStudyPace || "").toUpperCase().trim();
  const l = String(rawLearningPace || "").toUpperCase().trim();
  if (s === "UNLIMITED_PACE" || s === "UNLIMITED" || l === "UNLIMITED" || l === "FLEXIBLE") {
    return "UNLIMITED_PACE";
  }
  if (s === "FIVE_CHAPTERS_DAY" || s === "EXPRESS_TWO_DAY" || l === "FAST_TRACK") {
    return "FIVE_CHAPTERS_DAY";
  }
  return "ONE_CHAPTER_DAY";
}

export function getStudyPaceMeta(
  rawStudyPace?: string | null,
  rawLearningPace?: string | null
): StudyPaceOptionMeta {
  const code = normalizeChapterStudyPace(rawStudyPace, rawLearningPace);
  return (
    CHAPTER_STUDY_PACE_OPTIONS.find((opt) => opt.code === code) ||
    CHAPTER_STUDY_PACE_OPTIONS[0]
  );
}

export function getWatDateKey(nowMs: number = Date.now()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Lagos",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(nowMs));
  } catch {
    return new Date(nowMs + 60 * 60 * 1000).toISOString().slice(0, 10);
  }
}

export function getDailyChapterStatus(
  cert: Partial<UserCertificationRecord> | null | undefined,
  nowMs: number = Date.now()
): {
  paceCode: NormalizedChapterPace;
  paceLabel: string;
  paceShortTag: string;
  chaptersPerDay: number | null;
  chaptersReadToday: number;
  remainingToday: number | null;
  limitReached: boolean;
  dateKeyWat: string;
} {
  const meta = getStudyPaceMeta(cert?.studyPace, cert?.learningPace);
  const dateKeyWat = getWatDateKey(nowMs);
  const readTodayList = Array.isArray(cert?.dailyChapterReads?.[dateKeyWat])
    ? cert!.dailyChapterReads![dateKeyWat]
    : [];
  const chaptersReadToday = new Set(readTodayList).size;
  const chaptersPerDay = meta.chaptersPerDay;
  const remainingToday =
    chaptersPerDay === null ? null : Math.max(0, chaptersPerDay - chaptersReadToday);
  const limitReached = chaptersPerDay !== null && chaptersReadToday >= chaptersPerDay;

  return {
    paceCode: meta.code,
    paceLabel: meta.label,
    paceShortTag: meta.shortTag,
    chaptersPerDay,
    chaptersReadToday,
    remainingToday,
    limitReached,
    dateKeyWat,
  };
}

export function getFullProgramBalanceNgn(cert?: Partial<UserCertificationRecord> | null): {
  fullTotalNgn: number;
  alreadyPaidNgn: number;
  remainingBalanceNgn: number;
  unpaidLevels: AcademyTierNumber[];
  allLevelsPaid: boolean;
} {
  if (normalizeAcademyUserType(cert?.userType) === "STAFF") {
    return {
      fullTotalNgn: 0,
      alreadyPaidNgn: 0,
      remainingBalanceNgn: 0,
      unpaidLevels: [],
      allLevelsPaid: true,
    };
  }
  const paidSet = new Set(cert?.paidLevels || []);
  const passedSet = new Set(cert?.passedTiers || []);
  let alreadyPaidNgn = 0;
  let remainingBalanceNgn = 0;
  const unpaidLevels: AcademyTierNumber[] = [];

  for (const tier of ACADEMY_TIERS) {
    const isCovered = paidSet.has(tier.tierNumber) || passedSet.has(tier.tierId);
    if (isCovered) {
      alreadyPaidNgn += tier.publicTuitionNgn;
    } else {
      remainingBalanceNgn += tier.publicTuitionNgn;
      unpaidLevels.push(tier.tierNumber);
    }
  }

  return {
    fullTotalNgn: FULL_PROGRAM_TUITION_NGN,
    alreadyPaidNgn,
    remainingBalanceNgn,
    unpaidLevels,
    allLevelsPaid: unpaidLevels.length === 0,
  };
}

export function resolveEffectiveLearnerPacing(
  cert: Partial<UserCertificationRecord> | null | undefined,
  _legacyGlobalSettings?: {
    pacingMode?: AcademyPacingMode;
    daysPerSubject?: number;
  } | null
): {
  pacingMode: AcademyPacingMode;
  daysPerSubject: number;
  isExpress: boolean;
  individualPace: "FAST_TRACK" | "STANDARD" | "EXTENDED" | "CUSTOM" | "UNLIMITED";
  chaptersPerDay: number | null;
  paceCode: NormalizedChapterPace;
  paceLabel: string;
  paceTag: string;
} {
  const meta = getStudyPaceMeta(cert?.studyPace, cert?.learningPace);
  if (meta.code === "UNLIMITED_PACE") {
    return {
      pacingMode: "FLEXIBLE",
      daysPerSubject: 0,
      isExpress: false,
      individualPace: "UNLIMITED",
      chaptersPerDay: null,
      paceCode: meta.code,
      paceLabel: meta.label,
      paceTag: meta.shortTag,
    };
  }
  if (meta.code === "FIVE_CHAPTERS_DAY") {
    return {
      pacingMode: "ACCELERATED",
      daysPerSubject: 0,
      isExpress: true,
      individualPace: "FAST_TRACK",
      chaptersPerDay: 5,
      paceCode: meta.code,
      paceLabel: meta.label,
      paceTag: meta.shortTag,
    };
  }
  return {
    pacingMode: "FOUR_MONTH",
    daysPerSubject: 0,
    isExpress: false,
    individualPace: "STANDARD",
    chaptersPerDay: 1,
    paceCode: meta.code,
    paceLabel: meta.label,
    paceTag: meta.shortTag,
  };
}

export function normalizeToAcademyRank(
  rawRank?: string | null
): CaregiverRankCode | "NCA" {
  const norm = String(rawRank || "")
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  if (norm === "NCA" || norm.includes("NEW_CARE")) return "NCA";
  if (norm.includes("SCA_II") || norm === "SCA2") return "SCA_II";
  if (norm.includes("SCA_I") || norm === "SCA1" || norm === "SCA") return "SCA_I";
  if (
    norm.includes("HCA_II") ||
    norm === "HCA2" ||
    norm.includes("HOME_CARE_ASSISTANT_II")
  ) {
    return "HCA";
  }
  if (
    norm.includes("HCA_I") ||
    norm === "HCA1" ||
    norm.includes("HOME_CARE_ASSISTANT_I") ||
    norm === "PCA" ||
    norm.includes("PERSONAL_CARE")
  ) {
    return "PCA";
  }
  if (norm.includes("HCA") || norm.includes("HOME_CARE")) return "HCA";
  return "PCA";
}

export function normalizeAcademyUserType(raw?: string | null): AcademyUserType {
  return String(raw || "").toUpperCase() === "PUBLIC" ? "PUBLIC" : "STAFF";
}

export function deriveHighestCertifiedLevel(cert: Partial<UserCertificationRecord>): 0 | 1 | 2 | 3 | 4 {
  const explicit = Number(cert.highestCertifiedLevel || 0);
  const passed = new Set(cert.passedTiers || []);
  let derived = 0;
  if (passed.has("TIER_1")) derived = 1;
  if (passed.has("TIER_1") && passed.has("TIER_2")) derived = 2;
  if (passed.has("TIER_1") && passed.has("TIER_2") && passed.has("TIER_3")) derived = 3;
  if (
    passed.has("TIER_1") &&
    passed.has("TIER_2") &&
    passed.has("TIER_3") &&
    passed.has("TIER_4")
  ) {
    derived = 4;
  }
  return Math.max(0, Math.min(4, Math.max(explicit, derived))) as 0 | 1 | 2 | 3 | 4;
}

export function getTierAccessEvaluation(
  tierId: AcademyTierId,
  cert: UserCertificationRecord,
  nowMs: number = Date.now()
): {
  state: AcademyLevelState;
  unlocked: boolean;
  passed: boolean;
  prerequisiteMet: boolean;
  tuitionRequiredNgn: number;
  tuitionPaid: boolean;
  inCooldown: boolean;
  cooldownRemainingMs: number;
  cooldownUntilIso: string | null;
  blockers: string[];
  allModulesDone: boolean;
  completedModuleCount: number;
  totalModuleCount: number;
  mintedCertificate: MintedAcademyCertificate | null;
} {
  const def = ACADEMY_TIERS.find((t) => t.tierId === tierId) || ACADEMY_TIERS[0];
  const passedSet = new Set(cert.passedTiers || []);
  const highestLevel = deriveHighestCertifiedLevel(cert);
  const passed = passedSet.has(tierId) || highestLevel >= def.tierNumber;

  const tierCourses = TIERED_ACADEMY_COURSES.filter((c) => c.tierId === tierId);
  const completedSet = new Set([
    ...(cert.completedModuleIds || []),
    ...(cert.prepProgress?.[tierId] || []),
  ]);
  const completedModuleCount = tierCourses.filter((c) => completedSet.has(c.id)).length;
  const allModulesDone =
    tierCourses.length > 0 && completedModuleCount === tierCourses.length;

  const prerequisiteMet =
    def.tierNumber === 1 ||
    highestLevel >= def.tierNumber - 1 ||
    def.prerequisiteTiers.every((p) => passedSet.has(p));

  const paidSet = new Set(cert.paidLevels || []);
  const isStaffWaiver = normalizeAcademyUserType(cert.userType) === "STAFF";
  const tuitionRequiredNgn = isStaffWaiver ? def.staffTuitionNgn : def.publicTuitionNgn;
  const tuitionPaid =
    isStaffWaiver || tuitionRequiredNgn === 0 || paidSet.has(def.tierNumber) || passed;

  const blockers: string[] = [];
  if (!prerequisiteMet) {
    const prev = ACADEMY_TIERS.find((t) => t.tierNumber === def.tierNumber - 1);
    blockers.push(`Complete ${prev?.title || "the previous level"} first`);
  }
  if (prerequisiteMet && !tuitionPaid) {
    blockers.push(`Pay ₦${tuitionRequiredNgn.toLocaleString("en-NG")} tuition via Paystack to unlock`);
  }

  const unlocked = prerequisiteMet && tuitionPaid;

  const cooldownUntilIso = cert.cooldowns?.[tierId] || null;
  const cooldownMs = cooldownUntilIso ? Date.parse(cooldownUntilIso) : 0;
  const cooldownRemainingMs =
    cooldownMs > nowMs && !Number.isNaN(cooldownMs) ? cooldownMs - nowMs : 0;

  let state: AcademyLevelState = "LOCKED";
  if (passed) {
    state = "CERTIFIED";
  } else if (!prerequisiteMet) {
    state = "LOCKED";
  } else if (!tuitionPaid) {
    state = "PAYWALL";
  } else if (!allModulesDone) {
    state = "PREP_ONLY";
  } else {
    state = "EXAM_READY";
  }

  return {
    state,
    unlocked,
    passed,
    prerequisiteMet,
    tuitionRequiredNgn,
    tuitionPaid,
    inCooldown: cooldownRemainingMs > 0,
    cooldownRemainingMs,
    cooldownUntilIso: cooldownRemainingMs > 0 ? cooldownUntilIso : null,
    blockers,
    allModulesDone,
    completedModuleCount,
    totalModuleCount: tierCourses.length,
    mintedCertificate: cert.certificates?.[tierId] || null,
  };
}

export type SubjectAccessState =
  | "COMPLETE"
  | "OPEN"
  | "PACING_WAIT"
  | "LOCKED_PREV_SUBJECT"
  | "TIER_LOCKED";

export interface SubjectAccessEvaluation {
  courseId: string;
  tierId: AcademyTierId;
  orderIndex: number;
  state: SubjectAccessState;
  chaptersRead: string[];
  practicePassed: boolean;
  completedAtIso: string | null;
  unlocksAtIso: string | null;
  waitRemainingMs: number;
  blockerMessage: string | null;
}

export function evaluateTierSubjects(
  tierId: AcademyTierId,
  cert: UserCertificationRecord,
  options?: {
    pacingMode?: AcademyPacingMode;
    daysPerSubject?: number;
    nowMs?: number;
    bypassWait?: boolean;
    assignedClassWindows?: Record<
      string,
      {
        availableDateIso?: string | null;
        startDateIso?: string | null;
        dueDateIso?: string | null;
        status?: string | null;
      }
    >;
  }
): SubjectAccessEvaluation[] {
  const nowMs = options?.nowMs ?? Date.now();
  const tierEval = getTierAccessEvaluation(tierId, cert, nowMs);
  const tierCourses = TIERED_ACADEMY_COURSES.filter((c) => c.tierId === tierId).sort(
    (a, b) => a.orderIndex - b.orderIndex
  );
  const completedSet = new Set([
    ...(cert.completedModuleIds || []),
    ...(cert.prepProgress?.[tierId] || []),
  ]);
  const effectivePace = resolveEffectiveLearnerPacing(cert);
  const effectiveDays = options?.bypassWait
    ? 0
    : options?.daysPerSubject !== undefined
    ? Math.max(0, Number(options.daysPerSubject))
    : effectivePace.daysPerSubject;

  const subjMap = cert.subjectProgress || {};
  const overrides = cert.subjectUnlockOverrides || {};
  const assignedWindows = options?.assignedClassWindows || {};

  return tierCourses.map((course, idx) => {
    const rawProg = subjMap[course.id];
    const assigned = assignedWindows[course.id];
    const isCompleted =
      tierEval.passed ||
      completedSet.has(course.id) ||
      assigned?.status === "COMPLETED" ||
      Boolean(rawProg?.completedAtIso && rawProg?.practicePassed);
    const chaptersRead = isCompleted
      ? ["c1", "c2", "c3"]
      : Array.isArray(rawProg?.chaptersRead)
      ? rawProg.chaptersRead
      : [];
    const practicePassed = isCompleted || Boolean(rawProg?.practicePassed);

    if (!tierEval.unlocked && !assigned) {
      return {
        courseId: course.id,
        tierId,
        orderIndex: course.orderIndex,
        state: "TIER_LOCKED",
        chaptersRead,
        practicePassed,
        completedAtIso: rawProg?.completedAtIso || null,
        unlocksAtIso: null,
        waitRemainingMs: 0,
        blockerMessage: tierEval.blockers[0] || "Unlock this level first.",
      };
    }

    if (isCompleted) {
      return {
        courseId: course.id,
        tierId,
        orderIndex: course.orderIndex,
        state: "COMPLETE",
        chaptersRead,
        practicePassed: true,
        completedAtIso: rawProg?.completedAtIso || cert.updatedAtIso || null,
        unlocksAtIso: null,
        waitRemainingMs: 0,
        blockerMessage: null,
      };
    }

    // Individual class assignment window takes precedence for that specific learner
    if (assigned?.availableDateIso) {
      const availMs = Date.parse(assigned.availableDateIso);
      if (!Number.isNaN(availMs) && nowMs < availMs && !overrides[course.id]) {
        return {
          courseId: course.id,
          tierId,
          orderIndex: course.orderIndex,
          state: "PACING_WAIT",
          chaptersRead,
          practicePassed,
          completedAtIso: null,
          unlocksAtIso: assigned.availableDateIso,
          waitRemainingMs: availMs - nowMs,
          blockerMessage: `Assigned for your schedule starting ${new Date(availMs).toLocaleDateString("en-NG")}.`,
        };
      }
      return {
        courseId: course.id,
        tierId,
        orderIndex: course.orderIndex,
        state: "OPEN",
        chaptersRead,
        practicePassed,
        completedAtIso: null,
        unlocksAtIso: assigned.availableDateIso,
        waitRemainingMs: 0,
        blockerMessage: null,
      };
    }

    if (idx > 0) {
      const prevCourse = tierCourses[idx - 1];
      const prevProg = subjMap[prevCourse.id];
      const prevDone =
        completedSet.has(prevCourse.id) ||
        Boolean(prevProg?.completedAtIso && prevProg?.practicePassed);

      if (!prevDone && !overrides[course.id]) {
        return {
          courseId: course.id,
          tierId,
          orderIndex: course.orderIndex,
          state: "LOCKED_PREV_SUBJECT",
          chaptersRead,
          practicePassed,
          completedAtIso: null,
          unlocksAtIso: null,
          waitRemainingMs: 0,
          blockerMessage: `Finish Subject ${idx} (${prevCourse.title}) first.`,
        };
      }

      if (effectiveDays > 0 && !overrides[course.id] && prevProg?.completedAtIso) {
        const prevDoneMs = Date.parse(prevProg.completedAtIso);
        if (!Number.isNaN(prevDoneMs)) {
          const unlockAtMs = prevDoneMs + effectiveDays * 24 * 60 * 60 * 1000;
          if (nowMs < unlockAtMs) {
            return {
              courseId: course.id,
              tierId,
              orderIndex: course.orderIndex,
              state: "PACING_WAIT",
              chaptersRead,
              practicePassed,
              completedAtIso: null,
              unlocksAtIso: new Date(unlockAtMs).toISOString(),
              waitRemainingMs: unlockAtMs - nowMs,
              blockerMessage: `Scheduled in your ${effectivePace.individualPace.toLowerCase().replace("_", "-")} plan (${effectiveDays}-day spacing).`,
            };
          }
        }
      }
    }

    return {
      courseId: course.id,
      tierId,
      orderIndex: course.orderIndex,
      state: "OPEN",
      chaptersRead,
      practicePassed,
      completedAtIso: null,
      unlocksAtIso: null,
      waitRemainingMs: 0,
      blockerMessage: null,
    };
  });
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

  const isScaII =
    rank === "SCA_II" ||
    passedSet.has("TIER_4") ||
    badgeSet.has("BADGE_TIER_4_MASTERY_SCA2");
  const isScaIOrAbove =
    isScaII ||
    rank === "SCA_I" ||
    passedSet.has("TIER_3") ||
    badgeSet.has("BADGE_TIER_3_ADVANCED_SCA1");
  const isHcaOrAbove =
    isScaIOrAbove ||
    rank === "HCA" ||
    passedSet.has("TIER_2") ||
    badgeSet.has("BADGE_TIER_2_INTERMEDIATE");

  if (specialty === "BEDBOUND_PALLIATIVE" && !isScaII) {
    return {
      eligible: false,
      requiredRankLabel: "SCA II (Level 4 Mastery)",
      requiredTierLabel: "Level 4 Mastery",
      reason:
        "Dispatch Blocked: Bedbound comfort & palliative care shifts require Level 4 (SCA II) Academy certification.",
    };
  }

  if (specialty === "DEMENTIA_MEMORY" && !isScaIOrAbove) {
    return {
      eligible: false,
      requiredRankLabel: "SCA I or SCA II (Level 3+)",
      requiredTierLabel: "Level 3 (SCA I)",
      reason:
        "Dispatch Blocked: Dementia & memory-care shifts require an SCA I or SCA II certification badge.",
    };
  }

  if (tier === "TIER_4" && !isScaIOrAbove) {
    return {
      eligible: false,
      requiredRankLabel: "SCA I or SCA II",
      requiredTierLabel: "Level 3 / Level 4",
      reason:
        "Dispatch Blocked: Tier 4 (24/7 Live-In) shifts require SCA I or SCA II certification.",
    };
  }

  if (tier === "TIER_3" && !isScaIOrAbove) {
    return {
      eligible: false,
      requiredRankLabel: "SCA I or SCA II",
      requiredTierLabel: "Level 3 (SCA I)",
      reason:
        "Dispatch Blocked: Tier 3 (Memory & Extended Home Support) shifts require SCA I or SCA II certification.",
    };
  }

  if ((tier === "TIER_2" || tier === "TIER_5") && !isHcaOrAbove) {
    return {
      eligible: false,
      requiredRankLabel: "HCA, SCA I, or SCA II",
      requiredTierLabel: "Level 2 (HCA)",
      reason:
        "Dispatch Blocked: Tier 2 ADLs and Tier 5 Call-In Surge shifts require Level 2 (HCA) certification or higher.",
    };
  }

  return {
    eligible: true,
    requiredRankLabel: "Verified Eligible",
    requiredTierLabel: tier,
  };
}
