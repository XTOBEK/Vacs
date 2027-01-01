/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from "react";
import { Routes, Route, Navigate, useNavigate } from "react-router-dom";
import DashboardLayout from "../../components/layout/DashboardLayout";
import AcademyModule from "../../components/care/AcademyModule";
import { TeamCliqRouteView } from "../../components/care/PersistentTeamCliqShell";
import { CertificateGeneratorModule } from "../../components/admin/CertificateGeneratorModule";
import IdCardManagementPanel from "../../components/id/IdCardManagementPanel";
import StaffReprimandPanel from "../../components/care/StaffReprimandPanel";
import HmOverviewView from "../../components/care/academy/hm/HmOverviewView";
import HmTuitionView from "../../components/care/academy/hm/HmTuitionView";
import HmLessonVideosView from "../../components/care/academy/HmLessonVideosView";
import ReferralsDashboardPanel from "../shared/ReferralsDashboardView";
import AdminProfileSettingsView from "../../components/dashboard/AdminProfileSettingsView";
import {
  HmAdmissionsView,
  HmAnnouncementsView,
  HmAssignmentsView,
  HmAttendanceView,
  HmAuditHistoryView,
  HmCohortsView,
  HmCoursesView,
  HmInstructorsView,
  HmMessagesView,
  HmPathwaysView,
  HmReportsView,
  HmSettingsView,
  HmStudentDirectoryView,
  HmTimetableView,
} from "../../components/care/academy/hm/HmPortalViews";
import {
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CheckSquare,
  ClipboardCheck,
  Compass,
  CreditCard,
  FileText,
  Gift,
  GraduationCap,
  History,
  Layers,
  LayoutDashboard,
  Mail,
  Megaphone,
  Route as RouteIcon,
  Settings,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
  Video,
  Wallet,
} from "lucide-react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../../lib/firebase";
import { logAudit } from "../../lib/audit";
import {
  fetchHmOverview,
  type HmOverviewPayload,
} from "../../lib/academyClientStore";

