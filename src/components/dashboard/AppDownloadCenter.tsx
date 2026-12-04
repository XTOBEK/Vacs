import React from "react";
import {
  Download,
  Lock,
  Smartphone,
  FileBadge,
  ShieldAlert,
  Clock,
  ExternalLink,
} from "lucide-react";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";

interface DownloadCenterProps {
  role: "admin" | "rn" | "caregiver" | "client";
  userData?: {
    tenure_days?: number;
    kit_status?: "VERIFIED" | "PENDING" | "MISSING";
    payment_status?: "PAID" | "UNPAID";
    role?: string;
  };
}

export default function AppDownloadCenter({ role, userData }: DownloadCenterProps) {
  const hasMetTenure = (userData?.tenure_days || 0) >= 180;
  const isKitVerified = userData?.kit_status === "VERIFIED";
  const isPaid = userData?.payment_status === "PAID";

  return (
    <div className="bg-white rounded-2xl border border-[#E6EAF0] shadow-xs overflow-hidden font-sans">
      <div className="p-6 sm:p-8 border-b border-[#E6EAF0] bg-[#F7F8FA]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#86602B] mb-1 block">
              VACS Apps &amp; Guides
            </span>
            <h3 className="text-2xl font-bold text-[#212E61] tracking-tight">
              Apps &amp; Documents
            </h3>
          </div>
          <div className="flex items-center gap-2.5 px-4 py-2.5 bg-white rounded-xl border border-[#E6EAF0] shadow-xs">
            <div className="w-2 h-2 rounded-full bg-emerald-500" />
            <span className="text-xs font-semibold text-[#667085]">Access Level:</span>
            <span className="text-xs font-bold uppercase text-[#212E61]">{role}</span>
          </div>
        </div>
      </div>

      <div className="p-6 sm:p-8 grid md:grid-cols-2 lg:grid-cols-3 gap-6">
        <DownloadCard
          icon={<Smartphone size={28} />}
          title="VACS Field Mobile"
          version="v2.8.4"
          description="Use this app to clock in and out on visits. It confirms your arrival time and place."
          type="Core App"
          status="Ready"
        />

        {role === "caregiver" && (
          <>
            <CertificationCard
              title="Tier 1 (HCA) Certificate"
              isGlobal={false}
              isLocked={!isKitVerified}
              reason={!isKitVerified ? "Care Kit Verification Required" : ""}
              details="Starter home care certificate for active VACS caregivers."
            />
            <CertificationCard
              title="Tier 3 (SCA) Certificate"
              isGlobal={true}
              isLocked={!hasMetTenure || !isPaid || !isKitVerified}
              reason={
                !hasMetTenure
                  ? "6 Months Active Service Required"
                  : !isPaid
                    ? "Training Fee Pending"
                    : "Care Kit Verification Required"
              }
              details="Senior Care Assistant certificate for full-time and live-in work."
            />
          </>
        )}

        {role === "rn" && (
          <DownloadCard
            icon={<FileBadge size={28} />}
            title="RN Care Review Guide"
            version="2026.Q2"
            description="Registered Nurse care review standards and daily wellness check steps."
            type="RN Guide"
            status="Active"
          />
        )}

        {role === "admin" && (
          <DownloadCard
            icon={<ShieldAlert size={28} />}
            title="Operations Handbook"
            version="v1.2"
            description="Branch guide for visit scheduling, care plan pricing, and family support."
            type="Coordinator Tools"
            status="Active"
          />
        )}

        <div className="bg-[#212E61] rounded-2xl p-6 sm:p-7 text-white relative overflow-hidden flex flex-col justify-between min-h-[260px]">
          <div className="relative z-10 space-y-3">
            <h4 className="text-xl font-bold tracking-tight">Field Support</h4>
            <p className="text-[#E6EAF0]/90 text-sm leading-relaxed">
              Need help during a visit? Contact our Owerri support desk on +234 806 214 6613.
            </p>
          </div>
          <a
            href="tel:+2348062146613"
            className="w-full min-h-[44px] rounded-xl bg-white text-[#212E61] hover:bg-[#F7F0E4] text-xs font-bold flex items-center justify-center relative z-10 transition-colors duration-150"
          >
            Call Owerri Support
          </a>
          <Clock className="absolute -bottom-8 -right-8 w-40 h-40 text-white/5 -z-0" />
        </div>
      </div>
    </div>
  );
}

