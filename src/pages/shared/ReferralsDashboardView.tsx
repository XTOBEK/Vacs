import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Gift,
  Loader2,
  MessageCircle,
  Pencil,
  RefreshCw,
  ShieldAlert,
  Share2,
  Wallet,
  X,
} from "lucide-react";
import { auth } from "../../lib/firebase";
import { Button } from "../../components/ui/Button";
import { getAuthenticatedHeaders } from "../../lib/rbac";
import { cn } from "../../lib/utils";
import {
  buildReferralUrls,
  CLIENT_REFERRAL_INVOICE_CREDITS_NGN,
  HOME_CARE_COMMISSION_RATES,
  isGenericPlaceholderIdentifier,
  MIN_REFERRAL_PAYOUT_NGN,
  normalizeUsername,
  validateUsernameFormat,
} from "../../lib/referralEngine";
import {
  checkUsernameAvailabilityDual,
  updateMemberUsernameClientAtomic,
} from "../../lib/identityClient";
import CampaignArtifactsPanel from "../../components/referrals/CampaignArtifactsPanel";

const NIGERIAN_BANKS = [
  "United Bank for Africa (UBA)",
  "Access Bank",
  "First Bank of Nigeria",
  "Guaranty Trust Bank (GTBank)",
  "Zenith Bank",
  "Fidelity Bank",
  "Union Bank",
  "Stanbic IBTC Bank",
  "Sterling Bank",
  "Wema Bank / ALAT",
  "Moniepoint MFB",
  "OPay",
  "Kuda Bank",
  "PalmPay",
];

function formatNaira(amount: number): string {
  return `₦${Math.round(Number(amount || 0)).toLocaleString("en-NG")}`;
}

function formatStatusLabel(status: string): string {
  const s = String(status || "").toUpperCase();
  if (s === "PENDING_PAYMENT") return "Pending Payment";
  if (s === "ACTIVE") return "Active Earning";
  if (s === "COMPLETED") return "Completed";
  if (s === "VOIDED") return "Voided";
  if (s === "REQUESTED") return "Requested";
  if (s === "APPROVED") return "Approved";
  if (s === "PAID") return "Paid";
  if (s === "REJECTED") return "Rejected";
  return s || "Pending";
}

function getStatusClasses(status: string): string {
  const s = String(status || "").toUpperCase();
  if (s === "ACTIVE" || s === "COMPLETED" || s === "PAID" || s === "APPROVED") {
    return "text-[#065F46]";
  }
  if (s === "VOIDED" || s === "REJECTED") {
    return "text-[#991B1B]";
  }
  return "text-[#92400E]";
}

interface ReferralDashboardResponse {
  profile: {
    uid: string;
    role: string;
    userType: string;
    fullName: string;
    username: string;
    usernameKey: string;
    usernameSetupRequired: boolean;
    referralCode: string;
    referredByUid?: string | null;
    referredByCode?: string | null;
    referrerInfo?: {
      uid: string;
      username: string | null;
      referralCode: string | null;
    } | null;
    referralHandle: string;
    previousHandles: string[];
    handleCustomized: boolean;
    totalClicks: number;
    walletBalanceNgn: number;
    invoiceCreditBalanceNgn: number;
    preferredRewardMode: "CASH" | "INVOICE_CREDIT";
    bankName?: string;
    bankAccountNumber?: string;
    bankAccountName?: string;
  };
  stats: {
    totalClicks: number;
    pendingCount: number;
    activeCount: number;
    completedCount: number;
    totalEarnedNgn: number;
    availableBalanceNgn: number;
    invoiceCreditBalanceNgn: number;
  };
  referrals: Array<{
    id: string;
    refereeUid?: string;
    refereeUsername?: string | null;
    refereeNameMasked: string;
    handleUsed: string;
    programType: "ACADEMY" | "HOME_CARE";
    serviceTier: string | null;
    rewardMode: "CASH" | "INVOICE_CREDIT";
    cyclesPaid: number;
    maxCycles: number;
    totalEarnedNgn: number;
    discountAppliedNgn: number;
    status: string;
    createdAtIso: string;
  }>;
  payouts: Array<{
    id: string;
    amountNgn: number;
    bankName: string;
    accountNumber: string;
    accountName: string;
    status: string;
    bankReference?: string;
    adminNote?: string;
    requestedAtIso: string;
    processedAtIso?: string;
  }>;
}

