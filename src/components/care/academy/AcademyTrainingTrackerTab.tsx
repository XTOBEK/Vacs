import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  Search,
  UserPlus,
  Users,
  X,
  Zap,
} from "lucide-react";
import { Button } from "../../ui/Button";
import { cn } from "../../../lib/utils";
import {
  PACE_LABELS,
  TRAINING_FILTER_OPTIONS,
  TRAINING_STATUS_LABELS,
  formatShortDate,
} from "../../../lib/academyIndividualPlan";
import {
  enrollFastTrackStaffWithFallback,
  fetchAcademyTrackerWithFallback,
  type AcademyTrackerLearnerRow,
} from "../../../lib/academyClientStore";
import IndividualLearnerWorkspace from "./IndividualLearnerWorkspace";
import SchoolAdminShiftsTab from "./SchoolAdminShiftsTab";

interface AcademyTrainingTrackerTabProps {
  user?: any;
  onInspectLegacyProgress?: (userId: string) => void;
}

const STATUS_BADGE_CLASS: Record<string, string> = {
  NOT_YET_STARTED: "bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]",
  CURRENTLY_TRAINING: "bg-[#EEF6F6] text-[#0F4C5C] border-[#A3C7CF]",
  COMPLETED: "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]",
  OVERDUE: "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]",
  AWAITING_EXAMINATION: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
};

