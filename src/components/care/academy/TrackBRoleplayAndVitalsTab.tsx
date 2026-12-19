import React, { useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Mic,
  MicOff,
  PhoneCall,
  Send,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import {
  ADULT_VITAL_RANGES,
  AI_ROLEPLAY_SCENARIOS,
  CaregiverAcademyProgress,
  CRITICAL_SCENARIO_PROTOCOLS,
  SimulationScenario,
  VACS_ACADEMY_CONTACT,
} from "../../../lib/vacsAcademyData";
import { cn } from "../../../lib/utils";
import { Button } from "../../ui/Button";

interface TrackBRoleplayAndVitalsTabProps {
  progress: CaregiverAcademyProgress;
  onUpdateProgress: (patch: Partial<CaregiverAcademyProgress>) => void;
}

interface SbarEvaluation {
  sbarScore: number;
  passed: boolean;
  identifiedCriticalVitalFirst: boolean;
  ensuredClientPositioning: boolean;
  adheredToNonMedicalScope: boolean;
  situationFeedback: string;
  backgroundFeedback: string;
  assessmentFeedback: string;
  recommendationFeedback: string;
  nurseEuniceResponse: string;
}

export default function TrackBRoleplayAndVitalsTab({
  progress,
  onUpdateProgress,
}: TrackBRoleplayAndVitalsTabProps) {
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(
    AI_ROLEPLAY_SCENARIOS[0].scenarioId
  );
  const [checkedSafetySteps, setCheckedSafetySteps] = useState<string[]>([]);
  const [caregiverReport, setCaregiverReport] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<SbarEvaluation | null>(null);
  const [listening, setListening] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);

  const scenario: SimulationScenario =
    AI_ROLEPLAY_SCENARIOS.find((s) => s.scenarioId === selectedScenarioId) ||
    AI_ROLEPLAY_SCENARIOS[0];

  const handleSelectScenario = (id: string) => {
    setSelectedScenarioId(id);
    setCheckedSafetySteps([]);
    setCaregiverReport("");
    setEvaluation(null);
    setErrorMsg(null);
    setSpeechNotice(null);
  };

  const toggleSafetyStep = (step: string) => {
    setCheckedSafetySteps((prev) =>
      prev.includes(step) ? prev.filter((s) => s !== step) : [...prev, step]
    );
  };

  const handleToggleSpeech = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setSpeechNotice(
        "Voice dictation is not supported in this browser. Type your verbal SBAR script directly below."
      );
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    try {
      const rec = new SpeechRecognition();
      rec.lang = "en-NG";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || "";
        if (transcript) {
          setCaregiverReport((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onerror = () => {
        setListening(false);
        setSpeechNotice("Microphone access unavailable or interrupted. You may type your SBAR report below.");
      };
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      rec.start();
      setListening(true);
      setSpeechNotice(null);
    } catch {
      setListening(false);
      setSpeechNotice("Could not initialize speech dictation. Please type your report below.");
    }
  };

  const handleSubmitSbar = async () => {
    if (!caregiverReport.trim()) {
      setErrorMsg("Enter or dictate your verbal SBAR report to Nurse Eunice first.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const resp = await fetch("/api/academy/evaluate-sbar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scenario,
          caregiverReport: caregiverReport.trim(),
          safetyChecksCompleted: checkedSafetySteps,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.message || data?.error || "Could not reach Nurse Eunice right now.");
      }

      const evalResult = data.evaluation as SbarEvaluation;
      setEvaluation(evalResult);

      const nextCompleted = evalResult.passed
        ? Array.from(new Set([...(progress.sbarCompletedIds || []), scenario.scenarioId]))
        : progress.sbarCompletedIds || [];

      onUpdateProgress({
        sbarCompletedIds: nextCompleted,
        sbarBestScore: Math.max(progress.sbarBestScore || 0, Number(evalResult.sbarScore || 0)),
      });
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not check your SBAR call report.");
    } finally {
      setSubmitting(false);
    }
  };

  const v = scenario.baselineVitals;

  return (
    <div className="space-y-6">
      {/* Track B Intro Banner */}
      <div className="bg-[#EEF6F6] border border-[#A3C7CF] rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
            Track B · Urgent Signs &amp; Nurse Call Practice
          </p>
          <h3 className="text-lg sm:text-xl font-bold text-[#263044]">
            Adult Health Checks &amp; Nurse Eunice Call Practice (SBAR)
          </h3>
          <p className="text-xs sm:text-sm text-[#263044]/80">
            Learn normal adult readings, skin and nailbed checks, care rules, and urgent SBAR calls to {VACS_ACADEMY_CONTACT.dispatchPhone}.
          </p>
        </div>
        <div className="shrink-0">
          <span className="px-3.5 py-2 rounded-xl bg-white border border-[#A3C7CF] text-xs font-bold text-[#212E61] tabular-nums">
            {(progress.sbarCompletedIds || []).length} / {AI_ROLEPLAY_SCENARIOS.length} Cases Passed
          </span>
        </div>
      </div>

      {/* 1. Nurse Call Practice (SBAR) */}
      <div className="bg-white border-2 border-[#212E61]/20 rounded-2xl p-5 sm:p-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-[#E6EAF0]">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#212E61] text-[#CEA663] flex items-center justify-center shrink-0">
              <PhoneCall size={20} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#212E61]">
                Nurse Eunice Phone Call Practice (SBAR)
              </h3>
              <p className="text-xs text-[#667085]">
                Nurse Line: {VACS_ACADEMY_CONTACT.dispatchPhone} · Say the most urgent reading first
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {AI_ROLEPLAY_SCENARIOS.map((sc) => {
              const active = sc.scenarioId === scenario.scenarioId;
              const done = (progress.sbarCompletedIds || []).includes(sc.scenarioId);
              return (
                <button
                  key={sc.scenarioId}
                  type="button"
                  onClick={() => handleSelectScenario(sc.scenarioId)}
                  className={cn(
                    "px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer flex items-center gap-1.5",
                    active
                      ? "bg-[#212E61] text-white border-[#212E61]"
                      : done
                        ? "bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100"
                        : "bg-[#F7F8FA] border-[#E6EAF0] text-[#263044] hover:bg-white"
                  )}
                >
                  {done && <CheckCircle2 size={13} />}
                  <span>{sc.title.split(" in ")[0]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scenario Bedside Card + Vitals Monitor */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4">
            <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#86602B]">
                  Active Home Care Emergency
                </span>
                <span className="text-xs font-mono font-semibold text-[#667085]">
                  {v.timestamp}
                </span>
              </div>
              <h4 className="text-base font-bold text-[#212E61]">{scenario.title}</h4>
              <p className="text-xs font-semibold text-[#263044]">
                Client: {scenario.clientName} · {scenario.clientLocation}
              </p>
              <p className="text-xs text-[#667085] leading-relaxed">{scenario.clinicalContext}</p>
              <div className="pt-2 border-t border-[#E6EAF0]">
                <p className="text-[11px] font-bold uppercase text-[#263044] mb-1.5">
                  Presenting Red Flags
                </p>
                <ul className="space-y-1 text-xs text-rose-800 font-medium list-disc pl-4">
                  {scenario.presentingSymptoms.map((sym, idx) => (
                    <li key={idx}>{sym}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Digital Bedside Vitals Readout */}
            <div className="p-4 rounded-xl bg-[#212E61] text-white space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#CEA663] flex items-center gap-1.5">
                  <Activity size={14} /> Bedside Vitals Readout
                </span>
                <span className="text-[11px] text-white/70 font-mono">{v.timestamp}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div
                  className={cn(
                    "p-2.5 rounded-lg border tabular-nums",
                    v.systolicBp >= 180 || v.diastolicBp >= 110 || v.systolicBp < 90
                      ? "bg-rose-950/70 border-rose-400 text-rose-100"
                      : "bg-white/10 border-white/15"
                  )}
                >
                  <p className="text-[11px] font-semibold uppercase text-white/75">BP (mmHg)</p>
                  <p className="text-base font-mono font-bold">
                    {v.systolicBp}/{v.diastolicBp}
                  </p>
                </div>
                <div
                  className={cn(
                    "p-2.5 rounded-lg border tabular-nums",
                    v.heartRate < 50 || v.heartRate > 110
                      ? "bg-rose-950/70 border-rose-400 text-rose-100"
                      : "bg-white/10 border-white/15"
                  )}
                >
                  <p className="text-[11px] font-semibold uppercase text-white/75">Heart Rate</p>
                  <p className="text-base font-mono font-bold">{v.heartRate} bpm</p>
                </div>
                <div
                  className={cn(
                    "p-2.5 rounded-lg border tabular-nums",
                    v.respiratoryRate < 12 || v.respiratoryRate > 24
                      ? "bg-rose-950/70 border-rose-400 text-rose-100"
                      : "bg-white/10 border-white/15"
                  )}
                >
                  <p className="text-[11px] font-semibold uppercase text-white/75">Breathing</p>
                  <p className="text-base font-mono font-bold">{v.respiratoryRate} /min</p>
                </div>
                <div
                  className={cn(
                    "p-2.5 rounded-lg border tabular-nums",
                    v.oxygenSaturation < 90
                      ? "bg-rose-950/70 border-rose-400 text-rose-100"
                      : "bg-white/10 border-white/15"
                  )}
                >
                  <p className="text-[11px] font-semibold uppercase text-white/75">Oxygen (SpO2)</p>
                  <p className="text-base font-mono font-bold">{v.oxygenSaturation}%</p>
                </div>
                <div
                  className={cn(
                    "p-2.5 rounded-lg border tabular-nums",
                    v.temperatureCelsius >= 38.0 || v.temperatureCelsius < 35.0
                      ? "bg-rose-950/70 border-rose-400 text-rose-100"
                      : "bg-white/10 border-white/15"
                  )}
                >
                  <p className="text-[11px] font-semibold uppercase text-white/75">Temp</p>
                  <p className="text-base font-mono font-bold">{v.temperatureCelsius} C</p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Safety Checklist + SBAR Report Input + Feedback */}
          <div className="lg:col-span-7 space-y-4">
            {/* Step 1: Immediate Physical Safety Checklist */}
            <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                Step 1: Immediate Bedside Safety Actions Before Calling RN
              </p>
              <div className="space-y-2">
                {scenario.immediateSafetyChecks.map((check) => {
                  const active = checkedSafetySteps.includes(check);
                  return (
                    <button
                      key={check}
                      type="button"
                      onClick={() => toggleSafetyStep(check)}
                      className={cn(
                        "w-full text-left p-3 rounded-xl border text-xs sm:text-sm font-medium flex items-start gap-2.5 cursor-pointer transition-colors",
                        active
                          ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                          : "bg-white border-[#E6EAF0] text-[#263044] hover:border-[#212E61]/40"
                      )}
                    >
                      <CheckCircle2
                        size={16}
                        className={active ? "text-emerald-600 shrink-0 mt-0.5" : "text-slate-300 shrink-0 mt-0.5"}
                      />
                      <span>{check}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: SBAR Verbal Report Input */}
            <div className="p-4 rounded-xl border border-[#E6EAF0] bg-white space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                  Step 2: Call Nurse Eunice ({VACS_ACADEMY_CONTACT.dispatchPhone}) Using SBAR
                </p>
                <button
                  type="button"
                  onClick={handleToggleSpeech}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors",
                    listening
                      ? "bg-rose-600 text-white border-rose-600"
                      : "bg-[#F7F8FA] text-[#212E61] border-[#E6EAF0] hover:bg-white"
                  )}
                >
                  {listening ? <MicOff size={14} /> : <Mic size={14} />}
                  {listening ? "Stop Dictation" : "Speak SBAR Report"}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] bg-[#F7F8FA] p-2.5 rounded-lg border border-[#E6EAF0] text-[#263044]">
                <div><strong className="text-[#212E61]">S:</strong> Name + Critical Vital</div>
                <div><strong className="text-[#212E61]">B:</strong> History / Context</div>
                <div><strong className="text-[#212E61]">A:</strong> Full Vitals + Signs</div>
                <div><strong className="text-[#212E61]">R:</strong> RN / 112 Guidance</div>
              </div>

              {speechNotice && (
                <p className="text-xs text-[#86602B] font-medium">{speechNotice}</p>
              )}

              <textarea
                rows={4}
                value={caregiverReport}
                onChange={(e) => setCaregiverReport(e.target.value)}
                placeholder="Example: Good afternoon Nurse Eunice, this is Grace in Works Layout calling about Chief Emeka Nwosu. His BP just read 188/114 mmHg (Hypertensive Crisis) and he has a severe headache with dark spots in his vision..."
                className="w-full rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] focus:bg-white focus:border-[#212E61] focus:outline-none p-3.5 text-sm text-[#263044]"
              />

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold flex items-start gap-2">
                  <ShieldAlert size={15} className="shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-[#667085]">
                  Checked against Nurse Eunice standards for urgent vitals, safety, and care rules.
                </span>
                <Button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmitSbar}
                  className="h-10 px-5 rounded-xl text-xs font-bold gap-2"
                >
                  <Send size={14} />
                  {submitting ? "Nurse Eunice Reviewing..." : "Submit SBAR Call Report"}
                </Button>
              </div>
            </div>

            {/* Evaluation Output */}
            {evaluation && (
              <div
                className={cn(
                  "p-5 rounded-2xl border space-y-4",
                  evaluation.passed
                    ? "bg-emerald-50/60 border-emerald-300"
                    : "bg-amber-50/70 border-amber-300"
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    {evaluation.passed ? (
                      <ShieldCheck size={22} className="text-emerald-700" />
                    ) : (
                      <AlertTriangle size={22} className="text-amber-700" />
                    )}
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                        Nurse Eunice Safety &amp; Quality Debrief
                      </p>
                      <h4 className="text-base font-bold text-[#263044]">
                        {evaluation.passed ? "Escalation Passed" : "Needs Revision Before Field Clearance"}
                      </h4>
                    </div>
                  </div>
                  <span className="text-2xl font-mono font-bold text-[#212E61] tabular-nums">
                    {evaluation.sbarScore}/100
                  </span>
                </div>

                <p className="text-sm text-[#263044] leading-relaxed bg-white p-3.5 rounded-xl border border-[#E6EAF0]">
                  "{evaluation.nurseEuniceResponse}"
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-white border border-[#E6EAF0] font-semibold">
                    Critical Vital First: {evaluation.identifiedCriticalVitalFirst ? "Yes" : "Missed"}
                  </div>
                  <div className="p-2.5 rounded-lg bg-white border border-[#E6EAF0] font-semibold">
                    Safe Positioning: {evaluation.ensuredClientPositioning ? "Verified" : "Review"}
                  </div>
                  <div className="p-2.5 rounded-lg bg-white border border-[#E6EAF0] font-semibold">
                    Non-Medical Scope: {evaluation.adheredToNonMedicalScope ? "Compliant" : "Violation"}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-white border border-[#E6EAF0]">
                    <p className="font-bold text-[#212E61] mb-1">Situation (S)</p>
                    <p className="text-[#667085]">{evaluation.situationFeedback}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-[#E6EAF0]">
                    <p className="font-bold text-[#212E61] mb-1">Background (B)</p>
                    <p className="text-[#667085]">{evaluation.backgroundFeedback}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-[#E6EAF0]">
                    <p className="font-bold text-[#212E61] mb-1">Assessment (A)</p>
                    <p className="text-[#667085]">{evaluation.assessmentFeedback}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-[#E6EAF0]">
                    <p className="font-bold text-[#212E61] mb-1">Recommendation (R)</p>
                    <p className="text-[#667085]">{evaluation.recommendationFeedback}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. Adult Vital Signs Reference Matrix */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Stethoscope size={18} className="text-[#212E61]" />
          <h3 className="text-base sm:text-lg font-bold text-[#212E61]">
            Adult Vital Signs Matrix &amp; Red-Flag Escalation Thresholds
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#E6EAF0] bg-[#F7F8FA] text-[#212E61] font-bold">
                <th className="p-3 rounded-tl-xl">Vital Sign</th>
                <th className="p-3">Normal Baseline</th>
                <th className="p-3">Warning Range</th>
                <th className="p-3 text-rose-800">Critical Red Flag (Escalate Now)</th>
                <th className="p-3 rounded-tr-xl">Immediate VACS Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6EAF0]">
              {ADULT_VITAL_RANGES.map((row) => (
                <tr key={row.parameter} className="hover:bg-[#F7F8FA]/60 align-top">
                  <td className="p-3 font-bold text-[#263044]">{row.parameter}</td>
                  <td className="p-3 font-mono text-emerald-800 font-semibold tabular-nums">
                    {row.normal}
                  </td>
                  <td className="p-3 font-mono text-amber-800 font-semibold tabular-nums">
                    {row.warning}
                  </td>
                  <td className="p-3 font-mono text-rose-800 font-bold tabular-nums bg-rose-50/40">
                    {row.critical}
                  </td>
                  <td className="p-3 text-[#667085] leading-relaxed">{row.action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Critical Recognition Protocols & Darker-Skin Cyanosis Guidance */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {CRITICAL_SCENARIO_PROTOCOLS.map((prot) => (
          <div
            key={prot.title}
            className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-2.5"
          >
            <div className="flex items-center gap-2">
              <Eye size={16} className="text-[#86602B] shrink-0" />
              <h4 className="text-sm sm:text-base font-bold text-[#212E61]">{prot.title}</h4>
            </div>
            <p className="text-xs text-[#263044] leading-relaxed">
              <strong className="text-[#212E61]">Signs:</strong> {prot.signs}
            </p>
            <p className="text-xs text-[#86602B] bg-[#CEA663]/10 border border-[#CEA663]/30 rounded-lg p-2.5 leading-relaxed">
              <strong>Nigerian Care Context:</strong> {prot.culturalCue}
            </p>
            <p className="text-xs text-[#065F46] font-medium leading-relaxed">
              <strong>Immediate Action:</strong> {prot.action}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
