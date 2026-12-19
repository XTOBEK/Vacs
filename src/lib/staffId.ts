// VACS Unique Staff ID Generation & Validation Engine
// Visiting Angels Caregivers Solutions (visitingangels.com.ng)

export type StaffRoleCode = "CAREGIVER" | "RN" | "COORDINATOR" | "HR" | "SUPERADMIN" | "STUDENT";

export function getStaffRolePrefix(role: string, isSuper?: boolean): string {
  const upper = String(role || "").trim().toUpperCase();
  if (isSuper || upper === "SUPERADMIN" || upper === "ADMIN_SUPER") return "ADM";
  if (upper === "ADMIN" || upper === "COORDINATOR") return "CRD";
  if (upper === "RN" || upper === "NURSE") return "RN";
  if (upper === "HR" || upper === "COMPLIANCE") return "HR";
  if (upper === "CAREGIVER" || upper === "STAFF") return "CG";
  return "STF";
}

export function generateDeterministicStaffId(uid: string, role: string, isSuper?: boolean): string {
  const prefix = getStaffRolePrefix(role, isSuper);
  const cleanUid = String(uid || "vacs").replace(/[^a-zA-Z0-9]/g, "");
  let hash = 0;
  for (let i = 0; i < cleanUid.length; i++) {
    hash = (hash * 31 + cleanUid.charCodeAt(i)) % 9000;
  }
  const fourDigits = String(1000 + Math.abs(hash));
  return `VACS-${prefix}-${fourDigits}`;
}

export function isValidVacsStaffId(staffId?: string | null): boolean {
  if (!staffId) return false;
  return /^VACS-(CG|RN|CRD|HR|ADM|STF)-\d{4}$/.test(String(staffId).trim().toUpperCase());
}

export function getApprovedDisplayPhotoUrl(staffUser: any, globalSettings?: any): string | null {
  const photoUrl = staffUser?.profilePhotoUrl || staffUser?.passportPhotoUrl || null;
  if (!photoUrl) return null;
  const requireApproval = globalSettings?.requirePhotoApproval === true;
  const status = String(staffUser?.photoApprovalStatus || "APPROVED").toUpperCase();
  if (requireApproval && status !== "APPROVED") {
    return null; // fallback to monogram if awaiting verification
  }
  return photoUrl;
}
