// Strict Nigeria Time (Africa/Lagos, West Africa Time, UTC+1) & Anti-Tampering Anchor

export const NIGERIA_TIMEZONE = "Africa/Lagos";
export const WAT_UTC_OFFSET_MS = 60 * 60 * 1000; // WAT is always UTC+1 (no DST)

type SyncSource = "WORLD_CLOCK" | "SERVER_CLOCK" | "LOCAL_ANCHORED";

interface WatSyncState {
  anchorServerMs: number;
  anchorPerfMs: number;
  source: SyncSource;
  syncedAtIso: string;
}

const getPerfNow = (): number =>
  typeof performance !== "undefined" ? performance.now() : Date.now();

let syncState: WatSyncState = {
  anchorServerMs: Date.now(),
  anchorPerfMs: getPerfNow(),
  source: "LOCAL_ANCHORED",
  syncedAtIso: new Date().toISOString(),
};

let syncPromise: Promise<WatSyncState> | null = null;
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

export function subscribeWatSync(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/**
 * Synchronizes with server / world Nigeria time once and locks elapsed intervals
 * to monotonic performance.now() so tampering with the local OS clock mid-shift
 * cannot spoof shift start, elapsed duration, or end timestamps.
 */
export async function syncNigeriaWorldTime(force = false): Promise<WatSyncState> {
  if (syncPromise && !force) return syncPromise;

  syncPromise = (async () => {
    // 1. Primary: VACS server endpoint (/api/wat-time)
    try {
      const resp = await fetch("/api/wat-time", { cache: "no-store" });
      if (resp.ok) {
        const data = await resp.json();
        if (typeof data?.serverEpochMs === "number") {
          syncState = {
            anchorServerMs: data.serverEpochMs,
            anchorPerfMs: getPerfNow(),
            source: "SERVER_CLOCK",
            syncedAtIso: new Date(data.serverEpochMs).toISOString(),
          };
          notifyListeners();
          return syncState;
        }
      }
    } catch {
      // fallback to public world clock or local anchor
    }

    // 2. Secondary: WorldTimeAPI Africa/Lagos (best-effort)
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const resp = await fetch(
        "https://worldtimeapi.org/api/timezone/Africa/Lagos",
        { signal: controller.signal, cache: "no-store" }
      );
      clearTimeout(timeout);
      if (resp.ok) {
        const data = await resp.json();
        const unixMs =
          typeof data?.unixtime === "number"
            ? data.unixtime * 1000
            : Date.parse(data?.datetime || "");
        if (!Number.isNaN(unixMs) && unixMs > 0) {
          syncState = {
            anchorServerMs: unixMs,
            anchorPerfMs: getPerfNow(),
            source: "WORLD_CLOCK",
            syncedAtIso: new Date(unixMs).toISOString(),
          };
          notifyListeners();
          return syncState;
        }
      }
    } catch {
      // fallback to monotonic local anchor
    }

    notifyListeners();
    return syncState;
  })();

  try {
    return await syncPromise;
  } finally {
    syncPromise = null;
  }
}

export function getWatNowMs(): number {
  const delta = Math.max(0, getPerfNow() - syncState.anchorPerfMs);
  return syncState.anchorServerMs + delta;
}

export function getWatNowIso(): string {
  return new Date(getWatNowMs()).toISOString();
}

export function getWatSyncStatus(): {
  source: SyncSource;
  label: string;
  syncedAtIso: string;
} {
  if (syncState.source === "WORLD_CLOCK") {
    return {
      source: "WORLD_CLOCK",
      label: "Nigeria World Time Synced",
      syncedAtIso: syncState.syncedAtIso,
    };
  }
  if (syncState.source === "SERVER_CLOCK") {
    return {
      source: "SERVER_CLOCK",
      label: "VACS Server WAT Synced",
      syncedAtIso: syncState.syncedAtIso,
    };
  }
  return {
    source: "LOCAL_ANCHORED",
    label: "WAT Clock Anchored",
    syncedAtIso: syncState.syncedAtIso,
  };
}

