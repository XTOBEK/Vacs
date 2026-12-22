/**
 * Unified E-Academy Existing Staff & User Detection Helper
 * Matches by Unique Staff ID (VACS-EMP-YYYY-XXXXXX or legacy ID), email, or Firebase UID
 * so existing VACS staff never get duplicate PUBLIC profiles and always keep free internal-staff status.
 */

export interface DetectedAcademyUser {
  found: boolean;
  isExistingStaff: boolean;
  userType: "STAFF" | "PUBLIC";
  feeWaived: boolean;
  uid?: string;
  staffId?: string | null;
  studentId?: string | null;
  email?: string;
  fullName?: string;
  role?: string;
  rank?: string;
  branchId?: string;
  source?: "USERS" | "IDENTITY_CARD" | "APPLICATION" | "CERTIFICATION";
  message?: string;
}

export async function detectExistingAcademyUser(params: {
  email?: string;
  staffId?: string;
  uid?: string;
}): Promise<DetectedAcademyUser> {
  const cleanEmail = String(params.email || "").trim().toLowerCase();
  const cleanStaffId = String(params.staffId || "").trim().toUpperCase();
  const cleanUid = String(params.uid || "").trim();

  if (!cleanEmail && !cleanStaffId && !cleanUid) {
    return {
      found: false,
      isExistingStaff: false,
      userType: "PUBLIC",
      feeWaived: false,
    };
  }

  try {
    const res = await fetch("/api/academy/detect-user", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: cleanEmail || undefined,
        staffId: cleanStaffId || undefined,
        uid: cleanUid || undefined,
      }),
    });
    if (!res.ok) {
      return {
        found: false,
        isExistingStaff: false,
        userType: "PUBLIC",
        feeWaived: false,
      };
    }
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (!contentType.includes("application/json")) {
      return {
        found: false,
        isExistingStaff: false,
        userType: "PUBLIC",
        feeWaived: false,
      };
    }
    const data = await res.json();
    return {
      found: Boolean(data?.found),
      isExistingStaff: Boolean(data?.isExistingStaff),
      userType: data?.isExistingStaff ? "STAFF" : "PUBLIC",
      feeWaived: Boolean(data?.feeWaived),
      uid: data?.uid,
      staffId: data?.staffId || null,
      studentId: data?.studentId || null,
      email: data?.email,
      fullName: data?.fullName,
      role: data?.role,
      rank: data?.rank,
      branchId: data?.branchId,
      source: data?.source,
      message: data?.message,
    };
  } catch {
    return {
      found: false,
      isExistingStaff: false,
      userType: "PUBLIC",
      feeWaived: false,
    };
  }
}

export function isStaffRoleValue(role?: string | null, isSuper?: boolean): boolean {
  if (isSuper) return true;
  const r = String(role || "").toUpperCase().trim();
  return [
    "ADMIN",
    "SUPERADMIN",
    "COORDINATOR",
    "HR",
    "RN",
    "HM",
    "HEAD_MASTER",
    "CAREGIVER",
    "INSTRUCTOR",
    "ACADEMY_INSTRUCTOR",
  ].includes(r);
}
