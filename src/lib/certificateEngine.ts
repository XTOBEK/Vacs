// VACS Master Certificate & Field Clearance Engine
// Visiting Angels Caregivers Solutions (visitingangels.com.ng)
// Strictly adhering to VACS Certificate Issuing & Field Clearance Workflow

export type CertificateRank = "HCA" | "PCA" | "SCA_I" | "SCA_II";

export interface CaregiverCertificateRecord {
  id: string; // e.g., VACS-CERT-2026-HCA-0842
  staffId: string;
  staffName: string;
  rank: CertificateRank;
  rankFullName: string;
  designation: string;
  certificationStatus: string;
  attestationText: string;
  restrictionText: string;
  issueDate: string; // YYYY-MM-DD
  expiryDate: string; // YYYY-MM-DD
  issuingBranch: string; // e.g., Owerri Branch HQ
  
  // Step 1: Academy Completion
  academyCompleted: boolean;
  academyCompletedAtWAT?: string;

  // Step 2: Field Operation Approvals (Requires BOTH RN AND Coordinator/Admin + Field Service)
  rnApproved: boolean;
  rnApprovedBy?: string;
  rnApprovedAtWAT?: string;
  rnNote?: string;

  coordinatorOrAdminApproved: boolean;
  approvedByRole?: "COORDINATOR" | "SUPERADMIN" | "HM";
  approvedByName?: string;
  approvedAtWAT?: string;
  coordinatorNote?: string;

  fieldCleared: boolean; // Set true when rnApproved && coordinatorOrAdminApproved && field experience verified

  // Eligibility & Audit Metrics
  courseCompletionPct?: number;
  assessmentScorePct?: number;
  attendancePct?: number;
  fieldHoursVerified?: number;
  verifiedShiftsCount?: number;
  eligibilityStatus?: "IN_PROGRESS" | "ELIGIBLE_FOR_REVIEW" | "APPROVED_FOR_RELEASE" | "ISSUED" | "REVOKED";
  eligibilityReviewedBy?: string;
  eligibilityReviewedAtWAT?: string;

  // Step 3: Super Admin / Authorized Management Final Download Release
  superAdminApproved: boolean;
  superAdminApprovedBy?: string;
  superAdminApprovedAtWAT?: string;
  canDownload: boolean; // Enabled ONLY when fieldCleared && superAdminApproved && status !== REVOKED

  // Revocation History
  revokedBy?: string;
  revokedAtWAT?: string;
  revocationReason?: string;
  revocationHistory?: {
    action: "REVOKED" | "REINSTATED";
    actorName: string;
    reason: string;
    atWAT: string;
  }[];

  status: "PENDING_APPROVALS" | "FIELD_CLEARED" | "ACTIVE" | "EXPIRED" | "REVOKED";
  issuedAtWAT: string;
  certificateHash: string;
}

export interface CertificateRankSpec {
  code: CertificateRank;
  fullName: string;
  shortLabel: string;
  badgeColor: string;
  borderColor: string;
  statusDescription: string;
  attestation: string;
  restriction: string;
  validityYears: number;
}

export const VACS_CERTIFICATE_RANKS: Record<CertificateRank, CertificateRankSpec> = {
  HCA: {
    code: "HCA",
    fullName: "Home Care Assistant",
    shortLabel: "HCA Certificate",
    badgeColor: "bg-blue-900 text-white",
    borderColor: "border-blue-900",
    statusDescription: "VACS supervision only",
    attestation: "This certificate attests that the certificate holder has undergone non-medical training and is cleared for field work within VACS supervision only.",
    restriction: "Valid for use within VACS supervision only. This certificate is not valid outside VACS.",
    validityYears: 2,
  },
  PCA: {
    code: "PCA",
    fullName: "Personal Care Assistant",
    shortLabel: "PCA Certificate",
    badgeColor: "bg-teal-900 text-white",
    borderColor: "border-teal-900",
    statusDescription: "VACS supervision only",
    attestation: "This certificate attests that the certificate holder has undergone non-medical training and is cleared for field work within VACS supervision only.",
    restriction: "Valid for use within VACS supervision only. This certificate is not valid outside VACS.",
    validityYears: 2,
  },
  SCA_I: {
    code: "SCA_I",
    fullName: "Senior Care Assistant I",
    shortLabel: "SCA I Certificate",
    badgeColor: "bg-amber-900 text-white",
    borderColor: "border-amber-700",
    statusDescription: "VACS certification for non-medical caregiving outside VACS",
    attestation: "This certificate attests that the holder has completed advanced non-medical training and is certified for professional non-medical caregiving practice outside VACS.",
    restriction: "Certified for professional non-medical caregiving practice outside VACS under institutional standards.",
    validityYears: 3,
  },
  SCA_II: {
    code: "SCA_II",
    fullName: "Senior Care Assistant II",
    shortLabel: "SCA II Award",
    badgeColor: "bg-purple-900 text-white",
    borderColor: "border-purple-800",
    statusDescription: "State Coordinator appointment, certification and award",
    attestation: "This award attests that the holder has attained Senior Care Assistant II rank, conferred by State Coordinator appointment and executive distinction.",
    restriction: "State Coordinator certified award with senior professional privileges.",
    validityYears: 5,
  },
};

