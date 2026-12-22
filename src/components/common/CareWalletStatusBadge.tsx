import React, { useCallback, useEffect, useState } from "react";
import { Lock, RefreshCw, ShieldCheck } from "lucide-react";
import { cn } from "../../lib/utils";
import { getAuthenticatedHeaders } from "../../lib/rbac";
import type { WalletOperationalStatusDTO } from "../../lib/serviceCredits";

const STATUS_BADGE_MAP: Record<string, string> = {
  FUNDED: "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]",
  UNDERFUNDED: "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]",
  PAUSED: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
};

export function CareWalletStatusPill({
  status,
}: {
  status: "FUNDED" | "UNDERFUNDED" | "PAUSED";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-bold tracking-wide",
        STATUS_BADGE_MAP[status] || STATUS_BADGE_MAP.UNDERFUNDED
      )}
    >
      {status}
    </span>
  );
}

/**
 * Strictly read-only Care Wallet operational indicator for Coordinators and RN Supervisors.
 * Displays ONLY status (FUNDED | UNDERFUNDED | PAUSED) — never exact Naira balances,
 * transactions, top-ups, adjustments, bank transfers, or refund records.
 */
export function CareWalletOperationalList({ roleLabel }: { roleLabel: string }) {
  const [statuses, setStatuses] = useState<WalletOperationalStatusDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const fetchStatuses = useCallback(async () => {
    try {
      setLoading(true);
      const headers = await getAuthenticatedHeaders();
      const res = await fetch("/api/wallets/operational-status", { headers });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.statuses)) {
        setStatuses(data.statuses);
      }
    } catch {
      // non-blocking
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatuses();
  }, [fetchStatuses]);

  const filtered = statuses.filter((item) =>
    `${item.clientName} ${item.clientId} ${item.beneficiaryId} ${item.operationalStatus}`
      .toLowerCase()
      .includes(search.toLowerCase().trim())
  );

  return (
    <div className="space-y-5 font-sans">
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-[#212E61] flex items-center gap-2">
            <ShieldCheck size={20} className="text-[#86602B]" />
            Client Care Wallet Status (Read-Only)
          </h2>
          <p className="text-xs sm:text-sm text-[#667085] mt-1">
            {roleLabel} view shows care funding readiness only (FUNDED, UNDERFUNDED, or PAUSED). Wallet balances and financial records stay locked to Super Admin and Client Owners.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchStatuses}
          className="h-10 px-3.5 rounded-xl border border-[#CBD5E1] text-xs font-bold text-[#212E61] bg-[#F7F8FA] hover:bg-white inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <RefreshCw size={14} /> Refresh Status
        </button>
      </div>

      <div className="p-3.5 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] text-xs text-[#212E61] flex items-center gap-2">
        <Lock size={15} className="shrink-0" />
        <span>
          Financial Privacy Boundary Enforced: Exact Naira balances, receipts, refunds, bank details, and wallet ledgers are hidden from Coordinator &amp; RN portals.
        </span>
      </div>

      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-[#E6EAF0] flex flex-wrap items-center justify-between gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter client name or status..."
            className="h-10 px-3.5 rounded-xl border border-[#CBD5E1] text-xs w-full sm:w-72"
          />
          <span className="text-xs font-semibold text-[#667085] tabular-nums">
            {filtered.length} client {filtered.length === 1 ? "account" : "accounts"}
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-[#667085]">Checking Care Wallet statuses...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#667085]">No client Care Wallets recorded yet.</div>
        ) : (
          <div className="divide-y divide-[#E6EAF0]">
            {filtered.map((row) => (
              <div
                key={`${row.clientId}-${row.beneficiaryId}`}
                className="px-5 py-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#212E61] truncate">{row.clientName}</p>
                  <p className="text-[11px] text-[#667085] font-mono truncate">
                    Client Ref: {row.clientId}
                  </p>
                </div>
                <CareWalletStatusPill status={row.operationalStatus} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
