import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import {
  ADAPTIVE_40_QUESTIONS,
  CaregiverAcademyProgress,
  QuizQuestion,
} from "../../../lib/vacsAcademyData";
import { cn } from "../../../lib/utils";
import { Button } from "../../ui/Button";

type ExamMode =
  | "ALL_40"
  | "RED_FLAGS"
  | "REMEDIATION"
  | "VITALS"
  | "INFECTION_CONTROL"
  | "ESCALATION"
  | "ETHICS_DIGNITY";

interface AdaptiveAssessmentTabProps {
  progress: CaregiverAcademyProgress;
  onExamCompleted: (
    scorePct: number,
    passedIds: string[],
    missedIds: string[],
    modeLabel: string
  ) => void;
}

export default function AdaptiveAssessmentTab({
  progress,
  onExamCompleted,
}: AdaptiveAssessmentTabProps) {
  const [mode, setMode] = useState<ExamMode>("ALL_40");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, "A" | "B" | "C" | "D">>({});
  const [finished, setFinished] = useState(false);
  const [coachingMap, setCoachingMap] = useState<Record<string, string>>({});
  const [coachingLoadingId, setCoachingLoadingId] = useState<string | null>(null);
  const [coachingError, setCoachingError] = useState<string | null>(null);

  const missedSet = useMemo(
    () => new Set(progress.missedQuestionIds || []),
    [progress.missedQuestionIds]
  );

  const activeQuestions: QuizQuestion[] = useMemo(() => {
    if (mode === "ALL_40") return ADAPTIVE_40_QUESTIONS;
    if (mode === "RED_FLAGS") return ADAPTIVE_40_QUESTIONS.filter((q) => q.isRedFlagScenario);
    if (mode === "REMEDIATION") {
      return ADAPTIVE_40_QUESTIONS.filter((q) => missedSet.has(q.id));
    }
    return ADAPTIVE_40_QUESTIONS.filter((q) => q.category === mode);
  }, [mode, missedSet]);

  const currentQuestion = activeQuestions[currentIndex] || null;
  const answeredCount = activeQuestions.filter((q) => Boolean(selectedAnswers[q.id])).length;

  const handleChangeMode = (nextMode: ExamMode) => {
    setMode(nextMode);
    setCurrentIndex(0);
    setSelectedAnswers({});
    setFinished(false);
    setCoachingError(null);
  };

  const handleChooseOption = (qId: string, optionKey: "A" | "B" | "C" | "D") => {
    if (selectedAnswers[qId]) return; // lock answer so instant rationale is educational
    setSelectedAnswers((prev) => ({ ...prev, [qId]: optionKey }));
  };

  const handleFinishRun = () => {
    if (activeQuestions.length === 0) return;
    const passedIds: string[] = [];
    const missedIds: string[] = [];

    activeQuestions.forEach((q) => {
      if (selectedAnswers[q.id] === q.correctOptionKey) {
        passedIds.push(q.id);
      } else {
        missedIds.push(q.id);
      }
    });

    const scorePct = Math.round((passedIds.length / activeQuestions.length) * 100);
    setFinished(true);
    onExamCompleted(scorePct, passedIds, missedIds, mode);
  };

  const handleFetchCoaching = async (q: QuizQuestion) => {
    setCoachingLoadingId(q.id);
    setCoachingError(null);
    const chosenKey = selectedAnswers[q.id];
    const chosenText = q.options.find((o) => o.optionKey === chosenKey)?.text || "No answer";
    const correctText = q.options.find((o) => o.optionKey === q.correctOptionKey)?.text || "";

    try {
      const resp = await fetch("/api/academy/remediate-question", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionText: q.questionText,
          chosenOption: chosenKey ? `${chosenKey}: ${chosenText}` : "Unanswered",
          correctOption: `${q.correctOptionKey}: ${correctText}`,
          rationale: q.rationale,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.message || data?.error || "Could not get Nurse Eunice coaching.");
      }
      setCoachingMap((prev) => ({ ...prev, [q.id]: data.coaching }));
    } catch (err: any) {
      setCoachingError(err?.message || "Failed to fetch Nurse Eunice coaching.");
    } finally {
      setCoachingLoadingId(null);
    }
  };

  const modeTabs: { id: ExamMode; label: string }[] = [
    { id: "ALL_40", label: "Full 40-Q Certification Exam (>= 85%)" },
    { id: "RED_FLAGS", label: "Red-Flag Scenarios (15)" },
    { id: "VITALS", label: "Vitals (10)" },
    { id: "INFECTION_CONTROL", label: "Infection Control (8)" },
    { id: "ESCALATION", label: "Escalation (12)" },
    { id: "ETHICS_DIGNITY", label: "Ethics & Dignity (10)" },
    {
      id: "REMEDIATION",
      label: `Adaptive Remediation (${(progress.missedQuestionIds || []).length})`,
    },
  ];

  const runPassedCount = activeQuestions.filter(
    (q) => selectedAnswers[q.id] === q.correctOptionKey
  ).length;
  const runScorePct = activeQuestions.length
    ? Math.round((runPassedCount / activeQuestions.length) * 100)
    : 0;
  const runMissedQuestions = activeQuestions.filter(
    (q) => selectedAnswers[q.id] !== q.correctOptionKey
  );

  return (
    <div className="space-y-6">
      {/* Header & Mode Selector */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
              Adaptive Clinical Safety &amp; Vital Signs Assessment Engine
            </p>
            <h3 className="text-lg sm:text-xl font-bold text-[#263044]">
              40-Question Certification Exam &amp; Adaptive Remediation
            </h3>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="px-3.5 py-2 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs font-bold text-[#212E61] tabular-nums">
              Best Score: {progress.bestExamScore}% (Pass: 85%)
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {modeTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleChangeMode(tab.id)}
              className={cn(
                "px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer",
                mode === tab.id
                  ? "bg-[#212E61] text-white border-[#212E61]"
                  : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0] hover:bg-white"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeQuestions.length === 0 ? (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-10 text-center space-y-3">
          <CheckCircle2 size={36} className="text-emerald-600 mx-auto" />
          <h4 className="text-lg font-bold text-[#263044]">No Missed Questions to Remediate</h4>
          <p className="text-sm text-[#667085] max-w-md mx-auto">
            You do not have any missed items queued for remediation. Take the Full 40-Question Certification Exam or practice Red-Flag Scenarios above.
          </p>
        </div>
      ) : finished ? (
        /* Summary & Adaptive Remediation Coaching */
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E6EAF0]">
            <div className="flex items-center gap-3.5">
              <div
                className={cn(
                  "w-14 h-14 rounded-2xl flex items-center justify-center border shrink-0",
                  runScorePct >= 85
                    ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                    : "bg-amber-50 text-amber-800 border-amber-200"
                )}
              >
                {runScorePct >= 85 ? <Award size={28} /> : <AlertCircle size={28} />}
              </div>
              <div>
                <h4 className="text-xl font-bold text-[#263044]">
                  {runScorePct >= 85
                    ? "Certification Benchmark Met (85%+)"
                    : "Below 85% Benchmark: Adaptive Remediation Ready"}
                </h4>
                <p className="text-sm text-[#667085] tabular-nums">
                  You answered {runPassedCount} of {activeQuestions.length} scenarios correctly ({runScorePct}%).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleChangeMode(mode)}
                className="h-10 px-4 rounded-xl text-xs font-bold gap-1.5"
              >
                <RotateCcw size={14} /> Retake This Set
              </Button>
              {runMissedQuestions.length > 0 && (
                <Button
                  type="button"
                  onClick={() => handleChangeMode("REMEDIATION")}
                  className="h-10 px-4 rounded-xl text-xs font-bold"
                >
                  Practice {runMissedQuestions.length} Missed Questions
                </Button>
              )}
            </div>
          </div>

          {coachingError && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold flex items-center gap-2">
              <ShieldAlert size={16} />
              <span>{coachingError}</span>
            </div>
          )}

          {runMissedQuestions.length > 0 && (
            <div className="space-y-4">
              <h5 className="text-sm font-bold uppercase tracking-wider text-[#212E61]">
                Missed Questions Review &amp; Nurse Eunice AI Coaching
              </h5>
              {runMissedQuestions.map((q) => (
                <div
                  key={q.id}
                  className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#212E61] font-mono">
                      {q.id} · {q.category.replace("_", " ")}
                    </span>
                    <button
                      type="button"
                      disabled={coachingLoadingId === q.id}
                      onClick={() => handleFetchCoaching(q)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#212E61] text-[#CEA663] text-xs font-bold hover:opacity-95 disabled:opacity-60 cursor-pointer"
                    >
                      <Sparkles size={13} />
                      {coachingLoadingId === q.id
                        ? "Asking Nurse Eunice..."
                        : "Get Nurse Eunice Coaching"}
                    </button>
                  </div>
                  <p className="text-sm font-bold text-[#263044]">{q.questionText}</p>
                  <p className="text-xs text-emerald-800 font-semibold">
                    Correct Answer ({q.correctOptionKey}):{" "}
                    {q.options.find((o) => o.optionKey === q.correctOptionKey)?.text}
                  </p>
                  <p className="text-xs text-[#667085] leading-relaxed">{q.rationale}</p>
                  {coachingMap[q.id] && (
                    <div className="p-3.5 rounded-xl bg-white border border-[#CEA663]/50 text-xs sm:text-sm text-[#263044] leading-relaxed">
                      <strong className="text-[#212E61]">Nurse Eunice:</strong> {coachingMap[q.id]}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : currentQuestion ? (
        /* Interactive Question Runner */
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5">
          {/* Progress Bar + Question Jump Grid */}
          <div className="space-y-3 pb-4 border-b border-[#E6EAF0]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#212E61] tabular-nums">
              <span>
                Question {currentIndex + 1} of {activeQuestions.length} ({currentQuestion.id})
              </span>
              <span>
                Answered: {answeredCount} / {activeQuestions.length}
              </span>
            </div>
            <div className="w-full h-2 bg-[#F7F8FA] rounded-full overflow-hidden border border-[#E6EAF0]">
              <div
                className="h-full bg-[#212E61] transition-all"
                style={{ width: `${Math.round((answeredCount / activeQuestions.length) * 100)}%` }}
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {activeQuestions.map((q, idx) => {
                const ans = selectedAnswers[q.id];
                const isCorrect = ans && ans === q.correctOptionKey;
                const isWrong = ans && ans !== q.correctOptionKey;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={cn(
                      "w-7 h-7 rounded-lg text-[11px] font-bold tabular-nums border cursor-pointer transition-colors",
                      idx === currentIndex
                        ? "ring-2 ring-[#CEA663] border-[#212E61] bg-[#212E61] text-white"
                        : isCorrect
                          ? "bg-emerald-100 border-emerald-300 text-emerald-900"
                          : isWrong
                            ? "bg-rose-100 border-rose-300 text-rose-900"
                            : "bg-[#F7F8FA] border-[#E6EAF0] text-[#667085]"
                    )}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Question Text */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className="px-2.5 py-1 rounded-lg bg-[#EEF6F6] text-[#212E61] border border-[#A3C7CF]">
                {currentQuestion.category.replace("_", " ")}
              </span>
              {currentQuestion.isRedFlagScenario && (
                <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-800 border border-rose-200">
                  Critical Red-Flag Scenario
                </span>
              )}
            </div>
            <h4 className="text-base sm:text-lg font-bold text-[#263044] leading-snug pt-1">
              {currentQuestion.questionText}
            </h4>
          </div>

          {/* Answer Options */}
          <div className="space-y-2.5">
            {currentQuestion.options.map((opt) => {
              const chosen = selectedAnswers[currentQuestion.id];
              const isChosen = chosen === opt.optionKey;
              const isCorrect = opt.optionKey === currentQuestion.correctOptionKey;
              const revealed = Boolean(chosen);

              return (
                <button
                  key={opt.optionKey}
                  type="button"
                  disabled={revealed}
                  onClick={() => handleChooseOption(currentQuestion.id, opt.optionKey)}
                  className={cn(
                    "w-full text-left p-4 rounded-xl border text-sm font-medium transition-colors flex items-start gap-3 cursor-pointer disabled:cursor-default",
                    !revealed
                      ? "bg-[#F7F8FA] border-[#E6EAF0] text-[#263044] hover:bg-white hover:border-[#212E61]"
                      : isCorrect
                        ? "bg-emerald-50 border-emerald-400 text-emerald-950"
                        : isChosen
                          ? "bg-rose-50 border-rose-400 text-rose-950"
                          : "bg-[#F7F8FA] border-[#E6EAF0] text-[#667085] opacity-75"
                  )}
                >
                  <span
                    className={cn(
                      "w-7 h-7 rounded-lg font-mono font-bold text-xs flex items-center justify-center shrink-0 border",
                      revealed && isCorrect
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : revealed && isChosen
                          ? "bg-rose-600 text-white border-rose-600"
                          : "bg-white text-[#212E61] border-[#E6EAF0]"
                    )}
                  >
                    {opt.optionKey}
                  </span>
                  <span className="leading-relaxed">{opt.text}</span>
                </button>
              );
            })}
          </div>

          {/* Immediate Clinical Rationale */}
          {selectedAnswers[currentQuestion.id] && (
            <div
              className={cn(
                "p-4 rounded-xl border text-xs sm:text-sm leading-relaxed space-y-1",
                selectedAnswers[currentQuestion.id] === currentQuestion.correctOptionKey
                  ? "bg-emerald-50 border-emerald-200 text-emerald-950"
                  : "bg-amber-50 border-amber-200 text-amber-950"
              )}
            >
              <p className="font-bold">
                {selectedAnswers[currentQuestion.id] === currentQuestion.correctOptionKey
                  ? "Correct Clinical Decision"
                  : `Incorrect - Correct Choice is ${currentQuestion.correctOptionKey}`}
              </p>
              <p>{currentQuestion.rationale}</p>
            </div>
          )}

          {/* Navigation Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E6EAF0]">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                className="h-10 px-4 rounded-xl text-xs font-bold gap-1"
              >
                <ChevronLeft size={15} /> Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={currentIndex >= activeQuestions.length - 1}
                onClick={() =>
                  setCurrentIndex((i) => Math.min(activeQuestions.length - 1, i + 1))
                }
                className="h-10 px-4 rounded-xl text-xs font-bold gap-1"
              >
                Next <ChevronRight size={15} />
              </Button>
            </div>

            <Button
              type="button"
              onClick={handleFinishRun}
              disabled={answeredCount === 0}
              className="h-10 px-5 rounded-xl text-xs font-bold"
            >
              Finish &amp; Record Score ({answeredCount}/{activeQuestions.length})
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