export default function HeadMasterDashboard({ user, onLogout }: { user: any; onLogout: () => void }) {
  const navigate = useNavigate();
  const [overview, setOverview] = useState<HmOverviewPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedLearnerId, setSelectedLearnerId] = useState<string | null>(null);
  const [authReadyUid, setAuthReadyUid] = useState<string | null>(auth.currentUser?.uid || null);
  const [authChecked, setAuthChecked] = useState<boolean>(Boolean(auth.currentUser));

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setAuthReadyUid(fbUser?.uid || null);
      setAuthChecked(true);
    });
    return () => unsub();
  }, []);

  const loadOverview = useCallback(async () => {
    if (!authChecked) return;
    setLoading(true);
    setLoadError(null);
    try {
      const roleHint = String(user?.role || "HM").toUpperCase();
      const res = await fetchHmOverview(roleHint);
      if (res.ok && res.data) {
        setOverview(res.data);
      } else {
        setLoadError(
          (res.data as any)?.message ||
            "Could not load students and staff right now. Click Refresh to try again."
        );
      }
    } catch {
      setLoadError("Could not reach the database right now. Click Refresh to try again.");
    } finally {
      setLoading(false);
    }
  }, [authChecked, user?.uid, user?.role, authReadyUid]);

  useEffect(() => {
    if (authChecked) {
      loadOverview();
    }
  }, [authChecked, loadOverview]);

  useEffect(() => {
    if (user) {
      logAudit(
        user.email || "hm_user",
        "SESSION_INITIALIZED",
        "Head of Academy (HM) workspace session initialized.",
        "global"
      );
    }
  }, [user]);

  const basePath = "/admin/hm";

  const menuItems = [
    { path: `${basePath}`, label: "HM Overview", mobileLabel: "Overview", icon: LayoutDashboard, keywords: "home overview dashboard metrics academy kpis" },
    { path: `${basePath}/students`, label: "Student Management", mobileLabel: "Students", icon: GraduationCap, section: "Learners & Admissions", keywords: "students staff roster lifecycle pace individual learning plan onboarding" },
    { path: `${basePath}/admissions`, label: "Admissions & Enrolment", mobileLabel: "Admissions", icon: UserPlus, section: "Learners & Admissions", keywords: "admissions enrolment register approve decline applications" },
    { path: `${basePath}/cohorts`, label: "Cohorts & Classes", mobileLabel: "Cohorts", icon: Layers, section: "Academics & Curriculum", keywords: "cohorts intake batches groups classes" },
    { path: `${basePath}/courses`, label: "Courses & Curriculum", mobileLabel: "Courses", icon: BookOpen, section: "Academics & Curriculum", keywords: "courses curriculum modules lessons pca hca sca" },
    { path: `${basePath}/videos`, label: "Lesson Videos", mobileLabel: "Videos", icon: Video, section: "Academics & Curriculum", keywords: "videos mp4 captions srt upload approve analytics missing" },
    { path: `${basePath}/pathways`, label: "Training Pathways", mobileLabel: "Pathways", icon: RouteIcon, section: "Academics & Curriculum", keywords: "training pathways rules eligibility prerequisites hours" },
    { path: `${basePath}/instructors`, label: "Instructor Management", mobileLabel: "Instructors", icon: Users, section: "Academics & Curriculum", keywords: "instructors trainers supervisors staff" },
    { path: `${basePath}/timetable`, label: "Class Timetable", mobileLabel: "Timetable", icon: Calendar, section: "Schedule & Grading", keywords: "class timetable schedule sessions live recorded" },
    { path: `${basePath}/attendance`, label: "Attendance", mobileLabel: "Attendance", icon: CheckSquare, section: "Schedule & Grading", keywords: "attendance register present absent late excused" },
    { path: `${basePath}/assignments`, label: "Assignments", mobileLabel: "Assignments", icon: FileText, section: "Schedule & Grading", keywords: "assignments coursework submissions grading feedback" },
    { path: `${basePath}/assessments`, label: "Assessments & Examinations", mobileLabel: "Exams", icon: ClipboardCheck, section: "Schedule & Grading", keywords: "assessments examinations pass marks schedules retakes" },
    { path: `${basePath}/results`, label: "Results & Grading", mobileLabel: "Results", icon: UserCheck, section: "Schedule & Grading", keywords: "results grading exam scores transcript" },
    { path: `${basePath}/certificates`, label: "Certificate Management", mobileLabel: "Certificates", icon: Award, section: "Credentials & Reports", keywords: "certificates eligibility release revoke hca pca sca" },
    { path: `${basePath}/id-cards`, label: "Student ID Cards", mobileLabel: "ID Cards", icon: CreditCard, section: "Credentials & Reports", keywords: "student id cards cr80 qr barcode verify badge" },
    { path: `${basePath}/reprimands`, label: "Student Warnings", mobileLabel: "Warnings", icon: ShieldAlert, section: "Credentials & Reports", keywords: "warnings strikes reprimands discipline academy students" },
    { path: `${basePath}/tuition`, label: "Tuition & Payments", mobileLabel: "Tuition", icon: Wallet, section: "Credentials & Reports", keywords: "tuition fees payments bank transfer proofs reminders unpaid students" },
    { path: `${basePath}/reports`, label: "Academy Reports", mobileLabel: "Reports", icon: BarChart3, section: "Credentials & Reports", keywords: "academy reports csv export completion attendance" },
    { path: `${basePath}/announcements`, label: "Announcements", mobileLabel: "Notices", icon: Megaphone, section: "Communication & Admin", keywords: "announcements notices alerts broadcasts" },
    { path: `${basePath}/messages`, label: "Messages", mobileLabel: "Messages", icon: Mail, section: "Communication & Admin", keywords: "messages inbox communication students instructors" },
    { path: `${basePath}/cliq`, label: "Team Cliq", mobileLabel: "Cliq", icon: Mail, section: "Communication & Admin", keywords: "cliq chat collaboration team messages" },
    { path: `${basePath}/referrals`, label: "Refer & Earn", mobileLabel: "Refer", icon: Gift, section: "Communication & Admin", keywords: "referrals refer earn campaigns flyers share handle" },
    { path: `${basePath}/guide`, label: "HM Guide & Check", mobileLabel: "Guide", icon: Compass, section: "Communication & Admin", keywords: "hm guide playbook checklist daily routine academy" },
    { path: `${basePath}/profile`, label: "My Profile & Resume", mobileLabel: "Profile", icon: UserCheck, section: "Communication & Admin", keywords: "profile resume cv photo bank nin guarantors 2fa security password settings" },
    { path: `${basePath}/settings`, label: "Academy Settings", mobileLabel: "Settings", icon: Settings, section: "Communication & Admin", keywords: "academy settings rules at-risk thresholds" },
    { path: `${basePath}/audit`, label: "Audit History", mobileLabel: "Audit", icon: History, section: "Communication & Admin", keywords: "audit history logs activity accountability" },
  ];

  const handleOpenLearnerPlan = (userId: string) => {
    setSelectedLearnerId(userId);
    navigate(`${basePath}/students`);
  };

  return (
    <DashboardLayout user={user} onLogout={onLogout} menuItems={menuItems}>
      {authChecked && !authReadyUid && (
        <div className="mb-5 rounded-xl bg-[#FEF3C7] text-[#92400E] px-4 py-3 text-xs font-semibold flex flex-wrap items-center justify-center gap-3 border border-[#FDE68A]">
          <ShieldAlert size={16} className="shrink-0" />
          <span>Sign in with Head of Academy credentials to save live Academy updates.</span>
        </div>
      )}

      {loadError && (
        <div className="mb-5 rounded-xl bg-[#FEF2F2] text-[#991B1B] px-4 py-3 text-xs font-semibold flex flex-wrap items-center justify-between gap-3 border border-[#FECACA]">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={loadOverview}
            className="px-3 py-1.5 rounded-lg bg-white border border-[#FECACA] text-[#991B1B] font-bold hover:bg-[#FEE2E2] cursor-pointer"
          >
            Refresh
          </button>
        </div>
      )}

      <Routes>
        <Route
          index
          element={
            <HmOverviewView
              user={user}
              overview={overview}
              loading={loading}
              loadError={loadError}
              onRefresh={loadOverview}
              onNavigate={(sub) => navigate(`${basePath}${sub}`)}
              onOpenLearnerPlan={handleOpenLearnerPlan}
            />
          }
        />
        <Route
          path="students"
          element={
            <HmStudentDirectoryView
              user={user}
              overview={overview}
              loading={loading}
              loadError={loadError}
              onRefresh={loadOverview}
              initialSelectedLearnerId={selectedLearnerId}
            />
          }
        />
        <Route path="admissions" element={<HmAdmissionsView onRefresh={loadOverview} />} />
        <Route path="cohorts" element={<HmCohortsView onRefresh={loadOverview} />} />
        <Route path="courses" element={<HmCoursesView onRefresh={loadOverview} />} />
        <Route path="pathways" element={<HmPathwaysView onRefresh={loadOverview} />} />
        <Route path="instructors" element={<HmInstructorsView onRefresh={loadOverview} />} />
        <Route path="timetable" element={<HmTimetableView onRefresh={loadOverview} />} />
        <Route path="attendance" element={<HmAttendanceView overview={overview} onRefresh={loadOverview} />} />
        <Route path="assignments" element={<HmAssignmentsView onRefresh={loadOverview} />} />
        <Route path="assessments" element={<AcademyModule user={user} initialTab="school-admin" />} />
        <Route path="results" element={<AcademyModule user={user} initialTab="tiered" />} />
        <Route
          path="certificates"
          element={
            <CertificateGeneratorModule
              viewerRole="HM"
              currentUserName={user?.fullName || user?.email || "Head of Academy"}
            />
          }
        />
        <Route
          path="id-cards"
          element={
            <IdCardManagementPanel
              user={user}
              allowedScope="STUDENT"
              roleLabel="Head of Academy (HM)"
            />
          }
        />
        <Route
          path="reprimands"
          element={<StaffReprimandPanel user={user} mode="STUDENT" />}
        />
        <Route path="tuition" element={<HmTuitionView />} />
        <Route path="videos" element={<HmLessonVideosView user={user} />} />
        <Route path="reports" element={<HmReportsView overview={overview} />} />
        <Route path="announcements" element={<HmAnnouncementsView onRefresh={loadOverview} />} />
        <Route path="messages" element={<HmMessagesView overview={overview} />} />
        <Route path="referrals" element={<ReferralsDashboardPanel user={user} />} />
        <Route
          path="profile"
          element={
            <AdminProfileSettingsView
              user={user}
              roleMode="HM"
              roleTitle="Academy Head Master (HM)"
              portalPath="/login/head-master"
              scopeLabel="VACS E-Academy"
            />
          }
        />
        <Route path="settings" element={<HmSettingsView onRefresh={loadOverview} />} />
        <Route path="audit" element={<HmAuditHistoryView />} />

        {/* Legacy routes preserved */}
        <Route path="tracker" element={<AcademyModule user={user} initialTab="school-admin" />} />
        <Route path="grades" element={<AcademyModule user={user} initialTab="tiered" />} />
        <Route path="guide" element={<AcademyModule user={user} initialTab="coordinator" />} />
        <Route path="help" element={<AcademyModule user={user} initialTab="pocket-guide" />} />
        <Route path="cliq" element={<TeamCliqRouteView />} />
        <Route path="*" element={<Navigate to="/admin/hm" replace />} />
      </Routes>
    </DashboardLayout>
  );
}
