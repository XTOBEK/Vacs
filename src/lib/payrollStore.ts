import { useEffect, useState } from "react";
import { collection, doc, onSnapshot, query, setDoc, updateDoc, where } from "firebase/firestore";
import { auth, db } from "./firebase";
import { getAuthenticatedHeaders } from "./rbac";
import { formatWatTime, getWatNowIso } from "./nigeriaTime";
import {
  PayrollShiftRecord,
  PayrollShiftStatus,
  applyCaregiverConcurrencyGuard,
  buildSamplePayrollShifts,
  computeShiftPayrollNumbers,
  loadLocalPayrollShifts,
  saveLocalPayrollShifts,
} from "./payrollEngine";

const listeners = new Set<() => void>();

function notifyPayrollListeners() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

export function subscribePayrollShifts(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function mergeShiftArrays(
  base: PayrollShiftRecord[],
  incoming: PayrollShiftRecord[]
): PayrollShiftRecord[] {
  const byId = new Map<string, PayrollShiftRecord>();
  for (const s of base) {
    if (s?.id) byId.set(s.id, s);
  }
  for (const s of incoming) {
    if (!s?.id) continue;
    const prev = byId.get(s.id);
    if (!prev) {
      byId.set(s.id, s);
    } else {
      const prevTs = Date.parse(prev.updatedAtIso || "") || 0;
      const nextTs = Date.parse(s.updatedAtIso || "") || 0;
      byId.set(s.id, nextTs >= prevTs ? { ...prev, ...s } : { ...s, ...prev });
    }
  }
  return applyCaregiverConcurrencyGuard(Array.from(byId.values()));
}

async function syncSeedsToBackend(records: PayrollShiftRecord[]) {
  try {
    const headers = await getAuthenticatedHeaders();
    await fetch("/api/payroll/shifts", {
      method: "POST",
      headers,
      body: JSON.stringify({ shifts: records }),
    });
  } catch {
    // non-blocking offline fallback
  }
}

export function usePayrollShifts(options?: {
  caregiverId?: string | null;
  branchId?: string | null;
  isSuper?: boolean;
  viewerRole?: "SUPERADMIN" | "ADMIN" | "HR";
}) {
  const caregiverId = options?.caregiverId || null;
  const branchId = options?.branchId || null;
  const isSuper = options?.isSuper === true;
  const viewerRole = options?.viewerRole || (isSuper ? "SUPERADMIN" : "ADMIN");
  const isGlobalScope = isSuper || viewerRole === "HR";

  const [shifts, setShifts] = useState<PayrollShiftRecord[]>(() =>
    loadLocalPayrollShifts()
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const refreshFromLocal = () => {
      if (!active) return;
      setShifts(loadLocalPayrollShifts());
    };

    const unsubLocal = subscribePayrollShifts(refreshFromLocal);

    const fetchSql = async () => {
      try {
        const params = new URLSearchParams();
        if (caregiverId) params.set("caregiverId", caregiverId);
        else if (!isGlobalScope && branchId) params.set("branchId", branchId);
        const qs = params.toString();
        const headers = await getAuthenticatedHeaders(viewerRole);
        const res = await fetch(`/api/payroll/shifts${qs ? `?${qs}` : ""}`, { headers });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.shifts) && data.shifts.length > 0) {
            const merged = mergeShiftArrays(loadLocalPayrollShifts(), data.shifts);
            saveLocalPayrollShifts(merged);
            if (active) setShifts(merged);
          } else if (import.meta.env.VITE_ENABLE_DEMO_SEEDS === "true") {
            const seeds = loadLocalPayrollShifts().length > 0
              ? loadLocalPayrollShifts()
              : buildSamplePayrollShifts();
            saveLocalPayrollShifts(seeds);
            await syncSeedsToBackend(seeds);
            if (active) setShifts(seeds);
          } else {
            const local = loadLocalPayrollShifts();
            if (active) setShifts(local);
          }
        }
      } catch {
        // localStorage already loaded
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchSql();

    let unsubFs: (() => void) | undefined;
    if (auth.currentUser) {
      const colRef = collection(db, "payroll_shifts");
      const q = caregiverId
        ? query(colRef, where("caregiverId", "==", caregiverId))
        : colRef;
      unsubFs = onSnapshot(
        q,
        (snap) => {
          const fsRows = snap.docs.map(
            (d) => ({ id: d.id, ...d.data() }) as PayrollShiftRecord
          );
          if (fsRows.length > 0) {
            const merged = mergeShiftArrays(loadLocalPayrollShifts(), fsRows);
            saveLocalPayrollShifts(merged);
            if (active) setShifts(merged);
          }
        },
        () => {
          // ignore if rule/offline pending
        }
      );
    }

    return () => {
      active = false;
      unsubLocal();
      if (unsubFs) unsubFs();
    };
  }, [caregiverId, branchId, isGlobalScope, viewerRole]);

  const applyLocalPatch = (shiftId: string, updater: (prev: PayrollShiftRecord) => PayrollShiftRecord) => {
    const current = loadLocalPayrollShifts();
    const next = current.map((s) =>
      s.id === shiftId ? computeShiftPayrollNumbers(updater(s)) : s
    );
    const guarded = applyCaregiverConcurrencyGuard(next);
    saveLocalPayrollShifts(guarded);
    setShifts(guarded);
    notifyPayrollListeners();
    return guarded.find((s) => s.id === shiftId) || null;
  };

  /**
   * RN Supervisor action: reviews handover & care log notes or authorizes/denies early-exit care justification.
   * Never alters rate card multipliers, deductions, or payment settlement.
   */
  const rnReviewShift = async (params: {
    shiftId: string;
    reviewerName: string;
    rnReviewNote: string;
    decision: "VERIFY_CARE" | "APPROVE_EARLY_CARE" | "KEEP_FLAGGED" | "APPROVE_OVERTIME" | "CAP_OVERTIME";
  }): Promise<{ ok: boolean; message: string }> => {
    const nowIso = getWatNowIso();
    const nowWat = formatWatTime(nowIso, false);

    const updated = applyLocalPatch(params.shiftId, (prev) => {
      if (params.decision === "APPROVE_OVERTIME") {
        return {
          ...prev,
          overtimeApproved: true,
          rnVerified: true,
          rnReviewNote: params.rnReviewNote || "Overtime care need verified by RN Supervisor.",
          rnReviewedBy: params.reviewerName,
          rnReviewedAtWAT: nowWat,
          verificationStatus: prev.verificationStatus === "PENDING_REVIEW" ? "VERIFIED" : prev.verificationStatus,
          updatedAtIso: nowIso,
        };
      }
      if (params.decision === "CAP_OVERTIME") {
        return {
          ...prev,
          overtimeApproved: false,
          rnVerified: true,
          rnReviewNote: params.rnReviewNote || "Extra time capped at scheduled shift window.",
          rnReviewedBy: params.reviewerName,
          rnReviewedAtWAT: nowWat,
          verificationStatus: prev.verificationStatus === "PENDING_REVIEW" ? "VERIFIED" : prev.verificationStatus,
          updatedAtIso: nowIso,
        };
      }
      if (params.decision === "KEEP_FLAGGED") {
        return {
          ...prev,
          rnVerified: false,
          rnReviewNote: params.rnReviewNote || "Kept flagged pending caregiver care log / handover completion.",
          rnReviewedBy: params.reviewerName,
          rnReviewedAtWAT: nowWat,
          verificationStatus: "FLAGGED",
          completionFactor: 0,
          updatedAtIso: nowIso,
        };
      }
      // VERIFY_CARE or APPROVE_EARLY_CARE
      return {
        ...prev,
        rnVerified: true,
        handoverCompleted: true,
        earlyExitFlagged: params.decision === "APPROVE_EARLY_CARE" ? false : prev.earlyExitFlagged,
        rnReviewNote:
          params.rnReviewNote ||
          "Care log and handover verified by RN Supervisor.",
        rnReviewedBy: params.reviewerName,
        rnReviewedAtWAT: nowWat,
        verificationStatus: "VERIFIED",
        completionFactor: 1.0,
        updatedAtIso: nowIso,
      };
    });

    if (!updated) return { ok: false, message: "Shift record not found." };

    const rnPatch = {
      rnVerified: updated.rnVerified,
      rnReviewNote: updated.rnReviewNote,
      rnReviewedBy: updated.rnReviewedBy,
      rnReviewedAtWAT: updated.rnReviewedAtWAT,
      handoverCompleted: updated.handoverCompleted,
      overtimeApproved: updated.overtimeApproved,
      overtimePayNGN: updated.overtimePayNGN,
      verificationStatus: updated.verificationStatus,
      completionFactor: updated.completionFactor,
      shiftCarePayNGN: updated.shiftCarePayNGN,
      shiftPayoutNGN: updated.shiftPayoutNGN,
      earlyExitFlagged: updated.earlyExitFlagged,
      updatedAtIso: updated.updatedAtIso,
    };

    try {
      const headers = await getAuthenticatedHeaders("RN");
      await fetch(`/api/payroll/shifts/${encodeURIComponent(params.shiftId)}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ actorRole: "RN", patch: rnPatch }),
      });
    } catch {
      // non-blocking
    }

    if (auth.currentUser) {
      try {
        await updateDoc(doc(db, "payroll_shifts", params.shiftId), rnPatch);
      } catch {
        // Firestore doc may only exist in SQLite/local seed until synced
      }
    }

    return { ok: true, message: `RN supervision update saved at ${nowWat}.` };
  };

  /**
   * Super Admin & Branch Coordinator action: resolve flagged/pending shifts, adjust deductions/subsistence,
   * toggle overtime, or override concurrency (Super Admin only).
   */
  const adminResolveShift = async (params: {
    shiftId: string;
    actorRole: "SUPERADMIN" | "ADMIN" | "HR";
    actorName: string;
    verificationStatus?: PayrollShiftStatus;
    completionFactor?: number;
    overtimeApproved?: boolean;
    deductionNGN?: number;
    deductionReason?: string;
    mealsProvidedByClient?: boolean;
    subsistenceNGN?: number;
    concurrencyOverridden?: boolean;
    note?: string;
  }): Promise<{ ok: boolean; message: string }> => {
    const nowIso = getWatNowIso();
    const nowWat = formatWatTime(nowIso, false);

    const updated = applyLocalPatch(params.shiftId, (prev) => ({
      ...prev,
      verificationStatus: params.verificationStatus ?? prev.verificationStatus,
      completionFactor:
        params.completionFactor !== undefined ? params.completionFactor : prev.completionFactor,
      overtimeApproved:
        params.overtimeApproved !== undefined ? params.overtimeApproved : prev.overtimeApproved,
      deductionNGN:
        params.deductionNGN !== undefined ? params.deductionNGN : prev.deductionNGN,
      deductionReason:
        params.deductionReason !== undefined ? params.deductionReason : prev.deductionReason,
      mealsProvidedByClient:
        params.mealsProvidedByClient !== undefined
          ? params.mealsProvidedByClient
          : prev.mealsProvidedByClient,
      subsistenceNGN:
        params.subsistenceNGN !== undefined ? params.subsistenceNGN : prev.subsistenceNGN,
      concurrencyOverridden:
        params.actorRole === "SUPERADMIN" && params.concurrencyOverridden !== undefined
          ? params.concurrencyOverridden
          : prev.concurrencyOverridden,
      approvedBy:
        params.verificationStatus === "APPROVED" || params.verificationStatus === "VERIFIED"
          ? params.actorName
          : prev.approvedBy,
      approvedAtWAT:
        params.verificationStatus === "APPROVED" || params.verificationStatus === "VERIFIED"
          ? nowWat
          : prev.approvedAtWAT,
      rnReviewNote: params.note ? params.note : prev.rnReviewNote,
      updatedAtIso: nowIso,
    }));

    if (!updated) return { ok: false, message: "Shift record not found." };

    try {
      const headers = await getAuthenticatedHeaders(params.actorRole);
      await fetch(`/api/payroll/shifts/${encodeURIComponent(params.shiftId)}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ actorRole: params.actorRole, patch: updated }),
      });
    } catch {
      // non-blocking
    }

    if (auth.currentUser) {
      try {
        await setDoc(doc(db, "payroll_shifts", params.shiftId), updated, { merge: true });
      } catch {
        // ignore offline fs
      }
    }

    return { ok: true, message: `Updated shift ${params.shiftId} at ${nowWat}.` };
  };

  /**
   * Super Admin / Branch Coordinator action: approve or mark paid all eligible shifts for a caregiver,
   * creating/updating the matching /api/payouts + Firestore payouts disbursement record.
   */
  const runCaregiverBatchPayout = async (params: {
    caregiverId: string;
    caregiverName: string;
    branchId: string;
    shiftIds: string[];
    netAmountNGN: number;
    action: "APPROVE" | "MARK_PAID";
    actorRole: "SUPERADMIN" | "ADMIN" | "HR";
    actorName: string;
    payoutNotes: string;
  }): Promise<{ ok: boolean; batchId: string; message: string }> => {
    const nowIso = getWatNowIso();
    const nowWat = formatWatTime(nowIso, false);
    const batchId = `PAY-BATCH-${Date.now()}`;
    const targetStatus: PayrollShiftStatus =
      params.action === "MARK_PAID" ? "PAID" : "APPROVED";

    const current = loadLocalPayrollShifts();
    const next = current.map((s) => {
      if (!params.shiftIds.includes(s.id)) return s;
      if (s.verificationStatus === "FLAGGED" || s.completionFactor <= 0) return s;
      return computeShiftPayrollNumbers({
        ...s,
        verificationStatus: targetStatus,
        approvedBy: s.approvedBy || params.actorName,
        approvedAtWAT: s.approvedAtWAT || nowWat,
        payoutBatchId: batchId,
        paidAtWAT: targetStatus === "PAID" ? nowWat : s.paidAtWAT,
        updatedAtIso: nowIso,
      });
    });
    saveLocalPayrollShifts(next);
    setShifts(next);
    notifyPayrollListeners();

    try {
      const headers = await getAuthenticatedHeaders(params.actorRole);
      await fetch("/api/payroll/batch", {
        method: "POST",
        headers,
        body: JSON.stringify({
          actorRole: params.actorRole,
          actorName: params.actorName,
          action: params.action,
          batchId,
          payoutId: batchId,
          caregiverId: params.caregiverId,
          caregiverName: params.caregiverName,
          branchId: params.branchId,
          shiftIds: params.shiftIds,
          netAmountNGN: params.netAmountNGN,
          payoutNotes: params.payoutNotes,
          createPayoutRecord: params.netAmountNGN > 0,
          nowWat,
        }),
      });
    } catch {
      // non-blocking
    }

    if (auth.currentUser && params.netAmountNGN > 0) {
      try {
        await setDoc(
          doc(db, "payouts", batchId),
          {
            id: batchId,
            caregiverId: params.caregiverId,
            caregiverName: params.caregiverName,
            amount: params.netAmountNGN,
            notes: params.payoutNotes,
            status: targetStatus === "PAID" ? "COMPLETED" : "PENDING",
            branchId: params.branchId,
            reference: batchId,
            approvedBy: params.actorName,
            completedAt: targetStatus === "PAID" ? nowIso : null,
            createdAt: nowIso,
          },
          { merge: true }
        );
      } catch {
        // non-blocking
      }
    }

    return {
      ok: true,
      batchId,
      message:
        targetStatus === "PAID"
          ? `Marked ${params.caregiverName}'s verified cycle PAID (${batchId}) at ${nowWat}.`
          : `Approved ${params.caregiverName}'s verified cycle for payout at ${nowWat}.`,
    };
  };

  return {
    shifts,
    loading,
    rnReviewShift,
    adminResolveShift,
    runCaregiverBatchPayout,
  };
}
