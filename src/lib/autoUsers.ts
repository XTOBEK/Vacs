import type {
  BankInfo,
  GuarantorRecord,
  NigerianKycRecord,
  SafeCheckInRecord,
} from "./vacsTypes";

export type { GuarantorRecord };

export const AUTO_USERS: Record<string, any> = {
  "princewill.iwuoha@gmail.com": {
    role: "ADMIN",
    fullName: "Princewill Iwuoha (Super Admin)",
    status: "active",
    verificationStatus: "VERIFIED",
    branchId: "global",
  },
  "coordinator@vacs.test": {
    role: "ADMIN",
    subRole: "STATE_COORDINATOR",
    fullName: "Nkechi Nwankwo (Imo State Coordinator)",
    status: "active",
    verificationStatus: "VERIFIED",
    branchId: "owerri",
    assignedState: "Imo State",
    assignedStates: ["Imo State"],
  },
  "hr@vacs.test": {
    role: "HR",
    userType: "STAFF",
    fullName: "Adaeze Nwosu (HR & Compliance Lead)",
    rank: "Human Resources Manager",
    status: "active",
    verificationStatus: "VERIFIED",
    branchId: "global",
  },
  "caregiver@vacs.test": {
    role: "CAREGIVER",
    fullName: "Amaka Okafor",
    rank: "Senior Care Assistant I (SCA I)",
    dispatchedBy: "VACS Central Dispatch: Owerri / RN Chidinma Eze",
    availabilityState: "Available / Between Visits",
    status: "active",
    shiftStatus: "IDLE",
    kitStatus: "VERIFIED",
    verificationStatus: "VERIFIED",
    guarantorStatus: "VERIFIED",
    idVerified: true,
    phone: "+234 803 555 0142",
    address: "14 Wetheral Road, Owerri",
    stateLga: "Imo State: Owerri Municipal",
    passportFileName: "amaka_okafor_passport.jpg",
    kycCompletionPct: 100,
    bankInfo: {
      bankName: "GTBank (Guaranty Trust Bank)",
      accountNumber: "0148293045",
      accountName: "Amaka Precious Okafor",
      verifiedStatus: "VERIFIED",
    } satisfies BankInfo,
    kyc: {
      nin: "48291038472",
      ninSlipName: "amaka_nin_slip.pdf",
      ninStatus: "VERIFIED",
      bvnMasked: "*******8912",
      bvnLast4: "8912",
      bvnStatus: "VERIFIED",
      oLevel: {
        body: "WAEC",
        year: "2019",
        examNumber: "4250918273",
        gradesSummary: "English (B3), Maths (C4), Biology (B2), Chemistry (C5)",
        certificateName: "waec_amaka_2019.pdf",
        status: "VERIFIED",
      },
      jamb: {
        regNumber: "202091847215CA",
        year: "2020",
        score: "248",
        slipName: "jamb_utme_2020.pdf",
        status: "VERIFIED",
      },
      reviewNotes: "All Nigerian identity, academic, and bank credentials verified by Owerri RN Supervision.",
    } satisfies NigerianKycRecord,
    safeCheckIn: {
      active: true,
      statusLabel: "Shift Concluded Safe",
      checkedInAt: "2026-12-02T08:15:00.000Z",
      locationNote: "Ikenegbu Layout, Owerri",
    } satisfies SafeCheckInRecord,
    guarantors: [
      {
        fullName: "Chief Emeka Okafor",
        phone: "+234 803 411 2290",
        occupation: "Civil Servant (Ministry of Works)",
        relationship: "Uncle / Family Head",
        address: "82 Okigwe Road, Owerri",
        idType: "NIN Slip / National ID",
        idVerified: true,
      },
      {
        fullName: "Mrs. Ngozi Nwosu",
        phone: "+234 806 782 1104",
        occupation: "Secondary School Principal",
        relationship: "Community Guarantor",
        address: "19 Ikenegbu Layout, Owerri",
        idType: "International Passport",
        idVerified: true,
      },
    ],
    compliance_strikes: 0,
    branchId: "owerri",
  },
  "caregiver2@vacs.test": {
    uid: "caregiver-b-chinedu",
    role: "CAREGIVER",
    fullName: "Chinedu Eze",
    rank: "Home Care Assistant (HCA)",
    dispatchedBy: "VACS Central Dispatch: Owerri / RN Chidinma Eze",
    availabilityState: "Available / Between Visits",
    status: "active",
    shiftStatus: "IDLE",
    kitStatus: "VERIFIED",
    verificationStatus: "VERIFIED",
    guarantorStatus: "VERIFIED",
    idVerified: true,
    phone: "+234 805 612 9941",
    address: "27 Douglas Road, Owerri",
    stateLga: "Imo State: Owerri Municipal",
    passportFileName: "chinedu_eze_passport.jpg",
    kycCompletionPct: 100,
    bankInfo: {
      bankName: "Access Bank",
      accountNumber: "0694128830",
      accountName: "Chinedu Victor Eze",
      verifiedStatus: "VERIFIED",
    } satisfies BankInfo,
    kyc: {
      nin: "71930482615",
      ninSlipName: "chinedu_nin_slip.pdf",
      ninStatus: "VERIFIED",
      bvnMasked: "*******4419",
      bvnLast4: "4419",
      bvnStatus: "VERIFIED",
      oLevel: {
        body: "NECO",
        year: "2020",
        examNumber: "8194021938",
        gradesSummary: "English (B2), Maths (C5), Biology (B3), Civic (B2)",
        certificateName: "neco_chinedu_2020.pdf",
        status: "VERIFIED",
      },
      jamb: {
        regNumber: "202188410294AB",
        year: "2021",
        score: "234",
        slipName: "jamb_utme_2021.pdf",
        status: "VERIFIED",
      },
      reviewNotes: "Verified Owerri relief caregiver, cleared for standard HCA home visits.",
    } satisfies NigerianKycRecord,
    safeCheckIn: {
      active: false,
      statusLabel: "En Route to Client",
      checkedInAt: "2026-12-02T14:40:00.000Z",
      locationNote: "Ikenegbu Layout, Owerri",
    } satisfies SafeCheckInRecord,
    guarantors: [
      {
        fullName: "Engr. Chukwuma Eze",
        phone: "+234 803 771 0912",
        occupation: "Structural Engineer",
        relationship: "Elder Brother",
        address: "11 Works Layout, Owerri",
        idType: "NIN Slip / National ID",
        idVerified: true,
      },
      {
        fullName: "Deaconess Grace Mbah",
        phone: "+234 809 331 5520",
        occupation: "Retired Nurse / Community Elder",
        relationship: "Community Guarantor",
        address: "42 Aladinma Housing Estate, Owerri",
        idType: "Permanent Voter's Card (PVC)",
        idVerified: true,
      },
    ],
    compliance_strikes: 0,
    branchId: "owerri",
  },
  "rn@vacs.test": {
    role: "RN",
    fullName: "RN Chidinma Eze",
    rank: "Registered Nurse Supervisor",
    dispatchedBy: "VACS Central Dispatch: Owerri",
    status: "active",
    licenseNumber: "RN-NMCN-2026-884",
    verificationStatus: "VERIFIED",
    branchId: "owerri",
    assignedState: "Imo State",
  },
  "client@vacs.test": {
    role: "CLIENT",
    subRole: "CARE_RECIPIENT",
    fullName: "Chief Olumide Adeyemi",
    status: "active",
    verificationStatus: "VERIFIED",
    branchId: "owerri",
    assignedState: "Imo State",
  },
  "family@vacs.test": {
    role: "CLIENT",
    subRole: "FAMILY_CARE_MANAGER",
    fullName: "Folake Adeyemi (Family)",
    status: "active",
    patientId: "VAC-CL-101",
    branchId: "owerri",
    assignedState: "Imo State",
  },
  "hm@vacs.test": {
    role: "HM",
    fullName: "VACS Head of Academy",
    status: "active",
    verificationStatus: "VERIFIED",
    branchId: "owerri",
  },
};

