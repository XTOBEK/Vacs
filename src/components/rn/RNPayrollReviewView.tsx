import React, { useState } from "react";
import {
  Activity,
  CheckCircle2,
  Clock,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import { formatNaira } from "../../lib/vacsTypes";
import { usePayrollShifts } from "../../lib/payrollStore";

interface RNPayrollReviewViewProps {
  rnUser: any;
}

export default function RNPayrollReviewView({ rnUser }: RNPayrollReviewViewProps) {
  const branchId = rnUser?.branchId || "owerri";
  const { shifts, loading, error, retry, rnReviewShift } = usePayrollShifts({ branchId });
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reviewableShifts = shifts.filter(
    (s) =>
      s.verificationStatus === "PENDING_REVIEW" ||
      s.verificationStatus === "FLAGGED" ||
      s.earlyExitFlagged ||
      !s.rnVerified
  );
  const approvedForPayroll = shifts.filter(
    (s) => s.rnVerified && s.verificationStatus === "VERIFIED"
  );
  const stackedStaffCount = new Set(approvedForPayroll.map((s) => s.caregiverId)).size;

  const handleAction = async (
    shiftId: string,
    decision: "VERIFY_CARE" | "APPROVE_EARLY_CARE" | "KEEP_FLAGGED" | "APPROVE_OVERTIME" | "CAP_OVERTIME"
  ) => {
    const note = (noteMap[shiftId] || "").trim();
    const reviewerName = rnUser?.fullName || "RN Supervisor";
    setBusyId(shiftId);
    const res = await rnReviewShift({
      shiftId,
      reviewerName,
      rnReviewNote: note,
      decision,
    });
    setBusyId(null);
    setNotice(res.message);
    setTimeout(() => setNotice(null), 4000);
  };

  return (
    <div className="space-y-6 text-[#1E293B]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#263044] tracking-tight">
            RN Care &amp; Handover Shift Audit Queue
          </h2>
          <p className="text-sm font-medium text-[#667085] mt-1">
            Approved shifts automatically stack per caregiver inside HR &amp; Admin Payroll.
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs font-semibold tabular-nums shrink-0 bg-white border border-[#E6EAF0] rounded-xl px-4 py-2.5">
          <span className="text-[#92400E]">{reviewableShifts.length} awaiting review</span>
          <span className="text-[#CBD5E1]">|</span>
          <span className="text-[#065F46]">
            {approvedForPayroll.length} approved ({stackedStaffCount} staff stacked in HR Payroll)
          </span>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs sm:text-sm font-semibold flex flex-wrap items-center justify-between gap-3">
          <span>Could not load shifts: {error}</span>
          <Button type="button" variant="outline" onClick={retry} className="h-9 px-3 rounded-lg text-xs border-[#FECACA] bg-white text-[#991B1B]">
            Retry
          </Button>
        </div>
      )}

      {notice && (
        <div className="p-4 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-sm font-semibold">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center text-sm text-[#667085] bg-white rounded-2xl border border-[#E6EAF0]">
          Loading RN supervision review queue...
        </div>
      ) : reviewableShifts.length === 0 ? (
        <div className="p-12 text-center text-sm text-[#667085] bg-white rounded-2xl border border-[#E6EAF0]">
          No shifts awaiting RN review right now. All visits have verified care logs and handovers.
        </div>
      ) : (
        <div className="space-y-4">
          {reviewableShifts.map((sh) => {
            const isFlagged = sh.verificationStatus === "FLAGGED" || sh.earlyExitFlagged;

            return (
              <div
                key={sh.id}
                className={cn(
                  "p-5 rounded-2xl border bg-white space-y-4",
                  isFlagged ? "border-[#FECACA] bg-[#FEF2F2]/30" : "border-[#E6EAF0]"
                )}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-[#263044] break-words">
                        {sh.clientName} · Caregiver: {sh.caregiverName} ({sh.rank})
                      </h3>
                      <span
                        className={cn(
                          "px-2.5 py-0.5 rounded-md text-xs font-semibold border",
                          isFlagged
                            ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                            : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                        )}
                      >
                        {isFlagged ? "Flagged Early Exit" : "Pending RN Review"}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-[#667085] tabular-nums">
                      {sh.shiftCategory} · {sh.shiftDate} ({sh.clockIn12hWAT} to {sh.clockOut12hWAT})
                    </p>
                  </div>

                  <span className="text-xs font-semibold text-[#0F4C5C] bg-[#EEF6F6] px-3 py-1.5 rounded-xl border border-[#A3C7CF] shrink-0">
                    {sh.serviceTierLabel}
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-1">
                  <p className="text-xs font-semibold text-[#667085]">Caregiver Care Log &amp; Notes:</p>
                  <p className="text-sm text-[#263044] leading-relaxed break-words">
                    {sh.careLogNotes || "No care notes recorded."}
                  </p>
                  {sh.earlyExitReason && (
                    <p className="text-xs font-semibold text-[#991B1B] mt-1">
                      Early Exit Reason: "{sh.earlyExitReason}"
                    </p>
                  )}
                </div>

                {sh.overtimeMinutesRequested > 0 && (
                  <div className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#92400E]">
                      Overtime Requested: +{sh.overtimeMinutesRequested} minutes beyond scheduled window.
                    </span>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={busyId === sh.id}
                        onClick={() => handleAction(sh.id, "APPROVE_OVERTIME")}
                        className="h-9 px-3 rounded-lg text-xs font-semibold"
                      >
                        Approve Overtime
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyId === sh.id}
                        onClick={() => handleAction(sh.id, "CAP_OVERTIME")}
                        className="h-9 px-3 rounded-lg text-xs font-semibold"
                      >
                        Cap at Scheduled Hours
                      </Button>
                    </div>
                  </div>
                )}

                <div className="space-y-2 pt-2 border-t border-[#E6EAF0]">
                  <input
                    type="text"
                    value={noteMap[sh.id] || ""}
                    onChange={(e) =>
                      setNoteMap((prev) => ({ ...prev, [sh.id]: e.target.value }))
                    }
                    placeholder="Enter quality & safety review note (e.g., Handover verified, early exit family authorized)..."
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044]"
                  />

                  <div className="flex flex-wrap justify-end gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busyId === sh.id}
                      onClick={() => handleAction(sh.id, "KEEP_FLAGGED")}
                      className="h-10 px-4 rounded-xl text-xs font-semibold text-[#991B1B] border-[#FECACA] hover:bg-[#FEE2E2]"
                    >
                      Keep Flagged (Hold Pay)
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busyId === sh.id}
                      onClick={() => handleAction(sh.id, "APPROVE_EARLY_CARE")}
                      className="h-10 px-4 rounded-xl text-xs font-semibold"
                    >
                      Approve Early Departure (Verify Care)
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={busyId === sh.id}
                      onClick={() => handleAction(sh.id, "VERIFY_CARE")}
                      className="h-10 px-5 rounded-xl text-xs font-semibold bg-[#0F4C5C] hover:bg-[#0B3945] text-white gap-1.5"
                    >
                      <ShieldCheck size={15} />
                      Verify Shift &amp; Handover
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
