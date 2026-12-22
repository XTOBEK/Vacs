/**
 * VACS Official Staff & Academy Student Identity Card Engine
 * Permanent CR80 PVC identity card types, designations, verification helpers, and API client.
 */

import { collection, getDocs, limit, query, where } from "firebase/firestore";
import { auth, db } from "./firebase";

export type IdCardType = "STAFF" | "STUDENT";

export type StaffDesignationCode =
  | "HCA"
  | "PCA"
  | "SCA_I"
  | "SCA_II"
  | "RN"
  | "COORDINATOR"
  | "HR"
  | "HM"
  | "SUPERADMIN";

export type IdCardStatus =
  | "ACTIVE"
  | "ON_LEAVE"
  | "IN_PROGRESS"
  | "PENDING_VERIFICATION"
  | "SUSPENDED"
  | "REVOKED";

export const OFFICIAL_VACS_BRAND = {
  companyName: "Visiting Angels Caregivers Solutions",
  academyName: "Visiting Angels Academy",
  royalNavy: "#212E61",
  champagneGold: "#CEA663",
  softTeal: "#A3C7CF",
  deepGold: "#86602B",
  cloud: "#F7F8FA",
  white: "#FFFFFF",
  logoPath: "/assets/vacs-emblem.png",
  phone: "+234 806 214 6613",
  hrEmail: "hr@visitingangels.com.ng",
  academyEmail: "academy@visitingangels.com.ng",
  website: "www.visitingangels.com.ng",
  address: "UNIT #1, FXHH+8X5, Ogboisis Rd, New Owerri, Owerri West, Imo",
  staffMotto: "Care. Dignity. Always.",
  studentMotto: "Learn. Qualify. Serve.",
} as const;

export const STAFF_DESIGNATION_LABELS: Record<string, string> = {
  HCA: "Home Care Assistant (HCA)",
  PCA: "Personal Care Assistant (PCA)",
  SCA_I: "Senior Care Assistant I (SCA I)",
  SCA_II: "Senior Care Assistant II (SCA II)",
  RN: "Registered Nurse (RN)",
  COORDINATOR: "State Coordinator",
  ADMIN: "State Coordinator",
  HR: "HR & Compliance Officer",
  HM: "Head of Academy",
  HEAD_MASTER: "Head of Academy",
  SUPERADMIN: "Director / Super Admin",
  CAREGIVER: "Home Care Assistant (HCA)",
};

export interface IdentityCardRecord {
  cardId: string;
  cardType: IdCardType;
  uniqueId: string; // VACS-EMP-YYYY-000001 or VACS-STD-YYYY-000001
  ownerUid: string;
  email: string;
  fullName: string;
  photoUrl?: string | null;
  designation: string; // Staff designation / Student subtitle
  department?: string | null;
  programme?: string | null;
  stateOfAssignment?: string | null;
  joiningDate: string; // YYYY-MM-DD
  trainingStartDate?: string | null;
  status: IdCardStatus;
  verificationToken: string;
  version: number;
  replacedFromCardId?: string | null;
  issuedByName?: string;
  issuedByRole?: string;
  createdAtIso: string;
  createdAtWat?: string;
  updatedAtIso: string;
  updatedAtWat?: string;
}

export interface IdentityCardHistoryEntry {
  id: string;
  cardId: string;
  uniqueId: string;
  action: string;
  reason: string;
  actorName: string;
  actorRole: string;
  previousStatus?: string | null;
  newStatus?: string | null;
  occurredAtIso: string;
  occurredAtWat: string;
}

export interface PublicIdVerificationResult {
  valid: boolean;
  verificationStatus:
    | "Verified — Active"
    | "Verified — On Leave"
    | "Verified — In Progress"
    | "Pending Verification"
    | "Suspended"
    | "Revoked"
    | "Invalid ID";
  card?: {
    cardType: IdCardType;
    uniqueId: string;
    fullName: string;
    photoUrl: string | null;
    designation: string;
    department: string | null;
    programme: string | null;
    stateOfAssignment: string | null;
    joiningDate: string;
    trainingStartDate: string | null;
    status: IdCardStatus;
    updatedAtWat: string;
  };
  message: string;
}

export function isPermanentStaffId(id?: string | null): boolean {
  return /^VACS-EMP-\d{4}-\d{6}$/.test(String(id || "").trim().toUpperCase());
}

