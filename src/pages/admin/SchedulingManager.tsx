import React, { useState, useEffect } from "react";
import { auth, db } from "../../lib/firebase";
import { 
  collection, 
  onSnapshot, 
  addDoc, 
  doc,
  updateDoc,
} from "firebase/firestore";
import { Button } from "../../components/ui/Button";
import { Calendar, Clock, MapPin, Navigation } from "lucide-react";
import { cn } from "../../lib/utils";
import { GeoFenceMapCard } from "../../components/care/GeoFenceMapCard";
import TransportOperationsPanel from "../../components/admin/TransportOperationsPanel";
import {
  clampGeoFenceRadius,
  resolveClientGeoFence,
  type GeoCoordinates,
} from "../../lib/geofencing";
import {
  formatWatDate,
  formatWatScheduleSlot,
  formatWatTime,
  getWatNowIso,
} from "../../lib/nigeriaTime";
import {
  MIN_SHIFT_REST_GAP_HOURS,
  SERVICE_TIERS,
  ServiceTierId,
  SubsistenceOption,
  deriveShiftFromTier,
  evaluateStaffHrEligibility,
  getRankDefinition,
  isRankEligibleForTier5Surge,
} from "../../lib/vacsTypes";
import {
  AcademyCareSpecialty,
  evaluateShiftRankEligibility,
} from "../../lib/academyTieredCurriculum";
import {
  deriveRecordState,
  getUserAssignedState,
  matchesStateJurisdiction,
} from "../../lib/rbac";