function toEpochMs(input?: number | string | Date | null): number {
  if (input === undefined || input === null) return getWatNowMs();
  if (typeof input === "number") return input;
  if (input instanceof Date) return input.getTime();
  const parsed = Date.parse(input);
  return Number.isNaN(parsed) ? getWatNowMs() : parsed;
}

export function formatWatTime(
  input?: number | string | Date | null,
  includeSeconds = true
): string {
  const ms = toEpochMs(input);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: NIGERIA_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    second: includeSeconds ? "2-digit" : undefined,
    hour12: true,
  }).formatToParts(new Date(ms));

  const getPart = (t: string) => parts.find((p) => p.type === t)?.value || "";
  const hh = getPart("hour").padStart(2, "0");
  const mm = getPart("minute").padStart(2, "0");
  const ss = getPart("second").padStart(2, "0");
  const period = (getPart("dayPeriod") || "AM").toUpperCase();

  return includeSeconds
    ? `${hh}:${mm}:${ss} ${period} WAT`
    : `${hh}:${mm} ${period} WAT`;
}

/**
 * Formats a schedule time string (e.g., "08:00", "16:00", or ISO) into 12-hour AM/PM.
 */
export function formatWatScheduleSlot(
  raw?: string | null,
  includeWatSuffix = false
): string {
  const value = (raw || "08:00").trim();
  if (value.includes("T") || value.length > 8) {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) {
      const full = formatWatTime(parsed, false);
      return includeWatSuffix ? full : full.replace(/\s+WAT$/, "");
    }
  }
  const match = value.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i);
  if (!match) return includeWatSuffix ? `${value} WAT` : value;
  let hour = Number(match[1]);
  const minute = match[2];
  const explicitPeriod = match[3]?.toUpperCase();
  let period = explicitPeriod || (hour >= 12 ? "PM" : "AM");
  if (!explicitPeriod) {
    hour = hour % 12;
    if (hour === 0) hour = 12;
  } else {
    if (hour === 0) hour = 12;
    if (hour > 12) hour = hour % 12;
  }
  const base = `${String(hour).padStart(2, "0")}:${minute} ${period}`;
  return includeWatSuffix ? `${base} WAT` : base;
}

export function formatWatScheduleRange(
  startRaw?: string | null,
  endRaw?: string | null
): string {
  const startLabel = formatWatScheduleSlot(startRaw || "08:00", false);
  const endLabel = formatWatScheduleSlot(endRaw || "16:00", false);
  return `${startLabel} to ${endLabel} WAT`;
}

export function formatWatDate(input?: number | string | Date | null): string {
  const ms = toEpochMs(input);
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: NIGERIA_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(ms));
}

export function formatWatDateTime(input?: number | string | Date | null): string {
  return `${formatWatDate(input)} · ${formatWatTime(input, false)}`;
}

