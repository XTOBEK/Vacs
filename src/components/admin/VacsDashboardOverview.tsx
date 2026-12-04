import React from "react";
import { Link } from "react-router-dom";
import {
  Users,
  ClipboardList,
  Calendar,
  TrendingUp,
  ArrowRight,
  UserPlus,
  Edit,
} from "lucide-react";

export interface DashboardActivityItem {
  id: string;
  text: string;
  time: string;
  tone?: "teal" | "navy" | "gold";
}

export interface DashboardAppointmentItem {
  id: string;
  timeLabel: string;
  detail: string;
}

export interface VacsDashboardOverviewProps {
  title?: string;
  subtitle?: string;
  clientsCount: number;
  caregiversCount: number;
  activeCarePlansCount: number;
  upcomingBookingsCount: number;
  clientSubtext?: string;
  caregiverSubtext?: string;
  plansSubtext?: string;
  bookingsSubtext?: string;
  recentActivities: DashboardActivityItem[];
  carePlanCounts: {
    active: number;
    pending: number;
    completed: number;
  };
  upcomingAppointments: DashboardAppointmentItem[];
  paths: {
    clients: string;
    caregivers: string;
    plans: string;
    bookings: string;
    activities: string;
    planDetails: string;
    addNewClient: string;
    scheduleCare: string;
    manageContent: string;
    manageContentLabel?: string;
  };
}

