import crypto from "crypto";

export const USERNAME_REGEX_SERVER = /^[a-z0-9_]{3,20}$/;
export const REFERRAL_CODE_REGEX_SERVER = /^VACS-[A-Z0-9]{6,10}$/;
export const REFERRAL_CODE_ALPHABET_SERVER = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const RESERVED_USERNAMES_SERVER = new Set([
  "admin",
  "superadmin",
  "coordinator",
  "nurse",
  "rn",
  "hr",
  "hm",
  "headmaster",
  "vacs",
  "academy",
  "login",
  "register",
  "signup",
  "book",
  "care",
  "support",
  "billing",
  "staff",
  "client",
  "student",
  "portal",
  "portals",
  "root",
  "system",
  "null",
  "undefined",
  "user",
  "member",
  "vacs_member",
  "vacsmember",
  "vacs-member",
  "anonymous",
]);

export const GENERIC_PLACEHOLDERS_SERVER = new Set([
  "",
  "user",
  "member",
  "vacs-member",
  "vacs_member",
  "vacsmember",
  "user@vacs-member",
  "@vacs-member",
  "unknown",
  "guest",
  "null",
  "undefined",
]);

export function normalizeUsernameServer(raw: string): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/^@+/, "");
}

export function normalizeReferralCodeServer(raw: string): string {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/^@+/, "");
}

export function validateUsernameServer(raw: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = normalizeUsernameServer(raw);
  if (!normalized) {
    return { valid: false, normalized, error: "Username is required." };
  }
  if (!USERNAME_REGEX_SERVER.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: "Use 3 to 20 lowercase letters, numbers, or underscores only.",
    };
  }
  if (normalized.startsWith("_") || normalized.endsWith("_")) {
    return {
      valid: false,
      normalized,
      error: "Username cannot start or end with an underscore.",
    };
  }
  if (/^_+$/.test(normalized) || normalized.includes("__")) {
    return {
      valid: false,
      normalized,
      error: "Use single underscores between letters or numbers.",
    };
  }
  if (RESERVED_USERNAMES_SERVER.has(normalized)) {
    return {
      valid: false,
      normalized,
      error: `"${normalized}" is a reserved VACS username.`,
    };
  }
  return { valid: true, normalized };
}

export function isGenericUsernameValue(raw?: string | null): boolean {
  const lower = String(raw || "").trim().toLowerCase().replace(/^@+/, "");
  return (
    GENERIC_PLACEHOLDERS_SERVER.has(lower) ||
    lower.endsWith("@vacs-member") ||
    lower === "vacs-member"
  );
}

