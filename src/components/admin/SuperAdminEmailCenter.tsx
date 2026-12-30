import React, { useCallback, useEffect, useMemo, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  Eye,
  Filter,
  Mail,
  Monitor,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { auth, db } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import { logAudit } from "../../lib/audit";
import { buildVacsEmailHtml } from "../../lib/vacsEmailHtml";

export interface EmailSenderOption {
  email: string;
  group: string;
  label: string;
  department: string;
}

export interface EmailTemplateItem {
  id: string;
  name: string;
  category: string;
  defaultSender: string;
  subject: string;
  body: string;
  description: string;
}

export interface EmailRecipient {
  id: string;
  uid: string;
  email: string;
  fullName: string;
  rankCode:
    | "SUPERADMIN"
    | "COORDINATOR"
    | "RN"
    | "HM"
    | "SCA_II"
    | "SCA_I"
    | "HCA"
    | "PCA"
    | "HR"
    | "ACADEMY_STUDENT"
    | "CLIENT";
  rankLabel: string;
  role: string;
  branch: string;
  staffId: string;
  portalLink: string;
  status?: string;
}

export interface EmailLogRecord {
  id: string;
  created_at_iso: string;
  created_at_wat: string;
  timestamp_ms: number;
  sender_email: string;
  sender_group: string;
  recipient_email: string;
  recipient_name: string | null;
  subject: string;
  body_preview: string;
  template_id: string | null;
  event_type: string;
  status: "SENT" | "QUEUED" | "FAILED";
  attempts: number;
  zoho_message_id: string | null;
  error_message: string | null;
  triggered_by: string;
}

type RoleFilterKey =
  | "ALL"
  | "SUPERADMIN"
  | "OPS_AND_RN"
  | "HM"
  | "COORDINATOR"
  | "RN"
  | "SCA_II"
  | "SCA_I"
  | "HCA"
  | "PCA"
  | "HR"
  | "ACADEMY_STUDENT"
  | "CLIENT";

const ROLE_FILTER_OPTIONS: Array<{ key: RoleFilterKey; label: string }> = [
  { key: "ALL", label: "All People" },
  { key: "SUPERADMIN", label: "Super Admin" },
  { key: "HM", label: "Academy Head Master (HM)" },
  { key: "OPS_AND_RN", label: "Operations & Clinical Supervisors" },
  { key: "COORDINATOR", label: "Branch Coordinators" },
  { key: "RN", label: "RN Supervisors" },
  { key: "SCA_II", label: "SCA II" },
  { key: "SCA_I", label: "SCA I" },
  { key: "HCA", label: "HCA" },
  { key: "PCA", label: "PCA" },
  { key: "HR", label: "HR Team" },
  { key: "ACADEMY_STUDENT", label: "Academy Students" },
  { key: "CLIENT", label: "Active Clients" },
];

const BRANCH_OPTIONS = ["All Branches", "Owerri", "Lagos", "Abuja", "Warri"] as const;

const TEMPLATE_VARIABLES = [
  { token: "{{full_name}}", label: "Full Name" },
  { token: "{{rank}}", label: "Role / Rank" },
  { token: "{{branch}}", label: "Branch" },
  { token: "{{staff_id}}", label: "Staff / Ref ID" },
  { token: "{{portal_link}}", label: "Portal Link" },
];

function inferBranchLabel(raw?: string): string {
  const low = String(raw || "").toLowerCase();
  if (low.includes("lagos") || low.includes("ikeja") || low.includes("lekki")) return "Lagos";
  if (low.includes("abuja") || low.includes("fct")) return "Abuja";
  if (low.includes("warri") || low.includes("delta")) return "Warri";
  return "Owerri";
}

function normalizeRankFromFirestore(
  rawRole?: string,
  rawRank?: string,
  rawUserType?: string
): { code: EmailRecipient["rankCode"]; label: string } {
  const r = String(rawRole || "").toUpperCase();
  const k = String(rawRank || "").toUpperCase().replace(/\s+/g, "_");
  if (r === "SUPERADMIN") {
    return { code: "SUPERADMIN", label: "Super Admin (Sovereign Gate)" };
  }
  if (r === "HM" || r === "HEAD_MASTER" || k.includes("HEAD_MASTER") || k.includes("HEAD MASTER")) {
    return { code: "HM", label: "Academy Head Master (HM)" };
  }
  if (r === "ADMIN" || k.includes("COORDINATOR")) {
    return { code: "COORDINATOR", label: "Branch Coordinator" };
  }
  if (r === "RN" || k === "RN" || k.includes("REGISTERED_NURSE")) {
    return { code: "RN", label: "RN Supervisor" };
  }
  if (r === "HR" || k === "HR") {
    return { code: "HR", label: "HR & Compliance" };
  }
  if (r === "CLIENT") {
    return { code: "CLIENT", label: "Active Client" };
  }
  if (r === "ACADEMY_STUDENT" || String(rawUserType || "").toUpperCase() === "PUBLIC") {
    return { code: "ACADEMY_STUDENT", label: "Academy Student" };
  }
  if (k.includes("SCA_II") || k.includes("SCA II")) {
    return { code: "SCA_II", label: "Senior Care Assistant II (SCA II)" };
  }
  if (k.includes("SCA_I") || k.includes("SCA I") || k.includes("SCA")) {
    return { code: "SCA_I", label: "Senior Care Assistant I (SCA I)" };
  }
  if (k.includes("HCA")) {
    return { code: "HCA", label: "Home Care Assistant (HCA)" };
  }
  return { code: "PCA", label: "Personal Care Assistant (PCA)" };
}

function resolvePortalUrl(role?: string, userType?: string): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://visitingangels.com.ng";
  const r = String(role || "").toUpperCase();
  if (r === "SUPERADMIN") return `${origin}/admin/superadmin`;
  if (r === "HM" || r === "HEAD_MASTER") return `${origin}/admin/hm`;
  if (r === "ADMIN") return `${origin}/admin/coordinator`;
  if (r === "RN") return `${origin}/admin/rm`;
  if (r === "HR") return `${origin}/admin/hr`;
  if (r === "CLIENT") return `${origin}/portal/client`;
  if (r === "ACADEMY_STUDENT" || String(userType || "").toUpperCase() === "PUBLIC") {
    return `${origin}/portal/student`;
  }
  return `${origin}/portal/caregiver`;
}

