import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  CreditCard,
  FileText,
  GraduationCap,
  Plus,
  Printer,
  RefreshCw,
  ShieldCheck,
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
  type WalletRecord,
  type WalletTransactionRecord,
  type WalletTransactionType,
} from "../../lib/serviceCredits";
import { FULL_PROGRAM_TUITION_NGN, EXAM_RETAKE_PENALTY_NGN } from "../../lib/academyTieredCurriculum";

interface AcademyWalletPanelProps {
  user: any;
  tiers: Array<{
    tierId: string;
    tierNumber: number;
    title: string;
    publicTuitionNgn: number;
    tuitionRequiredNgn: number;
    tuitionPaid: boolean;
    prerequisiteMet: boolean;
  }>;
  pendingPenaltyNgn: number;
  selectedPace?: string;
  onUnlocked?: () => Promise<void> | void;
}

export default function AcademyWalletPanel({
  user,
  tiers,
  pendingPenaltyNgn,
  selectedPace,
  onUnlocked,
}: AcademyWalletPanelProps) {
  const [loading, setLoading] = useState(true);
  const [wallet, setWallet] = useState<WalletRecord | null>(null);
  const [transactions, setTransactions] = useState<WalletTransactionRecord[]>([]);
  const [bankReviews, setBankReviews] = useState<BankTransferReviewRecord[]>([]);
  const [staffExempt, setStaffExempt] = useState(false);
  const [gatewayStatus, setGatewayStatus] = useState<{
    paystackConfigured: boolean;
    flutterwaveConfigured: boolean;
  }>({ paystackConfigured: false, flutterwaveConfigured: false });

  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [payingItem, setPayingItem] = useState<string | null>(null);
  const [txFilter, setTxFilter] = useState<"ALL" | WalletTransactionType>("ALL");
  const [selectedReceipt, setSelectedReceipt] = useState<WalletTransactionRecord | null>(null);

  // Funding modal
  const [showTopUpModal, setShowTopUpModal] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState("35000");
  const [topUpGateway, setTopUpGateway] = useState<"PAYSTACK" | "FLUTTERWAVE">("PAYSTACK");
  const [topUpBusy, setTopUpBusy] = useState(false);
  const [bankFallbackRef, setBankFallbackRef] = useState<string | null>(null);
  const [bankRef, setBankRef] = useState("");
  const [bankDate, setBankDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [bankAmount, setBankAmount] = useState("35000");
  const [senderBank, setSenderBank] = useState("");
  const [senderAccountName, setSenderAccountName] = useState("");
  const [receiptFileUrl, setReceiptFileUrl] = useState("");
  const [submittingBank, setSubmittingBank] = useState(false);

  const loadAcademyWallet = useCallback(async () => {
    try {
      setLoading(true);
      const headers = await getAuthenticatedHeaders();
      const res = await fetch("/api/wallets/academy", { headers });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setWallet(data.wallet || null);
        setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
        setBankReviews(Array.isArray(data.bankReviews) ? data.bankReviews : []);
        setStaffExempt(Boolean(data.internalStaffExempt));
        if (data.gatewayStatus) setGatewayStatus(data.gatewayStatus);
      }
    } catch {
      // non-blocking
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAcademyWallet();
  }, [loadAcademyWallet]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("paystack_ref") || params.get("trxref");
    if (!ref || !ref.startsWith("VACS-AWL-")) return;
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
          setBanner({ type: "ok", text: `Academy Wallet credited for payment ${ref}.` });
          await loadAcademyWallet();
        }
      } catch {}
    })();
  }, [loadAcademyWallet]);

  const showToast = (type: "ok" | "err", text: string) => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 6000);
  };

  const handlePayWithAcademyWallet = async (params: {
    itemType: "COURSE" | "TIER" | "EXAM_RETAKE" | "PRACTICAL_CARRYOVER";
    itemId: string;
    label: string;
  }) => {
    setPayingItem(params.itemId);
    try {
      const headers = await getAuthenticatedHeaders({ "Content-Type": "application/json" });
      const res = await fetch("/api/wallets/academy/pay", {
        method: "POST",
        headers,
        body: JSON.stringify({
          itemType: params.itemType,
          itemId: params.itemId,
          studyPace: selectedPace,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("err", data?.message || "Payment from Academy Wallet failed.");
        return;
      }
      showToast(
        "ok",
        data.staffExempt
          ? `${params.label} unlocked via Internal VACS Staff Training Exemption (₦0.00).`
          : `${params.label} paid from your Academy Wallet and unlocked!`
      );
      await loadAcademyWallet();
      await onUnlocked?.();
    } catch (err: any) {
      showToast("err", err?.message || "Network error completing Academy payment.");
    } finally {
      setPayingItem(null);
    }
  };

  const handleStartFunding = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(topUpAmount);
    if (!Number.isFinite(numericAmount) || numericAmount < 100) {
      showToast("err", "Enter at least ₦100.");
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
          walletType: "ACADEMY",
          amountNgn: numericAmount,
          gateway: topUpGateway,
          returnPath: "/portal/student/tuition",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("err", data?.message || "Could not start funding.");
        return;
      }
      if (data.gatewayConfigured && data.authorizationUrl) {
        window.location.assign(data.authorizationUrl);
        return;
      }
      setBankFallbackRef(data.reference || `VACS-AWL-${Date.now()}`);
      setBankRef(data.reference || "");
      setBankAmount(String(numericAmount));
      showToast("ok", data.message || "Transfer to UBA and submit your receipt below.");
    } catch (err: any) {
      showToast("err", err?.message || "Network error starting funding.");
    } finally {
      setTopUpBusy(false);
    }
  };

  const handleSubmitBankProof = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(bankAmount);
    if (!bankRef.trim() || !Number.isFinite(numericAmount) || numericAmount < 100) {
      showToast("err", "Enter transfer reference and exact Naira amount.");
      return;
    }
    setSubmittingBank(true);
    try {
      const headers = await getAuthenticatedHeaders({ "Content-Type": "application/json" });
      const res = await fetch("/api/wallets/bank-transfer", {
        method: "POST",
        headers,
        body: JSON.stringify({
          walletType: "ACADEMY",
          reference: bankRef.trim(),
          paymentDate: bankDate,
          amountNgn: numericAmount,
          senderBank: senderBank.trim() || "UBA / Nigerian Bank",
          senderAccountName: senderAccountName.trim() || user?.fullName || "Academy Student",
          payerName: user?.fullName || auth.currentUser?.displayName || "Academy Student",
          payerEmail: user?.email || auth.currentUser?.email || "",
          evidenceDataUrl: receiptFileUrl,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("err", data?.message || "Could not submit bank transfer.");
        return;
      }
      setShowTopUpModal(false);
      setBankFallbackRef(null);
      showToast("ok", "Transfer proof submitted. Academy credits release after Super Admin confirmation.");
      await loadAcademyWallet();
    } catch (err: any) {
      showToast("err", err?.message || "Network error submitting bank transfer.");
    } finally {
      setSubmittingBank(false);
    }
  };

  const filteredTx = useMemo(() => {
    if (txFilter === "ALL") return transactions;
    return transactions.filter((t) => t.transactionType === txFilter);
  }, [transactions, txFilter]);

  const unpaidPayableTiers = tiers.filter((t) => !t.tuitionPaid && t.prerequisiteMet);

  return (
    <div className="space-y-5 font-sans">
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

      {/* Wallet Hero + Isolation Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 bg-[#212E61] text-white rounded-2xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#CEA663]">
                Academy Tuition Wallet
              </span>
              <span className="text-[11px] font-bold bg-white/15 px-2.5 py-0.5 rounded-md text-[#A3C7CF]">
                NGN Only
              </span>
            </div>
            <p className="text-3xl font-extrabold tracking-tight tabular-nums">
              {loading && !wallet ? "..." : formatKoboAsNaira(wallet?.availableBalanceKobo || 0)}
            </p>
            <p className="text-xs text-[#A3C7CF] leading-relaxed">
              Pre-fund tuition, exam retakes, and practical carryovers. Strict separation from Home Care billing.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="gold"
              onClick={() => {
                setBankFallbackRef(null);
                setShowTopUpModal(true);
              }}
              className="h-10 px-4 rounded-xl text-xs font-bold gap-1.5"
            >
              <Plus size={14} /> Add Academy Funds
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={loadAcademyWallet}
              className="h-10 px-3 rounded-xl text-xs font-bold text-white border-white/25 hover:bg-white/10"
              aria-label="Refresh Academy Wallet"
            >
              <RefreshCw size={14} />
            </Button>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#212E61] flex items-center gap-2">
                <GraduationCap size={18} className="text-[#86602B]" />
                Quick Checkout Using Academy Wallet
              </h3>
              <p className="text-xs text-[#667085] mt-0.5">
                Instant unlock using your Academy Wallet balance (or ₦0 staff waiver where eligible).
              </p>
            </div>
          </div>

          {staffExempt && (
            <div className="p-3 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-xs font-semibold text-[#065F46] flex items-center gap-2">
              <CheckCircle2 size={16} className="shrink-0" />
              <span>Internal VACS Staff Waiver Active: Your training fees are ₦0.00 under staff rules.</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {unpaidPayableTiers.map((t) => (
              <div
                key={t.tierId}
                className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="font-bold text-[#212E61] truncate">Level {t.tierNumber} · {t.title}</p>
                  <p className="text-[#667085] tabular-nums">
                    ₦{(t.tuitionRequiredNgn || t.publicTuitionNgn).toLocaleString()}
                  </p>
                </div>
                <Button
                  type="button"
                  disabled={payingItem === t.tierId}
                  onClick={() =>
                    handlePayWithAcademyWallet({
                      itemType: "TIER",
                      itemId: t.tierId,
                      label: `Level ${t.tierNumber}`,
                    })
                  }
                  className="h-9 px-3 rounded-lg text-xs font-bold shrink-0"
                >
                  {payingItem === t.tierId ? "Paying..." : "Pay Wallet"}
                </Button>
              </div>
            ))}

            {pendingPenaltyNgn > 0 && (
              <div className="p-3 rounded-xl bg-[#FEF3C7]/60 border border-[#FDE68A] flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-[#92400E]">Exam Retake Clearance</p>
                  <p className="text-[#92400E] tabular-nums">₦{EXAM_RETAKE_PENALTY_NGN.toLocaleString()}</p>
                </div>
                <Button
                  type="button"
                  variant="gold"
                  disabled={payingItem === "EXAM_RETAKE"}
                  onClick={() =>
                    handlePayWithAcademyWallet({
                      itemType: "EXAM_RETAKE",
                      itemId: "EXAM_RETAKE",
                      label: "Exam Retake Fee",
                    })
                  }
                  className="h-9 px-3 rounded-lg text-xs font-bold shrink-0"
                >
                  Pay Wallet
                </Button>
              </div>
            )}

            <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-bold text-[#212E61] truncate">Practical Carryover Session</p>
                <p className="text-[#667085] tabular-nums">₦10,000</p>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={payingItem === "CARRYOVER-PRACTICAL-STANDARD"}
                onClick={() =>
                  handlePayWithAcademyWallet({
                    itemType: "PRACTICAL_CARRYOVER",
                    itemId: "CARRYOVER-PRACTICAL-STANDARD",
                    label: "Practical Carryover Fee",
                  })
                }
                className="h-9 px-3 rounded-lg text-xs font-bold shrink-0"
              >
                {payingItem === "CARRYOVER-PRACTICAL-STANDARD" ? "Paying..." : "Pay Carryover"}
              </Button>
            </div>

            <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-bold text-[#212E61] truncate">Full 4-Level Bundle</p>
                <p className="text-[#667085] tabular-nums">₦{FULL_PROGRAM_TUITION_NGN.toLocaleString()}</p>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={payingItem === "FULL_PROGRAM"}
                onClick={() =>
                  handlePayWithAcademyWallet({
                    itemType: "TIER",
                    itemId: "FULL_PROGRAM",
                    label: "Full 4-Level Tuition",
                  })
                }
                className="h-9 px-3 rounded-lg text-xs font-bold shrink-0"
              >
                Pay Full Bundle
              </Button>
            </div>
          </div>

          <div className="text-[11px] text-[#475569] flex items-center gap-2 pt-1 border-t border-[#E6EAF0]">
            <ShieldCheck size={14} className="text-[#212E61] shrink-0" />
            <span>Academy credits cannot pay for home-care services and cannot be transferred to other students.</span>
          </div>
        </div>
      </div>

      {/* Pending Bank Reviews */}
      {bankReviews.length > 0 && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-2.5">
          <h3 className="text-sm font-bold text-[#212E61] flex items-center gap-2">
            <Building2 size={15} className="text-[#86602B]" />
            Pending &amp; Past Academy Transfer Proofs
          </h3>
          <div className="divide-y divide-[#E6EAF0] text-xs">
            {bankReviews.slice(0, 5).map((rev) => (
              <div key={rev.reviewId} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-bold text-[#212E61]">{rev.reference}</span>
                  <span className="text-[#667085] ml-2">{rev.paymentDate}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold tabular-nums">{formatKoboAsNaira(rev.amountKobo)}</span>
                  <span className="px-2 py-0.5 rounded border text-[10px] font-bold bg-[#F7F8FA]">
                    {rev.status.replace("_", " ")}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Academy Ledger */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-[#E6EAF0] flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm sm:text-base font-bold text-[#212E61]">
            Academy Wallet Ledger ({transactions.length})
          </h3>
          <select
            value={txFilter}
            onChange={(e) => setTxFilter(e.target.value as any)}
            className="h-9 px-3 rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#212E61] bg-white"
          >
            <option value="ALL">All Academy Entries</option>
            <option value="TOP_UP">Top-Ups</option>
            <option value="TUITION_PAYMENT">Tuition Payments</option>
            <option value="PRACTICAL_CARRYOVER">Practical Carryovers</option>
            <option value="EXAM_FEE">Exam Fees</option>
            <option value="REFUND">Refunds</option>
          </select>
        </div>

        {filteredTx.length === 0 ? (
          <div className="p-8 text-center text-xs sm:text-sm text-[#667085]">
            No Academy Wallet transactions yet.
          </div>
        ) : (
          <div className="divide-y divide-[#E6EAF0]">
            {filteredTx.map((tx) => (
              <div
                key={tx.transactionId}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={cn(
                      "w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border",
                      tx.direction === "CREDIT"
                        ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                        : "bg-[#F7F8FA] text-[#212E61] border-[#E6EAF0]"
                    )}
                  >
                    {tx.direction === "CREDIT" ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-[#212E61]">
                      {WALLET_TRANSACTION_LABELS[tx.transactionType] || tx.transactionType}
                    </p>
                    <p className="text-xs text-[#475569] truncate">{tx.description}</p>
                    <p className="text-[11px] text-[#667085] tabular-nums">
                      {new Date(tx.createdAt).toLocaleString("en-NG", { timeZone: "Africa/Lagos" })}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <div className="sm:text-right tabular-nums">
                    <p className={cn("text-sm font-extrabold", tx.direction === "CREDIT" ? "text-[#065F46]" : "text-[#212E61]")}>
                      {tx.direction === "CREDIT" ? "+" : "-"}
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
                    className="h-8 px-2.5 rounded-lg text-xs font-semibold gap-1"
                  >
                    <FileText size={12} /> Receipt
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Funding Modal */}
      {showTopUpModal && (
        <div className="fixed inset-0 z-[120] bg-[#212E61]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-[#E6EAF0] max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#212E61]">Add Funds to Academy Wallet</h3>
              <button
                type="button"
                onClick={() => setShowTopUpModal(false)}
                className="w-8 h-8 rounded-lg bg-[#F7F8FA] flex items-center justify-center text-[#667085] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {!bankFallbackRef ? (
              <form onSubmit={handleStartFunding} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-[#212E61] mb-1">Amount (NGN)</label>
                  <input
                    type="number"
                    min={100}
                    value={topUpAmount}
                    onChange={(e) => setTopUpAmount(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#CBD5E1] text-lg font-bold tabular-nums"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(["PAYSTACK", "FLUTTERWAVE"] as const).map((gw) => (
                    <button
                      key={gw}
                      type="button"
                      onClick={() => setTopUpGateway(gw)}
                      className={cn(
                        "p-3 rounded-xl border text-left text-xs cursor-pointer",
                        topUpGateway === gw ? "border-[#212E61] bg-[#EEF6F6]" : "border-[#E6EAF0]"
                      )}
                    >
                      <p className="font-bold text-[#212E61] flex items-center gap-1.5">
                        <CreditCard size={13} /> {gw}
                      </p>
                      <p className="text-[11px] text-[#667085]">
                        {(gw === "PAYSTACK" ? gatewayStatus.paystackConfigured : gatewayStatus.flutterwaveConfigured)
                          ? "Online checkout ready"
                          : "Manual UBA fallback"}
                      </p>
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Button type="submit" disabled={topUpBusy} className="flex-1 h-10 rounded-xl text-xs font-bold">
                    {topUpBusy ? "Connecting..." : `Continue (${topUpGateway})`}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      const ref = `VACS-AWL-BANK-${Date.now().toString().slice(-6)}`;
                      setBankFallbackRef(ref);
                      setBankRef(ref);
                      setBankAmount(topUpAmount);
                    }}
                    className="h-10 px-3 rounded-xl text-xs font-bold"
                  >
                    UBA Transfer
                  </Button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleSubmitBankProof} className="space-y-3 text-xs">
                <div className="p-3.5 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] text-[#212E61] space-y-1">
                  <p className="font-bold">UBA: 1032081414 · VISITING ANGELS CAREGIVER SOLUTIONS</p>
                  <p>Ref: <strong className="font-mono">{bankFallbackRef}</strong></p>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    min={100}
                    required
                    placeholder="Amount Paid (NGN)"
                    value={bankAmount}
                    onChange={(e) => setBankAmount(e.target.value)}
                    className="h-10 px-3 rounded-xl border border-[#CBD5E1] font-bold"
                  />
                  <input
                    type="date"
                    required
                    value={bankDate}
                    onChange={(e) => setBankDate(e.target.value)}
                    className="h-10 px-3 rounded-xl border border-[#CBD5E1]"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Sender Bank"
                    value={senderBank}
                    onChange={(e) => setSenderBank(e.target.value)}
                    className="h-10 px-3 rounded-xl border border-[#CBD5E1]"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Sender Account Name"
                    value={senderAccountName}
                    onChange={(e) => setSenderAccountName(e.target.value)}
                    className="h-10 px-3 rounded-xl border border-[#CBD5E1]"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Transfer Reference"
                    value={bankRef}
                    onChange={(e) => setBankRef(e.target.value)}
                    className="col-span-2 h-10 px-3 rounded-xl border border-[#CBD5E1] font-mono"
                  />
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f || f.size > 2 * 1024 * 1024) return;
                      const r = new FileReader();
                      r.onload = () => typeof r.result === "string" && setReceiptFileUrl(r.result);
                      r.readAsDataURL(f);
                    }}
                    className="col-span-2"
                  />
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => setBankFallbackRef(null)} className="h-10 px-4 rounded-xl font-bold">
                    Back
                  </Button>
                  <Button type="submit" variant="gold" disabled={submittingBank} className="flex-1 h-10 rounded-xl font-bold">
                    {submittingBank ? "Submitting..." : "Submit Proof"}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Receipt Modal */}
      {selectedReceipt && (
        <div className="fixed inset-0 z-[130] bg-[#212E61]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E6EAF0] max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E6EAF0] pb-3">
              <h3 className="text-base font-bold text-[#212E61]">
                {WALLET_TRANSACTION_LABELS[selectedReceipt.transactionType]}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedReceipt(null)}
                className="w-8 h-8 rounded-lg bg-[#F7F8FA] flex items-center justify-center text-[#667085] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#667085]">Receipt ID</span>
                <span className="font-mono font-bold text-[#212E61]">{selectedReceipt.transactionId}</span>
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
              <Button type="button" variant="outline" onClick={() => window.print()} className="h-10 px-4 rounded-xl text-xs font-bold gap-1.5">
                <Printer size={14} /> Print
              </Button>
              <Button type="button" onClick={() => setSelectedReceipt(null)} className="flex-1 h-10 rounded-xl text-xs font-bold">
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