const STORAGE_KEY = "vacs_master_certificates_v2";

const INITIAL_CERTIFICATES: CaregiverCertificateRecord[] = [
  {
    id: "VACS-CERT-2026-HCA-1001",
    staffId: "STF-HCA-01",
    staffName: "Grace Nnaji",
    rank: "HCA",
    rankFullName: "Home Care Assistant",
    designation: "Home Care Assistant - Field Operations Clearance",
    certificationStatus: "VACS supervision only",
    attestationText: VACS_CERTIFICATE_RANKS.HCA.attestation,
    restrictionText: VACS_CERTIFICATE_RANKS.HCA.restriction,
    issueDate: "2026-01-15",
    expiryDate: "2028-01-15",
    issuingBranch: "Owerri Branch HQ, Imo State",
    
    academyCompleted: true,
    academyCompletedAtWAT: "2026-01-14 02:30 PM WAT",

    rnApproved: true,
    rnApprovedBy: "RN Chinyere Okoro, B.NSc",
    rnApprovedAtWAT: "2026-01-14 04:15 PM WAT",
    rnNote: "Passed Academy safety simulation and daily wellness log protocols.",

    coordinatorOrAdminApproved: true,
    approvedByRole: "COORDINATOR",
    approvedByName: "Branch Coordinator Owerri",
    approvedAtWAT: "2026-01-15 09:00 AM WAT",
    coordinatorNote: "KYC and guarantor verification complete.",

    fieldCleared: true,

    superAdminApproved: true,
    superAdminApprovedBy: "Princewill Iwuoha (Super Admin)",
    superAdminApprovedAtWAT: "2026-01-15 10:00 AM WAT",
    canDownload: true,

    status: "ACTIVE",
    issuedAtWAT: "2026-01-15 10:30 AM WAT",
    certificateHash: "SHA256-VACS-HCA-1001-OKORO",
  },
  {
    id: "VACS-CERT-2026-PCA-1002",
    staffId: "STF-PCA-02",
    staffName: "Chinonso Okafor",
    rank: "PCA",
    rankFullName: "Personal Care Assistant",
    designation: "Personal Care Assistant - Field Operations Clearance",
    certificationStatus: "VACS supervision only",
    attestationText: VACS_CERTIFICATE_RANKS.PCA.attestation,
    restrictionText: VACS_CERTIFICATE_RANKS.PCA.restriction,
    issueDate: "2026-02-01",
    expiryDate: "2028-02-01",
    issuingBranch: "Owerri Branch HQ, Imo State",

    academyCompleted: true,
    academyCompletedAtWAT: "2026-01-31 11:00 AM WAT",

    rnApproved: true,
    rnApprovedBy: "RN Chinyere Okoro, B.NSc",
    rnApprovedAtWAT: "2026-01-31 01:20 PM WAT",

    coordinatorOrAdminApproved: false,
    fieldCleared: false,

    superAdminApproved: false,
    canDownload: false,

    status: "PENDING_APPROVALS",
    issuedAtWAT: "2026-02-01 11:45 AM WAT",
    certificateHash: "SHA256-VACS-PCA-1002-OKORO",
  },
  {
    id: "VACS-CERT-2026-SCA1-1003",
    staffId: "STF-SCA1-03",
    staffName: "Uchechi Amadi",
    rank: "SCA_I",
    rankFullName: "Senior Care Assistant I",
    designation: "Senior Care Assistant I - Professional Practice",
    certificationStatus: "VACS certification for non-medical caregiving outside VACS",
    attestationText: VACS_CERTIFICATE_RANKS.SCA_I.attestation,
    restrictionText: VACS_CERTIFICATE_RANKS.SCA_I.restriction,
    issueDate: "2025-11-10",
    expiryDate: "2028-11-10",
    issuingBranch: "Owerri Branch HQ, Imo State",

    academyCompleted: true,
    academyCompletedAtWAT: "2025-11-09 10:00 AM WAT",

    rnApproved: true,
    rnApprovedBy: "RN Chinyere Okoro, B.NSc",
    rnApprovedAtWAT: "2025-11-09 02:00 PM WAT",

    coordinatorOrAdminApproved: true,
    approvedByRole: "SUPERADMIN",
    approvedByName: "Princewill Iwuoha (Super Admin)",
    approvedAtWAT: "2025-11-10 08:30 AM WAT",

    fieldCleared: true,

    superAdminApproved: true,
    superAdminApprovedBy: "Princewill Iwuoha (Super Admin)",
    superAdminApprovedAtWAT: "2025-11-10 09:00 AM WAT",
    canDownload: true,

    status: "ACTIVE",
    issuedAtWAT: "2025-11-10 09:00 AM WAT",
    certificateHash: "SHA256-VACS-SCA1-1003-AMADI",
  },
];

