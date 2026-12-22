import type { User as FirebaseUser } from "firebase/auth";
import { collection, doc, getDocs, query, setDoc, where } from "firebase/firestore";
import { db } from "./firebase";

export type StaffSystemRole = "ADMIN" | "HR" | "RN" | "CAREGIVER" | "HM";

export function normalizeStaffSystemRole(
  rawRole?: string,
  rawRank?: string
): StaffSystemRole {
  const roleUp = String(rawRole || "").toUpperCase().trim();
  const rankUp = String(rawRank || "").toUpperCase().trim();
  if (roleUp === "HM" || roleUp === "HEAD_MASTER" || rankUp === "HEAD MASTER" || rankUp === "HEAD_MASTER") {
    return "HM";
  }
  if (roleUp === "ADMIN" || rankUp === "COORDINATOR" || roleUp === "COORDINATOR") {
    return "ADMIN";
  }
  if (roleUp === "HR" || rankUp === "HR") {
    return "HR";
  }
  if (roleUp === "RN" || rankUp === "RN") {
    return "RN";
  }
  return "CAREGIVER";
}

export function sanitizeFirestoreId(rawId: string): string {
  const cleaned = String(rawId || "")
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, "_");
  return cleaned.slice(0, 128) || `VACS-${Date.now()}`;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const clean: Record<string, any> = {};
    for (const [key, val] of Object.entries(value as Record<string, any>)) {
      if (val !== undefined) {
        clean[key] = stripUndefinedDeep(val);
      }
    }
    return clean as T;
  }
  return value;
}

export function buildCompleteApprovedUserPayload(
  app: any,
  targetUid: string,
  reviewerEmail: string,
  options?: {
    nextStatus?: "APPROVED" | "REJECTED";
    verifyGuarantors?: boolean;
    existingUser?: Record<string, any> | null;
  }
): Record<string, any> {
  const nowIso = new Date().toISOString();
  const nextStatus = options?.nextStatus || "APPROVED";
  const verifyGuarantors =
    options?.verifyGuarantors ??
    String(app?.guarantorStatus || "").toUpperCase() === "VERIFIED";

  const cleanUid = sanitizeFirestoreId(targetUid);
  const cleanEmail = String(app?.email || options?.existingUser?.email || "")
    .toLowerCase()
    .trim()
    .slice(0, 200);
  const cleanName = String(
    app?.fullName ||
      app?.full_name ||
      options?.existingUser?.fullName ||
      cleanEmail.split("@")[0] ||
      "VACS Staff"
  )
    .trim()
    .slice(0, 100);

  const normalizedRole = normalizeStaffSystemRole(app?.role, app?.requestedRank);
  const effectiveRole =
    nextStatus === "APPROVED"
      ? normalizedRole
      : (options?.existingUser?.role as string) ||
        (normalizedRole === "ADMIN" || normalizedRole === "HR" ? "CAREGIVER" : normalizedRole);

  const nextGuarantorStatus = verifyGuarantors
    ? "VERIFIED"
    : String(app?.guarantorStatus || options?.existingUser?.guarantorStatus || "PENDING").slice(
        0,
        40
      );

  const rawKyc = app?.kyc || options?.existingUser?.kyc;
  const verifiedKyc =
    verifyGuarantors && rawKyc
      ? {
          ...rawKyc,
          ninStatus: "VERIFIED",
          bvnStatus: "VERIFIED",
          oLevel: rawKyc.oLevel ? { ...rawKyc.oLevel, status: "VERIFIED" } : undefined,
          jamb: rawKyc.jamb ? { ...rawKyc.jamb, status: "VERIFIED" } : undefined,
        }
      : rawKyc;

  const rankStr = String(
    app?.rankLabel ||
      app?.requestedRank ||
      options?.existingUser?.rank ||
      normalizedRole
  )
    .trim()
    .slice(0, 80);

  const dispatchedByStr = String(
    app?.dispatchedBy ||
      options?.existingUser?.dispatchedBy ||
      "VACS Central Dispatch: Owerri"
  )
    .trim()
    .slice(0, 120);

  const stateLgaStr = String(app?.stateLga || options?.existingUser?.stateLga || "")
    .trim()
    .slice(0, 120);

  const guarantorsList = Array.isArray(app?.guarantors)
    ? app.guarantors.slice(0, 4)
    : Array.isArray(options?.existingUser?.guarantors)
    ? options.existingUser.guarantors.slice(0, 4)
    : [];

  return stripUndefinedDeep({
    uid: cleanUid,
    fullName: cleanName,
    email: cleanEmail,
    phone: String(app?.phone || options?.existingUser?.phone || "").trim().slice(0, 40),
    address: String(app?.address || options?.existingUser?.address || "").trim().slice(0, 200),
    ...(stateLgaStr ? { stateLga: stateLgaStr } : {}),
    role: effectiveRole,
    userType: "STAFF",
    requestedRole: normalizedRole,
    rank: rankStr,
    requestedRank: String(app?.requestedRank || options?.existingUser?.requestedRank || "").slice(
      0,
      80
    ),
    dispatchedBy: dispatchedByStr,
    branchId: String(app?.branchId || options?.existingUser?.branchId || "owerri")
      .toLowerCase()
      .slice(0, 60),
    status: nextStatus === "APPROVED" ? "active" : "locked_pending_review",
    verificationStatus: nextStatus === "APPROVED" ? "VERIFIED" : "REJECTED",
    kitStatus: String(options?.existingUser?.kitStatus || "PENDING").slice(0, 40),
    guarantorStatus: nextGuarantorStatus,
    guarantorVerified: nextGuarantorStatus === "VERIFIED",
    ...(guarantorsList.length > 0 ? { guarantors: guarantorsList } : {}),
    ...(app?.bankInfo || options?.existingUser?.bankInfo
      ? { bankInfo: app?.bankInfo || options?.existingUser?.bankInfo }
      : {}),
    ...(verifiedKyc ? { kyc: verifiedKyc } : {}),
    ...(app?.id ? { applicationId: sanitizeFirestoreId(app.id) } : {}),
    reviewedBy: String(reviewerEmail || "superadmin").slice(0, 160),
    reviewedAt: nowIso,
    updatedAt: nowIso,
    createdAt: options?.existingUser?.createdAt || app?.createdAt || nowIso,
  });
}

