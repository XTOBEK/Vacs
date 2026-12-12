import {
  formatWatTime,
  getWatDateKey,
  getWatNowMs,
  WAT_UTC_OFFSET_MS,
} from "./nigeriaTime";
import { DEMO_CAREGIVER_IDS } from "./autoUsers";
import type { ActiveShiftLockRecord, ShiftHandoverRecord } from "./vacsTypes";

export function buildOwerriMockShifts(caregiverId: string, caregiverName: string) {
  const nowMs = getWatNowMs();
  const todayKey = getWatDateKey(nowMs);
  const tomorrowKey = getWatDateKey(nowMs + 24 * 60 * 60 * 1000);
  const isCaregiverB =
    caregiverId === DEMO_CAREGIVER_IDS.CAREGIVER_B ||
    caregiverName.toLowerCase().includes("chinedu");

  const pad = (h: number) => `${String(h).padStart(2, "0")}:00`;

  if (isCaregiverB) {
    // Caregiver B (Incoming Relief HCA) scheduled right after Caregiver A for Mrs. Adaeze Adebayo (locked!)
    // plus an independent unlocked client visit (Chief Olumide Adeyemi).
    const lagosNow = new Date(nowMs + WAT_UTC_OFFSET_MS);
    const currentWatHour = lagosNow.getUTCHours();
    const startHour = Math.max(8, Math.min(15, currentWatHour));
    const endHour = Math.min(23, startHour + 8);

    return [
      {
        id: `SHIFT-OWR-${todayKey}-B1`,
        isDemoFallback: true,
        caregiverId,
        caregiverName,
        clientId: "VAC-CL-112",
        clientName: "Mrs. Adaeze Adebayo",
        location: "Plot 18 Ikenegbu Layout, Owerri Municipal",
        branchId: "owerri",
        dispatchedBy: "VACS Central Dispatch: Owerri / RN Chidinma Eze",
        date: todayKey,
        startTime: pad(startHour),
        endTime: pad(endHour),
        scheduledDurationMins: 480,
        handoverGraceMins: 15,
        status: "ASSIGNED",
        serviceTier: "TIER_2",
        tierLabel: "Tier 2: Assisted Living",
        tierState: "Scheduled Routine",
        derivedShiftType: "Daytime Shift",
        windowLabelWat: "08:00 AM - 04:00 PM WAT",
        rnAudited: false,
        breakIntervals: [],
      },
      {
        id: `SHIFT-OWR-${todayKey}-B2`,
        isDemoFallback: true,
        caregiverId,
        caregiverName,
        clientId: "VAC-CL-115",
        clientName: "Client A (Owerri)",
        location: "New Owerri / Solo-Living Residence",
        branchId: "owerri",
        dispatchedBy: "VACS Central Dispatch: Owerri / RN Chidinma Eze",
        date: todayKey,
        startTime: "08:00",
        endTime: "08:00",
        scheduledDurationMins: 1440,
        handoverGraceMins: 15,
        status: "SCHEDULED",
        serviceTier: "TIER_5",
        tierLabel: "Tier 5: Call-In Respite",
        tierState: "Active Call-In Respite",
        derivedShiftType: "24-Hour Live-In",
        windowLabelWat: "08:00 AM - 08:00 AM WAT (24-Hr Call-In Respite)",
        isEpisodicLiveIn: true,
        episodeBlock: "SURGE_14_DAY",
        rotationDay: 3,
        rotationCycleDays: 7,
        subsistenceOption: "FEEDING_ALLOWANCE",
        rnAudited: false,
        breakIntervals: [],
      },
    ];
  }

  // Caregiver A (Amaka Okafor, SCA I) is currently ONGOING for Mrs. Adaeze Adebayo (started 7h 56m ago)
  const clockInMs = nowMs - (7 * 60 + 56) * 60 * 1000;
  const scheduledStartMs = nowMs - 8 * 60 * 60 * 1000;
  const scheduledEndMs = scheduledStartMs + 8 * 60 * 60 * 1000;
  const lagosStart = new Date(scheduledStartMs + WAT_UTC_OFFSET_MS);
  const lagosEnd = new Date(scheduledEndMs + WAT_UTC_OFFSET_MS);
  const toHhMm = (d: Date) =>
    `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;

  return [
    {
      id: `SHIFT-OWR-${todayKey}-01`,
      isDemoFallback: true,
      caregiverId,
      caregiverName,
      clientId: "VAC-CL-112",
      clientName: "Mrs. Adaeze Adebayo",
      location: "Plot 18 Ikenegbu Layout, Owerri Municipal",
      branchId: "owerri",
      dispatchedBy: "VACS Central Dispatch: Owerri / RN Chidinma Eze",
      date: getWatDateKey(scheduledStartMs),
      startTime: toHhMm(lagosStart),
      endTime: toHhMm(lagosEnd),
      scheduledDurationMins: 480,
      handoverGraceMins: 15,
      status: "ONGOING",
      serviceTier: "TIER_2",
      tierLabel: "Tier 2: Assisted Living",
      tierState: "Scheduled Routine",
      derivedShiftType: "Daytime Shift",
      windowLabelWat: "08:00 AM - 04:00 PM WAT",
      clockedInAt: new Date(clockInMs).toISOString(),
      clockedInAtWat: formatWatTime(clockInMs, false),
      rnAudited: false,
      breakIntervals: [],
    },
    {
      id: `SHIFT-OWR-${tomorrowKey}-02`,
      isDemoFallback: true,
      caregiverId,
      caregiverName,
      clientId: "VAC-CL-115",
      clientName: "Client A (Owerri)",
      location: "New Owerri / Solo-Living Residence",
      branchId: "owerri",
      dispatchedBy: "VACS Central Dispatch: Owerri / RN Chidinma Eze",
      date: tomorrowKey,
      startTime: "08:00",
      endTime: "08:00",
      scheduledDurationMins: 1440,
      handoverGraceMins: 15,
      status: "SCHEDULED",
      serviceTier: "TIER_5",
      tierLabel: "Tier 5: Call-In Respite",
      tierState: "Active Call-In Respite",
      derivedShiftType: "24-Hour Live-In",
      windowLabelWat: "08:00 AM - 08:00 AM WAT (24-Hr Call-In Respite)",
      isEpisodicLiveIn: true,
      episodeBlock: "SURGE_14_DAY",
      rotationDay: 3,
      rotationCycleDays: 7,
      subsistenceOption: "FEEDING_ALLOWANCE",
      rnAudited: false,
      breakIntervals: [],
    },
  ];
}

export function buildDefaultDemoActiveLock(): ActiveShiftLockRecord {
  const nowMs = getWatNowMs();
  const clockInMs = nowMs - (7 * 60 + 56) * 60 * 1000;
  const todayKey = getWatDateKey(nowMs);
  return {
    clientId: "VAC-CL-112",
    clientName: "Mrs. Adaeze Adebayo",
    activeStaffId: DEMO_CAREGIVER_IDS.CAREGIVER_A,
    activeStaffName: "Amaka Okafor",
    activeStaffRank: "Senior Care Assistant (SCA)",
    shiftId: `SHIFT-OWR-${todayKey}-01`,
    clockInTimeIso: new Date(clockInMs).toISOString(),
    clockInTimeWAT: formatWatTime(clockInMs, false),
    signOutTimeIso: null,
    signOutTimeWAT: null,
    handoverSubmitted: false,
    handoverId: null,
    shiftStatus: "ACTIVE",
    forceReleasedBy: null,
    forceReleaseReason: null,
    updatedAtIso: new Date(nowMs).toISOString(),
    updatedAtWat: formatWatTime(nowMs, false),
  };
}

export function buildInitialSeedHandover(
  shift: any,
  caregiverId: string
): ShiftHandoverRecord {
  const pastIso = new Date(getWatNowMs() - 9 * 60 * 60 * 1000).toISOString();
  return {
    id: `HO-PREV-${shift?.id || "OWR-01"}`,
    shiftId: shift?.id || "SHIFT-OWR-PREV",
    caregiverId: caregiverId || "prev-caregiver",
    outgoingCaregiverName: "Ngozi Kalu (Personal Care Assistant, PCA)",
    clientId: shift?.clientId || "VAC-CL-112",
    clientName: shift?.clientName || "Mrs. Adaeze Adebayo",
    summaryNotes:
      "Client rested calmly overnight, took full breakfast and morning fluids without difficulty, and completed indoor courtyard walk with steady gait.",
    completedActivities: ["Bathing (1x)", "Meals (1x)", "Meds Reminder (1x)", "Walk (1x)"],
    pendingActivities: ["Laundry", "Clean", "Mind Jog"],
    latestWellnessSnapshot: {
      temp: 36.7,
      hr: 76,
      glucose: 108,
      sys: 122,
      dia: 78,
      o2: 98,
      recordedAtWat: formatWatTime(pastIso, false),
    },
    clientMood: "Good",
    clientAppetite: "Good",
    pendingItemsForNextShift:
      "Afternoon laundry fold, fresh drinking water pitcher refill at 02:00 PM WAT, and Mind Jog memory cards session.",
    submittedAtIso: pastIso,
    submittedAtWat: formatWatTime(pastIso, false),
    status: "SUBMITTED",
  };
}
