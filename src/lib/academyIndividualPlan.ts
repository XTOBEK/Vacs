import type {
  AcademyTierId,
  AcademyUserType,
  TieredAcademyCourse,
  UserCertificationRecord,
} from "./academyTieredCurriculum";

export type IndividualLearningPace =
  | "FAST_TRACK"
  | "STANDARD"
  | "EXTENDED"
  | "CUSTOM"
  | "UNLIMITED";

export type IndividualClassFormat =
  | "RECORDED"
  | "LIVE"
  | "INSTRUCTOR_LED";

export type IndividualClassStatus =
  | "SCHEDULED"
  | "AVAILABLE"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "RESCHEDULED"
  | "CANCELLED";

export type IndividualExamType =
  | "THEORY_EXAM"
  | "PRACTICAL_CHECK"
  | "ORAL_SBAR"
  | "FINAL_CERTIFICATION";

export type IndividualExamStatus =
  | "SCHEDULED"
  | "OPEN"
  | "SUBMITTED"
  | "GRADED"
  | "RESCHEDULED"
  | "CANCELLED";

export type TrainingTrackerStatus =
  | "NOT_YET_STARTED"
  | "CURRENTLY_TRAINING"
  | "COMPLETED"
  | "OVERDUE"
  | "AWAITING_EXAMINATION";

export type StaffEmploymentStatus =
  | "ACTIVE"
  | "ON_PROBATION"
  | "ON_LEAVE"
  | "SUSPENDED"
  | "DEPLOYED"
  | "INACTIVE";

export interface PaceChangeRecord {
  id: string;
  assignedAtIso: string;
  assignedByUid: string;
  assignedByName: string;
  previousPace: IndividualLearningPace | null;
  newPace: IndividualLearningPace;
  customDaysPerModule?: number | null;
  customWeeklyHours?: number | null;
  reason: string;
  revisedTargetCompletionDate: string | null;
}

export interface PaceReviewRequest {
  id: string;
  learnerId: string;
  learnerName: string;
  currentPace: IndividualLearningPace;
  requestedPace: IndividualLearningPace;
  reason: string;
  status: "PENDING" | "APPROVED" | "DECLINED";
  requestedAtIso: string;
  reviewedByName?: string | null;
  reviewedAtIso?: string | null;
  reviewerNote?: string | null;
}

export interface StudentTrainingDates {
  academyRegistrationDate: string | null;
  academyJoiningDate: string | null;
  programmeEnrolmentDate: string | null;
  actualTrainingStartDate: string | null;
  expectedCompletionDate: string | null;
  actualCompletionDate: string | null;
  graduationDate: string | null;
}

export interface StaffTrainingDates {
  vacsEmploymentJoiningDate: string | null;
  academyEnrolmentDate: string | null;
  trainingStartDate: string | null;
  currentTrainingProgramme: string | null;
  certificationDates: Record<string, string>;
  fieldDeploymentDate: string | null;
  employmentStatus: StaffEmploymentStatus;
}

export interface ClassRescheduleEntry {
  rescheduledAtIso: string;
  rescheduledByName: string;
  previousStartDateIso: string | null;
  newStartDateIso: string | null;
  previousDueDateIso: string | null;
  newDueDateIso: string | null;
  reason: string;
}

