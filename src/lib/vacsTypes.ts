import { ALL_NIGERIAN_STATES_LGA } from "./nigeriaLocations";

export type VerificationStatus = "DRAFT" | "PENDING" | "VERIFIED" | "REJECTED";

export interface GuarantorRecord {
  fullName: string;
  phone: string;
  occupation?: string;
  relationship: string;
  address: string;
  idType?: string;
  idVerified: boolean;
}

export interface BankInfo {
  bankName: string;
  accountNumber: string;
  accountName: string;
  verifiedStatus?: VerificationStatus;
}

export interface NigerianKycRecord {
  nin: string;
  ninSlipName?: string;
  ninStatus: VerificationStatus;
  bvnMasked: string;
  bvnLast4?: string;
  bvnStatus: VerificationStatus;
  oLevel: {
    body: "WAEC" | "NECO" | "NABTEB" | string;
    year: string;
    examNumber: string;
    gradesSummary: string;
    certificateName?: string;
    status: VerificationStatus;
  };
  jamb: {
    regNumber: string;
    year: string;
    score: string;
    slipName?: string;
    status: VerificationStatus;
  };
  reviewNotes?: string;
}

export interface SafeCheckInRecord {
  active: boolean;
  statusLabel: "Safe on Visit" | "En Route to Client" | "Shift Concluded Safe" | string;
  checkedInAt: string;
  locationNote?: string;
}

export interface ActivityProofRecord {
  id: string;
  activityKey: string;
  shiftId: string;
  caregiverId: string;
  caregiverName: string;
  clientName: string;
  photoDataUrl: string;
  capturedAtIso: string;
  capturedAtWat: string;
  captureMethod: "LIVE_CAMERA";
  challengeNonce?: string;
  note?: string;
}

export interface ShiftBreakInterval {
  id: string;
  startedAtIso: string;
  startedAtWat: string;
  endedAtIso?: string;
  endedAtWat?: string;
  reason: string;
}

export interface ShiftEarlyReleaseOverride {
  approved: boolean;
  authorizedBy: string;
  authorizedByRole: "RN" | "SUPERADMIN" | "ADMIN";
  reason: string;
  authorizedAtIso: string;
  authorizedAtWat: string;
}

export interface ShiftOvertimeApproval {
  status: "NONE" | "PENDING_REVIEW" | "APPROVED" | "REJECTED";
  requestedMins: number;
  approvedMins?: number;
  requestReason?: string;
  reviewedBy?: string;
  reviewedAtWat?: string;
  reviewNote?: string;
}

export interface ShiftHandoverRecord {
  id: string;
  shiftId: string;
  caregiverId: string;
  outgoingCaregiverName: string;
  clientId?: string | null;
  clientName: string;
  summaryNotes: string;
  completedActivities: string[];
  pendingActivities: string[];
  latestWellnessSnapshot?: {
    temp?: number | null;
    hr?: number | null;
    glucose?: number | null;
    sys?: number | null;
    dia?: number | null;
    o2?: number | null;
    recordedAtWat?: string;
  };
  clientMood: "Good" | "Fair" | "Low";
  clientAppetite: "Good" | "Fair" | "Low";
  pendingItemsForNextShift: string;
  submittedAtIso: string;
  submittedAtWat: string;
  status: "SUBMITTED" | "ACKNOWLEDGED";
  acknowledgedBy?: string;
  acknowledgedByRole?: string;
  acknowledgedAtIso?: string;
  acknowledgedAtWat?: string;
  isDay7RotationHandover?: boolean;
  rotationDay?: number | null;
}

export type ActiveShiftLockStatus = "ACTIVE" | "HANDOVER_PENDING" | "COMPLETED";

export interface ActiveShiftLockRecord {
  clientId: string;
  clientName: string;
  activeStaffId: string;
  activeStaffName: string;
  activeStaffRank: string;
  shiftId: string;
  clockInTimeIso: string;
  clockInTimeWAT: string;
  signOutTimeIso?: string | null;
  signOutTimeWAT?: string | null;
  handoverSubmitted?: boolean;
  handoverId?: string | null;
  shiftStatus: ActiveShiftLockStatus;
  adminHold?: boolean;
  adminHoldReason?: string | null;
  forceReleasedBy?: string | null;
  forceReleaseReason?: string | null;
  updatedAtIso: string;
  updatedAtWat: string;
}

export interface ShiftLockAuditRecord {
  id: string;
  clientId: string;
  clientName: string;
  action:
    | "CLOCK_IN_LOCK_ACQUIRED"
    | "CLOCK_IN_BLOCKED_CONFLICT"
    | "SIGN_OUT_PENDING_HANDOVER"
    | "HANDOVER_LOCK_RELEASED"
    | "UNLOCK_REQUESTED"
    | "FORCE_RELEASE_OVERRIDE";
  actorId: string;
  actorName: string;
  actorRole: string;
  reason?: string;
  timestampIso: string;
  timestampWat: string;
}

export interface AcademyQuestion {
  q: string;
  options: string[];
  correctAnswer: string;
}

export interface AcademyModule {
  id: string;
  title: string;
  category: string;
  durationMins?: number;
  summary?: string;
  content: string;
  passingScore: number;
  isPublished: boolean;
  questions: AcademyQuestion[];
  updatedAt?: string;
}

export interface SopGuideline {
  id: string;
  title: string;
  category: string;
  steps: string[];
  isPublished: boolean;
  updatedAt?: string;
}

export interface RoutineTemplate {
  id: string;
  title: string;
  careLevel: string;
  tasks: string[];
  isPublished: boolean;
  updatedAt?: string;
}

export const NIGERIAN_BANKS = [
  "Access Bank",
  "GTBank (Guaranty Trust Bank)",
  "Zenith Bank",
  "UBA (United Bank for Africa)",
  "First Bank of Nigeria",
  "Fidelity Bank",
  "OPay Digital Bank",
  "Moniepoint MFB",
  "Kuda MFB",
  "Sterling Bank",
  "Stanbic IBTC Bank",
  "Union Bank of Nigeria",
  "Wema Bank",
  "Polaris Bank",
];

export const NIGERIAN_STATES_LGA = ALL_NIGERIAN_STATES_LGA;

export const GUARANTOR_ID_TYPES = [
  "NIN Slip / National ID",
  "International Passport",
  "Driver's License",
  "Permanent Voter's Card (PVC)",
];

