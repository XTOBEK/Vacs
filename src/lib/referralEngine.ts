import type { ServiceTierId } from "./vacsTypes";

export const USERNAME_REGEX = /^[a-z0-9_]{3,20}$/;
export const LEGACY_HANDLE_REGEX = /^[a-z0-9_-]{3,20}$/;
export const REFERRAL_HANDLE_REGEX = USERNAME_REGEX;
export const REFERRAL_CODE_REGEX = /^VACS-[A-Z0-9]{6,10}$/;
export const REFERRAL_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const RESERVED_REFERRAL_HANDLES = [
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
] as const;

export const RESERVED_USERNAMES = new Set<string>(RESERVED_REFERRAL_HANDLES);

export const GENERIC_PLACEHOLDER_IDENTIFIERS = new Set<string>([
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

export const REFERRAL_COOKIE_DAYS = 30;
export const REFERRAL_STORAGE_HANDLE_KEY = "vacs_ref_handle";
export const REFERRAL_STORAGE_CODE_KEY = "vacs_ref_code";
export const REFERRAL_STORAGE_TS_KEY = "vacs_ref_timestamp";
export const MIN_REFERRAL_PAYOUT_NGN = 5000;
export const REFEREE_FIRST_DISCOUNT_PCT = 0.05;
export const ACADEMY_REFERRER_COMMISSION_PCT = 0.1;

export const HOME_CARE_COMMISSION_RATES: Record<ServiceTierId, number> = {
  TIER_1: 0.05,
  TIER_2: 0.05,
  TIER_3: 0.07,
  TIER_4: 0.07,
  TIER_5: 0.1,
};

export const CLIENT_REFERRAL_INVOICE_CREDITS_NGN: Record<ServiceTierId, number> = {
  TIER_1: 5000,
  TIER_2: 8000,
  TIER_3: 12000,
  TIER_4: 15000,
  TIER_5: 25000,
};

export type ReferralProgramType = "ACADEMY" | "HOME_CARE";
export type ReferralRewardMode = "CASH" | "INVOICE_CREDIT";
export type ReferralStatus = "PENDING_PAYMENT" | "ACTIVE" | "COMPLETED" | "VOIDED";
export type ReferralPayoutStatus = "REQUESTED" | "APPROVED" | "PAID" | "REJECTED";
export type ReferralMigrationStatus =
  | "NATIVE"
  | "MIGRATED"
  | "AMBIGUOUS_REVIEW"
  | "UNRESOLVED";

export function normalizeUsername(raw: string): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/^@+/, "");
}

export function normalizeReferralHandle(raw: string): string {
  const trimmed = String(raw || "").trim().replace(/^@+/, "");
  if (/^vacs-[a-z0-9]{6,10}$/i.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return trimmed.toLowerCase();
}

export function normalizeReferralCode(raw: string): string {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/^@+/, "");
}

export function isReferralCodeFormat(raw: string): boolean {
  return REFERRAL_CODE_REGEX.test(normalizeReferralCode(raw));
}

export function isGenericPlaceholderIdentifier(raw: string): boolean {
  const clean = String(raw || "").trim().toLowerCase();
  return !clean || GENERIC_PLACEHOLDER_IDENTIFIERS.has(clean) || clean.endsWith("@vacs-member");
}

export function validateUsernameFormat(raw: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = normalizeUsername(raw);
  if (!normalized) {
    return { valid: false, normalized, error: "Please choose a username." };
  }
  if (!USERNAME_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: "Use 3 to 20 lowercase letters, numbers, or underscores only (e.g. john_care).",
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
  if (RESERVED_USERNAMES.has(normalized)) {
    return {
      valid: false,
      normalized,
      error: `"${normalized}" is a reserved VACS name. Please pick another username.`,
    };
  }
  return { valid: true, normalized };
}

export const validateReferralHandleFormat = validateUsernameFormat;

export function generateReferralCodeCandidate(): string {
  let code = "";
  const len = 6;
  if (typeof globalThis !== "undefined" && globalThis.crypto?.getRandomValues) {
    const bytes = new Uint8Array(len);
    globalThis.crypto.getRandomValues(bytes);
    for (let i = 0; i < len; i++) {
      code += REFERRAL_CODE_ALPHABET[bytes[i] % REFERRAL_CODE_ALPHABET.length];
    }
  } else {
    for (let i = 0; i < len; i++) {
      code += REFERRAL_CODE_ALPHABET[Math.floor(Math.random() * REFERRAL_CODE_ALPHABET.length)];
    }
  }
  return `VACS-${code}`;
}

export function getRoleHandleCode(role: string): string {
  const r = String(role || "").toUpperCase();
  if (r === "CLIENT") return "cl";
  if (r === "ACADEMY_STUDENT") return "st";
  if (r === "RN") return "rn";
  if (r === "ADMIN") return "ad";
  return "cg";
}

export function maskRefereeName(fullName: string): string {
  const clean = String(fullName || "").trim();
  if (!clean) return "VACS Member";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return `${parts[0].slice(0, 12)}`;
  }
  const first = parts[0];
  const lastInitial = parts[parts.length - 1].charAt(0).toUpperCase();
  return `${first} ${lastInitial}.`;
}

export function buildReferralUrls(codeOrUsername: string, origin?: string) {
  const base =
    origin ||
    (typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "https://visitingangels.com.ng");
  const normalized = normalizeReferralHandle(codeOrUsername);
  const encoded = encodeURIComponent(normalized);
  return {
    signupUrl: `${base}/signup?ref=${encoded}`,
    landingUrl: `${base}/r/${encoded}`,
    homeCareUrl: `${base}/book?ref=${encoded}`,
    academyUrl: `${base}/academy?ref=${encoded}`,
    canonicalSignupUrl: `https://visitingangels.com.ng/signup?ref=${encoded}`,
    canonicalLandingUrl: `https://visitingangels.com.ng/r/${encoded}`,
    canonicalHomeCareUrl: `https://visitingangels.com.ng/book?ref=${encoded}`,
    canonicalAcademyUrl: `https://visitingangels.com.ng/academy?ref=${encoded}`,
  };
}

