import React, { useEffect, useMemo, useState } from "react";
import {
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Sparkles,
  TrendingUp,
  UserPlus,
} from "lucide-react";
import { collection, doc, onSnapshot, setDoc, updateDoc } from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import { formatNaira, SERVICE_TIERS } from "../../lib/vacsTypes";
import { useDispatchHubs } from "../../lib/nigeriaLocations";
import { formatWatTime } from "../../lib/nigeriaTime";
import { safeParseJson } from "../../lib/safeJson";

export type CrmStage =
  | "NEW_LEAD"
  | "QUALIFIED"
  | "ASSESSMENT_BOOKED"
  | "PROPOSAL_SENT"
  | "WON_CLIENT"
  | "ARCHIVED";

interface OutreachNote {
  id: string;
  channel: "CALL" | "WHATSAPP" | "EMAIL" | "IN_PERSON";
  summary: string;
  actorName: string;
  createdAtIso: string;
  createdAtWat: string;
}

interface CrmLead {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  source: string;
  stage: CrmStage;
  branchId: string;
  stateLga: string;
  serviceInterest: string;
  estimatedMonthlyNgn: number;
  assignedToName: string;
  assignedToRole: string;
  notes: string;
  nextFollowUpIso: string;
  outreachHistory: OutreachNote[];
  createdAtIso: string;
  updatedAtIso: string;
}

const STAGE_META: Record<CrmStage, { label: string; style: string }> = {
  NEW_LEAD: {
    label: "New Lead",
    style: "bg-[#EEF6F6] text-[#0F4C5C] border-[#CFE0E5]",
  },
  QUALIFIED: {
    label: "Qualified",
    style: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
  },
  ASSESSMENT_BOOKED: {
    label: "Checklist Booked",
    style: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
  },
  PROPOSAL_SENT: {
    label: "Quote Sent",
    style: "bg-[#F3E8FF] text-[#6B21A8] border-[#E9D5FF]",
  },
  WON_CLIENT: {
    label: "Active Client",
    style: "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]",
  },
  ARCHIVED: {
    label: "Closed",
    style: "bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]",
  },
};

