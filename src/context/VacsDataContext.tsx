import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { auth, db } from "../lib/firebase";
import { findDispatchHub, VACS_DISPATCH_HUBS } from "../lib/nigeriaLocations";
import {
  calcCareQuote,
  CaregiverRankCode,
  PRE_ACTIVATION_CHECKLIST_ITEMS,
  PreActivationChecklistState,
  PreActivationStatus,
  SERVICE_TIERS,
  ServiceTierId,
  SubsistenceOption,
  Tier5BlockOption,
  getRankDefinition,
  isRankEligibleForTier5Surge,
} from "../lib/vacsTypes";
import { evaluateShiftRankEligibility } from "../lib/academyTieredCurriculum";
import { formatWatTime, getWatNowIso } from "../lib/nigeriaTime";
import { logAudit } from "../lib/audit";

export type EnrollmentWorkflowStatus =
  | "PENDING_REVIEW"
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "NEEDS_INFO";

export type CanonicalShiftType =
  | "Morning Shift"
  | "Daytime Shift"
  | "Graveyard Shift"
  | "24-Hour Live-In Surge";

export interface NextOfKinContact {
  name: string;
  relationship: string;
  phone: string;
  whatsappOrEmail?: string;
}

export interface EscalationContact {
  name: string;
  phone?: string;
}

export interface ClientAssessmentRecord {
  id: string;
  submittedAtWAT: string;
  createdAt: string;
  updatedAt?: string;
  status: EnrollmentWorkflowStatus;
  assessmentStatus: string;
  preActivationStatus: PreActivationStatus;
  advancePaymentStatus: "UNPAID" | "PAID" | "OVERDUE_SUSPENDED";
  invoiceStatus: "UNPAID" | "PENDING" | "PAID" | "OVERDUE_SUSPENDED";

  // Client Details
  clientName: string;
  age: string;
  clientAge: string;
  gender: string;
  clientGender: string;
  address: string;
  landmark: string;
  stateLga: string;
  branchId: string;
  dispatchedBy: string;
  moveInDate: string;
  startDate: string;

  // Contacts & Escalation
  phone: string;
  whatsappOrEmail: string;
  contactName: string;
  contactRelationship: string;
  nextOfKinPrimary: NextOfKinContact;
  nextOfKinSecondary: NextOfKinContact;
  secondaryContact?: NextOfKinContact | null;
  personalNurse: EscalationContact;
  dietician: EscalationContact;
  preferredHospital: EscalationContact;
  externalContacts?: {
    personalNurseName?: string;
    personalNursePhone?: string;
    dieticianName?: string;
    preferredHospital?: string;
    hospitalPhone?: string;
  } | null;

  // Tier, Rank, Schedule, Activities & Billing
  serviceTier: ServiceTierId;
  serviceTierLabel: string;
  recommendedTier?: string;
  preferredRank: CaregiverRankCode;
  shiftType: CanonicalShiftType;
  preferredSchedule: string;
  requestedActivities: string[];
  subsistenceOption: SubsistenceOption;
  episodeBlock: Tier5BlockOption;
  estimatedQuoteNGN: number;
  estimatedQuoteNgn: number;
  rotationCycleDays: number;
  privateRestingSpaceConfirmed: boolean;

  // Assessment & Access Details
  homeNotes: string;
  careAssessment?: {
    livingSituation?: string;
    livingSituationLabel?: string;
    mobilityLevel?: string;
    mobilityLevelLabel?: string;
    flareUpFrequency?: string;
    flareUpFrequencyLabel?: string;
    suggestedTier?: string;
  } | null;
  accessProtocol?: {
    method?: string;
    backupHolder?: string;
    notes?: string;
  } | null;
  agreements?: {
    advancePaymentAccepted?: boolean;
    defaultProtectionAccepted?: boolean;
    nonMedicalScopeAccepted?: boolean;
  } | null;
  preActivationChecklist: PreActivationChecklistState;

  // Review & Dispatch Metadata
  rnAssessmentNote?: string;
  rnReviewedBy?: string;
  rnReviewedAt?: string;
  rnCarePlanApproved?: boolean;
  branchDispatchNote?: string;
  assignedCaregiverId?: string | null;
  assignedCaregiverName?: string | null;
  assignedCaregiverRank?: string | null;
  dispatchedAt?: string;
  dispatchedByCoordinator?: string;
  approvedClientId?: string | null;
  reviewedBy?: string;
  reviewedAt?: string;
  missingInfoRequest?: string;
  missingInfoRequestedAt?: string;
  missingInfoRequestedBy?: string;
}

export const VAC_ENROLLMENTS_STORAGE_KEY = "vacs_client_enrollments_v1";

export const BRANCH_OPTIONS = VACS_DISPATCH_HUBS.map((hub) => ({
  id: hub.id,
  label: hub.label,
}));

export function resolveTierCode(rawTier?: string | null): ServiceTierId {
  const clean = String(rawTier || "").toUpperCase();
  if (clean.includes("TIER_5") || clean.includes("TIER 5") || clean.includes("CALL IN")) return "TIER_5";
  if (clean.includes("TIER_4") || clean.includes("TIER 4") || clean.includes("24")) return "TIER_4";
  if (clean.includes("TIER_3") || clean.includes("TIER 3") || clean.includes("INTENSIVE") || clean.includes("EXTENDED")) return "TIER_3";
  if (clean.includes("TIER_1") || clean.includes("TIER 1") || clean.includes("COMPANION")) return "TIER_1";
  return "TIER_2";
}

export function resolveTierDisplayLabel(tierId: ServiceTierId): string {
  const found = SERVICE_TIERS.find((t) => t.id === tierId);
  if (tierId === "TIER_5") return "Tier 5: Call-In Respite";
  return found ? `${found.code}: ${found.shortName}` : "Tier 2: Assisted Daily Living";
}

export function resolveCanonicalShiftType(
  rawShift?: string | null,
  preferredSchedule?: string | null,
  tierId?: ServiceTierId
): CanonicalShiftType {
  const combined = `${rawShift || ""} ${preferredSchedule || ""}`.toLowerCase();
  if (
    combined.includes("24-hour") ||
    combined.includes("24 hour") ||
    combined.includes("live-in") ||
    combined.includes("surge") ||
    combined.includes("call in") ||
    combined.includes("crisis") ||
    tierId === "TIER_4" ||
    tierId === "TIER_5"
  ) {
    return "24-Hour Live-In Surge";
  }
  if (combined.includes("graveyard") || combined.includes("night") || combined.includes("8:00 pm")) {
    return "Graveyard Shift";
  }
  if (combined.includes("daytime") || combined.includes("afternoon") || combined.includes("12:00 pm")) {
    return "Daytime Shift";
  }
  return "Morning Shift";
}

export function isPendingAssessmentStatus(status?: string | null): boolean {
  const norm = String(status || "").toUpperCase();
  return norm === "PENDING_REVIEW" || norm === "PENDING" || norm === "NEEDS_INFO";
}

