import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Building2,
  Clock,
  CreditCard,
  ExternalLink,
  GraduationCap,
  Lock,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  Users,
  X,
} from "lucide-react";
import ManualBankPaymentCard from "../../common/ManualBankPaymentCard";
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "../../../lib/firebase";
import { Button } from "../../ui/Button";
import { cn } from "../../../lib/utils";
import {
  ACADEMY_TIERS,
  FULL_PROGRAM_TUITION_NGN,
  evaluateTierSubjects,
  formatCooldownRemaining,
  getDailyChapterStatus,
  resolveEffectiveLearnerPacing,
  type AcademyLevelState,
  type AcademyPacingMode,
  type AcademyTierId,
  type AcademyTierNumber,
  type MintedAcademyCertificate,
  type SubjectAccessEvaluation,
  type TieredAcademyCourse,
  type UserCertificationRecord,
} from "../../../lib/academyTieredCurriculum";
import {
  COURSE_PROGRAM_SUMMARY,
  formatWaitDurationDaysHours,
  type SanitizedStudyLibraryUnit,
} from "../../../lib/academyStudyLibrary";
import {
  type CaregiverCertificateRecord,
  mapMintedAcademyCertToRecord,
} from "../../../lib/certificateEngine";
import { RichVacsCertificate } from "../../admin/RichVacsCertificate";
import AcademyPerformanceChart from "./AcademyPerformanceChart";
import AcademyQuickNav from "./AcademyQuickNav";
import LessonVideoPlayer from "./LessonVideoPlayer";
import {
  formatLevelLessonLabel,
  getVideoManifestEntry,
} from "../../../lib/academyVideoManifest";
import {
  checkClassroomAccessWithFallback,
  fetchCurriculumWithFallback,
  initializeTuitionWithFallback,
  loadCertificationQueueWithFallback,
  markChapterCompleteWithFallback,
  promoteLearnerWithFallback,
  resolveClassroomTarget,
  submitPracticeCheckWithFallback,
  submitTierExamWithFallback,
  verifyTuitionWithFallback,
} from "../../../lib/academyClientStore";

interface TierStatusResponse {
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
}

interface SanitizedQuestion {
  id: string;
  tierId: AcademyTierId;
  courseId: string;
  topicLabel?: string;
  scenarioLevel: string;
  questionText: string;
  options: { optionKey: "A" | "B" | "C" | "D"; text: string }[];
}

interface ExamResultBreakdown {
  questionId: string;
  topicLabel?: string;
  selectedKey: string;
  correctOptionKey: string;
  isCorrect: boolean;
  rationale: string;
}

interface DomainSummaryItem {
  topic: string;
  correct: number;
  total: number;
  pct: number;
}

interface CertificationQueueItem {
  certification: UserCertificationRecord;
  tierStatuses: TierStatusResponse[];
}

interface PendingPaystackCheckout {
  reference: string;
  tierId: AcademyTierId;
  tierNumber: AcademyTierNumber;
  tierTitle: string;
  amountNgn: number;
  originalAmountNgn?: number;
  referralDiscountNgn?: number;
  referredByHandle?: string | null;
}

interface TieredCurriculumTabProps {
  effectiveUserId: string;
  user?: any;
  examSettings?: {
    examOpen: boolean;
    durationMinutes: number;
    windowNote: string;
    pacingMode?: AcademyPacingMode;
    daysPerSubject?: number;
  };
  canBypassExamGate?: boolean;
  selectedStudentId?: string | null;
  initialTierId?: AcademyTierId | null;
  onGoToTuition?: (tierId?: AcademyTierId) => void;
  onBackToHome?: () => void;
  onTuitionUpdated?: () => Promise<void> | void;
}

const RANK_LABELS: Record<string, string> = {
  NCA: "New Learner",
  PCA: "Personal Care Assistant (PCA)",
  HCA: "Home Care Assistant (HCA)",
  HCA_I: "Personal Care Assistant (PCA)",
  HCA_II: "Home Care Assistant (HCA)",
  SCA_I: "Senior Care Assistant I (SCA I)",
  SCA_II: "Senior Care Assistant II (SCA II)",
};

function formatNaira(amount: number): string {
  return `₦${Number(amount || 0).toLocaleString("en-NG")}`;
}