export function getStoredCertificates(): CaregiverCertificateRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_CERTIFICATES));
      return INITIAL_CERTIFICATES;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_CERTIFICATES;
  } catch {
    return INITIAL_CERTIFICATES;
  }
}

export function saveStoredCertificates(certs: CaregiverCertificateRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(certs));
  } catch (err) {
    console.error("Failed to save VACS certificates:", err);
  }
}

export function issueNewCertificate(params: {
  staffId: string;
  staffName: string;
  rank: CertificateRank;
  issuingBranch?: string;
  academyCompleted?: boolean;
}): CaregiverCertificateRecord {
  const rankSpec = VACS_CERTIFICATE_RANKS[params.rank];
  const allCerts = getStoredCertificates();
  const year = new Date().getFullYear();
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  const certId = `VACS-CERT-${year}-${params.rank}-${randomSuffix}`;
  const now = new Date();
  const issueDate = now.toISOString().split("T")[0];
  const expiryDateObj = new Date(now);
  expiryDateObj.setFullYear(expiryDateObj.getFullYear() + rankSpec.validityYears);
  const expiryDate = expiryDateObj.toISOString().split("T")[0];

  const academyDone = params.academyCompleted ?? true;

  const newCert: CaregiverCertificateRecord = {
    id: certId,
    staffId: params.staffId || "STF-NEW-01",
    staffName: params.staffName || "Caregiver Staff",
    rank: params.rank,
    rankFullName: rankSpec.fullName,
    designation: `${rankSpec.fullName} - Field Operations Clearance`,
    certificationStatus: rankSpec.statusDescription,
    attestationText: rankSpec.attestation,
    restrictionText: rankSpec.restriction,
    issueDate,
    expiryDate,
    issuingBranch: params.issuingBranch || "Owerri Branch HQ, Imo State",

    academyCompleted: academyDone,
    academyCompletedAtWAT: academyDone ? `${issueDate} 11:00 AM WAT` : undefined,

    rnApproved: false,
    coordinatorOrAdminApproved: false,
    fieldCleared: false,
    superAdminApproved: false,
    canDownload: false,

    status: "PENDING_APPROVALS",
    issuedAtWAT: `${issueDate} 12:00 PM WAT`,
    certificateHash: `SHA256-${certId}-${params.staffName.replace(/\s+/g, "").toUpperCase()}`,
  };

  const updated = [newCert, ...allCerts];
  saveStoredCertificates(updated);
  return newCert;
}

