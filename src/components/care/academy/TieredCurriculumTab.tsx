import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  UserCheck,
  Users,
} from "lucide-react";
import { Button } from "../../ui/Button";
import { cn } from "../../../lib/utils";
import {
  ACADEMY_TIERS,
  formatCooldownRemaining,
  type AcademyTierId,
  type TieredAcademyCourse,
  type UserCertificationRecord,
} from "../../../lib/academyTieredCurriculum";

interface TierStatusResponse {
  tierId: AcademyTierId;
  tierNumber: 1 | 2 | 3 | 4;
  title: string;
  targetRankLabel: string;
  coreOperationalScope: string;
  passMarkPct: number;
  assessmentFocus: string;
  minVerifiedShifts: number;
  requiresPromotionApproval: boolean;
  requiresRnSignOff: boolean;
  badgeCode: string;
  badgeLabel: string;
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
  scenarioLevel: string;
  questionText: string;
  options: { optionKey: "A" | "B" | "C" | "D"; text: string }[];
}

interface ExamResultBreakdown {
  questionId: string;
  selectedKey: string;
  correctOptionKey: string;
  isCorrect: boolean;
  rationale: string;
}

interface CertificationQueueItem {
  certification: UserCertificationRecord;
  tierStatuses: {
    tierId: AcademyTierId;
    title: string;
    unlocked: boolean;
    passed: boolean;
    inCooldown: boolean;
    cooldownRemainingMs: number;
    blockers: string[];
  }[];
}

interface TieredCurriculumTabProps {
  effectiveUserId: string;
  user?: any;
  examSettings?: {
    examOpen: boolean;
    durationMinutes: number;
    windowNote: string;
  };
  canBypassExamGate?: boolean;
}

const RANK_LABELS: Record<string, string> = {
  NCA: "New Care Assistant (NCA)",
  PCA: "Personal Care Assistant (PCA)",
  HCA_I: "Home Care Assistant I (HCA I)",
  HCA_II: "Home Care Assistant II (HCA II)",
  SCA_I: "Senior Care Assistant I (SCA I)",
  SCA_II: "Senior Care Assistant II (SCA II)",
};