export default function CrmPipelineModule({
  user,
  isSuper = false,
  branchId = "owerri",
}: {
  user: any;
  isSuper?: boolean;
  branchId?: string;
}) {
  const dispatchHubs = useDispatchHubs();
  const [leads, setLeads] = useState<CrmLead[]>([]);
  const [enrollments, setEnrollments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [stageFilter, setStageFilter] = useState<CrmStage | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Add lead state
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [source, setSource] = useState("Diaspora Family Referral");
  const [leadBranch, setLeadBranch] = useState(branchId || "owerri");
  const [stateLga, setStateLga] = useState("Owerri, Imo State");
  const [serviceInterest, setServiceInterest] = useState(SERVICE_TIERS[1].name);
  const [estimatedMonthlyNgn, setEstimatedMonthlyNgn] = useState("110000");
  const [notes, setNotes] = useState("");

  // Outreach entry state
  const [outreachChannel, setOutreachChannel] = useState<"CALL" | "WHATSAPP" | "EMAIL" | "IN_PERSON">("WHATSAPP");
  const [outreachSummary, setOutreachSummary] = useState("");
  const [saving, setSaving] = useState(false);

  const isHrOfficer = String(user?.role || "").toUpperCase() === "HR";
  const isGlobalCrm = isSuper || isHrOfficer;
  const actorRoleHeader = isSuper ? "SUPERADMIN" : isHrOfficer ? "HR" : "ADMIN";

  const loadFromServer = async () => {
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch(`/api/crm/leads${!isGlobalCrm && branchId ? `?branchId=${encodeURIComponent(branchId)}` : ""}`, {
        headers: {
          "x-vacs-role": actorRoleHeader,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.leads)) {
          setLeads(data.leads);
        }
      }
    } catch {
      // Fallback to live Firestore stream below
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFromServer();

    const unsubLeads = onSnapshot(
      collection(db, "crm_leads"),
      (snap) => {
        const fsList = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as CrmLead[];
        if (fsList.length > 0) {
          setLeads((prev) => {
            const byId = new Map<string, CrmLead>();
            for (const p of prev) byId.set(p.id, p);
            for (const f of fsList) byId.set(f.id, { ...(byId.get(f.id) || {}), ...f });
            return Array.from(byId.values()).sort((a, b) =>
              String(b.updatedAtIso || "").localeCompare(String(a.updatedAtIso || ""))
            );
          });
        }
      },
      () => {}
    );

    const unsubEnroll = onSnapshot(
      collection(db, "client_enrollments"),
      (snap) => {
        setEnrollments(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );

    return () => {
      unsubLeads();
      unsubEnroll();
    };
  }, [isSuper, branchId]);

  const scopedLeads = useMemo(() => {
    return leads
      .filter((l) => isGlobalCrm || !branchId || branchId === "global" || l.branchId === branchId)
      .filter((l) => stageFilter === "ALL" || l.stage === stageFilter)
      .filter((l) => {
        if (!search.trim()) return true;
        const q = search.trim().toLowerCase();
        return (
          String(l.fullName || "").toLowerCase().includes(q) ||
          String(l.phone || "").toLowerCase().includes(q) ||
          String(l.email || "").toLowerCase().includes(q) ||
          String(l.serviceInterest || "").toLowerCase().includes(q)
        );
      });
  }, [leads, isSuper, branchId, stageFilter, search]);

  const selectedLead = useMemo(
    () => scopedLeads.find((l) => l.id === selectedLeadId) || scopedLeads[0] || null,
    [scopedLeads, selectedLeadId]
  );

  const pipelineValueNgn = useMemo(
    () =>
      scopedLeads
        .filter((l) => l.stage !== "ARCHIVED")
        .reduce((acc, l) => acc + Number(l.estimatedMonthlyNgn || 0), 0),
    [scopedLeads]
  );

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch("/api/crm/leads", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-vacs-role": actorRoleHeader,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          source,
          branchId: leadBranch,
          stateLga: stateLga.trim(),
          serviceInterest,
          estimatedMonthlyNgn: Number(estimatedMonthlyNgn || 0),
          assignedToName: user?.fullName || user?.email || "Care Coordinator",
          assignedToRole: isSuper ? "SUPERADMIN" : isHrOfficer ? "HR" : "COORDINATOR",
          notes: notes.trim(),
        }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || "Could not save lead.");

      if (data.lead) {
        try {
          await setDoc(doc(db, "crm_leads", data.lead.id), data.lead, { merge: true });
        } catch {
          // SQLite remains authoritative if offline
        }
        setLeads((prev) => [data.lead, ...prev.filter((x) => x.id !== data.lead.id)]);
        setSelectedLeadId(data.lead.id);
      }

      setFullName("");
      setPhone("");
      setEmail("");
      setNotes("");
      setShowAddForm(false);
      setFeedback({ type: "ok", text: "Prospective client saved to the Sales & Marketing pipeline." });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Failed to create lead." });
    } finally {
      setSaving(false);
    }
  };

  const handleStageChange = async (lead: CrmLead, nextStage: CrmStage) => {
    setFeedback(null);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch(`/api/crm/leads/${encodeURIComponent(lead.id)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-vacs-role": actorRoleHeader,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ stage: nextStage }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || "Stage update failed.");
      if (data.lead) {
        setLeads((prev) => prev.map((x) => (x.id === lead.id ? data.lead : x)));
        try {
          await updateDoc(doc(db, "crm_leads", lead.id), {
            stage: nextStage,
            updatedAtIso: data.lead.updatedAtIso,
          });
        } catch {
          // ignore if doc wasn't synced yet
        }
      }
      setFeedback({ type: "ok", text: `Updated ${lead.fullName} to "${STAGE_META[nextStage].label}".` });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Could not update lead stage." });
    }
  };

  const handleLogOutreach = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLead || !outreachSummary.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch(`/api/crm/leads/${encodeURIComponent(selectedLead.id)}/outreach`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-vacs-role": actorRoleHeader,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          channel: outreachChannel,
          summary: outreachSummary.trim(),
          actorName: user?.fullName || user?.email || "Staff Member",
        }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || "Could not log outreach.");
      if (data.lead) {
        setLeads((prev) => prev.map((x) => (x.id === selectedLead.id ? data.lead : x)));
        try {
          await setDoc(doc(db, "crm_leads", selectedLead.id), data.lead, { merge: true });
        } catch {
          // ignore
        }
      }
      setOutreachSummary("");
      setFeedback({ type: "ok", text: "Outreach note recorded." });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Could not log outreach." });
    } finally {
      setSaving(false);
    }
  };

  const handleImportEnrollments = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const existingEmails = new Set(leads.map((l) => String(l.email || "").toLowerCase()).filter(Boolean));
      const candidates = enrollments
        .filter((e) => {
          const em = String(e.whatsappOrEmail || e.email || "").toLowerCase().trim();
          return !em || !existingEmails.has(em);
        })
        .slice(0, 15);
      if (candidates.length === 0) {
        setFeedback({ type: "ok", text: "All current care requests are already in the CRM pipeline." });
        setSaving(false);
        return;
      }
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      let imported = 0;
      for (const c of candidates) {
        const res = await fetch("/api/crm/leads", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-vacs-role": actorRoleHeader,
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            id: `CRM-ENR-${c.id}`,
            fullName: c.clientName || c.contactName || "Care Inquiry",
            email: String(c.whatsappOrEmail || "").includes("@") ? c.whatsappOrEmail : "",
            phone: String(c.whatsappOrEmail || "").includes("@") ? "" : String(c.whatsappOrEmail || ""),
            source: "Client Care Request Form",
            branchId: c.branchId || branchId || "owerri",
            stateLga: c.stateLga || "Owerri, Imo State",
            serviceInterest: c.serviceTier || SERVICE_TIERS[1].name,
            estimatedMonthlyNgn: 110000,
            assignedToName: user?.fullName || "Branch Coordinator",
            assignedToRole: isSuper ? "SUPERADMIN" : isHrOfficer ? "HR" : "COORDINATOR",
            notes: `Imported from Client Enrollment (${c.status || "PENDING"})`,
          }),
        });
        if (res.ok) imported += 1;
      }
      await loadFromServer();
      setFeedback({ type: "ok", text: `Synced ${imported} care request(s) into CRM pipeline.` });
    } catch {
      setFeedback({ type: "err", text: "Could not sync care requests right now." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 font-sans text-[#263044]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#EEF6F6] text-[#0F4C5C] border border-[#CFE0E5] text-xs font-semibold">
            <Briefcase size={13} />
            Sales &amp; Marketing · CRM
          </span>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight mt-2">
            Prospective Client Pipeline &amp; Outreach
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Track new family inquiries, home checklist bookings, and follow-up calls separately from staff job applications.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleImportEnrollments}
            disabled={saving}
            className="h-11 px-4 rounded-xl text-xs font-semibold gap-2"
          >
            <Sparkles size={15} />
            Sync Care Requests
          </Button>
          <Button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="h-11 px-5 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold gap-2"
          >
            <Plus size={15} />
            Add New Lead
          </Button>
        </div>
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
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-bold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#212E61] text-white rounded-2xl p-5 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Active Pipeline Value
          </p>
          <p className="text-2xl font-bold tabular-nums">{formatNaira(pipelineValueNgn)}</p>
          <p className="text-xs text-slate-300">Estimated monthly recurring care</p>
        </div>
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
            Open Leads
          </p>
          <p className="text-2xl font-bold text-[#212E61] tabular-nums">
            {scopedLeads.filter((l) => l.stage !== "WON_CLIENT" && l.stage !== "ARCHIVED").length}
          </p>
          <p className="text-xs text-[#667085]">Awaiting quote or home checklist</p>
        </div>
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
            Converted Clients
          </p>
          <p className="text-2xl font-bold text-[#065F46] tabular-nums">
            {scopedLeads.filter((l) => l.stage === "WON_CLIENT").length}
          </p>
          <p className="text-xs text-[#667085]">Active paying family plans</p>
        </div>
      </div>

      {/* Add Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateLead}
          className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs"
        >
          <h3 className="text-base font-bold text-[#212E61] flex items-center gap-2">
            <UserPlus size={18} /> Add Prospective Family Lead
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">
                Family / Sponsor Name *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Dr. Emeka Okafor"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">
                Phone / WhatsApp
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+234 803..."
                className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="family@example.com"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">
                Lead Source
              </label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
              >
                <option value="Diaspora Family Referral">Diaspora Family Referral</option>
                <option value="Website Care Request">Website Care Request</option>
                <option value="Hospital Social Worker">Hospital Social Worker</option>
                <option value="Direct WhatsApp Inquiry">Direct WhatsApp Inquiry</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">
                Branch Hub
              </label>
              <select
                value={leadBranch}
                onChange={(e) => setLeadBranch(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
              >
                {dispatchHubs.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">
                Care Tier Interest
              </label>
              <select
                value={serviceInterest}
                onChange={(e) => setServiceInterest(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
              >
                {SERVICE_TIERS.map((t) => (
                  <option key={t.id} value={t.name}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">
                Est. Monthly Budget (₦)
              </label>
              <input
                type="number"
                value={estimatedMonthlyNgn}
                onChange={(e) => setEstimatedMonthlyNgn(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">
                State / City
              </label>
              <input
                type="text"
                value={stateLga}
                onChange={(e) => setStateLga(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#667085] mb-1">
              Initial Care Needs Note
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Summarize family preferences, urgency, or preferred start date..."
              className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setShowAddForm(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Lead"}
            </Button>
          </div>
        </form>
      )}

      {/* Filter Row */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="relative w-full md:w-72">
          <Search size={15} className="absolute left-3.5 top-3.5 text-[#667085]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search leads by name, phone, plan..."
            className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(["ALL", "NEW_LEAD", "QUALIFIED", "ASSESSMENT_BOOKED", "PROPOSAL_SENT", "WON_CLIENT"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStageFilter(st)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors",
                stageFilter === st
                  ? "bg-[#212E61] text-white"
                  : "bg-[#F7F8FA] text-[#475569] hover:bg-slate-200"
              )}
            >
              {st === "ALL" ? "All Stages" : STAGE_META[st].label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Leads List */}
        <div className="lg:col-span-7 space-y-3">
          {loading ? (
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-10 text-center text-sm text-[#667085]">
              Loading client pipeline...
            </div>
          ) : scopedLeads.length === 0 ? (
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-10 text-center space-y-3">
              <TrendingUp size={28} className="mx-auto text-[#212E61]" />
              <p className="text-sm font-semibold text-[#212E61]">No Leads in This Filter</p>
              <p className="text-xs text-[#667085]">
                Add a prospective family lead or click Sync Care Requests to bring website inquiries into CRM.
              </p>
            </div>
          ) : (
            scopedLeads.map((lead) => {
              const meta = STAGE_META[lead.stage] || STAGE_META.NEW_LEAD;
              const isSelected = selectedLead?.id === lead.id;
              return (
                <div
                  key={lead.id}
                  onClick={() => setSelectedLeadId(lead.id)}
                  className={cn(
                    "bg-white border rounded-2xl p-4 sm:p-5 cursor-pointer transition-all space-y-3",
                    isSelected
                      ? "border-[#212E61] ring-2 ring-[#212E61]/15"
                      : "border-[#E6EAF0] hover:border-[#212E61]/40"
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-[#212E61]">{lead.fullName}</h3>
                      <p className="text-xs text-[#667085] mt-0.5">
                        {lead.serviceInterest} · {lead.stateLga || lead.branchId}
                      </p>
                    </div>
                    <span className={cn("px-2.5 py-1 rounded-md text-xs font-semibold border", meta.style)}>
                      {meta.label}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
                    <span className="font-semibold text-[#263044] tabular-nums">
                      Est. {formatNaira(lead.estimatedMonthlyNgn || 0)}/mo
                    </span>
                    <span>Source: {lead.source}</span>
                    <span>
                      {(lead.outreachHistory || []).length} outreach log(s)
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Outreach & Stage Detail Panel */}
        <div className="lg:col-span-5">
          {selectedLead ? (
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5 sticky top-4">
              <div className="border-b border-[#E6EAF0] pb-4 space-y-2">
                <p className="text-xs font-mono text-[#667085]">{selectedLead.id}</p>
                <h3 className="text-lg font-bold text-[#212E61]">{selectedLead.fullName}</h3>
                <div className="flex flex-wrap gap-3 text-xs text-[#475569]">
                  {selectedLead.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone size={12} /> {selectedLead.phone}
                    </span>
                  )}
                  {selectedLead.email && (
                    <span className="inline-flex items-center gap-1">
                      <Mail size={12} /> {selectedLead.email}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Building2 size={12} /> {String(selectedLead.branchId || "owerri").toUpperCase()}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Pipeline Stage
                </label>
                <select
                  value={selectedLead.stage}
                  onChange={(e) => handleStageChange(selectedLead, e.target.value as CrmStage)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-semibold text-[#212E61]"
                >
                  {(Object.keys(STAGE_META) as CrmStage[]).map((st) => (
                    <option key={st} value={st}>
                      {STAGE_META[st].label}
                    </option>
                  ))}
                </select>
              </div>

              {selectedLead.notes && (
                <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs text-[#475569]">
                  <strong className="text-[#212E61]">Care Notes:</strong> {selectedLead.notes}
                </div>
              )}

              <form onSubmit={handleLogOutreach} className="space-y-3 border-t border-[#E6EAF0] pt-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                  Log Outreach Touchpoint
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(["WHATSAPP", "CALL", "EMAIL", "IN_PERSON"] as const).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => setOutreachChannel(ch)}
                      className={cn(
                        "h-9 rounded-lg text-xs font-semibold border cursor-pointer",
                        outreachChannel === ch
                          ? "bg-[#212E61] text-white border-[#212E61]"
                          : "bg-white text-[#475569] border-[#E6EAF0]"
                      )}
                    >
                      {ch.replace("_", " ")}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={2}
                  required
                  value={outreachSummary}
                  onChange={(e) => setOutreachSummary(e.target.value)}
                  placeholder="Record what was discussed or promised..."
                  className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                />
                <Button type="submit" disabled={saving} className="w-full h-10 text-xs font-semibold gap-2">
                  <MessageSquare size={14} />
                  {saving ? "Saving Note..." : "Add Outreach Note"}
                </Button>
              </form>

              <div className="space-y-2.5 border-t border-[#E6EAF0] pt-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#667085]">
                  Outreach History ({(selectedLead.outreachHistory || []).length})
                </p>
                {(selectedLead.outreachHistory || []).length === 0 ? (
                  <p className="text-xs text-[#667085]">No calls or messages logged yet.</p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {(selectedLead.outreachHistory || []).map((item) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs space-y-1"
                      >
                        <div className="flex justify-between font-semibold text-[#212E61]">
                          <span>{item.channel}</span>
                          <span className="font-mono text-[#667085]">
                            {item.createdAtWat || formatWatTime(item.createdAtIso, false)}
                          </span>
                        </div>
                        <p className="text-[#263044]">{item.summary}</p>
                        <p className="text-[11px] text-[#667085]">By {item.actorName}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-8 text-center text-xs text-[#667085]">
              Select a lead from the left to inspect outreach history or update stage.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
