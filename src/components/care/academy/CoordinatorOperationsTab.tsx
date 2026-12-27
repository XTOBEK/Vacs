import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  Loader2,
  Lock,
  Map,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { Button } from "../../ui/Button";
import { cn } from "../../../lib/utils";
import { safeParseJson } from "../../../lib/safeJson";
import { isSuperAdminUser, resolveCanonicalRole } from "../../../lib/rbac";
import {
  ROLE_PLAYBOOKS,
  ROLE_PLAYBOOK_ORDER,
  resolveGuideRoleKey,
  type GuideRoleKey,
  type SanitizedCoordinatorQuestion,
} from "../../../lib/coordinatorOperationsGuide";

interface CoordinatorOperationsTabProps {
  effectiveUserId: string;
  user?: any;
  progressPayload?: any;
  lockedRoleKey?: GuideRoleKey;
  portalBasePath?: string;
  onSaveCoordinatorProgress?: (patch: Record<string, any>) => void;
}

type GuideView = "chapters" | "map" | "daily" | "checklist" | "quiz";

interface RoleGuideProgressState {
  completedModuleIds: string[];
  completedChecklistIds: string[];
}

function readLocalRoleProgress(storageKey: string): RoleGuideProgressState | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return {
      completedModuleIds: Array.isArray(parsed?.completedModuleIds)
        ? parsed.completedModuleIds
        : [],
      completedChecklistIds: Array.isArray(parsed?.completedChecklistIds)
        ? parsed.completedChecklistIds
        : [],
    };
  } catch {
    return null;
  }
}

function writeLocalRoleProgress(storageKey: string, state: RoleGuideProgressState) {
  try {
    if (typeof window !== "undefined") {
      localStorage.setItem(storageKey, JSON.stringify(state));
    }
  } catch {
    // ignore storage errors
  }
}

