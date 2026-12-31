import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CalendarOff,
  Camera,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Lock,
  PauseCircle,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import { auth } from "../../lib/firebase";
import { getAuthenticatedHeaders } from "../../lib/rbac";
import {
  formatKoboAsNaira,
  WALLET_TRANSACTION_LABELS,
  type BankTransferReviewRecord,
  type CarePauseRecord,
  type RefundRequestRecord,
  type WalletOperationalStatus,
  type WalletPolicyConfig,
  type WalletRecord,
  type WalletTransactionRecord,
  type WalletTransactionType,
} from "../../lib/serviceCredits";

interface CareWalletPanelProps {
  client: any;
  onNotify?: (msg: string) => void;
}

const OPS_STATUS_STYLES: Record<
  WalletOperationalStatus,
  { label: string; badgeClass: string; desc: string }
> = {
  FUNDED: {
    label: "FUNDED",
    badgeClass: "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]",
    desc: "Active Care Credits are ready for scheduled home visits.",
  },
  UNDERFUNDED: {
    label: "UNDERFUNDED",
    badgeClass: "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]",
    desc: "Balance is too low to cover upcoming shifts. Top up to keep visits uninterrupted.",
  },
  PAUSED: {
    label: "PAUSED",
    badgeClass: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
    desc: "Care is temporarily paused. No shift fees deduct on approved pause dates.",
  },
};

