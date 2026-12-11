import React, { useMemo, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie,
  ReferenceLine,
} from "recharts";
import { BarChart3, CheckCircle2, Award, BookOpen } from "lucide-react";
import { cn } from "../../../lib/utils";
import type {
  AcademyTierId,
  MintedAcademyCertificate,
  SubjectAccessEvaluation,
  TierExamAttemptRecord,
  UserCertificationRecord,
} from "../../../lib/academyTieredCurriculum";

export interface PerformanceTierSummary {
  tierId: AcademyTierId;
  tierNumber: number;
  shortName: string;
  title?: string;
  passMarkPct: number;
  passed: boolean;
  state: string;
  completedModuleCount: number;
  totalModuleCount: number;
}

interface AcademyPerformanceChartProps {
  tiers: PerformanceTierSummary[];
  certification: UserCertificationRecord | null;
  subjectStatusesByTier?: Record<string, SubjectAccessEvaluation[]>;
}

const CHART_COLORS = {
  certified: "#065F46",
  examReady: "#CEA663",
  studying: "#212E61",
  locked: "#CBD5E1",
  remaining: "#E6EAF0",
};

function getPlainStatusLabel(state: string): string {
  if (state === "CERTIFIED") return "Certified";
  if (state === "EXAM_READY") return "Ready for Exam";
  if (state === "PREP_ONLY") return "Studying Now";
  if (state === "PAYWALL") return "Fee Needed";
  return "Locked";
}

