import React, { useEffect, useState } from "react";
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  GraduationCap,
  HelpCircle,
  Lock,
  Mail,
  Megaphone,
  PhoneCall,
  Send,
  ShieldCheck,
  Unlock,
} from "lucide-react";
import {
  fetchAcademyAnnouncements,
  fetchAcademyAssignments,
  fetchAcademyAttendance,
  fetchAcademyCourses,
  fetchAcademyMessages,
  fetchAcademySessions,
  sendAcademyMessage,
  submitAcademyAssignment,
  type StudentOverviewPayload,
} from "../../../../lib/academyClientStore";
import {
  DEFAULT_PROGRAMME_POLICIES,
  type AcademyAnnouncement,
  type AcademyAssignment,
  type AcademyAttendanceRecord,
  type AcademyMessage,
  type AcademySession,
  type AcademySubmission,
  type ProgrammeCode,
} from "../../../../lib/academyFramework";
import type { TieredAcademyCourse, UserCertificationRecord } from "../../../../lib/academyTieredCurriculum";
import { VACS_ACADEMY_CONTACT } from "../../../../lib/vacsAcademyData";
import { Button } from "../../../ui/Button";

// -------------------------------------------------------------------------
// 1. LEARNING MATERIALS VIEWER
// -------------------------------------------------------------------------
export function StudentMaterialsView({
  onOpenClassroom,
}: {
  onOpenClassroom: (tierId?: any) => void;
}) {
  const [courses, setCourses] = useState<TieredAcademyCourse[]>([]);
  const [selectedTier, setSelectedTier] = useState<string>("ALL");
  const [activeCourse, setActiveCourse] = useState<TieredAcademyCourse | null>(null);

  useEffect(() => {
    fetchAcademyCourses().then((res) => {
      if (res.ok && res.data?.courses) {
        setCourses(res.data.courses);
        setActiveCourse(res.data.courses[0] || null);
      }
    });
  }, []);

  const visible = courses.filter((c) => selectedTier === "ALL" || c.tierId === selectedTier);

  return (
    <div className="space-y-5 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">Learning Materials</h1>
          <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
            Read study guides, safety checklists, and care notes on any phone or computer.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "ALL", label: "All Tracks" },
            { id: "TIER_1", label: "PCA" },
            { id: "TIER_2", label: "HCA" },
            { id: "TIER_3", label: "SCA I" },
            { id: "TIER_4", label: "SCA II" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedTier(t.id)}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap ${
                selectedTier === t.id
                  ? "bg-[#212E61] text-white"
                  : "bg-white border border-[#E6EAF0] text-[#263044]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white border border-[#E6EAF0] rounded-2xl divide-y divide-[#E6EAF0] max-h-[540px] overflow-y-auto">
          {visible.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setActiveCourse(c)}
              className={`w-full text-left p-4 transition cursor-pointer ${
                activeCourse?.id === c.id ? "bg-[#EEF6F6]" : "hover:bg-[#F7F8FA]"
              }`}
            >
              <p className="text-[11px] font-bold text-[#86602B]">
                Level {c.tierNumber} &middot; {c.durationMins} mins
              </p>
              <p className="text-sm font-bold text-[#212E61] mt-0.5">{c.title}</p>
              <p className="text-xs text-[#667085] mt-0.5 line-clamp-2">{c.summary}</p>
            </button>
          ))}
        </div>

        <div className="lg:col-span-7 bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
          {!activeCourse ? (
            <p className="text-xs text-[#667085]">Choose a lesson on the left to read its study material.</p>
          ) : (
            <>
              <div>
                <p className="text-xs font-bold text-[#86602B]">
                  {activeCourse.requiredRankLabel} &middot; {activeCourse.durationMins} minutes
                </p>
                <h2 className="text-xl font-bold text-[#212E61] mt-1">{activeCourse.title}</h2>
                <p className="text-xs sm:text-sm text-[#475569] mt-2 leading-relaxed">
                  {activeCourse.content || activeCourse.summary}
                </p>
              </div>

              {Array.isArray(activeCourse.keyChecklist) && activeCourse.keyChecklist.length > 0 && (
                <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2">
                  <p className="text-xs font-bold text-[#212E61]">Key Steps to Remember</p>
                  <ul className="space-y-1.5 text-xs text-[#263044]">
                    {activeCourse.keyChecklist.map((step, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 size={14} className="text-[#065F46] shrink-0 mt-0.5" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="p-4 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E]">
                <strong>Non-Medical Safety Rule:</strong> {activeCourse.nonMedicalGuardrail}
              </div>

              <div className="pt-2">
                <Button
                  type="button"
                  onClick={() => onOpenClassroom(activeCourse.tierId)}
                  className="h-11 px-5 rounded-xl text-xs font-bold"
                >
                  Open Full Interactive Lesson &rarr;
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------------------
// 2. CLASS TIMETABLE
// -------------------------------------------------------------------------
export function StudentTimetableView() {
  const [sessions, setSessions] = useState<AcademySession[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAcademySessions().then((res) => {
      if (res.ok && res.data?.sessions) setSessions(res.data.sessions);
      setLoading(false);
    });
  }, []);

  return (
    <div className="space-y-5 font-sans">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">My Class Timetable</h1>
        <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
          Check upcoming live classes, recorded lessons, and hands-on lab sessions.
        </p>
      </div>

      {loading ? (
        <p className="text-xs text-[#667085]">Loading timetable...</p>
      ) : sessions.length === 0 ? (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-8 text-center text-xs text-[#667085]">
          No classes scheduled yet. Your instructor will post new session times here.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 tabular-nums">
          {sessions.map((s) => (
            <div key={s.id} className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-2 text-xs">
              <div className="flex items-center justify-between font-bold text-[#86602B]">
                <span>{s.programmeCode.replace("_", " ")} &middot; {s.format.replace("_", " ")}</span>
                <span className="text-[#212E61]">{s.sessionDate}</span>
              </div>
              <h2 className="text-base font-bold text-[#212E61]">{s.title}</h2>
              <p className="text-[#475569]">Instructor: {s.instructorName}</p>
              <p className="text-[#667085]">
                Time: <strong className="text-[#212E61]">{s.startTime} – {s.endTime}</strong>
                {s.locationOrLink ? ` · ${s.locationOrLink}` : ""}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------------------
// 3. ATTENDANCE
// -------------------------------------------------------------------------
export function StudentAttendanceView({ overview }: { overview: StudentOverviewPayload | null }) {
  const [records, setRecords] = useState<AcademyAttendanceRecord[]>([]);

  useEffect(() => {
    fetchAcademyAttendance().then((res) => {
      if (res.ok && res.data?.attendance) setRecords(res.data.attendance);
    });
  }, []);

  const rate = overview?.fieldMetrics?.attendancePct ?? null;

  return (
    <div className="space-y-5 font-sans">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">My Attendance</h1>
        <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
          Attendance counts toward certificate eligibility alongside exam scores and field service hours.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5">
          <p className="text-xs text-[#667085]">Your Attendance Rate</p>
          <p className="text-3xl font-extrabold text-[#212E61] mt-1">
            {rate === null ? "—" : `${rate}%`}
          </p>
        </div>
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5">
          <p className="text-xs text-[#667085]">Classes Recorded</p>
          <p className="text-3xl font-extrabold text-[#212E61] mt-1">{records.length}</p>
        </div>
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5">
          <p className="text-xs text-[#667085]">Verified Field Hours</p>
          <p className="text-3xl font-extrabold text-[#065F46] mt-1">
            {overview?.fieldMetrics?.verifiedFieldHours ?? 0} hrs
          </p>
        </div>
      </div>

      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left border-collapse text-xs tabular-nums">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E6EAF0] text-[#667085] font-semibold">
                <th className="p-4">Class Session</th>
                <th className="p-4">Date</th>
                <th className="p-4">Status</th>
                <th className="p-4">Recorded By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6EAF0]">
              {records.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-8 text-center text-[#667085]">
                    No attendance entries recorded yet.
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id}>
                    <td className="p-4 font-bold text-[#212E61]">{r.sessionTitle || r.sessionId}</td>
                    <td className="p-4 text-[#475569]">{r.sessionDate || r.markedAtIso.slice(0, 10)}</td>
                    <td className="p-4 font-bold text-[#065F46]">{r.status}</td>
                    <td className="p-4 text-[#667085]">{r.markedBy}</td>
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

// -------------------------------------------------------------------------
// 4. ASSIGNMENTS & SUBMISSION VIEWER
// -------------------------------------------------------------------------
export function StudentAssignmentsView({ onRefresh }: { onRefresh: () => void }) {
  const [assignments, setAssignments] = useState<AcademyAssignment[]>([]);
  const [submissions, setSubmissions] = useState<AcademySubmission[]>([]);
  const [activeAsg, setActiveAsg] = useState<AcademyAssignment | null>(null);
  const [answerText, setAnswerText] = useState("");
  const [noteText, setNoteText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const res = await fetchAcademyAssignments();
    if (res.ok && res.data) {
      setAssignments(res.data.assignments || []);
      setSubmissions(res.data.submissions || []);
    }
  };
  useEffect(() => { load(); }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAsg) return;
    setSubmitting(true);
    setMsg(null);
    const res = await submitAcademyAssignment({
      assignmentId: activeAsg.id,
      assignmentTitle: activeAsg.title,
      submissionText: answerText,
      attachmentNote: noteText,
    });
    setSubmitting(false);
    if (res.ok) {
      setActiveAsg(null);
      setAnswerText("");
      setNoteText("");
      setMsg("Your assignment was submitted to your instructor.");
      await load();
      onRefresh();
    }
  };

  return (
    <div className="space-y-5 font-sans">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">My Assignments</h1>
        <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
          Submit your care reflections, logs, and practice answers. Your instructor’s score and feedback appear below.
        </p>
      </div>
      {msg && <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-semibold text-[#065F46]">{msg}</div>}

      <div className="space-y-4">
        {assignments.map((a) => {
          const sub = submissions.find((s) => s.assignmentId === a.id);
          return (
            <div key={a.id} className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-bold text-[#86602B] tabular-nums">
                    {a.programmeCode.replace("_", " ")} &middot; Due {a.dueDateIso}
                  </p>
                  <h2 className="text-base font-bold text-[#212E61] mt-0.5">{a.title}</h2>
                  <p className="text-[#475569] mt-1">{a.instructions}</p>
                </div>
                {sub ? (
                  <span className="font-bold text-[#065F46] whitespace-nowrap tabular-nums">
                    {sub.status === "GRADED" ? `Graded: ${sub.scorePct}%` : "Submitted"}
                  </span>
                ) : (
                  <Button
                    type="button"
                    variant="gold"
                    onClick={() => setActiveAsg(a)}
                    className="h-10 px-4 rounded-xl text-xs font-bold shrink-0"
                  >
                    Submit Work &rarr;
                  </Button>
                )}
              </div>
              {sub && (
                <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-1">
                  <p className="font-bold text-[#212E61]">Your Answer</p>
                  <p className="text-[#263044]">{sub.submissionText}</p>
                  {sub.instructorFeedback && (
                    <p className="text-[#065F46] pt-1">
                      <strong>Instructor Feedback ({sub.gradedBy}):</strong> {sub.instructorFeedback}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {activeAsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#212E61]/60 backdrop-blur-xs p-4">
          <form onSubmit={handleSubmit} className="bg-white rounded-2xl max-w-lg w-full p-6 border border-[#E6EAF0] space-y-4 text-xs">
            <h2 className="text-lg font-bold text-[#212E61]">Submit: {activeAsg.title}</h2>
            <p className="text-[#475569]">{activeAsg.instructions}</p>
            <div>
              <label className="block font-bold text-[#212E61] mb-1">Your Written Answer</label>
              <textarea
                required
                rows={5}
                value={answerText}
                onChange={(e) => setAnswerText(e.target.value)}
                placeholder="Write your clear step-by-step response..."
                className="w-full p-3 border border-[#E6EAF0] rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block font-bold text-[#212E61] mb-1">Optional File or Practice Note</label>
              <input
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="e.g. Practiced in Owerri Skills Lab"
                className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setActiveAsg(null)} className="h-10 px-4 rounded-xl text-xs font-bold">
                Cancel
              </Button>
              <Button type="submit" disabled={submitting} className="h-10 px-4 rounded-xl text-xs font-bold">
                {submitting ? "Sending..." : "Submit Assignment"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------------------
// 5. MY RESULTS VIEW
// -------------------------------------------------------------------------
export function StudentResultsView({
  certification,
  overview,
}: {
  certification: UserCertificationRecord | null;
  overview: StudentOverviewPayload | null;
}) {
  const examAttempts = certification?.recentAttempts || [];
  const gradedAssignments = (overview?.assignments || []).filter((a) => a.submission?.status === "GRADED");
  const scheduledResults = (overview?.scheduledExams || []).filter((e) => e.resultPublished);

  return (
    <div className="space-y-5 font-sans">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">My Results &amp; Scores</h1>
        <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
          View published exam marks, assignment grades, and your supervisor feedback.
        </p>
      </div>

      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 bg-[#F7F8FA] border-b border-[#E6EAF0] font-bold text-sm text-[#212E61]">
          Exam Results
        </div>
        <div className="divide-y divide-[#E6EAF0] text-xs tabular-nums">
          {examAttempts.length === 0 && scheduledResults.length === 0 ? (
            <p className="p-6 text-center text-[#667085]">No published exam scores yet.</p>
          ) : (
            <>
              {scheduledResults.map((ex) => (
                <div key={ex.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-[#212E61] text-sm">{ex.examTitle}</p>
                    <p className="text-[#667085]">{ex.examDate} &middot; Pass mark {ex.passMarkPct}%</p>
                  </div>
                  <span className={`font-bold ${ex.passed ? "text-[#065F46]" : "text-[#B42318]"}`}>
                    {ex.latestScorePct}% &middot; {ex.passed ? "Passed" : "Needs Retake"}
                  </span>
                </div>
              ))}
              {examAttempts.map((att, idx) => (
                <div key={idx} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-[#212E61] text-sm">{att.tierId} Timed Exam</p>
                    <p className="text-[#667085]">{att.attemptedAtWat}</p>
                  </div>
                  <span className={`font-bold ${att.passed ? "text-[#065F46]" : "text-[#B42318]"}`}>
                    {att.scorePct}% &middot; {att.passed ? "Passed" : "Retake"}
                  </span>
                </div>
              ))}
            </>
          )}
        </div>
      </div>

      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 bg-[#F7F8FA] border-b border-[#E6EAF0] font-bold text-sm text-[#212E61]">
          Assignment Grades
        </div>
        <div className="divide-y divide-[#E6EAF0] text-xs tabular-nums">
          {gradedAssignments.length === 0 ? (
            <p className="p-6 text-center text-[#667085]">No graded assignments yet.</p>
          ) : (
            gradedAssignments.map((a) => (
              <div key={a.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-[#212E61] text-sm">{a.title}</p>
                  <p className="text-[#667085]">{a.submission?.instructorFeedback || "Graded"}</p>
                </div>
                <span className="font-bold text-[#065F46]">{a.submission?.scorePct}%</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------------------
// 6. TRAINING PATHWAY & ELIGIBILITY STATUS
// -------------------------------------------------------------------------
export function StudentTrainingPathwayView({ overview }: { overview: StudentOverviewPayload | null }) {
  const ranks: ProgrammeCode[] = ["HCA", "PCA", "SCA_I", "SCA_II"];

  return (
    <div className="space-y-5 font-sans">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">My Training Pathway &amp; Eligibility</h1>
        <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
          Certificates depend on training completion, exam scores, attendance, verified field service, and supervisor approval, not online lessons alone.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 tabular-nums">
        {ranks.map((code) => {
          const rule = overview?.policy?.programmes?.[code] || DEFAULT_PROGRAMME_POLICIES[code];
          const ev = overview?.eligibilityByProgramme?.[code];
          return (
            <div key={code} className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold text-[#86602B]">{rule.scopeLabel}</p>
                  <h2 className="text-base font-bold text-[#212E61] mt-0.5">
                    {rule.shortName} &middot; {rule.name}
                  </h2>
                </div>
                {ev?.canUnlockDownload ? (
                  <span className="inline-flex items-center gap-1 font-bold text-[#065F46]">
                    <Unlock size={14} /> Ready
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-bold text-[#92400E]">
                    <Lock size={14} /> In Progress
                  </span>
                )}
              </div>

              <p className="text-[#475569]">{rule.restrictionNotice}</p>

              <div className="space-y-1.5 pt-1">
                {(ev?.checks || []).map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-2 py-1 border-b border-[#F1F5F9] last:border-0">
                    <span className="text-[#263044]">{c.label}</span>
                    <span className={c.passed ? "font-bold text-[#065F46]" : "text-[#667085]"}>
                      {c.detail}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// -------------------------------------------------------------------------
// 7. ANNOUNCEMENTS & MESSAGES & HELP DESK
// -------------------------------------------------------------------------
export function StudentAnnouncementsView() {
  const [list, setList] = useState<AcademyAnnouncement[]>([]);
  useEffect(() => {
    fetchAcademyAnnouncements().then((res) => {
      if (res.ok && res.data?.announcements) setList(res.data.announcements);
    });
  }, []);

  return (
    <div className="space-y-5 font-sans">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">Academy Announcements</h1>
        <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
          Read updates on exams, workshops, practical skills hubs, and certification notices.
        </p>
      </div>
      <div className="space-y-3">
        {list.length === 0 ? (
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-8 text-center text-xs text-[#667085]">
            No new announcements right now.
          </div>
        ) : (
          list.map((a) => (
            <div key={a.id} className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-[#86602B] font-bold">
                <span>From {a.authorName}</span>
                <span className="text-[#667085] font-normal tabular-nums">{new Date(a.createdAtIso).toLocaleDateString()}</span>
              </div>
              <h2 className="text-base font-bold text-[#212E61]">{a.title}</h2>
              <p className="text-[#475569] leading-relaxed">{a.body}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function StudentMessagesSupportView({
  mode = "messages",
}: {
  mode?: "messages" | "support";
}) {
  const [messages, setMessages] = useState<AcademyMessage[]>([]);
  const [subject, setSubject] = useState(
    mode === "support" ? "Student Help Request" : ""
  );
  const [body, setBody] = useState("");
  const [sentNotice, setSentNotice] = useState<string | null>(null);

  const load = async () => {
    const res = await fetchAcademyMessages();
    if (res.ok && res.data?.messages) setMessages(res.data.messages);
  };
  useEffect(() => { load(); }, []);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSentNotice(null);
    const res = await sendAcademyMessage({
      recipientUid: "HM_OFFICE",
      recipientName: "Head of Academy & Student Support",
      subject: subject || "Student Question",
      body,
    });
    if (res.ok) {
      setBody("");
      setSentNotice("Your message was sent to the Academy Support team.");
      await load();
    }
  };

  return (
    <div className="space-y-5 font-sans">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">
          {mode === "support" ? "Help & Academy Support" : "My Messages"}
        </h1>
        <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
          {mode === "support"
            ? "Reach the Head of Academy, Registered Nurse trainers, or admissions helpline for guidance."
            : "Message your instructor or Head of Academy about classes, exams, and certificates."}
        </p>
      </div>

      {sentNotice && (
        <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-semibold text-[#065F46]">
          {sentNotice}
        </div>
      )}

      {mode === "support" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-1">
            <p className="font-bold text-[#86602B]">Owerri Training Hub &amp; RN Line</p>
            <p className="text-base font-bold text-[#212E61]">{VACS_ACADEMY_CONTACT.dispatchPhone}</p>
            <p className="text-[#667085]">Mon – Sat · 8:00 AM – 5:00 PM WAT</p>
          </div>
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-1">
            <p className="font-bold text-[#86602B]">Admissions &amp; Certificates Desk</p>
            <p className="text-base font-bold text-[#212E61]">{VACS_ACADEMY_CONTACT.website}</p>
            <p className="text-[#667085]">{VACS_ACADEMY_CONTACT.hq}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleSend} className="lg:col-span-5 bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3 text-xs">
          <h2 className="text-base font-bold text-[#212E61]">Send a Message</h2>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Subject</label>
            <input
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Question about HCA practical dates"
              className="w-full h-10 px-3 border border-[#E6EAF0] rounded-xl"
            />
          </div>
          <div>
            <label className="block font-bold text-[#212E61] mb-1">Message</label>
            <textarea
              required
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="How can our instructors help you today?"
              className="w-full p-3 border border-[#E6EAF0] rounded-xl"
            />
          </div>
          <Button type="submit" className="w-full h-11 rounded-xl text-xs font-bold gap-2">
            <Send size={14} /> Send Message
          </Button>
        </form>

        <div className="lg:col-span-7 bg-white border border-[#E6EAF0] rounded-2xl divide-y divide-[#E6EAF0]">
          <div className="px-5 py-3.5 bg-[#F7F8FA] font-bold text-sm text-[#212E61]">
            Conversation History
          </div>
          {messages.length === 0 ? (
            <p className="p-8 text-center text-xs text-[#667085]">No messages yet.</p>
          ) : (
            messages.map((m) => (
              <div key={m.id} className="p-4 space-y-1 text-xs">
                <div className="flex justify-between font-bold text-[#212E61]">
                  <span>{m.subject || "Academy Message"}</span>
                  <span className="text-[#667085] font-normal tabular-nums">{new Date(m.createdAtIso).toLocaleDateString()}</span>
                </div>
                <p className="text-[#667085]">From: {m.senderName}</p>
                <p className="text-[#263044] pt-1">{m.body}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
