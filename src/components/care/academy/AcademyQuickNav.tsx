import React from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, Compass, GraduationCap } from "lucide-react";
import type { AcademyTierId } from "../../../lib/academyTieredCurriculum";
import { cn } from "../../../lib/utils";

export type StudentSchoolSection =
  | "home"
  | "learning-plan"
  | "classroom"
  | "materials"
  | "timetable"
  | "attendance"
  | "assignments"
  | "assessments"
  | "results"
  | "pathway"
  | "skills-lab"
  | "simulations"
  | "shifts"
  | "tuition"
  | "certificates"
  | "announcements"
  | "messages"
  | "referrals"
  | "profile"
  | "support";

interface AcademyQuickNavProps {
  mode: "student" | "public" | "classroom";
  currentSection?: StudentSchoolSection;
  currentTierId?: AcademyTierId | null;
  basePath?: string;
  onSelectTier?: (tierId: AcademyTierId) => void;
  onPublicJumpSection?: (target: string) => void;
  className?: string;
}

const STUDENT_SECTIONS: { id: StudentSchoolSection; label: string; subPath: string }[] = [
  { id: "home", label: "My Dashboard", subPath: "" },
  { id: "classroom", label: "My Courses", subPath: "/courses" },
  { id: "materials", label: "Learning Materials", subPath: "/materials" },
  { id: "timetable", label: "Class Timetable", subPath: "/timetable" },
  { id: "attendance", label: "Attendance", subPath: "/attendance" },
  { id: "assignments", label: "Assignments", subPath: "/assignments" },
  { id: "assessments", label: "Assessments & Exams", subPath: "/assessments" },
  { id: "results", label: "My Results", subPath: "/results" },
  { id: "pathway", label: "Training Pathway", subPath: "/pathway" },
  { id: "certificates", label: "My Certificates", subPath: "/certificates" },
  { id: "announcements", label: "Announcements", subPath: "/announcements" },
  { id: "messages", label: "Messages", subPath: "/messages" },
  { id: "skills-lab", label: "Hands-On Skills Lab", subPath: "/skills-lab" },
  { id: "simulations", label: "Nurse Calls & Practice Exams", subPath: "/simulations" },
  { id: "shifts", label: "Practical Shift Dates", subPath: "/shifts" },
  { id: "tuition", label: "School Fees & Payment", subPath: "/tuition" },
  { id: "learning-plan", label: "My Learning Plan", subPath: "/learning-plan" },
  { id: "referrals", label: "Refer & Earn", subPath: "/referrals" },
  { id: "profile", label: "My Profile & Security", subPath: "/profile" },
  { id: "support", label: "Help & Support", subPath: "/support" },
];

const LEVEL_OPTIONS: { id: AcademyTierId; label: string; publicLabel: string }[] = [
  {
    id: "TIER_1",
    label: "Level 1 · PCA (Personal Care)",
    publicLabel: "Level 1 · Personal Care (PCA) · ₦35,000",
  },
  {
    id: "TIER_2",
    label: "Level 2 · HCA (Home Care)",
    publicLabel: "Level 2 · Home Care (HCA) · ₦45,000",
  },
  {
    id: "TIER_3",
    label: "Level 3 · SCA I (Senior Care I)",
    publicLabel: "Level 3 · Senior Care I (SCA I) · ₦70,000",
  },
  {
    id: "TIER_4",
    label: "Level 4 · SCA II (Senior Care II)",
    publicLabel: "Level 4 · Senior Care II (SCA II) · ₦90,000",
  },
];

export default function AcademyQuickNav({
  mode,
  currentSection = "home",
  currentTierId,
  basePath = "/portal/student",
  onSelectTier,
  onPublicJumpSection,
  className,
}: AcademyQuickNavProps) {
  const navigate = useNavigate();

  const handleSectionChange = (value: string) => {
    if (mode === "public") {
      if (value === "/verify-certificate") {
        navigate("/verify-certificate");
        return;
      }
      if (onPublicJumpSection) {
        onPublicJumpSection(value);
      } else {
        const el = document.getElementById(value.replace(/^#/, ""));
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      return;
    }

    const match = STUDENT_SECTIONS.find((s) => s.id === value);
    if (match) {
      navigate(`${basePath}${match.subPath}`);
    }
  };

  const handleTierChange = (tierId: string) => {
    if (!tierId) return;
    const typed = tierId as AcademyTierId;
    if (onSelectTier) {
      onSelectTier(typed);
      return;
    }
    navigate(`${basePath}/classroom?tier=${typed}`);
  };

  return (
    <div
      className={cn(
        "bg-white border border-[#E6EAF0] rounded-2xl p-3 sm:px-4 flex flex-wrap items-center justify-between gap-2.5 shadow-xs",
        className
      )}
    >
      <div className="flex items-center gap-2 text-xs font-bold text-[#212E61] shrink-0">
        <Compass size={15} className="text-[#86602B]" />
        <span>Quick School Menu</span>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 flex-1 sm:flex-initial justify-end">
        {mode !== "classroom" && (
          <label className="relative inline-flex items-center min-w-[190px] flex-1 sm:flex-initial">
            <span className="sr-only">Go to school section</span>
            <select
              aria-label="Go to school section"
              value={mode === "public" ? "#school-syllabus" : currentSection}
              onChange={(e) => handleSectionChange(e.target.value)}
              className="w-full appearance-none h-10 pl-3.5 pr-9 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] text-xs font-bold text-[#212E61] focus:outline-none focus:border-[#212E61] cursor-pointer"
            >
              {mode === "public" ? (
                <>
                  <option value="#top">School Overview</option>
                  <option value="#school-syllabus">16-Week Course Guide</option>
                  <option value="#how-it-works">How School Works</option>
                  <option value="#admissions-desk">Fees &amp; Sign Up / Login</option>
                  <option value="/verify-certificate">Verify a Certificate</option>
                </>
              ) : (
                STUDENT_SECTIONS.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.label}
                  </option>
                ))
              )}
            </select>
            <ChevronDown
              size={14}
              className="pointer-events-none absolute right-3 text-[#667085]"
              aria-hidden="true"
            />
          </label>
        )}

        <label className="relative inline-flex items-center min-w-[205px] flex-1 sm:flex-initial">
          <GraduationCap
            size={14}
            className="pointer-events-none absolute left-3 text-[#86602B]"
            aria-hidden="true"
          />
          <span className="sr-only">Jump to level class</span>
          <select
            aria-label="Jump to level class"
            value={currentTierId || ""}
            onChange={(e) => handleTierChange(e.target.value)}
            className="w-full appearance-none h-10 pl-8 pr-9 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] hover:border-[#212E61] text-xs font-bold text-[#212E61] focus:outline-none focus:border-[#212E61] cursor-pointer"
          >
            {!currentTierId && (
              <option value="" disabled>
                Choose Level 1–4 Class...
              </option>
            )}
            {LEVEL_OPTIONS.map((lvl) => (
              <option key={lvl.id} value={lvl.id}>
                {mode === "public" ? lvl.publicLabel : lvl.label}
              </option>
            ))}
          </select>
          <ChevronDown
            size={14}
            className="pointer-events-none absolute right-3 text-[#212E61]"
            aria-hidden="true"
          />
        </label>
      </div>
    </div>
  );
}
