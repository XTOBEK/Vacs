import React, { useState } from "react";
import { CheckCircle2, ShieldCheck, UserCheck, X } from "lucide-react";
import { doc, updateDoc } from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { formatCaregiverRank, GuarantorRecord } from "../../lib/autoUsers";
import { logAudit } from "../../lib/audit";
import { useDispatchHubs } from "../../lib/nigeriaLocations";
import { Button } from "../ui/Button";

interface OnboardingModalProps {
  caregiver: any;
  editorUser: any;
  editorRole?: "COORDINATOR" | "RN" | "SUPERADMIN";
  onClose: () => void;
  onSaved?: (msg: string) => void;
}

const emptyGuarantor = (): GuarantorRecord => ({
  fullName: "",
  phone: "",
  relationship: "",
  address: "",
  idVerified: false,
});

export default function OnboardingModal({
  caregiver,
  editorUser,
  editorRole,
  onClose,
  onSaved,
}: OnboardingModalProps) {
  const dispatchHubs = useDispatchHubs();
  const resolvedRole: "COORDINATOR" | "RN" | "SUPERADMIN" =
    editorRole ||
    (editorUser?.isSuper ||
    editorUser?.email?.toLowerCase() === "princewill.iwuoha@gmail.com"
      ? "SUPERADMIN"
      : editorUser?.role === "RN"
      ? "RN"
      : "COORDINATOR");
  const isCoordinator = resolvedRole === "COORDINATOR";
  const canVerifyOnboarding = resolvedRole === "RN" || resolvedRole === "SUPERADMIN";

  const existingGuarantors: GuarantorRecord[] = Array.isArray(caregiver?.guarantors)
    ? caregiver.guarantors
    : [];

  const [fullName, setFullName] = useState(caregiver?.fullName || caregiver?.full_name || "");
  const [phone, setPhone] = useState(caregiver?.phone || "");
  const [address, setAddress] = useState(caregiver?.address || "");
  const [branchId, setBranchId] = useState(caregiver?.branchId || "owerri");
  const [rank, setRank] = useState(
    formatCaregiverRank(caregiver?.rank || "PCA")
  );
  const [dispatchedBy, setDispatchedBy] = useState(
    caregiver?.dispatchedBy || "VACS Central Dispatch: Owerri / RN Supervisor"
  );
  const [kitStatus, setKitStatus] = useState(caregiver?.kitStatus || "PENDING");
  const [verificationStatus, setVerificationStatus] = useState(
    caregiver?.verificationStatus || "PENDING"
  );
  const [guarantorStatus, setGuarantorStatus] = useState(
    caregiver?.guarantorStatus || "PENDING"
  );
  const [idVerified, setIdVerified] = useState(Boolean(caregiver?.idVerified));
  const [g1, setG1] = useState<GuarantorRecord>(
    existingGuarantors[0] ? { ...emptyGuarantor(), ...existingGuarantors[0] } : emptyGuarantor()
  );
  const [g2, setG2] = useState<GuarantorRecord>(
    existingGuarantors[1] ? { ...emptyGuarantor(), ...existingGuarantors[1] } : emptyGuarantor()
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!caregiver) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const targetUid = caregiver.uid || caregiver.id;
    const nowIso = new Date().toISOString();
    const cleanedGuarantors = [g1, g2]
      .filter((g) => g.fullName.trim() || g.phone.trim())
      .map((g) => ({
        fullName: g.fullName.trim(),
        phone: g.phone.trim(),
        relationship: g.relationship.trim(),
        address: g.address.trim(),
        idVerified: Boolean(g.idVerified),
      }));

    try {
      const updatePayload: Record<string, any> = isCoordinator
        ? {
            branchId,
            dispatchedBy: dispatchedBy.trim() || "VACS Central Dispatch: Owerri",
            onboardingUpdatedAt: nowIso,
            onboardingReviewedBy:
              editorUser?.fullName || auth.currentUser?.email || "Branch Coordinator",
          }
        : {
            uid: targetUid,
            fullName: fullName.trim() || caregiver.fullName || "Caregiver",
            email: caregiver.email,
            role: caregiver.role || "CAREGIVER",
            phone: phone.trim(),
            address: address.trim(),
            branchId,
            rank,
            dispatchedBy: dispatchedBy.trim() || "VACS Central Dispatch: Owerri",
            kitStatus,
            kitVerifiedAt: kitStatus === "VERIFIED" ? caregiver.kitVerifiedAt || nowIso : null,
            verificationStatus,
            guarantorStatus,
            idVerified,
            guarantors: cleanedGuarantors,
            onboardingUpdatedAt: nowIso,
            onboardingReviewedBy:
              editorUser?.fullName || auth.currentUser?.email || "RN / Super Admin",
          };

      await updateDoc(doc(db, "users", targetUid), updatePayload);

      await logAudit(
        editorUser?.email || auth.currentUser?.email || "supervisor",
        isCoordinator ? "COORDINATOR_DISPATCH_UPDATED" : "CAREGIVER_ONBOARDING_UPDATED",
        isCoordinator
          ? `Updated dispatch assignment (${branchId}) for ${caregiver.fullName || caregiver.email}`
          : `Updated onboarding & guarantor status (${guarantorStatus}) for ${fullName || caregiver.email}`,
        branchId
      );

      if (onSaved) {
        onSaved(
          isCoordinator
            ? `Saved dispatch details for ${caregiver.fullName || caregiver.email}.`
            : `Saved onboarding & guarantor records for ${fullName || caregiver.email}.`
        );
      }
      onClose();
    } catch (err: any) {
      setError(err?.message || "Could not update caregiver onboarding profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-[#263044]/60 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-xl border border-[#E6EAF0] overflow-hidden my-6">
        <div className="bg-[#212E61] text-white p-5 sm:p-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-white/15 border border-white/20 text-white flex items-center justify-center shrink-0">
              <UserCheck size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-bold tracking-tight truncate">
                {isCoordinator ? "Caregiver Dispatch & Status" : "Caregiver Onboarding & Guarantors"}
              </h3>
              <p className="text-xs font-medium text-[#A3C7CF] truncate">
                {caregiver.email} •{" "}
                {isCoordinator
                  ? "Branch Coordinator: Dispatch Only (Verification Read-Only)"
                  : "Editable by RN Supervisor & Super Admin"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl hover:bg-white/10 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            aria-label="Close onboarding modal"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 sm:p-6 space-y-5 max-h-[78vh] overflow-y-auto">
          {error && (
            <div className="p-3.5 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold">
              {error}
            </div>
          )}

          {isCoordinator && (
            <div className="p-3.5 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] text-xs font-semibold">
              Branch Coordinator view: You can assign branch and dispatch details. Only RN Supervisors or Super Admin can verify Guarantors, Care Kits, or IDs.
            </div>
          )}

          {/* Core Profile & Dispatch */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                Caregiver Full Name
              </label>
              <input
                type="text"
                disabled={isCoordinator}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044] disabled:opacity-70 focus:outline-none focus:ring-2 focus:ring-[#212E61]/25 focus:border-[#212E61]"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                Caregiver Rank
              </label>
              <select
                disabled={isCoordinator}
                value={rank}
                onChange={(e) => setRank(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044] disabled:opacity-70 focus:outline-none focus:ring-2 focus:ring-[#212E61]/25 focus:border-[#212E61]"
              >
                <option value="Personal Care Assistant (PCA)">Personal Care Assistant (PCA)</option>
                <option value="Home Care Assistant (HCA)">Home Care Assistant (HCA)</option>
                <option value="Senior Care Assistant I (SCA I)">Senior Care Assistant I (SCA I)</option>
                <option value="Senior Care Assistant II (SCA II)">Senior Care Assistant II (SCA II)</option>
              </select>
            </div>
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                Dispatched By
              </label>
              <input
                type="text"
                value={dispatchedBy}
                onChange={(e) => setDispatchedBy(e.target.value)}
                placeholder="VACS Central Dispatch: Owerri"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044] focus:outline-none focus:ring-2 focus:ring-[#212E61]/25 focus:border-[#212E61]"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                Phone Number
              </label>
              <input
                type="text"
                disabled={isCoordinator}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g., +234 803 123 4567"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044] tabular-nums disabled:opacity-70 focus:outline-none focus:ring-2 focus:ring-[#212E61]/25 focus:border-[#212E61]"
              />
            </div>
            <div className="sm:col-span-2 min-w-0">
              <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                Residential Address
              </label>
              <input
                type="text"
                disabled={isCoordinator}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Street, Area, City"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044] disabled:opacity-70 focus:outline-none focus:ring-2 focus:ring-[#212E61]/25 focus:border-[#212E61]"
              />
            </div>
          </div>

          {/* Compliance & Approvals */}
          <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                Guarantors Status
              </label>
              <select
                disabled={!canVerifyOnboarding}
                value={guarantorStatus}
                onChange={(e) => setGuarantorStatus(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs font-semibold text-[#263044] disabled:opacity-70"
              >
                <option value="PENDING">PENDING</option>
                <option value="VERIFIED">VERIFIED</option>
              </select>
            </div>
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                Care Kit Approval
              </label>
              <select
                disabled={!canVerifyOnboarding}
                value={kitStatus}
                onChange={(e) => setKitStatus(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs font-semibold text-[#263044] disabled:opacity-70"
              >
                <option value="VERIFIED">VACS Approved (VERIFIED)</option>
                <option value="MISSING">Pending Inspection</option>
              </select>
            </div>
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                Background Clearance
              </label>
              <select
                disabled={!canVerifyOnboarding}
                value={verificationStatus}
                onChange={(e) => setVerificationStatus(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs font-semibold text-[#263044] disabled:opacity-70"
              >
                <option value="DRAFT">DRAFT</option>
                <option value="VERIFIED">VERIFIED</option>
                <option value="PENDING">PENDING</option>
                <option value="REJECTED">REJECTED</option>
                <option value="BLOCKED">BLOCKED</option>
              </select>
            </div>

            <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#263044] cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canVerifyOnboarding}
                  checked={idVerified}
                  onChange={(e) => setIdVerified(e.target.checked)}
                  className="w-4 h-4 accent-[#212E61] disabled:opacity-60"
                />
                <ShieldCheck size={16} className="text-[#065F46] shrink-0" />
                <span>National ID / Identity Document Verified</span>
              </label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs font-semibold text-[#263044]"
              >
                {dispatchHubs.map((hub) => (
                  <option key={hub.id} value={hub.id}>
                    {hub.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Guarantor 1 & Guarantor 2 */}
          {[
            { title: "Guarantor 1", data: g1, setter: setG1 },
            { title: "Guarantor 2", data: g2, setter: setG2 },
          ].map((item) => (
            <div
              key={item.title}
              className="p-4 rounded-xl border border-[#E6EAF0] space-y-3 bg-white"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#263044]">
                  {item.title}
                </h4>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#065F46] cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canVerifyOnboarding}
                    checked={item.data.idVerified}
                    onChange={(e) =>
                      item.setter({ ...item.data, idVerified: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#065F46] disabled:opacity-60"
                  />
                  ID Verified
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  disabled={!canVerifyOnboarding}
                  placeholder="Guarantor Full Name"
                  value={item.data.fullName}
                  onChange={(e) =>
                    item.setter({ ...item.data, fullName: e.target.value })
                  }
                  className="h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044] disabled:opacity-70"
                />
                <input
                  type="text"
                  disabled={!canVerifyOnboarding}
                  placeholder="Phone Number"
                  value={item.data.phone}
                  onChange={(e) =>
                    item.setter({ ...item.data, phone: e.target.value })
                  }
                  className="h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044] tabular-nums disabled:opacity-70"
                />
                <input
                  type="text"
                  disabled={!canVerifyOnboarding}
                  placeholder="Relationship (e.g., Family Head)"
                  value={item.data.relationship}
                  onChange={(e) =>
                    item.setter({ ...item.data, relationship: e.target.value })
                  }
                  className="h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044] disabled:opacity-70"
                />
                <input
                  type="text"
                  disabled={!canVerifyOnboarding}
                  placeholder="Residential Address"
                  value={item.data.address}
                  onChange={(e) =>
                    item.setter({ ...item.data, address: e.target.value })
                  }
                  className="h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044] disabled:opacity-70"
                />
              </div>
            </div>
          ))}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-[#E6EAF0]">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="rounded-xl px-5 h-11 text-sm font-semibold border-[#E6EAF0]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="rounded-xl px-6 h-11 text-sm font-semibold bg-[#212E61] hover:bg-[#1A2550] text-white border-none gap-2"
            >
              <CheckCircle2 size={16} />
              {saving
                ? "Saving..."
                : isCoordinator
                ? "Save Dispatch Update"
                : "Save Onboarding Record"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