export default function CoordinatorOperationsTab({
  effectiveUserId,
  user,
  progressPayload,
  lockedRoleKey,
  portalBasePath,
  onSaveCoordinatorProgress,
}: CoordinatorOperationsTabProps) {
  const location = useLocation();
  const isSuper = isSuperAdminUser(user);
  const viewerCanonicalRole = resolveCanonicalRole(user);

  // Non-Super-Admin users are strictly locked to their own role's guide.
  const viewerLockedRole: GuideRoleKey = lockedRoleKey || resolveGuideRoleKey(viewerCanonicalRole);
  const [superSelectedRole, setSuperSelectedRole] = useState<GuideRoleKey>(
    lockedRoleKey || "STATE_COORDINATOR"
  );

  const activeRoleKey: GuideRoleKey = isSuper ? superSelectedRole : viewerLockedRole;
  const playbook = ROLE_PLAYBOOKS[activeRoleKey];

  const [view, setView] = useState<GuideView>("chapters");
  const [selectedModuleId, setSelectedModuleId] = useState<string>(
    playbook.modules[0].id
  );

  // Keep selected chapter valid and hide Quiz tab when switching away from a role with an exam
  useEffect(() => {
    setSelectedModuleId(playbook.modules[0].id);
    if (view === "quiz" && !playbook.hasServerExam) {
      setView("chapters");
    }
  }, [activeRoleKey, playbook.modules, playbook.hasServerExam, view]);

  // Resolve the correct portal base path strictly for the active role
  const resolvedBasePath = useMemo(() => {
    if (!isSuper && portalBasePath) return portalBasePath;
    if (!isSuper && activeRoleKey === "RN") {
      return location.pathname.startsWith("/admin/rn") ? "/admin/rn" : "/admin/rm";
    }
    return playbook.defaultBasePath;
  }, [isSuper, portalBasePath, activeRoleKey, location.pathname, playbook.defaultBasePath]);

  const resolvedUserId = effectiveUserId || user?.id || user?.uid || "manager-default";
  const storageKey = `vacs_role_guide_v2_${activeRoleKey}_${resolvedUserId}`;

  const [roleProgress, setRoleProgress] = useState<RoleGuideProgressState>(() => {
    const local = readLocalRoleProgress(storageKey);
    if (local) return local;
    const savedByRole = progressPayload?.roleGuidesProgress?.[activeRoleKey];
    if (savedByRole) {
      return {
        completedModuleIds: Array.isArray(savedByRole.completedModuleIds)
          ? savedByRole.completedModuleIds
          : [],
        completedChecklistIds: Array.isArray(savedByRole.completedChecklistIds)
          ? savedByRole.completedChecklistIds
          : [],
      };
    }
    if (activeRoleKey === "STATE_COORDINATOR") {
      return {
        completedModuleIds: Array.isArray(progressPayload?.coordinatorCompletedModuleIds)
          ? progressPayload.coordinatorCompletedModuleIds
          : [],
        completedChecklistIds: Array.isArray(progressPayload?.coordinatorChecklistIds)
          ? progressPayload.coordinatorChecklistIds
          : [],
      };
    }
    return { completedModuleIds: [], completedChecklistIds: [] };
  });

  // Reload role-namespaced progress when active role or user changes
  useEffect(() => {
    const local = readLocalRoleProgress(storageKey);
    if (local) {
      setRoleProgress(local);
      return;
    }
    const savedByRole = progressPayload?.roleGuidesProgress?.[activeRoleKey];
    if (savedByRole) {
      setRoleProgress({
        completedModuleIds: Array.isArray(savedByRole.completedModuleIds)
          ? savedByRole.completedModuleIds
          : [],
        completedChecklistIds: Array.isArray(savedByRole.completedChecklistIds)
          ? savedByRole.completedChecklistIds
          : [],
      });
      return;
    }
    if (activeRoleKey === "STATE_COORDINATOR") {
      setRoleProgress({
        completedModuleIds: Array.isArray(progressPayload?.coordinatorCompletedModuleIds)
          ? progressPayload.coordinatorCompletedModuleIds
          : [],
        completedChecklistIds: Array.isArray(progressPayload?.coordinatorChecklistIds)
          ? progressPayload.coordinatorChecklistIds
          : [],
      });
      return;
    }
    setRoleProgress({ completedModuleIds: [], completedChecklistIds: [] });
  }, [storageKey, activeRoleKey, progressPayload]);

  const persistRoleProgress = (next: RoleGuideProgressState) => {
    setRoleProgress(next);
    writeLocalRoleProgress(storageKey, next);
    if (onSaveCoordinatorProgress) {
      const existingMap = progressPayload?.roleGuidesProgress || {};
      const patch: Record<string, any> = {
        roleGuidesProgress: {
          ...existingMap,
          [activeRoleKey]: next,
        },
      };
      if (activeRoleKey === "STATE_COORDINATOR") {
        patch.coordinatorCompletedModuleIds = next.completedModuleIds;
        patch.coordinatorChecklistIds = next.completedChecklistIds;
      }
      onSaveCoordinatorProgress(patch);
    }
  };

  const validModuleIds = useMemo(
    () => new Set(playbook.modules.map((m) => m.id)),
    [playbook.modules]
  );
  const validChecklistIds = useMemo(
    () => new Set(playbook.checklist.map((c) => c.id)),
    [playbook.checklist]
  );

  const completedModuleIds = roleProgress.completedModuleIds.filter((id) =>
    validModuleIds.has(id)
  );
  const completedChecklistIds = roleProgress.completedChecklistIds.filter((id) =>
    validChecklistIds.has(id)
  );

  const totalSteps = playbook.modules.length + playbook.checklist.length;
  const doneSteps = completedModuleIds.length + completedChecklistIds.length;
  const progressPct = totalSteps > 0 ? Math.round((doneSteps / totalSteps) * 100) : 0;

  const selectedModuleIndex = Math.max(
    0,
    playbook.modules.findIndex((m) => m.id === selectedModuleId)
  );
  const selectedModule = playbook.modules[selectedModuleIndex] || playbook.modules[0];
  const isModuleDone = completedModuleIds.includes(selectedModule.id);

  const handleToggleModuleDone = (moduleId: string) => {
    const exists = completedModuleIds.includes(moduleId);
    const nextIds = exists
      ? completedModuleIds.filter((id) => id !== moduleId)
      : [...completedModuleIds, moduleId];
    persistRoleProgress({
      completedModuleIds: nextIds,
      completedChecklistIds,
    });
  };

  const handleToggleChecklistItem = (itemId: string) => {
    const exists = completedChecklistIds.includes(itemId);
    const nextIds = exists
      ? completedChecklistIds.filter((id) => id !== itemId)
      : [...completedChecklistIds, itemId];
    persistRoleProgress({
      completedModuleIds,
      completedChecklistIds: nextIds,
    });
  };

  const handleResetChecklist = () => {
    persistRoleProgress({
      completedModuleIds,
      completedChecklistIds: [],
    });
  };

  // Server-graded exam state (Coordinator track only)
  const bestExamScore = Number(progressPayload?.coordinatorExamBestScore || 0);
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

  useEffect(() => {
    if (!playbook.hasServerExam) return;
    let active = true;
    const loadQuestions = async () => {
      setLoadingQuestions(true);
      try {
        const res = await fetch(
          `/api/academy/coordinator-guide/${encodeURIComponent(resolvedUserId)}`
        );
        if (!res.ok) throw new Error("Could not load quiz questions right now.");
        const data = await safeParseJson(res);
        if (active && Array.isArray(data?.questions)) {
          setExamQuestions(data.questions);
        }
      } catch (err: any) {
        if (active) {
          setExamError(err?.message || "Could not load quiz questions right now.");
        }
      } finally {
        if (active) setLoadingQuestions(false);
      }
    };
    loadQuestions();
    return () => {
      active = false;
    };
  }, [playbook.hasServerExam, resolvedUserId]);

  const handleSubmitExam = async () => {
    setExamError(null);
    if (examQuestions.length === 0) {
      setExamError("Questions are still loading. Try again in a moment.");
      return;
    }
    if (examQuestions.some((q) => !examAnswers[q.id])) {
      setExamError(`Please answer all ${examQuestions.length} questions before submitting.`);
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
        throw new Error(data?.message || data?.error || "Could not grade quiz.");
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
      setExamError(err?.message || "Could not submit quiz right now.");
    } finally {
      setSubmittingExam(false);
    }
  };

  const isGuideComplete =
    completedModuleIds.length === playbook.modules.length &&
    completedChecklistIds.length === playbook.checklist.length &&
    (!playbook.hasServerExam || bestExamScore >= 85);

  const navTabs: { id: GuideView; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
    { id: "chapters", label: "Guide Chapters", icon: BookOpen },
    { id: "map", label: "Dashboard Map", icon: Map },
    { id: "daily", label: "Daily Routine", icon: Clock },
    { id: "checklist", label: "Readiness Check", icon: ClipboardCheck },
    ...(playbook.hasServerExam
      ? [{ id: "quiz" as const, label: "Knowledge Quiz", icon: Award }]
      : []),
  ];

  return (
    <div className="space-y-5">
      {/* Super Admin-Only Role Guide Switcher */}
      {isSuper && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#667085]">
            <ShieldCheck size={15} className="text-[#212E61] shrink-0" />
            <span>
              <strong className="text-[#212E61]">Super Admin Preview:</strong> Switch between
              manager guides below. Each staff role can only see their own guide.
            </span>
          </div>
          <div
            className="inline-flex flex-wrap gap-1 bg-[#F7F8FA] p-1 rounded-xl border border-[#E6EAF0]"
            role="tablist"
            aria-label="Preview manager guide by role"
          >
            {ROLE_PLAYBOOK_ORDER.map((roleKey) => {
              const item = ROLE_PLAYBOOKS[roleKey];
              const active = activeRoleKey === roleKey;
              return (
                <button
                  key={roleKey}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSuperSelectedRole(roleKey)}
                  className={cn(
                    "h-9 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer",
                    active
                      ? "bg-[#212E61] text-white shadow-xs"
                      : "text-[#475467] hover:text-[#212E61] hover:bg-white"
                  )}
                >
                  {item.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Clean Executive Header Card */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#86602B]">
              {playbook.portalLabel}
            </p>
            <h2 className="text-xl sm:text-2xl font-bold text-[#212E61] tracking-tight">
              {playbook.roleName} Guide &amp; Check
            </h2>
            <p className="text-sm text-[#667085] leading-relaxed">
              {playbook.summary}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 lg:gap-8 pt-1 shrink-0 tabular-nums">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#667085]">
                Chapters Done
              </p>
              <p className="text-xl font-bold text-[#212E61] mt-0.5">
                {completedModuleIds.length} / {playbook.modules.length}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#667085]">
                Checklist
              </p>
              <p className="text-xl font-bold text-[#212E61] mt-0.5">
                {completedChecklistIds.length} / {playbook.checklist.length}
              </p>
            </div>
            {playbook.hasServerExam && (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#667085]">
                  Best Quiz Score
                </p>
                <p
                  className={cn(
                    "text-xl font-bold mt-0.5",
                    bestExamScore >= 85 ? "text-[#065F46]" : "text-[#212E61]"
                  )}
                >
                  {bestExamScore > 0 ? `${bestExamScore}%` : "—"}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Minimal Progress Strip */}
        <div className="mt-5 pt-4 border-t border-[#E6EAF0] flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1">
            <div className="flex items-center justify-between text-xs mb-1.5 tabular-nums">
              <span className="font-semibold text-[#263044]">
                {isGuideComplete ? "All checks complete" : "Guide completion"}
              </span>
              <span className="font-bold text-[#212E61]">{progressPct}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#EEF2F6] overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-300",
                  isGuideComplete ? "bg-[#16A34A]" : "bg-[#212E61]"
                )}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <p className="text-xs text-[#667085] sm:max-w-xs leading-snug">
            <strong className="text-[#263044]">Escalate to:</strong>{" "}
            {playbook.escalatesTo.join(" · ")}
          </p>
        </div>

        {/* Clean Segmented Sub-Navigation */}
        <div className="mt-5 pt-4 border-t border-[#E6EAF0] flex flex-wrap gap-1.5">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const active = view === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setView(tab.id)}
                className={cn(
                  "inline-flex items-center gap-2 h-10 px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer",
                  active
                    ? "bg-[#212E61] text-white"
                    : "text-[#475467] hover:text-[#212E61] hover:bg-[#F7F8FA]"
                )}
              >
                <Icon size={15} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* VIEW 1: NUMBERED GUIDE CHAPTERS (Master-Detail) */}
      {view === "chapters" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Chapter Index */}
          <div className="lg:col-span-4 bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden divide-y divide-[#E6EAF0]">
            {playbook.modules.map((mod) => {
              const active = selectedModule.id === mod.id;
              const done = completedModuleIds.includes(mod.id);
              const numLabel = String(mod.moduleNumber).padStart(2, "0");
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => setSelectedModuleId(mod.id)}
                  className={cn(
                    "w-full text-left px-4 py-3.5 flex items-start gap-3 transition-colors cursor-pointer",
                    active ? "bg-[#F4F6FA]" : "bg-white hover:bg-[#F9FAFB]"
                  )}
                >
                  <span
                    className={cn(
                      "w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums",
                      done
                        ? "bg-[#DCFCE7] text-[#166534]"
                        : active
                          ? "bg-[#212E61] text-white"
                          : "bg-[#F2F4F7] text-[#475467]"
                    )}
                  >
                    {done ? <Check size={14} /> : numLabel}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p
                      className={cn(
                        "text-sm font-semibold leading-snug",
                        active ? "text-[#212E61]" : "text-[#263044]"
                      )}
                    >
                      {mod.title}
                    </p>
                    <p className="text-xs text-[#667085] mt-0.5 line-clamp-2">
                      {mod.coreFocus}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Chapter Detail */}
          <div className="lg:col-span-8 bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-7 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#E6EAF0]">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#86602B] tabular-nums">
                  Chapter {String(selectedModule.moduleNumber).padStart(2, "0")} of{" "}
                  {String(playbook.modules.length).padStart(2, "0")}
                </p>
                <h3 className="text-lg sm:text-xl font-bold text-[#212E61] mt-1">
                  {selectedModule.title}
                </h3>
                <p className="text-xs text-[#667085] mt-0.5">{selectedModule.coreFocus}</p>
              </div>
              {isModuleDone && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#166534]">
                  <CheckCircle2 size={15} />
                  Reviewed
                </span>
              )}
            </div>

            <p className="text-sm text-[#344054] leading-relaxed">{selectedModule.summary}</p>

            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#667085] mb-3">
                What To Do
              </p>
              <ul className="space-y-2.5">
                {selectedModule.keyTasks.map((task, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-sm text-[#263044]">
                    <span className="w-5 h-5 rounded-full bg-[#F2F4F7] text-[#212E61] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed">{task}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Flat Two-Column Standard vs Boundary (no nested card boxes) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-5 border-t border-[#E6EAF0]">
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#212E61]">
                  VACS Standard
                </p>
                <p className="text-xs sm:text-sm text-[#475467] leading-relaxed">
                  {selectedModule.standard}
                </p>
              </div>
              <div className="space-y-1.5 md:border-l md:border-[#E6EAF0] md:pl-6">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#92400E] inline-flex items-center gap-1.5">
                  <Lock size={12} />
                  When To Escalate
                </p>
                <p className="text-xs sm:text-sm text-[#475467] leading-relaxed">
                  {selectedModule.escalationBoundary}
                </p>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="pt-5 border-t border-[#E6EAF0] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  onClick={() => handleToggleModuleDone(selectedModule.id)}
                  className={cn(
                    "h-10 px-4 rounded-xl text-xs font-semibold gap-2",
                    isModuleDone
                      ? "bg-[#DCFCE7] text-[#166534] hover:bg-[#BBF7D0]"
                      : "bg-[#212E61] text-white hover:bg-[#19234B]"
                  )}
                >
                  <CheckCircle2 size={15} />
                  <span>{isModuleDone ? "Marked Reviewed" : "Mark Chapter Reviewed"}</span>
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={selectedModuleIndex === 0}
                  onClick={() =>
                    setSelectedModuleId(playbook.modules[selectedModuleIndex - 1].id)
                  }
                  className="h-10 px-3.5 rounded-xl text-xs font-semibold gap-1.5"
                >
                  <ArrowLeft size={14} />
                  <span>Previous</span>
                </Button>
                {selectedModuleIndex < playbook.modules.length - 1 ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      setSelectedModuleId(playbook.modules[selectedModuleIndex + 1].id)
                    }
                    className="h-10 px-3.5 rounded-xl text-xs font-semibold gap-1.5"
                  >
                    <span>Next Chapter</span>
                    <ArrowRight size={14} />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setView("map")}
                    className="h-10 px-3.5 rounded-xl text-xs font-semibold gap-1.5"
                  >
                    <span>Open Dashboard Map</span>
                    <ArrowRight size={14} />
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: DASHBOARD MAP (Clean Single-Surface Table) */}
      {view === "map" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E6EAF0] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#212E61]">
                {playbook.roleName} Pages
              </h3>
              <p className="text-xs text-[#667085] mt-0.5">
                Every link below opens a page inside the {playbook.portalLabel}.
              </p>
            </div>
            <span className="text-xs font-semibold text-[#667085] tabular-nums">
              {playbook.navMap.length} pages
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F7F8FA] border-b border-[#E6EAF0] text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                  <th className="py-3 px-5">Page</th>
                  <th className="py-3 px-4">Area</th>
                  <th className="py-3 px-4">What To Do Here</th>
                  <th className="py-3 px-5 text-right">Shortcut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0] text-sm">
                {playbook.navMap.map((entry) => {
                  const targetPath = `${resolvedBasePath}${entry.routeSuffix}`;
                  return (
                    <tr
                      key={`${activeRoleKey}-${entry.label}`}
                      className="hover:bg-[#F9FAFB] transition-colors"
                    >
                      <td className="py-3.5 px-5 font-semibold text-[#212E61] whitespace-nowrap align-top">
                        {entry.label}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold text-[#86602B] whitespace-nowrap align-top">
                        {entry.stage}
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <p className="text-xs sm:text-sm text-[#263044]">{entry.purpose}</p>
                        <p className="text-xs text-[#667085] mt-1">
                          First step: {entry.firstAction}
                        </p>
                      </td>
                      <td className="py-3.5 px-5 text-right align-top whitespace-nowrap">
                        <Link
                          to={targetPath}
                          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-semibold text-[#212E61] hover:bg-[#EEF2F6] transition-colors"
                        >
                          <span>Open</span>
                          <ExternalLink size={13} />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 3: DAILY ROUTINE & EXCEPTION PLAYBOOK */}
      {view === "daily" && (
        <div className="space-y-5">
          {/* 3-Step WAT Timeline */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6">
            <div className="pb-4 border-b border-[#E6EAF0]">
              <h3 className="text-base font-bold text-[#212E61]">Daily Check Routine (WAT)</h3>
              <p className="text-xs text-[#667085] mt-0.5">
                Three short check-ins keep your portal accurate from morning to close.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-5">
              {playbook.dailyRoutines.map((block, idx) => (
                <div
                  key={block.title}
                  className={cn(
                    "space-y-2.5",
                    idx > 0 && "md:border-l md:border-[#E6EAF0] md:pl-6"
                  )}
                >
                  <p className="text-xs font-bold text-[#86602B] tabular-nums">{block.window}</p>
                  <h4 className="text-sm font-bold text-[#212E61]">{block.title}</h4>
                  <p className="text-xs text-[#667085] leading-relaxed">{block.summary}</p>
                  <ul className="space-y-1.5 pt-1 text-xs text-[#344054]">
                    {block.steps.map((step, sIdx) => (
                      <li key={sIdx} className="flex items-start gap-2">
                        <Check size={13} className="text-[#16A34A] shrink-0 mt-0.5" />
                        <span className="leading-relaxed">{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          {/* Exception Decision Table */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E6EAF0]">
              <h3 className="text-base font-bold text-[#212E61]">What To Do When Issues Happen</h3>
              <p className="text-xs text-[#667085] mt-0.5">
                Follow the first step right away, then escalate if the condition applies.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F7F8FA] border-b border-[#E6EAF0] text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                    <th className="py-3 px-5">What Happened</th>
                    <th className="py-3 px-4">First Step</th>
                    <th className="py-3 px-5">When To Escalate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6EAF0] text-xs sm:text-sm">
                  {playbook.exceptions.map((row) => (
                    <tr key={row.title} className="hover:bg-[#F9FAFB]">
                      <td className="py-3.5 px-5 font-semibold text-[#212E61] align-top">
                        {row.title}
                      </td>
                      <td className="py-3.5 px-4 text-[#263044] align-top leading-relaxed">
                        {row.firstStep}
                      </td>
                      <td className="py-3.5 px-5 text-[#475467] align-top leading-relaxed">
                        {row.escalateWhen}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Clear Role Boundaries */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-[#166534]">
                  You Can Handle Directly
                </p>
                <ul className="space-y-2 text-xs sm:text-sm text-[#263044]">
                  {playbook.allowedDirectly.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <CheckCircle2 size={15} className="text-[#16A34A] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-2.5 md:border-l md:border-[#E6EAF0] md:pl-6">
                <p className="text-xs font-bold uppercase tracking-wider text-[#92400E]">
                  Always Escalate First
                </p>
                <ul className="space-y-2 text-xs sm:text-sm text-[#263044]">
                  {playbook.mustEscalate.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Lock size={14} className="text-[#B45309] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <p className="mt-5 pt-4 border-t border-[#E6EAF0] text-xs text-[#667085] leading-relaxed">
              {playbook.boundaryNote}
            </p>
          </div>
        </div>
      )}

      {/* VIEW 4: INTERACTIVE READINESS CHECKLIST */}
      {view === "checklist" && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E6EAF0] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#212E61]">
                {playbook.roleName} Readiness Checklist
              </h3>
              <p className="text-xs text-[#667085] mt-0.5 tabular-nums">
                {completedChecklistIds.length} of {playbook.checklist.length} confirmed. Saved
                only for your role profile.
              </p>
            </div>
            {completedChecklistIds.length > 0 && (
              <Button
                type="button"
                variant="outline"
                onClick={handleResetChecklist}
                className="h-9 px-3.5 rounded-xl text-xs font-semibold gap-1.5"
              >
                <RotateCcw size={13} />
                <span>Reset</span>
              </Button>
            )}
          </div>

          <div className="divide-y divide-[#E6EAF0]">
            {playbook.checklist.map((item) => {
              const checked = completedChecklistIds.includes(item.id);
              return (
                <label
                  key={item.id}
                  className={cn(
                    "min-h-[52px] px-5 py-3.5 flex items-center gap-3.5 cursor-pointer transition-colors",
                    checked ? "bg-[#F0FDF4]" : "bg-white hover:bg-[#F9FAFB]"
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => handleToggleChecklistItem(item.id)}
                    className="w-4 h-4 accent-[#212E61] shrink-0"
                  />
                  <span
                    className={cn(
                      "text-sm leading-snug",
                      checked ? "text-[#166534] font-medium" : "text-[#263044]"
                    )}
                  >
                    {item.text}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW 5: SERVER-GRADED KNOWLEDGE QUIZ (Coordinator track only) */}
      {view === "quiz" && playbook.hasServerExam && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E6EAF0]">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#86602B]">
                Pass Mark: 85%
              </p>
              <h3 className="text-lg font-bold text-[#212E61] mt-0.5">
                State Coordinator Knowledge Quiz
              </h3>
              <p className="text-xs text-[#667085] mt-0.5">
                Short scenarios covering shift rules, rank checks, live proof, and escalations.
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
                className="h-10 px-5 rounded-xl text-xs font-semibold bg-[#212E61] hover:bg-[#19234B] text-white shrink-0"
              >
                {bestExamScore > 0 ? "Retake Quiz" : "Start Quiz"}
              </Button>
            )}
          </div>

          {examError && (
            <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold flex items-center gap-2">
              <ShieldAlert size={16} className="shrink-0" />
              <span>{examError}</span>
            </div>
          )}

          {examStarted ? (
            <div className="space-y-6">
              {loadingQuestions ? (
                <div className="flex items-center gap-2 text-xs font-semibold text-[#667085] py-6">
                  <Loader2 size={16} className="animate-spin" />
                  <span>Loading questions...</span>
                </div>
              ) : (
                examQuestions.map((q, idx) => (
                  <div
                    key={q.id}
                    className={cn(
                      "space-y-2.5",
                      idx > 0 && "pt-5 border-t border-[#E6EAF0]"
                    )}
                  >
                    <p className="text-sm font-semibold text-[#212E61]">
                      {idx + 1}. {q.questionText}
                    </p>
                    <div className="space-y-2">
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
                              "w-full text-left px-4 py-3 rounded-xl border text-xs sm:text-sm transition-colors cursor-pointer",
                              chosen
                                ? "bg-[#212E61] text-white border-[#212E61] font-medium"
                                : "bg-white text-[#263044] border-[#E6EAF0] hover:bg-[#F7F8FA]"
                            )}
                          >
                            <span className="font-bold mr-2 tabular-nums">{opt.optionKey}.</span>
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
                  className="h-10 px-5 rounded-xl text-xs font-semibold"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handleSubmitExam}
                  disabled={submittingExam || loadingQuestions || examQuestions.length === 0}
                  className="h-10 px-6 rounded-xl text-xs font-semibold bg-[#212E61] hover:bg-[#19234B] text-white gap-2"
                >
                  {submittingExam && <Loader2 size={14} className="animate-spin" />}
                  <span>{submittingExam ? "Grading..." : "Submit Quiz"}</span>
                </Button>
              </div>
            </div>
          ) : examResult ? (
            <div className="space-y-4">
              <div
                className={cn(
                  "p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2",
                  examResult.passed
                    ? "bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]"
                    : "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]"
                )}
              >
                <p className="text-sm font-semibold">
                  {examResult.passed
                    ? "Passed! Your State Coordinator readiness is confirmed."
                    : "Score below 85%. Review the feedback below and try again."}
                </p>
                <span className="text-lg font-bold tabular-nums shrink-0">
                  {examResult.scorePct}%
                </span>
              </div>

              <div className="divide-y divide-[#E6EAF0] border border-[#E6EAF0] rounded-xl overflow-hidden">
                {examResult.breakdown.map((item, idx) => (
                  <div key={item.id} className="px-4 py-3 text-xs space-y-1 bg-white">
                    <p className="font-semibold text-[#212E61]">
                      Question {idx + 1}: Your answer {item.selectedKey} ·{" "}
                      <span
                        className={item.isCorrect ? "text-[#166534]" : "text-[#991B1B]"}
                      >
                        {item.isCorrect ? "Correct" : `Correct answer: ${item.correctKey}`}
                      </span>
                    </p>
                    <p className="text-[#667085] leading-relaxed">{item.rationale}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-sm text-[#667085] tabular-nums">
              Finish the 5 chapters and readiness checklist, then take the{" "}
              {examQuestions.length || 9}-question check. Best recorded score:{" "}
              <strong className="text-[#212E61]">
                {bestExamScore > 0 ? `${bestExamScore}%` : "Not taken yet"}
              </strong>
              .
            </p>
          )}
        </div>
      )}
    </div>
  );
}
