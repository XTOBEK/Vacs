export type NotificationPortalRole =
  | "SUPERADMIN"
  | "HM"
  | "HR"
  | "RN"
  | "COORDINATOR"
  | "CAREGIVER"
  | "ACADEMY_STUDENT"
  | "CLIENT";

const SUPER_EMAIL = "princewill.iwuoha@gmail.com";

export function normalizeNotificationRole(
  rawRole?: string,
  email?: string,
  isSuperFlag?: boolean
): NotificationPortalRole {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (isSuperFlag === true || cleanEmail === SUPER_EMAIL) return "SUPERADMIN";

  const role = String(rawRole || "").trim().toUpperCase();
  if (role === "SUPERADMIN") return "SUPERADMIN";
  if (role === "HM" || role === "HEAD_MASTER" || role === "HEADMASTER") return "HM";
  if (role === "HR") return "HR";
  if (role === "RN" || role === "RM") return "RN";
  if (role === "ADMIN" || role === "COORDINATOR" || role === "STATE_COORDINATOR") {
    return "COORDINATOR";
  }
  if (role === "ACADEMY_STUDENT" || role === "STUDENT") return "ACADEMY_STUDENT";
  if (role === "CLIENT" || role === "FAMILY_CARE_MANAGER" || role === "CARE_RECIPIENT") {
    return "CLIENT";
  }
  return "CAREGIVER";
}

const PORTAL_PREFIXES_BY_ROLE: Record<NotificationPortalRole, string[]> = {
  SUPERADMIN: ["/admin/", "/portal/", "/dashboard/"],
  HM: ["/admin/hm"],
  HR: ["/admin/hr"],
  RN: ["/admin/rm", "/admin/rn"],
  COORDINATOR: ["/admin/coordinator"],
  CAREGIVER: ["/portal/caregiver", "/dashboard/academy"],
  ACADEMY_STUDENT: ["/portal/student", "/academy"],
  CLIENT: ["/portal/client"],
};

const HM_BLOCKED_TYPES = new Set([
  "APPLICATION_SUBMITTED",
  "CAREER_APPLICATION_SUBMITTED",
  "CLIENT_ENROLLED",
  "CLIENT_ENROLLMENT",
  "PAYMENT_SUBMITTED",
  "INVOICE_PAYMENT",
  "PAYROLL_READY",
  "PAYROLL_LOCKED",
  "PAYROLL_DISPUTE",
  "SHIFT_ASSIGNED",
  "SHIFT_SCHEDULED",
  "PULSE_CLAUSE",
  "SERVICE_ISSUE",
  "CAM_CHECKIN_VERIFIED",
  "CAM_CHECKIN_ALERT",
  "ASSIGNMENT",
  "REFERRAL_FRAUD_LOCK_ALERT",
  "REFERRAL_PAYOUT",
]);

const COORDINATOR_BLOCKED_TYPES = new Set([
  "ACADEMY_PUBLIC_SIGNUP",
  "ACADEMY_ADMISSION",
  "STUDENT_REPRIMAND",
  "CERTIFICATE_READY_FOR_HM",
  "REFERRAL_FRAUD_LOCK_ALERT",
]);

function matchesRoleToken(token: string, role: NotificationPortalRole): boolean {
  const norm = String(token || "").trim().toUpperCase();
  if (!norm) return false;
  if (norm === "ALL_STAFF") {
    return ["SUPERADMIN", "HM", "HR", "RN", "COORDINATOR", "CAREGIVER"].includes(role);
  }
  if (norm === "ACADEMY" || norm === "SCHOOL") {
    return role === "HM" || role === "ACADEMY_STUDENT" || role === "SUPERADMIN";
  }
  if (norm === "CARE_OPS") {
    return ["SUPERADMIN", "COORDINATOR", "RN", "HR"].includes(role);
  }
  const mapped = normalizeNotificationRole(norm);
  return mapped === role;
}

