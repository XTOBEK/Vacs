import {
  deleteDoc,
  doc,
  getDoc,
  runTransaction,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "./firebase";
import {
  generateReferralCodeCandidate,
  isGenericPlaceholderIdentifier,
  isReferralCodeFormat,
  normalizeReferralCode,
  normalizeUsername,
  validateUsernameFormat,
} from "./referralEngine";

export interface ResolvedReferralLookup {
  valid: boolean;
  referrerUid?: string;
  referralCode?: string;
  username?: string;
  referrerFirstName?: string;
  referrerRole?: string;
  error?: string;
}

export async function checkUsernameAvailabilityDual(
  rawUsername: string,
  excludeUid?: string
): Promise<{
  checking: false;
  available: boolean;
  isCurrent?: boolean;
  normalized: string;
  message: string;
}> {
  const fmt = validateUsernameFormat(rawUsername);
  if (!fmt.valid) {
    return {
      checking: false,
      available: false,
      normalized: fmt.normalized,
      message: fmt.error || "Invalid username format.",
    };
  }
  const key = fmt.normalized;

  // 1. Check Firestore usernames/{usernameKey} index directly
  try {
    const unameSnap = await getDoc(doc(db, "usernames", key));
    if (unameSnap.exists()) {
      const ownerUid = String(unameSnap.data()?.uid || "").trim();
      if (excludeUid && ownerUid === excludeUid) {
        return {
          checking: false,
          available: true,
          isCurrent: true,
          normalized: key,
          message: "This is already your active username.",
        };
      }
      return {
        checking: false,
        available: false,
        normalized: key,
        message: `@${key} is already taken. Please choose another username.`,
      };
    }
  } catch {
    // Non-fatal: continue to server check
  }

  // 2. Check Express / SQLite index (handles legacy or offline-cached records)
  try {
    const res = await fetch(
      `/api/auth/check-username/${encodeURIComponent(key)}?uid=${encodeURIComponent(excludeUid || "")}`,
      { cache: "no-store" }
    );
    const data = await res.json().catch(() => null);
    if (res.ok && data && typeof data.available === "boolean") {
      return {
        checking: false,
        available: Boolean(data.available),
        isCurrent: Boolean(data.isCurrent),
        normalized: key,
        message:
          data.message ||
          data.reason ||
          data.error ||
          (data.available ? `@${key} is available!` : `@${key} is already taken.`),
      };
    }
  } catch {
    // Fall back to Firestore confirmation when offline/unavailable
  }

  return {
    checking: false,
    available: true,
    normalized: key,
    message: `@${key} is available!`,
  };
}

export async function resolveReferralCodeOrUsername(
  rawInput: string,
  trackClick = false
): Promise<ResolvedReferralLookup> {
  const trimmed = String(rawInput || "").trim().replace(/^@+/, "");
  if (!trimmed) {
    return { valid: false, error: "Referral code is empty." };
  }

  // 1. Try Express API first (covers SQLite + Firestore + click tracking)
  try {
    const res = await fetch(
      `/api/referrals/resolve/${encodeURIComponent(trimmed)}${trackClick ? "?track=1" : ""}`,
      { cache: "no-store" }
    );
    const data = await res.json().catch(() => null);
    if (res.ok && data?.valid && data?.referrerUid) {
      return {
        valid: true,
        referrerUid: String(data.referrerUid),
        referralCode: data.referralCode ? String(data.referralCode) : undefined,
        username: data.username || data.handle || undefined,
        referrerFirstName: data.referrerFirstName || "VACS Member",
        referrerRole: data.referrerRole || undefined,
      };
    }
    if (res.status === 404 && data?.error) {
      // Still check Firestore directly below in case client created doc while server hasn't synced
    }
  } catch {
    // Continue to Firestore direct lookup
  }

  // Skip Firestore read for obviously generic placeholders or malformed strings
  if (isGenericPlaceholderIdentifier(trimmed)) {
    return { valid: false, error: "This referral code is not valid." };
  }
  const upperCodeCheck = normalizeReferralCode(trimmed);
  if (!isReferralCodeFormat(upperCodeCheck) && !validateUsernameFormat(trimmed).valid) {
    return { valid: false, error: "This referral code is not valid." };
  }

  // 2. Direct Firestore lookup on referralCodes/{code} or usernames/{key} (zero PII exposed)
  try {
    const upperCode = normalizeReferralCode(trimmed);
    if (isReferralCodeFormat(upperCode)) {
      const codeSnap = await getDoc(doc(db, "referralCodes", upperCode));
      if (codeSnap.exists()) {
        const d = codeSnap.data();
        if (d?.status === "REVOKED") {
          return { valid: false, error: "This referral code is no longer active." };
        }
        if (d?.uid) {
          return {
            valid: true,
            referrerUid: String(d.uid),
            referralCode: upperCode,
            username: d.username ? String(d.username) : undefined,
            referrerFirstName: "VACS Member",
          };
        }
      }
    }

    const unameKey = normalizeUsername(trimmed);
    if (unameKey) {
      const uSnap = await getDoc(doc(db, "usernames", unameKey));
      if (uSnap.exists() && uSnap.data()?.uid) {
        return {
          valid: true,
          referrerUid: String(uSnap.data().uid),
          username: unameKey,
          referrerFirstName: "VACS Member",
        };
      }
    }
  } catch {
    // ignore
  }

  return {
    valid: false,
    error: "We could not find an active member matching that referral code.",
  };
}

/**
 * Reserves a unique username + unique VACS-XXXXXX referral code + optional referral attribution
 * inside a single atomic Firestore transaction, then mirrors cleanly to Express SQLite.
 */
export async function completeAtomicUserIdentitySetup(params: {
  uid: string;
  email: string;
  fullName: string;
  role: string;
  usernameInput: string;
  referralCodeInput?: string;
  programType?: "ACADEMY" | "HOME_CARE";
  profilePatch?: Record<string, any>;
  idToken?: string | null;
}): Promise<{
  uid: string;
  username: string;
  usernameKey: string;
  referralCode: string;
  referredByUid: string | null;
  referredByCode: string | null;
}> {
  const uid = String(params.uid || "").trim();
  if (!uid) throw new Error("Missing authenticated user ID.");

  const fmt = validateUsernameFormat(params.usernameInput);
  if (!fmt.valid) {
    throw new Error(fmt.error || "Please enter a valid username.");
  }
  const username = fmt.normalized;
  const usernameKey = fmt.normalized;

  // Validate optional referral code BEFORE running transaction (never guess missing/invalid codes)
  let resolvedRef: ResolvedReferralLookup | null = null;
  const rawRefInput = String(params.referralCodeInput || "").trim();
  if (rawRefInput) {
    resolvedRef = await resolveReferralCodeOrUsername(rawRefInput, false);
    if (!resolvedRef.valid || !resolvedRef.referrerUid) {
      throw new Error(
        resolvedRef.error || "That referral code is invalid. Please check it or leave the field blank."
      );
    }
    if (resolvedRef.referrerUid === uid) {
      throw new Error("You cannot refer yourself with your own referral code.");
    }
  }

  // Pick a collision-free VACS-XXXXXX code candidate outside/before transaction, verified inside transaction
  let chosenCode = generateReferralCodeCandidate();
  for (let i = 0; i < 8; i++) {
    const snap = await getDoc(doc(db, "referralCodes", chosenCode)).catch(() => null);
    if (!snap || !snap.exists()) break;
    chosenCode = generateReferralCodeCandidate();
  }

  const nowIso = new Date().toISOString();
  let finalReferralCode = chosenCode;
  let finalReferredByUid: string | null = resolvedRef?.referrerUid || null;
  let finalReferredByCode: string | null =
    resolvedRef?.referralCode || (rawRefInput ? normalizeReferralCode(rawRefInput) : null);

  try {
    await runTransaction(db, async (tx) => {
      const unameRef = doc(db, "usernames", usernameKey);
      const unameSnap = await tx.get(unameRef);
      if (unameSnap.exists() && unameSnap.data()?.uid !== uid) {
        throw new Error(`USERNAME_TAKEN:@${usernameKey} is already taken. Please choose another username.`);
      }

      const userRef = doc(db, "users", uid);
      const userSnap = await tx.get(userRef);
      const existingData = userSnap.exists() ? userSnap.data() : {};

      // Preserve permanent referralCode if this user already had a valid VACS-XXXXXX code
      const existingCode = normalizeReferralCode(String(existingData?.referralCode || ""));
      finalReferralCode = isReferralCodeFormat(existingCode) ? existingCode : chosenCode;
      const codeRef = doc(db, "referralCodes", finalReferralCode);
      const codeSnap = await tx.get(codeRef);
      if (codeSnap.exists() && codeSnap.data()?.uid !== uid) {
        throw new Error("CODE_COLLISION:Please tap Submit again to generate a fresh referral code.");
      }

      // Preserve existing referredByUid if already attributed (immutable once set)
      const prevReferredByUid = String(existingData?.referredByUid || existingData?.referred_by_uid || "").trim();
      if (prevReferredByUid) {
        finalReferredByUid = prevReferredByUid;
        finalReferredByCode =
          String(existingData?.referredByCode || existingData?.referred_by_handle || "") || null;
      }

      // Retire previous username doc if user is updating their username
      const prevKey = String(existingData?.usernameKey || "").trim();
      if (prevKey && prevKey !== usernameKey) {
        const prevUnameRef = doc(db, "usernames", prevKey);
        const prevUnameSnap = await tx.get(prevUnameRef);
        if (prevUnameSnap.exists() && prevUnameSnap.data()?.uid === uid) {
          tx.delete(prevUnameRef);
        }
      }

      // Only create usernames/{key} if it does not already exist (rules forbid direct updates)
      if (!unameSnap.exists()) {
        tx.set(unameRef, {
          uid,
          username,
          createdAt: nowIso,
        });
      }

      if (!codeSnap.exists()) {
        tx.set(codeRef, {
          uid,
          status: "ACTIVE",
          createdAt: nowIso,
        });
      }

      const userPayload: Record<string, any> = {
        ...(params.profilePatch || {}),
        uid,
        email: params.email.toLowerCase().trim(),
        fullName: params.fullName.trim().slice(0, 120),
        role: existingData?.role || params.role,
        username,
        usernameKey,
        referralCode: finalReferralCode,
        usernameSetupRequired: false,
        referralMigrationStatus: existingData?.referralMigrationStatus || "NATIVE",
        updatedAt: nowIso,
      };
      if (!userSnap.exists()) {
        userPayload.createdAt = nowIso;
      }
      if (finalReferredByUid && finalReferredByUid !== uid) {
        userPayload.referredByUid = finalReferredByUid;
        userPayload.referred_by_uid = finalReferredByUid;
        if (finalReferredByCode) {
          userPayload.referredByCode = finalReferredByCode;
          userPayload.referred_by_handle = finalReferredByCode;
        }
      }

      tx.set(userRef, userPayload, { merge: true });
    });
  } catch (err: any) {
    const msg = String(err?.message || "");
    if (msg.startsWith("USERNAME_TAKEN:")) {
      throw new Error(msg.replace("USERNAME_TAKEN:", ""));
    }
    if (msg.startsWith("CODE_COLLISION:")) {
      throw new Error(msg.replace("CODE_COLLISION:", ""));
    }
    if (String(err?.code || "").includes("permission-denied")) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }
    throw err;
  }

  // Mirror cleanly to backend SQLite & attribution ledger
  if (params.idToken) {
    try {
      await fetch("/api/users/sync-identity", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${params.idToken}`,
        },
        body: JSON.stringify({
          uid,
          email: params.email,
          fullName: params.fullName,
          role: params.role,
          username,
          usernameKey,
          referralCode: finalReferralCode,
          referredByUid: finalReferredByUid,
          referredByCode: finalReferredByCode,
          programType: params.programType,
        }),
      }).catch(() => {});
    } catch {
      // non-blocking mirror
    }
  }

  return {
    uid,
    username,
    usernameKey,
    referralCode: finalReferralCode,
    referredByUid: finalReferredByUid,
    referredByCode: finalReferredByCode,
  };
}

/**
 * Updates ONLY a signed-in member's username + usernames/{key} index inside an atomic
 * Firestore transaction, leaving referralCode & referredByUid completely untouched.
 */
export async function updateMemberUsernameClientAtomic(params: {
  uid: string;
  newUsername: string;
  idToken?: string | null;
}): Promise<{
  username: string;
  usernameKey: string;
  referralCode: string;
}> {
  const uid = String(params.uid || "").trim();
  if (!uid) throw new Error("Please sign in before saving your username.");

  const fmt = validateUsernameFormat(params.newUsername);
  if (!fmt.valid) {
    throw new Error(fmt.error || "Invalid username format.");
  }
  const newUsername = fmt.normalized;
  const newKey = fmt.normalized;
  const nowIso = new Date().toISOString();

  let fallbackCode = generateReferralCodeCandidate();
  for (let i = 0; i < 6; i++) {
    const snap = await getDoc(doc(db, "referralCodes", fallbackCode)).catch(() => null);
    if (!snap || !snap.exists()) break;
    fallbackCode = generateReferralCodeCandidate();
  }

  let confirmedCode = fallbackCode;

  try {
    await runTransaction(db, async (tx) => {
      const targetUnameRef = doc(db, "usernames", newKey);
      const targetUnameSnap = await tx.get(targetUnameRef);
      if (targetUnameSnap.exists() && targetUnameSnap.data()?.uid !== uid) {
        throw new Error(`USERNAME_TAKEN:@${newKey} is already taken. Please pick another username.`);
      }

      const userRef = doc(db, "users", uid);
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) {
        throw new Error("USER_DOC_MISSING:Member profile could not be loaded.");
      }
      const userData = userSnap.data() || {};
      const oldKey = String(userData.usernameKey || "").trim();
      confirmedCode = String(userData.referralCode || "").trim() || fallbackCode;

      if (!userData.referralCode) {
        const codeRef = doc(db, "referralCodes", confirmedCode);
        const codeSnap = await tx.get(codeRef);
        if (!codeSnap.exists()) {
          tx.set(codeRef, {
            uid,
            status: "ACTIVE",
            createdAt: nowIso,
          });
        }
      }

      if (oldKey && oldKey !== newKey) {
        const oldUnameRef = doc(db, "usernames", oldKey);
        const oldUnameSnap = await tx.get(oldUnameRef);
        if (oldUnameSnap.exists() && oldUnameSnap.data()?.uid === uid) {
          tx.delete(oldUnameRef);
        }
      }

      if (!targetUnameSnap.exists()) {
        tx.set(targetUnameRef, {
          uid,
          username: newUsername,
          createdAt: nowIso,
        });
      }

      tx.set(
        userRef,
        {
          username: newUsername,
          usernameKey: newKey,
          referralCode: confirmedCode,
          usernameSetupRequired: false,
          updatedAt: nowIso,
        },
        { merge: true }
      );
    });
  } catch (err: any) {
    const msg = String(err?.message || "");
    if (msg.startsWith("USERNAME_TAKEN:")) {
      throw new Error(msg.replace("USERNAME_TAKEN:", ""));
    }
    if (msg.startsWith("USER_DOC_MISSING:")) {
      // Allow server-side SQLite sync to succeed even if Firestore profile doc isn't created yet
      return {
        username: newUsername,
        usernameKey: newKey,
        referralCode: confirmedCode,
      };
    }
    if (String(err?.code || "").includes("permission-denied")) {
      console.warn("Firestore username transaction denied; falling back to verified backend API.", err);
      return {
        username: newUsername,
        usernameKey: newKey,
        referralCode: confirmedCode,
      };
    }
    throw err;
  }

  // Re-read Firestore document to confirm persistence when accessible
  try {
    const verifySnap = await getDoc(doc(db, "users", uid));
    if (verifySnap.exists() && verifySnap.data()?.usernameKey === newKey) {
      return {
        username: newUsername,
        usernameKey: newKey,
        referralCode: String(verifySnap.data()?.referralCode || confirmedCode),
      };
    }
  } catch {
    // non-blocking; server-side API will verify and persist
  }

  return {
    username: newUsername,
    usernameKey: newKey,
    referralCode: confirmedCode,
  };
}

export async function releaseUnusedUsernameDoc(usernameKey: string) {
  try {
    await deleteDoc(doc(db, "usernames", usernameKey));
  } catch {
    // ignore cleanup failure
  }
}
