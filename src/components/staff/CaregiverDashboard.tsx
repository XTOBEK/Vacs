import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Play,
  ShieldCheck,
  Square,
  User,
  Home,
  X,
} from "lucide-react";
import ShiftChecklist from "./ShiftChecklist";
import ShiftHistory from "./ShiftHistory";
import {
  CareRoutineTask,
  ClientProfile,
  ConcernFlag,
  ShiftLogEntry,
  StaffAccount,
  StaffShift,
  WellnessRating,
} from "./types";

interface CaregiverDashboardProps {
  account: StaffAccount;
  clients: ClientProfile[];
  shifts: StaffShift[];
  shiftLogs: ShiftLogEntry[];
  onToggleTask: (clientId: string, taskId: string) => void;
  onClockToggle: (shiftId: string, action: "CLOCK_IN" | "CLOCK_OUT") => void;
  onSubmitShiftLog: (entry: Omit<ShiftLogEntry, "id" | "submittedAt" | "status">) => void;
  onFlagConcern: (flag: Omit<ConcernFlag, "id" | "createdAt" | "status">) => void;
}

type CaregiverTab = "today" | "schedule" | "profile";

function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = String(Math.floor(totalSec / 3600)).padStart(2, "0");
  const mins = String(Math.floor((totalSec % 3600) / 60)).padStart(2, "0");
  const secs = String(totalSec % 60).padStart(2, "0");
  return `${hrs}:${mins}:${secs}`;
}