export const DEFAULT_ACADEMY_COURSES: AcademyModule[] = [
  {
    id: "vacs-code-of-conduct",
    title: "VACS Code of Conduct",
    category: "Core Ethics & Respect",
    durationMins: 10,
    summary: "Dignity, household boundaries, confidentiality, and respectful Nigerian home care standards.",
    content:
      "Visiting Angels Caregivers Solutions (VACS) provides strictly non-medical home care guided by warmth, honesty, and respect for family privacy. Caregivers never give clinical advice, alter medication schedules, or accept private side payments outside VACS Dispatch. Always greet clients respectfully, protect household privacy, and escalate any acute medical need to the client's Personal Nurse or Preferred Hospital while notifying your RN Supervisor.",
    passingScore: 66,
    isPublished: true,
    questions: [
      {
        q: "What is the primary scope of VACS home care visits?",
        options: [
          "Non-medical daily living support and companionship overseen by an RN Supervisor",
          "Changing doctor orders or giving clinical injections",
          "Managing client bank accounts and property documents",
        ],
        correctAnswer: "Non-medical daily living support and companionship overseen by an RN Supervisor",
      },
      {
        q: "How should a caregiver handle private family details observed inside a client's home?",
        options: [
          "Keep all client and household details strictly confidential within VACS records",
          "Discuss them casually with neighbors in the compound",
          "Post shift photos on personal social media",
        ],
        correctAnswer: "Keep all client and household details strictly confidential within VACS records",
      },
      {
        q: "Who should you notify first if a family asks for a service outside your daily care plan?",
        options: [
          "Your VACS RN Supervisor / Central Dispatch",
          "Perform the unapproved task silently",
          "Ignore the family without explanation",
        ],
        correctAnswer: "Your VACS RN Supervisor / Central Dispatch",
      },
    ],
  },
  {
    id: "safe-client-transfers",
    title: "Safe Client Transfers & Mobility",
    category: "Mobility & Fall Prevention",
    durationMins: 12,
    summary: "Body mechanics, gait-belt posture, wheelchair transfers, and clutter-free walkways.",
    content:
      "Preventing falls protects both the client and the caregiver. Before assisting a client from bed or chair, lock wheelchair brakes, clear floor rugs or trailing cords, check footwear grip, and stand close using leg strength rather than twisting your lower back. Move calmly at the client's pace and stop immediately if the client feels dizzy.",
    passingScore: 66,
    isPublished: true,
    questions: [
      {
        q: "What must you check before helping a client move into a wheelchair?",
        options: [
          "Ensure both wheelchair brakes are firmly locked and footrests are moved aside",
          "Pull the client quickly by one arm to save time",
          "Leave loose rugs directly in front of the seat",
        ],
        correctAnswer: "Ensure both wheelchair brakes are firmly locked and footrests are moved aside",
      },
      {
        q: "Which lifting posture protects a caregiver's spine during mobility support?",
        options: [
          "Keep your back straight, bend your knees, and stay close to the client",
          "Bend forward at the waist with straight knees",
          "Twist your torso while bearing weight",
        ],
        correctAnswer: "Keep your back straight, bend your knees, and stay close to the client",
      },
      {
        q: "If a client reports sudden dizziness while standing for a walk, what should you do?",
        options: [
          "Help them sit safely right away and notify the RN Supervisor",
          "Encourage them to walk faster to clear their head",
          "Leave them standing while you fetch water",
        ],
        correctAnswer: "Help them sit safely right away and notify the RN Supervisor",
      },
    ],
  },
  {
    id: "non-medical-hygiene",
    title: "Non-Medical Hygiene & Infection Control",
    category: "Hygiene & Home Safety",
    durationMins: 12,
    summary: "Handwashing steps, safe bed-bath dignity, kitchen sanitation, and laundry handling.",
    content:
      "Clean routines keep home environments comfortable and safe. Wash hands thoroughly with soap and clean water before and after personal hygiene assistance, meal preparation, and laundry handling. Always keep client privacy draped warmly during bathing assistance, and use separate clean cloths for bathroom surfaces and kitchen counters.",
    passingScore: 66,
    isPublished: true,
    questions: [
      {
        q: "When should a caregiver wash hands during a home visit?",
        options: [
          "Before and after personal hygiene support, meal prep, and handling soiled laundry",
          "Only at the end of the entire week",
          "Only when hands look visibly dusty",
        ],
        correctAnswer: "Before and after personal hygiene support, meal prep, and handling soiled laundry",
      },
      {
        q: "How do you maintain dignity during morning bathing assistance?",
        options: [
          "Explain each step calmly, check water temperature, and keep uncovered areas draped warmly",
          "Rush through without speaking to the client",
          "Leave room doors wide open for ventilation",
        ],
        correctAnswer: "Explain each step calmly, check water temperature, and keep uncovered areas draped warmly",
      },
      {
        q: "Which practice keeps food preparation safe in a client's kitchen?",
        options: [
          "Use separate clean cloths for kitchen counters and store leftovers covered promptly",
          "Reuse bathroom cleaning sponges on kitchen surfaces",
          "Leave perishable cooked meals uncovered all day",
        ],
        correctAnswer: "Use separate clean cloths for kitchen counters and store leftovers covered promptly",
      },
    ],
  },
  {
    id: "wellness-reading-accuracy",
    title: "Wellness Reading Accuracy",
    category: "Wellness Monitoring",
    durationMins: 15,
    summary: "Proper resting posture and manual logging of Temp, Heart Rate, BP, Glucose, and SpO2.",
    content:
      "Consistent wellness readings help your RN Supervisor spot changes early. Have the client sit quietly for 5 minutes with feet flat before checking Blood Pressure or Heart Rate. Record exact numbers carefully in Care Log (Body Temp °C, Heart Rate bpm, Glucose mg/dL, BP Systolic/Diastolic mmHg, and SpO2 %), and never guess a reading.",
    passingScore: 66,
    isPublished: true,
    questions: [
      {
        q: "How long should a client rest quietly before taking a Blood Pressure reading?",
        options: [
          "About 5 minutes seated calmly with back supported and feet flat",
          "Immediately after climbing stairs",
          "While standing and carrying groceries",
        ],
        correctAnswer: "About 5 minutes seated calmly with back supported and feet flat",
      },
      {
        q: "What unit is used for Body Temperature in the VACS Care Log?",
        options: ["Degrees Celsius (°C)", "Kilograms (kg)", "Beats per minute (bpm)"],
        correctAnswer: "Degrees Celsius (°C)",
      },
      {
        q: "What happens when you save an out-of-range wellness reading in VACS Care Log?",
        options: [
          "It timestamps the log and automatically alerts your RN Supervisor for review",
          "It deletes the reading automatically",
          "It changes the client's medication schedule without approval",
        ],
        correctAnswer: "It timestamps the log and automatically alerts your RN Supervisor for review",
      },
    ],
  },
  {
    id: "emergency-escalation",
    title: "Emergency Escalation",
    category: "Safety & Escalation",
    durationMins: 10,
    summary: "Recognizing urgent warning signs, safe check-in protocols, and fast escalation.",
    content:
      "Never try to handle sudden falls, breathing trouble, chest discomfort, or household hazards alone. Stay calm with the client, keep them safe and still, contact Nigeria emergency services or family emergency contacts if urgent, and log a Field Incident in the Security Desk while alerting your RN Supervisor right away.",
    passingScore: 66,
    isPublished: true,
    questions: [
      {
        q: "If a client falls at home, what is your immediate first step?",
        options: [
          "Stay calm, do not force them up if hurt, keep them comfortable, and alert RN Supervisor & family",
          "Lift them immediately before checking for pain",
          "Wait until tomorrow's shift to mention it",
        ],
        correctAnswer: "Stay calm, do not force them up if hurt, keep them comfortable, and alert RN Supervisor & family",
      },
      {
        q: "Where in the VACS app do you file an unsafe home hazard or dispatch issue?",
        options: [
          "Security Desk: Field Incident / Safety Report",
          "Academy Quiz Screen",
          "Bank Information Tab",
        ],
        correctAnswer: "Security Desk: Field Incident / Safety Report",
      },
      {
        q: "When an urgent Client or Caregiver Emergency Notification appears in Security Desk, what must supervisors do?",
        options: [
          "Review the alert immediately, tap 'Acknowledge', and coordinate Personal Nurse or hospital escalation",
          "Close the browser without reading",
          "Ignore it until next week",
        ],
        correctAnswer: "Review the alert immediately, tap 'Acknowledge', and coordinate Personal Nurse or hospital escalation",
      },
    ],
  },
];

export const DEFAULT_SOPS: SopGuideline[] = [
  {
    id: "sop-morning-arrival",
    title: "Morning Visit Arrival & Safe Check-In SOP",
    category: "Visit Operations",
    steps: [
      "Arrive 10 minutes before scheduled window and tap Clock In on Overview.",
      "Confirm Safe Check-In inside Security Desk upon entering the client home.",
      "Review today's Daily Care Activities and greeting preferences with family.",
    ],
    isPublished: true,
  },
  {
    id: "sop-noon-handover",
    title: "12:00 PM Daily Activity Counter Reset & Shift Handover SOP",
    category: "Care Documentation",
    steps: [
      "Tap each of the 8 core activities immediately after completing it with the client.",
      "At 12:00 PM local time, counters archive to Care Log and reset automatically to 0.",
      "For mid-shift handovers, use 'Reset Now (Shift Handover)' with confirmation.",
    ],
    isPublished: true,
  },
  {
    id: "sop-kyc-compliance",
    title: "Nigerian Caregiver KYC & Guarantor Verification SOP",
    category: "Compliance Gate",
    steps: [
      "Submit accurate 11-digit NIN, BVN, WAEC/NECO/NABTEB, JAMB, Bank NUBAN, and 2 Guarantors.",
      "Caregivers with PENDING or REJECTED credentials remain flagged on the Compliance Gate.",
      "Only RN Supervisors or Super Admins can switch KYC records to VERIFIED.",
    ],
    isPublished: true,
  },
];

export const DEFAULT_ROUTINE_TEMPLATES: RoutineTemplate[] = [
  {
    id: "tpl-essential-morning",
    title: "Essential Morning Home Support",
    careLevel: "Essential Care (PCA / HCA)",
    tasks: [
      "Warm morning greeting & hydration check",
      "Personal hygiene & clean dressing assist",
      "Reheating & tray service of approved breakfast meals",
      "Morning medication reminder (non-administering)",
      "Light bedroom tidying & fresh bedding",
    ],
    isPublished: true,
  },
  {
    id: "tpl-senior-mobility",
    title: "Senior Mobility & Wellness Routine",
    careLevel: "Senior Care (SCA)",
    tasks: [
      "Resting wellness check (Temp, BP, HR, SpO2)",
      "Guided indoor or courtyard walk with gait safety",
      "Lunch prep & appetite observation",
      "Mind Jog conversation, memory games, or scripture reading",
      "Laundry sorting & walkway clutter check",
    ],
    isPublished: true,
  },
];

export function maskBvn(raw?: string): string {
  const digits = (raw || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length <= 4) return digits;
  return `${"*".repeat(digits.length - 4)}${digits.slice(-4)}`;
}

