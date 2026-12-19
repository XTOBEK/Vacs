import { formatWatDateTime, formatWatScheduleRange } from "./nigeriaTime";
import { isShiftAttendanceVerified, getVerifiedShiftHours } from "./operationalMetrics";

export interface FamilyAccessPermissions {
  viewSchedule: boolean;
  viewReports: boolean;
  viewCarePlan: boolean;
  viewBilling: boolean;
  makePayments: boolean;
  sendMessages: boolean;
  manageAccess: boolean;
}

export const DEFAULT_FAMILY_PERMISSIONS: Record<
  "FAMILY_CARE_MANAGER" | "CARE_RECIPIENT" | "AUTHORIZED_VIEWER",
  FamilyAccessPermissions
> = {
  FAMILY_CARE_MANAGER: {
    viewSchedule: true,
    viewReports: true,
    viewCarePlan: true,
    viewBilling: true,
    makePayments: true,
    sendMessages: true,
    manageAccess: true,
  },
  AUTHORIZED_VIEWER: {
    viewSchedule: true,
    viewReports: true,
    viewCarePlan: true,
    viewBilling: false,
    makePayments: false,
    sendMessages: true,
    manageAccess: false,
  },
  CARE_RECIPIENT: {
    viewSchedule: true,
    viewReports: true,
    viewCarePlan: true,
    viewBilling: false,
    makePayments: false,
    sendMessages: true,
    manageAccess: false,
  },
};

