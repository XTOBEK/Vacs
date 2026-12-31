import React, { useState } from "react";
import { Link } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import { SEOHead } from "../../components/SEOHead";
import { Button } from "../../components/ui/Button";
import {
  ArrowRight,
  Building2,
  Check,
  Copy,
  GraduationCap,
  Heart,
  Lock,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  UserPlus,
} from "lucide-react";

interface PortalCardInfo {
  id: string;
  title: string;
  subtitle: string;
  routePath: string;
  dashboardPath: string;
  roleScope: string;
  permissionsSummary: string;
  accentClass: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}

const PORTALS: PortalCardInfo[] = [
  {
    id: "caregiver",
    title: "Caregiver Portal",
    subtitle: "4 Ranks: PCA, HCA, SCA I & SCA II",
    routePath: "/login/caregiver",
    dashboardPath: "/portal/caregiver",
    roleScope: "Locked to Caregivers only (/portal/caregiver).",
    permissionsSummary:
      "Clock in and out in Nigeria time. Log daily meals, ADL check-ins, safety observations, and shift handovers.",
    accentClass: "bg-[#EEF6F6] text-[#212E61] border-[#A3C7CF]/50",
    icon: UserCheck,
  },
  {
    id: "rn",
    title: "RN Supervisor Portal",
    subtitle: "Non-Medical Care Quality & Coaching",
    routePath: "/login/rn-supervisor",
    dashboardPath: "/admin/rm",
    roleScope: "Locked to RN Supervisors (/admin/rm).",
    permissionsSummary:
      "Oversee care quality standards, coach and verify caregivers, review client assessments, and monitor safety escalations.",
    accentClass: "bg-[#EEF6F6] text-[#065F46] border-[#A7F3D0]",
    icon: Stethoscope,
  },
  {
    id: "coordinator",
    title: "Branch Coordinator Portal",
    subtitle: "Local Scheduling & Support",
    routePath: "/login/coordinator",
    dashboardPath: "/admin/coordinator",
    roleScope: "Locked to Branch Coordinators (/admin/coordinator).",
    permissionsSummary:
      "Schedule caregiver shifts, manage local client requests, and coordinate 7-day caregiver rotations.",
    accentClass: "bg-[#F7F0E4] text-[#86602B] border-[#CEA663]/50",
    icon: Building2,
  },
  {
    id: "hr",
    title: "HR & Payroll Portal",
    subtitle: "Hiring, Accounting, Invoicing & Automated Payroll",
    routePath: "/login/hr",
    dashboardPath: "/admin/hr",
    roleScope: "Locked to HR & Payroll Manager (/admin/hr).",
    permissionsSummary:
      "Manage hiring and KYC checks, client invoicing, bank payment proofs, accounting ledger, automated payroll, and rest-gap rules.",
    accentClass: "bg-[#EEF6F6] text-[#0F4C5C] border-[#A3C7CF]/60",
    icon: UserCheck,
  },
  {
    id: "superadmin",
    title: "Super Admin Portal",
    subtitle: "Agency Management",
    routePath: "/login/superadmin",
    dashboardPath: "/admin/superadmin",
    roleScope: "Locked to Super Admin oversight (/admin/superadmin).",
    permissionsSummary:
      "Approve new staff, set Care Plan prices, update website content, review audit logs, and oversee agency rules.",
    accentClass: "bg-[#F7F0E4] text-[#212E61] border-[#CEA663]/50",
    icon: ShieldCheck,
  },
  {
    id: "hm",
    title: "Academy Head Master Portal",
    subtitle: "VACS Training Academy Oversight",
    routePath: "/login/head-master",
    dashboardPath: "/admin/hm",
    roleScope: "Locked to Academy Head Master (/admin/hm).",
    permissionsSummary:
      "Oversee student rosters, daily chapter pacing (1/day, 5/day, or unlimited), grades, tuition, and quick help contacts.",
    accentClass: "bg-[#F7F0E4] text-[#86602B] border-[#CEA663]/60",
    icon: GraduationCap,
  },
  {
    id: "creator",
    title: "Content Creator Portal",
    subtitle: "View-Only E-Academy Partner Metrics & Statements",
    routePath: "/login/creator",
    dashboardPath: "/portal/creator",
    roleScope: "Locked to Content Creator Partners (/portal/creator). Read-only except username & password.",
    permissionsSummary:
      "View aggregated cohort tuition earnings (8% / 15%), 15-day gate progress, payout statements, and campaign brand kit.",
    accentClass: "bg-[#EEF6F6] text-[#212E61] border-[#A3C7CF]/60",
    icon: Lock,
  },
];