export function computeKycCompletion(profile: any): {
  pct: number;
  completedCount: number;
  totalCount: number;
  blockers: string[];
} {
  const hasPersonal = Boolean(
    (profile?.fullName || profile?.full_name) &&
      profile?.phone &&
      profile?.address &&
      profile?.stateLga
  );
  const hasBank = Boolean(
    profile?.bankInfo?.bankName &&
      /^\d{10}$/.test(String(profile?.bankInfo?.accountNumber || "").trim()) &&
      profile?.bankInfo?.accountName
  );
  const hasNin = Boolean(
    /^\d{11}$/.test(String(profile?.kyc?.nin || "").trim())
  );
  const hasBvn = Boolean(
    profile?.kyc?.bvnMasked && String(profile?.kyc?.bvnMasked).length >= 7
  );
  const hasOLevel = Boolean(
    profile?.kyc?.oLevel?.body &&
      profile?.kyc?.oLevel?.examNumber &&
      profile?.kyc?.oLevel?.gradesSummary
  );
  const hasJamb = Boolean(
    profile?.kyc?.jamb?.regNumber && profile?.kyc?.jamb?.score
  );
  const guarantorsList = Array.isArray(profile?.guarantors) ? profile.guarantors : [];
  const hasGuarantors = guarantorsList.length >= 2 && Boolean(guarantorsList[0]?.fullName && guarantorsList[1]?.fullName);

  const checks = [hasPersonal, hasBank, hasNin, hasBvn, hasOLevel, hasJamb, hasGuarantors];
  const completedCount = checks.filter(Boolean).length;
  const totalCount = checks.length;
  const pct = Math.round((completedCount / totalCount) * 100);

  const blockers: string[] = [];
  if ((profile?.kyc?.ninStatus || "PENDING") !== "VERIFIED") blockers.push("NIN");
  if ((profile?.kyc?.bvnStatus || "PENDING") !== "VERIFIED") blockers.push("BVN");
  if ((profile?.kyc?.oLevel?.status || "PENDING") !== "VERIFIED") blockers.push("O'Level");
  if ((profile?.kyc?.jamb?.status || "PENDING") !== "VERIFIED") blockers.push("JAMB");
  if ((profile?.guarantorStatus || "PENDING") !== "VERIFIED") blockers.push("Guarantors");

  return { pct, completedCount, totalCount, blockers };
}

// ============================================================================
// 2026 NIGERIA SERVICE TIERS, RANKS, TIER 5 EPISODIC LIVE-IN & RATE CARD
// ============================================================================

export type CaregiverRankCode = "PCA" | "HCA" | "SCA_I" | "SCA_II";
export type ServiceTierId = "TIER_1" | "TIER_2" | "TIER_3" | "TIER_4" | "TIER_5";
export type ServiceTierState = "Scheduled Routine" | "Standby" | "Active Call-In Respite";
export type DerivedShiftType =
  | "Morning Shift"
  | "Daytime Shift"
  | "Graveyard Shift"
  | "24-Hour Live-In";
export type PreActivationStatus =
  | "PENDING_PRE_ACTIVATION"
  | "READY_FOR_STANDBY"
  | "ACTIVE_SURGE";
export type SubsistenceOption = "HOUSEHOLD_MEALS" | "FEEDING_ALLOWANCE";
export type Tier5BlockOption =
  | "STANDBY_ONLY"
  | "SURGE_3_DAY"
  | "SURGE_7_DAY"
  | "SURGE_14_DAY";

export type BillingCategory =
  | "STANDBY_RETAINER"
  | "ACTIVE_CARE_CRISIS"
  | "FEEDING_AND_ERRAND_ALLOWANCE"
  | "ACTIVE_DEPLOYMENT_BALANCE"
  | "MONTHLY_CARE_PLAN";

export type DebtRecoveryStage =
  | "NONE"
  | "INFORMAL_7_DAY"
  | "FORMAL_DEMAND"
  | "LEGAL_IMO_STATE";

export interface InvoiceLineItem {
  itemNo: number;
  description: string;
  detail?: string;
  quantityLabel: string;
  unitRateNgn: number;
  amountNgn: number;
  optionalNotice?: string;
}

export interface PreActivationChecklistState {
  addressAndLandmarksConfirmed: boolean;
  soloMoveInDateConfirmed: boolean;
  preferredHospitalConfirmed: boolean;
  personalNurseAndDieticianConfirmed: boolean;
  spareKeyOrPasscodeHandedOver: boolean;
  initialStandbyRetainerPaid: boolean;
}

export const PRE_ACTIVATION_CHECKLIST_ITEMS: {
  key: keyof PreActivationChecklistState;
  label: string;
  helper: string;
}[] = [
  {
    key: "addressAndLandmarksConfirmed",
    label: "Confirmed residential address & landmarks",
    helper: "Verified residential location and gate directions for dispatch",
  },
  {
    key: "soloMoveInDateConfirmed",
    label: "Confirmed solo living / care start date",
    helper: "Start or move-in date recorded on client file",
  },
  {
    key: "preferredHospitalConfirmed",
    label: "Preferred hospital / clinic on file",
    helper: "Emergency transfer hospital name & phone documented",
  },
  {
    key: "personalNurseAndDieticianConfirmed",
    label: "Personal Nurse & Dietician contacts documented",
    helper: "Hospital-run nurse and meal-plan dietician numbers saved",
  },
  {
    key: "spareKeyOrPasscodeHandedOver",
    label: "Spare key / door passcode handover completed",
    helper: "Home entry key or passcode lodged with VACS or emergency NOK",
  },
  {
    key: "initialStandbyRetainerPaid",
    label: "Initial standby / advance invoice paid",
    helper: "Zero-debt prepaid settlement cleared before standby activation",
  },
];

export const BILLING_CATEGORY_META: Record<
  BillingCategory,
  {
    label: string;
    dueTiming: string;
    enforcementRule: string;
  }
> = {
  STANDBY_RETAINER: {
    label: "Standby Retainer",
    dueTiming: "Monthly in advance (1st of month or prior to activation)",
    enforcementRule: "Profile activation held until receipt",
  },
  ACTIVE_CARE_CRISIS: {
    label: "Active Call-In Respite",
    dueTiming: "Upfront or upon deployment confirmation (3-day minimum)",
    enforcementRule: "Deployment on hold until cleared",
  },
  FEEDING_AND_ERRAND_ALLOWANCE: {
    label: "Daily Feeding & Errand Allowance",
    dueTiming: "Funded in advance or immediately upon log presentation",
    enforcementRule: "Errand service paused until replenished",
  },
  ACTIVE_DEPLOYMENT_BALANCE: {
    label: "Active Deployment Balances",
    dueTiming: "Due within 24 hours of invoice issuance",
    enforcementRule: "Automatic transition to Grace Period",
  },
  MONTHLY_CARE_PLAN: {
    label: "Monthly Home Care Plan",
    dueTiming: "Monthly 100% in advance (1st of month or prior to start)",
    enforcementRule: "Caregiver roster held until cleared",
  },
};

export interface CaregiverRankDefinition {
  code: CaregiverRankCode;
  shortLabel: string;
  label: string;
  multiplier: number;
  tier5SurgeEligible: boolean;
  summary: string;
}

export interface ServiceTierFeatureItem {
  text: string;
  included: boolean;
}

export interface ServiceTierDefinition {
  id: ServiceTierId;
  code: string;
  name: string;
  shortName: string;
  tagline: string;
  scheduleLabel: string;
  dailyHoursLabel?: string;
  monthlyHoursLabel?: string;
  badgeHeader?: string;
  cardSummary?: string;
  antiOverlapNote?: string;
  minRank: CaregiverRankCode;
  baseMonthlyNgn: number;
  caregiverMonthlyPayNgn?: number;
  rnOversightAllocationNgn?: number;
  grossProfitNgn?: number;
  grossMarginPct?: number;
  popular?: boolean;
  isEpisodic?: boolean;
  highlights: string[];
  featureStack?: ServiceTierFeatureItem[];
}

export interface RateCardConfig {
  currency: "NGN";
  symbol: "₦";
  updatedAt: string;
  updatedBy?: string;
  benchmarks?: {
    federalMinWageNgn: number;
    imoStatePublicBenchmarkNgn: number;
    liveInMarketMinNgn: number;
    liveInMarketMaxNgn: number;
    targetGrossMarginMinPct: number;
    targetGrossMarginMaxPct: number;
  };
  rankMultipliers: Record<CaregiverRankCode, number>;
  tiers: Record<
    ServiceTierId,
    {
      id: ServiceTierId;
      name: string;
      shortName: string;
      baseMonthlyNgn: number;
      caregiverMonthlyPayNgn?: number;
      rnOversightAllocationNgn?: number;
      scheduleLabel: string;
      minRank: CaregiverRankCode;
      popular?: boolean;
    }
  >;
  tier5: {
    standbyRetainerMonthlyNgn: number;
    standbyCaregiverPayoutNgn: number;
    standbyVacsReserveNgn: number;
    surgeDailyClientNgn: number;
    surgeDailyCaregiverPayoutNgn: number;
    surgeDailyVacsMarginNgn: number;
    minCallOutDays: number;
    minCallOutClientNgn: number;
    minCallOutCaregiverPayoutNgn: number;
    minCallOutVacsMarginNgn: number;
    weeklyBlockDays: number;
    weeklyBlockClientNgn: number;
    weeklyBlockCaregiverPayoutNgn: number;
    weeklyBlockVacsMarginNgn: number;
    fullEpisodeDays: number;
    fullEpisodeClientNgn: number;
    fullEpisodeCaregiverPayoutNgn: number;
    fullEpisodeVacsMarginNgn: number;
    emergencyDeploymentWindow: string;
    rotationCycleDays: number;
  };
  subsistence: {
    dailyFeedingAllowanceNgn: number;
    weeklyFeedingAllowanceNgn?: number;
    requiresPrivateRestingSpace: boolean;
  };
  billingPolicy: {
    advanceSettlementPct: number;
    activeBalanceDueHours: number;
    maxGraceCalendarDays: number;
    overdueSuspensionHours: number;
    monthlyLateSurchargePct: number;
    informalResolutionDays: number;
    jurisdiction: string;
    guarantorEnforcementActive: boolean;
  };
}

