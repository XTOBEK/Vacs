import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  Download,
  FileCheck2,
  FileText,
  Lock,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/Button";
import { PayrollShiftRecord } from "../../lib/payrollEngine";
import { formatNaira, RateCardConfig } from "../../lib/vacsTypes";
import { formatWatDate, formatWatTime, getWatNowMs } from "../../lib/nigeriaTime";

export interface HrPayrollOverviewProps {
  staffWithEligibility: any[];
  payrollShifts: PayrollShiftRecord[];
  careLogs: any[];
  invoices: any[];
  payouts: any[];
  paymentProofs: any[];
  applications: any[];
  pendingAppsCount: number;
  rateCard: RateCardConfig;
  lastUpdatedAt: string | null;
  refreshing: boolean;
  onRefresh: () => void;
  loadErrors?: string[];
}

type QueueFilter = "ALL" | "ELIGIBLE" | "BLOCKED" | "AWAITING_RN" | "PAID";

type CashGateState = "CLEARED" | "BLOCKED" | "NO_INVOICE";

interface EnrichedPayrollRow {
  shift: PayrollShiftRecord;
  cashGateState: CashGateState;
  matchedInvoice: any | null;
  hasEvidence: boolean;
  hasBankDetails: boolean;
  rnApproved: boolean;
  isPaid: boolean;
  isEligible: boolean;
  blockers: string[];
  workflowStatusLabel: string;
}

function parseAnyTimestamp(value: any): number {
  if (!value) return 0;
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof value?.toMillis === "function") return value.toMillis();
  if (typeof value?.seconds === "number") return value.seconds * 1000;
  return 0;
}

function isInvoiceCleared(inv: any): boolean {
  const status = String(inv?.status || "").toUpperCase();
  return status === "PAID" || status === "PAID_CLEARED" || status === "CLEARED";
}

function staffHasBankAccount(staff: any): boolean {
  if (!staff) return false;
  const acct =
    staff.bankAccountNumber ||
    staff.accountNumber ||
    staff.bankInfo?.accountNumber ||
    staff.bankDetails?.accountNumber ||
    "";
  const bank =
    staff.bankName ||
    staff.bankInfo?.bankName ||
    staff.bankDetails?.bankName ||
    "";
  return String(acct).replace(/\D/g, "").length >= 10 && String(bank).trim().length > 0;
}

function formatShortTime(ts: number): string {
  if (!ts) return "—";
  try {
    return `${formatWatDate(new Date(ts).toISOString())} · ${formatWatTime(new Date(ts).toISOString(), false)}`;
  } catch {
    return new Date(ts).toLocaleDateString();
  }
}

