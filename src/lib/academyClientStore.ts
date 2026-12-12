import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
} from "firebase/firestore";
import { auth, db } from "./firebase";
import {
  ACADEMY_TIERS,
  COOLDOWN_HOURS,
  COOLDOWN_MS,
  EXAM_RETAKE_PENALTY_NGN,
  EXPRESS_GRACE_HOURS,
  EXPRESS_MISSED_WINDOW_PENALTY_NGN,
  FULL_PROGRAM_TUITION_NGN,
  TIERED_ACADEMY_COURSES,
  TIERED_ACADEMY_QUESTIONS,
  deriveHighestCertifiedLevel,
  evaluateTierSubjects,
  formatCooldownRemaining,
  getFullProgramBalanceNgn,
  getTierAccessEvaluation,
  normalizeAcademyUserType,
  normalizeToAcademyRank,
  resolveEffectiveLearnerPacing,
  type AcademyLevelState,
  type AcademyPacingMode,
  type AcademyTierId,
  type AcademyTierNumber,
  type AcademyUserType,
  type LearnerStudyPace,
  type MintedAcademyCertificate,
  type SubjectAccessEvaluation,
  type TieredAcademyCourse,
  type UserCertificationRecord,
} from "./academyTieredCurriculum";
import {
  STUDY_LIBRARY_UNITS,
  formatWaitDurationDaysHours,
  sanitizeStudyLibraryForClient,
  type SanitizedStudyLibraryUnit,
} from "./academyStudyLibrary";
import type { CaregiverAcademyProgress } from "./vacsAcademyData";
import { formatWatDateTime } from "./nigeriaTime";
import { getStoredReferralAttribution, normalizeReferralHandle } from "./referralEngine";

export interface TierStatusResponseClient {
  tierId: AcademyTierId;
  tierNumber: AcademyTierNumber;
  tierCode: "PCA" | "HCA" | "SCA_I" | "SCA_II";
  shortName: string;
  title: string;
  targetRankLabel: string;
  coreOperationalScope: string;
  passMarkPct: number;
  publicTuitionNgn: number;
  staffTuitionNgn: number;
  tuitionRequiredNgn: number;
  tuitionPaid: boolean;
  prerequisiteMet: boolean;
  assessmentFocus: string;
  state: AcademyLevelState;
  unlocked: boolean;
  passed: boolean;
  inCooldown: boolean;
  cooldownRemainingMs: number;
  cooldownUntilIso: string | null;
  blockers: string[];
  allModulesDone: boolean;
  completedModuleCount: number;
  totalModuleCount: number;
  mintedCertificate?: MintedAcademyCertificate | null;
}

export interface SanitizedQuestionClient {
  id: string;
  tierId: AcademyTierId;
  courseId: string;
  topicLabel?: string;
  scenarioLevel: string;
  questionText: string;
  options: { optionKey: "A" | "B" | "C" | "D"; text: string }[];
}

export interface AcademyExamSettingsClient {
  examOpen: boolean;
  durationMinutes: number;
  pacingMode: AcademyPacingMode;
  daysPerSubject: number;
  windowNote: string;
  learnerStudyPace?: LearnerStudyPace;
}

export interface ClassroomTargetResolution {
  hasAnyPaidClass: boolean;
  hasPaidActiveClass: boolean;
  paidLevels: AcademyTierNumber[];
  activePaidTier: TierStatusResponseClient | null;
  highestPaidReviewTier: TierStatusResponseClient | null;
  classroomTier: TierStatusResponseClient | null;
  nextPayableTier: TierStatusResponseClient | null;
  primaryPath: string;
  primaryLabel: string;
  sidebarLabel: string;
  sidebarPath: string;
  classroomOnlyPath: string | null;
}

const DEFAULT_EXAM_SETTINGS: AcademyExamSettingsClient = {
  examOpen: true,
  durationMinutes: 30,
  pacingMode: "FOUR_MONTH",
  daysPerSubject: 5,
  windowNote:
    "Study one subject each week across the 3-4 month program before taking the final exam.",
};

const CERT_STORAGE_PREFIX = "vacs_academy_cert_v1_";
const PROGRESS_STORAGE_PREFIX = "vacs_academy_progress_v1_";
const SETTINGS_STORAGE_KEY = "vacs_academy_exam_settings_v1";
const PREVIEW_PAYMENTS_STORAGE_KEY = "vacs_academy_preview_payments_v1";

