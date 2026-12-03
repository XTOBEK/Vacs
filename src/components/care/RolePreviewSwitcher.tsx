import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Building2, ShieldCheck, Stethoscope, UserCheck, Users } from "lucide-react";
import { cn } from "../../lib/utils";
import {
  DemoCaregiverPersonaKey,
  getActiveDemoCaregiverPersona,
  setActiveDemoCaregiverPersona,
  subscribeDemoCaregiverPersona,
} from "../../lib/autoUsers";

interface RolePreviewSwitcherProps {
  user: any;
  compact?: boolean;
}

export default function RolePreviewSwitcher({
  user,
  compact = false,
}: RolePreviewSwitcherProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [persona, setPersona] = useState<DemoCaregiverPersonaKey>(() =>
    getActiveDemoCaregiverPersona()
  );

  useEffect(() => {
    return subscribeDemoCaregiverPersona(() => {
      setPersona(getActiveDemoCaregiverPersona());
    });
  }, []);

  // STRICT ROLE LOCK: Only verified Super Admins see the Demo Audit Switcher.
  // Caregivers, RN Supervisors, Branch Coordinators, and Clients never see a portal switcher.
  const isSuper =
    user?.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com" ||
    user?.isSuper === true;

  if (!isSuper) return null;

  const isCaregiverActive =
    location.pathname.startsWith("/caregiver") ||
    location.pathname.startsWith("/dashboard");
  const isRnActive =
    location.pathname.startsWith("/rn") ||
    location.pathname.startsWith("/RN");
  const isCoordinatorActive =
    location.pathname.startsWith("/admin") &&
    !location.pathname.startsWith("/superadmin");
  const isSuperActive = location.pathname.startsWith("/superadmin");

  const switchCaregiverPersona = (next: DemoCaregiverPersonaKey) => {
    setActiveDemoCaregiverPersona(next);
    if (!isCaregiverActive) {
      navigate("/caregiver");
    }
  };

  return (
    <div
      className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] max-w-full overflow-x-auto"
      aria-label="Super Admin demo audit switcher"
    >
      <button
        type="button"
        onClick={() => switchCaregiverPersona("CAREGIVER_A")}
        className={cn(
          "inline-flex items-center gap-1.5 px-2.5 py-2 min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0",
          isCaregiverActive && persona === "CAREGIVER_A"
            ? "bg-[#0F4C5C] text-white shadow-sm"
            : "text-[#475569] hover:text-[#1E293B] hover:bg-white"
        )}
      >
        <UserCheck size={14} className="shrink-0" />
        <span>{compact ? "Caregiver A (SCA)" : "Caregiver A — Amaka (SCA)"}</span>
      </button>

      <button
        type="button"
        onClick={() => switchCaregiverPersona("CAREGIVER_B")}
        className={cn(
          "inline-flex items-center gap-1.5 px-2.5 py-2 min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0",
          isCaregiverActive && persona === "CAREGIVER_B"
            ? "bg-[#0F4C5C] text-white shadow-sm"
            : "text-[#475569] hover:text-[#1E293B] hover:bg-white"
        )}
      >
        <Users size={14} className="shrink-0" />
        <span>{compact ? "Caregiver B (HCA)" : "Caregiver B — Chinedu (HCA)"}</span>
      </button>

      <button
        type="button"
        onClick={() => navigate("/rn")}
        className={cn(
          "inline-flex items-center gap-1.5 px-2.5 py-2 min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0",
          isRnActive
            ? "bg-[#0F4C5C] text-white shadow-sm"
            : "text-[#475569] hover:text-[#1E293B] hover:bg-white"
        )}
      >
        <Stethoscope size={14} className="shrink-0" />
        <span>{compact ? "RN" : "RN Supervisor"}</span>
      </button>

      <button
        type="button"
        onClick={() => navigate("/admin")}
        className={cn(
          "inline-flex items-center gap-1.5 px-2.5 py-2 min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0",
          isCoordinatorActive
            ? "bg-[#0F4C5C] text-white shadow-sm"
            : "text-[#475569] hover:text-[#1E293B] hover:bg-white"
        )}
      >
        <Building2 size={14} className="shrink-0" />
        <span>{compact ? "Coordinator" : "Branch Coordinator"}</span>
      </button>

      <button
        type="button"
        onClick={() => navigate("/superadmin")}
        className={cn(
          "inline-flex items-center gap-1.5 px-2.5 py-2 min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0",
          isSuperActive
            ? "bg-[#0F4C5C] text-white shadow-sm"
            : "text-[#475569] hover:text-[#1E293B] hover:bg-white"
        )}
      >
        <ShieldCheck size={14} className="shrink-0" />
        <span>Super Admin</span>
      </button>
    </div>
  );
}
