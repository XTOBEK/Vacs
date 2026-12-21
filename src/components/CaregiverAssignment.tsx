import React, { useState } from 'react';
import { db } from '../lib/firebase';
import { doc, getDoc, updateDoc, addDoc, collection } from "firebase/firestore";
import { Button } from "./ui/Button";
import { getRankDefinition } from "../lib/vacsTypes";
import { evaluateShiftRankEligibility } from "../lib/academyTieredCurriculum";
import { normalizeClientServiceTier } from "../lib/caregiverCapabilities";

interface CaregiverAssignmentProps {
  client: any;
  staffList: any[];
}

export const CaregiverAssignment: React.FC<CaregiverAssignmentProps> = ({ client, staffList }) => {
  const [selectedCaregiver, setSelectedCaregiver] = useState(client.assignedCaregiverId || client.assignedStaffId || "");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const clientTier = normalizeClientServiceTier(client.serviceTier || client.tier) || "TIER_1";
  const clientSpecialty = client.careSpecialty || "GENERAL";

  const selectedStaffObj = staffList.find((s) => (s.uid || s.id) === selectedCaregiver);
  const selectedRankCode = getRankDefinition(
    selectedStaffObj?.requestedRank || selectedStaffObj?.rank || selectedStaffObj?.tier || "PCA"
  ).code;
  const isDownTierCover =
    Boolean(selectedStaffObj) && clientTier === "TIER_1" && selectedRankCode !== "PCA";

  const handleUpdate = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const assignedStaff = staffList.find(s => (s.uid || s.id) === selectedCaregiver);
      if (assignedStaff) {
        const staffRank = assignedStaff.requestedRank || assignedStaff.rank || assignedStaff.tier || "PCA";
        const eligibility = evaluateShiftRankEligibility({
          caregiverRank: staffRank,
          serviceTier: clientTier,
          careSpecialty: clientSpecialty,
        });
        if (!eligibility.eligible) {
          setFeedback({
            type: "error",
            text: eligibility.reason || `Requires ${eligibility.requiredRankLabel}.`,
          });
          setSaving(false);
          return;
        }
      }

      const patch = {
        assignedCaregiverId: selectedCaregiver,
        assignedCaregiverName: assignedStaff?.fullName || "",
        assignedAt: new Date().toISOString()
      };

      let updated = false;
      if (client.id) {
        const clientDocRef = doc(db, "clients", client.id);
        const snap = await getDoc(clientDocRef);
        if (snap.exists()) {
          await updateDoc(clientDocRef, patch);
          updated = true;
        }
      }

      const targetUserId = client.uid || (!updated ? client.id : null);
      if (targetUserId) {
        const userDocRef = doc(db, "users", targetUserId);
        const userSnap = await getDoc(userDocRef);
        if (userSnap.exists()) {
          await updateDoc(userDocRef, { assignedCaregiverId: selectedCaregiver });
          updated = true;
        }
      }

      if (selectedCaregiver) {
        await addDoc(collection(db, "notifications"), {
          userId: selectedCaregiver,
          type: "ASSIGNMENT",
          title: "New Client Assignment",
          message: `You have been assigned to ${client.fullName || client.name || "a client"}.`,
          read: false,
          createdAt: new Date().toISOString()
        });
      }

      setFeedback({
        type: "success",
        text: updated ? "Caregiver assignment saved." : "Caregiver assignment recorded.",
      });
    } catch (error) {
      console.error("Error updating assignment:", error);
      setFeedback({ type: "error", text: "Could not save caregiver assignment." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 p-4 bg-slate-50 rounded-lg">
      <label className="text-xs font-bold uppercase text-slate-500">Assign Caregiver</label>
      <select 
        value={selectedCaregiver} 
        onChange={(e) => setSelectedCaregiver(e.target.value)}
        className="p-2 border border-slate-200 rounded-lg text-sm bg-white"
      >
        <option value="">Select Caregiver</option>
        {staffList.filter(s => s.role === 'CAREGIVER').map(staff => {
          const staffRank = staff.requestedRank || staff.rank || staff.tier || "PCA";
          const check = evaluateShiftRankEligibility({
            caregiverRank: staffRank,
            serviceTier: clientTier,
            careSpecialty: clientSpecialty,
          });
          return (
            <option key={staff.uid || staff.id} value={staff.uid || staff.id} disabled={!check.eligible}>
              {staff.fullName} ({getRankDefinition(staffRank).shortLabel}){!check.eligible ? ` (Requires ${check.requiredRankLabel})` : ""}
            </option>
          );
        })}
      </select>
      {isDownTierCover && (
        <p className="text-[11px] font-semibold text-[#92400E] bg-[#FEF3C7] border border-[#FDE68A] rounded-lg px-2.5 py-1.5">
          Tier 1 cover: Because this client is on Tier 1 (PCA), Manual Wellness entry stays turned off on the caregiver&apos;s dashboard for this client.
        </p>
      )}
      <Button onClick={handleUpdate} disabled={saving} size="sm">
        {saving ? "Saving..." : "Update Assignment"}
      </Button>
      {feedback && (
        <span className={`text-[11px] font-semibold ${feedback.type === "error" ? "text-rose-700" : "text-emerald-700"}`}>
          {feedback.text}
        </span>
      )}
    </div>
  );
};
