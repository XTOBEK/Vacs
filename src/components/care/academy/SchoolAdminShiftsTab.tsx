import React, { useEffect, useState } from "react";
import {
  Activity,
  Calendar,
  CheckCircle2,
  Clock,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import { Button } from "../../ui/Button";
import { cn } from "../../../lib/utils";

interface SchoolAdminShiftsTabProps {
  user?: any;
}

export default function SchoolAdminShiftsTab({ user }: SchoolAdminShiftsTabProps) {
  const [academyStudents, setAcademyStudents] = useState<any[]>([]);
  const [shiftRoster, setShiftRoster] = useState<any[]>([
    {
      id: "shift-01",
      studentName: "Chidinma Okafor",
      levelLabel: "Level 1 (PCA)",
      shiftType: "Morning Practical Lab",
      timeWindow: "08:00 AM - 02:00 WAT",
      location: "New Owerri Training Center",
      status: "ON_DUTY",
      attendanceVerified: true,
    },
    {
      id: "shift-02",
      studentName: "Chinedu Eze",
      levelLabel: "Level 2 (HCA)",
      shiftType: "Simulated Home Visit",
      timeWindow: "02:00 PM - 08:00 WAT",
      location: "Works Layout Hub",
      status: "SCHEDULED",
      attendanceVerified: false,
    },
    {
      id: "shift-03",
      studentName: "Amaka Nnadi",
      levelLabel: "Level 3 (SCA I)",
      shiftType: "Dementia Care Lab",
      timeWindow: "09:00 AM - 03:00 WAT",
      location: "Umuguma Clinical Suite",
      status: "COMPLETED",
      attendanceVerified: true,
    },
  ]);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch("/api/academy/certifications", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.records) {
          setAcademyStudents(data.records);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleVerifyAttendance = (shiftId: string) => {
    setShiftRoster((prev) =>
      prev.map((s) => (s.id === shiftId ? { ...s, attendanceVerified: true, status: "ON_DUTY" } : s))
    );
    setBanner("Student practical shift attendance verified successfully.");
    setTimeout(() => setBanner(null), 3500);
  };

  return (
    <div className="space-y-6 font-sans">
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
            VACS E-Academy School Administration
          </p>
          <h3 className="text-xl font-bold text-[#212E61] mt-0.5">
            Student Practical Shifts &amp; Training Logs
          </h3>
          <p className="text-xs sm:text-sm text-[#667085] mt-1">
            Manage student practical campus shifts, attendance verification, training lab schedules, and care logs.
          </p>
        </div>

        {banner && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#065F46] bg-[#D1FAE5] px-3.5 py-2 rounded-xl border border-[#A7F3D0]">
            <CheckCircle2 size={15} /> {banner}
          </span>
        )}
      </div>

      {/* Grid of 2 Admin Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Student Practical Shift Roster */}
        <div className="lg:col-span-7 bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#E6EAF0]">
            <div className="flex items-center gap-2">
              <Calendar size={18} className="text-[#212E61]" />
              <h4 className="text-base font-bold text-[#212E61]">
                Student Practical Shift Roster
              </h4>
            </div>
            <span className="text-xs font-semibold text-[#667085] tabular-nums">
              {shiftRoster.length} Active Shifts
            </span>
          </div>

          <div className="space-y-3">
            {shiftRoster.map((shift) => (
              <div
                key={shift.id}
                className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-[#212E61]">
                      {shift.studentName}
                    </p>
                    <span className="px-2 py-0.5 rounded-md bg-[#EEF6F6] text-[#212E61] text-[11px] font-semibold border border-[#A3C7CF]">
                      {shift.levelLabel}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-[#263044]">
                    {shift.shiftType} · <span className="text-[#667085]">{shift.location}</span>
                  </p>
                  <p className="text-xs text-[#667085] tabular-nums flex items-center gap-1">
                    <Clock size={13} /> {shift.timeWindow}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={cn(
                      "px-2.5 py-1 rounded-lg text-xs font-semibold border tabular-nums",
                      shift.status === "ON_DUTY"
                        ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                        : shift.status === "COMPLETED"
                        ? "bg-[#E2E8F0] text-[#334155] border-[#CBD5E1]"
                        : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                    )}
                  >
                    {shift.status.replace(/_/g, " ")}
                  </span>

                  {!shift.attendanceVerified && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleVerifyAttendance(shift.id)}
                      className="h-9 px-3 rounded-lg text-xs font-bold whitespace-nowrap"
                    >
                      <UserCheck size={14} className="mr-1" /> Verify Attendance
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Enrolled Student Roster & Activity Logs */}
        <div className="lg:col-span-5 bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#E6EAF0]">
            <div className="flex items-center gap-2">
              <Users size={18} className="text-[#212E61]" />
              <h4 className="text-base font-bold text-[#212E61]">
                Academy Students &amp; Logs
              </h4>
            </div>
            <span className="text-xs font-semibold text-[#667085] tabular-nums">
              {academyStudents.length} Enrolled
            </span>
          </div>

          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
            {academyStudents.length > 0 ? (
              academyStudents.map(({ certification: rec }) => (
                <div
                  key={rec.userId}
                  className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#212E61]">
                      {rec.caregiverName || rec.userId}
                    </span>
                    <span className="font-semibold text-[#86602B] tabular-nums">
                      Level {rec.highestCertifiedLevel || 0} of 4
                    </span>
                  </div>
                  <p className="text-[#667085] tabular-nums">
                    Rank: {rec.currentRank} · Passed Tiers: {rec.passedTiers?.length || 0}
                  </p>
                  <div className="flex items-center justify-between pt-1 border-t border-[#E6EAF0] text-[11px] text-[#475569]">
                    <span>Status: Active E-Academy Scholar</span>
                    <span className="text-[#065F46] font-semibold">Shift Log Verified</span>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-xs text-[#667085]">
                {loading ? "Loading academy student records..." : "No student records found in SQLite."}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
