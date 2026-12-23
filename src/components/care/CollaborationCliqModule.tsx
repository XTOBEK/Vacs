import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Hash,
  Lock,
  Mail,
  MessageCircle,
  Send,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import { collection, doc, onSnapshot, query, setDoc, where } from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import { formatWatTime } from "../../lib/nigeriaTime";

export type CliqRoleMode =
  | "SUPERADMIN"
  | "COORDINATOR"
  | "RN"
  | "HR"
  | "HM"
  | "HEAD_MASTER"
  | "CAREGIVER"
  | "CLIENT"
  | "FAMILY_CARE_MANAGER"
  | "CARE_RECIPIENT";

interface CliqChannelDef {
  id: string;
  label: string;
  description: string;
  allowedRoles: CliqRoleMode[];
  isEmergency?: boolean;
}

const CLIQ_CHANNELS: CliqChannelDef[] = [
  {
    id: "all-departments",
    label: "#all-departments",
    description: "Send updates between any two departments with email alert and reply routing.",
    allowedRoles: ["SUPERADMIN", "COORDINATOR", "RN", "HR", "HM", "HEAD_MASTER", "CAREGIVER"],
  },
  {
    id: "branch-operations",
    label: "#branch-operations",
    description: "Daily shift coordination, arrivals, and branch updates.",
    allowedRoles: ["SUPERADMIN", "COORDINATOR", "RN", "HR", "HM", "HEAD_MASTER", "CAREGIVER"],
  },
  {
    id: "clinical-rn-desk",
    label: "#clinical-rn-desk",
    description: "Wellness follow-ups, nurse care routines, and handover notes.",
    allowedRoles: ["SUPERADMIN", "COORDINATOR", "RN", "CAREGIVER"],
  },
  {
    id: "superadmin-command",
    label: "#executive-office",
    description: "Direct coordination between Super Admin, Coordinators, RNs, HR, and Head of Academy.",
    allowedRoles: ["SUPERADMIN", "COORDINATOR", "RN", "HR", "HM", "HEAD_MASTER"],
  },
  {
    id: "client-updates",
    label: "#family-updates",
    description: "Direct updates between families, Nurse Supervisors, and Coordinators.",
    allowedRoles: ["SUPERADMIN", "COORDINATOR", "RN", "CLIENT", "FAMILY_CARE_MANAGER", "CARE_RECIPIENT"],
  },
  {
    id: "emergency-alerts",
    label: "#emergency-alerts",
    description: "Live agency emergency triggers dispatched by Super Admin and RN portals.",
    allowedRoles: ["SUPERADMIN", "COORDINATOR", "RN", "HR", "HM", "HEAD_MASTER"],
    isEmergency: true,
  },
];

const DEPARTMENT_OPTIONS = [
  { key: "SUPERADMIN", label: "Super Admin" },
  { key: "COORDINATOR", label: "Coordinator" },
  { key: "RN", label: "RN Supervisor" },
  { key: "HR", label: "HR & Payroll" },
  { key: "HM", label: "Training Academy" },
  { key: "BILLING", label: "Billing Desk" },
  { key: "CAREGIVER", label: "Caregivers" },
];

interface EmailDispatchSummary {
  triggered: boolean;
  sourceDepartment: string;
  targetDepartments: string[];
  replyToEmail: string;
  totalAttempted: number;
  sentCount: number;
  queuedCount: number;
  failedCount: number;
  zohoConfigured: boolean;
  deliveries: Array<{
    department: string;
    email: string;
    status: string;
    logId: string;
    zohoMessageId: string | null;
    feedbackSummary: string;
  }>;
}

interface CliqMessage {
  id: string;
  channelId: string;
  clientId?: string;
  clientName?: string;
  senderUid: string;
  senderName: string;
  senderRole: string;
  branchId: string;
  messageType: string;
  body: string;
  isEmergency: boolean;
  createdAtIso: string;
  createdAtWat: string;
}

