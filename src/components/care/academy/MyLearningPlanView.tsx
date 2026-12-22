import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  GraduationCap,
  History,
  Lock,
  RefreshCw,
  ShieldCheck,
  Unlock,
  X,
} from "lucide-react";
import { Button } from "../../ui/Button";
import { cn } from "../../../lib/utils";
import {
  TIERED_ACADEMY_COURSES,
  TIERED_ACADEMY_QUESTIONS,
  type AcademyTierId,
  type AcademyUserType,
} from "../../../lib/academyTieredCurriculum";
import {
  PACE_DESCRIPTIONS,
  PACE_LABELS,
  TRAINING_STATUS_LABELS,
  calculateLessonUnlockForLearner,
  formatDateTimeWat,
  formatShortDate,
  getPrimaryJoiningDate,
  getTargetCompletionDate,
  getTrainingStartDate,
  type IndividualClassAssignment,
  type IndividualLearningPace,
  type IndividualScheduledExam,
} from "../../../lib/academyIndividualPlan";
import {
  fetchIndividualPlanWithFallback,
  requestPaceReviewWithFallback,
  submitIndividualExamWithFallback,
  updateIndividualClassWithFallback,
  type IndividualLearnerPlanBundle,
} from "../../../lib/academyClientStore";

interface MyLearningPlanViewProps {
  userId: string;
  user?: any;
  learnerType?: AcademyUserType;
  basePath?: string;
  onOpenClassroom?: (tierId?: AcademyTierId) => void;
}

const STATUS_BADGE_MAP: Record<string, string> = {
  NOT_YET_STARTED: "bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]",
  CURRENTLY_TRAINING: "bg-[#EEF6F6] text-[#0F4C5C] border-[#A3C7CF]",
  COMPLETED: "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]",
  OVERDUE: "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]",
  AWAITING_EXAMINATION: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
};

const ELIGIBILITY_LABELS: Record<string, string> = {
  IN_PROGRESS: "Training in progress",
  AWAITING_PRACTICAL_SHIFTS: "Waiting for practical shift sign-off",
  AWAITING_RN_CLEARANCE: "Waiting for nurse approval",
  ELIGIBLE: "Ready for certificate",
  CERTIFIED: "Certificate earned",
};

const CLEARANCE_LABELS: Record<string, string> = {
  NOT_SUBMITTED: "Not submitted yet",
  PENDING_RN_OR_ADMIN: "Waiting for nurse or admin check",
  CLEARED: "Approved for care visits",
  HOLD: "On hold — check with Academy",
};

const FORMAT_LABELS: Record<string, string> = {
  RECORDED: "Recorded Lesson",
  LIVE: "Live Class",
  INSTRUCTOR_LED: "Teacher-Led Class",
};

const EXAM_TYPE_LABELS: Record<string, string> = {
  THEORY_EXAM: "Written Exam",
  PRACTICAL_CHECK: "Practical Skills Check",
  ORAL_SBAR: "Nurse Call Check",
  FINAL_CERTIFICATION: "Final Level Exam",
};

const PACE_OPTIONS: IndividualLearningPace[] = [
  "STANDARD",
  "FAST_TRACK",
  "UNLIMITED",
  "EXTENDED",
  "CUSTOM",
];