function DownloadCard({ icon, title, version, description, type, status }: any) {
  return (
    <div className="p-6 sm:p-7 rounded-2xl border border-[#E6EAF0] bg-white hover:border-[#212E61]/40 hover:shadow-md transition-colors duration-150 group flex flex-col h-full">
      <div className="w-14 h-14 bg-[#EEF6F6] text-[#212E61] rounded-xl flex items-center justify-center mb-6 border border-[#E6EAF0] group-hover:bg-[#212E61] group-hover:text-white transition-colors duration-150">
        {icon}
      </div>
      <div className="flex-1">
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-xs font-semibold text-[#667085]">
            {type} &middot; {version}
          </span>
          <span className="text-xs font-semibold text-[#065F46] bg-[#D1FAE5] px-2.5 py-0.5 rounded-md">
            {status}
          </span>
        </div>
        <h4 className="text-lg font-bold text-[#212E61] mb-2">{title}</h4>
        <p className="text-sm text-[#667085] leading-relaxed mb-6">{description}</p>
      </div>
      <Button className="w-full rounded-xl gap-2">
        <Download size={16} /> Download
      </Button>
    </div>
  );
}

function CertificationCard({ title, isGlobal, isLocked, reason, details }: any) {
  return (
    <div
      className={cn(
        "p-6 sm:p-7 rounded-2xl border relative flex flex-col h-full overflow-hidden",
        isLocked ? "bg-[#F7F8FA] border-[#E6EAF0]" : "bg-white border-[#CEA663] shadow-sm"
      )}
    >
      <div className="flex items-center justify-between mb-6">
        <div
          className={cn(
            "w-12 h-12 rounded-xl flex items-center justify-center",
            isLocked ? "bg-[#E6EAF0] text-[#667085]" : "bg-[#212E61] text-[#CEA663]"
          )}
        >
          {isLocked ? <Lock size={22} /> : <FileBadge size={22} />}
        </div>
        <span
          className={cn(
            "text-xs font-semibold px-2.5 py-1 rounded-md",
            isGlobal ? "bg-[#D1FAE5] text-[#065F46]" : "bg-[#212E61] text-white"
          )}
        >
          {isGlobal ? "Global Cert" : "VACS Only"}
        </span>
      </div>

      <div className="flex-1">
        <h4
          className={cn(
            "text-lg font-bold mb-2",
            isLocked ? "text-[#667085]" : "text-[#212E61]"
          )}
        >
          {title}
        </h4>
        <p className="text-xs font-semibold text-[#667085] mb-1">Certificate Details</p>
        <p className="text-sm text-[#667085] leading-relaxed mb-6">{details}</p>
      </div>

      {isLocked ? (
        <div className="space-y-3">
          <div className="p-3.5 bg-[#FEF3C7] border border-[#FDE68A] rounded-xl flex items-start gap-2.5">
            <ShieldAlert size={16} className="text-[#92400E] shrink-0 mt-0.5" />
            <p className="text-xs font-semibold text-[#92400E] leading-snug">{reason}</p>
          </div>
          <Button
            disabled
            className="w-full rounded-xl bg-[#E6EAF0] text-[#667085] border-none cursor-not-allowed"
          >
            Download Locked
          </Button>
        </div>
      ) : (
        <Button className="w-full rounded-xl">Download Certificate</Button>
      )}

      {isGlobal && !isLocked && (
        <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
          <ExternalLink size={90} />
        </div>
      )}
    </div>
  );
}
