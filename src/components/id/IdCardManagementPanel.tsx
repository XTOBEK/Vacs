import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Ban,
  CheckCircle2,
  CreditCard,
  Eye,
  History,
  PlusCircle,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import {
  type IdCardStatus,
  type IdCardType,
  type IdentityCardHistoryEntry,
  type IdentityCardRecord,
  STAFF_DESIGNATION_LABELS,
  fetchIdentityCardHistory,
  fetchIdentityCards,
  formatIdDateLabel,
  getStatusBadgeStyle,
  issueIdentityCard,
  updateIdentityCardStatus,
} from "../../lib/identityCardEngine";
import { VacsIdCard } from "./VacsIdCard";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";

interface IdCardManagementPanelProps {
  user: any;
  allowedScope: "ALL" | "STAFF" | "STUDENT";
  roleLabel?: string;
}

export default function IdCardManagementPanel({
  user,
  allowedScope,
  roleLabel = "Admin",
}: IdCardManagementPanelProps) {
  const roleUpper = String(user?.role || "").toUpperCase();
  const isSuper =
    user?.isSuper === true ||
    String(user?.email || "").toLowerCase().trim() === "princewill.iwuoha@gmail.com";
  const roleHint = isSuper
    ? "SUPERADMIN"
    : roleUpper === "HM" || roleUpper === "HEAD_MASTER"
    ? "HM"
    : roleUpper === "HR"
    ? "HR"
    : roleUpper;

  const canIssueStaff = isSuper || roleHint === "HR";
  const canIssueStudent = isSuper || roleHint === "HM";

  const [cards, setCards] = useState<IdentityCardRecord[]>([]);
  const [filterType, setFilterType] = useState<"ALL" | IdCardType>(
    allowedScope === "ALL" ? "ALL" : allowedScope
  );
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [previewCard, setPreviewCard] = useState<IdentityCardRecord | null>(null);
  const [historyCard, setHistoryCard] = useState<IdentityCardRecord | null>(null);
  const [historyRows, setHistoryRows] = useState<IdentityCardHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [showIssueModal, setShowIssueModal] = useState(false);
  const [issueType, setIssueType] = useState<IdCardType>(
    allowedScope === "STUDENT" || (!canIssueStaff && canIssueStudent) ? "STUDENT" : "STAFF"
  );
  const [formOwnerUid, setFormOwnerUid] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formName, setFormName] = useState("");
  const [formPhotoUrl, setFormPhotoUrl] = useState("");
  const [formDesignation, setFormDesignation] = useState("HCA");
  const [formDepartment, setFormDepartment] = useState("Care Services");
  const [formProgramme, setFormProgramme] = useState("HCA");
  const [formState, setFormState] = useState("Imo State");
  const [formJoiningDate, setFormJoiningDate] = useState(
    () => new Date().toISOString().split("T")[0]
  );
  const [formTrainingStart, setFormTrainingStart] = useState(
    () => new Date().toISOString().split("T")[0]
  );
  const [formStatus, setFormStatus] = useState<IdCardStatus>(
    allowedScope === "STUDENT" ? "IN_PROGRESS" : "ACTIVE"
  );
  const [submitting, setSubmitting] = useState(false);

  const [actionModal, setActionModal] = useState<{
    card: IdentityCardRecord;
    action: "REPRINT" | "REPLACE_DAMAGED" | "SUSPEND" | "REVOKE" | "ACTIVATE" | "SET_ON_LEAVE";
    title: string;
    promptLabel: string;
  } | null>(null);
  const [actionReason, setActionReason] = useState("");

  const loadCards = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchIdentityCards({
      cardType: allowedScope === "ALL" ? filterType : allowedScope,
      roleHint,
    });
    if (res.ok) {
      setCards(res.cards);
    } else {
      setErrorMsg(res.error || "Could not load ID cards.");
    }
    setLoading(false);
  }, [allowedScope, filterType, roleHint]);

  useEffect(() => {
    loadCards();
  }, [loadCards]);

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards.filter((c) => {
      if (filterType !== "ALL" && c.cardType !== filterType) return false;
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.uniqueId.toLowerCase().includes(q) ||
        String(c.email || "").toLowerCase().includes(q) ||
        String(c.designation || "").toLowerCase().includes(q) ||
        String(c.programme || "").toLowerCase().includes(q)
      );
    });
  }, [cards, filterType, search]);

  const stats = useMemo(() => {
    const staffCount = cards.filter((c) => c.cardType === "STAFF").length;
    const studentCount = cards.filter((c) => c.cardType === "STUDENT").length;
    const activeCount = cards.filter((c) => c.status === "ACTIVE" || c.status === "IN_PROGRESS").length;
    const suspendedCount = cards.filter((c) => c.status === "SUSPENDED" || c.status === "REVOKED").length;
    return { staffCount, studentCount, activeCount, suspendedCount };
  }, [cards]);

  const handleOpenHistory = async (card: IdentityCardRecord) => {
    setHistoryCard(card);
    setHistoryLoading(true);
    const rows = await fetchIdentityCardHistory(card.cardId, roleHint);
    setHistoryRows(rows);
    setHistoryLoading(false);
  };

  const handleIssueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      setErrorMsg("Enter the person's full name.");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    setNotice(null);

    const ownerUid =
      formOwnerUid.trim() ||
      formEmail.trim().toLowerCase() ||
      `manual-${Date.now()}`;

    const designationLabel =
      issueType === "STAFF"
        ? STAFF_DESIGNATION_LABELS[formDesignation] || formDesignation
        : `${formProgramme} Training Student`;

    const res = await issueIdentityCard(
      {
        cardType: issueType,
        ownerUid,
        email: formEmail.trim().toLowerCase() || undefined,
        fullName: formName.trim(),
        photoUrl: formPhotoUrl.trim() || null,
        designation: designationLabel,
        department: issueType === "STAFF" ? formDepartment.trim() : "VACS Academy",
        programme: issueType === "STUDENT" ? formProgramme : undefined,
        stateOfAssignment: formState.trim() || "Imo State",
        joiningDate: formJoiningDate,
        trainingStartDate: issueType === "STUDENT" ? formTrainingStart : undefined,
        status: formStatus,
      },
      roleHint
    );
    setSubmitting(false);

    if (!res.ok || !res.card) {
      setErrorMsg(res.error || "Could not create ID card.");
      return;
    }

    setShowIssueModal(false);
    setNotice(
      res.reused
        ? `Opened existing permanent ID ${res.card.uniqueId} for ${res.card.fullName}.`
        : `Created new ID card ${res.card.uniqueId} for ${res.card.fullName}.`
    );
    setPreviewCard(res.card);
    setFormOwnerUid("");
    setFormEmail("");
    setFormName("");
    setFormPhotoUrl("");
    loadCards();
  };

  const handleConfirmAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal) return;
    setSubmitting(true);
    setErrorMsg(null);
    const res = await updateIdentityCardStatus(
      actionModal.card.cardId,
      {
        action: actionModal.action,
        reason: actionReason.trim() || `${actionModal.title} by ${roleLabel}`,
      },
      roleHint
    );
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error || "Could not update ID card.");
      return;
    }
    setNotice(`Updated ${actionModal.card.uniqueId}: ${actionModal.title} saved.`);
    setActionModal(null);
    setActionReason("");
    loadCards();
    if (previewCard?.cardId === actionModal.card.cardId && res.card) {
      setPreviewCard(res.card);
    }
  };

  const canModifyCard = (card: IdentityCardRecord) =>
    isSuper || (card.cardType === "STAFF" && canIssueStaff) || (card.cardType === "STUDENT" && canIssueStudent);

  return (
    <div className="space-y-6 font-sans pb-10">
      {/* Header */}
      <div className="bg-[#212E61] text-white rounded-2xl p-6 border border-[#CEA663]/40 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[#CEA663]">
            {roleLabel} · Official CR80 PVC Cards (3.375 × 2.125 in)
          </p>
          <h1 className="text-2xl font-bold tracking-tight">
            {allowedScope === "STAFF"
              ? "Staff Identity Cards"
              : allowedScope === "STUDENT"
              ? "Academy Student Identity Cards"
              : "Staff & Student Identity Cards"}
          </h1>
          <p className="text-sm text-white/80 max-w-2xl">
            Every ID number is created automatically, never reused, and links to a live QR check page.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={loadCards}
            className="bg-white/10 border-white/25 text-white hover:bg-white/20 gap-1.5 text-xs"
          >
            <RefreshCw size={14} /> Refresh
          </Button>
          {(canIssueStaff || canIssueStudent) && (
            <Button
              type="button"
              variant="gold"
              onClick={() => {
                const defaultType =
                  allowedScope === "STUDENT" || (!canIssueStaff && canIssueStudent)
                    ? "STUDENT"
                    : "STAFF";
                setIssueType(defaultType);
                setFormStatus(defaultType === "STUDENT" ? "IN_PROGRESS" : "ACTIVE");
                setShowIssueModal(true);
              }}
              className="gap-1.5 text-xs font-bold"
            >
              <PlusCircle size={15} /> Create New ID Card
            </Button>
          )}
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4">
          <p className="text-xs text-[#667085] font-medium">Total Cards</p>
          <p className="text-2xl font-bold text-[#212E61] mt-1">{cards.length}</p>
        </div>
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4">
          <p className="text-xs text-[#667085] font-medium">Staff Cards</p>
          <p className="text-2xl font-bold text-[#212E61] mt-1">{stats.staffCount}</p>
        </div>
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4">
          <p className="text-xs text-[#667085] font-medium">Student Cards</p>
          <p className="text-2xl font-bold text-[#0F4C5C] mt-1">{stats.studentCount}</p>
        </div>
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4">
          <p className="text-xs text-[#667085] font-medium">Suspended / Revoked</p>
          <p className="text-2xl font-bold text-[#991B1B] mt-1">{stats.suspendedCount}</p>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 size={16} />
          <span>{notice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold flex items-center gap-2">
          <ShieldAlert size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Search & Filter */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search size={16} className="absolute left-3.5 top-3 text-[#667085]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, ID number, role, or programme..."
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044] focus:outline-none focus:ring-2 focus:ring-[#212E61]"
          />
        </div>

        {allowedScope === "ALL" && (
          <div className="flex items-center gap-1.5">
            {(["ALL", "STAFF", "STUDENT"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilterType(t)}
                className={cn(
                  "px-3.5 h-9 rounded-lg text-xs font-bold cursor-pointer transition-colors",
                  filterType === t
                    ? "bg-[#212E61] text-white"
                    : "bg-[#F7F8FA] text-[#475569] border border-[#E6EAF0] hover:bg-slate-100"
                )}
              >
                {t === "ALL" ? "All Cards" : t === "STAFF" ? "Staff IDs" : "Student IDs"}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Cards Table */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-[#667085]">Loading identity cards...</div>
        ) : filteredCards.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <CreditCard size={28} className="mx-auto text-[#667085]" />
            <p className="text-sm font-semibold text-[#212E61]">No ID cards match your view yet</p>
            <p className="text-xs text-[#667085]">
              Create a new ID card above, or approve a staff/student application to issue one automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs tabular-nums">
              <thead>
                <tr className="bg-[#F7F8FA] border-b border-[#E6EAF0] text-[#667085] font-semibold">
                  <th className="p-4">Person</th>
                  <th className="p-4">Permanent ID</th>
                  <th className="p-4">Type &amp; Role / Programme</th>
                  <th className="p-4">Joined</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0]">
                {filteredCards.map((card) => {
                  const badge = getStatusBadgeStyle(card.status);
                  const editable = canModifyCard(card);
                  return (
                    <tr key={card.cardId} className="hover:bg-[#F7F8FA]/70">
                      <td className="p-4">
                        <div className="font-bold text-[#212E61] text-sm">{card.fullName}</div>
                        <div className="text-[11px] text-[#667085]">{card.email || "No email"}</div>
                      </td>
                      <td className="p-4">
                        <span className="font-mono font-bold text-[#212E61] bg-[#FAF3E3] border border-[#CEA663]/50 px-2.5 py-1 rounded-lg">
                          {card.uniqueId}
                        </span>
                        <div className="text-[10px] text-[#667085] mt-1">Copy v{card.version}</div>
                      </td>
                      <td className="p-4">
                        <div className="font-semibold text-[#263044]">
                          {card.cardType === "STAFF" ? "Staff ID" : "Student ID"} · {card.designation}
                        </div>
                        <div className="text-[11px] text-[#667085]">
                          {card.cardType === "STAFF"
                            ? `${card.department || "Care Services"} · ${card.stateOfAssignment || "Imo State"}`
                            : `Programme: ${card.programme || "HCA"}`}
                        </div>
                      </td>
                      <td className="p-4 text-[#475569]">{formatIdDateLabel(card.joiningDate)}</td>
                      <td className="p-4">
                        <span
                          className="inline-block px-2.5 py-1 rounded-md text-[11px] font-bold"
                          style={{ backgroundColor: badge.bg, color: badge.text }}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewCard(card)}
                            className="px-2.5 py-1.5 rounded-lg border border-[#E6EAF0] bg-white hover:bg-[#EEF6F6] text-[#212E61] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye size={13} /> View
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenHistory(card)}
                            className="px-2.5 py-1.5 rounded-lg border border-[#E6EAF0] bg-white hover:bg-slate-50 text-[#475569] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <History size={13} /> History
                          </button>
                          {editable && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setActionModal({
                                    card,
                                    action: "REPRINT",
                                    title: "Reprint Card (Same ID)",
                                    promptLabel: "Reason for reprint",
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg border border-[#E6EAF0] bg-white hover:bg-slate-50 text-[#212E61] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Printer size={13} /> Reprint
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setActionModal({
                                    card,
                                    action: "REPLACE_DAMAGED",
                                    title: "Replace Damaged Card",
                                    promptLabel: "Describe card damage or loss",
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg border border-[#E6EAF0] bg-white hover:bg-slate-50 text-[#212E61] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw size={13} /> Replace
                              </button>
                              {card.status !== "SUSPENDED" && card.status !== "REVOKED" ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActionModal({
                                      card,
                                      action: "SUSPEND",
                                      title: "Suspend Card Check",
                                      promptLabel: "Why is this card suspended?",
                                    })
                                  }
                                  className="px-2.5 py-1.5 rounded-lg border border-[#FDE68A] bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  Suspend
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActionModal({
                                      card,
                                      action: "ACTIVATE",
                                      title: "Restore Active Status",
                                      promptLabel: "Note for restoring card",
                                    })
                                  }
                                  className="px-2.5 py-1.5 rounded-lg border border-[#A7F3D0] bg-[#D1FAE5] hover:bg-[#A7F3D0] text-[#065F46] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <ShieldCheck size={13} /> Restore
                                </button>
                              )}
                              {card.status !== "REVOKED" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActionModal({
                                      card,
                                      action: "REVOKE",
                                      title: "Revoke Card Permanently",
                                      promptLabel: "Required reason to revoke this ID",
                                    })
                                  }
                                  className="px-2.5 py-1.5 rounded-lg border border-[#FECACA] bg-[#FEE2E2] hover:bg-[#FECACA] text-[#991B1B] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Ban size={13} /> Revoke
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Preview & Print Modal */}
      {previewCard && (
        <div className="fixed inset-0 z-50 bg-[#212E61]/80 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-[1120px] w-full p-5 sm:p-6 space-y-5 shadow-2xl my-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6EAF0] pb-4 print:hidden">
              <div>
                <h2 className="text-lg font-bold text-[#212E61]">
                  {previewCard.fullName} — {previewCard.uniqueId}
                </h2>
                <p className="text-xs text-[#667085]">
                  Front and Back · CR80 PVC Size (3.375 × 2.125 in) · Live QR Verification Active
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="gold"
                  onClick={() => window.print()}
                  className="gap-1.5 text-xs font-bold"
                >
                  <Printer size={14} /> Print / Save PDF
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPreviewCard(null)}
                  className="text-xs"
                >
                  Close
                </Button>
              </div>
            </div>

            <div className="bg-[#F7F8FA] rounded-xl p-4 sm:p-6 overflow-x-auto">
              <VacsIdCard card={previewCard} side="BOTH" scale={0.95} showPrintHints={true} />
            </div>
          </div>
        </div>
      )}

      {/* Create New ID Card Modal */}
      {showIssueModal && (
        <div className="fixed inset-0 z-50 bg-[#212E61]/70 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleIssueSubmit}
            className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#212E61]">Create Official ID Card</h2>
              <button
                type="button"
                onClick={() => setShowIssueModal(false)}
                className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 font-bold cursor-pointer"
              >
                ×
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {canIssueStaff && canIssueStudent && allowedScope === "ALL" && (
                <div className="sm:col-span-2">
                  <label className="block font-bold text-[#212E61] mb-1">Card Type</label>
                  <select
                    value={issueType}
                    onChange={(e) => {
                      const next = e.target.value as IdCardType;
                      setIssueType(next);
                      setFormStatus(next === "STUDENT" ? "IN_PROGRESS" : "ACTIVE");
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] font-semibold"
                  >
                    <option value="STAFF">Staff ID Card (VACS-EMP-YYYY-XXXXXX)</option>
                    <option value="STUDENT">Academy Student ID Card (VACS-STD-YYYY-XXXXXX)</option>
                  </select>
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block font-bold text-[#212E61] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Enter full legal name"
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#212E61] mb-1">Email</label>
                <input
                  type="email"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="person@email.com"
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#212E61] mb-1">Account ID (optional)</label>
                <input
                  type="text"
                  value={formOwnerUid}
                  onChange={(e) => setFormOwnerUid(e.target.value)}
                  placeholder="Links to existing account"
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] font-mono"
                />
              </div>

              {issueType === "STAFF" ? (
                <>
                  <div>
                    <label className="block font-bold text-[#212E61] mb-1">Official Rank / Role</label>
                    <select
                      value={formDesignation}
                      onChange={(e) => setFormDesignation(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] font-semibold"
                    >
                      <option value="HCA">HCA — Home Care Assistant</option>
                      <option value="PCA">PCA — Personal Care Assistant</option>
                      <option value="SCA_I">SCA I — Senior Care Assistant I</option>
                      <option value="SCA_II">SCA II — Senior Care Assistant II</option>
                      <option value="RN">RN — Registered Nurse</option>
                      <option value="COORDINATOR">Coordinator / State Coordinator</option>
                      <option value="HR">HR &amp; Compliance Officer</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-[#212E61] mb-1">Department</label>
                    <input
                      type="text"
                      value={formDepartment}
                      onChange={(e) => setFormDepartment(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#212E61] mb-1">State of Assignment</label>
                    <input
                      type="text"
                      value={formState}
                      onChange={(e) => setFormState(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0]"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block font-bold text-[#212E61] mb-1">Enrolled Programme</label>
                    <select
                      value={formProgramme}
                      onChange={(e) => setFormProgramme(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] font-semibold"
                    >
                      <option value="HCA">HCA — Home Care Assistant</option>
                      <option value="PCA">PCA — Personal Care Assistant</option>
                      <option value="SCA I">SCA I — Senior Care Assistant I</option>
                      <option value="SCA II">SCA II — Senior Care Assistant II</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-[#212E61] mb-1">Training Start Date</label>
                    <input
                      type="date"
                      value={formTrainingStart}
                      onChange={(e) => setFormTrainingStart(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0]"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block font-bold text-[#212E61] mb-1">Joining Date</label>
                <input
                  type="date"
                  value={formJoiningDate}
                  onChange={(e) => setFormJoiningDate(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#212E61] mb-1">Current Status</label>
                <select
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as IdCardStatus)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] font-semibold"
                >
                  <option value="ACTIVE">Active</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="ON_LEAVE">On Leave</option>
                  <option value="PENDING_VERIFICATION">Pending Verification</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-bold text-[#212E61] mb-1">Passport Photo Link (optional)</label>
                <input
                  type="url"
                  value={formPhotoUrl}
                  onChange={(e) => setFormPhotoUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0]"
                />
              </div>
            </div>

            <p className="text-[11px] text-[#667085] bg-[#F7F8FA] p-3 rounded-xl border border-[#E6EAF0]">
              The ID number is assigned automatically in permanent order (never reused even if rank changes later).
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowIssueModal(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting} className="bg-[#212E61] text-white">
                {submitting ? "Creating..." : "Create ID Card"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Action Modal (Reprint / Replace / Suspend / Revoke / Restore) */}
      {actionModal && (
        <div className="fixed inset-0 z-50 bg-[#212E61]/70 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmAction}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <h2 className="text-lg font-bold text-[#212E61]">{actionModal.title}</h2>
            <p className="text-xs text-[#475569]">
              Card: <strong className="font-mono text-[#212E61]">{actionModal.card.uniqueId}</strong> ({actionModal.card.fullName}). The permanent ID number stays the same.
            </p>
            <div>
              <label className="block text-xs font-bold text-[#212E61] mb-1">
                {actionModal.promptLabel}
              </label>
              <textarea
                rows={3}
                required={actionModal.action === "SUSPEND" || actionModal.action === "REVOKE"}
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="Write a clear short reason for our records..."
                className="w-full p-3 rounded-xl border border-[#E6EAF0] text-sm focus:outline-none focus:ring-2 focus:ring-[#212E61]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setActionModal(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className={
                  actionModal.action === "REVOKE"
                    ? "bg-[#991B1B] hover:bg-[#7F1D1D] text-white"
                    : "bg-[#212E61] text-white"
                }
              >
                {submitting ? "Saving..." : "Confirm"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* History Modal */}
      {historyCard && (
        <div className="fixed inset-0 z-50 bg-[#212E61]/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E6EAF0] pb-3">
              <div>
                <h2 className="text-lg font-bold text-[#212E61]">Card History</h2>
                <p className="text-xs font-mono text-[#667085]">{historyCard.uniqueId}</p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => setHistoryCard(null)}>
                Close
              </Button>
            </div>
            {historyLoading ? (
              <p className="text-xs text-[#667085] text-center py-6">Loading history...</p>
            ) : historyRows.length === 0 ? (
              <p className="text-xs text-[#667085] text-center py-6">No history logged yet.</p>
            ) : (
              <div className="space-y-2.5">
                {historyRows.map((h) => (
                  <div
                    key={h.id}
                    className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2 font-bold text-[#212E61]">
                      <span>{h.action.replace(/_/g, " ")}</span>
                      <span className="text-[10px] font-mono text-[#667085]">{h.occurredAtWat}</span>
                    </div>
                    <p className="text-[#475569]">{h.reason}</p>
                    <p className="text-[11px] text-[#667085]">
                      By {h.actorName} ({h.actorRole})
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