export function isValidFirestoreDocId(id: string): boolean {
  return Boolean(id) && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

export async function fetchJsonSafe<T = any>(
  url: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: T | null; networkOrHtmlFallback: boolean }> {
  try {
    const resp = await fetch(url, init);
    const contentType = (resp.headers.get("content-type") || "").toLowerCase();
    if (!contentType.includes("application/json")) {
      return {
        ok: false,
        status: resp.status,
        data: null,
        networkOrHtmlFallback: true,
      };
    }
    const data = (await resp.json()) as T;
    return {
      ok: resp.ok,
      status: resp.status,
      data,
      networkOrHtmlFallback: false,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      data: null,
      networkOrHtmlFallback: true,
    };
  }
}

function readLocalCert(userId: string): UserCertificationRecord | null {
  try {
    const raw = localStorage.getItem(`${CERT_STORAGE_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function writeLocalCert(cert: UserCertificationRecord): void {
  try {
    localStorage.setItem(`${CERT_STORAGE_PREFIX}${cert.userId}`, JSON.stringify(cert));
  } catch {
    // ignore quota errors
  }
}

export function createStarterCertRecord(
  userId: string,
  hints?: { name?: string; rank?: string; userType?: AcademyUserType }
): UserCertificationRecord {
  const nowIso = new Date().toISOString();
  const userType = normalizeAcademyUserType(hints?.userType || "PUBLIC");
  const normRank = hints?.rank ? normalizeToAcademyRank(hints.rank) : "NCA";
  const initialPassed: AcademyTierId[] = [];
  const initialPaid: AcademyTierNumber[] = [];
  const initialUnlocked: AcademyTierId[] = [];
  const initialBadges: string[] = [];
  let highestLevel: 0 | 1 | 2 | 3 | 4 = 0;

  if (userType === "STAFF" && normRank !== "NCA") {
    if (["PCA", "HCA", "SCA_I", "SCA_II"].includes(normRank)) {
      initialPassed.push("TIER_1");
      initialPaid.push(1);
      initialUnlocked.push("TIER_1", "TIER_2");
      initialBadges.push("PCA_CERT");
      highestLevel = 1;
    }
    if (["HCA", "SCA_I", "SCA_II"].includes(normRank)) {
      initialPassed.push("TIER_2");
      initialPaid.push(2);
      initialUnlocked.push("TIER_3");
      initialBadges.push("HCA_CERT");
      highestLevel = 2;
    }
    if (["SCA_I", "SCA_II"].includes(normRank)) {
      initialPassed.push("TIER_3");
      initialPaid.push(3);
      initialUnlocked.push("TIER_4");
      initialBadges.push("SCA_I_CERT");
      highestLevel = 3;
    }
    if (normRank === "SCA_II") {
      initialPassed.push("TIER_4");
      initialPaid.push(4);
      initialBadges.push("SCA_II_CERT");
      highestLevel = 4;
    }
  }

  return {
    userId,
    caregiverName: String(hints?.name || userId).slice(0, 120),
    userType,
    currentRank: normRank,
    highestCertifiedLevel: highestLevel,
    paidLevels: initialPaid,
    fullTuitionPaid: initialPaid.length === 4,
    studyPace: "STANDARD_FOUR_MONTH",
    pendingPenaltyNgn: 0,
    penaltyType: null,
    penaltyTierId: null,
    penaltyReason: null,
    totalPenaltiesPaidNgn: 0,
    prepProgress: {},
    certificates: {},
    unlockedTiers: initialUnlocked,
    passedTiers: initialPassed,
    completedModuleIds: [],
    earnedBadges: initialBadges,
    verifiedShiftsCount: normRank === "SCA_II" ? 25 : normRank === "SCA_I" ? 10 : 0,
    criticalInfractions: 0,
    tier3PromotionApproved: normRank === "SCA_I" || normRank === "SCA_II",
    tier4PromotionApproved: normRank === "SCA_II",
    rnSignOffTier4: normRank === "SCA_II",
    promotionApprovedBy: null,
    promotionApprovedAtIso: null,
    cooldowns: {},
    recentAttempts: [],
    subjectProgress: {},
    subjectUnlockOverrides: {},
    enrolledAtIso: nowIso,
    updatedAtIso: nowIso,
  };
}

function mergeCertRecords(
  primary: UserCertificationRecord | null,
  secondary: UserCertificationRecord | null,
  userId: string,
  hints?: { name?: string; rank?: string; userType?: AcademyUserType }
): UserCertificationRecord {
  const starter = createStarterCertRecord(userId, hints);
  const a = primary || starter;
  const b = secondary || starter;

  const paidLevels = Array.from(
    new Set([...(a.paidLevels || []), ...(b.paidLevels || [])])
  ).sort((x, y) => x - y) as AcademyTierNumber[];
  const passedTiers = Array.from(
    new Set([...(a.passedTiers || []), ...(b.passedTiers || [])])
  ) as AcademyTierId[];
  const unlockedTiers = Array.from(
    new Set([...(a.unlockedTiers || []), ...(b.unlockedTiers || [])])
  ) as AcademyTierId[];
  const completedModuleIds = Array.from(
    new Set([...(a.completedModuleIds || []), ...(b.completedModuleIds || [])])
  );
  const earnedBadges = Array.from(
    new Set([...(a.earnedBadges || []), ...(b.earnedBadges || [])])
  );

  const prepProgress: Partial<Record<AcademyTierId, string[]>> = {};
  for (const t of ACADEMY_TIERS) {
    const mergedIds = Array.from(
      new Set([
        ...(a.prepProgress?.[t.tierId] || []),
        ...(b.prepProgress?.[t.tierId] || []),
      ])
    );
    if (mergedIds.length > 0) prepProgress[t.tierId] = mergedIds;
  }

  const subjectProgress: UserCertificationRecord["subjectProgress"] = {
    ...(b.subjectProgress || {}),
  };
  for (const [cid, progA] of Object.entries(a.subjectProgress || {})) {
    const progB = subjectProgress[cid];
    if (!progB) {
      subjectProgress[cid] = progA;
    } else {
      subjectProgress[cid] = {
        chaptersRead: Array.from(
          new Set([...(progA.chaptersRead || []), ...(progB.chaptersRead || [])])
        ),
        practicePassed: Boolean(progA.practicePassed || progB.practicePassed),
        bestPracticePct: Math.max(
          Number(progA.bestPracticePct || 0),
          Number(progB.bestPracticePct || 0)
        ),
        startedAtIso: progB.startedAtIso || progA.startedAtIso,
        completedAtIso: progA.completedAtIso || progB.completedAtIso,
      };
    }
  }

  const certificates: UserCertificationRecord["certificates"] = {
    ...(b.certificates || {}),
    ...(a.certificates || {}),
  };

  const latestIsA =
    Date.parse(a.updatedAtIso || "") >= Date.parse(b.updatedAtIso || "");
  const newer = latestIsA ? a : b;

  const merged: UserCertificationRecord = {
    ...b,
    ...a,
    userId,
    caregiverName:
      (hints?.name && hints.name !== userId ? hints.name : null) ||
      (a.caregiverName && a.caregiverName !== userId ? a.caregiverName : null) ||
      (b.caregiverName && b.caregiverName !== userId ? b.caregiverName : null) ||
      userId,
    userType: a.userType || b.userType || normalizeAcademyUserType(hints?.userType || "PUBLIC"),
    paidLevels,
    fullTuitionPaid:
      Boolean(a.fullTuitionPaid || b.fullTuitionPaid) ||
      ([1, 2, 3, 4] as AcademyTierNumber[]).every((lvl) => paidLevels.includes(lvl)),
    studyPace: newer.studyPace || "STANDARD_FOUR_MONTH",
    passedTiers,
    unlockedTiers,
    completedModuleIds,
    earnedBadges,
    prepProgress,
    subjectProgress,
    certificates,
    subjectUnlockOverrides: {
      ...(b.subjectUnlockOverrides || {}),
      ...(a.subjectUnlockOverrides || {}),
    },
    cooldowns: newer.cooldowns || a.cooldowns || b.cooldowns || {},
    recentAttempts:
      (a.recentAttempts || []).length >= (b.recentAttempts || []).length
        ? a.recentAttempts || []
        : b.recentAttempts || [],
    highestCertifiedLevel: 0,
    updatedAtIso: newer.updatedAtIso || new Date().toISOString(),
    enrolledAtIso: a.enrolledAtIso || b.enrolledAtIso || new Date().toISOString(),
  };

  merged.currentRank = normalizeToAcademyRank(merged.currentRank);
  merged.highestCertifiedLevel = deriveHighestCertifiedLevel(merged);
  if (merged.highestCertifiedLevel === 4) merged.currentRank = "SCA_II";
  else if (merged.highestCertifiedLevel === 3 && merged.currentRank !== "SCA_II") {
    merged.currentRank = "SCA_I";
  } else if (
    merged.highestCertifiedLevel === 2 &&
    ["NCA", "PCA"].includes(merged.currentRank)
  ) {
    merged.currentRank = "HCA";
  } else if (merged.highestCertifiedLevel === 1 && merged.currentRank === "NCA") {
    merged.currentRank = "PCA";
  }

  return merged;
}

async function readFirestoreCert(userId: string): Promise<UserCertificationRecord | null> {
  if (!isValidFirestoreDocId(userId) || !auth.currentUser) return null;
  try {
    const snap = await getDoc(doc(db, "user_certifications", userId));
    if (!snap.exists()) return null;
    const data = snap.data() as any;
    return {
      ...createStarterCertRecord(userId),
      ...data,
      userId,
    };
  } catch {
    return null;
  }
}

export async function syncCertRecordToFirestore(
  cert: UserCertificationRecord,
  options?: { includeStaffFields?: boolean }
): Promise<void> {
  const nowIso = new Date().toISOString();
  cert.updatedAtIso = nowIso;
  writeLocalCert(cert);
  if (!isValidFirestoreDocId(cert.userId) || !auth.currentUser) return;
  try {
    const cleanPayload: Record<string, any> = {
      userId: cert.userId,
      caregiverName: String(cert.caregiverName || cert.userId).slice(0, 120),
      userType: normalizeAcademyUserType(cert.userType),
      currentRank: cert.currentRank || "NCA",
      highestCertifiedLevel: deriveHighestCertifiedLevel(cert),
      paidLevels: Array.from(new Set(cert.paidLevels || [])).slice(0, 4),
      fullTuitionPaid: Boolean(cert.fullTuitionPaid),
      studyPace:
        cert.studyPace === "EXPRESS_TWO_DAY" ? "EXPRESS_TWO_DAY" : "STANDARD_FOUR_MONTH",
      pendingPenaltyNgn: Math.max(0, Number(cert.pendingPenaltyNgn || 0)),
      penaltyType: cert.penaltyType || null,
      penaltyTierId: cert.penaltyTierId || null,
      penaltyReason: cert.penaltyReason ? String(cert.penaltyReason).slice(0, 500) : null,
      totalPenaltiesPaidNgn: Math.max(0, Number(cert.totalPenaltiesPaidNgn || 0)),
      prepProgress: cert.prepProgress || {},
      certificates: cert.certificates || {},
      unlockedTiers: Array.from(new Set(cert.unlockedTiers || [])).slice(0, 4),
      passedTiers: Array.from(new Set(cert.passedTiers || [])).slice(0, 4),
      completedModuleIds: Array.from(new Set(cert.completedModuleIds || [])).slice(0, 40),
      earnedBadges: Array.from(new Set(cert.earnedBadges || [])).slice(0, 12),
      cooldowns: cert.cooldowns || {},
      recentAttempts: (cert.recentAttempts || []).slice(0, 20),
      subjectProgress: cert.subjectProgress || {},
      enrolledAtIso: cert.enrolledAtIso || nowIso,
      updatedAtIso: nowIso,
    };

    if (options?.includeStaffFields) {
      cleanPayload.verifiedShiftsCount = Math.max(
        0,
        Math.round(Number(cert.verifiedShiftsCount || 0))
      );
      cleanPayload.criticalInfractions = Math.max(
        0,
        Math.round(Number(cert.criticalInfractions || 0))
      );
      cleanPayload.tier3PromotionApproved = Boolean(cert.tier3PromotionApproved);
      cleanPayload.tier4PromotionApproved = Boolean(cert.tier4PromotionApproved);
      cleanPayload.rnSignOffTier4 = Boolean(cert.rnSignOffTier4);
      cleanPayload.promotionApprovedBy = cert.promotionApprovedBy || null;
      cleanPayload.promotionApprovedAtIso = cert.promotionApprovedAtIso || null;
      cleanPayload.subjectUnlockOverrides = cert.subjectUnlockOverrides || {};
    }

    await setDoc(doc(db, "user_certifications", cert.userId), cleanPayload, {
      merge: true,
    });
  } catch {
    // Non-fatal: local cache keeps student unblocked even if Firestore rule or network declines
  }
}

function syncExpressWindowPenaltyLocal(
  cert: UserCertificationRecord,
  nowMs: number
): boolean {
  if (cert.studyPace !== "EXPRESS_TWO_DAY") return false;
  if (Number(cert.pendingPenaltyNgn || 0) > 0) return false;
  const maxWindowMs = (2 * 24 + EXPRESS_GRACE_HOURS) * 3600 * 1000;
  for (const t of ACADEMY_TIERS) {
    const statuses = evaluateTierSubjects(t.tierId, cert, {
      pacingMode: "ACCELERATED",
      daysPerSubject: 2,
      nowMs,
    });
    for (const s of statuses) {
      if (s.state !== "OPEN") continue;
      if (cert.subjectUnlockOverrides?.[s.courseId]) continue;
      const startedIso = cert.subjectProgress?.[s.courseId]?.startedAtIso;
      if (!startedIso) continue;
      const startedMs = Date.parse(startedIso);
      if (!Number.isNaN(startedMs) && nowMs - startedMs > maxWindowMs) {
        const unitTitle =
          TIERED_ACADEMY_COURSES.find((c) => c.id === s.courseId)?.title || s.courseId;
        cert.pendingPenaltyNgn = EXPRESS_MISSED_WINDOW_PENALTY_NGN;
        cert.penaltyType = "EXPRESS_LATE_WINDOW";
        cert.penaltyTierId = t.tierId;
        cert.penaltyReason = `Express 2-day window expired on "${unitTitle}". Pay ₦${EXPRESS_MISSED_WINDOW_PENALTY_NGN.toLocaleString(
          "en-NG"
        )} extension fee to reset your 2-day timer.`;
        return true;
      }
    }
  }
  return false;
}

export function buildClientCurriculumPayload(
  cert: UserCertificationRecord,
  globalSettings?: Partial<AcademyExamSettingsClient> | null
) {
  const nowMs = Date.now();
  const settings: AcademyExamSettingsClient = {
    ...DEFAULT_EXAM_SETTINGS,
    ...(globalSettings || {}),
  };
  syncExpressWindowPenaltyLocal(cert, nowMs);
  const effectivePace = resolveEffectiveLearnerPacing(cert, settings);

  const tiers: TierStatusResponseClient[] = ACADEMY_TIERS.map((def) => {
    const evaluation = getTierAccessEvaluation(def.tierId, cert, nowMs);
    return {
      ...def,
      ...evaluation,
    };
  });

  cert.unlockedTiers = tiers.filter((t) => t.unlocked).map((t) => t.tierId);
  const unlockedSet = new Set<AcademyTierId>(cert.unlockedTiers);

  const questionsByTier: Record<string, SanitizedQuestionClient[]> = {
    TIER_1: [],
    TIER_2: [],
    TIER_3: [],
    TIER_4: [],
  };
  for (const q of TIERED_ACADEMY_QUESTIONS) {
    if (unlockedSet.has(q.tierId) && questionsByTier[q.tierId]) {
      questionsByTier[q.tierId].push({
        id: q.id,
        tierId: q.tierId,
        courseId: q.courseId,
        topicLabel: q.topicLabel,
        scenarioLevel: q.scenarioLevel,
        questionText: q.questionText,
        options: q.options,
      });
    }
  }

  const subjectStatusesByTier: Record<string, SubjectAccessEvaluation[]> = {};
  for (const t of ACADEMY_TIERS) {
    subjectStatusesByTier[t.tierId] = evaluateTierSubjects(t.tierId, cert, {
      pacingMode: effectivePace.pacingMode,
      daysPerSubject: effectivePace.daysPerSubject,
      nowMs,
    });
  }

  return {
    certification: cert,
    tiers,
    courses: TIERED_ACADEMY_COURSES as TieredAcademyCourse[],
    questionsByTier,
    examSettings: {
      ...settings,
      pacingMode: effectivePace.pacingMode,
      daysPerSubject: effectivePace.daysPerSubject,
      learnerStudyPace: cert.studyPace || "STANDARD_FOUR_MONTH",
    },
    fullTuitionSummary: getFullProgramBalanceNgn(cert),
    penaltyPolicy: {
      fullProgramTuitionNgn: FULL_PROGRAM_TUITION_NGN,
      examRetakePenaltyNgn: EXAM_RETAKE_PENALTY_NGN,
      expressMissedWindowPenaltyNgn: EXPRESS_MISSED_WINDOW_PENALTY_NGN,
      expressDaysPerSubject: 2,
    },
    studyLibrary: sanitizeStudyLibraryForClient() as Record<
      string,
      SanitizedStudyLibraryUnit
    >,
    subjectStatusesByTier,
    paystackConfigured: false,
  };
}

export function buildDefaultTiersFromCert(
  cert?: Partial<UserCertificationRecord> | null
): TierStatusResponseClient[] {
  const nowMs = Date.now();
  const baseCert: UserCertificationRecord = {
    ...createStarterCertRecord(cert?.userId || "student"),
    ...(cert || {}),
  };
  return ACADEMY_TIERS.map((def) => ({
    ...def,
    ...getTierAccessEvaluation(def.tierId, baseCert, nowMs),
  }));
}

/**
 * Dynamic Fee-Gated Classroom Target Resolver
 * Ensures "Enter Classroom" is NEVER a static "/classroom" link; it routes to
 * whichever paid level the student has unlocked, or directs to School Fees if none is paid.
 */
export function resolveClassroomTarget(
  tiersInput: TierStatusResponseClient[] | undefined | null,
  cert?: UserCertificationRecord | null
): ClassroomTargetResolution {
  const tiers =
    tiersInput && tiersInput.length > 0
      ? tiersInput
      : buildDefaultTiersFromCert(cert);

  const paidUnlockedTiers = tiers.filter(
    (t) => t.tuitionPaid && t.prerequisiteMet
  );
  const activePaidTier = paidUnlockedTiers.find((t) => !t.passed) || null;
  const highestPaidReviewTier =
    paidUnlockedTiers.length > 0
      ? paidUnlockedTiers[paidUnlockedTiers.length - 1]
      : null;
  const classroomTier = activePaidTier || highestPaidReviewTier || null;
  const nextPayableTier =
    tiers.find((t) => !t.tuitionPaid && t.prerequisiteMet) || null;

  const hasPaidActiveClass = Boolean(activePaidTier);
  const hasAnyPaidClass = paidUnlockedTiers.length > 0;
  const paidLevels = paidUnlockedTiers.map((t) => t.tierNumber);

  let primaryPath = "/tuition";
  let primaryLabel = "Pay School Fees to Enter";

  if (activePaidTier) {
    primaryPath = `/classroom?tier=${activePaidTier.tierId}`;
    primaryLabel =
      activePaidTier.state === "EXAM_READY"
        ? `Enter Level ${activePaidTier.tierNumber} Exam Class`
        : `Enter Level ${activePaidTier.tierNumber} Classroom`;
  } else if (nextPayableTier) {
    primaryPath = `/tuition?tier=${nextPayableTier.tierId}`;
    primaryLabel = `Pay Level ${nextPayableTier.tierNumber} Fee to Enter`;
  } else if (highestPaidReviewTier) {
    primaryPath = `/classroom?tier=${highestPaidReviewTier.tierId}`;
    primaryLabel = `Review Level ${highestPaidReviewTier.tierNumber} Classroom`;
  }

  const sidebarPath = classroomTier
    ? `/classroom?tier=${classroomTier.tierId}`
    : `/tuition${nextPayableTier ? `?tier=${nextPayableTier.tierId}` : ""}`;

  const sidebarLabel = activePaidTier
    ? `Level ${activePaidTier.tierNumber} Classroom`
    : highestPaidReviewTier
    ? `Level ${highestPaidReviewTier.tierNumber} Classroom`
    : "Classroom (Fee Due)";

  return {
    hasAnyPaidClass,
    hasPaidActiveClass,
    paidLevels,
    activePaidTier,
    highestPaidReviewTier,
    classroomTier,
    nextPayableTier,
    primaryPath,
    primaryLabel,
    sidebarLabel,
    sidebarPath,
    classroomOnlyPath: classroomTier
      ? `/classroom?tier=${classroomTier.tierId}`
      : null,
  };
}

function readLocalSettings(): AcademyExamSettingsClient {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_EXAM_SETTINGS;
    return { ...DEFAULT_EXAM_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_EXAM_SETTINGS;
  }
}

export async function loadExamSettingsWithFallback(): Promise<AcademyExamSettingsClient> {
  const res = await fetchJsonSafe<{ settings?: Partial<AcademyExamSettingsClient> }>(
    "/api/academy/exam-settings",
    { cache: "no-store" }
  );
  if (res.ok && res.data?.settings) {
    const merged = { ...DEFAULT_EXAM_SETTINGS, ...res.data.settings };
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // ignore
    }
    return merged;
  }
  return readLocalSettings();
}

export async function loadOrCreateCertRecord(
  userId: string,
  hints?: { name?: string; rank?: string; userType?: AcademyUserType }
): Promise<UserCertificationRecord> {
  const [fsCert, localCert] = await Promise.all([
    readFirestoreCert(userId),
    Promise.resolve(readLocalCert(userId)),
  ]);
  const merged = mergeCertRecords(fsCert, localCert, userId, hints);
  writeLocalCert(merged);
  if (!fsCert && isValidFirestoreDocId(userId) && auth.currentUser?.uid === userId) {
    await syncCertRecordToFirestore(merged);
  }
  return merged;
}

export async function fetchCurriculumWithFallback(
  userId: string,
  hints?: { name?: string; rank?: string; userType?: AcademyUserType }
) {
  const qs = new URLSearchParams();
  if (hints?.userType) qs.set("userType", hints.userType);
  if (hints?.name) qs.set("name", hints.name);
  if (hints?.rank) qs.set("rank", hints.rank);

  const [apiRes, fsCert, localCert, globalSettings] = await Promise.all([
    fetchJsonSafe<any>(
      `/api/academy/curriculum/${encodeURIComponent(userId)}?${qs.toString()}`,
      { cache: "no-store" }
    ),
    readFirestoreCert(userId),
    Promise.resolve(readLocalCert(userId)),
    Promise.resolve(readLocalSettings()),
  ]);

  if (apiRes.ok && apiRes.data?.certification && Array.isArray(apiRes.data?.tiers)) {
    const serverCert = apiRes.data.certification as UserCertificationRecord;
    const secondary =
      fsCert && localCert
        ? mergeCertRecords(fsCert, localCert, userId, hints)
        : fsCert || localCert;
    const merged = mergeCertRecords(serverCert, secondary, userId, hints);
    writeLocalCert(merged);
    if (
      isValidFirestoreDocId(userId) &&
      auth.currentUser?.uid === userId &&
      !fsCert
    ) {
      await syncCertRecordToFirestore(merged);
    }
    return {
      ...buildClientCurriculumPayload(merged, apiRes.data.examSettings || globalSettings),
      paystackConfigured: Boolean(apiRes.data.paystackConfigured),
    };
  }

  // Fallback: compute entire 4-level classroom payload from Firestore + bundled TypeScript curriculum
  const mergedCert = mergeCertRecords(fsCert, localCert, userId, hints);
  writeLocalCert(mergedCert);
  if (!fsCert && isValidFirestoreDocId(userId) && auth.currentUser?.uid === userId) {
    await syncCertRecordToFirestore(mergedCert);
  }
  return buildClientCurriculumPayload(mergedCert, globalSettings);
}

export async function checkClassroomAccessWithFallback(
  userId: string,
  tierId: AcademyTierId,
  hints?: { name?: string; userType?: AcademyUserType }
) {
  const qs = new URLSearchParams();
  if (hints?.userType) qs.set("userType", hints.userType);
  if (hints?.name) qs.set("name", hints.name);

  const apiRes = await fetchJsonSafe<any>(
    `/api/academy/classroom/check/${encodeURIComponent(userId)}/${encodeURIComponent(tierId)}?${qs.toString()}`,
    { cache: "no-store" }
  );
  if (apiRes.ok && apiRes.data && typeof apiRes.data.tuitionPaid === "boolean") {
    return { ok: true, data: apiRes.data };
  }

  const tierDef = ACADEMY_TIERS.find((t) => t.tierId === tierId);
  if (!tierDef) {
    return { ok: false, data: { message: "Invalid classroom level requested." } };
  }
  const cert = await loadOrCreateCertRecord(userId, hints);
  const nowMs = Date.now();
  syncExpressWindowPenaltyLocal(cert, nowMs);
  const evaluation = getTierAccessEvaluation(tierId, cert, nowMs);
  const basePayload = {
    tuitionPaid: evaluation.tuitionPaid,
    prerequisiteMet: evaluation.prerequisiteMet,
    tierId: tierDef.tierId,
    tierNumber: tierDef.tierNumber,
    shortName: tierDef.shortName,
    tierTitle: tierDef.title,
    tuitionRequiredNgn: evaluation.tuitionRequiredNgn,
    fullProgramBalanceNgn: getFullProgramBalanceNgn(cert).remainingBalanceNgn,
    pendingPenaltyNgn: cert.pendingPenaltyNgn || 0,
    penaltyReason: cert.penaltyReason || null,
    studyPace: cert.studyPace || "STANDARD_FOUR_MONTH",
    state: evaluation.state,
  };

  if (!evaluation.tuitionPaid) {
    return {
      ok: true,
      data: {
        ...basePayload,
        allowed: false,
        reason: "TUITION_UNPAID",
        message: "You haven't paid this tuition fee to access this class.",
      },
    };
  }
  if (!evaluation.prerequisiteMet) {
    return {
      ok: true,
      data: {
        ...basePayload,
        allowed: false,
        reason: "PREREQUISITE_REQUIRED",
        message: evaluation.blockers[0] || `Complete Level ${tierDef.tierNumber - 1} first.`,
      },
    };
  }
  return {
    ok: true,
    data: {
      ...basePayload,
      allowed: true,
      reason: "ACCESS_GRANTED",
      message: `${tierDef.title} tuition confirmed. Classroom unlocked.`,
    },
  };
}

export async function markChapterCompleteWithFallback(
  userId: string,
  courseId: string,
  chapterId: "c1" | "c2" | "c3"
) {
  const apiRes = await fetchJsonSafe<any>(
    `/api/academy/chapter-complete/${encodeURIComponent(userId)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ courseId, chapterId }),
    }
  );
  if (!apiRes.networkOrHtmlFallback && apiRes.data) {
    if (apiRes.ok && apiRes.data.certification) {
      await syncCertRecordToFirestore(apiRes.data.certification);
    }
    return apiRes;
  }

  const course = TIERED_ACADEMY_COURSES.find((c) => c.id === courseId);
  const unit = STUDY_LIBRARY_UNITS[courseId];
  if (!course || !unit) {
    return {
      ok: false,
      status: 404,
      data: { message: "Subject not found in VACS Study Library." },
      networkOrHtmlFallback: true,
    };
  }

  const cert = await loadOrCreateCertRecord(userId);
  const settings = readLocalSettings();
  const effectivePace = resolveEffectiveLearnerPacing(cert, settings);
  const nowMs = Date.now();
  const tierEval = getTierAccessEvaluation(course.tierId, cert, nowMs);
  if (!tierEval.tuitionPaid) {
    return {
      ok: false,
      status: 403,
      data: { message: "You haven't paid this tuition fee to access this class." },
      networkOrHtmlFallback: true,
    };
  }

  const subjStatus = evaluateTierSubjects(course.tierId, cert, {
    pacingMode: effectivePace.pacingMode,
    daysPerSubject: effectivePace.daysPerSubject,
    nowMs,
  }).find((s) => s.courseId === courseId);

  if (!subjStatus || subjStatus.state === "TIER_LOCKED" || subjStatus.state === "LOCKED_PREV_SUBJECT") {
    return {
      ok: false,
      status: 403,
      data: { message: subjStatus?.blockerMessage || "Finish the previous subject first." },
      networkOrHtmlFallback: true,
    };
  }
  if (subjStatus.state === "PACING_WAIT") {
    return {
      ok: false,
      status: 423,
      data: {
        message: `Next subject (${unit.weekLabel}) opens in ${formatWaitDurationDaysHours(
          subjStatus.waitRemainingMs
        )}.`,
      },
      networkOrHtmlFallback: true,
    };
  }

  const curr = cert.subjectProgress?.[courseId] || {
    chaptersRead: [],
    practicePassed: false,
    startedAtIso: new Date(nowMs).toISOString(),
  };
  const nextChapters = Array.from(new Set([...(curr.chaptersRead || []), chapterId]));
  cert.subjectProgress = {
    ...(cert.subjectProgress || {}),
    [courseId]: {
      ...curr,
      startedAtIso: curr.startedAtIso || new Date(nowMs).toISOString(),
      chaptersRead: nextChapters,
    },
  };
  await syncCertRecordToFirestore(cert);

  return {
    ok: true,
    status: 200,
    data: {
      success: true,
      courseId,
      chaptersRead: nextChapters,
      certification: cert,
    },
    networkOrHtmlFallback: true,
  };
}

