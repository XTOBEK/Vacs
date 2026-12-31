import React, { useState, useEffect, useMemo } from "react";
import { auth, db } from "../../lib/firebase";
import {
  collection,
  onSnapshot,
  addDoc,
  doc,
  updateDoc,
} from "firebase/firestore";
import { Button } from "../../components/ui/Button";
import {
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  Search,
  UserCheck,
  XCircle,
} from "lucide-react";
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

  // Schedule List Filter State
  const [shiftSearch, setShiftSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "SCHEDULED" | "ONGOING" | "COMPLETED" | "CANCELLED">("ALL");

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
        assignedBy: user?.email || auth.currentUser?.email || "Coordinator"
      };

      await addDoc(collection(db, "shifts"), shiftData);

      await addDoc(collection(db, "notifications"), {
        userId: selectedCaregiver,
        branchId: shiftData.branchId,
        type: "SHIFT_ASSIGNED",
        title: isEpisodicLiveIn ? `New Live-In Shift (Day ${rotationDay} of 7)` : "New Visit Scheduled",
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

      setFeedback({ type: 'success', text: "Visit scheduled. Both caregiver and client have been notified." });
      setSelectedCaregiver("");
      setSelectedClient("");
      setShiftDate("");
      setReliefCaregiverId("");
      applyTierDefaults(serviceTier, tierVariant);
    } catch (error: any) {
      setFeedback({ type: 'error', text: error.message || "Could not schedule this visit." });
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

  const shiftStats = useMemo(() => {
    let scheduled = 0;
    let ongoing = 0;
    let completed = 0;
    let gpsVerified = 0;
    for (const s of shifts) {
      const st = String(s.status || "").toUpperCase();
      if (st === "SCHEDULED") scheduled += 1;
      else if (st === "ONGOING") ongoing += 1;
      else if (st === "COMPLETED") completed += 1;
      if (s.checkInGeoValidation?.status === "INSIDE_GEOFENCE") gpsVerified += 1;
    }
    return { total: shifts.length, scheduled, ongoing, completed, gpsVerified };
  }, [shifts]);

  const filteredShifts = useMemo(() => {
    const q = shiftSearch.trim().toLowerCase();
    return [...shifts]
      .filter((shift) => {
        const st = String(shift.status || "").toUpperCase();
        if (statusFilter !== "ALL" && st !== statusFilter) return false;
        if (!q) return true;
        const cgName = (
          caregivers.find((c) => c.id === shift.caregiverId)?.fullName ||
          shift.caregiverName ||
          ""
        ).toLowerCase();
        const clName = (
          clients.find((c) => c.id === shift.clientId)?.fullName ||
          shift.clientName ||
          ""
        ).toLowerCase();
        const tierText = `${shift.tierLabel || ""} ${shift.derivedShiftType || ""} ${shift.serviceTier || ""}`.toLowerCase();
        return cgName.includes(q) || clName.includes(q) || tierText.includes(q);
      })
      .sort((a, b) => new Date(b.startTime || 0).getTime() - new Date(a.startTime || 0).getTime());
  }, [shifts, statusFilter, shiftSearch, caregivers, clients]);

  const scopeLabel = isGlobalScope ? "All States" : getUserAssignedState(user);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
            Shift Scheduling
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Assign caregivers to client homes. Double-bookings, rank checks, and rest gaps are verified automatically.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-3 py-1.5 rounded-xl bg-[#EEF6F9] border border-[#CFE0E5] text-xs font-semibold text-[#212E61] whitespace-nowrap">
            Scope: {scopeLabel}
          </span>
        </div>
      </div>

      {/* Live Shift KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="bg-[#212E61] text-white rounded-2xl p-4 sm:p-5 border border-[#212E61]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-white/80">Total Visits</p>
            <Calendar size={17} className="text-[#CEA663] shrink-0" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold mt-2 tabular-nums">
            {loading ? "—" : shiftStats.total}
          </p>
        </div>

        <div className="bg-[#EBF4FA] text-[#212E61] rounded-2xl p-4 sm:p-5 border border-[#CFE0EE]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#334155]">Scheduled</p>
            <Clock size={17} className="text-[#0F4C5C] shrink-0" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold mt-2 tabular-nums">
            {loading ? "—" : shiftStats.scheduled}
          </p>
        </div>

        <div className="bg-[#FBF3E4] text-[#212E61] rounded-2xl p-4 sm:p-5 border border-[#EDD7AE]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#5C431C]">Ongoing</p>
            <UserCheck size={17} className="text-[#86602B] shrink-0" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold mt-2 tabular-nums">
            {loading ? "—" : shiftStats.ongoing}
          </p>
        </div>

        <div className="bg-[#ECFDF5] text-[#065F46] rounded-2xl p-4 sm:p-5 border border-[#A7F3D0]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#065F46]">Completed</p>
            <CheckCircle2 size={17} className="text-[#059669] shrink-0" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold mt-2 tabular-nums">
            {loading ? "—" : shiftStats.completed}
          </p>
        </div>

        <div className="bg-white text-[#212E61] rounded-2xl p-4 sm:p-5 border border-[#E6EAF0] col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#475569]">GPS Verified</p>
            <MapPin size={17} className="text-[#212E61] shrink-0" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold mt-2 tabular-nums">
            {loading ? "—" : shiftStats.gpsVerified}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Assignment Form */}
        <div className="xl:col-span-4 bg-white p-5 sm:p-6 rounded-2xl border border-[#E6EAF0] space-y-5">
          <div className="border-b border-[#E6EAF0] pb-4">
            <h3 className="text-lg font-bold text-[#212E61]">Schedule a Visit</h3>
            <p className="text-xs text-[#667085] mt-0.5">
              Choose a care plan, caregiver, client, and time slot.
            </p>
          </div>

          <form onSubmit={handleCreateShift} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#475569]">Care Plan Tier</label>
              <select
                value={serviceTier}
                onChange={(e) => {
                  const nextTier = e.target.value as ServiceTierId;
                  setServiceTier(nextTier);
                  applyTierDefaults(nextTier);
                }}
                className="w-full h-11 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl px-3.5 text-sm font-medium text-[#263044] focus:bg-white focus:border-[#212E61] focus:ring-2 focus:ring-[#CEA663]/40 outline-none transition-colors duration-150"
              >
                {SERVICE_TIERS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#475569]">Care Type Needed</label>
              <select
                value={careSpecialty}
                onChange={(e) => setCareSpecialty(e.target.value as AcademyCareSpecialty)}
                className="w-full h-11 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl px-3.5 text-sm font-medium text-[#263044] focus:bg-white focus:border-[#212E61] focus:ring-2 focus:ring-[#CEA663]/40 outline-none transition-colors duration-150"
              >
                <option value="GENERAL">Standard Daily Support</option>
                <option value="DEMENTIA_MEMORY">Memory Care (Requires SCA I / II)</option>
                <option value="BEDBOUND_PALLIATIVE">Bedbound Comfort Care (Requires SCA II)</option>
              </select>
            </div>

            {(serviceTier === "TIER_1" || serviceTier === "TIER_3" || serviceTier === "TIER_5") && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#475569]">
                  {serviceTier === "TIER_5" ? "Call-In Mode" : "Shift Window"}
                </label>
                <select
                  value={tierVariant}
                  onChange={(e) => applyTierDefaults(serviceTier, e.target.value as any)}
                  className="w-full h-11 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl px-3.5 text-sm font-medium text-[#263044] focus:bg-white focus:border-[#212E61] outline-none"
                >
                  {serviceTier === "TIER_1" && (
                    <>
                      <option value="MORNING">Morning (08:00 AM – 02:00 PM WAT)</option>
                      <option value="AFTERNOON">Afternoon (12:00 PM – 06:00 PM WAT)</option>
                    </>
                  )}
                  {serviceTier === "TIER_3" && (
                    <>
                      <option value="DAY">Daytime (08:00 AM – 08:00 PM WAT)</option>
                      <option value="GRAVEYARD">Overnight (08:00 PM – 08:00 AM WAT)</option>
                    </>
                  )}
                  {serviceTier === "TIER_5" && (
                    <>
                      <option value="SURGE_ACTIVE">Active Call-In (24-Hr Live-In)</option>
                      <option value="STANDBY">Standby Watch (On-Call)</option>
                    </>
                  )}
                </select>
              </div>
            )}

            {(serviceTier === "TIER_3" || serviceTier === "TIER_4") && (
              <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#475569]">
                    Caregiver Role
                  </label>
                  <select
                    value={shiftAssignmentRole === "RELIEF" ? "RELIEF" : "PRIMARY"}
                    onChange={(e) =>
                      setShiftAssignmentRole(e.target.value as "SINGLE" | "PRIMARY" | "RELIEF")
                    }
                    className="w-full h-10 bg-white border border-[#E6EAF0] rounded-xl px-3 text-sm font-medium text-[#263044] outline-none"
                  >
                    <option value="PRIMARY">Main Caregiver</option>
                    <option value="RELIEF">Relief / Backup Caregiver</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#475569]">
                    Backup Caregiver (Optional)
                  </label>
                  <select
                    value={reliefCaregiverId}
                    onChange={(e) => setReliefCaregiverId(e.target.value)}
                    className="w-full h-10 bg-white border border-[#E6EAF0] rounded-xl px-3 text-sm font-medium text-[#263044] outline-none"
                  >
                    <option value="">Assign backup later...</option>
                    {caregivers
                      .filter((c) => c.id !== selectedCaregiver && evaluateStaffHrEligibility(c).eligible)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.fullName || c.full_name} ({getRankDefinition(c.requestedRank || c.rank || "PCA").shortLabel})
                        </option>
                      ))}
                  </select>
                </div>
                <p className="text-xs text-[#667085] tabular-nums">
                  Caregivers must rest at least {MIN_SHIFT_REST_GAP_HOURS} hours between shifts.
                </p>
              </div>
            )}

            <div className="p-3.5 rounded-xl bg-[#EEF6F9] border border-[#CFE0E5] space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#212E61]">
                <span>{derivedShift.derivedShiftType}</span>
                <span className="px-2 py-0.5 rounded-md bg-white text-[#0F4C5C] border border-[#A3C7CF] text-[11px] font-semibold">
                  {derivedShift.tierState}
                </span>
              </div>
              <p className="text-xs text-[#334155] font-medium">
                {derivedShift.windowLabelWat}
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#475569]">Caregiver</label>
              <select
                value={selectedCaregiver}
                onChange={(e) => setSelectedCaregiver(e.target.value)}
                className="w-full h-11 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl px-3.5 text-sm font-medium text-[#263044] focus:bg-white focus:border-[#212E61] outline-none transition-colors duration-150"
              >
                <option value="">Choose caregiver...</option>
                {caregivers.map((c) => {
                  const rankCode = c.requestedRank || c.rank || c.tier || "PCA";
                  const surgeBlocked =
                    (serviceTier === "TIER_5" || isEpisodicLiveIn) && !isRankEligibleForTier5Surge(rankCode);
                  const academyEval = evaluateShiftRankEligibility({
                    caregiverRank: rankCode,
                    serviceTier,
                    careSpecialty,
                  });
                  const ineligible = surgeBlocked || !academyEval.eligible;
                  return (
                    <option key={c.id} value={c.id} disabled={ineligible}>
                      {c.fullName || c.full_name} ({getRankDefinition(rankCode).shortLabel})
                      {ineligible ? ` — Needs ${academyEval.requiredRankLabel}` : ""}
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
                  <p className="text-xs font-medium text-[#92400E] bg-[#FEF3C7] border border-[#FDE68A] rounded-xl px-3 py-2">
                    Tier 1 cover: Wellness readings stay turned off for this visit to match the client&apos;s plan.
                  </p>
                )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#475569]">Client</label>
              <select
                value={selectedClient}
                onChange={(e) => setSelectedClient(e.target.value)}
                className="w-full h-11 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl px-3.5 text-sm font-medium text-[#263044] focus:bg-white focus:border-[#212E61] outline-none transition-colors duration-150"
              >
                <option value="">Choose client...</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName || c.full_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-3">
              <label className="flex items-center gap-2.5 text-xs font-semibold text-[#212E61] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isEpisodicLiveIn}
                  onChange={(e) => setIsEpisodicLiveIn(e.target.checked)}
                  className="w-4 h-4 accent-[#212E61]"
                />
                <span>24-Hr Live-In / 7-Day Rotation</span>
              </label>
              {isEpisodicLiveIn && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1">
                      Rotation Day
                    </label>
                    <select
                      value={rotationDay}
                      onChange={(e) => setRotationDay(Number(e.target.value))}
                      className="w-full h-10 px-3 rounded-xl bg-white border border-[#E6EAF0] text-xs font-semibold text-[#263044]"
                    >
                      {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                        <option key={d} value={d}>
                          Day {d} of 7{d === 7 ? " (Swap)" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1">
                      Daily Meals
                    </label>
                    <select
                      value={subsistenceOption}
                      onChange={(e) => setSubsistenceOption(e.target.value as SubsistenceOption)}
                      className="w-full h-10 px-3 rounded-xl bg-white border border-[#E6EAF0] text-xs font-semibold text-[#263044]"
                    >
                      <option value="HOUSEHOLD_MEALS">3 Family Meals</option>
                      <option value="FEEDING_ALLOWANCE">₦2,500/day</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#475569]">Visit Date</label>
              <input
                type="date"
                value={shiftDate}
                onChange={(e) => setShiftDate(e.target.value)}
                className="w-full h-11 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl px-3.5 text-sm font-medium text-[#263044] focus:bg-white focus:border-[#212E61] outline-none transition-colors duration-150"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#475569]">Start Time</label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full h-11 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl px-3.5 text-sm font-medium text-[#263044] focus:bg-white focus:border-[#212E61] outline-none transition-colors duration-150"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#475569]">End Time</label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full h-11 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl px-3.5 text-sm font-medium text-[#263044] focus:bg-white focus:border-[#212E61] outline-none transition-colors duration-150"
                />
              </div>
            </div>

            {feedback && (
              <div
                className={cn(
                  "p-3 rounded-xl text-xs font-semibold border",
                  feedback.type === "success"
                    ? "bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]"
                    : "bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]"
                )}
              >
                {feedback.text}
              </div>
            )}

            <Button
              type="submit"
              disabled={isAssigning}
              className="w-full h-11 rounded-xl bg-[#212E61] text-white border-none text-sm font-semibold hover:bg-[#19234B] transition-colors duration-150"
            >
              {isAssigning ? "Scheduling..." : "Assign Visit"}
            </Button>
          </form>
        </div>

        {/* Active Shift Schedule List */}
        <div className="xl:col-span-8 bg-white p-5 sm:p-6 rounded-2xl border border-[#E6EAF0] space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E6EAF0] pb-4">
            <div>
              <h3 className="text-lg font-bold text-[#212E61]">Scheduled Visits</h3>
              <p className="text-xs text-[#667085] mt-0.5 tabular-nums">
                Showing {filteredShifts.length} of {shifts.length} visits
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#667085]" />
              <input
                type="text"
                value={shiftSearch}
                onChange={(e) => setShiftSearch(e.target.value)}
                placeholder="Search caregiver or client..."
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs font-medium text-[#263044] focus:bg-white focus:border-[#212E61] outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {(["ALL", "SCHEDULED", "ONGOING", "COMPLETED", "CANCELLED"] as const).map((status) => {
              const active = statusFilter === status;
              const label =
                status === "ALL"
                  ? "All"
                  : status.charAt(0) + status.slice(1).toLowerCase();
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={cn(
                    "px-3.5 h-8 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer",
                    active
                      ? "bg-[#212E61] text-white border-[#212E61]"
                      : "bg-[#F7F8FA] text-[#475569] border-[#E6EAF0] hover:border-[#212E61]/40 hover:text-[#212E61]"
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="space-y-3">
            {loading ? (
              <div className="py-16 text-center text-sm font-medium text-[#667085]">
                Loading schedule...
              </div>
            ) : filteredShifts.length === 0 ? (
              <div className="py-16 text-center border border-dashed border-[#CBD5E1] rounded-2xl bg-[#F8FAFC] px-4">
                <Clock size={36} className="mx-auto text-[#94A3B8] mb-3" />
                <p className="text-sm font-semibold text-[#212E61]">
                  {shifts.length === 0 ? "No visits scheduled yet" : "No visits match this filter"}
                </p>
                <p className="text-xs text-[#667085] mt-1">
                  {shifts.length === 0
                    ? "Use the form on the left to assign the first visit."
                    : "Try clearing the search box or picking another status."}
                </p>
              </div>
            ) : (
              filteredShifts.map((shift) => {
                const caregiverName =
                  caregivers.find((c) => c.id === shift.caregiverId)?.fullName ||
                  shift.caregiverName ||
                  "Assigned Caregiver";
                const clientName =
                  clients.find((c) => c.id === shift.clientId)?.fullName ||
                  shift.clientName ||
                  "Assigned Client";
                const info = deriveShiftFromTier(shift.serviceTier);
                const statusUpper = String(shift.status || "SCHEDULED").toUpperCase();
                return (
                  <div
                    key={shift.id}
                    className="p-4 sm:p-5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-white hover:border-[#CEA663]/60 transition-colors duration-150"
                  >
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-[#212E61] border border-[#E6EAF0] shrink-0">
                        <Clock size={18} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-[#212E61] truncate">
                          {caregiverName} <span className="text-[#86602B] font-semibold">to</span> {clientName}
                        </p>
                        <p className="text-xs text-[#475569] font-medium mt-0.5 tabular-nums">
                          {formatWatDate(shift.startTime)} · {formatWatTime(shift.startTime, false)} – {formatWatTime(shift.endTime, false)}
                        </p>
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-white border border-[#E6EAF0] text-[#0F4C5C]">
                            {shift.tierLabel || info.tierShortLabel}
                          </span>
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-white border border-[#E6EAF0] text-[#263044]">
                            {shift.derivedShiftType || info.derivedShiftType}
                          </span>
                          {(shift.isEpisodicLiveIn || shift.serviceTier === "TIER_5") && (
                            <>
                              <span
                                className={cn(
                                  "px-2 py-0.5 rounded-md text-[11px] font-semibold border tabular-nums",
                                  (shift.rotationDay || 1) >= 7
                                    ? "bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]"
                                    : "bg-[#EEF6F9] border-[#CFE0E5] text-[#0F4C5C]"
                                )}
                              >
                                Day {shift.rotationDay || 1} of {shift.rotationCycleDays || 7}
                              </span>
                              <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-white border border-[#E6EAF0] text-[#475569]">
                                {shift.subsistenceOption === "FEEDING_ALLOWANCE"
                                  ? "₦2,500/day Meals"
                                  : "3 Family Meals"}
                              </span>
                            </>
                          )}
                          {(shift.shiftAssignmentRole === "PRIMARY" ||
                            shift.shiftAssignmentRole === "RELIEF") && (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-white border border-[#E6EAF0] text-[#263044]">
                              {shift.shiftAssignmentRole === "PRIMARY"
                                ? "Main Caregiver"
                                : "Relief Caregiver"}
                              {shift.reliefCaregiverName ? ` · Backup: ${shift.reliefCaregiverName}` : ""}
                            </span>
                          )}
                          {shift.checkInGeoValidation && (
                            <span
                              className={cn(
                                "px-2 py-0.5 rounded-md text-[11px] font-semibold border inline-flex items-center gap-1 tabular-nums",
                                shift.checkInGeoValidation.status === "INSIDE_GEOFENCE"
                                  ? "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]"
                                  : "bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]"
                              )}
                            >
                              <MapPin size={11} />
                              {shift.checkInGeoValidation.status === "INSIDE_GEOFENCE"
                                ? `GPS OK (${shift.checkInGeoValidation.distanceMeters} m)`
                                : `GPS Flag (${shift.checkInGeoValidation.distanceMeters ?? "?"} m)`}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <span
                        className={cn(
                          "px-2.5 py-1 rounded-md text-xs font-semibold border whitespace-nowrap",
                          statusUpper === "SCHEDULED"
                            ? "bg-[#EBF4FA] border-[#CFE0EE] text-[#212E61]"
                            : statusUpper === "ONGOING"
                              ? "bg-[#FBF3E4] border-[#EDD7AE] text-[#86602B]"
                              : statusUpper === "COMPLETED"
                                ? "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]"
                                : "bg-[#F1F5F9] border-[#CBD5E1] text-[#475569]"
                        )}
                      >
                        {statusUpper.charAt(0) + statusUpper.slice(1).toLowerCase()}
                      </span>
                      {(statusUpper === "SCHEDULED" || statusUpper === "ONGOING") && (
                        <>
                          <Button
                            type="button"
                            onClick={() => handleUpdateShiftStatus(shift.id, "COMPLETED")}
                            size="sm"
                            className="h-8 px-3 rounded-lg bg-[#059669] hover:bg-[#047857] text-white border-none text-xs font-semibold whitespace-nowrap gap-1"
                          >
                            <CheckCircle2 size={13} />
                            Complete
                          </Button>
                          <Button
                            type="button"
                            onClick={() => handleUpdateShiftStatus(shift.id, "CANCELLED")}
                            variant="outline"
                            size="sm"
                            className="h-8 px-3 rounded-lg border-[#FECACA] text-[#991B1B] hover:bg-[#FEF2F2] text-xs font-semibold whitespace-nowrap gap-1"
                          >
                            <XCircle size={13} />
                            Cancel
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Client Home GPS Check-In Area Pinning */}
      <section className="bg-white p-5 sm:p-6 rounded-2xl border border-[#E6EAF0] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E6EAF0] pb-4">
          <div className="space-y-1">
            <h4 className="text-lg font-bold text-[#212E61] flex items-center gap-2">
              <MapPin size={18} className="text-[#86602B]" />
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
