export type ProgrammeCode = "HCA" | "PCA" | "SCA_I" | "SCA_II";

export type LearnerLifecycleStage =
  | "STUDENT"
  | "TRAINING_GRADUATE"
  | "CERTIFICATE_HOLDER"
  | "ACTIVE_VACS_STAFF";

export type ProgrammeCertificationScope =
  | "VACS_INTERNAL_ONLY"
  | "EXTERNAL_NON_MEDICAL"
  | "STATE_COORDINATOR_AWARD";

export interface ProgrammePolicyRule {
  code: ProgrammeCode;
  name: string;
  shortName: string;
  tierId: "TIER_1" | "TIER_2" | "TIER_3" | "TIER_4";
  scope: ProgrammeCertificationScope;
  scopeLabel: string;
  restrictionNotice: string;
  prerequisites: ProgrammeCode[];
  minCourseCompletionPct: number;
  minAssessmentScorePct: number;
  minAttendancePct: number;
  minFieldHours: number;
  minVerifiedShifts: number;
  requiresRnApproval: boolean;
  requiresManagementRelease: boolean;
  requiresSuperAdminAuth: boolean;
  recognizesStateCoordinatorAppointment: boolean;
  description: string;
}

export const DEFAULT_PROGRAMME_POLICIES: Record<ProgrammeCode, ProgrammePolicyRule> = {
  HCA: {
    code: "HCA",
    name: "Home Care Assistant",
    shortName: "HCA",
    tierId: "TIER_2",
    scope: "VACS_INTERNAL_ONLY",
    scopeLabel: "VACS supervision only",
    restrictionNotice: "Valid within VACS supervision only. Not valid outside VACS.",
    prerequisites: [],
    minCourseCompletionPct: 100,
    minAssessmentScorePct: 80,
    minAttendancePct: 80,
    minFieldHours: 24,
    minVerifiedShifts: 2,
    requiresRnApproval: true,
    requiresManagementRelease: true,
    requiresSuperAdminAuth: true,
    recognizesStateCoordinatorAppointment: false,
    description:
      "Home safety, personal dignity, safe transfers, daily support, and wellness checks under VACS supervision.",
  },
  PCA: {
    code: "PCA",
    name: "Personal Care Assistant",
    shortName: "PCA",
    tierId: "TIER_1",
    scope: "VACS_INTERNAL_ONLY",
    scopeLabel: "VACS supervision only",
    restrictionNotice: "Valid within VACS supervision only. Not valid outside VACS.",
    prerequisites: [],
    minCourseCompletionPct: 100,
    minAssessmentScorePct: 80,
    minAttendancePct: 80,
    minFieldHours: 24,
    minVerifiedShifts: 2,
    requiresRnApproval: true,
    requiresManagementRelease: true,
    requiresSuperAdminAuth: true,
    recognizesStateCoordinatorAppointment: false,
    description:
      "Daily living care, home hygiene, meals, dignity, and non-medical reporting within VACS supervision.",
  },
  SCA_I: {
    code: "SCA_I",
    name: "Senior Care Assistant I",
    shortName: "SCA I",
    tierId: "TIER_3",
    scope: "EXTERNAL_NON_MEDICAL",
    scopeLabel: "Certified for non-medical caregiving outside VACS",
    restrictionNotice:
      "VACS certification for non-medical caregiving outside VACS under institutional standards.",
    prerequisites: [],
    minCourseCompletionPct: 100,
    minAssessmentScorePct: 80,
    minAttendancePct: 85,
    minFieldHours: 60,
    minVerifiedShifts: 6,
    requiresRnApproval: true,
    requiresManagementRelease: true,
    requiresSuperAdminAuth: true,
    recognizesStateCoordinatorAppointment: false,
    description:
      "Advanced non-medical caregiving, memory support, calm de-escalation, and verified field service readiness.",
  },
  SCA_II: {
    code: "SCA_II",
    name: "Senior Care Assistant II",
    shortName: "SCA II",
    tierId: "TIER_4",
    scope: "STATE_COORDINATOR_AWARD",
    scopeLabel: "State Coordinator appointment, certification and award",
    restrictionNotice:
      "Final State Coordinator certification and award recognizing appointment and distinction within VACS.",
    prerequisites: ["SCA_I"],
    minCourseCompletionPct: 100,
    minAssessmentScorePct: 85,
    minAttendancePct: 90,
    minFieldHours: 120,
    minVerifiedShifts: 12,
    requiresRnApproval: true,
    requiresManagementRelease: true,
    requiresSuperAdminAuth: true,
    recognizesStateCoordinatorAppointment: true,
    description:
      "State Coordinator appointment, leadership distinction, high-acuity coordination, and executive authorization.",
  },
};

