export type VerificationStatus = "PENDING" | "VERIFIED" | "REJECTED";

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

export const NIGERIAN_STATES_LGA = [
  "Imo State — Owerri Municipal",
  "Imo State — Owerri North",
  "Imo State — Owerri West",
  "Imo State — Orlu",
  "Imo State — Okigwe",
  "Lagos State — Ikeja",
  "Lagos State — Eti-Osa / Lekki",
  "Lagos State — Surulere",
  "Lagos State — Lagos Island",
  "FCT Abuja — Municipal (AMAC)",
  "FCT Abuja — Bwari",
  "Rivers State — Port Harcourt",
  "Rivers State — Obio/Akpor",
  "Enugu State — Enugu North",
  "Abia State — Umuahia North",
];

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
      "Visiting Angels Caregivers Solutions (VACS) provides strictly non-medical home care guided by warmth, honesty, and respect for family privacy. Caregivers never diagnose conditions, alter prescriptions, or accept private side payments outside VACS Dispatch. Always greet clients respectfully, protect personal household information, and report any family concern directly to your RN Supervisor.",
    passingScore: 66,
    isPublished: true,
    questions: [
      {
        q: "What is the primary scope of VACS home care visits?",
        options: [
          "Non-medical daily living support and companionship overseen by an RN Supervisor",
          "Prescribing medications and running hospital ward treatments",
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
          "Security Desk — Field Incident / Safety Report",
          "Academy Quiz Screen",
          "Bank Information Tab",
        ],
        correctAnswer: "Security Desk — Field Incident / Safety Report",
      },
      {
        q: "When Super Admin sends an Emergency Broadcast banner, what must staff do?",
        options: [
          "Read the instructions immediately and tap 'Acknowledge Alert'",
          "Close the browser without reading",
          "Ignore it until next week",
        ],
        correctAnswer: "Read the instructions immediately and tap 'Acknowledge Alert'",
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
    careLevel: "Essential Care (HCA)",
    tasks: [
      "Warm morning greeting & hydration check",
      "Personal hygiene & clean dressing assist",
      "Nutritious breakfast preparation",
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
