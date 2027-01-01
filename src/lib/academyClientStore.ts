import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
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
  getDailyChapterStatus,
  getFullProgramBalanceNgn,
  getTierAccessEvaluation,
  normalizeAcademyUserType,
  normalizeChapterStudyPace,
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
import {
  createDefaultIndividualPlan,
  deriveIndividualProgressPct,
  deriveTrainingTrackerStatus,
  evaluateFastTrackCertificationGate,
  getPrimaryJoiningDate,
  getTargetCompletionDate,
  getTrainingStartDate,
  normalizeLearningPace,
  PACE_LABELS,
  type AcademyTimelineEvent,
  type IndividualClassAssignment,
  type IndividualLearningPace,
  type IndividualScheduledExam,
  type LearnerIndividualPlanProfile,
  type StaffTrainingDates,
  type StudentTrainingDates,
  type TrainingTrackerStatus,
} from "./academyIndividualPlan";
import {
  DEFAULT_ACADEMY_POLICY_SETTINGS,
  DEFAULT_PROGRAMME_POLICIES,
  evaluateProgrammeCertificateEligibility,
  type AcademyAnnouncement,
  type AcademyApplication,
  type AcademyAssignment,
  type AcademyAttendanceRecord,
  type AcademyAuditEntry,
  type AcademyCohort,
  type AcademyInstructor,
  type AcademyMessage,
  type AcademyPolicySettings,
  type AcademySession,
  type AcademySubmission,
  type CertificateEligibilityEvaluation,
  type LearnerLifecycleStage,
  type ProgrammeCode,
} from "./academyFramework";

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
  daysPerSubject: 1,
  windowNote:
    "Default pace: 1 new chapter per day. Switch to 5 chapters/day or Unlimited Pace anytime.",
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
    studyPace: "ONE_CHAPTER_DAY",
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
    studyPace: normalizeChapterStudyPace(newer.studyPace, newer.learningPace),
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
      studyPace: normalizeChapterStudyPace(cert.studyPace, cert.learningPace),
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
      dailyChapterReads: cert.dailyChapterReads || {},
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
      learnerStudyPace: normalizeChapterStudyPace(cert.studyPace, cert.learningPace),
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
  if (auth.currentUser?.uid === userId && auth.currentUser?.email) {
    qs.set("email", auth.currentUser.email);
  }
  if (auth.currentUser?.uid === userId && auth.currentUser?.email) {
    qs.set("email", auth.currentUser.email);
  }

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
    chapterReadTimestamps: {},
    practicePassed: false,
    startedAtIso: new Date(nowMs).toISOString(),
  };
  const alreadyRead = (curr.chaptersRead || []).includes(chapterId);
  const dailyStatus = getDailyChapterStatus(cert, nowMs);

  if (!alreadyRead && dailyStatus.limitReached) {
    return {
      ok: false,
      status: 429,
      data: {
        error: "DAILY_CHAPTER_LIMIT_REACHED",
        dailyStatus,
        message: `Daily pace limit reached (${dailyStatus.chaptersReadToday} of ${dailyStatus.chaptersPerDay} chapter${
          dailyStatus.chaptersPerDay === 1 ? "" : "s"
        } read today under ${dailyStatus.paceLabel}). Come back tomorrow or switch your pace to 5 Chapters / Day or Unlimited Pace.`,
      },
      networkOrHtmlFallback: true,
    };
  }

  const nowIso = new Date(nowMs).toISOString();
  const nextChapters = Array.from(new Set([...(curr.chaptersRead || []), chapterId]));
  const nextTimestamps = {
    ...(curr.chapterReadTimestamps || {}),
    ...(!alreadyRead ? { [chapterId]: nowIso } : {}),
  };
  cert.subjectProgress = {
    ...(cert.subjectProgress || {}),
    [courseId]: {
      ...curr,
      startedAtIso: curr.startedAtIso || nowIso,
      chaptersRead: nextChapters,
      chapterReadTimestamps: nextTimestamps,
    },
  };
  if (!alreadyRead) {
    const existingToday = Array.isArray(cert.dailyChapterReads?.[dailyStatus.dateKeyWat])
      ? cert.dailyChapterReads![dailyStatus.dateKeyWat]
      : [];
    cert.dailyChapterReads = {
      ...(cert.dailyChapterReads || {}),
      [dailyStatus.dateKeyWat]: Array.from(
        new Set([...existingToday, `${courseId}:${chapterId}`])
      ),
    };
  }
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
      )} under your ${effectivePace.paceLabel} study pace.`;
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
  const headers = await getBearerHeaders(
    reviewerRoleHeader ? { "x-vacs-role": reviewerRoleHeader } : undefined
  );
  const apiRes = await fetchJsonSafe<any>(
    `/api/academy/tier-exam/submit/${encodeURIComponent(userId)}`,
    {
      method: "POST",
      headers,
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

  const normalizedPace = normalizeChapterStudyPace(studyPace);
  const cert = await loadOrCreateCertRecord(userId);
  cert.studyPace = normalizedPace;
  cert.learningPace =
    normalizedPace === "UNLIMITED_PACE"
      ? "UNLIMITED"
      : normalizedPace === "FIVE_CHAPTERS_DAY"
      ? "FAST_TRACK"
      : "STANDARD";
  await syncCertRecordToFirestore(cert);

  return {
    ok: true,
    status: 200,
    data: {
      success: true,
      studyPace: normalizedPace,
      certification: cert,
      message:
        normalizedPace === "UNLIMITED_PACE"
          ? "Unlimited Pace active: study as many chapters per day as you like."
          : normalizedPace === "FIVE_CHAPTERS_DAY"
          ? "Fast Pace active: up to 5 new chapters unlock each day."
          : "Default Daily Pace active: 1 new chapter unlocks each day.",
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

type EnrichedCertQueueItem = {
  certification: UserCertificationRecord;
  tierStatuses: TierStatusResponseClient[];
  meta?: {
    email?: string | null;
    staffRole?: string | null;
    dateJoined?: string | null;
  };
};

async function loadCertificationQueueDetailed(): Promise<{
  items: EnrichedCertQueueItem[];
  firestoreError: string | null;
}> {
  const headers = await getBearerHeaders();
  const apiRes = await fetchJsonSafe<{ records?: any[]; message?: string }>(
    "/api/academy/certifications",
    { cache: "no-store", headers }
  );
  const apiRecords =
    apiRes.ok && Array.isArray(apiRes.data?.records) ? apiRes.data.records : [];

  if (!auth.currentUser) {
    return { items: apiRecords, firestoreError: null };
  }

  let firestoreError: string | null = null;
  const captureFsErr = (label: string) => (err: any) => {
    const code = String(err?.code || "").toLowerCase();
    const msg = String(err?.message || "Firestore read failed");
    if (!firestoreError && (code.includes("permission") || label === "users" || label === "certifications")) {
      firestoreError = `${label}: ${msg}`;
    }
    return null;
  };

  try {
    const [certSnap, usersSnap, academyAppsSnap, staffAppsSnap] = await Promise.all([
      getDocs(collection(db, "user_certifications")).catch(captureFsErr("certifications")),
      getDocs(collection(db, "users")).catch(captureFsErr("users")),
      getDocs(collection(db, "academy_applications")).catch(() => null),
      getDocs(collection(db, "applications")).catch(() => null),
    ]);
    const nowMs = Date.now();
    const certMap = new Map<string, UserCertificationRecord>();
    const metaMap = new Map<
      string,
      { email?: string | null; staffRole?: string | null; dateJoined?: string | null }
    >();
    const emailToCanonicalUid = new Map<string, string>();

    const staffRoles = new Set([
      "CAREGIVER",
      "STAFF",
      "RN",
      "INSTRUCTOR",
      "ACADEMY_INSTRUCTOR",
      "HR",
      "ADMIN",
      "HM",
      "HEAD_MASTER",
      "COORDINATOR",
      "SUPERVISOR",
    ]);
    const eligibleRoles = new Set([
      "ACADEMY_STUDENT",
      "STUDENT",
      "PUBLIC",
      ...staffRoles,
    ]);

    // 1. Seed canonical UIDs and user metadata from Firestore `users`
    if (usersSnap) {
      usersSnap.docs.forEach((d) => {
        const u = d.data() as any;
        const cleanEmail = String(u.email || "").trim().toLowerCase();
        const uid = String(u.uid || d.id).trim();
        if (!uid) return;
        if (u.isSuper === true || cleanEmail === "princewill.iwuoha@gmail.com" || uid === "admin-1") {
          return;
        }
        const role = String(u.role || "").toUpperCase().trim();
        const isUserTypeStaff = String(u.userType || "").toUpperCase().trim() === "STAFF";
        if (!eligibleRoles.has(role) && !isUserTypeStaff) return;
        if (cleanEmail) emailToCanonicalUid.set(cleanEmail, uid);

        const isStaff = staffRoles.has(role) || isUserTypeStaff;
        const fullName = String(u.fullName || u.full_name || cleanEmail || uid).trim();
        metaMap.set(uid, {
          email: cleanEmail || null,
          staffRole: role || (isStaff ? "STAFF" : "ACADEMY_STUDENT"),
          dateJoined: String(u.createdAt || "").slice(0, 10) || null,
        });

        certMap.set(
          uid,
          createStarterCertRecord(uid, {
            name: fullName,
            rank: u.rank || u.requestedRank || u.tier || "NCA",
            userType: isStaff ? "STAFF" : "PUBLIC",
          })
        );
      });
    }

    // 2. Overlay SQLite API certification records (deduping email matches into canonical UID)
    for (const rec of apiRecords) {
      const apiCert = rec?.certification as UserCertificationRecord | undefined;
      if (!apiCert?.userId) continue;
      const apiEmail = String((rec as any)?.email || "")
        .trim()
        .toLowerCase();
      if (apiCert.userId === "admin-1" || apiEmail === "princewill.iwuoha@gmail.com") continue;
      const targetUid =
        (apiEmail && emailToCanonicalUid.get(apiEmail)) || apiCert.userId;
      if (apiEmail && !emailToCanonicalUid.has(apiEmail)) {
        emailToCanonicalUid.set(apiEmail, targetUid);
      }
      if (!metaMap.has(targetUid)) {
        metaMap.set(targetUid, {
          email: apiEmail || null,
          staffRole:
            (rec as any)?.staffRole ||
            (apiCert.userType === "STAFF" ? "STAFF" : "ACADEMY_STUDENT"),
          dateJoined: String(apiCert.enrolledAtIso || "").slice(0, 10) || null,
        });
      }
      const existing = certMap.get(targetUid) || null;
      certMap.set(
        targetUid,
        mergeCertRecords({ ...apiCert, userId: targetUid }, existing, targetUid, {
          name:
            existing?.caregiverName && existing.caregiverName !== targetUid
              ? existing.caregiverName
              : apiCert.caregiverName,
          userType: existing?.userType || apiCert.userType,
        })
      );
    }

    // 3. Overlay authoritative Firestore `user_certifications`
    if (certSnap) {
      certSnap.docs.forEach((d) => {
        const raw = d.data() as UserCertificationRecord;
        const uid = String(raw.userId || d.id).trim();
        if (!uid || uid === "admin-1") return;
        const existing = certMap.get(uid) || null;
        certMap.set(
          uid,
          mergeCertRecords({ ...raw, userId: uid }, existing, uid, {
            name:
              existing?.caregiverName && existing.caregiverName !== uid
                ? existing.caregiverName
                : raw.caregiverName,
            userType: existing?.userType || raw.userType,
          })
        );
      });
    }

    // 4. Include enrolled/approved Academy applicants even if no `users` doc exists yet
    if (academyAppsSnap) {
      academyAppsSnap.docs.forEach((d) => {
        const app = d.data() as any;
        const status = String(app.status || "").toUpperCase();
        if (!["ENROLLED", "APPROVED"].includes(status)) return;
        const cleanEmail = String(app.email || "").trim().toLowerCase();
        const uid =
          (cleanEmail && emailToCanonicalUid.get(cleanEmail)) ||
          String(app.applicantUid || d.id).trim();
        if (!uid) return;
        if (cleanEmail && !emailToCanonicalUid.has(cleanEmail)) {
          emailToCanonicalUid.set(cleanEmail, uid);
        }
        if (!metaMap.has(uid)) {
          metaMap.set(uid, {
            email: cleanEmail || null,
            staffRole: "ACADEMY_STUDENT",
            dateJoined: String(app.submittedAtIso || "").slice(0, 10) || null,
          });
        }
        if (!certMap.has(uid)) {
          certMap.set(
            uid,
            createStarterCertRecord(uid, {
              name: String(app.fullName || cleanEmail || uid),
              rank: String(app.programmeCode || "PCA"),
              userType: "PUBLIC",
            })
          );
        }
      });
    }

    // 5. Include approved staff applications not yet linked to a signed-in user doc
    if (staffAppsSnap) {
      staffAppsSnap.docs.forEach((d) => {
        const app = d.data() as any;
        const status = String(app.status || "").toUpperCase().trim();
        if (!["APPROVED", "ACTIVE", "HIRED", "ONBOARDED"].includes(status)) return;
        const cleanEmail = String(app.email || "").trim().toLowerCase();
        if (cleanEmail === "princewill.iwuoha@gmail.com") return;
        const appRole = String(app.role || app.desiredRole || "CAREGIVER").toUpperCase().trim();
        if (["CLIENT", "FAMILY", "FAMILY_MANAGER", "CARE_RECIPIENT"].includes(appRole)) return;
        const uid =
          (cleanEmail && emailToCanonicalUid.get(cleanEmail)) ||
          String(app.applicantUid || d.id).trim();
        if (!uid) return;
        if (cleanEmail && !emailToCanonicalUid.has(cleanEmail)) {
          emailToCanonicalUid.set(cleanEmail, uid);
        }
        if (!metaMap.has(uid)) {
          metaMap.set(uid, {
            email: cleanEmail || null,
            staffRole: appRole || "CAREGIVER",
            dateJoined: String(app.createdAt || app.createdAtIso || "").slice(0, 10) || null,
          });
        }
        if (!certMap.has(uid)) {
          certMap.set(
            uid,
            createStarterCertRecord(uid, {
              name: String(app.fullName || app.full_name || cleanEmail || uid),
              rank: String(app.rank || app.requestedRank || app.tier || "PCA"),
              userType: "STAFF",
            })
          );
        }
      });
    }

    return {
      items: Array.from(certMap.values()).map((cert) => ({
        certification: cert,
        tierStatuses: ACADEMY_TIERS.map((t) => ({
          ...t,
          ...getTierAccessEvaluation(t.tierId, cert, nowMs),
        })),
        meta: metaMap.get(cert.userId),
      })),
      firestoreError,
    };
  } catch (err: any) {
    return {
      items: apiRecords,
      firestoreError: err?.message || "Failed to load learner certifications from Firestore.",
    };
  }
}

export async function loadCertificationQueueWithFallback(): Promise<EnrichedCertQueueItem[]> {
  const { items } = await loadCertificationQueueDetailed();
  return items;
}

export async function promoteLearnerWithFallback(
  reviewerRoleHeader: string,
  payload: Record<string, any>
) {
  const headers = await getBearerHeaders({ "x-vacs-role": reviewerRoleHeader });
  const apiRes = await fetchJsonSafe<any>("/api/academy/certifications/promote", {
    method: "POST",
    headers,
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
  const headers = await getBearerHeaders({ "x-vacs-role": roleHeader });
  const apiRes = await fetchJsonSafe<{ settings?: Partial<AcademyExamSettingsClient> }>(
    "/api/academy/exam-settings",
    {
      method: "POST",
      headers,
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
    if (merged.pacingMode === "FOUR_MONTH") merged.daysPerSubject = 1;
    else if (merged.pacingMode === "ACCELERATED") merged.daysPerSubject = 0;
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

// ===========================================================================
// INDIVIDUAL LEARNING PLAN, CLASS ASSIGNMENT, EXAMS & TRACKER CLIENT STORE
// ===========================================================================
const INDIVIDUAL_PLANS_KEY = "vacs_academy_individual_plans_v1";
const INDIVIDUAL_CLASSES_KEY = "vacs_academy_individual_classes_v1";
const INDIVIDUAL_EXAMS_KEY = "vacs_academy_individual_exams_v1";
const INDIVIDUAL_TIMELINE_KEY = "vacs_academy_individual_timeline_v1";

export interface AcademyTrackerLearnerRow {
  userId: string;
  fullName: string;
  email?: string | null;
  learnerType: AcademyUserType;
  currentRank: string;
  programmeName: string;
  dateJoined: string | null;
  trainingStartDate: string | null;
  learningPace: IndividualLearningPace;
  assignedInstructorName: string | null;
  progressPct: number;
  nextClass: {
    id: string;
    lessonTitle: string;
    startDateIso: string;
    classFormat: IndividualClassAssignment["classFormat"];
  } | null;
  nextExam: {
    id: string;
    examTitle: string;
    examDate: string;
    examType: IndividualScheduledExam["examType"];
  } | null;
  targetCompletionDate: string | null;
  trainingStatus: TrainingTrackerStatus;
  plan: LearnerIndividualPlanProfile;
  certification: UserCertificationRecord;
  classAssignments: IndividualClassAssignment[];
  scheduledExams: IndividualScheduledExam[];
  timelineEvents: AcademyTimelineEvent[];
  practicalBookings: any[];
  fastTrackGate: ReturnType<typeof evaluateFastTrackCertificationGate>;
}

export interface IndividualLearnerPlanBundle {
  certification: UserCertificationRecord;
  plan: LearnerIndividualPlanProfile;
  classAssignments: IndividualClassAssignment[];
  scheduledExams: IndividualScheduledExam[];
  timelineEvents: AcademyTimelineEvent[];
  practicalBookings: any[];
  subjectStatusesByTier: Record<string, SubjectAccessEvaluation[]>;
  progressPct: number;
  trainingStatus: TrainingTrackerStatus;
  fastTrackGate: ReturnType<typeof evaluateFastTrackCertificationGate>;
}

async function getBearerHeaders(extra?: Record<string, string>): Promise<Record<string, string>> {
  const headers: Record<string, string> = { ...(extra || {}) };
  try {
    const token = await auth.currentUser?.getIdToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // ignore token lookup errors
  }
  return headers;
}

function readLocalMap<T>(key: string): Record<string, T> {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) || {} : {};
  } catch {
    return {};
  }
}

function writeLocalMap<T>(key: string, map: Record<string, T>): void {
  try {
    localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

function getPreviewPlan(
  userId: string,
  hints?: { fullName?: string; email?: string | null; learnerType?: AcademyUserType }
): LearnerIndividualPlanProfile {
  const map = readLocalMap<LearnerIndividualPlanProfile>(INDIVIDUAL_PLANS_KEY);
  if (map[userId]) return map[userId];
  const cert = readLocalCert(userId);
  const created = createDefaultIndividualPlan({
    userId,
    fullName: hints?.fullName || cert?.caregiverName || userId,
    email: hints?.email || null,
    learnerType: hints?.learnerType || cert?.userType || "PUBLIC",
    legacyStudyPace: cert?.studyPace || null,
  });
  map[userId] = created;
  writeLocalMap(INDIVIDUAL_PLANS_KEY, map);
  return created;
}

function savePreviewPlan(plan: LearnerIndividualPlanProfile): void {
  plan.updatedAtIso = new Date().toISOString();
  const map = readLocalMap<LearnerIndividualPlanProfile>(INDIVIDUAL_PLANS_KEY);
  map[plan.userId] = plan;
  writeLocalMap(INDIVIDUAL_PLANS_KEY, map);
  if (isValidFirestoreDocId(plan.userId) && auth.currentUser) {
    void setDoc(doc(db, "academy_learner_plans", plan.userId), plan, { merge: true }).catch(() => {});
  }
}

function appendPreviewTimeline(evt: Omit<AcademyTimelineEvent, "id">): AcademyTimelineEvent {
  const id = `EVT-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const full: AcademyTimelineEvent = { id, ...evt };
  const map = readLocalMap<AcademyTimelineEvent[]>(INDIVIDUAL_TIMELINE_KEY);
  map[full.learnerId] = [full, ...(map[full.learnerId] || [])].slice(0, 120);
  writeLocalMap(INDIVIDUAL_TIMELINE_KEY, map);
  if (auth.currentUser) {
    void setDoc(doc(db, "academy_timeline_events", id), full).catch(() => {});
  }
  return full;
}

