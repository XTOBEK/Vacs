import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Gavel,
  Plus,
  Scale,
  ShieldCheck,
} from "lucide-react";
import { collection, doc, onSnapshot, setDoc } from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import { formatNaira } from "../../lib/vacsTypes";
import { safeParseJson } from "../../lib/safeJson";

export type DisputeStatus =
  | "OPEN"
  | "UNDER_REVIEW"
  | "DEMAND_SENT"
  | "COURT_ESCALATED"
  | "RESOLVED_PAID"
  | "WRITTEN_OFF";

interface PaymentDispute {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  clientId: string;
  clientName: string;
  branchId: string;
  amountOwedNgn: number;
  daysOverdue: number;
  status: DisputeStatus;
  escalationLevel: string;
  reason: string;
  resolutionNotes: string;
  raisedByName: string;
  raisedByRole: string;
  createdAtIso: string;
  updatedAtIso: string;
}

const STATUS_BADGE: Record<DisputeStatus, { label: string; cls: string }> = {
  OPEN: {
    label: "Open Dispute",
    cls: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
  },
  UNDER_REVIEW: {
    label: "Under Legal Review",
    cls: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
  },
  DEMAND_SENT: {
    label: "Formal Demand Sent",
    cls: "bg-[#FFF7ED] text-[#9A3412] border-[#FED7AA]",
  },
  COURT_ESCALATED: {
    label: "Imo State Legal Action",
    cls: "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]",
  },
  RESOLVED_PAID: {
    label: "Resolved & Paid",
    cls: "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]",
  },
  WRITTEN_OFF: {
    label: "Closed by Super Admin",
    cls: "bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]",
  },
};

