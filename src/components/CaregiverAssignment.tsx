import React, { useState } from 'react';
import { db } from '../lib/firebase';
import { doc, getDoc, updateDoc, addDoc, collection } from "firebase/firestore";
import { Button } from "./ui/Button";

interface CaregiverAssignmentProps {
  client: any;
  staffList: any[];
}

export const CaregiverAssignment: React.FC<CaregiverAssignmentProps> = ({ client, staffList }) => {
  const [selectedCaregiver, setSelectedCaregiver] = useState(client.assignedCaregiverId || client.assignedStaffId || "");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleUpdate = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const assignedStaff = staffList.find(s => (s.uid || s.id) === selectedCaregiver);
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

      setFeedback(updated ? "Caregiver assignment saved." : "Caregiver assignment recorded.");
    } catch (error) {
      console.error("Error updating assignment:", error);
      setFeedback("Could not save caregiver assignment.");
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
        {staffList.filter(s => s.role === 'CAREGIVER').map(staff => (
          <option key={staff.uid || staff.id} value={staff.uid || staff.id}>
            {staff.fullName}
          </option>
        ))}
      </select>
      <Button onClick={handleUpdate} disabled={saving} size="sm">
        {saving ? "Saving..." : "Update Assignment"}
      </Button>
      {feedback && (
        <span className="text-[11px] font-semibold text-emerald-700">{feedback}</span>
      )}
    </div>
  );
};