export const CAREGIVER_RANKS: CaregiverRankDefinition[] = [
  {
    code: "PCA",
    shortLabel: "PCA",
    label: "Personal Care Assistant (PCA)",
    multiplier: 1.0,
    tier5SurgeEligible: false,
    summary: "Foundation VACS Academy rank for companionship, light housekeeping, errands, approved meal tray service, and daily check-ins.",
  },
  {
    code: "HCA",
    shortLabel: "HCA",
    label: "Home Care Assistant (HCA)",
    multiplier: 1.15,
    tier5SurgeEligible: true,
    summary: "Intermediate VACS Academy rank certified for bathing/grooming, safe mobility transfers, wellness logs, and Tier 5 Call-In respite.",
  },
  {
    code: "SCA_I",
    shortLabel: "SCA I",
    label: "Senior Care Assistant I (SCA I)",
    multiplier: 1.3,
    tier5SurgeEligible: true,
    summary: "Advanced VACS Academy rank experienced in extended 12-hour shifts, memory-routine support, and 24-hour live-in rotation.",
  },
  {
    code: "SCA_II",
    shortLabel: "SCA II",
    label: "Senior Care Assistant II (SCA II)",
    multiplier: 1.45,
    tier5SurgeEligible: true,
    summary: "Mastery VACS Academy rank for continuous 24/7 non-medical home care, live-in lead rotation, peer coaching, and family liaison.",
  },
];

export const DEFAULT_RATE_CARD: RateCardConfig = {
  currency: "NGN",
  symbol: "₦",
  updatedAt: "2026-11-29T00:00:00.000Z",
  updatedBy: "VACS Super Admin",
  benchmarks: {
    federalMinWageNgn: 70000,
    imoStatePublicBenchmarkNgn: 104000,
    liveInMarketMinNgn: 120000,
    liveInMarketMaxNgn: 250000,
    targetGrossMarginMinPct: 30.0,
    targetGrossMarginMaxPct: 38.1,
  },
  rankMultipliers: {
    PCA: 1.0,
    HCA: 1.15,
    SCA_I: 1.3,
    SCA_II: 1.45,
  },
  tiers: {
    TIER_1: {
      id: "TIER_1",
      name: "Tier 1: Companionship & Errands (Live-Out)",
      shortName: "Gentle Companionship",
      baseMonthlyNgn: 100000,
      caregiverMonthlyPayNgn: 65000,
      rnOversightAllocationNgn: 5000,
      scheduleLabel: "Live-Out Daily Companionship & Errands (~6 hrs/day)",
      minRank: "PCA",
      popular: false,
    },
    TIER_2: {
      id: "TIER_2",
      name: "Tier 2: Assisted Daily Living & Mobility (Live-Out)",
      shortName: "Assisted Daily Living",
      baseMonthlyNgn: 140000,
      caregiverMonthlyPayNgn: 90000,
      rnOversightAllocationNgn: 8000,
      scheduleLabel: "8-Hour Daytime Live-Out Support",
      minRank: "HCA",
      popular: true,
    },
    TIER_3: {
      id: "TIER_3",
      name: "Tier 3: Intensive Non-Medical Care (Daily/Extended)",
      shortName: "Intensive Care & Support",
      baseMonthlyNgn: 185000,
      caregiverMonthlyPayNgn: 120000,
      rnOversightAllocationNgn: 10000,
      scheduleLabel: "12-Hour Extended Shift (Primary + Relief Pool)",
      minRank: "SCA_I",
      popular: false,
    },
    TIER_4: {
      id: "TIER_4",
      name: "Tier 4: Continuous 24/7 Live-In Support (Monthly)",
      shortName: "Complete Live-In Care",
      baseMonthlyNgn: 240000,
      caregiverMonthlyPayNgn: 155000,
      rnOversightAllocationNgn: 12000,
      scheduleLabel: "Full Monthly 24-Hour Live-In Care (7-Day Rotation)",
      minRank: "SCA_I",
      popular: false,
    },
    TIER_5: {
      id: "TIER_5",
      name: "Tier 5: Call-In Standby & Urgent Home Respite",
      shortName: "On-Call Home Standby & Respite",
      baseMonthlyNgn: 25000,
      caregiverMonthlyPayNgn: 0,
      rnOversightAllocationNgn: 0,
      scheduleLabel: "Monthly Standby Retainer + 2 to 4 Hr Rapid 24-Hr Live-In Care",
      minRank: "HCA",
      popular: false,
    },
  },
  tier5: {
    standbyRetainerMonthlyNgn: 25000,
    standbyCaregiverPayoutNgn: 0,
    standbyVacsReserveNgn: 25000,
    surgeDailyClientNgn: 10500,
    surgeDailyCaregiverPayoutNgn: 6500,
    surgeDailyVacsMarginNgn: 4000,
    minCallOutDays: 3,
    minCallOutClientNgn: 31500,
    minCallOutCaregiverPayoutNgn: 19500,
    minCallOutVacsMarginNgn: 12000,
    weeklyBlockDays: 7,
    weeklyBlockClientNgn: 70000,
    weeklyBlockCaregiverPayoutNgn: 45500,
    weeklyBlockVacsMarginNgn: 24500,
    fullEpisodeDays: 14,
    fullEpisodeClientNgn: 140000,
    fullEpisodeCaregiverPayoutNgn: 91000,
    fullEpisodeVacsMarginNgn: 49000,
    emergencyDeploymentWindow: "2 to 4 hours",
    rotationCycleDays: 7,
  },
  subsistence: {
    dailyFeedingAllowanceNgn: 2500,
    weeklyFeedingAllowanceNgn: 17500,
    requiresPrivateRestingSpace: true,
  },
  billingPolicy: {
    advanceSettlementPct: 100,
    activeBalanceDueHours: 24,
    maxGraceCalendarDays: 3,
    overdueSuspensionHours: 24,
    monthlyLateSurchargePct: 5,
    informalResolutionDays: 7,
    jurisdiction: "Courts of Imo State, Nigeria",
    guarantorEnforcementActive: true,
  },
};

