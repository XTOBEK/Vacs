/**
 * VACS Single Source of Truth — Configuration & Founder-Decision Flags
 *
 * NOTE: Live pricing and rank ordering have NOT been silently changed.
 * This registry centralizes known directive-vs-repo conflicts for founder review.
 */

export const VACS_CONFIG_DECISION_FLAGS = {
  rankOrder: {
    status: "CONFLICT_PENDING_FOUNDER_DECISION" as const,
    directiveOrder: ["HCA", "PCA", "SCA_I", "SCA_II"] as const,
    currentRepoPricingOrder: ["PCA", "HCA", "SCA_I", "SCA_II"] as const,
    affectedFiles: [
      "src/lib/vacsTypes.ts",
      "src/lib/academyFramework.ts",
      "src/lib/academyTieredCurriculum.ts",
      "src/lib/payrollEngine.ts",
    ],
  },
  academyPricing: {
    status: "CONFLICT_PENDING_FOUNDER_DECISION" as const,
    activeCodeSource: "src/lib/academyTieredCurriculum.ts",
    activeCodeValuesNgn: {
      PCA: 35000,
      HCA: 50000,
      SCA_I: 70000,
      SCA_II: 85000,
      FULL_PROGRAM: 240000,
    },
    legacyEstimateNgn: {
      PCA: 20000,
      HCA: 30000,
      SCA_I: 40000,
      SCA_II: 50000,
      FULL_PROGRAM: 140000,
    },
  },
  carePricingReferenceNgn: {
    TIER_1_MONTHLY: 100000,
    TIER_2_MONTHLY: 140000,
    TIER_3_MONTHLY: 185000,
    TIER_4_MONTHLY: 240000,
    TIER_5_STANDBY_MONTHLY: 25000,
    TIER_5_ACTIVE_DAILY: 10500,
    TIER_5_MIN_3_DAYS: 31500,
    TIER_5_7_DAYS: 70000,
    TIER_5_14_DAYS: 140000,
    OPTIONAL_MEAL_DAILY: 2500,
    source: "src/lib/vacsTypes.ts (DEFAULT_RATE_CARD)",
  },
  rnSupervisorRoute: {
    status: "DUAL_ROUTE_ALIAS_ACTIVE" as const,
    legacyRoute: "/admin/rm",
    aliasRoute: "/admin/rn",
    note: "Both /admin/rm and /admin/rn remain active so no existing links break.",
  },
  tier4RankLabel: {
    status: "CONFLICT_PENDING_FOUNDER_DECISION" as const,
    currentLabel: "Senior Care Assistant II (SCA II) — State Coordinator Appointment & Award",
    source: "src/lib/academyFramework.ts",
  },
  paystackLiveActivation: {
    status: "DEFERRED_PENDING_FOUNDER_BANK_STATEMENT_AND_CARD" as const,
    activeMode: "MANUAL_BANK_TRANSFER_WITH_SUPERADMIN_AUDIT",
  },
} as const;