export function isNotificationVisibleToRole(
  notif: any,
  user: any,
  isSuperFlag?: boolean
): boolean {
  if (!notif) return false;
  const role = normalizeNotificationRole(user?.role, user?.email, isSuperFlag ?? user?.isSuper);
  if (role === "SUPERADMIN") return true;

  // Always show items addressed directly to this signed-in user
  const myUid = String(user?.uid || "").trim();
  if (myUid && notif.userId && String(notif.userId) === myUid) {
    return true;
  }

  // Respect explicit allowedRoles array if present
  if (Array.isArray(notif.allowedRoles) && notif.allowedRoles.length > 0) {
    return notif.allowedRoles.some((r: string) => matchesRoleToken(r, role));
  }

  // Respect explicit targetRole if present
  if (notif.targetRole) {
    return matchesRoleToken(String(notif.targetRole), role);
  }

  // Fallback filtering for legacy untagged notifications
  const typeUpper = String(notif.type || "").trim().toUpperCase();
  const titleLower = String(notif.title || "").toLowerCase();

  if (role === "HM") {
    if (HM_BLOCKED_TYPES.has(typeUpper)) return false;
    if (
      titleLower.includes("staff application") ||
      titleLower.includes("caregiver application") ||
      titleLower.includes("client care") ||
      titleLower.includes("wallet payment") ||
      titleLower.includes("payroll") ||
      titleLower.includes("hospital stay") ||
      titleLower.includes("service issue")
    ) {
      return false;
    }
  }

  if (role === "COORDINATOR") {
    if (COORDINATOR_BLOCKED_TYPES.has(typeUpper)) return false;
  }

  if (role === "HR") {
    if (typeUpper === "ACADEMY_PUBLIC_SIGNUP" || typeUpper === "STUDENT_REPRIMAND") {
      return false;
    }
  }

  return true;
}

export function getStaffApplicationRouteForRole(
  role: NotificationPortalRole,
  appId?: string
): string | null {
  const safeId = appId ? encodeURIComponent(String(appId)) : "";
  switch (role) {
    case "SUPERADMIN":
      return safeId
        ? `/admin/superadmin/enrollments?queue=careers&appId=${safeId}`
        : "/admin/superadmin/enrollments?queue=careers";
    case "HR":
      return safeId ? `/admin/hr/applicants?appId=${safeId}` : "/admin/hr/applicants";
    case "RN":
      return safeId
        ? `/admin/rm/enrollments?queue=careers&appId=${safeId}`
        : "/admin/rm/enrollments?queue=careers";
    case "COORDINATOR":
      return safeId
        ? `/admin/coordinator/applicants?appId=${safeId}`
        : "/admin/coordinator/applicants";
    default:
      // HM, Caregiver, Student, Client do not have access to staff application queues
      return null;
  }
}

export function resolveSafeNotificationLink(
  notif: any,
  user: any,
  isSuperFlag?: boolean
): string | null {
  if (!notif) return null;
  const role = normalizeNotificationRole(user?.role, user?.email, isSuperFlag ?? user?.isSuper);
  const prefixes = PORTAL_PREFIXES_BY_ROLE[role] || [];

  const isAllowedPath = (candidate?: string | null): string | null => {
    const clean = String(candidate || "").trim();
    if (!clean || !clean.startsWith("/")) return null;
    if (role === "SUPERADMIN") return clean;
    return prefixes.some((prefix) => clean.startsWith(prefix)) ? clean : null;
  };

  // Explicit per-role target URL map takes priority
  if (notif.targetUrls && typeof notif.targetUrls === "object") {
    const mapped =
      notif.targetUrls[role] ||
      (role === "COORDINATOR" ? notif.targetUrls.ADMIN : undefined) ||
      (role === "RN" ? notif.targetUrls.RM : undefined);
    const validMapped = isAllowedPath(mapped);
    if (validMapped) return validMapped;
  }

  // Known notification types map cleanly to the user's own portal route
  const typeUpper = String(notif.type || "").trim().toUpperCase();
  if (typeUpper === "APPLICATION_SUBMITTED" || typeUpper === "CAREER_APPLICATION_SUBMITTED") {
    return getStaffApplicationRouteForRole(role, notif.appId || notif.referenceId);
  }

  // Validate generic targetUrl/link against current role's portal prefix
  return isAllowedPath(notif.targetUrl || notif.link || notif.actionUrl);
}
