import { doc, runTransaction } from "firebase/firestore";
import { auth, db } from "./firebase";
import { buildDefaultDemoActiveLock } from "./mockData";
import { formatWatTime, getWatNowIso } from "./nigeriaTime";
import { getAuthenticatedHeaders } from "./rbac";
import type { ActiveShiftLockRecord, ShiftLockAuditRecord } from "./vacsTypes";

const LOCKS_STORAGE_KEY = "vacs_active_shift_locks_v1";
const AUDITS_STORAGE_KEY = "vacs_shift_lock_audits_v1";
const SEED_FLAG_KEY = "vacs_shift_locks_seeded_v1";

type LockSnapshot = {
  locks: Record<string, ActiveShiftLockRecord>;
  audits: ShiftLockAuditRecord[];
};

const listeners = new Set<() => void>();

function notifyLockListeners() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore
    }
  });
}

export function subscribeShiftLocks(fn: () => void): () => void {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => {
    if (e.key === LOCKS_STORAGE_KEY || e.key === AUDITS_STORAGE_KEY) fn();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(fn);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function readLocalSnapshot(): LockSnapshot {
  let locks: Record<string, ActiveShiftLockRecord> = {};
  let audits: ShiftLockAuditRecord[] = [];
  let alreadySeeded = false;

  try {
    alreadySeeded = localStorage.getItem(SEED_FLAG_KEY) === "1";
    const rawLocks = localStorage.getItem(LOCKS_STORAGE_KEY);
    if (rawLocks) locks = JSON.parse(rawLocks) || {};
    const rawAudits = localStorage.getItem(AUDITS_STORAGE_KEY);
    if (rawAudits) audits = JSON.parse(rawAudits) || [];
  } catch {
    // ignore storage errors
  }

  if (!alreadySeeded && Object.keys(locks).length === 0) {
    const seedLock = buildDefaultDemoActiveLock();
    locks = { [seedLock.clientId]: seedLock };
    audits = [
      {
        id: `LOCK-AUD-SEED-01`,
        clientId: seedLock.clientId,
        clientName: seedLock.clientName,
        action: "CLOCK_IN_LOCK_ACQUIRED",
        actorId: seedLock.activeStaffId,
        actorName: seedLock.activeStaffName,
        actorRole: seedLock.activeStaffRank,
        reason: `Caregiver A clocked in at ${seedLock.clockInTimeWAT}.`,
        timestampIso: seedLock.clockInTimeIso,
        timestampWat: seedLock.clockInTimeWAT,
      },
    ];
    writeLocalSnapshot({ locks, audits }, true);
  }

  return { locks, audits };
}

function writeLocalSnapshot(snapshot: LockSnapshot, markSeeded = true) {
  try {
    localStorage.setItem(LOCKS_STORAGE_KEY, JSON.stringify(snapshot.locks));
    localStorage.setItem(
      AUDITS_STORAGE_KEY,
      JSON.stringify(snapshot.audits.slice(0, 40))
    );
    if (markSeeded) localStorage.setItem(SEED_FLAG_KEY, "1");
  } catch {
    // ignore
  }
  notifyLockListeners();
}

export function getLocalShiftLockSnapshot(): LockSnapshot {
  return readLocalSnapshot();
}

export function getClientActiveLock(
  clientId?: string | null
): ActiveShiftLockRecord | null {
  if (!clientId) return null;
  const { locks } = readLocalSnapshot();
  const lock = locks[clientId];
  if (!lock) return null;
  if (lock.shiftStatus === "ACTIVE" || lock.shiftStatus === "HANDOVER_PENDING") {
    return lock;
  }
  return null;
}

export function getClientLockConflict(
  clientId: string | undefined | null,
  currentStaffId: string | undefined | null
): ActiveShiftLockRecord | null {
  if (!clientId || !currentStaffId) return null;
  const lock = getClientActiveLock(clientId);
  if (!lock) return null;
  return lock.activeStaffId !== currentStaffId ? lock : null;
}

export function buildClockInBlockedBannerText(lock: ActiveShiftLockRecord): string {
  return `Clock-In Blocked: ${lock.activeStaffName} (${lock.activeStaffRank}) is currently clocked in for ${lock.clientName} since ${lock.clockInTimeWAT}. They must complete Sign-Out & Shift Handover before you can clock in.`;
}

export async function refreshShiftLocksFromServer(): Promise<LockSnapshot> {
  try {
    const resp = await fetch("/api/shift-locks", { cache: "no-store" });
    if (resp.ok) {
      const data = await resp.json();
      const map: Record<string, ActiveShiftLockRecord> = {};
      if (Array.isArray(data?.locks)) {
        for (const item of data.locks) {
          if (item?.clientId) map[item.clientId] = item;
        }
      }
      const next: LockSnapshot = {
        locks: map,
        audits: Array.isArray(data?.audits) ? data.audits : [],
      };
      writeLocalSnapshot(next, true);
      return next;
    }
  } catch {
    // fallback to local snapshot
  }
  return readLocalSnapshot();
}

async function mirrorLockToFirestoreTransaction(
  clientId: string,
  lockRecord: ActiveShiftLockRecord
) {
  if (!auth.currentUser?.uid) return;
  try {
    const lockRef = doc(db, "activeShiftLocks", clientId);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(lockRef);
      if (snap.exists()) {
        const existing = snap.data() as ActiveShiftLockRecord;
        if (
          (existing.shiftStatus === "ACTIVE" ||
            existing.shiftStatus === "HANDOVER_PENDING") &&
          existing.activeStaffId !== lockRecord.activeStaffId &&
          !lockRecord.forceReleasedBy
        ) {
          throw new Error(buildClockInBlockedBannerText(existing));
        }
      }
      tx.set(lockRef, lockRecord);
    });
  } catch {
    // Server SQLite atomic lock + local state remain authoritative in demo preview mode
  }
}