export function generateUniqueReferralCode(usedCodes: Set<string>): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    const bytes = crypto.randomBytes(6);
    let body = "";
    for (let i = 0; i < 6; i++) {
      body += REFERRAL_CODE_ALPHABET_SERVER[bytes[i] % REFERRAL_CODE_ALPHABET_SERVER.length];
    }
    const candidate = `VACS-${body}`;
    if (!usedCodes.has(candidate)) {
      usedCodes.add(candidate);
      return candidate;
    }
  }
  const fallback = `VACS-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  usedCodes.add(fallback);
  return fallback;
}

export interface LegacyMemberRecord {
  uid: string;
  email?: string;
  fullName?: string;
  role?: string;
  username?: string | null;
  usernameKey?: string | null;
  referralHandle?: string | null;
  previousHandles?: string[];
  referralCode?: string | null;
  referredByUid?: string | null;
  referredByCode?: string | null;
  referredByHandle?: string | null;
  referralMigrationStatus?: string | null;
  usernameSetupRequired?: boolean;
  legacyReferralSnapshot?: Record<string, any> | null;
}

export interface PlannedMemberMigration {
  uid: string;
  email: string;
  fullName: string;
  role: string;
  action: "ALREADY_MIGRATED" | "UPDATE_REQUIRED";
  nextUsername: string;
  nextUsernameKey: string;
  usernameSetupRequired: boolean;
  usernameChanged: boolean;
  nextReferralCode: string;
  referralCodeGenerated: boolean;
  nextReferredByUid: string | null;
  nextReferredByCode: string | null;
  migrationStatus: "NATIVE" | "MIGRATED" | "AMBIGUOUS_REVIEW" | "UNRESOLVED";
  flags: string[];
  legacySnapshot: Record<string, any>;
}

export interface MigrationDryRunReport {
  generatedAtIso: string;
  dryRunHash: string;
  summary: {
    totalMembers: number;
    alreadyClean: number;
    membersNeedingUpdate: number;
    referralCodesToGenerate: number;
    temporaryUsernamesToAssign: number;
    referralsResolvedToUid: number;
    ambiguousReferralsFlagged: number;
    unresolvedReferralsFlagged: number;
    genericPlaceholderAccountsDetected: number;
  };
  items: PlannedMemberMigration[];
}

function buildDeterministicTempUsername(uid: string, fullName: string, usedKeys: Set<string>): string {
  const safeNamePrefix = normalizeUsernameServer(fullName.split(/\s+/)[0] || "")
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 6);
  const uidSuffix = normalizeUsernameServer(uid).replace(/[^a-z0-9]/g, "").slice(-6) || "0001";
  const basePrefix = safeNamePrefix.length >= 2 ? safeNamePrefix : "member";
  let candidate = `${basePrefix}_${uidSuffix}`.slice(0, 20);
  if (!validateUsernameServer(candidate).valid || usedKeys.has(candidate)) {
    const hash = crypto.createHash("sha256").update(uid).digest("hex").slice(0, 8);
    candidate = `vacs_${hash}`.slice(0, 20);
  }
  let counter = 1;
  while (usedKeys.has(candidate) || !validateUsernameServer(candidate).valid) {
    candidate = `vacs_${crypto
      .createHash("sha256")
      .update(`${uid}:${counter}`)
      .digest("hex")
      .slice(0, 8)}`.slice(0, 20);
    counter++;
  }
  usedKeys.add(candidate);
  return candidate;
}

/**
 * Pure, idempotent legacy referral & identity migration planner.
 * Never mutates input; never guesses ambiguous or unresolved referral strings.
 */
export function planLegacyReferralMigration(records: LegacyMemberRecord[]): MigrationDryRunReport {
  const usedUsernames = new Set<string>();
  const usedReferralCodes = new Set<string>();

  // First pass: register existing valid unique referral codes & non-generic usernames
  const identifierToUids = new Map<string, Set<string>>();
  const registerLookup = (rawKey: string | null | undefined, uid: string) => {
    const raw = String(rawKey || "").trim();
    if (!raw || isGenericUsernameValue(raw)) return;
    const lower = raw.toLowerCase().replace(/^@+/, "");
    if (!identifierToUids.has(lower)) identifierToUids.set(lower, new Set());
    identifierToUids.get(lower)!.add(uid);
  };

  for (const rec of records) {
    const existingCode = normalizeReferralCodeServer(rec.referralCode || "");
    if (REFERRAL_CODE_REGEX_SERVER.test(existingCode) && !usedReferralCodes.has(existingCode)) {
      usedReferralCodes.add(existingCode);
      registerLookup(existingCode, rec.uid);
    }

    const existingKey = normalizeUsernameServer(rec.usernameKey || rec.username || "");
    if (
      existingKey &&
      !isGenericUsernameValue(existingKey) &&
      validateUsernameServer(existingKey).valid &&
      !usedUsernames.has(existingKey)
    ) {
      usedUsernames.add(existingKey);
    }

    registerLookup(rec.username, rec.uid);
    registerLookup(rec.usernameKey, rec.uid);
    registerLookup(rec.referralHandle, rec.uid);
    for (const prev of rec.previousHandles || []) {
      registerLookup(prev, rec.uid);
    }
  }

  // Second pass: plan updates cleanly and idempotently
  const usedInPassUsernames = new Set<string>();
  const items: PlannedMemberMigration[] = [];

  let alreadyClean = 0;
  let membersNeedingUpdate = 0;
  let referralCodesToGenerate = 0;
  let temporaryUsernamesToAssign = 0;
  let referralsResolvedToUid = 0;
  let ambiguousReferralsFlagged = 0;
  let unresolvedReferralsFlagged = 0;
  let genericPlaceholderAccountsDetected = 0;

  for (const rec of records) {
    const flags: string[] = [];
    const legacySnapshot: Record<string, any> = rec.legacyReferralSnapshot || {
      username: rec.username || null,
      referralHandle: rec.referralHandle || null,
      referralCode: rec.referralCode || null,
      referredByUid: rec.referredByUid || null,
      referredByHandle: rec.referredByHandle || null,
      referredByCode: rec.referredByCode || null,
    };

    // 1. Referral code (permanent independent identifier)
    const curCode = normalizeReferralCodeServer(rec.referralCode || "");
    let nextReferralCode = curCode;
    let referralCodeGenerated = false;
    if (!REFERRAL_CODE_REGEX_SERVER.test(curCode)) {
      nextReferralCode = generateUniqueReferralCode(usedReferralCodes);
      referralCodeGenerated = true;
      referralCodesToGenerate++;
      flags.push("GENERATED_REFERRAL_CODE");
    }

    // 2. Username & usernameKey
    const rawCandidate = normalizeUsernameServer(
      rec.usernameKey ||
        rec.username ||
        (rec.referralHandle && !String(rec.referralHandle).startsWith("vacs-")
          ? rec.referralHandle
          : "")
    );
    const hasGeneric =
      Boolean(rec.username && isGenericUsernameValue(rec.username)) ||
      Boolean(rec.referralHandle && isGenericUsernameValue(rec.referralHandle));
    if (hasGeneric) {
      genericPlaceholderAccountsDetected++;
      flags.push("HAD_GENERIC_PLACEHOLDER");
    }

    let nextUsername = "";
    let usernameSetupRequired = Boolean(rec.usernameSetupRequired);
    let usernameChanged = false;

    if (
      rawCandidate &&
      !isGenericUsernameValue(rawCandidate) &&
      validateUsernameServer(rawCandidate).valid &&
      !usedInPassUsernames.has(rawCandidate)
    ) {
      nextUsername = rawCandidate;
      usedInPassUsernames.add(nextUsername);
    } else {
      // Assign collision-free temporary unique username & require member to customize
      const reservedUnion = new Set<string>([...usedUsernames, ...usedInPassUsernames]);
      nextUsername = buildDeterministicTempUsername(
        rec.uid,
        rec.fullName || rec.email || "",
        reservedUnion
      );
      usedInPassUsernames.add(nextUsername);
      usedUsernames.add(nextUsername);
      usernameSetupRequired = true;
      usernameChanged = true;
      temporaryUsernamesToAssign++;
      flags.push("ASSIGNED_TEMP_USERNAME");
    }

    if (rec.usernameKey !== nextUsername || rec.username !== nextUsername) {
      usernameChanged = true;
    }

    // 3. Referral Attribution Resolution (NEVER guess!)
    let nextReferredByUid: string | null = rec.referredByUid ? String(rec.referredByUid).trim() : null;
    let nextReferredByCode: string | null = rec.referredByCode
      ? String(rec.referredByCode).trim()
      : rec.referredByHandle
        ? String(rec.referredByHandle).trim()
        : null;
    let migrationStatus: PlannedMemberMigration["migrationStatus"] =
      rec.referralMigrationStatus === "NATIVE" ||
      rec.referralMigrationStatus === "MIGRATED" ||
      rec.referralMigrationStatus === "AMBIGUOUS_REVIEW" ||
      rec.referralMigrationStatus === "UNRESOLVED"
        ? rec.referralMigrationStatus
        : "MIGRATED";

    if (nextReferredByUid) {
      if (nextReferredByUid === rec.uid) {
        nextReferredByUid = null;
        migrationStatus = "UNRESOLVED";
        unresolvedReferralsFlagged++;
        flags.push("SELF_REFERRAL_CLEARED");
      } else if (migrationStatus !== "NATIVE") {
        migrationStatus = "MIGRATED";
      }
    } else if (rec.referralMigrationStatus === "AMBIGUOUS_REVIEW") {
      migrationStatus = "AMBIGUOUS_REVIEW";
      ambiguousReferralsFlagged++;
      flags.push("PRESERVED_AMBIGUOUS_REVIEW");
    } else if (rec.referralMigrationStatus === "UNRESOLVED") {
      migrationStatus = "UNRESOLVED";
      unresolvedReferralsFlagged++;
      flags.push("PRESERVED_UNRESOLVED");
    } else if (nextReferredByCode) {
      if (isGenericUsernameValue(nextReferredByCode)) {
        ambiguousReferralsFlagged++;
        migrationStatus = "AMBIGUOUS_REVIEW";
        flags.push("GENERIC_REFERRER_NEEDS_REVIEW");
      } else {
        const lookupKey = nextReferredByCode.toLowerCase().replace(/^@+/, "");
        const matchedUids = Array.from(identifierToUids.get(lookupKey) || []).filter(
          (id) => id !== rec.uid
        );
        if (matchedUids.length === 1) {
          nextReferredByUid = matchedUids[0];
          const targetRec = records.find((r) => r.uid === matchedUids[0]);
          if (targetRec?.referralCode && REFERRAL_CODE_REGEX_SERVER.test(targetRec.referralCode)) {
            nextReferredByCode = targetRec.referralCode;
          }
          migrationStatus = "MIGRATED";
          referralsResolvedToUid++;
          flags.push("RESOLVED_REFERRER_UID");
        } else if (matchedUids.length > 1) {
          ambiguousReferralsFlagged++;
          migrationStatus = "AMBIGUOUS_REVIEW";
          flags.push(`AMBIGUOUS_MATCHES:${matchedUids.length}`);
        } else {
          unresolvedReferralsFlagged++;
          migrationStatus = "UNRESOLVED";
          flags.push("UNRESOLVED_REFERRER_IDENTIFIER");
        }
      }
    }

    const needsUpdate =
      referralCodeGenerated ||
      usernameChanged ||
      nextReferredByUid !== (rec.referredByUid || null) ||
      Boolean(usernameSetupRequired) !== Boolean(rec.usernameSetupRequired) ||
      migrationStatus !== (rec.referralMigrationStatus || "MIGRATED");

    if (needsUpdate) {
      membersNeedingUpdate++;
    } else {
      alreadyClean++;
    }

    items.push({
      uid: rec.uid,
      email: rec.email || "",
      fullName: rec.fullName || "",
      role: rec.role || "CAREGIVER",
      action: needsUpdate ? "UPDATE_REQUIRED" : "ALREADY_MIGRATED",
      nextUsername,
      nextUsernameKey: nextUsername,
      usernameSetupRequired,
      usernameChanged,
      nextReferralCode,
      referralCodeGenerated,
      nextReferredByUid,
      nextReferredByCode,
      migrationStatus,
      flags,
      legacySnapshot,
    });
  }

  const digestInput = JSON.stringify(
    items.map((i) => ({
      uid: i.uid,
      u: i.nextUsernameKey,
      c: i.nextReferralCode,
      r: i.nextReferredByUid,
      s: i.migrationStatus,
    }))
  );
  const dryRunHash = crypto.createHash("sha256").update(digestInput).digest("hex").slice(0, 16);

  return {
    generatedAtIso: new Date().toISOString(),
    dryRunHash,
    summary: {
      totalMembers: records.length,
      alreadyClean,
      membersNeedingUpdate,
      referralCodesToGenerate,
      temporaryUsernamesToAssign,
      referralsResolvedToUid,
      ambiguousReferralsFlagged,
      unresolvedReferralsFlagged,
      genericPlaceholderAccountsDetected,
    },
    items,
  };
}
