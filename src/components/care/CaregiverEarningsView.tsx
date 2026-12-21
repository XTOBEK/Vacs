import React, { useEffect, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Lock,
  ShieldCheck,
  Wallet,
  Users,
} from "lucide-react";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import {
  DEFAULT_RATE_CARD,
  RateCardConfig,
  formatNaira,
  normalizeRateCardConfig,
} from "../../lib/vacsTypes";
import { aggregatePayrollByCaregiver } from "../../lib/payrollEngine";
import { usePayrollShifts } from "../../lib/payrollStore";

interface CaregiverEarningsViewProps {
  user: any;
  basePath: string;
}

export default function CaregiverEarningsView({ user, basePath }: CaregiverEarningsViewProps) {
  const caregiverId = user?.uid || user?.id || "caregiver-a-amaka";
  const { shifts, loading } = usePayrollShifts({ caregiverId });
  const [rateCard, setRateCard] = useState<RateCardConfig>(DEFAULT_RATE_CARD);
  const [selectedTab, setSelectedTab] = useState<"ALL" | "VERIFIED" | "PENDING_FLAGGED" | "PAID">("ALL");

  useEffect(() => {
    fetch("/api/rate-card")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.rateCard?.tiers) {
          setRateCard(normalizeRateCardConfig(data.rateCard));
        }
      })
      .catch(() => {});
  }, []);

  const { caregivers } = aggregatePayrollByCaregiver(shifts, rateCard, caregiverId);

  const summary = caregivers[0] || {
    caregiverName: user?.fullName || "Caregiver",
    rank: user?.rank || "PCA",
    assignedClientCount: 0,
    clientGroups: [],
    totalShiftCount: 0,
    totalVerifiedShiftPayNGN: 0,
    totalSubsistenceNGN: 0,
    totalDeductionsNGN: 0,
    netPayableNGN: 0,
    totalHoursWorked: 0,
    meetsMinWageFloor: true,
  };

  const filteredGroups = summary.clientGroups.map((group) => {
    const filteredShifts = group.shifts.filter((sh) => {
      if (selectedTab === "VERIFIED") return sh.verificationStatus === "VERIFIED" || sh.verificationStatus === "APPROVED";
      if (selectedTab === "PENDING_FLAGGED") return sh.verificationStatus === "PENDING_REVIEW" || sh.verificationStatus === "FLAGGED";
      if (selectedTab === "PAID") return sh.verificationStatus === "PAID";
      return true;
    });
    return { ...group, shifts: filteredShifts };
  }).filter((g) => g.shifts.length > 0);

  return (
    <div className="space-y-6 text-[#1E293B]">
      {/* Title & Read-Only Badge */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl sm:text-[28px] font-bold text-[#1E293B] tracking-tight">
              My Shift Earnings &amp; Payslip Ledger
            </h2>
            <span className="px-2.5 py-0.5 rounded-md bg-[#EEF6F6] border border-[#A3C7CF] text-[#0F4C5C] text-xs font-semibold">
              Read-Only Caregiver View
            </span>
          </div>
          <p className="text-sm font-medium text-[#475569] mt-1">
            Verified payouts aggregated across your assigned VACS clients under Nigeria rate card benchmarks.
          </p>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0F4C5C] text-white rounded-2xl p-5 space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-100">
            Net Payable Earnings
          </p>
          <p className="text-2xl sm:text-3xl font-bold tabular-nums">
            {formatNaira(summary.netPayableNGN)}
          </p>
          <p className="text-xs text-teal-100 tabular-nums">
            {summary.totalHoursWorked} total verified hours
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
            Assigned Clients
          </p>
          <p className="text-2xl sm:text-3xl font-bold text-[#1E293B] tabular-nums">
            {summary.assignedClientCount} Client{summary.assignedClientCount === 1 ? "" : "s"}
          </p>
          <p className="text-xs text-[#475569]">
            Multi-client shift aggregation
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
            Feeding &amp; Allowances
          </p>
          <p className="text-2xl sm:text-3xl font-bold text-[#065F46] tabular-nums">
            {formatNaira(summary.totalSubsistenceNGN)}
          </p>
          <p className="text-xs text-[#475569]">
            Separate subsistence line item
          </p>
        </div>

        <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-5 space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
            Nigeria Minimum Wage Floor
          </p>
          <p className="text-sm font-bold text-[#1E293B] tabular-nums">
            {formatNaira(70000)} / Month Benchmark
          </p>
          <p className="text-xs text-[#475569]">
            {summary.meetsMinWageFloor ? "Full-time compliant" : "Active shift block"}
          </p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2 p-3 bg-white border border-[#E2E8F0] rounded-2xl">
        {(
          [
            { id: "ALL", label: "All Shifts" },
            { id: "VERIFIED", label: "Verified & Approved" },
            { id: "PENDING_FLAGGED", label: "Pending or Flagged" },
            { id: "PAID", label: "Disbursed / Paid" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSelectedTab(t.id)}
            className={cn(
              "px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer min-h-[44px]",
              selectedTab === t.id
                ? "bg-[#0F4C5C] text-white"
                : "text-[#475569] hover:text-[#1E293B] hover:bg-[#F8FAFC]"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Client Subtotal Groups */}
      {loading ? (
        <div className="p-12 text-center text-sm text-[#475569] bg-white rounded-2xl border border-[#E2E8F0]">
          Loading your shift earnings ledger...
        </div>
      ) : filteredGroups.length === 0 ? (
        <div className="p-12 text-center text-sm text-[#475569] bg-white rounded-2xl border border-[#E2E8F0]">
          No shift records match the selected filter.
        </div>
      ) : (
        <div className="space-y-6">
          {filteredGroups.map((group, idx) => (
            <div
              key={group.clientId}
              className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs"
            >
              <div className="p-4 sm:p-5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#EEF6F6] text-[#0F4C5C] text-xs font-bold tabular-nums">
                      Assigned Client {idx + 1}
                    </span>
                    <h3 className="text-base sm:text-lg font-bold text-[#1E293B] break-words">
                      {group.clientName}
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-md bg-white border border-[#E2E8F0] text-xs font-semibold text-[#475569]">
                      {group.serviceTierLabel}
                    </span>
                  </div>
                  <p className="text-xs text-[#475569] tabular-nums">
                    {group.shiftCount} recorded shift{group.shiftCount === 1 ? "" : "s"} · {group.totalHours} hours
                  </p>
                </div>

                <div className="text-left sm:text-right shrink-0">
                  <p className="text-xs font-semibold text-[#475569]">Client Subtotal</p>
                  <p className="text-xl font-bold text-[#0F4C5C] tabular-nums">
                    {formatNaira(group.clientSubtotalNGN)}
                  </p>
                </div>
              </div>

              <div className="divide-y divide-[#E2E8F0]">
                {group.shifts.map((sh) => (
                  <div key={sh.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#1E293B]">
                          {sh.shiftCategory}
                          {sh.activeDays > 1 ? ` (${sh.activeDays}-Day Block)` : ""}
                        </span>
                        <span
                          className={cn(
                            "px-2.5 py-0.5 rounded-md text-xs font-semibold border",
                            sh.verificationStatus === "VERIFIED"
                              ? "bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]"
                              : sh.verificationStatus === "APPROVED"
                              ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                              : sh.verificationStatus === "PAID"
                              ? "bg-[#0F4C5C] text-white border-[#0F4C5C]"
                              : sh.verificationStatus === "FLAGGED"
                              ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                              : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                          )}
                        >
                          {sh.verificationStatus}
                        </span>
                        {sh.rnVerified && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#065F46]">
                            <ShieldCheck size={13} /> RN Verified
                          </span>
                        )}
                      </div>

                      <p className="text-xs font-mono text-[#475569] tabular-nums">
                        {sh.shiftDate} · {sh.clockIn12hWAT} to {sh.clockOut12hWAT}
                      </p>

                      <p className="text-xs text-[#475569] break-words">
                        {sh.careLogNotes}
                      </p>

                      {sh.rnReviewNote && (
                        <p className="text-xs text-[#0F4C5C] font-medium">
                          RN Note: {sh.rnReviewNote}
                        </p>
                      )}
                    </div>

                    <div className="text-left sm:text-right shrink-0 tabular-nums">
                      <p className="text-xs text-[#475569]">
                        Base {formatNaira(sh.basePayNGN)} x {sh.appliedMultiplier.toFixed(2)}x
                      </p>
                      <p className="text-lg font-bold text-[#1E293B]">
                        {formatNaira(sh.shiftPayoutNGN)}
                      </p>
                      {sh.subsistenceNGN > 0 && (
                        <p className="text-xs text-[#0F4C5C]">
                          + {formatNaira(sh.subsistenceNGN)} feeding
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
