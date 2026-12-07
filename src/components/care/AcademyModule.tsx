import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Compass,
  Eye,
  FileText,
  GraduationCap,
  Lock,
  MapPin,
  PhoneCall,
  Play,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Unlock,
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
import {
  CaregiverCertificateRecord,
  getStoredCertificates,
} from "../../lib/certificateEngine";
import { RichVacsCertificate } from "../admin/RichVacsCertificate";
import {
  CaregiverAcademyProgress,
  VACS_ACADEMY_CONTACT,
  VACS_ZONES,
  VacsZone,
} from "../../lib/vacsAcademyData";
import TrackASkillsLabTab from "./academy/TrackASkillsLabTab";
import TrackBRoleplayAndVitalsTab from "./academy/TrackBRoleplayAndVitalsTab";
import AdaptiveAssessmentTab from "./academy/AdaptiveAssessmentTab";
import ShiftLogSandboxTab from "./academy/ShiftLogSandboxTab";
import ShiftCompanionPocketGuide from "./academy/ShiftCompanionPocketGuide";
import TieredCurriculumTab from "./academy/TieredCurriculumTab";
import CoordinatorOperationsTab from "./academy/CoordinatorOperationsTab";

interface AcademyModuleProps {
  user?: any;
  initialTab?: AcademyTab;
}

type AcademyTab =
  | "coordinator"
  | "tiered"
  | "overview"
  | "track-a"
  | "track-b"
  | "exam"
  | "shift-log"
  | "pocket-guide";

function createDefaultAcademyProgress(userId: string): CaregiverAcademyProgress {
  return {
    userId,
    assignedZone: "New Owerri",
    beginningGatePassed: false,
    gloveDoffingPassed: false,
    tedStockingPassed: false,
    endingGatePassed: false,
    trackACompleted: false,
    bestExamScore: 0,
    examAttempts: 0,
    passedQuestionIds: [],
    missedQuestionIds: [],
    sbarCompletedIds: [],
    sbarBestScore: 0,
    shiftLogBestScore: 0,
    trackBCompleted: false,
    isRnVerifiedReady: false,
    verifiedAt: null,
  };
}

function recomputeAcademyFlags(
  p: CaregiverAcademyProgress
): CaregiverAcademyProgress {
  const trackACompleted = Boolean(
    p.beginningGatePassed &&
      p.gloveDoffingPassed &&
      p.tedStockingPassed &&
      p.endingGatePassed
  );
  const trackBCompleted = Boolean(
    Number(p.bestExamScore || 0) >= 85 &&
      Array.isArray(p.sbarCompletedIds) &&
      p.sbarCompletedIds.length > 0
  );
  const isRnVerifiedReady = trackACompleted && trackBCompleted;
  return {
    ...p,
    trackACompleted,
    trackBCompleted,
    isRnVerifiedReady,
    verifiedAt: isRnVerifiedReady
      ? p.verifiedAt || new Date().toISOString()
      : null,
  };
}