export const SERVICE_TIERS: ServiceTierDefinition[] = [
  {
    id: "TIER_1",
    code: "Gentle Care",
    name: "Gentle Companionship",
    shortName: "Gentle Companionship",
    tagline: "Warm companionship, light household support, and daily check-ins for ~6 hours a day.",
    cardSummary: "Warm companionship, light home help, and friendly daily check-ins.",
    badgeHeader: "Companionship · ~6 Hrs Daily",
    scheduleLabel: "6 hrs / day (Live-Out, 5–6 days/wk; ~120–156 hrs/mo)",
    dailyHoursLabel: "6 hrs / day",
    monthlyHoursLabel: "~120–156 hrs / mo",
    antiOverlapNote: "Entry baseline (~6 hrs); capped at ₦100k so Assisted Daily Living starts clearly higher with no overlap.",
    minRank: "PCA",
    baseMonthlyNgn: 100000,
    caregiverMonthlyPayNgn: 65000,
    rnOversightAllocationNgn: 5000,
    grossProfitNgn: 30000,
    grossMarginPct: 30.0,
    highlights: [
      "~6-hour daily live-out care window (PCA)",
      "Warm companionship, conversation & Mind Jog games",
      "Meal reheating, hydration reminders & light housekeeping",
      "Daily care log & Registered Nurse quality review",
    ],
    featureStack: [
      { text: "~6-hour daily live-out care window (PCA)", included: true },
      { text: "Warm companionship, conversation & Mind Jog games", included: true },
      { text: "Meal reheating, hydration reminders & light housekeeping", included: true },
      { text: "Daily care log & Registered Nurse quality review", included: true },
    ],
  },
  {
    id: "TIER_2",
    code: "Assisted Living",
    name: "Assisted Daily Living",
    shortName: "Assisted Daily Living",
    tagline: "Longer daytime support (~8 hours) adding personal hygiene, guided physical exercise, and wellness tracking.",
    cardSummary: "Longer daytime care adding personal hygiene, safe transfers, and wellness checks.",
    badgeHeader: "Assisted Living · ~8 Hrs Daily",
    scheduleLabel: "8 hrs / day (Live-Out daytime; ~176–208 hrs/mo + guided daily movement)",
    dailyHoursLabel: "8 hrs / day",
    monthlyHoursLabel: "~176–208 hrs / mo",
    antiOverlapNote: "Includes all Gentle Companionship care and adds hygiene, guided physical routines & wellness logging.",
    minRank: "HCA",
    baseMonthlyNgn: 140000,
    caregiverMonthlyPayNgn: 90000,
    rnOversightAllocationNgn: 8000,
    grossProfitNgn: 42000,
    grossMarginPct: 30.0,
    popular: true,
    highlights: [
      "~8-hour daytime live-out support window (HCA)",
      "Personal hygiene, bathing, grooming & dressing support",
      "Guided daily physical exercise & safe indoor transfers",
      "Daily wellness checks (Temp, BP, HR, SpO2) with RN review",
    ],
    featureStack: [
      { text: "~8-hour daytime live-out support window (HCA)", included: true },
      { text: "Warm companionship, conversation & Mind Jog games", included: true },
      { text: "Meal preparation, reheating, hydration & light housekeeping", included: true },
      { text: "Personal hygiene, bathing, grooming & dressing support", included: true },
      { text: "Guided daily physical exercise & safe indoor transfers", included: true },
      { text: "Daily wellness checks (Temp, BP, HR, SpO2) with RN review", included: true },
    ],
  },
  {
    id: "TIER_3",
    code: "Intensive Care",
    name: "Intensive Care & Support",
    shortName: "Intensive Care & Support",
    tagline: "Extended ~12-hour coverage adding accompanied outside errands, clinic trips, and dedicated relief continuity.",
    cardSummary: "Extended 12-hour intensive support with accompanied outings and backup relief.",
    badgeHeader: "Intensive Care · ~12 Hrs Daily",
    scheduleLabel: "12 hrs / day (Extended shift; ~264–312 hrs/mo + outside errands/work)",
    dailyHoursLabel: "12 hrs / day",
    monthlyHoursLabel: "~264–312 hrs / mo",
    antiOverlapNote: "Includes all Assisted Daily Living care and adds accompanied outside support & primary + relief continuity.",
    minRank: "SCA_I",
    baseMonthlyNgn: 185000,
    caregiverMonthlyPayNgn: 120000,
    rnOversightAllocationNgn: 10000,
    grossProfitNgn: 55000,
    grossMarginPct: 29.7,
    highlights: [
      "~12-hour extended day or night support coverage (SCA I+)",
      "Accompanied outside errands, clinic visits & work support",
      "Dedicated primary caregiver continuity with scheduled relief",
      "Digital shift handover & Registered Nurse log sign-off",
    ],
    featureStack: [
      { text: "~12-hour extended day or night support coverage (SCA I+)", included: true },
      { text: "Warm companionship, conversation & Mind Jog games", included: true },
      { text: "Fresh meal prep, reheating, hydration & home upkeep", included: true },
      { text: "Full personal hygiene, bathing, grooming & dressing care", included: true },
      { text: "Guided daily physical exercise & safe mobility transfers", included: true },
      { text: "Continuous wellness checks (Temp, BP, HR, SpO2) & RN review", included: true },
      { text: "Accompanied outside errands, clinic visits & work support", included: true },
      { text: "Dedicated primary caregiver continuity with scheduled relief", included: true },
    ],
  },
  {
    id: "TIER_4",
    code: "Complete Live-In",
    name: "Complete Live-In Care",
    shortName: "Complete Live-In Care",
    tagline: "Round-the-clock 24-hour live-in care with frequent mobility routines, Day-7 rotation, and priority family escalation.",
    cardSummary: "Round-the-clock 24/7 live-in care with 7-day caregiver rotation and full oversight.",
    badgeHeader: "24/7 Live-In · 7-Day Rotation",
    scheduleLabel: "24 hrs / day (Live-In monthly; 7-day rotation + frequent mobility/exercise)",
    dailyHoursLabel: "24 hrs / day",
    monthlyHoursLabel: "Live-In · 7-Day Rotation",
    antiOverlapNote: "Includes all Intensive Care support plus full 24-hour live-in presence, 7-day rotation & priority escalation.",
    minRank: "SCA_I",
    baseMonthlyNgn: 240000,
    caregiverMonthlyPayNgn: 155000,
    rnOversightAllocationNgn: 12000,
    grossProfitNgn: 73000,
    grossMarginPct: 30.4,
    highlights: [
      "24-hour continuous live-in care in familiar home comfort",
      "Structured 7-day caregiver rotation with zero burnout gaps",
      "Frequent daily assisted mobility & exercise sessions",
      "Priority escalation to family, Personal Nurse & hospital",
    ],
    featureStack: [
      { text: "24-hour continuous live-in care in familiar home comfort", included: true },
      { text: "Warm round-the-clock companionship & Mind Jog engagement", included: true },
      { text: "Daily approved meal prep, reheating, hydration & home care", included: true },
      { text: "Complete personal hygiene, bathing, grooming & dressing help", included: true },
      { text: "Frequent guided physical exercise & safe indoor mobility", included: true },
      { text: "Day-and-night wellness tracking with priority RN review", included: true },
      { text: "Accompanied outside errands, family outings & clinic trips", included: true },
      { text: "Structured 7-day caregiver rotation with zero burnout gaps", included: true },
      { text: "Verified digital shift handovers between rotating caregivers", included: true },
      { text: "Priority escalation to family, Personal Nurse & hospital", included: true },
    ],
  },
  {
    id: "TIER_5",
    code: "On-Call Standby",
    name: "On-Call Home Standby & Respite",
    shortName: "On-Call Home Standby & Respite",
    tagline: "Built for solo-living adults who stay independent normally but want rapid 24-hour non-medical respite or daily living backup.",
    cardSummary: "On-call standby readiness with 2 to 4 hour rapid live-in backup at clear daily or block rates.",
    badgeHeader: "Rapid Standby · 2–4 Hr Dispatch",
    scheduleLabel: "₦25,000/mo Standby + 2 to 4 Hr Rapid Dispatch",
    dailyHoursLabel: "On-Call + 24 Hr Surge",
    monthlyHoursLabel: "Standby + 3 / 7 / 14 Day Blocks",
    minRank: "HCA",
    baseMonthlyNgn: 25000,
    caregiverMonthlyPayNgn: 0,
    rnOversightAllocationNgn: 0,
    isEpisodic: true,
    highlights: [
      "Low monthly Standby Retainer keeps file & key protocol active",
      "2 to 4 hour live-in non-medical respite dispatch upon call-in",
      "Qualified HCA, SCA I, or SCA II with 7-day rotation rule",
      "Pre-agreed escalation to Personal Nurse, Dietician & Preferred Hospital",
    ],
  },
];

export interface DerivedShiftInfo {
  tierId: ServiceTierId;
  tierLabel: string;
  tierShortLabel: string;
  tierState: ServiceTierState;
  derivedShiftType: DerivedShiftType;
  windowLabelWat: string;
  startTime: string;
  endTime: string;
  defaultStartTime24: string;
  defaultEndTime24: string;
  scheduledDurationMins: number;
  handoverRequired: boolean;
  rotationCycleDays?: number;
}

export const MAX_SHIFT_DURATION_HOURS = 12;
export const MAX_SHIFT_DURATION_MINS = 720;

export function deriveShiftFromTier(
  tierIdRaw?: string | null,
  variant?: "MORNING" | "AFTERNOON" | "DAY" | "GRAVEYARD" | "STANDBY" | "SURGE" | string
): DerivedShiftInfo {
  const norm = String(tierIdRaw || "TIER_2").toUpperCase();
  const mode = String(variant || "").toUpperCase();

  if (norm === "TIER_1") {
    const isAfternoon = mode === "AFTERNOON" || mode === "DAYTIME";
    return {
      tierId: "TIER_1",
      tierLabel: "Gentle Companionship",
      tierShortLabel: "Gentle Companionship (6 Hrs)",
      tierState: "Scheduled Routine",
      derivedShiftType: isAfternoon ? "Daytime Shift" : "Morning Shift",
      windowLabelWat: isAfternoon ? "12:00 PM - 06:00 PM WAT" : "08:00 AM - 02:00 PM WAT",
      startTime: isAfternoon ? "12:00" : "08:00",
      endTime: isAfternoon ? "18:00" : "14:00",
      defaultStartTime24: isAfternoon ? "12:00" : "08:00",
      defaultEndTime24: isAfternoon ? "18:00" : "14:00",
      scheduledDurationMins: 360,
      handoverRequired: false,
    };
  }

  if (norm === "TIER_3") {
    const isGraveyard = mode === "GRAVEYARD" || mode === "NIGHT";
    return {
      tierId: "TIER_3",
      tierLabel: "Intensive Care & Support",
      tierShortLabel: "Intensive Care & Support",
      tierState: "Scheduled Routine",
      derivedShiftType: isGraveyard ? "Graveyard Shift" : "Daytime Shift",
      windowLabelWat: isGraveyard ? "08:00 PM - 08:00 AM WAT" : "08:00 AM - 08:00 PM WAT",
      startTime: isGraveyard ? "20:00" : "08:00",
      endTime: isGraveyard ? "08:00" : "20:00",
      defaultStartTime24: isGraveyard ? "20:00" : "08:00",
      defaultEndTime24: isGraveyard ? "08:00" : "20:00",
      scheduledDurationMins: 720,
      handoverRequired: true,
    };
  }

  if (norm === "TIER_4") {
    const isNightRelief = mode === "GRAVEYARD" || mode === "NIGHT" || mode === "RELIEF";
    return {
      tierId: "TIER_4",
      tierLabel: "Complete Live-In Care",
      tierShortLabel: "Complete Live-In Care (12h Paired Shift)",
      tierState: "Scheduled Routine",
      derivedShiftType: isNightRelief ? "Graveyard Shift" : "24-Hour Live-In",
      windowLabelWat: isNightRelief
        ? "08:00 PM - 08:00 AM WAT (12-Hr Relief Shift)"
        : "08:00 AM - 08:00 PM WAT (12-Hr Max Primary Shift · Paired Relief)",
      startTime: isNightRelief ? "20:00" : "08:00",
      endTime: isNightRelief ? "08:00" : "20:00",
      defaultStartTime24: isNightRelief ? "20:00" : "08:00",
      defaultEndTime24: isNightRelief ? "08:00" : "20:00",
      scheduledDurationMins: 720,
      handoverRequired: true,
      rotationCycleDays: 7,
    };
  }

  if (norm === "TIER_5") {
    const isStandby = mode === "STANDBY" || mode === "STANDBY_ONLY";
    const isNightRelief = mode === "GRAVEYARD" || mode === "NIGHT";
    return {
      tierId: "TIER_5",
      tierLabel: "On-Call Home Standby & Respite",
      tierShortLabel: "On-Call Home Standby & Respite",
      tierState: isStandby ? "Standby" : "Active Call-In Respite",
      derivedShiftType: isNightRelief ? "Graveyard Shift" : "24-Hour Live-In",
      windowLabelWat: isStandby
        ? "Standby Readiness (Max 12-Hr Active Block Upon Dispatch)"
        : isNightRelief
        ? "08:00 PM - 08:00 AM WAT (12-Hr Max Respite Block)"
        : "08:00 AM - 08:00 PM WAT (12-Hr Max Respite Block)",
      startTime: isNightRelief ? "20:00" : "08:00",
      endTime: isNightRelief ? "08:00" : "20:00",
      defaultStartTime24: isNightRelief ? "20:00" : "08:00",
      defaultEndTime24: isNightRelief ? "08:00" : "20:00",
      scheduledDurationMins: 720,
      handoverRequired: true,
      rotationCycleDays: 7,
    };
  }

  return {
    tierId: "TIER_2",
    tierLabel: "Assisted Daily Living",
    tierShortLabel: "Assisted Daily Living",
    tierState: "Scheduled Routine",
    derivedShiftType: "Daytime Shift",
    windowLabelWat: "08:00 AM - 04:00 PM WAT",
    startTime: "08:00",
    endTime: "16:00",
    defaultStartTime24: "08:00",
    defaultEndTime24: "16:00",
    scheduledDurationMins: 480,
    handoverRequired: true,
  };
}

