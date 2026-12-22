import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  ClipboardList,
  Calendar,
  TrendingUp,
  ArrowRight,
  UserPlus,
  Edit,
  Download,
  ExternalLink,
  ShieldCheck,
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

export interface WorkforceRankCount {
  label: string;
  count: number;
}

export interface DirectoryStaffRow {
  id: string;
  name: string;
  roleOrRank: string;
  branchLabel?: string;
  status: "Active" | "On Visit" | "Pending" | "Inactive";
  href?: string;
}

export interface DirectoryClientRow {
  id: string;
  name: string;
  careTier: string;
  status: "Active" | "Pending" | "Awaiting Info" | "Inactive";
  href?: string;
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
  workforceCounts?: WorkforceRankCount[];
  topStaffRows?: DirectoryStaffRow[];
  recentClientRows?: DirectoryClientRow[];
  paths: {
    clients: string;
    caregivers: string;
    plans: string;
    bookings: string;
    activities: string;
    planDetails: string;
    addNewClient: string;
    addNewClientLabel?: string;
    scheduleCare: string;
    scheduleCareLabel?: string;
    manageContent: string;
    manageContentLabel?: string;
    assessments?: string;
    students?: string;
    studentsLabel?: string;
  };
}

const DEFAULT_WORKFORCE_RANKS: WorkforceRankCount[] = [
  { label: "PCA", count: 0 },
  { label: "HCA", count: 0 },
  { label: "SCA I", count: 0 },
  { label: "SCA II", count: 0 },
  { label: "RN", count: 0 },
];

