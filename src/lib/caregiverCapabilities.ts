import {
  CaregiverRankCode,
  getRankDefinition,
  SERVICE_TIERS,
  ServiceTierId,
} from "./vacsTypes";

export type ManualVitalsBlockReason = "RANK_PCA" | "CLIENT_TIER_1" | null;

export interface CaregiverCapabilities {
  rankCode: CaregiverRankCode;
  rankLabel: string;
  shortLabel: string;
  tierLevel: 1 | 2 | 3 | 4;
  tierName: string;
  eligiblePlanSummary: string;
  canRecordManualVitals: boolean;
  rankAllowsManualVitals: boolean;
  canSupportPersonalHygiene: boolean;
  canAccompanyOutsideErrands: boolean;
  canLeadLiveInRotation: boolean;
  isClinicalOversight: boolean;
  effectiveClientTier: ServiceTierId | null;
  effectiveClientTierLabel: string | null;
  isDownTieredToPca: boolean;
  manualVitalsBlockReason: ManualVitalsBlockReason;
  unlockedFunctions: string[];
  nextLevelUnlocks: string[];
  nextRankLabel: string | null;
}

export function normalizeClientServiceTier(rawTier?: string | null): ServiceTierId | null {
  const clean = String(rawTier || "")
    .trim()
    .toUpperCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
  if (!clean) return null;

  if (
    clean === "TIER 1" ||
    clean === "1" ||
    clean === "PCA" ||
    clean.includes("GENTLE") ||
    clean.includes("COMPANION")
  ) {
    return "TIER_1";
  }
  if (
    clean === "TIER 2" ||
    clean === "2" ||
    clean === "HCA" ||
    clean.includes("ASSISTED DAILY") ||
    clean === "ASSISTED LIVING"
  ) {
    return "TIER_2";
  }
  if (
    clean === "TIER 3" ||
    clean === "3" ||
    clean === "SCA I" ||
    clean === "SCA 1" ||
    clean.includes("INTENSIVE")
  ) {
    return "TIER_3";
  }
  if (
    clean === "TIER 4" ||
    clean === "4" ||
    clean === "SCA II" ||
    clean === "SCA 2" ||
    clean.includes("COMPLETE LIVE") ||
    clean === "LIVE IN"
  ) {
    return "TIER_4";
  }
  if (
    clean === "TIER 5" ||
    clean === "5" ||
    clean.includes("STANDBY") ||
    clean.includes("RESPITE") ||
    clean.includes("ON CALL")
  ) {
    return "TIER_5";
  }
  return null;
}

export function resolveAssignmentClientTier(
  activeShift?: any,
  assignedClient?: any
): ServiceTierId | null {
  const candidates = [
    activeShift?.serviceTier,
    activeShift?.tier,
    assignedClient?.serviceTier,
    assignedClient?.tier,
    activeShift?.tierLabel,
    assignedClient?.planName,
    assignedClient?.tierLabel,
  ];
  for (const raw of candidates) {
    const normalized = normalizeClientServiceTier(raw);
    if (normalized) return normalized;
  }
  return null;
}

