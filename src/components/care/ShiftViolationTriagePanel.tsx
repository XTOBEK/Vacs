import React, { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, ShieldAlert, XCircle } from "lucide-react";
import { Button } from "../ui/Button";
import { auth } from "../../lib/firebase";
import { cn } from "../../lib/utils";
import { safeParseJson } from "../../lib/safeJson";

interface ShiftViolationTriagePanelProps {
  user: any;
}

export default function ShiftViolationTriagePanel({
  user,
}: ShiftViolationTriagePanelProps) {
  const [violations, setViolations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const loadViolations = async () => {
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch("/api/violation-flags", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await safeParseJson(res);
        if (Array.isArray(data.violations)) {
          setViolations(data.violations);
        }
      }
    } catch {
      // fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadViolations();
    const interval = setInterval(loadViolations, 10000);
    return () => clearInterval(interval);
  }, []);

  const handleTriage = async (id: string, action: "DISMISS" | "ESCALATE") => {
    const note = prompt(
      action === "DISMISS"
        ? "Enter dismissal note:"
        : "Enter reason to escalate violation into formal reprimand:"
    );
    if (!note || note.trim().length < 3) return;

    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch(`/api/violation-flags/${id}/triage`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action,
          resolutionNote: note.trim(),
          reviewerName: user?.fullName || user?.email || "Supervisor",
          reviewerRole: user?.role || "ADMIN",
        }),
      });

      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data?.error || "Could not process violation.");

      setActionNotice(
        action === "DISMISS"
          ? "Violation flag dismissed successfully."
          : "Violation successfully escalated to formal reprimand strike."
      );
      loadViolations();
      setTimeout(() => setActionNotice(null), 5000);
    } catch (err: any) {
      setActionNotice(err?.message || "Could not process violation right now.");
      setTimeout(() => setActionNotice(null), 5000);
    }
  };

  return (
    <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E6EAF0] pb-4">
        <div>
          <h3 className="text-lg font-bold text-[#212E61] tracking-tight">
            Shift Telemetry Violation Triage Queue
          </h3>
          <p className="text-xs text-[#667085] mt-0.5">
            Automated alerts (Geofence Breach, Heartbeat Abandonment, Overdue Break) awaiting supervisor review
          </p>
        </div>
      </div>

      {actionNotice && (
        <div className="p-3.5 bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-xs font-semibold rounded-xl flex items-center gap-2">
          <CheckCircle2 size={16} />
          <span>{actionNotice}</span>
        </div>
      )}

      <div className="space-y-3">
        {violations.map((v) => {
          const isPending = v.status === "PENDING" || !v.status;

          return (
            <div
              key={v.id}
              className={cn(
                "p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4",
                isPending
                  ? "bg-[#FEF3C7]/40 border-[#FDE68A] text-[#92400E]"
                  : "bg-slate-50 border-slate-200 text-slate-500 opacity-80"
              )}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span className="px-2.5 py-0.5 rounded-md bg-[#212E61] text-[#CEA663]">
                    {v.staffId} ({v.staffName})
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white/80 border border-current/20">
                    {v.flagType}
                  </span>
                  <span className="text-[11px] tabular-nums opacity-80">
                    Client: {v.clientName} · {v.createdAtWat}
                  </span>
                </div>
                <p className="text-sm font-semibold break-words">{v.detail}</p>
                <p className="text-xs opacity-90">Status: {v.status || "PENDING_REVIEW"}</p>
              </div>

              {isPending && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleTriage(v.id, "DISMISS")}
                    className="bg-white text-[#212E61] border-[#212E61] text-xs"
                  >
                    Dismiss Flag
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleTriage(v.id, "ESCALATE")}
                    className="bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-xs"
                  >
                    Escalate to Strike
                  </Button>
                </div>
              )}
            </div>
          );
        })}

        {violations.length === 0 && (
          <div className="py-10 text-center text-sm text-[#667085] font-semibold">
            No pending shift telemetry violation flags.
          </div>
        )}
      </div>
    </div>
  );
}