export default function AcademyPerformanceChart({
  tiers,
  certification,
  subjectStatusesByTier = {},
}: AcademyPerformanceChartProps) {
  const [chartMode, setChartMode] = useState<"completion" | "scores">("completion");

  const levelData = useMemo(() => {
    const attempts = certification?.recentAttempts || [];
    const certs = certification?.certificates || {};

    return tiers.map((tier) => {
      const total = Math.max(1, tier.totalModuleCount || 4);
      const done = Math.min(total, tier.completedModuleCount || 0);
      const completionPct = Math.round((done / total) * 100);

      // Compute chapter-level weighted progress for partial feedback
      const subjs = subjectStatusesByTier[tier.tierId] || [];
      let weightedChaptersPct = completionPct;
      if (subjs.length > 0) {
        const totalUnits = subjs.length * 4;
        const doneUnits = subjs.reduce((sum, s) => {
          if (s.state === "COMPLETE") return sum + 4;
          return sum + Math.min(3, (s.chaptersRead || []).length) + (s.practicePassed ? 1 : 0);
        }, 0);
        weightedChaptersPct = totalUnits > 0 ? Math.round((doneUnits / totalUnits) * 100) : completionPct;
      }

      const tierAttempts = attempts.filter((a: TierExamAttemptRecord) => a.tierId === tier.tierId);
      const bestAttemptScore = tierAttempts.reduce(
        (max, a) => Math.max(max, Number(a.scorePct || 0)),
        0
      );
      const certScore = Number((certs[tier.tierId] as MintedAcademyCertificate | undefined)?.scorePct || 0);

      // Best practice quiz score across subjects in this tier
      const bestPracticeInTier = subjs.reduce((max, s) => {
        const subjProg = certification?.subjectProgress?.[s.courseId];
        return Math.max(max, Number(subjProg?.bestPracticePct || 0));
      }, 0);

      const bestScore = Math.max(bestAttemptScore, certScore);
      const displayScore = bestScore > 0 ? bestScore : bestPracticeInTier;

      let barColor = CHART_COLORS.locked;
      if (tier.passed || tier.state === "CERTIFIED") {
        barColor = CHART_COLORS.certified;
      } else if (tier.state === "EXAM_READY") {
        barColor = CHART_COLORS.examReady;
      } else if (done > 0 || weightedChaptersPct > 0 || tier.state === "PREP_ONLY") {
        barColor = CHART_COLORS.studying;
      }

      return {
        tierId: tier.tierId,
        label: `L${tier.tierNumber} · ${tier.shortName}`,
        fullLabel: `Level ${tier.tierNumber}: ${tier.shortName}`,
        completionPct,
        weightedChaptersPct,
        doneCount: done,
        totalCount: total,
        passMarkPct: tier.passMarkPct,
        bestScore,
        bestPracticeInTier,
        displayScore,
        statusLabel: getPlainStatusLabel(tier.state),
        barColor,
      };
    });
  }, [tiers, certification, subjectStatusesByTier]);

  const overallStats = useMemo(() => {
    const totalSubjects = levelData.reduce((acc, d) => acc + d.totalCount, 0) || 17;
    const completedSubjects = levelData.reduce((acc, d) => acc + d.doneCount, 0);
    const overallPct = Math.round((completedSubjects / totalSubjects) * 100);
    const certifiedLevels = levelData.filter((d) => d.statusLabel === "Certified").length;

    const allExamScores = (certification?.recentAttempts || []).map((a) => Number(a.scorePct || 0));
    const certScores = Object.values(certification?.certificates || {})
      .filter(Boolean)
      .map((c: any) => Number(c?.scorePct || 0));
    const highestScore = Math.max(0, ...allExamScores, ...certScores);

    const practicePassedCount = Object.values(certification?.subjectProgress || {}).filter(
      (s) => Boolean(s?.practicePassed)
    ).length;

    return {
      totalSubjects,
      completedSubjects,
      overallPct,
      certifiedLevels,
      highestScore,
      practicePassedCount,
      donutData: [
        { name: "Finished", value: completedSubjects, color: "#212E61" },
        {
          name: "Left to Do",
          value: Math.max(0, totalSubjects - completedSubjects),
          color: "#E6EAF0",
        },
      ],
    };
  }, [levelData, certification]);

  if (tiers.length === 0) return null;

  return (
    <section
      aria-label="Classroom Progress and Completion Breakdown"
      className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5"
    >
      {/* Header + Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E6EAF0]">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#EEF6F6] text-[#212E61] flex items-center justify-center shrink-0">
            <BarChart3 size={20} />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[#212E61]">
              Classroom Progress Breakdown
            </h3>
            <p className="text-xs text-[#667085] mt-0.5">
              See how many lessons you finished and your test scores across all 4 school levels.
            </p>
          </div>
        </div>

        <div className="inline-flex items-center p-1 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setChartMode("completion")}
            className={cn(
              "px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap",
              chartMode === "completion"
                ? "bg-[#212E61] text-white"
                : "text-[#667085] hover:text-[#212E61]"
            )}
          >
            Lesson Completion
          </button>
          <button
            type="button"
            onClick={() => setChartMode("scores")}
            className={cn(
              "px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap",
              chartMode === "scores"
                ? "bg-[#212E61] text-white"
                : "text-[#667085] hover:text-[#212E61]"
            )}
          >
            Test &amp; Exam Scores
          </button>
        </div>
      </div>

      {/* Main Split: Left Bar Chart (7 cols) + Right Overall Donut & Summary (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left: Level-by-Level BarChart */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#212E61]">
              {chartMode === "completion"
                ? "Completion Rate by Level (%)"
                : "Highest Score by Level (%)"}
            </span>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-[#667085]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#065F46]" /> Certified
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#212E61]" /> Studying
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#CEA663]" /> Exam Ready
              </span>
            </div>
          </div>

          <div className="w-full h-56 sm:h-64 bg-[#FAFBFD] border border-[#E6EAF0] rounded-xl p-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={levelData}
                margin={{ top: 12, right: 12, left: -16, bottom: 4 }}
                barSize={38}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EAF0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "#212E61", fontSize: 12, fontWeight: 700 }}
                  axisLine={{ stroke: "#E6EAF0" }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  tickFormatter={(val) => `${val}%`}
                  tick={{ fill: "#667085", fontSize: 11, fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "rgba(33, 46, 97, 0.05)" }}
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const row = payload[0].payload;
                    return (
                      <div className="bg-white border border-[#E6EAF0] rounded-xl p-3 shadow-md text-xs space-y-1">
                        <p className="font-bold text-[#212E61]">{row.fullLabel}</p>
                        <p className="text-[#475569] tabular-nums">
                          Subjects Done:{" "}
                          <strong className="text-[#212E61]">
                            {row.doneCount} of {row.totalCount} ({row.completionPct}%)
                          </strong>
                        </p>
                        <p className="text-[#475569] tabular-nums">
                          Status: <strong className="text-[#212E61]">{row.statusLabel}</strong>
                        </p>
                        <p className="text-[#475569] tabular-nums">
                          {row.bestScore > 0
                            ? `Best Exam Score: ${row.bestScore}% (Pass: ${row.passMarkPct}%)`
                            : row.bestPracticeInTier > 0
                            ? `Best Practice Check: ${row.bestPracticeInTier}%`
                            : `Exam Pass Mark: ${row.passMarkPct}%`}
                        </p>
                      </div>
                    );
                  }}
                />
                {chartMode === "scores" && (
                  <ReferenceLine
                    y={80}
                    stroke="#86602B"
                    strokeDasharray="4 4"
                    label={{
                      value: "80% Pass",
                      position: "insideTopRight",
                      fill: "#86602B",
                      fontSize: 11,
                      fontWeight: 700,
                    }}
                  />
                )}
                <Bar
                  dataKey={chartMode === "completion" ? "completionPct" : "displayScore"}
                  radius={[8, 8, 0, 0]}
                >
                  {levelData.map((entry) => (
                    <Cell key={entry.tierId} fill={entry.barColor} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: Overall Completion Ring + Quick Stats */}
        <div className="lg:col-span-5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-4">
            <div className="relative w-28 h-28 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={overallStats.donutData}
                    dataKey="value"
                    cx="50%"
                    cy="50%"
                    innerRadius={36}
                    outerRadius={50}
                    startAngle={90}
                    endAngle={-270}
                    stroke="none"
                  >
                    {overallStats.donutData.map((entry, idx) => (
                      <Cell key={`slice-${idx}`} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none tabular-nums">
                <span className="text-lg font-extrabold text-[#212E61] leading-none">
                  {overallStats.overallPct}%
                </span>
                <span className="text-[10px] font-semibold text-[#667085] mt-0.5">
                  Complete
                </span>
              </div>
            </div>

            <div className="space-y-1 min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                Overall Progress
              </p>
              <p className="text-lg font-extrabold text-[#212E61] tabular-nums">
                {overallStats.completedSubjects} / {overallStats.totalSubjects} Subjects
              </p>
              <p className="text-xs text-[#667085] leading-snug">
                Finish all weekly lessons and pass each level exam to earn your certificates.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#E6EAF0] text-center tabular-nums">
            <div className="bg-white border border-[#E6EAF0] rounded-lg p-2.5">
              <p className="text-[11px] font-semibold text-[#667085] flex items-center justify-center gap-1">
                <Award size={12} className="text-[#86602B]" /> Certified
              </p>
              <p className="text-sm font-extrabold text-[#212E61] mt-0.5">
                {overallStats.certifiedLevels}/4
              </p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-lg p-2.5">
              <p className="text-[11px] font-semibold text-[#667085] flex items-center justify-center gap-1">
                <BookOpen size={12} className="text-[#212E61]" /> Quizzes
              </p>
              <p className="text-sm font-extrabold text-[#212E61] mt-0.5">
                {overallStats.practicePassedCount} Passed
              </p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-lg p-2.5">
              <p className="text-[11px] font-semibold text-[#667085] flex items-center justify-center gap-1">
                <CheckCircle2 size={12} className="text-[#065F46]" /> Top Exam
              </p>
              <p className="text-sm font-extrabold text-[#212E61] mt-0.5">
                {overallStats.highestScore > 0 ? `${overallStats.highestScore}%` : "—"}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
