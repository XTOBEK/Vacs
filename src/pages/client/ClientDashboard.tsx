import { useState, useEffect, type FormEvent } from "react";
import { Routes, Route, Link, useLocation } from "react-router-dom";
import DashboardLayout from "../../components/layout/DashboardLayout";
import {
  Heart,
  FileText,
  Wallet,
  MessageSquare,
  Calendar,
  History,
  ShieldCheck,
  Activity,
  Thermometer,
  Zap,
  Clock,
  Phone,
  Mail,
  Download,
  ShieldAlert,
  X,
  Plus,
  ArrowDownLeft,
  Lock,
  CheckCircle2,
  Building2,
  Gift,
  Bell,
  MessageCircle,
  Smartphone,
  Users,
  ClipboardList,
  Settings,
  UserCheck,
  Home,
  ArrowRight,
  ArrowUpRight,
  FolderOpen,
  MapPin,
} from "lucide-react";
import ManualBankPaymentCard from "../../components/common/ManualBankPaymentCard";
import ReferralsDashboardPanel, { ReferAndEarnWidget } from "../shared/ReferralsDashboardView";
import AppDownloadCenter from "../../components/dashboard/AppDownloadCenter";
import { Button } from "../../components/ui/Button";
import { cn } from "../../lib/utils";
import {
  db,
  auth,
  handleFirestoreError,
  OperationType,
} from "../../lib/firebase";
import {
  doc,
  getDoc,
  onSnapshot,
  updateDoc,
  setDoc,
  collection,
  query,
  where,
  addDoc,
} from "firebase/firestore";
import SecurityDeskModule from "../../components/care/SecurityDeskModule";
import { TeamCliqRouteView } from "../../components/care/PersistentTeamCliqShell";
import { resolveCanonicalRole } from "../../lib/rbac";
import {
  FamilyBeneficiariesModule,
  FamilyAccessModule,
} from "../../components/client/FamilyBeneficiariesModule";
import { FamilyCareTimelineView } from "../../components/client/FamilyCareTimelineView";
import {
  ClientCareTeamView,
  ClientCarePlanView,
  ClientDocumentsView,
  ClientSupportTicketsView,
  ClientAccountSettingsView,
} from "../../components/client/ClientPortalModules";
import {
  formatWatScheduleRange,
  formatWatTime,
} from "../../lib/nigeriaTime";

function ClientSupport({ client }: { client: any }) {
  const clientScopeId = auth.currentUser?.uid || client?.uid || client?.id;
  return (
    <div className="space-y-6 font-sans">
      <TeamCliqRouteView />
      <div className="p-5 bg-[#F7F0E4]/70 border border-[#CEA663]/40 rounded-2xl text-center">
        <p className="text-xs font-bold text-[#86602B] uppercase tracking-wider">
          Our Care Promise
        </p>
        <p className="text-sm text-[#263044] mt-1 leading-relaxed">
          Please make all payments through VACS directly so nurse supervision and caregiver cover stay active.
        </p>
      </div>
    </div>
  );
}