export function isPermanentStudentId(id?: string | null): boolean {
  return /^VACS-STD-\d{4}-\d{6}$/.test(String(id || "").trim().toUpperCase());
}

export function formatIdDateLabel(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function getStatusBadgeStyle(status: IdCardStatus): {
  label: string;
  bg: string;
  text: string;
} {
  switch (status) {
    case "ACTIVE":
      return { label: "Active", bg: "#10B981", text: "#FFFFFF" };
    case "ON_LEAVE":
      return { label: "On Leave", bg: "#F59E0B", text: "#FFFFFF" };
    case "IN_PROGRESS":
      return { label: "In Progress", bg: "#2563EB", text: "#FFFFFF" };
    case "PENDING_VERIFICATION":
      return { label: "Pending", bg: "#64748B", text: "#FFFFFF" };
    case "SUSPENDED":
      return { label: "Suspended", bg: "#DC2626", text: "#FFFFFF" };
    case "REVOKED":
      return { label: "Revoked", bg: "#7F1D1D", text: "#FFFFFF" };
    default:
      return { label: String(status), bg: "#475569", text: "#FFFFFF" };
  }
}

export function getPublicVerificationUrl(verificationToken: string): string {
  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "https://visitingangels.com.ng";
  return `${origin}/verify-id?t=${encodeURIComponent(verificationToken)}`;
}

async function getAuthHeaders(roleHint?: string): Promise<Record<string, string>> {
  const token = await auth.currentUser?.getIdToken().catch(() => null);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (roleHint) headers["x-vacs-role"] = roleHint;
  return headers;
}

export async function fetchIdentityCards(params?: {
  cardType?: IdCardType | "ALL";
  ownerUid?: string;
  uniqueId?: string;
  roleHint?: string;
}): Promise<{ ok: boolean; cards: IdentityCardRecord[]; error?: string }> {
  try {
    const qs = new URLSearchParams();
    if (params?.cardType && params.cardType !== "ALL") qs.set("cardType", params.cardType);
    if (params?.ownerUid) qs.set("ownerUid", params.ownerUid);
    if (params?.uniqueId) qs.set("uniqueId", params.uniqueId);
    const headers = await getAuthHeaders(params?.roleHint);
    const res = await fetch(`/api/id-cards?${qs.toString()}`, { headers, cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, cards: [], error: data?.error || "Could not load ID cards." };
    return { ok: true, cards: Array.isArray(data.cards) ? data.cards : [] };
  } catch {
    return { ok: false, cards: [], error: "Could not reach the ID card server." };
  }
}

export async function issueIdentityCard(
  payload: {
    cardType: IdCardType;
    ownerUid: string;
    email?: string;
    fullName: string;
    photoUrl?: string | null;
    designation?: string;
    department?: string;
    programme?: string;
    stateOfAssignment?: string;
    joiningDate?: string;
    trainingStartDate?: string;
    status?: IdCardStatus;
  },
  roleHint?: string
): Promise<{ ok: boolean; card?: IdentityCardRecord; reused?: boolean; error?: string }> {
  try {
    const headers = await getAuthHeaders(roleHint);
    const res = await fetch("/api/id-cards/issue", {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data?.error || "Could not create ID card." };
    return { ok: true, card: data.card, reused: Boolean(data.reused) };
  } catch {
    return { ok: false, error: "Could not reach the ID card server." };
  }
}

export async function updateIdentityCardStatus(
  cardId: string,
  payload: {
    action: "REPRINT" | "REPLACE_DAMAGED" | "SUSPEND" | "REVOKE" | "ACTIVATE" | "SET_ON_LEAVE" | "SET_IN_PROGRESS";
    reason?: string;
    photoUrl?: string | null;
    designation?: string;
    department?: string;
    stateOfAssignment?: string;
  },
  roleHint?: string
): Promise<{ ok: boolean; card?: IdentityCardRecord; error?: string }> {
  try {
    const headers = await getAuthHeaders(roleHint);
    const res = await fetch(`/api/id-cards/${encodeURIComponent(cardId)}/action`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data?.error || "Could not update ID card." };
    return { ok: true, card: data.card };
  } catch {
    return { ok: false, error: "Could not reach the ID card server." };
  }
}

export async function fetchIdentityCardHistory(
  cardId: string,
  roleHint?: string
): Promise<IdentityCardHistoryEntry[]> {
  try {
    const headers = await getAuthHeaders(roleHint);
    const res = await fetch(`/api/id-cards/${encodeURIComponent(cardId)}/history`, {
      headers,
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    return res.ok && Array.isArray(data.history) ? data.history : [];
  } catch {
    return [];
  }
}

export async function verifyPublicIdentityCard(tokenOrId: string): Promise<PublicIdVerificationResult> {
  const clean = tokenOrId.trim();
  if (!clean) {
    return {
      valid: false,
      verificationStatus: "Invalid ID",
      message: "Please enter a Staff ID, Student ID, or verification token.",
    };
  }

  let apiUnavailable = false;
  try {
    const res = await fetch(`/api/id-cards/verify/${encodeURIComponent(clean)}`, {
      cache: "no-store",
    });
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (!contentType.includes("application/json")) {
      apiUnavailable = true;
    } else {
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.verificationStatus) {
        return data as PublicIdVerificationResult;
      }
      if (res.status === 404 && !data?.error?.includes("Cannot GET")) {
        return {
          valid: false,
          verificationStatus: "Invalid ID",
          message: data?.message || "This ID card could not be found in our records.",
        };
      }
      if (res.status >= 500 || res.status === 404) {
        apiUnavailable = true;
      } else {
        return {
          valid: false,
          verificationStatus: "Invalid ID",
          message: data?.message || "This ID card could not be found in our records.",
        };
      }
    }
  } catch {
    apiUnavailable = true;
  }

  if (apiUnavailable) {
    // Fallback: privacy-filtered read from Firestore when permitted (e.g. signed-in staff/owner)
    try {
      const colRef = collection(db, "identity_cards");
      let snap = await getDocs(query(colRef, where("uniqueId", "==", clean.toUpperCase()), limit(1)));
      if (snap.empty) {
        snap = await getDocs(query(colRef, where("verificationToken", "==", clean), limit(1)));
      }
      if (!snap.empty) {
        const d = snap.docs[0].data() as Record<string, any>;
        const rawStatus = String(d.status || "ACTIVE").toUpperCase();
        const isStaff = String(d.cardType || "STAFF").toUpperCase() === "STAFF";
        const verificationStatus: PublicIdVerificationResult["verificationStatus"] =
          rawStatus === "REVOKED"
            ? "Revoked"
            : rawStatus === "SUSPENDED"
              ? "Suspended"
              : rawStatus === "PENDING_VERIFICATION"
                ? "Pending Verification"
                : rawStatus === "ON_LEAVE"
                  ? "Verified — On Leave"
                  : rawStatus === "IN_PROGRESS"
                    ? "Verified — In Progress"
                    : "Verified — Active";
        return {
          valid: rawStatus === "ACTIVE" || rawStatus === "ON_LEAVE" || rawStatus === "IN_PROGRESS",
          verificationStatus,
          message:
            verificationStatus === "Verified — Active"
              ? isStaff
                ? "Verified active VACS staff record (cloud backup check)."
                : "Verified active VACS Academy student record (cloud backup check)."
              : verificationStatus === "Verified — On Leave"
                ? "Verified VACS staff record — currently on leave."
                : verificationStatus === "Verified — In Progress"
                  ? "Verified VACS Academy student — training in progress."
                  : `This card status is currently: ${verificationStatus}.`,
          card: {
            cardType: isStaff ? "STAFF" : "STUDENT",
            uniqueId: String(d.uniqueId || clean.toUpperCase()),
            fullName: String(d.fullName || "VACS Member"),
            designation: String(d.designation || (isStaff ? "Care Staff" : "Academy Student")),
            department: d.department || undefined,
            stateOfAssignment: d.stateOfAssignment || undefined,
            programme: d.programme || undefined,
            joiningDate: String(d.joiningDate || ""),
            trainingStartDate: d.trainingStartDate || undefined,
            status: rawStatus as IdCardStatus,
            photoUrl: d.photoUrl || undefined,
            updatedAtWat: d.updatedAtWat || "Cloud backup",
          },
        };
      }
    } catch {
      // Unauthenticated public callers may not read identity_cards directly; return honest offline message below.
    }

    return {
      valid: false,
      verificationStatus: "Pending Verification",
      message:
        "Live ID check is temporarily unreachable right now. Please try again in a moment or confirm with VACS HR.",
    };
  }

  return {
    valid: false,
    verificationStatus: "Invalid ID",
    message: "This ID card could not be found in our records.",
  };
}