export async function fetchAcademyTrackerWithFallback(): Promise<{
  ok: boolean;
  status: number;
  learners: (AcademyTrackerLearnerRow & { staffRole?: string | null })[];
  errorMessage?: string;
}> {
  const headers = await getBearerHeaders();
  const apiRes = await fetchJsonSafe<{ learners?: AcademyTrackerLearnerRow[]; message?: string }>(
    "/api/academy/tracker",
    { cache: "no-store", headers }
  );
  const apiLearners =
    apiRes.ok && Array.isArray(apiRes.data?.learners) ? apiRes.data.learners : [];

  if (!auth.currentUser) {
    if (apiRes.ok && Array.isArray(apiRes.data?.learners)) {
      return { ok: true, status: 200, learners: apiLearners };
    }
    return {
      ok: false,
      status: apiRes.status || 401,
      learners: [],
      errorMessage: apiRes.data?.message || "Please sign in to access Academy records.",
    };
  }

  // Merge API SQLite rows with live Firestore collections when authenticated
  const { items: queue, firestoreError } = await loadCertificationQueueDetailed();
  const classesMap = readLocalMap<IndividualClassAssignment[]>(INDIVIDUAL_CLASSES_KEY);
  const examsMap = readLocalMap<IndividualScheduledExam[]>(INDIVIDUAL_EXAMS_KEY);
  const timelineMap = readLocalMap<AcademyTimelineEvent[]>(INDIVIDUAL_TIMELINE_KEY);
  const remotePlansMap: Record<string, LearnerIndividualPlanProfile> = {};

  try {
    const [plansSnap, classesSnap, examsSnap, timelineSnap] = await Promise.all([
      getDocs(collection(db, "academy_learner_plans")).catch(() => null),
      getDocs(collection(db, "academy_class_assignments")).catch(() => null),
      getDocs(collection(db, "academy_scheduled_exams")).catch(() => null),
      getDocs(collection(db, "academy_timeline_events")).catch(() => null),
    ]);
    if (plansSnap) {
      plansSnap.docs.forEach((d) => {
        const p = d.data() as LearnerIndividualPlanProfile;
        remotePlansMap[p.userId || d.id] = p;
      });
    }
    if (classesSnap) {
      const grouped: Record<string, IndividualClassAssignment[]> = {};
      classesSnap.docs.forEach((d) => {
        const c = d.data() as IndividualClassAssignment;
        if (!grouped[c.learnerId]) grouped[c.learnerId] = [];
        grouped[c.learnerId].push(c);
      });
      Object.entries(grouped).forEach(([lid, list]) => {
        classesMap[lid] = list;
      });
    }
    if (examsSnap) {
      const grouped: Record<string, IndividualScheduledExam[]> = {};
      examsSnap.docs.forEach((d) => {
        const ex = d.data() as IndividualScheduledExam;
        if (!grouped[ex.learnerId]) grouped[ex.learnerId] = [];
        grouped[ex.learnerId].push(ex);
      });
      Object.entries(grouped).forEach(([lid, list]) => {
        examsMap[lid] = list;
      });
    }
    if (timelineSnap) {
      const grouped: Record<string, AcademyTimelineEvent[]> = {};
      timelineSnap.docs.forEach((d) => {
        const evt = { id: d.id, ...(d.data() as any) } as AcademyTimelineEvent;
        if (!grouped[evt.learnerId]) grouped[evt.learnerId] = [];
        grouped[evt.learnerId].push(evt);
      });
      Object.entries(grouped).forEach(([lid, list]) => {
        timelineMap[lid] = list.sort((a, b) =>
          (b.occurredAtIso || "").localeCompare(a.occurredAtIso || "")
        );
      });
    }
  } catch {
    // keep local fallback maps if Firestore read fails
  }

  const nowMs = Date.now();
  const apiById = new Map<string, AcademyTrackerLearnerRow>();
  const apiByEmail = new Map<string, AcademyTrackerLearnerRow>();
  for (const row of apiLearners) {
    apiById.set(row.userId, row);
    if (row.email) apiByEmail.set(row.email.trim().toLowerCase(), row);
  }

  const mergedRowsMap = new Map<string, AcademyTrackerLearnerRow & { staffRole?: string | null }>();

  for (const qItem of queue) {
    const cert = qItem.certification;
    const meta = qItem.meta;
    const normEmail = String(meta?.email || "").trim().toLowerCase();
    const apiMatch = apiById.get(cert.userId) || (normEmail ? apiByEmail.get(normEmail) : undefined);

    const plan =
      remotePlansMap[cert.userId] ||
      apiMatch?.plan ||
      getPreviewPlan(cert.userId, {
        fullName: cert.caregiverName,
        email: meta?.email || null,
        learnerType: cert.userType,
      });

    if (meta?.dateJoined) {
      if (plan.learnerType === "STAFF" && !plan.staffDates.vacsEmploymentJoiningDate) {
        plan.staffDates.vacsEmploymentJoiningDate = meta.dateJoined;
      } else if (plan.learnerType !== "STAFF" && !plan.studentDates.academyRegistrationDate) {
        plan.studentDates.academyRegistrationDate = meta.dateJoined;
      }
    }

    const classAssignments =
      (classesMap[cert.userId]?.length || 0) > 0
        ? classesMap[cert.userId]
        : apiMatch?.classAssignments || [];
    const scheduledExams =
      (examsMap[cert.userId]?.length || 0) > 0
        ? examsMap[cert.userId]
        : apiMatch?.scheduledExams || [];
    const timelineEvents =
      (timelineMap[cert.userId]?.length || 0) > 0
        ? timelineMap[cert.userId]
        : apiMatch?.timelineEvents || [];

    const progressPct = deriveIndividualProgressPct({
      cert,
      classAssignments,
      totalCatalogCourses: TIERED_ACADEMY_COURSES.length,
    });
    const trainingStatus = deriveTrainingTrackerStatus({
      cert,
      plan,
      classAssignments,
      scheduledExams,
      nowMs,
    });
    const nextClass =
      classAssignments
        .filter((a) => a.status !== "COMPLETED" && a.status !== "CANCELLED")
        .sort((a, b) =>
          (a.startDateIso || a.availableDateIso).localeCompare(b.startDateIso || b.availableDateIso)
        )[0] || null;
    const nextExam =
      scheduledExams
        .filter((e) => ["SCHEDULED", "OPEN", "RESCHEDULED"].includes(e.status))
        .sort((a, b) => a.examDate.localeCompare(b.examDate))[0] || null;
    const fastTrackGate = evaluateFastTrackCertificationGate({
      cert,
      plan,
      scheduledExams,
      practicalAttendedCount: 0,
    });

    const fullName =
      (cert.caregiverName && cert.caregiverName !== cert.userId ? cert.caregiverName : null) ||
      (plan.fullName && plan.fullName !== cert.userId ? plan.fullName : null) ||
      apiMatch?.fullName ||
      meta?.email ||
      cert.userId;

    mergedRowsMap.set(cert.userId, {
      userId: cert.userId,
      fullName,
      email: meta?.email || plan.email || apiMatch?.email || null,
      learnerType: plan.learnerType || cert.userType,
      staffRole: meta?.staffRole || (plan.learnerType === "STAFF" ? "STAFF" : "ACADEMY_STUDENT"),
      currentRank: cert.currentRank,
      programmeName:
        plan.learnerType === "STAFF"
          ? plan.staffDates.currentTrainingProgramme || plan.programmeName
          : plan.programmeName,
      dateJoined: meta?.dateJoined || getPrimaryJoiningDate(plan),
      trainingStartDate: getTrainingStartDate(plan),
      learningPace: plan.learningPace,
      assignedInstructorName: plan.assignedInstructorName || apiMatch?.assignedInstructorName || null,
      progressPct,
      nextClass: nextClass
        ? {
            id: nextClass.id,
            lessonTitle: nextClass.lessonTitle,
            startDateIso: nextClass.startDateIso,
            classFormat: nextClass.classFormat,
          }
        : null,
      nextExam: nextExam
        ? {
            id: nextExam.id,
            examTitle: nextExam.examTitle,
            examDate: nextExam.examDate,
            examType: nextExam.examType,
          }
        : null,
      targetCompletionDate: getTargetCompletionDate(plan),
      trainingStatus,
      plan,
      certification: cert,
      classAssignments,
      scheduledExams,
      timelineEvents,
      practicalBookings: apiMatch?.practicalBookings || [],
      fastTrackGate,
    });
  }

  // Keep any remaining SQLite-only rows that did not collide with Firestore email/uid
  const includedEmails = new Set<string>();
  mergedRowsMap.forEach((r) => {
    if (r.email) includedEmails.add(r.email.trim().toLowerCase());
  });
  for (const row of apiLearners) {
    const emailKey = (row.email || "").trim().toLowerCase();
    if (emailKey === "princewill.iwuoha@gmail.com" || row.userId === "admin-1") continue;
    if (mergedRowsMap.has(row.userId) || (emailKey && includedEmails.has(emailKey))) continue;
    mergedRowsMap.set(row.userId, {
      ...row,
      staffRole: (row as any).staffRole || (row.learnerType === "STAFF" ? "STAFF" : "ACADEMY_STUDENT"),
    });
  }

  const finalLearners = Array.from(mergedRowsMap.values());
  if (finalLearners.length === 0 && !apiRes.ok && firestoreError) {
    return {
      ok: false,
      status: apiRes.status || 403,
      learners: [],
      errorMessage:
        apiRes.data?.message ||
        "Could not read students and staff from the database. Please confirm your Head of Academy permissions.",
    };
  }

  return { ok: true, status: 200, learners: finalLearners };
}