export function ReferAndEarnWidget({
  user,
  referralsPath,
}: {
  user: any;
  referralsPath: string;
}) {
  const uid = String(user?.uid || user?.id || auth.currentUser?.uid || "");
  const [data, setData] = useState<ReferralDashboardResponse | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!uid) return;
    let active = true;
    (async () => {
      try {
        const authHeaders = await getAuthenticatedHeaders();
        await fetch("/api/referrals/ensure-profile", {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify({
            uid,
            email: user?.email,
            role: user?.role || "CAREGIVER",
            userType: user?.userType || "PUBLIC",
            fullName: user?.fullName || user?.full_name || "VACS Member",
            username: user?.username,
            referralCode: user?.referralCode,
            referredByCode: user?.referredByCode,
            phone: user?.phone || user?.phoneNumber || "",
            address: user?.address || "",
          }),
        }).catch(() => {});
        const res = await fetch(`/api/referrals/dashboard/${encodeURIComponent(uid)}`, {
          headers: authHeaders,
          cache: "no-store",
        });
        const json = await res.json().catch(() => null);
        if (active && res.ok && json?.profile) {
          setData(json);
        }
      } catch {
        // non-blocking widget
      }
    })();
    return () => {
      active = false;
    };
  }, [
    uid,
    user?.email,
    user?.fullName,
    user?.full_name,
    user?.role,
    user?.userType,
    user?.username,
    user?.referralCode,
  ]);

  const rawUsername = data?.profile?.username || user?.username || "";
  const activeUsername = isGenericPlaceholderIdentifier(rawUsername) ? "" : rawUsername;
  const referralCode = data?.profile?.referralCode || user?.referralCode || "";
  const shareToken = referralCode || activeUsername;
  const urls = useMemo(() => (shareToken ? buildReferralUrls(shareToken) : null), [shareToken]);
  const balance = data?.stats?.availableBalanceNgn ?? 0;
  const activeRefs = (data?.stats?.activeCount ?? 0) + (data?.stats?.completedCount ?? 0);

  const handleCopy = async () => {
    if (!urls) return;
    try {
      await navigator.clipboard.writeText(urls.signupUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <section className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
      <div className="space-y-2 min-w-0">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#86602B]">
          <Gift size={15} />
          <span>Refer &amp; Earn</span>
          {referralCode && (
            <>
              <span aria-hidden="true">&middot;</span>
              <span className="font-mono text-[#212E61]">{referralCode}</span>
            </>
          )}
          {activeUsername && (
            <>
              <span aria-hidden="true">&middot;</span>
              <span className="font-mono text-[#212E61]">@{activeUsername}</span>
            </>
          )}
        </div>
        <h3 className="text-lg font-bold text-[#212E61]">
          Invite Families or Students &amp; Earn Cash or Credits
        </h3>
        <p className="text-xs sm:text-sm text-[#475569] leading-relaxed max-w-2xl">
          Friends get 5% off their Month 1 care bill or first Academy course. You earn 10% on paid Academy tuition or 5%–10% across 3 care cycles.
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-[#212E61] tabular-nums pt-0.5">
          <span>Available Balance: {formatNaira(balance)}</span>
          <span className="text-[#CBD5E1]" aria-hidden="true">&middot;</span>
          <span>Active Referrals: {activeRefs}</span>
          <span className="text-[#CBD5E1]" aria-hidden="true">&middot;</span>
          <span>Clicks: {data?.stats?.totalClicks ?? 0}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
        {urls ? (
          <Button
            type="button"
            variant="outline"
            onClick={handleCopy}
            className="h-11 px-4 rounded-xl text-xs font-bold gap-1.5 whitespace-nowrap shrink-0"
          >
            {copied ? <Check size={14} className="text-[#065F46]" /> : <Copy size={14} />}
            <span>{copied ? "Link Copied" : "Copy Invite Link"}</span>
          </Button>
        ) : (
          <Link to="/signup?setup=username">
            <Button
              type="button"
              variant="outline"
              className="h-11 px-4 rounded-xl text-xs font-bold gap-1.5 whitespace-nowrap shrink-0"
            >
              <span>Set Username First</span>
            </Button>
          </Link>
        )}

        <Link to={referralsPath}>
          <Button
            type="button"
            variant="gold"
            className="h-11 px-5 rounded-xl text-xs font-bold gap-1.5 whitespace-nowrap shrink-0"
          >
            <span>Open Refer &amp; Earn</span>
            <ArrowRight size={14} />
          </Button>
        </Link>
      </div>
    </section>
  );
}

export default function ReferralsDashboardPanel({ user }: { user: any }) {
  const uid = String(user?.uid || user?.id || auth.currentUser?.uid || "");
  const isClient = String(user?.role || "").toUpperCase() === "CLIENT";

  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState<ReferralDashboardResponse | null>(null);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Custom Handle Editor State
  const [editingHandle, setEditingHandle] = useState(false);
  const [handleInput, setHandleInput] = useState("");
  const [handleCheck, setHandleCheck] = useState<{
    checking: boolean;
    available: boolean;
    isCurrent?: boolean;
    message: string;
  } | null>(null);
  const [savingHandle, setSavingHandle] = useState(false);

  // Copy states
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Reward mode state (Clients)
  const [savingMode, setSavingMode] = useState(false);

  // Payout Modal state
  const [payoutOpen, setPayoutOpen] = useState(false);
  const [payoutAmount, setPayoutAmount] = useState("");
  const [bankName, setBankName] = useState(NIGERIAN_BANKS[0]);
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState(user?.fullName || user?.full_name || "");
  const [submittingPayout, setSubmittingPayout] = useState(false);

  const loadDashboard = useCallback(async () => {
    if (!uid) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const authHeaders = await getAuthenticatedHeaders();
      const ensureRes = await fetch("/api/referrals/ensure-profile", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          uid,
          email: user?.email || "",
          role: user?.role || "CAREGIVER",
          userType: user?.userType || "PUBLIC",
          fullName: user?.fullName || user?.full_name || "VACS Member",
          username: user?.username,
          referralCode: user?.referralCode,
          referredByCode: user?.referredByCode,
          phone: user?.phone || user?.phoneNumber || "",
          address: user?.address || "",
          bankInfo: user?.bankName || user?.accountNumber
            ? {
                bankName: user?.bankName,
                accountNumber: user?.accountNumber,
                accountName: user?.accountName,
              }
            : undefined,
        }),
      });
      if (!ensureRes.ok) {
        const ensureErr = await ensureRes.json().catch(() => null);
        console.warn("ensure-profile warning:", ensureErr?.error || ensureRes.status);
      }

      const res = await fetch(`/api/referrals/dashboard/${encodeURIComponent(uid)}`, {
        headers: authHeaders,
        cache: "no-store",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.profile) {
        setDashboard(null);
        setBanner({
          type: "error",
          text:
            json?.error ||
            (res.status === 401
              ? "Please sign in again to load your referral code and links."
              : "Could not load your referral profile right now. Tap Refresh to try again."),
        });
        return;
      }
      setBanner((prev) => (prev?.type === "error" ? null : prev));
      setDashboard(json);
      const loadedUsername = isGenericPlaceholderIdentifier(
        json.profile.username || json.profile.referralHandle
      )
        ? ""
        : json.profile.username || json.profile.referralHandle || "";
      setHandleInput(loadedUsername);
      if (json.profile.usernameSetupRequired) {
        setEditingHandle(true);
      }
      if (json.profile.bankName) setBankName(json.profile.bankName);
      if (json.profile.bankAccountNumber) setAccountNumber(json.profile.bankAccountNumber);
      if (json.profile.bankAccountName) setAccountName(json.profile.bankAccountName);
    } catch {
      setBanner({
        type: "error",
        text: "Could not load your referral summary right now. Please refresh.",
      });
    } finally {
      setLoading(false);
    }
  }, [
    uid,
    user?.address,
    user?.accountName,
    user?.accountNumber,
    user?.bankName,
    user?.email,
    user?.fullName,
    user?.full_name,
    user?.phone,
    user?.phoneNumber,
    user?.role,
    user?.userType,
    user?.username,
    user?.referralCode,
    user?.referredByUid,
    user?.referredByCode,
  ]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const currentCleanUsername = useMemo(() => {
    const raw = dashboard?.profile?.username || dashboard?.profile?.referralHandle || "";
    return isGenericPlaceholderIdentifier(raw) ? "" : raw;
  }, [dashboard?.profile?.username, dashboard?.profile?.referralHandle]);

  const verifyHandleAvailability = useCallback(
    async (rawCandidate: string, externalSignal?: AbortSignal): Promise<boolean> => {
      const candidate = normalizeUsername(rawCandidate);
      if (!candidate) {
        setHandleCheck(null);
        return false;
      }
      const formatCheck = validateUsernameFormat(candidate);
      if (!formatCheck.valid) {
        setHandleCheck({
          checking: false,
          available: false,
          message: formatCheck.error || "Invalid username format.",
        });
        return false;
      }
      if (
        candidate === currentCleanUsername &&
        !dashboard?.profile?.usernameSetupRequired
      ) {
        setHandleCheck({
          checking: false,
          available: true,
          isCurrent: true,
          message: "This is already your active username.",
        });
        return true;
      }

      setHandleCheck({ checking: true, available: false, message: "Checking availability..." });
      try {
        const result = await checkUsernameAvailabilityDual(candidate, uid);
        if (externalSignal?.aborted) return false;
        setHandleCheck({
          checking: false,
          available: result.available,
          isCurrent: result.isCurrent,
          message: result.message,
        });
        return result.available;
      } catch {
        if (externalSignal?.aborted) return false;
        setHandleCheck({
          checking: false,
          available: false,
          message: "Could not verify username availability right now. Please retry.",
        });
        return false;
      }
    },
    [currentCleanUsername, dashboard?.profile?.usernameSetupRequired, uid]
  );

  // Real-time unique username availability checker
  useEffect(() => {
    if (!editingHandle) return;
    const candidate = normalizeUsername(handleInput);
    if (!candidate) {
      setHandleCheck(null);
      return;
    }
    const formatCheck = validateUsernameFormat(candidate);
    if (!formatCheck.valid) {
      setHandleCheck({
        checking: false,
        available: false,
        message: formatCheck.error || "Invalid username format.",
      });
      return;
    }
    if (
      candidate === currentCleanUsername &&
      !dashboard?.profile?.usernameSetupRequired
    ) {
      setHandleCheck({
        checking: false,
        available: true,
        isCurrent: true,
        message: "This is already your active username.",
      });
      return;
    }

    const controller = new AbortController();
    setHandleCheck({ checking: true, available: false, message: "Checking availability..." });
    const timer = setTimeout(() => {
      void verifyHandleAvailability(candidate, controller.signal);
    }, 300);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [
    handleInput,
    editingHandle,
    currentCleanUsername,
    dashboard?.profile?.usernameSetupRequired,
    verifyHandleAvailability,
  ]);

  const handleSaveCustomHandle = async (e: React.FormEvent) => {
    e.preventDefault();
    const fmt = validateUsernameFormat(handleInput);
    if (!fmt.valid) {
      setBanner({ type: "error", text: fmt.error || "Invalid username." });
      return;
    }
    const candidate = fmt.normalized;
    setSavingHandle(true);
    setBanner(null);
    try {
      const idToken = (await auth.currentUser?.getIdToken().catch(() => null)) || null;

      // 1. Atomic Firestore transaction reserving usernames/{key} + updating users/{uid}
      let syncedCode = dashboard?.profile?.referralCode || "";
      if (auth.currentUser?.uid) {
        try {
          const atomicResult = await updateMemberUsernameClientAtomic({
            uid,
            newUsername: candidate,
            idToken,
          });
          syncedCode = atomicResult.referralCode || syncedCode;
        } catch (fsErr: any) {
          const msg = String(fsErr?.message || "");
          if (msg.toLowerCase().includes("already taken")) {
            throw fsErr;
          }
          console.warn("Firestore username reservation warning; continuing via verified server API:", fsErr);
        }
      }

      // 2. Persist cleanly in SQLite & audit ledger while keeping permanent referralCode intact
      const authHeaders = await getAuthenticatedHeaders();
      const res = await fetch("/api/users/update-username", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          uid,
          newUsername: candidate,
          referralCode: syncedCode || undefined,
          email: user?.email || "",
          role: user?.role || "CAREGIVER",
          fullName: user?.fullName || user?.full_name || "VACS Member",
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        setBanner({
          type: "error",
          text:
            data?.error ||
            "Could not save username on the server. Please refresh and try again.",
        });
        return;
      }
      setEditingHandle(false);
      setHandleCheck(null);
      setBanner({
        type: "success",
        text:
          data.message ||
          `Username saved as @${data.username || candidate}. Your referral code (${data.referralCode || syncedCode}) and referral history remain unchanged.`,
      });
      await loadDashboard();
    } catch (err: any) {
      setBanner({
        type: "error",
        text: err?.message || "Could not update username right now.",
      });
    } finally {
      setSavingHandle(false);
    }
  };

  const handleSwitchRewardMode = async (mode: "CASH" | "INVOICE_CREDIT") => {
    if (!uid || !isClient || savingMode) return;
    setSavingMode(true);
    setBanner(null);
    try {
      const authHeaders = await getAuthenticatedHeaders();
      const res = await fetch("/api/referrals/reward-mode", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ uid, rewardMode: mode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "error", text: data?.error || "Could not update reward choice." });
        return;
      }
      setBanner({
        type: "success",
        text:
          mode === "INVOICE_CREDIT"
            ? "New client referrals will now give you instant VACS Invoice Credits."
            : "New client referrals will now pay cash rewards to your Naira wallet.",
      });
      await loadDashboard();
    } catch {
      setBanner({ type: "error", text: "Could not update reward choice right now." });
    } finally {
      setSavingMode(false);
    }
  };

  const handleCopyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2200);
    } catch {
      // ignore
    }
  };

  const handleOpenWhatsApp = (program: "GENERAL" | "HOME_CARE" | "ACADEMY") => {
    const shareToken = dashboard?.profile?.referralCode || currentCleanUsername;
    if (!shareToken) return;
    const urls = buildReferralUrls(shareToken);
    const link =
      program === "HOME_CARE"
        ? urls.canonicalHomeCareUrl
        : program === "ACADEMY"
        ? urls.canonicalAcademyUrl
        : urls.canonicalSignupUrl;
    const text =
      program === "HOME_CARE"
        ? `Need trusted home care for a loved one in Nigeria? Use my VACS link (${shareToken}) to get 5% off your first month: ${link}`
        : program === "ACADEMY"
        ? `Interested in caregiver certification training? Join VACS Academy using my code (${shareToken}) for 5% off your first course fee: ${link}`
        : `Sign up on VACS for home care or Academy training with 5% off your first payment using my code (${shareToken}): ${link}`;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    const anchor = document.createElement("a");
    anchor.href = waUrl;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.click();
  };

  const handleSubmitPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmt = Number(payoutAmount || 0);
    if (!Number.isFinite(numericAmt) || numericAmt < MIN_REFERRAL_PAYOUT_NGN) {
      setBanner({
        type: "error",
        text: `Minimum payout request is ${formatNaira(MIN_REFERRAL_PAYOUT_NGN)}.`,
      });
      return;
    }
    if (!/^\d{10}$/.test(accountNumber.trim())) {
      setBanner({
        type: "error",
        text: "Please enter a valid 10-digit Nigerian bank account number.",
      });
      return;
    }
    if (!accountName.trim()) {
      setBanner({ type: "error", text: "Please enter the account holder name." });
      return;
    }

    setSubmittingPayout(true);
    setBanner(null);
    try {
      const authHeaders = await getAuthenticatedHeaders();
      const res = await fetch("/api/referrals/payout-request", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          uid,
          amountNgn: numericAmt,
          bankName: bankName.trim(),
          accountNumber: accountNumber.trim(),
          accountName: accountName.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "error", text: data?.error || "Could not submit payout request." });
        return;
      }
      setPayoutOpen(false);
      setBanner({
        type: "success",
        text: "Payout request sent! HR & Finance will verify and send your bank transfer shortly.",
      });
      await loadDashboard();
    } catch {
      setBanner({ type: "error", text: "Could not submit payout request right now." });
    } finally {
      setSubmittingPayout(false);
    }
  };

  const profile = dashboard?.profile;
  const stats = dashboard?.stats;
  const activeUsername = currentCleanUsername;
  const permanentCode = profile?.referralCode || "";
  const shareToken = permanentCode || activeUsername;
  const urls = useMemo(() => (shareToken ? buildReferralUrls(shareToken) : null), [shareToken]);
  const availableBalance = Number(stats?.availableBalanceNgn || 0);
  const canRequestPayout = availableBalance >= MIN_REFERRAL_PAYOUT_NGN;

  if (loading && !dashboard) {
    return (
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-8 text-center text-sm font-medium text-[#667085]">
        Loading your referral links and rewards...
      </div>
    );
  }

  return (
    <div className="space-y-6 font-sans text-[#263044]">
      {/* Page Title & Payout CTA */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-[#86602B] uppercase tracking-wider">
            VACS Referral &amp; Affiliate Program
          </p>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight mt-0.5">
            Refer &amp; Earn Rewards
          </h2>
          <p className="text-xs sm:text-sm text-[#475569] mt-1">
            Share your personal VACS link. New families and public students receive 5% off, and you earn rewards after their payment clears.
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-1 shrink-0">
          <Button
            type="button"
            variant="gold"
            disabled={!canRequestPayout}
            onClick={() => {
              setPayoutAmount(String(availableBalance));
              setPayoutOpen(true);
            }}
            className="h-11 px-5 rounded-xl text-xs font-bold gap-2 whitespace-nowrap"
          >
            <Wallet size={15} />
            <span>Request Payout</span>
          </Button>
          {!canRequestPayout && (
            <span className="text-[11px] font-medium text-[#667085] tabular-nums">
              Available at {formatNaira(MIN_REFERRAL_PAYOUT_NGN)} minimum balance
            </span>
          )}
        </div>
      </div>

      {banner && (
        <div
          className={cn(
            "p-4 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-between gap-3",
            banner.type === "success"
              ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          <span className="flex items-center gap-2 min-w-0">
            {banner.type === "success" ? (
              <CheckCircle2 size={16} className="shrink-0" />
            ) : (
              <ShieldAlert size={16} className="shrink-0" />
            )}
            <span>{banner.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer shrink-0"
            aria-label="Close message"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* KPI Cards Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 tabular-nums">
          <p className="text-xs font-semibold text-[#667085]">Total Clicks</p>
          <p className="text-2xl font-extrabold text-[#212E61] mt-1">
            {stats?.totalClicks ?? 0}
          </p>
          <p className="text-xs text-[#667085] mt-0.5">Visits to your referral link</p>
        </div>

        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 tabular-nums">
          <p className="text-xs font-semibold text-[#667085]">Pending Referrals</p>
          <p className="text-2xl font-extrabold text-[#92400E] mt-1">
            {stats?.pendingCount ?? 0}
          </p>
          <p className="text-xs text-[#667085] mt-0.5">Waiting for confirmed payment</p>
        </div>

        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 tabular-nums">
          <p className="text-xs font-semibold text-[#667085]">Active Earning Referrals</p>
          <p className="text-2xl font-extrabold text-[#065F46] mt-1">
            {(stats?.activeCount ?? 0) + (stats?.completedCount ?? 0)}
          </p>
          <p className="text-xs text-[#667085] mt-0.5">
            Total earned: {formatNaira(stats?.totalEarnedNgn ?? 0)}
          </p>
        </div>

        <div className="bg-[#212E61] text-white rounded-2xl p-5 tabular-nums">
          <p className="text-xs font-medium text-[#A3C7CF]">Available Naira Balance</p>
          <p className="text-2xl font-extrabold text-white mt-1">
            {formatNaira(availableBalance)}
          </p>
          <p className="text-xs text-[#CEA663] mt-0.5">
            {isClient && (stats?.invoiceCreditBalanceNgn ?? 0) > 0
              ? `Plus ${formatNaira(stats?.invoiceCreditBalanceNgn || 0)} Invoice Credit`
              : `Minimum payout: ${formatNaira(MIN_REFERRAL_PAYOUT_NGN)}`}
          </p>
        </div>
      </div>

      {/* Identity + Referral Code + Share Links */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Permanent Referral Code & Editable Unique Username */}
        <div className="lg:col-span-5 bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="p-4 rounded-xl bg-[#212E61] text-white space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#CEA663]">
                Permanent Referral Code
              </p>
              <div className="flex items-center gap-1.5">
                {permanentCode && (
                  <button
                    type="button"
                    onClick={() => handleCopyText("code-only", permanentCode)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold text-white cursor-pointer"
                  >
                    {copiedKey === "code-only" ? <Check size={12} /> : <Copy size={12} />}
                    <span>{copiedKey === "code-only" ? "Copied" : "Copy Code"}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => loadDashboard()}
                  disabled={loading}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold text-white cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
                  <span>{loading ? "Loading" : "Refresh"}</span>
                </button>
              </div>
            </div>
            <p className="text-2xl font-mono font-extrabold tracking-wide">
              {permanentCode ? permanentCode : loading ? "Loading code..." : "Unavailable"}
            </p>
            {!permanentCode && !loading && (
              <p className="text-[11px] text-[#FDE68A]">
                We could not load your referral code yet. Click Refresh to try again.
              </p>
            )}
            <p className="text-[11px] text-[#A3C7CF]">
              This code is tied permanently to your account. Changing your username never changes this code or breaks referral history.
            </p>
          </div>

          <div className="flex items-start justify-between gap-3 pt-1">
            <div>
              <h3 className="text-base font-bold text-[#212E61]">Unique Member Username</h3>
              <p className="text-xs text-[#667085] mt-0.5">
                Pick a unique username. Your referral code stays intact if you change it later.
              </p>
            </div>
            {!editingHandle && (
              <button
                type="button"
                onClick={() => setEditingHandle(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] hover:bg-white text-xs font-bold text-[#212E61] cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Pencil size={13} />
                <span>{activeUsername ? "Change" : "Set Username"}</span>
              </button>
            )}
          </div>

          <div
            className={cn(
              "p-4 rounded-xl border space-y-1",
              profile?.usernameSetupRequired || !activeUsername
                ? "bg-[#FEF3C7] border-[#FDE68A]"
                : "bg-[#EEF6F6] border-[#A3C7CF]"
            )}
          >
            <p className="text-xs font-semibold text-[#475569]">Active Username</p>
            <p className="text-xl font-mono font-bold text-[#212E61]">
              {activeUsername ? `@${activeUsername}` : "Username Setup Required"}
            </p>
            {profile?.previousHandles && profile.previousHandles.length > 0 && (
              <p className="text-xs text-[#475569] pt-1">
                Previous usernames:{" "}
                <span className="font-mono">
                  {profile.previousHandles.map((h) => `@${h}`).join(", ")}
                </span>
              </p>
            )}
          </div>

          {profile?.referrerInfo && (
            <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs space-y-0.5">
              <p className="font-bold text-[#212E61]">Referred By</p>
              <p className="text-[#475569]">
                {profile.referrerInfo.username ? `@${profile.referrerInfo.username}` : "VACS Member"}
                {profile.referrerInfo.referralCode ? ` · ${profile.referrerInfo.referralCode}` : ""}
              </p>
            </div>
          )}

          {editingHandle ? (
            <form onSubmit={handleSaveCustomHandle} className="space-y-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Choose Unique Username
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={handleInput}
                    onChange={(e) => setHandleInput(e.target.value.toLowerCase())}
                    placeholder="e.g. john_care or adaeze_care"
                    maxLength={20}
                    className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] focus:border-[#212E61] text-sm font-mono font-semibold text-[#212E61] outline-none"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={Boolean(handleCheck?.checking) || !normalizeUsername(handleInput)}
                    onClick={() => void verifyHandleAvailability(handleInput)}
                    className="h-11 px-4 rounded-xl text-xs font-bold whitespace-nowrap shrink-0"
                  >
                    {handleCheck?.checking ? "Checking..." : "Check Availability"}
                  </Button>
                </div>
                <p className="text-[11px] text-[#667085] mt-1">
                  3–20 lowercase letters, numbers, or underscores (e.g. john_care). Your permanent referral code stays valid.
                </p>
              </div>

              {handleCheck && (
                <div
                  className={cn(
                    "px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2",
                    handleCheck.checking
                      ? "bg-[#F7F8FA] border-[#E6EAF0] text-[#475569]"
                      : handleCheck.available
                      ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                      : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
                  )}
                >
                  {handleCheck.checking ? (
                    <Loader2 size={14} className="animate-spin shrink-0" />
                  ) : handleCheck.available ? (
                    <CheckCircle2 size={14} className="shrink-0" />
                  ) : (
                    <ShieldAlert size={14} className="shrink-0" />
                  )}
                  <span className="min-w-0 break-words">{handleCheck.message}</span>
                </div>
              )}

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditingHandle(false);
                    setHandleInput(activeUsername);
                    setHandleCheck(null);
                  }}
                  className="flex-1 h-10 rounded-xl text-xs font-bold"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={
                    savingHandle ||
                    Boolean(handleCheck?.checking) ||
                    !handleCheck?.available ||
                    Boolean(handleCheck?.isCurrent)
                  }
                  className="flex-1 h-10 rounded-xl text-xs font-bold"
                >
                  {savingHandle ? "Saving..." : "Save Username"}
                </Button>
              </div>
            </form>
          ) : (
            <p className="text-xs text-[#667085] leading-relaxed">
              You can update your username anytime without affecting your permanent referral code ({permanentCode || "assigned"}) or referral history.
            </p>
          )}

          {/* Client-only Cash vs Invoice Credit Mode Selector */}
          {isClient && (
            <div className="pt-4 border-t border-[#E6EAF0] space-y-2.5">
              <p className="text-xs font-bold text-[#212E61]">
                Client Reward Choice for New Care Referrals
              </p>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl">
                <button
                  type="button"
                  disabled={savingMode}
                  onClick={() => handleSwitchRewardMode("CASH")}
                  className={cn(
                    "h-10 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap",
                    profile?.preferredRewardMode !== "INVOICE_CREDIT"
                      ? "bg-[#212E61] text-white"
                      : "text-[#667085] hover:text-[#212E61]"
                  )}
                >
                  Cash Payout (3 Mos)
                </button>
                <button
                  type="button"
                  disabled={savingMode}
                  onClick={() => handleSwitchRewardMode("INVOICE_CREDIT")}
                  className={cn(
                    "h-10 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap",
                    profile?.preferredRewardMode === "INVOICE_CREDIT"
                      ? "bg-[#212E61] text-white"
                      : "text-[#667085] hover:text-[#212E61]"
                  )}
                >
                  Instant Bill Credit
                </button>
              </div>
              <p className="text-[11px] text-[#667085] leading-relaxed tabular-nums">
                {profile?.preferredRewardMode === "INVOICE_CREDIT"
                  ? `Instant credit off your next bill: T1 ${formatNaira(CLIENT_REFERRAL_INVOICE_CREDITS_NGN.TIER_1)}, T2 ${formatNaira(CLIENT_REFERRAL_INVOICE_CREDITS_NGN.TIER_2)}, T3 ${formatNaira(CLIENT_REFERRAL_INVOICE_CREDITS_NGN.TIER_3)}, T4 ${formatNaira(CLIENT_REFERRAL_INVOICE_CREDITS_NGN.TIER_4)}, T5 ${formatNaira(CLIENT_REFERRAL_INVOICE_CREDITS_NGN.TIER_5)}.`
                  : "Cash payout earns 5% (Tier 1–2), 7% (Tier 3–4), or 10% (Tier 5) on up to 3 paid monthly invoices."}
              </p>
            </div>
          )}
        </div>

        {/* Right: Shareable Links & WhatsApp Actions */}
        <div className="lg:col-span-7 bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#212E61]">Share Your Referral Links</h3>
              <p className="text-xs text-[#667085] mt-0.5">
                All links below encode your permanent referral code (<span className="font-mono font-semibold text-[#212E61]">{shareToken || "pending"}</span>).
              </p>
            </div>
            <Share2 size={18} className="text-[#86602B] shrink-0" />
          </div>

          {urls ? (
            <div className="space-y-3">
              {[
                {
                  id: "signup",
                  label: "Member Sign-Up Invite Link",
                  displayUrl: urls.canonicalSignupUrl,
                  copyUrl: urls.signupUrl,
                  waMode: "GENERAL" as const,
                },
                {
                  id: "homecare",
                  label: "Home Care Booking Link (5% Off Month 1)",
                  displayUrl: urls.canonicalHomeCareUrl,
                  copyUrl: urls.homeCareUrl,
                  waMode: "HOME_CARE" as const,
                },
                {
                  id: "academy",
                  label: "VACS Academy Enrollment Link (5% Off Tuition)",
                  displayUrl: urls.canonicalAcademyUrl,
                  copyUrl: urls.academyUrl,
                  waMode: "ACADEMY" as const,
                },
                {
                  id: "landing",
                  label: "Short Welcome Redirect Link",
                  displayUrl: urls.canonicalLandingUrl,
                  copyUrl: urls.landingUrl,
                  waMode: "GENERAL" as const,
                },
              ].map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#212E61]">{item.label}</p>
                    <p className="text-xs font-mono text-[#475569] truncate mt-0.5">
                      {item.displayUrl}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyText(item.id, item.copyUrl)}
                      className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-white border border-[#E6EAF0] hover:border-[#212E61] text-xs font-bold text-[#212E61] cursor-pointer whitespace-nowrap"
                    >
                      {copiedKey === item.id ? (
                        <>
                          <Check size={14} className="text-[#065F46]" />
                          <span className="text-[#065F46]">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy size={14} />
                          <span>Copy</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenWhatsApp(item.waMode)}
                      className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-[#065F46] hover:bg-[#044E3A] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      <MessageCircle size={14} />
                      <span>WhatsApp</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-xs text-[#92400E] font-medium">
              Complete your unique username setup on the left to activate all referral sharing links.
            </div>
          )}

          <div className="pt-2 border-t border-[#E6EAF0] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#475569]">
            <div>
              <p className="font-bold text-[#212E61]">Home Care Rewards (3 Months Max)</p>
              <p className="mt-0.5 tabular-nums">
                Tier 1–2: {Math.round(HOME_CARE_COMMISSION_RATES.TIER_1 * 100)}% · Tier 3–4:{" "}
                {Math.round(HOME_CARE_COMMISSION_RATES.TIER_3 * 100)}% · Tier 5:{" "}
                {Math.round(HOME_CARE_COMMISSION_RATES.TIER_5 * 100)}% per paid monthly bill.
              </p>
            </div>
            <div>
              <p className="font-bold text-[#212E61]">VACS Academy Rewards</p>
              <p className="mt-0.5">
                Earn 10% one-time cash when a referred public student completes paid course tuition. Free staff enrollments do not generate rewards.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Ready-to-Share Service & School Campaign Artifacts */}
      <CampaignArtifactsPanel handle={activeUsername} referralCode={permanentCode} />

      {/* Referral History Table */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 bg-[#F7F8FA] border-b border-[#E6EAF0] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[#212E61]">Referral History</h3>
            <p className="text-xs text-[#667085]">
              Tracked by permanent member ID. Last names, emails, and phone numbers are masked for privacy.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#475569] tabular-nums">
            {dashboard?.referrals?.length || 0} Total
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left font-sans">
            <thead className="bg-[#FAFBFD] border-b border-[#E6EAF0] text-xs font-semibold text-[#667085] uppercase tracking-wider">
              <tr>
                <th className="px-5 py-3.5">Referred Person</th>
                <th className="px-5 py-3.5">Program</th>
                <th className="px-5 py-3.5">Plan / Mode</th>
                <th className="px-5 py-3.5">Paid Cycles</th>
                <th className="px-5 py-3.5 text-right">Earned</th>
                <th className="px-5 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6EAF0] text-sm">
              {!dashboard?.referrals || dashboard.referrals.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center space-y-2">
                    <p className="text-sm font-semibold text-[#212E61]">
                      No referrals recorded yet
                    </p>
                    <p className="text-xs text-[#667085]">
                      Share your referral code ({permanentCode || activeUsername || "above"}). People who sign up with it appear here immediately.
                    </p>
                  </td>
                </tr>
              ) : (
                dashboard.referrals.map((ref) => (
                  <tr key={ref.id} className="hover:bg-[#F7F8FA]">
                    <td className="px-5 py-3.5">
                      <p className="font-bold text-[#212E61]">{ref.refereeNameMasked}</p>
                      <p className="text-[11px] font-mono text-[#667085]">
                        {ref.refereeUsername ? `@${ref.refereeUsername}` : ""}
                        {ref.refereeUsername && ref.createdAtIso ? " · " : ""}
                        {ref.createdAtIso ? ref.createdAtIso.slice(0, 10) : ""}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-xs font-semibold text-[#475569]">
                      {ref.programType === "ACADEMY" ? "VACS Academy" : "Home Care"}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#475569]">
                      <span>{ref.serviceTier ? ref.serviceTier.replace("_", " ") : "Course Tuition"}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{ref.rewardMode === "INVOICE_CREDIT" ? "Bill Credit" : "Cash"}</span>
                    </td>
                    <td className="px-5 py-3.5 text-xs font-mono font-semibold text-[#212E61] tabular-nums">
                      {ref.cyclesPaid}/{ref.maxCycles}
                    </td>
                    <td className="px-5 py-3.5 text-right font-bold text-[#212E61] tabular-nums">
                      {formatNaira(ref.totalEarnedNgn)}
                    </td>
                    <td className="px-5 py-3.5 text-xs font-bold">
                      <span className={getStatusClasses(ref.status)}>
                        {formatStatusLabel(ref.status)}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payout Requests History */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 bg-[#F7F8FA] border-b border-[#E6EAF0] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[#212E61]">Payout Requests</h3>
            <p className="text-xs text-[#667085]">
              Track cash transfers sent to your Nigerian bank account.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#475569] tabular-nums">
            {dashboard?.payouts?.length || 0} Requests
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left font-sans">
            <thead className="bg-[#FAFBFD] border-b border-[#E6EAF0] text-xs font-semibold text-[#667085] uppercase tracking-wider">
              <tr>
                <th className="px-5 py-3.5">Bank Account</th>
                <th className="px-5 py-3.5">Date</th>
                <th className="px-5 py-3.5 text-right">Amount</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Bank Reference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6EAF0] text-sm">
              {!dashboard?.payouts || dashboard.payouts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-xs text-[#667085]">
                    No payout requests yet. Once your Available Balance reaches {formatNaira(MIN_REFERRAL_PAYOUT_NGN)}, click Request Payout above.
                  </td>
                </tr>
              ) : (
                dashboard.payouts.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F7F8FA]">
                    <td className="px-5 py-3.5 text-xs">
                      <p className="font-bold text-[#212E61]">{p.bankName}</p>
                      <p className="text-[#667085] font-mono tabular-nums">
                        {p.accountNumber} · {p.accountName}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#667085] tabular-nums">
                      {p.requestedAtIso ? p.requestedAtIso.slice(0, 10) : "-"}
                    </td>
                    <td className="px-5 py-3.5 text-right font-bold text-[#212E61] tabular-nums">
                      {formatNaira(p.amountNgn)}
                    </td>
                    <td className="px-5 py-3.5 text-xs font-bold">
                      <span className={getStatusClasses(p.status)}>
                        {formatStatusLabel(p.status)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-xs font-mono text-[#475569]">
                      {p.bankReference || p.adminNote || "-"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Request Payout Modal */}
      {payoutOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#212E61]/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E6EAF0] rounded-2xl max-w-md w-full p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                  Withdraw Referral Earnings
                </p>
                <h3 className="text-lg font-bold text-[#212E61] mt-0.5">
                  Request Nigerian Bank Payout
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPayoutOpen(false)}
                aria-label="Close payout form"
                className="w-9 h-9 rounded-lg border border-[#E6EAF0] flex items-center justify-center text-[#667085] hover:text-[#212E61] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmitPayout} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Amount in Naira (Available: {formatNaira(availableBalance)})
                </label>
                <input
                  type="number"
                  min={MIN_REFERRAL_PAYOUT_NGN}
                  max={availableBalance}
                  step={100}
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  required
                  className="w-full h-11 px-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] focus:border-[#212E61] text-sm font-bold text-[#212E61] tabular-nums outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Nigerian Bank Name
                </label>
                <div className="relative">
                  <Building2
                    size={15}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#667085]"
                  />
                  <select
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full h-11 pl-9 pr-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] focus:border-[#212E61] text-sm font-medium text-[#212E61] outline-none"
                  >
                    {NIGERIAN_BANKS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  10-Digit Account Number
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={10}
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  placeholder="0123456789"
                  required
                  className="w-full h-11 px-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] focus:border-[#212E61] text-sm font-mono font-bold text-[#212E61] tabular-nums outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Bank Account Name
                </label>
                <input
                  type="text"
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  placeholder="Account holder full name"
                  required
                  className="w-full h-11 px-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] focus:border-[#212E61] text-sm font-medium text-[#212E61] outline-none"
                />
              </div>

              <div className="flex gap-2.5 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPayoutOpen(false)}
                  className="flex-1 h-11 rounded-xl text-xs font-bold"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="gold"
                  disabled={submittingPayout}
                  className="flex-1 h-11 rounded-xl text-xs font-bold"
                >
                  {submittingPayout ? "Sending..." : "Submit Request"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
