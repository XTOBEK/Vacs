// VACS Master Certificate Engine
// Visiting Angels Caregivers Solutions (visitingangels.com.ng)
// Strictly adhering to VACS Master Certificate Specification

export type CertificateRank = "HCA" | "PCA" | "SCA_I" | "SCA_II";

export interface VacsCertificateRecord {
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
  supervisingRnName: string;
  managementRepName: string;
  status: "ACTIVE" | "EXPIRED" | "REVOKED";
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

const STORAGE_KEY = "vacs_master_certificates_v1";

const INITIAL_CERTIFICATES: VacsCertificateRecord[] = [
  {
    id: "VACS-CERT-2026-HCA-1001",
    staffId: "STF-HCA-01",
    staffName: "Grace Nnaji",
    rank: "HCA",
    rankFullName: "Home Care Assistant",
    designation: "Home Care Assistant",
    certificationStatus: "VACS supervision only",
    attestationText: VACS_CERTIFICATE_RANKS.HCA.attestation,
    restrictionText: VACS_CERTIFICATE_RANKS.HCA.restriction,
    issueDate: "2026-01-15",
    expiryDate: "2028-01-15",
    issuingBranch: "Owerri Branch HQ, Imo State",
    supervisingRnName: "RN Chinyere Okoro, B.NSc",
    managementRepName: "Dr. Emeka VACS Director",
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
    designation: "Personal Care Assistant",
    certificationStatus: "VACS supervision only",
    attestationText: VACS_CERTIFICATE_RANKS.PCA.attestation,
    restrictionText: VACS_CERTIFICATE_RANKS.PCA.restriction,
    issueDate: "2026-02-01",
    expiryDate: "2028-02-01",
    issuingBranch: "Owerri Branch HQ, Imo State",
    supervisingRnName: "RN Chinyere Okoro, B.NSc",
    managementRepName: "Dr. Emeka VACS Director",
    status: "ACTIVE",
    issuedAtWAT: "2026-02-01 11:45 AM WAT",
    certificateHash: "SHA256-VACS-PCA-1002-OKORO",
  },
  {
    id: "VACS-CERT-2026-SCA1-1003",
    staffId: "STF-SCA1-03",
    staffName: "Uchechi Amadi",
    rank: "SCA_I",
    rankFullName: "Senior Care Assistant I",
    designation: "Senior Care Assistant I",
    certificationStatus: "VACS certification for non-medical caregiving outside VACS",
    attestationText: VACS_CERTIFICATE_RANKS.SCA_I.attestation,
    restrictionText: VACS_CERTIFICATE_RANKS.SCA_I.restriction,
    issueDate: "2025-11-10",
    expiryDate: "2028-11-10",
    issuingBranch: "Owerri Branch HQ, Imo State",
    supervisingRnName: "RN Chinyere Okoro, B.NSc",
    managementRepName: "State Coordinator VACS",
    status: "ACTIVE",
    issuedAtWAT: "2025-11-10 09:00 AM WAT",
    certificateHash: "SHA256-VACS-SCA1-1003-AMADI",
  },
  {
    id: "VACS-CERT-2026-SCA2-1004",
    staffId: "STF-SCA2-04",
    staffName: "Nkechi Opara",
    rank: "SCA_II",
    rankFullName: "Senior Care Assistant II",
    designation: "Senior Care Assistant II",
    certificationStatus: "State Coordinator appointment, certification and award",
    attestationText: VACS_CERTIFICATE_RANKS.SCA_II.attestation,
    restrictionText: VACS_CERTIFICATE_RANKS.SCA_II.restriction,
    issueDate: "2025-06-01",
    expiryDate: "2030-06-01",
    issuingBranch: "Owerri Branch HQ, Imo State",
    supervisingRnName: "RN Chinyere Okoro, B.NSc",
    managementRepName: "State Coordinator VACS",
    status: "ACTIVE",
    issuedAtWAT: "2025-06-01 02:00 PM WAT",
    certificateHash: "SHA256-VACS-SCA2-1004-OPARA",
  },
];

export function getStoredCertificates(): VacsCertificateRecord[] {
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

export function saveStoredCertificates(certs: VacsCertificateRecord[]): void {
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
  supervisingRnName?: string;
  managementRepName?: string;
}): VacsCertificateRecord {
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

  const newCert: VacsCertificateRecord = {
    id: certId,
    staffId: params.staffId || "STF-NEW-01",
    staffName: params.staffName || "Caregiver Staff",
    rank: params.rank,
    rankFullName: rankSpec.fullName,
    designation: rankSpec.fullName,
    certificationStatus: rankSpec.statusDescription,
    attestationText: rankSpec.attestation,
    restrictionText: rankSpec.restriction,
    issueDate,
    expiryDate,
    issuingBranch: params.issuingBranch || "Owerri Branch HQ, Imo State",
    supervisingRnName: params.supervisingRnName || "RN Chinyere Okoro, B.NSc",
    managementRepName: params.managementRepName || "State Coordinator VACS",
    status: "ACTIVE",
    issuedAtWAT: `${issueDate} 12:00 PM WAT`,
    certificateHash: `SHA256-${certId}-${params.staffName.replace(/\s+/g, "").toUpperCase()}`,
  };

  const updated = [newCert, ...allCerts];
  saveStoredCertificates(updated);
  return newCert;
}

export function verifyCertificateReference(certIdOrHash: string): VacsCertificateRecord | null {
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

export function revokeCertificate(certId: string): VacsCertificateRecord[] {
  const all = getStoredCertificates();
  const updated = all.map((c) => (c.id === certId ? { ...c, status: "REVOKED" as const } : c));
  saveStoredCertificates(updated);
  return updated;
}
