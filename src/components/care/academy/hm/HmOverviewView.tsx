import React from "react";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  GraduationCap,
  Layers,
  RefreshCw,
  UserCheck,
  Users,
} from "lucide-react";
import type { HmOverviewPayload } from "../../../../lib/academyClientStore";
import {
  LIFECYCLE_STAGE_LABELS,
  type ProgrammeCode,
} from "../../../../lib/academyFramework";
import { Button } from "../../../ui/Button";

interface HmOverviewViewProps {
  user: any;
  overview: HmOverviewPayload | null;
  loading: boolean;
  loadError?: string | null;
  onRefresh?: () => void;
  onNavigate: (subPath: string) => void;
  onOpenLearnerPlan: (userId: string) => void;
}

const PROGRAMME_COLORS: Record<ProgrammeCode, { stroke: string; dot: string; label: string }> = {
  HCA: { stroke: "#212E61", dot: "#212E61", label: "HCA · Home Care" },
  PCA: { stroke: "#4E8E7A", dot: "#4E8E7A", label: "PCA · Personal Care" },
  SCA_I: { stroke: "#CEA663", dot: "#CEA663", label: "SCA I · Senior Care" },
  SCA_II: { stroke: "#A3C7CF", dot: "#A3C7CF", label: "SCA II · Coordinator" },
};