export function getWatDateKey(input?: number | string | Date | null): string {
  const ms = toEpochMs(input);
  const lagos = new Date(ms + WAT_UTC_OFFSET_MS);
  const y = lagos.getUTCFullYear();
  const m = String(lagos.getUTCMonth() + 1).padStart(2, "0");
  const d = String(lagos.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Computes exact 12:00 PM WAT (11:00 UTC) boundaries regardless of device timezone.
 */
export function getWatLastNoonBoundaryMs(nowMs = getWatNowMs()): number {
  const lagos = new Date(nowMs + WAT_UTC_OFFSET_MS);
  const noonUtcToday =
    Date.UTC(
      lagos.getUTCFullYear(),
      lagos.getUTCMonth(),
      lagos.getUTCDate(),
      12,
      0,
      0,
      0
    ) - WAT_UTC_OFFSET_MS;

  if (nowMs >= noonUtcToday) return noonUtcToday;
  return noonUtcToday - 24 * 60 * 60 * 1000;
}

export function getWatNextNoonBoundaryMs(nowMs = getWatNowMs()): number {
  const lagos = new Date(nowMs + WAT_UTC_OFFSET_MS);
  const noonUtcToday =
    Date.UTC(
      lagos.getUTCFullYear(),
      lagos.getUTCMonth(),
      lagos.getUTCDate(),
      12,
      0,
      0,
      0
    ) - WAT_UTC_OFFSET_MS;

  if (nowMs < noonUtcToday) return noonUtcToday;
  return noonUtcToday + 24 * 60 * 60 * 1000;
}

export function formatHmsDuration(totalMs: number): string {
  const totalSec = Math.max(0, Math.floor(totalMs / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatHmLabel(totalMins: number): string {
  const safe = Math.max(0, Math.round(totalMins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/**
 * Parses a "HH:mm" schedule string + optional "YYYY-MM-DD" date in Africa/Lagos (WAT)
 * into a UTC epoch millisecond timestamp.
 */
export function parseWatScheduleMs(
  dateKey: string,
  hhmm: string
): number | null {
  const [yStr, mStr, dStr] = (dateKey || "").split("-");
  const [hStr, minStr] = (hhmm || "").split(":");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const h = Number(hStr);
  const min = Number(minStr);
  if ([y, m, d, h, min].some((n) => Number.isNaN(n))) return null;
  return Date.UTC(y, m - 1, d, h, min, 0, 0) - WAT_UTC_OFFSET_MS;
}

export interface ShiftTimingEvaluation {
  scheduledStartMs: number;
  scheduledEndMs: number;
  scheduledDurationMins: number;
  maxDurationMins: number;
  maxAllowedEndMs: number;
  handoverGraceMins: number;
  clockInMs: number | null;
  totalBreakMs: number;
  isOnBreak: boolean;
  activeElapsedMs: number;
  remainingScheduledMs: number;
  isEarlyExit: boolean;
  shortfallMins: number;
  isWindowReached: boolean;
  isApproachingMaxDuration: boolean;
  isMaxDurationReached: boolean;
  isGraceExceeded: boolean;
  overtimeMins: number;
  cappedPayableMins: number;
  overtimeApproved: boolean;
  earlyReleaseApproved: boolean;
}

export function evaluateShiftTiming(
  shift: any,
  watNowMs = getWatNowMs(),
  fallbackClockInIso?: string
): ShiftTimingEvaluation {
  const MAX_SHIFT_MINS = 720;
  const dateKey = shift?.date || getWatDateKey(watNowMs);
  const startStr = shift?.startTime || "08:00";
  const endStr = shift?.endTime || "16:00";

  let scheduledStartMs =
    parseWatScheduleMs(dateKey, startStr) ?? watNowMs - 2 * 3600_000;
  let scheduledEndMs =
    parseWatScheduleMs(dateKey, endStr) ?? scheduledStartMs + 8 * 3600_000;

  // Handle overnight shifts (e.g. 20:00 to 08:00)
  if (scheduledEndMs <= scheduledStartMs) {
    scheduledEndMs += 24 * 60 * 60 * 1000;
  }

  const rawDurationMins =
    typeof shift?.scheduledDurationMins === "number" && shift.scheduledDurationMins > 0
      ? shift.scheduledDurationMins
      : Math.max(60, Math.round((scheduledEndMs - scheduledStartMs) / 60_000));
  const scheduledDurationMins = Math.min(MAX_SHIFT_MINS, rawDurationMins);

  if (scheduledEndMs - scheduledStartMs > MAX_SHIFT_MINS * 60_000) {
    scheduledEndMs = scheduledStartMs + MAX_SHIFT_MINS * 60_000;
  }

  const handoverGraceMins =
    typeof shift?.handoverGraceMins === "number" ? shift.handoverGraceMins : 15;

  const clockInRaw = shift?.clockedInAt || fallbackClockInIso;
  const clockInMs = clockInRaw ? Date.parse(clockInRaw) : null;
  const validClockInMs =
    clockInMs !== null && !Number.isNaN(clockInMs) ? clockInMs : null;

  const breakIntervals: any[] = Array.isArray(shift?.breakIntervals)
    ? shift.breakIntervals
    : [];

  let totalBreakMs = 0;
  let isOnBreak = false;
  for (const b of breakIntervals) {
    const bStart = Date.parse(b?.startedAtIso || "");
    if (Number.isNaN(bStart)) continue;
    if (b?.endedAtIso) {
      const bEnd = Date.parse(b.endedAtIso);
      if (!Number.isNaN(bEnd) && bEnd > bStart) {
        totalBreakMs += bEnd - bStart;
      }
    } else {
      isOnBreak = true;
      if (watNowMs > bStart) {
        totalBreakMs += watNowMs - bStart;
      }
    }
  }

  const activeElapsedMs =
    validClockInMs !== null
      ? Math.max(0, watNowMs - validClockInMs - totalBreakMs)
      : 0;

  const maxAllowedEndMs =
    (validClockInMs ?? scheduledStartMs) + MAX_SHIFT_MINS * 60_000;
  const effectiveTargetEndMs = Math.min(scheduledEndMs, maxAllowedEndMs);
  const remainingScheduledMs = Math.max(0, effectiveTargetEndMs - watNowMs);

  const earlyToleranceMs = 5 * 60 * 1000; // 5 min rounding window
  const earlyReleaseApproved = Boolean(shift?.earlyReleaseOverride?.approved);
  const overtimeApproved = shift?.overtimeApproval?.status === "APPROVED";

  const isEarlyExit = watNowMs < effectiveTargetEndMs - earlyToleranceMs;
  const shortfallMins = Math.max(
    0,
    Math.ceil((effectiveTargetEndMs - watNowMs) / 60_000)
  );

  const isWindowReached = watNowMs >= effectiveTargetEndMs;
  const isGraceExceeded =
    watNowMs >= effectiveTargetEndMs + handoverGraceMins * 60_000;

  const activeMins = Math.floor(activeElapsedMs / 60_000);
  const elapsedWallMins =
    validClockInMs !== null ? Math.floor(Math.max(0, watNowMs - validClockInMs) / 60_000) : 0;
  const isApproachingMaxDuration =
    shift?.status === "ONGOING" &&
    elapsedWallMins >= MAX_SHIFT_MINS - 30 &&
    elapsedWallMins < MAX_SHIFT_MINS;
  const isMaxDurationReached =
    shift?.status === "ONGOING" &&
    (activeMins >= MAX_SHIFT_MINS || elapsedWallMins >= MAX_SHIFT_MINS);

  const overtimeMins = isWindowReached
    ? Math.max(0, Math.floor((watNowMs - effectiveTargetEndMs) / 60_000))
    : 0;

  const approvedExtraMins = overtimeApproved
    ? Number(shift?.overtimeApproval?.approvedMins ?? overtimeMins)
    : 0;

  const cappedPayableMins = Math.min(
    MAX_SHIFT_MINS,
    overtimeApproved
      ? Math.min(scheduledDurationMins + approvedExtraMins, activeMins)
      : Math.min(scheduledDurationMins, activeMins)
  );

  return {
    scheduledStartMs,
    scheduledEndMs: effectiveTargetEndMs,
    scheduledDurationMins,
    maxDurationMins: MAX_SHIFT_MINS,
    maxAllowedEndMs,
    handoverGraceMins,
    clockInMs: validClockInMs,
    totalBreakMs,
    isOnBreak,
    activeElapsedMs,
    remainingScheduledMs,
    isEarlyExit,
    shortfallMins,
    isWindowReached,
    isApproachingMaxDuration,
    isMaxDurationReached,
    isGraceExceeded,
    overtimeMins,
    cappedPayableMins,
    overtimeApproved,
    earlyReleaseApproved,
  };
}
