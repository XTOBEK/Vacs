import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Radio } from "lucide-react";
import {
  collection,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { useLocation } from "react-router-dom";
import { auth, db } from "../../lib/firebase";
import { logAudit } from "../../lib/audit";
import { Button } from "../ui/Button";
import { formatWatTime } from "../../lib/nigeriaTime";

interface EmergencyBroadcastBannerProps {
  user: any;
}

function toMs(val: any): number {
  if (!val) return 0;
  if (typeof val === "number") return val;
  if (typeof val === "string") {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof val?.seconds === "number") return val.seconds * 1000;
  return 0;
}

export default function EmergencyBroadcastBanner({
  user,
}: EmergencyBroadcastBannerProps) {
  const [broadcasts, setBroadcasts] = useState<any[]>([]);
  const [ackedIds, setAckedIds] = useState<Record<string, boolean>>({});
  const [ackCounts, setAckCounts] = useState<Record<string, number>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const location = useLocation();

  const uid = auth.currentUser?.uid || user?.uid;
  const isSuper =
    user?.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com" ||
    user?.isSuper === true;
  const isRN =
    user?.role === "RN" ||
    location.pathname.toLowerCase().startsWith("/admin/rm") ||
    location.pathname.toLowerCase().startsWith("/admin/rn") ||
    location.pathname.toLowerCase().startsWith("/rn");

  useEffect(() => {
    if (!uid) return;
    const q = query(
      collection(db, "notifications"),
      where("audience", "in", [
        "ALL_STAFF",
        "ACTIVE_CAREGIVERS",
        "RN_SUPERVISORS",
      ])
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const active = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((n: any) => n.type === "EMERGENCY_BROADCAST" && !n.resolved)
          .sort((a: any, b: any) => toMs(b.createdAt) - toMs(a.createdAt));
        setBroadcasts(active);
      },
      (err) => {
        console.warn("Broadcast listener warning:", err.message);
      }
    );
    return () => unsub();
  }, [uid]);

  const visibleBroadcasts = useMemo(() => {
    return broadcasts.filter((b) => {
      if (isSuper) return true;
      if (b.audience === "ALL_STAFF") return true;
      if (b.audience === "RN_SUPERVISORS") return user?.role === "RN";
      if (b.audience === "ACTIVE_CAREGIVERS") return user?.role === "CAREGIVER";
      return true;
    });
  }, [broadcasts, isSuper, user?.role]);

  useEffect(() => {
    if (!uid || visibleBroadcasts.length === 0) return;
    const unsubs: Array<() => void> = [];

    visibleBroadcasts.forEach((b) => {
      if (isSuper || isRN) {
        const unsubList = onSnapshot(
          collection(db, "notifications", b.id, "acknowledgments"),
          (snap) => {
            setAckCounts((prev) => ({ ...prev, [b.id]: snap.size }));
            const mine = snap.docs.some((d) => d.id === uid);
            setAckedIds((prev) => ({ ...prev, [b.id]: mine }));
          },
          () => {}
        );
        unsubs.push(unsubList);
      } else {
        const unsubDoc = onSnapshot(
          doc(db, "notifications", b.id, "acknowledgments", uid),
          (snap) => {
            setAckedIds((prev) => ({ ...prev, [b.id]: snap.exists() }));
          },
          () => {}
        );
        unsubs.push(unsubDoc);
      }
    });

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [visibleBroadcasts, uid, isSuper, isRN]);

  const handleAcknowledge = async (alert: any) => {
    if (!uid) return;
    setSubmittingId(alert.id);
    const nowIso = new Date().toISOString();
    try {
      await setDoc(doc(db, "notifications", alert.id, "acknowledgments", uid), {
        userId: uid,
        userName: user?.fullName || user?.email || "VACS Staff",
        role: user?.role || "CAREGIVER",
        acknowledgedAt: nowIso,
      });
      await logAudit(
        user?.email || auth.currentUser?.email || uid,
        "EMERGENCY_ALERT_ACKNOWLEDGED",
        `Acknowledged emergency broadcast "${alert.title}" (${alert.id})`,
        alert.branchId || "all"
      );
      setAckedIds((prev) => ({ ...prev, [alert.id]: true }));
    } catch (err) {
      console.warn("Acknowledge error:", err);
    } finally {
      setSubmittingId(null);
    }
  };

  const handleResolveBroadcast = async (broadcastId: string) => {
    setSubmittingId(broadcastId);
    try {
      await updateDoc(doc(db, "notifications", broadcastId), {
        resolved: true,
        read: true,
        resolvedBy: user?.fullName || user?.email || "Super Admin",
        resolvedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.warn("Resolve broadcast warning:", err);
    } finally {
      setSubmittingId(null);
    }
  };

  if (visibleBroadcasts.length === 0) return null;

  return (
    <div className="space-y-3 mb-6">
      {visibleBroadcasts.slice(0, 2).map((alert) => {
        const isAcked = Boolean(ackedIds[alert.id]);
        const ackCount = ackCounts[alert.id] || 0;
        const sentTime = alert.createdAt
          ? formatWatTime(toMs(alert.createdAt), false)
          : "Just now";

        return (
          <div
            key={alert.id}
            className="rounded-2xl bg-[#FEE2E2] text-[#991B1B] p-4 sm:p-5 border border-[#FECACA] shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#991B1B] text-white flex items-center justify-center shrink-0">
                {alert.category === "Emergency Protocol" ? (
                  <Radio size={18} />
                ) : (
                  <AlertTriangle size={18} />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold">
                  <span className="px-2.5 py-0.5 rounded-md bg-[#991B1B] text-white">
                    {alert.severity || "CRITICAL"} · {alert.audienceLabel || "All Staff"}
                  </span>
                  <span className="tabular-nums">
                    Sent {sentTime} ·{" "}
                    {alert.branchId && alert.branchId !== "all"
                      ? `${alert.branchId.toUpperCase()} Hub`
                      : "All Hubs"}
                  </span>
                  {(isSuper || isRN) && (
                    <span className="font-mono tabular-nums bg-white/80 px-2 py-0.5 rounded-md border border-[#FECACA]">
                      {ackCount} acknowledged
                    </span>
                  )}
                </div>
                <p className="text-base font-bold text-[#7F1D1D] break-words">
                  {alert.title}
                </p>
                <p className="text-sm text-[#991B1B] leading-relaxed break-words">
                  {alert.message || alert.text}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!isAcked ? (
                <Button
                  size="sm"
                  disabled={submittingId === alert.id}
                  onClick={() => handleAcknowledge(alert)}
                  variant="danger"
                >
                  {submittingId === alert.id ? "Confirming..." : "Acknowledge Alert"}
                </Button>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#D1FAE5] text-[#065F46] border border-[#A7F3D0] text-xs font-semibold">
                  <CheckCircle2 size={14} />
                  Acknowledged
                </span>
              )}

              {isSuper && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={submittingId === alert.id}
                  onClick={() => handleResolveBroadcast(alert.id)}
                  className="border-[#FECACA] text-[#991B1B] hover:bg-white"
                >
                  Clear Alert
                </Button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