export function getCaregiverCapabilities(user: any): CaregiverCapabilities {
  const role = String(user?.role || "").toUpperCase();
  const isClinicalOversight =
    role === "RN" || role === "ADMIN" || role === "SUPERADMIN" || user?.isSuper === true;

  const rankDef = getRankDefinition(
    user?.rank || user?.certifiedRank || user?.currentRank || user?.tier || "PCA"
  );

  if (isClinicalOversight) {
    return {
      rankCode: "SCA_II",
      rankLabel: role === "RN" ? "Registered Nurse Supervisor" : "Supervising Coordinator",
      shortLabel: role === "RN" ? "RN" : "ADMIN",
      tierLevel: 4,
      tierName: "Full Clinical & Operational Oversight",
      eligiblePlanSummary: "All Care Plans (Tiers 1–5 Oversight)",
      canRecordManualVitals: true,
      rankAllowsManualVitals: true,
      canSupportPersonalHygiene: true,
      canAccompanyOutsideErrands: true,
      canLeadLiveInRotation: true,
      isClinicalOversight: true,
      effectiveClientTier: null,
      effectiveClientTierLabel: null,
      isDownTieredToPca: false,
      manualVitalsBlockReason: null,
      unlockedFunctions: [
        "Audit daily caregiver logs and out-of-range wellness readings",
        "Review and sign off 12-hour and 24-hour live-in shift handovers",
        "Approve caregiver rank promotions and care assessments",
      ],
      nextLevelUnlocks: [],
      nextRankLabel: null,
    };
  }

  switch (rankDef.code) {
    case "HCA":
      return {
        rankCode: "HCA",
        rankLabel: rankDef.label,
        shortLabel: "HCA",
        tierLevel: 2,
        tierName: "Tier 2 · Assisted Daily Living & Standby",
        eligiblePlanSummary: "Gentle Companionship (Tier 1), Assisted Daily Living (Tier 2), and On-Call Standby (Tier 5)",
        canRecordManualVitals: true,
        rankAllowsManualVitals: true,
        canSupportPersonalHygiene: true,
        canAccompanyOutsideErrands: false,
        canLeadLiveInRotation: false,
        isClinicalOversight: false,
        effectiveClientTier: null,
        effectiveClientTierLabel: null,
        isDownTieredToPca: false,
        manualVitalsBlockReason: null,
        unlockedFunctions: [
          "Shift clock-in, live camera proof & daily activity counters",
          "Manual Wellness Readings (Body Temp, BP, Heart Rate, Glucose, Oxygen)",
          "Personal hygiene, bathing, grooming & guided indoor exercise",
          "Safe mobility transfers & Tier 5 On-Call Standby coverage",
        ],
        nextLevelUnlocks: [
          "Extended 12-hour day/night shifts and accompanied clinic visits",
          "Structured memory-routine support and paired relief continuity",
        ],
        nextRankLabel: "Senior Care Assistant I (SCA I)",
      };

    case "SCA_I":
      return {
        rankCode: "SCA_I",
        rankLabel: rankDef.label,
        shortLabel: "SCA I",
        tierLevel: 3,
        tierName: "Tier 3 · Intensive Care & Support",
        eligiblePlanSummary: "Tiers 1, 2, Intensive Care (Tier 3), and Live-In Support (Tier 4 & 5)",
        canRecordManualVitals: true,
        rankAllowsManualVitals: true,
        canSupportPersonalHygiene: true,
        canAccompanyOutsideErrands: true,
        canLeadLiveInRotation: false,
        isClinicalOversight: false,
        effectiveClientTier: null,
        effectiveClientTierLabel: null,
        isDownTieredToPca: false,
        manualVitalsBlockReason: null,
        unlockedFunctions: [
          "All PCA & HCA functions including Manual Wellness Readings",
          "Extended 12-hour day or night shifts with paired relief continuity",
          "Accompanied clinic appointments, errands & work support",
          "Structured memory-routine care & nurse handover escalation",
        ],
        nextLevelUnlocks: [
          "24-hour live-in Day-7 rotation lead & family care liaison",
          "Bedbound comfort mentoring & junior caregiver coaching",
        ],
        nextRankLabel: "Senior Care Assistant II (SCA II)",
      };

    case "SCA_II":
      return {
        rankCode: "SCA_II",
        rankLabel: rankDef.label,
        shortLabel: "SCA II",
        tierLevel: 4,
        tierName: "Tier 4 · Complete Live-In Care Lead",
        eligiblePlanSummary: "All Care Plans (Tiers 1–5 Full Mastery Lead)",
        canRecordManualVitals: true,
        rankAllowsManualVitals: true,
        canSupportPersonalHygiene: true,
        canAccompanyOutsideErrands: true,
        canLeadLiveInRotation: true,
        isClinicalOversight: false,
        effectiveClientTier: null,
        effectiveClientTierLabel: null,
        isDownTieredToPca: false,
        manualVitalsBlockReason: null,
        unlockedFunctions: [
          "Full 24-hour live-in care lead with Day-7 rotation handovers",
          "All Manual Wellness Readings & priority RN Supervisor escalation",
          "Frequent guided mobility routines, hygiene & accompanied outings",
          "Peer coaching and mentorship for PCA and HCA team members",
        ],
        nextLevelUnlocks: [],
        nextRankLabel: null,
      };

    case "PCA":
    default:
      return {
        rankCode: "PCA",
        rankLabel: rankDef.label,
        shortLabel: "PCA",
        tierLevel: 1,
        tierName: "Tier 1 · Gentle Companionship",
        eligiblePlanSummary: "Gentle Companionship (6-Hr Live-Out · Tier 1)",
        canRecordManualVitals: false,
        rankAllowsManualVitals: false,
        canSupportPersonalHygiene: false,
        canAccompanyOutsideErrands: false,
        canLeadLiveInRotation: false,
        isClinicalOversight: false,
        effectiveClientTier: null,
        effectiveClientTierLabel: null,
        isDownTieredToPca: false,
        manualVitalsBlockReason: "RANK_PCA",
        unlockedFunctions: [
          "Visit clock-in, live camera photo proof & Safe Check-In",
          "Warm companionship, conversation & Mind Jog activities",
          "Approved meal reheating, hydration reminders & light tidying",
          "Shift handover notes & Security Desk safety alerts",
        ],
        nextLevelUnlocks: [
          "Manual Wellness Readings (Temp, BP, Heart Rate, Glucose, Oxygen)",
          "Personal hygiene, bathing assistance & safe indoor mobility transfers",
        ],
        nextRankLabel: "Home Care Assistant (HCA)",
      };
  }
}

export function getEffectiveAssignmentCapabilities(
  user: any,
  activeShift?: any,
  assignedClient?: any
): CaregiverCapabilities {
  const base = getCaregiverCapabilities(user);
  const effectiveClientTier = resolveAssignmentClientTier(activeShift, assignedClient);
  const tierDef = effectiveClientTier
    ? SERVICE_TIERS.find((t) => t.id === effectiveClientTier) || null
    : null;
  const effectiveClientTierLabel = tierDef ? tierDef.shortName : null;

  if (!base.isClinicalOversight && effectiveClientTier === "TIER_1") {
    return {
      ...base,
      effectiveClientTier,
      effectiveClientTierLabel,
      canRecordManualVitals: false,
      isDownTieredToPca: base.rankAllowsManualVitals,
      manualVitalsBlockReason: base.rankAllowsManualVitals ? "CLIENT_TIER_1" : "RANK_PCA",
    };
  }

  return {
    ...base,
    effectiveClientTier,
    effectiveClientTierLabel,
    isDownTieredToPca: false,
    manualVitalsBlockReason: base.rankAllowsManualVitals ? null : "RANK_PCA",
  };
}