export interface BeneficiaryRecord {
  id: string;
  accountRef?: string;
  familyManagerUid: string;
  familyManagerName?: string;
  familyManagerEmail?: string;
  recipientUid?: string;
  fullName: string;
  relationship?: string;
  age?: string;
  gender?: string;
  phone?: string;
  address?: string;
  landmark?: string;
  stateLga?: string;
  state?: string;
  branchId?: string;
  serviceTier?: string;
  serviceTierLabel?: string;
  preferredSchedule?: string;
  status: string; // ACTIVE, PENDING_ONBOARDING, HOSPITALIZED, PAUSED, COMPLETED, INACTIVE
  carePlanNotes?: string;
  requestedActivities?: string[];
  assignedCaregiverId?: string;
  assignedCaregiverName?: string;
  assignedCoordinatorId?: string;
  assignedCoordinatorName?: string;
  assignedRnId?: string;
  assignedRnName?: string;
  commencementDate?: string;
  carePlanApprovedAt?: string;
  carePlanApprovedBy?: string;
  profileImage?: string;
  creditBalanceNgn?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface FamilyAccessRecord {
  id: string;
  familyManagerUid: string;
  familyAccountName?: string;
  beneficiaryIds: string[];
  beneficiaryNames: string[];
  inviteeEmail: string;
  inviteeName: string;
  inviteePhone?: string;
  relationship: string;
  accessRole: "FAMILY_CARE_MANAGER" | "CARE_RECIPIENT" | "AUTHORIZED_VIEWER";
  permissions: FamilyAccessPermissions;
  verificationCode: string;
  identityVerified: boolean;
  status: "PENDING" | "ACCEPTED" | "REVOKED";
  memberUid?: string;
  invitedByUid: string;
  invitedByName: string;
  invitedAtIso: string;
  acceptedAtIso?: string;
  revokedAtIso?: string;
  revokedByName?: string;
  auditHistory?: Array<{
    timestampIso: string;
    actor: string;
    action: string;
    detail: string;
  }>;
}

export type SupportTicketCategory =
  | "GENERAL_INQUIRY"
  | "SCHEDULE_REQUEST"
  | "CARE_REQUEST"
  | "BILLING_QUESTION"
  | "COMPLAINT"
  | "TRANSPORT_REQUEST";

export interface SupportTicketResponse {
  id: string;
  senderUid: string;
  senderName: string;
  senderRole: string;
  body: string;
  createdAtIso: string;
}

export interface SupportTicketRecord {
  id: string;
  ticketNumber: string;
  familyManagerUid: string;
  beneficiaryId: string;
  beneficiaryName: string;
  createdByUid: string;
  createdByName: string;
  createdByRole: string;
  category: SupportTicketCategory;
  subject: string;
  description: string;
  requestedDate?: string;
  requestedTimeSlot?: string;
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  branchId: string;
  state: string;
  responses: SupportTicketResponse[];
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ClientDocumentRecord {
  id: string;
  familyManagerUid: string;
  beneficiaryId: string;
  beneficiaryName?: string;
  title: string;
  category: "SERVICE_AGREEMENT" | "CARE_PLAN" | "RECEIPT" | "WELCOME_PACKET" | "CORRESPONDENCE" | "OTHER";
  summary?: string;
  fileUrl?: string;
  contentText?: string;
  sourceRecordId?: string;
  clientVisible: boolean;
  uploadedBy: string;
  createdAtIso: string;
}

export type HospitalisationVerificationStatus = "REPORTED" | "VERIFIED" | "REJECTED";

export type HospitalisationFinancialStatus =
  | "CALCULATED"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "RETENTION_PAID"
  | "CREDIT_APPLIED"
  | "REFUND_REQUESTED"
  | "REFUND_COMPLETED";

export interface HospitalisationCaseRecord {
  id: string;
  caseNumber: string;
  clientId: string;
  beneficiaryId: string;
  clientName: string;
  familyManagerUid?: string;
  caregiverId?: string;
  caregiverName?: string;
  agreementId?: string;
  agreementRef?: string;
  reportedDate: string;
  admissionDate: string;
  hospitalName: string;
  supportingNotes: string;
  reportedBy: string;
  reportedByRole: string;
  verificationStatus: HospitalisationVerificationStatus;
  verifiedBy?: string;
  verifiedAtIso?: string;
  verificationNotes?: string;
  billingPauseEnabled: boolean;
  pauseEffectiveDate: string;
  caregiverRetentionPct: number;
  clientCreditOrRefundPct: number;
  policySource: string;
  baseMonthlyAmountNgn: number;
  unusedDays: number;
  proratedUnusedAmountNgn: number;
  calculatedCaregiverRetentionNgn: number;
  calculatedClientCreditNgn: number;
  settlementType: "CLIENT_CREDIT" | "REFUND_REQUESTED";
  financialStatus: HospitalisationFinancialStatus;
  approvalSubmittedBy?: string;
  approvalSubmittedAtIso?: string;
  approvedBy?: string;
  approvedAtIso?: string;
  approvalNote?: string;
  retentionPaidAtIso?: string;
  retentionPaymentRef?: string;
  refundCompletedAtIso?: string;
  refundReference?: string;
  resumptionDate?: string;
  resumedBy?: string;
  resumedAtIso?: string;
  status: "ACTIVE_CASE" | "RESUMED" | "CLOSED";
  branchId: string;
  state: string;
  auditTrail: Array<{
    timestampIso: string;
    actor: string;
    action: string;
    details: string;
  }>;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface TransportRequestRecord {
  id: string;
  requestNumber: string;
  clientId?: string;
  clientName?: string;
  beneficiaryId?: string;
  beneficiaryName?: string;
  originState: string;
  destinationState: string;
  purpose: string;
  estimatedFeeNgn: number;
  status: "PENDING_REVIEW" | "APPROVED" | "REJECTED" | "COMPLETED";
  requestedBy: string;
  reviewedBy?: string;
  reviewedAtIso?: string;
  reviewNote?: string;
  branchId: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type FamilyTimelineEventType =
  | "CARE_ACTIVATED"
  | "CARE_PLAN_APPROVED"
  | "CAREGIVER_ASSIGNED"
  | "VISIT_SCHEDULED"
  | "VISIT_COMPLETED"
  | "REPORT_SUBMITTED"
  | "REPORT_APPROVED"
  | "SCHEDULE_CHANGED"
  | "COMMUNICATION"
  | "INCIDENT_UPDATE";

export interface FamilyTimelineEvent {
  id: string;
  beneficiaryId: string;
  beneficiaryName: string;
  type: FamilyTimelineEventType;
  title: string;
  subtitle: string;
  statusLabel: string;
  tone: "blue" | "emerald" | "amber" | "teal" | "navy" | "rose";
  timestampIso: string;
  displayDate: string;
  sourceCollection: string;
  sourceId: string;
  details?: {
    caregiverName?: string;
    approvedBy?: string;
    approvedAt?: string;
    tasksPerformed?: string[];
    observations?: string;
    familyFeedback?: string;
    summaryText?: string;
    checkInOut?: string;
    reportId?: string;
    canGiveFeedback?: boolean;
  };
}

function toMs(val: any): number {
  if (!val) return 0;
  if (typeof val === "number") return val;
  if (typeof val === "string") {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof val?.toMillis === "function") return val.toMillis();
  if (typeof val?.seconds === "number") return val.seconds * 1000;
  return 0;
}

function fmtShortDate(isoOrDate: string): string {
  const ms = toMs(isoOrDate);
  if (!ms) return isoOrDate || "Recent";
  try {
    return new Intl.DateTimeFormat("en-NG", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "Africa/Lagos",
    }).format(new Date(ms));
  } catch {
    return isoOrDate;
  }
}

export function buildFamilyTimelineEvents(params: {
  beneficiary: BeneficiaryRecord | null;
  shifts: any[];
  approvedReports: any[];
  allReportsMeta?: any[];
  agreements: any[];
  incidents: any[];
  messages: any[];
  tickets: SupportTicketRecord[];
  hospitalisations: HospitalisationCaseRecord[];
}): FamilyTimelineEvent[] {
  const {
    beneficiary,
    shifts,
    approvedReports,
    allReportsMeta = [],
    agreements,
    incidents,
    messages,
    tickets,
    hospitalisations,
  } = params;
  if (!beneficiary) return [];

  const events: FamilyTimelineEvent[] = [];
  const bId = beneficiary.id;
  const bName = beneficiary.fullName || "Care Recipient";

  // 1. Care arrangement activation
  if (beneficiary.createdAt || beneficiary.commencementDate) {
    const ts = beneficiary.commencementDate || beneficiary.createdAt || new Date().toISOString();
    events.push({
      id: `tl-act-${bId}`,
      beneficiaryId: bId,
      beneficiaryName: bName,
      type: "CARE_ACTIVATED",
      title: "Care arrangement activated",
      subtitle: `${beneficiary.serviceTierLabel || beneficiary.serviceTier || "VACS Care Plan"} established`,
      statusLabel: beneficiary.status === "ACTIVE" ? "Active" : beneficiary.status || "Active",
      tone: "teal",
      timestampIso: ts,
      displayDate: fmtShortDate(ts),
      sourceCollection: "clients",
      sourceId: bId,
      details: {
        summaryText: `Care arrangement initialized for ${bName} under ${beneficiary.serviceTierLabel || beneficiary.serviceTier || "VACS Home Care"}.`,
      },
    });
  }

  // 2. Care-plan / agreement approval
  for (const agr of agreements) {
    const ts = agr.superAdminSignedAt || agr.effectiveDate || agr.createdAt;
    if (!ts) continue;
    events.push({
      id: `tl-agr-${agr.id}`,
      beneficiaryId: bId,
      beneficiaryName: bName,
      type: "CARE_PLAN_APPROVED",
      title: agr.status === "EXECUTED" ? "Service agreement & care plan approved" : "Care plan & service agreement prepared",
      subtitle: `Reference ${agr.agreementRef || agr.id}`,
      statusLabel: agr.status === "EXECUTED" ? "Approved" : "Pending Signature",
      tone: "emerald",
      timestampIso: ts,
      displayDate: fmtShortDate(ts),
      sourceCollection: "client_agreements",
      sourceId: agr.id,
      details: {
        approvedBy: agr.superAdminSignedBy || "VACS Care Team",
        approvedAt: agr.superAdminSignedAt ? formatWatDateTime(agr.superAdminSignedAt) : undefined,
        summaryText: `${agr.agreementType || "Service Agreement"} covering ${agr.servicesCovered || agr.serviceTier || "Home Care Services"}.`,
      },
    });
  }

  if (beneficiary.carePlanApprovedAt) {
    events.push({
      id: `tl-cp-${bId}`,
      beneficiaryId: bId,
      beneficiaryName: bName,
      type: "CARE_PLAN_APPROVED",
      title: "Care plan approved by RN",
      subtitle: beneficiary.carePlanApprovedBy ? `Reviewed by ${beneficiary.carePlanApprovedBy}` : "Clinical oversight verified",
      statusLabel: "Approved",
      tone: "emerald",
      timestampIso: beneficiary.carePlanApprovedAt,
      displayDate: fmtShortDate(beneficiary.carePlanApprovedAt),
      sourceCollection: "clients",
      sourceId: bId,
      details: {
        approvedBy: beneficiary.carePlanApprovedBy || "VACS RN Supervisor",
        tasksPerformed: beneficiary.requestedActivities || [],
        observations: beneficiary.carePlanNotes || "Daily living support plan approved.",
      },
    });
  }

  // 3. Caregiver assignment
  if (beneficiary.assignedCaregiverName) {
    const ts = (beneficiary as any).assignedAt || beneficiary.updatedAt || beneficiary.createdAt || new Date().toISOString();
    events.push({
      id: `tl-cg-${bId}`,
      beneficiaryId: bId,
      beneficiaryName: bName,
      type: "CAREGIVER_ASSIGNED",
      title: "Caregiver assigned",
      subtitle: `Assigned to ${beneficiary.assignedCaregiverName}`,
      statusLabel: "Assigned",
      tone: "emerald",
      timestampIso: ts,
      displayDate: fmtShortDate(ts),
      sourceCollection: "clients",
      sourceId: bId,
      details: {
        caregiverName: beneficiary.assignedCaregiverName,
        summaryText: `${beneficiary.assignedCaregiverName} has been assigned as primary caregiver for ${bName}.`,
      },
    });
  }

  // 4. Shifts (Scheduled, Verified Completed, Cancelled, Rescheduled)
  for (const s of shifts) {
    const verified = isShiftAttendanceVerified(s);
    const hrs = getVerifiedShiftHours(s);
    const timeRange = formatWatScheduleRange(s.startTime || "08:00", s.endTime || "16:00");
    const baseIso = s.completedAt || s.startedAt || s.clockedInAt || (s.date ? `${s.date}T08:00:00Z` : s.createdAt || "");
    if (!baseIso) continue;

    if (s.rescheduledFrom || String(s.status || "").toUpperCase() === "RESCHEDULED") {
      events.push({
        id: `tl-shift-resched-${s.id}`,
        beneficiaryId: bId,
        beneficiaryName: bName,
        type: "SCHEDULE_CHANGED",
        title: "Visit rescheduled",
        subtitle: `${s.date || ""} · ${timeRange}`,
        statusLabel: "Rescheduled",
        tone: "amber",
        timestampIso: s.updatedAt || baseIso,
        displayDate: fmtShortDate(s.updatedAt || baseIso),
        sourceCollection: "shifts",
        sourceId: s.id,
        details: {
          caregiverName: s.caregiverName || "Assigned Caregiver",
          summaryText: s.rescheduleReason || `Visit rescheduled to ${s.date || "new date"} (${timeRange}).`,
        },
      });
    } else if (verified) {
      events.push({
        id: `tl-shift-done-${s.id}`,
        beneficiaryId: bId,
        beneficiaryName: bName,
        type: "VISIT_COMPLETED",
        title: "Visit completed",
        subtitle: `${s.caregiverName || "Caregiver"} · ${hrs} verified hrs`,
        statusLabel: "Verified",
        tone: "emerald",
        timestampIso: s.completedAt || baseIso,
        displayDate: fmtShortDate(s.completedAt || baseIso),
        sourceCollection: "shifts",
        sourceId: s.id,
        details: {
          caregiverName: s.caregiverName || "Assigned Caregiver",
          checkInOut: `${s.clockedInAtWat || (s.clockedInAt ? formatWatDateTime(s.clockedInAt) : "Checked in")} — ${s.completedAtWat || (s.completedAt ? formatWatDateTime(s.completedAt) : "Checked out")}`,
          summaryText: `Verified attendance completed (${hrs} service hours).`,
        },
      });
    } else {
      const st = String(s.status || "SCHEDULED").toUpperCase();
      events.push({
        id: `tl-shift-${s.id}`,
        beneficiaryId: bId,
        beneficiaryName: bName,
        type: "VISIT_SCHEDULED",
        title: st === "CANCELLED" ? "Visit cancelled" : st === "MISSED" || st === "NO_SHOW" ? "Missed visit recorded" : "Scheduled visit",
        subtitle: `Caregiver: ${s.caregiverName || "Assigned Caregiver"} · ${timeRange}`,
        statusLabel: st === "CANCELLED" ? "Cancelled" : st === "MISSED" || st === "NO_SHOW" ? "Missed" : st === "ONGOING" ? "In Progress" : "Scheduled",
        tone: st === "CANCELLED" || st === "MISSED" ? "rose" : "blue",
        timestampIso: baseIso,
        displayDate: fmtShortDate(baseIso),
        sourceCollection: "shifts",
        sourceId: s.id,
        details: {
          caregiverName: s.caregiverName || "Assigned Caregiver",
          summaryText: `${s.shiftType || "Care Visit"} scheduled for ${s.date || "upcoming date"} (${timeRange}).`,
        },
      });
    }
  }

  // 5. Service Report Submissions (metadata only if not yet approved) & RN-Approved Reports
  for (const r of allReportsMeta) {
    const subTs = r.timestamp || r.createdAt;
    if (!subTs) continue;
    const isApproved = String(r.reportStatus || "").toUpperCase() === "RN_APPROVED" || r.rnReviewed === true;
    if (!isApproved) {
      events.push({
        id: `tl-rep-sub-${r.id}`,
        beneficiaryId: bId,
        beneficiaryName: bName,
        type: "REPORT_SUBMITTED",
        title: "Caregiver report submitted",
        subtitle: `By ${r.caregiverName || "Caregiver"} · Awaiting RN review`,
        statusLabel: "Under Review",
        tone: "amber",
        timestampIso: subTs,
        displayDate: fmtShortDate(subTs),
        sourceCollection: "care_logs",
        sourceId: r.id,
        details: {
          caregiverName: r.caregiverName || "Caregiver",
          summaryText: "Visit report submitted by caregiver and currently undergoing VACS RN quality review before release.",
        },
      });
    }
  }

  for (const r of approvedReports) {
    const appTs = r.rnReviewedAt || r.timestamp || r.createdAt;
    if (!appTs) continue;
    events.push({
      id: `tl-rep-app-${r.id}`,
      beneficiaryId: bId,
      beneficiaryName: bName,
      type: "REPORT_APPROVED",
      title: "Care report reviewed & approved",
      subtitle: `By ${r.rnReviewedBy || "VACS RN Supervisor"}`,
      statusLabel: "Approved",
      tone: "teal",
      timestampIso: appTs,
      displayDate: fmtShortDate(appTs),
      sourceCollection: "care_logs",
      sourceId: r.id,
      details: {
        reportId: r.id,
        caregiverName: r.caregiverName || "Caregiver",
        approvedBy: r.rnReviewedBy || "VACS RN Supervisor",
        approvedAt: formatWatDateTime(appTs),
        tasksPerformed: Array.isArray(r.activities) ? r.activities : [],
        observations: r.clientVisibleSummary || r.notes || "Daily care activities completed satisfactorily.",
        familyFeedback: r.clientFeedback || "",
        canGiveFeedback: true,
      },
    });
  }

  // 6. Client-visible Incidents (excluding confidential internal notes)
  for (const inc of incidents) {
    const ts = inc.createdAt || inc.createdAtIso;
    if (!ts) continue;
    const st = String(inc.status || inc.emergencyStatus || "OPEN").toUpperCase();
    events.push({
      id: `tl-inc-${inc.id}`,
      beneficiaryId: bId,
      beneficiaryName: bName,
      type: "INCIDENT_UPDATE",
      title: `Incident logged: ${inc.category || "Care Concern"}`,
      subtitle: `Status: ${st === "RESOLVED" || st === "CLOSED" ? "Resolved" : "Active Review"}`,
      statusLabel: st === "RESOLVED" || st === "CLOSED" ? "Resolved" : "Escalated",
      tone: st === "RESOLVED" || st === "CLOSED" ? "emerald" : "rose",
      timestampIso: ts,
      displayDate: fmtShortDate(ts),
      sourceCollection: "security_incidents",
      sourceId: inc.id,
      details: {
        summaryText: inc.clientVisibleNote || inc.description || "Incident escalated to VACS RN Supervisor for follow-up.",
      },
    });
  }

  // 7. Hospitalisation / Service Pause events
  for (const hc of hospitalisations) {
    const ts = hc.createdAtIso || hc.reportedDate;
    if (!ts) continue;
    events.push({
      id: `tl-hosp-${hc.id}`,
      beneficiaryId: bId,
      beneficiaryName: bName,
      type: "SCHEDULE_CHANGED",
      title: hc.status === "RESUMED" ? "Home care resumed after hospital stay" : "Hospitalisation & service pause recorded",
      subtitle: `${hc.hospitalName || "Hospital admission"} · Case ${hc.caseNumber}`,
      statusLabel: hc.status === "RESUMED" ? "Resumed" : hc.verificationStatus,
      tone: "amber",
      timestampIso: ts,
      displayDate: fmtShortDate(ts),
      sourceCollection: "hospitalisation_cases",
      sourceId: hc.id,
      details: {
        summaryText: `Hospitalisation reported on ${hc.reportedDate}. Care status: ${hc.status === "RESUMED" ? `Resumed on ${hc.resumptionDate || ""}` : hc.verificationStatus}.`,
      },
    });
  }

  // 8. Communications & Support Tickets
  for (const t of tickets) {
    const ts = t.updatedAtIso || t.createdAtIso;
    if (!ts) continue;
    events.push({
      id: `tl-tkt-${t.id}`,
      beneficiaryId: bId,
      beneficiaryName: bName,
      type: "COMMUNICATION",
      title: `${t.category.replace(/_/g, " ")}: ${t.subject}`,
      subtitle: `Ticket ${t.ticketNumber} · ${t.status}`,
      statusLabel: t.status,
      tone: "navy",
      timestampIso: ts,
      displayDate: fmtShortDate(ts),
      sourceCollection: "support_tickets",
      sourceId: t.id,
      details: {
        summaryText: t.description,
      },
    });
  }

  for (const m of messages.slice(-6)) {
    const ts = m.createdAtIso;
    if (!ts) continue;
    events.push({
      id: `tl-msg-${m.id}`,
      beneficiaryId: bId,
      beneficiaryName: bName,
      type: "COMMUNICATION",
      title: `Message from ${m.senderName || "VACS Team"}`,
      subtitle: String(m.body || "").slice(0, 72),
      statusLabel: "Message",
      tone: "navy",
      timestampIso: ts,
      displayDate: fmtShortDate(ts),
      sourceCollection: "collaboration_messages",
      sourceId: m.id,
      details: {
        summaryText: m.body,
      },
    });
  }

  return events.sort((a, b) => toMs(b.timestampIso) - toMs(a.timestampIso));
}
