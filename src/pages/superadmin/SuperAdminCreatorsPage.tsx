import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { RefreshCw, Plus, CheckCircle, AlertCircle, ArrowRight, Megaphone } from "lucide-react";
import { getAuthenticatedHeaders } from "../../lib/rbac";
import { Button } from "../../components/ui/Button";

const formatNaira = (n: number) => `₦${Math.round(Number(n || 0)).toLocaleString("en-NG")}`;

export default function SuperAdminCreatorsPage({ user }: { user?: any }) {
  const [creators, setCreators] = useState<any[]>([]);
  const [cohorts, setCohorts] = useState<any[]>([]);
  const [statements, setStatements] = useState<any[]>([]);
  const [outreachSummary, setOutreachSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Creator form
  const [cEmail, setCEmail] = useState("");
  const [cName, setCName] = useState("");
  const [cHandle, setCHandle] = useState("");
  const [cPlatform, setCPlatform] = useState("TikTok / Instagram");
  const [cRate, setCRate] = useState<number>(8);
  const [cVideos15, setCVideos15] = useState<number>(0);
  const [cVideos30, setCVideos30] = useState<number>(0);
  const [cViews, setCViews] = useState<number>(0);
  const [cEnquiries, setCEnquiries] = useState<number>(0);
  const [cConversions, setCConversions] = useState<number>(0);
  const [cBreaches, setCBreaches] = useState<number>(0);
  const [cScholarship, setCScholarship] = useState("LOCKED");
  const [cBank, setCBank] = useState("");
  const [cAcctNum, setCAcctNum] = useState("");
  const [cAcctName, setCAcctName] = useState("");
  const [editingUid, setEditingUid] = useState<string>("");

  // Statement quick form
  const [sCreatorUid, setSCreatorUid] = useState("");
  const [sCohortId, setSCohortId] = useState("");
  const [sStatus, setSStatus] = useState("ESTIMATED");
  const [sBankRef, setSBankRef] = useState("");
  const [sNote, setSNote] = useState("");

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const headers = await getAuthenticatedHeaders();
      const res = await fetch("/api/superadmin/creators/overview", { headers });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        throw new Error(data?.error || "Could not load Creator Program overview.");
      }
      setCreators(data.creators || []);
      setCohorts(data.cohorts || []);
      setStatements(data.statements || []);
      setOutreachSummary(data.outreachSummary || null);
      if (!sCohortId && data.cohorts?.length > 0) setSCohortId(data.cohorts[0].id);
      if (!sCreatorUid && data.creators?.length > 0) setSCreatorUid(data.creators[0].uid);
    } catch (err: any) {
      setBanner({ type: "error", text: err?.message || "Failed to load creator program data." });
    } finally {
      setLoading(false);
    }
  }, [sCohortId, sCreatorUid]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleEditCreator = (p: any) => {
    setEditingUid(p.uid);
    setCEmail(p.email || "");
    setCName(p.fullName || "");
    setCHandle(p.socialHandle || "");
    setCPlatform(p.platform || "TikTok / Instagram");
    setCRate(Number(p.commissionRatePct || 8));
    setCVideos15(Number(p.videosFirst15Days || 0));
    setCVideos30(Number(p.videosTotal30Days || 0));
    setCViews(Number(p.cumulativeViews || 0));
    setCEnquiries(Number(p.qualifiedEnquiries || 0));
    setCConversions(Number(p.paidEnrollmentsAttributed || 0));
    setCBreaches(Number(p.complianceBreaches || 0));
    setCScholarship(p.scholarshipSeatStatus || "LOCKED");
    setCBank(p.bankName || "");
    setCAcctNum(p.accountNumber || "");
    setCAcctName(p.accountName || "");
  };

  const resetCreatorForm = () => {
    setEditingUid("");
    setCEmail("");
    setCName("");
    setCHandle("");
    setCPlatform("TikTok / Instagram");
    setCRate(8);
    setCVideos15(0);
    setCVideos30(0);
    setCViews(0);
    setCEnquiries(0);
    setCConversions(0);
    setCBreaches(0);
    setCScholarship("LOCKED");
    setCBank("");
    setCAcctNum("");
    setCAcctName("");
  };

  const handleSaveCreator = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      const headers = await getAuthenticatedHeaders();
      const res = await fetch("/api/superadmin/creators/profile", {
        method: "POST",
        headers,
        body: JSON.stringify({
          uid: editingUid || undefined,
          email: cEmail,
          fullName: cName,
          socialHandle: cHandle,
          platform: cPlatform,
          commissionRatePct: cRate,
          videosFirst15Days: cVideos15,
          videosTotal30Days: cVideos30,
          cumulativeViews: cViews,
          qualifiedEnquiries: cEnquiries,
          paidEnrollmentsAttributed: cConversions,
          complianceBreaches: cBreaches,
          scholarshipSeatStatus: cScholarship,
          bankName: cBank,
          accountNumber: cAcctNum,
          accountName: cAcctName,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "Could not save creator profile.");
      setBanner({ type: "success", text: `Saved creator partner ${cName} (${cRate}% rate).` });
      resetCreatorForm();
      await loadOverview();
    } catch (err: any) {
      setBanner({ type: "error", text: err?.message || "Save failed." });
    } finally {
      setSaving(false);
    }
  };

  const handleSyncLiveTuition = async (cohortId: string) => {
    setSaving(true);
    setBanner(null);
    try {
      const headers = await getAuthenticatedHeaders();
      const res = await fetch("/api/superadmin/creators/sync-live-tuition", {
        method: "POST",
        headers,
        body: JSON.stringify({ cohortId }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "Sync failed.");
      setBanner({
        type: "success",
        text: `Synced live paid public E-Academy tuition into ${data?.cohort?.cohortName || cohortId}. Internal staff & staff-referred enrollments excluded.`,
      });
      await loadOverview();
    } catch (err: any) {
      setBanner({ type: "error", text: err?.message || "Sync failed." });
    } finally {
      setSaving(false);
    }
  };

  const handleIssueStatement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sCreatorUid || !sCohortId) return;
    setSaving(true);
    setBanner(null);
    try {
      const headers = await getAuthenticatedHeaders();
      const res = await fetch("/api/superadmin/creators/statements", {
        method: "POST",
        headers,
        body: JSON.stringify({
          creatorUid: sCreatorUid,
          cohortId: sCohortId,
          status: sStatus,
          bankReference: sBankRef,
          deductionsNote: sNote,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "Could not issue statement.");
      setBanner({ type: "success", text: "Payout statement saved and visible in creator read-only portal." });
      setSBankRef("");
      setSNote("");
      await loadOverview();
    } catch (err: any) {
      setBanner({ type: "error", text: err?.message || "Statement save failed." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#212E61]">Content Creator Program</h1>
          <p className="text-sm text-[#667085] mt-1">
            Manage creator partners, 8% / 15% commission tiers, 15-day gate checks, and cohort statements. Creator login URL: <span className="font-mono font-semibold text-[#212E61]">/login/creator</span>
          </p>
        </div>
        <button
          type="button"
          onClick={loadOverview}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl border border-[#E6EAF0] bg-white text-xs font-semibold text-[#212E61] cursor-pointer"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          <span>Refresh</span>
        </button>
      </div>

      {banner && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            banner.type === "success"
              ? "bg-[#EEF6F6] border-[#A3C7CF] text-[#212E61]"
              : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
          }`}
        >
          {banner.type === "success" ? <CheckCircle size={15} /> : <AlertCircle size={15} />}
          <span>{banner.text}</span>
        </div>
      )}

      {/* CRM Creator Outreach Register Summary */}
      {outreachSummary && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#EEF6F6] text-[#0F4C5C] flex items-center justify-center shrink-0">
                <Megaphone size={17} />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#212E61]">CRM Creator Outreach Pipeline</h2>
                <p className="text-xs text-[#667085]">
                  Batches 1–3 prospect register merged into CRM (separate from family client pipeline)
                </p>
              </div>
            </div>
            <Link
              to="/admin/superadmin/crm?tab=creators"
              className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold shrink-0"
            >
              <span>Open Creator Outreach CRM</span>
              <ArrowRight size={14} />
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
            <div className="bg-[#F7F8FA] rounded-xl p-3">
              <p className="text-[#667085]">Active Prospects</p>
              <p className="text-lg font-bold text-[#212E61] tabular-nums">{outreachSummary.totalActiveProspects}</p>
            </div>
            <div className="bg-[#F7F8FA] rounded-xl p-3">
              <p className="text-[#667085]">Batch 1 Priority</p>
              <p className="text-lg font-bold text-[#212E61] tabular-nums">{outreachSummary.batch1Count}</p>
            </div>
            <div className="bg-[#F7F8FA] rounded-xl p-3">
              <p className="text-[#667085]">Batch 2 / 3</p>
              <p className="text-lg font-bold text-[#212E61] tabular-nums">
                {outreachSummary.batch2Count} / {outreachSummary.batch3Count}
              </p>
            </div>
            <div className="bg-[#F7F8FA] rounded-xl p-3">
              <p className="text-[#667085]">Contacted</p>
              <p className="text-lg font-bold text-[#1D4ED8] tabular-nums">{outreachSummary.contactedCount}</p>
            </div>
            <div className="bg-[#F7F8FA] rounded-xl p-3">
              <p className="text-[#667085]">Interested</p>
              <p className="text-lg font-bold text-[#86602B] tabular-nums">{outreachSummary.interestedCount}</p>
            </div>
            <div className="bg-[#F7F8FA] rounded-xl p-3">
              <p className="text-[#667085]">Accepted (8%)</p>
              <p className="text-lg font-bold text-[#065F46] tabular-nums">{outreachSummary.commissionAcceptedCount}</p>
            </div>
            <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3">
              <p className="text-[#991B1B]">Excluded Guard</p>
              <p className="text-lg font-bold text-[#991B1B] tabular-nums">{outreachSummary.excludedCount}</p>
            </div>
          </div>
        </div>
      )}

      {/* Active Cohorts + Live Tuition Sync */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#212E61]">E-Academy Cohorts</h2>
          <span className="text-xs text-[#667085]">Excludes staff &amp; staff-referred tuition automatically</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {cohorts.map((c) => (
            <div key={c.id} className="border border-[#E6EAF0] rounded-xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold text-[#212E61]">{c.cohortName}</p>
                  <p className="text-xs text-[#667085]">
                    {c.cohortTag} · {c.windowStart} to {c.windowEnd} · {c.status}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={saving}
                  onClick={() => handleSyncLiveTuition(c.id)}
                  className="rounded-lg text-xs"
                >
                  Sync Live Tuition
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-[#F7F8FA] rounded-lg p-2.5">
                  <p className="text-[#667085]">Net Collected Tuition</p>
                  <p className="font-bold text-[#212E61] tabular-nums">{formatNaira(c.netCollectedTuitionNgn)}</p>
                </div>
                <div className="bg-[#F7F8FA] rounded-lg p-2.5">
                  <p className="text-[#667085]">Paid Public Students</p>
                  <p className="font-bold text-[#212E61] tabular-nums">{c.publicPaidStudentsCount}</p>
                </div>
                <div className="bg-[#F7F8FA] rounded-lg p-2.5">
                  <p className="text-[#667085]">Excluded Staff Tuition</p>
                  <p className="font-semibold text-[#667085] tabular-nums">{formatNaira(c.excludedStaffTuitionNgn)}</p>
                </div>
                <div className="bg-[#F7F8FA] rounded-lg p-2.5">
                  <p className="text-[#667085]">Excluded Staff-Referred</p>
                  <p className="font-semibold text-[#667085] tabular-nums">{formatNaira(c.excludedStaffReferralTuitionNgn)}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Add / Update Creator Partner Form */}
      <form onSubmit={handleSaveCreator} className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#212E61]">
            {editingUid ? "Edit Content Creator Partner" : "Add Content Creator Partner"}
          </h2>
          {editingUid && (
            <button type="button" onClick={resetCreatorForm} className="text-xs font-semibold text-[#667085] underline cursor-pointer">
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-semibold text-[#667085]">Full / Legal Name *</span>
            <input required value={cName} onChange={(e) => setCName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#667085]">Login Email *</span>
            <input required type="email" value={cEmail} onChange={(e) => setCEmail(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#667085]">Social Handle</span>
            <input value={cHandle} onChange={(e) => setCHandle(e.target.value)} placeholder="@handle" className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#667085]">Commission Rate</span>
            <select value={cRate} onChange={(e) => setCRate(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white">
              <option value={8}>8% Baseline (90 days)</option>
              <option value={15}>15% Lead Partner (12 mo)</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#667085]">Videos (First 15d)</span>
            <input type="number" min={0} value={cVideos15} onChange={(e) => setCVideos15(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#667085]">Videos (30d Total)</span>
            <input type="number" min={0} value={cVideos30} onChange={(e) => setCVideos30(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#667085]">Cumulative Views</span>
            <input type="number" min={0} value={cViews} onChange={(e) => setCViews(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#667085]">Qualified Enquiries</span>
            <input type="number" min={0} value={cEnquiries} onChange={(e) => setCEnquiries(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#667085]">Paid Enrollments</span>
            <input type="number" min={0} value={cConversions} onChange={(e) => setCConversions(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#667085]">Compliance Breaches</span>
            <input type="number" min={0} value={cBreaches} onChange={(e) => setCBreaches(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#667085]">Scholarship Seat (₦250k)</span>
            <select value={cScholarship} onChange={(e) => setCScholarship(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white">
              <option value="LOCKED">Locked</option>
              <option value="UNLOCKED">Unlocked</option>
              <option value="REDEEMED">Redeemed</option>
              <option value="VOIDED">Voided</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#667085]">Platform</span>
            <input value={cPlatform} onChange={(e) => setCPlatform(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#667085]">Bank Name</span>
            <input value={cBank} onChange={(e) => setCBank(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#667085]">Account Number</span>
            <input value={cAcctNum} onChange={(e) => setCAcctNum(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]" />
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="font-semibold text-[#667085]">Account Name</span>
            <input value={cAcctName} onChange={(e) => setCAcctName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]" />
          </label>
        </div>

        <Button type="submit" disabled={saving} className="rounded-xl gap-1.5">
          <Plus size={15} />
          <span>{saving ? "Saving..." : editingUid ? "Update Creator Partner" : "Save Creator Partner"}</span>
        </Button>
      </form>

      {/* Creators Table */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-[#E6EAF0]">
          <h2 className="text-base font-bold text-[#212E61]">Registered Creator Partners ({creators.length})</h2>
        </div>
        {creators.length === 0 ? (
          <p className="p-8 text-center text-xs text-[#667085]">No creator partners registered yet. Add one above to grant read-only portal access.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F7F8FA] text-[#667085] border-b border-[#E6EAF0]">
                <tr>
                  <th className="px-4 py-3">Partner</th>
                  <th className="px-4 py-3">Rate</th>
                  <th className="px-4 py-3">15d Gate</th>
                  <th className="px-4 py-3">Scholarship</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {creators.map((p) => (
                  <tr key={p.uid}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#212E61]">{p.fullName}</p>
                      <p className="text-[#667085]">{p.email} {p.socialHandle ? `· ${p.socialHandle}` : ""}</p>
                    </td>
                    <td className="px-4 py-3 font-bold tabular-nums">{p.commissionRatePct}%</td>
                    <td className="px-4 py-3">
                      {p.performanceGate?.gatePassed ? "Passed (Eligible 15%)" : `${p.videosFirst15Days}/2 vid · ${p.cumulativeViews.toLocaleString()} views · ${p.paidEnrollmentsAttributed}/2 paid`}
                    </td>
                    <td className="px-4 py-3">{p.scholarshipSeatStatus}</td>
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => handleEditCreator(p)} className="text-[#212E61] font-semibold underline cursor-pointer">
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Issue Statement Form */}
      {creators.length > 0 && cohorts.length > 0 && (
        <form onSubmit={handleIssueStatement} className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-[#212E61]">Issue / Update Payout Statement</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <select value={sCreatorUid} onChange={(e) => setSCreatorUid(e.target.value)} className="h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white">
              {creators.map((p) => (
                <option key={p.uid} value={p.uid}>{p.fullName}</option>
              ))}
            </select>
            <select value={sCohortId} onChange={(e) => setSCohortId(e.target.value)} className="h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white">
              {cohorts.map((c) => (
                <option key={c.id} value={c.id}>{c.cohortName}</option>
              ))}
            </select>
            <select value={sStatus} onChange={(e) => setSStatus(e.target.value)} className="h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white">
              <option value="ESTIMATED">Estimated</option>
              <option value="RECONCILED">Reconciled</option>
              <option value="PAID">Paid</option>
            </select>
            <input value={sBankRef} onChange={(e) => setSBankRef(e.target.value)} placeholder="Bank reference" className="h-10 px-3 rounded-lg border border-[#CBD5E1]" />
            <input value={sNote} onChange={(e) => setSNote(e.target.value)} placeholder="Deductions note" className="h-10 px-3 rounded-lg border border-[#CBD5E1]" />
          </div>
          <Button type="submit" disabled={saving} className="rounded-xl">
            Issue Statement
          </Button>
          {statements.length > 0 && (
            <p className="text-xs text-[#667085] pt-1">
              {statements.length} statement{statements.length === 1 ? "" : "s"} issued. Creators view them read-only under Payout Statements.
            </p>
          )}
        </form>
      )}
    </div>
  );
}