function csvCell(value: unknown): string {
  const text = String(value ?? "").replace(/\r?\n/g, " ");
  if (text.includes(",") || text.includes('"')) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export default function HrPayrollOverview({
  staffWithEligibility,
  payrollShifts,
  careLogs,
  invoices,
  payouts,
  paymentProofs,
  applications,
  pendingAppsCount,
  lastUpdatedAt,
  refreshing,
  onRefresh,
  loadErrors = [],
}: HrPayrollOverviewProps) {
  const [queueFilter, setQueueFilter] = useState<QueueFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRow, setSelectedRow] = useState<EnrichedPayrollRow | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => getWatNowMs());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(getWatNowMs()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const staffById = useMemo(() => {
    const map = new Map<string, any>();
    for (const s of staffWithEligibility) {
      if (s?.id) map.set(String(s.id), s);
      if (s?.uid) map.set(String(s.uid), s);
    }
    return map;
  }, [staffWithEligibility]);

  const nonVoidedInvoices = useMemo(
    () => invoices.filter((inv) => String(inv?.status || "").toUpperCase() !== "VOIDED"),
    [invoices]
  );

  const clearedInvoices = useMemo(
    () => nonVoidedInvoices.filter(isInvoiceCleared),
    [nonVoidedInvoices]
  );

  const unpaidInvoices = useMemo(
    () => nonVoidedInvoices.filter((inv) => !isInvoiceCleared(inv)),
    [nonVoidedInvoices]
  );

  const pendingProofsCount = useMemo(
    () =>
      paymentProofs.filter((p) => {
        const st = String(p?.status || "PENDING").toUpperCase();
        return st === "PENDING" || st === "SUBMITTED" || st === "PENDING_REVIEW";
      }).length,
    [paymentProofs]
  );

  const verifiedLogsByShiftId = useMemo(() => {
    const set = new Set<string>();
    for (const log of careLogs) {
      const sid = String(log?.shiftId || log?.shift_id || "");
      const status = String(log?.status || "").toUpperCase();
      if (sid && (status === "VERIFIED" || status === "APPROVED" || log?.photoUrl || log?.clockInTime)) {
        set.add(sid);
      }
    }
    return set;
  }, [careLogs]);

  const paidPayoutIdsByShiftOrBatch = useMemo(() => {
    const set = new Set<string>();
    for (const p of payouts) {
      const status = String(p?.status || "").toUpperCase();
      if (status === "PAID" || status === "COMPLETED") {
        if (p?.shiftId) set.add(String(p.shiftId));
        if (p?.batchId) set.add(String(p.batchId));
        if (p?.id) set.add(String(p.id));
      }
    }
    return set;
  }, [payouts]);

  const enrichedRows = useMemo<EnrichedPayrollRow[]>(() => {
    return payrollShifts.map((shift) => {
      const clientIdNorm = String(shift.clientId || "").trim().toLowerCase();
      const clientNameNorm = String(shift.clientName || "").trim().toLowerCase();

      const matchingInvoices = nonVoidedInvoices.filter((inv) => {
        const invClientId = String(inv?.clientId || "").trim().toLowerCase();
        const invClientName = String(inv?.clientName || "").trim().toLowerCase();
        if (clientIdNorm && invClientId && invClientId === clientIdNorm) return true;
        if (clientNameNorm && invClientName && invClientName === clientNameNorm) return true;
        return false;
      });

      const paidInv = matchingInvoices.find(isInvoiceCleared) || null;
      const unpaidInv = matchingInvoices.find((inv) => !isInvoiceCleared(inv)) || null;
      const matchedInvoice = unpaidInv || paidInv || null;

      let cashGateState: CashGateState = "NO_INVOICE";
      if (paidInv && !unpaidInv) {
        cashGateState = "CLEARED";
      } else if (unpaidInv) {
        cashGateState = "BLOCKED";
      }

      const staffDoc = staffById.get(String(shift.caregiverId || ""));
      const hasBankDetails = staffHasBankAccount(staffDoc);
      const hasEvidence =
        verifiedLogsByShiftId.has(String(shift.id)) ||
        (Boolean(shift.clockIn12hWAT) && Boolean(shift.clockOut12hWAT) && Boolean(shift.handoverCompleted));
      const rnApproved = Boolean(shift.rnVerified);
      const isPaid =
        shift.verificationStatus === "PAID" ||
        (Boolean(shift.payoutBatchId) && paidPayoutIdsByShiftOrBatch.has(String(shift.payoutBatchId))) ||
        paidPayoutIdsByShiftOrBatch.has(String(shift.id));

      const blockers: string[] = [];
      if (!isPaid) {
        if (shift.concurrencyBlocked && !shift.concurrencyOverridden) {
          blockers.push("Overlapping shift conflict");
        }
        if (shift.restGapFlagged && !shift.hrRestGapOverridden) {
          blockers.push("Rest gap under minimum limit");
        }
        if (shift.earlyExitFlagged || shift.verificationStatus === "FLAGGED") {
          blockers.push("Flagged early exit or discrepancy");
        }
        if (!hasEvidence) {
          blockers.push("Missing clock-in/handover evidence");
        }
        if (!rnApproved) {
          blockers.push("Awaiting RN Supervisor approval");
        }
        if (cashGateState === "BLOCKED") {
          const ref = unpaidInv?.invoiceNumber || unpaidInv?.id || "Invoice";
          const st = String(unpaidInv?.status || "PENDING").toUpperCase();
          blockers.push(`BLOCKED — PENDING SETTLEMENT (${ref}: ${st})`);
        } else if (cashGateState === "NO_INVOICE") {
          blockers.push("BLOCKED — PENDING SETTLEMENT (No cleared client invoice matched)");
        }
        if (staffDoc && !hasBankDetails) {
          blockers.push("Missing staff bank account details");
        }
      }

      const isEligible = !isPaid && blockers.length === 0 && shift.shiftPayoutNGN > 0;

      let workflowStatusLabel = "Pending";
      if (isPaid) {
        workflowStatusLabel = "Paid";
      } else if (isEligible) {
        workflowStatusLabel = "Eligible";
      } else if (!rnApproved && shift.verificationStatus !== "FLAGGED" && !shift.concurrencyBlocked) {
        workflowStatusLabel = "Awaiting RN";
      } else {
        workflowStatusLabel = "Blocked";
      }

      return {
        shift,
        cashGateState,
        matchedInvoice,
        hasEvidence,
        hasBankDetails,
        rnApproved,
        isPaid,
        isEligible,
        blockers,
        workflowStatusLabel,
      };
    });
  }, [payrollShifts, nonVoidedInvoices, staffById, verifiedLogsByShiftId, paidPayoutIdsByShiftOrBatch]);

  const activeStaffCount = useMemo(
    () => staffWithEligibility.filter((s) => s.eligibility?.eligible).length,
    [staffWithEligibility]
  );

  const heldStaffCount = Math.max(0, staffWithEligibility.length - activeStaffCount);
  const kycClearancePct =
    staffWithEligibility.length > 0
      ? Math.round((activeStaffCount / staffWithEligibility.length) * 100)
      : null;

  const missingBankStaff = useMemo(
    () => staffWithEligibility.filter((s) => !staffHasBankAccount(s)),
    [staffWithEligibility]
  );

  // Core counts for KPI cards and 8-step workflow
  const workflowStats = useMemo(() => {
    const completed = enrichedRows.length;
    const withEvidence = enrichedRows.filter((r) => r.hasEvidence).length;
    const rnApproved = enrichedRows.filter((r) => r.rnApproved).length;
    const awaitingRn = enrichedRows.filter((r) => !r.rnApproved && !r.isPaid).length;
    const hrNotified = rnApproved;
    const calculated = enrichedRows.filter((r) => r.shift.shiftPayoutNGN > 0 || r.isPaid).length;
    const cashCleared = enrichedRows.filter((r) => r.cashGateState === "CLEARED").length;
    const cashBlocked = enrichedRows.filter((r) => !r.isPaid && r.cashGateState !== "CLEARED").length;
    const eligibleRows = enrichedRows.filter((r) => r.isEligible);
    const paidRows = enrichedRows.filter((r) => r.isPaid);
    const exceptionRows = enrichedRows.filter((r) => !r.isPaid && !r.isEligible);

    const eligibleAmountNGN = eligibleRows.reduce((s, r) => s + r.shift.shiftPayoutNGN, 0);
    const paidShiftAmountNGN = paidRows.reduce((s, r) => s + r.shift.shiftPayoutNGN, 0);
    const fatigueCount = payrollShifts.filter(
      (s) => (s.restGapFlagged && !s.hrRestGapOverridden) || (s.concurrencyBlocked && !s.concurrencyOverridden)
    ).length;
    const missingEvidenceCount = enrichedRows.filter((r) => !r.hasEvidence && !r.isPaid).length;

    return {
      completed,
      withEvidence,
      rnApproved,
      awaitingRn,
      hrNotified,
      calculated,
      cashCleared,
      cashBlocked,
      eligibleCount: eligibleRows.length,
      eligibleAmountNGN,
      paidCount: paidRows.length,
      paidShiftAmountNGN,
      exceptionCount: exceptionRows.length,
      fatigueCount,
      missingEvidenceCount,
    };
  }, [enrichedRows, payrollShifts]);

  // Financial snapshot grounded purely in real collections + 2026 Leadership Pool ratios (6/6/4 = 16% standard, 20% ceiling)
  const financialSnapshot = useMemo(() => {
    const clearedRevenueNGN = clearedInvoices.reduce((s, i) => s + Number(i?.amount || 0), 0);
    const outstandingReceivablesNGN = unpaidInvoices.reduce((s, i) => s + Number(i?.amount || 0), 0);
    const totalCaregiverCompNGN = payrollShifts
      .filter((s) => s.verificationStatus !== "FLAGGED")
      .reduce((s, sh) => s + Number(sh.shiftCarePayNGN || 0), 0);
    const feedingAllowancePassThroughNGN = payrollShifts
      .filter((s) => s.verificationStatus !== "FLAGGED")
      .reduce((s, sh) => s + Number(sh.subsistenceNGN || 0), 0);
    const disbursedPayoutsNGN = payouts
      .filter((p) => {
        const st = String(p?.status || "").toUpperCase();
        return st === "PAID" || st === "COMPLETED";
      })
      .reduce((s, p) => s + Number(p?.amount || 0), 0);

    // Commissionable base excludes feeding allowance pass-through
    const commissionableRevenueNGN = Math.max(0, clearedRevenueNGN);
    const coordinatorPoolNGN = Math.round(commissionableRevenueNGN * 0.06);
    const rnPoolNGN = Math.round(commissionableRevenueNGN * 0.06);
    const hrPoolNGN = Math.round(commissionableRevenueNGN * 0.04);
    const leadershipPoolTotalNGN = coordinatorPoolNGN + rnPoolNGN + hrPoolNGN;
    const grossMarginBeforePoolNGN = Math.max(0, clearedRevenueNGN - totalCaregiverCompNGN);
    const retainedMarginAfterPoolNGN = Math.max(0, grossMarginBeforePoolNGN - leadershipPoolTotalNGN);

    return {
      clearedRevenueNGN,
      outstandingReceivablesNGN,
      totalCaregiverCompNGN,
      feedingAllowancePassThroughNGN,
      disbursedPayoutsNGN,
      coordinatorPoolNGN,
      rnPoolNGN,
      hrPoolNGN,
      leadershipPoolTotalNGN,
      grossMarginBeforePoolNGN,
      retainedMarginAfterPoolNGN,
    };
  }, [clearedInvoices, unpaidInvoices, payrollShifts, payouts]);

  const filteredQueueRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedRows.filter((row) => {
      if (queueFilter === "ELIGIBLE" && !row.isEligible) return false;
      if (queueFilter === "BLOCKED" && (row.isPaid || row.isEligible)) return false;
      if (queueFilter === "AWAITING_RN" && (row.rnApproved || row.isPaid)) return false;
      if (queueFilter === "PAID" && !row.isPaid) return false;

      if (!q) return true;
      const haystack = [
        row.shift.id,
        row.shift.caregiverName,
        row.shift.caregiverId,
        row.shift.rank,
        row.shift.clientName,
        row.shift.serviceTierLabel,
        row.shift.shiftDate,
        row.workflowStatusLabel,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [enrichedRows, queueFilter, searchQuery]);

  const attentionItems = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      detail: string;
      count: number;
      tone: "danger" | "warn" | "info";
      to: string;
      cta: string;
    }> = [];

    if (unpaidInvoices.length > 0) {
      items.push({
        id: "unpaid-invoices",
        title: "Unpaid client invoices blocking payroll",
        detail: `${formatNaira(financialSnapshot.outstandingReceivablesNGN)} pending settlement`,
        count: unpaidInvoices.length,
        tone: "danger",
        to: "/admin/hr/finances",
        cta: "Open Invoices",
      });
    }
    if (pendingProofsCount > 0) {
      items.push({
        id: "bank-proofs",
        title: "Bank transfer receipts awaiting check",
        detail: "Confirm UBA transfer receipts before clearing cash gate",
        count: pendingProofsCount,
        tone: "warn",
        to: "/admin/hr/proofs",
        cta: "Verify Proofs",
      });
    }
    if (workflowStats.awaitingRn > 0) {
      items.push({
        id: "awaiting-rn",
        title: "Shifts waiting for RN Supervisor approval",
        detail: "Read-only queue — RN retains exclusive approval authority",
        count: workflowStats.awaitingRn,
        tone: "info",
        to: "/admin/hr/proof-of-service",
        cta: "View Shifts",
      });
    }
    if (workflowStats.fatigueCount > 0) {
      items.push({
        id: "fatigue-flags",
        title: "Rest-gap or overlap shift conflicts",
        detail: "Review back-to-back or overlapping shifts before payout",
        count: workflowStats.fatigueCount,
        tone: "danger",
        to: "/admin/hr/split-shifts",
        cta: "Review Conflicts",
      });
    }
    if (workflowStats.missingEvidenceCount > 0) {
      items.push({
        id: "missing-evidence",
        title: "Shifts missing clock-in or handover proof",
        detail: "Evidence is required before payroll release",
        count: workflowStats.missingEvidenceCount,
        tone: "warn",
        to: "/admin/hr/proof-of-service",
        cta: "Check Proof",
      });
    }
    if (missingBankStaff.length > 0) {
      items.push({
        id: "missing-bank",
        title: "Staff missing bank account details",
        detail: "Required before releasing payout transfers",
        count: missingBankStaff.length,
        tone: "warn",
        to: "/admin/hr/staff",
        cta: "Update Staff",
      });
    }
    if (heldStaffCount > 0) {
      items.push({
        id: "eligibility-hold",
        title: "Staff held at Eligibility Gate",
        detail: "Missing verified ID or guarantor clearance",
        count: heldStaffCount,
        tone: "danger",
        to: "/admin/hr/eligibility?filter=HOLD",
        cta: "Review Gate",
      });
    }
    if (pendingAppsCount > 0) {
      items.push({
        id: "pending-apps",
        title: "New applicants awaiting HR review",
        detail: "Screen credentials and guarantor records",
        count: pendingAppsCount,
        tone: "info",
        to: "/admin/hr/applicants",
        cta: "Open Hiring",
      });
    }

    return items;
  }, [
    unpaidInvoices.length,
    financialSnapshot.outstandingReceivablesNGN,
    pendingProofsCount,
    workflowStats.awaitingRn,
    workflowStats.fatigueCount,
    workflowStats.missingEvidenceCount,
    missingBankStaff.length,
    heldStaffCount,
    pendingAppsCount,
  ]);

  // Recent real activity derived strictly from HR-authorized collections
  const recentActivity = useMemo(() => {
    const events: Array<{
      id: string;
      ts: number;
      title: string;
      meta: string;
      to: string;
      kind: "invoice" | "payout" | "shift" | "proof" | "applicant";
    }> = [];

    for (const inv of invoices.slice(0, 12)) {
      const ts = parseAnyTimestamp(inv?.updatedAt || inv?.paidAt || inv?.createdAt);
      const st = String(inv?.status || "PENDING").toUpperCase();
      events.push({
        id: `inv-${inv?.id}`,
        ts,
        title:
          st === "PAID"
            ? `Invoice settled: ${inv?.clientName || inv?.invoiceNumber || inv?.id}`
            : `Invoice ${st.toLowerCase().replace(/_/g, " ")}: ${inv?.clientName || inv?.invoiceNumber || inv?.id}`,
        meta: `${inv?.invoiceNumber || inv?.id} · ${formatNaira(Number(inv?.amount || 0))}`,
        to: "/admin/hr/finances",
        kind: "invoice",
      });
    }

    for (const p of payouts.slice(0, 10)) {
      const ts = parseAnyTimestamp(p?.paidAt || p?.updatedAt || p?.createdAt);
      const st = String(p?.status || "PENDING").toUpperCase();
      events.push({
        id: `pay-${p?.id}`,
        ts,
        title:
          st === "PAID" || st === "COMPLETED"
            ? `Payout sent to ${p?.staffName || p?.caregiverName || "Staff Member"}`
            : `Payout ${st.toLowerCase()}: ${p?.staffName || p?.caregiverName || "Staff Member"}`,
        meta: `${p?.id} · ${formatNaira(Number(p?.amount || 0))}`,
        to: "/admin/hr/payroll",
        kind: "payout",
      });
    }

    for (const sh of payrollShifts.slice(0, 10)) {
      const ts = parseAnyTimestamp(sh.updatedAtIso || sh.scheduledEndIso || sh.shiftDate);
      events.push({
        id: `sh-${sh.id}`,
        ts,
        title: sh.rnVerified
          ? `RN approved shift for ${sh.caregiverName}`
          : sh.verificationStatus === "FLAGGED"
          ? `Shift flagged for ${sh.caregiverName}`
          : `Shift logged for ${sh.caregiverName}`,
        meta: `${sh.clientName} · ${formatNaira(sh.shiftPayoutNGN)}`,
        to: sh.rnVerified ? "/admin/hr/payroll" : "/admin/hr/proof-of-service",
        kind: "shift",
      });
    }

    for (const app of applications.slice(0, 6)) {
      const ts = parseAnyTimestamp(app?.updatedAt || app?.createdAt);
      events.push({
        id: `app-${app?.id}`,
        ts,
        title: `Application ${String(app?.status || "RECEIVED").toLowerCase().replace(/_/g, " ")}: ${app?.fullName || app?.name || "Candidate"}`,
        meta: `${app?.roleApplied || app?.position || "Care Staff"}`,
        to: "/admin/hr/applicants",
        kind: "applicant",
      });
    }

    return events
      .filter((e) => e.ts > 0)
      .sort((a, b) => b.ts - a.ts)
      .slice(0, 8);
  }, [invoices, payouts, payrollShifts, applications]);

  const handleExportCsv = () => {
    const header = [
      "Shift Ref",
      "Staff Name",
      "Rank",
      "Client",
      "Service Date",
      "Shift Type",
      "Hours",
      "Days",
      "Base Pay (NGN)",
      "Feeding Allowance (NGN)",
      "Deductions (NGN)",
      "Total Pay (NGN)",
      "RN Approved",
      "Cash Gate",
      "Status",
      "Blockers",
    ];
    const lines = [
      header.map(csvCell).join(","),
      ...filteredQueueRows.map((row) =>
        [
          row.shift.id,
          row.shift.caregiverName,
          row.shift.rank,
          row.shift.clientName,
          row.shift.shiftDate,
          row.shift.shiftCategory,
          row.shift.scheduledHours,
          row.shift.activeDays,
          row.shift.shiftCarePayNGN,
          row.shift.subsistenceNGN,
          row.shift.deductionNGN,
          row.shift.shiftPayoutNGN,
          row.rnApproved ? "Yes" : "No",
          row.cashGateState === "CLEARED" ? "CLEARED" : "BLOCKED — PENDING SETTLEMENT",
          row.workflowStatusLabel,
          row.blockers.join(" | "),
        ]
          .map(csvCell)
          .join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `vacs-payroll-queue-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const workflowSteps = [
    {
      step: "1",
      label: "Completed Shift",
      count: workflowStats.completed,
      note: workflowStats.completed === 0 ? "No shifts yet" : "Total logged",
      done: workflowStats.completed > 0,
      blocked: false,
      to: "/admin/hr/attendance",
    },
    {
      step: "2",
      label: "Evidence Submitted",
      count: workflowStats.withEvidence,
      note:
        workflowStats.missingEvidenceCount > 0
          ? `${workflowStats.missingEvidenceCount} missing`
          : "Clock-in & handover",
      done: workflowStats.completed > 0 && workflowStats.missingEvidenceCount === 0,
      blocked: workflowStats.missingEvidenceCount > 0,
      to: "/admin/hr/proof-of-service",
    },
    {
      step: "3",
      label: "RN Approved",
      count: workflowStats.rnApproved,
      note:
        workflowStats.awaitingRn > 0
          ? `${workflowStats.awaitingRn} waiting (RN only)`
          : "RN verified",
      done: workflowStats.completed > 0 && workflowStats.awaitingRn === 0,
      blocked: false,
      to: "/admin/hr/proof-of-service",
    },
    {
      step: "4",
      label: "HR Notified",
      count: workflowStats.hrNotified,
      note: "Queued automatically",
      done: workflowStats.hrNotified > 0,
      blocked: false,
      to: "/admin/hr/payroll",
    },
    {
      step: "5",
      label: "Payroll Calculated",
      count: workflowStats.calculated,
      note: "2026 schedule applied",
      done: workflowStats.calculated > 0,
      blocked: false,
      to: "/admin/hr/margins",
    },
    {
      step: "6",
      label: "Cash Gate Checked",
      count: workflowStats.cashCleared,
      note:
        workflowStats.cashBlocked > 0
          ? `${workflowStats.cashBlocked} blocked unpaid`
          : "Cleared invoices",
      done: workflowStats.completed > 0 && workflowStats.cashBlocked === 0,
      blocked: workflowStats.cashBlocked > 0,
      to: "/admin/hr/finances",
    },
    {
      step: "7",
      label: "Eligible Queue",
      count: workflowStats.eligibleCount,
      note: formatNaira(workflowStats.eligibleAmountNGN),
      done: workflowStats.eligibleCount > 0,
      blocked: false,
      to: "/admin/hr/payroll",
    },
    {
      step: "8",
      label: "Paid & Recorded",
      count: workflowStats.paidCount,
      note: formatNaira(workflowStats.paidShiftAmountNGN),
      done: workflowStats.paidCount > 0,
      blocked: false,
      to: "/admin/hr/ledger",
    },
  ];

  const nowIso = new Date(nowMs).toISOString();

  return (
    <div className="space-y-6 font-sans text-[#263044]">
      {/* Executive Header */}
      <section className="bg-[#212E61] text-white rounded-2xl px-4 py-4 sm:px-7 sm:py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <h1 className="text-lg sm:text-2xl font-bold tracking-tight">
            HR &amp; Payroll Manager
          </h1>
          <p className="text-xs sm:text-sm text-[#E6EAF0]/85">
            Unified Workforce, Financial Administration &amp; Payroll Control
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3 shrink-0 w-full lg:w-auto">
          <div className="text-left lg:text-right text-xs text-[#E6EAF0]/85 tabular-nums">
            <p className="font-semibold text-white">
              {formatWatDate(nowIso)} · {formatWatTime(nowIso, false)} WAT
            </p>
            {lastUpdatedAt && (
              <p className="text-[11px] text-[#A3C7CF]">
                Updated {lastUpdatedAt}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRefresh}
              disabled={refreshing}
              className="flex-1 sm:flex-initial min-h-[42px] sm:min-h-[36px] rounded-xl border-white/25 bg-white/10 text-white hover:bg-white/20 hover:text-white gap-1.5 text-xs justify-center"
            >
              <RefreshCw size={14} className={cn(refreshing && "animate-spin")} />
              <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
            </Button>
            <Link to="/admin/hr/payroll" className="flex-[1.5] sm:flex-initial">
              <Button variant="gold" size="sm" className="w-full sm:w-auto min-h-[42px] sm:min-h-[36px] rounded-xl gap-1.5 text-xs justify-center whitespace-nowrap">
                <span>Automated Payroll</span>
                <ArrowRight size={14} />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {loadErrors.length > 0 && (
        <div className="p-3.5 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="space-y-0.5">
            {loadErrors.map((err) => (
              <p key={err}>{err}</p>
            ))}
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onRefresh}
            disabled={refreshing}
            className="h-8 px-3 rounded-lg text-xs font-semibold bg-white border-[#FECACA] text-[#991B1B] gap-1.5 shrink-0"
          >
            <RefreshCw size={13} className={cn(refreshing && "animate-spin")} /> Retry
          </Button>
        </div>
      )}

      {/* Four Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Link
          to="/admin/hr/eligibility"
          className="group bg-[#212E61] text-white rounded-2xl p-5 flex items-start justify-between gap-3 hover:bg-[#1a254f] transition-colors focus:outline-none focus:ring-2 focus:ring-[#CEA663]"
        >
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-medium text-[#E6EAF0]/80">Active Staff &amp; KYC</p>
            <p className="text-3xl font-bold tabular-nums tracking-tight">
              {kycClearancePct === null ? "—" : `${kycClearancePct}%`}
            </p>
            <p className="text-xs text-[#A3C7CF] tabular-nums">
              {staffWithEligibility.length === 0
                ? "No staff records yet"
                : `${activeStaffCount} cleared of ${staffWithEligibility.length} (${heldStaffCount} on hold)`}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
            <Users size={20} className="text-[#CEA663]" />
          </div>
        </Link>

        <Link
          to="/admin/hr/proof-of-service"
          className="group bg-[#EEF6F6] border border-[#A3C7CF] text-[#212E61] rounded-2xl p-5 flex items-start justify-between gap-3 hover:border-[#212E61]/50 transition-colors focus:outline-none focus:ring-2 focus:ring-[#212E61]/30"
        >
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-medium text-[#475569]">RN-Approved Shifts</p>
            <p className="text-3xl font-bold tabular-nums tracking-tight text-[#212E61]">
              {workflowStats.rnApproved}
            </p>
            <p className="text-xs text-[#0F4C5C] tabular-nums">
              {workflowStats.completed} completed · {workflowStats.awaitingRn} waiting RN
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shrink-0 border border-[#A3C7CF]/60">
            <ShieldCheck size={20} className="text-[#0F4C5C]" />
          </div>
        </Link>

        <Link
          to="/admin/hr/payroll"
          className="group bg-[#FBF6EC] border border-[#CEA663]/70 text-[#212E61] rounded-2xl p-5 flex items-start justify-between gap-3 hover:border-[#86602B] transition-colors focus:outline-none focus:ring-2 focus:ring-[#CEA663]"
        >
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-medium text-[#86602B]">Payroll Eligible</p>
            <p className="text-2xl sm:text-3xl font-bold tabular-nums tracking-tight text-[#212E61] truncate">
              {formatNaira(workflowStats.eligibleAmountNGN)}
            </p>
            <p className="text-xs text-[#86602B] tabular-nums">
              {workflowStats.eligibleCount} cleared for payout
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shrink-0 border border-[#CEA663]/50">
            <Banknote size={20} className="text-[#86602B]" />
          </div>
        </Link>

        <button
          type="button"
          onClick={() => {
            setQueueFilter("BLOCKED");
            document.getElementById("payroll-queue")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
          className="group w-full text-left bg-white border border-[#E6EAF0] text-[#212E61] rounded-2xl p-5 flex items-start justify-between gap-3 hover:border-[#212E61]/50 transition-colors focus:outline-none focus:ring-2 focus:ring-[#212E61]/30 cursor-pointer"
        >
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-medium text-[#667085]">Payroll Exceptions</p>
            <p
              className={cn(
                "text-3xl font-bold tabular-nums tracking-tight",
                workflowStats.exceptionCount > 0 ? "text-[#991B1B]" : "text-[#065F46]"
              )}
            >
              {workflowStats.exceptionCount}
            </p>
            <p className="text-xs text-[#667085] tabular-nums">
              {workflowStats.cashBlocked} unpaid invoice · {workflowStats.fatigueCount} conflict
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#F7F8FA] flex items-center justify-center shrink-0 border border-[#E6EAF0]">
            <AlertTriangle
              size={20}
              className={workflowStats.exceptionCount > 0 ? "text-[#991B1B]" : "text-[#065F46]"}
            />
          </div>
        </button>
      </div>

      {/* Automated Payroll Workflow (8 steps) */}
      <section className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#212E61]">
              Automated Payroll Workflow
            </h2>
            <p className="text-xs text-[#667085]">
              RN Supervisor retains exclusive shift approval authority. Cash settlement is checked before payout release.
            </p>
          </div>
          <Link
            to="/admin/hr/payroll"
            className="text-xs font-semibold text-[#0F4C5C] hover:underline inline-flex items-center gap-1 shrink-0"
          >
            <span>Manage Payouts</span>
            <ArrowUpRight size={14} />
          </Link>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5 min-w-[280px]">
            {workflowSteps.map((ws) => (
              <Link
                key={ws.step}
                to={ws.to}
                className={cn(
                  "rounded-xl border p-3 transition-colors flex flex-col justify-between gap-2 min-w-0",
                  ws.blocked
                    ? "bg-[#FEF2F2] border-[#FECACA] hover:border-[#991B1B]"
                    : ws.done
                    ? "bg-[#F7F8FA] border-[#A3C7CF] hover:border-[#212E61]"
                    : "bg-white border-[#E6EAF0] hover:border-[#212E61]/50"
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={cn(
                      "w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0",
                      ws.blocked
                        ? "bg-[#991B1B] text-white"
                        : ws.done
                        ? "bg-[#212E61] text-white"
                        : "bg-[#E6EAF0] text-[#475569]"
                    )}
                  >
                    {ws.step}
                  </span>
                  <span className="text-lg font-bold tabular-nums text-[#212E61]">
                    {ws.count}
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#212E61] leading-snug">
                    {ws.label}
                  </p>
                  <p
                    className={cn(
                      "text-[11px] mt-0.5 truncate tabular-nums",
                      ws.blocked ? "text-[#991B1B] font-medium" : "text-[#667085]"
                    )}
                  >
                    {ws.note}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Financial Snapshot + Needs Attention */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Financial Snapshot */}
        <section className="xl:col-span-7 bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#212E61]">
                Financial Snapshot
              </h2>
              <p className="text-xs text-[#667085]">
                Calculated from settled client invoices, shift records, and recorded payouts.
              </p>
            </div>
            <Link
              to="/admin/hr/ledger"
              className="text-xs font-semibold text-[#0F4C5C] hover:underline inline-flex items-center gap-1 shrink-0"
            >
              <span>Financial Records</span>
              <ArrowUpRight size={14} />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-4 border-b border-[#E6EAF0]">
            <div>
              <p className="text-xs text-[#667085]">Cleared Client Revenue</p>
              <p className="text-xl font-bold text-[#065F46] tabular-nums mt-0.5">
                {clearedInvoices.length === 0 ? "—" : formatNaira(financialSnapshot.clearedRevenueNGN)}
              </p>
              <p className="text-[11px] text-[#667085] mt-0.5 tabular-nums">
                {clearedInvoices.length} settled invoice{clearedInvoices.length === 1 ? "" : "s"}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#667085]">Caregiver Compensation</p>
              <p className="text-xl font-bold text-[#212E61] tabular-nums mt-0.5">
                {payrollShifts.length === 0 ? "—" : formatNaira(financialSnapshot.totalCaregiverCompNGN)}
              </p>
              <p className="text-[11px] text-[#667085] mt-0.5 tabular-nums">
                {payrollShifts.length === 0 ? "No shift records yet" : "Excludes feeding allowance"}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#667085]">Payouts Disbursed</p>
              <p className="text-xl font-bold text-[#212E61] tabular-nums mt-0.5">
                {financialSnapshot.disbursedPayoutsNGN === 0 ? "—" : formatNaira(financialSnapshot.disbursedPayoutsNGN)}
              </p>
              <p className="text-[11px] text-[#667085] mt-0.5 tabular-nums">
                Outstanding invoices: {unpaidInvoices.length === 0 ? "—" : formatNaira(financialSnapshot.outstandingReceivablesNGN)}
              </p>
            </div>
          </div>

          {/* Leadership Variable Pool Breakdown */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wide text-[#475569]">
                Leadership Variable Pool (16% Standard · 20% Ceiling)
              </p>
              <span className="text-sm font-bold text-[#86602B] tabular-nums">
                {formatNaira(financialSnapshot.leadershipPoolTotalNGN)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] p-3">
                <p className="text-[#667085]">Coordinator (6%)</p>
                <p className="text-sm font-bold text-[#212E61] tabular-nums mt-0.5">
                  {formatNaira(financialSnapshot.coordinatorPoolNGN)}
                </p>
              </div>
              <div className="rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] p-3">
                <p className="text-[#667085]">RN Supervisor (6%)</p>
                <p className="text-sm font-bold text-[#212E61] tabular-nums mt-0.5">
                  {formatNaira(financialSnapshot.rnPoolNGN)}
                </p>
              </div>
              <div className="rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] p-3">
                <p className="text-[#667085]">HR &amp; Payroll (4%)</p>
                <p className="text-sm font-bold text-[#212E61] tabular-nums mt-0.5">
                  {formatNaira(financialSnapshot.hrPoolNGN)}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-[#E6EAF0] text-xs">
              <div className="space-y-0.5 tabular-nums">
                <p className="text-[#475569]">
                  Gross margin before pool:{" "}
                  <strong className="text-[#212E61]">
                    {formatNaira(financialSnapshot.grossMarginBeforePoolNGN)}
                  </strong>
                  {" · "}Retained margin:{" "}
                  <strong className="text-[#065F46]">
                    {formatNaira(financialSnapshot.retainedMarginAfterPoolNGN)}
                  </strong>
                </p>
                <p className="text-[#667085]">
                  Feeding allowance pass-through ({formatNaira(financialSnapshot.feedingAllowancePassThroughNGN)}) is excluded from commissions.
                </p>
              </div>
            </div>
            <p className="text-[11px] text-[#667085] bg-[#F7F8FA] rounded-lg px-3 py-2 border border-[#E6EAF0]">
              Academy tuition payouts are managed separately by Head of Academy (15%–20% of paid public tuition only).
            </p>
          </div>
        </section>

        {/* Needs Attention */}
        <section
          id="needs-attention"
          className="xl:col-span-5 bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#212E61]">
                Needs Attention
              </h2>
              <p className="text-xs text-[#667085]">
                Items blocking payroll release or staff clearance.
              </p>
            </div>
            <span className="text-xs font-bold tabular-nums text-[#475569]">
              {attentionItems.length} open
            </span>
          </div>

          {attentionItems.length === 0 ? (
            <div className="p-5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-sm text-[#065F46] flex items-start gap-3">
              <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
              <p>
                No open blockers right now. Staff eligibility, shift evidence, and invoice settlement are clear.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#E6EAF0]">
              {attentionItems.map((item) => (
                <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                  <Link
                    to={item.to}
                    className="group flex items-start justify-between gap-3 hover:bg-[#F7F8FA] -mx-2 px-2 py-1.5 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#212E61] flex items-center gap-2">
                        <span
                          className={cn(
                            "text-xs font-bold tabular-nums",
                            item.tone === "danger"
                              ? "text-[#991B1B]"
                              : item.tone === "warn"
                              ? "text-[#86602B]"
                              : "text-[#0F4C5C]"
                          )}
                        >
                          {item.count}
                        </span>
                        <span className="truncate">{item.title}</span>
                      </p>
                      <p className="text-xs text-[#667085] mt-0.5">{item.detail}</p>
                    </div>
                    <span className="text-xs font-semibold text-[#0F4C5C] shrink-0 inline-flex items-center gap-0.5 group-hover:underline mt-0.5">
                      {item.cta}
                      <ChevronRight size={14} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Payroll Queue Table */}
      <section id="payroll-queue" className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4 scroll-mt-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#212E61]">
              Payroll Queue
            </h2>
            <p className="text-xs text-[#667085]">
              Select any shift row to inspect cleared-cash status, evidence, and blockers.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto">
            <div className="relative flex-1 sm:flex-initial">
              <Search
                size={14}
                className="text-[#667085] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search staff, client, ref..."
                className="pl-8 pr-3 py-2 text-xs rounded-lg border border-[#E6EAF0] bg-[#F7F8FA] text-[#263044] focus:outline-none focus:ring-2 focus:ring-[#212E61]/25 w-full sm:w-56 min-h-[42px] sm:min-h-[36px]"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              disabled={filteredQueueRows.length === 0}
              className="rounded-lg text-xs gap-1.5 min-h-[42px] sm:min-h-[36px] justify-center"
            >
              <Download size={14} />
              <span>Export CSV</span>
            </Button>
          </div>
        </div>

        {/* Filter Tabs (single-line scrollable on mobile) */}
        <div className="flex items-center gap-1 border-b border-[#E6EAF0] overflow-x-auto flex-nowrap -mx-1 px-1">
          {(
            [
              { id: "ALL", label: `All (${enrichedRows.length})` },
              { id: "ELIGIBLE", label: `Eligible (${workflowStats.eligibleCount})` },
              { id: "BLOCKED", label: `Blocked (${workflowStats.exceptionCount})` },
              { id: "AWAITING_RN", label: `Awaiting RN (${workflowStats.awaitingRn})` },
              { id: "PAID", label: `Paid (${workflowStats.paidCount})` },
            ] as Array<{ id: QueueFilter; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setQueueFilter(tab.id)}
              className={cn(
                "px-3 py-2.5 min-h-[40px] text-xs font-semibold border-b-2 transition-colors cursor-pointer tabular-nums -mb-px whitespace-nowrap shrink-0",
                queueFilter === tab.id
                  ? "border-[#212E61] text-[#212E61]"
                  : "border-transparent text-[#667085] hover:text-[#212E61]"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {filteredQueueRows.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-2 border border-dashed border-[#E6EAF0] rounded-xl bg-[#F7F8FA]">
            <FileText size={24} className="text-[#94A3B8] mx-auto" />
            <p className="text-sm font-semibold text-[#212E61]">
              {enrichedRows.length === 0
                ? "No shift payroll records yet"
                : "No records match this filter"}
            </p>
            <p className="text-xs text-[#667085] max-w-md mx-auto">
              {enrichedRows.length === 0
                ? "Completed shifts synced from the live shift timer and RN review queue will appear here automatically."
                : "Try clearing the search box or switching to All records."}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile card list (no sideways scrolling) */}
            <div className="md:hidden divide-y divide-[#E6EAF0]">
              {filteredQueueRows.slice(0, 20).map((row) => (
                <button
                  key={`mob-${row.shift.id}`}
                  type="button"
                  onClick={() => setSelectedRow(row)}
                  className="w-full text-left py-3.5 first:pt-1 last:pb-1 space-y-2 active:bg-[#F7F8FA] transition-colors cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#212E61] truncate">
                        {row.shift.caregiverName}
                      </p>
                      <p className="text-xs text-[#667085] truncate">
                        {row.shift.rank} · {row.shift.clientName}
                      </p>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <p className="text-sm font-bold text-[#212E61]">
                        {formatNaira(row.shift.shiftPayoutNGN)}
                      </p>
                      {row.shift.subsistenceNGN > 0 && (
                        <p className="text-[11px] text-[#667085]">
                          +{formatNaira(row.shift.subsistenceNGN)} feeding
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] tabular-nums">
                    <span className="font-mono text-[#475569]">{row.shift.id}</span>
                    <span className="text-[#667085]">· {row.shift.shiftDate}</span>
                    <span
                      className={cn(
                        "font-semibold",
                        row.rnApproved ? "text-[#065F46]" : "text-[#86602B]"
                      )}
                    >
                      · {row.rnApproved ? "RN Approved" : "Awaiting RN"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={cn(
                        "font-semibold truncate",
                        row.cashGateState === "CLEARED" ? "text-[#065F46]" : "text-[#991B1B]"
                      )}
                    >
                      {row.cashGateState === "CLEARED"
                        ? "Cash Gate: Cleared"
                        : "BLOCKED — PENDING SETTLEMENT"}
                    </span>
                    <span
                      className={cn(
                        "font-bold shrink-0 inline-flex items-center gap-0.5",
                        row.isPaid
                          ? "text-[#0F4C5C]"
                          : row.isEligible
                          ? "text-[#065F46]"
                          : row.workflowStatusLabel === "Awaiting RN"
                          ? "text-[#86602B]"
                          : "text-[#991B1B]"
                      )}
                    >
                      {row.workflowStatusLabel}
                      <ChevronRight size={14} />
                    </span>
                  </div>
                </button>
              ))}
              {filteredQueueRows.length > 20 && (
                <p className="text-[11px] text-[#667085] pt-3">
                  Showing first 20 of {filteredQueueRows.length} records. Export CSV or open Automated Payroll to view all.
                </p>
              )}
            </div>

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[780px]">
                <thead className="border-b border-[#E6EAF0] text-[#667085] font-semibold">
                  <tr>
                    <th className="py-2.5 pr-3">Shift Ref</th>
                    <th className="py-2.5 px-3">Staff &amp; Rank</th>
                    <th className="py-2.5 px-3">Client</th>
                    <th className="py-2.5 px-3">Date · Hours</th>
                    <th className="py-2.5 px-3 text-right">Calculated Pay</th>
                    <th className="py-2.5 px-3">RN Review</th>
                    <th className="py-2.5 px-3">Cash Gate</th>
                    <th className="py-2.5 pl-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6EAF0]">
                  {filteredQueueRows.slice(0, 20).map((row) => (
                    <tr
                      key={row.shift.id}
                      onClick={() => setSelectedRow(row)}
                      className="hover:bg-[#F7F8FA] cursor-pointer transition-colors"
                    >
                      <td className="py-3 pr-3 font-mono font-semibold text-[#212E61] whitespace-nowrap">
                        {row.shift.id}
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-[#212E61]">{row.shift.caregiverName}</p>
                        <p className="text-[11px] text-[#667085]">{row.shift.rank}</p>
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-medium text-[#263044]">{row.shift.clientName}</p>
                        <p className="text-[11px] text-[#667085]">{row.shift.serviceTierLabel}</p>
                      </td>
                      <td className="py-3 px-3 tabular-nums whitespace-nowrap">
                        <p className="text-[#263044]">{row.shift.shiftDate}</p>
                        <p className="text-[11px] text-[#667085]">
                          {row.shift.shiftCategory === "24-Hour Live-In"
                            ? `${row.shift.activeDays} day${row.shift.activeDays === 1 ? "" : "s"} live-in`
                            : `${row.shift.scheduledHours}h`}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                        <p className="font-bold text-[#212E61]">
                          {formatNaira(row.shift.shiftPayoutNGN)}
                        </p>
                        {row.shift.subsistenceNGN > 0 && (
                          <p className="text-[11px] text-[#667085]">
                            +{formatNaira(row.shift.subsistenceNGN)} feeding
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={cn(
                            "font-semibold",
                            row.rnApproved ? "text-[#065F46]" : "text-[#86602B]"
                          )}
                        >
                          {row.rnApproved ? "Approved" : "Awaiting RN"}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={cn(
                            "font-semibold",
                            row.cashGateState === "CLEARED" ? "text-[#065F46]" : "text-[#991B1B]"
                          )}
                        >
                          {row.cashGateState === "CLEARED"
                            ? "Cleared"
                            : "BLOCKED — PENDING SETTLEMENT"}
                        </span>
                      </td>
                      <td className="py-3 pl-3 whitespace-nowrap">
                        <span
                          className={cn(
                            "font-bold",
                            row.isPaid
                              ? "text-[#0F4C5C]"
                              : row.isEligible
                              ? "text-[#065F46]"
                              : row.workflowStatusLabel === "Awaiting RN"
                              ? "text-[#86602B]"
                              : "text-[#991B1B]"
                          )}
                        >
                          {row.workflowStatusLabel}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredQueueRows.length > 20 && (
                <p className="text-[11px] text-[#667085] pt-3">
                  Showing first 20 of {filteredQueueRows.length} records. Export CSV or open Automated Payroll to view all.
                </p>
              )}
            </div>
          </>
        )}
      </section>

      {/* Recent Activity */}
      <section className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#212E61]">
              Recent Activity
            </h2>
            <p className="text-xs text-[#667085]">
              Latest updates across invoices, payouts, shifts, and hiring.
            </p>
          </div>
          <Link
            to="/admin/hr/audit"
            className="text-xs font-semibold text-[#0F4C5C] hover:underline inline-flex items-center gap-1 shrink-0"
          >
            <span>Safety Audit</span>
            <ArrowUpRight size={14} />
          </Link>
        </div>

        {recentActivity.length === 0 ? (
          <p className="text-xs text-[#667085] py-4">
            No recent HR, invoice, or payout activity recorded yet.
          </p>
        ) : (
          <ul className="divide-y divide-[#E6EAF0]">
            {recentActivity.map((ev) => {
              const Icon =
                ev.kind === "invoice"
                  ? Receipt
                  : ev.kind === "payout"
                  ? Wallet
                  : ev.kind === "shift"
                  ? FileCheck2
                  : ev.kind === "proof"
                  ? Camera
                  : UserCheck;
              return (
                <li key={ev.id}>
                  <Link
                    to={ev.to}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-3 hover:bg-[#F7F8FA] -mx-2 px-2 rounded-lg transition-colors"
                  >
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                      <Icon size={15} className="text-[#475569] shrink-0 mt-0.5 sm:mt-0" />
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-medium text-[#212E61] break-words sm:truncate">
                          {ev.title}
                        </p>
                        <p className="text-[11px] text-[#667085] truncate">
                          {ev.meta}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] text-[#667085] tabular-nums shrink-0 whitespace-nowrap pl-7 sm:pl-0">
                      {formatShortTime(ev.ts)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Progressive Detail Modal / Mobile Bottom Sheet for Selected Payroll Shift */}
      {selectedRow && (
        <div
          className="fixed inset-0 z-50 bg-[#212E61]/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedRow(null)}
        >
          <div
            className="bg-white rounded-t-3xl sm:rounded-2xl max-w-lg w-full p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-5 border border-[#E6EAF0] max-h-[88dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-[#CBD5E1] rounded-full mx-auto sm:hidden -mt-1" aria-hidden="true" />
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-xs text-[#667085] truncate">{selectedRow.shift.id}</p>
                <h3 className="text-lg font-bold text-[#212E61]">
                  {selectedRow.shift.caregiverName} · {selectedRow.shift.rank}
                </h3>
                <p className="text-xs text-[#667085]">
                  {selectedRow.shift.clientName} · {selectedRow.shift.serviceTierLabel} · {selectedRow.shift.shiftDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRow(null)}
                aria-label="Close detail"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl hover:bg-[#F7F8FA] text-[#475569] cursor-pointer shrink-0"
              >
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
              <div className="rounded-xl bg-[#F7F8FA] p-3 border border-[#E6EAF0]">
                <p className="text-[#667085]">Care Pay (Commissionable Base)</p>
                <p className="text-sm font-bold text-[#212E61] mt-0.5">
                  {formatNaira(selectedRow.shift.shiftCarePayNGN)}
                </p>
              </div>
              <div className="rounded-xl bg-[#F7F8FA] p-3 border border-[#E6EAF0]">
                <p className="text-[#667085]">Feeding Allowance</p>
                <p className="text-sm font-bold text-[#212E61] mt-0.5">
                  {formatNaira(selectedRow.shift.subsistenceNGN)}
                </p>
              </div>
              <div className="rounded-xl bg-[#F7F8FA] p-3 border border-[#E6EAF0]">
                <p className="text-[#667085]">Deductions</p>
                <p className="text-sm font-bold text-[#991B1B] mt-0.5">
                  {formatNaira(selectedRow.shift.deductionNGN)}
                </p>
              </div>
              <div className="rounded-xl bg-[#FBF6EC] p-3 border border-[#CEA663]/70">
                <p className="text-[#86602B]">Total Shift Payout</p>
                <p className="text-sm font-bold text-[#212E61] mt-0.5">
                  {formatNaira(selectedRow.shift.shiftPayoutNGN)}
                </p>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between py-2 border-b border-[#E6EAF0]">
                <span className="text-[#667085] flex items-center gap-1.5">
                  <Clock size={14} /> Clock In / Out
                </span>
                <span className="font-semibold text-[#212E61] tabular-nums">
                  {selectedRow.shift.clockIn12hWAT || "—"} – {selectedRow.shift.clockOut12hWAT || "—"}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[#E6EAF0]">
                <span className="text-[#667085] flex items-center gap-1.5">
                  <Lock size={14} /> RN Approval (Read-Only)
                </span>
                <span
                  className={cn(
                    "font-semibold",
                    selectedRow.rnApproved ? "text-[#065F46]" : "text-[#86602B]"
                  )}
                >
                  {selectedRow.rnApproved
                    ? `Approved${selectedRow.shift.rnReviewedBy ? ` by ${selectedRow.shift.rnReviewedBy}` : ""}`
                    : "Awaiting RN Supervisor review"}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[#E6EAF0]">
                <span className="text-[#667085] flex items-center gap-1.5">
                  <CreditCard size={14} /> Cleared-Cash Gate
                </span>
                <span
                  className={cn(
                    "font-semibold",
                    selectedRow.cashGateState === "CLEARED" ? "text-[#065F46]" : "text-[#991B1B]"
                  )}
                >
                  {selectedRow.cashGateState === "CLEARED"
                    ? `Cleared (${selectedRow.matchedInvoice?.invoiceNumber || selectedRow.matchedInvoice?.id})`
                    : "BLOCKED — PENDING SETTLEMENT"}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[#E6EAF0]">
                <span className="text-[#667085]">Bank Account on File</span>
                <span
                  className={cn(
                    "font-semibold",
                    selectedRow.hasBankDetails ? "text-[#065F46]" : "text-[#86602B]"
                  )}
                >
                  {selectedRow.hasBankDetails ? "Ready" : "Missing"}
                </span>
              </div>
            </div>

            {selectedRow.blockers.length > 0 && (
              <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-3.5 space-y-1.5">
                <p className="text-xs font-bold text-[#991B1B]">
                  Why this shift is not yet eligible for payout
                </p>
                <ul className="list-disc pl-4 space-y-0.5 text-xs text-[#991B1B]">
                  {selectedRow.blockers.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <Link to="/admin/hr/payroll" onClick={() => setSelectedRow(null)}>
                <Button variant="gold" size="sm" className="rounded-xl text-xs">
                  Open Automated Payroll
                </Button>
              </Link>
              <Link to="/admin/hr/finances" onClick={() => setSelectedRow(null)}>
                <Button variant="outline" size="sm" className="rounded-xl text-xs">
                  Check Invoices
                </Button>
              </Link>
              <Link to="/admin/hr/proof-of-service" onClick={() => setSelectedRow(null)}>
                <Button variant="outline" size="sm" className="rounded-xl text-xs">
                  View Evidence
                </Button>
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
