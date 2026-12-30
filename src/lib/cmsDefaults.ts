export const VACS_CANONICAL_BRANDING = {
  name: "Visiting Angels Caregivers Solutions",
  shortName: "VACS",
  tagline: "Structured, supervised non-medical home care and daily living support across Nigeria.",
  primaryColor: "#212E61",
  secondaryColor: "#CEA663",
};

export const VACS_CANONICAL_CONTACT = {
  phone: "+234 806 214 6613",
  emergency: "+234 806 214 6613",
  email: "info@visitingangels.com.ng",
  address:
    "Unit #1, FXHH+8X5, Ogbosisi Road / Umuguma Road corridor, New Owerri, Imo State, 460281, Nigeria",
  mapsUrl: "",
};

const LEGACY_PHONE_PLACEHOLDERS = new Set([
  "+234 800 VACS CARE",
  "+234 900 EMERGENCY",
  "+234 800 000 0000",
  "+234 803 000 0000",
  "+234 (0) 803 000 0000",
  "+1 857 578 2207",
]);

const LEGACY_EMAIL_PLACEHOLDERS = new Set([
  "ops@vacscare.com",
  "v.ade@vacscare.com",
  "admissions@visitingangels.com.ng",
]);

const LEGACY_ADDRESS_PLACEHOLDERS = new Set([
  "Owerri & Lagos Regional Hubs, Nigeria",
  "HQ: Owerri, Imo State, Nigeria",
  "Owerri, Imo State, Nigeria",
  "Owerri Municipal",
  "Our Service Area",
]);

const LEGACY_LANDING_TITLES = new Set([
  "Dignified Clinical Home Care",
  "Safe, Dignified Home Care",
  "Dependable Home Care in Owerri",
  "Dependable Home Care in Owerri—",
  "Dependable Home Care in Owerri—Without Leaving Familiar Surroundings",
]);

const LEGACY_LANDING_SUBTITLES = new Set([
  "Professional home care supervised by Registered Nurses, with verified caregivers and live family updates.",
  "VACS delivers supervised non-medical home care, ensuring peace of mind through RN Supervisor oversight and trained caregivers.",
]);

const LEGACY_ABOUT_TAGLINES = new Set([
  "Raising the Standard of Non-Medical & Nurse-Supervised Home Care",
]);

const LEGACY_ABOUT_DESCRIPTIONS = new Set([
  "VACS connects families with trained, background-verified caregivers supervised by experienced Registered Nurses across our branches.",
]);

const cleanNonPlaceholder = (
  val: unknown,
  legacySet: Set<string>,
  fallback: string
): string => {
  if (typeof val !== "string") return fallback;
  const trimmed = val.trim();
  if (!trimmed || legacySet.has(trimmed)) return fallback;
  return trimmed;
};

export function sanitizeCmsBranding(raw?: any) {
  return {
    name:
      typeof raw?.name === "string" && raw.name.trim()
        ? raw.name.trim()
        : VACS_CANONICAL_BRANDING.name,
    tagline: cleanNonPlaceholder(
      raw?.tagline,
      new Set(["Safe. Dignified. Accountable Home Care.", "Safe, Dignified & Accountable Home Care."]),
      VACS_CANONICAL_BRANDING.tagline
    ),
    logoUrl: typeof raw?.logoUrl === "string" ? raw.logoUrl.trim() : "",
  };
}

export function sanitizeCmsContact(raw?: any) {
  const phone = cleanNonPlaceholder(
    raw?.phone || raw?.primary_phone,
    LEGACY_PHONE_PLACEHOLDERS,
    VACS_CANONICAL_CONTACT.phone
  );
  const emergency = cleanNonPlaceholder(
    raw?.emergency || raw?.emergency_phone,
    LEGACY_PHONE_PLACEHOLDERS,
    phone
  );
  const email = cleanNonPlaceholder(
    raw?.email || raw?.general_email,
    LEGACY_EMAIL_PLACEHOLDERS,
    VACS_CANONICAL_CONTACT.email
  );
  const address = cleanNonPlaceholder(
    raw?.address || raw?.physical_address,
    LEGACY_ADDRESS_PLACEHOLDERS,
    VACS_CANONICAL_CONTACT.address
  );
  return {
    phone,
    emergency,
    email,
    address,
    mapsUrl: typeof raw?.mapsUrl === "string" ? raw.mapsUrl.trim() : "",
    instagramUrl: typeof raw?.instagramUrl === "string" ? raw.instagramUrl.trim() : "",
    linkedinUrl: typeof raw?.linkedinUrl === "string" ? raw.linkedinUrl.trim() : "",
    twitterUrl: typeof raw?.twitterUrl === "string" ? raw.twitterUrl.trim() : "",
  };
}

export function sanitizeCmsLanding(raw?: any) {
  const rawTitle = raw?.heroTitle || raw?.hero_title;
  const heroTitle = cleanNonPlaceholder(rawTitle, LEGACY_LANDING_TITLES, "");
  const rawDesc = raw?.heroDescription || raw?.hero_subtitle;
  const heroDescription = cleanNonPlaceholder(
    rawDesc,
    LEGACY_LANDING_SUBTITLES,
    "We send trained non-medical caregivers to support older adults and busy families with daily routines, safe movement, errands, and steady peace of mind."
  );
  return {
    heroBadge: typeof raw?.heroBadge === "string" ? raw.heroBadge.trim() : "Non-Medical Home Care",
    heroTitle,
    heroDescription,
    stat1Value: typeof raw?.stat1Value === "string" ? raw.stat1Value.trim() : "Owerri HQ",
    stat1Label: typeof raw?.stat1Label === "string" ? raw.stat1Label.trim() : "Serving Nigeria",
    heroImage: typeof raw?.heroImage === "string" ? raw.heroImage.trim() : "",
  };
}

export function sanitizeCmsAbout(raw?: any) {
  const rawTagline = raw?.tagline || raw?.hero_subtitle;
  const rawTitle = raw?.title || raw?.hero_title;
  const rawDesc = raw?.description || raw?.missionText || raw?.mission_statement;
  return {
    tagline: cleanNonPlaceholder(rawTagline, LEGACY_ABOUT_TAGLINES, "The VACS Standard"),
    title: cleanNonPlaceholder(
      rawTitle,
      new Set(["About Visiting Angels Caregivers Solutions"]),
      "Warm, Trusted Non-Medical Home Care Across Nigeria"
    ),
    description: cleanNonPlaceholder(
      rawDesc,
      LEGACY_ABOUT_DESCRIPTIONS,
      "Trained non-medical caregivers and RN Supervisors work together to keep your loved ones safe and comfortable at home."
    ),
    missionText: cleanNonPlaceholder(
      raw?.missionText || raw?.mission_statement,
      new Set(["To keep every loved one safe, respected, and cared for at home.", ...LEGACY_ABOUT_DESCRIPTIONS]),
      "Give every family peace of mind through kind, structured non-medical home care and attentive quality supervision."
    ),
    integrityText: cleanNonPlaceholder(
      raw?.integrityText,
      new Set([]),
      "Every daily activity log and wellness observation is time-stamped and checked for quality and safety."
    ),
    bannerUrl: typeof raw?.bannerUrl === "string" ? raw.bannerUrl.trim() : "",
  };
}