export async function acquireClientShiftLockAtomic(params: {
  clientId: string;
  clientName: string;
  staffId: string;
  staffName: string;
  staffRank: string;
  shiftId: string;
  serviceTier?: string;
  careSpecialty?: string;
}): Promise<
  | { ok: true; lock: ActiveShiftLockRecord }
  | { ok: false; conflictLock: ActiveShiftLockRecord | null; message: string }
> {
  try {
    const resp = await fetch("/api/shift-locks/clock-in", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
    const data = await resp.json();
    if (resp.status === 403) {
      return {
        ok: false,
        conflictLock: null,
        message:
          data?.message ||
          "Clock-In Blocked: Your current VACS Academy certification rank does not cover this client's service tier or care specialty.",
      };
    }
    if (resp.status === 409 && data?.conflictLock) {
      const snap = readLocalSnapshot();
      snap.locks[data.conflictLock.clientId] = data.conflictLock;
      writeLocalSnapshot(snap);
      return {
        ok: false,
        conflictLock: data.conflictLock,
        message: data.message || buildClockInBlockedBannerText(data.conflictLock),
      };
    }
    if (resp.ok && data?.lock) {
      await mirrorLockToFirestoreTransaction(params.clientId, data.lock);
      await refreshShiftLocksFromServer();
      return { ok: true, lock: data.lock };
    }
  } catch {
    // fallback atomic check locally
  }

  const snap = readLocalSnapshot();
  const existing = snap.locks[params.clientId];
  if (
    existing &&
    (existing.shiftStatus === "ACTIVE" ||
      existing.shiftStatus === "HANDOVER_PENDING") &&
    existing.activeStaffId !== params.staffId
  ) {
    return {
      ok: false,
      conflictLock: existing,
      message: buildClockInBlockedBannerText(existing),
    };
  }

  const nowIso = getWatNowIso();
  const nowWat = formatWatTime(nowIso, false);
  const newLock: ActiveShiftLockRecord = {
    clientId: params.clientId,
    clientName: params.clientName,
    activeStaffId: params.staffId,
    activeStaffName: params.staffName,
    activeStaffRank: params.staffRank,
    shiftId: params.shiftId,
    clockInTimeIso: nowIso,
    clockInTimeWAT: nowWat,
    signOutTimeIso: null,
    signOutTimeWAT: null,
    handoverSubmitted: false,
    handoverId: null,
    shiftStatus: "ACTIVE",
    forceReleasedBy: null,
    forceReleaseReason: null,
    updatedAtIso: nowIso,
    updatedAtWat: nowWat,
  };
  snap.locks[params.clientId] = newLock;
  snap.audits.unshift({
    id: `LOCK-AUD-${Date.now()}`,
    clientId: params.clientId,
    clientName: params.clientName,
    action: "CLOCK_IN_LOCK_ACQUIRED",
    actorId: params.staffId,
    actorName: params.staffName,
    actorRole: params.staffRank,
    reason: `Atomic client lock acquired at ${nowWat}.`,
    timestampIso: nowIso,
    timestampWat: nowWat,
  });
  writeLocalSnapshot(snap);
  await mirrorLockToFirestoreTransaction(params.clientId, newLock);
  return { ok: true, lock: newLock };
}

export async function markSignOutHandoverPendingAtomic(params: {
  clientId: string;
  clientName: string;
  staffId: string;
  staffName: string;
  staffRank: string;
  shiftId: string;
}): Promise<{ ok: boolean; lock?: ActiveShiftLockRecord; message?: string }> {
  try {
    const resp = await fetch("/api/shift-locks/clock-out", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
    const data = await resp.json();
    if (!resp.ok) {
      return { ok: false, message: data?.message || "Could not transition shift sign-out." };
    }
    if (data?.lock) {
      await mirrorLockToFirestoreTransaction(params.clientId, data.lock);
      await refreshShiftLocksFromServer();
      return { ok: true, lock: data.lock };
    }
  } catch {
    // local fallback
  }

  const snap = readLocalSnapshot();
  const existing = snap.locks[params.clientId];
  if (
    existing &&
    (existing.shiftStatus === "ACTIVE" ||
      existing.shiftStatus === "HANDOVER_PENDING") &&
    existing.activeStaffId !== params.staffId
  ) {
    return {
      ok: false,
      message: buildClockInBlockedBannerText(existing),
    };
  }

  const nowIso = getWatNowIso();
  const nowWat = formatWatTime(nowIso, false);
  const updated: ActiveShiftLockRecord = {
    ...(existing || {
      clientId: params.clientId,
      clientName: params.clientName,
      activeStaffId: params.staffId,
      activeStaffName: params.staffName,
      activeStaffRank: params.staffRank,
      shiftId: params.shiftId,
      clockInTimeIso: nowIso,
      clockInTimeWAT: nowWat,
    }),
    shiftStatus: "HANDOVER_PENDING",
    signOutTimeIso: nowIso,
    signOutTimeWAT: nowWat,
    updatedAtIso: nowIso,
    updatedAtWat: nowWat,
  };
  snap.locks[params.clientId] = updated;
  snap.audits.unshift({
    id: `LOCK-AUD-${Date.now()}`,
    clientId: params.clientId,
    clientName: params.clientName,
    action: "SIGN_OUT_PENDING_HANDOVER",
    actorId: params.staffId,
    actorName: params.staffName,
    actorRole: params.staffRank,
    reason: `Signed out at ${nowWat}; waiting for Shift Handover submission.`,
    timestampIso: nowIso,
    timestampWat: nowWat,
  });
  writeLocalSnapshot(snap);
  await mirrorLockToFirestoreTransaction(params.clientId, updated);
  return { ok: true, lock: updated };
}

export async function releaseLockViaHandoverAtomic(params: {
  clientId: string;
  clientName: string;
  staffId: string;
  staffName: string;
  staffRank: string;
  handoverId: string;
}): Promise<{ ok: boolean; lock?: ActiveShiftLockRecord; message?: string }> {
  try {
    const resp = await fetch("/api/shift-locks/handover-release", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
    const data = await resp.json();
    if (!resp.ok) {
      return { ok: false, message: data?.message || "Could not release client lock." };
    }
    if (data?.lock) {
      await mirrorLockToFirestoreTransaction(params.clientId, data.lock);
      await refreshShiftLocksFromServer();
      return { ok: true, lock: data.lock };
    }
  } catch {
    // local fallback
  }

  const snap = readLocalSnapshot();
  const existing = snap.locks[params.clientId];
  const nowIso = getWatNowIso();
  const nowWat = formatWatTime(nowIso, false);
  const updated: ActiveShiftLockRecord = {
    ...(existing || {
      clientId: params.clientId,
      clientName: params.clientName,
      activeStaffId: params.staffId,
      activeStaffName: params.staffName,
      activeStaffRank: params.staffRank,
      shiftId: `SHIFT-${Date.now()}`,
      clockInTimeIso: nowIso,
      clockInTimeWAT: nowWat,
    }),
    shiftStatus: "COMPLETED",
    signOutTimeIso: existing?.signOutTimeIso || nowIso,
    signOutTimeWAT: existing?.signOutTimeWAT || nowWat,
    handoverSubmitted: true,
    handoverId: params.handoverId,
    updatedAtIso: nowIso,
    updatedAtWat: nowWat,
  };
  snap.locks[params.clientId] = updated;
  snap.audits.unshift({
    id: `LOCK-AUD-${Date.now()}`,
    clientId: params.clientId,
    clientName: params.clientName,
    action: "HANDOVER_LOCK_RELEASED",
    actorId: params.staffId,
    actorName: params.staffName,
    actorRole: params.staffRank,
    reason: `Shift Handover submitted & lock released at ${nowWat}.`,
    timestampIso: nowIso,
    timestampWat: nowWat,
  });
  writeLocalSnapshot(snap);
  await mirrorLockToFirestoreTransaction(params.clientId, updated);
  return { ok: true, lock: updated };
}

export async function requestClientUnlockAtomic(params: {
  clientId: string;
  clientName?: string;
  requesterId: string;
  requesterName: string;
  requesterRole: "COORDINATOR" | "RN" | "SUPERADMIN";
  reason: string;
}): Promise<{ ok: boolean; message?: string }> {
  const cleanReason = params.reason.trim();
  if (cleanReason.length < 6) {
    return {
      ok: false,
      message: "Enter a clear reason (minimum 6 characters) to request a Super Admin unlock.",
    };
  }

  try {
    const authHeaders = await getAuthenticatedHeaders();
    const resp = await fetch("/api/shift-locks/request-unlock", {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify(params),
    });
    const data = await resp.json();
    if (!resp.ok) {
      return { ok: false, message: data?.message || "Could not send unlock request." };
    }
    await refreshShiftLocksFromServer();
    return {
      ok: true,
      message: data?.message || "Unlock request sent to Super Admin.",
    };
  } catch {
    // local fallback audit log
  }

  const snap = readLocalSnapshot();
  const existing = snap.locks[params.clientId];
  const nowIso = getWatNowIso();
  const nowWat = formatWatTime(nowIso, false);
  snap.audits.unshift({
    id: `LOCK-AUD-REQ-${Date.now()}`,
    clientId: params.clientId,
    clientName: params.clientName || existing?.clientName || params.clientId,
    action: "UNLOCK_REQUESTED",
    actorId: params.requesterId,
    actorName: params.requesterName,
    actorRole: params.requesterRole,
    reason: `Unlock requested for ${existing?.activeStaffName || "active shift"} at ${nowWat}. Reason: ${cleanReason}`,
    timestampIso: nowIso,
    timestampWat: nowWat,
  });
  writeLocalSnapshot(snap);
  return { ok: true, message: "Unlock request logged for Super Admin review." };
}

export async function forceReleaseClientLockAtomic(params: {
  clientId: string;
  reviewerId: string;
  reviewerName: string;
  reviewerRole: "SUPERADMIN";
  reason: string;
}): Promise<{ ok: boolean; lock?: ActiveShiftLockRecord; message?: string }> {
  if (params.reviewerRole !== "SUPERADMIN") {
    return {
      ok: false,
      message: "Only Super Admin can force-release an active client shift lock.",
    };
  }

  const cleanReason = params.reason.trim();
  if (cleanReason.length < 6) {
    return {
      ok: false,
      message: "Enter a clear audit reason (minimum 6 characters) before force-releasing a shift lock.",
    };
  }

  try {
    const authHeaders = await getAuthenticatedHeaders();
    const resp = await fetch("/api/shift-locks/force-release", {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify(params),
    });
    const data = await resp.json();
    if (!resp.ok) {
      return { ok: false, message: data?.message || "Force-release request failed." };
    }
    if (data?.lock) {
      await mirrorLockToFirestoreTransaction(params.clientId, data.lock);
      await refreshShiftLocksFromServer();
      return { ok: true, lock: data.lock };
    }
  } catch {
    // local fallback
  }

  const snap = readLocalSnapshot();
  const existing = snap.locks[params.clientId];
  if (!existing) {
    return { ok: false, message: "No active client lock found." };
  }
  const nowIso = getWatNowIso();
  const nowWat = formatWatTime(nowIso, false);
  const updated: ActiveShiftLockRecord = {
    ...existing,
    shiftStatus: "COMPLETED",
    signOutTimeIso: nowIso,
    signOutTimeWAT: nowWat,
    forceReleasedBy: `${params.reviewerName} (${params.reviewerRole})`,
    forceReleaseReason: cleanReason,
    updatedAtIso: nowIso,
    updatedAtWat: nowWat,
  };
  snap.locks[params.clientId] = updated;
  snap.audits.unshift({
    id: `LOCK-AUD-${Date.now()}`,
    clientId: params.clientId,
    clientName: existing.clientName,
    action: "FORCE_RELEASE_OVERRIDE",
    actorId: params.reviewerId,
    actorName: params.reviewerName,
    actorRole: params.reviewerRole,
    reason: `Force-released ${existing.activeStaffName}'s lock at ${nowWat}. Reason: ${cleanReason}`,
    timestampIso: nowIso,
    timestampWat: nowWat,
  });
  writeLocalSnapshot(snap);
  await mirrorLockToFirestoreTransaction(params.clientId, updated);
  return { ok: true, lock: updated };
}

export async function resetDemoShiftLockScenario(): Promise<LockSnapshot> {
  try {
    const resp = await fetch("/api/shift-locks/reset-demo", { method: "POST" });
    if (resp.ok) {
      return await refreshShiftLocksFromServer();
    }
  } catch {
    // fallback
  }
  const seedLock = buildDefaultDemoActiveLock();
  const snap: LockSnapshot = {
    locks: { [seedLock.clientId]: seedLock },
    audits: [
      {
        id: `LOCK-AUD-SEED-${Date.now()}`,
        clientId: seedLock.clientId,
        clientName: seedLock.clientName,
        action: "CLOCK_IN_LOCK_ACQUIRED",
        actorId: seedLock.activeStaffId,
        actorName: seedLock.activeStaffName,
        actorRole: seedLock.activeStaffRank,
        reason: `Caregiver A demo lock restored at ${seedLock.clockInTimeWAT}.`,
        timestampIso: seedLock.clockInTimeIso,
        timestampWat: seedLock.clockInTimeWAT,
      },
    ],
  };
  writeLocalSnapshot(snap, true);
  return snap;
}