export async function submitPracticeCheckWithFallback(
  userId: string,
  courseId: string,
  answers: Record<string, "A" | "B" | "C" | "D">
) {
  const apiRes = await fetchJsonSafe<any>(
    `/api/academy/subject-check/${encodeURIComponent(userId)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ courseId, answers }),
    }
  );
  if (!apiRes.networkOrHtmlFallback && apiRes.data) {
    if (apiRes.ok && apiRes.data.certification) {
      await syncCertRecordToFirestore(apiRes.data.certification);
    }
    return apiRes;
  }

  const unit = STUDY_LIBRARY_UNITS[courseId];
  if (!unit) {
    return {
      ok: false,
      status: 404,
      data: { message: "Subject not found." },
      networkOrHtmlFallback: true,
    };
  }

  const cert = await loadOrCreateCertRecord(userId);
  const settings = readLocalSettings();
  const nowMs = Date.now();
  const effectivePace = resolveEffectiveLearnerPacing(cert, settings);
  const tierEval = getTierAccessEvaluation(unit.tierId, cert, nowMs);
  if (!tierEval.tuitionPaid) {
    return {
      ok: false,
      status: 403,
      data: { message: "You haven't paid this tuition fee to access this class." },
      networkOrHtmlFallback: true,
    };
  }

  let correctCount = 0;
  const breakdown = unit.practiceChecks.map((pq) => {
    const selectedKey = String(answers[pq.id] || "").toUpperCase();
    const isCorrect = selectedKey === pq.correctOptionKey;
    if (isCorrect) correctCount += 1;
    return {
      questionId: pq.id,
      topicLabel: pq.topicLabel,
      selectedKey,
      correctOptionKey: pq.correctOptionKey,
      isCorrect,
      rationale: pq.rationale,
    };
  });

  const total = unit.practiceChecks.length;
  const scorePct = Math.round((correctCount / Math.max(1, total)) * 100);
  const passed = correctCount === total;
  const nowIso = new Date(nowMs).toISOString();

  const curr = cert.subjectProgress?.[courseId] || {
    chaptersRead: ["c1", "c2", "c3"],
    practicePassed: false,
    startedAtIso: nowIso,
  };

  if (passed) {
    cert.subjectProgress = {
      ...(cert.subjectProgress || {}),
      [courseId]: {
        ...curr,
        chaptersRead: ["c1", "c2", "c3"],
        practicePassed: true,
        bestPracticePct: Math.max(scorePct, Number(curr.bestPracticePct || 0)),
        completedAtIso: curr.completedAtIso || nowIso,
      },
    };
    if (!cert.completedModuleIds.includes(courseId)) {
      cert.completedModuleIds.push(courseId);
    }
    const existingPrep = Array.isArray(cert.prepProgress?.[unit.tierId])
      ? cert.prepProgress[unit.tierId]!
      : [];
    if (!existingPrep.includes(courseId)) {
      cert.prepProgress = {
        ...(cert.prepProgress || {}),
        [unit.tierId]: [...existingPrep, courseId],
      };
    }
    await syncCertRecordToFirestore(cert);
  }

  const updatedStatuses = evaluateTierSubjects(unit.tierId, cert, {
    pacingMode: effectivePace.pacingMode,
    daysPerSubject: effectivePace.daysPerSubject,
    nowMs,
  });
  const currentIdx = updatedStatuses.findIndex((s) => s.courseId === courseId);
  const nextSubject = currentIdx >= 0 ? updatedStatuses[currentIdx + 1] : undefined;
  let completionMessage = `Subject Check passed (${correctCount}/${total})!`;
  if (passed && nextSubject) {
    if (nextSubject.state === "PACING_WAIT") {
      completionMessage = `Subject finished! Your next subject opens in ${formatWaitDurationDaysHours(
        nextSubject.waitRemainingMs
      )} under your ${effectivePace.isExpress ? "Express 2-day" : "3–4 month"} study pace.`;
    } else {
      completionMessage = "Subject finished! Your next subject is now open.";
    }
  } else if (passed && !nextSubject) {
    completionMessage =
      "All subjects in this level are finished! You can now take the certification exam.";
  }

  return {
    ok: true,
    status: 200,
    data: {
      success: true,
      passed,
      scorePct,
      correctCount,
      total,
      breakdown,
      certification: cert,
      message: passed
        ? completionMessage
        : `You scored ${correctCount}/${total}. Review the notes below and try again right away.`,
    },
    networkOrHtmlFallback: true,
  };
}

function mintLocalCertificateId(tierCode: string): string {
  const year = new Date().getFullYear();
  const suffix = Math.random().toString(16).slice(2, 8).toUpperCase();
  return `VACS-${tierCode}-${year}-${suffix}`;
}

export async function submitTierExamWithFallback(
  userId: string,
  tierId: AcademyTierId,
  answers: Record<string, "A" | "B" | "C" | "D">,
  timedOut: boolean,
  reviewerRoleHeader?: string
) {
  const apiRes = await fetchJsonSafe<any>(
    `/api/academy/tier-exam/submit/${encodeURIComponent(userId)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(reviewerRoleHeader ? { "x-vacs-role": reviewerRoleHeader } : {}),
      },
      body: JSON.stringify({ tierId, answers, timedOut }),
    }
  );
  if (!apiRes.networkOrHtmlFallback && apiRes.data) {
    if (apiRes.ok && apiRes.data.certification) {
      await syncCertRecordToFirestore(apiRes.data.certification);
    }
    return apiRes;
  }

  const tierDef = ACADEMY_TIERS.find((t) => t.tierId === tierId);
  if (!tierDef) {
    return {
      ok: false,
      status: 400,
      data: { message: "Valid tierId is required." },
      networkOrHtmlFallback: true,
    };
  }

  const cert = await loadOrCreateCertRecord(userId);
  const nowMs = Date.now();
  syncExpressWindowPenaltyLocal(cert, nowMs);
  const evaluation = getTierAccessEvaluation(tierId, cert, nowMs);
  const roleHeader = String(reviewerRoleHeader || "").toUpperCase();

  if (!evaluation.tuitionPaid) {
    return {
      ok: false,
      status: 403,
      data: { message: "You haven't paid this tuition fee to access this class." },
      networkOrHtmlFallback: true,
    };
  }
  if (Number(cert.pendingPenaltyNgn || 0) > 0 && roleHeader !== "SUPERADMIN") {
    return {
      ok: false,
      status: 402,
      data: {
        message:
          cert.penaltyReason ||
          `Pay your ₦${Number(cert.pendingPenaltyNgn).toLocaleString(
            "en-NG"
          )} penalty fee on School Fees before sitting this exam.`,
      },
      networkOrHtmlFallback: true,
    };
  }
  if (!evaluation.allModulesDone && roleHeader !== "SUPERADMIN") {
    return {
      ok: false,
      status: 403,
      data: {
        message: `Complete all ${evaluation.totalModuleCount} subjects in ${tierDef.title} before taking the exam.`,
      },
      networkOrHtmlFallback: true,
    };
  }
  if (evaluation.inCooldown && roleHeader !== "SUPERADMIN") {
    return {
      ok: false,
      status: 423,
      data: {
        message: `${COOLDOWN_HOURS}-Hour Retake Wait: Try again in ${formatCooldownRemaining(
          evaluation.cooldownRemainingMs
        )}.`,
      },
      networkOrHtmlFallback: true,
    };
  }

  const questions = TIERED_ACADEMY_QUESTIONS.filter((q) => q.tierId === tierId);
  let correctCount = 0;
  const topicStats: Record<string, { label: string; correct: number; total: number }> = {};
  const breakdown = questions.map((q) => {
    const selectedKey = String(answers[q.id] || "").toUpperCase();
    const isCorrect = selectedKey === q.correctOptionKey;
    if (isCorrect) correctCount += 1;
    const tKey = q.topicLabel || q.courseId;
    if (!topicStats[tKey]) topicStats[tKey] = { label: tKey, correct: 0, total: 0 };
    topicStats[tKey].total += 1;
    if (isCorrect) topicStats[tKey].correct += 1;
    return {
      questionId: q.id,
      topicLabel: tKey,
      selectedKey,
      correctOptionKey: q.correctOptionKey,
      isCorrect,
      rationale: q.rationale,
    };
  });

  const domainSummary = Object.values(topicStats).map((t) => ({
    topic: t.label,
    correct: t.correct,
    total: t.total,
    pct: Math.round((t.correct / Math.max(1, t.total)) * 100),
  }));

  const scorePct = Math.round((correctCount / Math.max(1, questions.length)) * 100);
  const passed = scorePct >= tierDef.passMarkPct;
  const attemptedAtIso = new Date(nowMs).toISOString();
  const attemptedAtWat = formatWatDateTime(nowMs);
  let cooldownUntilIso: string | null = null;
  let mintedCertificate: MintedAcademyCertificate | null =
    cert.certificates?.[tierId] || null;

  if (passed) {
    if (!cert.passedTiers.includes(tierId)) cert.passedTiers.push(tierId);
    cert.highestCertifiedLevel = Math.max(
      cert.highestCertifiedLevel || 0,
      tierDef.tierNumber
    ) as 0 | 1 | 2 | 3 | 4;
    delete cert.cooldowns[tierId];
    if (!cert.earnedBadges.includes(tierDef.badgeCode)) {
      cert.earnedBadges.push(tierDef.badgeCode);
    }
    if (tierId === "TIER_1") {
      if (!cert.unlockedTiers.includes("TIER_2")) cert.unlockedTiers.push("TIER_2");
      if (cert.currentRank === "NCA") cert.currentRank = "PCA";
    } else if (tierId === "TIER_2") {
      if (!cert.unlockedTiers.includes("TIER_3")) cert.unlockedTiers.push("TIER_3");
      if (["NCA", "PCA", "HCA_I"].includes(cert.currentRank as string)) cert.currentRank = "HCA";
    } else if (tierId === "TIER_3") {
      if (!cert.unlockedTiers.includes("TIER_4")) cert.unlockedTiers.push("TIER_4");
      if (cert.currentRank !== "SCA_II") cert.currentRank = "SCA_I";
    } else if (tierId === "TIER_4") {
      cert.currentRank = "SCA_II";
    }

    const certId = mintedCertificate?.certId || mintLocalCertificateId(tierDef.tierCode);
    mintedCertificate = {
      certId,
      tierId,
      levelNumber: tierDef.tierNumber,
      tierCode: tierDef.tierCode,
      title: tierDef.title,
      learnerName: cert.caregiverName || cert.userId,
      userId: cert.userId,
      userType: cert.userType,
      scorePct: Math.max(scorePct, mintedCertificate?.scorePct || 0),
      passMarkPct: tierDef.passMarkPct,
      issuedAtIso: attemptedAtIso,
      issuedAtWat: attemptedAtWat,
      verificationUrl: `/verify-certificate?ref=${encodeURIComponent(certId)}`,
    };
    cert.certificates = {
      ...(cert.certificates || {}),
      [tierId]: mintedCertificate,
    };
  } else {
    cooldownUntilIso = new Date(nowMs + COOLDOWN_MS).toISOString();
    cert.cooldowns[tierId] = cooldownUntilIso;
    if (roleHeader !== "SUPERADMIN") {
      cert.pendingPenaltyNgn = EXAM_RETAKE_PENALTY_NGN;
      cert.penaltyType = "EXAM_RETAKE";
      cert.penaltyTierId = tierId;
      cert.penaltyReason = `Exam retake fee after scoring ${scorePct}% on ${tierDef.title} (pass mark ${tierDef.passMarkPct}%). Pay ₦${EXAM_RETAKE_PENALTY_NGN.toLocaleString(
        "en-NG"
      )} on School Fees to clear the 24h wait.`;
    }
  }

  cert.recentAttempts = [
    {
      attemptId: `ATT-${nowMs}`,
      tierId,
      scorePct,
      passed,
      attemptedAtIso,
      attemptedAtWat,
      cooldownUntilIso,
    },
    ...(cert.recentAttempts || []),
  ].slice(0, 20);

  await syncCertRecordToFirestore(cert);

  return {
    ok: true,
    status: 200,
    data: {
      success: true,
      tierId,
      scorePct,
      passMarkPct: tierDef.passMarkPct,
      passed,
      cooldownUntilIso,
      pendingPenaltyNgn: cert.pendingPenaltyNgn || 0,
      mintedCertificate,
      domainSummary,
      breakdown,
      certification: cert,
      message: passed
        ? `Passed ${tierDef.title} at ${scorePct}%! Certificate ${mintedCertificate?.certId} issued and next level unlocked.`
        : `Score ${scorePct}% did not reach the ${tierDef.passMarkPct}% pass mark. A ₦${EXAM_RETAKE_PENALTY_NGN.toLocaleString(
            "en-NG"
          )} retake penalty fee applies.`,
    },
    networkOrHtmlFallback: true,
  };
}

