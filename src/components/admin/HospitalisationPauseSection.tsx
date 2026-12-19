import React, { useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileCheck,
  HeartPulse,
  Plus,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import { doc, setDoc } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { getAuthenticatedHeaders } from "../../lib/rbac";
import { cn } from "../../lib/utils";
import { Button } from "../ui/Button";
import { formatNaira, DEFAULT_RATE_CARD } from "../../lib/vacsTypes";
import { formatWatDateTime } from "../../lib/nigeriaTime";
import type { HospitalisationCaseRecord } from "../../lib/portalTypes";

const FINANCIAL_STATUS_META: Record<
  HospitalisationCaseRecord["financialStatus"],
  { label: string; cls: string }
> = {
  CALCULATED: {
    label: "Calculated (Awaiting Verification)",
    cls: "bg-[#F7F8FA] text-[#475569] border-[#E6EAF0]",
  },
  PENDING_APPROVAL: {
    label: "Pending Authorised Approval",
    cls: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
  },
  APPROVED: {
    label: "Approved Amount",
    cls: "bg-[#DBEAFE] text-[#1E40AF] border-[#BFDBFE]",
  },
  RETENTION_PAID: {
    label: "Caregiver Retention Payment Completed",
    cls: "bg-[#CCFBF1] text-[#0F766E] border-[#99F6E4]",
  },
  CREDIT_APPLIED: {
    label: "Client Credit Available",
    cls: "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]",
  },
  REFUND_REQUESTED: {
    label: "Refund Requested",
    cls: "bg-[#FFF7ED] text-[#9A3412] border-[#FED7AA]",
  },
  REFUND_COMPLETED: {
    label: "Refund Completed",
    cls: "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]",
  },
};

export default function HospitalisationPauseSection({
  user,
  isSuper,
  clients,
  agreements,
  cases,
  onRefresh,
}: {
  user: any;
  isSuper: boolean;
  clients: any[];
  agreements: any[];
  cases: HospitalisationCaseRecord[];
  onRefresh: () => void;
}) {
  const [showNewModal, setShowNewModal] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState("");
  const [hospitalName, setHospitalName] = useState("");
  const [reportedDate, setReportedDate] = useState(new Date().toISOString().slice(0, 10));
  const [admissionDate, setAdmissionDate] = useState(new Date().toISOString().slice(0, 10));
  const [pauseEffectiveDate, setPauseEffectiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [billingPauseEnabled, setBillingPauseEnabled] = useState(true);
  const [caregiverRetentionPct, setCaregiverRetentionPct] = useState("25");
  const [unusedDays, setUnusedDays] = useState("14");
  const [baseMonthlyAmountNgn, setBaseMonthlyAmountNgn] = useState("140000");
  const [settlementType, setSettlementType] = useState<"CLIENT_CREDIT" | "REFUND_REQUESTED">("CLIENT_CREDIT");
  const [supportingNotes, setSupportingNotes] = useState("");
  const [selectedAgreementId, setSelectedAgreementId] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyCaseId, setBusyCaseId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const isFinanceAuthorised =
    isSuper ||
    String(user?.role || "").toUpperCase() === "HR" ||
    String(user?.role || "").toUpperCase() === "SUPERADMIN";

  const handleSelectClient = (clientId: string) => {
    setSelectedClientId(clientId);
    const c = clients.find((x) => x.id === clientId);
    if (c) {
      const tierId = (c.serviceTier || c.tier || "TIER_2") as keyof typeof DEFAULT_RATE_CARD.tiers;
      const tierCfg = DEFAULT_RATE_CARD.tiers[tierId];
      if (tierCfg?.baseMonthlyNgn) {
        setBaseMonthlyAmountNgn(String(tierCfg.baseMonthlyNgn));
      }
      const matchedAgr = agreements.find((a) => a.clientId === c.id || a.clientId === c.familyManagerUid);
      if (matchedAgr) setSelectedAgreementId(matchedAgr.id);
    }
  };

  const previewProrated = Math.round(
    (Math.max(0, Number(baseMonthlyAmountNgn || 0)) / 30) *
      Math.min(31, Math.max(0, Number(unusedDays || 0)))
  );
  const previewRetPct = Math.min(100, Math.max(0, Number(caregiverRetentionPct || 0)));
  const previewRetention = Math.round((previewProrated * previewRetPct) / 100);
  const previewCredit = Math.max(0, previewProrated - previewRetention);

  const handleCreateCase = async (e: FormEvent) => {
    e.preventDefault();
    const client = clients.find((c) => c.id === selectedClientId);
    if (!client) return;
    setSaving(true);
    setFeedback(null);
    try {
      const headers = await getAuthenticatedHeaders();
      const agr = agreements.find((a) => a.id === selectedAgreementId);
      const res = await fetch("/api/hospitalisation-cases", {
        method: "POST",
        headers,
        body: JSON.stringify({
          clientId: client.id,
          beneficiaryId: client.id,
          clientName: client.fullName || client.name,
          familyManagerUid: client.familyManagerUid || client.uid || "",
          caregiverId: client.assignedCaregiverId || "",
          caregiverName: client.assignedCaregiverName || "",
          agreementId: agr?.id || "",
          agreementRef: agr?.agreementRef || agr?.id || "",
          reportedDate,
          admissionDate,
          pauseEffectiveDate,
          billingPauseEnabled,
          caregiverRetentionPct: previewRetPct,
          baseMonthlyAmountNgn: Number(baseMonthlyAmountNgn || 0),
          unusedDays: Number(unusedDays || 0),
          settlementType,
          hospitalName: hospitalName.trim(),
          supportingNotes: supportingNotes.trim(),
          branchId: client.branchId || "owerri",
          state: client.state || "Imo State",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not create hospitalisation case.");
      if (data.caseRecord?.id) {
        await setDoc(doc(db, "hospitalisation_cases", data.caseRecord.id), data.caseRecord, {
          merge: true,
        }).catch(() => {});
      }
      setShowNewModal(false);
      setHospitalName("");
      setSupportingNotes("");
      setFeedback({
        type: "ok",
        text: `Case ${data.caseRecord?.caseNumber || ""} recorded. Verification and authorised approval are required before any financial settlement.`,
      });
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Failed to record hospitalisation." });
    } finally {
      setSaving(false);
    }
  };

  const handleCaseAction = async (
    c: HospitalisationCaseRecord,
    action: string,
    extra: Record<string, any> = {}
  ) => {
    setBusyCaseId(c.id);
    setFeedback(null);
    try {
      const headers = await getAuthenticatedHeaders();
      const res = await fetch(`/api/hospitalisation-cases/${encodeURIComponent(c.id)}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ action, ...extra }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Action failed.");
      if (data.caseRecord?.id) {
        await setDoc(doc(db, "hospitalisation_cases", data.caseRecord.id), data.caseRecord, {
          merge: true,
        }).catch(() => {});
      }
      setFeedback({
        type: "ok",
        text: `Updated ${c.caseNumber} (${c.clientName}): ${action.replace(/_/g, " ").toLowerCase()}.`,
      });
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Could not update case." });
    } finally {
      setBusyCaseId(null);
    }
  };

  return (
    <section className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E6EAF0] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <HeartPulse size={20} className="text-[#86602B]" />
            <h3 className="text-lg font-bold text-[#212E61] tracking-tight uppercase">
              HOSPITALISATION &amp; TEMPORARY SERVICE PAUSE
            </h3>
          </div>
          <p className="text-xs sm:text-sm text-[#667085]">
            Individual case workflow for hospital admissions, configurable service agreement retention terms, verified billing pauses, client credits, and service resumption.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => setShowNewModal(true)}
          className="h-10 px-4 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-bold gap-2 shrink-0"
        >
          <Plus size={15} />
          <span>Record Hospitalisation Case</span>
        </Button>
      </div>

      {feedback && (
        <div
          className={cn(
            "p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3",
            feedback.type === "ok"
              ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {cases.length === 0 ? (
        <div className="p-10 rounded-xl bg-[#F7F8FA] border border-dashed border-[#E6EAF0] text-center space-y-2">
          <p className="text-sm font-bold text-[#212E61]">No active hospitalisation pause cases</p>
          <p className="text-xs text-[#667085] max-w-lg mx-auto">
            When a care recipient is admitted to a hospital, record the event here to verify the admission, review the signed service agreement, calculate any configurable retention or credit terms, and submit for authorised approval.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {cases.map((c) => {
            const finMeta = FINANCIAL_STATUS_META[c.financialStatus] || FINANCIAL_STATUS_META.CALCULATED;
            const isBusy = busyCaseId === c.id;
            return (
              <div
                key={c.id}
                className="rounded-2xl border border-[#E6EAF0] bg-[#F7F8FA]/60 p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-[#86602B]">{c.caseNumber}</span>
                      <h4 className="text-base font-bold text-[#212E61]">{c.clientName}</h4>
                      <span
                        className={cn(
                          "px-2.5 py-0.5 rounded-full border text-[11px] font-semibold",
                          c.verificationStatus === "VERIFIED"
                            ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                            : c.verificationStatus === "REJECTED"
                            ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                            : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                        )}
                      >
                        Event: {c.verificationStatus}
                      </span>
                      <span className={cn("px-2.5 py-0.5 rounded-full border text-[11px] font-semibold", finMeta.cls)}>
                        {finMeta.label}
                      </span>
                      {c.status === "RESUMED" && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#EEF6F6] text-[#0F4C5C] border border-[#A3C7CF] text-[11px] font-semibold">
                          Resumed ({c.resumptionDate})
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#667085] mt-1">
                      Hospital: <strong className="text-[#263044]">{c.hospitalName || "Not specified"}</strong> ·
                      Reported: {c.reportedDate} · Pause Effective:{" "}
                      {c.billingPauseEnabled ? c.pauseEffectiveDate : "Billing not paused"}
                      {c.agreementRef ? ` · Agreement: ${c.agreementRef}` : ""}
                    </p>
                  </div>
                </div>

                {/* Transparent Contractual Breakdown */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 bg-white p-4 rounded-xl border border-[#E6EAF0] text-xs">
                  <div>
                    <p className="text-[#667085]">Prorated Unused Period ({c.unusedDays} days)</p>
                    <p className="text-sm font-bold text-[#212E61] mt-0.5 tabular-nums">
                      {formatNaira(c.proratedUnusedAmountNgn)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#667085]">Caregiver Retention ({c.caregiverRetentionPct}%)</p>
                    <p className="text-sm font-bold text-[#212E61] mt-0.5 tabular-nums">
                      {formatNaira(c.calculatedCaregiverRetentionNgn)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#667085]">
                      {c.settlementType === "REFUND_REQUESTED"
                        ? `Refundable Amount (${c.clientCreditOrRefundPct}%)`
                        : `Client Credit (${c.clientCreditOrRefundPct}%)`}
                    </p>
                    <p className="text-sm font-bold text-[#065F46] mt-0.5 tabular-nums">
                      {formatNaira(c.calculatedClientCreditNgn)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#667085]">Policy Basis</p>
                    <p className="font-semibold text-[#263044] mt-0.5 truncate" title={c.policySource}>
                      {c.policySource}
                    </p>
                  </div>
                </div>

                {/* Case Workflow Controls (Verification -> Approval -> Settlement -> Resumption) */}
                <div className="flex flex-wrap items-center gap-2">
                  {c.verificationStatus === "REPORTED" && (
                    <>
                      <Button
                        size="sm"
                        disabled={isBusy}
                        onClick={() => handleCaseAction(c, "VERIFY_EVENT")}
                        className="h-9 px-3.5 rounded-xl bg-[#212E61] text-white text-xs font-semibold gap-1.5"
                      >
                        <ShieldCheck size={14} /> Verify Event
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => handleCaseAction(c, "VERIFY_EVENT", { reject: true })}
                        className="h-9 px-3.5 rounded-xl border-[#FECACA] text-[#991B1B] text-xs font-semibold"
                      >
                        Reject Event
                      </Button>
                    </>
                  )}

                  {c.verificationStatus === "VERIFIED" && c.financialStatus === "CALCULATED" && (
                    <Button
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleCaseAction(c, "SUBMIT_FOR_APPROVAL")}
                      className="h-9 px-3.5 rounded-xl bg-[#86602B] text-white text-xs font-semibold"
                    >
                      Submit for Authorised Approval
                    </Button>
                  )}

                  {isFinanceAuthorised && c.financialStatus === "PENDING_APPROVAL" && (
                    <Button
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleCaseAction(c, "APPROVE_CALCULATION")}
                      className="h-9 px-3.5 rounded-xl bg-[#065F46] text-white text-xs font-semibold gap-1.5"
                    >
                      <CheckCircle2 size={14} /> Approve Financial Breakdown
                    </Button>
                  )}

                  {isFinanceAuthorised && c.financialStatus === "APPROVED" && (
                    <>
                      <Button
                        size="sm"
                        disabled={isBusy}
                        onClick={() => handleCaseAction(c, "COMPLETE_RETENTION_PAYOUT")}
                        className="h-9 px-3.5 rounded-xl bg-[#212E61] text-white text-xs font-semibold"
                      >
                        Confirm Caregiver Retention Payout
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => handleCaseAction(c, "APPLY_CLIENT_CREDIT")}
                        className="h-9 px-3.5 rounded-xl border-[#A7F3D0] text-[#065F46] text-xs font-semibold"
                      >
                        Issue Client Credit
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => handleCaseAction(c, "REQUEST_REFUND")}
                        className="h-9 px-3.5 rounded-xl border-[#FDE68A] text-[#92400E] text-xs font-semibold"
                      >
                        Request Bank Refund
                      </Button>
                    </>
                  )}

                  {isFinanceAuthorised && c.financialStatus === "RETENTION_PAID" && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => handleCaseAction(c, "APPLY_CLIENT_CREDIT")}
                        className="h-9 px-3.5 rounded-xl border-[#A7F3D0] text-[#065F46] text-xs font-semibold"
                      >
                        Apply Client Credit
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => handleCaseAction(c, "REQUEST_REFUND")}
                        className="h-9 px-3.5 rounded-xl border-[#FDE68A] text-[#92400E] text-xs font-semibold"
                      >
                        Request Refund
                      </Button>
                    </>
                  )}

                  {isFinanceAuthorised && c.financialStatus === "REFUND_REQUESTED" && (
                    <Button
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleCaseAction(c, "COMPLETE_REFUND")}
                      className="h-9 px-3.5 rounded-xl bg-[#065F46] text-white text-xs font-semibold"
                    >
                      Mark Bank Refund Completed
                    </Button>
                  )}

                  {c.status !== "RESUMED" && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() =>
                        handleCaseAction(c, "RECORD_RESUMPTION", {
                          resumptionDate: new Date().toISOString().slice(0, 10),
                        })
                      }
                      className="h-9 px-3.5 rounded-xl text-xs font-semibold gap-1.5"
                    >
                      <RefreshCw size={13} /> Record Service Resumption
                    </Button>
                  )}
                </div>

                {/* Audit Trail */}
                {Array.isArray(c.auditTrail) && c.auditTrail.length > 0 && (
                  <div className="pt-2 border-t border-[#E6EAF0] space-y-1">
                    {c.auditTrail.slice(-3).map((aud, i) => (
                      <p key={i} className="text-[11px] text-[#667085]">
                        <strong className="text-[#212E61]">{formatWatDateTime(aud.timestampIso)}</strong> ·{" "}
                        {aud.actor}: {aud.details}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showNewModal && (
        <div className="fixed inset-0 z-[120] bg-[#212E61]/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateCase}
            className="bg-white rounded-2xl border border-[#E6EAF0] shadow-xl max-w-xl w-full p-6 sm:p-7 space-y-4 my-8"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-[#212E61]">Record Hospitalisation &amp; Pause Review</h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-[#F7F8FA] flex items-center justify-center cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#667085] mb-1">Client / Care Recipient *</label>
                <select
                  required
                  value={selectedClientId}
                  onChange={(e) => handleSelectClient(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                >
                  <option value="">Select client...</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName || c.name} ({c.accountRef || c.id.slice(0, 8)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Hospital Name *</label>
                <input
                  required
                  type="text"
                  value={hospitalName}
                  onChange={(e) => setHospitalName(e.target.value)}
                  placeholder="Hospital facility name"
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Signed Service Agreement</label>
                <select
                  value={selectedAgreementId}
                  onChange={(e) => setSelectedAgreementId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                >
                  <option value="">Standard Agreement Terms</option>
                  {agreements.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.agreementRef || a.id} — {a.clientName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Reported Date</label>
                <input
                  type="date"
                  value={reportedDate}
                  onChange={(e) => setReportedDate(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Pause Effective Date</label>
                <input
                  type="date"
                  value={pauseEffectiveDate}
                  onChange={(e) => setPauseEffectiveDate(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Monthly Plan Amount (NGN)</label>
                <input
                  type="number"
                  value={baseMonthlyAmountNgn}
                  onChange={(e) => setBaseMonthlyAmountNgn(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Unused Care Days</label>
                <input
                  type="number"
                  min={0}
                  max={31}
                  value={unusedDays}
                  onChange={(e) => setUnusedDays(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Contractual Retention (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={caregiverRetentionPct}
                  onChange={(e) => setCaregiverRetentionPct(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Client Outcome Preference</label>
                <select
                  value={settlementType}
                  onChange={(e) => setSettlementType(e.target.value as any)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                >
                  <option value="CLIENT_CREDIT">Apply as Client Credit</option>
                  <option value="REFUND_REQUESTED">Submit Bank Refund Request</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#212E61] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={billingPauseEnabled}
                    onChange={(e) => setBillingPauseEnabled(e.target.checked)}
                  />
                  <span>Pause ongoing billing from effective date once verified</span>
                </label>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#667085] mb-1">Supporting Information</label>
                <textarea
                  rows={2}
                  value={supportingNotes}
                  onChange={(e) => setSupportingNotes(e.target.value)}
                  placeholder="Admission details, family confirmation, and agreement clause notes..."
                  className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                />
              </div>
            </div>

            {/* Live Calculation Preview */}
            <div className="p-4 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] grid grid-cols-3 gap-3 text-xs">
              <div>
                <p className="text-[#475569]">Prorated Base</p>
                <p className="font-bold text-[#212E61]">{formatNaira(previewProrated)}</p>
              </div>
              <div>
                <p className="text-[#475569]">Retention ({previewRetPct}%)</p>
                <p className="font-bold text-[#212E61]">{formatNaira(previewRetention)}</p>
              </div>
              <div>
                <p className="text-[#475569]">{settlementType === "REFUND_REQUESTED" ? "Refund" : "Client Credit"}</p>
                <p className="font-bold text-[#065F46]">{formatNaira(previewCredit)}</p>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowNewModal(false)} className="h-10 px-4 rounded-xl text-xs">
                Cancel
              </Button>
              <Button type="submit" disabled={saving} className="h-10 px-5 rounded-xl bg-[#212E61] text-white text-xs font-bold">
                {saving ? "Recording..." : "Save Case (Requires Verification)"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