export async function fetchIndividualPlanWithFallback(
  userId: string,
  hints?: { fullName?: string; email?: string | null; learnerType?: AcademyUserType; rank?: string }
): Promise<{
  ok: boolean;
  status: number;
  data: IndividualLearnerPlanBundle | null;
  errorMessage?: string;
}> {
  const headers = await getBearerHeaders();
  const apiRes = await fetchJsonSafe<IndividualLearnerPlanBundle & { message?: string }>(
    `/api/academy/individual/${encodeURIComponent(userId)}/plan`,
    { cache: "no-store", headers }
  );
  if (apiRes.ok && apiRes.data?.plan) {
    savePreviewPlan(apiRes.data.plan);
    const cMap = readLocalMap<IndividualClassAssignment[]>(INDIVIDUAL_CLASSES_KEY);
    cMap[userId] = apiRes.data.classAssignments || [];
    writeLocalMap(INDIVIDUAL_CLASSES_KEY, cMap);
    const eMap = readLocalMap<IndividualScheduledExam[]>(INDIVIDUAL_EXAMS_KEY);
    eMap[userId] = apiRes.data.scheduledExams || [];
    writeLocalMap(INDIVIDUAL_EXAMS_KEY, eMap);
    const tMap = readLocalMap<AcademyTimelineEvent[]>(INDIVIDUAL_TIMELINE_KEY);
    tMap[userId] = apiRes.data.timelineEvents || [];
    writeLocalMap(INDIVIDUAL_TIMELINE_KEY, tMap);
    return { ok: true, status: 200, data: apiRes.data };
  }

  let remotePlan: LearnerIndividualPlanProfile | null = null;
  let remoteClasses: IndividualClassAssignment[] | null = null;
  let remoteExams: IndividualScheduledExam[] | null = null;
  let remoteTimeline: AcademyTimelineEvent[] | null = null;

  if (auth.currentUser) {
    try {
      const [planDoc, classesSnap, examsSnap, timelineSnap] = await Promise.all([
        isValidFirestoreDocId(userId)
          ? getDoc(doc(db, "academy_learner_plans", userId)).catch(() => null)
          : Promise.resolve(null),
        getDocs(query(collection(db, "academy_class_assignments"), where("learnerId", "==", userId))).catch(() => null),
        getDocs(query(collection(db, "academy_scheduled_exams"), where("learnerId", "==", userId))).catch(() => null),
        getDocs(query(collection(db, "academy_timeline_events"), where("learnerId", "==", userId))).catch(() => null),
      ]);
      if (planDoc?.exists()) {
        remotePlan = { userId, ...(planDoc.data() as any) } as LearnerIndividualPlanProfile;
      }
      if (classesSnap) {
        remoteClasses = classesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as IndividualClassAssignment));
      }
      if (examsSnap) {
        remoteExams = examsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as IndividualScheduledExam));
      }
      if (timelineSnap) {
        remoteTimeline = timelineSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as any) } as AcademyTimelineEvent))
          .sort((a, b) => (b.occurredAtIso || "").localeCompare(a.occurredAtIso || ""));
      }
    } catch {
      // ignore Firestore read error
    }
  }

  const cert = await loadOrCreateCertRecord(userId, {
    name: hints?.fullName,
    userType: hints?.learnerType,
    rank: hints?.rank,
  });
  const plan =
    remotePlan ||
    getPreviewPlan(userId, {
      fullName: hints?.fullName || cert.caregiverName,
      email: hints?.email,
      learnerType: hints?.learnerType || cert.userType,
    });
  const classesMap = readLocalMap<IndividualClassAssignment[]>(INDIVIDUAL_CLASSES_KEY);
  const examsMap = readLocalMap<IndividualScheduledExam[]>(INDIVIDUAL_EXAMS_KEY);
  const timelineMap = readLocalMap<AcademyTimelineEvent[]>(INDIVIDUAL_TIMELINE_KEY);
  const classAssignments = remoteClasses ?? classesMap[userId] ?? [];
  const scheduledExams = remoteExams ?? examsMap[userId] ?? [];
  const timelineEvents = remoteTimeline ?? timelineMap[userId] ?? [];
  const practicalBookings = await loadPracticalShiftsWithFallback(userId);
  const attendedPracticals = practicalBookings.filter((b: any) => b.status === "ATTENDED").length;

  cert.learningPace = plan.learningPace;
  cert.customDaysPerModule = plan.customDaysPerModule ?? null;
  const effectivePace = resolveEffectiveLearnerPacing(cert);
  const assignedWindows: Record<string, any> = {};
  for (const a of classAssignments) {
    if (a.status !== "CANCELLED") assignedWindows[a.moduleId] = a;
  }

  const nowMs = Date.now();
  const subjectStatusesByTier: Record<string, SubjectAccessEvaluation[]> = {};
  for (const t of ACADEMY_TIERS) {
    subjectStatusesByTier[t.tierId] = evaluateTierSubjects(t.tierId, cert, {
      pacingMode: effectivePace.pacingMode,
      daysPerSubject: effectivePace.daysPerSubject,
      nowMs,
      assignedClassWindows: assignedWindows,
    });
  }

  return {
    ok: true,
    status: 200,
    data: {
      certification: cert,
      plan,
      classAssignments,
      scheduledExams,
      timelineEvents,
      practicalBookings,
      subjectStatusesByTier,
      progressPct: deriveIndividualProgressPct({
        cert,
        classAssignments,
        totalCatalogCourses: TIERED_ACADEMY_COURSES.length,
      }),
      trainingStatus: deriveTrainingTrackerStatus({
        cert,
        plan,
        classAssignments,
        scheduledExams,
        nowMs,
      }),
      fastTrackGate: evaluateFastTrackCertificationGate({
        cert,
        plan,
        scheduledExams,
        practicalAttendedCount: attendedPracticals,
      }),
    },
  };
}

export async function assignLearningPaceWithFallback(
  userId: string,
  payload: {
    learningPace: IndividualLearningPace;
    customDaysPerModule?: number;
    customWeeklyHours?: number;
    revisedTargetCompletionDate?: string | null;
    assignedInstructorName?: string;
    reason: string;
    resolvedReviewRequestId?: string;
    actorName?: string;
  }
) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  const apiRes = await fetchJsonSafe<any>(
    `/api/academy/individual/${encodeURIComponent(userId)}/pace`,
    {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    }
  );
  if (apiRes.ok && apiRes.data) {
    if (apiRes.data.plan) savePreviewPlan(apiRes.data.plan);
    return apiRes;
  }

  const plan = getPreviewPlan(userId);
  const nowIso = new Date().toISOString();
  const prevPace = plan.paceAssignedAtIso ? plan.learningPace : null;
  const nextPace = normalizeLearningPace(payload.learningPace);
  plan.learningPace = nextPace;
  plan.customDaysPerModule = nextPace === "CUSTOM" ? Number(payload.customDaysPerModule ?? 3) : null;
  plan.customWeeklyHours =
    nextPace === "CUSTOM"
      ? Number(payload.customWeeklyHours ?? 10)
      : nextPace === "FAST_TRACK"
      ? 18
      : nextPace === "EXTENDED"
      ? 6
      : 10;
  if (payload.revisedTargetCompletionDate) {
    plan.studentDates.expectedCompletionDate = payload.revisedTargetCompletionDate;
  }
  if (payload.assignedInstructorName) {
    plan.assignedInstructorName = payload.assignedInstructorName;
  }
  plan.paceAssignedAtIso = nowIso;
  plan.paceAssignedByName =
    payload.actorName || auth.currentUser?.displayName || auth.currentUser?.email || "Academy Supervisor";
  plan.paceChangeReason = payload.reason;
  plan.paceHistory = [
    {
      id: `PACE-${Date.now()}`,
      assignedAtIso: nowIso,
      assignedByUid: "preview-supervisor",
      assignedByName: plan.paceAssignedByName,
      previousPace: prevPace,
      newPace: nextPace,
      customDaysPerModule: plan.customDaysPerModule ?? null,
      customWeeklyHours: plan.customWeeklyHours ?? null,
      reason: payload.reason,
      revisedTargetCompletionDate: plan.studentDates.expectedCompletionDate || null,
    },
    ...(plan.paceHistory || []),
  ];
  if (payload.resolvedReviewRequestId) {
    plan.paceReviewRequests = (plan.paceReviewRequests || []).map((r) =>
      r.id === payload.resolvedReviewRequestId
        ? {
            ...r,
            status: "APPROVED",
            reviewedByName: plan.paceAssignedByName,
            reviewedAtIso: nowIso,
            reviewerNote: payload.reason,
          }
        : r
    );
  }
  savePreviewPlan(plan);
  const timelineEvent = appendPreviewTimeline({
    learnerId: userId,
    eventType: prevPace ? "PACE_CHANGED" : "PACE_ASSIGNED",
    title: prevPace
      ? `Learning Pace Updated: ${PACE_LABELS[prevPace]} -> ${PACE_LABELS[nextPace]}`
      : `Learning Pace Assigned: ${PACE_LABELS[nextPace]}`,
    description: payload.reason,
    actorUid: "preview-supervisor",
    actorName: plan.paceAssignedByName,
    actorRole: "HM",
    occurredAtIso: nowIso,
  });

  return { ok: true, status: 200, data: { success: true, plan, timelineEvent }, networkOrHtmlFallback: true };
}

export async function requestPaceReviewWithFallback(
  userId: string,
  payload: { requestedPace: IndividualLearningPace; reason: string; learnerName?: string }
) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  const apiRes = await fetchJsonSafe<any>(
    `/api/academy/individual/${encodeURIComponent(userId)}/pace-review-request`,
    { method: "POST", headers, body: JSON.stringify(payload) }
  );
  if (!apiRes.networkOrHtmlFallback && apiRes.data) {
    if (apiRes.ok && apiRes.data.plan) savePreviewPlan(apiRes.data.plan);
    return apiRes;
  }

  const plan = getPreviewPlan(userId);
  const nowIso = new Date().toISOString();
  const reqItem = {
    id: `PRQ-${Date.now()}`,
    learnerId: userId,
    learnerName: payload.learnerName || plan.fullName,
    currentPace: plan.learningPace,
    requestedPace: normalizeLearningPace(payload.requestedPace),
    reason: payload.reason,
    status: "PENDING" as const,
    requestedAtIso: nowIso,
  };
  plan.paceReviewRequests = [reqItem, ...(plan.paceReviewRequests || [])];
  savePreviewPlan(plan);
  appendPreviewTimeline({
    learnerId: userId,
    eventType: "PACE_REVIEW_REQUESTED",
    title: `Pace Review Requested (${PACE_LABELS[reqItem.requestedPace]})`,
    description: payload.reason,
    actorUid: userId,
    actorName: plan.fullName,
    actorRole: "LEARNER",
    occurredAtIso: nowIso,
  });
  return { ok: true, status: 200, data: { success: true, request: reqItem, plan }, networkOrHtmlFallback: true };
}

export async function updateIndividualDatesWithFallback(
  userId: string,
  payload: {
    programmeName?: string;
    assignedInstructorName?: string;
    studentDates?: Partial<StudentTrainingDates>;
    staffDates?: Partial<StaffTrainingDates>;
    reason?: string;
    actorName?: string;
  }
) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  const apiRes = await fetchJsonSafe<any>(
    `/api/academy/individual/${encodeURIComponent(userId)}/dates`,
    { method: "POST", headers, body: JSON.stringify(payload) }
  );
  if (apiRes.ok && apiRes.data) {
    if (apiRes.data.plan) savePreviewPlan(apiRes.data.plan);
    return apiRes;
  }

  const plan = getPreviewPlan(userId);
  if (payload.programmeName) plan.programmeName = payload.programmeName;
  if (payload.assignedInstructorName !== undefined) {
    plan.assignedInstructorName = payload.assignedInstructorName || null;
  }
  if (payload.studentDates) plan.studentDates = { ...plan.studentDates, ...payload.studentDates };
  if (payload.staffDates) plan.staffDates = { ...plan.staffDates, ...payload.staffDates };
  savePreviewPlan(plan);
  appendPreviewTimeline({
    learnerId: userId,
    eventType: "DATES_UPDATED",
    title: "Joining & Training Timeline Dates Updated",
    description: payload.reason || "Updated individual dates",
    actorUid: auth.currentUser?.uid || "academy-supervisor",
    actorName: payload.actorName || auth.currentUser?.displayName || auth.currentUser?.email || "Academy Supervisor",
    actorRole: "HM",
    occurredAtIso: new Date().toISOString(),
  });
  return { ok: true, status: 200, data: { success: true, plan }, networkOrHtmlFallback: true };
}

export async function assignIndividualClassWithFallback(
  userId: string,
  payload: Record<string, any>
) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  const apiRes = await fetchJsonSafe<any>(
    `/api/academy/individual/${encodeURIComponent(userId)}/classes`,
    { method: "POST", headers, body: JSON.stringify(payload) }
  );
  if (apiRes.ok && apiRes.data) {
    if (apiRes.data.assignment && auth.currentUser) {
      void setDoc(doc(db, "academy_class_assignments", apiRes.data.assignment.id), apiRes.data.assignment, { merge: true }).catch(() => {});
    }
    return apiRes;
  }

  const plan = getPreviewPlan(userId);
  const nowIso = new Date().toISOString();
  if (payload.assignMaterialOnly) {
    const mat = {
      id: `MAT-${Date.now()}`,
      title: String(payload.title || "Assigned Study Guide"),
      courseId: String(payload.courseId || "t1-ethics-boundaries"),
      resourceNote: String(payload.learningMaterial || payload.resourceNote || ""),
      assignedAtIso: nowIso,
      assignedByName:
        payload.actorName || auth.currentUser?.displayName || auth.currentUser?.email || "Academy Supervisor",
    };
    plan.assignedMaterials = [mat, ...(plan.assignedMaterials || [])];
    savePreviewPlan(plan);
    appendPreviewTimeline({
      learnerId: userId,
      eventType: "MATERIAL_ASSIGNED",
      title: `Learning Material Assigned: ${mat.title}`,
      description: mat.resourceNote || "Material added to learning plan",
      actorUid: auth.currentUser?.uid || "academy-supervisor",
      actorName: mat.assignedByName,
      actorRole: "HM",
      occurredAtIso: nowIso,
    });
    return { ok: true, status: 200, data: { success: true, material: mat, plan }, networkOrHtmlFallback: true };
  }

  const id = `CLS-${Date.now()}`;
  const availableDateIso = String(payload.availableDateIso || nowIso.slice(0, 10));
  const assignment: IndividualClassAssignment = {
    id,
    learnerId: userId,
    learnerName: plan.fullName,
    learnerType: plan.learnerType,
    courseId: String(payload.courseId || payload.moduleId || "t1-ethics-boundaries"),
    tierId: (payload.tierId || "TIER_1") as any,
    moduleId: String(payload.moduleId || payload.courseId || "t1-ethics-boundaries"),
    lessonTitle: String(payload.lessonTitle || "Assigned Class"),
    instructorId: "academy-instructor",
    instructorName: String(payload.instructorName || plan.assignedInstructorName || "Assigned Instructor"),
    classFormat: payload.classFormat || "RECORDED",
    learningMaterial: String(payload.learningMaterial || ""),
    availableDateIso,
    startDateIso: String(payload.startDateIso || availableDateIso),
    dueDateIso: payload.dueDateIso || null,
    completionRequirement: String(payload.completionRequirement || "Complete lesson review"),
    status: Date.parse(availableDateIso) <= Date.now() ? "AVAILABLE" : "SCHEDULED",
    bookingConfirmed: false,
    rescheduleHistory: [],
    assignedByUid: auth.currentUser?.uid || "academy-supervisor",
    assignedByName:
      payload.actorName || auth.currentUser?.displayName || auth.currentUser?.email || "Academy Supervisor",
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
  const map = readLocalMap<IndividualClassAssignment[]>(INDIVIDUAL_CLASSES_KEY);
  map[userId] = [...(map[userId] || []), assignment];
  writeLocalMap(INDIVIDUAL_CLASSES_KEY, map);
  if (auth.currentUser) {
    void setDoc(doc(db, "academy_class_assignments", assignment.id), assignment, { merge: true }).catch(() => {});
  }
  appendPreviewTimeline({
    learnerId: userId,
    eventType: "CLASS_ASSIGNED",
    title: `Class Assigned: ${assignment.lessonTitle}`,
    description: `${assignment.classFormat} · Opens ${assignment.availableDateIso}`,
    actorUid: auth.currentUser?.uid || "preview-supervisor",
    actorName: assignment.assignedByName,
    actorRole: "HM",
    occurredAtIso: nowIso,
  });
  return { ok: true, status: 200, data: { success: true, assignment }, networkOrHtmlFallback: true };
}