function getLagosNowClock() {
  try {
    return new Intl.DateTimeFormat("en-NG", {
      timeZone: "Africa/Lagos",
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date());
  } catch {
    return new Date().toLocaleTimeString();
  }
}

export default function CareWalletPanel({ client, onNotify }: CareWalletPanelProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [wallet, setWallet] = useState<WalletRecord | null>(null);
  const [transactions, setTransactions] = useState<WalletTransactionRecord[]>([]);
  const [pauses, setPauses] = useState<CarePauseRecord[]>([]);
  const [bankReviews, setBankReviews] = useState<BankTransferReviewRecord[]>([]);
  const [refunds, setRefunds] = useState<RefundRequestRecord[]>([]);
  const [policy, setPolicy] = useState<WalletPolicyConfig | null>(null);
  const [canMutate, setCanMutate] = useState(true);
  const [gatewayStatus, setGatewayStatus] = useState<{
    paystackConfigured: boolean;
    flutterwaveConfigured: boolean;
  }>({ paystackConfigured: false, flutterwaveConfigured: false });

  // Filters & modals
  const [txFilter, setTxFilter] = useState<"ALL" | WalletTransactionType>("ALL");
  const [selectedReceipt, setSelectedReceipt] = useState<WalletTransactionRecord | null>(null);
  const [lagosClock, setLagosClock] = useState<string>(() => getLagosNowClock());

  // Top-up state
  const [showTopUpModal, setShowTopUpModal] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState("100000");
  const [topUpGateway, setTopUpGateway] = useState<"PAYSTACK" | "FLUTTERWAVE">("PAYSTACK");
  const [topUpBusy, setTopUpBusy] = useState(false);
  const [bankFallbackRef, setBankFallbackRef] = useState<string | null>(null);

  // Bank transfer submission form
  const [bankRef, setBankRef] = useState("");
  const [bankDate, setBankDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [bankAmount, setBankAmount] = useState("100000");
  const [senderBank, setSenderBank] = useState("");
  const [senderAccountName, setSenderAccountName] = useState("");
  const [receiptFileUrl, setReceiptFileUrl] = useState("");
  const [bankNotes, setBankNotes] = useState("");
  const [submittingBank, setSubmittingBank] = useState(false);

  // Pause care modal state
  const [showPauseModal, setShowPauseModal] = useState(false);
  const [pauseDate, setPauseDate] = useState(() => {
    const d = new Date(Date.now() + 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [pauseReason, setPauseReason] = useState("");
  const [pauseBusy, setPauseBusy] = useState(false);

  // Refund request modal state
  const [showRefundModal, setShowRefundModal] = useState(false);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundBank, setRefundBank] = useState("");
  const [refundAcctNum, setRefundAcctNum] = useState("");
  const [refundAcctName, setRefundAcctName] = useState("");
  const [refundBusy, setRefundBusy] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setLagosClock(getLagosNowClock()), 30000);
    return () => clearInterval(timer);
  }, []);

  const loadCareWallet = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const headers = await getAuthenticatedHeaders();
      const res = await fetch("/api/wallets/care", { headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.message || "Could not load your Care Wallet right now.");
        return;
      }
      setWallet(data.wallet || null);
      setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
      setPauses(Array.isArray(data.pauses) ? data.pauses : []);
      setBankReviews(Array.isArray(data.bankReviews) ? data.bankReviews : []);
      setRefunds(Array.isArray(data.refunds) ? data.refunds : []);
      setPolicy(data.policy || null);
      setCanMutate(data.canMutateCareWallet !== false);
      if (data.gatewayStatus) setGatewayStatus(data.gatewayStatus);
    } catch (err: any) {
      setError(err?.message || "Network error loading Care Wallet.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCareWallet();
  }, [loadCareWallet]);

  // Verify Paystack return reference if present in URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("paystack_ref") || params.get("trxref");
    if (!ref || !ref.startsWith("VACS-CWL-")) return;
    (async () => {
      try {
        const headers = await getAuthenticatedHeaders({ "Content-Type": "application/json" });
        const res = await fetch("/api/wallets/topup/verify", {
          method: "POST",
          headers,
          body: JSON.stringify({ reference: ref, provider: "PAYSTACK" }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.credited) {
          setBanner({
            type: "ok",
            text: `Payment verified! Care Wallet balance updated for reference ${ref}.`,
          });
          await loadCareWallet();
        }
      } catch {
        // non-blocking
      }
    })();
  }, [loadCareWallet]);

  const showToast = (type: "ok" | "err", text: string) => {
    setBanner({ type, text });
    if (type === "ok") onNotify?.(text);
    setTimeout(() => setBanner(null), 6000);
  };

  const handleInitializeTopUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(topUpAmount);
    if (!Number.isFinite(numericAmount) || numericAmount < 100) {
      showToast("err", "Enter an amount of at least ₦100.");
      return;
    }
    setTopUpBusy(true);
    setBankFallbackRef(null);
    try {
      const headers = await getAuthenticatedHeaders({ "Content-Type": "application/json" });
      const res = await fetch("/api/wallets/topup/initialize", {
        method: "POST",
        headers,
        body: JSON.stringify({
          walletType: "CARE",
          amountNgn: numericAmount,
          gateway: topUpGateway,
          returnPath: "/portal/client/billing",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("err", data?.message || "Could not start payment.");
        return;
      }
      if (data.gatewayConfigured && data.authorizationUrl) {
        window.location.assign(data.authorizationUrl);
        return;
      }
      // Honest bank-transfer fallback when gateway key is unset
      setBankFallbackRef(data.reference || `VACS-CWL-${Date.now()}`);
      setBankRef(data.reference || "");
      setBankAmount(String(numericAmount));
      showToast(
        "ok",
        data.message ||
          "Online card checkout key is not active on this server. Transfer to UBA and submit your receipt below."
      );
    } catch (err: any) {
      showToast("err", err?.message || "Network error starting top-up.");
    } finally {
      setTopUpBusy(false);
    }
  };

  const handleReceiptFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast("err", "Receipt image/PDF must be under 2 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setReceiptFileUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitBankTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(bankAmount);
    if (!bankRef.trim() || !Number.isFinite(numericAmount) || numericAmount < 100) {
      showToast("err", "Enter your bank transfer reference and exact Naira amount paid.");
      return;
    }
    setSubmittingBank(true);
    try {
      const headers = await getAuthenticatedHeaders({ "Content-Type": "application/json" });
      const res = await fetch("/api/wallets/bank-transfer", {
        method: "POST",
        headers,
        body: JSON.stringify({
          walletType: "CARE",
          reference: bankRef.trim(),
          paymentDate: bankDate,
          amountNgn: numericAmount,
          senderBank: senderBank.trim() || "UBA / Nigerian Bank",
          senderAccountName: senderAccountName.trim() || client?.fullName || "Family Payer",
          payerName: client?.fullName || auth.currentUser?.displayName || "Family Payer",
          payerEmail: client?.email || auth.currentUser?.email || "",
          payerPhone: client?.phone || "",
          evidenceDataUrl: receiptFileUrl,
          notes: bankNotes.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("err", data?.message || "Could not submit bank transfer proof.");
        return;
      }
      setShowTopUpModal(false);
      setBankFallbackRef(null);
      setBankRef("");
      setReceiptFileUrl("");
      setBankNotes("");
      showToast(
        "ok",
        "Transfer receipt queued for Super Admin review. Care credits appear once confirmed."
      );
      await loadCareWallet();
    } catch (err: any) {
      showToast("err", err?.message || "Network error submitting transfer proof.");
    } finally {
      setSubmittingBank(false);
    }
  };

  const handleSubmitPause = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pauseDate || !pauseReason.trim()) {
      showToast("err", "Pick a date and enter a brief reason to pause care.");
      return;
    }
    setPauseBusy(true);
    try {
      const headers = await getAuthenticatedHeaders({ "Content-Type": "application/json" });
      const res = await fetch("/api/wallets/care/pause", {
        method: "POST",
        headers,
        body: JSON.stringify({
          ownerUid: wallet?.ownerUid,
          pauseDate,
          reason: pauseReason.trim(),
          beneficiaryName: client?.fullName || "Care Recipient",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("err", data?.message || "Could not pause care.");
        return;
      }
      setShowPauseModal(false);
      setPauseReason("");
      showToast("ok", data.message || "Care pause saved.");
      await loadCareWallet();
    } catch (err: any) {
      showToast("err", err?.message || "Network error saving care pause.");
    } finally {
      setPauseBusy(false);
    }
  };

  const handleSubmitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wallet) return;
    const numericAmount = Number(refundAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      showToast("err", "Enter a valid refund amount in Naira.");
      return;
    }
    if (!refundReason.trim() || !refundBank.trim() || !refundAcctNum.trim() || !refundAcctName.trim()) {
      showToast("err", "Fill in the refund reason and verified bank account details.");
      return;
    }
    setRefundBusy(true);
    try {
      const headers = await getAuthenticatedHeaders({ "Content-Type": "application/json" });
      const res = await fetch("/api/wallets/refunds", {
        method: "POST",
        headers,
        body: JSON.stringify({
          walletId: wallet.walletId,
          amountNgn: numericAmount,
          reason: refundReason.trim(),
          bankName: refundBank.trim(),
          accountNumber: refundAcctNum.trim(),
          accountName: refundAcctName.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("err", data?.message || "Could not submit refund request.");
        return;
      }
      setShowRefundModal(false);
      setRefundAmount("");
      setRefundReason("");
      showToast(
        "ok",
        "Formal refund request logged. Only Super Admin can review and release approved refunds."
      );
      await loadCareWallet();
    } catch (err: any) {
      showToast("err", err?.message || "Network error submitting refund request.");
    } finally {
      setRefundBusy(false);
    }
  };

  const filteredTx = useMemo(() => {
    if (txFilter === "ALL") return transactions;
    return transactions.filter((t) => t.transactionType === txFilter);
  }, [transactions, txFilter]);

  const opsInfo = OPS_STATUS_STYLES[wallet?.operationalStatus || "UNDERFUNDED"];

  const policySummaryText = useMemo(() => {
    if (!policy || !policy.active || !policy.lateFeeEnabled) {
      return "Automatic late-cancellation deductions are currently OFF until activated by VACS Super Admin. Approved pause days record as PAUSED — ₦0.00.";
    }
    if (policy.evaluationMode === "PREVIOUS_DAY_CUTOFF") {
      return `Pause before ${policy.previousDayCutoffTime} WAT the previous day for ₦0.00 pause. Late requests may incur ${formatKoboAsNaira(
        policy.lateCancellationFeeKobo
      )}.`;
    }
    return `Pause at least ${policy.pauseNoticeHours} hours before shift start (Africa/Lagos) for ₦0.00 pause. Late requests may incur ${formatKoboAsNaira(
      policy.lateCancellationFeeKobo
    )}.`;
  }, [policy]);

  if (loading && !wallet) {
    return (
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-8 text-center text-sm text-[#667085]">
        Loading your Care Wallet and verified payment ledger...
      </div>
    );
  }

  return (
    <div className="space-y-6 font-sans">
      {banner && (
        <div
          className={cn(
            "px-4 py-3 rounded-xl border text-sm font-semibold flex items-start justify-between gap-3",
            banner.type === "ok"
              ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="px-4 py-3 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-sm font-semibold">
          {error}
        </div>
      )}

      {!canMutate && (
        <div className="px-4 py-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-[#212E61] text-xs sm:text-sm font-medium flex items-center gap-2.5">
          <Lock size={16} className="text-[#86602B] shrink-0" />
          <span>
            View-Only Access: Only your Family Care Manager can top up funds, pause care dates, or submit refund requests.
          </span>
        </div>
      )}

      {wallet?.operationalStatus === "UNDERFUNDED" && (
        <div className="p-4 rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={18} className="shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm">
              <p className="font-bold">Care Wallet Needs Top-Up</p>
              <p className="mt-0.5">
                Your balance is currently low for upcoming visits. Your active Care Plan stays open, but verified visits cannot deduct until funded.
              </p>
            </div>
          </div>
          {canMutate && (
            <Button
              type="button"
              variant="gold"
              onClick={() => setShowTopUpModal(true)}
              className="h-10 px-4 rounded-xl text-xs font-bold shrink-0"
            >
              Fund Care Wallet
            </Button>
          )}
        </div>
      )}

      {/* Care Wallet Balance & KPI Hero */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-[#212E61] text-white p-6 rounded-2xl flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#A3C7CF] uppercase tracking-wider">
                Family Care Wallet (Home Care Only)
              </span>
              <span
                className={cn(
                  "px-2.5 py-0.5 rounded-md border text-[11px] font-bold",
                  opsInfo.badgeClass
                )}
              >
                {opsInfo.label}
              </span>
            </div>
            <p className="text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums">
              {formatKoboAsNaira(wallet?.availableBalanceKobo || 0)}
            </p>
            <p className="text-xs text-[#A3C7CF] leading-relaxed">{opsInfo.desc}</p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {canMutate && (
              <>
                <Button
                  type="button"
                  variant="gold"
                  onClick={() => {
                    setBankFallbackRef(null);
                    setShowTopUpModal(true);
                  }}
                  className="h-11 px-4 rounded-xl text-xs sm:text-sm font-bold gap-1.5"
                >
                  <Plus size={15} />
                  Fund Care Wallet
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowPauseModal(true)}
                  className="h-11 px-4 rounded-xl text-xs sm:text-sm font-semibold text-white border-white/30 hover:bg-white/10 gap-1.5"
                >
                  <PauseCircle size={15} />
                  Pause Care
                </Button>
              </>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={loadCareWallet}
              className="h-11 px-3 rounded-xl text-xs font-semibold text-white border-white/20 hover:bg-white/10"
              aria-label="Refresh Care Wallet"
            >
              <RefreshCw size={15} />
            </Button>
          </div>
        </div>

        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 flex flex-col justify-between gap-2">
            <span className="text-xs font-semibold text-[#667085]">Reserved Balance</span>
            <p className="text-xl font-extrabold text-[#212E61] tabular-nums">
              {formatKoboAsNaira(wallet?.reservedBalanceKobo || 0)}
            </p>
            <span className="text-[11px] text-[#667085]">Held for active scheduled visits</span>
          </div>

          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 flex flex-col justify-between gap-2">
            <span className="text-xs font-semibold text-[#667085]">Total Funded to Date</span>
            <p className="text-xl font-extrabold text-[#065F46] tabular-nums">
              {formatKoboAsNaira(wallet?.totalDepositedKobo || 0)}
            </p>
            <span className="text-[11px] text-[#667085]">Verified Care top-ups only</span>
          </div>

          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 flex flex-col justify-between gap-2">
            <span className="text-xs font-semibold text-[#667085]">Paused Care Days</span>
            <p className="text-xl font-extrabold text-[#86602B] tabular-nums">
              {wallet?.pausedDaysCount || 0} {wallet?.pausedDaysCount === 1 ? "Day" : "Days"}
            </p>
            <span className="text-[11px] text-[#667085]">Zero shift fee on approved pauses</span>
          </div>

          {/* Policy & Africa/Lagos Cutoff Box */}
          <div className="sm:col-span-3 bg-[#F7F8FA] border border-[#E6EAF0] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#212E61]">
                <Clock size={14} className="text-[#86602B]" />
                <span>Pause Care Policy &amp; Cutoff Notice (Africa/Lagos: {lagosClock})</span>
              </div>
              <p className="text-xs text-[#475569] leading-relaxed">{policySummaryText}</p>
            </div>
            {canMutate && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowRefundModal(true)}
                className="h-9 px-3.5 rounded-xl text-xs font-bold border-[#CBD5E1] text-[#212E61] shrink-0"
              >
                Request Refund
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Closed-Loop Notice */}
      <div className="p-3.5 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] text-xs text-[#212E61] flex items-center gap-2.5">
        <ShieldCheck size={16} className="shrink-0" />
        <span>
          <strong>Closed-Loop Care Credits:</strong> Funds here apply strictly to verified VACS home-care visits. They cannot be transferred to other people or used for Academy tuition, and refunds require Super Admin verification.
        </span>
      </div>

      {/* Pending Bank Transfers & Refund Requests */}
      {(bankReviews.length > 0 || refunds.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {bankReviews.length > 0 && (
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#212E61] flex items-center gap-2">
                <Building2 size={16} className="text-[#86602B]" />
                Bank Transfer Reviews ({bankReviews.length})
              </h3>
              <div className="divide-y divide-[#E6EAF0] text-xs">
                {bankReviews.slice(0, 4).map((rev) => (
                  <div key={rev.reviewId} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-[#212E61] truncate">{rev.reference}</p>
                      <p className="text-[#667085]">{rev.paymentDate} · {rev.senderBank}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-[#212E61] tabular-nums">
                        {formatKoboAsNaira(rev.amountKobo)}
                      </p>
                      <span
                        className={cn(
                          "inline-block text-[10px] font-bold px-2 py-0.5 rounded border mt-0.5",
                          rev.status === "APPROVED"
                            ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                            : rev.status === "REJECTED"
                            ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                            : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                        )}
                      >
                        {rev.status.replace("_", " ")}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {refunds.length > 0 && (
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#212E61] flex items-center gap-2">
                <RotateCcw size={16} className="text-[#86602B]" />
                Refund Requests ({refunds.length})
              </h3>
              <div className="divide-y divide-[#E6EAF0] text-xs">
                {refunds.slice(0, 4).map((rf) => (
                  <div key={rf.refundId} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-[#212E61] truncate">{rf.reason}</p>
                      <p className="text-[#667085]">
                        {rf.bankDetails?.bankName || "Verified Bank"} · {rf.bankDetails?.accountNumber || "On file"}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-[#212E61] tabular-nums">
                        {formatKoboAsNaira(rf.amountKobo)}
                      </p>
                      <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded border mt-0.5 bg-[#F7F8FA] text-[#212E61] border-[#E6EAF0]">
                        {rf.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Care Pause History */}
      {pauses.length > 0 && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#212E61] flex items-center gap-2">
            <CalendarOff size={16} className="text-[#86602B]" />
            Saved Care Pause Dates
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {pauses.slice(0, 6).map((p) => (
              <div key={p.pauseId} className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#212E61] tabular-nums">{p.shiftDate}</span>
                  <span className="font-bold text-[#92400E] bg-[#FEF3C7] border border-[#FDE68A] px-2 py-0.5 rounded">
                    {p.status === "PAUSED_ZERO_FEE" ? "PAUSED — ₦0.00" : p.status}
                  </span>
                </div>
                <p className="text-[#475569] line-clamp-2">{p.decisionReason}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Immutable Ledger Table */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-[#E6EAF0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#212E61]">Care Wallet Ledger &amp; Receipts</h3>
            <p className="text-xs text-[#667085] mt-0.5">
              Verified credits, shift charges backed by live camera proof, and ₦0.00 pause days.
            </p>
          </div>
          <select
            value={txFilter}
            onChange={(e) => setTxFilter(e.target.value as any)}
            className="h-10 px-3 rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#212E61] bg-white"
          >
            <option value="ALL">All Entries ({transactions.length})</option>
            <option value="TOP_UP">Care Wallet Top-Ups</option>
            <option value="SHIFT_DEDUCTION">Verified Shift Deductions</option>
            <option value="PAUSED_DAY">Paused Care Days (₦0.00)</option>
            <option value="LATE_CANCEL_FEE">Late Cancellation Charges</option>
            <option value="REFUND">Refunds</option>
          </select>
        </div>

        {filteredTx.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#667085]">
            No wallet entries match this filter yet.
          </div>
        ) : (
          <div className="divide-y divide-[#E6EAF0]">
            {filteredTx.map((tx) => {
              const label =
                tx.transactionType === "PAUSED_DAY"
                  ? "PAUSED — ₦0.00"
                  : WALLET_TRANSACTION_LABELS[tx.transactionType] || tx.transactionType;
              const isCredit = tx.direction === "CREDIT";
              const isNeutral = tx.direction === "ZERO";
              const hasCameraProof = Boolean(
                tx.proofStatus === "CAMERA_AND_SUPERVISOR_VERIFIED" ||
                tx.metadata?.proofHash
              );
              return (
                <div
                  key={tx.transactionId}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAFBFD]"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={cn(
                        "w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border",
                        isCredit
                          ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                          : isNeutral
                          ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                          : "bg-[#F7F8FA] text-[#212E61] border-[#E6EAF0]"
                      )}
                    >
                      {isCredit ? (
                        <ArrowDownLeft size={18} />
                      ) : isNeutral ? (
                        <PauseCircle size={18} />
                      ) : (
                        <ArrowUpRight size={18} />
                      )}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-[#212E61]">{label}</p>
                        {hasCameraProof && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#065F46] bg-[#D1FAE5] px-2 py-0.5 rounded">
                            <Camera size={11} /> Live Camera Verified
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#475569] truncate">{tx.description}</p>
                      <p className="text-[11px] text-[#667085] tabular-nums">
                        {new Date(tx.createdAt).toLocaleString("en-NG", {
                          timeZone: "Africa/Lagos",
                        })}{" "}
                        · Ref: <span className="font-mono">{tx.referenceId || tx.shiftId || tx.transactionId}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <div className="sm:text-right tabular-nums">
                      <p
                        className={cn(
                          "text-sm font-extrabold",
                          isCredit
                            ? "text-[#065F46]"
                            : isNeutral
                            ? "text-[#92400E]"
                            : "text-[#212E61]"
                        )}
                      >
                        {isCredit ? "+" : isNeutral ? "" : "-"}
                        {formatKoboAsNaira(tx.amountKobo)}
                      </p>
                      <p className="text-[11px] text-[#667085]">
                        Bal: {formatKoboAsNaira(tx.balanceAfterKobo)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setSelectedReceipt(tx)}
                      className="h-9 px-3 rounded-xl text-xs font-semibold gap-1.5"
                    >
                      <FileText size={13} /> Receipt
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Fund Care Wallet Modal (Paystack / Flutterwave / UBA Proof) */}
      {showTopUpModal && (
        <div className="fixed inset-0 z-[120] bg-[#212E61]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-[#E6EAF0] max-w-lg w-full p-6 space-y-5 shadow-xl my-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                  Care Wallet Top-Up
                </p>
                <h3 className="text-xl font-bold text-[#212E61]">Add Funds to Care Wallet</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowTopUpModal(false)}
                className="w-9 h-9 rounded-lg bg-[#F7F8FA] flex items-center justify-center text-[#667085] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {!bankFallbackRef ? (
              <form onSubmit={handleInitializeTopUp} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-[#212E61] mb-1.5">
                    Amount to Add (NGN)
                  </label>
                  <input
                    type="number"
                    min={100}
                    step="100"
                    value={topUpAmount}
                    onChange={(e) => setTopUpAmount(e.target.value)}
                    className="w-full h-12 px-4 rounded-xl border border-[#CBD5E1] text-xl font-bold text-[#212E61] tabular-nums"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {["50000", "100000", "140000", "240000"].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setTopUpAmount(val)}
                      className={cn(
                        "min-h-[44px] py-2 px-2 rounded-xl border text-xs font-bold tabular-nums cursor-pointer whitespace-nowrap",
                        topUpAmount === val
                          ? "bg-[#212E61] text-white border-[#212E61]"
                          : "bg-[#F7F8FA] text-[#212E61] border-[#E6EAF0]"
                      )}
                    >
                      ₦{Number(val).toLocaleString()}
                    </button>
                  ))}
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold text-[#212E61]">
                    Choose Payment Method
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setTopUpGateway("PAYSTACK")}
                      className={cn(
                        "p-3 rounded-xl border text-left text-xs cursor-pointer",
                        topUpGateway === "PAYSTACK"
                          ? "border-[#212E61] bg-[#EEF6F6]"
                          : "border-[#E6EAF0] bg-white"
                      )}
                    >
                      <p className="font-bold text-[#212E61] flex items-center gap-1.5">
                        <CreditCard size={14} /> Paystack
                      </p>
                      <p className="text-[11px] text-[#667085] mt-0.5">
                        {gatewayStatus.paystackConfigured ? "Online checkout ready" : "Requires UBA proof"}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTopUpGateway("FLUTTERWAVE")}
                      className={cn(
                        "p-3 rounded-xl border text-left text-xs cursor-pointer",
                        topUpGateway === "FLUTTERWAVE"
                          ? "border-[#212E61] bg-[#EEF6F6]"
                          : "border-[#E6EAF0] bg-white"
                      )}
                    >
                      <p className="font-bold text-[#212E61] flex items-center gap-1.5">
                        <CreditCard size={14} /> Flutterwave
                      </p>
                      <p className="text-[11px] text-[#667085] mt-0.5">
                        {gatewayStatus.flutterwaveConfigured ? "Online checkout ready" : "Requires UBA proof"}
                      </p>
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <Button
                    type="submit"
                    disabled={topUpBusy}
                    className="flex-1 h-11 rounded-xl text-xs font-bold"
                  >
                    {topUpBusy ? "Connecting..." : `Continue with ${topUpGateway}`}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      const ref = `VACS-CWL-BANK-${Date.now().toString().slice(-6)}`;
                      setBankFallbackRef(ref);
                      setBankRef(ref);
                      setBankAmount(topUpAmount);
                    }}
                    className="h-11 px-4 rounded-xl text-xs font-bold gap-1.5"
                  >
                    <Building2 size={14} /> Pay by UBA Transfer
                  </Button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleSubmitBankTransfer} className="space-y-4">
                <div className="p-4 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] text-xs space-y-1 text-[#212E61]">
                  <p className="font-bold">Official VACS UBA Bank Details</p>
                  <p>Bank: <strong>United Bank for Africa (UBA)</strong></p>
                  <p>Account Name: <strong>VISITING ANGELS CAREGIVER SOLUTIONS</strong></p>
                  <p>Account Number: <strong className="font-mono text-sm">1032081414</strong></p>
                  <p>Payment Reference: <strong className="font-mono">{bankFallbackRef}</strong></p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-[#212E61] mb-1">Amount Paid (NGN)</label>
                    <input
                      type="number"
                      min={100}
                      required
                      value={bankAmount}
                      onChange={(e) => setBankAmount(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1] font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#212E61] mb-1">Payment Date</label>
                    <input
                      type="date"
                      required
                      value={bankDate}
                      onChange={(e) => setBankDate(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#212E61] mb-1">Sender Bank</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. GTBank, Zenith, Access"
                      value={senderBank}
                      onChange={(e) => setSenderBank(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#212E61] mb-1">Sender Account Name</label>
                    <input
                      type="text"
                      required
                      placeholder="Name on sending account"
                      value={senderAccountName}
                      onChange={(e) => setSenderAccountName(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-[#212E61] mb-1">Transfer Reference / Session ID</label>
                    <input
                      type="text"
                      required
                      value={bankRef}
                      onChange={(e) => setBankRef(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1] font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-[#212E61] mb-1">Upload Transfer Receipt (Image/PDF, optional)</label>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={handleReceiptFileChange}
                      className="w-full text-xs"
                    />
                  </div>
                </div>

                <div className="flex gap-2.5 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setBankFallbackRef(null)}
                    className="h-11 px-4 rounded-xl text-xs font-bold"
                  >
                    Back
                  </Button>
                  <Button
                    type="submit"
                    disabled={submittingBank}
                    variant="gold"
                    className="flex-1 h-11 rounded-xl text-xs font-bold"
                  >
                    {submittingBank ? "Submitting Proof..." : "Submit for Super Admin Verification"}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Pause Care Modal */}
      {showPauseModal && (
        <div className="fixed inset-0 z-[120] bg-[#212E61]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E6EAF0] max-w-md w-full p-6 space-y-5 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                  Care Schedule Pause
                </p>
                <h3 className="text-xl font-bold text-[#212E61]">Pause a Home Care Day</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPauseModal(false)}
                className="w-9 h-9 rounded-lg bg-[#F7F8FA] flex items-center justify-center text-[#667085] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] text-xs text-[#212E61] leading-relaxed">
              {policySummaryText}
            </div>

            <form onSubmit={handleSubmitPause} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#212E61] mb-1">
                  Date to Pause (Africa/Lagos)
                </label>
                <input
                  type="date"
                  required
                  value={pauseDate}
                  onChange={(e) => setPauseDate(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#CBD5E1] text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#212E61] mb-1">
                  Reason for Pausing Care
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="e.g., Family visiting, hospital appointment, or travel"
                  value={pauseReason}
                  onChange={(e) => setPauseReason(e.target.value)}
                  className="w-full p-3 rounded-xl border border-[#CBD5E1] text-xs"
                />
              </div>
              <div className="flex gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowPauseModal(false)}
                  className="h-11 px-4 rounded-xl text-xs font-bold"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={pauseBusy}
                  className="flex-1 h-11 rounded-xl text-xs font-bold"
                >
                  {pauseBusy ? "Saving..." : "Confirm Care Pause"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Formal Refund Request Modal */}
      {showRefundModal && (
        <div className="fixed inset-0 z-[120] bg-[#212E61]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E6EAF0] max-w-md w-full p-6 space-y-5 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                  Formal Refund Request
                </p>
                <h3 className="text-xl font-bold text-[#212E61]">Request Care Wallet Refund</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowRefundModal(false)}
                className="w-9 h-9 rounded-lg bg-[#F7F8FA] flex items-center justify-center text-[#667085] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitRefund} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-[#212E61] mb-1">
                  Requested Amount (Max: {formatKoboAsNaira(wallet?.availableBalanceKobo || 0)})
                </label>
                <input
                  type="number"
                  min={100}
                  required
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1] font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block font-bold text-[#212E61] mb-1">Bank Name</label>
                <input
                  type="text"
                  required
                  value={refundBank}
                  onChange={(e) => setRefundBank(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-[#212E61] mb-1">Account Number</label>
                  <input
                    type="text"
                    required
                    value={refundAcctNum}
                    onChange={(e) => setRefundAcctNum(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#212E61] mb-1">Account Name</label>
                  <input
                    type="text"
                    required
                    value={refundAcctName}
                    onChange={(e) => setRefundAcctName(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1]"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-[#212E61] mb-1">Reason for Refund</label>
                <textarea
                  rows={2}
                  required
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-[#CBD5E1]"
                />
              </div>
              <div className="flex gap-2.5 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowRefundModal(false)}
                  className="h-10 px-4 rounded-xl font-bold"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={refundBusy}
                  className="flex-1 h-10 rounded-xl font-bold"
                >
                  {refundBusy ? "Submitting..." : "Submit Refund Request"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Official Transaction Receipt Modal */}
      {selectedReceipt && (
        <div className="fixed inset-0 z-[130] bg-[#212E61]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E6EAF0] max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E6EAF0] pb-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                  VACS Verified Ledger Receipt
                </p>
                <h3 className="text-lg font-bold text-[#212E61]">
                  {selectedReceipt.transactionType === "PAUSED_DAY"
                    ? "PAUSED — ₦0.00"
                    : WALLET_TRANSACTION_LABELS[selectedReceipt.transactionType]}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReceipt(null)}
                className="w-8 h-8 rounded-lg bg-[#F7F8FA] flex items-center justify-center text-[#667085] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2 text-xs tabular-nums">
              <div className="flex justify-between gap-2">
                <span className="text-[#667085]">Transaction ID</span>
                <span className="font-mono font-bold text-[#212E61]">{selectedReceipt.transactionId}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#667085]">Wallet Type</span>
                <span className="font-bold text-[#212E61]">Care Wallet (NGN)</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#667085]">Amount</span>
                <span className="font-extrabold text-[#212E61]">
                  {formatKoboAsNaira(selectedReceipt.amountKobo)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#667085]">Balance Before</span>
                <span>{formatKoboAsNaira(selectedReceipt.balanceBeforeKobo)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#667085]">Balance After</span>
                <span className="font-bold text-[#212E61]">{formatKoboAsNaira(selectedReceipt.balanceAfterKobo)}</span>
              </div>
              {selectedReceipt.shiftId && (
                <div className="flex justify-between gap-2">
                  <span className="text-[#667085]">Shift / Caregiver</span>
                  <span className="font-semibold text-[#212E61]">
                    {selectedReceipt.shiftId} · {selectedReceipt.caregiverRef || "Verified Staff"}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-[#667085]">Live Camera Proof</span>
                <span className="font-bold text-[#065F46]">
                  {selectedReceipt.proofStatus === "CAMERA_AND_SUPERVISOR_VERIFIED" || selectedReceipt.metadata?.proofHash ? "Yes (LIVE_CAMERA)" : "N/A"}
                </span>
              </div>
              <div className="pt-2 border-t border-[#E6EAF0] text-[#475569]">
                {selectedReceipt.description}
              </div>
            </div>

            <div className="flex gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => window.print()}
                className="h-10 px-4 rounded-xl text-xs font-bold gap-1.5"
              >
                <Printer size={14} /> Print
              </Button>
              <Button
                type="button"
                onClick={() => setSelectedReceipt(null)}
                className="flex-1 h-10 rounded-xl text-xs font-bold"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
