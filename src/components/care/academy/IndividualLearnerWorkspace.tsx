import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  GraduationCap,
  History,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Zap,
  X,
} from "lucide-react";
import { Button } from "../../ui/Button";
import { cn } from "../../../lib/utils";
import {
  ACADEMY_TIERS,
  TIERED_ACADEMY_COURSES,
  type AcademyTierId,
} from "../../../lib/academyTieredCurriculum";
import {
  PACE_DESCRIPTIONS,
  PACE_LABELS,
  TRAINING_STATUS_LABELS,
  formatDateTimeWat,
  formatShortDate,
  getPrimaryJoiningDate,
  getTargetCompletionDate,
  getTrainingStartDate,
  type IndividualClassAssignment,
  type IndividualClassFormat,
  type IndividualExamType,
  type IndividualLearningPace,
  type IndividualScheduledExam,
  type StaffEmploymentStatus,
} from "../../../lib/academyIndividualPlan";
import {
  assignIndividualClassWithFallback,
  assignLearningPaceWithFallback,
  enrollFastTrackStaffWithFallback,
  fetchIndividualPlanWithFallback,
  scheduleIndividualExamWithFallback,
  submitDeploymentClearanceWithFallback,
  updateIndividualClassWithFallback,
  updateIndividualDatesWithFallback,
  updateIndividualExamWithFallback,
  type IndividualLearnerPlanBundle,
} from "../../../lib/academyClientStore";

interface IndividualLearnerWorkspaceProps {
  learnerId: string;
  actorUser?: any;
  onBack: () => void;
  onUpdated?: () => void;
}

const PACE_OPTIONS: IndividualLearningPace[] = [
  "STANDARD",
  "FAST_TRACK",
  "UNLIMITED",
  "EXTENDED",
  "CUSTOM",
];

const EXAM_TYPE_LABELS: Record<IndividualExamType, string> = {
  THEORY_EXAM: "Theory Examination",
  PRACTICAL_CHECK: "Practical Skills Check",
  ORAL_SBAR: "Oral SBAR & Nurse Call Check",
  FINAL_CERTIFICATION: "Final Certification Exam",
};

const FORMAT_LABELS: Record<IndividualClassFormat, string> = {
  RECORDED: "Recorded Lesson",
  LIVE: "Live Session",
  INSTRUCTOR_LED: "Instructor-Led",
};

const STATUS_BADGE_MAP: Record<string, string> = {
  NOT_YET_STARTED: "bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]",
  CURRENTLY_TRAINING: "bg-[#EEF6F6] text-[#0F4C5C] border-[#A3C7CF]",
  COMPLETED: "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]",
  OVERDUE: "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]",
  AWAITING_EXAMINATION: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
};

