import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Eye,
  FileText,
  GraduationCap,
  Heart,
  Lock,
  Printer,
  RefreshCw,
  RotateCcw,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  Sliders,
  Unlock,
  Wallet,
  X,
} from "lucide-react";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import { getAuthenticatedHeaders } from "../../lib/rbac";
import {
  formatKoboAsNaira,
  WALLET_TRANSACTION_LABELS,
  type BankTransferReviewRecord,
  type RefundRequestRecord,
  type WalletAuditLogRecord,
  type WalletPolicyConfig,
  type WalletRecord,
  type WalletTransactionRecord,
  type WalletTransactionType,
} from "../../lib/serviceCredits";

type ControlSubTab =
  | "OVERVIEW"
  | "CARE_WALLETS"
  | "ACADEMY_WALLETS"
  | "LEDGER"
  | "GATEWAY_INTENTS"
  | "BANK_REVIEWS"
  | "REFUNDS"
  | "ADJUSTMENTS"
  | "POLICIES"
  | "AUDIT_LOGS";

const SUB_TABS: Array<{ id: ControlSubTab; label: string; icon: any }> = [
  { id: "OVERVIEW", label: "Wallet Overview", icon: Wallet },
  { id: "CARE_WALLETS", label: "Care Wallets", icon: Heart },
  { id: "ACADEMY_WALLETS", label: "Academy Wallets", icon: GraduationCap },
  { id: "LEDGER", label: "Transactions & Ledger", icon: FileText },
  { id: "GATEWAY_INTENTS", label: "Payment Verification", icon: CreditCard },
  { id: "BANK_REVIEWS", label: "Bank Transfer Reviews", icon: Building2 },
  { id: "REFUNDS", label: "Refund Requests", icon: RotateCcw },
  { id: "ADJUSTMENTS", label: "Manual Adjustments", icon: Sliders },
  { id: "POLICIES", label: "Wallet Policies", icon: Settings },
  { id: "AUDIT_LOGS", label: "Financial Audit Logs", icon: ShieldCheck },
];

