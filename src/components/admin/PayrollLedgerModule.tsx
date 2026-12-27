import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import { DEFAULT_RATE_CARD, RateCardConfig, formatNaira } from "../../lib/vacsTypes";
import {
  CaregiverPayrollSummary,
  PayrollShiftRecord,
  PayrollShiftStatus,
  aggregatePayrollByCaregiver,
  exportPayrollLedgerCsv,
} from "../../lib/payrollEngine";
import { usePayrollShifts } from "../../lib/payrollStore";

interface PayrollLedgerModuleProps {
  isSuper: boolean;
  viewerRole?: "SUPERADMIN" | "ADMIN" | "HR";
  actorName: string;
  branchId: string;
  rateCard?: RateCardConfig;
  onPayoutSynced?: () => void;
  onToast?: (text: string, type?: "success" | "error") => void;
}

const STATUS_BADGE_MAP: Record<
  PayrollShiftStatus,
  { label: string; className: string }
> = {
  VERIFIED: {
    label: "Verified",
    className: "bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]",
  },
  PENDING_REVIEW: {
    label: "Pending Review",
    className: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
  },
  FLAGGED: {
    label: "Flagged",
    className: "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]",
  },
  APPROVED: {
    label: "Approved",
    className: "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]",
  },
  PAID: {
    label: "Paid",
    className: "bg-[#0F4C5C] text-white border-[#0F4C5C]",
  },
};