function toTimestampMs(val: any): number {
  if (!val) return 0;
  if (typeof val === "string") return Date.parse(val) || 0;
  if (typeof val?.toMillis === "function") return val.toMillis();
  if (typeof val?.seconds === "number") return val.seconds * 1000;
  return 0;
}

export async function resolveAndSyncApprovedStaffOnSignIn(
  firebaseUser: FirebaseUser,
  existingData?: Record<string, any> | null
): Promise<Record<string, any> | null> {
  const normEmail = String(firebaseUser.email || "").toLowerCase().trim();
  if (!normEmail) return existingData || null;

  const existingStatusLower = String(existingData?.status || "").toLowerCase().trim();
  const hasPendingOrLocked =
    existingStatusLower === "pending_review" || existingStatusLower === "locked_pending_review";
  const reqRoleUp = String(existingData?.requestedRole || "").toUpperCase().trim();
  const curRoleUp = String(existingData?.role || "").toUpperCase().trim();
  const needsPromotion =
    Boolean(existingData) &&
    ((reqRoleUp === "ADMIN" && curRoleUp !== "ADMIN") ||
      (reqRoleUp === "HR" && curRoleUp !== "HR") ||
      (reqRoleUp === "RN" && curRoleUp !== "RN") ||
      ((reqRoleUp === "HM" || reqRoleUp === "HEAD_MASTER") && curRoleUp !== "HM" && curRoleUp !== "HEAD_MASTER"));

  if (existingData && !hasPendingOrLocked && !needsPromotion) {
    return existingData;
  }

  let firestoreApprovedApp: any = null;
  let sqliteApprovedApp: any = null;
  let sqliteUser: any = null;

  try {
    const appSnap = await getDocs(
      query(collection(db, "applications"), where("email", "==", normEmail))
    );
    const approvedDocs = appSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((a: any) => String(a.status || "").toUpperCase() === "APPROVED")
      .sort(
        (a: any, b: any) =>
          Math.max(toTimestampMs(b.reviewedAt), toTimestampMs(b.createdAt)) -
          Math.max(toTimestampMs(a.reviewedAt), toTimestampMs(a.createdAt))
      );
    if (approvedDocs.length > 0) {
      firestoreApprovedApp = approvedDocs[0];
    }
  } catch {
    // non-fatal if applications query fails
  }

  try {
    const idToken = await firebaseUser.getIdToken();
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 7000);
    const res = await fetch("/api/auth/approved-profile", {
      headers: { Authorization: `Bearer ${idToken}` },
      signal: controller.signal,
    }).finally(() => window.clearTimeout(timer));
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (res.ok && contentType.includes("application/json")) {
      const data = await res.json().catch(() => ({}));
      sqliteApprovedApp = data?.application || null;
      sqliteUser = data?.user || null;
    }
  } catch {
    // non-fatal if offline or backend route unavailable
  }

  const approvedApp = firestoreApprovedApp
    ? { ...(sqliteApprovedApp || {}), ...firestoreApprovedApp, id: firestoreApprovedApp.id }
    : sqliteApprovedApp;

  if (approvedApp) {
    const approvedRole = normalizeStaffSystemRole(
      approvedApp.role,
      approvedApp.requestedRank
    );
    const nowIso = new Date().toISOString();
    const userRef = doc(db, "users", firebaseUser.uid);

    if (!existingData) {
      const createPayload = buildCompleteApprovedUserPayload(
        approvedApp,
        firebaseUser.uid,
        approvedApp.reviewedBy || "superadmin",
        {
          nextStatus: "APPROVED",
          verifyGuarantors:
            String(approvedApp.guarantorStatus || "").toUpperCase() === "VERIFIED",
        }
      );
      // Do not attach isSuper on self-created docs
      delete createPayload.isSuper;
      try {
        await setDoc(userRef, createPayload);
      } catch (err) {
        console.warn("Self-bootstrap user profile warning:", err);
      }
      return createPayload;
    }

    // Existing doc had stale pending_review or un-promoted role
    const patchData: Record<string, any> = stripUndefinedDeep({
      uid: firebaseUser.uid,
      fullName: String(
        existingData.fullName || approvedApp.fullName || "VACS Staff"
      ).slice(0, 100),
      email: normEmail,
      role: approvedRole,
      status: "active",
      verificationStatus: "VERIFIED",
      applicationId: sanitizeFirestoreId(approvedApp.id),
      branchId: String(
        approvedApp.branchId || existingData.branchId || "owerri"
      )
        .toLowerCase()
        .slice(0, 60),
      dispatchedBy: String(
        approvedApp.dispatchedBy ||
          existingData.dispatchedBy ||
          "VACS Central Dispatch: Owerri"
      ).slice(0, 120),
      rank: String(
        approvedApp.rankLabel ||
          approvedApp.requestedRank ||
          existingData.rank ||
          approvedRole
      ).slice(0, 80),
      ...(String(approvedApp.guarantorStatus || "").toUpperCase() === "VERIFIED"
        ? { guarantorStatus: "VERIFIED", guarantorVerified: true }
        : {}),
      updatedAt: nowIso,
    });

    try {
      await setDoc(userRef, patchData, { merge: true });
    } catch (err) {
      console.warn("Self-activation user profile warning:", err);
    }

    return { ...existingData, ...patchData };
  }

  // Secondary fallback: SQLite active user record without application row (for CAREGIVER/RN/HM/HR/ADMIN)
  if (!existingData && sqliteUser) {
    const sqlRole = normalizeStaffSystemRole(sqliteUser.role, sqliteUser.tier);
    const sqlActive =
      String(sqliteUser.status || "").toUpperCase() === "ACTIVE" ||
      String(sqliteUser.accountStatus || "").toUpperCase() === "ACTIVE";
    if (sqlActive && ["CAREGIVER", "RN", "HM", "HR", "ADMIN"].includes(sqlRole)) {
      const nowIso = new Date().toISOString();
      const fallbackProfile: Record<string, any> = {
        uid: firebaseUser.uid,
        fullName: String(sqliteUser.fullName || firebaseUser.displayName || "VACS Staff").slice(
          0,
          100
        ),
        email: normEmail,
        phone: String(sqliteUser.phone || "").slice(0, 40),
        address: String(sqliteUser.address || "").slice(0, 200),
        role: sqlRole,
        userType: "STAFF",
        rank: String(sqliteUser.tier || sqlRole).slice(0, 80),
        branchId: String(sqliteUser.branchId || "owerri").toLowerCase().trim(),
        assignedState: String(sqliteUser.assignedState || "Imo State").trim(),
        ...(sqliteUser.subRole ? { subRole: String(sqliteUser.subRole).trim().toUpperCase() } : {}),
        status: "active",
        verificationStatus: "VERIFIED",
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      try {
        await setDoc(doc(db, "users", firebaseUser.uid), fallbackProfile);
      } catch {
        // non-fatal
      }
      return fallbackProfile;
    }
  }

  return existingData || null;
}