export function signRnApproval(certId: string, rnName: string, note?: string): CaregiverCertificateRecord[] {
  const all = getStoredCertificates();
  const updated = all.map((c) => {
    if (c.id === certId) {
      const rnApp = true;
      const coordApp = c.coordinatorOrAdminApproved;
      const cleared = rnApp && coordApp;
      return {
        ...c,
        rnApproved: rnApp,
        rnApprovedBy: rnName || "RN Supervisor",
        rnApprovedAtWAT: "Today 02:15 PM WAT",
        rnNote: note || "RN quality & safety clearance granted.",
        fieldCleared: cleared,
        status: cleared ? ("FIELD_CLEARED" as const) : c.status,
      };
    }
    return c;
  });
  saveStoredCertificates(updated);
  return updated;
}

export function signCoordinatorOrAdminApproval(
  certId: string,
  role: "COORDINATOR" | "SUPERADMIN",
  approverName: string,
  note?: string
): CaregiverCertificateRecord[] {
  const all = getStoredCertificates();
  const updated = all.map((c) => {
    if (c.id === certId) {
      const coordApp = true;
      const rnApp = c.rnApproved;
      const cleared = rnApp && coordApp;
      return {
        ...c,
        coordinatorOrAdminApproved: coordApp,
        approvedByRole: role,
        approvedByName: approverName || (role === "SUPERADMIN" ? "Super Admin" : "Branch Coordinator"),
        approvedAtWAT: "Today 03:00 PM WAT",
        coordinatorNote: note || "Branch and administrative verification complete.",
        fieldCleared: cleared,
        status: cleared ? ("FIELD_CLEARED" as const) : c.status,
      };
    }
    return c;
  });
  saveStoredCertificates(updated);
  return updated;
}

export function grantSuperAdminDownloadApproval(certId: string, adminName: string): CaregiverCertificateRecord[] {
  const all = getStoredCertificates();
  const updated = all.map((c) => {
    if (c.id === certId) {
      return {
        ...c,
        superAdminApproved: true,
        superAdminApprovedBy: adminName || "Super Admin",
        superAdminApprovedAtWAT: "Today 03:30 PM WAT",
        canDownload: true,
        status: "ACTIVE" as const,
      };
    }
    return c;
  });
  saveStoredCertificates(updated);
  return updated;
}

export function verifyCertificateReference(certIdOrHash: string): CaregiverCertificateRecord | null {
  const query = String(certIdOrHash || "").trim().toUpperCase();
  if (!query) return null;
  const all = getStoredCertificates();
  return (
    all.find(
      (c) =>
        c.id.toUpperCase() === query ||
        c.certificateHash.toUpperCase() === query ||
        c.staffId.toUpperCase() === query
    ) || null
  );
}

export function revokeCertificate(
  certId: string,
  actorName = "Authorized Administrator",
  reason = "Certificate revoked pending compliance review"
): CaregiverCertificateRecord[] {
  const all = getStoredCertificates();
  const atWAT = new Date().toLocaleString("en-NG", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }) + " WAT";
  const updated = all.map((c) => {
    if (c.id !== certId) return c;
    const prevHistory = Array.isArray(c.revocationHistory) ? c.revocationHistory : [];
    return {
      ...c,
      status: "REVOKED" as const,
      eligibilityStatus: "REVOKED" as const,
      canDownload: false,
      superAdminApproved: false,
      revokedBy: actorName,
      revokedAtWAT: atWAT,
      revocationReason: reason,
      revocationHistory: [
        {
          action: "REVOKED" as const,
          actorName,
          reason,
          atWAT,
        },
        ...prevHistory,
      ],
    };
  });
  saveStoredCertificates(updated);
  return updated;
}

