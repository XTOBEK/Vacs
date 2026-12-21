import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Hash,
  Lock,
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
}: {
  user: any;
  roleMode: CliqRoleMode;
  clientIdScope?: string;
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
    isClientScoped ? "client-updates" : availableChannels[0]?.id || "branch-operations"
  );
  const [messages, setMessages] = useState<CliqMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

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

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    if (activeChannel?.isEmergency && roleMode !== "SUPERADMIN" && roleMode !== "RN") {
      setFeedback("Only Super Admin and RN Supervisors can post into #emergency-alerts.");
      return;
    }

    setSending(true);
    setFeedback(null);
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
          }),
        });
        const text = await res.text();
        const data = text && text.trim().startsWith("{") ? JSON.parse(text) : {};
        if (res.ok && data.message) {
          savedMessage = data.message as CliqMessage;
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
    <div className="space-y-6 font-sans text-[#263044]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#EEF6F6] text-[#0F4C5C] border border-[#CFE0E5] text-xs font-semibold">
            <MessageCircle size={13} />
            Collaboration · VACS Cliq
          </span>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight mt-2">
            {isClientScoped ? "Family & Care Coordination Updates" : "VACS Team Cliq & Updates"}
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            {isClientScoped
              ? "Message your Nurse Supervisor and Branch Coordinator directly."
              : "Real-time intra-agency channels, client updates, and emergency notification stream."}
          </p>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden shadow-xs min-h-[540px]">
        {/* Channel Sidebar */}
        <div className="lg:col-span-4 bg-[#212E61] text-white p-4 space-y-4">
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
                  "w-full text-left px-3.5 py-3 rounded-xl transition-colors cursor-pointer space-y-0.5",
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
                : "Emergency dispatch messages in #emergency-alerts are restricted exclusively to Super Admin and RN Supervisors."}
            </p>
          </div>
        </div>

        {/* Message Feed */}
        <div className="lg:col-span-8 flex flex-col h-[540px]">
          <div className="px-5 py-4 border-b border-[#E6EAF0] flex items-center justify-between gap-3 bg-[#F7F8FA]">
            <div>
              <h3 className="text-base font-bold text-[#212E61] flex items-center gap-2">
                {activeChannel?.label}
              </h3>
              <p className="text-xs text-[#667085]">{activeChannel?.description}</p>
            </div>
            <span className="px-2.5 py-1 rounded-md bg-white border border-[#E6EAF0] text-xs font-semibold text-[#212E61]">
              {roleMode}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-[#F7F8FA]/60">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-xs text-[#667085] space-y-2">
                <ShieldCheck size={24} className="text-[#212E61]" />
                <p className="font-semibold text-[#212E61]">No messages in {activeChannel?.label} yet.</p>
                <p>Send a clear note below to update your VACS team in real time.</p>
              </div>
            ) : (
              messages.map((m) => {
                const isSelf = m.senderUid === uid;
                return (
                  <div
                    key={m.id}
                    className={cn(
                      "max-w-[85%] rounded-2xl p-3.5 text-sm space-y-1 border",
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
