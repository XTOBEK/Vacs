import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  SlidersHorizontal,
} from "lucide-react";
import CarePlanEditor from "./CarePlanEditor";
import {
  CareRoutineTask,
  ClientProfile,
  ConcernFlag,
  ShiftLogEntry,
  StaffAccount,
  StaffShift,
  SupervisoryCheckIn,
} from "./types";

interface SupervisorDashboardProps {
  account: StaffAccount;
  clients: ClientProfile[];
  shifts: StaffShift[];
  shiftLogs: ShiftLogEntry[];
  concerns: ConcernFlag[];
  checkIns: SupervisoryCheckIn[];
  onUpdateClientTasks: (clientId: string, tasks: CareRoutineTask[]) => void;
  onAcknowledgeConcern: (flagId: string, note: string) => void;
  onReviewShiftLog: (logId: string, note: string) => void;
  onAddCheckIn: (entry: Omit<SupervisoryCheckIn, "id" | "createdAt" | "supervisorName">) => void;
}

type SupervisorSection = "overview" | "routines" | "queue" | "qa";

export default function SupervisorDashboard({
  account,
  clients,
  shifts,
  shiftLogs,
  concerns,
  checkIns,
  onUpdateClientTasks,
  onAcknowledgeConcern,
  onReviewShiftLog,
  onAddCheckIn,
}: SupervisorDashboardProps) {
  const [section, setSection] = useState<SupervisorSection>("overview");

  // Inline note state for acknowledging/reviewing items
  const [activeNoteTargetId, setActiveNoteTargetId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");

  // RN Supervisory Check-In Form State
  const [qaClientId, setQaClientId] = useState(clients[0]?.id || "");
  const [qaCaregiverName, setQaCaregiverName] = useState("Amaka Okafor");
  const [qaVisitDate, setQaVisitDate] = useState(new Date().toISOString().split("T")[0]);
  const [qaEnvironment, setQaEnvironment] = useState<SupervisoryCheckIn["homeEnvironmentRating"]>("Excellent");
  const [qaFeedback, setQaFeedback] = useState("");
  const [qaAlignmentNotes, setQaAlignmentNotes] = useState("");
  const [qaBanner, setQaBanner] = useState("");

  const activeShiftsCount = shifts.filter((s) => s.status === "ACTIVE").length;
  const completedTodayCount = shifts.filter(
    (s) => s.status === "COMPLETED" && (s.dateLabel === "Today" || s.dateLabel === "Yesterday")
  ).length;
  const openConcernsCount = concerns.filter((c) => c.status === "NEEDS_ATTENTION").length;
  const pendingReviewsCount = shiftLogs.filter((l) => l.status === "PENDING_REVIEW").length;

  const handleConfirmNote = (type: "concern" | "log", id: string) => {
    const clean = noteDraft.trim() || "Reviewed by RN Supervisor. Guidance shared with caregiver.";
    if (type === "concern") {
      onAcknowledgeConcern(id, clean);
    } else {
      onReviewShiftLog(id, clean);
    }
    setActiveNoteTargetId(null);
    setNoteDraft("");
  };

  const handleQaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const client = clients.find((c) => c.id === qaClientId) || clients[0];
    if (!client || !qaFeedback.trim()) return;

    onAddCheckIn({
      clientId: client.id,
      clientName: client.name,
      caregiverName: qaCaregiverName,
      visitDate: qaVisitDate,
      homeEnvironmentRating: qaEnvironment,
      caregiverFeedback: qaFeedback.trim(),
      routineAlignmentNotes: qaAlignmentNotes.trim() || "Care routine remains well matched to client comfort.",
    });

    setQaFeedback("");
    setQaAlignmentNotes("");
    setQaBanner(`Home quality-assurance visit recorded for ${client.name}.`);
    setTimeout(() => setQaBanner(""), 4500);
  };

  return (
    <div className="pb-24 md:pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Supervisor Greeting Banner */}
        <section className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-sm p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#212E61]">
              RN Supervision & Home-Care Quality Oversight · {account.branchArea}
            </p>
            <h1 className="mt-1.5 text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
              Welcome, {account.fullName}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Monitor live non-medical home visits, update client care routines, and follow up on caregiver wellness observations.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: "overview" as const, label: "All Oversight", icon: ClipboardCheck },
              { id: "routines" as const, label: "Care Routines", icon: SlidersHorizontal },
              { id: "queue" as const, label: "Logs & Concerns", icon: AlertTriangle },
              { id: "qa" as const, label: "QA Check-In Form", icon: FileText },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                  section === item.id
                    ? "bg-[#212E61] text-white"
                    : "bg-[#F7F8FA] text-slate-700 hover:bg-slate-200/60"
                }`}
              >
                <item.icon size={15} />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* 1. Live Care Operations Overview KPI Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
            <p className="text-xs text-slate-500">Active Shifts Now</p>
            <p className="mt-2 text-3xl font-bold text-[#212E61] font-mono tabular-nums">
              {activeShiftsCount}
            </p>
            <p className="mt-1 text-xs font-medium text-emerald-700">Live in Owerri homes</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
            <p className="text-xs text-slate-500">Completed Recently</p>
            <p className="mt-2 text-3xl font-bold text-slate-900 font-mono tabular-nums">
              {completedTodayCount}
            </p>
            <p className="mt-1 text-xs text-slate-500">Recent shifts logged</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
            <p className="text-xs text-slate-500">Flagged Concerns</p>
            <p className="mt-2 text-3xl font-bold text-amber-700 font-mono tabular-nums">
              {openConcernsCount}
            </p>
            <p className="mt-1 text-xs font-medium text-amber-800">
              {openConcernsCount > 0 ? "Needs Attention" : "All acknowledged"}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
            <p className="text-xs text-slate-500">Pending Care Reviews</p>
            <p className="mt-2 text-3xl font-bold text-sky-800 font-mono tabular-nums">
              {pendingReviewsCount}
            </p>
            <p className="mt-1 text-xs text-slate-500">Shift summaries awaiting note</p>
          </div>
        </section>

        {/* 2. Client Care Routine Manager */}
        {(section === "overview" || section === "routines") && (
          <CarePlanEditor
            clients={clients}
            onUpdateClientTasks={onUpdateClientTasks}
          />
        )}

        {/* 3. Shift Logs & Escalation Queue */}
        {(section === "overview" || section === "queue") && (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* Flagged Concerns Feed */}
            <section className="lg:col-span-6 bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-sm p-6 sm:p-7 space-y-5">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-lg font-bold text-slate-900" style={{ fontFamily: "var(--font-display)" }}>
                    Caregiver Flagged Concerns
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                    Safety, appetite, supply, or comfort concerns raised from field visits.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums font-semibold text-amber-800">
                  {openConcernsCount} open
                </span>
              </div>

              <div className="space-y-4">
                {concerns.map((flag) => {
                  const isOpen = flag.status === "NEEDS_ATTENTION";
                  const isEditingThis = activeNoteTargetId === flag.id;

                  return (
                    <div key={flag.id} className="p-4 sm:p-5 rounded-2xl bg-[#F7F8FA] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm sm:text-base font-semibold text-slate-900">{flag.clientName}</p>
                          <p className="text-xs text-slate-500">
                            {flag.category} · Raised by {flag.caregiverName} · {flag.createdAt}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-semibold px-2.5 py-1 rounded-md border whitespace-nowrap ${
                            isOpen
                              ? "bg-amber-50 text-amber-900 border-amber-300"
                              : "bg-emerald-50 text-emerald-800 border-emerald-200"
                          }`}
                        >
                          {isOpen ? "Needs Attention" : "Completed"}
                        </span>
                      </div>

                      <p className="text-sm text-slate-700 leading-relaxed">{flag.message}</p>

                      {flag.supervisorNote ? (
                        <div className="p-3 rounded-xl bg-white border border-slate-200/80 text-xs text-slate-700">
                          <span className="font-semibold text-[#212E61]">Supervisor Note ({flag.acknowledgedBy}): </span>
                          {flag.supervisorNote}
                        </div>
                      ) : isEditingThis ? (
                        <div className="space-y-2.5 pt-1">
                          <textarea
                            rows={2}
                            value={noteDraft}
                            onChange={(e) => setNoteDraft(e.target.value)}
                            placeholder="Write guidance or follow-up plan for the caregiver..."
                            className="w-full p-3 rounded-xl bg-white border border-slate-300 text-sm text-slate-900"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleConfirmNote("concern", flag.id)}
                              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#212E61] text-white text-xs font-semibold cursor-pointer"
                            >
                              Save & Mark Acknowledged
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveNoteTargetId(null);
                                setNoteDraft("");
                              }}
                              className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 text-xs font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveNoteTargetId(flag.id);
                            setNoteDraft("");
                          }}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Acknowledge & Add Supervisor Note
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Submitted Shift Logs Queue */}
            <section className="lg:col-span-6 bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-sm p-6 sm:p-7 space-y-5">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-lg font-bold text-slate-900" style={{ fontFamily: "var(--font-display)" }}>
                    Submitted Shift Summaries
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                    Wellness Checks and daily observations submitted by caregivers.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums font-semibold text-[#212E61]">
                  {pendingReviewsCount} pending
                </span>
              </div>

              <div className="space-y-4">
                {shiftLogs.map((log) => {
                  const isPending = log.status === "PENDING_REVIEW";
                  const isEditingThis = activeNoteTargetId === log.id;

                  return (
                    <div key={log.id} className="p-4 sm:p-5 rounded-2xl bg-[#F7F8FA] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm sm:text-base font-semibold text-slate-900">{log.clientName}</p>
                          <p className="text-xs text-slate-500">
                            {log.caregiverName} · {log.submittedAt}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-semibold px-2.5 py-1 rounded-md border whitespace-nowrap ${
                            isPending
                              ? "bg-sky-50 text-sky-800 border-sky-200"
                              : "bg-emerald-50 text-emerald-800 border-emerald-200"
                          }`}
                        >
                          {isPending ? "Pending Review" : "Completed"}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-3 text-xs font-medium text-slate-700">
                        <span>Mood: <strong className="text-slate-900">{log.mood}</strong></span>
                        <span aria-hidden="true">·</span>
                        <span>Appetite: <strong className="text-slate-900">{log.appetite}</strong></span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          Checklist: {log.tasksCompletedCount}/{log.tasksTotalCount}
                        </span>
                      </div>

                      <p className="text-sm text-slate-700 leading-relaxed">{log.observations}</p>

                      {log.supervisorNote ? (
                        <div className="p-3 rounded-xl bg-white border border-slate-200/80 text-xs text-slate-700">
                          <span className="font-semibold text-[#212E61]">Supervisor Note ({log.reviewedBy}): </span>
                          {log.supervisorNote}
                        </div>
                      ) : isEditingThis ? (
                        <div className="space-y-2.5 pt-1">
                          <textarea
                            rows={2}
                            value={noteDraft}
                            onChange={(e) => setNoteDraft(e.target.value)}
                            placeholder="Add encouraging note or daily care suggestion..."
                            className="w-full p-3 rounded-xl bg-white border border-slate-300 text-sm text-slate-900"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleConfirmNote("log", log.id)}
                              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#212E61] text-white text-xs font-semibold cursor-pointer"
                            >
                              Save Note & Complete Review
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveNoteTargetId(null);
                                setNoteDraft("");
                              }}
                              className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 text-xs font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveNoteTargetId(log.id);
                            setNoteDraft("");
                          }}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Acknowledge & Add Supervisor Note
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* 4. RN Supervisory Check-In Form */}
        {(section === "overview" || section === "qa") && (
          <section className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-sm p-6 sm:p-8 grid lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-6 space-y-5">
              <div>
                <h2 className="text-xl font-bold text-slate-900" style={{ fontFamily: "var(--font-display)" }}>
                  RN Supervisory Check-In Form
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  Record periodic home quality-assurance visits and caregiver support feedback.
                </p>
              </div>

              {qaBanner && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium flex items-center gap-2">
                  <CheckCircle2 size={16} />
                  <span>{qaBanner}</span>
                </div>
              )}

              <form onSubmit={handleQaSubmit} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Client Visited</label>
                    <select
                      value={qaClientId}
                      onChange={(e) => setQaClientId(e.target.value)}
                      className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#F7F8FA] border border-slate-200 text-sm font-medium text-slate-900"
                    >
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Caregiver Observed</label>
                    <input
                      type="text"
                      value={qaCaregiverName}
                      onChange={(e) => setQaCaregiverName(e.target.value)}
                      className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#F7F8FA] border border-slate-200 text-sm font-medium text-slate-900"
                      required
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Home Visit Date</label>
                    <input
                      type="date"
                      value={qaVisitDate}
                      onChange={(e) => setQaVisitDate(e.target.value)}
                      className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#F7F8FA] border border-slate-200 text-sm font-medium text-slate-900 font-mono"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Home Comfort & Tidiness</label>
                    <select
                      value={qaEnvironment}
                      onChange={(e) =>
                        setQaEnvironment(e.target.value as SupervisoryCheckIn["homeEnvironmentRating"])
                      }
                      className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#F7F8FA] border border-slate-200 text-sm font-medium text-slate-900"
                    >
                      <option value="Excellent">Excellent</option>
                      <option value="Good">Good</option>
                      <option value="Needs Tidying Support">Needs Tidying Support</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Caregiver Performance & Warmth Feedback
                  </label>
                  <textarea
                    rows={3}
                    value={qaFeedback}
                    onChange={(e) => setQaFeedback(e.target.value)}
                    placeholder="Comment on punctuality, gentleness, client rapport, and routine consistency..."
                    className="w-full p-3.5 rounded-xl bg-[#F7F8FA] border border-slate-200 text-sm text-slate-900 resize-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Routine Adjustments or Follow-Up Notes
                  </label>
                  <input
                    type="text"
                    value={qaAlignmentNotes}
                    onChange={(e) => setQaAlignmentNotes(e.target.value)}
                    placeholder="Optional notes on meal preferences or walking routine..."
                    className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#F7F8FA] border border-slate-200 text-sm text-slate-900"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  Save Quality Check-In
                </button>
              </form>
            </div>

            {/* Recorded Supervisory Visits */}
            <div className="lg:col-span-6 space-y-4">
              <h3 className="text-base font-bold text-slate-900" style={{ fontFamily: "var(--font-display)" }}>
                Recent Supervisory Check-Ins
              </h3>

              <div className="space-y-3">
                {checkIns.map((qa) => (
                  <div key={qa.id} className="p-4 sm:p-5 rounded-2xl bg-[#F7F8FA] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900">{qa.clientName}</p>
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200">
                        {qa.homeEnvironmentRating}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 inline-flex items-center gap-1.5">
                      <Clock size={12} /> Visit: {qa.visitDate} · Caregiver: {qa.caregiverName}
                    </p>
                    <p className="text-sm text-slate-700">{qa.caregiverFeedback}</p>
                    <p className="text-xs text-[#212E61] font-medium">
                      Routine Note: {qa.routineAlignmentNotes}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Mobile Bottom Nav for RN Supervisor */}
      <nav
        aria-label="Supervisor Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 items-center z-40 px-1"
      >
        {[
          { id: "overview" as const, label: "Overview", icon: ClipboardCheck },
          { id: "routines" as const, label: "Routines", icon: SlidersHorizontal },
          { id: "queue" as const, label: "Queue", icon: AlertTriangle },
          { id: "qa" as const, label: "Check-In", icon: FileText },
        ].map((tab) => {
          const isActive = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                isActive ? "text-[#212E61]" : "text-slate-500"
              }`}
            >
              <tab.icon size={19} strokeWidth={isActive ? 2.5 : 2} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