export default function SchedulingManager({
  user,
  isSuper = false,
}: {
  user?: any;
  isSuper?: boolean;
}) {
  const [shifts, setShifts] = useState<any[]>([]);
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAssigning, setIsAssigning] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  
  // Form State
  const [selectedCaregiver, setSelectedCaregiver] = useState("");
  const [selectedClient, setSelectedClient] = useState("");
  const [serviceTier, setServiceTier] = useState<ServiceTierId>("TIER_2");
  const [careSpecialty, setCareSpecialty] = useState<AcademyCareSpecialty>("GENERAL");
  const [tierVariant, setTierVariant] = useState<"MORNING" | "AFTERNOON" | "DAY" | "GRAVEYARD" | "STANDBY" | "SURGE_ACTIVE">("DAY");
  const [isEpisodicLiveIn, setIsEpisodicLiveIn] = useState(false);
  const [rotationDay, setRotationDay] = useState<number>(1);
  const [subsistenceOption, setSubsistenceOption] = useState<SubsistenceOption>("HOUSEHOLD_MEALS");
  const [shiftDate, setShiftDate] = useState("");
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("16:00");
  const [shiftAssignmentRole, setShiftAssignmentRole] = useState<"SINGLE" | "PRIMARY" | "RELIEF">("SINGLE");
  const [reliefCaregiverId, setReliefCaregiverId] = useState("");

  // Client Home Geo-Fence Pinning State
  const [pinClientId, setPinClientId] = useState("");
  const [pinCoords, setPinCoords] = useState<GeoCoordinates>({ lat: 5.4926, lng: 7.0342 });
  const [pinRadiusMeters, setPinRadiusMeters] = useState<number>(150);
  const [pinAddressLabel, setPinAddressLabel] = useState("");
  const [savingPin, setSavingPin] = useState(false);
  const [pinNotice, setPinNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const derivedShift = deriveShiftFromTier(serviceTier, tierVariant);

  const applyTierDefaults = (nextTier: ServiceTierId, nextVariant?: "MORNING" | "AFTERNOON" | "DAY" | "GRAVEYARD" | "STANDBY" | "SURGE_ACTIVE") => {
    const defaultVariant =
      nextVariant ||
      (nextTier === "TIER_1"
        ? "MORNING"
        : nextTier === "TIER_3"
        ? "DAY"
        : nextTier === "TIER_5"
        ? "SURGE_ACTIVE"
        : "DAY");
    setTierVariant(defaultVariant);
    const info = deriveShiftFromTier(nextTier, defaultVariant);
    setStartTime(info.defaultStartTime24);
    setEndTime(info.defaultEndTime24);
    setIsEpisodicLiveIn(info.derivedShiftType === "24-Hour Live-In");
    if (nextTier === "TIER_3" || nextTier === "TIER_4") {
      setShiftAssignmentRole("PRIMARY");
    } else {
      setShiftAssignmentRole("SINGLE");
      setReliefCaregiverId("");
    }
  };

  const isGlobalScope = isSuper || String(user?.role || "").toUpperCase() === "HR";

  useEffect(() => {
    const scopeList = (arr: any[]) =>
      !user || isGlobalScope ? arr : arr.filter((item) => matchesStateJurisdiction(item, user));

    const unsubShifts = onSnapshot(collection(db, "shifts"), (snapshot) => {
      setShifts(scopeList(snapshot.docs.map(d => ({ id: d.id, ...d.data() }))));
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
      setClients(scopeList(merged));
    };

    const unsubUsers = onSnapshot(collection(db, "users"), (snapshot) => {
      const data = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      setCaregivers(scopeList(data.filter((u: any) => u.role === "CAREGIVER" || u.role === "RN")));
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
  }, [user, isGlobalScope]);

  useEffect(() => {
    const activeId = pinClientId || selectedClient || clients[0]?.id || "";
    if (!activeId) return;
    if (!pinClientId) setPinClientId(activeId);
    const targetClient = clients.find((c) => c.id === activeId);
    if (!targetClient) return;
    const resolved = resolveClientGeoFence(targetClient);
    setPinCoords({ lat: resolved.lat, lng: resolved.lng });
    setPinRadiusMeters(resolved.radiusMeters);
    setPinAddressLabel(resolved.addressLabel);
  }, [pinClientId, selectedClient, clients]);

  const handleUseSupervisorGps = () => {
    setPinNotice(null);
    if (!navigator.geolocation) {
      setPinNotice({ type: "error", text: "Location sharing is not supported in this browser." });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPinCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setPinNotice({
          type: "success",
          text: "Home pin moved to your current GPS spot. Tap Save Home Check-In Area to confirm.",
        });
      },
      () => {
        setPinNotice({
          type: "error",
          text: "Could not read your GPS spot. Tap directly on the map instead.",
        });
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
  };

  const handleSaveClientGeoFence = async () => {
    if (!pinClientId) {
      setPinNotice({ type: "error", text: "Choose a client before saving their home pin." });
      return;
    }
    setSavingPin(true);
    setPinNotice(null);
    const nowIso = getWatNowIso();
    const payload = {
      lat: Number(pinCoords.lat),
      lng: Number(pinCoords.lng),
      radiusMeters: clampGeoFenceRadius(pinRadiusMeters),
      addressLabel: pinAddressLabel.trim() || "Verified Client Home",
      updatedAtIso: nowIso,
      updatedAtWat: formatWatTime(nowIso, false),
      updatedBy: auth.currentUser?.email || "Supervisor",
    };

    try {
      let updatedAny = false;
      try {
        await updateDoc(doc(db, "clients", pinClientId), {
          geoFence: payload,
          updatedAt: new Date().toISOString(),
        });
        updatedAny = true;
      } catch {
        // client doc may live in users/{uid} instead of clients/{id}
      }

      if (!updatedAny) {
        await updateDoc(doc(db, "users", pinClientId), {
          geoFence: payload,
        });
      }

      const targetName =
        clients.find((c) => c.id === pinClientId)?.fullName || "Client";
      setPinNotice({
        type: "success",
        text: `Saved ${targetName}'s home check-in area (${payload.radiusMeters} m radius). Caregivers must check in within this zone.`,
      });
    } catch (err: any) {
      setPinNotice({
        type: "error",
        text: err?.message || "Could not save home check-in location.",
      });
    } finally {
      setSavingPin(false);
    }
  };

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
        if (isEpisodicLiveIn || serviceTier === "TIER_3") {
          endDT.setDate(endDT.getDate() + 1);
        } else {
          throw new Error("The end time must be after the start time.");
        }
      }

      const scheduledDurationMinsCheck = Math.round((endDT.getTime() - startDT.getTime()) / 60000);
      if (scheduledDurationMinsCheck > 720) {
        throw new Error(
          `12-Hour Shift Limit: A single shift cannot run more than 12 hours (${Math.round(scheduledDurationMinsCheck / 60)}h requested). Pair a Primary 12-hour shift with a Designated Relief caregiver instead.`
        );
      }

      const cgObj = caregivers.find(c => c.id === selectedCaregiver);
      const clObj = clients.find(c => c.id === selectedClient);
      const cgRank = cgObj?.requestedRank || cgObj?.rank || cgObj?.tier || "PCA";

      if ((serviceTier === "TIER_5" || isEpisodicLiveIn) && !isRankEligibleForTier5Surge(cgRank)) {
        throw new Error(
          `${cgObj?.fullName || "Selected caregiver"} holds ${getRankDefinition(cgRank).shortLabel}. Tier 5 / 24-Hr Live-In shifts require HCA, SCA I, or SCA II.`
        );
      }

      const rankCheck = evaluateShiftRankEligibility({
        caregiverRank: cgRank,
        serviceTier,
        careSpecialty,
      });
      if (!rankCheck.eligible) {
        throw new Error(
          rankCheck.reason ||
            `Rank mismatch: requires ${rankCheck.requiredRankLabel}.`
        );
      }

      const hrCheck = evaluateStaffHrEligibility(cgObj);
      const requiresHrFixedGate =
        shiftAssignmentRole === "PRIMARY" ||
        serviceTier === "TIER_3" ||
        serviceTier === "TIER_4" ||
        serviceTier === "TIER_5" ||
        hrCheck.rankCode !== "PCA";
      if (requiresHrFixedGate && !hrCheck.eligible) {
        throw new Error(
          `HR Eligibility Gate blocked ${cgObj?.fullName || "selected caregiver"}: ${hrCheck.blockers.join(", ")}.`
        );
      }

      if (reliefCaregiverId) {
        if (reliefCaregiverId === selectedCaregiver) {
          throw new Error("Primary caregiver and Designated Relief caregiver must be two different staff members.");
        }
        const reliefObj = caregivers.find((c) => c.id === reliefCaregiverId);
        const reliefHr = evaluateStaffHrEligibility(reliefObj);
        if (!reliefHr.eligible) {
          throw new Error(
            `Designated Relief caregiver (${reliefObj?.fullName || "Staff"}) failed HR Eligibility Gate: ${reliefHr.blockers.join(", ")}.`
          );
        }
      }

      const caregiverShifts = shifts.filter(s => s.caregiverId === selectedCaregiver && s.status !== "CANCELLED");
      const hasConflict = caregiverShifts.some(s => {
        const sStart = new Date(s.startTime);
        const sEnd = new Date(s.endTime);
        return startDT < sEnd && endDT > sStart;
      });

      if (hasConflict) {
        throw new Error("This caregiver already has another visit scheduled for this time.");
      }

      const minGapMs = MIN_SHIFT_REST_GAP_HOURS * 60 * 60 * 1000;
      const fatigueConflict = caregiverShifts.find((s) => {
        const sStart = new Date(s.startTime).getTime();
        const sEnd = new Date(s.endTime).getTime();
        const gapBefore = startDT.getTime() - sEnd;
        const gapAfter = sStart - endDT.getTime();
        return (gapBefore >= 0 && gapBefore < minGapMs) || (gapAfter >= 0 && gapAfter < minGapMs);
      });

      if (fatigueConflict) {
        throw new Error(
          `Rest-gap safety block: Back-to-back double shifts require at least ${MIN_SHIFT_REST_GAP_HOURS} hours of rest between visits. Pair a Designated Relief Caregiver for continuity instead.`
        );
      }

      const reliefObj = reliefCaregiverId ? caregivers.find((c) => c.id === reliefCaregiverId) : null;

      const resolvedFence = resolveClientGeoFence(clObj, {
        branchId: cgObj?.branchId || clObj?.branchId || "owerri",
        location: clObj?.address || "",
      });

      const scheduledDurationMins = Math.round((endDT.getTime() - startDT.getTime()) / 60000);
      const resolvedState =
        deriveRecordState(clObj) ||
        deriveRecordState(cgObj) ||
        (user ? getUserAssignedState(user) : "Imo State");

      const shiftData = {
        caregiverId: selectedCaregiver,
        caregiverName: cgObj?.fullName || cgObj?.full_name || "Caregiver",
        caregiverRank: getRankDefinition(cgRank).shortLabel,
        shiftAssignmentRole,
        reliefCaregiverId: reliefCaregiverId || null,
        reliefCaregiverName: reliefObj ? (reliefObj.fullName || reliefObj.full_name || "Relief Caregiver") : null,
        restGapCheckedHours: MIN_SHIFT_REST_GAP_HOURS,
        clientId: selectedClient,
        clientName: clObj?.fullName || clObj?.full_name || "Client",
        location: clObj?.address || resolvedFence.addressLabel,
        geoFence: resolvedFence,
        state: resolvedState,
        assignedState: resolvedState,
        branchId: cgObj?.branchId || clObj?.branchId || user?.branchId || "owerri",
        serviceTier,
        careSpecialty,
        tierLabel: derivedShift.tierShortLabel,
        tierState: derivedShift.tierState,
        derivedShiftType: derivedShift.derivedShiftType,
        windowLabelWat: derivedShift.windowLabelWat,
        scheduledDurationMins,
        shiftType: derivedShift.derivedShiftType,
        isEpisodicLiveIn,
        rotationDay: isEpisodicLiveIn ? rotationDay : null,
        rotationCycleDays: isEpisodicLiveIn ? 7 : null,
        subsistenceOption: isEpisodicLiveIn ? subsistenceOption : null,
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
        title: isEpisodicLiveIn ? `New Live-In Surge Shift (Day ${rotationDay} of 7)` : "New Visit Scheduled",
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
    <div className="space-y-12">
      <div className="bg-[#212E61] rounded-[3rem] p-10 text-white relative overflow-hidden shadow-2xl border border-white/5">
         <div className="relative z-10">
            <div className="flex items-center gap-3 mb-6">
                <div className="w-12 h-12 bg-[#CEA663] rounded-2xl flex items-center justify-center text-[#212E61] shadow-lg shadow-[#CEA663]/20">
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
                  <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 ml-1">Service Tier</label>
                  <select
                    value={serviceTier}
                    onChange={(e) => {
                      const nextTier = e.target.value as ServiceTierId;
                      setServiceTier(nextTier);
                      applyTierDefaults(nextTier);
                    }}
                    className="w-full h-14 bg-slate-50 border border-slate-100 rounded-2xl px-6 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-[#CEA663] outline-none transition-colors duration-150"
                  >
                     {SERVICE_TIERS.map(t => (
                       <option key={t.id} value={t.id}>{t.name}</option>
                     ))}
                  </select>
               </div>

               <div className="space-y-2">
                  <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 ml-1">Non-Medical Care Specialty Gate</label>
                  <select
                    value={careSpecialty}
                    onChange={(e) => setCareSpecialty(e.target.value as AcademyCareSpecialty)}
                    className="w-full h-12 bg-slate-50 border border-slate-100 rounded-2xl px-5 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-[#CEA663] outline-none"
                  >
                     <option value="GENERAL">General Non-Medical Support (Tier Rank Applies)</option>
                     <option value="DEMENTIA_MEMORY">Dementia &amp; Memory Care (Requires SCA I / II Badge)</option>
                     <option value="BEDBOUND_PALLIATIVE">Bedbound &amp; Palliative Comfort (Requires SCA II Mastery)</option>
                  </select>
               </div>

               {(serviceTier === "TIER_1" || serviceTier === "TIER_3" || serviceTier === "TIER_5") && (
                 <div className="space-y-2">
                   <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 ml-1">
                     {serviceTier === "TIER_5" ? "Tier 5 Call-In State" : "Tier Schedule Window"}
                   </label>
                   <select
                     value={tierVariant}
                     onChange={(e) => applyTierDefaults(serviceTier, e.target.value as any)}
                     className="w-full h-12 bg-slate-50 border border-slate-100 rounded-2xl px-5 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-[#CEA663] outline-none"
                   >
                     {serviceTier === "TIER_1" && (
                       <>
                         <option value="MORNING">Morning Shift (08:00 AM to 02:00 PM WAT)</option>
                         <option value="AFTERNOON">Afternoon Shift (12:00 PM to 06:00 PM WAT)</option>
                       </>
                     )}
                     {serviceTier === "TIER_3" && (
                       <>
                         <option value="DAY">Daytime Shift (08:00 AM to 08:00 PM WAT)</option>
                         <option value="GRAVEYARD">Graveyard Shift (08:00 PM to 08:00 AM WAT)</option>
                       </>
                     )}
                     {serviceTier === "TIER_5" && (
                       <>
                         <option value="SURGE_ACTIVE">Active Call-In Respite (24-Hr Live-In Dispatch)</option>
                         <option value="STANDBY">Standby Retainer Check-In (On-Call Watch)</option>
                       </>
                     )}
                   </select>
                 </div>
               )}

               {(serviceTier === "TIER_3" || serviceTier === "TIER_4") && (
                 <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
                   <div className="space-y-1.5">
                     <label className="text-[9px] font-black uppercase tracking-widest text-slate-500">
                       Continuity Role (Split-Shift Guard)
                     </label>
                     <select
                       value={shiftAssignmentRole === "RELIEF" ? "RELIEF" : "PRIMARY"}
                       onChange={(e) => setShiftAssignmentRole(e.target.value as "SINGLE" | "PRIMARY" | "RELIEF")}
                       className="w-full h-11 bg-white border border-slate-200 rounded-xl px-4 text-xs font-bold text-slate-900 outline-none"
                     >
                       <option value="PRIMARY">Primary Continuity Caregiver</option>
                       <option value="RELIEF">Designated Relief Caregiver (Rest / Day-7 Swap)</option>
                     </select>
                   </div>
                   <div className="space-y-1.5">
                     <label className="text-[9px] font-black uppercase tracking-widest text-slate-500">
                       Paired Relief Caregiver (Optional)
                     </label>
                     <select
                       value={reliefCaregiverId}
                       onChange={(e) => setReliefCaregiverId(e.target.value)}
                       className="w-full h-11 bg-white border border-slate-200 rounded-xl px-4 text-xs font-bold text-slate-900 outline-none"
                     >
                       <option value="">Assign relief caregiver later...</option>
                       {caregivers
                         .filter((c) => c.id !== selectedCaregiver && evaluateStaffHrEligibility(c).eligible)
                         .map((c) => (
                           <option key={c.id} value={c.id}>
                             {c.fullName || c.full_name} ({getRankDefinition(c.requestedRank || c.rank || "PCA").shortLabel})
                           </option>
                         ))}
                     </select>
                   </div>
                   <p className="text-[11px] text-[#475569]">
                     Mandatory {MIN_SHIFT_REST_GAP_HOURS}h rest gap enforced between consecutive shifts for the same caregiver.
                   </p>
                 </div>
               )}

               <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1">
                 <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#1E293B]">
                   <span>{derivedShift.derivedShiftType}</span>
                   <span className="px-2 py-0.5 rounded-md bg-[#EEF6F6] text-[#0F4C5C] border border-[#A3C7CF] text-[11px] font-semibold">
                     {derivedShift.tierState}
                   </span>
                 </div>
                 <p className="text-xs text-[#475569] font-medium">
                   {derivedShift.windowLabelWat}
                 </p>
               </div>

               <div className="space-y-2">
                  <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 ml-1">Caregiver</label>
                  <select 
                    value={selectedCaregiver} 
                    onChange={(e) => setSelectedCaregiver(e.target.value)}
                    className="w-full h-14 bg-slate-50 border border-slate-100 rounded-2xl px-6 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-[#CEA663] outline-none transition-colors duration-150"
                  >
                     <option value="">Select Caregiver...</option>
                     {caregivers.map(c => {
                       const rankCode = c.requestedRank || c.rank || c.tier || "PCA";
                       const surgeBlocked = (serviceTier === "TIER_5" || isEpisodicLiveIn) && !isRankEligibleForTier5Surge(rankCode);
                       const academyEval = evaluateShiftRankEligibility({
                         caregiverRank: rankCode,
                         serviceTier,
                         careSpecialty,
                       });
                       const ineligible = surgeBlocked || !academyEval.eligible;
                       return (
                         <option key={c.id} value={c.id} disabled={ineligible}>
                           {c.fullName || c.full_name} ({getRankDefinition(rankCode).shortLabel}){ineligible ? ` (Requires ${academyEval.requiredRankLabel})` : ""}
                         </option>
                       );
                     })}
                  </select>
                  {serviceTier === "TIER_1" &&
                    selectedCaregiver &&
                    getRankDefinition(
                      caregivers.find((c) => c.id === selectedCaregiver)?.requestedRank ||
                        caregivers.find((c) => c.id === selectedCaregiver)?.rank ||
                        caregivers.find((c) => c.id === selectedCaregiver)?.tier ||
                        "PCA"
                    ).code !== "PCA" && (
                      <p className="text-[11px] font-semibold text-[#92400E] bg-[#FEF3C7] border border-[#FDE68A] rounded-xl px-3 py-2">
                        Flexible Tier 1 cover: Because this visit is Tier 1 (PCA), Manual Wellness entry stays turned off on this caregiver&apos;s dashboard for this client.
                      </p>
                    )}
               </div>

               <div className="space-y-2">
                  <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 ml-1">Client / Loved One</label>
                  <select 
                    value={selectedClient} 
                    onChange={(e) => setSelectedClient(e.target.value)}
                    className="w-full h-14 bg-slate-50 border border-slate-100 rounded-2xl px-6 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-[#CEA663] outline-none transition-colors duration-150"
                  >
                     <option value="">Select Client...</option>
                     {clients.map(c => (
                       <option key={c.id} value={c.id}>{c.fullName || c.full_name}</option>
                     ))}
                  </select>
               </div>

               <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <label className="flex items-center gap-2.5 text-xs font-bold text-slate-900 cursor-pointer">
                     <input
                       type="checkbox"
                       checked={isEpisodicLiveIn}
                       onChange={(e) => setIsEpisodicLiveIn(e.target.checked)}
                       className="w-4 h-4 accent-[#212E61]"
                     />
                     <span>24-Hr Live-In / 7-Day Rotation Shift</span>
                  </label>
                  {isEpisodicLiveIn && (
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-[9px] font-black uppercase text-slate-500 mb-1">Rotation Day (1 to 7)</label>
                        <select
                          value={rotationDay}
                          onChange={(e) => setRotationDay(Number(e.target.value))}
                          className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 text-xs font-bold"
                        >
                          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                            <option key={d} value={d}>
                              Day {d} of 7 {d === 7 ? "(Rotation Due)" : ""}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[9px] font-black uppercase text-slate-500 mb-1">Subsistence</label>
                        <select
                          value={subsistenceOption}
                          onChange={(e) => setSubsistenceOption(e.target.value as SubsistenceOption)}
                          className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 text-xs font-bold"
                        >
                          <option value="HOUSEHOLD_MEALS">3 Meals</option>
                          <option value="FEEDING_ALLOWANCE">₦2,500/day</option>
                        </select>
                      </div>
                    </div>
                  )}
               </div>

               <div className="space-y-2">
                  <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 ml-1">Visit Date</label>
                  <input 
                    type="date" 
                    value={shiftDate}
                    onChange={(e) => setShiftDate(e.target.value)}
                    className="w-full h-14 bg-slate-50 border border-slate-100 rounded-2xl px-6 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-[#CEA663] outline-none transition-colors duration-150"
                  />
               </div>

               <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                     <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 ml-1">Start Time</label>
                     <input 
                        type="time" 
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        className="w-full h-14 bg-slate-50 border border-slate-100 rounded-2xl px-6 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-[#CEA663] outline-none transition-colors duration-150"
                     />
                  </div>
                  <div className="space-y-2">
                     <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 ml-1">End Time</label>
                     <input 
                        type="time" 
                        value={endTime}
                        onChange={(e) => setEndTime(e.target.value)}
                        className="w-full h-14 bg-slate-50 border border-slate-100 rounded-2xl px-6 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-[#CEA663] outline-none transition-colors duration-150"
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
                className="w-full h-16 rounded-full bg-[#212E61] text-white border-none text-[10px] font-black uppercase tracking-widest gap-3 shadow-xl hover:bg-[#1A2550] transition-colors duration-150"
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
                  <div className="w-2 h-2 bg-emerald-500 rounded-full"></div>
                  <span className="text-[9px] font-black uppercase tracking-widest text-emerald-500">Live Feed</span>
               </div>
            </div>

            <div className="space-y-4">
               {loading ? (
                 <div className="py-20 text-center text-xs font-semibold uppercase tracking-widest text-slate-400">Updating schedule...</div>
               ) : shifts.length === 0 ? (
                 <div className="py-20 text-center border-2 border-dashed border-slate-50 rounded-[2rem]">
                    <Clock size={48} className="mx-auto text-slate-100 mb-4" />
                    <p className="text-[10px] font-black text-slate-300 uppercase tracking-widest">No visits scheduled yet.</p>
                 </div>
               ) : (
                 shifts.sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime()).map(shift => (
                   <div key={shift.id} className="p-6 bg-slate-50 border border-slate-100 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-6 group hover:bg-white hover:border-[#CEA663]/30 transition-colors duration-150">
                      <div className="flex items-center gap-6 w-full md:w-auto">
                         <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center text-[#212E61] shadow-sm border border-slate-100 group-hover:bg-[#212E61] group-hover:text-white transition-colors">
                            <Clock size={20} />
                         </div>
                         <div className="min-w-0">
                            <p className="text-sm font-black text-slate-900 tracking-tight uppercase italic truncate">
                               {caregivers.find(c => c.id === shift.caregiverId)?.fullName || shift.caregiverName || "Assigned Caregiver"} → {clients.find(c => c.id === shift.clientId)?.fullName || shift.clientName || "Assigned Client"}
                            </p>
                            <p className="text-[11px] text-[#475569] font-semibold mt-1">
                               {formatWatDate(shift.startTime)} · {formatWatTime(shift.startTime, false)} to {formatWatTime(shift.endTime, false)}
                            </p>
                            <div className="flex flex-wrap gap-1.5 mt-2">
                              {(() => {
                                const info = deriveShiftFromTier(shift.serviceTier);
                                return (
                                  <>
                                    <span className="px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-white border border-[#E2E8F0] text-[#0F4C5C]">
                                      {shift.tierLabel || info.tierShortLabel}
                                    </span>
                                    <span className="px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-white border border-[#E2E8F0] text-[#1E293B]">
                                      {shift.derivedShiftType || info.derivedShiftType}
                                    </span>
                                    <span className="px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-[#EEF6F6] border border-[#A3C7CF] text-[#0F4C5C]">
                                      {shift.tierState || info.tierState}
                                    </span>
                                  </>
                                );
                              })()}
                              {(shift.isEpisodicLiveIn || shift.serviceTier === "TIER_5") && (
                                <>
                                  <span className={cn(
                                    "px-2.5 py-0.5 rounded-md text-[11px] font-bold border",
                                    (shift.rotationDay || 1) >= 7
                                      ? "bg-amber-50 border-amber-200 text-amber-800"
                                      : "bg-sky-50 border-sky-200 text-sky-900"
                                  )}>
                                    Day {shift.rotationDay || 1} of {shift.rotationCycleDays || 7}: Rotation Due Day 7
                                  </span>
                                  <span className="px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-white border border-slate-200 text-slate-700">
                                    {shift.subsistenceOption === "FEEDING_ALLOWANCE"
                                      ? "₦2,500/day Feeding"
                                      : "3 Household Meals"}
                                  </span>
                                </>
                              )}
                              {(shift.shiftAssignmentRole === "PRIMARY" || shift.shiftAssignmentRole === "RELIEF") && (
                                <span className="px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-[#F8FAFC] border border-[#E2E8F0] text-[#1E293B]">
                                  {shift.shiftAssignmentRole === "PRIMARY" ? "Primary Continuity" : "Designated Relief"}
                                  {shift.reliefCaregiverName ? ` · Relief: ${shift.reliefCaregiverName}` : ""}
                                </span>
                              )}
                              {shift.checkInGeoValidation && (
                                <span
                                  className={cn(
                                    "px-2.5 py-0.5 rounded-md text-[11px] font-semibold border inline-flex items-center gap-1 tabular-nums",
                                    shift.checkInGeoValidation.status === "INSIDE_GEOFENCE"
                                      ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                                      : "bg-amber-50 border-amber-200 text-amber-800"
                                  )}
                                >
                                  <MapPin size={11} />
                                  {shift.checkInGeoValidation.status === "INSIDE_GEOFENCE"
                                    ? `GPS Verified (${shift.checkInGeoValidation.distanceMeters} m)`
                                    : `GPS Exception (${shift.checkInGeoValidation.distanceMeters ?? "?"} m)`}
                                </span>
                              )}
                            </div>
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

      {/* Client Home GPS Check-In Area Pinning */}
      <section className="bg-white p-6 md:p-8 rounded-[2.5rem] border border-slate-200 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="space-y-1">
            <h4 className="text-lg font-bold text-[#263044] flex items-center gap-2">
              <MapPin size={18} className="text-[#212E61]" />
              Client Home GPS Check-In Area
            </h4>
            <p className="text-xs sm:text-sm text-[#667085]">
              Set the exact home pin and allowed check-in distance for each client. Caregivers must be inside this zone to clock in normally.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleUseSupervisorGps}
            className="gap-1.5 shrink-0"
          >
            <Navigation size={14} />
            Use My Current GPS
          </Button>
        </div>

        <div className="grid lg:grid-cols-5 gap-6 items-start">
          <div className="lg:col-span-2 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600">Select Client Home</label>
              <select
                value={pinClientId}
                onChange={(e) => setPinClientId(e.target.value)}
                className="w-full h-11 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-sm font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-[#CEA663]"
              >
                {clients.length === 0 && <option value="">No clients loaded yet</option>}
                {!pinClientId && clients.length > 0 && (
                  <option value="">Select a client home...</option>
                )}
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName || c.full_name || c.clientName || c.id}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600">Home Street / Estate Note</label>
              <input
                type="text"
                value={pinAddressLabel}
                onChange={(e) => setPinAddressLabel(e.target.value)}
                placeholder="e.g., Plot 18 Ikenegbu Layout, Owerri"
                className="w-full h-11 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-[#CEA663]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600">Latitude</label>
                <input
                  type="number"
                  step="0.00001"
                  value={pinCoords.lat}
                  onChange={(e) =>
                    setPinCoords((prev) => ({
                      ...prev,
                      lat: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full h-11 bg-slate-50 border border-slate-200 rounded-xl px-3 text-sm font-mono text-slate-900 outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600">Longitude</label>
                <input
                  type="number"
                  step="0.00001"
                  value={pinCoords.lng}
                  onChange={(e) =>
                    setPinCoords((prev) => ({
                      ...prev,
                      lng: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full h-11 bg-slate-50 border border-slate-200 rounded-xl px-3 text-sm font-mono text-slate-900 outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600">
                Allowed Check-In Distance
              </label>
              <select
                value={pinRadiusMeters}
                onChange={(e) => setPinRadiusMeters(Number(e.target.value))}
                className="w-full h-11 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-sm font-semibold text-slate-900 outline-none"
              >
                <option value={100}>100 meters (Tight house perimeter)</option>
                <option value={150}>150 meters (Standard estate compound)</option>
                <option value={250}>250 meters (Large family compound)</option>
                <option value={500}>500 meters (Rural / gated estate gate)</option>
              </select>
            </div>

            {pinNotice && (
              <div
                className={cn(
                  "p-3 rounded-xl text-xs font-semibold border",
                  pinNotice.type === "success"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-rose-50 text-rose-700 border-rose-200"
                )}
              >
                {pinNotice.text}
              </div>
            )}

            <Button
              type="button"
              disabled={savingPin || !pinClientId}
              onClick={handleSaveClientGeoFence}
              className="w-full bg-[#212E61] hover:bg-[#1A2550] text-white"
            >
              {savingPin ? "Saving Home Area..." : "Save Home Check-In Area"}
            </Button>
          </div>

          <div className="lg:col-span-3">
            <GeoFenceMapCard
              clientName={
                clients.find((c) => c.id === pinClientId)?.fullName ||
                "Selected Client Home"
              }
              clientFence={{
                lat: pinCoords.lat,
                lng: pinCoords.lng,
                radiusMeters: pinRadiusMeters,
                addressLabel: pinAddressLabel || "Client Home",
                source: "CLIENT_VERIFIED",
              }}
              editableHomePin
              onHomePinChange={(coords) => setPinCoords(coords)}
            />
          </div>
        </div>
      </section>

      {/* Operations & Logistics: Transport Requests */}
      <TransportOperationsPanel user={user} clients={clients} />
    </div>
  );
}