export default function PortalDirectoryPage() {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://visitingangels.com.ng";

  const handleCopyLink = async (portal: PortalCardInfo) => {
    const fullUrl = `${origin}${portal.routePath}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(portal.id);
      setTimeout(() => setCopiedId((prev) => (prev === portal.id ? null : prev)), 2500);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <MainLayout>
      <SEOHead
        title="VACS Role Portals Directory | Caregiver, RN, Coordinator, Admin & Client"
        description="Isolated username and password portals for VACS Caregivers, RN Supervisors, Branch Coordinators, Super Admins, and Client Families."
      />
      <div className="pt-20 sm:pt-24 lg:pt-32 pb-20 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto space-y-10 font-sans">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#86602B]">
            <Lock size={14} />
            <span>VACS Team Sign-In Links</span>
          </p>
          <h1 className="text-[clamp(1.85rem,3.6vw,2.75rem)] font-extrabold text-[#212E61] tracking-tight break-words">
            Choose Your VACS Portal
          </h1>
          <p className="text-sm sm:text-base text-[#667085] leading-relaxed">
            Use Unified Staff Login to jump straight to your role dashboard, or pick your dedicated portal link below.
          </p>
        </div>

        {/* Unified Staff Login Card */}
        <div className="bg-[#212E61] text-white rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5 shadow-sm">
          <div className="space-y-1.5 min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-[#CEA663]">
              Recommended for All Staff
            </p>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
              Staff Login (Auto-Routes by Role)
            </h2>
            <p className="text-sm text-[#E6EAF0]/90 max-w-2xl">
              Sign in once with your VACS email or username. We route you directly to your Caregiver, RN, HR, Coordinator, or Super Admin workspace.
            </p>
          </div>
          <Link to="/staff-login" className="shrink-0">
            <Button variant="gold" size="lg" className="rounded-xl gap-2">
              <span>Open Staff Login</span>
              <ArrowRight size={17} />
            </Button>
          </Link>
        </div>

        {/* 4 Core Dedicated Portal Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {PORTALS.map((portal) => {
            const Icon = portal.icon;
            const fullUrl = `${origin}${portal.routePath}`;
            const isCopied = copiedId === portal.id;

            return (
              <div
                key={portal.id}
                className="bg-white border border-[#E6EAF0] rounded-2xl p-6 flex flex-col justify-between gap-5 shadow-sm hover:border-[#212E61]/40 transition-colors min-w-0"
              >
                <div className="space-y-4 min-w-0">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-xl bg-[#212E61] text-white flex items-center justify-center shrink-0">
                      <Icon size={22} />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-lg font-bold text-[#212E61] break-words">
                        {portal.title}
                      </h2>
                      <p className="text-xs font-semibold text-[#667085]">
                        {portal.subtitle}
                      </p>
                    </div>
                  </div>

                  <p className="text-sm text-[#667085] leading-relaxed">
                    {portal.permissionsSummary}
                  </p>

                  <div className={`p-3 rounded-xl border text-xs font-semibold ${portal.accentClass}`}>
                    {portal.roleScope}
                  </div>

                  {/* Dedicated Link Box */}
                  <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#667085]">
                        Dedicated Portal Link
                      </p>
                      <p className="text-xs font-mono font-semibold text-[#212E61] truncate">
                        {fullUrl}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyLink(portal)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-white border border-[#E6EAF0] text-xs font-semibold text-[#212E61] hover:bg-[#EEF6F6] cursor-pointer shrink-0"
                    >
                      {isCopied ? (
                        <>
                          <Check size={14} className="text-[#065F46]" />
                          <span className="text-[#065F46]">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy size={14} />
                          <span>Copy Link</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <Link to={portal.routePath} className="block">
                  <Button className="w-full rounded-xl justify-between px-4">
                    <span>Open {portal.title}</span>
                    <ArrowRight size={16} />
                  </Button>
                </Link>
              </div>
            );
          })}
        </div>

        {/* Student, Client & Enrollment Secondary Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 flex flex-col justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-[#EEF6F6] text-[#212E61] flex items-center justify-center shrink-0">
                <GraduationCap size={20} />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#212E61]">
                  E-Academy Student Portal
                </h3>
                <p className="text-sm text-[#667085] mt-0.5">
                  Open your 4-level caregiving lessons, Skills Lab, Nurse Eunice practice, and certificates.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to="/login/student">
                <Button className="rounded-xl">Student Sign In</Button>
              </Link>
              <Link to="/dashboard/academy">
                <Button variant="outline" className="rounded-xl">Enroll</Button>
              </Link>
            </div>
          </div>

          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 flex flex-col justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-[#F7F0E4] text-[#86602B] flex items-center justify-center shrink-0">
                <Heart size={20} />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#212E61]">
                  Client &amp; Family Portal
                </h3>
                <p className="text-sm text-[#667085] mt-0.5">
                  View loved one care updates, invoices, and RN supervision reports.
                </p>
              </div>
            </div>
            <Link to="/client-login" className="shrink-0">
              <Button variant="gold" className="rounded-xl">
                Client Sign In
              </Button>
            </Link>
          </div>

          <div className="bg-[#212E61] text-white rounded-2xl p-6 flex flex-col justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-white/10 text-[#CEA663] flex items-center justify-center shrink-0">
                <UserPlus size={20} />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-white">
                  New Care Request or Job?
                </h3>
                <p className="text-sm text-[#E6EAF0]/80 mt-0.5">
                  Apply for Caregiver or RN roles, or start a client care assessment.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Link to="/careers">
                <Button
                  variant="gold"
                  size="sm"
                  className="rounded-xl"
                >
                  Go to Careers
                </Button>
              </Link>
              <Link to="/enroll">
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-xl border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white"
                >
                  Client Signup
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