export default function AcademyModule({ user, initialTab }: AcademyModuleProps) {
  const isSuperAdmin =
    user?.isSuper === true ||
    String(user?.email || "").toLowerCase().trim() === "princewill.iwuoha@gmail.com";
  const isCoordinator =
    String(user?.role || "").toUpperCase() === "ADMIN" && !isSuperAdmin;
  const isSupervisor =
    isSuperAdmin || String(user?.role || "").toUpperCase() === "RN";

  const effectiveUserId = useMemo(
    () =>
      String(
        auth.currentUser?.uid ||
          user?.uid ||
          user?.email ||
          "owerri-trainee-default"
      ).trim(),
    [user?.uid, user?.email]
  );

  const [activeTab, setActiveTab] = useState<AcademyTab>(
    initialTab || (isCoordinator ? "coordinator" : "tiered")
  );
  const [academyProgress, setAcademyProgress] =
    useState<CaregiverAcademyProgress>(() =>
      createDefaultAcademyProgress(effectiveUserId)
    );

  // Existing CMS / Course / Certificate state
  const [courses, setCourses] = useState<AcademyCourse[]>(
    DEFAULT_ACADEMY_COURSES
  );
  const [sops, setSops] = useState<SopGuideline[]>(DEFAULT_SOPS);
  const [progress, setProgress] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string>(
    DEFAULT_ACADEMY_COURSES[0].id
  );
  const [quizMode, setQuizMode] = useState(false);
  const [answers, setAnswers] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    score: number;
    passed: boolean;
  } | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [caregiverCert, setCaregiverCert] =
    useState<CaregiverCertificateRecord | null>(null);
  const [previewCertModal, setPreviewCertModal] = useState<boolean>(false);
  const [examSettings, setExamSettings] = useState<{
    examOpen: boolean;
    durationMinutes: number;
    windowNote: string;
  }>({
    examOpen: true,
    durationMinutes: 30,
    windowNote: "Study your lessons first. Take the timed exam when Super Admin opens it.",
  });
  const [savingExamSettings, setSavingExamSettings] = useState(false);

  useEffect(() => {
    fetch("/api/academy/exam-settings", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.settings) {
          setExamSettings({
            examOpen: Boolean(data.settings.examOpen),
            durationMinutes: Number(data.settings.durationMinutes || 30),
            windowNote: String(data.settings.windowNote || ""),
          });
        }
      })
      .catch(() => {});
  }, []);

  const handleUpdateExamSettings = async (patch: {
    examOpen?: boolean;
    durationMinutes?: number;
    windowNote?: string;
  }) => {
    if (!isSupervisor) return;
    setSavingExamSettings(true);
    try {
      const resp = await fetch("/api/academy/exam-settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-vacs-role": isSuperAdmin ? "SUPERADMIN" : "RN",
        },
        body: JSON.stringify({
          ...examSettings,
          ...patch,
          updatedBy: user?.fullName || user?.email || "Super Admin",
        }),
      });
      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.settings) {
        setExamSettings({
          examOpen: Boolean(data.settings.examOpen),
          durationMinutes: Number(data.settings.durationMinutes || 30),
          windowNote: String(data.settings.windowNote || ""),
        });
        setStatusBanner(
          data.settings.examOpen
            ? `Exams are now OPEN (${data.settings.durationMinutes} min timer).`
            : "Exams are now CLOSED for study prep."
        );
        setTimeout(() => setStatusBanner(null), 4000);
      }
    } finally {
      setSavingExamSettings(false);
    }
  };

  // Sync SQLite + localStorage Academy Readiness Progress
  useEffect(() => {
    let active = true;
    const storageKey = `vacs_academy_progress_${effectiveUserId}`;
    try {
      const cached = localStorage.getItem(storageKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        setAcademyProgress(
          recomputeAcademyFlags({
            ...createDefaultAcademyProgress(effectiveUserId),
            ...parsed,
          })
        );
      }
    } catch {
      // ignore local cache parse errors
    }

    fetch(`/api/academy/progress/${encodeURIComponent(effectiveUserId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.progress) return;
        const next = recomputeAcademyFlags({
          ...createDefaultAcademyProgress(effectiveUserId),
          ...data.progress,
        });
        setAcademyProgress(next);
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // ignore storage quota
        }
      })
      .catch(() => {
        // local state remains usable if offline
      });

    return () => {
      active = false;
    };
  }, [effectiveUserId]);

  const handleUpdateAcademyProgress = useCallback(
    (patch: Partial<CaregiverAcademyProgress>) => {
      setAcademyProgress((prev) => {
        const merged = recomputeAcademyFlags({
          ...prev,
          ...patch,
          userId: effectiveUserId,
          bestExamScore: Math.max(
            Number(prev.bestExamScore || 0),
            Number(patch.bestExamScore || 0)
          ),
          sbarBestScore: Math.max(
            Number(prev.sbarBestScore || 0),
            Number(patch.sbarBestScore || 0)
          ),
          shiftLogBestScore: Math.max(
            Number(prev.shiftLogBestScore || 0),
            Number(patch.shiftLogBestScore || 0)
          ),
        });

        try {
          localStorage.setItem(
            `vacs_academy_progress_${effectiveUserId}`,
            JSON.stringify(merged)
          );
        } catch {
          // ignore
        }

        fetch(`/api/academy/progress/${encodeURIComponent(effectiveUserId)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(merged),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data?.progress) {
              setAcademyProgress(recomputeAcademyFlags(data.progress));
            }
          })
          .catch(() => {});

        return merged;
      });
    },
    [effectiveUserId]
  );

  const handleAdaptiveExamCompleted = useCallback(
    async (
      scorePct: number,
      passedIds: string[],
      missedIds: string[],
      modeLabel: string
    ) => {
      const mergedPassed = Array.from(
        new Set([...(academyProgress.passedQuestionIds || []), ...passedIds])
      );
      const passedSet = new Set(passedIds);
      const remainingMissed = Array.from(
        new Set([
          ...(academyProgress.missedQuestionIds || []).filter(
            (id) => !passedSet.has(id)
          ),
          ...missedIds,
        ])
      );

      handleUpdateAcademyProgress({
        bestExamScore: Math.max(academyProgress.bestExamScore || 0, scorePct),
        examAttempts: (academyProgress.examAttempts || 0) + 1,
        passedQuestionIds: mergedPassed,
        missedQuestionIds: remainingMissed,
      });

      const uid = auth.currentUser?.uid || user?.uid;
      if (uid) {
        try {
          await addDoc(collection(db, "assessments"), {
            examId: `ADAPTIVE_40_EXAM_${modeLabel}`,
            moduleId: `ADAPTIVE_40_EXAM_${modeLabel}`,
            moduleTitle: `VACS Academy Clinical Readiness (${modeLabel})`,
            studentId: uid,
            studentName:
              user?.fullName || auth.currentUser?.email || "Caregiver",
            assignedZone: academyProgress.assignedZone,
            score: scorePct,
            status: scorePct >= 85 ? "PASSED" : "FAILED",
            submittedAt: new Date().toISOString(),
          });
        } catch {
          // SQLite progress already persisted
        }
      }
    },
    [
      academyProgress.assignedZone,
      academyProgress.bestExamScore,
      academyProgress.examAttempts,
      academyProgress.missedQuestionIds,
      academyProgress.passedQuestionIds,
      handleUpdateAcademyProgress,
      user?.fullName,
      user?.uid,
    ]
  );

  // Sync Firestore courses, SOPs, and course assessments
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

  useEffect(() => {
    const all = getStoredCertificates();
    const staffName = user?.fullName || auth.currentUser?.email || "Grace Nnaji";
    const found =
      all.find(
        (c) =>
          c.staffName.toLowerCase() === staffName.toLowerCase() ||
          c.staffId.toLowerCase() === (user?.uid || "").toLowerCase()
      ) || all[0];
    setCaregiverCert(found || null);
  }, [user]);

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
      setQuizError(
        "Please answer all 3 knowledge check questions before submitting."
      );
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
      const score =
        questions.length > 0
          ? Math.round((correct / questions.length) * 100)
          : 100;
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

  // Compute aggregate readiness percentage tailored by role (Coordinator vs Frontline Caregiver)
  const coordCompletedCount = Array.isArray(
    (academyProgress as any).coordinatorCompletedModuleIds
  )
    ? (academyProgress as any).coordinatorCompletedModuleIds.length
    : 0;
  const coordExamPassed =
    Number((academyProgress as any).coordinatorExamBestScore || 0) >= 85;
  const readinessMilestones = isCoordinator
    ? [
        coordCompletedCount >= 1,
        coordCompletedCount >= 2,
        coordCompletedCount >= 3,
        coordCompletedCount >= 4,
        coordCompletedCount >= 5,
        coordExamPassed,
      ]
    : [
        academyProgress.beginningGatePassed,
        academyProgress.gloveDoffingPassed,
        academyProgress.tedStockingPassed,
        academyProgress.endingGatePassed,
        academyProgress.bestExamScore >= 85,
        (academyProgress.sbarCompletedIds || []).length > 0,
        (academyProgress.shiftLogBestScore || 0) >= 75,
      ];
  const readinessDoneCount = readinessMilestones.filter(Boolean).length;
  const readinessPct = Math.round(
    (readinessDoneCount / readinessMilestones.length) * 100
  );
  const ringCircumference = 2 * Math.PI * 26;
  const ringOffset =
    ringCircumference - (readinessPct / 100) * ringCircumference;

  const navTabs: { id: AcademyTab; label: string; icon: React.ReactNode }[] = isCoordinator
    ? [
        {
          id: "coordinator",
          label: "Manager Guide & Check",
          icon: <Compass size={15} />,
        },
        {
          id: "pocket-guide",
          label: "Quick Help Contacts",
          icon: <PhoneCall size={15} />,
        },
      ]
    : [
        {
          id: "tiered",
          label: "Levels & Lessons",
          icon: <Lock size={15} />,
        },
        ...(isSupervisor
          ? [
              {
                id: "coordinator" as AcademyTab,
                label: "Manager Guide",
                icon: <Compass size={15} />,
              },
            ]
          : []),
        {
          id: "overview",
          label: "All Lessons",
          icon: <GraduationCap size={15} />,
        },
        {
          id: "track-a",
          label: "Hands-On Skills",
          icon: <ShieldCheck size={15} />,
        },
        {
          id: "track-b",
          label: "Health Checks & Practice",
          icon: <Stethoscope size={15} />,
        },
        {
          id: "exam",
          label: "Practice & Main Exam",
          icon: <Award size={15} />,
        },
        {
          id: "shift-log",
          label: "Practice Care Notes",
          icon: <ClipboardCheck size={15} />,
        },
        {
          id: "pocket-guide",
          label: "Quick Help Guide",
          icon: <PhoneCall size={15} />,
        },
      ];

  return (
    <div className="space-y-6">
      {/* Unified Header with Zone Selector & Completion Ring Gauge */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-[#212E61] text-[#CEA663] flex items-center justify-center shrink-0">
              <GraduationCap size={24} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#86602B] uppercase tracking-wider">
                VACS Training Center · {VACS_ACADEMY_CONTACT.motto}
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-[#212E61] tracking-tight break-words">
                Staff Training &amp; Exams
              </h2>
              <p className="text-xs text-[#667085] mt-0.5">
                Learner: {user?.fullName || auth.currentUser?.email || "VACS Staff"} · Dispatch Line: {VACS_ACADEMY_CONTACT.dispatchPhone}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {/* Owerri Zone Selector */}
            <div className="px-3 py-2 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center gap-2">
              <MapPin size={15} className="text-[#212E61] shrink-0" />
              <div className="text-xs">
                <label
                  htmlFor="vacs-zone-select"
                  className="block text-[10px] font-bold uppercase text-[#667085]"
                >
                  Assigned Zone
                </label>
                <select
                  id="vacs-zone-select"
                  value={academyProgress.assignedZone}
                  onChange={(e) =>
                    handleUpdateAcademyProgress({
                      assignedZone: e.target.value as VacsZone,
                    })
                  }
                  className="bg-transparent font-bold text-[#212E61] focus:outline-none cursor-pointer"
                >
                  {VACS_ZONES.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Aggregate Progress Gauge */}
            <div className="px-3.5 py-2 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center gap-3">
              <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
                <svg className="w-14 h-14 -rotate-90" viewBox="0 0 64 64">
                  <circle
                    cx="32"
                    cy="32"
                    r="26"
                    fill="none"
                    stroke="#E6EAF0"
                    strokeWidth="6"
                  />
                  <circle
                    cx="32"
                    cy="32"
                    r="26"
                    fill="none"
                    stroke={readinessPct === 100 ? "#059669" : "#212E61"}
                    strokeWidth="6"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    strokeLinecap="round"
                  />
                </svg>
                <span className="absolute text-xs font-mono font-bold text-[#212E61] tabular-nums">
                  {readinessPct}%
                </span>
              </div>
              <div className="text-xs">
                <p className="font-bold text-[#263044] tabular-nums">
                  {readinessDoneCount} / {readinessMilestones.length} Milestones
                </p>
                <p className="text-[11px] text-[#667085]">
                  {isCoordinator ? "Branch Ops Readiness" : "Clinical Readiness"}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Credential Banner */}
        {isCoordinator ? (
          coordCompletedCount >= 5 && coordExamPassed ? (
            <div className="p-4 rounded-xl bg-gradient-to-r from-[#212E61] to-[#263044] text-white border border-[#CEA663] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#CEA663] text-[#212E61] flex items-center justify-center shrink-0">
                  <ShieldCheck size={22} />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#CEA663]">
                    Branch Leadership Cleared
                  </p>
                  <h3 className="text-sm sm:text-base font-bold">
                    VACS Branch Coordinator Operations Ready ({academyProgress.assignedZone})
                  </h3>
                </div>
              </div>
              <span className="text-xs font-mono text-[#CEA663] font-semibold tabular-nums">
                5/5 Modules · Competency {Number((academyProgress as any).coordinatorExamBestScore || 0)}%
              </span>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] flex flex-wrap items-center justify-between gap-2 text-xs text-[#263044]">
              <span>
                Review all <strong>5 Coordinator Operations Modules</strong>, walk through the{" "}
                <strong>Role Operations Playbook</strong>, and score{" "}
                <strong>85%+ on the Operations Competency Check</strong> before managing live branch shifts.
              </span>
              <span className="font-mono font-bold text-[#212E61] tabular-nums">
                Competency: {Number((academyProgress as any).coordinatorExamBestScore || 0)}%
              </span>
            </div>
          )
        ) : academyProgress.isRnVerifiedReady ? (
          <div className="p-4 rounded-xl bg-gradient-to-r from-[#212E61] to-[#263044] text-white border border-[#CEA663] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#CEA663] text-[#212E61] flex items-center justify-center shrink-0">
                <ShieldCheck size={22} />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#CEA663]">
                  Credential Unlocked
                </p>
                <h3 className="text-sm sm:text-base font-bold">
                  VACS RN-Verified Caregiver Ready ({academyProgress.assignedZone})
                </h3>
              </div>
            </div>
            <span className="text-xs font-mono text-[#CEA663] font-semibold">
              Track A Passed · Exam {academyProgress.bestExamScore}% · SBAR Cleared
            </span>
          </div>
        ) : (
          <div className="p-3.5 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] flex flex-wrap items-center justify-between gap-2 text-xs text-[#263044]">
            <span>
              Complete <strong>Track A Skills Lab</strong>, pass at least one{" "}
              <strong>Nurse Eunice SBAR Escalation</strong>, and score{" "}
              <strong>85%+ on the 40-Question Exam</strong> to unlock{" "}
              <strong className="text-[#212E61]">VACS RN-Verified Caregiver Ready</strong>.
            </span>
            <span className="font-mono font-bold text-[#212E61] tabular-nums">
              Best Exam: {academyProgress.bestExamScore}%
            </span>
          </div>
        )}

        {/* Workspace Navigation Tabs */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E6EAF0]">
          {navTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer",
                activeTab === tab.id
                  ? "bg-[#212E61] text-white border-[#212E61]"
                  : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0] hover:bg-white hover:border-[#212E61]/40"
              )}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Super Admin / RN Supervisor General Exam Timer & Open/Close Controls */}
      {isSupervisor && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Clock size={16} className="text-[#212E61] shrink-0" />
              <h3 className="text-sm font-bold text-[#212E61]">
                Exam Timer &amp; Access Settings ({isSuperAdmin ? "Super Admin Control" : "Supervisor Control"})
              </h3>
              <span
                className={cn(
                  "px-2.5 py-0.5 rounded-full text-[11px] font-bold border",
                  examSettings.examOpen
                    ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                    : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                )}
              >
                {examSettings.examOpen ? "Exam Open" : "Closed for Prep"}
              </span>
            </div>
            <p className="text-xs text-[#667085]">
              Choose how many minutes learners get once they start, and open or close the exam after study prep.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs font-semibold text-[#212E61]">
              <span>General Timer:</span>
              <select
                value={examSettings.durationMinutes}
                disabled={savingExamSettings}
                onChange={(e) =>
                  handleUpdateExamSettings({ durationMinutes: Number(e.target.value) })
                }
                className="bg-transparent font-bold text-[#212E61] focus:outline-none cursor-pointer"
              >
                {[15, 20, 30, 45, 60, 90].map((mins) => (
                  <option key={mins} value={mins}>
                    {mins} mins
                  </option>
                ))}
              </select>
            </label>

            <Button
              type="button"
              disabled={savingExamSettings}
              onClick={() =>
                handleUpdateExamSettings({ examOpen: !examSettings.examOpen })
              }
              className={cn(
                "h-10 px-4 rounded-xl text-xs font-bold gap-1.5",
                examSettings.examOpen
                  ? "bg-[#92400E] hover:bg-[#78350F] text-white"
                  : "bg-[#065F46] hover:bg-[#064E3B] text-white"
              )}
            >
              {examSettings.examOpen ? <Lock size={14} /> : <Unlock size={14} />}
              {examSettings.examOpen ? "Close Exam (Study Prep)" : "Open Exam Now"}
            </Button>

            <Link
              to={isSuperAdmin ? "/admin/superadmin/cms" : "/admin/rm/cms"}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] text-xs font-bold text-[#212E61] transition-colors"
            >
              <BookOpen size={14} />
              Edit Lessons &amp; Uploads
            </Link>
          </div>
        </div>
      )}

      {/* Tab Content Views */}
      {activeTab === "coordinator" && (
        <CoordinatorOperationsTab
          effectiveUserId={effectiveUserId}
          user={user}
          progressPayload={academyProgress}
          onSaveCoordinatorProgress={handleUpdateAcademyProgress}
        />
      )}

      {activeTab === "tiered" && !isCoordinator && (
        <TieredCurriculumTab
          effectiveUserId={effectiveUserId}
          user={user}
          examSettings={examSettings}
          canBypassExamGate={isSupervisor}
        />
      )}

      {activeTab === "track-a" && (
        <TrackASkillsLabTab
          progress={academyProgress}
          onUpdateProgress={handleUpdateAcademyProgress}
        />
      )}

      {activeTab === "track-b" && (
        <TrackBRoleplayAndVitalsTab
          progress={academyProgress}
          onUpdateProgress={handleUpdateAcademyProgress}
        />
      )}

      {activeTab === "exam" && (
        <AdaptiveAssessmentTab
          progress={academyProgress}
          onExamCompleted={handleAdaptiveExamCompleted}
          examSettings={examSettings}
          canBypassExamGate={isSupervisor}
        />
      )}

      {activeTab === "shift-log" && (
        <ShiftLogSandboxTab
          progress={academyProgress}
          onUpdateProgress={handleUpdateAcademyProgress}
        />
      )}

      {activeTab === "pocket-guide" && <ShiftCompanionPocketGuide />}

      {activeTab === "overview" && (
        <div className="space-y-6">
          {/* Quick-Launch Cards to Interactive Labs */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <button
              type="button"
              onClick={() => setActiveTab("track-a")}
              className="text-left bg-white border border-[#E6EAF0] hover:border-[#212E61] rounded-2xl p-4 space-y-2 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#86602B] uppercase">Track A</span>
                <span className="text-xs font-mono font-bold text-[#212E61]">
                  {academyProgress.trackACompleted ? "Complete" : "Open Lab"}
                </span>
              </div>
              <h4 className="text-sm font-bold text-[#212E61]">Hands-On Skills Lab</h4>
              <p className="text-xs text-[#667085]">
                Beginning/Ending gates, 20s hand hygiene, glove doffing &amp; TED stockings.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("track-b")}
              className="text-left bg-white border border-[#E6EAF0] hover:border-[#212E61] rounded-2xl p-4 space-y-2 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#86602B] uppercase">Track B</span>
                <span className="text-xs font-mono font-bold text-[#212E61] tabular-nums">
                  SBAR Best: {academyProgress.sbarBestScore}%
                </span>
              </div>
              <h4 className="text-sm font-bold text-[#212E61]">Vitals &amp; Nurse Eunice AI</h4>
              <p className="text-xs text-[#667085]">
                Adult vital thresholds and live SBAR emergency call roleplay simulator.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("exam")}
              className="text-left bg-white border border-[#E6EAF0] hover:border-[#212E61] rounded-2xl p-4 space-y-2 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#86602B] uppercase">Assessment</span>
                <span className="text-xs font-mono font-bold text-[#212E61] tabular-nums">
                  Best: {academyProgress.bestExamScore}%
                </span>
              </div>
              <h4 className="text-sm font-bold text-[#212E61]">40-Question Exam</h4>
              <p className="text-xs text-[#667085]">
                Certification exam (85% pass) with instant rationale and AI remediation.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("shift-log")}
              className="text-left bg-white border border-[#E6EAF0] hover:border-[#212E61] rounded-2xl p-4 space-y-2 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#86602B] uppercase">Sandbox</span>
                <span className="text-xs font-mono font-bold text-[#212E61] tabular-nums">
                  Log Best: {academyProgress.shiftLogBestScore}%
                </span>
              </div>
              <h4 className="text-sm font-bold text-[#212E61]">Digital Shift Log</h4>
              <p className="text-xs text-[#667085]">
                Practice logging vitals, meal %, hydration mL, and non-medical scope notes.
              </p>
            </button>
          </div>

          {statusBanner && (
            <div className="p-4 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-sm font-semibold flex items-center gap-2">
              <CheckCircle2 size={18} className="shrink-0" />
              <span className="min-w-0 break-words">{statusBanner}</span>
            </div>
          )}

          {/* Certificate 1: Field Operations Clearance Tracker Card */}
          {caregiverCert && (
            <div className="bg-white border-2 border-[#CEA663]/50 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-xl bg-[#212E61] text-[#CEA663] flex items-center justify-center font-bold shadow">
                    <Award className="w-7 h-7" />
                  </div>
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#86602B]">
                      Caregiver Credential &amp; Field Clearance
                    </div>
                    <h3 className="text-lg sm:text-xl font-bold text-[#212E61]">
                      Certificate 1: Field Operations Clearance
                    </h3>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      Rank: {caregiverCert.rankFullName} ({caregiverCert.rank}) · Ref:{" "}
                      {caregiverCert.id}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {caregiverCert.canDownload ? (
                    <button
                      onClick={() => setPreviewCertModal(true)}
                      className="bg-gradient-to-r from-[#CEA663] to-[#ECC876] hover:from-[#c29b56] hover:to-[#dbb562] text-[#212E61] font-extrabold px-5 py-2.5 rounded-xl text-xs flex items-center gap-2 shadow transition cursor-pointer"
                    >
                      <Printer className="w-4 h-4" /> Download Certificate
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-3 py-1.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl text-xs font-semibold flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-amber-700" /> Awaiting Super Admin Final Approval to Download
                      </span>
                      <button
                        onClick={() => setPreviewCertModal(true)}
                        className="px-3 py-1.5 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 transition flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> Preview Clearance Record
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* 3-Step Lifecycle Progress Tracker */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                <div
                  className={`p-3.5 rounded-xl border ${
                    caregiverCert.academyCompleted
                      ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                      : "bg-slate-50 border-slate-200 text-slate-600"
                  }`}
                >
                  <div className="flex items-center justify-between font-bold text-xs">
                    <span>Step 1: Academy Completed</span>
                    {caregiverCert.academyCompleted ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <span className="text-[10px] text-slate-500">In Progress</span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1">
                    {caregiverCert.academyCompleted
                      ? `Completed: ${caregiverCert.academyCompletedAtWAT || "Verified"}`
                      : "Complete all knowledge check quizzes"}
                  </p>
                </div>

                <div
                  className={`p-3.5 rounded-xl border ${
                    caregiverCert.fieldCleared
                      ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                      : "bg-amber-50 border-amber-200 text-amber-900"
                  }`}
                >
                  <div className="flex items-center justify-between font-bold text-xs">
                    <span>Step 2: Dual Field Clearance</span>
                    {caregiverCert.fieldCleared ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <span className="text-[10px] text-amber-700">Awaiting Sign</span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-1 space-y-0.5">
                    <div>RN Sign: {caregiverCert.rnApproved ? "Approved" : "Pending RN Review"}</div>
                    <div>
                      Coord/Admin:{" "}
                      {caregiverCert.coordinatorOrAdminApproved ? "Approved" : "Pending Review"}
                    </div>
                  </div>
                </div>

                <div
                  className={`p-3.5 rounded-xl border ${
                    caregiverCert.superAdminApproved
                      ? "bg-blue-50 border-blue-200 text-blue-900"
                      : "bg-amber-50 border-amber-200 text-amber-900"
                  }`}
                >
                  <div className="flex items-center justify-between font-bold text-xs">
                    <span>Step 3: Super Admin Release</span>
                    {caregiverCert.superAdminApproved ? (
                      <Unlock className="w-4 h-4 text-blue-600" />
                    ) : (
                      <Lock className="w-4 h-4 text-amber-700" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1">
                    {caregiverCert.superAdminApproved
                      ? `Approved by ${caregiverCert.superAdminApprovedBy}`
                      : "Download locked until Super Admin approval"}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Core Modules & Knowledge Check Quizzes */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-3 min-w-0">
              <div className="flex items-center justify-between px-1">
                <p className="text-xs font-semibold text-[#667085] uppercase tracking-wider">
                  Core Training Modules
                </p>
                <span className="text-xs font-bold text-[#212E61] tabular-nums">
                  {earnedCourseIds.size}/{courses.length} ({completionPct}%)
                </span>
              </div>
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
                          className={
                            active ? "text-[#A7F3D0] shrink-0" : "text-[#065F46] shrink-0"
                          }
                        />
                      ) : (
                        <BookOpen
                          size={20}
                          className={
                            active ? "text-white/90 shrink-0" : "text-[#667085] shrink-0"
                          }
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
                      {result.passed
                        ? "Module Completed: Certificate Earned"
                        : "Review Lesson and Try Again"}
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
                    <p className="text-sm font-semibold text-[#212E61]">
                      {selectedCourse.summary}
                    </p>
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
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <FileText size={18} className="text-[#212E61] shrink-0" />
                <h3 className="text-lg font-bold text-[#263044]">
                  Standard Operating Guidelines (Published via VACS CMS)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("pocket-guide")}
                className="text-xs font-bold text-[#212E61] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Compass size={14} /> Open Pocket Guide
              </button>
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
                  <h4 className="text-sm font-bold text-[#263044] break-words">
                    {sop.title}
                  </h4>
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
      )}

      {/* Rich Certificate Preview Modal */}
      {previewCertModal && caregiverCert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 overflow-y-auto">
          <div className="max-w-5xl w-full my-8">
            <RichVacsCertificate
              certificate={caregiverCert}
              showWorkflowStamps={true}
              onClose={() => setPreviewCertModal(false)}
              allowTemplateToggle={true}
            />
          </div>
        </div>
      )}
    </div>
  );
}