export interface IndividualClassAssignment {
  id: string;
  learnerId: string;
  learnerName: string;
  learnerType: AcademyUserType;
  courseId: string;
  tierId: AcademyTierId;
  moduleId: string;
  lessonTitle: string;
  instructorId: string;
  instructorName: string;
  classFormat: IndividualClassFormat;
  learningMaterial: string;
  availableDateIso: string;
  startDateIso: string;
  dueDateIso: string | null;
  completionRequirement: string;
  status: IndividualClassStatus;
  bookingConfirmed?: boolean;
  bookingSlot?: string | null;
  bookingNotes?: string | null;
  completedAtIso?: string | null;
  rescheduleHistory: ClassRescheduleEntry[];
  assignedByUid: string;
  assignedByName: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ExamAttemptSubmission {
  attemptId: string;
  attemptNumber: number;
  submittedAtIso: string;
  submittedAtWat?: string;
  answers?: Record<string, string>;
  scorePct: number | null;
  passed: boolean | null;
  locked: boolean;
  gradedByName?: string | null;
  gradedAtIso?: string | null;
  feedbackNote?: string | null;
}

export interface ExamRescheduleEntry {
  rescheduledAtIso: string;
  rescheduledByName: string;
  previousExamDate: string;
  newExamDate: string;
  previousOpeningTimeIso: string;
  newOpeningTimeIso: string;
  previousClosingTimeIso: string;
  newClosingTimeIso: string;
  reason: string;
}

export interface IndividualScheduledExam {
  id: string;
  learnerId: string;
  learnerName: string;
  learnerType: AcademyUserType;
  courseId: string;
  tierId: AcademyTierId;
  moduleId: string;
  examTitle: string;
  examType: IndividualExamType;
  examDate: string;
  openingTimeIso: string;
  closingTimeIso: string;
  durationMinutes: number;
  attemptsAllowed: number;
  attemptsUsed: number;
  passMarkPct: number;
  instructions: string;
  examinerId: string;
  examinerName: string;
  eligibilityVerified: boolean;
  eligibilityNote?: string | null;
  status: IndividualExamStatus;
  resultPublished: boolean;
  latestScorePct: number | null;
  passed: boolean | null;
  retakeApprovedBy?: string | null;
  retakeApprovedAtIso?: string | null;
  attemptHistory: ExamAttemptSubmission[];
  rescheduleHistory: ExamRescheduleEntry[];
  assignedByUid: string;
  assignedByName: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface AcademyTimelineEvent {
  id: string;
  learnerId: string;
  eventType:
    | "JOINED_ACADEMY"
    | "PROGRAMME_ENROLLED"
    | "TRAINING_STARTED"
    | "DATES_UPDATED"
    | "PACE_ASSIGNED"
    | "PACE_CHANGED"
    | "PACE_REVIEW_REQUESTED"
    | "CLASS_ASSIGNED"
    | "CLASS_RESCHEDULED"
    | "CLASS_COMPLETED"
    | "MATERIAL_ASSIGNED"
    | "EXAM_SCHEDULED"
    | "EXAM_RESCHEDULED"
    | "EXAM_SUBMITTED"
    | "EXAM_RETAKE_APPROVED"
    | "EXAM_RESULT_PUBLISHED"
    | "CERTIFICATE_EARNED"
    | "DEPLOYMENT_CLEARANCE_SUBMITTED"
    | "FAST_TRACK_ENROLLED";
  title: string;
  description: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  occurredAtIso: string;
  metadata?: Record<string, any>;
}

export interface LearnerIndividualPlanProfile {
  userId: string;
  fullName: string;
  email?: string | null;
  learnerType: AcademyUserType;
  programmeName: string;
  learningPace: IndividualLearningPace;
  customDaysPerModule?: number | null;
  customWeeklyHours?: number | null;
  paceAssignedAtIso: string | null;
  paceAssignedByName: string | null;
  paceChangeReason: string | null;
  paceHistory: PaceChangeRecord[];
  paceReviewRequests: PaceReviewRequest[];
  assignedInstructorId: string | null;
  assignedInstructorName: string | null;
  studentDates: StudentTrainingDates;
  staffDates: StaffTrainingDates;
  certificateEligibilityStatus:
    | "IN_PROGRESS"
    | "AWAITING_PRACTICAL_SHIFTS"
    | "AWAITING_RN_CLEARANCE"
    | "ELIGIBLE"
    | "CERTIFIED";
  deploymentClearanceStatus:
    | "NOT_SUBMITTED"
    | "PENDING_RN_OR_ADMIN"
    | "CLEARED"
    | "HOLD";
  deploymentSubmittedAtIso?: string | null;
  deploymentSubmittedByName?: string | null;
  deploymentClearedAtIso?: string | null;
  deploymentClearedByName?: string | null;
  assignedMaterials: {
    id: string;
    title: string;
    courseId: string;
    resourceNote: string;
    assignedAtIso: string;
    assignedByName: string;
  }[];
  updatedAtIso: string;
}

export const PACE_LABELS: Record<IndividualLearningPace, string> = {
  STANDARD: "1 Chapter / Day (Default)",
  FAST_TRACK: "5 Chapters / Day (Fast Pace)",
  UNLIMITED: "Unlimited Pace (Self-Paced)",
  EXTENDED: "Extended Review Pace",
  CUSTOM: "Custom Pace",
};

export const PACE_DESCRIPTIONS: Record<IndividualLearningPace, string> = {
  STANDARD: "Default daily habit: 1 new chapter unlocks each day.",
  FAST_TRACK: "Focused pace: up to 5 new chapters unlock each day.",
  UNLIMITED: "No daily chapter limit inside your unlocked level.",
  EXTENDED: "Extra study time for learners who need a slower pace.",
  CUSTOM: "Personal timetable set by the Head of Academy.",
};

export const PACE_DEFAULT_DAYS: Record<IndividualLearningPace, number> = {
  FAST_TRACK: 0,
  STANDARD: 1,
  UNLIMITED: 0,
  EXTENDED: 2,
  CUSTOM: 1,
};

export const TRAINING_STATUS_LABELS: Record<TrainingTrackerStatus, string> = {
  NOT_YET_STARTED: "Not yet started",
  CURRENTLY_TRAINING: "Currently training",
  COMPLETED: "Completed",
  OVERDUE: "Overdue",
  AWAITING_EXAMINATION: "Awaiting examination",
};

export const TRAINING_FILTER_OPTIONS: {
  id: string;
  label: string;
}[] = [
  { id: "ALL", label: "All Learners" },
  { id: "STUDENTS", label: "Students" },
  { id: "STAFF", label: "Existing VACS staff" },
  { id: "STANDARD", label: "1 Chapter / Day" },
  { id: "FAST_TRACK", label: "5 Chapters / Day" },
  { id: "UNLIMITED", label: "Unlimited Pace" },
  { id: "EXTENDED", label: "Extended" },
  { id: "CUSTOM", label: "Custom" },
  { id: "NOT_YET_STARTED", label: "Not yet started" },
  { id: "CURRENTLY_TRAINING", label: "Currently training" },
  { id: "COMPLETED", label: "Completed" },
  { id: "OVERDUE", label: "Overdue" },
  { id: "AWAITING_EXAMINATION", label: "Awaiting examination" },
];

export function formatShortDate(isoOrDate?: string | null): string {
  if (!isoOrDate) return "Not set";
  const clean = String(isoOrDate).trim();
  if (!clean) return "Not set";
  const d = new Date(clean);
  if (Number.isNaN(d.getTime())) return clean.slice(0, 10);
  return d.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatDateTimeWat(iso?: string | null): string {
  if (!iso) return "Not set";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-NG", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function normalizeLearningPace(
  raw?: string | null,
  legacyStudyPace?: string | null
): IndividualLearningPace {
  const norm = String(raw || "")
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  const legacyNorm = String(legacyStudyPace || "")
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  if (norm === "UNLIMITED" || norm === "UNLIMITED_PACE" || legacyNorm === "UNLIMITED_PACE") {
    return "UNLIMITED";
  }
  if (
    norm === "FAST_TRACK" ||
    norm === "FASTTRACK" ||
    norm === "EXPRESS_TWO_DAY" ||
    norm === "FIVE_CHAPTERS_DAY" ||
    legacyNorm === "FIVE_CHAPTERS_DAY" ||
    legacyNorm === "EXPRESS_TWO_DAY"
  ) {
    return "FAST_TRACK";
  }
  if (norm === "EXTENDED") return "EXTENDED";
  if (norm === "CUSTOM") return "CUSTOM";
  return "STANDARD";
}

export function createDefaultIndividualPlan(params: {
  userId: string;
  fullName?: string;
  email?: string | null;
  learnerType?: AcademyUserType;
  legacyStudyPace?: string | null;
  programmeName?: string | null;
  existingStaffJoinDate?: string | null;
  employmentStatus?: StaffEmploymentStatus;
}): LearnerIndividualPlanProfile {
  const learnerType: AcademyUserType =
    params.learnerType === "PUBLIC" ? "PUBLIC" : "STAFF";
  const pace = normalizeLearningPace(null, params.legacyStudyPace);
  const nowIso = new Date().toISOString();

  return {
    userId: params.userId,
    fullName: params.fullName || params.userId,
    email: params.email || null,
    learnerType,
    programmeName:
      params.programmeName ||
      (learnerType === "STAFF"
        ? "VACS Staff Caregiver Certification Track"
        : "VACS Caregiver Certification Programme (Levels 1–4)"),
    learningPace: pace,
    customDaysPerModule: pace === "CUSTOM" ? 3 : null,
    customWeeklyHours: pace === "FAST_TRACK" ? 18 : pace === "EXTENDED" ? 6 : 10,
    paceAssignedAtIso: null,
    paceAssignedByName: null,
    paceChangeReason: null,
    paceHistory: [],
    paceReviewRequests: [],
    assignedInstructorId: null,
    assignedInstructorName: null,
    studentDates: {
      academyRegistrationDate: null,
      academyJoiningDate: null,
      programmeEnrolmentDate: null,
      actualTrainingStartDate: null,
      expectedCompletionDate: null,
      actualCompletionDate: null,
      graduationDate: null,
    },
    staffDates: {
      vacsEmploymentJoiningDate: params.existingStaffJoinDate || null,
      academyEnrolmentDate: null,
      trainingStartDate: null,
      currentTrainingProgramme:
        learnerType === "STAFF"
          ? params.programmeName || "Caregiver Rank & Compliance Track"
          : null,
      certificationDates: {},
      fieldDeploymentDate: null,
      employmentStatus: params.employmentStatus || "ACTIVE",
    },
    certificateEligibilityStatus: "IN_PROGRESS",
    deploymentClearanceStatus: "NOT_SUBMITTED",
    assignedMaterials: [],
    updatedAtIso: nowIso,
  };
}

export function getPrimaryJoiningDate(
  plan: LearnerIndividualPlanProfile
): string | null {
  if (plan.learnerType === "STAFF") {
    return (
      plan.staffDates.academyEnrolmentDate ||
      plan.staffDates.vacsEmploymentJoiningDate ||
      null
    );
  }
  return (
    plan.studentDates.academyJoiningDate ||
    plan.studentDates.programmeEnrolmentDate ||
    plan.studentDates.academyRegistrationDate ||
    null
  );
}

export function getTrainingStartDate(
  plan: LearnerIndividualPlanProfile
): string | null {
  return plan.learnerType === "STAFF"
    ? plan.staffDates.trainingStartDate
    : plan.studentDates.actualTrainingStartDate;
}

export function getTargetCompletionDate(
  plan: LearnerIndividualPlanProfile
): string | null {
  return plan.studentDates.expectedCompletionDate || null;
}

export function calculateLessonUnlockForLearner(params: {
  course: TieredAcademyCourse;
  cert: Partial<UserCertificationRecord> | null;
  plan: LearnerIndividualPlanProfile | null;
  classAssignments: IndividualClassAssignment[];
  nowMs?: number;
}): {
  unlocked: boolean;
  reason: string;
  availableFromIso: string | null;
  dueDateIso: string | null;
  assignment: IndividualClassAssignment | null;
  completed: boolean;
} {
  const nowMs = params.nowMs ?? Date.now();
  const completedSet = new Set<string>(params.cert?.completedModuleIds || []);
  const passedTiers = new Set<string>(params.cert?.passedTiers || []);
  const isCompleted =
    completedSet.has(params.course.id) || passedTiers.has(params.course.tierId);

  const assignment =
    params.classAssignments
      .filter(
        (a) =>
          a.learnerId === params.cert?.userId &&
          (a.moduleId === params.course.id || a.courseId === params.course.id) &&
          a.status !== "CANCELLED"
      )
      .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso))[0] || null;

