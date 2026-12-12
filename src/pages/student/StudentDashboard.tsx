import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, Route, Routes, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CreditCard,
  ExternalLink,
  Gift,
  GraduationCap,
  LayoutDashboard,
  Building2,
  Lock,
  MapPin,
  PhoneCall,
  ShieldCheck,
  Stethoscope,
  Unlock,
  UserCheck,
  X,
} from "lucide-react";
import ManualBankPaymentCard from "../../components/common/ManualBankPaymentCard";
import ReferralsDashboardPanel, { ReferAndEarnWidget } from "../shared/ReferralsDashboardView";
import DashboardLayout from "../../components/layout/DashboardLayout";
import { Button } from "../../components/ui/Button";
import { cn } from "../../lib/utils";
import { auth } from "../../lib/firebase";
import {
  ACADEMY_TIERS,
  EXAM_RETAKE_PENALTY_NGN,
  EXPRESS_MISSED_WINDOW_PENALTY_NGN,
  FULL_PROGRAM_TUITION_NGN,
  formatCooldownRemaining,
  getFullProgramBalanceNgn,
  resolveEffectiveLearnerPacing,
  type AcademyPacingMode,
  type AcademyTierId,
  type AcademyTierNumber,
  type LearnerStudyPace,
  type MintedAcademyCertificate,
  type SubjectAccessEvaluation,
  type TieredAcademyCourse,
  type UserCertificationRecord,
} from "../../lib/academyTieredCurriculum";
import {
  COURSE_PROGRAM_SUMMARY,
  formatWaitDurationDaysHours,
} from "../../lib/academyStudyLibrary";
import {
  type CaregiverAcademyProgress,
  VACS_ACADEMY_CONTACT,
} from "../../lib/vacsAcademyData";
import {
  type CaregiverCertificateRecord,
  mapMintedAcademyCertToRecord,
} from "../../lib/certificateEngine";
import { RichVacsCertificate } from "../../components/admin/RichVacsCertificate";
import SecuritySettings from "../../components/dashboard/SecuritySettings";
import TieredCurriculumTab from "../../components/care/academy/TieredCurriculumTab";
import TrackASkillsLabTab from "../../components/care/academy/TrackASkillsLabTab";
import TrackBRoleplayAndVitalsTab from "../../components/care/academy/TrackBRoleplayAndVitalsTab";
import AdaptiveAssessmentTab from "../../components/care/academy/AdaptiveAssessmentTab";
import ShiftLogSandboxTab from "../../components/care/academy/ShiftLogSandboxTab";
import ShiftCompanionPocketGuide from "../../components/care/academy/ShiftCompanionPocketGuide";
import {
  bookPracticalShiftWithFallback,
  buildDefaultTiersFromCert,
  cancelPracticalShiftWithFallback,
  fetchCurriculumWithFallback,
  initializeTuitionWithFallback,
  loadExamSettingsWithFallback,
  loadPracticalShiftsWithFallback,
  loadProgressWithFallback,
  resolveClassroomTarget,
  saveProgressWithFallback,
  updateStudyPaceWithFallback,
  verifyTuitionWithFallback,
  type ClassroomTargetResolution,
} from "../../lib/academyClientStore";

interface StudentDashboardProps {
  user: any;
  onLogout: () => Promise<void> | void;
}

interface TierSummaryStatus {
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
  state: "CERTIFIED" | "EXAM_READY" | "PREP_ONLY" | "PAYWALL" | "LOCKED";
  unlocked: boolean;
  passed: boolean;
  inCooldown: boolean;
  cooldownRemainingMs: number;
  cooldownUntilIso: string | null;
  completedModuleCount: number;
  totalModuleCount: number;
}

interface PendingPaystackCheckout {
  reference: string;
  tierId: AcademyTierId | "FULL_PROGRAM" | "PENALTY";
  tierNumber: number;
  tierTitle: string;
  amountNgn: number;
  originalAmountNgn?: number;
  referralDiscountNgn?: number;
  referredByHandle?: string | null;
}

function createDefaultProgress(userId: string): CaregiverAcademyProgress {
  return {
    userId,
    assignedZone: "New Owerri",
    beginningGatePassed: false,
    gloveDoffingPassed: false,
    tedStockingPassed: false,
    endingGatePassed: false,
    trackACompleted: false,
    bestExamScore: 0,
    examAttempts: 0,
    passedQuestionIds: [],
    missedQuestionIds: [],
    sbarCompletedIds: [],
    sbarBestScore: 0,
    shiftLogBestScore: 0,
    trackBCompleted: false,
    isRnVerifiedReady: false,
    verifiedAt: null,
  };
}

function formatNaira(amount: number): string {
  return `₦${Number(amount || 0).toLocaleString("en-NG")}`;
}

function formatPaceLabel(mode: AcademyPacingMode, daysPerSubject: number): string {
  if (mode === "ACCELERATED" || daysPerSubject === 2) {
    return `Express Study Pace (${daysPerSubject || 2} days per subject · ~5 weeks)`;
  }
  if (mode === "FOUR_MONTH") {
    return `Standard Track (${daysPerSubject || 5} days per subject · 3–4 months)`;
  }
  return "Self-Paced (All subjects open immediately)";
}

