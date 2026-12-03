import React, { useState } from "react";
import { Link } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import { Button } from "../../components/ui/Button";
import {
  ArrowRight,
  Building2,
  Check,
  Copy,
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
  roleScope: string;
  permissionsSummary: string;
  accentClass: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}

const PORTALS: PortalCardInfo[] = [
  {
    id: "caregiver",
    title: "Caregiver Portal (SCA / HCA)",
    subtitle: "Field Staff Workspace",
    routePath: "/login/caregiver",
    roleScope: "Locked strictly to Caregivers (SCA / HCA). No admin or supervisor switching.",
    permissionsSummary:
      "Clock in/out in Nigeria time (WAT), log Daily Care Activities & Wellness Readings, complete Shift Handovers, study VACS Academy courses, and manage your Profile & KYC.",
    accentClass: "bg-[#E0F2FE] text-[#0F4C5C] border-[#BAE6FD]",
    icon: UserCheck,
  },
  {
    id: "rn",
    title: "RN Supervisor Portal",
    subtitle: "Care Quality & Log Oversight",
    routePath: "/login/rn-supervisor",
    roleScope: "Locked to Registered Nurse Supervisors. Cannot trigger Super Admin broadcasts.",
    permissionsSummary:
      "Review Care Logs and flagged Wellness Readings, verify caregiver KYC & Guarantors, manage client daily routines, and sign off shift handovers.",
    accentClass: "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]",
    icon: Stethoscope,
  },
  {
    id: "coordinator",
    title: "Branch Coordinator Portal",
    subtitle: "Regional Operations & Dispatch",
    routePath: "/login/coordinator",
    roleScope: "Scoped to assigned regional branch (e.g., Owerri or Lagos). No Super Admin system privileges.",
    permissionsSummary:
      "Coordinate branch dispatch, shift coverage, client visit assignments, local staff readiness, and branch onboarding reviews.",
    accentClass: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
    icon: Building2,
  },
  {
    id: "superadmin",
    title: "Super Admin Portal",
    subtitle: "Agency-Wide Oversight & Governance",
    routePath: "/login/superadmin",
    roleScope: "Exclusive Super Admin command deck with Demo Audit Switcher.",
    permissionsSummary:
      "Approve or reject staff enrollments, trigger the Emergency Notification System, manage VACS CMS & permissions, and inspect system-wide audits.",
    accentClass: "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]",
    icon: ShieldCheck,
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
      <div className="pt-28 pb-20 px-4 sm:px-6 max-w-6xl mx-auto space-y-10 font-sans">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#E0F2FE] text-[#0F4C5C] border border-[#BAE6FD] text-xs font-semibold">
            <Lock size={14} />
            <span>Dedicated Role-Locked VACS Portals</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-[#1E293B] tracking-tight">
            Choose Your Visiting Angels Portal
          </h1>
          <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
            Each VACS role uses its own dedicated sign-in link with Username and Password authentication. Select your portal below or copy the direct link for your team.
          </p>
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
                className="bg-white border border-[#E2E8F0] rounded-2xl p-6 flex flex-col justify-between gap-5 shadow-sm hover:border-[#0F4C5C] transition-colors min-w-0"
              >
                <div className="space-y-4 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-[#0F4C5C] text-white flex items-center justify-center shrink-0">
                        <Icon size={22} />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-lg font-bold text-[#1E293B] break-words">
                          {portal.title}
                        </h2>
                        <p className="text-xs font-semibold text-[#475569]">
                          {portal.subtitle}
                        </p>
                      </div>
                    </div>
                  </div>

                  <p className="text-sm text-[#475569] leading-relaxed">
                    {portal.permissionsSummary}
                  </p>

                  <div className={`p-3 rounded-xl border text-xs font-semibold ${portal.accentClass}`}>
                    {portal.roleScope}
                  </div>

                  {/* Dedicated Link Box */}
                  <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] font-semibold text-[#475569]">
                        Dedicated Portal Link
                      </p>
                      <p className="text-xs font-mono font-semibold text-[#0F4C5C] truncate">
                        {fullUrl}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyLink(portal)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-white border border-[#E2E8F0] text-xs font-semibold text-[#1E293B] hover:bg-slate-100 cursor-pointer shrink-0"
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
                  <Button className="w-full h-11 rounded-xl text-sm font-semibold justify-between px-4">
                    <span>Open {portal.title}</span>
                    <ArrowRight size={16} />
                  </Button>
                </Link>
              </div>
            );
          })}
        </div>

        {/* Client & Enrollment Secondary Strip */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center shrink-0">
                <Heart size={20} />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#1E293B]">
                  Client &amp; Family Portal
                </h3>
                <p className="text-sm text-[#475569] mt-0.5">
                  View loved one care updates, invoices, and RN supervision reports.
                </p>
              </div>
            </div>
            <Link to="/client-login" className="shrink-0">
              <Button variant="outline" className="h-11 px-5 rounded-xl text-xs font-semibold">
                Client Sign In
              </Button>
            </Link>
          </div>

          <div className="bg-[#0F4C5C] text-white rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-white/15 text-white flex items-center justify-center shrink-0">
                <UserPlus size={20} />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-white">
                  Applying as a Caregiver or Staff? Visit Careers
                </h3>
                <p className="text-sm text-teal-100 mt-0.5">
                  Apply for HCA, SCA, RN Supervisor, or Coordinator roles, or enroll a loved one for care.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Link to="/careers">
                <Button className="h-11 px-5 rounded-xl bg-white text-[#0F4C5C] hover:bg-slate-100 text-xs font-semibold">
                  Go to Careers
                </Button>
              </Link>
              <Link to="/enroll">
                <Button variant="outline" className="h-11 px-5 rounded-xl border-white/40 text-white hover:bg-white/10 text-xs font-semibold">
                  Enroll a Client
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
