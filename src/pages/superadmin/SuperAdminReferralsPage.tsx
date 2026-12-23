import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Eye,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { Button } from "../../components/ui/Button";
import { getAuthenticatedHeaders } from "../../lib/rbac";
import { cn } from "../../lib/utils";

function formatNaira(amount: number): string {
  return `₦${Math.round(Number(amount || 0)).toLocaleString("en-NG")}`;
}

export default function SuperAdminReferralsPage({ user }: { user: any }) {
  const isSuper =
    user?.isSuper === true ||
    String(user?.email || "").toLowerCase().trim() === "princewill.iwuoha@gmail.com";
  const isHr = String(user?.role || "").toUpperCase().trim() === "HR";
  const canManageReferrals = isSuper || isHr;

  const [activeTab, setActiveTab] = useState<"referrals" | "members" | "payouts" | "audit" | "migration">("referrals");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [memberFilter, setMemberFilter] = useState<"ALL" | "FLAGGED">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [referrals, setReferrals] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [profiles, setProfiles] = useState<any[]>([]);
  const [flaggedRecordsCount, setFlaggedRecordsCount] = useState<number>(0);

  // Member Search & Inspector
  const [memberSearchResults, setMemberSearchResults] = useState<any[] | null>(null);
  const [searchingMembers, setSearchingMembers] = useState(false);
  const [inspectedMember, setInspectedMember] = useState<any | null>(null);

  // Super Admin Legacy Migration Dry-Run & Apply state
  const [dryRunReport, setDryRunReport] = useState<any | null>(null);
  const [runningMigration, setRunningMigration] = useState(false);
  const [confirmDryRunReviewed, setConfirmDryRunReviewed] = useState(false);
  const [confirmBackupTaken, setConfirmBackupTaken] = useState(false);
  const [migrationApplyResult, setMigrationApplyResult] = useState<any | null>(null);

  // Modal state for marking payout paid with bank reference or rejecting
  const [payoutActionTarget, setPayoutActionTarget] = useState<{
    payout: any;
    mode: "MARK_PAID" | "REJECT";
  } | null>(null);
  const [bankRefInput, setBankRefInput] = useState("");
  const [adminNoteInput, setAdminNoteInput] = useState("");

  // Optional custom payment amount prompt when manually confirming a pending referral
  const [confirmTarget, setConfirmTarget] = useState<any | null>(null);
  const [confirmAmountInput, setConfirmAmountInput] = useState("");

  const loadOverview = useCallback(async () => {
    if (!canManageReferrals) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const authHeaders = await getAuthenticatedHeaders();
      const res = await fetch("/api/superadmin/referrals/overview", {
        headers: authHeaders,
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "error", text: data?.error || "Could not load referral oversight data." });
        return;
      }
      setReferrals(Array.isArray(data.referrals) ? data.referrals : []);
      setPayouts(Array.isArray(data.payouts) ? data.payouts : []);
      setAuditLogs(Array.isArray(data.auditLogs) ? data.auditLogs : []);
      setProfiles(Array.isArray(data.profiles) ? data.profiles : []);
      setFlaggedRecordsCount(Number(data?.summary?.flaggedRecordsCount || 0));
    } catch {
      setBanner({ type: "error", text: "Could not reach referral oversight server." });
    } finally {
      setLoading(false);
    }
  }, [canManageReferrals]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleReferralAction = async (
    referralId: string,
    action: "CONFIRM_PAYMENT" | "VOID",
    amountOverride?: number
  ) => {
    setBusyId(referralId);
    setBanner(null);
    try {
      const authHeaders = await getAuthenticatedHeaders();
      const res = await fetch(`/api/superadmin/referrals/${encodeURIComponent(referralId)}/action`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          action,
          adminUid: user?.uid || "superadmin",
          tuitionOrInvoiceAmountNgn:
            amountOverride && Number.isFinite(amountOverride) && amountOverride > 0
              ? amountOverride
              : undefined,
          reason: action === "VOID" ? "Voided by Super Admin verification" : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "error", text: data?.error || "Action failed." });
        return;
      }
      setConfirmTarget(null);
      setConfirmAmountInput("");
      setBanner({
        type: "success",
        text:
          action === "VOID"
            ? "Referral voided cleanly."
            : "Payment confirmed and referrer wallet credited.",
      });
      await loadOverview();
    } catch {
      setBanner({ type: "error", text: "Could not update referral right now." });
    } finally {
      setBusyId(null);
    }
  };

  const handlePayoutAction = async (
    payoutId: string,
    action: "APPROVE" | "MARK_PAID" | "REJECT",
    bankReference?: string,
    adminNote?: string
  ) => {
    setBusyId(payoutId);
    setBanner(null);
    try {
      const authHeaders = await getAuthenticatedHeaders();
      const res = await fetch(
        `/api/superadmin/referral-payouts/${encodeURIComponent(payoutId)}/action`,
        {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify({
            action,
            adminUid: user?.uid || "superadmin",
            bankReference,
            adminNote,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "error", text: data?.error || "Could not process payout action." });
        return;
      }
      setPayoutActionTarget(null);
      setBankRefInput("");
      setAdminNoteInput("");
      setBanner({
        type: "success",
        text:
          action === "MARK_PAID"
            ? "Payout marked Paid with bank transfer reference."
            : action === "APPROVE"
            ? "Payout request approved."
            : "Payout rejected and funds returned to user wallet.",
      });
      await loadOverview();
    } catch {
      setBanner({ type: "error", text: "Could not process payout request." });
    } finally {
      setBusyId(null);
    }
  };

  const handleSearchMembersApi = async (queryText?: string) => {
    const q = (queryText ?? searchQuery).trim();
    setSearchingMembers(true);
    setBanner(null);
    try {
      const authHeaders = await getAuthenticatedHeaders();
      const res = await fetch(`/api/superadmin/referrals/search?q=${encodeURIComponent(q)}`, {
        headers: authHeaders,
        cache: "no-store",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setBanner({ type: "error", text: data?.error || "Member search failed." });
        return;
      }
      setMemberSearchResults(Array.isArray(data?.results) ? data.results : []);
      setActiveTab("members");
    } catch {
      setBanner({ type: "error", text: "Could not reach member search endpoint." });
    } finally {
      setSearchingMembers(false);
    }
  };

  const handleOpenMemberInspector = async (member: any) => {
    try {
      const authHeaders = await getAuthenticatedHeaders();
      const res = await fetch(
        `/api/superadmin/referrals/search?q=${encodeURIComponent(member.uid)}`,
        { headers: authHeaders, cache: "no-store" }
      );
      const data = await res.json().catch(() => null);
      const exact = Array.isArray(data?.results)
        ? data.results.find((r: any) => r.uid === member.uid)
        : null;
      setInspectedMember(exact || member);
    } catch {
      setInspectedMember(member);
    }
  };

  const handleRunMigrationDryRun = async () => {
    if (!isSuper) return;
    setRunningMigration(true);
    setBanner(null);
    setMigrationApplyResult(null);
    setConfirmDryRunReviewed(false);
    try {
      const authHeaders = await getAuthenticatedHeaders();
      const res = await fetch("/api/superadmin/referrals/migrate-dry-run", {
        method: "POST",
        headers: authHeaders,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setBanner({ type: "error", text: data?.error || "Could not run migration dry-run." });
        return;
      }
      setDryRunReport(data);
    } catch {
      setBanner({ type: "error", text: "Could not reach migration dry-run server." });
    } finally {
      setRunningMigration(false);
    }
  };

  const handleApplyMigration = async () => {
    if (!isSuper || !dryRunReport) return;
    setRunningMigration(true);
    setBanner(null);
    try {
      const authHeaders = await getAuthenticatedHeaders();
      const res = await fetch("/api/superadmin/referrals/migrate-apply", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          confirmDryRunReviewed,
          confirmBackupTaken,
          expectedDryRunHash: dryRunReport.dryRunHash,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setBanner({ type: "error", text: data?.error || "Could not apply legacy migration." });
        return;
      }
      setMigrationApplyResult(data);
      setBanner({
        type: "success",
        text: `Legacy identity migration applied safely to ${data.sqliteUpdated ?? 0} SQLite records${
          data.firestoreSyncedCount ? ` and ${data.firestoreSyncedCount} Firestore profiles` : ""
        }.`,
      });
      await loadOverview();
      await handleRunMigrationDryRun();
    } catch {
      setBanner({ type: "error", text: "Migration apply request failed." });
    } finally {
      setRunningMigration(false);
    }
  };

  const metrics = useMemo(() => {
    const pendingReferrals = referrals.filter((r) => r.status === "PENDING_PAYMENT").length;
    const activeReferrals = referrals.filter((r) => r.status === "ACTIVE" || r.status === "COMPLETED").length;
    const waitingPayouts = payouts.filter((p) => p.status === "REQUESTED" || p.status === "APPROVED");
    const waitingPayoutTotal = waitingPayouts.reduce((acc, p) => acc + Number(p.amount_ngn || 0), 0);
    const fraudFlags = auditLogs.filter((l) => String(l.action || "").includes("BLOCKED") || String(l.action || "").includes("FLAGGED")).length;
    return { pendingReferrals, activeReferrals, waitingCount: waitingPayouts.length, waitingPayoutTotal, fraudFlags };
  }, [referrals, payouts, auditLogs]);

  const filteredReferrals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return referrals.filter((r) => {
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (!q) return true;
      return `${r.referrer_handle} ${r.referrer_username || ""} ${r.referrer_code || ""} ${r.referrer_uid} ${r.referrer_name} ${r.referee_name} ${r.referee_email} ${r.program_type}`
        .toLowerCase()
        .includes(q);
    });
  }, [referrals, statusFilter, searchQuery]);

  const displayedMembers = useMemo(() => {
    const base = memberSearchResults !== null ? memberSearchResults : profiles;
    const q = searchQuery.trim().toLowerCase().replace(/^@+/, "");
    return base.filter((m) => {
      const isFlagged =
        Boolean(m.suspiciousDuplicate) ||
        m.migrationStatus === "AMBIGUOUS_REVIEW" ||
        m.migrationStatus === "UNRESOLVED" ||
        Boolean(m.usernameSetupRequired) ||
        !m.referralCode;
      if (memberFilter === "FLAGGED" && !isFlagged) return false;
      if (!q || memberSearchResults !== null) return true;
      return `${m.uid} ${m.username} ${m.referralCode} ${m.referredByUid || ""} ${m.fullName} ${m.email}`
        .toLowerCase()
        .includes(q);
    });
  }, [memberSearchResults, profiles, memberFilter, searchQuery]);

  const filteredAuditLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter((l) =>
      `${l.action} ${l.target_uid} ${l.detail}`.toLowerCase().includes(q)
    );
  }, [auditLogs, searchQuery]);

  if (!canManageReferrals) {
    return (
      <div className="bg-white border border-[#FECACA] rounded-2xl p-8 max-w-lg mx-auto text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-[#FEF2F2] text-[#991B1B] flex items-center justify-center mx-auto">
          <Lock size={22} />
        </div>
        <h2 className="text-xl font-bold text-[#212E61]">HR &amp; Finance Only</h2>
        <p className="text-sm text-[#475569]">
          Referral payout approvals and payment verifications are managed by HR &amp; Finance. Fraud audit logs are restricted strictly to Super Admin.
        </p>
        <Link to="/staff-portal" className="inline-block">
          <Button variant="outline" className="h-10 px-4 rounded-xl text-xs font-bold">
            Return to My Dashboard
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 font-sans text-[#263044]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
            Super Admin Control Center
          </p>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight mt-0.5">
            Referrals, Payouts &amp; Fraud Oversight
          </h2>
          <p className="text-xs sm:text-sm text-[#475569] mt-1">
            Confirm cleared payments before releasing commissions, process Naira bank payouts, and review handle or anti-fraud logs.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={loadOverview}
          disabled={loading}
          className="h-10 px-4 rounded-xl text-xs font-bold gap-1.5 shrink-0 whitespace-nowrap"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          <span>Refresh Data</span>
        </Button>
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
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 tabular-nums">
          <p className="text-xs font-semibold text-[#667085]">Pending Payment Check</p>
          <p className="text-2xl font-extrabold text-[#92400E] mt-1">{metrics.pendingReferrals}</p>
          <p className="text-xs text-[#667085] mt-0.5">Referrals awaiting cleared bill</p>
        </div>
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 tabular-nums">
          <p className="text-xs font-semibold text-[#667085]">Active &amp; Completed</p>
          <p className="text-2xl font-extrabold text-[#065F46] mt-1">{metrics.activeReferrals}</p>
          <p className="text-xs text-[#667085] mt-0.5">Verified earning referrals</p>
        </div>
        <div className="bg-[#212E61] text-white rounded-2xl p-5 tabular-nums">
          <p className="text-xs font-medium text-[#A3C7CF]">Payout Queue</p>
          <p className="text-2xl font-extrabold text-white mt-1">
            {formatNaira(metrics.waitingPayoutTotal)}
          </p>
          <p className="text-xs text-[#CEA663] mt-0.5">
            {metrics.waitingCount} bank transfer request(s)
          </p>
        </div>
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 tabular-nums">
          <p className="text-xs font-semibold text-[#667085]">Fraud Locks Triggered</p>
          <p className="text-2xl font-extrabold text-[#991B1B] mt-1">{metrics.fraudFlags}</p>
          <p className="text-xs text-[#667085] mt-0.5">Self-referral or bank alerts</p>
        </div>
      </div>

      {/* Tabs + Search Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#F1F5F9] border border-[#E6EAF0] rounded-xl w-fit">
          {(
            [
              { id: "referrals", label: `Attribution & Payments (${referrals.length})` },
              { id: "members", label: `Member Identities & Flags (${flaggedRecordsCount})` },
              { id: "payouts", label: `Payout Requests (${payouts.length})` },
              ...(isSuper ? [{ id: "audit", label: `Fraud & Handle Audit (${auditLogs.length})` }] : []),
              ...(isSuper ? [{ id: "migration", label: "Legacy Migration" }] : []),
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                "px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums min-h-[40px]",
                activeTab === tab.id
                  ? "bg-[#212E61] text-white"
                  : "text-[#475569] hover:text-[#212E61]"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSearchMembersApi();
          }}
          className="flex items-center gap-2 w-full lg:w-96"
        >
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#667085]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (!e.target.value.trim()) setMemberSearchResults(null);
              }}
              placeholder="Search UID, @username, VACS-XXXXXX..."
              className="w-full h-10 pl-9 pr-3.5 rounded-xl bg-white border border-[#E6EAF0] focus:border-[#212E61] text-xs font-medium outline-none"
            />
          </div>
          <Button
            type="submit"
            variant="outline"
            disabled={searchingMembers}
            className="h-10 px-3.5 rounded-xl text-xs font-bold shrink-0"
          >
            {searchingMembers ? "Finding..." : "Find"}
          </Button>
        </form>
      </div>

      {/* TAB 1: Pending Attribution & Payment Verification */}
      {activeTab === "referrals" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden space-y-0">
          <div className="px-5 py-3.5 bg-[#F7F8FA] border-b border-[#E6EAF0] flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-bold text-[#212E61]">
              Pending Attribution &amp; Payment Verification
            </p>
            <div className="flex flex-wrap items-center gap-1">
              {["ALL", "PENDING_PAYMENT", "ACTIVE", "COMPLETED", "VOIDED"].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap",
                    statusFilter === st
                      ? "bg-[#212E61] text-white"
                      : "bg-white border border-[#E6EAF0] text-[#475569]"
                  )}
                >
                  {st === "ALL" ? "All" : st.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left font-sans">
              <thead className="bg-[#FAFBFD] border-b border-[#E6EAF0] text-xs font-semibold text-[#667085] uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Referrer</th>
                  <th className="px-5 py-3.5">Referee</th>
                  <th className="px-5 py-3.5">Program &amp; Tier</th>
                  <th className="px-5 py-3.5">Cycles</th>
                  <th className="px-5 py-3.5 text-right">Earned</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0] text-xs">
                {filteredReferrals.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-[#667085]">
                      No referral records match this filter.
                    </td>
                  </tr>
                ) : (
                  filteredReferrals.map((r) => (
                    <tr key={r.id} className="hover:bg-[#F7F8FA]">
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-[#212E61]">{r.referrer_name || r.referrer_uid}</p>
                        <p className="font-mono text-[#667085]">
                          {r.referrer_code ? `${r.referrer_code} · ` : ""}
                          @{r.referrer_username || r.referrer_handle} · {r.referrer_role}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-[#263044]">{r.referee_name || "Pending Sign-Up"}</p>
                        <p className="text-[#667085]">
                          {r.referee_email || r.referee_phone || r.referee_uid}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-[#212E61]">{r.program_type}</p>
                        <p className="text-[#667085]">
                          {r.service_tier || "Course"} · {r.reward_mode}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 font-mono font-bold tabular-nums">
                        {r.cycles_paid}/{r.max_cycles}
                      </td>
                      <td className="px-5 py-3.5 text-right font-bold text-[#212E61] tabular-nums">
                        {formatNaira(r.total_earned_ngn)}
                      </td>
                      <td className="px-5 py-3.5 font-bold">
                        <span
                          className={
                            r.status === "ACTIVE" || r.status === "COMPLETED"
                              ? "text-[#065F46]"
                              : r.status === "VOIDED"
                              ? "text-[#991B1B]"
                              : "text-[#92400E]"
                          }
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {(r.status === "PENDING_PAYMENT" ||
                            (r.status === "ACTIVE" && Number(r.cycles_paid) < Number(r.max_cycles))) && (
                            <Button
                              type="button"
                              size="sm"
                              disabled={busyId === r.id}
                              onClick={() => {
                                setConfirmTarget(r);
                                setConfirmAmountInput(
                                  r.program_type === "ACADEMY" ? "35000" : "120000"
                                );
                              }}
                              className="h-9 px-3 rounded-lg text-xs font-bold"
                            >
                              {r.status === "PENDING_PAYMENT" ? "Confirm & Credit" : "Credit Renewal"}
                            </Button>
                          )}
                          {r.status !== "VOIDED" && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={busyId === r.id}
                              onClick={() => handleReferralAction(r.id, "VOID")}
                              className="h-9 px-3 rounded-lg text-xs font-bold text-[#991B1B] border-[#FECACA] hover:bg-[#FEF2F2]"
                            >
                              Void
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 1B: Member Identity Directory & Ambiguous/Flagged Lookup */}
      {activeTab === "members" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#F7F8FA] border-b border-[#E6EAF0] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users size={16} className="text-[#212E61]" />
              <p className="text-xs font-bold text-[#212E61]">
                Member UID, Username, Referral Code &amp; Attribution Inspector
              </p>
              {memberSearchResults !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setMemberSearchResults(null);
                  }}
                  className="text-[11px] font-bold text-[#86602B] underline cursor-pointer ml-2"
                >
                  Clear Search
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {(["ALL", "FLAGGED"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setMemberFilter(f)}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer",
                    memberFilter === f
                      ? "bg-[#212E61] text-white"
                      : "bg-white border border-[#E6EAF0] text-[#475569]"
                  )}
                >
                  {f === "ALL" ? `All Members (${profiles.length})` : `Flagged / Needs Review (${flaggedRecordsCount})`}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left font-sans">
              <thead className="bg-[#FAFBFD] border-b border-[#E6EAF0] text-xs font-semibold text-[#667085] uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Member &amp; UID</th>
                  <th className="px-5 py-3.5">Username</th>
                  <th className="px-5 py-3.5">Referral Code</th>
                  <th className="px-5 py-3.5">Referred By (UID)</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0] text-xs">
                {displayedMembers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-[#667085]">
                      No member records match this search or filter.
                    </td>
                  </tr>
                ) : (
                  displayedMembers.map((m) => (
                    <tr key={m.uid} className="hover:bg-[#F7F8FA]">
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-[#212E61]">{m.fullName || m.uid}</p>
                        <p className="font-mono text-[11px] text-[#667085]">{m.uid} · {m.role}</p>
                      </td>
                      <td className="px-5 py-3.5 font-mono">
                        <span className="font-bold text-[#212E61]">
                          {m.username ? `@${m.username}` : "-"}
                        </span>
                        {m.usernameSetupRequired && (
                          <span className="ml-1.5 text-[10px] font-bold text-[#92400E] bg-[#FEF3C7] px-1.5 py-0.5 rounded">
                            Setup Needed
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 font-mono font-bold text-[#212E61]">
                        {m.referralCode || <span className="text-[#991B1B]">Missing</span>}
                      </td>
                      <td className="px-5 py-3.5">
                        {m.referredByUid ? (
                          <div>
                            <p className="font-mono font-semibold text-[#212E61]">
                              {m.referrerUsername ? `@${m.referrerUsername}` : m.referredByCode || m.referredByUid}
                            </p>
                            <p className="font-mono text-[11px] text-[#667085]">UID: {m.referredByUid}</p>
                          </div>
                        ) : (
                          <span className="text-[#667085]">Direct / None</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 font-bold">
                        {m.suspiciousDuplicate || m.migrationStatus === "AMBIGUOUS_REVIEW" || m.migrationStatus === "UNRESOLVED" ? (
                          <span className="text-[#991B1B]">
                            {m.suspiciousDuplicate ? "DUPLICATE_FLAG" : m.migrationStatus}
                          </span>
                        ) : (
                          <span className="text-[#065F46]">{m.migrationStatus || "NATIVE"}</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenMemberInspector(m)}
                          className="h-8 px-3 rounded-lg text-xs font-bold gap-1"
                        >
                          <Eye size={13} />
                          <span>Inspect</span>
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Payout Withdrawal Requests */}
      {activeTab === "payouts" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#F7F8FA] border-b border-[#E6EAF0] flex items-center justify-between">
            <p className="text-xs font-bold text-[#212E61]">
              Payout Withdrawal Requests (Minimum ₦5,000)
            </p>
            <Wallet size={16} className="text-[#86602B]" />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left font-sans">
              <thead className="bg-[#FAFBFD] border-b border-[#E6EAF0] text-xs font-semibold text-[#667085] uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Referrer</th>
                  <th className="px-5 py-3.5">Nigerian Bank Details</th>
                  <th className="px-5 py-3.5 text-right">Amount</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Bank Reference</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0] text-xs">
                {payouts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-[#667085]">
                      No payout withdrawal requests yet.
                    </td>
                  </tr>
                ) : (
                  payouts.map((p) => (
                    <tr key={p.id} className="hover:bg-[#F7F8FA]">
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-[#212E61]">{p.user_name || p.user_uid}</p>
                        <p className="font-mono text-[#667085]">
                          @{p.user_handle || "member"} · {p.user_role || ""}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-[#263044]">{p.bank_name}</p>
                        <p className="font-mono text-[#475569] tabular-nums">
                          {p.account_number} · {p.account_name}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-right font-extrabold text-[#212E61] tabular-nums">
                        {formatNaira(p.amount_ngn)}
                      </td>
                      <td className="px-5 py-3.5 font-bold">
                        <span
                          className={
                            p.status === "PAID" || p.status === "APPROVED"
                              ? "text-[#065F46]"
                              : p.status === "REJECTED"
                              ? "text-[#991B1B]"
                              : "text-[#92400E]"
                          }
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-[#475569]">
                        {p.bank_reference || p.admin_note || "-"}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {p.status === "REQUESTED" && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={busyId === p.id}
                              onClick={() => handlePayoutAction(p.id, "APPROVE")}
                              className="h-9 px-3 rounded-lg text-xs font-bold"
                            >
                              Approve
                            </Button>
                          )}
                          {(p.status === "REQUESTED" || p.status === "APPROVED") && (
                            <>
                              <Button
                                type="button"
                                variant="gold"
                                size="sm"
                                disabled={busyId === p.id}
                                onClick={() => {
                                  setPayoutActionTarget({ payout: p, mode: "MARK_PAID" });
                                  setBankRefInput(`NIP-${Date.now().toString().slice(-6)}`);
                                  setAdminNoteInput("");
                                }}
                                className="h-9 px-3 rounded-lg text-xs font-bold"
                              >
                                Mark Paid
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={busyId === p.id}
                                onClick={() => {
                                  setPayoutActionTarget({ payout: p, mode: "REJECT" });
                                  setAdminNoteInput("");
                                }}
                                className="h-9 px-3 rounded-lg text-xs font-bold text-[#991B1B] border-[#FECACA] hover:bg-[#FEF2F2]"
                              >
                                Reject
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: Fraud & Handle Audit Log */}
      {activeTab === "audit" && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F7F8FA] border-b border-[#E6EAF0] flex items-center justify-between">
              <p className="text-xs font-bold text-[#212E61]">
                Fraud Prevention &amp; Handle Audit Log
              </p>
              <AlertTriangle size={16} className="text-[#86602B]" />
            </div>

            <div className="divide-y divide-[#E6EAF0] max-h-[420px] overflow-y-auto">
              {filteredAuditLogs.length === 0 ? (
                <p className="px-5 py-8 text-center text-xs text-[#667085]">
                  No audit events recorded yet.
                </p>
              ) : (
                filteredAuditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="font-bold text-[#212E61]">
                        {log.action}
                        <span className="text-[#667085] font-normal ml-2">
                          User: {log.target_uid}
                        </span>
                      </p>
                      <p className="text-[#475569]">{log.detail}</p>
                    </div>
                    <span className="text-[#667085] font-mono tabular-nums shrink-0">
                      {String(log.created_at_iso || "").slice(0, 19).replace("T", " ")}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F7F8FA] border-b border-[#E6EAF0] flex items-center justify-between">
              <p className="text-xs font-bold text-[#212E61]">
                Active Referral Handles &amp; Previous Aliases ({profiles.length})
              </p>
              <ShieldCheck size={16} className="text-[#065F46]" />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left font-sans">
                <thead className="bg-[#FAFBFD] border-b border-[#E6EAF0] text-xs font-semibold text-[#667085] uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-3">Member</th>
                    <th className="px-5 py-3">Active Handle</th>
                    <th className="px-5 py-3">Previous Aliases</th>
                    <th className="px-5 py-3 text-right">Clicks</th>
                    <th className="px-5 py-3 text-right">Cash Wallet</th>
                    <th className="px-5 py-3 text-right">Bill Credit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6EAF0] text-xs">
                  {profiles.map((p) => (
                    <tr key={p.uid}>
                      <td className="px-5 py-3">
                        <p className="font-bold text-[#212E61]">{p.fullName || p.uid}</p>
                        <p className="text-[#667085]">
                          {p.role} · {p.email}
                        </p>
                      </td>
                      <td className="px-5 py-3 font-mono font-bold text-[#212E61]">
                        @{p.username || p.referralHandle}
                        {p.referralCode ? (
                          <span className="block text-[11px] text-[#86602B]">{p.referralCode}</span>
                        ) : null}
                      </td>
                      <td className="px-5 py-3 font-mono text-[#667085]">
                        {p.previousHandles?.length > 0
                          ? p.previousHandles.map((h: string) => `@${h}`).join(", ")
                          : "-"}
                      </td>
                      <td className="px-5 py-3 text-right tabular-nums">{p.totalClicks}</td>
                      <td className="px-5 py-3 text-right font-bold tabular-nums">
                        {formatNaira(p.walletBalanceNgn)}
                      </td>
                      <td className="px-5 py-3 text-right font-bold tabular-nums">
                        {formatNaira(p.invoiceCreditBalanceNgn)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Super Admin Safe Legacy Migration (Dry-Run First) */}
      {activeTab === "migration" && isSuper && (
        <div className="space-y-5">
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                  Controlled Idempotent Identity &amp; Referral Migration
                </p>
                <h3 className="text-lg font-bold text-[#212E61]">
                  Legacy Member Repair &amp; Dry-Run Preview
                </h3>
                <p className="text-xs text-[#475569] mt-1">
                  Assigns unique VACS-XXXXXX referral codes, flags generic placeholder usernames, resolves unambiguous referrers to UID without guessing, and preserves a recovery snapshot.
                </p>
              </div>
              <Button
                type="button"
                onClick={handleRunMigrationDryRun}
                disabled={runningMigration}
                className="h-10 px-4 rounded-xl text-xs font-bold gap-1.5 shrink-0"
              >
                <Database size={14} />
                <span>{runningMigration ? "Scanning..." : "Run Dry-Run Preview"}</span>
              </Button>
            </div>

            <div className="p-3.5 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-xs text-[#92400E] font-medium">
              <strong>Backup Recommendation:</strong> Export a Firestore &amp; SQLite (vacs.db) snapshot before running live migration. Dry-Run makes zero database writes.
            </div>

            {dryRunReport && (
              <div className="space-y-4 pt-2">
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs tabular-nums">
                  {[
                    { label: "Total Records", val: dryRunReport.summary?.totalMembers ?? 0 },
                    { label: "Needs Update", val: dryRunReport.summary?.membersNeedingUpdate ?? 0 },
                    { label: "Temp Usernames", val: dryRunReport.summary?.temporaryUsernamesToAssign ?? 0 },
                    { label: "Codes Created", val: dryRunReport.summary?.referralCodesToGenerate ?? 0 },
                    { label: "UID Resolved", val: dryRunReport.summary?.referralsResolvedToUid ?? 0 },
                    { label: "Ambiguous", val: dryRunReport.summary?.ambiguousReferralsFlagged ?? 0 },
                    { label: "Unresolved", val: dryRunReport.summary?.unresolvedReferralsFlagged ?? 0 },
                  ].map((s) => (
                    <div key={s.label} className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                      <p className="text-[#667085] font-semibold">{s.label}</p>
                      <p className="text-lg font-extrabold text-[#212E61] mt-0.5">{s.val}</p>
                    </div>
                  ))}
                </div>

                <p className="text-[11px] font-mono text-[#667085]">
                  Dry-Run Hash: {dryRunReport.dryRunHash} · Firestore included: {dryRunReport.firestoreIncluded ? "Yes" : "SQLite only (Preview SA lacks IAM)"}
                </p>

                {Array.isArray(dryRunReport.items) && dryRunReport.items.filter((i: any) => i.action !== "ALREADY_MIGRATED").length > 0 ? (
                  <div className="overflow-x-auto border border-[#E6EAF0] rounded-xl max-h-80">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FAFBFD] border-b border-[#E6EAF0] font-semibold text-[#667085] uppercase">
                        <tr>
                          <th className="px-4 py-2.5">Member UID</th>
                          <th className="px-4 py-2.5">Current &rarr; Next Username</th>
                          <th className="px-4 py-2.5">Referral Code</th>
                          <th className="px-4 py-2.5">Referrer Resolution</th>
                          <th className="px-4 py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E6EAF0]">
                        {dryRunReport.items
                          .filter((i: any) => i.action !== "ALREADY_MIGRATED")
                          .map((i: any) => (
                            <tr key={i.uid}>
                              <td className="px-4 py-2.5 font-mono">{i.uid}</td>
                              <td className="px-4 py-2.5 font-mono">
                                <span className="text-[#667085]">{i.currentUsername || "(none)"}</span>
                                {" -> "}
                                <strong className="text-[#212E61]">@{i.nextUsername}</strong>
                              </td>
                              <td className="px-4 py-2.5 font-mono font-bold text-[#212E61]">
                                {i.nextReferralCode}
                              </td>
                              <td className="px-4 py-2.5 font-mono">
                                {i.nextReferredByUid || "-"}
                              </td>
                              <td className="px-4 py-2.5 font-bold">
                                <span
                                  className={
                                    i.migrationStatus === "AMBIGUOUS_REVIEW" ||
                                    i.migrationStatus === "UNRESOLVED"
                                      ? "text-[#991B1B]"
                                      : "text-[#065F46]"
                                  }
                                >
                                  {i.migrationStatus}
                                </span>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs font-semibold text-[#065F46] p-3 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0]">
                    All member accounts already have unique usernames and permanent referral codes.
                  </p>
                )}

                {Number(dryRunReport.summary?.membersNeedingUpdate || 0) > 0 && (
                  <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-3">
                    <label className="flex items-start gap-2 text-xs text-[#263044] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={confirmDryRunReviewed}
                        onChange={(e) => setConfirmDryRunReviewed(e.target.checked)}
                        className="mt-0.5 accent-[#212E61]"
                      />
                      <span>I have reviewed the dry-run summary, including ambiguous/unresolved counts.</span>
                    </label>
                    <label className="flex items-start gap-2 text-xs text-[#263044] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={confirmBackupTaken}
                        onChange={(e) => setConfirmBackupTaken(e.target.checked)}
                        className="mt-0.5 accent-[#212E61]"
                      />
                      <span>I confirm a Firestore &amp; SQLite backup snapshot has been saved before applying changes.</span>
                    </label>
                    <Button
                      type="button"
                      variant="gold"
                      disabled={runningMigration || !confirmDryRunReviewed || !confirmBackupTaken}
                      onClick={handleApplyMigration}
                      className="h-10 px-5 rounded-xl text-xs font-bold"
                    >
                      {runningMigration ? "Applying Migration..." : "Apply Idempotent Migration"}
                    </Button>
                  </div>
                )}

                {migrationApplyResult && (
                  <div className="p-3.5 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-xs text-[#065F46] font-semibold">
                    Applied to {migrationApplyResult.sqliteUpdated ?? 0} SQLite records
                    {migrationApplyResult.firestoreSyncedCount
                      ? ` and ${migrationApplyResult.firestoreSyncedCount} Firestore profiles`
                      : ""}
                    .
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Confirm Payment & Credit Referrer */}
      {confirmTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#212E61]/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E6EAF0] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                  Confirm Payment &amp; Credit
                </p>
                <h3 className="text-lg font-bold text-[#212E61]">
                  @{confirmTarget.referrer_handle} &rarr; {confirmTarget.referee_name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="w-9 h-9 rounded-lg border border-[#E6EAF0] flex items-center justify-center text-[#667085] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-2 text-xs text-[#475569]">
              <p>
                Enter the cleared {confirmTarget.program_type === "ACADEMY" ? "course tuition" : "monthly invoice"} Naira amount used to compute the referral reward.
              </p>
              <label className="block font-semibold text-[#212E61]">
                Cleared Payment Amount (₦)
              </label>
              <input
                type="number"
                min={1000}
                step={500}
                value={confirmAmountInput}
                onChange={(e) => setConfirmAmountInput(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-sm font-bold text-[#212E61] tabular-nums outline-none"
              />
            </div>

            <div className="flex gap-2.5 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmTarget(null)}
                className="flex-1 h-11 rounded-xl text-xs font-bold"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="gold"
                disabled={busyId === confirmTarget.id}
                onClick={() =>
                  handleReferralAction(
                    confirmTarget.id,
                    "CONFIRM_PAYMENT",
                    Number(confirmAmountInput || 0)
                  )
                }
                className="flex-1 h-11 rounded-xl text-xs font-bold"
              >
                Confirm &amp; Credit
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Payout Mark Paid / Reject */}
      {payoutActionTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#212E61]/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E6EAF0] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                  {payoutActionTarget.mode === "MARK_PAID" ? "Record Bank Transfer" : "Reject Payout Request"}
                </p>
                <h3 className="text-lg font-bold text-[#212E61]">
                  {formatNaira(payoutActionTarget.payout.amount_ngn)} to{" "}
                  {payoutActionTarget.payout.account_name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPayoutActionTarget(null)}
                className="w-9 h-9 rounded-lg border border-[#E6EAF0] flex items-center justify-center text-[#667085] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {payoutActionTarget.mode === "MARK_PAID" && (
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Bank Transfer / NIP Session Reference *
                </label>
                <input
                  type="text"
                  value={bankRefInput}
                  onChange={(e) => setBankRefInput(e.target.value)}
                  placeholder="e.g. UBA-NIP-20261212-8841"
                  required
                  className="w-full h-11 px-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-sm font-mono font-bold text-[#212E61] outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                {payoutActionTarget.mode === "MARK_PAID" ? "Note (Optional)" : "Reason for Rejection *"}
              </label>
              <input
                type="text"
                value={adminNoteInput}
                onChange={(e) => setAdminNoteInput(e.target.value)}
                placeholder={
                  payoutActionTarget.mode === "MARK_PAID"
                    ? "e.g. Sent via UBA corporate account"
                    : "e.g. Account name mismatch — funds returned to wallet"
                }
                className="w-full h-11 px-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-sm font-medium text-[#212E61] outline-none"
              />
            </div>

            <div className="flex gap-2.5 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPayoutActionTarget(null)}
                className="flex-1 h-11 rounded-xl text-xs font-bold"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant={payoutActionTarget.mode === "MARK_PAID" ? "gold" : "primary"}
                disabled={
                  busyId === payoutActionTarget.payout.id ||
                  (payoutActionTarget.mode === "MARK_PAID" && !bankRefInput.trim())
                }
                onClick={() =>
                  handlePayoutAction(
                    payoutActionTarget.payout.id,
                    payoutActionTarget.mode,
                    bankRefInput.trim(),
                    adminNoteInput.trim()
                  )
                }
                className="flex-1 h-11 rounded-xl text-xs font-bold"
              >
                {payoutActionTarget.mode === "MARK_PAID" ? "Confirm Paid" : "Reject & Refund"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Member Identity & Referral History Inspector */}
      {inspectedMember && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#212E61]/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E6EAF0] rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                  Member Identity &amp; Attribution Record
                </p>
                <h3 className="text-lg font-bold text-[#212E61]">
                  {inspectedMember.fullName || inspectedMember.uid}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectedMember(null)}
                className="w-9 h-9 rounded-lg border border-[#E6EAF0] flex items-center justify-center text-[#667085] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                <p className="text-[#667085] font-semibold">Firebase UID (Primary Key)</p>
                <p className="font-mono font-bold text-[#212E61] break-all mt-0.5">
                  {inspectedMember.uid}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                <p className="text-[#667085] font-semibold">Permanent Referral Code</p>
                <p className="font-mono font-bold text-[#212E61] mt-0.5">
                  {inspectedMember.referralCode || "Missing"}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                <p className="text-[#667085] font-semibold">Unique Username</p>
                <p className="font-mono font-bold text-[#212E61] mt-0.5">
                  {inspectedMember.username ? `@${inspectedMember.username}` : "Unset"}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                <p className="text-[#667085] font-semibold">Referred By UID</p>
                <p className="font-mono font-bold text-[#212E61] break-all mt-0.5">
                  {inspectedMember.referredByUid || "None"}
                </p>
                {inspectedMember.referrerInfo?.username && (
                  <p className="text-[#475569] mt-0.5">
                    @{inspectedMember.referrerInfo.username} ({inspectedMember.referrerInfo.referralCode || ""})
                  </p>
                )}
              </div>
            </div>

            {Array.isArray(inspectedMember.downstreamReferrals) && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#212E61]">
                  Downstream Referrals ({inspectedMember.downstreamReferrals.length})
                </p>
                {inspectedMember.downstreamReferrals.length === 0 ? (
                  <p className="text-xs text-[#667085]">No downstream referrals recorded.</p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {inspectedMember.downstreamReferrals.map((dr: any) => (
                      <div
                        key={dr.id}
                        className="p-2.5 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between text-xs"
                      >
                        <div>
                          <p className="font-bold text-[#212E61]">
                            {dr.referee_masked_name || dr.referee_uid}
                          </p>
                          <p className="text-[11px] text-[#667085]">
                            {dr.program_type} · {String(dr.created_at_iso || "").slice(0, 10)}
                          </p>
                        </div>
                        <span className="font-bold text-[#065F46]">{dr.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
