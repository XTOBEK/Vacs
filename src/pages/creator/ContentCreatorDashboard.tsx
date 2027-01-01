import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from "firebase/auth";
import { auth } from "../../lib/firebase";
import { getAuthenticatedHeaders } from "../../lib/rbac";
import { updateMemberUsernameClientAtomic } from "../../lib/identityClient";
import { validateUsernameFormat } from "../../lib/referralEngine";
import Logo from "../../components/ui/Logo";
import { Button } from "../../components/ui/Button";

type CreatorTab = "overview" | "gate" | "statements" | "brief" | "account";

interface ContentCreatorDashboardProps {
  user: any;
  onLogout: () => Promise<void> | void;
}

const formatNaira = (amount: number): string =>
  `₦${Math.round(Number(amount || 0)).toLocaleString("en-NG")}`;

const formatDateShort = (iso?: string | null): string => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
  return d.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
};

const ALLOCATION_COLORS: Record<string, string> = {
  "Expansion & Capital Reserve": "#212E61",
  "Operations & Practical Costs": "#A3C7CF",
  "Curriculum & Assessment": "#86602B",
  "Creator Revenue Share": "#CEA663",
  "Controlled Ad Reinvestment": "#CBD5E1",
};

export default function ContentCreatorDashboard({
  user,
  onLogout,
}: ContentCreatorDashboardProps) {
  const [activeTab, setActiveTab] = useState<CreatorTab>("overview");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Username update (ONLY allowed self-mutation #1)
  const [usernameInput, setUsernameInput] = useState("");
  const [usernameSaving, setUsernameSaving] = useState(false);
  const [usernameFeedback, setUsernameFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Password update (ONLY allowed self-mutation #2)
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const headers = await getAuthenticatedHeaders();
      const res = await fetch("/api/creator/dashboard", { headers });
      const payload = await res.json().catch(() => null);
      if (!res.ok || !payload) {
        throw new Error(payload?.error || "Could not load your creator dashboard.");
      }
      setData(payload);
      setUsernameInput(payload?.account?.username || "");
    } catch (err: any) {
      setError(err?.message || "Could not load your creator dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2200);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleSaveUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    setUsernameFeedback(null);
    const fmt = validateUsernameFormat(usernameInput);
    if (!fmt.valid) {
      setUsernameFeedback({
        type: "error",
        text: fmt.error || "Please enter a valid username (3–20 lowercase letters, numbers, or underscore).",
      });
      return;
    }

    setUsernameSaving(true);
    try {
      const candidate = fmt.normalized;
      const uid = data?.account?.uid || user?.uid;
      const idToken = (await auth.currentUser?.getIdToken().catch(() => null)) || null;
      let syncedCode = data?.account?.referralCode || "";

      if (auth.currentUser?.uid) {
        try {
          const atomic = await updateMemberUsernameClientAtomic({
            uid: auth.currentUser.uid,
            newUsername: candidate,
            idToken,
          });
          syncedCode = atomic.referralCode || syncedCode;
        } catch (fsErr: any) {
          if (String(fsErr?.message || "").toLowerCase().includes("already taken")) {
            throw fsErr;
          }
          console.warn("Cloud username sync skipped; updating via server API:", fsErr);
        }
      }

      const headers = await getAuthenticatedHeaders();
      const res = await fetch("/api/users/update-username", {
        method: "POST",
        headers,
        body: JSON.stringify({
          uid,
          newUsername: candidate,
          referralCode: syncedCode || undefined,
          email: data?.account?.email || user?.email || "",
          role: "CONTENT_CREATOR",
          fullName: data?.creator?.fullName || user?.fullName || "VACS Creator",
        }),
      });
      const result = await res.json().catch(() => null);
      if (!res.ok || !result) {
        throw new Error(result?.error || "Could not save your username.");
      }

      setUsernameFeedback({
        type: "success",
        text: `Username updated to @${result.username || candidate}.`,
      });
      await loadDashboard();
    } catch (err: any) {
      setUsernameFeedback({
        type: "error",
        text: err?.message || "Could not update your username right now.",
      });
    } finally {
      setUsernameSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordFeedback({
        type: "error",
        text: "Please fill in your current password and new password twice.",
      });
      return;
    }
    if (newPassword.length < 8) {
      setPasswordFeedback({
        type: "error",
        text: "Your new password must be at least 8 characters long.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({
        type: "error",
        text: "New password and confirmation do not match.",
      });
      return;
    }

    const fbUser = auth.currentUser;
    if (!fbUser || !fbUser.email) {
      setPasswordFeedback({
        type: "error",
        text: "Please sign in with your email and password before updating your password.",
      });
      return;
    }

    setPasswordSaving(true);
    try {
      const credential = EmailAuthProvider.credential(fbUser.email, currentPassword);
      await reauthenticateWithCredential(fbUser, credential);
      await updatePassword(fbUser, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordFeedback({
        type: "success",
        text: "Your password has been updated.",
      });
    } catch (err: any) {
      const code = String(err?.code || "");
      let msg = "Could not update your password. Please try again.";
      if (code === "auth/wrong-password" || code === "auth/invalid-credential") {
        msg = "Your current password is incorrect.";
      } else if (code === "auth/weak-password") {
        msg = "Please choose a stronger password (at least 8 characters).";
      } else if (code === "auth/requires-recent-login") {
        msg = "Please sign out and sign in again before changing your password.";
      }
      setPasswordFeedback({ type: "error", text: msg });
    } finally {
      setPasswordSaving(false);
    }
  };

  const creator = data?.creator;
  const activeCohort = data?.activeCohort;
  const statements = Array.isArray(data?.statements) ? data.statements : [];
  const brief = data?.campaignBrief;
  const gate = creator?.performanceGate;
  const ratePct = Number(data?.summary?.commissionRatePct || creator?.commissionRatePct || 8);
  const tierLabel =
    creator?.tierStatus === "LEAD_PARTNER_15"
      ? "Lead Digital Marketer Partner · 15%"
      : creator?.tierStatus === "SUSPENDED"
        ? "Account Paused · Read-Only"
        : "Baseline Cohort Partner · 8%";

  const tabs: { id: CreatorTab; label: string }[] = [
    { id: "overview", label: "Overview & Earnings" },
    { id: "gate", label: "15-Day Gate & Scholarship" },
    { id: "statements", label: "Payout Statements" },
    { id: "brief", label: "Campaign Brief" },
    { id: "account", label: "Account Settings" },
  ];

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#1E293B] font-sans">
      {/* Header Bar */}
      <header className="bg-white border-b border-[#E6EAF0] sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Logo size="sm" />
            <div className="min-w-0 hidden sm:block border-l border-[#E6EAF0] pl-3">
              <p className="text-sm font-bold text-[#212E61] truncate">
                Content Creator Portal
              </p>
              <p className="text-xs text-[#667085] truncate">
                View-Only Partner Dashboard · Care Dignity Always
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadDashboard}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-[#E6EAF0] bg-white hover:bg-[#F7F8FA] text-xs font-semibold text-[#212E61] cursor-pointer disabled:opacity-60"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => onLogout()}
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-[#E6EAF0] bg-white hover:bg-[#F7F8FA] text-xs font-semibold text-[#667085] hover:text-[#212E61] cursor-pointer"
            >
              <LogOut size={14} />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 overflow-x-auto">
          <nav className="flex items-center gap-1 sm:gap-6 -mb-px" aria-label="Creator portal tabs">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-3 text-xs sm:text-sm font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer px-1 ${
                    active
                      ? "border-[#212E61] text-[#212E61]"
                      : "border-transparent text-[#667085] hover:text-[#212E61]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Top Partner Identity Banner */}
        <div className="bg-[#212E61] text-white rounded-2xl p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <p className="text-xs font-semibold text-[#CEA663] flex items-center gap-1.5">
              <Lock size={13} />
              <span>Read-Only Partner View · Edit Username &amp; Password Only</span>
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight truncate">
              {creator?.fullName || user?.fullName || "VACS Content Creator"}
            </h1>
            <p className="text-xs sm:text-sm text-[#E6EAF0]">
              {tierLabel}
              {creator?.socialHandle ? ` · ${creator.socialHandle}` : ""}
              {activeCohort?.cohortTag ? ` · Active Cohort: ${activeCohort.cohortTag}` : ""}
            </p>
          </div>
          {brief?.agreementPdfUrl && (
            <a
              href={brief.agreementPdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 h-10 rounded-xl bg-[#CEA663] hover:bg-[#b88f4d] text-[#212E61] text-xs font-bold shrink-0 self-start md:self-center transition-colors"
            >
              <Download size={15} />
              <span>View Official Agreement PDF</span>
            </a>
          )}
        </div>

        {loading && !data && (
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-12 text-center space-y-3">
            <div className="w-8 h-8 border-2 border-[#212E61] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm text-[#667085]">Loading your cohort metrics and earnings…</p>
          </div>
        )}

        {error && (
          <div className="bg-white border border-[#FECACA] text-[#991B1B] rounded-xl p-4 text-sm font-medium">
            {error}
          </div>
        )}

        {data && (
          <>
            {/* TAB 1: OVERVIEW & EARNINGS */}
            {activeTab === "overview" && (
              <div className="space-y-6">
                {/* KPI Strip — 4 clean hairline cards, tabular numerals */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white border border-[#E6EAF0] rounded-xl p-5 space-y-1">
                    <p className="text-xs font-semibold text-[#667085]">Commission Rate</p>
                    <p className="text-3xl font-bold text-[#212E61] tabular-nums">{ratePct}%</p>
                    <p className="text-xs text-[#667085]">
                      {ratePct === 15 ? "12-mo Lead Partner rate" : "Baseline rate (15% after gate)"}
                    </p>
                  </div>

                  <div className="bg-white border border-[#E6EAF0] rounded-xl p-5 space-y-1">
                    <p className="text-xs font-semibold text-[#667085]">Net Collected Tuition</p>
                    <p className="text-3xl font-bold text-[#212E61] tabular-nums">
                      {formatNaira(activeCohort?.netCollectedTuitionNgn || 0)}
                    </p>
                    <p className="text-xs text-[#667085]">
                      {activeCohort?.publicPaidStudentsCount || 0} paid public students
                    </p>
                  </div>

                  <div className="bg-white border border-[#E6EAF0] rounded-xl p-5 space-y-1">
                    <p className="text-xs font-semibold text-[#667085]">Estimated Active Earnings</p>
                    <p className="text-3xl font-bold text-[#86602B] tabular-nums">
                      {formatNaira(data?.summary?.activeEstimatedCommissionNgn || 0)}
                    </p>
                    <p className="text-xs text-[#667085]">
                      Paid within 7 days of cohort close
                    </p>
                  </div>

                  <div className="bg-white border border-[#E6EAF0] rounded-xl p-5 space-y-1">
                    <p className="text-xs font-semibold text-[#667085]">Total Paid to Date</p>
                    <p className="text-3xl font-bold text-[#212E61] tabular-nums">
                      {formatNaira(data?.summary?.totalPaidNgn || 0)}
                    </p>
                    <p className="text-xs text-[#667085]">
                      Pending statements: {formatNaira(data?.summary?.totalPendingNgn || 0)}
                    </p>
                  </div>
                </div>

                {/* Partner Referral Link & Tracked Clicks (Read-Only) */}
                {(() => {
                  const refSlug = data?.account?.username || data?.account?.referralCode || "";
                  const refLink = refSlug ? `https://visitingangels.com.ng/?ref=${refSlug}` : "";
                  return (
                    <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#212E61]">
                          Your Partner Referral Link (View-Only)
                        </p>
                        {refLink ? (
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                            <code className="text-xs sm:text-sm font-mono bg-[#F7F8FA] border border-[#E6EAF0] px-3 py-2 rounded-lg text-[#212E61] break-all">
                              {refLink}
                            </code>
                            <button
                              type="button"
                              onClick={() => handleCopy("refLink", refLink)}
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 h-9 rounded-lg bg-[#212E61] hover:bg-[#1a2550] text-white text-xs font-semibold cursor-pointer shrink-0 self-start sm:self-auto"
                            >
                              {copiedKey === "refLink" ? <Check size={13} /> : <Copy size={13} />}
                              <span>{copiedKey === "refLink" ? "Copied" : "Copy Link"}</span>
                            </button>
                          </div>
                        ) : (
                          <p className="text-xs text-[#86602B]">
                            Set your username in Account Settings to generate your personal referral link.
                          </p>
                        )}
                        <p className="text-xs text-[#667085] leading-relaxed">
                          Cohort-wide revenue share covers eligible paid public enrollments during the active window even if a student visits directly without your link. Internal staff referrals are excluded.
                        </p>
                      </div>
                      <div className="grid grid-cols-3 gap-3 shrink-0 text-center">
                        <div className="bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl px-3 py-2.5">
                          <p className="text-[11px] text-[#667085]">Username</p>
                          <p className="text-xs font-bold text-[#212E61] mt-0.5 truncate">
                            {data?.account?.username ? `@${data.account.username}` : "Not set"}
                          </p>
                        </div>
                        <div className="bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl px-3 py-2.5">
                          <p className="text-[11px] text-[#667085]">Code</p>
                          <p className="text-xs font-bold font-mono text-[#212E61] mt-0.5 truncate">
                            {data?.account?.referralCode || "—"}
                          </p>
                        </div>
                        <div className="bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl px-3 py-2.5">
                          <p className="text-[11px] text-[#667085]">Link Clicks</p>
                          <p className="text-sm font-bold text-[#86602B] tabular-nums mt-0.5">
                            {Number(data?.account?.totalClicks || 0).toLocaleString()}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Net Collected Tuition Calculation Waterfall */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2 bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E6EAF0] pb-3">
                      <div>
                        <h2 className="text-base font-bold text-[#212E61]">
                          How Your Cohort Tuition Is Calculated
                        </h2>
                        <p className="text-xs text-[#667085] mt-0.5">
                          {activeCohort?.cohortName || "Active Cohort"} ·{" "}
                          {formatDateShort(activeCohort?.windowStart)} –{" "}
                          {formatDateShort(activeCohort?.windowEnd)}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-[#86602B]">
                        {activeCohort?.status || "ACTIVE"}
                      </span>
                    </div>

                    <div className="divide-y divide-[#F1F5F9] text-sm">
                      <div className="py-2.5 flex items-center justify-between">
                        <span className="text-[#1E293B] font-medium">
                          Gross Eligible Public E-Academy Tuition
                        </span>
                        <span className="font-semibold text-[#212E61] tabular-nums">
                          {formatNaira(activeCohort?.grossPublicTuitionNgn || 0)}
                        </span>
                      </div>
                      <div className="py-2.5 flex items-center justify-between text-[#667085]">
                        <span>Less: Discounts applied</span>
                        <span className="tabular-nums">
                          − {formatNaira(activeCohort?.discountsNgn || 0)}
                        </span>
                      </div>
                      <div className="py-2.5 flex items-center justify-between text-[#667085]">
                        <span>Less: Refunds, reversals &amp; chargebacks</span>
                        <span className="tabular-nums">
                          − {formatNaira(activeCohort?.refundsNgn || 0)}
                        </span>
                      </div>
                      <div className="py-2.5 flex items-center justify-between text-[#667085]">
                        <span>Less: Payment-processing fees borne by VACS</span>
                        <span className="tabular-nums">
                          − {formatNaira(activeCohort?.processingFeesNgn || 0)}
                        </span>
                      </div>
                      <div className="py-3 flex items-center justify-between bg-[#F7F8FA] px-3 rounded-lg mt-2">
                        <span className="font-bold text-[#212E61]">Net Collected Tuition</span>
                        <span className="font-bold text-[#212E61] text-base tabular-nums">
                          {formatNaira(activeCohort?.netCollectedTuitionNgn || 0)}
                        </span>
                      </div>
                      <div className="py-3 flex items-center justify-between px-3">
                        <span className="font-bold text-[#86602B]">
                          Your Estimated Revenue Share ({ratePct}%)
                        </span>
                        <span className="font-bold text-[#86602B] text-base tabular-nums">
                          {formatNaira(activeCohort?.estimatedCommissionNgn || 0)}
                        </span>
                      </div>
                    </div>

                    {/* Exclusions Transparency Strip */}
                    <div className="pt-3 border-t border-[#E6EAF0] space-y-2">
                      <p className="text-xs font-bold text-[#212E61]">
                        Strictly Excluded From Creator Commission (Agreement Section 4)
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div className="bg-[#F7F8FA] rounded-lg p-3">
                          <p className="text-[#667085]">Internal Staff Tuition</p>
                          <p className="font-bold text-[#212E61] tabular-nums mt-0.5">
                            {formatNaira(activeCohort?.excludedStaffTuitionNgn || 0)}
                          </p>
                        </div>
                        <div className="bg-[#F7F8FA] rounded-lg p-3">
                          <p className="text-[#667085]">Staff-Referred Students</p>
                          <p className="font-bold text-[#212E61] tabular-nums mt-0.5">
                            {formatNaira(activeCohort?.excludedStaffReferralTuitionNgn || 0)}
                          </p>
                        </div>
                        <div className="bg-[#F7F8FA] rounded-lg p-3">
                          <p className="text-[#667085]">Scholarships / Free Seats</p>
                          <p className="font-bold text-[#212E61] tabular-nums mt-0.5">
                            {activeCohort?.excludedScholarshipCount || 0} seats
                          </p>
                        </div>
                      </div>
                      <p className="text-xs text-[#667085] leading-relaxed">
                        Commission applies exclusively to cleared paid public-student E-Academy tuition (full upfront, instalments, or pay-per-course). Client home-care service fees, retainers, placement fees, recruitment fees, and internal staff referrals are excluded.
                      </p>
                    </div>
                  </div>

                  {/* Revenue Allocation Breakdown (PDF Page 6) */}
                  <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-bold text-[#212E61]">
                        Tuition Allocation Model
                      </h2>
                      <p className="text-xs text-[#667085] mt-0.5">
                        Planned use of Net Collected Tuition (Section 6)
                      </p>
                    </div>

                    {/* Stacked Bar */}
                    <div className="h-4 w-full rounded-full overflow-hidden flex bg-[#F1F5F9]">
                      {(brief?.allocationBreakdown || []).map((item: any) => (
                        <div
                          key={item.category}
                          title={`${item.category}: ${item.pct}%`}
                          style={{
                            width: `${item.pct}%`,
                            backgroundColor: ALLOCATION_COLORS[item.category] || "#212E61",
                          }}
                        />
                      ))}
                    </div>

                    <div className="space-y-3 pt-1">
                      {(brief?.allocationBreakdown || []).map((item: any) => (
                        <div key={item.category} className="flex items-start justify-between gap-2 text-xs">
                          <div className="flex items-start gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-sm mt-0.5 shrink-0"
                              style={{ backgroundColor: ALLOCATION_COLORS[item.category] || "#212E61" }}
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-[#1E293B]">{item.category}</p>
                              <p className="text-[#667085] leading-snug">{item.note}</p>
                            </div>
                          </div>
                          <span className="font-bold text-[#212E61] tabular-nums shrink-0">
                            {item.pct}%
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="pt-3 border-t border-[#E6EAF0] text-xs text-[#667085] leading-relaxed">
                      {brief?.adReinvestmentRule ||
                        "The 5% Controlled Ad Reinvestment reserve is managed internally by VACS and is not an additional payout owed to creators."}
                    </div>
                  </div>
                </div>

                {/* Privacy & Baseline Notice */}
                <div className="bg-white border border-[#E6EAF0] rounded-xl p-4 flex items-start gap-3 text-xs text-[#667085]">
                  <ShieldCheck size={18} className="text-[#212E61] shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    <span className="font-semibold text-[#212E61]">Aggregated Reporting Only:</span>{" "}
                    {data?.privacyNotice} No minimum enrolment, reach, or income is guaranteed at start.
                  </p>
                </div>
              </div>
            )}

            {/* TAB 2: 15-DAY GATE & SCHOLARSHIP */}
            {activeTab === "gate" && (
              <div className="space-y-6">
                <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E6EAF0] pb-4">
                    <div>
                      <h2 className="text-lg font-bold text-[#212E61]">
                        15-Day Performance Gate (8% → 15%)
                      </h2>
                      <p className="text-xs text-[#667085] mt-0.5">
                        Pass all 3 checkpoints to qualify for a 12-month Lead Digital Marketer Partner Agreement at 15% of Net Collected Tuition.
                      </p>
                    </div>
                    <span className="text-xs font-bold text-[#212E61]">
                      {gate?.gatePassed ? "All 3 Passed · Eligible for 15%" : "In Progress"}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    {/* Criterion A */}
                    <div className="border border-[#E6EAF0] rounded-xl p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-[#212E61]">1. Deliverables &amp; Rules</p>
                        <span className={`text-xs font-semibold ${gate?.deliverablesPassed ? "text-[#065F46]" : "text-[#86602B]"}`}>
                          {gate?.deliverablesPassed ? "Passed" : "Pending"}
                        </span>
                      </div>
                      <div className="space-y-1">
                        <p className="text-2xl font-bold text-[#212E61] tabular-nums">
                          {creator?.videosFirst15Days || 0} / 2 videos
                        </p>
                        <div className="h-2 bg-[#F1F5F9] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#212E61] rounded-full"
                            style={{ width: `${Math.min(100, ((creator?.videosFirst15Days || 0) / 2) * 100)}%` }}
                          />
                        </div>
                      </div>
                      <p className="text-xs text-[#667085]">
                        30-day total: <span className="font-semibold text-[#1E293B] tabular-nums">{creator?.videosTotal30Days || 0} / 4</span> · Compliance breaches: <span className="font-semibold text-[#1E293B] tabular-nums">{creator?.complianceBreaches || 0}</span> (must stay 0)
                      </p>
                    </div>

                    {/* Criterion B */}
                    <div className="border border-[#E6EAF0] rounded-xl p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-[#212E61]">2. Views or Enquiries</p>
                        <span className={`text-xs font-semibold ${gate?.trafficPassed ? "text-[#065F46]" : "text-[#86602B]"}`}>
                          {gate?.trafficPassed ? "Passed" : "Pending"}
                        </span>
                      </div>
                      <div className="space-y-2">
                        <div>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-[#667085]">Views</span>
                            <span className="font-bold text-[#212E61] tabular-nums">
                              {(creator?.cumulativeViews || 0).toLocaleString()} / 2,500
                            </span>
                          </div>
                          <div className="h-2 bg-[#F1F5F9] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#A3C7CF] rounded-full"
                              style={{ width: `${Math.min(100, ((creator?.cumulativeViews || 0) / 2500) * 100)}%` }}
                            />
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-[#667085]">Qualified Enquiries</span>
                            <span className="font-bold text-[#212E61] tabular-nums">
                              {creator?.qualifiedEnquiries || 0} / 10
                            </span>
                          </div>
                          <div className="h-2 bg-[#F1F5F9] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#CEA663] rounded-full"
                              style={{ width: `${Math.min(100, ((creator?.qualifiedEnquiries || 0) / 10) * 100)}%` }}
                            />
                          </div>
                        </div>
                      </div>
                      <p className="text-xs text-[#667085]">
                        Reach either target (2,500 views OR 10 qualified enquiries) to pass.
                      </p>
                    </div>

                    {/* Criterion C */}
                    <div className="border border-[#E6EAF0] rounded-xl p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-[#212E61]">3. Paid Enrolments</p>
                        <span className={`text-xs font-semibold ${gate?.conversionPassed ? "text-[#065F46]" : "text-[#86602B]"}`}>
                          {gate?.conversionPassed ? "Passed" : "Pending"}
                        </span>
                      </div>
                      <div className="space-y-1">
                        <p className="text-2xl font-bold text-[#212E61] tabular-nums">
                          {creator?.paidEnrollmentsAttributed || 0} / 2 students
                        </p>
                        <div className="h-2 bg-[#F1F5F9] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#CEA663] rounded-full"
                            style={{ width: `${Math.min(100, ((creator?.paidEnrollmentsAttributed || 0) / 2) * 100)}%` }}
                          />
                        </div>
                      </div>
                      <p className="text-xs text-[#667085]">
                        Cleared, paid public-student E-Academy enrolments (or equivalent cohort tuition cleared).
                      </p>
                    </div>
                  </div>
                </div>

                {/* Optional Scholarship Seat Card */}
                <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
                  <div className="space-y-1.5 max-w-2xl">
                    <p className="text-xs font-bold text-[#86602B]">
                      Optional Partner Benefit · Agreement Section 3
                    </p>
                    <h3 className="text-lg font-bold text-[#212E61]">
                      Complimentary E-Academy Scholarship Seat (₦250,000 Value)
                    </h3>
                    <p className="text-xs sm:text-sm text-[#667085] leading-relaxed">
                      Unlocked after publishing at least 2 VACS-approved videos in the first 15 days with zero compliance breaches. Nominee must live in Imo State, Nigeria to attend required in-person practical sessions. Non-transferable and carries no cash value.
                    </p>
                  </div>
                  <div className="bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl p-4 min-w-[200px] text-center shrink-0">
                    <p className="text-xs text-[#667085]">Current Status</p>
                    <p className="text-lg font-bold text-[#212E61] mt-0.5">
                      {creator?.scholarshipSeatStatus || "LOCKED"}
                    </p>
                    <p className="text-xs text-[#667085] mt-1">
                      {creator?.scholarshipNomineeState || "Imo State, Nigeria"}
                    </p>
                  </div>
                </div>

                {/* Agreement Summary & Official Clauses (Read-Only) */}
                <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E6EAF0] pb-3">
                    <h3 className="text-base font-bold text-[#212E61]">
                      Official Agreement Terms (Read-Only)
                    </h3>
                    <span className="text-xs text-[#667085]">
                      {brief?.modelLabel || "Zero-Upfront-Cost Cohort Revenue-Share Model"}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                    <div>
                      <p className="text-[#667085]">Brand Representative</p>
                      <p className="font-semibold text-[#1E293B] mt-0.5">
                        {brief?.brandRepresentative || "Princewill Iwuoha (CEO)"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#667085]">Location</p>
                      <p className="font-semibold text-[#1E293B] mt-0.5">
                        {brief?.location || "Owerri, Imo State, Nigeria"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#667085]">Agreement Window</p>
                      <p className="font-semibold text-[#1E293B] mt-0.5">
                        {formatDateShort(creator?.agreementStartDate)} –{" "}
                        {formatDateShort(creator?.agreementEndDate)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#667085]">Payout Bank (Masked)</p>
                      <p className="font-semibold text-[#1E293B] mt-0.5 tabular-nums">
                        {creator?.bankName
                          ? `${creator.bankName} · ${creator.accountNumberMasked}`
                          : "Set by VACS Executive Office"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#667085]">Review Schedule</p>
                      <p className="font-semibold text-[#1E293B] mt-0.5">
                        Every {brief?.reviewCadenceDays || 30} days ({brief?.evaluationGateDays || 15}-day gate)
                      </p>
                    </div>
                    <div>
                      <p className="text-[#667085]">Baseline Deliverables</p>
                      <p className="font-semibold text-[#1E293B] mt-0.5">
                        {brief?.videosPer30Days || 4} videos / 30 days ({brief?.videosFirst15Days || 2} in first 15d)
                      </p>
                    </div>
                    <div>
                      <p className="text-[#667085]">Lead Partner Term</p>
                      <p className="font-semibold text-[#1E293B] mt-0.5">
                        {brief?.leadPartnerTermMonths || 12} months at 15%
                      </p>
                    </div>
                    <div>
                      <p className="text-[#667085]">Termination Notice</p>
                      <p className="font-semibold text-[#1E293B] mt-0.5">
                        {brief?.terminationNoticeDays || 7} days written notice (earned payouts protected)
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[#E6EAF0] text-xs">
                    <div className="bg-[#F7F8FA] rounded-xl p-4 space-y-1">
                      <p className="font-bold text-[#212E61]">Independent Partner Standing (Sec. 1 &amp; 7)</p>
                      <p className="text-[#667085] leading-relaxed">{brief?.standaloneRule}</p>
                    </div>
                    <div className="bg-[#F7F8FA] rounded-xl p-4 space-y-1">
                      <p className="font-bold text-[#212E61]">No False Scarcity (Sec. 3)</p>
                      <p className="text-[#667085] leading-relaxed">{brief?.falseScarcityRule}</p>
                    </div>
                    <div className="bg-[#F7F8FA] rounded-xl p-4 space-y-1">
                      <p className="font-bold text-[#212E61]">Scholarship Seat Conditions (Sec. 3)</p>
                      <p className="text-[#667085] leading-relaxed">{brief?.scholarshipConditions}</p>
                    </div>
                    <div className="bg-[#F7F8FA] rounded-xl p-4 space-y-1">
                      <p className="font-bold text-[#212E61]">Payouts, Late Clears &amp; Reversals (Sec. 4 &amp; 5)</p>
                      <p className="text-[#667085] leading-relaxed">{brief?.payoutReversalRule}</p>
                    </div>
                    <div className="bg-[#F7F8FA] rounded-xl p-4 space-y-1">
                      <p className="font-bold text-[#212E61]">Content Reuse Licence (Sec. 8)</p>
                      <p className="text-[#667085] leading-relaxed">{brief?.ipLicenceRule}</p>
                    </div>
                    <div className="bg-[#F7F8FA] rounded-xl p-4 space-y-1">
                      <p className="font-bold text-[#212E61]">Ad Disclosure &amp; Third-Party Rights (Sec. 8)</p>
                      <p className="text-[#667085] leading-relaxed">{brief?.disclosureRule}</p>
                    </div>
                    <div className="bg-[#F7F8FA] rounded-xl p-4 space-y-1">
                      <p className="font-bold text-[#212E61]">Confidentiality &amp; Student Privacy (Sec. 9)</p>
                      <p className="text-[#667085] leading-relaxed">{brief?.confidentialityRule}</p>
                    </div>
                    <div className="bg-[#F7F8FA] rounded-xl p-4 space-y-1">
                      <p className="font-bold text-[#212E61]">Disputes &amp; Governing Law (Sec. 11)</p>
                      <p className="text-[#667085] leading-relaxed">{brief?.governingLaw}</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: PAYOUT STATEMENTS */}
            {activeTab === "statements" && (
              <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
                <div className="p-6 border-b border-[#E6EAF0] flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-[#212E61]">Cohort Payout Statements</h2>
                    <p className="text-xs text-[#667085] mt-0.5">
                      Paid by bank transfer within 7 calendar days after cohort registration closes and payments clear.
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#667085] tabular-nums">
                    {statements.length} statement{statements.length === 1 ? "" : "s"}
                  </span>
                </div>

                {statements.length === 0 ? (
                  <div className="p-12 text-center space-y-2">
                    <FileText size={28} className="text-[#CBD5E1] mx-auto" />
                    <p className="text-sm font-semibold text-[#212E61]">
                      No payout statements issued yet
                    </p>
                    <p className="text-xs text-[#667085] max-w-md mx-auto">
                      Once your first active cohort registration window closes and eligible public tuition payments clear, your reconciled statement will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-[#F7F8FA] text-xs font-semibold text-[#667085] border-b border-[#E6EAF0]">
                        <tr>
                          <th className="px-5 py-3">Period / Cohort</th>
                          <th className="px-5 py-3 text-right">Net Tuition</th>
                          <th className="px-5 py-3 text-right">Rate</th>
                          <th className="px-5 py-3 text-right">Commission</th>
                          <th className="px-5 py-3">Status</th>
                          <th className="px-5 py-3">Payout Due / Ref</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {statements.map((s: any) => (
                          <tr key={s.id} className="hover:bg-[#F7F8FA]/60">
                            <td className="px-5 py-3.5">
                              <p className="font-semibold text-[#212E61]">{s.periodLabel}</p>
                              {s.deductionsNote && (
                                <p className="text-xs text-[#667085] mt-0.5">{s.deductionsNote}</p>
                              )}
                            </td>
                            <td className="px-5 py-3.5 text-right tabular-nums text-[#1E293B]">
                              {formatNaira(s.netCollectedTuitionNgn)}
                            </td>
                            <td className="px-5 py-3.5 text-right tabular-nums text-[#1E293B]">
                              {s.commissionRatePct}%
                            </td>
                            <td className="px-5 py-3.5 text-right tabular-nums font-bold text-[#212E61]">
                              {formatNaira(s.commissionEarnedNgn)}
                            </td>
                            <td className="px-5 py-3.5 text-xs font-semibold text-[#212E61]">
                              {s.status}
                            </td>
                            <td className="px-5 py-3.5 text-xs text-[#667085] tabular-nums">
                              {s.status === "PAID" && s.bankReference
                                ? `Paid · Ref ${s.bankReference}`
                                : s.payoutDueDate
                                  ? `Due ${formatDateShort(s.payoutDueDate)}`
                                  : "After cohort close"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: CAMPAIGN BRIEF */}
            {activeTab === "brief" && brief && (
              <div className="space-y-6">
                {/* Campaign Fundamentals (PDF Pages 10-11) */}
                <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
                  <h2 className="text-base font-bold text-[#212E61]">Campaign Fundamentals</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="bg-[#F7F8FA] rounded-xl p-4 space-y-1">
                      <p className="font-bold text-[#212E61]">Campaign Objective</p>
                      <p className="text-[#667085] leading-relaxed">{brief.campaignObjective}</p>
                    </div>
                    <div className="bg-[#F7F8FA] rounded-xl p-4 space-y-1">
                      <p className="font-bold text-[#212E61]">Core Message</p>
                      <p className="text-[#667085] leading-relaxed">{brief.coreMessage}</p>
                    </div>
                    <div className="bg-[#F7F8FA] rounded-xl p-4 space-y-1">
                      <p className="font-bold text-[#212E61]">Target Audience</p>
                      <p className="text-[#667085] leading-relaxed">{brief.targetAudience}</p>
                    </div>
                    <div className="bg-[#F7F8FA] rounded-xl p-4 space-y-1">
                      <p className="font-bold text-[#212E61]">Content Direction &amp; Tone</p>
                      <p className="text-[#667085] leading-relaxed">{brief.contentDirection}</p>
                    </div>
                    <div className="md:col-span-2 bg-[#EEF6F6] border border-[#CFE0E5] rounded-xl p-4 space-y-1">
                      <p className="font-bold text-[#0F4C5C]">Tracking &amp; Reporting</p>
                      <p className="text-[#263044] leading-relaxed">{brief.trackingAndReporting}</p>
                    </div>
                  </div>
                </div>

                {/* 80/20 Mix & Call to Action */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-[#212E61]">80 / 20 Content Mix</h2>
                    <div className="h-4 w-full rounded-full overflow-hidden flex">
                      <div className="bg-[#212E61]" style={{ width: "80%" }} />
                      <div className="bg-[#CEA663]" style={{ width: "20%" }} />
                    </div>
                    <div className="grid grid-cols-2 gap-4 text-xs">
                      <div>
                        <p className="font-bold text-[#212E61]">80% · VACS E-Academy</p>
                        <p className="text-[#667085] mt-0.5">
                          Promote cohort enrolments, flexible tuition, student ID card, and study access.
                        </p>
                      </div>
                      <div>
                        <p className="font-bold text-[#86602B]">20% · Brand Trust</p>
                        <p className="text-[#667085] mt-0.5">
                          General non-medical home-care education for families. Commission applies solely to E-Academy tuition.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-base font-bold text-[#212E61]">Approved Call to Action</h2>
                      <button
                        type="button"
                        onClick={() => handleCopy("cta", brief.callToAction)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#212E61] hover:text-[#86602B] cursor-pointer"
                      >
                        {copiedKey === "cta" ? <Check size={14} /> : <Copy size={14} />}
                        <span>{copiedKey === "cta" ? "Copied" : "Copy"}</span>
                      </button>
                    </div>
                    <p className="text-sm text-[#1E293B] bg-[#F7F8FA] rounded-xl p-4 leading-relaxed">
                      “{brief.callToAction}”
                    </p>
                    <p className="text-xs text-[#667085]">{brief.complianceNotice}</p>
                  </div>
                </div>

                {/* 4 Suggested Video Concepts */}
                <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
                  <h2 className="text-base font-bold text-[#212E61]">4 Suggested Video Concepts</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {brief.videoConcepts.map((concept: any, idx: number) => (
                      <div key={concept.title} className="bg-[#F7F8FA] rounded-xl p-4 space-y-1">
                        <p className="text-xs font-bold text-[#86602B]">Concept {idx + 1}</p>
                        <p className="text-sm font-bold text-[#212E61]">“{concept.title}”</p>
                        <p className="text-xs text-[#667085] leading-relaxed">{concept.summary}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Hashtags & Brand Colors */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
                    {(() => {
                      const activeBatchTag = activeCohort?.cohortTag || "#VACSCohort1";
                      const effectiveMandatory = (brief.mandatoryHashtags || []).map((t: string) =>
                        t === "#VACSCohort" ? activeBatchTag : t
                      );
                      return (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <h2 className="text-base font-bold text-[#212E61]">Hashtag Guidelines</h2>
                            <button
                              type="button"
                              onClick={() => handleCopy("tags", effectiveMandatory.join(" "))}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#212E61] hover:text-[#86602B] cursor-pointer"
                            >
                              {copiedKey === "tags" ? <Check size={14} /> : <Copy size={14} />}
                              <span>{copiedKey === "tags" ? "Copied Mandatory" : "Copy Mandatory Tags"}</span>
                            </button>
                          </div>
                          <div className="space-y-3 text-xs">
                            <div>
                              <p className="font-bold text-[#212E61]">Mandatory on Every Post</p>
                              <p className="text-[#1E293B] font-mono mt-1 leading-relaxed">
                                {effectiveMandatory.join("  ")}
                              </p>
                              <p className="text-[11px] text-[#667085] mt-1">
                                Active cohort tag: <strong className="font-mono text-[#212E61]">{activeBatchTag}</strong> (or general <span className="font-mono">#VACSCohort</span>).
                              </p>
                            </div>
                            <div>
                              <p className="font-bold text-[#065F46]">Permitted Optional Tags (pick 2–3)</p>
                              <p className="text-[#667085] font-mono mt-1">{brief.permittedHashtags.join("  ")}</p>
                            </div>
                            <div>
                              <p className="font-bold text-[#991B1B]">Strictly Prohibited Tags</p>
                              <p className="text-[#991B1B] font-mono mt-1">{brief.prohibitedHashtags.join("  ")}</p>
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </div>

                  <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-[#212E61]">Official Brand Palette</h2>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {brief.brandColors.map((c: any) => (
                        <button
                          key={c.hex}
                          type="button"
                          onClick={() => handleCopy(c.hex, c.hex)}
                          className="border border-[#E6EAF0] rounded-xl p-2.5 text-left hover:border-[#212E61]/40 cursor-pointer"
                        >
                          <div
                            className="h-9 w-full rounded-lg border border-[#E6EAF0]"
                            style={{ backgroundColor: c.hex }}
                          />
                          <p className="text-xs font-semibold text-[#1E293B] mt-2">{c.name}</p>
                          <p className="text-xs font-mono text-[#667085]">
                            {copiedKey === c.hex ? "Copied!" : c.hex}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 5: ACCOUNT SETTINGS (ONLY EDITABLE SECTION) */}
            {activeTab === "account" && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Change Username */}
                <form
                  onSubmit={handleSaveUsername}
                  className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4"
                >
                  <div>
                    <h2 className="text-base font-bold text-[#212E61]">Change Username</h2>
                    <p className="text-xs text-[#667085] mt-0.5">
                      Use 3–20 lowercase letters, numbers, or underscore. You can sign in with this username or your email.
                    </p>
                  </div>

                  {usernameFeedback && (
                    <div
                      className={`p-3 rounded-xl text-xs font-semibold ${
                        usernameFeedback.type === "success"
                          ? "bg-[#EEF6F6] text-[#212E61] border border-[#A3C7CF]"
                          : "bg-[#FEE2E2] text-[#991B1B] border border-[#FECACA]"
                      }`}
                    >
                      {usernameFeedback.text}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1">
                      Username
                    </label>
                    <input
                      type="text"
                      value={usernameInput}
                      onChange={(e) => setUsernameInput(e.target.value.toLowerCase())}
                      placeholder="e.g. ada_creator"
                      className="w-full h-11 px-3.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#212E61]/20 focus:border-[#212E61]"
                    />
                  </div>

                  <div className="text-xs text-[#667085]">
                    Partner Email (read-only):{" "}
                    <span className="font-semibold text-[#1E293B]">
                      {data?.account?.email || user?.email}
                    </span>
                  </div>

                  <Button type="submit" disabled={usernameSaving} className="rounded-xl">
                    {usernameSaving ? "Saving..." : "Save Username"}
                  </Button>
                </form>

                {/* Change Password */}
                <form
                  onSubmit={handleChangePassword}
                  className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-[#212E61]">Change Password</h2>
                      <p className="text-xs text-[#667085] mt-0.5">
                        Enter your current password, then choose a new password with at least 8 characters.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPasswords((v) => !v)}
                      className="text-[#667085] hover:text-[#212E61] p-1 cursor-pointer"
                      aria-label={showPasswords ? "Hide passwords" : "Show passwords"}
                    >
                      {showPasswords ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>

                  {passwordFeedback && (
                    <div
                      className={`p-3 rounded-xl text-xs font-semibold ${
                        passwordFeedback.type === "success"
                          ? "bg-[#EEF6F6] text-[#212E61] border border-[#A3C7CF]"
                          : "bg-[#FEE2E2] text-[#991B1B] border border-[#FECACA]"
                      }`}
                    >
                      {passwordFeedback.text}
                    </div>
                  )}

                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1">
                        Current Password
                      </label>
                      <input
                        type={showPasswords ? "text" : "password"}
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#212E61]/20 focus:border-[#212E61]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1">
                        New Password
                      </label>
                      <input
                        type={showPasswords ? "text" : "password"}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#212E61]/20 focus:border-[#212E61]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1">
                        Confirm New Password
                      </label>
                      <input
                        type={showPasswords ? "text" : "password"}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#212E61]/20 focus:border-[#212E61]"
                      />
                    </div>
                  </div>

                  <Button type="submit" disabled={passwordSaving} className="rounded-xl">
                    {passwordSaving ? "Updating..." : "Update Password"}
                  </Button>
                </form>

                {/* Read-Only Notice */}
                <div className="lg:col-span-2 bg-white border border-[#E6EAF0] rounded-xl p-4 text-xs text-[#667085] flex items-start gap-3">
                  <Lock size={16} className="text-[#212E61] shrink-0 mt-0.5" />
                  <p>
                    All other account settings — including your legal name, social handles, commission rate, payout bank details, metrics, and statements — are view-only. To request a change, contact the VACS Executive Office at{" "}
                    <span className="font-semibold text-[#212E61]">info@visitingangels.com.ng</span>.
                  </p>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
