import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Bell,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  History,
  Mail,
  Receipt,
  RefreshCw,
  Search,
  Send,
  Users,
  Wallet,
} from "lucide-react";
import {
  fetchHmTuitionLedger,
  sendHmTuitionReminders,
  type HmPendingTuitionStudent,
  type HmTuitionLedgerPayload,
} from "../../../../lib/academyClientStore";
import { Button } from "../../../ui/Button";

type TuitionTab = "pending" | "payments" | "proofs" | "paid" | "reminders";

function formatNaira(amount: number): string {
  const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  return `₦${Math.round(safe).toLocaleString("en-NG")}`;
}

function formatDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function statusBadgeClasses(status: string): string {
  const s = String(status || "").toUpperCase();
  if (s === "PAID" || s === "APPROVED" || s === "SENT" || s === "VERIFIED") {
    return "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]";
  }
  if (s === "PARTIAL" || s === "PENDING" || s === "QUEUED") {
    return "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]";
  }
  return "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]";
}

function statusLabel(status: string): string {
  const s = String(status || "").toUpperCase();
  if (s === "APPLICATION_UNPAID") return "Applicant Unpaid";
  if (s === "PENALTY_DUE") return "Fee Due";
  if (s === "PARTIAL") return "Part-Paid";
  if (s === "UNPAID") return "Unpaid";
  return s.replace(/_/g, " ");
}

function csvCell(value: unknown): string {
  const text = String(value ?? "").replace(/\r?\n/g, " ");
  return text.includes(",") || text.includes('"') ? `"${text.replace(/"/g, '""')}"` : text;
}