interface StoredPreviewPayment {
  reference: string;
  userId: string;
  tierId: string;
  paymentType: "LEVEL" | "FULL_PROGRAM" | "PENALTY";
  levelNumber: number;
  amountNgn: number;
  studyPace?: LearnerStudyPace | null;
  status: "PENDING" | "PAID";
}

function readPreviewPayments(): Record<string, StoredPreviewPayment> {
  try {
    return JSON.parse(localStorage.getItem(PREVIEW_PAYMENTS_STORAGE_KEY) || "{}") || {};
  } catch {
    return {};
  }
}

function writePreviewPayments(map: Record<string, StoredPreviewPayment>) {
  try {
    localStorage.setItem(PREVIEW_PAYMENTS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export async function initializeTuitionWithFallback(payload: {
  userId: string;
  tierId: string;
  paymentType?: "LEVEL" | "FULL_PROGRAM" | "PENALTY";
  studyPace?: LearnerStudyPace;
  email?: string;
  learnerName?: string;
  userType?: AcademyUserType;
  returnPath?: string;
  referralHandle?: string;
}) {
  const effectiveReferralHandle = normalizeReferralHandle(
    payload.referralHandle || getStoredReferralAttribution()?.handle || ""
  );
  const requestPayload = {
    ...payload,
    referralHandle: effectiveReferralHandle || undefined,
  };
  const apiRes = await fetchJsonSafe<any>("/api/academy/tuition/initialize", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(requestPayload),
  });
  if (!apiRes.networkOrHtmlFallback && apiRes.data) {
    return apiRes;
  }

  const cert = await loadOrCreateCertRecord(payload.userId, {
    name: payload.learnerName,
    userType: payload.userType,
  });
  const paymentType =
    payload.paymentType ||
    (payload.tierId === "FULL_PROGRAM"
      ? "FULL_PROGRAM"
      : payload.tierId === "PENALTY"
      ? "PENALTY"
      : "LEVEL");

  let amountNgn = 0;
  let tierIdForRecord = payload.tierId;
  let levelNumber = 0;
  let titleForCheckout = "";

  if (paymentType === "FULL_PROGRAM") {
    const balance = getFullProgramBalanceNgn(cert);
    if (balance.allLevelsPaid || balance.remainingBalanceNgn <= 0) {
      return {
        ok: true,
        status: 200,
        data: {
          success: true,
          alreadyPaid: true,
          message: "Full 4-level tuition (₦240,000) is already covered.",
          certification: cert,
        },
        networkOrHtmlFallback: true,
      };
    }
    amountNgn = balance.remainingBalanceNgn;
    tierIdForRecord = "FULL_PROGRAM";
    titleForCheckout = "Full 4-Level School Tuition";
  } else if (paymentType === "PENALTY") {
    const pen = Math.max(0, Number(cert.pendingPenaltyNgn || 0));
    if (pen <= 0) {
      return {
        ok: false,
        status: 400,
        data: { message: "You have no pending penalty fee right now." },
        networkOrHtmlFallback: true,
      };
    }
    amountNgn = pen;
    tierIdForRecord = "PENALTY";
    levelNumber = 99;
    titleForCheckout = "Academy Penalty Fee Clearance";
  } else {
    const tierDef = ACADEMY_TIERS.find((t) => t.tierId === payload.tierId);
    if (!tierDef) {
      return {
        ok: false,
        status: 400,
        data: { message: "Valid level selection is required." },
        networkOrHtmlFallback: true,
      };
    }
    const evaluation = getTierAccessEvaluation(tierDef.tierId, cert, Date.now());
    if (!evaluation.prerequisiteMet) {
      return {
        ok: false,
        status: 403,
        data: {
          message:
            evaluation.blockers[0] || "Complete the previous level before unlocking this level.",
        },
        networkOrHtmlFallback: true,
      };
    }
    if (evaluation.tuitionPaid) {
      return {
        ok: true,
        status: 200,
        data: {
          success: true,
          alreadyPaid: true,
          message: `${tierDef.title} tuition is already unlocked.`,
          certification: cert,
        },
        networkOrHtmlFallback: true,
      };
    }
    amountNgn = tierDef.publicTuitionNgn;
    tierIdForRecord = tierDef.tierId;
    levelNumber = tierDef.tierNumber;
    titleForCheckout = tierDef.title;
  }

  const originalAmountNgn = amountNgn;
  const referralDiscountNgn =
    effectiveReferralHandle &&
    payload.userType !== "STAFF" &&
    paymentType !== "PENALTY" &&
    amountNgn > 0
      ? Math.round(amountNgn * 0.05)
      : 0;
  const finalAmountNgn = Math.max(0, amountNgn - referralDiscountNgn);

  const reference = `VACS-ACA-${tierIdForRecord}-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;

  const map = readPreviewPayments();
  map[reference] = {
    reference,
    userId: payload.userId,
    tierId: tierIdForRecord,
    paymentType,
    levelNumber,
    amountNgn: finalAmountNgn,
    studyPace: payload.studyPace || null,
    status: "PENDING",
  };
  writePreviewPayments(map);

  return {
    ok: true,
    status: 200,
    data: {
      success: true,
      mode: "PREVIEW_CHECKOUT",
      reference,
      originalAmountNgn,
      referralDiscountNgn,
      referredByHandle: referralDiscountNgn > 0 ? effectiveReferralHandle : null,
      amountNgn: finalAmountNgn,
      tierId: tierIdForRecord,
      paymentType,
      levelNumber,
      tierTitle: titleForCheckout,
      studyPace: payload.studyPace || null,
    },
    networkOrHtmlFallback: true,
  };
}

export async function verifyTuitionWithFallback(payload: {
  userId: string;
  reference: string;
  confirmPreview?: boolean;
}) {
  const apiRes = await fetchJsonSafe<any>("/api/academy/tuition/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!apiRes.networkOrHtmlFallback && apiRes.data) {
    if (apiRes.ok && apiRes.data.certification) {
      await syncCertRecordToFirestore(apiRes.data.certification);
    }
    return apiRes;
  }

  const map = readPreviewPayments();
  const row = map[payload.reference];
  if (!row || row.userId !== payload.userId) {
    return {
      ok: false,
      status: 404,
      data: { message: "No matching tuition checkout reference found for this learner." },
      networkOrHtmlFallback: true,
    };
  }
  if (!payload.confirmPreview) {
    return {
      ok: false,
      status: 402,
      data: { message: "Payment verification confirmation is required." },
      networkOrHtmlFallback: true,
    };
  }

  const cert = await loadOrCreateCertRecord(payload.userId);
  const nowIso = new Date().toISOString();
  if (row.paymentType === "FULL_PROGRAM" || row.tierId === "FULL_PROGRAM") {
    cert.paidLevels = [1, 2, 3, 4];
    cert.fullTuitionPaid = true;
    if (!cert.unlockedTiers.includes("TIER_1")) cert.unlockedTiers.push("TIER_1");
    if (row.studyPace) cert.studyPace = row.studyPace;
  } else if (row.paymentType === "PENALTY" || row.tierId === "PENALTY") {
    cert.totalPenaltiesPaidNgn = Number(cert.totalPenaltiesPaidNgn || 0) + row.amountNgn;
    if (cert.penaltyTierId && cert.cooldowns?.[cert.penaltyTierId]) {
      delete cert.cooldowns[cert.penaltyTierId];
    }
    if (cert.penaltyType === "EXPRESS_LATE_WINDOW" && cert.subjectProgress) {
      for (const k of Object.keys(cert.subjectProgress)) {
        const p = cert.subjectProgress[k];
        if (p && !p.completedAtIso && p.startedAtIso) p.startedAtIso = nowIso;
      }
    }
    cert.pendingPenaltyNgn = 0;
    cert.penaltyType = null;
    cert.penaltyTierId = null;
    cert.penaltyReason = null;
  } else {
    const lvl = Number(row.levelNumber) as AcademyTierNumber;
    const tid = row.tierId as AcademyTierId;
    if ([1, 2, 3, 4].includes(lvl) && !cert.paidLevels.includes(lvl)) {
      cert.paidLevels.push(lvl);
    }
    if (tid && !cert.unlockedTiers.includes(tid)) {
      cert.unlockedTiers.push(tid);
    }
    if (row.studyPace) cert.studyPace = row.studyPace;
  }

  row.status = "PAID";
  map[payload.reference] = row;
  writePreviewPayments(map);
  await syncCertRecordToFirestore(cert);

  return {
    ok: true,
    status: 200,
    data: {
      success: true,
      reference: payload.reference,
      amountNgn: row.amountNgn,
      tierId: row.tierId,
      paymentType: row.paymentType,
      certification: cert,
      message: `Tuition of ₦${Number(row.amountNgn).toLocaleString(
        "en-NG"
      )} confirmed. Your classroom is now unlocked!`,
    },
    networkOrHtmlFallback: true,
  };
}

export async function updateStudyPaceWithFallback(
  userId: string,
  studyPace: LearnerStudyPace
) {
  const apiRes = await fetchJsonSafe<any>(
    `/api/academy/study-pace/${encodeURIComponent(userId)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studyPace }),
    }
  );
  if (apiRes.status === 400 && apiRes.data?.error === "INVALID_STUDY_PACE") {
    return apiRes;
  }

  const cert = await loadOrCreateCertRecord(userId);
  cert.studyPace = studyPace;
  await syncCertRecordToFirestore(cert);

  return {
    ok: true,
    status: 200,
    data: {
      success: true,
      studyPace,
      certification: cert,
      message:
        studyPace === "EXPRESS_TWO_DAY"
          ? "Express Study Pace active: subjects unlock every 2 days."
          : "Standard 3–4 Month Pace active: subjects unlock every 5 days.",
    },
    networkOrHtmlFallback: !apiRes.ok,
  };
}