export default function PayrollLedgerModule({
  isSuper,
  viewerRole,
  actorName,
  branchId,
  rateCard = DEFAULT_RATE_CARD,
  onPayoutSynced,
  onToast,
}: PayrollLedgerModuleProps) {
  const isGlobalScope = isSuper || viewerRole === "HR";
  const actorRole: "SUPERADMIN" | "ADMIN" | "HR" = isSuper
    ? "SUPERADMIN"
    : viewerRole === "HR"
    ? "HR"
    : "ADMIN";
  const {
    shifts,
    loading,
    error,
    retry,
    adminResolveShift,
    runCaregiverBatchPayout,
    deleteShift,
    bulkDeleteShifts,
  } = usePayrollShifts({
    branchId,
    isSuper,
    viewerRole: actorRole,
  });

  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [caregiverFilter, setCaregiverFilter] = useState<string>("ALL");
  const [rankFilter, setRankFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedShiftId, setExpandedShiftId] = useState<string | null>(null);
  const [deductionDrafts, setDeductionDrafts] = useState<
    Record<string, { amount: string; reason: string }>
  >({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedShiftIds, setSelectedShiftIds] = useState<string[]>([]);
  const [confirmDeleteShiftId, setConfirmDeleteShiftId] = useState<string | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  const branchFilteredShifts = useMemo(() => {
    const base = isGlobalScope
      ? shifts
      : shifts.filter((s) => (s.branchId || "owerri").toLowerCase() === branchId.toLowerCase());
    return base;
  }, [shifts, isGlobalScope, branchId]);

  const { caregivers: allCaregivers, stats } = useMemo(
    () => aggregatePayrollByCaregiver(branchFilteredShifts, rateCard),
    [branchFilteredShifts, rateCard]
  );

  const displayShifts = useMemo(() => {
    return branchFilteredShifts.filter((s) => {
      if (statusFilter !== "ALL" && s.verificationStatus !== statusFilter) {
        return false;
      }
      if (caregiverFilter !== "ALL" && s.caregiverId !== caregiverFilter) {
        return false;
      }
      if (rankFilter !== "ALL") {
        const rankUpper = String(s.rank || "").toUpperCase();
        if (!rankUpper.includes(rankFilter)) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          s.caregiverName.toLowerCase().includes(q) ||
          s.clientName.toLowerCase().includes(q) ||
          String(s.rank || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [branchFilteredShifts, statusFilter, caregiverFilter, rankFilter, searchQuery]);

  const { caregivers: filteredSummaries } = useMemo(
    () => aggregatePayrollByCaregiver(displayShifts, rateCard),
    [displayShifts, rateCard]
  );

  const handleExportCsv = () => {
    const csv = exportPayrollLedgerCsv(filteredSummaries);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `VACS_Shift_Payroll_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast?.("Exported shift-based multi-client payroll ledger CSV.");
  };

  const handleShiftResolve = async (
    shift: PayrollShiftRecord,
    updates: Parameters<typeof adminResolveShift>[0]
  ) => {
    setBusyId(shift.id);
    const res = await adminResolveShift(updates);
    setBusyId(null);
    onToast?.(res.message, res.ok ? "success" : "error");
  };

  const handleBatchAction = async (
    cg: CaregiverPayrollSummary,
    action: "APPROVE" | "MARK_PAID"
  ) => {
    const eligibleShifts = cg.clientGroups
      .flatMap((g) => g.shifts)
      .filter((s) =>
        action === "APPROVE"
          ? s.verificationStatus === "VERIFIED"
          : s.verificationStatus === "VERIFIED" || s.verificationStatus === "APPROVED"
      );

    if (eligibleShifts.length === 0) {
      onToast?.(
        action === "APPROVE"
          ? "No Verified shifts ready to approve for this caregiver."
          : "No Verified or Approved shifts ready to mark Paid.",
        "error"
      );
      return;
    }

    const totalNet = eligibleShifts.reduce((sum, s) => sum + s.shiftPayoutNGN, 0);
    setBusyId(`CG-${cg.caregiverId}`);
    const res = await runCaregiverBatchPayout({
      caregiverId: cg.caregiverId,
      caregiverName: cg.caregiverName,
      branchId: cg.branchId,
      shiftIds: eligibleShifts.map((s) => s.id),
      netAmountNGN: totalNet,
      action,
      actorRole,
      actorName: actorName || (isSuper ? "Super Admin" : "Branch Coordinator"),
      payoutNotes: `${eligibleShifts.length} verified shifts across ${cg.assignedClientCount} client(s) (${cg.rank})`,
    });
    setBusyId(null);
    onToast?.(res.message, res.ok ? "success" : "error");
    onPayoutSynced?.();
  };

  const toggleShiftSelected = (shiftId: string) => {
    setSelectedShiftIds((prev) =>
      prev.includes(shiftId) ? prev.filter((id) => id !== shiftId) : [...prev, shiftId]
    );
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = displayShifts.map((s) => s.id);
    if (visibleIds.length === 0) return;
    const allSelected = visibleIds.every((id) => selectedShiftIds.includes(id));
    setSelectedShiftIds(allSelected ? [] : visibleIds);
  };

  const handleConfirmSingleDelete = async (shiftId: string) => {
    if (!isSuper) return;
    setBusyId(`DEL-${shiftId}`);
    const res = await deleteShift(shiftId);
    setBusyId(null);
    setConfirmDeleteShiftId(null);
    if (res.ok) {
      setSelectedShiftIds((prev) => prev.filter((id) => id !== shiftId));
      onPayoutSynced?.();
    }
    onToast?.(res.message, res.ok ? "success" : "error");
  };

  const handleConfirmBulkDelete = async () => {
    if (!isSuper || selectedShiftIds.length === 0) return;
    setBusyId("BULK-DEL");
    const res = await bulkDeleteShifts(selectedShiftIds);
    setBusyId(null);
    setConfirmBulkDelete(false);
    if (res.ok) {
      setSelectedShiftIds([]);
      onPayoutSynced?.();
    }
    onToast?.(res.message, res.ok ? "success" : "error");
  };

  return (
    <div className="space-y-6 text-[#1E293B]">
      {error && (
        <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs sm:text-sm font-semibold flex flex-wrap items-center justify-between gap-3">
          <span>Could not load payroll queue: {error}</span>
          <Button type="button" variant="outline" onClick={retry} className="h-9 px-3 rounded-lg text-xs border-[#FECACA] bg-white text-[#991B1B]">
            Retry
          </Button>
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0F4C5C] text-white rounded-2xl p-4 sm:p-5 space-y-1 min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-100">
            Net Verified Payroll
          </p>
          <p className="text-2xl font-bold tabular-nums">
            {branchFilteredShifts.length === 0 ? "—" : formatNaira(stats.totalNetPayableNGN)}
          </p>
          <p className="text-xs text-teal-100 tabular-nums">
            {branchFilteredShifts.length === 0
              ? "No verified shifts recorded yet"
              : `Care ${formatNaira(stats.totalGrossCarePayNGN)} + Feeding ${formatNaira(stats.totalSubsistenceNGN)}`}
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 space-y-1 min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
            Staff &amp; Eligible Shifts
          </p>
          <p className="text-2xl font-bold text-[#1E293B] tabular-nums">
            {stats.totalCaregivers} Staff · {stats.verifiedAndApprovedShifts + stats.paidShifts} Shifts
          </p>
          <p className="text-xs text-[#475569] tabular-nums">
            {stats.paidShifts} already paid out
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 space-y-1 min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
            Flagged &amp; Pending Review
          </p>
          <p className="text-2xl font-bold text-[#991B1B] tabular-nums">
            {stats.flaggedShifts} Flagged · {stats.pendingReviewShifts} Pending
          </p>
          <p className="text-xs text-[#475569]">
            Unverified or early-exit shifts pay ₦0 until resolved
          </p>
        </div>

        <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 space-y-1 min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
            Nigeria Benchmark &amp; Tier 5
          </p>
          <p className="text-sm font-bold text-[#1E293B] tabular-nums">
            Floor: {formatNaira(rateCard.benchmarks?.federalMinWageNgn || 70000)}/mo
          </p>
          <p className="text-xs text-[#475569] tabular-nums">
            Tier 5 Surge: ₦6,500/day · Feeding: ₦2,500/day
          </p>
        </div>
      </div>

      {/* Formula & Policy Reference */}
      <div className="rounded-2xl bg-[#EEF6F6] border border-[#A3C7CF] p-4 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#0F4C5C]">
            Shift-Based Multi-Client Payroll Formula (1 to 3 Clients per Caregiver)
          </p>
          <span className="text-xs font-semibold text-[#0F4C5C] tabular-nums">
            PCA 1.00x · HCA 1.15x · SCA I 1.30x · SCA II 1.45x
          </span>
        </div>
        <p className="text-xs sm:text-sm text-[#1E293B] leading-relaxed">
          Gross Caregiver Pay = Sum over Client 1 to 3 shifts of (Base Shift Rate x Rank Multiplier x Completion Factor) + Approved Overtime + Separate Subsistence (₦2,500/day when client does not provide meals) - Deductions. Overlapping clock-ins and unverified early sign-outs remain blocked at ₦0 until reviewed.
        </p>
      </div>

      {/* Filters & Export */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[#F8FAFC] p-4 rounded-2xl border border-[#E2E8F0]">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {(
            ["ALL", "FLAGGED", "PENDING_REVIEW", "VERIFIED", "APPROVED", "PAID"] as const
          ).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={cn(
                "px-3 py-2 min-h-[40px] rounded-xl text-xs font-semibold border transition-colors cursor-pointer",
                statusFilter === st
                  ? "bg-[#0F4C5C] text-white border-[#0F4C5C]"
                  : "bg-white text-[#475569] border-[#E2E8F0] hover:text-[#1E293B]"
              )}
            >
              {st === "ALL" ? "All Shifts" : STATUS_BADGE_MAP[st].label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search caregiver or client..."
            className="h-11 px-3.5 rounded-xl border border-[#E2E8F0] bg-white text-sm text-[#1E293B] min-w-[190px]"
          />
          <select
            aria-label="Filter by staff rank"
            value={rankFilter}
            onChange={(e) => setRankFilter(e.target.value)}
            className="h-11 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm font-medium text-[#1E293B]"
          >
            <option value="ALL">All Ranks</option>
            <option value="PCA">PCA (Level 1)</option>
            <option value="HCA">HCA (Level 2)</option>
            <option value="SCA I">SCA I (Level 3)</option>
            <option value="SCA II">SCA II (Level 4)</option>
          </select>
          <select
            aria-label="Filter by staff member"
            value={caregiverFilter}
            onChange={(e) => setCaregiverFilter(e.target.value)}
            className="h-11 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm font-medium text-[#1E293B]"
          >
            <option value="ALL">All Staff ({allCaregivers.length})</option>
            {allCaregivers.map((cg) => (
              <option key={cg.caregiverId} value={cg.caregiverId}>
                {cg.caregiverName} ({cg.rank})
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="outline"
            onClick={handleExportCsv}
            className="h-11 px-4 rounded-xl text-xs font-semibold gap-1.5"
          >
            <FileSpreadsheet size={15} className="text-emerald-600" />
            Export Payroll CSV
          </Button>
        </div>
      </div>

      {/* Super Admin Bulk Delete Bar */}
      {isSuper && displayShifts.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-xs sm:text-sm">
          <label className="inline-flex items-center gap-2 font-semibold text-[#991B1B] cursor-pointer">
            <input
              type="checkbox"
              checked={
                displayShifts.length > 0 &&
                displayShifts.every((s) => selectedShiftIds.includes(s.id))
              }
              onChange={toggleSelectAllVisible}
              className="w-4 h-4 accent-[#991B1B]"
            />
            <span>
              Select visible shifts ({selectedShiftIds.length} of {displayShifts.length} selected)
            </span>
          </label>
          {selectedShiftIds.length > 0 && !confirmBulkDelete && (
            <Button
              type="button"
              size="sm"
              variant="danger"
              disabled={busyId === "BULK-DEL"}
              onClick={() => setConfirmBulkDelete(true)}
              className="h-9 px-3.5 rounded-xl text-xs font-semibold gap-1.5"
            >
              <Trash2 size={14} />
              Delete Selected ({selectedShiftIds.length})
            </Button>
          )}
          {selectedShiftIds.length > 0 && confirmBulkDelete && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[#991B1B]">
                Permanently delete {selectedShiftIds.length} shift{selectedShiftIds.length === 1 ? "" : "s"}?
              </span>
              <Button
                type="button"
                size="sm"
                variant="danger"
                disabled={busyId === "BULK-DEL"}
                onClick={handleConfirmBulkDelete}
                className="h-9 px-3 rounded-xl text-xs font-semibold"
              >
                {busyId === "BULK-DEL" ? "Deleting..." : "Confirm Delete"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busyId === "BULK-DEL"}
                onClick={() => setConfirmBulkDelete(false)}
                className="h-9 px-3 rounded-xl text-xs font-semibold bg-white"
              >
                Cancel
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Multi-Client Caregiver Payroll Cards */}
      {loading && filteredSummaries.length === 0 ? (
        <div className="p-8 text-center text-sm text-[#475569] bg-white rounded-2xl border border-[#E2E8F0]">
          Loading multi-client shift payroll ledger...
        </div>
      ) : branchFilteredShifts.length === 0 ? (
        <div className="p-8 text-center space-y-1.5 bg-white rounded-2xl border border-[#E2E8F0]">
          <p className="text-sm font-semibold text-[#1E293B]">
            No payroll shift records yet
          </p>
          <p className="text-xs text-[#475569]">
            Completed shifts approved by RN Oversight will appear here automatically.
          </p>
        </div>
      ) : filteredSummaries.length === 0 ? (
        <div className="p-8 text-center text-sm text-[#475569] bg-white rounded-2xl border border-[#E2E8F0]">
          No shifts match the selected payroll filters.
        </div>
      ) : (
        <div className="space-y-5">
          {filteredSummaries.map((cg) => {
            const approvableCount = cg.clientGroups
              .flatMap((g) => g.shifts)
              .filter((s) => s.verificationStatus === "VERIFIED").length;
            const payableCount = cg.clientGroups
              .flatMap((g) => g.shifts)
              .filter(
                (s) =>
                  s.verificationStatus === "VERIFIED" ||
                  s.verificationStatus === "APPROVED"
              ).length;

            return (
              <div
                key={cg.caregiverId}
                className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs"
              >
                {/* Caregiver Summary Header */}
                <div className="p-4 sm:p-5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-bold text-[#1E293B]">
                        {cg.caregiverName}
                      </h3>
                      <span className="px-2.5 py-0.5 rounded-md bg-[#0F4C5C] text-white text-xs font-semibold tabular-nums">
                        {cg.rank} · {cg.rankMultiplier.toFixed(2)}x
                      </span>
                      <span className="px-2.5 py-0.5 rounded-md bg-white border border-[#E2E8F0] text-xs font-semibold text-[#1E293B] tabular-nums inline-flex items-center gap-1">
                        <Users size={13} className="text-[#0F4C5C]" />
                        {cg.assignedClientCount} Client{cg.assignedClientCount === 1 ? "" : "s"}
                      </span>
                      <span
                        className={cn(
                          "px-2.5 py-0.5 rounded-md text-xs font-semibold border",
                          cg.meetsMinWageFloor
                            ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                            : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                        )}
                      >
                        {cg.meetsMinWageFloor
                          ? "Above ₦70,000 Floor"
                          : "Partial Cycle (< ₦70,000 Floor)"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#475569] tabular-nums">
                      <span>Eligible Shifts: {cg.eligibleShiftCount}/{cg.totalShiftCount}</span>
                      <span>Total Hours: {cg.totalHoursWorked}h</span>
                      <span>Verified Shift Pay: {formatNaira(cg.totalVerifiedShiftPayNGN)}</span>
                      <span>Subsistence: {formatNaira(cg.totalSubsistenceNGN)}</span>
                      <span>Deductions: {formatNaira(cg.totalDeductionsNGN)}</span>
                    </div>

                    {cg.rotationWarning && (
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#FEF3C7] border border-[#FDE68A] text-xs font-semibold text-[#92400E]">
                        <AlertTriangle size={14} className="shrink-0" />
                        <span>{cg.rotationWarning}</span>
                      </div>
                    )}
                  </div>

                  {/* Caregiver Net Payable & Batch Actions */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
                    <div className="p-3 rounded-xl bg-white border border-[#E2E8F0] text-left sm:text-right min-w-[160px]">
                      <p className="text-xs font-semibold text-[#475569]">
                        Net Payable Total
                      </p>
                      <p className="text-xl font-bold text-[#0F4C5C] tabular-nums">
                        {formatNaira(cg.netPayableNGN)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={approvableCount === 0 || busyId === `CG-${cg.caregiverId}`}
                        onClick={() => handleBatchAction(cg, "APPROVE")}
                        className="min-h-[44px] px-3.5 rounded-xl text-xs font-semibold"
                      >
                        Approve Verified ({approvableCount})
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={payableCount === 0 || busyId === `CG-${cg.caregiverId}`}
                        onClick={() => handleBatchAction(cg, "MARK_PAID")}
                        className="min-h-[44px] px-3.5 rounded-xl bg-[#0F4C5C] hover:bg-[#0B3945] text-white text-xs font-semibold gap-1.5"
                      >
                        <Wallet size={14} />
                        Mark Paid ({payableCount})
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Grouped Assigned Clients (Client 1, 2, 3) */}
                <div className="divide-y divide-[#E2E8F0]">
                  {cg.clientGroups.map((group, idx) => (
                    <div key={group.clientId} className="p-4 sm:p-5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#F1F5F9]">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-[#F1F5F9] text-[#1E293B] text-xs font-bold tabular-nums">
                              Client {idx + 1}
                            </span>
                            <h4 className="text-base font-bold text-[#1E293B] break-words">
                              {group.clientName}
                            </h4>
                            <span className="px-2.5 py-0.5 rounded-md bg-[#EEF6F6] border border-[#A3C7CF] text-xs font-semibold text-[#0F4C5C]">
                              {group.serviceTierLabel}
                            </span>
                          </div>
                          <p className="text-xs text-[#475569] tabular-nums">
                            Morning: {group.countsByCategory["Morning Shift"]} · Daytime:{" "}
                            {group.countsByCategory["Daytime Shift"]} · Graveyard:{" "}
                            {group.countsByCategory["Graveyard Shift"]} · 24-Hr Live-In:{" "}
                            {group.countsByCategory["24-Hour Live-In"]}
                          </p>
                        </div>

                        <div className="text-left sm:text-right shrink-0">
                          <p className="text-xs font-semibold text-[#475569]">
                            Client Subtotal
                          </p>
                          <p className="text-base font-bold text-[#1E293B] tabular-nums">
                            {formatNaira(group.clientSubtotalNGN)}
                          </p>
                          {group.subsistenceNGN > 0 && (
                            <p className="text-xs text-[#0F4C5C] tabular-nums">
                              Includes {formatNaira(group.subsistenceNGN)} feeding
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Shift Line Items */}
                      <div className="space-y-2.5">
                        {group.shifts.map((sh) => {
                          const badge = STATUS_BADGE_MAP[sh.verificationStatus];
                          const isExpanded = expandedShiftId === sh.id;
                          const draft = deductionDrafts[sh.id] || {
                            amount: String(sh.deductionNGN || 0),
                            reason: sh.deductionReason || "",
                          };

                          return (
                            <div
                              key={sh.id}
                              className={cn(
                                "p-3.5 rounded-xl border space-y-2.5",
                                sh.verificationStatus === "FLAGGED"
                                  ? "bg-[#FEF2F2] border-[#FECACA]"
                                  : sh.verificationStatus === "PENDING_REVIEW"
                                  ? "bg-[#FFFBEB] border-[#FDE68A]"
                                  : "bg-[#F8FAFC] border-[#E2E8F0]"
                              )}
                            >
                              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                                <div className="space-y-1 min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    {isSuper && (
                                      <input
                                        type="checkbox"
                                        aria-label={`Select shift ${sh.id}`}
                                        checked={selectedShiftIds.includes(sh.id)}
                                        onChange={() => toggleShiftSelected(sh.id)}
                                        className="w-4 h-4 accent-[#991B1B] shrink-0"
                                      />
                                    )}
                                    <span className="text-sm font-bold text-[#1E293B]">
                                      {sh.shiftCategory}
                                      {sh.activeDays > 1 ? ` (${sh.activeDays}-Day Block)` : ""}
                                    </span>
                                    <span
                                      className={cn(
                                        "px-2.5 py-0.5 rounded-md text-xs font-semibold border",
                                        badge.className
                                      )}
                                    >
                                      {badge.label}
                                    </span>
                                    {sh.rnVerified ? (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-[#A7F3D0] text-xs font-semibold text-[#065F46]">
                                        <ShieldCheck size={12} /> RN Verified
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-[#E2E8F0] text-xs font-semibold text-[#475569]">
                                        Pending RN
                                      </span>
                                    )}
                                    {sh.shiftAssignmentRole === "PRIMARY" && (
                                      <span className="px-2 py-0.5 rounded-md bg-white border border-[#E2E8F0] text-xs font-semibold text-[#1E293B]">
                                        Primary Continuity
                                      </span>
                                    )}
                                    {sh.shiftAssignmentRole === "RELIEF" && (
                                      <span className="px-2 py-0.5 rounded-md bg-[#EEF6F6] border border-[#A3C7CF] text-xs font-semibold text-[#0F4C5C]">
                                        Designated Relief
                                      </span>
                                    )}
                                    {sh.restGapFlagged && !sh.hrRestGapOverridden && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FEF3C7] border border-[#FDE68A] text-xs font-semibold text-[#92400E]">
                                        <ShieldAlert size={12} /> HR Rest-Gap Alert (&lt;8h)
                                      </span>
                                    )}
                                  </div>

                                  <p className="text-xs font-mono text-[#475569] tabular-nums">
                                    {sh.shiftDate} · {sh.clockIn12hWAT} to {sh.clockOut12hWAT} ·{" "}
                                    {sh.scheduledHours}h window
                                  </p>

                                  {sh.restGapFlagged && !sh.hrRestGapOverridden && sh.restGapNote && (
                                    <p className="text-xs font-semibold text-[#92400E] flex items-center gap-1.5">
                                      <AlertTriangle size={13} className="shrink-0" />
                                      <span>{sh.restGapNote}</span>
                                    </p>
                                  )}

                                  {sh.concurrencyBlocked && !sh.concurrencyOverridden && (
                                    <p className="text-xs font-semibold text-[#991B1B] flex items-center gap-1.5">
                                      <Lock size={13} className="shrink-0" />
                                      <span>{sh.concurrencyConflictNote}</span>
                                    </p>
                                  )}

                                  {sh.earlyExitFlagged && (
                                    <p className="text-xs font-semibold text-[#991B1B]">
                                      Early Sign-Out Flag: {sh.earlyExitReason || "Handover incomplete"}
                                    </p>
                                  )}

                                  {sh.overtimeMinutesRequested > 0 && (
                                    <p className="text-xs font-semibold text-[#92400E] tabular-nums">
                                      Overtime Requested: +{sh.overtimeMinutesRequested} mins (
                                      {sh.overtimeApproved
                                        ? `Approved +${formatNaira(sh.overtimePayNGN)}`
                                        : "Capped at ₦0 until approved"}
                                      )
                                    </p>
                                  )}

                                  {sh.rnReviewNote && (
                                    <p className="text-xs text-[#475569]">
                                      Note: {sh.rnReviewNote}
                                    </p>
                                  )}
                                </div>

                                {/* Right Column: Formula Math + Review Toggle */}
                                <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
                                  <div className="text-left sm:text-right space-y-0.5 tabular-nums">
                                    <p className="text-xs text-[#475569]">
                                      Base {formatNaira(sh.basePayNGN)} x{" "}
                                      {sh.appliedMultiplier.toFixed(2)}x x{" "}
                                      {sh.completionFactor.toFixed(2)}
                                      {sh.overtimePayNGN > 0
                                        ? ` + ${formatNaira(sh.overtimePayNGN)} OT`
                                        : ""}
                                    </p>
                                    <p className="text-base font-bold text-[#1E293B]">
                                      Net Line: {formatNaira(sh.shiftPayoutNGN)}
                                    </p>
                                    <p className="text-xs text-[#475569]">
                                      Feeding: {formatNaira(sh.subsistenceNGN)} · Ded:{" "}
                                      {formatNaira(sh.deductionNGN)}
                                    </p>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2">
                                    {sh.verificationStatus !== "PAID" && (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() =>
                                          setExpandedShiftId(isExpanded ? null : sh.id)
                                        }
                                        className="min-h-[40px] px-3 rounded-xl text-xs font-semibold"
                                      >
                                        {isExpanded ? "Close Controls" : "Review / Adjust"}
                                      </Button>
                                    )}
                                    {isSuper && confirmDeleteShiftId !== sh.id && (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        disabled={busyId === `DEL-${sh.id}`}
                                        onClick={() => setConfirmDeleteShiftId(sh.id)}
                                        className="min-h-[40px] px-2.5 rounded-xl text-xs font-semibold border-[#FECACA] text-[#991B1B] hover:bg-[#FEF2F2] gap-1"
                                        title="Delete test or invalid shift record"
                                      >
                                        <Trash2 size={13} />
                                        Delete
                                      </Button>
                                    )}
                                    {isSuper && confirmDeleteShiftId === sh.id && (
                                      <div className="inline-flex items-center gap-1.5">
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant="danger"
                                          disabled={busyId === `DEL-${sh.id}`}
                                          onClick={() => handleConfirmSingleDelete(sh.id)}
                                          className="min-h-[40px] px-3 rounded-xl text-xs font-semibold"
                                        >
                                          {busyId === `DEL-${sh.id}` ? "Deleting..." : "Confirm"}
                                        </Button>
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant="outline"
                                          disabled={busyId === `DEL-${sh.id}`}
                                          onClick={() => setConfirmDeleteShiftId(null)}
                                          className="min-h-[40px] px-2.5 rounded-xl text-xs font-semibold"
                                        >
                                          Cancel
                                        </Button>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Expanded Coordinator / Super Admin Controls */}
                              {isExpanded && sh.verificationStatus !== "PAID" && (
                                <div className="pt-3 border-t border-[#E2E8F0] space-y-3 bg-white p-3 rounded-xl">
                                  <div className="flex flex-wrap gap-2">
                                    <Button
                                      type="button"
                                      size="sm"
                                      disabled={busyId === sh.id}
                                      onClick={() =>
                                        handleShiftResolve(sh, {
                                          shiftId: sh.id,
                                          actorRole,
                                          actorName,
                                          verificationStatus: "VERIFIED",
                                          completionFactor: 1.0,
                                          note: "Resolved full completion by admin review.",
                                        })
                                      }
                                      className="min-h-[40px] text-xs font-semibold"
                                    >
                                      Verify Full Shift (1.00x)
                                    </Button>

                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      disabled={busyId === sh.id}
                                      onClick={() =>
                                        handleShiftResolve(sh, {
                                          shiftId: sh.id,
                                          actorRole,
                                          actorName,
                                          verificationStatus: "VERIFIED",
                                          completionFactor: 0.5,
                                          note: "Pro-rated at 50% due to verified early departure.",
                                        })
                                      }
                                      className="min-h-[40px] text-xs font-semibold"
                                    >
                                      Pro-Rate Half Shift (0.50x)
                                    </Button>

                                    {sh.overtimeMinutesRequested > 0 && (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        disabled={busyId === sh.id}
                                        onClick={() =>
                                          handleShiftResolve(sh, {
                                            shiftId: sh.id,
                                            actorRole,
                                            actorName,
                                            overtimeApproved: !sh.overtimeApproved,
                                            verificationStatus:
                                              sh.verificationStatus === "PENDING_REVIEW"
                                                ? "VERIFIED"
                                                : sh.verificationStatus,
                                          })
                                        }
                                        className="min-h-[40px] text-xs font-semibold"
                                      >
                                        {sh.overtimeApproved
                                          ? "Cap Overtime (₦0)"
                                          : `Approve +${sh.overtimeMinutesRequested}m Overtime`}
                                      </Button>
                                    )}

                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      disabled={busyId === sh.id}
                                      onClick={() =>
                                        handleShiftResolve(sh, {
                                          shiftId: sh.id,
                                          actorRole,
                                          actorName,
                                          mealsProvidedByClient: !sh.mealsProvidedByClient,
                                          subsistenceNGN: sh.mealsProvidedByClient
                                            ? (rateCard.subsistence?.dailyFeedingAllowanceNgn || 2500) *
                                              sh.activeDays
                                            : 0,
                                        })
                                      }
                                      className="min-h-[40px] text-xs font-semibold"
                                    >
                                      {sh.mealsProvidedByClient
                                        ? "Grant Feeding Allowance (₦2,500/d)"
                                        : "Meals Provided (₦0 Feeding)"}
                                    </Button>

                                    {isSuper && sh.concurrencyBlocked && !sh.concurrencyOverridden && (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="danger"
                                        disabled={busyId === sh.id}
                                        onClick={() =>
                                          handleShiftResolve(sh, {
                                            shiftId: sh.id,
                                            actorRole: "SUPERADMIN",
                                            actorName,
                                            concurrencyOverridden: true,
                                            verificationStatus: "VERIFIED",
                                            completionFactor: 1.0,
                                            note: "Super Admin overrode concurrency block after dispatch verification.",
                                          })
                                        }
                                        className="min-h-[40px] text-xs font-semibold"
                                      >
                                        Super Admin: Override Concurrency Lock
                                      </Button>
                                    )}
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                                    <div>
                                      <label className="block text-xs font-semibold text-[#475569] mb-1">
                                        Deduction (₦ NGN)
                                      </label>
                                      <input
                                        type="number"
                                        min={0}
                                        value={draft.amount}
                                        onChange={(e) =>
                                          setDeductionDrafts((prev) => ({
                                            ...prev,
                                            [sh.id]: { ...draft, amount: e.target.value },
                                          }))
                                        }
                                        className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] text-sm tabular-nums"
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-xs font-semibold text-[#475569] mb-1">
                                        Deduction Reason
                                      </label>
                                      <input
                                        type="text"
                                        value={draft.reason}
                                        onChange={(e) =>
                                          setDeductionDrafts((prev) => ({
                                            ...prev,
                                            [sh.id]: { ...draft, reason: e.target.value },
                                          }))
                                        }
                                        placeholder="e.g. Advance repayment / verified shortage"
                                        className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] text-sm"
                                      />
                                    </div>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      disabled={busyId === sh.id}
                                      onClick={() =>
                                        handleShiftResolve(sh, {
                                          shiftId: sh.id,
                                          actorRole,
                                          actorName,
                                          deductionNGN: Math.max(0, Number(draft.amount || 0)),
                                          deductionReason: draft.reason,
                                        })
                                      }
                                      className="h-10 text-xs font-semibold"
                                    >
                                      Apply Deduction
                                    </Button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
