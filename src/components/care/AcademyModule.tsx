import React, { useEffect, useMemo, useState } from "react";
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  GraduationCap,
  Play,
  ShieldAlert,
} from "lucide-react";
import { addDoc, collection, doc, onSnapshot, query, where } from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import {
  AcademyModule as AcademyCourse,
  DEFAULT_ACADEMY_COURSES,
  DEFAULT_SOPS,
  SopGuideline,
} from "../../lib/vacsTypes";

interface AcademyModuleProps {
  user?: any;
}

export default function AcademyModule({ user }: AcademyModuleProps) {
  const [courses, setCourses] = useState<AcademyCourse[]>(DEFAULT_ACADEMY_COURSES);
  const [sops, setSops] = useState<SopGuideline[]>(DEFAULT_SOPS);
  const [progress, setProgress] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string>(DEFAULT_ACADEMY_COURSES[0].id);
  const [quizMode, setQuizMode] = useState(false);
  const [answers, setAnswers] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [result, setResult] = useState<{ score: number; passed: boolean } | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  useEffect(() => {
    const unsubCourses = onSnapshot(
      collection(db, "exams"),
      (snap) => {
        if (!snap.empty) {
          const live = snap.docs
            .map((d) => ({ id: d.id, ...d.data() } as AcademyCourse))
            .filter((c) => c.isPublished !== false);
          if (live.length > 0) {
            setCourses(live);
          }
        }
      },
      () => {}
    );

    const unsubSops = onSnapshot(
      doc(db, "cms", "academy_sops"),
      (snap) => {
        if (snap.exists() && Array.isArray(snap.data()?.items)) {
          const published = (snap.data().items as SopGuideline[]).filter(
            (s) => s.isPublished !== false
          );
          if (published.length > 0) setSops(published);
        }
      },
      () => {}
    );

    const uid = auth.currentUser?.uid || user?.uid;
    let unsubAssessments: (() => void) | undefined;
    if (uid) {
      unsubAssessments = onSnapshot(
        query(collection(db, "assessments"), where("studentId", "==", uid)),
        (snap) => {
          setProgress(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        },
        () => {}
      );
    }

    return () => {
      unsubCourses();
      unsubSops();
      if (unsubAssessments) unsubAssessments();
    };
  }, [user?.uid]);

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedId) || courses[0] || null,
    [courses, selectedId]
  );

  const earnedCourseIds = useMemo(
    () =>
      new Set(
        progress
          .filter((p) => p.status === "PASSED")
          .map((p) => p.examId || p.moduleId)
      ),
    [progress]
  );

  const handleStartQuiz = () => {
    if (!selectedCourse) return;
    setAnswers(new Array((selectedCourse.questions || []).length).fill(""));
    setQuizMode(true);
    setQuizError(null);
    setResult(null);
  };

  const handleSubmitQuiz = async () => {
    if (!selectedCourse) return;
    const questions = selectedCourse.questions || [];
    if (questions.length > 0 && answers.some((a) => !a)) {
      setQuizError("Please answer all 3 knowledge check questions before submitting.");
      return;
    }

    const uid = auth.currentUser?.uid || user?.uid;
    if (!uid) {
      setQuizError("Please sign in to record your Academy certificate.");
      return;
    }

    setSubmitting(true);
    setQuizError(null);
    try {
      let correct = 0;
      questions.forEach((q, idx) => {
        if (q.correctAnswer === answers[idx]) correct += 1;
      });
      const score = questions.length > 0 ? Math.round((correct / questions.length) * 100) : 100;
      const passed = score >= (selectedCourse.passingScore || 66);

      await addDoc(collection(db, "assessments"), {
        examId: selectedCourse.id,
        moduleId: selectedCourse.id,
        moduleTitle: selectedCourse.title,
        studentId: uid,
        studentName: user?.fullName || auth.currentUser?.email || "Caregiver",
        answers,
        score,
        status: passed ? "PASSED" : "FAILED",
        submittedAt: new Date().toISOString(),
      });

      setResult({ score, passed });
      setQuizMode(false);
    } catch (err: any) {
      setQuizError(err?.message || "Could not submit assessment.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkCompleted = async () => {
    if (!selectedCourse) return;
    const uid = auth.currentUser?.uid || user?.uid;
    if (!uid) return;
    setSubmitting(true);
    try {
      await addDoc(collection(db, "assessments"), {
        examId: selectedCourse.id,
        moduleId: selectedCourse.id,
        moduleTitle: selectedCourse.title,
        studentId: uid,
        studentName: user?.fullName || auth.currentUser?.email || "Caregiver",
        answers: [],
        score: 100,
        status: "PASSED",
        submittedAt: new Date().toISOString(),
      });
      setStatusBanner(`Certificate badge earned for "${selectedCourse.title}".`);
      setTimeout(() => setStatusBanner(null), 4000);
    } catch (err: any) {
      setStatusBanner(err?.message || "Could not mark module completed.");
    } finally {
      setSubmitting(false);
    }
  };

  const completionPct = courses.length
    ? Math.round((earnedCourseIds.size / courses.length) * 100)
    : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-xl bg-[#212E61] text-white flex items-center justify-center shrink-0">
            <GraduationCap size={24} />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#212E61] uppercase tracking-wider">
              Visiting Angels Caregivers Academy
            </p>
            <h2 className="text-2xl font-bold text-[#263044] tracking-tight break-words">
              Home Care Training &amp; SOP Library
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="px-4 py-2.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center gap-2.5">
            <Award size={18} className="text-[#212E61] shrink-0" />
            <div className="text-xs">
              <p className="font-bold text-[#263044] tabular-nums">
                {earnedCourseIds.size} / {courses.length} Completed ({completionPct}%)
              </p>
              <p className="text-xs font-medium text-[#667085]">Certificate Badges</p>
            </div>
          </div>
        </div>
      </div>

      {statusBanner && (
        <div className="p-4 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-sm font-semibold flex items-center gap-2">
          <CheckCircle2 size={18} className="shrink-0" />
          <span className="min-w-0 break-words">{statusBanner}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Modules Sidebar */}
        <div className="lg:col-span-4 space-y-3 min-w-0">
          <p className="text-xs font-semibold text-[#667085] uppercase tracking-wider px-1">
            Training Modules
          </p>
          {courses.map((course) => {
            const passed = earnedCourseIds.has(course.id);
            const active = selectedCourse?.id === course.id;
            return (
              <button
                key={course.id}
                type="button"
                onClick={() => {
                  setSelectedId(course.id);
                  setQuizMode(false);
                  setResult(null);
                  setQuizError(null);
                }}
                className={cn(
                  "w-full text-left p-4 rounded-xl border transition-colors duration-150 flex items-center justify-between gap-3 cursor-pointer min-h-[60px]",
                  active
                    ? "bg-[#212E61] text-white border-[#212E61]"
                    : "bg-white border-[#E6EAF0] text-[#263044] hover:border-[#212E61]/40"
                )}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {passed ? (
                    <CheckCircle2
                      size={20}
                      className={active ? "text-[#A7F3D0] shrink-0" : "text-[#065F46] shrink-0"}
                    />
                  ) : (
                    <BookOpen
                      size={20}
                      className={active ? "text-white/90 shrink-0" : "text-[#667085] shrink-0"}
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold break-words">{course.title}</p>
                    <p
                      className={cn(
                        "text-xs font-medium mt-0.5 tabular-nums break-words",
                        active ? "text-white/80" : "text-[#667085]"
                      )}
                    >
                      {course.category} · {course.durationMins || 10} min
                    </p>
                  </div>
                </div>
                <ChevronRight size={16} className="shrink-0 opacity-75" />
              </button>
            );
          })}
        </div>

        {/* Active Course Content / Quiz */}
        <div className="lg:col-span-8 bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-6 min-w-0">
          {!selectedCourse ? (
            <p className="text-sm text-[#667085] text-center py-16">
              Select a training module to begin.
            </p>
          ) : quizMode ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E6EAF0]">
                <div className="min-w-0">
                  <h3 className="text-lg font-bold text-[#263044] break-words">
                    Knowledge Check: {selectedCourse.title}
                  </h3>
                  <p className="text-xs font-medium text-[#667085] mt-0.5 tabular-nums">
                    Score {selectedCourse.passingScore || 66}% or higher to earn your badge.
                  </p>
                </div>
                <span className="text-xs font-mono font-semibold px-3 py-1.5 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0] text-[#263044] tabular-nums shrink-0">
                  {(selectedCourse.questions || []).length} Questions
                </span>
              </div>

              {quizError && (
                <div className="p-3.5 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold flex items-center gap-2">
                  <ShieldAlert size={16} className="shrink-0" />
                  <span className="min-w-0 break-words">{quizError}</span>
                </div>
              )}

              <div className="space-y-6">
                {(selectedCourse.questions || []).map((q, qIdx) => (
                  <div key={qIdx} className="space-y-2.5">
                    <p className="text-sm font-bold text-[#263044]">
                      {qIdx + 1}. {q.q}
                    </p>
                    <div className="grid gap-2">
                      {q.options.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            const next = [...answers];
                            next[qIdx] = opt;
                            setAnswers(next);
                          }}
                          className={cn(
                            "w-full text-left px-4 py-3 rounded-xl border text-sm font-medium transition-colors cursor-pointer min-h-[44px]",
                            answers[qIdx] === opt
                              ? "bg-[#212E61] text-white border-[#212E61]"
                              : "bg-[#F7F8FA] border-[#E6EAF0] text-[#263044] hover:bg-white"
                          )}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-3 pt-4 border-t border-[#E6EAF0]">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setQuizMode(false)}
                  className="h-11 px-5 rounded-xl text-sm font-semibold"
                >
                  Back to Lesson
                </Button>
                <Button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmitQuiz}
                  className="h-11 px-6 rounded-xl text-sm font-semibold"
                >
                  {submitting ? "Grading..." : "Submit Knowledge Check"}
                </Button>
              </div>
            </div>
          ) : result ? (
            <div className="py-10 text-center space-y-5">
              <div
                className={cn(
                  "w-16 h-16 rounded-2xl mx-auto flex items-center justify-center border",
                  result.passed
                    ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                    : "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                )}
              >
                {result.passed ? <Award size={32} /> : <ShieldAlert size={32} />}
              </div>
              <div>
                <h3 className="text-xl sm:text-2xl font-bold text-[#263044]">
                  {result.passed ? "Module Completed: Certificate Earned" : "Review Lesson and Try Again"}
                </h3>
                <p className="text-3xl font-mono font-bold text-[#212E61] mt-2 tabular-nums">
                  {result.score}%
                </p>
              </div>
              <Button
                type="button"
                onClick={() => setResult(null)}
                className="h-11 px-6 rounded-xl text-sm font-semibold"
              >
                Continue Training
              </Button>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Visual Briefing Card */}
              <div className="relative aspect-video rounded-2xl overflow-hidden bg-[#263044]">
                <img
                  src="/src/assets/images/vacs_academy_training_1796231198360.jpg"
                  alt={selectedCourse.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover opacity-85"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex flex-col justify-end p-5 text-white">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-200">
                    <span>{selectedCourse.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock size={13} /> {selectedCourse.durationMins || 10} min lesson
                    </span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold tracking-tight mt-1 break-words">
                    {selectedCourse.title}
                  </h3>
                </div>
              </div>

              {selectedCourse.summary && (
                <p className="text-sm font-semibold text-[#212E61]">{selectedCourse.summary}</p>
              )}

              <div className="p-5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-[15px] text-[#263044] leading-relaxed">
                {selectedCourse.content}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  onClick={handleStartQuiz}
                  className="h-11 px-6 rounded-xl text-sm font-semibold gap-2"
                >
                  <Play size={15} />
                  Start 3-Question Knowledge Check
                </Button>
                {earnedCourseIds.has(selectedCourse.id) ? (
                  <span className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-xs font-semibold text-[#065F46]">
                    <Award size={15} />
                    Module Completed (Certified)
                  </span>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={submitting}
                    onClick={handleMarkCompleted}
                    className="h-11 px-5 rounded-xl text-sm font-semibold gap-2"
                  >
                    <CheckCircle2 size={15} />
                    Mark Module Completed
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* CMS-Synced Home Care SOP Guidelines */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <FileText size={18} className="text-[#212E61] shrink-0" />
          <h3 className="text-lg font-bold text-[#263044]">
            Standard Operating Guidelines (Published via VACS CMS)
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sops.map((sop) => (
            <div
              key={sop.id}
              className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2 min-w-0"
            >
              <p className="text-xs font-semibold text-[#212E61] uppercase tracking-wide">
                {sop.category}
              </p>
              <h4 className="text-sm font-bold text-[#263044] break-words">{sop.title}</h4>
              <ul className="space-y-1.5 text-[13px] text-[#667085] list-disc pl-4 leading-relaxed">
                {sop.steps.map((st, idx) => (
                  <li key={idx}>{st}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