export const USERNAME_ALIASES: Record<string, string> = {
  "princewill.iwuoha": "princewill.iwuoha@gmail.com",
  "amaka.okafor": "caregiver@vacs.test",
  "caregiver": "caregiver@vacs.test",
  "chinedu.eze": "caregiver2@vacs.test",
  "caregiver2": "caregiver2@vacs.test",
  "rn.chidinma": "rn@vacs.test",
  "rn": "rn@vacs.test",
  "coordinator": "coordinator@vacs.test",
  "hr": "hr@vacs.test",
  "hr.manager": "hr@vacs.test",
  "adaeze.hr": "hr@vacs.test",
  "client": "client@vacs.test",
  "family": "family@vacs.test",
  "hm": "hm@vacs.test",
  "headmaster": "hm@vacs.test",
};

export function normalizeLoginIdentifier(raw: string): string {
  const clean = raw.toLowerCase().replace(/\s+/g, "");
  return USERNAME_ALIASES[clean] || clean;
}

export function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function formatCaregiverRank(rank?: string, tier?: string): string {
  const raw = (rank || tier || "").trim();
  if (!raw) return "Personal Care Assistant (PCA)";
  const upper = raw.toUpperCase().replace(/[\s-]+/g, "_");
  if (upper.includes("SCA_II") || upper === "SCA2" || upper.includes("SENIOR_CARE_ASSISTANT_II")) {
    return "Senior Care Assistant II (SCA II)";
  }
  if (upper.includes("SCA_I") || upper === "SCA1" || upper === "SCA" || upper.includes("SENIOR_CARE")) {
    return "Senior Care Assistant I (SCA I)";
  }
  if (upper === "HCA_II" || upper === "HCA2" || upper.includes("HOME_CARE_ASSISTANT_II")) {
    return "Home Care Assistant (HCA)";
  }
  if (
    upper === "HCA_I" ||
    upper === "HCA1" ||
    upper.includes("HOME_CARE_ASSISTANT_I") ||
    upper === "PCA" ||
    upper.includes("PERSONAL_CARE")
  ) {
    return "Personal Care Assistant (PCA)";
  }
  if (upper === "HCA" || upper.includes("HOME_CARE")) return "Home Care Assistant (HCA)";
  return raw;
}