export default function HmOverviewView({
  user,
  overview,
  loading,
  loadError,
  onRefresh,
  onNavigate,
  onOpenLearnerPlan,
}: HmOverviewViewProps) {
  const fullName = String(
    user?.fullName || user?.full_name || user?.displayName || "Head of Academy"
  ).trim();
  const shortGreetingName = fullName.split(/\s+/).slice(0, 2).join(" ");
  const todayLabel = new Date().toLocaleDateString("en-NG", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const kpisUnavailable = loading || !overview;
  const kpis = overview?.kpis || {
    totalStudents: 0,
    activeStudents: 0,
    inactiveStudents: 0,
    pendingApplications: 0,
    activeCohorts: 0,
    availableInstructors: 0,
    totalCourses: 0,
    attendanceRatePct: 0,
    courseCompletionRatePct: 0,
    pendingAssignments: 0,
    atRiskCount: 0,
    pendingCertificates: 0,
  };

  const breakdown = overview?.programmeBreakdown || { HCA: 0, PCA: 0, SCA_I: 0, SCA_II: 0 };
  const totalEnrolled = Math.max(
    1,
    breakdown.HCA + breakdown.PCA + breakdown.SCA_I + breakdown.SCA_II
  );

  // Donut segments (radius = 44, circumference = 276.46)
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const segmentKeys: ProgrammeCode[] = ["HCA", "PCA", "SCA_I", "SCA_II"];
  let cumulativeOffset = 0;

  return (
    <div className="space-y-6 font-sans">
      {/* Header Row matching reference */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-extrabold text-[#212E61] tracking-tight">
            Welcome, {shortGreetingName}!
          </h1>
          <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
            Here is your academy overview across programmes, learners, classes, and certificates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <span className="inline-flex items-center gap-2 h-10 px-3.5 rounded-xl bg-white border border-[#E6EAF0] text-xs font-semibold text-[#212E61] tabular-nums">
            <Calendar size={14} className="text-[#86602B]" />
            <span>{todayLabel}</span>
          </span>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-2 h-10 px-3.5 rounded-xl bg-white border border-[#E6EAF0] hover:bg-[#F7F8FA] text-xs font-bold text-[#212E61] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw size={14} className={loading ? "animate-spin text-[#86602B]" : "text-[#86602B]"} />
              <span>{loading ? "Loading..." : "Refresh"}</span>
            </button>
          )}
          <Button
            type="button"
            variant="gold"
            onClick={() => onNavigate("/reports")}
            className="h-10 px-4 rounded-xl text-xs font-bold gap-2 whitespace-nowrap shrink-0"
          >
            <span>View Detailed Reports</span>
            <ArrowRight size={14} />
          </Button>
        </div>
      </div>

      {/* 6 Signature KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 tabular-nums">
        <button
          type="button"
          onClick={() => onNavigate("/students")}
          className="text-left rounded-2xl bg-[#212E61] text-white p-4.5 flex flex-col justify-between gap-3 hover:opacity-95 transition cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <div className="w-9 h-9 rounded-xl bg-white/10 text-[#CEA663] flex items-center justify-center">
              <GraduationCap size={18} />
            </div>
            <span className="text-[11px] font-semibold text-[#A3C7CF]">
              {kpisUnavailable ? "—" : `${kpis.activeStudents} active`}
            </span>
          </div>
          <div>
            <p className="text-2xl font-extrabold text-white">
              {kpisUnavailable ? "—" : kpis.totalStudents}
            </p>
            <p className="text-xs font-medium text-white/80 mt-0.5">Students &amp; Staff</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("/cohorts")}
          className="text-left rounded-2xl bg-[#CEA663] text-[#212E61] p-4.5 flex flex-col justify-between gap-3 hover:opacity-95 transition cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <div className="w-9 h-9 rounded-xl bg-[#212E61]/10 text-[#212E61] flex items-center justify-center">
              <Layers size={18} />
            </div>
            <span className="text-[11px] font-bold text-[#212E61]/80">
              {kpisUnavailable ? "—" : `${kpis.pendingApplications} new apps`}
            </span>
          </div>
          <div>
            <p className="text-2xl font-extrabold text-[#212E61]">
              {kpisUnavailable ? "—" : kpis.activeCohorts}
            </p>
            <p className="text-xs font-semibold text-[#212E61]/85 mt-0.5">Active Cohorts</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("/instructors")}
          className="text-left rounded-2xl bg-[#A3C7CF] text-[#212E61] p-4.5 flex flex-col justify-between gap-3 hover:opacity-95 transition cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <div className="w-9 h-9 rounded-xl bg-[#212E61]/10 text-[#212E61] flex items-center justify-center">
              <Users size={18} />
            </div>
            <span className="text-[11px] font-bold text-[#212E61]/80">
              {kpisUnavailable ? "—" : `${kpis.totalCourses} courses`}
            </span>
          </div>
          <div>
            <p className="text-2xl font-extrabold text-[#212E61]">
              {kpisUnavailable ? "—" : kpis.availableInstructors}
            </p>
            <p className="text-xs font-semibold text-[#212E61]/85 mt-0.5">Instructors</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("/courses")}
          className="text-left rounded-2xl bg-[#212E61] text-white p-4.5 flex flex-col justify-between gap-3 hover:opacity-95 transition cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <div className="w-9 h-9 rounded-xl bg-white/10 text-[#CEA663] flex items-center justify-center">
              <CheckCircle2 size={18} />
            </div>
            <span className="text-[11px] font-semibold text-[#A3C7CF]">Progress</span>
          </div>
          <div>
            <p className="text-2xl font-extrabold text-white">
              {kpisUnavailable || kpis.courseCompletionRatePct === null
                ? "—"
                : `${kpis.courseCompletionRatePct}%`}
            </p>
            <p className="text-xs font-medium text-white/80 mt-0.5">Course Completion</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("/attendance")}
          className="text-left rounded-2xl bg-[#CEA663] text-[#212E61] p-4.5 flex flex-col justify-between gap-3 hover:opacity-95 transition cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <div className="w-9 h-9 rounded-xl bg-[#212E61]/10 text-[#212E61] flex items-center justify-center">
              <Calendar size={18} />
            </div>
            <span className="text-[11px] font-bold text-[#212E61]/80">Sessions</span>
          </div>
          <div>
            <p className="text-2xl font-extrabold text-[#212E61]">
              {kpisUnavailable || kpis.attendanceRatePct === null
                ? "—"
                : `${kpis.attendanceRatePct}%`}
            </p>
            <p className="text-xs font-semibold text-[#212E61]/85 mt-0.5">Attendance Rate</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("/assessments")}
          className="text-left rounded-2xl bg-[#A3C7CF] text-[#212E61] p-4.5 flex flex-col justify-between gap-3 hover:opacity-95 transition cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <div className="w-9 h-9 rounded-xl bg-[#212E61]/10 text-[#212E61] flex items-center justify-center">
              <ClipboardList size={18} />
            </div>
            <span className="text-[11px] font-bold text-[#212E61]/80">
              {kpisUnavailable ? "—" : `${kpis.pendingCertificates} certs pending`}
            </span>
          </div>
          <div>
            <p className="text-2xl font-extrabold text-[#212E61]">
              {kpisUnavailable ? "—" : kpis.pendingAssignments}
            </p>
            <p className="text-xs font-semibold text-[#212E61]/85 mt-0.5">Pending Grading</p>
          </div>
        </button>
      </div>

      {/* Secondary Plain-Text Operational Strip */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs tabular-nums">
        <div className="flex flex-wrap items-center gap-4 text-[#475569]">
          <span>
            <strong className="text-[#212E61]">{kpisUnavailable ? "—" : kpis.activeStudents}</strong> Active Learners
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-[#212E61]">{kpisUnavailable ? "—" : kpis.inactiveStudents}</strong> Not Yet Started
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-[#212E61]">{kpisUnavailable ? "—" : kpis.pendingApplications}</strong> Admissions Pending Review
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-[#212E61]">{kpisUnavailable ? "—" : kpis.pendingCertificates}</strong> Certificates Pending Release
          </span>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("/admissions")}
          className="text-xs font-bold text-[#86602B] hover:underline cursor-pointer whitespace-nowrap"
        >
          Review New Applications &rarr;
        </button>
      </div>

      {/* Middle 3-Column Row: Enrollment Overview + Recent Enrollments + Class Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Enrollment Overview Donut */}
        <div className="lg:col-span-4 bg-white border border-[#E6EAF0] rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#212E61]">Enrolment by Rank</h2>
            <button
              type="button"
              onClick={() => onNavigate("/students")}
              className="text-xs font-bold text-[#212E61] hover:text-[#86602B] cursor-pointer whitespace-nowrap"
            >
              View All &rarr;
            </button>
          </div>

          <div className="flex items-center gap-5">
            <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 112 112" className="w-32 h-32 -rotate-90">
                <circle
                  cx="56"
                  cy="56"
                  r={radius}
                  fill="none"
                  stroke="#EEF2F6"
                  strokeWidth="16"
                />
                {segmentKeys.map((code) => {
                  const val = breakdown[code] || 0;
                  const len = (val / totalEnrolled) * circumference;
                  const segOffset = -cumulativeOffset;
                  cumulativeOffset += len;
                  if (val === 0) return null;
                  return (
                    <circle
                      key={code}
                      cx="56"
                      cy="56"
                      r={radius}
                      fill="none"
                      stroke={PROGRAMME_COLORS[code].stroke}
                      strokeWidth="16"
                      strokeDasharray={`${len} ${circumference - len}`}
                      strokeDashoffset={segOffset}
                    />
                  );
                })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center tabular-nums">
                <span className="text-xl font-extrabold text-[#212E61]">{kpisUnavailable ? "—" : kpis.totalStudents}</span>
                <span className="text-[10px] font-semibold text-[#667085]">Learners</span>
              </div>
            </div>

            <div className="flex-1 space-y-2 text-xs tabular-nums">
              {segmentKeys.map((code) => {
                const count = breakdown[code] || 0;
                const pct = Math.round((count / totalEnrolled) * 100);
                return (
                  <div key={code} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: PROGRAMME_COLORS[code].dot }}
                      />
                      <span className="font-semibold text-[#263044] truncate">
                        {code.replace("_", " ")}
                      </span>
                    </div>
                    <span className="font-bold text-[#212E61]">
                      {count} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="text-xs text-[#667085]">
            Students start at their approved track. Progression rules remain configurable by management.
          </p>
        </div>

        {/* Recent Enrollments */}
        <div className="lg:col-span-4 bg-white border border-[#E6EAF0] rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#212E61]">Recent Enrolments</h2>
            <button
              type="button"
              onClick={() => onNavigate("/students")}
              className="text-xs font-bold text-[#212E61] hover:text-[#86602B] cursor-pointer whitespace-nowrap"
            >
              View All &rarr;
            </button>
          </div>

          {!overview?.recentEnrollments || overview.recentEnrollments.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#667085] space-y-2">
              <p>
                {loading
                  ? "Loading learners from database..."
                  : loadError
                  ? "Could not load recent enrolments right now."
                  : "No students or staff enrolled yet."}
              </p>
              {!loading && !loadError && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onNavigate("/admissions")}
                  className="h-9 px-3 rounded-xl text-xs font-bold"
                >
                  Add First Student
                </Button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[#E6EAF0]">
              {overview.recentEnrollments.slice(0, 4).map((learner) => (
                <button
                  key={learner.userId}
                  type="button"
                  onClick={() => onOpenLearnerPlan(learner.userId)}
                  className="w-full py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-left hover:bg-[#F7F8FA] rounded-lg px-1.5 transition cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-[#212E61] truncate">
                      {learner.fullName}
                    </p>
                    <p className="text-xs text-[#667085] truncate">
                      {learner.programmeCode.replace("_", " ")} &middot; {LIFECYCLE_STAGE_LABELS[learner.lifecycleStage]}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-[#065F46] tabular-nums shrink-0">
                    {learner.progressPct}%
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Class Schedule + Brand Showcase */}
        <div className="lg:col-span-4 bg-white border border-[#E6EAF0] rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#212E61]">Class Schedule</h2>
            <button
              type="button"
              onClick={() => onNavigate("/timetable")}
              className="text-xs font-bold text-[#212E61] hover:text-[#86602B] cursor-pointer whitespace-nowrap"
            >
              View All &rarr;
            </button>
          </div>

          {!overview?.upcomingSessions || overview.upcomingSessions.length === 0 ? (
            <p className="text-xs text-[#667085] py-4">
              No classes scheduled yet. Add live or practical classes in Class Timetable.
            </p>
          ) : (
            <div className="divide-y divide-[#E6EAF0]">
              {overview.upcomingSessions.slice(0, 3).map((ses) => (
                <div key={ses.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs tabular-nums">
                  <div className="min-w-0">
                    <p className="font-bold text-[#212E61] truncate">{ses.title}</p>
                    <p className="text-[#667085] truncate">
                      {ses.sessionDate} &middot; {ses.instructorName}
                    </p>
                  </div>
                  <span className="font-semibold text-[#86602B] whitespace-nowrap shrink-0">
                    {ses.startTime}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-xl bg-[#212E61] text-white p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#CEA663]">VACS Academy Standard</p>
              <p className="text-xs text-white/85 mt-0.5 leading-relaxed">
                Manage programmes, instructor schedules, and caregiver readiness.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("/courses")}
              className="h-9 px-3 rounded-lg bg-[#CEA663] text-[#212E61] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Courses &rarr;
            </button>
          </div>
        </div>
      </div>

      {/* Bottom 3-Column Row: Training Pathway Policy + At-Risk Students + Latest Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Training Pathways */}
        <div className="lg:col-span-5 bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#212E61]">Training Pathway Rules</h2>
            <button
              type="button"
              onClick={() => onNavigate("/pathways")}
              className="text-xs font-bold text-[#212E61] hover:text-[#86602B] cursor-pointer whitespace-nowrap"
            >
              Configure &rarr;
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
            {(["HCA", "PCA", "SCA_I", "SCA_II"] as ProgrammeCode[]).map((code) => {
              const p = overview?.policy?.programmes?.[code];
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => onNavigate("/pathways")}
                  className="p-3 rounded-xl bg-[#F7F8FA] hover:bg-[#EEF6F6] border border-[#E6EAF0] transition text-left cursor-pointer"
                >
                  <p className="text-xs font-extrabold text-[#212E61]">{code.replace("_", " ")}</p>
                  <p className="text-[11px] font-semibold text-[#475569] mt-0.5 truncate">
                    {p?.name || code}
                  </p>
                  <p className="text-[10px] text-[#86602B] font-bold mt-1 tabular-nums">
                    {p?.minFieldHours ?? 24}h field · {p?.minAssessmentScorePct ?? 80}% pass
                  </p>
                </button>
              );
            })}
          </div>

          <p className="text-xs text-[#667085] leading-relaxed">
            HCA &amp; PCA apply within VACS supervision only. SCA I certifies external non-medical care. SCA II recognizes State Coordinator appointment &amp; executive award.
          </p>
        </div>

        {/* At-Risk Students */}
        <div className="lg:col-span-3 bg-white border border-[#E6EAF0] rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#212E61]">At-Risk Students</h2>
            <button
              type="button"
              onClick={() => onNavigate("/attendance")}
              className="text-xs font-bold text-[#212E61] hover:text-[#86602B] cursor-pointer whitespace-nowrap"
            >
              Review &rarr;
            </button>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#FEF2F2] text-[#B42318] flex items-center justify-center shrink-0">
              <AlertTriangle size={22} />
            </div>
            <div className="tabular-nums">
              <p className="text-2xl font-extrabold text-[#B42318]">
                {kpisUnavailable ? "—" : kpis.atRiskCount}
              </p>
              <p className="text-xs font-semibold text-[#475569]">Need Support</p>
            </div>
          </div>

          {overview?.atRiskStudents && overview.atRiskStudents.length > 0 ? (
            <div className="space-y-1.5 text-xs">
              {overview.atRiskStudents.slice(0, 2).map((s) => (
                <button
                  key={s.userId}
                  type="button"
                  onClick={() => onOpenLearnerPlan(s.userId)}
                  className="w-full text-left p-2 rounded-lg bg-[#FEF2F2]/60 hover:bg-[#FEF2F2] transition cursor-pointer"
                >
                  <p className="font-bold text-[#212E61] truncate">{s.fullName}</p>
                  <p className="text-[#B42318] truncate">{s.reasons.join(" · ")}</p>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#667085]">
              All active learners are on schedule with healthy attendance and submitted coursework.
            </p>
          )}
        </div>

        {/* Latest Activities */}
        <div className="lg:col-span-4 bg-white border border-[#E6EAF0] rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#212E61]">Latest Activities</h2>
            <button
              type="button"
              onClick={() => onNavigate("/audit")}
              className="text-xs font-bold text-[#212E61] hover:text-[#86602B] cursor-pointer whitespace-nowrap"
            >
              Audit History &rarr;
            </button>
          </div>

          {!overview?.latestActivities || overview.latestActivities.length === 0 ? (
            <p className="text-xs text-[#667085] py-4">
              No academy events recorded yet. Actions you take appear here immediately.
            </p>
          ) : (
            <div className="divide-y divide-[#E6EAF0]">
              {overview.latestActivities.slice(0, 4).map((act) => (
                <div key={act.id} className="py-2 first:pt-0 last:pb-0 text-xs">
                  <p className="font-semibold text-[#212E61]">{act.summary}</p>
                  <p className="text-[#667085] mt-0.5 tabular-nums">
                    {act.actorName} &middot; {new Date(act.occurredAtIso).toLocaleDateString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