function previewVariables(text: string, sample?: EmailRecipient): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://visitingangels.com.ng";
  const vars: Record<string, string> = {
    full_name: sample?.fullName || "Chidinma Okeke",
    rank: sample?.rankLabel || "Senior Care Assistant I (SCA I)",
    branch: sample?.branch || "Owerri",
    staff_id: sample?.staffId || "VACS-OWR-2026-042",
    portal_link: sample?.portalLink || `${origin}/portal/caregiver`,
    status_note: "Approved following NIN & two-guarantor verification.",
    amount_ngn: "₦85,000",
    course_level: "Level 1 Foundation Care (PCA)",
    exam_outcome: "PASSED (92%)",
    manager_name: "Mrs. Adaeze Adebayo",
    username: "chidinma",
    email: sample?.email || "chidinma@example.com",
    temp_password: "••••••••••••",
    timestamp_wat: "29 Dec 2026, 09:30 AM WAT",
    source_dept: "RN Oversight",
    target_dept: "HR & Payroll",
    sender_name: "RN Chidinma Eze",
    reply_to_email: "hr@visitingangels.com.ng",
  };
  return text.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, k) => vars[k] || `{{${k}}}`);
}

export function EmailActivityLogsPanel({ compact = false }: { compact?: boolean }) {
  const [logs, setLogs] = useState<EmailLogRecord[]>([]);
  const [summary, setSummary] = useState({
    zohoConfigured: false,
    total: 0,
    sentCount: 0,
    queuedCount: 0,
    failedCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"ALL" | "SENT" | "QUEUED" | "FAILED">("ALL");
  const [senderGroup, setSenderGroup] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [errorText, setErrorText] = useState("");

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setErrorText("");
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) {
        setErrorText("Sign in as Super Admin to view Zoho Mail delivery logs.");
        setLoading(false);
        return;
      }
      const qs = new URLSearchParams({
        status: statusFilter,
        senderGroup,
        search: search.trim(),
      });
      const resp = await fetch(`/api/superadmin/emails/logs?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.message || data?.error || "Could not load email logs.");
      }
      setLogs(Array.isArray(data.logs) ? data.logs : []);
      if (data.summary) setSummary(data.summary);
    } catch (err: any) {
      setErrorText(err?.message || "Failed to load email logs.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, senderGroup, search]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  return (
    <div className="space-y-4">
      {!compact && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#E6EAF0] rounded-xl p-4">
            <p className="text-xs font-medium text-[#667085]">Total Logged Emails</p>
            <p className="text-2xl font-bold text-[#212E61] mt-1 tabular-nums">{summary.total}</p>
          </div>
          <div className="bg-white border border-[#E6EAF0] rounded-xl p-4">
            <p className="text-xs font-medium text-[#667085]">Sent via Zoho</p>
            <p className="text-2xl font-bold text-[#065F46] mt-1 tabular-nums">{summary.sentCount}</p>
          </div>
          <div className="bg-white border border-[#E6EAF0] rounded-xl p-4">
            <p className="text-xs font-medium text-[#667085]">Queued</p>
            <p className="text-2xl font-bold text-[#92400E] mt-1 tabular-nums">{summary.queuedCount}</p>
          </div>
          <div className="bg-white border border-[#E6EAF0] rounded-xl p-4">
            <p className="text-xs font-medium text-[#667085]">Failed</p>
            <p className="text-2xl font-bold text-[#991B1B] mt-1 tabular-nums">{summary.failedCount}</p>
          </div>
        </div>
      )}

      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E6EAF0] bg-[#F7F8FA] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(["ALL", "SENT", "QUEUED", "FAILED"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap",
                  statusFilter === st
                    ? "bg-[#212E61] text-white"
                    : "bg-white border border-[#E6EAF0] text-[#475569] hover:text-[#212E61]"
                )}
              >
                {st === "ALL" ? "All Statuses" : st === "SENT" ? "Sent" : st === "QUEUED" ? "Queued" : "Failed"}
              </button>
            ))}

            <select
              value={senderGroup}
              onChange={(e) => setSenderGroup(e.target.value)}
              aria-label="Filter by department sender"
              className="h-9 px-3 rounded-lg border border-[#E6EAF0] bg-white text-xs font-semibold text-[#263044] outline-none focus:border-[#212E61]"
            >
              <option value="ALL">All Departments</option>
              <option value="ACADEMY">Academy (academy@)</option>
              <option value="HR">HR (hr@)</option>
              <option value="CAREERS">Careers (careers@)</option>
              <option value="BILLING_REFERRALS">Billing & Referrals (billing@)</option>
              <option value="GENERAL_INQUIRIES">Client Care & Info (info@)</option>
              <option value="SUPERADMIN">Executive (superadmin@)</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#667085]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search email, subject, event..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#E6EAF0] bg-white text-xs font-medium text-[#263044] outline-none focus:border-[#212E61]"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={fetchLogs}
              className="h-9 px-3 rounded-lg text-xs font-semibold gap-1.5 whitespace-nowrap shrink-0"
            >
              <RefreshCw size={13} />
              <span>Refresh</span>
            </Button>
          </div>
        </div>

        {errorText && (
          <div className="p-4 bg-[#FEE2E2] text-[#991B1B] text-xs font-semibold border-b border-[#FECACA]">
            {errorText}
          </div>
        )}

        {loading ? (
          <div className="p-12 text-center text-sm text-[#667085] font-medium">
            Loading email delivery logs...
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Mail size={28} className="mx-auto text-[#94A3B8]" />
            <p className="text-sm font-semibold text-[#263044]">No email records yet</p>
            <p className="text-xs text-[#667085]">
              Automated Academy, HR, Billing, Inquiry alerts and manual Super Admin broadcasts will appear here with 12-hour AM/PM WAT timestamps.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6EAF0] bg-[#F7F8FA] text-[#667085] text-xs font-semibold">
                  <th className="py-3 px-4">Time (WAT)</th>
                  <th className="py-3 px-4">Sender Group</th>
                  <th className="py-3 px-4">Recipient</th>
                  <th className="py-3 px-4">Subject &amp; Template</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0] text-sm text-[#263044]">
                {logs.map((row) => {
                  const isExpanded = expandedId === row.id;
                  return (
                    <React.Fragment key={row.id}>
                      <tr
                        onClick={() => setExpandedId(isExpanded ? null : row.id)}
                        className="hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-4 text-xs font-mono tabular-nums whitespace-nowrap text-[#475569]">
                          {row.created_at_wat}
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold text-[#212E61] whitespace-nowrap">
                          {row.sender_email}
                        </td>
                        <td className="py-3 px-4 text-xs min-w-[180px]">
                          <p className="font-semibold text-[#263044] truncate max-w-[220px]">
                            {row.recipient_name || row.recipient_email}
                          </p>
                          <p className="text-[#667085] truncate max-w-[220px]">{row.recipient_email}</p>
                        </td>
                        <td className="py-3 px-4 text-xs min-w-[220px]">
                          <p className="font-semibold text-[#263044] line-clamp-1">{row.subject}</p>
                          <p className="text-[#667085] mt-0.5">
                            {row.template_id || "custom"} &middot; {row.event_type}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5 font-semibold">
                            {row.status === "SENT" ? (
                              <>
                                <CheckCircle2 size={14} className="text-[#065F46]" />
                                <span className="text-[#065F46]">Sent</span>
                              </>
                            ) : row.status === "QUEUED" ? (
                              <>
                                <Clock size={14} className="text-[#92400E]" />
                                <span className="text-[#92400E]">Queued</span>
                              </>
                            ) : (
                              <>
                                <AlertTriangle size={14} className="text-[#991B1B]" />
                                <span className="text-[#991B1B]">Failed ({row.attempts}/3)</span>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-[#FAFBFD]">
                          <td colSpan={5} className="p-4 text-xs text-[#475569] space-y-2 border-t border-[#E6EAF0]">
                            <p className="font-semibold text-[#212E61]">Message Preview:</p>
                            <p className="whitespace-pre-wrap leading-relaxed bg-white p-3 rounded-lg border border-[#E6EAF0]">
                              {row.body_preview}
                            </p>
                            <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#667085] tabular-nums">
                              <span>Log ID: {row.id}</span>
                              <span>Attempts: {row.attempts}</span>
                              <span>Triggered By: {row.triggered_by}</span>
                              {row.zoho_message_id && <span>Zoho Message ID: {row.zoho_message_id}</span>}
                            </div>
                            {row.error_message && (
                              <p className="text-[#92400E] font-medium">{row.error_message}</p>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default function SuperAdminEmailCenter({ user }: { user: any }) {
  const isUserSuper =
    user?.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com" ||
    user?.isSuper === true;

  const [activeView, setActiveView] = useState<"compose" | "preview" | "logs">("compose");
  const [senders, setSenders] = useState<EmailSenderOption[]>([]);
  const [templates, setTemplates] = useState<EmailTemplateItem[]>([]);
  const [zohoConfigured, setZohoConfigured] = useState<boolean>(false);

  const [recipients, setRecipients] = useState<EmailRecipient[]>([]);
  const [loadingDirectory, setLoadingDirectory] = useState(true);

  const [senderEmail, setSenderEmail] = useState<string>("info@visitingangels.com.ng");
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("custom");
  const [subject, setSubject] = useState<string>("");
  const [bodyText, setBodyText] = useState<string>("");

  const [roleFilter, setRoleFilter] = useState<RoleFilterKey>("ALL");
  const [branchFilter, setBranchFilter] = useState<string>("All Branches");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedEmails, setSelectedEmails] = useState<Set<string>>(new Set());

  const [manualEmailInput, setManualEmailInput] = useState("");
  const [manualNameInput, setManualNameInput] = useState("");
  const [showLivePreview, setShowLivePreview] = useState(false);

  const [previewTemplateId, setPreviewTemplateId] = useState<string>("offer_onboarding");
  const [previewViewport, setPreviewViewport] = useState<"desktop" | "mobile">("desktop");
  const [previewMode, setPreviewMode] = useState<"visual" | "html">("visual");
  const [copiedHtml, setCopiedHtml] = useState(false);

  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "warn" | "err"; text: string } | null>(null);

  const loadCenterData = useCallback(async () => {
    setLoadingDirectory(true);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) {
        setLoadingDirectory(false);
        return;
      }

      const [tplRes, recRes, fsUsersSnap, fsAppsSnap, fsClientsSnap] = await Promise.all([
        fetch("/api/superadmin/emails/templates", {
          headers: { Authorization: `Bearer ${token}` },
        }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/superadmin/emails/recipients", {
          headers: { Authorization: `Bearer ${token}` },
        }).then((r) => (r.ok ? r.json() : null)),
        getDocs(collection(db, "users")).catch(() => null),
        getDocs(collection(db, "applications")).catch(() => null),
        getDocs(collection(db, "client_enrollments")).catch(() => null),
      ]);

      if (tplRes) {
        setSenders(Array.isArray(tplRes.senders) ? tplRes.senders : []);
        setTemplates(Array.isArray(tplRes.templates) ? tplRes.templates : []);
        setZohoConfigured(Boolean(tplRes.configStatus?.configured));
      }

      const merged = new Map<string, EmailRecipient>();
      const putRecipient = (item: EmailRecipient) => {
        const em = String(item.email || "").trim().toLowerCase();
        if (!em || !em.includes("@")) return;
        const prev = merged.get(em);
        if (!prev) {
          merged.set(em, { ...item, email: em });
        } else {
          merged.set(em, {
            ...prev,
            ...item,
            email: em,
            fullName: item.fullName || prev.fullName,
            staffId: item.staffId || prev.staffId,
          });
        }
      };

      const origin = typeof window !== "undefined" ? window.location.origin : "https://visitingangels.com.ng";
      putRecipient({
        id: "superadmin-root",
        uid: "superadmin-root",
        email: "princewill.iwuoha@gmail.com",
        fullName: "Princewill Iwuoha (Super Admin)",
        rankCode: "SUPERADMIN",
        rankLabel: "Super Admin (Sovereign Gate)",
        role: "SUPERADMIN",
        branch: "Global / Central Office",
        staffId: "SUPERADMIN-01",
        portalLink: `${origin}/admin/superadmin`,
        status: "ACTIVE",
      });

      if (Array.isArray(recRes?.recipients)) {
        for (const r of recRes.recipients) putRecipient(r);
      }

      if (fsUsersSnap) {
        fsUsersSnap.docs.forEach((docSnap) => {
          const d = docSnap.data();
          const em = String(d.email || "").trim().toLowerCase();
          if (!em || em === "princewill.iwuoha@gmail.com") return;
          const rk = normalizeRankFromFirestore(d.role, d.rank || d.requestedRank, d.userType);
          putRecipient({
            id: docSnap.id,
            uid: d.uid || docSnap.id,
            email: em,
            fullName: d.fullName || d.full_name || em,
            rankCode: rk.code,
            rankLabel: rk.label,
            role: String(d.role || "CAREGIVER"),
            branch: inferBranchLabel(d.branchId || d.stateLga || d.address),
            staffId: d.staffId || docSnap.id,
            portalLink: resolvePortalUrl(d.role, d.userType),
            status: d.status || "ACTIVE",
          });
        });
      }

      if (fsAppsSnap) {
        fsAppsSnap.docs.forEach((docSnap) => {
          const d = docSnap.data();
          const em = String(d.email || "").trim().toLowerCase();
          if (!em) return;
          const rk = normalizeRankFromFirestore(d.role, d.requestedRank, "STAFF");
          putRecipient({
            id: docSnap.id,
            uid: d.applicantUid || docSnap.id,
            email: em,
            fullName: d.fullName || em,
            rankCode: rk.code,
            rankLabel: rk.label,
            role: String(d.role || "CAREGIVER"),
            branch: inferBranchLabel(d.branchId || d.stateLga),
            staffId: docSnap.id,
            portalLink: resolvePortalUrl(d.role, "STAFF"),
            status: d.status || "PENDING_REVIEW",
          });
        });
      }

      if (fsClientsSnap) {
        fsClientsSnap.docs.forEach((docSnap) => {
          const d = docSnap.data();
          const em = String(d.whatsappOrEmail || "").trim().toLowerCase();
          if (!em.includes("@")) return;
          putRecipient({
            id: docSnap.id,
            uid: d.approvedClientId || docSnap.id,
            email: em,
            fullName: d.contactName || d.clientName || em,
            rankCode: "CLIENT",
            rankLabel: `Active Client (${d.serviceTier || "Care Plan"})`,
            role: "CLIENT",
            branch: inferBranchLabel(d.branchId || d.stateLga),
            staffId: docSnap.id,
            portalLink: resolvePortalUrl("CLIENT", "PUBLIC"),
            status: d.status || "ACTIVE",
          });
        });
      }

      setRecipients(Array.from(merged.values()).sort((a, b) => a.fullName.localeCompare(b.fullName)));
    } finally {
      setLoadingDirectory(false);
    }
  }, []);

  useEffect(() => {
    if (isUserSuper) {
      loadCenterData();
    }
  }, [isUserSuper, loadCenterData]);

  const filteredRecipients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return recipients.filter((r) => {
      if (roleFilter === "OPS_AND_RN") {
        if (r.rankCode !== "COORDINATOR" && r.rankCode !== "RN") return false;
      } else if (roleFilter !== "ALL") {
        if (r.rankCode !== roleFilter) return false;
      }
      if (branchFilter !== "All Branches") {
        if (r.branch.toLowerCase() !== branchFilter.toLowerCase()) return false;
      }
      if (q) {
        const hay = `${r.fullName} ${r.email} ${r.rankLabel} ${r.branch} ${r.staffId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [recipients, roleFilter, branchFilter, searchQuery]);

  const selectedRecipientsList = useMemo(() => {
    return recipients.filter((r) => selectedEmails.has(r.email));
  }, [recipients, selectedEmails]);

  const handleTemplateChange = (templateId: string) => {
    setSelectedTemplateId(templateId);
    if (templateId === "custom") return;
    const tpl = templates.find((t) => t.id === templateId);
    if (!tpl) return;
    setSubject(tpl.subject);
    setBodyText(tpl.body);
    if (tpl.defaultSender) {
      setSenderEmail(tpl.defaultSender);
    }
  };

  const toggleSelectRecipient = (email: string) => {
    setSelectedEmails((prev) => {
      const next = new Set(prev);
      if (next.has(email)) next.delete(email);
      else next.add(email);
      return next;
    });
  };

  const handleSelectAllFiltered = () => {
    setSelectedEmails((prev) => {
      const next = new Set(prev);
      filteredRecipients.forEach((r) => next.add(r.email));
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectedEmails(new Set());
  };

  const handleAddManualRecipient = () => {
    const cleanEmail = manualEmailInput.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFeedback({ type: "err", text: "Enter a valid email address before adding." });
      return;
    }
    const existing = recipients.find((r) => r.email === cleanEmail);
    if (!existing) {
      const origin = typeof window !== "undefined" ? window.location.origin : "https://visitingangels.com.ng";
      const customRec: EmailRecipient = {
        id: `MANUAL-${Date.now()}`,
        uid: `MANUAL-${Date.now()}`,
        email: cleanEmail,
        fullName: manualNameInput.trim() || cleanEmail.split("@")[0],
        rankCode: "CLIENT",
        rankLabel: "Direct Recipient",
        role: "MEMBER",
        branch: branchFilter === "All Branches" ? "Owerri" : branchFilter,
        staffId: "DIRECT",
        portalLink: `${origin}/portals`,
      };
      setRecipients((prev) => [customRec, ...prev]);
    }
    setSelectedEmails((prev) => {
      const next = new Set(prev);
      next.add(cleanEmail);
      return next;
    });
    setManualEmailInput("");
    setManualNameInput("");
    setFeedback(null);
  };

  const handleSendEmails = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (selectedRecipientsList.length === 0) {
      setFeedback({ type: "err", text: "Select at least one recipient on the left before sending." });
      return;
    }
    if (!subject.trim() || !bodyText.trim()) {
      setFeedback({ type: "err", text: "Please fill in both the email subject and message." });
      return;
    }

    setSending(true);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) {
        throw new Error("Sign in as Super Admin before dispatching emails.");
      }
      const resp = await fetch("/api/superadmin/emails/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          senderEmail,
          templateId: selectedTemplateId,
          subject: subject.trim(),
          bodyText: bodyText.trim(),
          recipients: selectedRecipientsList,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.message || data?.error || "Failed to send emails.");
      }

      const { sent = 0, queued = 0, failed = 0 } = data.summary || {};
      await logAudit(
        user?.email || "princewill.iwuoha@gmail.com",
        "SUPERADMIN_EMAIL_DISPATCH",
        `Dispatched "${subject.trim()}" from ${senderEmail} to ${selectedRecipientsList.length} recipient(s) [Sent: ${sent}, Queued: ${queued}, Failed: ${failed}]`,
        branchFilter === "All Branches" ? "global" : branchFilter.toLowerCase()
      );

      if (failed > 0 && sent === 0 && queued === 0) {
        setFeedback({
          type: "err",
          text: `Dispatch failed for ${failed} recipient(s). Check Email Delivery Logs for error details.`,
        });
      } else if (queued > 0 && sent === 0) {
        setFeedback({
          type: "warn",
          text: `${queued} email(s) logged and queued cleanly. Connect your Zoho OAuth keys in server secrets to deliver live.`,
        });
      } else {
        setFeedback({
          type: "ok",
          text: `Dispatched ${sent} email(s) via Zoho Mail${queued ? ` (${queued} queued)` : ""}${failed ? ` (${failed} failed)` : ""}.`,
        });
      }
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Could not send emails." });
    } finally {
      setSending(false);
    }
  };

  const handleSendTestToSelf = async () => {
    setFeedback(null);
    setSending(true);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) {
        throw new Error("Sign in as Super Admin before sending test emails.");
      }
      const resp = await fetch("/api/superadmin/emails/test-self", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          senderEmail,
          subject: subject.trim() || undefined,
          bodyText: bodyText.trim() || undefined,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.message || data?.error || "Failed to send test email.");
      }
      const resItem = data?.result;
      const st = resItem?.status;
      const logId = resItem?.logId;

      await logAudit(
        user?.email || "princewill.iwuoha@gmail.com",
        "SUPERADMIN_TEST_DISPATCH",
        `Dispatched test email to princewill.iwuoha@gmail.com (Status: ${st}, Log ID: ${logId})`,
        "global"
      );

      if (st === "SENT") {
        setFeedback({
          type: "ok",
          text: `Test email sent live via Zoho Mail to princewill.iwuoha@gmail.com! (Log ID: ${logId})`,
        });
      } else if (st === "QUEUED") {
        setFeedback({
          type: "warn",
          text: `Test email logged and queued to princewill.iwuoha@gmail.com (Log ID: ${logId}). To deliver live to your inbox, set Zoho OAuth secrets.`,
        });
      } else {
        setFeedback({
          type: "err",
          text: `Test email dispatch failed: ${resItem?.errorMessage || "Unknown error"}`,
        });
      }
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Could not send test email." });
    } finally {
      setSending(false);
    }
  };

  if (!isUserSuper) {
    return (
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-8 text-center space-y-2">
        <ShieldCheck size={28} className="mx-auto text-[#991B1B]" />
        <h2 className="text-lg font-bold text-[#212E61]">Super Admin Access Only</h2>
        <p className="text-sm text-[#667085]">
          Only the Super Admin account can use the Email &amp; Broadcast Center.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 font-sans">
      {/* Page Header */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#86602B]">
            <span>Super Admin Office</span>
            <span aria-hidden="true">&middot;</span>
            <span>Zoho Mail Integration</span>
            <span aria-hidden="true">&middot;</span>
            <span>{zohoConfigured ? "Zoho Live Connected" : "Zoho Queue Mode (Add Secrets to Send Live)"}</span>
          </div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
            Email &amp; Broadcast Center
          </h1>
          <p className="text-sm text-[#667085]">
            Send official emails as VACS departments across all 6 staff ranks, Branch Coordinators, Academy Students, and Clients.
          </p>
        </div>

        {/* View Mode Switcher */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setActiveView("compose")}
            className={cn(
              "px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap",
              activeView === "compose"
                ? "bg-[#212E61] text-white"
                : "text-[#475569] hover:text-[#212E61]"
            )}
          >
            Compose &amp; Send
          </button>
          <button
            type="button"
            onClick={() => setActiveView("preview")}
            className={cn(
              "px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5",
              activeView === "preview"
                ? "bg-[#212E61] text-white"
                : "text-[#475569] hover:text-[#212E61]"
            )}
          >
            <Eye size={13} />
            <span>HTML Email Preview</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView("logs")}
            className={cn(
              "px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap",
              activeView === "logs"
                ? "bg-[#212E61] text-white"
                : "text-[#475569] hover:text-[#212E61]"
            )}
          >
            Email Delivery Logs
          </button>
        </div>
      </div>

      {activeView === "logs" ? (
        <EmailActivityLogsPanel />
      ) : activeView === "preview" ? (
        (() => {
          const sampleRecipient = selectedRecipientsList[0];
          const chosenTpl =
            previewTemplateId === "__DRAFT__"
              ? null
              : templates.find((t) => t.id === previewTemplateId) || templates[0] || null;
          const activeSubjectRaw =
            previewTemplateId === "__DRAFT__"
              ? subject || "Welcome to Visiting Angels Caregivers Solutions"
              : chosenTpl?.subject || "Welcome to VACS — Your {{rank}} Account Is Approved ({{branch}})";
          const activeBodyRaw =
            previewTemplateId === "__DRAFT__"
              ? bodyText ||
                "Dear {{full_name}},\n\nThank you for working with Visiting Angels Caregivers Solutions (VACS).\n\nStaff ID: {{staff_id}}\nBranch Hub: {{branch}}\n\nOpen your VACS portal:\n{{portal_link}}\n\nWarm regards,\nVACS Executive Office"
              : chosenTpl?.body ||
                "Dear {{full_name}},\n\nCongratulations! Your VACS application for {{rank}} ({{branch}} branch) has been approved by Super Admin.\n\nStaff / Reference ID: {{staff_id}}\nBranch Hub: {{branch}}\n\nNext Steps:\n1. Sign in with your registered email and password using the portal link below.\n2. Complete your NIN, BVN, Nigerian bank vault, and two guarantor records for field clearance.\n3. Visit the VACS Training Academy inside your dashboard to start your weekly modules.\n\n{{portal_link}}\n\nWarm regards,\nVACS HR & Onboarding";
          const activeSender =
            previewTemplateId === "__DRAFT__"
              ? senderEmail
              : chosenTpl?.defaultSender || "hr@visitingangels.com.ng";
          const renderedSubj = previewVariables(activeSubjectRaw, sampleRecipient);
          const renderedBody = previewVariables(activeBodyRaw, sampleRecipient);
          const logoUrl =
            typeof window !== "undefined"
              ? `${window.location.origin}/pwa-512x512.png`
              : "https://visitingangels.com.ng/pwa-512x512.png";
          const previewHtml = buildVacsEmailHtml(
            renderedSubj,
            renderedBody,
            activeSender,
            activeSender,
            { logoUrl }
          );
          const handleCopyHtml = async () => {
            try {
              await navigator.clipboard.writeText(
                buildVacsEmailHtml(renderedSubj, renderedBody, activeSender, activeSender)
              );
              setCopiedHtml(true);
              window.setTimeout(() => setCopiedHtml(false), 2000);
            } catch {
              // ignore clipboard block
            }
          };

          return (
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b border-[#E6EAF0]">
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-[#212E61]">
                    VACS Official Branded HTML Email
                  </h2>
                  <p className="text-xs text-[#667085]">
                    This is the exact layout sent through Zoho Mail for every template and department address.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Choose template to preview"
                    value={previewTemplateId}
                    onChange={(e) => setPreviewTemplateId(e.target.value)}
                    className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-semibold text-[#212E61]"
                  >
                    <option value="__DRAFT__">My Current Draft (From Composer)</option>
                    {templates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name}
                      </option>
                    ))}
                  </select>

                  <div className="inline-flex items-center p-1 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                    <button
                      type="button"
                      onClick={() => setPreviewViewport("desktop")}
                      className={cn(
                        "h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer",
                        previewViewport === "desktop"
                          ? "bg-[#212E61] text-white"
                          : "text-[#475569] hover:text-[#212E61]"
                      )}
                    >
                      <Monitor size={13} />
                      <span>Desktop</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewViewport("mobile")}
                      className={cn(
                        "h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer",
                        previewViewport === "mobile"
                          ? "bg-[#212E61] text-white"
                          : "text-[#475569] hover:text-[#212E61]"
                      )}
                    >
                      <Smartphone size={13} />
                      <span>Mobile</span>
                    </button>
                  </div>

                  <div className="inline-flex items-center p-1 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                    <button
                      type="button"
                      onClick={() => setPreviewMode("visual")}
                      className={cn(
                        "h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer",
                        previewMode === "visual"
                          ? "bg-[#212E61] text-white"
                          : "text-[#475569] hover:text-[#212E61]"
                      )}
                    >
                      <Eye size={13} />
                      <span>Preview</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode("html")}
                      className={cn(
                        "h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer",
                        previewMode === "html"
                          ? "bg-[#212E61] text-white"
                          : "text-[#475569] hover:text-[#212E61]"
                      )}
                    >
                      <Code2 size={13} />
                      <span>HTML</span>
                    </button>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCopyHtml}
                    className="h-10 px-3 rounded-xl text-xs font-semibold gap-1.5"
                  >
                    {copiedHtml ? <Check size={14} className="text-[#065F46]" /> : <Copy size={14} />}
                    <span>{copiedHtml ? "Copied!" : "Copy HTML"}</span>
                  </Button>
                </div>
              </div>

              {feedback && (
                <div
                  className={cn(
                    "p-3.5 rounded-xl border text-xs font-semibold flex items-start gap-2.5",
                    feedback.type === "ok"
                      ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                      : feedback.type === "warn"
                      ? "bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]"
                      : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
                  )}
                >
                  {feedback.type === "ok" ? (
                    <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                  )}
                  <span>{feedback.text}</span>
                </div>
              )}

              {/* Email Envelope Header */}
              <div className="rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-1 min-w-0">
                  <p className="text-[#475569]">
                    <span className="font-bold text-[#212E61]">From:</span>{" "}
                    <span className="font-mono">{activeSender}</span>
                  </p>
                  <p className="text-[#475569]">
                    <span className="font-bold text-[#212E61]">Subject:</span>{" "}
                    <span className="font-semibold text-[#1E293B]">{renderedSubj}</span>
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={sending}
                  onClick={handleSendTestToSelf}
                  className="h-9 px-3.5 rounded-lg bg-[#212E61] text-white text-xs font-semibold gap-1.5 shrink-0"
                >
                  <Mail size={13} />
                  <span>{sending ? "Sending..." : "Send Test to Me"}</span>
                </Button>
              </div>

              {previewMode === "visual" ? (
                <div className="rounded-2xl bg-[#E2E8F0] p-3 sm:p-6 flex justify-center overflow-x-auto">
                  <div
                    className={cn(
                      "w-full transition-all rounded-xl overflow-hidden shadow-md bg-[#EEF2F6]",
                      previewViewport === "mobile" ? "max-w-[390px]" : "max-w-[700px]"
                    )}
                  >
                    <iframe
                      title="VACS Branded HTML Email Preview"
                      sandbox=""
                      srcDoc={previewHtml}
                      className="w-full h-[760px] border-0 bg-[#EEF2F6]"
                    />
                  </div>
                </div>
              ) : (
                <pre className="w-full max-h-[640px] overflow-auto rounded-xl bg-[#0F172A] text-[#E2E8F0] p-4 text-xs font-mono leading-relaxed">
                  {buildVacsEmailHtml(renderedSubj, renderedBody, activeSender, activeSender)}
                </pre>
              )}
            </div>
          );
        })()
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT PANEL: Role-Hierarchy, Branch & Individual Recipient Picker */}
          <div className="lg:col-span-5 bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#212E61]">1. Choose Recipients</h2>
                <p className="text-xs text-[#667085] mt-0.5 tabular-nums">
                  {selectedEmails.size} selected &middot; {filteredRecipients.length} matching people
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={loadCenterData}
                className="h-9 px-3 rounded-lg text-xs font-semibold gap-1.5"
              >
                <RefreshCw size={13} />
                <span>Sync</span>
              </Button>
            </div>

            {/* Individual Search */}
            <div className="relative">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#667085]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, email, or staff ID..."
                className="w-full h-10 pl-10 pr-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs sm:text-sm font-medium text-[#263044] outline-none focus:border-[#212E61] focus:bg-white"
              />
            </div>

            {/* Branch Filter */}
            <div className="flex flex-wrap items-center gap-1.5">
              <Building2 size={14} className="text-[#86602B] mr-0.5 shrink-0" />
              {BRANCH_OPTIONS.map((br) => (
                <button
                  key={br}
                  type="button"
                  onClick={() => setBranchFilter(br)}
                  className={cn(
                    "px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap",
                    branchFilter === br
                      ? "bg-[#212E61] text-white"
                      : "bg-[#F7F8FA] border border-[#E6EAF0] text-[#475569] hover:text-[#212E61]"
                  )}
                >
                  {br}
                </button>
              ))}
            </div>

            {/* Role Hierarchy Quick-Filters */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#667085]">
                <Filter size={13} className="text-[#86602B]" />
                <span>Role &amp; Rank Groups</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ROLE_FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setRoleFilter(opt.key)}
                    className={cn(
                      "px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap",
                      roleFilter === opt.key
                        ? opt.key === "OPS_AND_RN"
                          ? "bg-[#CEA663] text-[#212E61] font-bold"
                          : "bg-[#212E61] text-white"
                        : "bg-[#F7F8FA] border border-[#E6EAF0] text-[#475569] hover:text-[#212E61]"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Select All / Clear */}
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E6EAF0]">
              <button
                type="button"
                onClick={handleSelectAllFiltered}
                disabled={filteredRecipients.length === 0}
                className="text-xs font-bold text-[#212E61] hover:underline disabled:opacity-40 cursor-pointer"
              >
                Select All Filtered ({filteredRecipients.length})
              </button>
              <button
                type="button"
                onClick={handleClearSelection}
                disabled={selectedEmails.size === 0}
                className="text-xs font-semibold text-[#667085] hover:text-[#991B1B] disabled:opacity-40 cursor-pointer"
              >
                Clear Selected
              </button>
            </div>

            {/* Recipient Scroll List */}
            <div className="max-h-[340px] overflow-y-auto divide-y divide-[#E6EAF0] border border-[#E6EAF0] rounded-xl">
              {loadingDirectory ? (
                <div className="p-8 text-center text-xs text-[#667085]">
                  Loading staff, students, and clients...
                </div>
              ) : filteredRecipients.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#667085]">
                  No recipients match this role or branch filter.
                </div>
              ) : (
                filteredRecipients.map((r) => {
                  const checked = selectedEmails.has(r.email);
                  return (
                    <label
                      key={r.email}
                      className={cn(
                        "flex items-start gap-3 p-3 cursor-pointer transition-colors",
                        checked ? "bg-[#EEF6F6]" : "hover:bg-[#F8FAFC]"
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelectRecipient(r.email)}
                        className="mt-1 w-4 h-4 accent-[#212E61] cursor-pointer"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#212E61] truncate">{r.fullName}</p>
                        <p className="text-xs text-[#475569] truncate">{r.email}</p>
                        <p className="text-[11px] text-[#667085] mt-0.5 truncate">
                          {r.rankLabel} &middot; {r.branch}
                        </p>
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            {/* Quick Add Custom Email */}
            <div className="pt-2 border-t border-[#E6EAF0] space-y-2">
              <p className="text-xs font-semibold text-[#212E61]">Add Another Email Address</p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={manualNameInput}
                  onChange={(e) => setManualNameInput(e.target.value)}
                  placeholder="Full name"
                  className="flex-1 h-9 px-3 rounded-lg border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-medium text-[#263044] outline-none focus:border-[#212E61]"
                />
                <input
                  type="email"
                  value={manualEmailInput}
                  onChange={(e) => setManualEmailInput(e.target.value)}
                  placeholder="email@example.com"
                  className="flex-1 h-9 px-3 rounded-lg border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-medium text-[#263044] outline-none focus:border-[#212E61]"
                />
                <button
                  type="button"
                  onClick={handleAddManualRecipient}
                  className="h-9 px-3 rounded-lg bg-[#212E61] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 hover:bg-[#18234C] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus size={14} />
                  <span>Add</span>
                </button>
              </div>
            </div>
          </div>

          {/* RIGHT PANEL: Sender, Built-in Template & Email Composer */}
          <form
            onSubmit={handleSendEmails}
            className="lg:col-span-7 bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#212E61]">2. Write &amp; Send Email</h2>
                <p className="text-xs text-[#667085] mt-0.5">
                  Pick a VACS department address and a ready template, or write your own message.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPreviewTemplateId("__DRAFT__");
                    setActiveView("preview");
                  }}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[#CEA663] bg-[#FFFBEB] text-xs font-bold text-[#86602B] hover:bg-[#FEF3C7] cursor-pointer"
                >
                  <Eye size={14} />
                  <span>Preview Branded HTML</span>
                </button>
                {selectedRecipientsList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowLivePreview((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-semibold text-[#212E61] hover:bg-white cursor-pointer"
                  >
                    <span>{showLivePreview ? "Hide Variables" : "Check Variables"}</span>
                  </button>
                )}
              </div>
            </div>

            {feedback && (
              <div
                className={cn(
                  "p-3.5 rounded-xl border text-xs font-semibold flex items-start gap-2.5",
                  feedback.type === "ok"
                    ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                    : feedback.type === "warn"
                    ? "bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]"
                    : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
                )}
              >
                {feedback.type === "ok" ? (
                  <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            {/* Selected Recipients Summary Bar */}
            <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[#212E61]">
                <span className="inline-flex items-center gap-1.5">
                  <Users size={14} className="text-[#86602B]" />
                  <span>To: {selectedRecipientsList.length} Recipient(s)</span>
                </span>
                {selectedRecipientsList.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearSelection}
                    className="text-[#667085] hover:text-[#991B1B] text-xs cursor-pointer"
                  >
                    Remove All
                  </button>
                )}
              </div>
              {selectedRecipientsList.length === 0 ? (
                <p className="text-xs text-[#667085]">
                  Tick checkboxes on the left to pick individuals or entire role/branch groups.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {selectedRecipientsList.slice(0, 12).map((r) => (
                    <button
                      key={r.email}
                      type="button"
                      onClick={() => toggleSelectRecipient(r.email)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-[#E6EAF0] text-[11px] font-semibold text-[#212E61] hover:border-[#FECACA] hover:text-[#991B1B] cursor-pointer"
                    >
                      <span>{r.fullName}</span>
                      <X size={12} />
                    </button>
                  ))}
                  {selectedRecipientsList.length > 12 && (
                    <span className="text-xs font-semibold text-[#667085] px-2 py-1 tabular-nums">
                      +{selectedRecipientsList.length - 12} more
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Sender Identity & Built-In Template */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#212E61]">
                  Send From (Department Identity)
                </label>
                <select
                  value={senderEmail}
                  onChange={(e) => setSenderEmail(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs sm:text-sm font-semibold text-[#263044] outline-none focus:border-[#212E61] focus:bg-white"
                >
                  {(senders.length > 0
                    ? senders
                    : [
                        { email: "info@visitingangels.com.ng", label: "info@visitingangels.com.ng — General Inquiries" },
                        { email: "academy@visitingangels.com.ng", label: "academy@visitingangels.com.ng — VACS Academy" },
                        { email: "hr@visitingangels.com.ng", label: "hr@visitingangels.com.ng — HR & Onboarding" },
                        { email: "careers@visitingangels.com.ng", label: "careers@visitingangels.com.ng — Careers" },
                        { email: "billing@visitingangels.com.ng", label: "billing@visitingangels.com.ng — Billing & Payouts" },
                        { email: "superadmin@visitingangels.com.ng", label: "superadmin@visitingangels.com.ng — Executive Office" },
                      ]
                  ).map((s) => (
                    <option key={s.email} value={s.email}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#212E61]">
                  Built-In Zoho Email Template
                </label>
                <select
                  value={selectedTemplateId}
                  onChange={(e) => handleTemplateChange(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs sm:text-sm font-semibold text-[#263044] outline-none focus:border-[#212E61] focus:bg-white"
                >
                  <option value="custom">Custom Message (Write From Scratch)</option>
                  {templates.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Subject */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#212E61]">
                Email Subject *
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Enter a clear email subject..."
                required
                className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-semibold text-[#263044] outline-none focus:border-[#212E61] focus:bg-white"
              />
            </div>

            {/* Merge Variable Helper */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[#212E61]">
                  Message Body *
                </label>
                <div className="flex flex-wrap items-center gap-1">
                  {TEMPLATE_VARIABLES.map((v) => (
                    <button
                      key={v.token}
                      type="button"
                      onClick={() => setBodyText((prev) => `${prev}${prev && !prev.endsWith(" ") && !prev.endsWith("\n") ? " " : ""}${v.token}`)}
                      className="px-2 py-1 rounded bg-[#EEF6F6] hover:bg-[#DCEEEF] text-[11px] font-mono font-semibold text-[#212E61] cursor-pointer"
                    >
                      +{v.label}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={10}
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
                placeholder="Write your message here. Variables like {{full_name}}, {{rank}}, {{branch}}, {{staff_id}}, and {{portal_link}} fill in automatically for each recipient."
                required
                className="w-full p-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044] leading-relaxed outline-none focus:border-[#212E61] focus:bg-white resize-y"
              />
            </div>

            {showLivePreview && selectedRecipientsList[0] && (
              <div className="p-4 rounded-xl bg-[#FAFBFD] border border-[#CEA663]/50 space-y-2">
                <p className="text-xs font-bold text-[#86602B]">
                  Sample Preview for {selectedRecipientsList[0].fullName} ({selectedRecipientsList[0].email})
                </p>
                <p className="text-xs font-bold text-[#212E61]">
                  Subject: {previewVariables(subject, selectedRecipientsList[0])}
                </p>
                <p className="text-xs text-[#263044] whitespace-pre-wrap leading-relaxed">
                  {previewVariables(bodyText, selectedRecipientsList[0])}
                </p>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#E6EAF0]">
              <p className="text-xs text-[#667085] inline-flex items-center gap-1.5">
                <UserCheck size={14} className="text-[#86602B]" />
                <span>Every email is logged with 12-hour WAT time and automatic 3-retry delivery.</span>
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={sending}
                  onClick={handleSendTestToSelf}
                  className="h-11 px-4 rounded-xl border border-[#212E61]/30 hover:border-[#212E61] text-[#212E61] font-semibold text-xs gap-1.5 shrink-0"
                >
                  <Mail size={14} />
                  <span>Send Test to Me (princewill.iwuoha@gmail.com)</span>
                </Button>

                <Button
                  type="submit"
                  disabled={sending || selectedRecipientsList.length === 0}
                  className="h-11 px-6 rounded-xl bg-[#212E61] hover:bg-[#18234C] text-white font-bold text-sm gap-2 whitespace-nowrap shrink-0"
                >
                  <Send size={15} />
                  <span>
                    {sending
                      ? "Sending..."
                      : `Send Email (${selectedRecipientsList.length})`}
                  </span>
                </Button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