export type DemoCaregiverPersonaKey = "CAREGIVER_A" | "CAREGIVER_B";

const DEMO_PERSONA_STORAGE_KEY = "vacs_demo_caregiver_persona";
const demoPersonaListeners = new Set<() => void>();

export const DEMO_CAREGIVER_IDS = {
  CAREGIVER_A: "caregiver-a-amaka",
  CAREGIVER_B: "caregiver-b-chinedu",
} as const;

export function getActiveDemoCaregiverPersona(): DemoCaregiverPersonaKey {
  try {
    const val = sessionStorage.getItem(DEMO_PERSONA_STORAGE_KEY);
    if (val === "CAREGIVER_B") return "CAREGIVER_B";
  } catch {
    // ignore
  }
  return "CAREGIVER_A";
}

export function setActiveDemoCaregiverPersona(persona: DemoCaregiverPersonaKey) {
  try {
    sessionStorage.setItem(DEMO_PERSONA_STORAGE_KEY, persona);
  } catch {
    // ignore
  }
  demoPersonaListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore
    }
  });
}

export function subscribeDemoCaregiverPersona(fn: () => void): () => void {
  demoPersonaListeners.add(fn);
  return () => {
    demoPersonaListeners.delete(fn);
  };
}

export function resolveDemoCaregiverProfile(
  baseUser: any,
  persona: DemoCaregiverPersonaKey
) {
  const isSuperAudit =
    baseUser?.isSuper === true ||
    baseUser?.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com";

  if (isSuperAudit) {
    if (persona === "CAREGIVER_B") {
      return {
        ...AUTO_USERS["caregiver2@vacs.test"],
        uid: DEMO_CAREGIVER_IDS.CAREGIVER_B,
        email: "caregiver2@vacs.test",
        isDemoPersona: true,
        demoPersonaKey: "CAREGIVER_B" as const,
        isSuper: true,
      };
    }
    const cgADefaults = AUTO_USERS["caregiver@vacs.test"];
    return {
      ...cgADefaults,
      uid: DEMO_CAREGIVER_IDS.CAREGIVER_A,
      email: "caregiver@vacs.test",
      isDemoPersona: true,
      demoPersonaKey: "CAREGIVER_A" as const,
      isSuper: true,
    };
  }

  const normEmail = (baseUser?.email || "").toLowerCase().trim();
  if (normEmail === "caregiver2@vacs.test") {
    return {
      ...AUTO_USERS["caregiver2@vacs.test"],
      ...baseUser,
      uid: DEMO_CAREGIVER_IDS.CAREGIVER_B,
      email: "caregiver2@vacs.test",
      isDemoPersona: false,
      demoPersonaKey: "CAREGIVER_B" as const,
      isSuper: false,
    };
  }

  if (normEmail === "caregiver@vacs.test") {
    const cgADefaults = AUTO_USERS["caregiver@vacs.test"];
    return {
      ...cgADefaults,
      ...baseUser,
      uid: DEMO_CAREGIVER_IDS.CAREGIVER_A,
      fullName:
        baseUser?.fullName &&
        baseUser.fullName !== "Standard Caregiver (Test)" &&
        baseUser.fullName !== "care giver"
          ? baseUser.fullName
          : cgADefaults.fullName,
      rank: baseUser?.rank || cgADefaults.rank,
      dispatchedBy: baseUser?.dispatchedBy || cgADefaults.dispatchedBy,
      email: "caregiver@vacs.test",
      isDemoPersona: false,
      demoPersonaKey: "CAREGIVER_A" as const,
      isSuper: false,
    };
  }

  return {
    ...baseUser,
    uid: baseUser?.uid || baseUser?.id,
    rank: baseUser?.rank || "Personal Care Assistant (PCA)",
    dispatchedBy:
      baseUser?.dispatchedBy ||
      `VACS Central Dispatch: ${(baseUser?.branchId || "Owerri").toUpperCase()}`,
    isDemoPersona: false,
    isSuper: false,
  };
}