export async function loadProgressWithFallback(
  userId: string,
  defaultFactory: (uid: string) => CaregiverAcademyProgress
): Promise<CaregiverAcademyProgress> {
  const apiRes = await fetchJsonSafe<{ progress?: Partial<CaregiverAcademyProgress> }>(
    `/api/academy/progress/${encodeURIComponent(userId)}`,
    { cache: "no-store" }
  );
  if (apiRes.ok && apiRes.data?.progress) {
    const merged = { ...defaultFactory(userId), ...apiRes.data.progress };
    try {
      localStorage.setItem(`${PROGRESS_STORAGE_PREFIX}${userId}`, JSON.stringify(merged));
    } catch {
      // ignore
    }
    return merged;
  }

  try {
    const raw = localStorage.getItem(`${PROGRESS_STORAGE_PREFIX}${userId}`);
    if (raw) {
      return { ...defaultFactory(userId), ...JSON.parse(raw) };
    }
  } catch {
    // ignore
  }
  return defaultFactory(userId);
}

export function saveProgressWithFallback(
  userId: string,
  progress: CaregiverAcademyProgress
): void {
  try {
    localStorage.setItem(`${PROGRESS_STORAGE_PREFIX}${userId}`, JSON.stringify(progress));
  } catch {
    // ignore
  }
  fetch(`/api/academy/progress/${encodeURIComponent(userId)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(progress),
  }).catch(() => {});
}

export async function loadCertificationQueueWithFallback() {
  const apiRes = await fetchJsonSafe<{ records?: any[] }>(
    "/api/academy/certifications",
    { cache: "no-store" }
  );
  if (apiRes.ok && Array.isArray(apiRes.data?.records)) {
    return apiRes.data.records;
  }

  if (!auth.currentUser) return [];
  try {
    const snap = await getDocs(collection(db, "user_certifications"));
    const nowMs = Date.now();
    return snap.docs.map((d) => {
      const cert = mergeCertRecords(d.data() as UserCertificationRecord, null, d.id);
      return {
        certification: cert,
        tierStatuses: ACADEMY_TIERS.map((t) => ({
          tierId: t.tierId,
          title: t.title,
          ...getTierAccessEvaluation(t.tierId, cert, nowMs),
        })),
      };
    });
  } catch {
    return [];
  }
}

export async function promoteLearnerWithFallback(
  reviewerRoleHeader: string,
  payload: Record<string, any>
) {
  const apiRes = await fetchJsonSafe<any>("/api/academy/certifications/promote", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-vacs-role": reviewerRoleHeader,
    },
    body: JSON.stringify(payload),
  });
  if (!apiRes.networkOrHtmlFallback && apiRes.data) {
    if (apiRes.ok && apiRes.data.certification) {
      await syncCertRecordToFirestore(apiRes.data.certification);
    }
    return apiRes;
  }

  const targetUserId = String(payload.userId || "").trim();
  if (!targetUserId) {
    return {
      ok: false,
      status: 400,
      data: { message: "Learner userId is required." },
      networkOrHtmlFallback: true,
    };
  }

  const cert = await loadOrCreateCertRecord(targetUserId);
  const action = String(payload.action || "").toUpperCase();
  let message = "Learner record updated.";

  if (action === "WAIVE_TUITION") {
    const lvl = Number(payload.waiveTierNumber) as AcademyTierNumber;
    if ([1, 2, 3, 4].includes(lvl)) {
      if (!cert.paidLevels.includes(lvl)) cert.paidLevels.push(lvl);
      const tierId = `TIER_${lvl}` as AcademyTierId;
      if (!cert.unlockedTiers.includes(tierId)) cert.unlockedTiers.push(tierId);
      message = `Level ${lvl} school fee waived for ${cert.caregiverName || targetUserId}.`;
    }
  } else if (action === "WAIVE_PENALTY") {
    cert.pendingPenaltyNgn = 0;
    cert.penaltyType = null;
    cert.penaltyTierId = null;
    cert.penaltyReason = null;
    message = `Penalty fee waived for ${cert.caregiverName || targetUserId}.`;
  } else if (action === "ADVANCE_SUBJECT_WEEK" && payload.advanceCourseId) {
    cert.subjectUnlockOverrides = {
      ...(cert.subjectUnlockOverrides || {}),
      [String(payload.advanceCourseId)]: true,
    };
    message = "Next weekly subject unlocked early.";
  } else if (action === "APPROVE_TIER_3") {
    cert.tier3PromotionApproved = true;
    cert.promotionApprovedBy = payload.reviewerName || reviewerRoleHeader;
    cert.promotionApprovedAtIso = new Date().toISOString();
    message = "Level 3 field promotion approved.";
  } else if (action === "APPROVE_TIER_4") {
    cert.tier4PromotionApproved = true;
    cert.promotionApprovedBy = payload.reviewerName || reviewerRoleHeader;
    cert.promotionApprovedAtIso = new Date().toISOString();
    message = "Level 4 field promotion approved.";
  } else if (action === "RN_SIGNOFF_TIER_4") {
    cert.rnSignOffTier4 = true;
    cert.promotionApprovedBy = payload.reviewerName || reviewerRoleHeader;
    cert.promotionApprovedAtIso = new Date().toISOString();
    message = "RN final Level 4 sign-off saved.";
  } else if (action === "UPDATE_METRICS") {
    if (payload.verifiedShiftsCount !== undefined) {
      cert.verifiedShiftsCount = Math.max(0, Number(payload.verifiedShiftsCount));
    }
    if (payload.criticalInfractions !== undefined) {
      cert.criticalInfractions = Math.max(0, Number(payload.criticalInfractions));
    }
    if (payload.resetCooldownTierId) {
      delete cert.cooldowns[payload.resetCooldownTierId as AcademyTierId];
    }
    message = "Metrics updated.";
  }

  await syncCertRecordToFirestore(cert, { includeStaffFields: true });
  return {
    ok: true,
    status: 200,
    data: { success: true, certification: cert, message },
    networkOrHtmlFallback: true,
  };
}

export async function saveExamSettingsWithFallback(
  roleHeader: string,
  settingsPatch: Partial<AcademyExamSettingsClient> & { updatedBy?: string }
) {
  const apiRes = await fetchJsonSafe<{ settings?: Partial<AcademyExamSettingsClient> }>(
    "/api/academy/exam-settings",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-vacs-role": roleHeader,
      },
      body: JSON.stringify(settingsPatch),
    }
  );
  if (apiRes.ok && apiRes.data?.settings) {
    const merged = { ...DEFAULT_EXAM_SETTINGS, ...apiRes.data.settings };
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // ignore
    }
    return { ok: true, settings: merged };
  }

  if (apiRes.networkOrHtmlFallback) {
    const merged: AcademyExamSettingsClient = {
      ...readLocalSettings(),
      ...settingsPatch,
    };
    if (merged.pacingMode === "FOUR_MONTH") merged.daysPerSubject = 5;
    else if (merged.pacingMode === "ACCELERATED") merged.daysPerSubject = 2;
    else if (merged.pacingMode === "FLEXIBLE") merged.daysPerSubject = 0;

    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // ignore
    }
    return { ok: true, settings: merged };
  }

  return { ok: false, settings: null };
}

export async function verifyMintedCertificateWithFallback(
  query: string
): Promise<MintedAcademyCertificate | null> {
  const clean = query.trim().toLowerCase();
  if (!clean) return null;

  const apiRes = await fetchJsonSafe<{ found?: boolean; certificate?: MintedAcademyCertificate }>(
    `/api/academy/certificates/verify/${encodeURIComponent(query.trim())}`,
    { cache: "no-store" }
  );
  if (apiRes.ok && apiRes.data?.found && apiRes.data?.certificate) {
    return apiRes.data.certificate;
  }

  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(CERT_STORAGE_PREFIX)) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as UserCertificationRecord;
      const certs = Object.values(parsed?.certificates || {});
      for (const c of certs) {
        if (c && c.certId && c.certId.toLowerCase() === clean) {
          return c;
        }
      }
    }
  } catch {
    // ignore storage errors
  }

  return null;
}

const PRACTICAL_SHIFTS_PREFIX = "vacs_practical_shifts_v1_";

export async function loadPracticalShiftsWithFallback(userId: string): Promise<any[]> {
  const res = await fetchJsonSafe<{ bookings?: any[] }>(
    `/api/academy/practical-shifts?userId=${encodeURIComponent(userId)}`,
    { cache: "no-store" }
  );
  if (res.ok && Array.isArray(res.data?.bookings)) {
    try {
      localStorage.setItem(
        `${PRACTICAL_SHIFTS_PREFIX}${userId}`,
        JSON.stringify(res.data.bookings)
      );
    } catch {
      // ignore
    }
    return res.data.bookings;
  }
  try {
    const raw = localStorage.getItem(`${PRACTICAL_SHIFTS_PREFIX}${userId}`);
    return raw ? JSON.parse(raw) || [] : [];
  } catch {
    return [];
  }
}

export async function bookPracticalShiftWithFallback(payload: {
  userId: string;
  studentName: string;
  sessionId: string;
  sessionTitle: string;
  hub: string;
  preferredDate: string;
  timeWindow: string;
  phone: string;
  notes: string;
}) {
  const res = await fetchJsonSafe<any>("/api/academy/practical-shifts/book", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (res.ok) {
    return { ok: true, booking: res.data?.booking || null };
  }
  if (!res.networkOrHtmlFallback && res.status === 400) {
    return { ok: false, error: res.data?.error || "Could not complete booking right now." };
  }

  try {
    const raw = localStorage.getItem(`${PRACTICAL_SHIFTS_PREFIX}${payload.userId}`);
    const existing: any[] = raw ? JSON.parse(raw) || [] : [];
    const newBooking = {
      id: `PRAC-${Date.now()}`,
      user_id: payload.userId,
      student_name: payload.studentName,
      session_id: payload.sessionId,
      session_title: payload.sessionTitle,
      hub: payload.hub,
      preferred_date: payload.preferredDate,
      time_window: payload.timeWindow,
      phone: payload.phone,
      notes: payload.notes,
      status: "SCHEDULED",
      created_at: new Date().toISOString(),
    };
    const updated = [newBooking, ...existing];
    localStorage.setItem(`${PRACTICAL_SHIFTS_PREFIX}${payload.userId}`, JSON.stringify(updated));
    return { ok: true, booking: newBooking };
  } catch {
    return { ok: false, error: "Could not save booking locally." };
  }
}

export async function cancelPracticalShiftWithFallback(
  userId: string,
  bookingId: string
): Promise<boolean> {
  const res = await fetchJsonSafe<any>(
    `/api/academy/practical-shifts/${encodeURIComponent(bookingId)}/status`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "CANCELLED" }),
    }
  );
  try {
    const raw = localStorage.getItem(`${PRACTICAL_SHIFTS_PREFIX}${userId}`);
    const existing: any[] = raw ? JSON.parse(raw) || [] : [];
    const updated = existing.map((b) =>
      b.id === bookingId ? { ...b, status: "CANCELLED" } : b
    );
    localStorage.setItem(`${PRACTICAL_SHIFTS_PREFIX}${userId}`, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return res.ok || res.networkOrHtmlFallback;
}


