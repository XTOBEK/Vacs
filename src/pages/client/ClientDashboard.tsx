import React, { useEffect, useMemo, useState, type FormEvent } from "react";
import { Routes, Route, Link, useLocation, useNavigate } from "react-router-dom";
import DashboardLayout from "../../components/layout/DashboardLayout";
import {
  Activity,
  ArrowDownLeft,
  ArrowRight,
  Bell,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  Download,
  FileText,
  FolderOpen,
  Gift,
  Headphones,
  Heart,
  History,
  Home,
  Lock,
  MessageCircle,
  MessageSquare,
  Plus,
  Receipt,
  Settings as SettingsIcon,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import ManualBankPaymentCard from "../../components/common/ManualBankPaymentCard";
import ReferralsDashboardPanel, { ReferAndEarnWidget } from "../shared/ReferralsDashboardView";
import AppDownloadCenter from "../../components/dashboard/AppDownloadCenter";
import SecuritySettings from "../../components/dashboard/SecuritySettings";
import SecurityDeskModule from "../../components/care/SecurityDeskModule";
import FamilyCareTimelineView from "../../components/client/FamilyCareTimelineView";
import {
  BeneficiariesModule,
  CarePlanModule,
  CareTeamModule,
  DocumentsModule,
  FamilyAccessModule,
  MessagesAndSupportModule,
  ServiceReportsModule,
} from "../../components/client/ClientPortalModules";
import { useClientPortalData } from "../../components/client/useClientPortalData";
import { Button } from "../../components/ui/Button";
import { cn } from "../../lib/utils";
import { auth, db, handleFirestoreError, OperationType } from "../../lib/firebase";
import { addDoc, collection, doc, onSnapshot, setDoc, updateDoc } from "firebase/firestore";
import { getAuthenticatedHeaders } from "../../lib/rbac";
import { formatWatDateTime, formatWatScheduleRange, formatWatTime } from "../../lib/nigeriaTime";
import { getVerifiedShiftHours, isShiftAttendanceVerified } from "../../lib/operationalMetrics";
import { DEFAULT_RATE_CARD, SERVICE_TIERS, formatNaira } from "../../lib/vacsTypes";
import type { BeneficiaryRecord, FamilyTimelineEvent } from "../../lib/portalTypes";

/* ==========================================================================
   1. DASHBOARD HOMEPAGE (MATCHES DESKTOP & MOBILE REFERENCE DESIGNS)
   ========================================================================== */
function ClientOverviewHome({
  user,
  portal,
  basePath,
}: {
  user: any;
  portal: ReturnType<typeof useClientPortalData>;
  basePath: string;
}) {
  const {
    isCareRecipient,
    beneficiaries,
    activeBeneficiary,
    selectBeneficiary,
    activePermissions,
    metrics,
    timelineEvents,
    caregiverProfile,
    refreshFromServer,
  } = portal;

  const [showHospitalModal, setShowHospitalModal] = useState(false);
  const [hospitalName, setHospitalName] = useState("");
  const [admissionDate, setAdmissionDate] = useState(new Date().toISOString().slice(0, 10));
  const [hospitalNotes, setHospitalNotes] = useState("");
  const [submittingHospital, setSubmittingHospital] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  const firstName = String(user?.fullName || user?.full_name || "Family Member").trim().split(/\s+/)[0];
  const isPausedOrHospitalized =
    activeBeneficiary?.status === "HOSPITALIZED" || activeBeneficiary?.status === "PAUSED";
  const nextShift = metrics.nextScheduledVisit;
  const latestReport = metrics.latestApprovedReport;

  const handleReportHospitalStay = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeBeneficiary) return;
    setSubmittingHospital(true);
    try {
      const headers = await getAuthenticatedHeaders();
      const res = await fetch("/api/hospitalisation-cases", {
        method: "POST",
        headers,
        body: JSON.stringify({
          clientId: activeBeneficiary.id,
          beneficiaryId: activeBeneficiary.id,
          clientName: activeBeneficiary.fullName,
          familyManagerUid: activeBeneficiary.familyManagerUid || portal.uid,
          caregiverId: activeBeneficiary.assignedCaregiverId || "",
          caregiverName: activeBeneficiary.assignedCaregiverName || caregiverProfile?.fullName || "",
          hospitalName: hospitalName.trim() || "Hospital Admission Reported",
          admissionDate,
          reportedDate: new Date().toISOString().slice(0, 10),
          supportingNotes: hospitalNotes.trim(),
          branchId: activeBeneficiary.branchId || "owerri",
          state: activeBeneficiary.state || "Imo State",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not submit hospitalisation report.");
      if (data.caseRecord?.id) {
        await setDoc(doc(db, "hospitalisation_cases", data.caseRecord.id), data.caseRecord, { merge: true }).catch(() => {});
      }
      setShowHospitalModal(false);
      setHospitalName("");
      setHospitalNotes("");
      setStatusFeedback(
        "Hospital stay reported. Our Coordinator and Finance team will verify the case and review any applicable service pause or retention terms."
      );
      refreshFromServer();
      setTimeout(() => setStatusFeedback(null), 6000);
    } catch (err: any) {
      setStatusFeedback(err?.message || "Could not submit hospitalisation report.");
    } finally {
      setSubmittingHospital(false);
    }
  };

  return (
    <div className="space-y-6 font-sans text-[#263044]">
      {/* Personalized Welcome */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
            Welcome back, {firstName}
          </h2>
          <p className="text-sm text-[#667085] mt-0.5">
            {isCareRecipient
              ? "Here is the latest overview of your personal home care schedule and updates."
              : "Here is the latest overview of your family's care arrangements."}
          </p>
        </div>

        {!isCareRecipient && beneficiaries.length > 1 && (
          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="beneficiary-select" className="text-xs font-semibold text-[#667085]">
              Care Recipient:
            </label>
            <select
              id="beneficiary-select"
              value={activeBeneficiary?.id || ""}
              onChange={(e) => selectBeneficiary(e.target.value)}
              className="h-10 px-3.5 rounded-xl border border-[#E6EAF0] bg-white text-xs font-bold text-[#212E61] outline-none focus:border-[#212E61]"
            >
              {beneficiaries.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.fullName} ({b.relationship || "Care Recipient"})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {statusFeedback && (
        <div className="px-4 py-3 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-xs sm:text-sm font-semibold flex items-center justify-between gap-2">
          <span>{statusFeedback}</span>
          <CheckCircle2 size={18} className="shrink-0" />
        </div>
      )}

      {/* Hero Care Recipient Banner Card (Matches Reference Image 1 & Mobile Image 2) */}
      <div className="bg-white rounded-2xl border border-[#E6EAF0] p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#EEF6F6] border-2 border-[#A3C7CF] flex items-center justify-center text-xl font-bold text-[#212E61] shrink-0 overflow-hidden">
            {activeBeneficiary?.profileImage ? (
              <img
                src={activeBeneficiary.profileImage}
                alt={activeBeneficiary.fullName}
                className="w-full h-full object-cover"
              />
            ) : (
              (activeBeneficiary?.fullName || "C")[0]
            )}
          </div>
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs font-semibold text-[#667085]">Care Recipient</p>
            <h3 className="text-xl sm:text-2xl font-bold text-[#212E61] truncate">
              {activeBeneficiary?.fullName || "Care Recipient"}
            </h3>
            <p className="text-xs text-[#667085]">
              Relationship:{" "}
              <strong className="text-[#263044]">
                {activeBeneficiary?.relationship || (isCareRecipient ? "Self" : "Parent")}
              </strong>
            </p>
            <p className="text-xs text-[#667085]">
              Care Plan:{" "}
              <strong className="text-[#263044]">
                {activeBeneficiary?.serviceTierLabel || activeBeneficiary?.serviceTier || "Home Care Support"}
              </strong>
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:items-end gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-bold",
                isPausedOrHospitalized
                  ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                  : "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
              )}
            >
              <CheckCircle2 size={14} />
              <span>{isPausedOrHospitalized ? "Temporarily Paused" : "Active Care"}</span>
            </span>
            {!isCareRecipient && (
              <button
                type="button"
                onClick={() => setShowHospitalModal(true)}
                className="px-3 py-1.5 rounded-full border border-[#E6EAF0] bg-[#F7F8FA] hover:bg-[#EEF6F6] text-xs font-semibold text-[#212E61] cursor-pointer transition-colors"
              >
                Report Hospital Stay
              </button>
            )}
          </div>
          <p className="text-xs font-medium text-[#667085] tabular-nums">
            Account Ref: {activeBeneficiary?.accountRef || activeBeneficiary?.id?.slice(0, 10) || "VACS"}
          </p>
        </div>
      </div>

      {/* 4 KPI Stat Cards (100% Real Firebase/API Data) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          to={`${basePath}/schedule`}
          className="bg-white rounded-2xl border border-[#E6EAF0] p-4 sm:p-5 hover:border-[#212E61]/40 transition-colors flex items-center justify-between gap-3 shadow-xs"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
              <Calendar size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-extrabold text-[#212E61] tabular-nums">
                {String(metrics.upcomingVisits).padStart(2, "0")}
              </p>
              <p className="text-xs font-medium text-[#667085] truncate">Upcoming Visits</p>
            </div>
          </div>
          <ArrowRight size={16} className="text-[#667085] shrink-0 hidden sm:block" />
        </Link>

        <Link
          to={`${basePath}/schedule`}
          className="bg-white rounded-2xl border border-[#E6EAF0] p-4 sm:p-5 hover:border-[#212E61]/40 transition-colors flex items-center justify-between gap-3 shadow-xs"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#D1FAE5] text-[#065F46] flex items-center justify-center shrink-0">
              <CheckCircle2 size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-extrabold text-[#212E61] tabular-nums">
                {String(metrics.completedVisits).padStart(2, "0")}
              </p>
              <p className="text-xs font-medium text-[#667085] truncate">Completed Visits</p>
            </div>
          </div>
          <ArrowRight size={16} className="text-[#667085] shrink-0 hidden sm:block" />
        </Link>

        <Link
          to={`${basePath}/schedule`}
          className="bg-white rounded-2xl border border-[#E6EAF0] p-4 sm:p-5 hover:border-[#212E61]/40 transition-colors flex items-center justify-between gap-3 shadow-xs"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#FEF3C7] text-[#92400E] flex items-center justify-center shrink-0">
              <Clock size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-extrabold text-[#212E61] tabular-nums">
                {metrics.verifiedServiceHours} hrs
              </p>
              <p className="text-xs font-medium text-[#667085] truncate">Verified Service Hours</p>
            </div>
          </div>
          <ArrowRight size={16} className="text-[#667085] shrink-0 hidden sm:block" />
        </Link>

        {!isCareRecipient && activePermissions.viewBilling ? (
          <Link
            to={`${basePath}/billing`}
            className="bg-white rounded-2xl border border-[#E6EAF0] p-4 sm:p-5 hover:border-[#212E61]/40 transition-colors flex items-center justify-between gap-3 shadow-xs"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-[#EEF2FF] text-[#212E61] flex items-center justify-center shrink-0">
                <Receipt size={20} />
              </div>
              <div className="min-w-0">
                <p className="text-2xl font-extrabold text-[#212E61] tabular-nums truncate">
                  {formatNaira(metrics.outstandingBalanceNgn)}
                </p>
                <p className="text-xs font-medium text-[#667085] truncate">Outstanding Balance</p>
              </div>
            </div>
            <ArrowRight size={16} className="text-[#667085] shrink-0 hidden sm:block" />
          </Link>
        ) : (
          <Link
            to={`${basePath}/care-team`}
            className="bg-white rounded-2xl border border-[#E6EAF0] p-4 sm:p-5 hover:border-[#212E61]/40 transition-colors flex items-center justify-between gap-3 shadow-xs"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-[#EEF6F6] text-[#212E61] flex items-center justify-center shrink-0">
                <UserCheck size={20} />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-[#212E61] truncate">
                  {caregiverProfile?.fullName || activeBeneficiary?.assignedCaregiverName || "Care Team"}
                </p>
                <p className="text-xs font-medium text-[#667085] truncate">Assigned Caregiver</p>
              </div>
            </div>
            <ArrowRight size={16} className="text-[#667085] shrink-0 hidden sm:block" />
          </Link>
        )}
      </div>

      {/* Middle 2-Column Row: Next Scheduled Care Visit + Recent Care Update */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 bg-white rounded-2xl border border-[#E6EAF0] p-5 sm:p-6 shadow-xs flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Calendar size={20} className="text-[#212E61]" />
                <h3 className="text-base sm:text-lg font-bold text-[#212E61]">
                  Next Scheduled Care Visit
                </h3>
              </div>
              {nextShift && (
                <span className="px-3 py-1 rounded-full bg-[#EEF6F6] text-[#0F4C5C] border border-[#A3C7CF] text-xs font-semibold">
                  Scheduled
                </span>
              )}
            </div>

            {nextShift ? (
              <div className="space-y-2">
                <p className="text-base font-bold text-[#212E61] tabular-nums">
                  {nextShift.date || "Upcoming"} •{" "}
                  {formatWatScheduleRange(nextShift.startTime || "08:00", nextShift.endTime || "16:00")}
                </p>
                <p className="text-xs sm:text-sm text-[#475569]">
                  Caregiver:{" "}
                  <strong className="text-[#212E61]">
                    {nextShift.caregiverName || caregiverProfile?.fullName || activeBeneficiary?.assignedCaregiverName || "Assigned Caregiver"}
                  </strong>
                </p>
              </div>
            ) : (
              <p className="text-sm text-[#667085]">
                No upcoming visits are scheduled yet. Request a visit schedule from Care Schedule or Support.
              </p>
            )}
          </div>

          <div className="pt-3 border-t border-[#E6EAF0] flex justify-end">
            <Link
              to={`${basePath}/schedule`}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#212E61] hover:text-[#86602B]"
            >
              <span>View Full Schedule</span>
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white rounded-2xl border border-[#E6EAF0] p-5 sm:p-6 shadow-xs flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2 min-w-0">
              <div className="flex items-center gap-2.5">
                <FileText size={20} className="text-[#212E61]" />
                <h3 className="text-base sm:text-lg font-bold text-[#212E61]">
                  Recent Care Update
                </h3>
              </div>

              {latestReport ? (
                <div className="space-y-1">
                  <p className="text-sm sm:text-base font-bold text-[#212E61]">
                    Visit Report —{" "}
                    {latestReport.watTimestamp || (latestReport.timestamp ? formatWatDateTime(latestReport.timestamp) : "Approved")}
                  </p>
                  <p className="text-xs sm:text-sm text-[#475569] line-clamp-2">
                    {latestReport.clientVisibleSummary ||
                      latestReport.notes ||
                      (Array.isArray(latestReport.activities) && latestReport.activities.length > 0
                        ? `Completed: ${latestReport.activities.join(", ")}`
                        : "Daily care activities completed and approved by RN.")}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-[#667085]">
                  No RN-approved care updates released yet. Approved visit reports appear here automatically.
                </p>
              )}
            </div>

            <div className="w-10 h-10 rounded-full bg-[#D1FAE5] text-[#065F46] flex items-center justify-center shrink-0">
              <CheckCircle2 size={20} />
            </div>
          </div>

          <div className="pt-3 border-t border-[#E6EAF0] flex items-center justify-between gap-3">
            <Link
              to={`${basePath}/reports`}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#212E61] hover:text-[#86602B]"
            >
              <span>View Report</span>
              <ArrowRight size={14} />
            </Link>
            <Link
              to={`${basePath}/notifications`}
              className="text-xs font-semibold text-[#667085] hover:text-[#212E61]"
            >
              Notifications ({metrics.unreadNotificationsCount})
            </Link>
          </div>
        </div>
      </div>

      {/* Mobile Quick Links Grid (Matches Mobile Reference Image 2) */}
      <div className="md:hidden space-y-2.5">
        <p className="text-sm font-bold text-[#212E61]">Quick Links</p>
        <div className="grid grid-cols-3 gap-2.5">
          <Link
            to={`${basePath}/schedule`}
            className="bg-white border border-[#E6EAF0] rounded-2xl p-3.5 flex flex-col items-center justify-center text-center gap-2 shadow-xs"
          >
            <Calendar size={20} className="text-[#212E61]" />
            <span className="text-xs font-semibold text-[#212E61]">Care Schedule</span>
          </Link>
          <Link
            to={`${basePath}/reports`}
            className="bg-white border border-[#E6EAF0] rounded-2xl p-3.5 flex flex-col items-center justify-center text-center gap-2 shadow-xs"
          >
            <FileText size={20} className="text-[#212E61]" />
            <span className="text-xs font-semibold text-[#212E61]">Service Reports</span>
          </Link>
          <Link
            to={`${basePath}/messages`}
            className="bg-white border border-[#E6EAF0] rounded-2xl p-3.5 flex flex-col items-center justify-center text-center gap-2 shadow-xs"
          >
            <MessageSquare size={20} className="text-[#212E61]" />
            <span className="text-xs font-semibold text-[#212E61]">Messages</span>
          </Link>
        </div>
      </div>

      {/* Bottom 2-Column Row: Family Care Timeline Preview + Contact VACS Support Navy Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-6 bg-white rounded-2xl border border-[#E6EAF0] p-5 sm:p-6 shadow-xs flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base sm:text-lg font-bold text-[#212E61]">
              Family Care Timeline
            </h3>
            <Link
              to={`${basePath}/timeline`}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#212E61] hover:text-[#86602B]"
            >
              <span>View All</span>
              <ArrowRight size={14} />
            </Link>
          </div>

          {timelineEvents.length === 0 ? (
            <p className="text-sm text-[#667085] py-4">
              Care timeline milestones will appear here once visits and care plans begin.
            </p>
          ) : (
            <div className="space-y-3">
              {timelineEvents.slice(0, 4).map((ev: FamilyTimelineEvent) => {
                const dotColor =
                  ev.tone === "emerald"
                    ? "bg-[#16A34A]"
                    : ev.tone === "teal"
                    ? "bg-[#0D9488]"
                    : ev.tone === "amber"
                    ? "bg-[#D97706]"
                    : ev.tone === "rose"
                    ? "bg-[#DC2626]"
                    : "bg-[#2563EB]";
                return (
                  <Link
                    key={ev.id}
                    to={`${basePath}/timeline`}
                    className="flex items-center gap-3 p-2 -mx-2 rounded-xl hover:bg-[#F7F8FA] transition-colors"
                  >
                    <span className={cn("w-2.5 h-2.5 rounded-full shrink-0", dotColor)} />
                    <span className="text-xs font-bold text-[#212E61] w-24 shrink-0 tabular-nums">
                      {ev.displayDate}
                    </span>
                    <span className="text-xs sm:text-sm text-[#475569] truncate">
                      {ev.title}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-gradient-to-br from-[#212E61] to-[#172148] text-white rounded-2xl p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5 shadow-xs">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-white/10 border border-[#CEA663]/40 text-[#CEA663] flex items-center justify-center shrink-0">
                <Headphones size={22} />
              </div>
              <div>
                <h3 className="text-lg sm:text-xl font-bold text-white">Contact VACS Support</h3>
                <p className="text-xs sm:text-sm text-[#A3C7CF]">
                  Our care coordination team is here to help you.
                </p>
              </div>
            </div>
            <div>
              <Link
                to={`${basePath}/support`}
                className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-[#CEA663] hover:bg-[#C1964F] text-[#212E61] text-xs font-bold transition-colors"
              >
                <span>Get in Touch</span>
                <ArrowRight size={14} />
              </Link>
            </div>
          </div>
          <div className="hidden sm:flex flex-col items-end text-right text-xs text-white/80 space-y-1 shrink-0">
            <span className="font-semibold text-[#CEA663]">VACS Care Desk</span>
            <span>24/7 Family Support</span>
            <span>RN Oversight Ready</span>
          </div>
        </div>
      </div>

      {/* Refer & Earn */}
      {!isCareRecipient && (
        <ReferAndEarnWidget user={user} referralsPath={`${basePath}/referrals`} />
      )}

      {/* Report Hospital Stay Modal */}
      {showHospitalModal && (
        <div className="fixed inset-0 z-[120] bg-[#212E61]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleReportHospitalStay}
            className="bg-white rounded-2xl border border-[#E6EAF0] shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#212E61]">Report Hospital Admission</h3>
              <button
                type="button"
                onClick={() => setShowHospitalModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-[#F7F8FA] flex items-center justify-center cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-[#667085] leading-relaxed">
              Notify VACS if {activeBeneficiary?.fullName} has been admitted to a hospital. Our coordinator will verify the admission and review applicable service pause terms from your signed agreement.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Hospital Name *</label>
                <input
                  required
                  type="text"
                  value={hospitalName}
                  onChange={(e) => setHospitalName(e.target.value)}
                  placeholder="e.g. Federal Medical Centre, Owerri"
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Admission Date *</label>
                <input
                  required
                  type="date"
                  value={admissionDate}
                  onChange={(e) => setAdmissionDate(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Supporting Details</label>
                <textarea
                  rows={2}
                  value={hospitalNotes}
                  onChange={(e) => setHospitalNotes(e.target.value)}
                  placeholder="Ward, attending doctor contact, or pause request notes..."
                  className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowHospitalModal(false)} className="h-10 px-4 rounded-xl text-xs">
                Cancel
              </Button>
              <Button type="submit" disabled={submittingHospital} className="h-10 px-5 rounded-xl bg-[#212E61] text-white text-xs font-bold">
                {submittingHospital ? "Submitting..." : "Submit Report"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   2. CARE SCHEDULE VIEW (UPCOMING, VERIFIED COMPLETED, MISSED, CANCELLED, RESCHEDULED)
   ========================================================================== */
function ClientScheduleView({
  portal,
}: {
  portal: ReturnType<typeof useClientPortalData>;
}) {
  const { activeBeneficiary, shifts, metrics, refreshFromServer, uid } = portal;
  const [tab, setTab] = useState<"ALL" | "UPCOMING" | "COMPLETED" | "MISSED" | "CANCELLED" | "RESCHEDULED">("ALL");
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [reqDate, setReqDate] = useState("");
  const [reqTime, setReqTime] = useState("Morning (8:00 AM - 4:00 PM WAT)");
  const [reqNote, setReqNote] = useState("");
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return shifts.filter((s) => {
      const verified = isShiftAttendanceVerified(s);
      const st = String(s.status || "SCHEDULED").toUpperCase();
      if (tab === "COMPLETED") return verified;
      if (tab === "MISSED") return !verified && (st === "MISSED" || st === "NO_SHOW");
      if (tab === "CANCELLED") return st === "CANCELLED";
      if (tab === "RESCHEDULED") return st === "RESCHEDULED" || Boolean(s.rescheduledFrom);
      if (tab === "UPCOMING") return !verified && st !== "CANCELLED" && st !== "MISSED" && st !== "NO_SHOW" && st !== "RESCHEDULED";
      return true;
    });
  }, [shifts, tab]);

  const handleRequestScheduleChange = async (e: FormEvent) => {
    e.preventDefault();
    if (!reqNote.trim()) return;
    setSending(true);
    try {
      const headers = await getAuthenticatedHeaders();
      const res = await fetch("/api/support-tickets", {
        method: "POST",
        headers,
        body: JSON.stringify({
          familyManagerUid: activeBeneficiary?.familyManagerUid || uid,
          beneficiaryId: activeBeneficiary?.id || uid,
          beneficiaryName: activeBeneficiary?.fullName || "Care Recipient",
          category: "SCHEDULE_REQUEST",
          subject: `Schedule Request (${reqDate || "Flexible date"})`,
          description: `Preferred time: ${reqTime}. Details: ${reqNote.trim()}`,
          requestedDate: reqDate,
          requestedTimeSlot: reqTime,
          priority: "MEDIUM",
          branchId: activeBeneficiary?.branchId || "owerri",
          state: activeBeneficiary?.state || "Imo State",
        }),
      });
      if (res.ok) {
        setShowRequestModal(false);
        setReqNote("");
        setFeedback("Schedule request sent to your VACS Coordinator.");
        refreshFromServer();
        setTimeout(() => setFeedback(null), 4000);
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6 font-sans text-[#263044]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
            Care Schedule
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Verified attendance and visit schedule for{" "}
            <span className="font-semibold text-[#212E61]">{activeBeneficiary?.fullName || "Care Recipient"}</span>.
            Verified hours: <strong className="text-[#212E61]">{metrics.verifiedServiceHours} hrs</strong>.
          </p>
        </div>
        <Button
          type="button"
          onClick={() => setShowRequestModal(true)}
          className="h-10 px-4 rounded-xl bg-[#212E61] text-white text-xs font-bold gap-2 shrink-0"
        >
          <Plus size={15} />
          <span>Request Schedule Change</span>
        </Button>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-xs font-semibold">
          {feedback}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: "ALL", label: `All (${shifts.length})` },
            { id: "UPCOMING", label: `Upcoming (${metrics.upcomingVisits})` },
            { id: "COMPLETED", label: `Completed (${metrics.completedVisits})` },
            { id: "MISSED", label: `Missed (${metrics.missedVisits})` },
            { id: "RESCHEDULED", label: `Rescheduled (${metrics.rescheduledVisits})` },
            { id: "CANCELLED", label: `Cancelled (${metrics.cancelledVisits})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              "px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors",
              tab === t.id
                ? "bg-[#212E61] text-white border-[#212E61]"
                : "bg-white text-[#475569] border-[#E6EAF0] hover:text-[#212E61]"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-12 text-center text-sm text-[#667085]">
          No visits match this schedule filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((s) => {
            const verified = isShiftAttendanceVerified(s);
            const hrs = getVerifiedShiftHours(s);
            const st = String(s.status || "SCHEDULED").toUpperCase();
            return (
              <div
                key={s.id}
                className="bg-white p-5 rounded-2xl border border-[#E6EAF0] shadow-xs flex items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-base font-bold text-[#212E61]">
                    {s.date || "Scheduled Visit"}
                  </p>
                  <p className="text-xs text-[#667085] tabular-nums">
                    {formatWatScheduleRange(s.startTime || "08:00", s.endTime || "16:00")}
                    {verified ? ` · ${hrs} verified hrs` : ""}
                  </p>
                  <p className="text-xs font-semibold text-[#212E61]">
                    Caregiver: {s.caregiverName || "Assigned Caregiver"}
                  </p>
                </div>
                <span
                  className={cn(
                    "px-3 py-1 rounded-full text-xs font-semibold border shrink-0",
                    verified
                      ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                      : st === "MISSED" || st === "NO_SHOW" || st === "CANCELLED"
                      ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                      : st === "ONGOING"
                      ? "bg-[#EEF6F6] text-[#212E61] border-[#A3C7CF]"
                      : "bg-[#DBEAFE] text-[#1E40AF] border-[#BFDBFE]"
                  )}
                >
                  {verified
                    ? "Verified Completed"
                    : st === "MISSED" || st === "NO_SHOW"
                    ? "Missed"
                    : st === "CANCELLED"
                    ? "Cancelled"
                    : st === "RESCHEDULED"
                    ? "Rescheduled"
                    : st === "ONGOING"
                    ? "In Progress"
                    : "Scheduled"}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {showRequestModal && (
        <div className="fixed inset-0 z-[120] bg-[#212E61]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleRequestScheduleChange}
            className="bg-white rounded-2xl border border-[#E6EAF0] shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#212E61]">Request Schedule Change</h3>
              <button type="button" onClick={() => setShowRequestModal(false)} className="w-8 h-8 rounded-lg hover:bg-[#F7F8FA] flex items-center justify-center cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Requested Date</label>
                <input
                  type="date"
                  value={reqDate}
                  onChange={(e) => setReqDate(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Time Window</label>
                <input
                  type="text"
                  value={reqTime}
                  onChange={(e) => setReqTime(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Reason / Instructions *</label>
                <textarea
                  required
                  rows={3}
                  value={reqNote}
                  onChange={(e) => setReqNote(e.target.value)}
                  placeholder="Let our coordinator know which shift you want to adjust or add..."
                  className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowRequestModal(false)} className="h-10 px-4 rounded-xl text-xs">
                Cancel
              </Button>
              <Button type="submit" disabled={sending} className="h-10 px-5 rounded-xl bg-[#212E61] text-white text-xs font-bold">
                {sending ? "Sending..." : "Submit Request"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   3. BILLING & PAYMENTS VIEW
   ========================================================================== */
function ClientBillingView({
  user,
  portal,
}: {
  user: any;
  portal: ReturnType<typeof useClientPortalData>;
}) {
  const {
    activeBeneficiary,
    invoices,
    paymentProofs,
    shifts,
    hospitalisations,
    wallet,
    metrics,
    refreshFromServer,
    uid,
  } = portal;

  const [showTopUp, setShowTopUp] = useState(false);
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState<any>(null);
  const [manualInvoicePayment, setManualInvoicePayment] = useState<{
    reference: string;
    invoiceId: string;
    amountNgn: number;
    title: string;
  } | null>(null);
  const [billingMessage, setBillingMessage] = useState<string | null>(null);

  const balance = Number(wallet?.balance || 0);
  const tierId = (activeBeneficiary?.serviceTier || "TIER_2") as keyof typeof DEFAULT_RATE_CARD.tiers;
  const tierConfig = DEFAULT_RATE_CARD.tiers[tierId] || DEFAULT_RATE_CARD.tiers.TIER_2;
  const approvedCreditsNgn = hospitalisations
    .filter((h) => h.financialStatus === "CREDIT_APPLIED" || h.financialStatus === "APPROVED")
    .reduce((acc, h) => acc + Number(h.calculatedClientCreditNgn || 0), 0);
  const verifiedShifts = shifts.filter(isShiftAttendanceVerified);

  const handleTopUp = async () => {
    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0 || !uid) return;
    setLoading(true);
    try {
      await setDoc(
        doc(db, "users", uid, "wallet", "main"),
        { balance: balance + Number(amount), lastTopUp: new Date().toISOString(), currency: "NGN" },
        { merge: true }
      );
      setShowTopUp(false);
      setAmount("");
      setBillingMessage("Funds added to your VACS family wallet.");
      setTimeout(() => setBillingMessage(null), 4000);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, "wallet/main");
    } finally {
      setLoading(false);
    }
  };

  const handleStartManualInvoicePayment = async (inv: any) => {
    const amt = Number(inv.amount || 0);
    if (amt <= 0) return;
    const title = inv.servicePackage || inv.items || `Invoice ${inv.invoiceNumber || inv.id}`;
    let reference = String(inv.paymentReference || "").trim();
    if (!reference) {
      try {
        const res = await fetch("/api/invoices/initialize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            invoiceId: inv.id,
            email: user?.email || "client@visitingangels.com.ng",
            returnPath: "/portal/client/billing",
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (data?.reference) reference = data.reference;
      } catch {}
    }
    if (!reference) {
      reference = `VACS-INV-${String(inv.invoiceNumber || inv.id).slice(-6)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    }
    setManualInvoicePayment({ reference, invoiceId: inv.id, amountNgn: amt, title });
  };

  const handlePayFromWallet = async (inv: any) => {
    const amt = Number(inv.amount || 0);
    if (amt <= 0 || !uid) return;
    if (balance < amt) {
      setBillingMessage("Your wallet balance is lower than this invoice total. Please add funds or pay via Bank Transfer.");
      return;
    }
    await setDoc(
      doc(db, "users", uid, "wallet", "main"),
      { balance: balance - amt, lastPaymentAt: new Date().toISOString(), currency: "NGN" },
      { merge: true }
    );
    await addDoc(collection(db, "notifications"), {
      type: "PAYMENT_SUBMITTED",
      severity: "LOW",
      title: `Wallet Payment Submitted (${inv.invoiceNumber || inv.id})`,
      message: `${user?.fullName || "Client"} submitted ₦${amt.toLocaleString()} from wallet for verification.`,
      userId: uid,
      branchId: activeBeneficiary?.branchId || "owerri",
      read: false,
      createdAt: new Date().toISOString(),
    });
    setBillingMessage(`Payment of ₦${amt.toLocaleString()} submitted from your wallet for Finance verification.`);
    setTimeout(() => setBillingMessage(null), 5000);
  };

  const handleDownloadReceipt = (inv: any) => {
    const lines = [
      "VISITING ANGELS CAREGIVERS SOLUTIONS (VACS)",
      "OFFICIAL BILLING STATEMENT / RECEIPT",
      `Invoice Reference: ${inv.invoiceNumber || inv.id}`,
      `Care Recipient: ${inv.clientName || activeBeneficiary?.fullName || "Client"}`,
      `Package: ${inv.servicePackage || tierConfig.name}`,
      `Billing Period: ${inv.period || inv.dueDate || "Current Cycle"}`,
      `Amount: ${formatNaira(Number(inv.amount || 0))}`,
      `Verification Status: ${inv.status === "PAID" ? "PAID (VERIFIED)" : inv.status || "PENDING"}`,
      inv.paidAt ? `Verified Paid At: ${formatWatDateTime(inv.paidAt)}` : "",
      inv.paymentReference ? `Payment Reference: ${inv.paymentReference}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    const blob = new Blob([lines], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vacs-receipt-${inv.invoiceNumber || inv.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 font-sans text-[#263044]">
      <div>
        <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
          Billing &amp; Payments
        </h2>
        <p className="text-sm text-[#667085] mt-1">
          Active care package, approved rates, verified service hours, invoices, credits, and receipts.
        </p>
      </div>

      {billingMessage && (
        <div className="px-4 py-3 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-sm font-semibold">
          {billingMessage}
        </div>
      )}

      {/* Top 3 Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-[#212E61] text-white p-6 rounded-2xl space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#A3C7CF]">Family Care Wallet</p>
            <span className="text-xs font-bold bg-[#CEA663] text-[#212E61] px-2.5 py-0.5 rounded-md">NGN</span>
          </div>
          <p className="text-3xl font-extrabold tabular-nums">{formatNaira(balance)}</p>
          <div className="flex gap-2">
            <Button onClick={() => setShowTopUp(true)} className="h-9 px-4 rounded-xl bg-[#CEA663] text-[#212E61] text-xs font-bold gap-1.5">
              <Plus size={14} /> Add Funds
            </Button>
          </div>
        </div>

        <div className="bg-white border border-[#E6EAF0] p-6 rounded-2xl space-y-2">
          <p className="text-xs font-semibold text-[#667085]">Active Care Package &amp; Approved Rate</p>
          <p className="text-base font-bold text-[#212E61]">{tierConfig.name}</p>
          <p className="text-2xl font-extrabold text-[#212E61] tabular-nums">
            {formatNaira(tierConfig.baseMonthlyNgn)} <span className="text-xs font-normal text-[#667085]">/ month base</span>
          </p>
          <p className="text-xs text-[#667085]">
            Verified Service Hours Logged: <strong className="text-[#212E61]">{metrics.verifiedServiceHours} hrs</strong>
          </p>
        </div>

        <div className="bg-white border border-[#E6EAF0] p-6 rounded-2xl space-y-2">
          <p className="text-xs font-semibold text-[#667085]">Balances &amp; Client Credits</p>
          <p className="text-2xl font-extrabold text-[#212E61] tabular-nums">
            {formatNaira(metrics.outstandingBalanceNgn)} <span className="text-xs font-normal text-[#667085]">outstanding</span>
          </p>
          <p className="text-xs text-[#065F46] font-semibold">
            Client Credit Available: {formatNaira(approvedCreditsNgn + Number(activeBeneficiary?.creditBalanceNgn || 0))}
          </p>
          <p className="text-[11px] text-[#667085]">
            Total Verified Payments: {formatNaira(metrics.totalPaidNgn)}
          </p>
        </div>
      </div>

      {/* Invoices Table */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden shadow-xs">
        <div className="p-5 border-b border-[#E6EAF0] bg-[#F7F8FA] flex items-center justify-between">
          <h3 className="font-bold text-[#212E61] text-lg">Invoice History &amp; Receipts</h3>
          <span className="text-xs font-semibold text-[#667085]">{invoices.length} Invoice(s)</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F7F8FA] text-xs font-semibold text-[#667085] uppercase tracking-wider border-b border-[#E6EAF0]">
              <tr>
                <th className="px-5 py-3.5">Invoice No.</th>
                <th className="px-5 py-3.5">Care Plan / Period</th>
                <th className="px-5 py-3.5 text-right">Amount</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6EAF0]">
              {invoices.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-[#667085]">
                    No invoices have been issued yet.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-[#F7F8FA]">
                    <td className="px-5 py-4 font-bold text-[#212E61]">{inv.invoiceNumber || inv.id}</td>
                    <td className="px-5 py-4 text-xs text-[#475569]">
                      <p className="font-semibold text-[#212E61]">{inv.servicePackage || "Home Care Services"}</p>
                      <p>{inv.period || inv.dueDate || "Current Cycle"}</p>
                    </td>
                    <td className="px-5 py-4 font-bold text-[#212E61] text-right tabular-nums">
                      {formatNaira(Number(inv.amount || 0))}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={cn(
                          "px-2.5 py-1 rounded-full border text-xs font-semibold",
                          inv.status === "PAID"
                            ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                            : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                        )}
                      >
                        {inv.status === "PAID" ? "Paid (Verified)" : inv.status || "Pending"}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {inv.status !== "PAID" && inv.status !== "VOIDED" && (
                          <>
                            <Button
                              size="sm"
                              onClick={() => handleStartManualInvoicePayment(inv)}
                              className="h-8 px-3 rounded-lg bg-[#212E61] text-white text-xs font-semibold gap-1"
                            >
                              <Building2 size={13} /> Bank Transfer
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handlePayFromWallet(inv)}
                              className="h-8 px-3 rounded-lg text-xs font-semibold"
                            >
                              Wallet
                            </Button>
                          </>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSelectedReceipt(inv)}
                          className="h-8 px-3 rounded-lg text-xs font-semibold"
                        >
                          Receipt
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Verified Service-Hour Breakdown & Payment Records */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3 shadow-xs">
          <h3 className="text-base font-bold text-[#212E61]">Verified Service-Hour Breakdown</h3>
          {verifiedShifts.length === 0 ? (
            <p className="text-xs text-[#667085]">No verified completed visits recorded in this cycle yet.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {verifiedShifts.map((s) => (
                <div key={s.id} className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-[#212E61]">{s.date || "Visit"} · {s.caregiverName || "Caregiver"}</p>
                    <p className="text-[#667085]">{formatWatScheduleRange(s.startTime || "08:00", s.endTime || "16:00")}</p>
                  </div>
                  <span className="font-bold text-[#065F46] tabular-nums">{getVerifiedShiftHours(s)} hrs</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3 shadow-xs">
          <h3 className="text-base font-bold text-[#212E61]">Payment Submissions &amp; Adjustments</h3>
          {paymentProofs.length === 0 && hospitalisations.length === 0 ? (
            <p className="text-xs text-[#667085]">No bank transfer proofs or billing adjustments recorded yet.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {paymentProofs.map((p: any) => (
                <div key={p.id} className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-[#212E61]">{p.reference}</p>
                    <p className="text-[#667085]">{formatNaira(Number(p.amount_ngn || p.amountNgn || 0))}</p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E6EAF0] font-semibold">
                    {p.status}
                  </span>
                </div>
              ))}
              {hospitalisations.map((h) => (
                <div key={h.id} className="p-3 rounded-xl bg-[#FEF3C7]/40 border border-[#FDE68A] flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-[#212E61]">Service Pause Adjustment · {h.caseNumber}</p>
                    <p className="text-[#667085]">
                      {h.settlementType === "REFUND_REQUESTED" ? "Refund" : "Client Credit"}: {formatNaira(h.calculatedClientCreditNgn)}
                    </p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#FDE68A] font-semibold text-[#92400E]">
                    {h.financialStatus.replace(/_/g, " ")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {selectedReceipt && (
        <div className="fixed inset-0 z-[120] bg-[#212E61]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 sm:p-7 max-w-md w-full space-y-4 shadow-xl border border-[#E6EAF0]">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-[#212E61]">Payment Receipt</h3>
              <button type="button" onClick={() => setSelectedReceipt(null)} className="w-8 h-8 rounded-lg hover:bg-[#F7F8FA] flex items-center justify-center cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <div className="p-4 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl space-y-2 text-sm">
              <p><span className="text-[#667085]">Invoice:</span> <strong>{selectedReceipt.invoiceNumber || selectedReceipt.id}</strong></p>
              <p><span className="text-[#667085]">Period:</span> <strong>{selectedReceipt.period || selectedReceipt.dueDate || "Current Cycle"}</strong></p>
              <p><span className="text-[#667085]">Amount:</span> <strong>{formatNaira(Number(selectedReceipt.amount || 0))}</strong></p>
              <p><span className="text-[#667085]">Status:</span> <strong>{selectedReceipt.status || "PENDING"}</strong></p>
            </div>
            <div className="flex gap-2">
              <Button onClick={() => handleDownloadReceipt(selectedReceipt)} className="flex-1 h-10 rounded-xl bg-[#212E61] text-white text-xs font-bold gap-1.5">
                <Download size={14} /> Download Receipt
              </Button>
              <Button variant="outline" onClick={() => setSelectedReceipt(null)} className="h-10 px-4 rounded-xl text-xs">
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {manualInvoicePayment && (
        <div className="fixed inset-0 z-[115] bg-[#212E61]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="max-w-xl w-full my-8 relative">
            <button
              type="button"
              onClick={() => setManualInvoicePayment(null)}
              className="absolute -top-3 -right-3 z-10 w-10 h-10 rounded-full bg-white text-[#212E61] shadow-md border border-[#E6EAF0] flex items-center justify-center cursor-pointer"
            >
              <X size={18} />
            </button>
            <ManualBankPaymentCard
              reference={manualInvoicePayment.reference}
              amountNgn={manualInvoicePayment.amountNgn}
              title={manualInvoicePayment.title}
              payerName={user?.fullName || ""}
              payerPhone={user?.phone || ""}
              payerEmail={user?.email || auth.currentUser?.email || ""}
              targetType="INVOICE"
              targetId={manualInvoicePayment.invoiceId}
              payerId={uid}
              onProofSubmitted={() => {
                setManualInvoicePayment(null);
                setBillingMessage(`Proof submitted for ${manualInvoicePayment.reference}. Our Finance team will verify and update your invoice.`);
                refreshFromServer();
                setTimeout(() => setBillingMessage(null), 6000);
              }}
            />
          </div>
        </div>
      )}

      {showTopUp && (
        <div className="fixed inset-0 z-[110] bg-[#212E61]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 shadow-xl border border-[#E6EAF0] space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#212E61]">Add Funds to Family Wallet</h3>
              <button type="button" onClick={() => setShowTopUp(false)} className="w-8 h-8 rounded-lg hover:bg-[#F7F8FA] flex items-center justify-center cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount (NGN)"
              className="w-full h-12 px-4 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xl font-bold text-center text-[#212E61]"
            />
            <div className="grid grid-cols-2 gap-2">
              {["50000", "100000", "250000", "500000"].map((v) => (
                <button key={v} type="button" onClick={() => setAmount(v)} className="py-2 rounded-xl border border-[#E6EAF0] text-xs font-bold text-[#212E61] hover:bg-[#F7F8FA] cursor-pointer">
                  ₦{Number(v).toLocaleString()}
                </button>
              ))}
            </div>
            <Button disabled={loading || !amount} onClick={handleTopUp} className="w-full h-11 rounded-xl bg-[#212E61] text-white text-sm font-semibold">
              {loading ? "Saving..." : "Confirm Wallet Deposit"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   4. NOTIFICATIONS & GUARDIAN ALERTS
   ========================================================================== */
function ClientNotificationsView({
  user,
  portal,
}: {
  user: any;
  portal: ReturnType<typeof useClientPortalData>;
}) {
  const { notifications, uid } = portal;
  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleMarkAllRead = async () => {
    const unread = notifications.filter((n) => !n.read);
    await Promise.all(
      unread.map((n) =>
        updateDoc(doc(db, "notifications", n.id), {
          read: true,
          synchronizedAt: new Date().toISOString(),
        }).catch(() => {})
      )
    );
  };

  return (
    <div className="space-y-6 font-sans text-[#263044]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
            Care Notifications
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Real-time alerts for visits, caregiver assignments, approved reports, invoices, and support replies.
          </p>
        </div>
        {unreadCount > 0 && (
          <Button type="button" variant="outline" onClick={handleMarkAllRead} className="h-10 px-4 rounded-xl text-xs font-semibold">
            Mark {unreadCount} Read
          </Button>
        )}
      </div>

      <div className="bg-white border border-[#E6EAF0] rounded-2xl divide-y divide-[#E6EAF0] overflow-hidden shadow-xs">
        {notifications.length === 0 ? (
          <div className="p-12 text-center text-sm text-[#667085]">
            No notifications yet for account {(uid || user?.uid || "").slice(0, 8)}.
          </div>
        ) : (
          notifications.map((n) => (
            <div key={n.id} className={cn("p-4 sm:p-5 space-y-1", !n.read ? "bg-[#F7F0E4]/40" : "bg-white")}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-[#212E61]">{n.title || "Care Update"}</p>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#F7F8FA] border border-[#E6EAF0] text-[#667085]">
                  {n.read ? "Read" : "New"}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#475569]">{n.message || n.text}</p>
              {n.createdAt && <p className="text-[11px] text-[#667085]">{formatWatTime(n.createdAt, true)}</p>}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* ==========================================================================
   5. SETTINGS & PROFILE VIEW
   ========================================================================== */
function ClientSettingsView({
  user,
  isCareRecipient,
}: {
  user: any;
  isCareRecipient: boolean;
}) {
  const uid = auth.currentUser?.uid || user?.uid;
  const [fullName, setFullName] = useState(user?.fullName || user?.full_name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [address, setAddress] = useState(user?.address || "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!uid) return;
    setSavingProfile(true);
    setFeedback(null);
    try {
      await updateDoc(doc(db, "users", uid), {
        fullName: fullName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        updatedAt: new Date().toISOString(),
      });
      setFeedback("Account details saved.");
      setTimeout(() => setFeedback(null), 4000);
    } catch (err: any) {
      setFeedback(err?.message || "Could not update profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="space-y-6 font-sans text-[#263044]">
      <div>
        <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
          {isCareRecipient ? "My Profile & Settings" : "Account Settings & Security"}
        </h2>
        <p className="text-sm text-[#667085] mt-1">
          Update your contact details, two-step security, and notification preferences.
        </p>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-xs font-semibold">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-6 bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs"
        >
          <h3 className="text-base font-bold text-[#212E61]">Personal Information</h3>
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">Full Name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">Email Address</label>
              <input
                type="email"
                disabled
                value={user?.email || ""}
                className="w-full h-10 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#667085]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">Phone Number</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
              />
            </div>
          </div>
          <Button type="submit" disabled={savingProfile} className="h-10 px-5 rounded-xl bg-[#212E61] text-white text-xs font-bold">
            {savingProfile ? "Saving..." : "Save Profile"}
          </Button>
        </form>

        <div className="lg:col-span-6 bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 shadow-xs">
          <SecuritySettings currentUserProfile={user} />
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   6. MAIN CLIENT & FAMILY CARE PORTAL SHELL
   ========================================================================== */
export default function ClientDashboard({ user: initialUser, onLogout }: any) {
  const [user, setUser] = useState(initialUser);
  const location = useLocation();
  const basePath = location.pathname.startsWith("/portal/client") ? "/portal/client" : "/client";

  useEffect(() => {
    const uid = auth.currentUser?.uid || initialUser?.uid;
    if (!uid) return;
    const unsubUser = onSnapshot(doc(db, "users", uid), (snapshot) => {
      if (snapshot.exists()) {
        setUser({ ...auth.currentUser, ...snapshot.data() });
      }
    });
    return () => unsubUser();
  }, [initialUser?.uid]);

  const portal = useClientPortalData(user);
  const { isCareRecipient, metrics } = portal;

  const menuItems = useMemo(() => {
    if (isCareRecipient) {
      return [
        { path: basePath, label: "My Dashboard", icon: Home },
        { path: `${basePath}/schedule`, label: "My Care Schedule", icon: Calendar },
        { path: `${basePath}/care-team`, label: "My Care Team", icon: UserCheck },
        { path: `${basePath}/reports`, label: "My Service Updates", icon: FileText },
        { path: `${basePath}/care-plan`, label: "My Care Plan", icon: ClipboardList },
        { path: `${basePath}/messages`, label: "Messages", icon: MessageSquare, badgeCount: metrics.unreadNotificationsCount },
        { path: `${basePath}/support`, label: "Help & Support", icon: Headphones },
        { path: `${basePath}/settings`, label: "My Profile", icon: SettingsIcon },
      ];
    }

    return [
      { path: basePath, label: "Overview", icon: Home },
      { path: `${basePath}/beneficiaries`, label: "My Beneficiaries", icon: Users },
      { path: `${basePath}/schedule`, label: "Care Schedule", icon: Calendar },
      { path: `${basePath}/care-team`, label: "Care Team", icon: UserCheck },
      { path: `${basePath}/reports`, label: "Service Reports", icon: FileText },
      { path: `${basePath}/care-plan`, label: "Care Plan", icon: ClipboardList },
      { path: `${basePath}/billing`, label: "Billing & Payments", icon: Wallet },
      { path: `${basePath}/messages`, label: "Messages", icon: MessageSquare, badgeCount: metrics.unreadNotificationsCount },
      { path: `${basePath}/documents`, label: "Documents", icon: FolderOpen },
      { path: `${basePath}/family-access`, label: "Family Access", icon: ShieldCheck },
      { path: `${basePath}/support`, label: "Support", icon: Headphones },
      { path: `${basePath}/settings`, label: "Settings", icon: SettingsIcon },
    ];
  }, [isCareRecipient, basePath, metrics.unreadNotificationsCount]);

  const mobileQuickNav = useMemo(
    () => [
      { path: basePath, label: "Home", icon: Home },
      { path: `${basePath}/schedule`, label: "Schedule", icon: Calendar },
      { path: `${basePath}/reports`, label: "Reports", icon: FileText },
      { path: `${basePath}/support`, label: "Support", icon: Headphones },
    ],
    [basePath]
  );

  return (
    <DashboardLayout
      user={user}
      onLogout={onLogout}
      menuItems={menuItems}
      supportPath={`${basePath}/support`}
      mobileQuickNav={mobileQuickNav}
    >
      <Routes>
        <Route index element={<ClientOverviewHome user={user} portal={portal} basePath={basePath} />} />
        <Route
          path="beneficiaries"
          element={
            <BeneficiariesModule
              user={user}
              beneficiaries={portal.beneficiaries}
              activeBeneficiary={portal.activeBeneficiary}
              onSelectBeneficiary={portal.selectBeneficiary}
              onRefresh={portal.refreshFromServer}
            />
          }
        />
        <Route path="schedule" element={<ClientScheduleView portal={portal} />} />
        <Route
          path="care-team"
          element={
            <CareTeamModule
              beneficiary={portal.activeBeneficiary}
              caregiver={portal.caregiverProfile}
              rnSupervisor={portal.rnProfile}
              shifts={portal.shifts}
            />
          }
        />
        <Route
          path="reports"
          element={
            <ServiceReportsModule
              beneficiary={portal.activeBeneficiary}
              approvedReports={portal.approvedReports}
              incidents={portal.incidents}
              onFeedbackSaved={portal.refreshFromServer}
            />
          }
        />
        <Route path="logs" element={<ServiceReportsModule beneficiary={portal.activeBeneficiary} approvedReports={portal.approvedReports} incidents={portal.incidents} onFeedbackSaved={portal.refreshFromServer} />} />
        <Route
          path="care-plan"
          element={
            <CarePlanModule
              beneficiary={portal.activeBeneficiary}
              agreements={portal.agreements}
              onRequestChangePath={`${basePath}/support`}
            />
          }
        />
        <Route path="billing" element={<ClientBillingView user={user} portal={portal} />} />
        <Route
          path="messages"
          element={
            <MessagesAndSupportModule
              user={user}
              beneficiary={portal.activeBeneficiary}
              tickets={portal.tickets}
              mode="messages"
              onRefresh={portal.refreshFromServer}
            />
          }
        />
        <Route
          path="documents"
          element={
            <DocumentsModule
              documents={portal.documents}
              agreements={portal.agreements}
              invoices={portal.invoices}
            />
          }
        />
        <Route
          path="family-access"
          element={
            <FamilyAccessModule
              user={user}
              beneficiaries={portal.beneficiaries}
              accessList={portal.familyAccessList}
              onRefresh={portal.refreshFromServer}
            />
          }
        />
        <Route
          path="support"
          element={
            <MessagesAndSupportModule
              user={user}
              beneficiary={portal.activeBeneficiary}
              tickets={portal.tickets}
              mode="support"
              onRefresh={portal.refreshFromServer}
            />
          }
        />
        <Route
          path="timeline"
          element={
            <FamilyCareTimelineView
              beneficiary={portal.activeBeneficiary}
              events={portal.timelineEvents}
              backPath={basePath}
              onFeedbackSaved={portal.refreshFromServer}
            />
          }
        />
        <Route path="notifications" element={<ClientNotificationsView user={user} portal={portal} />} />
        <Route path="settings" element={<ClientSettingsView user={user} isCareRecipient={isCareRecipient} />} />
        <Route path="referrals" element={<ReferralsDashboardPanel user={user} />} />
        <Route path="downloads" element={<AppDownloadCenter role="client" />} />
        <Route
          path="security"
          element={
            <div className="p-2 sm:p-4 max-w-5xl mx-auto">
              <SecurityDeskModule user={user} roleMode="CLIENT" />
            </div>
          }
        />
        <Route
          path="*"
          element={
            <div className="p-12 text-center text-sm font-medium text-[#667085]">
              Select a section from the menu to continue.
            </div>
          }
        />
      </Routes>
    </DashboardLayout>
  );
}