export default function StudentDashboard({ user, onLogout }: StudentDashboardProps) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const basePath = "/portal/student";
  const rawTierParam = String(searchParams.get("tier") || "").toUpperCase();
  const requestedTierId: AcademyTierId | null = (["TIER_1", "TIER_2", "TIER_3", "TIER_4"] as string[]).includes(
    rawTierParam
  )
    ? (rawTierParam as AcademyTierId)
    : null;

  const effectiveUserId = useMemo(
    () =>
      String(
        auth.currentUser?.uid || user?.uid || user?.email || "academy-student"
      ).trim(),
    [user?.uid, user?.email]
  );

  const studentName = useMemo(
    () =>
      String(
        user?.fullName || user?.full_name || user?.displayName || "Academy Student"
      ).trim(),
    [user?.fullName, user?.full_name, user?.displayName]
  );

  const [loading, setLoading] = useState(true);
  const [certification, setCertification] = useState<UserCertificationRecord | null>(
    null
  );
  const [tiers, setTiers] = useState<TierSummaryStatus[]>([]);
  const [courses, setCourses] = useState<TieredAcademyCourse[]>([]);
  const [subjectStatusesByTier, setSubjectStatusesByTier] = useState<
    Record<string, SubjectAccessEvaluation[]>
  >({});
  const [examSettings, setExamSettings] = useState<{
    examOpen: boolean;
    durationMinutes: number;
    pacingMode: AcademyPacingMode;
    daysPerSubject: number;
    windowNote: string;
  }>({
    examOpen: true,
    durationMinutes: 30,
    pacingMode: "FOUR_MONTH",
    daysPerSubject: 5,
    windowNote:
      "Study one subject at a time across your 3–4 month schedule before sitting your timed exam.",
  });

  const [academyProgress, setAcademyProgress] = useState<CaregiverAcademyProgress>(() =>
    createDefaultProgress(effectiveUserId)
  );
  const [nowTick, setNowTick] = useState(() => Date.now());

  const loadStudentData = useCallback(async () => {
    if (!effectiveUserId) return;
    try {
      const [data, progress, settings] = await Promise.all([
        fetchCurriculumWithFallback(effectiveUserId, {
          name: studentName,
          userType: "PUBLIC",
        }),
        loadProgressWithFallback(effectiveUserId, createDefaultProgress),
        loadExamSettingsWithFallback(),
      ]);

      const loadedCert: UserCertificationRecord | null = data?.certification || null;
      setCertification(loadedCert);
      setTiers(Array.isArray(data?.tiers) ? data.tiers : []);
      setCourses(Array.isArray(data?.courses) ? data.courses : []);
      setSubjectStatusesByTier(data?.subjectStatusesByTier || {});
      setAcademyProgress(progress);

      const effectiveSettings = data?.examSettings || settings;
      if (effectiveSettings) {
        const resolved = resolveEffectiveLearnerPacing(loadedCert, effectiveSettings);
        setExamSettings((prev) => ({
          ...prev,
          examOpen: Boolean(effectiveSettings.examOpen),
          durationMinutes: Number(effectiveSettings.durationMinutes || 30),
          pacingMode: resolved.pacingMode,
          daysPerSubject: resolved.daysPerSubject,
          windowNote: String(effectiveSettings.windowNote || prev.windowNote),
        }));
      }
    } catch {
      // ignore transient offline hiccups
    } finally {
      setLoading(false);
    }
  }, [effectiveUserId, studentName]);

  useEffect(() => {
    loadStudentData();
  }, [loadStudentData]);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const payRef = searchParams.get("paystack_ref") || searchParams.get("reference");
    if (!payRef || !effectiveUserId) return;
    let active = true;
    (async () => {
      try {
        await verifyTuitionWithFallback({ userId: effectiveUserId, reference: payRef });
        if (active) await loadStudentData();
      } catch {
        // ignore transient error
      } finally {
        if (active) {
          const next = new URLSearchParams(searchParams);
          next.delete("paystack_ref");
          next.delete("reference");
          next.delete("tierId");
          setSearchParams(next, { replace: true });
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [effectiveUserId, loadStudentData, searchParams, setSearchParams]);

  const handleUpdateProgress = useCallback(
    (patch: Partial<CaregiverAcademyProgress>) => {
      setAcademyProgress((prev) => {
        const merged = { ...prev, ...patch, userId: effectiveUserId };
        saveProgressWithFallback(effectiveUserId, merged);
        return merged;
      });
    },
    [effectiveUserId]
  );

  const earnedCertificates = useMemo(() => {
    const map = certification?.certificates || {};
    return (Object.values(map) as (MintedAcademyCertificate | undefined)[])
      .filter((c): c is MintedAcademyCertificate => Boolean(c && c.certId))
      .sort((a, b) => a.levelNumber - b.levelNumber);
  }, [certification?.certificates]);

  const classroomTarget = useMemo(
    () => resolveClassroomTarget(tiers, certification),
    [tiers, certification]
  );

  const handleOpenClassroomDynamic = useCallback(
    (tierId?: AcademyTierId) => {
      if (tierId) {
        const matched = tiers.find((t) => t.tierId === tierId);
        if (matched?.tuitionPaid && matched?.prerequisiteMet) {
          navigate(`${basePath}/classroom?tier=${tierId}`);
          return;
        }
        navigate(`${basePath}/tuition?tier=${tierId}`);
        return;
      }
      navigate(`${basePath}${classroomTarget.primaryPath}`);
    },
    [basePath, classroomTarget.primaryPath, navigate, tiers]
  );

  const trackAGatesDone = useMemo(() => {
    let count = 0;
    if (academyProgress.beginningGatePassed) count++;
    if (academyProgress.gloveDoffingPassed) count++;
    if (academyProgress.tedStockingPassed) count++;
    if (academyProgress.endingGatePassed) count++;
    return count;
  }, [academyProgress]);

  const practicalReadinessPct = useMemo(() => {
    const gatePct = (trackAGatesDone / 4) * 50;
    const sbarCount = Math.min(3, (academyProgress.sbarCompletedIds || []).length);
    const sbarPct = (sbarCount / 3) * 30;
    const simExamPct = academyProgress.bestExamScore >= 85 ? 20 : academyProgress.bestExamScore > 0 ? 10 : 0;
    return Math.round(gatePct + sbarPct + simExamPct);
  }, [trackAGatesDone, academyProgress.sbarCompletedIds, academyProgress.bestExamScore]);

  const menuItems = [
    {
      path: basePath,
      label: "Home",
      mobileLabel: "Home",
      icon: LayoutDashboard,
      keywords: "home overview dashboard student summary",
    },
    {
      path: `${basePath}${classroomTarget.classroomOnlyPath || "/classroom"}`,
      matchPaths: [`${basePath}/classroom`],
      label: classroomTarget.sidebarLabel,
      mobileLabel: classroomTarget.hasAnyPaidClass ? "Lessons" : "Class",
      icon: GraduationCap,
      section: "My Studies",
      keywords: "lessons subjects library study pca hca sca exam",
    },
    {
      path: `${basePath}/skills-lab`,
      label: "Skills Lab (Track A)",
      mobileLabel: "Skills",
      icon: ClipboardCheck,
      section: "My Studies",
      keywords: "skills lab beginning ending handwashing gloves ted stocking",
    },
    {
      path: `${basePath}/simulations`,
      label: "Nurse SBAR & Vitals",
      mobileLabel: "Practice",
      icon: Stethoscope,
      section: "My Studies",
      keywords: "nurse eunice sbar vitals 40 question practice shift log",
    },
    {
      path: `${basePath}/shifts`,
      label: "Practical Shifts",
      mobileLabel: "Shifts",
      icon: Calendar,
      section: "School Records",
      keywords: "practical shifts schedule owerri exam times",
    },
    {
      path: `${basePath}/tuition`,
      label: "School Fees",
      mobileLabel: "Fees",
      icon: CreditCard,
      section: "School Records",
      keywords: "school fees paystack tuition level 1 2 3 4 payment",
    },
    {
      path: `${basePath}/certificates`,
      label: "My Certificates",
      mobileLabel: "Badges",
      icon: Award,
      section: "School Records",
      keywords: "certificates verified id download print",
    },
    {
      path: `${basePath}/referrals`,
      label: "Refer & Earn",
      mobileLabel: "Refer",
      icon: Gift,
      section: "Account",
      keywords: "refer earn affiliate link cash discount",
    },
    {
      path: `${basePath}/profile`,
      label: "Profile & Security",
      mobileLabel: "Account",
      icon: UserCheck,
      section: "Account",
      keywords: "profile name phone password 2fa security",
    },
  ];

  return (
    <DashboardLayout user={user} onLogout={onLogout} menuItems={menuItems}>
      <Routes>
        <Route
          index
          element={
            <StudentOverviewView
              user={user}
              studentName={studentName}
              loading={loading}
              certification={certification}
              tiers={tiers}
              courses={courses}
              subjectStatusesByTier={subjectStatusesByTier}
              examSettings={examSettings}
              academyProgress={academyProgress}
              trackAGatesDone={trackAGatesDone}
              practicalReadinessPct={practicalReadinessPct}
              earnedCertificates={earnedCertificates}
              classroomTarget={classroomTarget}
              nowTick={nowTick}
              basePath={basePath}
              onNavigate={(sub) => navigate(`${basePath}${sub}`)}
            />
          }
        />

        <Route
          path="classroom"
          element={
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-[#212E61] tracking-tight">
                    4-Level Classroom &amp; Study Library
                  </h2>
                  <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
                    Study one subject at a time, pass practice checks, and complete each level exam in order.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate(basePath)}
                  className="h-10 px-4 rounded-xl text-xs font-bold"
                >
                  Back to Home
                </Button>
              </div>
              <TieredCurriculumTab
                effectiveUserId={effectiveUserId}
                user={user}
                examSettings={examSettings}
                canBypassExamGate={false}
                initialTierId={requestedTierId}
                onGoToTuition={(tierId) =>
                  navigate(
                    tierId ? `${basePath}/tuition?tier=${tierId}` : `${basePath}/tuition`
                  )
                }
                onBackToHome={() => navigate(basePath)}
                onTuitionUpdated={loadStudentData}
              />
            </div>
          }
        />

        <Route
          path="skills-lab"
          element={
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-[#212E61] tracking-tight">
                    Hands-On Skills Lab (Track A)
                  </h2>
                  <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
                    Complete all 4 step-by-step bedside procedures and the 20-second handwashing drill.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate(basePath)}
                  className="h-10 px-4 rounded-xl text-xs font-bold"
                >
                  Back to Home
                </Button>
              </div>
              <TrackASkillsLabTab
                progress={academyProgress}
                onUpdateProgress={handleUpdateProgress}
              />
            </div>
          }
        />

        <Route
          path="simulations"
          element={
            <StudentSimulationsWorkspace
              progress={academyProgress}
              examSettings={examSettings}
              onUpdateProgress={handleUpdateProgress}
              onBack={() => navigate(basePath)}
            />
          }
        />

        <Route
          path="shifts"
          element={
            <StudentPracticalShiftsView
              effectiveUserId={effectiveUserId}
              studentName={studentName}
              studentPhone={user?.phone || ""}
              tiers={tiers}
              examSettings={examSettings}
              trackAGatesDone={trackAGatesDone}
              classroomTarget={classroomTarget}
              onOpenSkillsLab={() => navigate(`${basePath}/skills-lab`)}
              onOpenClassroom={() => handleOpenClassroomDynamic()}
            />
          }
        />

        <Route
          path="tuition"
          element={
            <StudentTuitionView
              effectiveUserId={effectiveUserId}
              user={user}
              certification={certification}
              examSettings={examSettings}
              tiers={tiers}
              classroomTarget={classroomTarget}
              onRefresh={loadStudentData}
              onOpenClassroom={(tierId) => handleOpenClassroomDynamic(tierId)}
            />
          }
        />

        <Route
          path="certificates"
          element={
            <StudentCertificatesView
              earnedCertificates={earnedCertificates}
              tiers={tiers}
              classroomTarget={classroomTarget}
              onOpenClassroom={() => handleOpenClassroomDynamic()}
            />
          }
        />

        <Route
          path="referrals"
          element={<ReferralsDashboardPanel user={user} />}
        />

        <Route
          path="profile"
          element={
            <StudentProfileSecurityView
              user={user}
              effectiveUserId={effectiveUserId}
              certification={certification}
            />
          }
        />
      </Routes>
    </DashboardLayout>
  );
}

function StudentOverviewView({
  user,
  studentName,
  loading,
  certification,
  tiers,
  courses,
  subjectStatusesByTier,
  examSettings,
  academyProgress,
  trackAGatesDone,
  practicalReadinessPct,
  earnedCertificates,
  classroomTarget,
  nowTick,
  basePath,
  onNavigate,
}: {
  user: any;
  studentName: string;
  loading: boolean;
  certification: UserCertificationRecord | null;
  tiers: TierSummaryStatus[];
  courses: TieredAcademyCourse[];
  subjectStatusesByTier: Record<string, SubjectAccessEvaluation[]>;
  examSettings: {
    examOpen: boolean;
    durationMinutes: number;
    pacingMode: AcademyPacingMode;
    daysPerSubject: number;
    windowNote: string;
  };
  academyProgress: CaregiverAcademyProgress;
  trackAGatesDone: number;
  practicalReadinessPct: number;
  earnedCertificates: MintedAcademyCertificate[];
  classroomTarget: ClassroomTargetResolution;
  nowTick: number;
  basePath: string;
  onNavigate: (subPath: string) => void;
}) {
  const totalSubjects = courses.length || 17;
  const completedSubjects = certification?.completedModuleIds?.length || 0;
  const highestLevel = Number(certification?.highestCertifiedLevel || 0);

  const currentLevelLabel =
    highestLevel === 0
      ? "Level 1 · PCA"
      : highestLevel === 4
      ? "Level 4 · SCA II"
      : `Level ${highestLevel} Done`;

  const currentLevelSub =
    highestLevel === 0
      ? "Starting Certificate"
      : highestLevel === 4
      ? "All 4 Levels Certified"
      : `Next: Level ${highestLevel + 1}`;

  const nextStep = useMemo(() => {
    if (tiers.length === 0) {
      return {
        headline: classroomTarget.hasAnyPaidClass
          ? `Continue Level ${classroomTarget.classroomTier?.tierNumber || 1} Classroom`
          : "Pay Level 1 Fee to Enter Your Classroom",
        detail: classroomTarget.hasAnyPaidClass
          ? "Your tuition is active. Enter your paid classroom to continue your subjects or take the level exam."
          : "Pay your Level 1 fee (or Full Tuition) to unlock weekly lessons and timed exams, or practice Skills Lab right now.",
        ctaLabel: classroomTarget.primaryLabel,
        ctaTarget: classroomTarget.primaryPath,
        tag: classroomTarget.hasAnyPaidClass ? "Classroom Active" : "Level 1 Fee Due",
      };
    }

    const firstUncertified = tiers.find((t) => !t.passed);
    if (!firstUncertified) {
      return {
        headline: "All 4 School Levels Complete",
        detail:
          "You completed every weekly subject and passed all 4 certification exams. View or download your official certificates.",
        ctaLabel: "Open My Certificates",
        ctaTarget: "/certificates",
        tag: "Graduate",
      };
    }

    const cooldownMs = firstUncertified.cooldownUntilIso
      ? Math.max(0, Date.parse(firstUncertified.cooldownUntilIso) - nowTick)
      : 0;

    if (firstUncertified.state === "PAYWALL") {
      return {
        headline: `Pay Fee to Unlock ${firstUncertified.title}`,
        detail: `Pay ${formatNaira(
          firstUncertified.tuitionRequiredNgn
        )} safely with Paystack to enter Level ${firstUncertified.tierNumber} Classroom. You can also practice Track A Skills Lab while preparing.`,
        ctaLabel: `Pay ${formatNaira(firstUncertified.tuitionRequiredNgn)} to Enter`,
        ctaTarget: `/tuition?tier=${firstUncertified.tierId}`,
        tag: `Level ${firstUncertified.tierNumber} Fee Due`,
      };
    }

    if ((certification?.pendingPenaltyNgn || 0) > 0) {
      return {
        headline: `Penalty Fee Due: ${formatNaira(certification?.pendingPenaltyNgn || 0)}`,
        detail:
          certification?.penaltyReason ||
          "Settle your pending penalty fee on School Fees to clear your exam wait or Express study timer.",
        ctaLabel: `Pay ${formatNaira(certification?.pendingPenaltyNgn || 0)} Penalty`,
        ctaTarget: "/tuition",
        tag: "Penalty Fee Due",
      };
    }

    if (cooldownMs > 0) {
      return {
        headline: `Retake Wait Time for Level ${firstUncertified.tierNumber}`,
        detail: `Your exam opens again in ${formatCooldownRemaining(
          cooldownMs
        )}. Review your Level ${firstUncertified.tierNumber} chapters or practice Nurse Eunice SBAR calls in the meantime.`,
        ctaLabel: `Enter Level ${firstUncertified.tierNumber} Classroom`,
        ctaTarget: `/classroom?tier=${firstUncertified.tierId}`,
        tag: "Study Review",
      };
    }

    if (firstUncertified.state === "PREP_ONLY") {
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
            headline: `Next Weekly Subject Opens in ${formatWaitDurationDaysHours(waitMs)}`,
            detail: `You finished ${firstUncertified.completedModuleCount} of ${
              firstUncertified.totalModuleCount
            } subjects in Level ${firstUncertified.tierNumber}. ${
              waitCourse?.title || "Your next subject"
            } opens soon—practice your Skills Lab and Nurse SBAR calls while waiting.`,
            ctaLabel: "Practice Skills Lab",
            ctaTarget: "/skills-lab",
            tag: "Weekly Pace Active",
          };
        }
      }

      const openCourse = openSubj
        ? courses.find((c) => c.id === openSubj.courseId)
        : null;
      return {
        headline: openCourse
          ? `Study Subject ${openSubj?.orderIndex || firstUncertified.completedModuleCount + 1}: ${openCourse.title}`
          : `Continue Level ${firstUncertified.tierNumber} Classroom`,
        detail: `${firstUncertified.completedModuleCount} of ${
          firstUncertified.totalModuleCount
        } subjects finished. Read the 3 short chapters and complete the quick 2-question check.`,
        ctaLabel: `Enter Level ${firstUncertified.tierNumber} Classroom`,
        ctaTarget: `/classroom?tier=${firstUncertified.tierId}`,
        tag: `Level ${firstUncertified.tierNumber} · ${firstUncertified.shortName}`,
      };
    }

    return {
      headline: `Ready for Level ${firstUncertified.tierNumber} Exam (${firstUncertified.shortName})`,
      detail: `All ${firstUncertified.totalModuleCount} subjects are done. Pass mark is ${firstUncertified.passMarkPct}% (${examSettings.durationMinutes} minute timer).`,
      ctaLabel: examSettings.examOpen
        ? `Enter Level ${firstUncertified.tierNumber} Exam Class`
        : `Review Level ${firstUncertified.tierNumber} Classroom`,
      ctaTarget: `/classroom?tier=${firstUncertified.tierId}`,
      tag: examSettings.examOpen ? "Exam Ready" : "Exam Window Closed",
    };
  }, [
    tiers,
    courses,
    subjectStatusesByTier,
    examSettings,
    nowTick,
    classroomTarget,
    certification?.pendingPenaltyNgn,
    certification?.penaltyReason,
  ]);

  const recentActivityItems = useMemo(() => {
    const list: { label: string; detail: string }[] = [];
    const attempts = certification?.recentAttempts || [];
    for (const att of attempts.slice(0, 3)) {
      const t = ACADEMY_TIERS.find((x) => x.tierId === att.tierId);
      list.push({
        label: `${t?.shortName || att.tierId} Exam (${att.scorePct}%)`,
        detail: `${att.passed ? "Passed" : "Needs Retake"} · ${att.attemptedAtWat}`,
      });
    }
    if (trackAGatesDone > 0) {
      list.push({
        label: `Skills Lab Procedures (${trackAGatesDone}/4)`,
        detail: academyProgress.trackACompleted
          ? "All 4 safety sequences verified"
          : "Bedside sequences saved",
      });
    }
    if ((academyProgress.sbarCompletedIds || []).length > 0) {
      list.push({
        label: `Nurse Eunice SBAR Roleplay (${academyProgress.sbarBestScore}% best)`,
        detail: `${academyProgress.sbarCompletedIds.length} emergency call scenario(s) passed`,
      });
    }
    if (list.length === 0) {
      list.push({
        label: "Account Ready for Level 1",
        detail: `Enrolled on ${studentName}'s E-Academy student track`,
      });
      list.push({
        label: "Hands-On Skills Lab Available",
        detail: "Practice Universal Beginning & Ending steps anytime",
      });
    }
    return list.slice(0, 4);
  }, [certification?.recentAttempts, trackAGatesDone, academyProgress, studentName]);

  return (
    <div className="space-y-6 font-sans">
      {/* Header Row matching dashboard_overview_54da9965.png */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl sm:text-[26px] font-extrabold text-[#212E61] tracking-tight">
            Student Dashboard Overview
          </h2>
          <p className="text-xs sm:text-sm text-[#667085] mt-0.5 tabular-nums">
            {COURSE_PROGRAM_SUMMARY.totalMonthsLabel} &middot;{" "}
            {COURSE_PROGRAM_SUMMARY.totalSubjects} Weekly Subjects &middot;{" "}
            {formatPaceLabel(examSettings.pacingMode, examSettings.daysPerSubject)}
          </p>
        </div>

        <Button
          type="button"
          onClick={() => onNavigate(classroomTarget.primaryPath)}
          className="h-10 px-4 rounded-xl text-xs font-bold gap-2 self-start sm:self-auto whitespace-nowrap"
        >
          <span>{classroomTarget.primaryLabel}</span>
          <ArrowRight size={14} />
        </Button>
      </div>

      {/* 4 Signature Colored KPI Cards matching dashboard_overview_54da9965.png */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Deep Navy */}
        <button
          type="button"
          onClick={() => onNavigate(classroomTarget.primaryPath)}
          className="text-left rounded-2xl bg-[#212E61] text-white p-5 flex items-center gap-4 shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
        >
          <div className="w-12 h-12 rounded-xl bg-white/10 text-[#CEA663] flex items-center justify-center shrink-0">
            <GraduationCap size={24} />
          </div>
          <div className="min-w-0 tabular-nums">
            <p className="text-xs font-medium text-white/80">Current Track</p>
            <p className="text-xl font-extrabold text-white truncate mt-0.5">
              {loading ? "Loading..." : currentLevelLabel}
            </p>
            <p className="text-xs font-semibold text-[#CEA663] mt-0.5">
              {currentLevelSub}
            </p>
          </div>
        </button>

        {/* Card 2: Warm Gold */}
        <button
          type="button"
          onClick={() => onNavigate(classroomTarget.primaryPath)}
          className="text-left rounded-2xl bg-[#CEA663] text-[#212E61] p-5 flex items-center gap-4 shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
        >
          <div className="w-12 h-12 rounded-xl bg-[#212E61]/10 text-[#212E61] flex items-center justify-center shrink-0">
            <BookOpen size={24} />
          </div>
          <div className="min-w-0 tabular-nums">
            <p className="text-xs font-semibold text-[#212E61]/85">Subjects Done</p>
            <p className="text-xl font-extrabold text-[#212E61] mt-0.5">
              {completedSubjects} / {totalSubjects}
            </p>
            <p className="text-xs font-bold text-[#212E61] mt-0.5">
              {Math.round((completedSubjects / totalSubjects) * 100)}% of 16-week syllabus
            </p>
          </div>
        </button>

        {/* Card 3: Soft Care Teal */}
        <button
          type="button"
          onClick={() => onNavigate("/skills-lab")}
          className="text-left rounded-2xl bg-[#A3C7CF] text-[#212E61] p-5 flex items-center gap-4 shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
        >
          <div className="w-12 h-12 rounded-xl bg-[#212E61]/10 text-[#212E61] flex items-center justify-center shrink-0">
            <ClipboardCheck size={24} />
          </div>
          <div className="min-w-0 tabular-nums">
            <p className="text-xs font-semibold text-[#212E61]/85">Practical Labs</p>
            <p className="text-xl font-extrabold text-[#212E61] mt-0.5">
              {practicalReadinessPct}% Ready
            </p>
            <p className="text-xs font-bold text-[#212E61] mt-0.5">
              {trackAGatesDone}/4 Track A &middot; {(academyProgress.sbarCompletedIds || []).length}/3 SBAR
            </p>
          </div>
        </button>

        {/* Card 4: Deep Navy */}
        <button
          type="button"
          onClick={() => onNavigate("/certificates")}
          className="text-left rounded-2xl bg-[#212E61] text-white p-5 flex items-center gap-4 shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
        >
          <div className="w-12 h-12 rounded-xl bg-white/10 text-[#CEA663] flex items-center justify-center shrink-0">
            <Award size={24} />
          </div>
          <div className="min-w-0 tabular-nums">
            <p className="text-xs font-medium text-white/80">Certificates</p>
            <p className="text-xl font-extrabold text-white mt-0.5">
              {earnedCertificates.length} / 4
            </p>
            <p className="text-xs font-semibold text-[#A3C7CF] mt-0.5">
              {earnedCertificates.length > 0
                ? "Verified IDs ready"
                : "Pass Level 1 to earn first"}
            </p>
          </div>
        </button>
      </div>

      {/* Main Content Split: 8 cols Blueprint Workspace + 4 cols Quick Actions */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 space-y-5">
          {/* Hero Action Card: "Your Next Step" */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#86602B]">
                <span>Your Next Step</span>
                <span aria-hidden="true">&middot;</span>
                <span className="text-[#212E61]">{nextStep.tag}</span>
              </div>
              <h3 className="text-lg sm:text-xl font-bold text-[#212E61] leading-snug">
                {nextStep.headline}
              </h3>
              <p className="text-xs sm:text-sm text-[#475569] leading-relaxed max-w-2xl">
                {nextStep.detail}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Button
                type="button"
                variant="gold"
                onClick={() => onNavigate(nextStep.ctaTarget)}
                className="h-11 px-5 rounded-xl text-xs font-bold gap-2 whitespace-nowrap"
              >
                <span>{nextStep.ctaLabel}</span>
                <ArrowRight size={15} />
              </Button>
            </div>
          </div>

          {/* 4-Level Sequential Gating Roadmap (PCA -> HCA -> SCA I -> SCA II) */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-[#212E61]">
                  4-Level School Roadmap (PCA to SCA II)
                </h3>
                <p className="text-xs text-[#667085] mt-0.5">
                  Each level unlocks in order after you finish its weekly subjects and pass the exam.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(classroomTarget.primaryPath)}
                className="text-xs font-bold text-[#212E61] hover:text-[#86602B] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <span>{classroomTarget.hasAnyPaidClass ? "Enter Paid Class" : "Pay Fees"}</span>
                <ArrowRight size={13} />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {(tiers.length > 0
                ? tiers
                : buildDefaultTiersFromCert(certification)
              ).map((tier) => {
                const stateLabel =
                  tier.state === "CERTIFIED"
                    ? "Certified"
                    : tier.state === "EXAM_READY"
                    ? "Ready for Exam"
                    : tier.state === "PREP_ONLY"
                    ? "Paid · Studying"
                    : tier.state === "PAYWALL"
                    ? `Fee Due (${formatNaira(tier.tuitionRequiredNgn)})`
                    : "Locked";

                const isDone = tier.state === "CERTIFIED";
                const isOpen = tier.state === "PREP_ONLY" || tier.state === "EXAM_READY";
                const isPaywall = tier.state === "PAYWALL";
                const canEnterLevel = Boolean(tier.tuitionPaid && tier.prerequisiteMet);

                return (
                  <button
                    key={tier.tierId}
                    type="button"
                    disabled={!canEnterLevel && !isPaywall}
                    onClick={() => {
                      if (canEnterLevel) {
                        onNavigate(`/classroom?tier=${tier.tierId}`);
                      } else if (isPaywall) {
                        onNavigate(`/tuition?tier=${tier.tierId}`);
                      }
                    }}
                    className={cn(
                      "text-left p-4 rounded-xl border transition-colors space-y-2",
                      isDone
                        ? "bg-[#ECFDF5]/60 border-[#A7F3D0] cursor-pointer"
                        : isOpen
                        ? "bg-[#EEF6F6]/70 border-[#A3C7CF] hover:border-[#212E61] cursor-pointer"
                        : isPaywall
                        ? "bg-[#FEF3C7]/40 border-[#FDE68A] hover:border-[#86602B] cursor-pointer"
                        : "bg-[#F7F8FA] border-[#E6EAF0] opacity-75 cursor-not-allowed"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#212E61] flex items-center gap-1.5">
                        {isDone ? (
                          <CheckCircle2 size={15} className="text-[#065F46] shrink-0" />
                        ) : isOpen ? (
                          <Unlock size={14} className="text-[#212E61] shrink-0" />
                        ) : (
                          <Lock size={14} className="text-[#86602B] shrink-0" />
                        )}
                        <span>
                          Level {tier.tierNumber} · {tier.shortName}
                        </span>
                      </span>
                      <span className="text-xs font-bold text-[#263044] tabular-nums">
                        {stateLabel}
                      </span>
                    </div>

                    <p className="text-sm font-bold text-[#263044] truncate">
                      {tier.targetRankLabel}
                    </p>

                    <div className="flex items-center justify-between gap-2 text-xs text-[#667085] tabular-nums">
                      <span>
                        {tier.completedModuleCount}/{tier.totalModuleCount} subjects done
                      </span>
                      <span>
                        {canEnterLevel
                          ? "Enter Class →"
                          : isPaywall
                          ? "Pay Fee →"
                          : `Pass L${tier.tierNumber - 1} first`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bottom 2-Card Summary Row: Recent Activity + Upcoming Schedule */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Recent Activity */}
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[#212E61]">Recent Activity</h3>
                <button
                  type="button"
                  onClick={() => onNavigate(classroomTarget.primaryPath)}
                  className="text-xs font-semibold text-[#212E61] hover:underline cursor-pointer"
                >
                  {classroomTarget.hasAnyPaidClass ? "Enter Class →" : "Pay Fees →"}
                </button>
              </div>

              <div className="divide-y divide-[#E6EAF0]">
                {recentActivityItems.map((item, idx) => (
                  <div key={idx} className="py-2.5 first:pt-0 last:pb-0">
                    <p className="text-xs sm:text-sm font-bold text-[#263044]">
                      {item.label}
                    </p>
                    <p className="text-xs text-[#667085] mt-0.5">{item.detail}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Upcoming Practical Labs & Exam Schedule */}
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[#212E61]">
                  Schedule &amp; Practical Labs
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate("/shifts")}
                  className="text-xs font-semibold text-[#212E61] hover:underline cursor-pointer"
                >
                  View Shifts &rarr;
                </button>
              </div>

              <div className="divide-y divide-[#E6EAF0] text-xs sm:text-sm">
                <div className="py-2.5 first:pt-0 flex items-start gap-2.5">
                  <Calendar size={16} className="text-[#212E61] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-[#263044]">Owerri Practical Shift Labs</p>
                    <p className="text-xs text-[#667085] mt-0.5">
                      New Owerri Hub &middot; Complete 4 Track A safety gates before field shifts
                    </p>
                  </div>
                </div>

                <div className="py-2.5 flex items-start gap-2.5">
                  <Clock size={16} className="text-[#86602B] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-[#263044]">
                      Certification Exam Status:{" "}
                      {examSettings.examOpen ? "Open" : "Closed for Study"}
                    </p>
                    <p className="text-xs text-[#667085] mt-0.5 tabular-nums">
                      {examSettings.durationMinutes}-minute timed exam &middot;{" "}
                      {formatPaceLabel(examSettings.pacingMode, examSettings.daysPerSubject)}
                    </p>
                  </div>
                </div>

                <div className="py-2.5 last:pb-0 flex items-start gap-2.5">
                  <PhoneCall size={16} className="text-[#065F46] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-[#263044]">
                      RN Support Line: {VACS_ACADEMY_CONTACT.dispatchPhone}
                    </p>
                    <p className="text-xs text-[#667085] mt-0.5">
                      Practice emergency SBAR calls anytime in Nurse SBAR &amp; Vitals
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right 4 cols: Quick Actions Card matching dashboard_overview_54da9965.png */}
        <div className="xl:col-span-4 space-y-5">
          <div className="relative bg-white border border-[#E6EAF0] rounded-2xl p-6 pb-20 overflow-hidden shadow-xs space-y-4">
            <div>
              <h3 className="text-lg font-bold text-[#212E61]">Quick Actions</h3>
              <p className="text-xs text-[#667085] mt-0.5">
                Jump straight into your lessons, practice labs, or records.
              </p>
            </div>

            <div className="space-y-3 relative z-10">
              <button
                type="button"
                onClick={() => onNavigate(classroomTarget.primaryPath)}
                className="w-full h-12 px-4 rounded-xl bg-[#212E61] hover:bg-[#19244D] text-white text-sm font-bold flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
              >
                {classroomTarget.hasAnyPaidClass ? (
                  <GraduationCap size={18} />
                ) : (
                  <CreditCard size={18} />
                )}
                <span>{classroomTarget.primaryLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate("/skills-lab")}
                className="w-full h-12 px-4 rounded-xl bg-[#CEA663] hover:bg-[#BE9450] text-[#212E61] text-sm font-bold flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
              >
                <ClipboardCheck size={18} />
                <span>Practice Skills Lab (Track A)</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate("/simulations")}
                className="w-full h-12 px-4 rounded-xl bg-[#A3C7CF] hover:bg-[#91BAC3] text-[#212E61] text-sm font-bold flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
              >
                <Stethoscope size={18} />
                <span>Nurse SBAR &amp; 40-Q Exam Prep</span>
              </button>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate("/tuition")}
                  className="h-11 px-3 rounded-xl bg-[#F7F8FA] hover:bg-[#EEF6F6] border border-[#E6EAF0] text-xs font-bold text-[#212E61] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CreditCard size={15} />
                  <span>School Fees</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("/certificates")}
                  className="h-11 px-3 rounded-xl bg-[#F7F8FA] hover:bg-[#EEF6F6] border border-[#E6EAF0] text-xs font-bold text-[#212E61] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Award size={15} />
                  <span>Certificates</span>
                </button>
              </div>
            </div>

            {/* Signature curved navy + gold branding wave matching dashboard_overview_54da9965.png */}
            <svg
              aria-hidden="true"
              viewBox="0 0 400 88"
              preserveAspectRatio="none"
              className="pointer-events-none absolute bottom-0 left-0 right-0 w-full h-16"
            >
              <path
                d="M0,76 C120,76 235,14 400,26 L400,88 L0,88 Z"
                fill="#CEA663"
                fillOpacity="0.85"
              />
              <path
                d="M0,84 C150,82 260,34 400,44 L400,88 L0,88 Z"
                fill="#212E61"
              />
            </svg>
          </div>
        </div>
      </div>

      {/* Refer & Earn Program Widget */}
      <ReferAndEarnWidget user={user} referralsPath={`${basePath}/referrals`} />
    </div>
  );
}

function StudentSimulationsWorkspace({
  progress,
  examSettings,
  onUpdateProgress,
  onBack,
}: {
  progress: CaregiverAcademyProgress;
  examSettings: {
    examOpen: boolean;
    durationMinutes: number;
    windowNote: string;
  };
  onUpdateProgress: (patch: Partial<CaregiverAcademyProgress>) => void;
  onBack: () => void;
}) {
  const [subTab, setSubTab] = useState<
    "sbar" | "adaptive-40" | "shift-log" | "pocket-guide"
  >("sbar");

  return (
    <div className="space-y-5 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#212E61] tracking-tight">
            Nurse Eunice SBAR, Vitals &amp; Exam Practice
          </h2>
          <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
            Practice emergency phone handovers, adult vital checks, 40-question drills, and shift logs.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={onBack}
          className="h-10 px-4 rounded-xl text-xs font-bold"
        >
          Back to Home
        </Button>
      </div>

      {/* Segmented Navigation Bar */}
      <div className="flex flex-wrap gap-2 bg-white border border-[#E6EAF0] rounded-2xl p-3">
        {[
          { id: "sbar" as const, label: "Nurse Eunice SBAR & Vitals" },
          { id: "adaptive-40" as const, label: "40-Question Practice Exam" },
          { id: "shift-log" as const, label: "Shift Log Practice" },
          { id: "pocket-guide" as const, label: "Bedside Pocket Guide" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={cn(
              "h-10 px-4 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap",
              subTab === tab.id
                ? "bg-[#212E61] text-white border-[#212E61]"
                : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0] hover:bg-white"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subTab === "sbar" && (
        <TrackBRoleplayAndVitalsTab
          progress={progress}
          onUpdateProgress={onUpdateProgress}
        />
      )}

      {subTab === "adaptive-40" && (
        <AdaptiveAssessmentTab
          progress={progress}
          examSettings={examSettings}
          onExamCompleted={(scorePct, passedIds, missedIds) => {
            onUpdateProgress({
              bestExamScore: Math.max(progress.bestExamScore || 0, scorePct),
              examAttempts: (progress.examAttempts || 0) + 1,
              passedQuestionIds: Array.from(
                new Set([...(progress.passedQuestionIds || []), ...passedIds])
              ),
              missedQuestionIds: missedIds,
            });
          }}
        />
      )}

      {subTab === "shift-log" && (
        <ShiftLogSandboxTab
          progress={progress}
          onUpdateProgress={onUpdateProgress}
        />
      )}

      {subTab === "pocket-guide" && <ShiftCompanionPocketGuide />}
    </div>
  );
}

function StudentPracticalShiftsView({
  effectiveUserId,
  studentName,
  studentPhone = "",
  tiers,
  examSettings,
  trackAGatesDone,
  classroomTarget,
  onOpenSkillsLab,
  onOpenClassroom,
}: {
  effectiveUserId: string;
  studentName: string;
  studentPhone?: string;
  tiers: TierSummaryStatus[];
  examSettings: {
    examOpen: boolean;
    durationMinutes: number;
    pacingMode: AcademyPacingMode;
    daysPerSubject: number;
    windowNote: string;
  };
  trackAGatesDone: number;
  classroomTarget?: ClassroomTargetResolution;
  onOpenSkillsLab: () => void;
  onOpenClassroom: () => void;
}) {
  const [bookings, setBookings] = useState<any[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [bookingSession, setBookingSession] = useState<any | null>(null);
  const [bookingDate, setBookingDate] = useState<string>("");
  const [bookingPhone, setBookingPhone] = useState<string>(studentPhone);
  const [bookingNotes, setBookingNotes] = useState<string>("");
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const unlockedTier =
    tiers.find((t) => t.unlocked && !t.passed) ||
    tiers.find((t) => !t.passed) ||
    tiers[0];

  const loadBookings = useCallback(async () => {
    if (!effectiveUserId) return;
    try {
      setLoadingBookings(true);
      const list = await loadPracticalShiftsWithFallback(effectiveUserId);
      setBookings(list);
    } catch {
      // ignore
    } finally {
      setLoadingBookings(false);
    }
  }, [effectiveUserId]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  // Generate the next 3 available training dates (Mondays, Wednesdays, Fridays)
  const availableUpcomingDates = useMemo(() => {
    const dates: { dateStr: string; label: string }[] = [];
    const now = new Date();
    let current = new Date(now);
    current.setDate(current.getDate() + 1); // Start from tomorrow

    while (dates.length < 6) {
      const day = current.getDay(); // 0 = Sun, 1 = Mon, 2 = Tue, 3 = Wed, 4 = Thu, 5 = Fri, 6 = Sat
      if (day === 1 || day === 3 || day === 5) {
        const yyyy = current.getFullYear();
        const mm = String(current.getMonth() + 1).padStart(2, "0");
        const dd = String(current.getDate()).padStart(2, "0");
        const dateStr = `${yyyy}-${mm}-${dd}`;
        const dayName = day === 1 ? "Monday" : day === 3 ? "Wednesday" : "Friday";
        const label = `${dayName}, ${current.toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" })}`;
        dates.push({ dateStr, label });
      }
      current.setDate(current.getDate() + 1);
    }
    return dates;
  }, []);

  const practicalSessions = [
    {
      id: "prac-1",
      title: "Morning Bedside Safety & Handwashing Practical",
      hub: "New Owerri Training Center (Plot 14, Commercial Layout)",
      window: "08:00 AM - 02:00 PM WAT",
      isEligible: trackAGatesDone >= 2,
      requirementText: "Complete Gate 1 & 2 in Skills Lab first",
    },
    {
      id: "prac-2",
      title: "Simulated Home Visit & SBAR Escalation Check",
      hub: "Works Layout Hub (VACS Simulation Suite)",
      window: "02:00 PM - 06:00 PM WAT",
      isEligible: trackAGatesDone === 4,
      requirementText: "Complete all 4 Track A Gates first",
    },
    {
      id: "prac-3",
      title: "Timed Proctored Certification Window",
      hub: "Online E-Academy Portal",
      window: `${examSettings.durationMinutes} minutes · ${
        examSettings.examOpen ? "Exam Open" : "Closed for Study"
      }`,
      isEligible: unlockedTier?.state === "EXAM_READY",
      requirementText: "Pass weekly subjects to unlock final exam",
      isOnlineExam: true,
    },
  ];

  const handleOpenBookingModal = (session: any) => {
    setBookingSession(session);
    setBookingDate(availableUpcomingDates[0]?.dateStr || "");
    setBookingPhone(studentPhone);
    setBookingNotes("");
  };

  const handleConfirmBooking = async () => {
    if (!bookingSession || !bookingDate || !effectiveUserId) return;
    setSubmittingBooking(true);
    setFeedback(null);
    try {
      const res = await bookPracticalShiftWithFallback({
        userId: effectiveUserId,
        studentName,
        sessionId: bookingSession.id,
        sessionTitle: bookingSession.title,
        hub: bookingSession.hub,
        preferredDate: bookingDate,
        timeWindow: bookingSession.window,
        phone: bookingPhone.trim(),
        notes: bookingNotes.trim(),
      });

      if (res.ok) {
        await loadBookings();
        setFeedback(
          `Your practical training session has been booked for ${bookingDate} at ${bookingSession.hub}. Please arrive with clean scrubs and your student ID.`
        );
        setBookingSession(null);
      } else {
        setFeedback(res.error || "Could not complete booking right now.");
      }
    } catch {
      setFeedback("Could not complete booking right now.");
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    if (!confirm("Are you sure you want to cancel this practical shift booking?")) return;
    setCancellingId(bookingId);
    try {
      const cancelled = await cancelPracticalShiftWithFallback(effectiveUserId, bookingId);
      if (cancelled) {
        await loadBookings();
        setFeedback("Your practical session booking has been cancelled.");
      }
    } catch {
      // ignore
    } finally {
      setCancellingId(null);
    }
  };

  const scheduledBookingsCount = bookings.filter((b) => b.status === "SCHEDULED").length;
  const attendedBookingsCount = bookings.filter((b) => b.status === "ATTENDED").length;

  return (
    <div className="space-y-6 font-sans">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-[#212E61] tracking-tight">
          Practical Shifts &amp; Training Schedule
        </h2>
        <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
          Book hands-on practical training shifts at VACS hubs in Owerri and check your clinical readiness.
        </p>
      </div>

      {feedback && (
        <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs sm:text-sm font-semibold flex items-start gap-2.5 animate-in fade-in">
          <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
          <span className="flex-1 leading-relaxed">{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[#065F46] hover:opacity-70 text-xs font-bold"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-1">
          <p className="text-xs font-semibold text-[#667085]">Enrolled Student</p>
          <p className="text-base font-bold text-[#212E61] truncate">{studentName}</p>
          <p className="text-xs text-[#667085]">
            {unlockedTier ? unlockedTier.title : "Level 1: PCA"}
          </p>
        </div>

        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-1">
          <p className="text-xs font-semibold text-[#667085]">Study Schedule Pace</p>
          <p className="text-base font-bold text-[#212E61]">
            {formatPaceLabel(examSettings.pacingMode, examSettings.daysPerSubject)}
          </p>
          <p className="text-xs text-[#667085]">{examSettings.windowNote}</p>
        </div>

        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-1">
          <p className="text-xs font-semibold text-[#667085]">Practical Shift Status</p>
          <p className="text-base font-bold text-[#212E61] tabular-nums">
            {scheduledBookingsCount} Booked &middot; {attendedBookingsCount} Completed
          </p>
          <p className="text-xs text-[#667085]">
            {trackAGatesDone} / 4 Track A Skills Lab Procedures Passed
          </p>
        </div>
      </div>

      {/* Practical Shift Sessions List */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl divide-y divide-[#E6EAF0]">
        {practicalSessions.map((session) => {
          const activeBooking = bookings.find(
            (b) => b.session_id === session.id && b.status === "SCHEDULED"
          );
          const completedBooking = bookings.find(
            (b) => b.session_id === session.id && b.status === "ATTENDED"
          );

          return (
            <div
              key={session.id}
              className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <p className="text-base font-bold text-[#212E61]">{session.title}</p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#667085]">
                  <span className="inline-flex items-center gap-1">
                    <MapPin size={13} className="text-[#86602B]" />
                    {session.hub}
                  </span>
                  <span aria-hidden="true">&middot;</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock size={13} className="text-[#212E61]" />
                    {session.window}
                  </span>
                </div>

                {activeBooking && (
                  <div className="mt-2 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-semibold text-[#065F46]">
                    <CheckCircle2 size={14} />
                    <span>
                      Confirmed for {activeBooking.preferred_date} &middot; Awaiting Hub Check-In
                    </span>
                  </div>
                )}

                {completedBooking && (
                  <div className="mt-2 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#EEF6F6] border border-[#A3C7CF] text-xs font-semibold text-[#212E61]">
                    <CheckCircle2 size={14} className="text-[#065F46]" />
                    <span>
                      Completed &amp; Signed Off at Hub on {completedBooking.preferred_date}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {activeBooking ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={cancellingId === activeBooking.id}
                    onClick={() => handleCancelBooking(activeBooking.id)}
                    className="h-10 px-4 rounded-xl text-xs font-semibold text-[#991B1B] hover:bg-[#FEF2F2] border-[#FECACA]"
                  >
                    {cancellingId === activeBooking.id ? "Cancelling..." : "Cancel Booking"}
                  </Button>
                ) : session.isOnlineExam ? (
                  <Button
                    type="button"
                    variant={session.isEligible ? "gold" : "outline"}
                    onClick={onOpenClassroom}
                    className="h-10 px-4 rounded-xl text-xs font-bold"
                  >
                    {session.isEligible ? "Take Exam" : "Open Classroom"}
                  </Button>
                ) : session.isEligible ? (
                  <Button
                    type="button"
                    variant="gold"
                    onClick={() => handleOpenBookingModal(session)}
                    className="h-10 px-5 rounded-xl text-xs font-bold shadow-sm"
                  >
                    Book Practical Session
                  </Button>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-[#667085] bg-[#F7F8FA] border border-[#E6EAF0] px-3 py-1.5 rounded-xl">
                      {session.requirementText}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={onOpenSkillsLab}
                      className="h-9 px-3 rounded-xl text-xs font-bold"
                    >
                      Skills Lab
                    </Button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          onClick={onOpenSkillsLab}
          className="h-11 px-5 rounded-xl text-xs font-bold"
        >
          Open Hands-On Skills Lab
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onOpenClassroom}
          className="h-11 px-5 rounded-xl text-xs font-bold"
        >
          {classroomTarget?.primaryLabel || "Pay School Fees"}
        </Button>
      </div>

      {/* Booking Modal */}
      {bookingSession && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#212E61]/60 backdrop-blur-xs flex items-center justify-center p-4 font-sans"
        >
          <div className="bg-white rounded-2xl border border-[#E6EAF0] max-w-lg w-full p-6 sm:p-7 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                  Schedule Training Shift
                </p>
                <h3 className="text-lg font-bold text-[#212E61] mt-0.5">
                  {bookingSession.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBookingSession(null)}
                className="w-9 h-9 rounded-lg border border-[#E6EAF0] flex items-center justify-center text-[#667085] hover:text-[#212E61] cursor-pointer"
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-1.5 text-xs text-[#475569]">
              <p className="flex items-center gap-1.5 font-bold text-[#212E61]">
                <MapPin size={14} className="text-[#86602B]" />
                {bookingSession.hub}
              </p>
              <p className="flex items-center gap-1.5">
                <Clock size={14} className="text-[#212E61]" />
                Shift Time: {bookingSession.window}
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#212E61] mb-1.5">
                  Select Training Date *
                </label>
                <select
                  value={bookingDate}
                  onChange={(e) => setBookingDate(e.target.value)}
                  className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-xs sm:text-sm font-semibold text-[#212E61] outline-none focus:border-[#212E61]"
                >
                  {availableUpcomingDates.map((d) => (
                    <option key={d.dateStr} value={d.dateStr}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#212E61] mb-1.5">
                  Contact Phone Number *
                </label>
                <input
                  type="tel"
                  value={bookingPhone}
                  onChange={(e) => setBookingPhone(e.target.value)}
                  placeholder="e.g. 08061203977"
                  className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-xs sm:text-sm font-semibold text-[#212E61] outline-none focus:border-[#212E61]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#212E61] mb-1.5">
                  Special Notes or Transportation Request (Optional)
                </label>
                <input
                  type="text"
                  value={bookingNotes}
                  onChange={(e) => setBookingNotes(e.target.value)}
                  placeholder="e.g. Taking bus from Egbu Road, arriving by 07:45 AM"
                  className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-xs sm:text-sm font-medium text-[#212E61] outline-none focus:border-[#212E61]"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setBookingSession(null)}
                className="flex-1 h-11 rounded-xl text-xs font-bold"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="gold"
                disabled={submittingBooking || !bookingDate}
                onClick={handleConfirmBooking}
                className="flex-1 h-11 rounded-xl text-xs font-bold"
              >
                {submittingBooking ? "Booking..." : "Confirm Booking"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StudentTuitionView({
  effectiveUserId,
  user,
  certification,
  examSettings,
  tiers,
  classroomTarget,
  onRefresh,
  onOpenClassroom,
}: {
  effectiveUserId: string;
  user: any;
  certification: UserCertificationRecord | null;
  examSettings: {
    pacingMode: AcademyPacingMode;
    daysPerSubject: number;
  };
  tiers: TierSummaryStatus[];
  classroomTarget: ClassroomTargetResolution;
  onRefresh: () => Promise<void>;
  onOpenClassroom: (tierId?: AcademyTierId) => void;
}) {
  const [payingKey, setPayingKey] = useState<string | null>(null);
  const [savingPace, setSavingPace] = useState(false);
  const [selectedPace, setSelectedPace] = useState<LearnerStudyPace>(
    certification?.studyPace || "EXPRESS_TWO_DAY"
  );
  const [pendingCheckout, setPendingCheckout] =
    useState<PendingPaystackCheckout | null>(null);
  const [manualBankCheckout, setManualBankCheckout] = useState<{
    reference: string;
    tierId: AcademyTierId | "FULL_PROGRAM" | "PENALTY";
    tierTitle: string;
    amountNgn: number;
  } | null>(null);
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (certification?.studyPace) {
      setSelectedPace(certification.studyPace);
    }
  }, [certification?.studyPace]);

  const fullSummary = useMemo(
    () => getFullProgramBalanceNgn(certification),
    [certification]
  );

  const pendingPenaltyNgn = Math.max(0, Number(certification?.pendingPenaltyNgn || 0));

  const handleOpenManualBankTransfer = async (target: {
    tierId: AcademyTierId | "FULL_PROGRAM" | "PENALTY";
    fallbackTitle: string;
    fallbackAmount: number;
    paymentType: "LEVEL" | "FULL_PROGRAM" | "PENALTY";
  }) => {
    setBanner(null);
    try {
      const res = await initializeTuitionWithFallback({
        userId: effectiveUserId,
        tierId: target.tierId,
        paymentType: target.paymentType,
        studyPace: selectedPace,
        email: user?.email || undefined,
        learnerName: user?.fullName || undefined,
        userType: "PUBLIC",
        returnPath: "/portal/student/tuition",
      });
      const data = res.data;
      const ref =
        data?.reference ||
        `VACS-ACA-${target.tierId}-${(user?.fullName || "STUDENT").replace(/[^a-zA-Z0-9]/g, "").slice(0, 8).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      setManualBankCheckout({
        reference: ref,
        tierId: target.tierId,
        tierTitle: data?.tierTitle || target.fallbackTitle,
        amountNgn: Number(data?.amountNgn || target.fallbackAmount),
      });
    } catch {
      const ref = `VACS-ACA-${target.tierId}-${(user?.fullName || "STUDENT").replace(/[^a-zA-Z0-9]/g, "").slice(0, 8).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      setManualBankCheckout({
        reference: ref,
        tierId: target.tierId,
        tierTitle: target.fallbackTitle,
        amountNgn: target.fallbackAmount,
      });
    }
  };

  const startPaystackRequest = async (payload: {
    key: string;
    tierId: AcademyTierId | "FULL_PROGRAM" | "PENALTY";
    paymentType: "LEVEL" | "FULL_PROGRAM" | "PENALTY";
    studyPace?: LearnerStudyPace;
    fallbackTitle: string;
    fallbackAmount: number;
  }) => {
    setPayingKey(payload.key);
    setBanner(null);
    try {
      const res = await initializeTuitionWithFallback({
        userId: effectiveUserId,
        tierId: payload.tierId,
        paymentType: payload.paymentType,
        studyPace: payload.studyPace,
        email: user?.email || undefined,
        learnerName: user?.fullName || undefined,
        userType: "PUBLIC",
        returnPath: "/portal/student/tuition",
      });
      const data = res.data;
      if (!res.ok) {
        setBanner({
          type: "error",
          text: data?.message || "Could not start Paystack payment right now.",
        });
        return;
      }
      if (data.alreadyPaid) {
        setBanner({ type: "success", text: data.message });
        await onRefresh();
        return;
      }
      if (data.mode === "PAYSTACK_LIVE" && data.authorizationUrl) {
        window.location.assign(data.authorizationUrl);
        return;
      }
      if (data.mode === "PREVIEW_CHECKOUT" && data.reference) {
        setPendingCheckout({
          reference: data.reference,
          tierId: payload.tierId,
          tierNumber: Number(data.levelNumber || 0),
          tierTitle: data.tierTitle || payload.fallbackTitle,
          amountNgn: Number(data.amountNgn || payload.fallbackAmount),
          originalAmountNgn: data.originalAmountNgn ? Number(data.originalAmountNgn) : undefined,
          referralDiscountNgn: data.referralDiscountNgn ? Number(data.referralDiscountNgn) : undefined,
          referredByHandle: data.referredByHandle || null,
        });
      }
    } catch {
      setBanner({
        type: "error",
        text: "Could not start Paystack payment right now.",
      });
    } finally {
      setPayingKey(null);
    }
  };

  const handleSaveStudyPace = async (nextPace: LearnerStudyPace) => {
    setSelectedPace(nextPace);
    setSavingPace(true);
    setBanner(null);
    try {
      const res = await updateStudyPaceWithFallback(effectiveUserId, nextPace);
      const data = res.data;
      if (res.ok) {
        setBanner({
          type: "success",
          text:
            data?.message ||
            (nextPace === "EXPRESS_TWO_DAY"
              ? "Express Study Pace active: subjects unlock every 2 days."
              : "Standard Pace active: subjects unlock every 5 days."),
        });
        await onRefresh();
      } else {
        setBanner({
          type: "error",
          text: data?.message || "Could not update study pace.",
        });
      }
    } catch {
      setBanner({
        type: "error",
        text: "Could not save your study pace right now.",
      });
    } finally {
      setSavingPace(false);
    }
  };

  const handleConfirmPreview = async () => {
    if (!pendingCheckout) return;
    setVerifyingPayment(true);
    setBanner(null);
    try {
      const res = await verifyTuitionWithFallback({
        userId: effectiveUserId,
        reference: pendingCheckout.reference,
        confirmPreview: true,
      });
      const data = res.data;
      if (!res.ok) {
        setBanner({
          type: "error",
          text: data?.message || "Payment check did not complete.",
        });
        return;
      }
      setPendingCheckout(null);
      setBanner({
        type: "success",
        text: data?.message || "School fee confirmed! Your classroom is now open.",
      });
      await onRefresh();
    } catch {
      setBanner({ type: "error", text: "Could not confirm payment right now." });
    } finally {
      setVerifyingPayment(false);
    }
  };

  const displayTiers =
    tiers.length > 0 ? tiers : buildDefaultTiersFromCert(certification);

  const currentEffectivePace = certification?.studyPace || "STANDARD_FOUR_MONTH";

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#212E61] tracking-tight">
            School Fees, Full Tuition &amp; Paystack Checkout
          </h2>
          <p className="text-xs sm:text-sm text-[#667085] mt-0.5 tabular-nums">
            Pay full 4-level tuition ({formatNaira(FULL_PROGRAM_TUITION_NGN)}) or one level at a time, and choose your Express (2 days/subject) or Standard (5 days/subject) study pace.
          </p>
        </div>
        {classroomTarget.hasAnyPaidClass && classroomTarget.classroomTier && (
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenClassroom(classroomTarget.classroomTier!.tierId)}
            className="h-10 px-4 rounded-xl text-xs font-bold"
          >
            Enter Level {classroomTarget.classroomTier.tierNumber} Classroom
          </Button>
        )}
      </div>

      {banner && (
        <div
          className={cn(
            "p-4 rounded-xl border text-xs sm:text-sm font-semibold",
            banner.type === "success"
              ? "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          {banner.text}
        </div>
      )}

      {/* Pending Penalty Fee Clearance Alert */}
      {pendingPenaltyNgn > 0 && (
        <div
          role="alert"
          className="bg-[#FEF2F2] border border-[#FECACA] rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4"
        >
          <div className="space-y-1 max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-[#991B1B]">
              Pending Penalty Fee Clearance
            </p>
            <h3 className="text-base sm:text-lg font-extrabold text-[#7F1D1D]">
              Pay {formatNaira(pendingPenaltyNgn)} Penalty Fee to Continue
            </h3>
            <p className="text-xs sm:text-sm text-[#7F1D1D]/90 leading-relaxed">
              {certification?.penaltyReason ||
                "Paying this fee clears your exam retake wait or resets your 2-day Express study timer."}
            </p>
          </div>
          <div className="shrink-0">
            <Button
              type="button"
              variant="gold"
              disabled={payingKey === "PENALTY"}
              onClick={() =>
                startPaystackRequest({
                  key: "PENALTY",
                  tierId: "PENALTY",
                  paymentType: "PENALTY",
                  fallbackTitle: "Academy Penalty Fee Clearance",
                  fallbackAmount: pendingPenaltyNgn,
                })
              }
              className="h-11 px-5 rounded-xl text-xs font-bold whitespace-nowrap"
            >
              {payingKey === "PENALTY"
                ? "Starting Paystack..."
                : `Pay Penalty (${formatNaira(pendingPenaltyNgn)})`}
            </Button>
          </div>
        </div>
      )}

      {/* Full Tuition Fee (₦240,000) + Express 2-Day Study Pace Card */}
      <div className="bg-[#212E61] text-white rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-[#CEA663]">
              Full 4-Level Tuition Bundle &amp; Express Pace
            </p>
            <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight tabular-nums">
              Full Program Fee: {formatNaira(FULL_PROGRAM_TUITION_NGN)}
              {fullSummary.alreadyPaidNgn > 0 && !fullSummary.allLevelsPaid && (
                <span className="text-sm font-semibold text-[#CEA663] ml-2">
                  ({formatNaira(fullSummary.remainingBalanceNgn)} remaining)
                </span>
              )}
            </h3>
            <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
              Covers tuition for all 4 levels (PCA, HCA, SCA I, and SCA II). Choose the{" "}
              <strong className="text-white">Express Study Pace (2 days per subject)</strong>{" "}
              to finish in ~5 weeks, or the Standard 3–4 month schedule (5 days per subject).
            </p>
          </div>

          <div className="shrink-0 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            {fullSummary.allLevelsPaid ? (
              <span className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[#065F46] border border-[#10B981]/40 text-xs font-bold text-white whitespace-nowrap">
                <CheckCircle2 size={15} /> Full Tuition Paid ({formatNaira(FULL_PROGRAM_TUITION_NGN)})
              </span>
            ) : (
              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  type="button"
                  variant="gold"
                  disabled={payingKey === "FULL_PROGRAM"}
                  onClick={() =>
                    startPaystackRequest({
                      key: "FULL_PROGRAM",
                      tierId: "FULL_PROGRAM",
                      paymentType: "FULL_PROGRAM",
                      studyPace: selectedPace,
                      fallbackTitle:
                        selectedPace === "EXPRESS_TWO_DAY"
                          ? "Full Tuition (Express 2-Day Pace)"
                          : "Full 4-Level School Tuition",
                      fallbackAmount: fullSummary.remainingBalanceNgn,
                    })
                  }
                  className="h-11 px-5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap"
                >
                  {payingKey === "FULL_PROGRAM"
                    ? "Starting Paystack..."
                    : `Pay Online (${formatNaira(fullSummary.remainingBalanceNgn)})`}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    handleOpenManualBankTransfer({
                      tierId: "FULL_PROGRAM",
                      paymentType: "FULL_PROGRAM",
                      fallbackTitle: "Full 4-Level School Tuition",
                      fallbackAmount: fullSummary.remainingBalanceNgn,
                    })
                  }
                  className="h-11 px-4 rounded-xl text-xs font-bold text-white border-white/40 hover:bg-white/10 flex items-center gap-1.5"
                >
                  <Building2 size={14} />
                  <span>Bank Transfer (UBA)</span>
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Study Pace Choice: Express (2 Days/Subject) vs Standard (5 Days/Subject) */}
        <div className="pt-4 border-t border-white/15 grid grid-cols-1 md:grid-cols-2 gap-3">
          {(
            [
              {
                id: "EXPRESS_TWO_DAY" as const,
                title: "Express Study Pace · 2 Days per Subject",
                detail:
                  "Fast-track (~5 weeks total). Subjects unlock every 2 days. If an opened subject goes unfinished past 2 days + 24h grace, a ₦3,000 extension fee resets the timer.",
              },
              {
                id: "STANDARD_FOUR_MONTH" as const,
                title: "Standard Study Pace · 5 Days per Subject",
                detail:
                  "Full 3–4 month schedule (16 weeks). Subjects unlock every 5 days with no weekly time-window penalty fee.",
              },
            ] as const
          ).map((opt) => {
            const active = selectedPace === opt.id;
            const savedActive = currentEffectivePace === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={savingPace}
                onClick={() => handleSaveStudyPace(opt.id)}
                className={cn(
                  "text-left p-4 rounded-xl border transition-colors cursor-pointer space-y-1",
                  active
                    ? "bg-white text-[#212E61] border-[#CEA663]"
                    : "bg-white/10 text-white border-white/20 hover:bg-white/15"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-bold">{opt.title}</span>
                  {savedActive && (
                    <span
                      className={cn(
                        "text-[11px] font-bold px-2 py-0.5 rounded-md",
                        active
                          ? "bg-[#ECFDF5] text-[#065F46]"
                          : "bg-white/20 text-[#CEA663]"
                      )}
                    >
                      Active
                    </span>
                  )}
                </div>
                <p
                  className={cn(
                    "text-xs leading-relaxed",
                    active ? "text-[#475569]" : "text-white/80"
                  )}
                >
                  {opt.detail}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Individual Level-by-Level Payment Breakdown */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl divide-y divide-[#E6EAF0]">
        <div className="px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 bg-[#FAFBFD] rounded-t-2xl">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[#212E61]">
              Or Pay One Level at a Time
            </h3>
            <p className="text-xs text-[#667085]">
              Pay per level as you advance. Current pace:{" "}
              <strong className="text-[#212E61]">
                {formatPaceLabel(examSettings.pacingMode, examSettings.daysPerSubject)}
              </strong>
            </p>
          </div>
          <span className="text-xs font-bold text-[#212E61] tabular-nums">
            Total across 4 levels: {formatNaira(FULL_PROGRAM_TUITION_NGN)}
          </span>
        </div>

        {displayTiers.map((tier) => {
          const canPayNow =
            !tier.tuitionPaid && tier.prerequisiteMet && tier.state === "PAYWALL";
          return (
            <div
              key={tier.tierId}
              className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#86602B] tabular-nums">
                  <span>
                    Level {tier.tierNumber} · {tier.shortName}
                  </span>
                  <span aria-hidden="true">&middot;</span>
                  <span>{COURSE_PROGRAM_SUMMARY.weeksByTier[tier.tierId]}</span>
                  <span aria-hidden="true">&middot;</span>
                  <span>Pass Mark {tier.passMarkPct}%</span>
                </div>
                <h3 className="text-base sm:text-lg font-bold text-[#212E61]">
                  {tier.title}
                </h3>
                <p className="text-xs sm:text-sm text-[#667085]">
                  {tier.coreOperationalScope}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 shrink-0">
                <div className="md:text-right tabular-nums">
                  <p className="text-xl font-extrabold text-[#212E61]">
                    {formatNaira(tier.tuitionRequiredNgn)}
                  </p>
                  <p className="text-xs font-semibold text-[#667085]">
                    {tier.tuitionPaid
                      ? "Paid & Unlocked"
                      : tier.prerequisiteMet
                      ? "Ready for Payment"
                      : `Pass Level ${tier.tierNumber - 1} First`}
                  </p>
                </div>

                {tier.tuitionPaid && tier.prerequisiteMet ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onOpenClassroom(tier.tierId)}
                    className="h-10 px-4 rounded-xl text-xs font-bold text-[#065F46] border-[#A7F3D0]"
                  >
                    Enter Level {tier.tierNumber} Classroom
                  </Button>
                ) : tier.tuitionPaid ? (
                  <span className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-bold text-[#065F46]">
                    <CheckCircle2 size={14} />
                    Fee Paid · Finish L{tier.tierNumber - 1}
                  </span>
                ) : canPayNow ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="gold"
                      disabled={payingKey === tier.tierId}
                      onClick={() =>
                        startPaystackRequest({
                          key: tier.tierId,
                          tierId: tier.tierId,
                          paymentType: "LEVEL",
                          studyPace: selectedPace,
                          fallbackTitle: tier.title,
                          fallbackAmount: tier.tuitionRequiredNgn || tier.publicTuitionNgn,
                        })
                      }
                      className="h-10 px-4 rounded-xl text-xs font-bold"
                    >
                      {payingKey === tier.tierId
                        ? "Starting Paystack..."
                        : `Pay Online (${formatNaira(tier.tuitionRequiredNgn)})`}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        handleOpenManualBankTransfer({
                          tierId: tier.tierId,
                          paymentType: "LEVEL",
                          fallbackTitle: tier.title,
                          fallbackAmount: tier.tuitionRequiredNgn || tier.publicTuitionNgn,
                        })
                      }
                      className="h-10 px-3.5 rounded-xl text-xs font-bold border-[#CBD5E1] text-[#212E61] hover:bg-[#F8FAFC] flex items-center gap-1.5"
                    >
                      <Building2 size={13} />
                      <span>Bank Transfer</span>
                    </Button>
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs font-bold text-[#667085]">
                    <Lock size={14} />
                    Locked
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Clear Penalty Fee Rules Card */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm sm:text-base font-bold text-[#212E61]">
            VACS Penalty Fee Policy &amp; Rules
          </h3>
          <span className="text-xs font-bold text-[#065F46] tabular-nums">
            {pendingPenaltyNgn > 0
              ? `Pending Balance: ${formatNaira(pendingPenaltyNgn)}`
              : "Account Clear (₦0 Penalty Owed)"}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-[#475569]">
          <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-1">
            <p className="font-bold text-[#212E61] tabular-nums">
              1. Exam Retake Penalty ({formatNaira(EXAM_RETAKE_PENALTY_NGN)})
            </p>
            <p className="leading-relaxed">
              Applies if you score below the pass mark (80% for Levels 1–3, 85% for Level 4). Paying this fee via Paystack clears your 24-hour wait and opens your next exam try.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-1">
            <p className="font-bold text-[#212E61] tabular-nums">
              2. Express 2-Day Window Penalty ({formatNaira(EXPRESS_MISSED_WINDOW_PENALTY_NGN)})
            </p>
            <p className="leading-relaxed">
              Applies only to learners on the Express 2-Day Pace if an opened subject stays unfinished past 2 days + 24h grace. Paying resets your 2-day Express timer.
            </p>
          </div>
        </div>
      </div>

      {/* Paystack Checkout Modal */}
      {pendingCheckout && (
        <div className="fixed inset-0 z-50 bg-[#212E61]/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E6EAF0] max-w-md w-full p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                  Paystack School Fee Checkout
                </p>
                <h3 className="text-lg font-bold text-[#212E61] mt-0.5">
                  {pendingCheckout.tierTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingCheckout(null)}
                className="w-9 h-9 rounded-lg border border-[#E6EAF0] flex items-center justify-center text-[#667085] hover:text-[#212E61] cursor-pointer"
                aria-label="Close payment modal"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-1.5 tabular-nums">
              <div className="flex justify-between text-xs text-[#667085]">
                <span>Payment Reference</span>
                <span className="font-mono font-semibold text-[#212E61]">
                  {pendingCheckout.reference}
                </span>
              </div>
              {Number(pendingCheckout.referralDiscountNgn || 0) > 0 && (
                <>
                  <div className="flex justify-between text-xs text-[#667085]">
                    <span>Original Tuition</span>
                    <span>{formatNaira(Number(pendingCheckout.originalAmountNgn || pendingCheckout.amountNgn))}</span>
                  </div>
                  <div className="flex justify-between text-xs font-semibold text-[#065F46]">
                    <span>
                      5% Referral Discount
                      {pendingCheckout.referredByHandle ? ` (@${pendingCheckout.referredByHandle})` : ""}
                    </span>
                    <span>-{formatNaira(Number(pendingCheckout.referralDiscountNgn || 0))}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between text-sm font-bold text-[#212E61] pt-1 border-t border-[#E6EAF0]">
                <span>Total Amount</span>
                <span>{formatNaira(pendingCheckout.amountNgn)}</span>
              </div>
            </div>

            <div className="flex gap-3">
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
                onClick={handleConfirmPreview}
                className="flex-1 h-11 rounded-xl text-xs font-bold"
              >
                {verifyingPayment ? "Confirming..." : "Confirm Payment"}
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

      {/* Manual Bank Payment Modal */}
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
              payerName={user?.fullName || ""}
              payerPhone={user?.phone || ""}
              payerEmail={user?.email || ""}
              targetType="TUITION"
              targetId={manualBankCheckout.tierId}
              payerId={effectiveUserId}
              onProofSubmitted={async () => {
                setManualBankCheckout(null);
                setBanner({
                  type: "success",
                  text: "Proof of payment received! Our accounts desk will verify your payment and unlock your curriculum shortly.",
                });
                await onRefresh();
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function StudentCertificatesView({
  earnedCertificates,
  tiers,
  classroomTarget,
  onOpenClassroom,
}: {
  earnedCertificates: MintedAcademyCertificate[];
  tiers: TierSummaryStatus[];
  classroomTarget: ClassroomTargetResolution;
  onOpenClassroom: () => void;
}) {
  const [previewCert, setPreviewCert] =
    useState<CaregiverCertificateRecord | null>(null);

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#212E61] tracking-tight">
            My Official VACS Certificates
          </h2>
          <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
            Every certificate carries a unique verification code families and employers can check online.
          </p>
        </div>

        <Link
          to="/verify-certificate"
          className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl border border-[#E6EAF0] bg-white hover:bg-[#F7F8FA] text-xs font-bold text-[#212E61]"
        >
          <span>Public Verification Page</span>
          <ExternalLink size={14} />
        </Link>
      </div>

      {earnedCertificates.length === 0 ? (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-8 sm:p-10 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#EEF6F6] text-[#212E61] flex items-center justify-center mx-auto">
            <Award size={28} />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-lg font-bold text-[#212E61]">
              No Certificates Earned Yet
            </h3>
            <p className="text-xs sm:text-sm text-[#667085] leading-relaxed">
              Finish all weekly lessons in Level 1 (Personal Care Assistant) and pass the timed exam to earn your first official VACS certificate.
            </p>
          </div>
          <Button
            type="button"
            onClick={onOpenClassroom}
            className="h-11 px-6 rounded-xl text-xs font-bold"
          >
            {classroomTarget.primaryLabel}
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {earnedCertificates.map((cert) => (
            <div
              key={cert.certId}
              className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-[#86602B] tabular-nums">
                    Level {cert.levelNumber} &middot; {cert.tierCode.replace("_", " ")}
                  </p>
                  <h3 className="text-lg font-bold text-[#212E61] mt-0.5">
                    {cert.title}
                  </h3>
                  <p className="text-xs text-[#667085] mt-1">
                    Awarded to <strong className="text-[#263044]">{cert.learnerName}</strong>
                  </p>
                </div>
                <span className="text-xs font-mono font-bold text-[#065F46] bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-1 rounded-lg">
                  {cert.scorePct}%
                </span>
              </div>

              <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs space-y-1 tabular-nums">
                <div className="flex justify-between gap-2">
                  <span className="text-[#667085]">Certificate ID</span>
                  <span className="font-mono font-bold text-[#212E61]">{cert.certId}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#667085]">Issued (WAT)</span>
                  <span className="font-semibold text-[#263044]">{cert.issuedAtWat}</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  onClick={() => setPreviewCert(mapMintedAcademyCertToRecord(cert))}
                  className="h-10 px-4 rounded-xl text-xs font-bold flex-1"
                >
                  View &amp; Print Certificate
                </Button>
                <Link
                  to={`/verify-certificate?certId=${encodeURIComponent(cert.certId)}`}
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] hover:bg-white text-xs font-bold text-[#212E61]"
                >
                  Verify
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Certificate Progress Checklist */}
      {tiers.length > 0 && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#212E61]">
            All 4 School Certificates
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {tiers.map((t) => (
              <div
                key={t.tierId}
                className={cn(
                  "p-3.5 rounded-xl border text-xs space-y-1",
                  t.passed
                    ? "bg-[#ECFDF5]/60 border-[#A7F3D0] text-[#065F46]"
                    : "bg-[#F7F8FA] border-[#E6EAF0] text-[#667085]"
                )}
              >
                <p className="font-bold text-[#212E61]">
                  Level {t.tierNumber} · {t.shortName}
                </p>
                <p className="font-semibold">
                  {t.passed ? "Certificate Issued" : "Not Earned Yet"}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {previewCert && (
        <div className="fixed inset-0 z-50 bg-[#212E61]/70 backdrop-blur-xs overflow-y-auto p-2.5 sm:p-6 flex items-start sm:items-center justify-center">
          <div className="max-w-5xl w-full my-2 sm:my-4">
            <RichVacsCertificate
              certificate={previewCert}
              onClose={() => setPreviewCert(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function StudentProfileSecurityView({
  user,
  effectiveUserId,
  certification,
}: {
  user: any;
  effectiveUserId: string;
  certification: UserCertificationRecord | null;
}) {
  return (
    <div className="space-y-6 font-sans">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-[#212E61] tracking-tight">
          Student Profile &amp; Account Security
        </h2>
        <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
          Check the name printed on your certificates and manage your two-step sign-in security.
        </p>
      </div>

      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#EEF6F6] text-[#212E61] flex items-center justify-center shrink-0">
            <ShieldCheck size={22} />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#212E61]">Student Registration Record</h3>
            <p className="text-xs text-[#667085]">
              Your legal full name below appears on every earned VACS certificate.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2 text-xs sm:text-sm">
          <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
            <p className="text-xs font-semibold text-[#667085]">Certificate Full Name</p>
            <p className="font-bold text-[#212E61] mt-1">
              {user?.fullName || user?.full_name || "Academy Student"}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
            <p className="text-xs font-semibold text-[#667085]">Email Address</p>
            <p className="font-bold text-[#212E61] mt-1 break-all">
              {user?.email || "Not set"}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
            <p className="text-xs font-semibold text-[#667085]">Phone Number</p>
            <p className="font-bold text-[#212E61] mt-1">
              {user?.phone || "Not added"}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
            <p className="text-xs font-semibold text-[#667085]">Student ID</p>
            <p className="font-mono font-bold text-[#212E61] mt-1 truncate">
              {effectiveUserId}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
            <p className="text-xs font-semibold text-[#667085]">Highest Level Certified</p>
            <p className="font-bold text-[#212E61] mt-1">
              {certification?.highestCertifiedLevel
                ? `Level ${certification.highestCertifiedLevel}`
                : "Level 1 in Progress"}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
            <p className="text-xs font-semibold text-[#667085]">Program Type</p>
            <p className="font-bold text-[#212E61] mt-1">
              Public E-Academy Student (3–4 Months)
            </p>
          </div>
        </div>
      </div>

      <SecuritySettings currentUserProfile={user} />
    </div>
  );
}
