import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Ban,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Mail,
  Megaphone,
  MessageSquare,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  Video,
} from "lucide-react";
import { Link } from "react-router-dom";
import { collection, doc, onSnapshot, setDoc, updateDoc } from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import { formatNaira, SERVICE_TIERS } from "../../lib/vacsTypes";
import { useDispatchHubs } from "../../lib/nigeriaLocations";
import { formatWatTime } from "../../lib/nigeriaTime";
import { safeParseJson } from "../../lib/safeJson";
import {
  CREATOR_OUTREACH_STATUSES,
  CREATOR_VERIFICATION_CHECKS,
  CreatorOutreachStatus,
  buildCreatorFirstOutreachMessage,
} from "../../lib/creatorOutreachRegister";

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
  leadType?: "CLIENT" | "CREATOR_OUTREACH";
  batchLabel?: string;
  batchOrder?: number;
  contentFit?: string;
  campaignFit?: string;
  profileUrl?: string;
  profileLinkLabel?: string;
  isDiscoveryLink?: boolean;
  contactStatus?: string;
  outreachStatus?: CreatorOutreachStatus | string;
  fixedFeeQuoteNgn?: number;
  isExcluded?: boolean;
  exclusionReason?: string;
  verificationChecks?: Record<string, boolean>;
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

const OUTREACH_STATUS_STYLE: Record<string, string> = {
  "Not contacted": "bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]",
  Contacted: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
  Replied: "bg-[#EEF6F6] text-[#0F4C5C] border-[#A3C7CF]",
  Interested: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
  "Terms requested": "bg-[#F3E8FF] text-[#6B21A8] border-[#E9D5FF]",
  "Commission accepted": "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]",
  "Fixed-fee only": "bg-[#FFEDD5] text-[#9A3412] border-[#FED7AA]",
  Declined: "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]",
  "No response": "bg-[#F8FAFC] text-[#64748B] border-[#E2E8F0]",
  "Verified / not suitable": "bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]",
};

const BATCH_OPTIONS = [
  "ALL_ACTIVE",
  "Batch 1 — Priority",
  "Batch 2 — National",
  "Batch 3 — Niche & Community",
  "Excluded",
] as const;