export default function LegalContractsModule({
  user,
  isSuper = false,
  branchId = "owerri",
}: {
  user: any;
  isSuper?: boolean;
  branchId?: string;
}) {
  const [disputes, setDisputes] = useState<PaymentDispute[]>([]);
  const [agreements, setAgreements] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<"DISPUTES" | "AGREEMENTS" | "TERMS">("DISPUTES");
  const [showNewDispute, setShowNewDispute] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // New dispute form
  const [selectedInvoiceId, setSelectedInvoiceId] = useState("");
  const [clientName, setClientName] = useState("");
  const [amountOwedNgn, setAmountOwedNgn] = useState("25000");
  const [daysOverdue, setDaysOverdue] = useState("7");
  const [reason, setReason] = useState("");
  const [escalationLevel, setEscalationLevel] = useState("7-Day Informal Notice");

  const isHrOfficer = String(user?.role || "").toUpperCase() === "HR";
  const isGlobalLegal = isSuper || isHrOfficer;
  const actorRoleHeader = isSuper ? "SUPERADMIN" : isHrOfficer ? "HR" : "ADMIN";

  const loadData = async () => {
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const headers: Record<string, string> = {
        "x-vacs-role": actorRoleHeader,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };
      const [dRes, invRes] = await Promise.all([
        fetch(`/api/legal/disputes${!isGlobalLegal && branchId ? `?branchId=${encodeURIComponent(branchId)}` : ""}`, { headers }),
        fetch(`/api/invoices${!isGlobalLegal && branchId ? `?branchId=${encodeURIComponent(branchId)}` : ""}`, { headers }),
      ]);
      if (dRes.ok) {
        const d = await dRes.json();
        if (Array.isArray(d.disputes)) setDisputes(d.disputes);
      }
      if (invRes.ok) {
        const i = await invRes.json();
        if (Array.isArray(i.invoices)) setInvoices(i.invoices);
      }
    } catch {
      // fallback to firestore streams
    }
  };

  useEffect(() => {
    loadData();

    const unsubDisputes = onSnapshot(
      collection(db, "payment_disputes"),
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as PaymentDispute[];
        if (rows.length > 0) {
          setDisputes((prev) => {
            const byId = new Map<string, PaymentDispute>();
            for (const p of prev) byId.set(p.id, p);
            for (const r of rows) byId.set(r.id, { ...(byId.get(r.id) || {}), ...r });
            return Array.from(byId.values()).sort((a, b) =>
              String(b.updatedAtIso || "").localeCompare(String(a.updatedAtIso || ""))
            );
          });
        }
      },
      () => {}
    );

    const unsubAgreements = onSnapshot(
      collection(db, "client_agreements"),
      (snap) => {
        setAgreements(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );

    return () => {
      unsubDisputes();
      unsubAgreements();
    };
  }, [isSuper, branchId]);

  const scopedDisputes = useMemo(
    () =>
      disputes.filter(
        (d) => isGlobalLegal || !branchId || branchId === "global" || d.branchId === branchId
      ),
    [disputes, isGlobalLegal, branchId]
  );

  const scopedAgreements = useMemo(
    () =>
      agreements.filter(
        (a) => isGlobalLegal || !branchId || branchId === "global" || a.branchId === branchId
      ),
    [agreements, isGlobalLegal, branchId]
  );

  const overdueInvoices = useMemo(
    () =>
      invoices.filter(
        (inv) =>
          inv.status === "OVERDUE_SUSPENDED" ||
          inv.status === "PENDING" ||
          inv.status === "GRACE_ACTIVE"
      ),
    [invoices]
  );

  const handleSelectInvoice = (invId: string) => {
    setSelectedInvoiceId(invId);
    const inv = invoices.find((i) => i.id === invId);
    if (inv) {
      setClientName(inv.clientName || "");
      setAmountOwedNgn(String(inv.amount || 0));
    }
  };

  const handleCreateDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim() || !reason.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const inv = invoices.find((i) => i.id === selectedInvoiceId);
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch("/api/legal/disputes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-vacs-role": actorRoleHeader,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          invoiceId: selectedInvoiceId || "MANUAL",
          invoiceNumber: inv?.invoiceNumber || selectedInvoiceId || "UNLINKED",
          clientId: inv?.clientId || "",
          clientName: clientName.trim(),
          branchId: inv?.branchId || (branchId === "global" ? "owerri" : branchId) || "owerri",
          amountOwedNgn: Number(amountOwedNgn || 0),
          daysOverdue: Number(daysOverdue || 0),
          escalationLevel,
          reason: reason.trim(),
          raisedByName: user?.fullName || user?.email || "Staff Member",
          raisedByRole: isSuper ? "SUPERADMIN" : isHrOfficer ? "HR" : "COORDINATOR",
        }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || "Could not file payment dispute.");

      if (data.dispute) {
        try {
          await setDoc(doc(db, "payment_disputes", data.dispute.id), data.dispute, { merge: true });
        } catch {
          // ignore
        }
        setDisputes((prev) => [data.dispute, ...prev.filter((d) => d.id !== data.dispute.id)]);
      }

      setClientName("");
      setReason("");
      setSelectedInvoiceId("");
      setShowNewDispute(false);
      setFeedback({ type: "ok", text: "Overdue payment dispute logged in Legal Contracts." });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Failed to log dispute." });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateDisputeStatus = async (dispute: PaymentDispute, nextStatus: DisputeStatus) => {
    setFeedback(null);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch(`/api/legal/disputes/${encodeURIComponent(dispute.id)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-vacs-role": actorRoleHeader,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          status: nextStatus,
          resolutionNotes: `Updated by ${user?.fullName || user?.email || "Admin"}`,
        }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || "Update failed.");
      if (data.dispute) {
        setDisputes((prev) => prev.map((d) => (d.id === dispute.id ? data.dispute : d)));
        try {
          await setDoc(doc(db, "payment_disputes", dispute.id), data.dispute, { merge: true });
        } catch {
          // ignore
        }
      }
      setFeedback({ type: "ok", text: `Updated ${dispute.clientName} dispute to ${STATUS_BADGE[nextStatus].label}.` });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Could not update dispute." });
    }
  };

  return (
    <div className="space-y-6 font-sans text-[#263044]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#EEF6F6] text-[#0F4C5C] border border-[#CFE0E5] text-xs font-semibold">
            <Scale size={13} />
            Legal · Contracts &amp; Disputes
          </span>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight mt-2">
            Client Agreements, Terms &amp; Overdue Payment Disputes
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Protect VACS service terms, signed family indemnity contracts, and overdue fee recovery logs.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => {
            setActiveTab("DISPUTES");
            setShowNewDispute((v) => !v);
          }}
          className="h-11 px-5 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold gap-2"
        >
          <Plus size={15} />
          Log Payment Dispute
        </Button>
      </div>

      {feedback && (
        <div
          className={cn(
            "p-4 rounded-xl border text-sm font-semibold flex items-center justify-between gap-3",
            feedback.type === "ok"
              ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-xs font-bold cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 p-1.5 bg-[#F1F5F9] rounded-xl w-fit">
        {(
          [
            { id: "DISPUTES", label: `Overdue Payment Disputes (${scopedDisputes.length})` },
            { id: "AGREEMENTS", label: `Service Agreements (${scopedAgreements.length})` },
            { id: "TERMS", label: "Standard Client Terms" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={cn(
              "px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer min-h-[40px]",
              activeTab === t.id ? "bg-[#212E61] text-white" : "text-[#475569] hover:text-[#212E61]"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === "DISPUTES" && (
        <div className="space-y-4">
          {showNewDispute && (
            <form
              onSubmit={handleCreateDispute}
              className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs"
            >
              <h3 className="text-base font-bold text-[#212E61] flex items-center gap-2">
                <Gavel size={18} /> Record Overdue Payment Dispute
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1">
                    Link Unpaid Invoice (Optional)
                  </label>
                  <select
                    value={selectedInvoiceId}
                    onChange={(e) => handleSelectInvoice(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                  >
                    <option value="">Select overdue invoice...</option>
                    {overdueInvoices.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNumber || inv.id} · {inv.clientName} ({formatNaira(inv.amount)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1">
                    Client / Sponsor Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="e.g. Chief Okafor Family"
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1">
                    Amount Owed (₦ NGN)
                  </label>
                  <input
                    type="number"
                    required
                    value={amountOwedNgn}
                    onChange={(e) => setAmountOwedNgn(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1">
                    Days Overdue
                  </label>
                  <input
                    type="number"
                    value={daysOverdue}
                    onChange={(e) => setDaysOverdue(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1">
                    Recovery Step
                  </label>
                  <select
                    value={escalationLevel}
                    onChange={(e) => setEscalationLevel(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                  >
                    <option value="7-Day Informal Notice">7-Day Informal Notice</option>
                    <option value="Formal Demand Letter">Formal Demand Letter</option>
                    <option value="Safe Handover Suspension">Safe Handover Suspension</option>
                    <option value="Imo State Small Claims Court">Imo State Small Claims Court</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1">
                    Dispute Summary *
                  </label>
                  <input
                    type="text"
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. Monthly retainer unpaid beyond 3-day written grace period"
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setShowNewDispute(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? "Logging..." : "Save Dispute Log"}
                </Button>
              </div>
            </form>
          )}

          {scopedDisputes.length === 0 ? (
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-10 text-center space-y-2">
              <CheckCircle2 size={28} className="mx-auto text-[#065F46]" />
              <p className="text-sm font-bold text-[#212E61]">No Overdue Payment Disputes Logged</p>
              <p className="text-xs text-[#667085]">
                All client accounts are current or within active prepaid billing windows.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {scopedDisputes.map((d) => {
                const badge = STATUS_BADGE[d.status] || STATUS_BADGE.OPEN;
                return (
                  <div
                    key={d.id}
                    className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-mono text-[#667085]">
                          {d.id} · Invoice {d.invoiceNumber || d.invoiceId}
                        </p>
                        <h4 className="text-base font-bold text-[#212E61] mt-0.5">{d.clientName}</h4>
                        <p className="text-xs text-[#475569] mt-1">{d.reason}</p>
                      </div>
                      <div className="text-right space-y-1">
                        <span className={cn("inline-block px-2.5 py-1 rounded-md text-xs font-semibold border", badge.cls)}>
                          {badge.label}
                        </span>
                        <p className="text-sm font-bold text-[#991B1B] tabular-nums">
                          {formatNaira(d.amountOwedNgn)} · {d.daysOverdue}d overdue
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E6EAF0]">
                      <span className="text-xs text-[#667085]">
                        Stage: <strong className="text-[#263044]">{d.escalationLevel}</strong> · Raised by {d.raisedByName}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        <select
                          value={d.status}
                          onChange={(e) => handleUpdateDisputeStatus(d, e.target.value as DisputeStatus)}
                          className="h-9 px-3 rounded-lg border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-semibold text-[#212E61]"
                        >
                          <option value="OPEN">Open Dispute</option>
                          <option value="UNDER_REVIEW">Under Legal Review</option>
                          <option value="DEMAND_SENT">Formal Demand Sent</option>
                          {isSuper && <option value="COURT_ESCALATED">Imo State Legal Action</option>}
                          {isSuper && <option value="RESOLVED_PAID">Resolved &amp; Paid</option>}
                          {isSuper && <option value="WRITTEN_OFF">Closed by Super Admin</option>}
                        </select>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === "AGREEMENTS" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
          <h3 className="text-base font-bold text-[#212E61] flex items-center gap-2">
            <FileText size={18} /> Signed Client Service Agreements &amp; Indemnity Records
          </h3>
          {scopedAgreements.length === 0 ? (
            <p className="text-sm text-[#667085]">
              No signed client service agreements recorded yet. Agreements created inside Payments &amp; Bills appear here automatically.
            </p>
          ) : (
            <div className="divide-y divide-[#E6EAF0]">
              {scopedAgreements.map((ag) => (
                <div key={ag.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[#212E61]">{ag.clientName || ag.id}</p>
                    <p className="text-xs text-[#667085]">
                      Guarantor: {ag.guarantorName || "On File"} · {ag.serviceTier || "Standard Care Agreement"}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-md bg-[#D1FAE5] text-[#065F46] border border-[#A7F3D0] text-xs font-semibold">
                    Signed &amp; Active
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "TERMS" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#212E61]">
            <ShieldCheck size={20} />
            <h3 className="text-base font-bold">VACS Non-Medical Home Care Service Terms (Nigeria)</h3>
          </div>
          <ul className="space-y-2.5 text-sm text-[#475569] leading-relaxed list-disc pl-5">
            <li>
              <strong>Prepaid Retainer Policy:</strong> Monthly standby and active shift retainers are paid 100% upfront prior to caregiver deployment, unless a written 3-day grace window is approved by Super Admin.
            </li>
            <li>
              <strong>Non-Poaching &amp; Direct Payment Clause:</strong> Families must remit all service fees directly to VACS official accounts so clinical RN oversight, guarantor protection, and insurance remain active.
            </li>
            <li>
              <strong>Safe Handover &amp; 12-Hour Shift Limit:</strong> Caregivers never work more than 12 continuous hours per shift. Continuous 24-hour coverage rotates strictly between paired Primary and Relief caregivers.
            </li>
            <li>
              <strong>Dispute &amp; Overdue Recovery Protocol:</strong> Unsettled balances past 3 calendar days incur a 5% administrative surcharge and follow 7-day informal notice, formal demand letter, and Imo State recovery jurisdiction.
            </li>
          </ul>
        </div>
      )}
    </div>
  );
}