export function formatNaira(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `₦${safe.toLocaleString("en-NG")}`;
}

export function getRankDefinition(rankCode?: string): CaregiverRankDefinition {
  const norm = String(rankCode || "").toUpperCase().replace(/[\s-]+/g, "_");
  if (norm.includes("SCA_II") || norm === "SCA2" || norm.includes("SENIOR_CARE_ASSISTANT_II")) {
    return CAREGIVER_RANKS[3];
  }
  if (norm.includes("SCA_I") || norm === "SCA1" || norm.includes("SCA") || norm.includes("SENIOR_CARE")) {
    return CAREGIVER_RANKS[2];
  }
  if (norm.includes("HCA_II") || norm === "HCA2" || norm.includes("HOME_CARE_ASSISTANT_II")) {
    return CAREGIVER_RANKS[1];
  }
  if (
    norm.includes("HCA_I") ||
    norm === "HCA1" ||
    norm.includes("HOME_CARE_ASSISTANT_I") ||
    norm.includes("PCA") ||
    norm.includes("PERSONAL_CARE")
  ) {
    return CAREGIVER_RANKS[0];
  }
  if (norm.includes("HCA") || norm.includes("HOME_CARE")) {
    return CAREGIVER_RANKS[1];
  }
  return CAREGIVER_RANKS[0];
}

export function normalizeRateCardConfig(raw?: Partial<RateCardConfig> | null): RateCardConfig {
  const src: any = raw && typeof raw === "object" ? raw : {};
  const srcMult = src.rankMultipliers || {};
  const normalizedMultipliers: Record<CaregiverRankCode, number> = {
    PCA: Number(srcMult.PCA ?? srcMult.HCA_I ?? DEFAULT_RATE_CARD.rankMultipliers.PCA),
    HCA: Number(srcMult.HCA ?? srcMult.HCA_II ?? DEFAULT_RATE_CARD.rankMultipliers.HCA),
    SCA_I: Number(srcMult.SCA_I ?? DEFAULT_RATE_CARD.rankMultipliers.SCA_I),
    SCA_II: Number(srcMult.SCA_II ?? DEFAULT_RATE_CARD.rankMultipliers.SCA_II),
  };
  const srcTiers: any = src.tiers || {};
  const normalizedTiers = { ...DEFAULT_RATE_CARD.tiers };
  (["TIER_1", "TIER_2", "TIER_3", "TIER_4", "TIER_5"] as ServiceTierId[]).forEach((tid) => {
    const incoming = srcTiers[tid];
    if (incoming && typeof incoming === "object") {
      normalizedTiers[tid] = {
        ...DEFAULT_RATE_CARD.tiers[tid],
        ...incoming,
        minRank: getRankDefinition(incoming.minRank || DEFAULT_RATE_CARD.tiers[tid].minRank).code,
      };
    }
  });
  return {
    ...DEFAULT_RATE_CARD,
    ...src,
    rankMultipliers: normalizedMultipliers,
    tiers: normalizedTiers,
    tier5: { ...DEFAULT_RATE_CARD.tier5, ...(src.tier5 || {}) },
    subsistence: { ...DEFAULT_RATE_CARD.subsistence, ...(src.subsistence || {}) },
    billingPolicy: { ...DEFAULT_RATE_CARD.billingPolicy, ...(src.billingPolicy || {}) },
  };
}

export function isRankEligibleForTier5Surge(rankCode?: string): boolean {
  return getRankDefinition(rankCode).tier5SurgeEligible;
}

export function calcTier5EpisodeQuote(
  blockOption: Tier5BlockOption,
  subsistenceOption: SubsistenceOption,
  rateCard: RateCardConfig = DEFAULT_RATE_CARD
) {
  const t5 = rateCard.tier5 || DEFAULT_RATE_CARD.tier5;
  const sub = rateCard.subsistence || DEFAULT_RATE_CARD.subsistence;

  let days = 0;
  let careClientNgn = t5.standbyRetainerMonthlyNgn;
  let caregiverPayoutNgn = t5.standbyCaregiverPayoutNgn;
  let vacsMarginNgn = t5.standbyVacsReserveNgn;
  let label = "Monthly Standby Retainer Only";

  if (blockOption === "SURGE_3_DAY") {
    days = t5.minCallOutDays || 3;
    careClientNgn = t5.minCallOutClientNgn;
    caregiverPayoutNgn = t5.minCallOutCaregiverPayoutNgn;
    vacsMarginNgn = t5.minCallOutVacsMarginNgn;
    label = "3-Day Minimum Surge Call-Out";
  } else if (blockOption === "SURGE_7_DAY") {
    days = t5.weeklyBlockDays || 7;
    careClientNgn = t5.weeklyBlockClientNgn;
    caregiverPayoutNgn = t5.weeklyBlockCaregiverPayoutNgn;
    vacsMarginNgn = t5.weeklyBlockVacsMarginNgn;
    label = "7-Day Weekly Live-In Block";
  } else if (blockOption === "SURGE_14_DAY") {
    days = t5.fullEpisodeDays || 14;
    careClientNgn = t5.fullEpisodeClientNgn;
    caregiverPayoutNgn = t5.fullEpisodeCaregiverPayoutNgn;
    vacsMarginNgn = t5.fullEpisodeVacsMarginNgn;
    label = "14-Day Full Episode (2 × 7-Day Rotations)";
  }

  const feedingAllowanceNgn =
    days > 0 && subsistenceOption === "FEEDING_ALLOWANCE"
      ? days * (sub.dailyFeedingAllowanceNgn || 2500)
      : 0;

  const totalClientNgn = careClientNgn + feedingAllowanceNgn;
  const marginPct =
    careClientNgn > 0 ? Number(((vacsMarginNgn / careClientNgn) * 100).toFixed(1)) : 0;

  return {
    label,
    days,
    standbyRetainerMonthlyNgn: t5.standbyRetainerMonthlyNgn,
    careClientNgn,
    feedingAllowanceNgn,
    totalClientNgn,
    caregiverPayoutNgn,
    rnOversightAllocationNgn: 0,
    caregiverTotalWithFeedingNgn: caregiverPayoutNgn + feedingAllowanceNgn,
    vacsMarginNgn,
    marginPct,
    effectiveDailyNgn: days > 0 ? Math.round(careClientNgn / days) : t5.standbyRetainerMonthlyNgn,
  };
}