export interface AcademyPolicySettings {
  programmes: Record<ProgrammeCode, ProgrammePolicyRule>;
  atRiskAttendanceThresholdPct: number;
  atRiskMissingAssignmentsCount: number;
  autoFlagInactiveDays: number;
  allowSelfEnrolment: boolean;
  updatedBy?: string;
  updatedAtIso?: string;
}

export const DEFAULT_ACADEMY_POLICY_SETTINGS: AcademyPolicySettings = {
  programmes: DEFAULT_PROGRAMME_POLICIES,
  atRiskAttendanceThresholdPct: 75,
  atRiskMissingAssignmentsCount: 2,
  autoFlagInactiveDays: 7,
  allowSelfEnrolment: true,
};

export const LIFECYCLE_STAGE_LABELS: Record<LearnerLifecycleStage, string> = {
  STUDENT: "Student (In Training)",
  TRAINING_GRADUATE: "Training Graduate",
  CERTIFICATE_HOLDER: "Certificate Holder",
  ACTIVE_VACS_STAFF: "Active VACS Staff Member",
};

export interface AcademyCohort {
  id: string;
  name: string;
  programmeCode: ProgrammeCode;
  status: "PLANNED" | "ACTIVE" | "COMPLETED" | "ARCHIVED";
  instructorId: string;
  instructorName: string;
  startDateIso: string;
  endDateIso: string;
  studentCount?: number;
  capacity?: number;
  description?: string;
  createdAtIso: string;
  updatedAtIso?: string;
}

export interface AcademyApplication {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  stateLga?: string;
  programmeCode: ProgrammeCode;
  cohortId?: string | null;
  priorExperience?: string;
  status: "PENDING" | "UNDER_REVIEW" | "APPROVED" | "ENROLLED" | "DECLINED";
  applicantUid?: string | null;
  reviewerNote?: string;
  reviewedBy?: string;
  reviewedAtIso?: string;
  submittedAtIso: string;
}

export interface AcademyInstructor {
  id: string;
  userId?: string | null;
  fullName: string;
  email: string;
  phone?: string;
  specialty: string;
  rankTitle?: string;
  assignedCourses: string[];
  status: "ACTIVE" | "ON_LEAVE" | "INACTIVE";
  createdAtIso?: string;
}

export interface AcademySession {
  id: string;
  title: string;
  courseId: string;
  moduleId?: string;
  programmeCode: ProgrammeCode;
  cohortId?: string | null;
  cohortName?: string | null;
  instructorId?: string;
  instructorName: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  format: "RECORDED" | "LIVE" | "INSTRUCTOR_LED";
  locationOrLink?: string;
  learnerIds?: string[];
  status: "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  createdAtIso?: string;
}

export interface AcademyAttendanceRecord {
  id: string;
  sessionId: string;
  sessionTitle?: string;
  sessionDate?: string;
  studentId: string;
  studentName: string;
  programmeCode?: ProgrammeCode;
  status: "PRESENT" | "ABSENT" | "LATE" | "EXCUSED";
  note?: string;
  markedBy: string;
  markedAtIso: string;
}

export interface AcademyAssignment {
  id: string;
  title: string;
  courseId: string;
  programmeCode: ProgrammeCode;
  cohortId?: string | null;
  studentId?: string | null;
  dueDateIso: string;
  instructions: string;
  maxScore: number;
  status: "OPEN" | "CLOSED" | "ARCHIVED";
  createdBy: string;
  createdAtIso: string;
}

export interface AcademySubmission {
  id: string;
  assignmentId: string;
  assignmentTitle?: string;
  studentId: string;
  studentName: string;
  submissionText: string;
  attachmentNote?: string;
  status: "SUBMITTED" | "GRADED" | "RETURNED";
  scorePct?: number | null;
  instructorFeedback?: string | null;
  gradedBy?: string | null;
  gradedAtIso?: string | null;
  submittedAtIso: string;
}

export interface AcademyAnnouncement {
  id: string;
  title: string;
  body: string;
  targetAudience: "ALL" | ProgrammeCode | "STAFF_TRAINEES" | "STUDENTS";
  priority?: "NORMAL" | "IMPORTANT";
  authorUid?: string;
  authorName: string;
  createdAtIso: string;
}