export default function HmTuitionView() {
  const [ledger, setLedger] = useState<HmTuitionLedgerPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TuitionTab>("pending");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [customMessage, setCustomMessage] = useState("");
  const [sendEmail, setSendEmail] = useState(true);
  const [sendInApp, setSendInApp] = useState(true);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadLedger = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetchHmTuitionLedger();
    if (res.ok && res.data) {
      setLedger(res.data);
      setSelectedIds((prev) =>
        prev.filter((id) => res.data!.pendingStudents.some((s) => s.userId === id))
      );
    } else {
      setError(
        (res.data as any)?.message ||
          (res.data as any)?.error ||
          "Could not load tuition records. Make sure you are signed in as Head Master or Super Admin."
      );
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadLedger();
  }, [loadLedger]);

  const query = search.trim().toLowerCase();

  const filteredPending = useMemo(() => {
    const rows = ledger?.pendingStudents || [];
    if (!query) return rows;
    return rows.filter(
      (s) =>
        s.fullName.toLowerCase().includes(query) ||
        s.email.toLowerCase().includes(query) ||
        s.phone.toLowerCase().includes(query) ||
        statusLabel(s.paymentStatus).toLowerCase().includes(query)
    );
  }, [ledger, query]);

  const filteredPayments = useMemo(() => {
    const rows = ledger?.payments || [];
    if (!query) return rows;
    return rows.filter(
      (p) =>
        p.studentName.toLowerCase().includes(query) ||
        p.studentEmail.toLowerCase().includes(query) ||
        p.reference.toLowerCase().includes(query) ||
        p.tierLabel.toLowerCase().includes(query)
    );
  }, [ledger, query]);

  const filteredProofs = useMemo(() => {
    const rows = ledger?.pendingProofs || [];
    if (!query) return rows;
    return rows.filter(
      (pr) =>
        pr.payerName.toLowerCase().includes(query) ||
        pr.payerEmail.toLowerCase().includes(query) ||
        pr.reference.toLowerCase().includes(query) ||
        pr.senderBankName.toLowerCase().includes(query)
    );
  }, [ledger, query]);

  const filteredPaid = useMemo(() => {
    const rows = ledger?.paidStudents || [];
    if (!query) return rows;
    return rows.filter(
      (s) =>
        s.fullName.toLowerCase().includes(query) ||
        s.email.toLowerCase().includes(query) ||
        s.phone.toLowerCase().includes(query)
    );
  }, [ledger, query]);

  const filteredReminders = useMemo(() => {
    const rows = ledger?.remindersLog || [];
    if (!query) return rows;
    return rows.filter(
      (r) =>
        r.studentName.toLowerCase().includes(query) ||
        r.studentEmail.toLowerCase().includes(query) ||
        r.sentByName.toLowerCase().includes(query)
    );
  }, [ledger, query]);

  const toggleStudent = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleAllVisible = () => {
    const visibleIds = filteredPending.map((s) => s.userId);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleSendReminders = async (ids: string[]) => {
    if (ids.length === 0) {
      setFeedback({ type: "err", text: "Select at least one student first." });
      return;
    }
    if (!sendEmail && !sendInApp) {
      setFeedback({ type: "err", text: "Turn on Email or In-App Message before sending." });
      return;
    }
    setSending(true);
    setFeedback(null);
    const res = await sendHmTuitionReminders({
      studentIds: ids,
      customMessage: customMessage.trim() || undefined,
      sendEmail,
      sendInApp,
    });
    if (res.ok && res.data) {
      setFeedback({
        type: "ok",
        text: `Sent ${res.data.sentCount} reminder${res.data.sentCount === 1 ? "" : "s"}${
          res.data.failedCount > 0 ? ` (${res.data.failedCount} skipped or failed)` : ""
        }.`,
      });
      setCustomMessage("");
      setSelectedIds([]);
      await loadLedger();
    } else {
      setFeedback({
        type: "err",
        text: res.data?.message || res.data?.error || "Could not send reminders right now.",
      });
    }
    setSending(false);
  };

  const handleCopyReminder = async (student: HmPendingTuitionStudent) => {
    try {
      await navigator.clipboard.writeText(student.reminderPreviewText);
      setCopiedId(student.userId);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setFeedback({ type: "err", text: "Could not copy message. Please copy manually." });
    }
  };

  const handleExportCsv = () => {
    if (!ledger) return;
    const rows: string[][] = [
      ["Group", "Name", "Email", "Status", "Paid (NGN)", "Balance Due (NGN)", "Penalty (NGN)", "Reference / Levels"],
    ];
    ledger.pendingStudents.forEach((s) =>
      rows.push([
        "Pending Student",
        s.fullName,
        s.email,
        statusLabel(s.paymentStatus),
        String(s.amountPaidNgn),
        String(s.balanceRemainingNgn),
        String(s.pendingPenaltyNgn),
        s.unpaidLevels.length ? `Unpaid L${s.unpaidLevels.join(",L")}` : "Penalty only",
      ])
    );
    ledger.payments.forEach((p) =>
      rows.push([
        "Payment",
        p.studentName,
        p.studentEmail,
        p.status,
        String(p.amountNgn),
        "0",
        "0",
        p.reference,
      ])
    );
    const csv = rows.map((r) => r.map(csvCell).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vacs-hm-tuition-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const summary = ledger?.summary;
  const kpiUnavailable = loading && !ledger;

  const tabs: Array<{ id: TuitionTab; label: string; count: number; icon: any }> = [
    { id: "pending", label: "Pending & Unpaid", count: summary?.totalPendingStudentsCount ?? 0, icon: Bell },
    { id: "payments", label: "Payments Ledger", count: ledger?.payments.length ?? 0, icon: CreditCard },
    { id: "proofs", label: "Transfer Proofs", count: summary?.pendingTransferProofsCount ?? 0, icon: Receipt },
    { id: "paid", label: "Paid in Full", count: summary?.fullyPaidStudentsCount ?? 0, icon: CheckCircle2 },
    { id: "reminders", label: "Reminder History", count: summary?.remindersSentCount ?? 0, icon: History },
  ];

  return (
    <div className="space-y-6 font-sans">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-extrabold text-[#212E61] tracking-tight">
            Tuition &amp; Payments
          </h1>
          <p className="text-sm text-[#667085] mt-0.5">
            Track live school fee payments, pending bank transfers, and send payment reminders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadLedger}
            disabled={loading}
            className="inline-flex items-center gap-2 h-10 px-3.5 rounded-xl bg-white border border-[#E6EAF0] hover:bg-[#F7F8FA] text-xs font-bold text-[#212E61] cursor-pointer disabled:opacity-60"
          >
            <RefreshCw size={14} className={loading ? "animate-spin text-[#86602B]" : "text-[#86602B]"} />
            <span>{loading ? "Loading..." : "Refresh"}</span>
          </button>
          <Button
            type="button"
            variant="outline"
            disabled={!ledger}
            onClick={handleExportCsv}
            className="h-10 px-4 rounded-xl text-xs font-bold gap-2"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-sm font-semibold text-[#991B1B] flex items-center gap-2">
          <AlertCircle size={18} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-sm font-semibold flex items-center gap-2 ${
            feedback.type === "ok"
              ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
          }`}
        >
          {feedback.type === "ok" ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Live Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 tabular-nums">
        <div className="rounded-2xl bg-[#212E61] text-white p-4 space-y-2">
          <Wallet size={18} className="text-[#CEA663]" />
          <div>
            <p className="text-xl font-extrabold">{kpiUnavailable ? "—" : formatNaira(summary?.totalCollectedNgn || 0)}</p>
            <p className="text-xs text-white/80">Total Collected</p>
          </div>
        </div>
        <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-4 space-y-2">
          <AlertCircle size={18} className="text-[#B42318]" />
          <div>
            <p className="text-xl font-extrabold text-[#991B1B]">{kpiUnavailable ? "—" : formatNaira(summary?.totalOutstandingNgn || 0)}</p>
            <p className="text-xs text-[#991B1B]/80">Total Outstanding</p>
          </div>
        </div>
        <div className="rounded-2xl bg-[#CEA663] text-[#212E61] p-4 space-y-2">
          <Receipt size={18} />
          <div>
            <p className="text-xl font-extrabold">{kpiUnavailable ? "—" : summary?.pendingTransferProofsCount || 0}</p>
            <p className="text-xs font-semibold">Pending Transfers</p>
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-[#E6EAF0] p-4 space-y-2">
          <Bell size={18} className="text-[#86602B]" />
          <div>
            <p className="text-xl font-extrabold text-[#212E61]">{kpiUnavailable ? "—" : summary?.totalPendingStudentsCount || 0}</p>
            <p className="text-xs text-[#667085]">Unpaid / Part-Paid</p>
          </div>
        </div>
        <div className="rounded-2xl bg-[#D1FAE5]/60 border border-[#A7F3D0] p-4 space-y-2">
          <CheckCircle2 size={18} className="text-[#065F46]" />
          <div>
            <p className="text-xl font-extrabold text-[#065F46]">{kpiUnavailable ? "—" : summary?.fullyPaidStudentsCount || 0}</p>
            <p className="text-xs text-[#065F46]/80">Paid in Full</p>
          </div>
        </div>
        <div className="rounded-2xl bg-[#EEF6F6] border border-[#A3C7CF] p-4 space-y-2">
          <Users size={18} className="text-[#0F4C5C]" />
          <div>
            <p className="text-xl font-extrabold text-[#0F4C5C]">{kpiUnavailable ? "—" : summary?.staffWaivedCount || 0}</p>
            <p className="text-xs text-[#0F4C5C]/80">Staff Waived (₦0)</p>
          </div>
        </div>
      </div>

      {/* Tabs & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 p-1.5 bg-[#F1F5F9] rounded-xl">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  active ? "bg-[#212E61] text-white" : "text-[#667085] hover:text-[#212E61] hover:bg-white/70"
                }`}
              >
                <Icon size={14} />
                <span>{t.label}</span>
                <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${active ? "bg-white/20 text-white" : "bg-white text-[#212E61]"}`}>
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#667085]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student, email, or ref..."
            className="w-full h-10 pl-10 pr-3 rounded-xl border border-[#E6EAF0] bg-white text-xs font-medium text-[#263044] outline-none focus:border-[#212E61]"
          />
        </div>
      </div>

      {/* TAB: Pending & Unpaid Students + Bulk Reminders */}
      {tab === "pending" && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#212E61]">Send Payment Reminders</h2>
                <p className="text-xs text-[#667085]">
                  Select one or more students below, add an optional note, and send via email or in-app inbox.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-[#263044]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} className="accent-[#212E61]" />
                  <Mail size={13} />
                  <span>Email</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={sendInApp} onChange={(e) => setSendInApp(e.target.checked)} className="accent-[#212E61]" />
                  <Bell size={13} />
                  <span>In-App Message</span>
                </label>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                maxLength={600}
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                placeholder="Optional note (e.g. Cohort registration closes Friday)"
                className="flex-1 h-10 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-medium text-[#263044] outline-none focus:bg-white focus:border-[#212E61]"
              />
              <Button
                type="button"
                variant="gold"
                disabled={sending || selectedIds.length === 0}
                onClick={() => handleSendReminders(selectedIds)}
                className="h-10 px-4 rounded-xl text-xs font-bold gap-2 shrink-0"
              >
                <Send size={14} />
                <span>{sending ? "Sending..." : `Remind Selected (${selectedIds.length})`}</span>
              </Button>
            </div>
          </div>

          <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[780px]">
                <thead className="bg-[#F7F8FA] border-b border-[#E6EAF0] text-[#667085] uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3 w-10">
                      <input
                        type="checkbox"
                        aria-label="Select all visible unpaid students"
                        checked={filteredPending.length > 0 && filteredPending.every((s) => selectedIds.includes(s.userId))}
                        onChange={toggleAllVisible}
                        className="accent-[#212E61]"
                      />
                    </th>
                    <th className="px-4 py-3 font-bold">Student</th>
                    <th className="px-4 py-3 font-bold">Status</th>
                    <th className="px-4 py-3 font-bold">Paid</th>
                    <th className="px-4 py-3 font-bold">Balance Due</th>
                    <th className="px-4 py-3 font-bold">Reminders</th>
                    <th className="px-4 py-3 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6EAF0]">
                  {filteredPending.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-sm text-[#667085]">
                        {loading ? "Loading unpaid students..." : "No pending or unpaid students found."}
                      </td>
                    </tr>
                  ) : (
                    filteredPending.map((s) => (
                      <tr key={s.userId} className="hover:bg-[#F7F8FA]/60">
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            aria-label={`Select ${s.fullName}`}
                            checked={selectedIds.includes(s.userId)}
                            onChange={() => toggleStudent(s.userId)}
                            className="accent-[#212E61]"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-bold text-[#212E61]">{s.fullName}</p>
                          <p className="text-[#667085]">{s.email || s.phone || "No contact listed"}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex px-2.5 py-1 rounded-md border font-semibold ${statusBadgeClasses(s.paymentStatus)}`}>
                            {statusLabel(s.paymentStatus)}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold tabular-nums">{formatNaira(s.amountPaidNgn)}</td>
                        <td className="px-4 py-3 font-mono font-bold text-[#991B1B] tabular-nums">
                          {formatNaira(s.balanceRemainingNgn + s.pendingPenaltyNgn)}
                        </td>
                        <td className="px-4 py-3 text-[#667085] tabular-nums">
                          {s.remindersSentCount > 0 ? `${s.remindersSentCount} sent (${formatDate(s.lastReminderAtIso)})` : "None yet"}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCopyReminder(s)}
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-[#E6EAF0] bg-white hover:bg-[#F7F8FA] font-semibold text-[#212E61] cursor-pointer"
                            >
                              {copiedId === s.userId ? <Check size={12} className="text-[#065F46]" /> : <Copy size={12} />}
                              <span>{copiedId === s.userId ? "Copied" : "Copy Text"}</span>
                            </button>
                            <button
                              type="button"
                              disabled={sending}
                              onClick={() => handleSendReminders([s.userId])}
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-[#212E61] text-white hover:bg-[#1A2550] font-semibold cursor-pointer disabled:opacity-60"
                            >
                              <Send size={12} />
                              <span>Remind</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB: Payments Ledger */}
      {tab === "payments" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[740px]">
              <thead className="bg-[#F7F8FA] border-b border-[#E6EAF0] text-[#667085] uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3 font-bold">Reference</th>
                  <th className="px-4 py-3 font-bold">Student</th>
                  <th className="px-4 py-3 font-bold">Level / Type</th>
                  <th className="px-4 py-3 font-bold">Amount</th>
                  <th className="px-4 py-3 font-bold">Provider</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0]">
                {filteredPayments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-sm text-[#667085]">
                      No tuition payments recorded yet.
                    </td>
                  </tr>
                ) : (
                  filteredPayments.map((p) => (
                    <tr key={p.reference} className="hover:bg-[#F7F8FA]/60">
                      <td className="px-4 py-3 font-mono font-semibold text-[#212E61]">{p.reference}</td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#263044]">{p.studentName}</p>
                        <p className="text-[#667085]">{p.studentEmail}</p>
                      </td>
                      <td className="px-4 py-3">{p.tierLabel}</td>
                      <td className="px-4 py-3 font-mono font-bold tabular-nums">{formatNaira(p.amountNgn)}</td>
                      <td className="px-4 py-3">{p.provider}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex px-2.5 py-1 rounded-md border font-semibold ${statusBadgeClasses(p.status)}`}>
                          {p.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[#667085] tabular-nums">{formatDate(p.verifiedAtIso || p.createdAtIso)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: Transfer Proofs */}
      {tab === "proofs" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[740px]">
              <thead className="bg-[#F7F8FA] border-b border-[#E6EAF0] text-[#667085] uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3 font-bold">Reference</th>
                  <th className="px-4 py-3 font-bold">Payer</th>
                  <th className="px-4 py-3 font-bold">Sender Bank</th>
                  <th className="px-4 py-3 font-bold">Amount</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0]">
                {filteredProofs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#667085]">
                      No academy bank transfer proofs submitted yet.
                    </td>
                  </tr>
                ) : (
                  filteredProofs.map((pr) => (
                    <tr key={pr.id} className="hover:bg-[#F7F8FA]/60">
                      <td className="px-4 py-3 font-mono font-semibold text-[#212E61]">{pr.reference}</td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#263044]">{pr.payerName}</p>
                        <p className="text-[#667085]">{pr.payerEmail || pr.payerPhone}</p>
                      </td>
                      <td className="px-4 py-3">
                        {pr.senderBankName || "—"} {pr.senderAccountName ? `· ${pr.senderAccountName}` : ""}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold tabular-nums">{formatNaira(pr.amountNgn)}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex px-2.5 py-1 rounded-md border font-semibold ${statusBadgeClasses(pr.status)}`}>
                          {pr.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[#667085] tabular-nums">{formatDate(pr.createdAtIso)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: Paid in Full */}
      {tab === "paid" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[640px]">
              <thead className="bg-[#F7F8FA] border-b border-[#E6EAF0] text-[#667085] uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3 font-bold">Student</th>
                  <th className="px-4 py-3 font-bold">Levels Paid</th>
                  <th className="px-4 py-3 font-bold">Amount Paid</th>
                  <th className="px-4 py-3 font-bold">Enrolled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0]">
                {filteredPaid.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-sm text-[#667085]">
                      No fully paid public students recorded yet.
                    </td>
                  </tr>
                ) : (
                  filteredPaid.map((s) => (
                    <tr key={s.userId} className="hover:bg-[#F7F8FA]/60">
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#212E61]">{s.fullName}</p>
                        <p className="text-[#667085]">{s.email || s.phone}</p>
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#065F46]">
                        Levels {s.paidLevels.join(", ")}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold tabular-nums">{formatNaira(s.amountPaidNgn)}</td>
                      <td className="px-4 py-3 text-[#667085] tabular-nums">{formatDate(s.enrolledAtIso)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: Reminder History */}
      {tab === "reminders" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[700px]">
              <thead className="bg-[#F7F8FA] border-b border-[#E6EAF0] text-[#667085] uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3 font-bold">Student</th>
                  <th className="px-4 py-3 font-bold">Amount Due</th>
                  <th className="px-4 py-3 font-bold">Channels</th>
                  <th className="px-4 py-3 font-bold">Email Status</th>
                  <th className="px-4 py-3 font-bold">Sent By</th>
                  <th className="px-4 py-3 font-bold">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0]">
                {filteredReminders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#667085]">
                      No payment reminders sent yet.
                    </td>
                  </tr>
                ) : (
                  filteredReminders.map((r) => (
                    <tr key={r.id} className="hover:bg-[#F7F8FA]/60">
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#212E61]">{r.studentName}</p>
                        <p className="text-[#667085]">{r.studentEmail || "No email"}</p>
                      </td>
                      <td className="px-4 py-3 font-mono font-bold tabular-nums">
                        {formatNaira(r.balanceDueNgn + r.pendingPenaltyNgn)}
                      </td>
                      <td className="px-4 py-3">
                        {[r.channelEmail ? "Email" : "", r.channelInApp ? "In-App" : ""].filter(Boolean).join(" + ") || "—"}
                      </td>
                      <td className="px-4 py-3">
                        {r.emailStatus ? (
                          <span className={`inline-flex px-2 py-0.5 rounded-md border font-semibold ${statusBadgeClasses(r.emailStatus)}`} title={r.emailError || undefined}>
                            {r.emailStatus}
                          </span>
                        ) : (
                          <span className="text-[#667085]">Not sent</span>
                        )}
                      </td>
                      <td className="px-4 py-3">{r.sentByName}</td>
                      <td className="px-4 py-3 text-[#667085] tabular-nums">{formatDate(r.sentAtIso)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
