/**
 * Safely parses a fetch Response as JSON.
 * Converts plain-text/HTML error pages (such as a hosting 404 "The page could not be found")
 * into clear, everyday messages instead of raw SyntaxError JSON crashes.
 */
export async function safeParseJson<T = any>(res: Response): Promise<T> {
  const contentType = (res.headers.get("content-type") || "").toLowerCase();
  const raw = await res.text().catch(() => "");

  if (!contentType.includes("application/json")) {
    const trimmed = raw.trim();
    if (
      res.status === 404 ||
      trimmed.startsWith("The page could not be found") ||
      trimmed.startsWith("<!DOCTYPE") ||
      trimmed.startsWith("<html")
    ) {
      throw new Error(
        "This feature could not reach the VACS server right now. Please try again later."
      );
    }
    throw new Error(
      "The server sent an unexpected reply. Please refresh the page and try again."
    );
  }

  try {
    return (raw ? JSON.parse(raw) : {}) as T;
  } catch {
    throw new Error(
      "The server sent an unreadable reply. Please refresh the page and try again."
    );
  }
}

/**
 * Returns null instead of throwing when a fetch response is not valid JSON.
 */
export async function safeTryParseJson<T = any>(res: Response): Promise<T | null> {
  try {
    return await safeParseJson<T>(res);
  } catch {
    return null;
  }
}
