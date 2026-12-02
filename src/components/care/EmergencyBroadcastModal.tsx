import React, { useState } from "react";
import { AlertTriangle, Radio, Send, X } from "lucide-react";
import { addDoc, collection } from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { logAudit } from "../../lib/audit";
import { Button } from "../ui/Button";

interface EmergencyBroadcastModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: any;
  onSent?: (summary: string) => void;
}

const ALERT_TEMPLATES = [
  {
    category: "Urgent Dispatch Reassignment",
    title: "Urgent Dispatch Reassignment Required",
    defaultMsg:
      "Immediate caregiver coverage adjustment needed. Please check your schedule and respond to VACS Central Dispatch.",
  },
  {
    category: "Client Safety Escalation",
    title: "Client Safety Escalation Notice",
    defaultMsg:
      "Priority wellness follow-up required for an active home visit. RN Supervisor and assigned caregiver please coordinate immediately.",
  },
  {
    category: "Emergency Protocol",
    title: "Agency Emergency Protocol Active",
    defaultMsg:
      "All active field staff and RN supervisors: verify Safe Check-In status immediately and acknowledge this alert.",
  },
];

export default function EmergencyBroadcastModal({
  isOpen,
  onClose,
  user,
  onSent,
}: EmergencyBroadcastModalProps) {
  const [category, setCategory] = useState(ALERT_TEMPLATES[0].category);
  const [customTitle, setCustomTitle] = useState(ALERT_TEMPLATES[0].title);
  const [message, setMessage] = useState(ALERT_TEMPLATES[0].defaultMsg);
  const [targetAudience, setTargetAudience] = useState<
    "ALL_STAFF" | "ACTIVE_CAREGIVERS" | "RN_SUPERVISORS"
  >("ALL_STAFF");
  const [severity, setSeverity] = useState<"CRITICAL" | "HIGH">("CRITICAL");
  const [branchScope, setBranchScope] = useState("all");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSuper =
    user?.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com" ||
    user?.isSuper === true;

  if (!isOpen || !isSuper) return null;

  const handleCategoryChange = (val: string) => {
    setCategory(val);
    const found = ALERT_TEMPLATES.find((t) => t.category === val);
    if (found) {
      setCustomTitle(found.title);
      setMessage(found.defaultMsg);
    }
  };

  const audienceLabel =
    targetAudience === "ACTIVE_CAREGIVERS"
      ? "Active Caregivers"
      : targetAudience === "RN_SUPERVISORS"
      ? "RN Supervisors"
      : "All Staff";

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) {
      setError("Please provide clear instructions before broadcasting.");
      return;
    }

    setSending(true);
    setError(null);
    const uid = auth.currentUser?.uid || user?.uid || "superadmin";
    const nowIso = new Date().toISOString();

    try {
      await addDoc(collection(db, "notifications"), {
        type: "EMERGENCY_BROADCAST",
        audience: targetAudience,
        audienceLabel,
        category,
        severity,
        priority: severity,
        title: customTitle.trim() || category,
        message: message.trim(),
        text: message.trim(),
        branchId: branchScope,
        triggeredBy: user?.fullName || user?.email || "Super Admin",
        triggeredByUid: uid,
        read: false,
        resolved: false,
        createdAt: nowIso,
      });

      await logAudit(
        user?.email || "princewill.iwuoha@gmail.com",
        "EMERGENCY_BROADCAST_SENT",
        `Super Admin triggered ${severity} "${category}" broadcast to ${audienceLabel} (${branchScope}): ${message.trim()}`,
        branchScope
      );

      if (onSent) {
        onSent(
          `Emergency broadcast "${customTitle.trim() || category}" dispatched live to ${audienceLabel}.`
        );
      }
      onClose();
    } catch (err: any) {
      setError(err?.message || "Failed to send emergency broadcast.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-[#FECACA] overflow-hidden">
        <div className="bg-[#991B1B] text-white p-5 sm:p-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Radio size={22} />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-bold tracking-tight break-words">
                Super Admin Emergency Command
              </h3>
              <p className="text-xs text-[#FEE2E2]">
                Immediate live banner with required staff acknowledgment
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 rounded-xl hover:bg-white/15 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Close emergency broadcast modal"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleBroadcast} className="p-5 sm:p-6 space-y-4">
          {error && (
            <div className="p-3.5 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold flex items-center gap-2">
              <AlertTriangle size={16} className="shrink-0" />
              <span className="min-w-0 break-words">{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                Target Staff
              </label>
              <select
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value as any)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-sm font-medium text-[#1E293B] outline-none focus:border-[#991B1B]"
              >
                <option value="ALL_STAFF">All Staff (Caregivers &amp; RNs)</option>
                <option value="ACTIVE_CAREGIVERS">Active Caregivers Only</option>
                <option value="RN_SUPERVISORS">RN Supervisors Only</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                Severity Level
              </label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as any)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-sm font-medium text-[#1E293B] outline-none focus:border-[#991B1B]"
              >
                <option value="CRITICAL">CRITICAL — Immediate Action</option>
                <option value="HIGH">HIGH — Urgent Priority</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                Broadcast Type
              </label>
              <select
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-sm font-medium text-[#1E293B] outline-none focus:border-[#991B1B]"
              >
                {ALERT_TEMPLATES.map((t) => (
                  <option key={t.category} value={t.category}>
                    {t.category}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                Dispatch Region
              </label>
              <select
                value={branchScope}
                onChange={(e) => setBranchScope(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-sm font-medium text-[#1E293B] outline-none focus:border-[#991B1B]"
              >
                <option value="all">All VACS Hubs</option>
                <option value="owerri">Owerri Hub</option>
                <option value="lagos">Lagos Hub</option>
                <option value="abuja">Abuja Hub</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#475569] mb-1.5">
              Alert Headline
            </label>
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              maxLength={100}
              className="w-full h-11 px-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-sm font-semibold text-[#1E293B] outline-none focus:border-[#991B1B]"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#475569] mb-1.5">
              Emergency Instructions
            </label>
            <textarea
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={600}
              placeholder="Write clear instructions for staff..."
              className="w-full p-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-sm text-[#1E293B] outline-none focus:border-[#991B1B]"
              required
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="rounded-xl px-5 h-11 text-sm font-semibold"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={sending}
              variant="danger"
              className="rounded-xl px-6 h-11 text-sm font-semibold gap-2"
            >
              <Send size={15} />
              {sending ? "Broadcasting..." : "Dispatch Emergency Alert"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