export default function TieredCurriculumTab({
  effectiveUserId,
  user,
  examSettings,
  canBypassExamGate = false,
}: TieredCurriculumTabProps) {
  const userRoleUpper = String(user?.role || "").toUpperCase();
  const isSuperAdmin =
    user?.isSuper === true ||
    String(user?.email || "").toLowerCase().trim() === "princewill.iwuoha@gmail.com";
  const isReviewer = userRoleUpper === "RN" || isSuperAdmin;
  const reviewerRoleHeader = isSuperAdmin
    ? "SUPERADMIN"
    : userRoleUpper === "RN"
    ? "RN"
    : "";

  const [inspectedUserId, setInspectedUserId] = useState<string>(
    isReviewer ? "caregiver-b-chinedu" : effectiveUserId
  );
  const activeTargetUserId = isReviewer ? inspectedUserId : effectiveUserId;

  const [loading, setLoading] = useState(true);
  const [certification, setCertification] = useState<UserCertificationRecord | null>(null);
  const [tiers, setTiers] = useState<TierStatusResponse[]>([]);
  const [courses, setCourses] = useState<TieredAcademyCourse[]>([]);
  const [questionsByTier, setQuestionsByTier] = useState<Record<string, SanitizedQuestion[]>>({});
  const [selectedTierId, setSelectedTierId] = useState<AcademyTierId>("TIER_1");
  const [selectedCourseId, setSelectedCourseId] = useState<string>("");

  const [examStarted, setExamStarted] = useState(false);
  const [examAnswers, setExamAnswers] = useState<Record<string, "A" | "B" | "C" | "D">>({});
  const [submittingExam, setSubmittingExam] = useState(false);
  const [examOutcome, setExamOutcome] = useState<{
    passed: boolean;
    scorePct: number;
    passMarkPct: number;
    message: string;
    cooldownUntilIso: string | null;
    breakdown: ExamResultBreakdown[];
  } | null>(null);

  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [markingModuleId, setMarkingModuleId] = useState<string | null>(null);
  const [queueRecords, setQueueRecords] = useState<CertificationQueueItem[]>([]);
  const [busyActionUserId, setBusyActionUserId] = useState<string | null>(null);
  const [shiftDrafts, setShiftDrafts] = useState<Record<string, number>>({});
  const [infractionDrafts, setInfractionDrafts] = useState<Record<string, number>>({});
  const [nowTick, setNowTick] = useState(() => Date.now());
  const examDurationSecs = Math.max(5, Number(examSettings?.durationMinutes || 30)) * 60;
  const [examSecondsLeft, setExamSecondsLeft] = useState<number>(examDurationSecs);
  const examOpenForLearner = examSettings ? examSettings.examOpen || canBypassExamGate : true;

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!examStarted) {
      setExamSecondsLeft(examDurationSecs);
    }
  }, [examDurationSecs, examStarted]);

  useEffect(() => {
    if (!isReviewer) {
      setInspectedUserId(effectiveUserId);
    }
  }, [effectiveUserId, isReviewer]);

  const loadCurriculum = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (!isReviewer) {
        if (user?.fullName) qs.set("name", String(user.fullName));
        if (user?.rank || user?.requestedRank || user?.tier) {
          qs.set("rank", String(user.rank || user.requestedRank || user.tier));
        }
      }
      const resp = await fetch(
        `/api/academy/curriculum/${encodeURIComponent(activeTargetUserId)}?${qs.toString()}`,
        { cache: "no-store" }
      );
      if (resp.ok) {
        const data = await resp.json();
        setCertification(data.certification || null);
        setTiers(data.tiers || []);
        setCourses(data.courses || []);
        setQuestionsByTier(data.questionsByTier || {});
      }
    } catch {
      setBanner({
        type: "error",
        text: "Could not load Academy curriculum state right now.",
      });
    } finally {
      setLoading(false);
    }
  }, [activeTargetUserId, isReviewer, user?.fullName, user?.rank, user?.requestedRank, user?.tier]);

  const loadQueue = useCallback(async () => {
    if (!isReviewer) return;
    try {
      const resp = await fetch("/api/academy/certifications", { cache: "no-store" });
      if (resp.ok) {
        const data = await resp.json();
        const recs: CertificationQueueItem[] = data.records || [];
        setQueueRecords(recs);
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
    loadCurriculum();
    loadQueue();
  }, [loadCurriculum, loadQueue]);

  const selectedTierStatus = useMemo(
    () => tiers.find((t) => t.tierId === selectedTierId) || tiers[0] || null,
    [tiers, selectedTierId]
  );

  const tierCourses = useMemo(
    () => courses.filter((c) => c.tierId === selectedTierId),
    [courses, selectedTierId]
  );

  useEffect(() => {
    if (tierCourses.length > 0 && !tierCourses.some((c) => c.id === selectedCourseId)) {
      setSelectedCourseId(tierCourses[0].id);
    }
  }, [tierCourses, selectedCourseId]);

  const selectedCourse = useMemo(
    () => tierCourses.find((c) => c.id === selectedCourseId) || tierCourses[0] || null,
    [tierCourses, selectedCourseId]
  );

  const tierQuestions = useMemo(
    () => questionsByTier[selectedTierId] || [],
    [questionsByTier, selectedTierId]
  );

  const completedModulesSet = useMemo(
    () => new Set(certification?.completedModuleIds || []),
    [certification?.completedModuleIds]
  );

  const liveCooldownRemainingMs = useMemo(() => {
    if (!selectedTierStatus?.cooldownUntilIso) return 0;
    const target = Date.parse(selectedTierStatus.cooldownUntilIso);
    return target > nowTick ? target - nowTick : 0;
  }, [selectedTierStatus?.cooldownUntilIso, nowTick]);

  const handleSelectTier = (tierId: AcademyTierId) => {
    setSelectedTierId(tierId);
    setExamStarted(false);
    setExamAnswers({});
    setExamOutcome(null);
    setBanner(null);
  };

  const handleMarkModuleComplete = async (courseId: string) => {
    setMarkingModuleId(courseId);
    setBanner(null);
    try {
      const resp = await fetch(
        `/api/academy/module-complete/${encodeURIComponent(activeTargetUserId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ courseId }),
        }
      );
      const data = await resp.json();
      if (!resp.ok) {
        setBanner({ type: "error", text: data?.message || "Module could not be marked complete." });
        return;
      }
      setBanner({ type: "success", text: "Lesson marked complete." });
      await loadCurriculum();
    } catch {
      setBanner({ type: "error", text: "Network error saving lesson progress." });
    } finally {
      setMarkingModuleId(null);
    }
  };

  const handleSubmitTierExam = useCallback(async (timedOut = false) => {
    if (!selectedTierStatus) return;
    if (!timedOut && tierQuestions.some((q) => !examAnswers[q.id])) {
      setBanner({
        type: "error",
        text: "Answer all questions before submitting the exam.",
      });
      return;
    }
    setSubmittingExam(true);
    setBanner(null);
    try {
      const resp = await fetch(
        `/api/academy/tier-exam/submit/${encodeURIComponent(activeTargetUserId)}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(reviewerRoleHeader ? { "x-vacs-role": reviewerRoleHeader } : {}),
          },
          body: JSON.stringify({
            tierId: selectedTierId,
            answers: examAnswers,
            timedOut,
          }),
        }
      );
      const data = await resp.json();
      if (!resp.ok) {
        setBanner({
          type: "error",
          text: data?.message || "Exam submission could not be processed.",
        });
        await loadCurriculum();
        return;
      }
      setExamOutcome({
        passed: Boolean(data.passed),
        scorePct: Number(data.scorePct || 0),
        passMarkPct: Number(data.passMarkPct || selectedTierStatus.passMarkPct),
        message: timedOut ? `Time is up! Exam auto-submitted. ${data.message}` : data.message,
        cooldownUntilIso: data.cooldownUntilIso || null,
        breakdown: data.breakdown || [],
      });
      setExamStarted(false);
      await loadCurriculum();
      await loadQueue();
    } catch {
      setBanner({ type: "error", text: "Network error grading tier exam." });
    } finally {
      setSubmittingExam(false);
    }
  }, [activeTargetUserId, examAnswers, loadCurriculum, loadQueue, reviewerRoleHeader, selectedTierId, selectedTierStatus, tierQuestions]);

  useEffect(() => {
    if (!examStarted || submittingExam) return;
    if (examSecondsLeft <= 0) {
      handleSubmitTierExam(true);
      return;
    }
    const id = setInterval(() => {
      setExamSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [examStarted, examSecondsLeft, submittingExam, handleSubmitTierExam]);

  const handlePromotionAction = async (
    targetUserId: string,
    action: "UPDATE_METRICS" | "APPROVE_TIER_3" | "APPROVE_TIER_4" | "RN_SIGNOFF_TIER_4",
    extra?: { resetCooldownTierId?: AcademyTierId }
  ) => {
    if (!reviewerRoleHeader) {
      setBanner({
        type: "error",
        text: "Only RN Supervisor or Super Admin can approve promotions or adjust verified shift metrics.",
      });
      return;
    }
    setBusyActionUserId(targetUserId);
    setBanner(null);
    try {
      const resp = await fetch("/api/academy/certifications/promote", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-vacs-role": reviewerRoleHeader,
        },
        body: JSON.stringify({
          userId: targetUserId,
          action,
          reviewerRole: reviewerRoleHeader,
          reviewerName: user?.fullName || reviewerRoleHeader,
          verifiedShiftsCount: shiftDrafts[targetUserId],
          criticalInfractions: infractionDrafts[targetUserId],
          ...extra,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setBanner({ type: "error", text: data?.message || "Promotion action rejected." });
        return;
      }
      setBanner({ type: "success", text: data.message || "Certification record updated." });
      await loadQueue();
      await loadCurriculum();
    } catch {
      setBanner({ type: "error", text: "Network error processing promotion review." });
    } finally {
      setBusyActionUserId(null);
    }
  };

  if (loading && !certification) {
    return (
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-8 text-center text-sm font-medium text-[#667085]">
        Loading VACS 4-Tier Curriculum &amp; Rank Gates...
      </div>
    );
  }

  const currentRankCode = certification?.currentRank || "HCA_I";

  return (
    <div className="space-y-6">
      {/* Rank Gate Overview Header */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
              4-Tier Promotion Pipeline &amp; Non-Medical Scope Gate
            </p>
            <h3 className="text-xl font-bold text-[#212E61]">
              {certification?.caregiverName || user?.fullName || "Caregiver Profile"}
            </h3>
            <p className="text-xs text-[#667085] tabular-nums">
              Active Rank:{" "}
              <strong className="text-[#212E61]">
                {RANK_LABELS[currentRankCode] || currentRankCode}
              </strong>{" "}
              · Verified Shifts:{" "}
              <strong className="text-[#212E61]">
                {certification?.verifiedShiftsCount ?? 0}
              </strong>{" "}
              · Critical Infractions:{" "}
              <strong className="text-[#212E61]">
                {certification?.criticalInfractions ?? 0}
              </strong>{" "}
              · Passed Tiers:{" "}
              <strong className="text-[#212E61]">
                {certification?.passedTiers?.length || 0} / 4
              </strong>
            </p>
          </div>

          {isReviewer && queueRecords.length > 0 && (
            <div className="bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl p-3 space-y-1">
              <label
                htmlFor="academy-inspect-caregiver"
                className="block text-[11px] font-bold uppercase tracking-wider text-[#667085]"
              >
                Supervisor Caregiver Preview
              </label>
              <select
                id="academy-inspect-caregiver"
                value={activeTargetUserId}
                onChange={(e) => {
                  setInspectedUserId(e.target.value);
                  setExamStarted(false);
                  setExamOutcome(null);
                  setBanner(null);
                }}
                className="w-full sm:w-64 bg-white border border-[#E6EAF0] rounded-lg px-3 py-1.5 text-xs font-bold text-[#212E61]"
              >
                {queueRecords.map((item) => (
                  <option key={item.certification.userId} value={item.certification.userId}>
                    {item.certification.caregiverName || item.certification.userId} (
                    {item.certification.currentRank})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Non-Medical Scope Reminder */}
        <div className="p-3.5 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] text-xs text-[#263044] flex items-start gap-2.5">
          <ShieldCheck size={16} className="text-[#212E61] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>Non-Medical Boundary Rule:</strong> Caregivers observe, assist, and report. Never
            diagnose, prescribe, administer injections/unapproved medications, or adjust oxygen flow.
            Tier 1 and Tier 2 test when to stop and call the Supervising RN; Tier 3 and Tier 4 test
            how to stabilize the home environment and execute emergency dispatch while awaiting medical
            help.
          </p>
        </div>

        {/* 4-Tier Selector Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {tiers.map((tier) => {
            const isSelected = tier.tierId === selectedTierId;
            const tierCooldownMs = tier.cooldownUntilIso
              ? Math.max(0, Date.parse(tier.cooldownUntilIso) - nowTick)
              : 0;
            return (
              <button
                key={tier.tierId}
                type="button"
                onClick={() => handleSelectTier(tier.tierId)}
                className={cn(
                  "text-left p-4 rounded-xl border transition-colors cursor-pointer space-y-2",
                  isSelected
                    ? "bg-[#212E61] text-white border-[#212E61]"
                    : tier.unlocked
                    ? "bg-white text-[#263044] border-[#E6EAF0] hover:border-[#212E61]/50"
                    : "bg-[#F7F8FA] text-[#667085] border-[#E6EAF0] hover:border-[#212E61]/30"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "text-[11px] font-bold uppercase tracking-wider",
                      isSelected ? "text-[#CEA663]" : "text-[#86602B]"
                    )}
                  >
                    Tier {tier.tierNumber} · {tier.passMarkPct}% Pass
                  </span>
                  {tier.passed ? (
                    <CheckCircle2
                      size={16}
                      className={isSelected ? "text-[#A7F3D0]" : "text-[#059669]"}
                    />
                  ) : tier.unlocked ? (
                    <Unlock
                      size={15}
                      className={isSelected ? "text-[#CEA663]" : "text-[#212E61]"}
                    />
                  ) : (
                    <Lock size={15} className={isSelected ? "text-white/75" : "text-[#667085]"} />
                  )}
                </div>

                <div>
                  <h4 className="text-sm font-bold">{tier.title.replace(/^Tier \d:\s*/, "")}</h4>
                  <p
                    className={cn(
                      "text-xs mt-0.5",
                      isSelected ? "text-white/80" : "text-[#667085]"
                    )}
                  >
                    {tier.targetRankLabel}
                  </p>
                </div>

                <div
                  className={cn(
                    "pt-2 border-t text-[11px] font-semibold tabular-nums",
                    isSelected ? "border-white/15 text-white/90" : "border-[#E6EAF0] text-[#263044]"
                  )}
                >
                  {tier.passed
                    ? `Certified · ${tier.completedModuleCount}/${tier.totalModuleCount} lessons`
                    : tierCooldownMs > 0
                    ? `Retake locked · ${formatCooldownRemaining(tierCooldownMs)}`
                    : tier.unlocked
                    ? `Open · ${tier.completedModuleCount}/${tier.totalModuleCount} lessons`
                    : `Locked · ${tier.blockers[0] || "Requirements pending"}`}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {banner && (
        <div
          className={cn(
            "p-4 rounded-xl border text-xs font-semibold flex items-center gap-2.5",
            banner.type === "success"
              ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          {banner.type === "success" ? (
            <CheckCircle2 size={16} className="shrink-0" />
          ) : (
            <ShieldAlert size={16} className="shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Selected Tier Body */}
      {selectedTierStatus && (
        <div className="space-y-6">
          {/* Tier Banner & Unlock Gates */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                  {selectedTierStatus.targetRankLabel} · Pass Mark {selectedTierStatus.passMarkPct}%
                </p>
                <h3 className="text-lg font-bold text-[#212E61]">{selectedTierStatus.title}</h3>
                <p className="text-xs text-[#667085] mt-1">
                  Scope: {selectedTierStatus.coreOperationalScope}
                </p>
              </div>
              <div className="text-xs text-[#263044] font-semibold tabular-nums shrink-0">
                Status:{" "}
                <strong
                  className={
                    selectedTierStatus.passed
                      ? "text-[#059669]"
                      : selectedTierStatus.unlocked
                      ? "text-[#212E61]"
                      : "text-[#991B1B]"
                  }
                >
                  {selectedTierStatus.passed
                    ? "Certified"
                    : selectedTierStatus.unlocked
                    ? "Unlocked for Training & Exam"
                    : "Locked"}
                </strong>
              </div>
            </div>

            {!selectedTierStatus.unlocked && (
              <div className="p-4 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
                  <Lock size={14} />
                  <span>Unlock Requirements ({selectedTierStatus.title})</span>
                </div>
                <p className="text-xs">
                  Course quizzes and certification exam questions remain locked until all items below
                  are completed:
                </p>
                <ul className="list-disc pl-5 text-xs space-y-1 font-medium tabular-nums">
                  {selectedTierStatus.blockers.map((b, idx) => (
                    <li key={idx}>{b}</li>
                  ))}
                </ul>
              </div>
            )}

            {selectedTierStatus.tierId === "TIER_4" &&
              selectedTierStatus.passed &&
              !certification?.rnSignOffTier4 && (
                <div className="p-4 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] text-xs text-[#212E61] font-semibold flex items-center gap-2">
                  <UserCheck size={16} className="shrink-0" />
                  <span>
                    Tier 4 Mastery Exam passed. Final RN Supervisor sign-off is required before the
                    SCA II credential becomes active.
                  </span>
                </div>
              )}
          </div>

          {/* Courses + Lesson Reader */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <p className="text-xs font-bold uppercase tracking-wider text-[#667085]">
                  Mandatory Modules
                </p>
                <span className="text-xs font-bold text-[#212E61] tabular-nums">
                  {selectedTierStatus.completedModuleCount}/{selectedTierStatus.totalModuleCount} done
                </span>
              </div>

              {tierCourses.map((course) => {
                const done = completedModulesSet.has(course.id);
                const active = selectedCourse?.id === course.id;
                return (
                  <button
                    key={course.id}
                    type="button"
                    onClick={() => setSelectedCourseId(course.id)}
                    className={cn(
                      "w-full text-left p-4 rounded-xl border transition-colors cursor-pointer flex items-start gap-3",
                      active
                        ? "bg-[#212E61] text-white border-[#212E61]"
                        : "bg-white text-[#263044] border-[#E6EAF0] hover:border-[#212E61]/40"
                    )}
                  >
                    {!selectedTierStatus.unlocked ? (
                      <Lock
                        size={16}
                        className={active ? "text-white/80 mt-0.5 shrink-0" : "text-[#667085] mt-0.5 shrink-0"}
                      />
                    ) : done ? (
                      <CheckCircle2
                        size={16}
                        className={active ? "text-[#A7F3D0] mt-0.5 shrink-0" : "text-[#059669] mt-0.5 shrink-0"}
                      />
                    ) : (
                      <BookOpen
                        size={16}
                        className={active ? "text-[#CEA663] mt-0.5 shrink-0" : "text-[#667085] mt-0.5 shrink-0"}
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold leading-snug">{course.title}</p>
                      <p
                        className={cn(
                          "text-xs mt-1 tabular-nums",
                          active ? "text-white/75" : "text-[#667085]"
                        )}
                      >
                        {course.durationMins} min · {done ? "Completed" : selectedTierStatus.unlocked ? "Ready" : "Locked"}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-8 bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5">
              {selectedCourse ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#E6EAF0]">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                        {selectedCourse.requiredRankLabel} · Module {selectedCourse.orderIndex}
                      </p>
                      <h4 className="text-lg font-bold text-[#212E61] mt-0.5">
                        {selectedCourse.title}
                      </h4>
                    </div>
                    <span className="text-xs font-semibold text-[#667085] inline-flex items-center gap-1 tabular-nums">
                      <Clock size={14} /> {selectedCourse.durationMins} min
                    </span>
                  </div>

                  <p className="text-sm font-medium text-[#263044]">{selectedCourse.summary}</p>

                  {selectedTierStatus.unlocked ? (
                    <>
                      <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-sm text-[#263044] leading-relaxed">
                        {selectedCourse.content}
                      </div>

                      <div className="p-4 rounded-xl bg-[#FEF3C7]/60 border border-[#FDE68A] text-xs text-[#78350F] space-y-1">
                        <p className="font-bold uppercase tracking-wider">Strict Non-Medical Guardrail</p>
                        <p>{selectedCourse.nonMedicalGuardrail}</p>
                      </div>

                      <div className="space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#667085]">
                          Field Verification Checklist
                        </p>
                        <ul className="space-y-1.5 text-sm text-[#263044] list-disc pl-5">
                          {selectedCourse.keyChecklist.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="pt-3 border-t border-[#E6EAF0] flex items-center justify-between gap-3">
                        {completedModulesSet.has(selectedCourse.id) ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#059669]">
                            <CheckCircle2 size={16} /> Lesson Completed
                          </span>
                        ) : (
                          <Button
                            type="button"
                            disabled={markingModuleId === selectedCourse.id}
                            onClick={() => handleMarkModuleComplete(selectedCourse.id)}
                            className="h-10 px-5 rounded-xl text-xs font-bold bg-[#212E61] hover:bg-[#19234B] text-white"
                          >
                            {markingModuleId === selectedCourse.id
                              ? "Saving..."
                              : "Mark Lesson Complete"}
                          </Button>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="p-5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs text-[#667085] space-y-2">
                      <p className="font-bold text-[#212E61] flex items-center gap-1.5">
                        <Lock size={14} /> Full Lesson Content &amp; Assessment Locked
                      </p>
                      <p>
                        Non-medical boundary preview: {selectedCourse.nonMedicalGuardrail}
                      </p>
                      <p>
                        Complete prerequisite tier exams and required shift milestones to unlock full
                        study materials and exams for {selectedTierStatus.title}.
                      </p>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-sm text-[#667085]">Select a module to inspect details.</p>
              )}
            </div>
          </div>

          {/* Tier Exam Panel */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E6EAF0]">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                  Level Exam · {selectedTierStatus.passMarkPct}% Pass Mark · {Math.round(examDurationSecs / 60)} Min Timer
                </p>
                <h4 className="text-lg font-bold text-[#212E61]">
                  {selectedTierStatus.title} Exam
                </h4>
                <p className="text-xs text-[#667085] mt-0.5">
                  Focus: {selectedTierStatus.assessmentFocus}
                </p>
              </div>

              {examStarted ? (
                <div
                  className={cn(
                    "px-4 py-2 rounded-xl border text-xs font-mono font-bold tabular-nums flex items-center gap-2 shrink-0",
                    examSecondsLeft <= 120
                      ? "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
                      : "bg-[#EEF6F6] border-[#A3C7CF] text-[#212E61]"
                  )}
                >
                  <Clock size={15} />
                  <span>
                    Time Left: {String(Math.floor(examSecondsLeft / 60)).padStart(2, "0")}:
                    {String(examSecondsLeft % 60).padStart(2, "0")}
                  </span>
                </div>
              ) : (
                selectedTierStatus.unlocked &&
                examOpenForLearner &&
                liveCooldownRemainingMs === 0 && (
                  <Button
                    type="button"
                    onClick={() => {
                      setExamAnswers({});
                      setExamOutcome(null);
                      setExamSecondsLeft(examDurationSecs);
                      setExamStarted(true);
                    }}
                    className="h-11 px-6 rounded-xl text-xs font-bold bg-[#212E61] hover:bg-[#19234B] text-white shrink-0"
                  >
                    {selectedTierStatus.passed ? "Retake Exam" : "Start Timed Exam"}
                  </Button>
                )
              )}
            </div>

            {!selectedTierStatus.unlocked ? (
              <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs text-[#667085] flex items-center gap-2.5">
                <Lock size={16} className="shrink-0" />
                <span>
                  Exam questions stay locked until {selectedTierStatus.title} is unlocked.
                </span>
              </div>
            ) : !examOpenForLearner ? (
              <div className="p-4 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] text-xs font-semibold flex items-center gap-2.5">
                <Clock size={16} className="shrink-0" />
                <span>
                  Exam is closed right now for study prep.{" "}
                  {examSettings?.windowNote || "Read your lessons and wait for Super Admin to open the exam."}
                </span>
              </div>
            ) : liveCooldownRemainingMs > 0 ? (
              <div className="p-4 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <Clock size={16} className="shrink-0" />
                  Retake locked for 48 hours after a failed try. Review your lessons before trying again.
                </span>
                <span className="font-mono font-bold tabular-nums shrink-0">
                  Time left: {formatCooldownRemaining(liveCooldownRemainingMs)}
                </span>
              </div>
            ) : examStarted ? (
              <div className="space-y-6">
                {tierQuestions.map((q, idx) => (
                  <div key={q.id} className="space-y-2.5">
                    <p className="text-sm font-bold text-[#263044]">
                      {idx + 1}. {q.questionText}
                    </p>
                    <div className="grid gap-2">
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
                              "w-full text-left px-4 py-3 rounded-xl border text-xs sm:text-sm font-medium transition-colors cursor-pointer",
                              chosen
                                ? "bg-[#212E61] text-white border-[#212E61]"
                                : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0] hover:bg-white"
                            )}
                          >
                            <strong className="mr-2">{opt.optionKey}.</strong>
                            {opt.text}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}

                <div className="flex flex-wrap gap-3 pt-4 border-t border-[#E6EAF0]">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setExamStarted(false)}
                    className="h-10 px-5 rounded-xl text-xs font-bold"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    disabled={submittingExam}
                    onClick={() => handleSubmitTierExam(false)}
                    className="h-10 px-6 rounded-xl text-xs font-bold bg-[#212E61] hover:bg-[#19234B] text-white"
                  >
                    {submittingExam ? "Grading..." : "Submit Exam"}
                  </Button>
                </div>
              </div>
            ) : examOutcome ? (
              <div className="space-y-4">
                <div
                  className={cn(
                    "p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2",
                    examOutcome.passed
                      ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                      : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
                  )}
                >
                  <div>
                    <p className="text-sm font-bold">{examOutcome.message}</p>
                  </div>
                  <span className="text-xl font-mono font-bold tabular-nums shrink-0">
                    {examOutcome.scorePct}% / {examOutcome.passMarkPct}%
                  </span>
                </div>

                <div className="space-y-2.5">
                  {examOutcome.breakdown.map((item, idx) => (
                    <div
                      key={item.questionId}
                      className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs space-y-1"
                    >
                      <p className="font-bold text-[#212E61]">
                        Question {idx + 1}: Selected {item.selectedKey} ·{" "}
                        {item.isCorrect ? "Correct" : `Correct Answer: ${item.correctOptionKey}`}
                      </p>
                      <p className="text-[#667085]">{item.rationale}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#667085]">
                Complete all mandatory lessons in {selectedTierStatus.title}, then start the
                scenario exam ({tierQuestions.length} questions, {selectedTierStatus.passMarkPct}%
                minimum score required).
              </p>
            )}
          </div>
        </div>
      )}

      {/* RN Supervisor & Super Admin Promotion Queue */}
      {isReviewer && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E6EAF0]">
            <div className="flex items-center gap-2.5">
              <Users size={18} className="text-[#212E61]" />
              <div>
                <h4 className="text-base font-bold text-[#212E61]">
                  RN &amp; Super Admin Rank Promotion Desk
                </h4>
                <p className="text-xs text-[#667085]">
                  Verify completed shift thresholds, review infractions, grant Tier 3 (SCA I) / Tier
                  4 (SCA II) approvals, and execute Tier 4 RN Final Sign-Off.
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-[#667085] tabular-nums">
              {queueRecords.length} Caregiver Records
            </span>
          </div>

          <div className="space-y-3">
            {queueRecords.map(({ certification: rec }) => {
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

              return (
                <div
                  key={rec.userId}
                  className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-3"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#212E61]">
                        {rec.caregiverName || rec.userId} ·{" "}
                        {RANK_LABELS[rec.currentRank] || rec.currentRank}
                      </p>
                      <p className="text-xs text-[#667085] mt-0.5 tabular-nums">
                        Passed Tiers:{" "}
                        {rec.passedTiers.length > 0 ? rec.passedTiers.join(", ") : "None"} · Tier 3
                        Approval: {rec.tier3PromotionApproved ? "Granted" : "Pending"} · Tier 4
                        Approval: {rec.tier4PromotionApproved ? "Granted" : "Pending"} · RN Tier 4
                        Sign-Off: {rec.rnSignOffTier4 ? "Signed" : "Pending"}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="text-[11px] font-semibold text-[#263044] flex items-center gap-1.5">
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
                          className="w-16 px-2 py-1 rounded-lg bg-white border border-[#E6EAF0] text-xs font-bold tabular-nums"
                        />
                      </label>
                      <label className="text-[11px] font-semibold text-[#263044] flex items-center gap-1.5">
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
                          className="w-14 px-2 py-1 rounded-lg bg-white border border-[#E6EAF0] text-xs font-bold tabular-nums"
                        />
                      </label>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={busyActionUserId === rec.userId}
                        onClick={() => handlePromotionAction(rec.userId, "UPDATE_METRICS")}
                        className="h-8 px-3 rounded-lg text-xs font-bold"
                      >
                        Save Shifts
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E6EAF0]">
                    <Button
                      type="button"
                      disabled={!canApproveTier3 || busyActionUserId === rec.userId}
                      onClick={() => handlePromotionAction(rec.userId, "APPROVE_TIER_3")}
                      className="h-8 px-3.5 rounded-lg text-xs font-bold bg-[#212E61] text-white disabled:opacity-45"
                    >
                      {rec.tier3PromotionApproved
                        ? "Tier 3 (SCA I) Approved"
                        : "Approve Tier 3 (SCA I)"}
                    </Button>

                    <Button
                      type="button"
                      disabled={!canApproveTier4 || busyActionUserId === rec.userId}
                      onClick={() => handlePromotionAction(rec.userId, "APPROVE_TIER_4")}
                      className="h-8 px-3.5 rounded-lg text-xs font-bold bg-[#212E61] text-white disabled:opacity-45"
                    >
                      {rec.tier4PromotionApproved
                        ? "Tier 4 (SCA II) Approved"
                        : "Approve Tier 4 (SCA II)"}
                    </Button>

                    <Button
                      type="button"
                      disabled={!canSignOffTier4 || busyActionUserId === rec.userId}
                      onClick={() => handlePromotionAction(rec.userId, "RN_SIGNOFF_TIER_4")}
                      className="h-8 px-3.5 rounded-lg text-xs font-bold bg-[#059669] hover:bg-[#047857] text-white disabled:opacity-45"
                    >
                      <Award size={14} className="mr-1.5" />
                      {rec.rnSignOffTier4 ? "RN Tier 4 Sign-Off Complete" : "RN Tier 4 Final Sign-Off"}
                    </Button>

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
                          className="h-8 px-3 rounded-lg text-xs font-bold border-amber-300 text-amber-900"
                        >
                          Clear {t.tierId} Cooldown
                        </Button>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
