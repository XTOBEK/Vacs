import { useState, useEffect, useMemo, useRef, type FormEvent } from "react";
import {
  Routes,
  Route,
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { motion } from "motion/react";
import { QRCodeSVG } from "qrcode.react";
import { auth, db, handleFirestoreError, OperationType } from "../../lib/firebase";
import { doc, onSnapshot, updateDoc, collection, query, where } from "firebase/firestore";
import {
  LayoutDashboard,
  Calendar,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  MapPin,
  Thermometer,
  UserCheck,
  Copy,
  Check,
  GraduationCap,
  Users,
  Lock,
  MoreVertical,
  Clock,
  ChevronDown,
  ArrowRight,
  BookOpen,
  Navigation,
} from "lucide-react";
import DashboardLayout from "../../components/layout/DashboardLayout";
import { Button } from "../../components/ui/Button";
import { cn } from "../../lib/utils";
import AcademyModule from "../../components/care/AcademyModule";
import MyLearningPlanView from "../../components/care/academy/MyLearningPlanView";
import ProfileKycModule from "../../components/care/ProfileKycModule";
import SecurityDeskModule from "../../components/care/SecurityDeskModule";
import StaffReprimandPanel from "../../components/care/StaffReprimandPanel";
import DigitalStaffIdCard from "../../components/care/DigitalStaffIdCard";
import { TeamCliqRouteView } from "../../components/care/PersistentTeamCliqShell";
import {
  AUTO_USERS,
  DEMO_CAREGIVER_IDS,
  DemoCaregiverPersonaKey,
  formatCaregiverRank,
  getActiveDemoCaregiverPersona,
  GuarantorRecord,
  resolveDemoCaregiverProfile,
  subscribeDemoCaregiverPersona,
} from "../../lib/autoUsers";
import { computeKycCompletion, deriveShiftFromTier } from "../../lib/vacsTypes";
import { buildOwerriMockShifts } from "../../lib/mockData";
import { formatWatScheduleRange } from "../../lib/nigeriaTime";
import {
  getLocalShiftLockSnapshot,
  refreshShiftLocksFromServer,
  subscribeShiftLocks,
} from "../../lib/shiftLocks";
import WellnessReadingsForm from "../../components/care/WellnessReadingsForm";
import ActivityTracker, {
  ActivityCountsMap,
  createZeroCounts,
} from "../../components/care/ActivityTracker";
import {
  ActiveShiftTimerPanel,
  ShiftHandoverPanel,
  WatLiveClockBadge,
} from "../../components/care/ShiftTimerAndHandover";
import CameraProofModal from "../../components/care/CameraProofModal";
import CaregiverEarningsView from "../../components/care/CaregiverEarningsView";
import ReferralsDashboardPanel, { ReferAndEarnWidget } from "../shared/ReferralsDashboardView";
import { Gift, Wallet } from "lucide-react";
import { getEffectiveAssignmentCapabilities } from "../../lib/caregiverCapabilities";
import StaffRouteNavigator from "../../components/care/StaffRouteNavigator";

export default function CaregiverDashboard({ user: initialUser, onLogout }: any) {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const basePath = location.pathname.startsWith("/portal/caregiver")
    ? "/portal/caregiver"
    : "/admin/caregiver";

  const [user, setUser] = useState(initialUser);
  const [persona, setPersona] = useState<DemoCaregiverPersonaKey>(() =>
    getActiveDemoCaregiverPersona()
  );
  const [lockSnapshot, setLockSnapshot] = useState(() =>
    getLocalShiftLockSnapshot()
  );
  const [shifts, setShifts] = useState<any[]>([]);
  const [localShiftState, setLocalShiftState] = useState<any | null>(null);
  const [assignedClients, setAssignedClients] = useState<any[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(() => {
    try {
      const uid = initialUser?.uid || "caregiver";
      return sessionStorage.getItem(`vacs_active_patient_${uid}`);
    } catch {
      return null;
    }
  });
  const [trainingProgress, setTrainingProgress] = useState<number>(0);
  const [activityCounts, setActivityCounts] = useState<ActivityCountsMap>(() =>
    createZeroCounts()
  );

  useEffect(() => {
    refreshShiftLocksFromServer().then((snap) => setLockSnapshot(snap));
    const unsubLocks = subscribeShiftLocks(() => {
      setLockSnapshot(getLocalShiftLockSnapshot());
    });
    const unsubPersona = subscribeDemoCaregiverPersona(() => {
      setPersona(getActiveDemoCaregiverPersona());
      setLocalShiftState(null);
    });
    return () => {
      unsubLocks();
      unsubPersona();
    };
  }, []);

  useEffect(() => {
    const uid = auth.currentUser?.uid || initialUser?.uid;
    if (!uid) return;

    const unsubUser = onSnapshot(
      doc(db, "users", uid),
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          const normEmail = (data.email || auth.currentUser?.email || "").toLowerCase().trim();
          const defaults = normEmail ? AUTO_USERS[normEmail] : undefined;
          const merged = defaults
            ? {
                ...defaults,
                ...data,
                fullName:
                  !data.fullName ||
                  data.fullName === "care giver" ||
                  data.fullName === "Standard Caregiver (Test)"
                    ? defaults.fullName
                    : data.fullName,
              }
            : data;
          setUser({ ...auth.currentUser, ...merged });
        }
      },
      (error) => {
        console.warn("Caregiver profile read failed:", error.message);
      }
    );

    const unsubShifts = onSnapshot(
      query(collection(db, "shifts"), where("caregiverId", "==", uid)),
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a: any, b: any) => (b.date || "").localeCompare(a.date || ""));
        setShifts(list);
      },
      (err) => console.warn("Shifts read failed:", err.message)
    );

    const unsubClients = onSnapshot(
      query(collection(db, "clients"), where("assignedCaregiverId", "==", uid)),
      (snapshot) => {
        if (!snapshot.empty) {
          setAssignedClients(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
        }
      },
      (err) => console.warn("Assigned client read failed:", err.message)
    );

    let publishedCount = 0;
    let passedCount = 0;
    const updateProgress = () => {
      if (publishedCount <= 0) {
        setTrainingProgress(passedCount > 0 ? 100 : 0);
      } else {
        setTrainingProgress(
          Math.min(100, Math.round((passedCount / publishedCount) * 100))
        );
      }
    };

    const unsubExams = onSnapshot(
      collection(db, "exams"),
      (snap) => {
        publishedCount = snap.docs.filter((d) => d.data().isPublished !== false).length;
        updateProgress();
      },
      () => {}
    );

    const unsubAssessments = onSnapshot(
      query(collection(db, "assessments"), where("studentId", "==", uid)),
      (snap) => {
        const passedModules = new Set(
          snap.docs
            .filter((d) => d.data().status === "PASSED" || d.data().passed === true)
            .map((d) => d.data().moduleId || d.data().examId)
        );
        passedCount = passedModules.size;
        updateProgress();
      },
      () => {}
    );

    return () => {
      unsubUser();
      unsubShifts();
      unsubClients();
      unsubExams();
      unsubAssessments();
    };
  }, [initialUser?.uid]);

  const effectiveCaregiver = useMemo(
    () => resolveDemoCaregiverProfile(user, persona),
    [user, persona]
  );

  const isDemoCaregiverAccount =
    Boolean(effectiveCaregiver?.isDemoPersona) ||
    ["caregiver@vacs.test", "caregiver2@vacs.test"].includes(
      String(effectiveCaregiver?.email || user?.email || "").toLowerCase().trim()
    );

  const fallbackShifts = useMemo(
    () =>
      isDemoCaregiverAccount
        ? buildOwerriMockShifts(
            effectiveCaregiver?.uid || DEMO_CAREGIVER_IDS.CAREGIVER_A,
            effectiveCaregiver?.fullName || effectiveCaregiver?.full_name || "Caregiver"
          )
        : [],
    [isDemoCaregiverAccount, effectiveCaregiver?.uid, effectiveCaregiver?.fullName, effectiveCaregiver?.full_name]
  );

  const rawEffectiveShifts =
    isDemoCaregiverAccount && (persona === "CAREGIVER_B" || shifts.length === 0)
      ? fallbackShifts
      : shifts;

  const effectiveShifts = useMemo(() => {
    return rawEffectiveShifts.map((s) => {
      const clientLock = s.clientId ? lockSnapshot.locks[s.clientId] : undefined;
      if (!clientLock) return s;

      if (clientLock.activeStaffId === effectiveCaregiver.uid) {
        if (clientLock.shiftStatus === "ACTIVE") {
          return {
            ...s,
            status: "ONGOING",
            clockedInAt: s.clockedInAt || clientLock.clockInTimeIso,
            clockedInAtWat: clientLock.clockInTimeWAT,
          };
        }
        if (clientLock.shiftStatus === "HANDOVER_PENDING") {
          return {
            ...s,
            status: "HANDOVER_PENDING",
            clockedInAt: s.clockedInAt || clientLock.clockInTimeIso,
            clockedInAtWat: clientLock.clockInTimeWAT,
            completedAt: clientLock.signOutTimeIso,
            completedAtWat: clientLock.signOutTimeWAT,
          };
        }
        if (clientLock.shiftStatus === "COMPLETED" && s.isDemoFallback) {
          return {
            ...s,
            status: "COMPLETED",
            completedAt: clientLock.signOutTimeIso,
            completedAtWat: clientLock.signOutTimeWAT,
          };
        }
      }
      return s;
    });
  }, [rawEffectiveShifts, lockSnapshot.locks, effectiveCaregiver.uid]);

  const clientDirectory = useMemo(() => {
    const map = new Map<string, any>();
    for (const c of assignedClients) {
      const cid = c.uid || c.id;
      if (cid) map.set(cid, { ...c, id: cid });
    }
    for (const s of effectiveShifts) {
      if (s.clientId && !map.has(s.clientId)) {
        map.set(s.clientId, {
          id: s.clientId,
          fullName: s.clientName || "Assigned Client",
          address: s.location || "Owerri Care Zone",
          serviceTier: s.serviceTier || "TIER_2",
        });
      }
    }
    return Array.from(map.values());
  }, [assignedClients, effectiveShifts]);

  const baseActiveShift = useMemo(() => {
    if (selectedClientId) {
      const matching = effectiveShifts.filter((s) => s.clientId === selectedClientId);
      return (
        matching.find((s) => s.status === "ONGOING") ||
        matching.find((s) => s.status === "HANDOVER_PENDING") ||
        matching.find((s) => s.status === "ASSIGNED" || s.status === "SCHEDULED") ||
        matching[0] ||
        null
      );
    }
    return (
      effectiveShifts.find((s) => s.status === "ONGOING") ||
      effectiveShifts.find((s) => s.status === "HANDOVER_PENDING") ||
      effectiveShifts.find((s) => s.status === "ASSIGNED" || s.status === "SCHEDULED") ||
      effectiveShifts[0] ||
      null
    );
  }, [effectiveShifts, selectedClientId]);

  const activeShift =
    localShiftState && baseActiveShift && localShiftState.id === baseActiveShift.id
      ? { ...baseActiveShift, ...localShiftState }
      : baseActiveShift;

  const activeClientId =
    selectedClientId || activeShift?.clientId || clientDirectory[0]?.id || null;

  const assignedClient = useMemo(() => {
    return (
      clientDirectory.find((c) => c.id === activeClientId) ||
      clientDirectory[0] ||
      null
    );
  }, [clientDirectory, activeClientId]);

  const caregiverCapabilities = useMemo(
    () => getEffectiveAssignmentCapabilities(effectiveCaregiver, activeShift, assignedClient),
    [effectiveCaregiver, activeShift, assignedClient]
  );

  const activeTierInfo = useMemo(
    () =>
      deriveShiftFromTier(
        caregiverCapabilities.effectiveClientTier ||
          activeShift?.serviceTier ||
          assignedClient?.serviceTier
      ),
    [
      caregiverCapabilities.effectiveClientTier,
      activeShift?.serviceTier,
      assignedClient?.serviceTier,
    ]
  );

  const jumpToWellnessReadings = () => {
    const el = document.getElementById("wellness-readings-section");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(() => {
        const tempInput = document.getElementById("wellness-temp") as HTMLInputElement | null;
        tempInput?.focus();
      }, 320);
    }
  };

  const handleHandoverLockReleased = (
    _handoverId: string,
    nowIso: string,
    nowWat: string
  ) => {
    if (!activeShift) return;
    setLocalShiftState({
      ...activeShift,
      status: "COMPLETED",
      completedAt: activeShift.completedAt || nowIso,
      completedAtWat: activeShift.completedAtWat || nowWat,
    });
  };

  const queryPatientId = searchParams.get("clientId") || searchParams.get("patientId");
  const patientStorageKey = `vacs_active_patient_${effectiveCaregiver?.uid || "caregiver"}`;

  useEffect(() => {
    if (!queryPatientId || clientDirectory.length === 0) return;
    const match = clientDirectory.find((c) => c.id === queryPatientId);
    if (match && match.id !== selectedClientId) {
      setSelectedClientId(match.id);
      setLocalShiftState(null);
      try {
        sessionStorage.setItem(patientStorageKey, match.id);
      } catch {
        // non-blocking
      }
    }
  }, [queryPatientId, clientDirectory, selectedClientId, patientStorageKey]);

  const handleSelectPatient = (clientId: string, syncUrl = true) => {
    setSelectedClientId(clientId);
    setLocalShiftState(null);
    try {
      sessionStorage.setItem(patientStorageKey, clientId);
    } catch {
      // non-blocking
    }
    if (
      syncUrl &&
      (location.pathname.endsWith("/care-log") ||
        location.pathname.endsWith("/security"))
    ) {
      setSearchParams({ clientId }, { replace: true });
    }
  };

  const menuItems = [
    {
      path: basePath,
      label: "Home",
      mobileLabel: "Home",
      icon: LayoutDashboard,
      keywords: "home overview dashboard",
    },
    {
      path: `${basePath}/active-patient`,
      matchPaths: [
        `${basePath}/assigned-patients`,
        `${basePath}/shift-timer`,
        `${basePath}/care-log`,
        `${basePath}/security`,
      ],
      label: "My Clients",
      mobileLabel: "Clients",
      icon: Users,
      keywords: "clients patients shifts timer care log",
    },
    {
      path: `${basePath}/route-map`,
      label: "Route Map",
      mobileLabel: "Route",
      icon: Navigation,
      keywords: "route map directions trip ping uber navigation gps",
    },
    {
      path: `${basePath}/earnings`,
      label: "My Pay",
      mobileLabel: "Pay",
      icon: Wallet,
      keywords: "earnings pay money shifts wages",
    },
    {
      path: `${basePath}/referrals`,
      label: "Refer & Earn",
      mobileLabel: "Refer",
      icon: Gift,
      keywords: "referrals refer earn commission link share cash",
    },
    {
      path: `${basePath}/learning-plan`,
      label: "My Learning Plan",
      mobileLabel: "My Plan",
      icon: BookOpen,
      keywords: "learning plan pace classes exams joining date",
    },
    {
      path: `${basePath}/academy`,
      label: "Training & Exams",
      mobileLabel: "Training",
      icon: GraduationCap,
      keywords: "academy training lessons exams",
    },
    {
      path: `${basePath}/id-card`,
      label: "My ID Card",
      mobileLabel: "ID Card",
      icon: UserCheck,
      keywords: "staff id card qr barcode verify badge",
    },
    {
      path: `${basePath}/warnings`,
      label: "My Standing",
      mobileLabel: "Standing",
      icon: ShieldAlert,
      keywords: "warnings strikes standing policy compliance",
    },
    {
      path: `${basePath}/cliq`,
      label: "Team Cliq",
      mobileLabel: "Cliq",
      icon: Users,
      keywords: "cliq chat collaboration branch supervisor messages",
    },
    {
      path: `${basePath}/profile`,
      label: "My Profile & ID",
      mobileLabel: "Profile",
      icon: UserCheck,
      keywords: "profile kyc id guarantors account",
    },
  ];

  const activeClientBanner = (
    <div className="rounded-2xl bg-[#EEF6F6] border border-[#A3C7CF] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div className="space-y-1.5 min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-xs font-bold text-[#0F4C5C] uppercase tracking-wider">
            Active Client:
          </span>
          <span className="text-sm sm:text-base font-bold text-[#1E293B]">
            {activeShift?.clientName || assignedClient?.fullName || "Assigned Client"}
          </span>
          <span className="text-xs font-medium text-[#475569]">
            · {activeShift?.tierLabel || activeTierInfo.tierShortLabel} ·{" "}
            {activeShift?.derivedShiftType || activeTierInfo.derivedShiftType} ·{" "}
            {activeShift?.tierState || activeTierInfo.tierState}
          </span>
        </div>
        {clientDirectory.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-xs font-semibold text-[#475569] mr-1">
              Switch Client:
            </span>
            {clientDirectory.map((c) => {
              const isCurr = c.id === activeClientId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleSelectPatient(c.id)}
                  className={cn(
                    "px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold border transition-colors cursor-pointer",
                    isCurr
                      ? "bg-[#212E61] text-white border-[#212E61]"
                      : "bg-white text-[#1E293B] border-[#E2E8F0] hover:border-[#0F4C5C]"
                  )}
                >
                  {c.fullName}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <Link to={`${basePath}/active-patient`}>
          <Button
            type="button"
            variant="outline"
            className="h-11 px-4 rounded-xl bg-white border-[#A3C7CF] text-[#0F4C5C] hover:bg-[#F8FAFC] text-xs font-semibold gap-1.5"
          >
            <Users size={15} />
            All Assigned Clients
          </Button>
        </Link>
        {caregiverCapabilities.canRecordManualVitals ? (
          <Button
            type="button"
            onClick={jumpToWellnessReadings}
            className="h-11 px-4 rounded-xl bg-[#0F4C5C] hover:bg-[#0B3945] text-white text-xs font-semibold gap-2"
          >
            <Thermometer size={16} />
            Add Wellness Check
          </Button>
        ) : caregiverCapabilities.manualVitalsBlockReason === "CLIENT_TIER_1" ? (
          <span className="inline-flex items-center gap-1.5 h-11 px-4 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] text-xs font-semibold">
            <Lock size={14} />
            Tier 1 Client · Manual Wellness Off
          </span>
        ) : (
          <Link to={`${basePath}/academy`}>
            <Button
              type="button"
              variant="outline"
              className="h-11 px-4 rounded-xl bg-[#FEF3C7] border-[#FDE68A] text-[#92400E] hover:bg-[#FDE68A]/70 text-xs font-semibold gap-1.5"
            >
              <Lock size={14} />
              Wellness Unlocks at HCA
            </Button>
          </Link>
        )}
      </div>
    </div>
  );

  const missingPatientsFallback = (
    <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 sm:p-8 text-center space-y-4">
      <div className="w-12 h-12 rounded-xl bg-[#EEF6F6] text-[#0F4C5C] flex items-center justify-center mx-auto">
        <Users size={24} />
      </div>
      <div className="space-y-1 max-w-md mx-auto">
        <h3 className="text-lg font-bold text-[#263044]">
          Select an Assigned Client First
        </h3>
        <p className="text-sm text-[#475569]">
          Open My Clients to pick a client and launch their shift timer, care log, or safety desk.
        </p>
      </div>
      <Link to={`${basePath}/active-patient`} className="inline-block">
        <Button type="button" className="min-h-[44px] gap-2">
          Go to My Clients
          <ArrowRight size={16} />
        </Button>
      </Link>
    </div>
  );

  return (
    <DashboardLayout user={user} onLogout={onLogout} menuItems={menuItems}>
      <Routes>
        <Route
          index
          element={
            <CaregiverHome
              user={effectiveCaregiver}
              basePath={basePath}
              activeShift={activeShift}
              assignedClient={assignedClient}
              shifts={effectiveShifts}
              trainingProgress={trainingProgress}
              activityCounts={activityCounts}
              activeClientBanner={activeClientBanner}
              onSelectClientId={(cid: string) => handleSelectPatient(cid, false)}
              onCountsChange={setActivityCounts}
              onLocalShiftUpdate={setLocalShiftState}
              onHandoverLockReleased={handleHandoverLockReleased}
            />
          }
        />
        <Route path="route-map" element={<StaffRouteNavigator user={effectiveCaregiver} roleLabel="Caregiver" />} />
        <Route path="id-card" element={<DigitalStaffIdCard user={effectiveCaregiver} />} />
        <Route path="warnings" element={<StaffReprimandPanel user={effectiveCaregiver} mode="SELF" />} />
        <Route path="earnings" element={<CaregiverEarningsView user={effectiveCaregiver} basePath={basePath} />} />
        <Route path="referrals" element={<ReferralsDashboardPanel user={effectiveCaregiver} />} />
        <Route
          path="active-patient"
          element={
            <ActiveAssignedPatientsView
              user={effectiveCaregiver}
              basePath={basePath}
              clientDirectory={clientDirectory}
              shifts={effectiveShifts}
              lockSnapshot={lockSnapshot}
              activeClientId={activeClientId}
              onSelectClientId={(cid: string) => handleSelectPatient(cid, false)}
              onOpenShiftTimer={(cid: string) => {
                handleSelectPatient(cid, false);
                navigate(`${basePath}/shift-timer?patientId=${encodeURIComponent(cid)}`);
              }}
              onOpenCareLog={(cid: string) => {
                handleSelectPatient(cid, false);
                navigate(`${basePath}/care-log?patientId=${encodeURIComponent(cid)}`);
              }}
              onOpenCareSecurity={(cid: string) => {
                handleSelectPatient(cid, false);
                navigate(`${basePath}/security?patientId=${encodeURIComponent(cid)}`);
              }}
              activeShift={activeShift}
              assignedClient={assignedClient}
              activityCounts={activityCounts}
              onCountsChange={setActivityCounts}
              onHandoverLockReleased={handleHandoverLockReleased}
            />
          }
        />
        <Route
          path="assigned-patients"
          element={
            <ActiveAssignedPatientsView
              user={effectiveCaregiver}
              basePath={basePath}
              clientDirectory={clientDirectory}
              shifts={effectiveShifts}
              lockSnapshot={lockSnapshot}
              activeClientId={activeClientId}
              onSelectClientId={(cid: string) => handleSelectPatient(cid, false)}
              onOpenShiftTimer={(cid: string) => {
                handleSelectPatient(cid, false);
                navigate(`${basePath}/shift-timer?patientId=${encodeURIComponent(cid)}`);
              }}
              onOpenCareLog={(cid: string) => {
                handleSelectPatient(cid, false);
                navigate(`${basePath}/care-log?patientId=${encodeURIComponent(cid)}`);
              }}
              onOpenCareSecurity={(cid: string) => {
                handleSelectPatient(cid, false);
                navigate(`${basePath}/security?patientId=${encodeURIComponent(cid)}`);
              }}
              activeShift={activeShift}
              assignedClient={assignedClient}
              activityCounts={activityCounts}
              onCountsChange={setActivityCounts}
              onHandoverLockReleased={handleHandoverLockReleased}
            />
          }
        />
        <Route
          path="shift-timer"
          element={
            clientDirectory.length === 0 ? (
              missingPatientsFallback
            ) : (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-2xl font-bold text-[#263044] tracking-tight">
                      Live Schedule &amp; Visit Shift Timer
                    </h2>
                    <p className="text-sm text-[#475569] mt-0.5">
                      Client: {activeShift?.clientName || assignedClient?.fullName || "Assigned Client"} · Staff: {effectiveCaregiver.fullName}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Link to={`${basePath}/active-patient`}>
                      <Button variant="outline" size="sm" className="min-h-[44px] gap-1.5">
                        <Users size={15} />
                        Assigned Clients &amp; Care Log
                      </Button>
                    </Link>
                  </div>
                </div>

                {clientDirectory.length > 1 && (
                  <div className="rounded-2xl bg-[#EEF6F6] border border-[#A3C7CF] p-4 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-[#0F4C5C] uppercase tracking-wider mr-1">
                      Switch Client:
                    </span>
                    {clientDirectory.map((c) => {
                      const isCurr = c.id === activeClientId;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => handleSelectPatient(c.id, true)}
                          className={cn(
                            "px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold border transition-colors cursor-pointer",
                            isCurr
                              ? "bg-[#212E61] text-white border-[#212E61]"
                              : "bg-white text-[#1E293B] border-[#E2E8F0] hover:border-[#0F4C5C]"
                          )}
                        >
                          {c.fullName}
                        </button>
                      );
                    })}
                  </div>
                )}

                <ActiveShiftTimerPanel
                  user={effectiveCaregiver}
                  activeShift={activeShift}
                  assignedClient={assignedClient}
                  shifts={effectiveShifts.filter((s) => s.clientId === activeClientId)}
                  hideVisitList={true}
                  onLocalShiftUpdate={setLocalShiftState}
                  onSelectClientId={(cid: string) => handleSelectPatient(cid, true)}
                />
              </div>
            )
          }
        />
        <Route
          path="kit-verification"
          element={<CareKitVerification user={effectiveCaregiver} basePath={basePath} />}
        />
        <Route
          path="care-log"
          element={
            clientDirectory.length === 0 ? (
              missingPatientsFallback
            ) : (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-2xl font-bold text-[#263044] tracking-tight">
                      Daily Care Activities, Wellness &amp; Shift Handover
                    </h2>
                    <p className="text-sm text-[#475569] mt-0.5">
                      Client: {activeShift?.clientName || assignedClient?.fullName || "Assigned Client"} · Staff: {effectiveCaregiver.fullName}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {caregiverCapabilities.canRecordManualVitals && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={jumpToWellnessReadings}
                        className="bg-[#0F4C5C] hover:bg-[#0B3945] text-white gap-1.5 min-h-[44px]"
                      >
                        <Thermometer size={15} />
                        Add Wellness Check
                      </Button>
                    )}
                    <Link to={`${basePath}/active-patient`}>
                      <Button variant="outline" size="sm" className="min-h-[44px]">
                        All Assigned Clients
                      </Button>
                    </Link>
                  </div>
                </div>
                {activeClientBanner}
                <ActivityTracker
                  user={effectiveCaregiver}
                  activeShift={activeShift}
                  assignedClient={assignedClient}
                  onCountsChange={setActivityCounts}
                />
                <WellnessReadingsForm
                  user={effectiveCaregiver}
                  activeShift={activeShift}
                  assignedClient={assignedClient}
                  activityCounts={activityCounts}
                />
                <ShiftHandoverPanel
                  user={effectiveCaregiver}
                  activeShift={activeShift}
                  assignedClient={assignedClient}
                  activityCounts={activityCounts}
                  roleMode="CAREGIVER"
                  onHandoverSubmitted={handleHandoverLockReleased}
                />
              </div>
            )
          }
        />
        <Route
          path="learning-plan"
          element={
            <MyLearningPlanView
              userId={effectiveCaregiver.uid}
              user={effectiveCaregiver}
              learnerType="STAFF"
              basePath={basePath}
            />
          }
        />
        <Route path="academy" element={<AcademyModule user={effectiveCaregiver} />} />
        <Route
          path="security"
          element={
            clientDirectory.length === 0 ? (
              missingPatientsFallback
            ) : (
              <SecurityDeskModule
                user={effectiveCaregiver}
                roleMode="CAREGIVER"
                shifts={effectiveShifts}
                activeClient={assignedClient}
                activeShift={activeShift}
                clientDirectory={clientDirectory}
                onSwitchClient={(cid: string) => handleSelectPatient(cid, true)}
                activePatientsPath={`${basePath}/active-patient`}
              />
            )
          }
        />
        <Route
          path="cliq"
          element={<TeamCliqRouteView />}
        />
        <Route
          path="profile"
          element={<ProfileKycModule user={effectiveCaregiver} mode="CAREGIVER" />}
        />
        <Route
          path="*"
          element={
            <div className="p-12 text-center text-[#475569] font-semibold text-sm">
              Select a workspace section from the navigation menu.
            </div>
          }
        />
      </Routes>
    </DashboardLayout>
  );
}

function ActiveAssignedPatientsView({
  user,
  basePath,
  clientDirectory,
  shifts,
  lockSnapshot,
  activeClientId,
  onSelectClientId,
  onOpenShiftTimer,
  onOpenCareLog,
  onOpenCareSecurity,
  activeShift,
  assignedClient,
  activityCounts,
  onCountsChange,
  onHandoverLockReleased,
}: {
  user: any;
  basePath: string;
  clientDirectory: any[];
  shifts: any[];
  lockSnapshot: any;
  activeClientId: string | null;
  onSelectClientId: (clientId: string) => void;
  onOpenShiftTimer: (clientId: string) => void;
  onOpenCareLog: (clientId: string) => void;
  onOpenCareSecurity: (clientId: string) => void;
  activeShift?: any;
  assignedClient?: any;
  activityCounts?: Record<string, number>;
  onCountsChange?: (counts: Record<string, number>) => void;
  onHandoverLockReleased?: (handoverId: string, nowIso: string, nowWat: string) => void;
}) {
  const [openMenuClientId, setOpenMenuClientId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setOpenMenuClientId(null);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenMenuClientId(null);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const currentStaffId = user?.isDemoPersona
    ? user.uid
    : auth.currentUser?.uid || user?.uid || "";

  return (
    <div ref={menuContainerRef} className="space-y-6">
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-xl bg-[#212E61] text-white flex items-center justify-center shrink-0">
            <Users size={22} />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#0F4C5C] uppercase tracking-wider">
              Client Assignment &amp; Shift Access
            </p>
            <h2 className="text-2xl font-bold text-[#263044] tracking-tight break-words">
              Assigned Clients
            </h2>
            <p className="text-sm text-[#475569] mt-0.5">
              Pick a client card or open More to start their shift timer, care log, or safety check-in.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <WatLiveClockBadge compact />
          <span className="px-3 py-1.5 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] text-xs font-semibold text-[#0F4C5C] tabular-nums">
            {clientDirectory.length}{" "}
            {clientDirectory.length === 1 ? "Client" : "Clients"}
          </span>
        </div>
      </div>

      {clientDirectory.length === 0 ? (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 sm:p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-[#F7F8FA] text-[#475569] flex items-center justify-center mx-auto">
            <Users size={24} />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-lg font-bold text-[#263044]">
              No Assigned Clients Yet
            </h3>
            <p className="text-sm text-[#475569]">
              Your Branch Coordinator or RN Supervisor will assign your next client visit here.
            </p>
          </div>
          <Link to={basePath} className="inline-block">
            <Button type="button" variant="outline" className="min-h-[44px]">
              Back to Overview
            </Button>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {clientDirectory.map((client) => {
            const clientShifts = shifts.filter((s) => s.clientId === client.id);
            const clientShift =
              clientShifts.find((s) => s.status === "ONGOING") ||
              clientShifts.find((s) => s.status === "HANDOVER_PENDING") ||
              clientShifts[0] ||
              null;

            const cardCapabilities = getEffectiveAssignmentCapabilities(
              user,
              clientShift,
              client
            );
            const tierInfo = deriveShiftFromTier(
              cardCapabilities.effectiveClientTier ||
                clientShift?.serviceTier ||
                client.serviceTier
            );
            const scheduleWindow = formatWatScheduleRange(
              clientShift?.startTime || tierInfo.startTime,
              clientShift?.endTime || tierInfo.endTime
            );
            const clientLock = lockSnapshot?.locks?.[client.id] || null;
            const isSelected = client.id === activeClientId;
            const isMenuOpen = openMenuClientId === client.id;

            const isLockedActive =
              clientLock &&
              (clientLock.shiftStatus === "ACTIVE" ||
                clientLock.shiftStatus === "HANDOVER_PENDING");
            const isMine =
              isLockedActive && clientLock.activeStaffId === currentStaffId;
            const isLockedByOther =
              isLockedActive && clientLock.activeStaffId !== currentStaffId;

            return (
              <div
                key={client.id}
                className={cn(
                  "bg-white rounded-2xl border p-5 space-y-4 transition-colors relative min-w-0",
                  isSelected
                    ? "border-[#0F4C5C] ring-1 ring-[#0F4C5C]/25 shadow-xs"
                    : "border-[#E6EAF0]"
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-bold text-[#263044] break-words">
                        {client.fullName || clientShift?.clientName || "Assigned Client"}
                      </h3>
                      {isSelected && (
                        <span className="px-2.5 py-0.5 rounded-md bg-[#212E61] text-white text-xs font-semibold">
                          Selected
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-[#475569] flex items-start gap-1.5 break-words">
                      <MapPin size={15} className="text-[#0F4C5C] shrink-0 mt-0.5" />
                      <span className="min-w-0">
                        {client.address || clientShift?.location || "Owerri Care Zone"}
                      </span>
                    </p>
                  </div>

                  {/* Per-Client More Dropdown */}
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      aria-haspopup="menu"
                      aria-expanded={isMenuOpen}
                      aria-label={`More actions for ${client.fullName || "client"}`}
                      onClick={() =>
                        setOpenMenuClientId(isMenuOpen ? null : client.id)
                      }
                      className={cn(
                        "inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-xl border text-xs font-semibold transition-colors cursor-pointer",
                        isMenuOpen
                          ? "bg-[#212E61] text-white border-[#212E61]"
                          : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0] hover:bg-white hover:border-[#212E61]"
                      )}
                    >
                      <MoreVertical size={16} />
                      <span>More</span>
                      <ChevronDown
                        size={14}
                        className={cn(
                          "transition-transform",
                          isMenuOpen ? "rotate-180" : ""
                        )}
                      />
                    </button>

                    {isMenuOpen && (
                      <div
                        role="menu"
                        className="absolute right-0 mt-2 w-64 bg-white rounded-xl border border-[#E2E8F0] shadow-xl p-1.5 z-30 space-y-1"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenuClientId(null);
                            onOpenShiftTimer(client.id);
                          }}
                          className="w-full text-left px-3 py-2.5 min-h-[44px] rounded-lg hover:bg-[#EEF6F6] text-[#1E293B] flex items-start gap-2.5 transition-colors cursor-pointer"
                        >
                          <Clock size={16} className="text-[#212E61] shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#1E293B]">
                              Live Schedule &amp; Timer
                            </p>
                            <p className="text-xs text-[#475569]">
                              Nigeria time shift clock-in &amp; verification
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenuClientId(null);
                            onOpenCareLog(client.id);
                          }}
                          className="w-full text-left px-3 py-2.5 min-h-[44px] rounded-lg hover:bg-[#EEF6F6] text-[#1E293B] flex items-start gap-2.5 transition-colors cursor-pointer"
                        >
                          <Calendar size={16} className="text-[#0F4C5C] shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#1E293B]">Care Log</p>
                            <p className="text-xs text-[#475569]">
                              {cardCapabilities.canRecordManualVitals
                                ? "Activities, wellness & handover"
                                : "Daily activities & handover"}
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenuClientId(null);
                            onOpenCareSecurity(client.id);
                          }}
                          className="w-full text-left px-3 py-2.5 min-h-[44px] rounded-lg hover:bg-[#FEF2F2] text-[#1E293B] flex items-start gap-2.5 transition-colors cursor-pointer"
                        >
                          <ShieldCheck size={16} className="text-[#212E61] shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#1E293B]">
                              Care Security
                            </p>
                            <p className="text-xs text-[#475569]">
                              Safety check-in, lock &amp; alerts
                            </p>
                          </div>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Tier & Schedule Info */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-0.5 min-w-0">
                    <p className="text-xs font-semibold text-[#667085]">
                      Service Tier &amp; Mode
                    </p>
                    <p className="text-sm font-bold text-[#263044] break-words">
                      {clientShift?.tierLabel || tierInfo.tierShortLabel}
                    </p>
                    <p className="text-xs font-semibold text-[#0F4C5C]">
                      {clientShift?.derivedShiftType || tierInfo.derivedShiftType}
                    </p>
                  </div>

                  <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-0.5 min-w-0">
                    <p className="text-xs font-semibold text-[#667085]">
                      Shift Window (WAT)
                    </p>
                    <p className="text-sm font-mono font-bold text-[#263044] tabular-nums flex items-center gap-1.5">
                      <Clock size={14} className="text-[#212E61] shrink-0" />
                      <span className="truncate">{scheduleWindow}</span>
                    </p>
                    <p className="text-xs text-[#475569]">
                      {clientShift?.date || "Today"} ·{" "}
                      {clientShift?.tierState || tierInfo.tierState}
                    </p>
                  </div>
                </div>

                {/* Single-Staff Lock Status + Select Client */}
                <div className="pt-3 border-t border-[#E6EAF0] flex flex-wrap items-center justify-between gap-2.5">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border max-w-full",
                      isMine
                        ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                        : isLockedByOther
                        ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                        : clientLock?.shiftStatus === "HANDOVER_PENDING"
                        ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                        : "bg-[#F7F8FA] text-[#334155] border-[#E2E8F0]"
                    )}
                  >
                    <Lock size={13} className="shrink-0" />
                    <span className="truncate">
                      {isMine
                        ? clientLock.shiftStatus === "HANDOVER_PENDING"
                          ? "Sign-Out Pending Handover"
                          : `You Clocked In (${clientLock.clockInTimeWAT})`
                        : isLockedByOther
                        ? `Locked: ${clientLock.activeStaffName}`
                        : "Available to Clock In"}
                    </span>
                  </span>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onOpenCareLog(client.id)}
                      className="min-h-[44px] px-3.5 rounded-xl text-xs font-semibold gap-1.5 border-[#A3C7CF] text-[#0F4C5C] hover:bg-[#EEF6F6]"
                    >
                      <Calendar size={14} />
                      Open Care Log
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={isSelected ? "primary" : "outline"}
                      onClick={() => onSelectClientId(client.id)}
                      className="min-h-[44px] px-4 rounded-xl text-xs font-semibold shrink-0"
                    >
                      {isSelected ? "Active Client" : "Select Client"}
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {clientDirectory.length > 0 && assignedClient && (
        <section key={`carelog-${assignedClient.id}`} className="space-y-5 pt-4 border-t border-[#E6EAF0]">
          <div className="bg-[#EEF6F6] border border-[#A3C7CF] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#0F4C5C]">
                Client Care Log &amp; Wellness Workspace
              </p>
              <h3 className="text-lg font-bold text-[#212E61] mt-0.5">
                {assignedClient.fullName || activeShift?.clientName || "Assigned Client"}
              </h3>
              <p className="text-xs text-[#475569]">
                {getEffectiveAssignmentCapabilities(user, activeShift, assignedClient)
                  .canRecordManualVitals
                  ? "Log daily care activities, wellness readings, and shift handover directly for this client."
                  : "Log daily care activities and shift handover directly for this Tier 1 client."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onOpenShiftTimer(assignedClient.id)}
                className="min-h-[40px] rounded-xl text-xs font-semibold bg-white"
              >
                Shift Timer
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => onOpenCareLog(assignedClient.id)}
                className="min-h-[40px] rounded-xl text-xs font-semibold gap-1.5"
              >
                <Calendar size={14} />
                Full Care Log View
              </Button>
            </div>
          </div>

          <ActivityTracker
            user={user}
            activeShift={activeShift}
            assignedClient={assignedClient}
            onCountsChange={onCountsChange || (() => {})}
          />
          <WellnessReadingsForm
            user={user}
            activeShift={activeShift}
            assignedClient={assignedClient}
            activityCounts={activityCounts || {}}
          />
          <ShiftHandoverPanel
            user={user}
            activeShift={activeShift}
            assignedClient={assignedClient}
            activityCounts={activityCounts || {}}
            roleMode="CAREGIVER"
            onHandoverSubmitted={onHandoverLockReleased}
          />
        </section>
      )}
    </div>
  );
}

function CaregiverHome({
  user,
  basePath = "/portal/caregiver",
  activeShift,
  assignedClient,
  shifts,
  trainingProgress,
  activityCounts,
  activeClientBanner,
  onSelectClientId,
  onCountsChange,
  onLocalShiftUpdate,
  onHandoverLockReleased,
}: any) {
  const [savingAvailability, setSavingAvailability] = useState(false);
  const [showOnboardingForm, setShowOnboardingForm] = useState(false);
  const [g1, setG1] = useState<GuarantorRecord>({
    fullName: "",
    phone: "",
    relationship: "",
    address: "",
    idVerified: false,
  });
  const [g2, setG2] = useState<GuarantorRecord>({
    fullName: "",
    phone: "",
    relationship: "",
    address: "",
    idVerified: false,
  });
  const [cgPhone, setCgPhone] = useState(user?.phone || "");
  const [cgAddress, setCgAddress] = useState(user?.address || "");
  const [onboardingSaving, setOnboardingSaving] = useState(false);
  const [onboardingFeedback, setOnboardingFeedback] = useState<string | null>(null);

  const shiftStatus =
    activeShift?.status === "ONGOING" || user?.shiftStatus === "ONGOING"
      ? "ONGOING"
      : user?.shiftStatus || "IDLE";

  const handleAvailabilityChange = async (nextState: string) => {
    const userId = auth.currentUser?.uid || user?.uid;
    if (!userId) return;
    setSavingAvailability(true);
    try {
      await updateDoc(doc(db, "users", userId), {
        uid: user?.uid || userId,
        fullName: user?.fullName || user?.full_name || "Caregiver",
        email: user?.email || auth.currentUser?.email,
        role: user?.role || "CAREGIVER",
        availabilityState: nextState,
      });
    } catch (err) {
      console.warn("Availability update skipped:", err);
    } finally {
      setSavingAvailability(false);
    }
  };

  const handleSubmitOnboarding = async (e: FormEvent) => {
    e.preventDefault();
    const userId = auth.currentUser?.uid || user?.uid;
    if (!userId) return;
    setOnboardingSaving(true);
    try {
      const cleaned = [g1, g2].filter((g) => g.fullName.trim() && g.phone.trim());
      await updateDoc(doc(db, "users", userId), {
        uid: user?.uid || userId,
        fullName: user?.fullName || user?.full_name || "Caregiver",
        email: user?.email || auth.currentUser?.email,
        role: user?.role || "CAREGIVER",
        phone: cgPhone.trim(),
        address: cgAddress.trim(),
        guarantors: cleaned,
        guarantorStatus: "PENDING",
      });
      setShowOnboardingForm(false);
      setOnboardingFeedback(
        "Onboarding and guarantor details submitted. Your RN Supervisor or Super Admin will verify them shortly."
      );
      setTimeout(() => setOnboardingFeedback(null), 5000);
    } catch (err: any) {
      setOnboardingFeedback(err?.message || "Could not submit guarantor details.");
    } finally {
      setOnboardingSaving(false);
    }
  };

  const kitStatus = user?.kitStatus || "PENDING";
  const guarantorStatus = user?.guarantorStatus || "PENDING";
  const strikes = user?.compliance_strikes || 0;
  const fullName = user?.fullName || user?.full_name || "Caregiver";
  const rankLabel = formatCaregiverRank(user?.rank, user?.tier);
  const dispatchedBy =
    user?.dispatchedBy ||
    `VACS Central Dispatch: ${(user?.branchId || "Owerri").toUpperCase()}`;
  const availabilityState =
    user?.availabilityState ||
    (shiftStatus === "ONGOING" ? "On Active Visit" : "Available / Between Visits");

  const guarantorsList: GuarantorRecord[] = useMemo(
    () => (Array.isArray(user?.guarantors) ? user.guarantors : []),
    [user?.guarantors]
  );
  const canSelfSubmitOnboarding =
    guarantorsList.length === 0 && guarantorStatus !== "VERIFIED";

  const clientLabel =
    activeShift?.clientName || assignedClient?.fullName || "No Active Client Assigned";
  const clientArea =
    activeShift?.location ||
    assignedClient?.address ||
    `${(activeShift?.branchId || user?.branchId || "Owerri").toUpperCase()} Care Zone`;
  const timeWindow = activeShift
    ? `${formatWatScheduleRange(activeShift.startTime || "08:00", activeShift.endTime || "16:00")} · ${activeShift.date || "Today"}`
    : "Awaiting shift assignment";

  const kycStats = useMemo(() => computeKycCompletion(user || {}), [user]);
  const capabilities = useMemo(
    () => getEffectiveAssignmentCapabilities(user, activeShift, assignedClient),
    [user, activeShift, assignedClient]
  );

  return (
    <div className="space-y-6">

      {/* Caregiver Header Block */}
      <section className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#212E61] text-white flex items-center justify-center font-bold text-xl shrink-0 overflow-hidden">
              {user?.passportPhotoUrl ? (
                <img
                  src={user.passportPhotoUrl}
                  alt={fullName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                fullName[0]
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl sm:text-2xl font-bold text-[#263044] tracking-tight break-words">
                  Welcome, {fullName},{" "}
                  <span className="text-[#212E61]">{rankLabel}</span>
                </h2>
                <WatLiveClockBadge compact />
              </div>
              <p className="text-sm font-medium text-[#475569] flex items-start sm:items-center gap-1.5 break-words">
                <MapPin size={15} className="text-[#212E61] shrink-0 mt-0.5 sm:mt-0" />
                <span className="min-w-0">Dispatched By: {dispatchedBy}</span>
              </p>

              {/* Aligned Status Pills (Zero overflow, >= 12px, semantic colors) */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span
                  className={cn(
                    "inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap",
                    shiftStatus === "ONGOING" || availabilityState !== "Off Duty"
                      ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                      : "bg-slate-100 text-[#475569] border-[#E6EAF0]"
                  )}
                >
                  Work Status:{" "}
                  {shiftStatus === "ONGOING"
                    ? "On Active Visit"
                    : availabilityState === "Off Duty"
                    ? "Off Duty"
                    : "Available for Visit"}
                </span>

                <span
                  className={cn(
                    "inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap",
                    kitStatus === "VERIFIED"
                      ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                      : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                  )}
                >
                  Care Kit: {kitStatus === "VERIFIED" ? "VACS Approved" : "Pending Inspection"}
                  {kitStatus !== "VERIFIED" && (
                    <Link
                      to={`${basePath}/kit-verification`}
                      className="underline font-bold text-[#92400E]"
                    >
                      Verify
                    </Link>
                  )}
                </span>

                <span
                  className={cn(
                    "inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap",
                    guarantorStatus === "VERIFIED"
                      ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                      : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                  )}
                >
                  Guarantors: {guarantorStatus}
                </span>

                <Link
                  to={`${basePath}/profile`}
                  className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#F7F8FA] border border-[#E6EAF0] text-[#212E61] hover:bg-slate-100 transition-colors tabular-nums whitespace-nowrap"
                >
                  ID &amp; Bank Profile: {kycStats.pct}% Complete →
                </Link>

                {(activeShift?.isEpisodicLiveIn || activeShift?.serviceTier === "TIER_5") && (
                  <span
                    className={cn(
                      "inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap tabular-nums",
                      (activeShift?.rotationDay || 1) >= 7
                        ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                        : "bg-[#E0F2FE] text-[#212E61] border-[#BAE6FD]"
                    )}
                  >
                    Live-In Rotation: Day {activeShift?.rotationDay || 1} of {activeShift?.rotationCycleDays || 7}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Availability Selector */}
          <div className="w-full lg:w-64 shrink-0 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl p-3">
            <label
              htmlFor="availability-select"
              className="block text-xs font-semibold text-[#475569] mb-1"
            >
              Availability State
            </label>
            <select
              id="availability-select"
              disabled={savingAvailability}
              value={availabilityState}
              onChange={(e) => handleAvailabilityChange(e.target.value)}
              className="w-full min-h-[40px] bg-white border border-[#E6EAF0] rounded-lg px-3 text-sm font-semibold text-[#263044] outline-none focus:border-[#212E61] cursor-pointer"
            >
              <option value="Available / Between Visits">
                Available / Between Visits
              </option>
              <option value="On Active Visit">On Active Visit</option>
              <option value="Off Duty">Off Duty</option>
            </select>
          </div>
        </div>

        {/* Guarantors Summary */}
        <div className="pt-4 border-t border-[#E6EAF0] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-2 text-xs sm:text-sm font-medium text-[#475569] min-w-0">
              <Lock size={15} className="text-[#475569] shrink-0 mt-0.5 sm:mt-0" />
              <span className="min-w-0 break-words">
                Onboarding &amp; Guarantor Records ({guarantorsList.length} on file ·{" "}
                {guarantorStatus === "VERIFIED"
                  ? "Verified by VACS Supervision"
                  : "Read-only once submitted. RN Supervisor & Super Admin manage verification"}
                )
              </span>
            </div>
            {canSelfSubmitOnboarding && (
              <Button
                type="button"
                size="sm"
                onClick={() => setShowOnboardingForm(!showOnboardingForm)}
              >
                {showOnboardingForm ? "Hide Form" : "Submit Guarantors"}
              </Button>
            )}
          </div>

          {onboardingFeedback && (
            <div className="p-3.5 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-sm font-medium">
              {onboardingFeedback}
            </div>
          )}

          {guarantorsList.length > 0 && (
            <div className="grid sm:grid-cols-2 gap-3">
              {guarantorsList.map((g, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-start justify-between gap-3 min-w-0"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-sm font-bold text-[#263044] break-words">
                      Guarantor {idx + 1}: {g.fullName}
                    </p>
                    <p className="text-xs text-[#475569] font-medium break-words tabular-nums">
                      {g.relationship || "Guarantor"} · {g.phone}
                    </p>
                    {g.address && (
                      <p className="text-xs text-[#475569] break-words">{g.address}</p>
                    )}
                  </div>
                  <span
                    className={cn(
                      "px-2.5 py-1 rounded-lg text-xs font-semibold border shrink-0 whitespace-nowrap",
                      g.idVerified || guarantorStatus === "VERIFIED"
                        ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                        : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                    )}
                  >
                    {g.idVerified || guarantorStatus === "VERIFIED" ? "ID Verified" : "Pending"}
                  </span>
                </div>
              ))}
            </div>
          )}

          {showOnboardingForm && canSelfSubmitOnboarding && (
            <form
              onSubmit={handleSubmitOnboarding}
              className="mt-3 p-4 sm:p-5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-4"
            >
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Your Phone Number"
                  value={cgPhone}
                  onChange={(e) => setCgPhone(e.target.value)}
                  required
                  className="min-h-[44px] px-3.5 rounded-xl border border-[#E6EAF0] bg-white text-sm font-medium text-[#263044]"
                />
                <input
                  type="text"
                  placeholder="Your Residential Address"
                  value={cgAddress}
                  onChange={(e) => setCgAddress(e.target.value)}
                  required
                  className="min-h-[44px] px-3.5 rounded-xl border border-[#E6EAF0] bg-white text-sm font-medium text-[#263044]"
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                {[
                  { label: "Guarantor 1", data: g1, setter: setG1 },
                  { label: "Guarantor 2", data: g2, setter: setG2 },
                ].map((blk) => (
                  <div key={blk.label} className="space-y-2.5 p-4 rounded-xl bg-white border border-[#E6EAF0]">
                    <p className="text-xs font-bold text-[#263044]">{blk.label}</p>
                    <input
                      type="text"
                      placeholder="Full Name"
                      value={blk.data.fullName}
                      onChange={(e) => blk.setter({ ...blk.data, fullName: e.target.value })}
                      required={blk.label === "Guarantor 1"}
                      className="w-full min-h-[44px] px-3 rounded-lg border border-[#E6EAF0] text-sm"
                    />
                    <input
                      type="text"
                      placeholder="Phone Number"
                      value={blk.data.phone}
                      onChange={(e) => blk.setter({ ...blk.data, phone: e.target.value })}
                      required={blk.label === "Guarantor 1"}
                      className="w-full min-h-[44px] px-3 rounded-lg border border-[#E6EAF0] text-sm"
                    />
                    <input
                      type="text"
                      placeholder="Relationship"
                      value={blk.data.relationship}
                      onChange={(e) => blk.setter({ ...blk.data, relationship: e.target.value })}
                      className="w-full min-h-[44px] px-3 rounded-lg border border-[#E6EAF0] text-sm"
                    />
                    <input
                      type="text"
                      placeholder="Address"
                      value={blk.data.address}
                      onChange={(e) => blk.setter({ ...blk.data, address: e.target.value })}
                      className="w-full min-h-[44px] px-3 rounded-lg border border-[#E6EAF0] text-sm"
                    />
                  </div>
                ))}
              </div>
              <Button type="submit" disabled={onboardingSaving}>
                {onboardingSaving ? "Submitting..." : "Submit Onboarding Details"}
              </Button>
            </form>
          )}
        </div>
      </section>

      {strikes > 0 && (
        <div
          className={cn(
            "p-4 sm:p-5 rounded-2xl border flex items-center gap-4",
            strikes >= 2
              ? "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
              : "bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]"
          )}
        >
          <div
            className={cn(
              "w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0",
              strikes >= 2 ? "bg-[#991B1B]" : "bg-[#92400E]"
            )}
          >
            <ShieldAlert size={20} />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold">Care Quality Reminder</h3>
            <p className="text-sm font-medium mt-0.5">
              {strikes} of 3 agency notices recorded · Please review visit check-in standards.
            </p>
          </div>
        </div>
      )}

      {/* Assigned Client Care Log Shortcut + Live Visit Timer */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-[#0F4C5C]">
            Assigned Client &amp; Care Log
          </p>
          <h3 className="text-base sm:text-lg font-bold text-[#212E61] truncate">
            {clientLabel}
          </h3>
          <p className="text-xs text-[#475569]">
            Daily Care Activities, Wellness Readings, and Shift Handover are organized inside your Assigned Clients workspace.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link to={`${basePath}/active-patient`}>
            <Button type="button" className="min-h-[44px] rounded-xl text-xs font-semibold gap-1.5">
              <Calendar size={15} />
              Open Assigned Client Care Log
            </Button>
          </Link>
        </div>
      </div>

      {/* Live Schedule & Verified Visit Shift Timer */}
      <ActiveShiftTimerPanel
        user={user}
        activeShift={activeShift}
        assignedClient={assignedClient}
        shifts={shifts}
        onLocalShiftUpdate={onLocalShiftUpdate}
        onSelectClientId={onSelectClientId}
      />

      {/* Role-Specific Tier Functions Summary */}
      <section className="bg-white rounded-2xl border border-[#E6EAF0] p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E6EAF0] pb-4">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
              {capabilities.tierName}
            </p>
            <h3 className="text-lg font-bold text-[#212E61] mt-0.5">
              Your Care Rank Scope &amp; Unlocked Tools
            </h3>
            <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
              Eligible Care Plans: {capabilities.eligiblePlanSummary}
            </p>
          </div>
          <span className="px-3 py-1.5 rounded-xl bg-[#EEF6F6] text-[#0F4C5C] border border-[#A3C7CF] text-xs font-bold shrink-0 self-start sm:self-center">
            Level {capabilities.tierLevel} · {capabilities.shortLabel}
          </span>
        </div>

        {capabilities.isDownTieredToPca && (
          <div className="p-4 rounded-xl bg-[#FEF3C7]/60 border border-[#FDE68A] flex items-start gap-3 text-xs sm:text-sm text-[#92400E]">
            <Lock size={16} className="shrink-0 mt-0.5" />
            <div className="space-y-0.5 min-w-0">
              <p className="font-bold">
                Flexible Tier 1 Cover Active for {clientLabel}
              </p>
              <p className="leading-relaxed">
                You hold {capabilities.rankLabel} rank, so you can step in on Tier 1 visits when needed. Because {clientLabel} is on a Tier 1 (Gentle Companionship / PCA) plan, Manual Wellness Entry is turned off for this client and turns back on automatically when you switch to a Tier 2 or higher client.
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#065F46]">
              Unlocked for Your Rank
            </p>
            <ul className="space-y-2 text-xs sm:text-sm text-[#263044]">
              {capabilities.unlockedFunctions.map((fn) => (
                <li key={fn} className="flex items-start gap-2">
                  <CheckCircle2 size={15} className="text-[#065F46] shrink-0 mt-0.5" />
                  <span>{fn}</span>
                </li>
              ))}
            </ul>
          </div>

          {capabilities.nextRankLabel ? (
            <div className="p-4 rounded-xl bg-[#FEF3C7]/45 border border-[#FDE68A] space-y-2.5 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#92400E]">
                  Unlocks Next at {capabilities.nextRankLabel}
                </p>
                <ul className="space-y-2 text-xs sm:text-sm text-[#263044]">
                  {capabilities.nextLevelUnlocks.map((fn) => (
                    <li key={fn} className="flex items-start gap-2">
                      <Lock size={14} className="text-[#92400E] shrink-0 mt-0.5" />
                      <span>{fn}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Link to={`${basePath}/academy`} className="self-start">
                <Button type="button" size="sm" variant="outline" className="rounded-xl text-xs font-semibold gap-1.5 bg-white">
                  <GraduationCap size={14} />
                  Open Academy Upgrade Path
                </Button>
              </Link>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#0F4C5C]">
                Mastery Rank Active
              </p>
              <p className="text-sm text-[#263044] leading-relaxed">
                You have unlocked all caregiver dashboard duties across Tiers 1–5, including Manual Wellness Readings, 24-hour live-in lead rotation, and team coaching.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Wellness Readings live inside Assigned Clients Care Log */}

      {/* Care Standards & Standing */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-[#212E61] rounded-2xl p-5 sm:p-6 text-white space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-white/15 rounded-xl flex items-center justify-center text-white shrink-0">
              <Users size={20} />
            </div>
            <div className="min-w-0">
              <h4 className="text-lg font-bold">VACS Care Standards</h4>
              <p className="text-xs text-teal-100">Home care quality guidelines</p>
            </div>
          </div>
          <div className="space-y-3 text-sm text-teal-50 leading-relaxed">
            <p>
              <strong className="text-white">1. Visit Timeliness:</strong> Arrive within your scheduled window and clock in on arrival.
            </p>
            <p>
              <strong className="text-white">2. Care Kit Readiness:</strong> Keep your VACS Care Kit clean and verified before each visit.
            </p>
            <p>
              <strong className="text-white">3. Client Privacy:</strong> Record all wellness readings and daily activities inside this VACS portal.
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-[#E6EAF0] flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <h4 className="text-sm font-bold text-[#263044]">
              Professional Standing &amp; Academy
            </h4>
            <div className="flex items-center gap-2.5 text-sm font-semibold text-[#263044]">
              <CheckCircle2 size={18} className="text-[#065F46] shrink-0" />
              <span>Background Clearance: {user?.verificationStatus || "VERIFIED"}</span>
            </div>
            <div>
              <div className="flex justify-between text-xs font-semibold text-[#475569] mb-1.5 tabular-nums">
                <span>Caregiver Academy Progress</span>
                <span>{trainingProgress}%</span>
              </div>
              <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#212E61] rounded-full transition-[width] duration-150"
                  style={{ width: `${trainingProgress}%` }}
                />
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#475569]">
                Earn Cash Referring Families &amp; Students
              </p>
              <p className="text-xs font-medium text-[#667085] mt-0.5">
                Share your personal VACS link from Refer &amp; Earn below.
              </p>
            </div>
            <Link to={`${basePath}/referrals`}>
              <Button type="button" size="sm" variant="outline" className="rounded-xl text-xs font-semibold">
                Open Referrals
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Live Refer & Earn Widget */}
      <ReferAndEarnWidget user={user} referralsPath={`${basePath}/referrals`} />
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Button
      type="button"
      size="sm"
      onClick={handleCopy}
      variant={copied ? "success" : "primary"}
      className="gap-2"
    >
      {copied ? <Check size={14} /> : <Copy size={14} />}
      {copied ? "Copied" : "Copy"}
    </Button>
  );
}

function CareKitVerification({ user, basePath = "/portal/caregiver" }: any) {
  const [capturedPhotoUrl, setCapturedPhotoUrl] = useState<string | null>(null);
  const [capturedAtWat, setCapturedAtWat] = useState<string>("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [done, setDone] = useState(false);
  const navigate = useNavigate();

  const handleUpload = async () => {
    if (!capturedPhotoUrl) return;
    setVerifying(true);
    const userId = auth.currentUser?.uid;
    if (!userId) return;

    try {
      await updateDoc(doc(db, "users", userId), {
        uid: user.uid || userId,
        fullName: user.fullName || user.full_name || "Caregiver",
        email: user.email,
        role: user.role || "CAREGIVER",
        kitStatus: user.kitStatus === "VERIFIED" ? "VERIFIED" : "PENDING",
        kitVerifiedAt: new Date().toISOString(),
        kitVerifiedAtWat: capturedAtWat || undefined,
      });
      setVerifying(false);
      setDone(true);
      setTimeout(() => navigate(basePath), 2000);
    } catch (error) {
      setVerifying(false);
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}`);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-[#263044] tracking-tight">
          Care Kit Live Camera Check
        </h2>
        <p className="text-sm text-[#475569] mt-1">
          Standard equipment readiness verification (Live camera only)
        </p>
      </div>

      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 sm:p-8 text-center space-y-6">
        {!done ? (
          <>
            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              className="w-full aspect-video bg-[#F7F8FA] border-2 border-dashed border-[#CBD5E1] rounded-xl flex flex-col items-center justify-center gap-3 relative overflow-hidden cursor-pointer hover:border-[#212E61] p-4"
            >
              {capturedPhotoUrl ? (
                <img
                  src={capturedPhotoUrl}
                  alt="Live VACS Care Kit verification"
                  className="w-full h-full object-cover rounded-lg"
                />
              ) : (
                <>
                  <Thermometer size={36} className="text-[#212E61]" />
                  <p className="text-sm font-semibold text-[#263044]">
                    Tap to Open Live Device Camera for VACS Care Kit
                  </p>
                  <p className="text-xs text-[#92400E] font-semibold">
                    Live Camera Capture Only: Gallery &amp; file uploads disabled
                  </p>
                </>
              )}
            </button>

            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCameraOpen(true)}
                size="lg"
                className="flex-1"
              >
                {capturedPhotoUrl ? "Retake Live Photo" : "Open Live Camera"}
              </Button>
              <Button
                type="button"
                disabled={!capturedPhotoUrl || verifying}
                onClick={handleUpload}
                size="lg"
                className="flex-1"
              >
                {verifying ? "Verifying Care Kit..." : "Submit Care Kit Photo"}
              </Button>
            </div>

            <CameraProofModal
              isOpen={cameraOpen}
              activityKey="Care Kit Readiness"
              activityLabel="VACS Care Kit"
              shiftId="KIT-CHECK"
              caregiverId={auth.currentUser?.uid || user?.uid || "caregiver"}
              caregiverName={user?.fullName || user?.full_name || "Caregiver"}
              clientName="VACS Equipment Inspection"
              onClose={() => setCameraOpen(false)}
              onCaptureConfirmed={(proof) => {
                setCapturedPhotoUrl(proof.photoDataUrl);
                setCapturedAtWat(proof.capturedAtWat);
                setCameraOpen(false);
              }}
            />
          </>
        ) : (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="py-10 space-y-5"
          >
            <CheckCircle2 size={52} className="text-[#065F46] mx-auto" />
            <h3 className="text-xl font-bold text-[#263044]">
              {user?.kitStatus === "VERIFIED"
                ? "Care Kit Photo Updated"
                : "Care Kit Submitted for Review"}
            </h3>
            <p className="text-xs text-[#475569] max-w-sm mx-auto">
              {user?.kitStatus === "VERIFIED"
                ? "Your Care Kit readiness record has been updated."
                : "Your live Care Kit check is Pending RN Supervisor or Super Admin approval."}
            </p>
            <Link to={basePath}>
              <Button>Return to Overview</Button>
            </Link>
          </motion.div>
        )}
      </div>
    </div>
  );
}