export default function MyLearningPlanView({
  userId,
  user,
  learnerType = "PUBLIC",
  basePath = "/portal/student",
  onOpenClassroom,
}: MyLearningPlanViewProps) {
  const navigate = useNavigate();
  const [bundle, setBundle] = useState<IndividualLearnerPlanBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // Pace review request modal
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [requestedPace, setRequestedPace] = useState<IndividualLearningPace>("EXTENDED");
  const [reviewReason, setReviewReason] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  // Live class booking modal
  const [bookingClass, setBookingClass] = useState<IndividualClassAssignment | null>(null);
  const [bookingSlot, setBookingSlot] = useState("");
  const [bookingNotes, setBookingNotes] = useState("");
  const [savingClassId, setSavingClassId] = useState<string | null>(null);

  // Examination runner modal
  const [activeExam, setActiveExam] = useState<IndividualScheduledExam | null>(null);
  const [examAnswers, setExamAnswers] = useState<Record<string, string>>({});
  const [submissionNote, setSubmissionNote] = useState("");
  const [examSecondsLeft, setExamSecondsLeft] = useState(0);
  const [submittingExam, setSubmittingExam] = useState(false);

  const learnerName = String(
    user?.fullName || user?.full_name || user?.displayName || "Academy Learner"
  ).trim();

  const loadPlan = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetchIndividualPlanWithFallback(userId, {
        fullName: learnerName,
        email: user?.email || null,
        learnerType,
        rank: user?.rank || "NCA",
      });
      if (res.ok && res.data) {
        setBundle(res.data);
      } else {
        setErrorMessage(res.errorMessage || "Could not load your learning plan.");
      }
    } finally {
      setLoading(false);
    }
  }, [userId, learnerName, user?.email, user?.rank, learnerType]);

  useEffect(() => {
    loadPlan();
  }, [loadPlan]);

  // Countdown timer for active scheduled exam
  useEffect(() => {
    if (!activeExam || submittingExam) return;
    if (examSecondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setExamSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeExam, examSecondsLeft, submittingExam]);

  const handleRequestPaceReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewReason.trim()) return;
    setSubmittingReview(true);
    setBanner(null);
    try {
      const res = await requestPaceReviewWithFallback(userId, {
        requestedPace,
        reason: reviewReason.trim(),
        learnerName,
      });
      if (res.ok) {
        setBanner({
          type: "success",
          text: "Your speed change request was sent to the Head of Academy.",
        });
        setReviewModalOpen(false);
        setReviewReason("");
        await loadPlan();
      } else {
        setBanner({
          type: "error",
          text: res.data?.message || "Could not send your request right now.",
        });
      }
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleConfirmClassBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingClass) return;
    setSavingClassId(bookingClass.id);
    setBanner(null);
    try {
      const res = await updateIndividualClassWithFallback(userId, bookingClass.id, {
        action: "CONFIRM_BOOKING",
        bookingSlot: bookingSlot.trim() || bookingClass.startDateIso,
        bookingNotes: bookingNotes.trim(),
      });
      if (res.ok) {
        setBanner({
          type: "success",
          text: `Your seat for "${bookingClass.lessonTitle}" is confirmed.`,
        });
        setBookingClass(null);
        setBookingSlot("");
        setBookingNotes("");
        await loadPlan();
      } else {
        setBanner({
          type: "error",
          text: res.data?.message || "Could not save your class booking.",
        });
      }
    } finally {
      setSavingClassId(null);
    }
  };

  const handleMarkClassComplete = async (assignment: IndividualClassAssignment) => {
    setSavingClassId(assignment.id);
    setBanner(null);
    try {
      const res = await updateIndividualClassWithFallback(userId, assignment.id, {
        action: "COMPLETE",
      });
      if (res.ok) {
        setBanner({
          type: "success",
          text: `Finished: ${assignment.lessonTitle}`,
        });
        await loadPlan();
      } else {
        setBanner({
          type: "error",
          text: res.data?.message || "Could not mark this class complete.",
        });
      }
    } finally {
      setSavingClassId(null);
    }
  };

  const activeExamQuestions = useMemo(() => {
    if (!activeExam) return [];
    const matching = TIERED_ACADEMY_QUESTIONS.filter(
      (q) => q.tierId === activeExam.tierId
    );
    return matching.length > 0
      ? matching.slice(0, 10)
      : TIERED_ACADEMY_QUESTIONS.slice(0, 10);
  }, [activeExam]);

  const startScheduledExam = (exam: IndividualScheduledExam) => {
    setActiveExam(exam);
    setExamAnswers({});
    setSubmissionNote("");
    setExamSecondsLeft(Math.max(10, Number(exam.durationMinutes || 30)) * 60);
    setBanner(null);
  };

  const handleSubmitScheduledExam = async () => {
    if (!activeExam) return;
    const unanswered = activeExamQuestions.some((q) => !examAnswers[q.id]);
    if (unanswered && examSecondsLeft > 0) {
      setBanner({
        type: "error",
        text: "Please pick an answer for every question before you submit.",
      });
      return;
    }
    setSubmittingExam(true);
    setBanner(null);
    try {
      const res = await submitIndividualExamWithFallback(userId, activeExam.id, {
        answers: examAnswers,
        submissionNote: submissionNote.trim() || undefined,
      });
      if (res.ok) {
        setBanner({
          type: "success",
          text:
            res.data?.message ||
            "Your exam answers are saved and locked for grading.",
        });
        setActiveExam(null);
        await loadPlan();
      } else {
        setBanner({
          type: "error",
          text: res.data?.message || "Could not submit your exam right now.",
        });
      }
    } finally {
      setSubmittingExam(false);
    }
  };

  const courseLessons = useMemo(() => {
    if (!bundle) return [];
    return TIERED_ACADEMY_COURSES.map((course) => ({
      course,
      access: calculateLessonUnlockForLearner({
        course,
        cert: bundle.certification,
        plan: bundle.plan,
        classAssignments: bundle.classAssignments,
      }),
    }));
  }, [bundle]);

  const completedCourses = useMemo(
    () => courseLessons.filter((item) => item.access.completed),
    [courseLessons]
  );

  const outstandingCourses = useMemo(
    () => courseLessons.filter((item) => !item.access.completed),
    [courseLessons]
  );

  const nextClass = useMemo(() => {
    if (!bundle) return null;
    return (
      bundle.classAssignments
        .filter((c) => c.status !== "COMPLETED" && c.status !== "CANCELLED")
        .sort((a, b) =>
          (a.startDateIso || a.availableDateIso).localeCompare(
            b.startDateIso || b.availableDateIso
          )
        )[0] || null
    );
  }, [bundle]);

  const upcomingExams = useMemo(() => {
    if (!bundle) return [];
    return [...bundle.scheduledExams]
      .filter((e) => e.status !== "CANCELLED")
      .sort((a, b) => a.examDate.localeCompare(b.examDate));
  }, [bundle]);

  const openClassroomForTier = (tierId?: AcademyTierId) => {
    if (onOpenClassroom) {
      onOpenClassroom(tierId);
      return;
    }
    if (basePath.includes("/caregiver")) {
      navigate(`${basePath}/academy`);
      return;
    }
    navigate(tierId ? `${basePath}/classroom?tier=${tierId}` : `${basePath}/classroom`);
  };

  if (loading && !bundle) {
    return (
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-8 text-center text-sm font-semibold text-[#667085]">
        Loading your personal learning plan...
      </div>
    );
  }

  if (errorMessage && !bundle) {
    return (
      <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-2xl p-6 text-sm font-semibold text-[#991B1B]">
        {errorMessage}
      </div>
    );
  }

  if (!bundle) return null;

  const { plan, certification, classAssignments, timelineEvents, progressPct, trainingStatus } =
    bundle;

  const isStaff = plan.learnerType === "STAFF";
  const joiningDate = getPrimaryJoiningDate(plan);
  const trainingStartDate = getTrainingStartDate(plan);
  const targetCompletionDate = getTargetCompletionDate(plan);

  return (
    <div className="space-y-6 font-sans">
      {/* Header */}
      <div className="bg-[#212E61] text-white rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#CEA663]">
            <span>Personal Study Plan</span>
            <span aria-hidden="true">&middot;</span>
            <span>{isStaff ? "VACS Staff Learner" : "Academy Student"}</span>
            <span aria-hidden="true">&middot;</span>
            <span>Rank: {certification.currentRank}</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
            {plan.fullName}&apos;s Learning Plan
          </h2>
          <p className="text-xs sm:text-sm text-white/85">
            {isStaff
              ? plan.staffDates.currentTrainingProgramme || plan.programmeName
              : plan.programmeName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <span
            className={cn(
              "px-3 py-1.5 rounded-xl border text-xs font-bold",
              STATUS_BADGE_MAP[trainingStatus] || STATUS_BADGE_MAP.CURRENTLY_TRAINING
            )}
          >
            {TRAINING_STATUS_LABELS[trainingStatus]}
          </span>
          <Button
            type="button"
            variant="gold"
            onClick={() => openClassroomForTier()}
            className="h-10 px-4 rounded-xl text-xs font-bold gap-1.5"
          >
            <BookOpen size={15} />
            <span>Open Study Notes</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={loadPlan}
            className="h-10 px-3 rounded-xl text-xs font-bold border-white/30 text-white hover:bg-white/10"
          >
            <RefreshCw size={14} />
          </Button>
        </div>
      </div>

      {banner && (
        <div
          className={cn(
            "p-4 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-between gap-3",
            banner.type === "success"
              ? "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="p-1 rounded hover:bg-black/5 cursor-pointer"
            aria-label="Close message"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Key Personal Dates & Progress KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 space-y-1">
          <p className="text-xs font-bold text-[#667085] flex items-center gap-1.5">
            <Calendar size={14} className="text-[#86602B]" />
            <span>{isStaff ? "Academy Join Date" : "Date Joined Academy"}</span>
          </p>
          <p className="text-base font-extrabold text-[#212E61] tabular-nums">
            {formatShortDate(joiningDate)}
          </p>
          <p className="text-xs text-[#667085]">
            {isStaff
              ? `Work start: ${formatShortDate(plan.staffDates.vacsEmploymentJoiningDate)}`
              : `Started training: ${formatShortDate(trainingStartDate)}`}
          </p>
        </div>

        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 space-y-1">
          <p className="text-xs font-bold text-[#667085] flex items-center gap-1.5">
            <Clock size={14} className="text-[#0F4C5C]" />
            <span>Target Finish Date</span>
          </p>
          <p className="text-base font-extrabold text-[#212E61] tabular-nums">
            {formatShortDate(targetCompletionDate)}
          </p>
          <p className="text-xs text-[#667085]">
            Teacher: {plan.assignedInstructorName || "Not assigned yet"}
          </p>
        </div>

        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-[#667085]">
            <span>Overall Progress</span>
            <span className="text-[#212E61] tabular-nums">{progressPct}%</span>
          </div>
          <div className="h-2.5 rounded-full bg-[#F1F5F9] overflow-hidden">
            <div
              className="h-full bg-[#212E61] rounded-full transition-all"
              style={{ width: `${Math.max(4, progressPct)}%` }}
            />
          </div>
          <p className="text-xs text-[#667085] tabular-nums">
            {completedCourses.length} of {courseLessons.length} lessons done
          </p>
        </div>

        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 space-y-1">
          <p className="text-xs font-bold text-[#667085] flex items-center gap-1.5">
            <Award size={14} className="text-[#065F46]" />
            <span>Certificate Status</span>
          </p>
          <p className="text-sm font-extrabold text-[#212E61]">
            {ELIGIBILITY_LABELS[plan.certificateEligibilityStatus] || "In progress"}
          </p>
          <p className="text-xs text-[#667085]">
            {isStaff
              ? `Work status: ${CLEARANCE_LABELS[plan.deploymentClearanceStatus] || "Pending"}`
              : `Completed certs: ${Object.keys(certification.certificates || {}).length} / 4`}
          </p>
        </div>
      </div>

      {/* Assigned Learning Pace (View Only + Request Pace Review) */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
              Your Learning Speed
            </span>
            <span className="px-2.5 py-0.5 rounded-md bg-[#EEF6F6] border border-[#A3C7CF] text-xs font-bold text-[#0F4C5C]">
              {PACE_LABELS[plan.learningPace]}
            </span>
            {plan.learningPace === "CUSTOM" && plan.customDaysPerModule != null && (
              <span className="text-xs font-semibold text-[#667085]">
                ({plan.customDaysPerModule} days per lesson)
              </span>
            )}
          </div>
          <p className="text-sm font-bold text-[#212E61]">
            {PACE_DESCRIPTIONS[plan.learningPace]}
          </p>
          <p className="text-xs text-[#667085]">
            {plan.paceAssignedByName
              ? `Set by ${plan.paceAssignedByName} on ${formatShortDate(plan.paceAssignedAtIso)}.`
              : "Set by the Head of Academy."}{" "}
            Only the Head of Academy can change your speed, or you can ask for a review below.
          </p>
        </div>

        <div className="shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => setReviewModalOpen(true)}
            className="h-10 px-4 rounded-xl text-xs font-bold"
          >
            Request Pace Review
          </Button>
        </div>
      </div>

      {/* Pending / Past Pace Review Requests */}
      {plan.paceReviewRequests && plan.paceReviewRequests.length > 0 && (
        <div className="bg-[#FAFBFD] border border-[#E6EAF0] rounded-2xl p-4 space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
            Your Speed Change Requests
          </h3>
          <div className="space-y-2">
            {plan.paceReviewRequests.slice(0, 3).map((reqItem) => (
              <div
                key={reqItem.id}
                className="bg-white border border-[#E6EAF0] rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-bold text-[#212E61]">
                    Asked for {PACE_LABELS[reqItem.requestedPace]}
                  </span>
                  <span className="text-[#667085]"> · {reqItem.reason}</span>
                </div>
                <span
                  className={cn(
                    "px-2 py-0.5 rounded-md font-bold border",
                    reqItem.status === "APPROVED"
                      ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                      : reqItem.status === "DECLINED"
                      ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                      : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                  )}
                >
                  {reqItem.status === "PENDING"
                    ? "Waiting for reply"
                    : reqItem.status === "APPROVED"
                    ? "Approved"
                    : "Declined"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Next Scheduled Class & Live Booking */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[#212E61]">
              Your Next Assigned Class
            </h3>
            <p className="text-xs text-[#667085]">
              Classes assigned just for you based on your personal timetable.
            </p>
          </div>
          <span className="text-xs font-bold text-[#212E61] tabular-nums">
            {classAssignments.filter((c) => c.status !== "CANCELLED").length} total assigned
          </span>
        </div>

        {nextClass ? (
          <div className="rounded-xl bg-[#FAFBFD] border border-[#E6EAF0] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                <span className="px-2 py-0.5 rounded bg-[#212E61] text-white">
                  {FORMAT_LABELS[nextClass.classFormat] || nextClass.classFormat}
                </span>
                <span className="text-[#86602B]">
                  Opens {formatShortDate(nextClass.availableDateIso)}
                </span>
                {nextClass.dueDateIso && (
                  <span className="text-[#667085]">
                    · Due {formatShortDate(nextClass.dueDateIso)}
                  </span>
                )}
              </div>
              <p className="text-base font-bold text-[#212E61]">
                {nextClass.lessonTitle}
              </p>
              <p className="text-xs text-[#475569]">
                Teacher: {nextClass.instructorName} · Goal: {nextClass.completionRequirement}
              </p>
              {nextClass.learningMaterial && (
                <p className="text-xs text-[#0F4C5C] font-semibold">
                  Study Guide: {nextClass.learningMaterial}
                </p>
              )}
              {nextClass.bookingConfirmed && (
                <p className="text-xs font-bold text-[#065F46]">
                  Seat booked for {nextClass.bookingSlot || formatShortDate(nextClass.startDateIso)}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {(nextClass.classFormat === "LIVE" ||
                nextClass.classFormat === "INSTRUCTOR_LED") &&
                !nextClass.bookingConfirmed && (
                  <Button
                    type="button"
                    variant="gold"
                    onClick={() => {
                      setBookingClass(nextClass);
                      setBookingSlot(nextClass.startDateIso);
                    }}
                    className="h-10 px-4 rounded-xl text-xs font-bold"
                  >
                    Confirm Class Time
                  </Button>
                )}
              <Button
                type="button"
                variant="outline"
                disabled={savingClassId === nextClass.id}
                onClick={() => handleMarkClassComplete(nextClass)}
                className="h-10 px-4 rounded-xl text-xs font-bold"
              >
                {savingClassId === nextClass.id ? "Saving..." : "Mark Complete"}
              </Button>
              <Button
                type="button"
                onClick={() => openClassroomForTier(nextClass.tierId)}
                className="h-10 px-4 rounded-xl text-xs font-bold"
              >
                Go to Lesson
              </Button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-[#FAFBFD] border border-[#E6EAF0] p-4 text-xs sm:text-sm text-[#667085]">
            No upcoming individual class is waiting right now. Open your available lessons below or check with your teacher.
          </div>
        )}

        {classAssignments.length > 1 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            {classAssignments
              .filter((c) => c.status !== "CANCELLED" && c.id !== nextClass?.id)
              .slice(0, 4)
              .map((cls) => (
                <div
                  key={cls.id}
                  className="p-3.5 rounded-xl border border-[#E6EAF0] bg-white flex items-start justify-between gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs font-bold text-[#86602B]">
                      {FORMAT_LABELS[cls.classFormat] || cls.classFormat} ·{" "}
                      {cls.status === "COMPLETED" ? "Done" : formatShortDate(cls.startDateIso)}
                    </p>
                    <p className="text-sm font-bold text-[#212E61] truncate">
                      {cls.lessonTitle}
                    </p>
                    <p className="text-xs text-[#667085] truncate">
                      Teacher: {cls.instructorName}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded text-[11px] font-bold shrink-0",
                      cls.status === "COMPLETED"
                        ? "bg-[#D1FAE5] text-[#065F46]"
                        : "bg-[#EEF6F6] text-[#0F4C5C]"
                    )}
                  >
                    {cls.status === "COMPLETED" ? "Finished" : "Assigned"}
                  </span>
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Scheduled Examinations (Strictly Only Assigned to This Learner) */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[#212E61]">
              Your Scheduled Exams &amp; Checks
            </h3>
            <p className="text-xs text-[#667085]">
              Only exams scheduled specifically for you appear here.
            </p>
          </div>
          <span className="text-xs font-bold text-[#212E61] tabular-nums">
            {upcomingExams.length} scheduled
          </span>
        </div>

        {upcomingExams.length === 0 ? (
          <div className="rounded-xl bg-[#FAFBFD] border border-[#E6EAF0] p-4 text-xs sm:text-sm text-[#667085]">
            No individual exam is scheduled for you yet. The Head of Academy will send a notice when your exam date is set.
          </div>
        ) : (
          <div className="space-y-3">
            {upcomingExams.map((exam) => {
              const attemptsLeft = Math.max(0, exam.attemptsAllowed - exam.attemptsUsed);
              const nowMs = Date.now();
              const openMs = Date.parse(exam.openingTimeIso);
              const closeMs = Date.parse(exam.closingTimeIso);
              const withinTimeWindow =
                (Number.isNaN(openMs) || nowMs >= openMs) &&
                (Number.isNaN(closeMs) || nowMs <= closeMs);
              const canTakeNow =
                exam.eligibilityVerified &&
                attemptsLeft > 0 &&
                ["OPEN", "SCHEDULED", "RESCHEDULED"].includes(exam.status) &&
                (withinTimeWindow || exam.status === "OPEN");

              return (
                <div
                  key={exam.id}
                  className="rounded-xl border border-[#E6EAF0] bg-[#FAFBFD] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                      <span className="px-2 py-0.5 rounded bg-[#212E61] text-white">
                        {EXAM_TYPE_LABELS[exam.examType] || exam.examType}
                      </span>
                      <span className="text-[#86602B]">
                        Date: {formatShortDate(exam.examDate)}
                      </span>
                      <span className="text-[#667085]">
                        · {exam.durationMinutes} mins · Pass mark {exam.passMarkPct}%
                      </span>
                    </div>
                    <h4 className="text-sm sm:text-base font-bold text-[#212E61]">
                      {exam.examTitle}
                    </h4>
                    <p className="text-xs text-[#475569]">
                      Examiner: {exam.examinerName} · Tries used: {exam.attemptsUsed} of{" "}
                      {exam.attemptsAllowed}
                    </p>
                    <p className="text-xs text-[#667085]">
                      Window: {formatDateTimeWat(exam.openingTimeIso)} to{" "}
                      {formatDateTimeWat(exam.closingTimeIso)}
                    </p>
                    {exam.instructions && (
                      <p className="text-xs text-[#263044] bg-white border border-[#E6EAF0] rounded-lg px-3 py-2 mt-1">
                        {exam.instructions}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2.5 shrink-0">
                    {exam.resultPublished ? (
                      <div
                        className={cn(
                          "px-3.5 py-2 rounded-xl border text-xs font-bold",
                          exam.passed
                            ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                            : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
                        )}
                      >
                        Result Published: {exam.latestScorePct ?? 0}% (
                        {exam.passed ? "Passed" : "Needs Retake"})
                      </div>
                    ) : exam.status === "SUBMITTED" ? (
                      <span className="px-3.5 py-2 rounded-xl border border-[#FDE68A] bg-[#FEF3C7] text-xs font-bold text-[#92400E]">
                        Submitted &amp; Locked — Waiting for Examiner Result
                      </span>
                    ) : null}

                    {canTakeNow && (
                      <Button
                        type="button"
                        variant="gold"
                        onClick={() => startScheduledExam(exam)}
                        className="h-10 px-4 rounded-xl text-xs font-bold whitespace-nowrap"
                      >
                        Start Examination
                      </Button>
                    )}

                    {!exam.eligibilityVerified && (
                      <span className="text-xs font-semibold text-[#991B1B]">
                        Waiting for eligibility check
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Assigned Courses & Lesson Availability (Calculated Per Individual) */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[#212E61]">
              Assigned Lessons &amp; Availability
            </h3>
            <p className="text-xs text-[#667085]">
              Your lessons open strictly according to your personal assignments and learning plan.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {courseLessons.map(({ course, access }) => (
            <div
              key={course.id}
              className={cn(
                "rounded-xl border p-4 flex items-start justify-between gap-3",
                access.completed
                  ? "bg-[#ECFDF5]/60 border-[#A7F3D0]"
                  : access.unlocked
                  ? "bg-white border-[#A3C7CF]"
                  : "bg-[#FAFBFD] border-[#E6EAF0]"
              )}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-xs font-bold">
                  {access.completed ? (
                    <CheckCircle2 size={14} className="text-[#065F46] shrink-0" />
                  ) : access.unlocked ? (
                    <Unlock size={14} className="text-[#0F4C5C] shrink-0" />
                  ) : (
                    <Lock size={14} className="text-[#667085] shrink-0" />
                  )}
                  <span className="text-[#86602B]">
                    Level {course.tierNumber} · {course.title}
                  </span>
                </div>
                <p className="text-xs text-[#475569]">{access.reason}</p>
                {(access.availableFromIso || access.dueDateIso) && (
                  <p className="text-[11px] text-[#667085]">
                    {access.availableFromIso && `Opens: ${formatShortDate(access.availableFromIso)}`}
                    {access.availableFromIso && access.dueDateIso ? " · " : ""}
                    {access.dueDateIso && `Due: ${formatShortDate(access.dueDateIso)}`}
                  </p>
                )}
              </div>

              {access.unlocked && (
                <Button
                  type="button"
                  variant={access.completed ? "outline" : "primary"}
                  onClick={() => openClassroomForTier(course.tierId)}
                  className="h-8 px-3 rounded-lg text-xs font-bold shrink-0"
                >
                  {access.completed ? "Review" : "Open"}
                </Button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Assigned Learning Materials */}
      {plan.assignedMaterials && plan.assignedMaterials.length > 0 && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-3">
          <h3 className="text-base font-bold text-[#212E61] flex items-center gap-2">
            <FileText size={16} className="text-[#86602B]" />
            <span>Study Guides Assigned to You</span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {plan.assignedMaterials.map((mat) => (
              <div
                key={mat.id}
                className="rounded-xl border border-[#E6EAF0] bg-[#FAFBFD] p-3.5 space-y-1"
              >
                <p className="text-sm font-bold text-[#212E61]">{mat.title}</p>
                {mat.resourceNote && (
                  <p className="text-xs text-[#475569]">{mat.resourceNote}</p>
                )}
                <p className="text-[11px] text-[#667085]">
                  Sent by {mat.assignedByName} on {formatShortDate(mat.assignedAtIso)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Completed vs Outstanding Modules + Personal Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3">
          <h3 className="text-base font-bold text-[#212E61] flex items-center gap-2">
            <ClipboardCheck size={16} className="text-[#065F46]" />
            <span>Finished vs. Remaining Lessons</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-[#ECFDF5]/60 border border-[#A7F3D0] p-3.5 space-y-1.5">
              <p className="font-bold text-[#065F46]">
                Finished ({completedCourses.length})
              </p>
              {completedCourses.length === 0 ? (
                <p className="text-[#475569]">No finished lessons yet.</p>
              ) : (
                <ul className="space-y-1 text-[#065F46]">
                  {completedCourses.slice(0, 6).map(({ course }) => (
                    <li key={course.id} className="truncate">
                      ✓ {course.title}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="rounded-xl bg-[#FAFBFD] border border-[#E6EAF0] p-3.5 space-y-1.5">
              <p className="font-bold text-[#212E61]">
                Still To Do ({outstandingCourses.length})
              </p>
              {outstandingCourses.length === 0 ? (
                <p className="text-[#065F46]">All lessons completed!</p>
              ) : (
                <ul className="space-y-1 text-[#475569]">
                  {outstandingCourses.slice(0, 6).map(({ course }) => (
                    <li key={course.id} className="truncate">
                      • {course.title}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3">
          <h3 className="text-base font-bold text-[#212E61] flex items-center gap-2">
            <History size={16} className="text-[#86602B]" />
            <span>Your Training Timeline</span>
          </h3>
          {timelineEvents.length === 0 ? (
            <p className="text-xs text-[#667085]">
              Your milestones will appear here as classes, pace updates, and exams are recorded.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {timelineEvents.slice(0, 10).map((evt) => (
                <div
                  key={evt.id}
                  className="border-l-2 border-[#CEA663] pl-3 py-0.5 space-y-0.5"
                >
                  <p className="text-xs font-bold text-[#212E61]">{evt.title}</p>
                  <p className="text-xs text-[#475569]">{evt.description}</p>
                  <p className="text-[11px] text-[#667085]">
                    {formatDateTimeWat(evt.occurredAtIso)} · {evt.actorName}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Request Pace Review Modal */}
      {reviewModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleRequestPaceReview}
            className="bg-white rounded-2xl border border-[#E6EAF0] max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#212E61]">
                Ask for a Learning Speed Change
              </h3>
              <button
                type="button"
                onClick={() => setReviewModalOpen(false)}
                className="p-1 text-[#667085] hover:text-[#212E61] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-[#667085]">
              Your Head of Academy will review your request and update your timetable if approved.
            </p>
            <label className="block space-y-1 text-xs">
              <span className="font-bold text-[#212E61]">Speed You Would Like</span>
              <select
                value={requestedPace}
                onChange={(e) => setRequestedPace(e.target.value as IndividualLearningPace)}
                className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
              >
                {PACE_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {PACE_LABELS[p]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-bold text-[#212E61]">Why Do You Need This Change?</span>
              <textarea
                required
                rows={3}
                value={reviewReason}
                onChange={(e) => setReviewReason(e.target.value)}
                placeholder="Tell us about your work or family schedule..."
                className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setReviewModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="gold" disabled={submittingReview}>
                {submittingReview ? "Sending..." : "Send Request"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Live / Instructor-Led Class Booking Modal */}
      {bookingClass && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmClassBooking}
            className="bg-white rounded-2xl border border-[#E6EAF0] max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#212E61]">
                Confirm Class Seat
              </h3>
              <button
                type="button"
                onClick={() => setBookingClass(null)}
                className="p-1 text-[#667085] hover:text-[#212E61] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-xs font-bold text-[#263044]">
              {bookingClass.lessonTitle} ({bookingClass.instructorName})
            </p>
            <label className="block space-y-1 text-xs">
              <span className="font-bold text-[#212E61]">Preferred Day / Time</span>
              <input
                type="text"
                required
                value={bookingSlot}
                onChange={(e) => setBookingSlot(e.target.value)}
                placeholder="e.g. Tuesday 10:00 AM WAT"
                className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-bold text-[#212E61]">Note for Teacher (Optional)</span>
              <textarea
                rows={2}
                value={bookingNotes}
                onChange={(e) => setBookingNotes(e.target.value)}
                placeholder="Any questions before class..."
                className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setBookingClass(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="gold" disabled={Boolean(savingClassId)}>
                Confirm Seat
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Individual Scheduled Examination Runner Modal */}
      {activeExam && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-[#E6EAF0] max-w-2xl w-full p-6 space-y-5 shadow-2xl my-auto max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-[#E6EAF0] pb-3">
              <div>
                <p className="text-xs font-bold text-[#86602B]">
                  {EXAM_TYPE_LABELS[activeExam.examType] || activeExam.examType} · Pass Mark{" "}
                  {activeExam.passMarkPct}%
                </p>
                <h3 className="text-lg font-extrabold text-[#212E61]">
                  {activeExam.examTitle}
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-3 py-1 rounded-lg bg-[#EEF6F6] text-xs font-bold text-[#212E61] tabular-nums">
                  {Math.floor(examSecondsLeft / 60)}:
                  {String(examSecondsLeft % 60).padStart(2, "0")}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveExam(null)}
                  className="p-1 text-[#667085] hover:text-[#212E61] cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {activeExam.instructions && (
              <p className="text-xs text-[#475569] bg-[#FAFBFD] border border-[#E6EAF0] rounded-xl p-3">
                {activeExam.instructions}
              </p>
            )}

            <div className="space-y-4">
              {activeExamQuestions.map((q, idx) => (
                <div
                  key={q.id}
                  className="rounded-xl border border-[#E6EAF0] p-4 space-y-2.5"
                >
                  <p className="text-xs font-bold text-[#212E61]">
                    {idx + 1}. {q.questionText}
                  </p>
                  <div className="space-y-1.5">
                    {q.options.map((opt) => {
                      const picked = examAnswers[q.id] === opt.optionKey;
                      return (
                        <button
                          key={opt.optionKey}
                          type="button"
                          onClick={() =>
                            setExamAnswers((prev) => ({ ...prev, [q.id]: opt.optionKey }))
                          }
                          className={cn(
                            "w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors cursor-pointer",
                            picked
                              ? "bg-[#212E61] text-white border-[#212E61] font-semibold"
                              : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0] hover:bg-white"
                          )}
                        >
                          <span className="font-bold mr-2">{opt.optionKey}.</span>
                          {opt.text}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-bold text-[#212E61]">
                Short Note for Examiner (Optional)
              </span>
              <textarea
                rows={2}
                value={submissionNote}
                onChange={(e) => setSubmissionNote(e.target.value)}
                placeholder="Write any practical summary or note..."
                className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E6EAF0]">
              <Button
                type="button"
                variant="outline"
                onClick={() => setActiveExam(null)}
                disabled={submittingExam}
              >
                Close
              </Button>
              <Button
                type="button"
                variant="gold"
                disabled={submittingExam}
                onClick={handleSubmitScheduledExam}
              >
                {submittingExam ? "Saving..." : "Submit & Lock Exam"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