export default function AcademyTrainingTrackerTab({
  user,
  onInspectLegacyProgress,
}: AcademyTrainingTrackerTabProps) {
  const [learners, setLearners] = useState<AcademyTrackerLearnerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<string>("ALL");
  const [selectedLearnerId, setSelectedLearnerId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"tracker" | "shifts">("tracker");

  // Fast-track existing staff enrolment modal
  const [enrollStaffOpen, setEnrollStaffOpen] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [staffForm, setStaffForm] = useState({
    userId: "",
    fullName: "",
    vacsEmploymentJoiningDate: "",
    academyEnrolmentDate: new Date().toISOString().slice(0, 10),
    trainingStartDate: new Date().toISOString().slice(0, 10),
    expectedCompletionDate: "",
    programmeName: "Fast-Track VACS Staff Onboarding & Certification",
    assignedInstructorName: user?.fullName || "Academy Head Master",
  });

  const loadTracker = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetchAcademyTrackerWithFallback();
      if (res.ok) {
        setLearners(res.learners);
      } else {
        setErrorMessage(res.errorMessage || "Could not load Academy tracker.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTracker();
  }, [loadTracker]);

  const metrics = useMemo(() => {
    return {
      total: learners.length,
      training: learners.filter((l) => l.trainingStatus === "CURRENTLY_TRAINING").length,
      awaitingExam: learners.filter((l) => l.trainingStatus === "AWAITING_EXAMINATION").length,
      overdue: learners.filter((l) => l.trainingStatus === "OVERDUE").length,
      completed: learners.filter((l) => l.trainingStatus === "COMPLETED").length,
    };
  }, [learners]);

  const filteredLearners = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return learners.filter((l) => {
      if (activeFilter === "STUDENTS" && l.learnerType !== "PUBLIC") return false;
      if (activeFilter === "STAFF" && l.learnerType !== "STAFF") return false;
      if (
        ["FAST_TRACK", "STANDARD", "EXTENDED", "CUSTOM"].includes(activeFilter) &&
        l.learningPace !== activeFilter
      ) {
        return false;
      }
      if (
        [
          "NOT_YET_STARTED",
          "CURRENTLY_TRAINING",
          "COMPLETED",
          "OVERDUE",
          "AWAITING_EXAMINATION",
        ].includes(activeFilter) &&
        l.trainingStatus !== activeFilter
      ) {
        return false;
      }
      if (!q) return true;
      const hay = `${l.fullName} ${l.email || ""} ${l.programmeName} ${l.assignedInstructorName || ""} ${l.userId}`.toLowerCase();
      return hay.includes(q);
    });
  }, [learners, activeFilter, searchQuery]);

  const handleEnrollStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId =
      staffForm.userId.trim() ||
      `staff-${staffForm.fullName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString().slice(-4)}`;
    setEnrolling(true);
    try {
      const res = await enrollFastTrackStaffWithFallback(targetId, {
        fullName: staffForm.fullName.trim(),
        vacsEmploymentJoiningDate: staffForm.vacsEmploymentJoiningDate || null,
        academyEnrolmentDate: staffForm.academyEnrolmentDate,
        trainingStartDate: staffForm.trainingStartDate,
        expectedCompletionDate: staffForm.expectedCompletionDate || null,
        programmeName: staffForm.programmeName,
        assignedInstructorName: staffForm.assignedInstructorName,
      });
      if (res.ok) {
        setEnrollStaffOpen(false);
        setStaffForm({
          userId: "",
          fullName: "",
          vacsEmploymentJoiningDate: "",
          academyEnrolmentDate: new Date().toISOString().slice(0, 10),
          trainingStartDate: new Date().toISOString().slice(0, 10),
          expectedCompletionDate: "",
          programmeName: "Fast-Track VACS Staff Onboarding & Certification",
          assignedInstructorName: user?.fullName || "Academy Head Master",
        });
        await loadTracker();
        setSelectedLearnerId(targetId);
      } else {
        setErrorMessage(res.data?.message || "Could not enroll staff learner.");
      }
    } finally {
      setEnrolling(false);
    }
  };

  if (selectedLearnerId) {
    return (
      <IndividualLearnerWorkspace
        learnerId={selectedLearnerId}
        actorUser={user}
        onBack={() => setSelectedLearnerId(null)}
        onUpdated={loadTracker}
      />
    );
  }

  return (
    <div className="space-y-5 font-sans">
      {/* Mode Switcher: Individual Training Tracker vs Practical Shift Roster */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
            Individual Rolling Enrolment &amp; Training Control
          </p>
          <h3 className="text-xl font-bold text-[#212E61] mt-0.5">
            Academy Enrolment and Training Tracker
          </h3>
          <p className="text-xs sm:text-sm text-[#667085] mt-1">
            Manage each student and staff member&apos;s personal pace, assigned classes, examinations, and joining timeline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setViewMode("tracker")}
            className={cn(
              "inline-flex items-center gap-1.5 h-10 px-4 rounded-xl text-xs font-bold border cursor-pointer",
              viewMode === "tracker"
                ? "bg-[#212E61] text-white border-[#212E61]"
                : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0]"
            )}
          >
            <GraduationCap size={15} />
            <span>Training Tracker</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("shifts")}
            className={cn(
              "inline-flex items-center gap-1.5 h-10 px-4 rounded-xl text-xs font-bold border cursor-pointer",
              viewMode === "shifts"
                ? "bg-[#212E61] text-white border-[#212E61]"
                : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0]"
            )}
          >
            <Calendar size={15} />
            <span>Practical Hub Shifts</span>
          </button>
          <Button
            type="button"
            variant="gold"
            onClick={() => setEnrollStaffOpen(true)}
            className="h-10 px-4 rounded-xl text-xs font-bold gap-1.5"
          >
            <UserPlus size={14} />
            <span>Enroll Staff (Fast-Track)</span>
          </Button>
        </div>
      </div>

      {viewMode === "shifts" ? (
        <SchoolAdminShiftsTab
          user={user}
          onInspectStudent={
            onInspectLegacyProgress
              ? (uid) => onInspectLegacyProgress(uid)
              : (uid) => setSelectedLearnerId(uid)
          }
        />
      ) : (
        <>
          {/* Summary KPI Row */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 tabular-nums">
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4">
              <p className="text-xs font-semibold text-[#667085]">All Learners</p>
              <p className="text-2xl font-extrabold text-[#212E61] mt-1">{metrics.total}</p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4">
              <p className="text-xs font-semibold text-[#0F4C5C]">Currently Training</p>
              <p className="text-2xl font-extrabold text-[#0F4C5C] mt-1">{metrics.training}</p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4">
              <p className="text-xs font-semibold text-[#92400E]">Awaiting Examination</p>
              <p className="text-2xl font-extrabold text-[#92400E] mt-1">{metrics.awaitingExam}</p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4">
              <p className="text-xs font-semibold text-[#991B1B]">Overdue</p>
              <p className="text-2xl font-extrabold text-[#991B1B] mt-1">{metrics.overdue}</p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4">
              <p className="text-xs font-semibold text-[#065F46]">Completed</p>
              <p className="text-2xl font-extrabold text-[#065F46] mt-1">{metrics.completed}</p>
            </div>
          </div>

          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-xs font-semibold text-[#991B1B]">
              {errorMessage}
            </div>
          )}

          {/* Search & 11 Filters */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
              <div className="relative flex-1 max-w-md">
                <Search
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#667085]"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search learner name, email, programme, or instructor..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs font-medium text-[#263044] focus:outline-none focus:border-[#212E61]"
                />
              </div>
              <span className="text-xs font-semibold text-[#667085] tabular-nums">
                Showing {filteredLearners.length} of {learners.length} learners · Click any row to manage
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {TRAINING_FILTER_OPTIONS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setActiveFilter(f.id)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer",
                    activeFilter === f.id
                      ? "bg-[#212E61] text-white border-[#212E61]"
                      : "bg-[#F7F8FA] text-[#475569] border-[#E6EAF0] hover:border-[#212E61] hover:text-[#212E61]"
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* 12-Column Individual Training Tracker Table */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F7F8FA] border-b border-[#E6EAF0] text-[#212E61] font-bold whitespace-nowrap">
                    <th className="py-3 px-3.5">Full name</th>
                    <th className="py-3 px-3.5">Learner type</th>
                    <th className="py-3 px-3.5">Programme</th>
                    <th className="py-3 px-3.5">Date joined</th>
                    <th className="py-3 px-3.5">Training start date</th>
                    <th className="py-3 px-3.5">Learning pace</th>
                    <th className="py-3 px-3.5">Assigned instructor</th>
                    <th className="py-3 px-3.5">Progress %</th>
                    <th className="py-3 px-3.5">Next class</th>
                    <th className="py-3 px-3.5">Next examination</th>
                    <th className="py-3 px-3.5">Target completion date</th>
                    <th className="py-3 px-3.5">Training status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6EAF0]">
                  {loading && learners.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-10 text-center text-[#667085]">
                        Loading individual learner records...
                      </td>
                    </tr>
                  ) : filteredLearners.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-10 text-center text-[#667085]">
                        No learners match your current filter.
                      </td>
                    </tr>
                  ) : (
                    filteredLearners.map((row) => (
                      <tr
                        key={row.userId}
                        onClick={() => setSelectedLearnerId(row.userId)}
                        className="hover:bg-[#EEF6F6]/60 cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-3.5 font-bold text-[#212E61] whitespace-nowrap">
                          <div>{row.fullName}</div>
                          {row.email && (
                            <div className="text-[11px] font-normal text-[#667085]">{row.email}</div>
                          )}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap font-semibold text-[#263044]">
                          {row.learnerType === "STAFF" ? "Existing VACS Staff" : "Student"}
                        </td>
                        <td className="py-3 px-3.5 min-w-[180px] text-[#475569]">
                          {row.programmeName}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap tabular-nums text-[#263044]">
                          {formatShortDate(row.dateJoined)}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap tabular-nums text-[#263044]">
                          {formatShortDate(row.trainingStartDate)}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap font-bold text-[#86602B]">
                          {PACE_LABELS[row.learningPace]}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap text-[#475569]">
                          {row.assignedInstructorName || "Not assigned"}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap font-bold text-[#212E61] tabular-nums">
                          {row.progressPct}%
                        </td>
                        <td className="py-3 px-3.5 min-w-[150px] text-[#263044]">
                          {row.nextClass ? (
                            <div>
                              <p className="font-semibold truncate max-w-[160px]">
                                {row.nextClass.lessonTitle}
                              </p>
                              <p className="text-[11px] text-[#667085] tabular-nums">
                                {formatShortDate(row.nextClass.startDateIso)}
                              </p>
                            </div>
                          ) : (
                            <span className="text-[#667085]">None assigned</span>
                          )}
                        </td>
                        <td className="py-3 px-3.5 min-w-[150px] text-[#263044]">
                          {row.nextExam ? (
                            <div>
                              <p className="font-semibold truncate max-w-[160px]">
                                {row.nextExam.examTitle}
                              </p>
                              <p className="text-[11px] text-[#667085] tabular-nums">
                                {formatShortDate(row.nextExam.examDate)}
                              </p>
                            </div>
                          ) : (
                            <span className="text-[#667085]">None scheduled</span>
                          )}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap tabular-nums text-[#263044]">
                          {formatShortDate(row.targetCompletionDate)}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap">
                          <span
                            className={cn(
                              "px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-block",
                              STATUS_BADGE_CLASS[row.trainingStatus] || STATUS_BADGE_CLASS.NOT_YET_STARTED
                            )}
                          >
                            {TRAINING_STATUS_LABELS[row.trainingStatus]}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* MODAL: FAST-TRACK EXISTING STAFF ENROLMENT */}
      {enrollStaffOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleEnrollStaffSubmit}
            className="bg-white rounded-2xl border border-[#E6EAF0] max-w-lg w-full p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E6EAF0]">
              <h3 className="text-lg font-bold text-[#212E61]">
                Enroll Existing VACS Staff (Fast-Track)
              </h3>
              <button
                type="button"
                onClick={() => setEnrollStaffOpen(false)}
                className="cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-[#667085]">
              Keeps the staff member&apos;s employment joining date and active status intact while assigning an accelerated individual training plan.
            </p>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-bold text-[#212E61]">Select Existing Staff or Enter New ID</span>
                <select
                  value={staffForm.userId}
                  onChange={(e) => {
                    const matched = learners.find((l) => l.userId === e.target.value);
                    setStaffForm((p) => ({
                      ...p,
                      userId: e.target.value,
                      fullName: matched ? matched.fullName : p.fullName,
                      vacsEmploymentJoiningDate:
                        matched?.plan.staffDates.vacsEmploymentJoiningDate || p.vacsEmploymentJoiningDate,
                    }));
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                >
                  <option value="">-- Enter New Staff Learner --</option>
                  {learners
                    .filter((l) => l.learnerType === "STAFF")
                    .map((s) => (
                      <option key={s.userId} value={s.userId}>
                        {s.fullName} ({s.currentRank})
                      </option>
                    ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-bold text-[#212E61]">Staff Full Name *</span>
                <input
                  type="text"
                  required
                  value={staffForm.fullName}
                  onChange={(e) => setStaffForm((p) => ({ ...p, fullName: e.target.value }))}
                  placeholder="e.g. Ngozi Uche"
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-bold text-[#212E61]">VACS Employment Joining Date</span>
                  <input
                    type="date"
                    value={staffForm.vacsEmploymentJoiningDate}
                    onChange={(e) =>
                      setStaffForm((p) => ({ ...p, vacsEmploymentJoiningDate: e.target.value }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-[#212E61]">Academy Training Enrolment Date</span>
                  <input
                    type="date"
                    required
                    value={staffForm.academyEnrolmentDate}
                    onChange={(e) =>
                      setStaffForm((p) => ({ ...p, academyEnrolmentDate: e.target.value }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-[#212E61]">Training Start Date</span>
                  <input
                    type="date"
                    required
                    value={staffForm.trainingStartDate}
                    onChange={(e) =>
                      setStaffForm((p) => ({ ...p, trainingStartDate: e.target.value }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-[#212E61]">Target Completion Date</span>
                  <input
                    type="date"
                    value={staffForm.expectedCompletionDate}
                    onChange={(e) =>
                      setStaffForm((p) => ({ ...p, expectedCompletionDate: e.target.value }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-bold text-[#212E61]">Assigned Instructor</span>
                <input
                  type="text"
                  value={staffForm.assignedInstructorName}
                  onChange={(e) =>
                    setStaffForm((p) => ({ ...p, assignedInstructorName: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA]"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEnrollStaffOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="gold" disabled={enrolling}>
                {enrolling ? "Enrolling..." : "Enroll in Fast-Track"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