export default function CollaborationCliqModule({
  user,
  roleMode,
  clientIdScope,
  compact = false,
}: {
  user: any;
  roleMode: CliqRoleMode;
  clientIdScope?: string;
  compact?: boolean;
}) {
  const availableChannels = useMemo(
    () => CLIQ_CHANNELS.filter((c) => c.allowedRoles.includes(roleMode)),
    [roleMode]
  );

  const isClientScoped =
    roleMode === "CLIENT" ||
    roleMode === "FAMILY_CARE_MANAGER" ||
    roleMode === "CARE_RECIPIENT";

  const [activeChannelId, setActiveChannelId] = useState<string>(() =>
    isClientScoped ? "client-updates" : availableChannels[0]?.id || "all-departments"
  );
  const [messages, setMessages] = useState<CliqMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [targetDepartments, setTargetDepartments] = useState<string[]>(["ALL"]);
  const [sendEmailNotice, setSendEmailNotice] = useState(true);
  const [lastEmailSummary, setLastEmailSummary] = useState<EmailDispatchSummary | null>(null);
  const [showReceipts, setShowReceipts] = useState(false);
  const [recentDeliveries, setRecentDeliveries] = useState<any[]>([]);
  const [loadingReceipts, setLoadingReceipts] = useState(false);

  useEffect(() => {
    if (availableChannels.length > 0 && !availableChannels.some((c) => c.id === activeChannelId)) {
      setActiveChannelId(availableChannels[0].id);
    }
  }, [availableChannels, activeChannelId]);

  const uid = auth.currentUser?.uid || user?.uid || "vacs-user";
  const effectiveClientId = isClientScoped ? clientIdScope || uid : "";

  const loadMessages = async (channelId: string) => {
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const params = new URLSearchParams({ channelId });
      if (isClientScoped && effectiveClientId) {
        params.set("clientId", effectiveClientId);
      }
      const res = await fetch(`/api/cliq/messages?${params.toString()}`, {
        headers: {
          "x-vacs-role": roleMode,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (res.ok) {
        const text = await res.text();
        if (text && text.trim().startsWith("{")) {
          const data = JSON.parse(text);
          if (Array.isArray(data.messages)) {
            setMessages((prev) => {
              const byId = new Map<string, CliqMessage>();
              for (const p of prev) byId.set(p.id, p);
              for (const m of data.messages) byId.set(m.id, m);
              return Array.from(byId.values()).sort((a, b) =>
                String(a.createdAtIso || "").localeCompare(String(b.createdAtIso || ""))
              );
            });
          }
        }
      }
    } catch {
      // Firestore real-time listener handles fallback seamlessly
    }
  };

  const loadRecentReceipts = async () => {
    if (isClientScoped) return;
    setLoadingReceipts(true);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch("/api/cliq/email-feedback", {
        headers: {
          "x-vacs-role": roleMode,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (res.ok) {
        const data = await res.json();
        setRecentDeliveries(Array.isArray(data.deliveries) ? data.deliveries : []);
      }
    } catch {
      // silent
    } finally {
      setLoadingReceipts(false);
    }
  };

  useEffect(() => {
    setMessages([]);
    setFeedback(null);
    loadMessages(activeChannelId);

    const qRef =
      isClientScoped && effectiveClientId
        ? query(
            collection(db, "collaboration_messages"),
            where("channelId", "==", "client-updates"),
            where("clientId", "==", effectiveClientId)
          )
        : query(
            collection(db, "collaboration_messages"),
            where("channelId", "==", activeChannelId)
          );

    const unsub = onSnapshot(
      qRef,
      (snap) => {
        const fsRows = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as CliqMessage[];
        if (fsRows.length > 0) {
          setMessages((prev) => {
            const byId = new Map<string, CliqMessage>();
            for (const p of prev) byId.set(p.id, p);
            for (const f of fsRows) byId.set(f.id, f);
            return Array.from(byId.values()).sort((a, b) =>
              String(a.createdAtIso || "").localeCompare(String(b.createdAtIso || ""))
            );
          });
        }
      },
      () => {}
    );

    return () => unsub();
  }, [activeChannelId, roleMode, effectiveClientId, isClientScoped]);

  const activeChannel =
    availableChannels.find((c) => c.id === activeChannelId) || availableChannels[0];

  const toggleDepartmentTarget = (key: string) => {
    if (key === "ALL") {
      setTargetDepartments(["ALL"]);
      return;
    }
    setTargetDepartments((prev) => {
      const cleaned = prev.filter((item) => item !== "ALL");
      if (cleaned.includes(key)) {
        const next = cleaned.filter((item) => item !== key);
        return next.length > 0 ? next : ["ALL"];
      }
      return [...cleaned, key];
    });
  };

  const canUseCrossDeptEmail =
    !isClientScoped && activeChannelId !== "emergency-alerts" && activeChannelId !== "client-updates";

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    if (activeChannel?.isEmergency && roleMode !== "SUPERADMIN" && roleMode !== "RN") {
      setFeedback("Only Super Admin and RN Supervisors can post into #emergency-alerts.");
      return;
    }

    setSending(true);
    setFeedback(null);
    setLastEmailSummary(null);
    const bodyText = draft.trim();
    const senderName = user?.fullName || user?.full_name || auth.currentUser?.email || roleMode;
    const nowIso = new Date().toISOString();
    const fallbackMessage: CliqMessage = {
      id: `CLIQ-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      channelId: activeChannelId,
      clientId: effectiveClientId || "",
      clientName: isClientScoped ? senderName : "",
      senderUid: uid,
      senderName,
      senderRole: roleMode,
      branchId: user?.branchId || "owerri",
      messageType: activeChannelId === "emergency-alerts" ? "EMERGENCY" : "CHAT",
      body: bodyText,
      isEmergency: activeChannelId === "emergency-alerts",
      createdAtIso: nowIso,
      createdAtWat: formatWatTime(nowIso, false),
    };

    try {
      let savedMessage: CliqMessage | null = null;
      try {
        const token = await auth.currentUser?.getIdToken().catch(() => null);
        const res = await fetch("/api/cliq/messages", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-vacs-role": roleMode,
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            channelId: activeChannelId,
            clientId: effectiveClientId || undefined,
            clientName: isClientScoped ? senderName : undefined,
            senderUid: uid,
            senderName,
            senderRole: roleMode,
            branchId: user?.branchId || "owerri",
            body: bodyText,
            ...(canUseCrossDeptEmail
              ? {
                  targetDepartments,
                  sendEmailNotification: sendEmailNotice,
                }
              : {}),
          }),
        });
        const text = await res.text();
        const data = text && text.trim().startsWith("{") ? JSON.parse(text) : {};
        if (res.ok && data.message) {
          savedMessage = data.message as CliqMessage;
          if (data.emailDispatchSummary) {
            setLastEmailSummary(data.emailDispatchSummary as EmailDispatchSummary);
            if (showReceipts) {
              void loadRecentReceipts();
            }
          }
        }
      } catch {
        // Fall through to Firestore write below
      }

      const finalMessage = savedMessage || fallbackMessage;
      let persistedToFirestore = false;
      try {
        await setDoc(doc(db, "collaboration_messages", finalMessage.id), finalMessage);
        persistedToFirestore = true;
      } catch {
        // Ignore if Firestore rules block unauthenticated preview session
      }

      if (!savedMessage && !persistedToFirestore) {
        throw new Error("Could not send your message right now. Please sign in again and retry.");
      }

      setMessages((prev) => [...prev.filter((m) => m.id !== finalMessage.id), finalMessage]);
      setDraft("");
    } catch (err: any) {
      setFeedback(err?.message || "Message could not be sent right now.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className={cn(
        "font-sans text-[#263044] flex flex-col min-h-0 flex-1",
        compact ? "gap-2.5 h-full" : "space-y-4"
      )}
    >
      {!compact && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#EEF6F6] text-[#0F4C5C] border border-[#CFE0E5] text-xs font-semibold">
              <MessageCircle size={13} />
              VACS Team Cliq
            </span>
            <h2 className="text-xl sm:text-2xl font-bold text-[#212E61] tracking-tight mt-1.5">
              {isClientScoped ? "Family & Care Updates" : "Department Messaging & Email Handoff"}
            </h2>
            <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
              {isClientScoped
                ? "Message your Nurse Supervisor and Branch Coordinator directly."
                : "Send updates between any departments and track email delivery confirmations."}
            </p>
          </div>

          {!isClientScoped && (
            <button
              type="button"
              onClick={() => {
                const next = !showReceipts;
                setShowReceipts(next);
                if (next) void loadRecentReceipts();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6EAF0] bg-white hover:bg-[#F7F8FA] text-xs font-semibold text-[#212E61] transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
            >
              <Mail size={14} className="text-[#86602B]" />
              <span>{showReceipts ? "Hide Email Receipts" : "Check Email Receipts"}</span>
            </button>
          )}
        </div>
      )}

      {feedback && (
        <div className="p-3.5 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold">
          {feedback}
        </div>
      )}

      {lastEmailSummary && (
        <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold inline-flex items-center gap-1.5">
              <CheckCircle2 size={15} />
              Department Email Notification Summary ({lastEmailSummary.sourceDepartment})
            </p>
            <span className="font-mono text-[11px]">
              Sent: {lastEmailSummary.sentCount} · Queued: {lastEmailSummary.queuedCount} · Failed: {lastEmailSummary.failedCount}
            </span>
          </div>
          <p className="text-[11px] text-[#047857]">
            Replies from receiving departments route directly back to <strong>{lastEmailSummary.replyToEmail}</strong>.
            {!lastEmailSummary.zohoConfigured &&
              " Live Zoho sending activates as soon as Zoho Mail environment keys are connected."}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {lastEmailSummary.deliveries.slice(0, 6).map((item) => (
              <div
                key={item.logId}
                className="bg-white/80 border border-[#A7F3D0] rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
              >
                <span className="truncate font-medium text-[#212E61]">{item.email}</span>
                <span className="font-bold shrink-0">{item.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {showReceipts && !isClientScoped && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#212E61]">Recent Department Email Delivery Receipts</h3>
            <button
              type="button"
              onClick={loadRecentReceipts}
              className="text-xs font-semibold text-[#86602B] hover:underline cursor-pointer"
            >
              {loadingReceipts ? "Checking..." : "Refresh"}
            </button>
          </div>
          {recentDeliveries.length === 0 ? (
            <p className="text-xs text-[#667085]">No cross-department email dispatches recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E6EAF0] text-[#667085]">
                    <th className="py-2 pr-3 font-semibold">Time (WAT)</th>
                    <th className="py-2 pr-3 font-semibold">From → To</th>
                    <th className="py-2 pr-3 font-semibold">Subject</th>
                    <th className="py-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6EAF0]">
                  {recentDeliveries.slice(0, 12).map((row: any) => (
                    <tr key={row.id}>
                      <td className="py-2 pr-3 whitespace-nowrap text-[#667085]">{row.created_at_wat}</td>
                      <td className="py-2 pr-3">
                        <span className="font-medium text-[#212E61]">{row.sender_email}</span> →{" "}
                        <span>{row.recipient_email}</span>
                      </td>
                      <td className="py-2 pr-3 text-[#263044]">{row.subject}</td>
                      <td className="py-2">
                        <span
                          className={cn(
                            "px-2 py-0.5 rounded font-semibold text-[11px]",
                            row.status === "SENT"
                              ? "bg-[#D1FAE5] text-[#065F46]"
                              : row.status === "FAILED"
                              ? "bg-[#FEE2E2] text-[#991B1B]"
                              : "bg-[#FEF3C7] text-[#92400E]"
                          )}
                        >
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <div
        className={cn(
          "bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden shadow-xs min-h-0 flex-1",
          compact ? "flex flex-col" : "grid grid-cols-1 lg:grid-cols-12 min-h-[540px]"
        )}
      >
        {/* Channel Sidebar / Compact Pill Strip */}
        {compact ? (
          <div className="bg-[#212E61] text-white px-2.5 py-2 shrink-0 flex items-center gap-1.5 overflow-x-auto">
            {availableChannels.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => setActiveChannelId(ch.id)}
                className={cn(
                  "px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0",
                  activeChannelId === ch.id
                    ? "bg-[#CEA663] text-[#212E61]"
                    : "bg-white/10 text-slate-100 hover:bg-white/20"
                )}
              >
                {ch.isEmergency ? <ShieldAlert size={12} /> : <Hash size={12} />}
                <span>{ch.label}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="lg:col-span-4 bg-[#212E61] text-white p-4 space-y-4 overflow-y-auto">
            <div className="flex items-center gap-2 px-2 pb-2 border-b border-white/10">
              <Users size={16} className="text-[#CEA663]" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
                {isClientScoped ? "Your Family Channel" : "Agency Channels"}
              </span>
            </div>
            <div className="space-y-1.5">
              {availableChannels.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setActiveChannelId(ch.id)}
                  className={cn(
                    "w-full text-left px-3.5 py-2.5 rounded-xl transition-colors cursor-pointer space-y-0.5",
                    activeChannelId === ch.id
                      ? "bg-[#CEA663] text-[#212E61]"
                      : "hover:bg-white/10 text-slate-200"
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span className="inline-flex items-center gap-1.5">
                      {ch.isEmergency ? <ShieldAlert size={14} /> : <Hash size={14} />}
                      {ch.label}
                    </span>
                  </div>
                  <p
                    className={cn(
                      "text-[11px] leading-snug",
                      activeChannelId === ch.id ? "text-[#212E61]/80" : "text-slate-400"
                    )}
                  >
                    {ch.description}
                  </p>
                </button>
              ))}
            </div>

            <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-[11px] text-slate-300 space-y-1">
              <p className="font-bold text-[#CEA663] flex items-center gap-1.5">
                <Lock size={12} /> Role Boundary Active
              </p>
              <p>
                {isClientScoped
                  ? "Family accounts only see their own updates thread. Internal staff channels stay private."
                  : "Emergency dispatch messages in #emergency-alerts are restricted to Super Admin and RN Supervisors."}
              </p>
            </div>
          </div>
        )}

        {/* Message Feed */}
        <div
          className={cn(
            "flex flex-col min-h-0 flex-1",
            !compact && "lg:col-span-8 min-h-[540px]"
          )}
        >
          <div
            className={cn(
              "border-b border-[#E6EAF0] flex items-center justify-between gap-2 bg-[#F7F8FA] shrink-0",
              compact ? "px-3.5 py-2.5" : "px-5 py-3.5"
            )}
          >
            <div className="min-w-0">
              <h3
                className={cn(
                  "font-bold text-[#212E61] flex items-center gap-2 truncate",
                  compact ? "text-sm" : "text-base"
                )}
              >
                {activeChannel?.label}
              </h3>
              <p className="text-[11px] sm:text-xs text-[#667085] truncate">
                {activeChannel?.description}
              </p>
            </div>
            <span className="px-2 py-0.5 rounded-md bg-white border border-[#E6EAF0] text-[11px] font-semibold text-[#212E61] shrink-0">
              {roleMode}
            </span>
          </div>

          <div
            className={cn(
              "flex-1 min-h-0 overflow-y-auto space-y-3 bg-[#F7F8FA]/60",
              compact ? "p-3" : "p-5"
            )}
          >
            {messages.length === 0 ? (
              <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center text-xs text-[#667085] space-y-2">
                <ShieldCheck size={24} className="text-[#212E61]" />
                <p className="font-semibold text-[#212E61]">No messages in {activeChannel?.label} yet.</p>
                <p>Send a clear update below to reach your VACS team in real time.</p>
              </div>
            ) : (
              messages.map((m) => {
                const isSelf = m.senderUid === uid;
                return (
                  <div
                    key={m.id}
                    className={cn(
                      "max-w-[85%] rounded-2xl p-3 text-sm space-y-1 border",
                      m.isEmergency
                        ? "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]"
                        : isSelf
                        ? "bg-[#212E61] border-[#212E61] text-white ml-auto"
                        : "bg-white border-[#E6EAF0] text-[#263044]"
                    )}
                  >
                    <div className="flex items-center justify-between gap-3 text-[11px] opacity-80">
                      <span className="font-bold">
                        {m.senderName} ({m.senderRole})
                      </span>
                      <span className="font-mono">
                        {m.createdAtWat || formatWatTime(m.createdAtIso, false)}
                      </span>
                    </div>
                    <p className="leading-relaxed whitespace-pre-wrap">{m.body}</p>
                  </div>
                );
              })
            )}
          </div>

          {canUseCrossDeptEmail && (
            <div className="px-4 py-3 bg-[#F7F8FA] border-t border-[#E6EAF0] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#212E61]">
                  Send From {roleMode} To:
                </span>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#263044] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendEmailNotice}
                    onChange={(e) => setSendEmailNotice(e.target.checked)}
                    className="rounded border-[#CBD5E1] text-[#212E61]"
                  />
                  <span>Also email department inboxes &amp; route replies back</span>
                </label>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleDepartmentTarget("ALL")}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer",
                    targetDepartments.includes("ALL")
                      ? "bg-[#212E61] text-white border-[#212E61]"
                      : "bg-white text-[#263044] border-[#E6EAF0] hover:border-[#212E61]"
                  )}
                >
                  All Departments
                </button>
                {DEPARTMENT_OPTIONS.map((dept) => {
                  const active = !targetDepartments.includes("ALL") && targetDepartments.includes(dept.key);
                  return (
                    <button
                      key={dept.key}
                      type="button"
                      onClick={() => toggleDepartmentTarget(dept.key)}
                      className={cn(
                        "px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer",
                        active
                          ? "bg-[#CEA663] text-[#212E61] border-[#86602B]/30"
                          : "bg-white text-[#263044] border-[#E6EAF0] hover:border-[#212E61]"
                      )}
                    >
                      {dept.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <form onSubmit={handleSend} className="p-4 bg-white border-t border-[#E6EAF0] flex gap-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              disabled={Boolean(activeChannel?.isEmergency && roleMode !== "SUPERADMIN" && roleMode !== "RN")}
              placeholder={
                activeChannel?.isEmergency && roleMode !== "SUPERADMIN" && roleMode !== "RN"
                  ? "Read-only feed: only Super Admin and RN can post emergency alerts"
                  : `Message ${activeChannel?.label}...`
              }
              className="flex-1 h-11 px-4 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm outline-none focus:border-[#212E61]"
            />
            <Button
              type="submit"
              disabled={
                sending ||
                !draft.trim() ||
                Boolean(activeChannel?.isEmergency && roleMode !== "SUPERADMIN" && roleMode !== "RN")
              }
              className="h-11 px-5 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold gap-1.5"
            >
              <Send size={14} />
              Send
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
