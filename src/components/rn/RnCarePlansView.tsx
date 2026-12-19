import React, { useEffect, useMemo, useState } from "react";
import { collection, doc, onSnapshot, updateDoc } from "firebase/firestore";
import {
  CheckCircle2,
  ClipboardCheck,
  HeartHandshake,
  Plus,
  Save,
  Search,
  Trash2,
} from "lucide-react";
import { db } from "../../lib/firebase";
import { isBeneficiaryUnderRnOversight } from "../../lib/rbac";
import { formatWatDateTime } from "../../lib/nigeriaTime";
import { logAudit } from "../../lib/audit";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";

const QUICK_ROUTINE_TEMPLATES = [
  "Morning personal care & dressing support",
  "Hydration check (offer clean water regularly)",
  "Prepare & serve balanced meal on schedule",
  "Guided indoor walking & light mobility exercises",
  "Verbal reminder for pre-packed daily medicines",
  "Check walkways for rugs, spills, or fall hazards",
  "Record daily comfort, mood & wellness summary",
];

export default function RnCarePlansView({ rnUser }: { rnUser: any }) {
  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "APPROVED" | "NEEDS_SETUP">("ALL");
  const [selectedId, setSelectedId] = useState<string>("");
  const [notesDraft, setNotesDraft] = useState("");
  const [tasksDraft, setTasksDraft] = useState<string[]>([]);
  const [newTask, setNewTask] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, "clients"),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setClients(list);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub();
  }, []);

  const scopedClients = useMemo(() => {
    const filtered = clients.filter((c) => isBeneficiaryUnderRnOversight(c, rnUser));
    const q = search.trim().toLowerCase();
    return filtered.filter((c) => {
      const hasPlan =
        (Array.isArray(c.routineTasks) && c.routineTasks.length > 0) ||
        Boolean(String(c.carePlanNotes || "").trim());
      if (statusFilter === "APPROVED" && c.carePlanStatus !== "APPROVED" && !hasPlan) return false;
      if (statusFilter === "NEEDS_SETUP" && hasPlan && c.carePlanStatus === "APPROVED") return false;
      if (!q) return true;
      return `${c.fullName || c.name || ""} ${c.serviceTierLabel || c.tier || ""} ${c.address || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [clients, rnUser, search, statusFilter]);

  useEffect(() => {
    if (!selectedId && scopedClients.length > 0) {
      setSelectedId(scopedClients[0].id);
    }
  }, [scopedClients, selectedId]);

  const selectedClient = useMemo(
    () => scopedClients.find((c) => c.id === selectedId) || clients.find((c) => c.id === selectedId) || null,
    [scopedClients, clients, selectedId]
  );

  useEffect(() => {
    if (selectedClient) {
      setNotesDraft(String(selectedClient.carePlanNotes || ""));
      setTasksDraft(
        Array.isArray(selectedClient.routineTasks)
          ? selectedClient.routineTasks.map((t: any) => String(t))
          : []
      );
      setNewTask("");
      setNotice(null);
    }
  }, [selectedClient?.id]);

  const addTask = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (tasksDraft.some((t) => t.toLowerCase() === trimmed.toLowerCase())) return;
    setTasksDraft((prev) => [...prev, trimmed]);
    setNewTask("");
  };

  const removeTask = (idx: number) => {
    setTasksDraft((prev) => prev.filter((_, i) => i !== idx));
  };

  const savePlan = async (status: "DRAFT" | "APPROVED") => {
    if (!selectedClient) return;
    setSaving(true);
    setNotice(null);
    const nowIso = new Date().toISOString();
    const actorName = rnUser?.fullName || rnUser?.full_name || rnUser?.email || "RN Supervisor";
    try {
      await updateDoc(doc(db, "clients", selectedClient.id), {
        carePlanNotes: notesDraft.trim(),
        routineTasks: tasksDraft,
        carePlanStatus: status,
        carePlanUpdatedBy: actorName,
        carePlanUpdatedAt: nowIso,
      });
      await logAudit(
        rnUser?.email || "rn_supervisor",
        status === "APPROVED" ? "CARE_PLAN_PUBLISHED" : "CARE_PLAN_SAVED",
        `${status === "APPROVED" ? "Published" : "Saved draft"} non-medical care plan for ${selectedClient.fullName || selectedClient.name || selectedClient.id}.`,
        selectedClient.branchId || "owerri"
      );
      setNotice({
        type: "ok",
        text:
          status === "APPROVED"
            ? "Care plan published. Families and caregivers can now see these daily routines."
            : "Draft care plan saved.",
      });
    } catch (err: any) {
      setNotice({
        type: "err",
        text: err?.message || "Could not save care plan. Please try again.",
      });
    } finally {
      setSaving(false);
    }
  };

  const approvedCount = clients.filter(
    (c) =>
      isBeneficiaryUnderRnOversight(c, rnUser) &&
      (c.carePlanStatus === "APPROVED" ||
        (Array.isArray(c.routineTasks) && c.routineTasks.length > 0))
  ).length;
  const needsSetupCount = Math.max(
    0,
    clients.filter((c) => isBeneficiaryUnderRnOversight(c, rnUser)).length - approvedCount
  );

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#212E61] tracking-tight">
            Care Plans &amp; Daily Routines
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Create, review, and publish non-medical daily care tasks. Updates appear right inside the Family &amp; Client Portal.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold tabular-nums text-[#475569]">
          <span>
            <strong className="text-[#065F46]">{approvedCount}</strong> Published
          </span>
          <span aria-hidden="true">&middot;</span>
          <span>
            <strong className="text-[#92400E]">{needsSetupCount}</strong> Needs Setup
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Recipient List */}
        <div className="lg:col-span-4 bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden flex flex-col">
          <div className="p-4 border-b border-[#E6EAF0] space-y-3">
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#667085]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search care recipients..."
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs outline-none focus:border-[#212E61] focus:bg-white"
              />
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F7F8FA] rounded-lg">
              {(["ALL", "APPROVED", "NEEDS_SETUP"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={cn(
                    "flex-1 py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap",
                    statusFilter === tab
                      ? "bg-white text-[#212E61] shadow-xs"
                      : "text-[#667085] hover:text-[#212E61]"
                  )}
                >
                  {tab === "ALL" ? "All" : tab === "APPROVED" ? "Published" : "Needs Setup"}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 max-h-[540px] overflow-y-auto divide-y divide-[#E6EAF0]">
            {loading ? (
              <div className="p-6 text-center text-xs text-[#667085]">Loading care recipients...</div>
            ) : scopedClients.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#667085] space-y-1">
                <HeartHandshake size={24} className="mx-auto text-[#A3C7CF]" />
                <p className="font-semibold text-[#212E61]">No care recipients found</p>
                <p>Try a different search or filter.</p>
              </div>
            ) : (
              scopedClients.map((client) => {
                const isSelected = selectedClient?.id === client.id;
                const taskCount = Array.isArray(client.routineTasks) ? client.routineTasks.length : 0;
                const published = client.carePlanStatus === "APPROVED" || taskCount > 0;
                return (
                  <button
                    key={client.id}
                    type="button"
                    onClick={() => setSelectedId(client.id)}
                    className={cn(
                      "w-full text-left px-4 py-3.5 transition-colors cursor-pointer",
                      isSelected ? "bg-[#EEF6F6]" : "hover:bg-[#F7F8FA]"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold text-[#212E61] truncate">
                        {client.fullName || client.name || "Care Recipient"}
                      </p>
                      <span
                        className={cn(
                          "text-[11px] font-semibold shrink-0",
                          published ? "text-[#065F46]" : "text-[#92400E]"
                        )}
                      >
                        {published ? "Published" : "Needs Setup"}
                      </span>
                    </div>
                    <p className="text-xs text-[#667085] mt-0.5 truncate tabular-nums">
                      {client.serviceTierLabel || client.tier || "Home Care"} &middot; {taskCount} daily{" "}
                      {taskCount === 1 ? "task" : "tasks"}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Plan Editor */}
        <div className="lg:col-span-8 bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5">
          {!selectedClient ? (
            <div className="py-16 text-center space-y-2 text-sm text-[#667085]">
              <ClipboardCheck size={32} className="mx-auto text-[#A3C7CF]" />
              <p className="font-bold text-[#212E61]">Select a care recipient</p>
              <p>Choose someone on the left to review or update their daily care routines.</p>
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[#E6EAF0]">
                <div className="min-w-0">
                  <h3 className="text-xl font-bold text-[#212E61] truncate">
                    {selectedClient.fullName || selectedClient.name || "Care Recipient"}
                  </h3>
                  <p className="text-xs text-[#667085] mt-1">
                    {selectedClient.serviceTierLabel || selectedClient.tier || "Home Care Plan"}
                    {selectedClient.carePlanUpdatedAt
                      ? ` · Updated ${formatWatDateTime(selectedClient.carePlanUpdatedAt)}`
                      : ""}
                    {selectedClient.carePlanUpdatedBy
                      ? ` by ${selectedClient.carePlanUpdatedBy}`
                      : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving}
                    onClick={() => savePlan("DRAFT")}
                    className="h-10 px-4 rounded-xl text-xs font-semibold gap-1.5"
                  >
                    <Save size={14} />
                    <span>Save Draft</span>
                  </Button>
                  <Button
                    type="button"
                    disabled={saving}
                    onClick={() => savePlan("APPROVED")}
                    className="h-10 px-4 rounded-xl text-xs font-semibold gap-1.5"
                  >
                    <CheckCircle2 size={14} />
                    <span>Publish Care Plan</span>
                  </Button>
                </div>
              </div>

              {notice && (
                <div
                  className={cn(
                    "px-4 py-3 rounded-xl text-xs font-semibold border",
                    notice.type === "ok"
                      ? "bg-[#D1FAE5]/60 text-[#065F46] border-[#A7F3D0]"
                      : "bg-[#FEE2E2]/60 text-[#991B1B] border-[#FECACA]"
                  )}
                >
                  {notice.text}
                </div>
              )}

              <div className="space-y-2">
                <label
                  htmlFor="rn-care-plan-notes"
                  className="block text-xs font-bold text-[#212E61]"
                >
                  Daily Care Plan Notes (Shared with Family)
                </label>
                <textarea
                  id="rn-care-plan-notes"
                  rows={3}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Write plain-English goals for daily comfort, meals, safety, and companionship..."
                  className="w-full p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-sm text-[#263044] outline-none focus:border-[#212E61] focus:bg-white"
                />
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#212E61]">
                    Daily Routine Tasks ({tasksDraft.length})
                  </p>
                  <span className="text-[11px] text-[#667085]">Non-medical support only</span>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newTask}
                    onChange={(e) => setNewTask(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addTask(newTask);
                      }
                    }}
                    placeholder="Add a daily routine task..."
                    className="flex-1 h-10 px-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs outline-none focus:border-[#212E61] focus:bg-white"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => addTask(newTask)}
                    className="h-10 px-4 rounded-xl text-xs font-semibold gap-1.5 shrink-0"
                  >
                    <Plus size={14} />
                    <span>Add Task</span>
                  </Button>
                </div>

                {tasksDraft.length === 0 ? (
                  <p className="text-xs text-[#667085] py-4 px-3 rounded-xl bg-[#F7F8FA] border border-dashed border-[#E6EAF0]">
                    No routine tasks added yet. Add one above or pick a common routine below.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {tasksDraft.map((task, idx) => (
                      <div
                        key={`${task}-${idx}`}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs text-[#263044]"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <CheckCircle2 size={14} className="text-[#065F46] shrink-0" />
                          <span className="truncate">{task}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => removeTask(idx)}
                          aria-label={`Remove ${task}`}
                          className="p-1.5 rounded-lg text-[#667085] hover:text-[#991B1B] hover:bg-[#FEE2E2]/60 cursor-pointer shrink-0"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-2 space-y-2">
                  <p className="text-[11px] font-semibold text-[#667085]">
                    Quick-add common routines:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_ROUTINE_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl}
                        type="button"
                        onClick={() => addTask(tpl)}
                        className="px-2.5 py-1.5 rounded-lg border border-[#E6EAF0] bg-white hover:border-[#212E61] text-[11px] font-medium text-[#263044] transition-colors cursor-pointer"
                      >
                        + {tpl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