export function isUnreadPendingStatus(status?: string | null): boolean {
  const norm = String(status || "").toUpperCase();
  return norm === "PENDING_REVIEW" || norm === "PENDING";
}

export function buildDefaultChecklist(raw: any): PreActivationChecklistState {
  const existing = raw?.preActivationChecklist || {};
  const ext = raw?.externalContacts || {};
  const acc = raw?.accessProtocol || {};
  const hasAddress = Boolean(raw?.address && (raw?.landmark || existing.addressAndLandmarksConfirmed));
  const hasMoveIn = Boolean(raw?.moveInDate || raw?.startDate);
  const hasHospital = Boolean(
    raw?.preferredHospital?.name || ext?.preferredHospital
  );
  const hasNurseOrDiet = Boolean(
    raw?.personalNurse?.name ||
      raw?.dietician?.name ||
      ext?.personalNurseName ||
      ext?.dieticianName
  );
  const hasAccess = Boolean(acc?.method || acc?.backupHolder);
  const isPaid =
    String(raw?.advancePaymentStatus || raw?.invoiceStatus || "").toUpperCase() === "PAID";

  return {
    addressAndLandmarksConfirmed: Boolean(existing.addressAndLandmarksConfirmed ?? hasAddress),
    soloMoveInDateConfirmed: Boolean(existing.soloMoveInDateConfirmed ?? hasMoveIn),
    preferredHospitalConfirmed: Boolean(existing.preferredHospitalConfirmed ?? hasHospital),
    personalNurseAndDieticianConfirmed: Boolean(
      existing.personalNurseAndDieticianConfirmed ?? hasNurseOrDiet
    ),
    spareKeyOrPasscodeHandedOver: Boolean(existing.spareKeyOrPasscodeHandedOver ?? hasAccess),
    initialStandbyRetainerPaid: Boolean(existing.initialStandbyRetainerPaid ?? isPaid),
  };
}

export function generateAssessmentReferenceId(): string {
  const suffix = String(Math.floor(1000 + Math.random() * 9000));
  return `VACS-CA-2026-${suffix}`;
}

export function normalizeClientAssessmentRecord(raw: any): ClientAssessmentRecord {
  const createdIso =
    typeof raw?.createdAt === "string" && raw.createdAt
      ? raw.createdAt
      : typeof raw?.createdAt?.toDate === "function"
      ? raw.createdAt.toDate().toISOString()
      : getWatNowIso();

  const tierId = resolveTierCode(
    raw?.serviceTier || raw?.recommendedTier || raw?.careAssessment?.suggestedTier
  );
  const rankRaw = String(raw?.preferredRank || "").toUpperCase().replace(/[\s-]+/g, "_");
  const preferredRank: CaregiverRankCode =
    rankRaw === "PCA" ||
    rankRaw === "HCA" ||
    rankRaw === "SCA_I" ||
    rankRaw === "SCA_II"
      ? (rankRaw as CaregiverRankCode)
      : rankRaw === "HCA_II"
      ? "HCA"
      : rankRaw === "HCA_I"
      ? "PCA"
      : tierId === "TIER_5"
      ? "HCA"
      : tierId === "TIER_4" || tierId === "TIER_3"
      ? "SCA_I"
      : tierId === "TIER_2"
      ? "HCA"
      : "PCA";

  const subsistenceOption: SubsistenceOption =
    String(raw?.subsistenceOption || "").toUpperCase() === "FEEDING_ALLOWANCE"
      ? "FEEDING_ALLOWANCE"
      : "HOUSEHOLD_MEALS";

  const episodeBlock: Tier5BlockOption =
    raw?.episodeBlock === "SURGE_3_DAY" ||
    raw?.episodeBlock === "SURGE_7_DAY" ||
    raw?.episodeBlock === "SURGE_14_DAY" ||
    raw?.episodeBlock === "STANDBY_ONLY"
      ? raw.episodeBlock
      : "STANDBY_ONLY";

  const computedQuote = calcCareQuote({
    tierId,
    rankCode: preferredRank,
    tier5Block: episodeBlock,
    subsistenceOption,
  }).totalClientNgn;

  const rawQuote = Number(raw?.estimatedQuoteNGN ?? raw?.estimatedQuoteNgn ?? 0);
  const quoteAmount = rawQuote > 0 ? Math.round(rawQuote) : computedQuote;

  const ext = raw?.externalContacts || {};
  const sec = raw?.secondaryContact || raw?.nextOfKinSecondary || {};
  const nokPrimary: NextOfKinContact = raw?.nextOfKinPrimary || {
    name: String(raw?.contactName || ""),
    relationship: String(raw?.contactRelationship || "Family Contact"),
    phone: String(raw?.phone || ""),
    whatsappOrEmail: String(raw?.whatsappOrEmail || ""),
  };
  const nokSecondary: NextOfKinContact = {
    name: String(sec?.name || ""),
    relationship: String(sec?.relationship || ""),
    phone: String(sec?.phone || ""),
  };

  const personalNurse: EscalationContact = raw?.personalNurse || {
    name: String(ext?.personalNurseName || ""),
    phone: String(ext?.personalNursePhone || ""),
  };
  const dietician: EscalationContact = raw?.dietician || {
    name: String(ext?.dieticianName || ""),
  };
  const preferredHospital: EscalationContact = raw?.preferredHospital || {
    name: String(ext?.preferredHospital || ""),
    phone: String(ext?.hospitalPhone || ""),
  };

  const age = String(raw?.age ?? raw?.clientAge ?? "").trim();
  const gender = String(raw?.gender ?? raw?.clientGender ?? "Female").trim();
  const moveInDate = String(raw?.moveInDate ?? raw?.startDate ?? "").trim();
  const branchId = String(raw?.branchId || "owerri").trim().toLowerCase();
  const branchMeta = findDispatchHub(branchId);
  const shiftType = resolveCanonicalShiftType(
    raw?.shiftType,
    raw?.preferredSchedule,
    tierId
  );

  const rawStatus = String(raw?.status || "PENDING_REVIEW").toUpperCase();
  const status: EnrollmentWorkflowStatus =
    rawStatus === "APPROVED" ||
    rawStatus === "REJECTED" ||
    rawStatus === "NEEDS_INFO" ||
    rawStatus === "PENDING" ||
    rawStatus === "PENDING_REVIEW"
      ? (rawStatus as EnrollmentWorkflowStatus)
      : "PENDING_REVIEW";

  const advancePaymentStatus =
    raw?.advancePaymentStatus === "PAID" ||
    raw?.advancePaymentStatus === "OVERDUE_SUSPENDED"
      ? raw.advancePaymentStatus
      : "UNPAID";

  const invoiceStatus =
    raw?.invoiceStatus === "PAID" ||
    raw?.invoiceStatus === "PENDING" ||
    raw?.invoiceStatus === "OVERDUE_SUSPENDED"
      ? raw.invoiceStatus
      : advancePaymentStatus;

  const preActivationStatus: PreActivationStatus =
    raw?.preActivationStatus === "READY_FOR_STANDBY" ||
    raw?.preActivationStatus === "ACTIVE_SURGE"
      ? raw.preActivationStatus
      : "PENDING_PRE_ACTIVATION";

  return {
    id: String(raw?.id || generateAssessmentReferenceId()),
    submittedAtWAT:
      typeof raw?.submittedAtWAT === "string" && raw.submittedAtWAT.includes("WAT")
        ? raw.submittedAtWAT
        : formatWatTime(createdIso, false),
    createdAt: createdIso,
    updatedAt: raw?.updatedAt || createdIso,
    status,
    assessmentStatus: String(raw?.assessmentStatus || "PENDING_CARE_ASSESSMENT"),
    preActivationStatus,
    advancePaymentStatus,
    invoiceStatus,

    clientName: String(raw?.clientName || "Unnamed Client").trim(),
    age,
    clientAge: age,
    gender,
    clientGender: gender,
    address: String(raw?.address || "").trim(),
    landmark: String(raw?.landmark || "").trim(),
    stateLga: String(raw?.stateLga || "Imo State: Owerri Municipal").trim(),
    branchId,
    dispatchedBy: String(raw?.dispatchedBy || branchMeta.label),
    moveInDate,
    startDate: moveInDate,

    phone: String(raw?.phone || nokPrimary.phone || "").trim(),
    whatsappOrEmail: String(raw?.whatsappOrEmail || nokPrimary.whatsappOrEmail || "").trim(),
    contactName: String(raw?.contactName || nokPrimary.name || "").trim(),
    contactRelationship: String(raw?.contactRelationship || nokPrimary.relationship || "").trim(),
    nextOfKinPrimary: nokPrimary,
    nextOfKinSecondary: nokSecondary,
    secondaryContact: nokSecondary,
    personalNurse,
    dietician,
    preferredHospital,
    externalContacts: {
      personalNurseName: personalNurse.name,
      personalNursePhone: personalNurse.phone || "",
      dieticianName: dietician.name,
      preferredHospital: preferredHospital.name,
      hospitalPhone: preferredHospital.phone || "",
    },

    serviceTier: tierId,
    serviceTierLabel: raw?.serviceTierLabel || resolveTierDisplayLabel(tierId),
    recommendedTier: raw?.recommendedTier || resolveTierDisplayLabel(tierId),
    preferredRank,
    shiftType,
    preferredSchedule: String(raw?.preferredSchedule || shiftType),
    requestedActivities: Array.isArray(raw?.requestedActivities)
      ? raw.requestedActivities
      : [],
    subsistenceOption,
    episodeBlock,
    estimatedQuoteNGN: quoteAmount,
    estimatedQuoteNgn: quoteAmount,
    rotationCycleDays: Number(raw?.rotationCycleDays || 7),
    privateRestingSpaceConfirmed: Boolean(raw?.privateRestingSpaceConfirmed),

    homeNotes: String(raw?.homeNotes || ""),
    careAssessment: raw?.careAssessment || null,
    accessProtocol: raw?.accessProtocol || null,
    agreements: raw?.agreements || null,
    preActivationChecklist: buildDefaultChecklist({
      ...raw,
      advancePaymentStatus,
      invoiceStatus,
      personalNurse,
      dietician,
      preferredHospital,
      moveInDate,
    }),

    rnAssessmentNote: raw?.rnAssessmentNote || "",
    rnReviewedBy: raw?.rnReviewedBy || "",
    rnReviewedAt: raw?.rnReviewedAt || "",
    rnCarePlanApproved: Boolean(
      raw?.rnCarePlanApproved || raw?.assessmentStatus === "READY_FOR_CARE"
    ),
    branchDispatchNote: raw?.branchDispatchNote || "",
    assignedCaregiverId: raw?.assignedCaregiverId || null,
    assignedCaregiverName: raw?.assignedCaregiverName || null,
    assignedCaregiverRank: raw?.assignedCaregiverRank || null,
    dispatchedAt: raw?.dispatchedAt || "",
    dispatchedByCoordinator: raw?.dispatchedByCoordinator || "",
    approvedClientId: raw?.approvedClientId || null,
    reviewedBy: raw?.reviewedBy || "",
    reviewedAt: raw?.reviewedAt || "",
    missingInfoRequest: raw?.missingInfoRequest || "",
    missingInfoRequestedAt: raw?.missingInfoRequestedAt || "",
    missingInfoRequestedBy: raw?.missingInfoRequestedBy || "",
  };
}

