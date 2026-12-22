export type SocialPlatformId =
  | "facebook"
  | "instagram"
  | "tiktok"
  | "x"
  | "youtube"
  | "linkedin"
  | "whatsapp"
  | "threads"
  | "pinterest"
  | "snapchat"
  | "telegram"
  | "custom";

export interface SocialPlatformPreset {
  id: SocialPlatformId;
  name: string;
  placeholderUrl: string;
  brandColor: string;
  domainHints: string[];
}

export interface SocialMediaAccount {
  id: string;
  platform: SocialPlatformId;
  label: string;
  handle: string;
  url: string;
  enabled: boolean;
  displayOrder: number;
  updatedAt?: string;
}

export interface PublicSocialMediaAccount {
  id: string;
  platform: SocialPlatformId;
  label: string;
  handle: string;
  url: string;
  displayOrder: number;
}

export interface PublicSocialMediaDoc {
  accounts: PublicSocialMediaAccount[];
  updatedAt: string;
}

export interface AdminSocialMediaDoc {
  accounts: SocialMediaAccount[];
  updatedAt: string;
  updatedByEmail: string;
  updatedByName?: string;
}

export const SOCIAL_PLATFORM_PRESETS: SocialPlatformPreset[] = [
  {
    id: "facebook",
    name: "Facebook",
    placeholderUrl: "https://facebook.com/yourpage",
    brandColor: "#1877F2",
    domainHints: ["facebook.com", "fb.com"],
  },
  {
    id: "instagram",
    name: "Instagram",
    placeholderUrl: "https://instagram.com/yourhandle",
    brandColor: "#E4405F",
    domainHints: ["instagram.com"],
  },
  {
    id: "tiktok",
    name: "TikTok",
    placeholderUrl: "https://tiktok.com/@yourhandle",
    brandColor: "#111827",
    domainHints: ["tiktok.com"],
  },
  {
    id: "x",
    name: "X (Twitter)",
    placeholderUrl: "https://x.com/yourhandle",
    brandColor: "#111827",
    domainHints: ["x.com", "twitter.com"],
  },
  {
    id: "youtube",
    name: "YouTube",
    placeholderUrl: "https://youtube.com/@yourchannel",
    brandColor: "#FF0000",
    domainHints: ["youtube.com", "youtu.be"],
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    placeholderUrl: "https://linkedin.com/company/yourcompany",
    brandColor: "#0A66C2",
    domainHints: ["linkedin.com"],
  },
  {
    id: "whatsapp",
    name: "WhatsApp",
    placeholderUrl: "https://wa.me/2348062146613",
    brandColor: "#25D366",
    domainHints: ["wa.me", "whatsapp.com", "chat.whatsapp.com"],
  },
  {
    id: "threads",
    name: "Threads",
    placeholderUrl: "https://threads.net/@yourhandle",
    brandColor: "#111827",
    domainHints: ["threads.net", "threads.com"],
  },
  {
    id: "pinterest",
    name: "Pinterest",
    placeholderUrl: "https://pinterest.com/yourprofile",
    brandColor: "#E60023",
    domainHints: ["pinterest.com", "pin.it"],
  },
  {
    id: "snapchat",
    name: "Snapchat",
    placeholderUrl: "https://snapchat.com/add/yourhandle",
    brandColor: "#FFFC00",
    domainHints: ["snapchat.com"],
  },
  {
    id: "telegram",
    name: "Telegram",
    placeholderUrl: "https://t.me/yourchannel",
    brandColor: "#26A5E4",
    domainHints: ["t.me", "telegram.me"],
  },
  {
    id: "custom",
    name: "Other Social Link",
    placeholderUrl: "https://example.com/profile",
    brandColor: "#212E61",
    domainHints: [],
  },
];

// Default public social links MUST remain empty until Super Admin explicitly saves active accounts.
export const DEFAULT_SOCIAL_MEDIA_ACCOUNTS: SocialMediaAccount[] = [];

export function getPresetById(id: string): SocialPlatformPreset {
  const clean = String(id || "custom").toLowerCase().trim() as SocialPlatformId;
  return (
    SOCIAL_PLATFORM_PRESETS.find((p) => p.id === clean) ||
    SOCIAL_PLATFORM_PRESETS[SOCIAL_PLATFORM_PRESETS.length - 1]
  );
}

export function normalizeSocialUrl(raw: string): string {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return "";
  return `https://${trimmed}`;
}

export function validateSocialAccountInput(input: {
  platform: SocialPlatformId;
  label: string;
  url: string;
}): string | null {
  const label = String(input.label || "").trim();
  if (!label) {
    return "Please enter a clear display name for this social account.";
  }
  const rawUrl = String(input.url || "").trim();
  if (!rawUrl) {
    return "Please enter the full website link (starting with https://).";
  }
  const normalized = normalizeSocialUrl(rawUrl);
  if (!normalized) {
    return "This link format is not safe. Please enter a normal website address starting with https://.";
  }
  try {
    const parsed = new URL(normalized);
    if (!["https:", "http:"].includes(parsed.protocol)) {
      return "Links must start with https:// or http://.";
    }
    if (!parsed.hostname || !parsed.hostname.includes(".")) {
      return "Please enter a complete web address (for example, https://instagram.com/yourpage).";
    }
    return null;
  } catch {
    return "Please enter a valid web address (for example, https://facebook.com/yourpage).";
  }
}

export function buildPublicSocialMediaList(raw: unknown): PublicSocialMediaAccount[] {
  if (!Array.isArray(raw)) return [];
  const valid: PublicSocialMediaAccount[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    if (rec.enabled === false) continue;
    const url = normalizeSocialUrl(String(rec.url || ""));
    if (!url || !/^https?:\/\/[^/\s]+\.[^/\s]+/i.test(url)) continue;
    const platformRaw = String(rec.platform || "custom").toLowerCase().trim() as SocialPlatformId;
    const preset = getPresetById(platformRaw);
    const label = String(rec.label || preset.name).trim().slice(0, 80);
    const handle = String(rec.handle || "").trim().slice(0, 80);
    const displayOrder = Number.isFinite(Number(rec.displayOrder))
      ? Number(rec.displayOrder)
      : valid.length + 1;
    valid.push({
      id: String(rec.id || `${preset.id}-${valid.length + 1}`).slice(0, 80),
      platform: preset.id,
      label: label || preset.name,
      handle,
      url,
      displayOrder,
    });
  }
  return valid.sort((a, b) => a.displayOrder - b.displayOrder);
}

export function sanitizePublicSocialMediaDoc(
  accounts: SocialMediaAccount[],
  updatedAtIso = new Date().toISOString()
): PublicSocialMediaDoc {
  return {
    accounts: buildPublicSocialMediaList(accounts.filter((a) => a.enabled)),
    updatedAt: updatedAtIso,
  };
}
