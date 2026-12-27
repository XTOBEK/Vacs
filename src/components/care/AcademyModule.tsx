import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  BookOpen,
  Calendar,
  ClipboardCheck,
  Compass,
  GraduationCap,
  PhoneCall,
} from "lucide-react";
import { auth } from "../../lib/firebase";
import { cn } from "../../lib/utils";
import { isSuperAdminUser, resolveCanonicalRole } from "../../lib/rbac";
import { CaregiverAcademyProgress } from "../../lib/vacsAcademyData";
import { resolveGuideRoleKey } from "../../lib/coordinatorOperationsGuide";
import ShiftCompanionPocketGuide from "./academy/ShiftCompanionPocketGuide";
import TieredCurriculumTab from "./academy/TieredCurriculumTab";
import CoordinatorOperationsTab from "./academy/CoordinatorOperationsTab";
import AcademyTrainingTrackerTab from "./academy/AcademyTrainingTrackerTab";
import MyLearningPlanView from "./academy/MyLearningPlanView";
import {
  loadExamSettingsWithFallback,
  loadProgressWithFallback,
  saveProgressWithFallback,
} from "../../lib/academyClientStore";

interface AcademyModuleProps {
  user?: any;
  initialTab?: "tiered" | "coordinator" | "pocket-guide" | "school-admin";
}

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

