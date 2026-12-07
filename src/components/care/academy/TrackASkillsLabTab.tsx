import React, { useMemo, useState, useEffect } from "react";
import {
  CheckCircle2,
  Droplets,
  Lock,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Timer,
  Unlock,
  BookOpen,
} from "lucide-react";
import {
  CaregiverAcademyProgress,
  GLOVE_DOFFING_STEPS,
  HANDWASHING_ZONES,
  SequencedStep,
  TED_STOCKING_STEPS,
  TRACK_A_REFERENCE_CARDS,
  UNIVERSAL_BEGINNING_STEPS,
  UNIVERSAL_ENDING_STEPS,
} from "../../../lib/vacsAcademyData";
import { cn } from "../../../lib/utils";
import { Button } from "../../ui/Button";

interface TrackASkillsLabTabProps {
  progress: CaregiverAcademyProgress;
  onUpdateProgress: (patch: Partial<CaregiverAcademyProgress>) => void;
}

function deterministicScramble(steps: SequencedStep[]): SequencedStep[] {
  // Deterministic non-sequential starting order so the trainee actively sequences steps
  const evens = steps.filter((_, idx) => idx % 2 === 1);
  const odds = steps.filter((_, idx) => idx % 2 === 0).reverse();
  return [...evens, ...odds];
}

interface SequenceLabProps {
  title: string;
  subtitle: string;
  steps: SequencedStep[];
  passed: boolean;
  locked?: boolean;
  lockedMessage?: string;
  onPass: () => void;
}

