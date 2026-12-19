import { isValidEmailFormat, normalizeLoginIdentifier } from "./autoUsers";

/**
 * Resolves a sign-in identifier (either a full email address, a built-in alias,
 * or a dynamically auto-generated first-name username like "ada.4821")
 * to its backing email address for Firebase Authentication.
 */
export async function resolveLoginEmail(rawInput: string): Promise<string> {
  const direct = normalizeLoginIdentifier(rawInput);
  if (!direct) return "";
  if (isValidEmailFormat(direct)) {
    return direct;
  }

  // Strip accidental spaces or leading "@" if typed as @ada.4821
  const cleanUsername = direct.replace(/^@+/, "").trim().toLowerCase();
  if (!cleanUsername || cleanUsername.includes("@")) {
    return direct;
  }

  try {
    const res = await fetch(`/api/auth/resolve-username/${encodeURIComponent(cleanUsername)}`);
    if (res.ok) {
      const data = await res.json();
      if (data?.found && typeof data?.email === "string" && isValidEmailFormat(data.email)) {
        return data.email.toLowerCase().trim();
      }
    }
  } catch {
    // Non-blocking fallback
  }

  return direct;
}
