import React, { useEffect, useState } from "react";
import { AlertTriangle, Award, CheckCircle2, Lock, ShieldAlert, UserCheck } from "lucide-react";
import { Button } from "../ui/Button";
import { auth, db } from "../../lib/firebase";
import { collection, onSnapshot, query, orderBy } from "firebase/firestore";
import { cn } from "../../lib/utils";
import { generateDeterministicStaffId } from "../../lib/staffId";

interface StaffReprimandPanelProps {
  user: any;
  targetStaffId?: string | null;
}

export default function StaffReprimandPanel({
  user,
  targetStaffId,
}: StaffReprimandPanelProps) {
  const [reprimands, setReprimands] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [selectedStaffId, setSelectedStaffId] = useState(targetStaffId || "");
  const [category, setCategory] = useState("PERIMETER_BREACH");
  const [reason, setReason] = useState("");
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const role = String(user?.role || "").toUpperCase();
  const isSuper = user?.isSuper === true || user?.email?.toLowerCase() === "princewill.iwuoha@gmail.com";
  const canIssue = isSuper || role === "ADMIN" || role === "RN";
  const canSuperAdminActions = isSuper;

  const loadReprimands = async () => {
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch("/api/reprimands", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.reprimands)) {
          setReprimands(data.reprimands);
        }
      }
    } catch {
      // fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReprimands();
    const interval = setInterval(loadReprimands, 10000);
    return () => clearInterval(interval);
  }, []);

  const handleIssueStrike = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaffId || !reason.trim()) {
      setErrorMsg("Select a staff ID and enter a reason.");
      return;
    }
    setErrorMsg(null);

    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch("/api/reprimands/issue", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          staffId: selectedStaffId,
          category,
          reason: reason.trim(),
          issuerRole: isSuper ? "SUPERADMIN" : role,
          issuerName: user?.fullName || user?.email || "Supervisor",
          issuerStaffId:
            user?.staffId ||
            user?.staff_id ||
            (user?.uid || user?.id
              ? generateDeterministicStaffId(String(user.uid || user.id), String(role || "ADMIN"), isSuper)
              : "ID-PENDING"),
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to issue reprimand.");

      setActionNotice(`Successfully issued ${data.reprimand.strikeNumber}-strike reprimand.`);
      setShowIssueModal(false);
      setReason("");
      loadReprimands();
      setTimeout(() => setActionNotice(null), 5000);
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not issue reprimand.");
    }
  };

  const handleAcknowledge = async (strikeId: string) => {
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch(`/api/reprimands/${strikeId}/acknowledge`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        loadReprimands();
      }
    } catch {
      // ignore
    }
  };

  const handleRevoke = async (strikeId: string) => {
    const revokeReason = prompt("Enter mandatory audit reason to revoke/decrement strike (Super Admin only):");
    if (!revokeReason || revokeReason.trim().length < 5) return;

    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch(`/api/reprimands/${strikeId}/revoke`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ revokeReason: revokeReason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Could not revoke strike.");
      loadReprimands();
    } catch (err: any) {
      alert(err.message);
    }
  };

  return (
    <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E6EAF0] pb-4">
        <div>
          <h3 className="text-lg font-bold text-[#212E61] tracking-tight">
            Centralized 3-Strike Reprimand System
          </h3>
          <p className="text-xs text-[#667085] mt-0.5">
            Progressive disciplinary tracking · Strike 1 &amp; 2 (Probation) · Strike 3 (Suspension Lockout)
          </p>
        </div>

        {canIssue && (
          <Button
            type="button"
            size="sm"
            onClick={() => setShowIssueModal(true)}
            className="gap-2 bg-[#991B1B] hover:bg-[#7F1D1D] text-white"
          >
            <ShieldAlert size={15} />
            Issue Formal Reprimand
          </Button>
        )}
      </div>

      {actionNotice && (
        <div className="p-3.5 bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-xs font-semibold rounded-xl flex items-center gap-2">
          <CheckCircle2 size={16} />
          <span>{actionNotice}</span>
        </div>
      )}

      <div className="space-y-3">
        {reprimands.map((r) => {
          const isStrike3 = r.strikeNumber >= 3;
          const isRevoked = r.status === "REVOKED_BY_SUPERADMIN";
          const isAcked = Boolean(r.acknowledgedAtIso);

          return (
            <div
              key={r.strikeId}
              className={cn(
                "p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors",
                isRevoked
                  ? "bg-slate-50 border-slate-200 opacity-60 line-through"
                  : isStrike3
                  ? "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
                  : "bg-[#FEF3C7]/40 border-[#FDE68A] text-[#92400E]"
              )}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span className="px-2.5 py-0.5 rounded-md bg-[#212E61] text-[#CEA663]">
                    {r.staffId}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white/80 border border-current/20">
                    Strike {r.strikeNumber} of 3 ({r.category})
                  </span>
                  <span className="text-[11px] tabular-nums opacity-80">
                    Issued by {r.issuedByName} ({r.issuedByRole}) · {r.timestampWat}
                  </span>
                </div>
                <p className="text-sm font-semibold break-words">{r.reason}</p>
                <p className="text-xs opacity-90">
                  Status: {isRevoked ? "Revoked by Super Admin" : r.status} {isAcked ? "· Acknowledged" : "· Pending Acknowledgment"}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {!isAcked && !isRevoked && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleAcknowledge(r.strikeId)}
                    className="bg-white text-[#212E61] border-[#212E61] text-xs"
                  >
                    Acknowledge Notice
                  </Button>
                )}
                {canSuperAdminActions && !isRevoked && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleRevoke(r.strikeId)}
                    className="bg-white text-[#991B1B] border-[#FECACA] text-xs hover:bg-[#FEF2F2]"
                  >
                    Revoke Strike
                  </Button>
                )}
              </div>
            </div>
          );
        })}

        {reprimands.length === 0 && (
          <div className="py-12 text-center text-sm text-[#667085] font-semibold">
            No active compliance reprimands recorded. All staff in good standing.
          </div>
        )}
      </div>

      {/* Issue Modal */}
      {showIssueModal && (
        <div className="fixed inset-0 bg-[#212E61]/70 backdrop-blur-xs z-[200] flex items-center justify-center p-4">
          <form
            onSubmit={handleIssueStrike}
            className="w-full max-w-lg bg-white rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#212E61]">Issue Formal Reprimand (Strike 1 or 2)</h3>
              <button
                type="button"
                onClick={() => setShowIssueModal(false)}
                className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600 hover:bg-slate-200"
              >
                ✕
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold rounded-xl">
                {errorMsg}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">
                  Target Staff ID (e.g. VACS-CG-4812)
                </label>
                <input
                  type="text"
                  required
                  value={selectedStaffId}
                  onChange={(e) => setSelectedStaffId(e.target.value)}
                  placeholder="VACS-CG-XXXX"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm font-semibold text-[#263044]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">
                  Violation Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm font-semibold text-[#263044]"
                >
                  <option value="PERIMETER_BREACH">Perimeter Deviation / Geofence Breach</option>
                  <option value="HEARTBEAT_ABANDONMENT">Heartbeat Abandonment / Lost Signal</option>
                  <option value="OVERDUE_BREAK">Overdue Break / Errand Exceeded</option>
                  <option value="FAKE_PROOF_UPLOAD">Fake Proof / Non-Live Camera Upload</option>
                  <option value="MISCONDUCT">General Conduct / Protocol Breach</option>
                  <option value="LATE_ARRIVAL">Late Arrival / Missed Shift Window</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">
                  Reason &amp; Clinical/Operational Details
                </label>
                <textarea
                  rows={3}
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Describe the verified infraction with time and client details..."
                  className="w-full p-3.5 rounded-xl border border-[#E6EAF0] text-sm text-[#263044] outline-none"
                />
              </div>

              {!isSuper && (
                <p className="text-[11px] font-semibold text-[#92400E] bg-[#FEF3C7] p-2.5 rounded-lg border border-[#FDE68A]">
                  Note: Coordinators and RNs can issue Strike 1 or 2 only. Strike 3 and strike revocations require Super Admin clearance.
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowIssueModal(false)}
              >
                Cancel
              </Button>
              <Button type="submit" className="bg-[#991B1B] hover:bg-[#7F1D1D] text-white">
                Issue Notice
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