export interface AcademyMessage {
  id: string;
  senderUid: string;
  senderName: string;
  senderRole: string;
  recipientUid: string;
  recipientName?: string;
  studentId?: string;
  subject?: string;
  body: string;
  read: boolean;
  createdAtIso: string;
}

export interface AcademyAuditEntry {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  action: string;
  summary: string;
  targetId?: string;
  occurredAtIso: string;
}

export interface CertificateEligibilityEvaluation {
  eligibleForIssuance: boolean;
  canUnlockDownload: boolean;
  checks: {
    id: string;
    label: string;
    passed: boolean;
    detail: string;
  }[];
  blockers: string[];
}

export function evaluateProgrammeCertificateEligibility(params: {
  programmeCode: ProgrammeCode;
  policy?: AcademyPolicySettings | null;
  courseCompletionPct: number;
  bestAssessmentScorePct: number;
  attendancePct: number;
  verifiedFieldHours: number;
  verifiedShiftsCount: number;
  heldRanks?: ProgrammeCode[];
  rnApproved?: boolean;
  managementApproved?: boolean;
  superAdminApproved?: boolean;
  revoked?: boolean;
}): CertificateEligibilityEvaluation {
  const rules =
    params.policy?.programmes?.[params.programmeCode] ||
    DEFAULT_PROGRAMME_POLICIES[params.programmeCode];
  const held = new Set(params.heldRanks || []);

  const missingPrereqs = (rules.prerequisites || []).filter((p) => !held.has(p));
  const prereqPassed = missingPrereqs.length === 0;
  const coursePassed = params.courseCompletionPct >= rules.minCourseCompletionPct;
  const examPassed = params.bestAssessmentScorePct >= rules.minAssessmentScorePct;
  const attendancePassed = params.attendancePct >= rules.minAttendancePct;
  const fieldPassed =
    params.verifiedFieldHours >= rules.minFieldHours ||
    params.verifiedShiftsCount >= rules.minVerifiedShifts;
  const rnPassed = !rules.requiresRnApproval || Boolean(params.rnApproved);
  const mgmtPassed = !rules.requiresManagementRelease || Boolean(params.managementApproved);
  const superAdminPassed = !rules.requiresSuperAdminAuth || Boolean(params.superAdminApproved);
  const notRevoked = !params.revoked;

  const checks = [
    {
      id: "prerequisites",
      label: "Programme Eligibility",
      passed: prereqPassed,
      detail: prereqPassed
        ? "Eligibility criteria met"
        : `Requires prior rank: ${missingPrereqs.join(", ")}`,
    },
    {
      id: "training",
      label: "Training Completion",
      passed: coursePassed,
      detail: `${Math.round(params.courseCompletionPct)}% completed (${rules.minCourseCompletionPct}% needed)`,
    },
    {
      id: "assessment",
      label: "Exam & Assessment Score",
      passed: examPassed,
      detail: `${Math.round(params.bestAssessmentScorePct)}% best score (${rules.minAssessmentScorePct}% needed)`,
    },
    {
      id: "attendance",
      label: "Class Attendance",
      passed: attendancePassed,
      detail: `${Math.round(params.attendancePct)}% attendance (${rules.minAttendancePct}% needed)`,
    },
    {
      id: "field_experience",
      label: "Verified VACS Field Service",
      passed: fieldPassed,
      detail: `${params.verifiedFieldHours} hrs / ${params.verifiedShiftsCount} shifts (${rules.minFieldHours} hrs or ${rules.minVerifiedShifts} shifts needed)`,
    },
    {
      id: "rn_signoff",
      label: "Supervising RN Sign-Off",
      passed: rnPassed,
      detail: rnPassed ? "Signed by Supervising RN" : "Waiting for RN approval",
    },
    {
      id: "management_release",
      label: rules.recognizesStateCoordinatorAppointment
        ? "Executive / Super Admin Award Authorization"
        : "Authorized Management & Super Admin Release",
      passed: mgmtPassed && superAdminPassed && notRevoked,
      detail: !notRevoked
        ? "Certificate revoked"
        : mgmtPassed && superAdminPassed
        ? "Approved for download"
        : "Restricted until authorized release",
    },
  ];

  const blockers = checks.filter((c) => !c.passed).map((c) => `${c.label}: ${c.detail}`);
  const eligibleForIssuance =
    prereqPassed && coursePassed && examPassed && attendancePassed && fieldPassed && notRevoked;
  const canUnlockDownload = eligibleForIssuance && rnPassed && mgmtPassed && superAdminPassed;

  return {
    eligibleForIssuance,
    canUnlockDownload,
    checks,
    blockers,
  };
}