export async function updateIndividualClassWithFallback(
  userId: string,
  assignmentId: string,
  payload: Record<string, any>
) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  const apiRes = await fetchJsonSafe<any>(
    `/api/academy/individual/classes/${encodeURIComponent(assignmentId)}`,
    { method: "PATCH", headers, body: JSON.stringify(payload) }
  );
  if (apiRes.ok && apiRes.data) {
    if (apiRes.data.assignment && auth.currentUser) {
      void setDoc(doc(db, "academy_class_assignments", apiRes.data.assignment.id), apiRes.data.assignment, { merge: true }).catch(() => {});
    }
    return apiRes;
  }

  const map = readLocalMap<IndividualClassAssignment[]>(INDIVIDUAL_CLASSES_KEY);
  const list = map[userId] || [];
  let idx = list.findIndex((a) => a.id === assignmentId);
  let remoteDoc: IndividualClassAssignment | null = null;
  if (idx === -1 && auth.currentUser && isValidFirestoreDocId(assignmentId)) {
    try {
      const snap = await getDoc(doc(db, "academy_class_assignments", assignmentId));
      if (snap.exists()) remoteDoc = { id: snap.id, ...(snap.data() as any) } as IndividualClassAssignment;
    } catch {
      // ignore
    }
  }
  if (idx === -1 && !remoteDoc) {
    return { ok: false, status: 404, data: { message: "Class assignment not found." }, networkOrHtmlFallback: true };
  }
  const existing = { ...(remoteDoc || list[idx]) };
  const nowIso = new Date().toISOString();
  const action = String(payload.action || "RESCHEDULE").toUpperCase();
  if (action === "CONFIRM_BOOKING") {
    existing.bookingConfirmed = true;
    existing.bookingSlot = payload.bookingSlot || existing.startDateIso;
    existing.bookingNotes = payload.bookingNotes || "";
  } else if (action === "COMPLETE") {
    existing.status = "COMPLETED";
    existing.completedAtIso = nowIso;
  } else {
    existing.rescheduleHistory = [
      {
        rescheduledAtIso: nowIso,
        rescheduledByName:
          payload.actorName || auth.currentUser?.displayName || auth.currentUser?.email || "Academy Supervisor",
        previousStartDateIso: existing.startDateIso,
        newStartDateIso: payload.startDateIso || existing.startDateIso,
        previousDueDateIso: existing.dueDateIso,
        newDueDateIso: payload.dueDateIso ?? existing.dueDateIso,
        reason: payload.reason || "Rescheduled",
      },
      ...(existing.rescheduleHistory || []),
    ];
    existing.availableDateIso = payload.availableDateIso || payload.startDateIso || existing.availableDateIso;
    existing.startDateIso = payload.startDateIso || existing.startDateIso;
    if (payload.dueDateIso !== undefined) existing.dueDateIso = payload.dueDateIso;
    existing.status = "RESCHEDULED";
  }
  existing.updatedAtIso = nowIso;
  if (idx !== -1) list[idx] = existing;
  else list.push(existing);
  map[userId] = list;
  writeLocalMap(INDIVIDUAL_CLASSES_KEY, map);
  if (auth.currentUser && isValidFirestoreDocId(existing.id)) {
    void setDoc(doc(db, "academy_class_assignments", existing.id), existing, { merge: true }).catch(() => {});
  }
  return { ok: true, status: 200, data: { success: true, assignment: existing }, networkOrHtmlFallback: true };
}

export async function scheduleIndividualExamWithFallback(
  userId: string,
  payload: Record<string, any>
) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  const apiRes = await fetchJsonSafe<any>(
    `/api/academy/individual/${encodeURIComponent(userId)}/exams`,
    { method: "POST", headers, body: JSON.stringify(payload) }
  );
  if (apiRes.ok && apiRes.data) {
    if (apiRes.data.exam && auth.currentUser) {
      void setDoc(doc(db, "academy_scheduled_exams", apiRes.data.exam.id), apiRes.data.exam, { merge: true }).catch(() => {});
    }
    return apiRes;
  }

  const plan = getPreviewPlan(userId);
  const nowIso = new Date().toISOString();
  const examDate = String(payload.examDate || nowIso.slice(0, 10));
  const exam: IndividualScheduledExam = {
    id: `EXM-${Date.now()}`,
    learnerId: userId,
    learnerName: plan.fullName,
    learnerType: plan.learnerType,
    courseId: String(payload.courseId || payload.tierId || "TIER_1"),
    tierId: (payload.tierId || "TIER_1") as any,
    moduleId: String(payload.moduleId || payload.tierId || "TIER_1"),
    examTitle: String(payload.examTitle || "Individual Examination"),
    examType: payload.examType || "THEORY_EXAM",
    examDate,
    openingTimeIso: String(payload.openingTimeIso || `${examDate}T08:00:00.000Z`),
    closingTimeIso: String(payload.closingTimeIso || `${examDate}T18:00:00.000Z`),
    durationMinutes: Number(payload.durationMinutes ?? 45),
    attemptsAllowed: Number(payload.attemptsAllowed ?? 1),
    attemptsUsed: 0,
    passMarkPct: Number(payload.passMarkPct ?? 85),
    instructions: String(payload.instructions || "Complete your scheduled examination within the assigned window."),
    examinerId: auth.currentUser?.uid || "academy-examiner",
    examinerName: String(payload.examinerName || auth.currentUser?.displayName || "Assigned Examiner"),
    eligibilityVerified: payload.eligibilityVerified !== false,
    status: "OPEN",
    resultPublished: false,
    latestScorePct: null,
    passed: null,
    attemptHistory: [],
    rescheduleHistory: [],
    assignedByUid: auth.currentUser?.uid || "academy-supervisor",
    assignedByName:
      payload.actorName || auth.currentUser?.displayName || auth.currentUser?.email || "Academy Supervisor",
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
  const map = readLocalMap<IndividualScheduledExam[]>(INDIVIDUAL_EXAMS_KEY);
  map[userId] = [...(map[userId] || []), exam];
  writeLocalMap(INDIVIDUAL_EXAMS_KEY, map);
  if (auth.currentUser) {
    void setDoc(doc(db, "academy_scheduled_exams", exam.id), exam, { merge: true }).catch(() => {});
  }
  appendPreviewTimeline({
    learnerId: userId,
    eventType: "EXAM_SCHEDULED",
    title: `Examination Scheduled: ${exam.examTitle}`,
    description: `${exam.examDate} · Examiner: ${exam.examinerName}`,
    actorUid: auth.currentUser?.uid || "preview-supervisor",
    actorName: exam.assignedByName,
    actorRole: "HM",
    occurredAtIso: nowIso,
  });
  return { ok: true, status: 200, data: { success: true, exam }, networkOrHtmlFallback: true };
}

export async function updateIndividualExamWithFallback(
  userId: string,
  scheduleId: string,
  payload: Record<string, any>
) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  const apiRes = await fetchJsonSafe<any>(
    `/api/academy/individual/exams/${encodeURIComponent(scheduleId)}`,
    { method: "PATCH", headers, body: JSON.stringify(payload) }
  );
  if (apiRes.ok && apiRes.data) {
    if (apiRes.data.exam && auth.currentUser) {
      void setDoc(doc(db, "academy_scheduled_exams", apiRes.data.exam.id), apiRes.data.exam, { merge: true }).catch(() => {});
    }
    return apiRes;
  }

  const map = readLocalMap<IndividualScheduledExam[]>(INDIVIDUAL_EXAMS_KEY);
  const list = map[userId] || [];
  const idx = list.findIndex((e) => e.id === scheduleId);
  if (idx === -1) {
    return { ok: false, status: 404, data: { message: "Scheduled exam not found." }, networkOrHtmlFallback: true };
  }
  const existing = { ...list[idx] };
  const nowIso = new Date().toISOString();
  const action = String(payload.action || "RESCHEDULE").toUpperCase();
  if (action === "RESCHEDULE") {
    existing.examDate = payload.examDate || existing.examDate;
    existing.openingTimeIso = payload.openingTimeIso || existing.openingTimeIso;
    existing.closingTimeIso = payload.closingTimeIso || existing.closingTimeIso;
    existing.status = "RESCHEDULED";
  } else if (action === "APPROVE_RETAKE") {
    existing.attemptsAllowed = Math.max(existing.attemptsAllowed + 1, existing.attemptsUsed + 1);
    existing.status = "OPEN";
  } else if (action === "PUBLISH_RESULT") {
    const score = payload.scorePct !== undefined ? Number(payload.scorePct) : Number(existing.latestScorePct ?? 85);
    existing.latestScorePct = score;
    existing.passed = score >= existing.passMarkPct;
    existing.resultPublished = true;
    existing.status = "GRADED";
  }
  existing.updatedAtIso = nowIso;
  list[idx] = existing;
  map[userId] = list;
  writeLocalMap(INDIVIDUAL_EXAMS_KEY, map);
  if (auth.currentUser) {
    void setDoc(doc(db, "academy_scheduled_exams", existing.id), existing, { merge: true }).catch(() => {});
  }
  return { ok: true, status: 200, data: { success: true, exam: existing }, networkOrHtmlFallback: true };
}

export async function submitIndividualExamWithFallback(
  userId: string,
  scheduleId: string,
  payload: { answers: Record<string, string>; submissionNote?: string }
) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  const apiRes = await fetchJsonSafe<any>(
    `/api/academy/individual/exams/${encodeURIComponent(scheduleId)}/submit`,
    { method: "POST", headers, body: JSON.stringify(payload) }
  );
  if (apiRes.ok && apiRes.data) {
    if (apiRes.data.exam && auth.currentUser) {
      void setDoc(doc(db, "academy_scheduled_exams", apiRes.data.exam.id), apiRes.data.exam, { merge: true }).catch(() => {});
    }
    return apiRes;
  }

  const map = readLocalMap<IndividualScheduledExam[]>(INDIVIDUAL_EXAMS_KEY);
  const list = map[userId] || [];
  const idx = list.findIndex((e) => e.id === scheduleId);
  if (idx === -1) {
    return { ok: false, status: 404, data: { message: "Scheduled exam not found." }, networkOrHtmlFallback: true };
  }
  const existing = { ...list[idx] };
  const nowIso = new Date().toISOString();
  const questions = TIERED_ACADEMY_QUESTIONS.filter((q) => q.tierId === existing.tierId);
  let scorePct: number | null = null;
  let passed: boolean | null = null;
  if (questions.length > 0 && Object.keys(payload.answers || {}).length > 0) {
    let correct = 0;
    for (const q of questions) {
      if (String(payload.answers[q.id] || "").toUpperCase() === q.correctOptionKey) correct += 1;
    }
    scorePct = Math.round((correct / questions.length) * 100);
    passed = scorePct >= existing.passMarkPct;
  }
  existing.attemptsUsed += 1;
  existing.attemptHistory = [
    {
      attemptId: `SUB-${Date.now()}`,
      attemptNumber: existing.attemptsUsed,
      submittedAtIso: nowIso,
      answers: payload.answers,
      scorePct,
      passed,
      locked: true,
      feedbackNote: payload.submissionNote || null,
    },
    ...(existing.attemptHistory || []),
  ];
  existing.latestScorePct = scorePct;
  existing.passed = passed;
  existing.status = "SUBMITTED";
  existing.updatedAtIso = nowIso;
  list[idx] = existing;
  map[userId] = list;
  writeLocalMap(INDIVIDUAL_EXAMS_KEY, map);
  if (auth.currentUser) {
    void setDoc(doc(db, "academy_scheduled_exams", existing.id), existing, { merge: true }).catch(() => {});
  }
  return {
    ok: true,
    status: 200,
    data: {
      success: true,
      exam: existing,
      message: "Examination submitted and locked for examiner review.",
    },
    networkOrHtmlFallback: true,
  };
}

export async function enrollFastTrackStaffWithFallback(
  userId: string,
  payload: Record<string, any>
) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  const apiRes = await fetchJsonSafe<any>(
    `/api/academy/individual/${encodeURIComponent(userId)}/fast-track-enroll`,
    { method: "POST", headers, body: JSON.stringify(payload) }
  );
  if (apiRes.ok && apiRes.data) {
    if (apiRes.data.plan) savePreviewPlan(apiRes.data.plan);
    return apiRes;
  }

  const cert = await loadOrCreateCertRecord(userId, { name: payload.fullName, userType: "STAFF" });
  cert.userType = "STAFF";
  await syncCertRecordToFirestore(cert, { includeStaffFields: true });
  const plan = getPreviewPlan(userId, { fullName: payload.fullName || cert.caregiverName, learnerType: "STAFF" });
  const today = new Date().toISOString().slice(0, 10);
  plan.learnerType = "STAFF";
  plan.learningPace = "FAST_TRACK";
  if (payload.vacsEmploymentJoiningDate && !plan.staffDates.vacsEmploymentJoiningDate) {
    plan.staffDates.vacsEmploymentJoiningDate = payload.vacsEmploymentJoiningDate;
  }
  plan.staffDates.academyEnrolmentDate = payload.academyEnrolmentDate || today;
  plan.staffDates.trainingStartDate = payload.trainingStartDate || today;
  plan.staffDates.currentTrainingProgramme = payload.programmeName || "Fast-Track VACS Staff Onboarding & Certification";
  savePreviewPlan(plan);
  return { ok: true, status: 200, data: { success: true, plan }, networkOrHtmlFallback: true };
}

export async function submitDeploymentClearanceWithFallback(
  userId: string,
  payload: { action: "SUBMIT_FOR_CLEARANCE" | "APPROVE_DEPLOYMENT_CLEARANCE"; fieldDeploymentDate?: string }
) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  const apiRes = await fetchJsonSafe<any>(
    `/api/academy/individual/${encodeURIComponent(userId)}/deployment-clearance`,
    { method: "POST", headers, body: JSON.stringify(payload) }
  );
  if (apiRes.ok && apiRes.data) {
    if (apiRes.data.plan) savePreviewPlan(apiRes.data.plan);
    return apiRes;
  }

  const plan = getPreviewPlan(userId);
  const nowIso = new Date().toISOString();
  if (payload.action === "SUBMIT_FOR_CLEARANCE") {
    plan.deploymentClearanceStatus = "PENDING_RN_OR_ADMIN";
    plan.certificateEligibilityStatus = "AWAITING_RN_CLEARANCE";
    plan.deploymentSubmittedAtIso = nowIso;
  } else {
    plan.deploymentClearanceStatus = "CLEARED";
    plan.certificateEligibilityStatus = "CERTIFIED";
    plan.deploymentClearedAtIso = nowIso;
    if (plan.learnerType === "STAFF") {
      plan.staffDates.fieldDeploymentDate = payload.fieldDeploymentDate || nowIso.slice(0, 10);
      plan.staffDates.employmentStatus = "DEPLOYED";
    }
  }
  savePreviewPlan(plan);
  return { ok: true, status: 200, data: { success: true, plan }, networkOrHtmlFallback: true };
}

