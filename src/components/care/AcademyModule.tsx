import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  GraduationCap,
  Lock,
  PhoneCall,
  Unlock,
} from "lucide-react";
import { auth } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import { CaregiverAcademyProgress } from "../../lib/vacsAcademyData";
import ShiftCompanionPocketGuide from "./academy/ShiftCompanionPocketGuide";
import TieredCurriculumTab from "./academy/TieredCurriculumTab";
import CoordinatorOperationsTab from "./academy/CoordinatorOperationsTab";
import SchoolAdminShiftsTab from "./academy/SchoolAdminShiftsTab";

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

  const [activeTab, setActiveTab] = useState<
    "tiered" | "coordinator" | "pocket-guide" | "school-admin"
  >(initialTab || (isCoordinator ? "coordinator" : "school-admin"));
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);
  const [academyProgress, setAcademyProgress] = useState<CaregiverAcademyProgress>(() =>
    createDefaultAcademyProgress(effectiveUserId)
  );
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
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
    windowNote: "Study one subject each week across the 3-4 month program before taking the final exam.",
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
            pacingMode: data.settings.pacingMode || "FOUR_MONTH",
            daysPerSubject: Number(data.settings.daysPerSubject ?? 5),
            windowNote: String(data.settings.windowNote || ""),
          });
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isCoordinator && !isSupervisor) return;
    let active = true;
    fetch(`/api/academy/progress/${encodeURIComponent(effectiveUserId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.progress) {
          setAcademyProgress({
            ...createDefaultAcademyProgress(effectiveUserId),
            ...data.progress,
          });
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
        fetch(`/api/academy/progress/${encodeURIComponent(effectiveUserId)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(merged),
        }).catch(() => {});
        return merged;
      });
    },
    [effectiveUserId]
  );

  const handleUpdateExamSettings = async (patch: {
    examOpen?: boolean;
    durationMinutes?: number;
    pacingMode?: "FOUR_MONTH" | "ACCELERATED" | "FLEXIBLE";
    daysPerSubject?: number;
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
          updatedBy: user?.fullName || user?.email || "Supervisor",
        }),
      });
      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.settings) {
        setExamSettings({
          examOpen: Boolean(data.settings.examOpen),
          durationMinutes: Number(data.settings.durationMinutes || 30),
          pacingMode: data.settings.pacingMode || "FOUR_MONTH",
          daysPerSubject: Number(data.settings.daysPerSubject ?? 5),
          windowNote: String(data.settings.windowNote || ""),
        });
        const paceMsg =
          data.settings.pacingMode === "FOUR_MONTH"
            ? "3-4 month pace (5 days per subject)"
            : data.settings.pacingMode === "ACCELERATED"
            ? "Accelerated pace (2 days per subject)"
            : "Self-paced (no wait)";
        setStatusBanner(
          data.settings.examOpen
            ? `Saved: Exams open (${data.settings.durationMinutes} min) · ${paceMsg}.`
            : `Saved: Exams closed for study · ${paceMsg}.`
        );
        setTimeout(() => setStatusBanner(null), 4000);
      }
    } finally {
      setSavingExamSettings(false);
    }
  };

  // Caregivers & Public Students: Zero redundant tabs — direct progressive Academy workspace
  if (!isCoordinator && !isSupervisor) {
    return (
      <TieredCurriculumTab
        effectiveUserId={effectiveUserId}
        user={user}
        examSettings={examSettings}
        canBypassExamGate={false}
      />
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
            <span>Students &amp; School Shifts</span>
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

        {statusBanner && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#065F46]">
            <CheckCircle2 size={14} /> {statusBanner}
          </span>
        )}
      </div>

      {/* Super Admin & RN Supervisor Exam Window Controls (Visible on School & Promotion views) */}
      {isSupervisor && (activeTab === "tiered" || activeTab === "school-admin") && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <Clock size={15} className="text-[#212E61] shrink-0" />
              <span className="text-[#212E61]">
                School Exam &amp; Study Pace Controls ({isSuperAdmin ? "Super Admin" : "RN Supervisor"})
              </span>
              <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
              <span className={examSettings.examOpen ? "text-[#065F46]" : "text-[#92400E]"}>
                {examSettings.examOpen ? "Exams Open" : "Closed for Study Prep"}
              </span>
            </div>
            <p className="text-xs text-[#667085]">
              Control the 3–4 month study pace, exam time limit, or pause exams during class prep.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <label className="inline-flex items-center gap-2 h-10 px-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs font-semibold text-[#212E61]">
              <span>Pace:</span>
              <select
                value={examSettings.pacingMode}
                disabled={savingExamSettings}
                onChange={(e) =>
                  handleUpdateExamSettings({
                    pacingMode: e.target.value as "FOUR_MONTH" | "ACCELERATED" | "FLEXIBLE",
                  })
                }
                className="bg-transparent font-bold text-[#212E61] focus:outline-none cursor-pointer"
              >
                <option value="FOUR_MONTH">Standard (5d/subject)</option>
                <option value="ACCELERATED">Express Study Pace (2d/subject)</option>
                <option value="FLEXIBLE">Self-Paced (No Wait)</option>
              </select>
            </label>

            <label className="inline-flex items-center gap-2 h-10 px-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs font-semibold text-[#212E61]">
              <span>Timer:</span>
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
                "h-10 px-4 rounded-xl text-xs font-bold gap-1.5 whitespace-nowrap",
                examSettings.examOpen
                  ? "bg-[#92400E] hover:bg-[#78350F] text-white"
                  : "bg-[#065F46] hover:bg-[#064E3B] text-white"
              )}
            >
              {examSettings.examOpen ? <Lock size={14} /> : <Unlock size={14} />}
              {examSettings.examOpen ? "Close Exam" : "Open Exam"}
            </Button>

            <Link
              to={isSuperAdmin ? "/admin/superadmin/cms" : "/admin/rm/cms"}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] text-xs font-bold text-[#212E61] whitespace-nowrap transition-colors"
            >
              <BookOpen size={14} />
              Edit Lessons
            </Link>
          </div>
        </div>
      )}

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
        <SchoolAdminShiftsTab
          user={user}
          onInspectStudent={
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