export function calcCareQuote(params: {
  tierId: ServiceTierId;
  rankCode: CaregiverRankCode;
  tier5Block?: Tier5BlockOption;
  subsistenceOption?: SubsistenceOption;
  rateCard?: RateCardConfig;
}) {
  const rateCard = normalizeRateCardConfig(params.rateCard);
  const tierId = params.tierId || "TIER_2";
  const subsistence = params.subsistenceOption || "HOUSEHOLD_MEALS";
  const normalizedRankCode = getRankDefinition(params.rankCode).code;

  if (tierId === "TIER_5") {
    const t5 = calcTier5EpisodeQuote(
      params.tier5Block || "STANDBY_ONLY",
      subsistence,
      rateCard
    );
    const effectiveRank: CaregiverRankCode = isRankEligibleForTier5Surge(normalizedRankCode)
      ? normalizedRankCode
      : "HCA";
    return {
      tierId,
      rankCode: effectiveRank,
      rankMultiplier: rateCard.rankMultipliers[effectiveRank] ?? 1.15,
      baseClientNgn: t5.careClientNgn,
      feedingAllowanceNgn: t5.feedingAllowanceNgn,
      totalClientNgn: t5.totalClientNgn,
      standbyRetainerNgn: t5.standbyRetainerMonthlyNgn,
      days: t5.days,
      caregiverPayoutNgn: t5.caregiverPayoutNgn,
      rnOversightAllocationNgn: 0,
      vacsMarginNgn: t5.vacsMarginNgn,
      marginPct: t5.marginPct,
      periodLabel:
        t5.days > 0
          ? `${t5.days}-day active live-in surge`
          : "per month (standby readiness)",
    };
  }

  const tierCfg = rateCard.tiers[tierId] || rateCard.tiers.TIER_2;
  const defaultTierCfg = DEFAULT_RATE_CARD.tiers[tierId] || DEFAULT_RATE_CARD.tiers.TIER_2;
  const minRankMult = rateCard.rankMultipliers[tierCfg.minRank] ?? 1.0;
  const selectedRankMult = rateCard.rankMultipliers[normalizedRankCode] ?? minRankMult;
  const relativeScale =
    normalizedRankCode === tierCfg.minRank || minRankMult <= 0
      ? 1.0
      : Math.max(0.85, selectedRankMult / minRankMult);

  const baseClientNgn = Math.round(tierCfg.baseMonthlyNgn * relativeScale);
  const baseCgPay =
    tierCfg.caregiverMonthlyPayNgn ?? defaultTierCfg.caregiverMonthlyPayNgn ?? Math.round(tierCfg.baseMonthlyNgn * 0.65);
  const baseRnAlloc =
    tierCfg.rnOversightAllocationNgn ?? defaultTierCfg.rnOversightAllocationNgn ?? 0;

  const caregiverPayoutNgn = Math.round(baseCgPay * relativeScale);
  const rnOversightAllocationNgn = Math.round(baseRnAlloc);
  const vacsMarginNgn = Math.max(0, baseClientNgn - caregiverPayoutNgn - rnOversightAllocationNgn);
  const marginPct =
    baseClientNgn > 0 ? Number(((vacsMarginNgn / baseClientNgn) * 100).toFixed(1)) : 0;

  const feedingAllowanceNgn =
    tierId === "TIER_4" && subsistence === "FEEDING_ALLOWANCE"
      ? 30 * (rateCard.subsistence?.dailyFeedingAllowanceNgn || 2500)
      : 0;
  const totalClientNgn = baseClientNgn + feedingAllowanceNgn;

  return {
    tierId,
    rankCode: normalizedRankCode,
    rankMultiplier: selectedRankMult,
    baseClientNgn,
    feedingAllowanceNgn,
    totalClientNgn,
    standbyRetainerNgn: 0,
    days: 30,
    caregiverPayoutNgn,
    rnOversightAllocationNgn,
    vacsMarginNgn,
    marginPct,
    periodLabel: "per month",
  };
}

export const STANDARD_MONTHLY_WORK_HOURS = 160;

export type StaffCompensationRoleCode =
  | "PCA"
  | "HCA"
  | "SCA_I"
  | "SCA_II"
  | "COORDINATOR"
  | "HM"
  | "RN";

export interface StaffRoleCompensationEntry {
  roleCode: StaffCompensationRoleCode;
  careerApplyParam: string;
  tierReference: string;
  title: string;
  shortTitle: string;
  badge: string;
  desc: string;
  monthlyBaseNgn: number;
  hourlyExactNgn: number;
  hourlyDisplayNgn: number;
  monthlyPayLabel: string;
  hourlyPayLabel: string;
  isCaregiverRank: boolean;
}

export function getStaffCompensationSchedule(
  rateCard: RateCardConfig = DEFAULT_RATE_CARD
): StaffRoleCompensationEntry[] {
  const norm = normalizeRateCardConfig(rateCard);
  const pcaMonthly = Math.round(norm.tiers.TIER_1.caregiverMonthlyPayNgn ?? 65000);
  const hcaMonthly = Math.round(norm.tiers.TIER_2.caregiverMonthlyPayNgn ?? 90000);
  const sca1Monthly = Math.round(norm.tiers.TIER_3.caregiverMonthlyPayNgn ?? 120000);
  const sca2Monthly = Math.round(norm.tiers.TIER_4.caregiverMonthlyPayNgn ?? 155000);
  const coordMonthly = 150000;
  const hmMonthly = 175000;
  const rnMonthly = 180000;

  const toRow = (
    item: Omit<
      StaffRoleCompensationEntry,
      "hourlyExactNgn" | "hourlyDisplayNgn" | "monthlyPayLabel" | "hourlyPayLabel"
    >
  ): StaffRoleCompensationEntry => {
    const exact = Number((item.monthlyBaseNgn / STANDARD_MONTHLY_WORK_HOURS).toFixed(2));
    const rounded = Math.round(exact);
    return {
      ...item,
      hourlyExactNgn: exact,
      hourlyDisplayNgn: rounded,
      monthlyPayLabel: `${formatNaira(item.monthlyBaseNgn)} / mo`,
      hourlyPayLabel: `≈ ${formatNaira(rounded)} / hr`,
    };
  };

  return [
    toRow({
      roleCode: "PCA",
      careerApplyParam: "PCA",
      tierReference: "Tier 1 · HCA I Foundation",
      title: "Personal Care Assistant (PCA / HCA I)",
      shortTitle: "PCA / HCA I (Foundation)",
      badge: "Foundation Rank · Tier 1",
      desc: "Help older adults with companionship, light housekeeping, errands, approved meal reheating, and daily check-ins.",
      monthlyBaseNgn: pcaMonthly,
      isCaregiverRank: true,
    }),
    toRow({
      roleCode: "HCA",
      careerApplyParam: "HCA",
      tierReference: "Tier 2 · HCA II Intermediate",
      title: "Home Care Assistant (HCA II)",
      shortTitle: "HCA II (Intermediate)",
      badge: "Intermediate · Call-In Eligible",
      desc: "Assist with bathing, grooming, safe mobility transfers, wellness logs, and Tier 5 live-in respite visits.",
      monthlyBaseNgn: hcaMonthly,
      isCaregiverRank: true,
    }),
    toRow({
      roleCode: "SCA_I",
      careerApplyParam: "SCA_I",
      tierReference: "Tier 3 · SCA I Advanced",
      title: "Senior Care Assistant I (SCA I)",
      shortTitle: "SCA I (Advanced)",
      badge: "Advanced · Live-In Care",
      desc: "Provide 12-hour extended shifts, memory-routine companionship, and 7-day rotated 24-hour live-in home care.",
      monthlyBaseNgn: sca1Monthly,
      isCaregiverRank: true,
    }),
    toRow({
      roleCode: "SCA_II",
      careerApplyParam: "SCA_II",
      tierReference: "Tier 4 · SCA II Mastery Lead",
      title: "Senior Care Assistant II (SCA II)",
      shortTitle: "SCA II (Mastery Lead)",
      badge: "Mastery · Lead Caregiver",
      desc: "Lead continuous 24-hour non-medical home care, daily routines, peer coaching, family updates, and handovers.",
      monthlyBaseNgn: sca2Monthly,
      isCaregiverRank: true,
    }),
    toRow({
      roleCode: "COORDINATOR",
      careerApplyParam: "COORDINATOR",
      tierReference: "Operations · Hub Lead",
      title: "Branch Coordinator",
      shortTitle: "Branch Coordinator",
      badge: "Hub Operations",
      desc: "Schedule caregiver visits, manage shift logistics, and support families across Owerri, Lagos, and Abuja.",
      monthlyBaseNgn: coordMonthly,
      isCaregiverRank: false,
    }),
    toRow({
      roleCode: "HM",
      careerApplyParam: "HM",
      tierReference: "VACS Training Academy",
      title: "Academy Head Master (HM)",
      shortTitle: "Academy Head Master (HM)",
      badge: "VACS Training School Lead",
      desc: "Oversee VACS Training Academy classes, student pacing, shift attendance, exam windows, and course grading.",
      monthlyBaseNgn: hmMonthly,
      isCaregiverRank: false,
    }),
    toRow({
      roleCode: "RN",
      careerApplyParam: "RN",
      tierReference: "Oversight · Quality Lead",
      title: "Registered Nurse Supervisor (RN)",
      shortTitle: "RN Supervisor",
      badge: "Care Quality & Coaching",
      desc: "Oversee non-medical care standards, mentor caregivers through VACS Academy, and review safety escalations.",
      monthlyBaseNgn: rnMonthly,
      isCaregiverRank: false,
    }),
  ];
}

