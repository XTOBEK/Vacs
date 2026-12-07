import React, { useState } from "react";
import { CheckCircle2, ClipboardCheck, Send, ShieldAlert, ShieldCheck } from "lucide-react";
import {
  CaregiverAcademyProgress,
  SHIFT_LOG_SCENARIOS,
} from "../../../lib/vacsAcademyData";
import { cn } from "../../../lib/utils";
import { Button } from "../../ui/Button";

interface ShiftLogSandboxTabProps {
  progress: CaregiverAcademyProgress;
  onUpdateProgress: (patch: Partial<CaregiverAcademyProgress>) => void;
}

interface ShiftLogEvaluation {
  score: number;
  objectivityPassed: boolean;
  vitalsAccuracyPassed: boolean;
  scopeCompliancePassed: boolean;
  redFlagEscalated: boolean;
  nurseEuniceFeedback: string;
  suggestedRevision: string;
}

export default function ShiftLogSandboxTab({
  progress,
  onUpdateProgress,
}: ShiftLogSandboxTabProps) {
  const [scenarioId, setScenarioId] = useState<string>(SHIFT_LOG_SCENARIOS[0].id);
  const [bp, setBp] = useState("");
  const [hr, setHr] = useState("");
  const [rr, setRr] = useState("");
  const [spo2, setSpo2] = useState("");
  const [temp, setTemp] = useState("");
  const [mealPercent, setMealPercent] = useState("");
  const [fluidMl, setFluidMl] = useState("");
  const [narrative, setNarrative] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<ShiftLogEvaluation | null>(null);

  const scenario =
    SHIFT_LOG_SCENARIOS.find((s) => s.id === scenarioId) || SHIFT_LOG_SCENARIOS[0];

  const handleSelectScenario = (id: string) => {
    setScenarioId(id);
    setEvaluation(null);
    setErrorMsg(null);
  };

  const handleSubmitLog = async () => {
    if (!narrative.trim()) {
      setErrorMsg("Enter your objective narrative shift observation before submitting.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const resp = await fetch("/api/academy/evaluate-shift-log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scenarioTitle: scenario.title,
          scenarioPrompt: scenario.prompt,
          logEntry: {
            bp: bp.trim(),
            hr: hr.trim(),
            rr: rr.trim(),
            spo2: spo2.trim(),
            temp: temp.trim(),
            mealPercent: mealPercent.trim(),
            fluidMl: fluidMl.trim(),
            narrative: narrative.trim(),
          },
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.message || data?.error || "Could not evaluate shift log.");
      }

      const evalResult = data.evaluation as ShiftLogEvaluation;
      setEvaluation(evalResult);
      onUpdateProgress({
        shiftLogBestScore: Math.max(
          progress.shiftLogBestScore || 0,
          Number(evalResult.score || 0)
        ),
      });
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to evaluate shift log.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#EEF6F6] border border-[#A3C7CF] rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
            VACS Digital Shift Log Sandbox
          </p>
          <h3 className="text-lg sm:text-xl font-bold text-[#263044]">
            Practice Objective Family &amp; RN Documentation
          </h3>
          <p className="text-xs sm:text-sm text-[#263044]/80">
            Log exact vital signs, meal %, mL hydration, and observable facts without vague statements or unauthorized medical diagnoses.
          </p>
        </div>
        <div className="shrink-0">
          <span className="px-3.5 py-2 rounded-xl bg-white border border-[#A3C7CF] text-xs font-bold text-[#212E61] tabular-nums">
            Best Log Score: {progress.shiftLogBestScore || 0}%
          </span>
        </div>
      </div>

      {/* Scenario Selector */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap gap-2">
          {SHIFT_LOG_SCENARIOS.map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => handleSelectScenario(sc.id)}
              className={cn(
                "px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer",
                sc.id === scenario.id
                  ? "bg-[#212E61] text-white border-[#212E61]"
                  : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0] hover:bg-white"
              )}
            >
              {sc.title}
            </button>
          ))}
        </div>

        <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-1.5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
            Shift Scenario Brief
          </p>
          <p className="text-sm text-[#263044] leading-relaxed">{scenario.prompt}</p>
        </div>

        {/* Structured Inputs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-[#212E61] mb-1">BP (mmHg)</label>
            <input
              type="text"
              value={bp}
              onChange={(e) => setBp(e.target.value)}
              placeholder="144/88"
              className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] focus:bg-white focus:border-[#212E61] focus:outline-none text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#212E61] mb-1">HR (bpm)</label>
            <input
              type="text"
              value={hr}
              onChange={(e) => setHr(e.target.value)}
              placeholder="82"
              className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] focus:bg-white focus:border-[#212E61] focus:outline-none text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#212E61] mb-1">RR (/min)</label>
            <input
              type="text"
              value={rr}
              onChange={(e) => setRr(e.target.value)}
              placeholder="18"
              className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] focus:bg-white focus:border-[#212E61] focus:outline-none text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#212E61] mb-1">SpO2 (%)</label>
            <input
              type="text"
              value={spo2}
              onChange={(e) => setSpo2(e.target.value)}
              placeholder="97"
              className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] focus:bg-white focus:border-[#212E61] focus:outline-none text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#212E61] mb-1">Temp (C)</label>
            <input
              type="text"
              value={temp}
              onChange={(e) => setTemp(e.target.value)}
              placeholder="37.8"
              className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] focus:bg-white focus:border-[#212E61] focus:outline-none text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#212E61] mb-1">Meal (%)</label>
            <input
              type="text"
              value={mealPercent}
              onChange={(e) => setMealPercent(e.target.value)}
              placeholder="75"
              className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] focus:bg-white focus:border-[#212E61] focus:outline-none text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#212E61] mb-1">Fluid (mL)</label>
            <input
              type="text"
              value={fluidMl}
              onChange={(e) => setFluidMl(e.target.value)}
              placeholder="350"
              className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] focus:bg-white focus:border-[#212E61] focus:outline-none text-sm font-mono tabular-nums"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-[#212E61]">
            Objective Caregiver Shift Observation Note (WAT)
          </label>
          <textarea
            rows={4}
            value={narrative}
            onChange={(e) => setNarrative(e.target.value)}
            placeholder="Record factual observations, skin integrity checks, mobility safety (dangled 2 min), exact meal % and fluid mL, and any warning/critical vitals escalated to the RN..."
            className="w-full rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] focus:bg-white focus:border-[#212E61] focus:outline-none p-3.5 text-sm text-[#263044]"
          />
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold flex items-center gap-2">
            <ShieldAlert size={16} />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex justify-end">
          <Button
            type="button"
            disabled={submitting}
            onClick={handleSubmitLog}
            className="h-11 px-6 rounded-xl text-xs font-bold gap-2"
          >
            <Send size={14} />
            {submitting ? "Nurse Eunice Evaluating..." : "Submit Practice Shift Log"}
          </Button>
        </div>

        {evaluation && (
          <div className="p-5 rounded-2xl border border-[#212E61]/20 bg-[#F7F8FA] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ClipboardCheck size={20} className="text-[#212E61]" />
                <h4 className="text-base font-bold text-[#212E61]">
                  Nurse Eunice Shift Log Grading
                </h4>
              </div>
              <span className="text-2xl font-mono font-bold text-[#212E61] tabular-nums">
                {evaluation.score}/100
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {[
                { label: "Objectivity & Metrics", ok: evaluation.objectivityPassed },
                { label: "Vitals Accuracy", ok: evaluation.vitalsAccuracyPassed },
                { label: "Non-Medical Scope", ok: evaluation.scopeCompliancePassed },
                { label: "Red-Flag Escalation", ok: evaluation.redFlagEscalated },
              ].map((item) => (
                <div
                  key={item.label}
                  className={cn(
                    "p-2.5 rounded-xl border font-semibold flex items-center gap-1.5",
                    item.ok
                      ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                      : "bg-amber-50 border-amber-200 text-amber-900"
                  )}
                >
                  {item.ok ? <CheckCircle2 size={14} /> : <ShieldCheck size={14} />}
                  <span>{item.label}</span>
                </div>
              ))}
            </div>

            <div className="p-3.5 rounded-xl bg-white border border-[#E6EAF0] text-sm text-[#263044] leading-relaxed">
              <strong className="text-[#212E61]">Feedback:</strong> {evaluation.nurseEuniceFeedback}
            </div>

            <div className="p-3.5 rounded-xl bg-white border border-[#CEA663]/50 text-xs sm:text-sm text-[#263044] leading-relaxed">
              <strong className="text-[#86602B]">Model Documentation Example:</strong>{" "}
              {evaluation.suggestedRevision}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
