import { auth } from "./firebase";
import { NIGERIA_STATES_DATA, VACS_DISPATCH_HUBS, parseNigeriaStateLga } from "./nigeriaLocations";

export type VacsCanonicalRole =
  | "SUPER_ADMIN"
  | "RN"
  | "STATE_COORDINATOR"
  | "HR"
  | "HM"
  | "INSTRUCTOR"
  | "CAREGIVER"
  | "FAMILY_CARE_MANAGER"
  | "CARE_RECIPIENT"
  | "ACADEMY_STUDENT"
  | "CONTENT_CREATOR";

export const HUB_TO_DEFAULT_STATE: Record<string, string> = {
  owerri: "Imo State",
  enugu: "Enugu State",
  lagos: "Lagos State",
  ibadan: "Oyo State",
  abuja: "FCT Abuja",
  portharcourt: "Rivers State",
  kano: "Kano State",
  bauchi: "Bauchi State",
};

export const SUPER_ADMIN_EMAIL = "princewill.iwuoha@gmail.com";

export function resolveCanonicalRole(user: any): VacsCanonicalRole {
  if (!user) return "CARE_RECIPIENT";
  const email = String(user?.email || "").toLowerCase().trim();
  if (user?.isSuper === true || email === SUPER_ADMIN_EMAIL) {
    return "SUPER_ADMIN";
  }
  const roleUpper = String(user?.role || "").toUpperCase().trim();
  const subRoleUpper = String(user?.subRole || "").toUpperCase().trim();
  if (roleUpper === "SUPER_ADMIN" || roleUpper === "SUPERADMIN") return "SUPER_ADMIN";
  if (roleUpper === "RN") return "RN";
  if (roleUpper === "ADMIN" || roleUpper === "COORDINATOR" || roleUpper === "STATE_COORDINATOR") {
    return "STATE_COORDINATOR";
  }
  if (roleUpper === "HR") return "HR";
  if (roleUpper === "HM" || roleUpper === "HEAD_MASTER") return "HM";
  if (roleUpper === "INSTRUCTOR" || roleUpper === "ACADEMY_INSTRUCTOR") return "INSTRUCTOR";
  if (roleUpper === "CAREGIVER") return "CAREGIVER";
  if (roleUpper === "ACADEMY_STUDENT") return "ACADEMY_STUDENT";
  if (roleUpper === "CONTENT_CREATOR") return "CONTENT_CREATOR";
  if (roleUpper === "FAMILY_CARE_MANAGER") return "FAMILY_CARE_MANAGER";
  if (roleUpper === "CARE_RECIPIENT") return "CARE_RECIPIENT";
  if (roleUpper === "CLIENT" || roleUpper === "PATIENT") {
    if (
      subRoleUpper === "FAMILY_CARE_MANAGER" ||
      user?.patientId ||
      user?.familyManagerUid ||
      roleUpper === "CLIENT"
    ) {
      return subRoleUpper === "CARE_RECIPIENT" ? "CARE_RECIPIENT" : "FAMILY_CARE_MANAGER";
    }
    return "CARE_RECIPIENT";
  }
  return "CARE_RECIPIENT";
}

export function isSuperAdminUser(user: any): boolean {
  return resolveCanonicalRole(user) === "SUPER_ADMIN";
}

export function normalizeNigerianStateName(raw?: string | null): string {
  const clean = String(raw || "").trim();
  if (!clean) return "";
  const lower = clean.toLowerCase();

  // Direct hub id match (e.g. "owerri" -> "Imo State")
  if (HUB_TO_DEFAULT_STATE[lower]) {
    return HUB_TO_DEFAULT_STATE[lower];
  }

  // Exact or prefix match in NIGERIA_STATES_DATA
  for (const entry of NIGERIA_STATES_DATA) {
    const entryLower = entry.state.toLowerCase();
    const shortLower = entryLower.replace(/\s+state$/i, "").trim();
    if (lower === entryLower || lower === shortLower) {
      return entry.state;
    }
  }

  // Substring match against stateLga / address ("Imo State: Owerri Municipal", "Owerri, Imo", etc.)
  if (clean.includes(":")) {
    const parsed = parseNigeriaStateLga(clean);
    if (parsed.state) return parsed.state;
  }

  for (const entry of NIGERIA_STATES_DATA) {
    const shortLower = entry.state.toLowerCase().replace(/\s+state$/i, "").replace(/^fct\s+/i, "").trim();
    if (shortLower.length >= 3 && lower.includes(shortLower)) {
      return entry.state;
    }
  }

  // Check hub label city hints
  if (lower.includes("owerri") || lower.includes("mbaise") || lower.includes("orlu") || lower.includes("okigwe")) {
    return "Imo State";
  }
  if (lower.includes("aba") || lower.includes("umuahia")) return "Abia State";
  if (lower.includes("awka") || lower.includes("onitsha") || lower.includes("nnewi")) return "Anambra State";
  if (lower.includes("port harcourt") || lower.includes("obio/akpor")) return "Rivers State";
  if (lower.includes("ikeja") || lower.includes("lekki") || lower.includes("victoria island")) return "Lagos State";
  if (lower.includes("wuse") || lower.includes("maitama") || lower.includes("garki") || lower.includes("fct")) {
    return "FCT Abuja";
  }

  const matchedHub = VACS_DISPATCH_HUBS.find((h) => h.id.toLowerCase() === lower);
  if (matchedHub && HUB_TO_DEFAULT_STATE[matchedHub.id]) {
    return HUB_TO_DEFAULT_STATE[matchedHub.id];
  }

  return "";
}