  if (isCompleted || assignment?.status === "COMPLETED") {
    return {
      unlocked: true,
      reason: "Completed",
      availableFromIso: assignment?.availableDateIso || null,
      dueDateIso: assignment?.dueDateIso || null,
      assignment,
      completed: true,
    };
  }

  if (assignment) {
    const availMs = Date.parse(assignment.availableDateIso);
    if (!Number.isNaN(availMs) && nowMs < availMs) {
      return {
        unlocked: false,
        reason: `Opens on ${formatShortDate(assignment.availableDateIso)}`,
        availableFromIso: assignment.availableDateIso,
        dueDateIso: assignment.dueDateIso,
        assignment,
        completed: false,
      };
    }
    return {
      unlocked: true,
      reason:
        assignment.classFormat === "LIVE"
          ? "Live class assigned"
          : assignment.classFormat === "INSTRUCTOR_LED"
          ? "Instructor-led class assigned"
          : "Assigned to your learning plan",
      availableFromIso: assignment.availableDateIso,
      dueDateIso: assignment.dueDateIso,
      assignment,
      completed: false,
    };
  }

  if (params.cert?.subjectUnlockOverrides?.[params.course.id]) {
    return {
      unlocked: true,
      reason: "Unlocked by Head of Academy",
      availableFromIso: null,
      dueDateIso: null,
      assignment: null,
      completed: false,
    };
  }

