import { useEffect, useState } from "react";
import { Camera, CheckCircle2, Clock, ShieldCheck, X } from "lucide-react";
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { type ProofOfServiceRecord } from "../../lib/proofOfService";
import { getAuthenticatedHeaders } from "../../lib/rbac";
import { cn } from "../../lib/utils";

/**
 * STRICT READ-ONLY HR VIEW:
 * Exposes ONLY these 7 fields — zero care report narratives or RN notes:
 * clientId, caregiverId, shiftDate, clockIn (12-hr), clockOut (12-hr), cameraProofUrl, status.
 */
export default function ProofOfServiceModule({ roleHeader = "HR" }: { roleHeader?: string }) {
  const [records, setRecords] = useState<ProofOfServiceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<"ALL" | "VERIFIED" | "PENDING">("ALL");

  useEffect(() => {
    const sanitize = (raw: any): ProofOfServiceRecord => ({
      clientId: String(raw?.clientId || ""),
      caregiverId: String(raw?.caregiverId || ""),
      shiftDate: String(raw?.shiftDate || ""),
      clockIn: String(raw?.clockIn || ""),
      clockOut: String(raw?.clockOut || ""),
      cameraProofUrl: String(raw?.cameraProofUrl || ""),
      status: raw?.status === "VERIFIED" ? "VERIFIED" : "PENDING",
    });

    let active = true;
    const loadFromApi = async () => {
      try {
        const authHeaders = await getAuthenticatedHeaders();
        const res = await fetch("/api/proof-of-service", {
          headers: authHeaders,
        });
        if (!res.ok) return;
        const data = await res.json();
        if (active && Array.isArray(data.records) && data.records.length > 0) {
          setRecords(data.records.map(sanitize));
          setLoading(false);
        }
      } catch {
        // firestore stream will supply records
      }
    };
    void loadFromApi();

    const unsub = onSnapshot(
      collection(db, "proof_of_service"),
      (snap) => {
        const list = snap.docs
          .map((d) => sanitize(d.data()))
          .sort((a, b) => b.shiftDate.localeCompare(a.shiftDate));
        if (active) {
          setRecords(list);
          setLoading(false);
        }
      },
      () => {
        if (active) setLoading(false);
      }
    );

    return () => {
      active = false;
      unsub();
    };
  }, [roleHeader]);

  const filtered = records.filter((r) => filterStatus === "ALL" || r.status === filterStatus);
  const verifiedCount = records.filter((r) => r.status === "VERIFIED").length;
  const pendingCount = records.filter((r) => r.status === "PENDING").length;

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#212E61] tracking-tight flex items-center gap-2">
            <ShieldCheck size={24} className="text-[#CEA663]" />
            <span>Proof of Service (Read-Only)</span>
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Verified arrival/departure times and live camera captures for payroll confirmation. Care report narratives stay restricted to RN Oversight.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(["ALL", "VERIFIED", "PENDING"] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setFilterStatus(status)}
              className={cn(
                "min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap",
                filterStatus === status
                  ? "bg-[#212E61] text-white border-[#212E61]"
                  : "bg-white text-[#475569] border-[#E6EAF0] hover:bg-[#F7F8FA]"
              )}
            >
              {status === "ALL" ? `All (${records.length})` : status === "VERIFIED" ? `Verified (${verifiedCount})` : `Pending (${pendingCount})`}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        {/* Mobile card list */}
        <div className="md:hidden divide-y divide-[#E6EAF0]">
          {loading ? (
            <div className="py-10 px-4 text-center text-sm text-[#667085]">
              Loading Proof of Service records...
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-10 px-4 text-center text-sm text-[#667085]">
              No Proof of Service records available yet.
            </div>
          ) : (
            filtered.map((rec, idx) => (
              <div
                key={`mob-${rec.clientId}-${rec.caregiverId}-${rec.shiftDate}-${idx}`}
                className="p-4 space-y-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-[#212E61] truncate">{rec.clientId}</p>
                    <p className="text-[#475569] truncate">{rec.caregiverId}</p>
                  </div>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0",
                      rec.status === "VERIFIED"
                        ? "bg-[#D1FAE5] text-[#065F46]"
                        : "bg-[#FEF3C7] text-[#92400E]"
                    )}
                  >
                    {rec.status === "VERIFIED" ? <CheckCircle2 size={11} /> : <Clock size={11} />}
                    <span>{rec.status}</span>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#475569] tabular-nums">
                  <span>{rec.shiftDate}</span>
                  <span>In: <strong className="text-[#212E61]">{rec.clockIn || "—"}</strong></span>
                  <span>Out: <strong className="text-[#212E61]">{rec.clockOut || "On Duty"}</strong></span>
                </div>
                {rec.cameraProofUrl ? (
                  <button
                    type="button"
                    onClick={() => setPreviewUrl(rec.cameraProofUrl)}
                    className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#F7F0E4] text-[#86602B] font-bold hover:bg-[#EFE3CC] transition-colors"
                  >
                    <Camera size={14} />
                    <span>View Live Capture</span>
                  </button>
                ) : (
                  <p className="text-[#667085]">Pending capture</p>
                )}
              </div>
            ))
          )}
        </div>

        {/* Desktop table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[760px]">
            <thead className="bg-[#F7F8FA] border-b border-[#E6EAF0] text-[#475569] font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3.5 px-4">Client ID</th>
                <th className="py-3.5 px-4">Caregiver ID</th>
                <th className="py-3.5 px-4">Shift Date</th>
                <th className="py-3.5 px-4">Clock In (12-hr)</th>
                <th className="py-3.5 px-4">Clock Out (12-hr)</th>
                <th className="py-3.5 px-4">Live Camera Proof</th>
                <th className="py-3.5 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6EAF0]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-[#667085]">
                    Loading Proof of Service records...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-[#667085]">
                    No Proof of Service records available yet.
                  </td>
                </tr>
              ) : (
                filtered.map((rec, idx) => (
                  <tr key={`${rec.clientId}-${rec.caregiverId}-${rec.shiftDate}-${idx}`} className="hover:bg-[#F7F8FA]">
                    <td className="py-3.5 px-4 font-bold text-[#212E61]">{rec.clientId}</td>
                    <td className="py-3.5 px-4 font-medium text-[#475569]">{rec.caregiverId}</td>
                    <td className="py-3.5 px-4 text-[#475569] whitespace-nowrap">{rec.shiftDate}</td>
                    <td className="py-3.5 px-4 font-semibold text-[#212E61] whitespace-nowrap">{rec.clockIn || "—"}</td>
                    <td className="py-3.5 px-4 font-semibold text-[#475569] whitespace-nowrap">{rec.clockOut || "On Duty"}</td>
                    <td className="py-3.5 px-4">
                      {rec.cameraProofUrl ? (
                        <button
                          type="button"
                          onClick={() => setPreviewUrl(rec.cameraProofUrl)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F7F0E4] text-[#86602B] font-bold hover:bg-[#EFE3CC] transition-colors"
                        >
                          <Camera size={13} />
                          <span>View Live Capture</span>
                        </button>
                      ) : (
                        <span className="text-[#94A3B8]">Pending capture</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold",
                          rec.status === "VERIFIED"
                            ? "bg-[#D1FAE5] text-[#065F46]"
                            : "bg-[#FEF3C7] text-[#92400E]"
                        )}
                      >
                        {rec.status === "VERIFIED" ? <CheckCircle2 size={11} /> : <Clock size={11} />}
                        <span>{rec.status}</span>
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {previewUrl && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewUrl(null)}
        >
          <div
            className="bg-white rounded-2xl p-4 max-w-lg w-full space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#212E61]">Live Camera Capture (Read-Only)</span>
              <button
                type="button"
                onClick={() => setPreviewUrl(null)}
                aria-label="Close live capture"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg hover:bg-[#F7F8FA]"
              >
                <X size={18} />
              </button>
            </div>
            <img
              src={previewUrl}
              alt="Live camera proof capture"
              className="w-full rounded-xl border border-[#E6EAF0] object-contain max-h-[65vh]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