function ClinicalSequenceLab({
  title,
  subtitle,
  steps,
  passed,
  locked = false,
  lockedMessage,
  onPass,
}: SequenceLabProps) {
  const [pool, setPool] = useState<SequencedStep[]>(() => deterministicScramble(steps));
  const [completedIds, setCompletedIds] = useState<string[]>(() =>
    passed ? steps.map((s) => s.id) : []
  );
  const [coachingError, setCoachingError] = useState<string | null>(null);

  useEffect(() => {
    if (passed && completedIds.length < steps.length) {
      setCompletedIds(steps.map((s) => s.id));
    }
  }, [passed, completedIds.length, steps]);

  const completedSet = useMemo(() => new Set(completedIds), [completedIds]);
  const isComplete = completedIds.length === steps.length;

  const handleSelectStep = (step: SequencedStep) => {
    if (locked || isComplete || completedSet.has(step.id)) return;
    const expectedOrder = completedIds.length + 1;
    const expectedStep = steps.find((s) => s.order === expectedOrder);

    if (step.order === expectedOrder) {
      const next = [...completedIds, step.id];
      setCompletedIds(next);
      setCoachingError(null);
      if (next.length === steps.length) {
        onPass();
      }
    } else {
      setCoachingError(
        `Nurse Eunice: Hold on. Step ${expectedOrder} ("${expectedStep?.label}") must be completed before "${step.label}". ${expectedStep?.detail || ""}`
      );
    }
  };

  const handleReset = () => {
    setCompletedIds([]);
    setPool(deterministicScramble(steps));
    setCoachingError(null);
  };

  return (
    <div
      className={cn(
        "bg-white border rounded-2xl p-5 sm:p-6 space-y-4 transition-colors",
        isComplete
          ? "border-emerald-300 bg-emerald-50/20"
          : locked
            ? "border-[#E6EAF0] opacity-75"
            : "border-[#E6EAF0]"
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {locked ? (
              <Lock size={16} className="text-amber-700 shrink-0" />
            ) : isComplete ? (
              <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
            ) : (
              <Unlock size={16} className="text-[#212E61] shrink-0" />
            )}
            <h3 className="text-base sm:text-lg font-bold text-[#212E61]">{title}</h3>
          </div>
          <p className="text-xs sm:text-sm text-[#667085] mt-1">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={cn(
              "px-3 py-1.5 rounded-xl text-xs font-bold tabular-nums border",
              isComplete
                ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0]"
            )}
          >
            {completedIds.length} / {steps.length} Steps
          </span>
          <button
            type="button"
            onClick={handleReset}
            disabled={locked}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-[#E6EAF0] text-[#263044] hover:bg-[#F7F8FA] disabled:opacity-50 cursor-pointer"
          >
            <RotateCcw size={13} />
            Reset
          </button>
        </div>
      </div>

      {locked ? (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm font-medium flex items-center gap-2.5">
          <Lock size={16} className="shrink-0 text-amber-700" />
          <span>{lockedMessage || "Complete the Universal Beginning Steps gate above to unlock this module."}</span>
        </div>
      ) : (
        <>
          {coachingError && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs sm:text-sm font-medium flex items-start gap-2.5">
              <ShieldAlert size={16} className="shrink-0 mt-0.5 text-rose-700" />
              <span>{coachingError}</span>
            </div>
          )}

          {isComplete && (
            <div className="p-3.5 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-xs sm:text-sm font-semibold flex items-center gap-2">
              <ShieldCheck size={16} className="shrink-0" />
              <span>Well done, Angel. Exact clinical sequence verified by VACS standards.</span>
            </div>
          )}

          {/* Ordered Completed Sequence Strip */}
          {completedIds.length > 0 && (
            <div className="space-y-1.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#212E61]">
                Verified Execution Order
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {completedIds.map((id) => {
                  const st = steps.find((x) => x.id === id);
                  if (!st) return null;
                  return (
                    <div
                      key={st.id}
                      className="flex items-start gap-2 p-2.5 rounded-lg bg-white border border-emerald-200 text-xs"
                    >
                      <span className="w-5 h-5 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center shrink-0 tabular-nums">
                        {st.order}
                      </span>
                      <div className="min-w-0">
                        <p className="font-bold text-[#263044]">{st.label}</p>
                        <p className="text-[11px] text-[#667085] mt-0.5">{st.detail}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Remaining Clickable Pool */}
          {!isComplete && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#667085]">
                Click Step {completedIds.length + 1} of {steps.length} next:
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {pool
                  .filter((st) => !completedSet.has(st.id))
                  .map((step) => (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => handleSelectStep(step)}
                      className="text-left p-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] hover:bg-white hover:border-[#212E61] transition-colors cursor-pointer space-y-1"
                    >
                      <p className="text-sm font-bold text-[#212E61]">{step.label}</p>
                      <p className="text-xs text-[#667085] leading-relaxed">{step.detail}</p>
                    </button>
                  ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function TrackASkillsLabTab({
  progress,
  onUpdateProgress,
}: TrackASkillsLabTabProps) {
  const [timerSeconds, setTimerSeconds] = useState(20);
  const [timerRunning, setTimerRunning] = useState(false);
  const [checkedZones, setCheckedZones] = useState<string[]>([]);

  useEffect(() => {
    if (!timerRunning) return;
    if (timerSeconds <= 0) {
      setTimerRunning(false);
      return;
    }
    const id = window.setTimeout(() => {
      setTimerSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [timerRunning, timerSeconds]);

  const toggleZone = (zone: string) => {
    setCheckedZones((prev) =>
      prev.includes(zone) ? prev.filter((z) => z !== zone) : [...prev, zone]
    );
  };

  return (
    <div className="space-y-6">
      {/* Track A Intro Header */}
      <div className="bg-[#EEF6F6] border border-[#A3C7CF] rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
            Track A · Hands-On Caregiving &amp; Skills Lab
          </p>
          <h3 className="text-lg sm:text-xl font-bold text-[#263044]">
            Universal Bedside Safety Protocols &amp; Aseptic Procedures
          </h3>
          <p className="text-xs sm:text-sm text-[#263044]/80">
            Execute the 7-step Universal Beginning Gate in order to unlock aseptic glove doffing, TED compression stockings, and the 6-step Ending Closure Gate.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span
            className={cn(
              "px-3.5 py-2 rounded-xl text-xs font-bold border",
              progress.trackACompleted
                ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                : "bg-white border-[#A3C7CF] text-[#212E61]"
            )}
          >
            {progress.trackACompleted ? "Track A Verified Complete" : "4 Lab Gates Required"}
          </span>
        </div>
      </div>

      {/* 1. Universal Beginning Steps Gate */}
      <ClinicalSequenceLab
        title="Gate 1: Universal Beginning Steps Protocol (7 Steps)"
        subtitle="Must be completed in exact order before beginning any personal care or vital sign check in a Nigerian home."
        steps={UNIVERSAL_BEGINNING_STEPS}
        passed={progress.beginningGatePassed}
        onPass={() => onUpdateProgress({ beginningGatePassed: true })}
      />

      {/* 2. 20-Second Hand Hygiene Timer & Surface Checklist */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#212E61] text-[#CEA663] flex items-center justify-center shrink-0">
              <Droplets size={22} />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[#212E61]">
                20-Second Friction Hand Hygiene Practice
              </h3>
              <p className="text-xs sm:text-sm text-[#667085]">
                Run the 20-second scrub timer and check off all 6 required anatomical hand zones.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="px-4 py-2 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center gap-2">
              <Timer size={18} className="text-[#212E61]" />
              <span className="text-xl font-mono font-bold text-[#212E61] tabular-nums">
                {String(timerSeconds).padStart(2, "0")}s
              </span>
            </div>
            <Button
              type="button"
              onClick={() => {
                if (timerSeconds === 0) setTimerSeconds(20);
                setTimerRunning((r) => !r);
              }}
              className="h-10 px-4 rounded-xl text-xs font-bold"
            >
              {timerRunning ? "Pause" : timerSeconds === 0 ? "Restart 20s" : "Start 20s Scrub"}
            </Button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setTimerSeconds(20);
                setCheckedZones([]);
              }}
              className="px-3 py-2 rounded-xl border border-[#E6EAF0] text-xs font-semibold text-[#263044] hover:bg-[#F7F8FA] cursor-pointer"
            >
              Reset
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {HANDWASHING_ZONES.map((zone) => {
            const checked = checkedZones.includes(zone);
            return (
              <button
                key={zone}
                type="button"
                onClick={() => toggleZone(zone)}
                className={cn(
                  "flex items-center gap-2.5 p-3 rounded-xl border text-left text-xs sm:text-sm font-medium transition-colors cursor-pointer",
                  checked
                    ? "bg-[#D1FAE5]/60 border-emerald-300 text-[#065F46]"
                    : "bg-[#F7F8FA] border-[#E6EAF0] text-[#263044] hover:bg-white"
                )}
              >
                <CheckCircle2
                  size={16}
                  className={checked ? "text-emerald-600 shrink-0" : "text-slate-300 shrink-0"}
                />
                <span>{zone}</span>
              </button>
            );
          })}
        </div>

        {timerSeconds === 0 && checkedZones.length === HANDWASHING_ZONES.length && (
          <div className="p-3 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-xs font-semibold flex items-center gap-2">
            <Sparkles size={15} className="shrink-0" />
            <span>Full 20-second scrub and all 6 anatomical hand zones verified.</span>
          </div>
        )}
      </div>

      {/* 3. Glove Doffing Lab */}
      <ClinicalSequenceLab
        title="Lab 2: Aseptic Glove Doffing Workflow (7 Steps)"
        subtitle="Prevent cross-contamination of bare skin and VACS clinical scrubs during PPE removal."
        steps={GLOVE_DOFFING_STEPS}
        passed={progress.gloveDoffingPassed}
        locked={!progress.beginningGatePassed}
        lockedMessage="Complete Gate 1 (Universal Beginning Steps) first to unlock Aseptic Glove Doffing."
        onPass={() => onUpdateProgress({ gloveDoffingPassed: true })}
      />

      {/* 4. TED Compression Stocking Lab */}
      <ClinicalSequenceLab
        title="Lab 3: TED Anti-Embolism Compression Stockings (6 Steps)"
        subtitle="Apply smoothly while the client is supine before morning ambulation to prevent blood pooling and skin shear."
        steps={TED_STOCKING_STEPS}
        passed={progress.tedStockingPassed}
        locked={!progress.beginningGatePassed}
        lockedMessage="Complete Gate 1 (Universal Beginning Steps) first to unlock TED Stocking application."
        onPass={() => onUpdateProgress({ tedStockingPassed: true })}
      />

      {/* 5. Track A Reference Study Guides (Modules A1 - A4) */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <BookOpen size={18} className="text-[#212E61]" />
          <h3 className="text-base sm:text-lg font-bold text-[#212E61]">
            Track A Practical Reference Guides (Modules A1 to A4)
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {TRACK_A_REFERENCE_CARDS.map((card) => (
            <div
              key={card.code}
              className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2.5"
            >
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-[#212E61] text-[#CEA663] text-xs font-bold font-mono">
                  {card.code}
                </span>
                <h4 className="text-sm font-bold text-[#263044]">{card.title}</h4>
              </div>
              <ul className="space-y-1.5 text-xs sm:text-[13px] text-[#667085] list-disc pl-4 leading-relaxed">
                {card.points.map((pt, i) => (
                  <li key={i}>{pt}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* 6. Universal Ending Steps Closure Gate */}
      <ClinicalSequenceLab
        title="Gate 4: Universal Ending Steps Closure Protocol (6 Steps)"
        subtitle="Execute final fall-prevention, dignity, hand hygiene, and digital documentation steps before exiting the bedside."
        steps={UNIVERSAL_ENDING_STEPS}
        passed={progress.endingGatePassed}
        locked={!progress.beginningGatePassed}
        lockedMessage="Complete Gate 1 (Universal Beginning Steps) before performing Ending Closure."
        onPass={() => onUpdateProgress({ endingGatePassed: true })}
      />
    </div>
  );
}
