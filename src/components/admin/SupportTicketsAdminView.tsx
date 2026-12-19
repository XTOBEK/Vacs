import React, { useEffect, useMemo, useState } from "react";
import { collection, doc, onSnapshot, updateDoc } from "firebase/firestore";
import { CheckCircle2, Clock, MessageSquare, Search } from "lucide-react";
import { db } from "../../lib/firebase";
import { formatWatDateTime } from "../../lib/nigeriaTime";
import { logAudit } from "../../lib/audit";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";

type TicketStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED";

export default function SupportTicketsAdminView({
  user,
  roleLabel = "Admin",
}: {
  user: any;
  roleLabel?: string;
}) {
  const [tickets, setTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"ALL" | TicketStatus>("ALL");
  const [selectedId, setSelectedId] = useState<string>("");
  const [responseDraft, setResponseDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, "support_tickets"),
      (snap) => {
        const rows = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a: any, b: any) =>
            String(b.createdAtIso || "").localeCompare(String(a.createdAtIso || ""))
          );
        setTickets(rows);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      const status = String(t.status || "OPEN").toUpperCase() as TicketStatus;
      if (filter !== "ALL" && status !== filter) return false;
      if (!q) return true;
      return `${t.subject || ""} ${t.message || ""} ${t.ownerName || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [tickets, search, filter]);

  const selected = useMemo(
    () => filtered.find((t) => t.id === selectedId) || filtered[0] || null,
    [filtered, selectedId]
  );

  useEffect(() => {
    if (selected) {
      setResponseDraft(String(selected.staffResponse || ""));
      setNotice(null);
    }
  }, [selected?.id]);

  const counts = useMemo(() => {
    let open = 0;
    let inProgress = 0;
    let resolved = 0;
    for (const t of tickets) {
      const s = String(t.status || "OPEN").toUpperCase();
      if (s === "RESOLVED") resolved += 1;
      else if (s === "IN_PROGRESS") inProgress += 1;
      else open += 1;
    }
    return { open, inProgress, resolved };
  }, [tickets]);

  const handleUpdateStatus = async (status: TicketStatus) => {
    if (!selected) return;
    setSaving(true);
    setNotice(null);
    const actor = user?.fullName || user?.full_name || user?.email || roleLabel;
    try {
      await updateDoc(doc(db, "support_tickets", selected.id), {
        status,
        staffResponse: responseDraft.trim(),
        handledBy: actor,
        updatedAtIso: new Date().toISOString(),
      });
      await logAudit(
        user?.email || roleLabel.toLowerCase(),
        "SUPPORT_TICKET_UPDATED",
        `Marked family support request "${selected.subject || selected.id}" as ${status}.`,
        user?.branchId || "global"
      );
      setNotice(`Ticket updated to ${status.replace("_", " ").toLowerCase()}.`);
    } catch (err: any) {
      setNotice(err?.message || "Could not update ticket.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#212E61] tracking-tight">
            Family Support Tickets
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Review questions, schedule requests, and visit feedback submitted from the Family &amp; Client Portal.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold tabular-nums text-[#475569]">
          <span>
            <strong className="text-[#991B1B]">{counts.open}</strong> Open
          </span>
          <span aria-hidden="true">&middot;</span>
          <span>
            <strong className="text-[#92400E]">{counts.inProgress}</strong> In Progress
          </span>
          <span aria-hidden="true">&middot;</span>
          <span>
            <strong className="text-[#065F46]">{counts.resolved}</strong> Resolved
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden flex flex-col">
          <div className="p-4 border-b border-[#E6EAF0] space-y-3">
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#667085]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tickets by subject or family..."
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs outline-none focus:border-[#212E61] focus:bg-white"
              />
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F7F8FA] rounded-lg">
              {(["ALL", "OPEN", "IN_PROGRESS", "RESOLVED"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={cn(
                    "flex-1 py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap",
                    filter === tab
                      ? "bg-white text-[#212E61] shadow-xs"
                      : "text-[#667085] hover:text-[#212E61]"
                  )}
                >
                  {tab === "ALL"
                    ? "All"
                    : tab === "OPEN"
                    ? "Open"
                    : tab === "IN_PROGRESS"
                    ? "Active"
                    : "Resolved"}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 max-h-[520px] overflow-y-auto divide-y divide-[#E6EAF0]">
            {loading ? (
              <div className="p-6 text-center text-xs text-[#667085]">Loading support requests...</div>
            ) : filtered.length === 0 ? (
              <div className="p-10 text-center space-y-2 text-xs text-[#667085]">
                <MessageSquare size={26} className="mx-auto text-[#A3C7CF]" />
                <p className="font-bold text-[#212E61]">No support requests found</p>
                <p>New requests from families will appear here automatically.</p>
              </div>
            ) : (
              filtered.map((t) => {
                const isSelected = selected?.id === t.id;
                const status = String(t.status || "OPEN").toUpperCase();
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedId(t.id)}
                    className={cn(
                      "w-full text-left px-4 py-3.5 transition-colors cursor-pointer",
                      isSelected ? "bg-[#EEF6F6]" : "hover:bg-[#F7F8FA]"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold text-[#212E61] truncate">
                        {t.subject || "Support Request"}
                      </p>
                      <span
                        className={cn(
                          "text-[11px] font-semibold shrink-0",
                          status === "RESOLVED"
                            ? "text-[#065F46]"
                            : status === "IN_PROGRESS"
                            ? "text-[#92400E]"
                            : "text-[#991B1B]"
                        )}
                      >
                        {status === "IN_PROGRESS" ? "Active" : status === "RESOLVED" ? "Resolved" : "Open"}
                      </span>
                    </div>
                    <p className="text-xs text-[#667085] mt-0.5 truncate">
                      {t.ownerName || "Family Account"} &middot;{" "}
                      {t.createdAtIso ? formatWatDateTime(t.createdAtIso) : "Recent"}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5">
          {!selected ? (
            <div className="py-16 text-center text-sm text-[#667085] space-y-2">
              <MessageSquare size={30} className="mx-auto text-[#A3C7CF]" />
              <p className="font-bold text-[#212E61]">Select a ticket to view details</p>
            </div>
          ) : (
            <>
              <div className="pb-4 border-b border-[#E6EAF0] space-y-1">
                <h3 className="text-xl font-bold text-[#212E61]">
                  {selected.subject || "Support Request"}
                </h3>
                <p className="text-xs text-[#667085]">
                  From {selected.ownerName || "Family Member"} &middot;{" "}
                  {selected.createdAtIso ? formatWatDateTime(selected.createdAtIso) : "Recent"}
                  {selected.handledBy ? ` · Last updated by ${selected.handledBy}` : ""}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-sm text-[#263044] leading-relaxed whitespace-pre-wrap">
                {selected.message || "No message body provided."}
              </div>

              {notice && (
                <div className="px-4 py-3 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] text-xs font-semibold text-[#212E61]">
                  {notice}
                </div>
              )}

              <div className="space-y-2">
                <label
                  htmlFor="ticket-response-note"
                  className="block text-xs font-bold text-[#212E61]"
                >
                  Response / Resolution Note
                </label>
                <textarea
                  id="ticket-response-note"
                  rows={4}
                  value={responseDraft}
                  onChange={(e) => setResponseDraft(e.target.value)}
                  placeholder="Write a clear, helpful reply or follow-up note..."
                  className="w-full p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-sm outline-none focus:border-[#212E61] focus:bg-white"
                />
              </div>

              <div className="flex flex-wrap gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => handleUpdateStatus("IN_PROGRESS")}
                  className="h-10 px-4 rounded-xl text-xs font-semibold gap-1.5"
                >
                  <Clock size={14} />
                  <span>Mark In Progress</span>
                </Button>
                <Button
                  type="button"
                  disabled={saving}
                  onClick={() => handleUpdateStatus("RESOLVED")}
                  className="h-10 px-4 rounded-xl text-xs font-semibold gap-1.5"
                >
                  <CheckCircle2 size={14} />
                  <span>Resolve Ticket</span>
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
