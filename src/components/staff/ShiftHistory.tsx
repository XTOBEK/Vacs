import React from "react";
import { Calendar, CheckCircle2, Clock, MapPin, ShieldCheck } from "lucide-react";
import { ShiftLogEntry, StaffAccount, StaffShift } from "./types";

interface ShiftHistoryProps {
  account: StaffAccount;
  shifts: StaffShift[];
  shiftLogs: ShiftLogEntry[];
  mode: "schedule" | "profile";
}

export default function ShiftHistory({
  account,
  shifts,
  shiftLogs,
  mode,
}: ShiftHistoryProps) {
  const upcomingShifts = shifts.filter((s) => s.status === "UPCOMING" || s.status === "ACTIVE");
  const completedShifts = shifts.filter((s) => s.status === "COMPLETED");
  const totalCompletedHours = completedShifts.reduce((sum, s) => sum + s.durationHours, 0);

  if (mode === "profile") {
    return (
      <div className="space-y-6">
        {/* Profile Summary Card */}
        <section className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-sm p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
            <div>
              <p className="text-xs font-medium text-slate-500">Staff Profile & Verification</p>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1" style={{ fontFamily: "var(--font-display)" }}>
                {account.fullName}
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                {account.title} · {account.branchArea}
              </p>
            </div>
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold self-start">
              <ShieldCheck size={16} />
              <span>{account.verified ? "ID & Background Verified" : "Verification Pending"}</span>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4 pt-6">
            <div className="p-4 rounded-2xl bg-[#F7F8FA]">
              <p className="text-xs text-slate-500">Username</p>
              <p className="text-sm font-semibold text-slate-900 mt-1 font-mono">{account.username}</p>
            </div>
            <div className="p-4 rounded-2xl bg-[#F7F8FA]">
              <p className="text-xs text-slate-500">Completed Shifts</p>
              <p className="text-lg font-bold text-[#212E61] mt-1 font-mono tabular-nums">{completedShifts.length}</p>
            </div>
            <div className="p-4 rounded-2xl bg-[#F7F8FA]">
              <p className="text-xs text-slate-500">Logged Care Hours</p>
              <p className="text-lg font-bold text-[#212E61] mt-1 font-mono tabular-nums">{totalCompletedHours} hrs</p>
            </div>
          </div>
        </section>

        {/* HR Onboarding & Compliance Checklist */}
        <section className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-sm p-6 sm:p-8">
          <h3 className="text-lg font-bold text-slate-900" style={{ fontFamily: "var(--font-display)" }}>
            Personal HR Readiness Checklist
          </h3>
          <p className="text-sm text-slate-500 mt-1 mb-5">
            Required VACS verification items kept on file before client home assignments.
          </p>

          <div className="divide-y divide-slate-100">
            {account.complianceItems.map((item) => (
              <div key={item.id} className="py-4 flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2
                    size={20}
                    className={`shrink-0 mt-0.5 ${item.completed ? "text-emerald-600" : "text-amber-600"}`}
                  />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{item.label}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{item.detail}</p>
                  </div>
                </div>
                <span className="text-xs font-medium text-emerald-700 whitespace-nowrap">
                  {item.verifiedDate}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Hours Summary Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <p className="text-xs text-slate-500">Upcoming Shifts</p>
          <p className="text-2xl font-bold text-[#212E61] mt-1 font-mono tabular-nums">
            {upcomingShifts.length}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <p className="text-xs text-slate-500">Completed Shifts</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 font-mono tabular-nums">
            {completedShifts.length}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <p className="text-xs text-slate-500">Total Completed Hours</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1 font-mono tabular-nums">
            {totalCompletedHours} hrs
          </p>
        </div>
      </div>

      {/* Upcoming Assigned Shifts */}
      <section className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-sm p-6 sm:p-7">
        <h2 className="text-lg font-bold text-slate-900 mb-4" style={{ fontFamily: "var(--font-display)" }}>
          Upcoming Assigned Shifts
        </h2>
        <div className="divide-y divide-slate-100">
          {upcomingShifts.length === 0 ? (
            <p className="py-6 text-sm text-slate-500">No upcoming shifts scheduled yet.</p>
          ) : (
            upcomingShifts.map((shift) => (
              <div key={shift.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-semibold text-slate-900">{shift.clientName}</span>
                    <span
                      className={`text-xs font-semibold px-2.5 py-0.5 rounded-md ${
                        shift.status === "ACTIVE"
                          ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          : "bg-sky-50 text-sky-800 border border-sky-200"
                      }`}
                    >
                      {shift.status === "ACTIVE" ? "Active Shift" : "Upcoming"}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Calendar size={13} /> {shift.dateLabel} · {shift.scheduledTime}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={13} /> {shift.area}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{shift.careLevel}</p>
                </div>

                <div className="text-xs font-mono tabular-nums font-semibold text-[#212E61]">
                  {shift.durationHours} hrs scheduled
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Completed Shift History & Submitted Summaries */}
      <section className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-sm p-6 sm:p-7">
        <h2 className="text-lg font-bold text-slate-900 mb-4" style={{ fontFamily: "var(--font-display)" }}>
          Completed Shifts & Shift Summaries
        </h2>
        <div className="divide-y divide-slate-100">
          {completedShifts.map((shift) => {
            const matchingLog = shiftLogs.find((l) => l.shiftId === shift.id);
            return (
              <div key={shift.id} className="py-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm sm:text-base font-semibold text-slate-900">{shift.clientName}</p>
                    <p className="text-xs text-slate-500">
                      {shift.dateLabel} · {shift.scheduledTime} · {shift.area}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono tabular-nums font-semibold text-slate-700 inline-flex items-center gap-1">
                      <Clock size={12} /> {shift.durationHours} hrs
                    </span>
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                      Completed
                    </span>
                  </div>
                </div>

                {matchingLog && (
                  <div className="p-3.5 rounded-xl bg-[#F7F8FA] text-xs text-slate-600 space-y-1">
                    <p className="font-medium text-slate-800">
                      Mood: {matchingLog.mood} · Appetite: {matchingLog.appetite} · Tasks: {matchingLog.tasksCompletedCount}/{matchingLog.tasksTotalCount}
                    </p>
                    <p>{matchingLog.observations}</p>
                    {matchingLog.supervisorNote && (
                      <p className="text-[#212E61] font-medium pt-1">
                        RN Supervisor Note ({matchingLog.reviewedBy}): {matchingLog.supervisorNote}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