export default function VacsDashboardOverview({
  title = "Dashboard Overview",
  subtitle,
  clientsCount,
  caregiversCount,
  activeCarePlansCount,
  upcomingBookingsCount,
  clientSubtext = "Registered households",
  caregiverSubtext = "Verified care staff",
  plansSubtext = "Ongoing care support",
  bookingsSubtext = "Scheduled & awaiting visit",
  recentActivities,
  carePlanCounts,
  upcomingAppointments,
  paths,
}: VacsDashboardOverviewProps) {
  const totalDonut =
    carePlanCounts.active + carePlanCounts.pending + carePlanCounts.completed;

  const radius = 36;
  const circumference = 2 * Math.PI * radius;

  const activeLen =
    totalDonut > 0 ? (carePlanCounts.active / totalDonut) * circumference : 0;
  const pendingLen =
    totalDonut > 0 ? (carePlanCounts.pending / totalDonut) * circumference : 0;
  const completedLen =
    totalDonut > 0 ? (carePlanCounts.completed / totalDonut) * circumference : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
            {title}
          </h2>
          {subtitle && (
            <p className="text-sm font-medium text-[#667085] mt-0.5">{subtitle}</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Left Analytics Grid */}
        <div className="xl:col-span-9 space-y-5 min-w-0">
          {/* 4 Colored Signature KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Link
              to={paths.clients}
              className="bg-[#212E61] text-white rounded-2xl p-5 shadow-xs hover:bg-[#18234C] transition-colors flex flex-col justify-between gap-3 min-w-0"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                  <Users size={22} className="text-white" />
                </div>
                <span className="text-xs font-medium text-[#E6EAF0]/90 text-right">
                  Total Clients
                </span>
              </div>
              <div>
                <p className="text-3xl font-extrabold tracking-tight tabular-nums leading-none">
                  {clientsCount.toLocaleString()}
                </p>
                <p className="text-xs font-medium text-[#A3C7CF] mt-2 inline-flex items-center gap-1">
                  <TrendingUp size={13} />
                  <span>{clientSubtext}</span>
                </p>
              </div>
            </Link>

            <Link
              to={paths.caregivers}
              className="bg-[#CEA663] text-[#212E61] rounded-2xl p-5 shadow-xs hover:bg-[#C1964F] transition-colors flex flex-col justify-between gap-3 min-w-0"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#212E61]/10 flex items-center justify-center shrink-0">
                  <Users size={22} className="text-[#212E61]" />
                </div>
                <span className="text-xs font-semibold text-[#212E61] text-right">
                  Total Caregivers
                </span>
              </div>
              <div>
                <p className="text-3xl font-extrabold tracking-tight tabular-nums leading-none">
                  {caregiversCount.toLocaleString()}
                </p>
                <p className="text-xs font-semibold text-[#212E61]/85 mt-2 inline-flex items-center gap-1">
                  <TrendingUp size={13} />
                  <span>{caregiverSubtext}</span>
                </p>
              </div>
            </Link>

            <Link
              to={paths.plans}
              className="bg-[#A3C7CF] text-[#212E61] rounded-2xl p-5 shadow-xs hover:bg-[#93BAC3] transition-colors flex flex-col justify-between gap-3 min-w-0"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#212E61]/10 flex items-center justify-center shrink-0">
                  <ClipboardList size={22} className="text-[#212E61]" />
                </div>
                <span className="text-xs font-semibold text-[#212E61] text-right">
                  Active Care Plans
                </span>
              </div>
              <div>
                <p className="text-3xl font-extrabold tracking-tight tabular-nums leading-none">
                  {activeCarePlansCount.toLocaleString()}
                </p>
                <p className="text-xs font-semibold text-[#212E61]/85 mt-2 inline-flex items-center gap-1">
                  <TrendingUp size={13} />
                  <span>{plansSubtext}</span>
                </p>
              </div>
            </Link>

            <Link
              to={paths.bookings}
              className="bg-[#212E61] text-white rounded-2xl p-5 shadow-xs hover:bg-[#18234C] transition-colors flex flex-col justify-between gap-3 min-w-0"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                  <Calendar size={22} className="text-white" />
                </div>
                <span className="text-xs font-medium text-[#E6EAF0]/90 text-right">
                  Upcoming Bookings
                </span>
              </div>
              <div>
                <p className="text-3xl font-extrabold tracking-tight tabular-nums leading-none">
                  {upcomingBookingsCount.toLocaleString()}
                </p>
                <p className="text-xs font-medium text-[#A3C7CF] mt-2 inline-flex items-center gap-1">
                  <TrendingUp size={13} />
                  <span>{bookingsSubtext}</span>
                </p>
              </div>
            </Link>
          </div>

          {/* 3-Card Insights Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Recent Activity */}
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 shadow-xs flex flex-col justify-between min-w-0">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h3 className="text-base font-bold text-[#212E61] truncate">
                  Recent Activity
                </h3>
                <Link
                  to={paths.activities}
                  className="text-xs font-semibold text-[#212E61] hover:text-[#86602B] inline-flex items-center gap-1 shrink-0"
                >
                  <span>View All</span>
                  <ArrowRight size={13} />
                </Link>
              </div>

              <div className="divide-y divide-[#E6EAF0] flex-1">
                {recentActivities.length > 0 ? (
                  recentActivities.slice(0, 4).map((item) => {
                    const dotClass =
                      item.tone === "gold"
                        ? "bg-[#CEA663]"
                        : item.tone === "navy"
                        ? "bg-[#212E61]"
                        : "bg-[#0D9488]";
                    return (
                      <div key={item.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start gap-2.5">
                        <span className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${dotClass}`} />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-[#263044] leading-snug break-words">
                            {item.text}
                          </p>
                          <p className="text-[11px] text-[#667085] mt-0.5 tabular-nums">
                            {item.time}
                          </p>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="py-8 text-center text-xs text-[#667085]">
                    No recent activity recorded yet.
                  </div>
                )}
              </div>
            </div>

            {/* Care Plans Overview Donut */}
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 shadow-xs flex flex-col justify-between min-w-0">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h3 className="text-base font-bold text-[#212E61] truncate">
                  Care Plans Overview
                </h3>
                <Link
                  to={paths.planDetails}
                  className="text-xs font-semibold text-[#212E61] hover:text-[#86602B] inline-flex items-center gap-1 shrink-0"
                >
                  <span>View Details</span>
                  <ArrowRight size={13} />
                </Link>
              </div>

              <div className="flex items-center gap-4 my-auto">
                <div className="relative w-24 h-24 shrink-0">
                  <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90" aria-label="Care plans distribution chart">
                    <circle
                      cx="50"
                      cy="50"
                      r={radius}
                      fill="transparent"
                      stroke="#E6EAF0"
                      strokeWidth="16"
                    />
                    {totalDonut > 0 && (
                      <>
                        <circle
                          cx="50"
                          cy="50"
                          r={radius}
                          fill="transparent"
                          stroke="#0D9488"
                          strokeWidth="16"
                          strokeDasharray={`${activeLen} ${circumference}`}
                          strokeDashoffset={0}
                        />
                        <circle
                          cx="50"
                          cy="50"
                          r={radius}
                          fill="transparent"
                          stroke="#CEA663"
                          strokeWidth="16"
                          strokeDasharray={`${pendingLen} ${circumference}`}
                          strokeDashoffset={-activeLen}
                        />
                        <circle
                          cx="50"
                          cy="50"
                          r={radius}
                          fill="transparent"
                          stroke="#86602B"
                          strokeWidth="16"
                          strokeDasharray={`${completedLen} ${circumference}`}
                          strokeDashoffset={-(activeLen + pendingLen)}
                        />
                      </>
                    )}
                  </svg>
                </div>

                <div className="flex-1 min-w-0 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[#263044] font-medium">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#0D9488] shrink-0" />
                      Active
                    </span>
                    <span className="font-bold text-[#212E61] tabular-nums">
                      {carePlanCounts.active}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[#263044] font-medium">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#CEA663] shrink-0" />
                      Pending
                    </span>
                    <span className="font-bold text-[#212E61] tabular-nums">
                      {carePlanCounts.pending}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[#263044] font-medium">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#86602B] shrink-0" />
                      Completed
                    </span>
                    <span className="font-bold text-[#212E61] tabular-nums">
                      {carePlanCounts.completed}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Upcoming Appointments */}
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 shadow-xs flex flex-col justify-between min-w-0">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h3 className="text-base font-bold text-[#212E61] truncate">
                  Upcoming Appointments
                </h3>
                <Link
                  to={paths.bookings}
                  className="text-xs font-semibold text-[#212E61] hover:text-[#86602B] inline-flex items-center gap-1 shrink-0"
                >
                  <span>View All</span>
                  <ArrowRight size={13} />
                </Link>
              </div>

              <div className="divide-y divide-[#E6EAF0] flex-1">
                {upcomingAppointments.length > 0 ? (
                  upcomingAppointments.slice(0, 4).map((appt) => (
                    <div key={appt.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <Calendar size={14} className="text-[#212E61] shrink-0" />
                        <span className="text-xs font-semibold text-[#263044] truncate tabular-nums">
                          {appt.timeLabel}
                        </span>
                      </div>
                      <span className="text-xs font-medium text-[#667085] truncate shrink-0 max-w-[110px]">
                        {appt.detail}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="py-8 text-center text-xs text-[#667085]">
                    No upcoming visits scheduled.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Quick Actions Panel */}
        <div className="xl:col-span-3 flex flex-col">
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 pb-16 shadow-xs relative overflow-hidden flex-1">
            <h3 className="text-base font-bold text-[#212E61] mb-4">
              Quick Actions
            </h3>

            <div className="space-y-3 relative z-10">
              <Link
                to={paths.addNewClient}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#212E61] text-white text-sm font-semibold hover:bg-[#18234C] transition-colors flex items-center justify-center gap-2.5 shadow-xs"
              >
                <UserPlus size={17} />
                <span>Add New Client</span>
              </Link>

              <Link
                to={paths.scheduleCare}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#CEA663] text-[#212E61] text-sm font-bold hover:bg-[#C1964F] transition-colors flex items-center justify-center gap-2.5 shadow-xs"
              >
                <Calendar size={17} />
                <span>Schedule Care</span>
              </Link>

              <Link
                to={paths.manageContent}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#A3C7CF] text-[#212E61] text-sm font-bold hover:bg-[#93BAC3] transition-colors flex items-center justify-center gap-2.5 shadow-xs"
              >
                <Edit size={17} />
                <span>{paths.manageContentLabel || "Manage Content"}</span>
              </Link>
            </div>

            {/* Subtle Bottom-Right Decorative Gold & Navy Curve Accent */}
            <svg
              aria-hidden="true"
              viewBox="0 0 280 72"
              className="pointer-events-none select-none absolute bottom-0 right-0 z-0 w-56 h-14"
              preserveAspectRatio="none"
            >
              <path
                d="M0,72 C85,64 165,16 280,0 L280,72 Z"
                fill="#CEA663"
                fillOpacity="0.88"
              />
              <path
                d="M35,72 C115,66 190,28 280,18 L280,72 Z"
                fill="#A3C7CF"
                fillOpacity="0.75"
              />
              <path
                d="M75,72 C150,70 215,44 280,36 L280,72 Z"
                fill="#212E61"
              />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
