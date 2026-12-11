import React, { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Clock,
  GraduationCap,
  Search,
  UserCheck,
  Users,
} from "lucide-react";
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "../../../lib/firebase";
import { Button } from "../../ui/Button";
import { cn } from "../../../lib/utils";

interface SchoolAdminShiftsTabProps {
  user?: any;
  onInspectStudent?: (userId: string) => void;
}

interface UnifiedAcademyStudent {
  userId: string;
  fullName: string;
  email?: string;
  phone?: string;
  userType: "PUBLIC" | "STAFF";
  currentRank: string;
  highestCertifiedLevel: number;
  passedTiers: string[];
  paidLevels: number[];
  createdAt?: string;
}

export default function SchoolAdminShiftsTab({
  user,
  onInspectStudent,
}: SchoolAdminShiftsTabProps) {
  const [sqliteRecords, setSqliteRecords] = useState<any[]>([]);
  const [firestoreUsers, setFirestoreUsers] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [studentFilter, setStudentFilter] = useState<"ALL" | "PUBLIC" | "STAFF">("ALL");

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
      location: "Umuguma Care Training Suite",
      status: "COMPLETED",
      attendanceVerified: true,
    },
  ]);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [realBookings, setRealBookings] = useState<any[]>([]);

  const loadRealBookings = () => {
    fetch("/api/academy/practical-shifts", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.bookings)) {
          setRealBookings(data.bookings);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadRealBookings();

    fetch("/api/academy/certifications", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.records)) {
          setSqliteRecords(data.records);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    const unsubUsers = onSnapshot(
      collection(db, "users"),
      (snap) => {
        if (!active) return;
        setFirestoreUsers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );

    return () => {
      active = false;
      unsubUsers();
    };
  }, []);

  const mergedStudents = useMemo<UnifiedAcademyStudent[]>(() => {
    const byId = new Map<string, UnifiedAcademyStudent>();

    // 1. Seed with SQLite Academy certification & pacing records
    for (const item of sqliteRecords) {
      const rec = item?.certification;
      if (!rec?.userId) continue;
      byId.set(rec.userId, {
        userId: rec.userId,
        fullName: rec.caregiverName || rec.userId,
        userType: rec.userType === "PUBLIC" ? "PUBLIC" : "STAFF",
        currentRank: rec.currentRank || "NCA",
        highestCertifiedLevel: Number(rec.highestCertifiedLevel || 0),
        passedTiers: Array.isArray(rec.passedTiers) ? rec.passedTiers : [],
        paidLevels: Array.isArray(rec.paidLevels) ? rec.paidLevels : [],
        createdAt: rec.enrolledAtIso || rec.updatedAtIso,
      });
    }

    // 2. Merge Firestore registered Academy students (and attach emails/phones)
    for (const u of firestoreUsers) {
      const role = String(u.role || "").toUpperCase();
      const userTypeRaw = String(u.userType || "").toUpperCase();
      const isAcademyStudent = role === "ACADEMY_STUDENT" || userTypeRaw === "PUBLIC";
      const uid = u.uid || u.id;
      if (!uid) continue;

      const existing = byId.get(uid);
      if (existing) {
        byId.set(uid, {
          ...existing,
          fullName: u.fullName || u.full_name || existing.fullName,
          email: u.email || existing.email,
          phone: u.phone || existing.phone,
          userType: isAcademyStudent ? "PUBLIC" : existing.userType,
          createdAt: u.createdAt || existing.createdAt,
        });
      } else if (isAcademyStudent) {
        byId.set(uid, {
          userId: uid,
          fullName: u.fullName || u.full_name || u.email || "E-Academy Student",
          email: u.email,
          phone: u.phone,
          userType: "PUBLIC",
          currentRank: u.rank || "NCA",
          highestCertifiedLevel: 0,
          passedTiers: [],
          paidLevels: [],
          createdAt: u.createdAt,
        });
      }
    }

    return Array.from(byId.values()).sort((a, b) => {
      if (a.userType !== b.userType) return a.userType === "PUBLIC" ? -1 : 1;
      return a.fullName.localeCompare(b.fullName);
    });
  }, [sqliteRecords, firestoreUsers]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mergedStudents.filter((s) => {
      if (studentFilter !== "ALL" && s.userType !== studentFilter) return false;
      if (!q) return true;
      const haystack = `${s.fullName} ${s.email || ""} ${s.phone || ""} ${s.currentRank} ${s.userId}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [mergedStudents, studentFilter, searchQuery]);

  const publicStudentsCount = useMemo(
    () => mergedStudents.filter((s) => s.userType === "PUBLIC").length,
    [mergedStudents]
  );

  const combinedShiftRoster = useMemo(() => {
    const list: any[] = [];
    for (const b of realBookings) {
      if (b.status === "CANCELLED") continue;
      list.push({
        id: b.id,
        studentName: b.student_name,
        levelLabel: b.session_id === "prac-1" ? "Level 1 Practical" : "Level 2 Practical",
        shiftType: b.session_title,
        timeWindow: `${b.preferred_date} · ${b.time_window}`,
        location: b.hub,
        status: b.status === "ATTENDED" ? "COMPLETED" : "SCHEDULED",
        attendanceVerified: b.status === "ATTENDED",
        isRealBooking: true,
      });
    }
    for (const s of shiftRoster) {
      if (!list.some((item) => item.id === s.id)) {
        list.push(s);
      }
    }
    return list;
  }, [realBookings, shiftRoster]);

  const handleVerifyAttendance = async (shiftId: string) => {
    const target = combinedShiftRoster.find((s) => s.id === shiftId);
    if (target?.isRealBooking) {
      try {
        await fetch(`/api/academy/practical-shifts/${encodeURIComponent(shiftId)}/status`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "ATTENDED",
            checkedInBy: user?.fullName || user?.displayName || user?.email || "School Supervisor",
          }),
        });
        loadRealBookings();
      } catch {
        // ignore
      }
    }
    setShiftRoster((prev) =>
      prev.map((s) =>
        s.id === shiftId ? { ...s, attendanceVerified: true, status: "ON_DUTY" } : s
      )
    );
    setBanner("Student practical shift attendance verified.");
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
            Enrolled Students, Shifts &amp; Training Logs
          </h3>
          <p className="text-xs sm:text-sm text-[#667085] mt-1">
            View all registered E-Academy students and staff learners, track level progress, and verify practical training shifts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="px-3.5 py-2 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs font-semibold text-[#212E61] tabular-nums">
            {mergedStudents.length} Total Learners ({publicStudentsCount} Public Students)
          </div>
          {banner && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#065F46] bg-[#D1FAE5] px-3.5 py-2 rounded-xl border border-[#A7F3D0]">
              <CheckCircle2 size={15} /> {banner}
            </span>
          )}
        </div>
      </div>

      {/* Grid of 2 Admin Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Enrolled Student Roster & Activity Logs */}
        <div className="lg:col-span-6 bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E6EAF0]">
            <div className="flex items-center gap-2">
              <GraduationCap size={18} className="text-[#212E61]" />
              <h4 className="text-base font-bold text-[#212E61]">
                Academy Students Directory
              </h4>
            </div>
            <span className="text-xs font-semibold text-[#667085] tabular-nums">
              {filteredStudents.length} Shown
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#667085]"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search student name or email..."
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs font-medium text-[#263044] outline-none focus:border-[#212E61]"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl shrink-0">
              {(
                [
                  { id: "ALL", label: "All" },
                  { id: "PUBLIC", label: "Public" },
                  { id: "STAFF", label: "Staff" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStudentFilter(f.id)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors",
                    studentFilter === f.id
                      ? "bg-[#212E61] text-white"
                      : "text-[#667085] hover:text-[#212E61]"
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
            {filteredStudents.length > 0 ? (
              filteredStudents.map((student) => (
                <div
                  key={student.userId}
                  className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-[#212E61] truncate">
                        {student.fullName}
                      </p>
                      {(student.email || student.phone) && (
                        <p className="text-[11px] text-[#667085] truncate mt-0.5">
                          {[student.email, student.phone].filter(Boolean).join(" · ")}
                        </p>
                      )}
                    </div>
                    <span className="font-semibold text-[#86602B] tabular-nums shrink-0">
                      Level {student.highestCertifiedLevel} of 4
                    </span>
                  </div>
                  <p className="text-[#475569] tabular-nums">
                    {student.userType === "PUBLIC" ? "Public E-Academy Student" : "Staff Learner"} · Rank:{" "}
                    {student.currentRank} · Passed Levels: {student.passedTiers.length}
                  </p>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E6EAF0]">
                    <span className="text-[11px] font-semibold text-[#065F46]">
                      {student.paidLevels.length > 0
                        ? `Tuition Paid: L${student.paidLevels.join(", L")}`
                        : "Awaiting Level 1 Tuition"}
                    </span>
                    {onInspectStudent && (
                      <button
                        type="button"
                        onClick={() => onInspectStudent(student.userId)}
                        className="px-3 py-1.5 rounded-lg bg-[#212E61] text-white text-[11px] font-semibold hover:bg-[#1A2550] cursor-pointer transition-colors"
                      >
                        Manage Progress
                      </button>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-xs text-[#667085]">
                {loading
                  ? "Loading academy student records..."
                  : "No enrolled students match your current filter."}
              </div>
            )}
          </div>
        </div>

        {/* Right: Student Practical Shift Roster */}
        <div className="lg:col-span-6 bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#E6EAF0]">
            <div className="flex items-center gap-2">
              <Calendar size={18} className="text-[#212E61]" />
              <h4 className="text-base font-bold text-[#212E61]">
                Practical Shift Roster
              </h4>
            </div>
            <span className="text-xs font-semibold text-[#667085] tabular-nums">
              {combinedShiftRoster.length} Active Shifts
            </span>
          </div>

          <div className="space-y-3">
            {combinedShiftRoster.map((shift) => (
              <div
                key={shift.id}
                className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-bold text-[#212E61]">
                      {shift.studentName}
                    </p>
                    <span className="px-2 py-0.5 rounded-md bg-[#EEF6F6] text-[#212E61] text-[11px] font-semibold border border-[#A3C7CF]">
                      {shift.levelLabel}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-[#263044]">
                    {shift.shiftType} ·{" "}
                    <span className="text-[#667085]">{shift.location}</span>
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
                    {shift.status === "ON_DUTY"
                      ? "On Duty"
                      : shift.status === "COMPLETED"
                      ? "Completed"
                      : "Scheduled"}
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

          {user?.email && (
            <p className="text-[11px] text-[#667085] pt-2 border-t border-[#E6EAF0] flex items-center gap-1.5">
              <Users size={13} /> Signed in as {user.fullName || user.email}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