// =========================================================================
// VACS ACADEMY LMS: HM WORKSPACE, STUDENT PORTAL & ONBOARDING API HELPERS
// =========================================================================

export interface HmOverviewPayload {
  kpis: {
    totalStudents: number;
    activeStudents: number;
    inactiveStudents: number;
    pendingApplications: number;
    activeCohorts: number;
    availableInstructors: number;
    totalCourses: number;
    attendanceRatePct: number | null;
    courseCompletionRatePct: number | null;
    pendingAssignments: number;
    atRiskCount: number;
    pendingCertificates: number;
  };
  programmeBreakdown: Record<ProgrammeCode, number>;
  recentEnrollments: HmLearnerSummary[];
  upcomingSessions: AcademySession[];
  atRiskStudents: {
    userId: string;
    fullName: string;
    programmeCode: ProgrammeCode;
    attendancePct: number | null;
    progressPct: number;
    reasons: string[];
  }[];
  latestActivities: AcademyAuditEntry[];
  learnersSummary: HmLearnerSummary[];
  announcements: AcademyAnnouncement[];
  policy: AcademyPolicySettings;
}

export interface HmLearnerSummary {
  userId: string;
  fullName: string;
  email: string | null;
  learnerType: "STUDENT" | "STAFF" | "PUBLIC";
  staffRole?: string | null;
  lifecycleStage: LearnerLifecycleStage;
  onboardingTransferred: boolean;
  onboardingApplicationId?: string | null;
  onboardingStatus?: string | null;
  programmeCode: ProgrammeCode;
  programmeName: string;
  learningPace: IndividualLearningPace;
  trainingStatus: TrainingTrackerStatus;
  progressPct: number;
  attendancePct: number | null;
  verifiedFieldHours: number;
  verifiedShiftsCount: number;
  assignedInstructorName: string | null;
  dateJoined: string;
  enrolledAtIso: string;
  certificatesCount: number;
}

export interface StudentOverviewPayload {
  student: {
    userId: string;
    fullName: string;
    programmeCode: ProgrammeCode;
    programmeName: string;
    cohort: AcademyCohort | null;
    learningPace: IndividualLearningPace;
  };
  progressSummary: {
    overallPct: number;
    completed: number;
    inProgress: number;
    pending: number;
    totalModules: number;
  };
  fieldMetrics: {
    verifiedShiftsCount: number;
    verifiedFieldHours: number;
    practicalAttendedCount: number;
    attendancePct: number | null;
    attendanceSessionsCount: number;
  };
  upcomingSessions: AcademySession[];
  assignments: (AcademyAssignment & { submission: AcademySubmission | null })[];
  scheduledExams: IndividualScheduledExam[];
  recentResults: any[];
  eligibilityByProgramme: Record<ProgrammeCode, CertificateEligibilityEvaluation>;
  announcements: AcademyAnnouncement[];
  policy: AcademyPolicySettings;
}

function rankToProgrammeCode(rank?: string): ProgrammeCode {
  const norm = String(rank || "").toUpperCase();
  if (norm === "HCA" || norm === "PCA" || norm === "SCA_I" || norm === "SCA_II") {
    return norm;
  }
  return "PCA";
}

function shouldFallbackToFirestore(apiRes: {
  ok: boolean;
  status: number;
  networkOrHtmlFallback: boolean;
}): boolean {
  if (!auth.currentUser) return false;
  if (apiRes.networkOrHtmlFallback) return true;
  if (!apiRes.ok && (apiRes.status >= 400 || apiRes.status === 0)) return true;
  return false;
}

function mergeById<T extends { id?: string }>(primary: T[], secondary: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of secondary) {
    if (item?.id) map.set(item.id, item);
  }
  for (const item of primary) {
    if (item?.id) {
      map.set(item.id, { ...(map.get(item.id) || {}), ...item });
    }
  }
  return Array.from(map.values());
}

const POLICY_STORAGE_KEY = "vacs_academy_policy_settings_v1";

function readLocalPolicySettings(): AcademyPolicySettings {
  try {
    const raw = localStorage.getItem(POLICY_STORAGE_KEY);
    if (!raw) return DEFAULT_ACADEMY_POLICY_SETTINGS;
    return { ...DEFAULT_ACADEMY_POLICY_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_ACADEMY_POLICY_SETTINGS;
  }
}

export async function fetchAcademyApplications() {
  const headers = await getBearerHeaders();
  const apiRes = await fetchJsonSafe<{ applications: AcademyApplication[] }>(
    "/api/academy/applications",
    { headers, cache: "no-store" }
  );
  const apiApps = apiRes.ok && Array.isArray(apiRes.data?.applications) ? apiRes.data.applications : [];
  if (!auth.currentUser) return apiRes;

  try {
    const snap = await getDocs(collection(db, "academy_applications"));
    const fsApps = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as AcademyApplication));
    const applications = mergeById(fsApps, apiApps).sort((a, b) =>
      (b.submittedAtIso || "").localeCompare(a.submittedAtIso || "")
    );
    return { ok: true, status: 200, data: { applications }, networkOrHtmlFallback: !apiRes.ok };
  } catch (err: any) {
    if (apiRes.ok) return apiRes;
    return {
      ok: false,
      status: apiRes.status || 403,
      data: { applications: apiApps, error: err?.message || "Could not load Academy applications." } as any,
      networkOrHtmlFallback: true,
    };
  }
}

export async function createAcademyApplication(payload: {
  fullName: string;
  email: string;
  phone: string;
  stateLga?: string;
  programmeCode: ProgrammeCode;
  cohortId?: string | null;
  priorExperience?: string;
  autoEnroll?: boolean;
}) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  const apiRes = await fetchJsonSafe<{ success: boolean; application: AcademyApplication }>(
    "/api/academy/applications",
    { method: "POST", headers, body: JSON.stringify(payload) }
  );
  const nowIso = new Date().toISOString();
  const appId = apiRes.ok && apiRes.data?.application?.id
    ? apiRes.data.application.id
    : `APP-${Date.now()}`;
  const status: AcademyApplication["status"] = payload.autoEnroll ? "ENROLLED" : "PENDING";
  const application: AcademyApplication = apiRes.ok && apiRes.data?.application
    ? apiRes.data.application
    : {
        id: appId,
        applicantUid: null,
        fullName: payload.fullName.trim(),
        email: payload.email.trim().toLowerCase(),
        phone: payload.phone.trim(),
        stateLga: payload.stateLga || "Imo State",
        programmeCode: payload.programmeCode,
        cohortId: payload.cohortId || null,
        priorExperience: payload.priorExperience || "",
        status,
        submittedAtIso: nowIso,
        reviewedAtIso: payload.autoEnroll ? nowIso : null,
        reviewedBy: payload.autoEnroll ? (auth.currentUser?.displayName || auth.currentUser?.email || "Head of Academy") : null,
        reviewerNote: null,
      };

  if (auth.currentUser && isValidFirestoreDocId(application.id)) {
    try {
      await setDoc(doc(db, "academy_applications", application.id), application, { merge: true });
      if (application.status === "ENROLLED") {
        const learnerId = application.applicantUid || application.id;
        if (isValidFirestoreDocId(learnerId)) {
          const cert = createStarterCertRecord(learnerId, {
            name: application.fullName,
            rank: application.programmeCode,
            userType: "PUBLIC",
          });
          await syncCertRecordToFirestore(cert);
          const plan = createDefaultIndividualPlan({
            userId: learnerId,
            fullName: application.fullName,
            email: application.email,
            learnerType: "PUBLIC",
          });
          plan.programmeName = DEFAULT_PROGRAMME_POLICIES[application.programmeCode]?.name || plan.programmeName;
          await setDoc(doc(db, "academy_learner_plans", learnerId), plan, { merge: true }).catch(() => {});
        }
      }
      if (!apiRes.ok) {
        return { ok: true, status: 200, data: { success: true, application }, networkOrHtmlFallback: true };
      }
    } catch {
      // return apiRes below
    }
  }
  return apiRes;
}

export async function reviewAcademyApplication(
  id: string,
  payload: {
    status: AcademyApplication["status"];
    reviewerNote?: string;
    cohortId?: string | null;
  }
) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  const apiRes = await fetchJsonSafe<{ success: boolean; application: AcademyApplication }>(
    `/api/academy/applications/${encodeURIComponent(id)}`,
    { method: "PATCH", headers, body: JSON.stringify(payload) }
  );

  if (auth.currentUser && isValidFirestoreDocId(id)) {
    try {
      const ref = doc(db, "academy_applications", id);
      const snap = await getDoc(ref).catch(() => null);
      const existing = snap?.exists() ? (snap.data() as AcademyApplication) : null;
      const nowIso = new Date().toISOString();
      const updated: AcademyApplication = {
        ...(existing || {
          id,
          applicantUid: null,
          fullName: id,
          email: "student@vacs.local",
          phone: "",
          programmeCode: "PCA" as ProgrammeCode,
          submittedAtIso: nowIso,
        }),
        ...(apiRes.data?.application || {}),
        id,
        status: payload.status,
        reviewerNote: payload.reviewerNote ?? existing?.reviewerNote ?? null,
        cohortId: payload.cohortId !== undefined ? payload.cohortId : existing?.cohortId ?? null,
        reviewedAtIso: nowIso,
        reviewedBy: auth.currentUser.displayName || auth.currentUser.email || "Head of Academy",
      };
      await setDoc(ref, updated, { merge: true });
      if (updated.status === "ENROLLED" || updated.status === "APPROVED") {
        const learnerId = updated.applicantUid || updated.id;
        if (isValidFirestoreDocId(learnerId)) {
          const cert = await loadOrCreateCertRecord(learnerId, {
            name: updated.fullName,
            rank: updated.programmeCode,
            userType: "PUBLIC",
          });
          await syncCertRecordToFirestore(cert);
          const plan = getPreviewPlan(learnerId, {
            fullName: updated.fullName,
            email: updated.email,
            learnerType: "PUBLIC",
          });
          savePreviewPlan(plan);
        }
      }
      if (!apiRes.ok) {
        return { ok: true, status: 200, data: { success: true, application: updated }, networkOrHtmlFallback: true };
      }
    } catch {
      // return apiRes below
    }
  }
  return apiRes;
}

export async function fetchCohorts() {
  const headers = await getBearerHeaders();
  const apiRes = await fetchJsonSafe<{ cohorts: AcademyCohort[] }>("/api/academy/cohorts", {
    headers,
    cache: "no-store",
  });
  const apiCohorts = apiRes.ok && Array.isArray(apiRes.data?.cohorts) ? apiRes.data.cohorts : [];
  if (!auth.currentUser) return apiRes;

  try {
    const snap = await getDocs(collection(db, "academy_cohorts"));
    const fsCohorts = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as AcademyCohort));
    const cohorts = mergeById(fsCohorts, apiCohorts).sort((a, b) =>
      (b.startDateIso || "").localeCompare(a.startDateIso || "")
    );
    return { ok: true, status: 200, data: { cohorts }, networkOrHtmlFallback: !apiRes.ok };
  } catch (err: any) {
    if (apiRes.ok) return apiRes;
    return {
      ok: false,
      status: apiRes.status || 403,
      data: { cohorts: apiCohorts, error: err?.message || "Could not load cohorts." } as any,
      networkOrHtmlFallback: true,
    };
  }
}

export async function createCohort(payload: Partial<AcademyCohort>) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  const apiRes = await fetchJsonSafe<{ success: boolean; cohort: AcademyCohort }>("/api/academy/cohorts", {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  const nowIso = new Date().toISOString();
  const cohort: AcademyCohort = apiRes.ok && apiRes.data?.cohort
    ? apiRes.data.cohort
    : {
        id: payload.id || `COH-${Date.now()}`,
        name: String(payload.name || "New Cohort").trim(),
        programmeCode: (payload.programmeCode || "PCA") as ProgrammeCode,
        instructorId: payload.instructorId || null,
        instructorName: String(payload.instructorName || "VACS Academy Faculty"),
        startDateIso: String(payload.startDateIso || nowIso.slice(0, 10)),
        endDateIso: payload.endDateIso || null,
        status: (payload.status || "ACTIVE") as AcademyCohort["status"],
        studentCount: Number(payload.studentCount || 0),
        createdAtIso: nowIso,
      };
  if (auth.currentUser && isValidFirestoreDocId(cohort.id)) {
    try {
      await setDoc(doc(db, "academy_cohorts", cohort.id), cohort, { merge: true });
      if (!apiRes.ok) {
        return { ok: true, status: 200, data: { success: true, cohort }, networkOrHtmlFallback: true };
      }
    } catch {
      // ignore
    }
  }
  return apiRes;
}

export async function fetchInstructors() {
  const headers = await getBearerHeaders();
  const apiRes = await fetchJsonSafe<{ instructors: AcademyInstructor[] }>(
    "/api/academy/instructors",
    { headers, cache: "no-store" }
  );
  const apiInstructors =
    apiRes.ok && Array.isArray(apiRes.data?.instructors) ? apiRes.data.instructors : [];
  if (!auth.currentUser) return apiRes;

  try {
    let instErr: any = null;
    let usersErr: any = null;
    const [instSnap, usersSnap] = await Promise.all([
      getDocs(collection(db, "academy_instructors")).catch((e) => { instErr = e; return null; }),
      getDocs(collection(db, "users")).catch((e) => { usersErr = e; return null; }),
    ]);
    if (!apiRes.ok && instErr && usersErr) {
      return {
        ok: false,
        status: apiRes.status || 403,
        data: { instructors: apiInstructors, error: instErr?.message || "Could not load instructors." } as any,
        networkOrHtmlFallback: true,
      };
    }
    const instMap = new Map<string, AcademyInstructor>();
    const byEmail = new Map<string, string>();

    const upsert = (inst: AcademyInstructor) => {
      const emailKey = String(inst.email || "").trim().toLowerCase();
      const existingKey = (emailKey && byEmail.get(emailKey)) || inst.userId || inst.id;
      const prev = instMap.get(existingKey);
      const merged = prev ? { ...prev, ...inst } : inst;
      const key = merged.userId || merged.id;
      instMap.set(key, merged);
      if (emailKey) byEmail.set(emailKey, key);
    };

    apiInstructors.forEach(upsert);
    if (instSnap) {
      instSnap.docs.forEach((d) => {
        upsert({ id: d.id, ...(d.data() as any) } as AcademyInstructor);
      });
    }
    if (usersSnap) {
      usersSnap.docs.forEach((d) => {
        const u = d.data() as any;
        const emailKey = String(u.email || "").trim().toLowerCase();
        const uid = String(u.uid || d.id).trim();
        if (u.isSuper === true || emailKey === "princewill.iwuoha@gmail.com" || uid === "admin-1") {
          return;
        }
        const role = String(u.role || "").toUpperCase().trim();
        if (!["INSTRUCTOR", "ACADEMY_INSTRUCTOR", "RN", "HM", "HEAD_MASTER"].includes(role)) {
          return;
        }
        if (instMap.has(uid) || (emailKey && byEmail.has(emailKey))) return;
        upsert({
          id: uid,
          userId: uid,
          fullName: String(u.fullName || u.full_name || u.email || uid),
          email: String(u.email || ""),
          phone: String(u.phone || ""),
          specialty:
            role === "RN"
              ? "Clinical Supervision & Practical Verification"
              : role === "HM" || role === "HEAD_MASTER"
              ? "Head of Academy & Curriculum Supervision"
              : "VACS Academy Instruction",
          rankTitle: String(u.rank || role),
          assignedCourses: [],
          status: String(u.status || "ACTIVE").toUpperCase() === "INACTIVE" ? "INACTIVE" : "ACTIVE",
          createdAtIso: String(u.createdAt || new Date().toISOString()),
        });
      });
    }
    return {
      ok: true,
      status: 200,
      data: { instructors: Array.from(instMap.values()) },
      networkOrHtmlFallback: !apiRes.ok,
    };
  } catch (err: any) {
    if (apiRes.ok) return apiRes;
    return {
      ok: false,
      status: apiRes.status || 403,
      data: { instructors: apiInstructors, error: err?.message || "Could not load instructors." } as any,
      networkOrHtmlFallback: true,
    };
  }
}

export async function createInstructor(payload: Partial<AcademyInstructor>) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  const apiRes = await fetchJsonSafe<{ success: boolean; instructor: AcademyInstructor }>(
    "/api/academy/instructors",
    { method: "POST", headers, body: JSON.stringify(payload) }
  );
  const nowIso = new Date().toISOString();
  const instructor: AcademyInstructor = apiRes.ok && apiRes.data?.instructor
    ? apiRes.data.instructor
    : {
        id: payload.id || `INST-${Date.now()}`,
        userId: payload.userId || null,
        fullName: String(payload.fullName || "Academy Instructor").trim(),
        email: String(payload.email || "").trim().toLowerCase(),
        phone: String(payload.phone || ""),
        specialty: String(payload.specialty || "Personal Care & Safety"),
        rankTitle: String(payload.rankTitle || "Academy Instructor"),
        assignedCourses: Array.isArray(payload.assignedCourses) ? payload.assignedCourses : [],
        status: (payload.status || "ACTIVE") as AcademyInstructor["status"],
        createdAtIso: nowIso,
      };
  if (auth.currentUser && isValidFirestoreDocId(instructor.id)) {
    try {
      await setDoc(doc(db, "academy_instructors", instructor.id), instructor, { merge: true });
      if (!apiRes.ok) {
        return { ok: true, status: 200, data: { success: true, instructor }, networkOrHtmlFallback: true };
      }
    } catch {
      // ignore
    }
  }
  return apiRes;
}

