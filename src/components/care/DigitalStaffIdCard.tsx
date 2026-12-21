import React, { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { formatCaregiverRank } from "../../lib/autoUsers";
import { getApprovedDisplayPhotoUrl } from "../../lib/staffId";
import {
  type IdentityCardRecord,
  STAFF_DESIGNATION_LABELS,
  fetchIdentityCards,
} from "../../lib/identityCardEngine";
import { VacsIdCard } from "../id/VacsIdCard";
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
  const [liveCard, setLiveCard] = useState<IdentityCardRecord | null>(null);
  const [showBack, setShowBack] = useState(false);

  const ownerUid = String(user?.uid || user?.id || "").trim();
  const roleUpper = String(user?.role || "CAREGIVER").toUpperCase();
  const isStudent = roleUpper === "ACADEMY_STUDENT" || roleUpper === "PUBLIC" || roleUpper === "STUDENT";

  useEffect(() => {
    if (!ownerUid) return;
    let active = true;
    fetchIdentityCards({
      cardType: isStudent ? "STUDENT" : "STAFF",
      ownerUid,
      roleHint: roleUpper,
    })
      .then((res) => {
        if (!active) return;
        if (res.ok && res.cards.length > 0) {
          setLiveCard(res.cards[0]);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [ownerUid, isStudent, roleUpper]);

  if (!user) return null;

  const isSuper =
    user.isSuper === true ||
    String(user.email || "").toLowerCase().trim() === "princewill.iwuoha@gmail.com";

  const fallbackCard: IdentityCardRecord = {
    cardId: liveCard?.cardId || `preview-${ownerUid || "pending"}`,
    cardType: isStudent ? "STUDENT" : "STAFF",
    uniqueId:
      user.staffId ||
      user.staff_id ||
      user.studentId ||
      user.student_id ||
      "PENDING-HR-ISSUE",
    ownerUid,
    email: String(user.email || ""),
    fullName: String(user.fullName || user.full_name || "VACS Member"),
    photoUrl: getApprovedDisplayPhotoUrl(user, globalSettings),
    designation: isStudent
      ? `${String(user.programme || user.rank || "HCA")} Training Student`
      : isSuper
      ? "Director / Super Admin"
      : STAFF_DESIGNATION_LABELS[String(user.rank || "").toUpperCase()] ||
        STAFF_DESIGNATION_LABELS[roleUpper] ||
        formatCaregiverRank(user.rank, user.tier),
    department: String(user.department || "Care Services"),
    programme: isStudent ? String(user.programme || user.rank || "HCA") : undefined,
    stateOfAssignment: String(user.assignedState || user.state || (user.branchId === "lagos" ? "Lagos State" : "Imo State")),
    joiningDate: String(user.createdAt || new Date().toISOString()).split("T")[0],
    trainingStartDate: isStudent
      ? String(user.trainingStartDate || user.createdAt || new Date().toISOString()).split("T")[0]
      : undefined,
    status: isStudent ? "IN_PROGRESS" : "PENDING_VERIFICATION",
    verificationToken: user.staffId || user.studentId || ownerUid || "PENDING",
    version: 1,
    createdAtIso: new Date().toISOString(),
    updatedAtIso: new Date().toISOString(),
  };

  const activeCard = liveCard || fallbackCard;

  return (
    <div className={cn("space-y-3 font-sans", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex items-center gap-1.5 bg-[#F7F8FA] border border-[#E6EAF0] p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setShowBack(false)}
            className={cn(
              "px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer",
              !showBack ? "bg-[#212E61] text-white" : "text-[#475569] hover:text-[#212E61]"
            )}
          >
            Front
          </button>
          <button
            type="button"
            onClick={() => setShowBack(true)}
            className={cn(
              "px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer",
              showBack ? "bg-[#212E61] text-white" : "text-[#475569] hover:text-[#212E61]"
            )}
          >
            Back
          </button>
        </div>

        <div className="flex items-center gap-2">
          {!liveCard && (
            <span className="text-[11px] font-semibold text-[#92400E] bg-[#FEF3C7] border border-[#FDE68A] px-2.5 py-1 rounded-lg">
              Waiting for {isStudent ? "Academy" : "HR"} Card Approval
            </span>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E6EAF0] bg-white hover:bg-[#F7F8FA] text-xs font-bold text-[#212E61] cursor-pointer"
          >
            <Printer size={13} /> Print ID
          </button>
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <VacsIdCard
          card={activeCard}
          side={showBack ? "BACK" : "FRONT"}
          scale={0.88}
          showPrintHints={true}
        />
      </div>
    </div>
  );
}