export interface StaffShiftEarningsResult {
  roleCode: StaffCompensationRoleCode;
  roleLabel: string;
  monthlyBaseNgn: number;
  hourlyExactNgn: number;
  hourlyDisplayNgn: number;
  isCrisisSurge: boolean;
  isLiveInStay: boolean;
  effectiveDays: number;
  hoursWorked: number;
  baseEarningsNgn: number;
  feedingAllowanceNgn: number;
  totalCaregiverPayoutNgn: number;
  primaryShareNgn: number;
  reliefShareNgn: number;
  requiresDay7Rotation: boolean;
  rotationNotice: string | null;
}

export function calcStaffShiftEarnings(params: {
  roleCode: StaffCompensationRoleCode;
  mode: "MONTHLY_STANDARD" | "HOURLY_SHIFT" | "TIER_5_SURGE";
  hoursWorked?: number;
  activeDays?: number;
  liveInStay?: boolean;
  subsistenceOption?: SubsistenceOption;
  primarySharePct?: number;
  rateCard?: RateCardConfig;
}): StaffShiftEarningsResult {
  const norm = normalizeRateCardConfig(params.rateCard);
  const schedule = getStaffCompensationSchedule(norm);
  const entry = schedule.find((r) => r.roleCode === params.roleCode) || schedule[0];
  const dailyFeeding = norm.subsistence?.dailyFeedingAllowanceNgn ?? 2500;
  const rotationDays = norm.tier5?.rotationCycleDays ?? 7;

  const isCrisisSurge = params.mode === "TIER_5_SURGE";
  const isLiveInStay = isCrisisSurge || Boolean(params.liveInStay);

  const rawDays = Math.max(1, Math.round(params.activeDays || 1));
  const minCallOutDays = norm.tier5?.minCallOutDays ?? 3;
  const effectiveDays = isCrisisSurge ? Math.max(minCallOutDays, rawDays) : rawDays;
  const hoursWorked =
    params.mode === "HOURLY_SHIFT"
      ? Math.max(1, Number(params.hoursWorked || STANDARD_MONTHLY_WORK_HOURS))
      : STANDARD_MONTHLY_WORK_HOURS;

  let baseEarningsNgn = entry.monthlyBaseNgn;
  if (isCrisisSurge) {
    baseEarningsNgn =
      effectiveDays * (norm.tier5?.surgeDailyCaregiverPayoutNgn ?? 6500);
  } else if (params.mode === "HOURLY_SHIFT") {
    baseEarningsNgn = Math.round(entry.hourlyExactNgn * hoursWorked);
  }

  const feedingDays = isLiveInStay ? (isCrisisSurge ? effectiveDays : Math.max(1, rawDays)) : 0;
  const feedingAllowanceNgn =
    feedingDays > 0 && params.subsistenceOption === "FEEDING_ALLOWANCE"
      ? feedingDays * dailyFeeding
      : 0;

  const requiresDay7Rotation = isLiveInStay && effectiveDays > rotationDays;
  const defaultPrimaryPct = requiresDay7Rotation ? 50 : 100;
  const clampedPrimaryPct = Math.max(
    0,
    Math.min(100, Number(params.primarySharePct ?? defaultPrimaryPct))
  );
  const primaryShareNgn = Math.round((baseEarningsNgn * clampedPrimaryPct) / 100);
  const reliefShareNgn = Math.max(0, baseEarningsNgn - primaryShareNgn);

  const rotationNotice = requiresDay7Rotation
    ? `Mandatory Day-${rotationDays} Rotation Active: ${effectiveDays}-day stay must rotate between Primary (${clampedPrimaryPct}%) and Relief (${100 - clampedPrimaryPct}%) caregivers.`
    : null;

  return {
    roleCode: entry.roleCode,
    roleLabel: entry.shortTitle,
    monthlyBaseNgn: entry.monthlyBaseNgn,
    hourlyExactNgn: entry.hourlyExactNgn,
    hourlyDisplayNgn: entry.hourlyDisplayNgn,
    isCrisisSurge,
    isLiveInStay,
    effectiveDays,
    hoursWorked,
    baseEarningsNgn,
    feedingAllowanceNgn,
    totalCaregiverPayoutNgn: baseEarningsNgn + feedingAllowanceNgn,
    primaryShareNgn,
    reliefShareNgn,
    requiresDay7Rotation,
    rotationNotice,
  };
}

export function isPreActivationChecklistComplete(
  checklist?: Partial<PreActivationChecklistState> | null
): boolean {
  if (!checklist) return false;
  return PRE_ACTIVATION_CHECKLIST_ITEMS.every((item) => Boolean(checklist[item.key]));
}

// ============================================================================
// HR ELIGIBILITY GATE & FATIGUE GUARD CONSTANTS (V2)
// ============================================================================

export const MIN_SHIFT_REST_GAP_HOURS = 8;

export interface HrEligibilityResult {
  eligible: boolean;
  fixedClientEligible: boolean;
  kycVerified: boolean;
  guarantorsVerified: boolean;
  cleanAttendance: boolean;
  activeStatus: boolean;
  blockers: string[];
  rankCode: CaregiverRankCode;
  rankShortLabel: string;
  rankMultiplier: number;
}

export function evaluateStaffHrEligibility(user: any): HrEligibilityResult {
  const rankDef = getRankDefinition(user?.requestedRank || user?.rank || user?.tier || "PCA");
  const verificationStatus = String(user?.verificationStatus || "PENDING").toUpperCase();
  const guarantorStatus = String(user?.guarantorStatus || "PENDING").toUpperCase();
  const statusLower = String(user?.status || "active").toLowerCase();
  const strikes = Number(user?.compliance_strikes || 0);

  const kycVerified =
    verificationStatus === "VERIFIED" ||
    Boolean(
      user?.idVerified &&
        user?.kyc?.ninStatus === "VERIFIED" &&
        user?.kyc?.bvnStatus === "VERIFIED"
    );

  const guarantorsVerified =
    guarantorStatus === "VERIFIED" ||
    user?.guarantorVerified === true ||
    (Array.isArray(user?.guarantors) &&
      user.guarantors.length >= 2 &&
      user.guarantors.every((g: any) => Boolean(g?.idVerified)));

  const cleanAttendance = strikes === 0 && !user?.attendanceHold;
  const activeStatus =
    statusLower !== "suspended" &&
    statusLower !== "permanently_terminated" &&
    statusLower !== "locked_pending_review" &&
    statusLower !== "pending_review";

  const fixedClientOverride = user?.hrFixedClientEligible;

  const blockers: string[] = [];
  if (!kycVerified) blockers.push("KYC not verified");
  if (!guarantorsVerified) blockers.push("2 guarantors not verified");
  if (!cleanAttendance) blockers.push(`${strikes} compliance / attendance flag(s)`);
  if (!activeStatus) blockers.push(`Account status: ${user?.status || "Restricted"}`);
  if (fixedClientOverride === false) blockers.push("Restricted by HR from fixed-client continuity");

  const eligible =
    kycVerified &&
    guarantorsVerified &&
    cleanAttendance &&
    activeStatus &&
    fixedClientOverride !== false;

  return {
    eligible,
    fixedClientEligible: eligible,
    kycVerified,
    guarantorsVerified,
    cleanAttendance,
    activeStatus,
    blockers,
    rankCode: rankDef.code,
    rankShortLabel: rankDef.shortLabel,
    rankMultiplier: rankDef.multiplier,
  };
}

export type ServiceReportStatus =
  | "SUBMITTED"
  | "COORDINATOR_REVIEWED"
  | "RETURNED_FOR_CORRECTION"
  | "RN_APPROVED"
  | "REJECTED";

export interface CareObservationRecord {
  id: string;
  beneficiaryId: string;
  beneficiaryName: string;
  caregiverId?: string;
  caregiverName?: string;
  state: string;
  branchId: string;
  category:
    | "DAILY_WELLBEING"
    | "MOBILITY_SAFETY"
    | "NUTRITION_HYDRATION"
    | "HOME_ENVIRONMENT"
    | "CAREGIVER_TECHNIQUE"
    | "ESCALATION_FOLLOWUP"
    | "CARE_QUALITY"
    | "COMFORT_SUPPORT"
    | "MOBILITY_ASSIST"
    | "HYDRATION_MEALS"
    | "CAREGIVER_CONDUCT"
    | "CARE_PLAN_UPDATE"
    | "FAMILY_COMMUNICATION"
    | "SAFETY_CONCERN";
  severity: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  observationNote: string;
  correctiveAction?: string;
  correctiveStatus: "OPEN" | "IN_PROGRESS" | "COMPLETED";
  carePlanUpdateRecommended?: boolean;
  recordedByUid: string;
  recordedByName: string;
  createdAtIso: string;
  updatedAtIso?: string;
}

export interface StateOperationalReportRecord {
  id: string;
  state: string;
  branchId: string;
  reportPeriodType: "WEEKLY" | "MONTHLY";
  periodLabel: string;
  coordinatorUid: string;
  coordinatorName: string;
  totalClients: number;
  activeBeneficiaries: number;
  scheduledVisits: number;
  completedVisits: number;
  missedVisits: number;
  verifiedServiceHours: number;
  openIncidents: number;
  summary: string;
  highlights?: string;
  escalationsToSuperAdmin?: string;
  status: "SUBMITTED" | "ACKNOWLEDGED";
  acknowledgedBy?: string;
  createdAtIso: string;
}



