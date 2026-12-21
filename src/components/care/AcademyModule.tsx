import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  GraduationCap,
  PhoneCall,
} from "lucide-react";
import { auth } from "../../lib/firebase";
import { cn } from "../../lib/utils";
import { CaregiverAcademyProgress } from "../../lib/vacsAcademyData";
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
  const roleUpper = String(user?.role || "").toUpperCase().trim();
  const isSuperAdmin =
    user?.isSuper === true ||
    String(user?.email || "").toLowerCase().trim() === "princewill.iwuoha@gmail.com";
  const isHeadMaster = roleUpper === "HM" || roleUpper === "HEAD_MASTER";
  const isCoordinator = roleUpper === "ADMIN" && !isSuperAdmin;
  const isSupervisor = isSuperAdmin || roleUpper === "RN" || isHeadMaster;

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
  >(initialTab || (isCoordinator ? "coordinator" : "school-admin"));
  const [learnerViewMode, setLearnerViewMode] = useState<"learning-plan" | "study-library">(
    "learning-plan"
  );
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);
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
    if (!isCoordinator && !isSupervisor) return;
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
  }, [effectiveUserId, isCoordinator, isSupervisor]);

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
  if (!isCoordinator && !isSupervisor) {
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

  return (
    <div className="space-y-5">
      {/* Compact Role Switcher for Coordinators / Supervisors */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("school-admin")}
            className={cn(
              "inline-flex items-center gap-2 h-10 px-4 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap",
              activeTab === "school-admin"
                ? "bg-[#212E61] text-white border-[#212E61]"
                : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0] hover:bg-white"
            )}
          >
            <Calendar size={15} />
            <span>Enrolment &amp; Training Tracker</span>
          </button>
          {!isCoordinator && (
            <button
              type="button"
              onClick={() => setActiveTab("tiered")}
              className={cn(
                "inline-flex items-center gap-2 h-10 px-4 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap",
                activeTab === "tiered"
                  ? "bg-[#212E61] text-white border-[#212E61]"
                  : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0] hover:bg-white"
              )}
            >
              <GraduationCap size={15} />
              <span>Grades, Tuition &amp; Promotions</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveTab("coordinator")}
            className={cn(
              "inline-flex items-center gap-2 h-10 px-4 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap",
              activeTab === "coordinator"
                ? "bg-[#212E61] text-white border-[#212E61]"
                : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0] hover:bg-white"
            )}
          >
            <Compass size={15} />
            <span>Manager Guide &amp; Check</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("pocket-guide")}
            className={cn(
              "inline-flex items-center gap-2 h-10 px-4 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap",
              activeTab === "pocket-guide"
                ? "bg-[#212E61] text-white border-[#212E61]"
                : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0] hover:bg-white"
            )}
          >
            <PhoneCall size={15} />
            <span>Quick Help Contacts</span>
          </button>
        </div>

        {(isSuperAdmin || roleUpper === "RN") && (
          <Link
            to={isSuperAdmin ? "/admin/superadmin/cms" : "/admin/rn/cms"}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] text-xs font-bold text-[#212E61] whitespace-nowrap transition-colors"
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
          onSaveCoordinatorProgress={handleUpdateAcademyProgress}
        />
      )}

      {activeTab === "tiered" && !isCoordinator && (
        <TieredCurriculumTab
          effectiveUserId={effectiveUserId}
          user={user}
          examSettings={examSettings}
          canBypassExamGate={isSupervisor}
          selectedStudentId={selectedStudentId}
        />
      )}

      {activeTab === "school-admin" && (
        <AcademyTrainingTrackerTab
          user={user}
          onInspectLegacyProgress={
            isSupervisor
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