export async function fetchAcademyCourses() {
  const headers = await getBearerHeaders();
  const apiRes = await fetchJsonSafe<{ courses: TieredAcademyCourse[] }>("/api/academy/courses", {
    headers,
    cache: "no-store",
  });
  const apiCourses = apiRes.ok && Array.isArray(apiRes.data?.courses) ? apiRes.data.courses : [];
  try {
    const snap = await getDocs(collection(db, "academy_courses")).catch(() => null);
    const fsCourses = snap
      ? snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as TieredAcademyCourse))
      : [];
    const base = apiCourses.length > 0 ? apiCourses : (TIERED_ACADEMY_COURSES as TieredAcademyCourse[]);
    const courses = mergeById(fsCourses, base);
    return { ok: true, status: 200, data: { courses }, networkOrHtmlFallback: !apiRes.ok };
  } catch {
    return apiRes.ok
      ? apiRes
      : { ok: true, status: 200, data: { courses: TIERED_ACADEMY_COURSES as TieredAcademyCourse[] }, networkOrHtmlFallback: true };
  }
}

export async function saveAcademyCourse(payload: Partial<TieredAcademyCourse> & { isPublished?: boolean }) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  const apiRes = await fetchJsonSafe<{ success: boolean; course: TieredAcademyCourse }>("/api/academy/courses", {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  const tierId = (payload.tierId || "TIER_1") as AcademyTierId;
  const tierDef = ACADEMY_TIERS.find((t) => t.tierId === tierId) || ACADEMY_TIERS[0];
  const course: TieredAcademyCourse = apiRes.ok && apiRes.data?.course
    ? apiRes.data.course
    : {
        id: payload.id || `CRS-${Date.now()}`,
        tierId,
        tierNumber: tierDef.tierNumber,
        orderIndex: Number(payload.orderIndex || 1),
        requiredRankLabel: payload.requiredRankLabel || tierDef.targetRankLabel,
        title: String(payload.title || "Academy Course Module").trim(),
        summary: String(payload.summary || ""),
        content: String(payload.content || payload.summary || ""),
        durationMins: Number(payload.durationMins || 25),
        nonMedicalGuardrail: String(
          payload.nonMedicalGuardrail ||
            "Non-medical assistive care only. Escalate clinical symptoms or vital changes to the supervising Registered Nurse immediately."
        ),
        keyChecklist: Array.isArray(payload.keyChecklist) ? payload.keyChecklist : [],
        isPublished: payload.isPublished !== false,
        level: (payload.level || tierDef.tierNumber) as 1 | 2 | 3 | 4,
        lessonNumber: Number(payload.lessonNumber || payload.orderIndex || 1),
        globalOrder: Number(payload.globalOrder || payload.orderIndex || 1),
        displayLabel:
          payload.displayLabel ||
          `Level ${payload.level || tierDef.tierNumber} • Lesson ${payload.lessonNumber || payload.orderIndex || 1}`,
        videoStoragePath: String(payload.videoStoragePath || ""),
        captionsStoragePath: String(payload.captionsStoragePath || ""),
        videoDurationMins: Number(payload.videoDurationMins || payload.durationMins || 25),
        videoStatus: payload.videoStatus || "missing",
        transcript: String(payload.transcript || ""),
      };
  if (auth.currentUser && isValidFirestoreDocId(course.id)) {
    try {
      await setDoc(doc(db, "academy_courses", course.id), { ...course, isPublished: payload.isPublished !== false }, { merge: true });
      if (!apiRes.ok) {
        return { ok: true, status: 200, data: { success: true, course }, networkOrHtmlFallback: true };
      }
    } catch {
      // ignore
    }
  }
  return apiRes;
}

export async function fetchAcademySessions() {
  const headers = await getBearerHeaders();
  const apiRes = await fetchJsonSafe<{ sessions: AcademySession[] }>("/api/academy/sessions", {
    headers,
    cache: "no-store",
  });
  const apiSessions = apiRes.ok && Array.isArray(apiRes.data?.sessions) ? apiRes.data.sessions : [];
  if (!auth.currentUser) return apiRes;

  try {
    const snap = await getDocs(collection(db, "academy_sessions"));
    const fsSessions = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as AcademySession));
    const sessions = mergeById(fsSessions, apiSessions).sort((a, b) =>
      (a.sessionDate || "").localeCompare(b.sessionDate || "")
    );
    return { ok: true, status: 200, data: { sessions }, networkOrHtmlFallback: !apiRes.ok };
  } catch (err: any) {
    if (apiRes.ok) return apiRes;
    return {
      ok: false,
      status: apiRes.status || 403,
      data: { sessions: apiSessions, error: err?.message || "Could not load sessions." } as any,
      networkOrHtmlFallback: true,
    };
  }
}

export async function createAcademySession(payload: Partial<AcademySession>) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  const apiRes = await fetchJsonSafe<{ success: boolean; session: AcademySession }>("/api/academy/sessions", {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  const nowIso = new Date().toISOString();
  const session: AcademySession = apiRes.ok && apiRes.data?.session
    ? apiRes.data.session
    : {
        id: payload.id || `SES-${Date.now()}`,
        title: String(payload.title || "Academy Session").trim(),
        programmeCode: (payload.programmeCode || "PCA") as ProgrammeCode,
        cohortId: payload.cohortId || null,
        courseId: payload.courseId || null,
        instructorName: String(payload.instructorName || "VACS Academy Faculty"),
        sessionDate: String(payload.sessionDate || nowIso.slice(0, 10)),
        startTime: String(payload.startTime || "10:00 AM"),
        endTime: String(payload.endTime || "12:00 PM"),
        format: (payload.format || "INSTRUCTOR_LED") as AcademySession["format"],
        locationOrLink: String(payload.locationOrLink || "Training Hub"),
        status: (payload.status || "SCHEDULED") as AcademySession["status"],
        createdAtIso: nowIso,
      };
  if (auth.currentUser && isValidFirestoreDocId(session.id)) {
    try {
      await setDoc(doc(db, "academy_sessions", session.id), session, { merge: true });
      if (!apiRes.ok) {
        return { ok: true, status: 200, data: { success: true, session }, networkOrHtmlFallback: true };
      }
    } catch {
      // ignore
    }
  }
  return apiRes;
}

export async function fetchAcademyAttendance() {
  const headers = await getBearerHeaders();
  const apiRes = await fetchJsonSafe<{ attendance: AcademyAttendanceRecord[] }>(
    "/api/academy/attendance",
    { headers, cache: "no-store" }
  );
  const apiAtt = apiRes.ok && Array.isArray(apiRes.data?.attendance) ? apiRes.data.attendance : [];
  if (!auth.currentUser) return apiRes;

  try {
    const snap = await getDocs(collection(db, "academy_attendance"));
    const fsAtt = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as AcademyAttendanceRecord));
    const attendance = mergeById(fsAtt, apiAtt).sort((a, b) =>
      (b.markedAtIso || "").localeCompare(a.markedAtIso || "")
    );
    return { ok: true, status: 200, data: { attendance }, networkOrHtmlFallback: !apiRes.ok };
  } catch (err: any) {
    if (apiRes.ok) return apiRes;
    return {
      ok: false,
      status: apiRes.status || 403,
      data: { attendance: apiAtt, error: err?.message || "Could not load attendance records." } as any,
      networkOrHtmlFallback: true,
    };
  }
}

export async function markAcademyAttendance(payload: {
  sessionId: string;
  sessionTitle?: string;
  sessionDate?: string;
  studentId: string;
  studentName?: string;
  programmeCode?: ProgrammeCode;
  status: AcademyAttendanceRecord["status"];
  note?: string;
}) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  const apiRes = await fetchJsonSafe<{ success: boolean; record: AcademyAttendanceRecord }>(
    "/api/academy/attendance",
    { method: "POST", headers, body: JSON.stringify(payload) }
  );
  const nowIso = new Date().toISOString();
  const cleanKey = `${payload.sessionId}_${payload.studentId}`.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 128);
  const record: AcademyAttendanceRecord = apiRes.ok && apiRes.data?.record
    ? apiRes.data.record
    : {
        id: cleanKey || `ATT-${Date.now()}`,
        sessionId: payload.sessionId,
        sessionTitle: payload.sessionTitle || payload.sessionId,
        sessionDate: payload.sessionDate || nowIso.slice(0, 10),
        studentId: payload.studentId,
        studentName: payload.studentName || payload.studentId,
        programmeCode: payload.programmeCode || "PCA",
        status: payload.status,
        note: payload.note || "",
        markedBy: auth.currentUser?.displayName || auth.currentUser?.email || "Head of Academy",
        markedAtIso: nowIso,
      };
  if (auth.currentUser && isValidFirestoreDocId(record.id)) {
    try {
      await setDoc(doc(db, "academy_attendance", record.id), record, { merge: true });
      if (!apiRes.ok) {
        return { ok: true, status: 200, data: { success: true, record }, networkOrHtmlFallback: true };
      }
    } catch {
      // ignore
    }
  }
  return apiRes;
}

export async function fetchAcademyAssignments() {
  const headers = await getBearerHeaders();
  const apiRes = await fetchJsonSafe<{ assignments: AcademyAssignment[]; submissions: AcademySubmission[] }>(
    "/api/academy/assignments",
    { headers, cache: "no-store" }
  );
  const apiAssignments = apiRes.ok && Array.isArray(apiRes.data?.assignments) ? apiRes.data.assignments : [];
  const apiSubmissions = apiRes.ok && Array.isArray(apiRes.data?.submissions) ? apiRes.data.submissions : [];
  if (!auth.currentUser) return apiRes;

  try {
    let aErr: any = null;
    let sErr: any = null;
    const [aSnap, sSnap] = await Promise.all([
      getDocs(collection(db, "academy_assignments")).catch((e) => { aErr = e; return null; }),
      getDocs(collection(db, "academy_submissions")).catch((e) => { sErr = e; return null; }),
    ]);
    if (!apiRes.ok && aErr && sErr) {
      return {
        ok: false,
        status: apiRes.status || 403,
        data: { assignments: apiAssignments, submissions: apiSubmissions, error: aErr?.message || "Could not load assignments." } as any,
        networkOrHtmlFallback: true,
      };
    }
    const fsAssignments = aSnap
      ? aSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as AcademyAssignment))
      : [];
    const fsSubmissions = sSnap
      ? sSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as AcademySubmission))
      : [];
    return {
      ok: true,
      status: 200,
      data: {
        assignments: mergeById(fsAssignments, apiAssignments),
        submissions: mergeById(fsSubmissions, apiSubmissions),
      },
      networkOrHtmlFallback: !apiRes.ok,
    };
  } catch (err: any) {
    if (apiRes.ok) return apiRes;
    return {
      ok: false,
      status: apiRes.status || 403,
      data: { assignments: apiAssignments, submissions: apiSubmissions, error: err?.message || "Could not load assignments." } as any,
      networkOrHtmlFallback: true,
    };
  }
}

export async function createAcademyAssignment(payload: Partial<AcademyAssignment>) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  const apiRes = await fetchJsonSafe<{ success: boolean; assignment: AcademyAssignment }>(
    "/api/academy/assignments",
    { method: "POST", headers, body: JSON.stringify(payload) }
  );
  const nowIso = new Date().toISOString();
  const assignment: AcademyAssignment = apiRes.ok && apiRes.data?.assignment
    ? apiRes.data.assignment
    : {
        id: payload.id || `ASN-${Date.now()}`,
        title: String(payload.title || "Practical Assignment").trim(),
        programmeCode: (payload.programmeCode || "PCA") as ProgrammeCode,
        courseId: payload.courseId || null,
        cohortId: payload.cohortId || null,
        studentId: payload.studentId || null,
        dueDateIso: String(payload.dueDateIso || nowIso.slice(0, 10)),
        instructions: String(payload.instructions || ""),
        maxScore: Number(payload.maxScore || 100),
        status: (payload.status || "OPEN") as AcademyAssignment["status"],
        createdBy: auth.currentUser?.displayName || auth.currentUser?.email || "Head of Academy",
        createdAtIso: nowIso,
      };
  if (auth.currentUser && isValidFirestoreDocId(assignment.id)) {
    try {
      await setDoc(doc(db, "academy_assignments", assignment.id), assignment, { merge: true });
      if (!apiRes.ok) {
        return { ok: true, status: 200, data: { success: true, assignment }, networkOrHtmlFallback: true };
      }
    } catch {
      // ignore
    }
  }
  return apiRes;
}

export async function submitAcademyAssignment(payload: {
  assignmentId: string;
  assignmentTitle?: string;
  submissionText: string;
  attachmentNote?: string;
}) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  const apiRes = await fetchJsonSafe<{ success: boolean; submission: AcademySubmission }>(
    "/api/academy/submissions",
    { method: "POST", headers, body: JSON.stringify(payload) }
  );
  if (auth.currentUser) {
    const nowIso = new Date().toISOString();
    const submission: AcademySubmission = apiRes.ok && apiRes.data?.submission
      ? apiRes.data.submission
      : {
          id: `SUB-${Date.now()}`,
          assignmentId: payload.assignmentId,
          assignmentTitle: payload.assignmentTitle,
          studentId: auth.currentUser.uid,
          studentName: auth.currentUser.displayName || auth.currentUser.email || auth.currentUser.uid,
          submissionText: payload.submissionText,
          attachmentNote: payload.attachmentNote || null,
          status: "SUBMITTED",
          scorePct: null,
          instructorFeedback: null,
          gradedBy: null,
          submittedAtIso: nowIso,
          gradedAtIso: null,
        };
    if (isValidFirestoreDocId(submission.id)) {
      await setDoc(doc(db, "academy_submissions", submission.id), submission, { merge: true }).catch(() => {});
      if (!apiRes.ok) {
        return { ok: true, status: 200, data: { success: true, submission }, networkOrHtmlFallback: true };
      }
    }
  }
  return apiRes;
}

