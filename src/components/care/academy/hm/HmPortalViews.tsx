import React, { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  GraduationCap,
  Layers,
  Mail,
  Megaphone,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import {
  createAcademyApplication,
  createAcademyAssignment,
  createAcademySession,
  createCohort,
  createInstructor,
  fetchAcademyAnnouncements,
  fetchAcademyApplications,
  fetchAcademyAssignments,
  fetchAcademyAttendance,
  fetchAcademyAuditLogs,
  fetchAcademyCourses,
  fetchAcademyMessages,
  fetchAcademyPolicySettings,
  fetchAcademySessions,
  fetchCohorts,
  fetchInstructors,
  gradeAcademySubmission,
  markAcademyAttendance,
  publishAcademyAnnouncement,
  reviewAcademyApplication,
  saveAcademyCourse,
  saveAcademyPolicySettings,
  sendAcademyMessage,
  transferGraduateToStaffOnboarding,
  type HmLearnerSummary,
  type HmOverviewPayload,
} from "../../../../lib/academyClientStore";
import {
  DEFAULT_ACADEMY_POLICY_SETTINGS,
  LIFECYCLE_STAGE_LABELS,
  type AcademyAnnouncement,
  type AcademyApplication,
  type AcademyAssignment,
  type AcademyAttendanceRecord,
  type AcademyAuditEntry,
  type AcademyCohort,
  type AcademyInstructor,
  type AcademyMessage,
  type AcademyPolicySettings,
  type AcademySession,
  type AcademySubmission,
  type ProgrammeCode,
} from "../../../../lib/academyFramework";
import { PACE_LABELS } from "../../../../lib/academyIndividualPlan";
import type { TieredAcademyCourse } from "../../../../lib/academyTieredCurriculum";
import { Button } from "../../../ui/Button";
import IndividualLearnerWorkspace from "../IndividualLearnerWorkspace";

// -------------------------------------------------------------------------
// 1. STUDENT MANAGEMENT & GRADUATE-TO-STAFF ONBOARDING TRANSFER
// -------------------------------------------------------------------------
export function HmStudentDirectoryView({
  user,
  overview,
  loading = false,
  loadError = null,
  onRefresh,
  initialSelectedLearnerId,
}: {
  user: any;
  overview: HmOverviewPayload | null;
  loading?: boolean;
  loadError?: string | null;
  onRefresh: () => void;
  initialSelectedLearnerId?: string | null;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedLearnerId || null);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"ALL" | "STUDENT" | "STAFF">("ALL");
  const [stageFilter, setStageFilter] = useState<string>("ALL");
  const [rankFilter, setRankFilter] = useState<string>("ALL");
  const [feedback, setFeedback] = useState<{ text: string; tone: "success" | "error" } | null>(null);
  const [transferringId, setTransferringId] = useState<string | null>(null);
  const [localTransfers, setLocalTransfers] = useState<
    Record<string, { applicationId: string; status: string }>
  >({});

  useEffect(() => {
    if (initialSelectedLearnerId) setSelectedId(initialSelectedLearnerId);
  }, [initialSelectedLearnerId]);

  if (selectedId) {
    return (
      <IndividualLearnerWorkspace
        learnerId={selectedId}
        actorUser={user}
        onBack={() => setSelectedId(null)}
        onUpdated={onRefresh}
      />
    );
  }

  const learners = overview?.learnersSummary || [];
  const totalStudentsOnly = learners.filter((l) => l.learnerType !== "STAFF").length;
  const totalStaffOnly = learners.filter((l) => l.learnerType === "STAFF").length;

  const filtered = learners.filter((l) => {
    const q = search.trim().toLowerCase();
    const matchesQ =
      !q ||
      l.fullName.toLowerCase().includes(q) ||
      (l.email || "").toLowerCase().includes(q) ||
      (l.staffRole || "").toLowerCase().includes(q) ||
      l.userId.toLowerCase().includes(q);
    const matchesType =
      typeFilter === "ALL" ||
      (typeFilter === "STAFF" ? l.learnerType === "STAFF" : l.learnerType !== "STAFF");
    const matchesStage = stageFilter === "ALL" || l.lifecycleStage === stageFilter;
    const matchesRank = rankFilter === "ALL" || l.programmeCode === rankFilter;
    return matchesQ && matchesType && matchesStage && matchesRank;
  });

  const formatStaffRoleLabel = (l: HmLearnerSummary) => {
    if (l.learnerType !== "STAFF") return "Academy Student";
    const r = String(l.staffRole || "STAFF").toUpperCase();
    if (r === "CAREGIVER") return "VACS Caregiver (Staff)";
    if (r === "RN") return "Registered Nurse (Staff)";
    if (r === "INSTRUCTOR" || r === "ACADEMY_INSTRUCTOR") return "Academy Instructor (Staff)";
    if (r === "HR") return "HR Officer (Staff)";
    if (r === "ADMIN" || r === "COORDINATOR") return "Coordinator / Admin (Staff)";
    if (r === "SUPERVISOR") return "Care Supervisor (Staff)";
    if (r === "HM" || r === "HEAD_MASTER") return "Head of Academy (Staff)";
    return `VACS Staff (${r})`;
  };

  const handleTransferToOnboarding = async (learner: HmLearnerSummary) => {
    setFeedback(null);
    setTransferringId(learner.userId);
    try {
      const roleHint = String(user?.role || "HM").toUpperCase();
      const res = await transferGraduateToStaffOnboarding(learner.userId, "CAREGIVER", roleHint);
      if (!res.ok || res.data?.success === false) {
        const errMsg =
          res.data?.error ||
          (res.data as any)?.message ||
          `Could not send ${learner.fullName} to HR Staff Onboarding (HTTP ${res.status || "error"}).`;
        setFeedback({ text: errMsg, tone: "error" });
      } else {
        const appId = res.data?.applicationId || "";
        const status = res.data?.status || "PENDING_REVIEW";
        setLocalTransfers((prev) => ({
          ...prev,
          [learner.userId]: { applicationId: appId, status },
        }));
        setFeedback({
          text:
            res.data?.message ||
            `${learner.fullName} sent to HR Staff Onboarding${appId ? ` (Ref: ${appId})` : ""}.`,
          tone: "success",
        });
        onRefresh();
      }
    } catch (err: any) {
      setFeedback({
        text: err?.message || "Could not reach the server to transfer this learner.",
        tone: "error",
      });
    } finally {
      setTransferringId(null);
    }
  };

  return (
    <div className="space-y-5 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">
            Student &amp; Staff Training Directory
          </h1>
          <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
            View all Academy Students and VACS Staff from the database. Track Student, Graduate, Certificate Holder, and Active Staff status.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-white border border-[#E6EAF0] hover:bg-[#F7F8FA] text-xs font-bold text-[#212E61] cursor-pointer disabled:opacity-60"
        >
          <RefreshCw size={14} className={loading ? "animate-spin text-[#86602B]" : "text-[#86602B]"} />
          <span>{loading ? "Refreshing..." : "Refresh Directory"}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
        <button
          type="button"
          onClick={() => setTypeFilter("ALL")}
          className={`text-left rounded-2xl border p-4 transition cursor-pointer ${
            typeFilter === "ALL"
              ? "bg-[#212E61] text-white border-[#212E61]"
              : "bg-white text-[#212E61] border-[#E6EAF0] hover:bg-[#F7F8FA]"
          }`}
        >
          <p className={`text-xs font-semibold ${typeFilter === "ALL" ? "text-white/80" : "text-[#667085]"}`}>
            All Students &amp; Staff
          </p>
          <p className="text-2xl font-extrabold mt-1">{(loading || !overview) && learners.length === 0 ? "—" : learners.length}</p>
        </button>
        <button
          type="button"
          onClick={() => setTypeFilter("STUDENT")}
          className={`text-left rounded-2xl border p-4 transition cursor-pointer ${
            typeFilter === "STUDENT"
              ? "bg-[#212E61] text-white border-[#212E61]"
              : "bg-white text-[#212E61] border-[#E6EAF0] hover:bg-[#F7F8FA]"
          }`}
        >
          <p className={`text-xs font-semibold ${typeFilter === "STUDENT" ? "text-white/80" : "text-[#667085]"}`}>
            Academy Students
          </p>
          <p className="text-2xl font-extrabold mt-1">{(loading || !overview) && learners.length === 0 ? "—" : totalStudentsOnly}</p>
        </button>
        <button
          type="button"
          onClick={() => setTypeFilter("STAFF")}
          className={`text-left rounded-2xl border p-4 transition cursor-pointer ${
            typeFilter === "STAFF"
              ? "bg-[#212E61] text-white border-[#212E61]"
              : "bg-white text-[#212E61] border-[#E6EAF0] hover:bg-[#F7F8FA]"
          }`}
        >
          <p className={`text-xs font-semibold ${typeFilter === "STAFF" ? "text-white/80" : "text-[#667085]"}`}>
            VACS Staff Members
          </p>
          <p className="text-2xl font-extrabold mt-1">{(loading || !overview) && learners.length === 0 ? "—" : totalStaffOnly}</p>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            feedback.tone === "error"
              ? "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]"
              : "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-bold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search size={15} className="absolute left-3 top-3 text-[#667085]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, role, or ID..."
            className="w-full h-10 pl-9 pr-3 border border-[#E6EAF0] rounded-xl text-xs focus:outline-none focus:border-[#212E61]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as any)}
            className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-semibold text-[#212E61]"
          >
            <option value="ALL">All Students &amp; Staff</option>
            <option value="STUDENT">Students Only</option>
            <option value="STAFF">Staff Only</option>
          </select>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-semibold text-[#212E61]"
          >
            <option value="ALL">All Stages</option>
            <option value="STUDENT">Student (In Training)</option>
            <option value="TRAINING_GRADUATE">Training Graduate</option>
            <option value="CERTIFICATE_HOLDER">Certificate Holder</option>
            <option value="ACTIVE_VACS_STAFF">Active VACS Staff</option>
          </select>

          <select
            value={rankFilter}
            onChange={(e) => setRankFilter(e.target.value)}
            className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-semibold text-[#212E61]"
          >
            <option value="ALL">All Programmes</option>
            <option value="HCA">HCA</option>
            <option value="PCA">PCA</option>
            <option value="SCA_I">SCA I</option>
            <option value="SCA_II">SCA II</option>
          </select>
        </div>
      </div>

      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs tabular-nums">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E6EAF0] text-[#667085] font-semibold">
                <th className="p-4">Student / Staff</th>
                <th className="p-4">Programme &amp; Pace</th>
                <th className="p-4">Role / Stage</th>
                <th className="p-4">Progress &amp; Attendance</th>
                <th className="p-4">Verified Field Work</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6EAF0]">
              {loading && learners.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-[#667085]">
                    Loading students and staff from database...
                  </td>
                </tr>
              ) : loadError && learners.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-[#991B1B] font-semibold">
                    {loadError}
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-[#667085]">
                    No students or staff match your current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((l) => {
                  const localTx = localTransfers[l.userId];
                  const isTransferred = Boolean(l.onboardingTransferred || localTx);
                  const txAppId = l.onboardingApplicationId || localTx?.applicationId || "";
                  const txStatus = String(l.onboardingStatus || localTx?.status || "PENDING_REVIEW").replace(/_/g, " ");
                  return (
                  <tr key={l.userId} className="hover:bg-[#F7F8FA]/60">
                    <td className="p-4">
                      <p className="font-bold text-[#212E61] text-sm">{l.fullName}</p>
                      <p className="text-[#667085]">
                        {l.email || l.userId} &middot; Joined {l.dateJoined}
                      </p>
                    </td>
                    <td className="p-4">
                      <p className="font-bold text-[#263044]">{l.programmeCode.replace("_", " ")}</p>
                      <p className="text-[#667085]">{PACE_LABELS[l.learningPace] || l.learningPace}</p>
                    </td>
                    <td className="p-4">
                      <p className="font-bold text-[#212E61]">{formatStaffRoleLabel(l)}</p>
                      <p className="text-[#667085]">
                        {LIFECYCLE_STAGE_LABELS[l.lifecycleStage]}
                        {isTransferred ? ` · Sent to HR (${txStatus})` : ""}
                      </p>
                    </td>
                    <td className="p-4">
                      <p className="font-bold text-[#212E61]">{l.progressPct}% lessons</p>
                      <p className="text-[#667085]">
                        {l.attendancePct === null ? "No attendance yet" : `${l.attendancePct}% attendance`}
                      </p>
                    </td>
                    <td className="p-4">
                      <p className="font-bold text-[#065F46]">{l.verifiedFieldHours} hrs</p>
                      <p className="text-[#667085]">{l.verifiedShiftsCount} shifts</p>
                    </td>
                    <td className="p-4 text-right">
                      <div className="inline-flex items-center gap-2 flex-wrap justify-end">
                        <Button
                          type="button"
                          onClick={() => setSelectedId(l.userId)}
                          className="h-9 px-3 rounded-xl text-xs font-bold whitespace-nowrap"
                        >
                          Manage Learning Plan
                        </Button>
                        {l.lifecycleStage !== "ACTIVE_VACS_STAFF" && !isTransferred && (
                          <button
                            type="button"
                            disabled={transferringId === l.userId}
                            onClick={() => handleTransferToOnboarding(l)}
                            className="h-9 px-3 rounded-xl border border-[#CEA663] bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#86602B] font-bold whitespace-nowrap cursor-pointer disabled:opacity-60"
                          >
                            {transferringId === l.userId ? "Sending to HR..." : "Transfer to Staff Onboarding"}
                          </button>
                        )}
                        {l.lifecycleStage !== "ACTIVE_VACS_STAFF" && isTransferred && (
                          <span
                            title={txAppId ? `HR Onboarding Ref: ${txAppId}` : "Queued for HR review"}
                            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] font-bold whitespace-nowrap"
                          >
                            <CheckCircle2 size={14} />
                            <span>
                              Sent to HR{txAppId ? ` · ${txAppId}` : ""}
                            </span>
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------------------
// 2. ADMISSIONS & ENROLMENT
// -------------------------------------------------------------------------
export function HmAdmissionsView({ onRefresh }: { onRefresh: () => void }) {
  const [applications, setApplications] = useState<AcademyApplication[]>([]);
  const [cohorts, setCohorts] = useState<AcademyCohort[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<{ text: string; tone: "success" | "error" } | null>(null);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [stateLga, setStateLga] = useState("Imo State");
  const [programmeCode, setProgrammeCode] = useState<ProgrammeCode>("PCA");
  const [cohortId, setCohortId] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    const [appRes, cohRes] = await Promise.all([fetchAcademyApplications(), fetchCohorts()]);
    if (appRes.ok && appRes.data) {
      setApplications(appRes.data.applications || []);
    } else if (!appRes.ok) {
      setStatusMsg({
        text: (appRes.data as any)?.error || (appRes.data as any)?.message || "Could not load applications from database.",
        tone: "error",
      });
    }
    if (cohRes.ok && cohRes.data) setCohorts(cohRes.data.cohorts || []);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRegisterStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatusMsg(null);
    const res = await createAcademyApplication({
      fullName,
      email,
      phone,
      stateLga,
      programmeCode,
      cohortId: cohortId || null,
      autoEnroll: true,
    });
    setSubmitting(false);
    if (res.ok) {
      setFullName("");
      setEmail("");
      setPhone("");
      setStatusMsg({ text: "Student registered and enrolled on Student Track.", tone: "success" });
      await loadData();
      onRefresh();
    } else {
      setStatusMsg({
        text: (res.data as any)?.error || (res.data as any)?.message || "Could not register student.",
        tone: "error",
      });
    }
  };

  const handleReview = async (id: string, status: AcademyApplication["status"]) => {
    setStatusMsg(null);
    const res = await reviewAcademyApplication(id, { status });
    if (res.ok) {
      setStatusMsg({ text: `Application updated to ${status.replace(/_/g, " ")}.`, tone: "success" });
      await loadData();
      onRefresh();
    } else {
      setStatusMsg({
        text: (res.data as any)?.error || (res.data as any)?.message || "Could not update application status.",
        tone: "error",
      });
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">Admissions &amp; Enrolment</h1>
        <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
          Register new academy students or review incoming applications. Enrolment does not automatically hire a student as active VACS staff.
        </p>
      </div>

      {statusMsg && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            statusMsg.tone === "error"
              ? "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]"
              : "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]"
          }`}
        >
          <span>{statusMsg.text}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="text-xs font-bold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleRegisterStudent} className="lg:col-span-5 bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-bold text-[#212E61] flex items-center gap-2">
            <UserPlus size={18} className="text-[#CEA663]" /> Register &amp; Enrol Student
          </h2>
          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-bold text-[#212E61] mb-1">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full legal name"
                className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-[#212E61] mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl"
                />
              </div>
              <div>
                <label className="block font-bold text-[#212E61] mb-1">Phone</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-[#212E61] mb-1">Programme</label>
                <select
                  value={programmeCode}
                  onChange={(e) => setProgrammeCode(e.target.value as ProgrammeCode)}
                  className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl bg-white"
                >
                  <option value="PCA">PCA · Personal Care</option>
                  <option value="HCA">HCA · Home Care</option>
                  <option value="SCA_I">SCA I · Senior Care I</option>
                  <option value="SCA_II">SCA II · Coordinator Track</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-[#212E61] mb-1">State / Location</label>
                <input
                  type="text"
                  value={stateLga}
                  onChange={(e) => setStateLga(e.target.value)}
                  className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl"
                />
              </div>
            </div>
            <div>
              <label className="block font-bold text-[#212E61] mb-1">Optional Intake Cohort</label>
              <select
                value={cohortId}
                onChange={(e) => setCohortId(e.target.value)}
                className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl bg-white"
              >
                <option value="">Individual Pace (No Cohort)</option>
                {cohorts.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.programmeCode})</option>
                ))}
              </select>
            </div>
          </div>
          <Button type="submit" disabled={submitting} className="w-full h-10 rounded-xl text-xs font-bold">
            {submitting ? "Enrolling..." : "Enrol Student"}
          </Button>
        </form>

        <div className="lg:col-span-7 bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#F7F8FA] border-b border-[#E6EAF0] font-bold text-sm text-[#212E61]">
            Admissions Queue ({applications.length})
          </div>
          {loading ? (
            <p className="p-6 text-xs text-[#667085]">Loading applications...</p>
          ) : applications.length === 0 ? (
            <p className="p-8 text-center text-xs text-[#667085]">No pending admissions applications.</p>
          ) : (
            <div className="divide-y divide-[#E6EAF0]">
              {applications.map((app) => (
                <div key={app.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-bold text-[#212E61] text-sm">{app.fullName}</p>
                    <p className="text-[#667085]">
                      {app.email} &middot; {app.programmeCode.replace("_", " ")} &middot; Status:{" "}
                      <strong className="text-[#212E61]">{app.status}</strong>
                    </p>
                  </div>
                  {(app.status === "PENDING" || app.status === "UNDER_REVIEW") && (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        onClick={() => handleReview(app.id, "ENROLLED")}
                        className="h-9 px-3 rounded-xl text-xs font-bold"
                      >
                        Approve &amp; Enrol
                      </Button>
                      <button
                        type="button"
                        onClick={() => handleReview(app.id, "DECLINED")}
                        className="h-9 px-3 rounded-xl border border-[#FCA5A5] text-[#B42318] font-bold cursor-pointer"
                      >
                        Decline
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------------------
// 3. COHORTS & CLASSES
// -------------------------------------------------------------------------
export function HmCohortsView({ onRefresh }: { onRefresh: () => void }) {
  const [cohorts, setCohorts] = useState<AcademyCohort[]>([]);
  const [instructors, setInstructors] = useState<AcademyInstructor[]>([]);
  const [name, setName] = useState("");
  const [programmeCode, setProgrammeCode] = useState<ProgrammeCode>("PCA");
  const [instructorName, setInstructorName] = useState("");
  const [startDateIso, setStartDateIso] = useState(new Date().toISOString().slice(0, 10));
  const [endDateIso, setEndDateIso] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const [cohortRes, instRes] = await Promise.all([fetchCohorts(), fetchInstructors()]);
    if (cohortRes.ok && cohortRes.data) {
      setCohorts(cohortRes.data.cohorts || []);
    } else if (!cohortRes.ok) {
      setMsg((cohortRes.data as any)?.error || (cohortRes.data as any)?.message || "Could not load cohorts from database.");
    }
    if (instRes.ok && instRes.data) {
      const list = instRes.data.instructors || [];
      setInstructors(list);
      if (!instructorName && list[0]?.fullName) {
        setInstructorName(list[0].fullName);
      }
    }
  };
  useEffect(() => { load(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await createCohort({ name, programmeCode, instructorName, startDateIso, endDateIso });
    if (res.ok) {
      setName("");
      setMsg("Training cohort created.");
      await load();
      onRefresh();
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">Cohorts &amp; Training Groups</h1>
        <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
          Group learners optionally by intake batch while keeping individual learning pace controls intact.
        </p>
      </div>
      {msg && <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-semibold text-[#065F46]">{msg}</div>}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleCreate} className="lg:col-span-4 bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3 text-xs">
          <h2 className="text-base font-bold text-[#212E61]">Create Cohort</h2>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Cohort Name</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Owerri Q1 PCA Intake" className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl" />
          </div>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Programme</label>
            <select value={programmeCode} onChange={(e) => setProgrammeCode(e.target.value as ProgrammeCode)} className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl bg-white">
              <option value="PCA">PCA</option>
              <option value="HCA">HCA</option>
              <option value="SCA_I">SCA I</option>
              <option value="SCA_II">SCA II</option>
            </select>
          </div>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Lead Instructor</label>
            <input
              list="hm-cohorts-instructors-list"
              value={instructorName}
              onChange={(e) => setInstructorName(e.target.value)}
              placeholder="Select or enter instructor name"
              className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl"
            />
            <datalist id="hm-cohorts-instructors-list">
              {instructors.map((inst) => (
                <option key={inst.id} value={inst.fullName} />
              ))}
            </datalist>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#212E61] mb-1">Start Date</label>
              <input type="date" value={startDateIso} onChange={(e) => setStartDateIso(e.target.value)} className="w-full h-10 px-2 border border-[#E6EAF0] rounded-xl" />
            </div>
            <div>
              <label className="block font-bold text-[#212E61] mb-1">End Date</label>
              <input type="date" value={endDateIso} onChange={(e) => setEndDateIso(e.target.value)} className="w-full h-10 px-2 border border-[#E6EAF0] rounded-xl" />
            </div>
          </div>
          <Button type="submit" className="w-full h-10 rounded-xl text-xs font-bold">Save Cohort</Button>
        </form>

        <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {cohorts.map((c) => (
            <div key={c.id} className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#86602B]">{c.programmeCode.replace("_", " ")}</span>
                <span className="font-bold text-[#065F46]">{c.status}</span>
              </div>
              <h3 className="text-base font-bold text-[#212E61]">{c.name}</h3>
              <p className="text-[#667085]">Instructor: {c.instructorName}</p>
              <p className="text-[#667085] tabular-nums">Starts {c.startDateIso}{c.endDateIso ? ` · Ends ${c.endDateIso}` : ""}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------------------
// 4. COURSES & CURRICULUM
// -------------------------------------------------------------------------
export function HmCoursesView({ onRefresh }: { onRefresh: () => void }) {
  const [courses, setCourses] = useState<TieredAcademyCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [levelFilter, setLevelFilter] = useState<string>("ALL");
  const [title, setTitle] = useState("");
  const [tierId, setTierId] = useState<"TIER_1" | "TIER_2" | "TIER_3" | "TIER_4">("TIER_1");
  const [summary, setSummary] = useState("");
  const [content, setContent] = useState("");
  const [durationMins, setDurationMins] = useState(25);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetchAcademyCourses();
      if (res.ok && res.data) {
        setCourses(res.data.courses || []);
      } else {
        setLoadError("Could not load curriculum modules from the database.");
      }
    } catch {
      setLoadError("Could not reach the Academy course service.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const filteredCourses = useMemo(() => {
    return courses.filter((c) => {
      if (levelFilter !== "ALL" && String(c.tierNumber) !== levelFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          String(c.title || "").toLowerCase().includes(q) ||
          String(c.summary || "").toLowerCase().includes(q) ||
          String(c.requiredRankLabel || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [courses, levelFilter, searchQuery]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoadError(null);
    const res = await saveAcademyCourse({ title, tierId, summary, content, durationMins });
    if (res.ok) {
      setTitle("");
      setSummary("");
      setContent("");
      setMsg("Course module saved and published to the curriculum.");
      await load();
      onRefresh();
    } else {
      setLoadError("Could not publish course module. Please try again.");
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">Courses &amp; Curriculum</h1>
        <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
          Manage weekly study subjects and add live VACS caregiver modules across PCA, HCA, SCA I, and SCA II.
        </p>
      </div>
      {loadError && (
        <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-semibold text-[#991B1B] flex flex-wrap items-center justify-between gap-3">
          <span>{loadError}</span>
          <Button type="button" variant="outline" onClick={load} className="h-9 px-3 rounded-lg text-xs border-[#FECACA] bg-white text-[#991B1B]">
            Retry
          </Button>
        </div>
      )}
      {msg && <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-semibold text-[#065F46]">{msg}</div>}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <form onSubmit={handleSave} className="lg:col-span-4 bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3 text-xs">
          <h2 className="text-base font-bold text-[#212E61]">Add Course Module</h2>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Module Title</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Safe Dementia Home Walks" className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#212E61] mb-1">Track Level</label>
              <select value={tierId} onChange={(e) => setTierId(e.target.value as any)} className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl bg-white">
                <option value="TIER_1">Level 1 · PCA</option>
                <option value="TIER_2">Level 2 · HCA</option>
                <option value="TIER_3">Level 3 · SCA I</option>
                <option value="TIER_4">Level 4 · SCA II</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-[#212E61] mb-1">Minutes</label>
              <input type="number" min={5} value={durationMins} onChange={(e) => setDurationMins(Number(e.target.value))} className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl" />
            </div>
          </div>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Short Summary</label>
            <input value={summary} onChange={(e) => setSummary(e.target.value)} className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl" />
          </div>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Lesson Notes</label>
            <textarea rows={3} value={content} onChange={(e) => setContent(e.target.value)} className="w-full p-3 border border-[#E6EAF0] rounded-xl" />
          </div>
          <Button type="submit" className="w-full h-10 rounded-xl text-xs font-bold">Publish Module</Button>
        </form>

        <div className="lg:col-span-8 bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[#E6EAF0] flex flex-wrap items-center justify-between gap-2.5 bg-[#F7F8FA]">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search course title, topic, or rank..."
                className="h-9 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs text-[#263044] min-w-[190px] flex-1 max-w-xs"
              />
              <select
                aria-label="Filter courses by level"
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value)}
                className="h-9 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs font-semibold text-[#212E61]"
              >
                <option value="ALL">All Levels ({courses.length})</option>
                <option value="1">Level 1 · PCA</option>
                <option value="2">Level 2 · HCA</option>
                <option value="3">Level 3 · SCA I</option>
                <option value="4">Level 4 · SCA II</option>
              </select>
            </div>
            <span className="text-xs font-semibold text-[#667085] tabular-nums whitespace-nowrap">
              Showing {filteredCourses.length} of {courses.length}
            </span>
          </div>

          {loading ? (
            <div className="p-8 text-center text-xs text-[#667085]">Loading live curriculum modules...</div>
          ) : filteredCourses.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#667085]">
              {courses.length === 0
                ? "No curriculum modules published yet. Use the form on the left to add your first module."
                : "No modules match your search or level filter."}
            </div>
          ) : (
            <div className="divide-y divide-[#E6EAF0]">
              {filteredCourses.map((c) => (
                <div key={c.id} className="p-4 flex items-start justify-between gap-3 text-xs hover:bg-[#F9FAFB]">
                  <div>
                    <p className="font-bold text-[#86602B]">Level {c.tierNumber} · {c.requiredRankLabel}</p>
                    <h3 className="text-sm font-bold text-[#212E61] mt-0.5">{c.title}</h3>
                    <p className="text-[#475569] mt-1">{c.summary}</p>
                  </div>
                  <span className="font-semibold text-[#667085] whitespace-nowrap tabular-nums">{c.durationMins} mins</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------------------
// 5. TRAINING PATHWAYS (CONFIGURABLE ELIGIBILITY, NON-LINEAR)
// -------------------------------------------------------------------------
export function HmPathwaysView({ onRefresh }: { onRefresh: () => void }) {
  const [policy, setPolicy] = useState<AcademyPolicySettings>(DEFAULT_ACADEMY_POLICY_SETTINGS);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchAcademyPolicySettings().then((res) => {
      if (res.ok && res.data?.settings) setPolicy(res.data.settings);
    });
  }, []);

  const updateRule = (code: ProgrammeCode, field: string, value: any) => {
    setPolicy((prev) => ({
      ...prev,
      programmes: {
        ...prev.programmes,
        [code]: {
          ...prev.programmes[code],
          [field]: value,
        },
      },
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setMsg(null);
    const res = await saveAcademyPolicySettings(policy);
    setSaving(false);
    if (res.ok) {
      setMsg("Programme eligibility rules saved.");
      onRefresh();
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">
            Training Pathways &amp; Certificate Rules
          </h1>
          <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
            Adjust exam pass marks, attendance rates, and field service hours per rank without forcing a rigid step-by-step order.
          </p>
        </div>
        <Button type="button" onClick={handleSave} disabled={saving} className="h-10 px-4 rounded-xl text-xs font-bold">
          {saving ? "Saving..." : "Save Pathway Rules"}
        </Button>
      </div>
      {msg && <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-semibold text-[#065F46]">{msg}</div>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 tabular-nums">
        {(["HCA", "PCA", "SCA_I", "SCA_II"] as ProgrammeCode[]).map((code) => {
          const r = policy.programmes[code];
          return (
            <div key={code} className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#212E61]">{r.shortName} · {r.name}</h2>
                  <p className="text-[#86602B] font-semibold mt-0.5">{r.scopeLabel}</p>
                </div>
              </div>
              <p className="text-[#475569]">{r.restrictionNotice}</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div>
                  <label className="block font-bold text-[#212E61] mb-1">Exam Pass %</label>
                  <input
                    type="number"
                    value={r.minAssessmentScorePct}
                    onChange={(e) => updateRule(code, "minAssessmentScorePct", Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 border border-[#E6EAF0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#212E61] mb-1">Attendance %</label>
                  <input
                    type="number"
                    value={r.minAttendancePct}
                    onChange={(e) => updateRule(code, "minAttendancePct", Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 border border-[#E6EAF0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#212E61] mb-1">Field Hours</label>
                  <input
                    type="number"
                    value={r.minFieldHours}
                    onChange={(e) => updateRule(code, "minFieldHours", Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 border border-[#E6EAF0] rounded-lg"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// -------------------------------------------------------------------------
// 6. INSTRUCTOR MANAGEMENT
// -------------------------------------------------------------------------
export function HmInstructorsView({ onRefresh }: { onRefresh: () => void }) {
  const [instructors, setInstructors] = useState<AcademyInstructor[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [specialty, setSpecialty] = useState("Personal Care & Safety");
  const [rankTitle, setRankTitle] = useState("Academy Instructor");

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetchInstructors();
      if (res.ok && res.data) {
        setInstructors(res.data.instructors || []);
      } else if (!res.ok) {
        setMsg((res.data as any)?.error || (res.data as any)?.message || "Could not load instructors from database.");
      }
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    const res = await createInstructor({ fullName, email, specialty, rankTitle });
    setSaving(false);
    if (res.ok) {
      setFullName("");
      setEmail("");
      setMsg("Instructor added and saved to the directory.");
      await load();
      onRefresh();
    } else {
      setMsg((res.data as any)?.error || "Could not add instructor.");
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">Instructor Management</h1>
          <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
            Add trainers and assign supervisors for classroom lessons, practical skills labs, and oral reviews.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-white border border-[#E6EAF0] hover:bg-[#F7F8FA] text-xs font-bold text-[#212E61] cursor-pointer disabled:opacity-60"
        >
          <RefreshCw size={14} className={loading ? "animate-spin text-[#86602B]" : "text-[#86602B]"} />
          <span>{loading ? "Loading..." : "Refresh"}</span>
        </button>
      </div>
      {msg && (
        <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-semibold text-[#065F46]">
          {msg}
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleAdd} className="lg:col-span-4 bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3 text-xs">
          <h2 className="text-base font-bold text-[#212E61]">Add Instructor</h2>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Full Name</label>
            <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl" />
          </div>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl" />
          </div>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Specialty</label>
            <input value={specialty} onChange={(e) => setSpecialty(e.target.value)} className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl" />
          </div>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Role Title</label>
            <input value={rankTitle} onChange={(e) => setRankTitle(e.target.value)} className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl" />
          </div>
          <Button type="submit" disabled={saving} className="w-full h-10 rounded-xl text-xs font-bold">
            {saving ? "Saving..." : "Add Instructor"}
          </Button>
        </form>
        <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {loading && instructors.length === 0 ? (
            <div className="col-span-full bg-white border border-[#E6EAF0] rounded-2xl p-8 text-center text-xs text-[#667085]">
              Loading instructors from database...
            </div>
          ) : instructors.length === 0 ? (
            <div className="col-span-full bg-white border border-[#E6EAF0] rounded-2xl p-8 text-center text-xs text-[#667085]">
              No instructors or supervisors found yet.
            </div>
          ) : (
            instructors.map((inst) => (
              <div key={inst.id} className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#065F46]">{inst.status}</span>
                  <span className="text-[#86602B] font-semibold">{inst.rankTitle || "Instructor"}</span>
                </div>
                <h3 className="text-base font-bold text-[#212E61]">{inst.fullName}</h3>
                <p className="text-[#475569]">{inst.specialty}</p>
                <p className="text-[#667085]">{inst.email}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------------------
// 7. CLASS TIMETABLE
// -------------------------------------------------------------------------
export function HmTimetableView({ onRefresh }: { onRefresh: () => void }) {
  const [sessions, setSessions] = useState<AcademySession[]>([]);
  const [instructors, setInstructors] = useState<AcademyInstructor[]>([]);
  const [title, setTitle] = useState("");
  const [programmeCode, setProgrammeCode] = useState<ProgrammeCode>("PCA");
  const [sessionDate, setSessionDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState("10:00 AM");
  const [endTime, setEndTime] = useState("12:00 PM");
  const [format, setFormat] = useState<AcademySession["format"]>("INSTRUCTOR_LED");
  const [instructorName, setInstructorName] = useState("");
  const [locationOrLink, setLocationOrLink] = useState("Training Hub / Live Session");

  const load = async () => {
    const [sessRes, instRes] = await Promise.all([fetchAcademySessions(), fetchInstructors()]);
    if (sessRes.ok && sessRes.data) setSessions(sessRes.data.sessions || []);
    if (instRes.ok && instRes.data) {
      const list = instRes.data.instructors || [];
      setInstructors(list);
      if (!instructorName && list[0]?.fullName) {
        setInstructorName(list[0].fullName);
      }
    }
  };
  useEffect(() => { load(); }, []);

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await createAcademySession({
      title,
      programmeCode,
      sessionDate,
      startTime,
      endTime,
      format,
      instructorName,
      locationOrLink,
    });
    if (res.ok) {
      setTitle("");
      await load();
      onRefresh();
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">Class Timetable</h1>
        <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
          Schedule live classes, recorded modules, or hands-on lab sessions.
        </p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleSchedule} className="lg:col-span-4 bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3 text-xs">
          <h2 className="text-base font-bold text-[#212E61]">Schedule Class</h2>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Class Title</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Safe Transfers Lab" className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#212E61] mb-1">Programme</label>
              <select value={programmeCode} onChange={(e) => setProgrammeCode(e.target.value as ProgrammeCode)} className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl bg-white">
                <option value="PCA">PCA</option>
                <option value="HCA">HCA</option>
                <option value="SCA_I">SCA I</option>
                <option value="SCA_II">SCA II</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-[#212E61] mb-1">Format</label>
              <select value={format} onChange={(e) => setFormat(e.target.value as any)} className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl bg-white">
                <option value="INSTRUCTOR_LED">In-Person Lab</option>
                <option value="LIVE">Live Online</option>
                <option value="RECORDED">Recorded</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block font-bold text-[#212E61] mb-1">Date</label>
              <input type="date" value={sessionDate} onChange={(e) => setSessionDate(e.target.value)} className="w-full min-h-[42px] px-3 border border-[#E6EAF0] rounded-xl" />
            </div>
            <div>
              <label className="block font-bold text-[#212E61] mb-1">Start</label>
              <input value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-full min-h-[42px] px-3 border border-[#E6EAF0] rounded-xl" />
            </div>
            <div>
              <label className="block font-bold text-[#212E61] mb-1">End</label>
              <input value={endTime} onChange={(e) => setEndTime(e.target.value)} className="w-full min-h-[42px] px-3 border border-[#E6EAF0] rounded-xl" />
            </div>
          </div>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Instructor</label>
            <input
              list="hm-timetable-instructors-list"
              value={instructorName}
              onChange={(e) => setInstructorName(e.target.value)}
              placeholder="Select or enter instructor name"
              className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl"
            />
            <datalist id="hm-timetable-instructors-list">
              {instructors.map((inst) => (
                <option key={inst.id} value={inst.fullName} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Location or Video Link</label>
            <input value={locationOrLink} onChange={(e) => setLocationOrLink(e.target.value)} className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl" />
          </div>
          <Button type="submit" className="w-full h-10 rounded-xl text-xs font-bold">Add to Timetable</Button>
        </form>

        <div className="lg:col-span-8 bg-white border border-[#E6EAF0] rounded-2xl divide-y divide-[#E6EAF0] tabular-nums">
          {sessions.map((s) => (
            <div key={s.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <p className="font-bold text-[#86602B]">{s.programmeCode.replace("_", " ")} &middot; {s.format.replace("_", " ")}</p>
                <h3 className="text-sm font-bold text-[#212E61] mt-0.5">{s.title}</h3>
                <p className="text-[#667085] mt-0.5">{s.instructorName} &middot; {s.locationOrLink}</p>
              </div>
              <div className="text-right">
                <p className="font-bold text-[#212E61]">{s.sessionDate}</p>
                <p className="text-[#667085]">{s.startTime} – {s.endTime}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------------------
// 8. ATTENDANCE REGISTER
// -------------------------------------------------------------------------
export function HmAttendanceView({
  overview,
  onRefresh,
}: {
  overview: HmOverviewPayload | null;
  onRefresh: () => void;
}) {
  const [sessions, setSessions] = useState<AcademySession[]>([]);
  const [records, setRecords] = useState<AcademyAttendanceRecord[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const [sesRes, attRes] = await Promise.all([fetchAcademySessions(), fetchAcademyAttendance()]);
    if (sesRes.ok && sesRes.data) {
      const list = sesRes.data.sessions || [];
      setSessions(list);
      if (!selectedSessionId && list[0]) setSelectedSessionId(list[0].id);
    }
    if (attRes.ok && attRes.data) setRecords(attRes.data.attendance || []);
  };

  useEffect(() => { load(); }, []);

  const currentSession = sessions.find((s) => s.id === selectedSessionId) || sessions[0];
  const learners = overview?.learnersSummary || [];

  const handleMark = async (learner: HmLearnerSummary, status: AcademyAttendanceRecord["status"]) => {
    if (!currentSession) return;
    const res = await markAcademyAttendance({
      sessionId: currentSession.id,
      sessionTitle: currentSession.title,
      sessionDate: currentSession.sessionDate,
      studentId: learner.userId,
      studentName: learner.fullName,
      programmeCode: learner.programmeCode,
      status,
    });
    if (res.ok) {
      setMsg(`Marked ${learner.fullName} as ${status}.`);
      await load();
      onRefresh();
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">Attendance Register</h1>
          <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
            Mark Present, Late, Absent, or Excused for each scheduled class session.
          </p>
        </div>
        <select
          value={selectedSessionId}
          onChange={(e) => setSelectedSessionId(e.target.value)}
          className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs font-bold text-[#212E61]"
        >
          {sessions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.sessionDate} · {s.title}
            </option>
          ))}
        </select>
      </div>

      {msg && <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-semibold text-[#065F46]">{msg}</div>}

      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs tabular-nums">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E6EAF0] text-[#667085] font-semibold">
                <th className="p-4">Student</th>
                <th className="p-4">Overall Rate</th>
                <th className="p-4">Session Status</th>
                <th className="p-4 text-right">Mark Attendance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6EAF0]">
              {learners.map((l) => {
                const existing = records.find(
                  (r) => r.studentId === l.userId && r.sessionId === currentSession?.id
                );
                return (
                  <tr key={l.userId}>
                    <td className="p-4">
                      <p className="font-bold text-[#212E61]">{l.fullName}</p>
                      <p className="text-[#667085]">{l.programmeCode.replace("_", " ")}</p>
                    </td>
                    <td className="p-4 font-bold text-[#212E61]">
                      {l.attendancePct === null ? "—" : `${l.attendancePct}%`}
                    </td>
                    <td className="p-4 font-semibold text-[#263044]">{existing?.status || "Not marked"}</td>
                    <td className="p-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {(["PRESENT", "LATE", "ABSENT", "EXCUSED"] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => handleMark(l, st)}
                            className={`h-8 px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                              existing?.status === st
                                ? "bg-[#212E61] text-white border-[#212E61]"
                                : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0] hover:bg-slate-200"
                            }`}
                          >
                            {st[0] + st.slice(1).toLowerCase()}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------------------
// 9. ASSIGNMENTS & GRADING
// -------------------------------------------------------------------------
export function HmAssignmentsView({ onRefresh }: { onRefresh: () => void }) {
  const [assignments, setAssignments] = useState<AcademyAssignment[]>([]);
  const [submissions, setSubmissions] = useState<AcademySubmission[]>([]);
  const [title, setTitle] = useState("");
  const [programmeCode, setProgrammeCode] = useState<ProgrammeCode>("PCA");
  const [dueDateIso, setDueDateIso] = useState(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  const [instructions, setInstructions] = useState("");
  const [gradingId, setGradingId] = useState<string | null>(null);
  const [gradeScore, setGradeScore] = useState(85);
  const [gradeFeedback, setGradeFeedback] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const res = await fetchAcademyAssignments();
    if (res.ok && res.data) {
      setAssignments(res.data.assignments || []);
      setSubmissions(res.data.submissions || []);
    }
  };
  useEffect(() => { load(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await createAcademyAssignment({ title, programmeCode, dueDateIso, instructions });
    if (res.ok) {
      setTitle("");
      setInstructions("");
      setMsg("Assignment published to students.");
      await load();
      onRefresh();
    }
  };

  const handleGrade = async (subId: string) => {
    const res = await gradeAcademySubmission(subId, { scorePct: gradeScore, instructorFeedback: gradeFeedback });
    if (res.ok) {
      setGradingId(null);
      setGradeFeedback("");
      setMsg("Submission graded and student notified.");
      await load();
      onRefresh();
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">Assignments &amp; Grading</h1>
        <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
          Create practical assignments, review student work, and publish scores with written feedback.
        </p>
      </div>
      {msg && <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-semibold text-[#065F46]">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleCreate} className="lg:col-span-4 bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3 text-xs">
          <h2 className="text-base font-bold text-[#212E61]">Create Assignment</h2>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Title</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#212E61] mb-1">Programme</label>
              <select value={programmeCode} onChange={(e) => setProgrammeCode(e.target.value as ProgrammeCode)} className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl bg-white">
                <option value="PCA">PCA</option>
                <option value="HCA">HCA</option>
                <option value="SCA_I">SCA I</option>
                <option value="SCA_II">SCA II</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-[#212E61] mb-1">Due Date</label>
              <input type="date" value={dueDateIso} onChange={(e) => setDueDateIso(e.target.value)} className="w-full h-10 px-2 border border-[#E6EAF0] rounded-xl" />
            </div>
          </div>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Instructions</label>
            <textarea required rows={3} value={instructions} onChange={(e) => setInstructions(e.target.value)} className="w-full p-3 border border-[#E6EAF0] rounded-xl" />
          </div>
          <Button type="submit" className="w-full h-10 rounded-xl text-xs font-bold">Publish Assignment</Button>
        </form>

        <div className="lg:col-span-8 space-y-5">
          <div className="bg-white border border-[#E6EAF0] rounded-2xl divide-y divide-[#E6EAF0]">
            <div className="px-5 py-3.5 bg-[#F7F8FA] font-bold text-sm text-[#212E61]">
              Student Submissions ({submissions.length})
            </div>
            {submissions.length === 0 ? (
              <p className="p-6 text-xs text-[#667085] text-center">No student submissions waiting right now.</p>
            ) : (
              submissions.map((sub) => (
                <div key={sub.id} className="p-4 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-[#212E61] text-sm">{sub.studentName}</p>
                      <p className="text-[#667085]">{sub.assignmentTitle || sub.assignmentId} &middot; {sub.status}</p>
                    </div>
                    {sub.status === "GRADED" ? (
                      <span className="font-bold text-[#065F46] tabular-nums">Score: {sub.scorePct}%</span>
                    ) : (
                      <Button type="button" onClick={() => setGradingId(sub.id)} className="h-8 px-3 rounded-lg text-xs font-bold">
                        Grade Work
                      </Button>
                    )}
                  </div>
                  <p className="p-3 rounded-xl bg-[#F7F8FA] text-[#263044]">{sub.submissionText}</p>
                  {gradingId === sub.id && (
                    <div className="p-3 rounded-xl border border-[#CEA663] bg-[#FFFBEB]/50 space-y-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="font-bold text-[#212E61]">
                          Score (%):
                          <input type="number" min={0} max={100} value={gradeScore} onChange={(e) => setGradeScore(Number(e.target.value))} className="ml-2 w-20 h-9 px-2 border border-[#E6EAF0] rounded-lg bg-white" />
                        </label>
                        <input
                          placeholder="Feedback for student..."
                          value={gradeFeedback}
                          onChange={(e) => setGradeFeedback(e.target.value)}
                          className="flex-1 h-9 px-3 border border-[#E6EAF0] rounded-lg bg-white"
                        />
                        <Button type="button" onClick={() => handleGrade(sub.id)} className="h-9 px-3 rounded-lg text-xs font-bold">
                          Save Grade
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="bg-white border border-[#E6EAF0] rounded-2xl divide-y divide-[#E6EAF0]">
            <div className="px-5 py-3.5 bg-[#F7F8FA] font-bold text-sm text-[#212E61]">
              Open Assignments ({assignments.length})
            </div>
            {assignments.map((a) => (
              <div key={a.id} className="p-4 flex items-start justify-between gap-3 text-xs">
                <div>
                  <p className="font-bold text-[#212E61] text-sm">{a.title}</p>
                  <p className="text-[#475569] mt-0.5">{a.instructions}</p>
                </div>
                <span className="font-semibold text-[#86602B] whitespace-nowrap tabular-nums">Due {a.dueDateIso}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------------------
// 10. ACADEMY REPORTS & CSV EXPORT
// -------------------------------------------------------------------------
export function HmReportsView({ overview }: { overview: HmOverviewPayload | null }) {
  const learners = overview?.learnersSummary || [];
  const exportCsv = () => {
    const header = "Full Name,Programme,Lifecycle Stage,Progress %,Attendance %,Verified Field Hours,Shifts\n";
    const rows = learners
      .map((l) =>
        [
          `"${l.fullName.replace(/"/g, '""')}"`,
          l.programmeCode,
          l.lifecycleStage,
          l.progressPct,
          l.attendancePct,
          l.verifiedFieldHours,
          l.verifiedShiftsCount,
        ].join(",")
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `vacs-academy-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">Academy Academic Reports</h1>
          <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
            Track enrolment, completion rates, attendance, and staff onboarding readiness across programmes.
          </p>
        </div>
        <Button type="button" variant="gold" onClick={exportCsv} className="h-10 px-4 rounded-xl text-xs font-bold gap-2">
          <Download size={14} /> Download CSV Report
        </Button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 tabular-nums">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4">
          <p className="text-xs text-[#667085]">Total Registered Learners</p>
          <p className="text-2xl font-extrabold text-[#212E61] mt-1">{overview?.kpis.totalStudents || 0}</p>
        </div>
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4">
          <p className="text-xs text-[#667085]">Average Completion</p>
          <p className="text-2xl font-extrabold text-[#065F46] mt-1">
            {overview?.kpis.courseCompletionRatePct == null
              ? "—"
              : `${overview.kpis.courseCompletionRatePct}%`}
          </p>
        </div>
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4">
          <p className="text-xs text-[#667085]">Attendance Average</p>
          <p className="text-2xl font-extrabold text-[#212E61] mt-1">
            {overview?.kpis.attendanceRatePct == null
              ? "—"
              : `${overview.kpis.attendanceRatePct}%`}
          </p>
        </div>
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4">
          <p className="text-xs text-[#667085]">Queued for Staff Onboarding</p>
          <p className="text-2xl font-extrabold text-[#86602B] mt-1">
            {learners.filter((l) => l.onboardingTransferred).length}
          </p>
        </div>
      </div>

      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs tabular-nums">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E6EAF0] text-[#667085] font-semibold">
                <th className="p-4">Learner</th>
                <th className="p-4">Programme</th>
                <th className="p-4">Stage</th>
                <th className="p-4">Lessons</th>
                <th className="p-4">Attendance</th>
                <th className="p-4">Field Hours</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6EAF0]">
              {learners.map((l) => (
                <tr key={l.userId}>
                  <td className="p-4 font-bold text-[#212E61]">{l.fullName}</td>
                  <td className="p-4">{l.programmeCode.replace("_", " ")}</td>
                  <td className="p-4">{LIFECYCLE_STAGE_LABELS[l.lifecycleStage]}</td>
                  <td className="p-4 font-bold">{l.progressPct}%</td>
                  <td className="p-4">{l.attendancePct === null ? "—" : `${l.attendancePct}%`}</td>
                  <td className="p-4">{l.verifiedFieldHours} hrs ({l.verifiedShiftsCount} shifts)</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------------------
// 11. ANNOUNCEMENTS, MESSAGES, SETTINGS & AUDIT HISTORY
// -------------------------------------------------------------------------
export function HmAnnouncementsView({ onRefresh }: { onRefresh: () => void }) {
  const [list, setList] = useState<AcademyAnnouncement[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [targetAudience, setTargetAudience] = useState<AcademyAnnouncement["targetAudience"]>("ALL");

  const load = async () => {
    const res = await fetchAcademyAnnouncements();
    if (res.ok && res.data) setList(res.data.announcements || []);
  };
  useEffect(() => { load(); }, []);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await publishAcademyAnnouncement({ title, body, targetAudience, priority: "IMPORTANT" });
    if (res.ok) {
      setTitle("");
      setBody("");
      await load();
      onRefresh();
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">Academy Announcements</h1>
        <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
          Send updates on exam schedules, lab dates, and policy changes to students and trainers.
        </p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handlePublish} className="lg:col-span-4 bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3 text-xs">
          <h2 className="text-base font-bold text-[#212E61]">New Announcement</h2>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Title</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl" />
          </div>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Audience</label>
            <select value={targetAudience} onChange={(e) => setTargetAudience(e.target.value as any)} className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl bg-white">
              <option value="ALL">All Academy Members</option>
              <option value="STUDENTS">Public Students</option>
              <option value="STAFF_TRAINEES">Staff Trainees</option>
              <option value="PCA">PCA Track</option>
              <option value="HCA">HCA Track</option>
              <option value="SCA_I">SCA I Track</option>
              <option value="SCA_II">SCA II Track</option>
            </select>
          </div>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Message</label>
            <textarea required rows={4} value={body} onChange={(e) => setBody(e.target.value)} className="w-full p-3 border border-[#E6EAF0] rounded-xl" />
          </div>
          <Button type="submit" className="w-full h-10 rounded-xl text-xs font-bold">Publish Update</Button>
        </form>
        <div className="lg:col-span-8 bg-white border border-[#E6EAF0] rounded-2xl divide-y divide-[#E6EAF0]">
          {list.map((ann) => (
            <div key={ann.id} className="p-5 space-y-1 text-xs">
              <div className="flex items-center justify-between text-[#86602B] font-bold">
                <span>Audience: {ann.targetAudience}</span>
                <span className="text-[#667085] font-normal tabular-nums">{new Date(ann.createdAtIso).toLocaleDateString()}</span>
              </div>
              <h3 className="text-base font-bold text-[#212E61]">{ann.title}</h3>
              <p className="text-[#475569] leading-relaxed">{ann.body}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function HmMessagesView({ overview }: { overview: HmOverviewPayload | null }) {
  const [messages, setMessages] = useState<AcademyMessage[]>([]);
  const [recipientUid, setRecipientUid] = useState("ALL_STUDENTS");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");

  const load = async () => {
    const res = await fetchAcademyMessages();
    if (res.ok && res.data) setMessages(res.data.messages || []);
  };
  useEffect(() => { load(); }, []);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const learner = (overview?.learnersSummary || []).find((l) => l.userId === recipientUid);
    const res = await sendAcademyMessage({
      recipientUid,
      recipientName: learner?.fullName || "Student",
      studentId: learner?.userId || recipientUid,
      subject: subject || "Message from Head of Academy",
      body,
    });
    if (res.ok) {
      setSubject("");
      setBody("");
      await load();
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">Academy Messages</h1>
        <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
          Send direct guidance to students or reply to academic support requests.
        </p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleSend} className="lg:col-span-4 bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3 text-xs">
          <h2 className="text-base font-bold text-[#212E61]">Send Message</h2>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Recipient</label>
            <select value={recipientUid} onChange={(e) => setRecipientUid(e.target.value)} className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl bg-white">
              <option value="ALL_STUDENTS">Select a Student...</option>
              {(overview?.learnersSummary || []).map((l) => (
                <option key={l.userId} value={l.userId}>{l.fullName}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Subject</label>
            <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Lab Schedule Reminder" className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl" />
          </div>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Message</label>
            <textarea required rows={4} value={body} onChange={(e) => setBody(e.target.value)} className="w-full p-3 border border-[#E6EAF0] rounded-xl" />
          </div>
          <Button type="submit" className="w-full h-10 rounded-xl text-xs font-bold">Send Message</Button>
        </form>
        <div className="lg:col-span-8 bg-white border border-[#E6EAF0] rounded-2xl divide-y divide-[#E6EAF0]">
          {messages.length === 0 ? (
            <p className="p-8 text-center text-xs text-[#667085]">No messages yet.</p>
          ) : (
            messages.map((m) => (
              <div key={m.id} className="p-4 space-y-1 text-xs">
                <div className="flex justify-between font-bold text-[#212E61]">
                  <span>{m.subject || "Academy Message"}</span>
                  <span className="text-[#667085] font-normal tabular-nums">{new Date(m.createdAtIso).toLocaleDateString()}</span>
                </div>
                <p className="text-[#667085]">From: {m.senderName} &rarr; To: {m.recipientName || m.recipientUid}</p>
                <p className="text-[#263044] pt-1">{m.body}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function HmSettingsView({ onRefresh }: { onRefresh: () => void }) {
  const [policy, setPolicy] = useState<AcademyPolicySettings>(DEFAULT_ACADEMY_POLICY_SETTINGS);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchAcademyPolicySettings().then((res) => {
      if (res.ok && res.data?.settings) setPolicy(res.data.settings);
    });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await saveAcademyPolicySettings(policy);
    if (res.ok) {
      setMsg("Academy rules and at-risk alert settings saved.");
      onRefresh();
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-5 font-sans max-w-2xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">Academy Settings</h1>
        <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
          Set alert rules for attendance, missing coursework, and admissions. VACS-wide finance and security remain managed separately by Super Admin.
        </p>
      </div>
      {msg && <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-semibold text-[#065F46]">{msg}</div>}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-bold text-[#212E61] mb-1">At-Risk Attendance Threshold (%)</label>
            <input
              type="number"
              value={policy.atRiskAttendanceThresholdPct}
              onChange={(e) => setPolicy({ ...policy, atRiskAttendanceThresholdPct: Number(e.target.value) })}
              className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl"
            />
          </div>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Missing Assignments Alert Trigger</label>
            <input
              type="number"
              value={policy.atRiskMissingAssignmentsCount}
              onChange={(e) => setPolicy({ ...policy, atRiskMissingAssignmentsCount: Number(e.target.value) })}
              className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl"
            />
          </div>
        </div>
        <label className="flex items-center gap-2 font-semibold text-[#212E61] cursor-pointer">
          <input
            type="checkbox"
            checked={policy.allowSelfEnrolment}
            onChange={(e) => setPolicy({ ...policy, allowSelfEnrolment: e.target.checked })}
            className="w-4 h-4"
          />
          <span>Allow online applications for Academy admissions review</span>
        </label>
        <Button type="submit" className="h-10 px-5 rounded-xl text-xs font-bold">Save Academy Settings</Button>
      </div>
    </form>
  );
}

export function HmAuditHistoryView() {
  const [logs, setLogs] = useState<AcademyAuditEntry[]>([]);
  useEffect(() => {
    fetchAcademyAuditLogs().then((res) => {
      if (res.ok && res.data) setLogs(res.data.logs || []);
    });
  }, []);

  return (
    <div className="space-y-5 font-sans">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">Academy Audit History</h1>
        <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
          Read-only record of admissions approvals, grades published, certificate actions, and staff onboarding transfers.
        </p>
      </div>
      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs tabular-nums">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E6EAF0] text-[#667085] font-semibold">
                <th className="p-4">Date &amp; Time</th>
                <th className="p-4">Person</th>
                <th className="p-4">Action</th>
                <th className="p-4">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6EAF0]">
              {logs.length === 0 ? (
                <tr><td colSpan={4} className="p-8 text-center text-[#667085]">No audit events recorded yet.</td></tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id}>
                    <td className="p-4 text-[#667085] whitespace-nowrap">{new Date(l.occurredAtIso).toLocaleString()}</td>
                    <td className="p-4 font-bold text-[#212E61]">{l.actorName}</td>
                    <td className="p-4 font-mono text-[#86602B]">{l.action}</td>
                    <td className="p-4 text-[#263044]">{l.summary}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