  const paidLevels = new Set(params.cert?.paidLevels || []);
  const tierPaid =
    paidLevels.has(params.course.tierNumber) ||
    params.plan?.learnerType === "STAFF";

  if (!tierPaid && params.course.orderIndex > 1) {
    return {
      unlocked: false,
      reason: "Awaiting class assignment or level enrolment",
      availableFromIso: null,
      dueDateIso: null,
      assignment: null,
      completed: false,
    };
  }

  if (params.course.orderIndex === 1 && params.course.tierNumber === 1) {
    const startIso = params.plan ? getTrainingStartDate(params.plan) : null;
    if (startIso) {
      const startMs = Date.parse(startIso);
      if (!Number.isNaN(startMs) && nowMs < startMs) {
        return {
          unlocked: false,
          reason: `Starts on ${formatShortDate(startIso)}`,
          availableFromIso: startIso,
          dueDateIso: null,
          assignment: null,
          completed: false,
        };
      }
    }
    if (params.plan?.learnerType === "STAFF" || paidLevels.has(1)) {
      return {
        unlocked: true,
        reason: "Open in your starting learning plan",
        availableFromIso: startIso,
        dueDateIso: null,
        assignment: null,
        completed: false,
      };
    }
  }

  return {
    unlocked: false,
    reason: "Not yet assigned to your individual schedule",
    availableFromIso: null,
    dueDateIso: null,
    assignment: null,
    completed: false,
  };
}

export function deriveIndividualProgressPct(params: {
  cert: Partial<UserCertificationRecord> | null;
  classAssignments: IndividualClassAssignment[];
  totalCatalogCourses?: number;
}): number {
  const completedCount = (params.cert?.completedModuleIds || []).length;
  const activeAssignments = params.classAssignments.filter(
    (a) => a.status !== "CANCELLED"
  );
  if (activeAssignments.length > 0) {
    const completedIds = new Set(params.cert?.completedModuleIds || []);
    const doneAssigned = activeAssignments.filter(
      (a) => a.status === "COMPLETED" || completedIds.has(a.moduleId)
    ).length;
    const totalTarget = Math.max(activeAssignments.length, completedCount);
    if (totalTarget > 0) {
      return Math.min(100, Math.round((Math.max(doneAssigned, completedCount) / Math.max(params.totalCatalogCourses || 16, activeAssignments.length)) * 100));
    }
  }
  const denom = Math.max(1, params.totalCatalogCourses || 16);
  return Math.min(100, Math.round((completedCount / denom) * 100));
}

export function deriveTrainingTrackerStatus(params: {
  cert: Partial<UserCertificationRecord> | null;
  plan: LearnerIndividualPlanProfile;
  classAssignments: IndividualClassAssignment[];
  scheduledExams: IndividualScheduledExam[];
  nowMs?: number;
}): TrainingTrackerStatus {
  const nowMs = params.nowMs ?? Date.now();
  const completedModules = (params.cert?.completedModuleIds || []).length;
  const passedTiers = (params.cert?.passedTiers || []).length;
  const startDate = getTrainingStartDate(params.plan);
  const targetDate = getTargetCompletionDate(params.plan);
  const actualDoneDate = params.plan.studentDates.actualCompletionDate;

  const hasAwaitingExam = params.scheduledExams.some(
    (e) =>
      e.status === "SCHEDULED" ||
      e.status === "OPEN" ||
      e.status === "RESCHEDULED" ||
      (e.status === "SUBMITTED" && !e.resultPublished)
  );
  if (hasAwaitingExam) {
    return "AWAITING_EXAMINATION";
  }

  if (
    actualDoneDate ||
    passedTiers >= 4 ||
    params.plan.certificateEligibilityStatus === "CERTIFIED"
  ) {
    return "COMPLETED";
  }

  const overdueAssignment = params.classAssignments.some((a) => {
    if (a.status === "COMPLETED" || a.status === "CANCELLED") return false;
    if (!a.dueDateIso) return false;
    const dueMs = Date.parse(a.dueDateIso);
    return !Number.isNaN(dueMs) && nowMs > dueMs + 24 * 3600 * 1000;
  });

  if (overdueAssignment) return "OVERDUE";

  if (targetDate) {
    const targetMs = Date.parse(targetDate);
    if (!Number.isNaN(targetMs) && nowMs > targetMs + 24 * 3600 * 1000) {
      return "OVERDUE";
    }
  }

  const hasStartedDate = Boolean(startDate && Date.parse(startDate) <= nowMs);
  if (
    completedModules > 0 ||
    passedTiers > 0 ||
    hasStartedDate ||
    params.classAssignments.some((a) => a.status === "IN_PROGRESS" || a.status === "AVAILABLE")
  ) {
    return "CURRENTLY_TRAINING";
  }

  return "NOT_YET_STARTED";
}

export function evaluateFastTrackCertificationGate(params: {
  cert: Partial<UserCertificationRecord> | null;
  plan: LearnerIndividualPlanProfile;
  scheduledExams: IndividualScheduledExam[];
  practicalAttendedCount: number;
}): {
  canSubmitForClearance: boolean;
  canApproveDeployment: boolean;
  missingRequirements: string[];
  eligibilityLabel: string;
} {
  const missing: string[] = [];
  const completedCount = (params.cert?.completedModuleIds || []).length;
  const passedTiers = new Set(params.cert?.passedTiers || []);
  const publishedPassedExam = params.scheduledExams.some(
    (e) => e.resultPublished && e.passed === true
  );
  const shiftsCount = Number(params.cert?.verifiedShiftsCount || 0);

  if (completedCount < 4) {
    missing.push("Finish all mandatory Level 1 core lessons (4 minimum)");
  }
  if (!passedTiers.has("TIER_1") && !publishedPassedExam) {
    missing.push("Pass an official Academy examination with published result");
  }
  if (params.practicalAttendedCount < 1 && shiftsCount < 1) {
    missing.push("Complete at least 1 practical skills check or verified shift");
  }

  const hasDeploymentApproval =
    params.plan.deploymentClearanceStatus === "CLEARED" ||
    Boolean(params.cert?.tier3PromotionApproved) ||
    Boolean(params.cert?.rnSignOffTier4);

  if (!hasDeploymentApproval) {
    missing.push("RN Supervisor or Super Admin deployment clearance required");
  }

  const canSubmitForClearance =
    completedCount >= 4 && (passedTiers.has("TIER_1") || publishedPassedExam);

  return {
    canSubmitForClearance,
    canApproveDeployment: missing.length === 0,
    missingRequirements: missing,
    eligibilityLabel:
      missing.length === 0
        ? "Cleared for Certification & Deployment"
        : canSubmitForClearance
        ? "Ready to Submit for RN / Super Admin Clearance"
        : "In Training — Mandatory Requirements Pending",
  };
}