export function setStoredReferralAttribution(codeOrHandle: string) {
  if (typeof window === "undefined") return;
  const normalized = normalizeReferralHandle(codeOrHandle);
  if (!normalized || isGenericPlaceholderIdentifier(normalized)) return;
  const nowStr = String(Date.now());
  try {
    localStorage.setItem(REFERRAL_STORAGE_HANDLE_KEY, normalized);
    if (isReferralCodeFormat(normalized)) {
      localStorage.setItem(REFERRAL_STORAGE_CODE_KEY, normalized);
    }
    localStorage.setItem(REFERRAL_STORAGE_TS_KEY, nowStr);
  } catch {
    // ignore storage limits
  }
  try {
    const maxAgeSec = REFERRAL_COOKIE_DAYS * 24 * 60 * 60;
    const isHttps = typeof window !== "undefined" && window.location?.protocol === "https:";
    const sameSiteAttrs = isHttps ? "SameSite=None; Secure" : "SameSite=Lax";
    document.cookie = `${REFERRAL_STORAGE_HANDLE_KEY}=${encodeURIComponent(normalized)}; Max-Age=${maxAgeSec}; Path=/; ${sameSiteAttrs}`;
    if (isReferralCodeFormat(normalized)) {
      document.cookie = `${REFERRAL_STORAGE_CODE_KEY}=${encodeURIComponent(normalized)}; Max-Age=${maxAgeSec}; Path=/; ${sameSiteAttrs}`;
    }
    document.cookie = `${REFERRAL_STORAGE_TS_KEY}=${encodeURIComponent(nowStr)}; Max-Age=${maxAgeSec}; Path=/; ${sameSiteAttrs}`;
  } catch {
    // ignore cookie restrictions
  }
}

export function getStoredReferralAttribution(): { handle: string; code?: string; timestamp: number } | null {
  if (typeof window === "undefined") return null;
  const maxAgeMs = REFERRAL_COOKIE_DAYS * 24 * 60 * 60 * 1000;
  let handle = "";
  let code = "";
  let ts = 0;

  try {
    handle = normalizeReferralHandle(localStorage.getItem(REFERRAL_STORAGE_HANDLE_KEY) || "");
    code = normalizeReferralCode(localStorage.getItem(REFERRAL_STORAGE_CODE_KEY) || "");
    ts = Number(localStorage.getItem(REFERRAL_STORAGE_TS_KEY) || 0);
  } catch {
    // ignore
  }

  if (!handle && typeof document !== "undefined") {
    const cookies = document.cookie ? document.cookie.split(";") : [];
    for (const pair of cookies) {
      const [rawK, ...rawV] = pair.split("=");
      const k = (rawK || "").trim();
      const v = decodeURIComponent(rawV.join("=") || "").trim();
      if (k === REFERRAL_STORAGE_HANDLE_KEY) handle = normalizeReferralHandle(v);
      if (k === REFERRAL_STORAGE_TS_KEY) ts = Number(v || 0);
    }
  }

  const effective = code && isReferralCodeFormat(code) ? code : handle;
  if (!effective || isGenericPlaceholderIdentifier(effective)) return null;
  if (ts > 0 && Date.now() - ts > maxAgeMs) {
    clearStoredReferralAttribution();
    return null;
  }
  return {
    handle: effective,
    code: isReferralCodeFormat(effective) ? effective : code || undefined,
    timestamp: ts || Date.now(),
  };
}

export function clearStoredReferralAttribution() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(REFERRAL_STORAGE_HANDLE_KEY);
    localStorage.removeItem(REFERRAL_STORAGE_CODE_KEY);
    localStorage.removeItem(REFERRAL_STORAGE_TS_KEY);
  } catch {
    // ignore
  }
  try {
    document.cookie = `${REFERRAL_STORAGE_HANDLE_KEY}=; Max-Age=0; Path=/; SameSite=Lax`;
    document.cookie = `${REFERRAL_STORAGE_TS_KEY}=; Max-Age=0; Path=/; SameSite=Lax`;
  } catch {
    // ignore
  }
}

export function calculateHomeCareReferralReward(params: {
  tierId: ServiceTierId | null | undefined;
  invoiceAmountNgn: number;
  rewardMode: ReferralRewardMode;
  referrerRole?: string;
}): number {
  const tierKey: ServiceTierId =
    params.tierId && HOME_CARE_COMMISSION_RATES[params.tierId] ? params.tierId : "TIER_1";
  if (params.rewardMode === "INVOICE_CREDIT" && String(params.referrerRole || "").toUpperCase() === "CLIENT") {
    return CLIENT_REFERRAL_INVOICE_CREDITS_NGN[tierKey];
  }
  const rate = HOME_CARE_COMMISSION_RATES[tierKey] || 0.05;
  return Math.round(Math.max(0, Number(params.invoiceAmountNgn || 0)) * rate);
}

export function calculateAcademyReferralReward(tuitionPaidNgn: number, userType?: string): number {
  if (String(userType || "").toUpperCase() === "STAFF") return 0;
  const paid = Math.max(0, Number(tuitionPaidNgn || 0));
  if (paid <= 0) return 0;
  return Math.round(paid * ACADEMY_REFERRER_COMMISSION_PCT);
}