export function mapMintedAcademyCertToRecord(minted: {
  certId: string;
  tierCode: "PCA" | "HCA" | "SCA_I" | "SCA_II";
  title?: string;
  learnerName: string;
  userId: string;
  userType?: "STAFF" | "PUBLIC";
  scorePct: number;
  issuedAtIso: string;
  issuedAtWat: string;
  courseCompletionPct?: number;
  attendancePct?: number;
  fieldHoursVerified?: number;
  verifiedShiftsCount?: number;
  rnApproved?: boolean;
  rnApprovedBy?: string;
  rnApprovedAtWAT?: string;
  coordinatorOrAdminApproved?: boolean;
  approvedByName?: string;
  approvedAtWAT?: string;
  fieldCleared?: boolean;
  superAdminApproved?: boolean;
  superAdminApprovedBy?: string;
  superAdminApprovedAtIso?: string;
  revoked?: boolean;
  revocationReason?: string;
  revokedBy?: string;
  revokedAtWAT?: string;
}): CaregiverCertificateRecord {
  const rank = VACS_CERTIFICATE_RANKS[minted.tierCode] ? minted.tierCode : "PCA";
  const spec = VACS_CERTIFICATE_RANKS[rank];
  const issueDate = (minted.issuedAtIso || new Date().toISOString()).split("T")[0];
  const expiryObj = new Date(minted.issuedAtIso || Date.now());
  expiryObj.setFullYear(expiryObj.getFullYear() + spec.validityYears);
  const expiryDate = expiryObj.toISOString().split("T")[0];

  const isRevoked = Boolean(minted.revoked);
  const rnApp = Boolean(minted.rnApproved);
  const mgmtApp = Boolean(minted.coordinatorOrAdminApproved);
  const fieldCleared = Boolean(minted.fieldCleared && rnApp && mgmtApp);
  const isSuperAdminApproved = Boolean(minted.superAdminApproved);
  const canDownload = !isRevoked && fieldCleared && isSuperAdminApproved;

  return {
    id: minted.certId,
    staffId: minted.userId,
    staffName: minted.learnerName || "VACS Graduate",
    rank,
    rankFullName: spec.fullName,
    designation:
      rank === "SCA_II"
        ? "Senior Care Assistant II — State Coordinator Appointment & Distinction"
        : `${spec.fullName} — VACS Academy Track (${minted.scorePct}%)`,
    certificationStatus: spec.statusDescription,
    attestationText: spec.attestation,
    restrictionText: spec.restriction,
    issueDate,
    expiryDate,
    issuingBranch: "VACS Academy Registry · Owerri HQ",
    academyCompleted: true,
    academyCompletedAtWAT: minted.issuedAtWat,
    courseCompletionPct: Number(minted.courseCompletionPct ?? 100),
    assessmentScorePct: Number(minted.scorePct ?? 0),
    attendancePct: Number(minted.attendancePct ?? 0),
    fieldHoursVerified: Number(minted.fieldHoursVerified ?? 0),
    verifiedShiftsCount: Number(minted.verifiedShiftsCount ?? 0),
    eligibilityStatus: isRevoked
      ? "REVOKED"
      : canDownload
      ? "ISSUED"
      : fieldCleared
      ? "APPROVED_FOR_RELEASE"
      : "ELIGIBLE_FOR_REVIEW",
    rnApproved: rnApp,
    rnApprovedBy: rnApp ? minted.rnApprovedBy || "Supervising Registered Nurse" : undefined,
    rnApprovedAtWAT: rnApp ? minted.rnApprovedAtWAT || minted.issuedAtWat : undefined,
    coordinatorOrAdminApproved: mgmtApp,
    approvedByRole: "SUPERADMIN",
    approvedByName: mgmtApp ? minted.approvedByName || "Authorised VACS Management Representative" : undefined,
    approvedAtWAT: mgmtApp ? minted.approvedAtWAT || minted.issuedAtWat : undefined,
    fieldCleared,
    superAdminApproved: isSuperAdminApproved,
    superAdminApprovedBy: isSuperAdminApproved
      ? minted.superAdminApprovedBy || "Visiting Angels Super Admin"
      : undefined,
    superAdminApprovedAtWAT: isSuperAdminApproved
      ? minted.superAdminApprovedAtIso || minted.issuedAtWat
      : undefined,
    canDownload,
    revokedBy: minted.revokedBy,
    revokedAtWAT: minted.revokedAtWAT,
    revocationReason: minted.revocationReason,
    status: isRevoked
      ? "REVOKED"
      : canDownload
      ? "ACTIVE"
      : fieldCleared
      ? "FIELD_CLEARED"
      : "PENDING_APPROVALS",
    issuedAtWAT: minted.issuedAtWat,
    certificateHash: `SHA256-${minted.certId}`,
  };
}