export default function AcademyModule({ user, initialTab }: AcademyModuleProps) {
  const location = useLocation();
  const canonicalRole = resolveCanonicalRole(user);
  const roleUpper = String(user?.role || "").toUpperCase().trim();
  const isSuperAdmin = isSuperAdminUser(user);
  const isHeadMaster = canonicalRole === "HM";
  const isRn = canonicalRole === "RN";
  const isCoordinator = canonicalRole === "STATE_COORDINATOR";
  const isHr = canonicalRole === "HR";

  // Strict per-role access permissions inside the shared Academy wrapper:
  // - Only Super Admin & Head of Academy (HM) can access the school enrolment & training tracker.
  // - Only Super Admin, HM & RN can access the tiered training & grading tracker.
  // - Every manager role (Super Admin, HM, RN, Coordinator, HR) gets their OWN locked Manager Guide & Check.
  const canViewSchoolAdmin = isSuperAdmin || isHeadMaster;
  const canViewTiered = isSuperAdmin || isHeadMaster || isRn;
  const isManager = isSuperAdmin || isHeadMaster || isRn || isCoordinator || isHr;

  const allowedTabs = useMemo(() => {
    const tabs: ("school-admin" | "tiered" | "coordinator" | "pocket-guide")[] = [];
    if (canViewSchoolAdmin) tabs.push("school-admin");
    if (canViewTiered) tabs.push("tiered");
    if (isManager) tabs.push("coordinator");
    if (isManager) tabs.push("pocket-guide");
    return tabs;
  }, [canViewSchoolAdmin, canViewTiered, isManager]);

  const defaultTab = useMemo<"school-admin" | "tiered" | "coordinator" | "pocket-guide">(() => {
    if (initialTab && allowedTabs.includes(initialTab)) return initialTab;
    if (canViewSchoolAdmin) return "school-admin";
    if (canViewTiered) return "tiered";
    return "coordinator";
  }, [initialTab, allowedTabs, canViewSchoolAdmin, canViewTiered]);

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

  const [activeTab, setActiveTab] = useState<
    "tiered" | "coordinator" | "pocket-guide" | "school-admin"
  >(defaultTab);
  const [learnerViewMode, setLearnerViewMode] = useState<"learning-plan" | "study-library">(
    "learning-plan"
  );
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);

  useEffect(() => {
    if (initialTab && allowedTabs.includes(initialTab)) {
      setActiveTab(initialTab);
    } else if (!allowedTabs.includes(activeTab)) {
      setActiveTab(defaultTab);
    }
  }, [initialTab, allowedTabs, activeTab, defaultTab]);

  const [academyProgress, setAcademyProgress] = useState<CaregiverAcademyProgress>(() =>
    createDefaultAcademyProgress(effectiveUserId)
  );
  const [examSettings, setExamSettings] = useState<{
    examOpen: boolean;
    durationMinutes: number;
    pacingMode: "FOUR_MONTH" | "ACCELERATED" | "FLEXIBLE";
    daysPerSubject: number;
    windowNote: string;
  }>({
    examOpen: true,
    durationMinutes: 30,
    pacingMode: "FOUR_MONTH",
    daysPerSubject: 5,
    windowNote: "Lessons and exams follow your personal learning plan assigned by the Head of Academy.",
  });

  useEffect(() => {
    let active = true;
    loadExamSettingsWithFallback()
      .then((settings) => {
        if (!active || !settings) return;
        setExamSettings({
          examOpen: Boolean(settings.examOpen),
          durationMinutes: Number(settings.durationMinutes || 30),
          pacingMode: settings.pacingMode || "FOUR_MONTH",
          daysPerSubject: Number(settings.daysPerSubject ?? 5),
          windowNote: String(settings.windowNote || ""),
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isManager) return;
    let active = true;
    loadProgressWithFallback(effectiveUserId, createDefaultAcademyProgress)
      .then((progress) => {
        if (active && progress) {
          setAcademyProgress(progress);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [effectiveUserId, isManager]);

  const handleUpdateAcademyProgress = useCallback(
    (patch: Partial<CaregiverAcademyProgress>) => {
      setAcademyProgress((prev) => {
        const merged = { ...prev, ...patch, userId: effectiveUserId };
        saveProgressWithFallback(effectiveUserId, merged);
        return merged;
      });
    },
    [effectiveUserId]
  );

  // Caregivers & Public Students: Personal Learning Plan + Study Library
  if (!isManager) {
    const inferredLearnerType =
      roleUpper === "PUBLIC" || roleUpper === "STUDENT" || roleUpper === "ACADEMY_STUDENT"
        ? "PUBLIC"
        : "STAFF";
    return (
      <div className="space-y-4">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setLearnerViewMode("learning-plan")}
              className={cn(
                "inline-flex items-center gap-2 h-10 px-4 rounded-xl text-xs font-bold border transition-colors cursor-pointer",
                learnerViewMode === "learning-plan"
                  ? "bg-[#212E61] text-white border-[#212E61]"
                  : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0] hover:bg-white"
              )}
            >
              <ClipboardCheck size={15} />
              <span>My Learning Plan</span>
            </button>
            <button
              type="button"
              onClick={() => setLearnerViewMode("study-library")}
              className={cn(
                "inline-flex items-center gap-2 h-10 px-4 rounded-xl text-xs font-bold border transition-colors cursor-pointer",
                learnerViewMode === "study-library"
                  ? "bg-[#212E61] text-white border-[#212E61]"
                  : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0] hover:bg-white"
              )}
            >
              <GraduationCap size={15} />
              <span>Study Library &amp; Exams (Levels 1–4)</span>
            </button>
          </div>
        </div>

        {learnerViewMode === "learning-plan" ? (
          <MyLearningPlanView
            userId={effectiveUserId}
            user={user}
            learnerType={inferredLearnerType}
            basePath={inferredLearnerType === "PUBLIC" ? "/portal/student" : "/portal/caregiver"}
            onOpenClassroom={() => setLearnerViewMode("study-library")}
          />
        ) : (
          <TieredCurriculumTab
            effectiveUserId={effectiveUserId}
            user={user}
            examSettings={examSettings}
            canBypassExamGate={false}
          />
        )}
      </div>
    );
  }

  const guideTabLabel = isSuperAdmin
    ? "Manager Guide & Check"
    : isRn
      ? "RN Guide & Check"
      : isHeadMaster
        ? "HM Guide & Check"
        : isHr
          ? "HR Guide & Check"
          : "Coordinator Guide & Check";

  const portalBasePath = isSuperAdmin
    ? undefined
    : isRn
      ? location.pathname.startsWith("/admin/rn")
        ? "/admin/rn"
        : "/admin/rm"
      : isHeadMaster
        ? "/admin/hm"
        : isHr
          ? "/admin/hr"
          : "/admin/coordinator";

  const lockedRoleKey = isSuperAdmin ? undefined : resolveGuideRoleKey(canonicalRole);

  return (
    <div className="space-y-5">
      {/* Role-Scoped Navigation Bar */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap gap-1.5">
          {canViewSchoolAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab("school-admin")}
              className={cn(
                "inline-flex items-center gap-2 h-10 px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap",
                activeTab === "school-admin"
                  ? "bg-[#212E61] text-white"
                  : "text-[#475467] hover:text-[#212E61] hover:bg-[#F7F8FA]"
              )}
            >
              <Calendar size={15} />
              <span>Enrolment &amp; Training Tracker</span>
            </button>
          )}
          {canViewTiered && (
            <button
              type="button"
              onClick={() => setActiveTab("tiered")}
              className={cn(
                "inline-flex items-center gap-2 h-10 px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap",
                activeTab === "tiered"
                  ? "bg-[#212E61] text-white"
                  : "text-[#475467] hover:text-[#212E61] hover:bg-[#F7F8FA]"
              )}
            >
              <GraduationCap size={15} />
              <span>{isRn ? "Training & Grades" : "Grades, Tuition & Promotions"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveTab("coordinator")}
            className={cn(
              "inline-flex items-center gap-2 h-10 px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap",
              activeTab === "coordinator"
                ? "bg-[#212E61] text-white"
                : "text-[#475467] hover:text-[#212E61] hover:bg-[#F7F8FA]"
            )}
          >
            <Compass size={15} />
            <span>{guideTabLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("pocket-guide")}
            className={cn(
              "inline-flex items-center gap-2 h-10 px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap",
              activeTab === "pocket-guide"
                ? "bg-[#212E61] text-white"
                : "text-[#475467] hover:text-[#212E61] hover:bg-[#F7F8FA]"
            )}
          >
            <PhoneCall size={15} />
            <span>Quick Help Contacts</span>
          </button>
        </div>

        {(isSuperAdmin || isRn) && (
          <Link
            to={
              isSuperAdmin
                ? "/admin/superadmin/cms"
                : `${location.pathname.startsWith("/admin/rn") ? "/admin/rn" : "/admin/rm"}/cms`
            }
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] text-xs font-semibold text-[#212E61] whitespace-nowrap transition-colors"
          >
            <BookOpen size={14} />
            Edit Lessons
          </Link>
        )}
      </div>

      {activeTab === "coordinator" && (
        <CoordinatorOperationsTab
          effectiveUserId={effectiveUserId}
          user={user}
          progressPayload={academyProgress}
          lockedRoleKey={lockedRoleKey}
          portalBasePath={portalBasePath}
          onSaveCoordinatorProgress={handleUpdateAcademyProgress}
        />
      )}

      {activeTab === "tiered" && canViewTiered && (
        <TieredCurriculumTab
          effectiveUserId={effectiveUserId}
          user={user}
          examSettings={examSettings}
          canBypassExamGate={isSuperAdmin || isHeadMaster || isRn}
          selectedStudentId={selectedStudentId}
        />
      )}

      {activeTab === "school-admin" && canViewSchoolAdmin && (
        <AcademyTrainingTrackerTab
          user={user}
          onInspectLegacyProgress={
            isSuperAdmin || isHeadMaster
              ? (uid) => {
                  setSelectedStudentId(uid);
                  setActiveTab("tiered");
                }
              : undefined
          }
        />
      )}

      {activeTab === "pocket-guide" && <ShiftCompanionPocketGuide />}
    </div>
  );
}