export default function CaregiverDashboard({
  account,
  clients,
  shifts,
  shiftLogs,
  onToggleTask,
  onClockToggle,
  onSubmitShiftLog,
  onFlagConcern,
}: CaregiverDashboardProps) {
  const [activeTab, setActiveTab] = useState<CaregiverTab>("today");
  const [elapsedMs, setElapsedMs] = useState(0);
  const [confirmClockOut, setConfirmClockOut] = useState(false);

  // End-of-Shift Care Log State
  const [mood, setMood] = useState<WellnessRating>("Good");
  const [appetite, setAppetite] = useState<WellnessRating>("Good");
  const [observations, setObservations] = useState("");
  const [logSavedBanner, setLogSavedBanner] = useState("");

  // Escalation Modal State
  const [isConcernOpen, setIsConcernOpen] = useState(false);
  const [concernCategory, setConcernCategory] = useState<ConcernFlag["category"]>("Energy & Mood");
  const [concernUrgency, setConcernUrgency] = useState<ConcernFlag["urgency"]>("Routine Check");
  const [concernMessage, setConcernMessage] = useState("");
  const [concernBanner, setConcernBanner] = useState("");

  const activeShift =
    shifts.find((s) => s.status === "ACTIVE") ||
    shifts.find((s) => s.status === "UPCOMING") ||
    shifts[0];

  const activeClient =
    clients.find((c) => c.id === activeShift?.clientId) || clients[0];

  const isClockedIn = activeShift?.status === "ACTIVE" && Boolean(activeShift.clockInAt);

  useEffect(() => {
    if (!isClockedIn || !activeShift?.clockInAt) {
      setElapsedMs(0);
      return;
    }
    const startMs = new Date(activeShift.clockInAt).getTime();
    const tick = () => setElapsedMs(Date.now() - startMs);
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [isClockedIn, activeShift?.clockInAt]);

  const handleClockButtonClick = () => {
    if (!activeShift) return;
    if (isClockedIn) {
      setConfirmClockOut(true);
    } else {
      onClockToggle(activeShift.id, "CLOCK_IN");
    }
  };

  const handleConfirmClockOut = () => {
    if (!activeShift) return;
    onClockToggle(activeShift.id, "CLOCK_OUT");
    setConfirmClockOut(false);
  };

  const handleShiftSummarySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift || !activeClient) return;

    const tasks = activeClient.routineTasks;
    const completedCount = tasks.filter((t) => t.completed).length;

    onSubmitShiftLog({
      shiftId: activeShift.id,
      clientId: activeClient.id,
      clientName: activeClient.name,
      area: activeClient.area,
      caregiverId: account.id,
      caregiverName: account.fullName,
      mood,
      appetite,
      observations:
        observations.trim() ||
        "Client had a calm, comfortable day with routines supported as scheduled.",
      tasksCompletedCount: completedCount,
      tasksTotalCount: tasks.length,
    });

    setObservations("");
    setLogSavedBanner("Shift Summary sent to RN Supervisor and saved to your history.");
    setTimeout(() => setLogSavedBanner(""), 4500);
  };

  const handleConcernSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClient || !concernMessage.trim()) return;

    onFlagConcern({
      clientId: activeClient.id,
      clientName: activeClient.name,
      area: activeClient.area,
      caregiverName: account.fullName,
      category: concernCategory,
      urgency: concernUrgency,
      message: concernMessage.trim(),
    });

    setConcernMessage("");
    setIsConcernOpen(false);
    setConcernBanner("Concern sent directly to the RN Supervisor queue.");
    setTimeout(() => setConcernBanner(""), 4500);
  };

  const nextUpcoming = shifts.find((s) => s.status === "UPCOMING");
  const tasks: CareRoutineTask[] = activeClient?.routineTasks || [];

  return (
    <div className="pb-24 md:pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Desktop Section Switcher */}
        <div className="hidden md:flex items-center justify-between gap-4">
          <div className="inline-flex items-center gap-1 p-1 bg-white rounded-xl border border-slate-200/80 shadow-sm">
            {[
              { id: "today" as const, label: "Today's Shift", icon: Home },
              { id: "schedule" as const, label: "My Schedule & Hours", icon: Calendar },
              { id: "profile" as const, label: "My Profile & Compliance", icon: User },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[42px] px-4 py-2 rounded-lg text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === tab.id
                    ? "bg-[#212E61] text-white"
                    : "text-slate-600 hover:text-slate-900 hover:bg-[#F7F8FA]"
                }`}
              >
                <tab.icon size={16} />
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setIsConcernOpen(true)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <AlertTriangle size={16} />
            <span>Flag Concern to RN Supervisor</span>
          </button>
        </div>

        {/* 1. Top Greeting & Shift Status Banner */}
        <section className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-sm p-5 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                <ShieldCheck size={15} /> Verified Caregiver
              </span>
              <span aria-hidden="true">·</span>
              <span>{account.branchArea}</span>
            </div>
            <h1 className="mt-1.5 text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
              Good day, {account.fullName}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {isClockedIn
                ? `Active shift in progress with ${activeShift.clientName} (${activeShift.area}).`
                : nextUpcoming
                ? `Next scheduled shift: ${nextUpcoming.dateLabel} · ${nextUpcoming.scheduledTime} with ${nextUpcoming.clientName}.`
                : "All scheduled visits are up to date."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap ${
                isClockedIn
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : "bg-sky-50 text-sky-800 border-sky-200"
              }`}
            >
              {isClockedIn ? "Active Shift" : activeShift?.status === "COMPLETED" ? "Completed" : "Upcoming"}
            </span>
            <button
              type="button"
              onClick={() => setIsConcernOpen(true)}
              className="md:hidden min-h-[44px] px-4 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <AlertTriangle size={15} />
              <span>Flag Concern</span>
            </button>
          </div>
        </section>

        {concernBanner && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm font-medium flex items-center justify-between gap-3">
            <span>{concernBanner}</span>
            <CheckCircle2 size={18} className="shrink-0" />
          </div>
        )}

        {logSavedBanner && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-medium flex items-center justify-between gap-3">
            <span>{logSavedBanner}</span>
            <CheckCircle2 size={18} className="shrink-0" />
          </div>
        )}

        {activeTab === "today" && activeShift && activeClient && (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* Left / Primary Column */}
            <div className="lg:col-span-7 space-y-6">
              {/* 2. Active Shift Card (Primary Focus) */}
              <section className="bg-[#212E61] text-white rounded-2xl sm:rounded-3xl p-6 sm:p-8 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-[#CEA663]">
                      {isClockedIn ? "Active Shift" : "Assigned Client Shift"} · {activeShift.dateLabel}
                    </p>
                    <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold text-white tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
                      {activeShift.clientName}
                    </h2>
                  </div>

                  <div className="bg-white/10 border border-white/15 rounded-2xl px-4 py-2.5 text-right">
                    <p className="text-[11px] text-[#A3C7CF]">Shift Timer</p>
                    <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-white mt-0.5">
                      {isClockedIn ? formatElapsed(elapsedMs) : "00:00:00"}
                    </p>
                  </div>
                </div>

                <div className="mt-5 grid sm:grid-cols-2 gap-3 text-sm text-[#EEF6F6]">
                  <div className="flex items-start gap-2.5 bg-white/5 rounded-xl p-3.5">
                    <MapPin size={17} className="text-[#CEA663] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs text-[#A3C7CF]">Area &amp; Address</p>
                      <p className="font-medium text-white mt-0.5">{activeShift.address}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 bg-white/5 rounded-xl p-3.5">
                    <Clock size={17} className="text-[#CEA663] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs text-[#A3C7CF]">Scheduled Window &amp; Support</p>
                      <p className="font-medium text-white mt-0.5">{activeShift.scheduledTime}</p>
                      <p className="text-xs text-[#A3C7CF] mt-0.5">{activeShift.careLevel}</p>
                    </div>
                  </div>
                </div>

                <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-5 border-t border-white/15">
                  <p className="text-xs text-[#EEF6F6]">
                    Family Contact: <span className="font-medium text-white">{activeClient.emergencyFamilyContact}</span>
                  </p>

                  <button
                    type="button"
                    onClick={handleClockButtonClick}
                    className={`min-h-[48px] px-6 py-3 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isClockedIn
                        ? "bg-white text-[#212E61] hover:bg-[#EEF6F6]"
                        : "bg-[#CEA663] text-[#212E61] hover:bg-[#B88F4D]"
                    }`}
                  >
                    {isClockedIn ? (
                      <>
                        <Square size={16} fill="currentColor" />
                        <span>Clock Out</span>
                      </>
                    ) : (
                      <>
                        <Play size={16} fill="currentColor" />
                        <span>Clock In to Start Shift</span>
                      </>
                    )}
                  </button>
                </div>
              </section>

              {/* 3. Interactive Daily Care Routine Checklist */}
              <ShiftChecklist
                clientName={activeClient.name}
                tasks={tasks}
                onToggleTask={(taskId) => onToggleTask(activeClient.id, taskId)}
              />
            </div>

            {/* Right / End-of-Shift Care Log & Escalation Column */}
            <div className="lg:col-span-5 space-y-6">
              <section className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-sm p-6 sm:p-7">
                <h2 className="text-lg sm:text-xl font-bold text-slate-900" style={{ fontFamily: "var(--font-display)" }}>
                  End-of-Shift Care Log
                </h2>
                <p className="text-sm text-slate-500 mt-1 mb-5">
                  Record a brief Wellness Check and daily observations for the RN Supervisor and family record.
                </p>

                <form onSubmit={handleShiftSummarySubmit} className="space-y-5">
                  {/* Mood Selector */}
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Client Mood Today
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(["Good", "Fair", "Low"] as WellnessRating[]).map((rating) => (
                        <button
                          key={rating}
                          type="button"
                          onClick={() => setMood(rating)}
                          className={`min-h-[44px] py-2 px-3 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                            mood === rating
                              ? "bg-[#212E61] text-white border-[#212E61]"
                              : "bg-[#F7F8FA] text-slate-700 border-slate-200 hover:bg-slate-200/60"
                          }`}
                        >
                          {rating}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Appetite Selector */}
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Appetite & Hydration
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(["Good", "Fair", "Low"] as WellnessRating[]).map((rating) => (
                        <button
                          key={rating}
                          type="button"
                          onClick={() => setAppetite(rating)}
                          className={`min-h-[44px] py-2 px-3 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                            appetite === rating
                              ? "bg-[#212E61] text-white border-[#212E61]"
                              : "bg-[#F7F8FA] text-slate-700 border-slate-200 hover:bg-slate-200/60"
                          }`}
                        >
                          {rating}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Observations */}
                  <div>
                    <label htmlFor="care-observations" className="block text-sm font-medium text-slate-700 mb-1.5">
                      Daily Observations & Shift Summary
                    </label>
                    <textarea
                      id="care-observations"
                      rows={4}
                      value={observations}
                      onChange={(e) => setObservations(e.target.value)}
                      placeholder="Share meal notes, comfort level, walks, or reminders completed..."
                      className="w-full p-3.5 rounded-xl bg-[#F7F8FA] border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#212E61] focus:bg-white resize-none"
                      required
                    />
                  </div>

                  <div className="space-y-3 pt-1">
                    <button
                      type="submit"
                      className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-sm font-semibold transition-colors cursor-pointer"
                    >
                      Submit Shift Summary
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsConcernOpen(true)}
                      className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <AlertTriangle size={16} />
                      <span>Flag Concern to RN Supervisor</span>
                    </button>
                  </div>
                </form>
              </section>
            </div>
          </div>
        )}

        {activeTab === "schedule" && (
          <ShiftHistory
            account={account}
            shifts={shifts}
            shiftLogs={shiftLogs}
            mode="schedule"
          />
        )}

        {activeTab === "profile" && (
          <ShiftHistory
            account={account}
            shifts={shifts}
            shiftLogs={shiftLogs}
            mode="profile"
          />
        )}
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Caregiver Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-3 items-center z-40 px-2"
      >
        {[
          { id: "today" as const, label: "Today", icon: Home },
          { id: "schedule" as const, label: "Schedule", icon: Calendar },
          { id: "profile" as const, label: "Profile", icon: User },
        ].map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                isActive ? "text-[#212E61]" : "text-slate-500"
              }`}
            >
              <tab.icon size={20} strokeWidth={isActive ? 2.5 : 2} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Clock-Out Confirmation Modal */}
      {confirmClockOut && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 sm:p-7 shadow-xl border border-slate-200 space-y-5">
            <div>
              <h3 className="text-lg font-bold text-slate-900" style={{ fontFamily: "var(--font-display)" }}>
                Confirm Clock Out
              </h3>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                You have logged <span className="font-mono tabular-nums font-semibold text-slate-900">{formatElapsed(elapsedMs)}</span> with {activeShift?.clientName}. Ready to end this shift?
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => setConfirmClockOut(false)}
                className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Keep Shift Active
              </button>
              <button
                type="button"
                onClick={handleConfirmClockOut}
                className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-[#212E61] text-white text-sm font-semibold hover:bg-[#1A2550] cursor-pointer"
              >
                Confirm Clock Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Flag Concern to RN Supervisor Modal */}
      {isConcernOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 sm:p-7 shadow-xl border border-slate-200 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900" style={{ fontFamily: "var(--font-display)" }}>
                  Flag Concern to RN Supervisor
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  Send an immediate wellness, home safety, or care supply update for {activeClient?.name}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsConcernOpen(false)}
                aria-label="Close modal"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConcernSubmit} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Concern Area</label>
                  <select
                    value={concernCategory}
                    onChange={(e) => setConcernCategory(e.target.value as ConcernFlag["category"])}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#F7F8FA] border border-slate-200 text-sm font-medium text-slate-900"
                  >
                    <option value="Energy & Mood">Energy & Mood</option>
                    <option value="Appetite & Hydration">Appetite & Hydration</option>
                    <option value="Home Safety">Home Safety</option>
                    <option value="Supply Need">Supply Need</option>
                    <option value="Schedule Change">Schedule Change</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Follow-Up Priority</label>
                  <select
                    value={concernUrgency}
                    onChange={(e) => setConcernUrgency(e.target.value as ConcernFlag["urgency"])}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#F7F8FA] border border-slate-200 text-sm font-medium text-slate-900"
                  >
                    <option value="Routine Check">Routine Check</option>
                    <option value="Prompt Follow-Up">Prompt Follow-Up</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">What did you notice?</label>
                <textarea
                  rows={4}
                  value={concernMessage}
                  onChange={(e) => setConcernMessage(e.target.value)}
                  placeholder="Describe clearly what happened so your RN Supervisor can guide you..."
                  className="w-full p-3.5 rounded-xl bg-[#F7F8FA] border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#212E61]"
                  required
                />
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsConcernOpen(false)}
                  className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-[#212E61] text-white text-sm font-semibold hover:bg-[#1A2550] cursor-pointer"
                >
                  Send to RN Supervisor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