function getInitials(name: string): string {
  const parts = String(name || "V")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "V";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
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
  workforceCounts,
  topStaffRows = [],
  recentClientRows = [],
  paths,
}: VacsDashboardOverviewProps) {
  const [timeframe, setTimeframe] = useState<"7d" | "30d" | "all">("30d");

  const timeframeLabel =
    timeframe === "7d"
      ? "Last 7 Days"
      : timeframe === "30d"
      ? "Last 30 Days"
      : "All Time";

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

  const effectiveWorkforce = useMemo(() => {
    const base =
      workforceCounts && workforceCounts.length > 0
        ? workforceCounts
        : DEFAULT_WORKFORCE_RANKS;
    return base;
  }, [workforceCounts]);

  const maxWorkforceCount = useMemo(() => {
    const highest = Math.max(...effectiveWorkforce.map((w) => w.count), 1);
    return Math.max(4, Math.ceil(highest / 4) * 4);
  }, [effectiveWorkforce]);

  const totalWorkforceShown = useMemo(
    () => effectiveWorkforce.reduce((acc, w) => acc + w.count, 0) || caregiversCount,
    [effectiveWorkforce, caregiversCount]
  );

  const workforceGridCols =
    effectiveWorkforce.length <= 5 ? "grid-cols-5" : "grid-cols-6";

  const handleExportCsv = () => {
    const rows: string[][] = [
      ["Section", "Metric / Name", "Value / Detail", "Status / Notes"],
      ["Summary", "Timeframe", timeframeLabel, title],
      ["KPI", "Total Clients", String(clientsCount), clientSubtext],
      ["KPI", "Total Caregivers", String(caregiversCount), caregiverSubtext],
      ["KPI", "Active Care Plans", String(activeCarePlansCount), plansSubtext],
      ["KPI", "Upcoming Bookings", String(upcomingBookingsCount), bookingsSubtext],
      ["Care Plans", "Active", String(carePlanCounts.active), "Ongoing"],
      ["Care Plans", "Pending", String(carePlanCounts.pending), "Awaiting Review"],
      ["Care Plans", "Completed Shifts", String(carePlanCounts.completed), "Verified"],
    ];

    effectiveWorkforce.forEach((w) => {
      rows.push(["Workforce", w.label, String(w.count), "VACS Staff Rank"]);
    });
    topStaffRows.forEach((s) => {
      rows.push(["Care Team", s.name, `${s.roleOrRank} ${s.branchLabel || ""}`.trim(), s.status]);
    });
    recentClientRows.forEach((c) => {
      rows.push(["Clients & Assessments", c.name, c.careTier, c.status]);
    });

    const csvContent = rows
      .map((r) =>
        r.map((cell) => `"${String(cell || "").replace(/"/g, '""')}"`).join(",")
      )
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `vacs-overview-${timeframe}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl sm:text-[26px] font-bold text-[#212E61] tracking-tight">
            {title}
          </h2>
          {subtitle && (
            <p className="text-sm font-medium text-[#667085] mt-0.5">{subtitle}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <select
            aria-label="Filter dashboard timeframe"
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value as "7d" | "30d" | "all")}
            className="h-10 px-3.5 rounded-xl bg-white border border-[#E6EAF0] text-xs font-semibold text-[#263044] outline-none focus:border-[#212E61] cursor-pointer"
          >
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="all">All Time</option>
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            className="h-10 px-4 rounded-xl bg-[#212E61] text-white text-xs font-semibold hover:bg-[#18234C] transition-colors inline-flex items-center gap-2 cursor-pointer shadow-xs"
          >
            <Download size={14} />
            <span>Export</span>
          </button>
        </div>
      </div>

      {/* Row 1: KPI Cards + Analytics Charts (left 9 cols) & Quick Actions (right 3 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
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

          {/* 2-Column Analytics Row: Clients Donut + Care Workforce Bar Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Clients & Care Plans Overview Donut */}
            <div className="lg:col-span-5 bg-white border border-[#E6EAF0] rounded-2xl p-5 shadow-xs flex flex-col justify-between min-w-0">
              <div className="flex items-start justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-base font-bold text-[#212E61]">
                    Clients &amp; Care Plans
                  </h3>
                  <p className="text-xs text-[#667085] mt-0.5">{timeframeLabel}</p>
                </div>
                <Link
                  to={paths.planDetails}
                  className="text-xs font-semibold text-[#212E61] hover:text-[#86602B] inline-flex items-center gap-1 shrink-0"
                >
                  <span>Details</span>
                  <ArrowRight size={13} />
                </Link>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-5 my-auto">
                <div className="relative w-28 h-28 shrink-0">
                  <svg
                    viewBox="0 0 100 100"
                    className="w-full h-full -rotate-90"
                    aria-label="Care plans distribution chart"
                  >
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
                          stroke="#212E61"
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
                          stroke="#0D9488"
                          strokeWidth="16"
                          strokeDasharray={`${completedLen} ${circumference}`}
                          strokeDashoffset={-(activeLen + pendingLen)}
                        />
                      </>
                    )}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                    <span className="text-lg font-extrabold text-[#212E61] tabular-nums leading-none">
                      {clientsCount}
                    </span>
                    <span className="text-[10px] font-semibold text-[#667085] mt-0.5">
                      Clients
                    </span>
                  </div>
                </div>

                <div className="flex-1 min-w-0 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[#263044] font-medium">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#212E61] shrink-0" />
                      Active Plans
                    </span>
                    <span className="font-bold text-[#212E61] tabular-nums">
                      {carePlanCounts.active}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[#263044] font-medium">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#CEA663] shrink-0" />
                      Pending Assessment
                    </span>
                    <span className="font-bold text-[#212E61] tabular-nums">
                      {carePlanCounts.pending}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[#263044] font-medium">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#0D9488] shrink-0" />
                      Completed Shifts
                    </span>
                    <span className="font-bold text-[#212E61] tabular-nums">
                      {carePlanCounts.completed}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Care Workforce & Staff Ranks Bar Chart */}
            <div className="lg:col-span-7 bg-white border border-[#E6EAF0] rounded-2xl p-5 shadow-xs flex flex-col justify-between min-w-0">
              <div className="flex items-start justify-between gap-3 mb-4">
                <div>
                  <h3 className="text-base font-bold text-[#212E61]">
                    Care Workforce &amp; Staff Ranks
                  </h3>
                  <p className="text-xs text-[#667085] mt-0.5">
                    Certified ranks across VACS home care operations
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                    Total Staff
                  </p>
                  <p className="text-lg font-extrabold text-[#212E61] tabular-nums leading-tight">
                    {totalWorkforceShown.toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto -mx-1 px-1">
              <div className="flex items-end gap-3 h-40 pt-3 min-w-[290px]">
                {/* Y-axis scale */}
                <div className="flex flex-col justify-between h-full text-[11px] font-medium text-[#667085] tabular-nums pb-6 pr-1 shrink-0">
                  <span>{maxWorkforceCount}</span>
                  <span>{Math.round((maxWorkforceCount * 2) / 3)}</span>
                  <span>{Math.round(maxWorkforceCount / 3)}</span>
                  <span>0</span>
                </div>

                {/* Bars */}
                <div className={`flex-1 grid ${workforceGridCols} gap-2 sm:gap-3 h-full items-end border-l border-b border-[#E6EAF0] pl-3 pb-1`}>
                  {effectiveWorkforce.map((item, idx) => {
                    const pct = Math.max(
                      item.count > 0 ? 12 : 4,
                      Math.min(100, Math.round((item.count / maxWorkforceCount) * 100))
                    );
                    const barColor =
                      idx % 3 === 0
                        ? "bg-[#212E61] hover:bg-[#18234C]"
                        : idx % 3 === 1
                        ? "bg-[#0F4C5C] hover:bg-[#0B3945]"
                        : "bg-[#CEA663] hover:bg-[#C1964F]";
                    return (
                      <div
                        key={item.label}
                        className="flex flex-col items-center justify-end h-full min-w-0 group"
                      >
                        <span className="text-[11px] font-bold text-[#212E61] tabular-nums mb-1">
                          {item.count}
                        </span>
                        <div className="w-full max-w-[34px] flex-1 flex items-end justify-center">
                          <div
                            style={{ height: `${pct}%` }}
                            className={`w-full rounded-t-lg transition-all ${barColor}`}
                            title={`${item.label}: ${item.count} staff`}
                          />
                        </div>
                        <span className="text-[11px] font-semibold text-[#667085] mt-1.5 truncate max-w-full">
                          {item.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Quick Actions Panel */}
        <div className="xl:col-span-3 flex flex-col">
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 pb-20 shadow-xs relative overflow-hidden flex-1 flex flex-col justify-between">
            <div className="relative z-10">
              <h3 className="text-base font-bold text-[#212E61] mb-4">
                Quick Actions
              </h3>

              <div className="space-y-3">
                <Link
                  to={paths.addNewClient}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-[#212E61] text-white text-sm font-semibold hover:bg-[#18234C] transition-colors flex items-center justify-center gap-2.5 shadow-xs"
                >
                  <UserPlus size={17} />
                  <span>{paths.addNewClientLabel || "Add New Client"}</span>
                </Link>

                <Link
                  to={paths.scheduleCare}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-[#CEA663] text-[#212E61] text-sm font-bold hover:bg-[#C1964F] transition-colors flex items-center justify-center gap-2.5 shadow-xs"
                >
                  <Calendar size={17} />
                  <span>{paths.scheduleCareLabel || "Schedule Care"}</span>
                </Link>

                {paths.assessments && (
                  <Link
                    to={paths.assessments}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-[#0F4C5C] text-white text-sm font-semibold hover:bg-[#0B3945] transition-colors flex items-center justify-center gap-2.5 shadow-xs"
                  >
                    <ClipboardList size={17} />
                    <span>Client Care Assessments</span>
                  </Link>
                )}

                <Link
                  to={paths.manageContent}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-[#A3C7CF] text-[#212E61] text-sm font-bold hover:bg-[#93BAC3] transition-colors flex items-center justify-center gap-2.5 shadow-xs"
                >
                  <Edit size={17} />
                  <span>{paths.manageContentLabel || "Manage Content"}</span>
                </Link>

                {paths.students && (
                  <Link
                    to={paths.students}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-[#212E61] text-sm font-bold hover:border-[#212E61] transition-colors flex items-center justify-center gap-2.5"
                  >
                    <Users size={17} />
                    <span>{paths.studentsLabel || "Academy Students"}</span>
                  </Link>
                )}
              </div>
            </div>

            {/* Subtle Bottom-Right Decorative Gold & Navy Curve Accent */}
            <svg
              aria-hidden="true"
              viewBox="0 0 280 72"
              className="pointer-events-none select-none absolute bottom-0 right-0 z-0 w-48 h-12 opacity-90"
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

      {/* Row 2: 2-Column Operational Directories (Care Team & Supervisors + Recent Clients & Assessments) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Care Team & Supervisors */}
        <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden shadow-xs min-w-0">
          <div className="px-5 py-4 border-b border-[#E6EAF0] flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#212E61]">
                Care Team &amp; Supervisors
              </h3>
              <p className="text-xs text-[#667085]">
                Verified non-medical caregivers and RN leads
              </p>
            </div>
            <Link
              to={paths.caregivers}
              className="text-xs font-semibold text-[#212E61] hover:text-[#86602B] inline-flex items-center gap-1 shrink-0"
            >
              <span>View Directory</span>
              <ArrowRight size={13} />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-[#F7F8FA] text-[11px] font-semibold uppercase tracking-wider text-[#667085] border-b border-[#E6EAF0]">
                <tr>
                  <th className="px-5 py-3">Staff Member</th>
                  <th className="px-4 py-3">Rank / Hub</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0] text-xs">
                {topStaffRows.length > 0 ? (
                  topStaffRows.slice(0, 5).map((member) => {
                    const statusColor =
                      member.status === "Active" || member.status === "On Visit"
                        ? "bg-[#EEF6F6] text-[#0F4C5C]"
                        : member.status === "Pending"
                        ? "bg-[#FEF3C7] text-[#92400E]"
                        : "bg-[#FEE2E2] text-[#991B1B]";
                    return (
                      <tr key={member.id} className="hover:bg-[#F7F8FA]/70">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-8 h-8 rounded-full bg-[#212E61] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                              {getInitials(member.name)}
                            </span>
                            <span className="font-bold text-[#263044] truncate">
                              {member.name}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-[#667085] font-medium">
                          <span className="block truncate max-w-[150px]">
                            {member.roleOrRank}
                          </span>
                          {member.branchLabel && (
                            <span className="text-[11px] text-[#667085]/80">
                              {member.branchLabel}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-md font-semibold whitespace-nowrap ${statusColor}`}
                          >
                            {member.status}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <Link
                            to={member.href || paths.caregivers}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[#667085] hover:text-[#212E61] hover:bg-[#E6EAF0]/60 transition-colors"
                            title="Inspect staff credentials"
                          >
                            <ExternalLink size={14} />
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-5 py-8 text-center text-xs text-[#667085]"
                    >
                      No care staff records loaded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Clients & Assessments */}
        <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden shadow-xs min-w-0">
          <div className="px-5 py-4 border-b border-[#E6EAF0] flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#212E61]">
                Recent Clients &amp; Assessments
              </h3>
              <p className="text-xs text-[#667085]">
                Latest home care enrollments and active plans
              </p>
            </div>
            <Link
              to={paths.assessments || paths.clients}
              className="text-xs font-semibold text-[#212E61] hover:text-[#86602B] inline-flex items-center gap-1 shrink-0"
            >
              <span>Open Queue</span>
              <ArrowRight size={13} />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-[#F7F8FA] text-[11px] font-semibold uppercase tracking-wider text-[#667085] border-b border-[#E6EAF0]">
                <tr>
                  <th className="px-5 py-3">Client Name</th>
                  <th className="px-4 py-3">Care Tier</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0] text-xs">
                {recentClientRows.length > 0 ? (
                  recentClientRows.slice(0, 5).map((client) => {
                    const statusColor =
                      client.status === "Active"
                        ? "bg-[#D1FAE5] text-[#065F46]"
                        : client.status === "Pending" || client.status === "Awaiting Info"
                        ? "bg-[#FEF3C7] text-[#92400E]"
                        : "bg-[#FEE2E2] text-[#991B1B]";
                    return (
                      <tr key={client.id} className="hover:bg-[#F7F8FA]/70">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-8 h-8 rounded-full bg-[#CEA663]/25 text-[#212E61] text-[11px] font-bold flex items-center justify-center shrink-0">
                              {getInitials(client.name)}
                            </span>
                            <span className="font-bold text-[#263044] truncate">
                              {client.name}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-[#667085] font-medium">
                          <span className="block truncate max-w-[160px]">
                            {client.careTier}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-md font-semibold whitespace-nowrap ${statusColor}`}
                          >
                            {client.status}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <Link
                            to={client.href || paths.assessments || paths.clients}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[#667085] hover:text-[#212E61] hover:bg-[#E6EAF0]/60 transition-colors"
                            title="Open client assessment"
                          >
                            <ShieldCheck size={14} />
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-5 py-8 text-center text-xs text-[#667085]"
                    >
                      No client enrollments or assessments recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Row 3: Live Activity & Upcoming Visits */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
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
                  <div
                    key={item.id}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-start gap-2.5"
                  >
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

        {/* Upcoming Appointments */}
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 shadow-xs flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="text-base font-bold text-[#212E61] truncate">
              Upcoming Home Visits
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
                <div
                  key={appt.id}
                  className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Calendar size={14} className="text-[#212E61] shrink-0" />
                    <span className="text-xs font-semibold text-[#263044] truncate tabular-nums">
                      {appt.timeLabel}
                    </span>
                  </div>
                  <span className="text-xs font-medium text-[#667085] truncate shrink-0 max-w-[160px]">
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
  );
}