export function deriveRecordState(record: any): string {
  if (!record || typeof record !== "object") return "";
  const candidates = [
    record.assignedState,
    record.state,
    record.jurisdictionState,
    record.stateLga,
    record.serviceLocation,
    record.location,
    record.address,
    record.dispatchedBy,
    record.branchId,
  ];
  for (const candidate of candidates) {
    const normalized = normalizeNigerianStateName(candidate);
    if (normalized) return normalized;
  }
  return "";
}

export function getUserAssignedState(user: any): string {
  if (!user) return "Imo State";
  const explicit =
    normalizeNigerianStateName(user.assignedState) ||
    (Array.isArray(user.assignedStates) && user.assignedStates.length > 0
      ? normalizeNigerianStateName(user.assignedStates[0])
      : "") ||
    normalizeNigerianStateName(user.state) ||
    normalizeNigerianStateName(user.stateLga) ||
    normalizeNigerianStateName(user.branchId);
  return explicit || "Imo State";
}

export function getUserAssignedStates(user: any): string[] {
  if (!user) return ["Imo State"];
  const list: string[] = [];
  if (user.assignedState) {
    const s = normalizeNigerianStateName(user.assignedState);
    if (s) list.push(s);
  }
  if (Array.isArray(user.assignedStates)) {
    for (const raw of user.assignedStates) {
      const s = normalizeNigerianStateName(raw);
      if (s && !list.includes(s)) list.push(s);
    }
  }
  const fallback = getUserAssignedState(user);
  if (fallback && !list.includes(fallback)) list.push(fallback);
  return list;
}

export function matchesStateJurisdiction(record: any, user: any): boolean {
  if (!user) return false;
  if (isSuperAdminUser(user)) return true;

  const role = resolveCanonicalRole(user);
  if (role !== "STATE_COORDINATOR") return true;

  const allowedStates = getUserAssignedStates(user).map((s) => s.toLowerCase());
  const userBranch = String(user.branchId || "").toLowerCase().trim();
  const allowedBranches = Array.isArray(user.assignedBranchIds)
    ? user.assignedBranchIds.map((b: any) => String(b || "").toLowerCase().trim()).filter(Boolean)
    : userBranch && userBranch !== "global"
    ? [userBranch]
    : [];

  const recState = deriveRecordState(record).toLowerCase();
  const recBranch = String(record?.branchId || "").toLowerCase().trim();

  if (recState && allowedStates.includes(recState)) return true;
  if (recBranch && allowedBranches.includes(recBranch)) return true;

  // Fallback for legacy un-tagged Owerri HQ records when Coordinator is in Imo State / Owerri
  if (!recState && (!recBranch || recBranch === "owerri") && allowedStates.includes("imo state")) {
    return true;
  }

  return false;
}

export function isBeneficiaryUnderRnOversight(record: any, rnUser: any): boolean {
  if (!rnUser) return false;
  if (isSuperAdminUser(rnUser)) return true;
  const assignedIds: string[] = Array.isArray(rnUser.assignedBeneficiaryIds)
    ? rnUser.assignedBeneficiaryIds.map((x: any) => String(x))
    : [];
  const assignedCaregivers: string[] = Array.isArray(rnUser.assignedCaregiverIds)
    ? rnUser.assignedCaregiverIds.map((x: any) => String(x))
    : [];

  if (assignedIds.length === 0 && assignedCaregivers.length === 0) {
    // If RN has an assignedState (not global), optionally match state, otherwise full oversight queue
    const rnState = normalizeNigerianStateName(rnUser.assignedState);
    if (rnState) {
      const recState = deriveRecordState(record);
      if (recState && recState.toLowerCase() !== rnState.toLowerCase()) {
        // Still allow if record is unassigned to another RN or explicitly assigned to this RN
        return record?.assignedRnId === rnUser.uid || record?.rnUid === rnUser.uid;
      }
    }
    return true;
  }

  const recIds = [record?.clientId, record?.clientRecordId, record?.id, record?.uid]
    .filter(Boolean)
    .map(String);
  const cgId = String(record?.caregiverId || record?.assignedCaregiverId || "");
  if (recIds.some((id) => assignedIds.includes(id))) return true;
  if (cgId && assignedCaregivers.includes(cgId)) return true;
  if (record?.assignedRnId && record.assignedRnId === rnUser.uid) return true;
  return false;
}

export async function getAuthenticatedHeaders(
  extra?: Record<string, string> | string
): Promise<Record<string, string>> {
  const extraHeaders: Record<string, string> =
    typeof extra === "string" ? { "x-actor-role": extra } : extra || {};
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...extraHeaders,
  };
  try {
    const token = await auth.currentUser?.getIdToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // non-blocking
  }
  return headers;
}
