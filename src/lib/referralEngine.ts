import type { ServiceTierId } from "./vacsTypes";

export const REFERRAL_HANDLE_REGEX = /^[a-z0-9-]{3,20}$/;

export const RESERVED_REFERRAL_HANDLES = [
  "admin",
  "superadmin",
  "coordinator",
  "nurse",
  "rn",
  "vacs",
  "academy",
  "login",
  "register",
  "book",
  "care",
  "support",
  "billing",
] as const;

export const REFERRAL_COOKIE_DAYS = 30;
export const REFERRAL_STORAGE_HANDLE_KEY = "vacs_ref_handle";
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

export function normalizeReferralHandle(raw: string): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/^@+/, "");
}

export function validateReferralHandleFormat(raw: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = normalizeReferralHandle(raw);
  if (!normalized) {
    return { valid: false, normalized, error: "Please enter a referral username." };
  }
  if (!REFERRAL_HANDLE_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: "Use 3 to 20 lowercase letters, numbers, or hyphens only.",
    };
  }
  if (normalized.startsWith("-") || normalized.endsWith("-")) {
    return {
      valid: false,
      normalized,
      error: "Username cannot start or end with a hyphen.",
    };
  }
  if ((RESERVED_REFERRAL_HANDLES as readonly string[]).includes(normalized)) {
    return {
      valid: false,
      normalized,
      error: `"${normalized}" is a protected VACS name. Choose another username.`,
    };
  }
  return { valid: true, normalized };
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

export function buildReferralUrls(handle: string, origin?: string) {
  const base =
    origin ||
    (typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "https://visitingangels.com.ng");
  const cleanHandle = encodeURIComponent(normalizeReferralHandle(handle));
  return {
    landingUrl: `${base}/r/${cleanHandle}`,
    homeCareUrl: `${base}/book?ref=${cleanHandle}`,
    academyUrl: `${base}/academy?ref=${cleanHandle}`,
    canonicalLandingUrl: `https://visitingangels.com.ng/r/${cleanHandle}`,
    canonicalHomeCareUrl: `https://visitingangels.com.ng/book?ref=${cleanHandle}`,
    canonicalAcademyUrl: `https://visitingangels.com.ng/academy?ref=${cleanHandle}`,
  };
}

export function setStoredReferralAttribution(handle: string) {
  if (typeof window === "undefined") return;
  const normalized = normalizeReferralHandle(handle);
  if (!normalized) return;
  const nowStr = String(Date.now());
  try {
    localStorage.setItem(REFERRAL_STORAGE_HANDLE_KEY, normalized);
    localStorage.setItem(REFERRAL_STORAGE_TS_KEY, nowStr);
  } catch {
    // ignore storage limits
  }
  try {
    const maxAgeSec = REFERRAL_COOKIE_DAYS * 24 * 60 * 60;
    document.cookie = `${REFERRAL_STORAGE_HANDLE_KEY}=${encodeURIComponent(normalized)}; Max-Age=${maxAgeSec}; Path=/; SameSite=Lax`;
    document.cookie = `${REFERRAL_STORAGE_TS_KEY}=${encodeURIComponent(nowStr)}; Max-Age=${maxAgeSec}; Path=/; SameSite=Lax`;
  } catch {
    // ignore cookie restrictions
  }
}

export function getStoredReferralAttribution(): { handle: string; timestamp: number } | null {
  if (typeof window === "undefined") return null;
  const maxAgeMs = REFERRAL_COOKIE_DAYS * 24 * 60 * 60 * 1000;
  let handle = "";
  let ts = 0;

  try {
    handle = normalizeReferralHandle(localStorage.getItem(REFERRAL_STORAGE_HANDLE_KEY) || "");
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

  if (!handle) return null;
  if (ts > 0 && Date.now() - ts > maxAgeMs) {
    clearStoredReferralAttribution();
    return null;
  }
  return { handle, timestamp: ts || Date.now() };
}

export function clearStoredReferralAttribution() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(REFERRAL_STORAGE_HANDLE_KEY);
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