export default function TieredCurriculumTab({
  effectiveUserId,
  user,
  examSettings,
  canBypassExamGate = false,
  selectedStudentId,
  initialTierId = null,
  onGoToTuition,
  onBackToHome,
  onTuitionUpdated,
}: TieredCurriculumTabProps) {
  const userRoleUpper = String(user?.role || "").toUpperCase().trim();
  const isSuperAdmin =
    user?.isSuper === true ||
    String(user?.email || "").toLowerCase().trim() === "princewill.iwuoha@gmail.com";
  const isHeadMaster = userRoleUpper === "HM" || userRoleUpper === "HEAD_MASTER";
  const isReviewer = userRoleUpper === "RN" || isHeadMaster || isSuperAdmin;
  const reviewerRoleHeader = isSuperAdmin
    ? "SUPERADMIN"
    : isHeadMaster
    ? "HM"
    : userRoleUpper === "RN"
    ? "RN"
    : "";

  const isStaffUser =
    isSuperAdmin ||
    ["CAREGIVER", "RN", "ADMIN", "HM", "HEAD_MASTER", "HR"].includes(userRoleUpper) ||
    String(user?.userType || "").toUpperCase() === "STAFF";
  const inferredUserType: "STAFF" | "PUBLIC" = isStaffUser ? "STAFF" : "PUBLIC";

  const [inspectedUserId, setInspectedUserId] = useState<string>(
    selectedStudentId || (isReviewer ? "caregiver-a-amaka" : effectiveUserId)
  );
  const [firestoreStudentProfiles, setFirestoreStudentProfiles] = useState<
    Record<string, { fullName?: string; email?: string; userType: "PUBLIC" | "STAFF"; rank?: string }>
  >({});
  const activeTargetUserId = isReviewer ? inspectedUserId : effectiveUserId;

  const [loading, setLoading] = useState(true);
  const [certification, setCertification] = useState<UserCertificationRecord | null>(null);
  const [tiers, setTiers] = useState<TierStatusResponse[]>([]);
  const [courses, setCourses] = useState<TieredAcademyCourse[]>([]);
  const [questionsByTier, setQuestionsByTier] = useState<Record<string, SanitizedQuestion[]>>({});
  const [studyLibrary, setStudyLibrary] = useState<Record<string, SanitizedStudyLibraryUnit>>({});
  const [subjectStatusesByTier, setSubjectStatusesByTier] = useState<
    Record<string, SubjectAccessEvaluation[]>
  >({});
  const [serverExamSettings, setServerExamSettings] = useState<{
    pacingMode?: AcademyPacingMode;
    daysPerSubject?: number;
  } | null>(null);

  // Interactive Study Library Reader state
  const [expandedTierId, setExpandedTierId] = useState<AcademyTierId | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState<string>("");
  const [selectedChapterId, setSelectedChapterId] = useState<"c1" | "c2" | "c3">("c1");
  const [markingModuleId, setMarkingModuleId] = useState<string | null>(null);
  const [practiceAnswers, setPracticeAnswers] = useState<Record<string, "A" | "B" | "C" | "D">>({});
  const [submittingPractice, setSubmittingPractice] = useState(false);
  const [practiceOutcome, setPracticeOutcome] = useState<{
    courseId: string;
    passed: boolean;
    scorePct: number;
    correctCount: number;
    total: number;
    message: string;
    breakdown: {
      questionId: string;
      topicLabel?: string;
      selectedKey: string;
      correctOptionKey: string;
      isCorrect: boolean;
      rationale: string;
    }[];
  } | null>(null);

  // Paystack Tuition state
  const [payingTierId, setPayingTierId] = useState<AcademyTierId | null>(null);
  const [pendingCheckout, setPendingCheckout] = useState<PendingPaystackCheckout | null>(null);
  const [manualBankCheckout, setManualBankCheckout] = useState<{
    reference: string;
    tierId: string;
    tierTitle: string;
    amountNgn: number;
  } | null>(null);
  const [verifyingPayment, setVerifyingPayment] = useState(false);

  // Proctored Exam Modal state
  const [examTierId, setExamTierId] = useState<AcademyTierId | null>(null);
  const [examQuestionIdx, setExamQuestionIdx] = useState(0);
  const [examAnswers, setExamAnswers] = useState<Record<string, "A" | "B" | "C" | "D">>({});
  const [submittingExam, setSubmittingExam] = useState(false);
  const [examOutcome, setExamOutcome] = useState<{
    tierId: AcademyTierId;
    passed: boolean;
    scorePct: number;
    passMarkPct: number;
    message: string;
    cooldownUntilIso: string | null;
    mintedCertificate: MintedAcademyCertificate | null;
    domainSummary: DomainSummaryItem[];
    breakdown: ExamResultBreakdown[];
  } | null>(null);

  // Certificates Vault & Printable Viewer state
  const [vaultOpen, setVaultOpen] = useState(false);
  const [previewCertRecord, setPreviewCertRecord] = useState<CaregiverCertificateRecord | null>(null);

  // Supervisor Desk state
  const [queueRecords, setQueueRecords] = useState<CertificationQueueItem[]>([]);
  const [busyActionUserId, setBusyActionUserId] = useState<string | null>(null);
  const [shiftDrafts, setShiftDrafts] = useState<Record<string, number>>({});
  const [infractionDrafts, setInfractionDrafts] = useState<Record<string, number>>({});
  const [supervisorSearch, setSupervisorSearch] = useState("");
  const [supervisorFilter, setSupervisorFilter] = useState<"ALL" | "PUBLIC" | "STAFF" | "ACTION_NEEDED">("ALL");
  const [showLearnerPreview, setShowLearnerPreview] = useState<boolean>(Boolean(selectedStudentId));

  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [checkingClassroomTierId, setCheckingClassroomTierId] = useState<AcademyTierId | null>(null);
  const [tuitionDeniedNotice, setTuitionDeniedNotice] = useState<{
    tierId: AcademyTierId;
    tierNumber: AcademyTierNumber;
    shortName: string;
    tierTitle: string;
    tuitionRequiredNgn: number;
    prerequisiteMet: boolean;
    message: string;
  } | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const examDurationSecs = Math.max(5, Number(examSettings?.durationMinutes || 30)) * 60;
  const [examSecondsLeft, setExamSecondsLeft] = useState<number>(examDurationSecs);
  const examOpenForLearner = examSettings ? examSettings.examOpen || canBypassExamGate : true;

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!examTierId) {
      setExamSecondsLeft(examDurationSecs);
    }
  }, [examDurationSecs, examTierId]);

  useEffect(() => {
    if (!isReviewer) {
      setInspectedUserId(effectiveUserId);
      setShowLearnerPreview(true);
    } else if (selectedStudentId) {
      setInspectedUserId(selectedStudentId);
      setShowLearnerPreview(true);
    }
  }, [effectiveUserId, isReviewer, selectedStudentId]);

  const loadCurriculum = useCallback(async () => {
    setLoading(true);
    try {
      const hintName = !isReviewer
        ? user?.fullName
          ? String(user.fullName)
          : undefined
        : firestoreStudentProfiles[activeTargetUserId]?.fullName;
      const hintRank = !isReviewer
        ? user?.rank || user?.requestedRank || user?.tier
          ? String(user.rank || user.requestedRank || user.tier)
          : undefined
        : firestoreStudentProfiles[activeTargetUserId]?.rank;
      const hintUserType = !isReviewer
        ? inferredUserType
        : firestoreStudentProfiles[activeTargetUserId]?.userType;

      const data = await fetchCurriculumWithFallback(activeTargetUserId, {
        name: hintName,
        rank: hintRank,
        userType: hintUserType,
      });

      setCertification(data.certification || null);
      setTiers(data.tiers || []);
      setCourses(data.courses || []);
      setQuestionsByTier(data.questionsByTier || {});
      setStudyLibrary(data.studyLibrary || {});
      setSubjectStatusesByTier(data.subjectStatusesByTier || {});
      if (data.examSettings) {
        setServerExamSettings({
          pacingMode: data.examSettings.pacingMode,
          daysPerSubject: data.examSettings.daysPerSubject,
        });
      }
    } catch {
      setBanner({
        type: "error",
        text: "Could not load Academy lessons and exam status right now.",
      });
    } finally {
      setLoading(false);
    }
  }, [
    activeTargetUserId,
    inferredUserType,
    isReviewer,
    user?.fullName,
    user?.rank,
    user?.requestedRank,
    user?.tier,
    firestoreStudentProfiles,
  ]);

  const loadQueue = useCallback(async () => {
    if (!isReviewer) return;
    try {
      const recs: CertificationQueueItem[] = await loadCertificationQueueWithFallback();
      if (recs.length > 0) {
        setQueueRecords((prev) => {
          const byId = new Map<string, CertificationQueueItem>();
          for (const item of prev) {
            if (item?.certification?.userId && item.certification.userType === "PUBLIC") {
              byId.set(item.certification.userId, item);
            }
          }
          for (const item of recs) {
            if (item?.certification?.userId) byId.set(item.certification.userId, item);
          }
          return Array.from(byId.values());
        });
        const sDraft: Record<string, number> = {};
        const iDraft: Record<string, number> = {};
        recs.forEach((r) => {
          sDraft[r.certification.userId] = r.certification.verifiedShiftsCount || 0;
          iDraft[r.certification.userId] = r.certification.criticalInfractions || 0;
        });
        setShiftDrafts(sDraft);
        setInfractionDrafts(iDraft);
      }
    } catch {
      // ignore
    }
  }, [isReviewer]);

  useEffect(() => {
    if (!isReviewer) return;
    const unsub = onSnapshot(
      collection(db, "users"),
      (snap) => {
        const profiles: Record<
          string,
          { fullName?: string; email?: string; userType: "PUBLIC" | "STAFF"; rank?: string }
        > = {};
        const fsStudents: CertificationQueueItem[] = [];
        snap.docs.forEach((d) => {
          const data = d.data() || {};
          const uid = data.uid || d.id;
          const role = String(data.role || "").toUpperCase();
          const isPublicStudent =
            role === "ACADEMY_STUDENT" || String(data.userType || "").toUpperCase() === "PUBLIC";
          if (!isPublicStudent) return;
          const displayName = data.fullName || data.full_name || data.email || "E-Academy Student";
          profiles[uid] = {
            fullName: displayName,
            email: data.email,
            userType: "PUBLIC",
            rank: data.rank || "NCA",
          };
          fsStudents.push({
            certification: {
              userId: uid,
              caregiverName: displayName,
              userType: "PUBLIC",
              currentRank: data.rank || "NCA",
              highestCertifiedLevel: 0,
              paidLevels: [],
              prepProgress: {},
              certificates: {},
              unlockedTiers: [],
              passedTiers: [],
              completedModuleIds: [],
              earnedBadges: [],
              verifiedShiftsCount: 0,
              criticalInfractions: 0,
              tier3PromotionApproved: false,
              tier4PromotionApproved: false,
              rnSignOffTier4: false,
              cooldowns: {},
              recentAttempts: [],
              subjectUnlockOverrides: {},
              enrolledAtIso: data.createdAt,
              updatedAtIso: data.createdAt,
            },
            tierStatuses: [],
          });
        });
        setFirestoreStudentProfiles(profiles);
        if (fsStudents.length > 0) {
          setQueueRecords((prev) => {
            const byId = new Map<string, CertificationQueueItem>();
            for (const item of prev) byId.set(item.certification.userId, item);
            for (const s of fsStudents) {
              const ex = byId.get(s.certification.userId);
              if (ex) {
                byId.set(s.certification.userId, {
                  ...ex,
                  certification: {
                    ...ex.certification,
                    caregiverName: s.certification.caregiverName || ex.certification.caregiverName,
                  },
                });
              } else {
                byId.set(s.certification.userId, s);
              }
            }
            return Array.from(byId.values());
          });
        }
      },
      () => {}
    );
    return () => unsub();
  }, [isReviewer]);

  useEffect(() => {
    loadCurriculum();
    loadQueue();
  }, [loadCurriculum, loadQueue]);

  // Verify Paystack redirect callback (?paystack_ref=...) if returning from Paystack checkout
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("paystack_ref") || params.get("reference");
    if (!ref || !activeTargetUserId) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await verifyTuitionWithFallback({
          userId: activeTargetUserId,
          reference: ref,
        });
        if (cancelled) return;
        if (res.ok) {
          setTuitionDeniedNotice(null);
          setBanner({
            type: "success",
            text: res.data?.message || "Payment confirmed. Study notes are now unlocked.",
          });
          await loadCurriculum();
          if (onTuitionUpdated) await onTuitionUpdated();
        } else {
          setBanner({
            type: "error",
            text: res.data?.message || "Payment could not be verified yet.",
          });
        }
      } catch {
        // ignore network hiccup
      } finally {
        params.delete("paystack_ref");
        params.delete("reference");
        params.delete("tierId");
        const nextUrl =
          window.location.pathname + (params.toString() ? `?${params.toString()}` : "");
        window.history.replaceState({}, "", nextUrl);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeTargetUserId, loadCurriculum, onTuitionUpdated]);

  const completedModulesSet = useMemo(
    () => new Set(certification?.completedModuleIds || []),
    [certification?.completedModuleIds]
  );

  const earnedCertificates = useMemo(() => {
    const map = certification?.certificates || {};
    return (Object.values(map) as (MintedAcademyCertificate | undefined)[])
      .filter((c): c is MintedAcademyCertificate => Boolean(c && c.certId))
      .sort((a, b) => a.levelNumber - b.levelNumber);
  }, [certification?.certificates]);

  const resolvedLearnerPace = resolveEffectiveLearnerPacing(
    certification,
    examSettings || serverExamSettings
  );
  const dailyChapterStatus = getDailyChapterStatus(certification, nowTick);
  const effectivePacingMode: AcademyPacingMode = resolvedLearnerPace.pacingMode;
  const effectiveDaysPerSubject: number = resolvedLearnerPace.daysPerSubject;

  // Determine the single best "Next Step" hero action
  const nextStepInfo = useMemo(() => {
    if (tiers.length === 0) return null;
    const firstUncertified = tiers.find((t) => !t.passed);
    if (!firstUncertified) {
      return {
        kind: "ALL_DONE" as const,
        tier: tiers[tiers.length - 1],
        headline: "All 4 Certification Levels Complete",
        detail: "You have finished all 4 levels of your personal VACS learning plan and earned all certificates.",
        ctaLabel: "Open My Certificates",
      };
    }

    const cooldownMs = firstUncertified.cooldownUntilIso
      ? Math.max(0, Date.parse(firstUncertified.cooldownUntilIso) - nowTick)
      : 0;

    if (firstUncertified.state === "PAYWALL") {
      return {
        kind: "PAYWALL" as const,
        tier: firstUncertified,
        headline: `Unlock ${firstUncertified.title}`,
        detail: `Pay ${formatNaira(firstUncertified.tuitionRequiredNgn)} via Paystack to open the guided Study Library and exam.`,
        ctaLabel: `Pay ${formatNaira(firstUncertified.tuitionRequiredNgn)}`,
      };
    }

    if (cooldownMs > 0) {
      return {
        kind: "COOLDOWN" as const,
        tier: firstUncertified,
        headline: `Retake Wait Time for Level ${firstUncertified.tierNumber}`,
        detail: `You can try this exam again in ${formatCooldownRemaining(cooldownMs)}. Review your Study Library chapters while waiting.`,
        ctaLabel: "Open Study Library",
      };
    }

    if (firstUncertified.state === "PREP_ONLY") {
      const done = firstUncertified.completedModuleCount;
      const total = firstUncertified.totalModuleCount;
      const tierSubjs = subjectStatusesByTier[firstUncertified.tierId] || [];
      const waitingSubj = tierSubjs.find((s) => s.state === "PACING_WAIT");
      const openSubj = tierSubjs.find((s) => s.state === "OPEN");

      if (waitingSubj && !openSubj) {
        const waitMs = waitingSubj.unlocksAtIso
          ? Math.max(0, Date.parse(waitingSubj.unlocksAtIso) - nowTick)
          : waitingSubj.waitRemainingMs;
        if (waitMs > 0) {
          const waitCourse = courses.find((c) => c.id === waitingSubj.courseId);
          return {
            kind: "PREP" as const,
            tier: firstUncertified,
            headline: `Next Subject Opens in ${formatWaitDurationDaysHours(waitMs)}`,
            detail: `Your next subject follows your individual learning schedule (${done} of ${total} Level ${firstUncertified.tierNumber} subjects done). ${
              waitCourse?.title || "Your next assigned subject"
            } opens on your timetable soon. Review earlier chapters in the meantime.`,
            ctaLabel: "Review Study Library",
          };
        }
      }

      const openCourse = openSubj ? courses.find((c) => c.id === openSubj.courseId) : null;
      return {
        kind: "PREP" as const,
        tier: firstUncertified,
        headline: openCourse
          ? `Study Subject ${openSubj?.orderIndex || done + 1} of ${total}: ${openCourse.title}`
          : `Level ${firstUncertified.tierNumber} Classroom (${firstUncertified.shortName})`,
        detail: `Take one subject at a time (${done} of ${total} subjects complete). Read the 3 short chapters and pass the quick practice check to advance.`,
        ctaLabel:
          done === 0
            ? `Enter Level ${firstUncertified.tierNumber} Classroom`
            : `Continue Level ${firstUncertified.tierNumber} Classroom`,
      };
    }

    return {
      kind: "EXAM" as const,
      tier: firstUncertified,
      headline: `Ready for Level ${firstUncertified.tierNumber} Exam (${firstUncertified.shortName})`,
      detail: `All ${firstUncertified.totalModuleCount} weekly subjects are complete. Pass mark is ${firstUncertified.passMarkPct}%.`,
      ctaLabel: examOpenForLearner
        ? `Take Level ${firstUncertified.tierNumber} Exam`
        : `Review Level ${firstUncertified.tierNumber} Classroom`,
    };
  }, [tiers, nowTick, examOpenForLearner, subjectStatusesByTier, courses]);

  const pickFirstUnreadChapter = (chaptersRead: string[] | undefined): "c1" | "c2" | "c3" => {
    const read = new Set(chaptersRead || []);
    if (!read.has("c1")) return "c1";
    if (!read.has("c2")) return "c2";
    if (!read.has("c3")) return "c3";
    return "c1";
  };

  const openStudyNotesForTier = useCallback(
    (tierId: AcademyTierId) => {
      setExpandedTierId(tierId);
      const tierList = courses.filter((c) => c.tierId === tierId);
      const statuses = subjectStatusesByTier[tierId] || [];
      const openEval = statuses.find((s) => s.state === "OPEN");
      const waitEval = statuses.find((s) => s.state === "PACING_WAIT");
      const targetEval = openEval || waitEval || statuses[0];

      if (targetEval) {
        setSelectedCourseId(targetEval.courseId);
        setSelectedChapterId(pickFirstUnreadChapter(targetEval.chaptersRead));
      } else if (tierList.length > 0) {
        const firstIncomplete = tierList.find((c) => !completedModulesSet.has(c.id));
        setSelectedCourseId((firstIncomplete || tierList[0]).id);
        setSelectedChapterId("c1");
      }
      setPracticeAnswers({});
      setPracticeOutcome(null);
      setBanner(null);
    },
    [completedModulesSet, courses, subjectStatusesByTier]
  );

  // Pull a live school-fee check whenever a learner enters or switches to any Classroom (Level 1-4)
  const verifyAndOpenClassroom = useCallback(
    async (tierId: AcademyTierId, options?: { autoExpandIfAllowed?: boolean }) => {
      const autoExpand = options?.autoExpandIfAllowed !== false;
      if (isReviewer) {
        setTuitionDeniedNotice(null);
        if (autoExpand) openStudyNotesForTier(tierId);
        return;
      }

      setCheckingClassroomTierId(tierId);
      setBanner(null);
      try {
        const res = await checkClassroomAccessWithFallback(activeTargetUserId, tierId, {
          userType: inferredUserType,
          name: user?.fullName ? String(user.fullName) : undefined,
        });
        const data = res.data;
        if (!res.ok || !data) {
          setBanner({
            type: "error",
            text: data?.message || "Could not verify tuition fee status right now.",
          });
          return;
        }

        if (!data.tuitionPaid) {
          setExpandedTierId(null);
          setTuitionDeniedNotice({
            tierId: data.tierId,
            tierNumber: Number(data.tierNumber || 1) as AcademyTierNumber,
            shortName: data.shortName || "PCA",
            tierTitle: data.tierTitle || `Level ${data.tierNumber}`,
            tuitionRequiredNgn: Number(data.tuitionRequiredNgn || 35000),
            prerequisiteMet: Boolean(data.prerequisiteMet),
            message:
              data.message || "You haven't paid this tuition fee to access this class.",
          });
          return;
        }

        if (!data.prerequisiteMet) {
          setExpandedTierId(null);
          setTuitionDeniedNotice(null);
          setBanner({
            type: "error",
            text: data.message || `Complete Level ${Number(data.tierNumber) - 1} first.`,
          });
          return;
        }

        setTuitionDeniedNotice(null);
        if (autoExpand) {
          openStudyNotesForTier(tierId);
        }
      } catch {
        setBanner({
          type: "error",
          text: "Could not check your school fee status right now.",
        });
      } finally {
        setCheckingClassroomTierId(null);
      }
    },
    [
      activeTargetUserId,
      inferredUserType,
      isReviewer,
      openStudyNotesForTier,
      user?.fullName,
    ]
  );

  // Dynamically resolve which paid classroom level to open (never a static Level 1 link)
  useEffect(() => {
    if (isReviewer || loading || tiers.length === 0) return;
    const classroomTarget = resolveClassroomTarget(tiers, certification);
    const requestedTier =
      (initialTierId && tiers.find((t) => t.tierId === initialTierId)) ||
      (classroomTarget.classroomTier
        ? tiers.find((t) => t.tierId === classroomTarget.classroomTier!.tierId)
        : null) ||
      tiers.find((t) => !t.passed) ||
      tiers[0];
    if (!requestedTier) return;

    let active = true;
    (async () => {
      try {
        const res = await checkClassroomAccessWithFallback(
          activeTargetUserId,
          requestedTier.tierId,
          {
            userType: inferredUserType,
            name: user?.fullName ? String(user.fullName) : undefined,
          }
        );
        if (!res.ok || !res.data || !active) return;
        const data = res.data;
        if (!data.tuitionPaid) {
          setExpandedTierId(null);
          setTuitionDeniedNotice({
            tierId: data.tierId,
            tierNumber: Number(data.tierNumber || 1) as AcademyTierNumber,
            shortName: data.shortName || "PCA",
            tierTitle: data.tierTitle || requestedTier.title,
            tuitionRequiredNgn: Number(
              data.tuitionRequiredNgn || requestedTier.tuitionRequiredNgn
            ),
            prerequisiteMet: Boolean(data.prerequisiteMet),
            message:
              data.message || "You haven't paid this tuition fee to access this class.",
          });
        } else {
          setTuitionDeniedNotice(null);
          if (data.allowed) {
            openStudyNotesForTier(requestedTier.tierId);
          }
        }
      } catch {
        // ignore transient offline hiccup
      }
    })();

    return () => {
      active = false;
    };
  }, [
    activeTargetUserId,
    certification,
    inferredUserType,
    initialTierId,
    isReviewer,
    loading,
    openStudyNotesForTier,
    tiers,
    user?.fullName,
  ]);

  const handleSelectSubject = (courseId: string, subjEval?: SubjectAccessEvaluation) => {
    setSelectedCourseId(courseId);
    setSelectedChapterId(pickFirstUnreadChapter(subjEval?.chaptersRead));
    setPracticeAnswers({});
    setPracticeOutcome(null);
  };

  const handleMarkChapterRead = async (courseId: string, chapterId: "c1" | "c2" | "c3") => {
    setMarkingModuleId(`${courseId}:${chapterId}`);
    setBanner(null);
    try {
      const res = await markChapterCompleteWithFallback(
        activeTargetUserId,
        courseId,
        chapterId
      );
      const data = res.data;
      if (!res.ok) {
        setBanner({ type: "error", text: data?.message || "Could not save chapter progress." });
        return;
      }
      const nextRead = new Set<string>(data?.chaptersRead || []);
      if (chapterId === "c1" && !nextRead.has("c2")) {
        setSelectedChapterId("c2");
      } else if (chapterId === "c2" && !nextRead.has("c3")) {
        setSelectedChapterId("c3");
      }
      setBanner({
        type: "success",
        text:
          nextRead.size >= 3
            ? "All 3 chapters read! Take the 2-question Practice Check below to finish this subject."
            : "Chapter saved. Continue to the next chapter.",
      });
      await loadCurriculum();
    } catch {
      setBanner({ type: "error", text: "Could not save chapter progress right now." });
    } finally {
      setMarkingModuleId(null);
    }
  };

  const handleSubmitPracticeCheck = async (
    courseId: string,
    unit: SanitizedStudyLibraryUnit
  ) => {
    const missing = unit.practiceChecks.some((pq) => !practiceAnswers[pq.id]);
    if (missing) {
      setBanner({
        type: "error",
        text: "Please pick an answer for both Practice Check questions before submitting.",
      });
      return;
    }

    setSubmittingPractice(true);
    setBanner(null);
    try {
      const res = await submitPracticeCheckWithFallback(
        activeTargetUserId,
        courseId,
        practiceAnswers
      );
      const data = res.data;
      if (!res.ok) {
        setBanner({
          type: "error",
          text: data?.message || "Could not check practice answers right now.",
        });
        return;
      }

      setPracticeOutcome({
        courseId,
        passed: Boolean(data.passed),
        scorePct: Number(data.scorePct || 0),
        correctCount: Number(data.correctCount || 0),
        total: Number(data.total || unit.practiceChecks.length),
        message: data.message || "",
        breakdown: data.breakdown || [],
      });

      if (data.passed) {
        setBanner({ type: "success", text: data.message });
        await loadCurriculum();
        await loadQueue();
      } else {
        setBanner({
          type: "error",
          text: data.message || "Review the explanation notes below and try again.",
        });
      }
    } catch {
      setBanner({ type: "error", text: "Could not check practice answers right now." });
    } finally {
      setSubmittingPractice(false);
    }
  };

  const handleStartPaystackCheckout = async (tier: TierStatusResponse) => {
    setPayingTierId(tier.tierId);
    setBanner(null);
    try {
      const res = await initializeTuitionWithFallback({
        userId: activeTargetUserId,
        tierId: tier.tierId,
        email: user?.email || undefined,
        learnerName: certification?.caregiverName || user?.fullName || undefined,
        userType: inferredUserType,
        returnPath: onGoToTuition ? "/portal/student/tuition" : "/dashboard/academy",
      });
      const data = res.data;
      if (!res.ok) {
        setBanner({
          type: "error",
          text: data?.message || "Could not start Paystack checkout right now.",
        });
        return;
      }
      if (data.alreadyPaid) {
        setBanner({ type: "success", text: data.message });
        await loadCurriculum();
        return;
      }
      if (data.mode === "PAYSTACK_LIVE" && data.authorizationUrl) {
        window.location.assign(data.authorizationUrl);
        return;
      }
      if (data.mode === "PREVIEW_CHECKOUT" && data.reference) {
        setPendingCheckout({
          reference: data.reference,
          tierId: tier.tierId,
          tierNumber: tier.tierNumber,
          tierTitle: tier.title,
          amountNgn: Number(data.amountNgn || tier.tuitionRequiredNgn || tier.publicTuitionNgn),
          originalAmountNgn: data.originalAmountNgn ? Number(data.originalAmountNgn) : undefined,
          referralDiscountNgn: data.referralDiscountNgn ? Number(data.referralDiscountNgn) : undefined,
          referredByHandle: data.referredByHandle || null,
        });
      }
    } catch {
      setBanner({
        type: "error",
        text: "Could not start Paystack checkout right now.",
      });
    } finally {
      setPayingTierId(null);
    }
  };

  const handleConfirmPreviewPayment = async () => {
    if (!pendingCheckout) return;
    setVerifyingPayment(true);
    setBanner(null);
    try {
      const res = await verifyTuitionWithFallback({
        userId: activeTargetUserId,
        reference: pendingCheckout.reference,
        confirmPreview: true,
      });
      const data = res.data;
      if (!res.ok) {
        setBanner({ type: "error", text: data?.message || "Payment check did not finish." });
        return;
      }
      const paidTier = pendingCheckout.tierId;
      setPendingCheckout(null);
      setTuitionDeniedNotice(null);
      setBanner({
        type: "success",
        text: data?.message || "Payment confirmed. Classroom unlocked.",
      });
      await loadCurriculum();
      if (onTuitionUpdated) await onTuitionUpdated();
      openStudyNotesForTier(paidTier);
    } catch {
      setBanner({ type: "error", text: "Could not confirm payment right now." });
    } finally {
      setVerifyingPayment(false);
    }
  };

  const startExamForTier = (tier: TierStatusResponse) => {
    setExamAnswers({});
    setExamOutcome(null);
    setExamQuestionIdx(0);
    setExamSecondsLeft(examDurationSecs);
    setExamTierId(tier.tierId);
    setBanner(null);
  };

  const activeExamTier = useMemo(
    () => (examTierId ? tiers.find((t) => t.tierId === examTierId) || null : null),
    [tiers, examTierId]
  );

  const activeExamQuestions = useMemo(
    () => (examTierId ? questionsByTier[examTierId] || [] : []),
    [questionsByTier, examTierId]
  );

  const handleSubmitExam = useCallback(
    async (timedOut = false) => {
      if (!examTierId || !activeExamTier) return;
      if (!timedOut && activeExamQuestions.some((q) => !examAnswers[q.id])) {
        setBanner({
          type: "error",
          text: "Answer all questions before submitting your exam.",
        });
        return;
      }
      setSubmittingExam(true);
      setBanner(null);
      try {
        const res = await submitTierExamWithFallback(
          activeTargetUserId,
          examTierId,
          examAnswers,
          timedOut,
          reviewerRoleHeader
        );
        const data = res.data;
        if (!res.ok) {
          setBanner({
            type: "error",
            text: data?.message || "Could not grade exam right now.",
          });
          setExamTierId(null);
          await loadCurriculum();
          return;
        }
        setExamOutcome({
          tierId: examTierId,
          passed: Boolean(data.passed),
          scorePct: Number(data.scorePct || 0),
          passMarkPct: Number(data.passMarkPct || activeExamTier.passMarkPct),
          message: timedOut ? `Time ended and your answers were submitted. ${data.message}` : data.message,
          cooldownUntilIso: data.cooldownUntilIso || null,
          mintedCertificate: data.mintedCertificate || null,
          domainSummary: data.domainSummary || [],
          breakdown: data.breakdown || [],
        });
        setExamTierId(null);
        await loadCurriculum();
        await loadQueue();
      } catch {
        setBanner({ type: "error", text: "Could not submit exam right now." });
      } finally {
        setSubmittingExam(false);
      }
    },
    [
      activeExamQuestions,
      activeExamTier,
      activeTargetUserId,
      examAnswers,
      examTierId,
      loadCurriculum,
      loadQueue,
      reviewerRoleHeader,
    ]
  );

  useEffect(() => {
    if (!examTierId || submittingExam) return;
    if (examSecondsLeft <= 0) {
      handleSubmitExam(true);
      return;
    }
    const id = setInterval(() => {
      setExamSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [examTierId, examSecondsLeft, submittingExam, handleSubmitExam]);

  const handlePromotionAction = async (
    targetUserId: string,
    action:
      | "UPDATE_METRICS"
      | "APPROVE_TIER_3"
      | "APPROVE_TIER_4"
      | "RN_SIGNOFF_TIER_4"
      | "WAIVE_TUITION"
      | "WAIVE_PENALTY"
      | "ADVANCE_SUBJECT_WEEK",
    extra?: {
      resetCooldownTierId?: AcademyTierId;
      waiveTierNumber?: AcademyTierNumber;
      advanceCourseId?: string;
    }
  ) => {
    if (!reviewerRoleHeader) return;
    setBusyActionUserId(targetUserId);
    setBanner(null);
    try {
      const res = await promoteLearnerWithFallback(reviewerRoleHeader, {
        userId: targetUserId,
        action,
        reviewerRole: reviewerRoleHeader,
        reviewerName: user?.fullName || reviewerRoleHeader,
        verifiedShiftsCount: shiftDrafts[targetUserId],
        criticalInfractions: infractionDrafts[targetUserId],
        ...extra,
      });
      const data = res.data;
      if (!res.ok) {
        setBanner({ type: "error", text: data?.message || "Could not update learner record." });
        return;
      }
      setBanner({ type: "success", text: data.message || "Learner record updated." });
      await loadQueue();
      await loadCurriculum();
    } catch {
      setBanner({ type: "error", text: "Could not update learner record right now." });
    } finally {
      setBusyActionUserId(null);
    }
  };

  const displayUserType = certification?.userType || inferredUserType;
  const currentRankCode = certification?.currentRank || "NCA";
  const highestLevel = Number(certification?.highestCertifiedLevel || 0);

  const supervisorMetrics = useMemo(() => {
    const publicCount = queueRecords.filter((r) => r.certification.userType === "PUBLIC").length;
    const staffCount = queueRecords.length - publicCount;
    const certifiedCount = queueRecords.filter(
      (r) => Number(r.certification.highestCertifiedLevel || 0) >= 1
    ).length;
    const waitingCount = queueRecords.filter(({ certification: rec }) => {
      const recPace = resolveEffectiveLearnerPacing(rec, examSettings || serverExamSettings);
      const hasUnpaid = ([1, 2, 3, 4] as AcademyTierNumber[]).some(
        (lvl) =>
          !(rec.paidLevels || []).includes(lvl) &&
          Number(rec.highestCertifiedLevel || 0) < lvl
      );
      const hasWaitingSubj = ACADEMY_TIERS.some((t) =>
        evaluateTierSubjects(t.tierId, rec, {
          pacingMode: recPace.pacingMode,
          daysPerSubject: recPace.daysPerSubject,
          nowMs: nowTick,
        }).some((s) => s.state === "PACING_WAIT" && s.waitRemainingMs > 0)
      );
      return hasUnpaid || hasWaitingSubj || Number(rec.pendingPenaltyNgn || 0) > 0;
    }).length;
    return {
      total: queueRecords.length,
      publicCount,
      staffCount,
      certifiedCount,
      waitingCount,
    };
  }, [queueRecords, examSettings, serverExamSettings, nowTick]);

  const filteredQueueRecords = useMemo(() => {
    const q = supervisorSearch.trim().toLowerCase();
    return queueRecords.filter(({ certification: rec }) => {
      if (supervisorFilter === "PUBLIC" && rec.userType !== "PUBLIC") return false;
      if (supervisorFilter === "STAFF" && rec.userType === "PUBLIC") return false;
      if (supervisorFilter === "ACTION_NEEDED") {
        const recPace = resolveEffectiveLearnerPacing(rec, examSettings || serverExamSettings);
        const hasCooldown = ACADEMY_TIERS.some(
          (t) =>
            rec.cooldowns?.[t.tierId] &&
            Date.parse(rec.cooldowns[t.tierId] as string) > nowTick
        );
        const hasWaitingSubj = ACADEMY_TIERS.some((t) =>
          evaluateTierSubjects(t.tierId, rec, {
            pacingMode: recPace.pacingMode,
            daysPerSubject: recPace.daysPerSubject,
            nowMs: nowTick,
          }).some((s) => s.state === "PACING_WAIT" && s.waitRemainingMs > 0)
        );
        const unpaidL1 =
          !(rec.paidLevels || []).includes(1) && Number(rec.highestCertifiedLevel || 0) < 1;
        const hasPenalty = Number(rec.pendingPenaltyNgn || 0) > 0;
        if (!hasCooldown && !hasWaitingSubj && !unpaidL1 && !hasPenalty) return false;
      }
      if (!q) return true;
      const haystack = `${rec.caregiverName || ""} ${rec.userId} ${rec.currentRank || ""}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [queueRecords, supervisorFilter, supervisorSearch, examSettings, serverExamSettings, nowTick]);

  if (loading && !certification) {
    return (
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-8 text-center text-sm font-medium text-[#667085]">
        Loading VACS Academy certification track...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Feedback Banner */}
      {banner && (
        <div
          className={cn(
            "p-4 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-between gap-3",
            banner.type === "success"
              ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            {banner.type === "success" ? (
              <CheckCircle2 size={16} className="shrink-0" />
            ) : (
              <ShieldAlert size={16} className="shrink-0" />
            )}
            <span>{banner.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Dismiss message"
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer shrink-0"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* SUPERVISOR-FIRST DESK (Super Admin & RN Supervisor) */}
      {isReviewer && (
        <div className="space-y-5">
          {/* Executive School Metrics Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 tabular-nums">
              <p className="text-xs font-semibold text-[#667085]">All Enrolled Learners</p>
              <p className="text-2xl font-extrabold text-[#212E61] mt-1">{supervisorMetrics.total}</p>
              <p className="text-[11px] font-medium text-[#667085] mt-0.5">Staff &amp; Public School</p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 tabular-nums">
              <p className="text-xs font-semibold text-[#667085]">Public Students</p>
              <p className="text-2xl font-extrabold text-[#86602B] mt-1">{supervisorMetrics.publicCount}</p>
              <p className="text-[11px] font-medium text-[#667085] mt-0.5">{supervisorMetrics.staffCount} Staff on track</p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 tabular-nums">
              <p className="text-xs font-semibold text-[#667085]">Certified Graduates</p>
              <p className="text-2xl font-extrabold text-[#065F46] mt-1">{supervisorMetrics.certifiedCount}</p>
              <p className="text-[11px] font-medium text-[#667085] mt-0.5">Passed Level 1 or higher</p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 tabular-nums">
              <p className="text-xs font-semibold text-[#667085]">Need Fee or Unlock</p>
              <p className="text-2xl font-extrabold text-[#212E61] mt-1">{supervisorMetrics.waitingCount}</p>
              <p className="text-[11px] font-medium text-[#667085] mt-0.5">Tuition due or pacing wait</p>
            </div>
          </div>

          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#E6EAF0]">
              <div className="flex items-center gap-2.5">
                <Users size={18} className="text-[#212E61] shrink-0" />
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-[#212E61]">
                    School Oversight, Tuition Waivers &amp; Rank Approvals
                  </h3>
                  <p className="text-xs text-[#667085]">
                    Approve promotions, waive fees, advance weekly study locks, clear exam waits, or inspect a student&apos;s view.
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold text-[#667085] tabular-nums shrink-0">
                Showing {filteredQueueRecords.length} of {queueRecords.length}
              </span>
            </div>

            {/* Search & Filter Row */}
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={supervisorSearch}
                onChange={(e) => setSupervisorSearch(e.target.value)}
                placeholder="Search student or caregiver name, ID, or rank..."
                className="flex-1 h-10 px-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs font-medium text-[#263044] outline-none focus:border-[#212E61]"
              />
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl shrink-0">
                {(
                  [
                    { id: "ALL", label: "All" },
                    { id: "PUBLIC", label: "Public Students" },
                    { id: "STAFF", label: "Staff" },
                    { id: "ACTION_NEEDED", label: "Need Action" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSupervisorFilter(tab.id)}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors",
                      supervisorFilter === tab.id
                        ? "bg-[#212E61] text-white"
                        : "text-[#667085] hover:text-[#212E61]"
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {filteredQueueRecords.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#667085] bg-[#F7F8FA] rounded-xl border border-[#E6EAF0]">
                  No learners match your search or filter.
                </div>
              ) : (
                filteredQueueRecords.map(({ certification: rec }) => {
                  const passedSet = new Set(rec.passedTiers);
                  const canApproveTier3 =
                    !rec.tier3PromotionApproved &&
                    passedSet.has("TIER_1") &&
                    passedSet.has("TIER_2") &&
                    rec.verifiedShiftsCount >= 10 &&
                    rec.criticalInfractions === 0;
                  const canApproveTier4 =
                    !rec.tier4PromotionApproved &&
                    passedSet.has("TIER_1") &&
                    passedSet.has("TIER_2") &&
                    passedSet.has("TIER_3") &&
                    rec.verifiedShiftsCount >= 25 &&
                    rec.criticalInfractions === 0;
                  const canSignOffTier4 = !rec.rnSignOffTier4 && passedSet.has("TIER_4");

                  const activeCooldownTiers = ACADEMY_TIERS.filter(
                    (t) =>
                      rec.cooldowns?.[t.tierId] &&
                      Date.parse(rec.cooldowns[t.tierId] as string) > nowTick
                  );

                  const nextUnpaidLevel = ([1, 2, 3, 4] as AcademyTierNumber[]).find(
                    (lvl) =>
                      !(rec.paidLevels || []).includes(lvl) &&
                      Number(rec.highestCertifiedLevel || 0) < lvl
                  );

                  const recPace = resolveEffectiveLearnerPacing(
                    rec,
                    examSettings || serverExamSettings
                  );
                  const waitingWeekSubject = ACADEMY_TIERS.flatMap((t) =>
                    evaluateTierSubjects(t.tierId, rec, {
                      pacingMode: recPace.pacingMode,
                      daysPerSubject: recPace.daysPerSubject,
                      nowMs: nowTick,
                    })
                  ).find((s) => s.state === "PACING_WAIT" && s.waitRemainingMs > 0);

                  const isInspectingThis =
                    showLearnerPreview && activeTargetUserId === rec.userId;

                  return (
                    <div
                      key={rec.userId}
                      className={cn(
                        "p-4 rounded-xl border space-y-3 transition-colors",
                        isInspectingThis
                          ? "bg-[#EEF6F6]/70 border-[#212E61]"
                          : "bg-[#F7F8FA] border-[#E6EAF0]"
                      )}
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-[#212E61]">
                              {rec.caregiverName || rec.userId}
                            </p>
                            <span
                              className={cn(
                                "px-2 py-0.5 rounded-md text-[11px] font-semibold border",
                                rec.userType === "PUBLIC"
                                  ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                                  : "bg-[#EEF6F6] text-[#0F4C5C] border-[#A3C7CF]"
                              )}
                            >
                              {rec.userType === "PUBLIC" ? "Public Student" : "Care Staff"}
                            </span>
                            <span className="text-xs font-bold text-[#86602B] tabular-nums">
                              Level {rec.highestCertifiedLevel || 0} of 4
                            </span>
                            {Number(rec.pendingPenaltyNgn || 0) > 0 && (
                              <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#FEE2E2] text-[#991B1B] border border-[#FECACA] tabular-nums">
                                Penalty Due: {formatNaira(rec.pendingPenaltyNgn || 0)}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#667085] mt-1 tabular-nums">
                            Rank: {RANK_LABELS[rec.currentRank] || rec.currentRank} · Fees Paid:{" "}
                            {(rec.paidLevels || []).length === 4
                              ? "Full (₦240,000)"
                              : (rec.paidLevels || []).length > 0
                              ? `L${(rec.paidLevels || []).join(", L")}`
                              : "None yet"}{" "}
                            · Pace:{" "}
                            {recPace.paceLabel} ({recPace.paceTag}){" "}
                            · Passed: {rec.passedTiers.length > 0 ? rec.passedTiers.join(", ") : "None"}
                          </p>
                        </div>

                        {rec.userType === "STAFF" && (
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <label className="text-xs font-semibold text-[#263044] flex items-center gap-1.5">
                              Shifts:
                              <input
                                type="number"
                                min={0}
                                value={shiftDrafts[rec.userId] ?? rec.verifiedShiftsCount}
                                onChange={(e) =>
                                  setShiftDrafts((prev) => ({
                                    ...prev,
                                    [rec.userId]: Math.max(0, Number(e.target.value)),
                                  }))
                                }
                                className="w-16 h-9 px-2 rounded-lg bg-white border border-[#E6EAF0] text-xs font-bold tabular-nums"
                              />
                            </label>
                            <label className="text-xs font-semibold text-[#263044] flex items-center gap-1.5">
                              Infractions:
                              <input
                                type="number"
                                min={0}
                                value={infractionDrafts[rec.userId] ?? rec.criticalInfractions}
                                onChange={(e) =>
                                  setInfractionDrafts((prev) => ({
                                    ...prev,
                                    [rec.userId]: Math.max(0, Number(e.target.value)),
                                  }))
                                }
                                className="w-14 h-9 px-2 rounded-lg bg-white border border-[#E6EAF0] text-xs font-bold tabular-nums"
                              />
                            </label>
                            <Button
                              type="button"
                              variant="outline"
                              disabled={busyActionUserId === rec.userId}
                              onClick={() => handlePromotionAction(rec.userId, "UPDATE_METRICS")}
                              className="h-9 px-3 rounded-lg text-xs font-bold whitespace-nowrap"
                            >
                              Save Shifts
                            </Button>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E6EAF0]">
                        <Button
                          type="button"
                          variant={isInspectingThis ? "primary" : "outline"}
                          onClick={() => {
                            if (isInspectingThis) {
                              setShowLearnerPreview(false);
                            } else {
                              setInspectedUserId(rec.userId);
                              setExpandedTierId(null);
                              setExamTierId(null);
                              setExamOutcome(null);
                              setShowLearnerPreview(true);
                            }
                          }}
                          className="h-9 px-3.5 rounded-lg text-xs font-bold whitespace-nowrap"
                        >
                          {isInspectingThis ? "Hide Student View" : "Inspect Progress"}
                        </Button>

                        {rec.userType === "STAFF" && (
                          <>
                            <Button
                              type="button"
                              disabled={!canApproveTier3 || busyActionUserId === rec.userId}
                              onClick={() => handlePromotionAction(rec.userId, "APPROVE_TIER_3")}
                              className="h-9 px-3.5 rounded-lg text-xs font-bold disabled:opacity-45 whitespace-nowrap"
                            >
                              {rec.tier3PromotionApproved ? "Level 3 Field Approved" : "Approve Level 3"}
                            </Button>

                            <Button
                              type="button"
                              disabled={!canApproveTier4 || busyActionUserId === rec.userId}
                              onClick={() => handlePromotionAction(rec.userId, "APPROVE_TIER_4")}
                              className="h-9 px-3.5 rounded-lg text-xs font-bold disabled:opacity-45 whitespace-nowrap"
                            >
                              {rec.tier4PromotionApproved ? "Level 4 Field Approved" : "Approve Level 4"}
                            </Button>

                            <Button
                              type="button"
                              disabled={!canSignOffTier4 || busyActionUserId === rec.userId}
                              onClick={() => handlePromotionAction(rec.userId, "RN_SIGNOFF_TIER_4")}
                              className="h-9 px-3.5 rounded-lg text-xs font-bold bg-[#065F46] hover:bg-[#064E3B] text-white disabled:opacity-45 whitespace-nowrap"
                            >
                              <Award size={14} className="mr-1.5" />
                              {rec.rnSignOffTier4 ? "RN Sign-Off Complete" : "RN Final Sign-Off"}
                            </Button>
                          </>
                        )}

                        {isSuperAdmin && nextUnpaidLevel && (
                          <Button
                            type="button"
                            variant="outline"
                            disabled={busyActionUserId === rec.userId}
                            onClick={() =>
                              handlePromotionAction(rec.userId, "WAIVE_TUITION", {
                                waiveTierNumber: nextUnpaidLevel,
                              })
                            }
                            className="h-9 px-3 rounded-lg text-xs font-bold whitespace-nowrap"
                          >
                            <Unlock size={13} className="mr-1" /> Waive Level {nextUnpaidLevel} Fee
                          </Button>
                        )}

                        {waitingWeekSubject && (
                          <Button
                            type="button"
                            variant="outline"
                            disabled={busyActionUserId === rec.userId}
                            onClick={() =>
                              handlePromotionAction(rec.userId, "ADVANCE_SUBJECT_WEEK", {
                                advanceCourseId: waitingWeekSubject.courseId,
                              })
                            }
                            className="h-9 px-3 rounded-lg text-xs font-bold border-sky-300 text-[#212E61] whitespace-nowrap"
                          >
                            <Unlock size={13} className="mr-1" /> Unlock Next Week
                          </Button>
                        )}

                        {Number(rec.pendingPenaltyNgn || 0) > 0 && (
                          <Button
                            type="button"
                            variant="outline"
                            disabled={busyActionUserId === rec.userId}
                            onClick={() => handlePromotionAction(rec.userId, "WAIVE_PENALTY")}
                            className="h-9 px-3 rounded-lg text-xs font-bold border-rose-300 text-[#991B1B] whitespace-nowrap"
                          >
                            <Unlock size={13} className="mr-1" /> Waive Penalty ({formatNaira(rec.pendingPenaltyNgn || 0)})
                          </Button>
                        )}

                        {isSuperAdmin &&
                          activeCooldownTiers.map((t) => (
                            <Button
                              key={t.tierId}
                              type="button"
                              variant="outline"
                              disabled={busyActionUserId === rec.userId}
                              onClick={() =>
                                handlePromotionAction(rec.userId, "UPDATE_METRICS", {
                                  resetCooldownTierId: t.tierId,
                                })
                              }
                              className="h-9 px-3 rounded-lg text-xs font-bold border-amber-300 text-amber-900 whitespace-nowrap"
                            >
                              Clear Level {t.tierNumber} Wait
                            </Button>
                          ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* LEARNER CLASSROOM VIEW (Shown directly for Caregivers/Students; Opt-in Inspection Preview ONLY for Supervisors) */}
      {(!isReviewer || showLearnerPreview) && (
        <div className="space-y-6">
          {isReviewer && (
            <div className="rounded-2xl bg-[#EEF2FF] border border-[#C7D2FE] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#212E61]">
                  Inspecting Student Progress: {certification?.caregiverName || activeTargetUserId}
                </p>
                <p className="text-xs text-[#475569]">
                  Read-only admin preview of what this learner sees in their 4-level classroom.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLearnerPreview(false)}
                className="px-3.5 py-2 rounded-xl bg-white border border-[#C7D2FE] text-xs font-bold text-[#212E61] hover:bg-[#F7F8FA] cursor-pointer shrink-0"
              >
                Close Student Preview
              </button>
            </div>
          )}

          {/* 1. Clean Learner Header */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#86602B]">
                  <GraduationCap size={15} />
                  <span>VACS Progressive Certification</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#212E61] tracking-tight truncate">
                  {certification?.caregiverName || user?.fullName || "Academy Learner"}
                </h2>
                <p className="text-xs sm:text-sm text-[#667085] tabular-nums">
                  <span>
                    {displayUserType === "STAFF" ? "Staff Learner · Schooling Track" : "Academy Student"}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span>Level: {highestLevel} of 4 Certified</span>
                  <span aria-hidden="true"> · </span>
                  <span>Rank: {RANK_LABELS[currentRankCode] || currentRankCode}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {isReviewer && queueRecords.length > 0 && (
                  <select
                    aria-label="Inspect Learner Record"
                    value={activeTargetUserId}
                    onChange={(e) => {
                      setInspectedUserId(e.target.value);
                      setExpandedTierId(null);
                      setExamTierId(null);
                      setExamOutcome(null);
                      setBanner(null);
                    }}
                    className="h-11 px-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs font-bold text-[#212E61] cursor-pointer"
                  >
                    {queueRecords.map((item) => (
                      <option key={item.certification.userId} value={item.certification.userId}>
                        {item.certification.caregiverName || item.certification.userId} (
                        {item.certification.userType === "PUBLIC" ? "Public" : "Staff"} · L
                        {item.certification.highestCertifiedLevel || 0})
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => setVaultOpen(true)}
                  className="inline-flex items-center gap-2 h-11 px-4 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] hover:bg-white hover:border-[#212E61] text-xs font-bold text-[#212E61] whitespace-nowrap cursor-pointer transition-colors"
                >
                  <Award size={16} className="text-[#86602B]" />
                  <span className="tabular-nums">
                    {isReviewer ? "Learner Certificates" : "My Certificates"} ({earnedCertificates.length})
                  </span>
                </button>
              </div>
            </div>

            {/* 16-Week Study Program & Non-Medical Guardrail Strip */}
            <div className="mt-4 pt-4 border-t border-[#E6EAF0] space-y-2.5 text-xs text-[#475569]">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-semibold text-[#212E61] tabular-nums">
                <span>
                  Course Length:{" "}
                  {effectivePacingMode === "ACCELERATED"
                    ? COURSE_PROGRAM_SUMMARY.expressDurationLabel
                    : COURSE_PROGRAM_SUMMARY.totalMonthsLabel}
                </span>
                <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                <span>
                  Subjects Finished: {completedModulesSet.size} of {COURSE_PROGRAM_SUMMARY.totalSubjects}
                </span>
                <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                <span>
                  Study Pace:{" "}
                  {effectivePacingMode === "FLEXIBLE"
                    ? "Self-Paced (Immediate Unlock)"
                    : effectivePacingMode === "ACCELERATED"
                    ? `Express Pace (${effectiveDaysPerSubject} days per subject)`
                    : `Standard 3–4 Month (${effectiveDaysPerSubject} days per subject)`}
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck size={16} className="text-[#212E61] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong className="text-[#212E61]">Non-Medical Care Scope:</strong> Study one subject at a time. Caregivers help with daily living, observe safety changes, and call a nurse or emergency help right away. Never diagnose or give prescription injections.
                </p>
              </div>
            </div>
          </div>

      {/* Classroom Switcher Dropdown (Learners) */}
      {!isReviewer && tiers.length > 0 && (
        <AcademyQuickNav
          mode="classroom"
          currentTierId={expandedTierId}
          onSelectTier={(tierId) => {
            const targetTier = tiers.find((t) => t.tierId === tierId);
            if (targetTier && !targetTier.tuitionPaid && targetTier.state === "PAYWALL" && onGoToTuition) {
              onGoToTuition(tierId);
            } else {
              verifyAndOpenClassroom(tierId);
            }
          }}
        />
      )}

      {/* Unpaid Tuition Referral Gate (Shown whenever a classroom fee check fails) */}
      {!isReviewer && tuitionDeniedNotice && (
        <div
          role="alert"
          className="bg-[#FEF2F2] border border-[#FECACA] rounded-2xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-white border border-[#FECACA] text-[#991B1B] flex items-center justify-center shrink-0">
                <Lock size={20} />
              </div>
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-[#991B1B]">
                  Classroom Fee Check · Level {tuitionDeniedNotice.tierNumber} ({tuitionDeniedNotice.shortName})
                </p>
                <h3 className="text-base sm:text-lg font-extrabold text-[#7F1D1D] leading-snug">
                  {tuitionDeniedNotice.message}
                </h3>
                <p className="text-xs sm:text-sm text-[#7F1D1D]/90 leading-relaxed tabular-nums">
                  School fee for {tuitionDeniedNotice.tierTitle} is{" "}
                  <strong>{formatNaira(tuitionDeniedNotice.tuitionRequiredNgn)}</strong> (or{" "}
                  <strong>{formatNaira(FULL_PROGRAM_TUITION_NGN)} Full Tuition</strong> across all 4 levels with flexible daily chapter pacing).{" "}
                  {tuitionDeniedNotice.prerequisiteMet
                    ? "Please pay your school fees first to enter this classroom."
                    : `Complete Level ${tuitionDeniedNotice.tierNumber - 1} and pay this level's fee to enter.`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {onGoToTuition ? (
                <Button
                  type="button"
                  variant="gold"
                  onClick={() => onGoToTuition(tuitionDeniedNotice.tierId)}
                  className="h-11 px-5 rounded-xl text-xs font-bold gap-2 whitespace-nowrap"
                >
                  <CreditCard size={15} />
                  <span>Go to School Fees &amp; Pay</span>
                </Button>
              ) : tuitionDeniedNotice.prerequisiteMet ? (
                (() => {
                  const targetTierObj = tiers.find(
                    (t) => t.tierId === tuitionDeniedNotice.tierId
                  );
                  return targetTierObj ? (
                    <Button
                      type="button"
                      variant="gold"
                      disabled={payingTierId === targetTierObj.tierId}
                      onClick={() => handleStartPaystackCheckout(targetTierObj)}
                      className="h-11 px-5 rounded-xl text-xs font-bold gap-2 whitespace-nowrap"
                    >
                      <CreditCard size={15} />
                      <span>
                        {payingTierId === targetTierObj.tierId
                          ? "Opening Checkout..."
                          : `Pay ${formatNaira(tuitionDeniedNotice.tuitionRequiredNgn)}`}
                      </span>
                    </Button>
                  ) : null;
                })()
              ) : null}

              {onBackToHome && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={onBackToHome}
                  className="h-11 px-4 rounded-xl text-xs font-bold bg-white whitespace-nowrap"
                >
                  Back to Home
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Pending Penalty Fee Clearance Banner inside Classroom */}
      {!isReviewer && Number(certification?.pendingPenaltyNgn || 0) > 0 && (
        <div
          role="alert"
          className="bg-[#FEF2F2] border border-[#FECACA] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-[#991B1B]">
              Penalty Fee Balance Due
            </p>
            <h3 className="text-base font-extrabold text-[#7F1D1D] tabular-nums">
              {formatNaira(certification?.pendingPenaltyNgn || 0)} Penalty Fee Must Be Settled
            </h3>
            <p className="text-xs text-[#7F1D1D]/90 leading-relaxed">
              {certification?.penaltyReason ||
                "Go to School Fees to settle this fee and clear your exam retake wait or past fast-track balance."}
            </p>
          </div>
          {onGoToTuition && (
            <Button
              type="button"
              variant="gold"
              onClick={() => onGoToTuition()}
              className="h-11 px-5 rounded-xl text-xs font-bold gap-2 whitespace-nowrap shrink-0"
            >
              <CreditCard size={15} />
              <span>Pay Penalty on School Fees</span>
            </Button>
          )}
        </div>
      )}

      {/* 2. Dynamic "Your Next Step" Hero Card */}
      {nextStepInfo && !examTierId && !examOutcome && (
        <div className="bg-[#212E61] text-white rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-[#CEA663]">
              Your Next Step
            </p>
            <h3 className="text-lg sm:text-xl font-bold tracking-tight">
              {nextStepInfo.headline}
            </h3>
            <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
              {nextStepInfo.detail}
            </p>
          </div>

          <Button
            type="button"
            variant="gold"
            disabled={payingTierId === nextStepInfo.tier.tierId}
            onClick={() => {
              if (nextStepInfo.kind === "ALL_DONE") {
                setVaultOpen(true);
              } else if (nextStepInfo.kind === "PAYWALL") {
                if (onGoToTuition) {
                  onGoToTuition(nextStepInfo.tier.tierId);
                } else {
                  handleStartPaystackCheckout(nextStepInfo.tier);
                }
              } else if (nextStepInfo.kind === "PREP" || nextStepInfo.kind === "COOLDOWN") {
                verifyAndOpenClassroom(nextStepInfo.tier.tierId);
              } else if (nextStepInfo.kind === "EXAM") {
                if (examOpenForLearner) {
                  startExamForTier(nextStepInfo.tier);
                } else {
                  verifyAndOpenClassroom(nextStepInfo.tier.tierId);
                }
              }
            }}
            className="h-11 px-5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0"
          >
            {payingTierId === nextStepInfo.tier.tierId
              ? "Opening Checkout..."
              : nextStepInfo.ctaLabel}
          </Button>
        </div>
      )}

      {/* Exam Results Summary Panel (shown right above levels after submission) */}
      {examOutcome && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E6EAF0]">
            <div className="space-y-1">
              <p
                className={cn(
                  "text-xs font-bold uppercase tracking-wider",
                  examOutcome.passed ? "text-[#065F46]" : "text-[#991B1B]"
                )}
              >
                {examOutcome.passed ? "Level Passed · Certificate Issued" : "Try Again After 24-Hour Wait"}
              </p>
              <h3 className="text-lg sm:text-xl font-bold text-[#212E61]">
                {examOutcome.message}
              </h3>
            </div>
            <div className="text-left sm:text-right shrink-0 tabular-nums">
              <p
                className={cn(
                  "text-2xl font-mono font-bold",
                  examOutcome.passed ? "text-[#065F46]" : "text-[#991B1B]"
                )}
              >
                {examOutcome.scorePct}%
              </p>
              <p className="text-xs text-[#667085]">Pass mark: {examOutcome.passMarkPct}%</p>
            </div>
          </div>

          {examOutcome.mintedCertificate && (
            <div className="p-4 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs font-bold text-[#212E61]">
                  Official Certificate Number:{" "}
                  <span className="font-mono">{examOutcome.mintedCertificate.certId}</span>
                </p>
                <p className="text-xs text-[#475569]">
                  Saved to your VACS profile and verifiable online anytime.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    setPreviewCertRecord(
                      mapMintedAcademyCertToRecord(examOutcome.mintedCertificate!)
                    )
                  }
                  className="h-10 px-4 rounded-xl text-xs font-bold gap-1.5 whitespace-nowrap"
                >
                  <Printer size={14} />{" "}
                  {examOutcome.mintedCertificate.superAdminApproved
                    ? "Download Certificate"
                    : "Preview Certificate (Locked)"}
                </Button>
                <Link
                  to={examOutcome.mintedCertificate.verificationUrl}
                  className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-[#E6EAF0] bg-white text-xs font-bold text-[#212E61] whitespace-nowrap hover:bg-[#F7F8FA]"
                >
                  <ExternalLink size={14} /> Verify ID
                </Link>
              </div>
            </div>
          )}

          {/* Topic Performance Summary */}
          {examOutcome.domainSummary.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#667085]">
                Topic Breakdown
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {examOutcome.domainSummary.map((d) => (
                  <div
                    key={d.topic}
                    className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between gap-2 text-xs tabular-nums"
                  >
                    <span className="font-semibold text-[#263044] truncate">{d.topic}</span>
                    <span
                      className={cn(
                        "font-bold shrink-0",
                        d.pct >= examOutcome.passMarkPct ? "text-[#065F46]" : "text-[#991B1B]"
                      )}
                    >
                      {d.correct}/{d.total} ({d.pct}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Answer Review */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-[#667085]">
                Question Notes
              </p>
              <button
                type="button"
                onClick={() => setExamOutcome(null)}
                className="text-xs font-semibold text-[#212E61] hover:underline cursor-pointer"
              >
                Close Results
              </button>
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {examOutcome.breakdown.map((item, idx) => (
                <div
                  key={item.questionId}
                  className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs space-y-1"
                >
                  <p className="font-bold text-[#212E61]">
                    Question {idx + 1} ({item.topicLabel || "Care Standard"}): You picked{" "}
                    {item.selectedKey || "None"} ·{" "}
                    <span className={item.isCorrect ? "text-[#065F46]" : "text-[#991B1B]"}>
                      {item.isCorrect ? "Correct" : `Answer is ${item.correctOptionKey}`}
                    </span>
                  </p>
                  <p className="text-[#475569] leading-relaxed">{item.rationale}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Classroom Progress & Completion Chart */}
      {!examTierId && tiers.length > 0 && (
        <AcademyPerformanceChart
          tiers={tiers}
          certification={certification}
          subjectStatusesByTier={subjectStatusesByTier}
        />
      )}

      {/* 3. Vertical Progressive Track (4 Level Cards) */}
      {tiers.length === 0 ? (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-8 text-center space-y-3">
          <p className="text-base font-bold text-[#212E61]">
            Could Not Load Your 4-Level Classroom Yet
          </p>
          <p className="text-xs sm:text-sm text-[#667085] max-w-md mx-auto">
            Please reload your lessons to view Level 1 to Level 4 subjects, study notes, and exams.
          </p>
          <Button
            type="button"
            onClick={() => loadCurriculum()}
            className="h-10 px-5 rounded-xl text-xs font-bold"
          >
            Reload Classroom
          </Button>
        </div>
      ) : (
      <div className="relative space-y-4">
        <div
          aria-hidden="true"
          className="hidden sm:block absolute left-5 top-8 bottom-8 w-px bg-[#E6EAF0]"
        />

        {tiers.map((tier) => {
          const isExpanded = expandedTierId === tier.tierId;
          const tierCourses = courses.filter((c) => c.tierId === tier.tierId);
          const certForTier = certification?.certificates?.[tier.tierId];
          const cooldownMs = tier.cooldownUntilIso
            ? Math.max(0, Date.parse(tier.cooldownUntilIso) - nowTick)
            : 0;
          const activeCourse =
            tierCourses.find((c) => c.id === selectedCourseId) || tierCourses[0] || null;
          const examQuestionsCount = (questionsByTier[tier.tierId] || []).length;

          return (
            <div key={tier.tierId} className="relative sm:pl-14">
              {/* Step Node */}
              <div
                aria-hidden="true"
                className={cn(
                  "hidden sm:flex absolute left-0 top-6 w-10 h-10 rounded-full items-center justify-center text-sm font-bold border-2 z-10 tabular-nums",
                  tier.state === "CERTIFIED"
                    ? "bg-[#065F46] border-[#065F46] text-white"
                    : tier.unlocked
                    ? "bg-[#212E61] border-[#212E61] text-white"
                    : "bg-white border-[#E6EAF0] text-[#667085]"
                )}
              >
                {tier.state === "CERTIFIED" ? (
                  <Check size={18} />
                ) : tier.unlocked ? (
                  tier.tierNumber
                ) : (
                  <Lock size={15} />
                )}
              </div>

              <div
                className={cn(
                  "bg-white rounded-2xl border transition-colors",
                  isExpanded
                    ? "border-[#212E61]"
                    : tier.state === "LOCKED"
                    ? "border-[#E6EAF0] bg-[#FAFBFD]"
                    : "border-[#E6EAF0]"
                )}
              >
                {/* Card Summary Row */}
                <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold tabular-nums">
                      <span className="font-bold uppercase tracking-wider text-[#86602B]">
                        Level {tier.tierNumber} · {tier.shortName}
                      </span>
                      <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                      <span className="text-[#475569]">Pass mark {tier.passMarkPct}%</span>
                      <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                      {tier.tuitionPaid ? (
                        <span className="text-[#065F46]">
                          {displayUserType === "STAFF" && tier.tuitionRequiredNgn === 0
                            ? "Staff Tuition Waiver (₦0)"
                            : "Tuition Paid"}
                        </span>
                      ) : (
                        <span className="text-[#212E61] font-bold">
                          Tuition: {formatNaira(tier.tuitionRequiredNgn)}
                        </span>
                      )}
                    </div>

                    <h3 className="text-base sm:text-lg font-bold text-[#212E61]">
                      {tier.title}
                    </h3>

                    <p className="text-xs sm:text-sm text-[#667085] leading-relaxed">
                      {tier.coreOperationalScope}
                    </p>

                    {/* Deterministic State Details */}
                    <div className="pt-1 text-xs font-medium tabular-nums">
                      {tier.state === "CERTIFIED" && certForTier ? (
                        <p className="text-[#065F46] font-semibold">
                          Certified · Score {certForTier.scorePct}% · {certForTier.issuedAtWat} · ID{" "}
                          <span className="font-mono">{certForTier.certId}</span>
                        </p>
                      ) : tier.state === "CERTIFIED" ? (
                        <p className="text-[#065F46] font-semibold">
                          Passed · {tier.completedModuleCount}/{tier.totalModuleCount} study notes complete
                        </p>
                      ) : tier.state === "LOCKED" ? (
                        <p className="text-[#667085]">
                          Locked · {tier.blockers[0] || `Pass Level ${tier.tierNumber - 1} first`}
                        </p>
                      ) : tier.state === "PAYWALL" ? (
                        <p className="text-[#92400E] font-semibold">
                          Ready to unlock · Pay {formatNaira(tier.tuitionRequiredNgn)} via Paystack to open study notes &amp; exam
                        </p>
                      ) : cooldownMs > 0 ? (
                        <p className="text-[#991B1B] font-semibold">
                          Retake locked for {formatCooldownRemaining(cooldownMs)} · Review study notes in the meantime
                        </p>
                      ) : tier.state === "PREP_ONLY" ? (
                        <p className="text-[#212E61] font-semibold">
                          Study progress: {tier.completedModuleCount} of {tier.totalModuleCount} notes done · Finish all notes to take the exam
                        </p>
                      ) : (
                        <p className="text-[#065F46] font-semibold">
                          All {tier.totalModuleCount} study notes complete · Exam ready ({examQuestionsCount || 14} questions)
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Single Primary Action Group */}
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {tier.state === "CERTIFIED" && (
                      <>
                        {certForTier && (
                          <Button
                            type="button"
                            onClick={() =>
                              setPreviewCertRecord(mapMintedAcademyCertToRecord(certForTier))
                            }
                            className="h-11 px-4 rounded-xl text-xs font-bold gap-1.5 whitespace-nowrap"
                          >
                            <Award size={15} /> View Certificate
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() =>
                            isExpanded
                              ? setExpandedTierId(null)
                              : openStudyNotesForTier(tier.tierId)
                          }
                          className="h-11 px-4 rounded-xl text-xs font-bold whitespace-nowrap"
                        >
                          {isExpanded
                            ? "Hide Classroom"
                            : `Review Level ${tier.tierNumber} Classroom`}
                        </Button>
                      </>
                    )}

                    {tier.state === "LOCKED" && (
                      <span
                        className="inline-flex items-center gap-1.5 h-11 px-4 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] text-xs font-semibold text-[#64748B] whitespace-nowrap"
                      >
                        <Lock size={14} />
                        <span>
                          {tier.tuitionPaid
                            ? `Pass Level ${tier.tierNumber - 1} First`
                            : `Locked · Pass Level ${tier.tierNumber - 1}`}
                        </span>
                      </span>
                    )}

                    {tier.state === "PAYWALL" && (
                      <Button
                        type="button"
                        variant="gold"
                        disabled={payingTierId === tier.tierId}
                        onClick={() =>
                          onGoToTuition
                            ? onGoToTuition(tier.tierId)
                            : handleStartPaystackCheckout(tier)
                        }
                        className="h-11 px-5 rounded-xl text-xs font-bold gap-2 whitespace-nowrap"
                      >
                        <CreditCard size={15} />
                        <span>
                          {payingTierId === tier.tierId
                            ? "Starting..."
                            : onGoToTuition
                            ? `Pay ${formatNaira(tier.tuitionRequiredNgn)} to Enter Class`
                            : `Pay ${formatNaira(tier.tuitionRequiredNgn)} via Paystack`}
                        </span>
                      </Button>
                    )}

                    {(tier.state === "PREP_ONLY" || tier.state === "EXAM_READY") && (
                      <>
                        <Button
                          type="button"
                          variant={tier.state === "PREP_ONLY" ? "primary" : "outline"}
                          disabled={checkingClassroomTierId === tier.tierId}
                          onClick={() =>
                            isExpanded
                              ? setExpandedTierId(null)
                              : verifyAndOpenClassroom(tier.tierId)
                          }
                          className="h-11 px-4 rounded-xl text-xs font-bold gap-1.5 whitespace-nowrap"
                        >
                          <BookOpen size={15} />
                          <span>
                            {checkingClassroomTierId === tier.tierId
                              ? "Checking Fee..."
                              : isExpanded
                              ? `Hide Level ${tier.tierNumber} Classroom`
                              : `Enter Level ${tier.tierNumber} Classroom (${tier.completedModuleCount}/${tier.totalModuleCount})`}
                          </span>
                        </Button>

                        {tier.state === "PREP_ONLY" ? (
                          <button
                            type="button"
                            disabled
                            title="Finish all subjects first"
                            className="inline-flex items-center gap-1.5 h-11 px-4 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] text-xs font-semibold text-[#64748B] whitespace-nowrap cursor-not-allowed"
                          >
                            <Lock size={14} />
                            <span>Finish all subjects first</span>
                          </button>
                        ) : !isReviewer && Number(certification?.pendingPenaltyNgn || 0) > 0 ? (
                          <Button
                            type="button"
                            variant="gold"
                            onClick={() => onGoToTuition && onGoToTuition(tier.tierId)}
                            className="h-11 px-4 rounded-xl text-xs font-bold gap-1.5 whitespace-nowrap"
                          >
                            <CreditCard size={14} />
                            <span>Pay Penalty ({formatNaira(certification?.pendingPenaltyNgn || 0)})</span>
                          </Button>
                        ) : cooldownMs > 0 ? (
                          <button
                            type="button"
                            disabled
                            className="inline-flex items-center gap-1.5 h-11 px-4 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-xs font-semibold text-[#991B1B] whitespace-nowrap cursor-not-allowed tabular-nums"
                          >
                            <Clock size={14} />
                            <span>Wait {formatCooldownRemaining(cooldownMs)}</span>
                          </button>
                        ) : !examOpenForLearner ? (
                          <span className="inline-flex items-center gap-1.5 h-11 px-4 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-xs font-semibold text-[#92400E] whitespace-nowrap">
                            <Clock size={14} /> Exam Closed for Study Prep
                          </span>
                        ) : (
                          <Button
                            type="button"
                            onClick={() => startExamForTier(tier)}
                            className="h-11 px-5 rounded-xl text-xs font-bold gap-1.5 whitespace-nowrap"
                          >
                            <ShieldCheck size={15} />
                            <span>Take Certification Exam</span>
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Inline 16-Week Sequential Study Library (Expandable inside unlocked Level Card) */}
                {isExpanded && tier.unlocked && (() => {
                  const tierSubjectStatuses = subjectStatusesByTier[tier.tierId] || [];
                  const activeSubjEval =
                    tierSubjectStatuses.find((s) => s.courseId === activeCourse?.id) ||
                    tierSubjectStatuses[0];
                  const activeUnit = activeCourse ? studyLibrary[activeCourse.id] : undefined;
                  const readList = activeSubjEval?.chaptersRead || [];
                  const readSet = new Set(readList);
                  const activeChapter =
                    activeUnit?.chapters.find((ch) => ch.chapterId === selectedChapterId) ||
                    activeUnit?.chapters[0];
                  const allChaptersRead = Boolean(
                    activeUnit && activeUnit.chapters.every((ch) => readSet.has(ch.chapterId))
                  );
                  const liveWaitMs = activeSubjEval?.unlocksAtIso
                    ? Math.max(0, Date.parse(activeSubjEval.unlocksAtIso) - nowTick)
                    : activeSubjEval?.waitRemainingMs || 0;
                  const isLockedByPrev = activeSubjEval?.state === "LOCKED_PREV_SUBJECT";
                  const isLockedByPace = activeSubjEval?.state === "PACING_WAIT" && liveWaitMs > 0;
                  const activePracticeOutcome =
                    practiceOutcome && activeCourse && practiceOutcome.courseId === activeCourse.id
                      ? practiceOutcome
                      : null;

                  return (
                    <div className="border-t border-[#E6EAF0] p-5 sm:p-6 bg-[#FAFBFD] rounded-b-2xl space-y-5">
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                        {/* Left Track: One Subject at a Time */}
                        <div className="lg:col-span-4 space-y-2">
                          <div className="flex items-center justify-between px-1">
                            <p className="text-xs font-bold uppercase tracking-wider text-[#667085]">
                              Subjects · {COURSE_PROGRAM_SUMMARY.weeksByTier[tier.tierId]}
                            </p>
                            <span className="text-[11px] font-bold text-[#212E61] tabular-nums">
                              {tier.completedModuleCount}/{tier.totalModuleCount}
                            </span>
                          </div>

                          {tierCourses.map((course, idx) => {
                            const subjEval = tierSubjectStatuses.find((s) => s.courseId === course.id);
                            const unitMeta = studyLibrary[course.id];
                            const subjWaitMs = subjEval?.unlocksAtIso
                              ? Math.max(0, Date.parse(subjEval.unlocksAtIso) - nowTick)
                              : subjEval?.waitRemainingMs || 0;
                            const done = subjEval?.state === "COMPLETE" || completedModulesSet.has(course.id);
                            const waitingPace = subjEval?.state === "PACING_WAIT" && subjWaitMs > 0;
                            const waitingPrev = subjEval?.state === "LOCKED_PREV_SUBJECT";
                            const active = activeCourse?.id === course.id;
                            const chCount = subjEval?.chaptersRead?.length || (done ? 3 : 0);

                            return (
                              <button
                                key={course.id}
                                type="button"
                                onClick={() => handleSelectSubject(course.id, subjEval)}
                                className={cn(
                                  "w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer flex items-start gap-3 min-h-[56px]",
                                  active
                                    ? "bg-[#212E61] text-white border-[#212E61]"
                                    : waitingPrev || waitingPace
                                    ? "bg-[#F8FAFC] text-[#475569] border-[#E6EAF0] hover:border-[#212E61]/30"
                                    : "bg-white text-[#263044] border-[#E6EAF0] hover:border-[#212E61]/40"
                                )}
                              >
                                {done ? (
                                  <CheckCircle2
                                    size={16}
                                    className={
                                      active
                                        ? "text-[#A7F3D0] mt-0.5 shrink-0"
                                        : "text-[#065F46] mt-0.5 shrink-0"
                                    }
                                  />
                                ) : waitingPace ? (
                                  <Clock
                                    size={16}
                                    className={
                                      active
                                        ? "text-[#CEA663] mt-0.5 shrink-0"
                                        : "text-[#B45309] mt-0.5 shrink-0"
                                    }
                                  />
                                ) : waitingPrev ? (
                                  <Lock
                                    size={16}
                                    className={
                                      active
                                        ? "text-white/75 mt-0.5 shrink-0"
                                        : "text-[#94A3B8] mt-0.5 shrink-0"
                                    }
                                  />
                                ) : (
                                  <BookOpen
                                    size={16}
                                    className={
                                      active
                                        ? "text-[#CEA663] mt-0.5 shrink-0"
                                        : "text-[#212E61] mt-0.5 shrink-0"
                                    }
                                  />
                                )}
                                <div className="min-w-0">
                                  <p className="text-[11px] font-bold uppercase tracking-wider opacity-80">
                                    {course.displayLabel ||
                                      formatLevelLessonLabel(tier.tierNumber, idx + 1)}
                                  </p>
                                  <p className="text-xs sm:text-sm font-bold leading-snug mt-0.5">
                                    {course.title}
                                  </p>
                                  <p
                                    className={cn(
                                      "text-[11px] mt-1 tabular-nums",
                                      active
                                        ? "text-white/85"
                                        : waitingPace
                                        ? "text-[#92400E] font-semibold"
                                        : done
                                        ? "text-[#065F46] font-semibold"
                                        : "text-[#667085]"
                                    )}
                                  >
                                    {done
                                      ? `Complete · ${unitMeta?.estimatedHours || 6}h study`
                                      : waitingPace
                                      ? `Opens in ${formatWaitDurationDaysHours(subjWaitMs)}`
                                      : waitingPrev
                                      ? `Finish Subject ${idx} first`
                                      : `Open · ${chCount}/3 chapters · ${unitMeta?.estimatedHours || 6}h`}
                                  </p>
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        {/* Right Zone: Active Subject Library & Practice Check */}
                        <div className="lg:col-span-8 bg-white border border-[#E6EAF0] rounded-xl p-5 space-y-5">
                          {activeCourse ? (
                            isLockedByPrev || isLockedByPace ? (
                              <div className="py-10 px-4 text-center max-w-md mx-auto space-y-3">
                                <div className="w-12 h-12 rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] flex items-center justify-center mx-auto">
                                  {isLockedByPace ? <Clock size={22} /> : <Lock size={22} />}
                                </div>
                                <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                                  {activeUnit?.weekLabel || `Subject ${activeCourse.orderIndex}`} · One Subject at a Time
                                </p>
                                <h4 className="text-lg font-bold text-[#212E61]">
                                  {isLockedByPace
                                    ? `Opens in ${formatWaitDurationDaysHours(liveWaitMs)}`
                                    : "Complete Your Current Subject First"}
                                </h4>
                                <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                                  {isLockedByPace
                                    ? `To help you learn steadily, VACS unlocks ${activeCourse.title} after your review window (${activeSubjEval?.unlocksAtIso ? new Date(activeSubjEval.unlocksAtIso).toLocaleDateString("en-NG", { month: "short", day: "numeric" }) : "soon"}). Read any completed chapters while waiting.`
                                    : activeSubjEval?.blockerMessage ||
                                      "Read all 3 chapters and pass the Practice Check in the open subject on the left before moving forward."}
                                </p>
                              </div>
                            ) : activeUnit && activeChapter ? (
                              <>
                                {/* Subject Title & Linked Exam Topics */}
                                <div className="pb-4 border-b border-[#E6EAF0] space-y-2">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                                      {activeCourse.displayLabel ||
                                        formatLevelLessonLabel(tier.tierNumber, activeCourse.orderIndex)}{" "}
                                      · {activeUnit.weekLabel}
                                    </p>
                                    <span className="text-xs font-semibold text-[#667085] inline-flex items-center gap-1 tabular-nums">
                                      <Clock size={14} /> ~{activeUnit.estimatedHours}h guided study
                                    </span>
                                  </div>
                                  <h4 className="text-base sm:text-lg font-bold text-[#212E61]">
                                    {activeCourse.title}
                                  </h4>
                                  <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                                    {activeUnit.subjectSummary}
                                  </p>
                                  {activeUnit.examTopicsCovered.length > 0 && (
                                    <p className="text-xs text-[#212E61] font-medium pt-1">
                                      <span className="font-bold">Exam Topics Covered:</span>{" "}
                                      {activeUnit.examTopicsCovered.join(" · ")}
                                    </p>
                                  )}
                                </div>

                                {/* Private Lesson Video Player */}
                                <LessonVideoPlayer
                                  course={activeCourse}
                                  userId={effectiveUserId}
                                  userName={user?.fullName || user?.email}
                                  userRole={userRoleUpper || "ACADEMY_STUDENT"}
                                  onSelectLesson={(nextCourseId) => {
                                    const entry = getVideoManifestEntry(nextCourseId);
                                    if (entry) {
                                      setExpandedTierId(`TIER_${entry.level}` as AcademyTierId);
                                    }
                                    setSelectedCourseId(nextCourseId);
                                  }}
                                />

                                {/* 3 Chapter Switcher Tabs */}
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                  {activeUnit.chapters.map((ch) => {
                                    const chDone = readSet.has(ch.chapterId);
                                    const chActive = ch.chapterId === activeChapter.chapterId;
                                    return (
                                      <button
                                        key={ch.chapterId}
                                        type="button"
                                        onClick={() =>
                                          setSelectedChapterId(ch.chapterId as "c1" | "c2" | "c3")
                                        }
                                        className={cn(
                                          "text-left p-3 rounded-xl border transition-colors cursor-pointer flex items-center gap-2",
                                          chActive
                                            ? "bg-[#EEF6F6] border-[#212E61] text-[#212E61]"
                                            : "bg-[#F7F8FA] border-[#E6EAF0] text-[#475569] hover:border-[#212E61]/40"
                                        )}
                                      >
                                        {chDone ? (
                                          <CheckCircle2
                                            size={15}
                                            className="text-[#065F46] shrink-0"
                                          />
                                        ) : (
                                          <span className="w-4 h-4 rounded-full border border-[#94A3B8] text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                                            {ch.chapterNumber}
                                          </span>
                                        )}
                                        <span className="text-xs font-bold truncate">
                                          Ch {ch.chapterNumber}: {ch.title}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>

                                {/* Active Chapter Lesson Content */}
                                <div className="space-y-4">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <h5 className="text-sm sm:text-base font-bold text-[#212E61]">
                                      Chapter {activeChapter.chapterNumber}: {activeChapter.title}
                                    </h5>
                                    <span className="text-xs font-semibold text-[#667085] tabular-nums">
                                      {activeChapter.readTimeMins} min read
                                    </span>
                                  </div>

                                  <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-sm text-[#263044] leading-relaxed">
                                    {activeChapter.lessonBody}
                                  </div>

                                  <div className="p-4 rounded-xl bg-[#FEF3C7]/55 border border-[#FDE68A] text-xs sm:text-sm text-[#78350F] space-y-1">
                                    <p className="text-xs font-bold uppercase tracking-wider">
                                      Real Home Example
                                    </p>
                                    <p className="leading-relaxed">{activeChapter.fieldExample}</p>
                                  </div>

                                  <div className="space-y-1.5">
                                    <p className="text-xs font-bold uppercase tracking-wider text-[#667085]">
                                      Key Takeaways
                                    </p>
                                    <ul className="space-y-1.5 text-sm text-[#263044] list-disc pl-5">
                                      {activeChapter.keyTakeaways.map((tip, idx) => (
                                        <li key={idx}>{tip}</li>
                                      ))}
                                    </ul>
                                  </div>

                                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                                    {readSet.has(activeChapter.chapterId) ? (
                                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#065F46]">
                                        <CheckCircle2 size={16} /> Chapter {activeChapter.chapterNumber} Read
                                      </span>
                                    ) : dailyChapterStatus.limitReached ? (
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-xs font-bold text-[#92400E]">
                                          <Clock size={14} />
                                          Daily limit reached ({dailyChapterStatus.chaptersReadToday}/{dailyChapterStatus.chaptersPerDay} today · {dailyChapterStatus.paceLabel})
                                        </span>
                                      </div>
                                    ) : (
                                      <Button
                                        type="button"
                                        disabled={
                                          markingModuleId === `${activeCourse.id}:${activeChapter.chapterId}`
                                        }
                                        onClick={() =>
                                          handleMarkChapterRead(
                                            activeCourse.id,
                                            activeChapter.chapterId as "c1" | "c2" | "c3"
                                          )
                                        }
                                        className="h-11 px-5 rounded-xl text-xs font-bold whitespace-nowrap"
                                      >
                                        {markingModuleId === `${activeCourse.id}:${activeChapter.chapterId}`
                                          ? "Saving..."
                                          : `Mark Chapter ${activeChapter.chapterNumber} Read`}
                                      </Button>
                                    )}

                                    <span className="text-xs font-semibold text-[#667085] tabular-nums">
                                      {readList.length} of {activeUnit.chapters.length} chapters read
                                      {" · "}
                                      {dailyChapterStatus.chaptersPerDay === null
                                        ? "Unlimited Pace"
                                        : `${dailyChapterStatus.chaptersReadToday}/${dailyChapterStatus.chaptersPerDay} today`}
                                    </span>
                                  </div>
                                </div>

                                {/* Subject Practice Check Block */}
                                <div className="pt-4 border-t border-[#E6EAF0] space-y-4">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                      <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                                        Subject Practice Check
                                      </p>
                                      <p className="text-xs text-[#667085]">
                                        Answer these 2 quick questions to complete {activeUnit.weekLabel}.
                                      </p>
                                    </div>
                                    {activeSubjEval?.state === "COMPLETE" && (
                                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#065F46]">
                                        <CheckCircle2 size={15} /> Subject Finished
                                      </span>
                                    )}
                                  </div>

                                  {!allChaptersRead ? (
                                    <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs font-medium text-[#475569] flex items-center gap-2.5">
                                      <Lock size={15} className="text-[#64748B] shrink-0" />
                                      <span>
                                        Read all 3 chapters above first ({readList.length}/3 done) to unlock this Practice Check.
                                      </span>
                                    </div>
                                  ) : (
                                    <div className="space-y-4">
                                      {activeUnit.practiceChecks.map((pq, qIdx) => (
                                        <div
                                          key={pq.id}
                                          className="p-4 rounded-xl bg-[#FAFBFD] border border-[#E6EAF0] space-y-2.5"
                                        >
                                          <p className="text-xs font-bold text-[#212E61]">
                                            {qIdx + 1}. {pq.questionText}
                                          </p>
                                          <div className="space-y-1.5">
                                            {pq.options.map((opt) => {
                                              const picked = practiceAnswers[pq.id] === opt.optionKey;
                                              return (
                                                <button
                                                  key={opt.optionKey}
                                                  type="button"
                                                  onClick={() =>
                                                    setPracticeAnswers((prev) => ({
                                                      ...prev,
                                                      [pq.id]: opt.optionKey,
                                                    }))
                                                  }
                                                  className={cn(
                                                    "w-full text-left p-3 rounded-xl border text-xs transition-colors cursor-pointer flex items-start gap-2.5",
                                                    picked
                                                      ? "bg-[#212E61] border-[#212E61] text-white font-semibold"
                                                      : "bg-white border-[#E6EAF0] text-[#263044] hover:border-[#212E61]/40"
                                                  )}
                                                >
                                                  <span className="font-mono font-bold shrink-0">
                                                    {opt.optionKey}.
                                                  </span>
                                                  <span>{opt.text}</span>
                                                </button>
                                              );
                                            })}
                                          </div>
                                        </div>
                                      ))}

                                      {activePracticeOutcome && (
                                        <div
                                          className={cn(
                                            "p-4 rounded-xl border space-y-2 text-xs",
                                            activePracticeOutcome.passed
                                              ? "bg-[#D1FAE5]/60 border-[#A7F3D0] text-[#065F46]"
                                              : "bg-[#FEE2E2]/70 border-[#FECACA] text-[#991B1B]"
                                          )}
                                        >
                                          <p className="font-bold">
                                            {activePracticeOutcome.message}
                                          </p>
                                          {activePracticeOutcome.breakdown.map((b, i) => (
                                            <p key={b.questionId} className="leading-relaxed">
                                              Q{i + 1}: {b.isCorrect ? "Correct" : `Answer is ${b.correctOptionKey}`} · {b.rationale}
                                            </p>
                                          ))}
                                        </div>
                                      )}

                                      <div className="flex flex-wrap items-center justify-between gap-3">
                                        <Button
                                          type="button"
                                          variant="gold"
                                          disabled={submittingPractice}
                                          onClick={() =>
                                            handleSubmitPracticeCheck(activeCourse.id, activeUnit)
                                          }
                                          className="h-11 px-5 rounded-xl text-xs font-bold whitespace-nowrap"
                                        >
                                          {submittingPractice
                                            ? "Checking..."
                                            : activeSubjEval?.state === "COMPLETE"
                                            ? "Retake Practice Check"
                                            : "Check My Answers"}
                                        </Button>

                                        {tier.allModulesDone &&
                                          cooldownMs === 0 &&
                                          examOpenForLearner && (
                                            <Button
                                              type="button"
                                              onClick={() => startExamForTier(tier)}
                                              className="h-11 px-5 rounded-xl text-xs font-bold whitespace-nowrap"
                                            >
                                              {tier.passed
                                                ? "Retake Level Exam"
                                                : "All Subjects Done · Take Exam"}
                                            </Button>
                                          )}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </>
                            ) : (
                              <>
                                <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#E6EAF0]">
                                  <div>
                                    <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                                      {activeCourse.displayLabel ||
                                        formatLevelLessonLabel(tier.tierNumber, activeCourse.orderIndex)}{" "}
                                      of {tierCourses.length}
                                    </p>
                                    <h4 className="text-base sm:text-lg font-bold text-[#212E61] mt-0.5">
                                      {activeCourse.title}
                                    </h4>
                                  </div>
                                  <span className="text-xs font-semibold text-[#667085] inline-flex items-center gap-1 tabular-nums">
                                    <Clock size={14} /> {activeCourse.durationMins} min
                                  </span>
                                </div>
                                <LessonVideoPlayer
                                  course={activeCourse}
                                  userId={effectiveUserId}
                                  userName={user?.fullName || user?.email}
                                  userRole={userRoleUpper || "ACADEMY_STUDENT"}
                                  onSelectLesson={(nextCourseId) => {
                                    const entry = getVideoManifestEntry(nextCourseId);
                                    if (entry) {
                                      setExpandedTierId(`TIER_${entry.level}` as AcademyTierId);
                                    }
                                    setSelectedCourseId(nextCourseId);
                                  }}
                                />
                                <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-sm text-[#263044] leading-relaxed">
                                  {activeCourse.content}
                                </div>
                              </>
                            )
                          ) : (
                            <p className="text-sm text-[#667085]">
                              Pick a subject on the left to start studying.
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          );
        })}
      </div>
      )}

        </div>
      )}

      {/* Paystack Checkout Modal (used in preview mode when live key is not set) */}
      {pendingCheckout && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div className="bg-white border border-[#E6EAF0] rounded-2xl max-w-md w-full p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                  Paystack Tuition Checkout
                </p>
                <h4 className="text-lg font-bold text-[#212E61] mt-0.5">
                  {pendingCheckout.tierTitle}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setPendingCheckout(null)}
                aria-label="Close checkout"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-[#667085] hover:bg-[#F7F8FA] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2 text-xs tabular-nums">
              {Number(pendingCheckout.referralDiscountNgn || 0) > 0 && (
                <>
                  <div className="flex items-center justify-between text-[#667085]">
                    <span>Original Tuition</span>
                    <span>
                      {formatNaira(Number(pendingCheckout.originalAmountNgn || pendingCheckout.amountNgn))}
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-semibold text-[#065F46]">
                    <span>
                      5% Referral Discount
                      {pendingCheckout.referredByHandle ? ` (@${pendingCheckout.referredByHandle})` : ""}
                    </span>
                    <span>-{formatNaira(Number(pendingCheckout.referralDiscountNgn || 0))}</span>
                  </div>
                </>
              )}
              <div className="flex items-center justify-between">
                <span className="text-[#667085]">Amount Due</span>
                <span className="text-lg font-mono font-bold text-[#212E61] tabular-nums">
                  {formatNaira(pendingCheckout.amountNgn)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#667085]">Payment Reference</span>
                <span className="font-mono font-semibold text-[#263044]">
                  {pendingCheckout.reference}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#667085]">Unlock Scope</span>
                <span className="font-semibold text-[#263044]">Study Notes &amp; Exam</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPendingCheckout(null)}
                className="flex-1 h-11 rounded-xl text-xs font-bold"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="gold"
                disabled={verifyingPayment}
                onClick={handleConfirmPreviewPayment}
                className="flex-1 h-11 rounded-xl text-xs font-bold whitespace-nowrap"
              >
                {verifyingPayment
                  ? "Confirming..."
                  : `Pay ${formatNaira(pendingCheckout.amountNgn)}`}
              </Button>
            </div>

            <button
              type="button"
              onClick={() => {
                const pc = pendingCheckout;
                setPendingCheckout(null);
                setManualBankCheckout({
                  reference: pc.reference,
                  tierId: pc.tierId,
                  tierTitle: pc.tierTitle,
                  amountNgn: pc.amountNgn,
                });
              }}
              className="w-full text-center text-xs font-bold text-[#86602B] hover:underline cursor-pointer pt-1"
            >
              Prefer direct bank transfer? View UBA Account details &amp; upload proof
            </button>
          </div>
        </div>
      )}

      {/* Direct Bank Transfer Modal */}
      {manualBankCheckout && (
        <div className="fixed inset-0 z-50 bg-[#212E61]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="max-w-xl w-full my-6 relative">
            <div className="flex justify-end mb-2">
              <button
                type="button"
                onClick={() => setManualBankCheckout(null)}
                className="w-8 h-8 rounded-full bg-white text-[#212E61] flex items-center justify-center shadow-md hover:bg-slate-100 cursor-pointer"
                aria-label="Close transfer modal"
              >
                <X size={16} />
              </button>
            </div>
            <ManualBankPaymentCard
              reference={manualBankCheckout.reference}
              amountNgn={manualBankCheckout.amountNgn}
              title={manualBankCheckout.tierTitle}
              payerName={certification?.caregiverName || user?.fullName || ""}
              payerPhone={user?.phone || ""}
              payerEmail={user?.email || ""}
              targetType="TUITION"
              targetId={manualBankCheckout.tierId}
              payerId={activeTargetUserId}
              onProofSubmitted={async () => {
                setManualBankCheckout(null);
                setBanner({
                  type: "success",
                  text: "Proof of payment received! Our accounts desk will verify your payment and unlock your curriculum shortly.",
                });
                await loadCurriculum();
              }}
            />
          </div>
        </div>
      )}

      {/* Proctored Exam Runner Modal */}
      {examTierId && activeExamTier && activeExamQuestions.length > 0 && (
        <div className="fixed inset-0 z-50 bg-[#F7F8FA] flex flex-col overflow-y-auto">
          {/* Exam Sticky Header */}
          <div className="sticky top-0 z-10 bg-white border-b border-[#E6EAF0]">
            <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#86602B] uppercase tracking-wider">
                  Level {activeExamTier.tierNumber} Exam · Pass {activeExamTier.passMarkPct}%
                </p>
                <p className="text-sm font-bold text-[#212E61] truncate">
                  {activeExamTier.shortName} Assessment
                </p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <span
                  className={cn(
                    "px-3 py-2 rounded-xl border text-xs font-mono font-bold tabular-nums inline-flex items-center gap-1.5",
                    examSecondsLeft <= 120
                      ? "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
                      : "bg-[#EEF6F6] border-[#A3C7CF] text-[#212E61]"
                  )}
                >
                  <Clock size={14} />
                  {String(Math.floor(examSecondsLeft / 60)).padStart(2, "0")}:
                  {String(examSecondsLeft % 60).padStart(2, "0")}
                </span>
                <button
                  type="button"
                  onClick={() => setExamTierId(null)}
                  className="h-10 px-3 rounded-xl border border-[#E6EAF0] text-xs font-semibold text-[#667085] hover:text-[#212E61] cursor-pointer"
                >
                  Exit
                </button>
              </div>
            </div>
          </div>

          <div className="max-w-3xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
            {/* Compact Question Step Dots */}
            <div className="flex flex-wrap gap-1.5">
              {activeExamQuestions.map((q, idx) => {
                const answered = Boolean(examAnswers[q.id]);
                const active = idx === examQuestionIdx;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setExamQuestionIdx(idx)}
                    className={cn(
                      "w-9 h-9 rounded-lg text-xs font-bold tabular-nums border cursor-pointer transition-colors",
                      active
                        ? "bg-[#212E61] text-white border-[#212E61]"
                        : answered
                        ? "bg-[#EEF6F6] text-[#212E61] border-[#A3C7CF]"
                        : "bg-white text-[#667085] border-[#E6EAF0]"
                    )}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            {/* Active Question Card */}
            {(() => {
              const q = activeExamQuestions[examQuestionIdx];
              const answeredCount = Object.keys(examAnswers).length;
              const isLast = examQuestionIdx === activeExamQuestions.length - 1;
              return (
                <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-7 space-y-5">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#667085] tabular-nums">
                    <span>
                      Question {examQuestionIdx + 1} of {activeExamQuestions.length}
                      {q.topicLabel ? ` · ${q.topicLabel}` : ""}
                    </span>
                    <span>
                      {answeredCount}/{activeExamQuestions.length} answered
                    </span>
                  </div>

                  <h3 className="text-base sm:text-lg font-bold text-[#212E61] leading-snug">
                    {q.questionText}
                  </h3>

                  <div className="space-y-2.5">
                    {q.options.map((opt) => {
                      const chosen = examAnswers[q.id] === opt.optionKey;
                      return (
                        <button
                          key={opt.optionKey}
                          type="button"
                          onClick={() =>
                            setExamAnswers((prev) => ({ ...prev, [q.id]: opt.optionKey }))
                          }
                          className={cn(
                            "w-full text-left px-4 py-3.5 rounded-xl border text-sm font-medium transition-colors cursor-pointer min-h-[48px]",
                            chosen
                              ? "bg-[#212E61] text-white border-[#212E61]"
                              : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0] hover:bg-white hover:border-[#212E61]/40"
                          )}
                        >
                          <strong className="mr-2">{opt.optionKey}.</strong>
                          {opt.text}
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-4 border-t border-[#E6EAF0] flex flex-wrap items-center justify-between gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={examQuestionIdx === 0}
                      onClick={() => setExamQuestionIdx((i) => Math.max(0, i - 1))}
                      className="h-11 px-4 rounded-xl text-xs font-bold gap-1"
                    >
                      <ChevronLeft size={15} /> Previous
                    </Button>

                    <div className="flex items-center gap-2.5">
                      {!isLast && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() =>
                            setExamQuestionIdx((i) =>
                              Math.min(activeExamQuestions.length - 1, i + 1)
                            )
                          }
                          className="h-11 px-4 rounded-xl text-xs font-bold gap-1"
                        >
                          Next <ChevronRight size={15} />
                        </Button>
                      )}

                      <Button
                        type="button"
                        disabled={
                          submittingExam || answeredCount < activeExamQuestions.length
                        }
                        onClick={() => handleSubmitExam(false)}
                        className="h-11 px-5 rounded-xl text-xs font-bold whitespace-nowrap"
                      >
                        {submittingExam
                          ? "Grading..."
                          : answeredCount < activeExamQuestions.length
                          ? `Submit (${answeredCount}/${activeExamQuestions.length})`
                          : "Submit Final Exam"}
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Certificates Vault Modal */}
      {vaultOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white border border-[#E6EAF0] rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-xl my-8">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E6EAF0]">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                  Credential Vault
                </p>
                <h4 className="text-lg font-bold text-[#212E61]">
                  My VACS Academy Certificates ({earnedCertificates.length})
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setVaultOpen(false)}
                aria-label="Close certificates vault"
                className="w-10 h-10 rounded-xl flex items-center justify-center text-[#667085] hover:bg-[#F7F8FA] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {earnedCertificates.length === 0 ? (
              <div className="p-8 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-center space-y-2">
                <Award size={28} className="text-[#86602B] mx-auto" />
                <p className="text-sm font-bold text-[#212E61]">No Certificates Yet</p>
                <p className="text-xs text-[#667085]">
                  Finish Level 1 study notes and score 80% or higher on the exam to earn your first official VACS certificate.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {earnedCertificates.map((cert) => (
                  <div
                    key={cert.certId}
                    className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="text-sm font-bold text-[#212E61]">{cert.title}</p>
                      <p className="text-xs text-[#475569] font-mono">
                        ID: {cert.certId}
                      </p>
                      <p className="text-xs text-[#667085] tabular-nums">
                        Score: {cert.scorePct}% · Issued: {cert.issuedAtWat}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          setVaultOpen(false);
                          setPreviewCertRecord(mapMintedAcademyCertToRecord(cert));
                        }}
                        className="h-10 px-4 rounded-xl text-xs font-bold gap-1.5 whitespace-nowrap"
                      >
                        <Printer size={14} />{" "}
                        {cert.superAdminApproved ? "Download PDF" : "Preview (Locked)"}
                      </Button>
                      <Link
                        to={cert.verificationUrl}
                        className="inline-flex items-center gap-1 h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs font-bold text-[#212E61] whitespace-nowrap"
                      >
                        <ExternalLink size={14} /> Verify
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Full Rich Certificate Modal */}
      {previewCertRecord && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/80 backdrop-blur-md p-2.5 sm:p-4 overflow-y-auto">
          <div className="max-w-5xl w-full my-2 sm:my-8">
            <RichVacsCertificate
              certificate={previewCertRecord}
              showWorkflowStamps={true}
              onClose={() => setPreviewCertRecord(null)}
              allowTemplateToggle={true}
            />
          </div>
        </div>
      )}
    </div>
  );
}