function readStoredEnrollments(): ClientAssessmentRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(VAC_ENROLLMENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeClientAssessmentRecord);
  } catch {
    return [];
  }
}

function writeStoredEnrollments(records: ClientAssessmentRecord[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(VAC_ENROLLMENTS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore storage quota errors
  }
}

function toSortMs(val?: string | null): number {
  if (!val) return 0;
  const parsed = Date.parse(val);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function mergeAssessmentLists(
  primary: ClientAssessmentRecord[],
  incoming: ClientAssessmentRecord[]
): ClientAssessmentRecord[] {
  const byId = new Map<string, ClientAssessmentRecord>();
  for (const item of primary) {
    if (item?.id) byId.set(item.id, item);
  }
  for (const item of incoming) {
    if (!item?.id) continue;
    const prev = byId.get(item.id);
    if (!prev) {
      byId.set(item.id, item);
      continue;
    }
    const prevUpdated = toSortMs(prev.updatedAt || prev.reviewedAt || prev.createdAt);
    const nextUpdated = toSortMs(item.updatedAt || item.reviewedAt || item.createdAt);
    const newer = nextUpdated >= prevUpdated ? item : prev;
    const older = nextUpdated >= prevUpdated ? prev : item;
    byId.set(item.id, normalizeClientAssessmentRecord({ ...older, ...newer }));
  }
  const sorted = Array.from(byId.values()).sort(
    (a, b) => toSortMs(b.createdAt) - toSortMs(a.createdAt)
  );
  return sorted;
}

export interface SubmitClientAssessmentInput {
  id?: string;
  clientName: string;
  age: string;
  gender: string;
  address: string;
  landmark: string;
  stateLga: string;
  branchId: string;
  dispatchedBy?: string;
  moveInDate: string;
  contactName: string;
  contactRelationship: string;
  phone: string;
  whatsappOrEmail: string;
  secondaryName?: string;
  secondaryRelationship?: string;
  secondaryPhone?: string;
  personalNurseName?: string;
  personalNursePhone?: string;
  dieticianName?: string;
  preferredHospital?: string;
  hospitalPhone?: string;
  serviceTier: ServiceTierId;
  preferredRank: CaregiverRankCode;
  shiftType: CanonicalShiftType;
  preferredSchedule: string;
  requestedActivities: string[];
  subsistenceOption: SubsistenceOption;
  episodeBlock?: Tier5BlockOption;
  privateRestingSpaceConfirmed: boolean;
  homeNotes: string;
  careAssessment: {
    livingSituation: string;
    livingSituationLabel: string;
    mobilityLevel: string;
    mobilityLevelLabel: string;
    flareUpFrequency: string;
    flareUpFrequencyLabel: string;
    suggestedTier: ServiceTierId;
  };
  accessProtocol: {
    method: string;
    backupHolder: string;
    notes: string;
  };
  agreements: {
    advancePaymentAccepted: boolean;
    defaultProtectionAccepted: boolean;
    nonMedicalScopeAccepted: boolean;
  };
  referralHandle?: string;
}

interface VacsDataContextValue {
  clientEnrollments: ClientAssessmentRecord[];
  pendingAssessmentsCount: number;
  caregivers: any[];
  refreshEnrollments: () => Promise<void>;
  submitClientAssessment: (
    input: SubmitClientAssessmentInput
  ) => Promise<ClientAssessmentRecord>;
  togglePreActivationChecklist: (
    id: string,
    key: keyof PreActivationChecklistState,
    actorEmail?: string
  ) => Promise<ClientAssessmentRecord | null>;
  updateBillingStatus: (
    id: string,
    params: {
      advancePaymentStatus: "UNPAID" | "PAID" | "OVERDUE_SUSPENDED";
      preActivationStatus: PreActivationStatus;
      actorEmail?: string;
    }
  ) => Promise<{ ok: boolean; message: string }>;
  approveAndActivateClient: (
    id: string,
    params: {
      actorEmail?: string;
      serviceTier?: ServiceTierId;
      assignedCaregiverId?: string;
      assignedCaregiverName?: string;
      advancePaymentStatus?: "UNPAID" | "PAID" | "OVERDUE_SUSPENDED";
      preActivationStatus?: PreActivationStatus;
    }
  ) => Promise<{ ok: boolean; message: string; clientId?: string }>;
  assignBranchCoordinator: (
    id: string,
    branchId: string,
    note?: string,
    actorEmail?: string
  ) => Promise<{ ok: boolean; message: string }>;
  requestMissingInfo: (
    id: string,
    missingInfoRequest: string,
    actorEmail?: string
  ) => Promise<{ ok: boolean; message: string }>;
  rejectClientAssessment: (
    id: string,
    actorEmail?: string
  ) => Promise<{ ok: boolean; message: string }>;
  deleteClientAssessment: (id: string) => Promise<{ ok: boolean; message: string }>;
  rnApproveCareReadiness: (
    id: string,
    params: {
      assessmentStatus: string;
      serviceTier: ServiceTierId;
      rnAssessmentNote: string;
      rnCarePlanApproved: boolean;
      actorEmail?: string;
      preferredHospitalConfirmed?: boolean;
      personalNurseAndDieticianConfirmed?: boolean;
    }
  ) => Promise<{ ok: boolean; message: string }>;
  coordinatorDispatchCaregiver: (
    id: string,
    params: {
      caregiverId: string;
      caregiverName: string;
      caregiverRank?: string;
      shiftType: CanonicalShiftType;
      branchDispatchNote: string;
      actorEmail?: string;
    }
  ) => Promise<{ ok: boolean; message: string }>;
}

const VacsDataContext = createContext<VacsDataContextValue | null>(null);

export function VacsDataProvider({
  user,
  children,
}: {
  user: any;
  children: React.ReactNode;
}) {
  const [clientEnrollments, setClientEnrollments] = useState<ClientAssessmentRecord[]>(() =>
    readStoredEnrollments()
  );
  const [caregivers, setCaregivers] = useState<any[]>([]);

  const applyMerge = useCallback((incoming: ClientAssessmentRecord[]) => {
    setClientEnrollments((prev) => {
      const merged = mergeAssessmentLists(prev, incoming);
      writeStoredEnrollments(merged);
      return merged;
    });
  }, []);

  const refreshEnrollments = useCallback(async () => {
    try {
      const res = await fetch("/api/client-enrollments");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.enrollments)) {
          applyMerge(data.enrollments.map(normalizeClientAssessmentRecord));
        }
      }
    } catch {
      // Offline / SQLite unreachable; localStorage retains state
    }
  }, [applyMerge]);

  // Listen to cross-tab localStorage updates and initial SQLite fetch
  useEffect(() => {
    refreshEnrollments();

    const handleStorage = (e: StorageEvent) => {
      if (e.key === VAC_ENROLLMENTS_STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) {
            applyMerge(parsed.map(normalizeClientAssessmentRecord));
          }
        } catch {
          // ignore invalid JSON
        }
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [applyMerge, refreshEnrollments]);

  // Live Firestore stream for authenticated Admin / RN users + Caregivers list
  useEffect(() => {
    if (!auth.currentUser || !user) return;
    const isStaffViewer =
      user.isSuper === true ||
      user.role === "ADMIN" ||
      user.role === "RN" ||
      user.role === "HR" ||
      user.email?.toLowerCase() === "princewill.iwuoha@gmail.com";

    if (!isStaffViewer) return;

    const unsubEnrollments = onSnapshot(
      collection(db, "client_enrollments"),
      (snap) => {
        const docs = snap.docs.map((d) =>
          normalizeClientAssessmentRecord({ id: d.id, ...d.data() })
        );
        if (docs.length > 0) {
          applyMerge(docs);
        }
      },
      (err) => {
        console.warn("Firestore client_enrollments stream warning:", err?.message);
      }
    );

    const unsubCaregivers = onSnapshot(
      query(collection(db, "users"), where("role", "==", "CAREGIVER")),
      (snap) => {
        setCaregivers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );

    return () => {
      unsubEnrollments();
      unsubCaregivers();
    };
  }, [user, applyMerge]);

  const resolveActorRole = useCallback((): "SUPERADMIN" | "RN" | "HR" | "ADMIN" => {
    if (user?.isSuper || user?.email?.toLowerCase() === "princewill.iwuoha@gmail.com") {
      return "SUPERADMIN";
    }
    if (user?.role === "RN") return "RN";
    if (user?.role === "HR") return "HR";
    return "ADMIN";
  }, [user]);

  const syncPatchToBackend = useCallback(
    async (
      record: ClientAssessmentRecord,
      patch: Record<string, any>,
      actorRole: "SUPERADMIN" | "RN" | "HR" | "ADMIN"
    ) => {
      try {
        await updateDoc(doc(db, "client_enrollments", record.id), patch);
      } catch {
        try {
          await setDoc(doc(db, "client_enrollments", record.id), { ...record, ...patch }, { merge: true });
        } catch (fsErr) {
          console.warn("Firestore enrollment sync warning:", fsErr);
        }
      }

      try {
        const token = auth.currentUser ? await auth.currentUser.getIdToken().catch(() => "") : "";
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
          "x-vacs-role": actorRole,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        };
        const res = await fetch(`/api/client-enrollments/${encodeURIComponent(record.id)}`, {
          method: "PATCH",
          headers,
          body: JSON.stringify({ ...patch, actorRole }),
        });
        if (res.status === 404) {
          // Ensure SQLite has the record first if created locally
          await fetch("/api/client-enrollments", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(record),
          });
          await fetch(`/api/client-enrollments/${encodeURIComponent(record.id)}`, {
            method: "PATCH",
            headers,
            body: JSON.stringify({ ...patch, actorRole }),
          });
        }
      } catch (apiErr) {
        console.warn("SQLite enrollment sync warning:", apiErr);
      }
    },
    []
  );

  const submitClientAssessment = useCallback(
    async (input: SubmitClientAssessmentInput): Promise<ClientAssessmentRecord> => {
      const nowIso = getWatNowIso();
      const submittedAtWAT = formatWatTime(nowIso, false);
      const id = input.id || generateAssessmentReferenceId();
      const branchMeta = findDispatchHub(input.branchId);
      const episodeBlock: Tier5BlockOption =
        input.episodeBlock || (input.serviceTier === "TIER_5" ? "STANDBY_ONLY" : "STANDBY_ONLY");

      const quoteTotal = calcCareQuote({
        tierId: input.serviceTier,
        rankCode: input.preferredRank,
        tier5Block: episodeBlock,
        subsistenceOption: input.subsistenceOption,
      }).totalClientNgn;

      const rawRecord = {
        id,
        submittedAtWAT,
        createdAt: nowIso,
        updatedAt: nowIso,
        status: "PENDING_REVIEW",
        assessmentStatus: "PENDING_CARE_ASSESSMENT",
        preActivationStatus: "PENDING_PRE_ACTIVATION",
        advancePaymentStatus: "UNPAID",
        invoiceStatus: "UNPAID",
        clientName: input.clientName.trim(),
        age: input.age.trim(),
        clientAge: input.age.trim(),
        gender: input.gender,
        clientGender: input.gender,
        address: input.address.trim(),
        landmark: input.landmark.trim(),
        stateLga: input.stateLga,
        branchId: branchMeta.id,
        dispatchedBy: input.dispatchedBy || branchMeta.label,
        moveInDate: input.moveInDate.trim(),
        startDate: input.moveInDate.trim(),
        contactName: input.contactName.trim(),
        contactRelationship: input.contactRelationship,
        phone: input.phone.trim(),
        whatsappOrEmail: input.whatsappOrEmail.trim(),
        nextOfKinPrimary: {
          name: input.contactName.trim(),
          relationship: input.contactRelationship,
          phone: input.phone.trim(),
          whatsappOrEmail: input.whatsappOrEmail.trim(),
        },
        nextOfKinSecondary: {
          name: (input.secondaryName || "").trim(),
          relationship: input.secondaryRelationship || "",
          phone: (input.secondaryPhone || "").trim(),
        },
        secondaryContact: {
          name: (input.secondaryName || "").trim(),
          relationship: input.secondaryRelationship || "",
          phone: (input.secondaryPhone || "").trim(),
        },
        personalNurse: {
          name: (input.personalNurseName || "").trim(),
          phone: (input.personalNursePhone || "").trim(),
        },
        dietician: {
          name: (input.dieticianName || "").trim(),
        },
        preferredHospital: {
          name: (input.preferredHospital || "").trim(),
          phone: (input.hospitalPhone || "").trim(),
        },
        externalContacts: {
          personalNurseName: (input.personalNurseName || "").trim(),
          personalNursePhone: (input.personalNursePhone || "").trim(),
          dieticianName: (input.dieticianName || "").trim(),
          preferredHospital: (input.preferredHospital || "").trim(),
          hospitalPhone: (input.hospitalPhone || "").trim(),
        },
        serviceTier: input.serviceTier,
        preferredRank: input.preferredRank,
        shiftType: input.shiftType,
        preferredSchedule: input.preferredSchedule,
        requestedActivities: input.requestedActivities,
        subsistenceOption: input.subsistenceOption,
        episodeBlock,
        estimatedQuoteNGN: quoteTotal,
        estimatedQuoteNgn: quoteTotal,
        rotationCycleDays: 7,
        privateRestingSpaceConfirmed: input.privateRestingSpaceConfirmed,
        homeNotes: input.homeNotes.trim(),
        careAssessment: input.careAssessment,
        accessProtocol: input.accessProtocol,
        agreements: input.agreements,
        referralHandle: input.referralHandle ? input.referralHandle.trim().toLowerCase() : undefined,
      };

      const normalized = normalizeClientAssessmentRecord(rawRecord);

      // 1. Write immediately to shared state + localStorage so instant route navigation never drops it
      setClientEnrollments((prev) => {
        const next = [normalized, ...prev.filter((item) => item.id !== normalized.id)];
        writeStoredEnrollments(next);
        return next;
      });

      // 2. Persist asynchronously to Firestore and SQLite API
      try {
        await setDoc(doc(db, "client_enrollments", id), normalized);
      } catch (fsErr) {
        console.warn("Firestore client_enrollments create warning:", fsErr);
      }

      try {
        await fetch("/api/client-enrollments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(normalized),
        });
      } catch (apiErr) {
        console.warn("API client-enrollments create warning:", apiErr);
      }

      return normalized;
    },
    []
  );

  const togglePreActivationChecklist = useCallback(
    async (
      id: string,
      key: keyof PreActivationChecklistState,
      actorEmail?: string
    ): Promise<ClientAssessmentRecord | null> => {
      const target = clientEnrollments.find((item) => item.id === id);
      if (!target) return null;

      const updatedChecklist: PreActivationChecklistState = {
        ...target.preActivationChecklist,
        [key]: !target.preActivationChecklist[key],
      };
      const nowIso = getWatNowIso();
      const updatedRecord: ClientAssessmentRecord = {
        ...target,
        preActivationChecklist: updatedChecklist,
        updatedAt: nowIso,
      };

      setClientEnrollments((prev) => {
        const next = prev.map((item) => (item.id === id ? updatedRecord : item));
        writeStoredEnrollments(next);
        return next;
      });

      const actorRole = resolveActorRole();

      if (actorRole === "SUPERADMIN" || actorRole === "RN" || actorRole === "HR") {
        await syncPatchToBackend(
          updatedRecord,
          { preActivationChecklist: updatedChecklist, updatedAt: nowIso },
          actorRole
        );
        if (actorEmail) {
          await logAudit(
            actorEmail,
            "PRE_ACTIVATION_CHECKLIST_UPDATED",
            `Updated checklist item (${key}) for ${target.clientName} (${target.id}).`,
            target.branchId
          ).catch(() => {});
        }
      }
      return updatedRecord;
    },
    [clientEnrollments, resolveActorRole, syncPatchToBackend]
  );

  const updateBillingStatus = useCallback(
    async (
      id: string,
      params: {
        advancePaymentStatus: "UNPAID" | "PAID" | "OVERDUE_SUSPENDED";
        preActivationStatus: PreActivationStatus;
        actorEmail?: string;
      }
    ) => {
      const target = clientEnrollments.find((item) => item.id === id);
      if (!target) return { ok: false, message: "Client assessment record not found." };

      if (
        (params.preActivationStatus === "READY_FOR_STANDBY" ||
          params.preActivationStatus === "ACTIVE_SURGE") &&
        params.advancePaymentStatus !== "PAID"
      ) {
        return {
          ok: false,
          message:
            "100% advance payment must be marked PAID before unlocking Standby or 24-Hr Surge.",
        };
      }

      const nowIso = getWatNowIso();
      const updatedChecklist: PreActivationChecklistState = {
        ...target.preActivationChecklist,
        initialStandbyRetainerPaid: params.advancePaymentStatus === "PAID",
      };
      const updatedRecord: ClientAssessmentRecord = {
        ...target,
        advancePaymentStatus: params.advancePaymentStatus,
        invoiceStatus: params.advancePaymentStatus,
        preActivationStatus: params.preActivationStatus,
        preActivationChecklist: updatedChecklist,
        reviewedBy: params.actorEmail || user?.email || "superadmin@vacs.test",
        reviewedAt: nowIso,
        updatedAt: nowIso,
      };

      setClientEnrollments((prev) => {
        const next = prev.map((item) => (item.id === id ? updatedRecord : item));
        writeStoredEnrollments(next);
        return next;
      });

      const actorRole = resolveActorRole();
      await syncPatchToBackend(
        updatedRecord,
        {
          advancePaymentStatus: params.advancePaymentStatus,
          invoiceStatus: params.advancePaymentStatus,
          preActivationStatus: params.preActivationStatus,
          preActivationChecklist: updatedChecklist,
          reviewedBy: updatedRecord.reviewedBy,
          reviewedAt: nowIso,
          overrideGate: true,
        },
        actorRole === "HR" ? "HR" : "SUPERADMIN"
      );

      if (target.approvedClientId) {
        try {
          await updateDoc(doc(db, "clients", target.approvedClientId), {
            advancePaymentStatus: params.advancePaymentStatus,
            preActivationStatus: params.preActivationStatus,
            updatedAt: nowIso,
          });
        } catch {
          // ignore if client doc not created yet
        }
      }

      return {
        ok: true,
        message: `Billing & pre-activation updated for ${target.clientName}.`,
      };
    },
    [clientEnrollments, user, resolveActorRole, syncPatchToBackend]
  );

  const approveAndActivateClient = useCallback(
    async (
      id: string,
      params: {
        actorEmail?: string;
        serviceTier?: ServiceTierId;
        assignedCaregiverId?: string;
        assignedCaregiverName?: string;
        advancePaymentStatus?: "UNPAID" | "PAID" | "OVERDUE_SUSPENDED";
        preActivationStatus?: PreActivationStatus;
      }
    ) => {
      const target = clientEnrollments.find((item) => item.id === id);
      if (!target) return { ok: false, message: "Client assessment record not found." };

      const tierId = params.serviceTier || target.serviceTier;
      const tierDef = SERVICE_TIERS.find((t) => t.id === tierId) || SERVICE_TIERS[1];
      const paymentStatus = params.advancePaymentStatus || target.advancePaymentStatus || "UNPAID";
      const gateStatus: PreActivationStatus =
        params.preActivationStatus ||
        target.preActivationStatus ||
        (paymentStatus === "PAID" ? "READY_FOR_STANDBY" : "PENDING_PRE_ACTIVATION");

      const cgId = params.assignedCaregiverId ?? target.assignedCaregiverId ?? "";
      const cgName = params.assignedCaregiverName ?? target.assignedCaregiverName ?? "";
      const approvedClientId = target.approvedClientId || `VAC-CL-${Date.now()}`;
      const reviewerEmail = params.actorEmail || user?.email || "superadmin@vacs.test";
      const nowIso = getWatNowIso();

      const updatedRecord: ClientAssessmentRecord = {
        ...target,
        status: "APPROVED",
        assessmentStatus: "READY_FOR_CARE",
        serviceTier: tierId,
        serviceTierLabel: resolveTierDisplayLabel(tierId),
        recommendedTier: tierDef.name,
        advancePaymentStatus: paymentStatus,
        invoiceStatus: paymentStatus,
        preActivationStatus: gateStatus,
        assignedCaregiverId: cgId || null,
        assignedCaregiverName: cgName || null,
        approvedClientId,
        reviewedBy: reviewerEmail,
        reviewedAt: nowIso,
        updatedAt: nowIso,
        missingInfoRequest: "",
      };

      setClientEnrollments((prev) => {
        const next = prev.map((item) => (item.id === id ? updatedRecord : item));
        writeStoredEnrollments(next);
        return next;
      });

      try {
        await setDoc(
          doc(db, "clients", approvedClientId),
          {
            id: approvedClientId,
            uid: approvedClientId,
            fullName: updatedRecord.clientName,
            age: updatedRecord.age,
            gender: updatedRecord.gender,
            address: updatedRecord.address,
            landmark: updatedRecord.landmark,
            stateLga: updatedRecord.stateLga,
            branchId: updatedRecord.branchId,
            dispatchedBy: updatedRecord.dispatchedBy,
            contactName: updatedRecord.contactName,
            contactRelationship: updatedRecord.contactRelationship,
            phone: updatedRecord.phone,
            whatsappOrEmail: updatedRecord.whatsappOrEmail,
            secondaryContact: updatedRecord.nextOfKinSecondary,
            accessProtocol: updatedRecord.accessProtocol,
            externalContacts: updatedRecord.externalContacts,
            preferredSchedule: updatedRecord.preferredSchedule,
            shiftType: updatedRecord.shiftType,
            routineTasks: updatedRecord.requestedActivities,
            careNotes: updatedRecord.rnAssessmentNote || updatedRecord.homeNotes,
            tier: tierDef.name,
            serviceTier: tierId,
            preferredRank: updatedRecord.preferredRank,
            preActivationStatus: gateStatus,
            advancePaymentStatus: paymentStatus,
            subsistenceOption: updatedRecord.subsistenceOption,
            episodeBlock: updatedRecord.episodeBlock,
            moveInDate: updatedRecord.moveInDate,
            estimatedQuoteNgn: updatedRecord.estimatedQuoteNGN,
            rotationCycleDays: updatedRecord.rotationCycleDays,
            assignedCaregiverId: cgId || null,
            assignedCaregiverName: cgName || null,
            status: paymentStatus === "OVERDUE_SUSPENDED" ? "SUSPENDED" : "ACTIVE",
            health: 95,
            enrollmentId: updatedRecord.id,
            createdAt: nowIso,
            updatedAt: nowIso,
            updatedBy: reviewerEmail,
          },
          { merge: true }
        );
      } catch (clientErr) {
        console.warn("Firestore client creation warning:", clientErr);
      }

      const actorRole = resolveActorRole();
      await syncPatchToBackend(
        updatedRecord,
        {
          status: "APPROVED",
          assessmentStatus: "READY_FOR_CARE",
          serviceTier: tierId,
          recommendedTier: tierDef.name,
          preActivationStatus: gateStatus,
          advancePaymentStatus: paymentStatus,
          invoiceStatus: paymentStatus,
          overrideGate: true,
          approvedClientId,
          assignedCaregiverId: cgId || undefined,
          assignedCaregiverName: cgName || undefined,
          reviewedBy: reviewerEmail,
          reviewedAt: nowIso,
        },
        actorRole === "HR" ? "HR" : "SUPERADMIN"
      );

      await logAudit(
        reviewerEmail,
        "CLIENT_ENROLLMENT_APPROVED",
        `Approved & activated client ${updatedRecord.clientName} (${updatedRecord.id} -> ${approvedClientId}).`,
        updatedRecord.branchId
      ).catch(() => {});

      return {
        ok: true,
        clientId: approvedClientId,
        message: `${updatedRecord.clientName} has been approved and activated as an active VACS client.`,
      };
    },
    [clientEnrollments, user, resolveActorRole, syncPatchToBackend]
  );

  const assignBranchCoordinator = useCallback(
    async (id: string, branchId: string, note?: string, actorEmail?: string) => {
      const target = clientEnrollments.find((item) => item.id === id);
      if (!target) return { ok: false, message: "Client assessment record not found." };

      const branchMeta = findDispatchHub(branchId);
      const nowIso = getWatNowIso();
      const updatedRecord: ClientAssessmentRecord = {
        ...target,
        branchId: branchMeta.id,
        dispatchedBy: branchMeta.label,
        branchDispatchNote:
          note !== undefined && note.trim() ? note.trim() : target.branchDispatchNote,
        updatedAt: nowIso,
      };

      setClientEnrollments((prev) => {
        const next = prev.map((item) => (item.id === id ? updatedRecord : item));
        writeStoredEnrollments(next);
        return next;
      });

      const actorRole = resolveActorRole();
      await syncPatchToBackend(
        updatedRecord,
        {
          branchId: branchMeta.id,
          dispatchedBy: branchMeta.label,
          branchDispatchNote: updatedRecord.branchDispatchNote,
          updatedAt: nowIso,
        },
        actorRole === "HR" ? "HR" : "SUPERADMIN"
      );

      await logAudit(
        actorEmail || user?.email || "superadmin@vacs.test",
        "CLIENT_BRANCH_ASSIGNED",
        `Assigned ${target.clientName} (${target.id}) to ${branchMeta.label}.`,
        branchMeta.id
      ).catch(() => {});

      return {
        ok: true,
        message: `Assigned ${target.clientName} to ${branchMeta.label}.`,
      };
    },
    [clientEnrollments, user, resolveActorRole, syncPatchToBackend]
  );

  const requestMissingInfo = useCallback(
    async (id: string, missingInfoText: string, actorEmail?: string) => {
      const target = clientEnrollments.find((item) => item.id === id);
      if (!target) return { ok: false, message: "Client assessment record not found." };
      const cleanNote = missingInfoText.trim();
      if (!cleanNote) {
        return { ok: false, message: "Please describe what missing details are needed." };
      }

      const nowIso = getWatNowIso();
      const requester = actorEmail || user?.email || "superadmin@vacs.test";
      const updatedRecord: ClientAssessmentRecord = {
        ...target,
        status: "NEEDS_INFO",
        missingInfoRequest: cleanNote,
        missingInfoRequestedAt: nowIso,
        missingInfoRequestedBy: requester,
        updatedAt: nowIso,
      };

      setClientEnrollments((prev) => {
        const next = prev.map((item) => (item.id === id ? updatedRecord : item));
        writeStoredEnrollments(next);
        return next;
      });

      const actorRole = resolveActorRole();
      await syncPatchToBackend(
        updatedRecord,
        {
          status: "NEEDS_INFO",
          missingInfoRequest: cleanNote,
          missingInfoRequestedAt: nowIso,
          missingInfoRequestedBy: requester,
          updatedAt: nowIso,
        },
        actorRole === "HR" ? "HR" : "SUPERADMIN"
      );

      await logAudit(
        requester,
        "CLIENT_MISSING_INFO_REQUESTED",
        `Requested missing details for ${target.clientName} (${target.id}): ${cleanNote}`,
        target.branchId
      ).catch(() => {});

      return {
        ok: true,
        message: `Missing info request saved for ${target.clientName}.`,
      };
    },
    [clientEnrollments, user, resolveActorRole, syncPatchToBackend]
  );

  const rejectClientAssessment = useCallback(
    async (id: string, actorEmail?: string) => {
      const target = clientEnrollments.find((item) => item.id === id);
      if (!target) return { ok: false, message: "Client assessment record not found." };

      const nowIso = getWatNowIso();
      const reviewer = actorEmail || user?.email || "superadmin@vacs.test";
      const updatedRecord: ClientAssessmentRecord = {
        ...target,
        status: "REJECTED",
        reviewedBy: reviewer,
        reviewedAt: nowIso,
        updatedAt: nowIso,
      };

      setClientEnrollments((prev) => {
        const next = prev.map((item) => (item.id === id ? updatedRecord : item));
        writeStoredEnrollments(next);
        return next;
      });

      const actorRole = resolveActorRole();
      await syncPatchToBackend(
        updatedRecord,
        {
          status: "REJECTED",
          reviewedBy: reviewer,
          reviewedAt: nowIso,
        },
        actorRole === "HR" ? "HR" : "SUPERADMIN"
      );

      return { ok: true, message: `${target.clientName}'s assessment was marked Rejected.` };
    },
    [clientEnrollments, user, resolveActorRole, syncPatchToBackend]
  );

  const deleteClientAssessment = useCallback(async (id: string) => {
    setClientEnrollments((prev) => {
      const next = prev.filter((item) => item.id !== id);
      writeStoredEnrollments(next);
      return next;
    });
    try {
      await deleteDoc(doc(db, "client_enrollments", id));
    } catch {
      // ignore offline
    }
    try {
      const token = auth.currentUser ? await auth.currentUser.getIdToken().catch(() => "") : "";
      await fetch(`/api/client-enrollments/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
    } catch {
      // ignore offline
    }
    return { ok: true, message: "Client assessment removed." };
  }, []);

  const rnApproveCareReadiness = useCallback(
    async (
      id: string,
      params: {
        assessmentStatus: string;
        serviceTier: ServiceTierId;
        rnAssessmentNote: string;
        rnCarePlanApproved: boolean;
        actorEmail?: string;
        preferredHospitalConfirmed?: boolean;
        personalNurseAndDieticianConfirmed?: boolean;
      }
    ) => {
      const target = clientEnrollments.find((item) => item.id === id);
      if (!target) return { ok: false, message: "Client assessment record not found." };

      const tierDef =
        SERVICE_TIERS.find((t) => t.id === params.serviceTier) || SERVICE_TIERS[1];
      const reviewer = params.actorEmail || user?.email || "rn@vacs.test";
      const nowIso = getWatNowIso();
      const updatedChecklist: PreActivationChecklistState = {
        ...target.preActivationChecklist,
        preferredHospitalConfirmed:
          params.preferredHospitalConfirmed ??
          target.preActivationChecklist.preferredHospitalConfirmed,
        personalNurseAndDieticianConfirmed:
          params.personalNurseAndDieticianConfirmed ??
          target.preActivationChecklist.personalNurseAndDieticianConfirmed,
      };

      const quoteTotal = calcCareQuote({
        tierId: params.serviceTier,
        rankCode: target.preferredRank,
        tier5Block: target.episodeBlock,
        subsistenceOption: target.subsistenceOption,
      }).totalClientNgn;

      const updatedRecord: ClientAssessmentRecord = {
        ...target,
        assessmentStatus: params.assessmentStatus,
        serviceTier: params.serviceTier,
        serviceTierLabel: resolveTierDisplayLabel(params.serviceTier),
        recommendedTier: tierDef.name,
        rnAssessmentNote: params.rnAssessmentNote.trim(),
        rnReviewedBy: reviewer,
        rnReviewedAt: nowIso,
        rnCarePlanApproved: params.rnCarePlanApproved,
        preActivationChecklist: updatedChecklist,
        estimatedQuoteNGN: quoteTotal,
        estimatedQuoteNgn: quoteTotal,
        updatedAt: nowIso,
      };

      setClientEnrollments((prev) => {
        const next = prev.map((item) => (item.id === id ? updatedRecord : item));
        writeStoredEnrollments(next);
        return next;
      });

      await syncPatchToBackend(
        updatedRecord,
        {
          assessmentStatus: params.assessmentStatus,
          serviceTier: params.serviceTier,
          recommendedTier: tierDef.name,
          rnAssessmentNote: updatedRecord.rnAssessmentNote,
          rnReviewedBy: reviewer,
          rnReviewedAt: nowIso,
          rnCarePlanApproved: params.rnCarePlanApproved,
          preActivationChecklist: updatedChecklist,
        },
        "RN"
      );

      await logAudit(
        reviewer,
        "RN_CARE_PLAN_READINESS_APPROVED",
        `RN reviewed & signed off care readiness (${params.assessmentStatus}, ${tierDef.name}) for ${target.clientName} (${target.id}).`,
        target.branchId
      ).catch(() => {});

      return {
        ok: true,
        message: `Care Plan & Care Readiness signed off for ${target.clientName}.`,
      };
    },
    [clientEnrollments, user, syncPatchToBackend]
  );

  const coordinatorDispatchCaregiver = useCallback(
    async (
      id: string,
      params: {
        caregiverId: string;
        caregiverName: string;
        caregiverRank?: string;
        shiftType: CanonicalShiftType;
        branchDispatchNote: string;
        actorEmail?: string;
      }
    ) => {
      const target = clientEnrollments.find((item) => item.id === id);
      if (!target) return { ok: false, message: "Client assessment record not found." };

      if (params.caregiverId && target.serviceTier === "TIER_5") {
        if (!isRankEligibleForTier5Surge(params.caregiverRank)) {
          return {
            ok: false,
            message: `${params.caregiverName} holds ${getRankDefinition(params.caregiverRank).shortLabel}. Tier 5 Call In Surge requires HCA, SCA I, or SCA II.`,
          };
        }
      }

      if (params.caregiverId) {
        const academyCheck = evaluateShiftRankEligibility({
          caregiverRank: params.caregiverRank,
          serviceTier: target.serviceTier,
          careSpecialty: (target as any).careSpecialty || "GENERAL",
        });
        if (!academyCheck.eligible) {
          return {
            ok: false,
            message:
              academyCheck.reason ||
              `${params.caregiverName} requires ${academyCheck.requiredRankLabel} for this client tier.`,
          };
        }
      }

      const dispatcher = params.actorEmail || user?.email || "coordinator@vacs.test";
      const nowIso = getWatNowIso();
      const updatedRecord: ClientAssessmentRecord = {
        ...target,
        assignedCaregiverId: params.caregiverId || null,
        assignedCaregiverName: params.caregiverName || null,
        assignedCaregiverRank: params.caregiverRank || null,
        shiftType: params.shiftType,
        branchDispatchNote: params.branchDispatchNote.trim(),
        dispatchedAt: nowIso,
        dispatchedByCoordinator: dispatcher,
        updatedAt: nowIso,
      };

      setClientEnrollments((prev) => {
        const next = prev.map((item) => (item.id === id ? updatedRecord : item));
        writeStoredEnrollments(next);
        return next;
      });

      await syncPatchToBackend(
        updatedRecord,
        {
          assignedCaregiverId: params.caregiverId || null,
          assignedCaregiverName: params.caregiverName || null,
          assignedCaregiverRank: params.caregiverRank || null,
          shiftType: params.shiftType,
          branchDispatchNote: updatedRecord.branchDispatchNote,
          dispatchedAt: nowIso,
          dispatchedByCoordinator: dispatcher,
        },
        "ADMIN"
      );

      await logAudit(
        dispatcher,
        "BRANCH_CAREGIVER_DISPATCHED",
        `Dispatched ${params.caregiverName || "Caregiver"} (${params.shiftType}) for ${target.clientName} (${target.id}).`,
        target.branchId
      ).catch(() => {});

      return {
        ok: true,
        message: params.caregiverName
          ? `Assigned & dispatched ${params.caregiverName} (${params.shiftType}) for ${target.clientName}.`
          : `Saved dispatch schedule (${params.shiftType}) for ${target.clientName}.`,
      };
    },
    [clientEnrollments, user, syncPatchToBackend]
  );

  const pendingAssessmentsCount = useMemo(
    () => clientEnrollments.filter((e) => isUnreadPendingStatus(e.status)).length,
    [clientEnrollments]
  );

  const value = useMemo<VacsDataContextValue>(
    () => ({
      clientEnrollments,
      pendingAssessmentsCount,
      caregivers,
      refreshEnrollments,
      submitClientAssessment,
      togglePreActivationChecklist,
      updateBillingStatus,
      approveAndActivateClient,
      assignBranchCoordinator,
      requestMissingInfo,
      rejectClientAssessment,
      deleteClientAssessment,
      rnApproveCareReadiness,
      coordinatorDispatchCaregiver,
    }),
    [
      clientEnrollments,
      pendingAssessmentsCount,
      caregivers,
      refreshEnrollments,
      submitClientAssessment,
      togglePreActivationChecklist,
      updateBillingStatus,
      approveAndActivateClient,
      assignBranchCoordinator,
      requestMissingInfo,
      rejectClientAssessment,
      deleteClientAssessment,
      rnApproveCareReadiness,
      coordinatorDispatchCaregiver,
    ]
  );

  return (
    <VacsDataContext.Provider value={value}>{children}</VacsDataContext.Provider>
  );
}

export function useVacsData() {
  const ctx = useContext(VacsDataContext);
  if (!ctx) {
    throw new Error("useVacsData must be used inside a VacsDataProvider");
  }
  return ctx;
}