function ClientNotificationsView({ client, basePath }: { client: any; basePath: string }) {
  const uid = auth.currentUser?.uid || client?.uid;
  const [alerts, setAlerts] = useState<any[]>([]);
  const [recentLogs, setRecentLogs] = useState<any[]>([]);
  const [recentShifts, setRecentShifts] = useState<any[]>([]);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefFeedback, setPrefFeedback] = useState<string | null>(null);
  const [prefs, setPrefs] = useState({
    guardianName: client?.fullName || client?.full_name || "",
    whatsappPhone: client?.phone || client?.phoneNumber || "",
    alertEmail: client?.email || "",
    channels: {
      inApp: true,
      whatsapp: true,
      email: true,
      sms: false,
    },
    events: {
      shiftArrivalDeparture: true,
      dailyMealsAndActivities: true,
      wellnessFlags: true,
      invoicesAndReceipts: true,
    },
  });

  useEffect(() => {
    if (!uid) return;
    const unsubNotifs = onSnapshot(
      query(collection(db, "notifications"), where("userId", "==", uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a: any, b: any) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
        setAlerts(list);
      },
      (err) => console.warn("Guardian notifications listener:", err.message)
    );

    const unsubShifts = onSnapshot(
      query(collection(db, "shifts"), where("clientId", "==", uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a: any, b: any) => String(b.date || "").localeCompare(String(a.date || "")))
          .slice(0, 6);
        setRecentShifts(list);
      },
      (err) => console.warn("Guardian shifts listener:", err.message)
    );

    const unsubLogs = onSnapshot(
      query(collection(db, "care_logs"), where("clientId", "==", uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a: any, b: any) => String(b.timestamp || "").localeCompare(String(a.timestamp || "")))
          .slice(0, 6);
        setRecentLogs(list);
      },
      (err) => console.warn("Guardian care logs listener:", err.message)
    );

    return () => {
      unsubNotifs();
      unsubShifts();
      unsubLogs();
    };
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    let active = true;
    const loadPrefs = async () => {
      try {
        const idToken = await auth.currentUser?.getIdToken();
        if (idToken) {
          const res = await fetch(`/api/client/notification-preferences/${encodeURIComponent(uid)}`, {
            headers: { Authorization: `Bearer ${idToken}` },
          });
          if (res.ok) {
            const data = await res.json();
            if (active && data?.preferences) {
              setPrefs((prev) => ({
                ...prev,
                ...data.preferences,
                channels: { ...prev.channels, ...(data.preferences.channels || {}) },
                events: { ...prev.events, ...(data.preferences.events || {}) },
              }));
              return;
            }
          }
        }
      } catch {
        // fallback below
      }
      try {
        const raw = localStorage.getItem(`vacs_guardian_prefs_${uid}`);
        if (raw && active) {
          const parsed = JSON.parse(raw);
          setPrefs((prev) => ({ ...prev, ...parsed }));
        }
      } catch {
        // ignore
      }
    };
    loadPrefs();
    return () => {
      active = false;
    };
  }, [uid]);

  const handleSavePrefs = async (e: FormEvent) => {
    e.preventDefault();
    if (!uid) return;
    setSavingPrefs(true);
    setPrefFeedback(null);
    try {
      try {
        localStorage.setItem(`vacs_guardian_prefs_${uid}`, JSON.stringify(prefs));
      } catch {
        // ignore
      }
      const idToken = await auth.currentUser?.getIdToken();
      if (idToken) {
        const res = await fetch(`/api/client/notification-preferences/${encodeURIComponent(uid)}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ preferences: prefs }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Could not save alert settings.");
        }
      }
      setPrefFeedback("Guardian alert preferences saved.");
      setTimeout(() => setPrefFeedback(null), 4000);
    } catch (err: any) {
      setPrefFeedback(err?.message || "Saved locally. Sign in again to sync with server.");
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleMarkAllRead = async () => {
    const unread = alerts.filter((a) => !a.read);
    if (unread.length === 0) return;
    try {
      await Promise.all(
        unread.map((a) =>
          updateDoc(doc(db, "notifications", a.id), {
            read: true,
            synchronizedAt: new Date().toISOString(),
          })
        )
      );
    } catch {
      // non-blocking
    }
  };

  const unreadCount = alerts.filter((a) => !a.read).length;
  const whatsappUpdateHref = `https://wa.me/2348062146613?text=${encodeURIComponent(
    `Hello VACS Care Desk, I am checking in as Guardian for ${client?.fullName || "my loved one"} (Account: ${(uid || "").slice(0, 8)}). Please share today's care update.`
  )}`;

  const combinedFeed = [
    ...alerts.map((a) => ({
      id: `notif-${a.id}`,
      rawId: a.id,
      kind: a.type || "CARE_ALERT",
      title: a.title || "Family Care Update",
      message: a.message || a.text || "",
      timeIso: a.createdAt || "",
      unread: !a.read,
      severity: a.severity || "LOW",
    })),
    ...recentLogs.map((l) => ({
      id: `log-${l.id}`,
      rawId: l.id,
      kind: "DAILY_LOG",
      title: `Daily Care Note Saved by ${l.caregiverName || "Caregiver"}`,
      message: [
        Array.isArray(l.activities) && l.activities.length > 0
          ? `Activities: ${l.activities.join(", ")}.`
          : "",
        l.notes ? `Note: ${l.notes}` : "",
        l.flaggedToRn ? "Sent to Supervising Nurse for review." : "",
      ]
        .filter(Boolean)
        .join(" ") || "Care visit activity recorded.",
      timeIso: l.timestamp || "",
      unread: false,
      severity: l.flaggedToRn ? "HIGH" : "LOW",
    })),
    ...recentShifts.map((s) => ({
      id: `shift-${s.id}`,
      rawId: s.id,
      kind: "SHIFT_UPDATE",
      title: `Visit ${s.status === "COMPLETED" ? "Completed" : s.status === "ONGOING" ? "In Progress" : "Scheduled"} (${s.date || "Today"})`,
      message: `Caregiver: ${s.caregiverName || "Assigned Caregiver"} · ${formatWatScheduleRange(s.startTime || "08:00", s.endTime || "16:00")}`,
      timeIso: s.completedAt || s.startedAt || s.date || "",
      unread: false,
      severity: "LOW",
    })),
  ]
    .sort((a, b) => String(b.timeIso || "").localeCompare(String(a.timeIso || "")))
    .slice(0, 18);

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
            Guardian View
          </p>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
            Family Alerts &amp; Notifications
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            See real-time visit check-ins, daily care notes, and choose how guardians receive updates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {unreadCount > 0 && (
            <Button type="button" variant="outline" size="sm" onClick={handleMarkAllRead} className="min-h-[40px] rounded-xl text-xs">
              Mark {unreadCount} Read
            </Button>
          )}
          <a
            href={whatsappUpdateHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-[#0F766E] hover:bg-[#0D5F58] text-white text-xs font-bold transition-colors"
          >
            <MessageCircle size={15} />
            <span>Ask Care Desk on WhatsApp</span>
          </a>
        </div>
      </div>

      {/* How Guardian Notifications Work */}
      <div className="bg-[#EEF6F6] border border-[#A3C7CF] rounded-2xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="space-y-1">
          <p className="text-xs font-bold text-[#0F4C5C]">1. Live In-App Bell &amp; Inbox</p>
          <p className="text-xs text-[#263044] leading-relaxed">
            Active now. Every visit check-in, meal log, invoice update, and nurse alert appears immediately here and under the top bell icon.
          </p>
        </div>
        <div className="space-y-1">
          <p className="text-xs font-bold text-[#0F4C5C]">2. Direct WhatsApp Check-In</p>
          <p className="text-xs text-[#263044] leading-relaxed">
            Tap &ldquo;Ask Care Desk on WhatsApp&rdquo; anytime or install the standalone VACS app from{" "}
            <Link to={`${basePath}/downloads`} className="underline font-semibold">
              Mobile App
            </Link>{" "}
            for quick home-screen access.
          </p>
        </div>
        <div className="space-y-1">
          <p className="text-xs font-bold text-[#92400E]">3. Auto WhatsApp / SMS Push</p>
          <p className="text-xs text-[#263044] leading-relaxed">
            Save your preferred contact below. Automatic off-app SMS &amp; WhatsApp push activates once live messaging gateway keys are added at launch.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Live Feed */}
        <div className="lg:col-span-7 bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden shadow-xs">
          <div className="p-5 border-b border-[#E6EAF0] bg-[#F7F8FA] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Bell size={18} className="text-[#212E61]" />
              <h3 className="text-base font-bold text-[#212E61]">Recent Care &amp; Visit Alerts</h3>
            </div>
            <span className="text-xs font-semibold text-[#667085] tabular-nums">
              {combinedFeed.length} Updates
            </span>
          </div>

          <div className="divide-y divide-[#E6EAF0]">
            {combinedFeed.length === 0 ? (
              <div className="p-12 text-center text-sm text-[#667085]">
                No alerts recorded yet. Updates appear here automatically once visits begin.
              </div>
            ) : (
              combinedFeed.map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    "p-4 sm:p-5 space-y-1.5 transition-colors",
                    item.unread ? "bg-[#F7F0E4]/45" : "bg-white"
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-bold text-[#212E61]">{item.title}</p>
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0",
                        item.severity === "CRITICAL" || item.severity === "HIGH"
                          ? "bg-[#FEF3C7] text-[#92400E]"
                          : item.unread
                            ? "bg-[#212E61] text-white"
                            : "bg-[#F7F8FA] text-[#667085]"
                      )}
                    >
                      {item.unread ? "New" : item.kind.replace(/_/g, " ")}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#263044] leading-relaxed">{item.message}</p>
                  {item.timeIso && (
                    <p className="text-[11px] text-[#667085] tabular-nums">
                      {item.timeIso.includes("T") ? formatWatTime(item.timeIso, true) : item.timeIso}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: Channel Preferences */}
        <form
          onSubmit={handleSavePrefs}
          className="lg:col-span-5 bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs"
        >
          <div>
            <h3 className="text-base font-bold text-[#212E61]">Guardian Alert Settings</h3>
            <p className="text-xs text-[#667085] mt-0.5">
              Choose who should receive care updates and which moments trigger an alert.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">
                Primary Family Guardian Name
              </label>
              <input
                type="text"
                value={prefs.guardianName}
                onChange={(e) => setPrefs((p) => ({ ...p, guardianName: e.target.value }))}
                placeholder="e.g. Mrs. Folake Adeyemi"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044] outline-none focus:border-[#212E61]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">
                WhatsApp / Phone Number
              </label>
              <input
                type="tel"
                value={prefs.whatsappPhone}
                onChange={(e) => setPrefs((p) => ({ ...p, whatsappPhone: e.target.value }))}
                placeholder="+234 800 000 0000"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044] outline-none focus:border-[#212E61]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">
                Alert Email Address
              </label>
              <input
                type="email"
                value={prefs.alertEmail}
                onChange={(e) => setPrefs((p) => ({ ...p, alertEmail: e.target.value }))}
                placeholder="family@example.com"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044] outline-none focus:border-[#212E61]"
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-[#E6EAF0]">
            <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
              Delivery Channels
            </p>
            {[
              { key: "inApp" as const, label: "In-App Portal Bell & Inbox (Live Now)" },
              { key: "whatsapp" as const, label: "WhatsApp Care Alerts (Ready when Gateway Connected)" },
              { key: "email" as const, label: "Email Visit Summaries (Ready when Gateway Connected)" },
              { key: "sms" as const, label: "SMS Text Alerts (Ready when Gateway Connected)" },
            ].map((ch) => (
              <label key={ch.key} className="flex items-center gap-2.5 text-xs sm:text-sm text-[#263044] cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.channels[ch.key]}
                  onChange={(e) =>
                    setPrefs((p) => ({
                      ...p,
                      channels: { ...p.channels, [ch.key]: e.target.checked },
                    }))
                  }
                  className="w-4 h-4 accent-[#212E61]"
                />
                <span>{ch.label}</span>
              </label>
            ))}
          </div>

          <div className="space-y-2.5 pt-2 border-t border-[#E6EAF0]">
            <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
              Alert Moments
            </p>
            {[
              { key: "shiftArrivalDeparture" as const, label: "Caregiver Arrival & Departure Check-Ins" },
              { key: "dailyMealsAndActivities" as const, label: "Daily Meals, Bathing & Activity Logs" },
              { key: "wellnessFlags" as const, label: "Wellness Reading Flags & RN Review Notes" },
              { key: "invoicesAndReceipts" as const, label: "Billing Invoices & Payment Confirmations" },
            ].map((ev) => (
              <label key={ev.key} className="flex items-center gap-2.5 text-xs sm:text-sm text-[#263044] cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.events[ev.key]}
                  onChange={(e) =>
                    setPrefs((p) => ({
                      ...p,
                      events: { ...p.events, [ev.key]: e.target.checked },
                    }))
                  }
                  className="w-4 h-4 accent-[#212E61]"
                />
                <span>{ev.label}</span>
              </label>
            ))}
          </div>

          <Button type="submit" disabled={savingPrefs} className="w-full min-h-[44px] rounded-xl font-semibold">
            {savingPrefs ? "Saving Preferences..." : "Save Guardian Alert Preferences"}
          </Button>

          {prefFeedback && (
            <p className="text-xs font-semibold text-[#065F46] bg-[#D1FAE5] border border-[#A7F3D0] p-3 rounded-xl">
              {prefFeedback}
            </p>
          )}
        </form>
      </div>
    </div>
  );
}

function VitalMetric({ icon, label, value, unit }: any) {
  return (
    <div className="p-4 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl flex flex-col justify-between gap-2 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#667085]">{label}</span>
        <div className="w-8 h-8 rounded-lg bg-white border border-[#E6EAF0] flex items-center justify-center shrink-0">
          {icon}
        </div>
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className="text-2xl font-bold text-[#212E61] tracking-tight tabular-nums">
          {value}
        </span>
        <span className="text-xs font-medium text-[#667085]">{unit}</span>
      </div>
    </div>
  );
}

function ReminderItem({
  time,
  text,
  status,
}: {
  time: string;
  text: string;
  status: "PENDING" | "UPCOMING" | "COMPLETED";
}) {
  const dotClass =
    status === "PENDING"
      ? "bg-[#CEA663]"
      : status === "UPCOMING"
      ? "bg-[#A3C7CF]"
      : "bg-emerald-400";

  return (
    <div className="flex items-start gap-3 py-2.5 border-b border-white/10 last:border-b-0">
      <span className={cn("w-2 h-2 rounded-full mt-1.5 shrink-0", dotClass)} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-white leading-snug">{text}</p>
        <p className="text-xs text-[#A3C7CF] mt-0.5 tabular-nums">{time}</p>
      </div>
    </div>
  );
}

function CaregiverContactItem({ icon, label, value }: any) {
  return (
    <div className="p-4 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl min-w-0">
      <div className="flex items-center gap-2.5 mb-1.5">
        <div className="w-7 h-7 rounded-lg bg-white border border-[#E6EAF0] flex items-center justify-center shrink-0">
          {icon}
        </div>
        <span className="text-xs font-semibold text-[#667085]">{label}</span>
      </div>
      <p className="text-sm font-bold text-[#212E61] break-words">{value}</p>
    </div>
  );
}

function ClientCareLogs() {
  const [shifts, setShifts] = useState<any[]>([]);

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    const unsub = onSnapshot(
      query(collection(db, "shifts"), where("clientId", "==", uid)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a: any, b: any) => (b.date || "").localeCompare(a.date || ""));
        setShifts(list);
      },
      (err) => console.warn("Care reports stream failed:", err.message)
    );
    return () => unsub();
  }, []);

  const downloadSummary = (shift: any) => {
    const text = [
      `VACS NURSE CHECK-IN SUMMARY`,
      `Visit ID: ${shift.id}`,
      `Date: ${shift.date || "Scheduled"} (${formatWatScheduleRange(
        shift.startTime || "08:00",
        shift.endTime || "16:00"
      )})`,
      `Caregiver: ${shift.caregiverName || "Assigned Caregiver"}`,
      `Status: ${shift.status || "SCHEDULED"}`,
      `Nurse Review: ${
        shift.rnAudited
          ? `Checked by ${shift.rnReviewedBy || "RN Supervisor"}`
          : "Pending Nurse Review"
      }`,
    ].join("\n");
    const blob = new Blob([text], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vacs-visit-${shift.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 font-sans">
      <div>
        <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
          Nurse Check-In Summary
        </h2>
        <p className="text-sm text-[#667085] mt-1">
          View past visits, daily care notes, and nurse checks for your loved one.
        </p>
      </div>

      <div className="grid gap-4">
        {shifts.length === 0 ? (
          <div className="p-12 bg-white rounded-2xl border border-[#E6EAF0] text-center text-sm text-[#667085]">
            No visit summaries are recorded yet.
          </div>
        ) : (
          shifts.map((shift) => (
            <div
              key={shift.id}
              className="p-5 sm:p-6 bg-white rounded-2xl border border-[#E6EAF0] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-12 h-12 bg-[#F7F8FA] rounded-xl flex items-center justify-center text-[#212E61] border border-[#E6EAF0] shrink-0">
                  <History size={22} />
                </div>
                <div className="min-w-0">
                  <p className="font-bold text-[#212E61] text-base">
                    Visit on {shift.date || "Scheduled"} ({shift.status === "COMPLETED" ? "Completed" : shift.status === "ONGOING" ? "In Progress" : "Scheduled"})
                  </p>
                  <p className="text-xs text-[#667085] mt-1">
                    Caregiver: {shift.caregiverName || "Assigned Caregiver"} ·{" "}
                    {shift.rnAudited ? "Checked by Nurse" : "Monitored by VACS"}
                  </p>
                </div>
              </div>
              <Button
                onClick={() => downloadSummary(shift)}
                variant="outline"
                className="h-10 px-4 rounded-xl text-xs font-semibold gap-2 shrink-0"
              >
                <FileText size={15} />
                Download Summary
              </Button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function ClientSchedule() {
  const [shifts, setShifts] = useState<any[]>([]);

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    const unsub = onSnapshot(
      query(collection(db, "shifts"), where("clientId", "==", uid)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a: any, b: any) => (a.date || "").localeCompare(b.date || ""));
        setShifts(list);
      },
      (err) => console.warn(err.message)
    );
    return () => unsub();
  }, []);

  return (
    <div className="space-y-6 font-sans">
      <div>
        <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
          Shift Schedule
        </h2>
        <p className="text-sm text-[#667085] mt-1">
          See upcoming and completed home visits at a glance.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {shifts.length === 0 ? (
          <div className="md:col-span-2 p-12 bg-white rounded-2xl border border-[#E6EAF0] text-center text-sm text-[#667085]">
            No visits are scheduled yet. Message support if you would like to add a visit.
          </div>
        ) : (
          shifts.map((s) => (
            <div
              key={s.id}
              className="bg-white p-5 rounded-2xl border border-[#E6EAF0] shadow-xs flex items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <p className="text-base font-bold text-[#212E61]">
                  {s.date || "Scheduled Visit"}
                </p>
                <p className="text-xs text-[#667085] mt-1 tabular-nums">
                  {formatWatScheduleRange(s.startTime || "08:00", s.endTime || "16:00")}
                </p>
                <p className="text-xs font-semibold text-[#212E61] mt-2">
                  Caregiver: {s.caregiverName || "Assigned Caregiver"}
                </p>
              </div>
              <span
                className={cn(
                  "px-3 py-1 rounded-lg text-xs font-semibold border shrink-0",
                  s.status === "COMPLETED"
                    ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                    : s.status === "ONGOING"
                    ? "bg-[#EEF6F6] text-[#212E61] border-[#A3C7CF]"
                    : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                )}
              >
                {s.status === "COMPLETED"
                  ? "Completed"
                  : s.status === "ONGOING"
                  ? "In Progress"
                  : "Scheduled"}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function ClientBilling({ wallet, client }: { wallet: any; client: any }) {
  const [showTopUp, setShowTopUp] = useState(false);
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [selectedReceipt, setSelectedReceipt] = useState<any>(null);
  const [manualInvoicePayment, setManualInvoicePayment] = useState<{
    reference: string;
    invoiceId: string;
    amountNgn: number;
    title: string;
  } | null>(null);
  const [billingMessage, setBillingMessage] = useState<string | null>(null);

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    const unsub = onSnapshot(
      query(collection(db, "invoices"), where("clientId", "==", uid)),
      (snap) => {
        setInvoices(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      (err) => console.warn("Invoices read skipped:", err.message)
    );
    return () => unsub();
  }, []);

  const balance = wallet?.balance || 0;

  const handleTopUp = async () => {
    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) return;
    setLoading(true);
    try {
      const userId = auth.currentUser?.uid;
      if (!userId) return;

      await setDoc(
        doc(db, "users", userId, "wallet", "main"),
        {
          balance: balance + Number(amount),
          lastTopUp: new Date().toISOString(),
          currency: "NGN",
        },
        { merge: true }
      );

      setShowTopUp(false);
      setAmount("");
      setBillingMessage("Funds added to your VACS wallet.");
      setTimeout(() => setBillingMessage(null), 4000);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, "wallet/main");
    } finally {
      setLoading(false);
    }
  };

  const loadClientInvoices = async () => {
    const uid = auth.currentUser?.uid || client?.uid;
    if (!uid) return;
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch("/api/invoices", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        const mine = (data.invoices || []).filter(
          (inv: any) =>
            inv.clientId === uid ||
            inv.clientRecordId === uid ||
            (client?.fullName &&
              String(inv.clientName || "").toLowerCase() ===
                String(client.fullName).toLowerCase())
        );
        if (mine.length > 0) {
          setInvoices((prev) => {
            const map = new Map<string, any>();
            for (const item of prev) map.set(item.id, item);
            for (const item of mine) map.set(item.id, { ...(map.get(item.id) || {}), ...item });
            return Array.from(map.values());
          });
        }
      }
    } catch {
      // ignore offline
    }
  };

  useEffect(() => {
    loadClientInvoices();
  }, [client?.uid, client?.fullName]);

  const handleStartManualInvoicePayment = async (inv: any) => {
    const amt = Number(inv.amount || 0);
    if (amt <= 0) return;
    const title = inv.servicePackage || inv.items || `Invoice ${inv.invoiceNumber || inv.id}`;
    let reference = String(inv.paymentReference || "").trim();
    if (!reference) {
      try {
        const res = await fetch("/api/invoices/initialize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            invoiceId: inv.id,
            email: client?.email || auth.currentUser?.email || "client@visitingangels.com.ng",
            returnPath: "/portal/client/billing",
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (data?.reference) {
          reference = data.reference;
        }
      } catch {
        // fallback below
      }
    }
    if (!reference) {
      const slug = String(client?.fullName || inv.clientName || "CLIENT")
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "")
        .slice(0, 10) || "CLIENT";
      const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
      reference = `VACS-INV-${String(inv.invoiceNumber || inv.id).replace(/[^0-9]/g, "").slice(-4) || "001"}-${slug}-${suffix}`;
    }
    setManualInvoicePayment({
      reference,
      invoiceId: inv.id,
      amountNgn: amt,
      title,
    });
  };

  const handlePayFromWallet = async (inv: any) => {
    const amt = Number(inv.amount || 0);
    if (amt <= 0) return;
    if (balance < amt) {
      setBillingMessage("Your wallet balance is too low. Please add funds first.");
      return;
    }
    const userId = auth.currentUser?.uid;
    if (!userId) return;
    try {
      await setDoc(
        doc(db, "users", userId, "wallet", "main"),
        {
          balance: balance - amt,
          lastPaymentAt: new Date().toISOString(),
          currency: "NGN",
        },
        { merge: true }
      );
      await addDoc(collection(db, "notifications"), {
        type: "PAYMENT_SUBMITTED",
        severity: "LOW",
        title: `Wallet Payment for ${inv.id}`,
        text: `${client?.fullName || "Client"} paid ₦${amt.toLocaleString()} from wallet for invoice ${inv.id}.`,
        message: `${client?.fullName || "Client"} paid ₦${amt.toLocaleString()} from wallet for invoice ${inv.id}.`,
        userId,
        targetRole: "HR",
        allowedRoles: ["HR", "SUPERADMIN"],
        branchId: client?.branchId || "owerri",
        read: false,
        createdAt: new Date().toISOString(),
      });
      setBillingMessage(
        `Payment of ₦${amt.toLocaleString()} submitted from your wallet.`
      );
      setTimeout(() => setBillingMessage(null), 4000);
    } catch (err: any) {
      setBillingMessage(`Payment failed: ${err.message}`);
    }
  };

  return (
    <div className="space-y-6 font-sans relative">
      <div>
        <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
          Billing &amp; Payments
        </h2>
        <p className="text-sm text-[#667085] mt-1">
          Manage your care wallet, check invoices, and view payment receipts.
        </p>
      </div>

      {billingMessage && (
        <div className="px-4 py-3 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-sm font-semibold">
          {billingMessage}
        </div>
      )}

      {selectedReceipt && (
        <div className="fixed inset-0 z-[120] bg-[#212E61]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 sm:p-8 max-w-md w-full space-y-5 shadow-xl border border-[#E6EAF0]">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-[#212E61]">Payment Receipt</h3>
              <button
                type="button"
                onClick={() => setSelectedReceipt(null)}
                className="w-9 h-9 rounded-lg text-[#667085] hover:bg-[#F7F8FA] flex items-center justify-center cursor-pointer"
                aria-label="Close receipt"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-4 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl space-y-2 text-sm text-[#263044]">
              <p>
                <span className="font-semibold text-[#667085]">Invoice:</span>{" "}
                <span className="font-bold text-[#212E61]">{selectedReceipt.id}</span>
              </p>
              <p>
                <span className="font-semibold text-[#667085]">Care Dates:</span>{" "}
                {selectedReceipt.period || selectedReceipt.date || "Current Care Cycle"}
              </p>
              <p>
                <span className="font-semibold text-[#667085]">Amount:</span>{" "}
                <span className="font-bold tabular-nums">
                  ₦{Number(selectedReceipt.amount || 0).toLocaleString()}
                </span>
              </p>
              <p>
                <span className="font-semibold text-[#667085]">Status:</span>{" "}
                {selectedReceipt.status || "PAID"}
              </p>
            </div>
            <Button
              onClick={() => setSelectedReceipt(null)}
              className="w-full h-11 rounded-xl text-sm font-semibold"
            >
              Close
            </Button>
          </div>
        </div>
      )}

      {manualInvoicePayment && (
        <div className="fixed inset-0 z-[115] bg-[#212E61]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="max-w-xl w-full my-8 relative">
            <button
              type="button"
              onClick={() => setManualInvoicePayment(null)}
              className="absolute -top-3 -right-3 z-10 w-10 h-10 rounded-full bg-white text-[#212E61] shadow-md border border-[#E6EAF0] flex items-center justify-center hover:bg-[#F7F8FA] cursor-pointer"
              aria-label="Close bank transfer card"
            >
              <X size={18} />
            </button>
            <ManualBankPaymentCard
              reference={manualInvoicePayment.reference}
              amountNgn={manualInvoicePayment.amountNgn}
              title={manualInvoicePayment.title}
              payerName={client?.fullName || ""}
              payerPhone={client?.phone || ""}
              payerEmail={client?.email || auth.currentUser?.email || ""}
              targetType="INVOICE"
              targetId={manualInvoicePayment.invoiceId}
              payerId={client?.uid || auth.currentUser?.uid || ""}
              onProofSubmitted={() => {
                setManualInvoicePayment(null);
                setBillingMessage(
                  `Proof sent for reference ${manualInvoicePayment.reference}. Our team is checking your transfer.`
                );
                loadClientInvoices();
                setTimeout(() => setBillingMessage(null), 6000);
              }}
            />
          </div>
        </div>
      )}

      {showTopUp && (
        <div className="fixed inset-0 z-[110] bg-[#212E61]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 sm:p-8 shadow-xl border border-[#E6EAF0] space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-[#212E61]">Add Funds</h3>
                <p className="text-xs text-[#667085] mt-0.5">
                  Add money to your family care wallet
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTopUp(false)}
                className="w-9 h-9 rounded-lg bg-[#F7F8FA] flex items-center justify-center text-[#667085] hover:text-[#212E61] cursor-pointer"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4">
              <div className="bg-[#F7F8FA] p-4 rounded-xl border border-[#E6EAF0]">
                <label className="block text-xs font-semibold text-[#667085] mb-1.5 text-center">
                  Amount (NGN)
                </label>
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-transparent font-bold text-3xl text-center outline-none text-[#212E61] tabular-nums"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                {["50000", "100000", "250000", "500000"].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setAmount(val)}
                    className="py-2.5 rounded-xl border border-[#E6EAF0] text-sm font-semibold text-[#212E61] hover:bg-[#F7F8FA] hover:border-[#CEA663] cursor-pointer tabular-nums"
                  >
                    ₦{Number(val).toLocaleString()}
                  </button>
                ))}
              </div>

              <div className="p-3.5 bg-[#EEF6F6] rounded-xl border border-[#A3C7CF] flex items-center gap-3">
                <ShieldCheck size={18} className="text-[#212E61] shrink-0" />
                <p className="text-xs text-[#212E61]">
                  Payments are processed safely with bank-grade security.
                </p>
              </div>

              <Button
                disabled={loading || !amount}
                onClick={handleTopUp}
                className="w-full h-11 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-sm font-semibold"
              >
                {loading ? "Saving deposit..." : "Confirm Wallet Deposit"}
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-5">
        <div className="bg-[#212E61] text-white p-6 sm:p-8 rounded-2xl relative overflow-hidden">
          <div className="relative z-10 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#A3C7CF]">
                Family Wallet Balance
              </p>
              <span className="text-xs font-semibold text-[#212E61] bg-[#CEA663] px-2.5 py-0.5 rounded-md">
                Active
              </span>
            </div>
            <h3 className="text-4xl font-extrabold tracking-tight tabular-nums">
              ₦{balance.toLocaleString()}
            </h3>
            <div className="flex flex-wrap gap-3">
              <Button
                onClick={() => setShowTopUp(true)}
                className="h-11 px-5 rounded-xl text-sm font-semibold bg-[#CEA663] text-[#212E61] hover:bg-[#C1964F] gap-2"
              >
                <Plus size={16} /> Add Money
              </Button>
              <Button
                onClick={() =>
                  setSelectedReceipt({
                    id: "WALLET-SUMMARY",
                    period: "Current Balance",
                    amount: balance,
                    status: "ACTIVE",
                  })
                }
                variant="outline"
                className="h-11 px-5 rounded-xl text-sm font-semibold text-white border-white/25 hover:bg-white/10 gap-2"
              >
                Statement <ArrowDownLeft size={16} />
              </Button>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-[#E6EAF0] flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="font-bold text-[#212E61] text-lg">
                Hospital Standby Protection
              </h3>
              <span className="text-xs font-semibold bg-[#EEF6F6] text-[#212E61] px-2.5 py-0.5 rounded-md border border-[#A3C7CF]">
                Included
              </span>
            </div>
            <p className="text-sm text-[#667085] leading-relaxed">
              If a client is admitted to a hospital, billing drops to 25% so your caregiver stays reserved for their return home.
            </p>
          </div>
          <div className="p-4 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-[#667085]">Current Plan Mode</p>
              <p className="text-sm font-bold text-[#212E61]">
                {client?.status === "HOSPITALIZED"
                  ? "25% Hospital Standby"
                  : "Standard Home Care"}
              </p>
            </div>
            <span
              className={cn(
                "text-xs font-semibold px-3 py-1 rounded-md border",
                client?.status === "HOSPITALIZED"
                  ? "text-[#92400E] bg-[#FEF3C7] border-[#FDE68A]"
                  : "text-[#065F46] bg-[#D1FAE5] border-[#A7F3D0]"
              )}
            >
              {client?.status === "HOSPITALIZED" ? "Standby" : "Standard"}
            </span>
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden shadow-xs">
        <div className="p-5 sm:p-6 border-b border-[#E6EAF0] bg-[#F7F8FA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-[#212E61] text-lg">Invoices &amp; Payments</h3>
            <p className="text-xs text-[#667085] mt-0.5">
              Clear records of your home care billing
            </p>
          </div>
          <span className="text-xs font-semibold text-[#212E61] bg-white px-3 py-1.5 rounded-lg border border-[#E6EAF0]">
            Advance Billing
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left font-sans">
            <thead className="bg-[#F7F8FA] text-xs font-semibold text-[#667085] uppercase tracking-wider border-b border-[#E6EAF0]">
              <tr>
                <th className="px-6 py-4">Invoice No.</th>
                <th className="px-6 py-4">Care Dates</th>
                <th className="px-6 py-4 text-right">Amount</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6EAF0]">
              {invoices.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-10 text-center text-sm text-[#667085]"
                  >
                    No invoices have been sent yet.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <InvoiceRow
                    key={inv.id}
                    id={inv.invoiceNumber || inv.id}
                    period={inv.period || inv.dueDate || "Current Cycle"}
                    amount={Number(inv.amount || 0).toLocaleString()}
                    status={inv.status || "PENDING"}
                    onView={() => setSelectedReceipt(inv)}
                    onManualPay={
                      inv.status !== "PAID" && inv.status !== "VOIDED"
                        ? () => handleStartManualInvoicePayment(inv)
                        : undefined
                    }
                    onPay={
                      inv.status !== "PAID" && inv.status !== "VOIDED"
                        ? () => handlePayFromWallet(inv)
                        : undefined
                    }
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function InvoiceRow({ id, period, amount, status, onView, onPay, onManualPay }: any) {
  return (
    <tr className="hover:bg-[#F7F8FA] transition-colors">
      <td className="px-6 py-4 text-sm font-bold text-[#212E61]">{id}</td>
      <td className="px-6 py-4 text-xs text-[#667085] font-mono">{period}</td>
      <td className="px-6 py-4 text-sm font-bold text-[#212E61] text-right tabular-nums">
        ₦{amount}
      </td>
      <td className="px-6 py-4">
        <span
          className={cn(
            "px-2.5 py-1 text-xs font-semibold rounded-md border",
            status === "PAID"
              ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
              : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
          )}
        >
          {status === "PAID" ? "Paid" : status === "PENDING" ? "Pending" : status}
        </span>
      </td>
      <td className="px-6 py-4 text-right whitespace-nowrap">
        <div className="inline-flex items-center justify-end gap-2">
          {onManualPay && (
            <Button
              onClick={onManualPay}
              size="sm"
              className="h-9 px-3.5 rounded-lg text-xs font-semibold bg-[#212E61] hover:bg-[#1A2550] text-white gap-1.5"
            >
              <Building2 size={14} />
              <span>Bank Transfer</span>
            </Button>
          )}
          {onPay && (
            <Button
              onClick={onPay}
              variant="outline"
              size="sm"
              className="h-9 px-3.5 rounded-lg text-xs font-semibold"
            >
              Pay via Wallet
            </Button>
          )}
          <Button
            onClick={onView}
            variant="outline"
            size="sm"
            className="h-9 px-3.5 rounded-lg text-xs font-semibold"
          >
            Receipt
          </Button>
        </div>
      </td>
    </tr>
  );
}

function ClientOverview({ client, wallet, basePath }: any) {
  const [isHospitalized, setIsHospitalized] = useState(
    client?.status === "HOSPITALIZED"
  );
  const [caregiver, setCaregiver] = useState<any>(null);
  const [supervisor, setSupervisor] = useState<any>(null);
  const [showGuaranteeModal, setShowGuaranteeModal] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  useEffect(() => {
    setIsHospitalized(client?.status === "HOSPITALIZED");
  }, [client?.status]);

  const caregiverUid = client?.assignedCaregiverId || client?.assignedStaffId;

  useEffect(() => {
    async function fetchCareTeam() {
      if (!caregiverUid) {
        setCaregiver(null);
        return;
      }

      try {
        const cgDoc = await getDoc(doc(db, "users", caregiverUid));
        if (cgDoc.exists()) {
          const cgData = cgDoc.data();
          setCaregiver({ id: cgDoc.id, ...cgData });

          if (cgData.supervisorId) {
            const svDoc = await getDoc(doc(db, "users", cgData.supervisorId));
            if (svDoc.exists()) {
              setSupervisor({ id: svDoc.id, ...svDoc.data() });
            }
          }
        }
      } catch (error) {
        console.warn("Care team load skipped:", error);
      }
    }

    fetchCareTeam();
  }, [caregiverUid]);

  const handleToggleHospitalStay = async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    const next = !isHospitalized;
    setIsHospitalized(next);
    try {
      await updateDoc(doc(db, "users", uid), {
        uid: client.uid || uid,
        fullName: client.fullName || client.full_name || "Client",
        email: client.email,
        role: client.role || "CLIENT",
        status: next ? "HOSPITALIZED" : "ACTIVE",
      });
      await addDoc(collection(db, "notifications"), {
        type: "PULSE_CLAUSE",
        severity: next ? "HIGH" : "LOW",
        title: next ? "Hospital Stay Reported" : "Standard Care Resumed",
        text: `${client.fullName || "Client"} switched to ${
          next ? "25% Hospital Standby mode" : "Standard Care"
        }.`,
        message: `${client.fullName || "Client"} switched to ${
          next ? "25% Hospital Standby mode" : "Standard Care"
        }.`,
        userId: uid,
        targetRole: "RN",
        allowedRoles: ["RN", "COORDINATOR", "HR", "SUPERADMIN"],
        branchId: client.branchId || "owerri",
        read: false,
        createdAt: new Date().toISOString(),
      });
      setStatusFeedback(
        next
          ? "Hospital Standby is active. Billing is set to 25%."
          : "Standard home care plan resumed."
      );
      setTimeout(() => setStatusFeedback(null), 4000);
    } catch (err: any) {
      setStatusFeedback(`Could not update care status: ${err.message}`);
    }
  };

  const handleReportIssue = async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    try {
      await addDoc(collection(db, "notifications"), {
        type: "SERVICE_ISSUE",
        severity: "CRITICAL",
        title: "Service Issue Reported by Client",
        text: `${
          client.fullName || "Client"
        } asked for a call from the supervising nurse within 15 minutes.`,
        message: `${
          client.fullName || "Client"
        } asked for a call from the supervising nurse within 15 minutes.`,
        userId: uid,
        targetRole: "RN",
        allowedRoles: ["RN", "COORDINATOR", "SUPERADMIN"],
        branchId: client.branchId || "owerri",
        read: false,
        resolved: false,
        createdAt: new Date().toISOString(),
      });
      setStatusFeedback(
        "Alert sent. Your supervising nurse will call you within 15 minutes."
      );
      setTimeout(() => setStatusFeedback(null), 5000);
    } catch (err: any) {
      setStatusFeedback(`Could not send issue alert: ${err.message}`);
    }
  };

  const displayName = client.fullName || client.full_name || "Client";
  const balance = wallet?.balance || 0;
  const vitals = client?.clinicalData || {};

  return (
    <div className="space-y-6 font-sans">
      {statusFeedback && (
        <div className="px-4 py-3 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-sm font-semibold flex items-center justify-between gap-2">
          <span>{statusFeedback}</span>
          <CheckCircle2 size={18} className="shrink-0" />
        </div>
      )}

      {showGuaranteeModal && (
        <div className="fixed inset-0 z-[120] bg-[#212E61]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 sm:p-8 max-w-lg w-full space-y-5 shadow-xl border border-[#E6EAF0]">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-[#212E61]">
                VACS Care &amp; Privacy Promise
              </h3>
              <button
                type="button"
                onClick={() => setShowGuaranteeModal(false)}
                className="w-9 h-9 rounded-lg text-[#667085] hover:bg-[#F7F8FA] flex items-center justify-center cursor-pointer"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-sm text-[#263044] leading-relaxed">
              Every VACS caregiver is verified with guarantors and supervised by a Registered Nurse. Family details stay private. Please arrange all shifts and payments directly with VACS.
            </p>
            <Button
              onClick={() => setShowGuaranteeModal(false)}
              className="w-full h-11 rounded-xl text-sm font-semibold"
            >
              Close
            </Button>
          </div>
        </div>
      )}

      {/* Care Header & Top Summary Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 bg-white p-5 sm:p-6 rounded-2xl border border-[#E6EAF0] shadow-xs flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="w-20 h-20 rounded-2xl overflow-hidden bg-[#F7F8FA] shrink-0 border border-[#E6EAF0] flex items-center justify-center text-2xl font-bold text-[#212E61]">
            {client.profileImage ? (
              <img
                src={client.profileImage}
                alt={displayName}
                className="w-full h-full object-cover"
              />
            ) : (
              displayName[0]
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5 mb-2">
              <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight truncate">
                {displayName}
              </h2>
              <span
                className={cn(
                  "px-2.5 py-0.5 text-xs font-semibold rounded-md border",
                  isHospitalized
                    ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                    : "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                )}
              >
                {isHospitalized ? "Hospital Standby" : "Active Care"}
              </span>
            </div>
            <div className="flex flex-wrap gap-4 text-xs font-medium text-[#667085]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-[#212E61]" />
                {client.tier || "VACS Care Plan"}
              </span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Calendar size={14} className="text-[#667085]" />
                Account ID: {(client.uid || client.id || "CLIENT").slice(0, 8)}
              </span>
            </div>
          </div>
          <div className="shrink-0">
            <Button
              onClick={handleToggleHospitalStay}
              variant={isHospitalized ? "primary" : "outline"}
              className="h-10 px-4 rounded-xl text-xs font-semibold w-full sm:w-auto"
            >
              {isHospitalized ? "Resume Home Care" : "Notify Hospital Stay"}
            </Button>
          </div>
        </div>

        <div className="lg:col-span-4 bg-[#212E61] text-white p-5 sm:p-6 rounded-2xl flex flex-col justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#A3C7CF]">VACS Family Wallet</p>
            <p className="text-3xl font-extrabold tracking-tight tabular-nums mt-1">
              ₦{balance.toLocaleString()}
            </p>
          </div>
          <div className="flex items-center justify-between gap-3">
            <Link
              to={`${basePath}/billing`}
              className="inline-flex items-center justify-center h-10 px-4 rounded-xl bg-[#CEA663] text-[#212E61] text-xs font-bold hover:bg-[#C1964F] transition-colors"
            >
              Manage Billing
            </Link>
            <button
              type="button"
              onClick={handleReportIssue}
              className="text-xs font-semibold text-rose-300 hover:text-rose-200 underline cursor-pointer"
            >
              Report an Issue
            </button>
          </div>
        </div>
      </div>

      {/* Assigned Caregiver Card */}
      {caregiver && caregiver.status === "locked_pending_review" && (
        <div className="bg-[#FEE2E2] border border-[#FECACA] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 bg-[#991B1B] rounded-xl flex items-center justify-center text-white shrink-0">
              <Lock size={20} />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#991B1B]">
                Care Schedule Update
              </h3>
              <p className="text-xs text-[#991B1B]/90">
                We are arranging a replacement caregiver for your next visit.
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-[#E6EAF0] shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="text-lg font-bold text-[#212E61]">Your Care Team</h3>
          <button
            type="button"
            onClick={() => setShowGuaranteeModal(true)}
            className="text-xs font-semibold text-[#212E61] hover:text-[#86602B] underline cursor-pointer"
          >
            Read Care Promise
          </button>
        </div>

        {caregiver ? (
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-[#EEF6F6] border border-[#A3C7CF] flex items-center justify-center text-xl font-bold text-[#212E61] shrink-0">
                  {(caregiver.fullName || caregiver.full_name || "C")[0]}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-lg font-bold text-[#212E61]">
                      {caregiver.fullName || caregiver.full_name}
                    </h4>
                    <span
                      className={cn(
                        "px-2.5 py-0.5 text-xs font-semibold rounded-md border",
                        caregiver.verificationStatus === "VERIFIED"
                          ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                          : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                      )}
                    >
                      {caregiver.verificationStatus === "VERIFIED"
                        ? "Verified Caregiver"
                        : "Under Review"}
                    </span>
                  </div>
                  <p className="text-xs text-[#667085] mt-1">
                    {caregiver.bio ||
                      "Verified VACS caregiver guided by our nurse supervision team."}
                  </p>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 shrink-0">
                <CaregiverContactItem
                  icon={<Phone size={15} className="text-[#212E61]" />}
                  label="Care Contact"
                  value={caregiver.phoneNumber || caregiver.phone || "Via VACS Desk"}
                />
                <CaregiverContactItem
                  icon={<Mail size={15} className="text-[#212E61]" />}
                  label="Care Email"
                  value={caregiver.email || "Via VACS Desk"}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="p-6 bg-[#F7F8FA] border border-dashed border-[#E6EAF0] rounded-xl text-center text-sm text-[#667085]">
            Your nurse supervisor is matching the right caregiver for your home.
          </div>
        )}
      </div>

      {/* Daily Wellness & Reminders */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white p-5 sm:p-6 rounded-2xl border border-[#E6EAF0] shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-lg font-bold text-[#212E61]">
                Daily Wellness Checks
              </h3>
              <p className="text-xs text-[#667085]">
                Latest readings recorded by your caregiver
              </p>
            </div>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#F7F8FA] rounded-lg border border-[#E6EAF0]">
              <Clock size={14} className="text-[#212E61]" />
              <span className="text-xs font-semibold text-[#212E61] tabular-nums">
                {vitals.updatedAt ? formatWatTime(vitals.updatedAt, false) : "Updated Daily"}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
            <VitalMetric
              icon={<Thermometer className="text-[#86602B]" size={16} />}
              label="Temperature"
              value={vitals.temp || "36.8"}
              unit="°C"
            />
            <VitalMetric
              icon={<Heart className="text-rose-600" size={16} />}
              label="Heart Rate"
              value={vitals.hr || "72"}
              unit="BPM"
            />
            <VitalMetric
              icon={<Zap className="text-[#212E61]" size={16} />}
              label="Blood Sugar"
              value={vitals.glucose || "110"}
              unit="mg/dL"
            />
            <VitalMetric
              icon={<Activity className="text-emerald-600" size={16} />}
              label="BP Top"
              value={vitals.sys || "120"}
              unit="mmHg"
            />
            <VitalMetric
              icon={<Activity className="text-emerald-600" size={16} />}
              label="BP Bottom"
              value={vitals.dia || "80"}
              unit="mmHg"
            />
            <VitalMetric
              icon={<Activity className="text-[#0D9488]" size={16} />}
              label="Oxygen"
              value={vitals.o2 || "98"}
              unit="%"
            />
          </div>
        </div>

        <div className="lg:col-span-4 bg-[#212E61] p-5 sm:p-6 rounded-2xl text-white flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-[#CEA663] mb-3">
              Daily Care Reminders
            </h3>
            <div className="divide-y divide-white/10">
              <ReminderItem
                time="4:00 PM WAT"
                text="Water & Meal Check"
                status="PENDING"
              />
              <ReminderItem
                time="6:30 PM WAT"
                text="Evening Check-In Note"
                status="UPCOMING"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-white/15 space-y-3">
            <div>
              <p className="text-xs font-semibold text-[#A3C7CF] mb-1">
                Supervising Nurse
              </p>
              <p className="text-xs text-[#E6EAF0] leading-relaxed">
                {supervisor
                  ? `${supervisor.fullName || "Assigned RN"} reviews care notes every day.`
                  : "A VACS Registered Nurse reviews your loved one's care every day."}
              </p>
            </div>
            <Link
              to={`${basePath}/notifications`}
              className="w-full min-h-[40px] rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors border border-white/20"
            >
              <Bell size={14} className="text-[#CEA663]" />
              <span>Guardian Alerts &amp; Channels</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Refer & Earn Program Widget */}
      <ReferAndEarnWidget user={client} referralsPath={`${basePath}/referrals`} />
    </div>
  );
}

function UpgradedClientOverview({
  user,
  isRecipient,
  beneficiaries,
  selectedBeneficiary,
  onSelectBeneficiary,
  shifts,
  logs,
  invoices,
  caregivers,
  supervisor,
  basePath,
}: {
  user: any;
  isRecipient: boolean;
  beneficiaries: any[];
  selectedBeneficiary: any;
  onSelectBeneficiary: (id: string) => void;
  shifts: any[];
  logs: any[];
  invoices: any[];
  caregivers: any[];
  supervisor: any;
  basePath: string;
}) {
  const displayName = user?.fullName || user?.full_name || user?.email?.split("@")[0] || "Welcome";
  const beneficiaryName = selectedBeneficiary?.fullName || displayName;
  const accountRef = selectedBeneficiary?.accountRef || user?.accountRef || (user?.uid ? `VACS-${String(user.uid).slice(-6).toUpperCase()}` : "PENDING");
  const statusLabel = String(selectedBeneficiary?.status || user?.status || "ACTIVE CARE").replace(/_/g, " ");

  const upcomingShifts = shifts.filter((s) => s.status === "SCHEDULED" || s.status === "ONGOING");
  const completedShifts = shifts.filter((s) => s.status === "COMPLETED");
  const nextShift = upcomingShifts[0] || null;
  const verifiedHours = completedShifts.reduce((acc, s) => {
    const mins = Number(s.verifiedDurationMins || s.actualDurationMins || s.scheduledDurationMins || 0);
    return acc + mins / 60;
  }, 0);
  const outstandingBalance = invoices
    .filter((i) => ["PENDING", "GRACE_PERIOD", "OVERDUE_SUSPENDED", "PARTIAL"].includes(String(i.status || "").toUpperCase()))
    .reduce((acc, i) => acc + Number(i.amount || i.totalAmount || 0), 0);
  const approvedLogs = logs.filter(
    (l) => l.clientVisible !== false && (!l.reportStatus || l.reportStatus === "RN_APPROVED")
  );
  const latestLog = approvedLogs[0] || null;
  const primaryCaregiver = caregivers[0] || null;

  return (
    <div className="space-y-6 font-sans pb-20 lg:pb-0">
      {/* Welcome Header & Beneficiary Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
            {isRecipient ? "Personal Care Portal" : "Family Care Manager Portal"}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#212E61] tracking-tight mt-0.5">
            Welcome back, {displayName.split(" ")[0]}
          </h1>
        </div>
        {!isRecipient && beneficiaries.length > 0 && (
          <div className="flex items-center gap-2 bg-white border border-[#E6EAF0] rounded-xl px-3.5 py-2 shadow-xs">
            <Users size={16} className="text-[#CEA663] shrink-0" />
            <select
              aria-label="Select beneficiary"
              value={selectedBeneficiary?.id || ""}
              onChange={(e) => onSelectBeneficiary(e.target.value)}
              className="text-sm font-bold text-[#212E61] bg-transparent focus:outline-none pr-2"
            >
              {beneficiaries.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.fullName}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Beneficiary Banner & Home Pin Status */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-[#212E61] text-[#CEA663] flex items-center justify-center font-bold text-lg shrink-0">
            {beneficiaryName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h2 className="text-lg font-bold text-[#212E61] truncate">{beneficiaryName}</h2>
              <span className="text-xs font-semibold text-[#065F46]">
                · {statusLabel}
              </span>
            </div>
            <p className="text-xs text-[#667085] tabular-nums">
              Ref: <span className="font-semibold text-[#212E61]">{accountRef}</span>
              {selectedBeneficiary?.branchId ? ` · ${String(selectedBeneficiary.branchId).toUpperCase()} Branch` : ""}
              {selectedBeneficiary?.geoFence?.lat
                ? ` · Home Pin ${selectedBeneficiary.geoFence.lat.toFixed(4)}, ${selectedBeneficiary.geoFence.lng.toFixed(4)}`
                : user?.geoFence?.lat
                ? ` · Home Pin ${user.geoFence.lat.toFixed(4)}, ${user.geoFence.lng.toFixed(4)}`
                : " · Home pin not set yet"}
            </p>
            <p className="text-xs text-[#475569] pt-1">
              {isRecipient
                ? "You are signed in as the Care Recipient — view your visits, care team, updates, and confirm your home map pin."
                : "You are signed in as the Family Care Manager — add loved ones, drop their home map pin, pay bills, and invite relatives."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to={isRecipient ? `${basePath}/settings` : `${basePath}/beneficiaries`}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#E6EAF0] hover:border-[#212E61] text-[#212E61] text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <MapPin size={14} className="text-[#86602B]" />
            <span>
              {selectedBeneficiary?.geoFence?.lat || user?.geoFence?.lat
                ? "View / Move Home Pin"
                : "Set Home Pin"}
            </span>
          </Link>
          <Link
            to={`${basePath}/logs`}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#F7F0E4] hover:bg-[#EFE3CC] text-[#86602B] text-xs font-bold transition-colors whitespace-nowrap"
          >
            <span>View Care Timeline</span>
            <ArrowRight size={14} />
          </Link>
        </div>
      </div>

      {/* 4 Live KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          to={`${basePath}/schedule`}
          className="group bg-white border border-[#E6EAF0] hover:border-[#212E61] rounded-2xl p-4 sm:p-5 space-y-1.5 transition-colors focus:outline-none focus:ring-2 focus:ring-[#212E61]/30"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#667085]">
            <span>Upcoming Visits</span>
            <span className="inline-flex items-center gap-1">
              <Calendar size={16} className="text-[#212E61]" />
              <ArrowUpRight size={13} className="text-[#94A3B8] group-hover:text-[#212E61] transition-colors" />
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-[#212E61] tabular-nums">{upcomingShifts.length}</p>
        </Link>
        <Link
          to={`${basePath}/schedule`}
          className="group bg-white border border-[#E6EAF0] hover:border-[#212E61] rounded-2xl p-4 sm:p-5 space-y-1.5 transition-colors focus:outline-none focus:ring-2 focus:ring-[#212E61]/30"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#667085]">
            <span>Completed Visits</span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 size={16} className="text-[#065F46]" />
              <ArrowUpRight size={13} className="text-[#94A3B8] group-hover:text-[#212E61] transition-colors" />
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-[#212E61] tabular-nums">{completedShifts.length}</p>
        </Link>
        <Link
          to={`${basePath}/logs`}
          className="group bg-white border border-[#E6EAF0] hover:border-[#212E61] rounded-2xl p-4 sm:p-5 space-y-1.5 transition-colors focus:outline-none focus:ring-2 focus:ring-[#212E61]/30"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#667085]">
            <span>Verified Hours</span>
            <span className="inline-flex items-center gap-1">
              <Clock size={16} className="text-[#CEA663]" />
              <ArrowUpRight size={13} className="text-[#94A3B8] group-hover:text-[#212E61] transition-colors" />
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-[#212E61] tabular-nums">
            {verifiedHours > 0 ? verifiedHours.toFixed(1) : "0"}
            <span className="text-sm font-semibold text-[#667085] ml-1">hrs</span>
          </p>
        </Link>
        {isRecipient ? (
          <Link
            to={`${basePath}/logs`}
            className="group bg-white border border-[#E6EAF0] hover:border-[#212E61] rounded-2xl p-4 sm:p-5 space-y-1.5 transition-colors focus:outline-none focus:ring-2 focus:ring-[#212E61]/30"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-[#667085]">
              <span>Approved Reports</span>
              <span className="inline-flex items-center gap-1">
                <FileText size={16} className="text-[#A3C7CF]" />
                <ArrowUpRight size={13} className="text-[#94A3B8] group-hover:text-[#212E61] transition-colors" />
              </span>
            </div>
            <p className="text-2xl sm:text-3xl font-bold text-[#212E61] tabular-nums">{approvedLogs.length}</p>
          </Link>
        ) : (
          <Link
            to={`${basePath}/billing`}
            className="group bg-white border border-[#E6EAF0] hover:border-[#212E61] rounded-2xl p-4 sm:p-5 space-y-1.5 transition-colors focus:outline-none focus:ring-2 focus:ring-[#212E61]/30"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-[#667085]">
              <span>Outstanding Balance</span>
              <span className="inline-flex items-center gap-1">
                <Wallet size={16} className="text-[#86602B]" />
                <ArrowUpRight size={13} className="text-[#94A3B8] group-hover:text-[#212E61] transition-colors" />
              </span>
            </div>
            <p className="text-xl sm:text-2xl font-bold text-[#212E61] tabular-nums">
              ₦{outstandingBalance.toLocaleString("en-NG")}
            </p>
          </Link>
        )}
      </div>

      {/* Next Scheduled Visit + Recent Approved Update */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-[#212E61] text-white rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#CEA663]">
              Next Scheduled Visit
            </span>
            <Calendar size={16} className="text-[#A3C7CF]" />
          </div>
          {nextShift ? (
            <div className="space-y-3">
              <p className="text-xl font-bold">
                {formatWatScheduleRange(nextShift.startTime, nextShift.endTime) || nextShift.shiftDate || "Scheduled Visit"}
              </p>
              <div className="flex items-center gap-3 pt-2 border-t border-white/15">
                <div className="w-10 h-10 rounded-xl bg-white/10 text-[#CEA663] flex items-center justify-center font-bold">
                  {(nextShift.caregiverName || primaryCaregiver?.fullName || "C").charAt(0)}
                </div>
                <div>
                  <p className="text-sm font-bold">
                    {nextShift.caregiverName || primaryCaregiver?.fullName || "Assigned Caregiver"}
                  </p>
                  <p className="text-xs text-[#A3C7CF]">
                    {nextShift.status === "ONGOING" ? "Currently on duty" : "Confirmed home visit"}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5 py-2">
              <p className="text-base font-bold">No upcoming visits scheduled yet</p>
              <p className="text-xs text-[#A3C7CF]">
                Your care coordinator will confirm your next visit date here.
              </p>
            </div>
          )}
          <Link
            to={`${basePath}/schedule`}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#CEA663] hover:underline"
          >
            <span>Open Care Schedule</span>
            <ArrowRight size={13} />
          </Link>
        </div>

        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
              Recent Care Update
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#D1FAE5] text-[#065F46] text-[10px] font-bold">
              RN Approved
            </span>
          </div>
          {latestLog ? (
            <div className="space-y-2.5">
              <p className="text-xs text-[#667085] font-medium">
                {latestLog.watTimestamp || latestLog.timestamp || "Recent visit"} • {latestLog.caregiverName || "VACS Caregiver"}
              </p>
              <p className="text-sm text-[#263044] leading-relaxed line-clamp-3">
                {latestLog.familySummary || latestLog.notes || "Daily home care routine completed."}
              </p>
              <Link
                to={`${basePath}/logs`}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#212E61] hover:underline pt-1"
              >
                <span>Read Full Report</span>
                <ArrowRight size={13} />
              </Link>
            </div>
          ) : (
            <div className="space-y-1.5 py-2">
              <p className="text-base font-bold text-[#212E61]">Waiting for first approved report</p>
              <p className="text-xs text-[#667085]">
                Only nurse-approved visit summaries are shared with families.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Timeline Preview + Support Card */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#212E61]">Family Care Timeline Preview</h3>
            <Link to={`${basePath}/logs`} className="text-xs font-bold text-[#86602B] hover:underline">
              See All
            </Link>
          </div>
          {approvedLogs.slice(0, 3).length === 0 ? (
            <p className="text-sm text-[#667085] py-4">
              Your timeline will fill with approved visit updates after each shift review.
            </p>
          ) : (
            <div className="space-y-3">
              {approvedLogs.slice(0, 3).map((l) => (
                <div key={l.id} className="flex items-start gap-3 p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                  <CheckCircle2 size={16} className="text-[#065F46] shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#212E61]">
                      {l.watTimestamp || l.timestamp || "Visit"} — {l.caregiverName || "Caregiver"}
                    </p>
                    <p className="text-xs text-[#475569] mt-0.5 line-clamp-1">
                      {l.familySummary || l.notes || "Home care routine completed."}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[#212E61] text-white rounded-2xl p-6 flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#CEA663]">Contact VACS Support</p>
            <h3 className="text-lg font-bold">Need help with care or visits?</h3>
            <p className="text-xs text-[#A3C7CF] leading-relaxed">
              {supervisor
                ? `${supervisor.fullName || "Our supervising nurse"} and your coordinator are here to help.`
                : "Our care coordination desk is ready to answer questions or adjust visit schedules."}
            </p>
          </div>
          <div className="space-y-2">
            <Link
              to={`${basePath}/support`}
              className="w-full h-10 rounded-xl bg-[#CEA663] hover:bg-[#B8904C] text-[#212E61] text-xs font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <MessageSquare size={14} />
              <span>Message Support</span>
            </Link>
            <Link
              to={`${basePath}/notifications`}
              className="w-full h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <Bell size={14} />
              <span>Alert Preferences</span>
            </Link>
          </div>
        </div>
      </div>

      <ReferAndEarnWidget user={user} referralsPath={`${basePath}/referrals`} />
    </div>
  );
}

export default function ClientDashboard({ user: initialUser, onLogout }: any) {
  const [user, setUser] = useState(initialUser);
  const [wallet, setWallet] = useState<any>(null);
  const [beneficiaries, setBeneficiaries] = useState<any[]>([]);
  const [selectedBeneficiaryId, setSelectedBeneficiaryId] = useState<string>("");
  const [relationships, setRelationships] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [supervisor, setSupervisor] = useState<any>(null);
  const location = useLocation();
  const basePath = location.pathname.startsWith("/portal/client")
    ? "/portal/client"
    : "/client";

  const canonicalRole = resolveCanonicalRole(user);
  const isRecipient = canonicalRole === "CARE_RECIPIENT";

  useEffect(() => {
    const uid = auth.currentUser?.uid || initialUser?.uid;
    if (!uid) return;

    const unsubUser = onSnapshot(doc(db, "users", uid), (snapshot) => {
      if (snapshot.exists()) {
        setUser({ ...auth.currentUser, ...snapshot.data() });
      }
    });

    const unsubWallet = onSnapshot(
      doc(db, "users", uid, "wallet", "main"),
      (snapshot) => {
        setWallet(snapshot.exists() ? snapshot.data() : { balance: 0, currency: "NGN" });
      },
      () => setWallet({ balance: 0, currency: "NGN" })
    );

    const unsubBen = onSnapshot(
      query(
        collection(db, "beneficiaries"),
        where(isRecipient ? "careRecipientUid" : "familyManagerUid", "==", uid)
      ),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setBeneficiaries(list);
        if (list.length > 0 && !selectedBeneficiaryId) {
          setSelectedBeneficiaryId(list[0].id);
        }
      },
      () => {}
    );

    const unsubRel = onSnapshot(
      query(collection(db, "client_relationships"), where("familyManagerUid", "==", uid)),
      (snap) => setRelationships(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );

    const unsubShifts = onSnapshot(
      query(collection(db, "shifts"), where("clientId", "==", uid)),
      (snap) => setShifts(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );

    const unsubLogs = onSnapshot(
      query(collection(db, "care_logs"), where("clientId", "==", uid)),
      (snap) =>
        setLogs(
          snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a: any, b: any) => String(b.timestamp || "").localeCompare(String(a.timestamp || "")))
        ),
      () => {}
    );

    const unsubInvoices = onSnapshot(
      query(collection(db, "invoices"), where("clientId", "==", uid)),
      (snap) => setInvoices(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );

    const unsubDocs = onSnapshot(
      query(collection(db, "client_documents"), where("ownerUid", "==", uid)),
      (snap) => setDocuments(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );

    const unsubTickets = onSnapshot(
      query(collection(db, "support_tickets"), where("ownerUid", "==", uid)),
      (snap) =>
        setTickets(
          snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a: any, b: any) => String(b.createdAtIso || "").localeCompare(String(a.createdAtIso || "")))
        ),
      () => {}
    );

    const unsubCg = onSnapshot(
      query(collection(db, "users"), where("role", "==", "CAREGIVER")),
      (snap) => {
        const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setCaregivers(
          all.filter((c: any) => c.assignedClientId === uid || c.id === user?.assignedCaregiverId)
        );
      },
      () => {}
    );

    const unsubRn = onSnapshot(
      query(collection(db, "users"), where("role", "==", "RN")),
      (snap) => {
        const first = snap.docs[0];
        setSupervisor(first ? { id: first.id, ...first.data() } : null);
      },
      () => {}
    );

    return () => {
      unsubUser();
      unsubWallet();
      unsubBen();
      unsubRel();
      unsubShifts();
      unsubLogs();
      unsubInvoices();
      unsubDocs();
      unsubTickets();
      unsubCg();
      unsubRn();
    };
  }, [initialUser?.uid, isRecipient]);

  const selectedBeneficiary =
    beneficiaries.find((b) => b.id === selectedBeneficiaryId) ||
    beneficiaries[0] ||
    null;

  const menuItems = isRecipient
    ? [
        { path: basePath, label: "My Dashboard", icon: Heart },
        { path: `${basePath}/schedule`, label: "My Care Schedule", icon: Calendar },
        { path: `${basePath}/care-team`, label: "My Care Team", icon: UserCheck },
        { path: `${basePath}/logs`, label: "My Service Updates", icon: History },
        { path: `${basePath}/care-plan`, label: "My Care Plan", icon: ClipboardList },
        { path: `${basePath}/messages`, label: "Messages", icon: MessageSquare },
        { path: `${basePath}/support`, label: "Help & Support", icon: Phone },
        { path: `${basePath}/settings`, label: "My Profile", icon: Settings },
        { path: `${basePath}/notifications`, label: "Alerts", icon: Bell },
        { path: `${basePath}/referrals`, label: "Refer & Earn", icon: Gift },
        { path: `${basePath}/downloads`, label: "Mobile App", icon: Download },
        { path: `${basePath}/security`, label: "Security Desk", icon: ShieldCheck },
      ]
    : [
        { path: basePath, label: "Overview", icon: Heart },
        { path: `${basePath}/beneficiaries`, label: "My Beneficiaries", icon: Users },
        { path: `${basePath}/schedule`, label: "Care Schedule", icon: Calendar },
        { path: `${basePath}/care-team`, label: "Care Team", icon: UserCheck },
        { path: `${basePath}/logs`, label: "Service Reports", icon: History },
        { path: `${basePath}/care-plan`, label: "Care Plan", icon: ClipboardList },
        { path: `${basePath}/billing`, label: "Billing & Payments", icon: Wallet },
        { path: `${basePath}/messages`, label: "Messages", icon: MessageSquare },
        { path: `${basePath}/documents`, label: "Documents", icon: FolderOpen },
        { path: `${basePath}/family-access`, label: "Family Access", icon: ShieldCheck },
        { path: `${basePath}/support`, label: "Support", icon: Phone },
        { path: `${basePath}/settings`, label: "Settings", icon: Settings },
        { path: `${basePath}/notifications`, label: "Alerts", icon: Bell },
        { path: `${basePath}/referrals`, label: "Refer & Earn", icon: Gift },
        { path: `${basePath}/downloads`, label: "Mobile App", icon: Download },
        { path: `${basePath}/security`, label: "Security Desk", icon: ShieldCheck },
      ];

  const isNavActive = (path: string) =>
    path === basePath
      ? location.pathname === basePath || location.pathname === `${basePath}/`
      : location.pathname.startsWith(path);

  return (
    <DashboardLayout user={user} onLogout={onLogout} menuItems={menuItems} hasCustomBottomNav>
      <Routes>
        <Route
          index
          element={
            <UpgradedClientOverview
              user={user}
              isRecipient={isRecipient}
              beneficiaries={beneficiaries}
              selectedBeneficiary={selectedBeneficiary}
              onSelectBeneficiary={setSelectedBeneficiaryId}
              shifts={shifts}
              logs={logs}
              invoices={invoices}
              caregivers={caregivers}
              supervisor={supervisor}
              basePath={basePath}
            />
          }
        />
        <Route
          path="beneficiaries"
          element={
            <FamilyBeneficiariesModule
              user={user}
              beneficiaries={beneficiaries}
              selectedBeneficiaryId={selectedBeneficiary?.id || ""}
              onSelectBeneficiary={setSelectedBeneficiaryId}
            />
          }
        />
        <Route
          path="care-team"
          element={<ClientCareTeamView caregivers={caregivers} supervisor={supervisor} />}
        />
        <Route
          path="care-plan"
          element={<ClientCarePlanView beneficiary={selectedBeneficiary || user} isRecipient={isRecipient} />}
        />
        <Route
          path="logs"
          element={
            <FamilyCareTimelineView
              logs={logs}
              beneficiaryName={selectedBeneficiary?.fullName || user?.fullName || ""}
              user={user}
            />
          }
        />
        <Route
          path="documents"
          element={<ClientDocumentsView documents={documents} />}
        />
        <Route
          path="family-access"
          element={
            <FamilyAccessModule
              user={user}
              relationships={relationships}
              beneficiaries={beneficiaries}
            />
          }
        />
        <Route
          path="messages"
          element={<ClientSupport client={user} />}
        />
        <Route
          path="support"
          element={
            <ClientSupportTicketsView
              user={user}
              tickets={tickets}
              beneficiaryId={selectedBeneficiary?.id || user?.uid || ""}
            />
          }
        />
        <Route
          path="settings"
          element={
            <ClientAccountSettingsView
              user={user}
              isRecipient={isRecipient}
              linkedBeneficiary={selectedBeneficiary}
            />
          }
        />
        <Route path="notifications" element={<ClientNotificationsView client={user} basePath={basePath} />} />
        <Route path="downloads" element={<AppDownloadCenter role="client" />} />
        <Route
          path="billing"
          element={
            isRecipient ? (
              <div className="p-8 bg-white rounded-2xl border border-[#E6EAF0] text-center space-y-2">
                <Lock size={28} className="text-[#86602B] mx-auto" />
                <h3 className="text-base font-bold text-[#212E61]">Billing is managed by your Family Care Manager</h3>
                <p className="text-sm text-[#667085]">
                  Ask your family care manager or VACS support if you need invoice details.
                </p>
              </div>
            ) : (
              <ClientBilling wallet={wallet} client={user} />
            )
          }
        />
        <Route path="referrals" element={<ReferralsDashboardPanel user={user} />} />
        <Route path="schedule" element={<ClientSchedule />} />
        <Route
          path="security"
          element={
            <div className="p-2 sm:p-4 max-w-5xl mx-auto">
              <SecurityDeskModule user={user} roleMode="CLIENT" />
            </div>
          }
        />
        <Route
          path="*"
          element={
            <div className="p-12 text-center text-sm font-medium text-[#667085]">
              Select a section from the menu to continue.
            </div>
          }
        />
      </Routes>

      {/* Mobile & Tablet Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E6EAF0] grid grid-cols-5 px-1 pt-1 pb-[max(0.375rem,env(safe-area-inset-bottom))] shadow-lg">
        {[
          { to: basePath, label: "Home", icon: Home },
          { to: `${basePath}/schedule`, label: "Schedule", icon: Calendar },
          { to: `${basePath}/logs`, label: "Reports", icon: FileText },
          { to: `${basePath}/support`, label: "Support", icon: Phone },
          { to: `${basePath}/settings`, label: "More", icon: Settings },
        ].map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-semibold transition-colors min-w-0",
                active ? "text-[#212E61] font-bold" : "text-[#667085]"
              )}
            >
              <Icon size={18} className={active ? "text-[#CEA663]" : ""} />
              <span className="truncate max-w-full">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </DashboardLayout>
  );
}
