import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Copy,
  ExternalLink,
  Eye,
  LayoutDashboard,
  Loader2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "../../ui/Button";
import { cn } from "../../../lib/utils";
import { safeParseJson } from "../../../lib/safeJson";
import {
  COORDINATOR_ACADEMY_MODULES,
  DEFAULT_COORDINATOR_GUIDE_CONFIG,
  ROLE_GUIDE_PRESETS,
  buildParameterizedRoleGuide,
  buildReusableGuidePromptText,
  type RoleGuideConfig,
  type SanitizedCoordinatorQuestion,
} from "../../../lib/coordinatorOperationsGuide";

interface CoordinatorOperationsTabProps {
  effectiveUserId: string;
  user?: any;
  progressPayload?: any;
  onSaveCoordinatorProgress?: (patch: Record<string, any>) => void;
}

type SubView = "modules" | "guide" | "exam";

export default function CoordinatorOperationsTab({
  effectiveUserId,
  user,
  progressPayload,
  onSaveCoordinatorProgress,
}: CoordinatorOperationsTabProps) {
  const [subView, setSubView] = useState<SubView>("modules");
  const [selectedModuleId, setSelectedModuleId] = useState<string>(
    COORDINATOR_ACADEMY_MODULES[0].id
  );

  // Parameterized Role Operations Guide State
  const resolvedGuideStorageKey = `vacs_coord_guide_${effectiveUserId || user?.id || user?.uid || "default"}`;
  const [guideConfig, setGuideConfig] = useState<RoleGuideConfig>(() => {
    if (progressPayload?.coordinatorGuideConfig?.roleName) {
      return progressPayload.coordinatorGuideConfig;
    }
    try {
      const saved = typeof window !== "undefined" ? localStorage.getItem(resolvedGuideStorageKey) : null;
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.roleName) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_COORDINATOR_GUIDE_CONFIG;
  });
  const [showParamEditor, setShowParamEditor] = useState(false);
  const [showPromptTemplate, setShowPromptTemplate] = useState(false);
  const [sectionsInput, setSectionsInput] = useState(
    guideConfig.dashboardSections.join(", ")
  );
  const [escalationInput, setEscalationInput] = useState(
    guideConfig.escalationTargets.join(", ")
  );
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [savedGuideMessage, setSavedGuideMessage] = useState<string | null>(null);

  // Persisted Coordinator progress fields
  const completedModuleIds: string[] = Array.isArray(
    progressPayload?.coordinatorCompletedModuleIds
  )
    ? progressPayload.coordinatorCompletedModuleIds
    : [];
  const completedChecklistIds: string[] = Array.isArray(
    progressPayload?.coordinatorChecklistIds
  )
    ? progressPayload.coordinatorChecklistIds
    : [];
  const bestExamScore = Number(progressPayload?.coordinatorExamBestScore || 0);

  // Server-delivered sanitized exam questions & grading state
  const [examQuestions, setExamQuestions] = useState<SanitizedCoordinatorQuestion[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [submittingExam, setSubmittingExam] = useState(false);
  const [examStarted, setExamStarted] = useState(false);
  const [examAnswers, setExamAnswers] = useState<Record<string, "A" | "B" | "C" | "D">>({});
  const [examError, setExamError] = useState<string | null>(null);
  const [examResult, setExamResult] = useState<{
    scorePct: number;
    passed: boolean;
    breakdown: {
      id: string;
      selectedKey: string;
      correctKey: string;
      isCorrect: boolean;
      rationale: string;
    }[];
  } | null>(null);

  const resolvedUserId = effectiveUserId || user?.id || user?.uid || "coordinator-default";
  const isSuper = user?.role === "SUPER_ADMIN" || user?.role === "SUPERADMIN";
  const enableRouteLinks = user?.role === "ADMIN" || isSuper;
  const dashboardBasePath = isSuper ? "/admin/superadmin" : "/admin/coordinator";

  useEffect(() => {
    let active = true;
    const loadQuestions = async () => {
      setLoadingQuestions(true);
      try {
        const res = await fetch(
          `/api/academy/coordinator-guide/${encodeURIComponent(resolvedUserId)}`
        );
        if (!res.ok) throw new Error("Could not load coordinator scenarios.");
        const data = await safeParseJson(res);
        if (active && Array.isArray(data?.questions)) {
          setExamQuestions(data.questions);
        }
      } catch (err: any) {
        if (active) {
          setExamError(err?.message || "Unable to load competency scenarios right now.");
        }
      } finally {
        if (active) setLoadingQuestions(false);
      }
    };
    loadQuestions();
    return () => {
      active = false;
    };
  }, [resolvedUserId]);

  const selectedModule = useMemo(
    () =>
      COORDINATOR_ACADEMY_MODULES.find((m) => m.id === selectedModuleId) ||
      COORDINATOR_ACADEMY_MODULES[0],
    [selectedModuleId]
  );

  const guideSections = useMemo(
    () => buildParameterizedRoleGuide(guideConfig, dashboardBasePath),
    [guideConfig, dashboardBasePath]
  );

  const promptTemplateText = useMemo(
    () => buildReusableGuidePromptText(guideConfig),
    [guideConfig]
  );

  const persistGuideConfig = (nextConfig: RoleGuideConfig) => {
    try {
      if (typeof window !== "undefined") {
        localStorage.setItem(resolvedGuideStorageKey, JSON.stringify(nextConfig));
      }
    } catch {
      // ignore
    }
    if (onSaveCoordinatorProgress) {
      onSaveCoordinatorProgress({ coordinatorGuideConfig: nextConfig });
    }
  };

  const handleApplyPreset = (presetId: string) => {
    const found = ROLE_GUIDE_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setGuideConfig(found);
    setSectionsInput(found.dashboardSections.join(", "));
    setEscalationInput(found.escalationTargets.join(", "));
    persistGuideConfig(found);
    setSavedGuideMessage(`Switched and saved playbook preset: ${found.roleName}`);
    setTimeout(() => setSavedGuideMessage(null), 3500);
  };

  const handleApplyCustomParams = () => {
    const cleanSections = sectionsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const cleanEsc = escalationInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const nextConfig: RoleGuideConfig = {
      ...guideConfig,
      id: "custom",
      dashboardSections: cleanSections.length > 0 ? cleanSections : guideConfig.dashboardSections,
      escalationTargets: cleanEsc.length > 0 ? cleanEsc : guideConfig.escalationTargets,
    };
    setGuideConfig(nextConfig);
    persistGuideConfig(nextConfig);
    setSavedGuideMessage(`Saved customized role parameters for ${nextConfig.roleName}.`);
    setTimeout(() => setSavedGuideMessage(null), 3500);
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(promptTemplateText);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 3000);
    } catch {
      // ignore clipboard errors in restricted frames
    }
  };

  const handleMarkModuleReviewed = (moduleId: string) => {
    if (!onSaveCoordinatorProgress) return;
    const nextIds = Array.from(new Set([...completedModuleIds, moduleId]));
    onSaveCoordinatorProgress({ coordinatorCompletedModuleIds: nextIds });
  };

  const handleToggleChecklistItem = (key: string) => {
    if (!onSaveCoordinatorProgress) return;
    const exists = completedChecklistIds.includes(key);
    const nextIds = exists
      ? completedChecklistIds.filter((item) => item !== key)
      : [...completedChecklistIds, key];
    onSaveCoordinatorProgress({ coordinatorChecklistIds: nextIds });
  };

  const handleSubmitExam = async () => {
    setExamError(null);
    if (examQuestions.length === 0) {
      setExamError("Scenarios are still loading. Please try again in a moment.");
      return;
    }
    if (examQuestions.some((q) => !examAnswers[q.id])) {
      setExamError(`Answer all ${examQuestions.length} operational scenarios before submitting.`);
      return;
    }

    setSubmittingExam(true);
    try {
      const res = await fetch(
        `/api/academy/coordinator-exam/submit/${encodeURIComponent(resolvedUserId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ answers: examAnswers }),
        }
      );
      const data = await safeParseJson(res);
      if (!res.ok) {
        throw new Error(data?.message || data?.error || "Failed to grade competency exam.");
      }

      setExamResult({
        scorePct: Number(data.scorePct || 0),
        passed: Boolean(data.passed),
        breakdown: Array.isArray(data.breakdown) ? data.breakdown : [],
      });
      setExamStarted(false);

      if (onSaveCoordinatorProgress) {
        onSaveCoordinatorProgress({
          coordinatorExamBestScore: Number(data.bestExamScore || data.scorePct || 0),
          coordinatorCleared: Boolean(data.coordinatorCleared || data.passed),
        });
      }
    } catch (err: any) {
      setExamError(err?.message || "Unable to submit competency exam.");
    } finally {
      setSubmittingExam(false);
    }
  };

  const branchReady =
    completedModuleIds.length === COORDINATOR_ACADEMY_MODULES.length &&
    bestExamScore >= 85;

  const readinessChecklistItems = [
    {
      id: "chk-non-medical",
      text: "Confirmed non-medical scope boundaries and escalation routes to RN Admin and Super Admin",
    },
    {
      id: "chk-intake-sequence",
      text: "Separated Stage 1 (Applicant & Enrollment Intake) from Stage 2 (Client Care Assessments) and Stage 3 (Active Clients)",
    },
    {
      id: "chk-wat-shifts",
      text: "Demonstrated monitoring 12-hour AM/PM WAT shifts and Day-7 live-in rotation handovers",
    },
    {
      id: "chk-rank-gating",
      text: "Verified rank-eligibility blocks (PCA, HCA, SCA I/II) on Scheduling and Client Dispatch",
    },
    {
      id: "chk-proof-alerts",
      text: "Reviewed live camera-only proof verification, wellness logs, and Emergency Notification triage",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Coordinator Operations Track Header */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
              Branch &amp; State Management Track · Non-Clinical Operations Curriculum
            </p>
            <h3 className="text-xl font-bold text-[#212E61]">
              Coordinator Academy &amp; Operations Playbook
            </h3>
            <p className="text-xs text-[#667085] tabular-nums">
              Manager:{" "}
              <strong className="text-[#212E61]">
                {user?.fullName || "Branch Coordinator"}
              </strong>{" "}
              · Modules Reviewed:{" "}
              <strong className="text-[#212E61]">
                {completedModuleIds.length} / {COORDINATOR_ACADEMY_MODULES.length}
              </strong>{" "}
              · Competency Best Score:{" "}
              <strong className="text-[#212E61]">{bestExamScore}%</strong>{" "}
              · Status:{" "}
              <strong className={branchReady ? "text-[#059669]" : "text-[#86602B]"}>
                {branchReady ? "Branch Operations Ready" : "In Training"}
              </strong>
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: "modules" as const, label: "5 Operations Modules", icon: BookOpen },
              { id: "guide" as const, label: "Role Playbook & Template", icon: Compass },
              { id: "exam" as const, label: "Operations Competency Check", icon: Award },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = subView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubView(tab.id)}
                  className={cn(
                    "inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer",
                    active
                      ? "bg-[#212E61] text-white border-[#212E61]"
                      : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0] hover:bg-white"
                  )}
                >
                  <Icon size={14} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] text-xs text-[#263044] flex items-start gap-2.5">
          <ShieldCheck size={16} className="text-[#212E61] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>Role-Specific Track:</strong> Coordinators manage shift coverage, rank
            eligibility, proof checks, and alert triage without frontline ADL or safety testing.
            Escalate wellness &amp; safety judgments to <strong>RN Admin</strong> and system or policy
            overrides to <strong>Super Admin</strong>.
          </p>
        </div>
      </div>

      {/* VIEW 1: 5 COORDINATOR ACADEMY MODULES */}
      {subView === "modules" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#667085] px-1">
              Coordinator Syllabus (5 Modules)
            </p>
            {COORDINATOR_ACADEMY_MODULES.map((mod) => {
              const active = selectedModule.id === mod.id;
              const done = completedModuleIds.includes(mod.id);
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => setSelectedModuleId(mod.id)}
                  className={cn(
                    "w-full text-left p-4 rounded-xl border transition-colors cursor-pointer flex items-start gap-3",
                    active
                      ? "bg-[#212E61] text-white border-[#212E61]"
                      : "bg-white text-[#263044] border-[#E6EAF0] hover:border-[#212E61]/40"
                  )}
                >
                  {done ? (
                    <CheckCircle2
                      size={16}
                      className={active ? "text-[#A7F3D0] mt-0.5 shrink-0" : "text-[#059669] mt-0.5 shrink-0"}
                    />
                  ) : (
                    <LayoutDashboard
                      size={16}
                      className={active ? "text-[#CEA663] mt-0.5 shrink-0" : "text-[#667085] mt-0.5 shrink-0"}
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold">
                      {mod.moduleNumber}. {mod.title}
                    </p>
                    <p
                      className={cn(
                        "text-xs mt-1",
                        active ? "text-white/80" : "text-[#667085]"
                      )}
                    >
                      {mod.coreFocus}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8 bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#E6EAF0]">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                  Module {selectedModule.moduleNumber} · {selectedModule.coreFocus}
                </p>
                <h4 className="text-lg font-bold text-[#212E61] mt-0.5">
                  {selectedModule.title}
                </h4>
              </div>
              {completedModuleIds.includes(selectedModule.id) && (
                <span className="text-xs font-bold text-[#059669] inline-flex items-center gap-1">
                  <CheckCircle2 size={15} /> Reviewed
                </span>
              )}
            </div>

            <p className="text-sm text-[#263044] leading-relaxed">{selectedModule.summary}</p>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#667085]">
                Key Operational &amp; Dashboard Tasks
              </p>
              <ul className="list-disc pl-5 space-y-1.5 text-sm text-[#263044]">
                {selectedModule.keyTasks.map((task, idx) => (
                  <li key={idx}>{task}</li>
                ))}
              </ul>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                  VACS Branch Standard
                </p>
                <p className="text-xs text-[#263044] leading-relaxed">
                  {selectedModule.operationalStandard}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#FEF3C7]/60 border border-[#FDE68A] space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-[#92400E] flex items-center gap-1.5">
                  <Lock size={13} /> Escalation Boundary
                </p>
                <p className="text-xs text-[#78350F] leading-relaxed">
                  {selectedModule.escalationBoundary}
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-[#E6EAF0] flex flex-wrap items-center justify-between gap-3">
              {completedModuleIds.includes(selectedModule.id) ? (
                <span className="text-xs font-bold text-[#059669] inline-flex items-center gap-1.5">
                  <CheckCircle2 size={16} /> Module marked reviewed
                </span>
              ) : (
                <Button
                  type="button"
                  onClick={() => handleMarkModuleReviewed(selectedModule.id)}
                  className="h-10 px-5 rounded-xl text-xs font-bold bg-[#212E61] hover:bg-[#19234B] text-white"
                >
                  Mark Module Reviewed
                </Button>
              )}

              <Button
                type="button"
                variant="outline"
                onClick={() => setSubView("guide")}
                className="h-10 px-4 rounded-xl text-xs font-bold"
              >
                Open Operations Playbook
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: PARAMETERIZED ROLE OPERATIONS & DASHBOARD NAVIGATION GUIDE */}
      {subView === "guide" && (
        <div className="space-y-6">
          {/* Parameter Controls + Reusable Template Header */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                  Standardized Position Operations Guide
                </p>
                <h4 className="text-lg font-bold text-[#212E61]">
                  {guideConfig.roleName} · Navigation &amp; Playbook
                </h4>
                <p className="text-xs text-[#667085] mt-0.5">
                  Scope: {guideConfig.scopeLevel} · Escalates to:{" "}
                  {guideConfig.escalationTargets.join(" and ")}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Role guide preset"
                  value={guideConfig.id}
                  onChange={(e) => handleApplyPreset(e.target.value)}
                  className="h-9 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-bold text-[#212E61]"
                >
                  {ROLE_GUIDE_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.roleName}
                    </option>
                  ))}
                  {guideConfig.id === "custom" && (
                    <option value="custom">{guideConfig.roleName} (Custom)</option>
                  )}
                </select>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowParamEditor((v) => !v)}
                  className="h-9 px-3.5 rounded-xl text-xs font-bold gap-1.5"
                >
                  <SlidersHorizontal size={14} />
                  {showParamEditor ? "Hide Customizer" : "Customize Role"}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowPromptTemplate((v) => !v)}
                  className="h-9 px-3.5 rounded-xl text-xs font-bold gap-1.5"
                >
                  <Eye size={14} />
                  {showPromptTemplate ? "Hide Quick Summary" : "Show Quick Summary"}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={handleCopyPrompt}
                  className="h-9 px-3.5 rounded-xl text-xs font-bold gap-1.5"
                >
                  <Copy size={14} />
                  {copiedPrompt ? "Summary Copied" : "Copy Summary"}
                </Button>
              </div>
            </div>

            {showPromptTemplate && (
              <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                  Role Quick Summary
                </p>
                <pre className="whitespace-pre-wrap text-xs text-[#263044] font-sans leading-relaxed bg-white p-3.5 rounded-lg border border-[#E6EAF0] overflow-x-auto">
                  {promptTemplateText}
                </pre>
              </div>
            )}

            {showParamEditor && (
              <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                  Customize Guide for Any VACS Team Role
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1">
                      Role Title
                    </label>
                    <input
                      type="text"
                      value={guideConfig.roleName}
                      onChange={(e) =>
                        setGuideConfig((prev) => ({
                          ...prev,
                          id: "custom",
                          roleName: e.target.value,
                        }))
                      }
                      className="w-full h-9 px-3 rounded-lg bg-white border border-[#E6EAF0] text-xs font-medium text-[#263044]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1">
                      Responsibility Scope
                    </label>
                    <input
                      type="text"
                      value={guideConfig.scopeLevel}
                      onChange={(e) =>
                        setGuideConfig((prev) => ({
                          ...prev,
                          id: "custom",
                          scopeLevel: e.target.value,
                        }))
                      }
                      className="w-full h-9 px-3 rounded-lg bg-white border border-[#E6EAF0] text-xs font-medium text-[#263044]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1">
                      Dashboard Sections (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={sectionsInput}
                      onChange={(e) => setSectionsInput(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg bg-white border border-[#E6EAF0] text-xs font-medium text-[#263044]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1">
                      Escalate Urgent Issues To (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={escalationInput}
                      onChange={(e) => setEscalationInput(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg bg-white border border-[#E6EAF0] text-xs font-medium text-[#263044]"
                    />
                  </div>
                </div>
                <Button
                  type="button"
                  onClick={handleApplyCustomParams}
                  className="h-9 px-4 rounded-lg text-xs font-bold bg-[#212E61] text-white"
                >
                  Apply Role Parameters
                </Button>
                {savedGuideMessage && (
                  <p className="text-xs font-semibold text-[#065F46]">{savedGuideMessage}</p>
                )}
              </div>
            )}
          </div>

          {/* 5 Standardized Sections */}
          <div className="space-y-5">
            {guideSections.map((sec) => (
              <div
                key={sec.id}
                className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4"
              >
                <div className="pb-3 border-b border-[#E6EAF0]">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                    {sec.subtitle}
                  </p>
                  <h4 className="text-base sm:text-lg font-bold text-[#212E61] mt-0.5">
                    {sec.heading}
                  </h4>
                  <p className="text-xs sm:text-sm text-[#667085] mt-1 leading-relaxed">
                    {sec.summary}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {sec.blocks.map((blk, bIdx) => (
                    <div
                      key={bIdx}
                      className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h5 className="text-sm font-bold text-[#212E61]">{blk.title}</h5>
                        {blk.badgeLabel && (
                          <span className="text-[11px] font-bold text-[#86602B] uppercase shrink-0">
                            {blk.badgeLabel}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#667085] leading-relaxed">{blk.detail}</p>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-[#263044]">
                        {blk.actionSteps.map((step, sIdx) => (
                          <li key={sIdx}>{step}</li>
                        ))}
                      </ul>
                      {enableRouteLinks && blk.routePath && (
                        <div className="pt-1">
                          <Link
                            to={blk.routePath}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#212E61] hover:text-[#86602B] transition-colors"
                          >
                            <span>Open View</span>
                            <ExternalLink size={12} />
                          </Link>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Interactive Branch Readiness Checklist */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-base font-bold text-[#212E61] flex items-center gap-2">
                <ClipboardCheck size={18} /> Interactive Pre-Launch Readiness Checklist
              </h4>
              <span className="text-xs font-bold text-[#212E61] tabular-nums">
                {completedChecklistIds.length} / {readinessChecklistItems.length} Checked
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {readinessChecklistItems.map((item) => {
                const checked = completedChecklistIds.includes(item.id);
                return (
                  <label
                    key={item.id}
                    className={cn(
                      "flex items-start gap-2.5 p-3.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors",
                      checked
                        ? "bg-[#D1FAE5]/40 border-[#A7F3D0] text-[#065F46]"
                        : "bg-[#F7F8FA] border-[#E6EAF0] text-[#263044]"
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleChecklistItem(item.id)}
                      className="mt-0.5 w-4 h-4 accent-[#212E61]"
                    />
                    <span>{item.text}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: COORDINATOR OPERATIONS COMPETENCY EXAM */}
      {subView === "exam" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E6EAF0]">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                Branch Operations Assessment · 85% Pass Mark
              </p>
              <h4 className="text-lg font-bold text-[#212E61]">
                Coordinator Dashboard &amp; Escalation Competency Exam
              </h4>
              <p className="text-xs text-[#667085] mt-0.5">
                Tests dashboard navigation, 12-hour AM/PM WAT scheduling, rank/tier eligibility
                enforcement, proof auditing, and Super Admin / RN escalation boundaries.
              </p>
            </div>

            {!examStarted && (
              <Button
                type="button"
                onClick={() => {
                  setExamAnswers({});
                  setExamResult(null);
                  setExamError(null);
                  setExamStarted(true);
                }}
                className="h-11 px-6 rounded-xl text-xs font-bold bg-[#212E61] hover:bg-[#19234B] text-white shrink-0"
              >
                {bestExamScore > 0 ? "Retake Operations Exam" : "Start Competency Exam"}
              </Button>
            )}
          </div>

          {examError && (
            <div className="p-3.5 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold flex items-center gap-2">
              <ShieldAlert size={16} className="shrink-0" />
              <span>{examError}</span>
            </div>
          )}

          {examStarted ? (
            <div className="space-y-6">
              {loadingQuestions ? (
                <div className="flex items-center gap-2 text-xs font-semibold text-[#667085] py-6">
                  <Loader2 size={16} className="animate-spin" />
                  <span>Loading coordinator scenarios...</span>
                </div>
              ) : (
                examQuestions.map((q, idx) => (
                  <div key={q.id} className="space-y-2.5">
                    <p className="text-sm font-bold text-[#263044]">
                      {idx + 1}. {q.questionText}
                    </p>
                    <div className="grid gap-2">
                      {q.options.map((opt) => {
                        const chosen = examAnswers[q.id] === opt.optionKey;
                        return (
                          <button
                            key={opt.optionKey}
                            type="button"
                            onClick={() =>
                              setExamAnswers((prev) => ({ ...prev, [q.id]: opt.optionKey }))
                            }
                            className={cn(
                              "w-full text-left px-4 py-3 rounded-xl border text-xs sm:text-sm font-medium transition-colors cursor-pointer",
                              chosen
                                ? "bg-[#212E61] text-white border-[#212E61]"
                                : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0] hover:bg-white"
                            )}
                          >
                            <strong className="mr-2">{opt.optionKey}.</strong>
                            {opt.text}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}

              <div className="flex flex-wrap gap-3 pt-4 border-t border-[#E6EAF0]">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setExamStarted(false)}
                  disabled={submittingExam}
                  className="h-10 px-5 rounded-xl text-xs font-bold"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handleSubmitExam}
                  disabled={submittingExam || loadingQuestions || examQuestions.length === 0}
                  className="h-10 px-6 rounded-xl text-xs font-bold bg-[#212E61] hover:bg-[#19234B] text-white gap-2"
                >
                  {submittingExam && <Loader2 size={14} className="animate-spin" />}
                  <span>{submittingExam ? "Grading Exam..." : "Submit Operations Exam"}</span>
                </Button>
              </div>
            </div>
          ) : examResult ? (
            <div className="space-y-4">
              <div
                className={cn(
                  "p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2",
                  examResult.passed
                    ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                    : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
                )}
              >
                <p className="text-sm font-bold">
                  {examResult.passed
                    ? "Passed! Branch Coordinator operational readiness confirmed."
                    : "Score below 85%. Review escalation boundaries and dashboard rules before retrying."}
                </p>
                <span className="text-xl font-mono font-bold tabular-nums shrink-0">
                  {examResult.scorePct}% / 85%
                </span>
              </div>

              <div className="space-y-2.5">
                {examResult.breakdown.map((item, idx) => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs space-y-1"
                  >
                    <p className="font-bold text-[#212E61]">
                      Scenario {idx + 1}: Selected {item.selectedKey} ·{" "}
                      {item.isCorrect ? "Correct" : `Correct Answer: ${item.correctKey}`}
                    </p>
                    <p className="text-[#667085]">{item.rationale}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#667085]">
              Review all 5 Coordinator Academy modules and the Role Operations Playbook, then take
              the {examQuestions.length || 9}-scenario competency check (85% minimum required). Best recorded score:{" "}
              <strong className="text-[#212E61] tabular-nums">{bestExamScore}%</strong>.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