export default function SuperAdminWalletControlCentre({
  initialTab = "OVERVIEW",
}: {
  initialTab?: ControlSubTab;
}) {
  const [activeTab, setActiveTab] = useState<ControlSubTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [overview, setOverview] = useState<any>(null);
  const [wallets, setWallets] = useState<WalletRecord[]>([]);
  const [transactions, setTransactions] = useState<WalletTransactionRecord[]>([]);
  const [intents, setIntents] = useState<any[]>([]);
  const [bankReviews, setBankReviews] = useState<BankTransferReviewRecord[]>([]);
  const [refunds, setRefunds] = useState<RefundRequestRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<WalletAuditLogRecord[]>([]);
  const [reconcileResult, setReconcileResult] = useState<any>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [ledgerWalletFilter, setLedgerWalletFilter] = useState<"" | "CARE" | "ACADEMY">("");
  const [ledgerTxFilter, setLedgerTxFilter] = useState<"" | WalletTransactionType>("");
  const [ledgerWalletId, setLedgerWalletId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Modals / inspection
  const [selectedReceipt, setSelectedReceipt] = useState<WalletTransactionRecord | null>(null);
  const [previewEvidence, setPreviewEvidence] = useState<BankTransferReviewRecord | null>(null);
  const [reviewNoteMap, setReviewNoteMap] = useState<Record<string, string>>({});
  const [refundRefMap, setRefundRefMap] = useState<Record<string, string>>({});
  const [refundNoteMap, setRefundNoteMap] = useState<Record<string, string>>({});
  const [actionBusy, setActionBusy] = useState<string | null>(null);

  // Manual Adjustment form
  const [adjWalletId, setAdjWalletId] = useState("");
  const [adjKind, setAdjKind] = useState<"CREDIT" | "DEBIT" | "REVERSAL" | "DISPUTE_CORRECTION">("CREDIT");
  const [adjAmountNgn, setAdjAmountNgn] = useState("");
  const [adjReason, setAdjReason] = useState("");
  const [adjTargetTxId, setAdjTargetTxId] = useState("");
  const [adjBusy, setAdjBusy] = useState(false);

  // Policy Editor state
  const [policyForm, setPolicyForm] = useState<{
    pauseNoticeHours: string;
    previousDayCutoffTime: string;
    evaluationMode: "DISABLED" | "NOTICE_HOURS" | "PREVIOUS_DAY_CUTOFF" | "BOTH_REQUIRED";
    lateCancellationFeeNgn: string;
    lateFeeEnabled: boolean;
    active: boolean;
    paystackEnabled: boolean;
    flutterwaveEnabled: boolean;
    bankTransferEnabled: boolean;
    requireSupervisorShiftValidation: boolean;
    refundPolicySummary: string;
  }>({
    pauseNoticeHours: "12",
    previousDayCutoffTime: "20:00",
    evaluationMode: "NOTICE_HOURS",
    lateCancellationFeeNgn: "0",
    lateFeeEnabled: false,
    active: false,
    paystackEnabled: true,
    flutterwaveEnabled: true,
    bankTransferEnabled: true,
    requireSupervisorShiftValidation: true,
    refundPolicySummary: "Refunds are processed strictly by Super Admin approval to the payer verified bank account.",
  });
  const [savingPolicy, setSavingPolicy] = useState(false);

  const showToast = (type: "ok" | "err", text: string) => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 6500);
  };

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      const headers = await getAuthenticatedHeaders();
      const [ovRes, walRes, txRes, intRes, revRes, refRes, polRes, audRes] = await Promise.all([
        fetch("/api/superadmin/wallets/overview", { headers }),
        fetch("/api/superadmin/wallets", { headers }),
        fetch("/api/superadmin/wallets/transactions?limit=300", { headers }),
        fetch("/api/superadmin/wallets/payment-intents", { headers }),
        fetch("/api/superadmin/wallets/bank-transfers", { headers }),
        fetch("/api/superadmin/wallets/refunds", { headers }),
        fetch("/api/superadmin/wallets/policy", { headers }),
        fetch("/api/superadmin/wallets/audit-logs?limit=200", { headers }),
      ]);

      const [ov, wal, tx, intentsJson, revs, refs, pol, aud] = await Promise.all([
        ovRes.json().catch(() => ({})),
        walRes.json().catch(() => ({})),
        txRes.json().catch(() => ({})),
        intRes.json().catch(() => ({})),
        revRes.json().catch(() => ({})),
        refRes.json().catch(() => ({})),
        polRes.json().catch(() => ({})),
        audRes.json().catch(() => ({})),
      ]);

      if (ovRes.ok) setOverview(ov);
      if (walRes.ok && Array.isArray(wal.wallets)) {
        setWallets(wal.wallets);
        if (!adjWalletId && wal.wallets.length > 0) {
          setAdjWalletId(wal.wallets[0].walletId);
        }
      }
      if (txRes.ok && Array.isArray(tx.transactions)) setTransactions(tx.transactions);
      if (intRes.ok && Array.isArray(intentsJson.intents)) setIntents(intentsJson.intents);
      if (revRes.ok && Array.isArray(revs.reviews)) setBankReviews(revs.reviews);
      if (refRes.ok && Array.isArray(refs.refunds)) setRefunds(refs.refunds);
      if (audRes.ok && Array.isArray(aud.logs)) setAuditLogs(aud.logs);
      if (polRes.ok && pol.policy) {
        const p: WalletPolicyConfig = pol.policy;
        setPolicyForm({
          pauseNoticeHours: String(p.pauseNoticeHours ?? 12),
          previousDayCutoffTime: String(p.previousDayCutoffTime || "20:00"),
          evaluationMode: (p.evaluationMode || "NOTICE_HOURS") as any,
          lateCancellationFeeNgn: String(Math.round((p.lateCancellationFeeKobo || 0) / 100)),
          lateFeeEnabled: Boolean(p.lateFeeEnabled),
          active: Boolean(p.active),
          paystackEnabled: p.paystackEnabled !== false,
          flutterwaveEnabled: p.flutterwaveEnabled !== false,
          bankTransferEnabled: p.bankTransferReviewRequired !== false,
          requireSupervisorShiftValidation: p.requireSupervisorShiftValidation !== false,
          refundPolicySummary: String(p.refundPolicyReference || ""),
        });
      }
    } catch (err: any) {
      showToast("err", err?.message || "Could not load Financial Control Centre.");
    } finally {
      setLoading(false);
    }
  }, [adjWalletId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleRunReconcile = async () => {
    setActionBusy("RECONCILE");
    try {
      const headers = await getAuthenticatedHeaders();
      const res = await fetch("/api/superadmin/wallets/reconcile", { headers });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setReconcileResult(data);
        showToast(
          data.discrepancyCount === 0 ? "ok" : "err",
          data.discrepancyCount === 0
            ? `Reconciliation clean: All ${data.totalWalletsChecked} wallets match their immutable ledgers to the exact kobo.`
            : `${data.discrepancyCount} ledger discrepancy detected!`
        );
      }
    } finally {
      setActionBusy(null);
    }
  };

  const handleToggleWalletStatus = async (w: WalletRecord) => {
    const nextStatus = w.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    const reason = `${nextStatus === "SUSPENDED" ? "Suspended" : "Reactivated"} by Super Admin review`;
    setActionBusy(w.walletId);
    try {
      const headers = await getAuthenticatedHeaders({ "Content-Type": "application/json" });
      const res = await fetch(`/api/superadmin/wallets/${encodeURIComponent(w.walletId)}/status`, {
        method: "POST",
        headers,
        body: JSON.stringify({ status: nextStatus, reason }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("err", data?.message || "Failed to update wallet status.");
        return;
      }
      showToast("ok", `Wallet ${w.walletId} marked ${nextStatus}.`);
      await loadAll();
    } finally {
      setActionBusy(null);
    }
  };

  const handleBankReviewAction = async (reviewId: string, action: "APPROVE" | "REJECT") => {
    const note = (reviewNoteMap[reviewId] || "").trim();
    if (action === "REJECT" && !note) {
      showToast("err", "Enter a rejection reason before rejecting a bank transfer proof.");
      return;
    }
    setActionBusy(reviewId);
    try {
      const headers = await getAuthenticatedHeaders({ "Content-Type": "application/json" });
      const res = await fetch(
        `/api/superadmin/wallets/bank-transfers/${encodeURIComponent(reviewId)}/review`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({ action, note: note || (action === "APPROVE" ? "Confirmed on VACS UBA statement" : "") }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("err", data?.message || "Bank review update failed.");
        return;
      }
      setPreviewEvidence(null);
      showToast(
        "ok",
        action === "APPROVE"
          ? "Bank transfer verified and credited to wallet ledger."
          : "Bank transfer proof rejected with reason."
      );
      await loadAll();
    } finally {
      setActionBusy(null);
    }
  };

  const handleRefundAction = async (
    refundId: string,
    action: "APPROVE" | "MARK_PROCESSING" | "MARK_COMPLETED" | "MARK_FAILED" | "REJECT"
  ) => {
    const note = (refundNoteMap[refundId] || "").trim();
    const externalPayoutReference = (refundRefMap[refundId] || "").trim();
    if (action === "MARK_COMPLETED" && !externalPayoutReference) {
      showToast("err", "Enter the verified bank/gateway payout reference before marking COMPLETED.");
      return;
    }
    if ((action === "REJECT" || action === "MARK_FAILED") && !note) {
      showToast("err", "Enter a written reason before rejecting or failing a refund.");
      return;
    }
    setActionBusy(refundId);
    try {
      const headers = await getAuthenticatedHeaders({ "Content-Type": "application/json" });
      const res = await fetch(
        `/api/superadmin/wallets/refunds/${encodeURIComponent(refundId)}/action`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({ action, note, externalPayoutReference }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("err", data?.message || "Refund action failed.");
        return;
      }
      showToast("ok", `Refund ${refundId} updated (${action}).`);
      await loadAll();
    } finally {
      setActionBusy(null);
    }
  };

  const handleManualAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjWalletId) return;
    const numericNgn = Number(adjAmountNgn);
    if (!Number.isFinite(numericNgn) || numericNgn <= 0) {
      showToast("err", "Enter a positive Naira adjustment amount.");
      return;
    }
    if (adjReason.trim().length < 5) {
      showToast("err", "A mandatory written reason (min 5 characters) is required.");
      return;
    }
    setAdjBusy(true);
    try {
      const headers = await getAuthenticatedHeaders({ "Content-Type": "application/json" });
      const res = await fetch("/api/superadmin/wallets/adjust", {
        method: "POST",
        headers,
        body: JSON.stringify({
          walletId: adjWalletId,
          adjustmentKind: adjKind,
          amountNgn: numericNgn,
          reason: adjReason.trim(),
          targetTransactionId: adjTargetTxId.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("err", data?.message || "Manual adjustment rejected.");
        return;
      }
      setAdjAmountNgn("");
      setAdjReason("");
      setAdjTargetTxId("");
      showToast("ok", `Adjustment recorded immutably in wallet ${adjWalletId}.`);
      await loadAll();
    } finally {
      setAdjBusy(false);
    }
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPolicy(true);
    try {
      const headers = await getAuthenticatedHeaders({ "Content-Type": "application/json" });
      const res = await fetch("/api/superadmin/wallets/policy", {
        method: "POST",
        headers,
        body: JSON.stringify({
          pauseNoticeHours: Number(policyForm.pauseNoticeHours),
          previousDayCutoffTime: policyForm.previousDayCutoffTime,
          evaluationMode: policyForm.evaluationMode,
          lateCancellationFeeNgn: Number(policyForm.lateCancellationFeeNgn || 0),
          lateFeeEnabled: policyForm.lateFeeEnabled,
          active: policyForm.active,
          paystackEnabled: policyForm.paystackEnabled,
          flutterwaveEnabled: policyForm.flutterwaveEnabled,
          bankTransferEnabled: policyForm.bankTransferEnabled,
          requireSupervisorShiftValidation: policyForm.requireSupervisorShiftValidation,
          refundPolicySummary: policyForm.refundPolicySummary,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("err", data?.message || "Could not save wallet policy.");
        return;
      }
      showToast("ok", "VACS Wallet & Pause Care Policy saved.");
      await loadAll();
    } finally {
      setSavingPolicy(false);
    }
  };

  const careWallets = useMemo(() => wallets.filter((w) => w.walletType === "CARE"), [wallets]);
  const academyWallets = useMemo(() => wallets.filter((w) => w.walletType === "ACADEMY"), [wallets]);

  const filteredTx = useMemo(() => {
    return transactions.filter((t) => {
      if (ledgerWalletFilter && t.walletType !== ledgerWalletFilter) return false;
      if (ledgerTxFilter && t.transactionType !== ledgerTxFilter) return false;
      if (ledgerWalletId && t.walletId !== ledgerWalletId) return false;
      if (dateFrom && t.createdAt.slice(0, 10) < dateFrom) return false;
      if (dateTo && t.createdAt.slice(0, 10) > dateTo) return false;
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        const hay = `${t.transactionId} ${t.walletId} ${t.ownerUid} ${t.description} ${t.referenceId || ""} ${t.shiftId || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, ledgerWalletFilter, ledgerTxFilter, ledgerWalletId, dateFrom, dateTo, search]);

  const selectedAdjWallet = wallets.find((w) => w.walletId === adjWalletId) || null;
  const previewAdjDeltaKobo = Math.round(Number(adjAmountNgn || 0) * 100);
  const previewAfterKobo = useMemo(() => {
    if (!selectedAdjWallet || !Number.isFinite(previewAdjDeltaKobo) || previewAdjDeltaKobo <= 0) {
      return selectedAdjWallet?.availableBalanceKobo || 0;
    }
    return adjKind === "DEBIT"
      ? selectedAdjWallet.availableBalanceKobo - previewAdjDeltaKobo
      : selectedAdjWallet.availableBalanceKobo + previewAdjDeltaKobo;
  }, [selectedAdjWallet, adjKind, previewAdjDeltaKobo]);

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
            Super Admin Financial Management
          </p>
          <h1 className="text-2xl sm:text-[28px] font-extrabold text-[#212E61] tracking-tight">
            Dual Wallet &amp; Ledger Control Centre
          </h1>
          <p className="text-xs sm:text-sm text-[#667085] mt-1">
            Strictly separated Client Care Wallets and Student Academy Wallets backed by an immutable integer-kobo ledger.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            disabled={actionBusy === "RECONCILE"}
            onClick={handleRunReconcile}
            className="h-10 px-4 rounded-xl text-xs font-bold gap-1.5"
          >
            <Scale size={14} />
            {actionBusy === "RECONCILE" ? "Checking..." : "Run Reconciliation"}
          </Button>
          <Button
            type="button"
            onClick={loadAll}
            className="h-10 px-4 rounded-xl text-xs font-bold gap-1.5"
          >
            <RefreshCw size={14} /> Refresh
          </Button>
        </div>
      </div>

      {banner && (
        <div
          className={cn(
            "px-4 py-3 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-between gap-2",
            banner.type === "ok"
              ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="text-xs underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Horizontal Sub-Navigation */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-2 flex flex-wrap gap-1.5">
        {SUB_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          const badge =
            tab.id === "BANK_REVIEWS"
              ? bankReviews.filter((r) => r.status === "PENDING_REVIEW").length
              : tab.id === "REFUNDS"
              ? refunds.filter((r) => ["PENDING_REVIEW", "APPROVED_PAYOUT_PENDING", "PAYOUT_VERIFIED"].includes(r.status)).length
              : 0;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer",
                active
                  ? "bg-[#212E61] text-white"
                  : "text-[#263044] hover:bg-[#F7F8FA]"
              )}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
              {badge > 0 && (
                <span
                  className={cn(
                    "px-1.5 py-0.5 rounded text-[10px] font-extrabold tabular-nums",
                    active ? "bg-[#CEA663] text-[#212E61]" : "bg-[#FEE2E2] text-[#991B1B]"
                  )}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 1. OVERVIEW */}
      {activeTab === "OVERVIEW" && (
        <div className="space-y-5">
          {reconcileResult && (
            <div
              className={cn(
                "p-4 rounded-2xl border text-xs sm:text-sm flex items-start justify-between gap-3",
                reconcileResult.discrepancyCount === 0
                  ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                  : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
              )}
            >
              <div>
                <p className="font-bold">
                  Ledger Reconciliation: {reconcileResult.totalWalletsChecked} Wallets Checked · {reconcileResult.discrepancyCount} Discrepancies
                </p>
                <p className="text-xs mt-0.5">Checked at {reconcileResult.checkedAtIso}</p>
              </div>
              <button type="button" onClick={() => setReconcileResult(null)} className="text-xs underline cursor-pointer">
                Hide
              </button>
            </div>
          )}

          {/* Separated Care vs Academy Totals */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#212E61] flex items-center gap-2">
                  <Heart size={18} className="text-[#86602B]" />
                  Client Care Wallets Pool
                </h2>
                <span className="text-xs font-bold text-[#667085] tabular-nums">
                  {overview?.careSummary?.walletCount || careWallets.length} Wallets
                </span>
              </div>
              <p className="text-3xl font-extrabold text-[#212E61] tabular-nums">
                {formatKoboAsNaira(overview?.careSummary?.totalBalanceKobo || 0)}
              </p>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#E6EAF0] text-xs tabular-nums">
                <div>
                  <p className="text-[#667085]">Funded</p>
                  <p className="font-bold text-[#065F46]">{overview?.careSummary?.fundedCount || 0}</p>
                </div>
                <div>
                  <p className="text-[#667085]">Underfunded</p>
                  <p className="font-bold text-[#991B1B]">{overview?.careSummary?.underfundedCount || 0}</p>
                </div>
                <div>
                  <p className="text-[#667085]">Paused</p>
                  <p className="font-bold text-[#92400E]">{overview?.careSummary?.pausedCount || 0}</p>
                </div>
              </div>
            </div>

            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#212E61] flex items-center gap-2">
                  <GraduationCap size={18} className="text-[#86602B]" />
                  Student Academy Wallets Pool
                </h2>
                <span className="text-xs font-bold text-[#667085] tabular-nums">
                  {overview?.academySummary?.walletCount || academyWallets.length} Wallets
                </span>
              </div>
              <p className="text-3xl font-extrabold text-[#212E61] tabular-nums">
                {formatKoboAsNaira(overview?.academySummary?.totalBalanceKobo || 0)}
              </p>
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E6EAF0] text-xs tabular-nums">
                <div>
                  <p className="text-[#667085]">Total Funded</p>
                  <p className="font-bold text-[#065F46]">
                    {formatKoboAsNaira(overview?.academySummary?.totalDepositedKobo || 0)}
                  </p>
                </div>
                <div>
                  <p className="text-[#667085]">Tuition &amp; Carryovers Spent</p>
                  <p className="font-bold text-[#212E61]">
                    {formatKoboAsNaira(overview?.academySummary?.totalSpentKobo || 0)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5">
              <p className="text-xs font-semibold text-[#667085]">Pending Bank Transfers</p>
              <p className="text-2xl font-extrabold text-[#86602B] mt-1 tabular-nums">
                {overview?.pendingBankTransfersCount ??
                  bankReviews.filter((r) => r.status === "PENDING_REVIEW").length}
              </p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5">
              <p className="text-xs font-semibold text-[#667085]">Open Refund Requests</p>
              <p className="text-2xl font-extrabold text-[#212E61] mt-1 tabular-nums">
                {overview?.pendingRefundsCount ??
                  refunds.filter((r) => ["PENDING_REVIEW", "APPROVED_PAYOUT_PENDING", "PAYOUT_VERIFIED"].includes(r.status)).length}
              </p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5">
              <p className="text-xs font-semibold text-[#667085]">Total Ledger Entries</p>
              <p className="text-2xl font-extrabold text-[#212E61] mt-1 tabular-nums">
                {transactions.length}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 2 & 3. CARE WALLETS OR ACADEMY WALLETS */}
      {(activeTab === "CARE_WALLETS" || activeTab === "ACADEMY_WALLETS") && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
          <div className="p-4 sm:px-5 border-b border-[#E6EAF0] flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#212E61]">
              {activeTab === "CARE_WALLETS" ? "All Client Care Wallets" : "All Student Academy Wallets"}
            </h2>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search owner name, UID, or wallet ID..."
              className="h-10 px-3 rounded-xl border border-[#CBD5E1] text-xs w-full sm:w-72"
            />
          </div>
          <div className="divide-y divide-[#E6EAF0]">
            {(activeTab === "CARE_WALLETS" ? careWallets : academyWallets)
              .filter((w) =>
                `${w.ownerName} ${w.ownerEmail || ""} ${w.ownerUid} ${w.walletId}`
                  .toLowerCase()
                  .includes(search.toLowerCase().trim())
              )
              .map((w) => (
                <div
                  key={w.walletId}
                  className="p-4 sm:px-5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-[#212E61]">{w.ownerName || w.ownerUid}</p>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#F7F8FA] border border-[#E6EAF0] text-[#212E61]">
                        {w.operationalStatus}
                      </span>
                      <span
                        className={cn(
                          "text-[11px] font-bold px-2 py-0.5 rounded border",
                          w.status === "ACTIVE"
                            ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                            : "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                        )}
                      >
                        {w.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#667085] font-mono truncate">
                      {w.walletId} · {w.ownerEmail || w.ownerUid}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0 tabular-nums">
                    <div className="md:text-right">
                      <p className="text-base font-extrabold text-[#212E61]">
                        {formatKoboAsNaira(w.availableBalanceKobo)}
                      </p>
                      <p className="text-[11px] text-[#667085]">
                        In: {formatKoboAsNaira(w.totalDepositedKobo)} · Status: {w.operationalStatus}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setLedgerWalletId(w.walletId);
                        setActiveTab("LEDGER");
                      }}
                      className="h-9 px-3 rounded-xl text-xs font-bold"
                    >
                      Ledger
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setAdjWalletId(w.walletId);
                        setActiveTab("ADJUSTMENTS");
                      }}
                      className="h-9 px-3 rounded-xl text-xs font-bold"
                    >
                      Adjust
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={actionBusy === w.walletId}
                      onClick={() => handleToggleWalletStatus(w)}
                      className="h-9 px-3 rounded-xl text-xs font-bold gap-1"
                    >
                      {w.status === "ACTIVE" ? <Lock size={12} /> : <Unlock size={12} />}
                      {w.status === "ACTIVE" ? "Suspend" : "Activate"}
                    </Button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* 4. TRANSACTIONS & LEDGER */}
      {activeTab === "LEDGER" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[#E6EAF0] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ref, wallet, caregiver..."
              className="h-10 px-3 rounded-xl border border-[#CBD5E1]"
            />
            <select
              value={ledgerWalletFilter}
              onChange={(e) => setLedgerWalletFilter(e.target.value as any)}
              className="h-10 px-3 rounded-xl border border-[#CBD5E1] bg-white font-semibold"
            >
              <option value="">All Wallet Types</option>
              <option value="CARE">Care Wallets Only</option>
              <option value="ACADEMY">Academy Wallets Only</option>
            </select>
            <select
              value={ledgerTxFilter}
              onChange={(e) => setLedgerTxFilter(e.target.value as any)}
              className="h-10 px-3 rounded-xl border border-[#CBD5E1] bg-white font-semibold"
            >
              <option value="">All Transaction Types</option>
              {(Object.entries(WALLET_TRANSACTION_LABELS) as [string, string][]).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-10 px-3 rounded-xl border border-[#CBD5E1]"
            />
            <div className="flex gap-2">
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="flex-1 h-10 px-3 rounded-xl border border-[#CBD5E1]"
              />
              {ledgerWalletId && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setLedgerWalletId("")}
                  className="h-10 px-3 rounded-xl text-xs font-bold"
                >
                  Clear Wallet
                </Button>
              )}
            </div>
          </div>

          <div className="divide-y divide-[#E6EAF0]">
            {filteredTx.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#667085]">No matching ledger transactions.</div>
            ) : (
              filteredTx.map((tx) => (
                <div
                  key={tx.transactionId}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#212E61]">
                        {tx.transactionType === "PAUSED_DAY"
                          ? "PAUSED — ₦0.00"
                          : WALLET_TRANSACTION_LABELS[tx.transactionType] || tx.transactionType}
                      </span>
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#F7F8FA] border border-[#E6EAF0]">
                        {tx.walletType}
                      </span>
                    </div>
                    <p className="text-[#475569] truncate">{tx.description}</p>
                    <p className="text-[11px] text-[#667085] font-mono">
                      {tx.transactionId} · Wallet {tx.walletId} · {tx.createdAt}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 tabular-nums">
                    <div className="sm:text-right">
                      <p
                        className={cn(
                          "text-sm font-extrabold",
                          tx.direction === "CREDIT"
                            ? "text-[#065F46]"
                            : tx.direction === "ZERO"
                            ? "text-[#92400E]"
                            : "text-[#212E61]"
                        )}
                      >
                        {tx.direction === "CREDIT" ? "+" : tx.direction === "ZERO" ? "" : "-"}
                        {formatKoboAsNaira(tx.amountKobo)}
                      </p>
                      <p className="text-[11px] text-[#667085]">
                        {formatKoboAsNaira(tx.balanceBeforeKobo)} → {formatKoboAsNaira(tx.balanceAfterKobo)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setSelectedReceipt(tx)}
                      className="h-8 px-2.5 rounded-lg text-xs font-bold"
                    >
                      Receipt
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 5. PAYMENT VERIFICATION */}
      {activeTab === "GATEWAY_INTENTS" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
          <div className="p-4 sm:px-5 border-b border-[#E6EAF0]">
            <h2 className="text-base font-bold text-[#212E61]">Paystack &amp; Flutterwave Intents</h2>
          </div>
          <div className="divide-y divide-[#E6EAF0] text-xs">
            {intents.length === 0 ? (
              <div className="p-8 text-center text-[#667085]">No gateway payment intents yet.</div>
            ) : (
              intents.map((i) => (
                <div key={i.intentId} className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-mono font-bold text-[#212E61]">{i.reference}</p>
                    <p className="text-[#667085]">
                      {i.gateway} · {i.walletType} · Owner: {i.ownerUid}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 tabular-nums">
                    <span className="font-extrabold text-[#212E61]">{formatKoboAsNaira(i.amountKobo)}</span>
                    <span className="px-2 py-0.5 rounded border font-bold bg-[#F7F8FA]">{i.status}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 6. BANK TRANSFER REVIEWS */}
      {activeTab === "BANK_REVIEWS" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
          <div className="p-4 sm:px-5 border-b border-[#E6EAF0]">
            <h2 className="text-base font-bold text-[#212E61]">Bank Transfer Verification Queue</h2>
            <p className="text-xs text-[#667085] mt-0.5">
              Wallet credit releases ONLY when Super Admin approves after verifying the UBA statement.
            </p>
          </div>
          <div className="divide-y divide-[#E6EAF0] text-xs">
            {bankReviews.length === 0 ? (
              <div className="p-8 text-center text-[#667085]">No bank transfer submissions yet.</div>
            ) : (
              bankReviews.map((rev) => (
                <div key={rev.reviewId} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-[#212E61]">{rev.payerName}</span>
                        <span className="px-2 py-0.5 rounded bg-[#F7F8FA] border border-[#E6EAF0] font-bold">
                          {rev.walletType}
                        </span>
                        <span
                          className={cn(
                            "px-2 py-0.5 rounded border font-bold",
                            rev.status === "APPROVED"
                              ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                              : rev.status === "REJECTED"
                              ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                              : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                          )}
                        >
                          {rev.status}
                        </span>
                      </div>
                      <p className="text-[#475569] mt-1">
                        Ref: <strong className="font-mono">{rev.reference}</strong> · Bank: {rev.senderBank} ({rev.senderAccountName}) · Paid {rev.paymentDate}
                      </p>
                    </div>
                    <p className="text-lg font-extrabold text-[#212E61] tabular-nums">
                      {formatKoboAsNaira(rev.amountKobo)}
                    </p>
                  </div>

                  {rev.status === "PENDING_REVIEW" && (
                    <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                      <input
                        type="text"
                        placeholder="Verification note / rejection reason..."
                        value={reviewNoteMap[rev.reviewId] || ""}
                        onChange={(e) =>
                          setReviewNoteMap((m) => ({ ...m, [rev.reviewId]: e.target.value }))
                        }
                        className="flex-1 h-9 px-3 rounded-xl border border-[#CBD5E1]"
                      />
                      {rev.evidenceDataUrl && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setPreviewEvidence(rev)}
                          className="h-9 px-3 rounded-xl text-xs font-bold gap-1"
                        >
                          <Eye size={13} /> Receipt
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="gold"
                        disabled={actionBusy === rev.reviewId}
                        onClick={() => handleBankReviewAction(rev.reviewId, "APPROVE")}
                        className="h-9 px-4 rounded-xl text-xs font-bold"
                      >
                        Approve &amp; Credit
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={actionBusy === rev.reviewId}
                        onClick={() => handleBankReviewAction(rev.reviewId, "REJECT")}
                        className="h-9 px-3.5 rounded-xl text-xs font-bold text-[#991B1B] border-[#FECACA]"
                      >
                        Reject
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 7. REFUND REQUESTS */}
      {activeTab === "REFUNDS" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
          <div className="p-4 sm:px-5 border-b border-[#E6EAF0]">
            <h2 className="text-base font-bold text-[#212E61]">Super Admin Refund Workflow</h2>
            <p className="text-xs text-[#667085] mt-0.5">
              Outward refunds debit the ledger ONLY when Super Admin confirms an external bank/gateway payout reference.
            </p>
          </div>
          <div className="divide-y divide-[#E6EAF0] text-xs">
            {refunds.length === 0 ? (
              <div className="p-8 text-center text-[#667085]">No refund requests logged yet.</div>
            ) : (
              refunds.map((rf) => (
                <div key={rf.refundId} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-[#212E61]">{rf.ownerUid}</span>
                        <span className="px-2 py-0.5 rounded border font-bold bg-[#F7F8FA]">
                          {rf.walletType}
                        </span>
                        <span className="px-2 py-0.5 rounded border font-bold bg-[#FEF3C7] text-[#92400E]">
                          {rf.status}
                        </span>
                      </div>
                      <p className="text-[#475569] mt-1">
                        {rf.bankDetails?.bankName || "Bank"} · {rf.bankDetails?.accountNumber || "On file"} ({rf.bankDetails?.accountName || rf.ownerUid}) — {rf.reason}
                      </p>
                    </div>
                    <p className="text-lg font-extrabold text-[#212E61] tabular-nums">
                      {formatKoboAsNaira(rf.amountKobo)}
                    </p>
                  </div>

                  {!["COMPLETED", "REJECTED", "FAILED"].includes(rf.status) && (
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2 pt-1">
                      <input
                        type="text"
                        placeholder="External bank/gateway transfer ref..."
                        value={refundRefMap[rf.refundId] || ""}
                        onChange={(e) =>
                          setRefundRefMap((m) => ({ ...m, [rf.refundId]: e.target.value }))
                        }
                        className="md:col-span-4 h-9 px-3 rounded-xl border border-[#CBD5E1] font-mono"
                      />
                      <input
                        type="text"
                        placeholder="Approval / rejection note..."
                        value={refundNoteMap[rf.refundId] || ""}
                        onChange={(e) =>
                          setRefundNoteMap((m) => ({ ...m, [rf.refundId]: e.target.value }))
                        }
                        className="md:col-span-4 h-9 px-3 rounded-xl border border-[#CBD5E1]"
                      />
                      <div className="md:col-span-4 flex flex-wrap gap-1.5">
                        {rf.status === "PENDING_REVIEW" && (
                          <Button
                            type="button"
                            onClick={() => handleRefundAction(rf.refundId, "APPROVE")}
                            className="h-9 px-3 rounded-xl text-xs font-bold"
                          >
                            Approve
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="gold"
                          onClick={() => handleRefundAction(rf.refundId, "MARK_COMPLETED")}
                          className="h-9 px-3 rounded-xl text-xs font-bold"
                        >
                          Complete Payout
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => handleRefundAction(rf.refundId, "REJECT")}
                          className="h-9 px-3 rounded-xl text-xs font-bold text-[#991B1B]"
                        >
                          Reject
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 8. MANUAL ADJUSTMENTS */}
      {activeTab === "ADJUSTMENTS" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 max-w-2xl space-y-5">
          <div>
            <h2 className="text-lg font-bold text-[#212E61]">Super Admin Manual Adjustment &amp; Reversal</h2>
            <p className="text-xs text-[#667085] mt-0.5">
              Never edits or deletes history. Every adjustment writes an audited immutable entry with mandatory written justification.
            </p>
          </div>

          <form onSubmit={handleManualAdjustment} className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-[#212E61] mb-1">Target Wallet</label>
              <select
                value={adjWalletId}
                onChange={(e) => setAdjWalletId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1] bg-white font-semibold"
              >
                {wallets.map((w) => (
                  <option key={w.walletId} value={w.walletId}>
                    [{w.walletType}] {w.ownerName || w.ownerUid} — Current: {formatKoboAsNaira(w.availableBalanceKobo)} ({w.walletId})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-[#212E61] mb-1">Adjustment Type</label>
                <select
                  value={adjKind}
                  onChange={(e) => setAdjKind(e.target.value as any)}
                  className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1] bg-white font-semibold"
                >
                  <option value="CREDIT">Manual Credit (+)</option>
                  <option value="DEBIT">Manual Debit (-)</option>
                  <option value="REVERSAL">Reversal (+)</option>
                  <option value="DISPUTE_CORRECTION">Dispute Correction (+)</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-[#212E61] mb-1">Amount (NGN)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={adjAmountNgn}
                  onChange={(e) => setAdjAmountNgn(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1] font-bold tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-[#212E61] mb-1">Original Transaction ID (optional for reversals)</label>
              <input
                type="text"
                value={adjTargetTxId}
                onChange={(e) => setAdjTargetTxId(e.target.value)}
                placeholder="WLT-TX-..."
                className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1] font-mono"
              />
            </div>

            <div>
              <label className="block font-bold text-[#212E61] mb-1">Mandatory Audit Reason</label>
              <textarea
                rows={3}
                required
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                placeholder="Explain exact financial justification for audit trail..."
                className="w-full p-3 rounded-xl border border-[#CBD5E1]"
              />
            </div>

            {selectedAdjWallet && (
              <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between tabular-nums">
                <span>
                  Current: <strong>{formatKoboAsNaira(selectedAdjWallet.availableBalanceKobo)}</strong>
                </span>
                <span>
                  Projected After:{" "}
                  <strong className={previewAfterKobo < 0 ? "text-[#991B1B]" : "text-[#065F46]"}>
                    {formatKoboAsNaira(previewAfterKobo)}
                  </strong>
                </span>
              </div>
            )}

            <Button
              type="submit"
              disabled={adjBusy || previewAfterKobo < 0}
              className="h-11 px-6 rounded-xl text-xs font-bold"
            >
              {adjBusy ? "Applying..." : "Confirm Immutable Adjustment"}
            </Button>
          </form>
        </div>
      )}

      {/* 9. WALLET POLICIES */}
      {activeTab === "POLICIES" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 max-w-3xl space-y-5">
          <div>
            <h2 className="text-lg font-bold text-[#212E61]">Pause Care, Cutoff &amp; Gateway Policy Settings</h2>
            <p className="text-xs text-[#667085] mt-0.5">
              Late cancellation fees remain DISABLED until Super Admin configures the fee and enables both "Policy Active" and "Late Fee Enabled".
            </p>
          </div>

          <form onSubmit={handleSavePolicy} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-[#212E61] mb-1">Evaluation Mode (Africa/Lagos)</label>
                <select
                  value={policyForm.evaluationMode}
                  onChange={(e) => setPolicyForm((f) => ({ ...f, evaluationMode: e.target.value as any }))}
                  className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1] bg-white font-semibold"
                >
                  <option value="NOTICE_HOURS">Hours Before Shift Start</option>
                  <option value="PREVIOUS_DAY_CUTOFF">Previous-Day Cutoff Time (WAT)</option>
                  <option value="BOTH_REQUIRED">Both Notice Hours &amp; Cutoff Required</option>
                  <option value="DISABLED">Disabled (No Auto Late Fee)</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-[#212E61] mb-1">Pause Notice Hours</label>
                <input
                  type="number"
                  min={1}
                  max={72}
                  value={policyForm.pauseNoticeHours}
                  onChange={(e) => setPolicyForm((f) => ({ ...f, pauseNoticeHours: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1] font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-[#212E61] mb-1">Previous-Day Cutoff (HH:MM WAT)</label>
                <input
                  type="time"
                  value={policyForm.previousDayCutoffTime}
                  onChange={(e) => setPolicyForm((f) => ({ ...f, previousDayCutoffTime: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1] font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-[#212E61] mb-1">Late Cancellation Fee (NGN)</label>
                <input
                  type="number"
                  min={0}
                  value={policyForm.lateCancellationFeeNgn}
                  onChange={(e) => setPolicyForm((f) => ({ ...f, lateCancellationFeeNgn: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1] font-bold tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
              {[
                { key: "active", label: "Policy Rules Active" },
                { key: "lateFeeEnabled", label: "Enable Auto Late-Cancel Deduction" },
                { key: "requireSupervisorShiftValidation", label: "Require Supervisor Shift Sign-Off" },
                { key: "paystackEnabled", label: "Allow Paystack Top-Ups" },
                { key: "flutterwaveEnabled", label: "Allow Flutterwave Top-Ups" },
                { key: "bankTransferEnabled", label: "Allow UBA Bank Transfer Proofs" },
              ].map((item) => (
                <label key={item.key} className="flex items-center gap-2.5 font-semibold text-[#212E61] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={(policyForm as any)[item.key]}
                    onChange={(e) =>
                      setPolicyForm((f) => ({ ...f, [item.key]: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#212E61]"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>

            <div>
              <label className="block font-bold text-[#212E61] mb-1">Refund Policy Summary</label>
              <textarea
                rows={2}
                value={policyForm.refundPolicySummary}
                onChange={(e) => setPolicyForm((f) => ({ ...f, refundPolicySummary: e.target.value }))}
                className="w-full p-3 rounded-xl border border-[#CBD5E1]"
              />
            </div>

            <Button type="submit" disabled={savingPolicy} className="h-11 px-6 rounded-xl text-xs font-bold">
              {savingPolicy ? "Saving..." : "Save Financial Policy"}
            </Button>
          </form>
        </div>
      )}

      {/* 10. FINANCIAL AUDIT LOGS */}
      {activeTab === "AUDIT_LOGS" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
          <div className="p-4 sm:px-5 border-b border-[#E6EAF0]">
            <h2 className="text-base font-bold text-[#212E61]">Immutable Financial Audit Trail</h2>
          </div>
          <div className="divide-y divide-[#E6EAF0] text-xs">
            {auditLogs.length === 0 ? (
              <div className="p-8 text-center text-[#667085]">No audit log entries recorded yet.</div>
            ) : (
              auditLogs.map((log) => (
                <div key={log.auditId} className="p-4 sm:px-5 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#212E61]">{log.action}</span>
                    <span className="text-[11px] text-[#667085] font-mono">{log.createdAt}</span>
                  </div>
                  <p className="text-[#475569]">{log.reason}</p>
                  <p className="text-[11px] text-[#667085]">
                    Actor: {log.actorEmail || log.actorUid} ({log.actorRole})
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Evidence Preview Modal */}
      {previewEvidence && (
        <div className="fixed inset-0 z-[130] bg-[#212E61]/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#212E61]">Transfer Proof · {previewEvidence.reference}</h3>
              <button
                type="button"
                onClick={() => setPreviewEvidence(null)}
                className="w-8 h-8 rounded-lg bg-[#F7F8FA] flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            {previewEvidence.evidenceDataUrl?.startsWith("data:image/") ? (
              <img
                src={previewEvidence.evidenceDataUrl}
                alt="Bank transfer receipt"
                className="w-full max-h-80 object-contain rounded-xl border border-[#E6EAF0]"
              />
            ) : (
              <p className="text-xs text-[#475569]">Document attached ({previewEvidence.reference}).</p>
            )}
          </div>
        </div>
      )}

      {/* Receipt Modal */}
      {selectedReceipt && (
        <div className="fixed inset-0 z-[130] bg-[#212E61]/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E6EAF0] pb-3">
              <h3 className="text-base font-bold text-[#212E61]">Ledger Entry Receipt</h3>
              <button
                type="button"
                onClick={() => setSelectedReceipt(null)}
                className="w-8 h-8 rounded-lg bg-[#F7F8FA] flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs space-y-1.5 tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#667085]">Tx ID</span>
                <span className="font-mono font-bold text-[#212E61]">{selectedReceipt.transactionId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#667085]">Wallet</span>
                <span className="font-bold text-[#212E61]">{selectedReceipt.walletId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#667085]">Amount</span>
                <span className="font-bold text-[#212E61]">{formatKoboAsNaira(selectedReceipt.amountKobo)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#667085]">Balance After</span>
                <span className="font-bold text-[#212E61]">{formatKoboAsNaira(selectedReceipt.balanceAfterKobo)}</span>
              </div>
              <p className="pt-2 border-t border-[#E6EAF0] text-[#475569]">{selectedReceipt.description}</p>
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => window.print()} className="h-9 px-3 rounded-xl text-xs font-bold gap-1">
                <Printer size={13} /> Print
              </Button>
              <Button type="button" onClick={() => setSelectedReceipt(null)} className="flex-1 h-9 rounded-xl text-xs font-bold">
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