export default function IndividualLearnerWorkspace({
  learnerId,
  actorUser,
  onBack,
  onUpdated,
}: IndividualLearnerWorkspaceProps) {
  const roleUpper = String(actorUser?.role || "").toUpperCase();
  const isSuperAdmin =
    actorUser?.isSuper === true ||
    String(actorUser?.email || "").toLowerCase().trim() === "princewill.iwuoha@gmail.com";
  const isRnOrSuper = isSuperAdmin || roleUpper === "RN";
  const actorName =
    actorUser?.fullName || actorUser?.displayName || actorUser?.email || "Academy Head Master";

  const [bundle, setBundle] = useState<IndividualLearnerPlanBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Active modals / sections
  const [paceModalOpen, setPaceModalOpen] = useState(false);
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [materialModalOpen, setMaterialModalOpen] = useState(false);
  const [examModalOpen, setExamModalOpen] = useState(false);
  const [datesModalOpen, setDatesModalOpen] = useState(false);
  const [rescheduleClassTarget, setRescheduleClassTarget] =
    useState<IndividualClassAssignment | null>(null);
  const [rescheduleExamTarget, setRescheduleExamTarget] =
    useState<IndividualScheduledExam | null>(null);
  const [publishResultTarget, setPublishResultTarget] =
    useState<IndividualScheduledExam | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<
    "overview" | "classes" | "exams" | "dates" | "history"
  >("overview");

  // Form States: ASSIGN LEARNING PACE
  const [paceForm, setPaceForm] = useState<{
    learningPace: IndividualLearningPace;
    customDaysPerModule: number;
    customWeeklyHours: number;
    revisedTargetCompletionDate: string;
    assignedInstructorName: string;
    reason: string;
    resolvedReviewRequestId?: string;
  }>({
    learningPace: "STANDARD",
    customDaysPerModule: 3,
    customWeeklyHours: 10,
    revisedTargetCompletionDate: "",
    assignedInstructorName: "",
    reason: "",
  });

  // Form States: ASSIGN CLASS
  const [classForm, setClassForm] = useState({
    moduleId: TIERED_ACADEMY_COURSES[0]?.id || "t1-ethics-boundaries",
    lessonTitle: TIERED_ACADEMY_COURSES[0]?.title || "",
    instructorName: "",
    classFormat: "INSTRUCTOR_LED" as IndividualClassFormat,
    learningMaterial: "",
    availableDateIso: new Date().toISOString().slice(0, 10),
    startDateIso: new Date().toISOString().slice(0, 10),
    dueDateIso: "",
    completionRequirement: "Read all 3 chapters and pass the practice check.",
  });

  // Form States: ASSIGN MATERIAL
  const [materialForm, setMaterialForm] = useState({
    title: "",
    courseId: TIERED_ACADEMY_COURSES[0]?.id || "t1-ethics-boundaries",
    learningMaterial: "",
  });

  // Form States: SCHEDULE EXAMINATION / ASSESSMENT
  const [examForm, setExamForm] = useState({
    tierId: "TIER_1" as AcademyTierId,
    moduleId: "TIER_1",
    examTitle: "Level 1 (PCA) Individual Examination",
    examType: "THEORY_EXAM" as IndividualExamType,
    examDate: new Date().toISOString().slice(0, 10),
    openingTime: "09:00",
    closingTime: "17:00",
    durationMinutes: 45,
    attemptsAllowed: 1,
    passMarkPct: 85,
    instructions:
      "Read every question carefully. Keep care within non-medical boundaries and report urgent vitals promptly.",
    examinerName: actorName,
  });

  // Form States: RESCHEDULE / GRADE
  const [classRescheduleForm, setClassRescheduleForm] = useState({
    availableDateIso: "",
    startDateIso: "",
    dueDateIso: "",
    reason: "",
  });
  const [examRescheduleForm, setExamRescheduleForm] = useState({
    examDate: "",
    openingTime: "09:00",
    closingTime: "17:00",
    reason: "",
  });
  const [publishForm, setPublishForm] = useState({
    scorePct: 88,
    feedbackNote: "",
  });

  // Form States: DATES
  const [datesForm, setDatesForm] = useState({
    programmeName: "",
    assignedInstructorName: "",
    academyRegistrationDate: "",
    academyJoiningDate: "",
    programmeEnrolmentDate: "",
    actualTrainingStartDate: "",
    expectedCompletionDate: "",
    actualCompletionDate: "",
    graduationDate: "",
    vacsEmploymentJoiningDate: "",
    academyEnrolmentDate: "",
    trainingStartDate: "",
    currentTrainingProgramme: "",
    fieldDeploymentDate: "",
    employmentStatus: "ACTIVE" as StaffEmploymentStatus,
    reason: "",
  });

  const loadPlan = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchIndividualPlanWithFallback(learnerId);
      if (res.ok && res.data) {
        setBundle(res.data);
        const p = res.data.plan;
        setPaceForm({
          learningPace: p.learningPace,
          customDaysPerModule: Number(p.customDaysPerModule ?? 3),
          customWeeklyHours: Number(p.customWeeklyHours ?? 10),
          revisedTargetCompletionDate: p.studentDates.expectedCompletionDate || "",
          assignedInstructorName: p.assignedInstructorName || "",
          reason: "",
        });
        setClassForm((prev) => ({
          ...prev,
          instructorName: p.assignedInstructorName || actorName,
        }));
        setDatesForm({
          programmeName: p.programmeName || "",
          assignedInstructorName: p.assignedInstructorName || "",
          academyRegistrationDate: p.studentDates.academyRegistrationDate || "",
          academyJoiningDate: p.studentDates.academyJoiningDate || "",
          programmeEnrolmentDate: p.studentDates.programmeEnrolmentDate || "",
          actualTrainingStartDate: p.studentDates.actualTrainingStartDate || "",
          expectedCompletionDate: p.studentDates.expectedCompletionDate || "",
          actualCompletionDate: p.studentDates.actualCompletionDate || "",
          graduationDate: p.studentDates.graduationDate || "",
          vacsEmploymentJoiningDate: p.staffDates.vacsEmploymentJoiningDate || "",
          academyEnrolmentDate: p.staffDates.academyEnrolmentDate || "",
          trainingStartDate: p.staffDates.trainingStartDate || "",
          currentTrainingProgramme: p.staffDates.currentTrainingProgramme || "",
          fieldDeploymentDate: p.staffDates.fieldDeploymentDate || "",
          employmentStatus: p.staffDates.employmentStatus || "ACTIVE",
          reason: "",
        });
      } else if (res.errorMessage) {
        setBanner({ type: "error", text: res.errorMessage });
      }
    } finally {
      setLoading(false);
    }
  }, [learnerId, actorName]);

  useEffect(() => {
    loadPlan();
  }, [loadPlan]);

  const notifySaved = async (msg: string) => {
    setBanner({ type: "success", text: msg });
    await loadPlan();
    if (onUpdated) onUpdated();
  };

  const handleAssignPace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paceForm.reason.trim()) {
      setBanner({ type: "error", text: "Please enter a clear reason for setting this learning pace." });
      return;
    }
    setSaving(true);
    try {
      const res = await assignLearningPaceWithFallback(learnerId, {
        ...paceForm,
        revisedTargetCompletionDate: paceForm.revisedTargetCompletionDate || null,
        actorName,
      });
      if (res.ok) {
        setPaceModalOpen(false);
        await notifySaved(
          `Learning pace updated to ${PACE_LABELS[paceForm.learningPace]} without affecting existing progress.`
        );
      } else {
        setBanner({ type: "error", text: res.data?.message || "Could not save learning pace." });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAssignClass = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedCourse = TIERED_ACADEMY_COURSES.find((c) => c.id === classForm.moduleId);
    setSaving(true);
    try {
      const res = await assignIndividualClassWithFallback(learnerId, {
        courseId: classForm.moduleId,
        moduleId: classForm.moduleId,
        tierId: selectedCourse?.tierId || "TIER_1",
        lessonTitle: classForm.lessonTitle || selectedCourse?.title || "Individual Class",
        instructorName: classForm.instructorName || actorName,
        classFormat: classForm.classFormat,
        learningMaterial: classForm.learningMaterial || selectedCourse?.summary || "",
        availableDateIso: classForm.availableDateIso,
        startDateIso: classForm.startDateIso || classForm.availableDateIso,
        dueDateIso: classForm.dueDateIso || null,
        completionRequirement: classForm.completionRequirement,
        actorName,
      });
      if (res.ok) {
        setClassModalOpen(false);
        await notifySaved(`Assigned "${classForm.lessonTitle}" to this learner's individual timetable.`);
      } else {
        setBanner({ type: "error", text: res.data?.message || "Could not assign class." });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAssignMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!materialForm.title.trim()) {
      setBanner({ type: "error", text: "Enter a title for the study material." });
      return;
    }
    setSaving(true);
    try {
      const res = await assignIndividualClassWithFallback(learnerId, {
        assignMaterialOnly: true,
        title: materialForm.title,
        courseId: materialForm.courseId,
        learningMaterial: materialForm.learningMaterial,
        actorName,
      });
      if (res.ok) {
        setMaterialModalOpen(false);
        setMaterialForm({ title: "", courseId: "t1-ethics-boundaries", learningMaterial: "" });
        await notifySaved("Learning material added to this learner's My Learning Plan.");
      } else {
        setBanner({ type: "error", text: res.data?.message || "Could not assign learning material." });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleScheduleExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const openingTimeIso = `${examForm.examDate}T${examForm.openingTime || "09:00"}:00`;
      const closingTimeIso = `${examForm.examDate}T${examForm.closingTime || "17:00"}:00`;
      const res = await scheduleIndividualExamWithFallback(learnerId, {
        tierId: examForm.tierId,
        courseId: examForm.moduleId,
        moduleId: examForm.moduleId,
        examTitle: examForm.examTitle,
        examType: examForm.examType,
        examDate: examForm.examDate,
        openingTimeIso,
        closingTimeIso,
        durationMinutes: examForm.durationMinutes,
        attemptsAllowed: examForm.attemptsAllowed,
        passMarkPct: examForm.passMarkPct,
        instructions: examForm.instructions,
        examinerName: examForm.examinerName || actorName,
        actorName,
      });
      if (res.ok) {
        setExamModalOpen(false);
        await notifySaved(`Scheduled "${examForm.examTitle}" for ${plan?.fullName} and sent notification.`);
      } else {
        setBanner({ type: "error", text: res.data?.message || "Could not schedule examination." });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRescheduleClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleClassTarget) return;
    setSaving(true);
    try {
      const res = await updateIndividualClassWithFallback(learnerId, rescheduleClassTarget.id, {
        action: "RESCHEDULE",
        availableDateIso: classRescheduleForm.availableDateIso || classRescheduleForm.startDateIso,
        startDateIso: classRescheduleForm.startDateIso,
        dueDateIso: classRescheduleForm.dueDateIso || null,
        reason: classRescheduleForm.reason || "Individual class schedule adjustment",
        actorName,
      });
      if (res.ok) {
        setRescheduleClassTarget(null);
        await notifySaved("Class rescheduled for this learner only (other learners unchanged).");
      } else {
        setBanner({ type: "error", text: res.data?.message || "Could not reschedule class." });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRescheduleExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleExamTarget) return;
    setSaving(true);
    try {
      const res = await updateIndividualExamWithFallback(learnerId, rescheduleExamTarget.id, {
        action: "RESCHEDULE",
        examDate: examRescheduleForm.examDate,
        openingTimeIso: `${examRescheduleForm.examDate}T${examRescheduleForm.openingTime}:00`,
        closingTimeIso: `${examRescheduleForm.examDate}T${examRescheduleForm.closingTime}:00`,
        reason: examRescheduleForm.reason || "Individual examination reschedule",
      });
      if (res.ok) {
        setRescheduleExamTarget(null);
        await notifySaved("Examination rescheduled for this learner and notification sent.");
      } else {
        setBanner({ type: "error", text: res.data?.message || "Could not reschedule examination." });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleApproveRetake = async (examId: string) => {
    setSaving(true);
    try {
      const res = await updateIndividualExamWithFallback(learnerId, examId, {
        action: "APPROVE_RETAKE",
      });
      if (res.ok) {
        await notifySaved("Approved retake granted for this learner.");
      } else {
        setBanner({ type: "error", text: res.data?.message || "Could not approve retake." });
      }
    } finally {
      setSaving(false);
    }
  };

  const handlePublishResult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!publishResultTarget) return;
    setSaving(true);
    try {
      const res = await updateIndividualExamWithFallback(learnerId, publishResultTarget.id, {
        action: "PUBLISH_RESULT",
        scorePct: publishForm.scorePct,
        feedbackNote: publishForm.feedbackNote,
      });
      if (res.ok) {
        setPublishResultTarget(null);
        await notifySaved("Official exam result published and locked in learner history.");
      } else {
        setBanner({ type: "error", text: res.data?.message || "Could not publish result." });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDates = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await updateIndividualDatesWithFallback(learnerId, {
        programmeName: datesForm.programmeName,
        assignedInstructorName: datesForm.assignedInstructorName,
        studentDates: {
          academyRegistrationDate: datesForm.academyRegistrationDate || null,
          academyJoiningDate: datesForm.academyJoiningDate || null,
          programmeEnrolmentDate: datesForm.programmeEnrolmentDate || null,
          actualTrainingStartDate: datesForm.actualTrainingStartDate || null,
          expectedCompletionDate: datesForm.expectedCompletionDate || null,
          actualCompletionDate: datesForm.actualCompletionDate || null,
          graduationDate: datesForm.graduationDate || null,
        },
        staffDates: {
          vacsEmploymentJoiningDate: datesForm.vacsEmploymentJoiningDate || null,
          academyEnrolmentDate: datesForm.academyEnrolmentDate || null,
          trainingStartDate: datesForm.trainingStartDate || null,
          currentTrainingProgramme: datesForm.currentTrainingProgramme || null,
          fieldDeploymentDate: datesForm.fieldDeploymentDate || null,
          employmentStatus: datesForm.employmentStatus,
        },
        reason: datesForm.reason || "Updated individual joining and training timeline dates",
        actorName,
      });
      if (res.ok) {
        setDatesModalOpen(false);
        await notifySaved("Joining and training dates saved and recorded in history.");
      } else {
        setBanner({ type: "error", text: res.data?.message || "Could not update dates." });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleFastTrackEnroll = async () => {
    if (!bundle) return;
    setSaving(true);
    try {
      const res = await enrollFastTrackStaffWithFallback(learnerId, {
        fullName: bundle.plan.fullName,
        vacsEmploymentJoiningDate: bundle.plan.staffDates.vacsEmploymentJoiningDate,
        employmentStatus: bundle.plan.staffDates.employmentStatus,
        programmeName: "Fast-Track VACS Staff Onboarding & Certification",
        assignedInstructorName: bundle.plan.assignedInstructorName || actorName,
      });
      if (res.ok) {
        await notifySaved(
          "Staff enrolled in Fast-Track training while preserving employment date and status."
        );
      } else {
        setBanner({ type: "error", text: res.data?.message || "Could not enroll in fast-track." });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleClearanceAction = async (
    action: "SUBMIT_FOR_CLEARANCE" | "APPROVE_DEPLOYMENT_CLEARANCE"
  ) => {
    setSaving(true);
    try {
      const res = await submitDeploymentClearanceWithFallback(learnerId, { action });
      if (res.ok) {
        await notifySaved(
          action === "SUBMIT_FOR_CLEARANCE"
            ? "Submitted to Registered Nurse & Super Admin for deployment clearance."
            : "Approved certification and field deployment clearance."
        );
      } else {
        setBanner({ type: "error", text: res.data?.message || "Clearance check incomplete." });
      }
    } finally {
      setSaving(false);
    }
  };

  const plan = bundle?.plan || null;
  const cert = bundle?.certification || null;
  const classes = bundle?.classAssignments || [];
  const exams = bundle?.scheduledExams || [];
  const timeline = bundle?.timelineEvents || [];
  const pendingPaceRequests = useMemo(
    () => (plan?.paceReviewRequests || []).filter((r) => r.status === "PENDING"),
    [plan?.paceReviewRequests]
  );

  if (loading && !bundle) {
    return (
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-8 text-center text-sm text-[#667085]">
        Loading individual learner profile and schedule...
      </div>
    );
  }

  if (!plan || !cert) {
    return (
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-3">
        <Button type="button" variant="outline" onClick={onBack} className="gap-1.5 text-xs">
          <ArrowLeft size={14} /> Back to Training Tracker
        </Button>
        <p className="text-sm text-[#991B1B] font-semibold">
          Could not load this learner&apos;s training plan.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5 font-sans">
      {/* Top Back Bar & Profile Summary */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#212E61] hover:text-[#86602B] cursor-pointer"
          >
            <ArrowLeft size={15} /> Back to Training Tracker
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-lg bg-[#EEF6F6] border border-[#A3C7CF] text-xs font-bold text-[#212E61]">
              {plan.learnerType === "STAFF" ? "Existing VACS Staff" : "Public Student"}
            </span>
            <span
              className={cn(
                "px-3 py-1 rounded-lg border text-xs font-bold",
                STATUS_BADGE_MAP[bundle.trainingStatus] || STATUS_BADGE_MAP.NOT_YET_STARTED
              )}
            >
              {TRAINING_STATUS_LABELS[bundle.trainingStatus]}
            </span>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-2 border-t border-[#E6EAF0]">
          <div className="space-y-1 min-w-0">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#212E61] truncate">
              {plan.fullName}
            </h2>
            <p className="text-xs sm:text-sm text-[#667085] flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>{plan.programmeName}</span>
              {plan.email && <span>&middot; {plan.email}</span>}
              <span>&middot; Instructor: {plan.assignedInstructorName || "Not assigned yet"}</span>
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-[#263044] pt-1 tabular-nums">
              <span>
                Pace: <strong className="text-[#86602B]">{PACE_LABELS[plan.learningPace]}</strong>
              </span>
              <span>
                Joined: <strong>{formatShortDate(getPrimaryJoiningDate(plan))}</strong>
              </span>
              <span>
                Training Start: <strong>{formatShortDate(getTrainingStartDate(plan))}</strong>
              </span>
              <span>
                Target Finish: <strong>{formatShortDate(getTargetCompletionDate(plan))}</strong>
              </span>
              <span>
                Progress: <strong className="text-[#065F46]">{bundle.progressPct}%</strong>
              </span>
            </div>
          </div>

          {/* Primary Individual Profile Actions */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              onClick={() => setPaceModalOpen(true)}
              className="h-10 px-4 rounded-xl text-xs font-bold gap-1.5 bg-[#212E61] hover:bg-[#19234B] text-white"
            >
              <Zap size={14} className="text-[#CEA663]" />
              ASSIGN LEARNING PACE
            </Button>
            <Button
              type="button"
              onClick={() => setClassModalOpen(true)}
              variant="outline"
              className="h-10 px-3.5 rounded-xl text-xs font-bold gap-1.5 border-[#212E61] text-[#212E61]"
            >
              <BookOpen size={14} />
              ASSIGN CLASS
            </Button>
            <Button
              type="button"
              onClick={() => {
                setExamForm((prev) => ({ ...prev, examType: "THEORY_EXAM" }));
                setExamModalOpen(true);
              }}
              variant="gold"
              className="h-10 px-3.5 rounded-xl text-xs font-bold gap-1.5"
            >
              <ClipboardCheck size={14} />
              SCHEDULE EXAMINATION
            </Button>
          </div>
        </div>

        {/* Secondary Action Strip */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E6EAF0]">
          <button
            type="button"
            onClick={() => setMaterialModalOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] text-xs font-semibold text-[#212E61] cursor-pointer"
          >
            Assign Learning Materials
          </button>
          <button
            type="button"
            onClick={() => {
              setExamForm((prev) => ({
                ...prev,
                examType: "PRACTICAL_CHECK",
                examTitle: "Practical Care Assessment",
              }));
              setExamModalOpen(true);
            }}
            className="px-3 py-1.5 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] text-xs font-semibold text-[#212E61] cursor-pointer"
          >
            Schedule Assessment
          </button>
          <button
            type="button"
            onClick={() => setDatesModalOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] text-xs font-semibold text-[#212E61] cursor-pointer"
          >
            Set Training Start &amp; Completion Dates
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab("history")}
            className="px-3 py-1.5 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] text-xs font-semibold text-[#212E61] cursor-pointer"
          >
            View Learning History
          </button>
          {plan.learnerType === "STAFF" && plan.learningPace !== "FAST_TRACK" && (
            <button
              type="button"
              disabled={saving}
              onClick={handleFastTrackEnroll}
              className="px-3 py-1.5 rounded-lg bg-[#FEF3C7] border border-[#FDE68A] hover:border-[#86602B] text-xs font-bold text-[#92400E] cursor-pointer"
            >
              Enroll in Fast-Track Caregiver Track
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div
          className={cn(
            "p-3.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-between gap-3",
            banner.type === "success"
              ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="cursor-pointer">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Pending Pace Review Requests from Learner */}
      {pendingPaceRequests.length > 0 && (
        <div className="bg-[#FEF3C7] border border-[#FDE68A] rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#92400E]">
            <ShieldAlert size={16} />
            <span>Learner Requested a Learning Pace Review ({pendingPaceRequests.length})</span>
          </div>
          {pendingPaceRequests.map((req) => (
            <div
              key={req.id}
              className="bg-white rounded-xl p-3 border border-[#FDE68A] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div>
                <p className="font-bold text-[#212E61]">
                  Requested: {PACE_LABELS[req.requestedPace]} (Currently {PACE_LABELS[req.currentPace]})
                </p>
                <p className="text-[#475569] mt-0.5">{req.reason}</p>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setPaceForm((prev) => ({
                    ...prev,
                    learningPace: req.requestedPace,
                    reason: `Approved learner request: ${req.reason}`,
                    resolvedReviewRequestId: req.id,
                  }));
                  setPaceModalOpen(true);
                }}
                className="h-9 px-3 rounded-lg text-xs font-bold shrink-0"
              >
                Review &amp; Assign Pace
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "overview", label: "Plan & Clearance", icon: UserCheck },
            { id: "classes", label: `Assigned Classes (${classes.length})`, icon: BookOpen },
            { id: "exams", label: `Examinations (${exams.length})`, icon: ClipboardCheck },
            { id: "dates", label: "Joining & Timeline Dates", icon: Calendar },
            { id: "history", label: `Learning History (${timeline.length})`, icon: History },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={cn(
                "inline-flex items-center gap-1.5 h-10 px-4 rounded-xl text-xs font-bold border transition-colors cursor-pointer",
                activeSubTab === tab.id
                  ? "bg-[#212E61] text-white border-[#212E61]"
                  : "bg-white text-[#263044] border-[#E6EAF0] hover:border-[#212E61]"
              )}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW + PACE HISTORY + FAST-TRACK CLEARANCE */}
      {activeSubTab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E6EAF0]">
              <h3 className="text-base font-bold text-[#212E61]">Individual Learning Pace Record</h3>
              <button
                type="button"
                onClick={() => setPaceModalOpen(true)}
                className="text-xs font-bold text-[#86602B] hover:underline cursor-pointer"
              >
                Change Pace
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                <p className="text-[#667085]">Current Pace</p>
                <p className="font-bold text-[#212E61] mt-0.5 text-sm">
                  {PACE_LABELS[plan.learningPace]}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                <p className="text-[#667085]">Assigned By</p>
                <p className="font-bold text-[#212E61] mt-0.5">
                  {plan.paceAssignedByName || "Default plan"}
                </p>
              </div>
            </div>
            <p className="text-xs text-[#475569]">
              <strong>Current rule:</strong> {PACE_DESCRIPTIONS[plan.learningPace]}
              {plan.learningPace === "CUSTOM"
                ? ` (${plan.customDaysPerModule ?? 3} days/module, ${plan.customWeeklyHours ?? 10} hrs/wk)`
                : ""}
            </p>
            {plan.paceChangeReason && (
              <p className="text-xs text-[#263044] bg-[#F7F8FA] p-3 rounded-xl border border-[#E6EAF0]">
                <strong>Last change note:</strong> {plan.paceChangeReason}
              </p>
            )}

            {plan.paceHistory && plan.paceHistory.length > 0 && (
              <div className="space-y-2 pt-2">
                <p className="text-xs font-bold text-[#212E61]">Pace Change History</p>
                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {plan.paceHistory.map((h) => (
                    <div
                      key={h.id}
                      className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs space-y-0.5"
                    >
                      <p className="font-bold text-[#212E61]">
                        {h.previousPace ? `${PACE_LABELS[h.previousPace]} → ` : "Assigned: "}
                        {PACE_LABELS[h.newPace]}
                      </p>
                      <p className="text-[#475569]">{h.reason}</p>
                      <p className="text-[11px] text-[#667085] tabular-nums">
                        By {h.assignedByName} · {formatDateTimeWat(h.assignedAtIso)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E6EAF0]">
              <div className="flex items-center gap-2">
                <ShieldCheck size={18} className="text-[#212E61]" />
                <h3 className="text-base font-bold text-[#212E61]">
                  Certification &amp; Deployment Clearance Gate
                </h3>
              </div>
              <span className="text-xs font-bold text-[#0F4C5C]">
                {plan.deploymentClearanceStatus.replace(/_/g, " ")}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2 text-xs">
              <p className="font-bold text-[#212E61]">
                {bundle.fastTrackGate.eligibilityLabel}
              </p>
              <p className="text-[#475569] tabular-nums">
                Completed Modules: <strong>{(cert.completedModuleIds || []).length}</strong> · Verified Shifts / Practicals:{" "}
                <strong>
                  {Math.max(
                    Number(cert.verifiedShiftsCount || 0),
                    (bundle.practicalBookings || []).filter((b: any) => b.status === "ATTENDED").length
                  )}
                </strong>
              </p>
              {bundle.fastTrackGate.missingRequirements.length > 0 && (
                <ul className="space-y-1 text-[#991B1B] pt-1">
                  {bundle.fastTrackGate.missingRequirements.map((req, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <ShieldAlert size={13} className="shrink-0 mt-0.5" />
                      <span>{req}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {plan.deploymentClearanceStatus === "NOT_SUBMITTED" && (
                <Button
                  type="button"
                  disabled={saving || !bundle.fastTrackGate.canSubmitForClearance}
                  onClick={() => handleClearanceAction("SUBMIT_FOR_CLEARANCE")}
                  className="h-10 px-4 rounded-xl text-xs font-bold"
                >
                  Submit for Certification &amp; Clearance
                </Button>
              )}
              {isRnOrSuper && plan.deploymentClearanceStatus !== "CLEARED" && (
                <Button
                  type="button"
                  variant="gold"
                  disabled={saving || !bundle.fastTrackGate.canSubmitForClearance}
                  onClick={() => handleClearanceAction("APPROVE_DEPLOYMENT_CLEARANCE")}
                  className="h-10 px-4 rounded-xl text-xs font-bold"
                >
                  Approve Final Deployment Clearance (RN / Super Admin)
                </Button>
              )}
            </div>

            {plan.assignedMaterials && plan.assignedMaterials.length > 0 && (
              <div className="pt-2 border-t border-[#E6EAF0] space-y-2">
                <p className="text-xs font-bold text-[#212E61]">Assigned Learning Materials</p>
                {plan.assignedMaterials.map((mat) => (
                  <div
                    key={mat.id}
                    className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs space-y-0.5"
                  >
                    <p className="font-bold text-[#212E61]">{mat.title}</p>
                    {mat.resourceNote && <p className="text-[#475569]">{mat.resourceNote}</p>}
                    <p className="text-[11px] text-[#667085]">
                      Added by {mat.assignedByName} · {formatShortDate(mat.assignedAtIso)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ASSIGNED CLASSES */}
      {activeSubTab === "classes" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E6EAF0]">
            <div>
              <h3 className="text-base font-bold text-[#212E61]">
                Individual Class Assignments for {plan.fullName}
              </h3>
              <p className="text-xs text-[#667085]">
                Rescheduling any class updates only {plan.fullName}&apos;s timetable.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => setClassModalOpen(true)}
              className="h-9 px-3.5 rounded-xl text-xs font-bold gap-1.5"
            >
              <BookOpen size={14} /> ASSIGN CLASS
            </Button>
          </div>

          {classes.length === 0 ? (
            <p className="text-xs text-[#667085] py-6 text-center">
              No individual classes assigned yet. Click ASSIGN CLASS above to schedule a lesson for this learner.
            </p>
          ) : (
            <div className="space-y-3">
              {classes.map((cls) => (
                <div
                  key={cls.id}
                  className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-[#212E61]">{cls.lessonTitle}</p>
                      <span className="px-2 py-0.5 rounded-md bg-white border border-[#E6EAF0] text-[11px] font-bold text-[#0F4C5C]">
                        {FORMAT_LABELS[cls.classFormat]}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-white border border-[#E6EAF0] text-[11px] font-bold text-[#263044]">
                        {cls.status}
                      </span>
                      {cls.bookingConfirmed && (
                        <span className="px-2 py-0.5 rounded-md bg-[#D1FAE5] border border-[#A7F3D0] text-[11px] font-bold text-[#065F46]">
                          Booking Confirmed
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#475569] tabular-nums">
                      Instructor: {cls.instructorName} · Opens: {formatShortDate(cls.availableDateIso)} · Start:{" "}
                      {formatShortDate(cls.startDateIso)}
                      {cls.dueDateIso ? ` · Due: ${formatShortDate(cls.dueDateIso)}` : ""}
                    </p>
                    <p className="text-xs text-[#667085]">{cls.completionRequirement}</p>
                    {cls.rescheduleHistory.length > 0 && (
                      <p className="text-[11px] text-[#86602B]">
                        Rescheduled {cls.rescheduleHistory.length} time(s) — last: {cls.rescheduleHistory[0].reason}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {cls.status !== "COMPLETED" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setRescheduleClassTarget(cls);
                          setClassRescheduleForm({
                            availableDateIso: cls.availableDateIso,
                            startDateIso: cls.startDateIso,
                            dueDateIso: cls.dueDateIso || "",
                            reason: "",
                          });
                        }}
                        className="h-9 px-3 rounded-lg text-xs font-bold gap-1"
                      >
                        <RefreshCw size={13} /> Reschedule Class
                      </Button>
                    )}
                    {cls.status !== "COMPLETED" && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={async () => {
                          setSaving(true);
                          await updateIndividualClassWithFallback(learnerId, cls.id, {
                            action: "COMPLETE",
                          });
                          setSaving(false);
                          await notifySaved(`Marked "${cls.lessonTitle}" as completed.`);
                        }}
                        className="h-9 px-3 rounded-lg text-xs font-bold"
                      >
                        Mark Complete
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: EXAMINATIONS */}
      {activeSubTab === "exams" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E6EAF0]">
            <div>
              <h3 className="text-base font-bold text-[#212E61]">
                Individual Scheduled Examinations ({exams.length})
              </h3>
              <p className="text-xs text-[#667085]">
                Only {plan.fullName} sees and accesses these scheduled examinations.
              </p>
            </div>
            <Button
              type="button"
              variant="gold"
              onClick={() => setExamModalOpen(true)}
              className="h-9 px-3.5 rounded-xl text-xs font-bold gap-1.5"
            >
              <ClipboardCheck size={14} /> SCHEDULE EXAMINATION
            </Button>
          </div>

          {exams.length === 0 ? (
            <p className="text-xs text-[#667085] py-6 text-center">
              No examinations scheduled yet for {plan.fullName}.
            </p>
          ) : (
            <div className="space-y-3">
              {exams.map((ex) => (
                <div
                  key={ex.id}
                  className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-[#212E61]">{ex.examTitle}</p>
                      <span className="px-2 py-0.5 rounded-md bg-white border border-[#E6EAF0] text-[11px] font-bold text-[#0F4C5C]">
                        {EXAM_TYPE_LABELS[ex.examType]}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-white border border-[#E6EAF0] text-[11px] font-bold text-[#263044]">
                        {ex.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#475569] tabular-nums">
                      Date: {formatShortDate(ex.examDate)} · Duration: {ex.durationMinutes} min · Pass Mark:{" "}
                      {ex.passMarkPct}% · Attempts: {ex.attemptsUsed}/{ex.attemptsAllowed} · Examiner: {ex.examinerName}
                    </p>
                    {ex.latestScorePct !== null && (
                      <p className="text-xs font-bold text-[#212E61] tabular-nums">
                        Score: {ex.latestScorePct}% ({ex.passed ? "PASSED" : "NOT PASSED"}) ·{" "}
                        {ex.resultPublished ? "Published to Learner" : "Awaiting Result Publication"}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setRescheduleExamTarget(ex);
                        setExamRescheduleForm({
                          examDate: ex.examDate,
                          openingTime: "09:00",
                          closingTime: "17:00",
                          reason: "",
                        });
                      }}
                      className="h-9 px-3 rounded-lg text-xs font-bold"
                    >
                      Reschedule
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleApproveRetake(ex.id)}
                      className="h-9 px-3 rounded-lg text-xs font-bold"
                    >
                      Approve Retake
                    </Button>
                    {!ex.resultPublished && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          setPublishResultTarget(ex);
                          setPublishForm({
                            scorePct: ex.latestScorePct ?? 88,
                            feedbackNote: "",
                          });
                        }}
                        className="h-9 px-3 rounded-lg text-xs font-bold"
                      >
                        Publish Result
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: JOINING & TRAINING DATES */}
      {activeSubTab === "dates" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E6EAF0]">
            <div>
              <h3 className="text-base font-bold text-[#212E61]">
                {plan.learnerType === "STAFF"
                  ? "Staff Employment & Training Timeline Dates"
                  : "Student Academy Joining & Training Timeline Dates"}
              </h3>
              <p className="text-xs text-[#667085]">
                Account creation dates never overwrite official joining, enrolment, or employment dates.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => setDatesModalOpen(true)}
              className="h-9 px-3.5 rounded-xl text-xs font-bold"
            >
              Edit Dates
            </Button>
          </div>

          {plan.learnerType === "PUBLIC" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs tabular-nums">
              {[
                ["Academy Registration Date", plan.studentDates.academyRegistrationDate],
                ["Academy Joining / Enrolment Date", plan.studentDates.academyJoiningDate],
                ["Programme Enrolment Date", plan.studentDates.programmeEnrolmentDate],
                ["Actual Training Start Date", plan.studentDates.actualTrainingStartDate],
                ["Expected Completion Date", plan.studentDates.expectedCompletionDate],
                ["Actual Completion Date", plan.studentDates.actualCompletionDate],
                ["Graduation / Certification Date", plan.studentDates.graduationDate],
              ].map(([label, val]) => (
                <div key={String(label)} className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                  <p className="text-[#667085]">{label}</p>
                  <p className="font-bold text-[#212E61] mt-1">{formatShortDate(val as string | null)}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs tabular-nums">
              {[
                ["VACS Employment Joining Date", plan.staffDates.vacsEmploymentJoiningDate],
                ["Academy Training Enrolment Date", plan.staffDates.academyEnrolmentDate],
                ["Training Start Date", plan.staffDates.trainingStartDate],
                ["Current Training Programme", plan.staffDates.currentTrainingProgramme || plan.programmeName],
                ["Field Deployment Date", plan.staffDates.fieldDeploymentDate],
                ["Employment Status", plan.staffDates.employmentStatus],
              ].map(([label, val]) => (
                <div key={String(label)} className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                  <p className="text-[#667085]">{label}</p>
                  <p className="font-bold text-[#212E61] mt-1">
                    {label === "Current Training Programme" || label === "Employment Status"
                      ? String(val || "Not set")
                      : formatShortDate(val as string | null)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: CHRONOLOGICAL LEARNING HISTORY */}
      {activeSubTab === "history" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#E6EAF0]">
            <History size={18} className="text-[#212E61]" />
            <h3 className="text-base font-bold text-[#212E61]">
              Chronological Learning &amp; Training Timeline
            </h3>
          </div>
          {timeline.length === 0 ? (
            <p className="text-xs text-[#667085] py-6 text-center">
              No individual timeline milestones recorded yet.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
              {timeline.map((evt) => (
                <div
                  key={evt.id}
                  className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-bold text-[#212E61]">{evt.title}</p>
                    <p className="text-[#475569] mt-0.5">{evt.description}</p>
                  </div>
                  <div className="text-right shrink-0 tabular-nums text-[11px] text-[#667085]">
                    <p className="font-semibold text-[#263044]">{evt.actorName}</p>
                    <p>{formatDateTimeWat(evt.occurredAtIso)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL: ASSIGN LEARNING PACE */}
      {paceModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAssignPace}
            className="bg-white rounded-2xl border border-[#E6EAF0] max-w-lg w-full p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E6EAF0]">
              <h3 className="text-lg font-bold text-[#212E61]">
                ASSIGN LEARNING PACE — {plan.fullName}
              </h3>
              <button type="button" onClick={() => setPaceModalOpen(false)} className="cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-[#667085]">
              Updates this learner&apos;s pace only. Completed lessons, assignments, and exam scores stay intact.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {PACE_OPTIONS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPaceForm((prev) => ({ ...prev, learningPace: p }))}
                  className={cn(
                    "p-3 rounded-xl border text-left text-xs transition-colors cursor-pointer",
                    paceForm.learningPace === p
                      ? "bg-[#212E61] text-white border-[#212E61]"
                      : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0] hover:border-[#212E61]"
                  )}
                >
                  <p className="font-bold">{PACE_LABELS[p]}</p>
                  <p className={cn("text-[11px] mt-0.5", paceForm.learningPace === p ? "text-white/80" : "text-[#667085]")}>
                    {PACE_DESCRIPTIONS[p]}
                  </p>
                </button>
              ))}
            </div>

            {paceForm.learningPace === "CUSTOM" && (
              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-bold text-[#212E61]">Days per module</span>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={paceForm.customDaysPerModule}
                    onChange={(e) =>
                      setPaceForm((p) => ({ ...p, customDaysPerModule: Number(e.target.value) }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-[#212E61]">Weekly study hours</span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={paceForm.customWeeklyHours}
                    onChange={(e) =>
                      setPaceForm((p) => ({ ...p, customWeeklyHours: Number(e.target.value) }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                  />
                </label>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-bold text-[#212E61]">Revised Target Completion Date</span>
                <input
                  type="date"
                  value={paceForm.revisedTargetCompletionDate}
                  onChange={(e) =>
                    setPaceForm((p) => ({ ...p, revisedTargetCompletionDate: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-[#212E61]">Assigned Instructor</span>
                <input
                  type="text"
                  value={paceForm.assignedInstructorName}
                  onChange={(e) =>
                    setPaceForm((p) => ({ ...p, assignedInstructorName: e.target.value }))
                  }
                  placeholder="Instructor name"
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-bold text-[#212E61]">Reason for pace assignment or change *</span>
              <textarea
                required
                rows={2}
                value={paceForm.reason}
                onChange={(e) => setPaceForm((p) => ({ ...p, reason: e.target.value }))}
                placeholder="Explain why this pace fits the learner..."
                className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setPaceModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save Individual Pace"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ASSIGN CLASS */}
      {classModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAssignClass}
            className="bg-white rounded-2xl border border-[#E6EAF0] max-w-lg w-full p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E6EAF0]">
              <h3 className="text-lg font-bold text-[#212E61]">ASSIGN CLASS — {plan.fullName}</h3>
              <button type="button" onClick={() => setClassModalOpen(false)} className="cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-bold text-[#212E61]">Course Module</span>
                <select
                  value={classForm.moduleId}
                  onChange={(e) => {
                    const c = TIERED_ACADEMY_COURSES.find((x) => x.id === e.target.value);
                    setClassForm((p) => ({
                      ...p,
                      moduleId: e.target.value,
                      lessonTitle: c?.title || p.lessonTitle,
                    }));
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                >
                  {TIERED_ACADEMY_COURSES.map((c) => (
                    <option key={c.id} value={c.id}>
                      Level {c.tierNumber} · {c.title}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-bold text-[#212E61]">Lesson Title</span>
                <input
                  type="text"
                  required
                  value={classForm.lessonTitle}
                  onChange={(e) => setClassForm((p) => ({ ...p, lessonTitle: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-bold text-[#212E61]">Class Format</span>
                  <select
                    value={classForm.classFormat}
                    onChange={(e) =>
                      setClassForm((p) => ({
                        ...p,
                        classFormat: e.target.value as IndividualClassFormat,
                      }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                  >
                    <option value="RECORDED">Recorded Lesson</option>
                    <option value="LIVE">Live Session</option>
                    <option value="INSTRUCTOR_LED">Instructor-Led</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-[#212E61]">Assigned Instructor</span>
                  <input
                    type="text"
                    required
                    value={classForm.instructorName}
                    onChange={(e) =>
                      setClassForm((p) => ({ ...p, instructorName: e.target.value }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="font-bold text-[#212E61]">Available Date</span>
                  <input
                    type="date"
                    required
                    value={classForm.availableDateIso}
                    onChange={(e) =>
                      setClassForm((p) => ({ ...p, availableDateIso: e.target.value }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-[#212E61]">Start Date</span>
                  <input
                    type="date"
                    required
                    value={classForm.startDateIso}
                    onChange={(e) => setClassForm((p) => ({ ...p, startDateIso: e.target.value }))}
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-[#212E61]">Due Date</span>
                  <input
                    type="date"
                    value={classForm.dueDateIso}
                    onChange={(e) => setClassForm((p) => ({ ...p, dueDateIso: e.target.value }))}
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-bold text-[#212E61]">Learning Material / Notes</span>
                <textarea
                  rows={2}
                  value={classForm.learningMaterial}
                  onChange={(e) =>
                    setClassForm((p) => ({ ...p, learningMaterial: e.target.value }))
                  }
                  placeholder="Study notes, video link, or workbook guidance..."
                  className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-bold text-[#212E61]">Completion Requirement</span>
                <input
                  type="text"
                  value={classForm.completionRequirement}
                  onChange={(e) =>
                    setClassForm((p) => ({ ...p, completionRequirement: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setClassModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Assign Class"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ASSIGN LEARNING MATERIAL */}
      {materialModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAssignMaterial}
            className="bg-white rounded-2xl border border-[#E6EAF0] max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E6EAF0]">
              <h3 className="text-base font-bold text-[#212E61]">Assign Learning Material</h3>
              <button type="button" onClick={() => setMaterialModalOpen(false)} className="cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-bold text-[#212E61]">Material Title</span>
                <input
                  type="text"
                  required
                  value={materialForm.title}
                  onChange={(e) => setMaterialForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. Vital Signs Bedside Checklist"
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-bold text-[#212E61]">Related Course Module</span>
                <select
                  value={materialForm.courseId}
                  onChange={(e) => setMaterialForm((p) => ({ ...p, courseId: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                >
                  {TIERED_ACADEMY_COURSES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-bold text-[#212E61]">Study Instructions / Resource Note</span>
                <textarea
                  rows={3}
                  value={materialForm.learningMaterial}
                  onChange={(e) =>
                    setMaterialForm((p) => ({ ...p, learningMaterial: e.target.value }))
                  }
                  className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setMaterialModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                Add Material
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: SCHEDULE EXAMINATION */}
      {examModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleScheduleExam}
            className="bg-white rounded-2xl border border-[#E6EAF0] max-w-lg w-full p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E6EAF0]">
              <h3 className="text-lg font-bold text-[#212E61]">
                SCHEDULE EXAMINATION — {plan.fullName}
              </h3>
              <button type="button" onClick={() => setExamModalOpen(false)} className="cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-bold text-[#212E61]">Course Level</span>
                  <select
                    value={examForm.tierId}
                    onChange={(e) => {
                      const t = ACADEMY_TIERS.find((x) => x.tierId === e.target.value);
                      setExamForm((p) => ({
                        ...p,
                        tierId: e.target.value as AcademyTierId,
                        examTitle: t ? `${t.shortName} Individual Examination` : p.examTitle,
                        passMarkPct: t?.passMarkPct || p.passMarkPct,
                      }));
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                  >
                    {ACADEMY_TIERS.map((t) => (
                      <option key={t.tierId} value={t.tierId}>
                        Level {t.tierNumber} · {t.shortName}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-[#212E61]">Examination Type</span>
                  <select
                    value={examForm.examType}
                    onChange={(e) =>
                      setExamForm((p) => ({ ...p, examType: e.target.value as IndividualExamType }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                  >
                    <option value="THEORY_EXAM">Theory Examination</option>
                    <option value="PRACTICAL_CHECK">Practical Skills Check</option>
                    <option value="ORAL_SBAR">Oral SBAR &amp; Nurse Call Check</option>
                    <option value="FINAL_CERTIFICATION">Final Certification Exam</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-bold text-[#212E61]">Examination Title</span>
                <input
                  type="text"
                  required
                  value={examForm.examTitle}
                  onChange={(e) => setExamForm((p) => ({ ...p, examTitle: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="font-bold text-[#212E61]">Exam Date</span>
                  <input
                    type="date"
                    required
                    value={examForm.examDate}
                    onChange={(e) => setExamForm((p) => ({ ...p, examDate: e.target.value }))}
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-[#212E61]">Opening Time</span>
                  <input
                    type="time"
                    value={examForm.openingTime}
                    onChange={(e) => setExamForm((p) => ({ ...p, openingTime: e.target.value }))}
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-[#212E61]">Closing Time</span>
                  <input
                    type="time"
                    value={examForm.closingTime}
                    onChange={(e) => setExamForm((p) => ({ ...p, closingTime: e.target.value }))}
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="font-bold text-[#212E61]">Duration (mins)</span>
                  <input
                    type="number"
                    min={10}
                    max={240}
                    value={examForm.durationMinutes}
                    onChange={(e) =>
                      setExamForm((p) => ({ ...p, durationMinutes: Number(e.target.value) }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-[#212E61]">Attempts Allowed</span>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={examForm.attemptsAllowed}
                    onChange={(e) =>
                      setExamForm((p) => ({ ...p, attemptsAllowed: Number(e.target.value) }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-[#212E61]">Pass Mark (%)</span>
                  <input
                    type="number"
                    min={50}
                    max={100}
                    value={examForm.passMarkPct}
                    onChange={(e) =>
                      setExamForm((p) => ({ ...p, passMarkPct: Number(e.target.value) }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-bold text-[#212E61]">Assigned Examiner / Instructor</span>
                <input
                  type="text"
                  required
                  value={examForm.examinerName}
                  onChange={(e) => setExamForm((p) => ({ ...p, examinerName: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-bold text-[#212E61]">Examination Instructions</span>
                <textarea
                  rows={2}
                  value={examForm.instructions}
                  onChange={(e) => setExamForm((p) => ({ ...p, instructions: e.target.value }))}
                  className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setExamModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="gold" disabled={saving}>
                {saving ? "Scheduling..." : "Schedule & Notify Learner"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: RESCHEDULE CLASS */}
      {rescheduleClassTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleRescheduleClass}
            className="bg-white rounded-2xl border border-[#E6EAF0] max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E6EAF0]">
              <h3 className="text-base font-bold text-[#212E61]">
                Reschedule Class — {rescheduleClassTarget.lessonTitle}
              </h3>
              <button
                type="button"
                onClick={() => setRescheduleClassTarget(null)}
                className="cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-bold text-[#212E61]">New Available Date</span>
                <input
                  type="date"
                  required
                  value={classRescheduleForm.availableDateIso}
                  onChange={(e) =>
                    setClassRescheduleForm((p) => ({ ...p, availableDateIso: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-bold text-[#212E61]">New Start Date</span>
                <input
                  type="date"
                  required
                  value={classRescheduleForm.startDateIso}
                  onChange={(e) =>
                    setClassRescheduleForm((p) => ({ ...p, startDateIso: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-bold text-[#212E61]">New Due Date</span>
                <input
                  type="date"
                  value={classRescheduleForm.dueDateIso}
                  onChange={(e) =>
                    setClassRescheduleForm((p) => ({ ...p, dueDateIso: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-bold text-[#212E61]">Reason for Reschedule</span>
                <input
                  type="text"
                  required
                  value={classRescheduleForm.reason}
                  onChange={(e) =>
                    setClassRescheduleForm((p) => ({ ...p, reason: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRescheduleClassTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                Save New Date
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: RESCHEDULE EXAM */}
      {rescheduleExamTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleRescheduleExam}
            className="bg-white rounded-2xl border border-[#E6EAF0] max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E6EAF0]">
              <h3 className="text-base font-bold text-[#212E61]">
                Reschedule Exam — {rescheduleExamTarget.examTitle}
              </h3>
              <button
                type="button"
                onClick={() => setRescheduleExamTarget(null)}
                className="cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-bold text-[#212E61]">New Exam Date</span>
                <input
                  type="date"
                  required
                  value={examRescheduleForm.examDate}
                  onChange={(e) =>
                    setExamRescheduleForm((p) => ({ ...p, examDate: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-bold text-[#212E61]">Opening Time</span>
                  <input
                    type="time"
                    value={examRescheduleForm.openingTime}
                    onChange={(e) =>
                      setExamRescheduleForm((p) => ({ ...p, openingTime: e.target.value }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-[#212E61]">Closing Time</span>
                  <input
                    type="time"
                    value={examRescheduleForm.closingTime}
                    onChange={(e) =>
                      setExamRescheduleForm((p) => ({ ...p, closingTime: e.target.value }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-bold text-[#212E61]">Reason</span>
                <input
                  type="text"
                  required
                  value={examRescheduleForm.reason}
                  onChange={(e) =>
                    setExamRescheduleForm((p) => ({ ...p, reason: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRescheduleExamTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                Save Exam Schedule
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: PUBLISH RESULT */}
      {publishResultTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handlePublishResult}
            className="bg-white rounded-2xl border border-[#E6EAF0] max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E6EAF0]">
              <h3 className="text-base font-bold text-[#212E61]">
                Publish Exam Result — {publishResultTarget.examTitle}
              </h3>
              <button
                type="button"
                onClick={() => setPublishResultTarget(null)}
                className="cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-bold text-[#212E61]">
                  Official Score (%) — Pass mark is {publishResultTarget.passMarkPct}%
                </span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  required
                  value={publishForm.scorePct}
                  onChange={(e) =>
                    setPublishForm((p) => ({ ...p, scorePct: Number(e.target.value) }))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-bold text-[#212E61]">Examiner Feedback Note</span>
                <textarea
                  rows={2}
                  value={publishForm.feedbackNote}
                  onChange={(e) =>
                    setPublishForm((p) => ({ ...p, feedbackNote: e.target.value }))
                  }
                  className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPublishResultTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                Publish &amp; Lock Result
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: EDIT DATES */}
      {datesModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveDates}
            className="bg-white rounded-2xl border border-[#E6EAF0] max-w-2xl w-full p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E6EAF0]">
              <h3 className="text-lg font-bold text-[#212E61]">
                Joining &amp; Training Timeline Dates — {plan.fullName}
              </h3>
              <button type="button" onClick={() => setDatesModalOpen(false)} className="cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-bold text-[#212E61]">Programme</span>
                <input
                  type="text"
                  value={datesForm.programmeName}
                  onChange={(e) => setDatesForm((p) => ({ ...p, programmeName: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-[#212E61]">Assigned Instructor</span>
                <input
                  type="text"
                  value={datesForm.assignedInstructorName}
                  onChange={(e) =>
                    setDatesForm((p) => ({ ...p, assignedInstructorName: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                />
              </label>

              {plan.learnerType === "PUBLIC" ? (
                <>
                  <label className="space-y-1">
                    <span className="font-bold text-[#212E61]">Academy Registration Date</span>
                    <input
                      type="date"
                      value={datesForm.academyRegistrationDate}
                      onChange={(e) =>
                        setDatesForm((p) => ({ ...p, academyRegistrationDate: e.target.value }))
                      }
                      className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#212E61]">Academy Joining / Enrolment Date</span>
                    <input
                      type="date"
                      value={datesForm.academyJoiningDate}
                      onChange={(e) =>
                        setDatesForm((p) => ({ ...p, academyJoiningDate: e.target.value }))
                      }
                      className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#212E61]">Programme Enrolment Date</span>
                    <input
                      type="date"
                      value={datesForm.programmeEnrolmentDate}
                      onChange={(e) =>
                        setDatesForm((p) => ({ ...p, programmeEnrolmentDate: e.target.value }))
                      }
                      className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#212E61]">Actual Training Start Date</span>
                    <input
                      type="date"
                      value={datesForm.actualTrainingStartDate}
                      onChange={(e) =>
                        setDatesForm((p) => ({ ...p, actualTrainingStartDate: e.target.value }))
                      }
                      className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#212E61]">Expected Completion Date</span>
                    <input
                      type="date"
                      value={datesForm.expectedCompletionDate}
                      onChange={(e) =>
                        setDatesForm((p) => ({ ...p, expectedCompletionDate: e.target.value }))
                      }
                      className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#212E61]">Actual Completion Date</span>
                    <input
                      type="date"
                      value={datesForm.actualCompletionDate}
                      onChange={(e) =>
                        setDatesForm((p) => ({ ...p, actualCompletionDate: e.target.value }))
                      }
                      className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#212E61]">Graduation / Certification Date</span>
                    <input
                      type="date"
                      value={datesForm.graduationDate}
                      onChange={(e) =>
                        setDatesForm((p) => ({ ...p, graduationDate: e.target.value }))
                      }
                      className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                    />
                  </label>
                </>
              ) : (
                <>
                  <label className="space-y-1">
                    <span className="font-bold text-[#212E61]">VACS Employment Joining Date</span>
                    <input
                      type="date"
                      value={datesForm.vacsEmploymentJoiningDate}
                      onChange={(e) =>
                        setDatesForm((p) => ({ ...p, vacsEmploymentJoiningDate: e.target.value }))
                      }
                      className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#212E61]">Academy Training Enrolment Date</span>
                    <input
                      type="date"
                      value={datesForm.academyEnrolmentDate}
                      onChange={(e) =>
                        setDatesForm((p) => ({ ...p, academyEnrolmentDate: e.target.value }))
                      }
                      className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#212E61]">Training Start Date</span>
                    <input
                      type="date"
                      value={datesForm.trainingStartDate}
                      onChange={(e) =>
                        setDatesForm((p) => ({ ...p, trainingStartDate: e.target.value }))
                      }
                      className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#212E61]">Expected Completion Date</span>
                    <input
                      type="date"
                      value={datesForm.expectedCompletionDate}
                      onChange={(e) =>
                        setDatesForm((p) => ({ ...p, expectedCompletionDate: e.target.value }))
                      }
                      className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#212E61]">Field Deployment Date</span>
                    <input
                      type="date"
                      value={datesForm.fieldDeploymentDate}
                      onChange={(e) =>
                        setDatesForm((p) => ({ ...p, fieldDeploymentDate: e.target.value }))
                      }
                      className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#212E61]">Employment Status</span>
                    <select
                      value={datesForm.employmentStatus}
                      onChange={(e) =>
                        setDatesForm((p) => ({
                          ...p,
                          employmentStatus: e.target.value as StaffEmploymentStatus,
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                    >
                      <option value="ACTIVE">Active</option>
                      <option value="ON_PROBATION">On Probation</option>
                      <option value="DEPLOYED">Deployed</option>
                      <option value="ON_LEAVE">On Leave</option>
                      <option value="SUSPENDED">Suspended</option>
                      <option value="INACTIVE">Inactive</option>
                    </select>
                  </label>
                </>
              )}
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-bold text-[#212E61]">Audit Reason for Date Change *</span>
              <input
                type="text"
                required
                value={datesForm.reason}
                onChange={(e) => setDatesForm((p) => ({ ...p, reason: e.target.value }))}
                placeholder="Reason for setting or correcting dates"
                className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
              />
            </label>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDatesModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                Save Timeline Dates
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