export async function gradeAcademySubmission(
  submissionId: string,
  payload: { scorePct: number; instructorFeedback: string; status?: "GRADED" | "RETURNED" }
) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  const apiRes = await fetchJsonSafe<{ success: boolean; submission: AcademySubmission }>(
    `/api/academy/submissions/${encodeURIComponent(submissionId)}`,
    { method: "PATCH", headers, body: JSON.stringify(payload) }
  );
  if (auth.currentUser && isValidFirestoreDocId(submissionId)) {
    try {
      const ref = doc(db, "academy_submissions", submissionId);
      const snap = await getDoc(ref).catch(() => null);
      if (snap?.exists()) {
        const nowIso = new Date().toISOString();
        const updated: AcademySubmission = {
          ...(snap.data() as AcademySubmission),
          id: submissionId,
          scorePct: payload.scorePct,
          instructorFeedback: payload.instructorFeedback,
          status: payload.status || "GRADED",
          gradedBy: auth.currentUser.displayName || auth.currentUser.email || "Head of Academy",
          gradedAtIso: nowIso,
        };
        await setDoc(ref, updated, { merge: true });
        if (!apiRes.ok) {
          return { ok: true, status: 200, data: { success: true, submission: updated }, networkOrHtmlFallback: true };
        }
      }
    } catch {
      // ignore
    }
  }
  return apiRes;
}

export async function fetchAcademyAnnouncements() {
  const headers = await getBearerHeaders();
  const apiRes = await fetchJsonSafe<{ announcements: AcademyAnnouncement[] }>(
    "/api/academy/announcements",
    { headers, cache: "no-store" }
  );
  const apiAnns =
    apiRes.ok && Array.isArray(apiRes.data?.announcements) ? apiRes.data.announcements : [];
  if (!auth.currentUser) return apiRes;

  try {
    const snap = await getDocs(collection(db, "academy_announcements"));
    const fsAnns = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as AcademyAnnouncement));
    const announcements = mergeById(fsAnns, apiAnns).sort((a, b) =>
      (b.createdAtIso || "").localeCompare(a.createdAtIso || "")
    );
    return { ok: true, status: 200, data: { announcements }, networkOrHtmlFallback: !apiRes.ok };
  } catch (err: any) {
    if (apiRes.ok) return apiRes;
    return {
      ok: false,
      status: apiRes.status || 403,
      data: { announcements: apiAnns, error: err?.message || "Could not load announcements." } as any,
      networkOrHtmlFallback: true,
    };
  }
}

export async function publishAcademyAnnouncement(payload: {
  title: string;
  body: string;
  targetAudience: AcademyAnnouncement["targetAudience"];
  priority?: "NORMAL" | "IMPORTANT";
}) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  const apiRes = await fetchJsonSafe<{ success: boolean; announcement: AcademyAnnouncement }>(
    "/api/academy/announcements",
    { method: "POST", headers, body: JSON.stringify(payload) }
  );
  const nowIso = new Date().toISOString();
  const announcement: AcademyAnnouncement = apiRes.ok && apiRes.data?.announcement
    ? apiRes.data.announcement
    : {
        id: `ANN-${Date.now()}`,
        title: payload.title.trim(),
        body: payload.body.trim(),
        targetAudience: payload.targetAudience,
        priority: payload.priority || "NORMAL",
        authorName: auth.currentUser?.displayName || auth.currentUser?.email || "Head of Academy",
        createdAtIso: nowIso,
      };
  if (auth.currentUser && isValidFirestoreDocId(announcement.id)) {
    try {
      await setDoc(doc(db, "academy_announcements", announcement.id), announcement, { merge: true });
      if (!apiRes.ok) {
        return { ok: true, status: 200, data: { success: true, announcement }, networkOrHtmlFallback: true };
      }
    } catch {
      // ignore
    }
  }
  return apiRes;
}

export async function fetchAcademyMessages() {
  const headers = await getBearerHeaders();
  const apiRes = await fetchJsonSafe<{ messages: AcademyMessage[] }>("/api/academy/messages", {
    headers,
    cache: "no-store",
  });
  const apiMsgs = apiRes.ok && Array.isArray(apiRes.data?.messages) ? apiRes.data.messages : [];
  if (!auth.currentUser) return apiRes;

  try {
    const snap = await getDocs(collection(db, "academy_messages"));
    const fsMsgs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as AcademyMessage));
    const messages = mergeById(fsMsgs, apiMsgs).sort((a, b) =>
      (b.createdAtIso || "").localeCompare(a.createdAtIso || "")
    );
    return { ok: true, status: 200, data: { messages }, networkOrHtmlFallback: !apiRes.ok };
  } catch (err: any) {
    if (apiRes.ok) return apiRes;
    return {
      ok: false,
      status: apiRes.status || 403,
      data: { messages: apiMsgs, error: err?.message || "Could not load messages." } as any,
      networkOrHtmlFallback: true,
    };
  }
}

export async function sendAcademyMessage(payload: {
  recipientUid?: string;
  recipientName?: string;
  studentId?: string;
  subject?: string;
  body: string;
}) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  const apiRes = await fetchJsonSafe<{ success: boolean; message: AcademyMessage }>("/api/academy/messages", {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  if (auth.currentUser) {
    const nowIso = new Date().toISOString();
    const message: AcademyMessage = apiRes.ok && apiRes.data?.message
      ? { ...apiRes.data.message, senderUid: auth.currentUser.uid }
      : {
          id: `MSG-${Date.now()}`,
          senderUid: auth.currentUser.uid,
          senderName: auth.currentUser.displayName || auth.currentUser.email || "Head of Academy",
          senderRole: "HM",
          recipientUid: payload.recipientUid || "ALL_STUDENTS",
          recipientName: payload.recipientName || "Student",
          studentId: payload.studentId || payload.recipientUid || null,
          subject: payload.subject || "Academy Message",
          body: payload.body,
          read: false,
          createdAtIso: nowIso,
        };
    if (isValidFirestoreDocId(message.id)) {
      try {
        await setDoc(doc(db, "academy_messages", message.id), message, { merge: true });
        if (!apiRes.ok) {
          return { ok: true, status: 200, data: { success: true, message }, networkOrHtmlFallback: true };
        }
      } catch {
        // ignore
      }
    }
  }
  return apiRes;
}

export async function fetchAcademyPolicySettings() {
  const headers = await getBearerHeaders();
  const apiRes = await fetchJsonSafe<{ settings: AcademyPolicySettings }>("/api/academy/policy-settings", {
    headers,
    cache: "no-store",
  });
  if (apiRes.ok && apiRes.data?.settings) {
    try {
      localStorage.setItem(POLICY_STORAGE_KEY, JSON.stringify(apiRes.data.settings));
    } catch {
      // ignore
    }
    return apiRes;
  }
  try {
    const snap = await getDoc(doc(db, "settings", "academy_policy")).catch(() => null);
    if (snap?.exists()) {
      const settings = { ...DEFAULT_ACADEMY_POLICY_SETTINGS, ...(snap.data() as any) } as AcademyPolicySettings;
      return { ok: true, status: 200, data: { settings }, networkOrHtmlFallback: true };
    }
  } catch {
    // ignore
  }
  return {
    ok: true,
    status: 200,
    data: { settings: readLocalPolicySettings() },
    networkOrHtmlFallback: true,
  };
}

export async function saveAcademyPolicySettings(payload: Partial<AcademyPolicySettings>) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  const apiRes = await fetchJsonSafe<{ success: boolean; settings: AcademyPolicySettings }>(
    "/api/academy/policy-settings",
    { method: "POST", headers, body: JSON.stringify(payload) }
  );
  const merged = { ...readLocalPolicySettings(), ...payload } as AcademyPolicySettings;
  try {
    localStorage.setItem(POLICY_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // ignore
  }
  if (auth.currentUser) {
    void setDoc(doc(db, "settings", "academy_policy"), merged, { merge: true }).catch(() => {});
  }
  if (apiRes.ok) return apiRes;
  return { ok: true, status: 200, data: { success: true, settings: merged }, networkOrHtmlFallback: true };
}

export async function fetchAcademyAuditLogs() {
  const headers = await getBearerHeaders();
  const apiRes = await fetchJsonSafe<{ logs: AcademyAuditEntry[] }>("/api/academy/audit-logs", {
    headers,
    cache: "no-store",
  });
  const apiLogs = apiRes.ok && Array.isArray(apiRes.data?.logs) ? apiRes.data.logs : [];
  if (!auth.currentUser) return apiRes;

  try {
    const snap = await getDocs(collection(db, "academy_audit_logs"));
    const fsLogs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as AcademyAuditEntry));
    const logs = mergeById(fsLogs, apiLogs).sort((a, b) =>
      (b.occurredAtIso || "").localeCompare(a.occurredAtIso || "")
    );
    return { ok: true, status: 200, data: { logs }, networkOrHtmlFallback: !apiRes.ok };
  } catch (err: any) {
    if (apiRes.ok) return apiRes;
    return {
      ok: false,
      status: apiRes.status || 403,
      data: { logs: apiLogs, error: err?.message || "Could not load audit logs." } as any,
      networkOrHtmlFallback: true,
    };
  }
}

export async function fetchHmOverview(actorRoleHint?: string) {
  const headers = await getBearerHeaders(
    actorRoleHint ? { "x-vacs-role": actorRoleHint } : undefined
  );
  const apiRes = await fetchJsonSafe<HmOverviewPayload>("/api/academy/hm/overview", {
    headers,
    cache: "no-store",
  });
  if (!auth.currentUser) return apiRes;

  try {
    const [
      trackerRes,
      appsRes,
      cohortsRes,
      instRes,
      sessRes,
      attRes,
      assignRes,
      annRes,
      auditRes,
      policyRes,
      coursesRes,
    ] = await Promise.all([
      fetchAcademyTrackerWithFallback(),
      fetchAcademyApplications(),
      fetchCohorts(),
      fetchInstructors(),
      fetchAcademySessions(),
      fetchAcademyAttendance(),
      fetchAcademyAssignments(),
      fetchAcademyAnnouncements(),
      fetchAcademyAuditLogs(),
      fetchAcademyPolicySettings(),
      fetchAcademyCourses(),
    ]);

    const coreFailed =
      !apiRes.ok && !trackerRes.ok && !cohortsRes.ok && !instRes.ok;
    if (coreFailed) {
      return {
        ok: false,
        status: apiRes.status || trackerRes.status || 403,
        networkOrHtmlFallback: apiRes.networkOrHtmlFallback,
        data: {
          message:
            trackerRes.errorMessage ||
            (apiRes.data as any)?.message ||
            "Could not load students, staff, cohorts, or instructors from database.",
        } as any,
      };
    }

    const learners = trackerRes.learners || [];
    const applications = appsRes.data?.applications || [];
    const cohorts = cohortsRes.data?.cohorts || [];
    const instructors = instRes.data?.instructors || [];
    const sessions = sessRes.data?.sessions || apiRes.data?.upcomingSessions || [];
    const attendance = attRes.data?.attendance || [];
    const assignments = assignRes.data?.assignments || [];
    const submissions = assignRes.data?.submissions || [];
    const announcements = annRes.data?.announcements || apiRes.data?.announcements || [];
    const logs = auditRes.data?.logs || apiRes.data?.latestActivities || [];
    const policy = policyRes.data?.settings || apiRes.data?.policy || DEFAULT_ACADEMY_POLICY_SETTINGS;
    const totalCourses = coursesRes.data?.courses?.length || apiRes.data?.kpis?.totalCourses || TIERED_ACADEMY_COURSES.length;

    // Preserve onboardingTransferred status from server API and Firestore applications
    const apiSummaryMap = new Map<string, HmLearnerSummary>();
    const apiEmailSummaryMap = new Map<string, HmLearnerSummary>();
    (apiRes.data?.learnersSummary || []).forEach((s) => {
      apiSummaryMap.set(s.userId, s);
      if (s.email) apiEmailSummaryMap.set(s.email.trim().toLowerCase(), s);
    });

    const fsOnboardingApps: Array<{
      id: string;
      email: string;
      status: string;
      sourceAcademyUserId: string;
    }> = [];
    try {
      const appSnap = await getDocs(collection(db, "applications"));
      appSnap.docs.forEach((d) => {
        const data = d.data() as any;
        fsOnboardingApps.push({
          id: d.id,
          email: String(data?.email || "").trim().toLowerCase(),
          status: String(data?.status || "PENDING_REVIEW"),
          sourceAcademyUserId: String(data?.sourceAcademyUserId || "").trim(),
        });
      });
    } catch {
      // non-blocking if caller lacks list access
    }

    const programmeBreakdown: Record<ProgrammeCode, number> = {
      HCA: 0,
      PCA: 0,
      SCA_I: 0,
      SCA_II: 0,
    };

    const learnersSummary: HmLearnerSummary[] = learners.map((row) => {
      const code = rankToProgrammeCode(row.currentRank);
      programmeBreakdown[code] = (programmeBreakdown[code] || 0) + 1;
      const learnerAtt = attendance.filter((a) => a.studentId === row.userId);
      const presentCount = learnerAtt.filter((a) =>
        ["PRESENT", "LATE"].includes(String(a.status || "").toUpperCase())
      ).length;
      const emailKey = String(row.email || "").trim().toLowerCase();
      const apiRow = apiSummaryMap.get(row.userId) || (emailKey ? apiEmailSummaryMap.get(emailKey) : undefined);
      const attendancePct: number | null =
        learnerAtt.length > 0
          ? Math.round((presentCount / learnerAtt.length) * 100)
          : apiRow?.attendancePct ?? null;
      const certsCount = Object.keys(row.certification?.certificates || {}).length;
      const lifecycleStage: LearnerLifecycleStage =
        row.learnerType === "STAFF"
          ? "ACTIVE_VACS_STAFF"
          : certsCount > 0
          ? "CERTIFICATE_HOLDER"
          : row.progressPct >= 100
          ? "TRAINING_GRADUATE"
          : "STUDENT";

      const fsMatchedApp = fsOnboardingApps.find(
        (a) =>
          (a.sourceAcademyUserId && a.sourceAcademyUserId === row.userId) ||
          a.id.includes(row.userId) ||
          (emailKey && a.email === emailKey)
      );
      const onboardingTransferred = Boolean(apiRow?.onboardingTransferred || fsMatchedApp);
      const onboardingApplicationId =
        apiRow?.onboardingApplicationId || fsMatchedApp?.id || null;
      const onboardingStatus =
        apiRow?.onboardingStatus || fsMatchedApp?.status || null;

      return {
        userId: row.userId,
        fullName: row.fullName,
        email: row.email || null,
        learnerType: row.learnerType === "STAFF" ? "STAFF" : "STUDENT",
        staffRole: row.staffRole || apiRow?.staffRole || (row.learnerType === "STAFF" ? "STAFF" : "ACADEMY_STUDENT"),
        lifecycleStage,
        onboardingTransferred,
        onboardingApplicationId,
        onboardingStatus,
        programmeCode: code,
        programmeName: row.programmeName || DEFAULT_PROGRAMME_POLICIES[code].name,
        learningPace: row.learningPace,
        trainingStatus: row.trainingStatus,
        progressPct: row.progressPct,
        attendancePct,
        verifiedFieldHours: Number(row.certification?.verifiedShiftsCount || 0) * 8,
        verifiedShiftsCount: Number(row.certification?.verifiedShiftsCount || 0),
        assignedInstructorName: row.assignedInstructorName,
        dateJoined: row.dateJoined || new Date().toISOString().slice(0, 10),
        enrolledAtIso: row.certification?.enrolledAtIso || new Date().toISOString(),
        certificatesCount: certsCount,
      };
    });

    // If tracker returned nothing while server overview had records, keep server summary rows
    if (learnersSummary.length === 0 && apiRes.ok && Array.isArray(apiRes.data?.learnersSummary) && apiRes.data.learnersSummary.length > 0) {
      for (const s of apiRes.data.learnersSummary) {
        learnersSummary.push(s);
        programmeBreakdown[s.programmeCode] = (programmeBreakdown[s.programmeCode] || 0) + 1;
      }
    }

    const atRiskStudents = learnersSummary
      .filter(
        (l) =>
          (l.attendancePct !== null &&
            l.attendancePct < (policy.atRiskAttendanceThresholdPct || 75)) ||
          l.trainingStatus === "OVERDUE"
      )
      .map((l) => ({
        userId: l.userId,
        fullName: l.fullName,
        programmeCode: l.programmeCode,
        attendancePct: l.attendancePct,
        progressPct: l.progressPct,
        reasons: [
          ...(l.attendancePct !== null &&
          l.attendancePct < (policy.atRiskAttendanceThresholdPct || 75)
            ? [`Attendance ${l.attendancePct}% (<${policy.atRiskAttendanceThresholdPct || 75}%)`]
            : []),
          ...(l.trainingStatus === "OVERDUE" ? ["Training schedule overdue"] : []),
        ],
      }));

    const activeStudents = learnersSummary.filter((l) => l.trainingStatus !== "NOT_YET_STARTED").length;
    const totalAtt = attendance.length;
    const presentAtt = attendance.filter((a) =>
      ["PRESENT", "LATE"].includes(String(a.status || "").toUpperCase())
    ).length;
    const avgProgress: number | null =
      learnersSummary.length > 0
        ? Math.round(learnersSummary.reduce((acc, l) => acc + l.progressPct, 0) / learnersSummary.length)
        : null;

    const recentEnrollments = [...learnersSummary]
      .sort((a, b) => (b.enrolledAtIso || b.dateJoined).localeCompare(a.enrolledAtIso || a.dateJoined))
      .slice(0, 8);

    const pendingAppsCount = applications.filter((a) =>
      ["PENDING", "UNDER_REVIEW", "PENDING_REVIEW"].includes(String(a.status || "").toUpperCase())
    ).length;
    const activeCohortsCount = cohorts.filter(
      (c) => String(c.status || "ACTIVE").toUpperCase() === "ACTIVE"
    ).length;
    const availableInstructorsCount = instructors.filter(
      (i) => String(i.status || "ACTIVE").toUpperCase() === "ACTIVE"
    ).length;
    const pendingSubmissionsCount = submissions.filter(
      (s) => String(s.status || "").toUpperCase() === "SUBMITTED"
    ).length;

    return {
      ok: true,
      status: 200,
      networkOrHtmlFallback: !apiRes.ok,
      data: {
        kpis: {
          totalStudents: learnersSummary.length,
          activeStudents,
          inactiveStudents: Math.max(0, learnersSummary.length - activeStudents),
          pendingApplications: pendingAppsCount || apiRes.data?.kpis?.pendingApplications || 0,
          activeCohorts: activeCohortsCount || apiRes.data?.kpis?.activeCohorts || 0,
          availableInstructors: availableInstructorsCount || apiRes.data?.kpis?.availableInstructors || 0,
          totalCourses,
          attendanceRatePct:
            totalAtt > 0
              ? Math.round((presentAtt / totalAtt) * 100)
              : apiRes.data?.kpis?.attendanceRatePct ?? null,
          courseCompletionRatePct: avgProgress,
          pendingAssignments:
            submissions.length > 0 || assignments.length > 0
              ? Math.max(
                  pendingSubmissionsCount,
                  assignments.length -
                    submissions.filter((s) => String(s.status || "").toUpperCase() === "GRADED").length
                )
              : apiRes.data?.kpis?.pendingAssignments || 0,
          atRiskCount: atRiskStudents.length,
          pendingCertificates:
            learners.filter((l) => !l.certification?.rnSignOffTier4 && l.progressPct >= 100).length ||
            apiRes.data?.kpis?.pendingCertificates ||
            0,
        },
        programmeBreakdown,
        recentEnrollments,
        upcomingSessions: sessions.filter((s) => String(s.status || "").toUpperCase() !== "CANCELLED").slice(0, 8),
        atRiskStudents,
        latestActivities: logs.slice(0, 12),
        learnersSummary,
        announcements: announcements.slice(0, 10),
        policy,
      },
    };
  } catch (err: any) {
    if (apiRes.ok && apiRes.data) return apiRes;
    return {
      ok: false,
      status: apiRes.status || 500,
      networkOrHtmlFallback: apiRes.networkOrHtmlFallback,
      data: {
        message: err?.message || (apiRes.data as any)?.message || "Failed to load Head of Academy overview.",
      } as any,
    };
  }
}