const cleanWhatsAppDigits = (phone: string): string => {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0") && digits.length === 11) {
    return `234${digits.slice(1)}`;
  }
  return digits;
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
  const isHrOfficer = String(user?.role || "").toUpperCase() === "HR";
  const isGlobalCrm = isSuper || isHrOfficer;
  const actorRoleHeader = isSuper ? "SUPERADMIN" : isHrOfficer ? "HR" : "ADMIN";

  const getInitialTab = (): "CLIENTS" | "CREATORS" => {
    if (!isGlobalCrm || typeof window === "undefined") return "CLIENTS";
    const params = new URLSearchParams(window.location.search);
    if (params.get("tab") === "creators" || window.location.hash === "#creators") {
      return "CREATORS";
    }
    return "CLIENTS";
  };

  const [crmTab, setCrmTab] = useState<"CLIENTS" | "CREATORS">(getInitialTab);

  // Client pipeline state
  const [leads, setLeads] = useState<CrmLead[]>([]);
  const [enrollments, setEnrollments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [stageFilter, setStageFilter] = useState<CrmStage | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  // Creator outreach state
  const [creators, setCreators] = useState<CrmLead[]>([]);
  const [creatorsLoading, setCreatorsLoading] = useState(false);
  const [creatorSearch, setCreatorSearch] = useState("");
  const [batchFilter, setBatchFilter] = useState<string>("ALL_ACTIVE");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [campaignFilter, setCampaignFilter] = useState<string>("ALL");
  const [selectedCreatorId, setSelectedCreatorId] = useState<string | null>(null);
  const [showAddCreatorForm, setShowAddCreatorForm] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Creator edit draft state
  const [editEmail, setEditEmail] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editContactStatus, setEditContactStatus] = useState("");
  const [editProfileUrl, setEditProfileUrl] = useState("");
  const [editOutreachStatus, setEditOutreachStatus] = useState<string>("Not contacted");
  const [editFixedFee, setEditFixedFee] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [promoteEmail, setPromoteEmail] = useState("");

  // Add creator form
  const [newCrName, setNewCrName] = useState("");
  const [newCrBatch, setNewCrBatch] = useState("Batch 1 — Priority");
  const [newCrLocation, setNewCrLocation] = useState("Nigeria");
  const [newCrContentFit, setNewCrContentFit] = useState("Lifestyle / UGC");
  const [newCrCampaignFit, setNewCrCampaignFit] = useState("Both campaigns");
  const [newCrEmail, setNewCrEmail] = useState("");
  const [newCrPhone, setNewCrPhone] = useState("");
  const [newCrProfileUrl, setNewCrProfileUrl] = useState("");
  const [newCrNotes, setNewCrNotes] = useState("");

  // Shared feedback & outreach form state
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [outreachChannel, setOutreachChannel] = useState<"CALL" | "WHATSAPP" | "EMAIL" | "IN_PERSON">("WHATSAPP");
  const [outreachSummary, setOutreachSummary] = useState("");
  const [saving, setSaving] = useState(false);

  // Add client lead state
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [source, setSource] = useState("Diaspora Family Referral");
  const [leadBranch, setLeadBranch] = useState(branchId || "owerri");
  const [stateLga, setStateLga] = useState("Owerri, Imo State");
  const [serviceInterest, setServiceInterest] = useState(SERVICE_TIERS[1].name);
  const [estimatedMonthlyNgn, setEstimatedMonthlyNgn] = useState("110000");
  const [notes, setNotes] = useState("");

  const getHeaders = useCallback(async () => {
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    return {
      "Content-Type": "application/json",
      "x-vacs-role": actorRoleHeader,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }, [actorRoleHeader]);

  const loadClientLeads = useCallback(async () => {
    try {
      const headers = await getHeaders();
      const params = new URLSearchParams({ leadType: "CLIENT" });
      if (!isGlobalCrm && branchId) params.set("branchId", branchId);
      const res = await fetch(`/api/crm/leads?${params.toString()}`, { headers });
      if (res.ok) {
        const data = await safeParseJson(res);
        if (Array.isArray(data.leads)) {
          const incoming = data.leads.filter((l: CrmLead) => l.leadType !== "CREATOR_OUTREACH");
          setLeads((prev) => {
            // Merge non-destructively so Firestore-synced leads are never wiped by an empty server response
            const byId = new Map<string, CrmLead>();
            for (const p of prev) {
              if (p.leadType !== "CREATOR_OUTREACH") byId.set(p.id, p);
            }
            for (const item of incoming) {
              byId.set(item.id, { ...(byId.get(item.id) || {}), ...item });
            }
            return Array.from(byId.values()).sort((a, b) =>
              String(b.updatedAtIso || "").localeCompare(String(a.updatedAtIso || ""))
            );
          });
        }
      }
    } catch {
      // Fallback to live Firestore stream below
    } finally {
      setLoading(false);
    }
  }, [getHeaders, isGlobalCrm, branchId]);

  const loadCreators = useCallback(async (): Promise<{ ok: boolean; count: number; error?: string }> => {
    if (!isGlobalCrm) return { ok: false, count: 0, error: "Restricted" };
    setCreatorsLoading(true);
    try {
      const headers = await getHeaders();
      const res = await fetch("/api/crm/leads?leadType=CREATOR_OUTREACH", { headers });
      const data = await safeParseJson(res);
      if (!res.ok) {
        return {
          ok: false,
          count: 0,
          error:
            res.status === 401 || res.status === 403
              ? "Please sign in as Super Admin or HR to load the creator register."
              : data?.error || "Could not load creator register.",
        };
      }
      if (Array.isArray(data.leads)) {
        const incoming = data.leads as CrmLead[];
        setCreators((prev) => {
          // Never wipe an already-loaded register if an unexpected empty array comes back
          if (incoming.length === 0 && prev.length > 0) return prev;
          const byId = new Map<string, CrmLead>();
          for (const item of incoming) {
            byId.set(item.id, item);
          }
          return Array.from(byId.values());
        });
        return { ok: true, count: incoming.length };
      }
      return { ok: false, count: 0, error: "Unexpected response from server." };
    } catch {
      return { ok: false, count: 0, error: "Network issue while loading creator register. Existing records were kept." };
    } finally {
      setCreatorsLoading(false);
    }
  }, [getHeaders, isGlobalCrm]);

  useEffect(() => {
    loadClientLeads();
    if (isGlobalCrm) {
      loadCreators();
    }

    const unsubLeads = onSnapshot(
      collection(db, "crm_leads"),
      (snap) => {
        const fsList = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }) as CrmLead)
          .filter((l) => l.leadType !== "CREATOR_OUTREACH");
        if (fsList.length > 0) {
          setLeads((prev) => {
            const byId = new Map<string, CrmLead>();
            for (const p of prev) {
              if (p.leadType !== "CREATOR_OUTREACH") byId.set(p.id, p);
            }
            for (const f of fsList) {
              byId.set(f.id, { ...(byId.get(f.id) || {}), ...f });
            }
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
  }, [loadClientLeads, loadCreators, isGlobalCrm]);

  // Client pipeline computed views
  const scopedLeads = useMemo(() => {
    return leads
      .filter((l) => l.leadType !== "CREATOR_OUTREACH")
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
  }, [leads, isGlobalCrm, branchId, stageFilter, search]);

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

  // Creator outreach computed stats & filtered view
  const creatorStats = useMemo(() => {
    const active = creators.filter((c) => !c.isExcluded);
    const excluded = creators.filter((c) => Boolean(c.isExcluded));
    return {
      totalActive: active.length,
      batch1: active.filter((c) => String(c.batchLabel || "").startsWith("Batch 1")).length,
      contacted: active.filter((c) => c.outreachStatus && c.outreachStatus !== "Not contacted").length,
      interested: active.filter((c) =>
        ["Replied", "Interested", "Terms requested"].includes(String(c.outreachStatus || ""))
      ).length,
      accepted: active.filter((c) => c.outreachStatus === "Commission accepted").length,
      fixedFee: active.filter((c) => c.outreachStatus === "Fixed-fee only").length,
      excludedCount: excluded.length,
    };
  }, [creators]);

  const filteredCreators = useMemo(() => {
    return creators
      .filter((c) => {
        if (batchFilter === "ALL_ACTIVE") return !c.isExcluded;
        if (batchFilter === "Excluded") return Boolean(c.isExcluded);
        return !c.isExcluded && c.batchLabel === batchFilter;
      })
      .filter((c) => statusFilter === "ALL" || (c.outreachStatus || "Not contacted") === statusFilter)
      .filter((c) => {
        if (campaignFilter === "ALL") return true;
        const fit = String(c.campaignFit || "").toLowerCase();
        if (campaignFilter === "E-Academy") return fit.includes("e-academy") || fit.includes("both");
        if (campaignFilter === "Home Care") return fit.includes("home care") || fit.includes("both");
        if (campaignFilter === "Both") return fit.includes("both");
        return true;
      })
      .filter((c) => {
        if (!creatorSearch.trim()) return true;
        const q = creatorSearch.trim().toLowerCase();
        return (
          String(c.fullName || "").toLowerCase().includes(q) ||
          String(c.stateLga || "").toLowerCase().includes(q) ||
          String(c.contentFit || "").toLowerCase().includes(q) ||
          String(c.campaignFit || "").toLowerCase().includes(q) ||
          String(c.email || "").toLowerCase().includes(q) ||
          String(c.phone || "").toLowerCase().includes(q)
        );
      });
  }, [creators, batchFilter, statusFilter, campaignFilter, creatorSearch]);

  const selectedCreator = useMemo(
    () => filteredCreators.find((c) => c.id === selectedCreatorId) || filteredCreators[0] || null,
    [filteredCreators, selectedCreatorId]
  );

  // Sync edit form fields whenever selected creator changes
  useEffect(() => {
    if (!selectedCreator) return;
    setEditEmail(selectedCreator.email || "");
    setEditPhone(selectedCreator.phone || "");
    setEditContactStatus(selectedCreator.contactStatus || "");
    setEditProfileUrl(selectedCreator.profileUrl || "");
    setEditOutreachStatus(selectedCreator.outreachStatus || "Not contacted");
    setEditFixedFee(
      selectedCreator.fixedFeeQuoteNgn ? String(selectedCreator.fixedFeeQuoteNgn) : ""
    );
    setEditNotes(selectedCreator.notes || "");
    setPromoteEmail(selectedCreator.email || "");
  }, [selectedCreator?.id, selectedCreator?.updatedAtIso]);

  const handleCopyText = async (key: string, value: string) => {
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

  // Client lead handlers
  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const headers = await getHeaders();
      const res = await fetch("/api/crm/leads", {
        method: "POST",
        headers,
        body: JSON.stringify({
          leadType: "CLIENT",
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
      setFeedback({ type: "ok", text: "Family lead saved to the client pipeline." });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Failed to save lead." });
    } finally {
      setSaving(false);
    }
  };

  const handleStageChange = async (lead: CrmLead, nextStage: CrmStage) => {
    setFeedback(null);
    try {
      const headers = await getHeaders();
      const res = await fetch(`/api/crm/leads/${encodeURIComponent(lead.id)}`, {
        method: "PATCH",
        headers,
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

  const handleLogOutreach = async (e: React.FormEvent, target: CrmLead | null, isCreatorTarget = false) => {
    e.preventDefault();
    if (!target || !outreachSummary.trim()) return;
    if (target.isExcluded) {
      setFeedback({ type: "err", text: "This creator is marked Do Not Contact. Outreach is blocked." });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const headers = await getHeaders();
      const res = await fetch(`/api/crm/leads/${encodeURIComponent(target.id)}/outreach`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          channel: outreachChannel,
          summary: outreachSummary.trim(),
          actorName: user?.fullName || user?.email || "Staff Member",
        }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || "Could not log outreach.");
      if (data.lead) {
        if (isCreatorTarget) {
          setCreators((prev) => prev.map((x) => (x.id === target.id ? data.lead : x)));
        } else {
          setLeads((prev) => prev.map((x) => (x.id === target.id ? data.lead : x)));
          try {
            await setDoc(doc(db, "crm_leads", target.id), data.lead, { merge: true });
          } catch {
            // ignore
          }
        }
      }
      setOutreachSummary("");
      setFeedback({ type: "ok", text: "Outreach note saved." });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Could not save outreach note." });
    } finally {
      setSaving(false);
    }
  };

  const handleImportEnrollments = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const existingIds = new Set(leads.map((l) => String(l.id || "")));
      const existingEmails = new Set(leads.map((l) => String(l.email || "").toLowerCase()).filter(Boolean));
      const candidates = enrollments
        .filter((e) => {
          const targetId = `CRM-ENR-${e.id}`;
          if (existingIds.has(targetId)) return false;
          const em = String(e.whatsappOrEmail || e.email || "").toLowerCase().trim();
          return !em || !existingEmails.has(em);
        })
        .slice(0, 15);
      if (candidates.length === 0) {
        setFeedback({ type: "ok", text: "All current care requests are already in the client pipeline." });
        setSaving(false);
        return;
      }
      const headers = await getHeaders();
      let imported = 0;
      let skipped = 0;
      for (const c of candidates) {
        const res = await fetch("/api/crm/leads", {
          method: "POST",
          headers,
          body: JSON.stringify({
            id: `CRM-ENR-${c.id}`,
            preserveIfExists: true,
            leadType: "CLIENT",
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
        if (res.ok) {
          const saved = await safeParseJson(res);
          if (saved.preserved) {
            skipped += 1;
          } else {
            imported += 1;
          }
          if (saved.lead) {
            setLeads((prev) => {
              const next = prev.filter((x) => x.id !== saved.lead.id);
              return [saved.lead, ...next];
            });
          }
        }
      }
      await loadClientLeads();
      setFeedback({
        type: "ok",
        text:
          imported > 0
            ? `Added ${imported} new care request(s).${skipped > 0 ? ` Kept ${skipped} existing lead(s) untouched.` : ""}`
            : "All current care requests are already safe in the pipeline.",
      });
    } catch {
      setFeedback({ type: "err", text: "Could not sync care requests right now. Existing records were kept." });
    } finally {
      setSaving(false);
    }
  };

  // Creator outreach handlers
  const handleResyncRegister = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const headers = await getHeaders();
      const res = await fetch("/api/crm/creators/seed-register", {
        method: "POST",
        headers,
      });
      const data = await safeParseJson(res);
      if (!res.ok) {
        throw new Error(
          res.status === 401 || res.status === 403
            ? "Please sign in as Super Admin or HR to re-sync the register."
            : data.error || "Could not re-sync register."
        );
      }

      if (Array.isArray(data.leads) && data.leads.length > 0) {
        setCreators(data.leads as CrmLead[]);
      } else {
        const reloadResult = await loadCreators();
        if (!reloadResult.ok) {
          throw new Error(reloadResult.error || "Register synced, but could not refresh the list. Existing records were kept.");
        }
      }

      // Clear hiding filters so synced rows are immediately visible
      setCreatorSearch("");
      setStatusFilter("ALL");
      setCampaignFilter("ALL");
      if (batchFilter === "Excluded") setBatchFilter("ALL_ACTIVE");

      setFeedback({
        type: "ok",
        text:
          Number(data.inserted || 0) > 0
            ? `Added ${data.inserted} missing creator record(s). All existing edits were kept safe.`
            : `Register is up to date (${data.totalRegisterEntries || 41} records checked, all existing edits kept safe).`,
      });
    } catch (err: any) {
      setFeedback({
        type: "err",
        text: err?.message || "Could not re-sync register. Existing records were kept.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCreator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCrName.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const headers = await getHeaders();
      const res = await fetch("/api/crm/leads", {
        method: "POST",
        headers,
        body: JSON.stringify({
          leadType: "CREATOR_OUTREACH",
          fullName: newCrName.trim(),
          batchLabel: newCrBatch,
          batchOrder: 90,
          stateLga: newCrLocation.trim() || "Nigeria",
          branchId: "global",
          contentFit: newCrContentFit.trim(),
          campaignFit: newCrCampaignFit,
          serviceInterest: newCrCampaignFit,
          email: newCrEmail.trim(),
          phone: newCrPhone.trim(),
          profileUrl: newCrProfileUrl.trim(),
          profileLinkLabel: newCrProfileUrl.trim() ? "Creator link" : "",
          isDiscoveryLink: false,
          contactStatus: newCrEmail.trim() || newCrPhone.trim() ? "Added by team — verify before sending" : "Contact not listed yet",
          outreachStatus: "Not contacted",
          notes: newCrNotes.trim(),
          assignedToName: user?.fullName || "VACS Partnerships Team",
          assignedToRole: actorRoleHeader,
        }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || "Could not add creator.");
      if (data.lead) {
        setCreators((prev) => [data.lead, ...prev.filter((c) => c.id !== data.lead.id)]);
        setSelectedCreatorId(data.lead.id);
      }
      setNewCrName("");
      setNewCrEmail("");
      setNewCrPhone("");
      setNewCrProfileUrl("");
      setNewCrNotes("");
      setShowAddCreatorForm(false);
      setFeedback({ type: "ok", text: "New creator prospect added to the register." });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Could not add creator." });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCreatorDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCreator) return;
    setSaving(true);
    setFeedback(null);
    try {
      const headers = await getHeaders();
      const res = await fetch(`/api/crm/leads/${encodeURIComponent(selectedCreator.id)}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          email: editEmail.trim(),
          phone: editPhone.trim(),
          contactStatus: editContactStatus.trim(),
          profileUrl: editProfileUrl.trim(),
          outreachStatus: editOutreachStatus,
          fixedFeeQuoteNgn: Number(editFixedFee || 0),
          notes: editNotes.trim(),
        }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || "Could not save creator updates.");
      if (data.lead) {
        setCreators((prev) => prev.map((c) => (c.id === selectedCreator.id ? data.lead : c)));
      }
      setFeedback({ type: "ok", text: `Saved updates for ${selectedCreator.fullName}.` });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Could not save updates." });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleVerificationCheck = async (checkKey: string) => {
    if (!selectedCreator || selectedCreator.isExcluded) return;
    const current = selectedCreator.verificationChecks || {};
    const nextChecks = { ...current, [checkKey]: !current[checkKey] };
    setCreators((prev) =>
      prev.map((c) => (c.id === selectedCreator.id ? { ...c, verificationChecks: nextChecks } : c))
    );
    try {
      const headers = await getHeaders();
      const res = await fetch(`/api/crm/leads/${encodeURIComponent(selectedCreator.id)}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ verificationChecks: nextChecks }),
      });
      const data = await safeParseJson(res);
      if (res.ok && data.lead) {
        setCreators((prev) => prev.map((c) => (c.id === selectedCreator.id ? data.lead : c)));
      }
    } catch {
      // Revert if save fails
      setCreators((prev) =>
        prev.map((c) => (c.id === selectedCreator.id ? { ...c, verificationChecks: current } : c))
      );
      setFeedback({ type: "err", text: "Could not save checklist update." });
    }
  };

  const handlePromoteCreator = async () => {
    if (!selectedCreator || selectedCreator.isExcluded) return;
    const emailToUse = promoteEmail.trim().toLowerCase();
    if (!emailToUse || !emailToUse.includes("@")) {
      setFeedback({
        type: "err",
        text: "Please enter a valid creator email address before promoting to partner.",
      });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const headers = await getHeaders();
      const res = await fetch(`/api/crm/creators/${encodeURIComponent(selectedCreator.id)}/promote`, {
        method: "POST",
        headers,
        body: JSON.stringify({ email: emailToUse }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || "Could not promote creator.");
      if (data.lead) {
        setCreators((prev) => prev.map((c) => (c.id === selectedCreator.id ? data.lead : c)));
      }
      setFeedback({
        type: "ok",
        text: data.alreadyExisted
          ? `${selectedCreator.fullName} is already an active creator partner. CRM marked Commission Accepted.`
          : `${selectedCreator.fullName} promoted to an 8% Creator Partner. View them in Content Creator Program.`,
      });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Promotion failed." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 font-sans text-[#263044]">
      {/* Top CRM Mode Switcher (Super Admin & HR only) */}
      {isGlobalCrm && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-1.5 inline-flex flex-wrap gap-1.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setCrmTab("CLIENTS")}
            className={cn(
              "flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 min-h-[42px] rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer",
              crmTab === "CLIENTS"
                ? "bg-[#212E61] text-white"
                : "text-[#475569] hover:bg-[#F7F8FA]"
            )}
          >
            <Briefcase size={15} />
            <span>Family Client Pipeline</span>
            <span
              className={cn(
                "text-[11px] font-bold px-2 py-0.5 rounded-md tabular-nums",
                crmTab === "CLIENTS" ? "bg-white/15 text-white" : "bg-[#E6EAF0] text-[#212E61]"
              )}
            >
              {leads.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setCrmTab("CREATORS")}
            className={cn(
              "flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 min-h-[42px] rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer",
              crmTab === "CREATORS"
                ? "bg-[#212E61] text-white"
                : "text-[#475569] hover:bg-[#F7F8FA]"
            )}
          >
            <Megaphone size={15} />
            <span>Creator Outreach</span>
            <span
              className={cn(
                "text-[11px] font-bold px-2 py-0.5 rounded-md tabular-nums",
                crmTab === "CREATORS" ? "bg-[#CEA663] text-[#212E61]" : "bg-[#EEF6F6] text-[#0F4C5C]"
              )}
            >
              {creatorStats.totalActive}
            </span>
          </button>
        </div>
      )}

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
            className="text-xs font-bold cursor-pointer px-2 py-1"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 1: FAMILY CLIENT PIPELINE (kept strictly separate from creators) */}
      {/* =================================================================== */}
      {crmTab === "CLIENTS" && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#EEF6F6] text-[#0F4C5C] border border-[#CFE0E5] text-xs font-semibold">
                <Briefcase size={13} />
                Sales &amp; Marketing · CRM
              </span>
              <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight mt-2">
                Family Client Pipeline &amp; Outreach
              </h2>
              <p className="text-sm text-[#667085] mt-1">
                Track family inquiries, home checklist bookings, and follow-up calls separately from staff hiring and creator outreach.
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
                Add Family Lead
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-[#212E61] text-white rounded-2xl p-5 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Active Pipeline Value
              </p>
              <p className="text-2xl font-bold tabular-nums">{formatNaira(pipelineValueNgn)}</p>
              <p className="text-xs text-slate-300">Estimated monthly family care only</p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
                Open Family Leads
              </p>
              <p className="text-2xl font-bold text-[#212E61] tabular-nums">
                {scopedLeads.filter((l) => l.stage !== "WON_CLIENT" && l.stage !== "ARCHIVED").length}
              </p>
              <p className="text-xs text-[#667085]">Waiting for quote or home checklist</p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
                Active Clients
              </p>
              <p className="text-2xl font-bold text-[#065F46] tabular-nums">
                {scopedLeads.filter((l) => l.stage === "WON_CLIENT").length}
              </p>
              <p className="text-xs text-[#667085]">Paying family care plans</p>
            </div>
          </div>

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
                  Care Needs Note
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

          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <div className="relative w-full md:w-72">
              <Search size={15} className="absolute left-3.5 top-3 text-[#667085]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, phone, plan..."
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
                    "px-3 min-h-[36px] rounded-lg text-xs font-semibold cursor-pointer transition-colors",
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

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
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
                    Add a family lead or click Sync Care Requests to bring website requests here.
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
                        <span>{(lead.outreachHistory || []).length} note(s)</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="lg:col-span-5">
              {selectedLead ? (
                <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5 lg:sticky lg:top-4">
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
                    {isSuper && (
                      <div className="flex flex-wrap gap-2 pt-2">
                        <Link
                          to={`/admin/superadmin/feedback?tab=MEET&title=${encodeURIComponent(`Care Call: ${selectedLead.fullName}`)}&email=${encodeURIComponent(selectedLead.email || "")}&notes=${encodeURIComponent(`${selectedLead.serviceInterest || "Care inquiry"} (${selectedLead.stateLga || selectedLead.branchId || ""})`)}`}
                          className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-[#212E61] text-white text-xs font-semibold hover:bg-[#1A2550]"
                        >
                          <Video size={13} />
                          <span>Schedule Meet</span>
                        </Link>
                        <Link
                          to={`/admin/superadmin/feedback?tab=CONTACTS&name=${encodeURIComponent(selectedLead.fullName)}&email=${encodeURIComponent(selectedLead.email || "")}&phone=${encodeURIComponent(selectedLead.phone || "")}&group=${encodeURIComponent("VACS Family Lead")}&notes=${encodeURIComponent(`Stage: ${selectedLead.stage} | ${selectedLead.serviceInterest || ""}`)}`}
                          className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border border-[#E6EAF0] bg-[#F7F8FA] text-[#212E61] text-xs font-semibold hover:bg-[#EEF6F6]"
                        >
                          <Users size={13} />
                          <span>Save to Contacts</span>
                        </Link>
                      </div>
                    )}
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

                  <form
                    onSubmit={(e) => handleLogOutreach(e, selectedLead, false)}
                    className="space-y-3 border-t border-[#E6EAF0] pt-4"
                  >
                    <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                      Add Call or Message Note
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {(["WHATSAPP", "CALL", "EMAIL", "IN_PERSON"] as const).map((ch) => (
                        <button
                          key={ch}
                          type="button"
                          onClick={() => setOutreachChannel(ch)}
                          className={cn(
                            "min-h-[38px] rounded-lg text-xs font-semibold border cursor-pointer",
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
                      placeholder="Write what was discussed or promised..."
                      className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                    />
                    <Button type="submit" disabled={saving} className="w-full h-10 text-xs font-semibold gap-2">
                      <MessageSquare size={14} />
                      {saving ? "Saving..." : "Save Note"}
                    </Button>
                  </form>

                  <div className="space-y-2.5 border-t border-[#E6EAF0] pt-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#667085]">
                      Contact History ({(selectedLead.outreachHistory || []).length})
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
                  Select a family lead to view notes or update stage.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: CREATOR OUTREACH REGISTER (Batches 1-3 + Excluded Guard)     */}
      {/* =================================================================== */}
      {isGlobalCrm && crmTab === "CREATORS" && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-xs font-semibold">
                <Megaphone size={13} />
                Content Creator Partnerships · Zero-Upfront-Cost
              </span>
              <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight mt-2">
                Creator Outreach Register
              </h2>
              <p className="text-sm text-[#667085] mt-1">
                Track Batches 1–3 creator outreach for VACS E-Academy (8%→15% revenue share) and Home Care. Kept separate from family client revenue.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleResyncRegister}
                disabled={saving || creatorsLoading}
                className="h-11 px-4 rounded-xl text-xs font-semibold gap-2"
              >
                <RefreshCw size={14} className={creatorsLoading ? "animate-spin" : ""} />
                Re-sync Register
              </Button>
              <Button
                type="button"
                onClick={() => setShowAddCreatorForm((v) => !v)}
                className="h-11 px-5 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold gap-2"
              >
                <Plus size={15} />
                Add Creator
              </Button>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-[#212E61] text-white rounded-xl p-4 space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-300">Active List</p>
              <p className="text-2xl font-bold tabular-nums">{creatorStats.totalActive}</p>
              <p className="text-[11px] text-slate-300">Batches 1–3</p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-xl p-4 space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#667085]">Batch 1</p>
              <p className="text-2xl font-bold text-[#212E61] tabular-nums">{creatorStats.batch1}</p>
              <p className="text-[11px] text-[#667085]">Top priority</p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-xl p-4 space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#667085]">Contacted</p>
              <p className="text-2xl font-bold text-[#1D4ED8] tabular-nums">{creatorStats.contacted}</p>
              <p className="text-[11px] text-[#667085]">Reached out</p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-xl p-4 space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#667085]">Interested</p>
              <p className="text-2xl font-bold text-[#86602B] tabular-nums">{creatorStats.interested}</p>
              <p className="text-[11px] text-[#667085]">Replied / terms</p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-xl p-4 space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#667085]">Accepted</p>
              <p className="text-2xl font-bold text-[#065F46] tabular-nums">{creatorStats.accepted}</p>
              <p className="text-[11px] text-[#667085]">8% commission</p>
            </div>
            <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-4 space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#991B1B]">Do Not Contact</p>
              <p className="text-2xl font-bold text-[#991B1B] tabular-nums">{creatorStats.excludedCount}</p>
              <p className="text-[11px] text-[#991B1B]">Blocked guard</p>
            </div>
          </div>

          {/* Add Creator Form */}
          {showAddCreatorForm && (
            <form
              onSubmit={handleCreateCreator}
              className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4"
            >
              <h3 className="text-base font-bold text-[#212E61] flex items-center gap-2">
                <UserPlus size={18} /> Add Creator Prospect
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1">Creator Name *</label>
                  <input
                    required
                    value={newCrName}
                    onChange={(e) => setNewCrName(e.target.value)}
                    placeholder="e.g. Chidinma Talks"
                    className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1">Batch Group</label>
                  <select
                    value={newCrBatch}
                    onChange={(e) => setNewCrBatch(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                  >
                    <option value="Batch 1 — Priority">Batch 1 — Priority</option>
                    <option value="Batch 2 — National">Batch 2 — National</option>
                    <option value="Batch 3 — Niche & Community">Batch 3 — Niche &amp; Community</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1">Base Location</label>
                  <input
                    value={newCrLocation}
                    onChange={(e) => setNewCrLocation(e.target.value)}
                    placeholder="e.g. Owerri / Lagos"
                    className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1">Campaign Fit</label>
                  <select
                    value={newCrCampaignFit}
                    onChange={(e) => setNewCrCampaignFit(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                  >
                    <option value="Both campaigns">Both campaigns</option>
                    <option value="E-Academy">E-Academy</option>
                    <option value="Home Care">Home Care</option>
                    <option value="Home Care / Awareness">Home Care / Awareness</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1">Content Focus</label>
                  <input
                    value={newCrContentFit}
                    onChange={(e) => setNewCrContentFit(e.target.value)}
                    placeholder="e.g. Education / lifestyle"
                    className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1">Email (only if verified)</label>
                  <input
                    type="email"
                    value={newCrEmail}
                    onChange={(e) => setNewCrEmail(e.target.value)}
                    placeholder="creator@domain.com"
                    className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1">WhatsApp / Phone</label>
                  <input
                    value={newCrPhone}
                    onChange={(e) => setNewCrPhone(e.target.value)}
                    placeholder="+234..."
                    className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1">Profile / Website Link</label>
                  <input
                    value={newCrProfileUrl}
                    onChange={(e) => setNewCrProfileUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                  />
                </div>
              </div>
              <textarea
                rows={2}
                value={newCrNotes}
                onChange={(e) => setNewCrNotes(e.target.value)}
                placeholder="Notes about audience fit or how you found this creator..."
                className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setShowAddCreatorForm(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving..." : "Save Creator"}
                </Button>
              </div>
            </form>
          )}

          {/* Filter Bar */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="relative">
                <Search size={15} className="absolute left-3.5 top-3 text-[#667085]" />
                <input
                  type="text"
                  value={creatorSearch}
                  onChange={(e) => setCreatorSearch(e.target.value)}
                  placeholder="Search creator, city, email..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
              >
                <option value="ALL">All Statuses</option>
                {CREATOR_OUTREACH_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <select
                value={campaignFilter}
                onChange={(e) => setCampaignFilter(e.target.value)}
                className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
              >
                <option value="ALL">All Campaigns</option>
                <option value="E-Academy">E-Academy</option>
                <option value="Home Care">Home Care</option>
                <option value="Both">Both campaigns</option>
              </select>
              <div className="flex items-center justify-between sm:justify-end text-xs text-[#667085] px-1">
                <span>
                  Showing <strong className="text-[#212E61] tabular-nums">{filteredCreators.length}</strong> record(s)
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {BATCH_OPTIONS.map((b) => {
                const label = b === "ALL_ACTIVE" ? "All Active (40)" : b === "Excluded" ? `Excluded (${creatorStats.excludedCount})` : b;
                const active = batchFilter === b;
                return (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBatchFilter(b)}
                    className={cn(
                      "px-3 min-h-[36px] rounded-lg text-xs font-semibold cursor-pointer transition-colors",
                      active
                        ? b === "Excluded"
                          ? "bg-[#991B1B] text-white"
                          : "bg-[#212E61] text-white"
                        : b === "Excluded"
                          ? "bg-[#FEE2E2] text-[#991B1B] hover:bg-[#FECACA]"
                          : "bg-[#F7F8FA] text-[#475569] hover:bg-slate-200"
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Split View: Creator Register List + Detail Drawer */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 space-y-2.5 max-h-[78vh] overflow-y-auto pr-1">
              {creatorsLoading ? (
                <div className="bg-white border border-[#E6EAF0] rounded-2xl p-10 text-center text-sm text-[#667085]">
                  Loading creator register...
                </div>
              ) : filteredCreators.length === 0 ? (
                <div className="bg-white border border-[#E6EAF0] rounded-2xl p-10 text-center space-y-2">
                  <Megaphone size={26} className="mx-auto text-[#212E61]" />
                  <p className="text-sm font-semibold text-[#212E61]">No creators match this filter</p>
                  <p className="text-xs text-[#667085]">Try clearing your search or click Re-sync Register above.</p>
                </div>
              ) : (
                filteredCreators.map((c) => {
                  const isSelected = selectedCreator?.id === c.id;
                  const statusLabel = c.isExcluded ? "Do Not Contact" : c.outreachStatus || "Not contacted";
                  const statusClass = c.isExcluded
                    ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                    : OUTREACH_STATUS_STYLE[statusLabel] || OUTREACH_STATUS_STYLE["Not contacted"];
                  const hasEmail = Boolean(c.email);
                  const hasPhone = Boolean(c.phone);
                  const checksDone = CREATOR_VERIFICATION_CHECKS.filter(
                    (chk) => Boolean(c.verificationChecks?.[chk.key])
                  ).length;

                  return (
                    <div
                      key={c.id}
                      onClick={() => setSelectedCreatorId(c.id)}
                      className={cn(
                        "border rounded-2xl p-4 cursor-pointer transition-all space-y-2",
                        c.isExcluded
                          ? isSelected
                            ? "bg-[#FEF2F2] border-[#991B1B] ring-2 ring-[#991B1B]/15"
                            : "bg-[#FEF2F2]/60 border-[#FECACA] hover:border-[#991B1B]/60"
                          : isSelected
                            ? "bg-white border-[#212E61] ring-2 ring-[#212E61]/15"
                            : "bg-white border-[#E6EAF0] hover:border-[#212E61]/40"
                      )}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            {c.isExcluded && <Ban size={14} className="text-[#991B1B] shrink-0" />}
                            <h3 className="text-sm sm:text-base font-bold text-[#212E61] truncate">
                              {c.fullName}
                            </h3>
                          </div>
                          <p className="text-xs text-[#667085] mt-0.5">
                            {c.batchLabel} · {c.stateLga || "Nigeria"}
                          </p>
                        </div>
                        <span className={cn("px-2.5 py-1 rounded-md text-[11px] font-semibold border shrink-0", statusClass)}>
                          {statusLabel}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
                        <span className="truncate">{c.contentFit || "Creator"} · <strong className="text-[#212E61]">{c.campaignFit || "Both"}</strong></span>
                        {!c.isExcluded && (
                          <span className="text-[11px] font-semibold tabular-nums text-[#667085]">
                            Checks: {checksDone}/{CREATOR_VERIFICATION_CHECKS.length}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className={cn("font-medium", hasEmail || hasPhone ? "text-[#065F46]" : "text-[#86602B]")}>
                          {c.isExcluded
                            ? "Excluded screening guard"
                            : hasEmail && hasPhone
                              ? "Email & WhatsApp listed"
                              : hasEmail
                                ? "Email listed"
                                : hasPhone
                                  ? "WhatsApp listed"
                                  : "Needs contact lookup"}
                        </span>
                        <span className="text-[#667085] font-mono">{c.id}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Selected Creator Detail Panel */}
            <div className="lg:col-span-6">
              {selectedCreator ? (
                <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5 lg:sticky lg:top-4">
                  {/* Identity Header */}
                  <div className="border-b border-[#E6EAF0] pb-4 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-mono text-[#667085]">
                          {selectedCreator.id} · {selectedCreator.batchLabel}
                        </p>
                        <h3 className="text-xl font-bold text-[#212E61] mt-0.5">
                          {selectedCreator.fullName}
                        </h3>
                        <p className="text-xs text-[#667085] mt-0.5">
                          {selectedCreator.stateLga || "Nigeria"} · {selectedCreator.contentFit} ·{" "}
                          <strong className="text-[#212E61]">{selectedCreator.campaignFit}</strong>
                        </p>
                      </div>
                      {selectedCreator.profileUrl && (
                        <a
                          href={selectedCreator.profileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] hover:bg-[#EEF6F6] text-xs font-semibold text-[#212E61]"
                        >
                          <ExternalLink size={13} />
                          <span>
                            {selectedCreator.isDiscoveryLink
                              ? `${selectedCreator.profileLinkLabel || "Discovery search"}`
                              : selectedCreator.profileLinkLabel || "Official website"}
                          </span>
                        </a>
                      )}
                    </div>

                    {isSuper && !selectedCreator.isExcluded && (
                      <div className="flex flex-wrap gap-2 pt-2">
                        <Link
                          to={`/admin/superadmin/feedback?tab=MEET&title=${encodeURIComponent(`Creator Call: ${selectedCreator.fullName}`)}&email=${encodeURIComponent(selectedCreator.email || "")}&notes=${encodeURIComponent(`${selectedCreator.batchLabel || ""} | ${selectedCreator.campaignFit || ""}`)}`}
                          className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-[#212E61] text-white text-xs font-semibold hover:bg-[#1A2550]"
                        >
                          <Video size={13} />
                          <span>Schedule Meet</span>
                        </Link>
                        <Link
                          to={`/admin/superadmin/feedback?tab=CONTACTS&name=${encodeURIComponent(selectedCreator.fullName)}&email=${encodeURIComponent(selectedCreator.email || "")}&phone=${encodeURIComponent(selectedCreator.phone || "")}&group=${encodeURIComponent("VACS Creator Outreach")}&notes=${encodeURIComponent(`${selectedCreator.batchLabel || ""} | Status: ${selectedCreator.outreachStatus || "Not contacted"}`)}`}
                          className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border border-[#E6EAF0] bg-[#F7F8FA] text-[#212E61] text-xs font-semibold hover:bg-[#EEF6F6]"
                        >
                          <Users size={13} />
                          <span>Save to Contacts</span>
                        </Link>
                      </div>
                    )}

                    {selectedCreator.isDiscoveryLink && !selectedCreator.isExcluded && (
                      <p className="text-[11px] text-[#86602B] bg-[#FEF3C7]/60 border border-[#FDE68A] rounded-lg px-3 py-1.5">
                        This link is a discovery search, not a confirmed profile handle. Verify the creator controls the account before sending terms.
                      </p>
                    )}

                    {/* Nurse Goodness Non-Medical Compliance Alert */}
                    {(selectedCreator.id === "CRM-CR-B3-04" ||
                      String(selectedCreator.notes || "").includes("COMPLIANCE CHECK")) && (
                      <div className="flex items-start gap-2 text-xs text-[#92400E] bg-[#FEF3C7] border border-[#FDE68A] rounded-xl p-3">
                        <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                        <span>
                          <strong>Non-Medical Rule Check:</strong> Confirm strict non-medical framing before agreement. No nursing/clinical promises, and never use <span className="font-mono">#NursingTraining</span> or <span className="font-mono">#UKCareVisa</span>.
                        </span>
                      </div>
                    )}

                    {/* Excluded Guard Banner */}
                    {selectedCreator.isExcluded && (
                      <div className="flex items-start gap-2.5 text-xs text-[#991B1B] bg-[#FEE2E2] border border-[#FECACA] rounded-xl p-3.5">
                        <Ban size={16} className="shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <p className="font-bold">Do Not Contact — Excluded Screening Record</p>
                          <p>
                            {selectedCreator.exclusionReason ||
                              "Previously declined commission-based partnership. Repeat outreach is blocked."}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Direct Quick-Contact Buttons (ONLY when explicitly listed) */}
                    {!selectedCreator.isExcluded && (selectedCreator.email || selectedCreator.phone) && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {selectedCreator.email && (
                          <a
                            href={`mailto:${selectedCreator.email}?subject=${encodeURIComponent(
                              "VACS E-Academy & Home Care Partnership"
                            )}`}
                            className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl bg-[#EEF6F6] hover:bg-[#d8ecee] text-[#0F4C5C] text-xs font-semibold"
                          >
                            <Mail size={13} />
                            <span>Email {selectedCreator.email}</span>
                          </a>
                        )}
                        {selectedCreator.phone && cleanWhatsAppDigits(selectedCreator.phone) && (
                          <a
                            href={`https://wa.me/${cleanWhatsAppDigits(selectedCreator.phone)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl bg-[#D1FAE5] hover:bg-[#bbf7d0] text-[#065F46] text-xs font-semibold"
                          >
                            <Phone size={13} />
                            <span>WhatsApp {selectedCreator.phone}</span>
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Editable Contact & Status Form */}
                  <form onSubmit={handleSaveCreatorDetails} className="space-y-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                      Contact Details &amp; Status
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block font-semibold text-[#667085] mb-1">Outreach Status</label>
                        <select
                          value={editOutreachStatus}
                          disabled={Boolean(selectedCreator.isExcluded)}
                          onChange={(e) => setEditOutreachStatus(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-semibold text-[#212E61] disabled:opacity-60"
                        >
                          {CREATOR_OUTREACH_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-[#667085] mb-1">
                          Quoted Fixed Fee (₦, if any)
                        </label>
                        <input
                          type="number"
                          min={0}
                          disabled={Boolean(selectedCreator.isExcluded)}
                          value={editFixedFee}
                          onChange={(e) => setEditFixedFee(e.target.value)}
                          placeholder="0"
                          className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm tabular-nums disabled:opacity-60"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#667085] mb-1">Verified Email</label>
                        <input
                          type="email"
                          value={editEmail}
                          disabled={Boolean(selectedCreator.isExcluded)}
                          onChange={(e) => setEditEmail(e.target.value)}
                          placeholder="Not verified yet"
                          className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm disabled:opacity-60"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#667085] mb-1">Verified WhatsApp / Phone</label>
                        <input
                          type="text"
                          value={editPhone}
                          disabled={Boolean(selectedCreator.isExcluded)}
                          onChange={(e) => setEditPhone(e.target.value)}
                          placeholder="Not verified yet"
                          className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm disabled:opacity-60"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-[#667085] mb-1">Confirmed Profile / Website URL</label>
                        <input
                          type="url"
                          value={editProfileUrl}
                          disabled={Boolean(selectedCreator.isExcluded)}
                          onChange={(e) => setEditProfileUrl(e.target.value)}
                          placeholder="https://..."
                          className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm disabled:opacity-60"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-[#667085] mb-1">Contact Verification Note</label>
                        <input
                          type="text"
                          value={editContactStatus}
                          disabled={Boolean(selectedCreator.isExcluded)}
                          onChange={(e) => setEditContactStatus(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm disabled:opacity-60"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-[#667085] mb-1">Team Notes</label>
                        <textarea
                          rows={2}
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                        />
                      </div>
                    </div>
                    <Button type="submit" disabled={saving} className="h-10 px-4 text-xs font-semibold">
                      {saving ? "Saving..." : "Save Changes"}
                    </Button>
                  </form>

                  {/* 6-Point Pre-Agreement Verification Checklist */}
                  {!selectedCreator.isExcluded && (
                    <div className="border-t border-[#E6EAF0] pt-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                          6-Point Pre-Agreement Check
                        </p>
                        <span className="text-xs font-semibold text-[#667085] tabular-nums">
                          {
                            CREATOR_VERIFICATION_CHECKS.filter(
                              (chk) => Boolean(selectedCreator.verificationChecks?.[chk.key])
                            ).length
                          }
                          /{CREATOR_VERIFICATION_CHECKS.length} done
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {CREATOR_VERIFICATION_CHECKS.map((chk) => {
                          const checked = Boolean(selectedCreator.verificationChecks?.[chk.key]);
                          return (
                            <label
                              key={chk.key}
                              className={cn(
                                "flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition-colors",
                                checked
                                  ? "bg-[#D1FAE5]/40 border-[#A7F3D0] text-[#065F46]"
                                  : "bg-[#F7F8FA] border-[#E6EAF0] text-[#263044]"
                              )}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => handleToggleVerificationCheck(chk.key)}
                                className="mt-0.5 rounded border-[#CBD5E1] accent-[#212E61] w-4 h-4 shrink-0"
                              />
                              <span className="leading-snug">{chk.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Suggested First Outreach Message */}
                  {!selectedCreator.isExcluded && (
                    <div className="border-t border-[#E6EAF0] pt-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                          Suggested First Message
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(
                              `msg-${selectedCreator.id}`,
                              buildCreatorFirstOutreachMessage(
                                selectedCreator.fullName,
                                selectedCreator.campaignFit || "Both campaigns"
                              )
                            )
                          }
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#212E61] hover:text-[#86602B] cursor-pointer px-2 py-1 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0]"
                        >
                          {copiedKey === `msg-${selectedCreator.id}` ? (
                            <Check size={13} />
                          ) : (
                            <Copy size={13} />
                          )}
                          <span>
                            {copiedKey === `msg-${selectedCreator.id}` ? "Copied" : "Copy Message"}
                          </span>
                        </button>
                      </div>
                      <pre className="whitespace-pre-wrap font-sans text-xs text-[#475569] bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl p-3.5 leading-relaxed max-h-40 overflow-y-auto">
                        {buildCreatorFirstOutreachMessage(
                          selectedCreator.fullName,
                          selectedCreator.campaignFit || "Both campaigns"
                        )}
                      </pre>
                    </div>
                  )}

                  {/* Super Admin Only: Promote to Active 8% Partner */}
                  {isSuper && !selectedCreator.isExcluded && (
                    <div className="border-t border-[#E6EAF0] pt-4 space-y-2.5">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#212E61] flex items-center gap-1.5">
                        <UserCheck size={14} /> Promote to Active Partner (8%)
                      </p>
                      <p className="text-xs text-[#667085]">
                        Once they accept the commission terms, add their verified login email to create their read-only Creator Portal profile.
                      </p>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="email"
                          value={promoteEmail}
                          onChange={(e) => setPromoteEmail(e.target.value)}
                          placeholder="Creator login email"
                          className="flex-1 h-10 px-3 rounded-xl border border-[#CBD5E1] bg-white text-sm"
                        />
                        <Button
                          type="button"
                          disabled={saving}
                          onClick={handlePromoteCreator}
                          className="h-10 px-4 bg-[#86602B] hover:bg-[#6e4e22] text-white text-xs font-semibold gap-1.5 shrink-0"
                        >
                          <CheckCircle2 size={14} />
                          Promote Partner
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Outreach Touchpoint Logger */}
                  <form
                    onSubmit={(e) => handleLogOutreach(e, selectedCreator, true)}
                    className="space-y-3 border-t border-[#E6EAF0] pt-4"
                  >
                    <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                      Log Outreach Attempt
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(["WHATSAPP", "EMAIL", "CALL", "IN_PERSON"] as const).map((ch) => (
                        <button
                          key={ch}
                          type="button"
                          disabled={Boolean(selectedCreator.isExcluded)}
                          onClick={() => setOutreachChannel(ch)}
                          className={cn(
                            "min-h-[36px] rounded-lg text-xs font-semibold border cursor-pointer disabled:opacity-50",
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
                      disabled={Boolean(selectedCreator.isExcluded)}
                      value={outreachSummary}
                      onChange={(e) => setOutreachSummary(e.target.value)}
                      placeholder={
                        selectedCreator.isExcluded
                          ? "Outreach blocked for excluded creators."
                          : "Note message sent, reply, or fee quote..."
                      }
                      className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm disabled:opacity-60"
                    />
                    <Button
                      type="submit"
                      disabled={saving || Boolean(selectedCreator.isExcluded)}
                      className="w-full h-10 text-xs font-semibold gap-2"
                    >
                      <MessageSquare size={14} />
                      {selectedCreator.isExcluded
                        ? "Outreach Blocked"
                        : saving
                          ? "Saving..."
                          : "Add Outreach Note"}
                    </Button>
                  </form>

                  {/* Outreach History */}
                  <div className="space-y-2 border-t border-[#E6EAF0] pt-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#667085]">
                      Outreach History ({(selectedCreator.outreachHistory || []).length})
                    </p>
                    {(selectedCreator.outreachHistory || []).length === 0 ? (
                      <p className="text-xs text-[#667085]">No outreach logged yet.</p>
                    ) : (
                      <div className="space-y-2 max-h-48 overflow-y-auto">
                        {(selectedCreator.outreachHistory || []).map((item) => (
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
                  Select a creator from the register to check contact status, 6-point verification, or log outreach.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
