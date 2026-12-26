/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const SUPER_ADMIN_ROOT_EMAIL = "princewill.iwuoha@gmail.com";
const SUPER_VIEW_AS_STORAGE_KEY = "vacs_super_view_as_user";
const SUPER_VIEW_AS_EVENT = "vacs-view-as-changed";

export function isRootSuperAdminUser(user: any): boolean {
  if (!user) return false;
  const email = String(user?.email || "").toLowerCase().trim();
  return email === SUPER_ADMIN_ROOT_EMAIL || user?.isSuper === true;
}

export function normalizePortalRole(role?: string): string {
  const r = String(role || "").toUpperCase().trim();
  if (r === "HEAD_MASTER" || r === "HEADMASTER") return "HM";
  if (r === "COORDINATOR" || r === "STATE_COORDINATOR") return "ADMIN";
  if (r === "FAMILY_CARE_MANAGER" || r === "CARE_RECIPIENT" || r === "PATIENT") return "CLIENT";
  return r || "CAREGIVER";
}

export function getDashboardPathForRole(
  role?: string,
  isSuper?: boolean,
  email?: string
): string {
  const normEmail = String(email || "").toLowerCase().trim();
  if (isSuper || normEmail === SUPER_ADMIN_ROOT_EMAIL) return "/admin/superadmin";
  const r = normalizePortalRole(role);
  if (r === "HM") return "/admin/hm";
  if (r === "ADMIN") return "/admin/coordinator";
  if (r === "HR") return "/admin/hr";
  if (r === "RN") return "/admin/rm";
  if (r === "CLIENT") return "/portal/client";
  if (r === "ACADEMY_STUDENT") return "/portal/student";
  return "/portal/caregiver";
}

export function getRoleLabelForViewAs(role?: string): string {
  const r = normalizePortalRole(role);
  if (r === "HM") return "Academy Head Master (HM)";
  if (r === "ADMIN") return "Branch Coordinator";
  if (r === "HR") return "HR & Payroll Manager";
  if (r === "RN") return "RN Supervisor";
  if (r === "CLIENT") return "Client / Family";
  if (r === "ACADEMY_STUDENT") return "E-Academy Student";
  if (r === "CAREGIVER") return "Caregiver";
  return r || "Member";
}

export function buildViewAsProfile(target: any, fallbackRole?: string): any {
  const rawRole = normalizePortalRole(target?.role || fallbackRole || "CAREGIVER");
  const uid = String(target?.uid || target?.id || `viewas-${rawRole.toLowerCase()}`).trim();
  const email = String(target?.email || `${rawRole.toLowerCase()}@vacs.test`).toLowerCase().trim();
  const fullName =
    target?.fullName ||
    target?.full_name ||
    target?.displayName ||
    getRoleLabelForViewAs(rawRole);

  return {
    ...target,
    uid,
    id: uid,
    email,
    fullName,
    displayName: fullName,
    role: rawRole,
    status: target?.status || "active",
    branchId: target?.branchId || "owerri",
    isSuper: false,
    isViewAs: true,
    mustChangePassword: false,
    twoFactorEnabled: false,
  };
}

export function buildSyntheticRoleViewAsProfile(roleKey: string, label?: string): any {
  const rawRole = normalizePortalRole(roleKey);
  const roleDefaults: Record<string, { fullName: string; email: string; rank: string; branchId: string }> = {
    HM: {
      fullName: label || "Head Master Oversight",
      email: "hm@vacs.test",
      rank: "Academy Head Master (HM)",
      branchId: "global",
    },
    HR: {
      fullName: label || "HR & Payroll Oversight",
      email: "hr@vacs.test",
      rank: "HR & Payroll Manager",
      branchId: "global",
    },
    ADMIN: {
      fullName: label || "Branch Coordinator Oversight",
      email: "coordinator@vacs.test",
      rank: "Branch Coordinator",
      branchId: "owerri",
    },
    RN: {
      fullName: label || "RN Supervisor Oversight",
      email: "rn@vacs.test",
      rank: "Registered Nurse Supervisor",
      branchId: "owerri",
    },
    CAREGIVER: {
      fullName: label || "Caregiver Oversight",
      email: "caregiver@vacs.test",
      rank: "Personal Care Assistant (PCA)",
      branchId: "owerri",
    },
    CLIENT: {
      fullName: label || "Client / Family Oversight",
      email: "client@vacs.test",
      rank: "Client / Family Sponsor",
      branchId: "owerri",
    },
    ACADEMY_STUDENT: {
      fullName: label || "Academy Student Oversight",
      email: "student@vacs.test",
      rank: "E-Academy Trainee",
      branchId: "global",
    },
  };
  const def = roleDefaults[rawRole] || roleDefaults.CAREGIVER;
  return buildViewAsProfile({
    uid: `viewas-role-${rawRole.toLowerCase()}`,
    ...def,
    role: rawRole,
    verificationStatus: "VERIFIED",
    status: "active",
  });
}

export function readSuperViewAsUser(): any | null {
  try {
    const raw = sessionStorage.getItem(SUPER_VIEW_AS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    if (String(parsed.email || "").toLowerCase().trim() === SUPER_ADMIN_ROOT_EMAIL) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function startSuperViewAs(targetUser: any): string {
  const targetEmail = String(targetUser?.email || "").toLowerCase().trim();
  if (targetUser?.isSuper === true || targetEmail === SUPER_ADMIN_ROOT_EMAIL) {
    clearSuperViewAs();
    return "/admin/superadmin";
  }

  const profile = buildViewAsProfile(targetUser);
  try {
    sessionStorage.setItem(SUPER_VIEW_AS_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(SUPER_VIEW_AS_EVENT, { detail: profile }));
  return getDashboardPathForRole(profile.role, false, profile.email);
}

export function clearSuperViewAs(): void {
  try {
    sessionStorage.removeItem(SUPER_VIEW_AS_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(SUPER_VIEW_AS_EVENT, { detail: null }));
}

export function subscribeSuperViewAs(listener: (profile: any | null) => void): () => void {
  const handler = () => listener(readSuperViewAsUser());
  window.addEventListener(SUPER_VIEW_AS_EVENT, handler);
  return () => window.removeEventListener(SUPER_VIEW_AS_EVENT, handler);
}