export async function fetchStudentOverview(userId: string) {
  const headers = await getBearerHeaders();
  const apiRes = await fetchJsonSafe<StudentOverviewPayload>(
    `/api/academy/student/overview/${encodeURIComponent(userId)}`,
    { headers, cache: "no-store" }
  );
  if (apiRes.ok && apiRes.data) return apiRes;
  if (!shouldFallbackToFirestore(apiRes)) return apiRes;

  try {
    const [planRes, sessRes, attRes, assignRes, annRes] = await Promise.all([
      fetchIndividualPlanWithFallback(userId),
      fetchAcademySessions(),
      fetchAcademyAttendance(),
      fetchAcademyAssignments(),
      fetchAcademyAnnouncements(),
    ]);
    const bundle = planRes.data;
    if (!bundle) return apiRes;

    const cert = bundle.certification;
    const plan = bundle.plan;
    const programmeCode = rankToProgrammeCode(cert.currentRank);
    const sessions = sessRes.data?.sessions || [];
    const attendance = (attRes.data?.attendance || []).filter((a) => a.studentId === userId);
    const presentCount = attendance.filter((a) => a.status === "PRESENT" || a.status === "LATE").length;
    const attendancePct: number | null =
      attendance.length > 0 ? Math.round((presentCount / attendance.length) * 100) : null;
    const assignments = (assignRes.data?.assignments || []).map((a) => ({
      ...a,
      submission: (assignRes.data?.submissions || []).find((s) => s.assignmentId === a.id && s.studentId === userId) || null,
    }));
    const completed = (cert.completedModuleIds || []).length;
    const totalModules = TIERED_ACADEMY_COURSES.length;
    const inProgress = Object.values(cert.subjectProgress || {}).filter((p) => p.startedAtIso && !p.completedAtIso).length;

    const bestAttemptScore = Math.max(
      0,
      ...(cert.recentAttempts || []).map((a: any) => Number(a?.scorePct || 0)),
      ...bundle.scheduledExams.map((e: any) => Number(e?.scorePct || 0))
    );
    const eligibilityByProgramme = {} as Record<ProgrammeCode, CertificateEligibilityEvaluation>;
    (["PCA", "HCA", "SCA_I", "SCA_II"] as ProgrammeCode[]).forEach((code) => {
      eligibilityByProgramme[code] = evaluateProgrammeCertificateEligibility({
        programmeCode: code,
        policy: DEFAULT_ACADEMY_POLICY_SETTINGS,
        courseCompletionPct: bundle.progressPct,
        bestAssessmentScorePct: bestAttemptScore,
        attendancePct: attendancePct ?? 0,
        verifiedFieldHours: Number(cert.verifiedShiftsCount || 0) * 8,
        verifiedShiftsCount: Number(cert.verifiedShiftsCount || 0),
        rnApproved: Boolean(cert.rnSignOffTier4),
        managementApproved: Boolean(cert.tier3PromotionApproved || cert.tier4PromotionApproved),
        superAdminApproved: Boolean(cert.tier4PromotionApproved),
      });
    });

    return {
      ok: true,
      status: 200,
      networkOrHtmlFallback: true,
      data: {
        student: {
          userId,
          fullName: plan.fullName || cert.caregiverName || userId,
          programmeCode,
          programmeName: plan.programmeName || DEFAULT_PROGRAMME_POLICIES[programmeCode].name,
          cohort: null,
          learningPace: plan.learningPace,
        },
        progressSummary: {
          overallPct: bundle.progressPct,
          completed,
          inProgress,
          pending: Math.max(0, totalModules - completed - inProgress),
          totalModules,
        },
        fieldMetrics: {
          verifiedShiftsCount: Number(cert.verifiedShiftsCount || 0),
          verifiedFieldHours: Number(cert.verifiedShiftsCount || 0) * 8,
          practicalAttendedCount: bundle.practicalBookings.filter((b: any) => b.status === "ATTENDED").length,
          attendancePct,
          attendanceSessionsCount: attendance.length,
        },
        upcomingSessions: sessions.filter((s) => s.status !== "CANCELLED").slice(0, 6),
        assignments,
        scheduledExams: bundle.scheduledExams,
        recentResults: bundle.scheduledExams.filter((e) => e.resultPublished),
        eligibilityByProgramme,
        announcements: (annRes.data?.announcements || []).slice(0, 8),
        policy: DEFAULT_ACADEMY_POLICY_SETTINGS,
      },
    };
  } catch {
    return apiRes;
  }
}

export async function fetchCertificateEligibility(userId: string) {
  const headers = await getBearerHeaders();
  return fetchJsonSafe<{
    evaluations: Record<ProgrammeCode, CertificateEligibilityEvaluation>;
    fieldMetrics: StudentOverviewPayload["fieldMetrics"];
    certification: UserCertificationRecord;
  }>(`/api/academy/certificates/eligibility/${encodeURIComponent(userId)}`, {
    headers,
    cache: "no-store",
  });
}

export async function revokeAcademyCertificate(certId: string, reason: string) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  return fetchJsonSafe<{ success: boolean; certId: string; revoked: boolean }>(
    "/api/academy/certificates/revoke",
    { method: "POST", headers, body: JSON.stringify({ certId, reason }) }
  );
}

export async function transferGraduateToStaffOnboarding(
  userId: string,
  targetRole = "CAREGIVER",
  actorRoleHint = "HM"
) {
  const headers = await getBearerHeaders({
    "Content-Type": "application/json",
    "x-vacs-role": actorRoleHint,
  });
  const res = await fetchJsonSafe<{
    success: boolean;
    alreadyTransferred?: boolean;
    applicationId: string;
    status?: string;
    applicationDoc?: Record<string, any>;
    message: string;
    error?: string;
  }>(`/api/academy/graduates/${encodeURIComponent(userId)}/transfer-onboarding`, {
    method: "POST",
    headers,
    body: JSON.stringify({ targetRole }),
  });

  if (
    res.ok &&
    res.data?.applicationId &&
    !res.data?.alreadyTransferred &&
    res.data?.applicationDoc &&
    auth.currentUser
  ) {
    try {
      await setDoc(
        doc(db, "applications", res.data.applicationId),
        res.data.applicationDoc,
        { merge: true }
      );
    } catch {
      // non-blocking: server SQLite remains authoritative if client rule denies write
    }
  }

  return res;
}

export interface HmTuitionSummary {
  totalCollectedNgn: number;
  paidPaymentsCount: number;
  pendingPaymentsCount: number;
  pendingTransferProofsCount: number;
  pendingTransferProofsNgn: number;
  unpaidStudentsCount: number;
  partiallyPaidStudentsCount: number;
  penaltyDueStudentsCount: number;
  totalPendingStudentsCount: number;
  fullyPaidStudentsCount: number;
  totalOutstandingNgn: number;
  totalPendingPenaltiesNgn: number;
  staffWaivedCount: number;
  fullProgramTuitionNgn: number;
  remindersSentCount: number;
}

export interface HmTuitionPaymentRow {
  reference: string;
  userId: string;
  studentName: string;
  studentEmail: string;
  userType: string;
  tierId: string;
  tierLabel: string;
  levelNumber: number;
  amountNgn: number;
  status: string;
  provider: string;
  paymentType: string;
  createdAtIso: string;
  verifiedAtIso: string | null;
}

export interface HmTuitionProofRow {
  id: string;
  reference: string;
  targetType: string;
  payerId: string;
  payerName: string;
  payerEmail: string;
  payerPhone: string;
  amountNgn: number;
  senderBankName: string;
  senderAccountName: string;
  status: string;
  notes: string;
  createdAtIso: string;
  verifiedAtIso: string | null;
}

export interface HmPendingTuitionStudent {
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  paymentStatus: "UNPAID" | "APPLICATION_UNPAID" | "PARTIAL" | "PENALTY_DUE";
  paidLevels: number[];
  unpaidLevels: number[];
  amountPaidNgn: number;
  balanceRemainingNgn: number;
  pendingPenaltyNgn: number;
  enrolledAtIso: string | null;
  remindersSentCount: number;
  lastReminderAtIso: string | null;
  reminderPreviewText: string;
}

export interface HmPaidTuitionStudent {
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  paidLevels: number[];
  amountPaidNgn: number;
  enrolledAtIso: string | null;
}

export interface HmTuitionReminderLogRow {
  id: string;
  studentUid: string;
  studentName: string;
  studentEmail: string;
  balanceDueNgn: number;
  pendingPenaltyNgn: number;
  channelEmail: boolean;
  channelInApp: boolean;
  emailStatus: string | null;
  emailError: string | null;
  sentByName: string;
  sentAtIso: string;
}

export interface HmTuitionLedgerPayload {
  summary: HmTuitionSummary;
  payments: HmTuitionPaymentRow[];
  pendingProofs: HmTuitionProofRow[];
  pendingStudents: HmPendingTuitionStudent[];
  paidStudents: HmPaidTuitionStudent[];
  remindersLog: HmTuitionReminderLogRow[];
}

export async function fetchHmTuitionLedger() {
  const headers = await getBearerHeaders();
  return fetchJsonSafe<HmTuitionLedgerPayload>("/api/academy/hm/tuition-ledger", {
    headers,
    cache: "no-store",
  });
}

export async function sendHmTuitionReminders(payload: {
  studentIds: string[];
  customMessage?: string;
  sendEmail: boolean;
  sendInApp: boolean;
}) {
  const headers = await getBearerHeaders({ "Content-Type": "application/json" });
  return fetchJsonSafe<{
    success: boolean;
    sentCount: number;
    failedCount: number;
    results: Array<{
      studentUid: string;
      fullName?: string;
      ok: boolean;
      error?: string;
      inAppSaved?: boolean;
      emailStatus?: string | null;
      emailError?: string | null;
      whatsappText?: string;
    }>;
    message?: string;
    error?: string;
  }>("/api/academy/hm/tuition-reminders", {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
}
