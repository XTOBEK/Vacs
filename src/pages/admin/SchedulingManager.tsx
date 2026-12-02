import React, { useState, useEffect } from "react";
import { db, handleFirestoreError, OperationType } from "../../lib/firebase";
import { 
  collection, 
  onSnapshot, 
  addDoc, 
  doc,
  updateDoc,
  query, 
  where, 
  getDocs,
  Timestamp 
} from "firebase/firestore";
import { Button } from "../../components/ui/Button";
import { Calendar, Clock, User, ShieldAlert, CheckCircle2, ChevronRight, Plus } from "lucide-react";
import { cn } from "../../lib/utils";
import {
  formatWatDate,
  formatWatScheduleSlot,
  formatWatTime,
} from "../../lib/nigeriaTime";

export default function SchedulingManager() {
  const [shifts, setShifts] = useState<any[]>([]);
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAssigning, setIsAssigning] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  
  // Form State
  const [selectedCaregiver, setSelectedCaregiver] = useState("");
  const [selectedClient, setSelectedClient] = useState("");
  const [shiftDate, setShiftDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");

  useEffect(() => {
    const unsubShifts = onSnapshot(collection(db, "shifts"), (snapshot) => {
      setShifts(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    }, (err) => {
      console.warn("Shifts error:", err.message);
      setLoading(false);
    });

    let userClients: any[] = [];
    let intakeClients: any[] = [];

    const mergeClients = () => {
      const seen = new Set<string>();
      const merged: any[] = [];
      [...userClients, ...intakeClients].forEach(c => {
        const key = c.uid || c.id;
        if (!seen.has(key)) {
          seen.add(key);
          merged.push({ ...c, id: key });
        }
      });
      setClients(merged);
    };

    const unsubUsers = onSnapshot(collection(db, "users"), (snapshot) => {
      const data = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      setCaregivers(data.filter((u: any) => u.role === "CAREGIVER" || u.role === "RN"));
      userClients = data.filter((u: any) => u.role === "CLIENT");
      mergeClients();
    }, (err) => {
      console.warn("Users scheduling error:", err.message);
    });

    const unsubClients = onSnapshot(collection(db, "clients"), (snapshot) => {
      intakeClients = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      mergeClients();
    }, (err) => {
      console.warn("Clients scheduling error:", err.message);
    });

    return () => {
      unsubShifts();
      unsubUsers();
      unsubClients();
    };
  }, []);

  const handleCreateShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!selectedCaregiver || !selectedClient || !shiftDate || !startTime || !endTime) {
      setFeedback({ type: 'error', text: "Please fill all fields to schedule the visit." });
      return;
    }

    setIsAssigning(true);
    try {
      const startDT = new Date(`${shiftDate}T${startTime}`);
      const endDT = new Date(`${shiftDate}T${endTime}`);

      if (endDT <= startDT) {
        throw new Error("The end time must be after the start time.");
      }

      const caregiverShifts = shifts.filter(s => s.caregiverId === selectedCaregiver && s.status !== "CANCELLED");
      const hasConflict = caregiverShifts.some(s => {
        const sStart = new Date(s.startTime);
        const sEnd = new Date(s.endTime);
        return (startDT >= sStart && startDT < sEnd) || (endDT > sStart && endDT <= sEnd);
      });

      if (hasConflict) {
        throw new Error("This caregiver already has another visit scheduled for this time.");
      }

      const cgObj = caregivers.find(c => c.id === selectedCaregiver);
      const clObj = clients.find(c => c.id === selectedClient);

      const shiftData = {
        caregiverId: selectedCaregiver,
        caregiverName: cgObj?.fullName || cgObj?.full_name || "Caregiver",
        clientId: selectedClient,
        clientName: clObj?.fullName || clObj?.full_name || "Client",
        branchId: cgObj?.branchId || clObj?.branchId || "owerri",
        startTime: startDT.toISOString(),
        endTime: endDT.toISOString(),
        status: "SCHEDULED",
        createdAt: new Date().toISOString(),
        assignedBy: "ADMIN_SYSTEM"
      };

      await addDoc(collection(db, "shifts"), shiftData);

      await addDoc(collection(db, "notifications"), {
        userId: selectedCaregiver,
        branchId: shiftData.branchId,
        type: "SHIFT_ASSIGNED",
        title: "New Visit Scheduled",
        text: `Care visit with ${shiftData.clientName} on ${shiftDate} at ${formatWatScheduleSlot(startTime, true)}.`,
        message: `Care visit with ${shiftData.clientName} on ${shiftDate} at ${formatWatScheduleSlot(startTime, true)}.`,
        createdAt: new Date().toISOString(),
        read: false
      });

      await addDoc(collection(db, "notifications"), {
        userId: selectedClient,
        branchId: shiftData.branchId,
        type: "SHIFT_SCHEDULED",
        title: "Caregiver Visit Confirmed",
        text: `${shiftData.caregiverName} is scheduled to visit you on ${shiftDate} at ${formatWatScheduleSlot(startTime, true)}.`,
        message: `${shiftData.caregiverName} is scheduled to visit you on ${shiftDate} at ${formatWatScheduleSlot(startTime, true)}.`,
        createdAt: new Date().toISOString(),
        read: false
      });

      setFeedback({ type: 'success', text: "Visit scheduled and notifications sent." });
      setSelectedCaregiver("");
      setSelectedClient("");
      setShiftDate("");
      setStartTime("");
      setEndTime("");
    } catch (error: any) {
      setFeedback({ type: 'error', text: error.message || "Could not create shift." });
    } finally {
      setIsAssigning(false);
    }
  };

  const handleUpdateShiftStatus = async (shiftId: string, status: string) => {
    try {
      await updateDoc(doc(db, "shifts", shiftId), { status, updatedAt: new Date().toISOString() });
      setFeedback({ type: 'success', text: `Visit marked as ${status.toLowerCase()}.` });
    } catch (err) {
      console.error(err);
      setFeedback({ type: 'error', text: "Could not update visit status." });
    }
  };

  return (
    <div className="space-y-12 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="bg-[#0B1D45] rounded-[3rem] p-10 text-white relative overflow-hidden shadow-2xl border border-white/5">
         <div className="relative z-10">
            <div className="flex items-center gap-3 mb-6">
                <div className="w-12 h-12 bg-[#C5A069] rounded-2xl flex items-center justify-center text-[#0B1D45] shadow-lg shadow-[#C5A069]/20">
                    <Calendar size={24} />
                </div>
                <div>
                   <h3 className="text-2xl font-black tracking-tighter uppercase italic">Scheduling & Care Management</h3>
                   <p className="text-slate-500 text-[10px] font-black uppercase tracking-widest mt-1">Caregiver Schedule Registry</p>
                </div>
            </div>
            <p className="text-slate-400 text-sm max-w-xl font-medium leading-relaxed italic">
               Plan and manage caregiver schedules here. The system prevents double-booking and ensures care standards are met for every family.
            </p>
         </div>
         <Calendar size={200} className="absolute -bottom-10 -right-10 text-white/5 rotate-12" />
      </div>

      <div className="grid lg:grid-cols-3 gap-10">
         {/* Assignment Form */}
         <div className="lg:col-span-1 bg-white p-8 md:p-10 rounded-[3rem] border border-slate-200 shadow-sm space-y-8">
            <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest italic">Schedule a New Visit</h4>
            <form onSubmit={handleCreateShift} className="space-y-6">
               <div className="space-y-2">
                  <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 ml-1">Caregiver</label>
                  <select 
                    value={selectedCaregiver} 
                    onChange={(e) => setSelectedCaregiver(e.target.value)}
                    className="w-full h-14 bg-slate-50 border border-slate-100 rounded-2xl px-6 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-[#C5A069] outline-none transition-all"
                  >
                     <option value="">Select Caregiver...</option>
                     {caregivers.map(c => (
                       <option key={c.id} value={c.id}>{c.fullName || c.full_name} ({c.role})</option>
                     ))}
                  </select>
               </div>

               <div className="space-y-2">
                  <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 ml-1">Client / Loved One</label>
                  <select 
                    value={selectedClient} 
                    onChange={(e) => setSelectedClient(e.target.value)}
                    className="w-full h-14 bg-slate-50 border border-slate-100 rounded-2xl px-6 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-[#C5A069] outline-none transition-all"
                  >
                     <option value="">Select Client...</option>
                     {clients.map(c => (
                       <option key={c.id} value={c.id}>{c.fullName || c.full_name}</option>
                     ))}
                  </select>
               </div>

               <div className="space-y-2">
                  <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 ml-1">Visit Date</label>
                  <input 
                    type="date" 
                    value={shiftDate}
                    onChange={(e) => setShiftDate(e.target.value)}
                    className="w-full h-14 bg-slate-50 border border-slate-100 rounded-2xl px-6 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-[#C5A069] outline-none transition-all"
                  />
               </div>

               <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                     <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 ml-1">Start Time</label>
                     <input 
                        type="time" 
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        className="w-full h-14 bg-slate-50 border border-slate-100 rounded-2xl px-6 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-[#C5A069] outline-none transition-all"
                     />
                  </div>
                  <div className="space-y-2">
                     <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 ml-1">End Time</label>
                     <input 
                        type="time" 
                        value={endTime}
                        onChange={(e) => setEndTime(e.target.value)}
                        className="w-full h-14 bg-slate-50 border border-slate-100 rounded-2xl px-6 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-[#C5A069] outline-none transition-all"
                     />
                  </div>
               </div>

               {feedback && (
                 <div className={cn("p-3 rounded-xl text-xs font-bold", feedback.type === 'success' ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700")}>
                   {feedback.text}
                 </div>
               )}

               <Button 
                type="submit" 
                disabled={isAssigning}
                className="w-full h-16 rounded-full bg-[#0B1D45] text-white border-none text-[10px] font-black uppercase tracking-widest gap-3 shadow-xl hover:bg-[#1a2e5a] transition-all"
               >
                  {isAssigning ? "Scheduling visit..." : "Confirm Schedule"}
               </Button>
            </form>
         </div>

         {/* Active Shift Ledger */}
         <div className="lg:col-span-2 bg-white p-8 md:p-10 rounded-[3rem] border border-slate-200 shadow-sm space-y-8">
            <div className="flex items-center justify-between">
               <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest italic">Current Schedule Feed</h4>
               <div className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></div>
                  <span className="text-[9px] font-black uppercase tracking-widest text-emerald-500">Live Feed</span>
               </div>
            </div>

            <div className="space-y-4">
               {loading ? (
                 <div className="py-20 text-center animate-pulse text-[10px] font-black uppercase tracking-widest text-slate-300">Updating schedule...</div>
               ) : shifts.length === 0 ? (
                 <div className="py-20 text-center border-2 border-dashed border-slate-50 rounded-[2rem]">
                    <Clock size={48} className="mx-auto text-slate-100 mb-4" />
                    <p className="text-[10px] font-black text-slate-300 uppercase tracking-widest">No visits scheduled yet.</p>
                 </div>
               ) : (
                 shifts.sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime()).map(shift => (
                   <div key={shift.id} className="p-6 bg-slate-50 border border-slate-100 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-6 group hover:bg-white hover:border-[#C5A069]/30 transition-all">
                      <div className="flex items-center gap-6 w-full md:w-auto">
                         <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center text-[#0B1D45] shadow-sm border border-slate-100 group-hover:bg-[#0B1D45] group-hover:text-white transition-colors">
                            <Clock size={20} />
                         </div>
                         <div className="min-w-0">
                            <p className="text-sm font-black text-slate-900 tracking-tight uppercase italic truncate">
                               {caregivers.find(c => c.id === shift.caregiverId)?.fullName || shift.caregiverName || "Assigned Caregiver"} → {clients.find(c => c.id === shift.clientId)?.fullName || shift.clientName || "Assigned Client"}
                            </p>
                            <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-1">
                               {formatWatDate(shift.startTime)} • {formatWatTime(shift.startTime, false)} - {formatWatTime(shift.endTime, false)}
                            </p>
                         </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                         <span className={cn(
                           "px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border",
                           shift.status === 'SCHEDULED' ? "bg-blue-50 border-blue-100 text-blue-600" :
                           shift.status === 'ONGOING' ? "bg-emerald-50 border-emerald-100 text-emerald-600" :
                           shift.status === 'COMPLETED' ? "bg-emerald-50 border-emerald-200 text-emerald-700" :
                           "bg-slate-100 border-slate-200 text-slate-500"
                         )}>
                            {shift.status}
                         </span>
                         {(shift.status === 'SCHEDULED' || shift.status === 'ONGOING') && (
                           <>
                             <Button onClick={() => handleUpdateShiftStatus(shift.id, 'COMPLETED')} size="sm" className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white border-none text-[9px] font-black uppercase">
                               Complete
                             </Button>
                             <Button onClick={() => handleUpdateShiftStatus(shift.id, 'CANCELLED')} variant="outline" size="sm" className="h-8 px-3 rounded-lg border-rose-200 text-rose-600 hover:bg-rose-50 text-[9px] font-black uppercase">
                               Cancel
                             </Button>
                           </>
                         )}
                      </div>
                   </div>
                 ))
               )}
            </div>
         </div>
      </div>
    </div>
  );
}
