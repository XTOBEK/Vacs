import React from "react";
import { ShieldCheck, Award, QrCode, CheckCircle2, Clock } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { formatCaregiverRank } from "../../lib/autoUsers";
import { generateDeterministicStaffId, getApprovedDisplayPhotoUrl } from "../../lib/staffId";
import { cn } from "../../lib/utils";

interface DigitalStaffIdCardProps {
  user: any;
  globalSettings?: any;
  className?: string;
}

export default function DigitalStaffIdCard({
  user,
  globalSettings,
  className,
}: DigitalStaffIdCardProps) {
  if (!user) return null;

  const staffId =
    user.staffId ||
    user.staff_id ||
    (user.uid || user.id
      ? generateDeterministicStaffId(String(user.uid || user.id), String(user.role || "CAREGIVER"), user.isSuper === true)
      : "ID Pending");
  const fullName = user.fullName || user.full_name || "VACS Professional";
  const role = String(user.role || "CAREGIVER").toUpperCase();
  const rankLabel = formatCaregiverRank(user.rank, user.tier);
  const branchId = String(user.branchId || "Owerri HQ").toUpperCase();
  const avatarUrl = getApprovedDisplayPhotoUrl(user, globalSettings);
  const strikeCount = Number(user.strikeCount ?? user.compliance_strikes ?? 0);
  const accountStatus = String(user.accountStatus || "ACTIVE").toUpperCase();

  const isSuper = user.isSuper === true || user.email?.toLowerCase() === "princewill.iwuoha@gmail.com";
  const roleDisplay = isSuper
    ? "Super Admin & Executive Director"
    : role === "RN"
    ? "Registered Nurse Supervisor (RN)"
    : role === "ADMIN"
    ? "Branch Coordinator"
    : role === "HR"
    ? "HR & Compliance Manager"
    : rankLabel;

  return (
    <div
      className={cn(
        "relative rounded-3xl bg-gradient-to-br from-[#212E61] via-[#1A2550] to-[#0B192C] text-white p-6 sm:p-7 shadow-2xl border-2 border-[#CEA663]/50 overflow-hidden font-sans",
        className
      )}
    >
      {/* Background watermark seal */}
      <div className="absolute -right-10 -bottom-10 w-52 h-52 rounded-full bg-[#CEA663]/10 blur-2xl pointer-events-none" />

      <div className="relative z-10 space-y-5">
        {/* Top Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#CEA663]">
              Visiting Angels Caregivers Solutions®
            </span>
            <h3 className="text-base sm:text-lg font-extrabold tracking-tight text-white">
              Official Digital VACS Staff ID
            </h3>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#CEA663] text-[#212E61] text-[11px] font-extrabold tracking-wide uppercase shrink-0">
            {branchId} Branch
          </span>
        </div>

        {/* Middle Body: Avatar + Details */}
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 pt-1">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-white/10 border-2 border-[#CEA663] flex items-center justify-center font-bold text-3xl overflow-hidden shrink-0 shadow-lg">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={fullName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-[#CEA663]">{fullName[0]}</span>
            )}
          </div>

          <div className="flex-1 min-w-0 text-center sm:text-left space-y-1.5">
            <div>
              <p className="text-xl sm:text-2xl font-bold text-white tracking-tight break-words">
                {fullName}
              </p>
              <p className="text-xs sm:text-sm font-semibold text-[#CEA663]">
                {roleDisplay}
              </p>
            </div>

            <div className="inline-block px-3 py-1 rounded-xl bg-white/10 border border-white/15 text-xs font-mono font-bold text-white tracking-wider">
              {staffId}
            </div>

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1 text-xs text-[#A3C7CF]">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck size={14} className="text-[#CEA663]" />
                {accountStatus === "ACTIVE" ? "Cleared & Active" : accountStatus}
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                <Award size={14} className="text-[#CEA663]" />
                {strikeCount}/3 Notices
              </span>
            </div>
          </div>

          {/* QR Code Verification Box */}
          <div className="hidden lg:flex flex-col items-center justify-center p-2.5 bg-white rounded-2xl shrink-0 shadow-md">
            <QRCodeSVG
              value={`https://visitingangels.com.ng/verify-staff?id=${encodeURIComponent(staffId)}`}
              size={72}
              level="M"
              includeMargin={false}
            />
            <span className="text-[9px] font-extrabold text-[#212E61] mt-1 uppercase tracking-wider">
              Scan to Verify
            </span>
          </div>
        </div>

        {/* Footer info */}
        <div className="pt-3 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#A3C7CF]">
          <p className="flex items-center gap-1">
            <Clock size={13} className="text-[#CEA663]" />
            <span>Timezone: Africa/Lagos (WAT) · Official Staff Credential</span>
          </p>
          <span className="font-semibold text-white">visitingangels.com.ng</span>
        </div>
      </div>
    </div>
  );
}
